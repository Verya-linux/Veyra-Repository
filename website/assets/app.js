// Veyra Repository website — client-side catalog browser.
// Loads catalog.json from the repository and renders a searchable list.

(function () {
  "use strict";

  const state = {
    catalog: null,
    query: "",
    category: null,
  };

  const els = {
    home: document.getElementById("view-home"),
    app: document.getElementById("view-app"),
    about: document.getElementById("view-about"),
    search: document.getElementById("search-input"),
    filters: document.getElementById("category-filters"),
    grid: document.getElementById("app-grid"),
    meta: document.getElementById("results-meta"),
    empty: document.getElementById("empty-state"),
  };

  // The catalog is served from the repository metadata directory.
  const CATALOG_URL = "veyra/metadata/catalog.json";

  async function loadCatalog() {
    try {
      const res = await fetch(CATALOG_URL, { cache: "no-store" });
      if (!res.ok) throw new Error("HTTP " + res.status);
      state.catalog = await res.json();
    } catch (err) {
      state.catalog = { applications: [] };
      console.error("failed to load catalog", err);
    }
  }

  function categories() {
    const set = new Set();
    for (const app of state.catalog.applications || []) {
      for (const c of app.categories || []) set.add(c);
    }
    return Array.from(set).sort();
  }

  function renderFilters() {
    els.filters.innerHTML = "";
    const all = document.createElement("button");
    all.className = "chip" + (state.category === null ? " active" : "");
    all.textContent = "All";
    all.onclick = () => { state.category = null; renderFilters(); renderGrid(); };
    els.filters.appendChild(all);

    for (const cat of categories()) {
      const btn = document.createElement("button");
      btn.className = "chip" + (state.category === cat ? " active" : "");
      btn.textContent = cat;
      btn.onclick = () => { state.category = cat; renderFilters(); renderGrid(); };
      els.filters.appendChild(btn);
    }
  }

  function matches(app) {
    const q = state.query.trim().toLowerCase();
    if (state.category && !(app.categories || []).includes(state.category)) return false;
    if (!q) return true;
    const haystack = [
      app.id,
      app.name,
      app.summary || "",
      app.description || "",
      (app.categories || []).join(" "),
    ].join(" ").toLowerCase();
    return haystack.includes(q);
  }

  function initials(name) {
    const parts = (name || "?").trim().split(/\s+/);
    if (parts.length === 1) return parts[0].slice(0, 1).toUpperCase();
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }

  function renderGrid() {
    const apps = (state.catalog.applications || []).filter(matches);
    els.grid.innerHTML = "";
    els.meta.textContent = apps.length === 1 ? "1 application" : apps.length + " applications";
    els.empty.classList.toggle("hidden", apps.length !== 0);

    for (const app of apps) {
      const card = document.createElement("a");
      card.className = "app-card";
      card.href = "#/app/" + encodeURIComponent(app.id);

      const head = document.createElement("div");
      head.className = "app-card-head";
      const icon = document.createElement("div");
      icon.className = "app-icon";
      icon.textContent = initials(app.name);
      const titles = document.createElement("div");
      const h3 = document.createElement("h3");
      h3.textContent = app.name;
      const id = document.createElement("div");
      id.className = "app-id";
      id.textContent = app.id;
      titles.appendChild(h3);
      titles.appendChild(id);
      head.appendChild(icon);
      head.appendChild(titles);

      const summary = document.createElement("p");
      summary.className = "app-summary";
      summary.textContent = app.summary || "No description provided.";

      const tags = document.createElement("div");
      tags.className = "app-tags";
      for (const cat of app.categories || []) {
        const t = document.createElement("span");
        t.className = "tag";
        t.textContent = cat;
        tags.appendChild(t);
      }
      const ver = document.createElement("span");
      ver.className = "tag";
      ver.textContent = "v" + (app.versions && app.versions.length ? app.versions[app.versions.length - 1] : "?");
      tags.appendChild(ver);

      card.appendChild(head);
      card.appendChild(summary);
      card.appendChild(tags);
      els.grid.appendChild(card);
    }
  }

  function stateClass(state) {
    switch ((state || "").toLowerCase()) {
      case "allow": return "state-allow";
      case "deny": return "state-deny";
      case "ask": return "state-ask";
      default: return "";
    }
  }

  function describePermission(id) {
    const map = {
      "network.internet": "Connect to the internet",
      "network.local_network": "Access devices on your local network",
      "display.wayland": "Show windows on your desktop (Wayland)",
      "display.x11": "Show windows on your desktop (X11)",
      "audio.playback": "Play audio",
      "audio.recording": "Use the microphone",
      "devices.camera": "Use the camera",
      "devices.usb": "Access USB devices",
      "devices.gpu": "Use the GPU",
      "process.limited_process": "Interact with other processes",
    };
    return map[id] || id;
  }

  function permissionLines(perms) {
    if (!perms) return [];
    const lines = [];
    const add = (id, state) => lines.push({ id, state: state || "deny" });
    if (perms.network) {
      add("network.internet", perms.network.internet);
      add("network.local_network", perms.network.local_network);
    }
    if (perms.display) {
      add("display.wayland", perms.display.wayland);
      add("display.x11", perms.display.x11);
    }
    if (perms.audio) {
      add("audio.playback", perms.audio.playback);
      add("audio.recording", perms.audio.recording);
    }
    if (perms.devices) {
      add("devices.camera", perms.devices.camera);
      add("devices.usb", perms.devices.usb);
      add("devices.gpu", perms.devices.gpu);
    }
    if (perms.process) add("process.limited_process", perms.process.limited_process);
    for (const grant of perms.filesystem || []) {
      lines.push({
        id: "filesystem:" + grant.path,
        state: grant.state || "deny",
        description: (grant.access || []).join(", ") + " " + grant.path,
      });
    }
    return lines;
  }

  function renderApp(id) {
    const app = (state.catalog.applications || []).find((a) => a.id === id);
    if (!app) {
      els.app.innerHTML = '<p class="empty-state">Application not found.</p>';
      return;
    }
    const latest = app.versions && app.versions.length ? app.versions[app.versions.length - 1] : "?";

    const parts = [];
    parts.push('<a class="back-link" href="#/">← Back to applications</a>');
    parts.push('<div class="detail">');
    parts.push('<div class="detail-head">');
    parts.push('<div class="detail-icon">' + initials(app.name) + "</div>");
    parts.push("<div><h1>" + escapeHtml(app.name) + '</h1><div class="app-id">' + escapeHtml(app.id) + "</div></div>");
    parts.push("</div>");

    if (app.summary) {
      parts.push('<div class="detail-section"><p>' + escapeHtml(app.summary) + "</p></div>");
    }
    if (app.description && app.description !== app.summary) {
      parts.push('<div class="detail-section"><p>' + escapeHtml(app.description) + "</p></div>");
    }

    parts.push('<div class="detail-section"><h2>Install</h2>');
    parts.push('<pre class="code-block"><code>veyr install ' + escapeHtml(app.id) + "</code></pre></div>");

    parts.push('<div class="detail-section"><h2>Details</h2><table class="meta-table">');
    parts.push("<tr><td>Version</td><td>" + escapeHtml(latest) + "</td></tr>");
    parts.push("<tr><td>Versions</td><td>" + escapeHtml((app.versions || []).join(", ")) + "</td></tr>");
    parts.push("<tr><td>Architectures</td><td>" + escapeHtml((app.architectures || []).join(", ")) + "</td></tr>");
    if (app.license) parts.push("<tr><td>License</td><td>" + escapeHtml(app.license) + "</td></tr>");
    if (app.homepage) parts.push('<tr><td>Homepage</td><td><a href="' + escapeAttr(app.homepage) + '" target="_blank" rel="noopener">' + escapeHtml(app.homepage) + "</a></td></tr>");
    if (app.size) parts.push("<tr><td>Size</td><td>" + formatBytes(app.size) + "</td></tr>");
    if (app.runtime) {
      const r = app.runtime;
      parts.push("<tr><td>Runtime</td><td>" + escapeHtml((r.id || "") + " " + (r.version || "") + " (" + (r.mode || "") + ")") + "</td></tr>");
    }
    if (app.execution) {
      const e = app.execution;
      parts.push("<tr><td>Execution</td><td>default: " + escapeHtml(e.default || "?") + "; supported: " + escapeHtml((e.supported || []).join(", ")) + "</td></tr>");
    }
    if (app.categories && app.categories.length) {
      parts.push("<tr><td>Categories</td><td>" + escapeHtml(app.categories.join(", ")) + "</td></tr>");
    }
    parts.push("</table></div>");

    const perms = permissionLines(app.permissions);
    if (perms.length) {
      parts.push('<div class="detail-section"><h2>Permissions</h2><ul class="perm-list">');
      for (const p of perms) {
        const label = p.description || describePermission(p.id);
        parts.push('<li><span>' + escapeHtml(label) + ' <span class="app-id">' + escapeHtml(p.id) + '</span></span><span class="state ' + stateClass(p.state) + '">' + escapeHtml(p.state) + "</span></li>");
      }
      parts.push("</ul></div>");
    }

    parts.push("</div>");
    els.app.innerHTML = parts.join("");
  }

  function escapeHtml(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }
  function escapeAttr(s) { return escapeHtml(s).replace(/'/g, "&#39;"); }

  function formatBytes(n) {
    if (n < 1024) return n + " B";
    if (n < 1024 * 1024) return (n / 1024).toFixed(1) + " KiB";
    return (n / (1024 * 1024)).toFixed(1) + " MiB";
  }

  function route() {
    const hash = location.hash || "#/";
    els.home.classList.add("hidden");
    els.app.classList.add("hidden");
    els.about.classList.add("hidden");

    if (hash.startsWith("#/app/")) {
      const id = decodeURIComponent(hash.slice("#/app/".length));
      els.app.classList.remove("hidden");
      renderApp(id);
    } else if (hash === "#/about") {
      els.about.classList.remove("hidden");
    } else {
      els.home.classList.remove("hidden");
      renderGrid();
    }
    window.scrollTo(0, 0);
  }

  async function init() {
    await loadCatalog();
    renderFilters();
    els.search.addEventListener("input", () => {
      state.query = els.search.value;
      renderGrid();
    });
    window.addEventListener("hashchange", route);
    route();
  }

  init();
})();
