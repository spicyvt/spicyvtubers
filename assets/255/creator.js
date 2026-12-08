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




const EPOCH_DATE_FORMAT = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" });
const EPOCH_TIME_FORMAT = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit" });

function formatEpoch(format, ms) {
  try {
    return format.format(ms);
  } catch {
    return "—";
  }
}

function formatEpochDate(ms) {
  return formatEpoch(EPOCH_DATE_FORMAT, ms);
}

function formatEpochTime(ms) {
  return formatEpoch(EPOCH_TIME_FORMAT, ms);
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




function verticalGradientFill(color, topAlpha = "55") {
  return (context) => {
    const { ctx, chartArea } = context.chart;
    if (!chartArea) return `${color}00`;
    const gradient = ctx.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
    gradient.addColorStop(0, `${color}${topAlpha}`);
    gradient.addColorStop(1, `${color}00`);
    return gradient;
  };
}

function createRankLineChart(canvas, datasets, bottom, step) {
  ensureChartDefaults();
  return new Chart(canvas, { type: "line", data: { datasets }, options: rankChartOptions(bottom, step) });
}
const TOPCREATORS_DATA_URL = "https://cdn.spicyvtubers.com/fansly/data.json";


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
};

const DAY_MS = 24 * 60 * 60 * 1000;
const LAST_STREAMED_UNITS = [
  ["year", 365 * DAY_MS],
  ["month", 30 * DAY_MS],
  ["week", 7 * DAY_MS],
];
const LAST_STREAMED_DAYS = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
const LAST_STREAMED_RELATIVE = new Intl.RelativeTimeFormat(undefined, { numeric: "always" });
const LAST_STREAMED_DATE = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });


function formatLastStreamedRelative(ms) {
  const ago = Math.max(0, Date.now() - ms);
  for (const [unit, unitMs] of LAST_STREAMED_UNITS) {
    if (ago >= unitMs) return LAST_STREAMED_RELATIVE.format(-Math.floor(ago / unitMs), unit);
  }
  return LAST_STREAMED_DAYS.format(-Math.floor(ago / DAY_MS), "day");
}


function lastStreamedHtml(lastStartedAt, statsFetchedAt) {
  if (typeof lastStartedAt !== "number") return "—";
  try {
    let title = `Last stream started ${LAST_STREAMED_DATE.format(lastStartedAt)}`;
    if (typeof statsFetchedAt === "number") {
      title += ` · checked ${LAST_STREAMED_DATE.format(statsFetchedAt)}`;
    }
    return `<span title="${escapeHtml(title)}">${escapeHtml(formatLastStreamedRelative(lastStartedAt))}</span>`;
  } catch {
    return "—";
  }
}

function formatStatNumber(value) {
  return typeof value === "number" ? value.toLocaleString() : "—";
}

function optionalTimestamp(value) {
  return typeof value === "number" && value > 0 ? value : null;
}
const LEADERBOARD_RANGES = { day: 24 * 60 * 60 * 1000, week: 7 * 24 * 60 * 60 * 1000, month: null };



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
  let climbs = 0;
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    if (p[1] < best[1]) best = p;
    if (i > 0 && p[1] < points[i - 1][1]) climbs++;
  }
  const latestTs = points[points.length - 1][0];
  const change = (ms) => {
    const past = leaderboardRankAt(points, latestTs - ms);
    return past === null ? null : past - currentRank;
  };
  return {
    best,
    climbs,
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


function leaderboardDetailTilesHtml(points, currentRank, currentLabel = "Current rank") {
  const stats = leaderboardHistoryStats(points, currentRank);
  const tiles = [leaderboardDetailTile(currentLabel, `#${currentRank}`)];
  if (stats) {
    tiles.push(
      leaderboardDetailTile("Best rank", `#${stats.best[1]}`, formatEpochDate(stats.best[0])),
      leaderboardDetailTile("Climbs", String(stats.climbs), "times moved up"),
      leaderboardDetailTile("24h change", leaderboardDeltaHtml(stats.change24h)),
      leaderboardDetailTile("7d change", leaderboardDeltaHtml(stats.change7d)),
      leaderboardDetailTile("First tracked", `#${stats.first[1]}`, formatEpochDate(stats.first[0]))
    );
  }
  return { html: tiles.join(""), stats };
}


function drawRankEndpointMarker(g, { x, y, radius, color, hue, img, initials, alpha = 1 }) {
  g.save();
  g.globalAlpha = alpha;
  g.beginPath();
  g.arc(x, y, radius + 2, 0, Math.PI * 2);
  g.fillStyle = color;
  g.fill();
  g.beginPath();
  g.arc(x, y, radius, 0, Math.PI * 2);
  g.closePath();
  g.fillStyle = `hsl(${hue} 45% 32%)`;
  g.fill();
  if (img) {
    g.clip();
    g.drawImage(img, x - radius, y - radius, radius * 2, radius * 2);
  } else {
    g.fillStyle = "#f3e9f0";
    g.font = `700 ${Math.round(radius * 1.05)}px ${Chart.defaults.font.family}`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(initials, x, y + 1);
  }
  g.restore();
}
function initCreatorPage() {
  renderStats();
  initPageSearch();
  initFanslyPanel();
}



const FANSLY_PANEL_LINE_COLOR = CHART_LINE_COLOR;
const FANSLY_PANEL_ENDPOINT_RADIUS = 11;
const FANSLY_PANEL_RANGES = [
  ["day", "24h"],
  ["week", "7d"],
  ["month", "Month"],
];
const COMPACT_NUMBER_FORMAT = new Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 });








async function initFanslyPanel() {
  const fanslyId = document.body.dataset.fanslyId;
  const wrap = document.querySelector(".fansly-panel-wrap");
  if (!fanslyId || !wrap) return;
  const toggle = wrap.querySelector(".fansly-panel-toggle");
  const panel = wrap.querySelector(".fansly-panel");
  const teaser = wrap.querySelector(".fansly-panel-teaser");
  if (!toggle || !panel) return;

  const [statsList, months] = await Promise.all([loadTopCreatorsData(), loadLeaderboardMonths()]);
  const statsRow = (statsList || []).find((e) => e && String(e.id) === fanslyId) || null;
  const ranks = (await Promise.all(months.map((month) => fetchLeaderboardMonthRank(month, fanslyId)))).filter(Boolean);
  const stats = statsRow
    ? {
        followers: typeof statsRow.followers === "number" ? statsRow.followers : null,
        likes: typeof statsRow.likes === "number" ? statsRow.likes : null,
        lastStartedAt: optionalTimestamp(statsRow.lastStartedAt),
        statsFetchedAt: optionalTimestamp(statsRow.statsFetchedAt),
      }
    : null;
  if (!stats && ranks.length === 0) return;

  const state = {
    fanslyId,
    panel,
    stats,
    
    ranks: ranks.slice().reverse(),
    liveMonth: months[months.length - 1] || null,
    month: ranks.length ? ranks[ranks.length - 1].month : null,
    range: "month",
    history: new Map(), 
    historyFailed: new Set(),
    chart: null,
    built: false,
  };

  if (teaser) teaser.textContent = fanslyPanelTeaser(state);
  wrap.hidden = false;

  toggle.addEventListener("click", () => {
    const open = toggle.getAttribute("aria-expanded") !== "true";
    toggle.setAttribute("aria-expanded", String(open));
    wrap.classList.toggle("is-open", open);
    panel.hidden = !open;
    if (open && !state.built) {
      state.built = true;
      buildFanslyPanel(state);
    }
  });
}


async function fetchLeaderboardMonthRank(month, accountId) {
  try {
    const live = await fetchJson(`${leaderboardMonthUrl(month)}live.json?t=${Date.now()}`, { cache: "no-store" });
    const entry = Array.isArray(live) ? live.find((e) => e && String(e.accountId) === accountId) : null;
    const rank = Number(entry?.rank);
    return Number.isFinite(rank) && rank > 0 ? { month, rank } : null;
  } catch {
    return null;
  }
}


function fanslyPanelTeaser(state) {
  const parts = [];
  if (state.stats?.followers !== null && state.stats?.followers !== undefined) {
    parts.push(`${COMPACT_NUMBER_FORMAT.format(state.stats.followers)} followers`);
  }
  if (state.ranks.length) {
    const latest = state.ranks[0];
    parts.push(`#${latest.rank} in ${leaderboardMonthLabel(latest.month)}`);
  }
  return parts.join(" · ");
}

function fanslyRankForMonth(state, month) {
  return state.ranks.find((r) => r.month === month)?.rank ?? null;
}

function buildFanslyPanel(state) {
  const { panel, stats } = state;
  let html = "";
  if (stats) {
    const checked = stats.statsFetchedAt ? `Checked ${formatEpochDate(stats.statsFetchedAt)}` : "";
    html +=
      `<div class="lb-details-grid fansly-panel-stats">` +
      leaderboardDetailTile("Followers", escapeHtml(formatStatNumber(stats.followers))) +
      leaderboardDetailTile("Likes", escapeHtml(formatStatNumber(stats.likes))) +
      leaderboardDetailTile("Last streamed", lastStreamedHtml(stats.lastStartedAt, stats.statsFetchedAt), checked) +
      `</div>`;
  }
  if (state.ranks.length) {
    const monthPills = state.ranks
      .map(
        (r) =>
          `<button type="button" class="fansly-month-btn${r.month === state.month ? " is-active" : ""}" data-month="${escapeHtml(r.month)}">` +
          `${escapeHtml(leaderboardMonthLabel(r.month))} · #${r.rank}</button>`
      )
      .join("");
    const rangeBtns = FANSLY_PANEL_RANGES.map(
      ([key, label]) =>
        `<button type="button" class="fansly-month-btn${key === state.range ? " is-active" : ""}" data-range="${key}">${label}</button>`
    ).join("");
    html +=
      `<div class="fansly-rank-section">` +
      `<div class="fansly-rank-header"><h2 class="fansly-rank-title">Leaderboard rank</h2>` +
      `<a class="fansly-rank-link" href="${BASE_URL}leaderboard/">Full leaderboard</a></div>` +
      `<div class="fansly-rank-toolbar">` +
      `<div class="fansly-range-pills" role="group" aria-label="Graph range">${rangeBtns}</div>` +
      `<div class="fansly-month-pills" role="group" aria-label="Leaderboard month">${monthPills}</div>` +
      `</div>` +
      `<div class="chart-wrap fansly-chart-wrap"></div>` +
      `<div class="lb-details-grid fansly-rank-tiles"></div>` +
      `</div>`;
  }
  panel.innerHTML = html;
  if (!state.ranks.length) return;

  panel.querySelector(".fansly-month-pills").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-month]");
    if (!btn || btn.dataset.month === state.month) return;
    state.month = btn.dataset.month;
    setActivePill(btn);
    updateFanslyMonthLink(state);
    renderFanslyRankMonth(state);
  });
  panel.querySelector(".fansly-range-pills").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-range]");
    if (!btn || btn.dataset.range === state.range) return;
    state.range = btn.dataset.range;
    setActivePill(btn);
    renderFanslyRankChart(state);
  });
  panel.querySelector(".fansly-chart-wrap").addEventListener("click", (e) => {
    if (!e.target.closest(".load-retry-btn")) return;
    state.historyFailed.delete(state.month);
    renderFanslyRankMonth(state);
  });
  updateFanslyMonthLink(state);
  renderFanslyRankMonth(state);
}

function setActivePill(btn) {
  btn.parentElement.querySelectorAll("button").forEach((b) => b.classList.toggle("is-active", b === btn));
}

function updateFanslyMonthLink(state) {
  const link = state.panel.querySelector(".fansly-rank-link");
  if (link) link.href = `${BASE_URL}leaderboard/?month=${encodeURIComponent(state.month)}`;
}


async function loadFanslyMonthHistory(state, month) {
  if (state.history.has(month)) return state.history.get(month);
  try {
    const url = `${leaderboardMonthUrl(month)}${encodeURIComponent(state.fanslyId)}.json?t=${Date.now()}`;
    const data = await fetchJson(url, { cache: "no-store" });
    const points = (Array.isArray(data) ? data : [])
      .filter((p) => Array.isArray(p) && typeof p[0] === "number" && typeof p[1] === "number")
      .sort((a, b) => a[0] - b[0]);
    state.history.set(month, points);
    return points;
  } catch (err) {
    console.error(`Failed to load ${month} rank history:`, err);
    state.historyFailed.add(month);
    return null;
  }
}

async function renderFanslyRankMonth(state) {
  const month = state.month;
  const chartWrap = state.panel.querySelector(".fansly-chart-wrap");
  const tilesWrap = state.panel.querySelector(".fansly-rank-tiles");
  if (!state.history.has(month)) {
    destroyFanslyChart(state);
    chartWrap.innerHTML = '<p class="fansly-chart-message" data-loading>Loading rank history…</p>';
    tilesWrap.innerHTML = "";
    await loadFanslyMonthHistory(state, month);
    if (state.month !== month) return; 
  }
  const rank = fanslyRankForMonth(state, month);
  const points = state.history.get(month) || [];
  const label = month === state.liveMonth ? "Current rank" : "Final rank";
  tilesWrap.innerHTML = rank !== null ? leaderboardDetailTilesHtml(points, rank, label).html : "";
  if (state.historyFailed.has(month)) {
    destroyFanslyChart(state);
    chartWrap.innerHTML =
      `<p class="fansly-chart-message load-error">Couldn't load rank history. ` +
      `<button type="button" class="load-retry-btn">Retry</button></p>`;
    return;
  }
  renderFanslyRankChart(state);
}


function renderFanslyRankChart(state) {
  const chartWrap = state.panel.querySelector(".fansly-chart-wrap");
  const points = (state.history.get(state.month) || []).map(([x, y]) => ({ x, y }));
  if (points.length === 0) {
    destroyFanslyChart(state);
    chartWrap.innerHTML = '<p class="fansly-chart-message">No rank history yet for this month.</p>';
    return;
  }

  const latestTs = points[points.length - 1].x;
  const rangeMs = LEADERBOARD_RANGES[state.range];
  const xMin = rangeMs ? latestTs - rangeMs : undefined;
  let worstRank = 1;
  points.forEach((p, i) => {
    const next = points[i + 1];
    
    if (xMin === undefined || p.x >= xMin || (next && next.x > xMin)) worstRank = Math.max(worstRank, p.y);
  });
  const { bottom, step } = computeRankAxisBounds(worstRank);

  if (!state.chart) {
    chartWrap.innerHTML = '<canvas class="fansly-graph-canvas" aria-label="Fansly leaderboard rank over time" role="img"></canvas>';
    state.chart = createFanslyRankChart(chartWrap.querySelector("canvas"), points, bottom, step);
  } else {
    state.chart.data.datasets[0].data = points;
    state.chart.options.scales.y.max = bottom;
    state.chart.options.scales.y.afterBuildTicks = rankAxisTicksFn(step);
  }
  state.chart.options.scales.x.min = xMin;
  state.chart.update();
}

function destroyFanslyChart(state) {
  if (state.chart) {
    state.chart.destroy();
    state.chart = null;
  }
}

function createFanslyRankChart(canvas, points, bottom, step) {
  ensureChartDefaults();
  const color = FANSLY_PANEL_LINE_COLOR;
  const options = rankChartOptions(bottom, step);
  const r = FANSLY_PANEL_ENDPOINT_RADIUS;
  options.layout = { padding: { top: r + 4, right: r + 6, bottom: 4 } };
  options.scales.y.ticks.callback = (v) => `#${v}`;
  
  options.scales.x.ticks.callback = function (v) {
    return this.max - this.min <= 1.5 * LEADERBOARD_RANGES.day ? formatEpochTime(v) : formatEpochDate(v);
  };
  options.scales.x.ticks.maxRotation = 0;
  options.scales.x.ticks.autoSkipPadding = 16;

  const marker = fanslyEndpointMarker(() => chart.draw());
  const chart = new Chart(canvas, {
    type: "line",
    data: {
      datasets: [
        {
          data: points,
          borderColor: color,
          backgroundColor: verticalGradientFill(color),
          pointBackgroundColor: color,
          pointHoverBackgroundColor: color,
          fill: "start",
        },
      ],
    },
    options,
    plugins: [
      {
        id: "fanslyEndpointAvatar",
        afterDatasetsDraw(c) {
          const meta = c.getDatasetMeta(0);
          const point = meta.data[meta.data.length - 1];
          if (!point || point.x < c.chartArea.left - 1) return;
          drawRankEndpointMarker(c.ctx, { x: point.x, y: point.y, radius: r, color, ...marker() });
        },
      },
    ],
  });
  return chart;
}



function fanslyEndpointMarker(onImageLoad) {
  const src = document.querySelector(".creator-profile .avatar-img")?.getAttribute("src");
  const name = document.querySelector(".creator-profile .channel-name")?.textContent || "";
  const letters = name.replace(/[^\p{L}\p{N}]/gu, "");
  const initials = letters ? Array.from(letters)[0].toUpperCase() : "?";
  let img = null;
  if (src) {
    img = new Image();
    img.decoding = "async";
    img.addEventListener("load", onImageLoad, { once: true });
    img.src = src;
  }
  return () => ({ hue: 200, initials, img: img && img.complete && img.naturalWidth ? img : null });
}

window.initCreatorPage = initCreatorPage;
})();
