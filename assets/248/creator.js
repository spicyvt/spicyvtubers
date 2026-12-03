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
function initCreatorPage() {
  renderStats();
  initPageSearch();
  initStreamTabs();
  initFanslyGraphs();
  initStreamHistory();
  applyCreatorPageLiveStatus();
  onReturnAfterAway(applyCreatorPageLiveStatus);
}





async function applyCreatorPageLiveStatus() {
  const slug = document.body.dataset.slug;
  if (!slug) return;
  const liveLoginsByPlatform = await refreshAllLiveLogins();
  LIVE_STATUS_PLATFORMS.forEach((platform) => {
    const logins = liveLoginsByPlatform[platform.key];
    if (!logins) return;
    const pill = document.querySelector(`.spice-handles .spice-pill[data-icon="${platform.key}"]`);
    if (pill) pill.classList.toggle(`is-live-${platform.key}`, logins.has(slug));
  });
}



function initStreamTabs() {
  const tabsWrap = document.querySelector(".stream-main-tabs");
  if (!tabsWrap) return;

  tabsWrap.addEventListener("click", (e) => {
    const btn = e.target.closest(".stream-tab-btn");
    if (!btn || btn.classList.contains("is-active")) return;

    const tab = btn.dataset.tab;
    tabsWrap.querySelectorAll(".stream-tab-btn").forEach((b) => {
      b.classList.toggle("is-active", b === btn);
    });
    document.querySelectorAll(".stream-tab-panel").forEach((panel) => {
      panel.classList.toggle("is-active", panel.dataset.tab === tab);
    });
  });
}







async function initFanslyGraphs() {
  const fanslyId = document.body.dataset.fanslyId;
  const tabBtn = document.querySelector('.stream-tab-btn[data-tab="leaderboard"]');
  const panel = document.querySelector('.stream-tab-panel[data-tab="leaderboard"]');
  if (!fanslyId || !tabBtn || !panel) return;
  const pillsWrap = panel.querySelector(".fansly-month-pills");
  const canvas = panel.querySelector(".fansly-graph-canvas");
  const statsWrap = panel.querySelector(".fansly-stats-wrap");
  if (!pillsWrap || !canvas || !statsWrap) return;

  const months = await loadLeaderboardMonths();
  const results = await Promise.all(months.map((month) => fetchLeaderboardMonthEntry(month, fanslyId)));
  const found = results.filter(Boolean);
  if (found.length === 0) return;

  
  statsWrap.innerHTML = buildFanslyStatsHtml(found.flatMap((r) => r.points));

  const newestFirst = found.slice().reverse();
  const pointsByMonth = new Map(newestFirst.map((r) => [r.month, r.points]));
  pillsWrap.innerHTML = newestFirst
    .map(
      (r, i) =>
        `<button type="button" class="fansly-month-btn${i === 0 ? " is-active" : ""}" data-month="${escapeHtml(r.month)}">` +
        `${escapeHtml(leaderboardMonthLabel(r.month))} · ${escapeHtml(ordinalSuffix(r.rank))}</button>`
    )
    .join("");

  revealLeaderboardTab(tabBtn, panel);

  let chart = null;
  const applyMonth = (month) => {
    const points = pointsByMonth.get(month) || [];
    const worstRank = points.reduce((w, p) => Math.max(w, p.y), 1);
    const { bottom, step } = computeRankAxisBounds(worstRank);
    if (!chart) {
      chart = createRankLineChart(canvas, [{ data: points, borderColor: CHART_LINE_COLOR, backgroundColor: CHART_LINE_COLOR }], bottom, step);
      return;
    }
    chart.data.datasets[0].data = points;
    chart.options.scales.y.max = bottom;
    chart.options.scales.y.afterBuildTicks = rankAxisTicksFn(step);
    chart.update();
  };

  applyMonth(newestFirst[0].month);

  pillsWrap.addEventListener("click", (e) => {
    const btn = e.target.closest(".fansly-month-btn");
    if (!btn || btn.classList.contains("is-active")) return;
    pillsWrap.querySelectorAll(".fansly-month-btn").forEach((b) => {
      b.classList.toggle("is-active", b === btn);
    });
    applyMonth(btn.dataset.month);
  });
}


async function fetchLeaderboardMonthEntry(month, accountId) {
  try {
    const base = leaderboardMonthUrl(month);
    const live = await fetchJson(`${base}live.json?t=${Date.now()}`, { cache: "no-store" });
    const entry = Array.isArray(live) ? live.find((e) => e && String(e.accountId) === accountId) : null;
    if (!entry) return null;

    const history = await fetchJson(`${base}${encodeURIComponent(accountId)}.json?t=${Date.now()}`, { cache: "no-store" });
    const points = (Array.isArray(history) ? history : [])
      .filter((p) => Array.isArray(p) && typeof p[0] === "number" && typeof p[1] === "number")
      .map(([x, y]) => ({ x, y }));
    if (points.length === 0) return null;
    return { month, rank: Number(entry.rank), points };
  } catch (err) {
    return null;
  }
}



function revealLeaderboardTab(tabBtn, panel) {
  tabBtn.hidden = false;
  const section = tabBtn.closest(".creator-stream-tabs");
  if (!document.querySelector(".stream-tab-btn.is-active")) {
    tabBtn.classList.add("is-active");
    panel.classList.add("is-active");
  }
  if (section) section.hidden = false;
}

function ordinalSuffix(n) {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  return n + ({ 1: "st", 2: "nd", 3: "rd" }[n % 10] || "th");
}



function buildFanslyStatsHtml(points) {
  if (points.length === 0) return "";
  let highestRank = points[0].y;
  let largestIncrease = 0;
  let totalIncreases = 1;
  for (let i = 1; i < points.length; i++) {
    highestRank = Math.min(highestRank, points[i].y);
    const delta = points[i - 1].y - points[i].y;
    if (delta > 0) {
      totalIncreases++;
      largestIncrease = Math.max(largestIncrease, delta);
    }
  }
  return `<div class="fansly-stats">
    <span class="fansly-stat"><span class="fansly-stat-label">Highest Rank:</span> ${escapeHtml(ordinalSuffix(highestRank))}</span>
    <span class="fansly-stat"><span class="fansly-stat-label">Largest Gain:</span> ${largestIncrease}</span>
    <span class="fansly-stat"><span class="fansly-stat-label">Total Gains:</span> ${totalIncreases}</span>
  </div>`;
}





const STREAM_HISTORY_PLATFORMS = {
  fansly: { cdnBase: "https://cdn.spicyvtubers.com/fansly/streams/" },
  rplay: { cdnBase: "https://cdn.spicyvtubers.com/rplay/streams/" },
};
const MAX_STREAM_DURATION_MS = 24 * 60 * 60 * 1000;
const RECENT_FETCH_WINDOW_MS = 60 * 60 * 1000;
const THREE_MONTHS_MS = 90 * 24 * 60 * 60 * 1000;
const MIN_STREAMS_FOR_OVERVIEW_GRAPH = 3;
const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const ENABLE_STREAM_OVERVIEW_GRAPH = true;

function formatStreamDuration(ms) {
  if (typeof ms !== "number" || ms < 0) return "—";
  const totalMinutes = Math.round(ms / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`;
}

function formatStreamMonthHeader(ms) {
  if (typeof ms !== "number") return "Unknown";
  return new Date(ms).toLocaleDateString(undefined, { month: "long", year: "numeric" });
}


function streamMonthKey(ms) {
  if (typeof ms !== "number") return "unknown";
  const d = new Date(ms);
  return `${d.getFullYear()}-${d.getMonth()}`;
}


function computeStreamDurationMs(stream) {
  return typeof stream.startedAt === "number" && typeof stream.lastFetchedAt === "number"
    ? stream.lastFetchedAt - stream.startedAt
    : null;
}


function getValidStreamDurationHours(stream) {
  const durationMs = computeStreamDurationMs(stream);
  if (durationMs === null || durationMs > MAX_STREAM_DURATION_MS) return null;
  return durationMs / 3600000;
}







function computeStreamStats(streams) {
  let totalHours = 0;
  let avgWeightHours = 0;
  let weightedViewerHours = 0;
  let peak = 0;
  for (const stream of streams) {
    const hours = getValidStreamDurationHours(stream);
    if (hours !== null) {
      totalHours += hours;
      if (typeof stream.avgViewers === "number" && stream.avgViewers > 0) {
        avgWeightHours += hours;
        weightedViewerHours += stream.avgViewers * hours;
      }
    }
    if (typeof stream.maxViewers === "number" && stream.maxViewers > peak) peak = stream.maxViewers;
  }
  return {
    streamCount: streams.length,
    totalHours,
    avgViewers: avgWeightHours > 0 ? Math.round(weightedViewerHours / avgWeightHours) : null,
    peak,
  };
}


function buildStreamSummaryPeriodHtml(title, streams, period, isActive, isSelectable) {
  const titleInner = isSelectable
    ? `<button type="button" class="stream-summary-toggle">${escapeHtml(title)}</button>`
    : escapeHtml(title);
  const titleHtml = `<h4 class="stream-summary-period-title">${titleInner}</h4>`;
  const cardClass = `stream-summary-period${isSelectable ? " is-selectable" : ""}${isActive ? " is-active" : ""}`;
  if (streams.length === 0) {
    return `<div class="${cardClass}" data-period="${period}">${titleHtml}<p class="stream-empty-message">No streams yet.</p></div>`;
  }
  const stats = computeStreamStats(streams);
  const hours = stats.totalHours > 0 ? `${stats.totalHours.toFixed(1)}h` : "—";
  const avg = stats.avgViewers !== null ? String(stats.avgViewers) : "—";
  const peak = stats.peak > 0 ? String(stats.peak) : "—";
  return `<div class="${cardClass}" data-period="${period}">${titleHtml}<div class="fansly-stats">
    <span class="fansly-stat"><span class="fansly-stat-label">Hours Streamed:</span> ${hours}</span>
    <span class="fansly-stat"><span class="fansly-stat-label">Peak Viewers:</span> ${peak}</span>
    <span class="fansly-stat"><span class="fansly-stat-label">Avg Viewers:</span> ${avg}</span>
  </div>${buildStreamWeekdayRowHtml(streams)}</div>`;
}

function filterLastThreeMonths(streams) {
  const cutoff = Date.now() - THREE_MONTHS_MS;
  return streams.filter((s) => typeof s.startedAt === "number" && s.startedAt >= cutoff);
}


function buildStreamSummaryHtml(streams, lastThreeMonths, activePeriod) {
  
  
  
  if (lastThreeMonths.length === streams.length) {
    return `<div class="stream-summary">${buildStreamSummaryPeriodHtml("Last 3 Months", streams, "recent", false, false)}</div>`;
  }
  const selectable = lastThreeMonths.length > 0;
  return `<div class="stream-summary">${buildStreamSummaryPeriodHtml("Last 3 Months", lastThreeMonths, "recent", activePeriod === "recent", selectable)}${buildStreamSummaryPeriodHtml("All Time", streams, "all", activePeriod === "all", selectable)}</div>`;
}



function computeWeekdayStreamStats(streams) {
  const buckets = Array.from({ length: 7 }, () => []);
  for (const stream of streams) {
    if (typeof stream.startedAt !== "number") continue;
    buckets[new Date(stream.startedAt).getDay()].push(stream);
  }
  return buckets.map(computeStreamStats);
}



function buildStreamWeekdayRowHtml(streams) {
  const dayStats = computeWeekdayStreamStats(streams);
  const maxPeak = Math.max(1, ...dayStats.map((d) => d.peak));
  const cellsHtml = dayStats
    .map((stats, dow) => {
      const avgText = stats.avgViewers !== null ? String(stats.avgViewers) : "—";
      const peakText = stats.peak > 0 ? String(stats.peak) : "—";
      const intensity = stats.peak > 0 ? (stats.peak / maxPeak).toFixed(3) : 0;
      const title = `${WEEKDAY_LABELS[dow]}: peak ${peakText}, avg ${avgText}`;
      return `<div class="stream-weekday-cell" style="--intensity:${intensity}" title="${escapeHtml(title)}">
        <span class="stream-weekday-day">${WEEKDAY_LABELS[dow]}</span>
        <span class="stream-weekday-peak">${peakText}</span>
        <span class="stream-weekday-avg">${avgText}</span>
      </div>`;
    })
    .join("");
  return `<div class="stream-weekday-row">${cellsHtml}</div>`;
}










function renderStreamOverviewGraph(container, streams, initialStreams, onBarClick) {
  const hasPeak = (s) => typeof s.maxViewers === "number" && s.maxViewers > 0;
  const toChronological = (list) =>
    list.filter((s) => typeof s.startedAt === "number" && hasPeak(s)).sort((a, b) => a.startedAt - b.startedAt);
  if (toChronological(streams).length < MIN_STREAMS_FOR_OVERVIEW_GRAPH) return null;

  ensureChartDefaults();
  const wrap = document.createElement("div");
  wrap.className = "chart-wrap";
  const canvas = document.createElement("canvas");
  wrap.appendChild(canvas);
  container.appendChild(wrap);

  let chronological = [];
  let peakValues = [];
  const labels = [];
  const avgValues = [];
  const peakRemainderValues = [];
  
  const loadSeries = (list) => {
    chronological = toChronological(list);
    peakValues = chronological.map((s) => s.maxViewers);
    labels.length = avgValues.length = peakRemainderValues.length = 0;
    chronological.forEach((s, i) => {
      labels.push(formatEpochDate(s.startedAt));
      avgValues.push(typeof s.avgViewers === "number" && s.avgViewers > 0 ? s.avgViewers : 0);
      peakRemainderValues.push(Math.max(0, peakValues[i] - avgValues[i]));
    });
  };
  loadSeries(initialStreams);

  const chart = new Chart(canvas, {
    type: "bar",
    data: {
      labels,
      datasets: [
        { label: "Avg Viewers", data: avgValues, backgroundColor: CHART_LINE_COLOR, stack: "viewers" },
        { label: "Peak Viewers", data: peakRemainderValues, backgroundColor: "#045a8a", stack: "viewers" },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      interaction: { mode: "index", intersect: false },
      onClick: (event, _elements, c) => {
        const hit = c.getElementsAtEventForMode(event, "nearest", { intersect: true }, true)[0];
        if (hit && chronological[hit.index]) onBarClick(chronological[hit.index]);
      },
      onHover: (event, _elements, c) => {
        const overBar = c.getElementsAtEventForMode(event, "nearest", { intersect: true }, true).length > 0;
        event.native.target.style.cursor = overBar ? "pointer" : "default";
      },
      scales: {
        x: {
          stacked: true,
          grid: { display: false },
          ticks: { color: CHART_AXIS_TEXT_COLOR, autoSkip: true, maxRotation: 0 },
        },
        y: {
          stacked: true,
          min: 0,
          ticks: { color: CHART_AXIS_TEXT_COLOR, precision: 0 },
          grid: { color: CHART_GRID_COLOR },
        },
      },
      plugins: {
        legend: { display: true, labels: { color: CHART_AXIS_TEXT_COLOR, boxWidth: 12, usePointStyle: true } },
        tooltip: {
          backgroundColor: "rgba(15, 10, 18, 0.92)",
          borderColor: "rgba(243, 233, 240, 0.15)",
          borderWidth: 1,
          padding: 8,
          callbacks: {
            title: (items) => items[0].label,
            label: (item) =>
              item.dataset.label === "Avg Viewers"
                ? `Avg: ${item.raw} viewers`
                : `Peak: ${peakValues[item.dataIndex]} viewers`,
          },
        },
      },
    },
  });

  return {
    setStreams(list) {
      loadSeries(list);
      chart.update();
    },
  };
}





function renderViewerGraph(container, viewerData) {
  ensureChartDefaults();
  const points = viewerData.map(([ts, count]) => ({ x: ts * 1000, y: count }));
  const maxCount = viewerData.reduce((m, [, count]) => Math.max(m, count), 1);
  const wrap = document.createElement("div");
  wrap.className = "chart-wrap chart-wrap--viewer";
  const canvas = document.createElement("canvas");
  wrap.appendChild(canvas);
  container.appendChild(wrap);

  return new Chart(canvas, {
    type: "line",
    data: {
      datasets: [{ data: points, borderColor: CHART_LINE_COLOR, backgroundColor: CHART_LINE_COLOR }],
    },
    options: {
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
          ticks: { color: CHART_AXIS_TEXT_COLOR, callback: (v) => formatEpochTime(v) },
        },
        y: {
          min: 0,
          suggestedMax: maxCount,
          ticks: { color: CHART_AXIS_TEXT_COLOR, precision: 0 },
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
            title: (items) => formatEpochTime(items[0].parsed.x),
            label: (item) => `${item.parsed.y} viewers`,
          },
        },
      },
    },
  });
}




function toggleStreamGraphRow(tbody, row, stream) {
  const existing = row.nextElementSibling;
  if (existing && existing.classList.contains("stream-graph-row")) {
    existing._chart?.destroy();
    existing.remove();
    row.classList.remove("is-open");
    return;
  }

  tbody.querySelectorAll(".stream-graph-row").forEach((el) => {
    el._chart?.destroy();
    el.remove();
  });
  tbody.querySelectorAll(".stream-row.is-open").forEach((el) => el.classList.remove("is-open"));

  row.classList.add("is-open");
  const graphRow = document.createElement("tr");
  graphRow.className = "stream-graph-row";
  const td = document.createElement("td");
  td.colSpan = 5;
  graphRow.appendChild(td);
  row.after(graphRow);
  graphRow._chart = renderViewerGraph(td, stream.viewerData);
}

function showNoStreamDataMessage(container) {
  container.innerHTML = '<p class="stream-empty-message">No stream data yet.</p>';
}




async function loadStreamHistory(container) {
  const slug = container.dataset.slug;
  const platformConfig = STREAM_HISTORY_PLATFORMS[container.dataset.platform];
  if (!platformConfig) return;

  try {
    const rawStreams = await fetchJson(`${platformConfig.cdnBase}${encodeURIComponent(slug)}.json`);
    if (rawStreams !== null && !Array.isArray(rawStreams)) throw new Error("Unexpected response shape");

    
    if (!rawStreams || rawStreams.length === 0) {
      showNoStreamDataMessage(container);
      return;
    }

    
    const ordered = rawStreams.slice().reverse();

    
    const lastThreeMonths = filterLastThreeMonths(ordered);
    let activePeriod = lastThreeMonths.length > 0 ? "recent" : "all";
    container.insertAdjacentHTML("beforeend", buildStreamSummaryHtml(ordered, lastThreeMonths, activePeriod));

    
    const openStreamRow = (stream) => {
      const row = container.querySelector(`.stream-row.is-expandable[data-idx="${ordered.indexOf(stream)}"]`);
      if (!row) return;
      if (!row.classList.contains("is-open")) {
        toggleStreamGraphRow(container.querySelector(".streams-table tbody"), row, stream);
      }
      row.scrollIntoView({ behavior: "smooth", block: "center" });
    };
    const overview = ENABLE_STREAM_OVERVIEW_GRAPH
      ? renderStreamOverviewGraph(container, ordered, activePeriod === "recent" ? lastThreeMonths : ordered, openStreamRow)
      : null;

    const summary = container.querySelector(".stream-summary");
    summary?.addEventListener("click", (e) => {
      const card = e.target.closest(".stream-summary-period.is-selectable");
      if (!card || !e.target.closest(".stream-summary-toggle")) return;
      const period = card.dataset.period;
      if (period === activePeriod) return;
      activePeriod = period;
      summary.querySelectorAll(".stream-summary-period").forEach((el) => {
        el.classList.toggle("is-active", el.dataset.period === activePeriod);
      });
      overview?.setStreams(activePeriod === "recent" ? lastThreeMonths : ordered);
    });

    
    for (const stream of ordered) {
      if (!Array.isArray(stream.viewerData) || stream.viewerData.length === 0) continue;
      const startedAtSec = typeof stream.startedAt === "number" ? Math.round(stream.startedAt / 1000) : null;
      if (startedAtSec !== null && startedAtSec < stream.viewerData[0][0]) {
        stream.viewerData = [[startedAtSec, 0], ...stream.viewerData];
      }
    }

    let lastMonthKey = null;
    const rowsHtml = ordered
      .map((stream, i) => {
        const durationMs = computeStreamDurationMs(stream);
        
        const durationTooLong = durationMs !== null && durationMs > MAX_STREAM_DURATION_MS;
        
        const recentlyFetched = typeof stream.lastFetchedAt === "number" && Date.now() - stream.lastFetchedAt < RECENT_FETCH_WINDOW_MS;
        const start = escapeHtml(formatStreamTimestamp(stream.startedAt));
        const finish = durationTooLong || recentlyFetched ? "—" : escapeHtml(formatStreamTimestamp(stream.lastFetchedAt));
        const duration = durationTooLong ? "—" : escapeHtml(formatStreamDuration(durationMs));
        const peak =
          typeof stream.maxViewers === "number" && stream.maxViewers > 0 ? escapeHtml(String(stream.maxViewers)) : "—";
        const avg =
          typeof stream.avgViewers === "number" && stream.avgViewers > 0 ? escapeHtml(String(stream.avgViewers)) : "—";
        const hasGraph = Array.isArray(stream.viewerData) && stream.viewerData.length >= 2;
        const rowClass = hasGraph ? "stream-row is-expandable" : "stream-row";

        const monthKey = streamMonthKey(stream.startedAt);
        const headerHtml =
          monthKey !== lastMonthKey
            ? `<tr class="stream-month-header"><td colspan="5">${escapeHtml(formatStreamMonthHeader(stream.startedAt))}</td></tr>`
            : "";
        lastMonthKey = monthKey;

        return `${headerHtml}<tr class="${rowClass}" data-idx="${i}"><td>${start}</td><td>${finish}</td><td>${duration}</td><td>${peak}</td><td>${avg}</td></tr>`;
      })
      .join("");

    container.insertAdjacentHTML(
      "beforeend",
      `<table class="streams-table"><thead><tr><th>Start</th><th>Finish</th><th>Duration</th><th>Peak</th><th>Avg</th></tr></thead><tbody>${rowsHtml}</tbody></table>`
    );

    const tbody = container.querySelector(".streams-table tbody");
    tbody.addEventListener("click", (e) => {
      const row = e.target.closest(".stream-row.is-expandable");
      if (!row) return;
      toggleStreamGraphRow(tbody, row, ordered[Number(row.dataset.idx)]);
    });
  } catch (err) {
    
    console.error(`Failed to load stream history for ${slug}:`, err);
    showLoadError(
      container,
      "Couldn't load stream history.",
      () => {
        container.innerHTML = "";
        loadStreamHistory(container);
      },
      { tag: "p", className: "stream-empty-message" }
    );
  }
}



function initStreamHistory() {
  document.querySelectorAll(".stream-history-panel").forEach((container) => loadStreamHistory(container));
}

window.initCreatorPage = initCreatorPage;
})();
