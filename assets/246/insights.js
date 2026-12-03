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
const WEEKLY_STATS_URL = "https://cdn.spicyvtubers.com/fansly/weekly-stats.json";
const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];


const INSIGHTS_METRICS = [
  { key: "streamStarts", label: "Stream Starts", format: (v) => `~${Math.round(v)} start${Math.round(v) === 1 ? "" : "s"}`, aggregate: "sum" },
  { key: "avgConcurrentStreams", label: "Concurrent Streams", format: (v) => `~${Math.round(v)} live`, aggregate: "avg" },
  { key: "avgViewers", label: "Avg Viewers", format: (v) => `${Math.round(v)} viewers`, aggregate: "avg" },
];

async function initInsightsPage() {
  initPageSearch();
  const summaryRoot = document.getElementById("insights-summary");
  const tabsRoot = document.getElementById("insights-tabs");
  const graphRoot = document.getElementById("insights-root");
  if (!summaryRoot || !tabsRoot || !graphRoot) return;
  loadInsights(summaryRoot, tabsRoot, graphRoot);
}

async function loadInsights(summaryRoot, tabsRoot, graphRoot) {
  let data;
  try {
    data = await fetchJson(WEEKLY_STATS_URL, { cache: "no-store" });
  } catch (err) {
    console.error(`Failed to load ${WEEKLY_STATS_URL}:`, err);
    summaryRoot.innerHTML = "";
    tabsRoot.innerHTML = "";
    showLoadError(
      graphRoot,
      "Couldn't load insights data.",
      () => {
        graphRoot.textContent = "Loading weekly insights…";
        loadInsights(summaryRoot, tabsRoot, graphRoot);
      },
      { tag: "p", className: "insights-empty-message" }
    );
    return;
  }
  const buckets = Array.isArray(data && data.buckets) ? data.buckets : [];
  if (buckets.length === 0) {
    showInsightsEmptyMessage(summaryRoot, tabsRoot, graphRoot);
    return;
  }
  try {
    renderInsights(summaryRoot, tabsRoot, graphRoot, buckets);
  } catch (err) {
    console.error("Failed to render insights:", err);
    showInsightsEmptyMessage(summaryRoot, tabsRoot, graphRoot);
  }
}

function showInsightsEmptyMessage(summaryRoot, tabsRoot, graphRoot) {
  summaryRoot.innerHTML = "";
  tabsRoot.innerHTML = "";
  graphRoot.innerHTML = '<p class="insights-empty-message">No insights data yet — check back soon.</p>';
}

function formatHourLabel(hour) {
  const period = hour < 12 ? "AM" : "PM";
  const h = hour % 12 === 0 ? 12 : hour % 12;
  return `${h} ${period}`;
}

const INSIGHTS_HOUR_LABELS = Array.from({ length: 24 }, (_, h) => formatHourLabel(h));



function convertBucketsToLocalTime(utcBuckets) {
  const localMap = new Map();
  const now = new Date();
  const refSunday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - now.getUTCDay(), 0, 0, 0, 0));

  for (const bucket of utcBuckets) {
    const ts = refSunday.getTime() + (bucket.dow * 24 + bucket.hour) * 60 * 60 * 1000;
    const localDate = new Date(ts);
    const localDow = localDate.getDay();
    const localHour = localDate.getHours();
    localMap.set(`${localDow}:${localHour}`, {
      dow: localDow,
      hour: localHour,
      streamStarts: bucket.streamStarts,
      avgConcurrentStreams: bucket.avgConcurrentStreams,
      avgViewers: bucket.avgViewers,
    });
  }
  return localMap;
}




function computeInsightsDayTotals(localMap, metric) {
  const perDay = [];
  for (let dow = 0; dow < 7; dow++) {
    let sum = 0;
    for (let hour = 0; hour < 24; hour++) {
      const bucket = localMap.get(`${dow}:${hour}`);
      sum += bucket ? bucket[metric.key] : 0;
    }
    perDay.push(metric.aggregate === "sum" ? sum : sum / 24);
  }
  return perDay;
}






const INSIGHTS_CELL_BG = [28, 20, 32]; 
const INSIGHTS_CELL_FG = [38, 152, 245]; 
function insightsCellColor(intensity) {
  const mixed = INSIGHTS_CELL_BG.map((b, i) => Math.round(b + (INSIGHTS_CELL_FG[i] - b) * intensity));
  return `rgb(${mixed[0]}, ${mixed[1]}, ${mixed[2]})`;
}

function buildInsightsMatrixDataset(localMap, metric, maxValue) {
  const data = [];
  for (let dow = 0; dow < 7; dow++) {
    for (let hour = 0; hour < 24; hour++) {
      const bucket = localMap.get(`${dow}:${hour}`);
      const value = bucket ? bucket[metric.key] : 0;
      data.push({ x: INSIGHTS_HOUR_LABELS[hour], y: DAY_LABELS[dow], v: value, formatted: metric.format(value) });
    }
  }
  return {
    label: metric.label,
    data,
    backgroundColor: (ctx) => {
      const point = ctx.dataset.data[ctx.dataIndex];
      return insightsCellColor(maxValue > 0 ? Math.min(1, point.v / maxValue) : 0);
    },
    borderWidth: 0,
    borderRadius: 0,
    width: ({ chart }) => Math.ceil((chart.chartArea || {}).width / 24),
    height: ({ chart }) => Math.ceil((chart.chartArea || {}).height / 7),
  };
}

function createInsightsHeatmapChart(canvas) {
  ensureChartDefaults();
  return new Chart(canvas, {
    type: "matrix",
    data: { datasets: [] },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      scales: {
        x: {
          type: "category",
          labels: INSIGHTS_HOUR_LABELS,
          offset: true,
          position: "top",
          ticks: { color: CHART_AXIS_TEXT_COLOR, autoSkip: true, maxRotation: 0, font: { size: 9 } },
          grid: { display: false },
        },
        y: {
          type: "category",
          
          
          labels: DAY_LABELS.slice().reverse(),
          offset: true,
          ticks: { color: CHART_AXIS_TEXT_COLOR },
          grid: { display: false },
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
            title: (items) => `${items[0].raw.y} ${items[0].raw.x}`,
            label: (item) => item.raw.formatted,
          },
        },
      },
    },
  });
}

function createInsightsBarChart(canvas) {
  ensureChartDefaults();
  return new Chart(canvas, {
    type: "bar",
    data: { labels: DAY_LABELS, datasets: [] },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      scales: {
        x: { grid: { display: false }, ticks: { color: CHART_AXIS_TEXT_COLOR } },
        y: { min: 0, ticks: { color: CHART_AXIS_TEXT_COLOR, precision: 0 }, grid: { color: CHART_GRID_COLOR } },
      },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: "rgba(15, 10, 18, 0.92)",
          borderColor: "rgba(243, 233, 240, 0.15)",
          borderWidth: 1,
          padding: 8,
          callbacks: {
            label: (item) => item.chart.$insightsMetric.format(item.raw),
          },
        },
      },
    },
  });
}

function renderInsights(summaryRoot, tabsRoot, graphRoot, utcBuckets) {
  const localMap = convertBucketsToLocalTime(utcBuckets);
  const localBuckets = Array.from(localMap.values());

  const busiestHtml = INSIGHTS_METRICS.map((m) => {
    const busiest = localBuckets.reduce((best, b) => (!best || b[m.key] > best[m.key] ? b : best), null);
    if (!busiest || busiest[m.key] <= 0) return "";
    return `<span class="insights-stat"><span class="insights-stat-label">Busiest for ${escapeHtml(
      m.label
    )}:</span> ${DAY_LABELS[busiest.dow]} ${formatHourLabel(busiest.hour)}</span>`;
  })
    .filter(Boolean)
    .join("");

  summaryRoot.innerHTML =
    `<div class="insights-summary">${busiestHtml}</div>` +
    '<p class="insights-tz-note">Times shown in your local timezone.</p>';

  tabsRoot.innerHTML = INSIGHTS_METRICS.map(
    (m, i) => `<button type="button" class="insights-tab-btn${i === 0 ? " is-active" : ""}" data-tab="${m.key}">${escapeHtml(m.label)}</button>`
  ).join("");

  graphRoot.innerHTML =
    '<div class="chart-wrap insights-heatmap-wrap"><canvas></canvas></div>' +
    '<div class="chart-wrap insights-bar-wrap"><canvas></canvas></div>';
  const heatmapChart = createInsightsHeatmapChart(graphRoot.querySelector(".insights-heatmap-wrap canvas"));
  const barChart = createInsightsBarChart(graphRoot.querySelector(".insights-bar-wrap canvas"));

  const applyMetric = (metric) => {
    const maxValue = localBuckets.reduce((max, b) => Math.max(max, b[metric.key]), 0);
    heatmapChart.data.datasets = [buildInsightsMatrixDataset(localMap, metric, maxValue)];
    heatmapChart.update();

    barChart.$insightsMetric = metric;
    barChart.data.datasets = [{ label: metric.label, data: computeInsightsDayTotals(localMap, metric), backgroundColor: CHART_LINE_COLOR }];
    barChart.update();
  };

  applyMetric(INSIGHTS_METRICS[0]);

  tabsRoot.addEventListener("click", (e) => {
    const btn = e.target.closest(".insights-tab-btn");
    if (!btn || btn.classList.contains("is-active")) return;
    tabsRoot.querySelectorAll(".insights-tab-btn").forEach((b) => b.classList.toggle("is-active", b === btn));
    applyMetric(INSIGHTS_METRICS.find((m) => m.key === btn.dataset.tab));
  });
}

window.initInsights = initInsightsPage;
})();
