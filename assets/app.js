(function () {
  var today = new Date().toISOString().slice(0, 10);
  try {
    if (!sessionStorage.getItem("recallsourcebook.visitStarted")) {
      sessionStorage.setItem("recallsourcebook.visitStarted", "1");
      sessionStorage.setItem(
        "recallsourcebook.previousVisit",
        localStorage.getItem("recallsourcebook.lastVisit") || ""
      );
      localStorage.setItem("recallsourcebook.lastVisit", today);
    }
  } catch (err) {
    /* Browser storage can be unavailable. Saved searches then stay unused. */
  }
})();

(function () {
  var form = document.querySelector("[data-search-app]");
  if (!form) return;

  var results = document.querySelector("[data-search-results]");
  var count = document.querySelector("[data-result-count]");
  var empty = document.querySelector("[data-empty-state]");
  var status = document.querySelector("[data-search-status]");
  var pager = document.querySelector("[data-search-pagination]");
  var saveButton = document.querySelector("[data-save-search]");
  var params = new URLSearchParams(window.location.search);
  var qInput = form.querySelector("[name='q']");
  var categoryInput = form.querySelector("[name='category']");
  var classInput = form.querySelector("[name='classification']");
  var stateInput = form.querySelector("[name='state']");
  var remedyInput = form.querySelector("[name='remedy']"); /* rsb-jan01-remedy */
  var sortInput = form.querySelector("[name='sort']");
  var index = [];
  var page = 1;
  var pageSize = 25;

  if (params.get("q")) qInput.value = params.get("q");
  if (params.get("category")) categoryInput.value = params.get("category");
  if (classInput && params.get("classification")) classInput.value = params.get("classification");
  if (stateInput && params.get("state")) stateInput.value = params.get("state");
  if (remedyInput && params.get("remedy")) remedyInput.value = params.get("remedy"); /* rsb-jan01-remedy */
  if (params.get("sort")) sortInput.value = params.get("sort");

  function normalize(value) {
    return (value || "").toLowerCase().replace(/\s+/g, " ").trim();
  }

  function escapeHtml(value) {
    return String(value || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatDate(value) {
    if (!value) return "Date not listed";
    var parts = value.split("-");
    if (parts.length !== 3) return value;
    var date = new Date(Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2])));
    return date.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
  }

  function matches(item) {
    var query = normalize(qInput.value);
    var terms = query ? query.split(" ") : [];
    var category = categoryInput.value;
    var classification = classInput ? classInput.value : "";
    var state = stateInput ? stateInput.value : "";
    var haystack = item.search || "";
    var matchesQuery = terms.every(function (term) {
      return haystack.indexOf(term) !== -1;
    });
    var matchesCategory = !category || item.category === category;
    var matchesClass = !classification || item.classification === classification;
    var matchesState = !state || item.state === state;
    var remedy = remedyInput ? remedyInput.value : ""; /* rsb-jan01-remedy */
    var matchesRemedy = !remedy || (Array.isArray(item.remedy) && item.remedy.indexOf(remedy) !== -1); /* rsb-jan01-remedy */
    return matchesQuery && matchesCategory && matchesClass && matchesState && matchesRemedy;
  }

  function card(item) {
    return (
      '<article class="recall-card">' +
      '<div class="meta"><span class="pill">' +
      escapeHtml(item.category_label) +
      "</span><span>" +
      escapeHtml(item.agency_short) +
      "</span>" + (Array.isArray(item.remedy) && item.remedy.length ? '<span class="remedy-badge">Remedy: ' + escapeHtml(item.remedy.join(" / ")) + "</span>" : "") + /* rsb-jan01-remedy */
      '<time datetime="' +
      escapeHtml(item.recall_date) +
      '">' +
      escapeHtml(formatDate(item.recall_date)) +
      "</time></div>" +
      '<h2><a href="/recallsourcebook/recalls/' +
      escapeHtml(item.slug) +
      '/">' +
      escapeHtml(item.title) +
      "</a></h2>" +
      '<p class="meta"><span>' +
      escapeHtml(item.company || "Company not listed") +
      "</span><span>First added " +
      escapeHtml(formatDate(item.first_seen)) +
      "</span></p></article>"
    );
  }

  function renderPager(totalPages) {
    if (!pager) return;
    if (totalPages <= 1) {
      pager.hidden = true;
      pager.innerHTML = "";
      return;
    }
    pager.hidden = false;
    var bits = [];
    if (page > 1) bits.push('<button type="button" class="secondary" data-search-page="' + (page - 1) + '">Previous</button>');
    bits.push("<span>Page " + page + " of " + totalPages + "</span>");
    if (page < totalPages) bits.push('<button type="button" class="secondary" data-search-page="' + (page + 1) + '">Next</button>');
    pager.innerHTML = bits.join("");
  }

  function render() {
    var sort = sortInput.value || "newest";
    var query = normalize(qInput.value);
    var category = categoryInput.value;
    var classification = classInput ? classInput.value : "";
    var state = stateInput ? stateInput.value : "";
    var browsing = !query && !category && !classification && !state && !(remedyInput && remedyInput.value); /* rsb-jan01-remedy */
    var visible = index.filter(matches);
    visible.sort(function (a, b) {
      if (a.recall_date === b.recall_date) return (a.id || "").localeCompare(b.id || "");
      return sort === "oldest" ? a.recall_date.localeCompare(b.recall_date) : b.recall_date.localeCompare(a.recall_date);
    });

    var totalPages = Math.max(1, Math.ceil(visible.length / pageSize));
    if (page > totalPages) page = totalPages;
    var start = (page - 1) * pageSize;
    var pageItems = visible.slice(start, start + pageSize);
    results.innerHTML = pageItems.map(card).join("");

    if (count) {
      if (browsing) {
        count.textContent =
          "Showing " +
          pageItems.length +
          " of the " +
          visible.length +
          " newest recalls. Enter a product, brand, keyword, category, FDA class, or state to search the full directory.";
      } else {
        count.textContent = visible.length + (visible.length === 1 ? " recall" : " recalls");
      }
    }
    if (empty) empty.classList.toggle("hidden", visible.length !== 0);
    renderPager(totalPages);

    var next = new URLSearchParams();
    if (qInput.value.trim()) next.set("q", qInput.value.trim());
    if (categoryInput.value) next.set("category", categoryInput.value);
    if (classInput && classInput.value) next.set("classification", classInput.value);
    if (stateInput && stateInput.value) next.set("state", stateInput.value);
    if (remedyInput && remedyInput.value) next.set("remedy", remedyInput.value); /* rsb-jan01-remedy */
    if (sort && sort !== "newest") next.set("sort", sort);
    var queryString = next.toString();
    window.history.replaceState({}, "", window.location.pathname + (queryString ? "?" + queryString : ""));
  }

  function savedSearches() {
    try {
      return JSON.parse(localStorage.getItem("recallsourcebook.savedSearches") || "[]");
    } catch (err) {
      return [];
    }
  }

  if (saveButton) {
    saveButton.addEventListener("click", function () {
      var entry = {
        q: qInput.value.trim(),
        category: categoryInput.value,
        classification: classInput ? classInput.value : "",
        state: stateInput ? stateInput.value : "",
        savedAt: new Date().toISOString(),
      };
      if (!entry.q && !entry.category && !entry.classification && !entry.state) {
        if (status) status.textContent = "Enter a product, brand, keyword, category, FDA class, or state before saving.";
        return;
      }
      var items = savedSearches().filter(function (item) {
        return !(
          item.q === entry.q &&
          item.category === entry.category &&
          (item.classification || "") === entry.classification &&
          (item.state || "") === entry.state
        );
      });
      items.unshift(entry);
      try {
        localStorage.setItem("recallsourcebook.savedSearches", JSON.stringify(items.slice(0, 20)));
        if (status) status.textContent = "Search saved in this browser only.";
      } catch (err) {
        if (status) status.textContent = "This browser did not allow the search to be saved.";
      }
    });
  }

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    page = 1;
    render();
  });
  form.addEventListener("input", function () {
    page = 1;
    render();
  });
  form.addEventListener("change", function () {
    page = 1;
    render();
  });
  if (pager) {
    pager.addEventListener("click", function (event) {
      var button = event.target.closest("[data-search-page]");
      if (!button) return;
      page = Number(button.getAttribute("data-search-page")) || 1;
      render();
      results.scrollIntoView({ block: "start" });
    });
  }

  fetch("/recallsourcebook/data/search-index.json")
    .then(function (response) {
      if (!response.ok) throw new Error("Search index unavailable");
      return response.json();
    })
    .then(function (payload) {
      index = payload.recalls || [];
      render();
    })
    .catch(function () {
      if (status) status.textContent = "Search could not load. Browse the recall directory instead.";
    });
})();

(function () {
  var root = document.querySelector("[data-saved-searches]");
  if (!root) return;
  var status = document.querySelector("[data-saved-status]");

  function escapeHtml(value) {
    return String(value || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatDate(value) {
    if (!value) return "Date not listed";
    var parts = value.split("-");
    if (parts.length !== 3) return value;
    var date = new Date(Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2])));
    return date.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
  }

  function readSaved() {
    try {
      return JSON.parse(localStorage.getItem("recallsourcebook.savedSearches") || "[]");
    } catch (err) {
      return [];
    }
  }

  function matches(item, saved) {
    var query = (saved.q || "").toLowerCase().replace(/\s+/g, " ").trim();
    var terms = query ? query.split(" ") : [];
    var haystack = item.search || "";
    var matchesQuery = terms.every(function (term) {
      return haystack.indexOf(term) !== -1;
    });
    var matchesCategory = !saved.category || item.category === saved.category;
    var matchesClass = !saved.classification || item.classification === saved.classification;
    var matchesState = !saved.state || item.state === saved.state;
    return matchesQuery && matchesCategory && matchesClass && matchesState;
  }

  var previousVisit = "";
  try {
    previousVisit = sessionStorage.getItem("recallsourcebook.previousVisit") || "";
  } catch (err) {
    previousVisit = "";
  }

  fetch("/recallsourcebook/data/search-index.json")
    .then(function (response) {
      if (!response.ok) throw new Error("Search index unavailable");
      return response.json();
    })
    .then(function (payload) {
      var index = payload.recalls || [];
      var saved = readSaved();
      if (!saved.length) {
        root.innerHTML = "<p>No searches are saved in this browser yet. Save a search from the search page.</p>";
      } else {
        root.innerHTML = saved
          .map(function (entry, indexNumber) {
            var found = index.filter(function (item) {
              return matches(item, entry);
            });
            var newCount = previousVisit
              ? found.filter(function (item) {
                  return (item.first_seen || "") > previousVisit;
                }).length
              : 0;
            var label = [
              entry.q || "Any keyword",
              entry.category || "All categories",
              entry.classification || "All FDA classes",
              entry.state || "All states",
            ].join(" · ");
            var visitNote = previousVisit
              ? newCount +
                (newCount === 1 ? " match was" : " matches were") +
                " first added after your last visit on " +
                formatDate(previousVisit) +
                "."
              : "This browser has no earlier visit stored, so no matches are marked as new since a last visit.";
            var shown = found.slice(0, 8);
            var shownNote =
              found.length > shown.length
                ? " Showing " + shown.length + " of " + found.length + ". "
                : "";
            var cards = shown
              .map(function (item) {
                var isNew = previousVisit && (item.first_seen || "") > previousVisit;
                return (
                  '<article class="recall-card"><div class="meta"><span class="pill">' +
                  escapeHtml(item.category_label) +
                  "</span>" +
                  (isNew ? '<span class="badge-new">New since last visit</span>' : "") +
                  '</div><h3><a href="/recallsourcebook/recalls/' +
                  escapeHtml(item.slug) +
                  '/">' +
                  escapeHtml(item.title) +
                  "</a></h3><p class=\"meta\"><span>First added " +
                  escapeHtml(formatDate(item.first_seen)) +
                  "</span><span>Agency date " +
                  escapeHtml(formatDate(item.recall_date)) +
                  "</span></p></article>"
                );
              })
              .join("");
            return (
              '<section class="saved-item"><h2>' +
              escapeHtml(label) +
              "</h2><p>" +
              found.length +
              (found.length === 1 ? " matching recall. " : " matching recalls. ") +
              escapeHtml(shownNote + visitNote) +
              '</p><p><a href="/recallsourcebook/search/?q=' +
              encodeURIComponent(entry.q || "") +
              (entry.category ? "&category=" + encodeURIComponent(entry.category) : "") +
              (entry.classification ? "&classification=" + encodeURIComponent(entry.classification) : "") +
              (entry.state ? "&state=" + encodeURIComponent(entry.state) : "") +
              '">Open this search</a> · <button type="button" class="secondary" data-remove-search="' +
              indexNumber +
              '">Remove</button></p><div class="recall-list">' +
              cards +
              "</div></section>"
            );
          })
          .join("");
      }
      if (status) status.textContent = "";
    })
    .catch(function () {
      if (status) status.textContent = "Saved searches could not load the recall index.";
    });

  root.addEventListener("click", function (event) {
    var button = event.target.closest("[data-remove-search]");
    if (!button) return;
    var items = readSaved();
    items.splice(Number(button.getAttribute("data-remove-search")), 1);
    localStorage.setItem("recallsourcebook.savedSearches", JSON.stringify(items));
    window.location.reload();
  });
})();

(function () {
  var form = document.querySelector("[data-signup-form]");
  if (!form) return;
  var note = document.querySelector("[data-signup-note]");
  var button = form.querySelector("button[type='submit']");

  function show(message) {
    if (!note) return;
    note.hidden = false;
    note.textContent = message;
  }

  function kitCheckUrl(value) {
    try {
      var url = new URL(value);
      if (url.protocol === "https:" && (url.hostname === "app.kit.com" || url.hostname === "app.convertkit.com")) {
        return url.href;
      }
    } catch (err) {
      return "";
    }
    return "";
  }

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    var emailInput = form.querySelector("[name='email_address']");
    var optIn = form.querySelector("[name='recall_updates_opt_in']");
    var email = emailInput ? emailInput.value.trim() : "";
    if (!email || (optIn && !optIn.checked)) {
      show("Enter an email address and confirm that you want RecallSourcebook recall updates.");
      return;
    }
    if (button) button.disabled = true;
    show("Sending your signup to Kit…");
    var body = new URLSearchParams();
    body.set("email_address", email);
    fetch(form.action, {
      method: "POST",
      headers: { Accept: "application/json" },
      body: body,
    })
      .then(function (response) {
        return response.json().then(function (payload) {
          return { ok: response.ok, payload: payload || {} };
        });
      })
      .then(function (result) {
        var payload = result.payload;
        if (payload.status === "success") {
          show("Signup sent to Kit for RecallSourcebook recall updates. Check your email if Kit asks you to confirm. You can unsubscribe from any update email.");
          form.reset();
          return;
        }
        if (payload.status === "quarantined") {
          var checkUrl = kitCheckUrl(payload.url);
          if (note) {
            note.hidden = false;
            note.textContent = "Kit needs one more check before this signup can finish. ";
            if (checkUrl) {
              var link = document.createElement("a");
              link.href = checkUrl;
              link.target = "_blank";
              link.rel = "noopener noreferrer";
              link.textContent = "Continue on Kit";
              note.appendChild(link);
            }
          }
          return;
        }
        show("Kit did not accept that signup. Check the email address and try again.");
      })
      .catch(function () {
        show("The signup could not reach Kit. Try again in a moment.");
      })
      .then(function () {
        if (button) button.disabled = false;
      });
  });
})();

/* dec25-noon-enhancements */
(function () {
  var STORAGE_KEY = "recallsourcebook.savedRecalls";
  function readSavedRecalls() {
    try { var p = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]"); return Array.isArray(p) ? p : []; } catch (e) { return []; }
  }
  function writeSavedRecalls(list) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(list)); return true; } catch (e) { return false; }
  }
  function fallbackCopy(text, onDone) {
    try {
      var area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "");
      area.style.position = "fixed"; area.style.opacity = "0";
      document.body.appendChild(area); area.select();
      var ok = document.execCommand("copy");
      document.body.removeChild(area); onDone(Boolean(ok));
    } catch (e) { onDone(false); }
  }
  function copyText(text, onDone) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { onDone(true); }, function () { fallbackCopy(text, onDone); });
    } else { fallbackCopy(text, onDone); }
  }
  var saveBtn = document.querySelector("[data-save-recall]");
  var copyLinkBtn = document.querySelector("[data-copy-link]");
  var copyCiteBtn = document.querySelector("[data-copy-citation]");
  var actionStatus = document.querySelector("[data-action-status]");
  function setStatus(msg) { if (actionStatus) actionStatus.textContent = msg; }
  if (saveBtn) {
    var slug = saveBtn.getAttribute("data-save-recall");
    function syncSaveBtn() {
      var isSaved = readSavedRecalls().indexOf(slug) !== -1;
      saveBtn.setAttribute("aria-pressed", isSaved ? "true" : "false");
      saveBtn.textContent = isSaved ? "Saved recall (remove)" : "Save this recall";
    }
    syncSaveBtn();
    saveBtn.addEventListener("click", function () {
      var saved = readSavedRecalls(); var idx = saved.indexOf(slug);
      if (idx === -1) {
        saved.unshift(slug);
        setStatus(writeSavedRecalls(saved) ? "Saved in this browser. View it on the Saved page." : "Browser storage is unavailable.");
      } else {
        saved.splice(idx, 1); writeSavedRecalls(saved);
        setStatus("Removed from saved recalls.");
      }
      syncSaveBtn();
    });
  }
  if (copyLinkBtn) {
    copyLinkBtn.addEventListener("click", function () {
      var canonical = document.querySelector('link[rel="canonical"]');
      var url = (canonical && canonical.getAttribute("href")) || window.location.href;
      copyText(url, function (ok) { setStatus(ok ? "Recall link copied." : "Could not copy link."); });
    });
  }
  if (copyCiteBtn) {
    copyCiteBtn.addEventListener("click", function () {
      var citeP = document.querySelector(".citation p");
      var text = citeP ? citeP.textContent.replace(/\s+/g, " ").trim() : "";
      if (!text) return;
      copyText(text, function (ok) { setStatus(ok ? "Source citation copied." : "Could not copy citation."); });
    });
  }
  var savedRecallsRoot = document.querySelector("[data-saved-recalls]");
  if (savedRecallsRoot) {
    function esc(v) { return String(v || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
    function fmtDate(v) {
      if (!v) return "Date not listed";
      var p = v.split("-"); if (p.length !== 3) return v;
      return new Date(Date.UTC(Number(p[0]), Number(p[1]) - 1, Number(p[2]))).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
    }
    fetch("/recallsourcebook/data/search-index.json")
      .then(function (r) { if (!r.ok) throw new Error("index"); return r.json(); })
      .then(function (payload) {
        var bySlug = {};
        (payload.recalls || []).forEach(function (item) { bySlug[item.slug] = item; });
        function renderSavedRecalls() {
          var slugs = readSavedRecalls();
          if (!slugs.length) {
            savedRecallsRoot.innerHTML = "<p>No recalls are saved in this browser yet. Open any recall page and select <strong>Save this recall</strong>.</p>";
            return;
          }
          savedRecallsRoot.innerHTML = slugs.map(function (s) {
            var item = bySlug[s];
            if (!item) {
              return '<article class="recall-card"><p>Saved recall <code>' + esc(s) + '</code> is no longer in the current 90-day window.</p><button type="button" class="secondary" data-remove-saved-recall="' + esc(s) + '">Remove</button></article>';
            }
            return (
              '<article class="recall-card"><div class="meta"><span class="pill">' + esc(item.category_label) + '</span><span>' + esc(item.agency_short) + (item.classification ? " · " + esc(item.classification) : "") + '</span><time datetime="' + esc(item.recall_date) + '">' + esc(fmtDate(item.recall_date)) + '</time></div><h3><a href="/recallsourcebook/recalls/' + esc(item.slug) + '/">' + esc(item.title) + '</a></h3><p class="meta"><span>' + esc(item.company || "") + '</span></p><p><button type="button" class="secondary" data-remove-saved-recall="' + esc(item.slug) + '">Remove</button></p></article>'
            );
          }).join("");
        }
        renderSavedRecalls();
        savedRecallsRoot.addEventListener("click", function (ev) {
          var btn = ev.target.closest("[data-remove-saved-recall]");
          if (!btn) return;
          var target = btn.getAttribute("data-remove-saved-recall");
          writeSavedRecalls(readSavedRecalls().filter(function (s) { return s !== target; }));
          renderSavedRecalls();
        });
      })
      .catch(function () { savedRecallsRoot.innerHTML = "<p>Could not load saved recalls right now.</p>"; });
  }
})();

/* rsb-since-visit:start */
(function () {
  // Marks recall list items whose recall/report date is newer than the visitor's previous visit.
  // Uses localStorage/sessionStorage only; no cookies, no external calls. Does nothing if storage is unavailable.
  var path = window.location.pathname.replace(/index\.html$/, "");
  var isHome = path === "/recallsourcebook/";
  var isList = isHome || /^\/recallsourcebook\/(new|class-i)\/?$/.test(path) || /^\/recallsourcebook\/category\//.test(path);
  if (!isList) return;
  var prev = "";
  try {
    var KEY = "recallsourcebook.sinceVisitAt";
    var SKEY = "recallsourcebook.sinceVisitPrev";
    var stored = sessionStorage.getItem(SKEY);
    if (stored === null) {
      prev = localStorage.getItem(KEY) || "";
      if (!prev) {
        // Fall back to the date stored by the existing visit tracker, before this session updated it.
        var legacy = sessionStorage.getItem("recallsourcebook.previousVisit") || "";
        if (/^\d{4}-\d{2}-\d{2}$/.test(legacy)) prev = legacy;
      }
      sessionStorage.setItem(SKEY, prev);
      localStorage.setItem(KEY, new Date().toISOString());
    } else {
      prev = stored;
    }
  } catch (e) { return; }
  var prevDay = prev ? String(prev).slice(0, 10) : "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(prevDay)) return;
  function fmt(v) {
    var p = v.split("-");
    var d = new Date(Date.UTC(Number(p[0]), Number(p[1]) - 1, Number(p[2])));
    return d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
  }
  var cards = document.querySelectorAll("article.recall-card");
  for (var i = 0; i < cards.length; i++) {
    var t = cards[i].querySelector("time[datetime]");
    if (!t) continue;
    var day = (t.getAttribute("datetime") || "").slice(0, 10);
    if (day && day > prevDay && !cards[i].querySelector(".badge-since-visit")) {
      var b = document.createElement("span");
      b.className = "badge-new badge-since-visit";
      b.textContent = "New";
      b.title = "Recall date is after your last visit on " + fmt(prevDay);
      (t.parentNode || cards[i]).appendChild(b);
    }
  }
  if (!isHome) return;
  var anchor = document.querySelector(".home-grid") || document.querySelector(".recall-list");
  if (!anchor || document.querySelector("[data-since-visit-note]")) return;
  fetch("/recallsourcebook/data/search-index.json")
    .then(function (r) { if (!r.ok) throw new Error("index"); return r.json(); })
    .then(function (payload) {
      var list = payload.recalls || [];
      var n = list.filter(function (item) { return String(item.recall_date || "").slice(0, 10) > prevDay; }).length;
      var p = document.createElement("p");
      p.className = "since-visit-note";
      p.setAttribute("data-since-visit-note", "");
      p.textContent = n + (n === 1 ? " recall" : " recalls") + " new since your last visit on " + fmt(prevDay) + " (by agency recall or report date).";
      anchor.parentNode.insertBefore(p, anchor);
    })
    .catch(function () { /* leave the page unchanged */ });
})();
/* rsb-since-visit:end */

/* rsb-dec29-noon:start */
(function () {
  document.addEventListener("click", function (event) {
    var button = event.target && event.target.closest ? event.target.closest("[data-print-recall]") : null;
    if (button) window.print();
  });
})();
/* rsb-dec29-noon:end */
