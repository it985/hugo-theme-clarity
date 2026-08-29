(() => {
  const root = document.getElementById("archive-root");
  const mount = document.getElementById("archive-mount");
  if (!root || !mount) return;

  let items = [];
  try {
    const el = document.getElementById("archive-payload");
    if (el && el.textContent) {
      items = JSON.parse(el.textContent);
    } else {
      const b64 = root.getAttribute("data-archive-payload") || "";
      if (!b64) return;
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const raw = new TextDecoder().decode(bytes);
      items = JSON.parse(raw);
    }
    if (typeof items === "string") items = JSON.parse(items);
  } catch (err) {
    console.warn("[archive]", err);
    return;
  }

  if (!Array.isArray(items) || !items.length) return;

  const birthYear = Number(root.dataset.birthYear || 2000) || 2000;
  const allowAscending = root.dataset.allowAscending !== "false";
  const orderMap = { date: "创建日期", updated: "更新日期" };
  const orderKeys = Object.keys(orderMap);

  let category = "";
  let sortOrder = "date";
  let isAscending = false;

  const toolbar = document.getElementById("archive-toolbar");
  const catBtn = document.getElementById("archive-cat-btn");
  const catMenu = document.getElementById("archive-cat-menu");
  const catLabel = document.getElementById("archive-cat-label");
  const orderBtn = document.getElementById("archive-order-btn");
  const orderLabel = document.getElementById("archive-order-label");
  const dirBtn = document.getElementById("archive-dir-btn");
  const countEl = document.getElementById("archive-count");
  const wordsEl = document.getElementById("archive-words");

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


  function formatWords(n) {
    n = Number(n) || 0;
    if (n >= 10000) {
      const v = n / 10000;
      return (Math.round(v * 10) / 10) + "万";
    }
    return String(n);
  }

  function monthDay(iso) {
    if (!iso || iso.length < 10) return "";
    return iso.slice(5, 7) + "-" + iso.slice(8, 10);
  }

  function categories() {
    const set = new Set();
    for (const it of items) {
      if (it.category) set.add(it.category);
    }
    return [...set].sort((a, b) => a.localeCompare(b, "zh-CN"));
  }

  function filtered() {
    return items.filter((it) => !category || it.category === category);
  }

  function sorted(list) {
    const key = sortOrder === "updated" ? "updatedMs" : "dateMs";
    const dir = isAscending ? 1 : -1;
    return list.slice().sort((a, b) => {
      const d = (a[key] - b[key]) * dir;
      if (d) return d;
      return (a.dateMs - b.dateMs) * dir;
    });
  }

  function grouped(list) {
    const yearKey = sortOrder === "updated" ? "yearUpdated" : "yearDate";
    const map = new Map();
    for (const it of list) {
      const y = String(it[yearKey] || it.yearDate || "");
      if (!map.has(y)) map.set(y, []);
      map.get(y).push(it);
    }
    const entries = [...map.entries()];
    entries.sort((a, b) => (isAscending ? a[0].localeCompare(b[0]) : b[0].localeCompare(a[0])));
    return entries;
  }

  function renderItem(it, index) {
    const useUpdated = sortOrder === "updated";
    const mainIso = useUpdated ? it.updated : it.date;
    const showCreated =
      useUpdated &&
      it.date &&
      it.updated &&
      it.date !== it.updated &&
      Math.abs((it.updatedMs || 0) - (it.dateMs || 0)) > 86400 * 2;

    const tags = Array.isArray(it.tags) ? it.tags : [];
    const accent = safeColor(it.color) ? `--c-accent: ${esc(safeColor(it.color))};` : "";
    const delay = (index * 0.03).toFixed(2);

    let tagsHtml = "";
    if (tags.length) {
      tagsHtml =
        '<ul class="dim-hover info tag-list">' +
        tags.map((t) => "<li>" + esc(t) + "</li>").join("") +
        "</ul>";
    }

    let createdHtml = "";
    if (showCreated) {
      const sameYear = String(it.date).slice(0, 4) === String(it.updated).slice(0, 4);
      const label = sameYear ? monthDay(it.date) : it.date;
      createdHtml =
        '<time class="dim-hover info created-date" datetime="' +
        esc(it.date) +
        '">' +
        esc(label) +
        "</time>";
    }

    const catDot = it.category
      ? '<span class="cat-dot" aria-hidden="true"' +
        (safeColor(it.color) ? ' style="background:' + esc(safeColor(it.color)) + '"' : "") +
        "></span>"
      : "";

    return (
      '<li class="archive-item article-item" style="--delay: ' +
      delay +
      "s;" +
      accent +
      '">' +
      '<time class="dim-hover" datetime="' +
      esc(mainIso) +
      '">' +
      esc(monthDay(mainIso)) +
      "</time>" +
      '<div class="gradient-card">' +
      '<a class="article-link scrollbar-hidden scrollcheck-x" href="' +
      esc(it.href) +
      '"' +
      (it.description ? ' title="' + esc(it.description) + '"' : "") +
      ">" +
      '<span class="article-title">' +
      catDot +
      esc(it.title) +
      "</span>" +
      createdHtml +
      tagsHtml +
      "</a></div></li>"
    );
  }

  function render() {
    const list = sorted(filtered());
    const groups = grouped(list);
    let totalWords = 0;
    for (const it of list) totalWords += Number(it.words) || 0;

    if (countEl) countEl.textContent = list.length + " 篇";
    if (wordsEl) wordsEl.textContent = formatWords(totalWords) + " 字";
    if (catLabel) catLabel.textContent = category || "全部分类";
    if (orderLabel) orderLabel.textContent = orderMap[sortOrder] || sortOrder;
    if (dirBtn) {
      dirBtn.classList.toggle("ascending", !!isAscending);
      dirBtn.hidden = !allowAscending;
    }

    if (!groups.length) {
      mount.innerHTML = '<p class="archive-empty">该分类下暂无文章</p>';
      return;
    }

    let html = "";
    let globalIdx = 0;
    for (const [year, yearGroup] of groups) {
      let yw = 0;
      for (const it of yearGroup) yw += Number(it.words) || 0;
      const age = (Number(year) || 0) - birthYear;
      html +=
        '<section class="archive-group" data-year="' +
        esc(year) +
        '">' +
        '<div class="archive-title">' +
        '<h2 class="archive-year">' +
        esc(year) +
        "</h2>" +
        '<div class="archive-age" aria-hidden="true"><span>' +
        age +
        '</span><span class="age-label">岁</span></div>' +
        '<div class="archive-info"><span>' +
        formatWords(yw) +
        "字</span><span>" +
        yearGroup.length +
        "篇</span></div></div>" +
        '<menu class="archive-list">';
      for (const it of yearGroup) {
        html += renderItem(it, globalIdx++);
      }
      html += "</menu></section>";
    }
    mount.innerHTML = html;
  }

  function buildCatMenu() {
    if (!catMenu) return;
    const cats = categories();
    let html =
      '<button type="button" role="option" data-cat="" class="' +
      (!category ? "active" : "") +
      '">全部分类</button>';
    for (const c of cats) {
      html +=
        '<button type="button" role="option" data-cat="' +
        esc(c) +
        '" class="' +
        (category === c ? "active" : "") +
        '">' +
        esc(c) +
        "</button>";
    }
    catMenu.innerHTML = html;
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
    category = btn.getAttribute("data-cat") || "";
    buildCatMenu();
    closeMenu();
    render();
  });

  orderBtn?.addEventListener("click", () => {
    const i = orderKeys.indexOf(sortOrder);
    sortOrder = orderKeys[(i + 1) % orderKeys.length] || "date";
    render();
  });

  dirBtn?.addEventListener("click", () => {
    if (!allowAscending) return;
    isAscending = !isAscending;
    render();
  });

  document.addEventListener("click", (e) => {
    if (!root.contains(e.target)) closeMenu();
    else if (!e.target.closest("[data-archive-dropdown]")) closeMenu();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeMenu();
  });

  buildCatMenu();
  if (toolbar) toolbar.hidden = false;
  if (dirBtn) {
    dirBtn.classList.toggle("ascending", !!isAscending);
    dirBtn.hidden = !allowAscending;
  }
  // Keep Hugo SSR list on default sort — avoid main-thread reflow on first paint.
  if (wordsEl) {
    let total = 0;
    for (const it of items) total += Number(it.words) || 0;
    wordsEl.textContent = formatWords(total) + " 字";
  }
})();
