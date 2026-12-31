--[[
  curriculum.lua — Compile-Time Curriculum Graph Builder (Single Source of Truth)
  ===============================================================================
  Reads course metadata (`title`, `description`, `icon`, `icon-tone`, `order`,
  `step`, `ring`, `prereqs`, `adjacent`) directly from all `.qmd` frontmatters
  in the project:
    1. Emits `_site/curriculum-graph.json` for individual course pages.
    2. Embeds `<script id="aptitek-curriculum-ssot" type="application/json">`
       directly inside `index.html` for instant 0-latency catalog & graph startup.
    3. Injects `<meta name="aptitek-course-id">` & `<meta name="aptitek-root-offset">`
       on every rendered course page.
--]]

local SKIP_DIRS = {
  [".git"] = true,
  [".quarto"] = true,
  ["_site"] = true,
  ["_extensions"] = true,
  ["legacy"] = true,
  ["tests"] = true,
  ["archive"] = true,
  ["node_modules"] = true,
  ["scratch"] = true,
  [".venv"] = true,
  ["assets"] = true,
  ["styles"] = true,
  ["theme"] = true,
  ["scripts"] = true,
}

local SKIP_FILES = {
  ["index.qmd"] = true,
  ["demo.qmd"] = true,
}

local function stringify_val(v, fallback)
  if v == nil then return fallback or "" end
  local s = pandoc.utils.stringify(v)
  if s == "" then return fallback or "" end
  return s
end

local function normalize_slashes(p)
  return (p:gsub("\\", "/"))
end

local function scan_qmd_files(base_dir, rel_dir, acc)
  local current_dir = rel_dir == "" and base_dir or (base_dir .. "/" .. rel_dir)
  local ok, entries = pcall(pandoc.system.list_directory, current_dir)
  if not ok or not entries then return end

  table.sort(entries)
  for _, name in ipairs(entries) do
    if not SKIP_DIRS[name] and not name:match("^%.") then
      local rel_path = rel_dir == "" and name or (rel_dir .. "/" .. name)
      local full_path = base_dir .. "/" .. rel_path
      local sub_ok, sub_entries = pcall(pandoc.system.list_directory, full_path)
      if sub_ok and sub_entries ~= nil then
        scan_qmd_files(base_dir, rel_path, acc)
      elseif name:match("%.qmd$") and not SKIP_FILES[name] then
        table.insert(acc, { full = full_path, rel = rel_path })
      end
    end
  end
end

local function parse_qmd_frontmatter(full_path, rel_path)
  local fh = io.open(full_path, "rb")
  if not fh then return nil end
  -- Read first 8 KB (more than enough for any YAML frontmatter)
  local head = fh:read(8192) or ""
  fh:close()

  local fm = head:match("^%-%-%-\r?\n(.-)\r?\n%-%-%-")
  if not fm then return nil end

  local ok, doc = pcall(pandoc.read, "---\n" .. fm .. "\n---\n", "markdown")
  if not ok or not doc or not doc.meta then return nil end

  local m = doc.meta
  local course_id = normalize_slashes(rel_path):gsub("%.qmd$", "")
  local order_num = tonumber(stringify_val(m["order"], "999")) or 999
  local ring_num = tonumber(stringify_val(m["ring"], "3")) or 3

  local prereqs = {}
  if m["prereqs"] and type(m["prereqs"]) == "table" then
    for _, item in ipairs(m["prereqs"]) do
      local pid = stringify_val(item, "")
      if pid ~= "" then
        table.insert(prereqs, pid)
      end
    end
  end

  local adjacent = {}
  if m["adjacent"] and type(m["adjacent"]) == "table" then
    for _, item in ipairs(m["adjacent"]) do
      if type(item) == "table" and item["id"] then
        local aid = stringify_val(item["id"], "")
        local why = stringify_val(item["why"], "")
        if aid ~= "" then
          table.insert(adjacent, { id = aid, why = why })
        end
      end
    end
  end

  return {
    id = course_id,
    title = stringify_val(m["title"], course_id),
    description = stringify_val(m["description"], ""),
    icon = stringify_val(m["icon"], "bi-journal-text"),
    iconTone = stringify_val(m["icon-tone"], "cyan"),
    order = order_num,
    step = stringify_val(m["step"], ""),
    ring = ring_num,
    prereqs = prereqs,
    adjacent = adjacent,
  }
end

local cached_json = nil

local function build_curriculum_json(project_dir)
  if cached_json then return cached_json end
  local files = {}
  scan_qmd_files(project_dir, "", files)

  local courses = {}
  for _, f in ipairs(files) do
    local parsed = parse_qmd_frontmatter(f.full, f.rel)
    if parsed then
      table.insert(courses, parsed)
    end
  end

  table.sort(courses, function(a, b)
    if a.order ~= b.order then return a.order < b.order end
    return a.id < b.id
  end)

  cached_json = quarto.json.encode(courses)
  return cached_json
end

local function write_if_changed(filepath, content)
  local existing = nil
  local rf = io.open(filepath, "rb")
  if rf then
    existing = rf:read("*a")
    rf:close()
  end
  if existing == content then return end
  local wf = io.open(filepath, "wb")
  if wf then
    wf:write(content)
    wf:close()
  end
end

function Pandoc(doc)
  if not quarto.doc.is_format("html") then
    return doc
  end

  local project_dir = normalize_slashes(os.getenv("QUARTO_PROJECT_DIR") or quarto.project.directory or ".")
  project_dir = project_dir:gsub("/+$", "")
  local output_dir = normalize_slashes(
    os.getenv("QUARTO_PROJECT_OUTPUT_DIR")
      or (quarto.project and quarto.project.output_directory)
      or (project_dir .. "/_site")
  ):gsub("/+$", "")

  local json_payload = build_curriculum_json(project_dir)
  write_if_changed(output_dir .. "/curriculum-graph.json", json_payload)

  local input_file = normalize_slashes(quarto.doc.input_file or "")
  local rel_input = input_file
  if input_file:sub(1, #project_dir + 1) == (project_dir .. "/") then
    rel_input = input_file:sub(#project_dir + 2)
  end

  if rel_input == "index.qmd" then
    local script_block = pandoc.RawBlock(
      "html",
      '<script id="aptitek-curriculum-ssot" type="application/json">' .. json_payload .. "</script>"
    )
    table.insert(doc.blocks, 1, script_block)
  else
    local course_id = rel_input:gsub("%.qmd$", "")
    local _, slash_count = course_id:gsub("/", "")
    local root_offset = slash_count > 0 and string.rep("../", slash_count) or "./"
    quarto.doc.include_text(
      "in-header",
      string.format(
        '<meta name="aptitek-course-id" content="%s">\n<meta name="aptitek-root-offset" content="%s">\n<meta name="quarto:offset" content="%s">',
        course_id,
        root_offset,
        root_offset
      )
    )
  end

  return doc
end
