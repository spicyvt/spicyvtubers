(() => {
"use strict";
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

function optionalTimestamp(value) {
  return typeof value === "number" && value > 0 ? value : null;
}
const TOPCREATORS_INITIAL_ROWS = 100;
const TOPCREATORS_LOAD_BATCH_SIZE = 200;

function topCreatorStatCell(className, label, icon, valueHtml) {
  return `<td data-label="${label}" class="topcreator-stat ${className}" title="${label}">${icon}${valueHtml}</td>`;
}

function formatStatNumber(value) {
  return typeof value === "number" ? value.toLocaleString() : "—";
}


function buildRankedCreatorLeadCells(creator) {
  const avatarSrc = getAvatarSrc(creator);
  const avatarImgHtml = avatarSrc
    ? `<img class="avatar-img" src="/${avatarSrc}" alt="" decoding="async" loading="lazy">`
    : "";
  const rankHtml = creator.position ? `<span class="topcreator-rank">#${creator.position}</span>` : "";
  const fanslyHref = profileLink("https://fansly.com/", creator.fansly, creator.fanslyRef || "spicy");
  const fanslyText = creator.fansly.toLowerCase();
  const fanslyPill = pillLink("spice-pill", fanslyHref, `Fansly: ${fanslyText}`, "fansly", fanslyText);

  return (
    `<td data-label="Channel" class="name-cell">` +
    `<a class="name-link" href="${BASE_URL}c/${encodeURIComponent(creator.channelLower)}/">` +
    `<span class="topcreator-avatar-wrap"><span class="avatar">${avatarImgHtml}</span>${rankHtml}</span> ` +
    `<span class="channel-name">${escapeHtml(creator.channel)}</span>` +
    `</a></td>` +
    `<td data-label="Spice" class="col-fansly"><div class="spice-handles">${fanslyPill}</div></td>`
  );
}

function buildTopCreatorRow(creator) {
  const tr = document.createElement("tr");
  tr.innerHTML =
    buildRankedCreatorLeadCells(creator) +
    topCreatorStatCell("col-followers", "Followers", TOPCREATOR_STAT_ICONS.followers, formatStatNumber(creator.followers)) +
    topCreatorStatCell("col-likes", "Likes", TOPCREATOR_STAT_ICONS.likes, formatStatNumber(creator.likes)) +
    topCreatorStatCell(
      "col-last-streamed",
      "Last streamed",
      TOPCREATOR_STAT_ICONS.lastStreamed,
      lastStreamedHtml(creator.lastStartedAt, creator.statsFetchedAt)
    );
  return tr;
}

async function initTopCreatorsPage() {
  initPageSearch();

  const resultCount = document.getElementById("topcreators-result-count");
  if (!resultCount) return;
  loadTopCreatorsPage(resultCount);
}

async function loadTopCreatorsPage(resultCount) {
  const [accounts, data] = await Promise.all([loadAccountsJson(), loadTopCreatorsData()]);
  if (!data || accounts.length === 0) {
    showLoadError(resultCount, "Couldn't load top creators data.", () => {
      resultCount.textContent = "Loading creators…";
      loadTopCreatorsPage(resultCount);
    });
    return;
  }

  const dataByLogin = new Map(data.filter((e) => e && typeof e.login === "string").map((e) => [e.login.toLowerCase(), e]));
  const creators = accounts
    .filter((c) => typeof c.fansly === "string" && c.fansly.trim() !== "")
    .map((c) => {
      const entry = dataByLogin.get(c.channelLower);
      return {
        ...c,
        followers: typeof entry?.followers === "number" ? entry.followers : null,
        likes: typeof entry?.likes === "number" ? entry.likes : null,
        lastStartedAt: optionalTimestamp(entry?.lastStartedAt),
        statsFetchedAt: optionalTimestamp(entry?.statsFetchedAt),
        searchText: `${c.nameSearchText} ${c.fansly}`.toLowerCase(),
      };
    });

  
  const ranked = creators.filter((c) => c.followers !== null).sort((a, b) => b.followers - a.followers);
  const unranked = creators.filter((c) => c.followers === null);
  ranked.forEach((c, i) => {
    c.position = i + 1;
  });
  const ordered = [...ranked, ...unranked];

  initRankedCreatorList(ordered, buildTopCreatorRow);
}


function initRankedCreatorList(ordered, buildRow) {
  const searchInput = document.getElementById("topcreators-search-input");
  const searchClearBtn = document.getElementById("topcreators-search-clear-btn");
  const resultCount = document.getElementById("topcreators-result-count");
  const tableSection = document.getElementById("topcreators-table-section");
  const tbody = document.getElementById("topcreators-tbody");
  const emptyState = document.getElementById("topcreators-empty-state");
  const loadMoreWrap = document.getElementById("topcreators-load-more-wrap");
  const loadMoreBtn = document.getElementById("topcreators-load-more-btn");
  if (!searchInput || !tbody) return;

  const rowCache = new WeakMap();
  function getOrBuildRow(creator) {
    let tr = rowCache.get(creator);
    if (!tr) {
      tr = buildRow(creator);
      rowCache.set(creator, tr);
    }
    return tr;
  }

  let filtered = ordered;

  function update() {
    const query = searchInput.value.trim().toLowerCase();
    searchClearBtn.hidden = query === "";
    filtered = query ? ordered.filter((c) => c.searchText.includes(query)) : ordered;
    tbody.replaceChildren(...filtered.slice(0, TOPCREATORS_INITIAL_ROWS).map(getOrBuildRow));
    emptyState.hidden = filtered.length > 0;
    loadMoreWrap.hidden = filtered.length <= TOPCREATORS_INITIAL_ROWS;
    const suffix = filtered.length === ordered.length ? "" : `<span class="result-count-total"> of ${ordered.length}</span>`;
    resultCount.innerHTML = `${resultCountIcon}${filtered.length}${suffix}`;
  }

  let searchTimer;
  searchInput.addEventListener("input", () => {
    searchClearBtn.hidden = searchInput.value.trim() === "";
    clearTimeout(searchTimer);
    searchTimer = setTimeout(update, 200);
  });

  searchClearBtn.addEventListener("click", () => {
    searchInput.value = "";
    update();
    searchInput.focus();
  });

  loadMoreBtn.addEventListener("click", () => {
    const current = tbody.children.length;
    filtered.slice(current, current + TOPCREATORS_LOAD_BATCH_SIZE).forEach((c) => tbody.appendChild(getOrBuildRow(c)));
    loadMoreWrap.hidden = tbody.children.length >= filtered.length;
  });

  tbody.addEventListener(
    "load",
    (e) => {
      if (e.target.classList?.contains("avatar-img")) e.target.classList.add("is-loaded");
    },
    true
  );
  tbody.addEventListener(
    "error",
    (e) => {
      if (e.target.classList?.contains("avatar-img")) e.target.remove();
    },
    true
  );

  
  tbody.addEventListener("click", (e) => {
    if (e.target.closest("a")) return;
    const link = e.target.closest("tr")?.querySelector(".name-link");
    if (link) window.location.href = link.href;
  });

  update();
  tableSection.hidden = false;
}

window.initTopCreators = initTopCreatorsPage;
})();
