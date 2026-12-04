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

function createRankLineChart(canvas, datasets, bottom, step) {
  ensureChartDefaults();
  return new Chart(canvas, { type: "line", data: { datasets }, options: rankChartOptions(bottom, step) });
}
function initCreatorPage() {
  renderStats();
  initPageSearch();
  initStreamTabs();
  initFanslyGraphs();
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

window.initCreatorPage = initCreatorPage;
})();
