(() => {
  const root = document.querySelector(".comment-root[data-comment-provider]");
  if (!root) return;

  const provider = root.getAttribute("data-comment-provider") || "";
  const lazyAttr = root.getAttribute("data-comment-lazy") !== "false";
  const cfgEl = document.getElementById("comment-config-" + provider);
  if (!cfgEl) return;

  let cfg = {};
  try {
    cfg = JSON.parse(cfgEl.textContent || "{}");
  } catch (e) {
    console.error("comment config parse failed", e);
    return;
  }

  let booted = false;

  function findScript(src) {
    const all = document.querySelectorAll("script[data-comment-src]");
    for (let i = 0; i < all.length; i += 1) {
      if (all[i].getAttribute("data-comment-src") === src) return all[i];
    }
    return null;
  }

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      if (!src) {
        reject(new Error("empty script src"));
        return;
      }
      const node = findScript(src);
      if (node) {
        if (node.dataset.loaded === "1") {
          resolve();
          return;
        }
        if (node.dataset.failed === "1") {
          reject(new Error("failed to load " + src));
          return;
        }
        node.addEventListener("load", () => resolve(), { once: true });
        node.addEventListener("error", () => reject(new Error("failed to load " + src)), { once: true });
        return;
      }
      const s = document.createElement("script");
      s.src = src;
      s.async = true;
      s.setAttribute("data-comment-src", src);
      s.onload = () => {
        s.dataset.loaded = "1";
        resolve();
      };
      s.onerror = () => {
        s.dataset.failed = "1";
        reject(new Error("failed to load " + src));
      };
      document.body.appendChild(s);
    });
  }

  function setError(msg) {
    root.textContent = "";
    const p = document.createElement("p");
    p.className = "comment-fallback";
    p.textContent = String(msg || "评论加载失败");
    root.appendChild(p);
  }

  function clearLoading() {
    root.querySelectorAll(".comment-loading").forEach((n) => n.remove());
  }

  function normalizeCommentPath(p) {
    if (!p) return p;
    try {
      if (document.body?.dataset?.trailingSlash === "true") return p;
      if (typeof p === "string" && p.length > 1 && p.endsWith("/") && !p.startsWith("http")) {
        return p.replace(/\/+$/, "");
      }
      if (typeof p === "string" && p.startsWith("http")) {
        const u = new URL(p);
        if (u.pathname.length > 1 && u.pathname.endsWith("/")) {
          u.pathname = u.pathname.replace(/\/+$/, "") || "/";
          return u.toString();
        }
      }
    } catch (e) {}
    return p;
  }

  function resolvePath() {
    if (cfg.path === null || cfg.path === undefined || cfg.path === "") {
      return normalizeCommentPath(location.pathname);
    }
    return normalizeCommentPath(cfg.path);
  }

  async function initTwikoo() {
    if (!cfg.envId) return setError("未配置 Twikoo envId");
    await loadScript(cfg.js || "https://cdn.jsdelivr.net/npm/twikoo@1.6.44/dist/twikoo.min.js");
    if (!window.twikoo || typeof window.twikoo.init !== "function") {
      return setError("Twikoo 脚本加载失败");
    }
    clearLoading();
    await window.twikoo.init({
      envId: cfg.envId,
      el: cfg.el || "#tcomment",
      path: resolvePath(),
      lang: cfg.lang || "zh-CN",
    });
  }

  async function initWaline() {
    if (!cfg.serverURL) return setError("未配置 Waline serverURL");
    const mod = await import(cfg.js || "https://cdn.jsdelivr.net/npm/@waline/client@3/dist/waline.js");
    const init = mod.init || (mod.default && mod.default.init) || mod.default;
    if (typeof init !== "function") return setError("Waline 初始化失败");
    clearLoading();
    init({
      el: cfg.el || "#tcomment",
      serverURL: cfg.serverURL,
      path: resolvePath(),
      lang: cfg.lang || "zh-CN",
      dark: cfg.dark || "html.dark",
      reaction: !!cfg.reaction,
    });
  }

  async function initArtalk() {
    if (!cfg.server || !cfg.site) return setError("未配置 Artalk server/site");
    await loadScript(cfg.js || "https://cdn.jsdelivr.net/npm/artalk@2/dist/Artalk.js");
    if (!window.Artalk || typeof window.Artalk.init !== "function") {
      return setError("Artalk 脚本加载失败");
    }
    clearLoading();
    const isDark = () => document.documentElement.classList.contains("dark");
    const useAuto = cfg.darkMode === "auto" || cfg.darkMode === undefined || cfg.darkMode === null || cfg.darkMode === "";
    const artalk = window.Artalk.init({
      el: cfg.el || "#tcomment",
      pageKey: cfg.pageKey || resolvePath(),
      pageTitle: cfg.pageTitle || document.title,
      server: cfg.server,
      site: cfg.site,
      darkMode: useAuto ? isDark() : !!cfg.darkMode,
    });
    if (useAuto && artalk && typeof artalk.setDarkMode === "function") {
      const obs = new MutationObserver(() => {
        try {
          artalk.setDarkMode(isDark());
        } catch (e) {}
      });
      obs.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    }
  }

  async function initValine() {
    if (!cfg.appId || !cfg.appKey) return setError("未配置 Valine appId/appKey");
    if (cfg.avJs !== false && cfg.avJs !== "false") {
      await loadScript(cfg.avJs || "https://cdn.jsdelivr.net/npm/leancloud-storage@4/dist/av-min.js");
    }
    await loadScript(cfg.js || "https://cdn.jsdelivr.net/npm/valine@1.5.3/dist/Valine.min.js");
    if (!window.Valine) return setError("Valine 脚本加载失败");
    clearLoading();
    const elSel = cfg.el || "#tcomment";
    const mount = document.querySelector(elSel);
    if (mount) mount.innerHTML = "";
    const options = {
      el: elSel,
      appId: cfg.appId,
      appKey: cfg.appKey,
      path: resolvePath(),
      placeholder: cfg.placeholder || "说点什么…",
      avatar: cfg.avatar || "mp",
      pageSize: cfg.pageSize || 10,
      recordIP: !!cfg.recordIP,
      enableQQ: !!cfg.enableQQ,
    };
    if (cfg.serverURLs) options.serverURLs = cfg.serverURLs;
    // eslint-disable-next-line no-new
    new window.Valine(options);
  }

  async function boot() {
    if (booted) return;
    booted = true;
    try {
      if (provider === "twikoo") await initTwikoo();
      else if (provider === "waline") await initWaline();
      else if (provider === "artalk") await initArtalk();
      else if (provider === "valine") await initValine();
      else setError("不支持的评论系统: " + provider);
    } catch (err) {
      console.error(err);
      booted = false;
      setError("评论加载失败，请检查配置与网络。");
    }
  }

  if (!lazyAttr || !("IntersectionObserver" in window)) {
    boot();
    return;
  }

  const io = new IntersectionObserver(
    (entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      io.disconnect();
      boot();
    },
    { rootMargin: "200px 0px" }
  );
  io.observe(root);
})();
