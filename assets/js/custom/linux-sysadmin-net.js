// ==========================================================================
// linux-sysadmin-net.js — Simulateurs visuels interactifs (Ch. 7, Ch. 8 & Atelier VM)
// Modules : Disques/mount/fstab & df -h vs df -i, Paquets multi-distros & tar,
//           Boot UEFI→systemd & crontab, Diagnostic Réseau iproute2/SSH,
//           Forensique journalctl & auth.log, Déploiement Services, Atelier VirtualBox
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
// 7.1 PÉRIPHÉRIQUES, MONTAGE /etc/fstab & SATURATION BLOCS (df -h) vs INODES (df -i)
// ==========================================================================

export function createStorageMountSimulator(container) {
  const target = resolveTarget(container);
  if (!target) return null;
  target.innerHTML = "";

  const state = { mounted: true, crisis: "nominal" };
  const root = document.createElement("div");
  root.className = "lx-sim";
  target.appendChild(root);

  function render() {
    const isInodeFull = state.crisis === "inode_exhaust";
    const isBlockFull = state.crisis === "block_exhaust";
    const blockPct = isBlockFull ? 100 : isInodeFull ? 38 : 42;
    const inodePct = isInodeFull ? 100 : isBlockFull ? 14 : 11;
    const writeError = isInodeFull || isBlockFull;

    root.innerHTML = `
      <div class="lx-toolbar">
        <span class="lx-toolbar-label">Actions stockage :</span>
        <button type="button" class="lx-btn ${state.mounted ? "is-active" : ""}" data-act="mount" data-variant="success">
          <i class="bi bi-plug"></i> ${state.mounted ? "Démonter /mnt/data (umount)" : "Monter /dev/nvme0n1p3 → /mnt/data"}
        </button>
        <button type="button" class="lx-btn ${state.crisis === "nominal" ? "is-active" : ""}" data-cr="nominal" data-variant="cyan">
          État Nominal
        </button>
        <button type="button" class="lx-btn ${isBlockFull ? "is-active" : ""}" data-cr="block_exhaust" data-variant="warning">
          Saturation Go (df -h = 100%)
        </button>
        <button type="button" class="lx-btn ${isInodeFull ? "is-active" : ""}" data-cr="inode_exhaust" data-variant="danger">
          Piège Millions de micro-fichiers (df -i = 100% !)
        </button>
      </div>

      <div class="lx-diagram-panel">
        <div class="lx-diagram-caption">
          <span>Rattachement des Partitions GPT à l'Arbre Unique via mount &amp; /etc/fstab</span>
          <span class="lx-pill" data-tone="${state.mounted ? "ok" : "muted"}">/mnt/data : ${state.mounted ? "MONTÉ (ext4)" : "NON MONTÉ (dossier vide local)"}</span>
        </div>
        <svg class="lx-svg" viewBox="0 0 880 165" role="img" aria-label="Schéma des partitions NVMe rattachées aux points de montage de l'arborescence Linux">
          ${svgDefs("mnt")}
          <rect x="18" y="18" width="250" height="128" rx="8" class="lx-svg-zone" data-tone="blue"></rect>
          <text x="143" y="38" text-anchor="middle" class="lx-svg-title" data-tone="blue">Disque /dev/nvme0n1 (Table GPT)</text>
          <rect x="34" y="48" width="218" height="26" rx="5" class="lx-svg-box" data-tone="yellow"></rect>
          <text x="143" y="65" text-anchor="middle" class="lx-svg-code">nvme0n1p1 · vfat (EFI 512M)</text>
          <rect x="34" y="80" width="218" height="26" rx="5" class="lx-svg-box" data-tone="green"></rect>
          <text x="143" y="97" text-anchor="middle" class="lx-svg-code">nvme0n1p2 · ext4 (Racine 80G)</text>
          <rect x="34" y="112" width="218" height="26" rx="5" class="lx-svg-box" data-tone="${state.mounted ? "cyan" : "muted"}"></rect>
          <text x="143" y="129" text-anchor="middle" class="lx-svg-code">nvme0n1p3 · ext4 (Data 500G)</text>

          <rect x="570" y="18" width="290" height="128" rx="8" class="lx-svg-zone" data-tone="green"></rect>
          <text x="715" y="38" text-anchor="middle" class="lx-svg-title" data-tone="green">Arborescence Logique Unique (/)</text>
          <rect x="590" y="48" width="250" height="26" rx="5" class="lx-svg-box" data-tone="yellow"></rect>
          <text x="715" y="65" text-anchor="middle" class="lx-svg-code">/boot/efi</text>
          <rect x="590" y="80" width="250" height="26" rx="5" class="lx-svg-box" data-tone="green"></rect>
          <text x="715" y="97" text-anchor="middle" class="lx-svg-code">/ (Racine système)</text>
          <rect x="590" y="112" width="250" height="26" rx="5" class="lx-svg-box" data-tone="${state.mounted ? "cyan" : "muted"}" data-dashed="${!state.mounted}"></rect>
          <text x="715" y="129" text-anchor="middle" class="lx-svg-code">/mnt/data ${state.mounted ? "(actif)" : "(point de montage inactif)"}</text>

          <path d="M 252 61 L 588 61" class="lx-svg-edge" data-tone="yellow" marker-end="url(#mnt-arr-yellow)"></path>
          <path d="M 252 93 L 588 93" class="lx-svg-edge" data-tone="green" marker-end="url(#mnt-arr-green)"></path>
          ${state.mounted ? `<path d="M 252 125 L 588 125" class="lx-svg-edge" data-tone="cyan" data-flow="active" marker-end="url(#mnt-arr-cyan)"></path>` : ""}
        </svg>
      </div>

      <div class="lx-grid-2">
        <div class="lx-card" data-state="${isBlockFull ? "danger" : "ok"}">
          <div class="lx-card-head">
            <span class="lx-card-title">Espace Blocs (<code>df -h</code>) : ${blockPct}%</span>
            <span class="lx-pill" data-tone="${isBlockFull ? "danger" : "ok"}">${100 - blockPct}% libre en Go</span>
          </div>
          <div class="lx-bar-track"><div class="lx-bar-fill" data-tone="${isBlockFull ? "danger" : "ok"}" data-lx-fill="${blockPct}"></div></div>
          <div class="lx-card-body">Persistance : <code>UUID=8f3a-91c2  /mnt/data  ext4  defaults,nofail  0  2</code> dans <code>/etc/fstab</code>.</div>
        </div>

        <div class="lx-card" data-state="${isInodeFull ? "danger" : "ok"}">
          <div class="lx-card-head">
            <span class="lx-card-title">Table d'Inodes (<code>df -i</code>) : ${inodePct}%</span>
            <span class="lx-pill" data-tone="${isInodeFull ? "danger" : "ok"}">${isInodeFull ? "0 inode restant !" : "Inodes sains"}</span>
          </div>
          <div class="lx-bar-track"><div class="lx-bar-fill" data-tone="${isInodeFull ? "danger" : "cyan"}" data-lx-fill="${inodePct}"></div></div>
          <div class="lx-card-body">${writeError ? (isInodeFull ? '<i class="bi bi-exclamation-octagon-fill me-1"></i>touch échoue avec « No space left on device » alors que 62 % des Go sont libres : plus aucun inode libre !' : '<i class="bi bi-exclamation-octagon-fill me-1"></i>Disque plein en octets : localisez le dossier volumineux avec du -sh /var/*.') : '<i class="bi bi-check-circle-fill me-1"></i>Espace blocs et quota d\'inodes tous deux disponibles.'}</div>
        </div>
      </div>
    `;

    applyBars(root);

    root.querySelector('[data-act="mount"]')?.addEventListener("click", () => {
      state.mounted = !state.mounted;
      render();
    });
    root.querySelectorAll("[data-cr]").forEach((b) => {
      b.addEventListener("click", () => {
        state.crisis = b.dataset.cr;
        render();
      });
    });
  }

  render();
  return { destroy() { target.innerHTML = ""; } };
}

// ==========================================================================
// 7.2 ARCHIVES (tar + codecs) & GESTIONNAIRES DE PAQUETS MULTI-FAMILLES
// ==========================================================================

export function createPackageDependencySimulator(container) {
  const target = resolveTarget(container);
  if (!target) return null;
  target.appendChild(document.createElement("div"));
  target.innerHTML = "";

  const families = {
    debian: {
      name: "Debian / Ubuntu / elementary OS",
      pkgFmt: ".deb",
      lowTool: "sudo dpkg -i code_1.96_amd64.deb",
      lowResult: "ERREUR : libnss3 et libgbm1 non installés → paquet laissé en état non configuré (réparer avec sudo apt install -f).",
      highSync: "sudo apt update",
      highInstall: "sudo apt install nginx",
      highUpgrade: "sudo apt upgrade"
    },
    rhel: {
      name: "Fedora / RHEL / Rocky / AlmaLinux",
      pkgFmt: ".rpm",
      lowTool: "sudo rpm -ivh code-1.96.x86_64.rpm",
      lowResult: "ERREUR : Failed dependencies: libnss3.so()(64bit) is needed → aucun téléchargement automatique par rpm.",
      highSync: "sudo dnf check-update",
      highInstall: "sudo dnf install nginx",
      highUpgrade: "sudo dnf upgrade"
    },
    arch: {
      name: "Arch Linux / Manjaro",
      pkgFmt: ".pkg.tar.zst",
      lowTool: "sudo pacman -U paquet-local.pkg.tar.zst",
      lowResult: "Installe une archive locale mais requiert les dépendances présentes ou l'accès aux dépôts.",
      highSync: "sudo pacman -Sy",
      highInstall: "sudo pacman -S nginx",
      highUpgrade: "sudo pacman -Syu"
    },
    alpine: {
      name: "Alpine Linux (Conteneurs légers)",
      pkgFmt: ".apk",
      lowTool: "sudo apk add --allow-untrusted ./paquet.apk",
      lowResult: "Format minimaliste ultra-rapide conçu pour BusyBox / musl.",
      highSync: "sudo apk update",
      highInstall: "sudo apk add nginx",
      highUpgrade: "sudo apk upgrade"
    }
  };

  const codecs = {
    gz: { flag: "-z", ext: ".tar.gz", ratio: "38 % de la taille brute", speed: "Très rapide (universel)" },
    bz2: { flag: "-j", ext: ".tar.bz2", ratio: "29 % de la taille brute", speed: "Plus lent, meilleure densité" },
    xz: { flag: "-J", ext: ".tar.xz", ratio: "22 % de la taille brute", speed: "Compression maximale (sources noyau)" },
    zst: { flag: "--zstd", ext: ".tar.zst", ratio: "27 % de la taille brute", speed: "Ultra-rapide à la décompression" }
  };

  const state = { fam: "debian", mode: "high", codec: "gz" };
  const root = document.createElement("div");
  root.className = "lx-sim";
  target.appendChild(root);

  function render() {
    const f = families[state.fam];
    const c = codecs[state.codec];
    const isHigh = state.mode === "high";

    root.innerHTML = `
      <div class="lx-toolbar">
        <span class="lx-toolbar-label">Famille de distribution :</span>
        <button type="button" class="lx-btn ${state.fam === "debian" ? "is-active" : ""}" data-fam="debian" data-variant="cyan">Debian / Ubuntu / elementary</button>
        <button type="button" class="lx-btn ${state.fam === "rhel" ? "is-active" : ""}" data-fam="rhel">Fedora / RHEL</button>
        <button type="button" class="lx-btn ${state.fam === "arch" ? "is-active" : ""}" data-fam="arch" data-variant="violet">Arch Linux</button>
        <button type="button" class="lx-btn ${state.fam === "alpine" ? "is-active" : ""}" data-fam="alpine" data-variant="success">Alpine</button>
      </div>

      <div class="lx-controls">
        <div class="lx-control-group">
          <div class="lx-control-head"><span>Niveau d'outil de paquet (${esc(f.pkgFmt)})</span></div>
          <div class="lx-check-row">
            <button type="button" class="lx-btn ${isHigh ? "is-active" : ""}" data-m="high" data-variant="success">Gestionnaire Haut Niveau (Dépôts + DAG)</button>
            <button type="button" class="lx-btn ${!isHigh ? "is-active" : ""}" data-m="low" data-variant="warning">Outil Bas Niveau (Fichier local seul)</button>
          </div>
        </div>
        <div class="lx-control-group">
          <div class="lx-control-head"><span>Pipeline d'archivage tar + compression</span><span class="lx-control-val">${esc(c.ratio)}</span></div>
          <select class="lx-select" data-in="codec">
            <option value="gz" ${state.codec === "gz" ? "selected" : ""}>tar -cvzf archive.tar.gz dossier/ (gzip)</option>
            <option value="bz2" ${state.codec === "bz2" ? "selected" : ""}>tar -cvjf archive.tar.bz2 dossier/ (bzip2)</option>
            <option value="xz" ${state.codec === "xz" ? "selected" : ""}>tar -cvJf archive.tar.xz dossier/ (xz)</option>
            <option value="zst" ${state.codec === "zst" ? "selected" : ""}>tar --zstd -cvf archive.tar.zst dossier/ (zstd)</option>
          </select>
        </div>
      </div>

      <div class="lx-grid-2">
        <div class="lx-card" data-state="${isHigh ? "ok" : "warn"}">
          <div class="lx-card-head">
            <span class="lx-card-title"><i class="bi bi-box-seam"></i> ${esc(f.name)}</span>
            <span class="lx-pill" data-tone="${isHigh ? "ok" : "warn"}">${isHigh ? "Résolution auto des dépendances" : "Aucune résolution réseau"}</span>
          </div>
          <div class="lx-card-body">
            ${
              isHigh
                ? `1. Rafraîchir l'index : <code>${esc(f.highSync)}</code><br>
                   2. Installer + dépendances signées GPG : <code>${esc(f.highInstall)}</code><br>
                   3. Mettre à jour le système : <code>${esc(f.highUpgrade)}</code><br>
                   <em>Alternative agnostique de bureau :</em> <code>flatpak install flathub org.gimp.GIMP</code>`
                : `Commande : <code>${esc(f.lowTool)}</code><br>
                   <span class="mt-1 d-block">${esc(f.lowResult)}</span>`
            }
          </div>
        </div>

        <div class="lx-console">
          <div class="lx-console-line" data-stream="prompt"># Étape 1 (tar regroupe inodes/droits) → Étape 2 (${esc(c.flag)} compresse)</div>
          <div class="lx-console-line" data-stream="ok">Créer    : $ tar ${esc(c.flag)} -cvf sauvegarde${esc(c.ext)} projet/</div>
          <div class="lx-console-line" data-stream="info">Inspecter: $ tar -tvf sauvegarde${esc(c.ext)}</div>
          <div class="lx-console-line" data-stream="ok">Extraire : $ tar ${esc(c.flag)} -xvf sauvegarde${esc(c.ext)}</div>
          <div class="lx-console-line" data-stream="muted">› Profil : ${esc(c.speed)} (${esc(c.ratio)}).</div>
        </div>
      </div>
    `;

    root.querySelectorAll("[data-fam]").forEach((b) => {
      b.addEventListener("click", () => {
        state.fam = b.dataset.fam;
        render();
      });
    });
    root.querySelectorAll("[data-m]").forEach((b) => {
      b.addEventListener("click", () => {
        state.mode = b.dataset.m;
        render();
      });
    });
    root.querySelector('[data-in="codec"]')?.addEventListener("change", (e) => {
      state.codec = e.target.value;
      render();
    });
  }

  render();
  return { destroy() { target.innerHTML = ""; } };
}

// ==========================================================================
// 7.3 SÉQUENCE DE BOOT (UEFI → GRUB → NOYAU/initramfs → systemd) & CRONTAB
// ==========================================================================

export function createBootSystemdCronSimulator(container) {
  const target = resolveTarget(container);
  if (!target) return null;
  target.innerHTML = "";

  const bootSteps = [
    { id: 0, name: "1. Firmware UEFI / BIOS", artifact: "Carte mère → /boot/efi/EFI/.../grubx64.efi", desc: "Auto-test matériel (POST), vérification Secure Boot et lecture de la partition système EFI (ESP en FAT32)." },
    { id: 1, name: "2. Chargeur GRUB2", artifact: "/boot/grub/grub.cfg", desc: "Affiche le menu de sélection du noyau, passe les paramètres de ligne de commande kernel (root=UUID=... ro quiet) et charge vmlinuz + initramfs en RAM." },
    { id: 2, name: "3. Noyau + initramfs", artifact: "/boot/vmlinuz-* + /boot/initrd.img-*", desc: "Le noyau initialise CPU/RAM, monte le disque RAM temporaire initramfs pour charger les pilotes NVMe/RAID/LUKS, puis bascule (pivot_root) sur la vraie racine / !" },
    { id: 3, name: "4. systemd (PID 1)", artifact: "/lib/systemd/system/*.service → multi-user.target", desc: "Premier processus en espace utilisateur (PID 1) : monte /etc/fstab, active le réseau et démarre en parallèle tous les démons activés (enabled)." }
  ];

  const cronPresets = {
    nightly_bkp: { expr: "30 2 * * * /usr/local/bin/backup.sh", human: "Tous les jours à 02h30 du matin" },
    every_5m: { expr: "*/5 * * * * /usr/local/bin/check-health.sh", human: "Toutes les 5 minutes (00, 05, 10, 15…)" },
    monday_report: { expr: "0 8 * * 1 /usr/local/bin/rapport-hebdo.sh", human: "Chaque lundi (jour 1) à 08h00 pile" },
    sys_logrotate: { expr: "0 0 * * * root /usr/sbin/logrotate /etc/logrotate.conf", human: "Chaque minuit dans /etc/crontab (avec 6e champ utilisateur 'root')" }
  };

  const state = { bootIdx: 3, svcActive: true, svcEnabled: true, cronKey: "nightly_bkp" };
  const root = document.createElement("div");
  root.className = "lx-sim";
  target.appendChild(root);

  function render() {
    const b = bootSteps[state.bootIdx];
    const cp = cronPresets[state.cronKey];
    const parts = cp.expr.split(" ");

    root.innerHTML = `
      <div class="lx-toolbar">
        <span class="lx-toolbar-label">4 Étapes d'amorçage :</span>
        ${bootSteps
          .map(
            (s) => `<button type="button" class="lx-btn ${state.bootIdx === s.id ? "is-active" : ""}" data-boot="${s.id}" data-variant="${s.id === 3 ? "success" : "cyan"}">${esc(s.name)}</button>`
          )
          .join("")}
      </div>

      <div class="lx-card" data-state="info">
        <div class="lx-card-head">
          <span class="lx-card-title"><i class="bi bi-rocket-takeoff"></i> ${esc(b.name)}</span>
          <span class="lx-pill" data-tone="cyan">${esc(b.artifact)}</span>
        </div>
        <div class="lx-card-body">${esc(b.desc)}</div>
      </div>

      <div class="lx-grid-2">
        <div class="lx-card" data-state="${state.svcActive ? "ok" : "warn"}">
          <div class="lx-card-head">
            <span class="lx-card-title"><i class="bi bi-gear-wide-connected"></i> Unité <code>nginx.service</code> (<code>systemctl</code>)</span>
            <span class="lx-pill" data-tone="${state.svcActive ? "ok" : "danger"}">${state.svcActive ? "active (running)" : "inactive (dead)"} · ${state.svcEnabled ? "enabled" : "disabled"}</span>
          </div>
          <div class="lx-check-row mt-1">
            <button type="button" class="lx-btn" data-svc="toggle_active" data-variant="${state.svcActive ? "danger" : "success"}">
              systemctl ${state.svcActive ? "stop" : "start"}
            </button>
            <button type="button" class="lx-btn" data-svc="toggle_enable" data-variant="violet">
              systemctl ${state.svcEnabled ? "disable" : "enable"}
            </button>
          </div>
          <div class="lx-card-body mt-1">
            <strong>Distinction clé :</strong> <code>start/stop</code> agit <em>tout de suite</em> en RAM ; <code>enable/disable</code> crée ou retire le lien symbolique pour le <em>prochain redémarrage</em> (<code>enable --now</code> fait les deux !).
          </div>
        </div>

        <div class="lx-card" data-state="active">
          <div class="lx-card-head">
            <span class="lx-card-title"><i class="bi bi-alarm"></i> Décodeur des 5 étoiles <code>cron</code></span>
            <select class="lx-select" data-in="cron">
              <option value="nightly_bkp" ${state.cronKey === "nightly_bkp" ? "selected" : ""}>30 2 * * * (Sauvegarde 02h30)</option>
              <option value="every_5m" ${state.cronKey === "every_5m" ? "selected" : ""}>*/5 * * * * (Sonde / 5 min)</option>
              <option value="monday_report" ${state.cronKey === "monday_report" ? "selected" : ""}>0 8 * * 1 (Lundi 08h00)</option>
              <option value="sys_logrotate" ${state.cronKey === "sys_logrotate" ? "selected" : ""}>/etc/crontab (logrotate root)</option>
            </select>
          </div>
          <div class="lx-token-strip mt-1">
            <div class="lx-token-box" data-tone="cyan"><span class="lx-token-k">Minute</span><span class="lx-token-v" data-tone="cyan">${esc(parts[0])}</span></div>
            <div class="lx-token-box" data-tone="blue"><span class="lx-token-k">Heure</span><span class="lx-token-v" data-tone="blue">${esc(parts[1])}</span></div>
            <div class="lx-token-box" data-tone="green"><span class="lx-token-k">Jour Mois</span><span class="lx-token-v" data-tone="green">${esc(parts[2])}</span></div>
            <div class="lx-token-box" data-tone="yellow"><span class="lx-token-k">Mois</span><span class="lx-token-v" data-tone="yellow">${esc(parts[3])}</span></div>
            <div class="lx-token-box" data-tone="orange"><span class="lx-token-k">Jour Sem.</span><span class="lx-token-v" data-tone="orange">${esc(parts[4])}</span></div>
          </div>
          <div class="lx-card-body">Planification : <strong>${esc(cp.human)}</strong>.</div>
        </div>
      </div>
    `;

    root.querySelectorAll("[data-boot]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.bootIdx = Number(btn.dataset.boot);
        render();
      });
    });
    root.querySelector('[data-svc="toggle_active"]')?.addEventListener("click", () => {
      state.svcActive = !state.svcActive;
      render();
    });
    root.querySelector('[data-svc="toggle_enable"]')?.addEventListener("click", () => {
      state.svcEnabled = !state.svcEnabled;
      render();
    });
    root.querySelector('[data-in="cron"]')?.addEventListener("change", (e) => {
      state.cronKey = e.target.value;
      render();
    });
  }

  render();
  return { destroy() { target.innerHTML = ""; } };
}

// ==========================================================================
// 8.1 DIAGNOSTIC RÉSEAU TCP/IP, IPROUTE2 (ip a, ip r, ss -tulpn) & SSH
// ==========================================================================

export function createNetworkDiagSimulator(container) {
  const target = resolveTarget(container);
  if (!target) return null;
  target.innerHTML = "";

  const cases = {
    nominal: {
      label: "Réseau & SSH 2222 Nominaux",
      ifState: "UP · 192.168.1.50/24",
      routeState: "default via 192.168.1.1 dev eth0",
      ssState: "tcp LISTEN 0.0.0.0:2222 users:((\"sshd\",pid=912))",
      dnsState: "api.interne.lan → 10.20.0.15 (/etc/hosts + DNS OK)",
      okLink: true, okGw: true, okDns: true,
      cmdHint: "ssh student@192.168.1.50 -p 2222   # Connexion chiffrée établie !",
      diag: "Couches 2, 3, 4 et 7 opérationnelles : l'interface est UP, la passerelle répond, le démon sshd écoute sur toutes les interfaces (0.0.0.0:2222)."
    },
    loopback_trap: {
      label: "Piège Écoute 127.0.0.1 uniquement",
      ifState: "UP · 192.168.1.50/24",
      routeState: "default via 192.168.1.1 dev eth0",
      ssState: "tcp LISTEN 127.0.0.1:8080 (Localhost seul !)",
      dnsState: "DNS OK",
      okLink: true, okGw: true, okDns: false,
      cmdHint: "ss -tulpn   # Révèle 127.0.0.1:8080 au lieu de 0.0.0.0:8080 !",
      diag: "PANNE FRÉQUENTE : curl http://localhost:8080 fonctionne sur le serveur lui-même, mais tout client extérieur reçoit 'Connection refused' car le service n'écoute que sur la boucle locale lo !"
    },
    missing_gw: {
      label: "Absence de Passerelle par défaut",
      ifState: "UP · 192.168.1.50/24",
      routeState: "192.168.1.0/24 dev eth0 (AUCUNE route default !)",
      ssState: "tcp LISTEN 0.0.0.0:2222",
      dnsState: "Serveur DNS 1.1.1.1 injoignable",
      okLink: true, okGw: false, okDns: false,
      cmdHint: "ip r   # Vérifie la table de routage → Network is unreachable hors du /24",
      diag: "Le ping vers un voisin local (192.168.1.1) réussit, mais tout paquet vers Internet échoue immédiatement ('Network is unreachable') faute de route default via 192.168.1.1."
    },
    dns_broken: {
      label: "Panne DNS (IP joignable, nom en échec)",
      ifState: "UP · 192.168.1.50/24",
      routeState: "default via 192.168.1.1 dev eth0",
      ssState: "tcp LISTEN 0.0.0.0:2222",
      dnsState: "/etc/resolv.conf vide → Temporary failure in name resolution",
      okLink: true, okGw: true, okDns: false,
      cmdHint: "ping -c 2 1.1.1.1 (OK) vs ping -c 2 kernel.org (ÉCHEC DNS)",
      diag: "MÉTHODE D'OR : puisque le ping vers une adresse IP brute fonctionne mais que le nom de domaine échoue, le câble et le routage sont hors de cause — c'est uniquement la résolution DNS (/etc/hosts ou resolv.conf) !"
    }
  };

  const state = { c: "nominal" };
  const root = document.createElement("div");
  root.className = "lx-sim";
  target.appendChild(root);

  function render() {
    const cur = cases[state.c];

    root.innerHTML = `
      <div class="lx-toolbar">
        <span class="lx-toolbar-label">Scénario de diagnostic :</span>
        <button type="button" class="lx-btn ${state.c === "nominal" ? "is-active" : ""}" data-c="nominal" data-variant="success">Nominal (SSH -p 2222)</button>
        <button type="button" class="lx-btn ${state.c === "loopback_trap" ? "is-active" : ""}" data-c="loopback_trap" data-variant="warning">Piège 127.0.0.1 vs 0.0.0.0</button>
        <button type="button" class="lx-btn ${state.c === "missing_gw" ? "is-active" : ""}" data-c="missing_gw" data-variant="danger">Route par défaut absente</button>
        <button type="button" class="lx-btn ${state.c === "dns_broken" ? "is-active" : ""}" data-c="dns_broken" data-variant="violet">Panne Résolution DNS</button>
      </div>

      <div class="lx-diagram-panel">
        <div class="lx-diagram-caption">
          <span>Chaîne de Diagnostic Réseau Couche par Couche (Suite moderne iproute2 : ip a · ip r · ss -tulpn)</span>
        </div>
        <svg class="lx-svg" viewBox="0 0 880 125" role="img" aria-label="Chaîne réseau Hôte local eth0 vers Passerelle LAN vers Internet et DNS">
          ${svgDefs("net")}
          <rect x="16" y="24" width="235" height="76" rx="8" class="lx-svg-box" data-tone="green"></rect>
          <text x="133" y="49" text-anchor="middle" class="lx-svg-title" data-tone="green">1. Interface (ip a / ss)</text>
          <text x="133" y="70" text-anchor="middle" class="lx-svg-code">${esc(cur.ifState)}</text>
          <text x="133" y="88" text-anchor="middle" class="lx-svg-sub">Remplace l'obsolète ifconfig</text>

          <rect x="322" y="24" width="235" height="76" rx="8" class="lx-svg-box" data-tone="${cur.okGw ? "cyan" : "red"}"></rect>
          <text x="439" y="49" text-anchor="middle" class="lx-svg-title" data-tone="${cur.okGw ? "cyan" : "red"}">2. Routage LAN/WAN (ip r)</text>
          <text x="439" y="70" text-anchor="middle" class="lx-svg-code">${cur.okGw ? "Passerelle .1 OK" : "Aucune route default !"}</text>
          <text x="439" y="88" text-anchor="middle" class="lx-svg-sub">ping passerelle / traceroute</text>

          <rect x="628" y="24" width="236" height="76" rx="8" class="lx-svg-box" data-tone="${cur.okDns ? "blue" : "red"}"></rect>
          <text x="746" y="49" text-anchor="middle" class="lx-svg-title" data-tone="${cur.okDns ? "blue" : "red"}">3. Services &amp; DNS</text>
          <text x="746" y="70" text-anchor="middle" class="lx-svg-code">${cur.okDns ? "Ports & DNS joignables" : "Échec Port distant / DNS"}</text>
          <text x="746" y="88" text-anchor="middle" class="lx-svg-sub">/etc/hosts · dig · ssh · curl</text>

          <path d="M 251 62 L 320 62" class="lx-svg-edge" data-tone="${cur.okLink ? "green" : "red"}" data-flow="active" marker-end="url(#net-arr-${cur.okLink ? "green" : "red"})"></path>
          <path d="M 557 62 L 626 62" class="lx-svg-edge" data-tone="${cur.okGw && cur.okDns ? "cyan" : "red"}" data-flow="${cur.okGw && cur.okDns ? "active" : ""}" marker-end="url(#net-arr-${cur.okGw && cur.okDns ? "cyan" : "red"})"></path>
        </svg>
      </div>

      <div class="lx-console">
        <div class="lx-console-line" data-stream="info">ip r      → ${esc(cur.routeState)}</div>
        <div class="lx-console-line" data-stream="${state.c === "loopback_trap" ? "warn" : "ok"}">ss -tulpn → ${esc(cur.ssState)}</div>
        <div class="lx-console-line" data-stream="prompt">$ ${esc(cur.cmdHint)}</div>
        <div class="lx-console-line" data-stream="${state.c === "nominal" ? "ok" : "warn"}">› ${esc(cur.diag)}</div>
      </div>
    `;

    root.querySelectorAll("[data-c]").forEach((b) => {
      b.addEventListener("click", () => {
        state.c = b.dataset.c;
        render();
      });
    });
  }

  render();
  return { destroy() { target.innerHTML = ""; } };
}

// ==========================================================================
// 8.2 CONSOLE D'INVESTIGATION FORENSIQUE journalctl & AUDIT SSH auth.log
// ==========================================================================

export function createLogForensicsSimulator(container) {
  const target = resolveTarget(container);
  if (!target) return null;
  target.innerHTML = "";

  const events = [
    { ts: "Nov 23 03:58:02", unit: "nginx.service", prio: "info", msg: "Started A high performance web server and a reverse proxy server." },
    { ts: "Nov 23 04:01:11", unit: "ssh.service", prio: "err", msg: "Failed password for invalid user admin from 203.0.113.45 port 51204 ssh2" },
    { ts: "Nov 23 04:01:13", unit: "ssh.service", prio: "err", msg: "Failed password for root from 203.0.113.45 port 51218 ssh2" },
    { ts: "Nov 23 04:01:15", unit: "ssh.service", prio: "err", msg: "Failed password for invalid user deploy from 203.0.113.45 port 51230 ssh2" },
    { ts: "Nov 23 04:02:40", unit: "ssh.service", prio: "info", msg: "Accepted publickey for student from 192.168.1.25 port 49812 ssh2: ED25519" },
    { ts: "Nov 23 04:03:05", unit: "sudo", prio: "notice", msg: "student : TTY=pts/0 ; PWD=/home/student ; USER=root ; COMMAND=/usr/bin/systemctl restart nginx" },
    { ts: "Nov 23 04:04:19", unit: "nginx.service", prio: "err", msg: 'nginx: [emerg] unexpected "}" in /etc/nginx/conf.d/app.conf:18' }
  ];

  const state = { unit: "all", onlyErr: false };
  const root = document.createElement("div");
  root.className = "lx-sim";
  target.appendChild(root);

  function render() {
    const filtered = events.filter((e) => {
      if (state.unit !== "all" && e.unit !== state.unit) return false;
      if (state.onlyErr && e.prio !== "err") return false;
      return true;
    });

    const cmdParts = ["sudo journalctl"];
    if (state.unit !== "all") cmdParts.push(`-u ${state.unit}`);
    if (state.onlyErr) cmdParts.push("-p err");

    root.innerHTML = `
      <div class="lx-toolbar">
        <span class="lx-toolbar-label">Filtrage journald :</span>
        <button type="button" class="lx-btn ${state.unit === "all" ? "is-active" : ""}" data-u="all">Toutes les unités</button>
        <button type="button" class="lx-btn ${state.unit === "ssh.service" ? "is-active" : ""}" data-u="ssh.service" data-variant="warning">-u ssh (Audit connexions)</button>
        <button type="button" class="lx-btn ${state.unit === "nginx.service" ? "is-active" : ""}" data-u="nginx.service" data-variant="cyan">-u nginx.service</button>
        <button type="button" class="lx-btn ${state.onlyErr ? "is-active" : ""}" data-err="toggle" data-variant="danger">
          <i class="bi bi-funnel-fill"></i> -p err (Erreurs critiques seules)
        </button>
      </div>

      <div class="lx-console">
        <div class="lx-console-line" data-stream="prompt">$ ${esc(cmdParts.join(" "))}</div>
        ${filtered
          .map(
            (e) => `<div class="lx-console-line" data-stream="${e.prio === "err" ? "danger" : e.prio === "notice" ? "warn" : "ok"}">${esc(e.ts)} linux ${esc(e.unit)}: ${esc(e.msg)}</div>`
          )
          .join("")}
      </div>

      <div class="lx-grid-2">
        <div class="lx-card" data-state="warn">
          <div class="lx-card-title"><i class="bi bi-shield-shaded"></i> Chasse aux intrusions SSH</div>
          <div class="lx-card-body">
            <code>sudo grep "Failed password" /var/log/auth.log</code> (ou <code>/var/log/secure</code> sous RHEL/Fedora) isole immédiatement les <strong>3 tentatives par force brute</strong> depuis l'IP <code>203.0.113.45</code> !
          </div>
        </div>
        <div class="lx-card" data-state="info">
          <div class="lx-card-title"><i class="bi bi-globe2"></i> Portabilité inter-distributions</div>
          <div class="lx-card-body">
            Sur les distributions récentes sans démon rsyslog préinstallé, <code>sudo journalctl -u ssh -f</code> interroge directement le journal binaire indexé de <code>systemd</code> de façon universelle.
          </div>
        </div>
      </div>
    `;

    root.querySelectorAll("[data-u]").forEach((b) => {
      b.addEventListener("click", () => {
        state.unit = b.dataset.u;
        render();
      });
    });
    root.querySelector('[data-err="toggle"]')?.addEventListener("click", () => {
      state.onlyErr = !state.onlyErr;
      render();
    });
  }

  render();
  return { destroy() { target.innerHTML = ""; } };
}

// ==========================================================================
// 8.3 BOUCLE COMPLÈTE DE MISE EN PRODUCTION D'UN SERVICE (4 FILS ROUGES)
// ==========================================================================

export function createServiceDeploySimulator(container) {
  const target = resolveTarget(container);
  if (!target) return null;
  target.innerHTML = "";

  const services = {
    nginx_php: {
      name: "Nginx + PHP-FPM (Profil Web / DevOps)",
      cfgFile: "/etc/nginx/conf.d/app.conf (ou /etc/nginx/sites-enabled/default)",
      snippet: "location ~ \\.php$ {\n  include fastcgi_params;\n  fastcgi_pass unix:/run/php/php-fpm.sock;\n}",
      validateCmd: "sudo nginx -t && sudo systemctl restart nginx",
      portCheck: "ss -tulpn | grep ':80'   → LISTEN 0.0.0.0:80 (nginx)",
      faultTitle: "Erreur HTTP 502 Bad Gateway",
      faultDiag: "Nginx tourne, mais le démon php-fpm est arrêté ou le chemin du socket Unix dans fastcgi_pass ne correspond pas à /run/php/*.sock !"
    },
    vsftpd: {
      name: "vsftpd sécurisé en prison chroot (Infra)",
      cfgFile: "/etc/vsftpd.conf",
      snippet: "anonymous_enable=NO\nlocal_enable=YES\nwrite_enable=YES\nchroot_local_user=YES",
      validateCmd: "sudo systemctl restart vsftpd && sudo systemctl status vsftpd",
      portCheck: "ss -tulpn | grep ':21'   → LISTEN 0.0.0.0:21 (vsftpd)",
      faultTitle: "Refus 500 OOPS: refusing to run with writable root inside chroot()",
      faultDiag: "Sécurité vsftpd : la racine de la prison /home/ftpuser ne doit PAS être accessible en écriture directe ; créez un sous-dossier /home/ftpuser/depot appartenant à ftpuser !"
    },
    cups: {
      name: "Serveur d'Impression CUPS (Parc & Bureautique)",
      cfgFile: "/etc/cups/cupsd.conf",
      snippet: "Listen localhost:631\n<Location />\n  Order allow,deny\n</Location>",
      validateCmd: "sudo cupsd -t && sudo systemctl restart cups",
      portCheck: "lpq (file d'attente) & Interface Web http://localhost:631",
      faultTitle: "Tâches bloquées dans la file d'impression",
      faultDiag: "Inspectez la file avec lpq, retirez un travail bloqué avec cancel <ID>, et vérifiez journalctl -u cups."
    },
    postfix: {
      name: "Relais de Messagerie Postfix MTA (SysAdmin)",
      cfgFile: "/etc/postfix/main.cf",
      snippet: "myhostname = mail.exemple.lan\nmydomain = exemple.lan\nmyorigin = $mydomain\ninet_interfaces = loopback-only",
      validateCmd: "sudo postfix check && sudo systemctl restart postfix",
      portCheck: "mailq (file SMTP) & ss -tulpn | grep ':25'",
      faultTitle: "Courriels retenus en file d'attente (Deferred)",
      faultDiag: "Affichez la file avec mailq (ou postqueue -p), inspectez /var/log/mail.log ou journalctl -u postfix, et purgez un message test avec postsuper -d <ID>."
    }
  };

  const state = { svc: "nginx_php", injectFault: false };
  const root = document.createElement("div");
  root.className = "lx-sim";
  target.appendChild(root);

  function render() {
    const s = services[state.svc];

    root.innerHTML = `
      <div class="lx-toolbar">
        <span class="lx-toolbar-label">Service fil rouge :</span>
        <button type="button" class="lx-btn ${state.svc === "nginx_php" ? "is-active" : ""}" data-s="nginx_php" data-variant="cyan">Nginx + PHP-FPM</button>
        <button type="button" class="lx-btn ${state.svc === "vsftpd" ? "is-active" : ""}" data-s="vsftpd" data-variant="success">vsftpd (chroot)</button>
        <button type="button" class="lx-btn ${state.svc === "cups" ? "is-active" : ""}" data-s="cups" data-variant="violet">CUPS (:631 / lpq)</button>
        <button type="button" class="lx-btn ${state.svc === "postfix" ? "is-active" : ""}" data-s="postfix" data-variant="warning">Postfix (mailq)</button>
        <button type="button" class="lx-btn ${state.injectFault ? "is-active" : ""}" data-fault="toggle" data-variant="danger">
          <i class="bi bi-bug-fill"></i> ${state.injectFault ? "Réparer la panne" : "Simuler panne prod"}
        </button>
      </div>

      <div class="lx-grid-2">
        <div class="lx-console">
          <div class="lx-console-line" data-stream="muted"># Fichier : ${esc(s.cfgFile)}</div>
          <div class="lx-console-line" data-stream="info">${esc(s.snippet)}</div>
          <div class="lx-console-line" data-stream="prompt">$ ${esc(s.validateCmd)}</div>
        </div>

        <div class="lx-card" data-state="${state.injectFault ? "danger" : "ok"}">
          <div class="lx-card-head">
            <span class="lx-card-title"><i class="bi bi-check2-all"></i> ${state.injectFault ? esc(s.faultTitle) : "Contrôle Post-Déploiement Réussi"}</span>
            <span class="lx-pill" data-tone="${state.injectFault ? "danger" : "ok"}">${state.injectFault ? "Panne détectée" : "En production"}</span>
          </div>
          <div class="lx-card-body">
            ${
              state.injectFault
                ? esc(s.faultDiag)
                : `<div><strong>Validation écoute &amp; outil :</strong> <code>${esc(s.portCheck)}</code></div>
                   <div class="mt-1">Les 6 étapes (Installation → Sauvegarde <code>.bak</code> → Édition <code>/etc/</code> → Droits → <code>systemctl</code> → Port + Logs) sont validées !</div>`
            }
          </div>
        </div>
      </div>
    `;

    root.querySelectorAll("[data-s]").forEach((b) => {
      b.addEventListener("click", () => {
        state.svc = b.dataset.s;
        render();
      });
    });
    root.querySelector('[data-fault="toggle"]')?.addEventListener("click", () => {
      state.injectFault = !state.injectFault;
      render();
    });
  }

  render();
  return { destroy() { target.innerHTML = ""; } };
}

// ==========================================================================
// HORS-GRAPHE : ATELIER VIRTUALISATION (MODES RÉSEAU VIRTUALBOX & GUEST ADDITIONS)
// ==========================================================================

export function createVmNetworkSetupSimulator(container) {
  const target = resolveTarget(container);
  if (!target) return null;
  target.innerHTML = "";

  const netModes = {
    nat: {
      name: "NAT (Défaut sécurisé)",
      internet: "OUI (sortant via l'hôte)",
      hostToVm: "Uniquement via redirection de port (ex. Hôte 2222 → VM 22)",
      lanVisible: "NON (isolé derrière le routeur virtuel VirtualBox)",
      sshCmd: "ssh student@127.0.0.1 -p 2222",
      tone: "cyan"
    },
    bridged: {
      name: "Accès par Pont (Bridged Adapter)",
      internet: "OUI (directement via la box / routeur physique)",
      hostToVm: "OUI direct sur sa propre IP LAN (ex. 192.168.1.88)",
      lanVisible: "OUI (apparaît comme un vrai PC distinct sur le réseau local)",
      sshCmd: "ssh student@192.168.1.88",
      tone: "green"
    },
    hostonly: {
      name: "Réseau Privé Hôte (Host-Only)",
      internet: "NON (étanche vis-à-vis d'Internet)",
      hostToVm: "OUI direct entre Hôte et VMs (ex. 192.168.56.101)",
      lanVisible: "NON (laboratoire fermé Hôte ↔ VM)",
      sshCmd: "ssh student@192.168.56.101",
      tone: "violet"
    }
  };

  const state = { mode: "nat", nmFixed: true };
  const root = document.createElement("div");
  root.className = "lx-sim";
  target.appendChild(root);

  function render() {
    const m = netModes[state.mode];

    root.innerHTML = `
      <div class="lx-toolbar">
        <span class="lx-toolbar-label">Mode carte réseau VirtualBox :</span>
        <button type="button" class="lx-btn ${state.mode === "nat" ? "is-active" : ""}" data-m="nat" data-variant="cyan">NAT + Port Forwarding 2222</button>
        <button type="button" class="lx-btn ${state.mode === "bridged" ? "is-active" : ""}" data-m="bridged" data-variant="success">Accès par Pont (Bridged)</button>
        <button type="button" class="lx-btn ${state.mode === "hostonly" ? "is-active" : ""}" data-m="hostonly" data-variant="violet">Privé Hôte (Host-Only)</button>
        <button type="button" class="lx-btn ${!state.nmFixed ? "is-active" : ""}" data-nm="toggle" data-variant="warning">
          ${state.nmFixed ? "Simuler bug unmanaged-devices" : "Appliquer correctif NetworkManager.conf"}
        </button>
      </div>

      <div class="lx-diagram-panel">
        <div class="lx-diagram-caption">
          <span>Topologie Réseau Virtualisée : ${esc(m.name)}</span>
          <span class="lx-pill" data-tone="${m.tone}">${esc(m.sshCmd)}</span>
        </div>
        <svg class="lx-svg" viewBox="0 0 880 120" role="img" aria-label="Architecture réseau entre Poste Hôte, Moteur VirtualBox, VM elementary OS et Internet">
          ${svgDefs("vm")}
          <rect x="16" y="24" width="185" height="72" rx="8" class="lx-svg-box" data-tone="blue"></rect>
          <text x="108" y="50" text-anchor="middle" class="lx-svg-title" data-tone="blue">Poste Hôte Physique</text>
          <text x="108" y="70" text-anchor="middle" class="lx-svg-code">Terminal SSH client</text>
          <text x="108" y="86" text-anchor="middle" class="lx-svg-sub">192.168.1.25 (LAN)</text>

          <rect x="255" y="24" width="215" height="72" rx="8" class="lx-svg-box" data-tone="${m.tone}" data-active="true"></rect>
          <text x="362" y="50" text-anchor="middle" class="lx-svg-title" data-tone="${m.tone}">${state.mode === "nat" ? "Routeur NAT VirtualBox" : state.mode === "bridged" ? "Pont Virtuel (Bridge)" : "Commutateur Host-Only"}</text>
          <text x="362" y="70" text-anchor="middle" class="lx-svg-code">${state.mode === "nat" ? "127.0.0.1:2222 → :22" : state.mode === "bridged" ? "Couche 2 directe LAN" : "Réseau isolé 192.168.56.0/24"}</text>
          <text x="362" y="86" text-anchor="middle" class="lx-svg-sub">Hyperviseur VirtualBox</text>

          <rect x="524" y="24" width="185" height="72" rx="8" class="lx-svg-box" data-tone="${state.nmFixed ? "green" : "red"}"></rect>
          <text x="616" y="50" text-anchor="middle" class="lx-svg-title" data-tone="${state.nmFixed ? "green" : "red"}">VM Invitée Linux</text>
          <text x="616" y="70" text-anchor="middle" class="lx-svg-code">${state.mode === "nat" ? "10.0.2.15 (NAT)" : state.mode === "bridged" ? "192.168.1.88 (LAN)" : "192.168.56.101"}</text>
          <text x="616" y="86" text-anchor="middle" class="lx-svg-sub">${state.nmFixed ? "NetworkManager : gérée" : "unmanaged (coupée !)"}</text>

          <rect x="752" y="24" width="114" height="72" rx="8" class="lx-svg-box" data-tone="${state.mode === "hostonly" ? "muted" : "cyan"}" data-dashed="${state.mode === "hostonly"}"></rect>
          <text x="809" y="52" text-anchor="middle" class="lx-svg-title">Internet</text>
          <text x="809" y="74" text-anchor="middle" class="lx-svg-sub">${state.mode === "hostonly" ? "Étanche" : "Dépôts apt"}</text>

          <path d="M 201 60 L 253 60" class="lx-svg-edge" data-tone="blue" data-flow="active" marker-end="url(#vm-arr-blue)"></path>
          <path d="M 470 60 L 522 60" class="lx-svg-edge" data-tone="${state.nmFixed ? "green" : "red"}" data-flow="${state.nmFixed ? "active" : ""}" marker-end="url(#vm-arr-${state.nmFixed ? "green" : "red"})"></path>
          ${state.mode !== "hostonly" && state.nmFixed ? `<path d="M 709 60 L 750 60" class="lx-svg-edge" data-tone="cyan" data-flow="active" marker-end="url(#vm-arr-cyan)"></path>` : ""}
        </svg>
      </div>

      <div class="lx-metrics">
        <div class="lx-metric" data-state="${m.internet.startsWith("OUI") ? "ok" : "warn"}">
          <div class="lx-metric-label">Accès Internet (apt / flatpak)</div>
          <div class="lx-metric-val">${esc(m.internet)}</div>
        </div>
        <div class="lx-metric" data-state="info">
          <div class="lx-metric-label">Accès Hôte → VM (SSH / HTTP)</div>
          <div class="lx-metric-val">${esc(m.hostToVm)}</div>
        </div>
        <div class="lx-metric" data-state="violet">
          <div class="lx-metric-label">Visibilité sur le LAN</div>
          <div class="lx-metric-val">${esc(m.lanVisible)}</div>
        </div>
      </div>

      <div class="lx-console">
        <div class="lx-console-line" data-stream="prompt">$ ${esc(m.sshCmd)}</div>
        ${
          state.nmFixed
            ? `<div class="lx-console-line" data-stream="ok"><i class="bi bi-check-circle-fill me-1"></i>/etc/NetworkManager/NetworkManager.conf contient [keyfile] unmanaged-devices=none → interface Ethernet gérée automatiquement !</div>`
            : `<div class="lx-console-line" data-stream="danger"><i class="bi bi-exclamation-triangle-fill me-1"></i>Symptôme classique sous VM (ex. elementary OS) : l'interface Ethernet apparaît « non gérée » (unmanaged) tant que [keyfile] unmanaged-devices=none n'est pas actif dans /etc/NetworkManager/NetworkManager.conf !</div>`
        }
      </div>
    `;

    root.querySelectorAll("[data-m]").forEach((b) => {
      b.addEventListener("click", () => {
        state.mode = b.dataset.m;
        render();
      });
    });
    root.querySelector('[data-nm="toggle"]')?.addEventListener("click", () => {
      state.nmFixed = !state.nmFixed;
      render();
    });
  }

  render();
  return { destroy() { target.innerHTML = ""; } };
}
