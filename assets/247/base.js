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

const FETCH_TIMEOUT_MS = 10 * 1000;
const FETCH_RETRY_DELAY_MS = 400;

async function fetchJsonOnce(url, options) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status} for ${url}`), { status: res.status });
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}





async function fetchJson(url, options = {}) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fetchJsonOnce(url, options);
    } catch (err) {
      if (err.status >= 400 && err.status < 500) return null;
      if (attempt >= 1) throw err;
      await new Promise((resolve) => setTimeout(resolve, FETCH_RETRY_DELAY_MS));
    }
  }
}


function showLoadError(el, message, onRetry, { tag = "span", className = "" } = {}) {
  el.innerHTML =
    `<${tag} class="load-error${className ? ` ${className}` : ""}">${escapeHtml(message)} ` +
    `<button type="button" class="load-retry-btn">Retry</button></${tag}>`;
  el.querySelector(".load-retry-btn").addEventListener("click", onRetry, { once: true });
}




const RETURN_REFRESH_MS = 5 * 60 * 1000;
function onReturnAfterAway(callback) {
  let hiddenAt = document.hidden ? Date.now() : null;
  const markHidden = () => {
    if (hiddenAt === null) hiddenAt = Date.now();
  };
  const checkReturn = () => {
    if (hiddenAt === null || document.hidden) return;
    const awayMs = Date.now() - hiddenAt;
    hiddenAt = null;
    if (awayMs >= RETURN_REFRESH_MS) callback();
  };
  document.addEventListener("visibilitychange", () => (document.hidden ? markHidden() : checkReturn()));
  window.addEventListener("pagehide", markHidden);
  window.addEventListener("pageshow", (e) => e.persisted && checkReturn());
}




async function fetchLiveLogins(jsonUrl) {
  
  const data = await fetchJson(`${jsonUrl}?t=${Date.now()}`);
  if (!Array.isArray(data)) return new Set();
  const now = Date.now();
  return new Set(
    data
      .filter((entry) => entry && typeof entry.login === "string" && now - entry.startedAt <= LIVE_STALE_MS)
      .map((entry) => entry.login.toLowerCase())
  );
}


async function loadLiveLogins(jsonUrl) {
  try {
    return await fetchLiveLogins(jsonUrl);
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




async function refreshAllLiveLogins() {
  const entries = await Promise.all(
    LIVE_STATUS_PLATFORMS.map(async (platform) => [platform.key, await fetchLiveLogins(platform.jsonUrl).catch(() => null)])
  );
  return Object.fromEntries(entries);
}



let dataJsonPromise = null;
function loadDataJson() {
  if (!dataJsonPromise) {
    dataJsonPromise = fetchJson("/data.json").catch((err) => {
      dataJsonPromise = null;
      throw err;
    });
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
    accountsJsonPromise = fetchJson("/accounts.json")
      .then((data) => {
        if (!Array.isArray(data)) throw new Error("accounts.json unavailable");
        return data
          .map(normalizeAccount)
          .filter(Boolean)
          .map((c) => ({ ...c, nameSearchText: accountNameSearchText(c) }))
          .sort((a, b) => a.channel.toLowerCase().localeCompare(b.channel.toLowerCase()));
      })
      .catch((err) => {
        console.error("Failed to load accounts.json:", err);
        accountsJsonPromise = null;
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
    if (!creators) {
      const list = await loadAccountsJson();
      if (list.length) creators = list;
    }
    
    if (input.value.trim().toLowerCase() !== query) return;
    if (!creators) {
      
      results.innerHTML = `<p class="page-search-empty">Couldn't load creators — keep typing to try again.</p>`;
      showResults();
      return;
    }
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

const LEADERBOARD_BASE = "https://cdn.spicyvtubers.com/fansly/leaderboard/";
const LEADERBOARD_MONTH_KEY_RE = /^[a-z]{3}_\d{4}$/;
const LEADERBOARD_MONTH_NAMES = {
  jan: "January", feb: "February", mar: "March", apr: "April", may: "May", jun: "June",
  jul: "July", aug: "August", sep: "September", oct: "October", nov: "November", dec: "December",
};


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

const FANSLY_LIVE_URL = LIVE_STATUS_PLATFORMS.find((p) => p.key === "fansly").jsonUrl;
