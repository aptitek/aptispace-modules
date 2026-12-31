// =============================================================================
// course-catalog.js — Interactive Course Catalog Enhancement (Search, Tags, Folders,
// Chronological Progression & Multi-Axis Dependency Navigation)
// =============================================================================

import {
  DOMAIN_BRANCHES,
  getCachedCurriculum,
  loadCurriculum,
  normalizeBiClass,
  normalizeCourseId,
  renderCourseIconBadge
} from "./course-curriculum-data.js";

const FOLDER_META = {
  informatique: {
    label: "Bases de l'Informatique (Socle)",
    icon: "bi-pc-display",
    order: 10
  },
  architecture: {
    label: "Architecture Matérielle",
    icon: "bi-cpu",
    order: 20
  },
  linux: {
    label: "Système GNU/Linux & Bash",
    icon: "bi-terminal",
    order: 30
  },
  docker: {
    label: "Docker & Conteneurisation",
    icon: "bi-box-seam",
    order: 40
  },
  infra: {
    label: "Infrastructure & CI/CD",
    icon: "bi-rocket-takeoff",
    order: 50
  },
  "developpement/programation-objet": {
    label: "Programmation Orientée Objet (Python)",
    icon: "bi-braces",
    order: 60
  },
  "ui-ux": {
    label: "UI/UX Design & Design System",
    icon: "bi-palette",
    order: 65
  },
  "developpement/django": {
    label: "Framework Web Django",
    icon: "bi-globe2",
    order: 70
  },
  maths: {
    label: "Mathématiques & Statistiques",
    icon: "bi-calculator",
    order: 80
  },
  datascience: {
    label: "Science des Données & Jupyter",
    icon: "bi-bar-chart-line",
    order: 90
  },
  ml: {
    label: "Machine Learning",
    icon: "bi-sliders",
    order: 100
  },
  llm: {
    label: "LLM, Deep Learning & Agents IA",
    icon: "bi-stars",
    order: 110
  },
  "outils/ia": {
    label: "Outils & Écosystème IA",
    icon: "bi-tools",
    order: 120
  },
  bigdata: {
    label: "Big Data & Systèmes Distribués",
    icon: "bi-hdd-network",
    order: 130
  },
  recherche: {
    label: "Recherche & Méthodologie Scientifique",
    icon: "bi-journal-bookmark",
    order: 140
  },
  projets: {
    label: "Projets Intégrateurs",
    icon: "bi-kanban",
    order: 150
  }
};

const TAG_TONE_MAP = {
  // Red: Hardware, Fundamentals, Security
  Informatique: "red",
  Fondations: "red",
  "Matériel": "red",
  "CPU & RAM": "red",
  "Binaire & Encodage": "red",
  "OS & Amorçage": "red",
  "Sécurité": "red",
  "Cryptographie & Auth": "red",
  "Vie Privée": "red",
  "Prompt Injection": "red",
  Sauvegardes: "red",

  // Cyan: Linux, System, Shell, Network
  Linux: "cyan",
  "Noyau Linux": "cyan",
  "Système": "cyan",
  "Système & Réseau": "cyan",
  Architecture: "cyan",
  "Bash & CLI": "cyan",
  "Scripting Bash": "cyan",
  "Commandes UNIX": "cyan",
  Terminal: "cyan",
  "Permissions UNIX": "cyan",
  "Système de Fichiers": "cyan",
  "Inodes & Liens": "cyan",
  POSIX: "cyan",
  Processus: "cyan",
  "Flux & Pipes": "cyan",
  "Recherche & Filtres": "cyan",
  Administration: "cyan",
  "Systemd & Services": "cyan",
  "Paquets & Archives": "cyan",
  "Observabilité & Logs": "cyan",
  Virtualisation: "cyan",
  Maintenance: "cyan",
  "Réseau": "cyan",
  "Théorie de l'Information": "cyan",
  Compression: "cyan",

  // Orange: Docker, DevOps, Big Data, Distributed Systems, Storage
  Docker: "orange",
  "Docker Compose": "orange",
  Dockerfile: "orange",
  Kubernetes: "orange",
  "Reverse Proxy": "orange",
  "Zero-Trust": "red",
  Conteneurisation: "orange",
  Isolation: "orange",
  Persistance: "orange",
  DevOps: "orange",
  "CI/CD": "orange",
  Orchestration: "orange",
  Automatisation: "orange",
  "Big Data": "orange",
  "Systèmes Distribués": "orange",
  "Consensus & Raft": "orange",
  "Tolérance aux Pannes": "orange",
  "Théorème CAP": "orange",
  "Calcul Distribué": "orange",
  "Apache Spark": "orange",
  "Kafka & CDC": "orange",
  Streaming: "orange",
  "NoSQL & LSM": "orange",
  "Data Lake": "orange",
  "Data Lakehouse": "orange",
  "Data Warehouse": "orange",
  "Architecture Médaillon": "orange",
  "Transactions ACID": "orange",
  "Pipelines & ETL": "orange",
  "Qualité de Données": "orange",
  "Gouvernance & RGPD": "orange",
  Stockage: "orange",

  // Violet: Software Dev, OOP, Web, Django
  POO: "violet",
  "Programmation Orientée Objet": "violet",
  "Développement": "violet",
  Django: "violet",
  Python: "violet",
  Web: "violet",
  "Architecture Logicielle": "violet",
  "Design Patterns": "violet",
  SOLID: "violet",
  "Qualité de Code": "violet",
  "Structures de Données": "violet",
  Algorithmique: "violet",
  "Flux de Contrôle": "violet",
  "Classes & Objets": "violet",
  "Syntaxe & Grammaire": "violet",
  "Logiciel Libre": "violet",

  // Green: Data Science, Stats, Machine Learning
  "Data Science": "green",
  "Data & IA": "green",
  Statistiques: "green",
  "Mathématiques": "green",
  Analytique: "green",
  DataFrames: "green",
  "Parquet & Arrow": "green",
  "Cycle de Vie": "green",
  "Machine Learning": "green",
  "Modélisation": "green",
  Apprentissage: "green",
  Optimisation: "green",
  "Fonction de Perte": "green",
  "Régularisation": "green",
  "Généralisation": "green",
  "Biais-Variance": "green",
  Diagnostic: "green",

  // Magenta: LLM, Deep Learning, AI Agents
  "LLM & IA": "magenta",
  "Deep Learning": "magenta",
  "Agents IA": "magenta",
  "Outils IA": "magenta",
  Transformers: "magenta",
  Attention: "magenta",
  Prompting: "magenta",
  "MCP & Outils": "magenta",
  NLP: "magenta",
  Tokenisation: "magenta",
  "Contexte & Mémoire": "magenta",
  "Génération de Code": "magenta",
  "Modèles Génératifs": "magenta",
  "Espace Latent": "magenta",

  // Blue: UI/UX, Design System
  "UI/UX Design": "blue",
  "UI/UX": "blue",
  "Design System": "blue",
  "Design Atomique": "blue",
  "Design Tokens": "blue",
  Couleurs: "blue",
  Typographie: "blue",
  "Grilles & Layout": "blue",
  Iconographie: "blue",
  "Accessibilité": "blue",
  Ergonomie: "blue",
  Responsive: "blue",
  "CSS & Thèmes": "blue",

  // Yellow: Projects, Research, Methodology, Reference types
  Projets: "yellow",
  Projet: "yellow",
  "Vibe Coding": "yellow",
  "Temps Réel": "yellow",
  Recherche: "yellow",
  "Méthodologie": "yellow",
  "CSL & Citations": "yellow",
  "Rédaction Scientifique": "yellow",
  "Lecture Critique": "yellow",
  "Accès Ouvert": "yellow",
  "Zotero & BibTeX": "yellow",
  "Sources Académiques": "yellow",
  "Veille Scientifique": "yellow",
  "Culture Numérique": "yellow",
  "Productivité": "yellow",
  Supports: "yellow",
  "Aide-Mémoire": "yellow",
  Ressources: "yellow"
};

function normalizeSearchText(str) {
  return String(str ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function extractFolderKey(href) {
  if (!href) return "autres";
  const cleaned = normalizeCourseId(href);
  const parts = cleaned.split("/").filter(Boolean);
  if (parts.length <= 1) return "racine";
  parts.pop();
  return parts.join("/");
}

function resolveFolderMeta(folderKey) {
  if (FOLDER_META[folderKey]) {
    return FOLDER_META[folderKey];
  }
  const readable = folderKey
    .split("/")
    .map(seg => seg.replace(/-/g, " ").replace(/\b\w/g, ch => ch.toUpperCase()))
    .join(" / ");
  return {
    label: readable || "Autres Cours",
    icon: "bi-folder2-open",
    order: 900
  };
}

function getTagTone(tag) {
  return TAG_TONE_MAP[tag] || "cyan";
}

function decodeQuartoCategories(encodedAttr, fallbackText) {
  if (encodedAttr) {
    try {
      const decoded = decodeURIComponent(atob(encodedAttr));
      const items = decoded.split(",").map(s => s.trim()).filter(Boolean);
      if (items.length > 0) return items;
    } catch (_err) {
      // Fallback to text splitting below
    }
  }
  return String(fallbackText ?? "")
    .split(",")
    .map(s => s.trim())
    .filter(Boolean);
}

/**
 * Initializes all Quarto course catalog tables with:
 * - Synced accent-insensitive multi-term search across Title, Tags, Description & Folder
 * - Clickable tag badges, tag dropdown filter, and clearable active tag chip
 * - Collapsible folder group headers inside the table + Group/Flat toggle
 * - Live result count badges on domain tabs
 */
export async function initCourseCatalog(curriculumArg = null) {
  if (typeof document === "undefined") return;

  const listingEls = Array.from(document.querySelectorAll(".quarto-listing"));
  if (listingEls.length === 0) return;

  const curriculum = curriculumArg || getCachedCurriculum() || (await loadCurriculum());

  // Shared state across tabs inside .catalog-tabs
  const sharedState = {
    query: "",
    activeTag: "",
    sortMode: "chronological",
    grouped: true
  };

  const instances = [];

  const syncAllInstances = () => {
    instances.forEach(inst => inst.render());
  };

  listingEls.forEach(listingEl => {
    if (listingEl.dataset.catalogReady === "true") return;
    const table = listingEl.querySelector("table.quarto-listing-table");
    const tbody = table ? table.querySelector("tbody") : null;
    if (!table || !tbody) return;

    listingEl.dataset.catalogReady = "true";
    listingEl.classList.add("apt-datatable", "apt-course-catalog");

    // Hide Quarto's built-in List.js pagination and empty notice (we render our own)
    listingEl.querySelectorAll(".pagination, .listing-no-matching").forEach(el => {
      el.classList.add("d-none");
    });

    // Remove Quarto's raw toolbar(s) so List.js listeners cannot clobber tbody
    listingEl.querySelectorAll(".listing-actions-group, .apt-dt-toolbar").forEach(el => {
      el.remove();
    });

    // Wrap table in responsive container
    table.classList.add("table", "apt-dt-table");
    let tableWrapper = table.parentElement;
    if (!tableWrapper.classList.contains("apt-dt-wrapper")) {
      tableWrapper = document.createElement("div");
      tableWrapper.className = "table-responsive apt-dt-wrapper";
      table.parentElement.insertBefore(tableWrapper, table);
      tableWrapper.appendChild(table);
    }

    // Parse all course rows once
    const rawRows = Array.from(tbody.querySelectorAll("tr"));
    const items = rawRows.map((tr, idx) => {
      const titleLink = tr.querySelector(".listing-title");
      const title = titleLink
        ? titleLink.textContent.trim()
        : (tr.dataset.listingTitleSort || "").trim();
      const href = titleLink ? titleLink.getAttribute("href") || "" : "";
      const folderKey = extractFolderKey(href);
      const folderMeta = resolveFolderMeta(folderKey);

      const catSpan = tr.querySelector(".listing-categories");
      const tags = decodeQuartoCategories(
        tr.dataset.categories,
        catSpan ? catSpan.textContent : ""
      );

      const descEl = tr.querySelector(".listing-description");
      const description = descEl ? descEl.textContent.trim() : "";

      const readingTime = parseInt(tr.dataset.listingReadingTimeSort || "0", 10) || 0;
      const courseId = normalizeCourseId(href);
      const currMeta = curriculum ? curriculum.byId.get(courseId) : null;
      const chronoOrder = currMeta ? currMeta.order : 999 + idx;

      // Replace raw icon string in first column with a colored Solarized Bootstrap Icon badge
      const iconCell = tr.querySelector(".listing-icon") || tr.querySelector("td:first-child");
      if (iconCell && !iconCell.querySelector(".apt-course-icon")) {
        const rawIconText = iconCell.textContent.trim();
        const fallbackTone = DOMAIN_BRANCHES[folderKey]?.tone || "cyan";
        const biName = normalizeBiClass(
          currMeta?.icon || rawIconText,
          folderMeta.icon || "bi-journal-text"
        );
        const iconTone = currMeta?.iconTone || fallbackTone;
        iconCell.innerHTML = renderCourseIconBadge(biName, iconTone);
      }

      // Add chronological badge + compact folder breadcrumb under course title
      if (titleLink && !tr.querySelector(".catalog-row-folder")) {
        const titleTd = titleLink.closest("td");
        if (titleTd) {
          titleTd.classList.add("catalog-td-title");
          if (currMeta) {
            const topMeta = document.createElement("div");
            topMeta.className = "catalog-row-step-line";
            topMeta.innerHTML = `<span class="catalog-chrono-badge" title="Rang chronologique #${currMeta.order} sur ${curriculum.nodes.length}">#${String(currMeta.order).padStart(2, "0")}</span><span class="catalog-step-tag">${currMeta.step}</span>`;
            titleTd.insertBefore(topMeta, titleLink);
          }
          const folderHint = document.createElement("div");
          folderHint.className = "catalog-row-folder";
          folderHint.innerHTML = `<i class="bi ${folderMeta.icon}" aria-hidden="true"></i><span>${folderMeta.label}</span><code class="catalog-folder-code">${folderKey}/</code>`;
          titleTd.appendChild(folderHint);
        }
      }

      // Add compact Prev / Next / Dependencies / Graph strip under description
      if (descEl && currMeta && !tr.querySelector(".catalog-row-deps")) {
        const descTd = descEl.closest("td");
        if (descTd) {
          const prevMeta = currMeta.domainPrevId
            ? curriculum.byId.get(currMeta.domainPrevId)
            : currMeta.prevId
              ? curriculum.byId.get(currMeta.prevId)
              : null;
          const nextMeta = currMeta.domainNextId
            ? curriculum.byId.get(currMeta.domainNextId)
            : currMeta.nextId
              ? curriculum.byId.get(currMeta.nextId)
              : null;

          const prereqNames = currMeta.prereqs
            .map(id => curriculum.byId.get(id)?.title)
            .filter(Boolean);
          const unlockNames = currMeta.unlocks
            .map(id => curriculum.byId.get(id)?.title)
            .filter(Boolean);
          const adjNames = currMeta.adjacent
            .map(a => {
              const p = curriculum.byId.get(a.id);
              return p ? `${p.title} (${a.why})` : "";
            })
            .filter(Boolean);

          const depsBar = document.createElement("div");
          depsBar.className = "catalog-row-deps";

          if (prevMeta) {
            const prevA = document.createElement("a");
            prevA.className = "catalog-dep-link";
            prevA.href = `./${prevMeta.id.split("/").map(encodeURIComponent).join("/")}.html`;
            prevA.title = `Cours précédent : #${String(prevMeta.order).padStart(2, "0")} ${prevMeta.title}`;
            prevA.innerHTML = `<i class="bi bi-arrow-left" aria-hidden="true"></i><span>Préc.</span>`;
            depsBar.appendChild(prevA);
          }

          if (nextMeta) {
            const nextA = document.createElement("a");
            nextA.className = "catalog-dep-link";
            nextA.href = `./${nextMeta.id.split("/").map(encodeURIComponent).join("/")}.html`;
            nextA.title = `Cours suivant : #${String(nextMeta.order).padStart(2, "0")} ${nextMeta.title}`;
            nextA.innerHTML = `<span>Suiv.</span><i class="bi bi-arrow-right" aria-hidden="true"></i>`;
            depsBar.appendChild(nextA);
          }

          const makeGraphFocusChip = (html, tooltip, tone) => {
            const b = document.createElement("button");
            b.type = "button";
            b.className = "catalog-dep-chip";
            b.dataset.tone = tone;
            b.title = tooltip;
            b.innerHTML = html;
            b.addEventListener("click", evt => {
              evt.preventDefault();
              evt.stopPropagation();
              if (window.__aptitekCourseGraph) {
                window.__aptitekCourseGraph.focusCourse(currMeta.id, {
                  animatePan: true,
                  zoomIn: true
                });
              }
            });
            return b;
          };

          if (currMeta.prereqs.length > 0) {
            depsBar.appendChild(
              makeGraphFocusChip(
                `<span>↑ ${currMeta.prereqs.length} prérequis</span>`,
                `Prérequis verticaux : ${prereqNames.join(" · ")} (Cliquer pour voir dans le graphe)`,
                "blue"
              )
            );
          }

          if (currMeta.unlocks.length > 0) {
            depsBar.appendChild(
              makeGraphFocusChip(
                `<span>↓ ${currMeta.unlocks.length} suite${currMeta.unlocks.length > 1 ? "s" : ""}</span>`,
                `Débloque ensuite : ${unlockNames.join(" · ")} (Cliquer pour voir dans le graphe)`,
                "green"
              )
            );
          }

          if (currMeta.adjacent.length > 0) {
            depsBar.appendChild(
              makeGraphFocusChip(
                `<span>↔ ${currMeta.adjacent.length} adjacent${currMeta.adjacent.length > 1 ? "s" : ""}</span>`,
                `Ponts transversaux : ${adjNames.join(" | ")}`,
                "magenta"
              )
            );
          }

          depsBar.appendChild(
            makeGraphFocusChip(
              `<i class="bi bi-diagram-3" aria-hidden="true"></i><span>Graphe</span>`,
              `Localiser « ${title} » et ses dépendances dans le graphe interactif`,
              "cyan"
            )
          );

          descTd.appendChild(depsBar);
        }
      }

      // Render interactive tag buttons inside .listing-categories
      const tagButtons = [];
      if (catSpan) {
        catSpan.dataset.formatted = "true";
        catSpan.innerHTML = "";
        const wrap = document.createElement("div");
        wrap.className = "catalog-tag-list";
        tags.forEach(tag => {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "listing-category catalog-tag-btn";
          btn.dataset.category = tag;
          btn.dataset.tagTone = getTagTone(tag);
          btn.title = `Filtrer par le tag « ${tag} »`;
          btn.textContent = tag;
          btn.addEventListener("click", evt => {
            evt.preventDefault();
            evt.stopPropagation();
            sharedState.activeTag = sharedState.activeTag === tag ? "" : tag;
            syncAllInstances();
          });
          wrap.appendChild(btn);
          tagButtons.push(btn);
        });
        catSpan.appendChild(wrap);
      }

      const searchHaystack = normalizeSearchText(
        [
          title,
          currMeta ? `#${currMeta.order} ${currMeta.step}` : "",
          tags.join(" "),
          description,
          folderMeta.label,
          folderKey
        ].join(" ")
      );

      return {
        index: idx,
        tr,
        title,
        href,
        courseId,
        chronoOrder,
        folderKey,
        folderMeta,
        tags,
        tagButtons,
        description,
        readingTime,
        searchHaystack
      };
    });

    // Collect distinct folders & tags in this tab
    const folderKeys = Array.from(new Set(items.map(it => it.folderKey))).sort(
      (a, b) => resolveFolderMeta(a).order - resolveFolderMeta(b).order || a.localeCompare(b, "fr")
    );
    const collapsedFolders = new Set();

    const tagCounts = new Map();
    items.forEach(it => {
      it.tags.forEach(t => {
        tagCounts.set(t, (tagCounts.get(t) || 0) + 1);
      });
    });
    const sortedTags = Array.from(tagCounts.keys()).sort((a, b) =>
      a.localeCompare(b, "fr", { sensitivity: "base" })
    );

    // Replace sortable header link so List.js doesn't intercept clicks
    const ths = table.querySelectorAll("thead th");
    let titleSortBtn = null;
    if (ths[0]) ths[0].classList.add("listing-icon");
    if (ths[1]) {
      ths[1].innerHTML = "";
      titleSortBtn = document.createElement("button");
      titleSortBtn.type = "button";
      titleSortBtn.className = "catalog-th-sort-btn";
      titleSortBtn.innerHTML = `<span>Cours</span><i class="bi bi-arrow-down-up catalog-sort-indicator" aria-hidden="true"></i>`;
      titleSortBtn.addEventListener("click", () => {
        if (sharedState.sortMode === "title-asc") {
          sharedState.sortMode = "title-desc";
        } else {
          sharedState.sortMode = "title-asc";
        }
        syncAllInstances();
      });
      ths[1].appendChild(titleSortBtn);
    }

    // Build custom toolbar
    const toolbar = document.createElement("div");
    toolbar.className = "apt-dt-toolbar catalog-toolbar";

    // 1. Search box with clear button
    const searchWrap = document.createElement("div");
    searchWrap.className = "apt-dt-search-wrap catalog-search-wrap";

    const searchIcon = document.createElement("i");
    searchIcon.className = "bi bi-search apt-dt-search-icon";
    searchIcon.setAttribute("aria-hidden", "true");

    const searchInput = document.createElement("input");
    searchInput.type = "text";
    searchInput.className = "apt-dt-search-input";
    searchInput.placeholder = "Rechercher titre, tag, description, dossier…";
    searchInput.setAttribute("aria-label", "Rechercher un cours par titre, tag, description ou dossier");

    const clearSearchBtn = document.createElement("button");
    clearSearchBtn.type = "button";
    clearSearchBtn.className = "catalog-search-clear d-none";
    clearSearchBtn.setAttribute("aria-label", "Effacer la recherche");
    clearSearchBtn.innerHTML = `<i class="bi bi-x-lg" aria-hidden="true"></i>`;

    searchInput.addEventListener("input", () => {
      sharedState.query = searchInput.value;
      syncAllInstances();
    });

    clearSearchBtn.addEventListener("click", () => {
      sharedState.query = "";
      syncAllInstances();
      searchInput.focus();
    });

    searchWrap.appendChild(searchIcon);
    searchWrap.appendChild(searchInput);
    searchWrap.appendChild(clearSearchBtn);
    toolbar.appendChild(searchWrap);

    // 2. Active Tag Chip (hidden when no tag selected)
    const activeTagChip = document.createElement("button");
    activeTagChip.type = "button";
    activeTagChip.className = "catalog-active-tag-chip d-none";
    activeTagChip.title = "Retirer le filtre de tag";
    activeTagChip.addEventListener("click", () => {
      sharedState.activeTag = "";
      syncAllInstances();
    });
    toolbar.appendChild(activeTagChip);

    // 3. Controls group on the right
    const controlsRight = document.createElement("div");
    controlsRight.className = "catalog-toolbar-actions";

    // Tag Select Dropdown
    const tagSelect = document.createElement("select");
    tagSelect.className = "apt-dt-filter catalog-tag-select";
    tagSelect.setAttribute("aria-label", "Filtrer par tag");
    tagSelect.addEventListener("change", () => {
      sharedState.activeTag = tagSelect.value;
      syncAllInstances();
    });
    controlsRight.appendChild(tagSelect);

    // Sort Select Dropdown
    const sortSelect = document.createElement("select");
    sortSelect.className = "apt-dt-filter catalog-sort-select";
    sortSelect.setAttribute("aria-label", "Trier les cours");
    [
      { value: "chronological", label: "Tri : Ordre chronologique" },
      { value: "folder", label: "Tri : Dossier (A → Z)" },
      { value: "title-asc", label: "Tri : Titre (A → Z)" },
      { value: "title-desc", label: "Tri : Titre (Z → A)" },
      { value: "reading-asc", label: "Tri : Temps de lecture" }
    ].forEach(optDef => {
      const opt = document.createElement("option");
      opt.value = optDef.value;
      opt.textContent = optDef.label;
      sortSelect.appendChild(opt);
    });
    sortSelect.addEventListener("change", () => {
      sharedState.sortMode = sortSelect.value;
      syncAllInstances();
    });
    controlsRight.appendChild(sortSelect);

    // Quick Jump to Interactive Dependency Graph Tab
    const openGraphBtn = document.createElement("button");
    openGraphBtn.type = "button";
    openGraphBtn.className = "catalog-action-btn catalog-graph-jump-btn";
    openGraphBtn.title = "Basculer vers le graphe interactif des dépendances (arbre/buisson)";
    openGraphBtn.innerHTML = `<i class="bi bi-diagram-3-fill" aria-hidden="true"></i><span>Graphe</span>`;
    openGraphBtn.addEventListener("click", () => {
      if (window.__aptitekCourseGraph) {
        const firstId = items[0]?.courseId || "informatique/histoire";
        window.__aptitekCourseGraph.focusCourse(firstId, { animatePan: true, zoomIn: false });
      }
    });
    controlsRight.appendChild(openGraphBtn);

    // Group vs Flat Toggle Button
    const groupToggleBtn = document.createElement("button");
    groupToggleBtn.type = "button";
    groupToggleBtn.className = "catalog-action-btn";
    groupToggleBtn.addEventListener("click", () => {
      sharedState.grouped = !sharedState.grouped;
      syncAllInstances();
    });
    controlsRight.appendChild(groupToggleBtn);

    // Collapse / Expand All Button (useful when multiple folders exist)
    const foldAllBtn = document.createElement("button");
    foldAllBtn.type = "button";
    foldAllBtn.className = "catalog-action-btn";
    if (folderKeys.length < 2) {
      foldAllBtn.classList.add("d-none");
    }
    foldAllBtn.addEventListener("click", () => {
      const allCollapsed = folderKeys.every(k => collapsedFolders.has(k));
      if (allCollapsed) {
        collapsedFolders.clear();
      } else {
        folderKeys.forEach(k => collapsedFolders.add(k));
      }
      renderInstance();
    });
    controlsRight.appendChild(foldAllBtn);

    toolbar.appendChild(controlsRight);
    listingEl.insertBefore(toolbar, tableWrapper);

    // Pre-build reusable folder header rows & empty state row
    const groupRowMap = new Map();
    folderKeys.forEach(folderKey => {
      const meta = resolveFolderMeta(folderKey);
      const totalInFolder = items.filter(it => it.folderKey === folderKey).length;
      const gtr = document.createElement("tr");
      gtr.className = "catalog-group-row";
      gtr.dataset.folder = folderKey;

      const gtd = document.createElement("td");
      gtd.colSpan = 4;
      gtd.innerHTML = `
        <div class="catalog-group-header">
          <i class="bi bi-chevron-down catalog-group-chevron" aria-hidden="true"></i>
          <span class="catalog-group-icon"><i class="bi ${meta.icon}" aria-hidden="true"></i></span>
          <span class="catalog-group-title">${meta.label}</span>
          <code class="catalog-folder-code">${folderKey}/</code>
          <span class="catalog-group-count"></span>
        </div>
      `;

      gtr.addEventListener("click", () => {
        if (collapsedFolders.has(folderKey)) {
          collapsedFolders.delete(folderKey);
        } else {
          collapsedFolders.add(folderKey);
        }
        renderInstance();
      });

      groupRowMap.set(folderKey, {
        tr: gtr,
        countEl: gtd.querySelector(".catalog-group-count"),
        total: totalInFolder
      });
      gtr.appendChild(gtd);
    });

    const emptyRow = document.createElement("tr");
    emptyRow.className = "catalog-empty-row d-none";
    const emptyTd = document.createElement("td");
    emptyTd.colSpan = 4;
    emptyTd.className = "apt-dt-empty";
    emptyTd.innerHTML = `
      <div class="catalog-empty-content">
        <i class="bi bi-search catalog-empty-icon" aria-hidden="true"></i>
        <p class="catalog-empty-text">Aucun cours ne correspond à vos critères dans cet onglet.</p>
        <button type="button" class="catalog-reset-btn">Réinitialiser la recherche et les filtres</button>
      </div>
    `;
    emptyTd.querySelector(".catalog-reset-btn").addEventListener("click", () => {
      sharedState.query = "";
      sharedState.activeTag = "";
      syncAllInstances();
    });
    emptyRow.appendChild(emptyTd);

    // Footer with summary count & reset link
    const footer = document.createElement("div");
    footer.className = "apt-dt-footer catalog-footer";
    const footerCount = document.createElement("span");
    footerCount.className = "apt-dt-count";
    const footerReset = document.createElement("button");
    footerReset.type = "button";
    footerReset.className = "catalog-footer-reset d-none";
    footerReset.innerHTML = `<i class="bi bi-arrow-counterclockwise" aria-hidden="true"></i> Réinitialiser les filtres`;
    footerReset.addEventListener("click", () => {
      sharedState.query = "";
      sharedState.activeTag = "";
      syncAllInstances();
    });
    footer.appendChild(footerCount);
    footer.appendChild(footerReset);
    listingEl.appendChild(footer);

    // Find matching Bootstrap Tab button to display live count badge
    const pane = listingEl.closest(".tab-pane");
    const tabBtn = pane
      ? document.querySelector(`[data-bs-target="#${pane.id}"], [aria-controls="${pane.id}"]`)
      : null;
    let tabBadge = null;
    if (tabBtn) {
      tabBadge = tabBtn.querySelector(".catalog-tab-count");
      if (!tabBadge) {
        tabBadge = document.createElement("span");
        tabBadge.className = "catalog-tab-count";
        tabBtn.appendChild(tabBadge);
      }
    }

    function populateTagDropdown() {
      const currentTag = sharedState.activeTag;
      tagSelect.innerHTML = "";

      const allOpt = document.createElement("option");
      allOpt.value = "";
      allOpt.textContent = `Tous les tags (${sortedTags.length})`;
      tagSelect.appendChild(allOpt);

      let foundActive = false;
      sortedTags.forEach(tag => {
        const opt = document.createElement("option");
        opt.value = tag;
        opt.textContent = `${tag} (${tagCounts.get(tag)})`;
        if (tag === currentTag) {
          opt.selected = true;
          foundActive = true;
        }
        tagSelect.appendChild(opt);
      });

      // If activeTag was clicked in another tab and doesn't exist in this tab, show it cleanly
      if (currentTag && !foundActive) {
        const externalOpt = document.createElement("option");
        externalOpt.value = currentTag;
        externalOpt.textContent = `${currentTag} (0)`;
        externalOpt.selected = true;
        tagSelect.appendChild(externalOpt);
      }
    }

    function compareItems(a, b) {
      if (sharedState.sortMode === "chronological") {
        return (a.chronoOrder - b.chronoOrder) || a.title.localeCompare(b.title, "fr", { sensitivity: "base", numeric: true });
      }
      if (sharedState.sortMode === "title-desc") {
        return b.title.localeCompare(a.title, "fr", { sensitivity: "base", numeric: true });
      }
      if (sharedState.sortMode === "reading-asc") {
        return (a.readingTime - b.readingTime) || a.title.localeCompare(b.title, "fr", { sensitivity: "base" });
      }
      return a.title.localeCompare(b.title, "fr", { sensitivity: "base", numeric: true });
    }

    function renderInstance() {
      const queryNorm = normalizeSearchText(sharedState.query);
      const queryTokens = queryNorm ? queryNorm.split(/\s+/).filter(Boolean) : [];
      const hasFilter = queryTokens.length > 0 || Boolean(sharedState.activeTag);

      // Sync toolbar UI controls without re-triggering input loops
      if (document.activeElement !== searchInput && searchInput.value !== sharedState.query) {
        searchInput.value = sharedState.query;
      } else if (searchInput.value !== sharedState.query && sharedState.query === "") {
        searchInput.value = "";
      }
      clearSearchBtn.classList.toggle("d-none", !sharedState.query);

      populateTagDropdown();
      sortSelect.value = sharedState.sortMode;

      // Active tag chip
      if (sharedState.activeTag) {
        activeTagChip.classList.remove("d-none");
        activeTagChip.dataset.tagTone = getTagTone(sharedState.activeTag);
        activeTagChip.innerHTML = "";
        const iconTag = document.createElement("i");
        iconTag.className = "bi bi-tag-fill";
        iconTag.setAttribute("aria-hidden", "true");
        const labelSpan = document.createElement("span");
        labelSpan.textContent = sharedState.activeTag;
        const iconClose = document.createElement("i");
        iconClose.className = "bi bi-x";
        iconClose.setAttribute("aria-hidden", "true");
        activeTagChip.append(iconTag, labelSpan, iconClose);
      } else {
        activeTagChip.classList.add("d-none");
      }

      // Column sort indicator
      if (titleSortBtn) {
        const iconEl = titleSortBtn.querySelector(".catalog-sort-indicator");
        if (iconEl) {
          iconEl.className =
            sharedState.sortMode === "title-asc"
              ? "bi bi-sort-alpha-down catalog-sort-indicator is-sorted"
              : sharedState.sortMode === "title-desc"
                ? "bi bi-sort-alpha-up-alt catalog-sort-indicator is-sorted"
                : "bi bi-arrow-down-up catalog-sort-indicator";
        }
      }

      // View mode toggle state
      listingEl.dataset.viewMode = sharedState.grouped ? "grouped" : "flat";
      groupToggleBtn.classList.toggle("is-active", sharedState.grouped);
      groupToggleBtn.innerHTML = sharedState.grouped
        ? `<i class="bi bi-folder2-open" aria-hidden="true"></i><span>Par dossier</span>`
        : `<i class="bi bi-list-ul" aria-hidden="true"></i><span>Liste plate</span>`;
      groupToggleBtn.title = sharedState.grouped
        ? "Affichage groupé par dossier (cliquer pour passer en liste plate)"
        : "Affichage en liste plate (cliquer pour grouper par dossier)";

      // Collapse/expand all button state
      if (folderKeys.length >= 2) {
        foldAllBtn.classList.toggle("d-none", !sharedState.grouped || hasFilter);
        const allCollapsed = folderKeys.every(k => collapsedFolders.has(k));
        foldAllBtn.innerHTML = allCollapsed
          ? `<i class="bi bi-arrows-expand" aria-hidden="true"></i><span>Tout déplier</span>`
          : `<i class="bi bi-arrows-collapse" aria-hidden="true"></i><span>Tout plier</span>`;
      }

      // Filter items
      const matchedItems = [];
      items.forEach(item => {
        const matchesQuery =
          queryTokens.length === 0 ||
          queryTokens.every(tok => item.searchHaystack.includes(tok));
        const matchesTag =
          !sharedState.activeTag || item.tags.includes(sharedState.activeTag);

        // Highlight active tag button in row
        item.tagButtons.forEach(btn => {
          btn.classList.toggle("is-active", btn.dataset.category === sharedState.activeTag);
        });

        if (matchesQuery && matchesTag) {
          matchedItems.push(item);
        }
      });

      // Rebuild tbody cleanly in sorted/grouped order
      const frag = document.createDocumentFragment();
      let visibleFoldersCount = 0;

      if (matchedItems.length === 0) {
        emptyRow.classList.remove("d-none");
        frag.appendChild(emptyRow);
      } else {
        emptyRow.classList.add("d-none");

        if (sharedState.grouped) {
          folderKeys.forEach(folderKey => {
            const groupItems = matchedItems
              .filter(it => it.folderKey === folderKey)
              .sort(compareItems);

            if (groupItems.length === 0) return;
            visibleFoldersCount += 1;

            const groupEntry = groupRowMap.get(folderKey);
            // Auto-expand matching groups while a search or tag filter is active
            const isCollapsed = !hasFilter && collapsedFolders.has(folderKey);

            if (groupEntry) {
              groupEntry.tr.dataset.collapsed = isCollapsed ? "true" : "false";
              groupEntry.tr.classList.toggle("is-collapsed", isCollapsed);
              groupEntry.countEl.textContent = hasFilter
                ? `${groupItems.length} / ${groupEntry.total} cours`
                : `${groupItems.length} cours`;
              frag.appendChild(groupEntry.tr);
            }

            groupItems.forEach(item => {
              item.tr.classList.toggle("d-none", isCollapsed);
              item.tr.classList.add("catalog-grouped-item");
              frag.appendChild(item.tr);
            });
          });
        } else {
          const flatSorted = [...matchedItems].sort((a, b) => {
            if (sharedState.sortMode === "chronological") {
              return (a.chronoOrder - b.chronoOrder) || a.title.localeCompare(b.title, "fr");
            }
            if (sharedState.sortMode === "folder") {
              const folderCmp =
                a.folderMeta.order - b.folderMeta.order ||
                a.folderKey.localeCompare(b.folderKey, "fr");
              if (folderCmp !== 0) return folderCmp;
            }
            return compareItems(a, b);
          });

          const seenFolders = new Set();
          flatSorted.forEach(item => {
            seenFolders.add(item.folderKey);
            item.tr.classList.remove("d-none", "catalog-grouped-item");
            frag.appendChild(item.tr);
          });
          visibleFoldersCount = seenFolders.size;
        }
      }

      tbody.innerHTML = "";
      tbody.appendChild(frag);

      // Update footer summary
      const folderWord = visibleFoldersCount > 1 ? "dossiers" : "dossier";
      footerCount.textContent = hasFilter
        ? `${matchedItems.length} / ${items.length} cours affichés (${visibleFoldersCount} ${folderWord})`
        : `${items.length} cours répartis dans ${folderKeys.length} ${folderKeys.length > 1 ? "dossiers" : "dossier"}`;
      footerReset.classList.toggle("d-none", !hasFilter);

      // Update live count pill on corresponding domain tab
      if (tabBadge) {
        tabBadge.textContent = String(matchedItems.length);
        tabBadge.classList.toggle("is-filtered", hasFilter && matchedItems.length > 0);
        if (tabBtn) {
          tabBtn.classList.toggle("has-zero-matches", hasFilter && matchedItems.length === 0);
        }
      }
    }

    instances.push({ render: renderInstance });
  });

  syncAllInstances();
}
