(() => {
  function esc(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function parsePayload(id) {
    const el = document.getElementById(id);
    if (!el || !el.textContent) return [];
    try {
      const data = JSON.parse(el.textContent);
      return Array.isArray(data) ? data : [];
    } catch (err) {
      console.warn("[album]", err);
      return [];
    }
  }

  function batchSize(root, fallback) {
    const n = Number(root?.dataset.batch || fallback || 9);
    return Math.max(1, Math.min(48, n || fallback || 9));
  }

  /* ---------- Album list (waterfall cards) ---------- */
  function initAlbumList() {
    const root = document.getElementById("album-list-root");
    const mount = document.getElementById("album-masonry");
    const sentinel = document.getElementById("album-list-sentinel");
    const status = document.getElementById("album-list-status");
    if (!root || !mount) return;

    const items = parsePayload("album-list-payload");
    if (!items.length) return;

    const initial = Math.max(0, Number(root.dataset.initial || mount.childElementCount || 0));
    let cursor = Math.min(initial, items.length);
    const size = batchSize(root, 9);
    let loading = false;
    let done = cursor >= items.length;

    function cardHtml(it, idx) {
      const eager = idx < 2;
      const cover = it.cover
        ? '<img src="' +
          esc(it.cover) +
          '" alt="' +
          esc(it.title) +
          '" loading="' +
          (eager ? "eager" : "lazy") +
          '" decoding="async" referrerpolicy="no-referrer"' +
          (idx === 0 ? ' fetchpriority="high"' : "") +
          ' sizes="(max-width: 528px) 100vw, (max-width: 1080px) 50vw, 33vw">'
        : '<div class="album-cover-fallback" aria-hidden="true"></div>';
      const desc = it.description
        ? '<p class="album-desc">' + esc(it.description) + "</p>"
        : "";
      const date = it.date
        ? '<span class="album-date">' + esc(it.date) + "</span>"
        : "";
      const loc = it.location
        ? '<span class="album-loc">' + esc(it.location) + "</span>"
        : "";
      return (
        '<a class="album-card album-masonry-item" role="listitem" href="' +
        esc(it.href) +
        '">' +
        '<div class="album-cover">' +
        cover +
        '<span class="album-count">' +
        esc(it.count) +
        " 张</span></div>" +
        '<div class="album-meta">' +
        '<h2 class="album-title text-creative">' +
        esc(it.title) +
        "</h2>" +
        desc +
        '<div class="album-info">' +
        date +
        loc +
        "</div></div></a>"
      );
    }

    function setStatus(text) {
      if (status) status.textContent = text || "";
    }

    function appendBatch() {
      if (loading || done) return;
      loading = true;
      setStatus("加载中…");
      const end = Math.min(cursor + size, items.length);
      const frag = document.createDocumentFragment();
      const wrap = document.createElement("div");
      let html = "";
      for (let i = cursor; i < end; i++) html += cardHtml(items[i], i);
      wrap.innerHTML = html;
      while (wrap.firstChild) frag.appendChild(wrap.firstChild);
      mount.appendChild(frag);
      cursor = end;
      if (cursor >= items.length) {
        done = true;
        setStatus(items.length ? "已加载全部 " + items.length + " 个相册" : "");
        if (sentinel) sentinel.hidden = true;
      } else {
        setStatus("已加载 " + cursor + " / " + items.length);
      }
      loading = false;
    }

    if (cursor < items.length) {
      setStatus("已加载 " + cursor + " / " + items.length + " · 下滚加载更多");
      if ("IntersectionObserver" in window && sentinel) {
        const io = new IntersectionObserver(
          (entries) => {
            if (entries.some((e) => e.isIntersecting)) appendBatch();
          },
          { rootMargin: "320px 0px", threshold: 0 }
        );
        io.observe(sentinel);
      } else {
        // fallback: load all remaining idle
        const idle = window.requestIdleCallback || ((cb) => setTimeout(cb, 200));
        idle(() => {
          while (!done) appendBatch();
        });
      }
    } else {
      setStatus(items.length ? "共 " + items.length + " 个相册" : "");
      if (sentinel) sentinel.hidden = true;
    }
  }

  /* ---------- Album detail photos (waterfall) ---------- */
  function initAlbumPhotos() {
    const root = document.getElementById("album-photos-root");
    const mount = document.getElementById("album-photos-masonry");
    const sentinel = document.getElementById("album-photos-sentinel");
    const status = document.getElementById("album-photos-status");
    if (!root || !mount) return;

    const items = parsePayload("album-photos-payload");
    if (!items.length) return;

    const initial = Math.max(0, Number(root.dataset.initial || mount.childElementCount || 0));
    let cursor = Math.min(initial, items.length);
    const size = batchSize(root, 12);
    let loading = false;
    let done = cursor >= items.length;

    function photoHtml(it, idx) {
      const eager = idx < 3;
      const alt = it.alt || it.caption || "相册图片";
      const cap = it.caption
        ? "<figcaption>" + esc(it.caption) + "</figcaption>"
        : "";
      return (
        '<figure class="album-photo album-masonry-item" role="listitem">' +
        '<button type="button" class="media-thumb" data-lightbox-src="' +
        esc(it.src) +
        '" data-lightbox-caption="' +
        esc(it.caption || "") +
        '" aria-label="' +
        esc(alt) +
        '">' +
        '<img src="' +
        esc(it.src) +
        '" alt="' +
        esc(alt) +
        '" loading="' +
        (eager ? "eager" : "lazy") +
        '" decoding="async" referrerpolicy="no-referrer"' +
        (idx === 0 ? ' fetchpriority="high"' : "") +
        ' sizes="(max-width: 528px) 100vw, (max-width: 1080px) 50vw, 33vw">' +
        "</button>" +
        cap +
        "</figure>"
      );
    }

    function setStatus(text) {
      if (status) status.textContent = text || "";
    }

    function appendBatch() {
      if (loading || done) return;
      loading = true;
      setStatus("加载中…");
      const end = Math.min(cursor + size, items.length);
      const wrap = document.createElement("div");
      let html = "";
      for (let i = cursor; i < end; i++) html += photoHtml(items[i], i);
      wrap.innerHTML = html;
      const frag = document.createDocumentFragment();
      while (wrap.firstChild) frag.appendChild(wrap.firstChild);
      mount.appendChild(frag);
      cursor = end;
      if (cursor >= items.length) {
        done = true;
        setStatus(items.length ? "已加载全部 " + items.length + " 张" : "");
        if (sentinel) sentinel.hidden = true;
      } else {
        setStatus("已加载 " + cursor + " / " + items.length);
      }
      loading = false;
    }

    if (cursor < items.length) {
      setStatus("已加载 " + cursor + " / " + items.length + " · 下滚加载更多");
      if ("IntersectionObserver" in window && sentinel) {
        const io = new IntersectionObserver(
          (entries) => {
            if (entries.some((e) => e.isIntersecting)) appendBatch();
          },
          { rootMargin: "480px 0px", threshold: 0 }
        );
        io.observe(sentinel);
      } else {
        const idle = window.requestIdleCallback || ((cb) => setTimeout(cb, 200));
        idle(() => {
          while (!done) appendBatch();
        });
      }
    } else {
      setStatus(items.length ? "共 " + items.length + " 张" : "");
      if (sentinel) sentinel.hidden = true;
    }
  }

  initAlbumList();
  initAlbumPhotos();
})();
