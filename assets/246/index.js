(() => {
"use strict";
function buildRow(creator) {
  const tr = document.createElement("tr");

  const channelTd = document.createElement("td");
  channelTd.dataset.label = "Channel";
  channelTd.className = "name-cell";
  const avatarSrc = getAvatarSrc(creator);
  const avatarImgHtml = avatarSrc
    ? `<img class="avatar-img" src="${avatarSrc}" alt="" decoding="async" loading="lazy">`
    : "";
  channelTd.innerHTML = creator.channel
    ? `<a class="name-link" href="${BASE_URL}c/${encodeURIComponent(creator.channelLower)}/">` +
      `<span class="avatar">${avatarImgHtml}</span>` +
      `<span class="channel-name">${escapeHtml(creator.channel)}</span>` +
      `</a>`
    : "";

  const spiceTd = document.createElement("td");
  spiceTd.dataset.label = "Spice";
  const spicePills = SPICE_PLATFORMS.filter((platform) => creator[platform.key])
    .map((platform) => {
      const value = creator[platform.key];
      const ref = platform.refKey ? creator[platform.refKey] || "spicy" : undefined;
      const isPath = platform.rootBaseUrl && value.includes("/");
      const href = isPath
        ? profileLink(platform.rootBaseUrl, ...value.split("/"))
        : profileLink(platform.baseUrl, value, ref);
      const text = isPath ? creator.channelLower : value.toLowerCase();
      const isLive = creator.liveStatus && creator.liveStatus[platform.key];
      const pillClass = isLive ? `spice-pill is-live-${platform.key}` : "spice-pill";
      return pillLink(pillClass, href, `${platform.label}: ${text}`, platform.key, text);
    })
    .join(" ");
  const otherPills = getOtherLinks(creator)
    .map(({ label, url }) => pillLink("spice-pill other-pill", escapeHtml(url), url, "", label))
    .join(" ");
  const xPills = creator.xHandles
    .map((handle) => pillLink("x-pill", profileLink("https://x.com/", handle), `Twitter: ${handle}`, "x", handle.toLowerCase()))
    .join(" ");
  const [bskyName, bskyLink] = Array.isArray(creator.bskyHandle) ? creator.bskyHandle : [];
  const bskyLabel = (bskyName || bskyLink || "").toLowerCase();
  const bskyPill = bskyLink
    ? pillLink("x-pill", profileLink("https://bsky.app/profile/", bskyLink), `Bluesky: ${bskyLabel}`, "bsky", bskyLabel)
    : "";
  
  
  
  
  spiceTd.innerHTML = `<div class="spice-handles">${[spicePills, otherPills, xPills, bskyPill].filter(Boolean).join(" ")}</div>`;

  tr.append(channelTd, spiceTd);
  return tr;
}


function initIndex() {
  const tableSection = document.getElementById("table-section");
  const siteFooter = document.getElementById("site-footer");
  const thead = document.getElementById("creator-thead");
  const tbody = document.getElementById("creator-tbody");
  const searchInput = document.getElementById("search-input");
  const searchClearBtn = document.getElementById("search-clear-btn");
  const resultCount = document.getElementById("result-count");
  const emptyState = document.getElementById("empty-state");
  const platformFilterEl = document.getElementById("platform-filter");
  const sortToggleBtn = document.getElementById("sort-toggle");
  const loadMoreWrap = document.getElementById("load-more-wrap");
  const loadMoreBtn = document.getElementById("load-more-btn");
  const liveFilterBtn = document.getElementById("live-filter-btn");
  if (!tableSection || !thead || !tbody || !searchInput || !platformFilterEl || !sortToggleBtn || !loadMoreWrap || !loadMoreBtn || !liveFilterBtn) return;

  let creators = [];
  let azOrderCreators = [];
  let jsonOrderCreators = [];
  let newestOrderCreators = [];
  let sortMode = "az"; 
  let platformFilter = "all";
  let liveFilterActive = false;
  let lastLiveFetchAt = 0;
  const LIVE_REFETCH_INTERVAL_MS = 60 * 1000;
  let filteredRows = [];
  const INITIAL_ROWS = 50;
  const LOAD_BATCH_SIZE = 200;
  const rowCache = new WeakMap();

  function getOrBuildRow(creator) {
    let tr = rowCache.get(creator);
    if (!tr) {
      tr = buildRow(creator);
      rowCache.set(creator, tr);
    }
    return tr;
  }

  
  
  let profileRow = null;
  function getProfileRow() {
    if (!profileRow) {
      profileRow = document.createElement("tr");
      profileRow.className = "profile-row";
      const td = document.createElement("td");
      td.className = "profile-cell";
      td.colSpan = 2;
      td.innerHTML = `<a class="view-profile-link">View Profile</a>`;
      profileRow.appendChild(td);
    }
    return profileRow;
  }

  
  
  
  platformFilterEl.addEventListener("click", (e) => {
    const btn = e.target.closest(".platform-filter-btn");
    if (!btn || btn.classList.contains("is-active")) return;

    platformFilter = btn.dataset.platform;
    platformFilterEl.querySelectorAll(".platform-filter-btn").forEach((b) => {
      const isActive = b === btn;
      b.classList.toggle("is-active", isActive);
      b.setAttribute("aria-pressed", String(isActive));
    });
    update();
  });

  
  
  
  
  
  function applyLiveStatus(liveLoginsByPlatform) {
    jsonOrderCreators.forEach((creator) => {
      const prevLiveStatus = creator.liveStatus;
      const liveStatus = {};
      let anyLive = false;
      LIVE_STATUS_PLATFORMS.forEach((platform) => {
        const logins = liveLoginsByPlatform[platform.key];
        const isLive = logins ? logins.has(creator.channelLower) : Boolean(prevLiveStatus?.[platform.key]);
        liveStatus[platform.key] = isLive;
        if (isLive) anyLive = true;
      });
      const changed =
        !prevLiveStatus || LIVE_STATUS_PLATFORMS.some((platform) => Boolean(prevLiveStatus[platform.key]) !== liveStatus[platform.key]);
      creator.liveStatus = liveStatus;
      creator.isLive = anyLive;
      if (changed) rowCache.delete(creator);
    });
    liveFilterBtn.hidden = !jsonOrderCreators.some((creator) => creator.isLive);
  }

  
  liveFilterBtn.addEventListener("click", async () => {
    if (Date.now() - lastLiveFetchAt >= LIVE_REFETCH_INTERVAL_MS) await refreshLiveStatus();
    liveFilterActive = !liveFilterActive;
    liveFilterBtn.classList.toggle("is-active", liveFilterActive);
    liveFilterBtn.setAttribute("aria-pressed", String(liveFilterActive));
    update();
  });

  
  async function refreshLiveStatus() {
    const liveLoginsByPlatform = await refreshAllLiveLogins();
    if (Object.values(liveLoginsByPlatform).every(Boolean)) lastLiveFetchAt = Date.now();
    applyLiveStatus(liveLoginsByPlatform);
  }

  
  function renderInitialRows(data) {
    if (data.length === 0) {
      tbody.innerHTML = "";
      emptyState.hidden = false;
      thead.hidden = false;
      return;
    }
    emptyState.hidden = true;

    
    
    
    const isSolo = data.length === 1;
    const nextRows = data.slice(0, INITIAL_ROWS).map((creator) => getOrBuildRow(creator));
    const profileRowEl = getProfileRow();
    const nextRowSet = new Set(nextRows);
    if (isSolo) nextRowSet.add(profileRowEl);

    tbody.querySelectorAll(".is-profile-open").forEach((tr) => tr.classList.remove("is-profile-open"));

    Array.from(tbody.children).forEach((tr) => {
      if (!nextRowSet.has(tr)) tr.remove();
    });

    nextRows.forEach((tr) => tbody.appendChild(tr));

    thead.hidden = isSolo;
    if (isSolo) {
      const soloRow = nextRows[0];
      soloRow.classList.add("is-profile-open");
      profileRowEl.querySelector(".view-profile-link").href = soloRow.querySelector(".name-link").href;
      tbody.appendChild(profileRowEl);
    }
  }

  function renderMoreRows(data) {
    const currentCount = tbody.children.length;
    const nextRows = data.slice(currentCount, currentCount + LOAD_BATCH_SIZE).map((creator) => getOrBuildRow(creator));
    nextRows.forEach((tr) => tbody.appendChild(tr));
  }

  function updateResultCount(count, total) {
    const suffix = count === total ? "" : `<span class="result-count-total"> of ${total}</span>`;
    resultCount.innerHTML = `${resultCountIcon}${count}${suffix}`;
  }

  function getFiltered() {
    const query = searchInput.value.trim().toLowerCase();
    return creators.filter((creator) => {
      if (platformFilter !== "all" && !creator[platformFilter]) return false;
      if (liveFilterActive && !creator.isLive) return false;
      if (query && !creator.searchText.includes(query)) return false;
      return true;
    });
  }

  function updateSearchClearBtn() {
    searchClearBtn.hidden = searchInput.value.trim() === "";
  }

  function update() {

    window.scrollTo({ top: 0, behavior: "smooth" }); 
    updateSearchClearBtn();
    filteredRows = getFiltered();
    renderInitialRows(filteredRows);    
    updateResultCount(filteredRows.length, creators.length);
    loadMoreWrap.hidden = filteredRows.length <= INITIAL_ROWS;
  }

  function debounce(fn, delay) {
    let timer;
    return (...args) => {
      clearTimeout(timer);
      timer = setTimeout(() => fn(...args), delay);
    };
  }

  const debouncedUpdate = debounce(update, 200);
  searchInput.addEventListener("input", () => {
    updateSearchClearBtn();
    debouncedUpdate();
  });

  searchClearBtn.addEventListener("click", () => {
    searchInput.value = "";
    update();
    searchInput.focus();
  });

  sortToggleBtn.addEventListener("click", () => {
    sortMode = sortMode === "az" ? "newest" : "az";
    creators = sortMode === "az" ? azOrderCreators : newestOrderCreators;
    sortToggleBtn.classList.toggle("is-active", sortMode === "newest");
    sortToggleBtn.setAttribute("aria-pressed", String(sortMode === "newest"));
    update();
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
    const tr = e.target.closest("tr");
    const link = tr?.querySelector(".name-link, .view-profile-link");
    if (link) window.location.href = link.href;
  });

  loadMoreBtn.addEventListener("click", () => {
    renderMoreRows(filteredRows);
    if (tbody.children.length >= filteredRows.length) {
      loadMoreWrap.hidden = true;
    }
  });

  const resultCountHtml = resultCount.innerHTML;

  async function init() {
    try {
      const [data, liveLoginsByPlatform] = await Promise.all([fetchJson("/accounts.json"), refreshAllLiveLogins()]);
      if (!Array.isArray(data)) throw new Error("accounts.json unavailable");
      if (Object.values(liveLoginsByPlatform).every(Boolean)) lastLiveFetchAt = Date.now();
      jsonOrderCreators = data
        .map(normalizeAccount)
        .filter(Boolean)
        .map((c) => ({ ...c, xHandles: (c.xHandles || []).filter(Boolean) }));
      azOrderCreators = [...jsonOrderCreators].sort((a, b) =>
        a.channel.toLowerCase().localeCompare(b.channel.toLowerCase())
      );
      newestOrderCreators = [...jsonOrderCreators].reverse();
      creators = azOrderCreators;

      jsonOrderCreators.forEach((creator) => {
        creator.searchText = [
          accountNameSearchText(creator),
          ...SPICE_PLATFORMS.map((platform) => {
            const value = creator[platform.key];
            if (value && platform.rootBaseUrl && value.includes("/")) return undefined;
            return value;
          }),
          ...creator.xHandles,
          Array.isArray(creator.bskyHandle) ? creator.bskyHandle[0] : undefined,
          ...getOtherLinks(creator).map((link) => link.label),
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
      });

      applyLiveStatus(liveLoginsByPlatform);
    } catch (err) {
      console.error("Failed to load accounts.json:", err);
      
      showLoadError(resultCount, "Couldn't load creator data.", () => {
        resultCount.innerHTML = resultCountHtml;
        init();
      });
      return;
    }
    update();
    tableSection.hidden = false;
    if (siteFooter) siteFooter.hidden = false;
  }

  init();
  renderStats();

  onReturnAfterAway(async () => {
    if (jsonOrderCreators.length === 0) return;
    
    const shown = new Map();
    filteredRows.forEach((creator) => {
      const tr = rowCache.get(creator);
      if (tr?.isConnected) shown.set(creator, tr);
    });
    await refreshLiveStatus();
    shown.forEach((tr, creator) => {
      if (rowCache.get(creator) !== tr) tr.replaceWith(getOrBuildRow(creator));
    });
  });
}

window.initIndex = initIndex;
})();
