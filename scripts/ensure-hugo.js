/**
 * Ensure Hugo Extended is on PATH for CI (Vercel / Cloudflare / EdgeOne Linux builders).
 * Locally: if `hugo` already works, this is a no-op.
 *
 * Env:
 *   HUGO_VERSION   default 0.164.0
 */
const { spawnSync, execSync } = require("child_process");
const fs = require("fs");
const https = require("https");
const path = require("path");
const { pipeline } = require("stream/promises");
const { createWriteStream } = require("fs");

const root = path.resolve(__dirname, "..");
const version = process.env.HUGO_VERSION || "0.164.0";
const binDir = path.join(root, ".tools", "hugo");

function hugoOk() {
  const r = spawnSync("hugo", ["version"], { encoding: "utf8", shell: false });
  if (r.status !== 0) return false;
  const out = String(r.stdout || "") + String(r.stderr || "");
  return /hugo\s+v?\d/i.test(out) && /extended/i.test(out);
}

function platformAsset() {
  const p = process.platform;
  const arch = process.arch === "arm64" ? "arm64" : "amd64";
  if (p === "linux") return { os: "linux", arch, ext: "tar.gz", binary: "hugo" };
  if (p === "darwin") return { os: "darwin", arch, ext: "tar.gz", binary: "hugo" };
  if (p === "win32") return { os: "windows", arch, ext: "zip", binary: "hugo.exe" };
  throw new Error("unsupported platform: " + p);
}

function download(url, dest) {
  return new Promise((resolve, reject) => {
    const follow = (u, depth = 0) => {
      if (depth > 5) return reject(new Error("too many redirects"));
      https
        .get(u, (res) => {
          if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
            res.resume();
            return follow(res.headers.location, depth + 1);
          }
          if (res.statusCode !== 200) {
            res.resume();
            return reject(new Error("download failed " + res.statusCode + " " + u));
          }
          const file = createWriteStream(dest);
          pipeline(res, file).then(resolve).catch(reject);
        })
        .on("error", reject);
    };
    follow(url);
  });
}

function findHugo(dir) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isFile() && (ent.name === "hugo" || ent.name === "hugo.exe")) return p;
    if (ent.isDirectory()) {
      const f = findHugo(p);
      if (f) return f;
    }
  }
  return null;
}

async function main() {
  if (hugoOk()) {
    console.log("[ensure-hugo] system hugo extended ok");
    return;
  }

  const asset = platformAsset();
  const name = "hugo_extended_" + version + "_" + asset.os + "-" + asset.arch + "." + asset.ext;
  const url = "https://github.com/gohugoio/hugo/releases/download/v" + version + "/" + name;
  fs.mkdirSync(binDir, { recursive: true });
  const archive = path.join(binDir, name);

  console.log("[ensure-hugo] downloading", url);
  await download(url, archive);

  if (asset.ext === "tar.gz") {
    execSync('tar -xzf "' + archive + '" -C "' + binDir + '"', { stdio: "inherit" });
  } else {
    try {
      execSync('tar -xf "' + archive + '" -C "' + binDir + '"', { stdio: "inherit" });
    } catch {
      execSync(
        'powershell -NoProfile -Command "Expand-Archive -LiteralPath \'' +
          archive +
          '\' -DestinationPath \'' +
          binDir +
          '\' -Force"',
        { stdio: "inherit" }
      );
    }
  }

  let bin = path.join(binDir, asset.binary);
  if (!fs.existsSync(bin)) {
    const found = findHugo(binDir);
    if (!found) throw new Error("hugo binary not found after extract");
    fs.copyFileSync(found, bin);
  }

  if (process.platform !== "win32") {
    try {
      fs.chmodSync(bin, 0o755);
    } catch {}
  }

  process.env.PATH = binDir + path.delimiter + process.env.PATH;

  const check = spawnSync(bin, ["version"], { encoding: "utf8" });
  console.log("[ensure-hugo]", String(check.stdout || check.stderr || "").trim());
  if (check.status !== 0) process.exit(1);
}

main().catch((err) => {
  console.error("[ensure-hugo]", err);
  process.exit(1);
});
