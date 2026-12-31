// ==========================================================================
// docker-orchestration.js — Simulateurs Compose, Zero-Trust Proxy & Kubernetes
// Modules 6 à 10 :
//   6. createBrokenStackComposeSimulator     (« The Broken Stack » Compose V2 & Scaling)
//   7. createZeroTrustProxySimulator         (Caddy, 4 Réseaux, Cloudflare Tunnel & Tailscale)
//   8. createK8sRosettaArchitectureSimulator (Pierre de Rosette Compose↔K8s, Selectors & SPA/SSR)
//   9. createK8sChaosCanarySimulator         (Boucle Réconciliation, Chaos Monkey, Probes & Canary)
//  10. createDockerKubectlBuilderSimulator   (Générateur & Auditeur CLI Docker / Compose / kubectl)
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
  root.querySelectorAll("[data-dk-fill]").forEach((el) => {
    el.style.setProperty("--dk-fill", `${el.dataset.dkFill}%`);
  });
}

// ==========================================================================
// 6. « THE BROKEN STACK » — DÉBOGUEUR & ORCHESTRATEUR DOCKER COMPOSE V2
// ==========================================================================

export function createBrokenStackComposeSimulator(container) {
  const target = resolveTarget(container);
  if (!target) return null;
  target.innerHTML = "";

  const FIX_META = [
    { key: "dnsHost", label: "1. DNS DB_HOST: db_server" },
    { key: "yamlKey", label: "2. Clé environment + secret" },
    { key: "namedVol", label: "3. Déclarer volume db_data" },
    { key: "healthDep", label: "4. depends_on: service_healthy" },
    { key: "secPorts", label: "5. Isoler DB & profil debug" }
  ];

  const state = {
    dnsHost: false,
    yamlKey: false,
    namedVol: false,
    healthDep: false,
    secPorts: false,
    replicas: 2,
    debugProfile: false
  };

  const root = document.createElement("div");
  root.className = "lx-sim dk-sim";
  root.dataset.sim = "broken-compose";
  target.appendChild(root);

  function buildYamlLines() {
    const lines = [{ text: "services:", kind: "" }, { text: "  webapp:", kind: "" }, { text: '    image: ghcr.io/aptispace/webapp:1.4.0', kind: "" }];
    lines.push({ text: `    deploy: { replicas: ${state.replicas} }`, kind: "highlight" });
    if (state.healthDep) {
      lines.push({ text: "    depends_on:", kind: "fixed" });
      lines.push({ text: "      db_server: { condition: service_healthy }", kind: "fixed" });
    } else {
      lines.push({ text: "    depends_on: [db_server]  # BUG 4 : n'attend pas que SQL accepte les connexions !", kind: "bug" });
    }
    lines.push({ text: "    environment:", kind: "" });
    if (state.dnsHost) {
      lines.push({ text: "      DB_HOST: db_server     # Résolu par DNS interne Compose", kind: "fixed" });
    } else {
      lines.push({ text: "      DB_HOST: localhost     # BUG 1 : pointe vers le conteneur webapp lui-même !", kind: "bug" });
    }

    lines.push({ text: "  db_server:", kind: "" });
    lines.push({ text: "    image: postgres:16.4-alpine", kind: "" });
    if (!state.secPorts) {
      lines.push({ text: '    ports: ["5432:5432"]     # BUG 5 : expose PostgreSQL sur 0.0.0.0 !', kind: "bug" });
    }
    if (state.yamlKey) {
      lines.push({ text: "    secrets: [db_password]", kind: "fixed" });
      lines.push({ text: "    environment:", kind: "fixed" });
      lines.push({ text: "      POSTGRES_PASSWORD_FILE: /run/secrets/db_password", kind: "fixed" });
    } else {
      lines.push({ text: "    enviromnent:             # BUG 2 : faute de frappe YAML + secret en clair !", kind: "bug" });
      lines.push({ text: "      POSTGRES_PASSWORD: root", kind: "bug" });
    }
    if (state.healthDep) {
      lines.push({ text: '    healthcheck: { test: ["CMD-SHELL", "pg_isready -U postgres"], interval: 5s }', kind: "fixed" });
    }
    lines.push({ text: "    volumes: [db_data:/var/lib/postgresql/data]", kind: state.namedVol ? "fixed" : "bug" });

    lines.push({ text: "  adminer:", kind: "" });
    lines.push({ text: "    image: adminer:4.8.1", kind: "" });
    if (state.secPorts) {
      lines.push({ text: '    profiles: ["debug"]      # Démarré uniquement avec --profile debug', kind: "fixed" });
    }

    if (state.namedVol) {
      lines.push({ text: "volumes:", kind: "fixed" });
      lines.push({ text: "  db_data:", kind: "fixed" });
    } else {
      lines.push({ text: "# BUG 3 : section racine 'volumes: db_data:' manquante !", kind: "bug" });
    }
    if (state.yamlKey) {
      lines.push({ text: "secrets:", kind: "fixed" });
      lines.push({ text: "  db_password: { file: ./secrets/db_password.txt }", kind: "fixed" });
    }
    return lines;
  }

  function render() {
    const fixedCount = FIX_META.filter((f) => state[f.key]).length;
    const allFixed = fixedCount === FIX_META.length;
    const yamlLines = buildYamlLines();

    const logs = [];
    logs.push(`$ docker compose ${state.debugProfile ? "--profile debug " : ""}up -d`);
    if (!state.yamlKey) {
      logs.push("validating compose.yaml: services.db_server Additional property enviromnent is not allowed");
    } else if (!state.namedVol) {
      logs.push('Error response from daemon: service "db_server" refers to undefined volume db_data: invalid compose project');
    } else if (!state.dnsHost) {
      logs.push("[webapp-1] Error: connect ECONNREFUSED 127.0.0.1:5432 (localhost désigne webapp, pas db_server !)");
    } else if (!state.healthDep) {
      logs.push("[webapp-1] FATAL: the database system is starting up — crash au boot avant pg_isready !");
    } else if (!state.secPorts) {
      logs.push("[WARN] Stack fonctionnelle mais vulnérable : port 5432 ouvert publiquement et adminer actif en prod !");
    } else {
      logs.push("[+] Network stack_default  Created");
      logs.push("[+] Container stack-db_server-1  Healthy (pg_isready OK)");
      for (let i = 1; i <= state.replicas; i += 1) {
        logs.push(`[+] Container stack-webapp-${i}     Started → connecté à postgres://db_server:5432`);
      }
      if (state.debugProfile) {
        logs.push("[+] Container stack-adminer-1    Started (profil 'debug' activé)");
      }
      logs.push(`SUCCESS : Stack 100% saine, durcie et répliquée (${state.replicas} instance(s) Web) !`);
    }

    root.innerHTML = `
      <div class="lx-toolbar">
        <span class="lx-toolbar-label">Correctifs YAML (${fixedCount}/5) :</span>
        ${FIX_META.map(
          (f) => `
          <button type="button" class="lx-btn ${state[f.key] ? "is-active" : ""}" data-fix="${f.key}" data-variant="${state[f.key] ? "success" : "danger"}">
            <i class="bi ${state[f.key] ? "bi-check2-circle" : "bi-bug"}"></i> ${esc(f.label)}
          </button>`
        ).join("")}
        <button type="button" class="lx-btn" data-fix-all data-variant="cyan">
          Tout Réparer
        </button>
      </div>

      <div class="lx-controls">
        <div class="lx-control-group">
          <div class="lx-control-head">
            <span>Réplicas du service <code>webapp</code></span>
            <span class="lx-control-val" data-testid="compose-replicas-val">${state.replicas} réplica(s)</span>
          </div>
          <input type="range" class="lx-range" min="1" max="4" step="1" value="${state.replicas}" data-compose-scale>
        </div>
        <div class="lx-control-group">
          <div class="lx-control-head"><span>Profils d'exécution optionnels</span></div>
          <div class="lx-check-row">
            <label class="lx-check-pill ${state.debugProfile ? "is-checked" : ""}">
              <input type="checkbox" data-compose-profile ${state.debugProfile ? "checked" : ""}>
              Activer <code>--profile debug</code> (Adminer)
            </label>
          </div>
        </div>
      </div>

      <div class="lx-grid-2">
        <div class="dk-yaml-workbench" data-testid="compose-yaml">
          <div class="dk-yaml-head">
            <span>compose.yaml (Spécification Compose V2)</span>
            <span class="lx-pill" data-tone="${allFixed ? "ok" : "danger"}" data-testid="compose-score">
              ${allFixed ? "YAML Valide & Durci" : `${5 - fixedCount} anomalie(s) restante(s)`}
            </span>
          </div>
          ${yamlLines.map((l) => `<div class="dk-yaml-line" data-line="${l.kind}">${esc(l.text)}</div>`).join("")}
        </div>

        <div class="lx-card" data-state="${allFixed ? "ok" : "danger"}">
          <div class="lx-card-head">
            <span class="lx-card-title"><i class="bi bi-diagram-3"></i> État d'Orchestration &amp; Journal</span>
            <span class="lx-pill" data-tone="${allFixed ? "ok" : "danger"}" data-testid="compose-state">
              ${allFixed ? "HEALTHY" : "DEGRADED / FAILED"}
            </span>
          </div>
          <div class="lx-console" data-testid="compose-console">
            ${logs
              .map(
                (line, idx) =>
                  `<div class="lx-console-line" data-stream="${idx === 0 ? "prompt" : allFixed ? "ok" : line.startsWith("[WARN]") ? "warn" : "danger"}">${esc(line)}</div>`
              )
              .join("")}
          </div>
        </div>
      </div>
    `;
  }

  root.addEventListener("click", (e) => {
    const fixBtn = e.target.closest("[data-fix]");
    if (fixBtn) {
      const k = fixBtn.dataset.fix;
      state[k] = !state[k];
      render();
      return;
    }
    if (e.target.closest("[data-fix-all]")) {
      FIX_META.forEach((f) => {
        state[f.key] = true;
      });
      render();
    }
  });

  root.addEventListener("input", (e) => {
    if (e.target.matches("[data-compose-scale]")) {
      state.replicas = Number(e.target.value);
      render();
    }
  });

  root.addEventListener("change", (e) => {
    if (e.target.matches("[data-compose-profile]")) {
      state.debugProfile = e.target.checked;
      render();
    }
  });

  render();
  return { root };
}

// ==========================================================================
// 7. MATRICE ZERO-TRUST : CADDY REVERSE PROXY, CLOUDFLARE TUNNEL & TAILSCALE
// ==========================================================================

export function createZeroTrustProxySimulator(container) {
  const target = resolveTarget(container);
  if (!target) return null;
  target.innerHTML = "";

  const state = {
    tunnelOnly: true,
    splitAdmin: true,
    internalDb: true,
    scenario: "student-https"
  };

  const root = document.createElement("div");
  root.className = "lx-sim dk-sim";
  root.dataset.sim = "zerotrust-proxy";
  target.appendChild(root);

  function evaluateFlow() {
    if (state.scenario === "student-https") {
      return {
        tone: "ok",
        badge: "HTTP 200 OK (TLS Cloudflare → Tunnel → Caddy Public)",
        activeZone: "public",
        logs: [
          "1. Navigateur Étudiant → HTTPS :443 vers app.aptispace.fr (Cloudflare Edge, anti-DDoS & TLS).",
          "2. Flux acheminé dans le tunnel sortant chiffré cloudflared (0 port ouvert sur la box/pare-feu hôte !).",
          "3. caddy-public (réseau 'public') route reverse_proxy webapp:8000.",
          "4. webapp interroge mariadb:3306 via le réseau isolé 'internal' → Réponse servie en 18 ms !"
        ]
      };
    }

    if (state.scenario === "admin-tailscale") {
      return {
        tone: "info",
        badge: "ACCÈS ADMIN AUTORISÉ via Tailnet Mesh WireGuard",
        activeZone: "private",
        logs: [
          "1. Administrateur authentifié sur son VPN WireGuard Tailscale appelle https://srv.tailnet.ts.net/dockge.",
          "2. Entrée par l'interface privée Tailscale vers caddy-private (réseau 'private').",
          "3. caddy-private applique handle_path /dockge/* → reverse_proxy dockge:5001 (jamais exposé au public)."
        ]
      };
    }

    if (state.scenario === "attack-admin") {
      if (state.splitAdmin) {
        return {
          tone: "ok",
          badge: "ATTAQUE BLOQUÉE (404/403 — Ségrégation Public vs Private)",
          activeZone: "blocked",
          logs: [
            "Attaquant Internet tente GET https://app.aptispace.fr/dockge via Cloudflare...",
            "caddy-public n'est PAS connecté au réseau 'private' ! Il ignore totalement l'existence DNS de dockge.",
            "Résultat : impossible de pivoter vers l'interface d'administration depuis l'Ingress public."
          ]
        };
      }
      return {
        tone: "danger",
        badge: "INTRUSION CRITIQUE : Interface Admin exposée sur le Proxy Public !",
        activeZone: "breach",
        logs: [
          "ALERTE : Sans séparation caddy-public / caddy-private, la route /dockge est joignable depuis Internet !",
          "Activez la séparation Tailscale / Réseau Private pour cloisonner les outils d'administration."
        ]
      };
    }

    // attack-db
    if (!state.tunnelOnly || !state.internalDb) {
      return {
        tone: "danger",
        badge: "SURFACE EXPOSÉE : Port Hôte ouvert ou DB non internal:true !",
        activeZone: "breach",
        logs: [
          !state.tunnelOnly
            ? "ALERTE : Ports routeur/hôte ouverts directement sur Internet (scan Shodan détecte l'IP publique)."
            : "ALERTE : Le réseau de MariaDB n'est pas marqué 'internal: true' (exfiltration sortante possible)."
        ]
      };
    }
    return {
      tone: "ok",
      badge: "SCAN & EXFILTRATION BLOQUÉS (Zero Open Port + internal: true)",
      activeZone: "blocked",
      logs: [
        "1. Scan Nmap externe sur l'IP de l'hôte (:80, :443, :3306, :5001) → 0 port ouvert grâce à Cloudflare Tunnel !",
        "2. Réseau 'internal' configuré avec 'internal: true' : MariaDB n'a aucune route vers Internet ni vers Caddy."
      ]
    };
  }

  function render() {
    const res = evaluateFlow();

    root.innerHTML = `
      <div class="lx-toolbar">
        <span class="lx-toolbar-label">Scénarios de trafic :</span>
        <button type="button" class="lx-btn ${state.scenario === "student-https" ? "is-active" : ""}" data-zt-scen="student-https" data-variant="success">
          <i class="bi bi-globe"></i> Visiteur Public (HTTPS)
        </button>
        <button type="button" class="lx-btn ${state.scenario === "admin-tailscale" ? "is-active" : ""}" data-zt-scen="admin-tailscale" data-variant="cyan">
          <i class="bi bi-shield-lock"></i> Admin (Tailscale VPN)
        </button>
        <button type="button" class="lx-btn ${state.scenario === "attack-admin" ? "is-active" : ""}" data-zt-scen="attack-admin" data-variant="warning">
          <i class="bi bi-exclamation-octagon"></i> Attaque /dockge Public
        </button>
        <button type="button" class="lx-btn ${state.scenario === "attack-db" ? "is-active" : ""}" data-zt-scen="attack-db" data-variant="danger">
          <i class="bi bi-bug"></i> Scan Ports &amp; DB :3306
        </button>
      </div>

      <div class="lx-controls">
        <div class="lx-control-group">
          <div class="lx-control-head"><span>Verrous d'Architecture Zero-Trust (4 Réseaux)</span></div>
          <div class="lx-check-row">
            <label class="lx-check-pill ${state.tunnelOnly ? "is-checked" : ""}">
              <input type="checkbox" data-zt-chk="tunnelOnly" ${state.tunnelOnly ? "checked" : ""}>
              Cloudflare Tunnel (0 port entrant)
            </label>
            <label class="lx-check-pill ${state.splitAdmin ? "is-checked" : ""}">
              <input type="checkbox" data-zt-chk="splitAdmin" ${state.splitAdmin ? "checked" : ""}>
              Caddy Private séparé (Tailscale)
            </label>
            <label class="lx-check-pill ${state.internalDb ? "is-checked" : ""}">
              <input type="checkbox" data-zt-chk="internalDb" ${state.internalDb ? "checked" : ""}>
              Réseau DB <code>internal: true</code>
            </label>
          </div>
        </div>
      </div>

      <div class="lx-diagram-panel">
        <div class="lx-diagram-caption">
          <span>Architecture 3-Tiers Durcie en 4 Réseaux Ségrégués (public · private · internal · internet)</span>
          <span class="lx-pill" data-tone="${res.tone}" data-testid="zt-verdict">${esc(res.badge)}</span>
        </div>
        <svg class="lx-svg" viewBox="0 0 860 215" role="img" aria-label="Architecture Zero Trust Caddy Cloudflare Tunnel Tailscale et 4 réseaux Docker">
          ${svgDefs("zt")}
          <rect x="16" y="22" width="165" height="72" rx="7" class="lx-svg-box" data-tone="orange"></rect>
          <text x="98" y="52" text-anchor="middle" class="lx-svg-title" data-tone="orange">Cloudflare Edge</text>
          <text x="98" y="73" text-anchor="middle" class="lx-svg-sub">HTTPS Public + WAF</text>

          <rect x="16" y="120" width="165" height="72" rx="7" class="lx-svg-box" data-tone="cyan"></rect>
          <text x="98" y="150" text-anchor="middle" class="lx-svg-title" data-tone="cyan">Tailnet (WireGuard)</text>
          <text x="98" y="171" text-anchor="middle" class="lx-svg-sub">MagicDNS Admin VPN</text>

          <rect x="225" y="18" width="215" height="82" rx="8" class="lx-svg-zone" data-tone="blue"></rect>
          <text x="332" y="37" text-anchor="middle" class="lx-svg-title" data-tone="blue">Réseau : public</text>
          <rect x="240" y="47" width="185" height="42" rx="6" class="lx-svg-box" data-tone="blue"></rect>
          <text x="332" y="72" text-anchor="middle" class="lx-svg-code">cloudflared → caddy-pub</text>

          <rect x="225" y="114" width="215" height="82" rx="8" class="lx-svg-zone" data-tone="cyan"></rect>
          <text x="332" y="133" text-anchor="middle" class="lx-svg-title" data-tone="cyan">Réseau : private</text>
          <rect x="240" y="143" width="185" height="42" rx="6" class="lx-svg-box" data-tone="${state.splitAdmin ? "cyan" : "red"}"></rect>
          <text x="332" y="168" text-anchor="middle" class="lx-svg-code">${state.splitAdmin ? "caddy-priv → dockge" : "dockge sur caddy-pub !"}</text>

          <rect x="485" y="18" width="165" height="82" rx="8" class="lx-svg-box" data-tone="green"></rect>
          <text x="567" y="54" text-anchor="middle" class="lx-svg-title" data-tone="green">Service : webapp</text>
          <text x="567" y="76" text-anchor="middle" class="lx-svg-code">Port interne :8000</text>

          <rect x="685" y="18" width="158" height="178" rx="8" class="lx-svg-zone" data-tone="${state.internalDb ? "violet" : "red"}"></rect>
          <text x="764" y="40" text-anchor="middle" class="lx-svg-title" data-tone="${state.internalDb ? "violet" : "red"}">Réseau : internal</text>
          <rect x="700" y="74" width="128" height="72" rx="6" class="lx-svg-box" data-tone="${state.internalDb ? "violet" : "red"}"></rect>
          <text x="764" y="104" text-anchor="middle" class="lx-svg-title">MariaDB</text>
          <text x="764" y="124" text-anchor="middle" class="lx-svg-code">TCP :3306</text>
          <text x="764" y="172" text-anchor="middle" class="lx-svg-sub">${state.internalDb ? "Air-Gap (internal: true)" : "Non isolé !"}</text>

          <path d="M 183 58 L 238 68" class="lx-svg-edge" data-tone="${res.activeZone === "public" ? "green" : res.activeZone === "breach" ? "red" : "orange"}" ${res.activeZone === "public" ? 'data-flow="active"' : ""} marker-end="url(#zt-arr-${res.activeZone === "public" ? "green" : "orange"})"></path>
          <path d="M 427 68 L 483 58" class="lx-svg-edge" data-tone="${res.activeZone === "public" ? "green" : "blue"}" ${res.activeZone === "public" ? 'data-flow="active"' : ""} marker-end="url(#zt-arr-green)"></path>
          <path d="M 652 58 L 698 108" class="lx-svg-edge" data-tone="violet" ${res.activeZone === "public" ? 'data-flow="active"' : ""} marker-end="url(#zt-arr-violet)"></path>
          <path d="M 183 156 L 238 164" class="lx-svg-edge" data-tone="cyan" ${res.activeZone === "private" ? 'data-flow="active"' : ""} marker-end="url(#zt-arr-cyan)"></path>
        </svg>
      </div>

      <div class="lx-console" data-testid="zt-console">
        ${res.logs
          .map(
            (l) =>
              `<div class="lx-console-line" data-stream="${res.tone === "danger" ? "danger" : res.tone === "info" ? "info" : "ok"}">${esc(l)}</div>`
          )
          .join("")}
      </div>
    `;
  }

  root.addEventListener("click", (e) => {
    const scenBtn = e.target.closest("[data-zt-scen]");
    if (scenBtn) {
      state.scenario = scenBtn.dataset.ztScen;
      render();
    }
  });

  root.addEventListener("change", (e) => {
    const k = e.target.dataset.ztChk;
    if (k && k in state) {
      state[k] = e.target.checked;
      render();
    }
  });

  render();
  return { root };
}

// ==========================================================================
// 8. PIERRE DE ROSETTE COMPOSE ↔ KUBERNETES, SELECTORS & PIÈGE SPA vs SSR
// ==========================================================================

export function createK8sRosettaArchitectureSimulator(container) {
  const target = resolveTarget(container);
  if (!target) return null;
  target.innerHTML = "";

  const ROSETTA = {
    deployment: {
      title: "Service Applicatif → Deployment + ReplicaSet + Pod",
      compose: [
        "services:",
        "  webapp:",
        "    image: ghcr.io/org/webapp:2.1.0",
        "    deploy:",
        "      replicas: 3",
        "    restart: unless-stopped"
      ],
      k8s: [
        "apiVersion: apps/v1",
        "kind: Deployment",
        "metadata: { name: webapp }",
        "spec:",
        "  replicas: 3",
        "  selector:",
        "    matchLabels: { app: webapp }",
        "  template:",
        "    metadata:",
        "      labels: { app: webapp }",
        "    spec:",
        "      containers:",
        "        - name: webapp",
        "          image: ghcr.io/org/webapp:2.1.0"
      ],
      insight: "Un conteneur ne se déploie jamais nu dans Kubernetes : le Deployment pilote un ReplicaSet qui maintient en permanence N Pods identifiés par leurs labels."
    },
    service: {
      title: "Réseau & Ports → Service (ClusterIP / NodePort / LoadBalancer)",
      compose: [
        "services:",
        "  api:",
        "    image: ghcr.io/org/api:2.1.0",
        "    ports:",
        '      - "8080:8080"',
        "    # DNS automatique : http://api:8080"
      ],
      k8s: [
        "apiVersion: v1",
        "kind: Service",
        "metadata: { name: api-svc }",
        "spec:",
        "  type: ClusterIP",
        "  selector:",
        "    app: api          # Cible tous les Pods portant app=api",
        "  ports:",
        "    - port: 80",
        "      targetPort: 8080"
      ],
      insight: "Les Pods sont mortels et changent d'IP à chaque recréation. Le Service fournit une VIP fixe et un nom DNS interne stable (api-svc.default.svc.cluster.local)."
    },
    config: {
      title: "environment / secrets → ConfigMap & Secret",
      compose: [
        "services:",
        "  api:",
        "    env_file: [.env]",
        "    secrets: [db_pass]",
        "secrets:",
        "  db_pass: { file: ./db_pass.txt }"
      ],
      k8s: [
        "apiVersion: v1",
        "kind: ConfigMap",
        "metadata: { name: api-config }",
        'data: { DB_HOST: "postgres-svc", LOG_LEVEL: "info" }',
        "---",
        "# Dans le Pod :",
        "envFrom:",
        "  - configMapRef: { name: api-config }",
        "  - secretRef:    { name: api-secrets }"
      ],
      insight: "Découpler l'image OCI de sa configuration permet de promouvoir exactement le même digest d'image de Dev vers Staging puis Production."
    },
    storage: {
      title: "Volumes Nommés → PersistentVolumeClaim (PVC)",
      compose: [
        "services:",
        "  postgres:",
        "    volumes:",
        "      - pg_data:/var/lib/postgresql/data",
        "volumes:",
        "  pg_data:"
      ],
      k8s: [
        "apiVersion: v1",
        "kind: PersistentVolumeClaim",
        "metadata: { name: pg-pvc }",
        "spec:",
        "  accessModes: [ReadWriteOnce]",
        "  resources:",
        "    requests: { storage: 10Gi }"
      ],
      insight: "Le PVC est un bon de commande de stockage : la StorageClass du cluster provisionne dynamiquement un volume disque persistant survivant aux pannes de Pods."
    },
    ingress: {
      title: "Reverse Proxy Caddy & Piège SPA → Ingress Controller",
      compose: [
        "# Caddyfile :",
        "app.localhost {",
        "  handle_path /api/* { reverse_proxy api:8080 }",
        "  handle { reverse_proxy frontend:80 }",
        "}"
      ],
      k8s: [
        "apiVersion: networking.k8s.io/v1",
        "kind: Ingress",
        "metadata: { name: app-ingress }",
        "spec:",
        "  rules:",
        "    - host: app.localhost",
        "      http:",
        "        paths:",
        "          - path: /api",
        "            pathType: Prefix",
        "            backend: { service: { name: api-svc, port: { number: 80 } } }",
        "          - path: /",
        "            pathType: Prefix",
        "            backend: { service: { name: front-svc, port: { number: 80 } } }"
      ],
      insight: "Piège classique SPA (React/Vue) : le JS s'exécute dans le navigateur de l'utilisateur, qui NE PEUT PAS résoudre http://api-svc ! L'Ingress unifie / et /api sous le même domaine public."
    }
  };

  const state = {
    concept: "deployment",
    selectorMatch: true,
    frontMode: "ingress-proxy"
  };

  const root = document.createElement("div");
  root.className = "lx-sim dk-sim";
  root.dataset.sim = "k8s-rosetta";
  target.appendChild(root);

  function render() {
    const item = ROSETTA[state.concept];
    const spaBroken = state.frontMode === "spa-internal-dns";

    root.innerHTML = `
      <div class="lx-toolbar">
        <span class="lx-toolbar-label">Pierre de Rosette :</span>
        <button type="button" class="lx-btn ${state.concept === "deployment" ? "is-active" : ""}" data-rosetta="deployment">
          1. Deployment &amp; Pods
        </button>
        <button type="button" class="lx-btn ${state.concept === "service" ? "is-active" : ""}" data-rosetta="service" data-variant="cyan">
          2. Service &amp; DNS
        </button>
        <button type="button" class="lx-btn ${state.concept === "config" ? "is-active" : ""}" data-rosetta="config" data-variant="warning">
          3. ConfigMap &amp; Secret
        </button>
        <button type="button" class="lx-btn ${state.concept === "storage" ? "is-active" : ""}" data-rosetta="storage" data-variant="violet">
          4. Stockage PVC
        </button>
        <button type="button" class="lx-btn ${state.concept === "ingress" ? "is-active" : ""}" data-rosetta="ingress" data-variant="success">
          5. Ingress &amp; SPA
        </button>
      </div>

      <div class="lx-grid-2">
        <div class="dk-yaml-workbench">
          <div class="dk-yaml-head">
            <span>Docker Compose (Locale / Mono-Hôte)</span>
            <span class="lx-pill" data-tone="orange">compose.yaml</span>
          </div>
          ${item.compose.map((l) => `<div class="dk-yaml-line">${esc(l)}</div>`).join("")}
        </div>

        <div class="dk-yaml-workbench" data-testid="rosetta-k8s-yaml">
          <div class="dk-yaml-head">
            <span>Manifeste Déclaratif Kubernetes</span>
            <span class="lx-pill" data-tone="cyan">kubectl apply -f</span>
          </div>
          ${item.k8s.map((l) => `<div class="dk-yaml-line" data-line="${l.includes("labels") || l.includes("selector") || l.includes("path:") ? "highlight" : ""}">${esc(l)}</div>`).join("")}
        </div>
      </div>

      <div class="lx-card" data-state="info">
        <div class="lx-card-head">
          <span class="lx-card-title"><i class="bi bi-lightbulb"></i> ${esc(item.title)}</span>
        </div>
        <div class="lx-card-body" data-testid="rosetta-insight">${esc(item.insight)}</div>
      </div>

      <div class="lx-controls">
        <div class="lx-control-group">
          <div class="lx-control-head"><span>Testeur de Label Selector (<code>Service → Pods</code>)</span></div>
          <div class="lx-check-row">
            <button type="button" class="lx-btn ${state.selectorMatch ? "is-active" : ""}" data-sel-match="true" data-variant="success">
              selector: app=webapp (Match ✓)
            </button>
            <button type="button" class="lx-btn ${!state.selectorMatch ? "is-active" : ""}" data-sel-match="false" data-variant="danger">
              selector: app=web-typo (0 Endpoint !)
            </button>
          </div>
        </div>
        <div class="lx-control-group">
          <div class="lx-control-head"><span>Testeur d'Appel API Frontend (Piège SPA vs Ingress)</span></div>
          <div class="lx-check-row">
            <button type="button" class="lx-btn ${!spaBroken ? "is-active" : ""}" data-spa-mode="ingress-proxy" data-variant="success">
              Route relative /api via Ingress
            </button>
            <button type="button" class="lx-btn ${spaBroken ? "is-active" : ""}" data-spa-mode="spa-internal-dns" data-variant="danger">
              fetch("http://api-svc:8080") côté Navigateur
            </button>
          </div>
        </div>
      </div>

      <div class="lx-console" data-testid="rosetta-console">
        <div class="lx-console-line" data-stream="${state.selectorMatch ? "ok" : "danger"}">
          [Endpoints api-svc] ${state.selectorMatch ? "10.244.0.14:8080, 10.244.0.15:8080, 10.244.0.16:8080 (3 Pods actifs liés)" : "<none> — ERREUR 503 : Aucun Pod ne porte le label 'app=web-typo' !"}
        </div>
        <div class="lx-console-line" data-stream="${spaBroken ? "danger" : "ok"}">
          [Navigateur Client] ${spaBroken ? "net::ERR_NAME_NOT_RESOLVED sur http://api-svc:8080 (le DNS CoreDNS n'existe qu'à l'intérieur du cluster K8s !)" : "GET https://app.localhost/api/items → Ingress → Service api-svc → HTTP 200 OK"}
        </div>
      </div>
    `;
  }

  root.addEventListener("click", (e) => {
    const rBtn = e.target.closest("[data-rosetta]");
    if (rBtn) {
      state.concept = rBtn.dataset.rosetta;
      render();
      return;
    }
    const selBtn = e.target.closest("[data-sel-match]");
    if (selBtn) {
      state.selectorMatch = selBtn.dataset.selMatch === "true";
      render();
      return;
    }
    const spaBtn = e.target.closest("[data-spa-mode]");
    if (spaBtn) {
      state.frontMode = spaBtn.dataset.spaMode;
      render();
    }
  });

  render();
  return { root };
}

// ==========================================================================
// 9. BOUCLE DE RÉCONCILIATION K8S, « CHAOS MONKEY », PROBES & DÉPLOIEMENT CANARY
// ==========================================================================

export function createK8sChaosCanarySimulator(container) {
  const target = resolveTarget(container);
  if (!target) return null;
  target.innerHTML = "";

  let hashSeq = 104;
  function nextSuffix() {
    hashSeq += 7;
    return `x${hashSeq.toString(16)}`;
  }

  const state = {
    desiredV1: 4,
    desiredV2: 1,
    pods: [
      { id: "webapp-v1-7d4a1", track: "v1", status: "ready" },
      { id: "webapp-v1-7d4b2", track: "v1", status: "ready" },
      { id: "webapp-v1-7d4c3", track: "v1", status: "ready" },
      { id: "webapp-v1-7d4d4", track: "v1", status: "ready" },
      { id: "webapp-v2-9f8e1", track: "v2", status: "ready" }
    ],
    events: [
      "[Controller] État initial convergent : 4 Pods v1 (80%) + 1 Pod Canary v2 (20%)."
    ]
  };

  function pushEvent(msg) {
    state.events.unshift(msg);
    if (state.events.length > 5) state.events.pop();
  }

  function syncDesiredCount(track, desired) {
    const active = state.pods.filter((p) => p.track === track && p.status !== "terminating");
    if (active.length < desired) {
      const toAdd = desired - active.length;
      for (let i = 0; i < toAdd; i += 1) {
        const id = `webapp-${track}-${nextSuffix()}`;
        state.pods.push({ id, track, status: "ready" });
      }
      pushEvent(`[ReplicaSet ${track}] Scale-out : +${toAdd} Pod(s) instancié(s) pour atteindre replicas=${desired}.`);
    } else if (active.length > desired) {
      let toRemove = active.length - desired;
      for (let i = state.pods.length - 1; i >= 0 && toRemove > 0; i -= 1) {
        if (state.pods[i].track === track) {
          state.pods.splice(i, 1);
          toRemove -= 1;
        }
      }
      pushEvent(`[ReplicaSet ${track}] Scale-in : réduction à replicas=${desired}.`);
    }
  }

  const root = document.createElement("div");
  root.className = "lx-sim dk-sim";
  root.dataset.sim = "k8s-chaos-canary";
  target.appendChild(root);

  function render() {
    const readyV1 = state.pods.filter((p) => p.track === "v1" && p.status === "ready").length;
    const readyV2 = state.pods.filter((p) => p.track === "v2" && p.status === "ready").length;
    const totalReady = readyV1 + readyV2;
    const pctV1 = totalReady > 0 ? Math.round((readyV1 / totalReady) * 100) : 0;
    const pctV2 = totalReady > 0 ? 100 - pctV1 : 0;
    const pendingHeal = state.pods.some((p) => p.status === "terminating" || p.status === "creating");

    root.innerHTML = `
      <div class="lx-toolbar">
        <span class="lx-toolbar-label">Actions Cluster &amp; Chaos Monkey :</span>
        <button type="button" class="lx-btn" data-chaos="kill-random" data-variant="danger">
          <i class="bi bi-lightning-charge-fill"></i> Chaos Monkey (kubectl delete pod)
        </button>
        <button type="button" class="lx-btn ${pendingHeal ? "is-active" : ""}" data-chaos="reconcile" data-variant="success">
          <i class="bi bi-arrow-repeat"></i> Boucle Réconciliation (Self-Heal)
        </button>
        <button type="button" class="lx-btn" data-chaos="promote-v2" data-variant="warning">
          <i class="bi bi-rocket-takeoff"></i> Promouvoir Canary v2 (100%)
        </button>
        <button type="button" class="lx-btn" data-chaos="rollback-v1" data-variant="cyan">
          <i class="bi bi-arrow-counterclockwise"></i> Rollback Stable v1 (100%)
        </button>
      </div>

      <div class="lx-controls">
        <div class="lx-control-group">
          <div class="lx-control-head">
            <span>Deployment <code>webapp-v1</code> (Stable)</span>
            <span class="lx-control-val" data-testid="k8s-v1-desired">${state.desiredV1} réplica(s)</span>
          </div>
          <input type="range" class="lx-range" min="0" max="5" step="1" value="${state.desiredV1}" data-scale-track="v1">
        </div>
        <div class="lx-control-group">
          <div class="lx-control-head">
            <span>Deployment <code>webapp-v2</code> (Canary)</span>
            <span class="lx-control-val" data-testid="k8s-v2-desired">${state.desiredV2} réplica(s)</span>
          </div>
          <input type="range" class="lx-range" min="0" max="5" step="1" value="${state.desiredV2}" data-scale-track="v2">
        </div>
      </div>

      <div class="lx-card" data-state="${totalReady > 0 ? "ok" : "danger"}">
        <div class="lx-card-head">
          <span class="lx-card-title"><i class="bi bi-shuffle"></i> Répartition de Charge du Service <code>selector: app=webapp</code> (${totalReady} Endpoints Ready)</span>
          <span class="lx-pill" data-tone="${totalReady > 0 ? "ok" : "danger"}" data-testid="k8s-split-label">
            v1 : ${pctV1}% · v2 Canary : ${pctV2}%
          </span>
        </div>
        <div class="dk-canary-bar">
          <div class="dk-canary-seg" data-track="v1" data-dk-fill="${pctV1}">${pctV1 >= 15 ? `v1 (${pctV1}%)` : ""}</div>
          <div class="dk-canary-seg" data-track="v2" data-dk-fill="${pctV2}">${pctV2 >= 15 ? `v2 (${pctV2}%)` : ""}</div>
        </div>
      </div>

      <div class="dk-pod-rack" data-testid="k8s-pod-rack">
        ${state.pods
          .map(
            (p) => `
          <div class="dk-pod-tile" data-track="${p.track}" data-pod-state="${p.status}" data-pod-id="${esc(p.id)}">
            <div class="dk-suspect-top">
              <span class="lx-pill" data-tone="${p.track === "v1" ? "info" : "orange"}">${p.track.toUpperCase()}</span>
              <span class="lx-pill" data-tone="${p.status === "ready" ? "ok" : p.status === "unready" ? "warn" : p.status === "creating" ? "cyan" : "danger"}">
                ${p.status === "ready" ? "Running · Ready" : p.status === "unready" ? "Readiness FAIL" : p.status === "creating" ? "ContainerCreating" : "Terminating"}
              </span>
            </div>
            <div class="dk-pod-name">${esc(p.id)}</div>
            <div class="dk-pod-actions">
              ${
                p.status === "ready" || p.status === "unready"
                  ? `
                <button type="button" class="dk-mini-btn" data-pod-probe="${esc(p.id)}" data-variant="warning">
                  ${p.status === "ready" ? "Simuler Panne Readiness" : "Rétablir Readiness"}
                </button>
                <button type="button" class="dk-mini-btn" data-pod-kill="${esc(p.id)}" data-variant="danger">
                  Kill Pod
                </button>`
                  : '<span class="lx-metric-sub">Transition ReplicaSet en cours…</span>'
              }
            </div>
          </div>`
          )
          .join("")}
      </div>

      <div class="lx-console" data-testid="k8s-events">
        ${state.events
          .map(
            (ev, idx) =>
              `<div class="lx-console-line" data-stream="${ev.includes("Chaos") || ev.includes("Kill") ? "danger" : ev.includes("Readiness") ? "warn" : idx === 0 ? "ok" : "muted"}">${esc(ev)}</div>`
          )
          .join("")}
      </div>
    `;

    applyDynamicBars(root);
  }

  function killPodById(podId) {
    const idx = state.pods.findIndex((p) => p.id === podId);
    if (idx === -1) return;
    const victim = state.pods[idx];
    victim.status = "terminating";
    const replacementId = `webapp-${victim.track}-${nextSuffix()}`;
    state.pods.push({ id: replacementId, track: victim.track, status: "creating" });
    pushEvent(
      `[Chaos Monkey] Pod ${victim.id} détruit ! Le ReplicaSet détecte Observé < Désiré et crée immédiatement ${replacementId} (ContainerCreating).`
    );
  }

  function finishReconcile() {
    let changed = false;
    state.pods = state.pods.filter((p) => {
      if (p.status === "terminating") {
        changed = true;
        return false;
      }
      return true;
    });
    state.pods.forEach((p) => {
      if (p.status === "creating") {
        p.status = "ready";
        changed = true;
      }
    });
    if (changed) {
      pushEvent("[Reconciliation Loop] Nouveaux Pods passés à Ready et réintégrés aux Endpoints du Service !");
    } else {
      pushEvent("[Reconciliation Loop] Cluster déjà convergent : État Observé == État Désiré.");
    }
  }

  root.addEventListener("click", (e) => {
    const killBtn = e.target.closest("[data-pod-kill]");
    if (killBtn) {
      killPodById(killBtn.dataset.podKill);
      render();
      return;
    }
    const probeBtn = e.target.closest("[data-pod-probe]");
    if (probeBtn) {
      const pod = state.pods.find((p) => p.id === probeBtn.dataset.podProbe);
      if (pod) {
        pod.status = pod.status === "ready" ? "unready" : "ready";
        pushEvent(
          pod.status === "unready"
            ? `[ReadinessProbe] ${pod.id} échoue HTTP /healthz → retiré du LoadBalancer SANS tuer le Pod !`
            : `[ReadinessProbe] ${pod.id} de nouveau sain → réintégré aux Endpoints.`
        );
        render();
      }
      return;
    }
    const chaosBtn = e.target.closest("[data-chaos]");
    if (chaosBtn) {
      const act = chaosBtn.dataset.chaos;
      if (act === "kill-random") {
        const alive = state.pods.filter((p) => p.status === "ready" || p.status === "unready");
        if (alive.length > 0) killPodById(alive[0].id);
      } else if (act === "reconcile") {
        finishReconcile();
      } else if (act === "promote-v2") {
        state.desiredV1 = 0;
        state.desiredV2 = 5;
        state.pods = state.pods.filter((p) => p.status !== "terminating");
        syncDesiredCount("v1", 0);
        syncDesiredCount("v2", 5);
        pushEvent("[Canary Promotion] Bascule 100% du trafic sur webapp-v2 (5 réplicas Ready).");
      } else if (act === "rollback-v1") {
        state.desiredV1 = 4;
        state.desiredV2 = 0;
        state.pods = state.pods.filter((p) => p.status !== "terminating");
        syncDesiredCount("v2", 0);
        syncDesiredCount("v1", 4);
        pushEvent("[Rollback] Canary v2 coupé instantanément : 100% du trafic restauré sur webapp-v1.");
      }
      render();
    }
  });

  root.addEventListener("input", (e) => {
    const track = e.target.dataset.scaleTrack;
    if (track === "v1" || track === "v2") {
      const val = Number(e.target.value);
      if (track === "v1") state.desiredV1 = val;
      else state.desiredV2 = val;
      syncDesiredCount(track, val);
      render();
    }
  });

  render();
  return { root };
}

// ==========================================================================
// 10. CONSTRUCTEUR & AUDITEUR DE COMMANDES CLI (DOCKER / COMPOSE / KUBECTL)
// ==========================================================================

export function createDockerKubectlBuilderSimulator(container) {
  const target = resolveTarget(container);
  if (!target) return null;
  target.innerHTML = "";

  const state = {
    mode: "docker-run",
    detached: true,
    rmOnExit: false,
    nonRoot: true,
    memLimit: true,
    localBind: true,
    namedVol: true,
    pinnedTag: true,
    privileged: false,
    k8sAction: "scale"
  };

  const root = document.createElement("div");
  root.className = "lx-sim dk-sim";
  root.dataset.sim = "cli-builder";
  target.appendChild(root);

  function buildCommand() {
    const warnings = [];
    if (state.mode === "docker-run") {
      const parts = ["docker run"];
      if (state.detached) parts.push("-d");
      if (state.rmOnExit) parts.push("--rm");
      parts.push("--name api-prod");
      if (state.nonRoot) parts.push("--user 10001:10001");
      else warnings.push("Exécution en root (UID 0) dans le conteneur : préférez --user 10001:10001.");
      if (state.memLimit) parts.push("--memory 256m --cpus 1.0");
      else warnings.push("Aucune limite cgroup (--memory / --cpus) : risque de déni de service hôte (noisy neighbor).");
      if (state.localBind) parts.push("-p 127.0.0.1:8080:8080");
      else {
        parts.push("-p 8080:8080");
        warnings.push("Port publié sur 0.0.0.0:8080 (toutes interfaces réseau) au lieu de 127.0.0.1.");
      }
      if (state.namedVol) parts.push("-v api_data:/var/lib/api");
      if (state.privileged) {
        parts.push("--privileged");
        warnings.push("DANGER CRITIQUE : --privileged désactive toute l'isolation namespaces/capabilities/cgroups !");
      }
      parts.push(state.pinnedTag ? "ghcr.io/aptispace/api:1.4.2-alpine" : "ghcr.io/aptispace/api:latest");
      if (!state.pinnedTag) warnings.push("Tag mutable :latest : non reproductible, épinglez une version sémantique ou un digest.");
      return { cmd: parts.join(" \\\n  "), warnings };
    }

    if (state.mode === "docker-compose") {
      const cmd = `docker compose -f compose.yaml ${state.nonRoot ? "--profile prod " : ""}up -d --build --remove-orphans`;
      return {
        cmd,
        warnings: state.pinnedTag ? [] : ["Vérifiez que toutes les directives image: de compose.yaml épinglent une version précise."]
      };
    }

    const kMap = {
      scale: "kubectl scale deployment/webapp --replicas=5 -n prod",
      rollout: "kubectl rollout status deployment/webapp -n prod && kubectl rollout undo deployment/webapp -n prod",
      debug: "kubectl logs -f -l app=webapp --tail=50 -n prod",
      apply: "kubectl apply -f k8s/ --dry-run=server && kubectl apply -f k8s/"
    };
    return { cmd: kMap[state.k8sAction] || kMap.scale, warnings: [] };
  }

  function render() {
    const res = buildCommand();

    root.innerHTML = `
      <div class="lx-toolbar">
        <span class="lx-toolbar-label">Famille CLI :</span>
        <button type="button" class="lx-btn ${state.mode === "docker-run" ? "is-active" : ""}" data-cli-mode="docker-run">
          <i class="bi bi-box-seam"></i> docker run (Durci)
        </button>
        <button type="button" class="lx-btn ${state.mode === "docker-compose" ? "is-active" : ""}" data-cli-mode="docker-compose" data-variant="cyan">
          <i class="bi bi-boxes"></i> docker compose V2
        </button>
        <button type="button" class="lx-btn ${state.mode === "kubectl" ? "is-active" : ""}" data-cli-mode="kubectl" data-variant="success">
          <i class="bi bi-diagram-3"></i> kubectl (Kubernetes)
        </button>
      </div>

      ${
        state.mode === "kubectl"
          ? `
        <div class="lx-toolbar">
          <span class="lx-toolbar-label">Opération Kubernetes :</span>
          <button type="button" class="lx-btn ${state.k8sAction === "scale" ? "is-active" : ""}" data-k8s-act="scale">Scaling Horizontal</button>
          <button type="button" class="lx-btn ${state.k8sAction === "apply" ? "is-active" : ""}" data-k8s-act="apply">Validation &amp; Apply</button>
          <button type="button" class="lx-btn ${state.k8sAction === "rollout" ? "is-active" : ""}" data-k8s-act="rollout">Rollout &amp; Undo</button>
          <button type="button" class="lx-btn ${state.k8sAction === "debug" ? "is-active" : ""}" data-k8s-act="debug">Logs par Label</button>
        </div>`
          : `
        <div class="lx-controls">
          <div class="lx-control-group">
            <div class="lx-control-head"><span>Drapeaux d'Exécution &amp; Sécurité</span></div>
            <div class="lx-check-row">
              <label class="lx-check-pill ${state.detached ? "is-checked" : ""}">
                <input type="checkbox" data-cli-chk="detached" ${state.detached ? "checked" : ""}> -d (arrière-plan)
              </label>
              <label class="lx-check-pill ${state.rmOnExit ? "is-checked" : ""}">
                <input type="checkbox" data-cli-chk="rmOnExit" ${state.rmOnExit ? "checked" : ""}> --rm (éphémère)
              </label>
              <label class="lx-check-pill ${state.nonRoot ? "is-checked" : ""}">
                <input type="checkbox" data-cli-chk="nonRoot" ${state.nonRoot ? "checked" : ""}> --user 10001
              </label>
              <label class="lx-check-pill ${state.memLimit ? "is-checked" : ""}">
                <input type="checkbox" data-cli-chk="memLimit" ${state.memLimit ? "checked" : ""}> --memory 256m
              </label>
              <label class="lx-check-pill ${state.localBind ? "is-checked" : ""}">
                <input type="checkbox" data-cli-chk="localBind" ${state.localBind ? "checked" : ""}> Bind 127.0.0.1
              </label>
              <label class="lx-check-pill ${state.namedVol ? "is-checked" : ""}">
                <input type="checkbox" data-cli-chk="namedVol" ${state.namedVol ? "checked" : ""}> Volume nommé
              </label>
              <label class="lx-check-pill ${state.pinnedTag ? "is-checked" : ""}">
                <input type="checkbox" data-cli-chk="pinnedTag" ${state.pinnedTag ? "checked" : ""}> Version épinglée
              </label>
              <label class="lx-check-pill ${state.privileged ? "is-checked" : ""}">
                <input type="checkbox" data-cli-chk="privileged" ${state.privileged ? "checked" : ""}> --privileged (Danger)
              </label>
            </div>
          </div>
        </div>`
      }

      <div class="lx-console" data-testid="cli-builder-output">
        <div class="lx-console-line" data-stream="prompt">$ ${esc(res.cmd)}</div>
      </div>

      <div class="lx-card" data-state="${res.warnings.length === 0 ? "ok" : state.privileged ? "danger" : "warn"}">
        <div class="lx-card-head">
          <span class="lx-card-title"><i class="bi bi-shield-check"></i> Audit de Production &amp; Garde-Fou</span>
          <span class="lx-pill" data-tone="${res.warnings.length === 0 ? "ok" : state.privileged ? "danger" : "warn"}" data-testid="cli-audit-badge">
            ${res.warnings.length === 0 ? "Conforme Production" : `${res.warnings.length} alerte(s) sécurité`}
          </span>
        </div>
        <div class="lx-card-body">
          ${
            res.warnings.length === 0
              ? "Commande reproductible, bornée en ressources cgroups et exécutée sans privilèges superflus."
              : res.warnings.map((w) => `<div>• ${esc(w)}</div>`).join("")
          }
        </div>
      </div>
    `;
  }

  root.addEventListener("click", (e) => {
    const mBtn = e.target.closest("[data-cli-mode]");
    if (mBtn) {
      state.mode = mBtn.dataset.cliMode;
      render();
      return;
    }
    const kBtn = e.target.closest("[data-k8s-act]");
    if (kBtn) {
      state.k8sAction = kBtn.dataset.k8sAct;
      render();
    }
  });

  root.addEventListener("change", (e) => {
    const k = e.target.dataset.cliChk;
    if (k && k in state) {
      state[k] = e.target.checked;
      render();
    }
  });

  render();
  return { root };
}
