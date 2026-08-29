/**
 * Normalize content/posts/*.md front matter + light body cleanup.
 */
const fs = require("fs");
const path = require("path");

const dir = path.join(__dirname, "..", "content", "posts");
const files = fs.readdirSync(dir).filter((f) => f.endsWith(".md") && f !== "_index.md");

function stripYamlScalar(val) {
  let s = String(val ?? "").trim();
  if ((s.startsWith('"') && s.endsWith('"') && s.length >= 2) || (s.startsWith("'") && s.endsWith("'") && s.length >= 2)) {
    const quote = s[0];
    s = s.slice(1, -1);
    if (quote === '"') {
      // Fix over-escaped sequences from repeated normalizations first
      s = s.replace(/\\+"/g, '"');
      s = s.replace(/\\n/g, "\n").replace(/\\t/g, "\t");
      // remaining doubled backslashes
      while (s.includes("\\\\")) s = s.replace(/\\\\/g, "\\");
    } else {
      s = s.replace(/''/g, "'");
    }
  }
  // Also clean if value somehow still has over-escaped quotes outside full quoting path
  s = s.replace(/\\+"/g, '"');
  return s;
}

function yamlDouble(str) {
  let s = String(str ?? "");
  s = s
    .replace(/\u00a0/g, " ")
    .replace(/[\u200b\u200c\u200d\ufeff]/g, "")
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .trim();
  // ensure we don't start from already-escaped text
  s = s.replace(/\\+"/g, '"');
  while (s.includes("\\\\")) s = s.replace(/\\\\/g, "\\");
  s = s.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
  return `"${s}"`;
}

function parseFm(fm) {
  const lines = fm.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
  const data = {
    title: null, date: null, draft: false, description: null, image: null,
    categories: [], tags: [], recommend: null, url: null, extra: [],
  };
  let i = 0; let mode = null;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    const listItem = line.match(/^\s*-\s+(.*)$/);
    if (mode && listItem) {
      data[mode].push(stripYamlScalar(listItem[1]));
      i++; continue;
    }
    mode = null;
    const kv = line.match(/^([A-Za-z0-9_]+):\s*(.*)$/);
    if (!kv) { data.extra.push(line); i++; continue; }
    const key = kv[1];
    const val = kv[2];
    if (key === "categories" || key === "tags") {
      const rest = val.trim();
      if (!rest) { mode = key; i++; continue; }
      if (rest.startsWith("[") && rest.endsWith("]")) {
        const inner = rest.slice(1, -1).trim();
        data[key] = inner
          ? inner.split(",").map((s) => stripYamlScalar(s.trim())).filter(Boolean)
          : [];
      } else data[key] = [stripYamlScalar(rest)];
      i++; continue;
    }
    const raw = stripYamlScalar(val);
    if (key === "title") data.title = raw;
    else if (key === "date") data.date = raw;
    else if (key === "draft") data.draft = /^(true|yes|1)$/i.test(raw);
    else if (key === "description") data.description = raw;
    else if (key === "image") data.image = raw;
    else if (key === "url") data.url = raw.replace(/\/+$/, "") || raw;
    else if (key === "recommend") data.recommend = raw;
    else if (key === "featured") {
      if (/^(true|yes|1)$/i.test(raw) && data.recommend == null) data.recommend = "1";
      else data.extra.push(line);
    } else data.extra.push(line);
    i++;
  }
  return data;
}

function buildFm(data) {
  const out = ["---"];
  out.push(`title: ${yamlDouble(data.title || "")}`);
  if (data.date) out.push(`date: ${data.date}`);
  out.push(`draft: ${data.draft ? "true" : "false"}`);
  if (data.description) out.push(`description: ${yamlDouble(data.description)}`);
  if (data.image) out.push(`image: ${data.image}`);
  if (data.categories?.length) {
    out.push("categories:");
    for (const c of data.categories) out.push(`  - ${yamlDouble(c)}`);
  }
  if (data.tags?.length) {
    out.push("tags:");
    for (const t of data.tags) out.push(`  - ${yamlDouble(t)}`);
  }
  if (data.recommend != null && data.recommend !== "" && data.recommend !== "false") {
    const n = Number(data.recommend);
    if (!Number.isNaN(n) && String(n) === String(data.recommend).trim()) out.push(`recommend: ${n}`);
    else if (/^(true|yes)$/i.test(String(data.recommend))) out.push(`recommend: 1`);
    else out.push(`recommend: ${yamlDouble(data.recommend)}`);
  }
  if (data.url) out.push(`url: ${data.url}`);
  for (const line of data.extra || []) if (line?.trim()) out.push(line);
  out.push("---");
  return out.join("\n");
}

function cleanBody(body) {
  let b = String(body || "");
  b = b.replace(/^\uFEFF/, "");
  b = b.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  b = b.replace(/\u00a0/g, " ");
  b = b.replace(/[\u200b\u200c\u200d\ufeff]/g, "");
  b = b.split("\n").map((l) => l.replace(/[ \t]+$/g, "")).join("\n");
  b = b.replace(/\n{4,}/g, "\n\n\n");
  b = b.replace(/^(\d+)\.\s{2,}/gm, "$1. ");
  b = b.replace(/^(\s{0,3})-\s{2,}/gm, "$1- ");
  b = b.replace(
    /> master，这是我的\[小站\]\((https?:\/\/[^)]+)\)\s+\1\s*,\s*欢迎访问哦~~/g,
    "> master，这是我的[小站]($1)，欢迎访问哦~~"
  );
  b = b.replace(
    /> master，这是我的\[小站\]\((https?:\/\/[^)]+)\)\s+https?:\/\/\S+\s*,\s*欢迎访问哦~~/g,
    "> master，这是我的[小站]($1)，欢迎访问哦~~"
  );
  b = b.replace(/^\n+/, "");
  if (b.length) b = "\n\n" + b;
  else b = "\n";
  if (!b.endsWith("\n")) b += "\n";
  return b;
}

function normalizeFile(fp) {
  let text = fs.readFileSync(fp, "utf8").replace(/^\uFEFF/, "");
  const m = text.match(/^---\n([\s\S]*?)\n---(?:\n|$)/);
  if (!m) return false;
  const data = parseFm(m[1]);
  if (!data.url) data.url = "/archives/" + path.basename(fp).replace(/\.md$/, "");
  const next = buildFm(data) + cleanBody(text.slice(m[0].length));
  const prev = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  if (next !== prev) {
    fs.writeFileSync(fp, next, "utf8");
    return true;
  }
  return false;
}

let changed = 0;
for (const f of files) if (normalizeFile(path.join(dir, f))) changed++;
console.log("changed", changed, "of", files.length);

let changed2 = 0;
for (const f of files) if (normalizeFile(path.join(dir, f))) changed2++;
console.log("second-pass-changed", changed2);

// sample
const sample = fs.readFileSync(path.join(dir, "0c62374a.md"), "utf8");
const dline = sample.split(/\n/).find((l) => l.startsWith("description:"));
const i = dline.indexOf("无故事");
console.log("sample", JSON.stringify(dline.slice(i - 12, i + 18)));
