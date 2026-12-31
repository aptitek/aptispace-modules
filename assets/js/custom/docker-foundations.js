// ==========================================================================
// docker-foundations.js — Simulateurs interactifs Docker & Isolation Linux
// Modules 1 à 5 :
//   1. createContainerIsolationSimulator  (VM vs Namespaces/cgroups & OCI run)
//   2. createCluedockerForensicsSimulator (Enquête Forensique 6 Suspects)
//   3. createDockerfileBuildSimulator     (Couches, Cache, .dockerignore, Multi-Stage)
//   4. createOverlayPersistenceSimulator  (OverlayFS CoW, Volumes, Bind, tmpfs)
//   5. createDockerNetworkPacketSimulator (Drivers Réseau, NAT iptables, DNS 127.0.0.11)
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

function applyDynamicBars(root) {
  root.querySelectorAll("[data-lx-fill]").forEach((el) => {
    el.style.setProperty("--lx-fill", `${el.dataset.lxFill}%`);
  });
  root.querySelectorAll("[data-dk-fill]").forEach((el) => {
    el.style.setProperty("--dk-fill", `${el.dataset.dkFill}%`);
  });
}

// ==========================================================================
// 1. ARCHITECTURE VM vs CONTENEURS (NAMESPACES / CGROUPS) & PIPELINE OCI
// ==========================================================================

export function createContainerIsolationSimulator(container) {
  const target = resolveTarget(container);
  if (!target) return null;
  target.innerHTML = "";

  const state = {
    arch: "container",
    cached: false,
    ociStep: 0
  };

  const ARCH_DATA = {
    vm: {
      title: "Virtualisation Matérielle (3 Machines Virtuelles)",
      ramMb: 4608,
      ramPct: 92,
      diskMb: 42000,
      bootSec: "38.0 s",
      kernels: "1 Noyau Hôte + 3 Noyaux Invités complets",
      securityTone: "warn",
      badge: "Émulation Hyperviseur Lourde"
    },
    container: {
      title: "Conteneurisation OCI Standard (3 Conteneurs)",
      ramMb: 185,
      ramPct: 12,
      diskMb: 210,
      bootSec: "0.45 s",
      kernels: "1 Noyau Linux Partagé (6 Namespaces + cgroups v2)",
      securityTone: "ok",
      badge: "Isolation Noyau Ultra-Légère"
    },
    rootless: {
      title: "Conteneurisation Rootless (User Namespace Actif)",
      ramMb: 192,
      ramPct: 13,
      diskMb: 210,
      bootSec: "0.52 s",
      kernels: "Noyau Partagé + Remapping UID 0 (conteneur) → UID 165536 (hôte)",
      securityTone: "info",
      badge: "Défense en Profondeur (Rootless)"
    }
  };

  const OCI_STEPS = [
    {
      label: "1. CLI → API REST",
      actor: "cli",
      log: "$ docker run -d -p 8080:80 --name web nginx:1.27-alpine\n[CLI] POST /v1.47/containers/create via /var/run/docker.sock"
    },
    {
      label: "2. Inspection Cache",
      actor: "daemon",
      log: () =>
        state.cached
          ? "[dockerd] Image sha256:9f2a1b... présente dans l'OverlayFS local (CACHE HIT)."
          : "[dockerd] Unable to find image 'nginx:1.27-alpine' locally (CACHE MISS)."
    },
    {
      label: "3. Registry OCI",
      actor: "registry",
      log: () =>
        state.cached
          ? "[Registry] Étape court-circuitée : aucun trafic réseau vers Docker Hub !"
          : "[Registry] Pulling manifest + 4 blobs tar.gz depuis registry-1.docker.io (18.4 Mo)..."
    },
    {
      label: "4. containerd → runc",
      actor: "runtime",
      log: () =>
        `[runc] clone(CLONE_NEWPID|CLONE_NEWNET|CLONE_NEWNS|CLONE_NEWUTS${state.arch === "rootless" ? "|CLONE_NEWUSER" : ""}) + écriture limites dans /sys/fs/cgroup/`
    },
    {
      label: "5. PID 1 Vivant",
      actor: "container",
      log: () =>
        `[PID 1] nginx: master process actif (${state.arch === "rootless" ? "UID hôte 165536 non-privilégié" : "isolé dans son arbre PID"}) → HTTP :8080 prêt !`
    }
  ];

  const root = document.createElement("div");
  root.className = "lx-sim dk-sim";
  root.dataset.sim = "container-isolation";
  target.appendChild(root);

  function render() {
    const info = ARCH_DATA[state.arch];
    const stepObj = OCI_STEPS[state.ociStep];
    const stepLog = typeof stepObj.log === "function" ? stepObj.log() : stepObj.log;
    const isVm = state.arch === "vm";

    root.innerHTML = `
      <div class="lx-toolbar">
        <span class="lx-toolbar-label">Modèle d'isolation :</span>
        <button type="button" class="lx-btn ${isVm ? "is-active" : ""}" data-arch="vm" data-variant="warning">
          <i class="bi bi-pc-display"></i> Machines Virtuelles (Hyperviseur)
        </button>
        <button type="button" class="lx-btn ${state.arch === "container" ? "is-active" : ""}" data-arch="container" data-variant="success">
          <i class="bi bi-box-seam"></i> Conteneurs OCI (Noyau Partagé)
        </button>
        <button type="button" class="lx-btn ${state.arch === "rootless" ? "is-active" : ""}" data-arch="rootless" data-variant="cyan">
          <i class="bi bi-shield-check"></i> Mode Rootless (User Namespace)
        </button>
      </div>

      <div class="lx-diagram-panel">
        <div class="lx-diagram-caption">
          <span>${esc(info.title)}</span>
          <span class="lx-pill" data-tone="${info.securityTone}">${esc(info.badge)}</span>
        </div>
        <svg class="lx-svg" viewBox="0 0 860 220" role="img" aria-label="Comparaison des couches matérielles et noyau entre VM et Conteneurs OCI">
          ${svgDefs("iso")}
          <rect x="20" y="172" width="820" height="34" rx="7" class="lx-svg-box" data-tone="dark"></rect>
          <text x="430" y="193" text-anchor="middle" class="lx-svg-title" data-tone="light">Matériel Serveur Physique (CPU x86_64/ARM64 · MMU · RAM · NVMe · NIC)</text>

          <rect x="20" y="130" width="820" height="34" rx="7" class="lx-svg-box" data-tone="blue"></rect>
          <text x="430" y="151" text-anchor="middle" class="lx-svg-code" data-tone="blue">Noyau Linux Hôte — Ring 0 (${isVm ? "KVM / Pilotes Matériels" : "VFS OverlayFS · Namespaces · cgroups v2 · seccomp-BPF"})</text>

          ${
            isVm
              ? `
            <rect x="20" y="88" width="820" height="32" rx="6" class="lx-svg-box" data-tone="orange"></rect>
            <text x="430" y="108" text-anchor="middle" class="lx-svg-code" data-tone="orange">Hyperviseur (QEMU/KVM · VirtualBox · VMware) — Émulation CPU/RAM/BIOS par VM</text>

            <rect x="20" y="14" width="260" height="66" rx="7" class="lx-svg-zone" data-tone="orange"></rect>
            <rect x="34" y="46" width="232" height="26" rx="5" class="lx-svg-box" data-tone="red"></rect>
            <text x="150" y="63" text-anchor="middle" class="lx-svg-code">Guest OS Kernel A (1.5 Go)</text>
            <text x="150" y="34" text-anchor="middle" class="lx-svg-title">VM 1 : API Node.js</text>

            <rect x="300" y="14" width="260" height="66" rx="7" class="lx-svg-zone" data-tone="orange"></rect>
            <rect x="314" y="46" width="232" height="26" rx="5" class="lx-svg-box" data-tone="red"></rect>
            <text x="430" y="63" text-anchor="middle" class="lx-svg-code">Guest OS Kernel B (2.0 Go)</text>
            <text x="430" y="34" text-anchor="middle" class="lx-svg-title">VM 2 : PostgreSQL</text>

            <rect x="580" y="14" width="260" height="66" rx="7" class="lx-svg-zone" data-tone="orange"></rect>
            <rect x="594" y="46" width="232" height="26" rx="5" class="lx-svg-box" data-tone="red"></rect>
            <text x="710" y="63" text-anchor="middle" class="lx-svg-code">Guest OS Kernel C (1.1 Go)</text>
            <text x="710" y="34" text-anchor="middle" class="lx-svg-title">VM 3 : Nginx Reverse Proxy</text>
          `
              : `
            <rect x="20" y="88" width="820" height="32" rx="6" class="lx-svg-box" data-tone="${state.arch === "rootless" ? "cyan" : "green"}"></rect>
            <text x="430" y="108" text-anchor="middle" class="lx-svg-code" data-tone="${state.arch === "rootless" ? "cyan" : "green"}">Chaîne OCI : dockerd → containerd → runc ${state.arch === "rootless" ? "(RootlessKit + UserNS UID 165536)" : "(Zéro OS invité, appels système directs au Noyau)"}</text>

            <rect x="20" y="16" width="260" height="62" rx="7" class="lx-svg-box" data-tone="green"></rect>
            <text x="150" y="39" text-anchor="middle" class="lx-svg-title" data-tone="green">Conteneur A : Node.js</text>
            <text x="150" y="59" text-anchor="middle" class="lx-svg-sub">PID 1 isolé · 75 Mo RAM · cgroup</text>

            <rect x="300" y="16" width="260" height="62" rx="7" class="lx-svg-box" data-tone="green"></rect>
            <text x="430" y="39" text-anchor="middle" class="lx-svg-title" data-tone="green">Conteneur B : PostgreSQL</text>
            <text x="430" y="59" text-anchor="middle" class="lx-svg-sub">PID 1 isolé · 85 Mo RAM · netns</text>

            <rect x="580" y="16" width="260" height="62" rx="7" class="lx-svg-box" data-tone="green"></rect>
            <text x="710" y="39" text-anchor="middle" class="lx-svg-title" data-tone="green">Conteneur C : Nginx Alpine</text>
            <text x="710" y="59" text-anchor="middle" class="lx-svg-sub">PID 1 isolé · 25 Mo RAM · mntns</text>
          `
          }
        </svg>
      </div>

      <div class="lx-metrics">
        <div class="lx-metric" data-state="${isVm ? "warn" : "ok"}">
          <div class="lx-metric-label">Empreinte RAM Totale</div>
          <div class="lx-metric-val" data-testid="iso-ram">${info.ramMb} Mo</div>
          <div class="lx-bar-track"><div class="lx-bar-fill" data-tone="${isVm ? "warn" : "ok"}" data-lx-fill="${info.ramPct}"></div></div>
        </div>
        <div class="lx-metric" data-state="${isVm ? "warn" : "ok"}">
          <div class="lx-metric-label">Stockage Images / Disques</div>
          <div class="lx-metric-val" data-testid="iso-disk">${info.diskMb} Mo</div>
          <div class="lx-metric-sub">${isVm ? "3 images OS complètes" : "Couches OCI dédupliquées"}</div>
        </div>
        <div class="lx-metric" data-state="${isVm ? "danger" : "info"}">
          <div class="lx-metric-label">Démarrage à Froid</div>
          <div class="lx-metric-val" data-testid="iso-boot">${info.bootSec}</div>
          <div class="lx-metric-sub">${esc(info.kernels)}</div>
        </div>
      </div>

      <div class="lx-toolbar">
        <span class="lx-toolbar-label">Séquence <code>docker run</code> :</span>
        ${OCI_STEPS.map(
          (s, idx) => `
          <button type="button" class="lx-btn ${state.ociStep === idx ? "is-active" : ""}" data-oci-step="${idx}" data-variant="${idx === 2 && state.cached ? "cyan" : "primary"}">
            ${esc(s.label)}
          </button>`
        ).join("")}
        <label class="lx-check-pill ${state.cached ? "is-checked" : ""}">
          <input type="checkbox" data-toggle-cache ${state.cached ? "checked" : ""}>
          Image déjà en cache
        </label>
      </div>

      <div class="lx-console" data-testid="iso-console">
        <div class="lx-console-line" data-stream="info">Étape active : ${esc(stepObj.label)}</div>
        ${stepLog
          .split("\n")
          .map(
            (line, i) =>
              `<div class="lx-console-line" data-stream="${i === 0 && line.startsWith("$") ? "prompt" : state.ociStep === 2 && !state.cached ? "warn" : "ok"}">${esc(line)}</div>`
          )
          .join("")}
      </div>
    `;

    applyDynamicBars(root);
  }

  root.addEventListener("click", (e) => {
    const archBtn = e.target.closest("[data-arch]");
    if (archBtn) {
      state.arch = archBtn.dataset.arch;
      render();
      return;
    }
    const stepBtn = e.target.closest("[data-oci-step]");
    if (stepBtn) {
      state.ociStep = Number(stepBtn.dataset.ociStep);
      render();
    }
  });

  root.addEventListener("change", (e) => {
    if (e.target.matches("[data-toggle-cache]")) {
      state.cached = e.target.checked;
      render();
    }
  });

  render();
  return { root };
}

// ==========================================================================
// 2. BUREAU D'ENQUÊTE FORENSIQUE « LE CLUEDOCKER » (6 SUSPECTS LEGACY)
// ==========================================================================

export function createCluedockerForensicsSimulator(container) {
  const target = resolveTarget(container);
  if (!target) return null;
  target.innerHTML = "";

  const SUSPECTS = [
    {
      id: "agent-dormant",
      name: "agent-dormant",
      statusPill: "Exited (42)",
      tone: "warn",
      symptom: "S'arrête dès la première seconde avec un code de sortie inhabituel.",
      correctCause: "missing-env",
      ps: "CONTAINER ID   IMAGE           COMMAND             STATUS                     NAMES\n91c4b2f0e812   agent-dormant   \"/entrypoint.sh\"    Exited (42) 4 seconds ago  agent-dormant",
      logs: "Initialisation du système...\nERREUR FATALE : Mode de lancement non spécifié (variable MODE_PRODUCTION absente).",
      inspect: '{\n  "State": { "Status": "exited", "ExitCode": 42, "OOMKilled": false },\n  "Config": { "User": "1000:1000", "Env": ["PATH=/usr/local/bin:/usr/bin:/bin"] }\n}',
      exec: "Error response from daemon: container 91c4b2f0e812 is not running (utilisez logs et inspect sur un conteneur mort).",
      explanation: "Le script entrypoint.sh vérifie [ -z \"$MODE_PRODUCTION\" ] et quitte avec exit 42. Remède : passer -e MODE_PRODUCTION=true au docker run."
    },
    {
      id: "faux-depart",
      name: "faux-depart",
      statusPill: "Exited (0)",
      tone: "cyan",
      symptom: "Aucune erreur apparente (code 0), mais le conteneur meurt aussitôt lancé.",
      correctCause: "bg-pid1",
      ps: "CONTAINER ID   IMAGE         COMMAND            STATUS                    NAMES\n3e88a109c441   faux-depart   \"/entrypoint.sh\"   Exited (0) 1 second ago   faux-depart",
      logs: "Démarrage du service critique...\nLe service tourne en arrière-plan (PID 7).\nInitialisation terminée.",
      inspect: '{\n  "State": { "Status": "exited", "ExitCode": 0, "OOMKilled": false },\n  "Config": { "Cmd": ["/bin/sh", "-c", "service nginx start && echo Fin"] }\n}',
      exec: "Error response from daemon: container 3e88a109c441 is not running (le PID 1 a terminé son exécution).",
      explanation: "Un conteneur ne vit que tant que son processus PID 1 est actif ! Lancer le démon en arrière-plan (&) laisse le script se terminer (exit 0). Remède : exécuter au premier plan avec exec (ex: nginx -g 'daemon off;')."
    },
    {
      id: "glouton",
      name: "glouton",
      statusPill: "Exited (137)",
      tone: "danger",
      symptom: "Tué brutalement après 3 secondes de calcul intensif sous limite mémoire.",
      correctCause: "oom-killed",
      ps: "CONTAINER ID   IMAGE     COMMAND            STATUS                      NAMES\n77f20d1a8b03   glouton   \"/entrypoint.sh\"   Exited (137) 6 seconds ago  glouton",
      logs: "Allocation des ressources en mémoire...\nKilled",
      inspect: '{\n  "State": { "Status": "exited", "ExitCode": 137, "OOMKilled": true },\n  "HostConfig": { "Memory": 104857600 }\n}',
      exec: "MEM USAGE / LIMIT avant crash : 100.0MiB / 100.0MiB (100.0%) → Signal noyau SIGKILL (128 + 9 = 137).",
      explanation: "Code 137 = 128 + 9 (SIGKILL) combiné à State.OOMKilled = true : la fuite mémoire a atteint le plafond cgroup (-m 100m) et l'OOM Killer du noyau Linux a sacrifié le processus."
    },
    {
      id: "perfectionniste",
      name: "perfectionniste",
      statusPill: "Exited (1)",
      tone: "warn",
      symptom: "S'interrompt silencieusement au milieu du script de pré-vérification.",
      correctCause: "set-e-grep",
      ps: "CONTAINER ID   IMAGE             COMMAND            STATUS                    NAMES\n54d9e7710a2c   perfectionniste   \"/entrypoint.sh\"   Exited (1) 9 seconds ago  perfectionniste",
      logs: "Vérification des dépendances...\ntmp_ok\nVérification de la configuration...",
      inspect: '{\n  "State": { "Status": "exited", "ExitCode": 1, "OOMKilled": false },\n  "Config": { "Entrypoint": ["/bin/bash", "-e", "/entrypoint.sh"] }\n}',
      exec: "Inspection de l'image (docker run --rm --entrypoint cat perfectionniste /entrypoint.sh) :\nset -e\ngrep \"erreur\" /etc/hosts  # renvoie 1 quand aucune erreur n'est trouvée !",
      explanation: "Avec set -e, toute commande retournant un code non nul stoppe immédiatement le script PID 1. Or grep renvoie 1 lorsqu'il ne trouve aucune occurrence ! Remède : gérer le code retour (if grep -q ...)."
    },
    {
      id: "sans-papier",
      name: "sans-papier",
      statusPill: "Exited (1)",
      tone: "danger",
      symptom: "Image durcie non-root qui échoue dès l'ouverture de son fichier de verrou.",
      correctCause: "perm-nonroot",
      ps: "CONTAINER ID   IMAGE         COMMAND            STATUS                    NAMES\nc801a4e32f19   sans-papier   \"/entrypoint.sh\"   Exited (1) 5 seconds ago  sans-papier",
      logs: "Démarrage du serveur web...\nConfiguration des logs...\ntouch: cannot touch '/var/log/app.lock': Permission denied",
      inspect: '{\n  "State": { "Status": "exited", "ExitCode": 1, "OOMKilled": false },\n  "Config": { "User": "1000:1000" }\n}',
      exec: "Permissions dans l'image : drwxr-xr-x 2 root root /var/log (l'UID 1000 n'a pas le droit d'écriture).",
      explanation: "Exécuter en non-root (USER 1000:1000) est une excellente pratique, mais /var/log appartient à root. Remède : créer un sous-dossier dédié (RUN mkdir -p /var/log/app && chown 1000:1000 /var/log/app) dans le Dockerfile."
    },
    {
      id: "traitre",
      name: "traitre",
      statusPill: "Up 48s → 137",
      tone: "orange",
      symptom: "Démarre parfaitement, répond pendant 59 secondes, puis meurt à chaque minute pile.",
      correctCause: "hidden-cron",
      ps: "CONTAINER ID   IMAGE     COMMAND            STATUS          NAMES\nf219b8c04d55   traitre   \"/entrypoint.sh\"   Up 48 seconds   traitre",
      logs: "Démarrage du service planifié...\nStarting periodic command scheduler: cron.\nApplication en ligne. En attente de requêtes...",
      inspect: '{\n  "State": { "Status": "running", "Pid": 18420, "RestartCount": 4 }\n}',
      exec: "$ docker exec traitre sh -c 'ps aux && cat /etc/cron.d/cleanup'\nPID 1 /bin/bash /entrypoint.sh | PID 14 /usr/sbin/cron\n* * * * * root kill -9 1",
      explanation: "Un démon cron caché dans le conteneur exécute kill -9 1 toutes les minutes ! En conteneurisation, on évite d'embarquer un démon cron caché : un conteneur = une responsabilité claire."
    }
  ];

  const VERDICTS = [
    { id: "missing-env", label: "Variable d'environnement obligatoire manquante (Exit 42)" },
    { id: "bg-pid1", label: "Processus lancé en arrière-plan (&) : fin immédiate du PID 1 (Exit 0)" },
    { id: "oom-killed", label: "Dépassement mémoire cgroup sanctionné par l'OOM Killer (Exit 137)" },
    { id: "set-e-grep", label: "Option stricte set -e interrompue par un grep sans résultat (Exit 1)" },
    { id: "perm-nonroot", label: "Utilisateur non-root (UID 1000) écrivant dans un dossier root (/var/log)" },
    { id: "hidden-cron", label: "Tâche planifiée cron interne envoyant SIGKILL au PID 1 chaque minute" }
  ];

  const state = {
    selectedId: "agent-dormant",
    tool: "ps",
    solved: new Set(),
    lastAttempt: null
  };

  const root = document.createElement("div");
  root.className = "lx-sim dk-sim";
  root.dataset.sim = "cluedocker-forensics";
  target.appendChild(root);

  function render() {
    const suspect = SUSPECTS.find((s) => s.id === state.selectedId) || SUSPECTS[0];
    const toolCmdMap = {
      ps: `docker ps -a --filter "name=${suspect.name}"`,
      logs: `docker logs ${suspect.name}`,
      inspect: `docker inspect ${suspect.name}`,
      exec: `docker exec -it ${suspect.name} sh`
    };
    const isSolved = state.solved.has(suspect.id);

    root.innerHTML = `
      <div class="lx-diagram-caption">
        <span>Dossiers criminels « Le Cluedocker » — Sélectionnez un conteneur suspect</span>
        <span class="lx-pill" data-tone="${state.solved.size === SUSPECTS.length ? "ok" : "cyan"}" data-testid="cluedocker-score">
          Enquêtes résolues : ${state.solved.size} / ${SUSPECTS.length}
        </span>
      </div>

      <div class="dk-suspect-grid">
        ${SUSPECTS.map(
          (s) => `
          <button type="button" class="dk-suspect-card ${s.id === suspect.id ? "is-selected" : ""}" data-suspect="${s.id}" data-solved="${state.solved.has(s.id)}">
            <div class="dk-suspect-top">
              <span class="dk-suspect-name">${state.solved.has(s.id) ? "✓ " : ""}${esc(s.name)}</span>
              <span class="lx-pill" data-tone="${state.solved.has(s.id) ? "ok" : s.tone}">${esc(s.statusPill)}</span>
            </div>
            <div class="dk-suspect-symptom">${esc(s.symptom)}</div>
          </button>`
        ).join("")}
      </div>

      <div class="lx-toolbar">
        <span class="lx-toolbar-label">Outils d'investigation sur <code>${esc(suspect.name)}</code> :</span>
        <button type="button" class="lx-btn ${state.tool === "ps" ? "is-active" : ""}" data-tool="ps">
          <i class="bi bi-list-ul"></i> docker ps -a
        </button>
        <button type="button" class="lx-btn ${state.tool === "logs" ? "is-active" : ""}" data-tool="logs" data-variant="cyan">
          <i class="bi bi-journal-text"></i> docker logs
        </button>
        <button type="button" class="lx-btn ${state.tool === "inspect" ? "is-active" : ""}" data-tool="inspect" data-variant="warning">
          <i class="bi bi-braces"></i> docker inspect
        </button>
        <button type="button" class="lx-btn ${state.tool === "exec" ? "is-active" : ""}" data-tool="exec" data-variant="violet">
          <i class="bi bi-terminal"></i> docker exec / stats
        </button>
      </div>

      <div class="lx-console" data-testid="cluedocker-console">
        <div class="lx-console-line" data-stream="prompt">$ ${esc(toolCmdMap[state.tool])}</div>
        ${suspect[state.tool]
          .split("\n")
          .map(
            (line) =>
              `<div class="lx-console-line" data-stream="${line.includes("ERREUR") || line.includes("Killed") || line.includes("Permission denied") || line.includes("OOMKilled\": true") || line.includes("kill -9") ? "danger" : "info"}">${esc(line)}</div>`
          )
          .join("")}
      </div>

      <div class="lx-card" data-state="${isSolved ? "ok" : state.lastAttempt === "wrong" ? "danger" : "info"}">
        <div class="lx-card-head">
          <span class="lx-card-title"><i class="bi bi-search"></i> Formuler votre acte d'accusation (Cause Racine de <code>${esc(suspect.name)}</code>)</span>
          <span class="lx-pill" data-tone="${isSolved ? "ok" : state.lastAttempt === "wrong" ? "danger" : "muted"}">
            ${isSolved ? "Dossier Classé" : state.lastAttempt === "wrong" ? "Fausse Piste — Inspectez encore !" : "En attente de verdict"}
          </span>
        </div>
        <div class="dk-verdict-grid">
          ${VERDICTS.map((v) => {
            let res = "";
            if (isSolved && v.id === suspect.correctCause) res = "correct";
            else if (state.lastAttempt === v.id && v.id !== suspect.correctCause) res = "wrong";
            return `<button type="button" class="dk-verdict-btn" data-verdict="${v.id}" data-result="${res}">
              <i class="bi ${res === "correct" ? "bi-check-circle-fill" : res === "wrong" ? "bi-x-circle-fill" : "bi-bullseye"}"></i>
              <span>${esc(v.label)}</span>
            </button>`;
          }).join("")}
        </div>
        ${
          isSolved
            ? `<div class="lx-card-body" data-testid="cluedocker-explanation"><strong>Diagnostic validé :</strong> ${esc(suspect.explanation)}</div>`
            : ""
        }
      </div>
    `;
  }

  root.addEventListener("click", (e) => {
    const suspectBtn = e.target.closest("[data-suspect]");
    if (suspectBtn) {
      state.selectedId = suspectBtn.dataset.suspect;
      state.lastAttempt = null;
      render();
      return;
    }
    const toolBtn = e.target.closest("[data-tool]");
    if (toolBtn) {
      state.tool = toolBtn.dataset.tool;
      render();
      return;
    }
    const verdictBtn = e.target.closest("[data-verdict]");
    if (verdictBtn) {
      const chosen = verdictBtn.dataset.verdict;
      const suspect = SUSPECTS.find((s) => s.id === state.selectedId);
      if (suspect && chosen === suspect.correctCause) {
        state.solved.add(suspect.id);
        state.lastAttempt = "correct";
      } else {
        state.lastAttempt = chosen;
      }
      render();
    }
  });

  render();
  return { root };
}

// ==========================================================================
// 3. OPTIMISEUR DOCKERFILE : CACHE DE COUCHES, .DOCKERIGNORE & MULTI-STAGE
// ==========================================================================

export function createDockerfileBuildSimulator(container) {
  const target = resolveTarget(container);
  if (!target) return null;
  target.innerHTML = "";

  const state = {
    strategy: "alpine-single",
    order: "naive",
    dockerignore: false,
    nonroot: false,
    execForm: true,
    event: "edit-code"
  };

  const root = document.createElement("div");
  root.className = "lx-sim dk-sim";
  root.dataset.sim = "dockerfile-build";
  target.appendChild(root);

  function computeBuild() {
    const contextMb = state.dockerignore ? 0.12 : 318.4;
    const secretLeaked = !state.dockerignore;
    const layers = [];

    if (state.strategy === "ubuntu-single") {
      layers.push({ cmd: "FROM ubuntu:24.04", sizeMb: 78.1, stage: "final", kind: "base" });
      layers.push({ cmd: "RUN apt-get update && apt-get install -y python3 python3-pip build-essential", sizeMb: 412.5, stage: "final", kind: "sys" });
    } else if (state.strategy === "alpine-single") {
      layers.push({ cmd: "FROM python:3.12-alpine", sizeMb: 51.4, stage: "final", kind: "base" });
    } else {
      layers.push({ cmd: "FROM golang:1.23-alpine AS builder", sizeMb: 258.0, stage: "builder", kind: "base" });
    }

    layers.push({ cmd: "WORKDIR /app", sizeMb: 0.0, stage: state.strategy === "multistage" ? "builder" : "final", kind: "meta" });

    const depsCmd = state.strategy === "multistage" ? "RUN go mod download" : "RUN pip install --no-cache-dir -r requirements.txt";
    const depsFile = state.strategy === "multistage" ? "COPY go.mod go.sum ./" : "COPY requirements.txt ./";
    const copySrc = state.dockerignore ? "COPY src/ ./src/" : "COPY . .  # inclut .git, node_modules, .env !";

    if (state.order === "naive") {
      layers.push({
        cmd: copySrc,
        sizeMb: state.dockerignore ? 1.4 : 185.0,
        stage: state.strategy === "multistage" ? "builder" : "final",
        kind: "src"
      });
      layers.push({
        cmd: depsCmd,
        sizeMb: state.strategy === "multistage" ? 142.0 : 46.2,
        stage: state.strategy === "multistage" ? "builder" : "final",
        kind: "deps"
      });
    } else {
      layers.push({
        cmd: depsFile,
        sizeMb: 0.02,
        stage: state.strategy === "multistage" ? "builder" : "final",
        kind: "deps-manifest"
      });
      layers.push({
        cmd: depsCmd,
        sizeMb: state.strategy === "multistage" ? 142.0 : 46.2,
        stage: state.strategy === "multistage" ? "builder" : "final",
        kind: "deps"
      });
      layers.push({
        cmd: copySrc,
        sizeMb: state.dockerignore ? 1.4 : 185.0,
        stage: state.strategy === "multistage" ? "builder" : "final",
        kind: "src"
      });
    }

    if (state.strategy === "multistage") {
      layers.push({ cmd: "RUN CGO_ENABLED=0 go build -ldflags='-s -w' -o /out/api ./src", sizeMb: 11.8, stage: "builder", kind: "compile" });
      layers.push({ cmd: "FROM gcr.io/distroless/static-debian12:nonroot", sizeMb: 2.4, stage: "final", kind: "final-base" });
      layers.push({ cmd: "COPY --from=builder /out/api /api", sizeMb: 11.8, stage: "final", kind: "artifact" });
    }

    if (state.nonroot) {
      layers.push({ cmd: "USER 10001:10001", sizeMb: 0.0, stage: "final", kind: "user" });
    }

    layers.push({
      cmd: state.execForm
        ? state.strategy === "multistage"
          ? 'ENTRYPOINT ["/api"]'
          : 'CMD ["python3", "src/app.py"]'
        : "CMD python3 src/app.py  # Forme shell /bin/sh -c (piège signaux PID 1)",
      sizeMb: 0.0,
      stage: "final",
      kind: "cmd"
    });

    // Calcul propagation d'invalidation du cache
    let invalidated = state.event === "cold";
    let buildSec = state.dockerignore ? 0.15 : 4.8;

    layers.forEach((l) => {
      if (!invalidated) {
        if (state.event === "edit-code" && l.kind === "src") {
          l.cache = "miss";
          invalidated = true;
        } else if (state.event === "edit-deps" && (l.kind === "deps-manifest" || l.kind === "src")) {
          l.cache = "miss";
          invalidated = true;
        } else {
          l.cache = "hit";
        }
      } else {
        l.cache = state.event === "cold" ? "miss" : "cascade";
      }

      if (l.cache !== "hit") {
        if (l.kind === "sys") buildSec += 38.0;
        else if (l.kind === "deps") buildSec += 41.5;
        else if (l.kind === "compile") buildSec += 3.2;
        else if (l.kind === "src") buildSec += state.dockerignore ? 0.25 : 5.4;
        else buildSec += 0.1;
      }
    });

    const finalImageMb = layers
      .filter((l) => l.stage === "final")
      .reduce((acc, l) => acc + l.sizeMb, 0);

    let secScore = 40;
    if (state.dockerignore) secScore += 20;
    if (state.nonroot || state.strategy === "multistage") secScore += 20;
    if (state.execForm) secScore += 10;
    if (state.strategy !== "ubuntu-single") secScore += 10;

    return { layers, contextMb, secretLeaked, finalImageMb, buildSec, secScore };
  }

  function render() {
    const res = computeBuild();

    root.innerHTML = `
      <div class="lx-toolbar">
        <span class="lx-toolbar-label">Image &amp; Architecture :</span>
        <button type="button" class="lx-btn ${state.strategy === "ubuntu-single" ? "is-active" : ""}" data-strat="ubuntu-single" data-variant="danger">
          Ubuntu Complet (Single-Stage)
        </button>
        <button type="button" class="lx-btn ${state.strategy === "alpine-single" ? "is-active" : ""}" data-strat="alpine-single" data-variant="warning">
          Alpine Légère (Single-Stage)
        </button>
        <button type="button" class="lx-btn ${state.strategy === "multistage" ? "is-active" : ""}" data-strat="multistage" data-variant="success">
          Multi-Stage Build (Builder → Distroless)
        </button>
      </div>

      <div class="lx-controls">
        <div class="lx-control-group">
          <div class="lx-control-head">
            <span>Ordre des instructions Dockerfile</span>
            <span class="lx-control-val">${state.order === "optimized" ? "Optimisé (Deps avant Code)" : "Naïf (COPY . . en premier)"}</span>
          </div>
          <div class="lx-check-row">
            <button type="button" class="lx-btn ${state.order === "naive" ? "is-active" : ""}" data-order="naive" data-variant="warning">
              Ordre Naïf
            </button>
            <button type="button" class="lx-btn ${state.order === "optimized" ? "is-active" : ""}" data-order="optimized" data-variant="success">
              Ordre Optimisé Cache
            </button>
          </div>
        </div>

        <div class="lx-control-group">
          <div class="lx-control-head">
            <span>Événement déclenchant <code>docker build</code></span>
          </div>
          <div class="lx-check-row">
            <button type="button" class="lx-btn ${state.event === "edit-code" ? "is-active" : ""}" data-event="edit-code" data-variant="cyan">
              Modif Code (app)
            </button>
            <button type="button" class="lx-btn ${state.event === "edit-deps" ? "is-active" : ""}" data-event="edit-deps">
              Modif Dépendances
            </button>
            <button type="button" class="lx-btn ${state.event === "cold" ? "is-active" : ""}" data-event="cold">
              Build à Froid (--no-cache)
            </button>
          </div>
        </div>

        <div class="lx-control-group">
          <div class="lx-control-head"><span>Durcissement &amp; Bonnes Pratiques OCI</span></div>
          <div class="lx-check-row">
            <label class="lx-check-pill ${state.dockerignore ? "is-checked" : ""}">
              <input type="checkbox" data-chk="dockerignore" ${state.dockerignore ? "checked" : ""}>
              .dockerignore (.git / .env)
            </label>
            <label class="lx-check-pill ${state.nonroot ? "is-checked" : ""}">
              <input type="checkbox" data-chk="nonroot" ${state.nonroot ? "checked" : ""}>
              USER 10001 non-root
            </label>
            <label class="lx-check-pill ${state.execForm ? "is-checked" : ""}">
              <input type="checkbox" data-chk="execForm" ${state.execForm ? "checked" : ""}>
              Forme JSON Exec
            </label>
          </div>
        </div>
      </div>

      <div class="lx-metrics">
        <div class="lx-metric" data-state="${res.finalImageMb < 30 ? "ok" : res.finalImageMb < 150 ? "info" : "danger"}">
          <div class="lx-metric-label">Taille Image Finale</div>
          <div class="lx-metric-val" data-testid="df-image-size">${res.finalImageMb.toFixed(1)} Mo</div>
          <div class="lx-metric-sub">${state.strategy === "multistage" ? "Compilateur écarté au stage 1 !" : "Toutes les couches conservées"}</div>
        </div>
        <div class="lx-metric" data-state="${res.buildSec < 5 ? "ok" : "warn"}">
          <div class="lx-metric-label">Durée du Build</div>
          <div class="lx-metric-val" data-testid="df-build-time">${res.buildSec.toFixed(1)} s</div>
          <div class="lx-metric-sub">${res.buildSec < 5 ? "Cache des dépendances préservé ⚡" : "Invalidation en cascade des libs"}</div>
        </div>
        <div class="lx-metric" data-state="${res.secretLeaked ? "danger" : "ok"}">
          <div class="lx-metric-label">Contexte envoyé au Daemon</div>
          <div class="lx-metric-val" data-testid="df-context-size">${res.contextMb.toFixed(2)} Mo</div>
          <div class="lx-metric-sub">${res.secretLeaked ? "ALERTE : .env et .git copiés !" : "Contexte propre et filtré"}</div>
        </div>
        <div class="lx-metric" data-state="${res.secScore >= 85 ? "ok" : res.secScore >= 65 ? "warn" : "danger"}">
          <div class="lx-metric-label">Score Audit Hadolint</div>
          <div class="lx-metric-val" data-testid="df-sec-score">${res.secScore} / 100</div>
          <div class="lx-metric-sub">${state.execForm ? "Signaux SIGTERM transmis au PID 1" : "Shell /bin/sh masque SIGTERM !"}</div>
        </div>
      </div>

      <div class="dk-layer-board" data-testid="df-layers">
        ${res.layers
          .map((l, idx) => {
            const isDiscarded = state.strategy === "multistage" && l.stage === "builder";
            const badgeTone = l.cache === "hit" ? "ok" : l.cache === "miss" ? "danger" : "orange";
            const badgeLabel = l.cache === "hit" ? "CACHED (0.0s)" : l.cache === "miss" ? "CACHE MISS" : "REBUILD CASCADE";
            return `
              <div class="dk-layer-row" data-cache="${isDiscarded && l.cache === "hit" ? "discarded" : l.cache}">
                <span class="dk-layer-cmd">${idx + 1}. ${esc(l.cmd)}</span>
                <span class="dk-layer-meta">
                  ${isDiscarded ? '<span class="lx-pill" data-tone="muted">Stage builder (exclu de l\'image finale)</span>' : ""}
                  <span>${l.sizeMb > 0 ? `+${l.sizeMb.toFixed(1)} Mo` : "0 o (métadonnée)"}</span>
                  <span class="lx-pill" data-tone="${badgeTone}">${badgeLabel}</span>
                </span>
              </div>`;
          })
          .join("")}
      </div>
    `;
  }

  root.addEventListener("click", (e) => {
    const stratBtn = e.target.closest("[data-strat]");
    if (stratBtn) {
      state.strategy = stratBtn.dataset.strat;
      render();
      return;
    }
    const orderBtn = e.target.closest("[data-order]");
    if (orderBtn) {
      state.order = orderBtn.dataset.order;
      render();
      return;
    }
    const evBtn = e.target.closest("[data-event]");
    if (evBtn) {
      state.event = evBtn.dataset.event;
      render();
    }
  });

  root.addEventListener("change", (e) => {
    const chk = e.target.dataset.chk;
    if (chk && chk in state) {
      state[chk] = e.target.checked;
      render();
    }
  });

  render();
  return { root };
}

// ==========================================================================
// 4. OVERLAYFS COPY-ON-WRITE & PERSISTANCE DES MONTAGES (VOLUMES / BIND / TMPFS)
// ==========================================================================

export function createOverlayPersistenceSimulator(container) {
  const target = resolveTarget(container);
  if (!target) return null;
  target.innerHTML = "";

  const state = {
    dbMount: "ephemeral",
    hasWritten: true,
    lifecycle: "running",
    generation: 1
  };

  const root = document.createElement("div");
  root.className = "lx-sim dk-sim";
  root.dataset.sim = "overlay-persistence";
  target.appendChild(root);

  function render() {
    const upperSurvives = state.hasWritten && state.lifecycle !== "recreated";
    const tmpfsSurvives = state.hasWritten && state.lifecycle === "running";
    const bindSurvives = state.hasWritten;
    const dbSurvives =
      state.hasWritten &&
      (state.dbMount === "named" || state.dbMount === "bind" || state.lifecycle !== "recreated");

    root.innerHTML = `
      <div class="lx-toolbar">
        <span class="lx-toolbar-label">Stratégie Base SQL (<code>/var/lib/postgresql/data</code>) :</span>
        <button type="button" class="lx-btn ${state.dbMount === "ephemeral" ? "is-active" : ""}" data-db-mount="ephemeral" data-variant="danger">
          Sans Volume (Couche Éphémère)
        </button>
        <button type="button" class="lx-btn ${state.dbMount === "bind" ? "is-active" : ""}" data-db-mount="bind" data-variant="warning">
          Bind Mount (./db:/var/lib/...)
        </button>
        <button type="button" class="lx-btn ${state.dbMount === "named" ? "is-active" : ""}" data-db-mount="named" data-variant="success">
          Volume Nommé (pg_data)
        </button>
      </div>

      <div class="lx-toolbar">
        <span class="lx-toolbar-label">Cycle de vie du conteneur #${state.generation} :</span>
        <button type="button" class="lx-btn ${state.lifecycle === "running" ? "is-active" : ""}" data-life="write" data-variant="cyan">
          <i class="bi bi-pencil-square"></i> Écrire Données &amp; Secrets
        </button>
        <button type="button" class="lx-btn ${state.lifecycle === "restarted" ? "is-active" : ""}" data-life="restart" data-variant="warning">
          <i class="bi bi-arrow-repeat"></i> docker stop + docker start
        </button>
        <button type="button" class="lx-btn ${state.lifecycle === "recreated" ? "is-active" : ""}" data-life="recreate" data-variant="danger">
          <i class="bi bi-trash3"></i> docker rm -f + Nouveau Conteneur !
        </button>
      </div>

      <div class="lx-diagram-panel">
        <div class="lx-diagram-caption">
          <span>Routage VFS OverlayFS (lowerdir / upperdir) &amp; Points de Montage Indépendants</span>
          <span class="lx-pill" data-tone="${dbSurvives ? "ok" : "danger"}" data-testid="ovl-db-status">
            Base PostgreSQL : ${dbSurvives ? "INTACTE (42 commandes clients)" : "DÉTRUITE (0 ligne — Perte Critique !)"}
          </span>
        </div>
        <svg class="lx-svg" viewBox="0 0 860 195" role="img" aria-label="Architecture OverlayFS lowerdir upperdir et volumes Docker">
          ${svgDefs("ovl")}
          <rect x="18" y="16" width="380" height="164" rx="8" class="lx-svg-zone" data-tone="${state.lifecycle === "recreated" ? "red" : "blue"}"></rect>
          <text x="208" y="36" text-anchor="middle" class="lx-svg-title" data-tone="blue">Conteneur #${state.generation} — Vue Unifiée (merged)</text>

          <rect x="34" y="48" width="348" height="54" rx="6" class="lx-svg-box" data-tone="${upperSurvives ? "yellow" : "red"}" data-dashed="${!upperSurvives}"></rect>
          <text x="208" y="70" text-anchor="middle" class="lx-svg-code">upperdir (Read-Write Copy-on-Write)</text>
          <text x="208" y="89" text-anchor="middle" class="lx-svg-sub">${upperSurvives ? "/etc/nginx.conf modifié + /tmp/session" : "Couche upperdir précédente purgée par docker rm !"}</text>

          <rect x="34" y="114" width="348" height="52" rx="6" class="lx-svg-box" data-tone="muted"></rect>
          <text x="208" y="135" text-anchor="middle" class="lx-svg-code">lowerdir (Couches Image Immuables Read-Only)</text>
          <text x="208" y="153" text-anchor="middle" class="lx-svg-sub">Binaires PostgreSQL 16 + Système Alpine (intacts)</text>

          <rect x="460" y="16" width="382" height="164" rx="8" class="lx-svg-zone" data-tone="green"></rect>
          <text x="651" y="36" text-anchor="middle" class="lx-svg-title" data-tone="green">Stockage Hôte Hors Cycle Conteneur</text>

          <rect x="478" y="46" width="346" height="36" rx="6" class="lx-svg-box" data-tone="${state.dbMount === "named" ? "green" : "muted"}"></rect>
          <text x="651" y="69" text-anchor="middle" class="lx-svg-code">/var/lib/docker/volumes/pg_data ${state.dbMount === "named" ? "✓ ACTIF" : "(inactif)"}</text>

          <rect x="478" y="90" width="346" height="36" rx="6" class="lx-svg-box" data-tone="cyan"></rect>
          <text x="651" y="113" text-anchor="middle" class="lx-svg-code">Bind Mount ./src → /app/src (${bindSurvives ? "✓ Code Hot-Reload conservé" : "vide"})</text>

          <rect x="478" y="134" width="346" height="36" rx="6" class="lx-svg-box" data-tone="${tmpfsSurvives ? "violet" : "muted"}" data-dashed="${!tmpfsSurvives}"></rect>
          <text x="651" y="157" text-anchor="middle" class="lx-svg-code">tmpfs RAM → /run/secrets (${tmpfsSurvives ? "✓ Clé en RAM uniquement" : "RAM purgée à l'arrêt"})</text>

          ${
            state.dbMount === "named"
              ? `<path d="M 384 74 L 476 64" class="lx-svg-edge" data-tone="green" data-flow="active" marker-end="url(#ovl-arr-green)"></path>`
              : state.dbMount === "bind"
                ? `<path d="M 384 74 L 476 108" class="lx-svg-edge" data-tone="cyan" data-flow="active" marker-end="url(#ovl-arr-cyan)"></path>`
                : ""
          }
        </svg>
      </div>

      <div class="lx-grid-3">
        <div class="lx-card" data-state="${upperSurvives ? "warn" : "danger"}">
          <div class="lx-card-head">
            <span class="lx-card-title">Copy-on-Write (<code>upperdir</code>)</span>
            <span class="lx-pill" data-tone="${upperSurvives ? "warn" : "danger"}">${upperSurvives ? "Présent" : "Effacé"}</span>
          </div>
          <div class="lx-card-body">Survit à un simple <code>docker restart</code>, mais disparaît irrémédiablement dès un <code>docker rm</code> ou une mise à jour d'image.</div>
        </div>
        <div class="lx-card" data-state="${dbSurvives ? "ok" : "danger"}">
          <div class="lx-card-head">
            <span class="lx-card-title">Tables SQL PostgreSQL</span>
            <span class="lx-pill" data-tone="${dbSurvives ? "ok" : "danger"}">${dbSurvives ? "Persistantes" : "Perdues !"}</span>
          </div>
          <div class="lx-card-body">${state.dbMount === "named" ? "Le volume nommé <code>pg_data</code> contourne OverlayFS : le conteneur #" + state.generation + " retrouve ses tables intactes." : state.dbMount === "bind" ? "Écrites sur le dossier hôte, mais exposées aux conflits d'UID/permissions hôte." : "Écrites dans l'upperdir éphémère : pertes totales au premier remplacement du conteneur !"}</div>
        </div>
        <div class="lx-card" data-state="${tmpfsSurvives ? "info" : "ok"}">
          <div class="lx-card-head">
            <span class="lx-card-title">Jeton Secret (<code>--tmpfs</code>)</span>
            <span class="lx-pill" data-tone="${tmpfsSurvives ? "violet" : "muted"}">${tmpfsSurvives ? "En RAM" : "Zéro trace disque"}</span>
          </div>
          <div class="lx-card-body">Jamais écrit sur le SSD : dès l'arrêt du conteneur, le secret s'évapore de la RAM hôte (idéal pour clés privées et jetons éphémères).</div>
        </div>
      </div>
    `;
  }

  root.addEventListener("click", (e) => {
    const mountBtn = e.target.closest("[data-db-mount]");
    if (mountBtn) {
      state.dbMount = mountBtn.dataset.dbMount;
      state.lifecycle = "running";
      state.hasWritten = true;
      render();
      return;
    }
    const lifeBtn = e.target.closest("[data-life]");
    if (lifeBtn) {
      const action = lifeBtn.dataset.life;
      if (action === "write") {
        state.hasWritten = true;
        state.lifecycle = "running";
      } else if (action === "restart") {
        state.lifecycle = "restarted";
      } else if (action === "recreate") {
        state.lifecycle = "recreated";
        state.generation += 1;
      }
      render();
    }
  });

  render();
  return { root };
}

// ==========================================================================
// 5. SIMULATEUR RÉSEAU DOCKER : DRIVERS, NAT IPTABLES & DNS EMBARQUÉ 127.0.0.11
// ==========================================================================

export function createDockerNetworkPacketSimulator(container) {
  const target = resolveTarget(container);
  if (!target) return null;
  target.innerHTML = "";

  const state = {
    driver: "custom-bridge",
    webPublish: "public",
    dbPublish: "isolated",
    probe: "web-db-dns"
  };

  const root = document.createElement("div");
  root.className = "lx-sim dk-sim";
  root.dataset.sim = "docker-network";
  target.appendChild(root);

  function evaluateProbe() {
    if (state.driver === "none") {
      return {
        ok: false,
        tone: "danger",
        verdict: "BLOQUÉ (Driver none — Air-Gap Total)",
        trace: [
          "Namespace réseau doté uniquement de l'interface loopback lo (127.0.0.1).",
          "Aucune paire veth ni passerelle : tout paquet entrant ou sortant est rejeté (Network is unreachable)."
        ]
      };
    }

    if (state.probe === "ext-web") {
      if (state.driver === "host") {
        return {
          ok: true,
          tone: "warn",
          verdict: "AUTORISÉ Directement (Pile Hôte sans NAT)",
          trace: [
            "Client Externe (203.0.113.9) → eth0 Hôte :80 (le conteneur partage directement la pile TCP/IP de l'hôte).",
            "Performance maximale mais aucune isolation de ports entre conteneurs et services hôtes."
          ]
        };
      }
      if (state.webPublish === "public") {
        return {
          ok: true,
          tone: "ok",
          verdict: "AUTORISÉ via DNAT iptables (0.0.0.0:8080 → 172.18.0.2:80)",
          trace: [
            "1. Paquet TCP SYN reçu sur eth0 Hôte (0.0.0.0:8080).",
            "2. Règle iptables DOCKER-USER / PREROUTING réécrit la destination vers 172.18.0.2:80.",
            "3. Traversée du pont virtuel Linux et de la paire veth → HTTP 200 OK !"
          ]
        };
      }
      if (state.webPublish === "localhost") {
        return {
          ok: false,
          tone: "ok",
          verdict: "PROTÉGÉ : Liaison limitée à 127.0.0.1:8080",
          trace: [
            "Client Externe tente de joindre 192.168.1.50:8080 → Connection refused !",
            "Le flag -p 127.0.0.1:8080:80 n'écoute que sur la boucle locale de l'hôte (idéal derrière un Reverse Proxy local)."
          ]
        };
      }
      return {
        ok: false,
        tone: "danger",
        verdict: "ÉCHEC : Port 80 non publié (EXPOSE seul n'ouvre rien)",
        trace: [
          "curl: (7) Failed to connect to host port 8080: Connection refused.",
          "Rappel : l'instruction EXPOSE 80 documente le port, seul -p publie une règle NAT sur l'hôte."
        ]
      };
    }

    if (state.probe === "web-db-dns") {
      if (state.driver === "default-bridge") {
        return {
          ok: false,
          tone: "danger",
          verdict: "ÉCHEC DNS sur le Bridge par défaut (docker0) !",
          trace: [
            "$ docker exec webapp getent hosts ma-db → getaddrinfo: Name or service not known !",
            "Piège classique : le réseau bridge par défaut (docker0) N'ACTIVE PAS la résolution DNS par nom de conteneur.",
            "Remède : créer un réseau utilisateur (docker network create app_net) pour activer le DNS embarqué 127.0.0.11."
          ]
        };
      }
      if (state.driver === "host") {
        return {
          ok: false,
          tone: "warn",
          verdict: "ÉCHEC DNS (En mode host, il faut viser 127.0.0.1:5432)",
          trace: [
            "En mode --network host, le conteneur lit directement /etc/resolv.conf de l'hôte sans DNS Docker 127.0.0.11."
          ]
        };
      }
      return {
        ok: true,
        tone: "ok",
        verdict: "RÉSOLU par DNS Embarqué 127.0.0.11 → 172.18.0.3:5432",
        trace: [
          "1. webapp interroge son résolveur /etc/resolv.conf → nameserver 127.0.0.11 (Docker Embedded DNS).",
          "2. 127.0.0.11 résout 'ma-db' → 172.18.0.3 en moins de 0.2 ms.",
          "3. Connexion TCP directe sur le pont isolé app_net : PostgreSQL prêt sans exposer 5432 sur l'hôte !"
        ]
      };
    }

    // probe === "ext-db"
    if (state.driver === "host" || state.dbPublish === "exposed") {
      return {
        ok: false,
        tone: "danger",
        verdict: "FAILLE CRITIQUE : Port PostgreSQL :5432 exposé aux scanners Internet !",
        trace: [
          "ALERTE SÉCURITÉ : -p 5432:5432 crée une règle iptables DNAT qui contourne souvent UFW sur Linux !",
          "Un attaquant externe peut tenter un brute-force direct sur PostgreSQL. Supprimez -p sur la base de données !"
        ]
      };
    }
    return {
      ok: true,
      tone: "ok",
      verdict: "SÉCURISÉ : Base de données injoignable depuis l'extérieur",
      trace: [
        "Scan externe sur HostIP:5432 → Connection refused / Filtered.",
        "Aucun mapping -p sur ma-db : seuls les conteneurs membres du réseau privé peuvent joindre 172.18.0.3:5432."
      ]
    };
  }

  function render() {
    const res = evaluateProbe();
    const hasDns = state.driver === "custom-bridge";

    root.innerHTML = `
      <div class="lx-toolbar">
        <span class="lx-toolbar-label">Pilote Réseau (Driver) :</span>
        <button type="button" class="lx-btn ${state.driver === "default-bridge" ? "is-active" : ""}" data-driver="default-bridge" data-variant="warning">
          bridge par défaut (docker0)
        </button>
        <button type="button" class="lx-btn ${state.driver === "custom-bridge" ? "is-active" : ""}" data-driver="custom-bridge" data-variant="success">
          bridge personnalisé (app_net + DNS)
        </button>
        <button type="button" class="lx-btn ${state.driver === "host" ? "is-active" : ""}" data-driver="host" data-variant="cyan">
          host (pile hôte)
        </button>
        <button type="button" class="lx-btn ${state.driver === "none" ? "is-active" : ""}" data-driver="none" data-variant="danger">
          none (isolé hors-ligne)
        </button>
      </div>

      <div class="lx-controls">
        <div class="lx-control-group">
          <div class="lx-control-head"><span>Publication Web (<code>webapp:80</code>)</span></div>
          <div class="lx-check-row">
            <button type="button" class="lx-btn ${state.webPublish === "public" ? "is-active" : ""}" data-web-pub="public">-p 8080:80</button>
            <button type="button" class="lx-btn ${state.webPublish === "localhost" ? "is-active" : ""}" data-web-pub="localhost">-p 127.0.0.1:8080:80</button>
            <button type="button" class="lx-btn ${state.webPublish === "none" ? "is-active" : ""}" data-web-pub="none">Aucun -p</button>
          </div>
        </div>
        <div class="lx-control-group">
          <div class="lx-control-head"><span>Exposition Base SQL (<code>ma-db:5432</code>)</span></div>
          <div class="lx-check-row">
            <button type="button" class="lx-btn ${state.dbPublish === "isolated" ? "is-active" : ""}" data-db-pub="isolated" data-variant="success">Privé (Sans -p)</button>
            <button type="button" class="lx-btn ${state.dbPublish === "exposed" ? "is-active" : ""}" data-db-pub="exposed" data-variant="danger">-p 5432:5432 (Risque !)</button>
          </div>
        </div>
      </div>

      <div class="lx-toolbar">
        <span class="lx-toolbar-label">Injecter un paquet de test :</span>
        <button type="button" class="lx-btn ${state.probe === "web-db-dns" ? "is-active" : ""}" data-probe="web-db-dns" data-variant="cyan">
          1. webapp → DNS "ma-db:5432"
        </button>
        <button type="button" class="lx-btn ${state.probe === "ext-web" ? "is-active" : ""}" data-probe="ext-web">
          2. Client Externe → Hôte :8080
        </button>
        <button type="button" class="lx-btn ${state.probe === "ext-db" ? "is-active" : ""}" data-probe="ext-db" data-variant="warning">
          3. Audit Attaquant → Hôte :5432
        </button>
      </div>

      <div class="lx-diagram-panel">
        <div class="lx-diagram-caption">
          <span>Topologie Namespace Réseau &amp; Passerelle NAT</span>
          <span class="lx-pill" data-tone="${res.tone}" data-testid="net-verdict">${esc(res.verdict)}</span>
        </div>
        <svg class="lx-svg" viewBox="0 0 860 175" role="img" aria-label="Schéma du routage réseau Docker entre Internet, iptables hôte, bridge et conteneurs">
          ${svgDefs("dnet")}
          <rect x="16" y="56" width="150" height="62" rx="7" class="lx-svg-box" data-tone="blue"></rect>
          <text x="91" y="82" text-anchor="middle" class="lx-svg-title" data-tone="blue">Réseau Externe</text>
          <text x="91" y="101" text-anchor="middle" class="lx-svg-code">203.0.113.9</text>

          <rect x="210" y="34" width="185" height="106" rx="8" class="lx-svg-box" data-tone="yellow"></rect>
          <text x="302" y="62" text-anchor="middle" class="lx-svg-title">eth0 Hôte &amp; iptables</text>
          <text x="302" y="84" text-anchor="middle" class="lx-svg-code">Web: ${state.webPublish === "public" ? "0.0.0.0:8080" : state.webPublish === "localhost" ? "127.0.0.1:8080" : "fermé"}</text>
          <text x="302" y="104" text-anchor="middle" class="lx-svg-code" data-tone="${state.dbPublish === "exposed" ? "red" : "green"}">DB: ${state.dbPublish === "exposed" ? "0.0.0.0:5432 (!)" : "isolé"}</text>

          <rect x="440" y="18" width="402" height="140" rx="8" class="lx-svg-zone" data-tone="${hasDns ? "green" : "orange"}"></rect>
          <text x="641" y="38" text-anchor="middle" class="lx-svg-title" data-tone="${hasDns ? "green" : "orange"}">Driver : ${esc(state.driver)} ${hasDns ? "(DNS 127.0.0.11 actif)" : "(Sans DNS par nom)"}</text>

          <rect x="462" y="54" width="168" height="84" rx="7" class="lx-svg-box" data-tone="cyan"></rect>
          <text x="546" y="80" text-anchor="middle" class="lx-svg-title" data-tone="cyan">webapp</text>
          <text x="546" y="100" text-anchor="middle" class="lx-svg-code">${state.driver === "none" ? "127.0.0.1" : state.driver === "host" ? "IP Hôte :80" : "172.18.0.2:80"}</text>
          <text x="546" y="119" text-anchor="middle" class="lx-svg-sub">veth0@if12</text>

          <rect x="656" y="54" width="168" height="84" rx="7" class="lx-svg-box" data-tone="${state.dbPublish === "exposed" ? "red" : "green"}"></rect>
          <text x="740" y="80" text-anchor="middle" class="lx-svg-title" data-tone="${state.dbPublish === "exposed" ? "red" : "green"}">ma-db</text>
          <text x="740" y="100" text-anchor="middle" class="lx-svg-code">${state.driver === "none" ? "127.0.0.1" : state.driver === "host" ? "IP Hôte :5432" : "172.18.0.3:5432"}</text>
          <text x="740" y="119" text-anchor="middle" class="lx-svg-sub">PostgreSQL 16</text>

          <path d="M 168 87 L 208 87" class="lx-svg-edge" data-tone="${state.probe !== "web-db-dns" ? (res.ok ? "green" : "red") : "muted"}" ${state.probe !== "web-db-dns" ? 'data-flow="active"' : ""} marker-end="url(#dnet-arr-${state.probe !== "web-db-dns" ? (res.ok ? "green" : "red") : "muted"})"></path>
          <path d="M 397 87 L 460 87" class="lx-svg-edge" data-tone="${state.probe === "ext-web" && res.ok ? "green" : "muted"}" ${state.probe === "ext-web" && res.ok ? 'data-flow="active"' : ""} marker-end="url(#dnet-arr-${state.probe === "ext-web" && res.ok ? "green" : "muted"})"></path>
          <path d="M 632 96 L 654 96" class="lx-svg-edge" data-tone="${state.probe === "web-db-dns" ? (res.ok ? "green" : "red") : "muted"}" ${state.probe === "web-db-dns" && res.ok ? 'data-flow="active"' : ""} marker-end="url(#dnet-arr-${state.probe === "web-db-dns" ? (res.ok ? "green" : "red") : "muted"})"></path>
        </svg>
      </div>

      <div class="lx-console" data-testid="net-console">
        ${res.trace
          .map(
            (line) =>
              `<div class="lx-console-line" data-stream="${res.tone === "danger" ? "danger" : res.tone === "warn" ? "warn" : "ok"}">${esc(line)}</div>`
          )
          .join("")}
      </div>
    `;
  }

  root.addEventListener("click", (e) => {
    const drv = e.target.closest("[data-driver]");
    if (drv) {
      state.driver = drv.dataset.driver;
      render();
      return;
    }
    const wp = e.target.closest("[data-web-pub]");
    if (wp) {
      state.webPublish = wp.dataset.webPub;
      render();
      return;
    }
    const dp = e.target.closest("[data-db-pub]");
    if (dp) {
      state.dbPublish = dp.dataset.dbPub;
      render();
      return;
    }
    const pr = e.target.closest("[data-probe]");
    if (pr) {
      state.probe = pr.dataset.probe;
      render();
    }
  });

  render();
  return { root };
}
