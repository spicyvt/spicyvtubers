(() => {
"use strict";
const LEADERBOARD_FANSLY_JSON_URL = "/fansly.json";


async function loadLeaderboardIndexedLogins() {
  const list = await fetchJson(`${LEADERBOARD_FANSLY_JSON_URL}?t=${Date.now()}`);
  if (!Array.isArray(list)) return new Map();
  return new Map(
    list
      .filter((e) => e && e.id != null && typeof e.login === "string")
      .map((e) => [String(e.id), e.login.toLowerCase()])
  );
}



function leaderboardEntryParts(entry) {
  if (!entry.displayName && !entry.username) return { name: "Unknown", username: "" };
  if (!entry.displayName) return { name: entry.username, username: "" };
  return { name: entry.displayName, username: entry.username ? `@${entry.username}` : "" };
}

function leaderboardInitials(name) {
  const letters = String(name || "").replace(/[^\p{L}\p{N}]/gu, "");
  return letters ? Array.from(letters)[0].toUpperCase() : "?";
}

function leaderboardHue(accountId) {
  let hash = 0;
  for (const ch of String(accountId)) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return hash % 360;
}




function enrichLeaderboardEntry(entry, ctx) {
  const accountId = String(entry.accountId);
  const parts = leaderboardEntryParts(entry);
  const login = ctx.indexedLogins.get(accountId) || null;
  const creator = login ? ctx.creatorsBySlug.get(login) || null : null;
  const stats = ctx.statsById.get(accountId) || null;
  const fanslyHref = creator && creator.fansly
    ? profileLink("https://fansly.com/", creator.fansly, creator.fanslyRef || "spicy")
    : entry.username
      ? profileLink("https://fansly.com/", entry.username)
      : null;
  return {
    ...entry,
    accountId,
    name: parts.name,
    usernameLabel: parts.username,
    isIndexed: Boolean(login),
    creator,
    creatorHref: creator ? `${BASE_URL}c/${encodeURIComponent(creator.channelLower)}/` : null,
    avatarSrc: creator ? getAvatarSrc(creator) : null,
    initials: leaderboardInitials(parts.name),
    hue: leaderboardHue(accountId),
    fanslyHref,
    followers: typeof stats?.followers === "number" ? stats.followers : null,
    likes: typeof stats?.likes === "number" ? stats.likes : null,
    lastStartedAt: typeof stats?.lastStartedAt === "number" && stats.lastStartedAt > 0 ? stats.lastStartedAt : null,
    statsFetchedAt: typeof stats?.statsFetchedAt === "number" ? stats.statsFetchedAt : null,
    searchText: [parts.name, entry.username, creator?.channel, login].filter(Boolean).join(" ").toLowerCase(),
  };
}

function leaderboardAvatarHtml(entry, extraClass = "") {
  const img = entry.avatarSrc
    ? `<img class="avatar-img" src="/${entry.avatarSrc}" alt="" decoding="async" loading="lazy">`
    : "";
  return (
    `<span class="lb-avatar${extraClass ? " " + extraClass : ""}" style="--lb-hue:${entry.hue}">` +
    `<span class="lb-avatar-initials" aria-hidden="true">${escapeHtml(entry.initials)}</span>${img}</span>`
  );
}
const OVERLAY_VIEW_PATH = "/leaderboard/overlay/view/";
const OVERLAY_CURRENT_URL = `${LEADERBOARD_BASE}current.json`;
const OVERLAY_DEFAULTS = { style: "pill", move: "day", spark: "day", cd: "1", accent: "#2698f5", title: "Rank", scale: "1", bg: "0", align: "fixed" };
const OVERLAY_MAX_RESULTS = 8;




async function loadOverlayAccounts() {
  const [current, indexedLogins, accounts] = await Promise.all([
    fetchJson(`${OVERLAY_CURRENT_URL}?t=${Date.now()}`, { cache: "no-store" }).catch(() => null),
    loadLeaderboardIndexedLogins(),
    loadAccountsJson(),
  ]);
  if (accounts.length === 0) throw new Error("accounts.json unavailable");
  let month = current && LEADERBOARD_MONTH_KEY_RE.test(current.month) ? current.month : null;
  if (!month) month = (await loadLeaderboardMonths()).pop() || null;
  const liveRows = month ? await fetchJson(`${leaderboardMonthUrl(month)}live.json?t=${Date.now()}`, { cache: "no-store" }) : [];
  const ctx = {
    indexedLogins,
    creatorsBySlug: new Map(accounts.map((c) => [c.channelLower, c])),
    statsById: new Map(),
  };
  const entries = (Array.isArray(liveRows) ? liveRows : [])
    .filter((e) => e && e.accountId != null)
    .sort((a, b) => a.rank - b.rank)
    .map((e) => enrichLeaderboardEntry(e, ctx));
  const rankedIds = new Set(entries.map((e) => e.accountId));
  indexedLogins.forEach((login, id) => {
    const creator = ctx.creatorsBySlug.get(login);
    if (rankedIds.has(id) || !creator) return;
    entries.push(enrichLeaderboardEntry({ accountId: id, rank: null, username: creator.fansly || login, displayName: creator.channel }, ctx));
  });
  return entries;
}


function overlaySearch(entries, query) {
  const q = query.trim().toLowerCase().replace(/^@/, "");
  return entries
    .filter((e) => !q || e.searchText.includes(q))
    .sort((a, b) => (b.isIndexed - a.isIndexed) || ((a.rank ?? Infinity) - (b.rank ?? Infinity)))
    .slice(0, OVERLAY_MAX_RESULTS);
}

function overlayEntryHtml(entry) {
  const rank = entry.rank != null ? `#${entry.rank}` : "Unranked";
  return (
    `${leaderboardAvatarHtml(entry, "overlay-avatar")}` +
    `<span class="overlay-entry-name"><span class="lb-name">${escapeHtml(entry.name)}</span>` +
    (entry.usernameLabel ? `<span class="lb-username">${escapeHtml(entry.usernameLabel)}</span>` : "") +
    `</span>` +
    (entry.isIndexed ? '<span class="overlay-tag">Indexed</span>' : "") +
    `<span class="lb-rank${entry.rank != null && entry.rank <= 3 ? ` lb-rank-top lb-rank-${entry.rank}` : ""}">${rank}</span>`
  );
}

async function initLeaderboardOverlayPage() {
  initPageSearch();
  const dom = {
    form: document.getElementById("overlay-form"),
    search: document.getElementById("overlay-search"),
    results: document.getElementById("overlay-results"),
    selected: document.getElementById("overlay-selected"),
    accent: document.getElementById("overlay-accent"),
    accentReset: document.getElementById("overlay-accent-reset"),
    scale: document.getElementById("overlay-scale"),
    scaleValue: document.getElementById("overlay-scale-value"),
    bg: document.getElementById("overlay-bg"),
    bgValue: document.getElementById("overlay-bg-value"),
    bgField: document.getElementById("overlay-bg-field"),
    alignField: document.getElementById("overlay-align-field"),
    frame: document.getElementById("overlay-frame"),
    previewEmpty: document.getElementById("overlay-preview-empty"),
    url: document.getElementById("overlay-url"),
    copy: document.getElementById("overlay-copy"),
    open: document.getElementById("overlay-open"),
    size: document.getElementById("overlay-size"),
    demo: document.getElementById("overlay-demo"),
  };
  if (!dom.form || !dom.search || !dom.frame) return;

  let entries = [];
  let selected = null;
  let previewTimer = null;
  let previewSrc = "";
  const initialParams = new URLSearchParams(window.location.search);

  
  function optionParams() {
    const f = dom.form.elements;
    const values = {
      style: f.style.value,
      move: f.move.value,
      spark: f.spark.value,
      cd: f.cd.checked ? "1" : "0",
      accent: dom.accent.value.toLowerCase(),
      title: f.title.value.trim(),
      scale: String(Number(dom.scale.value)),
      
      bg: f.style.value === "minimal" ? OVERLAY_DEFAULTS.bg : String(Number(dom.bg.value)),
      
      align: f.style.value === "pill" ? f.align.value : OVERLAY_DEFAULTS.align,
    };
    const params = new URLSearchParams();
    if (selected) params.set("id", selected.accountId);
    Object.entries(values).forEach(([key, value]) => {
      if (value === OVERLAY_DEFAULTS[key]) return;
      params.set(key, key === "accent" ? value.replace("#", "") : value);
    });
    return params;
  }

  
  function applyInitialOptions() {
    const f = dom.form.elements;
    const setSelect = (el, value) => {
      if (value && Array.from(el.options || el).some((o) => o.value === value)) el.value = value;
    };
    setSelect(f.style, initialParams.get("style"));
    setSelect(f.move, initialParams.get("move"));
    setSelect(f.spark, initialParams.get("spark"));
    setSelect(f.align, initialParams.get("align"));
    if (initialParams.get("cd") === "0") f.cd.checked = false;
    if (initialParams.has("title")) f.title.value = initialParams.get("title").slice(0, 40);
    const accent = initialParams.get("accent");
    if (accent && /^[0-9a-f]{6}$/i.test(accent)) dom.accent.value = `#${accent.toLowerCase()}`;
    const scale = Number(initialParams.get("scale"));
    if (scale >= 0.5 && scale <= 3) dom.scale.value = String(scale);
    const bg = Number(initialParams.get("bg"));
    if (bg > 0 && bg <= 100) dom.bg.value = String(bg);
  }

  function update() {
    dom.scaleValue.textContent = `${Math.round(Number(dom.scale.value) * 100)}%`;
    dom.bgValue.textContent = `${Number(dom.bg.value)}%`;
    dom.bgField.hidden = dom.form.elements.style.value === "minimal";
    if (dom.alignField) dom.alignField.hidden = dom.form.elements.style.value !== "pill";
    const params = optionParams();
    const query = params.toString();
    history.replaceState(null, "", `${window.location.pathname}${query ? `?${query}` : ""}`);
    if (!selected) {
      dom.url.value = "";
      dom.copy.disabled = true;
      dom.open.removeAttribute("href");
      dom.open.setAttribute("aria-disabled", "true");
      dom.frame.hidden = true;
      dom.previewEmpty.hidden = false;
      if (dom.demo) dom.demo.hidden = true;
      dom.size.textContent = "";
      return;
    }
    const url = `${window.location.origin}${OVERLAY_VIEW_PATH}?${query}`;
    dom.url.value = url;
    dom.copy.disabled = false;
    dom.open.href = url;
    dom.open.removeAttribute("aria-disabled");
    dom.previewEmpty.hidden = true;
    dom.frame.hidden = false;
    if (dom.demo) dom.demo.hidden = selected.rank == null;
    clearTimeout(previewTimer);
    previewTimer = setTimeout(() => {
      if (previewSrc !== url) {
        previewSrc = url;
        dom.frame.src = url;
      }
    }, 250);
  }

  function renderSelected() {
    if (!selected) {
      dom.selected.hidden = true;
      dom.selected.innerHTML = "";
      return;
    }
    dom.selected.innerHTML =
      `<div class="overlay-entry is-selected">${overlayEntryHtml(selected)}</div>` +
      (selected.rank == null
        ? '<p class="overlay-note">Not in the current top 500, so the overlay shows "#500+" until this account ranks.</p>'
        : "");
    dom.selected.hidden = false;
  }

  function renderResults() {
    const matches = overlaySearch(entries, dom.search.value);
    dom.results.innerHTML = matches.length
      ? matches
          .map(
            (e) =>
              `<button type="button" class="overlay-entry" role="option" data-account-id="${escapeHtml(e.accountId)}">${overlayEntryHtml(e)}</button>`
          )
          .join("")
      : '<p class="overlay-note">No matching accounts.</p>';
    dom.results.hidden = false;
  }

  function selectEntry(entry) {
    selected = entry;
    dom.search.value = "";
    dom.results.hidden = true;
    renderSelected();
    update();
  }

  
  let entriesLoaded = false;
  let entriesPromise = null;
  function loadEntries() {
    if (!entriesPromise) {
      entriesPromise = loadOverlayAccounts()
        .then((list) => {
          entries = list;
          entriesLoaded = true;
          dom.search.placeholder = "Search by name or @username…";
        })
        .catch((err) => {
          console.error("Failed to load overlay accounts:", err);
          dom.search.placeholder = "Couldn't load accounts — click to retry";
        })
        .finally(() => (entriesPromise = null));
    }
    return entriesPromise;
  }

  async function onSearch() {
    if (!entriesLoaded) {
      dom.results.innerHTML = '<p class="overlay-note">Loading accounts…</p>';
      dom.results.hidden = false;
      await loadEntries();
      if (!entriesLoaded) {
        dom.results.innerHTML = `<p class="overlay-note load-error">Couldn't load accounts — type or click the search box to try again.</p>`;
        return;
      }
    }
    renderResults();
  }

  dom.search.addEventListener("input", onSearch);
  dom.search.addEventListener("focus", onSearch);
  dom.search.addEventListener("keydown", (e) => {
    if (e.key === "Escape") dom.results.hidden = true;
    if (e.key === "Enter") {
      const first = dom.results.querySelector(".overlay-entry");
      if (first && !dom.results.hidden) first.click();
    }
  });
  dom.results.addEventListener("click", (e) => {
    const btn = e.target.closest(".overlay-entry");
    if (!btn) return;
    const entry = entries.find((x) => x.accountId === btn.dataset.accountId);
    if (entry) selectEntry(entry);
  });
  document.addEventListener("click", (e) => {
    if (!e.target.closest(".overlay-picker")) dom.results.hidden = true;
  });
  [dom.results, dom.selected].forEach((el) => {
    el.addEventListener("load", (e) => e.target.classList?.contains("avatar-img") && e.target.classList.add("is-loaded"), true);
    el.addEventListener("error", (e) => e.target.classList?.contains("avatar-img") && e.target.remove(), true);
  });

  dom.form.addEventListener("input", (e) => {
    if (e.target !== dom.search) update();
  });
  dom.form.addEventListener("change", (e) => {
    if (e.target !== dom.search) update();
  });
  dom.accentReset.addEventListener("click", () => {
    dom.accent.value = OVERLAY_DEFAULTS.accent;
    update();
  });

  dom.demo?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-demo]");
    if (btn && dom.frame.contentWindow) {
      dom.frame.contentWindow.postMessage({ type: "sv-overlay-demo", dir: btn.dataset.demo }, window.location.origin);
    }
  });

  dom.copy.addEventListener("click", async () => {
    if (!dom.url.value) return;
    try {
      await navigator.clipboard.writeText(dom.url.value);
    } catch (err) {
      dom.url.select();
      document.execCommand("copy");
    }
    dom.copy.textContent = "Copied!";
    setTimeout(() => (dom.copy.textContent = "Copy"), 1500);
  });
  dom.url.addEventListener("focus", () => dom.url.select());

  
  window.addEventListener("message", (e) => {
    if (e.origin !== window.location.origin || e.source !== dom.frame.contentWindow) return;
    const { type, width, height } = e.data || {};
    if (type !== "sv-overlay-size" || !(width > 0) || !(height > 0)) return;
    dom.frame.style.width = `${width}px`;
    dom.frame.style.height = `${height}px`;
    
    
    const w = Math.ceil((width + 10) / 10) * 10;
    const h = Math.ceil(height / 10) * 10;
    dom.size.textContent = `Suggested OBS source size: ${w} × ${h}`;
  });

  applyInitialOptions();
  update();

  await loadEntries();
  dom.search.disabled = false;
  const initialId = initialParams.get("id");
  const initial = initialId ? entries.find((e) => e.accountId === initialId) : null;
  if (initial) {
    selectEntry(initial);
  } else if (initialId && /^\d{1,30}$/.test(initialId)) {
    
    selectEntry({ accountId: initialId, rank: null, name: `Account ${initialId}`, usernameLabel: "", isIndexed: false, initials: "?", hue: leaderboardHue(initialId) });
  }
}

window.initLeaderboardOverlay = initLeaderboardOverlayPage;
})();
