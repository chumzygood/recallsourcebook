/* RecallSourcebook product watchlist. Stored only in localStorage; no cookies; only same-site static files are read. */
(function () {
  "use strict";
  var BASE = "/recallsourcebook/";
  var KEY = "recallsourcebook.watchlist";
  var MAX = 30;
  var MAXLEN = 60;

  function norm(s) {
    s = String(s || "");
    if (s.normalize) s = s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
    return s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  }
  function tidy(s) { return String(s || "").replace(/\s+/g, " ").trim().slice(0, MAXLEN); }
  function load() {
    try {
      var v = JSON.parse(window.localStorage.getItem(KEY) || "[]");
      if (!Array.isArray(v)) return [];
      var seen = Object.create(null);
      return v.filter(function (x) {
        if (!x || typeof x.term !== "string") return false;
        var n = norm(x.term);
        if (!n || seen[n]) return false;
        seen[n] = true;
        return true;
      }).slice(0, MAX);
    } catch (e) { return []; }
  }
  function store(list) { window.localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX))); }
  function has(term) {
    var n = norm(term);
    return load().some(function (x) { return norm(x.term) === n; });
  }
  function add(term) {
    term = tidy(term);
    if (!norm(term)) return "Enter a brand, product word, or company.";
    var list = load();
    if (list.some(function (x) { return norm(x.term) === norm(term); })) return "\u201c" + term + "\u201d is already on your watchlist.";
    if (list.length >= MAX) return "Your watchlist already has " + MAX + " entries. Remove one first.";
    list.push({ term: term, addedAt: new Date().toISOString() });
    try { store(list); } catch (e) { return "This browser did not allow the watchlist to be saved."; }
    return "Added \u201c" + term + "\u201d to your watchlist. It is stored only in this browser.";
  }
  function removeTerm(term) {
    var n = norm(term);
    try {
      store(load().filter(function (x) { return norm(x.term) !== n; }));
      return "Removed \u201c" + tidy(term) + "\u201d from your watchlist.";
    } catch (e) { return "Could not update the watchlist."; }
  }
  function clearAll() {
    try {
      window.localStorage.removeItem(KEY);
      return "Watchlist cleared. Saved recalls and searches were not changed.";
    } catch (e) { return "Could not clear the watchlist."; }
  }

  var indexPromise = null;
  function getIndex() {
    if (!indexPromise) {
      indexPromise = fetch(BASE + "data/watchlist-index.json").then(function (r) {
        if (!r.ok) throw new Error("index");
        return r.json();
      }).then(function (p) {
        return (p.recalls || []).map(function (it) {
          it._hay = " " + norm([it.title, it.company, it.watch_company].concat(it.brands || [], it.products || []).join(" ")) + " ";
          return it;
        });
      });
      indexPromise.catch(function () { indexPromise = null; });
    }
    return indexPromise;
  }
  function findMatches(index, list) {
    var terms = list.map(function (x) { return { term: x.term, key: " " + norm(x.term) }; });
    var out = [];
    index.forEach(function (it) {
      var hit = terms.filter(function (t) { return it._hay.indexOf(t.key) !== -1; }).map(function (t) { return t.term; });
      if (hit.length) out.push({ item: it, terms: hit });
    });
    out.sort(function (a, b) {
      return (b.item.date || "").localeCompare(a.item.date || "") || a.item.slug.localeCompare(b.item.slug);
    });
    return out;
  }
  function fmtDate(v) {
    var p = String(v || "").split("-");
    if (p.length !== 3) return v || "";
    var d = new Date(Date.UTC(Number(p[0]), Number(p[1]) - 1, Number(p[2])));
    return d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
  }

  var boxes = Array.prototype.slice.call(document.querySelectorAll("[data-watchlist-matches]"));
  var manager = document.querySelector("[data-watchlist-manager]");
  var watchBtn = document.querySelector("[data-watch-company]");

  function setStatus(container, msg) {
    var s = container && container.querySelector("[data-watch-status]");
    if (s) { s.textContent = msg; s.hidden = !msg; }
  }
  function renderBoxes() {
    var list = load();
    boxes.forEach(function (box) {
      var always = box.hasAttribute("data-watch-always");
      var ul = box.querySelector("[data-watch-list]");
      var summary = box.querySelector("[data-watch-summary]");
      var limit = Number(box.getAttribute("data-limit")) || 0;
      if (!list.length) {
        ul.textContent = "";
        if (summary) summary.textContent = always ? "Your watchlist is empty. Add a brand, product word, or company above." : "";
        box.hidden = !always;
        return;
      }
      box.hidden = false;
      if (summary) summary.textContent = "Checking recalls\u2026";
      getIndex().then(function (index) {
        var current = load();
        if (!current.length) return;
        var found = findMatches(index, current);
        var shown = limit ? found.slice(0, limit) : found;
        ul.textContent = "";
        shown.forEach(function (m) {
          var li = document.createElement("li");
          var a = document.createElement("a");
          a.href = BASE + "recalls/" + encodeURIComponent(m.item.slug) + "/";
          a.textContent = m.item.title;
          li.appendChild(a);
          var meta = document.createElement("span");
          meta.className = "recent-meta";
          meta.textContent = m.item.agency_short + " \u00b7 " + fmtDate(m.item.date) + " \u00b7 Matches: " + m.terms.join(", ");
          li.appendChild(meta);
          ul.appendChild(li);
        });
        if (summary) {
          var words = current.length + (current.length === 1 ? " watched word" : " watched words");
          summary.textContent = found.length
            ? found.length + (found.length === 1 ? " recall matches your " : " recalls match your ") + words +
              (shown.length < found.length ? ". Showing the newest " + shown.length + "." : ".")
            : "No recalls in this directory match your " + words + " yet.";
        }
      }, function () {
        if (summary) summary.textContent = "Watchlist matches could not load right now.";
      });
    });
  }
  function renderManager() {
    if (!manager) return;
    var ul = manager.querySelector("[data-watch-terms]");
    var clear = manager.querySelector("[data-watch-clear]");
    var list = load();
    ul.textContent = "";
    list.forEach(function (x) {
      var li = document.createElement("li");
      var span = document.createElement("span");
      span.textContent = x.term;
      li.appendChild(span);
      var b = document.createElement("button");
      b.type = "button";
      b.className = "secondary";
      b.setAttribute("data-watch-remove", x.term);
      b.setAttribute("aria-label", "Remove " + x.term + " from your watchlist");
      b.textContent = "Remove";
      li.appendChild(b);
      ul.appendChild(li);
    });
    ul.hidden = !list.length;
    if (clear) clear.hidden = !list.length;
  }
  function syncButton() {
    if (!watchBtn) return;
    var on = has(watchBtn.getAttribute("data-watch-company"));
    watchBtn.textContent = on ? "Stop watching this company" : "Watch this company";
  }
  function renderAll() { renderManager(); renderBoxes(); syncButton(); }

  if (manager) {
    var form = manager.querySelector("[data-watch-form]");
    var input = manager.querySelector("[data-watch-input]");
    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var msg = add(input.value);
      if (msg.indexOf("Added") === 0) input.value = "";
      setStatus(manager, msg);
      renderAll();
    });
    manager.addEventListener("click", function (ev) {
      var rm = ev.target.closest("[data-watch-remove]");
      if (!rm) return;
      setStatus(manager, removeTerm(rm.getAttribute("data-watch-remove")));
      renderAll();
      input.focus();
    });
  }
  document.addEventListener("click", function (ev) {
    var c = ev.target.closest("[data-watch-clear]");
    if (!c) return;
    var container = c.closest("[data-watchlist-manager]") || c.closest("[data-watchlist-matches]");
    var msg = clearAll();
    renderAll();
    if (container) { container.hidden = false; setStatus(container, msg); }
  });
  if (watchBtn) {
    watchBtn.hidden = false;
    watchBtn.addEventListener("click", function () {
      var term = watchBtn.getAttribute("data-watch-company");
      var msg = has(term) ? removeTerm(term) : add(term);
      var st = document.querySelector("[data-action-status]");
      if (st) st.textContent = msg + (has(term) ? " Matches appear on the Saved page and the home page." : "");
      syncButton();
    });
  }
  window.addEventListener("storage", function (e) { if (e.key === KEY || e.key === null) renderAll(); });
  window.addEventListener("pageshow", function (e) { if (e.persisted) renderAll(); });
  renderAll();
})();
