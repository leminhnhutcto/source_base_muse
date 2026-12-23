"use strict";

const fs = require("fs");
const os = require("os");
const net = require("net");
const path = require("path");
const crypto = require("crypto");
const { spawn } = require("child_process");

const PLATFORM_LABELS = {
  shopee: "Shopee",
  tiktok_shop: "TikTok Shop",
  lazada: "Lazada",
  tiki: "Tiki",
  amazon: "Amazon",
  aliexpress: "AliExpress",
  taobao_1688: "Taobao/1688",
  sendo: "Sendo",
  facebook: "Facebook Shop",
  instagram: "Instagram",
  website: "Website TMĐT",
};

const PLATFORM_SEARCH_HINTS = {
  shopee: "shopee.vn",
  tiktok_shop: "tiktok shop",
  lazada: "lazada.vn",
  tiki: "tiki.vn",
  amazon: "amazon.com",
  aliexpress: "aliexpress.com",
  taobao_1688: "taobao",
  sendo: "sendo.vn",
  facebook: "sản phẩm",
  instagram: "sản phẩm",
  website: "sản phẩm chính hãng",
};

const DESKTOP_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const SOCIAL_PREVIEW_UA =
  "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)";
const WHATSAPP_PREVIEW_UA = "WhatsApp/2.24.12.78 A";
const MAX_BATCH_PRODUCT_LINKS = 300;

function decodeHtmlEntities(str = "") {
  return String(str || "")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&nbsp;/gi, " ")
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    })
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    });
}

function decodeEscapedUrl(raw = "") {
  return String(raw || "")
    .replace(/\\u002F/gi, "/")
    .replace(/\\u0026/gi, "&")
    .replace(/\\u003D/gi, "=")
    .replace(/\\u003F/gi, "?")
    .replace(/\\\//g, "/")
    .trim();
}

function stripHtmlTags(raw = "") {
  return decodeHtmlEntities(
    String(raw || "")
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/(?:p|li|div|h[1-6]|tr)>/gi, "\n")
      .replace(/<[^>]+>/g, " ")
  )
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function detectProductPlatform(rawUrl = "") {
  const u = String(rawUrl || "").trim().toLowerCase();
  if (!u) return "website";
  if (
    /(?:^|\/\/|\.)(?:shopee\.(?:vn|com|sg|com\.my|co\.th|co\.id|ph|tw|com\.br|cl|com\.mx|com\.co)|shp\.ee|shope\.ee)\b/i.test(
      u
    )
  ) {
    return "shopee";
  }
  if (/(?:^|\/\/|\.)(?:tiktok\.com|vt\.tiktok\.com|vm\.tiktok\.com)\b/i.test(u)) {
    return "tiktok_shop";
  }
  if (/(?:^|\/\/|\.)(?:lazada\.(?:vn|com|sg|com\.my|co\.th|co\.id|com\.ph)|lzd\.co)\b/i.test(u)) {
    return "lazada";
  }
  if (/(?:^|\/\/|\.)(?:tiki\.vn|ti\.ki)\b/i.test(u)) {
    return "tiki";
  }
  if (/(?:^|\/\/|\.)(?:amazon\.[a-z.]+|amzn\.to|amzn\.eu)\b/i.test(u)) {
    return "amazon";
  }
  if (/(?:^|\/\/|\.)(?:aliexpress\.[a-z.]+)\b/i.test(u)) {
    return "aliexpress";
  }
  if (/(?:^|\/\/|\.)(?:taobao\.com|tmall\.com|1688\.com)\b/i.test(u)) {
    return "taobao_1688";
  }
  if (/(?:^|\/\/|\.)sendo\.vn\b/i.test(u)) {
    return "sendo";
  }
  if (/(?:^|\/\/|\.)(?:facebook\.com|fb\.com|fb\.watch)\b/i.test(u)) {
    return "facebook";
  }
  if (/(?:^|\/\/|\.)instagram\.com\b/i.test(u)) {
    return "instagram";
  }
  return "website";
}

function isShortlinkHost(rawUrl = "") {
  try {
    const host = new URL(String(rawUrl || "").trim()).hostname.toLowerCase();
    return (
      /^(?:s\.shopee\.[a-z.]+|(?:[a-z0-9-]+\.)?shp\.ee|(?:[a-z0-9-]+\.)?shope\.ee|vt\.tiktok\.com|vm\.tiktok\.com|s\.lazada\.[a-z.]+|c\.lazada\.[a-z.]+|lzd\.co|ti\.ki|amzn\.to|amzn\.eu|s\.click\.aliexpress\.com|a\.aliexpress\.com|bit\.ly|tinyurl\.com|t\.co|rebrand\.ly|shorten\.asia|atplink\.com|go\.isclix\.com|ecomobi\.com)$/i.test(
        host
      )
    );
  } catch (_e) {
    return false;
  }
}

function getPlatformDisplayLabel(platform = "") {
  return PLATFORM_LABELS[platform] || PLATFORM_LABELS.website;
}

/**
 * Unwraps nested affiliate / deep-link / login-next redirect URLs
 * (Shopee universal-link, Shopee `/buyer/login?next=...`, AccessTrade, Lazada, etc.)
 */
function unwrapProductRedirectUrl(rawUrl = "") {
  let cur = String(rawUrl || "").trim();
  for (let depth = 0; depth < 6; depth += 1) {
    try {
      const parsed = new URL(cur);
      const redir =
        parsed.searchParams.get("redir") ||
        parsed.searchParams.get("redirect") ||
        parsed.searchParams.get("redirect_url") ||
        parsed.searchParams.get("url") ||
        parsed.searchParams.get("ulp") ||
        parsed.searchParams.get("target") ||
        parsed.searchParams.get("dl_target_url") ||
        parsed.searchParams.get("af_web_dp") ||
        parsed.searchParams.get("af_dp") ||
        parsed.searchParams.get("next") ||
        parsed.searchParams.get("return_url") ||
        parsed.searchParams.get("OriginUrl") ||
        "";
      if (!redir) break;
      let next = String(redir).trim();
      if (next.startsWith("/") && !next.startsWith("//")) {
        next = new URL(next, parsed.origin).toString();
      } else if (/^[a-z]+:\/\//i.test(next) && !/^https?:\/\//i.test(next)) {
        const embedded = next.match(/https?%3A%2F%2F[^\s&]+/i);
        if (embedded) {
          next = decodeURIComponent(embedded[0]);
        } else {
          break;
        }
      }
      if (/^https?:\/\//i.test(next) && next !== cur) {
        cur = next;
        continue;
      }
      break;
    } catch (_e) {
      break;
    }
  }
  return cur;
}

function isAuthOrGateUrl(rawUrl = "") {
  return /\/(?:buyer\/login|user\/login|account\/login|passport|login\.html|traffic\/verify|verify\/captcha)\b/i.test(
    String(rawUrl || "")
  );
}

/**
 * Parses multi-line product link input while strictly preserving 1-to-1 item count (never silently dropping duplicates or bad lines).
 * Supports:
 * - Plain URLs per line (`https://...`)
 * - Multiple URLs on a single line (separated by spaces/commas/tabs or glued `https://...https://...`)
 * - Bare e-commerce domains without scheme (`s.shopee.vn/...`, `shope.ee/...`, `shopee.vn/...`, `vt.tiktok.com/...`, `lazada.vn/...`, `tiki.vn/...`)
 * - `"Tên gợi ý | https://..."` per line
 * - Invalid non-URL lines (flagged with `invalidUrl: true` so the caller can report exact line errors instead of losing count!)
 */
function parseProductLinksFromText(rawInput, options = {}) {
  const includeInvalid = Boolean(options.includeInvalid);
  const rawLines = Array.isArray(rawInput)
    ? rawInput
    : String(rawInput || "")
        .replace(/^\uFEFF/, "")
        .split(/\r?\n/);

  const items = [];
  let lineNumber = 0;

  for (const rawLine of rawLines) {
    lineNumber += 1;
    let line = String(rawLine || "").trim();
    if (!line || line.startsWith("#")) continue;

    // Split accidentally glued URLs like `https://s.shopee.vn/abc1https://s.shopee.vn/abc2`
    line = line.replace(/(https?:\/\/[^\s"'<>|]+?)(?=https?:\/\/)/gi, "$1 ");

    let titleHint = "";
    let urlScanPart = line;
    const pipeIdx = line.indexOf("|");
    if (pipeIdx > 0) {
      const beforePipe = line.slice(0, pipeIdx).trim();
      const afterPipe = line.slice(pipeIdx + 1).trim();
      if (!/https?:\/\//i.test(beforePipe) && afterPipe) {
        titleHint = beforePipe.replace(/^\s*(?:\d+[.)\-:]|[-*•])\s*/, "").trim();
        urlScanPart = afterPipe;
      }
    }

    // Match explicit http/https URLs first
    const urlMatches = [...urlScanPart.matchAll(/https?:\/\/[^\s"'<>|,;]+/gi)].map((m) => m[0]);

    // If no explicit scheme, check for bare domain URLs (e.g. `s.shopee.vn/xxx`, `shope.ee/xxx`, `www.lazada.vn/...`)
    if (urlMatches.length === 0) {
      const strippedPrefix = urlScanPart.replace(/^\s*(?:\d+[.)\-:]|[-*•])\s*/, "").trim();
      const bareMatches = [
        ...strippedPrefix.matchAll(
          /(?:^|\s)((?:[a-z0-9-]+\.)+(?:vn|com|net|org|ee|co|ki|to|eu|asia|shop|store)\/[^\s"'<>|,;]+)/gi
        ),
      ].map((m) => `https://${m[1].trim()}`);
      if (bareMatches.length > 0) {
        urlMatches.push(...bareMatches);
      }
    }

    if (urlMatches.length === 0) {
      if (includeInvalid) {
        items.push({
          inputIndex: items.length + 1,
          lineNumber,
          originalUrl: line.slice(0, 180),
          url: "",
          titleHint,
          platform: "website",
          invalidUrl: true,
          error: `Dòng #${lineNumber}: Không phải đường link hợp lệ (thiếu http/https hoặc sai định dạng URL).`,
        });
      }
      continue;
    }

    for (const matched of urlMatches) {
      const rawUrl = matched.replace(/[),.;]+$/, "").trim();
      let isValidHttpUrl = false;
      try {
        const parsedObj = new URL(rawUrl);
        isValidHttpUrl =
          (parsedObj.protocol === "http:" || parsedObj.protocol === "https:") &&
          Boolean(parsedObj.hostname && (parsedObj.hostname === "localhost" || parsedObj.hostname.includes(".")));
      } catch (_e) {
        isValidHttpUrl = false;
      }

      if (!isValidHttpUrl) {
        if (includeInvalid) {
          items.push({
            inputIndex: items.length + 1,
            lineNumber,
            originalUrl: rawUrl,
            url: "",
            titleHint,
            platform: "website",
            invalidUrl: true,
            error: `Dòng #${lineNumber}: Đường link "${rawUrl.slice(0, 80)}" sai cú pháp tên miền.`,
          });
        }
        continue;
      }

      const unwrapped = unwrapProductRedirectUrl(rawUrl);
      items.push({
        inputIndex: items.length + 1,
        lineNumber,
        originalUrl: rawUrl,
        url: unwrapped,
        titleHint,
        platform: detectProductPlatform(unwrapped),
        invalidUrl: false,
      });
    }
  }

  return items;
}

function cleanProductTitleText(rawTitle = "") {
  let s = decodeHtmlEntities(String(rawTitle || ""))
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!s) return "";

  const noisePatterns = [
    /^Amazon\.[a-z.]+\s*:\s*/i,
    /\s*[|\-–—]\s*(?:Shopee|Lazada|Tiki|Sendo|TikTok\s*Shop|TikTok|Amazon|AliExpress)[^|\-–—]*$/i,
    /^(?:Mua\s+online|Mua\s+ngay|Mua)\s+/i,
    /\s+giá\s+(?:tốt|rẻ|ưu\s+đãi)\s+(?:nhất\s+)?tại\s+(?:Tiki|Lazada|Shopee).*$/i,
    /\s+chính\s+hãng\s+giá\s+tốt\s+tại\s+(?:Tiki|Lazada|Shopee).*$/i,
    /\s*[|\-–—]\s*Mua\s+và\s+bán\s+trên.*$/i,
  ];
  for (const re of noisePatterns) {
    s = s.replace(re, "").trim();
  }

  if (
    /^(?:shopee\s*việt\s*nam|shopee|lazada\.?vn?|lazada\s*việt\s*nam|tiktok|tiktok\s*shop|tiki\.?vn?|tiki\s*-?\s*mua\s*hàng.*|amazon\.?com?|facebook|instagram|log\s*in|đăng\s*nhập.*|verify.*|just\s*a\s*moment.*|access\s*denied.*|403\s*forbidden|error|robot\s*or\s*human\??)$/i.test(
      s
    ) ||
    /(?:we're\s+sorry|posed\s+a\s+threat|has\s+been\s+blocked|access\s+denied|403\s+forbidden|404\s+not\s+found|page\s+not\s+found|không\s+tìm\s+thấy\s+trang|sản\s+phẩm\s+(?:này\s+)?không\s+(?:còn\s+)?tồn\s+tại|attention\s+required|pardon\s+our\s+interruption|security\s+check|captcha)/i.test(
      s
    )
  ) {
    return "";
  }
  return s.slice(0, 220);
}

function extractProductTitleFromUrlSlug(rawUrl = "") {
  try {
    const unwrapped = unwrapProductRedirectUrl(rawUrl);
    if (isShortlinkHost(unwrapped)) return "";

    const u = new URL(unwrapped);
    const decodedPath = decodeURIComponent(u.pathname || "");
    const segments = decodedPath
      .split("/")
      .map((seg) => seg.trim())
      .filter(Boolean);
    if (!segments.length) return "";

    // Shopee `/product/<shopId>/<itemId>` or `/opaanlp/<shopId>/<itemId>` has no descriptive slug
    if (
      segments.length >= 3 &&
      /^(?:product|opaanlp)$/i.test(segments[0]) &&
      /^\d+$/.test(segments[1]) &&
      /^\d+$/.test(segments[2])
    ) {
      return "";
    }

    let candidate = "";
    for (let i = segments.length - 1; i >= 0; i -= 1) {
      const seg = segments[i];
      if (
        /^(?:dp|gp|product|products|item|items|p|shop|share-video|video|buyer|login|universal-link|opaanlp|an_redir|redir|redirect|deep_link|deeplink|share|shortlink|s|t|v)$/i.test(
          seg
        )
      ) {
        continue;
      }
      if (/^[B0-9][A-Z0-9]{9}$/.test(seg) || /^\d+$/.test(seg) || /^i\d+(?:-s\d+)?(?:\.html?)?$/i.test(seg)) {
        continue;
      }
      // Skip opaque shortlink hashes like `s.abcdE`, `6fX9kL2mQp`, `ZS2xY9aBc` (single token without `-`/`_`/spaces that mixes digits or camelCase)
      const strippedExt = seg
        .replace(/(?:-|\.)i\.\d+\.\d+$/i, "")
        .replace(/-i\d+(?:-s\d+)?(?:\.html?)?$/i, "")
        .replace(/-p\d+(?:\.html?)?$/i, "")
        .replace(/\.(?:html?|php|aspx?)$/i, "");
      if (
        !/[\s\-_]/.test(strippedExt) &&
        (/^(?:s\.|ZS)[A-Za-z0-9._-]{3,24}$/.test(strippedExt) ||
          (/^[A-Za-z0-9]{5,22}$/.test(strippedExt) &&
            (/\d/.test(strippedExt) || (/[a-z]/.test(strippedExt) && /[A-Z]/.test(strippedExt)))))
      ) {
        continue;
      }
      candidate = seg;
      if (seg.length >= 10) break;
    }
    if (!candidate) return "";

    candidate = candidate
      .replace(/(?:-|\.)i\.\d+\.\d+$/i, "")
      .replace(/-i\d+(?:-s\d+)?(?:\.html?)?$/i, "")
      .replace(/-p\d+(?:\.html?)?$/i, "")
      .replace(/\.(?:html?|php|aspx?)$/i, "")
      .replace(/[-_]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();

    if (candidate.length < 4 || /^\d+$/.test(candidate)) return "";
    return cleanProductTitleText(candidate);
  } catch (_e) {
    return "";
  }
}

function extractPlatformItemId(rawUrl = "", platform = "") {
  const u = unwrapProductRedirectUrl(rawUrl);
  const plat = platform || detectProductPlatform(u);
  if (plat === "shopee") {
    const mSlug = u.match(/i\.(\d{4,16})\.(\d{5,20})/i);
    if (mSlug) return { shopId: mSlug[1], itemId: mSlug[2] };
    const mPath = u.match(/\/product\/(\d{4,16})\/(\d{5,20})/i);
    if (mPath) return { shopId: mPath[1], itemId: mPath[2] };
    const mOp = u.match(/\/opaanlp\/(\d{4,16})\/(\d{5,20})/i);
    if (mOp) return { shopId: mOp[1], itemId: mOp[2] };
  } else if (plat === "tiki") {
    const m = u.match(/-p(\d{4,18})(?:\.html|[/?#]|$)/i);
    if (m) return { itemId: m[1] };
  } else if (plat === "lazada") {
    const m = u.match(/[-/]i(\d{5,20})(?:-s(\d+))?(?:\.html|[/?#]|$)/i);
    if (m) return { itemId: m[1], skuId: m[2] || "" };
  } else if (plat === "amazon") {
    const m = u.match(/\/(?:dp|gp\/product)\/([A-Z0-9]{10})\b/i);
    if (m) return { itemId: m[1] };
  } else if (plat === "tiktok_shop") {
    const m = u.match(/\/(?:product|view\/product)\/(\d{10,24})\b/i);
    if (m) return { itemId: m[1] };
  }
  return null;
}

function isRejectedNonProductImageUrl(imgUrl = "") {
  const s = String(imgUrl || "").trim().toLowerCase();
  if (!s || (!s.startsWith("http://") && !s.startsWith("https://"))) return true;
  if (/\.(?:svg|ico|gif|mp4|webm|js|css|woff2?)(?:[?#]|$)/i.test(s)) return true;
  if (
    /(?:logo|favicon|icon_favicon|sprite|avatar|icon[-_]|[-_]icon\.|badge|banner[-_]top|placeholder|blank\.|1x1|pixel|deo\.shopeemobile\.com|shopee-pcmall-live|shopee-mobilemall-live|laz-img-cdn\.alicdn\.com\/tfs\/|lazcdn\.com\/g\/tps\/|slatic\.net\/tps\/|\/ims-web\/|\/us\/domino\/|tb1t7k2d8cw3kvjszfuxxcaopxa|brickv2og|appstore\.png|playstore\.png|google-play|app-store|bo-cong-thuong|bct\.png|qrcode|qr-code|zalopay|vnpay|shopeepay)/i.test(
      s
    )
  ) {
    return true;
  }
  // Reject tiny fixed-dimension UI icons in URLs like `_32x32` or `_40x40` or `/w48/`
  if (/(?:_|\/)(?:16x16|24x24|32x32|36x36|40x40|48x48|50x50|60x60|64x64)(?:q\d+)?(?:\.|\/|$)/i.test(s)) {
    return true;
  }
  return false;
}

/**
 * Normalizes and upgrades e-commerce thumbnail URLs to high-resolution product photos.
 */
function normalizeCandidateImageUrl(rawImg = "", baseUrl = "") {
  let s = decodeEscapedUrl(decodeHtmlEntities(String(rawImg || "").trim()));
  if (!s) return "";
  if (s.startsWith("//")) {
    s = `https:${s}`;
  } else if (s.startsWith("/") && baseUrl) {
    try {
      s = new URL(s, baseUrl).toString();
    } catch (_e) {
      return "";
    }
  } else if (/^(?:[a-z]{2}-)?[0-9a-zA-Z_-]{20,80}$/.test(s) && !s.includes("/") && !s.includes(".")) {
    // Raw Shopee image hash ID
    s = `https://down-vn.img.susercontent.com/file/${s}`;
  }

  if (isRejectedNonProductImageUrl(s)) return "";

  // 1. Shopee CDN: strip `_tn` thumbnail suffix for full HD image
  if (/(?:susercontent\.com|cf\.shopee\.[a-z.]+)\/file\//i.test(s)) {
    s = s.replace(/_tn(?=$|[?#])/i, "");
  }

  // 2. Lazada CDN (`img.lazcdn.com/g/p/...` or `*.slatic.net/p/...`): upgrade small `_200x200q80.jpg_.webp` -> `_720x720q80.jpg`
  if (/(?:lazcdn\.com|slatic\.net)\/(?:g\/)?p\//i.test(s)) {
    s = s.replace(/(\.(?:jpg|jpeg|png|webp))_\.webp(?=$|[?#])/i, "$1");
    s = s.replace(/_(\d{2,3})x\1q\d+(\.(?:jpg|jpeg|png|webp))(?=$|[?#])/i, (_m, dim, ext) => {
      return Number(dim) < 600 ? `_720x720q80${ext}` : _m;
    });
  }

  // 3. Tiki CDN (`salt.tikicdn.com/cache/280x280/ts/product/...`): upgrade to `w1200`
  if (/salt\.tikicdn\.com\/cache\/[^/]+\/ts\/product\//i.test(s)) {
    s = s.replace(/\/cache\/[^/]+\/ts\/product\//i, "/cache/w1200/ts/product/");
  }

  // 4. Amazon CDN (`m.media-amazon.com/images/I/...`): upgrade small modifiers to `_AC_SL1200_`
  if (/m\.media-amazon\.com\/images\/I\//i.test(s)) {
    s = s.replace(/\._(?:AC_)?(?:S[XYU]\d+|SS\d+|SR\d+,\d+|UX\d+|UY\d+|UL\d+)_\./i, "._AC_SL1200_.");
  }

  // 5. AliExpress CDN (`ae01.alicdn.com/kf/...jpg_220x220.jpg`): strip trailing thumbnail resize suffix
  if (/alicdn\.com\/kf\//i.test(s)) {
    s = s.replace(/(\.(?:jpg|jpeg|png))_\d+x\d+[^/?#]*$/i, "$1");
  }

  if (isRejectedNonProductImageUrl(s)) return "";
  return s;
}

function extractMetaTagValues(html = "", keys = []) {
  const results = [];
  if (!html || !keys.length) return results;
  const lowerKeys = new Set(keys.map((k) => String(k).toLowerCase()));
  const metaTags = html.match(/<meta\s+[^>]*>/gi) || [];
  for (const tag of metaTags) {
    const propMatch =
      tag.match(/\b(?:property|name|itemprop)\s*=\s*["']([^"']+)["']/i) || [];
    const contentMatch = tag.match(/\bcontent\s*=\s*["']([^"']+)["']/i) || [];
    const key = String(propMatch[1] || "").trim().toLowerCase();
    const val = decodeHtmlEntities(String(contentMatch[1] || "").trim());
    if (key && val && lowerKeys.has(key)) {
      results.push(val);
    }
  }
  return results;
}

function formatPriceDisplay(priceRaw, currencyRaw = "") {
  if (priceRaw === undefined || priceRaw === null || priceRaw === "") return "";
  let num = Number(String(priceRaw).replace(/[^\d.]/g, ""));
  const cur = String(currencyRaw || "").toUpperCase().trim();
  if (!Number.isFinite(num) || num <= 0) return "";
  if ((cur === "VND" || !cur) && num >= 1000000000) {
    num = Math.round(num / 100000);
  }
  if (cur === "VND" || (!cur && num >= 1000)) {
    return `${Math.round(num).toLocaleString("vi-VN")}đ`;
  }
  if (cur === "USD") {
    return `$${num.toFixed(2)}`;
  }
  return `${num}${cur ? ` ${cur}` : ""}`;
}

/**
 * Walks an arbitrary JSON object (hydration state or passive XHR response) to extract product title, description, price & image URLs.
 */
function extractProductFieldsFromJsonNode(rootNode, pageUrl = "", out) {
  const walk = (node, depth = 0) => {
    if (!node || typeof node !== "object" || depth > 12) return;
    if (Array.isArray(node)) {
      for (let i = 0; i < Math.min(node.length, 30); i += 1) {
        walk(node[i], depth + 1);
      }
      return;
    }
    if (typeof node.item_name === "string" || typeof node.productName === "string") {
      const cleaned = cleanProductTitleText(node.item_name || node.productName);
      if (!out.title && cleaned.length >= 3) out.title = cleaned;
    }
    if (
      (node.itemid || node.item_id || node.product_id || node.productId || node.sku || node.spid) &&
      (typeof node.name === "string" || typeof node.title === "string")
    ) {
      const cleaned = cleanProductTitleText(node.name || node.title);
      if (!out.title && cleaned.length >= 3) out.title = cleaned;
      if (!out.description || out.description.length < 80) {
        const desc = stripHtmlTags(node.description || node.short_description || "");
        if (desc.length >= 10) out.description = desc.slice(0, 900);
      }
    }
    if (!out.priceText && (node.price || node.salePrice || node.price_min)) {
      const pVal =
        typeof node.price === "object"
          ? node.price.value || node.price.amount || node.price.sale_price
          : node.price || node.salePrice || node.price_min;
      out.priceText = formatPriceDisplay(pVal, node.currency || "");
    }
    if (Array.isArray(node.images)) {
      for (const img of node.images.slice(0, 10)) {
        const raw =
          typeof img === "string"
            ? img
            : img?.base_url || img?.large_url || img?.url || img?.src || img?.thumb_url || "";
        const norm = normalizeCandidateImageUrl(raw, pageUrl);
        if (norm && !out.imageUrls.includes(norm)) out.imageUrls.push(norm);
      }
    }
    for (const imgKey of [
      "image",
      "cover",
      "main_image",
      "thumb_url",
      "thumbnail_url",
      "pic_url",
      "productImage",
      "imgUrl",
    ]) {
      const val = node[imgKey];
      if (!val) continue;
      const raw = typeof val === "string" ? val : val?.url || val?.src || val?.base_url || "";
      const norm = normalizeCandidateImageUrl(raw, pageUrl);
      if (norm && !out.imageUrls.includes(norm)) out.imageUrls.push(norm);
    }
    for (const [k, v] of Object.entries(node)) {
      if (v && typeof v === "object" && k !== "images") {
        walk(v, depth + 1);
      }
    }
  };
  walk(rootNode, 0);
}

/**
 * Extracts structured product title, description, brand, price, highlights, and product image URLs
 * from HTML (JSON-LD Product, Next.js/Hydration JSON, OpenGraph, Twitter Cards, and platform CDN tags).
 */
function extractProductDataFromHtml(html = "", pageUrl = "", platform = "") {
  const detPlatform = platform || detectProductPlatform(pageUrl);
  const out = {
    platform: detPlatform,
    platformLabel: getPlatformDisplayLabel(detPlatform),
    title: "",
    description: "",
    brand: "",
    priceText: "",
    highlights: [],
    imageUrls: [],
  };
  if (!html) return out;

  const pushImage = (raw) => {
    if (!raw) return;
    if (Array.isArray(raw)) {
      for (const item of raw) pushImage(item);
      return;
    }
    if (typeof raw === "object") {
      pushImage(raw.url || raw.contentUrl || raw.src || raw.base_url || raw.large_url || "");
      return;
    }
    const norm = normalizeCandidateImageUrl(String(raw), pageUrl);
    if (norm && !out.imageUrls.includes(norm)) {
      out.imageUrls.push(norm);
    }
  };

  const considerTitle = (raw) => {
    if (out.title) return;
    const cleaned = cleanProductTitleText(raw);
    if (cleaned && cleaned.length >= 3) {
      out.title = cleaned;
    }
  };

  const considerDesc = (raw) => {
    if (out.description && out.description.length >= 80) return;
    const cleaned = stripHtmlTags(raw);
    if (cleaned && cleaned.length >= 10) {
      out.description = cleaned.slice(0, 900);
    }
  };

  // 1. Parse <script type="application/ld+json">
  for (const m of html.matchAll(
    /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi
  )) {
    try {
      const parsed = JSON.parse(m[1].trim());
      const visitLd = (node) => {
        if (!node || typeof node !== "object") return;
        if (Array.isArray(node)) {
          node.forEach(visitLd);
          return;
        }
        if (Array.isArray(node["@graph"])) {
          node["@graph"].forEach(visitLd);
        }
        const t = node["@type"];
        const types = Array.isArray(t)
          ? t.map((x) => String(x).toLowerCase())
          : [String(t || "").toLowerCase()];
        if (types.some((x) => x.includes("product"))) {
          considerTitle(node.name);
          considerDesc(node.description);
          if (!out.brand && node.brand) {
            out.brand = cleanProductTitleText(
              typeof node.brand === "string" ? node.brand : node.brand.name || ""
            ).slice(0, 60);
          }
          pushImage(node.image);
          const offers = Array.isArray(node.offers) ? node.offers[0] : node.offers;
          if (!out.priceText && offers && typeof offers === "object") {
            out.priceText = formatPriceDisplay(
              offers.price ?? offers.lowPrice ?? offers.highPrice,
              offers.priceCurrency
            );
          }
        }
      };
      visitLd(parsed);
    } catch (_e) {
      // ignore malformed JSON-LD block
    }
  }

  // 2. Parse Next.js / Hydration JSON (__NEXT_DATA__, __INITIAL_STATE__, __UNIVERSAL_DATA_FOR_REHYDRATION__)
  const scriptJsonRegexes = [
    /<script[^>]+id=["'](?:__NEXT_DATA__|__UNIVERSAL_DATA_FOR_REHYDRATION__|SIGI_STATE)["'][^>]*>([\s\S]*?)<\/script>/gi,
    /window\.__(?:INITIAL_STATE|PRELOADED_STATE|INIT_DATA|SSR_DATA|moduleData)__\s*=\s*(\{[\s\S]*?\})\s*;?\s*<\/script>/gi,
  ];
  for (const re of scriptJsonRegexes) {
    for (const m of html.matchAll(re)) {
      try {
        extractProductFieldsFromJsonNode(JSON.parse(m[1].trim()), pageUrl, out);
      } catch (_e) {
        // ignore
      }
    }
  }

  // 3. OpenGraph & Twitter Meta Tags
  const ogTitles = extractMetaTagValues(html, ["og:title", "twitter:title", "title"]);
  for (const t of ogTitles) considerTitle(t);

  const ogDescs = extractMetaTagValues(html, ["og:description", "twitter:description", "description"]);
  for (const d of ogDescs) considerDesc(d);

  const ogImages = extractMetaTagValues(html, [
    "og:image:secure_url",
    "og:image",
    "og:image:url",
    "twitter:image",
    "twitter:image:src",
  ]);
  for (const img of ogImages) pushImage(img);

  if (!out.priceText) {
    const ogPrice = extractMetaTagValues(html, ["product:price:amount", "og:price:amount"])[0] || "";
    const ogCurr = extractMetaTagValues(html, ["product:price:currency", "og:price:currency"])[0] || "";
    if (ogPrice) out.priceText = formatPriceDisplay(ogPrice, ogCurr);
  }

  // 4. <title> and <h1> fallbacks
  if (!out.title) {
    const h1M = html.match(/<h1[^>]*>([\s\S]{3,300}?)<\/h1>/i);
    if (h1M) considerTitle(stripHtmlTags(h1M[1]));
  }
  if (!out.title) {
    const titleM = html.match(/<title[^>]*>([\s\S]{3,300}?)<\/title>/i);
    if (titleM) considerTitle(stripHtmlTags(titleM[1]));
  }

  // 5. Platform-specific high-res gallery images in HTML
  const platformImgRegexes = [
    // Shopee CDN
    /https?:(?:\/\/|\\\/\\\/)(?:down-[a-z0-9-]+\.img\.susercontent\.com|cf\.shopee\.[a-z.]+)(?:\/|\\\/)file(?:\/|\\\/)[a-zA-Z0-9_-]{18,90}/gi,
    // Lazada lazcdn & slatic product CDN
    /https?:(?:\/\/|\\\/\\\/)(?:[a-z0-9.-]*lazcdn\.com(?:\/|\\\/)g(?:\/|\\\/)p|[a-z0-9.-]*slatic\.net(?:\/|\\\/)p)(?:\/|\\\/)[^\s"'<>\\]+\.(?:jpg|jpeg|png|webp)/gi,
    // Tiki tikicdn product images
    /https?:(?:\/\/|\\\/\\\/)salt\.tikicdn\.com(?:\/|\\\/)[^\s"'<>\\]*\/ts\/product\/[^\s"'<>\\]+\.(?:jpg|jpeg|png|webp)/gi,
    // TikTok Shop oec / ibyteimg product CDN
    /https?:(?:\/\/|\\\/\\\/)p\d+-(?:oec|shop)[a-z0-9-]*\.(?:ibyteimg|tiktokcdn)\.com(?:\/|\\\/)[^\s"'<>\\]+/gi,
    // Amazon hiRes / large
    /"(?:hiRes|large)"\s*:\s*"(https:\/\/m\.media-amazon\.com\/images\/I\/[^"]+)"/gi,
    // AliExpress alicdn
    /https?:(?:\/\/|\\\/\\\/)ae0[1-9]\.alicdn\.com(?:\/|\\\/)kf(?:\/|\\\/)[^\s"'<>\\]+\.(?:jpg|jpeg|png|webp)/gi,
  ];
  for (const re of platformImgRegexes) {
    for (const m of html.matchAll(re)) {
      pushImage(m[1] || m[0]);
      if (out.imageUrls.length >= 12) break;
    }
  }

  // Generic <img> tags fallback if still 0 images
  if (out.imageUrls.length === 0) {
    for (const m of html.matchAll(
      /<img\s+[^>]*?(?:data-zoom-image|data-large_image|data-src|src)=["']([^"']+)["'][^>]*>/gi
    )) {
      pushImage(m[1]);
      if (out.imageUrls.length >= 8) break;
    }
  }

  if (out.description) {
    const lines = out.description
      .split(/(?:\r?\n|[•●✓✔✦▪]|(?<=[.!?])\s+)/)
      .map((s) => s.replace(/^[\s\-–—*:]+/, "").trim())
      .filter((s) => s.length >= 10 && s.length <= 140);
    out.highlights = lines.slice(0, 4);
  }

  return out;
}

/**
 * Walks HTTP redirects hop-by-hop so affiliate/short links (e.g. `s.shopee.vn`, `shp.ee`, `shope.ee`, `vt.tiktok.com`, `lzd.co`, `ti.ki`)
 * reveal their real product URL BEFORE any subsequent login-wall redirect.
 */
async function resolveFinalProductUrl(startUrl, timeoutMs = 10000) {
  let curUrl = unwrapProductRedirectUrl(startUrl);
  const visited = [curUrl];
  let bestProductUrl = curUrl;
  let lastHtml = "";
  let lastStatus = 0;
  let lastFetchError = "";
  let hitAuthGate = false;

  for (let hop = 0; hop < 8; hop += 1) {
    try {
      const res = await fetch(curUrl, {
        method: "GET",
        redirect: "manual",
        headers: {
          "User-Agent": DESKTOP_UA,
          Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          "Accept-Language": "vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7",
        },
        signal: AbortSignal.timeout(Math.max(3500, Math.round(timeoutMs / 1.3))),
      });
      lastStatus = res.status;

      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get("location");
        if (!loc) break;
        const nextRaw = new URL(loc, curUrl).toString();
        const nextUnwrapped = unwrapProductRedirectUrl(nextRaw);
        visited.push(nextUnwrapped);
        if (isAuthOrGateUrl(nextRaw)) {
          hitAuthGate = true;
        }
        if (!isAuthOrGateUrl(nextUnwrapped)) {
          bestProductUrl = nextUnwrapped;
        }
        if (isAuthOrGateUrl(nextRaw) && nextUnwrapped === nextRaw) {
          // Stop before following into an unauthenticated login page so we preserve bestProductUrl
          break;
        }
        curUrl = nextUnwrapped;
        continue;
      }

      if (isAuthOrGateUrl(curUrl)) {
        hitAuthGate = true;
      } else {
        bestProductUrl = curUrl;
      }
      const ct = String(res.headers.get("content-type") || "").toLowerCase();
      lastHtml =
        ct.includes("html") || ct.includes("json") || ct.includes("text") ? await res.text() : "";

      // Check for HTML meta-refresh or JS redirect URL embedded in short-link landing pages (e.g. s.shopee.vn / shope.ee / s.lazada.vn / vt.tiktok.com)
      if (lastHtml && lastHtml.length < 250000) {
        let candidateRedirect = "";
        const metaRefresh =
          lastHtml.match(
            /<meta[^>]+http-equiv=["']refresh["'][^>]+content=["'][^"']*url=([^"'>\s]+)["']/i
          ) ||
          lastHtml.match(
            /<meta[^>]+content=["'][^"']*;\s*url=([^"'>\s]+)["'][^>]+http-equiv=["']refresh["']/i
          );
        if (metaRefresh && metaRefresh[1]) {
          candidateRedirect = decodeHtmlEntities(metaRefresh[1]);
        } else if (isShortlinkHost(curUrl) || lastHtml.length < 45000) {
          const jsRedir =
            lastHtml.match(
              /(?:window\.)?location(?:\.href|\.replace|\s*=)\s*\(?\s*["'](https?:\/\/[^"'<>\\\s]+)["']/i
            ) ||
            lastHtml.match(
              /"(?:origin_link|original_url|target_url|redirect_url|long_url)"\s*:\s*"(https?:[^"]+)"/i
            ) ||
            (isShortlinkHost(curUrl)
              ? lastHtml.match(
                  /(https?:(?:\/\/|\\\/\\\/)(?:shopee\.vn\/(?:product|opaanlp|universal-link|[^\s"'<>\\]+-i\.\d+\.\d+)|(?:www\.)?lazada\.vn\/products\/|(?:www\.)?tiki\.vn\/|(?:www\.|shop\.)?tiktok\.com\/)[^\s"'<>\\]*)/i
                )
              : null);
          if (jsRedir && jsRedir[1]) {
            candidateRedirect = decodeEscapedUrl(decodeHtmlEntities(jsRedir[1]));
          }
        }

        if (candidateRedirect) {
          try {
            const refreshed = unwrapProductRedirectUrl(new URL(candidateRedirect, curUrl).toString());
            if (/^https?:\/\//i.test(refreshed) && !visited.includes(refreshed)) {
              visited.push(refreshed);
              if (!isAuthOrGateUrl(refreshed)) bestProductUrl = refreshed;
              curUrl = refreshed;
              continue;
            }
          } catch (_e) {
            // ignore malformed candidate redirect
          }
        }
      }
      break;
    } catch (err) {
      lastFetchError = String(err?.cause?.code || err?.code || err?.name || err?.message || "FETCH_ERROR");
      break;
    }
  }

  return {
    finalUrl: bestProductUrl || curUrl,
    visitedUrls: visited,
    html: lastHtml,
    status: lastStatus,
    fetchError: lastFetchError,
    hitAuthGate,
  };
}

async function tryFetchTikiPublicApi(productUrl) {
  const m = String(productUrl || "").match(/-p(\d{4,18})(?:\.html|[/?#]|$)/i);
  if (!m || !m[1]) return null;
  try {
    const spidMatch = String(productUrl || "").match(/[?&]spid=(\d+)/i);
    const qs = spidMatch ? `?spid=${spidMatch[1]}` : "";
    const apiRes = await fetch(`https://tiki.vn/api/v2/products/${m[1]}${qs}`, {
      headers: {
        "User-Agent": DESKTOP_UA,
        Accept: "application/json",
        Referer: productUrl,
      },
      signal: AbortSignal.timeout(8000),
    });
    if (!apiRes.ok) return null;
    const d = await apiRes.json();
    if (!d || !d.name) return null;
    const imgs = (Array.isArray(d.images) ? d.images : [])
      .map((im) =>
        normalizeCandidateImageUrl(im?.base_url || im?.large_url || im?.medium_url || "", productUrl)
      )
      .filter(Boolean);
    const desc = stripHtmlTags(d.short_description || d.description || "");
    return {
      platform: "tiki",
      platformLabel: "Tiki",
      title: cleanProductTitleText(d.name),
      description: desc.slice(0, 800),
      brand: cleanProductTitleText(d.brand?.name || ""),
      priceText: formatPriceDisplay(d.price || d.list_price, "VND"),
      highlights: desc
        ? desc
            .split(/(?:\r?\n|[•✓]|(?<=[.!?])\s+)/)
            .map((x) => x.trim())
            .filter((x) => x.length >= 10 && x.length <= 140)
            .slice(0, 4)
        : [],
      imageUrls: imgs.slice(0, 8),
    };
  } catch (_e) {
    return null;
  }
}

async function tryFetchShopifyProductJson(productUrl) {
  try {
    const u = new URL(productUrl);
    const m = u.pathname.match(/\/products\/([a-zA-Z0-9_-]{2,140})(?:\/|$)/i);
    if (!m || !m[1]) return null;
    const jsonUrl = `${u.origin}/products/${m[1]}.json`;
    const res = await fetch(jsonUrl, {
      headers: {
        "User-Agent": DESKTOP_UA,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok) return null;
    const ct = String(res.headers.get("content-type") || "").toLowerCase();
    if (!ct.includes("json")) return null;
    const data = await res.json();
    const p = data?.product;
    if (!p || !p.title) return null;
    const imgs = (Array.isArray(p.images) ? p.images : [])
      .map((im) => normalizeCandidateImageUrl(im?.src || "", productUrl))
      .filter(Boolean);
    const desc = stripHtmlTags(p.body_html || "");
    const priceVal = Array.isArray(p.variants) && p.variants[0] ? p.variants[0].price : "";
    return {
      platform: "website",
      platformLabel: "Website TMĐT",
      title: cleanProductTitleText(p.title),
      description: desc.slice(0, 800),
      brand: cleanProductTitleText(p.vendor || ""),
      priceText: formatPriceDisplay(priceVal, ""),
      highlights: desc
        ? desc
            .split(/(?:\r?\n|[•✓]|(?<=[.!?])\s+)/)
            .map((x) => x.trim())
            .filter((x) => x.length >= 10 && x.length <= 140)
            .slice(0, 4)
        : [],
      imageUrls: imgs.slice(0, 8),
    };
  } catch (_e) {
    return null;
  }
}

async function tryFetchTikTokOembed(productUrl) {
  try {
    const res = await fetch(
      `https://www.tiktok.com/oembed?url=${encodeURIComponent(productUrl)}`,
      {
        headers: { "User-Agent": DESKTOP_UA, Accept: "application/json" },
        signal: AbortSignal.timeout(7000),
      }
    );
    if (!res.ok) return null;
    const d = await res.json();
    if (!d || (!d.title && !d.thumbnail_url)) return null;
    const normThumb = d.thumbnail_url ? normalizeCandidateImageUrl(d.thumbnail_url, productUrl) : "";
    return {
      title: cleanProductTitleText(d.title || ""),
      imageUrls: normThumb ? [normThumb] : [],
      author: d.author_name || "",
    };
  } catch (_e) {
    return null;
  }
}

function findLocalBrowserExecutable(engine) {
  if (engine && engine.chromePath && fs.existsSync(engine.chromePath)) {
    return engine.chromePath;
  }
  const envPath = process.env.CHROME_PATH || process.env.GOOGLE_CHROME_BIN || "";
  if (envPath && fs.existsSync(envPath)) return envPath;

  const candidates =
    process.platform === "win32"
      ? [
          path.join(process.env["PROGRAMFILES"] || "C:\\Program Files", "Google\\Chrome\\Application\\chrome.exe"),
          path.join(
            process.env["PROGRAMFILES(X86)"] || "C:\\Program Files (x86)",
            "Google\\Chrome\\Application\\chrome.exe"
          ),
          path.join(process.env.LOCALAPPDATA || "", "Google\\Chrome\\Application\\chrome.exe"),
          path.join(
            process.env["PROGRAMFILES(X86)"] || "C:\\Program Files (x86)",
            "Microsoft\\Edge\\Application\\msedge.exe"
          ),
          path.join(process.env["PROGRAMFILES"] || "C:\\Program Files", "Microsoft\\Edge\\Application\\msedge.exe"),
        ]
      : process.platform === "darwin"
      ? [
          "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
          "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
          "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
        ]
      : ["/usr/bin/google-chrome", "/usr/bin/chromium-browser", "/usr/bin/chromium"];

  for (const p of candidates) {
    if (p && fs.existsSync(p)) return p;
  }
  return "";
}

function allocateFreeLocalPort() {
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

/**
 * Creates a lightweight, invisible (`--headless=new`) isolated Chrome session shared across a batch of product links.
 * Never touches the user's visible Chrome windows or Muse accounts, and strictly aborts if any CAPTCHA/verify gate appears.
 */
async function createEphemeralHeadlessBrowser(engine) {
  const chromeExe = findLocalBrowserExecutable(engine);
  if (!chromeExe) return null;

  const port = await allocateFreeLocalPort().catch(() => 0);
  if (!port) return null;

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "embong-pimg-headless-"));
  let proc = null;
  try {
    proc = spawn(
      chromeExe,
      [
        `--remote-debugging-port=${port}`,
        `--user-data-dir=${tmpDir}`,
        "--headless=new",
        "--disable-gpu",
        "--no-first-run",
        "--no-default-browser-check",
        "--disable-sync",
        "--disable-extensions",
        "--mute-audio",
        "--window-size=1280,960",
        "--lang=vi-VN",
        "--disable-blink-features=AutomationControlled",
        "about:blank",
      ],
      {
        stdio: "ignore",
        windowsHide: true,
      }
    );

    let ready = false;
    for (let i = 0; i < 24; i += 1) {
      await new Promise((r) => setTimeout(r, 180));
      const res = await fetch(`http://127.0.0.1:${port}/json/version`, {
        signal: AbortSignal.timeout(1200),
      }).catch(() => null);
      if (res && res.ok) {
        ready = true;
        break;
      }
    }
    if (!ready) {
      try {
        proc.kill();
      } catch (_e) {}
      try {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      } catch (_e) {}
      return null;
    }

    const close = async () => {
      try {
        if (proc && !proc.killed) {
          proc.kill();
        }
      } catch (_e) {}
      await new Promise((r) => setTimeout(r, 160));
      try {
        fs.rmSync(tmpDir, { recursive: true, force: true, maxRetries: 4, retryDelay: 120 });
      } catch (_e) {}
    };

    return { port, host: "127.0.0.1", close };
  } catch (_e) {
    try {
      if (proc && !proc.killed) proc.kill();
    } catch (_e2) {}
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch (_e3) {}
    return null;
  }
}

/**
 * Read-only product DOM & passive XHR JSON inspection inside the ephemeral headless browser.
 * Strictly obeys anti-bot/CAPTCHA guidelines: never solves, clicks, waits out, or bypasses any CAPTCHA/human-verification gate.
 */
async function tryExtractViaHeadlessTab(targetUrl, headlessSession, platform = "") {
  if (!headlessSession || !headlessSession.port) return null;
  const { host, port } = headlessSession;
  let tabId = "";
  let cdp = null;
  const capturedJsonReqIds = [];

  try {
    const createRes = await fetch(`http://${host}:${port}/json/new?about:blank`, {
      method: "PUT",
      signal: AbortSignal.timeout(4000),
    }).catch(() => null);
    const tabInfo = createRes && createRes.ok ? await createRes.json().catch(() => null) : null;
    if (!tabInfo || !tabInfo.webSocketDebuggerUrl) return null;
    tabId = tabInfo.id || "";

    const { CDPClient } = require("./cdp");
    cdp = new CDPClient(tabInfo.webSocketDebuggerUrl);
    await cdp.connect(5000);
    await cdp.send("Page.enable").catch(() => {});
    await cdp.send("Network.enable").catch(() => {});
    await cdp
      .send("Network.setUserAgentOverride", {
        userAgent: DESKTOP_UA,
        acceptLanguage: "vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7",
        platform: "Win32",
      })
      .catch(() => {});
    await cdp
      .send("Page.addScriptToEvaluateOnNewDocument", {
        source: `Object.defineProperty(navigator, 'webdriver', { get: () => undefined });`,
      })
      .catch(() => {});

    let lastNonGateNavUrl = targetUrl;
    const onCdpEvent = (evt) => {
      if (!evt || !evt.method) return;
      if (evt.method === "Page.frameNavigated" && !evt.params?.frame?.parentId) {
        const navUrl = String(evt.params?.frame?.url || "");
        if (/^https?:\/\//i.test(navUrl) && !isAuthOrGateUrl(navUrl)) {
          lastNonGateNavUrl = unwrapProductRedirectUrl(navUrl);
        }
      } else if (evt.method === "Network.responseReceived") {
        const rUrl = String(evt.params?.response?.url || "");
        const mime = String(evt.params?.response?.mimeType || "").toLowerCase();
        if (
          (mime.includes("json") || /api\/v[24]\/(?:pdp|item|products)|mtop\.lazada|oec-api|graphql/i.test(rUrl)) &&
          /(?:pdp|item|product|detail|mtop\.lazada\.detail|oec)/i.test(rUrl) &&
          capturedJsonReqIds.length < 8
        ) {
          capturedJsonReqIds.push(evt.params.requestId);
        }
      }
    };
    cdp.on("event", onCdpEvent);

    await cdp.send("Page.navigate", { url: targetUrl }, 9000).catch(() => {});

    // Poll briefly up to ~3.2s so fast pages return as soon as product OG/gallery images render,
    // while immediately exiting if redirected to login or gated by CAPTCHA.
    let domCheck = null;
    for (let step = 0; step < 5; step += 1) {
      await new Promise((r) => setTimeout(r, step === 0 ? 1100 : 550));
      domCheck = await cdp
        .evaluate(
          `(() => {
            const href = String(location.href || '');
            const title = String(document.title || '');
            const bodyTxt = ((document.body && document.body.innerText) || '').slice(0, 3500);
            const hasCaptchaGate = Boolean(
              document.querySelector('[class*="captcha" i], [id*="captcha" i], iframe[src*="captcha" i], iframe[src*="turnstile" i], [class*="cf-turnstile" i], [id*="px-captcha" i]') ||
              /verify you are human|xác minh bạn không phải robot|nhập mã xác nhận captcha|robot or human|traffic\\/verify/i.test(bodyTxt + ' ' + title + ' ' + href)
            );
            const isErrorOrMissingPage = /(?:sản phẩm (?:này )?không (?:còn )?tồn tại|không tìm thấy trang|404 not found|page not found|posed a threat|has been blocked)/i.test(
              bodyTxt.slice(0, 1200) + ' ' + title
            );
            const isLoginWall = /\\/(?:buyer\\/login|user\\/login|account\\/login|passport)\\b/i.test(href);
            if (hasCaptchaGate || isLoginWall || isErrorOrMissingPage) {
              return { gated: true, href, title: '' };
            }
            const ogImg = (document.querySelector('meta[property="og:image"], meta[name="twitter:image"]') || {}).content || '';
            const bigImgs = Array.from(document.querySelectorAll('img'))
              .map((im) => {
                const rect = im.getBoundingClientRect ? im.getBoundingClientRect() : { width: 0, height: 0 };
                const w = Math.max(im.naturalWidth || 0, im.width || 0, rect.width || 0);
                const h = Math.max(im.naturalHeight || 0, im.height || 0, rect.height || 0);
                const src =
                  im.getAttribute('data-zoom-image') ||
                  im.getAttribute('data-large_image') ||
                  im.currentSrc ||
                  im.src ||
                  im.getAttribute('data-src') ||
                  '';
                return { src, area: w * h, w, h };
              })
              .filter((x) => x.src && x.w >= 200 && x.h >= 200)
              .sort((a, b) => b.area - a.area)
              .map((x) => x.src)
              .slice(0, 8);
            const hasLdJson = Boolean(document.querySelector('script[type="application/ld+json"]'));
            const readyEnough = Boolean(ogImg || bigImgs.length > 0 || hasLdJson);
            return {
              gated: false,
              readyEnough,
              href,
              title,
              bigImgs,
              html: readyEnough || ${step >= 3} ? (document.documentElement ? document.documentElement.outerHTML.slice(0, 450000) : '') : '',
            };
          })()`,
          false,
          4500
        )
        .catch(() => null);

      if (!domCheck) continue;
      if (domCheck.gated) break;
      if (domCheck.readyEnough && domCheck.html) break;
    }

    const effectiveUrl =
      lastNonGateNavUrl && !isAuthOrGateUrl(lastNonGateNavUrl) ? lastNonGateNavUrl : targetUrl;
    const out =
      domCheck && !domCheck.gated && domCheck.html
        ? extractProductDataFromHtml(domCheck.html, effectiveUrl, platform)
        : {
            platform: platform || detectProductPlatform(effectiveUrl),
            platformLabel: getPlatformDisplayLabel(platform || detectProductPlatform(effectiveUrl)),
            title: "",
            description: "",
            brand: "",
            priceText: "",
            highlights: [],
            imageUrls: [],
          };

    out.observedUrl = effectiveUrl;

    // Collect any passive XHR JSON product payloads captured before navigation completed
    for (const reqId of capturedJsonReqIds) {
      const bodyRes = await cdp
        .send("Network.getResponseBody", { requestId: reqId }, 2000)
        .catch(() => null);
      if (!bodyRes || !bodyRes.body) continue;
      const rawTxt = bodyRes.base64Encoded
        ? Buffer.from(bodyRes.body, "base64").toString("utf8")
        : String(bodyRes.body);
      try {
        const parsedJson = JSON.parse(rawTxt);
        extractProductFieldsFromJsonNode(parsedJson, effectiveUrl, out);
      } catch (_e) {
        // ignore non-JSON body
      }
    }

    if (domCheck && !domCheck.gated && Array.isArray(domCheck.bigImgs)) {
      for (const u of domCheck.bigImgs) {
        const norm = normalizeCandidateImageUrl(u, effectiveUrl);
        if (norm && !out.imageUrls.includes(norm)) {
          out.imageUrls.push(norm);
        }
      }
    }

    return out;
  } catch (_e) {
    return null;
  } finally {
    if (cdp) await cdp.close().catch(() => {});
    if (tabId) {
      await fetch(`http://${host}:${port}/json/close/${tabId}`, {
        signal: AbortSignal.timeout(2000),
      }).catch(() => {});
    }
  }
}

/**
 * For slugless e-commerce URLs (e.g. `https://shopee.vn/product/<shopId>/<itemId>`),
 * resolves the indexed product title from public Bing Web search results if direct scraping was login-walled.
 */
async function resolveTitleByItemIdFromPublicSearch(finalUrl, platform) {
  const ids = extractPlatformItemId(finalUrl, platform);
  if (!ids || !ids.itemId) return "";
  const domainHint = PLATFORM_SEARCH_HINTS[platform] || "";
  const query = ids.shopId
    ? `"${ids.shopId}" "${ids.itemId}" ${domainHint}`
    : `"${ids.itemId}" ${domainHint}`;
  try {
    const res = await fetch(
      `https://www.bing.com/search?q=${encodeURIComponent(query)}&setlang=vi`,
      {
        headers: {
          "User-Agent": DESKTOP_UA,
          Accept: "text/html,application/xhtml+xml,*/*;q=0.8",
          "Accept-Language": "vi-VN,vi;q=0.9,en;q=0.8",
        },
        signal: AbortSignal.timeout(7000),
      }
    );
    if (!res.ok) return "";
    const html = await res.text();
    // Avoid if search engine itself ever presented a captcha
    if (/captcha|turnstile|verify you are human/i.test(html.slice(0, 4000))) return "";

    for (const m of html.matchAll(/<h2[^>]*>\s*<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>\s*<\/h2>/gi)) {
      const href = decodeHtmlEntities(m[1] || "");
      const heading = cleanProductTitleText(stripHtmlTags(m[2] || ""));
      if (href.includes(ids.itemId)) {
        const fromSlug = extractProductTitleFromUrlSlug(href);
        if (heading && heading.length >= 5) return heading;
        if (fromSlug && fromSlug.length >= 5) return fromSlug;
      }
      if (heading && heading.length >= 6) {
        return heading;
      }
    }
    return "";
  } catch (_e) {
    return "";
  }
}

function scoreIndexedProductImageCandidate(candidate, platform, titleTokens) {
  const murl = String(candidate.murl || "").toLowerCase();
  const purl = String(candidate.purl || "").toLowerCase();
  const title = String(candidate.title || "").toLowerCase();
  let score = 0;

  const isShopeeCdn = /(?:susercontent\.com|cf\.shopee\.[a-z.]+)\/file\//.test(murl);
  const isLazadaCdn = /(?:lazcdn\.com\/g\/p\/|slatic\.net\/p\/)/.test(murl);
  const isTikiCdn = /salt\.tikicdn\.com\/.*\/ts\/product\//.test(murl);
  const isTikTokCdn = /(?:oec|shop)[a-z0-9-]*\.(?:ibyteimg|tiktokcdn)\.com\//.test(murl);
  const isAmazonCdn = /m\.media-amazon\.com\/images\/i\//.test(murl);
  const isAliCdn = /alicdn\.com\/kf\//.test(murl);
  const isVnStoreCdn = /(?:bizweb\.dktcdn\.net|product\.hstatic\.net|cdn\.shopify\.com\/s\/files\/)/.test(murl);

  // Boost exact platform official product CDN first
  if (platform === "shopee" && isShopeeCdn) score += 120;
  else if (platform === "lazada" && isLazadaCdn) score += 120;
  else if (platform === "tiki" && isTikiCdn) score += 120;
  else if (platform === "tiktok_shop" && (isTikTokCdn || isShopeeCdn)) score += 115;
  else if (platform === "amazon" && isAmazonCdn) score += 120;
  else if (platform === "aliexpress" && isAliCdn) score += 120;

  // Boost any official e-commerce product photo CDN (clean square white/lifestyle product photos!)
  if (isShopeeCdn || isLazadaCdn || isTikiCdn || isTikTokCdn || isAmazonCdn || isAliCdn || isVnStoreCdn) {
    score += 70;
  }

  // Boost if source page URL matches e-commerce product pages
  if (/(?:shopee\.vn|lazada\.vn|tiki\.vn|tiktok\.com|amazon\.|aliexpress\.|sendo\.vn)/.test(purl)) {
    score += 25;
  }

  // Boost token overlap with the target product title
  if (titleTokens.length > 0) {
    let matched = 0;
    for (const tok of titleTokens) {
      if (title.includes(tok) || purl.includes(tok)) matched += 1;
    }
    score += Math.round((matched / titleTokens.length) * 55);
  }

  // Penalize blog banners / news sites / youtube video thumbnails (16:9 letterboxed with text overlays)
  if (/(?:ytimg\.com|youtube\.com|wikimedia|pinterest|facebook\.com\/photo)/.test(murl)) {
    score -= 45;
  }

  return score;
}

/**
 * Tier C: Resolves official high-resolution e-commerce CDN product photos from public search index
 * when a storefront (e.g. Shopee `/buyer/login` redirect or strict WAF) hides its HTML from unauthenticated requests.
 */
async function searchIndexedProductImages(productTitle = "", platform = "website", finalUrl = "", maxNeeded = 4) {
  const cleanTitle = cleanProductTitleText(productTitle);
  const ids = extractPlatformItemId(finalUrl, platform);
  if (!cleanTitle && (!ids || !ids.itemId)) return [];

  const titleTokens = cleanTitle
    .toLowerCase()
    .split(/\s+/)
    .map((w) => w.replace(/[^\p{L}\p{N}]/gu, ""))
    .filter((w) => w.length >= 2)
    .slice(0, 10);

  const platformHint = PLATFORM_SEARCH_HINTS[platform] || "sản phẩm";
  const queries = [];
  if (cleanTitle && ids?.itemId && (platform === "shopee" || platform === "lazada" || platform === "tiki")) {
    queries.push(`${cleanTitle} ${platformHint}`);
  } else if (cleanTitle) {
    queries.push(`${cleanTitle} ${platformHint}`);
  }
  if (cleanTitle && queries[0] !== cleanTitle) {
    queries.push(cleanTitle);
  }
  if (!cleanTitle && ids?.itemId) {
    queries.push(`"${ids.itemId}" ${platformHint}`);
  }

  const scoredCandidates = [];
  const seenUrls = new Set();

  for (const q of queries) {
    if (scoredCandidates.filter((x) => x.score >= 80).length >= maxNeeded * 2) break;
    try {
      const searchUrl = `https://www.bing.com/images/search?q=${encodeURIComponent(
        q
      )}&qft=+filterui:photo-photo&form=IRFLTR&first=1`;
      const res = await fetch(searchUrl, {
        headers: {
          "User-Agent": DESKTOP_UA,
          Accept: "text/html,application/xhtml+xml,*/*;q=0.8",
          "Accept-Language": "vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7",
        },
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) continue;
      const html = await res.text();
      if (/captcha|turnstile|verify you are human/i.test(html.slice(0, 4000))) {
        break;
      }

      for (const m of html.matchAll(/\bm=["'](\{[^"']*murl[^"']*\})["']/gi)) {
        try {
          const metaJson = decodeHtmlEntities(m[1]);
          const parsed = JSON.parse(metaJson);
          const normUrl = normalizeCandidateImageUrl(parsed.murl || "", parsed.purl || "");
          if (!normUrl || seenUrls.has(normUrl)) continue;
          seenUrls.add(normUrl);

          const cand = {
            murl: normUrl,
            purl: String(parsed.purl || ""),
            title: cleanProductTitleText(parsed.t || parsed.desc || ""),
          };
          cand.score = scoreIndexedProductImageCandidate(cand, platform, titleTokens);
          scoredCandidates.push(cand);
          if (scoredCandidates.length >= 28) break;
        } catch (_e) {
          // ignore malformed entry
        }
      }
    } catch (_e) {
      // ignore network error and continue
    }
  }

  scoredCandidates.sort((a, b) => b.score - a.score);
  return scoredCandidates.slice(0, Math.max(6, maxNeeded * 3)).map((c) => c.murl);
}

function detectImageMimeFromBuffer(buf, headerContentType = "") {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return "";
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return "image/png";
  if (
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  ) {
    return "image/webp";
  }
  const ct = String(headerContentType || "").toLowerCase();
  if (ct.startsWith("image/") && !ct.includes("svg") && !ct.includes("gif")) {
    return ct.split(";")[0].trim();
  }
  return "";
}

function resolveBestRefererForImageHost(imgUrl = "", fallbackProductUrl = "") {
  const lower = String(imgUrl || "").toLowerCase();
  if (/(?:susercontent\.com|shopee\.)/.test(lower)) return "https://shopee.vn/";
  if (/(?:lazcdn\.com|slatic\.net|lazada\.)/.test(lower)) return "https://www.lazada.vn/";
  if (/(?:tikicdn\.com|tiki\.vn)/.test(lower)) return "https://tiki.vn/";
  if (/(?:ibyteimg\.com|tiktokcdn\.com|tiktok\.com)/.test(lower)) return "https://www.tiktok.com/";
  if (/media-amazon\.com/.test(lower)) return "https://www.amazon.com/";
  if (/alicdn\.com/.test(lower)) return "https://www.aliexpress.com/";
  try {
    if (fallbackProductUrl) {
      const imgHost = new URL(imgUrl).hostname;
      const refOrigin = new URL(fallbackProductUrl);
      if (imgHost.endsWith(refOrigin.hostname.replace(/^www\./, ""))) {
        return `${refOrigin.origin}/`;
      }
    }
  } catch (_e) {}
  return "";
}

async function fetchSingleImageBuffer(imgUrl, refererOrigin = "") {
  const tryOnce = async (ref) => {
    const res = await fetch(imgUrl, {
      headers: {
        "User-Agent": DESKTOP_UA,
        Accept: "image/avif,image/webp,image/apng,image/png,image/jpeg,image/*,*/*;q=0.8",
        ...(ref ? { Referer: ref } : {}),
      },
      redirect: "follow",
      signal: AbortSignal.timeout(9500),
    });
    return res;
  };

  let res = await tryOnce(refererOrigin);
  if ((res.status === 403 || res.status === 401) && refererOrigin) {
    res = await tryOnce("");
  }
  if (!res.ok) return null;
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 64 || buf.length > 7 * 1024 * 1024) return null;
  const mime = detectImageMimeFromBuffer(buf, res.headers.get("content-type") || "");
  if (!mime) return null;
  return { buf, mime };
}

async function downloadProductImagesAsBase64(imageUrls = [], refererUrl = "", maxImages = 1) {
  const limit = Math.max(1, Math.min(5, Number(maxImages) || 1));
  const candidates = (Array.isArray(imageUrls) ? imageUrls : []).slice(0, Math.max(8, limit * 4));
  const downloaded = [];
  const seenHashes = new Set();

  for (const imgUrl of candidates) {
    if (downloaded.length >= limit) break;
    try {
      const refererOrigin = resolveBestRefererForImageHost(imgUrl, refererUrl);
      const fetched = await fetchSingleImageBuffer(imgUrl, refererOrigin);
      if (!fetched) continue;
      const { buf, mime } = fetched;

      // Skip tiny 1x1 tracking pixels on remote internet URLs while allowing valid small local test images
      const isLocalTest = /^https?:\/\/(?:127\.0\.0\.1|localhost)\b/i.test(imgUrl);
      if (!isLocalTest && buf.length < 1200) continue;

      const digest = crypto.createHash("sha1").update(buf).digest("hex");
      if (seenHashes.has(digest)) continue;
      seenHashes.add(digest);

      const ext = mime.includes("png") ? "png" : mime.includes("webp") ? "webp" : "jpg";
      downloaded.push({
        b64: buf.toString("base64"),
        mime,
        name: `product_img_${downloaded.length + 1}.${ext}`,
        size: buf.length,
        sourceUrl: imgUrl,
        role: "product",
      });
    } catch (_e) {
      // try next image candidate
    }
  }

  return downloaded;
}

function parseDurationSeconds(rawDuration = "30s") {
  const s = String(rawDuration || "30s").trim().toLowerCase();
  const n = parseFloat(s.replace(/[^\d.]/g, "")) || 30;
  const isMin = /\b(?:phút|phut|min|mins)\b/.test(s) || s.endsWith("m") || s.endsWith("p");
  return Math.max(6, Math.min(1800, Math.round(isMin ? n * 60 : n)));
}

/**
 * Generates a product-specific Vietnamese multi-scene video prompt when requested via API.
 */
function buildProductVideoPrompt(product = {}, options = {}) {
  const title = cleanProductTitleText(product.title || "") || "Sản phẩm chính hãng";
  const platformLabel = product.platformLabel || getPlatformDisplayLabel(product.platform);
  const style = String(options.videoStyle || "ugc_review").trim().toLowerCase();
  const customNote = String(options.customNote || "").trim();
  const durSec = parseDurationSeconds(options.duration || "30s");
  const aspectRatio = String(options.aspectRatio || "9:16").trim();
  const hasImages = Number(product.imageCount ?? product.images?.length ?? 0) > 0;

  const detailBits = [];
  if (product.brand) detailBits.push(`Thương hiệu: ${product.brand}`);
  if (product.priceText) detailBits.push(`Phân khúc/Giá tham khảo: ${product.priceText}`);
  if (Array.isArray(product.highlights) && product.highlights.length > 0) {
    detailBits.push(`Điểm nổi bật: ${product.highlights.slice(0, 3).join("; ")}`);
  } else if (product.description) {
    detailBits.push(`Mô tả sản phẩm: ${String(product.description).slice(0, 220)}`);
  }

  const refLockLine = hasImages
    ? `Khóa chính xác 100% thiết kế, hình dáng, màu sắc, chất liệu, bao bì và từng chi tiết của sản phẩm "${title}" theo đúng ảnh sản phẩm đính kèm.`
    : `Tái hiện chân thực, sắc nét sản phẩm "${title}" ngoài đời thực với ánh sáng tự nhiên và chi tiết cao cấp.`;

  const s1End = Math.max(3, Math.round(durSec * 0.2));
  const s2End = Math.max(s1End + 3, Math.round(durSec * 0.55));
  const s3End = Math.max(s2End + 2, Math.round(durSec * 0.82));

  let styleHeader = "";
  let sceneLines = [];

  if (style === "studio_commercial") {
    styleHeader = `Video quảng cáo thương mại Studio 4K (${aspectRatio}, ${durSec}s) cho sản phẩm: "${title}" (${platformLabel}). ${refLockLine}`;
    sceneLines = [
      `0-${s1End}s (Hero Reveal): Cú máy push-in điện ảnh tốc độ mượt mở màn sản phẩm "${title}" đặt trên bệ trưng bày sang trọng, ánh sáng rim-light tôn lên đường nét thiết kế và bề mặt chất liệu thật.`,
      `${s1End}-${s2End}s (Macro Detail & Chất Liệu): Chuyển góc quay cận cảnh macro 4K lướt qua từng chi tiết cấu tạo, kết cấu bề mặt và độ hoàn thiện sắc sảo của "${title}". Lời thoại tiếng Việt ngắn gọn nêu bật điểm đắt giá nhất của sản phẩm.`,
      `${s2End}-${s3End}s (Trình Diễn Công Năng): Góc trung cảnh năng động trình diễn trực quan công dụng thực tế của "${title}" mượt mà, thuyết phục.`,
      `${s3End}-${durSec}s (Hero Packshot & CTA): Khung hình tổng thể cân đối, nổi bật trọn vẹn sản phẩm "${title}" kèm lời kêu gọi đặt mua tự nhiên.`,
    ];
  } else if (style === "unboxing_test") {
    styleHeader = `Video Đập Hộp (Unboxing) & Test Thực Tế (${aspectRatio}, ${durSec}s) cho sản phẩm: "${title}" (${platformLabel}). ${refLockLine}`;
    sceneLines = [
      `0-${s1End}s (Hook Mở Hộp): Góc quay POV / cận cảnh đôi tay mở hộp sản phẩm "${title}" mới tinh vừa nhận hàng, biểu cảm hào hứng và lời thoại mở đầu cuốn hút đúng tên sản phẩm.`,
      `${s1End}-${s2End}s (Soi Chi Tiết & Phụ Kiện): Cầm sản phẩm "${title}" xoay nhẹ trước ống kính ánh sáng ban ngày rõ nét, giới thiệu chi tiết kiểu dáng, chất liệu và độ chắc chắn.`,
      `${s2End}-${s3End}s (Test Công Năng Thực Tế): Trực tiếp sử dụng và kiểm chứng hiệu quả thật của "${title}" trong không gian đời thường, lời thoại tiếng Việt chia sẻ cảm nhận chân thực.`,
      `${s3End}-${durSec}s (Tổng Kết Đánh Giá): Góc quay tươi sáng cầm sản phẩm "${title}" gật đầu ưng ý và gợi ý mọi người tham khảo ngay ở giỏ hàng.`,
    ];
  } else if (style === "lifestyle_story") {
    styleHeader = `Video Kể Chuyện Đời Thường & Giải Pháp Thực Tế (${aspectRatio}, ${durSec}s) với sản phẩm: "${title}" (${platformLabel}). ${refLockLine}`;
    sceneLines = [
      `0-${s1End}s (Tình Huống Gợi Mở): Mở đầu bằng tình huống quen thuộc hằng ngày khiến người xem đồng cảm ngay từ 3 giây đầu, dẫn dắt tự nhiên tới giải pháp là "${title}".`,
      `${s1End}-${s2End}s (Đưa Sản Phẩm Vào Cuộc Sống): Nhân vật sử dụng trực tiếp "${title}" một cách nhẹ nhàng, tiện lợi trong không gian ấm cúng, góc máy chuyển động gimbal mượt mà.`,
      `${s2End}-${s3End}s (Cận Cảnh Hiệu Quả): Đặc tả cận cảnh chi tiết và hiệu quả vượt trội của "${title}" khi hoạt động thực tế, lời thoại tiếng Việt tự nhiên, gần gũi.`,
      `${s3End}-${durSec}s (Kết Cảnh Hài Lòng): Nhân vật mỉm cười hài lòng cùng sản phẩm "${title}", khép lại bằng lời chia sẻ chân thành.`,
    ];
  } else {
    styleHeader = `Video Review Trải Nghiệm Thực Tế chuẩn Affiliate (${aspectRatio}, ${durSec}s) giới thiệu đúng sản phẩm: "${title}" (${platformLabel}). ${refLockLine}`;
    sceneLines = [
      `0-${s1End}s (Hook Bắt Mắt): Mở đầu trực diện, nhân vật cầm trên tay sản phẩm "${title}" đưa gần ống kính sắc nét dưới ánh sáng tự nhiên, lời thoại tiếng Việt cuốn hút gọi đúng tên và điểm ăn tiền nhất của sản phẩm.`,
      `${s1End}-${s2End}s (Cận Cảnh Thiết Kế & Trải Nghiệm Thật): Đổi sang góc cận cảnh & trung cảnh quay rõ từng góc cạnh, chất liệu và thao tác sử dụng thực tế của "${title}". Lời thoại khớp 100% với hành động trên tay.`,
      `${s2End}-${s3End}s (Kiểm Chứng Điểm Nổi Bật): Quay cận quá trình test công năng nổi bật của "${title}" trong bối cảnh sử dụng thật ngoài đời, chuyển cảnh nhanh gọn mượt mà.`,
      `${s3End}-${durSec}s (Chốt Đơn Tự Nhiên): Nhân vật giới thiệu tổng thể sản phẩm "${title}" đầy thuyết phục, gợi ý bấm vào giỏ hàng để xem ưu đãi.`,
    ];
  }

  const parts = [styleHeader];
  if (detailBits.length > 0) {
    parts.push(`[THÔNG TIN SẢN PHẨM THẬT TỪ LINK]: ${detailBits.join(" | ")}`);
  }
  if (customNote) {
    parts.push(`[GHI CHÚ YÊU CẦU RIÊNG]: ${customNote}`);
  }
  parts.push(sceneLines.join("\n"));
  return parts.join("\n\n");
}

function diagnoseZeroImageProductError({
  primaryStatus = 0,
  fetchError = "",
  hitAuthGate = false,
  cdpGated = false,
  finalUrl = "",
  cleanRaw = "",
  primaryHtml = "",
  candidateImageCount = 0,
}) {
  const errStr = String(fetchError || "");
  if (/ENOTFOUND|EAI_AGAIN|ERR_INVALID_URL/i.test(errStr)) {
    return "Không kết nối được tới tên miền của link (link sai địa chỉ hoặc website không tồn tại).";
  }
  if (/ECONNREFUSED|ECONNRESET|EHOSTUNREACH|ENETUNREACH/i.test(errStr)) {
    return "Máy chủ trang sản phẩm từ chối hoặc ngắt kết nối mạng.";
  }
  if (/TimeoutError|AbortError|ETIMEDOUT|timed?\s*out/i.test(errStr) && primaryStatus === 0) {
    return "Trang sản phẩm phản hồi quá lâu (Timeout kết nối mạng).";
  }
  if (
    primaryStatus === 404 ||
    primaryStatus === 410 ||
    /(?:sản\s+phẩm\s+(?:này\s+)?không\s+(?:còn\s+)?tồn\s+tại|không\s+tìm\s+thấy\s+trang|404\s+not\s+found|page\s+not\s+found)/i.test(
      String(primaryHtml || "").slice(0, 5000)
    )
  ) {
    return "Sản phẩm không tồn tại hoặc đã bị gỡ khỏi sàn (Lỗi 404).";
  }
  if (isShortlinkHost(finalUrl) && unwrapProductRedirectUrl(finalUrl) === unwrapProductRedirectUrl(cleanRaw)) {
    return "Link rút gọn bị lỗi, hết hạn hoặc không chuyển hướng tới trang sản phẩm.";
  }
  if (candidateImageCount > 0) {
    return "Tìm thấy trang sản phẩm nhưng ảnh gốc bị máy chủ chặn tải về hoặc định dạng ảnh không hợp lệ.";
  }
  if (
    hitAuthGate ||
    cdpGated ||
    primaryStatus === 401 ||
    primaryStatus === 403 ||
    primaryStatus === 429 ||
    isAuthOrGateUrl(finalUrl)
  ) {
    return "Sàn TMĐT chặn truy cập tự động (yêu cầu đăng nhập / xác minh bảo mật) và chưa tìm thấy ảnh công khai — Hãy dán kèm Tên SP | Link hoặc tải ảnh thủ công.";
  }
  if (primaryStatus >= 500) {
    return `Máy chủ sàn TMĐT đang báo lỗi HTTP ${primaryStatus}.`;
  }
  return "Không tìm thấy ảnh sản phẩm hợp lệ trên đường link này (có thể là link trang chủ/danh mục thay vì link chi tiết sản phẩm).";
}

/**
 * Multi-tier Product Image & Metadata Extractor for a single product URL:
 * - Tier A: Hop-by-hop redirect unwrapping + Native JSON APIs (Tiki / Shopify / TikTok oEmbed) + Social Preview (`WhatsApp` / `OpenGraph`) + HTML JSON-LD
 * - Tier B: Lazy ephemeral invisible `--headless=new` Chrome DOM & passive XHR JSON inspection (strictly non-CAPTCHA)
 * - Tier C: Public search-indexed official e-commerce CDN product photo resolver (Shopee `susercontent`, Lazada `lazcdn`, Tiki `tikicdn`, Amazon, etc.)
 */
async function scrapeProductFromUrl(rawUrl, options = {}) {
  const cleanRaw = String(rawUrl || "").trim();
  if (!cleanRaw || !/^https?:\/\//i.test(cleanRaw)) {
    throw new Error("Đường link sản phẩm không hợp lệ (cần bắt đầu bằng http:// hoặc https://)");
  }

  const titleHint = cleanProductTitleText(options.titleHint || "");
  const maxImages = Math.max(1, Math.min(5, Number(options.maxImagesPerProduct) || 1));
  const isLocalMock = /^https?:\/\/(?:127\.0\.0\.1|localhost)\b/i.test(cleanRaw);

  // Step 1: Resolve short-links / affiliate redirects hop-by-hop & fetch primary HTML
  const {
    finalUrl: initialFinalUrl,
    visitedUrls,
    html: primaryHtml,
    status: primaryStatus,
    fetchError: primaryFetchError,
    hitAuthGate,
  } = await resolveFinalProductUrl(cleanRaw, 10000);
  let finalUrl = initialFinalUrl;
  let platform = detectProductPlatform(finalUrl);
  if (platform === "website") {
    const origPlat = detectProductPlatform(cleanRaw);
    if (origPlat !== "website") platform = origPlat;
  }

  let extracted = null;

  // Step 2 (Tier A1): Platform-native public JSON APIs where available
  if (platform === "tiki") {
    extracted = await tryFetchTikiPublicApi(finalUrl);
  } else if (platform === "website" && /\/products\/[a-zA-Z0-9_-]+/i.test(finalUrl)) {
    extracted = await tryFetchShopifyProductJson(finalUrl);
  }

  // Step 3 (Tier A2): Parse primary HTML ONLY when HTTP status is OK (< 400), never from 403/404 WAF/error pages
  const usablePrimaryHtml = primaryStatus > 0 && primaryStatus < 400 ? primaryHtml : "";
  const fromPrimaryHtml = extractProductDataFromHtml(usablePrimaryHtml, finalUrl, platform);
  if (!extracted) {
    extracted = fromPrimaryHtml;
  } else {
    if (!extracted.title && fromPrimaryHtml.title) extracted.title = fromPrimaryHtml.title;
    if (!extracted.description && fromPrimaryHtml.description) extracted.description = fromPrimaryHtml.description;
    for (const u of fromPrimaryHtml.imageUrls) {
      if (!extracted.imageUrls.includes(u)) extracted.imageUrls.push(u);
    }
  }

  const mergeExtractedData = (sourceObj) => {
    if (!sourceObj) return;
    if (!extracted.title && sourceObj.title) extracted.title = sourceObj.title;
    if (!extracted.description && sourceObj.description) extracted.description = sourceObj.description;
    if (!extracted.brand && sourceObj.brand) extracted.brand = sourceObj.brand;
    if (!extracted.priceText && sourceObj.priceText) extracted.priceText = sourceObj.priceText;
    if (extracted.highlights.length === 0 && Array.isArray(sourceObj.highlights) && sourceObj.highlights.length > 0) {
      extracted.highlights = sourceObj.highlights;
    }
    for (const u of sourceObj.imageUrls || []) {
      if (!extracted.imageUrls.includes(u)) extracted.imageUrls.push(u);
    }
  };

  // Step 4 (Tier A3): Fast Social Link-Preview UA (`WhatsApp/2.24.12.78 A` & `facebookexternalhit/1.1`).
  // On Shopee, converting `-i.<shopId>.<itemId>` or `/opaanlp/<shopId>/<itemId>` (from `s.shopee.vn` / `shope.ee`)
  // to canonical `https://shopee.vn/product/<shopId>/<itemId>` with `WhatsApp` UA directly returns 200 OK with official title + HD susercontent photo!
  if ((!extracted.title || extracted.imageUrls.length === 0) && !isLocalMock) {
    let previewTargets = [finalUrl];
    if (platform === "shopee") {
      let shopeeIds = extractPlatformItemId(finalUrl, "shopee");
      if (!shopeeIds && Array.isArray(visitedUrls)) {
        for (let i = visitedUrls.length - 1; i >= 0; i -= 1) {
          shopeeIds = extractPlatformItemId(visitedUrls[i], "shopee");
          if (shopeeIds) break;
        }
      }
      if (shopeeIds && shopeeIds.shopId && shopeeIds.itemId) {
        let shopeeOrigin = "https://shopee.vn";
        try {
          const parsedHost = new URL(finalUrl);
          if (/shopee\./i.test(parsedHost.hostname) && !isShortlinkHost(finalUrl)) {
            shopeeOrigin = parsedHost.origin;
          }
        } catch (_e) {}
        const canonicalShopeeUrl = `${shopeeOrigin}/product/${shopeeIds.shopId}/${shopeeIds.itemId}`;
        previewTargets = [canonicalShopeeUrl];
        if (/\/opaanlp\//i.test(finalUrl) || isShortlinkHost(finalUrl)) {
          finalUrl = canonicalShopeeUrl;
        }
      }
    }

    const previewUas =
      platform === "shopee" ? [WHATSAPP_PREVIEW_UA] : [WHATSAPP_PREVIEW_UA, SOCIAL_PREVIEW_UA];

    for (const pUrl of previewTargets) {
      if (extracted.title && extracted.imageUrls.length > 0) break;
      for (const ua of previewUas) {
        if (extracted.title && extracted.imageUrls.length > 0) break;
        try {
          const socialRes = await fetch(pUrl, {
            headers: {
              "User-Agent": ua,
              Accept: "text/html,application/xhtml+xml,*/*;q=0.8",
              "Accept-Language": "vi-VN,vi;q=0.9,en;q=0.8",
            },
            redirect: "follow",
            signal: AbortSignal.timeout(6500),
          });
          if (socialRes.ok) {
            if (socialRes.url && !isAuthOrGateUrl(socialRes.url) && isShortlinkHost(finalUrl)) {
              finalUrl = unwrapProductRedirectUrl(socialRes.url);
              const nextPlat = detectProductPlatform(finalUrl);
              if (nextPlat !== "website") platform = nextPlat;
            }
            const socialHtml = await socialRes.text();
            const fromSocial = extractProductDataFromHtml(socialHtml, finalUrl, platform);
            mergeExtractedData(fromSocial);
          }
        } catch (_e) {
          // ignore social UA fallback error
        }
      }
    }
  }

  // Step 5 (Tier A4): TikTok oEmbed supplement
  if (platform === "tiktok_shop" && (!extracted.title || extracted.imageUrls.length === 0) && !isLocalMock) {
    const tt = await tryFetchTikTokOembed(finalUrl);
    if (tt) {
      if (!extracted.title && tt.title) extracted.title = tt.title;
      for (const u of tt.imageUrls) {
        if (!extracted.imageUrls.includes(u)) extracted.imageUrls.push(u);
      }
    }
  }

  // Step 6 (Tier B): Lazy invisible ephemeral `--headless=new` Chrome inspection ONLY when Tier A still yielded 0 images
  let ownedHeadless = null;
  let cdpGated = false;
  try {
    if (
      options.allowCdpFallback !== false &&
      !isLocalMock &&
      primaryStatus !== 404 &&
      primaryStatus !== 410 &&
      (extracted.imageUrls.length === 0 || (!extracted.title && !titleHint))
    ) {
      let headless = options._sharedHeadlessBrowser || null;
      if (!headless && typeof options._getSharedHeadless === "function") {
        headless = await options._getSharedHeadless();
      }
      if (!headless) {
        ownedHeadless = await createEphemeralHeadlessBrowser(options.engine);
        headless = ownedHeadless;
      }
      if (headless) {
        const cdpParsed = await tryExtractViaHeadlessTab(finalUrl, headless, platform);
        if (cdpParsed) {
          if (cdpParsed.observedUrl && !isAuthOrGateUrl(cdpParsed.observedUrl)) {
            finalUrl = cdpParsed.observedUrl;
            const obsPlat = detectProductPlatform(finalUrl);
            if (obsPlat !== "website") platform = obsPlat;
          }
          if (!cdpParsed.title && (!cdpParsed.imageUrls || cdpParsed.imageUrls.length === 0)) {
            cdpGated = true;
          }
          mergeExtractedData(cdpParsed);
        }
      }
    }
  } finally {
    if (ownedHeadless) {
      await ownedHeadless.close().catch(() => {});
    }
  }

  // Step 7: Recover descriptive product title from URL slug chain (or public item-ID web search for slugless URLs)
  let slugTitle = extractProductTitleFromUrlSlug(finalUrl);
  if (!slugTitle && Array.isArray(visitedUrls)) {
    for (let i = visitedUrls.length - 1; i >= 0; i -= 1) {
      slugTitle = extractProductTitleFromUrlSlug(visitedUrls[i]);
      if (slugTitle) break;
    }
  }
  if (!slugTitle) {
    slugTitle = extractProductTitleFromUrlSlug(cleanRaw);
  }

  let webResolvedTitle = "";
  if (
    !titleHint &&
    !extracted.title &&
    !slugTitle &&
    !isLocalMock &&
    primaryStatus !== 404 &&
    options.allowSearchFallback !== false
  ) {
    webResolvedTitle = await resolveTitleByItemIdFromPublicSearch(finalUrl, platform);
  }

  const meaningfulTitle = titleHint || extracted.title || slugTitle || webResolvedTitle || "";

  // Step 8: Download product images from Tier A + Tier B candidates first
  let downloadedImages = await downloadProductImagesAsBase64(
    extracted.imageUrls,
    finalUrl,
    maxImages
  );

  // Step 9 (Tier C): If direct page / headless still yielded 0 downloadable product photos (e.g. WAF / `/buyer/login` wall),
  // resolve official e-commerce CDN product photos from public search index!
  let usedSearchImageFallback = false;
  if (
    downloadedImages.length < maxImages &&
    primaryStatus !== 404 &&
    primaryStatus !== 410 &&
    (!isLocalMock || typeof options.searchIndexedImagesFn === "function") &&
    options.allowSearchFallback !== false &&
    (meaningfulTitle || extractPlatformItemId(finalUrl, platform)?.itemId)
  ) {
    const customIndexedSearcher =
      typeof options.searchIndexedImagesFn === "function"
        ? options.searchIndexedImagesFn
        : searchIndexedProductImages;
    const indexedUrls = await customIndexedSearcher(
      meaningfulTitle,
      platform,
      finalUrl,
      maxImages - downloadedImages.length
    );
    if (Array.isArray(indexedUrls) && indexedUrls.length > 0) {
      const existingSrcs = new Set(downloadedImages.map((im) => im.sourceUrl));
      const freshUrls = indexedUrls.filter((u) => u && !existingSrcs.has(u));
      const extraDownloaded = await downloadProductImagesAsBase64(
        freshUrls,
        finalUrl,
        maxImages - downloadedImages.length
      );
      if (extraDownloaded.length > 0) {
        downloadedImages = [...downloadedImages, ...extraDownloaded].slice(0, maxImages);
        usedSearchImageFallback = true;
      }
    }
  }

  const finalTitle =
    meaningfulTitle || `Sản phẩm ${getPlatformDisplayLabel(platform)}`;

  // Rename downloaded images with clean product title base so filenames & chips look great in UI!
  const safeBase = finalTitle
    .replace(/[<>:"/\\|?*\x00-\x1f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 48);
  downloadedImages.forEach((img, i) => {
    const ext = path.extname(img.name) || ".jpg";
    img.name = `${safeBase || "San_pham"}${downloadedImages.length > 1 ? `_${i + 1}` : ""}${ext}`;
  });

  const hasImages = downloadedImages.length > 0;
  const diagnosticError = hasImages
    ? ""
    : diagnoseZeroImageProductError({
        primaryStatus,
        fetchError: primaryFetchError,
        hitAuthGate,
        cdpGated,
        finalUrl,
        cleanRaw,
        primaryHtml,
        candidateImageCount: extracted.imageUrls.length,
      });

  const productData = {
    ok: hasImages,
    error: diagnosticError,
    httpStatus: primaryStatus,
    sourceUrl: cleanRaw,
    finalUrl,
    platform,
    platformLabel: getPlatformDisplayLabel(platform),
    title: finalTitle,
    description: extracted.description || "",
    brand: extracted.brand || "",
    priceText: extracted.priceText || "",
    highlights: extracted.highlights || [],
    imageCount: downloadedImages.length,
    images: downloadedImages,
    usedSlugFallback: Boolean(!extracted.title && (slugTitle || webResolvedTitle)),
    usedSearchImageFallback,
  };

  productData.prompt = buildProductVideoPrompt(productData, {
    videoStyle: options.videoStyle || "ugc_review",
    customNote: options.customNote || "",
    duration: options.duration || "30s",
    aspectRatio: options.aspectRatio || "9:16",
  });

  return productData;
}

function cloneScrapedProductForEntry(baseResult, entry, idx) {
  const clonedImages = Array.isArray(baseResult.images)
    ? baseResult.images.map((im) => ({ ...im }))
    : [];
  return {
    ...baseResult,
    inputIndex: entry.inputIndex || idx + 1,
    lineNumber: entry.lineNumber || idx + 1,
    sourceUrl: entry.originalUrl || baseResult.sourceUrl,
    images: clonedImages,
  };
}

/**
 * Batch-scrapes an array or multi-line string of product links with bounded concurrency (default 4),
 * strict 1-to-1 item count preservation (40 links in -> 40 items out in exact order),
 * canonical-URL in-batch caching, transient retry, and clear per-link Vietnamese error diagnostics.
 */
async function scrapeProductsFromUrls(rawInput, options = {}) {
  const maxLinks = Math.max(1, Math.min(500, Number(options.maxLinks) || MAX_BATCH_PRODUCT_LINKS));
  const parsedEntries = parseProductLinksFromText(rawInput, { includeInvalid: true }).slice(0, maxLinks);
  if (!parsedEntries.length) {
    throw new Error(
      "Vui lòng dán ít nhất 1 đường link sản phẩm hợp lệ (Shopee, TikTok Shop, Lazada, Tiki, Amazon hoặc Website TMĐT)!"
    );
  }

  const hasRemoteUrls = parsedEntries.some(
    (e) => !e.invalidUrl && !/^https?:\/\/(?:127\.0\.0\.1|localhost)\b/i.test(e.url)
  );

  // Lazy-create at most ONE shared ephemeral headless browser across the entire batch ONLY if Tier A needs it!
  let sharedHeadlessPromise = null;
  let sharedHeadlessInstance = null;
  const getSharedHeadless = async () => {
    if (options.allowCdpFallback === false || !hasRemoteUrls) return null;
    if (!sharedHeadlessPromise) {
      sharedHeadlessPromise = createEphemeralHeadlessBrowser(options.engine).then((inst) => {
        sharedHeadlessInstance = inst;
        return inst;
      });
    }
    return sharedHeadlessPromise;
  };

  const concurrency = Math.max(1, Math.min(6, Number(options.concurrency) || 4));
  const results = new Array(parsedEntries.length);
  const batchPromiseCache = new Map();
  let cursor = 0;

  const scrapeSingleWithRetry = async (entry, idx) => {
    const isLocalMock = /^https?:\/\/(?:127\.0\.0\.1|localhost)\b/i.test(entry.url);
    const maxAttempts = isLocalMock || options.retryOnFailure === false ? 1 : 2;
    let lastRes = null;

    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        const res = await scrapeProductFromUrl(entry.url, {
          ...options,
          titleHint: entry.titleHint,
          _getSharedHeadless: getSharedHeadless,
        });
        lastRes = res;
        if (res.ok && res.imageCount > 0) {
          return res;
        }
        // Do not retry definitive 404/410 missing product pages
        if (res.httpStatus === 404 || res.httpStatus === 410) {
          return res;
        }
      } catch (err) {
        const fallbackTitle =
          entry.titleHint ||
          extractProductTitleFromUrlSlug(entry.url) ||
          `Sản phẩm ${getPlatformDisplayLabel(entry.platform)} #${idx + 1}`;
        const fbObj = {
          ok: false,
          partialFallback: true,
          error:
            err.message ||
            "Không tải trực tiếp được ảnh từ trang, vui lòng kiểm tra lại đường link sản phẩm.",
          warning: err.message || "",
          sourceUrl: entry.originalUrl,
          finalUrl: entry.url,
          platform: entry.platform,
          platformLabel: getPlatformDisplayLabel(entry.platform),
          title: fallbackTitle,
          description: "",
          brand: "",
          priceText: "",
          highlights: [],
          imageCount: 0,
          images: [],
        };
        fbObj.prompt = buildProductVideoPrompt(fbObj, options);
        lastRes = fbObj;
      }

      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 350 * attempt));
      }
    }
    return lastRes;
  };

  try {
    const worker = async () => {
      while (true) {
        const idx = cursor;
        cursor += 1;
        if (idx >= parsedEntries.length) break;
        const entry = parsedEntries[idx];

        if (entry.invalidUrl) {
          const invalidObj = {
            ok: false,
            invalidUrl: true,
            inputIndex: entry.inputIndex || idx + 1,
            lineNumber: entry.lineNumber || idx + 1,
            error:
              entry.error ||
              `Link #${idx + 1}: Đường link không hợp lệ (cần bắt đầu bằng http:// hoặc https://).`,
            sourceUrl: entry.originalUrl,
            finalUrl: "",
            platform: "website",
            platformLabel: "Link Lỗi",
            title: entry.titleHint || `Link lỗi #${idx + 1}`,
            description: "",
            brand: "",
            priceText: "",
            highlights: [],
            imageCount: 0,
            images: [],
            prompt: "",
          };
          results[idx] = invalidObj;
          continue;
        }

        const cacheKey = `${entry.url}|||${entry.titleHint || ""}`;
        let promise = batchPromiseCache.get(cacheKey);
        if (!promise) {
          promise = scrapeSingleWithRetry(entry, idx);
          batchPromiseCache.set(cacheKey, promise);
        }
        const resolved = await promise;
        results[idx] = cloneScrapedProductForEntry(resolved, entry, idx);
      }
    };

    await Promise.all(
      Array.from({ length: Math.min(concurrency, parsedEntries.length) }, () => worker())
    );
  } finally {
    if (sharedHeadlessInstance) {
      await sharedHeadlessInstance.close().catch(() => {});
    }
  }

  return results;
}

module.exports = {
  MAX_BATCH_PRODUCT_LINKS,
  detectProductPlatform,
  isShortlinkHost,
  getPlatformDisplayLabel,
  unwrapProductRedirectUrl,
  parseProductLinksFromText,
  cleanProductTitleText,
  extractProductTitleFromUrlSlug,
  extractPlatformItemId,
  normalizeCandidateImageUrl,
  isRejectedNonProductImageUrl,
  extractProductDataFromHtml,
  searchIndexedProductImages,
  downloadProductImagesAsBase64,
  buildProductVideoPrompt,
  scrapeProductFromUrl,
  scrapeProductsFromUrls,
};
