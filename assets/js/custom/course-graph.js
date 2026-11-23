// =============================================================================
// course-graph.js — Graphe Force-Directed (« Buisson / Arbre ») & Navigation
// Alimenté à 100 % par les métadonnées YAML des fichiers `.qmd` (SSOT compilée
// par `_extensions/aptitek/curriculum/curriculum.lua`), avec icônes vectorielles
// Bootstrap Icons colorées selon les jetons Solarized (zéro emoji).
// =============================================================================

import { resolveCssValue } from "../core.js";
import { SOL_FALLBACKS, drawRoundedRect } from "../networks.js";
import {
  DOMAIN_BRANCHES,
  ROOT_COURSE_ID,
  getCachedCurriculum,
  loadCurriculum,
  normalizeBiClass,
  normalizeCourseId,
  renderCourseIconBadge
} from "./course-curriculum-data.js";

const TONE_CSS_VAR = {
  red: { fg: "var(--sol-red)", fallback: SOL_FALLBACKS.red },
  orange: { fg: "var(--sol-orange)", fallback: SOL_FALLBACKS.orange },
  yellow: { fg: "var(--sol-yellow)", fallback: SOL_FALLBACKS.yellow },
  green: { fg: "var(--sol-green)", fallback: SOL_FALLBACKS.green },
  cyan: { fg: "var(--sol-cyan)", fallback: SOL_FALLBACKS.cyan },
  blue: { fg: "var(--sol-blue)", fallback: SOL_FALLBACKS.blue },
  violet: { fg: "var(--sol-violet)", fallback: SOL_FALLBACKS.violet },
  magenta: { fg: "var(--sol-magenta)", fallback: SOL_FALLBACKS.magenta }
};

function resolveSolPalette() {
  const pick = (cssVar, fb) => resolveCssValue(cssVar) || fb;
  const tones = {};
  Object.entries(TONE_CSS_VAR).forEach(([k, v]) => {
    tones[k] = pick(v.fg, v.fallback);
  });
  return {
    bg: pick("var(--card-bg)", SOL_FALLBACKS.base3),
    surface: pick("var(--sol-base2)", SOL_FALLBACKS.base2),
    textStrong: pick("var(--sol-base02)", SOL_FALLBACKS.base02),
    text: pick("var(--sol-base00)", SOL_FALLBACKS.base00),
    muted: pick("var(--sol-base1)", SOL_FALLBACKS.base1),
    border: pick("var(--sol-base1)", SOL_FALLBACKS.base1),
    cardBg: pick("var(--sol-base3)", SOL_FALLBACKS.base3),
    tones
  };
}

function rgbaFromHex(hex, alpha) {
  const clean = String(hex || "").trim();
  if (clean.startsWith("rgb")) {
    const nums = clean.match(/[\d.]+/g);
    if (nums && nums.length >= 3) {
      return `rgba(${nums[0]}, ${nums[1]}, ${nums[2]}, ${alpha})`;
    }
  }
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(clean);
  if (!m) return clean;
  return `rgba(${parseInt(m[1], 16)}, ${parseInt(m[2], 16)}, ${parseInt(m[3], 16)}, ${alpha})`;
}

// Resolve Bootstrap Icon glyph dynamically from `bootstrap-icons.css` ::before
const biGlyphCache = new Map();
let biProbeHost = null;

function resolveBiGlyph(biClass) {
  const cls = normalizeBiClass(biClass);
  if (biGlyphCache.has(cls)) return biGlyphCache.get(cls);
  if (typeof document === "undefined") return "";

  if (!biProbeHost) {
    biProbeHost = document.createElement("span");
    biProbeHost.className = "cg-bi-glyph-probe";
    biProbeHost.setAttribute("aria-hidden", "true");
    document.body.appendChild(biProbeHost);
  }
  const iconEl = document.createElement("i");
  iconEl.className = `bi ${cls}`;
  biProbeHost.appendChild(iconEl);
  const rawContent = window.getComputedStyle(iconEl, "::before").content || "";
  biProbeHost.removeChild(iconEl);

  const glyph = rawContent && rawContent !== "none" && rawContent !== "normal"
    ? rawContent.replace(/^['"]|['"]$/g, "")
    : "";
  if (glyph) biGlyphCache.set(cls, glyph);
  return glyph;
}

function padOrder(n) {
  return `#${String(n).padStart(2, "0")}`;
}

function formatDomainStep(meta) {
  const short = meta.branch.shortLabel || "";
  const step = meta.step || "";
  if (!step) return short;
  if (!short || step.toLowerCase().includes(short.split(" ")[0].toLowerCase())) {
    return step;
  }
  return `${short} · ${step}`;
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function computeRelativePrefix(currentCourseId) {
  if (!currentCourseId) return "./";
  const slashCount = currentCourseId.split("/").length - 1;
  if (slashCount <= 0) return "./";
  return "../".repeat(slashCount);
}

function buildCourseHref(targetCourseId, relativePrefix = "./") {
  const encodedParts = targetCourseId.split("/").map(seg => encodeURIComponent(seg));
  return `${relativePrefix}${encodedParts.join("/")}.html`;
}

// =============================================================================
// 1. GRAPHE INTERACTIF FORCE-DIRECTED (« ARBRE / BUISSON ») DANS LE CATALOGUE
// =============================================================================

export async function initCourseGraph(
  containerOrSelector = "#catalog-course-graph",
  externalOptions = {}
) {
  if (typeof document === "undefined") return null;
  const host =
    typeof containerOrSelector === "string"
      ? document.querySelector(containerOrSelector)
      : containerOrSelector;
  if (!host || host.dataset.graphMounted === "true") return null;
  host.dataset.graphMounted = "true";

  const curriculum = getCachedCurriculum() || (await loadCurriculum());
  if (!curriculum || curriculum.nodes.length === 0) return null;

  // Build physics nodes with initial radial bush coordinates
  const ringGroups = new Map();
  curriculum.nodes.forEach(meta => {
    const key = `${meta.domainKey}:${meta.ring}`;
    if (!ringGroups.has(key)) ringGroups.set(key, []);
    ringGroups.get(key).push(meta.id);
  });

  const RING_RADII = [0, 118, 228, 342, 456, 568];

  const simNodes = curriculum.nodes.map(meta => {
    const siblings = ringGroups.get(`${meta.domainKey}:${meta.ring}`) || [meta.id];
    const sibIdx = siblings.indexOf(meta.id);
    const sibSpread = siblings.length > 1 ? (sibIdx - (siblings.length - 1) / 2) * 9.5 : 0;

    let baseDeg = meta.branch.sectorDeg + sibSpread;
    if (meta.domainKey === "informatique" && meta.ring === 1) {
      baseDeg = ((meta.order - 2) / 8) * 360 - 90;
    }

    const rad = (baseDeg * Math.PI) / 180;
    const targetR = meta.id === ROOT_COURSE_ID ? 0 : RING_RADII[Math.min(meta.ring, 5)];
    const tx = Math.cos(rad) * targetR;
    const ty = Math.sin(rad) * targetR;

    return {
      ...meta,
      x: tx,
      y: ty,
      vx: 0,
      vy: 0,
      targetX: tx,
      targetY: ty,
      dagX: (meta.ring - 2.5) * 215,
      dagY: (meta.branch.sectorDeg / 180) * 390 + sibSpread * 3.4,
      radius: meta.id === ROOT_COURSE_ID ? 22 : meta.ring === 1 ? 15 : 12.5,
      pinned: false
    };
  });

  const nodeById = new Map(simNodes.map(n => [n.id, n]));
  const rootId = nodeById.has(ROOT_COURSE_ID) ? ROOT_COURSE_ID : simNodes[0].id;

  // Build typed links: vertical, adjacent, sequential
  const verticalLinks = [];
  const adjacentLinks = [];
  const sequentialLinks = [];
  const seenAdj = new Set();

  simNodes.forEach(node => {
    node.prereqs.forEach(preId => {
      const src = nodeById.get(preId);
      if (src) verticalLinks.push({ source: src, target: node, kind: "vertical" });
    });
    node.adjacent.forEach(adj => {
      const pairKey = [node.id, adj.id].sort().join("<->");
      if (!seenAdj.has(pairKey)) {
        seenAdj.add(pairKey);
        const peer = nodeById.get(adj.id);
        if (peer) adjacentLinks.push({ source: node, target: peer, kind: "adjacent", why: adj.why });
      }
    });
    if (node.nextId && nodeById.has(node.nextId)) {
      sequentialLinks.push({ source: node, target: nodeById.get(node.nextId), kind: "sequential" });
    }
  });

  const state = {
    mode: "bush",
    selectedId: rootId,
    hoveredId: null,
    domainFilter: "",
    searchQuery: "",
    showVertical: true,
    showAdjacent: true,
    showSequential: false,
    alpha: 0.9,
    panX: 0,
    panY: 0,
    scale: 0.78
  };

  host.classList.add("cg-shell");
  host.innerHTML = `
    <div class="cg-toolbar">
      <div class="cg-toolbar-group cg-search-box">
        <i class="bi bi-search cg-search-icon" aria-hidden="true"></i>
        <input type="text" class="cg-search-input" placeholder="Chercher un cours dans le buisson…" aria-label="Rechercher un cours dans le graphe" />
        <button type="button" class="cg-search-clear d-none" aria-label="Effacer"><i class="bi bi-x-lg"></i></button>
      </div>

      <div class="cg-toolbar-group">
        <select class="apt-dt-filter cg-domain-select" aria-label="Filtrer par filière">
          <option value="">Toutes les filières (${simNodes.length})</option>
        </select>
      </div>

      <div class="cg-toolbar-group cg-mode-pills" role="group" aria-label="Mode de disposition physique">
        <button type="button" class="cg-pill-btn is-active" data-mode="bush" title="Arbre/buisson radial centré sur le socle Informatique">
          <i class="bi bi-flower1"></i><span>Buisson Radial</span>
        </button>
        <button type="button" class="cg-pill-btn" data-mode="free" title="Simulation force-directed pure sans couronnes radiales">
          <i class="bi bi-bounding-box-circles"></i><span>Force Libre</span>
        </button>
        <button type="button" class="cg-pill-btn" data-mode="dag" title="Alignement chronologique par strates de prérequis">
          <i class="bi bi-diagram-3"></i><span>Strates DAG</span>
        </button>
      </div>

      <div class="cg-toolbar-group cg-layer-pills" role="group" aria-label="Couches de liens affichées">
        <button type="button" class="cg-layer-btn is-active" data-layer="vertical" title="Afficher les dépendances verticales (Prérequis ↑ / Suites ↓)">
          <span class="cg-dot cg-dot-vertical"></span><span>Vertical (↑↓)</span>
        </button>
        <button type="button" class="cg-layer-btn is-active" data-layer="adjacent" title="Afficher les ponts transversaux / cours adjacents (↔)">
          <span class="cg-dot cg-dot-adjacent"></span><span>Transversal (↔)</span>
        </button>
        <button type="button" class="cg-layer-btn" data-layer="sequential" title="Afficher le fil chronologique global (#01 → #${simNodes.length})">
          <span class="cg-dot cg-dot-seq"></span><span>Fil #01→#${simNodes.length}</span>
        </button>
      </div>
    </div>

    <div class="cg-workspace">
      <div class="cg-stage">
        <canvas class="cg-canvas" aria-label="Graphe interactif des dépendances entre les cours"></canvas>
        <div class="cg-floating-controls">
          <button type="button" class="cg-ctrl-btn" data-act="zoom-in" title="Zoomer (+)"><i class="bi bi-plus-lg"></i></button>
          <button type="button" class="cg-ctrl-btn" data-act="zoom-out" title="Dézoomer (−)"><i class="bi bi-dash-lg"></i></button>
          <button type="button" class="cg-ctrl-btn" data-act="fit" title="Ajuster la vue d'ensemble"><i class="bi bi-fullscreen"></i></button>
          <button type="button" class="cg-ctrl-btn" data-act="root" title="Recentrer sur le cœur : Histoire de l'Informatique (#01)"><i class="bi bi-bullseye"></i></button>
          <button type="button" class="cg-ctrl-btn" data-act="reheat" title="Secouer / relancer la simulation physique"><i class="bi bi-lightning-charge"></i></button>
        </div>
        <div class="cg-stage-legend">
          <span><i class="cg-leg-line cg-leg-prereq"></i>Prérequis (↑)</span>
          <span><i class="cg-leg-line cg-leg-unlock"></i>Débloque (↓)</span>
          <span><i class="cg-leg-line cg-leg-adj"></i>Pont transversal (↔)</span>
          <span class="cg-leg-hint">Glisser un nœud · Molette pour zoomer · Clic pour inspecter · Double-clic pour ouvrir</span>
        </div>
      </div>

      <div class="cg-inspector" role="region" aria-label="Inspecteur du cours et de ses dépendances" aria-live="polite"></div>
    </div>
  `;

  const canvas = host.querySelector(".cg-canvas");
  const stageEl = host.querySelector(".cg-stage");
  const inspectorEl = host.querySelector(".cg-inspector");
  const searchInput = host.querySelector(".cg-search-input");
  const searchClear = host.querySelector(".cg-search-clear");
  const domainSelect = host.querySelector(".cg-domain-select");
  const ctx = canvas.getContext("2d");

  Object.values(DOMAIN_BRANCHES).forEach(b => {
    const count = simNodes.filter(n => n.domainKey === b.key).length;
    if (count === 0) return;
    const opt = document.createElement("option");
    opt.value = b.key;
    opt.textContent = `${b.label} (${count})`;
    domainSelect.appendChild(opt);
  });

  let dragNode = null;

  function stepPhysics(alpha) {
    const nCount = simNodes.length;

    for (let i = 0; i < nCount; i++) {
      const a = simNodes[i];
      for (let j = i + 1; j < nCount; j++) {
        const b = simNodes[j];
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        let distSq = dx * dx + dy * dy;
        if (distSq < 1) {
          dx = (i % 2 === 0 ? 1 : -1) * 0.5;
          dy = (j % 2 === 0 ? 1 : -1) * 0.5;
          distSq = 1;
        }
        const dist = Math.sqrt(distSq);

        if (dist < 260) {
          const repulse = ((a.id === rootId || b.id === rootId ? 980 : 520) * alpha) / distSq;
          const fx = (dx / dist) * repulse;
          const fy = (dy / dist) * repulse;
          if (!a.pinned && a !== dragNode) {
            a.vx -= fx;
            a.vy -= fy;
          }
          if (!b.pinned && b !== dragNode) {
            b.vx += fx;
            b.vy += fy;
          }
        }

        const minDist = a.radius + b.radius + 18;
        if (dist < minDist) {
          const push = (minDist - dist) * 0.32;
          const px = (dx / dist) * push;
          const py = (dy / dist) * push;
          if (!a.pinned && a !== dragNode && a.id !== rootId) {
            a.x -= px;
            a.y -= py;
          }
          if (!b.pinned && b !== dragNode && b.id !== rootId) {
            b.x += px;
            b.y += py;
          }
        }
      }
    }

    const vStrength = state.mode === "free" ? 0.065 : 0.038;
    const vIdeal = state.mode === "free" ? 88 : 96;
    for (let i = 0; i < verticalLinks.length; i++) {
      const { source: s, target: t } = verticalLinks[i];
      const dx = t.x - s.x;
      const dy = t.y - s.y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1;
      const force = (dist - vIdeal) * vStrength * alpha;
      const fx = (dx / dist) * force;
      const fy = (dy / dist) * force;
      if (!s.pinned && s !== dragNode && s.id !== rootId) {
        s.vx += fx * 0.45;
        s.vy += fy * 0.45;
      }
      if (!t.pinned && t !== dragNode) {
        t.vx -= fx * 0.55;
        t.vy -= fy * 0.55;
      }
    }

    const adjStrength = state.mode === "free" ? 0.018 : 0.007;
    for (let i = 0; i < adjacentLinks.length; i++) {
      const { source: s, target: t } = adjacentLinks[i];
      const dx = t.x - s.x;
      const dy = t.y - s.y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1;
      const force = (dist - 175) * adjStrength * alpha;
      const fx = (dx / dist) * force;
      const fy = (dy / dist) * force;
      if (!s.pinned && s !== dragNode && s.id !== rootId) {
        s.vx += fx;
        s.vy += fy;
      }
      if (!t.pinned && t !== dragNode && t.id !== rootId) {
        t.vx -= fx;
        t.vy -= fy;
      }
    }

    for (let i = 0; i < nCount; i++) {
      const n = simNodes[i];
      if (n.pinned || n === dragNode) {
        n.vx = 0;
        n.vy = 0;
        continue;
      }
      if (n.id === rootId && state.mode !== "dag") {
        n.vx += (0 - n.x) * 0.25;
        n.vy += (0 - n.y) * 0.25;
      } else if (state.mode === "bush") {
        n.vx += (n.targetX - n.x) * 0.055 * alpha;
        n.vy += (n.targetY - n.y) * 0.055 * alpha;
      } else if (state.mode === "dag") {
        n.vx += (n.dagX - n.x) * 0.14 * alpha;
        n.vy += (n.dagY - n.y) * 0.09 * alpha;
      } else {
        n.vx += (0 - n.x) * 0.006 * alpha;
        n.vy += (0 - n.y) * 0.006 * alpha;
      }

      n.vx *= 0.78;
      n.vy *= 0.78;
      n.x += n.vx;
      n.y += n.vy;
    }
  }

  for (let tick = 0; tick < 95; tick++) {
    stepPhysics(Math.max(0.15, 1 - tick / 110));
  }
  state.alpha = 0.08;

  let viewW = 860;
  let viewH = 620;
  let palette = resolveSolPalette();

  function syncCanvasSize() {
    const rect = stageEl.getBoundingClientRect();
    if (rect.width < 40 || rect.height < 40) return false;
    viewW = Math.round(rect.width);
    viewH = Math.round(rect.height);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(viewW * dpr) || canvas.height !== Math.round(viewH * dpr)) {
      canvas.width = Math.round(viewW * dpr);
      canvas.height = Math.round(viewH * dpr);
    }
    palette = resolveSolPalette();
    return true;
  }

  function worldToScreen(wx, wy) {
    return {
      x: viewW / 2 + state.panX + wx * state.scale,
      y: viewH / 2 + state.panY + wy * state.scale
    };
  }

  function screenToWorld(sx, sy) {
    return {
      x: (sx - viewW / 2 - state.panX) / state.scale,
      y: (sy - viewH / 2 - state.panY) / state.scale
    };
  }

  function fitGraphToViewport() {
    if (!syncCanvasSize()) return;
    let minX = Infinity,
      maxX = -Infinity,
      minY = Infinity,
      maxY = -Infinity;
    simNodes.forEach(n => {
      if (state.domainFilter && n.domainKey !== state.domainFilter) return;
      minX = Math.min(minX, n.x - 45);
      maxX = Math.max(maxX, n.x + 45);
      minY = Math.min(minY, n.y - 45);
      maxY = Math.max(maxY, n.y + 45);
    });
    if (!isFinite(minX)) return;
    const spanX = Math.max(maxX - minX, 240);
    const spanY = Math.max(maxY - minY, 240);
    const fitScale = Math.min((viewW - 90) / spanX, (viewH - 95) / spanY, 1.45);
    state.scale = Math.max(0.35, fitScale);
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    state.panX = -cx * state.scale;
    state.panY = -cy * state.scale;
    requestRender();
  }

  function getFocusInfo() {
    const activeId = state.hoveredId || state.selectedId;
    const activeNode = activeId ? nodeById.get(activeId) : null;
    const prereqSet = new Set(activeNode ? activeNode.prereqs : []);
    const unlockSet = new Set(activeNode ? activeNode.unlocks : []);
    const adjSet = new Set(activeNode ? activeNode.adjacent.map(a => a.id) : []);
    return { activeId, activeNode, prereqSet, unlockSet, adjSet };
  }

  function matchesSearchOrDomain(node) {
    if (state.domainFilter && node.domainKey !== state.domainFilter) return false;
    if (state.searchQuery) {
      const q = state.searchQuery.toLowerCase();
      const hay = `${node.title} ${node.id} ${node.step} ${node.branch.label}`.toLowerCase();
      return hay.includes(q);
    }
    return true;
  }

  function renderInspector() {
    const node = nodeById.get(state.selectedId) || nodeById.get(rootId);
    if (!node) return;

    const prevNode = node.domainPrevId
      ? nodeById.get(node.domainPrevId)
      : node.prevId
        ? nodeById.get(node.prevId)
        : null;
    const nextNode = node.domainNextId
      ? nodeById.get(node.domainNextId)
      : node.nextId
        ? nodeById.get(node.nextId)
        : null;
    const globalPrev = node.prevId ? nodeById.get(node.prevId) : null;
    const globalNext = node.nextId ? nodeById.get(node.nextId) : null;

    const renderMiniChip = (targetId, relationTone, subtitle = "") => {
      const peer = nodeById.get(targetId);
      if (!peer) return "";
      const href = buildCourseHref(peer.id, "./");
      return `
        <div class="cg-rel-item" data-tone="${relationTone}">
          <button type="button" class="cg-rel-focus-btn" data-focus-id="${escapeHtml(peer.id)}" title="Centrer le graphe sur ce cours">
            ${renderCourseIconBadge(peer.icon, peer.iconTone, "apt-course-icon-sm")}
            <span class="cg-rel-body">
              <span class="cg-rel-top">
                <span class="cg-order-badge">${padOrder(peer.order)}</span>
                <span class="cg-rel-title">${escapeHtml(peer.title)}</span>
              </span>
              ${subtitle ? `<span class="cg-rel-why">${escapeHtml(subtitle)}</span>` : `<span class="cg-rel-domain">${escapeHtml(formatDomainStep(peer))}</span>`}
            </span>
          </button>
          <a class="cg-rel-open-link" href="${escapeHtml(href)}" title="Ouvrir la page du cours">
            <i class="bi bi-box-arrow-up-right" aria-hidden="true"></i>
          </a>
        </div>
      `;
    };

    const courseUrl = buildCourseHref(node.id, "./");

    inspectorEl.innerHTML = `
      <div class="cg-insp-header" data-tone="${node.branch.tone}">
        <div class="cg-insp-badges">
          <span class="cg-order-pill">${padOrder(node.order)} / ${simNodes.length}</span>
          <span class="cg-step-pill" data-tone="${node.branch.tone}">
            <i class="bi ${node.branch.icon}" aria-hidden="true"></i> ${escapeHtml(node.step)}
          </span>
        </div>
        <h5 class="cg-insp-title">
          ${renderCourseIconBadge(node.icon, node.iconTone)}
          <span>${escapeHtml(node.title)}</span>
        </h5>
        <div class="cg-insp-domain">${escapeHtml(node.branch.label)}</div>
        ${node.description ? `<p class="cg-insp-desc">${escapeHtml(node.description)}</p>` : ""}
        <div class="cg-insp-cta-row">
          <a class="cg-open-course-btn" href="${escapeHtml(courseUrl)}">
            <span>Ouvrir ce cours</span>
            <i class="bi bi-arrow-right" aria-hidden="true"></i>
          </a>
          <button type="button" class="cg-center-node-btn" data-center-id="${escapeHtml(node.id)}" title="Centrer la caméra sur ce nœud">
            <i class="bi bi-crosshair"></i>
          </button>
        </div>
      </div>

      <div class="cg-insp-body">
        <div class="cg-insp-section">
          <div class="cg-sec-heading"><i class="bi bi-arrow-left-right"></i> Séquence Chronologique</div>
          <div class="cg-seq-grid">
            ${
              prevNode
                ? renderMiniChip(prevNode.id, "muted", `← Précédent (${prevNode.step})`)
                : `<div class="cg-empty-note"><i class="bi bi-bullseye me-1"></i>Point de départ initial du cursus (#01)</div>`
            }
            ${
              nextNode
                ? renderMiniChip(nextNode.id, "cyan", `Suivant (${nextNode.step}) →`)
                : `<div class="cg-empty-note"><i class="bi bi-award me-1"></i>Point d'orgue final de cette filière</div>`
            }
          </div>
          ${
            (globalPrev && (!prevNode || globalPrev.id !== prevNode.id)) ||
            (globalNext && (!nextNode || globalNext.id !== nextNode.id))
              ? `<div class="cg-global-seq-hint">
                  Fil global :
                  ${globalPrev ? `<button type="button" class="cg-inline-jump" data-focus-id="${escapeHtml(globalPrev.id)}">← ${padOrder(globalPrev.order)} ${escapeHtml(globalPrev.branch.shortLabel)}</button>` : ""}
                  ${globalPrev && globalNext ? " · " : ""}
                  ${globalNext ? `<button type="button" class="cg-inline-jump" data-focus-id="${escapeHtml(globalNext.id)}">${padOrder(globalNext.order)} ${escapeHtml(globalNext.branch.shortLabel)} →</button>` : ""}
                </div>`
              : ""
          }
        </div>

        <div class="cg-insp-section">
          <div class="cg-sec-heading"><i class="bi bi-arrow-up-circle"></i> Prérequis Verticaux (${node.prereqs.length})</div>
          ${
            node.prereqs.length > 0
              ? `<div class="cg-rel-list">${node.prereqs.map(id => renderMiniChip(id, "blue")).join("")}</div>`
              : `<div class="cg-empty-note">Aucun prérequis — Racine centrale accessible directement !</div>`
          }
        </div>

        <div class="cg-insp-section">
          <div class="cg-sec-heading"><i class="bi bi-arrow-down-circle"></i> Débloque / Suites Verticales (${node.unlocks.length})</div>
          ${
            node.unlocks.length > 0
              ? `<div class="cg-rel-list">${node.unlocks.map(id => renderMiniChip(id, "green")).join("")}</div>`
              : `<div class="cg-empty-note">Module d'aboutissement / synthèse de branche.</div>`
          }
        </div>

        <div class="cg-insp-section">
          <div class="cg-sec-heading"><i class="bi bi-bezier2"></i> Cours Adjacents & Transversaux (${node.adjacent.length})</div>
          ${
            node.adjacent.length > 0
              ? `<div class="cg-rel-list">${node.adjacent.map(a => renderMiniChip(a.id, "magenta", a.why)).join("")}</div>`
              : `<div class="cg-empty-note">Aucun pont transversal direct déclaré sur cette brique.</div>`
          }
        </div>
      </div>
    `;

    inspectorEl.querySelectorAll("[data-focus-id]").forEach(btn => {
      btn.addEventListener("click", () => {
        focusCourse(btn.dataset.focusId, { animatePan: true });
      });
    });
    const centerBtn = inspectorEl.querySelector("[data-center-id]");
    if (centerBtn) {
      centerBtn.addEventListener("click", () => {
        focusCourse(centerBtn.dataset.centerId, { animatePan: true, zoomIn: true });
      });
    }
  }

  let rafId = null;
  let particlePhase = 0;

  function drawArrowhead(x1, y1, x2, y2, radiusTarget, size, color) {
    const angle = Math.atan2(y2 - y1, x2 - x1);
    const tipX = x2 - Math.cos(angle) * (radiusTarget + 2);
    const tipY = y2 - Math.sin(angle) * (radiusTarget + 2);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(tipX - size * Math.cos(angle - Math.PI / 6), tipY - size * Math.sin(angle - Math.PI / 6));
    ctx.lineTo(tipX - size * Math.cos(angle + Math.PI / 6), tipY - size * Math.sin(angle + Math.PI / 6));
    ctx.closePath();
    ctx.fill();
  }

  function renderCanvas() {
    rafId = null;
    if (!syncCanvasSize()) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, viewW, viewH);

    const centerScr = worldToScreen(0, 0);
    if (state.mode === "bush") {
      const ringLabels = ["", "Socle Info", "Fondations", "Cœur Métier", "Avancé", "Synthèse & Prod"];
      ctx.save();
      for (let rIdx = 1; rIdx <= 5; rIdx++) {
        const rr = RING_RADII[rIdx] * state.scale;
        ctx.beginPath();
        ctx.arc(centerScr.x, centerScr.y, rr, 0, Math.PI * 2);
        ctx.strokeStyle = rgbaFromHex(palette.border, 0.16);
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 6]);
        ctx.stroke();

        if (state.scale >= 0.52) {
          ctx.setLineDash([]);
          ctx.font = `600 10px system-ui, -apple-system, sans-serif`;
          ctx.fillStyle = rgbaFromHex(palette.muted, 0.68);
          ctx.textAlign = "center";
          ctx.fillText(ringLabels[rIdx], centerScr.x, centerScr.y - rr + 12);
        }
      }
      ctx.restore();
    }

    const { activeId, prereqSet, unlockSet, adjSet } = getFocusInfo();
    const hasFilter = Boolean(state.domainFilter || state.searchQuery);

    const isInSpotlight = id => {
      if (!activeId) return true;
      return id === activeId || prereqSet.has(id) || unlockSet.has(id) || adjSet.has(id);
    };

    if (state.showSequential) {
      ctx.save();
      ctx.strokeStyle = rgbaFromHex(palette.tones.yellow, 0.28);
      ctx.lineWidth = 1.25;
      ctx.setLineDash([2, 4]);
      sequentialLinks.forEach(lnk => {
        const p1 = worldToScreen(lnk.source.x, lnk.source.y);
        const p2 = worldToScreen(lnk.target.x, lnk.target.y);
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      });
      ctx.restore();
    }

    if (state.showAdjacent) {
      ctx.save();
      adjacentLinks.forEach(lnk => {
        const s = lnk.source;
        const t = lnk.target;
        const touchesActive = activeId && (s.id === activeId || t.id === activeId);
        if (hasFilter && !matchesSearchOrDomain(s) && !matchesSearchOrDomain(t) && !touchesActive) return;

        const p1 = worldToScreen(s.x, s.y);
        const p2 = worldToScreen(t.x, t.y);
        const mx = (p1.x + p2.x) / 2;
        const my = (p1.y + p2.y) / 2;
        const dx = p2.x - p1.x;
        const dy = p2.y - p1.y;
        const norm = Math.sqrt(dx * dx + dy * dy) || 1;
        const curveOffset = Math.min(38, norm * 0.16);
        const cx = mx - (dy / norm) * curveOffset;
        const cy = my + (dx / norm) * curveOffset;

        ctx.beginPath();
        ctx.setLineDash([5, 4]);
        ctx.lineWidth = touchesActive ? 2.2 : 1.0;
        ctx.strokeStyle = touchesActive
          ? rgbaFromHex(palette.tones.magenta, 0.88)
          : rgbaFromHex(palette.tones.violet, activeId ? 0.11 : 0.22);
        ctx.moveTo(p1.x, p1.y);
        ctx.quadraticCurveTo(cx, cy, p2.x, p2.y);
        ctx.stroke();
      });
      ctx.restore();
    }

    if (state.showVertical) {
      ctx.save();
      ctx.setLineDash([]);
      verticalLinks.forEach(lnk => {
        const s = lnk.source;
        const t = lnk.target;
        const isIncoming = activeId && t.id === activeId;
        const isOutgoing = activeId && s.id === activeId;
        const highlighted = isIncoming || isOutgoing;

        if (hasFilter && !matchesSearchOrDomain(s) && !matchesSearchOrDomain(t) && !highlighted) return;

        const p1 = worldToScreen(s.x, s.y);
        const p2 = worldToScreen(t.x, t.y);

        const strokeCol = isIncoming
          ? palette.tones.blue
          : isOutgoing
            ? palette.tones.green
            : palette.border;
        const alpha = highlighted ? 0.92 : activeId ? 0.14 : 0.34;
        const colorRgba = rgbaFromHex(strokeCol, alpha);

        ctx.strokeStyle = colorRgba;
        ctx.lineWidth = highlighted ? 2.4 : 1.15;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();

        if (highlighted || state.scale >= 0.85) {
          drawArrowhead(p1.x, p1.y, p2.x, p2.y, t.radius * state.scale, highlighted ? 7.5 : 5, colorRgba);
        }

        if (highlighted) {
          const prog = (particlePhase + s.order * 0.13) % 1;
          const px = p1.x + (p2.x - p1.x) * prog;
          const py = p1.y + (p2.y - p1.y) * prog;
          ctx.fillStyle = strokeCol;
          ctx.beginPath();
          ctx.arc(px, py, 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
      });
      ctx.restore();
    }

    // Draw Nodes with Colored Vector Bootstrap Icons inside Solarized Tinted Circles (Pass 1: Circles & Icons)
    const pendingLabels = [];

    simNodes.forEach(node => {
      const scr = worldToScreen(node.x, node.y);
      if (scr.x < -80 || scr.x > viewW + 80 || scr.y < -60 || scr.y > viewH + 60) return;

      const isSelected = node.id === state.selectedId;
      const isHovered = node.id === state.hoveredId;
      const isRoot = node.id === rootId;
      const inSpot = isInSpotlight(node.id);
      const matchesFilter = matchesSearchOrDomain(node);

      const dimmed = (hasFilter && !matchesFilter && !inSpot) || (activeId && !inSpot && !matchesFilter);
      const nodeAlpha = dimmed ? 0.2 : !inSpot && activeId ? 0.32 : 1;

      const r = Math.max(7, node.radius * state.scale);
      const iconHex = palette.tones[node.iconTone] || palette.tones[node.branch.tone] || palette.tones.cyan;

      let ringStroke = iconHex;
      if (node.id === activeId) ringStroke = palette.textStrong;
      else if (prereqSet.has(node.id)) ringStroke = palette.tones.blue;
      else if (unlockSet.has(node.id)) ringStroke = palette.tones.green;
      else if (adjSet.has(node.id)) ringStroke = palette.tones.magenta;

      ctx.save();
      ctx.globalAlpha = nodeAlpha;

      if (isRoot || isSelected || isHovered) {
        ctx.beginPath();
        ctx.arc(scr.x, scr.y, r + (isRoot ? 6.5 : 5), 0, Math.PI * 2);
        ctx.fillStyle = rgbaFromHex(isSelected || isHovered ? ringStroke : iconHex, 0.2);
        ctx.fill();
      }

      ctx.beginPath();
      ctx.arc(scr.x, scr.y, r, 0, Math.PI * 2);
      ctx.fillStyle = isSelected ? iconHex : palette.cardBg;
      ctx.fill();
      if (!isSelected) {
        ctx.fillStyle = rgbaFromHex(iconHex, 0.14);
        ctx.fill();
      }
      ctx.lineWidth = isSelected || isHovered || isRoot ? 2.6 : 1.7;
      ctx.strokeStyle = ringStroke;
      ctx.stroke();

      if (r >= 8.5) {
        const glyph = resolveBiGlyph(node.icon);
        if (glyph) {
          ctx.font = `normal ${Math.round(Math.min(18, r * 0.96))}px "bootstrap-icons"`;
          ctx.fillStyle = isSelected ? palette.cardBg : iconHex;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(glyph, scr.x, scr.y + 0.5);
        }
      }

      ctx.restore();

      const showLabel =
        isSelected ||
        isHovered ||
        isRoot ||
        (activeId && inSpot) ||
        (hasFilter && matchesFilter) ||
        (!activeId && state.scale >= 1.15) ||
        state.scale >= 1.45;

      if (showLabel && (!dimmed || isRoot)) {
        const priority = isSelected ? 5 : isHovered ? 4 : isRoot ? 3 : inSpot ? 2 : 1;
        pendingLabels.push({ node, scr, r, ringStroke, isSelected, isHovered, isRoot, inSpot, priority });
      }
    });

    // Pass 2: Collision-Free Pill Labels on Top of All Nodes
    pendingLabels.sort((a, b) => b.priority - a.priority);
    const placedBoxes = [];

    const overlapsExisting = (bx, by, bw, bh) =>
      placedBoxes.some(
        p => bx < p.x + p.w + 4 && bx + bw + 4 > p.x && by < p.y + p.h + 3 && by + bh + 3 > p.y
      );

    pendingLabels.forEach(item => {
      const { node, scr, r, ringStroke, isSelected, isHovered, isRoot, inSpot } = item;
      const shortTitle =
        node.title.length > 29 && !isSelected && !isHovered
          ? `${node.title.slice(0, 27)}…`
          : node.title;
      const labelText = `${padOrder(node.order)} ${shortTitle}`;
      ctx.save();
      ctx.font = `${isSelected || isRoot ? "700" : "600"} 11px system-ui, -apple-system, sans-serif`;
      const tw = ctx.measureText(labelText).width;
      const padX = 6;
      const boxW = tw + padX * 2;
      const boxH = 18;
      const bx = Math.max(4, Math.min(viewW - boxW - 4, scr.x - boxW / 2));

      const candidatesY = [
        scr.y + r + 5,
        scr.y - r - boxH - 5,
        scr.y + r + 25,
        scr.y - r - boxH - 25
      ];
      let chosenY = candidatesY.find(cy => !overlapsExisting(bx, cy, boxW, boxH));
      if (chosenY === undefined) {
        if (!isSelected && !isHovered && !isRoot) {
          ctx.restore();
          return;
        }
        chosenY = candidatesY[0];
      }

      placedBoxes.push({ x: bx, y: chosenY, w: boxW, h: boxH });

      ctx.fillStyle = rgbaFromHex(palette.cardBg, 0.95);
      drawRoundedRect(ctx, bx, chosenY, boxW, boxH, 5);
      ctx.fill();
      ctx.lineWidth = 1.1;
      ctx.strokeStyle = rgbaFromHex(ringStroke, isSelected || inSpot ? 0.72 : 0.32);
      ctx.stroke();

      ctx.fillStyle = palette.textStrong;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(labelText, bx + boxW / 2, chosenY + boxH / 2 + 0.5);
      ctx.restore();
    });

    ctx.restore();

    if (state.alpha > 0.008) {
      stepPhysics(state.alpha);
      state.alpha *= 0.965;
      particlePhase = (particlePhase + 0.012) % 1;
      requestRender();
    } else if (host.offsetParent !== null && (state.hoveredId || state.selectedId) && state.showVertical) {
      particlePhase = (particlePhase + 0.008) % 1;
      setTimeout(() => {
        if (host.offsetParent !== null) requestRender();
      }, 45);
    }
  }

  function requestRender() {
    if (rafId === null) {
      rafId = window.requestAnimationFrame(renderCanvas);
    }
  }

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      biGlyphCache.clear();
      requestRender();
    });
  }

  function findNodeAtScreen(sx, sy) {
    for (let i = simNodes.length - 1; i >= 0; i--) {
      const n = simNodes[i];
      const scr = worldToScreen(n.x, n.y);
      const r = Math.max(9, n.radius * state.scale + 4);
      const dx = sx - scr.x;
      const dy = sy - scr.y;
      if (dx * dx + dy * dy <= r * r) return n;
    }
    return null;
  }

  let isPanning = false;
  let pointerStartX = 0;
  let pointerStartY = 0;
  let panStartX = 0;
  let panStartY = 0;
  let movedDistance = 0;

  canvas.addEventListener("pointerdown", evt => {
    const rect = canvas.getBoundingClientRect();
    const sx = evt.clientX - rect.left;
    const sy = evt.clientY - rect.top;
    pointerStartX = sx;
    pointerStartY = sy;
    movedDistance = 0;

    const hit = findNodeAtScreen(sx, sy);
    if (hit) {
      dragNode = hit;
      state.alpha = Math.max(state.alpha, 0.45);
    } else {
      isPanning = true;
      panStartX = state.panX;
      panStartY = state.panY;
    }
    canvas.setPointerCapture(evt.pointerId);
    requestRender();
  });

  canvas.addEventListener("pointermove", evt => {
    const rect = canvas.getBoundingClientRect();
    const sx = evt.clientX - rect.left;
    const sy = evt.clientY - rect.top;

    if (dragNode) {
      movedDistance += Math.hypot(sx - pointerStartX, sy - pointerStartY);
      pointerStartX = sx;
      pointerStartY = sy;
      const w = screenToWorld(sx, sy);
      dragNode.x = w.x;
      dragNode.y = w.y;
      state.alpha = Math.max(state.alpha, 0.55);
      canvas.classList.add("is-grabbing");
      requestRender();
      return;
    }

    if (isPanning) {
      const dx = sx - pointerStartX;
      const dy = sy - pointerStartY;
      movedDistance = Math.max(movedDistance, Math.hypot(dx, dy));
      state.panX = panStartX + dx;
      state.panY = panStartY + dy;
      canvas.classList.add("is-grabbing");
      requestRender();
      return;
    }

    const hit = findNodeAtScreen(sx, sy);
    const hitId = hit ? hit.id : null;
    canvas.classList.toggle("is-pointer", Boolean(hitId));
    if (hitId !== state.hoveredId) {
      state.hoveredId = hitId;
      requestRender();
    }
  });

  canvas.addEventListener("pointerup", evt => {
    canvas.classList.remove("is-grabbing");
    if (dragNode && movedDistance < 6) {
      state.selectedId = dragNode.id;
      renderInspector();
      if (typeof externalOptions.onSelectCourse === "function") {
        externalOptions.onSelectCourse(dragNode.id);
      }
    }
    dragNode = null;
    isPanning = false;
    try {
      canvas.releasePointerCapture(evt.pointerId);
    } catch (_err) {
      // Ignore if capture already released
    }
    requestRender();
  });

  canvas.addEventListener("dblclick", evt => {
    const rect = canvas.getBoundingClientRect();
    const hit = findNodeAtScreen(evt.clientX - rect.left, evt.clientY - rect.top);
    if (hit) {
      window.location.href = buildCourseHref(hit.id, "./");
    }
  });

  canvas.addEventListener(
    "wheel",
    evt => {
      evt.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const sx = evt.clientX - rect.left;
      const sy = evt.clientY - rect.top;
      const before = screenToWorld(sx, sy);
      const zoomFactor = evt.deltaY < 0 ? 1.13 : 0.88;
      state.scale = Math.min(3.2, Math.max(0.32, state.scale * zoomFactor));
      state.panX = sx - viewW / 2 - before.x * state.scale;
      state.panY = sy - viewH / 2 - before.y * state.scale;
      requestRender();
    },
    { passive: false }
  );

  searchInput.addEventListener("input", () => {
    state.searchQuery = searchInput.value.trim();
    searchClear.classList.toggle("d-none", !state.searchQuery);
    if (state.searchQuery) {
      const firstHit = simNodes.find(matchesSearchOrDomain);
      if (firstHit) {
        state.selectedId = firstHit.id;
        renderInspector();
      }
    }
    requestRender();
  });

  searchClear.addEventListener("click", () => {
    searchInput.value = "";
    state.searchQuery = "";
    searchClear.classList.add("d-none");
    requestRender();
  });

  domainSelect.addEventListener("change", () => {
    state.domainFilter = domainSelect.value;
    if (state.domainFilter) {
      const firstInDomain = simNodes.find(n => n.domainKey === state.domainFilter);
      if (firstInDomain) {
        state.selectedId = firstInDomain.id;
        renderInspector();
      }
    }
    fitGraphToViewport();
  });

  host.querySelectorAll(".cg-pill-btn[data-mode]").forEach(btn => {
    btn.addEventListener("click", () => {
      state.mode = btn.dataset.mode;
      host.querySelectorAll(".cg-pill-btn[data-mode]").forEach(b => {
        b.classList.toggle("is-active", b === btn);
      });
      simNodes.forEach(n => {
        n.pinned = false;
      });
      state.alpha = 0.95;
      requestRender();
    });
  });

  host.querySelectorAll(".cg-layer-btn[data-layer]").forEach(btn => {
    btn.addEventListener("click", () => {
      const layer = btn.dataset.layer;
      if (layer === "vertical") state.showVertical = !state.showVertical;
      if (layer === "adjacent") state.showAdjacent = !state.showAdjacent;
      if (layer === "sequential") state.showSequential = !state.showSequential;
      btn.classList.toggle(
        "is-active",
        layer === "vertical"
          ? state.showVertical
          : layer === "adjacent"
            ? state.showAdjacent
            : state.showSequential
      );
      requestRender();
    });
  });

  host.querySelectorAll(".cg-ctrl-btn[data-act]").forEach(btn => {
    btn.addEventListener("click", () => {
      const act = btn.dataset.act;
      if (act === "zoom-in") {
        state.scale = Math.min(3.2, state.scale * 1.22);
      } else if (act === "zoom-out") {
        state.scale = Math.max(0.32, state.scale * 0.82);
      } else if (act === "fit") {
        fitGraphToViewport();
        return;
      } else if (act === "root") {
        focusCourse(rootId, { animatePan: true, zoomIn: false });
        state.scale = 0.82;
        state.panX = 0;
        state.panY = 0;
      } else if (act === "reheat") {
        state.alpha = 1.0;
      }
      requestRender();
    });
  });

  function focusCourse(courseIdOrHref, opts = {}) {
    const cleanId = normalizeCourseId(courseIdOrHref);
    const target = nodeById.get(cleanId);
    if (!target) return false;

    const pane = host.closest(".tab-pane");
    if (pane && !pane.classList.contains("active")) {
      const tabTrigger = document.querySelector(
        `[data-bs-target="#${pane.id}"], [aria-controls="${pane.id}"]`
      );
      if (tabTrigger) tabTrigger.click();
    }

    state.selectedId = target.id;
    renderInspector();

    window.requestAnimationFrame(() => {
      syncCanvasSize();
      if (opts.zoomIn) {
        state.scale = Math.max(state.scale, 1.05);
      }
      if (opts.animatePan !== false) {
        state.panX = -target.x * state.scale;
        state.panY = -target.y * state.scale;
      }
      requestRender();
    });
    return true;
  }

  const pane = host.closest(".tab-pane");
  if (pane) {
    const tabTrigger = document.querySelector(
      `[data-bs-target="#${pane.id}"], [aria-controls="${pane.id}"]`
    );
    if (tabTrigger) {
      tabTrigger.addEventListener("shown.bs.tab", () => {
        syncCanvasSize();
        fitGraphToViewport();
      });
    }
  }

  if (typeof ResizeObserver !== "undefined") {
    const ro = new ResizeObserver(() => {
      if (syncCanvasSize()) requestRender();
    });
    ro.observe(stageEl);
  }

  const params = new URLSearchParams(window.location.search);
  const focusParam = params.get("focus");
  const openGraphHash = window.location.hash === "#graphe" || Boolean(focusParam);

  renderInspector();
  if (focusParam && nodeById.has(normalizeCourseId(focusParam))) {
    focusCourse(focusParam, { animatePan: true, zoomIn: true });
  } else if (openGraphHash) {
    focusCourse(rootId, { animatePan: true });
  } else {
    fitGraphToViewport();
  }

  const api = { focusCourse, fitGraphToViewport };
  window.__aptitekCourseGraph = api;
  return api;
}

// =============================================================================
// 2. NAVIGATION CHRONOLOGIQUE & DÉPENDANCES SUR CHAQUE PAGE DE COURS (104/104)
// =============================================================================

export async function initCoursePageNavigation() {
  if (typeof document === "undefined" || typeof window === "undefined") return;

  if (document.querySelector("#catalog-course-graph") || document.querySelector(".catalog-window")) {
    return;
  }

  const curriculum = getCachedCurriculum() || (await loadCurriculum());
  if (!curriculum || curriculum.nodes.length === 0) return;

  // Prefer explicit <meta name="aptitek-course-id"> injected by curriculum.lua
  const metaCourseTag = document.querySelector('meta[name="aptitek-course-id"]');
  const explicitId = metaCourseTag ? normalizeCourseId(metaCourseTag.getAttribute("content") || "") : "";
  const pathNorm = normalizeCourseId(window.location.pathname);

  let currentMeta = explicitId ? curriculum.byId.get(explicitId) : curriculum.byId.get(pathNorm);
  if (!currentMeta) {
    currentMeta =
      curriculum.nodes.find(n => pathNorm.endsWith(`/${n.id}`) || pathNorm === n.id) || null;
  }
  if (!currentMeta) return;

  const mainEl = document.querySelector("main#quarto-document-content, main.content");
  if (!mainEl || mainEl.dataset.courseNavMounted === "true") return;
  mainEl.dataset.courseNavMounted = "true";

  mainEl.querySelectorAll(".lx-brique-nav").forEach(el => el.remove());

  const offsetMeta = document.querySelector('meta[name="aptitek-root-offset"]');
  const relPrefix = offsetMeta
    ? offsetMeta.getAttribute("content") || computeRelativePrefix(currentMeta.id)
    : computeRelativePrefix(currentMeta.id);

  const graphHref = `${relPrefix}index.html?focus=${encodeURIComponent(currentMeta.id)}#graphe`;
  const catalogHref = `${relPrefix}index.html`;

  const prevCourse = currentMeta.domainPrevId
    ? curriculum.byId.get(currentMeta.domainPrevId)
    : currentMeta.prevId
      ? curriculum.byId.get(currentMeta.prevId)
      : null;

  const nextCourse = currentMeta.domainNextId
    ? curriculum.byId.get(currentMeta.domainNextId)
    : currentMeta.nextId
      ? curriculum.byId.get(currentMeta.nextId)
      : null;

  const titleHeader = document.getElementById("title-block-header");
  if (titleHeader && !titleHeader.querySelector(".cg-page-topbar")) {
    const topBar = document.createElement("nav");
    topBar.className = "cg-page-topbar";
    topBar.setAttribute("aria-label", "Position dans le cursus et navigation rapide");
    topBar.innerHTML = `
      <div class="cg-topbar-left">
        <a class="cg-topbar-cat" href="${escapeHtml(catalogHref)}" title="Retour au catalogue des cours">
          <i class="bi bi-collection" aria-hidden="true"></i>
          <span>Catalogue</span>
        </a>
        <span class="cg-topbar-sep">/</span>
        ${renderCourseIconBadge(currentMeta.icon, currentMeta.iconTone, "apt-course-icon-sm")}
        <span class="cg-topbar-step" data-tone="${currentMeta.branch.tone}">
          <span>${escapeHtml(formatDomainStep(currentMeta))}</span>
        </span>
        <span class="cg-order-badge">${padOrder(currentMeta.order)} / ${curriculum.nodes.length}</span>
      </div>
      <div class="cg-topbar-right">
        ${
          prevCourse
            ? `<a class="cg-topbar-nav" href="${escapeHtml(buildCourseHref(prevCourse.id, relPrefix))}" title="Précédent : ${escapeHtml(prevCourse.title)}">
                <i class="bi bi-arrow-left" aria-hidden="true"></i><span>Précédent</span>
              </a>`
            : ""
        }
        ${
          nextCourse
            ? `<a class="cg-topbar-nav" href="${escapeHtml(buildCourseHref(nextCourse.id, relPrefix))}" title="Suivant : ${escapeHtml(nextCourse.title)}">
                <span>Suivant</span><i class="bi bi-arrow-right" aria-hidden="true"></i>
              </a>`
            : ""
        }
        <a class="cg-topbar-graph-btn" href="${escapeHtml(graphHref)}" title="Visualiser ce cours et toutes ses dépendances dans le graphe interactif">
          <i class="bi bi-diagram-3-fill" aria-hidden="true"></i>
          <span>Voir dans le Graphe</span>
        </a>
      </div>
    `;
    titleHeader.appendChild(topBar);
  }

  const renderCoursePill = (id, subtitle = "") => {
    const m = curriculum.byId.get(id);
    if (!m) return "";
    return `
      <a class="cg-foot-chip" href="${escapeHtml(buildCourseHref(m.id, relPrefix))}" data-tone="${m.branch.tone}">
        ${renderCourseIconBadge(m.icon, m.iconTone, "apt-course-icon-sm")}
        <span class="cg-foot-chip-body">
          <span class="cg-foot-chip-title">
            <span class="cg-order-badge">${padOrder(m.order)}</span>
            <span>${escapeHtml(m.title)}</span>
          </span>
          <span class="cg-foot-chip-sub">${escapeHtml(subtitle || formatDomainStep(m))}</span>
        </span>
      </a>
    `;
  };

  const footerNav = document.createElement("section");
  footerNav.className = "cg-page-footer-card";
  footerNav.setAttribute("aria-label", "Progression chronologique et dépendances du cours");
  footerNav.innerHTML = `
    <div class="cg-foot-header">
      <div class="cg-foot-header-title">
        ${renderCourseIconBadge(currentMeta.icon, currentMeta.iconTone, "apt-course-icon-sm")}
        <span>Progression & Dépendances — ${escapeHtml(currentMeta.branch.label)} (${padOrder(currentMeta.order)} / ${curriculum.nodes.length})</span>
      </div>
      <a class="cg-topbar-graph-btn" href="${escapeHtml(graphHref)}">
        <i class="bi bi-diagram-3-fill" aria-hidden="true"></i>
        <span>Explorer ma position dans le Graphe</span>
      </a>
    </div>

    <div class="cg-foot-seq-row">
      ${
        prevCourse
          ? `<a class="cg-seq-card cg-seq-prev" href="${escapeHtml(buildCourseHref(prevCourse.id, relPrefix))}">
              <span class="cg-seq-dir"><i class="bi bi-arrow-left"></i> Cours précédent (${escapeHtml(prevCourse.step)})</span>
              <span class="cg-seq-name">${renderCourseIconBadge(prevCourse.icon, prevCourse.iconTone, "apt-course-icon-sm")} <span>${padOrder(prevCourse.order)} · ${escapeHtml(prevCourse.title)}</span></span>
            </a>`
          : `<div class="cg-seq-card cg-seq-disabled">
              <span class="cg-seq-dir">Point d'entrée du cursus</span>
              <span class="cg-seq-name">${renderCourseIconBadge("bi-bullseye", "red", "apt-course-icon-sm")} <span>Vous êtes à la racine fondatrice (#01)</span></span>
            </div>`
      }
      ${
        nextCourse
          ? `<a class="cg-seq-card cg-seq-next" href="${escapeHtml(buildCourseHref(nextCourse.id, relPrefix))}">
              <span class="cg-seq-dir">Cours suivant (${escapeHtml(nextCourse.step)}) <i class="bi bi-arrow-right"></i></span>
              <span class="cg-seq-name"><span>${padOrder(nextCourse.order)} · ${escapeHtml(nextCourse.title)}</span> ${renderCourseIconBadge(nextCourse.icon, nextCourse.iconTone, "apt-course-icon-sm")}</span>
            </a>`
          : `<div class="cg-seq-card cg-seq-disabled">
              <span class="cg-seq-dir">Fin du parcours global</span>
              <span class="cg-seq-name">${renderCourseIconBadge("bi-award-fill", "yellow", "apt-course-icon-sm")} <span>Capstone final atteint (#${curriculum.nodes.length})</span></span>
            </div>`
      }
    </div>

    <div class="cg-foot-deps-grid">
      <div class="cg-foot-dep-col">
        <div class="cg-foot-col-title" data-tone="blue">
          <i class="bi bi-arrow-up-circle-fill" aria-hidden="true"></i>
          <span>Prérequis Verticaux (${currentMeta.prereqs.length})</span>
        </div>
        ${
          currentMeta.prereqs.length > 0
            ? `<div class="cg-foot-chip-list">${currentMeta.prereqs.map(id => renderCoursePill(id)).join("")}</div>`
            : `<div class="cg-empty-note">Aucun prérequis — cours d'entrée direct.</div>`
        }
      </div>

      <div class="cg-foot-dep-col">
        <div class="cg-foot-col-title" data-tone="green">
          <i class="bi bi-arrow-down-circle-fill" aria-hidden="true"></i>
          <span>Débloque Ensuite (${currentMeta.unlocks.length})</span>
        </div>
        ${
          currentMeta.unlocks.length > 0
            ? `<div class="cg-foot-chip-list">${currentMeta.unlocks.slice(0, 6).map(id => renderCoursePill(id)).join("")}</div>`
            : `<div class="cg-empty-note">Module de synthèse finale de branche.</div>`
        }
      </div>

      <div class="cg-foot-dep-col">
        <div class="cg-foot-col-title" data-tone="magenta">
          <i class="bi bi-bezier2" aria-hidden="true"></i>
          <span>Cours Adjacents & Transversaux (${currentMeta.adjacent.length})</span>
        </div>
        ${
          currentMeta.adjacent.length > 0
            ? `<div class="cg-foot-chip-list">${currentMeta.adjacent.map(a => renderCoursePill(a.id, a.why)).join("")}</div>`
            : `<div class="cg-empty-note">Explorez le graphe pour voir les branches voisines.</div>`
        }
      </div>
    </div>
  `;

  const appendix = document.getElementById("quarto-appendix");
  if (appendix && appendix.parentElement === mainEl) {
    mainEl.insertBefore(footerNav, appendix);
  } else {
    mainEl.appendChild(footerNav);
  }
}
