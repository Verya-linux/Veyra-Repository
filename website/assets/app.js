// Veyra Repository website — catalog browser, accounts, and submissions.
//
// The catalog is served from the repository metadata directory. Account and
// submission operations talk to the same-origin /api endpoint (proxied to the
// submission server). Override with window.VEYRA_API_BASE if needed.

(function () {
  "use strict";

  const API_BASE = window.VEYRA_API_BASE || "";

  const state = {
    catalog: null,
    query: "",
    category: null,
    token: localStorage.getItem("veyra_token") || null,
    user: null,
    lang: localStorage.getItem("veyra_lang") || "en",
  };

  const els = {
    home: document.getElementById("view-home"),
    app: document.getElementById("view-app"),
    about: document.getElementById("view-about"),
    login: document.getElementById("view-login"),
    register: document.getElementById("view-register"),
    submit: document.getElementById("view-submit"),
    admin: document.getElementById("view-admin"),
    search: document.getElementById("search-input"),
    filters: document.getElementById("category-filters"),
    grid: document.getElementById("app-grid"),
    meta: document.getElementById("results-meta"),
    empty: document.getElementById("empty-state"),
    authNav: document.getElementById("auth-nav"),
    langSwitch: document.getElementById("lang-switch"),
  };

  const CATALOG_URL = "veyra/metadata/catalog.json";

  // ---------------------------------------------------------------------
  // i18n
  // ---------------------------------------------------------------------

  const I18N = {
    en: {
      "nav.applications": "Applications",
      "nav.submit": "Submit",
      "nav.about": "About",
      "home.title": "Applications for Veyra",
      "home.subtitle": "Universal Linux applications. Build once, run anywhere.",
      "home.search_placeholder": "Search applications by name, ID, or category…",
      "home.empty_title": "No applications found",
      "home.empty_text": "Try a different search term or clear the category filter.",
      "home.all": "All",
      "home.count_one": "1 application",
      "home.count_many": "{n} applications",
      "home.no_description": "No description provided.",
      "auth.sign_in": "Sign in",
      "auth.sign_in_btn": "Sign in",
      "auth.sign_out": "Sign out",
      "auth.register": "Register",
      "auth.username": "Username",
      "auth.password": "Password",
      "auth.password_hint": "Password (min 8 characters)",
      "auth.no_account": "No account?",
      "auth.create_one": "Create one",
      "auth.create_account": "Create an account",
      "auth.create_btn": "Create account",
      "auth.have_account": "Already have an account?",
      "auth.admin": "Admin",
      "auth.admin_tag": " (admin)",
      "submit.title": "Submit an application",
      "submit.desc": "Upload a signed .vapply package. Submissions go through three stages: Pending → Auto-approved (awaiting repository administrator) → Confirmed (repository administrator verified).",
      "submit.need_login": "You need an account to submit an application.",
      "submit.or": "or",
      "submit.file_label": "Package file (.vapply)",
      "submit.submit_btn": "Submit",
      "submit.my_submissions": "My submissions",
      "submit.no_submissions": "No submissions yet.",
      "submit.choose_file": "Choose a package file first.",
      "submit.submitted": "Submitted",
      "submit.by": "by",
      "submit.rejected": "Rejected:",
      "submit.confirm_publish": "Confirm & publish",
      "submit.reject": "Reject",
      "submit.reject_prompt": "Rejection reason:",
      "admin.title": "Administration",
      "admin.submissions": "Submissions",
      "admin.accounts": "Accounts",
      "admin.no_submissions": "No submissions.",
      "admin.required": "Administrator account required.",
      "admin.username": "Username",
      "admin.role": "Role",
      "admin.created": "Created",
      "admin.role_admin": "admin",
      "admin.role_user": "user",
      "status.pending": "Pending",
      "status.auto_approved": "Auto-approved (awaiting repository administrator)",
      "status.confirmed": "Confirmed (repository administrator verified)",
      "status.rejected": "Rejected",
      "app.not_found": "Application not found.",
      "app.back": "← Back to applications",
      "app.install": "Install",
      "app.details": "Details",
      "app.version": "Version",
      "app.versions": "Versions",
      "app.architectures": "Architectures",
      "app.license": "License",
      "app.homepage": "Homepage",
      "app.size": "Size",
      "app.runtime": "Runtime",
      "app.execution": "Execution",
      "app.categories": "Categories",
      "app.permissions": "Permissions",
      "app.execution_default": "default: {default}; supported: {supported}",
      "perm.network.internet": "Connect to the internet",
      "perm.network.local_network": "Access devices on your local network",
      "perm.display.wayland": "Show windows on your desktop (Wayland)",
      "perm.display.x11": "Show windows on your desktop (X11)",
      "perm.audio.playback": "Play audio",
      "perm.audio.recording": "Use the microphone",
      "perm.devices.camera": "Use the camera",
      "perm.devices.usb": "Access USB devices",
      "perm.devices.gpu": "Use the GPU",
      "perm.process.limited_process": "Interact with other processes",
      "about.title": "About Veyra Repository",
      "about.p1": "Veyra Repository is the official application repository for the Veyra universal Linux application runtime.",
      "about.add_repo": "Add this repository",
      "about.trust_title": "Trust",
      "about.trust_p": "Repository metadata is signed with TUF (root, targets, snapshot, timestamp) and packages are verified against the targets metadata before installation.",
    },
    ja: {
      "nav.applications": "アプリケーション",
      "nav.submit": "申請",
      "nav.about": "概要",
      "home.title": "Veyra のアプリケーション",
      "home.subtitle": "ユニバーサルな Linux アプリケーション。一度ビルドすれば、どこでも動く。",
      "home.search_placeholder": "名前・ID・カテゴリでアプリケーションを検索…",
      "home.empty_title": "アプリケーションが見つかりません",
      "home.empty_text": "検索語を変えるか、カテゴリフィルタを解除してください。",
      "home.all": "すべて",
      "home.count_one": "1 件のアプリケーション",
      "home.count_many": "{n} 件のアプリケーション",
      "home.no_description": "説明はありません。",
      "auth.sign_in": "サインイン",
      "auth.sign_in_btn": "サインイン",
      "auth.sign_out": "サインアウト",
      "auth.register": "登録",
      "auth.username": "ユーザー名",
      "auth.password": "パスワード",
      "auth.password_hint": "パスワード（8 文字以上）",
      "auth.no_account": "アカウントをお持ちでない方",
      "auth.create_one": "アカウントを作成",
      "auth.create_account": "アカウントを作成",
      "auth.create_btn": "アカウントを作成",
      "auth.have_account": "すでにアカウントをお持ちの方",
      "auth.admin": "管理",
      "auth.admin_tag": "（管理者）",
      "submit.title": "アプリケーションを申請する",
      "submit.desc": "署名済みの .vapply パッケージをアップロードしてください。申請は 3 段階で進みます：申請中 → 自動承認（リポジトリ管理者未確認） → 確定承認済み（リポジトリ管理者確認済み）。",
      "submit.need_login": "申請するにはアカウントが必要です。",
      "submit.or": "または",
      "submit.file_label": "パッケージファイル（.vapply）",
      "submit.submit_btn": "申請する",
      "submit.my_submissions": "自分の申請",
      "submit.no_submissions": "申請はまだありません。",
      "submit.choose_file": "先にパッケージファイルを選択してください。",
      "submit.submitted": "申請しました",
      "submit.by": "申請者",
      "submit.rejected": "却下理由:",
      "submit.confirm_publish": "確定承認して公開",
      "submit.reject": "却下",
      "submit.reject_prompt": "却下理由:",
      "admin.title": "管理",
      "admin.submissions": "申請一覧",
      "admin.accounts": "アカウント一覧",
      "admin.no_submissions": "申請はありません。",
      "admin.required": "管理者アカウントが必要です。",
      "admin.username": "ユーザー名",
      "admin.role": "役割",
      "admin.created": "作成日時",
      "admin.role_admin": "管理者",
      "admin.role_user": "ユーザー",
      "status.pending": "申請中",
      "status.auto_approved": "自動承認（リポジトリ管理者未確認）",
      "status.confirmed": "確定承認済み（リポジトリ管理者確認済み）",
      "status.rejected": "却下",
      "app.not_found": "アプリケーションが見つかりません。",
      "app.back": "← アプリケーション一覧へ戻る",
      "app.install": "インストール",
      "app.details": "詳細",
      "app.version": "バージョン",
      "app.versions": "バージョン一覧",
      "app.architectures": "アーキテクチャ",
      "app.license": "ライセンス",
      "app.homepage": "ホームページ",
      "app.size": "サイズ",
      "app.runtime": "Runtime",
      "app.execution": "実行モード",
      "app.categories": "カテゴリ",
      "app.permissions": "権限",
      "app.execution_default": "既定: {default} / 対応: {supported}",
      "perm.network.internet": "インターネットに接続する",
      "perm.network.local_network": "ローカルネットワークの機器にアクセスする",
      "perm.display.wayland": "デスクトップにウィンドウを表示する（Wayland）",
      "perm.display.x11": "デスクトップにウィンドウを表示する（X11）",
      "perm.audio.playback": "音声を再生する",
      "perm.audio.recording": "マイクを使用する",
      "perm.devices.camera": "カメラを使用する",
      "perm.devices.usb": "USB デバイスにアクセスする",
      "perm.devices.gpu": "GPU を使用する",
      "perm.process.limited_process": "他のプロセスとやり取りする",
      "about.title": "Veyra Repository について",
      "about.p1": "Veyra Repository は、Veyra ユニバーサル Linux アプリケーションランタイムの公式アプリケーションリポジトリです。",
      "about.add_repo": "このリポジトリを追加する",
      "about.trust_title": "信頼",
      "about.trust_p": "リポジトリのメタデータは TUF（root / targets / snapshot / timestamp）で署名され、パッケージはインストール前に targets メタデータと照合して検証されます。",
    },
  };

  function t(key, vars) {
    const table = I18N[state.lang] || I18N.en;
    let text = table[key] !== undefined ? table[key] : (I18N.en[key] !== undefined ? I18N.en[key] : key);
    if (vars) {
      for (const k of Object.keys(vars)) {
        text = text.replace("{" + k + "}", vars[k]);
      }
    }
    return text;
  }

  function statusLabel(status) {
    return t("status." + status);
  }

  function applyI18n() {
    document.documentElement.lang = state.lang;
    document.querySelectorAll("[data-i18n]").forEach((el) => {
      el.textContent = t(el.getAttribute("data-i18n"));
    });
    document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
      el.setAttribute("placeholder", t(el.getAttribute("data-i18n-placeholder")));
    });
    if (els.langSwitch) {
      els.langSwitch.querySelectorAll("button").forEach((btn) => {
        btn.classList.toggle("active", btn.getAttribute("data-lang") === state.lang);
      });
    }
  }

  function setLang(lang) {
    state.lang = lang === "ja" ? "ja" : "en";
    localStorage.setItem("veyra_lang", state.lang);
    applyI18n();
    renderAuthNav();
    renderFilters();
    route();
  }

  // ---------------------------------------------------------------------
  // API helpers
  // ---------------------------------------------------------------------

  async function api(method, path, body) {
    const headers = { "Content-Type": "application/json" };
    if (state.token) headers["Authorization"] = "Bearer " + state.token;
    const res = await fetch(API_BASE + path, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
    let data = null;
    try {
      data = await res.json();
    } catch (e) {
      data = null;
    }
    if (!res.ok) {
      const msg = (data && data.error) || "HTTP " + res.status;
      throw new Error(msg);
    }
    return data;
  }

  async function refreshUser() {
    if (!state.token) {
      state.user = null;
      renderAuthNav();
      return;
    }
    try {
      const data = await api("GET", "/api/me");
      state.user = data.user;
    } catch (e) {
      state.token = null;
      localStorage.removeItem("veyra_token");
      state.user = null;
    }
    renderAuthNav();
  }

  function renderAuthNav() {
    if (!els.authNav) return;
    els.authNav.innerHTML = "";
    if (state.user) {
      const name = document.createElement("span");
      name.className = "auth-user";
      name.textContent = state.user.username + (state.user.is_admin ? t("auth.admin_tag") : "");
      els.authNav.appendChild(name);
      if (state.user.is_admin) {
        const admin = document.createElement("a");
        admin.href = "#/admin";
        admin.textContent = t("auth.admin");
        els.authNav.appendChild(admin);
      }
      const out = document.createElement("a");
      out.href = "#/";
      out.textContent = t("auth.sign_out");
      out.onclick = async (e) => {
        e.preventDefault();
        try { await api("POST", "/api/logout", {}); } catch (err) { /* ignore */ }
        state.token = null;
        state.user = null;
        localStorage.removeItem("veyra_token");
        renderAuthNav();
        location.hash = "#/";
      };
      els.authNav.appendChild(out);
    } else {
      const login = document.createElement("a");
      login.href = "#/login";
      login.textContent = t("auth.sign_in");
      els.authNav.appendChild(login);
      const reg = document.createElement("a");
      reg.href = "#/register";
      reg.textContent = t("auth.register");
      els.authNav.appendChild(reg);
    }
  }

  // ---------------------------------------------------------------------
  // Catalog
  // ---------------------------------------------------------------------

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
    all.textContent = t("home.all");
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
    els.meta.textContent = apps.length === 1
      ? t("home.count_one")
      : t("home.count_many", { n: apps.length });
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
      summary.textContent = app.summary || t("home.no_description");

      const tags = document.createElement("div");
      tags.className = "app-tags";
      for (const cat of app.categories || []) {
        const tag = document.createElement("span");
        tag.className = "tag";
        tag.textContent = cat;
        tags.appendChild(tag);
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
    return t("perm." + id);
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
      els.app.innerHTML = '<p class="empty-state">' + escapeHtml(t("app.not_found")) + "</p>";
      return;
    }
    const latest = app.versions && app.versions.length ? app.versions[app.versions.length - 1] : "?";

    const parts = [];
    parts.push('<a class="back-link" href="#/">' + escapeHtml(t("app.back")) + "</a>");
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

    parts.push('<div class="detail-section"><h2>' + escapeHtml(t("app.install")) + "</h2>");
    parts.push('<pre class="code-block"><code>veyr install ' + escapeHtml(app.id) + "</code></pre></div>");

    parts.push('<div class="detail-section"><h2>' + escapeHtml(t("app.details")) + '</h2><table class="meta-table">');
    parts.push("<tr><td>" + escapeHtml(t("app.version")) + "</td><td>" + escapeHtml(latest) + "</td></tr>");
    parts.push("<tr><td>" + escapeHtml(t("app.versions")) + "</td><td>" + escapeHtml((app.versions || []).join(", ")) + "</td></tr>");
    parts.push("<tr><td>" + escapeHtml(t("app.architectures")) + "</td><td>" + escapeHtml((app.architectures || []).join(", ")) + "</td></tr>");
    if (app.license) parts.push("<tr><td>" + escapeHtml(t("app.license")) + "</td><td>" + escapeHtml(app.license) + "</td></tr>");
    if (app.homepage) parts.push("<tr><td>" + escapeHtml(t("app.homepage")) + '</td><td><a href="' + escapeAttr(app.homepage) + '" target="_blank" rel="noopener">' + escapeHtml(app.homepage) + "</a></td></tr>");
    if (app.size) parts.push("<tr><td>" + escapeHtml(t("app.size")) + "</td><td>" + formatBytes(app.size) + "</td></tr>");
    if (app.runtime) {
      const r = app.runtime;
      parts.push("<tr><td>" + escapeHtml(t("app.runtime")) + "</td><td>" + escapeHtml((r.id || "") + " " + (r.version || "") + " (" + (r.mode || "") + ")") + "</td></tr>");
    }
    if (app.execution) {
      const e = app.execution;
      parts.push("<tr><td>" + escapeHtml(t("app.execution")) + "</td><td>" + escapeHtml(t("app.execution_default", { default: e.default || "?", supported: (e.supported || []).join(", ") })) + "</td></tr>");
    }
    if (app.categories && app.categories.length) {
      parts.push("<tr><td>" + escapeHtml(t("app.categories")) + "</td><td>" + escapeHtml(app.categories.join(", ")) + "</td></tr>");
    }
    parts.push("</table></div>");

    const perms = permissionLines(app.permissions);
    if (perms.length) {
      parts.push('<div class="detail-section"><h2>' + escapeHtml(t("app.permissions")) + '</h2><ul class="perm-list">');
      for (const p of perms) {
        const label = p.description || describePermission(p.id);
        parts.push('<li><span>' + escapeHtml(label) + ' <span class="app-id">' + escapeHtml(p.id) + '</span></span><span class="state ' + stateClass(p.state) + '">' + escapeHtml(p.state) + "</span></li>");
      }
      parts.push("</ul></div>");
    }

    parts.push("</div>");
    els.app.innerHTML = parts.join("");
  }

  // ---------------------------------------------------------------------
  // Auth views
  // ---------------------------------------------------------------------

  function setupAuthForms() {
    const loginForm = document.getElementById("login-form");
    loginForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const errEl = document.getElementById("login-error");
      errEl.textContent = "";
      try {
        const data = await api("POST", "/api/login", {
          username: document.getElementById("login-username").value,
          password: document.getElementById("login-password").value,
        });
        state.token = data.token;
        state.user = data.user;
        localStorage.setItem("veyra_token", data.token);
        renderAuthNav();
        location.hash = "#/submit";
      } catch (err) {
        errEl.textContent = err.message;
      }
    });

    const regForm = document.getElementById("register-form");
    regForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const errEl = document.getElementById("register-error");
      errEl.textContent = "";
      try {
        const data = await api("POST", "/api/register", {
          username: document.getElementById("register-username").value,
          password: document.getElementById("register-password").value,
        });
        state.token = data.token;
        state.user = data.user;
        localStorage.setItem("veyra_token", data.token);
        renderAuthNav();
        location.hash = "#/submit";
      } catch (err) {
        errEl.textContent = err.message;
      }
    });
  }

  // ---------------------------------------------------------------------
  // Submit view
  // ---------------------------------------------------------------------

  function statusBadge(status) {
    const cls = "badge badge-" + status;
    return '<span class="' + cls + '">' + escapeHtml(statusLabel(status)) + "</span>";
  }

  function renderSubmission(s, admin) {
    const parts = [];
    parts.push('<div class="submission">');
    parts.push('<div class="submission-head">');
    parts.push("<strong>" + escapeHtml(s.name || s.app_id || s.filename) + "</strong>");
    parts.push('<span class="app-id">' + escapeHtml((s.app_id || "?") + " " + (s.version || "")) + "</span>");
    parts.push(statusBadge(s.status));
    parts.push("</div>");
    parts.push('<div class="submission-meta">' + escapeHtml(t("submit.by")) + " " + escapeHtml(s.submitted_by) + " · " + escapeHtml(s.submitted_at || "") + "</div>");
    if (s.auto_check && s.auto_check.reasons && s.auto_check.reasons.length) {
      parts.push('<ul class="reasons">');
      for (const r of s.auto_check.reasons) {
        parts.push("<li>" + escapeHtml(r) + "</li>");
      }
      parts.push("</ul>");
    }
    if (s.reject_reason) {
      parts.push('<div class="form-error">' + escapeHtml(t("submit.rejected")) + " " + escapeHtml(s.reject_reason) + "</div>");
    }
    if (admin) {
      parts.push('<div class="submission-actions">');
      if (s.status !== "confirmed") {
        parts.push('<button class="btn btn-small" data-action="confirm" data-id="' + escapeAttr(s.submission_id) + '">' + escapeHtml(t("submit.confirm_publish")) + "</button>");
      }
      if (s.status !== "rejected") {
        parts.push('<button class="btn btn-small btn-danger" data-action="reject" data-id="' + escapeAttr(s.submission_id) + '">' + escapeHtml(t("submit.reject")) + "</button>");
      }
      parts.push("</div>");
    }
    parts.push("</div>");
    return parts.join("");
  }

  async function renderSubmitView() {
    const needLogin = document.getElementById("submit-need-login");
    const form = document.getElementById("submit-form");
    const result = document.getElementById("submit-result");
    const list = document.getElementById("my-submissions");
    result.classList.add("hidden");
    list.innerHTML = "";

    if (!state.user) {
      needLogin.classList.remove("hidden");
      form.classList.add("hidden");
      return;
    }
    needLogin.classList.add("hidden");
    form.classList.remove("hidden");

    try {
      const data = await api("GET", "/api/submissions");
      const subs = data.submissions || [];
      if (subs.length === 0) {
        list.innerHTML = '<p class="muted">' + escapeHtml(t("submit.no_submissions")) + "</p>";
      } else {
        list.innerHTML = subs.map((s) => renderSubmission(s, false)).join("");
      }
    } catch (err) {
      list.innerHTML = '<p class="form-error">' + escapeHtml(err.message) + "</p>";
    }
  }

  function setupSubmitForm() {
    const form = document.getElementById("submit-form");
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const errEl = document.getElementById("submit-error");
      const result = document.getElementById("submit-result");
      errEl.textContent = "";
      result.classList.add("hidden");
      const fileInput = document.getElementById("submit-file");
      const file = fileInput.files && fileInput.files[0];
      if (!file) {
        errEl.textContent = t("submit.choose_file");
        return;
      }
      try {
        const buf = await file.arrayBuffer();
        let binary = "";
        const bytes = new Uint8Array(buf);
        const chunk = 0x8000;
        for (let i = 0; i < bytes.length; i += chunk) {
          binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
        }
        const b64 = btoa(binary);
        const data = await api("POST", "/api/submit", {
          filename: file.name,
          package: b64,
        });
        const s = data.submission;
        result.classList.remove("hidden");
        result.innerHTML =
          escapeHtml(t("submit.submitted")) + " <strong>" + escapeHtml(s.name || s.filename) + "</strong> — " +
          statusBadge(s.status);
        fileInput.value = "";
        await renderSubmitView();
      } catch (err) {
        errEl.textContent = err.message;
      }
    });
  }

  // ---------------------------------------------------------------------
  // Admin view
  // ---------------------------------------------------------------------

  async function renderAdminView() {
    const list = document.getElementById("admin-submissions");
    const accountsEl = document.getElementById("admin-accounts");
    list.innerHTML = "";
    accountsEl.innerHTML = "";
    if (!state.user || !state.user.is_admin) {
      list.innerHTML = '<p class="form-error">' + escapeHtml(t("admin.required")) + "</p>";
      return;
    }
    try {
      const data = await api("GET", "/api/submissions");
      const subs = data.submissions || [];
      if (subs.length === 0) {
        list.innerHTML = '<p class="muted">' + escapeHtml(t("admin.no_submissions")) + "</p>";
      } else {
        list.innerHTML = subs.map((s) => renderSubmission(s, true)).join("");
        list.querySelectorAll("button[data-action]").forEach((btn) => {
          btn.addEventListener("click", async () => {
            const id = btn.getAttribute("data-id");
            const action = btn.getAttribute("data-action");
            let body = {};
            if (action === "reject") {
              const reason = prompt(t("submit.reject_prompt"));
              if (reason === null) return;
              body = { reason };
            }
            try {
              await api("POST", "/api/admin/submissions/" + id + "/" + action, body);
              await renderAdminView();
            } catch (err) {
              alert(err.message);
            }
          });
        });
      }
      const acc = await api("GET", "/api/admin/accounts");
      const rows = (acc.accounts || []).map((a) =>
        "<tr><td>" + escapeHtml(a.username) + "</td><td>" + (a.is_admin ? t("admin.role_admin") : t("admin.role_user")) +
        "</td><td>" + escapeHtml(a.created_at || "") + "</td></tr>"
      );
      accountsEl.innerHTML =
        '<table class="meta-table"><tr><td>' + escapeHtml(t("admin.username")) + "</td><td>" + escapeHtml(t("admin.role")) +
        "</td><td>" + escapeHtml(t("admin.created")) + "</td></tr>" +
        rows.join("") + "</table>";
    } catch (err) {
      list.innerHTML = '<p class="form-error">' + escapeHtml(err.message) + "</p>";
    }
  }

  // ---------------------------------------------------------------------
  // Utilities and routing
  // ---------------------------------------------------------------------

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
    for (const v of [els.home, els.app, els.about, els.login, els.register, els.submit, els.admin]) {
      v.classList.add("hidden");
    }

    if (hash.startsWith("#/app/")) {
      const id = decodeURIComponent(hash.slice("#/app/".length));
      els.app.classList.remove("hidden");
      renderApp(id);
    } else if (hash === "#/about") {
      els.about.classList.remove("hidden");
    } else if (hash === "#/login") {
      els.login.classList.remove("hidden");
    } else if (hash === "#/register") {
      els.register.classList.remove("hidden");
    } else if (hash === "#/submit") {
      els.submit.classList.remove("hidden");
      renderSubmitView();
    } else if (hash === "#/admin") {
      els.admin.classList.remove("hidden");
      renderAdminView();
    } else {
      els.home.classList.remove("hidden");
      renderGrid();
    }
    window.scrollTo(0, 0);
  }

  async function init() {
    await loadCatalog();
    applyI18n();
    renderFilters();
    setupAuthForms();
    setupSubmitForm();
    if (els.langSwitch) {
      els.langSwitch.querySelectorAll("button").forEach((btn) => {
        btn.addEventListener("click", () => setLang(btn.getAttribute("data-lang")));
      });
    }
    await refreshUser();
    els.search.addEventListener("input", () => {
      state.query = els.search.value;
      renderGrid();
    });
    window.addEventListener("hashchange", route);
    route();
  }

  init();
})();
