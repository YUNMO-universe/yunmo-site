#!/usr/bin/env node
/**
 * 云墨 · 音乐后端
 *
 * Static site + a small, audited gateway to the Kugou core used by MoeKoe Music:
 * https://github.com/MakcRe/KuGouMusicApi
 *
 * MoeKoe Music (https://github.com/MoeKoeMusic/MoeKoeMusic) uses that core to
 * sign Kugou requests, register a device and resolve playable URLs. This server
 * keeps the same idea, but only exposes the few read-only endpoints our music
 * page needs:
 *
 *   GET /api/music/health
 *   GET /api/music/search?q=...&limit=12
 *   GET /api/music/resolve?hash=...
 *   GET /api/music/stream?hash=...
 *
 * Audio is streamed through this server so the HTTPS site never has to request
 * Kugou's plain-HTTP CDN directly, and the actual CDN URL never reaches the
 * browser. The site's old JSONP path remains as an automatic fallback when this
 * backend is not reachable.
 */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { Readable } from "node:stream";
import express from "express";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SITE_ROOT = path.resolve(__dirname, "..");
const require = createRequire(import.meta.url);

// Importing the core also loads a local .env file (if present) into process.env.
// Load it before reading our own config so PORT / platform / device variables
// from .env or the hosting dashboard are honoured.
const coreModule = await import("kugoumusicapi");
const core = coreModule.default || coreModule;
const { startService } = core;
const coreVersion = require("kugoumusicapi/package.json").version || "unknown";

function installCoreLogFilter() {
  const originalLog = console.log.bind(console);
  const hasLargeRiskPayload = (value, depth = 0) => {
    if (!value || typeof value !== "object" || depth > 4) return false;
    if ("edt" in value || "ssaCode" in value || "ssa_code" in value) return true;
    return Object.values(value).some((child) => hasLargeRiskPayload(child, depth + 1));
  };
  const hasLargeDebugString = (value) =>
    typeof value === "string" && value.length > 1400 && /(?:mid=|webgl=|data=)/.test(value);

  console.log = (...args) => {
    if (args.some((arg) => hasLargeRiskPayload(arg) || hasLargeDebugString(arg))) {
      originalLog("[music-core] upstream requested extra verification (payload omitted)");
      return;
    }
    originalLog(...args);
  };
}
installCoreLogFilter();

const parsePositiveInt = (value, fallback) => {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? Math.floor(number) : fallback;
};

const WEB_PORT = parsePositiveInt(process.env.PORT, 8787);
const WEB_HOST = process.env.WEB_HOST || "0.0.0.0";
const CORE_PORT = parsePositiveInt(process.env.KUGOU_CORE_PORT, 6521);
const PLATFORM = process.env.platform || "lite";
const CORS_ALLOW_ORIGIN = process.env.CORS_ALLOW_ORIGIN || "*";
const DATA_DIR = path.resolve(process.env.YUNMO_DATA_DIR || path.join(SITE_ROOT, ".data"));
const HASH_RE = /^[A-F0-9]{32}$/i;
const RESOLUTION_TTL_MS = 15 * 60 * 1000;
const MAX_CONCURRENT_STREAMS_PER_IP = 8;
const RATE_WINDOW_MS = 60 * 1000;
const RATE_MAX_REQUESTS = 300;
const STREAM_EXTENSIONS = { mp3: "audio/mpeg", flac: "audio/flac", ogg: "audio/ogg", m4a: "audio/mp4", aac: "audio/aac", wav: "audio/wav" };

/* ------------------------------------------------------------- utilities */

function randomString(length) {
  const alphabet = "1234567890ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  let output = "";
  const bytes = crypto.randomBytes(length);
  for (let i = 0; i < length; i += 1) {
    output += alphabet[bytes[i] % alphabet.length];
  }
  return output;
}

function randomWebGLLike() {
  return ((crypto.randomBytes(8).readBigUInt64BE() % 9000000000000000000n) + 1000000000000000000n).toString();
}

function cleanString(value, maxLength = 200) {
  return String(value ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

function decodeXmlEntities(value) {
  return cleanString(value)
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function stripKugouTags(value) {
  return decodeXmlEntities(String(value ?? "").replace(/<[^>]*>/g, ""));
}

function normalizeCover(value) {
  if (!value) return "";
  return String(value)
    .replace("{size}", "400")
    .replace(/^http:\/\//i, "https://");
}

function kugouSearchUrl(query) {
  return `https://www.kugou.com/yy/html/search.html#searchType=song&searchKeyWord=${encodeURIComponent(query)}`;
}

function isKugouCdnUrl(value) {
  try {
    const url = new URL(value);
    if (!["http:", "https:"].includes(url.protocol)) return false;
    const host = url.hostname.toLowerCase();
    return host === "kugou.com" || host.endsWith(".kugou.com");
  } catch (_) {
    return false;
  }
}

function mimeFor(ext, fallback) {
  return STREAM_EXTENSIONS[String(ext || "").toLowerCase()] || fallback || "application/octet-stream";
}

function logError(label, error) {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`[music] ${label}: ${message.slice(0, 500)}`);
}

/* --------------------------------------------------------------- identity */

function loadDeviceIdentity() {
  const stateFile = path.join(DATA_DIR, "kugou-device.json");
  let stored = {};
  try {
    stored = JSON.parse(fs.readFileSync(stateFile, "utf8"));
  } catch (_) {
    stored = {};
  }

  const identity = {
    guid: process.env.KUGOU_API_GUID || stored.guid || crypto.randomUUID(),
    dev: process.env.KUGOU_API_DEV || stored.dev || randomString(10),
    mac: process.env.KUGOU_API_MAC || stored.mac || "02:00:00:00:00:00",
    webgl: process.env.KUGOU_API_WEBGL || stored.webgl || randomWebGLLike(),
  };

  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(stateFile, `${JSON.stringify(identity, null, 2)}\n`, { mode: 0o600 });
  } catch (error) {
    logError("could not persist device identity (continuing with in-memory identity)", error);
  }

  return identity;
}

const identity = loadDeviceIdentity();
process.env.KUGOU_API_GUID = identity.guid;
process.env.KUGOU_API_DEV = identity.dev;
process.env.KUGOU_API_MAC = identity.mac;
process.env.KUGOU_API_WEBGL = identity.webgl;
process.env.platform = PLATFORM;

/* ------------------------------------------------------------------ core */

let deviceHeader = "";
let deviceRegistration = null;
let lastRegistrationAt = 0;
let deviceHasDfid = false;

function parseSetCookieHeaders(response) {
  let headers = [];
  if (typeof response.headers.getSetCookie === "function") {
    headers = response.headers.getSetCookie();
  } else {
    const combined = response.headers.get("set-cookie");
    if (combined) headers = [combined];
  }

  const cookies = {};
  for (const header of headers) {
    const first = String(header).split(";", 1)[0];
    const separator = first.indexOf("=");
    if (separator < 1) continue;
    cookies[first.slice(0, separator).trim()] = first.slice(separator + 1).trim();
  }
  return cookies;
}

async function performRegistration() {
  const response = await fetch(`http://127.0.0.1:${CORE_PORT}/register/dev`, {
    headers: { Accept: "application/json", "User-Agent": "YunmoMusic/1.0" },
    signal: AbortSignal.timeout(15000),
  });

  const cookies = parseSetCookieHeaders(response);
  let body = null;
  try {
    body = await response.json();
  } catch (_) {
    body = null;
  }

  if (!response.ok || !body || body.status !== 1) {
    const message = body?.error || body?.error_msg || `register/dev returned ${response.status}`;
    throw new Error(message);
  }

  // Kugou has returned status 1 with an empty data list for some IPs while
  // still issuing the signed KUGOU_API_* cookies. Accept that partial identity:
  // the core can still search and sign requests, and playback has its own
  // read-only fallback. Prefer a real dfid whenever one is present.
  let dfid = body?.data && typeof body.data === "object" ? body.data.dfid : null;
  if (!dfid && Array.isArray(body?.data)) {
    const entry = body.data.find((item) => item && typeof item === "object" && typeof item.dfid === "string");
    if (entry) dfid = entry.dfid;
  }
  if (dfid) cookies.dfid = dfid;

  for (const [name, value] of Object.entries(cookies)) {
    if (!value || value === "undefined" || value === "null") delete cookies[name];
  }
  const hasCoreCookies = Boolean(cookies.KUGOU_API_MID || cookies.KUGOU_API_GUID || cookies.dfid);
  if (!hasCoreCookies) throw new Error("register/dev did not return a usable device identity");

  deviceHasDfid = Boolean(cookies.dfid);
  deviceHeader = Object.entries(cookies)
    .map(([name, value]) => `${name}=${value}`)
    .join("; ");
  lastRegistrationAt = Date.now();
  return deviceHeader;
}

async function ensureDevice(force = false) {
  if (deviceHeader && !force) return deviceHeader;
  if (deviceRegistration) return deviceRegistration;

  deviceRegistration = (async () => {
    let lastError = null;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        return await performRegistration();
      } catch (error) {
        lastError = error;
        if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)));
      }
    }
    throw lastError || new Error("设备注册失败");
  })();

  try {
    return await deviceRegistration;
  } finally {
    deviceRegistration = null;
  }
}

function isRiskResponse(body) {
  if (!body || typeof body !== "object") return false;
  const code = Number(body.error_code || body.errcode || body.data?.error_code || body.data?.errcode || 0);
  return code === 20028 || Boolean(body.ssaCode || body.ssa_code) || body.error === "本次请求需要验证";
}

async function coreRequest(route, params = {}) {
  await ensureDevice();

  const url = new URL(`http://127.0.0.1:${CORE_PORT}${route}`);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null) url.searchParams.set(key, String(value));
  }

  let response;
  try {
    response = await fetch(url, {
      headers: {
        Accept: "application/json",
        Authorization: deviceHeader,
        "User-Agent": "YunmoMusic/1.0",
      },
      signal: AbortSignal.timeout(20000),
    });
  } catch (error) {
    const wrapped = new Error(error?.name === "TimeoutError" ? "上游酷狗接口超时" : "无法连接酷狗核心");
    wrapped.cause = error;
    throw wrapped;
  }

  const text = await response.text();
  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch (_) {
    body = null;
  }

  if (isRiskResponse(body)) {
    const riskError = new Error("酷狗核心要求安全验证");
    riskError.code = "RISK_REQUIRED";
    throw riskError;
  }

  if (!response.ok) {
    const message = body?.error || body?.error_msg || body?.data?.error || `核心接口返回 ${response.status}`;
    throw new Error(String(message).slice(0, 200));
  }

  if (!body || typeof body !== "object") {
    throw new Error("核心接口返回了无法解析的内容");
  }

  return body;
}

/* ------------------------------------------------------------- song data */

const resolutionCache = new Map();
let corePlaybackCooldownUntil = 0;
const CORE_RISK_COOLDOWN_MS = 5 * 60 * 1000;

function cacheCleanup() {
  const now = Date.now();
  for (const [key, value] of resolutionCache) {
    if (value.expiresAt <= now) resolutionCache.delete(key);
  }
}

setInterval(cacheCleanup, 5 * 60 * 1000).unref();

function mapSearchSong(song) {
  const hash = cleanString(song?.FileHash, 64).toUpperCase();
  if (!HASH_RE.test(hash)) return null;

  const name = stripKugouTags(song?.SongName);
  const suffix = stripKugouTags(song?.Suffix);
  const title = name
    ? `${name}${suffix && !name.includes(suffix) ? ` ${suffix}` : ""}`
    : stripKugouTags(song?.FileName) || "未知歌曲";

  const singers = Array.isArray(song?.Singers)
    ? song.Singers.map((singer) => stripKugouTags(singer?.name)).filter(Boolean).join(" / ")
    : "";
  const artist = singers || stripKugouTags(song?.SingerName) || stripKugouTags(song?.FileName).split(" - ")[0] || "未知歌手";
  const payType = Number(song?.PayType || 0);
  const privilege = Number(song?.Privilege || 0);

  return {
    id: hash,
    hash,
    title,
    artist,
    album: stripKugouTags(song?.AlbumName) || stripKugouTags(song?.AlbumAux) || "酷狗单曲",
    cover: normalizeCover(song?.Image || song?.AlbumImage),
    duration: Number(song?.Duration) || 0,
    sourceUrl: kugouSearchUrl(`${title} ${artist}`),
    source: "moekoe",
    api: `${title} ${artist}`,
    vip: payType > 0 || privilege > 0,
  };
}

async function searchSongs(query, limit) {
  const body = await coreRequest("/search", {
    keywords: query,
    page: 1,
    pagesize: limit,
    type: "song",
  });

  if (body.status !== 1) {
    throw new Error(body.error_msg || body.error || "酷狗搜索没有返回结果");
  }

  const lists = Array.isArray(body?.data?.lists) ? body.data.lists : [];
  return {
    items: lists.map(mapSearchSong).filter(Boolean),
    total: Number(body?.data?.total) || lists.length,
  };
}

function pickPreview(body, url) {
  if (Number(body?.is_full_audio) === 1) return false;
  try {
    return /\/p_/.test(new URL(url).pathname) && !/\/full\//.test(new URL(url).pathname);
  } catch (_) {
    return false;
  }
}

function buildResolution(hash, quality, urls, ext, duration, preview, isFullAudio, via) {
  return {
    hash,
    quality,
    urls,
    ext,
    duration,
    preview,
    isFullAudio,
    via,
    expiresAt: Date.now() + RESOLUTION_TTL_MS,
  };
}

async function resolveViaLegacy(hash) {
  const url = new URL("https://m.kugou.com/app/i/getSongInfo.php");
  url.searchParams.set("cmd", "playInfo");
  url.searchParams.set("hash", hash);

  let response;
  try {
    response = await fetch(url, {
      headers: {
        Accept: "application/json",
        "User-Agent": "Mozilla/5.0 (Linux; Android 10)",
        Referer: "https://m.kugou.com/",
      },
      signal: AbortSignal.timeout(15000),
    });
  } catch (_) {
    return null;
  }

  if (!response.ok) return null;
  let body;
  try {
    body = await response.json();
  } catch (_) {
    return null;
  }

  const candidates = [body?.url, ...(Array.isArray(body?.backup_url) ? body.backup_url : [])]
    .filter((value) => typeof value === "string" && isKugouCdnUrl(value));
  if (!candidates.length) return null;

  const urls = [...new Set(candidates)];
  return buildResolution(
    hash,
    "128",
    urls,
    cleanString(body?.extName || "mp3", 12).toLowerCase(),
    Number(body?.timeLength) || 0,
    pickPreview(body, urls[0]),
    /\/full\//.test(new URL(urls[0]).pathname),
    "legacy"
  );
}

async function resolveSong(hash, quality = "128") {
  const cacheKey = `${hash}|${quality}`;
  const cached = resolutionCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached;

  let coreError = null;

  if (Date.now() >= corePlaybackCooldownUntil) {
    try {
      const body = await coreRequest("/song/url", {
        hash,
        free_part: 1,
      });

      if (body.status === 1 && Array.isArray(body.url) && body.url.length > 0) {
        const urls = body.url.filter((value) => typeof value === "string" && isKugouCdnUrl(value));
        if (urls.length) {
          const entry = buildResolution(
            hash,
            quality,
            urls,
            cleanString(body.extName || "mp3", 12).toLowerCase(),
            Number(body.timeLength) || 0,
            pickPreview(body, urls[0]),
            Number(body.is_full_audio) === 1,
            "moekoe"
          );
          resolutionCache.set(cacheKey, entry);
          return entry;
        }
      }

      coreError = new Error(body.error || body.error_msg || "MoeKoe 核心没有返回播放地址");
    } catch (error) {
      coreError = error;
      if (error?.code === "RISK_REQUIRED") {
        // Repeated SSA challenges only make the upstream more suspicious.
        // Cool down the signed path and use the read-only fallback for a while.
        corePlaybackCooldownUntil = Date.now() + CORE_RISK_COOLDOWN_MS;
      }
    }
  }

  // The signed MoeKoe core can occasionally ask for an interactive SSA
  // verification. The phone endpoint is a read-only legacy fallback for the
  // subset of tracks it still serves; it never bypasses a paid/restricted track.
  const legacy = await resolveViaLegacy(hash);
  if (legacy) {
    resolutionCache.set(cacheKey, legacy);
    return legacy;
  }

  throw coreError || new Error("暂时无法解析这首歌的播放地址");
}

/** Pick at most `limit` state-changing fields? No; this is a read-only gateway. */

/* --------------------------------------------------------------- helpers */

const app = express();
app.disable("x-powered-by");
app.set("trust proxy", true);

app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  next();
});

app.use("/api", (req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", CORS_ALLOW_ORIGIN);
  res.setHeader("Access-Control-Allow-Methods", "GET,HEAD,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type,Range,Accept");
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }
  next();
});

const apiBuckets = new Map();

function rateLimit(req, res, next) {
  const ip = req.ip || req.socket?.remoteAddress || "unknown";
  const now = Date.now();
  let bucket = apiBuckets.get(ip);
  if (!bucket || bucket.resetAt <= now) {
    bucket = { count: 0, resetAt: now + RATE_WINDOW_MS };
    apiBuckets.set(ip, bucket);
  }
  bucket.count += 1;
  if (bucket.count > RATE_MAX_REQUESTS) {
    res.setHeader("Retry-After", String(Math.max(1, Math.ceil((bucket.resetAt - now) / 1000))));
    res.status(429).json({ ok: false, error: { code: "RATE_LIMITED", message: "请求太频繁，请稍后再试。" } });
    return;
  }
  if (apiBuckets.size > 5000) apiBuckets.clear();
  next();
}

app.use("/api", rateLimit);

function requireGet(req, res, next) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.status(405).json({ ok: false, error: { code: "METHOD_NOT_ALLOWED", message: "只支持 GET / HEAD 请求。" } });
    return;
  }
  next();
}

/* ------------------------------------------------------------------ API */

app.get("/api/music/health", requireGet, async (req, res) => {
  let ready = false;
  let detail = "";
  try {
    await ensureDevice();
    ready = true;
  } catch (error) {
    detail = error instanceof Error ? error.message : String(error);
  }

  res.status(ready ? 200 : 503).json({
    ok: ready,
    service: "yunmo-music-api",
    core: "kugoumusicapi",
    coreVersion,
    platform: PLATFORM,
    mode: "moekoe",
    fallback: "legacy",
    deviceRegistered: ready,
    deviceHasDfid,
    ...(detail ? { detail } : {}),
  });
});

app.get("/api/music/search", requireGet, async (req, res) => {
  const query = cleanString(req.query.q, 80);
  if (!query) {
    res.status(400).json({ ok: false, error: { code: "INVALID_QUERY", message: "搜索关键词不能为空。" } });
    return;
  }

  const limit = Math.min(20, Math.max(1, parsePositiveInt(req.query.limit, 12)));

  try {
    const result = await searchSongs(query, limit);
    res.json({
      ok: true,
      source: "moekoe",
      core: "kugoumusicapi",
      query,
      limit,
      total: result.total,
      items: result.items,
    });
  } catch (error) {
    logError("search", error);
    res.status(502).json({ ok: false, error: { code: "UPSTREAM_ERROR", message: error instanceof Error ? error.message : "搜索失败" } });
  }
});

app.get("/api/music/resolve", requireGet, async (req, res) => {
  const hash = cleanString(req.query.hash, 64).toUpperCase();
  if (!HASH_RE.test(hash)) {
    res.status(400).json({ ok: false, error: { code: "INVALID_HASH", message: "歌曲 hash 无效。" } });
    return;
  }

  try {
    const info = await resolveSong(hash, "128");
    res.json({
      ok: true,
      source: "moekoe",
      core: "kugoumusicapi",
      hash,
      quality: info.quality,
      preview: info.preview,
      fullAudio: info.isFullAudio,
      ext: info.ext,
      duration: info.duration,
      resolvedBy: info.via,
      stream: `music/stream?hash=${encodeURIComponent(hash)}`,
    });
  } catch (error) {
    logError("resolve", error);
    res.status(502).json({
      ok: false,
      error: {
        code: "TRACK_UNAVAILABLE",
        message: error instanceof Error ? error.message : "暂时无法解析这首歌的播放地址",
      },
    });
  }
});

const activeStreams = new Map();

app.get("/api/music/stream", requireGet, async (req, res) => {
  const hash = cleanString(req.query.hash, 64).toUpperCase();
  if (!HASH_RE.test(hash)) {
    res.status(400).json({ ok: false, error: { code: "INVALID_HASH", message: "歌曲 hash 无效。" } });
    return;
  }

  const ip = req.ip || req.socket?.remoteAddress || "unknown";
  const streamsForIp = activeStreams.get(ip) || 0;
  if (streamsForIp >= MAX_CONCURRENT_STREAMS_PER_IP) {
    res.status(429).json({ ok: false, error: { code: "TOO_MANY_STREAMS", message: "同时播放的音频连接过多，请稍后再试。" } });
    return;
  }
  activeStreams.set(ip, streamsForIp + 1);

  let streamFinished = false;
  const releaseStream = () => {
    if (streamFinished) return;
    streamFinished = true;
    const count = (activeStreams.get(ip) || 1) - 1;
    if (count <= 0) activeStreams.delete(ip);
    else activeStreams.set(ip, count);
  };
  res.on("close", releaseStream);
  res.on("finish", releaseStream);

  let info;
  try {
    info = await resolveSong(hash, "128");
  } catch (error) {
    releaseStream();
    logError("stream resolve", error);
    res.status(502).json({
      ok: false,
      error: { code: "TRACK_UNAVAILABLE", message: error instanceof Error ? error.message : "暂时无法解析播放地址" },
    });
    return;
  }

  const rangeHeader = typeof req.headers.range === "string" && /^bytes=\d*-\d*$/.test(req.headers.range)
    ? req.headers.range
    : undefined;
  let lastFetchError = null;

  const tryUrls = async (urls, method) => {
    for (const upstreamUrl of urls) {
      const controller = new AbortController();
      const headerTimer = setTimeout(() => controller.abort(), 20000);

      try {
        const response = await fetch(upstreamUrl, {
          method,
          headers: {
            Accept: "*/*",
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131 Safari/537.36",
            ...(rangeHeader ? { Range: rangeHeader } : {}),
          },
          redirect: "follow",
          signal: controller.signal,
        });
        clearTimeout(headerTimer);

        if (!response.ok && response.status !== 206) {
          lastFetchError = new Error(`CDN 返回 ${response.status}`);
          if (typeof response.body?.cancel === "function") await response.body.cancel().catch(() => {});
          continue;
        }

        return { response, controller };
      } catch (error) {
        clearTimeout(headerTimer);
        lastFetchError = error;
      }
    }
    return null;
  };

  let result = await tryUrls(info.urls, req.method === "HEAD" ? "HEAD" : "GET");
  if (!result && req.method === "HEAD") {
    result = await tryUrls(info.urls, "GET");
  }

  if (!result) {
    resolutionCache.delete(`${hash}|128`);
    try {
      const retry = await resolveSong(hash, "128");
      result = await tryUrls(retry.urls, req.method === "HEAD" ? "HEAD" : "GET");
    } catch (error) {
      lastFetchError = error;
    }
  }

  if (!result) {
    releaseStream();
    logError("stream fetch", lastFetchError);
    res.status(502).json({
      ok: false,
      error: { code: "STREAM_UNAVAILABLE", message: "音频已经无法访问，请稍后重试；如果持续失败，可以去酷狗听原曲。" },
    });
    return;
  }

  const { response: upstream, controller } = result;
  res.status(upstream.status);
  res.setHeader("Access-Control-Allow-Origin", CORS_ALLOW_ORIGIN);
  res.setHeader("Content-Type", mimeFor(info.ext, upstream.headers.get("content-type")));
  res.setHeader("Cache-Control", "no-store");

  for (const headerName of ["content-length", "content-range", "accept-ranges", "etag", "last-modified"]) {
    const value = upstream.headers.get(headerName);
    if (value) res.setHeader(headerName, value);
  }

  if (req.method === "HEAD") {
    if (typeof upstream.body?.cancel === "function") await upstream.body.cancel().catch(() => {});
    releaseStream();
    res.end();
    return;
  }

  if (!upstream.body) {
    releaseStream();
    res.end();
    return;
  }

  const stream = Readable.fromWeb(upstream.body);
  stream.on("error", (error) => {
    logError("stream body", error);
    controller.abort();
    if (!res.writableEnded) res.destroy(error);
  });
  res.on("close", () => controller.abort());
  stream.pipe(res);
});

app.use("/api", (req, res) => {
  res.status(404).json({ ok: false, error: { code: "NOT_FOUND", message: "接口不存在。" } });
});

/* --------------------------------------------------------------- static */

const BLOCKED_STATIC_PREFIXES = /^\/(?:server|node_modules|\.git|\.data)(?:\/|$)/i;
const BLOCKED_STATIC_FILES = /^\/(?:\.env(?:\.[^/]*)?|package(?:-lock)?\.json|Dockerfile|docker-compose\.ya?ml|\.dockerignore|\.gitignore)(?:\/|$)/i;

app.use((req, res, next) => {
  if (BLOCKED_STATIC_PREFIXES.test(req.path) || BLOCKED_STATIC_FILES.test(req.path)) {
    res.status(404).type("text/plain").send("Not found");
    return;
  }
  next();
});

app.get("/assets/js/music-config.js", (req, res) => {
  res.type("application/javascript");
  res.setHeader("Cache-Control", "no-store");
  res.send('/* generated by the local music backend */\nwindow.YUNMO_MUSIC_API = "/api";\n');
});

app.use(
  express.static(SITE_ROOT, {
    dotfiles: "deny",
    index: "index.html",
    redirect: true,
    setHeaders(res, filePath) {
      if (filePath.endsWith(".html")) res.setHeader("Cache-Control", "no-cache");
      else if (/\.(?:css|js|woff2|webp|png|jpg|jpeg|svg|ico)$/i.test(filePath)) res.setHeader("Cache-Control", "public, max-age=3600");
    },
  })
);

app.use((req, res) => {
  if (req.path.startsWith("/api/")) {
    res.status(404).json({ ok: false, error: { code: "NOT_FOUND", message: "接口不存在。" } });
    return;
  }
  res.status(404).sendFile(path.join(SITE_ROOT, "404.html"));
});

/* ---------------------------------------------------------------- start */

let coreApp = null;
let webServer = null;

try {
  // The core server reads PORT and HOST when startService() is called.
  process.env.PORT = String(CORE_PORT);
  process.env.HOST = "127.0.0.1";
  coreApp = await startService();
  // The core server is only for our gateway; do not expose its many routes.
  process.env.PORT = String(WEB_PORT);
  process.env.HOST = WEB_HOST;

  try {
    await ensureDevice();
  } catch (error) {
    logError("initial device registration", error);
  }

  webServer = app.listen(WEB_PORT, WEB_HOST, () => {
    console.log(`[yunmo] site + music API running at http://127.0.0.1:${WEB_PORT}`);
    console.log(`[yunmo] music core: kugoumusicapi@${coreVersion} (${PLATFORM}), internal port ${CORE_PORT}`);
  });
} catch (error) {
  logError("startup", error);
  process.exitCode = 1;
}

function shutdown(signal) {
  console.log(`[yunmo] ${signal}: shutting down…`);
  try {
    webServer?.close();
    coreApp?.service?.close();
  } finally {
    process.exit(0);
  }
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
