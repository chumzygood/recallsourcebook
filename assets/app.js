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
  var sortInput = form.querySelector("[name='sort']");
  var index = [];
  var page = 1;
  var pageSize = 25;

  if (params.get("q")) qInput.value = params.get("q");
  if (params.get("category")) categoryInput.value = params.get("category");
  if (classInput && params.get("classification")) classInput.value = params.get("classification");
  if (stateInput && params.get("state")) stateInput.value = params.get("state");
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
    return matchesQuery && matchesCategory && matchesClass && matchesState;
  }

  function card(item) {
    return (
      '<article class="recall-card">' +
      '<div class="meta"><span class="pill">' +
      escapeHtml(item.category_label) +
      "</span><span>" +
      escapeHtml(item.agency_short) +
      '</span><time datetime="' +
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
    var browsing = !query && !category && !classification && !state;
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
