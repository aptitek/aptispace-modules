// ==========================================================================
// linux-foundations.js — Simulateurs visuels interactifs (Cursus DAG, Ch. 1 & Ch. 2)
// Modules : parcours, architecture noyau/POSIX, TTY/PTY, grammaire/ANSI, FHS, globbing, inodes/liens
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
// 0. EXPLORATEUR DU GRAPHE DE DÉPENDANCES (DAG) & PARCOURS À LA CARTE
// ==========================================================================

export function createCurriculumDagSimulator(container) {
  const target = resolveTarget(container);
  if (!target) return null;
  target.innerHTML = "";

  const chapters = [
    { id: 1, code: "Ch. 1", title: "Noyau, POSIX & Shell", x: 20, y: 106, deps: [], hours: "3h30", briques: ["1.1 Architecture & POSIX", "1.2 Terminal, TTY & Shell", "1.3 Grammaire, man & ANSI"] },
    { id: 2, code: "Ch. 2", title: "FHS, Fichiers & Inodes", x: 235, y: 38, deps: [1], hours: "3h30", briques: ["2.1 Arbre FHS & Navigation", "2.2 Cycle de vie & Globbing", "2.3 Inodes, stat & Liens"] },
    { id: 3, code: "Ch. 3", title: "Flux, Pipes & Text-Fu", x: 235, y: 172, deps: [1, 2], hours: "3h30", briques: ["3.1 Lecture, diff & Éditeurs", "3.2 Stdin/Stdout/Stderr & Pipes", "3.3 Pipelines, find & Regex"] },
    { id: 4, code: "Ch. 4", title: "Identités, Droits & sudo", x: 455, y: 106, deps: [2, 3], hours: "3h30", briques: ["4.1 Utilisateurs & /etc/passwd", "4.2 Permissions, umask & SUID", "4.3 Comptes, chown & sudo"] },
    { id: 5, code: "Ch. 5", title: "Processus & Ressources", x: 675, y: 38, deps: [2, 3, 4], hours: "3h30", briques: ["5.1 fork/exec, États & /proc", "5.2 Signaux & Job Control", "5.3 top, RAM, nice & lsof"] },
    { id: 6, code: "Ch. 6", title: "Scripting Bash", x: 895, y: 38, deps: [3, 4, 5], hours: "3h30", briques: ["6.1 Variables, PATH & Quotage", "6.2 Shebang & Arguments $@", "6.3 Codes $?, Tests & Boucles"] },
    { id: 7, code: "Ch. 7", title: "Stockage, Paquets & Boot", x: 675, y: 172, deps: [2, 4, 5], hours: "3h30", briques: ["7.1 Disques, mount & fstab", "7.2 tar & Paquets multi-distros", "7.3 Boot UEFI, systemd & cron"] },
    { id: 8, code: "Ch. 8", title: "Réseau, Logs & Services", x: 895, y: 172, deps: [3, 4, 7], hours: "3h30", briques: ["8.1 TCP/IP, iproute2 & SSH", "8.2 journalctl & Audit auth", "8.3 Déploiement en production"] }
  ];

  const tracks = {
    all: { label: "Cursus Intégral + Atelier VM (28h–35h)", included: [1, 2, 3, 4, 5, 6, 7, 8], partial: {}, vm: true, desc: "Parcours complet d'administration système : 24 briques atomiques sans aucune circularité + Atelier Virtualisation hors-graphe." },
    devops: { label: "Linux Dev & DevOps (21h / 3 j)", included: [1, 2, 3, 4, 5, 6, 7, 8], partial: { 7: "Brique 7.2 (tar / paquets)", 8: "Brique 8.1 (ip / ss / ssh)" }, vm: false, desc: "Idéal avant Docker, Kubernetes et CI/CD : maîtrise complète du Shell, des processus, du scripting Bash, des paquets et de SSH." },
    cli: { label: "Survie CLI & Data (14h / 2 j)", included: [1, 2, 3, 4, 6], partial: { 4: "Briques 4.1 & 4.2 (chmod)", 6: "Briques 6.1 & 6.2 (lancer un script)" }, vm: false, desc: "Socle d'autonomie rapide pour analystes, scientifiques de données et reconversions : navigation, pipelines texte, droits et exécution de scripts." }
  };

  const state = { track: "all", selected: 4 };
  const root = document.createElement("div");
  root.className = "lx-sim";
  target.appendChild(root);

  function getTransitiveDeps(id, visited = new Set()) {
    const ch = chapters.find((c) => c.id === id);
    if (!ch) return visited;
    ch.deps.forEach((d) => {
      if (!visited.has(d)) {
        visited.add(d);
        getTransitiveDeps(d, visited);
      }
    });
    return visited;
  }

  function render() {
    const trk = tracks[state.track];
    const sel = chapters.find((c) => c.id === state.selected) || chapters[0];
    const reqSet = getTransitiveDeps(sel.id);
    const unlocks = chapters.filter((c) => c.deps.includes(sel.id));

    const edges = [];
    chapters.forEach((dst) => {
      dst.deps.forEach((srcId) => {
        const src = chapters.find((c) => c.id === srcId);
        const isDirect = dst.id === sel.id || src.id === sel.id;
        const inTrack = trk.included.includes(src.id) && trk.included.includes(dst.id);
        const tone = dst.id === sel.id ? "orange" : src.id === sel.id ? "green" : inTrack ? "cyan" : "muted";

        if (src.x === dst.x) {
          const cx = src.x + 87;
          edges.push(`<path d="M ${cx} ${src.y + 64} L ${cx} ${dst.y - 2}" class="lx-svg-edge" data-tone="${tone}" data-flow="${isDirect ? "active" : ""}" marker-end="url(#dag-arr-${tone})"></path>`);
        } else if (dst.x - src.x > 260) {
          // Long-span dependency: route cleanly via top or bottom corridor
          const topArc = dst.y <= 106 && src.y <= 106;
          const cy = topArc ? 10 : 262;
          const sx = src.x + 120;
          const sy = topArc ? src.y : src.y + 64;
          const dx = dst.x + 54;
          const dy = topArc ? dst.y - 2 : dst.y + 66;
          edges.push(`<path d="M ${sx} ${sy} C ${sx} ${cy}, ${dx} ${cy}, ${dx} ${dy}" class="lx-svg-edge" data-tone="${tone}" data-flow="${isDirect ? "active" : ""}" marker-end="url(#dag-arr-${tone})"></path>`);
        } else {
          const x1 = src.x + 174;
          const y1 = src.y + 32;
          const x2 = dst.x - 2;
          const y2 = dst.y + 32;
          const mx = Math.round((x1 + x2) / 2);
          edges.push(`<path d="M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}" class="lx-svg-edge" data-tone="${tone}" data-flow="${isDirect ? "active" : ""}" marker-end="url(#dag-arr-${tone})"></path>`);
        }
      });
    });

    const nodes = chapters
      .map((ch) => {
        const inTrack = trk.included.includes(ch.id);
        const isPartial = Boolean(trk.partial[ch.id]);
        const isSel = ch.id === sel.id;
        const isReq = reqSet.has(ch.id);
        let tone = "muted";
        if (isSel) tone = "blue";
        else if (isReq) tone = "orange";
        else if (inTrack) tone = isPartial ? "yellow" : "green";

        return `<g class="lx-svg-node-group" data-ch="${ch.id}">
          <rect x="${ch.x}" y="${ch.y}" width="174" height="64" rx="8" class="lx-svg-box" data-tone="${tone}" data-active="${isSel}"></rect>
          <text x="${ch.x + 12}" y="${ch.y + 22}" class="lx-svg-code" data-tone="${tone === "muted" ? "muted" : tone}">${esc(ch.code)} · ${isPartial ? "Partiel" : ch.hours}</text>
          <text x="${ch.x + 12}" y="${ch.y + 42}" class="lx-svg-title">${esc(ch.title)}</text>
          <text x="${ch.x + 12}" y="${ch.y + 56}" class="lx-svg-sub">${ch.deps.length === 0 ? "Point d'entrée" : `Prérequis : Ch. ${ch.deps.join(", ")}`}</text>
        </g>`;
      })
      .join("");

    root.innerHTML = `
      <div class="lx-toolbar">
        <span class="lx-toolbar-label">Format à la carte :</span>
        <button type="button" class="lx-btn ${state.track === "all" ? "is-active" : ""}" data-track="all" data-variant="success">
          <i class="bi bi-diagram-3"></i> Intégral SysAdmin (28–35h)
        </button>
        <button type="button" class="lx-btn ${state.track === "devops" ? "is-active" : ""}" data-track="devops" data-variant="cyan">
          <i class="bi bi-boxes"></i> Dev &amp; DevOps (21h)
        </button>
        <button type="button" class="lx-btn ${state.track === "cli" ? "is-active" : ""}" data-track="cli" data-variant="warning">
          <i class="bi bi-terminal"></i> Survie CLI &amp; Data (14h)
        </button>
      </div>

      <div class="lx-diagram-panel">
        <div class="lx-diagram-caption">
          <span>Graphe Acyclique Dirigé (DAG) — Cliquez sur un chapitre pour inspecter ses dépendances</span>
          <span class="lx-pill" data-tone="${trk.vm ? "violet" : "muted"}">${trk.vm ? "+ Atelier Hors-Graphe Virtualisation inclus" : "Bac à sable prêt à l'emploi (sans installation OS)"}</span>
        </div>
        <svg class="lx-svg" viewBox="0 0 1090 274" role="img" aria-label="Graphe de dépendances des 8 chapitres Linux">
          ${svgDefs("dag")}
          ${edges.join("")}
          ${nodes}
        </svg>
      </div>

      <div class="lx-grid-2">
        <div class="lx-card" data-state="active">
          <div class="lx-card-head">
            <span class="lx-card-title"><i class="bi bi-bullseye"></i> Focus : ${esc(sel.code)} — ${esc(sel.title)}</span>
            <span class="lx-pill" data-tone="info">${trk.partial[sel.id] ? esc(trk.partial[sel.id]) : "3 briques atomiques (3 × 1h10)"}</span>
          </div>
          <div class="lx-card-body">
            <div><strong>Briques incluses :</strong> ${sel.briques.map((b) => `<code>${esc(b)}</code>`).join(" · ")}</div>
            <div class="mt-1"><strong>Prérequis transitifs :</strong> ${reqSet.size === 0 ? "Aucun (point d'entrée universel)" : Array.from(reqSet).sort().map((d) => `Ch. ${d}`).join(" → ")}</div>
            <div><strong>Débloque directement :</strong> ${unlocks.length === 0 ? "Fin de branche (autonomie complète)" : unlocks.map((u) => `${u.code} (${u.title})`).join(", ")}</div>
          </div>
        </div>
        <div class="lx-card" data-state="ok">
          <div class="lx-card-head">
            <span class="lx-card-title"><i class="bi bi-shield-check"></i> Contrat Zéro Circularité &amp; Isolation TP</span>
            <span class="lx-pill" data-tone="ok">~/labs/brique-${sel.id}.1..${sel.id}.3/</span>
          </div>
          <div class="lx-card-body">
            ${esc(trk.desc)} Chaque brique dispose de son propre dossier d'exercice pré-peuplé sans jamais supposer l'état laissé par la séance précédente.
          </div>
        </div>
      </div>
    `;

    root.querySelectorAll("[data-track]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.track = btn.dataset.track;
        render();
      });
    });
    root.querySelectorAll("[data-ch]").forEach((g) => {
      g.addEventListener("click", () => {
        state.selected = Number(g.dataset.ch);
        render();
      });
    });
  }

  render();
  return { destroy() { target.innerHTML = ""; } };
}

// ==========================================================================
// 1.1 ARCHITECTURE GNU/LINUX, ANNEAUX CPU & APPELS SYSTÈME POSIX
// ==========================================================================

export function createKernelSyscallSimulator(container) {
  const target = resolveTarget(container);
  if (!target) return null;
  target.innerHTML = "";

  const actions = {
    write_tty: {
      label: "Afficher du texte (write)",
      posixFn: 'printf("Bonjour\\n") -> write(1, "Bonjour\\n", 8)',
      syscall: "SYS_write (rax = 1)",
      subsys: "VFS + Pilote TTY/PTS",
      hw: "Tampon vidéo / Écran",
      blocked: false,
      detail: "L'application en Ring 3 ne peut pas écrire dans la mémoire vidéo : elle invoque l'enveloppe POSIX write() de la libc, qui déclenche l'instruction processeur syscall basculant contrôlément en Ring 0."
    },
    alloc_mem: {
      label: "Allouer de la RAM (mmap/brk)",
      posixFn: "malloc(65536) -> mmap(NULL, 65536, ...)",
      syscall: "SYS_mmap (rax = 9)",
      subsys: "Gestionnaire Mémoire Virtuelle (MMU)",
      hw: "Barrettes RAM + Tables de pages CPU",
      blocked: false,
      detail: "Le noyau attribue des pages mémoire virtuelles isolées au processus après les avoir remises à zéro pour empêcher toute fuite de données entre utilisateurs."
    },
    direct_hw: {
      label: "Accès direct disque depuis Ring 3 (Interdit !)",
      posixFn: "inb(0x1F0) // Tentative d'accès port matériel en User Space",
      syscall: "Exception matérielle #GP (General Protection Fault)",
      subsys: "Unité de Protection CPU → Signal noyau",
      hw: "Disque NVMe protégé (aucun accès accordé)",
      blocked: true,
      detail: "Le processeur refuse immédiatement l'instruction privilégiée exécutée en Ring 3 et alerte le noyau Linux, qui stoppe net le programme fautif sans que le système global ne plante !"
    }
  };

  const state = { action: "write_tty", arch: "monolithic" };
  const root = document.createElement("div");
  root.className = "lx-sim";
  target.appendChild(root);

  function render() {
    const act = actions[state.action];
    const isMono = state.arch === "monolithic";

    root.innerHTML = `
      <div class="lx-toolbar">
        <span class="lx-toolbar-label">Opération testée :</span>
        <button type="button" class="lx-btn ${state.action === "write_tty" ? "is-active" : ""}" data-act="write_tty" data-variant="cyan">
          <i class="bi bi-terminal"></i> Appel POSIX write()
        </button>
        <button type="button" class="lx-btn ${state.action === "alloc_mem" ? "is-active" : ""}" data-act="alloc_mem" data-variant="success">
          <i class="bi bi-memory"></i> Allocation RAM mmap()
        </button>
        <button type="button" class="lx-btn ${state.action === "direct_hw" ? "is-active" : ""}" data-act="direct_hw" data-variant="danger">
          <i class="bi bi-shield-exclamation"></i> Violation Ring 3 → Matériel
        </button>
        <button type="button" class="lx-btn ${!isMono ? "is-active" : ""}" data-arch="toggle" data-variant="violet">
          <i class="bi bi-layers"></i> Modèle : ${isMono ? "Monolithique Modulaire (Linux)" : "Micro-noyau (Comparaison IPC)"}
        </button>
      </div>

      <div class="lx-diagram-panel">
        <div class="lx-diagram-caption">
          <span>Franchissement de frontière Espace Utilisateur (Ring 3) ↔ Espace Noyau (Ring 0)</span>
          <span class="lx-pill" data-tone="${act.blocked ? "danger" : "ok"}">${act.blocked ? "BLOQUÉ PAR LE CPU (#GP)" : "TRANSITION SYSCALL AUTORISÉE"}</span>
        </div>
        <svg class="lx-svg" viewBox="0 0 880 285" role="img" aria-label="Architecture espace utilisateur, libc POSIX, noyau Linux et matériel">
          ${svgDefs("kern")}
          <!-- Zone User Space -->
          <rect x="16" y="12" width="848" height="96" class="lx-svg-zone" data-tone="blue"></rect>
          <text x="30" y="32" class="lx-svg-title" data-tone="blue">ESPACE UTILISATEUR (User Space — Anneau CPU Ring 3 non privilégié)</text>

          <rect x="34" y="44" width="230" height="52" rx="7" class="lx-svg-box" data-tone="${act.blocked ? "red" : "blue"}" data-active="true"></rect>
          <text x="48" y="65" class="lx-svg-title">Programme / Utilitaires GNU</text>
          <text x="48" y="83" class="lx-svg-code">bash, coreutils, navigateur</text>

          <rect x="320" y="44" width="265" height="52" rx="7" class="lx-svg-box" data-tone="${act.blocked ? "muted" : "cyan"}" data-active="${!act.blocked}"></rect>
          <text x="334" y="65" class="lx-svg-title">Bibliothèque C Standard (POSIX)</text>
          <text x="334" y="83" class="lx-svg-code">glibc / musl : open, read, write</text>

          ${
            !isMono
              ? `<rect x="615" y="44" width="232" height="52" rx="7" class="lx-svg-box" data-tone="violet" data-active="true"></rect>
                 <text x="628" y="65" class="lx-svg-title" data-tone="violet">Serveurs en User Space</text>
                 <text x="628" y="83" class="lx-svg-sub">Pilotes &amp; FS isolés (IPC coûteux)</text>`
              : `<rect x="615" y="44" width="232" height="52" rx="7" class="lx-svg-box" data-tone="muted"></rect>
                 <text x="628" y="65" class="lx-svg-title">Portabilité Norme POSIX</text>
                 <text x="628" y="83" class="lx-svg-sub">Même API C/Shell sur tout UNIX</text>`
          }

          <!-- Frontière Syscall -->
          <line x1="20" y1="126" x2="860" y2="126" class="lx-svg-edge" data-tone="${act.blocked ? "red" : "orange"}"></line>
          <rect x="275" y="113" width="330" height="26" rx="13" class="lx-svg-box" data-tone="${act.blocked ? "red" : "orange"}"></rect>
          <text x="440" y="130" text-anchor="middle" class="lx-svg-code" data-tone="${act.blocked ? "red" : "orange"}">${esc(act.syscall)}</text>

          <!-- Zone Kernel Space -->
          <rect x="16" y="148" width="848" height="74" class="lx-svg-zone" data-tone="${isMono ? "green" : "violet"}"></rect>
          <text x="30" y="167" class="lx-svg-title" data-tone="${isMono ? "green" : "violet"}">${isMono ? "ESPACE NOYAU LINUX (Kernel Space — Ring 0 Monolithique Modulaire)" : "MICRO-NOYAU MINIMAL (Ring 0 : Ordonnanceur + IPC uniquement)"}</text>

          <rect x="34" y="176" width="190" height="36" rx="6" class="lx-svg-box" data-tone="green"></rect>
          <text x="129" y="198" text-anchor="middle" class="lx-svg-code">Ordonnanceur &amp; IPC</text>

          <rect x="242" y="176" width="195" height="36" rx="6" class="lx-svg-box" data-tone="${isMono ? "cyan" : "muted"}" data-dashed="${!isMono}"></rect>
          <text x="339" y="198" text-anchor="middle" class="lx-svg-code">${isMono ? "VFS & Mémoire (MMU)" : "Déporté en Ring 3"}</text>

          <rect x="455" y="176" width="185" height="36" rx="6" class="lx-svg-box" data-tone="${isMono ? "blue" : "muted"}" data-dashed="${!isMono}"></rect>
          <text x="547" y="198" text-anchor="middle" class="lx-svg-code">${isMono ? "Pile Réseau TCP/IP" : "Déporté en Ring 3"}</text>

          <rect x="658" y="176" width="190" height="36" rx="6" class="lx-svg-box" data-tone="${isMono ? "yellow" : "muted"}" data-dashed="${!isMono}"></rect>
          <text x="753" y="198" text-anchor="middle" class="lx-svg-code">${isMono ? "Modules .ko (Pilotes)" : "Déporté en Ring 3"}</text>

          <!-- Matériel -->
          <rect x="16" y="236" width="848" height="38" rx="8" class="lx-svg-box" data-tone="dark"></rect>
          <text x="440" y="260" text-anchor="middle" class="lx-svg-code" data-tone="light">MATÉRIEL PHYSIQUE : CPU · Mémoire Vive (RAM) · Stockage NVMe/SSD · Cartes Réseau &amp; Écran</text>

          <!-- Flèches dynamiques -->
          ${
            act.blocked
              ? `<path d="M 149 96 L 149 234" class="lx-svg-edge" data-tone="red" data-flow="active" marker-end="url(#kern-arr-red)"></path>`
              : `<path d="M 264 70 L 318 70" class="lx-svg-edge" data-tone="cyan" data-flow="active" marker-end="url(#kern-arr-cyan)"></path>
                 <path d="M 440 96 L 440 111" class="lx-svg-edge" data-tone="orange" data-flow="active" marker-end="url(#kern-arr-orange)"></path>
                 <path d="M 547 139 L 547 174" class="lx-svg-edge" data-tone="orange" data-flow="active" marker-end="url(#kern-arr-orange)"></path>
                 <path d="M 547 212 L 547 234" class="lx-svg-edge" data-tone="green" data-flow="active" marker-end="url(#kern-arr-green)"></path>`
          }
        </svg>
      </div>

      <div class="lx-metrics">
        <div class="lx-metric" data-state="${act.blocked ? "danger" : "info"}">
          <div class="lx-metric-label">Appel C / POSIX</div>
          <div class="lx-metric-val">${esc(act.posixFn)}</div>
        </div>
        <div class="lx-metric" data-state="${act.blocked ? "danger" : "ok"}">
          <div class="lx-metric-label">Sous-système sollicité</div>
          <div class="lx-metric-val">${esc(act.subsys)}</div>
        </div>
        <div class="lx-metric" data-state="violet">
          <div class="lx-metric-label">Cible Matérielle</div>
          <div class="lx-metric-val">${esc(act.hw)}</div>
        </div>
      </div>

      <div class="lx-console">
        <div class="lx-console-line" data-stream="${act.blocked ? "danger" : "ok"}">› ${esc(act.detail)}</div>
        <div class="lx-console-line" data-stream="info">› ${isMono ? "Noyau Linux (monolithique modulaire) : appels directs ultra-rapides en Ring 0 + pilotes chargeables à chaud (.ko) sans redémarrer." : "Micro-noyau (ex. Minix 3, QNX) : résilience accrue si un pilote plante en Ring 3, mais surcoût de messages IPC à chaque opération."}</div>
      </div>
    `;

    root.querySelectorAll("[data-act]").forEach((b) => {
      b.addEventListener("click", () => {
        state.action = b.dataset.act;
        render();
      });
    });
    root.querySelector("[data-arch]")?.addEventListener("click", () => {
      state.arch = state.arch === "monolithic" ? "micro" : "monolithic";
      render();
    });
  }

  render();
  return { destroy() { target.innerHTML = ""; } };
}

// ==========================================================================
// 1.2 TERMINAL, PTY/TTY, LINE DISCIPLINE & RACCOURCIS CLAVIER
// ==========================================================================

export function createTtyPtySimulator(container) {
  const target = resolveTarget(container);
  if (!target) return null;
  target.innerHTML = "";

  const events = {
    text: {
      key: "Frappe 'e' 'c' 'h' 'o'",
      interceptedBy: "Tampon Readline de Bash",
      emulAction: "Transmet les octets UTF-8 vers le descripteur PTY maître (ptmx)",
      ldiscAction: "Mode non-canonique (Readline actif) : relaie chaque octet et renvoie l'écho visuel",
      shellAction: "Bash insère 'echo' à la position du curseur dans sa ligne d'édition",
      before: "student@linux:~$ █",
      after: "student@linux:~$ echo█",
      tone: "cyan"
    },
    home_end: {
      key: "Ctrl + A  /  Début (Home)",
      interceptedBy: "Bibliothèque GNU Readline (dans Bash)",
      emulAction: "Envoie l'octet de contrôle 0x01 (^A) ou la séquence ANSI ESC[H",
      ldiscAction: "Transmet le code de déplacement sans terminer la saisie",
      shellAction: "Propulse instantanément le curseur au tout début de la commande (Ctrl+E = tout à la fin)",
      before: "student@linux:~$ echo bonjour le monde█",
      after: "student@linux:~$ █echo bonjour le monde",
      tone: "blue"
    },
    ctrl_w: {
      key: "Ctrl + W  (Effacer mot précédent)",
      interceptedBy: "Discipline de ligne / Readline (WERASE)",
      emulAction: "Envoie l'octet ASCII 0x17 (ETB / ^W)",
      ldiscAction: "Reconnu comme caractère d'édition WERASE (termios)",
      shellAction: "Supprime d'un seul bloc le mot entier situé juste à gauche du curseur (Ctrl+U efface jusqu'au début)",
      before: "student@linux:~$ echo texte_errone█",
      after: "student@linux:~$ echo █",
      tone: "yellow"
    },
    copy_paste: {
      key: "Ctrl + Maj + C  /  Clic Molette",
      interceptedBy: "Émulateur de Terminal Graphique (100 % local !)",
      emulAction: "Copie la sélection dans le presse-papiers graphique SANS rien envoyer au PTY ni au Shell !",
      ldiscAction: "Aucun octet reçu (évite d'envoyer le caractère d'interruption ^C 0x03 !)",
      shellAction: "La commande en cours reste intacte ; clic molette colle directement la sélection primaire",
      before: "student@linux:~$ [echo bonjour]█  (sélectionné)",
      after: "student@linux:~$ echo bonjour█   (copié sans interrompre !)",
      tone: "green"
    },
    ctrl_d: {
      key: "Ctrl + D  (Fin de flux EOF)",
      interceptedBy: "Discipline de ligne Noyau (VEOF = 0x04)",
      emulAction: "Envoie l'octet ASCII 0x04 (EOT)",
      ldiscAction: "Vide le tampon d'entrée : read() dans le Shell reçoit 0 octet lu (End-Of-File)",
      shellAction: "Sur une ligne vide, Bash interprète EOF comme la fermeture propre de la session (équivalent à exit)",
      before: "student@linux:~$ █",
      after: "déconnexion (fermeture propre du shell et du pseudo-terminal /dev/pts/0)",
      tone: "orange"
    }
  };

  const state = { ev: "text" };
  const root = document.createElement("div");
  root.className = "lx-sim";
  target.appendChild(root);

  function render() {
    const cur = events[state.ev];
    const stopAtEmul = state.ev === "copy_paste";

    root.innerHTML = `
      <div class="lx-toolbar">
        <span class="lx-toolbar-label">Action clavier :</span>
        <button type="button" class="lx-btn ${state.ev === "text" ? "is-active" : ""}" data-ev="text" data-variant="cyan">
          <i class="bi bi-fonts"></i> Saisie standard
        </button>
        <button type="button" class="lx-btn ${state.ev === "home_end" ? "is-active" : ""}" data-ev="home_end">
          <i class="bi bi-arrow-bar-left"></i> Début / Ctrl+A
        </button>
        <button type="button" class="lx-btn ${state.ev === "ctrl_w" ? "is-active" : ""}" data-ev="ctrl_w" data-variant="warning">
          <i class="bi bi-backspace"></i> Ctrl+W (Mot)
        </button>
        <button type="button" class="lx-btn ${state.ev === "copy_paste" ? "is-active" : ""}" data-ev="copy_paste" data-variant="success">
          <i class="bi bi-clipboard-check"></i> Ctrl+Maj+C / Molette
        </button>
        <button type="button" class="lx-btn ${state.ev === "ctrl_d" ? "is-active" : ""}" data-ev="ctrl_d" data-variant="danger">
          <i class="bi bi-box-arrow-right"></i> Ctrl+D (EOF)
        </button>
      </div>

      <div class="lx-diagram-panel">
        <div class="lx-diagram-caption">
          <span>Chaîne complète : Fenêtre Graphique → Pseudo-Terminal Noyau (PTY) → Shell Bash</span>
          <span class="lx-pill" data-tone="${cur.tone}">Traitement : ${esc(cur.interceptedBy)}</span>
        </div>
        <svg class="lx-svg" viewBox="0 0 880 155" role="img" aria-label="Chaîne Émulateur de terminal, PTY maître, discipline de ligne noyau, PTS esclave et Shell Bash">
          ${svgDefs("tty")}
          <rect x="14" y="28" width="185" height="92" rx="8" class="lx-svg-box" data-tone="green" data-active="${stopAtEmul}"></rect>
          <text x="106" y="54" text-anchor="middle" class="lx-svg-title" data-tone="green">1. Émulateur Terminal</text>
          <text x="106" y="74" text-anchor="middle" class="lx-svg-code">GUI (Alacritty, GNOME…)</text>
          <text x="106" y="95" text-anchor="middle" class="lx-svg-sub">Rendu police, couleurs, copie</text>

          <rect x="242" y="18" width="396" height="112" class="lx-svg-zone" data-tone="orange"></rect>
          <text x="440" y="36" text-anchor="middle" class="lx-svg-title" data-tone="orange">2. SOUS-SYSTÈME TTY / PTY DU NOYAU (Ring 0)</text>

          <rect x="258" y="48" width="112" height="68" rx="6" class="lx-svg-box" data-tone="${stopAtEmul ? "muted" : "cyan"}"></rect>
          <text x="314" y="74" text-anchor="middle" class="lx-svg-code">PTY Maître</text>
          <text x="314" y="94" text-anchor="middle" class="lx-svg-sub">/dev/ptmx</text>

          <rect x="386" y="48" width="122" height="68" rx="6" class="lx-svg-box" data-tone="${stopAtEmul ? "muted" : "orange"}" data-active="${state.ev === "ctrl_d"}"></rect>
          <text x="447" y="74" text-anchor="middle" class="lx-svg-code">Line Discipline</text>
          <text x="447" y="94" text-anchor="middle" class="lx-svg-sub">Écho, EOF, termios</text>

          <rect x="524" y="48" width="100" height="68" rx="6" class="lx-svg-box" data-tone="${stopAtEmul ? "muted" : "cyan"}"></rect>
          <text x="574" y="74" text-anchor="middle" class="lx-svg-code">PTY Esclave</text>
          <text x="574" y="94" text-anchor="middle" class="lx-svg-sub">/dev/pts/0</text>

          <rect x="680" y="28" width="186" height="92" rx="8" class="lx-svg-box" data-tone="${stopAtEmul ? "muted" : "blue"}" data-active="${!stopAtEmul}"></rect>
          <text x="773" y="54" text-anchor="middle" class="lx-svg-title" data-tone="${stopAtEmul ? "" : "blue"}">3. Interpréteur Shell</text>
          <text x="773" y="74" text-anchor="middle" class="lx-svg-code">bash (boucle REPL)</text>
          <text x="773" y="95" text-anchor="middle" class="lx-svg-sub">Readline, prompt, commandes</text>

          <path d="M 199 74 L 256 74" class="lx-svg-edge" data-tone="${stopAtEmul ? "muted" : "cyan"}" data-flow="${!stopAtEmul ? "active" : ""}" marker-end="url(#tty-arr-${stopAtEmul ? "muted" : "cyan"})"></path>
          <path d="M 370 74 L 384 74" class="lx-svg-edge" data-tone="${stopAtEmul ? "muted" : "orange"}"></path>
          <path d="M 508 74 L 522 74" class="lx-svg-edge" data-tone="${stopAtEmul ? "muted" : "orange"}"></path>
          <path d="M 624 74 L 678 74" class="lx-svg-edge" data-tone="${stopAtEmul ? "muted" : "blue"}" data-flow="${!stopAtEmul ? "active" : ""}" marker-end="url(#tty-arr-${stopAtEmul ? "muted" : "blue"})"></path>
        </svg>
      </div>

      <div class="lx-grid-3">
        <div class="lx-card" data-state="${stopAtEmul ? "ok" : ""}">
          <div class="lx-card-title"><i class="bi bi-window"></i> Émulateur Graphique</div>
          <div class="lx-card-body">${esc(cur.emulAction)}</div>
        </div>
        <div class="lx-card" data-state="${state.ev === "ctrl_d" ? "warn" : ""}">
          <div class="lx-card-title"><i class="bi bi-cpu"></i> Discipline de Ligne (TTY)</div>
          <div class="lx-card-body">${esc(cur.ldiscAction)}</div>
        </div>
        <div class="lx-card" data-state="${!stopAtEmul ? "info" : ""}">
          <div class="lx-card-title"><i class="bi bi-terminal-fill"></i> Réaction du Shell Bash</div>
          <div class="lx-card-body">${esc(cur.shellAction)}</div>
        </div>
      </div>

      <div class="lx-console">
        <div class="lx-console-line" data-stream="muted">Avant [${esc(cur.key)}] : ${esc(cur.before)}</div>
        <div class="lx-console-line" data-stream="ok">Après [${esc(cur.key)}] : ${esc(cur.after)}</div>
      </div>
    `;

    root.querySelectorAll("[data-ev]").forEach((b) => {
      b.addEventListener("click", () => {
        state.ev = b.dataset.ev;
        render();
      });
    });
  }

  render();
  return { destroy() { target.innerHTML = ""; } };
}

// ==========================================================================
// 1.3 ANALYSEUR SYNTAXIQUE DE COMMANDE & LABORATOIRE COULEURS ANSI (echo -e)
// ==========================================================================

export function createCommandAnsiSimulator(container) {
  const target = resolveTarget(container);
  if (!target) return null;
  target.innerHTML = "";

  const presets = {
    man_sec2: 'man 2 open',
    echo_ansi: 'echo -e "\\033[1;32;40m OK \\033[0m Serveur prêt"',
    whatis_multi: 'whatis --long printf echo',
    end_opts: 'echo -n -- -texte-avec-tiret'
  };

  const state = {
    preset: "echo_ansi",
    attr: "1",
    fg: "32",
    bg: "40",
    sampleText: " Alerte Système POSIX "
  };

  const root = document.createElement("div");
  root.className = "lx-sim";
  target.appendChild(root);

  function parseTokens(cmdLine) {
    const raw = [];
    let cur = "";
    let inQ = false;
    for (let i = 0; i < cmdLine.length; i++) {
      const ch = cmdLine[i];
      if (ch === '"') {
        inQ = !inQ;
        cur += ch;
      } else if (ch === " " && !inQ) {
        if (cur) { raw.push(cur); cur = ""; }
      } else {
        cur += ch;
      }
    }
    if (cur) raw.push(cur);

    let stopOpts = false;
    return raw.map((tok, idx) => {
      if (idx === 0) {
        const isBuiltin = ["echo", "history", "type", "help"].includes(tok);
        return { tok, role: isBuiltin ? "Commande Builtin" : "Programme Externe", tone: "green" };
      }
      if (!stopOpts && tok === "--") {
        stopOpts = true;
        return { tok, role: "Fin d'options POSIX", tone: "violet" };
      }
      if (!stopOpts && tok.startsWith("--") && tok.length > 2) {
        return { tok, role: "Option longue GNU", tone: "cyan" };
      }
      if (!stopOpts && tok.startsWith("-") && tok.length > 1) {
        return { tok, role: "Option courte POSIX", tone: "yellow" };
      }
      if (raw[0] === "man" && idx === 1 && /^[1-8]$/.test(tok)) {
        const secMap = { "1": "Sec. 1 (Commandes)", "2": "Sec. 2 (Syscalls)", "3": "Sec. 3 (Lib C)" };
        return { tok, role: secMap[tok] || `Section ${tok} du manuel`, tone: "orange" };
      }
      return { tok, role: `Paramètre #${idx}`, tone: "blue" };
    });
  }

  function render() {
    const cmdLine = presets[state.preset];
    const parsed = parseTokens(cmdLine);

    const codes = [];
    if (state.attr !== "none") codes.push(state.attr);
    if (state.fg !== "none") codes.push(state.fg);
    if (state.bg !== "none") codes.push(state.bg);
    const sgrCode = codes.length ? codes.join(";") : "0";
    const ansiCmd = `echo -e "\\033[${sgrCode}m${state.sampleText}\\033[0m"`;

    root.innerHTML = `
      <div class="lx-toolbar">
        <span class="lx-toolbar-label">Exemple grammatical :</span>
        <button type="button" class="lx-btn ${state.preset === "echo_ansi" ? "is-active" : ""}" data-pre="echo_ansi" data-variant="success">
          <i class="bi bi-palette"></i> echo -e (Builtin + ANSI)
        </button>
        <button type="button" class="lx-btn ${state.preset === "man_sec2" ? "is-active" : ""}" data-pre="man_sec2" data-variant="warning">
          <i class="bi bi-book"></i> man 2 open (Appel système)
        </button>
        <button type="button" class="lx-btn ${state.preset === "whatis_multi" ? "is-active" : ""}" data-pre="whatis_multi" data-variant="cyan">
          <i class="bi bi-question-circle"></i> whatis --long
        </button>
        <button type="button" class="lx-btn ${state.preset === "end_opts" ? "is-active" : ""}" data-pre="end_opts" data-variant="violet">
          <i class="bi bi-slash-square"></i> Marqueur --
        </button>
      </div>

      <div class="lx-token-strip" aria-label="Décomposition syntaxique des jetons de la commande">
        ${parsed
          .map(
            (p) => `<div class="lx-token-box" data-tone="${p.tone}">
              <span class="lx-token-k">${esc(p.role)}</span>
              <span class="lx-token-v" data-tone="${p.tone}">${esc(p.tok)}</span>
            </div>`
          )
          .join("")}
      </div>

      <div class="lx-controls">
        <div class="lx-control-group">
          <div class="lx-control-head"><span>Attribut de base (0–8)</span><span class="lx-control-val">${state.attr === "none" ? "Aucun" : state.attr}</span></div>
          <select class="lx-select" data-ansi="attr">
            <option value="0" ${state.attr === "0" ? "selected" : ""}>0 — Réinitialise (Normal)</option>
            <option value="1" ${state.attr === "1" ? "selected" : ""}>1 — Gras / Intense</option>
            <option value="2" ${state.attr === "2" ? "selected" : ""}>2 — Fin / Atténué (Dim)</option>
            <option value="4" ${state.attr === "4" ? "selected" : ""}>4 — Souligné</option>
            <option value="7" ${state.attr === "7" ? "selected" : ""}>7 — Vidéo inversée</option>
            <option value="8" ${state.attr === "8" ? "selected" : ""}>8 — Caché</option>
          </select>
        </div>
        <div class="lx-control-group">
          <div class="lx-control-head"><span>Couleur Texte (30–37)</span><span class="lx-control-val">${state.fg === "none" ? "Défaut" : state.fg}</span></div>
          <select class="lx-select" data-ansi="fg">
            <option value="none" ${state.fg === "none" ? "selected" : ""}>Défaut du terminal</option>
            <option value="30" ${state.fg === "30" ? "selected" : ""}>30 — Noir</option>
            <option value="31" ${state.fg === "31" ? "selected" : ""}>31 — Rouge</option>
            <option value="32" ${state.fg === "32" ? "selected" : ""}>32 — Vert</option>
            <option value="33" ${state.fg === "33" ? "selected" : ""}>33 — Jaune</option>
            <option value="34" ${state.fg === "34" ? "selected" : ""}>34 — Bleu</option>
            <option value="35" ${state.fg === "35" ? "selected" : ""}>35 — Magenta</option>
            <option value="36" ${state.fg === "36" ? "selected" : ""}>36 — Cyan</option>
            <option value="37" ${state.fg === "37" ? "selected" : ""}>37 — Blanc</option>
          </select>
        </div>
        <div class="lx-control-group">
          <div class="lx-control-head"><span>Arrière-plan (40–47)</span><span class="lx-control-val">${state.bg === "none" ? "Transparent" : state.bg}</span></div>
          <select class="lx-select" data-ansi="bg">
            <option value="none" ${state.bg === "none" ? "selected" : ""}>Transparent (Aucun)</option>
            <option value="40" ${state.bg === "40" ? "selected" : ""}>40 — Fond Noir</option>
            <option value="41" ${state.bg === "41" ? "selected" : ""}>41 — Fond Rouge</option>
            <option value="42" ${state.bg === "42" ? "selected" : ""}>42 — Fond Vert</option>
            <option value="43" ${state.bg === "43" ? "selected" : ""}>43 — Fond Jaune</option>
            <option value="44" ${state.bg === "44" ? "selected" : ""}>44 — Fond Bleu</option>
            <option value="45" ${state.bg === "45" ? "selected" : ""}>45 — Fond Magenta</option>
            <option value="46" ${state.bg === "46" ? "selected" : ""}>46 — Fond Cyan</option>
            <option value="47" ${state.bg === "47" ? "selected" : ""}>47 — Fond Blanc</option>
          </select>
        </div>
      </div>

      <div class="lx-ansi-screen">
        <div class="lx-console-line" data-stream="prompt">$ ${esc(ansiCmd)}</div>
        <div>
          <span class="lx-ansi-sample"
            data-fg="${state.fg}"
            data-bg="${state.bg}"
            data-bold="${state.attr === "1"}"
            data-dim="${state.attr === "2"}"
            data-underline="${state.attr === "4"}"
            data-reverse="${state.attr === "7"}"
            data-hidden="${state.attr === "8"}">${esc(state.sampleText)}</span>
          <span class="lx-console-line" data-stream="muted"> ← Réinitialisé proprement par \\033[0m</span>
        </div>
      </div>
    `;

    root.querySelectorAll("[data-pre]").forEach((b) => {
      b.addEventListener("click", () => {
        state.preset = b.dataset.pre;
        render();
      });
    });
    root.querySelectorAll("[data-ansi]").forEach((sel) => {
      sel.addEventListener("change", () => {
        state[sel.dataset.ansi] = sel.value;
        render();
      });
    });
  }

  render();
  return { destroy() { target.innerHTML = ""; } };
}

// ==========================================================================
// 2.1 HIÉRARCHIE FHS & NAVIGATION SPATIALE (pwd, cd, ls -la)
// ==========================================================================

export function createFhsTreeSimulator(container) {
  const target = resolveTarget(container);
  if (!target) return null;
  target.innerHTML = "";

  const dirs = {
    "/": { x: 390, y: 14, w: 120, parent: null, tone: "orange", role: "Racine unique du système (seul dossier où .. pointe sur lui-même !)", files: [".", "..", "bin -> usr/bin", "boot", "dev", "etc", "home", "opt", "proc", "tmp", "usr", "var"] },
    "/etc": { x: 14, y: 106, w: 98, parent: "/", tone: "yellow", role: "Configurations textuelles globales de la machine et des services", files: [".", "..", "fstab", "hosts", "os-release", "passwd", "profile", "ssh"] },
    "/usr": { x: 124, y: 106, w: 98, parent: "/", tone: "blue", role: "Programmes, bibliothèques et documentation en lecture seule (UsrMerge : /bin pointe ici)", files: [".", "..", "bin", "include", "lib", "local", "sbin", "share"] },
    "/home": { x: 234, y: 106, w: 98, parent: "/", tone: "green", role: "Espaces personnels des utilisateurs humains", files: [".", "..", "student"] },
    "/var": { x: 344, y: 106, w: 98, parent: "/", tone: "cyan", role: "Données variables en cours de fonctionnement : journaux (/var/log), caches, bases", files: [".", "..", "cache", "lib", "log", "spool", "tmp"] },
    "/tmp": { x: 454, y: 106, w: 98, parent: "/", tone: "yellow", role: "Fichiers temporaires volatiles partagés (purgés au redémarrage)", files: [".", "..", ".X11-unix", "session.tmp"] },
    "/boot": { x: 564, y: 106, w: 98, parent: "/", tone: "red", role: "Noyau vmlinuz, initramfs et chargeur GRUB — NE JAMAIS modifier à la main !", files: [".", "..", "efi", "grub", "initrd.img", "vmlinuz"] },
    "/dev": { x: 674, y: 106, w: 98, parent: "/", tone: "violet", role: "Fichiers spéciaux de périphériques matériels et virtuels (null, random, pts, sda)", files: [".", "..", "null", "pts", "random", "tty", "urandom", "zero"] },
    "/proc": { x: 784, y: 106, w: 98, parent: "/", tone: "violet", role: "Pseudo-système de fichiers virtuel en RAM exposant le noyau et les processus en direct", files: [".", "..", "1", "cpuinfo", "meminfo", "mounts", "uptime", "version"] },
    "/home/student": { x: 205, y: 198, w: 146, parent: "/home", tone: "green", role: "Dossier personnel ~ de l'étudiant : votre bac à sable libre sans besoin de droits root", files: [".", "..", ".bashrc", ".profile", "Documents", "labs", "notes.txt"] },
    "/var/log": { x: 375, y: 198, w: 146, parent: "/var", tone: "cyan", role: "Journaux d'événements système, sécurité et services", files: [".", "..", "apt", "auth.log", "dmesg", "journal", "syslog"] }
  };

  const state = { cwd: "/home/student", showHidden: true, lastCmd: "cd ~" };
  const root = document.createElement("div");
  root.className = "lx-sim";
  target.appendChild(root);

  function resolveCd(arg) {
    if (!arg || arg === "~") return "/home/student";
    if (arg === ".") return state.cwd;
    if (arg === "..") return dirs[state.cwd].parent || "/";
    if (arg.startsWith("~/")) {
      const sub = `/home/student/${arg.slice(2)}`.replace(/\/+$/, "");
      return dirs[sub] ? sub : state.cwd;
    }
    if (arg.startsWith("/")) {
      const norm = arg === "/" ? "/" : arg.replace(/\/+$/, "");
      return dirs[norm] ? norm : state.cwd;
    }
    const base = state.cwd === "/" ? "" : state.cwd;
    if (arg === "../var/log") {
      const up = dirs[state.cwd].parent || "/";
      const cand = `${up === "/" ? "" : up}/var/log`;
      return dirs[cand] ? cand : state.cwd;
    }
    const rel = `${base}/${arg}`.replace(/\/+$/, "");
    return dirs[rel] ? rel : state.cwd;
  }

  function render() {
    const cur = dirs[state.cwd];
    const promptPath = state.cwd === "/home/student" ? "~" : state.cwd;
    const visibleFiles = cur.files.filter((f) => state.showHidden || !f.startsWith("."));

    const edges = Object.entries(dirs)
      .filter(([, d]) => d.parent)
      .map(([path, d]) => {
        const p = dirs[d.parent];
        const active = path === state.cwd || (state.cwd.startsWith(`${path}/`) && path !== "/");
        const x1 = p.x + Math.round(p.w / 2);
        const y1 = p.y + 46;
        const x2 = d.x + Math.round(d.w / 2);
        const y2 = d.y;
        return `<path d="M ${x1} ${y1} C ${x1} ${(y1 + y2) / 2}, ${x2} ${(y1 + y2) / 2}, ${x2} ${y2}" class="lx-svg-edge" data-tone="${active ? "green" : "muted"}" data-flow="${active ? "active" : ""}"></path>`;
      })
      .join("");

    const nodes = Object.entries(dirs)
      .map(([path, d]) => {
        const isCur = path === state.cwd;
        const label = path === "/home/student" ? "~/ (student)" : path;
        const cx = d.x + Math.round(d.w / 2);
        return `<g class="lx-svg-node-group" data-goto="${esc(path)}">
          <rect x="${d.x}" y="${d.y}" width="${d.w}" height="46" rx="7" class="lx-svg-box" data-tone="${isCur ? "green" : d.tone}" data-active="${isCur}"></rect>
          <text x="${cx}" y="${d.y + 21}" text-anchor="middle" class="lx-svg-code" data-tone="${isCur ? "green" : d.tone}">${esc(label)}</text>
          <text x="${cx}" y="${d.y + 37}" text-anchor="middle" class="lx-svg-sub">${isCur ? "● actif" : "cliquer"}</text>
        </g>`;
      })
      .join("");

    root.innerHTML = `
      <div class="lx-toolbar">
        <span class="lx-toolbar-label">Tester cd :</span>
        <button type="button" class="lx-btn" data-cd="~" data-variant="success"><i class="bi bi-house"></i> cd ~</button>
        <button type="button" class="lx-btn" data-cd=".."><i class="bi bi-arrow-90deg-up"></i> cd .. (Parent)</button>
        <button type="button" class="lx-btn" data-cd="."><i class="bi bi-record-circle"></i> cd . (Ici)</button>
        <button type="button" class="lx-btn" data-cd="/var/log" data-variant="cyan"><i class="bi bi-geo-alt"></i> cd /var/log (Absolu)</button>
        <button type="button" class="lx-btn" data-cd="/etc" data-variant="warning"><i class="bi bi-sliders"></i> cd /etc</button>
        <button type="button" class="lx-btn ${state.showHidden ? "is-active" : ""}" data-toggle="hidden" data-variant="violet">
          <i class="bi bi-eye"></i> Option -a (${state.showHidden ? "cachés visibles" : "cachés masqués"})
        </button>
      </div>

      <div class="lx-diagram-panel">
        <div class="lx-diagram-caption">
          <span>Arbre Unique Inversé FHS 3.0 — Cliquez sur n'importe quel répertoire</span>
          <span class="lx-pill" data-tone="ok">pwd = ${esc(state.cwd)}</span>
        </div>
        <svg class="lx-svg" viewBox="0 0 896 258" role="img" aria-label="Arborescence FHS Linux à partir de la racine /">
          ${edges}
          ${nodes}
        </svg>
      </div>

      <div class="lx-grid-2">
        <div class="lx-card" data-state="${state.cwd === "/boot" ? "danger" : "info"}">
          <div class="lx-card-head">
            <span class="lx-card-title"><i class="bi bi-folder2-open"></i> Rôle FHS de <code>${esc(state.cwd)}</code></span>
            <span class="lx-pill" data-tone="${state.cwd.startsWith("/home") ? "ok" : "warn"}">${state.cwd.startsWith("/home") || state.cwd === "/tmp" ? "Écriture permise" : "Lecture seule (hors admin)"}</span>
          </div>
          <div class="lx-card-body">${esc(cur.role)}</div>
        </div>
        <div class="lx-console">
          <div class="lx-console-line" data-stream="prompt">student@linux:${esc(promptPath)}$ ${esc(state.lastCmd)} &amp;&amp; pwd</div>
          <div class="lx-console-line" data-stream="ok">${esc(state.cwd)}</div>
          <div class="lx-console-line" data-stream="prompt">student@linux:${esc(promptPath)}$ ls ${state.showHidden ? "-la" : "-l"}</div>
          <div class="lx-console-line" data-stream="info">${visibleFiles.map((f) => esc(f)).join("   ")}</div>
        </div>
      </div>
    `;

    root.querySelectorAll("[data-goto]").forEach((g) => {
      g.addEventListener("click", () => {
        state.lastCmd = `cd ${g.dataset.goto}`;
        state.cwd = g.dataset.goto;
        render();
      });
    });
    root.querySelectorAll("[data-cd]").forEach((b) => {
      b.addEventListener("click", () => {
        const arg = b.dataset.cd;
        state.lastCmd = `cd ${arg}`;
        state.cwd = resolveCd(arg);
        render();
      });
    });
    root.querySelector('[data-toggle="hidden"]')?.addEventListener("click", () => {
      state.showHidden = !state.showHidden;
      render();
    });
  }

  render();
  return { destroy() { target.innerHTML = ""; } };
}

// ==========================================================================
// 2.2 CYCLE DE VIE DES FICHIERS, MAGIC BYTES (file) & EXPANSION GLOBBING
// ==========================================================================

export function createGlobbingLifecycleSimulator(container) {
  const target = resolveTarget(container);
  if (!target) return null;
  target.innerHTML = "";

  const sampleFiles = [
    { name: "rapport_2024.txt", magic: "UTF-8 Unicode text", size: "4.2K" },
    { name: "rapport_2025.txt", magic: "UTF-8 Unicode text", size: "6.8K" },
    { name: "rapport_2026.md", magic: "ASCII text (Markdown)", size: "3.1K" },
    { name: "note_a.txt", magic: "UTF-8 Unicode text", size: "512B" },
    { name: "note_b.txt", magic: "UTF-8 Unicode text", size: "640B" },
    { name: "note_12.txt", magic: "UTF-8 Unicode text", size: "1.1K" },
    { name: "facture.txt", magic: "PDF document, version 1.7 (extension trompeuse !)", size: "148K" },
    { name: ".secret.txt", magic: "ASCII text (fichier caché : point initial)", size: "120B" }
  ];

  const patterns = {
    star_txt: { glob: "*.txt", desc: "L'étoile * remplace 0 à N caractères quelconques (sauf le '.' initial des fichiers cachés !)." },
    qmark: { glob: "note_?.txt", desc: "Le point d'interrogation ? exige exactement UN caractère unique (note_a.txt matche, mais pas note_12.txt !)." },
    range: { glob: "rapport_202[4-5].*", desc: "Les crochets [4-5] ciblent un caractère compris dans la plage indiquée." },
    neg: { glob: "note_[!0-9]*.txt", desc: "Le point d'exclamation [!0-9] en tête de crochets exclut tout caractère numérique (POSIX)." },
    hidden: { glob: ".*.txt", desc: "Un point explicite en début de motif permet de cibler les fichiers cachés." }
  };

  const state = { patKey: "star_txt", cmd: "ls -d" };
  const root = document.createElement("div");
  root.className = "lx-sim";
  target.appendChild(root);

  function globToRegex(glob) {
    let rx = "^";
    for (let i = 0; i < glob.length; i++) {
      const c = glob[i];
      if (c === "*") rx += ".*";
      else if (c === "?") rx += ".";
      else if (c === "[") {
        let j = i + 1;
        let cls = "[";
        if (glob[j] === "!") { cls += "^"; j++; }
        while (j < glob.length && glob[j] !== "]") { cls += glob[j]; j++; }
        cls += "]";
        rx += cls;
        i = j;
      } else {
        rx += c.replace(/[.+^${}()|\\]/g, "\\$&");
      }
    }
    rx += "$";
    return new RegExp(rx);
  }

  function matchGlob(glob, filename) {
    if (filename.startsWith(".") && !glob.startsWith(".")) return false;
    return globToRegex(glob).test(filename);
  }

  function render() {
    const p = patterns[state.patKey];
    const matched = sampleFiles.filter((f) => matchGlob(p.glob, f.name));
    const expandedArgs = matched.length > 0 ? matched.map((m) => m.name).join(" ") : p.glob;

    root.innerHTML = `
      <div class="lx-toolbar">
        <span class="lx-toolbar-label">Motif Shell (Glob) :</span>
        <button type="button" class="lx-btn ${state.patKey === "star_txt" ? "is-active" : ""}" data-pat="star_txt" data-variant="cyan">*.txt</button>
        <button type="button" class="lx-btn ${state.patKey === "qmark" ? "is-active" : ""}" data-pat="qmark" data-variant="warning">note_?.txt</button>
        <button type="button" class="lx-btn ${state.patKey === "range" ? "is-active" : ""}" data-pat="range" data-variant="success">rapport_202[4-5].*</button>
        <button type="button" class="lx-btn ${state.patKey === "neg" ? "is-active" : ""}" data-pat="neg" data-variant="violet">note_[!0-9]*.txt</button>
        <button type="button" class="lx-btn ${state.patKey === "hidden" ? "is-active" : ""}" data-pat="hidden">.*.txt (Cachés)</button>
      </div>

      <div class="lx-controls">
        <div class="lx-control-group">
          <div class="lx-control-head"><span>Commande exécutée sur la sélection</span><span class="lx-control-val">${matched.length} / ${sampleFiles.length} fichiers élus</span></div>
          <select class="lx-select" data-cmd="sel">
            <option value="ls -d" ${state.cmd === "ls -d" ? "selected" : ""}>ls -d (Lister les entrées correspondantes)</option>
            <option value="file" ${state.cmd === "file" ? "selected" : ""}>file (Inspecter les magic bytes indépendamment de l'extension !)</option>
            <option value="cp -t archive/" ${state.cmd === "cp -t archive/" ? "selected" : ""}>cp -t archive/ (Copier en masse dans archive/)</option>
          </select>
        </div>
        <div class="lx-control-group">
          <div class="lx-control-head"><span>Règle d'interprétation du Shell Bash</span></div>
          <div class="small">${esc(p.desc)}</div>
        </div>
      </div>

      <div class="lx-grid-4">
        ${sampleFiles
          .map((f) => {
            const ok = matchGlob(p.glob, f.name);
            const tricky = f.name === "facture.txt";
            return `<div class="lx-card" data-state="${ok ? (tricky && state.cmd === "file" ? "warn" : "ok") : ""}">
              <div class="lx-card-head">
                <span class="lx-card-title"><code>${esc(f.name)}</code></span>
                <span class="lx-pill" data-tone="${ok ? "ok" : "muted"}">${ok ? "Inclus" : "Ignoré"}</span>
              </div>
              <div class="lx-card-body">Taille : <code>${f.size}</code><br>${esc(f.magic)}</div>
            </div>`;
          })
          .join("")}
      </div>

      <div class="lx-console">
        <div class="lx-console-line" data-stream="prompt">1. Vous tapez       : $ ${esc(state.cmd)} ${esc(p.glob)}</div>
        <div class="lx-console-line" data-stream="info">2. Bash développe   : $ ${esc(state.cmd)} ${esc(expandedArgs)}</div>
        ${
          state.cmd === "file"
            ? matched.map((m) => `<div class="lx-console-line" data-stream="${m.name === "facture.txt" ? "warn" : "ok"}">${esc(m.name)}: ${esc(m.magic)}</div>`).join("")
            : `<div class="lx-console-line" data-stream="ok">3. Résultat (${matched.length} élément(s)) : ${matched.map((m) => esc(m.name)).join("  ")}</div>`
        }
      </div>
    `;

    root.querySelectorAll("[data-pat]").forEach((b) => {
      b.addEventListener("click", () => {
        state.patKey = b.dataset.pat;
        render();
      });
    });
    root.querySelector('[data-cmd="sel"]')?.addEventListener("change", (e) => {
      state.cmd = e.target.value;
      render();
    });
  }

  render();
  return { destroy() { target.innerHTML = ""; } };
}

// ==========================================================================
// 2.3 INODES POSIX, HORODATAGES & LIENS PHYSIQUES (ln) VS SYMBOLIQUES (ln -s)
// Inspiré directement et enrichi depuis l'Abrégé Polytech p. 4 !
// ==========================================================================

export function createInodeLinkSimulator(container) {
  const target = resolveTarget(container);
  if (!target) return null;
  target.innerHTML = "";

  const state = { step: "initial" };

  const scenarios = {
    initial: {
      label: "1. Fichier original (touch rapport.txt)",
      cmd: "touch rapport.txt && stat rapport.txt",
      dentries: [{ name: "rapport.txt", inode: 48210, type: "primary" }],
      inodes: [{ id: 48210, mode: "-rw-r--r--", nlinks: 1, size: "2048 octets", mtime: "10:00:00", ctime: "10:00:00", targetPath: null }],
      dataAlive: true,
      note: "Un nom de fichier n'est qu'une étiquette dans le répertoire pointant vers l'inode #48210 (Nlinks = 1)."
    },
    both_links: {
      label: "2. Créer Lien Physique (ln) + Symbolique (ln -s)",
      cmd: "ln rapport.txt sauvegarde.txt && ln -s rapport.txt raccourci.txt",
      dentries: [
        { name: "rapport.txt", inode: 48210, type: "primary" },
        { name: "sauvegarde.txt (ln)", inode: 48210, type: "hard" },
        { name: "raccourci.txt (ln -s)", inode: 99104, type: "sym" }
      ],
      inodes: [
        { id: 48210, mode: "-rw-r--r--", nlinks: 2, size: "2048 octets", mtime: "10:00:00", ctime: "10:02:15 (maj Nlinks !)", targetPath: null },
        { id: 99104, mode: "lrwxrwxrwx", nlinks: 1, size: "11 octets", mtime: "10:02:15", ctime: "10:02:15", targetPath: '"rapport.txt"' }
      ],
      dataAlive: true,
      note: "Le lien physique partage EXACTEMENT le même inode #48210 (Nlinks passe à 2, ctime mis à jour !). Le lien symbolique possède son propre inode #99104 contenant la chaîne 'rapport.txt'."
    },
    rm_original: {
      label: "3. Supprimer l'original (rm rapport.txt)",
      cmd: "rm rapport.txt   # Appel système unlink('rapport.txt')",
      dentries: [
        { name: "sauvegarde.txt (ln)", inode: 48210, type: "hard" },
        { name: "raccourci.txt (ln -s)", inode: 99104, type: "broken" }
      ],
      inodes: [
        { id: 48210, mode: "-rw-r--r--", nlinks: 1, size: "2048 octets", mtime: "10:00:00", ctime: "10:05:40 (Nlinks 2→1)", targetPath: null },
        { id: 99104, mode: "lrwxrwxrwx", nlinks: 1, size: "11 octets", mtime: "10:02:15", ctime: "10:02:15", targetPath: '"rapport.txt" (INTROUVABLE !)' }
      ],
      dataAlive: true,
      note: "SURVIE DU LIEN PHYSIQUE : Nlinks vaut encore 1 sur l'inode #48210, donc aucune donnée disque n'est perdue ! En revanche, raccourci.txt pointe sur un chemin disparu : c'est un lien symbolique brisé (dangling symlink)."
    },
    rm_all: {
      label: "4. Supprimer le dernier lien physique",
      cmd: "rm sauvegarde.txt   # Nlinks tombe à 0 -> libération des blocs !",
      dentries: [{ name: "raccourci.txt (ln -s)", inode: 99104, type: "broken" }],
      inodes: [
        { id: 48210, mode: "(libéré)", nlinks: 0, size: "0 (blocs recyclables)", mtime: "—", ctime: "10:08:00", targetPath: null },
        { id: 99104, mode: "lrwxrwxrwx", nlinks: 1, size: "11 octets", mtime: "10:02:15", ctime: "10:02:15", targetPath: '"rapport.txt" (BRISÉ)' }
      ],
      dataAlive: false,
      note: "Ce n'est que lorsque Nlinks atteint 0 (et qu'aucun processus ne garde le fichier ouvert) que le système de fichiers libère réellement l'inode #48210 et ses blocs de données."
    }
  };

  const root = document.createElement("div");
  root.className = "lx-sim";
  target.appendChild(root);

  function render() {
    const sc = scenarios[state.step];
    const hasOrig = sc.dentries.some((d) => d.name === "rapport.txt");
    const hasHard = sc.dentries.some((d) => d.type === "hard");
    const hasSym = sc.dentries.some((d) => d.type === "sym" || d.type === "broken");
    const symBroken = sc.dentries.some((d) => d.type === "broken");
    const mainInode = sc.inodes[0];

    root.innerHTML = `
      <div class="lx-toolbar">
        <span class="lx-toolbar-label">Cycle expérimental :</span>
        <button type="button" class="lx-btn ${state.step === "initial" ? "is-active" : ""}" data-step="initial">1. touch rapport.txt</button>
        <button type="button" class="lx-btn ${state.step === "both_links" ? "is-active" : ""}" data-step="both_links" data-variant="cyan">2. ln &amp; ln -s</button>
        <button type="button" class="lx-btn ${state.step === "rm_original" ? "is-active" : ""}" data-step="rm_original" data-variant="warning">3. rm rapport.txt</button>
        <button type="button" class="lx-btn ${state.step === "rm_all" ? "is-active" : ""}" data-step="rm_all" data-variant="danger">4. rm sauvegarde.txt</button>
      </div>

      <div class="lx-diagram-panel">
        <div class="lx-diagram-caption">
          <span>Entrées de Répertoire (Noms) → Table des Inodes POSIX → Blocs Disque</span>
          <span class="lx-pill" data-tone="${sc.dataAlive ? "ok" : "danger"}">Inode #48210 : Nlinks = ${mainInode.nlinks}</span>
        </div>
        <svg class="lx-svg" viewBox="0 0 880 245" role="img" aria-label="Schéma comparatif Inode, Lien physique (alias) et Lien symbolique (raccourci)">
          ${svgDefs("ino")}
          <!-- Colonne 1 : Dentries -->
          <text x="115" y="22" text-anchor="middle" class="lx-svg-title" data-tone="blue">1. ENTRÉES DE DOSSIER (Noms)</text>

          <rect x="24" y="36" width="182" height="46" rx="7" class="lx-svg-box" data-tone="${hasOrig ? "blue" : "muted"}" data-dashed="${!hasOrig}"></rect>
          <text x="115" y="57" text-anchor="middle" class="lx-svg-code" data-tone="${hasOrig ? "blue" : "muted"}">rapport.txt</text>
          <text x="115" y="73" text-anchor="middle" class="lx-svg-sub">${hasOrig ? "dentry → #48210" : "supprimé (unlink)"}</text>

          <rect x="24" y="98" width="182" height="46" rx="7" class="lx-svg-box" data-tone="${hasHard ? "green" : "muted"}" data-dashed="${!hasHard}"></rect>
          <text x="115" y="119" text-anchor="middle" class="lx-svg-code" data-tone="${hasHard ? "green" : "muted"}">sauvegarde.txt</text>
          <text x="115" y="135" text-anchor="middle" class="lx-svg-sub">${hasHard ? "Lien physique → #48210" : "non présent"}</text>

          <rect x="24" y="162" width="182" height="46" rx="7" class="lx-svg-box" data-tone="${!hasSym ? "muted" : symBroken ? "red" : "violet"}" data-dashed="${!hasSym || symBroken}"></rect>
          <text x="115" y="183" text-anchor="middle" class="lx-svg-code" data-tone="${!hasSym ? "muted" : symBroken ? "red" : "violet"}">raccourci.txt</text>
          <text x="115" y="199" text-anchor="middle" class="lx-svg-sub">${!hasSym ? "non créé" : "Lien symbolique → #99104"}</text>

          <!-- Colonne 2 : Inodes -->
          <text x="445" y="22" text-anchor="middle" class="lx-svg-title" data-tone="orange">2. TABLE DES INODES POSIX</text>

          <rect x="305" y="36" width="280" height="104" rx="8" class="lx-svg-box" data-tone="${sc.dataAlive ? "orange" : "muted"}" data-dashed="${!sc.dataAlive}" data-active="${sc.dataAlive}"></rect>
          <text x="322" y="58" class="lx-svg-title" data-tone="${sc.dataAlive ? "orange" : ""}">Inode #48210  [Nlinks = ${mainInode.nlinks}]</text>
          <text x="322" y="77" class="lx-svg-code">Mode: ${esc(mainInode.mode)} | UID: 1000</text>
          <text x="322" y="95" class="lx-svg-code">Taille: ${esc(mainInode.size)}</text>
          <text x="322" y="113" class="lx-svg-sub">mtime: ${esc(mainInode.mtime)} | ctime: ${esc(mainInode.ctime)}</text>
          <text x="322" y="130" class="lx-svg-sub">Note : aucun nom de fichier n'est stocké ici !</text>

          <rect x="305" y="156" width="280" height="66" rx="8" class="lx-svg-box" data-tone="${!hasSym ? "muted" : symBroken ? "red" : "violet"}" data-dashed="${!hasSym || symBroken}"></rect>
          <text x="322" y="178" class="lx-svg-title" data-tone="${!hasSym ? "" : symBroken ? "red" : "violet"}">Inode #99104  (Symlink distinct)</text>
          <text x="322" y="198" class="lx-svg-code" data-tone="${symBroken ? "red" : ""}">Cible : ${hasSym ? esc(sc.inodes[1].targetPath) : "—"}</text>
          <text x="322" y="213" class="lx-svg-sub">${symBroken ? "ERREUR : No such file or directory !" : "Pointe sur un chemin textuel, pas l'inode"}</text>

          <!-- Colonne 3 : Blocs Disque -->
          <text x="755" y="22" text-anchor="middle" class="lx-svg-title" data-tone="green">3. BLOCS DE DONNÉES</text>
          <rect x="655" y="54" width="200" height="72" rx="8" class="lx-svg-box" data-tone="${sc.dataAlive ? "green" : "muted"}" data-dashed="${!sc.dataAlive}"></rect>
          <text x="755" y="84" text-anchor="middle" class="lx-svg-code" data-tone="${sc.dataAlive ? "green" : "muted"}">${sc.dataAlive ? "Blocs #8192..#8193" : "Blocs marqués libres"}</text>
          <text x="755" y="106" text-anchor="middle" class="lx-svg-sub">${sc.dataAlive ? '"Contenu intact sur disque"' : "Contenu désalloué"}</text>

          <!-- Flèches -->
          ${hasOrig ? `<path d="M 206 59 L 303 68" class="lx-svg-edge" data-tone="blue" data-flow="active" marker-end="url(#ino-arr-blue)"></path>` : ""}
          ${hasHard ? `<path d="M 206 121 L 303 98" class="lx-svg-edge" data-tone="green" data-flow="active" marker-end="url(#ino-arr-green)"></path>` : ""}
          ${hasSym ? `<path d="M 206 185 L 303 185" class="lx-svg-edge" data-tone="${symBroken ? "red" : "violet"}" marker-end="url(#ino-arr-${symBroken ? "red" : "violet"})"></path>` : ""}
          ${hasSym ? `<path d="M 305 170 C 245 155, 245 75, 208 62" class="lx-svg-edge" data-tone="${symBroken ? "red" : "violet"}" data-flow="${!symBroken ? "active" : ""}" marker-end="url(#ino-arr-${symBroken ? "red" : "violet"})"></path>` : ""}
          ${sc.dataAlive ? `<path d="M 585 90 L 653 90" class="lx-svg-edge" data-tone="green" data-flow="active" marker-end="url(#ino-arr-green)"></path>` : ""}
        </svg>
      </div>

      <div class="lx-console">
        <div class="lx-console-line" data-stream="prompt">$ ${esc(sc.cmd)}</div>
        <div class="lx-console-line" data-stream="${symBroken && !sc.dataAlive ? "danger" : symBroken ? "warn" : "ok"}">› ${esc(sc.note)}</div>
      </div>
    `;

    root.querySelectorAll("[data-step]").forEach((b) => {
      b.addEventListener("click", () => {
        state.step = b.dataset.step;
        render();
      });
    });
  }

  render();
  return { destroy() { target.innerHTML = ""; } };
}
