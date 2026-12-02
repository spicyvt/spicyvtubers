// OBS overlay (/leaderboard/overlay/view/): inlined into the page at build time.
// Shows one Fansly account's current leaderboard rank from the Spicy VTubers CDN
// (published every 15 min by the leaderboard workers), polling once a minute.
// Configured purely through URL params - see /leaderboard/overlay/ for the builder:
//   id     Fansly accountId (required)
//   style  pill | card | minimal                      (default pill)
//   move   day | last | off                           (default day)
//   cd     1 | 0  month-end countdown                 (default 1)
//   spark  day | week | month | off  rank history line (default day)
//   accent hex colour without '#'                     (default 2698f5)
//   title  label text, empty hides it                 (default "Rank")
//   scale  0.5 - 3                                    (default 1)
(function () {
  "use strict";

  const CDN = "https://cdn.spicyvtubers.com/fansly/";
  const POLL_MS = 60 * 1000;
  const HOUR = 60 * 60 * 1000;
  const DAY = 24 * HOUR;
  const STYLES = ["pill", "card", "minimal"];
  const MOVES = ["day", "last", "off"];
  const SPARKS = { day: DAY, week: 7 * DAY, month: Infinity, off: 0 };
  const DEFAULT_TITLE = "Rank";

  const root = document.getElementById("ov");
  const params = new URLSearchParams(window.location.search);
  const pick = (value, allowed, fallback) => (allowed.includes(value) ? value : fallback);

  const config = {
    id: (params.get("id") || "").trim(),
    style: pick(params.get("style"), STYLES, "pill"),
    move: pick(params.get("move"), MOVES, "day"),
    countdown: params.get("cd") !== "0",
    spark: pick(params.get("spark"), Object.keys(SPARKS), "day"),
    accent: /^([0-9a-f]{3}|[0-9a-f]{6})$/i.test(params.get("accent") || "") ? `#${params.get("accent")}` : null,
    title: params.has("title") ? params.get("title").slice(0, 40) : DEFAULT_TITLE,
    scale: Math.min(3, Math.max(0.5, Number(params.get("scale")) || 1)),
  };

  let state = null; // last good {rank, history, startAt, endsAt}
  const ANIM_MS = 2600;
  let animTimer = null;
  let settleNext = false;
  let rankChange = null; // {from, to} for the next render only, so the 30s re-renders don't replay it

  root.className = `ov ov-${config.style}`;
  if (config.accent) root.style.setProperty("--accent", config.accent);
  if (config.scale !== 1) root.style.zoom = String(config.scale);

  // \u0022 is '"': no literal quote inside the regex, since the build's comment stripper can't parse regex literals.
  function escapeHtml(str) {
    return String(str).replace(/[&<>\u0022]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  }

  async function getJson(url) {
    const res = await fetch(`${url}${url.includes("?") ? "&" : "?"}t=${Date.now()}`, { cache: "no-store" });
    if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status}`), { status: res.status });
    return res.json();
  }

  async function load() {
    const current = await getJson(`${CDN}leaderboard/current.json`);
    const monthBase = `${CDN}leaderboard/${encodeURIComponent(current.month)}/`;
    const [live, history] = await Promise.all([
      getJson(`${monthBase}live.json`),
      getJson(`${monthBase}${encodeURIComponent(config.id)}.json`).catch(() => []),
    ]);
    const row = Array.isArray(live) ? live.find((e) => e && String(e.accountId) === config.id) : null;
    return {
      rank: row ? Number(row.rank) : null,
      history: Array.isArray(history) ? history.filter((p) => Array.isArray(p) && p.length >= 2) : [],
      startAt: Date.parse(current.startAt) || null,
      endsAt: Date.parse(current.endsAt) || null,
    };
  }

  // History is condensed (unchanged runs keep only their first/last sample), so
  // the rank at time t is the last sample at or before t.
  function rankAt(history, t) {
    let rank = null;
    for (const [ts, r] of history) {
      if (ts > t) break;
      rank = r;
    }
    return rank != null ? rank : history.length ? history[0][1] : null;
  }

  function movement(s) {
    if (config.move === "off" || s.rank == null || s.history.length === 0) return null;
    const latestTs = s.history[s.history.length - 1][0];
    let baseline;
    let label;
    if (config.move === "last") {
      baseline = s.history.length > 1 ? s.history[s.history.length - 2][1] : null;
      label = "last update";
    } else {
      baseline = rankAt(s.history, latestTs - DAY);
      label = "24h";
    }
    if (baseline == null) return null;
    return { delta: baseline - s.rank, label };
  }

  function moveHtml(m, fadeIn) {
    if (!m) return "";
    const fade = fadeIn ? " ov-move-in" : "";
    if (m.delta === 0) return `<span class="ov-move${fade}">No change <small>${m.label}</small></span>`;
    const up = m.delta > 0;
    return `<span class="ov-move${fade} ${up ? "is-up" : "is-down"}">${up ? "▲" : "▼"}${Math.abs(m.delta)} <small>${m.label}</small></span>`;
  }

  // Rank line over the chosen window, rank 1 at the top, scaled to the window's own best/worst.
  function sparkHtml(s) {
    const windowMs = SPARKS[config.spark];
    if (!windowMs || s.history.length < 2) return "";
    const latestTs = s.history[s.history.length - 1][0];
    const from = windowMs === Infinity ? -Infinity : latestTs - windowMs;
    const points = s.history.filter(([ts]) => ts >= from);
    if (from !== -Infinity) {
      const before = rankAt(s.history, from);
      if (before != null && (!points.length || points[0][0] > from)) points.unshift([from, before]);
    }
    if (points.length < 2) return "";
    const t0 = points[0][0];
    const t1 = points[points.length - 1][0];
    const ranks = points.map((p) => p[1]);
    const best = Math.min(...ranks);
    const worst = Math.max(...ranks);
    const W = 200;
    const H = 34;
    const x = (ts) => (t1 === t0 ? W : ((ts - t0) / (t1 - t0)) * W);
    const y = (r) => (worst === best ? H / 2 : 2 + ((r - best) / (worst - best)) * (H - 4));
    const d = points.map(([ts, r], i) => `${i ? "L" : "M"}${x(ts).toFixed(1)} ${y(r).toFixed(1)}`).join(" ");
    return `<svg class="ov-spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><path d="${d}"/></svg>`;
  }

  function formatSpan(ms) {
    const mins = Math.max(0, Math.floor(ms / 60000));
    const d = Math.floor(mins / 1440);
    const h = Math.floor((mins % 1440) / 60);
    const m = mins % 60;
    if (d > 0) return `${d}d ${h}h`;
    if (h > 0) return `${h}h ${m}m`;
    return `${m}m`;
  }

  function countdownText(s) {
    if (!config.countdown) return "";
    const now = Date.now();
    if (s.startAt && now < s.startAt) return `Starts in ${formatSpan(s.startAt - now)}`;
    if (s.endsAt && now < s.endsAt) return `Ends in ${formatSpan(s.endsAt - now)}`;
    return "";
  }

  const rankNumHtml = (rank, extra) =>
    `<span class="ov-rank-num${rank <= 3 ? ` ov-rank-${rank}` : ""}${extra || ""}">${rank}</span>`;

  // On a change the old number rolls out while the new one rolls in (up = towards #1)
  // and the rank glows green/red.
  function rankMarkup(rank, change) {
    if (!change || change.to !== rank) {
      return `<span class="ov-rank"><span class="ov-rank-hash">#</span>${rankNumHtml(rank)}</span>`;
    }
    const up = change.dir ? change.dir === "up" : change.from == null || change.from > rank;
    const dir = up ? "up" : "down";
    const old = change.from != null && change.from !== rank ? rankNumHtml(change.from, " ov-rank-old") : "";
    return (
      `<span class="ov-rank ov-anim-${dir}"><span class="ov-rank-hash">#</span>` +
      `<span class="ov-rank-roll">${old}${rankNumHtml(rank, " ov-rank-new")}</span></span>`
    );
  }

  // Stands in for the movement badge while the rank animates: the size of this change, then the
  // normal badge fades back in on the follow-up render.
  function flashHtml(change, rank) {
    const up = change.dir ? change.dir === "up" : change.from == null || change.from > rank;
    const delta = change.from != null && change.from !== rank ? Math.abs(change.from - rank) : "";
    const label = change.from == null && up ? "New" : "Now";
    return `<span class="ov-move ov-flash ${up ? "is-up" : "is-down"}">${up ? "▲" : "▼"}${delta} <small>${label}</small></span>`;
  }

  function render() {
    if (!state) return;
    const s = state;
    const title = config.title ? `<div class="ov-title">${escapeHtml(config.title)}</div>` : "";
    const change = rankChange;
    rankChange = null;
    const settling = settleNext;
    settleNext = false;
    // Re-render plain once the animation has finished so the rolled-out number leaves the layout.
    clearTimeout(animTimer);
    if (change && s.rank != null) {
      settleNext = true;
      animTimer = setTimeout(render, ANIM_MS);
    }
    const rankHtml = s.rank != null ? rankMarkup(s.rank, change) : '<span class="ov-unranked">Unranked</span>';
    const cd = countdownText(s);
    const spark = s.rank != null ? sparkHtml(s) : "";
    root.innerHTML =
      title +
      `<div class="ov-main">${rankHtml}${
        change && s.rank != null ? flashHtml(change, s.rank) : moveHtml(movement(s), settling)
      }</div>` +
      spark +
      (cd ? `<div class="ov-cd">${cd}</div>` : "");
    root.hidden = false;
    reportSize();
  }

  // Lets the /leaderboard/overlay/ preview size its iframe and suggest an OBS source size.
  function reportSize() {
    if (window.parent === window) return;
    const rect = root.getBoundingClientRect();
    const body = getComputedStyle(document.body);
    const padX = parseFloat(body.paddingLeft) + parseFloat(body.paddingRight);
    const padY = parseFloat(body.paddingTop) + parseFloat(body.paddingBottom);
    window.parent.postMessage(
      { type: "sv-overlay-size", width: Math.ceil(rect.width + padX), height: Math.ceil(rect.height + padY) },
      window.location.origin
    );
  }

  function showMessage(text) {
    root.className = "ov";
    root.innerHTML = `<div class="ov-msg">${escapeHtml(text)}</div>`;
    root.hidden = false;
    reportSize();
  }

  async function poll() {
    try {
      const next = await load();
      // Entering the top 500 animates as a rise; dropping out just switches to "Unranked".
      if (state && next.rank != null && next.rank !== state.rank) rankChange = { from: state.rank, to: next.rank };
      state = next;
      render();
    } catch (err) {
      // Keep showing the last good data on a failed poll; stay blank until the first success.
      if (state) render();
    }
  }

  if (!/^\d{1,30}$/.test(config.id)) {
    showMessage("Overlay link is missing a Fansly account - create one at spicyvtubers.com/leaderboard/overlay/");
    return;
  }
  // The /leaderboard/overlay/ builder's "Preview rank change" button: replays the animation with a made-up previous rank.
  window.addEventListener("message", (e) => {
    if (e.origin !== window.location.origin || !e.data || e.data.type !== "sv-overlay-demo") return;
    if (!state || state.rank == null) return;
    const up = e.data.dir !== "down";
    const from = up ? state.rank + 3 : Math.max(1, state.rank - 3);
    rankChange = { from: from === state.rank ? null : from, to: state.rank, dir: up ? "up" : "down" };
    render();
  });

  poll();
  setInterval(poll, POLL_MS);
  // Countdown only shows minutes, so re-rendering twice a minute between polls keeps it current.
  setInterval(render, 30 * 1000);
})();
