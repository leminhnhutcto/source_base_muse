"use strict";

const crypto = require("crypto");

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

let _cachedServerClockOffsetMs = 0;
let _cachedServerClockSyncedAt = 0;

/**
 * Extracts and normalizes a Base32 TOTP secret from raw user input:
 * - Supports `otpauth://totp/...?secret=XXXX...` URIs
 * - Supports `https://2fa.live/...` pasted URLs containing a secret
 * - Strips spaces, hyphens, and `=` padding
 */
function normalizeBase32Secret(rawSecret) {
  let s = String(rawSecret || "").trim();
  if (!s) return "";

  if (/^otpauth:\/\//i.test(s)) {
    try {
      const u = new URL(s);
      const sec = u.searchParams.get("secret");
      if (sec) s = sec;
    } catch (_e) {
      const m = s.match(/[?&]secret=([^&]+)/i);
      if (m && m[1]) s = decodeURIComponent(m[1]);
    }
  } else if (/2fa\.live\/tok\//i.test(s)) {
    const m = s.match(/2fa\.live\/tok\/([A-Za-z2-7\s\-=]+)/i);
    if (m && m[1]) s = m[1];
  }

  const cleaned = s.replace(/[\s\-=]+/g, "").toUpperCase();
  if (!cleaned) return "";
  if (/^[A-Z2-7]{8,}$/.test(cleaned)) {
    return cleaned;
  }
  return "";
}

function decodeBase32(base32Str) {
  const clean = normalizeBase32Secret(base32Str);
  if (!clean) return Buffer.alloc(0);

  let bits = 0;
  let value = 0;
  const bytes = [];

  for (let i = 0; i < clean.length; i += 1) {
    const idx = BASE32_ALPHABET.indexOf(clean[i]);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }

  return Buffer.from(bytes);
}

/**
 * Generates a 6-digit RFC 6238 TOTP code (SHA-1, 30-second window) from a 2FA secret,
 * or returns a direct 6-8 digit code if the user pasted a one-time backup/OTP code.
 */
function generateTotpCode(rawSecret, timestampMs = Date.now(), stepSec = 30, digits = 6) {
  const trimmed = String(rawSecret || "").trim();
  if (!trimmed) {
    return { ok: false, code: "", remainingSec: 0, error: "Thiếu mã khóa 2FA" };
  }

  const digitsOnly = trimmed.replace(/\s+/g, "");
  if (/^\d{6,8}$/.test(digitsOnly)) {
    return {
      ok: true,
      code: digitsOnly,
      remainingSec: stepSec,
      isStaticCode: true,
      source: "static",
    };
  }

  const keyBuf = decodeBase32(trimmed);
  if (!keyBuf.length) {
    return {
      ok: false,
      code: "",
      remainingSec: 0,
      error: "Định dạng khóa 2FA (Base32) không hợp lệ",
    };
  }

  const nowSec = Math.floor(Number(timestampMs || Date.now()) / 1000);
  const counter = Math.floor(nowSec / stepSec);
  const remainingSec = stepSec - (nowSec % stepSec);

  const counterBuf = Buffer.alloc(8);
  let tmp = counter;
  for (let i = 7; i >= 0; i -= 1) {
    counterBuf[i] = tmp & 0xff;
    tmp = Math.floor(tmp / 256);
  }

  const hmac = crypto.createHmac("sha1", keyBuf).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);

  const mod = 10 ** digits;
  const code = String(binary % mod).padStart(digits, "0");

  return {
    ok: true,
    code,
    remainingSec,
    isStaticCode: false,
    source: "local_totp",
  };
}

async function syncServerClockOffsetMs() {
  if (Date.now() - _cachedServerClockSyncedAt < 5 * 60 * 1000) {
    return _cachedServerClockOffsetMs;
  }
  try {
    const r = await fetch("https://cloudflare.com/cdn-cgi/trace", {
      headers: { "User-Agent": "Mozilla/5.0" },
      cache: "no-store",
      signal: AbortSignal.timeout(3500),
    });
    if (r.ok) {
      const txt = await r.text();
      const m = txt.match(/(?:^|\n)ts=([0-9]+(?:\.[0-9]+)?)/);
      if (m && m[1]) {
        const serverMs = Math.round(parseFloat(m[1]) * 1000);
        if (Number.isFinite(serverMs) && serverMs > 1700000000000) {
          _cachedServerClockOffsetMs = serverMs - Date.now();
          _cachedServerClockSyncedAt = Date.now();
        }
      }
    }
  } catch (_err) {
    // keep previous offset
  }
  return _cachedServerClockOffsetMs;
}

/**
 * Fetches live 6-digit 2FA token directly from `https://2fa.live/tok/<SECRET>`
 * (immune to local PC clock drift and 100% consistent with 2fa.live).
 */
async function fetchTotpFrom2faLive(rawSecret, timeoutMs = 4800) {
  const cleanSecret = normalizeBase32Secret(rawSecret);
  if (!cleanSecret) {
    return { ok: false, code: "", error: "Khóa 2FA không hợp lệ" };
  }
  try {
    const res = await fetch(`https://2fa.live/tok/${encodeURIComponent(cleanSecret)}`, {
      method: "GET",
      cache: "no-store",
      headers: {
        Accept: "application/json, text/plain, */*",
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        Referer: "https://2fa.live/",
      },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) {
      return { ok: false, code: "", error: `2fa.live HTTP ${res.status}` };
    }
    const rawTxt = (await res.text()).trim();
    let token = "";
    try {
      const parsed = JSON.parse(rawTxt);
      token = String(parsed?.token || "").replace(/\s+/g, "").trim();
    } catch (_e) {
      const m = rawTxt.match(/\b(\d{6,8})\b/);
      if (m) token = m[1];
    }
    if (!/^\d{6,8}$/.test(token)) {
      return { ok: false, code: "", error: "2fa.live không trả về mã 6 số hợp lệ" };
    }
    const nowSec = Math.floor((Date.now() + _cachedServerClockOffsetMs) / 1000);
    const remainingSec = 30 - (nowSec % 30);
    return {
      ok: true,
      code: token,
      remainingSec,
      isStaticCode: false,
      source: "2fa.live",
    };
  } catch (err) {
    return { ok: false, code: "", error: err?.message || "Lỗi kết nối 2fa.live" };
  }
}

/**
 * Primary 2FA resolver used by Bulk Auto-Login:
 * 1. Fetches live 6-digit code from `https://2fa.live/tok/<SECRET>` (automatically waiting if <= 3s remain in cycle).
 * 2. Falls back to NTP-synced RFC 6238 TOTP if `2fa.live` is temporarily unreachable.
 */
async function resolveTotpCodeReliable(
  rawSecret,
  { waitFreshWindow = true, avoidCode = "", fetchFn = null } = {}
) {
  const trimmed = String(rawSecret || "").trim();
  if (!trimmed) {
    return { ok: false, code: "", remainingSec: 0, error: "Thiếu mã khóa 2FA" };
  }
  const digitsOnly = trimmed.replace(/\s+/g, "");
  if (/^\d{6,8}$/.test(digitsOnly)) {
    return {
      ok: true,
      code: digitsOnly,
      remainingSec: 30,
      isStaticCode: true,
      source: "static",
    };
  }

  const cleanSecret = normalizeBase32Secret(trimmed);
  if (!cleanSecret) {
    return {
      ok: false,
      code: "",
      remainingSec: 0,
      error: "Định dạng khóa 2FA (Base32) không hợp lệ",
    };
  }

  const offsetMs = await syncServerClockOffsetMs();
  const getRemainingSec = () => 30 - (Math.floor((Date.now() + offsetMs) / 1000) % 30);

  if (waitFreshWindow) {
    const rem = getRemainingSec();
    if (rem <= 3) {
      await new Promise((r) => setTimeout(r, (rem + 1) * 1000));
    }
  }

  const call2fa = typeof fetchFn === "function" ? fetchFn : fetchTotpFrom2faLive;
  let liveRes = await call2fa(cleanSecret);
  if (liveRes && liveRes.ok && liveRes.code) {
    if (avoidCode && liveRes.code === avoidCode && waitFreshWindow) {
      const waitMs = Math.min(31000, Math.max(2500, (getRemainingSec() + 1) * 1000));
      await new Promise((r) => setTimeout(r, Math.min(waitMs, 7500)));
      const secondTry = await call2fa(cleanSecret);
      if (secondTry && secondTry.ok && secondTry.code) {
        return { ...secondTry, remainingSec: getRemainingSec() };
      }
    }
    return { ...liveRes, remainingSec: getRemainingSec() };
  }

  // Resilient fallback: NTP-clock-corrected local RFC 6238 TOTP
  const fallback = generateTotpCode(cleanSecret, Date.now() + offsetMs);
  return {
    ...fallback,
    remainingSec: getRemainingSec(),
    source: fallback.ok ? "local_ntp_fallback" : "error",
  };
}

function isExplicitHttpProxyUrl(u) {
  if (!u || !u.hostname) return false;
  const hasPath = Boolean(u.pathname && u.pathname !== "/");
  if (hasPath || u.search || u.hash) return false;
  if (!u.port) return false;
  // IPv4 / IPv6 literal with bare :port (and no path/query) -> proxy unless localhost test mail server with path
  const isIp = /^(?:\d{1,3}\.){3}\d{1,3}$/.test(u.hostname) || u.hostname.includes(":");
  if (u.username || u.password) return true;
  if (isIp && Number(u.port) !== 80 && Number(u.port) !== 443) return true;
  return false;
}

function looksLikeInboxUrlToken(token) {
  const s = String(token || "").trim();
  if (!/^https?:\/\//i.test(s)) return false;
  if (/2fa\.live\/tok\//i.test(s)) return false;
  try {
    const u = new URL(s);
    const host = (u.hostname || "").toLowerCase();
    const pathAndQuery = `${u.pathname || ""}${u.search || ""}${u.hash || ""}`.toLowerCase();
    if (
      /inbox|mail|otp|code|verify|message|webmail|email=|user=|address=|login=|mailbox|accgiare|toan59|tuan89|1secmail|tempmail|temp-mail|dongvan|yopmail|getnada|likemmo|guerrilla|maildrop|mohmal|internxt|ethereal/i.test(
        `${host}${pathAndQuery}`
      )
    ) {
      return true;
    }
    if (isExplicitHttpProxyUrl(u)) return false;
    // Any non-proxy HTTP(S) link (including root portal domains like https://my-otp-portal.vn/ or links with paths/queries)
    if ((u.pathname && u.pathname !== "/") || u.search || u.hash || !u.port) {
      return true;
    }
  } catch (_e) {
    return /\/inbox|\?email=|mail\.|otp/i.test(s);
  }
  return false;
}

function extractEmailFromInboxUrl(urlStr) {
  const s = String(urlStr || "").trim();
  if (!s) return "";
  try {
    const u = new URL(s);
    for (const key of ["email", "mail", "address", "user", "account", "login", "to", "mailbox", "id", "q"]) {
      const val = u.searchParams.get(key);
      if (val && val.includes("@")) {
        return val.trim();
      }
    }
    const loginPart = u.searchParams.get("login") || u.searchParams.get("user");
    const domainPart = u.searchParams.get("domain") || u.searchParams.get("host");
    if (loginPart && domainPart && !loginPart.includes("@") && domainPart.includes(".")) {
      return `${loginPart.trim()}@${domainPart.trim()}`;
    }
    const decodedSearch = decodeURIComponent(u.search || "");
    const searchEm = decodedSearch.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
    if (searchEm) return searchEm[0];
    const decodedPath = decodeURIComponent(u.pathname || "");
    const pathEm = decodedPath.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
    if (pathEm) return pathEm[0];
    const decodedHash = decodeURIComponent(u.hash || "");
    const hashEm = decodedHash.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
    if (hashEm) return hashEm[0];
  } catch (_e) {
    const m = s.match(/[?&](?:email|mail|address|user|login)=([^&\s]+)/i);
    if (m && m[1]) {
      try {
        const dec = decodeURIComponent(m[1]).trim();
        if (dec.includes("@")) return dec;
      } catch (_e2) {}
    }
  }
  const em = s.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  return em ? em[0] : "";
}

function resolveAccountInboxUrlFromTemplate(sharedMailUrl, loginId, rawAccountLine = "") {
  const tpl = String(sharedMailUrl || "").trim();
  const email = String(loginId || "").trim();
  if (!tpl || !/^https?:\/\//i.test(tpl)) return "";
  if (!email) return tpl;

  const [localPart = "", domainPart = ""] = email.split("@");

  // 1. Explicit template placeholders: {email}, {{email}}, %EMAIL%, {login}, {domain}
  if (/\{\{?\s*(?:email|mail|user|login)\s*\}?\}|%email%/i.test(tpl)) {
    return tpl
      .replace(/\{\{?\s*(?:email|mail)\s*\}?\}|%email%/gi, encodeURIComponent(email))
      .replace(/\{\{?\s*(?:login|user)\s*\}?\}/gi, encodeURIComponent(localPart))
      .replace(/\{\{?\s*domain\s*\}?\}/gi, encodeURIComponent(domainPart));
  }

  try {
    const u = new URL(tpl);
    const host = (u.hostname || "").toLowerCase();

    // 2. likemmo.tech or account-hash portal
    if (/likemmo\.tech$/i.test(host)) {
      return buildLikeMmoVirtualInboxUrl(rawAccountLine || email, u.origin);
    }

    // 3. TempMail.plus portals (`https://tempmail.plus`, `https://tempmail.plus/en/?...`, `https://tempmail.plus/en/#!...`)
    if (/tempmail\.plus$/i.test(host) && email.includes("@")) {
      const epin = u.searchParams.get("epin") || "";
      return `${u.origin}/api/mails?email=${encodeURIComponent(email)}&limit=20&epin=${encodeURIComponent(epin)}`;
    }

    // 3b. 1secmail-compatible portals
    if (/1secmail\./i.test(host) && localPart && domainPart) {
      return `${u.origin}/api/v1/?action=getMessages&login=${encodeURIComponent(localPart)}&domain=${encodeURIComponent(domainPart)}`;
    }

    // 4. Yopmail portals
    if (/yopmail\./i.test(host) && localPart) {
      return `${u.origin}/?login=${encodeURIComponent(localPart)}`;
    }

    // 4b. If URL already embeds this exact account email (e.g. `?user@domain` or `#!user@domain`), keep it intact
    const existingEm = extractEmailFromInboxUrl(tpl);
    if (existingEm && existingEm.toLowerCase() === email.toLowerCase()) {
      return tpl;
    }

    // 5. If query already has email/mail/address/user/login/account param, replace it with this account's email
    for (const key of ["email", "mail", "address", "user", "account", "login", "to", "mailbox"]) {
      if (u.searchParams.has(key)) {
        u.searchParams.set(
          key,
          key === "login" && u.searchParams.has("domain") ? localPart : email
        );
        if (key === "login" && u.searchParams.has("domain") && domainPart) {
          u.searchParams.set("domain", domainPart);
        }
        return u.toString();
      }
    }

    // 6. If URL path or hash contains a sample email address (or `#!` hashbang), swap/populate it with this account's email
    const pathEmailRe = /[a-zA-Z0-9._%+-]+(?:@|%40)[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/i;
    if (pathEmailRe.test(u.pathname)) {
      u.pathname = u.pathname.replace(pathEmailRe, encodeURIComponent(email));
      return u.toString();
    }
    if (u.hash && (pathEmailRe.test(u.hash) || u.hash === "#!" || u.hash === "#")) {
      u.hash = pathEmailRe.test(u.hash)
        ? u.hash.replace(pathEmailRe, email)
        : `${u.hash}${email}`;
      return u.toString();
    }

    // 7. Generic portal or /inbox root URL -> attach ?email=<email> so both REST probers and interactive CDP reader know the target email
    u.searchParams.set("email", email);
    return u.toString();
  } catch (_e) {
    return `${tpl}${tpl.includes("?") ? "&" : "?"}email=${encodeURIComponent(email)}`;
  }
}

function looksLikeProxyToken(token) {
  const s = String(token || "").trim();
  if (!s) return false;
  if (looksLikeInboxUrlToken(s)) return false;
  if (/^(?:socks4a?|socks5h?|vless|trojan|vmess|ss):\/\//i.test(s)) return true;
  if (/^https?:\/\//i.test(s)) {
    try {
      const u = new URL(s);
      return Boolean(u.port && (!u.pathname || u.pathname === "/") && !u.search);
    } catch (_e) {
      return false;
    }
  }
  // host:port or host:port:user:pass
  const parts = s.split(":");
  if (parts.length === 2 || parts.length === 4) {
    const host = parts[0];
    const port = Number(parts[1]);
    if (
      host &&
      /^([a-zA-Z0-9-]+\.)+[a-zA-Z0-9-]+$/.test(host) &&
      Number.isInteger(port) &&
      port >= 1 &&
      port <= 65535
    ) {
      return true;
    }
  }
  return false;
}

const DEFAULT_MS_OAUTH_CLIENT_ID = "9e5f94bc-e8a4-4e73-b8be-63364c29d753";
const LIKEMMO_DEFAULT_ORIGIN = "https://likemmo.tech";

function looksLikeMsClientId(token) {
  const s = String(token || "").trim();
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
}

function looksLikeMsOAuthRefreshToken(token) {
  const s = String(token || "").trim();
  if (!s || s.length < 22 || s.includes("@") || /^https?:\/\//i.test(s)) return false;
  // Microsoft MSA / Live / Entra OAuth2 refresh tokens (e.g. M.C506_BAY.0.U.MsaArtifacts...$$, M.C523_BAY..., M.R3_BAY..., 0.AXoA...)
  if (/^M\.[A-Za-z0-9_.*!$-]{18,}/.test(s)) return true;
  if (/^[01]\.A[A-Za-z0-9_.*!$-]{28,}/.test(s)) return true;
  return false;
}

function isDummyPasswordPlaceholder(pw) {
  const s = String(pw || "").trim().toLowerCase();
  return (
    !s ||
    s === "x" ||
    s === "-" ||
    s === "_" ||
    s === "none" ||
    s === "null" ||
    s === "no" ||
    s === "nopass" ||
    s === "no_pass" ||
    s === "empty"
  );
}

function buildLikeMmoVirtualInboxUrl(accountLine, origin = LIKEMMO_DEFAULT_ORIGIN) {
  const base = String(origin || LIKEMMO_DEFAULT_ORIGIN).replace(/\/+$/, "");
  return `${base}/#account=${encodeURIComponent(String(accountLine || "").trim())}`;
}

function extractLikeMmoAccountFromInboxUrl(urlStr) {
  const s = String(urlStr || "").trim();
  if (!s) return "";
  try {
    const u = new URL(s);
    const hash = String(u.hash || "").replace(/^#/, "");
    if (hash.startsWith("account=")) {
      return decodeURIComponent(hash.slice("account=".length)).trim();
    }
    const qAcc = u.searchParams.get("account");
    if (qAcc && qAcc.includes("|")) return qAcc.trim();
  } catch (_e) {
    const m = s.match(/#account=([^&\s]+)/i);
    if (m && m[1]) {
      try {
        return decodeURIComponent(m[1]).trim();
      } catch (_e2) {}
    }
  }
  return "";
}

function isLikeMmoVirtualInboxUrl(urlStr) {
  const s = String(urlStr || "").trim();
  if (!/^https?:\/\//i.test(s)) return false;
  if (extractLikeMmoAccountFromInboxUrl(s)) return true;
  try {
    const u = new URL(s);
    return /(?:^|\.)likemmo\.tech$/i.test(u.hostname || "");
  } catch (_e) {
    return /likemmo\.tech/i.test(s);
  }
}

function looksLikeTwoFaToken(token) {
  const s = String(token || "").trim();
  if (!s || looksLikeInboxUrlToken(s) || looksLikeMsOAuthRefreshToken(s) || looksLikeMsClientId(s)) {
    return false;
  }
  if (/^otpauth:\/\//i.test(s) || /2fa\.live\/tok\//i.test(s)) return true;
  const noSpace = s.replace(/[\s\-=]+/g, "");
  if (/^\d{6,8}$/.test(noSpace)) return true;
  // Standard FB/Meta 2FA Base32 keys are typically 16 or 32 chars (A-Z, 2-7)
  if (/^[A-Za-z2-7]{12,64}$/.test(noSpace) && !s.includes("@") && !s.includes(":")) {
    return true;
  }
  return false;
}

/**
 * Parses multi-line credential tasks supporting ALL formats:
 * - `id|pass|2fa` (or `id|pass`, `id|pass|2fa|proxy`, `id|pass|2fa|mail|passmail...`)
 * - `email|x|M.C506_BAY...|client_id|extra` (Hotmail/Outlook OAuth2 -> auto-reads OTP via https://likemmo.tech/)
 * - `email|x|M.C523_BAY...` or `email|M.C506_BAY...|client_id` (Hotmail/Outlook OAuth2 with auto-defaulted client_id)
 * - `email|https://mail.accgiare.id.vn/inbox?email=...` (Email + Webmail OTP link, optional `|proxy`)
 * - `https://mail.accgiare.id.vn/inbox?email=...` (Single inbox link -> auto-extracts email)
 * - `email|pass|https://mail.accgiare.id.vn/inbox?email=...` (Email + Password + Webmail OTP link)
 */
/**
 * Splits raw bulk credential text into individual account record strings,
 * handling ALL real-world copy-paste layouts:
 * - Standard `\r\n` / `\n` newlines, standalone `\r`, and Unicode chat line breaks (`\u2028`, `\u2029`, `\u0085`, `\v`, `\f`)
 * - Multiple accounts pasted on ONE single line separated by spaces, commas, or semicolons:
 *   e.g. `em1@mailto.plus|https://tempmail.plus/en/?em1@mailto.plus em2@fexpost.com|https://tempmail.plus/en/?em2@fexpost.com`
 *   e.g. `acc1@gmail.com|Pass1|ABCD EFGH IJKL MNOP acc2@gmail.com|Pass2|QRST UVWX`
 *   e.g. `em1@d.com https://mail/1 em2@d.com https://mail/2`
 *   e.g. `em1@mailto.plus em2@fexpost.com em3@fexbox.org` (bare emails with sharedMailUrl)
 */
function splitBulkCredentialRecords(rawText) {
  const normalized = String(rawText || "").replace(/\r\n|\r|[\u2028\u2029\u0085\v\f]/g, "\n");
  const rawLines = normalized.split("\n");
  const records = [];
  const emailOnlyRe = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
  const emailPipeStartRe = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\|/;

  for (const line of rawLines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#") || trimmed.startsWith("//")) continue;

    // Preserve single tab-delimited account row (`email\tpass\t2fa` or `email\thttps://...`)
    if (trimmed.includes("\t") && !trimmed.includes("|")) {
      const tabCols = trimmed
        .split("\t")
        .map((s) => s.trim())
        .filter(Boolean);
      const emailCols = tabCols.filter((c) => emailOnlyRe.test(c));
      const urlCols = tabCols.filter((c) => /^https?:\/\//i.test(c));
      if (tabCols.length >= 2 && emailCols.length <= 1 && urlCols.length <= 1) {
        records.push(trimmed);
        continue;
      }
    }

    // Collapse optional spaces around pipe delimiters (`email | pass | 2fa` -> `email|pass|2fa`)
    // so spaces around `|` are never mistaken for record boundaries, and avoid splitting on `,`/`;` inside passwords/URLs
    const collapsed = trimmed.replace(/[ \t]*\|[ \t]*/g, "|");
    const chunks = (
      collapsed.includes("|") || /https?:\/\//i.test(collapsed)
        ? collapsed.split(/[ \t]+/)
        : collapsed.split(/[ \t,;]+/)
    )
      .map((c) => c.replace(/^[,;]+|[,;]+$/g, "").trim())
      .filter(Boolean);
    if (chunks.length <= 1) {
      records.push(chunks[0] || collapsed);
      continue;
    }

    let current = chunks[0];
    for (let i = 1; i < chunks.length; i += 1) {
      const next = chunks[i];
      let startsNewRecord = false;

      if (emailPipeStartRe.test(next)) {
        // `email2@domain.com|...` always starts a new account
        startsNewRecord = true;
      } else if (/^https?:\/\//i.test(next)) {
        // If current already has a URL or a pipe, a new standalone URL starts a new account;
        // if current is just a bare `email1@domain.com`, `next` is its companion URL (`email1 https://...`)!
        if (/https?:\/\//i.test(current) || current.includes("|")) {
          startsNewRecord = true;
        }
      } else if (next.includes("|")) {
        const pipeCount = (next.match(/\|/g) || []).length;
        if (pipeCount >= 2) {
          startsNewRecord = true;
        } else if (current.includes("|")) {
          // Single pipe `left|right`: check if it's the tail of a spaced Base32 2FA (`... JBSW Y3DP 3PXP|1.2.3.4:8080`)
          const [left = "", right = ""] = next.split("|");
          const afterLastPipe = current.slice(current.lastIndexOf("|") + 1).trim();
          const isSpaced2faProxyTail =
            /^[A-Za-z2-7]{2,8}$/.test(left) &&
            looksLikeProxyToken(right) &&
            /^[A-Za-z2-7\s]{2,40}$/.test(afterLastPipe);
          if (!isSpaced2faProxyTail) {
            startsNewRecord = true;
          }
        }
      } else if (emailOnlyRe.test(next)) {
        // Bare email after an already-complete record (`email1|...`, `email1 https://...`, `https://...`, or another bare `email1`)
        if (current.includes("|") || /https?:\/\//i.test(current) || emailOnlyRe.test(current)) {
          startsNewRecord = true;
        }
      }

      if (startsNewRecord) {
        records.push(current.trim());
        current = next;
      } else {
        current = `${current} ${next}`;
      }
    }
    if (current.trim()) {
      records.push(current.trim());
    }
  }

  return records;
}

function parseBulkCredentialLines(rawText, options = {}) {
  const likemmoOrigin = String(options.likemmoOrigin || LIKEMMO_DEFAULT_ORIGIN).replace(/\/+$/, "");
  const sharedMailUrl = String(options.sharedMailUrl || "").trim();
  const lines = splitBulkCredentialRecords(rawText);
  const items = [];

  for (let idx = 0; idx < lines.length; idx += 1) {
    const rawLine = String(lines[idx] || "").trim();
    if (!rawLine || rawLine.startsWith("#") || rawLine.startsWith("//")) {
      continue;
    }

    let parts = [];
    if (rawLine.includes("|")) {
      parts = rawLine.split("|").map((p) => String(p || "").trim());
    } else if (rawLine.includes("\t")) {
      parts = rawLine.split("\t").map((p) => String(p || "").trim());
    } else {
      // Support `email@domain.com https://mail-link...` or `email@domain.com:https://mail-link...`
      const spaceOrColonUrl = rawLine.match(/^([^\s|:]+@[^\s|:]+)[\s,:;]+(https?:\/\/\S+)(?:[\s,;]+(\S+))?$/i);
      if (spaceOrColonUrl) {
        parts = [spaceOrColonUrl[1], spaceOrColonUrl[2], spaceOrColonUrl[3] || ""].filter(Boolean);
      } else {
        parts = [rawLine];
      }
    }

    let loginId = parts[0] || "";
    let password = "";
    let twoFaSecret = "";
    let inboxUrl = "";
    let inboxProvider = "";
    let inlineProxy = "";
    let msRefreshToken = "";
    let msClientId = "";
    let likemmoAccountLine = "";

    // Detect Microsoft Hotmail/Outlook OAuth2 Refresh Token format (`email|x|M.C506_BAY...|client_id|...`)
    let msRefreshIdx = -1;
    let msClientIdx = -1;
    for (let k = 1; k < parts.length; k += 1) {
      if (msRefreshIdx === -1 && looksLikeMsOAuthRefreshToken(parts[k])) {
        msRefreshIdx = k;
      }
      if (msClientIdx === -1 && looksLikeMsClientId(parts[k])) {
        msClientIdx = k;
      }
    }
    if (
      msRefreshIdx === -1 &&
      msClientIdx >= 2 &&
      parts[msClientIdx - 1] &&
      parts[msClientIdx - 1].length >= 16 &&
      !parts[msClientIdx - 1].includes("@") &&
      !looksLikeInboxUrlToken(parts[msClientIdx - 1]) &&
      !looksLikeProxyToken(parts[msClientIdx - 1])
    ) {
      msRefreshIdx = msClientIdx - 1;
    }

    if (loginId && loginId.includes("@") && msRefreshIdx >= 1) {
      // Case M: Hotmail/Outlook OAuth2 line -> fetch OTP via custom portal link if provided, or `https://likemmo.tech/`
      msRefreshToken = parts[msRefreshIdx];
      let rawMailPass = "x";
      if (msRefreshIdx >= 2) {
        rawMailPass = parts[1] || "x";
        password = isDummyPasswordPlaceholder(parts[1]) ? "" : parts[1];
      }
      if (msClientIdx > msRefreshIdx) {
        msClientId = parts[msClientIdx];
      } else if (
        parts[msRefreshIdx + 1] &&
        parts[msRefreshIdx + 1].length >= 12 &&
        !looksLikeProxyToken(parts[msRefreshIdx + 1]) &&
        !looksLikeInboxUrlToken(parts[msRefreshIdx + 1]) &&
        !parts[msRefreshIdx + 1].includes("@")
      ) {
        msClientId = parts[msRefreshIdx + 1];
        msClientIdx = msRefreshIdx + 1;
      } else {
        msClientId = DEFAULT_MS_OAUTH_CLIENT_ID;
      }

      let customPortalUrl = "";
      for (let k = 1; k < parts.length; k += 1) {
        if (k === msRefreshIdx || k === msClientIdx || (msRefreshIdx >= 2 && k === 1)) continue;
        const tok = parts[k];
        if (!tok) continue;
        if (!customPortalUrl && looksLikeInboxUrlToken(tok)) {
          customPortalUrl = tok;
        } else if (!inlineProxy && looksLikeProxyToken(tok)) {
          inlineProxy = tok;
        } else if (!twoFaSecret && (/^otpauth:\/\//i.test(tok) || /2fa\.live\/tok\//i.test(tok))) {
          twoFaSecret = normalizeBase32Secret(tok);
        }
      }

      likemmoAccountLine = `${loginId}|${rawMailPass || "x"}|${msRefreshToken}|${msClientId}`;
      const effectivePortal = customPortalUrl || sharedMailUrl || likemmoOrigin;
      let portalOrigin = likemmoOrigin;
      let isNonLikemmoPortal = false;
      if (customPortalUrl || (sharedMailUrl && !/likemmo\.tech/i.test(sharedMailUrl))) {
        try {
          const pu = new URL(effectivePortal);
          if (/likemmo\.tech$/i.test(pu.hostname || "")) {
            portalOrigin = pu.origin;
          } else {
            isNonLikemmoPortal = true;
          }
        } catch (_e) {}
      }
      if (isNonLikemmoPortal) {
        inboxUrl = resolveAccountInboxUrlFromTemplate(effectivePortal, loginId, likemmoAccountLine);
        inboxProvider = "webmail_link";
      } else {
        inboxUrl = buildLikeMmoVirtualInboxUrl(likemmoAccountLine, portalOrigin);
        inboxProvider = "likemmo.tech";
      }
    } else if (looksLikeInboxUrlToken(loginId)) {
      // Case A: Single column inbox link (`https://mail.accgiare.id.vn/inbox?email=...`)
      inboxUrl = loginId;
      inboxProvider = "webmail_link";
      loginId = extractEmailFromInboxUrl(inboxUrl);
      for (let k = 1; k < parts.length; k += 1) {
        const tok = parts[k];
        if (!tok) continue;
        if (!inlineProxy && looksLikeProxyToken(tok)) inlineProxy = tok;
        else if (!twoFaSecret && looksLikeTwoFaToken(tok)) {
          twoFaSecret = normalizeBase32Secret(tok) || tok.replace(/[\s\-]+/g, "").toUpperCase();
        } else if (!loginId && tok.includes("@")) {
          loginId = tok;
        }
      }
    } else if (parts[1] && looksLikeInboxUrlToken(parts[1])) {
      // Case B: `email|https://any-mail-portal...` (optional `|proxy` or `|2fa` or `|pass`)
      inboxUrl = resolveAccountInboxUrlFromTemplate(parts[1], loginId, rawLine) || parts[1];
      inboxProvider = isLikeMmoVirtualInboxUrl(inboxUrl) ? "likemmo.tech" : "webmail_link";
      if (!loginId) loginId = extractEmailFromInboxUrl(inboxUrl);
      for (let k = 2; k < parts.length; k += 1) {
        const tok = parts[k];
        if (!tok) continue;
        if (!inlineProxy && looksLikeProxyToken(tok)) {
          inlineProxy = tok;
        } else if (!twoFaSecret && looksLikeTwoFaToken(tok)) {
          twoFaSecret = normalizeBase32Secret(tok) || tok.replace(/[\s\-]+/g, "").toUpperCase();
        } else if (!password && !looksLikeInboxUrlToken(tok) && !isDummyPasswordPlaceholder(tok)) {
          password = tok;
        }
      }
    } else {
      // Case C: Standard `id|pass|2fa`, `id|pass|https://mail...`, or bare `email` when sharedMailUrl is supplied
      const rawPw = parts[1] || "";
      if (rawPw && looksLikeProxyToken(rawPw) && !parts[2]) {
        inlineProxy = rawPw;
      } else {
        for (let k = 2; k < parts.length; k += 1) {
          const tok = parts[k];
          if (!tok) continue;
          if (!inboxUrl && looksLikeInboxUrlToken(tok)) {
            inboxUrl = resolveAccountInboxUrlFromTemplate(tok, loginId, rawLine) || tok;
            inboxProvider = isLikeMmoVirtualInboxUrl(inboxUrl) ? "likemmo.tech" : "webmail_link";
            continue;
          }
          if (!inlineProxy && looksLikeProxyToken(tok)) {
            inlineProxy = tok;
            continue;
          }
          if (!twoFaSecret && looksLikeTwoFaToken(tok)) {
            twoFaSecret =
              /^otpauth:\/\//i.test(tok) || /2fa\.live/i.test(tok)
                ? normalizeBase32Secret(tok)
                : tok.replace(/[\s\-]+/g, "").toUpperCase();
          }
        }
        if (!inlineProxy || rawPw !== inlineProxy) {
          password = (inboxUrl || sharedMailUrl) && isDummyPasswordPlaceholder(rawPw) ? "" : rawPw;
        }
      }

      if (
        !twoFaSecret &&
        parts[2] &&
        !looksLikeInboxUrlToken(parts[2]) &&
        !looksLikeProxyToken(parts[2]) &&
        !parts[2].includes("@")
      ) {
        const cand = normalizeBase32Secret(parts[2]);
        if (cand) twoFaSecret = cand;
      }
    }

    // Apply shared mail portal URL automatically when account line has no per-line inboxUrl yet
    if (!inboxUrl && sharedMailUrl && loginId && loginId.includes("@")) {
      inboxUrl = resolveAccountInboxUrlFromTemplate(sharedMailUrl, loginId, rawLine);
      inboxProvider = isLikeMmoVirtualInboxUrl(inboxUrl) ? "likemmo.tech" : "webmail_link";
    }

    const loginMode =
      inboxProvider === "likemmo.tech"
        ? "likemmo_hotmail_otp"
        : inboxUrl && !password
        ? "email_otp_link"
        : "password_2fa";
    const valid = Boolean(loginId && (password || inboxUrl));
    items.push({
      lineNumber: idx + 1,
      rawLine,
      loginId,
      password,
      twoFaSecret,
      hasTwoFa: Boolean(twoFaSecret),
      inboxUrl,
      hasInboxUrl: Boolean(inboxUrl),
      inboxProvider,
      msRefreshToken,
      msClientId,
      likemmoAccountLine,
      loginMode,
      inlineProxy,
      valid,
      error: valid
        ? ""
        : "Thiếu thông tin (Đúng chuẩn: id|pass|2fa, email|x|refresh_token|client_id hoặc email|link_hộp_thư)",
    });
  }

  return items;
}

function decodeHtmlEntitiesBasic(str) {
  return String(str || "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&amp;/gi, "&")
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) && code >= 32 && code <= 126 ? String.fromCharCode(code) : " ";
    });
}

function stripNonOtpNoiseFromText(rawText) {
  return decodeHtmlEntitiesBasic(
    String(rawText || "")
      .replace(/<head[\s\S]*?<\/head>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<svg[\s\S]*?<\/svg>/gi, " ")
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<[^>]+>/g, " ")
  )
    // Remove URLs, email addresses (e.g. user123456@gmail.com), CSS hex colors (#123456), dates & HH:MM:SS timestamps
    .replace(/https?:\/\/\S+/gi, " ")
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, " ")
    .replace(/#[0-9a-fA-F]{6,8}\b/g, " ")
    .replace(/\b\d{1,4}[/-]\d{1,2}[/-]\d{1,4}\b/g, " ")
    .replace(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractOtpCodeFromText(rawText) {
  const rawStr = String(rawText || "");
  if (!rawStr.trim()) return "";

  // Priority 0: Explicit HTML OTP attributes or dedicated OTP badge tags before stripping markup
  if (rawStr.includes("<")) {
    const attrOtp = rawStr.match(
      /\b(?:data-otp|data-code|data-clipboard-text)=["']\s*(\d{5,8})\s*["']/i
    );
    if (attrOtp && attrOtp[1]) return attrOtp[1];
    const classBadge = rawStr.match(
      /(?:class|id)=["'][^"']*(?:otp|verify[-_]?code|auth[-_]?code|pin[-_]?code|code[-_]?box|code[-_]?value)[^"']*["'][^>]*>\s*(?:FB-|G-)?(\d{5,8})\s*</i
    );
    if (classBadge && classBadge[1]) return classBadge[1];
  }

  const text = stripNonOtpNoiseFromText(rawStr);
  if (!text) return "";

  // Priority 1: Contextual Meta / Muse / Google / Microsoft / Vietnamese OTP phrases
  const contextualPatterns = [
    /(?:use\s+code|login\s+code|confirmation\s+code|verification\s+code|security\s+code|one[-\s]?time\s+(?:code|password|passcode)|passcode|auth(?:entication)?\s+code|your\s+(?:meta\s+|muse(?:\.ai)?\s+|facebook\s+|instagram\s+)?(?:login\s+|confirmation\s+|verification\s+|security\s+|one[-\s]?time\s+)?code(?:\s+is)?|here\s+is\s+your\s+code|enter\s+(?:the\s+)?code|otp(?:\s+code)?(?:\s+is)?|pin(?:\s+code)?|mã\s*(?:otp|xác\s*nhận|xác\s*thực|xác\s*minh|đăng\s*nhập|bảo\s*mật|code)(?:\s*của\s*bạn)?(?:\s*là)?)\s*[:\-–=]?\s*(?:FB-|G-)?(\d{5,8})\b/i,
    /\b(?:FB-|G-)(\d{6,8})\b/i,
    /\b(\d{5,8})\s+(?:is\s+your\s+(?:meta|muse(?:\.ai)?|facebook|instagram|confirmation|verification|login|security|one[-\s]?time)\s*(?:confirmation\s+|verification\s+|login\s+)?code|là\s+mã\s+(?:xác|otp|đăng\s*nhập|bảo\s*mật))/i,
    // Spaced or hyphenated 6-digit OTP following code keyword ("code: 2 8 8 3 2 2", "7 3 9 - 2 0 4", or "code: 288-322")
    /(?:code|otp|mã\s*(?:xác\s*nhận|xác\s*minh|xác\s*thực|otp|đăng\s*nhập))[^0-9\n]{0,42}?(\d(?:[\s\-–—]{1,3}\d){5}|\d{3}[\s\-–—]{1,3}\d{3})\b/i,
  ];
  for (const re of contextualPatterns) {
    const m = text.match(re);
    if (m && m[1]) {
      const normalized = m[1].replace(/[\s\-–—]+/g, "");
      if (/^\d{5,8}$/.test(normalized)) return normalized;
    }
  }

  // Priority 1b: Standalone highlighted tag inside HTML email body (`<b>288322</b>`, `<strong>7 3 9 - 2 0 4</strong>`, `<code>288322</code>`)
  if (rawStr.includes("<")) {
    const cleanHtmlBody = rawStr
      .replace(/<head[\s\S]*?<\/head>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<script[\s\S]*?<\/script>/gi, " ");
    const boldTag = cleanHtmlBody.match(
      /<(?:b|strong|code|kbd|mark|h1|h2|h3)\b[^>]*>\s*(?:FB-|G-)?(\d{6,8}|\d{3}[\s\-–—]{1,3}\d{3}|\d(?:[\s\-–—]{1,3}\d){5})\s*<\/(?:b|strong|code|kbd|mark|h1|h2|h3)>/i
    );
    if (boldTag && boldTag[1]) {
      return boldTag[1].replace(/[\s\-–—]+/g, "");
    }
  }

  // Priority 2: Standalone 6-digit code (most standard Muse / Meta / Email OTP length), then 7-8 digits
  const sixDigit = text.match(/\b(\d{6})\b/);
  if (sixDigit && sixDigit[1]) return sixDigit[1];
  const eightDigit = text.match(/\b(\d{7,8})\b/);
  return eightDigit ? eightDigit[1] : "";
}

function parseFlexibleMailTimestampMs(rawDateStr) {
  if (typeof rawDateStr === "number" && Number.isFinite(rawDateStr)) {
    return rawDateStr < 1e11 ? rawDateStr * 1000 : rawDateStr;
  }
  const s = String(rawDateStr || "").trim();
  if (!s) return NaN;
  if (/^\d{10}$/.test(s)) return Number(s) * 1000;
  if (/^\d{13}$/.test(s)) return Number(s);

  // Relative human time strings ("just now", "vừa xong", "2 phút trước", "30s ago", "1 min ago")
  const lower = s.toLowerCase();
  if (/^(?:just\s*now|vừa\s*xong|mới\s*đây|vài\s*giây(?:\s*trước)?|a\s*few\s*seconds?\s*ago)$/i.test(lower)) {
    return Date.now() - 5000;
  }
  const relMatch = lower.match(
    /(\d+)\s*(s|sec|secs|second|seconds|giây|m|min|mins|minute|minutes|phút|p|h|hr|hrs|hour|hours|giờ)\s*(?:ago|trước)?/i
  );
  if (relMatch) {
    const val = Number(relMatch[1] || 0);
    const unit = relMatch[2];
    if (/^(?:s|sec|secs|second|seconds|giây)$/i.test(unit)) return Date.now() - val * 1000;
    if (/^(?:m|min|mins|minute|minutes|phút|p)$/i.test(unit)) return Date.now() - val * 60 * 1000;
    if (/^(?:h|hr|hrs|hour|hours|giờ)$/i.test(unit)) return Date.now() - val * 3600 * 1000;
  }

  if (/[zZ]$|[+-]\d{2}:?\d{2}$/.test(s)) {
    return Date.parse(s);
  }
  const isoLocal = s.includes("T") ? s : s.replace(" ", "T");
  const withVnTz = Date.parse(`${isoLocal}+07:00`);
  return Number.isFinite(withVnTz) ? withVnTz : Date.parse(s);
}

function isVerificationRelevanceText(str) {
  return /meta|muse|facebook|instagram|security@account|noreply|no-reply|verify|verification|confirm|confirmation|login\s*code|security\s*code|otp|one-time|xác\s*nhận|xác\s*minh|xác\s*thực|mã\s*đăng\s*nhập/i.test(
    String(str || "")
  );
}

function normalizeAnyMailMessageList(arr, sourcePrefix = "mail") {
  if (!Array.isArray(arr)) return [];
  const out = [];
  arr.forEach((m, idx) => {
    if (!m || typeof m !== "object") return;
    const rawId = String(
      m.id ?? m.mail_id ?? m.message_id ?? m.msg_id ?? m._id ?? m.uid ?? m.hash ?? ""
    ).trim();
    const idNum = /^\d+$/.test(rawId)
      ? Number(rawId)
      : Number.isFinite(Number(m.id ?? m.mail_id ?? m.message_id))
      ? Number(m.id ?? m.mail_id ?? m.message_id)
      : 0;
    const subject = String(m.subject || m.title || m.mail_subject || m.header || "").trim();
    const snippet = String(
      m.snippet || m.bodyPreview || m.preview || m.summary || m.excerpt || m.mail_excerpt || ""
    ).trim();
    const bodyContent =
      typeof m.body === "object" && m.body !== null
        ? String(m.body.content || m.body.html || m.body.text || "")
        : String(
            m.body ||
              m.htmlBody ||
              m.textBody ||
              m.mail_html ||
              m.mail_text ||
              m.mail_body ||
              m.text ||
              m.html ||
              m.content ||
              m.message ||
              ""
          );
    const sender =
      typeof m.from === "object" && m.from !== null
        ? String(
            m.from?.emailAddress?.address ||
              m.from?.address ||
              m.from?.email ||
              m.from?.name ||
              (Array.isArray(m.from) ? m.from[0]?.address || m.from[0]?.email || "" : "")
          ).trim()
        : String(m.from || m.from_email || m.mail_from || m.sender || m.sender_name || "").trim();

    const apiExtracted =
      typeof m.extractedCode === "object" && m.extractedCode !== null
        ? String(m.extractedCode.code || "").replace(/[\s\-]+/g, "").trim()
        : String(
            m.extractedCode ||
              m.otp_code ||
              m.otp ||
              m.code ||
              m.verification_code ||
              m.pin ||
              m.token_code ||
              ""
          )
            .replace(/[\s\-]+/g, "")
            .trim();

    const otpCode =
      extractOtpCodeFromText(`${subject} ${snippet}`) ||
      (/^\d{5,8}$/.test(apiExtracted) ? apiExtracted : "") ||
      extractOtpCodeFromText(bodyContent);

    const receivedAt = String(
      m.receivedAt ||
        m.receivedDateTime ||
        m.received_at ||
        m.createdAt ||
        m.created_at ||
        m.timestamp ||
        m.date ||
        m.mail_timestamp ||
        m.time ||
        ""
    ).trim();
    const isMetaOrMuse = isVerificationRelevanceText(`${sender} ${subject} ${snippet}`);

    out.push({
      id: Number.isFinite(idNum) ? idNum : 0,
      rawId,
      otpCode: otpCode || "",
      needsDetailFetch: Boolean(!otpCode && rawId),
      subject,
      snippet: (snippet || stripNonOtpNoiseFromText(bodyContent)).slice(0, 240),
      sender,
      receivedAt,
      isMetaOrMuse,
      orderIdx: idx,
      key: `${sourcePrefix}:${rawId || idNum || idx}:${otpCode || "pending"}:${receivedAt || subject.slice(0, 40)}`,
    });
  });

  // Sort: messages WITH otpCode first, Meta/Muse verification emails prioritized, newest-first order preserved
  out.sort((a, b) => {
    const aHas = Boolean(a.otpCode);
    const bHas = Boolean(b.otpCode);
    if (aHas !== bHas) return aHas ? -1 : 1;
    if (a.isMetaOrMuse !== b.isMetaOrMuse) return a.isMetaOrMuse ? -1 : 1;
    if (a.id > 0 && b.id > 0 && a.id !== b.id) return b.id - a.id;
    return a.orderIdx - b.orderIdx;
  });
  return out;
}

function normalizeLikeMmoMessages(arr) {
  return normalizeAnyMailMessageList(arr, "likemmo").filter((m) => Boolean(m.otpCode));
}

function extractMessagesFromArbitraryJson(json, sourcePrefix = "json") {
  if (!json) return { messages: [], pendingDetailItems: [] };
  if (Array.isArray(json)) {
    const all = normalizeAnyMailMessageList(json, sourcePrefix);
    return {
      messages: all.filter((m) => Boolean(m.otpCode)),
      pendingDetailItems: all.filter((m) => m.needsDetailFetch),
    };
  }
  if (typeof json !== "object") return { messages: [], pendingDetailItems: [] };

  // 1. Direct single-object OTP response (`{ code: "123456" }`, `{ data: { otp: "123456" } }`, `{ message: "Your code is 123456" }`)
  const directCandidates = [json, json.data, json.result, json.payload, json.mail, json.message].filter(
    (x) => x && typeof x === "object" && !Array.isArray(x)
  );
  for (const obj of directCandidates) {
    const rawDirect = String(
      obj.otp_code ?? obj.otp ?? obj.verification_code ?? obj.pin ?? obj.code ?? obj.token ?? ""
    )
      .replace(/[\s\-]+/g, "")
      .trim();
    if (/^\d{5,8}$/.test(rawDirect) && rawDirect !== "200") {
      const idVal = Number(obj.id || Date.now());
      return {
        messages: [
          {
            id: Number.isFinite(idVal) ? idVal : 0,
            rawId: String(obj.id || rawDirect),
            otpCode: rawDirect,
            subject: String(obj.subject || obj.title || "Direct JSON OTP"),
            snippet: "",
            sender: String(obj.from || obj.sender || ""),
            receivedAt: String(obj.received_at || obj.date || obj.created_at || ""),
            isMetaOrMuse: true,
            key: `${sourcePrefix}_direct:${obj.id || ""}:${rawDirect}`,
          },
        ],
        pendingDetailItems: [],
      };
    }
  }

  // 2. Recursively locate message arrays up to depth 3 (`messages`, `data`, `emails`, `items`, `list`, `rows`, `inbox`, `mails`, `mail_list`, `results`, `value`)
  const arrayKeys = [
    "messages",
    "emails",
    "mails",
    "mail_list",
    "inbox",
    "items",
    "list",
    "rows",
    "data",
    "results",
    "result",
    "value",
  ];
  const foundArrays = [];
  const visit = (node, depth = 0) => {
    if (!node || typeof node !== "object" || depth > 3) return;
    if (Array.isArray(node)) {
      if (node.length > 0 && typeof node[0] === "object") foundArrays.push(node);
      return;
    }
    for (const k of arrayKeys) {
      if (Array.isArray(node[k])) {
        foundArrays.push(node[k]);
      } else if (node[k] && typeof node[k] === "object") {
        visit(node[k], depth + 1);
      }
    }
  };
  visit(json, 0);

  for (const arr of foundArrays) {
    const normalized = normalizeAnyMailMessageList(arr, sourcePrefix);
    const withOtp = normalized.filter((m) => Boolean(m.otpCode));
    const pending = normalized.filter((m) => m.needsDetailFetch);
    if (withOtp.length > 0 || pending.length > 0) {
      return { messages: withOtp, pendingDetailItems: pending };
    }
  }

  // 3. Single message detail object with body/html/text/htmlBody/textBody/subject
  for (const obj of directCandidates) {
    const bodyVal =
      typeof obj.body === "object" && obj.body !== null
        ? obj.body.content || obj.body.html || obj.body.text || ""
        : obj.body || "";
    const textBlob = [
      obj.subject,
      obj.title,
      bodyVal,
      obj.htmlBody,
      obj.textBody,
      obj.mail_html,
      obj.mail_text,
      obj.mail_body,
      obj.html,
      obj.text,
      obj.content,
      obj.snippet,
      obj.bodyPreview,
      typeof obj.message === "string" ? obj.message : "",
    ]
      .filter(Boolean)
      .join(" ")
      .trim();
    if (textBlob.length >= 6) {
      const code = extractOtpCodeFromText(textBlob);
      if (code) {
        return {
          messages: [
            {
              id: Number(obj.id || 0) || 0,
              rawId: String(obj.id || code),
              otpCode: code,
              subject: String(obj.subject || obj.title || "JSON Body OTP"),
              snippet: stripNonOtpNoiseFromText(textBlob).slice(0, 220),
              sender: String(obj.from || obj.sender || ""),
              receivedAt: String(obj.received_at || obj.date || ""),
              isMetaOrMuse: isVerificationRelevanceText(textBlob),
              key: `${sourcePrefix}_body:${obj.id || ""}:${code}`,
            },
          ],
          pendingDetailItems: [],
        };
      }
    }
  }

  return { messages: [], pendingDetailItems: [] };
}

function extractStructuredMessagesFromHtml(htmlText) {
  const html = String(htmlText || "");
  if (!html.trim()) return [];
  const collected = [];

  // 1. Embedded JSON state scripts (__NEXT_DATA__, application/json, etc.)
  for (const m of html.matchAll(
    /<script[^>]*(?:id=["']__NEXT_DATA__["']|type=["']application\/(?:ld\+)?json["'])[^>]*>([\s\S]*?)<\/script>/gi
  )) {
    try {
      const parsed = JSON.parse(m[1]);
      const { messages } = extractMessagesFromArbitraryJson(parsed, "html_json");
      if (messages.length > 0) collected.push(...messages);
    } catch (_e) {}
  }
  if (collected.length > 0) return collected;

  // 2. Unescape any <iframe srcdoc="..."> blocks (very common in webmail viewers!)
  const srcdocBodies = [];
  for (const sm of html.matchAll(/\bsrcdoc=(["'])([\s\S]*?)\1/gi)) {
    srcdocBodies.push(decodeHtmlEntitiesBasic(sm[2]));
  }
  const cleanHtml = html
    .replace(/<head[\s\S]*?<\/head>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<svg[\s\S]*?<\/svg>/gi, " ");

  for (let i = 0; i < srcdocBodies.length; i += 1) {
    const code = extractOtpCodeFromText(srcdocBodies[i]);
    if (code) {
      const plain = stripNonOtpNoiseFromText(srcdocBodies[i]);
      collected.push({
        id: 0,
        rawId: `srcdoc_${i}`,
        otpCode: code,
        subject: plain.slice(0, 90) || "Iframe Email OTP",
        snippet: plain.slice(0, 220),
        sender: "",
        receivedAt: "",
        isMetaOrMuse: isVerificationRelevanceText(plain),
        orderIdx: i,
        key: `srcdoc:${i}:${code}`,
      });
    }
  }

  // 3. Multi-row inbox containers (<tr>, <article>, <li>, or <div class="...mail|message|inbox|item...">)
  const rowBlocks = [
    ...cleanHtml.matchAll(/<(?:tr|article|li)\b[^>]*>([\s\S]{15,8000}?)<\/(?:tr|article|li)>/gi),
    ...cleanHtml.matchAll(
      /<div\b[^>]*class=["'][^"']*(?:mail[-_]?item|message[-_]?item|email[-_]?item|inbox[-_]?row|msg[-_]?card|mail[-_]?card|email[-_]?row)[^"']*["'][^>]*>([\s\S]{15,8000}?)<\/div>/gi
    ),
  ];
  rowBlocks.forEach((rm, idx) => {
    const blockHtml = rm[1] || "";
    const code = extractOtpCodeFromText(blockHtml);
    if (!code) return;
    const plain = stripNonOtpNoiseFromText(blockHtml);
    collected.push({
      id: 0,
      rawId: `row_${idx}`,
      otpCode: code,
      subject: plain.slice(0, 90) || "HTML Mail Row",
      snippet: plain.slice(0, 220),
      sender: "",
      receivedAt: "",
      isMetaOrMuse: isVerificationRelevanceText(plain),
      orderIdx: 100 + idx,
      key: `html_row:${code}:${plain.slice(0, 36)}`,
    });
  });

  if (collected.length > 0) {
    const seen = new Set();
    return collected
      .filter((x) => {
        if (seen.has(x.otpCode)) return false;
        seen.add(x.otpCode);
        return true;
      })
      .sort((a, b) => {
        if (a.isMetaOrMuse !== b.isMetaOrMuse) return a.isMetaOrMuse ? -1 : 1;
        return a.orderIdx - b.orderIdx;
      });
  }

  // 4. Single-message HTML page or dedicated OTP badge fallback
  const badgeMatch = cleanHtml.match(
    /(?:class|id)=["'][^"']*(?:otp|code|pin|token)[^"']*["'][^>]*>\s*(?:FB-|G-)?(\d{5,8})\s*</i
  );
  const code = (badgeMatch && badgeMatch[1]) || extractOtpCodeFromText(cleanHtml);
  if (code) {
    const plain = stripNonOtpNoiseFromText(cleanHtml);
    return [
      {
        id: 0,
        rawId: `html_${code}`,
        otpCode: code,
        subject: "HTML Inbox OTP",
        snippet: plain.slice(0, 220),
        sender: "",
        receivedAt: "",
        isMetaOrMuse: isVerificationRelevanceText(plain),
        orderIdx: 0,
        key: `html:${code}`,
      },
    ];
  }
  return [];
}

function isLikelyDynamicOrInteractiveWebmailHtml(htmlText) {
  const s = String(htmlText || "");
  if (!s.trim()) return false;
  if (
    /<div\s+id=["'](?:root|app|__next|__nuxt|mail-app|inbox)["']\s*>\s*<\/div>/i.test(s) ||
    /window\.__NUXT__|__NEXT_DATA__|ng-app|data-v-app|vite|webpackChunk/i.test(s) ||
    /<input[^>]*(?:email|mail|account|tài\s*khoản)[^>]*>/i.test(s) ||
    /<textarea[^>]*(?:email|mail|account|tài\s*khoản|list)[^>]*>/i.test(s) ||
    /<iframe\b/i.test(s)
  ) {
    return true;
  }
  return /<script\b[^>]*src=/i.test(s);
}

async function fetchDirectMsGraphFallbackMessages(accountLine, timeoutMs = 9000) {
  const parts = String(accountLine || "").split("|").map((p) => p.trim());
  const refreshToken = parts[2] || "";
  const clientId = parts[3] || DEFAULT_MS_OAUTH_CLIENT_ID;
  if (!refreshToken || !clientId) return null;

  const tokRes = await fetch("https://login.microsoftonline.com/common/oauth2/v2.0/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
      scope: "https://graph.microsoft.com/Mail.Read offline_access",
    }).toString(),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!tokRes.ok) return null;
  const tokJson = await tokRes.json().catch(() => null);
  const accessToken = String(tokJson?.access_token || "").trim();
  if (!accessToken) return null;

  const msgRes = await fetch(
    "https://graph.microsoft.com/v1.0/me/messages?$top=12&$select=id,subject,bodyPreview,body,from,receivedDateTime&$orderby=receivedDateTime%20desc",
    {
      method: "GET",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(timeoutMs),
    }
  );
  if (!msgRes.ok) return null;
  const msgJson = await msgRes.json().catch(() => null);
  if (!Array.isArray(msgJson?.value)) return null;
  return normalizeLikeMmoMessages(msgJson.value);
}

/**
 * Pastes Hotmail/Outlook account string into `https://likemmo.tech/api/mail`
 * (`mode: "graph"` first, automatic fallback to `mode: "oauth"` IMAP XOAUTH2) to read OTP messages.
 */
async function fetchLikeMmoInboxMessages(parsedUrl, rawUrl, timeoutMs = 11000) {
  const accountLine = extractLikeMmoAccountFromInboxUrl(rawUrl);
  if (!accountLine) return [];

  const origin = parsedUrl.origin || LIKEMMO_DEFAULT_ORIGIN;
  const apiEndpoint = `${origin}/api/mail`;
  const headers = {
    "Content-Type": "application/json",
    Accept: "application/json",
    "User-Agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    Origin: origin,
    Referer: `${origin}/`,
  };

  let lastAccountError = "";
  let hadHttpReachability = false;

  for (const mode of ["graph", "oauth"]) {
    try {
      const res = await fetch(apiEndpoint, {
        method: "POST",
        cache: "no-store",
        headers,
        body: JSON.stringify({ mode, accounts: [accountLine] }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) continue;
      hadHttpReachability = true;
      const data = await res.json().catch(() => null);
      const first = Array.isArray(data?.results) ? data.results[0] : null;
      if (!first) continue;

      if (first.status === "ok" || first.status === "empty") {
        const msgs = normalizeLikeMmoMessages(first.messages || []);
        if (msgs.length > 0) return msgs;
        const topCode = String(first.code || "").replace(/\s+/g, "").trim();
        if (/^\d{6,8}$/.test(topCode)) {
          return [
            {
              id: 0,
              rawId: `top:${topCode}`,
              otpCode: topCode,
              subject: "LikeMMO Hotmail OTP",
              snippet: "",
              sender: "likemmo.tech",
              receivedAt: "",
              key: `likemmo_top:${topCode}`,
            },
          ];
        }
        return [];
      }

      if (first.status === "error" && first.error) {
        lastAccountError = String(first.error).trim();
      }
    } catch (_err) {
      // Try next mode or direct MS Graph fallback
    }
  }

  // If likemmo.tech was temporarily unreachable over the network, try direct Microsoft Graph OAuth2 fallback
  if (!hadHttpReachability && /(?:^|\.)likemmo\.tech$/i.test(parsedUrl.hostname || "")) {
    const directMsgs = await fetchDirectMsGraphFallbackMessages(accountLine, timeoutMs).catch(() => null);
    if (Array.isArray(directMsgs)) return directMsgs;
  }

  if (lastAccountError) {
    const fatalErr = new Error(`Lỗi đọc mã trên likemmo.tech: ${lastAccountError}`);
    fatalErr.fatalInboxError = true;
    throw fatalErr;
  }

  return [];
}

async function resolvePendingDetailMessagesFromJsonApi({
  origin,
  baseApiUrl,
  targetEmail,
  pendingItems,
  reqHeaders,
  timeoutMs = 5000,
  fetchFn = fetch,
}) {
  if (!Array.isArray(pendingItems) || !pendingItems.length) return [];
  const [localPart = "", domainPart = ""] = String(targetEmail || "").split("@");
  const candidates = [
    ...pendingItems.filter((x) => x.isMetaOrMuse),
    ...pendingItems.filter((x) => !x.isMetaOrMuse),
  ].slice(0, 3);

  const resolved = [];
  for (const item of candidates) {
    const msgId = encodeURIComponent(item.rawId);
    const detailUrls = [];
    if (/action=getMessages/i.test(baseApiUrl) && localPart && domainPart) {
      detailUrls.push(
        `${origin}/api/v1/?action=readMessage&login=${encodeURIComponent(localPart)}&domain=${encodeURIComponent(
          domainPart
        )}&id=${msgId}`
      );
    }
    if (targetEmail) {
      detailUrls.push(
        `${origin}/api/mails/${msgId}?email=${encodeURIComponent(targetEmail)}&epin=`,
        `${origin}/api/temp-mail/message/${msgId}?email=${encodeURIComponent(targetEmail)}`,
        `${origin}/api/temp-mail/messages/${msgId}?email=${encodeURIComponent(targetEmail)}`,
        `${origin}/api/message/${msgId}?email=${encodeURIComponent(targetEmail)}`,
        `${origin}/api/messages/${msgId}?email=${encodeURIComponent(targetEmail)}`,
        `${origin}/api/mail/${msgId}?email=${encodeURIComponent(targetEmail)}`
      );
    }
    detailUrls.push(`${baseApiUrl}${baseApiUrl.includes("?") ? "&" : "?"}id=${msgId}`);

    for (const dUrl of detailUrls) {
      try {
        const dr = await fetchFn(dUrl, {
          method: "GET",
          cache: "no-store",
          headers: reqHeaders,
          signal: AbortSignal.timeout(Math.min(4500, timeoutMs)),
        });
        if (!dr || !dr.ok) continue;
        const txt = await dr.text();
        let code = "";
        try {
          const j = JSON.parse(txt);
          const sub = extractMessagesFromArbitraryJson(j, "detail");
          if (sub.messages.length > 0) code = sub.messages[0].otpCode;
        } catch (_e) {
          code = extractOtpCodeFromText(txt);
        }
        if (code) {
          resolved.push({
            ...item,
            otpCode: code,
            needsDetailFetch: false,
            key: `detail:${item.rawId}:${code}:${item.receivedAt || item.subject.slice(0, 30)}`,
          });
          break;
        }
      } catch (_e) {}
    }
  }
  return resolved;
}

/**
 * Universal Smart Mail-Link OTP Auto-Detector & Reader:
 * Automatically detects and reads verification codes across all common & custom webmail link styles:
 * - Style 0: `likemmo.tech` / Hotmail OAuth2 portals (`POST /api/mail` graph -> oauth + direct MS Graph fallback)
 * - Style 1: `1secmail` & 1secmail-clone APIs (`?action=getMessages` -> `?action=readMessage`)
 * - Style 2: Same-origin REST JSON inbox APIs (`/api/temp-mail/inbox`, `/api/inbox`, `/api/messages`, `/api/mail`, `/api/mails`, `/api/otp` + 2-step detail body fetch)
 * - Style 3: Direct JSON endpoint or SSR HTML / Next.js `__NEXT_DATA__` / `<iframe srcdoc>` / multi-row HTML inbox tables
 * - Style 4: Live Headless Chrome CDP Interactive Webmail Reader (`fetchOpts.cdpReader`) for React/Vue SPAs, paste-email-and-click-Get-Code portals, and click-to-open-subject-row webmails!
 */
async function fetchInboxMessagesFromUrl(
  inboxUrl,
  fallbackEmail = "",
  timeoutMs = 7500,
  fetchOpts = {}
) {
  const rawUrl = String(inboxUrl || "").trim();
  if (!rawUrl) return [];

  const fetchFn = typeof fetchOpts.fetchFn === "function" ? fetchOpts.fetchFn : fetch;
  const cdpReader = typeof fetchOpts.cdpReader === "function" ? fetchOpts.cdpReader : null;
  const rawAccountLine = String(fetchOpts.rawAccountLine || "").trim();

  let parsedUrl = null;
  try {
    parsedUrl = new URL(rawUrl);
  } catch (_e) {
    return [];
  }

  // Strategy 0: Hotmail/Outlook OAuth2 via `https://likemmo.tech/api/mail` or custom OAuth portal with `#account=`
  if (isLikeMmoVirtualInboxUrl(rawUrl)) {
    return fetchLikeMmoInboxMessages(parsedUrl, rawUrl, Math.max(9000, Number(timeoutMs) || 9000));
  }
  if (rawAccountLine && rawAccountLine.includes("|")) {
    const lineTokens = rawAccountLine.split("|").map((s) => s.trim());
    if (lineTokens.some((t) => looksLikeMsOAuthRefreshToken(t))) {
      const virtualUrl = buildLikeMmoVirtualInboxUrl(rawAccountLine, parsedUrl.origin);
      try {
        const oauthMsgs = await fetchLikeMmoInboxMessages(
          new URL(virtualUrl),
          virtualUrl,
          Math.max(8500, Number(timeoutMs) || 8500)
        );
        if (Array.isArray(oauthMsgs) && oauthMsgs.length > 0) return oauthMsgs;
      } catch (_e) {}
    }
  }

  let targetEmail = extractEmailFromInboxUrl(rawUrl) || String(fallbackEmail || "").trim();
  targetEmail = targetEmail.toLowerCase();
  if (targetEmail.endsWith("@mymail.site")) {
    targetEmail = targetEmail.replace("@mymail.site", "@toan59.site");
  }
  const [localPart = "", domainPart = ""] = targetEmail.split("@");
  const adminToken = parsedUrl.searchParams.get("token") || parsedUrl.searchParams.get("key") || "";
  const reqHeaders = {
    Accept: "application/json, text/html, */*",
    "User-Agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    ...(adminToken ? { "x-admin-token": adminToken, Authorization: `Bearer ${adminToken}` } : {}),
  };

  const tryJsonEndpoint = async (apiUrl, allowNonJsonCt = false) => {
    try {
      const apiRes = await fetchFn(apiUrl, {
        method: "GET",
        cache: "no-store",
        headers: reqHeaders,
        signal: AbortSignal.timeout(Math.min(6000, Number(timeoutMs) || 6000)),
      });
      if (!apiRes || !apiRes.ok) return null;
      const ct = String(apiRes.headers?.get?.("content-type") || "").toLowerCase();
      const txt = await apiRes.text();
      const trimmed = txt.trim();
      if (!allowNonJsonCt && !ct.includes("json") && !trimmed.startsWith("{") && !trimmed.startsWith("[")) {
        return null;
      }
      const data = JSON.parse(trimmed);
      const { messages, pendingDetailItems } = extractMessagesFromArbitraryJson(data, "api");
      if (messages.length > 0) return messages;
      if (pendingDetailItems.length > 0) {
        const detailMsgs = await resolvePendingDetailMessagesFromJsonApi({
          origin: parsedUrl.origin,
          baseApiUrl: apiUrl,
          targetEmail,
          pendingItems: pendingDetailItems,
          reqHeaders,
          timeoutMs,
          fetchFn,
        });
        return detailMsgs;
      }
      // Valid empty JSON inbox (`[]` or `{ messages: [] }`) -> return empty array so we know JSON API exists
      if (
        Array.isArray(data) ||
        Array.isArray(data?.messages) ||
        Array.isArray(data?.emails) ||
        Array.isArray(data?.data) ||
        Array.isArray(data?.items) ||
        Array.isArray(data?.mails) ||
        Array.isArray(data?.mail_list)
      ) {
        return [];
      }
    } catch (_e) {}
    return null;
  };

  // Strategy 1a: TempMail.plus native fast JSON API (`tempmail.plus/api/mails?email=...&limit=20&epin=`)
  if (/tempmail\.plus$/i.test(parsedUrl.hostname || "") && targetEmail) {
    const epin = parsedUrl.searchParams.get("epin") || "";
    const tpUrl = `${parsedUrl.origin}/api/mails?email=${encodeURIComponent(
      targetEmail
    )}&limit=20&epin=${encodeURIComponent(epin)}`;
    const tpRes = await tryJsonEndpoint(tpUrl, true);
    if (Array.isArray(tpRes)) return tpRes;
  }

  // Strategy 1a-bis: 1secmail-compatible portals (`1secmail.*` or `?action=getMessages`)
  if ((/1secmail\./i.test(parsedUrl.hostname || "") || /action=getMessages/i.test(rawUrl)) && localPart && domainPart) {
    const oneSecUrl = /action=getMessages/i.test(rawUrl)
      ? rawUrl
      : `${parsedUrl.origin}/api/v1/?action=getMessages&login=${encodeURIComponent(
          localPart
        )}&domain=${encodeURIComponent(domainPart)}`;
    const oneSecRes = await tryJsonEndpoint(oneSecUrl, true);
    if (Array.isArray(oneSecRes)) return oneSecRes;
  }

  // Strategy 1b: Auto-probe same-origin JSON inbox endpoints (`/api/temp-mail/inbox`, `/api/inbox`, `/api/messages`, `/api/mails`, `/api/mail`, `/api/otp`)
  if (targetEmail && !/\/api\//i.test(parsedUrl.pathname)) {
    const encEm = encodeURIComponent(targetEmail);
    const candidateApis = [
      `${parsedUrl.origin}/api/temp-mail/inbox?email=${encEm}`,
      `${parsedUrl.origin}/api/inbox?email=${encEm}`,
      `${parsedUrl.origin}/api/messages?email=${encEm}`,
      `${parsedUrl.origin}/api/mails?email=${encEm}`,
      `${parsedUrl.origin}/api/mail?email=${encEm}`,
      `${parsedUrl.origin}/api/otp?email=${encEm}`,
    ];
    // Probe primary `/api/temp-mail/inbox` first (instant hit for accgiare / tuan89)
    const primaryHit = await tryJsonEndpoint(candidateApis[0], false);
    if (Array.isArray(primaryHit)) return primaryHit;

    // Next, fetch the direct URL first so we don't waste requests if the direct URL IS already JSON or SSR HTML!
    let directHtmlBody = "";
    try {
      const directRes = await fetchFn(rawUrl, {
        method: "GET",
        cache: "no-store",
        headers: reqHeaders,
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (directRes && directRes.ok) {
        const bodyTxt = await directRes.text();
        const trimmed = bodyTxt.trim();
        if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
          try {
            const json = JSON.parse(trimmed);
            const { messages, pendingDetailItems } = extractMessagesFromArbitraryJson(json, "direct");
            if (messages.length > 0) return messages;
            if (pendingDetailItems.length > 0) {
              return resolvePendingDetailMessagesFromJsonApi({
                origin: parsedUrl.origin,
                baseApiUrl: rawUrl,
                targetEmail,
                pendingItems: pendingDetailItems,
                reqHeaders,
                timeoutMs,
                fetchFn,
              });
            }
            return [];
          } catch (_notJson) {}
        }
        directHtmlBody = bodyTxt;
        const htmlMsgs = extractStructuredMessagesFromHtml(bodyTxt);
        if (htmlMsgs.length > 0) return htmlMsgs;
      }
    } catch (_dirErr) {}

    // If direct HTML was an SPA shell or empty page, probe secondary REST JSON endpoints in parallel
    for (const altApi of candidateApis.slice(1)) {
      const altHit = await tryJsonEndpoint(altApi, false);
      if (Array.isArray(altHit) && altHit.length > 0) return altHit;
    }

    // Strategy 3: Interactive / SPA / Iframe Webmail via Headless Chrome CDP (:9395)
    if (cdpReader && (!directHtmlBody || isLikelyDynamicOrInteractiveWebmailHtml(directHtmlBody))) {
      const cdpMsgs = await cdpReader(rawUrl, targetEmail, rawAccountLine).catch(() => []);
      if (Array.isArray(cdpMsgs) && cdpMsgs.length > 0) return cdpMsgs;
    }
    return [];
  }

  // Strategy 2: Direct fetch when URL itself is an `/api/...` endpoint or has no targetEmail yet
  let sawHtmlShell = false;
  try {
    const directRes = await fetchFn(rawUrl, {
      method: "GET",
      cache: "no-store",
      headers: reqHeaders,
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (directRes && directRes.ok) {
      const bodyTxt = await directRes.text();
      try {
        const json = JSON.parse(bodyTxt);
        const { messages, pendingDetailItems } = extractMessagesFromArbitraryJson(json, "direct");
        if (messages.length > 0) return messages;
        if (pendingDetailItems.length > 0) {
          return resolvePendingDetailMessagesFromJsonApi({
            origin: parsedUrl.origin,
            baseApiUrl: rawUrl,
            targetEmail,
            pendingItems: pendingDetailItems,
            reqHeaders,
            timeoutMs,
            fetchFn,
          });
        }
        return [];
      } catch (_notJson) {
        const htmlMsgs = extractStructuredMessagesFromHtml(bodyTxt);
        if (htmlMsgs.length > 0) return htmlMsgs;
        sawHtmlShell = isLikelyDynamicOrInteractiveWebmailHtml(bodyTxt);
      }
    }
  } catch (_dirErr) {}

  if (cdpReader && sawHtmlShell) {
    const cdpMsgs = await cdpReader(rawUrl, targetEmail, rawAccountLine).catch(() => []);
    if (Array.isArray(cdpMsgs) && cdpMsgs.length > 0) return cdpMsgs;
  }

  return [];
}

async function snapshotInboxBaseline(inboxUrl, fallbackEmail = "", opts = {}) {
  const messages = await fetchInboxMessagesFromUrl(inboxUrl, fallbackEmail, 5500, opts).catch(() => []);
  let maxId = 0;
  const seenKeys = new Set();
  const seenCodes = new Set();
  for (const m of messages) {
    if (m.id > maxId) maxId = m.id;
    seenKeys.add(m.key);
    if (m.otpCode) seenCodes.add(m.otpCode);
  }
  return {
    maxId,
    seenKeys,
    seenCodes,
    latestOtp: messages[0]?.otpCode || "",
    latestReceivedAt: messages[0]?.receivedAt || "",
    snapshotAt: Date.now(),
  };
}

/**
 * Polls the inbox URL for a NEW 5-8 digit verification code sent by Muse/Meta after login submission.
 */
async function pollFreshOtpFromInboxUrl(inboxUrl, fallbackEmailOrOpts = "", maybeOpts = {}) {
  const isSecondArgObj =
    fallbackEmailOrOpts && typeof fallbackEmailOrOpts === "object" && !Array.isArray(fallbackEmailOrOpts);
  const fallbackEmail = isSecondArgObj ? "" : String(fallbackEmailOrOpts || "");
  const opts = isSecondArgObj ? fallbackEmailOrOpts : maybeOpts || {};
  const {
    baseline = null,
    excludeCodes = new Set(),
    timeoutMs = 42000,
    pollIntervalMs = 2000,
    isCancelled = null,
    onTick = null,
    fetchFn = undefined,
    cdpReader = null,
    rawAccountLine = "",
  } = opts;
  const startMs = Date.now();
  const deadline = startMs + Math.max(4000, Number(timeoutMs) || 42000);
  const baseMaxId = Number(baseline?.maxId || 0);
  const baseKeys = baseline?.seenKeys instanceof Set ? baseline.seenKeys : new Set();
  const baseCodes = baseline?.seenCodes instanceof Set ? baseline.seenCodes : new Set();
  const rejected = excludeCodes instanceof Set ? excludeCodes : new Set(excludeCodes || []);

  let lastSeenCandidate = null;
  let pollCount = 0;

  while (Date.now() < deadline) {
    if (typeof isCancelled === "function" && isCancelled()) {
      return { ok: false, cancelled: true, error: "Đã dừng chờ mã OTP hộp thư." };
    }
    pollCount += 1;
    let messages = [];
    try {
      messages = await fetchInboxMessagesFromUrl(inboxUrl, fallbackEmail, 9500, {
        fetchFn,
        // Run live headless Chrome CDP reader on every other poll (or immediately when HTTP returns empty) so SPA/interactive webmails stay responsive
        cdpReader: cdpReader && (pollCount === 1 || pollCount % 2 === 0) ? cdpReader : null,
        rawAccountLine,
      });
    } catch (inboxErr) {
      if (inboxErr && inboxErr.fatalInboxError) {
        return {
          ok: false,
          fatal: true,
          code: "",
          error: inboxErr.message || "Lỗi xác thực hộp thư Email.",
        };
      }
      messages = [];
    }

    for (const msg of messages) {
      if (!msg.otpCode || rejected.has(msg.otpCode)) continue;
      lastSeenCandidate = msg;
      const isNewById = baseMaxId > 0 && msg.id > baseMaxId;
      const isNewByKey = !baseKeys.has(msg.key);
      const isNewByCode = baseline && baseCodes.size > 0 && !baseCodes.has(msg.otpCode);
      if (isNewById || isNewByKey || isNewByCode) {
        return {
          ok: true,
          code: msg.otpCode,
          messageId: msg.id || msg.rawId || 0,
          subject: msg.subject,
          isFresh: true,
        };
      }
    }

    // Fallback: if >= 13s elapsed with no brand-new message ID and there's an untried OTP in inbox
    // that either arrived within the last 4 minutes OR is on a static/dateless OTP portal without an old timestamp, try it once!
    if (
      lastSeenCandidate &&
      !rejected.has(lastSeenCandidate.otpCode) &&
      Date.now() - startMs >= 13000
    ) {
      let isRecentEnough = false;
      if (lastSeenCandidate.receivedAt) {
        const parsedTs = parseFlexibleMailTimestampMs(lastSeenCandidate.receivedAt);
        if (Number.isFinite(parsedTs)) {
          if (Math.abs(Date.now() - parsedTs) <= 4 * 60 * 1000) {
            isRecentEnough = true;
          }
        } else {
          isRecentEnough = true;
        }
      } else if (lastSeenCandidate.isMetaOrMuse || messages.length === 1) {
        // Dateless HTML / SPA OTP portal showing only the latest OTP
        isRecentEnough = true;
      }
      if (isRecentEnough) {
        return {
          ok: true,
          code: lastSeenCandidate.otpCode,
          messageId: lastSeenCandidate.id || lastSeenCandidate.rawId || 0,
          subject: lastSeenCandidate.subject,
          isFresh: false,
        };
      }
    }

    if (typeof onTick === "function") {
      try {
        onTick(Math.round((Date.now() - startMs) / 1000), pollCount);
      } catch (_e) {}
    }

    await new Promise((r) => setTimeout(r, pollIntervalMs));
  }

  return {
    ok: false,
    code: "",
    error: isLikeMmoVirtualInboxUrl(inboxUrl)
      ? "Chưa nhận được thư chứa mã OTP mới từ Muse.ai trên likemmo.tech."
      : "Chưa nhận được thư chứa mã OTP mới từ Muse.ai trong link hộp thư.",
  };
}

module.exports = {
  DEFAULT_MS_OAUTH_CLIENT_ID,
  LIKEMMO_DEFAULT_ORIGIN,
  normalizeBase32Secret,
  decodeBase32,
  generateTotpCode,
  fetchTotpFrom2faLive,
  resolveTotpCodeReliable,
  looksLikeInboxUrlToken,
  looksLikeMsClientId,
  looksLikeMsOAuthRefreshToken,
  isDummyPasswordPlaceholder,
  buildLikeMmoVirtualInboxUrl,
  extractLikeMmoAccountFromInboxUrl,
  isLikeMmoVirtualInboxUrl,
  extractEmailFromInboxUrl,
  resolveAccountInboxUrlFromTemplate,
  splitBulkCredentialRecords,
  parseBulkCredentialLines,
  extractOtpCodeFromText,
  extractMessagesFromArbitraryJson,
  extractStructuredMessagesFromHtml,
  parseFlexibleMailTimestampMs,
  fetchInboxMessagesFromUrl,
  snapshotInboxBaseline,
  pollFreshOtpFromInboxUrl,
};
