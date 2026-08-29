/**
 * CI build entry for Vercel / Cloudflare / EdgeOne:
 * ensure Hugo Extended, then full npm run build (pagefind + redirects).
 */
const { spawnSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const binDir = path.join(root, ".tools", "hugo");

function run(cmd, args) {
  const r = spawnSync(cmd, args, {
    cwd: root,
    env: process.env,
    stdio: "inherit",
    shell: false,
  });
  if (r.error) {
    console.error(r.error);
    process.exit(1);
  }
  if (r.status) process.exit(r.status);
}

run("node", [path.join("scripts", "ensure-hugo.js")]);

if (fs.existsSync(binDir)) {
  process.env.PATH = binDir + path.delimiter + (process.env.PATH || "");
}

run("npm", ["run", "build"]);
