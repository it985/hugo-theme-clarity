/**
 * Code block interactions: copy / wrap / collapse.
 * Targets figure[data-codeblock] from render-codeblock.html.
 */
(() => {
  const blocks = document.querySelectorAll("[data-codeblock]");
  if (!blocks.length) return;

  function codeText(block) {
    // Prefer <code> so line-number column (lineNos) is not copied.
    const code = block.querySelector(".chroma code, pre code, code");
    if (code) return (code.textContent || "").replace(/\n$/, "");
    const pre = block.querySelector("pre.chroma, pre");
    if (!pre) return "";
    return (pre.textContent || "").replace(/\n$/, "");
  }

  async function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return;
    }
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.top = "-9999px";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, ta.value.length);
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    if (!ok) throw new Error("copy failed");
  }

  function bind(block) {
    const body = block.querySelector(".code-body");
    const wrapBtn = block.querySelector("[data-code-wrap]");
    const copyBtn = block.querySelector("[data-code-copy]");
    const foldBtn = block.querySelector("[data-code-fold]");

    if (wrapBtn && body) {
      const syncWrap = () => {
        const on = body.classList.contains("wrap");
        wrapBtn.setAttribute("aria-pressed", on ? "true" : "false");
        wrapBtn.textContent = on ? "横向滚动" : "自动换行";
        wrapBtn.title = on ? "切换为横向滚动" : "切换为自动换行";
      };
      syncWrap();
      wrapBtn.addEventListener("click", () => {
        body.classList.toggle("wrap");
        syncWrap();
      });
    }

    if (copyBtn) {
      let timer = 0;
      if (!copyBtn.dataset.label) {
        copyBtn.dataset.label = (copyBtn.textContent || "复制").trim() || "复制";
      }
      const label = () => copyBtn.dataset.label || "复制";
      copyBtn.addEventListener("click", async () => {
        const text = codeText(block);
        if (!text) return;
        try {
          await copyText(text);
          copyBtn.textContent = "已复制";
          copyBtn.classList.add("is-copied");
          copyBtn.setAttribute("aria-live", "polite");
          window.clearTimeout(timer);
          timer = window.setTimeout(() => {
            copyBtn.textContent = label();
            copyBtn.classList.remove("is-copied");
          }, 1600);
        } catch (err) {
          copyBtn.textContent = "失败";
          window.clearTimeout(timer);
          timer = window.setTimeout(() => {
            copyBtn.textContent = label();
          }, 1600);
          console.warn("[codeblock] copy", err);
        }
      });
    }

    if (foldBtn) {
      const icon = foldBtn.querySelector(".toggle-icon");
      const syncFold = () => {
        const collapsed = block.classList.contains("collapsed");
        foldBtn.setAttribute("aria-expanded", collapsed ? "false" : "true");
        foldBtn.setAttribute("aria-label", collapsed ? "展开代码块" : "折叠代码块");
        foldBtn.title = collapsed ? "展开代码块" : "折叠代码块";
        if (icon) icon.classList.toggle("is-collapsed", collapsed);
      };
      syncFold();
      foldBtn.addEventListener("click", () => {
        block.classList.toggle("collapsed");
        syncFold();
      });
    }
  }

  blocks.forEach(bind);
})();
