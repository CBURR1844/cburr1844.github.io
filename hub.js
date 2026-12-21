/* ADHD Hub progressive enhancement:
 * - Native <dialog> mobile nav with exact invoker focus restoration
 * - Search + category chip filtering with aria-live status
 * - Interactive storyboard frame selection & theater modal
 * - One-click snippet copy with live confirmation
 * - Same-origin hover prefetch (Modern Web Guidance)
 */
(function () {
  "use strict";
  document.documentElement.classList.add("has-js");

  /* ---------- 1. Native <dialog> mobile nav ---------- */
  var menuBtn = document.querySelector(".nav-toggle");
  var menuDialog = document.getElementById("site-menu");
  var menuInvoker = null;
  var prevOverflow = "";

  function closeMenu() {
    if (!menuDialog || !menuDialog.open) return;
    menuDialog.close();
  }

  if (menuBtn && menuDialog && typeof menuDialog.showModal === "function") {
    menuBtn.addEventListener("click", function () {
      menuInvoker = menuBtn;
      prevOverflow = document.documentElement.style.overflow;
      document.documentElement.style.overflow = "hidden";
      menuBtn.setAttribute("aria-expanded", "true");
      menuDialog.showModal();
    });
    menuDialog.addEventListener("close", function () {
      document.documentElement.style.overflow = prevOverflow;
      menuBtn.setAttribute("aria-expanded", "false");
      if (menuInvoker && typeof menuInvoker.focus === "function") {
        menuInvoker.focus();
      }
      menuInvoker = null;
    });
    menuDialog.addEventListener("click", function (e) {
      if (e.target === menuDialog) closeMenu();
    });
    var closeMenuBtn = menuDialog.querySelector(".menu-close");
    if (closeMenuBtn) closeMenuBtn.addEventListener("click", closeMenu);
    menuDialog.querySelectorAll("a").forEach(function (link) {
      link.addEventListener("click", closeMenu);
    });
  }

  /* ---------- 2. Search + Category chip filter ---------- */
  document.querySelectorAll("[data-hub-filter]").forEach(function (root) {
    var input = root.querySelector(".hub-search-input");
    var chips = Array.prototype.slice.call(root.querySelectorAll(".hub-chip"));
    var statusEl = root.querySelector(".hub-status-text");
    var clearBtn = root.querySelector(".hub-clear");
    var listId = root.getAttribute("data-hub-filter");
    var container = document.getElementById(listId);
    if (!container) return;
    var items = Array.prototype.slice.call(container.querySelectorAll("[data-filter-item]"));
    var emptyEl = document.getElementById(listId + "-empty");
    var activeCat = "";

    function applyFilter() {
      var q = input ? input.value.trim().toLowerCase() : "";
      var shown = 0;
      items.forEach(function (el) {
        var cat = (el.getAttribute("data-category") || "").toLowerCase();
        var hay = (el.getAttribute("data-search") || el.textContent || "").toLowerCase();
        var matchCat = !activeCat || cat.split(",").indexOf(activeCat) !== -1;
        var matchQ = !q || hay.indexOf(q) !== -1;
        var ok = matchCat && matchQ;
        el.hidden = !ok;
        if (ok) shown++;
      });
      if (statusEl) {
        var noun = root.getAttribute("data-item-noun") || "items";
        statusEl.textContent = "showing " + shown + " of " + items.length + " " + noun;
      }
      if (clearBtn) clearBtn.hidden = !(q || activeCat);
      if (emptyEl) emptyEl.hidden = shown > 0;
    }

    chips.forEach(function (chip) {
      chip.addEventListener("click", function () {
        activeCat = (chip.getAttribute("data-cat") || "").toLowerCase();
        chips.forEach(function (c) {
          c.setAttribute("aria-pressed", c === chip ? "true" : "false");
        });
        applyFilter();
      });
    });

    if (input) {
      input.addEventListener("input", applyFilter);
    }
    if (clearBtn) {
      clearBtn.addEventListener("click", function () {
        activeCat = "";
        if (input) input.value = "";
        chips.forEach(function (c) {
          c.setAttribute("aria-pressed", c.getAttribute("data-cat") === "" ? "true" : "false");
        });
        applyFilter();
        if (input) input.focus();
      });
    }
    applyFilter();
  });

  /* ---------- 3. Storyboard interactive highlight + theater modal ---------- */
  var sbDialog = document.getElementById("storyboard-dialog");
  var sbInvoker = null;
  var sbPrevOverflow = "";
  var sbCurrentFrames = [];
  var sbCurrentIndex = 0;

  function renderDialogFrame() {
    if (!sbDialog || !sbCurrentFrames.length) return;
    var f = sbCurrentFrames[sbCurrentIndex];
    var stageLabel = sbDialog.querySelector(".sb-dialog-stage-label");
    var frameTitle = sbDialog.querySelector(".sb-dialog-frame-title");
    var frameText = sbDialog.querySelector(".sb-dialog-frame-text");
    var frameArt = sbDialog.querySelector(".sb-dialog-art");
    var counter = sbDialog.querySelector(".sb-dialog-counter");
    if (stageLabel) stageLabel.textContent = f.stage;
    if (frameTitle) frameTitle.textContent = f.title;
    if (frameText) frameText.textContent = f.text;
    if (frameArt) frameArt.innerHTML = f.artHtml;
    if (counter) counter.textContent = "Frame " + (sbCurrentIndex + 1) + " of " + sbCurrentFrames.length;
  }

  document.querySelectorAll("[data-storyboard]").forEach(function (sb) {
    var tabs = Array.prototype.slice.call(sb.querySelectorAll(".sb-tab"));
    var frames = Array.prototype.slice.call(sb.querySelectorAll(".sb-frame"));
    function selectFrame(idx) {
      tabs.forEach(function (t, i) { t.setAttribute("aria-selected", i === idx ? "true" : "false"); });
      frames.forEach(function (fr, i) { fr.classList.toggle("is-active", i === idx); });
    }
    function openTheater(idx, invoker) {
      if (!sbDialog || typeof sbDialog.showModal !== "function") return;
      var card = sb.closest(".hub-card");
      var skillName = card ? (card.querySelector("h3") ? card.querySelector("h3").textContent : "") : "";
      var whyText = card ? (card.querySelector(".why-box") ? card.querySelector(".why-box").textContent : "") : "";
      sbCurrentFrames = frames.map(function (fr) {
        return {
          stage: (fr.querySelector(".sb-stage-tag") || {}).textContent || "",
          title: (fr.querySelector("h4") || {}).textContent || "",
          text: (fr.querySelector("p") || {}).textContent || "",
          artHtml: (fr.querySelector(".sb-art") || {}).innerHTML || ""
        };
      });
      sbCurrentIndex = typeof idx === "number" ? idx : Math.max(0, frames.findIndex(function (fr) { return fr.classList.contains("is-active"); }));
      var titleEl = sbDialog.querySelector(".sb-dialog-title");
      var whyEl = sbDialog.querySelector(".sb-dialog-why");
      if (titleEl) titleEl.textContent = skillName;
      if (whyEl) whyEl.textContent = whyText;
      renderDialogFrame();
      sbInvoker = invoker;
      sbPrevOverflow = document.documentElement.style.overflow;
      document.documentElement.style.overflow = "hidden";
      sbDialog.showModal();
    }
    tabs.forEach(function (tab, idx) {
      tab.addEventListener("click", function () { selectFrame(idx); });
    });
    frames.forEach(function (fr, idx) {
      fr.addEventListener("click", function () { selectFrame(idx); });
    });

    var expandBtn = sb.querySelector(".sb-expand");
    if (expandBtn) {
      expandBtn.addEventListener("click", function () {
        openTheater(undefined, expandBtn);
      });
    }
  });

  if (sbDialog) {
    sbDialog.addEventListener("close", function () {
      document.documentElement.style.overflow = sbPrevOverflow;
      if (sbInvoker && typeof sbInvoker.focus === "function") sbInvoker.focus();
      sbInvoker = null;
    });
    sbDialog.addEventListener("click", function (e) {
      if (e.target === sbDialog) sbDialog.close();
    });
    var sbClose = sbDialog.querySelector(".sb-dialog-close");
    if (sbClose) sbClose.addEventListener("click", function () { sbDialog.close(); });
    var sbPrev = sbDialog.querySelector(".sb-prev");
    var sbNext = sbDialog.querySelector(".sb-next");
    if (sbPrev) sbPrev.addEventListener("click", function () {
      if (!sbCurrentFrames.length) return;
      sbCurrentIndex = (sbCurrentIndex - 1 + sbCurrentFrames.length) % sbCurrentFrames.length;
      renderDialogFrame();
    });
    if (sbNext) sbNext.addEventListener("click", function () {
      if (!sbCurrentFrames.length) return;
      sbCurrentIndex = (sbCurrentIndex + 1) % sbCurrentFrames.length;
      renderDialogFrame();
    });
    sbDialog.addEventListener("keydown", function (e) {
      if (e.key === "ArrowLeft" && sbPrev) sbPrev.click();
      if (e.key === "ArrowRight" && sbNext) sbNext.click();
    });
  }

  /* ---------- 4. Copy-to-clipboard for Snippets ---------- */
  var liveAnnounce = document.getElementById("copy-live");
  document.querySelectorAll(".copy-btn").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var shell = btn.closest(".code-shell");
      var code = shell ? shell.querySelector("code") : null;
      if (!code) return;
      var text = code.textContent || "";
      var done = function () {
        var orig = btn.getAttribute("data-label") || "copy";
        btn.setAttribute("data-label", orig);
        btn.textContent = "copied";
        btn.classList.add("copied");
        if (liveAnnounce) liveAnnounce.textContent = "Copied snippet to clipboard.";
        setTimeout(function () {
          btn.textContent = orig;
          btn.classList.remove("copied");
        }, 1800);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, function () {});
      }
    });
  });

  /* ---------- 5. Same-origin hover prefetch (Modern Web Guidance) ---------- */
  var prefetched = {};
  function maybePrefetch(a) {
    if (!a || !a.href) return;
    try {
      var u = new URL(a.href, location.href);
      if (u.origin !== location.origin || u.pathname === location.pathname) return;
      if (prefetched[u.href]) return;
      prefetched[u.href] = true;
      var link = document.createElement("link");
      link.rel = "prefetch";
      link.href = u.href;
      document.head.appendChild(link);
    } catch (_) {}
  }
  document.querySelectorAll("nav a[href], .open a[href], .hub-btn[href]").forEach(function (a) {
    a.addEventListener("mouseenter", function () { maybePrefetch(a); }, { passive: true });
    a.addEventListener("focus", function () { maybePrefetch(a); }, { passive: true });
  });
})();
