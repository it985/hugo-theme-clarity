/**
 * Run hugo with an absolute HUGO_CACHEDIR (Windows-friendly).
 * Also prepends .tools/hugo when present (CI ensure-hugo).
 * Usage: node scripts/run-hugo.js [hugo args...]
 */
const { spawnSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const toolBin = path.join(root, ".tools", "hugo");
const env = {
  ...process.env,
  HUGO_CACHEDIR: process.env.HUGO_CACHEDIR || path.join(root, ".hugo_cache"),
};
if (fs.existsSync(toolBin)) {
  env.PATH = toolBin + path.delimiter + (env.PATH || "");
}

const args = process.argv.slice(2);
const result = spawnSync("hugo", args, {
  cwd: root,
  env,
  stdio: "inherit",
  shell: false,
});

if (result.error) {
  console.error(result.error);
  process.exit(1);
}
process.exit(result.status == null ? 1 : result.status);
