(() => {
  'use strict';

  const FAVORITES_STORAGE_KEY = 'free-tv-hub:favorites';
  const LAST_CHANNEL_STORAGE_KEY = 'free-tv-hub:last-channel';

  const state = {
    channels: [],
    filteredChannels: [],
    categories: [],
    languages: [],
    activeCategory: 'All',
    activeLanguage: 'All',
    searchQuery: '',
    currentChannelId: null,
    favorites: new Set(),
    hls: null,
    toastTimer: null,
    playRequestId: 0,
  };

  const els = {
    searchInput: document.getElementById('search-input'),
    searchClearBtn: document.getElementById('search-clear-btn'),
    copyM3uBtn: document.getElementById('copy-m3u-btn'),
    downloadM3uLink: document.getElementById('download-m3u-link'),
    videoPlayer: document.getElementById('video-player'),
    playerStage: document.getElementById('player-stage'),
    loadingOverlay: document.getElementById('loading-overlay'),
    loadingText: document.getElementById('loading-text'),
    errorBanner: document.getElementById('error-banner'),
    errorTitle: document.getElementById('error-title'),
    errorMessage: document.getElementById('error-message'),
    retryBtn: document.getElementById('retry-btn'),
    openStreamLink: document.getElementById('open-stream-link'),
    nowPlayingBadge: document.getElementById('now-playing-badge'),
    nowPlayingTitle: document.getElementById('now-playing-title'),
    liveBadge: document.getElementById('live-badge'),
    liveBadgeText: document.getElementById('live-badge-text'),
    metaCountry: document.getElementById('meta-country'),
    metaCategory: document.getElementById('meta-category'),
    metaLanguage: document.getElementById('meta-language'),
    nowPlayingFavBtn: document.getElementById('now-playing-fav-btn'),
    nowPlayingOpenLink: document.getElementById('now-playing-open-link'),
    copyStreamBtn: document.getElementById('copy-stream-btn'),
    prevChannelBtn: document.getElementById('prev-channel-btn'),
    nextChannelBtn: document.getElementById('next-channel-btn'),
    categoryPills: document.getElementById('category-pills'),
    languageFilter: document.getElementById('language-filter'),
    resultsCount: document.getElementById('results-count'),
    channelList: document.getElementById('channel-list'),
    emptyState: document.getElementById('empty-state'),
    emptyStateTitle: document.getElementById('empty-state-title'),
    emptyStateMessage: document.getElementById('empty-state-message'),
    clearFiltersBtn: document.getElementById('clear-filters-btn'),
    toast: document.getElementById('toast'),
    footerM3uUrl: document.getElementById('footer-m3u-url'),
  };

  /* ---------- Utilities ---------- */

  function loadFavorites() {
    try {
      const raw = localStorage.getItem(FAVORITES_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        state.favorites = new Set(parsed.filter((id) => typeof id === 'string'));
      }
    } catch {
      state.favorites = new Set();
    }
  }

  function saveFavorites() {
    try {
      localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify([...state.favorites]));
    } catch {
      // Ignore storage quota or privacy-mode errors.
    }
  }

  function getLastChannelId() {
    try {
      return localStorage.getItem(LAST_CHANNEL_STORAGE_KEY);
    } catch {
      return null;
    }
  }

  function setLastChannelId(id) {
    try {
      if (id) {
        localStorage.setItem(LAST_CHANNEL_STORAGE_KEY, id);
      }
    } catch {
      // Ignore storage errors.
    }
  }

  function getPlaylistUrl() {
    return new URL('./playlist.m3u', window.location.href).href;
  }

  function getInitials(name) {
    const words = String(name || 'TV')
      .replace(/[^a-zA-Z0-9\s]/g, ' ')
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    if (words.length === 0) return 'TV';
    if (words.length === 1) return words[0].slice(0, 3).toUpperCase();
    return (words[0][0] + words[1][0]).toUpperCase();
  }

  function sanitizeColor(hex) {
    if (typeof hex === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(hex.trim())) {
      return hex.trim();
    }
    return '#334155';
  }

  function showToast(message) {
    if (!els.toast) return;
    els.toast.textContent = message;
    els.toast.hidden = false;
    if (state.toastTimer) clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => {
      els.toast.hidden = true;
    }, 2400);
  }

  async function copyToClipboard(text, successMessage) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      showToast(successMessage);
    } catch {
      showToast('Could not copy automatically. Copy manually from the address bar or Download M3U.');
    }
  }

  function createChannelBadgeElement(channel, isLarge = false) {
    const badge = document.createElement('div');
    badge.className = isLarge ? 'channel-badge large' : 'channel-badge';
    badge.style.backgroundColor = sanitizeColor(channel.accent);
    const initials = getInitials(channel.name);

    if (channel.logo) {
      const img = document.createElement('img');
      img.src = channel.logo;
      img.alt = '';
      img.loading = 'lazy';
      img.referrerPolicy = 'no-referrer';
      img.addEventListener('error', () => {
        badge.textContent = initials;
      });
      badge.appendChild(img);
    } else {
      badge.textContent = initials;
    }

    return badge;
  }

  function getChannelById(id) {
    return state.channels.find((ch) => ch.id === id) || null;
  }

  /* ---------- Status & Overlay Helpers ---------- */

  function setStatus(mode, label) {
    els.liveBadge.classList.remove('is-live', 'is-loading', 'is-error', 'is-idle');
    els.liveBadge.classList.add(`is-${mode}`);
    els.liveBadgeText.textContent = label;
  }

  function showLoading(text = 'Connecting to live stream...') {
    els.loadingText.textContent = text;
    els.loadingOverlay.hidden = false;
    els.errorBanner.hidden = true;
    setStatus('loading', 'CONNECTING');
  }

  function hideOverlays() {
    els.loadingOverlay.hidden = true;
    els.errorBanner.hidden = true;
  }

  function showError(title, message, streamUrl) {
    els.loadingOverlay.hidden = true;
    els.errorTitle.textContent = title;
    els.errorMessage.textContent = message;
    if (streamUrl) {
      els.openStreamLink.href = streamUrl;
      els.openStreamLink.hidden = false;
    } else {
      els.openStreamLink.href = '#';
      els.openStreamLink.hidden = true;
    }
    els.errorBanner.hidden = false;
    setStatus('error', 'OFFLINE');
  }

  /* ---------- Now-Playing & Player ---------- */

  function updateNowPlayingBar(channel) {
    if (!channel) {
      els.nowPlayingTitle.textContent = 'Select a channel';
      els.metaCountry.textContent = '—';
      els.metaCategory.textContent = '—';
      els.metaLanguage.textContent = '—';
      els.nowPlayingFavBtn.classList.remove('is-fav');
      els.nowPlayingFavBtn.setAttribute('aria-pressed', 'false');
      els.nowPlayingOpenLink.href = '#';
      return;
    }

    els.nowPlayingBadge.replaceWith(createChannelBadgeElement(channel, true));
    els.nowPlayingBadge = document.querySelector('.now-playing-info .channel-badge');
    els.nowPlayingBadge.id = 'now-playing-badge';

    els.nowPlayingTitle.textContent = channel.name;
    els.metaCountry.textContent = channel.country || 'International';
    els.metaCategory.textContent = channel.category || 'General';
    els.metaLanguage.textContent = channel.language || 'English';

    const isFav = state.favorites.has(channel.id);
    els.nowPlayingFavBtn.classList.toggle('is-fav', isFav);
    els.nowPlayingFavBtn.setAttribute('aria-pressed', String(isFav));
    els.nowPlayingOpenLink.href = channel.streamUrl;
    els.openStreamLink.href = channel.streamUrl;

    document.title = `${channel.name} — India Free TV Hub`;
  }

  function destroyHls() {
    if (state.hls) {
      try {
        state.hls.destroy();
      } catch {
        // Ignore teardown issues.
      }
      state.hls = null;
    }
    els.videoPlayer.pause();
    els.videoPlayer.removeAttribute('src');
    els.videoPlayer.load();
  }

  function attemptPlay(requestId) {
    const playPromise = els.videoPlayer.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        // Autoplay may be blocked by browser policy; user can click play directly.
        if (requestId === state.playRequestId) {
          els.loadingOverlay.hidden = true;
          setStatus('idle', 'CLICK PLAY');
        }
      });
    }
  }

  function playChannel(channel) {
    if (!channel || !channel.streamUrl) return;

    const requestId = ++state.playRequestId;
    state.currentChannelId = channel.id;
    setLastChannelId(channel.id);
    updateNowPlayingBar(channel);
    renderChannelList();

    destroyHls();
    showLoading(`Connecting to ${channel.name}...`);

    const streamUrl = channel.streamUrl;

    if (window.Hls && window.Hls.isSupported()) {
      const hls = new window.Hls({
        enableWorker: true,
        lowLatencyMode: true,
        backBufferLength: 60,
        manifestLoadingTimeOut: 12000,
        manifestLoadingMaxRetry: 1,
      });
      state.hls = hls;

      hls.on(window.Hls.Events.MANIFEST_PARSED, () => {
        if (requestId !== state.playRequestId) return;
        attemptPlay(requestId);
      });

      hls.on(window.Hls.Events.ERROR, (_event, data) => {
        if (requestId !== state.playRequestId || !data || !data.fatal) return;

        let reason = 'This stream may be temporarily offline, blocked by CORS policy, or geo-restricted in your region.';
        if (data.type === window.Hls.ErrorTypes.NETWORK_ERROR) {
          reason = 'Unable to reach the stream (offline, CORS-blocked, or geo-restricted). Try retrying or open the stream URL directly in VLC/browser.';
        } else if (data.type === window.Hls.ErrorTypes.MEDIA_ERROR) {
          reason = 'The browser had trouble decoding this live broadcast. You can retry or open the stream URL directly.';
        }

        destroyHls();
        showError(`Unable to play ${channel.name}`, reason, streamUrl);
      });

      hls.loadSource(streamUrl);
      hls.attachMedia(els.videoPlayer);
    } else if (els.videoPlayer.canPlayType('application/vnd.apple.mpegurl')) {
      // Native HLS fallback (Safari / iOS).
      els.videoPlayer.src = streamUrl;
      attemptPlay(requestId);
    } else {
      showError(
        'HLS playback not supported',
        'Your browser does not support HLS playback directly. Open the stream URL in VLC or a modern browser.',
        streamUrl
      );
    }
  }

  function stepChannel(delta) {
    const pool = state.filteredChannels.length > 0 ? state.filteredChannels : state.channels;
    if (pool.length === 0) return;

    const currentIdx = pool.findIndex((ch) => ch.id === state.currentChannelId);
    const nextIdx = currentIdx === -1 ? 0 : (currentIdx + delta + pool.length) % pool.length;
    playChannel(pool[nextIdx]);
  }

  /* ---------- Filtering & Rendering ---------- */

  function toggleFavorite(channelId) {
    if (!channelId) return;
    if (state.favorites.has(channelId)) {
      state.favorites.delete(channelId);
      showToast('Removed from Favorites');
    } else {
      state.favorites.add(channelId);
      showToast('Added to Favorites');
    }
    saveFavorites();
    renderCategoryPills();
    applyFilters();

    const current = getChannelById(state.currentChannelId);
    if (current && current.id === channelId) {
      updateNowPlayingBar(current);
    }
  }

  function computeCategories() {
    const set = new Set();
    for (const ch of state.channels) {
      if (ch.category) set.add(ch.category);
    }
    state.categories = ['All', 'Favorites', ...Array.from(set).sort((a, b) => a.localeCompare(b))];
  }

  function renderCategoryPills() {
    els.categoryPills.innerHTML = '';

    for (const category of state.categories) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pill' + (state.activeCategory === category ? ' is-active' : '');
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', String(state.activeCategory === category));

      if (category === 'Favorites') {
        btn.textContent = `Favorites (${state.favorites.size})`;
      } else {
        btn.textContent = category;
      }

      btn.addEventListener('click', () => {
        state.activeCategory = category;
        renderCategoryPills();
        applyFilters();
      });

      els.categoryPills.appendChild(btn);
    }
  }

  function parseLanguages(langValue) {
    if (!langValue) return [];
    return String(langValue)
      .split(/[/,|&]+/)
      .map((part) => part.trim())
      .filter(Boolean);
  }

  function computeLanguages() {
    const counts = new Map();
    for (const ch of state.channels) {
      for (const lang of parseLanguages(ch.language)) {
        counts.set(lang, (counts.get(lang) || 0) + 1);
      }
    }
    state.languages = Array.from(counts.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([name, count]) => ({ name, count }));
  }

  function renderLanguageFilter() {
    if (!els.languageFilter) return;
    els.languageFilter.innerHTML = '';

    const allOpt = document.createElement('option');
    allOpt.value = 'All';
    allOpt.textContent = `All Languages (${state.channels.length})`;
    els.languageFilter.appendChild(allOpt);

    for (const { name, count } of state.languages) {
      const opt = document.createElement('option');
      opt.value = name;
      opt.textContent = `${name} (${count})`;
      els.languageFilter.appendChild(opt);
    }

    els.languageFilter.value = state.activeLanguage;
  }

  function applyFilters() {
    const q = state.searchQuery.trim().toLowerCase();

    state.filteredChannels = state.channels.filter((ch) => {
      if (state.activeCategory === 'Favorites' && !state.favorites.has(ch.id)) {
        return false;
      }
      if (
        state.activeCategory !== 'All' &&
        state.activeCategory !== 'Favorites' &&
        ch.category !== state.activeCategory
      ) {
        return false;
      }

      if (state.activeLanguage !== 'All') {
        const chLangs = parseLanguages(ch.language);
        if (!chLangs.includes(state.activeLanguage)) {
          return false;
        }
      }

      if (!q) return true;

      const haystack = [ch.name, ch.country, ch.language, ch.category]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });

    const total = state.channels.length;
    const shown = state.filteredChannels.length;
    els.resultsCount.textContent =
      shown === total ? `${total} channels` : `Showing ${shown} of ${total} channels`;

    renderChannelList();
  }

  function renderChannelList() {
    els.channelList.innerHTML = '';

    if (state.filteredChannels.length === 0) {
      els.emptyState.hidden = false;
      if (state.activeCategory === 'Favorites' && state.favorites.size === 0) {
        els.emptyStateTitle.textContent = 'No favorites yet';
        els.emptyStateMessage.textContent = 'Click the star icon on any channel to save it here.';
      } else {
        els.emptyStateTitle.textContent = 'No channels found';
        els.emptyStateMessage.textContent = 'Try a different search term or switch categories/language.';
      }
      return;
    }

    els.emptyState.hidden = true;

    for (const channel of state.filteredChannels) {
      const isActive = channel.id === state.currentChannelId;
      const isFav = state.favorites.has(channel.id);

      const row = document.createElement('div');
      row.className = 'channel-row' + (isActive ? ' is-active' : '');
      row.setAttribute('role', 'listitem');

      const mainBtn = document.createElement('button');
      mainBtn.type = 'button';
      mainBtn.className = 'channel-main';
      mainBtn.setAttribute('aria-current', isActive ? 'true' : 'false');
      mainBtn.addEventListener('click', () => playChannel(channel));

      mainBtn.appendChild(createChannelBadgeElement(channel, false));

      const textWrap = document.createElement('div');
      textWrap.className = 'channel-text';

      const nameEl = document.createElement('span');
      nameEl.className = 'channel-name';
      nameEl.textContent = channel.name;

      const subEl = document.createElement('span');
      subEl.className = 'channel-sub';
      subEl.textContent = [channel.country, channel.language, channel.category]
        .filter(Boolean)
        .join(' · ');

      textWrap.appendChild(nameEl);
      textWrap.appendChild(subEl);
      mainBtn.appendChild(textWrap);

      if (isActive) {
        const eq = document.createElement('span');
        eq.className = 'eq-bars';
        eq.setAttribute('aria-hidden', 'true');
        eq.innerHTML = '<span></span><span></span><span></span>';
        mainBtn.appendChild(eq);
      }

      const favBtn = document.createElement('button');
      favBtn.type = 'button';
      favBtn.className = 'row-fav-btn' + (isFav ? ' is-fav' : '');
      favBtn.setAttribute('aria-label', isFav ? `Remove ${channel.name} from favorites` : `Add ${channel.name} to favorites`);
      favBtn.setAttribute('aria-pressed', String(isFav));
      favBtn.innerHTML =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87L18.18 21 12 17.77 5.82 21 7 14.14 2 9.27l6.91-1.01L12 2z"></path></svg>';
      favBtn.addEventListener('click', (event) => {
        event.stopPropagation();
        toggleFavorite(channel.id);
      });

      row.appendChild(mainBtn);
      row.appendChild(favBtn);
      els.channelList.appendChild(row);
    }
  }

  /* ---------- Event Wiring ---------- */

  function bindEvents() {
    els.searchInput.addEventListener('input', () => {
      state.searchQuery = els.searchInput.value;
      els.searchClearBtn.hidden = state.searchQuery.length === 0;
      applyFilters();
    });

    els.searchClearBtn.addEventListener('click', () => {
      els.searchInput.value = '';
      state.searchQuery = '';
      els.searchClearBtn.hidden = true;
      applyFilters();
      els.searchInput.focus();
    });

    els.clearFiltersBtn.addEventListener('click', () => {
      state.activeCategory = 'All';
      state.activeLanguage = 'All';
      state.searchQuery = '';
      els.searchInput.value = '';
      els.searchClearBtn.hidden = true;
      if (els.languageFilter) {
        els.languageFilter.value = 'All';
      }
      renderCategoryPills();
      applyFilters();
    });

    if (els.languageFilter) {
      els.languageFilter.addEventListener('change', () => {
        state.activeLanguage = els.languageFilter.value || 'All';
        applyFilters();
      });
    }

    els.copyM3uBtn.addEventListener('click', () => {
      const playlistUrl = getPlaylistUrl();
      copyToClipboard(playlistUrl, 'M3U Playlist URL copied!');
    });

    els.copyStreamBtn.addEventListener('click', () => {
      const channel = getChannelById(state.currentChannelId);
      if (channel && channel.streamUrl) {
        copyToClipboard(channel.streamUrl, 'Direct stream URL copied!');
      }
    });

    els.retryBtn.addEventListener('click', () => {
      const channel = getChannelById(state.currentChannelId);
      if (channel) {
        playChannel(channel);
      }
    });

    els.nowPlayingFavBtn.addEventListener('click', () => {
      toggleFavorite(state.currentChannelId);
    });

    els.prevChannelBtn.addEventListener('click', () => stepChannel(-1));
    els.nextChannelBtn.addEventListener('click', () => stepChannel(1));

    els.videoPlayer.addEventListener('playing', () => {
      hideOverlays();
      setStatus('live', 'LIVE');
    });

    els.videoPlayer.addEventListener('waiting', () => {
      if (els.errorBanner.hidden && state.currentChannelId) {
        els.loadingOverlay.hidden = false;
        els.loadingText.textContent = 'Buffering live stream...';
        setStatus('loading', 'BUFFERING');
      }
    });

    els.videoPlayer.addEventListener('error', () => {
      if (state.hls) return; // hls.js reports fatal errors via its own event handler.
      const channel = getChannelById(state.currentChannelId);
      if (!channel) return;
      showError(
        `Unable to play ${channel.name}`,
        'This stream may be offline, blocked by CORS policy, or geo-restricted in your region.',
        channel.streamUrl
      );
    });

    // Keyboard shortcuts
    document.addEventListener('keydown', (event) => {
      const target = event.target;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);

      if (event.key === '/' && !isTyping) {
        event.preventDefault();
        els.searchInput.focus();
        return;
      }

      if (isTyping) return;

      if (event.key === 'ArrowDown') {
        event.preventDefault();
        stepChannel(1);
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        stepChannel(-1);
      } else if (event.key.toLowerCase() === 'f' && state.currentChannelId) {
        event.preventDefault();
        toggleFavorite(state.currentChannelId);
      } else if (event.key.toLowerCase() === 'm') {
        els.videoPlayer.muted = !els.videoPlayer.muted;
        showToast(els.videoPlayer.muted ? 'Muted' : 'Unmuted');
      }
    });
  }

  /* ---------- Initialization ---------- */

  async function init() {
    loadFavorites();
    bindEvents();

    const playlistUrl = getPlaylistUrl();
    els.downloadM3uLink.href = './playlist.m3u';
    if (els.footerM3uUrl) {
      els.footerM3uUrl.textContent = playlistUrl;
    }

    try {
      const response = await fetch('./channels.json', { cache: 'no-store' });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const data = await response.json();
      if (!Array.isArray(data)) {
        throw new Error('channels.json must be an array');
      }

      state.channels = data.filter((ch) => ch && typeof ch === 'object' && ch.id && ch.streamUrl);
      computeCategories();
      renderCategoryPills();
      computeLanguages();
      renderLanguageFilter();
      applyFilters();

      if (state.channels.length > 0) {
        const savedId = getLastChannelId();
        const initial = getChannelById(savedId) || state.channels[0];
        playChannel(initial);
      } else {
        showError('No channels available', 'channels.json is currently empty.', '');
      }
    } catch (error) {
      els.resultsCount.textContent = 'Failed to load';
      showError(
        'Could not load channel guide',
        `Failed to fetch channels.json (${error.message}). Serve this folder over HTTP or GitHub Pages.`,
        ''
      );
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
