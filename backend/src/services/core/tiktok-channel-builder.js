"use strict";

const fs = require("fs");
const os = require("os");
const net = require("net");
const path = require("path");
const crypto = require("crypto");
const { spawn } = require("child_process");
const { CDPClient, getTargets } = require("./cdp");
const { LocalProxyManager, parseProxyInput } = require("./proxy-bridge");
const {
  listAllMediaFilesRecursive,
  resolveSafeMediaPath,
  buildMediaUrlFromRelPath,
  describeMediaFileInVietnamese,
} = require("./media-naming");

const TIKTOK_GOLDEN_HOUR_PRESETS = {
  viral_standard: {
    id: "viral_standard",
    label: "🔥 4 Khung Giờ Vàng Đề Xuất Xu Hướng TikTok (07:30 · 11:45 · 18:15 · 20:45)",
    slots: ["07:30", "11:45", "18:15", "20:45"],
  },
  tiktok_shop_aff: {
    id: "tiktok_shop_aff",
    label: "🛒 4 Khung Giờ Vàng Affiliate / Chốt Đơn Giỏ Hàng (08:00 · 12:00 · 19:30 · 21:30)",
    slots: ["08:00", "12:00", "19:30", "21:30"],
  },
  entertainment_film: {
    id: "entertainment_film",
    label: "🎬 4 Khung Giờ Vàng Phim Ngắn / Giải Trí Đêm (07:00 · 12:15 · 18:30 · 21:45)",
    slots: ["07:00", "12:15", "18:30", "21:45"],
  },
  custom: {
    id: "custom",
    label: "⚙️ Tùy chỉnh khung giờ vàng riêng",
    slots: ["07:30", "11:45", "18:15", "20:45"],
  },
};

const SLOT_PERIOD_LABELS = [
  "🌅 Khung Vàng Sáng",
  "☀️ Khung Vàng Trưa",
  "🌇 Khung Vàng Chiều Tối",
  "🌙 Khung Vàng Prime-Time Đêm",
];

const TIKTOK_AUTH_COOKIE_NAMES = new Set([
  "sessionid",
  "sessionid_ss",
  "sid_tt",
  "uid_tt",
  "uid_tt_ss",
  "sid_guard",
  "sso_uid_tt",
]);

const DEFAULT_WEB_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function normalizeHmString(raw = "", fallback = "07:30") {
  const m = String(raw || "")
    .trim()
    .match(/^(\d{1,2})\s*[:hH.]\s*(\d{1,2})$/);
  if (!m) return fallback;
  const hh = Math.max(0, Math.min(23, parseInt(m[1], 10) || 0));
  const mm = Math.max(0, Math.min(59, parseInt(m[2], 10) || 0));
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

function snapMinutesToFive(hmStr = "07:30") {
  const norm = normalizeHmString(hmStr, "07:30");
  const [hStr, mStr] = norm.split(":");
  let hh = parseInt(hStr, 10) || 0;
  let mm = Math.round((parseInt(mStr, 10) || 0) / 5) * 5;
  if (mm >= 60) {
    mm = 0;
    hh = (hh + 1) % 24;
  }
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

function addMinutesToHm(hmStr = "07:30", deltaMin = 0) {
  const norm = normalizeHmString(hmStr, "07:30");
  const [hStr, mStr] = norm.split(":");
  let total = (parseInt(hStr, 10) || 0) * 60 + (parseInt(mStr, 10) || 0) + Number(deltaMin || 0);
  total = ((total % 1440) + 1440) % 1440;
  const hh = Math.floor(total / 60);
  const mm = total % 60;
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

function formatLocalYmd(dateObj = new Date()) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, "0");
  const d = String(dateObj.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatLocalHm(dateObj = new Date()) {
  const hh = String(dateObj.getHours()).padStart(2, "0");
  const mm = String(dateObj.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

function buildLocalTimestampMs(ymdStr, hmStr) {
  const [y, mo, d] = String(ymdStr).split("-").map((n) => parseInt(n, 10));
  const [hh, mm] = String(hmStr).split(":").map((n) => parseInt(n, 10));
  return new Date(y, (mo || 1) - 1, d || 1, hh || 0, mm || 0, 0, 0).getTime();
}

function isProxySegment(seg = "") {
  const s = String(seg || "").trim();
  if (!s) return false;
  return (
    /^(?:socks[45]?|https?|vless|vmess|trojan|ss):\/\//i.test(s) ||
    /^(?:\d{1,3}\.){3}\d{1,3}:\d{2,5}(?::[^\s|]+)?$/.test(s) ||
    /^[a-z0-9.-]+\.[a-z]{2,}:\d{2,5}:[^:|]+:[^:|]+$/i.test(s)
  );
}

function extractBareTikTokToken(raw = "") {
  let s = String(raw || "").trim();
  if (!s) return "";
  const kvMatch = s.match(/^(?:token|access_token|session_token|tt_token|tiktok_token)\s*[:=]\s*([^\s;|]+)$/i);
  if (kvMatch) {
    s = kvMatch[1].trim();
  } else if (/^bearer\s+/i.test(s)) {
    s = s.replace(/^bearer\s+/i, "").trim();
  }
  if (!s || s.startsWith("@") || s.includes(" ") || s.includes(":") || s.includes("=") || s.includes(";")) {
    return "";
  }
  if (isProxySegment(s)) return "";
  // Hex TikTok sessionid / sid_tt token (typically 24-128 hex chars)
  if (/^[a-fA-F0-9]{16,160}$/.test(s)) {
    return s;
  }
  // Alphanumeric / base64url session token (24-260 chars, contains digits & letters, no Vietnamese diacritics)
  if (/^[A-Za-z0-9._-]{24,260}$/.test(s) && /[0-9]/.test(s) && /[a-zA-Z]/.test(s)) {
    return s;
  }
  return "";
}

function maskTokenPreview(tokenStr = "") {
  const t = String(tokenStr || "").trim();
  if (!t) return "";
  if (t.length <= 10) return `${t.slice(0, 3)}***`;
  return `${t.slice(0, 6)}...${t.slice(-4)}`;
}

function buildCookiesFromRawToken(tokenValue = "") {
  const tok = String(tokenValue || "").trim();
  if (!tok) return [];
  return [
    { name: "sessionid", value: tok, domain: ".tiktok.com", path: "/", secure: true, httpOnly: true },
    { name: "sessionid_ss", value: tok, domain: ".tiktok.com", path: "/", secure: true, httpOnly: true },
    { name: "sid_tt", value: tok, domain: ".tiktok.com", path: "/", secure: true, httpOnly: true },
  ];
}

function extractPrimaryAuthTokenFromCookies(cookies = []) {
  if (!Array.isArray(cookies)) return "";
  const preferred = ["sessionid", "sessionid_ss", "sid_tt", "uid_tt"];
  for (const key of preferred) {
    const found = cookies.find((c) => c && String(c.name || "").toLowerCase() === key && String(c.value || "").trim());
    if (found) return String(found.value).trim();
  }
  return "";
}

function extractTikTokUidFromCookies(cookies = []) {
  if (!Array.isArray(cookies)) return "";
  for (const key of ["uid_tt", "uid_tt_ss", "sso_uid_tt"]) {
    const found = cookies.find(
      (c) => c && String(c.name || "").toLowerCase() === key && String(c.value || "").trim().length >= 4
    );
    if (found) return String(found.value).trim();
  }
  return "";
}

function extractSessionIdFromCookies(cookies = []) {
  if (!Array.isArray(cookies)) return "";
  for (const key of ["sessionid", "sessionid_ss", "sid_tt"]) {
    const found = cookies.find(
      (c) => c && String(c.name || "").toLowerCase() === key && String(c.value || "").trim().length >= 8
    );
    if (found) return String(found.value).trim();
  }
  return "";
}

function isPlaceholderTikTokHandle(handle = "") {
  const h = String(handle || "").trim();
  return !h || /^@(?:kenh_tiktok|tiktok_channel|tiktok_token|tiktok_qr|tiktok_chrome)_\d+$/i.test(h);
}

function parseTikTokCookiesInput(rawCookieStr = "") {
  const txt = String(rawCookieStr || "").trim();
  if (!txt) return [];

  // 1. JSON array or object
  if (txt.startsWith("[") || txt.startsWith("{")) {
    try {
      const parsed = JSON.parse(txt);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        const directTok = parsed.token || parsed.access_token || parsed.sessionid || parsed.sid_tt;
        if (typeof directTok === "string" && directTok.trim() && !Array.isArray(parsed.cookies)) {
          const built = buildCookiesFromRawToken(directTok.trim());
          for (const [k, v] of Object.entries(parsed)) {
            if (TIKTOK_AUTH_COOKIE_NAMES.has(k.toLowerCase()) && typeof v === "string" && v.trim()) {
              if (!built.some((c) => c.name.toLowerCase() === k.toLowerCase())) {
                built.push({ name: k, value: v.trim(), domain: ".tiktok.com", path: "/", secure: true });
              }
            }
          }
          return built;
        }
      }
      const arr = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed.cookies)
        ? parsed.cookies
        : Object.entries(parsed).map(([name, value]) => ({ name, value: String(value) }));
      return arr
        .filter((c) => c && c.name && c.value !== undefined)
        .map((c) => ({
          name: String(c.name).trim(),
          value: String(c.value).trim(),
          domain: c.domain || ".tiktok.com",
          path: c.path || "/",
          secure: c.secure !== false,
          httpOnly: Boolean(c.httpOnly),
        }));
    } catch (_e) {
      // fall through
    }
  }

  // 2. Try Base64-encoded JSON cookie export (`W3s...` / `eyJ...`)
  if (/^(?:W3s|eyJ)[A-Za-z0-9+/=_-]{20,}$/.test(txt)) {
    try {
      const decoded = Buffer.from(txt, "base64").toString("utf8").trim();
      if (decoded.startsWith("[") || decoded.startsWith("{")) {
        const inner = parseTikTokCookiesInput(decoded);
        if (inner.length > 0) return inner;
      }
    } catch (_e) {}
  }

  // 3. Bare Token or `token=...`
  const bareTok = extractBareTikTokToken(txt);
  if (bareTok) {
    return buildCookiesFromRawToken(bareTok);
  }

  // 4. Semicolon-separated Cookie header string (`sessionid=...; sid_tt=...`)
  if (!txt.includes("=")) return [];
  const out = [];
  for (const seg of txt.split(";")) {
    const eq = seg.indexOf("=");
    if (eq <= 0) continue;
    const rawName = seg.slice(0, eq).trim();
    const value = seg.slice(eq + 1).trim();
    if (!rawName || !value) continue;
    if (/^(?:token|access_token|session_token|tt_token)$/i.test(rawName)) {
      out.push(...buildCookiesFromRawToken(value));
      continue;
    }
    out.push({
      name: rawName,
      value,
      domain: ".tiktok.com",
      path: "/",
      secure: true,
    });
  }
  // If user pasted `sessionid=xxx` alone, mirror `sessionid_ss` and `sid_tt` if absent so TikTok Studio recognizes full session
  const sessCk = out.find((c) => c.name.toLowerCase() === "sessionid");
  if (sessCk && sessCk.value) {
    if (!out.some((c) => c.name.toLowerCase() === "sessionid_ss")) {
      out.push({ name: "sessionid_ss", value: sessCk.value, domain: ".tiktok.com", path: "/", secure: true });
    }
    if (!out.some((c) => c.name.toLowerCase() === "sid_tt")) {
      out.push({ name: "sid_tt", value: sessCk.value, domain: ".tiktok.com", path: "/", secure: true });
    }
  }
  return out;
}

function hasValidTikTokAuthCookies(cookies = []) {
  return (Array.isArray(cookies) ? cookies : []).some(
    (c) => c && TIKTOK_AUTH_COOKIE_NAMES.has(String(c.name || "").toLowerCase()) && String(c.value || "").length >= 8
  );
}

/**
 * Parses TikTok `__UNIVERSAL_DATA_FOR_REHYDRATION__` or `SIGI_STATE` HTML to extract real-time channel metrics & videos.
 */
function parseTikTokHydrationHtml(html = "", fallbackHandle = "") {
  const src = String(html || "");
  if (!src) return null;

  let uniqueId = "";
  let nickname = "";
  let avatarUrl = "";
  let verified = false;
  let signature = "";
  let followerCount = 0;
  let followingCount = 0;
  let heartCount = 0;
  let videoCount = 0;
  const videos = [];

  // 1. Parse __UNIVERSAL_DATA_FOR_REHYDRATION__
  const uniMatch = src.match(
    /<script[^>]*id=["']__UNIVERSAL_DATA_FOR_REHYDRATION__["'][^>]*>([\s\S]*?)<\/script>/i
  );
  if (uniMatch && uniMatch[1]) {
    try {
      const uni = JSON.parse(uniMatch[1].trim());
      const scope = uni?.__DEFAULT_SCOPE__ || {};
      const appUser = scope["webapp.app-context"]?.user;
      if (appUser) {
        uniqueId = appUser.uniqueId || uniqueId;
        nickname = appUser.nickName || appUser.nickname || nickname;
        avatarUrl = appUser.avatarUri?.[0] || appUser.avatarThumb || avatarUrl;
      }
      const detail = scope["webapp.user-detail"]?.userInfo;
      if (detail) {
        const u = detail.user || {};
        const st = detail.stats || detail.statsV2 || {};
        uniqueId = u.uniqueId || uniqueId;
        nickname = u.nickname || nickname;
        avatarUrl = u.avatarMedium || u.avatarThumb || u.avatarLarger || avatarUrl;
        verified = Boolean(u.verified);
        signature = String(u.signature || "");
        followerCount = Number(st.followerCount || 0) || 0;
        followingCount = Number(st.followingCount || 0) || 0;
        heartCount = Number(st.heartCount ?? st.heart ?? 0) || 0;
        videoCount = Number(st.videoCount || 0) || 0;
      }
      const itemList =
        scope["webapp.user-detail"]?.itemList ||
        scope["webapp.video-detail"]?.itemInfo?.itemStruct
          ? [scope["webapp.video-detail"]?.itemInfo?.itemStruct].filter(Boolean)
          : [];
      const rawItems = Array.isArray(scope["webapp.user-detail"]?.itemList)
        ? scope["webapp.user-detail"].itemList
        : itemList;
      for (const it of rawItems) {
        if (!it || !it.id) continue;
        const handleForUrl = (it.author?.uniqueId || uniqueId || fallbackHandle || "").replace(/^@+/, "");
        videos.push({
          videoId: String(it.id),
          url: handleForUrl
            ? `https://www.tiktok.com/@${handleForUrl}/video/${it.id}`
            : `https://www.tiktok.com/video/${it.id}`,
          desc: String(it.desc || ""),
          createTime: Number(it.createTime || 0) ? Number(it.createTime) * 1000 : 0,
          playCount: Number(it.stats?.playCount || 0) || 0,
          diggCount: Number(it.stats?.diggCount || 0) || 0,
          commentCount: Number(it.stats?.commentCount || 0) || 0,
          shareCount: Number(it.stats?.shareCount || 0) || 0,
          collectCount: Number(it.stats?.collectCount || 0) || 0,
          coverUrl: it.video?.cover || it.video?.originCover || "",
        });
      }
    } catch (_e) {}
  }

  // 2. Fallback: SIGI_STATE
  if (!uniqueId) {
    const sigiMatch = src.match(/<script[^>]*id=["']SIGI_STATE["'][^>]*>([\s\S]*?)<\/script>/i);
    if (sigiMatch && sigiMatch[1]) {
      try {
        const sigi = JSON.parse(sigiMatch[1].trim());
        const users = sigi?.UserModule?.users || {};
        const statsMap = sigi?.UserModule?.stats || {};
        const firstKey = Object.keys(users)[0];
        if (firstKey && users[firstKey]) {
          const u = users[firstKey];
          const st = statsMap[firstKey] || {};
          uniqueId = u.uniqueId || firstKey;
          nickname = u.nickname || nickname;
          avatarUrl = u.avatarMedium || u.avatarThumb || avatarUrl;
          verified = Boolean(u.verified);
          signature = String(u.signature || "");
          followerCount = Number(st.followerCount || 0) || 0;
          followingCount = Number(st.followingCount || 0) || 0;
          heartCount = Number(st.heartCount ?? st.heart ?? 0) || 0;
          videoCount = Number(st.videoCount || 0) || 0;
        }
        const itemMod = sigi?.ItemModule || {};
        for (const it of Object.values(itemMod)) {
          if (!it || !it.id) continue;
          const h = (it.author || uniqueId || fallbackHandle || "").replace(/^@+/, "");
          videos.push({
            videoId: String(it.id),
            url: h ? `https://www.tiktok.com/@${h}/video/${it.id}` : `https://www.tiktok.com/video/${it.id}`,
            desc: String(it.desc || ""),
            createTime: Number(it.createTime || 0) ? Number(it.createTime) * 1000 : 0,
            playCount: Number(it.stats?.playCount || 0) || 0,
            diggCount: Number(it.stats?.diggCount || 0) || 0,
            commentCount: Number(it.stats?.commentCount || 0) || 0,
            shareCount: Number(it.stats?.shareCount || 0) || 0,
            collectCount: Number(it.stats?.collectCount || 0) || 0,
            coverUrl: it.video?.cover || "",
          });
        }
      } catch (_e) {}
    }
  }

  // 3. Lightweight regex fallback if JSON script structure varied
  if (!uniqueId) {
    const uMatch = src.match(/"uniqueId"\s*:\s*"([a-zA-Z0-9._]{2,40})"/);
    const nMatch = src.match(/"nickname"\s*:\s*"([^"\\]{1,64})"/);
    const fMatch = src.match(/"followerCount"\s*:\s*(\d+)/);
    const hMatch = src.match(/"heartCount"\s*:\s*(\d+)/);
    const vMatch = src.match(/"videoCount"\s*:\s*(\d+)/);
    if (uMatch) {
      uniqueId = uMatch[1];
      nickname = nMatch ? nMatch[1] : uniqueId;
      followerCount = fMatch ? Number(fMatch[1]) || 0 : 0;
      heartCount = hMatch ? Number(hMatch[1]) || 0 : 0;
      videoCount = vMatch ? Number(vMatch[1]) || 0 : 0;
    }
  }

  if (!uniqueId && !followerCount && !videos.length) return null;

  videos.sort((a, b) => (b.createTime || 0) - (a.createTime || 0));
  return {
    uniqueId,
    handle: uniqueId ? `@${uniqueId.replace(/^@+/, "")}` : fallbackHandle || "",
    nickname: nickname || uniqueId || "",
    avatarUrl,
    verified,
    signature,
    stats: {
      followerCount,
      followingCount,
      heartCount,
      videoCount,
      totalRecentViews: videos.reduce((sum, v) => sum + (v.playCount || 0), 0),
    },
    videos: videos.slice(0, 24),
  };
}

/**
 * Parses multi-line bulk TikTok account / Token text pasted by the user:
 * - Bare Token: `eb94a1c2d3e4f5061728394a5b6c7d8e`
 * - Token + Proxy: `eb94a1c2d3e4f5061728394a5b6c7d8e | ip:port:user:pass`
 * - Handle + Token: `@handle | eb94a1c2d3e4f5061728394a5b6c7d8e | proxy`
 * - `@handle | Tên kênh | sessionid=...; sid_tt=... | proxy`
 * - `@handle | [...]` (JSON Cookie-Editor array)
 * - `username|password|2fa|proxy`
 */
function parseTikTokBulkAccountLines(rawText = "") {
  const raw = String(rawText || "").replace(/^\uFEFF/, "").trim();
  if (!raw) return [];

  if ((raw.startsWith("[") && raw.endsWith("]")) || (raw.startsWith("{") && raw.endsWith("}"))) {
    const cookies = parseTikTokCookiesInput(raw);
    if (cookies.length > 0) {
      const tok = extractPrimaryAuthTokenFromCookies(cookies);
      return [
        {
          handle: "@tiktok_channel_1",
          name: "Kênh TikTok #1",
          cookies,
          authMethod: "token",
          tokenPreview: maskTokenPreview(tok),
          username: "",
          password: "",
          twoFa: "",
          proxy: "",
        },
      ];
    }
  }

  const lines = raw.split(/\r?\n/);
  const parsed = [];

  for (let i = 0; i < lines.length; i += 1) {
    const line = String(lines[i] || "").trim();
    if (!line || line.startsWith("#")) continue;

    let handle = "";
    let name = "";
    let username = "";
    let password = "";
    let twoFa = "";
    let proxy = "";
    let cookies = [];
    let authMethod = "manual";

    const jsonIdx = line.indexOf("[{");
    if (jsonIdx >= 0) {
      const prefix = line.slice(0, jsonIdx).replace(/[|\s]+$/, "").trim();
      const jsonPart = line.slice(jsonIdx).trim();
      cookies = parseTikTokCookiesInput(jsonPart);
      authMethod = "token";
      if (prefix) {
        const pParts = prefix.split("|").map((s) => s.trim()).filter(Boolean);
        handle = pParts[0] || "";
        name = pParts[1] || pParts[0] || "";
      }
    } else if (line.includes("|")) {
      const parts = line.split("|").map((s) => s.trim()).filter(Boolean);
      const remaining = [];
      for (const seg of parts) {
        if (
          /sessionid(?:_ss)?=|sid_tt=|uid_tt=|^(?:token|access_token|session_token|tt_token)\s*[:=]/i.test(seg)
        ) {
          cookies = parseTikTokCookiesInput(seg);
          authMethod = "token";
        } else if (isProxySegment(seg)) {
          proxy = seg;
        } else if (!cookies.length && extractBareTikTokToken(seg)) {
          cookies = buildCookiesFromRawToken(extractBareTikTokToken(seg));
          authMethod = "token";
        } else {
          remaining.push(seg);
        }
      }

      if (cookies.length > 0) {
        handle = remaining[0] || "";
        name = remaining[1] || remaining[0] || "";
      } else if (remaining.length >= 2 && !remaining[0].startsWith("@") && remaining[1].length >= 4) {
        username = remaining[0];
        password = remaining[1];
        twoFa = remaining[2] || "";
        handle = username.startsWith("@") ? username : `@${username.split("@")[0]}`;
        name = username;
      } else {
        handle = remaining[0] || "";
        name = remaining[1] || remaining[0] || "";
      }
    } else {
      const tryCookies = parseTikTokCookiesInput(line);
      if (tryCookies.length > 0 && hasValidTikTokAuthCookies(tryCookies)) {
        cookies = tryCookies;
        authMethod = "token";
      } else {
        handle = line;
        name = line;
      }
    }

    const tokVal = extractPrimaryAuthTokenFromCookies(cookies);
    const cleanHandle = handle
      ? handle.startsWith("@")
        ? handle
        : `@${handle.replace(/\s+/g, "_").replace(/^@+/, "")}`
      : `@kenh_tiktok_${parsed.length + 1}`;
    const cleanName = name || cleanHandle;

    parsed.push({
      handle: cleanHandle,
      name: cleanName,
      username,
      password,
      twoFa,
      proxy,
      cookies,
      authMethod: cookies.length > 0 ? authMethod : "chrome",
      tokenPreview: maskTokenPreview(tokVal),
    });
  }

  return parsed;
}

function allocateFreeTcpPort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const addr = srv.address();
      const port = addr && typeof addr === "object" ? addr.port : 0;
      srv.close(() => resolve(port));
    });
  });
}

function listVideosInCustomFolderRecursive(rootDir, maxFiles = 500) {
  const results = [];
  if (!rootDir || !fs.existsSync(rootDir)) return results;
  const walk = (dir, depth = 0) => {
    if (depth > 4 || results.length >= maxFiles) return;
    let entries = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch (_e) {
      return;
    }
    for (const ent of entries) {
      if (results.length >= maxFiles) break;
      if (ent.name.startsWith(".")) continue;
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        walk(full, depth + 1);
      } else if (ent.isFile() && /\.(?:mp4|mov|webm|m4v)$/i.test(ent.name)) {
        try {
          const st = fs.statSync(full);
          if (st.size >= 10 * 1024) {
            results.push({
              fullPath: full,
              title:
                path
                  .parse(ent.name)
                  .name.replace(/^\d+\s*[-_.]\s*(?:Video\s*[-_.]\s*)?/i, "")
                  .trim() || path.parse(ent.name).name,
              filename: ent.name,
              mtimeMs: st.mtimeMs || 0,
              size: st.size,
              previewUrl: `/admin/tiktok-channel/preview-file?path=${encodeURIComponent(full)}`,
            });
          }
        } catch (_e) {}
      }
    }
  };
  walk(rootDir, 0);
  results.sort((a, b) => a.filename.localeCompare(b.filename, "vi", { numeric: true }));
  return results;
}

class TikTokChannelBuilder {
  constructor({ dataDir, store, engine, findChromeBinary, profileBaseUrl = "https://www.tiktok.com" } = {}) {
    this.dataDir = dataDir;
    this.store = store;
    this.engine = engine;
    this.findChromeBinary = findChromeBinary;
    this.profileBaseUrl = profileBaseUrl;

    this.baseDir = path.join(this.dataDir, "tiktok_channel");
    this.profilesDir = path.join(this.dataDir, "tiktok_profiles");
    this.accountsFile = path.join(this.baseDir, "accounts.json");
    this.configFile = path.join(this.baseDir, "config.json");
    this.scheduleFile = path.join(this.baseDir, "schedule.json");
    this.ledgerFile = path.join(this.baseDir, "posted_ledger.json");
    this.activityFile = path.join(this.baseDir, "activity_feed.json");

    fs.mkdirSync(this.baseDir, { recursive: true });
    fs.mkdirSync(this.profilesDir, { recursive: true });

    this.proxyManager = new LocalProxyManager();
    this._activeBrowsers = new Map(); // accountId -> { port, proc, profileDir, visible }
    this._daemonTimer = null;
    this._daemonRunning = false;
    this._workerInFlight = false;
    this._paused = false;
    this._batchCancelRequested = false;
    this._cancelledItemIds = new Set();
    this._activeItemAbortMap = new Map(); // itemId -> { accountId, abort }
    this._triggerDaemonTick = null;

    this.accounts = this._loadJson(this.accountsFile, []);
    const accountsChanged = this._normalizeAccountsIsolation();
    if (accountsChanged) {
      this._saveJson(this.accountsFile, this.accounts);
    }

    this.config = {
      defaultVideoSource: "tool_output_all",
      customFolderPath: "",
      goldenPreset: "viral_standard",
      goldenHours: ["07:30", "11:45", "18:15", "20:45"],
      videosPerDay: 4,
      daysAhead: 10,
      bulkScheduleLimit: 40,
      bulkVideosPerAccount: 1,
      postIntervalMinutes: 0,
      staggerMinutesPerAccount: 5,
      publishMode: "rolling_auto_daemon", // v2.4.8: Native TikTok "Lên lịch" removed -> Direct Headless Background Posting
      autoRefillDaily: true,
      autoScheduleOnSelect: true,
      autoDeletePostedVideo: true,
      maxConcurrency: 3,
      showChromeOnUpload: false,
      captionTemplate: "{title}",
      defaultHashtags: "#xuhuong #fyp #xh #viral #tiktokvietnam",
      ...this._loadJson(this.configFile, {}),
    };
    if (this.config.publishMode === "native_tiktok_schedule") {
      this.config.publishMode = "rolling_auto_daemon";
    }
    if (!Array.isArray(this.config.goldenHours) || this.config.goldenHours.length === 0) {
      this.config.goldenHours = ["07:30", "11:45", "18:15", "20:45"];
    }
    if (this.config.autoDeletePostedVideo === undefined) {
      this.config.autoDeletePostedVideo = true;
    }
    if (this.config.autoScheduleOnSelect === undefined) {
      this.config.autoScheduleOnSelect = true;
    }
    if (this.config.bulkScheduleLimit === undefined) {
      this.config.bulkScheduleLimit = 40;
    }
    if (this.config.bulkVideosPerAccount === undefined) {
      this.config.bulkVideosPerAccount = 1;
    }
    if (this.config.postIntervalMinutes === undefined) {
      this.config.postIntervalMinutes = 0;
    }

    this.schedule = this._loadJson(this.scheduleFile, []);
    // Recover interrupted "running" items, deduplicate identical pending/error slot/video rows,
    // and migrate any legacy "native_tiktok_schedule" / "Lên lịch" rows to clean direct background posting!
    let scheduleCleaned = false;
    const seenPendingErrSlotKeys = new Set();
    const seenPendingErrVideoKeys = new Set();
    const cleanedSchedule = [];
    for (const s of this.schedule) {
      if (!s) continue;
      if (s.publishMode === "native_tiktok_schedule") {
        s.publishMode = "rolling_auto_daemon";
        scheduleCleaned = true;
      }
      if (s.status === "running") {
        s.status = "pending";
        s.liveProgressPct = 0;
        s.liveStep = "";
        s.resultNote = "⏳ Sẵn sàng đăng ngầm — Bấm [🚀 Đăng Ngầm Hàng Loạt Ngay]";
        scheduleCleaned = true;
      }
      if (s.status === "pending" || s.status === "error") {
        const slotDedupeKey = `${s.accountId || ""}|${s.scheduledYmd || ""}|${s.scheduledHm || ""}`;
        const vidNorm = String(s.videoPath || "").trim().toLowerCase();
        const vidDedupeKey = vidNorm ? `${s.accountId || ""}|${vidNorm}` : "";
        if (seenPendingErrSlotKeys.has(slotDedupeKey) || (vidDedupeKey && seenPendingErrVideoKeys.has(vidDedupeKey))) {
          scheduleCleaned = true;
          continue;
        }
        seenPendingErrSlotKeys.add(slotDedupeKey);
        if (vidDedupeKey) seenPendingErrVideoKeys.add(vidDedupeKey);

        if (
          s.status === "error" &&
          /(?:Không bật được|Kênh chưa mở Hẹn giờ|Lên lịch|Không khởi động được trình duyệt Chrome|Đã chặn đăng công khai sớm|phản hồi quá lâu)/i.test(
            String(s.error || "")
          )
        ) {
          s.status = "pending";
          s.error = "";
          s.resultNote = "⏳ Sẵn sàng đăng ngầm — Bấm [🚀 Đăng Ngầm Hàng Loạt Ngay]";
          scheduleCleaned = true;
        } else if (
          s.status === "pending" &&
          /(?:Kênh chưa mở Hẹn giờ|lên lịch)/i.test(String(s.resultNote || ""))
        ) {
          s.resultNote = `⏰ Treo Tool đợi đúng ${s.scheduledYmd || ""} · ${s.scheduledHm || ""} đăng ngầm (hoặc bấm Đăng Ngầm Ngay)`;
          scheduleCleaned = true;
        }
      }
      cleanedSchedule.push(s);
    }
    if (scheduleCleaned) {
      this.schedule = cleanedSchedule;
      this._saveJson(this.scheduleFile, this.schedule);
    }
    this.postedLedger = this._loadJson(this.ledgerFile, {});
    this.activityFeed = this._loadJson(this.activityFile, []);
  }

  /**
   * Enforces strict 1-Profile = 1-Ních TikTok isolation (`v2.4.8`):
   * - Assigns every TikTok account its own permanent `profileSlotIndex` (#1, #2, #3...)
   * - Locks `lockedUidTt` / `lockedSessionId` so another TikTok account can NEVER mix into this profile
   * - Ensures dedicated `tiktok_profiles/<acc.id>` directory exists on disk
   */
  _normalizeAccountsIsolation() {
    let changed = false;
    const usedSlots = new Set();
    let maxSlot = 0;
    for (const a of this.accounts) {
      if (!a) continue;
      const slot = Number(a.profileSlotIndex) || 0;
      if (slot > 0 && !usedSlots.has(slot)) {
        usedSlots.add(slot);
        if (slot > maxSlot) maxSlot = slot;
      } else if (slot > 0) {
        a.profileSlotIndex = 0;
        changed = true;
      }
    }
    for (const a of this.accounts) {
      if (!a) continue;
      if (!Number(a.profileSlotIndex) || a.profileSlotIndex <= 0) {
        maxSlot += 1;
        a.profileSlotIndex = maxSlot;
        usedSlots.add(maxSlot);
        changed = true;
      }
      const uid = extractTikTokUidFromCookies(a.cookies);
      if (uid && !a.lockedUidTt) {
        a.lockedUidTt = uid;
        changed = true;
      }
      const sessId = extractSessionIdFromCookies(a.cookies);
      if (sessId && a.lockedSessionId !== sessId) {
        a.lockedSessionId = sessId;
        changed = true;
      }
      if (a.id) {
        try {
          fs.mkdirSync(path.join(this.profilesDir, a.id), { recursive: true });
        } catch (_e) {}
      }
    }
    return changed;
  }

  _loadJson(fp, fallback) {
    try {
      if (fs.existsSync(fp)) {
        const raw = fs.readFileSync(fp, "utf8").trim();
        if (raw) return JSON.parse(raw);
      }
    } catch (_e) {}
    return fallback;
  }

  _saveJson(fp, val) {
    fs.mkdirSync(path.dirname(fp), { recursive: true });
    const tmp = `${fp}.${process.pid}.${Date.now()}.${Math.random().toString(16).slice(2, 6)}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(val, null, 2), "utf8");
    fs.renameSync(tmp, fp);
  }

  saveAccounts() {
    this._normalizeAccountsIsolation();
    this._saveJson(this.accountsFile, this.accounts);
  }

  saveConfig(partial = {}) {
    const next = { ...this.config, ...partial };
    if (
      partial.goldenPreset &&
      TIKTOK_GOLDEN_HOUR_PRESETS[partial.goldenPreset] &&
      partial.goldenPreset !== "custom" &&
      !partial.goldenHours
    ) {
      next.goldenHours = [...TIKTOK_GOLDEN_HOUR_PRESETS[partial.goldenPreset].slots];
    }
    if (Array.isArray(next.goldenHours)) {
      next.goldenHours = next.goldenHours
        .map((t, idx) => normalizeHmString(t, TIKTOK_GOLDEN_HOUR_PRESETS.viral_standard.slots[idx] || "20:45"))
        .slice(0, 8);
      while (next.goldenHours.length < 4) {
        next.goldenHours.push(
          TIKTOK_GOLDEN_HOUR_PRESETS.viral_standard.slots[next.goldenHours.length] || "20:45"
        );
      }
    }
    if (next.publishMode === "native_tiktok_schedule" || !next.publishMode) {
      next.publishMode = "rolling_auto_daemon";
    }
    next.videosPerDay = Math.max(1, Math.min(8, Number(next.videosPerDay) || 4));
    next.daysAhead = Math.max(1, Math.min(30, Number(next.daysAhead) || 10));
    next.bulkScheduleLimit = Math.max(0, Math.min(200, Number(next.bulkScheduleLimit ?? 40)));
    next.bulkVideosPerAccount = Math.max(0, Math.min(100, Number(next.bulkVideosPerAccount ?? 1)));
    next.postIntervalMinutes = Math.max(0, Math.min(720, Number(next.postIntervalMinutes ?? 0)));
    next.maxConcurrency = Math.max(1, Math.min(6, Number(next.maxConcurrency) || 3));
    next.staggerMinutesPerAccount = Math.max(0, Math.min(20, Number(next.staggerMinutesPerAccount ?? 5)));
    next.autoRefillDaily = next.autoRefillDaily !== false;
    next.autoScheduleOnSelect = next.autoScheduleOnSelect !== false;
    next.autoDeletePostedVideo = next.autoDeletePostedVideo !== false;
    this.config = next;
    this._saveJson(this.configFile, this.config);
    return this.config;
  }

  saveSchedule() {
    this._saveJson(this.scheduleFile, this.schedule);
  }

  saveLedger() {
    this._saveJson(this.ledgerFile, this.postedLedger);
  }

  saveActivity() {
    if (this.activityFeed.length > 180) {
      this.activityFeed = this.activityFeed.slice(0, 180);
    }
    this._saveJson(this.activityFile, this.activityFeed);
  }

  recordActivity({
    level = "info",
    action = "event",
    accountId = "",
    handle = "",
    videoTitle = "",
    message = "",
    postUrl = "",
  } = {}) {
    const entry = {
      id: `ttact_${Date.now()}_${crypto.randomBytes(2).toString("hex")}`,
      ts: Date.now(),
      level,
      action,
      accountId,
      handle,
      videoTitle,
      message,
      postUrl,
    };
    this.activityFeed.unshift(entry);
    if (this.activityFeed.length > 180) {
      this.activityFeed.length = 180;
    }
    try {
      this.saveActivity();
    } catch (_e) {}
    return entry;
  }

  log(msg, level = "info", meta = null) {
    if (this.engine && typeof this.engine.log === "function") {
      this.engine.log(`[📈 Xây Kênh TikTok] ${msg}`, level);
    }
    if (meta && typeof meta === "object") {
      this.recordActivity({ level, message: msg, ...meta });
    }
  }

  isAllowedPreviewPath(fullPath = "") {
    if (!fullPath) return false;
    const norm = path.resolve(fullPath).toLowerCase();
    if (this.store?.mediaDir && norm.startsWith(path.resolve(this.store.mediaDir).toLowerCase())) {
      return true;
    }
    if (this.config.customFolderPath && norm.startsWith(path.resolve(this.config.customFolderPath).toLowerCase())) {
      return true;
    }
    return this.schedule.some((s) => s && s.videoPath && path.resolve(s.videoPath).toLowerCase() === norm);
  }

  // ==================== VIDEO SOURCES & CUSTOM VIDEO CATALOG ====================
  listAvailableVideoSources() {
    const mediaDir = this.store?.mediaDir || "";
    const allMediaFiles = mediaDir ? listAllMediaFilesRecursive(mediaDir) : [];
    const mp4Media = allMediaFiles.filter(
      (f) =>
        /\.(?:mp4|mov|m4v|webm)$/i.test(f.name || f.relPath || f.basename || "") &&
        !/^clone_src_/i.test(f.basename || "")
    );

    const batchDoneCount = (Array.isArray(this.store?.batchRows) ? this.store.batchRows : []).filter(
      (r) => r && r.status === "done" && r.filename
    ).length;

    const consistentCards = Array.isArray(this.store?.consistentStudio?.cards)
      ? this.store.consistentStudio.cards
      : [];
    const consistentDoneCount =
      consistentCards.filter((c) => c && c.status === "done" && c.filename).length +
      (this.store?.consistentStudio?.lastMergedFilm?.filename ? 1 : 0);

    const sources = [
      {
        id: "tool_output_all",
        label: `📂 Tất cả file Video ở Thư Mục Tool Đã Chạy (${mp4Media.length} file MP4)`,
        count: mp4Media.length,
      },
    ];

    const folderCounts = new Map();
    for (const f of mp4Media) {
      const rel = String(f.name || f.relPath || "").replace(/\\/g, "/");
      const slashIdx = rel.lastIndexOf("/");
      if (slashIdx > 0) {
        const sub = rel.slice(0, slashIdx);
        folderCounts.set(sub, (folderCounts.get(sub) || 0) + 1);
      }
    }
    const sortedFolders = [...folderCounts.entries()].sort((a, b) =>
      b[0].localeCompare(a[0], "vi", { numeric: true })
    );
    for (const [sub, cnt] of sortedFolders) {
      sources.push({
        id: `media_subfolder:${sub}`,
        label: `📁 File ở Thư Mục Đợt Chạy: ${sub} (${cnt} file video)`,
        count: cnt,
      });
    }

    sources.push(
      {
        id: "batch",
        label: `🎬 Mục Sản xuất hàng loạt (${batchDoneCount || mp4Media.length} video sẵn sàng)`,
        count: batchDoneCount || mp4Media.length,
      },
      {
        id: "consistent",
        label: `🎞️ Mục Video Đồng Nhất — Phim & Series (${consistentDoneCount} video)`,
        count: consistentDoneCount,
      }
    );

    if (this.config.customFolderPath && fs.existsSync(this.config.customFolderPath)) {
      const customVids = listVideosInCustomFolderRecursive(this.config.customFolderPath, 300);
      sources.push({
        id: `custom_dir:${this.config.customFolderPath}`,
        label: `💻 Thư mục máy tính đã chọn: ${this.config.customFolderPath} (${customVids.length} file video)`,
        count: customVids.length,
      });
    }

    return sources;
  }

  collectVideosFromSource(sourceId = "") {
    const src = String(sourceId || this.config.defaultVideoSource || "tool_output_all").trim();
    const mediaDir = this.store?.mediaDir || "";
    const candidates = [];
    const seenPaths = new Set();

    const pushMediaRelFile = (relFilename, fallbackTitle = "") => {
      if (!relFilename || !mediaDir) return;
      const resolved = resolveSafeMediaPath(mediaDir, relFilename);
      const fullPath = resolved ? resolved.fullPath : path.join(mediaDir, path.basename(relFilename));
      if (!fs.existsSync(fullPath) || !/\.(?:mp4|mov|m4v|webm)$/i.test(fullPath)) return;
      if (/^clone_src_/i.test(path.basename(fullPath))) return;
      const normKey = path.resolve(fullPath).toLowerCase();
      if (seenPaths.has(normKey)) return;
      seenPaths.add(normKey);
      let st = null;
      try {
        st = fs.statSync(fullPath);
      } catch (_e) {}
      const rel = resolved ? resolved.relPath : path.basename(relFilename);
      const desc = describeMediaFileInVietnamese(rel);
      candidates.push({
        fullPath,
        relPath: rel,
        filename: path.basename(fullPath),
        title: fallbackTitle || desc.displayTitleVi || desc.displayTitle || path.parse(fullPath).name,
        previewUrl: buildMediaUrlFromRelPath(rel),
        size: st ? st.size : 0,
        mtimeMs: st ? st.mtimeMs : 0,
      });
    };

    if (src.startsWith("custom_dir:")) {
      const customDir = src.slice("custom_dir:".length).trim() || this.config.customFolderPath;
      return listVideosInCustomFolderRecursive(customDir, 500);
    }

    if (src.startsWith("media_subfolder:")) {
      const sub = src.slice("media_subfolder:".length).trim().replace(/\\/g, "/");
      const all = mediaDir ? listAllMediaFilesRecursive(mediaDir) : [];
      const matching = all
        .filter((f) => {
          const rel = String(f.name || f.relPath || "").replace(/\\/g, "/");
          return (
            (rel === sub || rel.startsWith(`${sub}/`)) &&
            /\.(?:mp4|mov|m4v|webm)$/i.test(rel) &&
            !/^clone_src_/i.test(f.basename || "")
          );
        })
        .sort((a, b) =>
          String(a.name || a.relPath || "").localeCompare(
            String(b.name || b.relPath || ""),
            "vi",
            { numeric: true }
          )
        );
      for (const f of matching) {
        pushMediaRelFile(f.name || f.relPath);
      }
      return candidates;
    }

    if (src === "consistent") {
      const merged = this.store?.consistentStudio?.lastMergedFilm;
      if (merged && merged.filename) {
        pushMediaRelFile(merged.filename, merged.title || "Phim Đồng Nhất");
      }
      const cards = Array.isArray(this.store?.consistentStudio?.cards)
        ? this.store.consistentStudio.cards
        : [];
      for (const c of cards) {
        if (c && c.status === "done" && c.filename) {
          pushMediaRelFile(c.filename, c.title || "");
        }
      }
      return candidates;
    }

    if (src === "batch") {
      const rows = Array.isArray(this.store?.batchRows) ? this.store.batchRows : [];
      for (const r of rows) {
        if (r && r.status === "done" && r.filename) {
          pushMediaRelFile(r.filename, r.productTitle || r.streamLabel || "");
        }
      }
      if (candidates.length === 0 && mediaDir) {
        const all = listAllMediaFilesRecursive(mediaDir)
          .filter(
            (f) =>
              /\.(?:mp4|mov|m4v|webm)$/i.test(f.name || f.relPath || "") &&
              !/^clone_src_/i.test(f.basename || "")
          )
          .sort((a, b) =>
            String(a.name || a.relPath || "").localeCompare(
              String(b.name || b.relPath || ""),
              "vi",
              { numeric: true }
            )
          );
        for (const f of all) {
          pushMediaRelFile(f.name || f.relPath);
        }
      }
      return candidates;
    }

    // Default: "tool_output_all" / "all_media" — scans all video files directly from the tool's output folders on disk!
    if (mediaDir) {
      const all = listAllMediaFilesRecursive(mediaDir)
        .filter(
          (f) =>
            /\.(?:mp4|mov|m4v|webm)$/i.test(f.name || f.relPath || "") &&
            !/^clone_src_/i.test(f.basename || "")
        )
        .sort((a, b) =>
          String(a.name || a.relPath || "").localeCompare(
            String(b.name || b.relPath || ""),
            "vi",
            { numeric: true }
          )
        );
      for (const f of all) {
        pushMediaRelFile(f.name || f.relPath);
      }
    }
    return candidates;
  }

  listSelectableVideos({ sourceId = "", search = "" } = {}) {
    const rawList = this.collectVideosFromSource(
      sourceId || this.config.defaultVideoSource || "tool_output_all"
    );
    const q = String(search || "").trim().toLowerCase();
    const filtered = q
      ? rawList.filter(
          (v) =>
            String(v.title || "").toLowerCase().includes(q) ||
            String(v.filename || "").toLowerCase().includes(q) ||
            String(v.relPath || "").toLowerCase().includes(q)
        )
      : rawList;

    return filtered.map((v, idx) => {
      const usedOnAccounts = this.accounts
        .filter((a) => v.fullPath && this.isVideoUsedOnAccount(a.id, v.fullPath))
        .map((a) => ({ accountId: a.id, handle: a.handle, name: a.name }));
      return {
        index: idx + 1,
        videoKey: crypto.createHash("sha1").update(path.resolve(v.fullPath || v.filename)).digest("hex").slice(0, 14),
        fullPath: v.fullPath,
        relPath: v.relPath || "",
        filename: v.filename,
        title: v.title || path.parse(v.filename || "Video").name,
        previewUrl:
          v.previewUrl ||
          (v.fullPath ? `/admin/tiktok-channel/preview-file?path=${encodeURIComponent(v.fullPath)}` : ""),
        size: Number(v.size || 0),
        mtimeMs: Number(v.mtimeMs || 0),
        usedOnAccounts,
      };
    });
  }

  _makeLedgerKey(accountId, videoFullPath) {
    return `${accountId}::${path.resolve(videoFullPath).toLowerCase()}`;
  }

  isVideoUsedOnAccount(accountId, videoFullPath) {
    const key = this._makeLedgerKey(accountId, videoFullPath);
    if (this.postedLedger[key]) return true;
    const normTarget = path.resolve(videoFullPath).toLowerCase();
    return this.schedule.some(
      (item) =>
        item &&
        item.accountId === accountId &&
        item.status !== "cancelled" &&
        item.videoPath &&
        path.resolve(item.videoPath).toLowerCase() === normTarget
    );
  }

  isVideoClaimedGlobally(videoFullPath) {
    if (!videoFullPath) return true;
    const normTarget = path.resolve(videoFullPath).toLowerCase();
    const suffix = `::${normTarget}`;
    for (const k of Object.keys(this.postedLedger || {})) {
      if (k.endsWith(suffix)) return true;
    }
    return this.schedule.some(
      (item) =>
        item &&
        item.status !== "cancelled" &&
        item.videoPath &&
        path.resolve(item.videoPath).toLowerCase() === normTarget
    );
  }

  // ==================== ACCOUNT MANAGEMENT: DIRECT CHROME LOGIN & TOKEN LOGIN ====================
  importAccountsBulk(rawText, options = {}) {
    const entries = parseTikTokBulkAccountLines(rawText);
    if (!entries.length) {
      throw new Error(
        "Vui lòng nhập ít nhất 1 dòng tài khoản TikTok (Token, Cookie hoặc @id_kenh)!"
      );
    }

    const defaultSource = String(options.videoSource || "").trim();
    const defaultHashtags = String(options.hashtags || "").trim();
    const overrideProxy = String(options.proxy || "").trim();
    const requireToken = Boolean(options.requireToken);

    if (requireToken && !entries.some((e) => hasValidTikTokAuthCookies(e.cookies))) {
      throw new Error(
        "Token không hợp lệ! Vui lòng dán mã Token TikTok (chuỗi Token sessionid / sid_tt, @handle|TOKEN, hoặc JSON Cookie)."
      );
    }

    let addedCount = 0;
    let updatedCount = 0;
    const touchedIds = [];

    for (const ent of entries) {
      const tokVal = extractPrimaryAuthTokenFromCookies(ent.cookies);
      const incomingUid = extractTikTokUidFromCookies(ent.cookies);
      const incomingSess = extractSessionIdFromCookies(ent.cookies);
      const existing = this.accounts.find((a) => {
        if (incomingUid && a.lockedUidTt) {
          return a.lockedUidTt === incomingUid;
        }
        if (
          ent.handle &&
          !isPlaceholderTikTokHandle(ent.handle) &&
          a.handle.toLowerCase() === ent.handle.toLowerCase()
        ) {
          return true;
        }
        if (tokVal) {
          const existingTok = extractPrimaryAuthTokenFromCookies(a.cookies);
          if (existingTok && existingTok === tokVal) return true;
        }
        return Boolean(
          ent.username && a.username && a.username.toLowerCase() === ent.username.toLowerCase()
        );
      });

      const hasAuthCookie = hasValidTikTokAuthCookies(ent.cookies);
      if (existing) {
        if (ent.name && ent.name !== ent.handle && !/^Kênh TikTok #\d+$/i.test(ent.name)) {
          existing.name = ent.name;
        }
        if (ent.username) existing.username = ent.username;
        if (ent.password) existing.password = ent.password;
        if (ent.twoFa) existing.twoFa = ent.twoFa;
        if (ent.proxy || overrideProxy) existing.proxy = ent.proxy || overrideProxy;
        if (defaultSource) existing.videoSource = defaultSource;
        if (defaultHashtags) existing.hashtags = defaultHashtags;
        if (ent.cookies && ent.cookies.length > 0) {
          existing.cookies = ent.cookies;
          existing.authMethod = ent.authMethod || "token";
          existing.tokenPreview = ent.tokenPreview || maskTokenPreview(tokVal);
          if (incomingUid && !existing.lockedUidTt) existing.lockedUidTt = incomingUid;
          if (incomingSess) existing.lockedSessionId = incomingSess;
          existing.status = hasAuthCookie ? "live" : existing.status;
          existing.statusNote = hasAuthCookie
            ? `🔒 Profile Riêng #${existing.profileSlotIndex || 1} · Token LIVE`
            : existing.statusNote;
        }
        existing.lastWarning = "";
        existing.updatedAt = Date.now();
        updatedCount += 1;
        touchedIds.push(existing.id);
      } else {
        const id = `tt_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;
        const profileDir = path.join(this.profilesDir, id);
        fs.mkdirSync(profileDir, { recursive: true });
        const maxSlot = this.accounts.reduce((mx, x) => Math.max(mx, Number(x?.profileSlotIndex) || 0), 0);
        const slotNum = maxSlot + 1;
        const cleanHandle =
          /^@kenh_tiktok_\d+$/i.test(ent.handle) && hasAuthCookie
            ? `@tiktok_token_${slotNum}`
            : ent.handle;
        const cleanName =
          /^@kenh_tiktok_\d+$/i.test(ent.name) && hasAuthCookie
            ? `Kênh Token #${slotNum}`
            : ent.name || cleanHandle;
        this.accounts.push({
          id,
          profileSlotIndex: slotNum,
          lockedUidTt: incomingUid || "",
          lockedSessionId: incomingSess || "",
          lastWarning: "",
          handle: cleanHandle,
          name: cleanName,
          username: ent.username || "",
          password: ent.password || "",
          twoFa: ent.twoFa || "",
          proxy: ent.proxy || overrideProxy || "",
          cookies: ent.cookies || [],
          authMethod: hasAuthCookie ? ent.authMethod || "token" : "chrome",
          tokenPreview: ent.tokenPreview || maskTokenPreview(tokVal),
          avatarUrl: "",
          profileStats: {
            followerCount: 0,
            followingCount: 0,
            heartCount: 0,
            videoCount: 0,
            totalRecentViews: 0,
          },
          recentChannelVideos: [],
          lastSyncedAt: 0,
          lastPostedAt: 0,
          lastPostTitle: "",
          lastPostUrl: "",
          videoSource: defaultSource || "",
          hashtags: defaultHashtags || "",
          status: hasAuthCookie ? "live" : "need_login",
          statusNote: hasAuthCookie
            ? `🔒 Khóa Profile Riêng #${slotNum} · Token LIVE sẵn sàng đăng ngầm`
            : "Bấm [🌐 Mở Chrome] hoặc [🔑 Nhập Token] để đăng nhập kênh",
          postedCount: 0,
          scheduledCount: 0,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        });
        addedCount += 1;
        touchedIds.push(id);
      }
    }

    this.saveAccounts();
    this.log(
      `Đã nhập ních TikTok: Thêm mới ${addedCount} kênh, cập nhật ${updatedCount} kênh.`,
      "info",
      {
        action: requireToken ? "token_login" : "bulk_import",
        handle: entries[0]?.handle || "",
      }
    );

    return {
      ok: true,
      addedCount,
      updatedCount,
      touchedIds,
      totalAccounts: this.accounts.length,
      accounts: this.listAccountsPublic(),
    };
  }

  async loginWithTokens(payload = {}) {
    let rawText = String(payload.tokensText || payload.token || payload.text || "").trim();
    const singleHandle = String(payload.handle || "").trim();
    const singleName = String(payload.name || "").trim();
    const singleProxy = String(payload.proxy || "").trim();

    if (!rawText) {
      throw new Error("Vui lòng dán mã Token TikTok (1 hoặc nhiều dòng Token)!");
    }

    // If user filled optional Handle / Name with a single-line bare token, combine cleanly
    if (!rawText.includes("\n") && !rawText.includes("|") && (singleHandle || singleName)) {
      const parts = [singleHandle || singleName];
      if (singleName && singleHandle && singleName !== singleHandle) parts.push(singleName);
      parts.push(rawText);
      if (singleProxy) parts.push(singleProxy);
      rawText = parts.join(" | ");
    }

    const imp = this.importAccountsBulk(rawText, {
      proxy: singleProxy,
      videoSource: payload.videoSource || "",
      hashtags: payload.hashtags || "",
      requireToken: true,
    });

    if (payload.syncProfile !== false && imp.touchedIds.length > 0) {
      await this.refreshAccountsStats({
        accountIds: imp.touchedIds,
        timeoutMs: Number(payload.syncTimeoutMs) || 4500,
      }).catch(() => {});
    }

    if (payload.autoSchedule === true && this.config.autoScheduleOnSelect !== false && imp.touchedIds.length > 0) {
      try {
        this.applySourceSelectionAndAutoDaily({
          startDaemonIfAccounts: false,
        });
      } catch (_e) {}
    }

    return {
      ...imp,
      daemon: this.getDaemonStatus(),
      schedule: this.schedule.slice(0, 400),
      accounts: this.listAccountsPublic(),
      report: this.getRealtimeReport(),
    };
  }

  updateAccount(accountId, patch = {}) {
    const acc = this.accounts.find((a) => a.id === accountId);
    if (!acc) throw new Error("Không tìm thấy tài khoản TikTok này.");
    if (patch.name !== undefined) acc.name = String(patch.name || "").trim() || acc.handle;
    if (patch.handle !== undefined) {
      const h = String(patch.handle || "").trim();
      if (h) acc.handle = h.startsWith("@") ? h : `@${h}`;
    }
    if (patch.proxy !== undefined) acc.proxy = String(patch.proxy || "").trim();
    if (patch.videoSource !== undefined) acc.videoSource = String(patch.videoSource || "").trim();
    if (patch.hashtags !== undefined) acc.hashtags = String(patch.hashtags || "").trim();
    const rawTokenOrCookie = patch.rawToken ?? patch.rawCookies;
    if (rawTokenOrCookie !== undefined && String(rawTokenOrCookie).trim()) {
      const c = parseTikTokCookiesInput(rawTokenOrCookie);
      if (c.length > 0) {
        const incomingUid = extractTikTokUidFromCookies(c);
        const incomingSess = extractSessionIdFromCookies(c);
        if (acc.lockedUidTt && incomingUid && acc.lockedUidTt !== incomingUid && !patch.allowReplaceIdentity) {
          throw new Error(
            `🛡️ Profile Riêng #${acc.profileSlotIndex || 1} đã khóa cứng cho ních ${acc.handle} — Đã chặn nạp đè Token của ních TikTok khác để không bị lẫn lộn! Hãy thêm kênh mới riêng.`
          );
        }
        if (incomingUid) {
          const dupOther = this.accounts.find((x) => x.id !== acc.id && x.lockedUidTt === incomingUid);
          if (dupOther) {
            throw new Error(
              `🛡️ Token này thuộc về ních ${dupOther.handle} đang nằm ở Profile Riêng #${
                dupOther.profileSlotIndex || 1
              } — Không gắn trùng 1 ních vào 2 Profile!`
            );
          }
        }
        acc.cookies = c;
        if (incomingUid && (!acc.lockedUidTt || patch.allowReplaceIdentity)) {
          acc.lockedUidTt = incomingUid;
        }
        if (incomingSess) acc.lockedSessionId = incomingSess;
        const tok = extractPrimaryAuthTokenFromCookies(c);
        acc.authMethod = "token";
        acc.tokenPreview = maskTokenPreview(tok);
        acc.lastWarning = "";
        if (hasValidTikTokAuthCookies(c)) {
          acc.status = "live";
          acc.statusNote = `🔒 Profile Riêng #${acc.profileSlotIndex || 1} · Đã cập nhật Token LIVE`;
        }
      }
    }
    acc.updatedAt = Date.now();
    this.saveAccounts();
    return acc;
  }

  deleteAccounts(accountIds = []) {
    const idSet = new Set(Array.isArray(accountIds) ? accountIds : [accountIds]);
    const before = this.accounts.length;
    for (const id of idSet) {
      this._closeAccountBrowser(id).catch(() => {});
    }
    this.accounts = this.accounts.filter((a) => !idSet.has(a.id));
    this.schedule = this.schedule.filter((s) => !idSet.has(s.accountId));
    this.saveAccounts();
    this.saveSchedule();
    return { deletedCount: before - this.accounts.length, totalAccounts: this.accounts.length };
  }

  _formatAccountPublic(a) {
    const todayYmd = formatLocalYmd(new Date());
    const accSched = this.schedule.filter((s) => s.accountId === a.id);
    const pendingCnt = accSched.filter((s) => s.status === "pending" || s.status === "running").length;
    const runningCnt = accSched.filter((s) => s.status === "running").length;
    const scheduledTikTokCnt = accSched.filter((s) => s.status === "scheduled_tiktok").length;
    const postedDoneItems = accSched.filter(
      (s) => s.status === "posted" || s.status === "scheduled_tiktok"
    );
    const postedTodayCnt = postedDoneItems.filter((s) => {
      if (s.completedAt) return formatLocalYmd(new Date(s.completedAt)) === todayYmd;
      return s.scheduledYmd === todayYmd;
    }).length;
    const failedCnt = accSched.filter((s) => s.status === "error").length;
    const latestDone = postedDoneItems
      .slice()
      .sort((x, y) => (y.completedAt || y.scheduledAtMs || 0) - (x.completedAt || x.scheduledAtMs || 0))[0];

    const cleanHandle = String(a.handle || "").replace(/^@+/, "");
    const channelUrl =
      cleanHandle &&
      !/^(?:kenh_tiktok|tiktok_channel|tiktok_token|tiktok_qr|tiktok_chrome)_\d+$/i.test(cleanHandle)
        ? `https://www.tiktok.com/@${cleanHandle}`
        : "https://www.tiktok.com/tiktokstudio/content";

    const rawAuth = a.authMethod || (hasValidTikTokAuthCookies(a.cookies) ? "token" : "chrome");
    const normAuth = rawAuth === "token" ? "token" : "chrome";
    const slotNum = Number(a.profileSlotIndex) || 1;
    const uidVal = a.lockedUidTt || extractTikTokUidFromCookies(a.cookies) || "";

    return {
      id: a.id,
      profileSlotIndex: slotNum,
      isolatedProfileTag: `🔒 Profile Riêng #${slotNum}`,
      lockedUidPreview: uidVal ? maskTokenPreview(uidVal) : "",
      isIdentityLocked: Boolean(uidVal || hasValidTikTokAuthCookies(a.cookies)),
      lastWarning: a.lastWarning || "",
      handle: a.handle,
      name: a.name,
      channelUrl,
      authMethod: normAuth,
      tokenPreview: a.tokenPreview || maskTokenPreview(extractPrimaryAuthTokenFromCookies(a.cookies)),
      avatarUrl: a.avatarUrl || "",
      profileStats: {
        followerCount: Number(a.profileStats?.followerCount || 0),
        followingCount: Number(a.profileStats?.followingCount || 0),
        heartCount: Number(a.profileStats?.heartCount || 0),
        videoCount: Number(a.profileStats?.videoCount || 0),
        totalRecentViews: Number(a.profileStats?.totalRecentViews || 0),
        verified: Boolean(a.profileStats?.verified),
      },
      recentChannelVideos: Array.isArray(a.recentChannelVideos) ? a.recentChannelVideos.slice(0, 12) : [],
      lastSyncedAt: Number(a.lastSyncedAt || 0),
      lastPostedAt: Number(a.lastPostedAt || latestDone?.completedAt || 0),
      lastPostTitle: a.lastPostTitle || latestDone?.videoTitle || "",
      lastPostUrl: a.lastPostUrl || latestDone?.postUrl || channelUrl,
      username: a.username || "",
      hasPassword: Boolean(a.password),
      proxy: a.proxy || "",
      cookieCount: Array.isArray(a.cookies) ? a.cookies.length : 0,
      hasAuthCookie: hasValidTikTokAuthCookies(a.cookies),
      videoSource: a.videoSource || "",
      hashtags: a.hashtags || "",
      status: a.status || "need_login",
      statusNote: a.statusNote || "",
      pendingScheduleCount: pendingCnt,
      runningCount: runningCnt,
      scheduledOnTikTokCount: scheduledTikTokCnt,
      postedTodayCount: postedTodayCnt,
      failedCount: failedCnt,
      completedPostCount: Math.max(Number(a.postedCount || 0), postedDoneItems.length),
      browserOpen: this._activeBrowsers.has(a.id),
    };
  }

  listAccountsPublic() {
    return this.accounts.map((a) => this._formatAccountPublic(a));
  }

  // ==================== POSTED ACCOUNT TRACKING & REAL-TIME CHANNEL METRICS SYNC ====================
  async _syncSingleAccountProfileHttp(acc, { timeoutMs = 6500, baseUrl = "" } = {}) {
    if (!acc) return { ok: false };
    const rootUrl = String(baseUrl || this.profileBaseUrl || "https://www.tiktok.com").replace(/\/+$/, "");
    const cookieHeader = Array.isArray(acc.cookies)
      ? acc.cookies.map((c) => `${c.name}=${c.value}`).join("; ")
      : "";
    const headers = {
      "User-Agent": DEFAULT_WEB_UA,
      Accept: "text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8",
      "Accept-Language": "vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7",
      ...(cookieHeader ? { Cookie: cookieHeader } : {}),
    };

    const isPlaceholderHandle =
      !acc.handle ||
      /^@(?:kenh_tiktok|tiktok_channel|tiktok_token|tiktok_qr)_\d+$/i.test(String(acc.handle).trim());

    // Step 1: If handle is still generic and we have Token/QR cookies, auto-discover @uniqueId from TikTok passport / web hydration
    if (isPlaceholderHandle && cookieHeader) {
      try {
        const passRes = await fetch(`${rootUrl}/passport/web/account/info/?aid=1459&app_language=vi-VN`, {
          headers: { ...headers, Accept: "application/json" },
          signal: AbortSignal.timeout(Math.min(4000, timeoutMs)),
        });
        if (passRes.ok) {
          const passJson = await passRes.json().catch(() => null);
          const uname = passJson?.data?.username || passJson?.data?.screen_name || "";
          if (uname) {
            acc.handle = `@${String(uname).replace(/^@+/, "")}`;
            if (/^(?:Kênh TikTok|Kênh Token) #\d+$/i.test(acc.name) || acc.name.startsWith("@")) {
              acc.name = passJson?.data?.nick_name || passJson?.data?.screen_name || acc.handle;
            }
            if (passJson?.data?.avatar_url) acc.avatarUrl = passJson.data.avatar_url;
          }
        }
      } catch (_e) {}

      if (
        /^@(?:kenh_tiktok|tiktok_channel|tiktok_token|tiktok_qr)_\d+$/i.test(String(acc.handle).trim())
      ) {
        try {
          const homeRes = await fetch(`${rootUrl}/?lang=vi-VN`, {
            headers,
            signal: AbortSignal.timeout(Math.min(4000, timeoutMs)),
          });
          if (homeRes.ok) {
            const homeHtml = await homeRes.text();
            const parsedHome = parseTikTokHydrationHtml(homeHtml);
            if (parsedHome?.uniqueId) {
              acc.handle = `@${parsedHome.uniqueId.replace(/^@+/, "")}`;
              if (parsedHome.nickname && /^(?:Kênh TikTok|Kênh Token) #\d+$/i.test(acc.name)) {
                acc.name = parsedHome.nickname;
              }
              if (parsedHome.avatarUrl) acc.avatarUrl = parsedHome.avatarUrl;
            }
          }
        } catch (_e) {}
      }
    }

    const cleanHandle = String(acc.handle || "").replace(/^@+/, "").trim();
    if (!cleanHandle || /^(?:kenh_tiktok|tiktok_channel|tiktok_token|tiktok_qr)_\d+$/i.test(cleanHandle)) {
      acc.lastSyncedAt = Date.now();
      return { ok: false, reason: "Chưa xác định được @id_kenh công khai của phiên này." };
    }

    // Step 2: Fetch channel profile page `@handle` to pull Followers, Hearts, Video Count & latest posted videos!
    const profRes = await fetch(`${rootUrl}/@${encodeURIComponent(cleanHandle)}?lang=vi-VN`, {
      headers,
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!profRes.ok) {
      return { ok: false, reason: `HTTP ${profRes.status}` };
    }
    const html = await profRes.text();
    const parsed = parseTikTokHydrationHtml(html, `@${cleanHandle}`);
    if (!parsed) {
      acc.lastSyncedAt = Date.now();
      return { ok: false, reason: "Không đọc được dữ liệu thống kê công khai từ trang kênh." };
    }

    if (parsed.uniqueId) {
      acc.handle = `@${parsed.uniqueId.replace(/^@+/, "")}`;
    }
    if (
      parsed.nickname &&
      (/^(?:Kênh TikTok|Kênh Token) #\d+$/i.test(acc.name) ||
        acc.name === acc.handle ||
        acc.name.startsWith("@tiktok_"))
    ) {
      acc.name = parsed.nickname;
    }
    if (parsed.avatarUrl) acc.avatarUrl = parsed.avatarUrl;
    acc.profileStats = {
      followerCount: parsed.stats.followerCount,
      followingCount: parsed.stats.followingCount,
      heartCount: parsed.stats.heartCount,
      videoCount: parsed.stats.videoCount,
      totalRecentViews: parsed.stats.totalRecentViews,
      verified: parsed.verified,
    };
    if (parsed.videos && parsed.videos.length > 0) {
      acc.recentChannelVideos = parsed.videos;

      // Cross-update posted schedule items for this account with live metrics & postUrl!
      const accPostedItems = this.schedule.filter(
        (s) => s.accountId === acc.id && (s.status === "posted" || s.status === "scheduled_tiktok")
      );
      for (const sItem of accPostedItems) {
        const titleNorm = String(sItem.videoTitle || "")
          .toLowerCase()
          .trim();
        const matchedVid = parsed.videos.find((v) => {
          if (sItem.tiktokVideoId && v.videoId === sItem.tiktokVideoId) return true;
          const descNorm = String(v.desc || "").toLowerCase();
          return titleNorm.length >= 4 && descNorm.includes(titleNorm.slice(0, Math.min(22, titleNorm.length)));
        });
        if (matchedVid) {
          sItem.tiktokVideoId = matchedVid.videoId;
          sItem.postUrl = matchedVid.url;
          sItem.liveMetrics = {
            playCount: matchedVid.playCount,
            diggCount: matchedVid.diggCount,
            commentCount: matchedVid.commentCount,
            shareCount: matchedVid.shareCount,
            updatedAt: Date.now(),
          };
        } else if (!sItem.postUrl) {
          sItem.postUrl = `https://www.tiktok.com/@${acc.handle.replace(/^@+/, "")}`;
        }
      }
    }

    acc.lastSyncedAt = Date.now();
    acc.updatedAt = Date.now();
    return { ok: true, parsed };
  }

  async refreshAccountsStats({ accountIds = null, timeoutMs = 6500 } = {}) {
    const targets =
      Array.isArray(accountIds) && accountIds.length
        ? this.accounts.filter((a) => accountIds.includes(a.id))
        : this.accounts;

    if (!targets.length) {
      return {
        ok: true,
        syncedCount: 0,
        totalTargets: 0,
        accounts: this.listAccountsPublic(),
        report: this.getRealtimeReport(),
      };
    }

    let cursor = 0;
    let syncedCount = 0;
    const concurrency = Math.min(3, targets.length);

    const worker = async () => {
      while (true) {
        const i = cursor;
        cursor += 1;
        if (i >= targets.length) break;
        const acc = targets[i];
        if (this._activeBrowsers.has(acc.id)) {
          await this.syncAccountCookiesFromProfileIfOpen(acc.id).catch(() => {});
        }
        const r = await this._syncSingleAccountProfileHttp(acc, { timeoutMs }).catch((err) => ({
          ok: false,
          reason: err.message,
        }));
        if (r && r.ok) syncedCount += 1;
      }
    };

    await Promise.all(Array.from({ length: concurrency }, () => worker()));
    this.saveAccounts();
    this.saveSchedule();

    this.recordActivity({
      action: "refresh_stats",
      message: `🔄 Đã cập nhật chỉ số theo dõi thời gian thực cho ${syncedCount}/${targets.length} kênh TikTok.`,
    });

    return {
      ok: true,
      syncedCount,
      totalTargets: targets.length,
      accounts: this.listAccountsPublic(),
      schedule: this.schedule.slice(0, 400),
      report: this.getRealtimeReport(),
    };
  }

  // ==================== CHROME PROFILE LAUNCHER & SESSION SYNC ====================
  async _terminateOrphanProfileChrome(profileDir) {
    if (!profileDir) return;
    const resolvedDir = path.resolve(profileDir);
    if (process.platform === "win32") {
      const escapedDir = resolvedDir.replace(/'/g, "''").replace(/\\/g, "\\\\");
      const psCmd = `
        Get-CimInstance Win32_Process -Filter "Name = 'chrome.exe'" -ErrorAction SilentlyContinue |
          Where-Object { $_.CommandLine -and ($_.CommandLine -match '${escapedDir}') } |
          ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
      `;
      await new Promise((resolve) => {
        const child = spawn(
          "powershell.exe",
          ["-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-Command", psCmd],
          { stdio: "ignore", windowsHide: true }
        );
        child.on("close", resolve);
        child.on("error", resolve);
        setTimeout(resolve, 2500);
      });
    } else {
      await new Promise((resolve) => {
        const pkillBin = fs.existsSync("/usr/bin/pkill") ? "/usr/bin/pkill" : "pkill";
        const child = spawn(pkillBin, ["-f", resolvedDir], { stdio: "ignore" });
        child.on("close", resolve);
        child.on("error", resolve);
        setTimeout(resolve, 1800);
      });
    }
    for (const lockName of ["SingletonLock", "SingletonCookie", "SingletonSocket", "lockfile", "DevToolsActivePort", ".embong_cdp_session.json"]) {
      try {
        fs.unlinkSync(path.join(resolvedDir, lockName));
      } catch (_e) {}
    }
  }

  async _discoverExistingProfileCdpPort(profileDir) {
    const candidates = [];
    try {
      const sessMetaFile = path.join(profileDir, ".embong_cdp_session.json");
      if (fs.existsSync(sessMetaFile)) {
        const meta = JSON.parse(fs.readFileSync(sessMetaFile, "utf8"));
        if (meta && Number(meta.port) > 0) {
          candidates.push({ port: Number(meta.port), visible: Boolean(meta.visible) });
        }
      }
    } catch (_e) {}
    try {
      const dtFile = path.join(profileDir, "DevToolsActivePort");
      if (fs.existsSync(dtFile)) {
        const firstLine = String(fs.readFileSync(dtFile, "utf8") || "").split(/\r?\n/)[0];
        const p = parseInt(firstLine.trim(), 10);
        if (Number.isFinite(p) && p > 0 && !candidates.some((c) => c.port === p)) {
          candidates.push({ port: p, visible: null });
        }
      }
    } catch (_e) {}

    for (const cand of candidates) {
      const targets = await getTargets("127.0.0.1", cand.port).catch(() => null);
      if (Array.isArray(targets) && targets.length > 0) {
        return { port: cand.port, visible: cand.visible, targets };
      }
    }
    return null;
  }

  async _ensureAccountBrowser(
    acc,
    { visible = true, targetUrl = "https://www.tiktok.com/tiktokstudio/upload?lang=vi-VN" } = {}
  ) {
    const wantVisible = Boolean(visible);
    const existing = this._activeBrowsers.get(acc.id);
    if (existing && existing.port) {
      const targets = await getTargets("127.0.0.1", existing.port).catch(() => null);
      if (Array.isArray(targets)) {
        // If user explicitly asked for a visible window while headless was running, close headless first
        if (wantVisible && existing.visible === false) {
          await this._closeAccountBrowser(acc.id).catch(() => {});
        } else {
          return existing;
        }
      } else {
        this._activeBrowsers.delete(acc.id);
      }
    }

    const chromeBin =
      (typeof this.findChromeBinary === "function" && this.findChromeBinary()) ||
      this.engine?.chromePath ||
      "";
    if (!chromeBin || !fs.existsSync(chromeBin)) {
      throw new Error("Không tìm thấy trình duyệt Google Chrome trên máy tính.");
    }

    const primaryProfileDir = path.join(this.profilesDir, acc.id);
    fs.mkdirSync(primaryProfileDir, { recursive: true });

    // Check if an existing Chrome instance is ALREADY open on primaryProfileDir
    const discovered = await this._discoverExistingProfileCdpPort(primaryProfileDir);
    if (discovered) {
      await this.syncAccountCookiesFromPort(acc.id, discovered.port).catch(() => {});
      if (!wantVisible || discovered.visible === true) {
        const reusedSession = {
          port: discovered.port,
          proc: null,
          profileDir: primaryProfileDir,
          visible: discovered.visible ?? wantVisible,
        };
        this._activeBrowsers.set(acc.id, reusedSession);
        return reusedSession;
      }
      // Close the old headless port cleanly so visible window can open primaryProfileDir
      const pageT = discovered.targets.find((t) => t.type === "page" && t.webSocketDebuggerUrl);
      if (pageT) {
        const tmpCdp = new CDPClient(pageT.webSocketDebuggerUrl);
        await tmpCdp
          .connect(2000)
          .then(() => tmpCdp.send("Browser.close"))
          .catch(() => {});
        await tmpCdp.close().catch(() => {});
      }
      await new Promise((r) => setTimeout(r, 850));
    }

    const tryLaunchWithDir = async (useProfileDir, isEphemeralFallback = false) => {
      const port = await allocateFreeTcpPort();
      fs.mkdirSync(useProfileDir, { recursive: true });
      const args = [
        `--remote-debugging-port=${port}`,
        "--remote-debugging-address=127.0.0.1",
        "--remote-allow-origins=*",
        `--user-data-dir=${useProfileDir}`,
        "--no-first-run",
        "--no-default-browser-check",
        "--disable-blink-features=AutomationControlled",
        "--disable-background-timer-throttling",
        "--disable-renderer-backgrounding",
        "--disable-backgrounding-occluded-windows",
        "--lang=vi-VN",
        wantVisible ? "--window-size=1360,920" : "--window-size=1440,1050",
      ];
      if (!wantVisible) {
        args.push("--headless=new");
      }

      if (acc.proxy && parseProxyInput(acc.proxy)) {
        const bridgeUrl = await this.proxyManager.ensureBridgeForPort(port, acc.proxy).catch(() => "");
        if (bridgeUrl) {
          args.push(`--proxy-server=${bridgeUrl}`);
        }
      }

      args.push("about:blank");
      const proc = spawn(chromeBin, args, {
        stdio: "ignore",
        windowsHide: !wantVisible,
        detached: false,
      });

      let ready = false;
      for (let i = 0; i < 32; i += 1) {
        await new Promise((r) => setTimeout(r, 220));
        const t = await getTargets("127.0.0.1", port).catch(() => null);
        if (Array.isArray(t) && t.length > 0) {
          ready = true;
          break;
        }
      }
      if (!ready) {
        try {
          proc.kill();
        } catch (_e) {}
        return null;
      }

      try {
        fs.writeFileSync(
          path.join(useProfileDir, ".embong_cdp_session.json"),
          JSON.stringify({ port, visible: wantVisible, pid: proc.pid, ts: Date.now() }),
          "utf8"
        );
      } catch (_e) {}

      return {
        port,
        proc,
        profileDir: useProfileDir,
        visible: wantVisible,
        ephemeralProfileDir: isEphemeralFallback ? useProfileDir : "",
      };
    };

    // Attempt 1: Launch on primary profile directory
    let session = await tryLaunchWithDir(primaryProfileDir, false);

    // Attempt 2: Self-heal orphan Chrome holding primaryProfileDir lockfile & retry
    if (!session) {
      await this._terminateOrphanProfileChrome(primaryProfileDir).catch(() => {});
      await new Promise((r) => setTimeout(r, 750));
      session = await tryLaunchWithDir(primaryProfileDir, false);
    }

    // Attempt 3: Ultimate never-fail fallback — isolated ephemeral upload profile seeded with acc.cookies!
    if (!session) {
      const ephemDir = path.join(
        os.tmpdir(),
        `embong_tt_ephem_${String(acc.id).replace(/[^a-zA-Z0-9_-]/g, "")}_${Date.now()}`
      );
      session = await tryLaunchWithDir(ephemDir, true);
    }

    if (!session) {
      throw new Error("Không khởi động được trình duyệt Chrome riêng cho kênh TikTok này.");
    }

    const { port, proc } = session;
    this._activeBrowsers.set(acc.id, session);
    if (proc) {
      proc.on("exit", () => {
        if (this._activeBrowsers.get(acc.id) === session) {
          this._activeBrowsers.delete(acc.id);
        }
        try {
          fs.unlinkSync(path.join(session.profileDir, ".embong_cdp_session.json"));
        } catch (_e) {}
        if (session.ephemeralProfileDir) {
          setTimeout(() => {
            try {
              fs.rmSync(session.ephemeralProfileDir, { recursive: true, force: true });
            } catch (_e) {}
          }, 800);
        }
      });
    }

    const targets = await getTargets("127.0.0.1", port).catch(() => []);
    const pageTarget = targets.find((t) => t.type === "page" && t.webSocketDebuggerUrl);
    if (pageTarget) {
      const cdp = new CDPClient(pageTarget.webSocketDebuggerUrl);
      try {
        await cdp.connect(5000);
        await cdp.send("Network.enable").catch(() => {});
        await cdp.send("Page.enable").catch(() => {});
        await this._verifyAndEnforceIsolatedAccountCookies(cdp, acc, targetUrl);
        if (targetUrl) {
          await cdp.send("Page.navigate", { url: targetUrl }).catch(() => {});
        }
      } finally {
        await cdp.close().catch(() => {});
      }
    }

    return session;
  }

  /**
   * Ironclad 1-Profile = 1-Ních Cookie Guard (`v2.4.8`):
   * Verifies that the isolated Chrome profile ONLY holds `acc`'s TikTok identity (`uid_tt` / `sessionid`).
   * If any foreign TikTok cookie is detected in the profile, wipes browser cookies on this isolated profile
   * and re-injects ONLY `acc.cookies` before opening `/tiktokstudio/upload`!
   */
  async _verifyAndEnforceIsolatedAccountCookies(cdp, acc, targetUrl = "") {
    if (!cdp || !acc) return { purgedForeign: false };
    const expectedUid = acc.lockedUidTt || extractTikTokUidFromCookies(acc.cookies) || "";
    const expectedSess = extractSessionIdFromCookies(acc.cookies) || acc.lockedSessionId || "";
    const hasSeedCookies = Array.isArray(acc.cookies) && acc.cookies.length > 0;

    let purgedForeign = false;
    try {
      const allRes = await cdp.send("Network.getAllCookies").catch(() => ({ cookies: [] }));
      const relevant = (allRes.cookies || []).filter((c) => {
        const d = String(c?.domain || "").replace(/^\./, "").toLowerCase();
        return /tiktok\.com$/i.test(d) || d === "127.0.0.1" || d === "localhost";
      });
      const browserUid = extractTikTokUidFromCookies(relevant);
      const browserSess = extractSessionIdFromCookies(relevant);

      const uidMismatch = Boolean(expectedUid && browserUid && browserUid !== expectedUid);
      const sessMismatch = Boolean(!expectedUid && expectedSess && browserSess && browserSess !== expectedSess && hasSeedCookies);

      if (uidMismatch || sessMismatch) {
        await cdp.send("Network.clearBrowserCookies").catch(() => {});
        purgedForeign = true;
      }
    } catch (_e) {}

    if (hasSeedCookies) {
      const effUrl = String(targetUrl || this.uploadPageUrl || "");
      const mirrorLocalhost = /^http:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?\b/i.test(effUrl);
      for (const ck of acc.cookies) {
        const dom = ck.domain || ".tiktok.com";
        const isLocalDom = /^(?:127\.0\.0\.1|localhost)$/i.test(String(dom).replace(/^\./, ""));
        await cdp
          .send("Network.setCookie", {
            name: ck.name,
            value: ck.value,
            domain: dom,
            path: ck.path || "/",
            secure: isLocalDom ? false : ck.secure !== false,
            httpOnly: Boolean(ck.httpOnly),
          })
          .catch(() => {});
        if (mirrorLocalhost && !isLocalDom) {
          await cdp
            .send("Network.setCookie", {
              name: ck.name,
              value: ck.value,
              domain: "127.0.0.1",
              path: ck.path || "/",
              secure: false,
              httpOnly: Boolean(ck.httpOnly),
            })
            .catch(() => {});
        }
      }
    }
    return { purgedForeign };
  }

  async _closeAccountBrowser(accountId) {
    const sess = this._activeBrowsers.get(accountId);
    if (!sess) return;
    this._activeBrowsers.delete(accountId);
    try {
      const targets = await getTargets("127.0.0.1", sess.port).catch(() => null);
      const pageT = Array.isArray(targets)
        ? targets.find((t) => t.type === "page" && t.webSocketDebuggerUrl)
        : null;
      if (pageT) {
        const cdp = new CDPClient(pageT.webSocketDebuggerUrl);
        await cdp
          .connect(1500)
          .then(() => cdp.send("Browser.close"))
          .catch(() => {});
        await cdp.close().catch(() => {});
        await new Promise((r) => setTimeout(r, 350));
      }
    } catch (_e) {}
    try {
      if (sess.proc && !sess.proc.killed) sess.proc.kill();
    } catch (_e) {}
    try {
      if (sess.profileDir) {
        fs.unlinkSync(path.join(sess.profileDir, ".embong_cdp_session.json"));
      }
    } catch (_e) {}
    if (sess.ephemeralProfileDir) {
      setTimeout(() => {
        try {
          fs.rmSync(sess.ephemeralProfileDir, { recursive: true, force: true });
        } catch (_e) {}
      }, 900);
    }
  }

  async openAccountLoginBrowser(
    accountId = "",
    { name = "", proxy = "", videoSource = "", count = 1 } = {}
  ) {
    const cleanName = String(name || "").trim();
    const cleanProxy = String(proxy || "").trim();
    const cleanSource = String(videoSource || "").trim();

    if (accountId) {
      const acc = this.accounts.find((a) => a.id === accountId);
      if (!acc) {
        throw new Error("Không tìm thấy kênh TikTok này trong danh sách.");
      }
      if (cleanName) acc.name = cleanName;
      if (cleanProxy) acc.proxy = cleanProxy;
      if (cleanSource) acc.videoSource = cleanSource;
      if (!acc.authMethod || acc.authMethod === "qr") acc.authMethod = "chrome";
      acc.updatedAt = Date.now();
      this.saveAccounts();

      const cur = this._activeBrowsers.get(acc.id);
      if (cur && !cur.visible) {
        await this._closeAccountBrowser(acc.id);
      }

      const profileCookiesPath = path.join(this.profilesDir, acc.id, "Default", "Network", "Cookies");
      const alreadyAuthed =
        hasValidTikTokAuthCookies(acc.cookies) ||
        (fs.existsSync(profileCookiesPath) && acc.status === "live");
      const targetUrl = alreadyAuthed
        ? "https://www.tiktok.com/tiktokstudio/upload?lang=vi-VN"
        : "https://www.tiktok.com/login?lang=vi-VN";

      const sess = await this._ensureAccountBrowser(acc, {
        visible: true,
        targetUrl,
      });

      this._watchLoginCompletion(acc.id, sess.port);
      this.recordActivity({
        action: "chrome_login_open",
        accountId: acc.id,
        handle: acc.handle,
        message: `🌐 Đã mở Chrome riêng (🔒 Profile #${acc.profileSlotIndex || 1}) cho kênh ${acc.name} (${acc.handle}).`,
      });
      return {
        ok: true,
        openedCount: 1,
        accountId: acc.id,
        port: sess.port,
        accounts: this.listAccountsPublic(),
        report: this.getRealtimeReport(),
      };
    }

    const openCount = Math.max(1, Math.min(5, Number(count) || 1));
    const openedAccounts = [];

    for (let i = 0; i < openCount; i += 1) {
      const maxSlot = this.accounts.reduce((mx, x) => Math.max(mx, Number(x?.profileSlotIndex) || 0), 0);
      const slotNum = maxSlot + 1;
      const id = `tt_${Date.now()}_${i}_${crypto.randomBytes(3).toString("hex")}`;
      const profileDir = path.join(this.profilesDir, id);
      fs.mkdirSync(profileDir, { recursive: true });
      const labelName = cleanName
        ? openCount > 1
          ? `${cleanName} #${i + 1}`
          : cleanName
        : `Kênh TikTok #${slotNum}`;
      const acc = {
        id,
        profileSlotIndex: slotNum,
        lockedUidTt: "",
        lockedSessionId: "",
        lastWarning: "",
        handle: `@tiktok_chrome_${slotNum}`,
        name: labelName,
        username: "",
        password: "",
        twoFa: "",
        proxy: cleanProxy,
        cookies: [],
        authMethod: "chrome",
        tokenPreview: "",
        avatarUrl: "",
        profileStats: {
          followerCount: 0,
          followingCount: 0,
          heartCount: 0,
          videoCount: 0,
          totalRecentViews: 0,
        },
        recentChannelVideos: [],
        lastSyncedAt: 0,
        lastPostedAt: 0,
        lastPostTitle: "",
        lastPostUrl: "",
        videoSource: cleanSource,
        hashtags: "",
        status: "need_login",
        statusNote: `🌐 Profile Riêng #${slotNum} — Đăng nhập xong tự khóa cứng 1 ních...`,
        postedCount: 0,
        scheduledCount: 0,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      this.accounts.push(acc);
      this.saveAccounts();

      const sess = await this._ensureAccountBrowser(acc, {
        visible: true,
        targetUrl: "https://www.tiktok.com/login?lang=vi-VN",
      });
      this._watchLoginCompletion(acc.id, sess.port);
      openedAccounts.push({ accountId: acc.id, port: sess.port, handle: acc.handle, name: acc.name });
    }

    this.recordActivity({
      action: "chrome_login_open",
      handle: openedAccounts.map((x) => x.name).join(", "),
      message: `🌐 Đã mở ${openedAccounts.length} Profile Chrome độc lập (mỗi Profile khóa cứng 1 ních TikTok riêng) để đăng nhập.`,
    });

    return {
      ok: true,
      openedCount: openedAccounts.length,
      accountId: openedAccounts[0]?.accountId || "",
      port: openedAccounts[0]?.port || 0,
      openedAccounts,
      accounts: this.listAccountsPublic(),
      report: this.getRealtimeReport(),
    };
  }

  _watchLoginCompletion(accountId, port) {
    let ticks = 0;
    const timer = setInterval(async () => {
      ticks += 1;
      if (ticks > 200 || !this._activeBrowsers.has(accountId)) {
        clearInterval(timer);
        return;
      }
      const synced = await this.syncAccountCookiesFromPort(accountId, port).catch(() => false);
      if (synced) {
        clearInterval(timer);
      }
    }, 3000);
    if (typeof timer.unref === "function") timer.unref();
  }

  async syncAccountCookiesFromPort(accountId, port) {
    const acc = this.accounts.find((a) => a.id === accountId);
    if (!acc || !port) return false;
    const targets = await getTargets("127.0.0.1", port).catch(() => []);
    const pageTarget = targets.find((t) => t.type === "page" && t.webSocketDebuggerUrl);
    if (!pageTarget) return false;

    const cdp = new CDPClient(pageTarget.webSocketDebuggerUrl);
    try {
      await cdp.connect(4000);
      const res = await cdp.send("Network.getAllCookies").catch(() => ({ cookies: [] }));
      const ttCookies = (res.cookies || []).filter((c) =>
        /tiktok\.com$/i.test(String(c.domain || "").replace(/^\./, ""))
      );
      if (hasValidTikTokAuthCookies(ttCookies)) {
        const incomingUid = extractTikTokUidFromCookies(ttCookies);
        const incomingSess = extractSessionIdFromCookies(ttCookies);
        const detectedHandle = await cdp
          .evaluate(
            `(() => {
              const m = document.body ? document.body.innerHTML.match(/"uniqueId"\\s*:\\s*"([a-zA-Z0-9._]{2,32})"/) : null;
              return m ? '@' + m[1] : '';
            })()`
          )
          .catch(() => "");

        // GUARD 1: Block overwriting a locked Profile slot if someone logs into a DIFFERENT TikTok account on it!
        const uidConflict = Boolean(acc.lockedUidTt && incomingUid && acc.lockedUidTt !== incomingUid);
        const handleConflict = Boolean(
          !acc.lockedUidTt &&
            !incomingUid &&
            !isPlaceholderTikTokHandle(acc.handle) &&
            detectedHandle &&
            detectedHandle.toLowerCase() !== acc.handle.toLowerCase()
        );
        if (uidConflict || handleConflict) {
          const warnMsg = `🛡️ Đã chặn lẫn ních: Profile Riêng #${acc.profileSlotIndex || 1} đang khóa cho kênh ${
            acc.handle
          }, không cho phép ghi đè bằng ních ${detectedHandle || incomingUid.slice(0, 8)}!`;
          acc.lastWarning = warnMsg;
          acc.statusNote = warnMsg;
          acc.updatedAt = Date.now();
          this.saveAccounts();
          this.log(warnMsg, "warn", {
            action: "identity_mix_blocked",
            accountId: acc.id,
            handle: acc.handle,
          });
          return false;
        }

        // GUARD 2: If this was a brand-new empty placeholder slot and the user logged into a TikTok account
        // that ALREADY exists in another locked Profile slot, merge cleanly into the existing slot so 1 ních = 1 Profile!
        const duplicateOwner = this.accounts.find((other) => {
          if (!other || other.id === acc.id) return false;
          if (incomingUid && other.lockedUidTt && other.lockedUidTt === incomingUid) return true;
          if (
            detectedHandle &&
            !isPlaceholderTikTokHandle(other.handle) &&
            other.handle.toLowerCase() === detectedHandle.toLowerCase()
          ) {
            return true;
          }
          return false;
        });

        if (duplicateOwner && !acc.lockedUidTt && isPlaceholderTikTokHandle(acc.handle)) {
          duplicateOwner.cookies = ttCookies.map((c) => ({
            name: c.name,
            value: c.value,
            domain: c.domain,
            path: c.path || "/",
            secure: c.secure !== false,
            httpOnly: Boolean(c.httpOnly),
          }));
          if (incomingUid && !duplicateOwner.lockedUidTt) duplicateOwner.lockedUidTt = incomingUid;
          if (incomingSess) duplicateOwner.lockedSessionId = incomingSess;
          duplicateOwner.tokenPreview = maskTokenPreview(extractPrimaryAuthTokenFromCookies(duplicateOwner.cookies));
          duplicateOwner.status = "live";
          duplicateOwner.statusNote = `🔒 Khóa Profile Riêng #${duplicateOwner.profileSlotIndex || 1} · Chrome LIVE`;
          duplicateOwner.lastWarning = "";
          duplicateOwner.updatedAt = Date.now();

          // Remove duplicate placeholder slot & close its temporary window
          this.accounts = this.accounts.filter((a) => a.id !== acc.id);
          this.saveAccounts();
          setTimeout(() => this._closeAccountBrowser(acc.id).catch(() => {}), 350);
          this.log(
            `🛡️ Ních [${duplicateOwner.handle}] đã có sẵn ở Profile Riêng #${
              duplicateOwner.profileSlotIndex || 1
            } — Đã tự gộp phiên về đúng Profile gốc để không bị trùng ních!`,
            "info",
            {
              action: "duplicate_login_merged",
              accountId: duplicateOwner.id,
              handle: duplicateOwner.handle,
            }
          );
          return true;
        }

        acc.cookies = ttCookies.map((c) => ({
          name: c.name,
          value: c.value,
          domain: c.domain,
          path: c.path || "/",
          secure: c.secure !== false,
          httpOnly: Boolean(c.httpOnly),
        }));
        if (incomingUid && !acc.lockedUidTt) {
          acc.lockedUidTt = incomingUid;
        }
        if (incomingSess) {
          acc.lockedSessionId = incomingSess;
        }
        acc.tokenPreview = maskTokenPreview(extractPrimaryAuthTokenFromCookies(acc.cookies));
        if (!acc.authMethod || acc.authMethod === "qr") acc.authMethod = "chrome";
        if (detectedHandle && isPlaceholderTikTokHandle(acc.handle)) {
          acc.handle = detectedHandle;
          if (/^Kênh (?:TikTok|Token) #\d+$/i.test(acc.name)) acc.name = detectedHandle;
        }
        acc.lastWarning = "";
        acc.status = "live";
        acc.statusNote = `🔒 Khóa Profile Riêng #${acc.profileSlotIndex || 1} · Chrome LIVE (${acc.cookies.length} ck)`;
        acc.updatedAt = Date.now();
        this.saveAccounts();
        this._syncSingleAccountProfileHttp(acc, { timeoutMs: 4500 })
          .then(() => this.saveAccounts())
          .catch(() => {});
        if (this.config.autoScheduleOnSelect !== false) {
          try {
            this.applySourceSelectionAndAutoDaily({
              accountId: acc.id,
              startDaemonIfAccounts: false,
            });
          } catch (_e) {}
        }
        this.log(
          `✅ Kênh [${acc.name} (${acc.handle})] đã đăng nhập & khóa cứng vào Profile Riêng #${
            acc.profileSlotIndex || 1
          }!`,
          "info",
          {
            action: "browser_login_success",
            accountId: acc.id,
            handle: acc.handle,
          }
        );
        return true;
      }
    } finally {
      await cdp.close().catch(() => {});
    }
    return false;
  }

  async syncAccountCookiesFromProfileIfOpen(accountId) {
    const sess = this._activeBrowsers.get(accountId);
    if (!sess) return false;
    return this.syncAccountCookiesFromPort(accountId, sess.port);
  }

  async checkAccountsStatus(accountIds = null) {
    const targets =
      Array.isArray(accountIds) && accountIds.length
        ? this.accounts.filter((a) => accountIds.includes(a.id))
        : this.accounts;

    let liveCount = 0;
    for (const acc of targets) {
      if (this._activeBrowsers.has(acc.id)) {
        await this.syncAccountCookiesFromProfileIfOpen(acc.id).catch(() => {});
      }
      const profileCookiesPath = path.join(this.profilesDir, acc.id, "Default", "Network", "Cookies");
      const hasProfileDb = fs.existsSync(profileCookiesPath);
      if (hasValidTikTokAuthCookies(acc.cookies)) {
        acc.status = "live";
        acc.statusNote =
          acc.authMethod === "token"
            ? `🔑 Token LIVE (${acc.tokenPreview || `${acc.cookies.length} ck`})`
            : `🌐 Chrome LIVE (${acc.cookies.length} cookies)`;
        liveCount += 1;
      } else if (hasProfileDb && acc.status === "live") {
        liveCount += 1;
      } else {
        acc.status = "need_login";
        acc.statusNote = "⚠ Hết phiên / Chưa đăng nhập — Bấm [🌐 Mở Chrome] hoặc [🔑 Nhập Token]";
      }
    }
    this.saveAccounts();
    return {
      ok: true,
      checkedCount: targets.length,
      liveCount,
      accounts: this.listAccountsPublic(),
      report: this.getRealtimeReport(),
    };
  }

  // ==================== CUSTOM POST SCHEDULING & 4x/DAY GOLDEN-HOUR GENERATOR ====================
  buildCaptionForVideo(videoObj, acc, { captionOverride = "", hashtagsOverride = "", index = 1 } = {}) {
    const cleanTitle = String(videoObj.title || path.parse(videoObj.filename || "Video").name)
      .replace(/[_]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    const rawTpl =
      String(captionOverride || "").trim() ||
      String(this.config.captionTemplate || "{title}").trim() ||
      "{title}";
    let captionBody = rawTpl
      .replace(/\{title\}/gi, cleanTitle)
      .replace(/\{index\}/gi, String(index));
    if (
      !captionOverride &&
      !rawTpl.toLowerCase().includes("{title}") &&
      cleanTitle &&
      !captionBody.includes(cleanTitle)
    ) {
      captionBody = `${captionBody} ${cleanTitle}`.trim();
    }
    const tags =
      hashtagsOverride !== undefined && String(hashtagsOverride).trim() !== ""
        ? String(hashtagsOverride).trim()
        : String(acc?.hashtags || this.config.defaultHashtags || "").trim();
    if (!tags) return captionBody;
    // Avoid duplicating hashtags if captionOverride already includes them
    if (captionOverride && /#[a-zA-Z0-9_]{2,}/.test(captionOverride) && hashtagsOverride === undefined) {
      return captionBody;
    }
    return `${captionBody}\n${tags}`.trim();
  }

  /**
   * Custom Video Selection & Custom Post Scheduling ("có phần chọn và lên lịch bài đăng tuỳ chỉnh theo ý muốn"):
   * Supports:
   * - `exact_datetime`: User picks exact Date (`YYYY-MM-DD`) and Time (`HH:MM`) (or per-video date/time!)
   * - `interval_sequence`: Spaces multiple selected videos every `intervalMinutes` starting from `startYmd` + `startHm`
   * - `custom_daily_slots`: Distributes selected videos across any custom daily hours `customSlots` (e.g. `["09:00", "14:30", "21:00"]`)
   * - `post_now`: Schedules for immediate posting right away
   */
  createCustomSchedule(options = {}) {
    const reqAccIds = Array.isArray(options.accountIds) ? options.accountIds.filter(Boolean) : [];
    const targetAccounts = reqAccIds.length
      ? this.accounts.filter((a) => reqAccIds.includes(a.id))
      : this.accounts.filter((a) => a.status === "live");

    if (!targetAccounts.length) {
      throw new Error(
        "Vui lòng chọn ít nhất 1 kênh TikTok (hoặc đăng nhập ních bằng Quét QR / Token trước)!"
      );
    }

    const rawVideos = Array.isArray(options.videos) ? options.videos : [];
    if (!rawVideos.length) {
      throw new Error("Vui lòng tích chọn ít nhất 1 Video để lên lịch đăng tùy chỉnh!");
    }

    // Resolve video paths safely (supports media relPath, fullPath inside mediaDir, or external file picked from PC)
    const mediaDir = this.store?.mediaDir || "";
    const resolvedVideos = [];
    for (const v of rawVideos) {
      let fullPath = String(v.fullPath || "").trim();
      let relPath = String(v.relPath || "").trim();
      if (!fullPath && relPath && mediaDir) {
        const safe = resolveSafeMediaPath(mediaDir, relPath);
        if (safe) {
          fullPath = safe.fullPath;
          relPath = safe.relPath;
        }
      }
      if (!fullPath && v.filename && mediaDir) {
        const safe = resolveSafeMediaPath(mediaDir, v.filename);
        if (safe) {
          fullPath = safe.fullPath;
          relPath = safe.relPath;
        }
      }
      if (!fullPath || !fs.existsSync(fullPath)) {
        throw new Error(`Không tìm thấy file Video đã chọn: ${v.filename || v.title || fullPath}`);
      }
      const filename = path.basename(fullPath);
      const title =
        String(v.title || "").trim() ||
        (relPath ? describeMediaFileInVietnamese(relPath).displayTitle : "") ||
        path.parse(filename).name;
      const previewUrl =
        v.previewUrl ||
        (relPath
          ? buildMediaUrlFromRelPath(relPath)
          : `/admin/tiktok-channel/preview-file?path=${encodeURIComponent(fullPath)}`);

      resolvedVideos.push({
        fullPath,
        relPath,
        filename,
        title,
        previewUrl,
        customCaption: String(v.customCaption || "").trim(),
        customYmd: String(v.customYmd || "").trim(),
        customHm: String(v.customHm || "").trim(),
      });
    }

    const scheduleMode = String(options.scheduleMode || "exact_datetime").trim(); // "exact_datetime" | "interval_sequence" | "custom_daily_slots" | "post_now"
    const rawPubMode = String(options.publishMode || this.config.publishMode || "rolling_auto_daemon").trim();
    const publishMode =
      scheduleMode === "post_now" || rawPubMode === "immediate_post"
        ? "immediate_post"
        : "rolling_auto_daemon";
    const skipAlreadyUsed = Boolean(options.skipAlreadyUsed);

    const nowObj = new Date();
    const defaultStartDate = new Date(nowObj.getTime() + 35 * 60 * 1000);
    const baseYmd = /^\d{4}-\d{2}-\d{2}$/.test(String(options.scheduledYmd || options.startYmd || "").trim())
      ? String(options.scheduledYmd || options.startYmd).trim()
      : formatLocalYmd(defaultStartDate);
    const baseHm = normalizeHmString(
      options.scheduledHm || options.startHm || formatLocalHm(defaultStartDate),
      formatLocalHm(defaultStartDate)
    );
    const baseStartMs = buildLocalTimestampMs(baseYmd, baseHm);

    const intervalMinutes = Math.max(
      0,
      Math.min(7 * 1440, Number(options.intervalMinutes ?? (scheduleMode === "exact_datetime" ? 60 : 120)))
    );

    const customSlotsRaw = Array.isArray(options.customSlots)
      ? options.customSlots
      : String(options.customSlots || "")
          .split(/[,;\n]+/)
          .map((s) => s.trim())
          .filter(Boolean);
    const customSlots =
      customSlotsRaw.length > 0
        ? customSlotsRaw.map((s) => normalizeHmString(s, "12:00")).slice(0, 16)
        : ["08:00", "12:00", "18:30", "21:00"];

    const staggerMinPerAcc = Math.max(0, Math.min(30, Number(options.staggerMinutesPerAccount ?? 3)));
    const createdItems = [];

    for (let accIdx = 0; accIdx < targetAccounts.length; accIdx += 1) {
      const acc = targetAccounts[accIdx];
      const accOffsetMs = accIdx * staggerMinPerAcc * 60 * 1000;

      for (let vIdx = 0; vIdx < resolvedVideos.length; vIdx += 1) {
        const vid = resolvedVideos[vIdx];
        if (skipAlreadyUsed && this.isVideoUsedOnAccount(acc.id, vid.fullPath)) {
          continue;
        }

        let targetTs = Date.now();
        let slotLabel = "🎯 Lịch tùy chỉnh";

        if (scheduleMode === "post_now") {
          targetTs = Date.now() + vIdx * 1000;
          slotLabel = "⚡ Đăng ngay tùy chỉnh";
        } else if (vid.customYmd && /^\d{4}-\d{2}-\d{2}$/.test(vid.customYmd) && vid.customHm) {
          const hm = normalizeHmString(vid.customHm, baseHm);
          targetTs = buildLocalTimestampMs(vid.customYmd, hm) + accOffsetMs;
          slotLabel = "🎯 Giờ riêng từng bài";
        } else if (scheduleMode === "custom_daily_slots") {
          const dayAdd = Math.floor(vIdx / customSlots.length);
          const sIdx = vIdx % customSlots.length;
          const slotDayObj = new Date(buildLocalTimestampMs(baseYmd, "00:00") + dayAdd * 86400 * 1000);
          const slotYmd = formatLocalYmd(slotDayObj);
          const slotHm = customSlots[sIdx];
          targetTs = buildLocalTimestampMs(slotYmd, slotHm) + accOffsetMs;
          slotLabel = `🕒 Khung tùy chỉnh #${sIdx + 1}/ngày (${slotHm})`;
        } else {
          // "exact_datetime" or "interval_sequence"
          const stepMin = vIdx === 0 ? 0 : intervalMinutes;
          targetTs = baseStartMs + vIdx * stepMin * 60 * 1000 + accOffsetMs;
          slotLabel =
            scheduleMode === "interval_sequence"
              ? `⏱️ Cách mỗi ${intervalMinutes} phút (#${vIdx + 1})`
              : resolvedVideos.length > 1
              ? `🎯 Lịch tùy chỉnh (#${vIdx + 1})`
              : "🎯 Ngày & Giờ tùy chỉnh";
        }

        const dtObj = new Date(targetTs);
        const finalYmd = formatLocalYmd(dtObj);
        const finalHm = formatLocalHm(dtObj);
        const finalAtMs =
          scheduleMode === "post_now" ? targetTs : buildLocalTimestampMs(finalYmd, finalHm);

        const caption = this.buildCaptionForVideo(vid, acc, {
          captionOverride: vid.customCaption || options.captionTemplate || "",
          hashtagsOverride: options.hashtags,
          index: vIdx + 1,
        });

        const newItem = {
          id: `ttcustom_${Date.now()}_${accIdx}_${vIdx}_${crypto.randomBytes(2).toString("hex")}`,
          accountId: acc.id,
          accountName: acc.name,
          handle: acc.handle,
          sourceId: String(options.sourceId || "custom_pick"),
          isCustomSchedule: true,
          scheduleMode,
          videoPath: vid.fullPath,
          videoFilename: vid.filename,
          videoTitle: vid.title,
          previewUrl: vid.previewUrl || "",
          caption,
          scheduledYmd: finalYmd,
          scheduledHm: finalHm,
          scheduledAtMs: finalAtMs,
          slotIndex: vIdx,
          slotLabel,
          publishMode,
          status: "pending",
          liveProgressPct: 0,
          liveStep: "",
          postUrl: "",
          liveMetrics: null,
          error: "",
          resultNote:
            scheduleMode === "post_now"
              ? "⚡ Sẵn sàng đăng ngay"
              : `🎯 Đã lên lịch tùy chỉnh (${finalYmd} · ${finalHm})`,
          createdAt: Date.now(),
        };

        this.schedule.push(newItem);
        createdItems.push(newItem);
      }
    }

    this.schedule.sort((a, b) => a.scheduledAtMs - b.scheduledAtMs);
    this.saveSchedule();

    this.log(
      `🎯 Đã tạo ${createdItems.length} lịch bài đăng tùy chỉnh cho ${targetAccounts.length} kênh TikTok!`,
      "info",
      {
        action: "custom_schedule_created",
        handle: targetAccounts.map((a) => a.handle).slice(0, 3).join(", "),
      }
    );

    return {
      ok: true,
      addedCount: createdItems.length,
      createdIds: createdItems.map((x) => x.id),
      createdItems,
      totalScheduleCount: this.schedule.length,
      schedule: this.schedule,
      accounts: this.listAccountsPublic(),
      report: this.getRealtimeReport(),
    };
  }

  updateScheduleItem(itemId, patch = {}) {
    const item = this.schedule.find((s) => s.id === itemId);
    if (!item) throw new Error("Không tìm thấy bài đăng này trong danh sách lịch.");
    if (item.status === "running") {
      throw new Error("Bài đăng này đang trong tiến trình tải lên TikTok, không thể chỉnh sửa lúc này.");
    }

    if (patch.accountId && patch.accountId !== item.accountId) {
      const nextAcc = this.accounts.find((a) => a.id === patch.accountId);
      if (nextAcc) {
        item.accountId = nextAcc.id;
        item.accountName = nextAcc.name;
        item.handle = nextAcc.handle;
      }
    }
    if (patch.caption !== undefined) {
      item.caption = String(patch.caption || "").trim();
    }
    if (patch.publishMode !== undefined) {
      const pm = String(patch.publishMode || item.publishMode);
      item.publishMode = pm === "immediate_post" ? "immediate_post" : "rolling_auto_daemon";
    }
    if (patch.scheduledYmd !== undefined || patch.scheduledHm !== undefined) {
      const nextYmd = /^\d{4}-\d{2}-\d{2}$/.test(String(patch.scheduledYmd || "").trim())
        ? String(patch.scheduledYmd).trim()
        : item.scheduledYmd;
      const nextHm = normalizeHmString(patch.scheduledHm ?? item.scheduledHm, item.scheduledHm);
      item.scheduledYmd = nextYmd;
      item.scheduledHm = nextHm;
      item.scheduledAtMs = buildLocalTimestampMs(nextYmd, nextHm);
      item.isCustomSchedule = true;
      item.slotLabel = `🎯 Đã chỉnh giờ (${nextHm})`;
      if (item.status === "error") {
        item.status = "pending";
        item.error = "";
      }
      item.resultNote = `🎯 Chờ đăng (${nextYmd} · ${nextHm})`;
    }

    item.updatedAt = Date.now();
    this.schedule.sort((a, b) => a.scheduledAtMs - b.scheduledAtMs);
    this.saveSchedule();

    this.recordActivity({
      action: "schedule_updated",
      accountId: item.accountId,
      handle: item.handle,
      videoTitle: item.videoTitle,
      message: `✏️ Đã cập nhật lịch đăng bài "${item.videoTitle}" sang ${item.scheduledYmd} · ${item.scheduledHm} (${item.handle}).`,
    });

    return {
      ok: true,
      item,
      schedule: this.schedule,
      accounts: this.listAccountsPublic(),
      report: this.getRealtimeReport(),
    };
  }

  /**
   * Automatically pulls unposted videos from each account's selected video folder/source and distributes them
   * across daily setup slots (`07:30`, `11:45`, `18:15`, `20:45`).
   * When `autoDeletePostedVideo` is enabled (default), distributes files exclusively (`1 file = 1 post`, round-robin
   * day-by-day across channels) so deleting a posted file never removes a file needed by another channel.
   */
  generateGoldenHourSchedule(options = {}) {
    if (options.configPatch && typeof options.configPatch === "object") {
      this.saveConfig(options.configPatch);
    }

    const targetAccountIds =
      Array.isArray(options.accountIds) && options.accountIds.length
        ? new Set(options.accountIds)
        : null;
    const targetAccounts = this.accounts.filter((a) =>
      targetAccountIds ? targetAccountIds.has(a.id) : true
    );

    if (!targetAccounts.length) {
      throw new Error(
        "Chưa có ních TikTok nào trong danh sách! Vui lòng đăng nhập ních bằng [🌐 Mở Chrome] hoặc [🔑 Nhập Token] trước."
      );
    }

    if (options.replacePendingForSourceChange) {
      const targetIdSet = new Set(targetAccounts.map((a) => a.id));
      this.schedule = this.schedule.filter(
        (s) => !(s && targetIdSet.has(s.accountId) && !s.isCustomSchedule && s.status === "pending")
      );
    }

    const exclusiveFiles =
      options.exclusiveFiles !== undefined
        ? Boolean(options.exclusiveFiles)
        : this.config.autoDeletePostedVideo !== false;

    const videosPerDay = Math.max(1, Math.min(8, Number(this.config.videosPerDay) || 4));
    const daysAhead = Math.max(1, Math.min(30, Number(this.config.daysAhead) || 10));
    const baseSlots = (this.config.goldenHours || ["07:30", "11:45", "18:15", "20:45"]).slice(0, videosPerDay);
    while (baseSlots.length < videosPerDay) {
      baseSlots.push(TIKTOK_GOLDEN_HOUR_PRESETS.viral_standard.slots[baseSlots.length % 4] || "20:45");
    }

    const nowMs = Date.now();
    const minLeadMs = 60 * 1000;

    let totalScheduledNew = 0;
    const addedByAccId = new Map(targetAccounts.map((a) => [a.id, 0]));
    const perAccountSummary = [];

    if (exclusiveFiles) {
      const sourcePoolById = new Map();
      const sourceCursorById = new Map();
      const claimedNormPaths = new Set();

      const getSourcePool = (srcId) => {
        if (!sourcePoolById.has(srcId)) {
          const allVids = this.collectVideosFromSource(srcId);
          const avail = allVids.filter((v) => {
            if (!v || !v.fullPath) return false;
            return !this.isVideoClaimedGlobally(v.fullPath);
          });
          sourcePoolById.set(srcId, avail);
          sourceCursorById.set(srcId, 0);
        }
        return sourcePoolById.get(srcId);
      };

      const pickNextExclusiveVideo = (srcId, accId) => {
        const pool = getSourcePool(srcId);
        let cur = sourceCursorById.get(srcId) || 0;
        while (cur < pool.length) {
          const cand = pool[cur];
          cur += 1;
          if (!cand || !cand.fullPath) continue;
          const norm = path.resolve(cand.fullPath).toLowerCase();
          if (claimedNormPaths.has(norm)) continue;
          if (this.isVideoUsedOnAccount(accId, cand.fullPath)) continue;
          if (this.isVideoClaimedGlobally(cand.fullPath)) continue;
          claimedNormPaths.add(norm);
          sourceCursorById.set(srcId, cur);
          return cand;
        }
        sourceCursorById.set(srcId, cur);
        return null;
      };

      const occupiedByAccId = new Map();
      for (const acc of targetAccounts) {
        occupiedByAccId.set(
          acc.id,
          new Set(
            this.schedule
              .filter((s) => s.accountId === acc.id && s.status !== "cancelled")
              .map((s) => `${s.scheduledYmd}|${s.slotIndex}`)
          )
        );
      }

      for (let dayOffset = 0; dayOffset < daysAhead; dayOffset += 1) {
        const dayDate = new Date(nowMs + dayOffset * 86400 * 1000);
        const ymd = formatLocalYmd(dayDate);

        for (let sIdx = 0; sIdx < videosPerDay; sIdx += 1) {
          const baseHm = baseSlots[sIdx];
          const periodName = SLOT_PERIOD_LABELS[sIdx % SLOT_PERIOD_LABELS.length];

          for (let accIdx = 0; accIdx < targetAccounts.length; accIdx += 1) {
            const acc = targetAccounts[accIdx];
            const occupiedSlotKeys = occupiedByAccId.get(acc.id);
            const slotKey = `${ymd}|${sIdx}`;
            if (occupiedSlotKeys.has(slotKey)) continue;

            const staggerMin = (accIdx % 5) * Number(this.config.staggerMinutesPerAccount || 0);
            const finalHm = addMinutesToHm(baseHm, staggerMin);
            const slotTs = buildLocalTimestampMs(ymd, finalHm);
            if (slotTs < nowMs + minLeadMs) continue;

            const sourceId = acc.videoSource || this.config.defaultVideoSource || "tool_output_all";
            const vid = pickNextExclusiveVideo(sourceId, acc.id);
            if (!vid) continue;

            occupiedSlotKeys.add(slotKey);
            this.schedule.push({
              id: `ttsched_${Date.now()}_${accIdx}_${dayOffset}_${sIdx}_${crypto.randomBytes(2).toString("hex")}`,
              accountId: acc.id,
              accountName: acc.name,
              handle: acc.handle,
              sourceId,
              isCustomSchedule: false,
              scheduleMode: "golden_hours",
              autoDeleteAfterPost: this.config.autoDeletePostedVideo !== false,
              videoPath: vid.fullPath,
              videoFilename: vid.filename,
              videoTitle: vid.title,
              previewUrl: vid.previewUrl || "",
              caption: this.buildCaptionForVideo(vid, acc),
              scheduledYmd: ymd,
              scheduledHm: finalHm,
              scheduledAtMs: slotTs,
              slotIndex: sIdx,
              slotLabel: `${periodName} (#${sIdx + 1}/ngày)`,
              publishMode: "rolling_auto_daemon",
              status: "pending",
              liveProgressPct: 0,
              liveStep: "",
              postUrl: "",
              liveMetrics: null,
              error: "",
              resultNote: `⏰ Treo Tool đợi ${ymd} · ${finalHm} tự đăng ngầm (hoặc bấm Đăng Ngầm Ngay)`,
              createdAt: Date.now(),
            });
            addedByAccId.set(acc.id, (addedByAccId.get(acc.id) || 0) + 1);
            totalScheduledNew += 1;
          }
        }
      }

      for (const acc of targetAccounts) {
        const added = addedByAccId.get(acc.id) || 0;
        perAccountSummary.push({
          accountId: acc.id,
          handle: acc.handle,
          added,
          ...(added === 0
            ? {
                reason:
                  "Đã xếp lịch hết toàn bộ file video hiện có trong thư mục đã chọn (Khi tool chạy ra video mới sẽ tự lấy tiếp).",
              }
            : {}),
        });
      }
    } else {
      for (let accIdx = 0; accIdx < targetAccounts.length; accIdx += 1) {
        const acc = targetAccounts[accIdx];
        const sourceId = acc.videoSource || this.config.defaultVideoSource || "tool_output_all";
        const allSourceVideos = this.collectVideosFromSource(sourceId);
        const unusedVideos = allSourceVideos.filter(
          (v) => v && v.fullPath && !this.isVideoUsedOnAccount(acc.id, v.fullPath)
        );

        if (!unusedVideos.length) {
          perAccountSummary.push({
            accountId: acc.id,
            handle: acc.handle,
            added: 0,
            reason: "Đã xếp lịch hết toàn bộ video hiện có trong mục nguồn đã chọn (Chờ có thêm video mới).",
          });
          continue;
        }

        const occupiedSlotKeys = new Set(
          this.schedule
            .filter((s) => s.accountId === acc.id && s.status !== "cancelled")
            .map((s) => `${s.scheduledYmd}|${s.slotIndex}`)
        );

        const staggerMin = (accIdx % 5) * Number(this.config.staggerMinutesPerAccount || 0);
        let vidCursor = 0;
        let accAdded = 0;

        for (let dayOffset = 0; dayOffset < daysAhead && vidCursor < unusedVideos.length; dayOffset += 1) {
          const dayDate = new Date(nowMs + dayOffset * 86400 * 1000);
          const ymd = formatLocalYmd(dayDate);

          for (let sIdx = 0; sIdx < videosPerDay && vidCursor < unusedVideos.length; sIdx += 1) {
            const slotKey = `${ymd}|${sIdx}`;
            if (occupiedSlotKeys.has(slotKey)) continue;

            const baseHm = baseSlots[sIdx];
            const finalHm = addMinutesToHm(baseHm, staggerMin);
            const slotTs = buildLocalTimestampMs(ymd, finalHm);
            if (slotTs < nowMs + minLeadMs) {
              continue;
            }

            const vid = unusedVideos[vidCursor];
            vidCursor += 1;
            occupiedSlotKeys.add(slotKey);

            const periodName = SLOT_PERIOD_LABELS[sIdx % SLOT_PERIOD_LABELS.length];
            this.schedule.push({
              id: `ttsched_${Date.now()}_${accIdx}_${dayOffset}_${sIdx}_${crypto.randomBytes(2).toString("hex")}`,
              accountId: acc.id,
              accountName: acc.name,
              handle: acc.handle,
              sourceId,
              isCustomSchedule: false,
              scheduleMode: "golden_hours",
              autoDeleteAfterPost: false,
              videoPath: vid.fullPath,
              videoFilename: vid.filename,
              videoTitle: vid.title,
              previewUrl: vid.previewUrl || "",
              caption: this.buildCaptionForVideo(vid, acc),
              scheduledYmd: ymd,
              scheduledHm: finalHm,
              scheduledAtMs: slotTs,
              slotIndex: sIdx,
              slotLabel: `${periodName} (#${sIdx + 1}/ngày)`,
              publishMode: "rolling_auto_daemon",
              status: "pending",
              liveProgressPct: 0,
              liveStep: "",
              postUrl: "",
              liveMetrics: null,
              error: "",
              resultNote: `⏰ Treo Tool đợi ${ymd} · ${finalHm} tự đăng ngầm`,
              createdAt: Date.now(),
            });
            accAdded += 1;
            totalScheduledNew += 1;
          }
        }

        perAccountSummary.push({
          accountId: acc.id,
          handle: acc.handle,
          added: accAdded,
        });
      }
    }

    this.schedule.sort((a, b) => a.scheduledAtMs - b.scheduledAtMs);
    this.saveSchedule();

    if (totalScheduledNew > 0) {
      this.log(
        `📅 Đã tự động lấy file video từ thư mục & xếp lịch ${totalScheduledNew} bài đăng theo ${videosPerDay} khung giờ/ngày cho ${targetAccounts.length} kênh TikTok!`,
        "info",
        { action: "golden_schedule_generated" }
      );
    }

    return {
      ok: true,
      addedCount: totalScheduledNew,
      totalScheduleCount: this.schedule.length,
      perAccountSummary,
      schedule: this.schedule,
      accounts: this.listAccountsPublic(),
      report: this.getRealtimeReport(),
    };
  }

  /**
   * Called whenever the user selects a video folder/source (or updates daily setup):
   * prepares the pending daily schedule from that folder, WITHOUT auto-starting execution
   * unless `startDaemonIfAccounts === true` (strictly waiting for user to press Run!).
   */
  applySourceSelectionAndAutoDaily({
    configPatch = null,
    accountId = "",
    accountSource = undefined,
    startDaemonIfAccounts = false,
  } = {}) {
    if (configPatch && typeof configPatch === "object") {
      this.saveConfig(configPatch);
    }
    if (accountId && accountSource !== undefined) {
      this.updateAccount(accountId, { videoSource: accountSource });
    }

    let addedCount = 0;
    let autoScheduled = false;
    let perAccountSummary = [];

    if (this.accounts.length > 0 && this.config.autoScheduleOnSelect !== false) {
      const gen = this.generateGoldenHourSchedule({
        accountIds: accountId ? [accountId] : null,
        replacePendingForSourceChange: true,
      });
      addedCount = gen.addedCount;
      perAccountSummary = gen.perAccountSummary || [];
      autoScheduled = true;

      if (startDaemonIfAccounts === true) {
        this.startDaemon();
      }
    }

    return {
      ok: true,
      autoScheduled,
      addedCount,
      perAccountSummary,
      daemon: this.getDaemonStatus(),
      config: this.config,
      videoSources: this.listAvailableVideoSources(),
      accounts: this.listAccountsPublic(),
      schedule: this.schedule.slice(0, 400),
      report: this.getRealtimeReport(),
    };
  }

  /**
   * Automatically deletes the posted video file from disk immediately after a post succeeds
   * (`status === "posted"` or `status === "scheduled_tiktok"` — NEVER on `"error"`!).
   */
  _deletePostedVideoAfterSuccess(item) {
    if (!item || !item.videoPath) return { deleted: false, reason: "no_path" };
    if (item.status !== "posted" && item.status !== "scheduled_tiktok") {
      return { deleted: false, reason: "not_posted" };
    }
    const shouldDelete =
      item.autoDeleteAfterPost !== undefined
        ? Boolean(item.autoDeleteAfterPost)
        : this.config.autoDeletePostedVideo !== false;
    if (!shouldDelete) {
      return { deleted: false, reason: "disabled" };
    }

    const normTarget = path.resolve(item.videoPath).toLowerCase();
    const stillNeededByAnotherPendingItem = this.schedule.some(
      (other) =>
        other &&
        other.id !== item.id &&
        (other.status === "pending" || other.status === "running") &&
        other.videoPath &&
        path.resolve(other.videoPath).toLowerCase() === normTarget
    );
    if (stillNeededByAnotherPendingItem) {
      return { deleted: false, reason: "shared_with_pending_item" };
    }

    let deletedFromDisk = false;
    try {
      const mediaRoot = this.store?.mediaDir ? path.resolve(this.store.mediaDir) : "";
      const absVideo = path.resolve(item.videoPath);
      if (
        mediaRoot &&
        (absVideo.toLowerCase().startsWith((mediaRoot + path.sep).toLowerCase()) ||
          path.dirname(absVideo).toLowerCase() === mediaRoot.toLowerCase())
      ) {
        const relFromMedia = path.relative(mediaRoot, absVideo).replace(/\\/g, "/");
        if (relFromMedia && !relFromMedia.startsWith("..") && typeof this.store.purgeMediaFiles === "function") {
          this.store.purgeMediaFiles([relFromMedia], { deleteFromDisk: true });
        }
      }
      if (fs.existsSync(absVideo)) {
        fs.unlinkSync(absVideo);
      }
      deletedFromDisk = !fs.existsSync(absVideo);
    } catch (_err) {
      deletedFromDisk = !fs.existsSync(item.videoPath);
    }

    if (deletedFromDisk) {
      item.videoDeletedAfterPost = true;
      item.previewUrl = "";
      if (item.resultNote && !item.resultNote.includes("Đã tự xóa")) {
        item.resultNote = `${item.resultNote} · 🗑 Đã tự xóa video đã đăng`;
      }
      this.recordActivity({
        action: "video_auto_deleted",
        accountId: item.accountId,
        handle: item.handle,
        videoTitle: item.videoTitle,
        message: `🗑 Đã tự động xóa file video "${item.videoFilename || item.videoTitle}" khỏi thư mục sau khi đăng thành công lên kênh ${item.handle}.`,
      });
    }

    return { deleted: deletedFromDisk };
  }

  deleteScheduleItems(ids = []) {
    const set = new Set(Array.isArray(ids) ? ids : [ids]);
    const before = this.schedule.length;
    this.schedule = this.schedule.filter((s) => !set.has(s.id));
    this.saveSchedule();
    return { deletedCount: before - this.schedule.length, total: this.schedule.length };
  }

  clearSchedule({ statusFilter = "all" } = {}) {
    const before = this.schedule.length;
    if (statusFilter === "completed") {
      this.schedule = this.schedule.filter(
        (s) => s.status !== "posted" && s.status !== "scheduled_tiktok"
      );
    } else if (statusFilter === "error") {
      this.schedule = this.schedule.filter((s) => s.status !== "error");
    } else {
      this.schedule = [];
    }
    this.saveSchedule();
    return { clearedCount: before - this.schedule.length, total: this.schedule.length };
  }

  // ==================== PAUSE & CANCEL EXECUTION CONTROLS (v2.4.5) ====================
  _isItemCancelled(itemId = "") {
    return Boolean(this._batchCancelRequested || (itemId && this._cancelledItemIds.has(itemId)));
  }

  _throwIfItemAborted(item) {
    if (this._isItemCancelled(item?.id)) {
      const err = new Error("Đã huỷ chạy tiến trình tải lên theo yêu cầu.");
      err.isCancelled = true;
      throw err;
    }
  }

  async _sleepAbortable(ms, item = null) {
    const total = Math.max(0, Number(ms) || 0);
    let elapsed = 0;
    while (elapsed < total) {
      if (item) this._throwIfItemAborted(item);
      const step = Math.min(150, total - elapsed);
      await new Promise((r) => setTimeout(r, step));
      elapsed += step;
    }
    if (item) this._throwIfItemAborted(item);
  }

  pauseExecution() {
    this._paused = true;
    this.log(
      "⏸ Đã TẠM DỪNG tiến trình tự động đăng / hẹn lịch TikTok (Bấm [▶️ Tiếp Tục] khi muốn chạy lại).",
      "info",
      { action: "execution_paused" }
    );
    return {
      ok: true,
      paused: true,
      daemon: this.getDaemonStatus(),
      schedule: this.schedule.slice(0, 400),
      accounts: this.listAccountsPublic(),
      report: this.getRealtimeReport(),
    };
  }

  resumeExecution({ startDaemonIfStopped = true } = {}) {
    this._paused = false;
    this._batchCancelRequested = false;
    this._cancelledItemIds.clear();
    if (!this._daemonRunning && startDaemonIfStopped && this.accounts.length > 0) {
      this.startDaemon();
    } else if (this._daemonRunning && typeof this._triggerDaemonTick === "function") {
      setTimeout(() => this._triggerDaemonTick().catch(() => {}), 350);
    }
    this.log("▶️ Đã TIẾP TỤC chạy tiến trình tự động canh lịch & đăng TikTok!", "info", {
      action: "execution_resumed",
    });
    return {
      ok: true,
      paused: false,
      daemon: this.getDaemonStatus(),
      schedule: this.schedule.slice(0, 400),
      accounts: this.listAccountsPublic(),
      report: this.getRealtimeReport(),
    };
  }

  togglePauseExecution() {
    return this._paused ? this.resumeExecution() : this.pauseExecution();
  }

  async cancelExecution({ itemIds = [], stopDaemon = true } = {}) {
    const cleanIds = (Array.isArray(itemIds) ? itemIds : [itemIds])
      .map((x) => String(x || "").trim())
      .filter(Boolean);

    let cancelledCount = 0;

    if (cleanIds.length > 0) {
      for (const id of cleanIds) {
        this._cancelledItemIds.add(id);
        const active = this._activeItemAbortMap.get(id);
        if (active && typeof active.abort === "function") {
          await Promise.resolve(active.abort()).catch(() => {});
        }
        const item = this.schedule.find((s) => s.id === id);
        if (item && item.status === "running") {
          item.status = "pending";
          item.liveProgressPct = 0;
          item.liveStep = "";
          item.error = "";
          item.resultNote = "⏹ Đã huỷ tải lên — Giữ nguyên video & lịch chờ";
          cancelledCount += 1;
        }
      }
      this.saveSchedule();
      this.log(`⏹ Đã huỷ chạy ${cancelledCount || cleanIds.length} tiến trình tải lên TikTok.`, "info", {
        action: "execution_cancelled_items",
      });
    } else {
      this._batchCancelRequested = true;
      this._paused = true;
      if (stopDaemon !== false) {
        this.stopDaemon();
      }
      for (const [id, active] of [...this._activeItemAbortMap.entries()]) {
        this._cancelledItemIds.add(id);
        if (active && typeof active.abort === "function") {
          await Promise.resolve(active.abort()).catch(() => {});
        }
      }
      for (const item of this.schedule) {
        if (item && item.status === "running") {
          item.status = "pending";
          item.liveProgressPct = 0;
          item.liveStep = "";
          item.error = "";
          item.resultNote = "⏹ Đã huỷ chạy & tạm dừng hàng đợi";
          cancelledCount += 1;
        }
      }
      this.saveSchedule();
      this.log(
        `⏹ Đã HUỶ CHẠY toàn bộ tiến trình đang tải lên${
          cancelledCount > 0 ? ` (${cancelledCount} bài)` : ""
        } & tạm dừng hàng đợi tự động!`,
        "info",
        { action: "execution_cancelled_all" }
      );
    }

    return {
      ok: true,
      cancelledCount,
      paused: Boolean(this._paused),
      daemon: this.getDaemonStatus(),
      schedule: this.schedule.slice(0, 400),
      accounts: this.listAccountsPublic(),
      report: this.getRealtimeReport(),
    };
  }

  // ==================== REAL CHROME CDP TIKTOK STUDIO UPLOADER (IRONCLAD SCHEDULE GUARD v2.4.5) ====================
  async _clickCdpPoint(cdp, pt) {
    if (!cdp || !pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y) || pt.x <= 0 || pt.y <= 0) {
      return;
    }
    const x = Math.round(pt.x);
    const y = Math.round(pt.y);
    await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y }).catch(() => {});
    await cdp
      .send("Input.dispatchMouseEvent", {
        type: "mousePressed",
        x,
        y,
        button: "left",
        clickCount: 1,
      })
      .catch(() => {});
    await cdp
      .send("Input.dispatchMouseEvent", {
        type: "mouseReleased",
        x,
        y,
        button: "left",
        clickCount: 1,
      })
      .catch(() => {});
  }

  async _openUploadCdpSession(acc) {
    const uploadUrl = this.uploadPageUrl || "https://www.tiktok.com/tiktokstudio/upload?lang=vi-VN";
    const hadExisting = this._activeBrowsers.has(acc.id);
    const sess = await this._ensureAccountBrowser(acc, {
      visible: Boolean(this.config.showChromeOnUpload),
      targetUrl: "about:blank",
    });
    const openedEphemeral = !hadExisting && !this.config.showChromeOnUpload;

    const targets = await getTargets("127.0.0.1", sess.port);
    const pageTarget = targets.find((t) => t.type === "page" && t.webSocketDebuggerUrl);
    if (!pageTarget) {
      throw new Error("Không kết nối được tab TikTok Studio trên Chrome.");
    }

    const cdp = new CDPClient(pageTarget.webSocketDebuggerUrl);
    await cdp.connect(8000);
    if (typeof cdp.on === "function") {
      cdp.on("Page.javascriptDialogOpening", () => {
        cdp.send("Page.handleJavaScriptDialog", { accept: true }).catch(() => {});
      });
    }
    await cdp.send("Page.enable").catch(() => {});
    await cdp.send("DOM.enable").catch(() => {});
    await cdp.send("Network.enable").catch(() => {});
    // Enforce strict 1-Profile = 1-Ních cookie isolation BEFORE navigating to /tiktokstudio/upload!
    await this._verifyAndEnforceIsolatedAccountCookies(cdp, acc, uploadUrl);
    if (!sess.visible) {
      await cdp
        .send("Emulation.setDeviceMetricsOverride", {
          width: 1440,
          height: 1050,
          deviceScaleFactor: 1,
          mobile: false,
        })
        .catch(() => {});
    }
    return { cdp, sess, openedEphemeral };
  }

  async _findVideoFileInputNode(cdp) {
    const doc = await cdp.send("DOM.getDocument", { depth: -1, pierce: true });
    if (doc?.root?.nodeId) {
      const qNode = await cdp
        .send("DOM.querySelector", {
          nodeId: doc.root.nodeId,
          selector: 'input[type="file"][accept*="video"], input[type="file"]',
        })
        .catch(() => null);
      if (qNode && qNode.nodeId) {
        return { nodeId: qNode.nodeId };
      }
    }

    // Pierce recursively into same-origin upload <iframe> contentDocuments & shadowRoots
    let fallbackFileNode = null;
    let videoFileNode = null;
    const walk = (node) => {
      if (!node || videoFileNode) return;
      if (String(node.nodeName || "").toUpperCase() === "INPUT") {
        const attrs = Array.isArray(node.attributes) ? node.attributes : [];
        let typeVal = "";
        let acceptVal = "";
        for (let i = 0; i < attrs.length; i += 2) {
          const k = String(attrs[i] || "").toLowerCase();
          const v = String(attrs[i + 1] || "");
          if (k === "type") typeVal = v.toLowerCase();
          if (k === "accept") acceptVal = v.toLowerCase();
        }
        if (typeVal === "file") {
          const ref = node.backendNodeId ? { backendNodeId: node.backendNodeId } : { nodeId: node.nodeId };
          if (acceptVal.includes("video")) {
            videoFileNode = ref;
            return;
          }
          if (!fallbackFileNode) fallbackFileNode = ref;
        }
      }
      if (node.contentDocument) walk(node.contentDocument);
      if (Array.isArray(node.shadowRoots)) {
        for (const sr of node.shadowRoots) walk(sr);
      }
      if (Array.isArray(node.children)) {
        for (const ch of node.children) walk(ch);
      }
    };
    walk(doc?.root);
    return videoFileNode || fallbackFileNode;
  }

  _sanitizeTikTokCaption(rawCaption) {
    return String(rawCaption || "")
      // Strip corrupted Private Use Area glyphs & lone UTF-16 surrogates that destabilize Draft.js
      .replace(/[\uE000-\uF8FF]/g, "")
      .replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, "")
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, " ")
      .replace(/\r\n/g, "\n")
      .replace(/\n+/g, " ")
      .replace(/[ \t]+/g, " ")
      .trim()
      .slice(0, 2200);
  }

  async _dismissTikTokUploadBlockingOverlays(cdp) {
    return cdp
      .evaluate(
        `(() => {
          const getDoc = () => {
            for (const f of Array.from(document.querySelectorAll('iframe'))) {
              try {
                if (
                  f.contentDocument &&
                  (f.contentDocument.querySelector('[data-e2e="post_video_button"]') ||
                    f.contentDocument.querySelector('[contenteditable="true"]') ||
                    f.contentDocument.querySelector('input[type="file"]'))
                ) {
                  return f.contentDocument;
                }
              } catch (_e) {}
            }
            return document;
          };
          const doc = getDoc();
          const actions = [];

          // 1. Dismiss "Bật kiểm tra nội dung tự động?" / "Turn on automatic content checks?" modal
          //    by clicking Hủy / Cancel / Close (NEVER discard_post_button "Hủy bỏ"!)
          const isVisibleEl = (el) => {
            if (!el || !el.getBoundingClientRect) return false;
            const r = el.getBoundingClientRect();
            if (r.width <= 0 || r.height <= 0) return false;
            const cs = (doc.defaultView || window).getComputedStyle(el);
            return cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity || 1) > 0.05;
          };
          const modals = Array.from(
            doc.querySelectorAll('[role="dialog"], [class*="TUXModal" i], [class*="modal-container" i], [class*="modal-content" i], [class*="Modal" i]')
          ).filter(isVisibleEl);
          for (const m of modals) {
            const mTxt = (m.innerText || '').replace(/\\s+/g, ' ').trim();
            if (!mTxt) continue;
            if (/kiểm tra nội dung|content check|bản quyền nhạc|copyright check|automatic check/i.test(mTxt)) {
              const btns = Array.from(m.querySelectorAll('button, [role="button"]'));
              const cancelBtn =
                btns.find((b) => {
                  if (b.getAttribute('data-e2e') === 'discard_post_button') return false;
                  const t = (b.innerText || b.textContent || '').replace(/\\s+/g, ' ').trim();
                  return /^(?:Hủy|Huỷ|Cancel|Not now|Để sau|Bỏ qua|Đóng|Close)$/i.test(t);
                }) || m.querySelector('[aria-label="Close" i], [aria-label="Đóng" i], [data-e2e*="close" i]');
              if (cancelBtn) {
                cancelBtn.click();
                actions.push('dismissed_content_check_modal');
              }
            }
          }

          // Fallback when TikTok Studio's content-check dialog lacks [role="dialog"] on its container
          if (!actions.length && /Bật kiểm tra nội dung tự động|Turn on automatic content check/i.test(doc.body?.innerText || '')) {
            const allBtns = Array.from(doc.querySelectorAll('button'));
            const huyBtn = allBtns.find((b) => {
              if (b.getAttribute('data-e2e') === 'discard_post_button') return false;
              const t = (b.innerText || b.textContent || '').replace(/\\s+/g, ' ').trim();
              return /^(?:Hủy|Huỷ|Cancel)$/i.test(t);
            });
            if (huyBtn) {
              huyBtn.click();
              actions.push('dismissed_standalone_content_check_huy');
            }
          }

          // 2. Dismiss floating onboarding coachmarks / joyride / audio tips
          const tips = Array.from(
            doc.querySelectorAll('[role="tooltip"], [class*="joyride" i], [class*="coachmark" i], [class*="tour" i], [class*="guide" i], [class*="popover" i]')
          );
          for (const tip of tips) {
            const btns = Array.from(tip.querySelectorAll('button, [role="button"]'));
            const gotIt = btns.find((b) =>
              /^(?:Got it|Đã hiểu|OK|Okay|Đóng|Close|Skip|Bỏ qua|Tiếp theo|Next)$/i.test(
                (b.innerText || b.textContent || '').replace(/\\s+/g, ' ').trim()
              )
            );
            if (gotIt) {
              gotIt.click();
              actions.push('dismissed_tooltip');
            }
          }
          return actions;
        })()`
      )
      .catch(() => []);
  }

  /**
   * Draft.js-safe caption replacement on TikTok Studio:
   * NEVER calls `document.execCommand('delete')` (which directly removes Draft.js `<span data-offset-key>`
   * DOM nodes — especially auto-parsed `@mention` pills from filenames — crashing TikTok Studio's React
   * editor into the "Đã xảy ra lỗi" error boundary and wiping out `post_video_button`!).
   */
  async _fillTikTokCaptionDraftJsSafe(cdp, rawCaption, item) {
    const cleanText = this._sanitizeTikTokCaption(rawCaption);
    if (!cleanText) return false;

    await this._dismissTikTokUploadBlockingOverlays(cdp);

    // 1. Scroll editor into view and click inside it with real CDP mouse event so Draft.js owns focus
    const edInfo = await cdp
      .evaluate(
        `(() => {
          let doc = document;
          let offX = 0;
          let offY = 0;
          for (const f of Array.from(document.querySelectorAll('iframe'))) {
            try {
              if (f.contentDocument && f.contentDocument.querySelector('[contenteditable="true"]')) {
                const fr = f.getBoundingClientRect();
                doc = f.contentDocument;
                offX = fr.left;
                offY = fr.top;
                break;
              }
            } catch (_e) {}
          }
          const ed = doc.querySelector('[contenteditable="true"]');
          if (!ed) return null;
          ed.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
          const r = ed.getBoundingClientRect();
          return {
            x: offX + r.left + Math.max(16, Math.min(48, r.width / 2)),
            y: offY + r.top + Math.max(12, Math.min(24, r.height / 2)),
            w: r.width,
            h: r.height,
          };
        })()`
      )
      .catch(() => null);

    if (!edInfo) return false;

    if (edInfo.w > 0 && edInfo.h > 0 && edInfo.x > 0 && edInfo.y > 0) {
      await this._clickCdpPoint(cdp, { x: edInfo.x, y: edInfo.y }).catch(() => {});
      await this._sleepAbortable(110, item);
    }

    // 2. Select all inside Draft.js using non-mutating Selection API + Ctrl/Meta+A & real Backspace key
    const selectMod = process.platform === "darwin" ? 4 : 2;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const curLen = await cdp
        .evaluate(
          `(() => {
            let doc = document;
            for (const f of Array.from(document.querySelectorAll('iframe'))) {
              try {
                if (f.contentDocument && f.contentDocument.querySelector('[contenteditable="true"]')) {
                  doc = f.contentDocument;
                  break;
                }
              } catch (_e) {}
            }
            const ed = doc.querySelector('[contenteditable="true"]');
            if (!ed) return 0;
            ed.focus();
            const txt = (ed.innerText || ed.textContent || '').replace(/[\\u200B-\\u200D\\uFEFF\\s]/g, '');
            if (!txt.length) return 0;
            try {
              const win = doc.defaultView || window;
              const sel = win.getSelection();
              const range = doc.createRange();
              range.selectNodeContents(ed);
              sel.removeAllRanges();
              sel.addRange(range);
            } catch (_e) {}
            return txt.length;
          })()`
        )
        .catch(() => 0);

      if (curLen === 0) break;

      if (attempt >= 1) {
        await cdp
          .send("Input.dispatchKeyEvent", {
            type: "rawKeyDown",
            modifiers: selectMod,
            key: "a",
            code: "KeyA",
            windowsVirtualKeyCode: 65,
            nativeVirtualKeyCode: 65,
          })
          .catch(() => {});
        await cdp
          .send("Input.dispatchKeyEvent", {
            type: "keyUp",
            modifiers: selectMod,
            key: "a",
            code: "KeyA",
            windowsVirtualKeyCode: 65,
            nativeVirtualKeyCode: 65,
          })
          .catch(() => {});
        await this._sleepAbortable(60, item);
      }

      await cdp
        .send("Input.dispatchKeyEvent", {
          type: "rawKeyDown",
          key: "Backspace",
          code: "Backspace",
          windowsVirtualKeyCode: 8,
          nativeVirtualKeyCode: 8,
        })
        .catch(() => {});
      await cdp
        .send("Input.dispatchKeyEvent", {
          type: "keyUp",
          key: "Backspace",
          code: "Backspace",
          windowsVirtualKeyCode: 8,
          nativeVirtualKeyCode: 8,
        })
        .catch(() => {});
      await this._sleepAbortable(140, item);
    }

    // 3. Insert sanitized single-line caption + trailing space so trailing #hashtag/@mention closes cleanly
    await cdp.send("Input.insertText", { text: `${cleanText} ` }).catch(() => {});
    await this._sleepAbortable(280, item);

    // 4. Press Escape to close any open @mention / #hashtag suggestion dropdown & blur editor
    await cdp
      .send("Input.dispatchKeyEvent", {
        type: "rawKeyDown",
        key: "Escape",
        code: "Escape",
        windowsVirtualKeyCode: 27,
        nativeVirtualKeyCode: 27,
      })
      .catch(() => {});
    await cdp
      .send("Input.dispatchKeyEvent", {
        type: "keyUp",
        key: "Escape",
        code: "Escape",
        windowsVirtualKeyCode: 27,
        nativeVirtualKeyCode: 27,
      })
      .catch(() => {});
    await this._sleepAbortable(160, item);

    await this._dismissTikTokUploadBlockingOverlays(cdp);
    return true;
  }

  /**
   * Waits for TikTok Studio's Post (`Đăng` / `Post`) button to be present & enabled,
   * scrolls all inner scroll containers so the button is unobstructed in viewport,
   * clicks it cleanly, and confirms any secondary post modal (`Đăng ngay` / `Post now`).
   */
  async _waitAndClickTikTokPostButton(cdp, item, acc, slotLabelTag) {
    let target = null;
    for (let attempt = 0; attempt < 28; attempt += 1) {
      this._throwIfItemAborted(item);
      await this._dismissTikTokUploadBlockingOverlays(cdp);

      const probe = await cdp
        .evaluate(
          `(() => {
            let doc = document;
            let offX = 0;
            let offY = 0;
            for (const f of Array.from(document.querySelectorAll('iframe'))) {
              try {
                if (
                  f.contentDocument &&
                  (f.contentDocument.querySelector('[data-e2e="post_video_button"]') ||
                    f.contentDocument.querySelector('[contenteditable="true"]'))
                ) {
                  const fr = f.getBoundingClientRect();
                  doc = f.contentDocument;
                  offX = fr.left;
                  offY = fr.top;
                  break;
                }
              } catch (_e) {}
            }

            // Detect React error boundary ("Đã xảy ra lỗi" / "Something went wrong" + "Thử lại" / "Retry")
            const bodyTxt = (doc.body?.innerText || '').replace(/\\s+/g, ' ').trim();
            const hasEd = Boolean(doc.querySelector('[contenteditable="true"]'));
            if (!hasEd && /Đã xảy ra lỗi|Something went wrong/i.test(bodyTxt) && /Thử lại|Retry|Try again/i.test(bodyTxt)) {
              return { errorBoundaryCrashed: true };
            }

            // Ensure "Bây giờ / Now" radio is selected if present
            const nowRadios = Array.from(doc.querySelectorAll('input[type="radio"]'));
            for (const rInp of nowRadios) {
              const val = String(rInp.value || '').toLowerCase();
              const wrapTxt = ((rInp.closest && rInp.closest('label, div[class*="radio" i]'))?.innerText || '')
                .replace(/\\s+/g, ' ')
                .trim();
              if ((val === 'post_now' || val === 'now' || val === '0' || /^(?:Bây giờ|Ngay bây giờ|Now)$/i.test(wrapTxt)) && !rInp.checked) {
                rInp.click();
                break;
              }
            }

            // Broad multi-selector lookup for TikTok Studio's Post / Đăng button
            let rawBtn = doc.querySelector('[data-e2e="post_video_button"]');
            if (rawBtn && rawBtn.tagName !== 'BUTTON') {
              const innerBtn = rawBtn.querySelector('button');
              if (innerBtn) rawBtn = innerBtn;
            }
            const postLabelRe = /^(?:Đăng(?:\\s+ngay|\\s+bài|\\s+video)?|Post(?:\\s+now)?|Publish(?:\\s+now)?|Xuất\\s*bản|Chia\\s*sẻ)$/i;
            if (!rawBtn) {
              const candidates = Array.from(doc.querySelectorAll('button, [role="button"]'));
              rawBtn = candidates.find((b) => {
                const e2e = String(b.getAttribute('data-e2e') || '').toLowerCase();
                const dtt = String(b.getAttribute('data-tt') || '');
                if (e2e === 'save_draft_button' || e2e === 'discard_post_button') return false;
                if (/Sidebar/i.test(dtt) || b.closest('aside, nav, [data-tt*="Sidebar" i]')) return false;
                const t = (b.innerText || b.textContent || '').replace(/\\s+/g, ' ').trim();
                return postLabelRe.test(t);
              });
            }

            if (!rawBtn) {
              return { ok: false, reason: 'missing' };
            }

            const isDisabled =
              Boolean(rawBtn.disabled) ||
              rawBtn.getAttribute('aria-disabled') === 'true' ||
              /disabled/i.test(String(rawBtn.className || ''));
            if (isDisabled) {
              return { ok: false, reason: 'disabled' };
            }

            // Scroll all inner overflow containers + window + scrollIntoView so button is inside viewport
            let parent = rawBtn.parentElement;
            while (parent && parent !== doc.body) {
              try {
                const cs = (doc.defaultView || window).getComputedStyle(parent);
                if (/(auto|scroll)/i.test(cs.overflowY) && parent.scrollHeight > parent.clientHeight) {
                  parent.scrollTop = parent.scrollHeight;
                }
              } catch (_e) {}
              parent = parent.parentElement;
            }
            try {
              (doc.defaultView || window).scrollTo(0, doc.documentElement.scrollHeight);
            } catch (_e) {}
            if (rawBtn.scrollIntoView) {
              rawBtn.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
            }

            const r = rawBtn.getBoundingClientRect
              ? rawBtn.getBoundingClientRect()
              : { left: 0, top: 0, width: 0, height: 0 };
            const label = (rawBtn.innerText || rawBtn.textContent || '').replace(/\\s+/g, ' ').trim();
            const winH = (doc.defaultView || window).innerHeight || 1050;
            const winW = (doc.defaultView || window).innerWidth || 1440;
            const localX = r.left + r.width / 2;
            const localY = r.top + r.height / 2;
            const inViewport = r.width > 0 && r.height > 0 && localY > 4 && localY < winH - 4 && localX > 4 && localX < winW - 4;
            let hitMatchesBtn = false;
            if (inViewport && doc.elementFromPoint) {
              const hit = doc.elementFromPoint(localX, localY);
              hitMatchesBtn = Boolean(hit && (hit === rawBtn || rawBtn.contains(hit) || (hit.closest && hit.closest('[data-e2e="post_video_button"]') === rawBtn)));
            }

            if (inViewport && hitMatchesBtn) {
              return {
                ok: true,
                useCdpClick: true,
                label,
                x: offX + localX,
                y: offY + localY,
              };
            }

            // Obstructed by floating banner or inside non-standard viewport: trigger native DOM click directly
            rawBtn.click();
            return {
              ok: true,
              useCdpClick: false,
              label,
              x: 0,
              y: 0,
            };
          })()`
        )
        .catch(() => ({ ok: false, reason: "eval_error" }));

      if (probe?.errorBoundaryCrashed) {
        return { ok: false, errorBoundaryCrashed: true };
      }
      if (probe?.ok) {
        target = probe;
        break;
      }
      await this._sleepAbortable(1100, item);
    }

    if (!target || !target.ok) {
      return { ok: false, errorBoundaryCrashed: false };
    }

    if (target.useCdpClick && target.x > 0 && target.y > 0) {
      await this._clickCdpPoint(cdp, target);
    }

    const postWaitMs = Math.max(150, Number(this._postSubmitWaitMs ?? 1500));
    const isRealTikTokHost = /^https?:\/\/[^/]*tiktok\.com/i.test(
      String(this.uploadPageUrl || "https://www.tiktok.com/tiktokstudio/upload?lang=vi-VN")
    );
    const maxConfirmPolls = isRealTikTokHost && this._postSubmitWaitMs === undefined ? 12 : 2;

    for (let poll = 0; poll < maxConfirmPolls; poll += 1) {
      await this._sleepAbortable(poll === 0 ? postWaitMs : 950, item);
      const postState = await cdp
        .evaluate(
          `(() => {
            const href = String(location.href || '');
            // Confirm any VISIBLE secondary confirmation modal ("Đăng ngay" / "Post now" / "Post anyway" / "Vẫn đăng")
            const isVisibleBtn = (el) => {
              if (!el || !el.getBoundingClientRect) return false;
              const r = el.getBoundingClientRect();
              if (r.width <= 0 || r.height <= 0) return false;
              const cs = window.getComputedStyle(el);
              return cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity || 1) > 0.05;
            };
            const modalBtns = Array.from(
              document.querySelectorAll('[role="dialog"] button, [class*="TUXModal" i] button, [class*="modal" i] button')
            ).filter(isVisibleBtn);
            let clickedModalConfirm = false;
            for (const b of modalBtns) {
              if (b.getAttribute('data-e2e') === 'post_video_button' || b.getAttribute('data-e2e') === 'discard_post_button') continue;
              const t = (b.innerText || b.textContent || '').replace(/\\s+/g, ' ').trim();
              if (
                /^(?:Post(?:\\s+now|\\s+anyway)?|Đăng(?:\\s+ngay)?|Vẫn\\s+đăng|Tiếp\\s+tục(?:\\s+đăng)?|Confirm|Xác\\s+nhận|Continue)(?:$|\\s)/i.test(t) &&
                !b.disabled &&
                b.getAttribute('aria-disabled') !== 'true'
              ) {
                b.click();
                clickedModalConfirm = true;
                break;
              }
            }

            if (/\\/tiktokstudio\\/content/i.test(href) || (!/\\/upload/i.test(href) && /tiktok\\.com/i.test(href))) {
              return { done: true, reason: 'navigated_to_content' };
            }
            const bodyTxt = (document.body?.innerText || '').replace(/\\s+/g, ' ');
            if (
              /Video của bạn đã được đăng|Đã đăng video|Đang tải video của bạn lên TikTok|Tải video khác lên|Quản lý bài đăng|Your video is being uploaded|Video published|Upload another video|Manage your posts/i.test(
                bodyTxt
              ) ||
              document.querySelector('[data-e2e*="upload_another" i]')
            ) {
              return { done: true, reason: 'success_banner' };
            }
            const btn = document.querySelector('[data-e2e="post_video_button"]');
            if (!btn && !/Đã xảy ra lỗi|Something went wrong/i.test(bodyTxt)) {
              return { done: true, reason: 'editor_unmounted' };
            }
            return { done: false, clickedModalConfirm };
          })()`
        )
        .catch(() => ({ done: false }));

      if (postState?.done) break;
    }

    return { ok: true, label: target.label || "Đăng" };
  }

  async executeSingleScheduleItem(
    item,
    { forcePostNow = false, fromAutoDaemon = false, keepBrowserAlive = false, onEphemeralOpened = null } = {}
  ) {
    this._cancelledItemIds.delete(item.id);
    if (this._batchCancelRequested) {
      return item;
    }

    const acc = this.accounts.find((a) => a.id === item.accountId);
    if (!acc) {
      item.status = "error";
      item.error = "Không tìm thấy kênh TikTok của bài đăng này (đã bị xóa).";
      this.saveSchedule();
      return item;
    }

    // Migrate any legacy native_tiktok_schedule item to rolling_auto_daemon (v2.4.8: native "Lên lịch" removed)
    if (item.publishMode === "native_tiktok_schedule") {
      item.publishMode = "rolling_auto_daemon";
    }

    // Early-post guard BEFORE launching Chrome:
    // Unless `forcePostNow` or `immediate_post`/`post_now`, future timestamps wait quietly in pending until their exact minute arrives!
    const nowBeforeStart = Date.now();
    const isExplicitImmediate =
      forcePostNow || item.publishMode === "immediate_post" || item.scheduleMode === "post_now";
    const initialLeadMs = (Number(item.scheduledAtMs) || 0) - nowBeforeStart;

    if (!isExplicitImmediate && initialLeadMs > 90 * 1000) {
      item.status = "pending";
      item.liveProgressPct = 0;
      item.liveStep = "";
      item.error = "";
      item.resultNote = `⏰ Treo Tool đợi đúng ${item.scheduledYmd} · ${item.scheduledHm} tự mở Chrome ẩn đăng thẳng`;
      this.saveSchedule();
      return item;
    }

    if (!item.videoPath || !fs.existsSync(item.videoPath)) {
      item.status = "error";
      item.error = `Không tìm thấy file Video trên máy: ${item.videoFilename || item.videoPath}`;
      this.saveSchedule();
      return item;
    }

    const profileCookiesPath = path.join(this.profilesDir, acc.id, "Default", "Network", "Cookies");
    if (!hasValidTikTokAuthCookies(acc.cookies) && !fs.existsSync(profileCookiesPath)) {
      item.status = "error";
      item.error = `Kênh [${acc.handle}] chưa có phiên đăng nhập — Vui lòng đăng nhập bằng [🌐 Mở Chrome] hoặc [🔑 Token] trước.`;
      acc.status = "need_login";
      acc.statusNote = "⚠ Cần đăng nhập Mở Chrome hoặc Token";
      this.saveAccounts();
      this.saveSchedule();
      this.recordActivity({
        level: "warn",
        action: "upload_auth_missing",
        accountId: acc.id,
        handle: acc.handle,
        videoTitle: item.videoTitle,
        message: item.error,
      });
      return item;
    }

    const slotLabelTag = `🔒 Profile #${acc.profileSlotIndex || 1}`;
    item.status = "running";
    item.startedAt = Date.now();
    item.liveProgressPct = 12;
    item.liveStep = `Mở Chrome ẩn riêng (${slotLabelTag}) cho kênh ${acc.handle}...`;
    item.error = "";
    item.resultNote = `⏳ 12% · Đang mở Chrome ẩn (${slotLabelTag}) nạp phiên ${acc.handle}...`;
    this.saveSchedule();
    this.recordActivity({
      action: "upload_started",
      accountId: acc.id,
      handle: acc.handle,
      videoTitle: item.videoTitle,
      message: `🚀 [${slotLabelTag}] Bắt đầu đăng ngầm video "${item.videoTitle}" lên kênh ${acc.handle}...`,
    });

    let openedEphemeral = false;
    let cdp = null;

    this._activeItemAbortMap.set(item.id, {
      accountId: acc.id,
      abort: async () => {
        if (cdp) {
          await cdp.send("Page.navigate", { url: "about:blank" }).catch(() => {});
          await cdp.close().catch(() => {});
        }
        if (openedEphemeral) {
          await this._closeAccountBrowser(acc.id).catch(() => {});
        }
      },
    });

    try {
      this._throwIfItemAborted(item);
      const opened = await this._openUploadCdpSession(acc);
      cdp = opened.cdp;
      openedEphemeral = Boolean(opened.openedEphemeral);
      if (openedEphemeral && typeof onEphemeralOpened === "function") {
        onEphemeralOpened(acc.id);
      }

      this._throwIfItemAborted(item);
      item.liveProgressPct = 25;
      item.liveStep = "Đang vào trang tải lên TikTok Studio...";
      item.resultNote = `⏳ 25% · [${slotLabelTag}] Đang vào trang tải lên TikTok Studio...`;
      this.saveSchedule();

      const uploadUrl = this.uploadPageUrl || "https://www.tiktok.com/tiktokstudio/upload?lang=vi-VN";
      // Re-verify 1-Profile = 1-Ních cookie lock right before navigating across consecutive videos in a batch
      await this._verifyAndEnforceIsolatedAccountCookies(cdp, acc, uploadUrl);

      let postClickedOk = false;
      for (let uploadAttempt = 0; uploadAttempt < 2; uploadAttempt += 1) {
        this._throwIfItemAborted(item);
        await cdp
          .evaluate(`(() => { try { window.onbeforeunload = null; } catch (_e) {} })()`)
          .catch(() => {});
        // Reset SPA state cleanly between consecutive videos in bulk runs so stale modals/inputs never bleed over
        await cdp.send("Page.navigate", { url: "about:blank" }).catch(() => {});
        await this._sleepAbortable(200, item);
        await cdp
          .send("Page.navigate", { url: uploadUrl })
          .catch(() => {});

        let uploadReady = false;
        for (let step = 0; step < 26; step += 1) {
          await this._sleepAbortable(850, item);
          const stateCheck = await cdp
            .evaluate(
              `(() => {
                const href = String(location.href || '');
                if (/\\/login\\b/i.test(href)) return { loginRequired: true };
                const getDoc = () => {
                  for (const f of Array.from(document.querySelectorAll('iframe'))) {
                    try {
                      if (f.contentDocument && f.contentDocument.querySelector('input[type="file"]')) {
                        return f.contentDocument;
                      }
                    } catch (_e) {}
                  }
                  return document;
                };
                const doc = getDoc();
                const hasCaptcha = Boolean(
                  document.querySelector('[id*="captcha" i], [class*="captcha" i], [class*="secsdk-captcha" i], iframe[src*="captcha" i]') ||
                  doc.querySelector('[id*="captcha" i], [class*="captcha" i], [class*="secsdk-captcha" i]')
                );
                if (hasCaptcha) return { captchaGate: true };
                const fileInp = doc.querySelector('input[type="file"][accept*="video"], input[type="file"]');
                return { ready: Boolean(fileInp), href };
              })()`
            )
            .catch(() => null);

          if (stateCheck?.loginRequired) {
            acc.status = "need_login";
            acc.statusNote = "⚠ Phiên TikTok hết hạn — Hãy Mở Chrome đăng nhập lại hoặc cập nhật Token mới";
            this.saveAccounts();
            throw new Error(
              `Kênh [${acc.handle}] đã hết phiên đăng nhập TikTok — Hãy bấm [🌐 Mở Chrome] hoặc [🔑 Đổi Token] cho kênh này.`
            );
          }
          if (stateCheck?.captchaGate) {
            throw new Error(
              `TikTok yêu cầu xác minh bảo mật trực tiếp trên kênh [${acc.handle}] — Vui lòng bấm [🌐 Mở Chrome] để hoàn tất trên trình duyệt.`
            );
          }
          if (stateCheck?.ready) {
            uploadReady = true;
            break;
          }
        }

        if (!uploadReady) {
          throw new Error("Trang tải lên TikTok Studio phản hồi quá lâu hoặc chưa sẵn sàng.");
        }

        this._throwIfItemAborted(item);
        const fileInputRef = await this._findVideoFileInputNode(cdp);
        if (!fileInputRef || (!fileInputRef.nodeId && !fileInputRef.backendNodeId)) {
          throw new Error("Không tìm thấy ô chọn file Video trên TikTok Studio.");
        }

        item.liveProgressPct = 45;
        item.liveStep = "Đang đẩy file MP4 lên máy chủ TikTok...";
        item.resultNote = `📤 45% · [${slotLabelTag}] Đang tải file Video MP4 lên TikTok...`;
        this.saveSchedule();

        await cdp.send("DOM.setFileInputFiles", {
          ...fileInputRef,
          files: [path.resolve(item.videoPath)],
        });

        let editorReady = false;
        for (let w = 0; w < 56; w += 1) {
          await this._sleepAbortable(1350, item);
          await this._dismissTikTokUploadBlockingOverlays(cdp);

          const st = await cdp
            .evaluate(
              `(() => {
                const getDoc = () => {
                  for (const f of Array.from(document.querySelectorAll('iframe'))) {
                    try {
                      if (
                        f.contentDocument &&
                        (f.contentDocument.querySelector('[data-e2e="post_video_button"]') ||
                          f.contentDocument.querySelector('[contenteditable="true"]'))
                      ) {
                        return f.contentDocument;
                      }
                    } catch (_e) {}
                  }
                  return document;
                };
                const doc = getDoc();
                const hasCaptcha = Boolean(
                  document.querySelector('[id*="captcha" i], [class*="captcha" i], [class*="secsdk-captcha" i]') ||
                  doc.querySelector('[id*="captcha" i], [class*="captcha" i], [class*="secsdk-captcha" i]')
                );
                if (hasCaptcha) return { captchaGate: true };
                const ed = doc.querySelector('[contenteditable="true"]');
                let submitBtn = doc.querySelector('[data-e2e="post_video_button"]');
                if (submitBtn && submitBtn.tagName !== 'BUTTON') {
                  submitBtn = submitBtn.querySelector('button') || submitBtn;
                }
                if (!submitBtn) {
                  const postLabelRe = /^(?:Đăng(?:\\s+ngay|\\s+bài|\\s+video)?|Post(?:\\s+now)?|Publish(?:\\s+now)?|Xuất\\s*bản|Chia\\s*sẻ)$/i;
                  const btns = Array.from(doc.querySelectorAll('button, [role="button"]'));
                  submitBtn = btns.find((b) => {
                    const e2e = String(b.getAttribute('data-e2e') || '').toLowerCase();
                    const dtt = String(b.getAttribute('data-tt') || '');
                    if (e2e === 'save_draft_button' || e2e === 'discard_post_button') return false;
                    if (/Sidebar/i.test(dtt) || b.closest('aside, nav, [data-tt*="Sidebar" i]')) return false;
                    const t = (b.innerText || b.textContent || '').replace(/\\s+/g, ' ').trim();
                    return postLabelRe.test(t);
                  });
                }
                const progText = ((doc.querySelector('[class*="upload-progress" i], [class*="progress-bar" i], [class*="upload-status" i]') || {}).innerText || '');
                const pctMatch = progText.match(/\\b(\\d{1,2})%\\b/);
                const uploading = /Uploading|Đang tải lên/i.test(progText) || Boolean(pctMatch);
                const canSubmit = Boolean(
                  submitBtn &&
                  !submitBtn.disabled &&
                  submitBtn.getAttribute('aria-disabled') !== 'true' &&
                  !/disabled/i.test(String(submitBtn.className || ''))
                );
                return {
                  hasEditor: Boolean(ed),
                  hasSubmitBtn: Boolean(submitBtn),
                  canSubmit,
                  uploading,
                  uploadPct: pctMatch ? Number(pctMatch[1]) : 0,
                };
              })()`
            )
            .catch(() => null);

          if (st?.captchaGate) {
            throw new Error(
              `TikTok hiển thị bảng xác minh trên kênh [${acc.handle}] — Vui lòng bấm [🌐 Mở Chrome] để hoàn tất trực tiếp.`
            );
          }
          if (st?.uploadPct) {
            item.liveProgressPct = Math.min(84, 45 + Math.round(st.uploadPct * 0.39));
            item.liveStep = `Đang tải Video lên TikTok (${st.uploadPct}%)...`;
            item.resultNote = `📤 ${item.liveProgressPct}% · [${slotLabelTag}] Tải lên TikTok (${st.uploadPct}%)...`;
          }
          if (st?.hasEditor && st?.canSubmit && !st?.uploading) {
            editorReady = true;
            break;
          }
        }

        if (!editorReady) {
          throw new Error("Quá thời gian chờ TikTok xử lý xong file Video MP4 (kiểm tra tốc độ mạng/Proxy).");
        }

        this._throwIfItemAborted(item);
        item.liveProgressPct = 88;
        item.liveStep = "Đang điền Caption & Hashtag...";
        item.resultNote = `✍️ 88% · [${slotLabelTag}] Đang điền Caption & Hashtag...`;
        this.saveSchedule();

        await this._dismissTikTokUploadBlockingOverlays(cdp);

        if (item.caption) {
          // On self-heal retry (uploadAttempt === 1), strip @mention triggers so Draft.js never opens mention popovers
          const captionToFill =
            uploadAttempt === 0
              ? item.caption
              : String(item.caption).replace(/@([a-zA-Z0-9._]+)/g, "$1");
          await this._fillTikTokCaptionDraftJsSafe(cdp, captionToFill, item);
        }

        this._throwIfItemAborted(item);
        item.liveProgressPct = 95;
        item.liveStep = "Đang bấm nút Đăng công khai lên TikTok...";
        item.resultNote = `🚀 95% · [${slotLabelTag}] Đang bấm nút Đăng lên kênh ${acc.handle}...`;
        this.saveSchedule();

        const clickOutcome = await this._waitAndClickTikTokPostButton(cdp, item, acc, slotLabelTag);
        if (clickOutcome?.ok) {
          postClickedOk = true;
          break;
        }
        if (clickOutcome?.errorBoundaryCrashed && uploadAttempt === 0) {
          this.log(
            `🔄 [${slotLabelTag}] Phát hiện trang TikTok Studio báo lỗi tạm thời khi điền mô tả — Tự động nạp lại & đăng tiếp video "${item.videoTitle}"...`,
            "warn",
            { action: "tiktok_editor_self_heal", accountId: acc.id, handle: acc.handle }
          );
          continue;
        }
        break;
      }

      if (!postClickedOk) {
        throw new Error("Không bấm được nút Đăng trên TikTok Studio.");
      }

      const cleanHandle = String(acc.handle || "").replace(/^@+/, "");
      const defaultPostUrl =
        cleanHandle &&
        !/^(?:kenh_tiktok|tiktok_channel|tiktok_token|tiktok_qr|tiktok_chrome)_\d+$/i.test(cleanHandle)
          ? `https://www.tiktok.com/@${cleanHandle}`
          : "https://www.tiktok.com/tiktokstudio/content";

      const ledgerKey = this._makeLedgerKey(acc.id, item.videoPath);
      this.postedLedger[ledgerKey] = {
        accountId: acc.id,
        handle: acc.handle,
        videoPath: item.videoPath,
        videoTitle: item.videoTitle,
        postedAt: Date.now(),
        scheduledFor: `${item.scheduledYmd} ${item.scheduledHm}`,
        postUrl: defaultPostUrl,
      };
      this.saveLedger();

      item.status = "posted";
      item.liveProgressPct = 100;
      item.liveStep = "Hoàn tất 100%";
      item.error = "";
      item.completedAt = Date.now();
      item.postUrl = item.postUrl || defaultPostUrl;
      item.resultNote = `✅ Đã đăng ngầm lên kênh ${acc.handle} (${slotLabelTag})`;

      // Automatically delete the posted video file from the folder when enabled!
      this._deletePostedVideoAfterSuccess(item);

      acc.postedCount = Number(acc.postedCount || 0) + 1;
      acc.lastPostedAt = item.completedAt;
      acc.lastPostTitle = item.videoTitle;
      acc.lastPostUrl = item.postUrl;
      this.saveAccounts();
      this.saveSchedule();

      // Trigger non-blocking profile stats & latest video sync right after posting!
      this._syncSingleAccountProfileHttp(acc, { timeoutMs: 5500 })
        .then(() => {
          this.saveAccounts();
          this.saveSchedule();
        })
        .catch(() => {});

      this.log(`${item.resultNote}: "${item.videoTitle}"`, "info", {
        action: "post_published",
        accountId: acc.id,
        handle: acc.handle,
        videoTitle: item.videoTitle,
        postUrl: item.postUrl,
      });
      return item;
    } catch (err) {
      if (err?.isCancelled || this._isItemCancelled(item.id)) {
        item.status = "pending";
        item.liveProgressPct = 0;
        item.liveStep = "";
        item.error = "";
        item.resultNote = "⏹ Đã huỷ tải lên — Giữ nguyên video & hàng chờ";
        this.saveSchedule();
        return item;
      }
      item.status = "error";
      item.liveProgressPct = 0;
      item.liveStep = "";
      item.error = err.message || "Lỗi không xác định khi tải video lên TikTok.";
      item.resultNote = `❌ ${item.error}`;
      this.saveSchedule();
      this.log(`❌ Lỗi đăng kênh [${acc?.handle || ""}]: ${item.error}`, "warn", {
        action: "post_failed",
        accountId: acc?.id || "",
        handle: acc?.handle || "",
        videoTitle: item.videoTitle,
      });
      return item;
    } finally {
      this._activeItemAbortMap.delete(item.id);
      this._cancelledItemIds.delete(item.id);
      if (cdp) await cdp.close().catch(() => {});
      if (openedEphemeral && !keepBrowserAlive) {
        await this._closeAccountBrowser(acc.id).catch(() => {});
      }
    }
  }

  async runScheduleBatch({ ids = [], forcePostNow = false, fromAutoDaemon = false } = {}) {
    if (this._workerInFlight) {
      return {
        ok: false,
        busy: true,
        error: "Hệ thống đang chạy tiến trình đăng ngầm TikTok, vui lòng theo dõi Báo cáo thời gian thực...",
      };
    }
    if (!fromAutoDaemon) {
      // Explicit user action clears previous pause/cancel flags so manual run executes cleanly
      this._paused = false;
      this._batchCancelRequested = false;
      this._cancelledItemIds.clear();
    } else if (this._paused) {
      return { ok: false, paused: true, processedCount: 0, successCount: 0, failedCount: 0 };
    }

    const idSet = Array.isArray(ids) && ids.length ? new Set(ids) : null;
    const rawTargets = this.schedule.filter((item) => {
      if (idSet) return idSet.has(item.id) && item.status !== "running";
      return item.status === "pending" || item.status === "error";
    });

    if (!rawTargets.length) {
      throw new Error("Không có video nào đang chờ trong danh sách để đăng ngầm.");
    }

    // Round-robin interleave targets across distinct `accountId`s so `maxConcurrency` parallel workers
    // immediately open N separate isolated Chrome profiles in parallel (1 Profile = 1 Ních, zero waiting)!
    const bucketsByAcc = new Map();
    for (const item of rawTargets) {
      const k = item.accountId || "__no_acc__";
      if (!bucketsByAcc.has(k)) bucketsByAcc.set(k, []);
      bucketsByAcc.get(k).push(item);
    }
    const targets = [];
    const remainingPerAcc = new Map();
    for (const [k, list] of bucketsByAcc.entries()) {
      remainingPerAcc.set(k, list.length);
    }
    let addedInPass = true;
    let roundIdx = 0;
    while (addedInPass) {
      addedInPass = false;
      for (const list of bucketsByAcc.values()) {
        if (roundIdx < list.length) {
          targets.push(list[roundIdx]);
          addedInPass = true;
        }
      }
      roundIdx += 1;
    }

    this._workerInFlight = true;
    if (!fromAutoDaemon) {
      this._batchCancelRequested = false;
    }
    const concurrency = Math.max(1, Math.min(6, Number(this.config.maxConcurrency) || 3));
    const breatherMs = Math.max(0, Number(this._interUploadBreatherMs ?? 1200));
    let cursor = 0;
    let okCount = 0;
    let errCount = 0;
    let skippedOrPausedCount = 0;

    // Each TikTok account runs inside its own per-account mutex & isolated Chrome profile (`1 Profile = 1 Ních`)
    const ephemeralAccountsOpened = new Set();
    const perAccountLocks = new Map();
    const runWithAccountLock = async (item) => {
      const accKey = item.accountId || "__no_acc__";
      const prev = perAccountLocks.get(accKey) || Promise.resolve();
      const doForceNow = forcePostNow || item.publishMode === "immediate_post" || item.scheduleMode === "post_now";
      const next = prev.then(async () => {
        if (this._paused || this._batchCancelRequested) {
          return item;
        }
        const leftAfterThis = Math.max(0, (remainingPerAcc.get(accKey) || 1) - 1);
        remainingPerAcc.set(accKey, leftAfterThis);
        const out = await this.executeSingleScheduleItem(item, {
          forcePostNow: doForceNow,
          fromAutoDaemon,
          keepBrowserAlive: leftAfterThis > 0,
          onEphemeralOpened: (openedAccId) => ephemeralAccountsOpened.add(openedAccId),
        });
        if (leftAfterThis > 0 && breatherMs > 0 && !this._paused && !this._batchCancelRequested) {
          await this._sleepAbortable(breatherMs).catch(() => {});
        } else if (leftAfterThis === 0 && !this.config.showChromeOnUpload && ephemeralAccountsOpened.has(item.accountId)) {
          ephemeralAccountsOpened.delete(item.accountId);
          await this._closeAccountBrowser(item.accountId).catch(() => {});
        }
        return out;
      });
      perAccountLocks.set(
        accKey,
        next.catch(() => {})
      );
      return next;
    };

    try {
      const worker = async () => {
        while (true) {
          if (this._paused || this._batchCancelRequested) break;
          const i = cursor;
          cursor += 1;
          if (i >= targets.length) break;
          const out = await runWithAccountLock(targets[i]);
          if (out.status === "posted" || out.status === "scheduled_tiktok") okCount += 1;
          else if (out.status === "error") errCount += 1;
          else skippedOrPausedCount += 1;
        }
      };

      await Promise.all(
        Array.from({ length: Math.min(concurrency, targets.length) }, () => worker())
      );
    } finally {
      this._workerInFlight = false;
      this._batchCancelRequested = false;
      if (!this.config.showChromeOnUpload) {
        for (const accId of ephemeralAccountsOpened) {
          await this._closeAccountBrowser(accId).catch(() => {});
        }
      }
    }

    return {
      ok: true,
      processedCount: okCount + errCount,
      successCount: okCount,
      failedCount: errCount,
      skippedOrPausedCount,
      paused: Boolean(this._paused),
      schedule: this.schedule,
      accounts: this.listAccountsPublic(),
      report: this.getRealtimeReport(),
    };
  }

  // ==================== REAL-TIME RESULT REPORTING ENGINE ====================
  getRealtimeReport() {
    const now = Date.now();
    const todayYmd = formatLocalYmd(new Date(now));
    const accounts = this.listAccountsPublic();

    const activeUploads = this.schedule
      .filter((s) => s.status === "running")
      .map((s) => ({
        id: s.id,
        accountId: s.accountId,
        handle: s.handle,
        accountName: s.accountName,
        videoTitle: s.videoTitle,
        videoFilename: s.videoFilename,
        scheduledYmd: s.scheduledYmd,
        scheduledHm: s.scheduledHm,
        progressPct: Number(s.liveProgressPct || 15),
        stepText: s.liveStep || s.resultNote || "Đang tải lên...",
        elapsedSec: s.startedAt ? Math.max(1, Math.round((now - s.startedAt) / 1000)) : 1,
      }));

    const pendingItems = this.schedule
      .filter((s) => s.status === "pending")
      .sort((a, b) => (a.scheduledAtMs || 0) - (b.scheduledAtMs || 0));
    const nextUpcoming = pendingItems[0]
      ? {
          id: pendingItems[0].id,
          handle: pendingItems[0].handle,
          accountName: pendingItems[0].accountName,
          videoTitle: pendingItems[0].videoTitle,
          scheduledYmd: pendingItems[0].scheduledYmd,
          scheduledHm: pendingItems[0].scheduledHm,
          scheduledAtMs: pendingItems[0].scheduledAtMs,
          countdownSec: Math.max(0, Math.round(((pendingItems[0].scheduledAtMs || now) - now) / 1000)),
        }
      : null;

    const postedItems = this.schedule.filter((s) => s.status === "posted");
    const scheduledTikTokItems = this.schedule.filter((s) => s.status === "scheduled_tiktok");
    const completedAll = this.schedule.filter(
      (s) => s.status === "posted" || s.status === "scheduled_tiktok"
    );
    const failedItems = this.schedule.filter((s) => s.status === "error");

    const postedTodayCount = completedAll.filter((s) => {
      if (s.completedAt) return formatLocalYmd(new Date(s.completedAt)) === todayYmd;
      return s.scheduledYmd === todayYmd;
    }).length;

    const totalFinishedAttempts = completedAll.length + failedItems.length;
    const successRatePct =
      totalFinishedAttempts > 0 ? Math.round((completedAll.length / totalFinishedAttempts) * 100) : 100;

    let totalFollowers = 0;
    let totalFollowing = 0;
    let totalHearts = 0;
    let totalChannelVideos = 0;
    let totalRecentViews = 0;
    let lastSyncedAt = 0;

    for (const a of accounts) {
      totalFollowers += Number(a.profileStats?.followerCount || 0);
      totalFollowing += Number(a.profileStats?.followingCount || 0);
      totalHearts += Number(a.profileStats?.heartCount || 0);
      totalChannelVideos += Number(a.profileStats?.videoCount || 0);
      totalRecentViews += Number(a.profileStats?.totalRecentViews || 0);
      if (a.lastSyncedAt > lastSyncedAt) lastSyncedAt = a.lastSyncedAt;
    }

    let trackedPostViews = 0;
    let trackedPostLikes = 0;
    let trackedPostComments = 0;
    for (const s of completedAll) {
      if (s.liveMetrics) {
        trackedPostViews += Number(s.liveMetrics.playCount || 0);
        trackedPostLikes += Number(s.liveMetrics.diggCount || 0);
        trackedPostComments += Number(s.liveMetrics.commentCount || 0);
      }
    }

    const postedHistory = this.schedule
      .filter((s) => s.status === "posted" || s.status === "scheduled_tiktok" || s.status === "running" || s.status === "error")
      .slice()
      .sort((a, b) => (b.completedAt || b.startedAt || b.createdAt || 0) - (a.completedAt || a.startedAt || a.createdAt || 0))
      .slice(0, 150)
      .map((s) => ({
        id: s.id,
        accountId: s.accountId,
        accountName: s.accountName,
        handle: s.handle,
        videoTitle: s.videoTitle,
        videoFilename: s.videoFilename,
        previewUrl: s.previewUrl || "",
        caption: s.caption || "",
        scheduledYmd: s.scheduledYmd,
        scheduledHm: s.scheduledHm,
        slotLabel: s.slotLabel || "",
        isCustomSchedule: Boolean(s.isCustomSchedule),
        publishMode: s.publishMode,
        status: s.status,
        resultNote: s.resultNote || "",
        error: s.error || "",
        completedAt: s.completedAt || 0,
        postUrl:
          s.postUrl ||
          `https://www.tiktok.com/@${String(s.handle || "").replace(/^@+/, "")}`,
        liveMetrics: s.liveMetrics || null,
        liveProgressPct: s.liveProgressPct || 0,
        videoDeletedAfterPost: Boolean(s.videoDeletedAfterPost),
      }));

    return {
      serverTimeMs: now,
      todayYmd,
      daemonRunning: Boolean(this._daemonRunning),
      workerBusy: Boolean(this._workerInFlight),
      paused: Boolean(this._paused),
      summary: {
        totalAccounts: accounts.length,
        liveAccounts: accounts.filter((a) => a.status === "live").length,
        needLoginAccounts: accounts.filter((a) => a.status !== "live").length,
        chromeAccounts: accounts.filter((a) => a.authMethod !== "token").length,
        tokenAccounts: accounts.filter((a) => a.authMethod === "token").length,
        activeUploadCount: activeUploads.length,
        postedTodayCount,
        postedDirectCount: postedItems.length,
        scheduledOnTikTokCount: scheduledTikTokItems.length,
        totalCompletedCount: completedAll.length,
        pendingQueueCount: pendingItems.length,
        failedCount: failedItems.length,
        successRatePct,
      },
      fleetStats: {
        totalFollowers,
        totalFollowing,
        totalHearts,
        totalChannelVideos,
        totalViews: Math.max(totalRecentViews, trackedPostViews),
        trackedPostViews,
        trackedPostLikes,
        trackedPostComments,
        lastSyncedAt,
      },
      activeUploads,
      nextUpcoming,
      postedHistory,
      accountsOverview: accounts,
      activityFeed: this.activityFeed.slice(0, 80),
    };
  }

  // ==================== BULK DIRECT HEADLESS BACKGROUND POSTER & 24/7 EXACT-HOUR DAEMON (v2.4.8) ====================
  /**
   * Mode 1 (`⚡ Đăng Ngầm Hàng Loạt Ngay`):
   * Runs multiple independent TikTok accounts in parallel hidden headless Chrome profiles (`1 Profile = 1 Ních`),
   * posting up to `videosPerAccount` videos per account (`0` = all unposted videos in folder),
   * either back-to-back immediately (`postIntervalMinutes === 0`) or spacing follow-up videos by `postIntervalMinutes`.
   */
  async startBulkDirectPostNow({
    config = null,
    accountIds = null,
    videosPerAccount = null,
    postIntervalMinutes = null,
    runAsync = true,
  } = {}) {
    if (config && typeof config === "object") {
      this.saveConfig(config);
    }
    if (!this.accounts.length) {
      throw new Error(
        "Chưa có ních TikTok nào! Vui lòng đăng nhập ních bằng [🌐 Mở Chrome] hoặc [🔑 Nhập Token] trước."
      );
    }
    if (this._workerInFlight) {
      throw new Error(
        "Hệ thống đang chạy tiến trình đăng ngầm hàng loạt — Vui lòng xem Báo cáo thời gian thực hoặc bấm [⏹ Huỷ Chạy] trước."
      );
    }

    const reqIds = Array.isArray(accountIds) && accountIds.length ? new Set(accountIds) : null;
    let targetAccounts = reqIds
      ? this.accounts.filter((a) => reqIds.has(a.id))
      : this.accounts.filter((a) => a.status === "live" || hasValidTikTokAuthCookies(a.cookies));
    if (!targetAccounts.length) {
      targetAccounts = [...this.accounts];
    }

    const rawVpa =
      videosPerAccount !== null && videosPerAccount !== undefined
        ? Number(videosPerAccount)
        : Number(this.config.bulkVideosPerAccount ?? 1);
    const maxPerAcc = rawVpa === 0 ? 100 : Math.max(1, Math.min(100, rawVpa || 1));
    const intervalMin = Math.max(
      0,
      Math.min(720, Number(postIntervalMinutes ?? this.config.postIntervalMinutes ?? 0))
    );
    const exclusiveFiles = this.config.autoDeletePostedVideo !== false;

    const nowMs = Date.now();
    const claimedInRun = new Set();
    const sourcePoolCache = new Map();
    const sourceCursorCache = new Map();

    const pickFreshVideoForAccount = (srcId, accId) => {
      if (!sourcePoolCache.has(srcId)) {
        const allVids = this.collectVideosFromSource(srcId);
        sourcePoolCache.set(srcId, allVids);
        sourceCursorCache.set(srcId, 0);
      }
      const pool = sourcePoolCache.get(srcId);
      let cur = sourceCursorCache.get(srcId) || 0;
      while (cur < pool.length) {
        const cand = pool[cur];
        cur += 1;
        if (!cand || !cand.fullPath || !fs.existsSync(cand.fullPath)) continue;
        const norm = path.resolve(cand.fullPath).toLowerCase();
        if (claimedInRun.has(norm)) continue;
        if (this.isVideoUsedOnAccount(accId, cand.fullPath)) continue;
        if (exclusiveFiles && this.isVideoClaimedGlobally(cand.fullPath)) continue;
        claimedInRun.add(norm);
        sourceCursorCache.set(srcId, cur);
        return cand;
      }
      sourceCursorCache.set(srcId, cur);
      return null;
    };

    const immediateIds = [];
    const spacedIds = [];

    for (let accIdx = 0; accIdx < targetAccounts.length; accIdx += 1) {
      const acc = targetAccounts[accIdx];
      const accItems = [];

      // 1. Reuse existing pending / retryable error rows already queued for this specific account
      const existingAccRows = this.schedule
        .filter(
          (s) =>
            s &&
            s.accountId === acc.id &&
            (s.status === "pending" || s.status === "error") &&
            s.videoPath &&
            fs.existsSync(s.videoPath)
        )
        .sort((a, b) => (a.scheduledAtMs || 0) - (b.scheduledAtMs || 0));

      for (const row of existingAccRows) {
        if (accItems.length >= maxPerAcc) break;
        const norm = path.resolve(row.videoPath).toLowerCase();
        if (exclusiveFiles && claimedInRun.has(norm)) continue;
        claimedInRun.add(norm);
        accItems.push(row);
      }

      // 2. Pull additional unclaimed videos from this account's folder/source if needed
      const srcId = acc.videoSource || this.config.defaultVideoSource || "tool_output_all";
      while (accItems.length < maxPerAcc) {
        const vid = pickFreshVideoForAccount(srcId, acc.id);
        if (!vid) break;
        const newRow = {
          id: `ttbulk_${Date.now()}_${accIdx}_${accItems.length}_${crypto.randomBytes(2).toString("hex")}`,
          accountId: acc.id,
          accountName: acc.name,
          handle: acc.handle,
          sourceId: srcId,
          isCustomSchedule: false,
          scheduleMode: "post_now",
          autoDeleteAfterPost: this.config.autoDeletePostedVideo !== false,
          videoPath: vid.fullPath,
          videoFilename: vid.filename,
          videoTitle: vid.title,
          previewUrl: vid.previewUrl || "",
          caption: this.buildCaptionForVideo(vid, acc, { index: accItems.length + 1 }),
          scheduledYmd: formatLocalYmd(new Date(nowMs)),
          scheduledHm: formatLocalHm(new Date(nowMs)),
          scheduledAtMs: nowMs,
          slotIndex: accItems.length,
          slotLabel: `⚡ Đăng ngầm ngay (🔒 Profile #${acc.profileSlotIndex || 1})`,
          publishMode: "immediate_post",
          status: "pending",
          liveProgressPct: 0,
          liveStep: "",
          postUrl: "",
          liveMetrics: null,
          error: "",
          resultNote: "🚀 Đang xếp hàng mở Chrome ẩn đăng ngay...",
          createdAt: nowMs,
        };
        this.schedule.push(newRow);
        accItems.push(newRow);
      }

      // 3. Stamp immediate vs spaced timestamps across this account's batch
      for (let j = 0; j < accItems.length; j += 1) {
        const item = accItems[j];
        item.status = "pending";
        item.error = "";
        item.liveProgressPct = 0;
        item.liveStep = "";
        if (j === 0 || intervalMin <= 0) {
          const ts = nowMs + j * 1000;
          const dt = new Date(ts);
          item.publishMode = "immediate_post";
          item.scheduleMode = "post_now";
          item.scheduledAtMs = ts;
          item.scheduledYmd = formatLocalYmd(dt);
          item.scheduledHm = formatLocalHm(dt);
          item.slotLabel = `⚡ Đăng ngầm hàng loạt #${j + 1} (🔒 Profile #${acc.profileSlotIndex || 1})`;
          item.resultNote = `🚀 Đang mở Chrome ẩn (🔒 Profile #${acc.profileSlotIndex || 1}) đăng ngay...`;
          immediateIds.push(item.id);
        } else {
          const dueTs = nowMs + j * intervalMin * 60 * 1000;
          const dt = new Date(dueTs);
          item.publishMode = "rolling_auto_daemon";
          item.scheduleMode = "interval_sequence";
          item.scheduledAtMs = dueTs;
          item.scheduledYmd = formatLocalYmd(dt);
          item.scheduledHm = formatLocalHm(dt);
          item.slotLabel = `⏱️ Đăng ngầm đợt #${j + 1} (cách ${j * intervalMin} phút)`;
          item.resultNote = `⏰ Đợi đến ${item.scheduledHm} tự mở Chrome ẩn đăng tiếp`;
          spacedIds.push(item.id);
        }
      }
    }

    if (immediateIds.length === 0 && spacedIds.length === 0) {
      throw new Error(
        "Không còn file Video mới nào chưa đăng trong thư mục đã chọn! Hãy thêm Video mới hoặc chọn thư mục Video khác."
      );
    }

    this.schedule.sort((a, b) => (a.scheduledAtMs || 0) - (b.scheduledAtMs || 0));
    this.saveSchedule();

    this.log(
      `🚀 Bắt đầu Đăng Ngầm Hàng Loạt cho ${targetAccounts.length} ních TikTok độc lập (Đăng ngay ${
        immediateIds.length
      } video · ${
        spacedIds.length > 0 ? `Hẹn cách phút ${spacedIds.length} video tiếp theo · ` : ""
      }Chạy song song tối đa ${this.config.maxConcurrency} Profile Chrome ẩn)!`,
      "info",
      { action: "bulk_direct_post_start" }
    );

    if (spacedIds.length > 0) {
      this.startDaemon({ immediateBulkPush: false });
    }

    if (immediateIds.length > 0) {
      if (runAsync) {
        this.runScheduleBatch({
          ids: immediateIds,
          forcePostNow: true,
          fromAutoDaemon: false,
        }).catch(() => {});
      } else {
        await this.runScheduleBatch({
          ids: immediateIds,
          forcePostNow: true,
          fromAutoDaemon: false,
        });
      }
    }

    return {
      ok: true,
      targetAccountCount: targetAccounts.length,
      immediateCount: immediateIds.length,
      spacedCount: spacedIds.length,
      totalQueuedCount: immediateIds.length + spacedIds.length,
      immediateIds,
      spacedIds,
      daemon: this.getDaemonStatus(),
      config: this.config,
      schedule: this.schedule.slice(0, 400),
      accounts: this.listAccountsPublic(),
      report: this.getRealtimeReport(),
    };
  }

  /**
   * Mode 2 (`⏰ Treo Tool Tự Đợi Đến Khung Giờ Rồi Mở Chrome Ẩn Đăng Thẳng Công Khai`):
   * Prepares the Golden-Hour queue (`rolling_auto_daemon`) and starts the background exact-hour daemon.
   * Never uses TikTok Studio's broken web "Lên lịch" button — waits quietly until `scheduledAtMs` and posts directly!
   */
  async startBulkAutoScheduleSetup({ config = null, runAsync = true } = {}) {
    if (config && typeof config === "object") {
      this.saveConfig(config);
    }
    if (!this.accounts.length) {
      throw new Error(
        "Chưa có ních TikTok nào! Vui lòng đăng nhập ních bằng [🌐 Mở Chrome] hoặc [🔑 Nhập Token] trước."
      );
    }

    const nowMs = Date.now();
    for (const s of this.schedule) {
      if (!s) continue;
      if (s.publishMode === "native_tiktok_schedule") {
        s.publishMode = "rolling_auto_daemon";
      }
      if (s.status === "error" && s.videoPath && fs.existsSync(s.videoPath)) {
        s.status = "pending";
        s.error = "";
        s.resultNote = `⏰ Treo Tool đợi đúng ${s.scheduledYmd} · ${s.scheduledHm} tự mở Chrome ẩn đăng thẳng`;
      }
    }

    const genOut = this.generateGoldenHourSchedule();
    this.saveSchedule();

    const daemon = this.startDaemon({ immediateBulkPush: true });

    const bulkCap = Number(this.config.bulkScheduleLimit) > 0 ? Number(this.config.bulkScheduleLimit) : 120;
    const dueNowIds = this.schedule
      .filter((item) => {
        if (item.status !== "pending") return false;
        if (item.publishMode === "immediate_post" || item.scheduleMode === "post_now") return true;
        return nowMs >= item.scheduledAtMs - 60 * 1000 && nowMs <= item.scheduledAtMs + 6 * 3600 * 1000;
      })
      .slice(0, bulkCap)
      .map((item) => item.id);

    if (!runAsync && dueNowIds.length > 0 && !this._workerInFlight) {
      await this.runScheduleBatch({ ids: dueNowIds, forcePostNow: true, fromAutoDaemon: false });
    }

    const waitingCount = this.schedule.filter((s) => s && s.status === "pending").length;

    return {
      ok: true,
      addedCount: Number(genOut?.addedCount || 0),
      queuedBulkCount: waitingCount,
      dueNowCount: dueNowIds.length,
      daemon,
      config: this.config,
      schedule: this.schedule.slice(0, 400),
      accounts: this.listAccountsPublic(),
      report: this.getRealtimeReport(),
    };
  }

  startDaemon({ immediateBulkPush = false } = {}) {
    this._paused = false;
    this._batchCancelRequested = false;
    if (this._daemonTimer) {
      this._daemonRunning = true;
      if (immediateBulkPush && typeof this._triggerDaemonTick === "function") {
        setTimeout(() => this._triggerDaemonTick().catch(() => {}), 300);
      }
      return this.getDaemonStatus();
    }
    this._daemonRunning = true;
    this.log(
      `⏰ Đã BẬT chế độ Treo Tool Tự Đợi Đến Khung Giờ Rồi Đăng Ngầm Công Khai (${this.config.videosPerDay} video/ngày · Khung giờ: ${this.config.goldenHours.join(
        " · "
      )} · 1 Profile = 1 Ních)!`,
      "info",
      { action: "daemon_start" }
    );

    const tick = async () => {
      if (!this._daemonRunning || this._paused || this._workerInFlight) return;
      try {
        if (this.config.autoRefillDaily && this.accounts.length > 0) {
          this.generateGoldenHourSchedule();
        }

        const now = Date.now();
        const maxPerTick =
          Number(this.config.bulkScheduleLimit) > 0
            ? Math.max(1, Math.min(200, Number(this.config.bulkScheduleLimit)))
            : 120;

        const dueIds = this.schedule
          .filter((item) => {
            if (item.status !== "pending") return false;
            if (item.publishMode === "immediate_post" || item.scheduleMode === "post_now") {
              return true;
            }
            return now >= item.scheduledAtMs - 60 * 1000 && now <= item.scheduledAtMs + 6 * 3600 * 1000;
          })
          .slice(0, maxPerTick)
          .map((item) => item.id);

        if (dueIds.length > 0 && !this._paused) {
          await this.runScheduleBatch({
            ids: dueIds,
            forcePostNow: true,
            fromAutoDaemon: true,
          });
        }
      } catch (_e) {}
    };

    this._triggerDaemonTick = tick;
    setTimeout(() => tick().catch(() => {}), immediateBulkPush ? 350 : 1200);
    this._daemonTimer = setInterval(() => tick().catch(() => {}), 20000);
    if (typeof this._daemonTimer.unref === "function") {
      this._daemonTimer.unref();
    }
    return this.getDaemonStatus();
  }

  stopDaemon() {
    const wasRunning = this._daemonRunning;
    this._daemonRunning = false;
    this._triggerDaemonTick = null;
    if (this._daemonTimer) {
      clearInterval(this._daemonTimer);
      this._daemonTimer = null;
    }
    if (wasRunning) {
      this.log("⏹ Đã TẮT chế độ treo Tool canh giờ đăng ngầm TikTok.", "info", {
        action: "daemon_stop",
      });
    }
    return this.getDaemonStatus();
  }

  getDaemonStatus() {
    return {
      running: Boolean(this._daemonRunning),
      busy: Boolean(this._workerInFlight),
      paused: Boolean(this._paused),
    };
  }

  async shutdown() {
    if (this._workerInFlight || this._activeItemAbortMap.size > 0) {
      await this.cancelExecution({ stopDaemon: true }).catch(() => {});
    }
    this.stopDaemon();
    for (const id of [...this._activeBrowsers.keys()]) {
      await this._closeAccountBrowser(id).catch(() => {});
    }
    await this.proxyManager.closeAll().catch(() => {});
  }

  getFullState() {
    const report = this.getRealtimeReport();
    return {
      ok: true,
      daemon: this.getDaemonStatus(),
      config: this.config,
      goldenPresets: Object.values(TIKTOK_GOLDEN_HOUR_PRESETS),
      videoSources: this.listAvailableVideoSources(),
      accounts: report.accountsOverview,
      schedule: this.schedule.slice(0, 400),
      report,
      stats: {
        totalAccounts: report.summary.totalAccounts,
        liveAccounts: report.summary.liveAccounts,
        totalSchedule: this.schedule.length,
        pendingCount: report.summary.pendingQueueCount,
        runningCount: report.summary.activeUploadCount,
        completedCount: report.summary.totalCompletedCount,
        postedTodayCount: report.summary.postedTodayCount,
        errorCount: report.summary.failedCount,
        successRatePct: report.summary.successRatePct,
      },
    };
  }
}

module.exports = {
  TIKTOK_GOLDEN_HOUR_PRESETS,
  SLOT_PERIOD_LABELS,
  normalizeHmString,
  snapMinutesToFive,
  extractBareTikTokToken,
  extractTikTokUidFromCookies,
  extractSessionIdFromCookies,
  maskTokenPreview,
  parseTikTokCookiesInput,
  parseTikTokBulkAccountLines,
  parseTikTokHydrationHtml,
  hasValidTikTokAuthCookies,
  TikTokChannelBuilder,
};
