/**
 * Static server that prefers NO trailing slash.
 * - /essay        -> public/essay/index.html  (or essay.html)
 * - /essay/       -> 301 /essay
 * - /archives/id  -> public/archives/id/index.html
 * Never 301-adds a trailing slash.
 */
const http = require("http");
const fs = require("fs");
const path = require("path");
const { URL } = require("url");

const root = process.env.CLEAN_ROOT
  ? path.resolve(process.env.CLEAN_ROOT)
  : path.resolve(__dirname, "..", "public");
const host = process.env.CLEAN_HOST || "127.0.0.1";
const port = Number(process.env.CLEAN_PORT || process.env.PORT || 1314);

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".map": "application/json; charset=utf-8",
};

function safeJoin(base, reqPath) {
  const decoded = decodeURIComponent(reqPath);
  const abs = path.normalize(path.join(base, decoded));
  const baseWithSep = base.endsWith(path.sep) ? base : base + path.sep;
  if (abs !== base && !abs.startsWith(baseWithSep)) return null;
  return abs;
}

function isFile(p) {
  try {
    return fs.statSync(p).isFile();
  } catch {
    return false;
  }
}

function isDir(p) {
  try {
    return fs.statSync(p).isDirectory();
  } catch {
    return false;
  }
}

function resolveFile(pathname) {
  // pathname always starts with /
  if (pathname === "/") {
    const idx = path.join(root, "index.html");
    return isFile(idx) ? idx : null;
  }

  const rel = pathname.replace(/^\/+/, "");
  const exact = safeJoin(root, rel);
  if (!exact) return null;
  if (isFile(exact)) return exact;

  // extensionless -> .html (uglyURLs / flat output)
  if (!path.extname(exact)) {
    const asHtml = exact + ".html";
    if (isFile(asHtml)) return asHtml;
  }

  // directory index WITHOUT forcing trailing-slash URL
  if (isDir(exact)) {
    const idx = path.join(exact, "index.html");
    if (isFile(idx)) return idx;
  }

  // /foo/bar where bar is folder-like path without existing dir yet? already handled
  return null;
}

function sendFile(res, file) {
  const ext = path.extname(file).toLowerCase();
  const type = MIME[ext] || "application/octet-stream";
  res.writeHead(200, {
    "Content-Type": type,
    "Cache-Control": ext === ".html" ? "no-cache" : "public, max-age=0",
  });
  fs.createReadStream(file).pipe(res);
}

function handler(req, res) {
  try {
    const u = new URL(req.url || "/", `http://${host}:${port}`);
    let pathname = u.pathname || "/";

    // Collapse duplicate slashes
    pathname = pathname.replace(/\/{2,}/g, "/");

    // Redirect trailing slash -> no trailing slash (except root)
    if (pathname.length > 1 && pathname.endsWith("/")) {
      const dest = pathname.replace(/\/+$/, "") + u.search + u.hash;
      res.writeHead(301, { Location: dest });
      res.end();
      return;
    }

    const file = resolveFile(pathname);
    if (!file) {
      // try 404.html
      const notFound = path.join(root, "404.html");
      if (isFile(notFound)) {
        res.writeHead(404, { "Content-Type": "text/html; charset=utf-8" });
        fs.createReadStream(notFound).pipe(res);
        return;
      }
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("404 Not Found: " + pathname);
      return;
    }
    sendFile(res, file);
  } catch (err) {
    res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
    res.end(String(err && err.stack ? err.stack : err));
  }
}

function start() {
  if (!fs.existsSync(root)) {
    fs.mkdirSync(root, { recursive: true });
    console.warn("[clean-server] public/ missing, created empty dir; waiting for Hugo output…");
  }
  const server = http.createServer(handler);
  server.listen(port, host, () => {
    console.log(`[clean-server] http://${host}:${port}/  (root: ${root})`);
    console.log("[clean-server] trailing slash disabled: /link  /archives/id  /essay");
  });
  return server;
}

if (require.main === module) {
  start();
}

module.exports = { start, resolveFile, root, port, host };
