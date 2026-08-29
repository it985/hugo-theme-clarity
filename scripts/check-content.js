const fs = require("fs");
const path = require("path");
const root = path.resolve(__dirname, "..");
const contentRoot = path.join(root, "content");
const errors = [];
const warnings = [];
function walk(dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.name.startsWith(".")) continue;
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(p, out);
    else if (ent.name.endsWith(".md")) out.push(p);
  }
  return out;
}
const files = walk(contentRoot);
const byUrl = new Map();
const rootAllow = new Set(["about.md", "essay.md", "link.md"]);
const fmRe = /^---\r?\n([\s\S]*?)\r?\n---/;
for (const file of files) {
  const rel = path.relative(contentRoot, file).split(path.sep).join("/");
  const base = path.basename(file);
  const text = fs.readFileSync(file, "utf8");
  const fm = text.match(fmRe);
  if (!fm) continue;
  const body = fm[1];
  const um = body.match(/^url:\s*(.+)$/m);
  const url = um ? um[1].trim().replace(/^["']|["']$/g, "") : "";
  if (url) {
    if (!byUrl.has(url)) byUrl.set(url, []);
    byUrl.get(url).push(rel);
  }
  if (!rel.includes("/") && !rootAllow.has(base) && base !== "_index.md") {
    if (/^(title|date|categories|tags|url):/m.test(body)) {
      errors.push("文章请放在 content/posts/ 下，不要放在 content 根目录: " + rel + (url ? " (url: " + url + ")" : ""));
    }
  }
}
for (const [url, list] of byUrl.entries()) {
  if (list.length > 1) errors.push("重复 url " + url + " => " + list.join(", "));
}
for (const file of files) {
  const rel = path.relative(contentRoot, file).split(path.sep).join("/");
  if (!rel.startsWith("posts/") || rel === "posts/_index.md") continue;
  const text = fs.readFileSync(file, "utf8");
  const fm = text.match(fmRe);
  if (!fm) continue;
  if (!/^url:\s*\S+/m.test(fm[1])) warnings.push("缺少 url 字段: " + rel);
}
for (const w of warnings) console.warn("[check-content] WARN", w);
if (errors.length) {
  for (const e of errors) console.error("[check-content] ERROR", e);
  process.exit(1);
}
console.log("[check-content] ok files=" + files.length + " urls=" + byUrl.size + " warnings=" + warnings.length);
