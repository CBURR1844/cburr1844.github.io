/* Real-World Visual & UI Vocabulary Lookup (43 terms, 6 domains).
 * Includes live interactive UI demos (Modal, Drawer, Bottom Sheet, Popover, Cmd+K,
 * Toast, Skeleton, Empty State, Scrim, Affordance, Optimistic UI, Disclosure,
 * Tabular Numerals, Focus Ring, Sticky Header) and real Design Gallery AI studies.
 */
(function () {
  "use strict";

  var THRESHOLD = 0.72;
  var STOPWORDS = new Set([
    "a","an","and","are","as","at","be","build","by","can","do","does","explain",
    "for","from","how","i","in","is","it","kind","like","me","mean","meaning",
    "my","of","on","or","tell","that","the","this","to","video","want","what",
    "when","where","which","who","why","with","works","work","about","used","use",
    "using","into","their","them","they","your","yeah","semi","style","look"
  ]);

  var DOMAIN_META = {
    "ui-components": { badge: "UI Components", cls: "b-ui-components" },
    "ui-craft": { badge: "UI Craft", cls: "b-ui-craft" },
    "ui-layouts": { badge: "UI Layouts", cls: "b-ui-layouts" },
    "art-styles": { badge: "Art Styles", cls: "b-art-styles" },
    "lighting-color": { badge: "Lighting", cls: "b-lighting-color" },
    "motion-camera": { badge: "Motion", cls: "b-motion-camera" }
  };

  function normalizeKey(text) {
    return String(text || "").toLowerCase().trim().replace(/[^a-z0-9\s]+/g, " ").replace(/\s+/g, " ").trim();
  }
  function tokenize(text) {
    return normalizeKey(text).split(" ").filter(function (t) { return t && !STOPWORDS.has(t); });
  }
  function containsPhrase(haystack, needle) {
    if (!haystack || !needle) return false;
    var esc = needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp("(?:^|\\s)" + esc + "(?:$|\\s)").test(haystack);
  }
  function bigrams(s) {
    var out = [];
    for (var i = 0; i < s.length - 1; i++) out.push(s.slice(i, i + 2));
    return out;
  }
  function similarity(a, b) {
    if (!a || !b) return 0;
    if (a === b) return 1;
    if (a.length < 2 || b.length < 2) return 0;
    var ab = bigrams(a), bb = bigrams(b), map = new Map(), hit = 0;
    ab.forEach(function (g) { map.set(g, (map.get(g) || 0) + 1); });
    bb.forEach(function (g) { var c = map.get(g) || 0; if (c > 0) { hit++; map.set(g, c - 1); } });
    return (2 * hit) / (ab.length + bb.length);
  }

  function scoreTerm(qNorm, qTokens, entry) {
    var termRaw = entry.term || "", idRaw = entry.id || "";
    var termNorm = normalizeKey(termRaw), idNorm = normalizeKey(idRaw);
    var aliases = Array.isArray(entry.aliases) ? entry.aliases : [];
    var best = { score: 0, kind: "", label: termRaw, rationale: "" };

    if (qNorm === idNorm || qNorm === termNorm) {
      best = { score: 1.0, kind: "exact", label: termRaw, rationale: "Exact match on '" + termRaw + "'." };
    } else {
      for (var i = 0; i < aliases.length; i++) {
        if (qNorm === normalizeKey(aliases[i])) {
          best = { score: 0.95, kind: "alias", label: aliases[i], rationale: "Exact phrase match: '" + aliases[i] + "'." };
          break;
        }
      }
    }
    if (best.score < 0.9 && containsPhrase(qNorm, termNorm)) {
      best = { score: 0.9, kind: "exact", label: termRaw, rationale: "Names '" + termRaw + "'." };
    }
    if (best.score < 0.88) {
      for (var j = 0; j < aliases.length; j++) {
        var an = normalizeKey(aliases[j]);
        if (an.length >= 2 && containsPhrase(qNorm, an)) {
          best = { score: 0.88, kind: "alias", label: aliases[j], rationale: "Matches phrase '" + aliases[j] + "'." };
          break;
        }
      }
    }
    if (best.score < 0.84) {
      var labels = [{ raw: termRaw, norm: termNorm, src: "term" }].concat(
        aliases.map(function (a) { return { raw: a, norm: normalizeKey(a), src: "phrase" }; })
      );
      var qSet = new Set(qTokens);
      var qCompact = qTokens.slice().sort().join(" ") || qNorm;
      labels.forEach(function (lbl) {
        if (!lbl.norm) return;
        var lToks = tokenize(lbl.raw);
        var overlapCount = lToks.filter(function (t) { return qSet.has(t); }).length;
        var overlap = lToks.length ? overlapCount / lToks.length : 0;
        var tokenFuzzy = 0;
        if (qTokens.length <= 2) {
          qTokens.forEach(function (qt) {
            if (qt.length < 4) return;
            lToks.forEach(function (lt) {
              if (lt.length < 4) return;
              var s = similarity(qt, lt);
              if (s > tokenFuzzy) tokenFuzzy = s;
            });
          });
        }
        var fuzzy = Math.max(similarity(qNorm, lbl.norm), similarity(qCompact, lbl.norm), tokenFuzzy * 0.92);
        var score = 0;
        if (overlap >= 1 && lToks.length) score = lbl.src === "phrase" ? 0.88 : 0.9;
        else if (overlapCount >= 2 && overlap >= 0.6) score = 0.74 + 0.14 * overlap;
        else if (overlapCount >= 1 && qTokens.length <= 2 && overlap >= 0.5) score = 0.56 + 0.22 * overlap;
        else if (overlapCount >= 1 && overlap >= 0.5) score = 0.52 + 0.16 * overlap;
        else if (fuzzy >= 0.78) score = Math.min(0.84, fuzzy * 0.88);
        else if (fuzzy >= 0.58) score = fuzzy * 0.65;
        if (score > best.score) {
          best = {
            score: score,
            kind: overlapCount >= 2 ? "phrase" : (overlap >= 1 ? "tokens" : "fuzzy"),
            label: lbl.raw,
            rationale: overlapCount > 0
              ? "Matches " + lbl.src + " '" + lbl.raw + "' (" + overlapCount + "/" + lToks.length + " key words)."
              : "Fuzzy match on '" + lbl.raw + "' (" + Math.round(fuzzy * 100) + "% similar)."
          };
        }
      });
    }
    if (best.score < (best.kind === "fuzzy" ? 0.48 : 0.35)) return null;
    return { score: best.score, kind: best.kind, label: best.label, rationale: best.rationale, entry: entry };
  }

  function matchTerms(query, terms, domain) {
    var pool = domain ? terms.filter(function (t) { return t.domain === domain; }) : terms;
    var qNorm = normalizeKey(query);
    if (!qNorm) {
      return { query: "", covered: true, emptyQuery: true, matches: pool.map(function (entry) { return { score: 1, kind: "browse", label: entry.term, rationale: "", entry: entry }; }) };
    }
    var qTokens = tokenize(query);
    var hits = [];
    pool.forEach(function (e) { var r = scoreTerm(qNorm, qTokens, e); if (r) hits.push(r); });
    hits.sort(function (a, b) { return b.score - a.score || a.entry.term.localeCompare(b.entry.term); });
    return { query: query, covered: hits.length > 0 && hits[0].score >= THRESHOLD, emptyQuery: false, matches: hits };
  }

  function escapeHtml(text) {
    return String(text || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function formatSourceLabel(url) {
    try {
      var u = new URL(url);
      if (u.hostname.indexOf("nngroup.com") !== -1) return "NN/g: " + u.pathname.split("/").filter(Boolean).pop().replace(/-/g, " ");
      if (u.hostname.indexOf("developer.mozilla.org") !== -1) return "MDN: " + u.pathname.split("/").pop();
      if (u.hostname.indexOf("m3.material.io") !== -1) return "Material 3: " + u.pathname.split("/").slice(-2, -1)[0];
      if (u.hostname.indexOf("carbondesignsystem.com") !== -1) return "IBM Carbon: Empty states";
      if (u.hostname.indexOf("wikipedia.org") !== -1) return "Wikipedia: " + decodeURIComponent(u.pathname.replace(/^\/wiki\//, "").replace(/_/g, " "));
      return u.hostname;
    } catch (_e) { return url; }
  }

  function buildGapDraft(query) {
    var qNorm = normalizeKey(query);
    var slug = qNorm.replace(/\s+/g, "-") || "new-term";
    return {
      id: "art." + slug,
      term: query.trim() || "New Visual Term",
      domain: "art-styles",
      definition: "Offline preview only. Run vocab-agent locally with provider keys to research a verified definition.",
      aliases: [query.trim()].filter(Boolean),
      prompt_phrase: "Replace with a concise copy-ready prompt phrase once sourced.",
      use_when: "State the exact screen or scene where this term helps.",
      avoid_when: "State where this look adds clutter or hurts clarity.",
      real_examples: ["Add 2 real films, games, or apps using this look"],
      swatch: "halftone",
      related_terms: [],
      examples: ["Replace with a before/after prompt example."],
      sources: ["https://example.org/replace-with-verified-source"],
      status: "draft",
      last_updated: "2026-12-21"
    };
  }

  function wireCopy(btn, getText, origLabel, liveEl) {
    if (!btn) return;
    btn.addEventListener("click", function (ev) {
      ev.stopPropagation();
      var text = typeof getText === "function" ? getText() : String(getText || "");
      var done = function () {
        btn.textContent = "copied!";
        btn.classList.add("copied");
        if (liveEl) liveEl.textContent = "Copied to clipboard.";
        setTimeout(function () { btn.textContent = origLabel; btn.classList.remove("copied"); }, 1400);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done).catch(done);
      else done();
    });
  }

  function init() {
    var input = document.getElementById("vocab-input");
    if (!input) return;

    var clearBtn = document.getElementById("vocab-clear");
    var domainsEl = document.getElementById("vocab-domains");
    var cardsEl = document.getElementById("vocab-cards");
    var statusEl = document.getElementById("vocab-status");
    var gateEl = document.getElementById("vocab-gate");
    var gapPanel = document.getElementById("vocab-gap-panel");
    var gapClosest = document.getElementById("vocab-gap-closest");
    var gapFile = document.getElementById("vocab-gap-file");
    var gapJson = document.getElementById("vocab-gap-json");
    var detail = document.getElementById("vocab-detail");
    var liveEl = document.getElementById("copy-live");
    var metaDomains = document.getElementById("vocab-meta-domains");
    var metaTerms = document.getElementById("vocab-meta-terms");

    // Global interactive demo overlays
    var demoModal = document.getElementById("demo-modal");
    var demoDrawer = document.getElementById("demo-drawer");
    var demoSheet = document.getElementById("demo-sheet");
    var demoToast = document.getElementById("demo-toast");
    var demoToastMsg = document.getElementById("demo-toast-msg");
    var cmdkDialog = document.getElementById("cmdk-dialog");
    var cmdkInput = document.getElementById("cmdk-input");
    var cmdkList = document.getElementById("cmdk-list");
    var toastTimer = null;

    var data = null, activeDomain = "", invoker = null, detailRawJson = "", detailPrompt = "";
    var tabTimer = null, tabTicks = 1248;

    function showToast(msg, withUndo) {
      if (toastTimer) clearTimeout(toastTimer);
      demoToastMsg.textContent = msg;
      document.getElementById("demo-toast-undo").hidden = !withUndo;
      demoToast.hidden = false;
      toastTimer = setTimeout(function () { demoToast.hidden = true; }, 4000);
    }

    document.getElementById("demo-toast-undo").addEventListener("click", function () {
      showToast("Undid change.", false);
    });
    document.getElementById("demo-modal-close").addEventListener("click", function () { demoModal.close(); });
    document.getElementById("demo-modal-cancel").addEventListener("click", function () { demoModal.close(); });
    document.getElementById("demo-modal-confirm").addEventListener("click", function () {
      demoModal.close();
      showToast("Simulated delete confirmed (nothing deleted).", true);
    });
    document.getElementById("demo-drawer-close").addEventListener("click", function () { demoDrawer.close(); });
    document.getElementById("demo-drawer-apply").addEventListener("click", function () {
      demoDrawer.close();
      showToast("Filters applied inside drawer demo.", false);
    });
    document.getElementById("demo-sheet-close").addEventListener("click", function () { demoSheet.close(); });
    [demoModal, demoDrawer, demoSheet, cmdkDialog].forEach(function (dlg) {
      dlg.addEventListener("click", function (ev) { if (ev.target === dlg) dlg.close(); });
    });

    function renderCmdk() {
      if (!data) return;
      var q = cmdkInput.value;
      var res = matchTerms(q, data.terms, "");
      cmdkList.innerHTML = "";
      res.matches.slice(0, 10).forEach(function (m, idx) {
        var li = document.createElement("li");
        var b = document.createElement("button");
        b.type = "button";
        b.className = "cmdk-item" + (idx === 0 ? " active" : "");
        b.innerHTML = "<span>" + escapeHtml(m.entry.term) + "</span><span>" + escapeHtml(m.entry.domain) + "</span>";
        b.addEventListener("click", function () {
          cmdkDialog.close();
          openDetail(m.entry, document.getElementById("vocab-k-btn"));
        });
        li.appendChild(b);
        cmdkList.appendChild(li);
      });
      if (!res.matches.length) {
        var empty = document.createElement("li");
        empty.style.padding = "12px";
        empty.style.color = "var(--text3)";
        empty.style.fontSize = "12.5px";
        empty.textContent = "No matching terms. Press Esc to close.";
        cmdkList.appendChild(empty);
      }
    }

    function openCmdk() {
      cmdkInput.value = "";
      renderCmdk();
      if (!cmdkDialog.open) cmdkDialog.showModal();
      cmdkInput.focus();
    }

    cmdkInput.addEventListener("input", renderCmdk);
    cmdkInput.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape") {
        ev.preventDefault();
        cmdkDialog.close();
      }
    });
    cmdkDialog.addEventListener("close", function () {
      var kbtn = document.getElementById("vocab-k-btn");
      if (kbtn && typeof kbtn.focus === "function") kbtn.focus();
    });
    document.getElementById("vocab-k-btn").addEventListener("click", openCmdk);
    document.addEventListener("keydown", function (ev) {
      if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === "k") {
        ev.preventDefault();
        if (cmdkDialog.open) cmdkDialog.close();
        else openCmdk();
      }
    });

    function buildWidget(kind) {
      var box = document.createElement("div");
      box.className = "vocab-demo-box";
      box.innerHTML = "<span class=\"wdg-tag\">LIVE DEMO</span>";

      if (kind === "modal") {
        box.innerHTML += "<div class=\"wdg-row\"><button type=\"button\" class=\"wdg-btn danger\" data-act=\"modal\">Delete repo (demo)</button></div><p class=\"wdg-note\">Blocks the page behind a scrim. Press Esc or Cancel to close.</p>";
        box.querySelector("[data-act]").addEventListener("click", function () { demoModal.showModal(); });
      } else if (kind === "drawer") {
        box.innerHTML += "<div class=\"wdg-row\"><button type=\"button\" class=\"wdg-btn primary\" data-act=\"drawer\">Open filter drawer</button></div><p class=\"wdg-note\">Slides from the right edge so the main page stays in view.</p>";
        box.querySelector("[data-act]").addEventListener("click", function () { demoDrawer.showModal(); });
      } else if (kind === "bottom-sheet") {
        box.innerHTML += "<div class=\"wdg-row\"><button type=\"button\" class=\"wdg-btn\" data-act=\"sheet\">Open bottom sheet</button></div><p class=\"wdg-note\">Thumb-friendly tray anchored to the bottom edge.</p>";
        box.querySelector("[data-act]").addEventListener("click", function () { demoSheet.showModal(); });
      } else if (kind === "popover") {
        var pid = "pop-demo-" + Math.random().toString(36).slice(2, 7);
        box.innerHTML += "<div class=\"wdg-row\"><button type=\"button\" class=\"wdg-btn\" popovertarget=\"" + pid + "\">Quick options &#9662;</button></div><p class=\"wdg-note\">No backdrop dim. Click anywhere outside or press Esc.</p><div id=\"" + pid + "\" popover class=\"demo-popover\"><strong>Branch options</strong><br><br>main (default)<br>feat/vocab-demos<br>fix/mobile-wrap</div>";
      } else if (kind === "command-palette") {
        box.innerHTML += "<div class=\"wdg-row\"><button type=\"button\" class=\"wdg-btn primary\" data-act=\"cmdk\">Launch &#8984;K palette</button></div><p class=\"wdg-note\">Press Cmd+K (or Ctrl+K) anywhere to jump across all 43 terms.</p>";
        box.querySelector("[data-act]").addEventListener("click", openCmdk);
      } else if (kind === "toast") {
        box.innerHTML += "<div class=\"wdg-row\"><button type=\"button\" class=\"wdg-btn primary\" data-act=\"toast\">Save changes</button></div><p class=\"wdg-note\">Triggers a bottom-right auto-dismissing toast with Undo.</p>";
        box.querySelector("[data-act]").addEventListener("click", function () { showToast("Saved draft term.", true); });
      } else if (kind === "skeleton") {
        box.innerHTML += "<div class=\"sk-card\" data-sk><div class=\"sk-avatar\"></div><div class=\"sk-lines\"><div class=\"sk-bar w60\"></div><div class=\"sk-bar w90\"></div></div></div><div class=\"wdg-row\"><button type=\"button\" class=\"wdg-btn\" data-act=\"sk\">Toggle loaded state</button></div>";
        var sk = box.querySelector("[data-sk]");
        var btn = box.querySelector("[data-act]");
        btn.addEventListener("click", function () {
          var loaded = sk.classList.toggle("is-loaded");
          if (loaded) {
            sk.querySelector(".sk-avatar").textContent = "CR";
            sk.querySelector(".sk-lines").innerHTML = "<strong style=\"color:var(--ink);font-size:12.5px;\">Cristopher Ramirez</strong><span style=\"color:var(--text2);font-size:11.5px;\">43 design terms loaded</span>";
            btn.textContent = "Show skeleton again";
          } else {
            sk.querySelector(".sk-avatar").textContent = "";
            sk.querySelector(".sk-lines").innerHTML = "<div class=\"sk-bar w60\"></div><div class=\"sk-bar w90\"></div>";
            btn.textContent = "Toggle loaded state";
          }
        });
      } else if (kind === "empty-state") {
        box.innerHTML += "<div class=\"em-card\"><span class=\"em-icon\">[ 0 ]</span><span class=\"wdg-note\">No matches for &ldquo;neon pizza&rdquo;</span><button type=\"button\" class=\"wdg-btn\" data-act=\"reset\">Reset filters</button></div>";
        box.querySelector("[data-act]").addEventListener("click", function () { showToast("Filters reset (empty-state action).", false); });
      } else if (kind === "scrim") {
        box.innerHTML += "<div class=\"scrim-stage\" data-scrim><span>White text over busy neon</span></div><div class=\"wdg-row\"><button type=\"button\" class=\"wdg-btn\" data-act=\"scrim\">Turn scrim OFF</button></div>";
        var st = box.querySelector("[data-scrim]");
        var sb = box.querySelector("[data-act]");
        sb.addEventListener("click", function () {
          var off = st.classList.toggle("scrim-off");
          sb.textContent = off ? "Turn scrim ON" : "Turn scrim OFF";
        });
      } else if (kind === "affordance") {
        box.innerHTML += "<div class=\"wdg-row\"><span class=\"aff-dead\">Flat label (unclear)</span><button type=\"button\" class=\"aff-live\" data-act=\"aff\">Open guide &rarr;</button></div><p class=\"wdg-note\">Hover the right button: border, shadow, lift, and arrow signal clickability.</p>";
        box.querySelector("[data-act]").addEventListener("click", function () { showToast("Clear affordance invites clicks.", false); });
      } else if (kind === "optimistic") {
        box.innerHTML += "<div class=\"wdg-row\"><button type=\"button\" class=\"wdg-btn primary\" data-opt>&#9829; Instant: 42</button><button type=\"button\" class=\"wdg-btn\" data-slow>&#9829; Wait 800ms: 42</button></div><p class=\"wdg-note\">Click both to feel immediate state vs. waiting on a server.</p>";
        var optB = box.querySelector("[data-opt]"), slowB = box.querySelector("[data-slow]");
        var oc = 42, sc = 42;
        optB.addEventListener("click", function () { oc = oc === 42 ? 43 : 42; optB.textContent = "\u2665 Instant: " + oc; });
        slowB.addEventListener("click", function () {
          slowB.disabled = true; slowB.textContent = "Saving...";
          setTimeout(function () { sc = sc === 42 ? 43 : 42; slowB.textContent = "\u2665 Wait 800ms: " + sc; slowB.disabled = false; }, 800);
        });
      } else if (kind === "disclosure") {
        box.innerHTML += "<details style=\"border:1px solid var(--line);border-radius:10px;padding:8px 10px;background:color-mix(in srgb, var(--bg) 80%, transparent);\"><summary style=\"cursor:pointer;font:700 12px var(--mono);color:var(--ink);\">Advanced options (click)</summary><p class=\"wdg-note\" style=\"margin-top:6px;\">Threshold: 0.72 &middot; Output: JSON &middot; Mode: PR-only</p></details><p class=\"wdg-note\">Keeps screens clean until rare settings are needed.</p>";
      } else if (kind === "tabular") {
        box.innerHTML += "<div class=\"tab-grid\"><div class=\"tab-cell\"><small>proportional (jumps)</small><span class=\"tab-num prop\" data-tick-p>00:12.48</span></div><div class=\"tab-cell\"><small>tabular-nums (locked)</small><span class=\"tab-num fixed\" data-tick-t>00:12.48</span></div></div>";
      } else if (kind === "focus-ring") {
        box.innerHTML += "<div class=\"wdg-row\"><button type=\"button\" class=\"focus-demo-btn\">Tab 1</button><button type=\"button\" class=\"focus-demo-btn\">Tab 2</button><button type=\"button\" class=\"focus-demo-btn\">Tab 3</button></div><p class=\"wdg-note\">Press Tab to see :focus-visible outline only keyboard focus.</p>";
      } else if (kind === "sticky") {
        box.innerHTML += "<div class=\"mini-phone\" tabindex=\"0\" aria-label=\"Scrollable sticky header demo\"><div class=\"mini-sticky\">sticky header (scroll inside)</div><div class=\"mini-phone-body\"><span>Hero CTA (above the fold)</span><span>Card 1: Top pick</span><div class=\"mini-fold\">--- 390&times;664 fold line ---</div><span>Card 2: Below fold</span><span>Card 3: Scroll more</span><span>Card 4: Footer</span></div></div>";
      }
      return box;
    }

    function openDetail(entry, trigger) {
      if (trigger) invoker = trigger;
      detail.className = "vocab-detail d-" + entry.domain;
      var mediaHost = document.getElementById("vocab-detail-media");
      if (entry.preview_img) {
        mediaHost.innerHTML = "<div class=\"vocab-media\" style=\"border:0;\"><img src=\"" + escapeHtml(entry.preview_img) + "\" alt=\"" + escapeHtml(entry.term) + " example\"><span class=\"vocab-media-cap\">" + escapeHtml(entry.preview_caption || "Example") + "</span></div>";
      } else {
        mediaHost.innerHTML = "<div class=\"vocab-swatch sw-" + escapeHtml(entry.swatch || "parallax") + "\" style=\"border:0;\"><span class=\"sw-label\">" + escapeHtml(entry.id) + "</span></div>";
      }
      document.getElementById("vocab-detail-id").textContent = entry.id + " · " + entry.status;
      document.getElementById("vocab-detail-title").textContent = entry.term;
      document.getElementById("vocab-detail-def").textContent = entry.definition;
      detailPrompt = entry.prompt_phrase || "";
      document.getElementById("vocab-detail-prompt").textContent = detailPrompt;
      document.getElementById("vocab-detail-use").textContent = entry.use_when || "";
      document.getElementById("vocab-detail-avoid").textContent = entry.avoid_when || "";
      document.getElementById("vocab-detail-reals").innerHTML = (entry.real_examples || []).map(function (r) { return "<li>" + escapeHtml(r) + "</li>"; }).join("");
      document.getElementById("vocab-detail-aliases").textContent = (entry.aliases || []).join(" · ") || "none";
      document.getElementById("vocab-detail-sources").innerHTML = (entry.sources || []).map(function (s) {
        return "<li><a href=\"" + escapeHtml(s) + "\" target=\"_blank\" rel=\"noopener noreferrer\">" + escapeHtml(formatSourceLabel(s)) + " &nearr;</a></li>";
      }).join("");
      var relWrap = document.getElementById("vocab-detail-rel");
      relWrap.innerHTML = "";
      (entry.related_terms || []).forEach(function (rid) {
        var target = data.byId[rid];
        var b = document.createElement("button");
        b.type = "button";
        b.className = "vocab-rel-btn";
        b.textContent = target ? target.term : rid;
        b.addEventListener("click", function () { if (target) openDetail(target, null); });
        relWrap.appendChild(b);
      });
      detailRawJson = JSON.stringify(entry, null, 2);
      document.getElementById("vocab-detail-json").textContent = detailRawJson;
      if (!detail.open) detail.showModal();
    }

    function makeCard(m, emptyQuery) {
      var e = m.entry;
      var card = document.createElement("article");
      card.className = "glass vocab-card d-" + e.domain;
      var dmeta = DOMAIN_META[e.domain] || { badge: e.domain, cls: "b-ui-layouts" };
      var pct = Math.round(m.score * 100);
      var aliases = (e.aliases || []).filter(function (a) { return emptyQuery || normalizeKey(a) !== normalizeKey(m.label); });
      var shown = aliases.slice(0, 2);

      if (e.demo_widget) {
        card.appendChild(buildWidget(e.demo_widget));
      } else if (e.preview_img) {
        var media = document.createElement("div");
        media.className = "vocab-media";
        media.innerHTML = "<img src=\"" + escapeHtml(e.preview_img) + "\" alt=\"" + escapeHtml(e.term) + " real-world design example\"><span class=\"vocab-media-cap\">" + escapeHtml(e.preview_caption || "Design Gallery study") + "</span>";
        card.appendChild(media);
      } else {
        var sw = document.createElement("div");
        sw.className = "vocab-swatch sw-" + escapeHtml(e.swatch || "parallax");
        sw.setAttribute("aria-hidden", "true");
        sw.innerHTML = "<span class=\"sw-label\">Visual cue · see real examples below</span>";
        card.appendChild(sw);
      }

      var body = document.createElement("div");
      body.className = "vocab-card-body";
      body.innerHTML =
        "<div class=\"vocab-card-top\">" +
          "<span class=\"vocab-id\">" + escapeHtml(e.id) + "</span>" +
          (emptyQuery
            ? "<span class=\"hub-badge " + dmeta.cls + "\">" + escapeHtml(dmeta.badge) + "</span>"
            : "<span class=\"vocab-score-wrap\"><span class=\"vocab-score-row\"><span class=\"vocab-meter\"><i style=\"width:" + pct + "%\"></i></span>" + pct + "%</span><span class=\"vocab-gate-note\">tick = 0.72 gate</span></span>") +
        "</div>" +
        "<h2>" + escapeHtml(e.term) + "</h2>" +
        "<p class=\"vocab-def\">" + escapeHtml(e.definition) + "</p>" +
        (!emptyQuery && m.rationale ? "<p class=\"vocab-rationale\">" + escapeHtml(m.rationale) + "</p>" : "") +
        "<div class=\"vocab-usage\">" +
          "<p><span class=\"u-yes\">Use when:</span> " + escapeHtml(e.use_when) + "</p>" +
          "<p><span class=\"u-no\">Skip when:</span> " + escapeHtml(e.avoid_when) + "</p>" +
        "</div>" +
        "<p class=\"vocab-real\"><strong>Real examples:</strong> " + escapeHtml((e.real_examples || []).join(" · ")) + "</p>" +
        "<div class=\"vocab-replaces\">" +
          "<span class=\"vocab-replaces-lbl\">Replaces:</span>" +
          (!emptyQuery ? "<span class=\"vocab-tag kind\">" + escapeHtml(m.kind) + ": " + escapeHtml(m.label) + "</span>" : "") +
          shown.map(function (a) { return "<span class=\"vocab-tag\">" + escapeHtml(a) + "</span>"; }).join("") +
        "</div>" +
        "<div class=\"vocab-card-actions\">" +
          "<button type=\"button\" class=\"vocab-prompt-btn\" aria-label=\"Copy prompt phrase for " + escapeHtml(e.term) + "\">copy prompt</button>" +
          "<button type=\"button\" class=\"vocab-card-open\">details &rarr;</button>" +
        "</div>";

      wireCopy(body.querySelector(".vocab-prompt-btn"), e.prompt_phrase || e.definition, "copy prompt", liveEl);
      var openBtn = body.querySelector(".vocab-card-open");
      openBtn.addEventListener("click", function () { openDetail(e, openBtn); });
      card.appendChild(body);
      return card;
    }

    function startTabularTimer() {
      if (tabTimer) clearInterval(tabTimer);
      var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (reduce) return;
      tabTimer = setInterval(function () {
        var ps = document.querySelectorAll("[data-tick-p]");
        var ts = document.querySelectorAll("[data-tick-t]");
        if (!ps.length && !ts.length) return;
        tabTicks = (tabTicks + 17) % 5999;
        var secs = String(Math.floor(tabTicks / 100)).padStart(2, "0");
        var hs = String(tabTicks % 100).padStart(2, "0");
        var str = "00:" + secs + "." + hs;
        ps.forEach(function (el) { el.textContent = str; });
        ts.forEach(function (el) { el.textContent = str; });
      }, 150);
    }

    function render() {
      if (!data) return;
      var q = input.value;
      clearBtn.hidden = !q.trim();
      var res = matchTerms(q, data.terms, activeDomain);

      if (res.emptyQuery) {
        statusEl.textContent = res.matches.length + " real-world terms";
        gateEl.textContent = activeDomain ? (DOMAIN_META[activeDomain] ? DOMAIN_META[activeDomain].badge.toUpperCase() : activeDomain) : "6 DOMAINS";
        gateEl.classList.remove("gap");
        gapPanel.hidden = true;
      } else if (res.covered) {
        statusEl.textContent = "Match: " + res.matches[0].entry.term + " (" + Math.round(res.matches[0].score * 100) + "% · " + res.matches[0].kind + ")";
        gateEl.textContent = "FOUND · " + res.matches.length;
        gateEl.classList.remove("gap");
        gapPanel.hidden = true;
      } else {
        statusEl.textContent = "No term >= 0.72 for '" + q.trim() + "'";
        gateEl.textContent = "NOT IN LIST";
        gateEl.classList.add("gap");
        gapClosest.textContent = res.matches.length ? "Closest below 0.72: " + res.matches[0].entry.term + " (" + Math.round(res.matches[0].score * 100) + "%)." : "Closest existing match: none above 48% fuzzy floor.";
        var draft = buildGapDraft(q);
        gapFile.textContent = "vocab/" + draft.domain + ".json · draft PR preview";
        gapJson.textContent = JSON.stringify(draft, null, 2);
        gapPanel.hidden = false;
      }

      cardsEl.innerHTML = "";
      if (res.emptyQuery && !activeDomain) {
        cardsEl.style.display = "grid";
        cardsEl.style.gridTemplateColumns = "minmax(0, 1fr)";
        cardsEl.style.gap = "24px";
        data.manifest.domains.forEach(function (dom) {
          var group = document.createElement("div");
          group.className = "vocab-domain-group";
          group.innerHTML = "<div class=\"vocab-domain-head-row\"><div class=\"vocab-domain-head d-" + escapeHtml(dom.domain) + "\">" + escapeHtml(dom.title) + " (" + dom.count + ")</div><span class=\"vocab-domain-desc\">" + escapeHtml(dom.description) + "</span></div>";
          var grid = document.createElement("div");
          grid.className = "vocab-cards";
          res.matches.filter(function (m) { return m.entry.domain === dom.domain; }).forEach(function (m) { grid.appendChild(makeCard(m, true)); });
          group.appendChild(grid);
          cardsEl.appendChild(group);
        });
      } else {
        cardsEl.style.display = ""; cardsEl.style.gridTemplateColumns = ""; cardsEl.style.gap = "";
        res.matches.forEach(function (m) { cardsEl.appendChild(makeCard(m, res.emptyQuery)); });
      }
      startTabularTimer();
    }

    function buildDomains() {
      var order = ["ui-components", "ui-craft", "ui-layouts", "art-styles", "lighting-color", "motion-camera"];
      data.manifest.domains.sort(function (a, b) {
        return order.indexOf(a.domain) - order.indexOf(b.domain);
      });
      var opts = [{ slug: "", title: "All", count: data.manifest.total_terms }].concat(
        data.manifest.domains.map(function (d) { return { slug: d.domain, title: d.title, count: d.count }; })
      );
      domainsEl.innerHTML = "";
      opts.forEach(function (o) {
        var b = document.createElement("button");
        b.type = "button";
        b.className = "hub-chip";
        b.setAttribute("aria-pressed", o.slug === activeDomain ? "true" : "false");
        b.innerHTML = escapeHtml(o.title) + " <span class=\"n\">" + o.count + "</span>";
        b.addEventListener("click", function () {
          activeDomain = o.slug;
          Array.prototype.forEach.call(domainsEl.children, function (c) { c.setAttribute("aria-pressed", "false"); });
          b.setAttribute("aria-pressed", "true");
          render();
        });
        domainsEl.appendChild(b);
      });
    }

    document.getElementById("vocab-detail-close").addEventListener("click", function () { detail.close(); });
    detail.addEventListener("click", function (ev) { if (ev.target === detail) detail.close(); });
    detail.addEventListener("close", function () { if (invoker && typeof invoker.focus === "function") invoker.focus(); invoker = null; });
    input.addEventListener("input", render);
    clearBtn.addEventListener("click", function () { input.value = ""; render(); input.focus(); });
    document.querySelectorAll(".vocab-sample").forEach(function (b) {
      b.addEventListener("click", function () { input.value = b.getAttribute("data-q") || ""; render(); });
    });

    wireCopy(document.getElementById("vocab-detail-copy"), function () { return detailRawJson; }, "copy", liveEl);
    wireCopy(document.getElementById("vocab-detail-prompt-btn"), function () { return detailPrompt; }, "copy prompt", liveEl);
    wireCopy(document.getElementById("vocab-gap-copy-btn"), function () { return gapJson.textContent; }, "copy", liveEl);
    wireCopy(document.getElementById("vocab-cli-copy"), function () { return document.getElementById("vocab-cli-code").textContent; }, "copy", liveEl);

    var params = new URLSearchParams(window.location.search);
    if (params.get("q")) input.value = params.get("q");

    fetch("index.json")
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .then(function (manifest) {
        return Promise.all(manifest.domains.map(function (d) { return fetch(d.file).then(function (res) { return res.json(); }); }))
          .then(function (domainFiles) {
            var terms = [], byId = {};
            domainFiles.forEach(function (df) { (df.terms || []).forEach(function (t) { terms.push(t); byId[t.id] = t; }); });
            data = { manifest: manifest, terms: terms, byId: byId };
            if (metaDomains) metaDomains.textContent = String(manifest.domains.length);
            if (metaTerms) metaTerms.textContent = String(manifest.total_terms);
            buildDomains();
            render();
            if (params.get("open") && byId[params.get("open")]) openDetail(byId[params.get("open")], null);
          });
      })
      .catch(function (err) { statusEl.textContent = "Could not load vocabulary JSON: " + err.message; });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
