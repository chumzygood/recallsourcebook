(function () {
  "use strict";
  var BASE = "/recallsourcebook/";
  var KEY = "recallsourcebook.recentlyViewed";
  var MAX = 8;
  var section = document.querySelector("[data-recently-viewed]");

  function load() {
    try {
      var value = JSON.parse(window.localStorage.getItem(KEY) || "[]");
      if (!Array.isArray(value)) return [];
      var seen = Object.create(null);
      return value.filter(function (item) {
        if (!item || typeof item.slug !== "string" || !/^[a-z0-9][a-z0-9-]*$/.test(item.slug) ||
            typeof item.title !== "string" || seen[item.slug]) return false;
        seen[item.slug] = true;
        return true;
      }).slice(0, MAX);
    } catch (e) { return []; }
  }

  if (section) {
    var current = section.getAttribute("data-current-slug");
    var list = section.querySelector("[data-recent-list]");
    var clear = section.querySelector("[data-clear-recent]");
    var status = section.querySelector("[data-recent-status]");

    var render = function () {
      var items = load().filter(function (item) { return item.slug !== current; });
      list.textContent = "";
      items.forEach(function (item) {
        var li = document.createElement("li");
        var a = document.createElement("a");
        a.href = BASE + "recalls/" + encodeURIComponent(item.slug) + "/";
        a.textContent = item.title;
        li.appendChild(a);
        if (typeof item.meta === "string" && item.meta) {
          var meta = document.createElement("span");
          meta.className = "recent-meta";
          meta.textContent = item.meta;
          li.appendChild(meta);
        }
        list.appendChild(li);
      });
      section.hidden = items.length === 0;
      clear.hidden = items.length === 0;
    };

    if (current && /^[a-z0-9][a-z0-9-]*$/.test(current)) {
      try {
        var entry = {
          slug: current,
          title: section.getAttribute("data-current-title") || current,
          meta: section.getAttribute("data-current-meta") || ""
        };
        var next = [entry].concat(load().filter(function (item) { return item.slug !== current; }));
        window.localStorage.setItem(KEY, JSON.stringify(next.slice(0, MAX)));
      } catch (e) { /* Storage may be unavailable; leave the page usable. */ }
    }
    render();

    clear.addEventListener("click", function () {
      try {
        window.localStorage.removeItem(KEY);
        render();
        status.textContent = "Recently viewed recalls cleared. Your saved recalls were not changed.";
      } catch (e) {
        status.textContent = "Could not clear recently viewed recalls.";
      }
      status.hidden = false;
      section.hidden = false;
      status.setAttribute("tabindex", "-1");
      status.focus();
    });
    window.addEventListener("storage", function (event) {
      if (event.key === KEY || event.key === null) {
        status.hidden = true;
        status.textContent = "";
        render();
      }
    });
    window.addEventListener("pageshow", function (event) {
      if (event.persisted) render();
    });
  }

  var share = document.querySelector("[data-share-recall]");
  if (share) {
    var actionStatus = document.querySelector("[data-action-status]");
    var fallback = document.querySelector("[data-share-fallback]");
    var input = document.querySelector("[data-share-input]");
    var url = share.getAttribute("data-share-url");

    var setStatus = function (message) {
      if (actionStatus) actionStatus.textContent = message;
    };
    var manual = function () {
      if (fallback && input) {
        fallback.hidden = false;
        input.value = url;
        input.focus();
        input.select();
      }
      setStatus("Select and copy the recall link.");
    };
    var legacyCopy = function () {
      var area = document.createElement("textarea");
      area.value = url;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      var ok = false;
      try {
        area.select();
        ok = document.execCommand("copy");
      } catch (e) { ok = false; }
      document.body.removeChild(area);
      share.focus();
      if (ok) setStatus("Recall link copied.");
      else manual();
    };
    var copy = function () {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        try {
          navigator.clipboard.writeText(url).then(function () {
            setStatus("Recall link copied.");
          }, legacyCopy);
        } catch (e) { legacyCopy(); }
      } else {
        legacyCopy();
      }
    };

    share.hidden = false;
    share.addEventListener("click", function () {
      if (fallback) fallback.hidden = true;
      setStatus("");
      var payload = { title: share.getAttribute("data-share-title") || document.title, url: url };
      if (typeof navigator.share === "function") {
        try {
          if (typeof navigator.canShare === "function" && !navigator.canShare(payload)) {
            copy();
            return;
          }
          Promise.resolve(navigator.share(payload)).then(function () {
            setStatus("Recall shared.");
          }, function (error) {
            if (error && error.name === "AbortError") return;
            copy();
          });
        } catch (e) {
          if (!e || e.name !== "AbortError") copy();
        }
      } else {
        copy();
      }
    });
  }
})();
