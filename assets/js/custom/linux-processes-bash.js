// ==========================================================================
// linux-processes-bash.js — Simulateurs visuels interactifs (Ch. 5 & Ch. 6)
// Modules : fork/exec/états/zombie, Signaux POSIX & Job Control, top/RAM/nice/lsof,
//           5 étapes d'expansion Bash & quotage, Shebang & $@, Codes $?, [ vs [[ & boucles
// ==========================================================================

function resolveTarget(container) {
  return typeof container === "string" ? document.querySelector(container) : container;
}

function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function svgDefs(prefix) {
  const tones = ["blue", "cyan", "green", "yellow", "orange", "red", "violet", "muted"];
  return `<defs>${tones
    .map(
      (t) => `<marker id="${prefix}-arr-${t}" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
      <path d="M 0 1.5 L 9 5 L 0 8.5 z" class="lx-svg-marker" data-tone="${t === "muted" ? "" : t}"></path>
    </marker>`
    )
    .join("")}</defs>`;
}

function applyBars(root) {
  root.querySelectorAll("[data-lx-fill]").forEach((el) => {
    el.style.setProperty("--lx-fill", `${el.dataset.lxFill}%`);
  });
}

// ==========================================================================
// 5.1 CYCLE DE VIE PROCESSUS : fork() → exec() → wait(), ÉTATS R/S/D/T/Z & /proc
// ==========================================================================

export function createProcessLifecycleSimulator(container) {
  const target = resolveTarget(container);
  if (!target) return null;
  target.innerHTML = "";

  const stages = {
    fork: {
      label: "1. fork() : Clonage du père",
      parentState: "S (wait4)",
      childPid: 4812,
      childPpid: 2104,
      childCmd: "bash (clone CoW)",
      childStat: "R (Runnable)",
      tone: "cyan",
      procFiles: ["cmdline → -bash", "status → State: R (running) · PPid: 2104", "fd/ → 0, 1, 2 hérités du terminal"],
      explain: "L'appel système fork() duplique le processus bash (PID 2104) en un enfant neuf (PID 4812, PPID 2104) avec partage mémoire Copy-on-Write."
    },
    exec: {
      label: "2. execve() : Chargement binaire",
      parentState: "S (wait4)",
      childPid: 4812,
      childPpid: 2104,
      childCmd: "/usr/bin/grep -E 404 access.log",
      childStat: "R (Running sur CPU)",
      tone: "green",
      procFiles: ["cmdline → grep\\0-E\\0404\\0access.log", "status → State: R · Uid: 1000", "fd/3 → /home/student/labs/brique-3.3/access.log"],
      explain: "Le PID 4812 reste IDENTIQUE, mais execve() remplace son code mémoire par le binaire /usr/bin/grep avec ses nouveaux arguments."
    },
    disk_sleep: {
      label: "3. État D : Attente E/S Disque",
      parentState: "S (wait4)",
      childPid: 4812,
      childPpid: 2104,
      childCmd: "/usr/bin/grep (lecture NVMe)",
      childStat: "D (Uninterruptible I/O)",
      tone: "yellow",
      procFiles: ["wchan → folio_wait_bit_common", "status → State: D (disk sleep)", "io → read_bytes: 16777216"],
      explain: "En état D (Uninterruptible Sleep), le processus attend une réponse matérielle du disque en Ring 0 : même un signal ne peut pas l'interrompre avant la fin de l'E/S."
    },
    zombie: {
      label: "4. État Z : Zombie (Père distrait !)",
      parentState: "R (occupé, n'appelle pas wait !)",
      childPid: 4812,
      childPpid: 2104,
      childCmd: "[grep] <defunct>",
      childStat: "Z (Zombie / Defunct)",
      tone: "red",
      procFiles: ["cmdline → (vide : RAM déjà libérée !)", "status → State: Z (zombie)", "exit_code → 0 (attend d'être lu par PPID 2104)"],
      explain: "Un Zombie (Z) est DÉJÀ MORT : il ne consomme ni CPU ni RAM, mais le noyau garde son numéro PID et son code de retour tant que son père n'a pas appelé wait() !"
    },
    orphan: {
      label: "5. Orphelin : Ré-adopté par PID 1",
      parentState: "Terminé (fermé)",
      childPid: 4812,
      childPpid: 1,
      childCmd: "/usr/bin/backup-agent",
      childStat: "S (Interruptible Sleep)",
      tone: "violet",
      procFiles: ["cmdline → /usr/bin/backup-agent", "status → State: S · PPid: 1 (ré-adopté !)", "fd/ → détaché du terminal initial"],
      explain: "Si le processus père disparaît avant son enfant, l'enfant devient orphelin et est instantanément adopté par l'ancêtre universel PID 1 (init / systemd)."
    }
  };

  const state = { st: "exec" };
  const root = document.createElement("div");
  root.className = "lx-sim";
  target.appendChild(root);

  function render() {
    const s = stages[state.st];
    const isOrphan = state.st === "orphan";

    root.innerHTML = `
      <div class="lx-toolbar">
        <span class="lx-toolbar-label">Étape du cycle de vie :</span>
        <button type="button" class="lx-btn ${state.st === "fork" ? "is-active" : ""}" data-st="fork" data-variant="cyan">1. fork()</button>
        <button type="button" class="lx-btn ${state.st === "exec" ? "is-active" : ""}" data-st="exec" data-variant="success">2. execve()</button>
        <button type="button" class="lx-btn ${state.st === "disk_sleep" ? "is-active" : ""}" data-st="disk_sleep" data-variant="warning">3. État D (Disque)</button>
        <button type="button" class="lx-btn ${state.st === "zombie" ? "is-active" : ""}" data-st="zombie" data-variant="danger">4. État Z (Zombie)</button>
        <button type="button" class="lx-btn ${state.st === "orphan" ? "is-active" : ""}" data-st="orphan" data-variant="violet">5. Orphelin → PID 1</button>
      </div>

      <div class="lx-diagram-panel">
        <div class="lx-diagram-caption">
          <span>Arbre de Filiation des Processus (pstree) &amp; Miroir Noyau /proc/${s.childPid}/</span>
          <span class="lx-pill" data-tone="${s.tone}">STAT = ${esc(s.childStat)}</span>
        </div>
        <svg class="lx-svg" viewBox="0 0 880 185" role="img" aria-label="Arbre de filiation PID 1 vers bash père vers processus enfant">
          ${svgDefs("proc")}
          <rect x="20" y="55" width="195" height="74" rx="8" class="lx-svg-box" data-tone="violet" data-active="${isOrphan}"></rect>
          <text x="117" y="80" text-anchor="middle" class="lx-svg-title" data-tone="violet">Ancêtre Initial</text>
          <text x="117" y="100" text-anchor="middle" class="lx-svg-code">PID 1 (systemd / init)</text>
          <text x="117" y="118" text-anchor="middle" class="lx-svg-sub">UID 0 · Adopte les orphelins</text>

          <rect x="295" y="55" width="225" height="74" rx="8" class="lx-svg-box" data-tone="${isOrphan ? "muted" : "blue"}" data-dashed="${isOrphan}"></rect>
          <text x="407" y="80" text-anchor="middle" class="lx-svg-title">Shell Père (bash)</text>
          <text x="407" y="100" text-anchor="middle" class="lx-svg-code">PID 2104 · PPID 1</text>
          <text x="407" y="118" text-anchor="middle" class="lx-svg-sub">État : ${esc(s.parentState)}</text>

          <rect x="600" y="42" width="260" height="100" rx="8" class="lx-svg-box" data-tone="${s.tone}" data-active="true"></rect>
          <text x="730" y="68" text-anchor="middle" class="lx-svg-title" data-tone="${s.tone}">Processus Enfant</text>
          <text x="730" y="89" text-anchor="middle" class="lx-svg-code">PID ${s.childPid} · PPID ${s.childPpid}</text>
          <text x="730" y="109" text-anchor="middle" class="lx-svg-code">${esc(s.childCmd)}</text>
          <text x="730" y="128" text-anchor="middle" class="lx-svg-sub">État : ${esc(s.childStat)}</text>

          ${
            isOrphan
              ? `<path d="M 215 72 C 380 12, 460 12, 598 65" class="lx-svg-edge" data-tone="violet" data-flow="active" marker-end="url(#proc-arr-violet)"></path>`
              : `<path d="M 215 92 L 293 92" class="lx-svg-edge" data-tone="blue" marker-end="url(#proc-arr-blue)"></path>
                 <path d="M 520 92 L 598 92" class="lx-svg-edge" data-tone="${s.tone}" data-flow="active" marker-end="url(#proc-arr-${s.tone})"></path>`
          }
        </svg>
      </div>

      <div class="lx-grid-2">
        <div class="lx-console">
          <div class="lx-console-line" data-stream="prompt">$ ls -l /proc/${s.childPid}/</div>
          ${s.procFiles.map((f) => `<div class="lx-console-line" data-stream="info">/proc/${s.childPid}/${esc(f)}</div>`).join("")}
        </div>
        <div class="lx-card" data-state="${state.st === "zombie" ? "danger" : "info"}">
          <div class="lx-card-title"><i class="bi bi-activity"></i> Diagnostic Noyau</div>
          <div class="lx-card-body">${esc(s.explain)}</div>
        </div>
      </div>
    `;

    root.querySelectorAll("[data-st]").forEach((b) => {
      b.addEventListener("click", () => {
        state.st = b.dataset.st;
        render();
      });
    });
  }

  render();
  return { destroy() { target.innerHTML = ""; } };
}

// ==========================================================================
// 5.2 SIGNAUX POSIX (SIGINT, SIGTERM, SIGTSTP, SIGKILL) & JOB CONTROL
// ==========================================================================

export function createSignalJobControlSimulator(container) {
  const target = resolveTarget(container);
  if (!target) return null;
  target.innerHTML = "";

  const state = {
    jobStatus: "running_fg", // running_fg | stopped | running_bg | exited_clean | killed_dirty
    lockFileClean: true,
    lastSig: "Démarrage au premier plan : ./transcode_video.sh"
  };

  const root = document.createElement("div");
  root.className = "lx-sim";
  target.appendChild(root);

  function act(action) {
    if (action === "reset_fg") {
      state.jobStatus = "running_fg";
      state.lockFileClean = true;
      state.lastSig = "./transcode_video.sh lancé au premier plan (bloque l'invite de commande).";
    } else if (action === "reset_bg") {
      state.jobStatus = "running_bg";
      state.lockFileClean = true;
      state.lastSig = "./transcode_video.sh & lancé directement en arrière-plan ([1] 5420) : le prompt reste libre !";
    } else if (action === "sigtstp") {
      if (state.jobStatus.startsWith("running")) {
        state.jobStatus = "stopped";
        state.lastSig = "Ctrl+Z → envoie SIGTSTP (20) : processus FIGÉ en mémoire ([1]+ Stopped), le prompt vous est rendu !";
      } else {
        state.lastSig = "Relancez d'abord la tâche pour tester Ctrl+Z.";
      }
    } else if (action === "bg") {
      if (state.jobStatus === "stopped") {
        state.jobStatus = "running_bg";
        state.lastSig = "bg %1 → envoie SIGCONT (18) : la tâche reprend son calcul en ARRIÈRE-PLAN tout en libérant votre terminal !";
      } else {
        state.lastSig = "Mettez d'abord le processus en pause avec Ctrl+Z avant d'utiliser bg.";
      }
    } else if (action === "fg") {
      if (state.jobStatus === "stopped" || state.jobStatus === "running_bg") {
        state.jobStatus = "running_fg";
        state.lastSig = "fg %1 → ramène le job [1] au PREMIER PLAN et lui rattache le clavier.";
      }
    } else if (action === "sigterm") {
      if (state.jobStatus === "running_fg" || state.jobStatus === "running_bg" || state.jobStatus === "stopped") {
        state.jobStatus = "exited_clean";
        state.lockFileClean = true;
        state.lastSig = "kill 5420 → envoie SIGTERM (15, défaut) : le programme intercepte le signal, sauvegarde son travail, supprime /tmp/video.lock et quitte proprement !";
      }
    } else if (action === "sigkill") {
      state.jobStatus = "killed_dirty";
      state.lockFileClean = false;
      state.lastSig = "kill -9 5420 → SIGKILL (9) exécuté brutalement par le noyau : impossible à intercepter ! Le fichier /tmp/video.lock et des données partielles restent corrompus.";
    }
    render();
  }

  function render() {
    const stMap = {
      running_fg: { label: "Running (Premier plan)", tone: "green", promptFree: false, jobsOut: "[1]+  Running                 ./transcode_video.sh" },
      running_bg: { label: "Running & (Arrière-plan)", tone: "cyan", promptFree: true, jobsOut: "[1]+  Running                 ./transcode_video.sh &" },
      stopped: { label: "Stopped / Gelé (T)", tone: "yellow", promptFree: true, jobsOut: "[1]+  Stopped                 ./transcode_video.sh" },
      exited_clean: { label: "Terminé proprement (SIGTERM)", tone: "ok", promptFree: true, jobsOut: "[1]+  Terminated (nettoyage OK) ./transcode_video.sh" },
      killed_dirty: { label: "Foudroyé (SIGKILL -9)", tone: "danger", promptFree: true, jobsOut: "[1]+  Killed                  ./transcode_video.sh" }
    };
    const cur = stMap[state.jobStatus];

    root.innerHTML = `
      <div class="lx-toolbar">
        <span class="lx-toolbar-label">Contrôle de Tâches &amp; Signaux :</span>
        <button type="button" class="lx-btn" data-a="reset_fg"><i class="bi bi-play-fill"></i> Lancer (1er plan)</button>
        <button type="button" class="lx-btn" data-a="reset_bg" data-variant="cyan"><i class="bi bi-layers"></i> Lancer avec &amp;</button>
        <button type="button" class="lx-btn" data-a="sigtstp" data-variant="warning"><i class="bi bi-pause-fill"></i> Ctrl+Z (SIGTSTP)</button>
        <button type="button" class="lx-btn" data-a="bg" data-variant="cyan"><i class="bi bi-box-arrow-up-right"></i> bg (Arrière-plan)</button>
        <button type="button" class="lx-btn" data-a="fg"><i class="bi bi-box-arrow-in-down-left"></i> fg (Premier plan)</button>
        <button type="button" class="lx-btn" data-a="sigterm" data-variant="success"><i class="bi bi-check2"></i> kill (SIGTERM 15)</button>
        <button type="button" class="lx-btn" data-a="sigkill" data-variant="danger"><i class="bi bi-lightning-fill"></i> kill -9 (SIGKILL)</button>
      </div>

      <div class="lx-metrics">
        <div class="lx-metric" data-state="${cur.tone === "danger" ? "danger" : cur.tone === "yellow" ? "warn" : "ok"}">
          <div class="lx-metric-label">État du Job [1] (PID 5420)</div>
          <div class="lx-metric-val">${esc(cur.label)}</div>
        </div>
        <div class="lx-metric" data-state="${cur.promptFree ? "ok" : "warn"}">
          <div class="lx-metric-label">Disponibilité du Shell</div>
          <div class="lx-metric-val">${cur.promptFree ? "Prompt libre ($)" : "Clavier occupé par PID 5420"}</div>
        </div>
        <div class="lx-metric" data-state="${state.lockFileClean ? "ok" : "danger"}">
          <div class="lx-metric-label">Intégrité /tmp/video.lock</div>
          <div class="lx-metric-val">${state.lockFileClean ? "Propre / Nettoyé" : "Verrou orphelin corrompu !"}</div>
        </div>
      </div>

      <div class="lx-console">
        <div class="lx-console-line" data-stream="info">› ${esc(state.lastSig)}</div>
        <div class="lx-console-line" data-stream="prompt">$ jobs -l</div>
        <div class="lx-console-line" data-stream="${state.jobStatus === "killed_dirty" ? "danger" : "ok"}">${esc(cur.jobsOut)}</div>
      </div>
    `;

    root.querySelectorAll("[data-a]").forEach((b) => {
      b.addEventListener("click", () => act(b.dataset.a));
    });
  }

  render();
  return { destroy() { target.innerHTML = ""; } };
}

// ==========================================================================
// 5.3 SURVEILLANCE TEMPS RÉEL : CPU (us/sy/wa), RAM (available vs cache), nice & lsof
// ==========================================================================

export function createResourceMonitorSimulator(container) {
  const target = resolveTarget(container);
  if (!target) return null;
  target.innerHTML = "";

  const profiles = {
    healthy_cache: {
      name: "Serveur sain + Page Cache actif",
      load: "0.42, 0.38, 0.35 (sur 4 cœurs)",
      cpuUs: 12, cpuSy: 3, cpuWa: 1,
      ramUsed: 18, ramCache: 74, ramFree: 8, ramAvail: 80,
      swapUsed: 0,
      lsofLine: "nginx   1240 www-data   6u  IPv4  24819  TCP *:80 (LISTEN)",
      diag: "PIÈGE DÉJOUÉ : 'free' n'affiche que 8 %, mais 'available' vaut 80 % ! Linux utilise intelligemment la RAM inutilisée comme cache disque révocable instantanément."
    },
    io_bottleneck: {
      name: "Goulot d'étranglement Disque (iowait)",
      load: "9.80, 6.40, 3.10 (sur 4 cœurs)",
      cpuUs: 6, cpuSy: 8, cpuWa: 82,
      ramUsed: 35, ramCache: 45, ramFree: 20, ramAvail: 62,
      swapUsed: 4,
      lsofLine: "rsync   6812 student    4r  REG   259,2  8.4G /var/backups/dump.sql",
      diag: "ALERTE %wa = 82 % : le CPU n'est PAS saturé par des calculs, il passe son temps à attendre que le disque réponde ! Vérifiez avec iotop et lsof."
    },
    cpu_bound: {
      name: "Calcul intensif CPU (Compilation / IA)",
      load: "4.05, 3.90, 2.80 (sur 4 cœurs)",
      cpuUs: 94, cpuSy: 5, cpuWa: 0,
      ramUsed: 52, ramCache: 30, ramFree: 18, ramAvail: 45,
      swapUsed: 0,
      lsofLine: "python3 7104 student  mem   REG   259,2  420M /usr/lib/libopenblas.so",
      diag: "Saturation CPU en espace utilisateur (%us = 94 %) : utilisez nice -n 15 ou renice pour laisser la priorité aux services interactifs."
    },
    deleted_open: {
      name: "Disque plein fantôme (Fichier supprimé mais ouvert !)",
      load: "0.85, 0.70, 0.65 (sur 4 cœurs)",
      cpuUs: 15, cpuSy: 6, cpuWa: 12,
      ramUsed: 88, ramCache: 8, ramFree: 4, ramAvail: 9,
      swapUsed: 68,
      lsofLine: "app_srv 3910 student    3w  REG   259,2  18.0G /var/log/app.log (deleted)",
      diag: "CLASSIQUE D'ADMIN : un fichier de 18 Go a été supprimé avec rm, mais le démon PID 3910 garde le descripteur ouvert ! Seul lsof +L1 le révèle."
    }
  };

  const state = { prof: "healthy_cache", niceVal: 0 };
  const root = document.createElement("div");
  root.className = "lx-sim";
  target.appendChild(root);

  function render() {
    const p = profiles[state.prof];
    const cpuShare = Math.round(100 / (1 + Math.pow(1.25, state.niceVal)));

    root.innerHTML = `
      <div class="lx-toolbar">
        <span class="lx-toolbar-label">Profil système observé :</span>
        <button type="button" class="lx-btn ${state.prof === "healthy_cache" ? "is-active" : ""}" data-p="healthy_cache" data-variant="success">
          <i class="bi bi-memory"></i> Cache RAM sain ("Linux ate my RAM")
        </button>
        <button type="button" class="lx-btn ${state.prof === "io_bottleneck" ? "is-active" : ""}" data-p="io_bottleneck" data-variant="warning">
          <i class="bi bi-hdd"></i> Saturation Disque (%wa)
        </button>
        <button type="button" class="lx-btn ${state.prof === "cpu_bound" ? "is-active" : ""}" data-p="cpu_bound" data-variant="cyan">
          <i class="bi bi-cpu"></i> Calcul CPU (%us)
        </button>
        <button type="button" class="lx-btn ${state.prof === "deleted_open" ? "is-active" : ""}" data-p="deleted_open" data-variant="danger">
          <i class="bi bi-file-earmark-x"></i> Fichier (deleted) lsof
        </button>
      </div>

      <div class="lx-controls">
        <div class="lx-control-group">
          <div class="lx-control-head">
            <span>Courtoisie CPU (nice / renice : -20 prioritaire root → +19 très courtois)</span>
            <span class="lx-control-val">NI = ${state.niceVal > 0 ? `+${state.niceVal}` : state.niceVal} (~${cpuShare} % part CPU face à NI=0)</span>
          </div>
          <input type="range" class="lx-range" min="-20" max="19" step="1" value="${state.niceVal}" data-in="nice" />
        </div>
        <div class="lx-control-group">
          <div class="lx-control-head"><span>Load Average (1m, 5m, 15m)</span><span class="lx-control-val">${esc(p.load)}</span></div>
          <div class="small">${state.niceVal < 0 ? '<i class="bi bi-exclamation-triangle-fill me-1"></i>Une valeur négative (< 0) exige sudo/root !' : "Tout utilisateur standard peut augmenter sa courtoisie (>= 0)."}</div>
        </div>
      </div>

      <div class="lx-grid-3">
        <div class="lx-card">
          <div class="lx-card-head">
            <span class="lx-card-title">CPU : us ${p.cpuUs}% · sy ${p.cpuSy}% · wa ${p.cpuWa}%</span>
            <span class="lx-pill" data-tone="${p.cpuWa > 30 ? "danger" : "info"}">${p.cpuWa > 30 ? "I/O Wait !" : "Nominal"}</span>
          </div>
          <div class="lx-bar-track"><div class="lx-bar-fill" data-tone="${p.cpuWa > 30 ? "danger" : "cyan"}" data-lx-fill="${p.cpuUs + p.cpuSy + p.cpuWa}"></div></div>
          <div class="lx-card-body"><code>us</code> = code utilisateur · <code>sy</code> = noyau · <code>wa</code> = attente E/S disque.</div>
        </div>

        <div class="lx-card">
          <div class="lx-card-head">
            <span class="lx-card-title">RAM Available : ${p.ramAvail}% (Free : ${p.ramFree}%)</span>
            <span class="lx-pill" data-tone="${p.ramAvail < 15 ? "danger" : "ok"}">Cache : ${p.ramCache}%</span>
          </div>
          <div class="lx-bar-track"><div class="lx-bar-fill" data-tone="${p.ramAvail < 15 ? "danger" : "ok"}" data-lx-fill="${p.ramUsed}"></div></div>
          <div class="lx-card-body">Regardez toujours la colonne <code>available</code> de <code>free -h</code>, jamais <code>free</code> !</div>
        </div>

        <div class="lx-card">
          <div class="lx-card-head">
            <span class="lx-card-title">Swap utilisé : ${p.swapUsed}%</span>
            <span class="lx-pill" data-tone="${p.swapUsed > 40 ? "warn" : "ok"}">${p.swapUsed > 40 ? "Pression RAM" : "0 ralentissement"}</span>
          </div>
          <div class="lx-bar-track"><div class="lx-bar-fill" data-tone="${p.swapUsed > 40 ? "orange" : "ok"}" data-lx-fill="${p.swapUsed}"></div></div>
          <div class="lx-card-body">Débordement sur disque lorsque la RAM vive vient réellement à manquer.</div>
        </div>
      </div>

      <div class="lx-console">
        <div class="lx-console-line" data-stream="prompt">$ lsof | head -n 2</div>
        <div class="lx-console-line" data-stream="info">${esc(p.lsofLine)}</div>
        <div class="lx-console-line" data-stream="${state.prof === "deleted_open" || state.prof === "io_bottleneck" ? "warn" : "ok"}">› ${esc(p.diag)}</div>
      </div>
    `;

    applyBars(root);

    root.querySelectorAll("[data-p]").forEach((b) => {
      b.addEventListener("click", () => {
        state.prof = b.dataset.p;
        render();
      });
    });
    root.querySelector('[data-in="nice"]')?.addEventListener("input", (e) => {
      state.niceVal = Number(e.target.value);
      render();
    });
  }

  render();
  return { destroy() { target.innerHTML = ""; } };
}

// ==========================================================================
// 6.1 LES 5 ÉTAPES D'EXPANSION DU SHELL BASH & QUOTAGE ('...' vs "..." vs NU)
// Aligné sur la section 2.2 du rapport !
// ==========================================================================

export function createShellExpansionSimulator(container) {
  const target = resolveTarget(container);
  if (!target) return null;
  target.innerHTML = "";

  const state = { quoteMode: "double" };

  const modes = {
    unquoted: {
      title: "Sans guillemets (DANGER : Word Splitting + Globbing !)",
      line: 'rm $cible',
      step1: "rm $cible   (aucune accolade)",
      step2: "rm Rapport Final *.txt   ($cible remplacé par sa valeur)",
      step3: "[rm] [Rapport] [Final] [*.txt]   (IFS coupe sur les espaces !)",
      step4: "[rm] [Rapport] [Final] [notes.txt] [bilan.txt]   (*.txt développe TOUS les .txt !)",
      argv: ["rm", "Rapport", "Final", "notes.txt", "bilan.txt"],
      verdict: "CATASTROPHE : au lieu de supprimer un seul fichier, rm tente de supprimer 'Rapport', 'Final' ET tous vos fichiers .txt du dossier !",
      tone: "danger"
    },
    double: {
      title: 'Guillemets doubles "..." (RECOMMANDÉ : Interpolation protégée)',
      line: 'rm "$cible"',
      step1: 'rm "$cible"   (aucune accolade)',
      step2: 'rm "Rapport Final *.txt"   ($cible évalué à l\'intérieur de "...")',
      step3: '[rm] ["Rapport Final *.txt"]   (Word splitting DÉSACTIVÉ par "...")',
      step4: '[rm] ["Rapport Final *.txt"]   (Globbing * DÉSACTIVÉ par "...")',
      argv: ["rm", "Rapport Final *.txt"],
      verdict: "SÉCURITÉ MAXIMALE : la variable est bien remplacée par sa valeur, mais espaces et caractères génériques restent scellés en UN SEUL argument !",
      tone: "ok"
    },
    single: {
      title: "Guillemets simples '...' (100 % Littéral : zéro interprétation)",
      line: "rm '$cible'",
      step1: "rm '$cible'",
      step2: "rm '$cible'   ($ n'est PAS interprété entre guillemets simples !)",
      step3: "[rm] ['$cible']   (aucun découpage)",
      step4: "[rm] ['$cible']   (aucun globbing)",
      argv: ["rm", "$cible"],
      verdict: "LITTÉRAL PUR : la commande cherche un fichier littéralement baptisé « $cible » avec un signe dollar. Parfait pour les regex grep ou awk !",
      tone: "info"
    }
  };

  const root = document.createElement("div");
  root.className = "lx-sim";
  target.appendChild(root);

  function render() {
    const m = modes[state.quoteMode];

    root.innerHTML = `
      <div class="lx-toolbar">
        <span class="lx-toolbar-label">Contexte : <code>cible="Rapport Final *.txt"</code> → Tester :</span>
        <button type="button" class="lx-btn ${state.quoteMode === "double" ? "is-active" : ""}" data-q="double" data-variant="success">
          <i class="bi bi-shield-lock"></i> rm "$cible" (Doubles)
        </button>
        <button type="button" class="lx-btn ${state.quoteMode === "unquoted" ? "is-active" : ""}" data-q="unquoted" data-variant="danger">
          <i class="bi bi-exclamation-triangle"></i> rm $cible (Non quoté !)
        </button>
        <button type="button" class="lx-btn ${state.quoteMode === "single" ? "is-active" : ""}" data-q="single" data-variant="cyan">
          <i class="bi bi-code"></i> rm '$cible' (Simples)
        </button>
      </div>

      <div class="lx-diagram-panel">
        <div class="lx-diagram-caption">
          <span>Pipeline Séquentiel des 5 Expansions du Parseur Bash</span>
          <span class="lx-pill" data-tone="${m.tone}">${esc(m.line)}</span>
        </div>
        <svg class="lx-svg" viewBox="0 0 880 86" role="img" aria-label="Les 5 étapes séquentielles d'expansion de Bash jusqu'au tableau argv">
          ${svgDefs("exp")}
          <rect x="10" y="14" width="150" height="58" rx="7" class="lx-svg-box" data-tone="muted"></rect>
          <text x="85" y="37" text-anchor="middle" class="lx-svg-title">1. Accolades</text>
          <text x="85" y="56" text-anchor="middle" class="lx-svg-sub">{a,b} → a b</text>

          <rect x="188" y="14" width="160" height="58" rx="7" class="lx-svg-box" data-tone="${state.quoteMode === "single" ? "muted" : "cyan"}" data-active="${state.quoteMode !== "single"}"></rect>
          <text x="268" y="37" text-anchor="middle" class="lx-svg-title">2. $var &amp; $(cmd)</text>
          <text x="268" y="56" text-anchor="middle" class="lx-svg-sub">${state.quoteMode === "single" ? "Bloqué par '...'" : "Évalué ici"}</text>

          <rect x="376" y="14" width="156" height="58" rx="7" class="lx-svg-box" data-tone="${state.quoteMode === "unquoted" ? "red" : "green"}" data-active="${state.quoteMode === "unquoted"}"></rect>
          <text x="454" y="37" text-anchor="middle" class="lx-svg-title">3. Word Split</text>
          <text x="454" y="56" text-anchor="middle" class="lx-svg-sub">${state.quoteMode === "unquoted" ? "Coupe sur IFS !" : "Protégé (scellé)"}</text>

          <rect x="560" y="14" width="146" height="58" rx="7" class="lx-svg-box" data-tone="${state.quoteMode === "unquoted" ? "red" : "green"}" data-active="${state.quoteMode === "unquoted"}"></rect>
          <text x="633" y="37" text-anchor="middle" class="lx-svg-title">4. Globbing *</text>
          <text x="633" y="56" text-anchor="middle" class="lx-svg-sub">${state.quoteMode === "unquoted" ? "Développe *.txt !" : "Protégé"}</text>

          <rect x="734" y="14" width="136" height="58" rx="7" class="lx-svg-box" data-tone="${state.quoteMode === "unquoted" ? "red" : "blue"}" data-active="true"></rect>
          <text x="802" y="37" text-anchor="middle" class="lx-svg-title">5. argv[]</text>
          <text x="802" y="56" text-anchor="middle" class="lx-svg-code">${m.argv.length} jetons finaux</text>

          <path d="M 160 43 L 186 43" class="lx-svg-edge" data-tone="cyan" marker-end="url(#exp-arr-cyan)"></path>
          <path d="M 348 43 L 374 43" class="lx-svg-edge" data-tone="cyan" marker-end="url(#exp-arr-cyan)"></path>
          <path d="M 532 43 L 558 43" class="lx-svg-edge" data-tone="${state.quoteMode === "unquoted" ? "red" : "green"}" data-flow="active" marker-end="url(#exp-arr-${state.quoteMode === "unquoted" ? "red" : "green"})"></path>
          <path d="M 706 43 L 732 43" class="lx-svg-edge" data-tone="${state.quoteMode === "unquoted" ? "red" : "blue"}" data-flow="active" marker-end="url(#exp-arr-${state.quoteMode === "unquoted" ? "red" : "blue"})"></path>
        </svg>
      </div>

      <div class="lx-table-wrap">
        <table class="lx-table">
          <thead>
            <tr>
              <th>Ordre séquentiel du parseur Bash</th>
              <th>État de la ligne de commande</th>
            </tr>
          </thead>
          <tbody>
            <tr><td>1. Expansion d'accolades {a,b}</td><td>${esc(m.step1)}</td></tr>
            <tr data-state="ok"><td>2. Tilde ~, Variables $var, $(cmd), $((math))</td><td>${esc(m.step2)}</td></tr>
            <tr data-state="${state.quoteMode === "unquoted" ? "danger" : ""}"><td>3. Découpage en mots (Word Splitting IFS)</td><td>${esc(m.step3)}</td></tr>
            <tr data-state="${state.quoteMode === "unquoted" ? "danger" : ""}"><td>4. Expansion des chemins (Globbing *, ?)</td><td>${esc(m.step4)}</td></tr>
            <tr><td>5. Suppression finale des guillemets → argv[]</td><td>${m.argv.map((a, i) => `argv[${i}]="${esc(a)}"`).join("  ")}</td></tr>
          </tbody>
        </table>
      </div>

      <div class="lx-card" data-state="${m.tone}">
        <div class="lx-card-head">
          <span class="lx-card-title"><i class="bi bi-check2-square"></i> Tableau <code>argv[]</code> réellement transmis au noyau</span>
          <span class="lx-pill" data-tone="${m.tone}">${m.argv.length - 1} paramètre(s) reçu(s) par rm</span>
        </div>
        <div class="lx-card-body">${esc(m.verdict)}</div>
      </div>
    `;

    root.querySelectorAll("[data-q]").forEach((b) => {
      b.addEventListener("click", () => {
        state.quoteMode = b.dataset.q;
        render();
      });
    });
  }

  render();
  return { destroy() { target.innerHTML = ""; } };
}

// ==========================================================================
// 6.2 MÉCANIQUE DU SHEBANG (0x23 0x21) & PARAMÈTRES POSITIONNELS ($0, $#, "$@")
// ==========================================================================

export function createScriptArgsSimulator(container) {
  const target = resolveTarget(container);
  if (!target) return null;
  target.innerHTML = "";

  const invocations = {
    quoted_args: {
      shebang: "#!/usr/bin/env bash",
      cmd: './sauvegarde.sh "Mon Dossier" /tmp/archive.tar.gz --verbose',
      arg0: "./sauvegarde.sh",
      args: ["Mon Dossier", "/tmp/archive.tar.gz", "--verbose"]
    },
    posix_sh: {
      shebang: "#!/bin/sh",
      cmd: "./verifier-portabilite.sh config.yml",
      arg0: "./verifier-portabilite.sh",
      args: ["config.yml"]
    },
    no_args: {
      shebang: "#!/bin/bash",
      cmd: "./sauvegarde.sh",
      arg0: "./sauvegarde.sh",
      args: []
    }
  };

  const state = { inv: "quoted_args" };
  const root = document.createElement("div");
  root.className = "lx-sim";
  target.appendChild(root);

  function render() {
    const cur = invocations[state.inv];
    const interp = cur.shebang.replace("#!", "");

    root.innerHTML = `
      <div class="lx-toolbar">
        <span class="lx-toolbar-label">Ligne d'appel testée :</span>
        <button type="button" class="lx-btn ${state.inv === "quoted_args" ? "is-active" : ""}" data-inv="quoted_args" data-variant="success">
          3 arguments (dont 1 avec espace)
        </button>
        <button type="button" class="lx-btn ${state.inv === "posix_sh" ? "is-active" : ""}" data-inv="posix_sh" data-variant="cyan">
          #!/bin/sh (Strictement POSIX)
        </button>
        <button type="button" class="lx-btn ${state.inv === "no_args" ? "is-active" : ""}" data-inv="no_args" data-variant="warning">
          0 argument ($# = 0)
        </button>
      </div>

      <div class="lx-console">
        <div class="lx-console-line" data-stream="prompt">1. En-tête binaire lu par execve() : octets magiques 0x23 ('#') 0x21 ('!') → ${esc(cur.shebang)}</div>
        <div class="lx-console-line" data-stream="info">2. Le noyau exécute réellement     : ${esc(interp)} ${esc(cur.arg0)} ${cur.args.map((a) => `"${esc(a)}"`).join(" ")}</div>
      </div>

      <div class="lx-token-strip">
        <div class="lx-token-box" data-tone="violet">
          <span class="lx-token-k">$0 (Script)</span>
          <span class="lx-token-v" data-tone="violet">${esc(cur.arg0)}</span>
        </div>
        <div class="lx-token-box" data-tone="yellow">
          <span class="lx-token-k">$# (Total)</span>
          <span class="lx-token-v" data-tone="yellow">${cur.args.length}</span>
        </div>
        <div class="lx-token-box" data-tone="cyan">
          <span class="lx-token-k">$$ (PID)</span>
          <span class="lx-token-v" data-tone="cyan">6142</span>
        </div>
        ${cur.args
          .map(
            (a, idx) => `<div class="lx-token-box" data-tone="green">
              <span class="lx-token-k">$${idx + 1}</span>
              <span class="lx-token-v" data-tone="green">"${esc(a)}"</span>
            </div>`
          )
          .join("")}
      </div>

      <div class="lx-grid-2">
        <div class="lx-card" data-state="ok">
          <div class="lx-card-title"><i class="bi bi-check-circle"></i> Boucle <code>for x in "$@"</code> (Recommandé)</div>
          <div class="lx-card-body">
            Préserve chaque paramètre intact (${cur.args.length} tour(s) de boucle) :<br>
            ${cur.args.length ? cur.args.map((a, i) => `Tour ${i + 1} : <code>${esc(a)}</code>`).join(" · ") : "<em>0 tour exécuté proprement</em>"}
          </div>
        </div>
        <div class="lx-card" data-state="warn">
          <div class="lx-card-title"><i class="bi bi-exclamation-diamond"></i> Piège <code>for x in $*</code> ou <code>"$*"</code></div>
          <div class="lx-card-body">
            Sans guillemets, <code>$*</code> re-découpe <code>"Mon Dossier"</code> en 2 mots séparés ; avec <code>"$*"</code>, tout fusionne en UNE seule chaîne unique ! Utilisez toujours <code>"$@"</code>.
          </div>
        </div>
      </div>
    `;

    root.querySelectorAll("[data-inv]").forEach((b) => {
      b.addEventListener("click", () => {
        state.inv = b.dataset.inv;
        render();
      });
    });
  }

  render();
  return { destroy() { target.innerHTML = ""; } };
}

// ==========================================================================
// 6.3 TRACEUR PAS-À-PAS : CODES DE RETOUR $?, [ vs [[ & BOUCLES ARITHMÉTIQUES
// Aligné sur la section 3.1 du rapport !
// ==========================================================================

export function createBashControlFlowSimulator(container) {
  const target = resolveTarget(container);
  if (!target) return null;
  target.innerHTML = "";

  const scenarios = {
    user_check: {
      title: "Tester une commande avec if (id \"$user\" &>/dev/null)",
      inputDesc: 'user="student" (existe dans /etc/passwd)',
      code: 'if id "$user" >/dev/null 2>&1; then\n  echo "Compte valide"\nelse\n  echo "Compte absent"\nfi',
      exitCode: 0,
      branch: "Branche THEN exécutée (car $? == 0 signifie VRAI / SUCCÈS sous UNIX !)",
      stdout: "Compte valide",
      tone: "ok"
    },
    single_bracket_bug: {
      title: "Piège du crochet simple [ $f = ... ] avec variable vide",
      inputDesc: 'fichier="" (variable vide non guillemetée dans [ ... ])',
      code: 'if [ -f $fichier ] && [ $fichier = "test.txt" ]; then\n  echo "Trouvé"\nfi',
      exitCode: 2,
      branch: "ERREUR DE SYNTAXE : bash: [: =: unary operator expected !",
      stdout: "(Crash du test : sans guillemets, [ $fichier = \"test.txt\" ] devient [ = \"test.txt\" ] !)",
      tone: "danger"
    },
    double_bracket_safe: {
      title: "Sécurité du mot-clé Bash [[ ... ]] vs POSIX [ \"$f\" ]",
      inputDesc: 'fichier="mon rapport.txt" (contient un espace)',
      code: 'if [[ -f $fichier && $fichier == *.txt ]]; then\n  echo "Fichier texte prêt"\nfi',
      exitCode: 0,
      branch: "Évaluation sûre : [[ est un mot-clé du shell qui désactive le Word Splitting et gère les motifs !",
      stdout: "Fichier texte prêt  (Note : pour un script #!/bin/sh POSIX, écrivez [ -f \"$fichier\" ])",
      tone: "info"
    },
    even_loop: {
      title: "Boucle for + Arithmétique entière $((i % 2))",
      inputDesc: "Filtrage des nombres pairs de 0 à 6",
      code: 'for i in 0 1 2 3 4 5 6; do\n  if [ $((i % 2)) -eq 0 ]; then\n    echo -n "$i "\n  fi\ndone',
      exitCode: 0,
      branch: "4 itérations où $((i % 2)) vaut 0 (-eq 0 renvoie $? = 0)",
      stdout: "0 2 4 6",
      tone: "ok"
    }
  };

  const state = { sc: "user_check" };
  const root = document.createElement("div");
  root.className = "lx-sim";
  target.appendChild(root);

  function render() {
    const s = scenarios[state.sc];

    root.innerHTML = `
      <div class="lx-toolbar">
        <span class="lx-toolbar-label">Scénario de contrôle :</span>
        <button type="button" class="lx-btn ${state.sc === "user_check" ? "is-active" : ""}" data-sc="user_check" data-variant="success">
          if id "$user" ($? = 0)
        </button>
        <button type="button" class="lx-btn ${state.sc === "single_bracket_bug" ? "is-active" : ""}" data-sc="single_bracket_bug" data-variant="danger">
          Piège [ $var ] non quoté
        </button>
        <button type="button" class="lx-btn ${state.sc === "double_bracket_safe" ? "is-active" : ""}" data-sc="double_bracket_safe" data-variant="cyan">
          [[ ... ]] vs [ "$var" ]
        </button>
        <button type="button" class="lx-btn ${state.sc === "even_loop" ? "is-active" : ""}" data-sc="even_loop" data-variant="violet">
          Boucle for &amp; $((i % 2))
        </button>
      </div>

      <div class="lx-grid-2">
        <div class="lx-console">
          <div class="lx-console-line" data-stream="muted"># Contexte : ${esc(s.inputDesc)}</div>
          <div class="lx-console-line" data-stream="prompt">${esc(s.code)}</div>
        </div>
        <div class="lx-card" data-state="${s.tone}">
          <div class="lx-card-head">
            <span class="lx-card-title"><i class="bi bi-cpu"></i> Trace d'Exécution</span>
            <span class="lx-pill" data-tone="${s.exitCode === 0 ? "ok" : "danger"}">$? = ${s.exitCode}</span>
          </div>
          <div class="lx-card-body">
            <div><strong>Décision :</strong> ${esc(s.branch)}</div>
            <div class="mt-1"><strong>Sortie :</strong> <code>${esc(s.stdout)}</code></div>
          </div>
        </div>
      </div>
    `;

    root.querySelectorAll("[data-sc]").forEach((b) => {
      b.addEventListener("click", () => {
        state.sc = b.dataset.sc;
        render();
      });
    });
  }

  render();
  return { destroy() { target.innerHTML = ""; } };
}
