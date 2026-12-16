/* 云墨 · 酷狗音乐界面
   Prefers the self-hosted MoeKoe-compatible gateway (/api/music/*) built on
   KuGouMusicApi. If that gateway is not configured/reachable, it automatically
   falls back to Kugou's public JSONP endpoints. Independent, non-commercial
   use; not an official Kugou integration. */

(function () {
  "use strict";

  const STORAGE_KEY = "yunmo-kugou-queue-v1";
  const MAX_QUEUE = 40;
  const MODES = ["list", "single", "shuffle"];
  const modeLabels = {
    list: "列表循环",
    single: "单曲循环",
    shuffle: "随机播放",
  };
  const modeIcons = {
    list: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17 2.8 21 6.8l-4 4"/><path d="M3 11.3V9.5a2.7 2.7 0 0 1 2.7-2.7H21"/><path d="m7 21.2-4-4 4-4"/><path d="M21 12.7v1.8a2.7 2.7 0 0 1-2.7 2.7H3"/></svg>',
    single: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17 2.8 21 6.8l-4 4"/><path d="M3 11.3V9.5a2.7 2.7 0 0 1 2.7-2.7H21"/><path d="m7 21.2-4-4 4-4"/><path d="M21 12.7v1.8a2.7 2.7 0 0 1-2.7 2.7H3"/><path d="M12.4 10.1 14 8.9v6.2"/></svg>',
    shuffle: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h3.2c3.8 0 5.3 10 9.1 10H21"/><path d="m18.3 14.2 2.7 2.8-2.7 2.8"/><path d="M3 17h3.2c1.2 0 2.1-1 2.9-2.4"/><path d="M13.7 8.8c.9-1.1 2-2 3.6-2H21"/><path d="m18.3 3.4 2.7 2.8-2.7 2.8"/></svg>',
  };

  const initialTracks = [
    {
      hash: "5E5D284EA920957B17B5814EFF09BD7F",
      title: "夜色",
      artist: "赵海洋",
      album: "夜色 (钢琴与箫)",
      cover: "assets/img/cover-yese.webp",
      duration: 272,
      sourceUrl: kugouSearchUrl("赵海洋 夜色"),
    },
    {
      hash: "65F3C8234E4EAB96917C594D72BEEC52",
      title: "星空",
      artist: "昼夜",
      album: "星空",
      cover: "assets/img/cover-xingkong.webp",
      duration: 267,
      sourceUrl: kugouSearchUrl("昼夜 星空"),
    },
    {
      hash: "CC57676F1DFE66DF63EB4F2D2EAC3445",
      title: "萱草花 (钢琴版)",
      artist: "昼夜",
      album: "昼夜 · 流行钢琴翻奏",
      cover: "assets/img/cover-xuancaohua.webp",
      duration: 188,
      sourceUrl: kugouSearchUrl("昼夜 萱草花 钢琴版"),
    },
    {
      hash: "160B8673C523C4FA1CD90B86175C69B9",
      title: "千与千寻 (钢琴版)",
      artist: "昼夜",
      album: "昼夜 · 流行钢琴翻奏",
      cover: "assets/img/cover-qianyu.webp",
      duration: 132,
      sourceUrl: kugouSearchUrl("昼夜 千与千寻 钢琴版"),
    },
  ].map((track) => ({ ...track, id: track.hash, candidates: [track.hash] }));

  const elements = {
    audio: document.getElementById("audioPlayer"),
    card: document.getElementById("playerCard"),
    cover: document.getElementById("playerCover"),
    art: document.getElementById("playerArt"),
    title: document.getElementById("playerTitle"),
    artist: document.getElementById("playerArtist"),
    album: document.getElementById("playerAlbum"),
    currentTime: document.getElementById("currentTime"),
    duration: document.getElementById("duration"),
    progress: document.getElementById("progress"),
    mode: document.getElementById("modeToggle"),
    play: document.getElementById("playButton"),
    prev: document.getElementById("prevButton"),
    next: document.getElementById("nextButton"),
    mute: document.getElementById("muteButton"),
    volume: document.getElementById("volume"),
    status: document.getElementById("playerStatus"),
    statusText: document.getElementById("playerStatusText"),
    sourceLink: document.getElementById("sourceLink"),
    queueList: document.getElementById("queueList"),
    queueCount: document.getElementById("queueCount"),
    searchResults: document.getElementById("searchResults"),
    searchForm: document.getElementById("searchForm"),
    searchInput: document.getElementById("searchInput"),
    searchTab: document.getElementById("searchTab"),
    queueTab: document.getElementById("queueTab"),
    searchPanel: document.getElementById("searchPanel"),
    queuePanel: document.getElementById("queuePanel"),
    backendBadge: document.getElementById("backendBadge"),
    backendBadgeText: document.getElementById("backendBadgeText"),
    playerSourceLabel: document.getElementById("playerSourceLabel"),
  };

  if (!elements.audio || !elements.card) return;

  let queue = [];
  let currentIndex = 0;
  let mode = "list";
  let requestSequence = 0;
  let searchSequence = 0;
  let hasInteracted = false;
  let pendingGestureNotice = false;

  const backendState = {
    mode: "detect",
    base: "",
    info: null,
    detected: false,
  };
  let backendDetectionPromise = null;

  /* ---------------------------------------------------------------- utils */

  function formatTime(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) return "00:00";
    const whole = Math.floor(seconds);
    const minutes = Math.floor(whole / 60);
    return `${String(minutes).padStart(2, "0")}:${String(whole % 60).padStart(2, "0")}`;
  }

  function kugouSearchUrl(query) {
    return `https://www.kugou.com/yy/html/search.html#searchType=song&searchKeyWord=${encodeURIComponent(query)}`;
  }

  function stripTags(value) {
    if (!value) return "";
    const textarea = document.createElement("textarea");
    textarea.innerHTML = String(value).replace(/<[^>]*>/g, "");
    return textarea.value.trim();
  }

  function normalizeCover(url) {
    if (!url) return "";
    let value = String(url).replace("{size}", "400");
    value = value.replace(/^http:\/\//i, "https://");
    return value;
  }

  function safeString(value, fallback) {
    return typeof value === "string" && value.trim() ? value.trim() : fallback;
  }

  function trackKey(track) {
    return track.hash || track.id || `${track.title}-${track.artist}`;
  }

  function setStatus(message, type) {
    if (!elements.status || !elements.statusText) return;
    elements.statusText.textContent = message;
    elements.status.classList.toggle("is-error", type === "error");
  }

  function safeStorageGet(key) {
    try {
      return localStorage.getItem(key);
    } catch (_) {
      return null;
    }
  }

  function safeStorageSet(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch (_) {
      /* Storage can be unavailable in private browsing. Playback still works. */
    }
  }

  /* ------------------------------------------------------------- storage */

  function serializeTrack(track) {
    return {
      id: track.id,
      hash: track.hash,
      candidates: track.candidates || [track.hash],
      title: track.title,
      artist: track.artist,
      album: track.album,
      cover: track.cover,
      duration: track.duration,
      sourceUrl: track.sourceUrl,
      vip: Boolean(track.vip),
    };
  }

  function persistState() {
    safeStorageSet(
      STORAGE_KEY,
      JSON.stringify({
        queue: queue.map(serializeTrack),
        currentIndex,
        mode,
      })
    );
  }

  function readStoredState() {
    const raw = safeStorageGet(STORAGE_KEY);
    if (!raw) return null;
    try {
      const data = JSON.parse(raw);
      if (!data || !Array.isArray(data.queue) || data.queue.length === 0) return null;
      const storedQueue = data.queue
        .filter((track) => track && track.hash && track.title)
        .slice(0, MAX_QUEUE)
        .map((track) => ({
          ...track,
          id: track.id || track.hash,
          candidates: Array.isArray(track.candidates) && track.candidates.length
            ? track.candidates
            : [track.hash],
          title: safeString(track.title, "未知歌曲"),
          artist: safeString(track.artist, "未知歌手"),
          album: safeString(track.album, "酷狗音乐"),
          cover: safeString(track.cover, ""),
          duration: Number(track.duration) || 0,
          sourceUrl: safeString(track.sourceUrl, kugouSearchUrl(`${track.title} ${track.artist || ""}`)),
          vip: Boolean(track.vip),
        }));
      if (!storedQueue.length) return null;
      return {
        queue: storedQueue,
        currentIndex: Math.min(Math.max(0, Number(data.currentIndex) || 0), storedQueue.length - 1),
        mode: MODES.includes(data.mode) ? data.mode : "list",
      };
    } catch (_) {
      return null;
    }
  }

  /* --------------------------------------------------------------- JSONP */

  let jsonpSequence = 0;

  function jsonp(url, callbackParam, timeoutMs) {
    return new Promise((resolve, reject) => {
      const callbackName = `__yunmoKg${Date.now()}${jsonpSequence++}`;
      const script = document.createElement("script");
      let settled = false;
      let timer = 0;

      const cleanup = () => {
        window.clearTimeout(timer);
        script.onerror = null;
        script.onload = null;
        if (script.parentNode) script.parentNode.removeChild(script);
        try {
          delete window[callbackName];
        } catch (_) {
          window[callbackName] = undefined;
        }
      };

      window[callbackName] = (data) => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(data);
      };

      script.onerror = () => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(new Error("网络请求失败"));
      };

      timer = window.setTimeout(() => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(new Error(`请求超时（${Math.round((timeoutMs || 8000) / 1000)} 秒）`));
      }, timeoutMs || 8000);

      const target = new URL(url);
      target.searchParams.set(callbackParam, callbackName);
      target.searchParams.set("_", String(Date.now()));
      script.src = target.href;
      script.async = true;
      document.head.appendChild(script);
    });
  }

  /* ----------------------------------------------- MoeKoe core backend */

  function normalizeApiBase(value) {
    const raw = String(value || "").trim();
    if (!raw) return "";
    try {
      const url = new URL(raw, window.location.href);
      if (!["http:", "https:"].includes(url.protocol)) return "";
      return url.href.replace(/\/+$/, "");
    } catch (_) {
      return "";
    }
  }

  function candidateApiBases() {
    const candidates = [];
    const configured = typeof window.YUNMO_MUSIC_API === "string" ? window.YUNMO_MUSIC_API : "";
    if (configured) candidates.push(configured);
    const stored = safeStorageGet("yunmo-music-api");
    if (stored) candidates.push(stored);
    return [...new Set(candidates.map(normalizeApiBase).filter(Boolean))];
  }

  async function fetchWithTimeout(url, options = {}, timeoutMs = 8000) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch(url, { ...options, signal: controller.signal });
    } finally {
      window.clearTimeout(timer);
    }
  }

  function updateBackendUi() {
    const badge = elements.backendBadge;
    const badgeText = elements.backendBadgeText;
    if (badge) {
      badge.classList.toggle("is-backend", backendState.mode === "backend");
      badge.classList.toggle("is-fallback", backendState.mode === "legacy");
    }
    if (badgeText) {
      if (backendState.mode === "backend") {
        badgeText.textContent = "MoeKoe 核心 · 已连接";
        badge?.setAttribute("title", `音乐后端：KuGouMusicApi ${backendState.info?.coreVersion || ""}（MoeKoe Music 同款核心）`);
      } else if (backendState.mode === "legacy") {
        badgeText.textContent = "兼容模式 · 公开接口";
        badge?.setAttribute("title", "MoeKoe 音乐后端未连接，当前使用酷狗公开 Web 接口回退。");
      } else {
        badgeText.textContent = "检测音乐核心…";
        badge?.setAttribute("title", "正在检测音乐后端");
      }
    }
    if (elements.playerSourceLabel) {
      elements.playerSourceLabel.textContent = backendState.mode === "backend"
        ? "Now playing / MoeKoe Core"
        : "Now playing / Kugou Music";
    }
  }

  async function detectBackend() {
    backendState.mode = "detect";
    updateBackendUi();

    for (const base of candidateApiBases()) {
      try {
        const response = await fetchWithTimeout(
          `${base}/music/health`,
          { headers: { Accept: "application/json" }, cache: "no-store" },
          3000
        );
        if (!response.ok) continue;
        const info = await response.json();
        if (info && info.ok && info.core === "kugoumusicapi") {
          backendState.mode = "backend";
          backendState.base = base;
          backendState.info = info;
          backendState.detected = true;
          updateBackendUi();
          return info;
        }
      } catch (_) {
        /* Try the next candidate; the legacy path remains available. */
      }
    }

    backendState.mode = "legacy";
    backendState.base = "";
    backendState.info = null;
    backendState.detected = true;
    updateBackendUi();
    return null;
  }

  function ensureBackendDetection() {
    if (!backendDetectionPromise) backendDetectionPromise = detectBackend();
    return backendDetectionPromise;
  }

  async function fetchBackendJson(url, timeoutMs = 12000) {
    const response = await fetchWithTimeout(
      url,
      { headers: { Accept: "application/json" }, cache: "no-store" },
      timeoutMs
    );
    let data = null;
    try {
      data = await response.json();
    } catch (_) {
      data = null;
    }
    if (!response.ok || !data || data.ok === false) {
      const message = data?.error?.message || data?.message || `HTTP ${response.status}`;
      throw new Error(message);
    }
    return data;
  }

  function mapBackendTrack(item) {
    return {
      id: item.id || item.hash,
      hash: item.hash,
      candidates: [item.hash],
      title: safeString(item.title, "未知歌曲"),
      artist: safeString(item.artist, "未知歌手"),
      album: safeString(item.album, "酷狗单曲"),
      cover: normalizeCover(item.cover),
      duration: Number(item.duration) || 0,
      sourceUrl: safeString(item.sourceUrl, kugouSearchUrl(`${item.title || ""} ${item.artist || ""}`)),
      vip: Boolean(item.vip),
      source: "moekoe",
    };
  }

  async function searchBackend(query) {
    if (!backendState.base) throw new Error("音乐后端未连接");
    const data = await fetchBackendJson(
      `${backendState.base}/music/search?q=${encodeURIComponent(query)}&limit=12`,
      12000
    );
    if (!Array.isArray(data.items)) throw new Error("音乐后端没有返回搜索结果");
    return data.items.map(mapBackendTrack);
  }

  async function searchTracks(query) {
    await ensureBackendDetection();
    if (backendState.mode === "backend") {
      try {
        return await searchBackend(query);
      } catch (_) {
        /* The backend may be waking up or briefly unavailable. */
      }
    }
    return searchKugou(query);
  }

  function cleanArtist(value, fallback) {
    const text = stripTags(value);
    return text || fallback;
  }

  function mapKugouSong(song) {
    const candidates = [
      song.FileHash,
      song.HQFileHash,
      song.SQFileHash,
      song.ResFileHash,
      song.SuperFileHash,
    ].filter(Boolean);
    const hash = safeString(song.FileHash, "") || safeString(candidates[0], "");
    if (!hash) return null;

    const name = stripTags(song.SongName);
    const suffix = stripTags(song.Suffix);
    const title = name
      ? `${name}${suffix && !name.includes(suffix) ? ` ${suffix}` : ""}`
      : stripTags(song.FileName) || "未知歌曲";
    const singerNames = Array.isArray(song.Singers)
      ? song.Singers.map((singer) => safeString(singer && singer.name, "")).filter(Boolean).join(" / ")
      : "";
    const artist = cleanArtist(singerNames || song.SingerName, "未知歌手");
    const fileNameArtist = stripTags(song.FileName).split(" - ")[0];

    return {
      id: hash,
      hash,
      candidates: [...new Set(candidates)],
      title,
      artist: artist === "未知歌手" && fileNameArtist ? fileNameArtist : artist,
      album: stripTags(song.AlbumName) || stripTags(song.AlbumAux) || "酷狗单曲",
      cover: normalizeCover(song.Image || song.AlbumImage),
      duration: Number(song.Duration) || 0,
      sourceUrl: kugouSearchUrl(`${title} ${artist}`),
    };
  }

  async function searchKugou(query) {
    const params = new URLSearchParams({
      keyword: query,
      page: "1",
      pagesize: "12",
      userid: "-1",
      platform: "WebFilter",
      tag: "em",
      filter: "2",
      iscorrection: "1",
      privilege_filter: "0",
    });
    const data = await jsonp(`https://songsearch.kugou.com/song_search_v2?${params.toString()}`, "callback", 9000);
    const list = data && data.data && Array.isArray(data.data.lists) ? data.data.lists : [];
    return list.map(mapKugouSong).filter(Boolean);
  }

  async function fetchPlayUrl(track) {
    const candidates = Array.isArray(track.candidates) && track.candidates.length
      ? track.candidates
      : [track.hash];
    let lastError = null;

    for (const hash of candidates) {
      if (!hash) continue;
      try {
        const params = new URLSearchParams({ cmd: "playInfo", hash, format: "jsonp" });
        const data = await jsonp(`https://m.kugou.com/app/i/getSongInfo.php?${params.toString()}`, "callback", 8500);
        const url = safeString(data && (data.url || (Array.isArray(data.backup_url) && data.backup_url[0])), "");
        if (url) return url.replace(/^http:\/\//i, "https://");
        lastError = new Error(data && data.error ? String(data.error) : "没有可用的播放地址");
      } catch (error) {
        lastError = error;
      }
    }

    throw lastError || new Error("没有可用的播放地址");
  }

  async function fetchBackendStream(track) {
    if (!backendState.base) throw new Error("音乐后端未连接");
    const data = await fetchBackendJson(
      `${backendState.base}/music/resolve?hash=${encodeURIComponent(track.hash)}`,
      12000
    );
    if (!data.stream) throw new Error("音乐后端没有返回播放流");
    track._preview = Boolean(data.preview);
    track._resolutionVia = data.resolvedBy || "moekoe";
    const stream = /^https?:\/\//i.test(data.stream)
      ? data.stream
      : `${backendState.base}/${String(data.stream).replace(/^\/+/, "")}`;
    return stream;
  }

  /* --------------------------------------------------------------- player */

  function currentTrack() {
    return queue[currentIndex] || null;
  }

  function updateModeButton() {
    elements.mode.innerHTML = modeIcons[mode];
    elements.mode.setAttribute("aria-label", modeLabels[mode]);
    elements.mode.setAttribute("title", modeLabels[mode]);
  }

  function updatePlayButton() {
    const playing = !elements.audio.paused && !elements.audio.ended;
    elements.card.classList.toggle("is-playing", playing);
    elements.cover.classList.toggle("is-playing", playing);
    elements.play.setAttribute("aria-label", playing ? "暂停" : "播放");
    elements.play.setAttribute("title", playing ? "暂停" : "播放");
  }

  function updateMuteButton() {
    const muted = elements.audio.muted;
    elements.mute.setAttribute("aria-pressed", String(muted));
    elements.mute.setAttribute("aria-label", muted ? "取消静音" : "静音");
    elements.mute.setAttribute("title", muted ? "取消静音" : "静音");
  }

  function updateTrackUi(track) {
    if (!track) return;
    elements.title.textContent = track.title;
    elements.artist.textContent = track.artist;
    elements.album.textContent = track.album || "酷狗音乐";
    elements.art.style.backgroundImage = track.cover ? `url("${track.cover}")` : "none";
    elements.sourceLink.href = track.sourceUrl || kugouSearchUrl(`${track.title} ${track.artist}`);
    elements.currentTime.textContent = "00:00";
    elements.currentTime.setAttribute("datetime", "PT0S");
    elements.duration.textContent = formatTime(track.duration);
    elements.duration.setAttribute("datetime", `PT${Math.round(track.duration || 0)}S`);
    elements.progress.value = "0";

    if ("mediaSession" in navigator) {
      try {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: track.title,
          artist: track.artist,
          album: track.album || "云墨 · 酷狗音乐",
          artwork: track.cover
            ? [{ src: new URL(track.cover, window.location.href).href, sizes: "400x400", type: "image/jpeg" }]
            : [],
        });
      } catch (_) {
        /* Media Session is a progressive enhancement. */
      }
    }
  }

  function renderQueue() {
    elements.queueList.textContent = "";
    elements.queueCount.textContent = `${queue.length} 首`;
    queue.forEach((track, index) => {
      const li = document.createElement("li");
      const button = document.createElement("button");
      button.type = "button";
      button.className = `track-item${index === currentIndex ? " is-current" : ""}`;
      button.setAttribute("aria-label", `播放 ${track.title} — ${track.artist}`);
      button.setAttribute("aria-current", index === currentIndex ? "true" : "false");

      const cover = document.createElement("span");
      cover.className = "track-item__cover";
      if (track.cover) cover.style.backgroundImage = `url("${track.cover}")`;

      const copy = document.createElement("span");
      copy.className = "track-item__copy";
      const name = document.createElement("span");
      name.className = "track-item__name";
      name.textContent = track.title;
      const artist = document.createElement("span");
      artist.className = "track-item__artist";
      artist.textContent = track.artist;
      copy.append(name, artist);

      const meta = document.createElement("span");
      meta.className = "track-item__meta";
      meta.textContent = formatTime(track.duration);

      button.append(cover, copy, meta);
      button.addEventListener("click", () => {
        if (index === currentIndex) {
          togglePlay();
        } else {
          selectTrack(index, true);
        }
      });
      li.appendChild(button);
      elements.queueList.appendChild(li);
    });
  }

  function setSource(track, url) {
    elements.audio.src = url;
    elements.audio.load();
    track._src = url;
  }

  function ensureSource(track) {
    if (!track) return Promise.reject(new Error("没有歌曲"));
    if (track._src) return Promise.resolve(track._src);
    if (track._resolving) return track._resolving;
    track._resolving = (async () => {
      await ensureBackendDetection();

      let url = "";
      if (backendState.mode === "backend") {
        try {
          url = await fetchBackendStream(track);
        } catch (_) {
          /* Fall back to the direct public endpoint if the backend fails. */
        }
      }

      if (!url) {
        url = await fetchPlayUrl(track);
      }

      track._src = url;
      track._srcAt = Date.now();
      return url;
    })().finally(() => {
      track._resolving = null;
    });
    return track._resolving;
  }

  function playingStatus(track) {
    const suffix = track && track._preview ? "（试听片段）" : "";
    return `正在播放${suffix} · ${backendState.mode === "backend" ? "MoeKoe 核心" : "酷狗音乐"}`;
  }

  async function playCurrent(autoplay) {
    const track = currentTrack();
    if (!track) {
      setStatus("歌单是空的。先来右侧搜一首歌。", "error");
      return;
    }

    hasInteracted = true;
    const sequence = ++requestSequence;

    if (track._src && track._srcAt && Date.now() - track._srcAt > 20 * 60 * 1000) {
      track._src = "";
      track._srcAt = 0;
    }

    setStatus("正在向酷狗解析播放地址…");
    updateTrackUi(track);

    try {
      const url = await ensureSource(track);
      if (sequence !== requestSequence) return;
      if (!elements.audio.src || elements.audio.src !== url) {
        setSource(track, url);
      }
      if (autoplay) {
        try {
          await elements.audio.play();
          setStatus(playingStatus(track));
        } catch (error) {
          if (error && error.name === "NotAllowedError") {
            setStatus("浏览器需要你再点一次播放键才能开始。");
          } else {
            throw error;
          }
        }
      }
    } catch (error) {
      if (sequence !== requestSequence) return;
      const detail = error && error.message ? `（${error.message}）` : "";
      setStatus(`这首歌没有匿名可用的播放地址${detail}。试试歌单里其他曲目，或去酷狗听原曲。`, "error");
    }
  }

  function selectTrack(index, autoplay) {
    if (!queue[index]) return;
    currentIndex = index;
    requestSequence += 1;
    elements.audio.pause();
    elements.audio.removeAttribute("src");
    elements.audio.load();
    persistState();
    renderQueue();
    updateTrackUi(queue[index]);
    updatePlayButton();
    setStatus(`已选择「${queue[index].title}」，正在准备播放…`);
    playCurrent(autoplay);
  }

  function togglePlay() {
    const track = currentTrack();
    if (!track) {
      setStatus("歌单是空的。先来右侧搜一首歌。", "error");
      return;
    }

    hasInteracted = true;

    if (!elements.audio.src) {
      playCurrent(true);
      return;
    }

    if (elements.audio.paused) {
      elements.audio.play()
        .then(() => setStatus(playingStatus(track)))
        .catch(() => setStatus("浏览器阻止了播放，请再点一次播放键。"));
    } else {
      elements.audio.pause();
      setStatus("已暂停。");
    }
  }

  function nextIndex(direction) {
    if (!queue.length) return 0;
    if (mode === "shuffle" && queue.length > 1) {
      let next = Math.floor(Math.random() * queue.length);
      if (next === currentIndex) next = (next + 1) % queue.length;
      return next;
    }
    return (currentIndex + direction + queue.length) % queue.length;
  }

  function playNext(direction) {
    if (!queue.length) return;
    const index = nextIndex(direction);
    if (index === currentIndex) {
      elements.audio.currentTime = 0;
      if (elements.audio.src) {
        elements.audio.play().catch(() => {});
      } else {
        playCurrent(true);
      }
      return;
    }
    selectTrack(index, true);
  }

  function addAndPlay(track) {
    const key = trackKey(track);
    const existing = queue.findIndex((item) => trackKey(item) === key);
    if (existing >= 0) {
      currentIndex = existing;
      selectTrack(existing, true);
      return;
    }

    queue.push(track);
    if (queue.length > MAX_QUEUE) queue.shift();
    currentIndex = queue.length - 1;
    selectTrack(currentIndex, true);
    setTabs("queue");
  }

  function setTabs(name) {
    const isSearch = name === "search";
    elements.queueTab.setAttribute("aria-selected", String(!isSearch));
    elements.searchTab.setAttribute("aria-selected", String(isSearch));
    elements.queuePanel.hidden = isSearch;
    elements.searchPanel.hidden = !isSearch;
    if (isSearch) {
      window.setTimeout(() => elements.searchInput.focus(), 40);
    }
  }

  function renderSearchMessage(message, isError) {
    elements.searchResults.textContent = "";
    const li = document.createElement("li");
    li.className = "music-empty";
    if (isError) li.style.color = "var(--cinnabar)";
    li.textContent = message;
    elements.searchResults.appendChild(li);
  }

  function renderSearchResults(tracks) {
    elements.searchResults.textContent = "";
    if (!tracks.length) {
      renderSearchMessage("没有搜到结果，换个关键词试试。");
      return;
    }

    tracks.forEach((track) => {
      const li = document.createElement("li");
      li.className = "search-result";

      const button = document.createElement("button");
      button.type = "button";
      button.className = "track-item";
      button.setAttribute("aria-label", `播放 ${track.title} — ${track.artist}`);
      button.addEventListener("click", () => addAndPlay(track));

      const cover = document.createElement("span");
      cover.className = "track-item__cover";
      if (track.cover) cover.style.backgroundImage = `url("${track.cover}")`;

      const copy = document.createElement("span");
      copy.className = "track-item__copy";
      const name = document.createElement("span");
      name.className = "track-item__name";
      name.textContent = track.title;
      const artist = document.createElement("span");
      artist.className = "track-item__artist";
      artist.textContent = track.artist;
      copy.append(name, artist);

      const meta = document.createElement("span");
      meta.className = "track-item__meta";
      meta.textContent = formatTime(track.duration);

      button.append(cover, copy, meta);

      const external = document.createElement("a");
      external.className = "track-open";
      external.href = track.sourceUrl;
      external.target = "_blank";
      external.rel = "noopener noreferrer";
      external.setAttribute("aria-label", `在酷狗打开 ${track.title}`);
      external.title = "在酷狗打开";
      external.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7M8 7h9v9"/></svg>';

      li.append(button, external);
      elements.searchResults.appendChild(li);
    });
  }

  async function executeSearch(query) {
    const text = query.trim();
    if (!text) {
      renderSearchMessage("输入歌名、歌手或一句歌词。");
      return;
    }

    const sequence = ++searchSequence;
    renderSearchMessage("正在向酷狗搜索…");
    const submit = elements.searchForm.querySelector("button");
    if (submit) submit.disabled = true;

    try {
      const tracks = await searchTracks(text);
      if (sequence !== searchSequence) return;
      renderSearchResults(tracks);
      if (tracks.length) {
        setStatus(`搜到 ${tracks.length} 首酷狗歌曲。点击一首，加入歌单并播放。`);
      }
    } catch (error) {
      if (sequence !== searchSequence) return;
      const li = document.createElement("li");
      li.className = "music-empty";
      li.style.color = "var(--cinnabar)";
      li.textContent = `搜索没有成功${error && error.message ? `（${error.message}）` : ""}。请检查网络，或直接去酷狗搜索。`;
      const link = document.createElement("a");
      link.href = kugouSearchUrl(text);
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = "在酷狗打开搜索 →";
      li.append(document.createElement("br"), link);
      elements.searchResults.textContent = "";
      elements.searchResults.appendChild(li);
    } finally {
      if (submit) submit.disabled = false;
    }
  }

  function updateDurationDisplay() {
    const track = currentTrack();
    const duration = Number.isFinite(elements.audio.duration) && elements.audio.duration > 0
      ? elements.audio.duration
      : (track ? track.duration : 0);
    elements.duration.textContent = formatTime(duration);
    elements.duration.setAttribute("datetime", `PT${Math.round(duration || 0)}S`);
  }

  /* --------------------------------------------------------------- events */

  elements.play.addEventListener("click", togglePlay);
  elements.next.addEventListener("click", () => playNext(1));
  elements.prev.addEventListener("click", () => playNext(-1));
  elements.mode.addEventListener("click", () => {
    mode = MODES[(MODES.indexOf(mode) + 1) % MODES.length];
    updateModeButton();
    persistState();
    setStatus(`播放模式：${modeLabels[mode]}`);
  });

  elements.mute.addEventListener("click", () => {
    elements.audio.muted = !elements.audio.muted;
    updateMuteButton();
  });

  elements.volume.addEventListener("input", () => {
    const value = Math.min(1, Math.max(0, Number(elements.volume.value)));
    elements.audio.volume = value;
    if (value > 0 && elements.audio.muted) {
      elements.audio.muted = false;
      updateMuteButton();
    }
    safeStorageSet("yunmo-kugou-volume", String(value));
  });

  elements.progress.addEventListener("input", () => {
    const duration = elements.audio.duration;
    if (Number.isFinite(duration) && duration > 0) {
      elements.audio.currentTime = (Number(elements.progress.value) / 100) * duration;
    }
  });

  elements.audio.addEventListener("timeupdate", () => {
    const duration = Number.isFinite(elements.audio.duration) && elements.audio.duration > 0
      ? elements.audio.duration
      : (currentTrack() ? currentTrack().duration : 0);
    elements.currentTime.textContent = formatTime(elements.audio.currentTime);
    elements.currentTime.setAttribute("datetime", `PT${Math.floor(elements.audio.currentTime || 0)}S`);
    if (duration > 0) {
      elements.progress.value = String((elements.audio.currentTime / duration) * 100);
    }
  });

  elements.audio.addEventListener("loadedmetadata", () => {
    updateDurationDisplay();
  });

  elements.audio.addEventListener("play", updatePlayButton);
  elements.audio.addEventListener("pause", updatePlayButton);
  elements.audio.addEventListener("ended", () => {
    updatePlayButton();
    if (!queue.length) return;
    if (mode === "single") {
      elements.audio.currentTime = 0;
      elements.audio.play().catch(() => setStatus("播放结束。点一下播放键可以重听。"));
      return;
    }
    playNext(1);
  });

  elements.audio.addEventListener("error", () => {
    if (!elements.audio.src) return;
    const track = currentTrack();
    if (track) {
      track._src = "";
      track._srcAt = 0;
    }
    elements.audio.removeAttribute("src");
    elements.audio.load();
    setStatus("播放失败：链接可能已过期，或这首歌受到版权限制。请再试一次，或去酷狗听原曲。", "error");
    updatePlayButton();
  });

  elements.audio.addEventListener("stalled", () => {
    if (!elements.audio.paused) setStatus("音频缓冲有点慢，正在等待酷狗 CDN…");
  });

  elements.searchForm.addEventListener("submit", (event) => {
    event.preventDefault();
    executeSearch(elements.searchInput.value);
  });

  document.querySelectorAll(".search-chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      elements.searchInput.value = chip.dataset.query || "";
      executeSearch(elements.searchInput.value);
    });
  });

  elements.queueTab.addEventListener("click", () => setTabs("queue"));
  elements.searchTab.addEventListener("click", () => setTabs("search"));

  if ("mediaSession" in navigator) {
    try {
      navigator.mediaSession.setActionHandler("play", () => togglePlay());
      navigator.mediaSession.setActionHandler("pause", () => elements.audio.pause());
      navigator.mediaSession.setActionHandler("previoustrack", () => playNext(-1));
      navigator.mediaSession.setActionHandler("nexttrack", () => playNext(1));
    } catch (_) {
      /* Some browsers ignore unsupported actions; no problem. */
    }
  }

  document.addEventListener("keydown", (event) => {
    if (event.target && event.target.closest && event.target.closest("input, textarea, select, button, a, summary")) return;
    if (event.code === "Space" && !event.ctrlKey && !event.metaKey) {
      event.preventDefault();
      togglePlay();
    }
  });

  /* ---------------------------------------------------------------- boot */

  const stored = readStoredState();
  if (stored) {
    queue = stored.queue;
    currentIndex = stored.currentIndex;
    mode = stored.mode;
  } else {
    queue = initialTracks.map((track) => ({ ...track }));
  }

  const storedVolume = Number(safeStorageGet("yunmo-kugou-volume"));
  if (Number.isFinite(storedVolume) && storedVolume >= 0 && storedVolume <= 1) {
    elements.audio.volume = storedVolume;
    elements.volume.value = String(storedVolume);
  } else {
    elements.audio.volume = 0.8;
  }

  updateModeButton();
  updateMuteButton();
  renderQueue();
  updateTrackUi(currentTrack());
  updatePlayButton();
  ensureBackendDetection();

  if (queue.length) {
    // Resolve quietly before the first click so the first play can start inside
    // the user gesture where browsers are strict about autoplay.
    ensureSource(currentTrack()).catch(() => {});
  }

  // If the tab is hidden for a long time, the CDN URL can expire. Drop the
  // cached runtime URL so the next play attempt resolves a fresh one.
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) return;
    queue.forEach((track) => {
      if (track._src && !track._srcAt) {
        track._srcAt = Date.now();
      } else if (track._src && Date.now() - track._srcAt > 20 * 60 * 1000) {
        track._src = "";
        track._srcAt = 0;
      }
    });
  });

  // Expose a small debug surface for the console and for maintainers.
  window.yunmoMusic = {
    get queue() { return queue; },
    get currentIndex() { return currentIndex; },
    get mode() { return mode; },
    search: searchTracks,
    get backend() { return { ...backendState }; },
    version: "1.1.0",
  };
})();
