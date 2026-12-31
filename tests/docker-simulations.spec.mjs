import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { test, expect } = require("@playwright/test");

function attachConsoleErrorGuard(page) {
  const errors = [];
  page.on("pageerror", (err) => {
    errors.push(`PageError: ${err.message}`);
  });
  page.on("console", (msg) => {
    if (msg.type() === "error") {
      const txt = msg.text();
      // Ignore external CDN offline warnings if running without internet
      if (!txt.includes("cdn.plot.ly") && !txt.includes("ERR_NAME_NOT_RESOLVED")) {
        errors.push(`ConsoleError: ${txt}`);
      }
    }
  });
  return errors;
}

test.describe("Aptispace Docker & Kubernetes Interactive Simulators (E2E)", () => {
  test("1. Fondations & Architecture OCI (docker/conteneurs.html)", async ({ page }) => {
    const errors = attachConsoleErrorGuard(page);
    await page.goto("/docker/conteneurs.html");

    const sim = page.locator('[data-sim="container-isolation"]');
    await expect(sim).toBeVisible();
    await expect(sim.getByTestId("iso-ram")).toHaveText("185 Mo");

    await sim.locator('[data-arch="vm"]').click();
    await expect(sim.getByTestId("iso-ram")).toHaveText("4608 Mo");

    await sim.locator('[data-arch="rootless"]').click();
    await expect(sim.getByTestId("iso-ram")).toHaveText("192 Mo");

    // Step through OCI sequence & test cache bypass
    await sim.locator('[data-oci-step="2"]').click();
    await expect(sim.getByTestId("iso-console")).toContainText("Pulling manifest");

    await sim.locator("[data-toggle-cache]").check();
    await expect(sim.getByTestId("iso-console")).toContainText("aucun trafic réseau vers Docker Hub");

    await sim.locator('[data-oci-step="4"]').click();
    await expect(sim.getByTestId("iso-console")).toContainText("UID hôte 165536");

    expect(errors).toEqual([]);
  });

  test("2. Cycle de Vie & Enquête Forensique Le Cluedocker 6/6 (docker/cycle.html)", async ({ page }) => {
    const errors = attachConsoleErrorGuard(page);
    await page.goto("/docker/cycle.html");

    const sim = page.locator('[data-sim="cluedocker-forensics"]');
    await expect(sim).toBeVisible();
    await expect(sim.getByTestId("cluedocker-score")).toContainText("0 / 6");

    // Test diagnostic tools on agent-dormant + wrong guess first
    await sim.locator('[data-tool="logs"]').click();
    await expect(sim.getByTestId("cluedocker-console")).toContainText("MODE_PRODUCTION absente");

    await sim.locator('[data-verdict="oom-killed"]').click();
    await expect(sim.locator('[data-verdict="oom-killed"]')).toHaveAttribute("data-result", "wrong");

    const solutions = [
      ["agent-dormant", "missing-env"],
      ["faux-depart", "bg-pid1"],
      ["glouton", "oom-killed"],
      ["perfectionniste", "set-e-grep"],
      ["sans-papier", "perm-nonroot"],
      ["traitre", "hidden-cron"]
    ];

    for (const [suspectId, verdictId] of solutions) {
      await sim.locator(`[data-suspect="${suspectId}"]`).click();
      await sim.locator('[data-tool="inspect"]').click();
      await sim.locator(`[data-verdict="${verdictId}"]`).click();
      await expect(sim.getByTestId("cluedocker-explanation")).toBeVisible();
    }

    await expect(sim.getByTestId("cluedocker-score")).toContainText("6 / 6");
    expect(errors).toEqual([]);
  });

  test("3. Dockerfile BuildKit Cache, .dockerignore & Multi-Stage (docker/dockerfile.html)", async ({ page }) => {
    const errors = attachConsoleErrorGuard(page);
    await page.goto("/docker/dockerfile.html");

    const sim = page.locator('[data-sim="dockerfile-build"]');
    await expect(sim).toBeVisible();

    // Naive order without .dockerignore rebuilds dependencies slowly
    await expect(sim.getByTestId("df-context-size")).toHaveText("318.40 Mo");

    // Switch to Multi-Stage + Optimized cache + .dockerignore + non-root
    await sim.locator('[data-strat="multistage"]').click();
    await sim.locator('[data-order="optimized"]').click();
    await sim.locator('[data-chk="dockerignore"]').check();
    await sim.locator('[data-chk="nonroot"]').check();
    await sim.locator('[data-event="edit-code"]').click();

    await expect(sim.getByTestId("df-image-size")).toHaveText("14.2 Mo");
    await expect(sim.getByTestId("df-context-size")).toHaveText("0.12 Mo");
    await expect(sim.getByTestId("df-sec-score")).toHaveText("100 / 100");
    await expect(sim.getByTestId("df-build-time")).toHaveText("4.0 s");

    expect(errors).toEqual([]);
  });

  test("4. OverlayFS Copy-on-Write & Persistance Volumes (docker/volumes.html)", async ({ page }) => {
    const errors = attachConsoleErrorGuard(page);
    await page.goto("/docker/volumes.html");

    const sim = page.locator('[data-sim="overlay-persistence"]');
    await expect(sim).toBeVisible();
    await expect(sim.getByTestId("ovl-db-status")).toContainText("INTACTE");

    // Ephemeral container destroyed -> data lost!
    await sim.locator('[data-life="recreate"]').click();
    await expect(sim.getByTestId("ovl-db-status")).toContainText("DÉTRUITE");

    // Switch to Named Volume -> survives container destruction!
    await sim.locator('[data-db-mount="named"]').click();
    await sim.locator('[data-life="recreate"]').click();
    await expect(sim.getByTestId("ovl-db-status")).toContainText("INTACTE");

    expect(errors).toEqual([]);
  });

  test("5. Réseaux Docker, NAT iptables & DNS 127.0.0.11 (docker/reseaux.html)", async ({ page }) => {
    const errors = attachConsoleErrorGuard(page);
    await page.goto("/docker/reseaux.html");

    const sim = page.locator('[data-sim="docker-network"]');
    await expect(sim).toBeVisible();
    await expect(sim.getByTestId("net-verdict")).toContainText("127.0.0.11");

    // Default bridge fails container-name DNS lookup
    await sim.locator('[data-driver="default-bridge"]').click();
    await expect(sim.getByTestId("net-verdict")).toContainText("ÉCHEC DNS");

    // Exposing PostgreSQL 5432 triggers critical security failure on external audit
    await sim.locator('[data-driver="custom-bridge"]').click();
    await sim.locator('[data-db-pub="exposed"]').click();
    await sim.locator('[data-probe="ext-db"]').click();
    await expect(sim.getByTestId("net-verdict")).toContainText("FAILLE CRITIQUE");

    expect(errors).toEqual([]);
  });

  test("6. The Broken Stack — Débogueur Docker Compose V2 (docker/compose.html)", async ({ page }) => {
    const errors = attachConsoleErrorGuard(page);
    await page.goto("/docker/compose.html");

    const sim = page.locator('[data-sim="broken-compose"]');
    await expect(sim).toBeVisible();
    await expect(sim.getByTestId("compose-state")).toHaveText("DEGRADED / FAILED");

    await sim.locator("[data-fix-all]").click();
    await expect(sim.getByTestId("compose-state")).toHaveText("HEALTHY");
    await expect(sim.getByTestId("compose-score")).toContainText("YAML Valide");

    await sim.locator("[data-compose-scale]").fill("4");
    await sim.locator("[data-compose-profile]").check();
    await expect(sim.getByTestId("compose-replicas-val")).toHaveText("4 réplica(s)");
    await expect(sim.getByTestId("compose-console")).toContainText("stack-adminer-1");
    await expect(sim.getByTestId("compose-console")).toContainText("4 instance(s) Web");

    expect(errors).toEqual([]);
  });

  test("7. Reverse Proxy Caddy & Matrice Zero-Trust 4 Réseaux (docker/reverse-proxy-zerotrust.html)", async ({ page }) => {
    const errors = attachConsoleErrorGuard(page);
    await page.goto("/docker/reverse-proxy-zerotrust.html");

    const sim = page.locator('[data-sim="zerotrust-proxy"]');
    await expect(sim).toBeVisible();
    await expect(sim.getByTestId("zt-verdict")).toContainText("HTTP 200 OK");

    await sim.locator('[data-zt-scen="attack-admin"]').click();
    await expect(sim.getByTestId("zt-verdict")).toContainText("ATTAQUE BLOQUÉE");

    // Disable Tailscale split -> public admin intrusion!
    await sim.locator('[data-zt-chk="splitAdmin"]').uncheck();
    await expect(sim.getByTestId("zt-verdict")).toContainText("INTRUSION CRITIQUE");

    await sim.locator('[data-zt-scen="attack-db"]').click();
    await expect(sim.getByTestId("zt-verdict")).toContainText("BLOQUÉS");

    expect(errors).toEqual([]);
  });

  test("8. Pierre de Rosette Compose ↔ Kubernetes & Piège SPA (docker/kubernetes-architecture.html)", async ({ page }) => {
    const errors = attachConsoleErrorGuard(page);
    await page.goto("/docker/kubernetes-architecture.html");

    const sim = page.locator('[data-sim="k8s-rosetta"]');
    await expect(sim).toBeVisible();

    for (const key of ["service", "config", "storage", "ingress", "deployment"]) {
      await sim.locator(`[data-rosetta="${key}"]`).click();
      await expect(sim.getByTestId("rosetta-k8s-yaml")).toContainText("apiVersion:");
    }

    await sim.locator('[data-sel-match="false"]').click();
    await expect(sim.getByTestId("rosetta-console")).toContainText("ERREUR 503");

    await sim.locator('[data-spa-mode="spa-internal-dns"]').click();
    await expect(sim.getByTestId("rosetta-console")).toContainText("ERR_NAME_NOT_RESOLVED");

    expect(errors).toEqual([]);
  });

  test("9. Kubernetes Auto-Guérison, Chaos Monkey & Canary 80/20 (docker/kubernetes-deploiement-resilience.html)", async ({ page }) => {
    const errors = attachConsoleErrorGuard(page);
    await page.goto("/docker/kubernetes-deploiement-resilience.html");

    const sim = page.locator('[data-sim="k8s-chaos-canary"]');
    await expect(sim).toBeVisible();
    await expect(sim.getByTestId("k8s-split-label")).toContainText("v1 : 80% · v2 Canary : 20%");

    // Failing ReadinessProbe detaches Pod from LoadBalancer without killing it (3 v1 + 1 v2 = 75% / 25%)
    await sim.locator('[data-pod-probe="webapp-v1-7d4a1"]').click();
    await expect(sim.getByTestId("k8s-split-label")).toContainText("v1 : 75% · v2 Canary : 25%");
    await sim.locator('[data-pod-probe="webapp-v1-7d4a1"]').click();
    await expect(sim.getByTestId("k8s-split-label")).toContainText("v1 : 80% · v2 Canary : 20%");

    // Unleash Chaos Monkey then reconcile
    await sim.locator('[data-chaos="kill-random"]').click();
    await expect(sim.locator('[data-pod-state="terminating"]')).toHaveCount(1);
    await expect(sim.locator('[data-pod-state="creating"]')).toHaveCount(1);

    await sim.locator('[data-chaos="reconcile"]').click();
    await expect(sim.locator('[data-pod-state="terminating"]')).toHaveCount(0);
    await expect(sim.locator('[data-pod-state="creating"]')).toHaveCount(0);
    await expect(sim.getByTestId("k8s-split-label")).toContainText("v1 : 80% · v2 Canary : 20%");

    // Promote Canary v2 to 100%, then emergency rollback to v1 100%
    await sim.locator('[data-chaos="promote-v2"]').click();
    await expect(sim.getByTestId("k8s-split-label")).toContainText("v1 : 0% · v2 Canary : 100%");

    await sim.locator('[data-chaos="rollback-v1"]').click();
    await expect(sim.getByTestId("k8s-split-label")).toContainText("v1 : 100% · v2 Canary : 0%");

    expect(errors).toEqual([]);
  });

  test("10. Aide-Mémoire, Constructeur CLI & Pages Ressources / Labs", async ({ page }) => {
    const errors = attachConsoleErrorGuard(page);
    await page.goto("/docker/cheatsheet.html");

    const sim = page.locator('[data-sim="cli-builder"]');
    await expect(sim).toBeVisible();
    await expect(sim.getByTestId("cli-audit-badge")).toHaveText("Conforme Production");

    await sim.locator('[data-cli-chk="privileged"]').check();
    await expect(sim.getByTestId("cli-audit-badge")).toContainText("alerte(s) sécurité");

    await sim.locator('[data-cli-mode="kubectl"]').click();
    await expect(sim.getByTestId("cli-builder-output")).toContainText("kubectl scale");

    for (const path of [
      "/docker/resources.html",
      "/projets/tp-docker-compose.html",
      "/projets/tp-kubernetes.html"
    ]) {
      await page.goto(path);
      await expect(page.locator("main")).toBeVisible();
    }

    expect(errors).toEqual([]);
  });
});
