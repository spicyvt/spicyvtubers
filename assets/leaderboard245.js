(() => {
"use strict";
const CHART_LINE_COLOR = "#0284c7";
const CHART_AXIS_TEXT_COLOR = "rgba(243, 233, 240, 0.5)";
const CHART_GRID_COLOR = "rgba(243, 233, 240, 0.08)";


const RANK_AXIS_BUCKETS = [
  [10, 2],
  [50, 10],
  [100, 20],
  [250, 50],
  [500, 100],
];


function computeRankAxisBounds(worstRank) {
  for (const [bucket, step] of RANK_AXIS_BUCKETS) {
    if (worstRank <= bucket) return { bottom: bucket, step };
  }
  return { bottom: 500, step: 100 };
}

function formatEpochDate(ms) {
  return new Date(ms).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function formatEpochTime(ms) {
  return new Date(ms).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
}

let chartDefaultsApplied = false;
function ensureChartDefaults() {
  if (chartDefaultsApplied || typeof Chart === "undefined") return;
  chartDefaultsApplied = true;
  Chart.defaults.color = CHART_AXIS_TEXT_COLOR;
  Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
}




function rankAxisTicksFn(step) {
  return (axis) => {
    const values = [1];
    for (let i = 1; i <= 5; i++) values.push(i * step);
    axis.ticks = values.map((value) => ({ value }));
  };
}




function rankChartOptions(bottom, step) {
  return {
    responsive: true,
    maintainAspectRatio: false,
    animation: false,
    interaction: { mode: "nearest", intersect: false },
    
    elements: { point: { radius: 0, hoverRadius: 4, hitRadius: 8 }, line: { tension: 0, borderWidth: 2, borderJoinStyle: "round" } },
    scales: {
      x: {
        type: "linear",
        bounds: "data",
        grid: { color: CHART_GRID_COLOR },
        ticks: { color: CHART_AXIS_TEXT_COLOR, callback: (v) => formatEpochDate(v) },
      },
      y: {
        reverse: true,
        min: 1,
        max: bottom,
        afterBuildTicks: rankAxisTicksFn(step),
        ticks: { color: CHART_AXIS_TEXT_COLOR },
        grid: { color: CHART_GRID_COLOR },
      },
    },
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: "rgba(15, 10, 18, 0.92)",
        borderColor: "rgba(243, 233, 240, 0.15)",
        borderWidth: 1,
        padding: 8,
        callbacks: {
          title: (items) => `${formatEpochDate(items[0].parsed.x)} ${formatEpochTime(items[0].parsed.x)}`,
          label: (item) => `${item.dataset.label ? item.dataset.label + ": " : ""}Rank ${item.parsed.y}`,
        },
      },
    },
  };
}

function createRankLineChart(canvas, datasets, bottom, step) {
  ensureChartDefaults();
  return new Chart(canvas, { type: "line", data: { datasets }, options: rankChartOptions(bottom, step) });
}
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
    lastStartedAt: typeof stats?.lastStartedAt === "number" ? stats.lastStartedAt : null,
    isLive: Boolean(login && ctx.liveLogins.has(login)),
    searchText: [parts.name, entry.username, creator?.channel, login].filter(Boolean).join(" ").toLowerCase(),
  };
}

function leaderboardAvatarHtml(entry, extraClass = "") {
  const img = entry.avatarSrc
    ? `<img class="avatar-img" src="/${entry.avatarSrc}" alt="" decoding="async" loading="lazy">`
    : "";
  return (
    `<span class="lb-avatar${extraClass ? " " + extraClass : ""}${entry.isLive ? " is-live" : ""}" style="--lb-hue:${entry.hue}">` +
    `<span class="lb-avatar-initials" aria-hidden="true">${escapeHtml(entry.initials)}</span>${img}</span>`
  );
}
const TOPCREATORS_DATA_URL = "https://cdn.spicyvtubers.com/fansly/data.json";
const RELATIVE_TIME_UNITS = [
  ["year", 365 * 24 * 60 * 60 * 1000],
  ["month", 30 * 24 * 60 * 60 * 1000],
  ["week", 7 * 24 * 60 * 60 * 1000],
  ["day", 24 * 60 * 60 * 1000],
  ["hour", 60 * 60 * 1000],
  ["minute", 60 * 1000],
];
const relativeTimeFormat = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });

function formatRelativeTime(ms) {
  const diff = ms - Date.now();
  for (const [unit, unitMs] of RELATIVE_TIME_UNITS) {
    if (Math.abs(diff) >= unitMs) return relativeTimeFormat.format(Math.round(diff / unitMs), unit);
  }
  return relativeTimeFormat.format(0, "minute");
}


async function loadTopCreatorsData() {
  try {
    const data = await fetchJson(`${TOPCREATORS_DATA_URL}?t=${Date.now()}`);
    return Array.isArray(data) ? data : null;
  } catch (err) {
    console.error(`Failed to load ${TOPCREATORS_DATA_URL}:`, err);
    return null;
  }
}


const TOPCREATOR_STAT_ICONS = {
  followers:
    '<svg class="topcreator-stat-icon" viewBox="0 0 24 24" aria-label="Followers" role="img"><path fill="currentColor" d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5s-3 1.34-3 3 1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5C15 14.17 10.33 13 8 13zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z"/></svg>',
  likes:
    '<svg class="topcreator-stat-icon" viewBox="0 0 24 24" aria-label="Likes" role="img"><path fill="currentColor" d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>',
  lastStreamed:
    '<svg class="topcreator-stat-icon" viewBox="0 0 24 24" aria-label="Last streamed" role="img"><path fill="currentColor" d="M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zM12 20c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8zm.5-13H11v6l5.25 3.15.75-1.23-4.5-2.67z"/></svg>',
  avgViewers:
    '<svg class="topcreator-stat-icon" viewBox="0 0 24 24" aria-label="Average viewers" role="img"><path fill="currentColor" d="M12 4.5C7 4.5 2.73 7.61 1 12c1.73 4.39 6 7.5 11 7.5s9.27-3.11 11-7.5c-1.73-4.39-6-7.5-11-7.5zM12 17c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5zm0-8c-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3-1.34-3-3-3z"/></svg>',
  maxViewers:
    '<svg class="topcreator-stat-icon" viewBox="0 0 24 24" aria-label="Peak viewers" role="img"><path fill="currentColor" d="M16 6l2.29 2.29-4.88 4.88-4-4L2 16.59 3.41 18l6-6 4 4 6.3-6.29L22 12V6z"/></svg>',
  streams:
    '<svg class="topcreator-stat-icon" viewBox="0 0 24 24" aria-label="Streams" role="img"><path fill="currentColor" d="M17 10.5V7c0-.55-.45-1-1-1H4c-.55 0-1 .45-1 1v10c0 .55.45 1 1 1h12c.55 0 1-.45 1-1v-3.5l4 4v-11l-4 4z"/></svg>',
};
const LEADERBOARD_MAX_SELECTED = 10;
const LEADERBOARD_INITIAL_TOP_COUNT = 3;
const LEADERBOARD_COLORS = [
  "#0284c7",
  "#ef4444",
  "#22c55e",
  "#eab308",
  "#a855f7",
  "#f97316",
  "#14b8a6",
  "#ec4899",
  "#3b82f6",
  "#84cc16",
];
const LEADERBOARD_RANGES = { day: 24 * 60 * 60 * 1000, week: 7 * 24 * 60 * 60 * 1000, month: null };

const LEADERBOARD_LOG_TICKS = [1, 2, 5, 10, 25, 50, 100, 250, 500];
const LEADERBOARD_LOG_BOTTOMS = [10, 25, 50, 100, 250, 500];
const LEADERBOARD_ENDPOINT_RADIUS = 11;

let leaderboardEntries = []; 
let leaderboardFilterMode = "indexed"; 
let leaderboardSearchQuery = "";
let leaderboardRange = "month";
let leaderboardHighlightId = null; 
const leaderboardHistoryCache = new Map(); 
const leaderboardSelected = new Map(); 
const leaderboardColors = new Map(); 
const leaderboardExpanded = new Set(); 
const leaderboardLoading = new Set(); 
const leaderboardHistoryPending = new Map(); 
const leaderboardHistoryFailed = new Set(); 
const leaderboardAvatarImages = new Map(); 
let leaderboardChart = null; 
let leaderboardDom = null;

let leaderboardMonthBase = LEADERBOARD_BASE;




async function fetchLeaderboardLive() {
  const months = await loadLeaderboardMonths();
  const requested = new URLSearchParams(window.location.search).get("month");
  const month = months.includes(requested) ? requested : months[months.length - 1];
  if (!month) throw new Error("no leaderboard months");
  leaderboardMonthBase = leaderboardMonthUrl(month);
  renderLeaderboardMonthSwitcher(months, month);
  return fetchJson(`${leaderboardMonthBase}live.json?t=${Date.now()}`, { cache: "no-store" });
}

function renderLeaderboardMonthSwitcher(months, activeMonth) {
  const root = document.getElementById("leaderboard-months");
  if (!root || months.length < 2) return;
  root.innerHTML = months
    .slice()
    .reverse()
    .map((m) => {
      const isActive = m === activeMonth;
      return (
        `<a class="fansly-month-btn${isActive ? " is-active" : ""}" href="?month=${encodeURIComponent(m)}"` +
        `${isActive ? ' aria-current="page"' : ""}>${escapeHtml(leaderboardMonthLabel(m))}</a>`
      );
    })
    .join("");
  root.hidden = false;
}

async function initLeaderboardPage() {
  initPageSearch();
  const dom = {
    graph: document.getElementById("leaderboard-graph"),
    legend: document.getElementById("leaderboard-legend"),
    list: document.getElementById("leaderboard-list"),
    count: document.getElementById("leaderboard-count"),
    search: document.getElementById("leaderboard-search"),
    range: document.getElementById("leaderboard-range"),
    clearBtn: document.getElementById("leaderboard-clear-btn"),
    filterAllBtn: document.getElementById("leaderboard-filter-all"),
    filterIndexedBtn: document.getElementById("leaderboard-filter-indexed"),
  };
  if (!dom.graph || !dom.legend || !dom.list || !dom.clearBtn) return;
  leaderboardDom = dom;
  loadLeaderboardData();
}

let leaderboardCtx = null; 
let leaderboardEventsBound = false;

function leaderboardStatsById(statsList) {
  return new Map((statsList || []).filter((e) => e && e.id != null).map((e) => [String(e.id), e]));
}

function buildLeaderboardEntries(liveRows, ctx) {
  return liveRows
    .filter((e) => e && e.accountId != null)
    .sort((a, b) => a.rank - b.rank)
    .map((e) => enrichLeaderboardEntry(e, ctx));
}


async function loadLeaderboardData() {
  const dom = leaderboardDom;
  let liveRows;
  try {
    const [rows, indexedLogins, accounts, statsList, liveLogins] = await Promise.all([
      fetchLeaderboardLive(),
      loadLeaderboardIndexedLogins(),
      loadAccountsJson(),
      loadTopCreatorsData(),
      loadLiveLogins(FANSLY_LIVE_URL),
    ]);
    liveRows = rows;
    if (accounts.length === 0) throw new Error("accounts.json unavailable");
    leaderboardCtx = {
      indexedLogins,
      creatorsBySlug: new Map(accounts.map((c) => [c.channelLower, c])),
      statsById: leaderboardStatsById(statsList),
      liveLogins,
    };
  } catch (err) {
    console.error("Failed to load the leaderboard:", err);
    destroyLeaderboardChart();
    dom.list.innerHTML = "";
    dom.list.removeAttribute("data-loading");
    dom.graph.removeAttribute("data-loading");
    showLeaderboardLoadError();
    return;
  }
  if (!Array.isArray(liveRows) || liveRows.length === 0) {
    showLeaderboardEmptyMessage();
    return;
  }

  leaderboardEntries = buildLeaderboardEntries(liveRows, leaderboardCtx);

  renderLeaderboardList();
  renderLeaderboardGraph();
  if (!leaderboardEventsBound) {
    leaderboardEventsBound = true;
    bindLeaderboardEvents(dom);
    onReturnAfterAway(refreshLeaderboard);
  }

  await selectTopRankedLeaderboardEntries();
}

function showLeaderboardLoadError() {
  const dom = leaderboardDom;
  showLoadError(
    dom.graph,
    "Couldn't load the leaderboard.",
    () => {
      dom.graph.setAttribute("data-loading", "");
      dom.graph.textContent = "Loading leaderboard…";
      dom.list.setAttribute("data-loading", "");
      dom.list.textContent = "Loading leaderboard…";
      loadLeaderboardData();
    },
    { tag: "p", className: "leaderboard-empty-message" }
  );
}




async function refreshLeaderboard() {
  if (!leaderboardCtx || leaderboardEntries.length === 0) return;
  let liveRows;
  try {
    liveRows = await fetchJson(`${leaderboardMonthBase}live.json?t=${Date.now()}`, { cache: "no-store" });
  } catch (err) {
    return;
  }
  if (!Array.isArray(liveRows) || liveRows.length === 0) return;
  const [statsList, liveLogins] = await Promise.all([loadTopCreatorsData(), fetchLiveLogins(FANSLY_LIVE_URL).catch(() => null)]);
  if (statsList) leaderboardCtx.statsById = leaderboardStatsById(statsList);
  if (liveLogins) leaderboardCtx.liveLogins = liveLogins;

  leaderboardEntries = buildLeaderboardEntries(liveRows, leaderboardCtx);
  
  for (const id of Array.from(leaderboardExpanded)) {
    if (leaderboardEntryById(id)) continue;
    leaderboardExpanded.delete(id);
    leaderboardSelected.delete(id);
    leaderboardColors.delete(id);
    if (leaderboardHighlightId === id) leaderboardHighlightId = null;
  }
  for (const id of Array.from(leaderboardSelected.keys())) leaderboardSelected.set(id, leaderboardEntryById(id));

  renderLeaderboardList();
  leaderboardExpanded.forEach(updateLeaderboardRowState);
  leaderboardLoading.forEach(updateLeaderboardRowState);
  await Promise.all(Array.from(leaderboardExpanded, (id) => ensureLeaderboardHistory(id, { refresh: true })));
  leaderboardExpanded.forEach(updateLeaderboardRowState);
  renderLeaderboardLegend();
  renderLeaderboardGraph();
}

function bindLeaderboardEvents(dom) {
  dom.list.addEventListener("click", (e) => {
    const retryBtn = e.target.closest(".lb-retry-btn");
    if (retryBtn) {
      retryLeaderboardHistory(retryBtn.dataset.accountId);
      return;
    }
    if (e.target.closest("a")) return;
    const summary = e.target.closest(".lb-row-summary");
    if (!summary) return;
    toggleLeaderboardAccount(summary.parentElement.dataset.accountId);
  });
  dom.list.addEventListener(
    "load",
    (e) => {
      if (e.target.classList?.contains("avatar-img")) e.target.classList.add("is-loaded");
    },
    true
  );
  dom.list.addEventListener(
    "error",
    (e) => {
      if (e.target.classList?.contains("avatar-img")) e.target.remove();
    },
    true
  );

  dom.legend.addEventListener("click", (e) => {
    const removeBtn = e.target.closest(".lb-legend-remove");
    if (removeBtn) {
      collapseLeaderboardAccount(removeBtn.dataset.accountId);
      return;
    }
    const chip = e.target.closest(".lb-legend-item");
    if (!chip) return;
    const id = chip.dataset.accountId;
    setLeaderboardHighlight(leaderboardHighlightId === id ? null : id);
  });

  dom.clearBtn.addEventListener("click", clearLeaderboardSelection);

  if (dom.range) {
    dom.range.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-range]");
      if (!btn || btn.dataset.range === leaderboardRange) return;
      leaderboardRange = btn.dataset.range;
      dom.range.querySelectorAll("[data-range]").forEach((b) => b.classList.toggle("is-active", b === btn));
      renderLeaderboardGraph();
    });
  }

  if (dom.search) {
    dom.search.addEventListener("input", () => {
      leaderboardSearchQuery = dom.search.value.trim().toLowerCase();
      applyLeaderboardListFilter();
    });
  }

  if (dom.filterAllBtn && dom.filterIndexedBtn) {
    const setMode = (mode) => {
      if (leaderboardFilterMode === mode) return;
      leaderboardFilterMode = mode;
      dom.filterAllBtn.classList.toggle("is-active", mode === "all");
      dom.filterIndexedBtn.classList.toggle("is-active", mode === "indexed");
      applyLeaderboardListFilter();
    };
    dom.filterAllBtn.addEventListener("click", () => setMode("all"));
    dom.filterIndexedBtn.addEventListener("click", () => setMode("indexed"));
  }

  let resizeTimer = null;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => leaderboardExpanded.forEach((id) => drawLeaderboardSparkline(id)), 150);
  });
}

function showLeaderboardEmptyMessage() {
  destroyLeaderboardChart();
  leaderboardDom.graph.innerHTML = '<p class="leaderboard-empty-message">No leaderboard data yet — check back soon.</p>';
  leaderboardDom.list.innerHTML = "";
  leaderboardDom.list.removeAttribute("data-loading");
}

function leaderboardEntryById(accountId) {
  return leaderboardEntries.find((e) => e.accountId === String(accountId)) || null;
}

function leaderboardRowEl(accountId) {
  return leaderboardDom.list.querySelector(`.lb-row[data-account-id="${CSS.escape(String(accountId))}"]`);
}

function leaderboardColorFor(accountId) {
  return leaderboardColors.get(accountId) || LEADERBOARD_COLORS[0];
}



function assignLeaderboardColor(accountId) {
  const used = new Set(leaderboardColors.values());
  const color = LEADERBOARD_COLORS.find((c) => !used.has(c)) || LEADERBOARD_COLORS[0];
  leaderboardColors.set(accountId, color);
}

function leaderboardStatHtml(className, label, icon, value) {
  return (
    `<span class="lb-stat ${className}" title="${label}">${icon}` +
    `<span class="lb-stat-value">${value === null ? "—" : value.toLocaleString()}</span></span>`
  );
}

function buildLeaderboardRowHtml(entry) {
  const id = escapeHtml(entry.accountId);
  const rankClass = entry.rank <= 3 ? ` lb-rank-top lb-rank-${entry.rank}` : "";
  
  let lastStreamedHtml;
  if (entry.isLive) {
    lastStreamedHtml = `<span class="topcreator-live"><span class="live-dot" aria-hidden="true"></span>Live now</span>`;
  } else if (entry.lastStartedAt !== null) {
    lastStreamedHtml = `<span class="lb-stat-value" title="${escapeHtml(formatStreamTimestamp(entry.lastStartedAt))}">${escapeHtml(
      formatRelativeTime(entry.lastStartedAt)
    )}</span>`;
  } else {
    lastStreamedHtml = '<span class="lb-stat-value">—</span>';
  }
  const stats = entry.isIndexed
    ? leaderboardStatHtml("lb-followers", "Followers", TOPCREATOR_STAT_ICONS.followers, entry.followers) +
      leaderboardStatHtml("lb-likes", "Likes", TOPCREATOR_STAT_ICONS.likes, entry.likes) +
      `<span class="lb-stat lb-last-streamed" title="Last streamed">${TOPCREATOR_STAT_ICONS.lastStreamed}${lastStreamedHtml}</span>`
    : "";
  return (
    `<div class="lb-row${entry.isIndexed ? " is-indexed" : ""}" role="listitem" data-account-id="${id}">` +
    `<div class="lb-row-summary">` +
    `<span class="lb-rank${rankClass}">${entry.rank}</span>` +
    leaderboardAvatarHtml(entry) +
    `<span class="lb-name-wrap"><span class="lb-name">${escapeHtml(entry.name)}</span>` +
    (entry.usernameLabel ? `<span class="lb-username">${escapeHtml(entry.usernameLabel)}</span>` : "") +
    `</span>` +
    `<span class="lb-stats">${stats}</span>` +
    `<button type="button" class="lb-toggle" aria-expanded="false" aria-controls="lb-details-${id}" aria-label="Show details for ${escapeHtml(
      entry.name
    )}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10l5 5 5-5z"/></svg></button>` +
    `</div>` +
    `<div class="lb-details" id="lb-details-${id}" hidden></div>` +
    `</div>`
  );
}

function renderLeaderboardList() {
  const list = leaderboardDom.list;
  list.removeAttribute("data-loading");
  list.innerHTML =
    leaderboardEntries.map(buildLeaderboardRowHtml).join("") +
    '<p class="leaderboard-empty-message lb-no-results" hidden>No ranked accounts match your filter.</p>';
  applyLeaderboardListFilter();
}



function applyLeaderboardListFilter() {
  let visible = 0;
  for (const entry of leaderboardEntries) {
    const row = leaderboardRowEl(entry.accountId);
    if (!row) continue;
    const show =
      (leaderboardFilterMode === "all" || entry.isIndexed) &&
      (!leaderboardSearchQuery || entry.searchText.includes(leaderboardSearchQuery));
    row.hidden = !show;
    if (show) visible++;
  }
  const noResults = leaderboardDom.list.querySelector(".lb-no-results");
  if (noResults) noResults.hidden = visible > 0;
  if (leaderboardDom.count) leaderboardDom.count.textContent = `(${visible})`;
}

function updateLeaderboardRowState(accountId) {
  const row = leaderboardRowEl(accountId);
  if (!row) return;
  const isSelected = leaderboardSelected.has(accountId);
  const isLoading = leaderboardLoading.has(accountId);
  const isOpen = leaderboardExpanded.has(accountId) || isLoading;
  row.classList.toggle("is-selected", isSelected);
  row.classList.toggle("is-expanded", isOpen);
  row.classList.toggle("is-loading", isLoading);
  if (isSelected) row.style.setProperty("--chip-color", leaderboardColorFor(accountId));
  else row.style.removeProperty("--chip-color");
  row.querySelector(".lb-toggle")?.setAttribute("aria-expanded", String(isOpen));
  const details = row.querySelector(".lb-details");
  if (!details) return;
  details.hidden = !isOpen;
  details.setAttribute("aria-busy", String(isLoading));
  if (isLoading) {
    details.innerHTML = '<p class="lb-detail-note">Loading rank history…</p>';
  } else if (isOpen) {
    details.innerHTML = buildLeaderboardDetailsHtml(leaderboardEntryById(accountId));
    drawLeaderboardSparkline(accountId);
  } else {
    details.innerHTML = "";
  }
}





function ensureLeaderboardHistory(accountId, { refresh = false } = {}) {
  const hasCached = leaderboardHistoryCache.has(accountId);
  if (hasCached && !refresh) return Promise.resolve(leaderboardHistoryCache.get(accountId));
  if (leaderboardHistoryPending.has(accountId)) return leaderboardHistoryPending.get(accountId);
  const url = `${leaderboardMonthBase}${encodeURIComponent(accountId)}.json?t=${Date.now()}`;
  const promise = fetchJson(url, { cache: "no-store" })
    .then((data) => {
      const points = (Array.isArray(data) ? data : [])
        .filter((p) => Array.isArray(p) && typeof p[0] === "number" && typeof p[1] === "number")
        .sort((a, b) => a[0] - b[0]);
      leaderboardHistoryCache.set(accountId, points);
      leaderboardHistoryFailed.delete(accountId);
      return points;
    })
    .catch((err) => {
      console.error(`Failed to load rank history for ${accountId}:`, err);
      if (hasCached) return leaderboardHistoryCache.get(accountId);
      leaderboardHistoryFailed.add(accountId);
      return null;
    })
    .finally(() => leaderboardHistoryPending.delete(accountId));
  leaderboardHistoryPending.set(accountId, promise);
  return promise;
}



function leaderboardRankAt(points, ts) {
  let rank = null;
  for (const [t, r] of points) {
    if (t > ts) break;
    rank = r;
  }
  return rank;
}

function leaderboardHistoryStats(points, currentRank) {
  if (points.length === 0) return null;
  let best = points[0];
  let worst = points[0];
  for (const p of points) {
    if (p[1] < best[1]) best = p;
    if (p[1] > worst[1]) worst = p;
  }
  const latestTs = points[points.length - 1][0];
  const change = (ms) => {
    const past = leaderboardRankAt(points, latestTs - ms);
    return past === null ? null : past - currentRank;
  };
  return {
    best,
    worst,
    first: points[0],
    change24h: change(LEADERBOARD_RANGES.day),
    change7d: change(LEADERBOARD_RANGES.week),
  };
}

function leaderboardDeltaHtml(delta) {
  if (delta === null) return '<span class="lb-delta">—</span>';
  if (delta === 0) return '<span class="lb-delta">No change</span>';
  const up = delta > 0;
  return `<span class="lb-delta ${up ? "is-up" : "is-down"}">${up ? "▲" : "▼"} ${Math.abs(delta)}</span>`;
}

function leaderboardDetailTile(label, valueHtml, sub = "") {
  return (
    `<div class="lb-detail-tile"><span class="lb-detail-label">${label}</span>` +
    `<span class="lb-detail-value">${valueHtml}</span>` +
    (sub ? `<span class="lb-detail-sub">${escapeHtml(sub)}</span>` : "") +
    `</div>`
  );
}

function buildLeaderboardDetailsHtml(entry) {
  if (!entry) return "";
  const points = leaderboardHistoryCache.get(entry.accountId) || [];
  const stats = leaderboardHistoryStats(points, entry.rank);
  const tiles = [leaderboardDetailTile("Current rank", `#${entry.rank}`)];
  if (stats) {
    tiles.push(
      leaderboardDetailTile("Best rank", `#${stats.best[1]}`, formatEpochDate(stats.best[0])),
      leaderboardDetailTile("Worst rank", `#${stats.worst[1]}`, formatEpochDate(stats.worst[0])),
      leaderboardDetailTile("24h change", leaderboardDeltaHtml(stats.change24h)),
      leaderboardDetailTile("7d change", leaderboardDeltaHtml(stats.change7d)),
      leaderboardDetailTile("First tracked", `#${stats.first[1]}`, formatEpochDate(stats.first[0]))
    );
  }
  const links = [];
  if (entry.fanslyHref) {
    const fanslyText = String(entry.creator?.fansly || entry.username || entry.name).toLowerCase();
    links.push(
      pillLink(entry.isLive ? "spice-pill is-live-fansly" : "spice-pill", entry.fanslyHref, `Fansly: ${fanslyText}`, "fansly", fanslyText)
    );
  }
  if (entry.creatorHref) {
    links.push(`<a class="lb-detail-link" href="${escapeHtml(entry.creatorHref)}">Creator page</a>`);
  }

  const historyFailed = leaderboardHistoryFailed.has(entry.accountId);
  const graphNote = !historyFailed && !leaderboardSelected.has(entry.accountId)
    ? `<p class="lb-detail-note">The graph is full (${LEADERBOARD_MAX_SELECTED} max) — remove a creator from it to compare this one.</p>`
    : "";

  let historyHtml = "";
  if (historyFailed) {
    historyHtml =
      `<p class="lb-detail-note load-error">Couldn't load rank history. ` +
      `<button type="button" class="load-retry-btn lb-retry-btn" data-account-id="${escapeHtml(entry.accountId)}">Retry</button></p>`;
  } else if (points.length > 1) {
    historyHtml = `<div class="lb-spark-wrap"><canvas class="lb-spark" aria-label="Rank history sparkline" role="img"></canvas></div>`;
  } else if (!stats) {
    historyHtml = '<p class="lb-detail-note">No rank history yet for this account.</p>';
  }

  return (
    `<div class="lb-details-grid">${tiles.join("")}</div>` +
    historyHtml +
    graphNote +
    (links.length ? `<div class="lb-detail-links">${links.join("")}</div>` : "")
  );
}


function drawLeaderboardSparkline(accountId) {
  const row = leaderboardRowEl(accountId);
  const canvas = row?.querySelector(".lb-spark");
  const points = leaderboardHistoryCache.get(accountId) || [];
  if (!canvas || points.length < 2) return;
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (!width || !height) return;
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  const g = canvas.getContext("2d");
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, width, height);

  const pad = 4;
  const minT = points[0][0];
  const maxT = points[points.length - 1][0];
  let minR = Infinity;
  let maxR = -Infinity;
  for (const [, r] of points) {
    minR = Math.min(minR, r);
    maxR = Math.max(maxR, r);
  }
  const x = (t) => pad + ((t - minT) / Math.max(1, maxT - minT)) * (width - pad * 2);
  const y = (r) => (maxR === minR ? height / 2 : pad + ((r - minR) / (maxR - minR)) * (height - pad * 2));
  const color = leaderboardSelected.has(accountId) ? leaderboardColorFor(accountId) : "#7cc4fb";

  g.beginPath();
  points.forEach(([t, r], i) => (i === 0 ? g.moveTo(x(t), y(r)) : g.lineTo(x(t), y(r))));
  g.strokeStyle = color;
  g.lineWidth = 1.75;
  g.lineJoin = "round";
  g.stroke();

  g.lineTo(x(maxT), height);
  g.lineTo(x(minT), height);
  g.closePath();
  const fill = g.createLinearGradient(0, 0, 0, height);
  fill.addColorStop(0, `${color}55`);
  fill.addColorStop(1, `${color}00`);
  g.fillStyle = fill;
  g.fill();

  const [lastT, lastR] = points[points.length - 1];
  g.beginPath();
  g.arc(x(lastT), y(lastR), 3, 0, Math.PI * 2);
  g.fillStyle = color;
  g.fill();
}





async function expandLeaderboardAccounts(entries) {
  const toAdd = entries.filter((e) => !leaderboardExpanded.has(e.accountId) && !leaderboardLoading.has(e.accountId));
  if (toAdd.length === 0) return;
  toAdd.forEach((e) => {
    leaderboardLoading.add(e.accountId);
    updateLeaderboardRowState(e.accountId);
  });
  await Promise.all(toAdd.map((e) => ensureLeaderboardHistory(e.accountId)));
  for (const entry of toAdd) {
    if (!leaderboardLoading.delete(entry.accountId)) continue; 
    leaderboardExpanded.add(entry.accountId);
    if (!leaderboardHistoryFailed.has(entry.accountId) && leaderboardSelected.size < LEADERBOARD_MAX_SELECTED) {
      leaderboardSelected.set(entry.accountId, leaderboardEntryById(entry.accountId) || entry);
      assignLeaderboardColor(entry.accountId);
    }
    updateLeaderboardRowState(entry.accountId);
  }
  renderLeaderboardLegend();
  renderLeaderboardGraph();
}

function retryLeaderboardHistory(accountId) {
  const entry = leaderboardEntryById(accountId);
  if (!entry || leaderboardLoading.has(accountId)) return;
  leaderboardExpanded.delete(accountId);
  expandLeaderboardAccounts([entry]);
}

function collapseLeaderboardAccount(accountId) {
  leaderboardExpanded.delete(accountId);
  leaderboardSelected.delete(accountId);
  leaderboardColors.delete(accountId);
  if (leaderboardHighlightId === accountId) leaderboardHighlightId = null;
  updateLeaderboardRowState(accountId);
  renderLeaderboardLegend();
  renderLeaderboardGraph();
}

async function toggleLeaderboardAccount(accountId) {
  if (leaderboardLoading.has(accountId)) return; 
  if (leaderboardExpanded.has(accountId)) {
    collapseLeaderboardAccount(accountId);
    return;
  }
  const entry = leaderboardEntryById(accountId);
  if (entry) await expandLeaderboardAccounts([entry]);
}




async function selectTopRankedLeaderboardEntries() {
  const indexed = leaderboardEntries.filter((e) => e.isIndexed);
  const rest = leaderboardEntries.filter((e) => !e.isIndexed);
  await expandLeaderboardAccounts(indexed.concat(rest).slice(0, LEADERBOARD_INITIAL_TOP_COUNT));
}

function clearLeaderboardSelection() {
  const ids = Array.from(leaderboardExpanded).concat(Array.from(leaderboardLoading));
  leaderboardExpanded.clear();
  leaderboardLoading.clear();
  leaderboardSelected.clear();
  leaderboardColors.clear();
  leaderboardHighlightId = null;
  ids.forEach(updateLeaderboardRowState);
  renderLeaderboardLegend();
  renderLeaderboardGraph();
}

function sortedLeaderboardSelection() {
  return Array.from(leaderboardSelected.values()).sort((a, b) => a.rank - b.rank);
}

function renderLeaderboardLegend() {
  leaderboardDom.legend.innerHTML = sortedLeaderboardSelection()
    .map((entry) => {
      const id = escapeHtml(entry.accountId);
      const isDimmed = leaderboardHighlightId && leaderboardHighlightId !== entry.accountId;
      const isFocused = leaderboardHighlightId === entry.accountId;
      return (
        `<span class="lb-legend-item${isDimmed ? " is-dimmed" : ""}${isFocused ? " is-focused" : ""}" data-account-id="${id}" title="Click to focus this line" style="--chip-color:${leaderboardColorFor(
          entry.accountId
        )}">` +
        leaderboardAvatarHtml(entry, "lb-avatar-sm") +
        `<span class="lb-legend-name">${escapeHtml(entry.name)}</span>` +
        `<span class="lb-legend-rank">#${entry.rank}</span>` +
        `<button type="button" class="lb-legend-remove" data-account-id="${id}" aria-label="Remove ${escapeHtml(
          entry.name
        )} from graph">×</button>` +
        `</span>`
      );
    })
    .join("");
  leaderboardDom.legend.querySelectorAll(".avatar-img").forEach((img) => {
    if (img.complete && img.naturalWidth) img.classList.add("is-loaded");
    else {
      img.addEventListener("load", () => img.classList.add("is-loaded"), { once: true });
      img.addEventListener("error", () => img.remove(), { once: true });
    }
  });
}


function setLeaderboardHighlight(accountId) {
  if (leaderboardHighlightId === accountId) return;
  leaderboardHighlightId = accountId;
  leaderboardDom.legend.querySelectorAll(".lb-legend-item").forEach((chip) => {
    chip.classList.toggle("is-dimmed", Boolean(accountId) && chip.dataset.accountId !== accountId);
    chip.classList.toggle("is-focused", chip.dataset.accountId === accountId);
  });
  if (!leaderboardChart) return;
  applyLeaderboardDatasetStyles(leaderboardChart.data.datasets);
  leaderboardChart.update("none");
}

function applyLeaderboardDatasetStyles(datasets) {
  for (const ds of datasets) {
    const dimmed = leaderboardHighlightId && leaderboardHighlightId !== ds.accountId;
    const isHighlighted = leaderboardHighlightId === ds.accountId;
    ds.borderColor = dimmed ? `${ds.baseColor}33` : ds.baseColor;
    ds.backgroundColor = ds.borderColor;
    ds.borderWidth = isHighlighted ? 3 : 2;
    ds.order = isHighlighted ? -1 : 0;
  }
}

function leaderboardAvatarImage(src) {
  if (!src) return null;
  let img = leaderboardAvatarImages.get(src);
  if (!img) {
    img = new Image();
    img.decoding = "async";
    img.addEventListener("load", () => leaderboardChart?.draw());
    img.src = `/${src}`;
    leaderboardAvatarImages.set(src, img);
  }
  return img.complete && img.naturalWidth ? img : null;
}


const leaderboardEndpointPlugin = {
  id: "lbEndpointAvatars",
  afterDatasetsDraw(chart) {
    const { ctx: g, chartArea } = chart;
    const r = LEADERBOARD_ENDPOINT_RADIUS;
    const items = chart.data.datasets
      .map((ds, i) => ({ ds, meta: chart.getDatasetMeta(i) }))
      .filter(({ meta }) => meta.data.length > 0)
      .sort((a, b) => (a.ds.accountId === leaderboardHighlightId) - (b.ds.accountId === leaderboardHighlightId));
    for (const { ds, meta } of items) {
      const point = meta.data[meta.data.length - 1];
      if (point.x < chartArea.left - 1) continue;
      const { x, y } = point;
      const entry = ds.entry;
      g.save();
      g.globalAlpha = leaderboardHighlightId && leaderboardHighlightId !== ds.accountId ? 0.25 : 1;
      g.beginPath();
      g.arc(x, y, r + 2, 0, Math.PI * 2);
      g.fillStyle = ds.baseColor;
      g.fill();
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.closePath();
      g.fillStyle = `hsl(${entry.hue} 45% 32%)`;
      g.fill();
      const img = leaderboardAvatarImage(entry.avatarSrc);
      if (img) {
        g.clip();
        g.drawImage(img, x - r, y - r, r * 2, r * 2);
      } else {
        g.fillStyle = "#f3e9f0";
        g.font = `700 ${Math.round(r * 1.05)}px ${Chart.defaults.font.family}`;
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillText(entry.initials, x, y + 1);
      }
      g.restore();
    }
  },
};

function leaderboardLogAxisBottom(worstRank) {
  return LEADERBOARD_LOG_BOTTOMS.find((b) => worstRank <= b) || 500;
}

function leaderboardLogTicksFn(bottom) {
  return (axis) => {
    axis.ticks = LEADERBOARD_LOG_TICKS.filter((v) => v <= bottom).map((value) => ({ value }));
  };
}

function createLeaderboardChart(canvas, datasets, bottom) {
  ensureChartDefaults();
  const options = rankChartOptions(bottom, 1);
  options.layout = { padding: { top: LEADERBOARD_ENDPOINT_RADIUS + 4, right: LEADERBOARD_ENDPOINT_RADIUS + 6, bottom: 4 } };
  options.scales.y = {
    type: "logarithmic",
    reverse: true,
    min: 1,
    max: bottom,
    afterBuildTicks: leaderboardLogTicksFn(bottom),
    ticks: { color: CHART_AXIS_TEXT_COLOR, callback: (v) => `#${v}` },
    grid: { color: CHART_GRID_COLOR },
  };
  
  options.scales.x.ticks.callback = function (v) {
    return this.max - this.min <= 1.5 * LEADERBOARD_RANGES.day ? formatEpochTime(v) : formatEpochDate(v);
  };
  options.scales.x.ticks.maxRotation = 0;
  options.scales.x.ticks.autoSkipPadding = 16;
  
  options.plugins.tooltip = { enabled: false };
  options.events = [];
  return new Chart(canvas, {
    type: "line",
    data: { datasets },
    options,
    plugins: [leaderboardEndpointPlugin],
  });
}

function renderLeaderboardGraph() {
  const graphRoot = leaderboardDom.graph;
  graphRoot.removeAttribute("data-loading");
  const series = sortedLeaderboardSelection().map((entry) => ({
    entry,
    points: (leaderboardHistoryCache.get(entry.accountId) || []).map(([ts, rank]) => ({ x: ts, y: rank })),
  }));

  if (series.length === 0) {
    destroyLeaderboardChart();
    graphRoot.innerHTML = '<p class="leaderboard-empty-message">Select creators below to graph their rank over time.</p>';
    return;
  }

  const seriesWithPoints = series.filter((s) => s.points.length > 0);
  if (seriesWithPoints.length === 0) {
    destroyLeaderboardChart();
    graphRoot.innerHTML = '<p class="leaderboard-empty-message">No history data yet for the selected accounts.</p>';
    return;
  }

  let canvas = graphRoot.querySelector(".leaderboard-graph-canvas");
  if (!canvas) {
    graphRoot.innerHTML = '<canvas class="leaderboard-graph-canvas"></canvas>';
    canvas = graphRoot.querySelector(".leaderboard-graph-canvas");
  }

  
  const latestTs = Math.max(...seriesWithPoints.map((s) => s.points[s.points.length - 1].x));
  const rangeMs = LEADERBOARD_RANGES[leaderboardRange];
  const xMin = rangeMs ? latestTs - rangeMs : undefined;
  let worstRank = 1;
  for (const s of seriesWithPoints) {
    s.points.forEach((p, i) => {
      const next = s.points[i + 1];
      
      if (xMin === undefined || p.x >= xMin || (next && next.x > xMin)) worstRank = Math.max(worstRank, p.y);
    });
  }
  const bottom = leaderboardLogAxisBottom(worstRank);

  const datasets = seriesWithPoints.map((s) => ({
    label: s.entry.name,
    data: s.points,
    accountId: s.entry.accountId,
    entry: s.entry,
    baseColor: leaderboardColorFor(s.entry.accountId),
  }));
  applyLeaderboardDatasetStyles(datasets);

  if (!leaderboardChart) {
    leaderboardChart = createLeaderboardChart(canvas, datasets, bottom);
  } else {
    leaderboardChart.data.datasets = datasets;
    leaderboardChart.options.scales.y.max = bottom;
    leaderboardChart.options.scales.y.afterBuildTicks = leaderboardLogTicksFn(bottom);
  }
  leaderboardChart.options.scales.x.min = xMin;
  leaderboardChart.update();
}

function destroyLeaderboardChart() {
  if (leaderboardChart) {
    leaderboardChart.destroy();
    leaderboardChart = null;
  }
}

window.initLeaderboard = initLeaderboardPage;
})();
