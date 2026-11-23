// ==========================================================================
// linux-streams-security.js — Simulateurs visuels interactifs (Ch. 3 & Ch. 4)
// Modules : Modes Vim, Descripteurs 0/1/2 & Pipes, Pipelines Regex access.log,
//           Identités /etc/passwd, Permissions POSIX/umask/SUID, Délégation sudo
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

// ==========================================================================
// 3.1 AUTOMATE DES MODES DE VIM & SURVIE EN ÉDITEUR CONSOLE
// ==========================================================================

export function createVimModalSimulator(container) {
  const target = resolveTarget(container);
  if (!target) return null;
  target.innerHTML = "";

  const state = {
    mode: "normal",
    statusBar: "-- NORMAL -- (Les touches sont des commandes de déplacement ou d'édition, pas du texte !)",
    lastAction: "Ouverture de vim notes.txt → arrivée systématique en Mode Normal.",
    buffer: ["Ligne 1 : Configuration initiale", "Ligne 2 : Serveur prêt"]
  };

  const root = document.createElement("div");
  root.className = "lx-sim";
  target.appendChild(root);

  function triggerKey(k) {
    if (k === "esc") {
      state.mode = "normal";
      state.statusBar = "-- NORMAL -- (Position de repli universelle !)";
      state.lastAction = "Touche Échap (Esc) : retour immédiat et garanti au Mode Normal depuis n'importe où.";
    } else if (k === "i") {
      if (state.mode === "normal") {
        state.mode = "insert";
        state.statusBar = "-- INSERTION -- (Saisie libre au clavier comme dans nano)";
        state.lastAction = "Touche 'i' depuis Normal : bascule en Mode Insertion devant le curseur.";
      } else {
        state.lastAction = "Déjà hors du Mode Normal : appuyez d'abord sur Échap avant de lancer une commande Normal !";
      }
    } else if (k === "v") {
      if (state.mode === "normal") {
        state.mode = "visual";
        state.statusBar = "-- VISUEL -- (Déplacez les flèches pour surligner un bloc)";
        state.lastAction = "Touche 'v' depuis Normal : active la sélection visuelle de texte.";
      } else {
        state.lastAction = "Appuyez d'abord sur Échap pour revenir en Mode Normal avant 'v'.";
      }
    } else if (k === "dd") {
      if (state.mode === "normal") {
        state.lastAction = "Commande 'dd' en Mode Normal : coupe la ligne courante entière ('u' pour annuler !).";
      } else if (state.mode === "insert") {
        state.lastAction = "PIÈGE CLASSIQUE : en Mode Insertion, taper 'dd' écrit littéralement les lettres « dd » dans le fichier !";
      } else {
        state.lastAction = "Revenez en Mode Normal avec Échap avant d'utiliser 'dd'.";
      }
    } else if (k === "wq") {
      state.mode = "command";
      state.statusBar = ":wq  [Entrée] → Écrit sur le disque (Write) et Quitte (Quit)";
      state.lastAction = "Séquence Échap puis ':wq' : sauvegarde proprement vos modifications et rend la main au Shell.";
    } else if (k === "qbang") {
      state.mode = "command";
      state.statusBar = ":q!  [Entrée] → Quitte IMMÉDIATEMENT sans sauvegarder (sortie de secours !)";
      state.lastAction = "Séquence Échap puis ':q!' : abandonne toute modification accidentelle et ferme Vim sans erreur.";
    }
    render();
  }

  function render() {
    const m = state.mode;

    root.innerHTML = `
      <div class="lx-toolbar">
        <span class="lx-toolbar-label">Presser une touche :</span>
        <button type="button" class="lx-btn" data-key="esc" data-variant="success"><i class="bi bi-escape"></i> Échap (Retour Normal)</button>
        <button type="button" class="lx-btn" data-key="i" data-variant="cyan"><i class="bi bi-cursor-text"></i> i (Insérer texte)</button>
        <button type="button" class="lx-btn" data-key="v" data-variant="violet"><i class="bi bi-bounding-box"></i> v (Sélection Visuelle)</button>
        <button type="button" class="lx-btn" data-key="dd" data-variant="warning"><i class="bi bi-scissors"></i> dd (Couper ligne)</button>
        <button type="button" class="lx-btn" data-key="wq" data-variant="success"><i class="bi bi-check2-circle"></i> :wq (Sauver &amp; Quitter)</button>
        <button type="button" class="lx-btn" data-key="qbang" data-variant="danger"><i class="bi bi-door-open"></i> :q! (Quitter sans sauver)</button>
      </div>

      <div class="lx-diagram-panel">
        <div class="lx-diagram-caption">
          <span>Automate à États Finis de Vim — Le Mode Normal est le carrefour central</span>
          <span class="lx-pill" data-tone="${m === "normal" ? "ok" : m === "insert" ? "cyan" : m === "visual" ? "violet" : "orange"}">Mode actif : ${m.toUpperCase()}</span>
        </div>
        <svg class="lx-svg" viewBox="0 0 860 195" role="img" aria-label="Graphe des modes de Vim : Normal, Insertion, Visuel et Commande">
          ${svgDefs("vim")}
          <!-- Normal central -->
          <rect x="292" y="62" width="276" height="72" rx="10" class="lx-svg-box" data-tone="green" data-active="${m === "normal"}"></rect>
          <text x="430" y="92" text-anchor="middle" class="lx-svg-title" data-tone="green">MODE NORMAL (Pivot)</text>
          <text x="430" y="114" text-anchor="middle" class="lx-svg-code">h j k l · dd · yy · p · u · /motif</text>

          <!-- Insertion gauche -->
          <rect x="18" y="62" width="196" height="72" rx="10" class="lx-svg-box" data-tone="cyan" data-active="${m === "insert"}"></rect>
          <text x="116" y="92" text-anchor="middle" class="lx-svg-title" data-tone="cyan">MODE INSERTION</text>
          <text x="116" y="114" text-anchor="middle" class="lx-svg-code">Frappe normale du texte</text>

          <!-- Commande droite haut -->
          <rect x="646" y="16" width="196" height="68" rx="10" class="lx-svg-box" data-tone="orange" data-active="${m === "command"}"></rect>
          <text x="744" y="44" text-anchor="middle" class="lx-svg-title" data-tone="orange">LIGNE DE COMMANDE (:)</text>
          <text x="744" y="65" text-anchor="middle" class="lx-svg-code">:w · :q · :wq · :q!</text>

          <!-- Visuel droite bas -->
          <rect x="646" y="110" width="196" height="68" rx="10" class="lx-svg-box" data-tone="violet" data-active="${m === "visual"}"></rect>
          <text x="744" y="138" text-anchor="middle" class="lx-svg-title" data-tone="violet">MODE VISUEL</text>
          <text x="744" y="159" text-anchor="middle" class="lx-svg-code">v (caractères) · V (lignes)</text>

          <!-- Transitions -->
          <path d="M 292 84 L 216 84" class="lx-svg-edge" data-tone="cyan" data-flow="${m === "insert" ? "active" : ""}" marker-end="url(#vim-arr-cyan)"></path>
          <text x="254" y="75" text-anchor="middle" class="lx-svg-code" data-tone="cyan">i, a, o</text>

          <path d="M 214 112 L 290 112" class="lx-svg-edge" data-tone="green" data-flow="${m === "normal" ? "active" : ""}" marker-end="url(#vim-arr-green)"></path>
          <text x="254" y="129" text-anchor="middle" class="lx-svg-code" data-tone="green">Échap</text>

          <path d="M 568 80 L 644 52" class="lx-svg-edge" data-tone="orange" data-flow="${m === "command" ? "active" : ""}" marker-end="url(#vim-arr-orange)"></path>
          <text x="604" y="57" text-anchor="middle" class="lx-svg-code" data-tone="orange">:</text>

          <path d="M 568 116 L 644 142" class="lx-svg-edge" data-tone="violet" data-flow="${m === "visual" ? "active" : ""}" marker-end="url(#vim-arr-violet)"></path>
          <text x="605" y="148" text-anchor="middle" class="lx-svg-code" data-tone="violet">v / Échap</text>
        </svg>
      </div>

      <div class="lx-console">
        <div class="lx-console-line" data-stream="muted">~  ${esc(state.buffer[0])}</div>
        <div class="lx-console-line" data-stream="muted">~  ${esc(state.buffer[1])}</div>
        <div class="lx-console-line" data-stream="info">${esc(state.statusBar)}</div>
        <div class="lx-console-line" data-stream="ok">› ${esc(state.lastAction)}</div>
      </div>
    `;

    root.querySelectorAll("[data-key]").forEach((b) => {
      b.addEventListener("click", () => triggerKey(b.dataset.key));
    });
  }

  render();
  return { destroy() { target.innerHTML = ""; } };
}

// ==========================================================================
// 3.2 ROUTEUR DES 3 FLUX STANDARD (0 stdin, 1 stdout, 2 stderr), 2>&1, | & tee
// Inspiré directement et enrichi depuis l'Abrégé Polytech p. 6 !
// ==========================================================================

export function createFdStreamRouterSimulator(container) {
  const target = resolveTarget(container);
  if (!target) return null;
  target.innerHTML = "";

  const configs = {
    default_tty: {
      cmd: "ls rapport.txt introuvable.txt",
      fd0: "Clavier (/dev/pts/0)",
      fd1Target: "tty",
      fd2Target: "tty",
      pipeMode: "none",
      screenLines: [
        { s: "ok", t: "[stdout fd=1] rapport.txt" },
        { s: "stderr", t: "[stderr fd=2] ls: impossible d'accéder à 'introuvable.txt': Aucun fichier" }
      ],
      fileLines: [],
      explain: "Par défaut, stdout (1) ET stderr (2) s'affichent tous les deux sur l'écran du terminal, mais voyagent dans deux canaux séparés !"
    },
    split_err: {
      cmd: "ls rapport.txt introuvable.txt > propre.txt 2> erreurs.log",
      fd0: "Clavier (/dev/pts/0)",
      fd1Target: "file",
      fd2Target: "errfile",
      pipeMode: "none",
      screenLines: [{ s: "muted", t: "(Écran silencieux : les deux flux sont aiguillés vers des fichiers dédiés)" }],
      fileLines: [
        { s: "ok", t: "propre.txt  ← rapport.txt" },
        { s: "stderr", t: "erreurs.log ← ls: impossible d'accéder à 'introuvable.txt'" }
      ],
      explain: "Séparation chirurgicale : les résultats valides vont dans propre.txt tandis que les diagnostics d'erreurs sont isolés dans erreurs.log."
    },
    merge_ok: {
      cmd: "ls rapport.txt introuvable.txt > tout.log 2>&1   # (ou &> tout.log en Bash)",
      fd0: "Clavier (/dev/pts/0)",
      fd1Target: "file",
      fd2Target: "file",
      pipeMode: "none",
      screenLines: [{ s: "muted", t: "(Écran silencieux : stdout ET stderr sont fusionnés dans tout.log)" }],
      fileLines: [
        { s: "ok", t: "tout.log ← rapport.txt" },
        { s: "stderr", t: "tout.log ← ls: impossible d'accéder à 'introuvable.txt'" }
      ],
      explain: "ORDRE CORRECT (gauche → droite) : d'abord fd[1] pointe vers tout.log, PUIS 2>&1 copie la cible actuelle de fd[1] dans fd[2]. Les deux arrivent dans tout.log !"
    },
    merge_trap: {
      cmd: "ls rapport.txt introuvable.txt 2>&1 > tout.log   # PIÈGE D'ORDRE !",
      fd0: "Clavier (/dev/pts/0)",
      fd1Target: "file",
      fd2Target: "tty",
      pipeMode: "none",
      screenLines: [{ s: "stderr", t: "[stderr fd=2 resté sur l'écran !] ls: impossible d'accéder à 'introuvable.txt'" }],
      fileLines: [{ s: "ok", t: "tout.log ← rapport.txt (seul stdout y est allé !)" }],
      explain: "PIÈGE CLASSIQUE : au moment où Bash lit 2>&1, fd[1] pointe ENCORE vers l'écran ! fd[2] copie donc l'écran, et seul fd[1] est ensuite redirigé vers tout.log."
    },
    dev_null: {
      cmd: "find /var -name '*.log' 2> /dev/null",
      fd0: "Clavier (/dev/pts/0)",
      fd1Target: "tty",
      fd2Target: "null",
      pipeMode: "none",
      screenLines: [{ s: "ok", t: "[stdout fd=1] /var/log/syslog   /var/log/auth.log" }],
      fileLines: [{ s: "muted", t: "/dev/null engloutit silencieusement tous les 'Permission non accordée' de stderr" }],
      explain: "Le périphérique spécial /dev/null absorbe et détruit instantanément tout ce qu'on lui écrit, gardant l'écran parfaitement lisible."
    },
    pipe_tee: {
      cmd: "ls rapport.txt introuvable.txt | tee trace.txt | wc -l",
      fd0: "Clavier (/dev/pts/0)",
      fd1Target: "pipe",
      fd2Target: "tty",
      pipeMode: "tee",
      screenLines: [
        { s: "stderr", t: "[stderr fd=2 contourne le pipe !] ls: impossible d'accéder à 'introuvable.txt'" },
        { s: "ok", t: "[stdout final de wc -l] 1" }
      ],
      fileLines: [{ s: "info", t: "trace.txt (copié en 'T' par tee) ← rapport.txt" }],
      explain: "Le tube | relie uniquement stdout (1) de la gauche à stdin (0) de la droite. L'utilitaire tee duplique le flux en 'T' vers trace.txt tout en le laissant continuer vers wc -l !"
    }
  };

  const state = { cfg: "default_tty" };
  const root = document.createElement("div");
  root.className = "lx-sim";
  target.appendChild(root);

  function render() {
    const c = configs[state.cfg];
    const y1 = c.fd1Target === "tty" ? 48 : c.fd1Target === "file" ? 118 : 185;
    const y2 = c.fd2Target === "tty" ? 48 : c.fd2Target === "file" || c.fd2Target === "errfile" ? 118 : 185;

    root.innerHTML = `
      <div class="lx-toolbar">
        <span class="lx-toolbar-label">Câblage des descripteurs :</span>
        <button type="button" class="lx-btn ${state.cfg === "default_tty" ? "is-active" : ""}" data-cfg="default_tty">Défaut (0, 1, 2)</button>
        <button type="button" class="lx-btn ${state.cfg === "split_err" ? "is-active" : ""}" data-cfg="split_err" data-variant="cyan">&gt; ok 2&gt; err</button>
        <button type="button" class="lx-btn ${state.cfg === "merge_ok" ? "is-active" : ""}" data-cfg="merge_ok" data-variant="success">&gt; f 2&gt;&amp;1 (Bon ordre)</button>
        <button type="button" class="lx-btn ${state.cfg === "merge_trap" ? "is-active" : ""}" data-cfg="merge_trap" data-variant="danger">2&gt;&amp;1 &gt; f (Piège !)</button>
        <button type="button" class="lx-btn ${state.cfg === "dev_null" ? "is-active" : ""}" data-cfg="dev_null" data-variant="violet">2&gt; /dev/null</button>
        <button type="button" class="lx-btn ${state.cfg === "pipe_tee" ? "is-active" : ""}" data-cfg="pipe_tee" data-variant="warning">Pipe | &amp; tee</button>
      </div>

      <div class="lx-diagram-panel">
        <div class="lx-diagram-caption">
          <span>Table des Descripteurs Ouverts du Processus (0 stdin · 1 stdout · 2 stderr)</span>
          <span class="lx-pill" data-tone="info">${esc(c.cmd)}</span>
        </div>
        <svg class="lx-svg" viewBox="0 0 880 230" role="img" aria-label="Schéma d'aiguillage des descripteurs 0 stdin, 1 stdout et 2 stderr">
          ${svgDefs("fd")}
          <!-- Entrée fd 0 -->
          <rect x="18" y="88" width="165" height="56" rx="8" class="lx-svg-box" data-tone="blue"></rect>
          <text x="100" y="112" text-anchor="middle" class="lx-svg-title" data-tone="blue">0 : stdin</text>
          <text x="100" y="131" text-anchor="middle" class="lx-svg-sub">Clavier / &lt; fichier</text>

          <!-- Processus -->
          <rect x="248" y="64" width="215" height="104" rx="10" class="lx-svg-box" data-tone="cyan" data-active="true"></rect>
          <text x="355" y="92" text-anchor="middle" class="lx-svg-title" data-tone="cyan">PROCESSUS ACTIF</text>
          <text x="355" y="114" text-anchor="middle" class="lx-svg-code">fd[0] → lecture entrée</text>
          <text x="355" y="133" text-anchor="middle" class="lx-svg-code" data-tone="green">fd[1] → sortie normale</text>
          <text x="355" y="152" text-anchor="middle" class="lx-svg-code" data-tone="red">fd[2] → erreurs diag.</text>

          <!-- Destinations droite -->
          <rect x="620" y="20" width="240" height="54" rx="8" class="lx-svg-box" data-tone="${c.fd1Target === "tty" || c.fd2Target === "tty" ? "green" : "muted"}"></rect>
          <text x="740" y="44" text-anchor="middle" class="lx-svg-title">Écran Terminal (/dev/pts/0)</text>
          <text x="740" y="62" text-anchor="middle" class="lx-svg-sub">Affichage immédiat utilisateur</text>

          <rect x="620" y="90" width="240" height="54" rx="8" class="lx-svg-box" data-tone="${c.fd1Target === "file" || c.fd2Target === "file" || c.fd2Target === "errfile" || c.pipeMode === "tee" ? "yellow" : "muted"}"></rect>
          <text x="740" y="114" text-anchor="middle" class="lx-svg-title">Fichier(s) Disque (&gt; / &gt;&gt; / tee)</text>
          <text x="740" y="132" text-anchor="middle" class="lx-svg-sub">Persistance sur le système de fichiers</text>

          <rect x="620" y="160" width="240" height="54" rx="8" class="lx-svg-box" data-tone="${c.fd2Target === "null" || c.fd1Target === "pipe" ? "violet" : "muted"}"></rect>
          <text x="740" y="184" text-anchor="middle" class="lx-svg-title">${c.fd1Target === "pipe" ? "Tube Noyau | → tee → wc -l" : "Puits /dev/null (Trou noir)"}</text>
          <text x="740" y="202" text-anchor="middle" class="lx-svg-sub">${c.fd1Target === "pipe" ? "Tampon RAM noyau inter-processus" : "Octets détruits instantanément"}</text>

          <!-- Câbles -->
          <path d="M 183 116 L 246 116" class="lx-svg-edge" data-tone="blue" data-flow="active" marker-end="url(#fd-arr-blue)"></path>
          <path d="M 463 102 C 540 102, 545 ${y1}, 618 ${y1}" class="lx-svg-edge" data-tone="green" data-flow="active" marker-end="url(#fd-arr-green)"></path>
          <rect x="498" y="64" width="76" height="20" rx="10" class="lx-svg-box" data-tone="green"></rect>
          <text x="536" y="78" text-anchor="middle" class="lx-svg-code" data-tone="green">1 stdout</text>

          <path d="M 463 138 C 540 138, 545 ${y2}, 618 ${y2}" class="lx-svg-edge" data-tone="red" data-flow="active" marker-end="url(#fd-arr-red)"></path>
          <rect x="498" y="152" width="76" height="20" rx="10" class="lx-svg-box" data-tone="red"></rect>
          <text x="536" y="166" text-anchor="middle" class="lx-svg-code" data-tone="red">2 stderr</text>

          ${c.pipeMode === "tee" ? `<path d="M 740 160 L 740 146" class="lx-svg-edge" data-tone="yellow" data-flow="active" marker-end="url(#fd-arr-yellow)"></path>` : ""}
        </svg>
      </div>

      <div class="lx-grid-2">
        <div class="lx-console">
          <div class="lx-console-line" data-stream="prompt"><i class="bi bi-display me-1"></i>Sortie visible à l'écran :</div>
          ${c.screenLines.map((l) => `<div class="lx-console-line" data-stream="${l.s}">${esc(l.t)}</div>`).join("")}
        </div>
        <div class="lx-console">
          <div class="lx-console-line" data-stream="prompt"><i class="bi bi-hdd-fill me-1"></i>Fichiers disque / Périphériques :</div>
          ${c.fileLines.length ? c.fileLines.map((l) => `<div class="lx-console-line" data-stream="${l.s}">${esc(l.t)}</div>`).join("") : '<div class="lx-console-line" data-stream="muted">(Aucun fichier écrit sur le disque)</div>'}
        </div>
      </div>

      <div class="lx-card" data-state="${state.cfg === "merge_trap" ? "danger" : "info"}">
        <div class="lx-card-body"><strong>Mécanique noyau :</strong> ${esc(c.explain)}</div>
      </div>
    `;

    root.querySelectorAll("[data-cfg]").forEach((b) => {
      b.addEventListener("click", () => {
        state.cfg = b.dataset.cfg;
        render();
      });
    });
  }

  render();
  return { destroy() { target.innerHTML = ""; } };
}

// ==========================================================================
// 3.3 PIPELINES DE DONNÉES UNIX & TESTEUR REGEX SUR ACCESS.LOG
// ==========================================================================

export function createTextPipelineRegexSimulator(container) {
  const target = resolveTarget(container);
  if (!target) return null;
  target.innerHTML = "";

  const accessLog = [
    '192.168.1.10 - - [20/03/2026:12:34:56 +0000] "GET /index.html HTTP/1.1" 200 1234',
    '10.0.0.42 - - [20/03/2026:12:35:01 +0000] "GET /about.html HTTP/1.1" 404 456',
    '192.168.1.10 - - [20/03/2026:12:35:04 +0000] "POST /api/login HTTP/1.1" 500 892',
    '172.16.1.3 - - [20/03/2026:12:35:06 +0000] "GET /contact.html HTTP/1.1" 200 789',
    '10.0.0.42 - - [20/03/2026:12:35:09 +0000] "GET /admin.html HTTP/1.1" 404 456',
    '192.168.1.10 - - [20/03/2026:12:35:11 +0000] "GET /services.html HTTP/1.1" 200 1024',
    '10.0.0.42 - - [20/03/2026:12:35:15 +0000] "GET /secret.html HTTP/1.1" 404 456'
  ];

  const presets = {
    err_4xx_5xx: {
      label: "Erreurs HTTP 404/500",
      regex: '" (404|500) ',
      cutField: "none",
      useSort: false,
      useUniq: false
    },
    top_ips: {
      label: "Top IPs (cut | sort | uniq -c)",
      regex: "^[0-9.]+",
      cutField: "ip",
      useSort: true,
      useUniq: true
    },
    uniq_trap: {
      label: "Piège uniq SANS sort !",
      regex: "^[0-9.]+",
      cutField: "ip",
      useSort: false,
      useUniq: true
    },
    urls_html: {
      label: "Extraire pages .html",
      regex: "/[a-z_]+\\.html",
      cutField: "url",
      useSort: true,
      useUniq: false
    }
  };

  const state = { ...presets.top_ips, activePreset: "top_ips" };
  const root = document.createElement("div");
  root.className = "lx-sim";
  target.appendChild(root);

  function highlightLine(line, rx) {
    if (!rx) return esc(line);
    try {
      const gRx = new RegExp(rx.source, "g");
      let out = "";
      let last = 0;
      let m;
      while ((m = gRx.exec(line)) !== null) {
        if (m[0].length === 0) break;
        out += esc(line.slice(last, m.index)) + `<span class="lx-match">${esc(m[0])}</span>`;
        last = m.index + m[0].length;
      }
      out += esc(line.slice(last));
      return out;
    } catch (_e) {
      return esc(line);
    }
  }

  function render() {
    let rx = null;
    let rxErr = null;
    try {
      rx = state.regex ? new RegExp(state.regex) : null;
    } catch (e) {
      rxErr = e.message;
    }

    const afterGrep = rxErr ? [] : accessLog.filter((l) => !rx || rx.test(l));
    let stream = [...afterGrep];

    const stages = [`grep -E '${state.regex || ".*"}' access.log`];

    if (state.cutField === "ip") {
      stream = stream.map((l) => l.split(" ")[0]);
      stages.push("cut -d ' ' -f 1");
    } else if (state.cutField === "url") {
      stream = stream.map((l) => l.split('"')[1]?.split(" ")[1] || l);
      stages.push("cut -d '\"' -f 2 | cut -d ' ' -f 2");
    } else if (state.cutField === "status") {
      stream = stream.map((l) => l.split('" ')[1]?.split(" ")[0] || l);
      stages.push("cut -d ' ' -f 9");
    }

    if (state.useSort) {
      stream = [...stream].sort();
      stages.push("sort");
    }

    if (state.useUniq) {
      const dedup = [];
      for (const item of stream) {
        if (dedup.length && dedup[dedup.length - 1].val === item) {
          dedup[dedup.length - 1].count += 1;
        } else {
          dedup.push({ val: item, count: 1 });
        }
      }
      if (state.useSort) {
        dedup.sort((a, b) => b.count - a.count);
        stages.push("uniq -c | sort -rn");
      } else {
        stages.push("uniq -c");
      }
      stream = dedup.map((d) => `   ${d.count} ${d.val}`);
    }

    const trapActive = state.useUniq && !state.useSort;

    root.innerHTML = `
      <div class="lx-toolbar">
        <span class="lx-toolbar-label">Recette Pipeline :</span>
        <button type="button" class="lx-btn ${state.activePreset === "top_ips" ? "is-active" : ""}" data-pre="top_ips" data-variant="success">
          <i class="bi bi-trophy"></i> Top IPs (Complet)
        </button>
        <button type="button" class="lx-btn ${state.activePreset === "uniq_trap" ? "is-active" : ""}" data-pre="uniq_trap" data-variant="danger">
          <i class="bi bi-exclamation-octagon"></i> Piège uniq sans sort
        </button>
        <button type="button" class="lx-btn ${state.activePreset === "err_4xx_5xx" ? "is-active" : ""}" data-pre="err_4xx_5xx" data-variant="warning">
          <i class="bi bi-bug"></i> Codes 404 / 500
        </button>
        <button type="button" class="lx-btn ${state.activePreset === "urls_html" ? "is-active" : ""}" data-pre="urls_html" data-variant="cyan">
          <i class="bi bi-link-45deg"></i> URLs .html
        </button>
      </div>

      <div class="lx-controls">
        <div class="lx-control-group">
          <div class="lx-control-head"><span>Motif grep -E (Regex étendue)</span><span class="lx-control-val">${afterGrep.length}/${accessLog.length} lignes</span></div>
          <input type="text" class="lx-input" data-in="regex" value="${esc(state.regex)}" placeholder="Ex: ^192\\.168\\.|404" />
        </div>
        <div class="lx-control-group">
          <div class="lx-control-head"><span>Extraction colonne (cut)</span></div>
          <select class="lx-select" data-in="cut">
            <option value="none" ${state.cutField === "none" ? "selected" : ""}>Aucune découpe (ligne complète)</option>
            <option value="ip" ${state.cutField === "ip" ? "selected" : ""}>Colonne 1 : Adresse IP cliente</option>
            <option value="url" ${state.cutField === "url" ? "selected" : ""}>Colonne Requête : Chemin URL</option>
            <option value="status" ${state.cutField === "status" ? "selected" : ""}>Colonne 9 : Code statut HTTP</option>
          </select>
        </div>
        <div class="lx-control-group">
          <div class="lx-control-head"><span>Étages d'agrégation</span></div>
          <div class="lx-check-row">
            <label class="lx-check-pill ${state.useSort ? "is-checked" : ""}">
              <input type="checkbox" data-chk="sort" ${state.useSort ? "checked" : ""} /> | sort
            </label>
            <label class="lx-check-pill ${state.useUniq ? "is-checked" : ""}">
              <input type="checkbox" data-chk="uniq" ${state.useUniq ? "checked" : ""} /> | uniq -c
            </label>
          </div>
        </div>
      </div>

      <div class="lx-grid-2">
        <div class="lx-console">
          <div class="lx-console-line" data-stream="prompt"><i class="bi bi-file-earmark-text me-1"></i>Entrée access.log (surlignage grep -E en direct) :</div>
          ${accessLog
            .map((line) => {
              const matched = !rxErr && (!rx || rx.test(line));
              return `<div class="lx-console-line" data-stream="${matched ? "" : "muted"}">${matched ? highlightLine(line, rx) : esc(line)}</div>`;
            })
            .join("")}
        </div>
        <div class="lx-console">
          <div class="lx-console-line" data-stream="prompt">$ ${esc(stages.join(" | "))}</div>
          ${
            rxErr
              ? `<div class="lx-console-line" data-stream="danger">Expression régulière invalide : ${esc(rxErr)}</div>`
              : stream.map((s) => `<div class="lx-console-line" data-stream="${trapActive ? "warn" : "ok"}">${esc(s)}</div>`).join("")
          }
          ${
            trapActive
              ? `<div class="lx-console-line" data-stream="danger"><i class="bi bi-exclamation-triangle-fill me-1"></i>Piège : uniq ne fusionne QUE les lignes identiques adjacentes ! 192.168.1.10 et 10.0.0.42 apparaissent plusieurs fois car sort a été omis.</div>`
              : ""
          }
        </div>
      </div>
    `;

    root.querySelectorAll("[data-pre]").forEach((b) => {
      b.addEventListener("click", () => {
        const p = presets[b.dataset.pre];
        Object.assign(state, p, { activePreset: b.dataset.pre });
        render();
      });
    });
    root.querySelector('[data-in="regex"]')?.addEventListener("input", (e) => {
      state.regex = e.target.value;
      state.activePreset = "";
      render();
    });
    root.querySelector('[data-in="cut"]')?.addEventListener("change", (e) => {
      state.cutField = e.target.value;
      state.activePreset = "";
      render();
    });
    root.querySelector('[data-chk="sort"]')?.addEventListener("change", (e) => {
      state.useSort = e.target.checked;
      state.activePreset = "";
      render();
    });
    root.querySelector('[data-chk="uniq"]')?.addEventListener("change", (e) => {
      state.useUniq = e.target.checked;
      state.activePreset = "";
      render();
    });
  }

  render();
  return { destroy() { target.innerHTML = ""; } };
}

// ==========================================================================
// 4.1 DÉCODEUR ANATOMIQUE /etc/passwd, /etc/group & /etc/shadow
// ==========================================================================

export function createIdentityInspectorSimulator(container) {
  const target = resolveTarget(container);
  if (!target) return null;
  target.innerHTML = "";

  const accounts = {
    student: {
      kind: "Compte Humain Standard",
      tone: "green",
      passwd: ["student", "x", "1000", "1000", "Étudiant Linux", "/home/student", "/bin/bash"],
      groups: "1000(student), 27(sudo / wheel), 4(adm)",
      shadowHash: "$y$j9T$Salt8x9...$HashYescryptSalé...",
      shadowMeta: "19780:0:99999:7:::",
      note: "UID >= 1000 : dispose d'un répertoire personnel et d'un shell interactif (/bin/bash). Son mot de passe haché est isolé dans /etc/shadow."
    },
    root: {
      kind: "Super-Utilisateur (Omnipotent)",
      tone: "red",
      passwd: ["root", "x", "0", "0", "root", "/root", "/bin/bash"],
      groups: "0(root)",
      shadowHash: "! (verrouillé sur maintes distros au profit de sudo)",
      shadowMeta: "19750:0:99999:7:::",
      note: "Ce n'est PAS le nom 'root' qui confère les pleins pouvoirs, mais exclusivement le numéro UID 0 vérifié par le noyau Linux !"
    },
    service: {
      kind: "Compte Système / Démon (Confiné)",
      tone: "cyan",
      passwd: ["nginx", "x", "108", "114", "Serveur HTTP", "/var/cache/nginx", "/usr/sbin/nologin"],
      groups: "114(nginx)",
      shadowHash: "* (aucune connexion par mot de passe possible)",
      shadowMeta: "19750::::::",
      note: "UID < 1000 (ex. nginx ou www-data selon la distribution) : son shell /usr/sbin/nologin bloque toute ouverture de session interactive en cas de faille !"
    }
  };

  const colNames = [
    { k: "1. Login", tone: "green" },
    { k: "2. Passe", tone: "orange" },
    { k: "3. UID", tone: "red" },
    { k: "4. GID primaire", tone: "blue" },
    { k: "5. GECOS (Info)", tone: "muted" },
    { k: "6. Dossier Home", tone: "cyan" },
    { k: "7. Shell connexion", tone: "violet" }
  ];

  const state = { acc: "student", reader: "student" };
  const root = document.createElement("div");
  root.className = "lx-sim";
  target.appendChild(root);

  function render() {
    const a = accounts[state.acc];
    const canReadShadow = state.reader === "root";

    root.innerHTML = `
      <div class="lx-toolbar">
        <span class="lx-toolbar-label">Compte inspecté :</span>
        <button type="button" class="lx-btn ${state.acc === "student" ? "is-active" : ""}" data-acc="student" data-variant="success">
          <i class="bi bi-person"></i> student (UID 1000)
        </button>
        <button type="button" class="lx-btn ${state.acc === "root" ? "is-active" : ""}" data-acc="root" data-variant="danger">
          <i class="bi bi-shield-lock"></i> root (UID 0)
        </button>
        <button type="button" class="lx-btn ${state.acc === "service" ? "is-active" : ""}" data-acc="service" data-variant="cyan">
          <i class="bi bi-hdd-rack"></i> démon nginx / www-data
        </button>
        <button type="button" class="lx-btn ${canReadShadow ? "is-active" : ""}" data-reader="toggle" data-variant="violet">
          <i class="bi bi-eye-lock"></i> Lecteur actif : ${canReadShadow ? "root (UID 0)" : "student (UID 1000)"}
        </button>
      </div>

      <div class="lx-card" data-state="info">
        <div class="lx-card-head">
          <span class="lx-card-title"><i class="bi bi-card-list"></i> Ligne <code>/etc/passwd</code> (lisible par tous : <code>-rw-r--r--</code>)</span>
          <span class="lx-pill" data-tone="${a.tone}">${esc(a.kind)}</span>
        </div>
        <div class="lx-token-strip">
          ${a.passwd
            .map(
              (val, i) => `<div class="lx-token-box" data-tone="${colNames[i].tone}">
                <span class="lx-token-k">${esc(colNames[i].k)}</span>
                <span class="lx-token-v" data-tone="${colNames[i].tone}">${esc(val)}</span>
              </div>`
            )
            .join("")}
        </div>
      </div>

      <div class="lx-grid-2">
        <div class="lx-card" data-state="ok">
          <div class="lx-card-head">
            <span class="lx-card-title"><i class="bi bi-people"></i> Appartenance <code>/etc/group</code> &amp; <code>id</code></span>
          </div>
          <div class="lx-card-body">
            <code>uid=${esc(a.passwd[2])}(${esc(a.passwd[0])}) gid=${esc(a.passwd[3])} groupes=${esc(a.groups)}</code>
            <div class="mt-1">${esc(a.note)}</div>
          </div>
        </div>
        <div class="lx-card" data-state="${canReadShadow ? "warn" : "danger"}">
          <div class="lx-card-head">
            <span class="lx-card-title"><i class="bi bi-file-lock2"></i> Fichier secret <code>/etc/shadow</code> (<code>-rw-r-----</code>)</span>
            <span class="lx-pill" data-tone="${canReadShadow ? "ok" : "danger"}">${canReadShadow ? "Accès autorisé (UID 0)" : "Permission non accordée"}</span>
          </div>
          <div class="lx-card-body">
            ${
              canReadShadow
                ? `<code>${esc(a.passwd[0])}:${esc(a.shadowHash)}:${esc(a.shadowMeta)}</code><div class="mt-1">Le 'x' en colonne 2 de /etc/passwd renvoie vers cette empreinte cryptographique salée.</div>`
                : `<code>cat: /etc/shadow: Permission non accordée</code><div class="mt-1">Un utilisateur standard ne peut jamais lire les empreintes de mots de passe dans /etc/shadow !</div>`
            }
          </div>
        </div>
      </div>
    `;

    root.querySelectorAll("[data-acc]").forEach((b) => {
      b.addEventListener("click", () => {
        state.acc = b.dataset.acc;
        render();
      });
    });
    root.querySelector("[data-reader]")?.addEventListener("click", () => {
      state.reader = state.reader === "root" ? "student" : "root";
      render();
    });
  }

  render();
  return { destroy() { target.innerHTML = ""; } };
}

// ==========================================================================
// 4.2 CALCULATEUR INTERACTIF PERMISSIONS POSIX, UMASK & BITS SPÉCIAUX
// Inspiré directement et enrichi depuis l'Abrégé Polytech p. 5 !
// ==========================================================================

export function createChmodUmaskSimulator(container) {
  const target = resolveTarget(container);
  if (!target) return null;
  target.innerHTML = "";

  const state = {
    isDir: false,
    suid: false,
    sgid: false,
    sticky: false,
    bits: [true, true, false, true, false, false, true, false, false], // 644
    umask: "022",
    caller: "group"
  };

  const presets = {
    file644: { isDir: false, suid: false, sgid: false, sticky: false, bits: [true, true, false, true, false, false, true, false, false] },
    script755: { isDir: false, suid: false, sgid: false, sticky: false, bits: [true, true, true, true, false, true, true, false, true] },
    priv700: { isDir: false, suid: false, sgid: false, sticky: false, bits: [true, true, true, false, false, false, false, false, false] },
    tmp1777: { isDir: true, suid: false, sgid: false, sticky: true, bits: [true, true, true, true, true, true, true, true, true] },
    passwd4755: { isDir: false, suid: true, sgid: false, sticky: false, bits: [true, true, true, true, false, true, true, false, true] }
  };

  const root = document.createElement("div");
  root.className = "lx-sim";
  target.appendChild(root);

  function render() {
    const b = state.bits;
    const uVal = (b[0] ? 4 : 0) + (b[1] ? 2 : 0) + (b[2] ? 1 : 0);
    const gVal = (b[3] ? 4 : 0) + (b[4] ? 2 : 0) + (b[5] ? 1 : 0);
    const oVal = (b[6] ? 4 : 0) + (b[7] ? 2 : 0) + (b[8] ? 1 : 0);
    const sVal = (state.suid ? 4 : 0) + (state.sgid ? 2 : 0) + (state.sticky ? 1 : 0);

    const uExecChar = state.suid ? (b[2] ? "s" : "S") : b[2] ? "x" : "-";
    const gExecChar = state.sgid ? (b[5] ? "s" : "S") : b[5] ? "x" : "-";
    const oExecChar = state.sticky ? (b[8] ? "t" : "T") : b[8] ? "x" : "-";
    const octStr = `${sVal > 0 ? sVal : ""}${uVal}${gVal}${oVal}`;

    // Calcul umask
    const baseOct = state.isDir ? [7, 7, 7] : [6, 6, 6];
    const maskDigits = state.umask.split("").map((d) => parseInt(d, 8) || 0);
    const resDigits = baseOct.map((v, idx) => v & ~maskDigits[idx]);
    const umaskRes = resDigits.join("");

    // Droits effectifs de l'appelant
    const off = state.caller === "user" ? 0 : state.caller === "group" ? 3 : 6;
    const canR = b[off];
    const canW = b[off + 1];
    const canX = b[off + 2];

    root.innerHTML = `
      <div class="lx-toolbar">
        <span class="lx-toolbar-label">Profils classiques :</span>
        <button type="button" class="lx-btn" data-pre="file644">644 (Fichier standard)</button>
        <button type="button" class="lx-btn" data-pre="script755" data-variant="success">755 (Exécutable / Dossier)</button>
        <button type="button" class="lx-btn" data-pre="priv700" data-variant="warning">700 (Secret ~/.ssh)</button>
        <button type="button" class="lx-btn" data-pre="tmp1777" data-variant="cyan">1777 (/tmp Sticky Bit)</button>
        <button type="button" class="lx-btn" data-pre="passwd4755" data-variant="violet">4755 (SUID /usr/bin/passwd)</button>
      </div>

      <div class="lx-perm-banner" role="group" aria-label="Matrice interactive des 10 caractères de permissions POSIX et bits spéciaux">
        <div class="lx-perm-group" data-role="type">
          <span class="lx-perm-group-title">Type</span>
          <div class="lx-perm-chars">
            <button type="button" class="lx-perm-bit" data-toggle="type" data-on="true" data-role="type" title="Cliquer pour basculer Fichier (-) / Répertoire (d)">${state.isDir ? "d" : "-"}</button>
          </div>
          <span class="lx-perm-octal">${state.isDir ? "Dossier" : "Fichier"}</span>
        </div>

        <div class="lx-perm-group" data-role="user">
          <span class="lx-perm-group-title">User (u)</span>
          <div class="lx-perm-chars">
            <button type="button" class="lx-perm-bit" data-bit="0" data-on="${b[0]}" data-role="user">${b[0] ? "r" : "-"}</button>
            <button type="button" class="lx-perm-bit" data-bit="1" data-on="${b[1]}" data-role="user">${b[1] ? "w" : "-"}</button>
            <button type="button" class="lx-perm-bit" data-bit="2" data-on="${b[2] || state.suid}" data-role="user">${uExecChar}</button>
          </div>
          <span class="lx-perm-octal">4+2+1 → ${uVal}</span>
        </div>

        <div class="lx-perm-group" data-role="group">
          <span class="lx-perm-group-title">Group (g)</span>
          <div class="lx-perm-chars">
            <button type="button" class="lx-perm-bit" data-bit="3" data-on="${b[3]}" data-role="group">${b[3] ? "r" : "-"}</button>
            <button type="button" class="lx-perm-bit" data-bit="4" data-on="${b[4]}" data-role="group">${b[4] ? "w" : "-"}</button>
            <button type="button" class="lx-perm-bit" data-bit="5" data-on="${b[5] || state.sgid}" data-role="group">${gExecChar}</button>
          </div>
          <span class="lx-perm-octal">4+2+1 → ${gVal}</span>
        </div>

        <div class="lx-perm-group" data-role="other">
          <span class="lx-perm-group-title">Others (o)</span>
          <div class="lx-perm-chars">
            <button type="button" class="lx-perm-bit" data-bit="6" data-on="${b[6]}" data-role="other">${b[6] ? "r" : "-"}</button>
            <button type="button" class="lx-perm-bit" data-bit="7" data-on="${b[7]}" data-role="other">${b[7] ? "w" : "-"}</button>
            <button type="button" class="lx-perm-bit" data-bit="8" data-on="${b[8] || state.sticky}" data-role="other">${oExecChar}</button>
          </div>
          <span class="lx-perm-octal">4+2+1 → ${oVal}</span>
        </div>

        <div class="lx-perm-group" data-role="special">
          <span class="lx-perm-group-title">Spéciaux (${sVal})</span>
          <div class="lx-perm-chars">
            <button type="button" class="lx-perm-bit" data-spec="suid" data-on="${state.suid}" data-role="special" title="SUID (4000)">+s(u)</button>
            <button type="button" class="lx-perm-bit" data-spec="sgid" data-on="${state.sgid}" data-role="special" title="SGID (2000)">+s(g)</button>
            <button type="button" class="lx-perm-bit" data-spec="sticky" data-on="${state.sticky}" data-role="special" title="Sticky Bit (1000)">+t</button>
          </div>
          <span class="lx-perm-octal">chmod ${octStr}</span>
        </div>
      </div>

      <div class="lx-controls">
        <div class="lx-control-group">
          <div class="lx-control-head"><span>Tester en tant que classe d'appelant</span></div>
          <select class="lx-select" data-in="caller">
            <option value="user" ${state.caller === "user" ? "selected" : ""}>Propriétaire du nœud (User u)</option>
            <option value="group" ${state.caller === "group" ? "selected" : ""}>Membre du groupe propriétaire (Group g)</option>
            <option value="other" ${state.caller === "other" ? "selected" : ""}>Autre utilisateur du système (Others o)</option>
          </select>
        </div>
        <div class="lx-control-group">
          <div class="lx-control-head"><span>Simulateur umask à la création</span><span class="lx-control-val">Base ${baseOct.join("")} &amp; ~${state.umask} = ${umaskRes}</span></div>
          <select class="lx-select" data-in="umask">
            <option value="022" ${state.umask === "022" ? "selected" : ""}>umask 022 (Standard : fichiers 644 / dossiers 755)</option>
            <option value="027" ${state.umask === "027" ? "selected" : ""}>umask 027 (Durci : retire tout accès à Others → 640 / 750)</option>
            <option value="007" ${state.umask === "007" ? "selected" : ""}>umask 007 (Équipe : 660 / 770 — exemple du rapport)</option>
            <option value="077" ${state.umask === "077" ? "selected" : ""}>umask 077 (Confidentiel strict : 600 / 700)</option>
          </select>
        </div>
      </div>

      <div class="lx-grid-3">
        <div class="lx-card" data-state="${canR ? "ok" : "danger"}">
          <div class="lx-card-title"><i class="bi bi-eye"></i> Lecture (r = 4) : ${canR ? "OUI" : "REFUSÉ"}</div>
          <div class="lx-card-body">${state.isDir ? "Lister les noms contenus dans le dossier avec ls (mais sans lire leurs inodes si x manque !)." : "Lire les octets de contenu du fichier (cat, less, cp)."}</div>
        </div>
        <div class="lx-card" data-state="${canW ? "ok" : "danger"}">
          <div class="lx-card-title"><i class="bi bi-pencil"></i> Écriture (w = 2) : ${canW ? "OUI" : "REFUSÉ"}</div>
          <div class="lx-card-body">${state.isDir ? (state.sticky ? "Créer des fichiers dans ce dossier, mais le Sticky Bit (+t) interdit de supprimer ceux des autres !" : "Créer, renommer OU supprimer des fichiers dans ce dossier (requiert aussi x !).") : "Modifier ou tronquer le contenu du fichier (sa suppression dépend du dossier parent !)."}</div>
        </div>
        <div class="lx-card" data-state="${canX ? "ok" : "danger"}">
          <div class="lx-card-title"><i class="bi bi-lightning"></i> Exécution (x = 1) : ${canX ? "OUI" : "REFUSÉ"}</div>
          <div class="lx-card-body">${state.isDir ? "DROIT DE TRAVERSÉE : indispensable pour entrer avec cd ou accéder à un sous-chemin !" : state.suid ? "Lancer ce binaire avec l'EUID du propriétaire (ex. passwd s'exécute avec les droits root)." : "Exécuter le fichier comme programme binaire ou script par le noyau."}</div>
        </div>
      </div>
    `;

    root.querySelectorAll("[data-pre]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const p = presets[btn.dataset.pre];
        state.isDir = p.isDir;
        state.suid = p.suid;
        state.sgid = p.sgid;
        state.sticky = p.sticky;
        state.bits = [...p.bits];
        render();
      });
    });
    root.querySelector('[data-toggle="type"]')?.addEventListener("click", () => {
      state.isDir = !state.isDir;
      render();
    });
    root.querySelectorAll("[data-bit]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.bit);
        state.bits[idx] = !state.bits[idx];
        render();
      });
    });
    root.querySelectorAll("[data-spec]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const sp = btn.dataset.spec;
        state[sp] = !state[sp];
        render();
      });
    });
    root.querySelector('[data-in="caller"]')?.addEventListener("change", (e) => {
      state.caller = e.target.value;
      render();
    });
    root.querySelector('[data-in="umask"]')?.addEventListener("change", (e) => {
      state.umask = e.target.value;
      render();
    });
  }

  render();
  return { destroy() { target.innerHTML = ""; } };
}

// ==========================================================================
// 4.3 DÉLÉGATION SUDO vs SU & PIÈGE CRITIQUE usermod -G vs usermod -a -G
// ==========================================================================

export function createSudoDelegationSimulator(container) {
  const target = resolveTarget(container);
  if (!target) return null;
  target.innerHTML = "";

  const state = { mode: "sudo_cmd", usermodFlag: "append" };
  const root = document.createElement("div");
  root.className = "lx-sim";
  target.appendChild(root);

  function render() {
    const isSudo = state.mode === "sudo_cmd";
    const isSu = state.mode === "su_login";
    const appendOk = state.usermodFlag === "append";

    const groupsBefore = ["student (primaire)", "sudo / wheel", "adm"];
    const groupsAfter = appendOk ? ["student (primaire)", "sudo / wheel", "adm", "docker"] : ["student (primaire)", "docker"];

    root.innerHTML = `
      <div class="lx-toolbar">
        <span class="lx-toolbar-label">Élévation &amp; Gestion de groupes :</span>
        <button type="button" class="lx-btn ${isSudo ? "is-active" : ""}" data-m="sudo_cmd" data-variant="success">
          <i class="bi bi-shield-check"></i> sudo commande (Recommandé)
        </button>
        <button type="button" class="lx-btn ${isSu ? "is-active" : ""}" data-m="su_login" data-variant="warning">
          <i class="bi bi-person-exclamation"></i> su - (Bascule root permanente)
        </button>
        <button type="button" class="lx-btn ${!isSudo && !isSu ? "is-active" : ""}" data-m="sudo_denied" data-variant="danger">
          <i class="bi bi-slash-circle"></i> Utilisateur hors sudoers
        </button>
      </div>

      <div class="lx-grid-2">
        <div class="lx-card" data-state="${isSudo ? "ok" : isSu ? "warn" : "danger"}">
          <div class="lx-card-head">
            <span class="lx-card-title"><i class="bi bi-key"></i> Mécanisme d'Authentification &amp; Audit</span>
            <span class="lx-pill" data-tone="${isSudo ? "ok" : isSu ? "warn" : "danger"}">${isSudo ? "Audit granulaire" : isSu ? "Mot de passe partagé" : "Incident signalé"}</span>
          </div>
          <div class="lx-card-body">
            ${
              isSudo
                ? `<strong>Mot de passe demandé :</strong> celui de <code>student</code> (l'appelant).<br>
                   <strong>Portée :</strong> seule cette commande s'exécute avec <code>EUID=0</code>, puis vous redevenez immédiatement utilisateur normal.<br>
                   <strong>Trace :</strong> <code>sudo: student : TTY=pts/0 ; PWD=/home/student ; USER=root ; COMMAND=/usr/sbin/useradd alice</code>`
                : isSu
                  ? `<strong>Mot de passe demandé :</strong> celui de <code>root</code> (oblige à partager un secret unique entre administrateurs !).<br>
                     <strong>Portée :</strong> ouvre un shell <code>#</code> permanent où la moindre faute de frappe (<code>rm -rf</code>) détruit le système sans filet.<br>
                     <strong>Trace :</strong> seule l'ouverture de session est notée, pas le détail des commandes suivantes.`
                  : `<strong>Refus immédiat :</strong> <code>stagiaire is not in the sudoers file. This incident will be reported.</code><br>
                     <strong>Sécurité :</strong> toute tentative non autorisée déclenche une alerte d'audit dans les journaux de sécurité.`
            }
          </div>
        </div>

        <div class="lx-card" data-state="${appendOk ? "ok" : "danger"}">
          <div class="lx-card-head">
            <span class="lx-card-title"><i class="bi bi-people-fill"></i> Testeur <code>usermod</code> : l'option vitale <code>-a</code></span>
            <button type="button" class="lx-btn ${!appendOk ? "is-active" : ""}" data-umod="toggle" data-variant="${appendOk ? "danger" : "success"}">
              Tester : ${appendOk ? "Oublier -a (Piège !)" : "Remettre -a -G (Sûr)"}
            </button>
          </div>
          <div class="lx-card-body">
            <div>Commande : <code>sudo usermod ${appendOk ? "-a -G" : "-G"} docker student</code></div>
            <div class="mt-1"><strong>Groupes AVANT :</strong> ${groupsBefore.map((g) => `<span class="lx-pill" data-tone="cyan">${esc(g)}</span>`).join(" ")}</div>
            <div class="mt-1"><strong>Groupes APRÈS :</strong> ${groupsAfter.map((g) => `<span class="lx-pill" data-tone="${appendOk ? "ok" : "danger"}">${esc(g)}</span>`).join(" ")}</div>
            <div class="mt-1">${appendOk ? '<i class="bi bi-check-circle-fill me-1"></i>L\'option -a (--append) AJOUTE docker sans toucher aux groupes existants.' : '<i class="bi bi-exclamation-octagon-fill me-1"></i>CATASTROPHE : sans -a, -G ÉCRASE la liste des groupes secondaires ! student vient de perdre son droit d\'administration sudo/wheel !'}</div>
          </div>
        </div>
      </div>
    `;

    root.querySelectorAll("[data-m]").forEach((b) => {
      b.addEventListener("click", () => {
        state.mode = b.dataset.m;
        render();
      });
    });
    root.querySelector("[data-umod]")?.addEventListener("click", () => {
      state.usermodFlag = state.usermodFlag === "append" ? "overwrite" : "append";
      render();
    });
  }

  render();
  return { destroy() { target.innerHTML = ""; } };
}
