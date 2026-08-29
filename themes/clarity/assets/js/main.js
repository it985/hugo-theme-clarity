(() => {
  const root = document.documentElement;
  const storageKey = "clarity-color-mode";

  function systemDark() {
    return window.matchMedia("(prefers-color-scheme: dark)").matches;
  }

  function applyTheme(pref) {
    const mode = pref === "system" ? (systemDark() ? "dark" : "light") : pref;
    root.classList.remove("light", "dark");
    root.classList.add(mode);
    root.dataset.themePref = pref;
    document.querySelectorAll("[data-theme-set]").forEach((btn) => {
      const on = btn.getAttribute("data-theme-set") === pref;
      btn.classList.toggle("active", on);
      btn.setAttribute("aria-pressed", on ? "true" : "false");
    });
  }

  function closeDrawers() {
    document.querySelectorAll("#blog-sidebar, #blog-aside").forEach((n) => n.classList.remove("show"));
    document.querySelectorAll(".blog-mask").forEach((n) => {
      n.classList.remove("show");
      n.hidden = true;
    });
    document.getElementById("blog-panel")?.classList.remove("has-active");
    document.querySelectorAll("#blog-panel button").forEach((b) => {
      b.classList.remove("active");
      b.setAttribute("aria-expanded", "false");
    });
  }

  function openDrawer(targetId, toggleBtn) {
    closeDrawers();
    const el = document.getElementById(targetId);
    const mask = document.querySelector('[data-mask-for="' + targetId + '"]');
    if (!el) return;
    el.classList.add("show");
    if (mask) {
      mask.hidden = false;
      mask.classList.add("show");
    }
    document.getElementById("blog-panel")?.classList.add("has-active");
    if (toggleBtn) {
      toggleBtn.classList.add("active");
      toggleBtn.setAttribute("aria-expanded", "true");
    }
  }

  applyTheme(localStorage.getItem(storageKey) || "system");
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
    if ((localStorage.getItem(storageKey) || "system") === "system") applyTheme("system");
  });

  const modal = document.getElementById("search-modal");
  const input = document.getElementById("search-input");
  const resultsEl = document.getElementById("search-results");
  let pagefindApi = null;
  let pagefindPromise = null;
  let pagefindFailed = false;
  let jsonIndex = null;
  let jsonPromise = null;
  let activeIdx = -1;
  let lastFocus = null;
  let searchGen = 0;

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  // Pagefind excerpts may include <mark>; allow only that tag, escape everything else.
  function sanitizeExcerpt(html) {
    const wrap = document.createElement("div");
    wrap.innerHTML = String(html || "");
    const out = [];
    const walk = (node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        out.push(escapeHtml(node.nodeValue || ""));
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      if (node.tagName.toLowerCase() === "mark") {
        out.push("<mark>");
        [...node.childNodes].forEach(walk);
        out.push("</mark>");
        return;
      }
      [...node.childNodes].forEach(walk);
    };
    [...wrap.childNodes].forEach(walk);
    return out.join("");
  }

  function pagefindBase() {
    const configured = document.body.dataset.pagefindBase;
    if (configured) return configured.endsWith("/") ? configured : configured + "/";
    try {
      return new URL("pagefind/", window.location.origin + "/").href;
    } catch (e) {
      return "/pagefind/";
    }
  }

  // Pagefind baseUrl must be a path prefix ("/"), not a full origin.
  function sitePathPrefix() {
    try {
      const raw = document.body.dataset.baseUrl || "/";
      const url = new URL(raw, window.location.origin);
      let path = url.pathname || "/";
      if (!path.endsWith("/")) path += "/";
      return path;
    } catch (e) {
      return "/";
    }
  }

  async function ensurePagefind() {
    if (pagefindFailed) throw new Error("pagefind unavailable");
    if (pagefindApi) return pagefindApi;
    if (pagefindPromise) return pagefindPromise;
    const base = pagefindBase();
    pagefindPromise = import(base + "pagefind.js")
      .then(async (mod) => {
        const api = mod.default && typeof mod.default.search === "function" ? mod.default : mod;
        if (typeof api.options === "function") {
          await api.options({
            baseUrl: sitePathPrefix(),
            excerptLength: 24,
          });
        }
        if (typeof api.init === "function") await api.init();
        pagefindApi = api;
        return api;
      })
      .catch((err) => {
        pagefindPromise = null;
        pagefindFailed = true;
        throw err;
      });
    return pagefindPromise;
  }

  async function ensureJsonIndex() {
    if (jsonIndex) return jsonIndex;
    if (jsonPromise) return jsonPromise;
    const url = document.body.dataset.searchIndex || "/search-index.json";
    jsonPromise = fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error("search-index.json missing: " + res.status);
        return res.json();
      })
      .then((data) => {
        jsonIndex = Array.isArray(data) ? data : [];
        return jsonIndex;
      })
      .catch((err) => {
        jsonPromise = null;
        throw err;
      });
    return jsonPromise;
  }

  function searchJson(query, items) {
    const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
    if (!terms.length) return [];
    const scored = [];
    for (const item of items) {
      const title = String(item.title || "");
      const summary = String(item.summary || "");
      const content = String(item.content || "");
      const tags = Array.isArray(item.tags) ? item.tags.join(" ") : "";
      const cats = Array.isArray(item.categories) ? item.categories.join(" ") : "";
      const hay = [title, summary, content, tags, cats].join(" ").toLowerCase();
      let score = 0;
      let ok = true;
      for (const term of terms) {
        if (!hay.includes(term)) {
          ok = false;
          break;
        }
        score += 1;
        if (title.toLowerCase().includes(term)) score += 4;
        else if (summary.toLowerCase().includes(term)) score += 2;
      }
      if (!ok) continue;
      scored.push({
        score,
        url: normalizeSiteUrl(item.permalink || item.id || "#"),
        title,
        excerpt: summary || content.slice(0, 120),
        date: item.date || "",
      });
    }
    scored.sort((a, b) => b.score - a.score || String(b.date).localeCompare(String(a.date)));
    return scored.slice(0, 40);
  }

  function trailingSlashEnabled() {
    return document.body?.dataset?.trailingSlash === "true";
  }

  function normalizeSiteUrl(url) {
    if (!url || trailingSlashEnabled()) return url;
    try {
      const u = new URL(url, window.location.origin);
      if (u.origin === window.location.origin && u.pathname.length > 1 && u.pathname.endsWith("/")) {
        u.pathname = u.pathname.replace(/\/+$/, "") || "/";
        return u.pathname + u.search + u.hash;
      }
    } catch (e) {
      if (typeof url === "string" && url.length > 1 && url.endsWith("/") && !url.startsWith("http")) {
        return url.replace(/\/+$/, "");
      }
    }
    return url;
  }

    function setResultsHtml(html) {
    if (resultsEl) resultsEl.innerHTML = html;
  }

  function renderResults(rows, excerptTrusted) {
    if (!rows.length) {
      setResultsHtml('<p class="empty">没有找到相关文章</p>');
      activeIdx = -1;
      return;
    }
    setResultsHtml(
      rows
        .map((row, i) => {
          const url = escapeHtml(normalizeSiteUrl(row.url || "#"));
          const title = escapeHtml(row.title || row.url || "");
          const excerpt = excerptTrusted
            ? sanitizeExcerpt(row.excerpt || "")
            : escapeHtml(row.excerpt || "");
          const meta = row.date ? '<span class="meta">' + escapeHtml(row.date) + "</span>" : "";
          return (
            '<a role="option" href="' +
            url +
            '" data-idx="' +
            i +
            '">' +
            '<span class="title">' +
            title +
            "</span>" +
            meta +
            '<span class="snippet">' +
            excerpt +
            "</span></a>"
          );
        })
        .join("")
    );
    activeIdx = 0;
    updateActive();
  }

  function updateActive() {
    if (!resultsEl) return;
    const links = [...resultsEl.querySelectorAll("a")];
    links.forEach((a, i) => a.classList.toggle("active", i === activeIdx));
    if (activeIdx >= 0) links[activeIdx]?.scrollIntoView({ block: "nearest" });
  }

  async function runSearch(q) {
    if (!resultsEl) return;
    const query = (q || "").trim();
    const gen = ++searchGen;
    if (!query) {
      setResultsHtml('<p class="empty">输入关键词开始搜索</p>');
      activeIdx = -1;
      return;
    }
    setResultsHtml('<p class="empty">搜索中…</p>');
    try {
      const api = await ensurePagefind();
      if (gen !== searchGen) return;
      const result = await api.search(query);
      if (gen !== searchGen) return;
      const raw = (result && result.results) || [];
      if (!raw.length) {
        setResultsHtml('<p class="empty">没有找到相关文章</p>');
        activeIdx = -1;
        return;
      }
      const dataList = await Promise.all(raw.slice(0, 40).map((r) => r.data()));
      if (gen !== searchGen) return;
      renderResults(
        dataList.map((d) => ({
          url: normalizeSiteUrl(d.url || "#"),
          title: (d.meta && d.meta.title) || d.title || d.url || "",
          excerpt: d.excerpt || "",
          date: (d.meta && d.meta.date) || "",
        })),
        true
      );
    } catch (err) {
      console.warn("Pagefind unavailable, falling back to search-index.json", err);
      try {
        const items = await ensureJsonIndex();
        if (gen !== searchGen) return;
        renderResults(searchJson(query, items), false);
      } catch (err2) {
        if (gen !== searchGen) return;
        console.error(err2);
        setResultsHtml(
          '<p class="empty">搜索不可用。请运行 npm run build 生成 Pagefind 索引，或确认 search-index.json 存在。</p>'
        );
        activeIdx = -1;
      }
    }
  }

  function openSearch() {
    if (!modal) return;
    closeDrawers();
    lastFocus = document.activeElement;
    modal.hidden = false;
    modal.classList.add("show");
    document.body.classList.add("search-open");
    input?.focus();
    input?.select();
    ensurePagefind().catch(() => {
      ensureJsonIndex().catch(() => {});
    });
  }

  function closeSearch() {
    if (!modal) return;
    modal.classList.remove("show");
    modal.hidden = true;
    document.body.classList.remove("search-open");
    activeIdx = -1;
    try {
      lastFocus?.focus?.();
    } catch (e) {}
  }

  let timer = null;
  input?.addEventListener("input", () => {
    clearTimeout(timer);
    timer = setTimeout(() => runSearch(input.value), 160);
  });

  document.addEventListener("click", (e) => {
    const themeBtn = e.target.closest("[data-theme-set]");
    if (themeBtn) {
      const pref = themeBtn.getAttribute("data-theme-set");
      localStorage.setItem(storageKey, pref);
      applyTheme(pref);
      return;
    }
    if (e.target.closest("[data-open-search]")) {
      openSearch();
      return;
    }
    const toggle = e.target.closest("[data-toggle]");
    if (toggle) {
      const target = toggle.getAttribute("data-toggle");
      const el = document.getElementById(target);
      if (!el) return;
      if (el.classList.contains("show")) closeDrawers();
      else openDrawer(target, toggle);
      return;
    }
    if (e.target.closest(".blog-mask")) closeDrawers();
    if (e.target === modal) closeSearch();
  });

  document.addEventListener("keydown", (e) => {
    const metaK = (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k";
    if (metaK) {
      e.preventDefault();
      if (modal?.classList.contains("show")) closeSearch();
      else openSearch();
      return;
    }
    if (e.key === "Escape") {
      if (modal?.classList.contains("show")) closeSearch();
      else closeDrawers();
      return;
    }
    if (!modal?.classList.contains("show") || !resultsEl) return;
    if (e.key === "Tab") {
      const focusables = [input, ...resultsEl.querySelectorAll("a")].filter(Boolean);
      if (!focusables.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
      return;
    }
    const links = [...resultsEl.querySelectorAll("a")];
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!links.length) return;
      activeIdx = (activeIdx + 1) % links.length;
      updateActive();
      links[activeIdx]?.focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (!links.length) return;
      activeIdx = (activeIdx - 1 + links.length) % links.length;
      updateActive();
      links[activeIdx]?.focus();
    } else if (e.key === "Enter" && activeIdx >= 0 && links[activeIdx] && document.activeElement === input) {
      e.preventDefault();
      links[activeIdx].click();
    }
  });

  const tocRoot = document.querySelector(".toc");
  const tocLinks = tocRoot ? [...tocRoot.querySelectorAll("a[href^='#']")] : [];
  if (tocLinks.length) {
    const map = tocLinks
      .map((a) => {
        const raw = a.getAttribute("href") || "";
        const id = decodeURIComponent(raw.slice(1));
        const heading = document.getElementById(id);
        const li = a.closest("li");
        return heading && li ? { heading, li } : null;
      })
      .filter(Boolean);
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const hit = map.find((m) => m.heading === entry.target);
          if (!hit) return;
          map.forEach((m) => m.li.classList.remove("active"));
          hit.li.classList.add("active");
        });
      },
      { rootMargin: "-20% 0px -70% 0px", threshold: [0, 1] }
    );
    map.forEach((m) => io.observe(m.heading));
  }

  // Friend-link group shuffle (activate title; modifier restores order)
  document.querySelectorAll("[data-feed-group][data-shuffle]").forEach((group) => {
    const list = group.querySelector(".feed-list");
    const title = group.querySelector(".feed-title");
    if (!list || !title) return;
    const original = [...list.children];
    const shuffle = () => {
      const items = [...list.children];
      for (let i = items.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = items[i];
        items[i] = items[j];
        items[j] = tmp;
      }
      items.forEach((node) => list.appendChild(node));
    };
    const restore = () => original.forEach((node) => list.appendChild(node));
    const onActivate = (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) restore();
      else shuffle();
    };
    shuffle();
    title.title = "点击随机排序；按住 Ctrl/Cmd/Shift/Alt 点击可恢复原序";
    title.addEventListener("click", onActivate);
    title.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault();
      onActivate(e);
    });
  });


  // Featured posts carousel (精选文章)
  function initFeaturedSlides() {
    document.querySelectorAll("[data-featured-slide]").forEach((root) => {
      const track = root.querySelector(".slide-list");
      if (!track) return;
      const prev = root.querySelector("[data-slide-prev]");
      const next = root.querySelector("[data-slide-next]");

      const step = () => {
        const item = track.querySelector(".slide-item");
        if (!item) return 240;
        const style = window.getComputedStyle(item);
        const margin =
          (parseFloat(style.marginLeft) || 0) + (parseFloat(style.marginRight) || 0);
        return item.getBoundingClientRect().width + margin;
      };

      const go = (dir) => {
        track.scrollBy({ left: dir * step(), behavior: "smooth" });
      };

      prev && prev.addEventListener("click", () => go(-1));
      next && next.addEventListener("click", () => go(1));

      root.addEventListener(
        "wheel",
        (e) => {
          const delta = e.deltaX + (e.shiftKey ? e.deltaY : 0);
          if (Math.abs(delta) < 40) return;
          if (e.deltaX !== 0 || e.shiftKey) {
            e.preventDefault();
            track.scrollBy({ left: delta, behavior: "smooth" });
          }
        },
        { passive: false }
      );

      // drag to scroll
      let dragging = false;
      let startX = 0;
      let startScroll = 0;
      const onDown = (e) => {
        dragging = true;
        startX = e.clientX;
        startScroll = track.scrollLeft;
        track.style.scrollBehavior = "auto";
      };
      const onMove = (e) => {
        if (!dragging) return;
        track.scrollLeft = startScroll - (e.clientX - startX);
      };
      const onUp = () => {
        if (!dragging) return;
        dragging = false;
        track.style.scrollBehavior = "";
      };
      track.addEventListener("pointerdown", onDown);
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onUp);
    });
  }
  initFeaturedSlides();

  // Image lightbox (说说 / 相册)
  function initLightbox() {
    const box = document.getElementById("lightbox");
    if (!box) return;
    const imgEl = box.querySelector("[data-lightbox-image]");
    const capEl = box.querySelector("[data-lightbox-caption]");
    const btnClose = box.querySelector("[data-lightbox-close]");
    const btnPrev = box.querySelector("[data-lightbox-prev]");
    const btnNext = box.querySelector("[data-lightbox-next]");
    let items = [];
    let index = 0;

    function collect(fromBtn) {
      const scope = fromBtn.closest(".talk-images, .album-grid, .album-photos-masonry, .album-masonry, .media-grid, .talk-item, .album-detail, .album-photos-root, body") || document;
      const nodes = [...scope.querySelectorAll("[data-lightbox-src]")];
      if (!nodes.length) return [[fromBtn], 0];
      const idx = Math.max(0, nodes.indexOf(fromBtn));
      return [nodes, idx];
    }

    function render() {
      if (!items.length) return;
      const node = items[index];
      const src = node.getAttribute("data-lightbox-src") || "";
      const cap = node.getAttribute("data-lightbox-caption") || "";
      if (imgEl) {
        imgEl.src = src;
        imgEl.alt = cap || "preview";
      }
      if (capEl) capEl.textContent = cap;
    }

    function open(fromBtn) {
      const pair = collect(fromBtn);
      items = pair[0];
      index = pair[1];
      render();
      box.hidden = false;
      document.documentElement.style.overflow = "hidden";
      btnClose && btnClose.focus();
    }

    function close() {
      box.hidden = true;
      if (imgEl) imgEl.src = "";
      document.documentElement.style.overflow = "";
      items = [];
    }

    function move(delta) {
      if (!items.length) return;
      index = (index + delta + items.length) % items.length;
      render();
    }

    document.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-lightbox-src]");
      if (btn) {
        e.preventDefault();
        open(btn);
      }
    });
    btnClose && btnClose.addEventListener("click", close);
    btnPrev && btnPrev.addEventListener("click", () => move(-1));
    btnNext && btnNext.addEventListener("click", () => move(1));
    box.addEventListener("click", (e) => {
      if (e.target === box) close();
    });
    document.addEventListener("keydown", (e) => {
      if (box.hidden) return;
      if (e.key === "Escape") close();
      if (e.key === "ArrowLeft") move(-1);
      if (e.key === "ArrowRight") move(1);
    });
  }
  initLightbox();



  /* Post description typewriter */
  function initTypewriter() {
    const nodes = document.querySelectorAll("[data-typewriter]");
    if (!nodes.length) return;

    const reduceMotion =
      window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    function splitGraphemes(text) {
      const s = String(text || "");
      try {
        if (typeof Intl !== "undefined" && Intl.Segmenter) {
          const seg = new Intl.Segmenter(document.documentElement.lang || "zh", {
            granularity: "grapheme",
          });
          return Array.from(seg.segment(s), (x) => x.segment);
        }
      } catch (e) {}
      return Array.from(s);
    }

    nodes.forEach((root) => {
      const target = root.querySelector(".typewriter-target");
      if (!target) return;

      const full = target.textContent || "";
      if (!full) return;

      root.setAttribute("aria-label", full);

      if (reduceMotion) {
        root.classList.add("is-done");
        return;
      }

      const speed = Math.min(200, Math.max(8, Number(root.getAttribute("data-typewriter-speed")) || 36));
      const delay = Math.max(0, Number(root.getAttribute("data-typewriter-delay")) || 0);
      const showCursor = root.getAttribute("data-typewriter-cursor") !== "false";
      const chars = splitGraphemes(full);
      let i = 0;
      let timer = 0;
      let started = false;
      let done = false;

      const textNode = document.createTextNode("");
      const cursor = document.createElement("span");
      cursor.className = "typewriter-cursor";
      cursor.setAttribute("aria-hidden", "true");

      function finish() {
        if (done) return;
        done = true;
        if (timer) window.clearTimeout(timer);
        if (textNode.parentNode) textNode.nodeValue = full;
        else target.textContent = full;
        root.classList.remove("is-typing");
        root.classList.add("is-done");
        if (cursor.parentNode) cursor.remove();
      }

      function tick() {
        if (done) return;
        i += 1;
        textNode.nodeValue = chars.slice(0, i).join("");
        if (i >= chars.length) {
          finish();
          return;
        }
        timer = window.setTimeout(tick, speed);
      }

      function startTicks() {
        if (started || done) return;
        started = true;
        if (!chars.length) {
          finish();
          return;
        }
        // First glyph appears after one interval for a steadier rhythm.
        timer = window.setTimeout(tick, speed);
      }

      // Clear immediately to avoid full-text flash before animation starts.
      // No-JS users still see full HTML text (this runs only when JS works).
      root.classList.add("is-typing");
      target.textContent = "";
      target.appendChild(textNode);
      if (showCursor) target.appendChild(cursor);

      root.addEventListener("click", finish);
      root.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          finish();
        }
      });
      if (!root.hasAttribute("tabindex")) root.tabIndex = 0;
      if (!root.getAttribute("title")) root.setAttribute("title", "点击跳过打字动画");

      if (delay > 0) timer = window.setTimeout(startTicks, delay);
      else startTicks();
    });
  }

  initTypewriter();

})();
