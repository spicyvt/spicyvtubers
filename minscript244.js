(() => {
  "use strict";

  
  
  const headerDropdownClosers = [];
  function closeOtherHeaderDropdowns(exceptCloser) {
    headerDropdownClosers.forEach((closer) => {
      if (closer !== exceptCloser) closer();
    });
  }

  const BASE_URL = "/";

  const EXTENSION_URLS = {
    chrome: "https://chromewebstore.google.com/detail/spicy-vtubers/oohhdkpmeaeejcaojpccilpfebdbeeib", 
    firefox: "https://addons.mozilla.org/en-US/firefox/addon/spicyvtubers/",
  };

  const siteStats = document.getElementById("site-stats");

  const CHANNEL_PLATFORM_KEYS = ["twitch", "youtube", "kick"];

  const externalLinkIcon = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3h7v7h-2V6.41l-9.29 9.3-1.42-1.42 9.3-9.29H14V3zM5 5h6v2H7v10h10v-4h2v6H5V5z"/></svg>`;
  const resultCountIcon = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm0 2c-3.31 0-8 1.66-8 4.5V21h16v-2.5c0-2.84-4.69-4.5-8-4.5zm8.34-9.94a4 4 0 0 1 0 7.88 5.5 5.5 0 0 1 0-7.88zM18.5 14c2.9.53 4.5 1.9 4.5 3.5V21h-3v-2.5c0-1.63-.6-2.9-1.5-4.5z"/></svg>`;

  const SPICE_PLATFORMS = [
    { key: "fansly", label: "Fansly", baseUrl: "https://fansly.com/", refKey: "fanslyRef" },
    { key: "onlyfans", label: "OnlyFans", baseUrl: "https://onlyfans.com/" },
    { key: "rplay", label: "Rplay", baseUrl: "https://rplay.live/c/", rootBaseUrl: "https://rplay.live/" },
    { key: "joystick", label: "joystick.tv", baseUrl: "https://joystick.tv/u/" },
    { key: "patreon", label: "Patreon", baseUrl: "https://www.patreon.com/" },
  ];

  
  const AVATAR_FOLDERS = { avatarslarge: "avatarsLarge", avatarsx: "avatarsX", avatarsb: "avatarsB" };

  
  
  
  
  const LIVE_STATUS_PLATFORMS = [
    { key: "fansly", jsonUrl: "https://cdn.spicyvtubers.com/fansly/live.json" },
    { key: "rplay", jsonUrl: "https://cdn.spicyvtubers.com/rplay/live.json" },
  ];
  const LIVE_STALE_MS = 24 * 60 * 60 * 1000;

  
  
  
  async function loadLiveLogins(jsonUrl) {
    try {
      
      const res = await fetch(`${jsonUrl}?t=${Date.now()}`);
      if (!res.ok) return new Set();
      const data = await res.json();
      if (!Array.isArray(data)) return new Set();
      const now = Date.now();
      return new Set(
        data
          .filter((entry) => entry && typeof entry.login === "string" && now - entry.startedAt <= LIVE_STALE_MS)
          .map((entry) => entry.login.toLowerCase())
      );
    } catch (err) {
      console.error(`Failed to load ${jsonUrl}:`, err);
      return new Set();
    }
  }

  
  async function loadAllLiveLogins() {
    const entries = await Promise.all(
      LIVE_STATUS_PLATFORMS.map(async (platform) => [platform.key, await loadLiveLogins(platform.jsonUrl)])
    );
    return Object.fromEntries(entries);
  }

  
  let dataJsonPromise = null;
  function loadDataJson() {
    if (!dataJsonPromise) {
      dataJsonPromise = fetch("/data.json").then((response) => (response.ok ? response.json() : null));
    }
    return dataJsonPromise;
  }

  
  
  function normalizeAccount(c) {
    if (!c || typeof c.slug !== "string" || c.slug.trim() === "") return null;
    const slug = c.slug.trim().toLowerCase();
    const channel = typeof c.channel === "string" && c.channel.trim() !== "" ? c.channel.trim() : slug;
    return { ...c, channel, channelLower: slug };
  }

  
  function accountNameSearchText(c) {
    return [c.channel, c.channelLower, ...CHANNEL_PLATFORM_KEYS.map((key) => c[key])]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
  }

  
  
  
  let accountsJsonPromise = null;
  function loadAccountsJson() {
    if (!accountsJsonPromise) {
      accountsJsonPromise = fetch("/accounts.json")
        .then((response) => (response.ok ? response.json() : Promise.reject(new Error(`HTTP ${response.status}`))))
        .then((data) =>
          data
            .map(normalizeAccount)
            .filter(Boolean)
            .map((c) => ({ ...c, nameSearchText: accountNameSearchText(c) }))
            .sort((a, b) => a.channel.toLowerCase().localeCompare(b.channel.toLowerCase()))
        )
        .catch((err) => {
          console.error("Failed to load accounts.json:", err);
          return [];
        });
    }
    return accountsJsonPromise;
  }

  const PAGE_SEARCH_MAX_RESULTS = 8;

  function buildPageSearchResultHtml(creator) {
    const avatarSrc = getAvatarSrc(creator);
    const avatarImgHtml = avatarSrc
      ? `<img src="/${avatarSrc}" alt="" loading="lazy">`
      : "";
    const href = `/c/${encodeURIComponent(creator.channelLower)}/`;
    return (
      `<a class="page-search-result" href="${href}">` +
      `<span class="page-search-result-avatar">${avatarImgHtml}</span>` +
      `<span class="page-search-result-name">${escapeHtml(creator.channel)}</span>` +
      `</a>`
    );
  }

  
  
  
  
  function initPageSearch() {
    const headerWrap = document.getElementById("header-search-wrap");
    const toggleBtn = document.getElementById("header-search-btn");
    const panel = document.getElementById("page-search-panel");
    const input = document.getElementById("page-search-input");
    const results = document.getElementById("page-search-results");
    if (!headerWrap || !toggleBtn || !panel || !input || !results) return;

    let creators = null;

    function showResults() {
      results.hidden = false;
    }

    function hideResults() {
      results.hidden = true;
    }

    function openPanel() {
      closeOtherHeaderDropdowns(closePanel);
      panel.hidden = false;
      toggleBtn.setAttribute("aria-expanded", "true");
      input.focus();
    }

    function closePanel() {
      panel.hidden = true;
      toggleBtn.setAttribute("aria-expanded", "false");
    }

    headerDropdownClosers.push(closePanel);

    function renderResults(query) {
      const matches = creators.filter((c) => c.nameSearchText.includes(query)).slice(0, PAGE_SEARCH_MAX_RESULTS);
      results.innerHTML = matches.length
        ? matches.map(buildPageSearchResultHtml).join("")
        : '<p class="page-search-empty">No creators found.</p>';
      showResults();
    }

    toggleBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (panel.hidden) openPanel();
      else closePanel();
    });

    input.addEventListener("input", async () => {
      const query = input.value.trim().toLowerCase();
      if (!query) {
        hideResults();
        return;
      }
      if (!creators) creators = await loadAccountsJson();
      
      if (input.value.trim().toLowerCase() !== query) return;
      renderResults(query);
    });

    
    
    document.addEventListener("click", (e) => {
      if (!panel.hidden && !headerWrap.contains(e.target)) closePanel();
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !panel.hidden) {
        closePanel();
        toggleBtn.focus();
      }
    });
  }

  function escapeHtml(str) {
    const div = document.createElement("div");
    div.textContent = str;
    return div.innerHTML;
  }

  
  
  
  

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

  function profileLink(baseUrl, handle, ...pathSegments) {
    const segments = [handle, ...pathSegments].filter(Boolean).map(encodeURIComponent);
    return `${baseUrl}${segments.join("/")}`;
  }

  function pillLink(className, href, title, iconKey, label) {
    const iconAttr = iconKey ? ` data-icon="${iconKey}"` : "";
    return `<a class="${className}"${iconAttr} href="${href}" target="_blank" rel="noopener noreferrer" title="${escapeHtml(title)}">${escapeHtml(label)}</a>`;
  }

  function getOtherLinks(creator) {
    if (!Array.isArray(creator.other)) return [];
    return creator.other.flatMap((entry) =>
      Object.entries(entry || {})
        .filter(([, url]) => url)
        .map(([label, url]) => ({ label, url }))
    );
  }

  function isSimpleMedia(value) {
    return String(value || "").toLowerCase() === "simple";
  }

  function getAvatarFolder(creator) {
    return AVATAR_FOLDERS[String(creator.avatar || "").trim().toLowerCase()] || "avatarsLarge";
  }

  
  
  
  function getAvatarSrc(creator) {
    if (isSimpleMedia(creator.avatar)) {
      return null;
    }
    const avatarFolder = getAvatarFolder(creator);
    const avatarBaseName = getAvatarBaseName(creator, avatarFolder);
    return `${avatarFolder}/${encodeURIComponent(avatarBaseName)}.webp`;
  }

  function getAvatarBaseName(creator, folder) {
    if (folder === "avatarsX") {
      const firstXHandle = Array.isArray(creator.xHandles) ? creator.xHandles.find(Boolean) : "";
      if (firstXHandle) return firstXHandle.toLowerCase();
    }

    if (folder === "avatarsB") {
      const bskyName = Array.isArray(creator.bskyHandle) ? creator.bskyHandle[0] : "";
      if (bskyName) return String(bskyName).toLowerCase();
    }

    return creator.channelLower;
  }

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

  async function renderStats() {
    let stats = {};
    try {
      stats = (await loadDataJson()) || {};
    } catch (err) {
      console.error("Failed to load data.json:", err);
    }
    const format = (n) => (n || 0).toLocaleString();
    siteStats.innerHTML =
      `<strong>${format(stats.spicyLinks)}</strong> Spicy Links · ` +
      `<strong>${format(stats.twitterBsky)}</strong> X/Bsky · ` +
      `<strong>${format(stats.socials)}</strong> Socials`;
  }

  (() => {
    const wrap = document.getElementById("get-extension-wrap");
    const toggleBtn = document.getElementById("get-extension-btn");
    const menu = document.getElementById("get-extension-menu");
    if (!wrap || !toggleBtn || !menu) return;

    Object.entries(EXTENSION_URLS).forEach(([browser, url]) => {
      const option = document.getElementById(`get-extension-${browser}`);
      if (!option) return;
      if (url) {
        option.href = url;
        option.removeAttribute("aria-disabled");
      } else {
        option.href = "#";
        option.setAttribute("aria-disabled", "true");
      }
    });

    const EXTENSION_VERSION_KEYS = { chrome: "chromeVersion", firefox: "firefoxVersion" };
    loadDataJson()
      .then((data) => {
        if (!data) return;
        Object.entries(EXTENSION_VERSION_KEYS).forEach(([browser, key]) => {
          const option = document.getElementById(`get-extension-${browser}`);
          const versionEl = option && option.querySelector(".get-extension-version");
          if (versionEl && data[key]) versionEl.textContent = data[key];
        });
      })
      .catch((err) => console.error("Failed to load data.json:", err));

    function closeMenu() {
      menu.hidden = true;
      toggleBtn.setAttribute("aria-expanded", "false");
    }

    function openMenu() {
      closeOtherHeaderDropdowns(closeMenu);
      menu.hidden = false;
      toggleBtn.setAttribute("aria-expanded", "true");
    }

    headerDropdownClosers.push(closeMenu);

    toggleBtn.addEventListener("click", (event) => {
      event.stopPropagation();
      if (menu.hidden) {
        openMenu();
      } else {
        closeMenu();
      }
    });

    menu.addEventListener("click", (event) => {
      const option = event.target.closest(".get-extension-option");
      if (option && option.getAttribute("aria-disabled") === "true") {
        event.preventDefault();
      }
    });

    document.addEventListener("click", (event) => {
      if (!menu.hidden && !wrap.contains(event.target)) {
        closeMenu();
      }
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !menu.hidden) {
        closeMenu();
        toggleBtn.focus();
      }
    });
  })();

  
  (() => {
    const wrap = document.getElementById("fansly-nav-wrap");
    const toggleBtn = document.getElementById("fansly-nav-btn");
    const menu = document.getElementById("fansly-nav-menu");
    if (!wrap || !toggleBtn || !menu) return;

    function closeMenu() {
      menu.hidden = true;
      toggleBtn.setAttribute("aria-expanded", "false");
    }

    function openMenu() {
      closeOtherHeaderDropdowns(closeMenu);
      menu.hidden = false;
      toggleBtn.setAttribute("aria-expanded", "true");
    }

    headerDropdownClosers.push(closeMenu);

    toggleBtn.addEventListener("click", (event) => {
      event.stopPropagation();
      if (menu.hidden) {
        openMenu();
      } else {
        closeMenu();
      }
    });

    document.addEventListener("click", (event) => {
      if (!menu.hidden && !wrap.contains(event.target)) {
        closeMenu();
      }
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !menu.hidden) {
        closeMenu();
        toggleBtn.focus();
      }
    });
  })();

  
  (() => {
    const criteriaToggleBtn = document.getElementById("criteria-toggle-btn");
    const criteriaContent = document.getElementById("criteria-content");
    if (!criteriaToggleBtn || !criteriaContent) return;

    criteriaToggleBtn.addEventListener("click", () => {
      const isHidden = criteriaContent.hidden;
      if (isHidden && !criteriaContent.dataset.loaded) {
        
        
        const template = document.getElementById("criteria-content-template");
        if (template) {
          criteriaContent.appendChild(template.content.cloneNode(true));
          criteriaContent.dataset.loaded = "true";
        }
      }
      criteriaContent.hidden = !isHidden;
      criteriaToggleBtn.classList.toggle("expanded", isHidden);
      criteriaToggleBtn.setAttribute("aria-expanded", String(isHidden));
    });
  })();

  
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
          const isLive = liveLoginsByPlatform[platform.key].has(creator.channelLower);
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
      if (Date.now() - lastLiveFetchAt >= LIVE_REFETCH_INTERVAL_MS) {
        lastLiveFetchAt = Date.now();
        applyLiveStatus(await loadAllLiveLogins());
      }
      liveFilterActive = !liveFilterActive;
      liveFilterBtn.classList.toggle("is-active", liveFilterActive);
      liveFilterBtn.setAttribute("aria-pressed", String(liveFilterActive));
      update();
    });

    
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

    async function init() {
      let liveLoginsByPlatform = {};
      try {
        const [response, liveData] = await Promise.all([fetch("/accounts.json"), loadAllLiveLogins()]);
        liveLoginsByPlatform = liveData;
        lastLiveFetchAt = Date.now();
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = await response.json();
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
        resultCount.textContent = "Couldn't load creator data.";
        emptyState.hidden = false;
        emptyState.textContent =
          "Couldn't load accounts.json (if opening this file directly, serve it via a local web server).";
        return;
      }
      update();
      tableSection.hidden = false;
      if (siteFooter) siteFooter.hidden = false;
    }

    init();
    renderStats();
  }

  
  function initCreatorPage() {
    renderStats();
    initPageSearch();
    initStreamTabs();
    initFanslyGraphs();
    initStreamHistory();
    applyCreatorPageLiveStatus();
  }

  
  
  
  async function applyCreatorPageLiveStatus() {
    const slug = document.body.dataset.slug;
    if (!slug) return;
    const liveLoginsByPlatform = await loadAllLiveLogins();
    LIVE_STATUS_PLATFORMS.forEach((platform) => {
      if (!liveLoginsByPlatform[platform.key].has(slug)) return;
      const pill = document.querySelector(`.spice-handles .spice-pill[data-icon="${platform.key}"]`);
      if (pill) pill.classList.add(`is-live-${platform.key}`);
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
      const liveRes = await fetch(`${base}live.json?t=${Date.now()}`, { cache: "no-store" });
      if (!liveRes.ok) return null;
      const live = await liveRes.json();
      const entry = Array.isArray(live) ? live.find((e) => e && String(e.accountId) === accountId) : null;
      if (!entry) return null;

      const historyRes = await fetch(`${base}${encodeURIComponent(accountId)}.json?t=${Date.now()}`, { cache: "no-store" });
      if (!historyRes.ok) return null;
      const history = await historyRes.json();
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

  function formatStreamTimestamp(ms) {
    if (typeof ms !== "number") return "—";
    return new Date(ms).toLocaleString(undefined, {
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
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
      const res = await fetch(`${platformConfig.cdnBase}${encodeURIComponent(slug)}.json`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const rawStreams = await res.json();
      if (!Array.isArray(rawStreams)) throw new Error("Unexpected response shape");

      if (rawStreams.length === 0) {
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
      
      showNoStreamDataMessage(container);
    }
  }

  
  
  function initStreamHistory() {
    document.querySelectorAll(".stream-history-panel").forEach((container) => loadStreamHistory(container));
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

    try {
      const res = await fetch(WEEKLY_STATS_URL, { cache: "no-store" });
      if (!res.ok) throw new Error("bad status");
      const data = await res.json();
      const buckets = Array.isArray(data && data.buckets) ? data.buckets : [];
      if (buckets.length === 0) {
        showInsightsEmptyMessage(summaryRoot, tabsRoot, graphRoot);
        return;
      }
      renderInsights(summaryRoot, tabsRoot, graphRoot, buckets);
    } catch (err) {
      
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

  

  const LEADERBOARD_BASE = "https://cdn.spicyvtubers.com/fansly/leaderboard/";
  const LEADERBOARD_MONTH_KEY_RE = /^[a-z]{3}_\d{4}$/;
  const LEADERBOARD_MONTH_NAMES = {
    jan: "January", feb: "February", mar: "March", apr: "April", may: "May", jun: "June",
    jul: "July", aug: "August", sep: "September", oct: "October", nov: "November", dec: "December",
  };
  const LEADERBOARD_FANSLY_JSON_URL = "/fansly.json";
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
  const leaderboardAvatarImages = new Map(); 
  let leaderboardChart = null; 
  let leaderboardDom = null;

  let leaderboardMonthBase = LEADERBOARD_BASE;

  
  
  async function loadLeaderboardMonths() {
    try {
      const data = await loadDataJson();
      const months = data && Array.isArray(data.leaderboard_months) ? data.leaderboard_months : [];
      return months.filter((m) => typeof m === "string" && LEADERBOARD_MONTH_KEY_RE.test(m));
    } catch (err) {
      return [];
    }
  }

  function leaderboardMonthUrl(month) {
    return `${LEADERBOARD_BASE}${month}/`;
  }

  
  function leaderboardMonthLabel(month) {
    const [mon, year] = month.split("_");
    return `${LEADERBOARD_MONTH_NAMES[mon] || mon} ${year}`;
  }

  
  
  async function fetchLeaderboardLive() {
    const months = await loadLeaderboardMonths();
    const requested = new URLSearchParams(window.location.search).get("month");
    const month = months.includes(requested) ? requested : months[months.length - 1];
    if (!month) throw new Error("no leaderboard months");
    leaderboardMonthBase = leaderboardMonthUrl(month);
    renderLeaderboardMonthSwitcher(months, month);
    return fetch(`${leaderboardMonthBase}live.json?t=${Date.now()}`, { cache: "no-store" });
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

  
  async function loadLeaderboardIndexedLogins() {
    try {
      const res = await fetch(`${LEADERBOARD_FANSLY_JSON_URL}?t=${Date.now()}`);
      if (!res.ok) throw new Error("bad status");
      const list = await res.json();
      if (!Array.isArray(list)) return new Map();
      return new Map(
        list
          .filter((e) => e && e.id != null && typeof e.login === "string")
          .map((e) => [String(e.id), e.login.toLowerCase()])
      );
    } catch (err) {
      return new Map();
    }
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

    let liveRows;
    let ctx;
    try {
      const [res, indexedLogins, accounts, statsList, liveLogins] = await Promise.all([
        fetchLeaderboardLive(),
        loadLeaderboardIndexedLogins(),
        loadAccountsJson(),
        loadTopCreatorsData(),
        loadLiveLogins(LIVE_STATUS_PLATFORMS.find((p) => p.key === "fansly").jsonUrl),
      ]);
      if (!res.ok) throw new Error("bad status");
      liveRows = await res.json();
      ctx = {
        indexedLogins,
        creatorsBySlug: new Map(accounts.map((c) => [c.channelLower, c])),
        statsById: new Map((statsList || []).filter((e) => e && e.id != null).map((e) => [String(e.id), e])),
        liveLogins,
      };
    } catch (err) {
      showLeaderboardEmptyMessage();
      return;
    }
    if (!Array.isArray(liveRows) || liveRows.length === 0) {
      showLeaderboardEmptyMessage();
      return;
    }

    leaderboardEntries = liveRows
      .filter((e) => e && e.accountId != null)
      .sort((a, b) => a.rank - b.rank)
      .map((e) => enrichLeaderboardEntry(e, ctx));

    renderLeaderboardList();
    renderLeaderboardGraph();
    bindLeaderboardEvents(dom);

    await selectTopRankedLeaderboardEntries();
  }

  function bindLeaderboardEvents(dom) {
    dom.list.addEventListener("click", (e) => {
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

  function leaderboardAvatarHtml(entry, extraClass = "") {
    const img = entry.avatarSrc
      ? `<img class="avatar-img" src="/${entry.avatarSrc}" alt="" decoding="async" loading="lazy">`
      : "";
    return (
      `<span class="lb-avatar${extraClass ? " " + extraClass : ""}${entry.isLive ? " is-live" : ""}" style="--lb-hue:${entry.hue}">` +
      `<span class="lb-avatar-initials" aria-hidden="true">${escapeHtml(entry.initials)}</span>${img}</span>`
    );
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
    const isExpanded = leaderboardExpanded.has(accountId);
    row.classList.toggle("is-selected", isSelected);
    row.classList.toggle("is-expanded", isExpanded);
    if (isSelected) row.style.setProperty("--chip-color", leaderboardColorFor(accountId));
    else row.style.removeProperty("--chip-color");
    row.querySelector(".lb-toggle")?.setAttribute("aria-expanded", String(isExpanded));
    const details = row.querySelector(".lb-details");
    if (!details) return;
    details.hidden = !isExpanded;
    if (isExpanded) {
      details.innerHTML = buildLeaderboardDetailsHtml(leaderboardEntryById(accountId));
      drawLeaderboardSparkline(accountId);
    } else {
      details.innerHTML = "";
    }
  }

  async function ensureLeaderboardHistory(accountId) {
    if (leaderboardHistoryCache.has(accountId)) return leaderboardHistoryCache.get(accountId);
    try {
      const res = await fetch(`${leaderboardMonthBase}${encodeURIComponent(accountId)}.json?t=${Date.now()}`, { cache: "no-store" });
      if (!res.ok) throw new Error("bad status");
      const data = await res.json();
      const points = (Array.isArray(data) ? data : [])
        .filter((p) => Array.isArray(p) && typeof p[0] === "number" && typeof p[1] === "number")
        .sort((a, b) => a[0] - b[0]);
      leaderboardHistoryCache.set(accountId, points);
      return points;
    } catch (err) {
      leaderboardHistoryCache.set(accountId, []);
      return [];
    }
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

    const graphNote = !leaderboardSelected.has(entry.accountId)
      ? `<p class="lb-detail-note">The graph is full (${LEADERBOARD_MAX_SELECTED} max) — remove a creator from it to compare this one.</p>`
      : "";

    return (
      `<div class="lb-details-grid">${tiles.join("")}</div>` +
      (points.length > 1
        ? `<div class="lb-spark-wrap"><canvas class="lb-spark" aria-label="Rank history sparkline" role="img"></canvas></div>`
        : stats
          ? ""
          : '<p class="lb-detail-note">No rank history yet for this account.</p>') +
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
    const toAdd = entries.filter((e) => !leaderboardExpanded.has(e.accountId));
    if (toAdd.length === 0) return;
    toAdd.forEach((e) => leaderboardExpanded.add(e.accountId));
    await Promise.all(toAdd.map((e) => ensureLeaderboardHistory(e.accountId)));
    for (const entry of toAdd) {
      if (!leaderboardExpanded.has(entry.accountId)) continue; 
      if (leaderboardSelected.size < LEADERBOARD_MAX_SELECTED) {
        leaderboardSelected.set(entry.accountId, entry);
        assignLeaderboardColor(entry.accountId);
      }
      updateLeaderboardRowState(entry.accountId);
    }
    renderLeaderboardLegend();
    renderLeaderboardGraph();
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
    const ids = Array.from(leaderboardExpanded);
    leaderboardExpanded.clear();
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

  
  
  
  

  const OVERLAY_VIEW_PATH = "/leaderboard/overlay/view/";
  const OVERLAY_CURRENT_URL = `${LEADERBOARD_BASE}current.json`;
  const OVERLAY_DEFAULTS = { style: "pill", move: "day", spark: "day", cd: "1", accent: "#2698f5", title: "Rank", scale: "1" };
  const OVERLAY_MAX_RESULTS = 8;

  
  
  async function loadOverlayAccounts() {
    const [current, indexedLogins, accounts] = await Promise.all([
      fetch(`${OVERLAY_CURRENT_URL}?t=${Date.now()}`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      loadLeaderboardIndexedLogins(),
      loadAccountsJson(),
    ]);
    let month = current && LEADERBOARD_MONTH_KEY_RE.test(current.month) ? current.month : null;
    if (!month) month = (await loadLeaderboardMonths()).pop() || null;
    let liveRows = [];
    if (month) {
      try {
        const res = await fetch(`${leaderboardMonthUrl(month)}live.json?t=${Date.now()}`, { cache: "no-store" });
        if (res.ok) liveRows = await res.json();
      } catch (err) {
        liveRows = [];
      }
    }
    const ctx = {
      indexedLogins,
      creatorsBySlug: new Map(accounts.map((c) => [c.channelLower, c])),
      statsById: new Map(),
      liveLogins: new Set(),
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
      if (initialParams.get("cd") === "0") f.cd.checked = false;
      if (initialParams.has("title")) f.title.value = initialParams.get("title").slice(0, 40);
      const accent = initialParams.get("accent");
      if (accent && /^[0-9a-f]{6}$/i.test(accent)) dom.accent.value = `#${accent.toLowerCase()}`;
      const scale = Number(initialParams.get("scale"));
      if (scale >= 0.5 && scale <= 3) dom.scale.value = String(scale);
    }

    function update() {
      dom.scaleValue.textContent = `${Math.round(Number(dom.scale.value) * 100)}%`;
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
          ? '<p class="overlay-note">Not in the current top 500, so the overlay shows "Unranked" until this account ranks.</p>'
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

    dom.search.addEventListener("input", renderResults);
    dom.search.addEventListener("focus", renderResults);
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
      const w = Math.ceil(width / 10) * 10;
      const h = Math.ceil(height / 10) * 10;
      dom.size.textContent = `Suggested OBS source size: ${w} × ${h}`;
    });

    applyInitialOptions();
    update();

    entries = await loadOverlayAccounts();
    dom.search.disabled = false;
    dom.search.placeholder = entries.length ? "Search by name or @username…" : "Couldn't load accounts";
    const initialId = initialParams.get("id");
    const initial = initialId ? entries.find((e) => e.accountId === initialId) : null;
    if (initial) {
      selectEntry(initial);
    } else if (initialId && /^\d{1,30}$/.test(initialId)) {
      
      selectEntry({ accountId: initialId, rank: null, name: `Account ${initialId}`, usernameLabel: "", isIndexed: false, initials: "?", hue: leaderboardHue(initialId) });
    }
  }

  

  const TOPCREATORS_DATA_URL = "https://cdn.spicyvtubers.com/fansly/data.json";
  const TOPCREATORS_INITIAL_ROWS = 100;
  const TOPCREATORS_LOAD_BATCH_SIZE = 200;
  const TOPSTREAMERS_DATA_URL = "https://cdn.spicyvtubers.com/fansly/streamers.json";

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
      const res = await fetch(`${TOPCREATORS_DATA_URL}?t=${Date.now()}`);
      if (!res.ok) return null;
      const data = await res.json();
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

  function topCreatorStatCell(className, label, icon, valueHtml) {
    return `<td data-label="${label}" class="topcreator-stat ${className}" title="${label}">${icon}${valueHtml}</td>`;
  }

  function formatStatNumber(value) {
    return typeof value === "number" ? value.toLocaleString() : "—";
  }

  function formatNonZeroStat(value) {
    return typeof value === "number" && value !== 0 ? value.toLocaleString() : "—";
  }

  
  function buildRankedCreatorLeadCells(creator) {
    const avatarSrc = getAvatarSrc(creator);
    const avatarImgHtml = avatarSrc
      ? `<img class="avatar-img" src="/${avatarSrc}" alt="" decoding="async" loading="lazy">`
      : "";
    const rankHtml = creator.position ? `<span class="topcreator-rank">#${creator.position}</span>` : "";
    const fanslyHref = profileLink("https://fansly.com/", creator.fansly, creator.fanslyRef || "spicy");
    const fanslyText = creator.fansly.toLowerCase();
    const fanslyPill = pillLink(
      creator.isLive ? "spice-pill is-live-fansly" : "spice-pill",
      fanslyHref,
      `Fansly: ${fanslyText}`,
      "fansly",
      fanslyText
    );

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

    let lastStreamedHtml;
    if (creator.isLive) {
      lastStreamedHtml = `<span class="topcreator-live"><span class="live-dot" aria-hidden="true"></span>Live now</span>`;
    } else if (typeof creator.lastStartedAt === "number") {
      lastStreamedHtml = `<span title="${escapeHtml(formatStreamTimestamp(creator.lastStartedAt))}">${escapeHtml(formatRelativeTime(creator.lastStartedAt))}</span>`;
    } else {
      lastStreamedHtml = "—";
    }

    tr.innerHTML =
      buildRankedCreatorLeadCells(creator) +
      topCreatorStatCell("col-followers", "Followers", TOPCREATOR_STAT_ICONS.followers, formatStatNumber(creator.followers)) +
      topCreatorStatCell("col-likes", "Likes", TOPCREATOR_STAT_ICONS.likes, formatStatNumber(creator.likes)) +
      `<td data-label="Last Streamed" class="topcreator-stat col-last-streamed">${TOPCREATOR_STAT_ICONS.lastStreamed}${lastStreamedHtml}</td>`;
    return tr;
  }

  function buildTopStreamerRow(creator) {
    const tr = document.createElement("tr");
    const hours = typeof creator.hours === "number" ? `${creator.hours.toLocaleString()}h` : "—";
    tr.innerHTML =
      buildRankedCreatorLeadCells(creator) +
      topCreatorStatCell("col-avg-viewers", "Avg viewers", TOPCREATOR_STAT_ICONS.avgViewers, formatNonZeroStat(creator.avgViewers)) +
      topCreatorStatCell("col-max-viewers", "Max viewers", TOPCREATOR_STAT_ICONS.maxViewers, formatNonZeroStat(creator.maxViewers)) +
      topCreatorStatCell("col-streams", "Streams", TOPCREATOR_STAT_ICONS.streams, formatNonZeroStat(creator.streams)) +
      topCreatorStatCell("col-hours", "Hours streamed", TOPCREATOR_STAT_ICONS.lastStreamed, hours);
    return tr;
  }

  async function initTopCreatorsPage() {
    initPageSearch();

    const resultCount = document.getElementById("topcreators-result-count");
    if (!resultCount) return;

    const [accounts, data, fanslyLiveLogins] = await Promise.all([
      loadAccountsJson(),
      loadTopCreatorsData(),
      loadLiveLogins(LIVE_STATUS_PLATFORMS.find((p) => p.key === "fansly").jsonUrl),
    ]);
    if (!data || accounts.length === 0) {
      resultCount.textContent = "Top creators data is unavailable right now.";
      return;
    }

    const dataByLogin = new Map(data.filter((e) => e && typeof e.login === "string").map((e) => [e.login.toLowerCase(), e]));
    const creators = accounts
      .filter((c) => typeof c.fansly === "string" && c.fansly.trim() !== "")
      .map((c) => {
        const entry = dataByLogin.get(c.channelLower);
        const lastStartedAt = typeof entry?.lastStartedAt === "number" ? entry.lastStartedAt : null;
        return {
          ...c,
          followers: typeof entry?.followers === "number" ? entry.followers : null,
          likes: typeof entry?.likes === "number" ? entry.likes : null,
          lastStartedAt,
          isLive: fanslyLiveLogins.has(c.channelLower),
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

  async function loadTopStreamersData() {
    try {
      const res = await fetch(`${TOPSTREAMERS_DATA_URL}?t=${Date.now()}`);
      if (!res.ok) return null;
      const data = await res.json();
      return Array.isArray(data?.creators) ? data.creators : null;
    } catch (err) {
      console.error(`Failed to load ${TOPSTREAMERS_DATA_URL}:`, err);
      return null;
    }
  }

  async function initTopStreamersPage() {
    initPageSearch();

    const resultCount = document.getElementById("topcreators-result-count");
    if (!resultCount) return;

    const [accounts, data, liveLogins] = await Promise.all([loadAccountsJson(), loadTopStreamersData(), loadAllLiveLogins()]);
    if (!data || accounts.length === 0) {
      resultCount.textContent = "Top streamers data is unavailable right now.";
      return;
    }

    const accountsByLogin = new Map(
      accounts.filter((c) => typeof c.fansly === "string" && c.fansly.trim() !== "").map((c) => [c.channelLower, c])
    );
    
    const ordered = data
      .filter((e) => e && typeof e.login === "string" && accountsByLogin.has(e.login.toLowerCase()))
      .sort((a, b) => a.rank - b.rank)
      .map((e, i) => {
        const c = accountsByLogin.get(e.login.toLowerCase());
        return {
          ...c,
          position: i + 1,
          avgViewers: e.avgViewers,
          maxViewers: e.maxViewers,
          streams: e.streams,
          hours: e.hours,
          isLive: liveLogins.fansly?.has(c.channelLower) === true,
          searchText: `${c.nameSearchText} ${c.fansly}`.toLowerCase(),
        };
      });

    initRankedCreatorList(ordered, buildTopStreamerRow);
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

  
  window.initIndex = initIndex;
  window.initCreatorPage = initCreatorPage;
  window.initInsights = initInsightsPage;
  window.initLeaderboard = initLeaderboardPage;
  window.initLeaderboardOverlay = initLeaderboardOverlayPage;
  window.initTopCreators = initTopCreatorsPage;
  window.initTopStreamers = initTopStreamersPage;
})();