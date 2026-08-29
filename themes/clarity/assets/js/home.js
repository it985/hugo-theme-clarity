(() => {
  const root = document.getElementById("home-root");
  const listMount = document.getElementById("home-list-mount");
  const pagerMount = document.getElementById("home-pagination-mount");
  const featured = document.getElementById("home-featured");
  if (!root || !listMount || !pagerMount) return;

  let items = [];
  try {
    const el = document.getElementById("home-payload");
    if (el && el.textContent) {
      items = JSON.parse(el.textContent);
    } else {
      const b64 = root.getAttribute("data-home-payload") || "";
      if (!b64) return;
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      items = JSON.parse(new TextDecoder().decode(bytes));
    }
    if (typeof items === "string") items = JSON.parse(items);
  } catch (err) {
    console.warn("[home]", err);
    return;
  }
  if (!Array.isArray(items) || !items.length) return;

  const perPage = Math.max(1, Number(root.dataset.perPage || 10) || 10);
  const allowAscending = root.dataset.allowAscending === "true";
  const orderMap = { date: "创建日期", updated: "更新日期" };
  const orderKeys = Object.keys(orderMap);

  const ICON_PENCIL =
    '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/></svg>';
  const ICON_CLOCK =
    '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>';
  const ICON_WORDS =
    '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M13 4v16"/><path d="M17 4v16"/><path d="M19 4H9.5a4.5 4.5 0 0 0 0 9H13"/></svg>';

  function esc(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function safeColor(c) {
    const s = String(c ?? "").trim();
    if (!s) return "";
    if (/^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(s)) return s;
    if (/^(rgb|hsl)a?\(\s*[\d.%\s,/]+\s*\)$/i.test(s)) return s;
    if (/^[a-z]{3,20}$/i.test(s)) return s;
    return "";
  }

  function pathPage() {
    const m = location.pathname.match(/\/page\/(\d+)\/?$/);
    return m ? Math.max(1, parseInt(m[1], 10) || 1) : 1;
  }

  function readState() {
    const q = new URLSearchParams(location.search);
    let category = q.get("category") || "";
    let sortOrder = q.get("sort") || "date";
    if (!orderMap[sortOrder]) sortOrder = "date";
    let isAscending = q.get("asc") === "true";
    if (!allowAscending) isAscending = false;
    let page = parseInt(q.get("page") || "", 10);
    if (!page || page < 1) page = pathPage();
    return { category, sortOrder, isAscending, page };
  }

  let state = readState();

  const toolbar = document.getElementById("home-toolbar");
  const catBtn = document.getElementById("home-cat-btn");
  const catMenu = document.getElementById("home-cat-menu");
  const catLabel = document.getElementById("home-cat-label");
  const orderBtn = document.getElementById("home-order-btn");
  const orderLabel = document.getElementById("home-order-label");
  const dirBtn = document.getElementById("home-dir-btn");

  function categories() {
    const set = new Set();
    for (const it of items) if (it.category) set.add(it.category);
    return [...set].sort((a, b) => a.localeCompare(b, "zh-CN"));
  }

  function filtered() {
    return items.filter((it) => !state.category || it.category === state.category);
  }

  function sorted(list) {
    const key = state.sortOrder === "updated" ? "updatedMs" : "dateMs";
    const dir = state.isAscending ? 1 : -1;
    return list.slice().sort((a, b) => {
      const d = ((a[key] || 0) - (b[key] || 0)) * dir;
      return d || ((a.dateMs || 0) - (b.dateMs || 0)) * dir;
    });
  }

  function pageCount(n) {
    return Math.max(1, Math.ceil(n / perPage));
  }

  function sitePath() {
    try {
      const raw = document.body.getAttribute("data-base-url") || "/";
      const url = new URL(raw, location.origin);
      let path = url.pathname || "/";
      if (document.body.dataset.trailingSlash === "false") path = path.replace(/\/+$/, "") || "/";
      else if (!path.endsWith("/")) path += "/";
      return path;
    } catch {
      return "/";
    }
  }

  function syncUrl() {
    const q = new URLSearchParams();
    if (state.category) q.set("category", state.category);
    if (state.sortOrder && state.sortOrder !== "date") q.set("sort", state.sortOrder);
    if (allowAscending && state.isAscending) q.set("asc", "true");
    if (state.page > 1) q.set("page", String(state.page));
    const qs = q.toString();
    const next = sitePath() + (qs ? "?" + qs : "");
    const cur = location.pathname + location.search;
    if (cur !== next) history.replaceState(null, "", next);
  }

  function cardHtml(it, idx) {
    const useUpdated = state.sortOrder === "updated";
    const date = useUpdated ? it.updated || it.date : it.date;
    const dateIcon = useUpdated ? ICON_CLOCK : ICON_PENCIL;
    const delay = (idx * 0.05).toFixed(2);
    const color = safeColor(it.color);
    const featuredVisible = !!(featured && !featured.hidden);
    const isLcp = idx === 0 && !featuredVisible;
    const img = it.image
      ? '<img class="article-cover" src="' +
        esc(it.image) +
        '" alt="' +
        esc(it.title) +
        '" width="640" height="360" loading="' +
        (isLcp ? "eager" : "lazy") +
        '" decoding="async" referrerpolicy="no-referrer"' +
        (isLcp ? ' fetchpriority="high"' : "") +
        ' sizes="(max-width: 720px) 100vw, 280px">'
      : "";
    const desc = it.description ? '<p class="article-description">' + esc(it.description) + "</p>" : "";
    const cat = it.category
      ? "<span" + (color ? ' style="color:' + esc(color) + '"' : "") + ">" + esc(it.category) + "</span>"
      : "";
    const words =
      it.words != null && it.words !== ""
        ? '<span class="article-words">' + ICON_WORDS + " " + esc(it.words) + " 字</span>"
        : "";
    return (
      '<a class="article-card card" href="' +
      esc(it.href) +
      '" style="--delay: ' +
      delay +
      's">' +
      img +
      "<article>" +
      '<h2 class="article-title text-creative">' +
      esc(it.title) +
      "</h2>" +
      desc +
      '<div class="article-info">' +
      "<span>" +
      dateIcon +
      " " +
      esc(date) +
      "</span>" +
      cat +
      words +
      "</div></article></a>"
    );
  }

  function renderPager(totalPages) {
    if (totalPages <= 1) {
      pagerMount.innerHTML = "";
      return;
    }
    let html = '<nav class="pagination" aria-label="分页">';
    if (state.page > 1) {
      html +=
        '<button type="button" class="page-btn" data-page="' +
        (state.page - 1) +
        '" aria-label="上一页">‹</button>';
    }
    for (let i = 1; i <= totalPages; i++) {
      if (i === state.page) html += '<span class="active" aria-current="page">' + i + "</span>";
      else html += '<button type="button" class="page-btn" data-page="' + i + '">' + i + "</button>";
    }
    if (state.page < totalPages) {
      html +=
        '<button type="button" class="page-btn" data-page="' +
        (state.page + 1) +
        '" aria-label="下一页">›</button>';
    }
    html += "</nav>";
    pagerMount.innerHTML = html;
  }

  function syncChrome(listLen) {
    const totalPages = pageCount(listLen);
    if (catLabel) catLabel.textContent = state.category || "全部分类";
    if (orderLabel) orderLabel.textContent = orderMap[state.sortOrder] || state.sortOrder;
    if (dirBtn) {
      dirBtn.hidden = !allowAscending;
      dirBtn.classList.toggle("ascending", !!state.isAscending);
    }
    if (featured) {
      const show = state.page === 1 && !state.category;
      const hasContent = featured.childElementCount > 0 || featured.innerHTML.trim().length > 0;
      featured.hidden = !show || !hasContent;
    }
    return totalPages;
  }

  function buildCatMenu() {
    if (!catMenu) return;
    const cats = categories();
    let html =
      '<button type="button" role="option" data-cat="" class="' +
      (state.category ? "" : "active") +
      '">全部分类</button>';
    for (const c of cats) {
      html +=
        '<button type="button" role="option" data-cat="' +
        esc(c) +
        '" class="' +
        (state.category === c ? "active" : "") +
        '">' +
        esc(c) +
        "</button>";
    }
    catMenu.innerHTML = html;
  }

  function render() {
    const list = sorted(filtered());
    let totalPages = pageCount(list.length);
    if (state.page > totalPages) state.page = totalPages;
    if (state.page < 1) state.page = 1;
    totalPages = syncChrome(list.length);
    const start = (state.page - 1) * perPage;
    const pageItems = list.slice(start, start + perPage);
    listMount.innerHTML = pageItems.length
      ? pageItems.map((it, i) => cardHtml(it, i)).join("")
      : '<p class="home-empty">该分类下暂无文章</p>';
    renderPager(totalPages);
    syncUrl();
    buildCatMenu();
  }

  /** SSR already painted default date-desc page; avoid wiping LCP images. */
  function needsClientRender() {
    if (state.category) return true;
    if (state.sortOrder !== "date") return true;
    if (state.isAscending) return true;
    const q = new URLSearchParams(location.search);
    if (q.has("page")) {
      const qp = parseInt(q.get("page") || "1", 10) || 1;
      if (qp !== pathPage()) return true;
      if (qp > 1 && !/\/page\/\d+\/?$/.test(location.pathname)) return true;
    }
    return false;
  }

  function closeMenu() {
    if (!catMenu || !catBtn) return;
    catMenu.hidden = true;
    catBtn.setAttribute("aria-expanded", "false");
  }

  function toggleMenu() {
    if (!catMenu || !catBtn) return;
    const open = catMenu.hidden;
    catMenu.hidden = !open;
    catBtn.setAttribute("aria-expanded", open ? "true" : "false");
  }

  catBtn?.addEventListener("click", (e) => {
    e.stopPropagation();
    toggleMenu();
  });
  catMenu?.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-cat]");
    if (!btn) return;
    state.category = btn.getAttribute("data-cat") || "";
    state.page = 1;
    closeMenu();
    render();
  });
  orderBtn?.addEventListener("click", () => {
    const i = orderKeys.indexOf(state.sortOrder);
    state.sortOrder = orderKeys[(i + 1) % orderKeys.length] || "date";
    state.page = 1;
    render();
  });
  dirBtn?.addEventListener("click", () => {
    if (!allowAscending) return;
    state.isAscending = !state.isAscending;
    state.page = 1;
    render();
  });
  pagerMount.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-page]");
    if (!btn) return;
    const page = parseInt(btn.getAttribute("data-page") || "1", 10);
    if (!page || page === state.page) return;
    state.page = page;
    render();
    listMount.scrollIntoView({ behavior: "smooth", block: "start" });
  });
  document.addEventListener("click", (e) => {
    if (!e.target.closest("[data-home-dropdown]")) closeMenu();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeMenu();
  });
  window.addEventListener("popstate", () => {
    state = readState();
    render();
  });

  if (orderBtn && !orderBtn.title) orderBtn.title = "切换排序：创建日期 / 更新日期";
  if (toolbar) toolbar.hidden = false;
  buildCatMenu();
  syncChrome(filtered().length);

  if (needsClientRender()) render();
  else syncUrl();
})();
