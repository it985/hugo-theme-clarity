/**
 * Dev: single Hugo --watch process + clean-server (no trailing slash).
 * Do not run a separate initial build + watch (looks like duplicate generation).
 */
const { spawn } = require("child_process");
const path = require("path");

const root = path.resolve(__dirname, "..");
const env = {
  ...process.env,
  HUGO_CACHEDIR: process.env.HUGO_CACHEDIR || path.join(root, ".hugo_cache"),
  CLEAN_PORT: process.env.CLEAN_PORT || "1314",
  CLEAN_HOST: process.env.CLEAN_HOST || "127.0.0.1",
  CLEAN_ROOT: path.join(root, "public"),
};

const kids = [];

function shutdown(exitCode = 0) {
  for (const k of kids) {
    try {
      if (k && !k.killed) k.kill("SIGTERM");
    } catch {}
  }
  process.exit(exitCode);
}

console.log("[dev] content check…");
const check = spawn("node", [path.join(__dirname, "check-content.js")], {
  cwd: root,
  env,
  stdio: "inherit",
  shell: false,
});

check.on("exit", (code) => {
  if (code) process.exit(code || 1);

  console.log("[dev] hugo -D --watch (single process)…");
  const hugoWatch = spawn("hugo", ["-D", "--watch"], {
    cwd: root,
    env,
    stdio: "inherit",
    shell: false,
  });
  kids.push(hugoWatch);

  // start clean-server after a short delay so first public/ exists, or immediately
  // (clean-server 404s until first build finishes; watch builds immediately)
  const server = spawn("node", [path.join(__dirname, "clean-server.js")], {
    cwd: root,
    env,
    stdio: "inherit",
    shell: false,
  });
  kids.push(server);

  hugoWatch.on("exit", (c) => {
    console.error("[dev] hugo watch exited", c);
    shutdown(c || 0);
  });
  server.on("exit", (c) => {
    console.error("[dev] clean-server exited", c);
    shutdown(c || 0);
  });
});

process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));
