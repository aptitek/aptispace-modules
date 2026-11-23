// =============================================================================
// course-curriculum-data.js — Chargeur & Indexeur Dynamique du Graphe de Cours
// ZÉRO donnée de cours codée en dur en JS : l'unique source de vérité (SSOT)
// réside dans le frontmatter YAML des fichiers `.qmd`, compilée par le filtre
// Lua `_extensions/aptitek/curriculum/curriculum.lua` lors de `quarto render`.
// =============================================================================

export const ROOT_COURSE_ID = "informatique/histoire";

export const DOMAIN_BRANCHES = {
  informatique: {
    key: "informatique",
    label: "Bases de l'Informatique",
    shortLabel: "Socle Info",
    tone: "red",
    sectorDeg: 0,
    icon: "bi-pc-display"
  },
  architecture: {
    key: "architecture",
    label: "Architecture Matérielle",
    shortLabel: "Matériel",
    tone: "red",
    sectorDeg: -65,
    icon: "bi-cpu"
  },
  linux: {
    key: "linux",
    label: "Système GNU/Linux & Bash",
    shortLabel: "Linux",
    tone: "cyan",
    sectorDeg: -55,
    icon: "bi-terminal"
  },
  docker: {
    key: "docker",
    label: "Docker & Conteneurisation",
    shortLabel: "Docker",
    tone: "orange",
    sectorDeg: -15,
    icon: "bi-box-seam"
  },
  infra: {
    key: "infra",
    label: "Infrastructure & CI/CD",
    shortLabel: "CI/CD",
    tone: "orange",
    sectorDeg: 5,
    icon: "bi-rocket-takeoff"
  },
  "developpement/programation-objet": {
    key: "developpement/programation-objet",
    label: "Programmation & POO (Python)",
    shortLabel: "Python & POO",
    tone: "violet",
    sectorDeg: 40,
    icon: "bi-braces"
  },
  "ui-ux": {
    key: "ui-ux",
    label: "UI/UX Design & Design System",
    shortLabel: "UI/UX",
    tone: "blue",
    sectorDeg: 82,
    icon: "bi-palette"
  },
  "developpement/django": {
    key: "developpement/django",
    label: "Framework Web Django",
    shortLabel: "Django",
    tone: "violet",
    sectorDeg: 55,
    icon: "bi-globe2"
  },
  maths: {
    key: "maths",
    label: "Mathématiques & Statistiques",
    shortLabel: "Stats",
    tone: "green",
    sectorDeg: 125,
    icon: "bi-calculator"
  },
  datascience: {
    key: "datascience",
    label: "Science des Données & Jupyter",
    shortLabel: "Data Science",
    tone: "green",
    sectorDeg: 140,
    icon: "bi-bar-chart-line"
  },
  ml: {
    key: "ml",
    label: "Machine Learning",
    shortLabel: "ML",
    tone: "green",
    sectorDeg: 165,
    icon: "bi-sliders"
  },
  llm: {
    key: "llm",
    label: "LLM, Deep Learning & Agents IA",
    shortLabel: "LLM & Agents",
    tone: "magenta",
    sectorDeg: -162,
    icon: "bi-stars"
  },
  "outils/ia": {
    key: "outils/ia",
    label: "Outils & Écosystème IA",
    shortLabel: "Outils IA",
    tone: "magenta",
    sectorDeg: -145,
    icon: "bi-tools"
  },
  bigdata: {
    key: "bigdata",
    label: "Big Data & Systèmes Distribués",
    shortLabel: "Big Data",
    tone: "orange",
    sectorDeg: -115,
    icon: "bi-hdd-network"
  },
  recherche: {
    key: "recherche",
    label: "Recherche & Méthodologie",
    shortLabel: "Recherche",
    tone: "yellow",
    sectorDeg: 105,
    icon: "bi-journal-bookmark"
  },
  projets: {
    key: "projets",
    label: "Projets Intégrateurs",
    shortLabel: "Projets",
    tone: "yellow",
    sectorDeg: 22,
    icon: "bi-kanban"
  }
};

function extractDomainKey(courseId) {
  const parts = String(courseId || "").split("/");
  parts.pop();
  return parts.join("/");
}

export function normalizeBiClass(rawIcon, fallback = "bi-journal-text") {
  const clean = String(rawIcon || "").trim();
  if (!clean) return fallback;
  if (clean.startsWith("bi-")) return clean;
  if (/^[a-z0-9-]+$/i.test(clean)) return `bi-${clean}`;
  return fallback;
}

export function renderCourseIconBadge(iconName, tone = "cyan", sizeClass = "") {
  const biClass = normalizeBiClass(iconName);
  const safeTone = String(tone || "cyan").replace(/[^a-z-]/g, "") || "cyan";
  const cls = ["apt-course-icon", sizeClass].filter(Boolean).join(" ");
  return `<span class="${cls}" data-tone="${safeTone}"><i class="bi ${biClass}" aria-hidden="true"></i></span>`;
}

export function normalizeCourseId(rawHrefOrPath) {
  if (!rawHrefOrPath) return "";
  let decoded = String(rawHrefOrPath);
  try {
    decoded = decodeURIComponent(decoded);
  } catch (_err) {
    // Keep raw string if malformed % sequence
  }
  return decoded
    .replace(/^https?:\/\/[^/]+/i, "")
    .replace(/[?#].*$/, "")
    .replace(/^[./]+/, "")
    .replace(/\.(html|qmd)$/i, "")
    .replace(/\/+$/, "")
    .trim();
}

export function buildCurriculumIndex(rawList) {
  const sorted = [...(rawList || [])].sort(
    (a, b) => (Number(a.order) || 999) - (Number(b.order) || 999) || String(a.id).localeCompare(String(b.id))
  );
  const byId = new Map();

  sorted.forEach((entry, idx) => {
    const id = normalizeCourseId(entry.id);
    const domainKey = extractDomainKey(id);
    const branch = DOMAIN_BRANCHES[domainKey] || DOMAIN_BRANCHES.informatique;
    const icon = normalizeBiClass(entry.icon, branch.icon);
    const iconTone = entry.iconTone || branch.tone;
    byId.set(id, {
      id,
      order: Number(entry.order) || idx + 1,
      step: entry.step || branch.shortLabel,
      ring: Number.isFinite(Number(entry.ring)) ? Number(entry.ring) : 3,
      title: entry.title || id,
      description: entry.description || "",
      icon,
      iconTone,
      domainKey,
      branch,
      href: `/${id}.html`,
      prevId: idx > 0 ? normalizeCourseId(sorted[idx - 1].id) : null,
      nextId: idx < sorted.length - 1 ? normalizeCourseId(sorted[idx + 1].id) : null,
      domainPrevId: null,
      domainNextId: null,
      prereqs: Array.isArray(entry.prereqs) ? entry.prereqs.map(normalizeCourseId).filter(Boolean) : [],
      unlocks: [],
      adjacentMap: new Map(),
      rawAdjacent: Array.isArray(entry.adjacent) ? entry.adjacent : []
    });
  });

  // Calcul domainPrevId / domainNextId à l'intérieur de chaque dossier
  const byDomain = new Map();
  sorted.forEach(entry => {
    const node = byId.get(normalizeCourseId(entry.id));
    if (!node) return;
    if (!byDomain.has(node.domainKey)) byDomain.set(node.domainKey, []);
    byDomain.get(node.domainKey).push(node);
  });
  byDomain.forEach(group => {
    group.forEach((node, i) => {
      node.domainPrevId = i > 0 ? group[i - 1].id : null;
      node.domainNextId = i < group.length - 1 ? group[i + 1].id : null;
    });
  });

  // Inversion automatique des prérequis -> unlocks & symétrisation des ponts adjacents
  byId.forEach(node => {
    node.prereqs = node.prereqs.filter(pid => byId.has(pid) && pid !== node.id);
    node.prereqs.forEach(preId => {
      const parent = byId.get(preId);
      if (parent && !parent.unlocks.includes(node.id)) {
        parent.unlocks.push(node.id);
      }
    });

    node.rawAdjacent.forEach(adj => {
      const aid = normalizeCourseId(adj?.id);
      if (!aid || !byId.has(aid) || aid === node.id) return;
      const why = String(adj?.why || "");
      if (!node.adjacentMap.has(aid)) {
        node.adjacentMap.set(aid, why);
      }
      const peer = byId.get(aid);
      if (peer && !peer.adjacentMap.has(node.id)) {
        peer.adjacentMap.set(node.id, why);
      }
    });
  });

  const nodes = [];
  byId.forEach(node => {
    node.unlocks.sort((a, b) => byId.get(a).order - byId.get(b).order);
    const verticalSet = new Set([...node.prereqs, ...node.unlocks]);
    node.adjacent = Array.from(node.adjacentMap.entries())
      .filter(([id]) => !verticalSet.has(id))
      .map(([id, why]) => ({ id, why }))
      .sort((a, b) => byId.get(a.id).order - byId.get(b.id).order);
    delete node.adjacentMap;
    delete node.rawAdjacent;
    nodes.push(node);
  });

  return { nodes, byId };
}

let cachedCurriculum = null;
let pendingPromise = null;

/**
 * Charge le référentiel compilé depuis les `.qmd` :
 * - Lecture synchrone immédiate via `#aptitek-curriculum-ssot` sur `index.html`
 * - Sinon requête légère vers `${rootOffset}curriculum-graph.json` sur les pages de cours
 */
export async function loadCurriculum() {
  if (cachedCurriculum) return cachedCurriculum;
  if (typeof document === "undefined") {
    return buildCurriculumIndex([]);
  }

  const inlineEl = document.getElementById("aptitek-curriculum-ssot");
  if (inlineEl && inlineEl.textContent.trim()) {
    try {
      const raw = JSON.parse(inlineEl.textContent);
      cachedCurriculum = buildCurriculumIndex(raw);
      return cachedCurriculum;
    } catch (err) {
      console.warn("Failed to parse inline curriculum SSOT JSON:", err);
    }
  }

  if (!pendingPromise) {
    const offsetMeta = document.querySelector('meta[name="aptitek-root-offset"]');
    const rootOffset = offsetMeta ? offsetMeta.getAttribute("content") || "./" : "/";
    const jsonUrl = `${rootOffset}curriculum-graph.json`;
    pendingPromise = fetch(jsonUrl)
      .then(res => (res.ok ? res.json() : []))
      .then(raw => {
        cachedCurriculum = buildCurriculumIndex(raw);
        return cachedCurriculum;
      })
      .catch(() => {
        cachedCurriculum = buildCurriculumIndex([]);
        return cachedCurriculum;
      });
  }

  return pendingPromise;
}

export function getCachedCurriculum() {
  if (cachedCurriculum) return cachedCurriculum;
  if (typeof document !== "undefined") {
    const inlineEl = document.getElementById("aptitek-curriculum-ssot");
    if (inlineEl && inlineEl.textContent.trim()) {
      try {
        cachedCurriculum = buildCurriculumIndex(JSON.parse(inlineEl.textContent));
        return cachedCurriculum;
      } catch (_err) {
        // Fallback below
      }
    }
  }
  return null;
}
