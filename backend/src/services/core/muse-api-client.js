"use strict";

const crypto = require("crypto");

const DEFAULT_MUSE_API_BASE_URL = "https://api.meta.ai/v1";
const DEFAULT_MUSE_API_VIDEO_MODEL = "muse-video-2";
const DEFAULT_MUSE_API_IMAGE_MODEL = "muse-image";
const DEFAULT_MUSE_API_CHAT_MODEL = "muse-spark";

function normalizeMuseApiBaseUrl(rawUrl = "") {
  let clean = String(rawUrl || "").trim();
  if (!clean) return DEFAULT_MUSE_API_BASE_URL;
  clean = clean.replace(/\s+/g, "").replace(/\/+$/, "");
  if (!/^https?:\/\//i.test(clean)) {
    clean = `https://${clean}`;
  }
  return clean;
}

function buildV1BaseCandidates(baseUrl) {
  const norm = normalizeMuseApiBaseUrl(baseUrl);
  const out = [norm];
  try {
    const u = new URL(norm);
    const p = u.pathname.replace(/\/+$/, "");
    if (!p || p === "") {
      out.unshift(`${norm}/v1`);
    }
  } catch (_e) {
    // ignore malformed URL here
  }
  return Array.from(new Set(out));
}

function maskMuseApiKey(rawKey = "") {
  const k = String(rawKey || "").trim();
  if (!k) return "";
  if (k.length <= 10) return `${k.slice(0, 3)}***${k.slice(-2)}`;
  return `${k.slice(0, 6)}...${k.slice(-4)}`;
}

function hashMuseKeyCacheId(key = "", baseUrl = "") {
  return crypto
    .createHash("sha256")
    .update(`${String(key || "").trim()}@@${normalizeMuseApiBaseUrl(baseUrl)}`)
    .digest("hex")
    .slice(0, 16);
}

function formatUsdVi(val) {
  const n = Number(val || 0);
  if (!Number.isFinite(n)) return "$0.00";
  if (Math.abs(n) > 0 && Math.abs(n) < 0.01) return `$${n.toFixed(4)}`;
  return `$${n.toFixed(2)}`;
}

function formatTokenCountVi(val) {
  const n = Math.max(0, Number(val || 0));
  if (!Number.isFinite(n)) return "0 token";
  if (n >= 1e9) {
    const b = (n / 1e9).toFixed(n % 1e9 === 0 ? 0 : 2).replace(/\.?0+$/, "");
    return `${b} tỷ token`;
  }
  if (n >= 1e6) {
    const m = (n / 1e6).toFixed(n >= 1e8 ? 0 : 1).replace(/\.0$/, "");
    return `${m}M token`;
  }
  if (n >= 1e3) {
    const k = (n / 1e3).toFixed(1).replace(/\.0$/, "");
    return `${k}K token`;
  }
  return `${Math.round(n)} token`;
}

function formatCreditsVi(val, unitLabel = "credit") {
  const n = Number(val || 0);
  if (!Number.isFinite(n)) return `0 ${unitLabel}`;
  const formatted = Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.00$/, "");
  return `${formatted} ${unitLabel}`;
}

function toFiniteNumber(v) {
  if (v === null || v === undefined || v === "") return null;
  const cleaned = typeof v === "string" ? v.replace(/[$,\s]/g, "") : v;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

function buildNormalizedQuotaView(rawQuota = null, rt = {}, budgetLimit = 0) {
  const videosCreated = Number(rt.videosCreated || 0);
  const imagesCreated = Number(rt.imagesCreated || 0);
  const tokensUsed = Number(rt.tokensUsed || 0);
  const budget = Math.max(0, Number(budgetLimit || 0));

  const usageTailParts = [];
  if (videosCreated > 0) usageTailParts.push(`${videosCreated} Video`);
  if (imagesCreated > 0) usageTailParts.push(`${imagesCreated} Ảnh`);
  if (tokensUsed > 0) usageTailParts.push(formatTokenCountVi(tokensUsed));
  const usageTailVi = usageTailParts.length ? `Đã chạy: ${usageTailParts.join(" · ")}` : "Chưa phát sinh lượt chạy";

  // 1. Apply user-configured custom package budget if gateway didn't provide explicit numeric quota
  if (
    budget > 0 &&
    (!rawQuota ||
      rawQuota.source === "live_probe" ||
      rawQuota.source === "custom_budget" ||
      (rawQuota.total === null && rawQuota.remaining === null && !rawQuota.invalid && !rawQuota.exhausted))
  ) {
    const remaining = Math.max(0, budget - videosCreated);
    const remainPct = Math.max(0, Math.min(100, Math.round((remaining / budget) * 100)));
    const exhausted = remaining <= 0;
    return {
      checked: Boolean(rawQuota?.checked || videosCreated > 0 || true),
      checkedAt: Number(rawQuota?.checkedAt || Date.now()),
      source: "custom_budget",
      unit: "videos",
      total: budget,
      used: videosCreated,
      remaining,
      remainPct,
      estimatedVideosLeft: remaining,
      exhausted,
      invalid: Boolean(rawQuota?.invalid),
      unlimited: false,
      displayRemainingVi: exhausted
        ? `Hết lượt gói (${videosCreated}/${budget} lượt)`
        : `Còn ${remaining} / ${budget} lượt tạo`,
      displaySubVi: `Đã tạo ${videosCreated}/${budget} lượt (${remainPct}% còn lại)`,
      shortPillVi: exhausted ? "Hết lượt (0%)" : `Còn ${remaining}/${budget} lượt (${remainPct}%)`,
    };
  }

  if (!rawQuota || typeof rawQuota !== "object") {
    return {
      checked: false,
      checkedAt: 0,
      source: "unchecked",
      unit: "unknown",
      total: null,
      used: videosCreated,
      remaining: null,
      remainPct: null,
      estimatedVideosLeft: null,
      exhausted: false,
      invalid: false,
      unlimited: false,
      displayRemainingVi: "Chưa check dung lượng",
      displaySubVi: usageTailVi,
      shortPillVi: "Bấm Check dung lượng",
    };
  }

  if (rawQuota.invalid) {
    return {
      checked: true,
      checkedAt: Number(rawQuota.checkedAt || Date.now()),
      source: rawQuota.source || "error",
      unit: "unknown",
      total: 0,
      used: 0,
      remaining: 0,
      remainPct: 0,
      estimatedVideosLeft: 0,
      exhausted: false,
      invalid: true,
      unlimited: false,
      displayRemainingVi: rawQuota.errorVi || "API Key không hợp lệ / Hết hạn",
      displaySubVi: usageTailVi,
      shortPillVi: "Key lỗi (0%)",
    };
  }

  if (rawQuota.unlimited) {
    const usedLabel =
      rawQuota.unit === "usd" && rawQuota.used !== null
        ? `Đã dùng ${formatUsdVi(rawQuota.used)}`
        : rawQuota.unit === "tokens" && rawQuota.used !== null
        ? `Đã dùng ${formatTokenCountVi(rawQuota.used)}`
        : usageTailVi;
    return {
      checked: true,
      checkedAt: Number(rawQuota.checkedAt || Date.now()),
      source: rawQuota.source || "billing_unlimited",
      unit: "unlimited",
      total: null,
      used: toFiniteNumber(rawQuota.used) || 0,
      remaining: null,
      remainPct: 100,
      estimatedVideosLeft: null,
      exhausted: false,
      invalid: false,
      unlimited: true,
      displayRemainingVi: "Không giới hạn dung lượng",
      displaySubVi: usedLabel,
      shortPillVi: "Không giới hạn (100%)",
    };
  }

  const unit = String(rawQuota.unit || "unknown");
  const total = toFiniteNumber(rawQuota.total);
  let remaining = toFiniteNumber(rawQuota.remaining);
  let used = toFiniteNumber(rawQuota.used);

  if (remaining === null && total !== null && used !== null) {
    remaining = Math.max(0, total - used);
  }
  if (used === null && total !== null && remaining !== null) {
    used = Math.max(0, total - remaining);
  }

  if (rawQuota.exhausted) {
    remaining = 0;
  }

  if (remaining !== null) {
    const exhausted = Boolean(rawQuota.exhausted) || remaining <= 0;
    let remainPct =
      total !== null && total > 0
        ? Math.max(0, Math.min(100, Math.round((remaining / total) * 100)))
        : exhausted
        ? 0
        : 100;

    let remText = "";
    let totalText = "";
    let usedText = "";
    let estVideos = null;

    if (unit === "usd") {
      remText = formatUsdVi(remaining);
      totalText = total !== null && total > 0 ? formatUsdVi(total) : "";
      usedText = used !== null ? `Đã dùng ${formatUsdVi(used)}` : "";
    } else if (unit === "tokens") {
      remText = formatTokenCountVi(remaining);
      totalText = total !== null && total > 0 ? formatTokenCountVi(total) : "";
      usedText = used !== null ? `Đã dùng ${formatTokenCountVi(used)}` : "";
      // Roughly ~33M tokens per 1B/30 Muse video benchmark when total >= 100M
      if (total !== null && total >= 1e8) {
        estVideos = Math.max(0, Math.floor(remaining / 33333333));
      }
    } else if (unit === "videos") {
      const remInt = Math.max(0, Math.floor(remaining));
      const totInt = total !== null && total > 0 ? Math.floor(total) : null;
      remText = `${remInt} lượt Video`;
      totalText = totInt ? `${totInt} lượt` : "";
      usedText = used !== null ? `Đã tạo ${Math.floor(used)} lượt` : "";
      estVideos = remInt;
    } else if (unit === "requests") {
      const remInt = Math.max(0, Math.floor(remaining));
      const totInt = total !== null && total > 0 ? Math.floor(total) : null;
      remText = `${remInt} lượt gọi`;
      totalText = totInt ? `${totInt}` : "";
      usedText = used !== null ? `Đã gọi ${Math.floor(used)} lượt` : "";
    } else {
      remText = formatCreditsVi(remaining, "credit");
      totalText = total !== null && total > 0 ? formatCreditsVi(total, "credit") : "";
      usedText = used !== null ? `Đã dùng ${formatCreditsVi(used, "credit")}` : "";
    }

    const displayRemainingVi = exhausted
      ? `Hết dung lượng (${totalText ? `0 / ${totalText}` : "0%"})`
      : totalText
      ? `Còn ${remText} / ${totalText}`
      : `Còn ${remText}`;

    const subParts = [];
    if (usedText) subParts.push(usedText);
    if (estVideos !== null && unit !== "videos") subParts.push(`~${estVideos} video`);
    if (videosCreated > 0) subParts.push(`Tool đã chạy: ${videosCreated} Video`);
    const displaySubVi = subParts.length ? subParts.join(" · ") : usageTailVi;

    const shortPillVi = exhausted
      ? "Hết dung lượng (0%)"
      : total !== null && total > 0
      ? `Còn ${remText} (${remainPct}%)`
      : `Còn ${remText}`;

    return {
      checked: true,
      checkedAt: Number(rawQuota.checkedAt || Date.now()),
      source: rawQuota.source || "api_quota",
      unit,
      total,
      used,
      remaining,
      remainPct,
      estimatedVideosLeft: estVideos,
      exhausted,
      invalid: false,
      unlimited: false,
      displayRemainingVi,
      displaySubVi,
      shortPillVi,
    };
  }

  if (rawQuota.exhausted) {
    return {
      checked: true,
      checkedAt: Number(rawQuota.checkedAt || Date.now()),
      source: rawQuota.source || "http_429_quota",
      unit: "unknown",
      total: 0,
      used: videosCreated,
      remaining: 0,
      remainPct: 0,
      estimatedVideosLeft: 0,
      exhausted: true,
      invalid: false,
      unlimited: false,
      displayRemainingVi: rawQuota.errorVi || "Hết dung lượng / Hết hạn mức API (0%)",
      displaySubVi: usageTailVi,
      shortPillVi: "Hết dung lượng (0%)",
    };
  }

  // Key verified LIVE via /models or live generation, gateway doesn't expose numeric balance
  return {
    checked: true,
    checkedAt: Number(rawQuota.checkedAt || Date.now()),
    source: rawQuota.source || "live_probe",
    unit: "live",
    total: null,
    used: videosCreated,
    remaining: null,
    remainPct: 100,
    estimatedVideosLeft: null,
    exhausted: false,
    invalid: false,
    unlimited: false,
    displayRemainingVi: "Key LIVE · Sẵn sàng tạo Video",
    displaySubVi: `${usageTailVi} (Cổng không giới hạn / ẩn số dư)`,
    shortPillVi: videosCreated > 0 ? `LIVE · Đã tạo ${videosCreated} Video` : "Key LIVE (Sẵn sàng)",
  };
}

function parseQuotaFromHeaders(headers) {
  if (!headers || typeof headers.get !== "function") return null;
  const g = (name) => headers.get(name);

  // 1. Explicit video quota headers
  const remVideos = toFiniteNumber(
    g("x-video-quota-remaining") ?? g("x-remaining-videos") ?? g("x-muse-videos-remaining")
  );
  const limVideos = toFiniteNumber(
    g("x-video-quota-limit") ?? g("x-max-videos") ?? g("x-muse-videos-limit")
  );
  if (remVideos !== null) {
    return {
      checked: true,
      checkedAt: Date.now(),
      source: "quota_headers",
      unit: "videos",
      remaining: Math.max(0, remVideos),
      total: limVideos !== null && limVideos > 0 ? limVideos : null,
      exhausted: remVideos <= 0,
    };
  }

  // 2. Explicit balance / credits / USD quota headers
  const remBalance = toFiniteNumber(
    g("x-balance-remaining") ?? g("x-account-balance") ?? g("x-usd-remaining")
  );
  const limBalance = toFiniteNumber(g("x-balance-limit") ?? g("x-usd-limit"));
  if (remBalance !== null) {
    return {
      checked: true,
      checkedAt: Date.now(),
      source: "quota_headers",
      unit: "usd",
      remaining: Math.max(0, remBalance),
      total: limBalance !== null && limBalance > 0 ? limBalance : null,
      exhausted: remBalance <= 0,
    };
  }

  const remCredits = toFiniteNumber(
    g("x-credits-remaining") ?? g("x-quota-remaining") ?? g("x-remaining-quota")
  );
  const limCredits = toFiniteNumber(
    g("x-credits-limit") ?? g("x-quota-limit") ?? g("x-total-quota")
  );
  if (remCredits !== null) {
    const unitGuess = limCredits !== null && limCredits >= 1000000 ? "tokens" : "credits";
    return {
      checked: true,
      checkedAt: Date.now(),
      source: "quota_headers",
      unit: unitGuess,
      remaining: Math.max(0, remCredits),
      total: limCredits !== null && limCredits > 0 ? limCredits : null,
      exhausted: remCredits <= 0,
    };
  }

  // 3. Token rate-limit / token pool headers
  const remTokens = toFiniteNumber(
    g("x-ratelimit-remaining-tokens") ?? g("anthropic-ratelimit-tokens-remaining")
  );
  const limTokens = toFiniteNumber(
    g("x-ratelimit-limit-tokens") ?? g("anthropic-ratelimit-tokens-limit")
  );
  if (remTokens !== null) {
    return {
      checked: true,
      checkedAt: Date.now(),
      source: "ratelimit_headers",
      unit: "tokens",
      remaining: Math.max(0, remTokens),
      total: limTokens !== null && limTokens > 0 ? limTokens : null,
      exhausted: remTokens <= 0,
    };
  }

  // 4. Request rate-limit headers
  const remReqs = toFiniteNumber(
    g("x-ratelimit-remaining-requests") ?? g("ratelimit-remaining")
  );
  const limReqs = toFiniteNumber(
    g("x-ratelimit-limit-requests") ?? g("ratelimit-limit")
  );
  if (remReqs !== null) {
    return {
      checked: true,
      checkedAt: Date.now(),
      source: "ratelimit_requests",
      unit: "requests",
      remaining: Math.max(0, remReqs),
      total: limReqs !== null && limReqs > 0 ? limReqs : null,
      exhausted: remReqs <= 0,
    };
  }

  return null;
}

function parseQuotaFromFlexibleJson(json, fallbackSource = "quota_api") {
  if (!json || typeof json !== "object") return null;
  const d =
    json.data && typeof json.data === "object" && !Array.isArray(json.data)
      ? json.data
      : json.quota && typeof json.quota === "object"
      ? json.quota
      : json.billing && typeof json.billing === "object"
      ? json.billing
      : json;

  if (!d || typeof d !== "object") return null;

  if (d.unlimited === true || d.is_unlimited === true) {
    return {
      checked: true,
      checkedAt: Date.now(),
      source: fallbackSource,
      unit: d.currency === "USD" || d.unit === "usd" ? "usd" : "unlimited",
      unlimited: true,
      used: toFiniteNumber(d.usage ?? d.total_usage ?? d.used ?? 0),
    };
  }

  // 1. Video count quota
  const remVideos = toFiniteNumber(
    d.remaining_videos ?? d.videos_remaining ?? d.video_quota_remaining
  );
  const totVideos = toFiniteNumber(
    d.max_videos ?? d.total_videos ?? d.video_quota_limit ?? d.videos_limit
  );
  const usedVideos = toFiniteNumber(d.used_videos ?? d.videos_used);
  if (remVideos !== null || (totVideos !== null && usedVideos !== null)) {
    const rem = remVideos !== null ? remVideos : Math.max(0, totVideos - usedVideos);
    return {
      checked: true,
      checkedAt: Date.now(),
      source: fallbackSource,
      unit: "videos",
      remaining: Math.max(0, rem),
      total: totVideos,
      used: usedVideos,
      exhausted: rem <= 0,
    };
  }

  // 2. Token quota
  const remTokens = toFiniteNumber(
    d.remaining_tokens ?? d.tokens_remaining ?? d.token_quota_remaining
  );
  const totTokens = toFiniteNumber(
    d.total_tokens_limit ?? d.token_limit ?? d.tokens_limit ?? (remTokens !== null ? d.total_tokens : null)
  );
  const usedTokens = toFiniteNumber(d.used_tokens ?? d.tokens_used);
  if (remTokens !== null || (totTokens !== null && usedTokens !== null)) {
    const rem = remTokens !== null ? remTokens : Math.max(0, totTokens - usedTokens);
    return {
      checked: true,
      checkedAt: Date.now(),
      source: fallbackSource,
      unit: "tokens",
      remaining: Math.max(0, rem),
      total: totTokens,
      used: usedTokens,
      exhausted: rem <= 0,
    };
  }

  // 3. OpenAI credit_grants format ({ total_granted, total_used, total_available })
  const cgAvail = toFiniteNumber(d.total_available);
  const cgGranted = toFiniteNumber(d.total_granted);
  const cgUsed = toFiniteNumber(d.total_used);
  if (cgAvail !== null || cgGranted !== null) {
    const rem =
      cgAvail !== null
        ? cgAvail
        : cgGranted !== null && cgUsed !== null
        ? Math.max(0, cgGranted - cgUsed)
        : null;
    if (rem !== null) {
      return {
        checked: true,
        checkedAt: Date.now(),
        source: "credit_grants",
        unit: "usd",
        remaining: Math.max(0, rem),
        total: cgGranted,
        used: cgUsed,
        exhausted: rem <= 0,
      };
    }
  }

  // 4. OpenRouter / LiteLLM credits & key info ({ total_credits, total_usage } or { limit, usage, limit_remaining })
  const totCredits = toFiniteNumber(d.total_credits ?? d.credits_limit ?? d.credit_limit);
  const remCreditsExplicit = toFiniteNumber(d.credits_remaining ?? d.remaining_credits);
  const totUsage = toFiniteNumber(d.total_usage ?? d.credits_used);
  if (remCreditsExplicit !== null || (totCredits !== null && totUsage !== null)) {
    const rem =
      remCreditsExplicit !== null
        ? remCreditsExplicit
        : Math.max(0, totCredits - totUsage);
    const explicitUnit = String(d.unit || d.currency || "").toLowerCase();
    const unit = explicitUnit === "credits" || explicitUnit === "credit" ? "credits" : "usd";
    return {
      checked: true,
      checkedAt: Date.now(),
      source: fallbackSource,
      unit,
      remaining: Math.max(0, rem),
      total: totCredits,
      used: totUsage,
      exhausted: rem <= 0,
    };
  }

  if ("limit" in d && ("limit_remaining" in d || "usage" in d)) {
    if (d.limit === null && toFiniteNumber(d.usage) !== null) {
      return {
        checked: true,
        checkedAt: Date.now(),
        source: fallbackSource,
        unit: "usd",
        unlimited: true,
        used: toFiniteNumber(d.usage),
      };
    }
    const lim = toFiniteNumber(d.limit);
    const usg = toFiniteNumber(d.usage);
    const limRem = toFiniteNumber(d.limit_remaining);
    if (limRem !== null || (lim !== null && usg !== null)) {
      const rem = limRem !== null ? limRem : Math.max(0, lim - usg);
      return {
        checked: true,
        checkedAt: Date.now(),
        source: fallbackSource,
        unit: String(d.unit || "usd").toLowerCase() === "tokens" ? "tokens" : "usd",
        remaining: Math.max(0, rem),
        total: lim,
        used: usg,
        exhausted: rem <= 0,
      };
    }
  }

  // 5. Generic quota_remaining / balance / remaining_usd
  const explicitUnit = String(d.unit || d.currency || "").toLowerCase();
  const remQuota = toFiniteNumber(
    d.remaining_usd ?? d.quota_remaining ?? d.remaining_quota ?? d.balance ?? d.available_balance
  );
  const totQuota = toFiniteNumber(
    d.total_usd ?? d.quota_limit ?? d.total_quota ?? d.total_balance ?? d.hard_limit_usd
  );
  const usedQuota = toFiniteNumber(d.used_usd ?? d.quota_used ?? d.used_quota);
  if (remQuota !== null || (totQuota !== null && usedQuota !== null)) {
    const rem = remQuota !== null ? remQuota : Math.max(0, totQuota - usedQuota);
    let unit = "usd";
    if (explicitUnit.includes("token")) unit = "tokens";
    else if (explicitUnit.includes("video")) unit = "videos";
    else if (explicitUnit.includes("credit")) unit = "credits";
    else if (!explicitUnit && (totQuota || rem) >= 1000000) unit = "tokens";
    return {
      checked: true,
      checkedAt: Date.now(),
      source: fallbackSource,
      unit,
      remaining: Math.max(0, rem),
      total: totQuota,
      used: usedQuota,
      exhausted: rem <= 0,
    };
  }

  return null;
}

function parseMuseApiKeyEntries(rawKeys = "", defaultBaseUrl = DEFAULT_MUSE_API_BASE_URL) {
  const text = Array.isArray(rawKeys) ? rawKeys.join("\n") : String(rawKeys || "");
  if (!text.trim()) return [];
  const lines = text
    .split(/[\r\n,;]+/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#"));

  const entries = [];
  const seen = new Set();
  for (const line of lines) {
    let keyPart = line;
    let customBase = "";
    if (line.includes("|")) {
      const parts = line.split("|").map((p) => p.trim()).filter(Boolean);
      if (parts[0]) keyPart = parts[0];
      if (parts[1] && /^(?:https?:\/\/|[a-z0-9.-]+\.[a-z]{2,})/i.test(parts[1])) {
        customBase = normalizeMuseApiBaseUrl(parts[1]);
      }
    }
    keyPart = keyPart.replace(/^Bearer\s+/i, "").trim();
    if (!keyPart || keyPart.length < 4) continue;
    const resolvedBase = customBase || normalizeMuseApiBaseUrl(defaultBaseUrl);
    const dedupeKey = `${keyPart}@${resolvedBase}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    entries.push({
      key: keyPart,
      masked: maskMuseApiKey(keyPart),
      baseUrl: resolvedBase,
      cacheId: hashMuseKeyCacheId(keyPart, resolvedBase),
    });
  }
  return entries;
}

function extractVideoPayloadFromJson(json) {
  if (!json || typeof json !== "object") return null;

  const b64Candidates = [
    json.b64_json,
    json.video_base64,
    json.video?.b64_json,
    json.output?.b64_json,
    Array.isArray(json.data) ? json.data[0]?.b64_json : null,
    Array.isArray(json.videos) ? json.videos[0]?.b64_json : null,
  ];
  for (const b64 of b64Candidates) {
    if (typeof b64 === "string" && b64.trim().length > 32) {
      const raw = b64.includes(",") ? b64.split(",")[1] : b64;
      return { kind: "b64", b64: raw.trim(), mime: "video/mp4" };
    }
  }

  const urlCandidates = [
    json.url,
    json.video_url,
    json.download_url,
    typeof json.video === "string" ? json.video : json.video?.url,
    json.video?.video_url,
    typeof json.output === "string" ? json.output : json.output?.video_url,
    json.output?.url,
    json.result?.video_url,
    json.result?.url,
    Array.isArray(json.data) ? json.data[0]?.url || json.data[0]?.video_url : json.data?.url || json.data?.video_url,
    Array.isArray(json.videos)
      ? typeof json.videos[0] === "string"
        ? json.videos[0]
        : json.videos[0]?.url || json.videos[0]?.video_url
      : null,
    Array.isArray(json.outputs)
      ? typeof json.outputs[0] === "string"
        ? json.outputs[0]
        : json.outputs[0]?.url
      : null,
  ];

  for (const u of urlCandidates) {
    if (typeof u === "string" && /^(?:https?:\/\/|data:video\/)/i.test(u.trim())) {
      const trimmed = u.trim();
      if (/^data:video\/[^;]+;base64,/i.test(trimmed)) {
        const commaIdx = trimmed.indexOf(",");
        return {
          kind: "b64",
          b64: trimmed.slice(commaIdx + 1),
          mime: trimmed.slice(5, trimmed.indexOf(";")) || "video/mp4",
        };
      }
      return { kind: "url", url: trimmed, mime: "video/mp4" };
    }
  }

  const msgText =
    json.choices?.[0]?.message?.content ||
    json.output_text ||
    (Array.isArray(json.output) ? json.output[0]?.content?.[0]?.text : "") ||
    "";
  if (typeof msgText === "string" && msgText.includes("http")) {
    const m = msgText.match(/https?:\/\/[^\s"'<>()]+\.(?:mp4|webm|mov)(?:\?[^\s"'<>()]*)?/i);
    if (m && m[0]) {
      return { kind: "url", url: m[0], mime: "video/mp4" };
    }
  }

  return null;
}

function extractImagePayloadFromJson(json) {
  if (!json || typeof json !== "object") return null;
  const item = Array.isArray(json.data)
    ? json.data[0]
    : Array.isArray(json.images)
    ? json.images[0]
    : json.image || json.output || json;

  const b64 =
    (item && typeof item === "object" ? item.b64_json || item.base64 : null) ||
    json.b64_json;
  if (typeof b64 === "string" && b64.trim().length > 24) {
    const raw = b64.includes(",") ? b64.split(",")[1] : b64;
    return { kind: "b64", b64: raw.trim(), mime: "image/png" };
  }

  const u =
    (typeof item === "string" ? item : item?.url || item?.image_url) ||
    json.url ||
    json.image_url;
  if (typeof u === "string" && /^(?:https?:\/\/|data:image\/)/i.test(u.trim())) {
    const trimmed = u.trim();
    if (/^data:image\/[^;]+;base64,/i.test(trimmed)) {
      const commaIdx = trimmed.indexOf(",");
      return {
        kind: "b64",
        b64: trimmed.slice(commaIdx + 1),
        mime: trimmed.slice(5, trimmed.indexOf(";")) || "image/png",
      };
    }
    return { kind: "url", url: trimmed, mime: "image/png" };
  }
  return null;
}

function extractAsyncTaskInfo(json) {
  if (!json || typeof json !== "object") return null;
  const taskId =
    json.id ||
    json.task_id ||
    json.job_id ||
    json.request_id ||
    json.generation_id ||
    json.data?.id ||
    json.data?.task_id ||
    "";
  const status = String(
    json.status || json.state || json.phase || json.data?.status || ""
  )
    .trim()
    .toLowerCase();
  const statusUrl = String(
    json.status_url || json.poll_url || json.urls?.get || json.data?.status_url || ""
  ).trim();
  const errMsg =
    json.error?.message ||
    (typeof json.error === "string" ? json.error : "") ||
    json.failure_reason ||
    json.data?.error ||
    "";
  if (!taskId && !statusUrl) return null;
  return {
    taskId: String(taskId || ""),
    status,
    statusUrl,
    error: String(errMsg || "").trim(),
  };
}

class MuseApiClient {
  constructor(store, logger = null) {
    this.store = store;
    this.logger = typeof logger === "function" ? logger : () => {};
    this._rrCursor = 0;
    this._keyRuntimeMap = new Map();
    this._inflightQuotaChecks = new Map();
  }

  getSettings() {
    const s = this.store?.settings || {};
    return {
      enabled: Boolean(s.museApiEnabled),
      mode: ["prefer_api", "api_only", "hybrid_pool", "accounts_only"].includes(s.museApiMode)
        ? s.museApiMode
        : "prefer_api",
      baseUrl: normalizeMuseApiBaseUrl(s.museApiBaseUrl || DEFAULT_MUSE_API_BASE_URL),
      keysRaw: String(s.museApiKeys || ""),
      videoModel: String(s.museApiVideoModel || DEFAULT_MUSE_API_VIDEO_MODEL).trim() || DEFAULT_MUSE_API_VIDEO_MODEL,
      imageModel: String(s.museApiImageModel || DEFAULT_MUSE_API_IMAGE_MODEL).trim() || DEFAULT_MUSE_API_IMAGE_MODEL,
      chatModel: String(s.museApiChatModel || DEFAULT_MUSE_API_CHAT_MODEL).trim() || DEFAULT_MUSE_API_CHAT_MODEL,
      budgetLimit: Math.max(0, Number(s.museApiBudgetLimit || 0) || 0),
    };
  }

  getKeyEntries(overrideRawKeys = undefined, overrideBaseUrl = undefined) {
    const cfg = this.getSettings();
    const raw = overrideRawKeys !== undefined ? overrideRawKeys : cfg.keysRaw;
    const base = overrideBaseUrl ? normalizeMuseApiBaseUrl(overrideBaseUrl) : cfg.baseUrl;
    return parseMuseApiKeyEntries(raw, base);
  }

  _getOrInitRuntime(entry) {
    let rt = this._keyRuntimeMap.get(entry.key);
    if (!rt) {
      const persistedCache = this.store?.settings?.museApiQuotaCache || {};
      const cached = persistedCache[entry.cacheId] || null;
      rt = {
        requests: Number(cached?.requests || 0),
        videosCreated: Number(cached?.videosCreated || 0),
        imagesCreated: Number(cached?.imagesCreated || 0),
        chatsCompleted: Number(cached?.chatsCompleted || 0),
        tokensUsed: Number(cached?.tokensUsed || 0),
        lastLatencyMs: Number(cached?.lastLatencyMs || 0),
        lastOk: cached?.lastOk !== undefined ? cached.lastOk : undefined,
        lastError: String(cached?.lastError || ""),
        cooldownUntil: 0,
        rawQuota: cached?.rawQuota || null,
      };
      this._keyRuntimeMap.set(entry.key, rt);
    }
    return rt;
  }

  _persistRuntimeToStore(entry, rt) {
    if (!this.store || !this.store.settings || !entry?.cacheId) return;
    const prevCache =
      this.store.settings.museApiQuotaCache && typeof this.store.settings.museApiQuotaCache === "object"
        ? { ...this.store.settings.museApiQuotaCache }
        : {};
    prevCache[entry.cacheId] = {
      masked: entry.masked,
      baseUrl: entry.baseUrl,
      requests: Number(rt.requests || 0),
      videosCreated: Number(rt.videosCreated || 0),
      imagesCreated: Number(rt.imagesCreated || 0),
      chatsCompleted: Number(rt.chatsCompleted || 0),
      tokensUsed: Number(rt.tokensUsed || 0),
      lastLatencyMs: Number(rt.lastLatencyMs || 0),
      lastOk: rt.lastOk,
      lastError: String(rt.lastError || ""),
      rawQuota: rt.rawQuota || null,
      updatedAt: Date.now(),
    };
    // Keep cache bounded to 100 most recent keys
    const cacheKeys = Object.keys(prevCache);
    if (cacheKeys.length > 100) {
      cacheKeys
        .sort((a, b) => Number(prevCache[a]?.updatedAt || 0) - Number(prevCache[b]?.updatedAt || 0))
        .slice(0, cacheKeys.length - 100)
        .forEach((k) => delete prevCache[k]);
    }
    this.store.saveSettings({ museApiQuotaCache: prevCache });
  }

  hasActiveApi() {
    const cfg = this.getSettings();
    if (!cfg.enabled || cfg.mode === "accounts_only") return false;
    return this.getKeyEntries().length > 0;
  }

  shouldUseApiForRequest(requestedAccountId = "", liveBrowserAccountCount = 0) {
    const reqId = String(requestedAccountId || "").trim();
    const entries = this.getKeyEntries();
    if (reqId === "__MUSE_API__") {
      if (!entries.length) {
        throw new Error(
          "Chưa nhập Muse API Key! Vui lòng mở [🔑 Tích hợp API Muse] hoặc [Cổng API & Cài đặt] để dán API Key trước."
        );
      }
      return { useApi: true, allowBrowserFallback: false };
    }
    if (reqId) {
      return { useApi: false, allowBrowserFallback: true };
    }
    const cfg = this.getSettings();
    if (!cfg.enabled || cfg.mode === "accounts_only" || entries.length === 0) {
      return { useApi: false, allowBrowserFallback: true };
    }
    if (cfg.mode === "api_only") {
      return { useApi: true, allowBrowserFallback: false };
    }
    if (cfg.mode === "hybrid_pool" && liveBrowserAccountCount > 0) {
      this._hybridToggle = !this._hybridToggle;
      if (!this._hybridToggle) {
        return { useApi: false, allowBrowserFallback: true };
      }
      return { useApi: true, allowBrowserFallback: true };
    }
    return { useApi: true, allowBrowserFallback: liveBrowserAccountCount > 0 };
  }

  _buildAggregateQuotaSummary(keysSummary, persistedStats, cfg) {
    const totalKeys = keysSummary.length;
    const totalVideos = Number(persistedStats.videosCreated || 0);
    const totalImages = Number(persistedStats.imagesCreated || 0);
    const totalTokensUsed = Number(persistedStats.tokensUsed || 0);

    if (totalKeys === 0) {
      return {
        hasQuotaData: false,
        checkedKeyCount: 0,
        totalKeyCount: 0,
        liveKeyCount: 0,
        exhaustedKeyCount: 0,
        invalidKeyCount: 0,
        overallRemainPct: 0,
        level: "idle",
        headlineVi: "Chưa nhập Muse API Key",
        sublineVi: "Dán API Key để dùng & kiểm tra dung lượng trực tiếp",
        toolbarPillVi: "Chưa có Key",
        lastCheckedAt: 0,
      };
    }

    const checkedKeys = keysSummary.filter((k) => k.quota && k.quota.checked);
    const exhaustedKeys = keysSummary.filter((k) => k.quota?.exhausted);
    const invalidKeys = keysSummary.filter((k) => k.quota?.invalid);
    const liveKeys = keysSummary.filter((k) => !k.quota?.exhausted && !k.quota?.invalid);
    const lastCheckedAt = keysSummary.reduce(
      (mx, k) => Math.max(mx, Number(k.quota?.checkedAt || 0)),
      Number(persistedStats.lastQuotaCheckAt || 0)
    );

    if (checkedKeys.length === 0) {
      const pctGuess = cfg.enabled ? 100 : 0;
      return {
        hasQuotaData: false,
        checkedKeyCount: 0,
        totalKeyCount: totalKeys,
        liveKeyCount: liveKeys.length,
        exhaustedKeyCount: 0,
        invalidKeyCount: 0,
        overallRemainPct: pctGuess,
        level: cfg.enabled ? "ok" : "idle",
        headlineVi: `${totalKeys} API Key sẵn sàng (Bấm Check dung lượng)`,
        sublineVi:
          totalVideos > 0
            ? `Đã tạo qua API: ${totalVideos} Video · ${totalImages} Ảnh`
            : "Tự động cập nhật dung lượng ngay khi chạy hoặc bấm Check",
        toolbarPillVi:
          totalVideos > 0
            ? `${totalKeys} Key · Đã tạo ${totalVideos} Video`
            : `${totalKeys} Key · Bấm Check`,
        lastCheckedAt,
      };
    }

    // Group numeric quotas if keys share a unit (usd, tokens, videos, credits)
    const numericKeys = checkedKeys.filter(
      (k) => !k.quota.invalid && !k.quota.unlimited && k.quota.remaining !== null
    );
    const unlimitedKeys = checkedKeys.filter((k) => k.quota.unlimited);

    let headlineVi = "";
    let toolbarPillVi = "";
    let overallRemainPct = 100;

    if (liveKeys.length === 0) {
      overallRemainPct = 0;
      if (invalidKeys.length === totalKeys) {
        headlineVi = `Tất cả ${totalKeys} API Key báo lỗi / hết hạn (0%)`;
        toolbarPillVi = `Key lỗi (0%)`;
      } else {
        headlineVi = `Đã hết dung lượng cả ${totalKeys} API Key (0%)`;
        toolbarPillVi = `Hết dung lượng (0%)`;
      }
    } else if (unlimitedKeys.length > 0 && numericKeys.length === 0) {
      overallRemainPct = 100;
      headlineVi = `${unlimitedKeys.length}/${totalKeys} Key Không giới hạn dung lượng`;
      toolbarPillVi = `Không giới hạn · ${totalVideos} Video`;
    } else if (numericKeys.length > 0) {
      const primaryUnit = numericKeys[0].quota.unit;
      const sameUnitKeys = numericKeys.filter((k) => k.quota.unit === primaryUnit);
      const sumRem = sameUnitKeys.reduce((acc, k) => acc + Number(k.quota.remaining || 0), 0);
      const allHaveTotal = sameUnitKeys.every((k) => k.quota.total !== null && k.quota.total > 0);
      const sumTot = allHaveTotal
        ? sameUnitKeys.reduce((acc, k) => acc + Number(k.quota.total || 0), 0)
        : null;

      if (sumTot && sumTot > 0) {
        overallRemainPct = Math.max(0, Math.min(100, Math.round((sumRem / sumTot) * 100)));
      } else {
        const avg =
          sameUnitKeys.reduce((acc, k) => acc + Number(k.quota.remainPct ?? 100), 0) /
          Math.max(1, sameUnitKeys.length);
        overallRemainPct = Math.max(0, Math.min(100, Math.round(avg)));
      }

      let remStr = "";
      let totStr = "";
      if (primaryUnit === "usd") {
        remStr = formatUsdVi(sumRem);
        totStr = sumTot ? formatUsdVi(sumTot) : "";
      } else if (primaryUnit === "tokens") {
        remStr = formatTokenCountVi(sumRem);
        totStr = sumTot ? formatTokenCountVi(sumTot) : "";
      } else if (primaryUnit === "videos") {
        remStr = `${Math.floor(sumRem)} lượt Video`;
        totStr = sumTot ? `${Math.floor(sumTot)} lượt` : "";
      } else if (primaryUnit === "requests") {
        remStr = `${Math.floor(sumRem)} lượt gọi`;
        totStr = sumTot ? `${Math.floor(sumTot)}` : "";
      } else {
        remStr = formatCreditsVi(sumRem, "credit");
        totStr = sumTot ? formatCreditsVi(sumTot, "credit") : "";
      }

      headlineVi = totStr
        ? `Còn ${remStr} / ${totStr} (${overallRemainPct}%)`
        : `Còn ${remStr} (${liveKeys.length}/${totalKeys} Key LIVE)`;
      toolbarPillVi = totStr
        ? `Còn ${remStr} / ${totStr} (${overallRemainPct}%)`
        : `Còn ${remStr}`;
      if (totalVideos > 0) {
        toolbarPillVi += ` · ${totalVideos} Video`;
      }
    } else {
      // Live probe keys (200 OK without numeric billing header)
      overallRemainPct = Math.round((liveKeys.length / Math.max(1, totalKeys)) * 100);
      headlineVi = `${liveKeys.length}/${totalKeys} API Key LIVE sẵn sàng`;
      toolbarPillVi =
        totalVideos > 0
          ? `${liveKeys.length}/${totalKeys} Key LIVE · ${totalVideos} Video`
          : `${liveKeys.length}/${totalKeys} Key LIVE (100%)`;
    }

    const level =
      liveKeys.length === 0 || overallRemainPct <= 10
        ? "danger"
        : overallRemainPct < 35 || exhaustedKeys.length > 0
        ? "warn"
        : "ok";

    const subParts = [`${liveKeys.length}/${totalKeys} Key LIVE`];
    if (exhaustedKeys.length > 0) subParts.push(`${exhaustedKeys.length} hết quota`);
    if (invalidKeys.length > 0) subParts.push(`${invalidKeys.length} lỗi`);
    subParts.push(`Đã chạy: ${totalVideos} Video`);
    if (totalImages > 0) subParts.push(`${totalImages} Ảnh`);
    if (totalTokensUsed > 0) subParts.push(formatTokenCountVi(totalTokensUsed));

    return {
      hasQuotaData: true,
      checkedKeyCount: checkedKeys.length,
      totalKeyCount: totalKeys,
      liveKeyCount: liveKeys.length,
      exhaustedKeyCount: exhaustedKeys.length,
      invalidKeyCount: invalidKeys.length,
      overallRemainPct,
      level,
      headlineVi,
      sublineVi: subParts.join(" · "),
      toolbarPillVi,
      lastCheckedAt,
    };
  }

  getStatus() {
    const cfg = this.getSettings();
    const entries = this.getKeyEntries();
    const persistedStats = this.store?.settings?.museApiStats || {};
    const now = Date.now();
    const keysSummary = entries.map((e, idx) => {
      const rt = this._getOrInitRuntime(e);
      const quota = buildNormalizedQuotaView(rt.rawQuota, rt, cfg.budgetLimit);
      const inCooldown = Number(rt.cooldownUntil || 0) > now;
      let status = "ready";
      if (quota.invalid) status = "invalid";
      else if (quota.exhausted) status = "exhausted";
      else if (inCooldown) status = "cooldown";
      else if (rt.lastOk === false) status = "error";

      return {
        index: idx + 1,
        masked: e.masked,
        baseUrl: e.baseUrl,
        status,
        videosCreated: Number(rt.videosCreated || 0),
        imagesCreated: Number(rt.imagesCreated || 0),
        tokensUsed: Number(rt.tokensUsed || 0),
        requests: Number(rt.requests || 0),
        lastLatencyMs: Number(rt.lastLatencyMs || 0),
        lastError: String(rt.lastError || ""),
        quota,
      };
    });

    const quotaSummary = this._buildAggregateQuotaSummary(keysSummary, persistedStats, cfg);

    return {
      ok: true,
      enabled: cfg.enabled,
      mode: cfg.mode,
      baseUrl: cfg.baseUrl,
      videoModel: cfg.videoModel,
      imageModel: cfg.imageModel,
      chatModel: cfg.chatModel,
      budgetLimit: cfg.budgetLimit,
      keyCount: entries.length,
      readyKeyCount: keysSummary.filter(
        (k) => k.status !== "cooldown" && k.status !== "exhausted" && k.status !== "invalid"
      ).length,
      keys: keysSummary,
      quotaSummary,
      stats: {
        videosCreated: Number(persistedStats.videosCreated || 0),
        imagesCreated: Number(persistedStats.imagesCreated || 0),
        chatsCompleted: Number(persistedStats.chatsCompleted || 0),
        tokensUsed: Number(persistedStats.tokensUsed || 0),
        lastUsedAt: Number(persistedStats.lastUsedAt || 0),
        lastQuotaCheckAt: Number(persistedStats.lastQuotaCheckAt || quotaSummary.lastCheckedAt || 0),
        lastError: String(persistedStats.lastError || ""),
      },
    };
  }

  _pickOrderedKeys(overrideEntries = null) {
    const cfg = this.getSettings();
    const entries = Array.isArray(overrideEntries) ? overrideEntries : this.getKeyEntries();
    if (!entries.length) return [];
    const now = Date.now();
    const start = this._rrCursor % entries.length;
    this._rrCursor = (this._rrCursor + 1) % entries.length;

    const ready = [];
    const cooling = [];
    const depleted = [];
    for (let i = 0; i < entries.length; i += 1) {
      const item = entries[(start + i) % entries.length];
      const rt = this._getOrInitRuntime(item);
      const q = buildNormalizedQuotaView(rt.rawQuota, rt, cfg.budgetLimit);
      if (q.invalid || q.exhausted) {
        depleted.push(item);
      } else if (Number(rt.cooldownUntil || 0) > now) {
        cooling.push(item);
      } else {
        ready.push(item);
      }
    }
    return [...ready, ...cooling, ...depleted];
  }

  _captureQuotaFromResponse(entry, res, jsonBody = null) {
    if (!entry) return;
    const rt = this._getOrInitRuntime(entry);
    let dirty = false;

    // 1. Track token consumption from standard usage block
    const usedTokensThisCall = toFiniteNumber(
      jsonBody?.usage?.total_tokens ??
        (toFiniteNumber(jsonBody?.usage?.prompt_tokens) !== null
          ? Number(jsonBody.usage.prompt_tokens || 0) + Number(jsonBody.usage.completion_tokens || 0)
          : null)
    );
    if (usedTokensThisCall !== null && usedTokensThisCall > 0) {
      rt.tokensUsed = Number(rt.tokensUsed || 0) + usedTokensThisCall;
      dirty = true;
      if (this.store?.settings) {
        const prev = this.store.settings.museApiStats || {};
        this.store.saveSettings({
          museApiStats: {
            ...prev,
            tokensUsed: Number(prev.tokensUsed || 0) + usedTokensThisCall,
          },
        });
      }
    }

    // 2. Check explicit quota/balance info inside JSON response body
    const bodyQuota =
      jsonBody && typeof jsonBody === "object"
        ? parseQuotaFromFlexibleJson(
            jsonBody.quota || jsonBody.billing || jsonBody.usage || jsonBody,
            "live_response_body"
          )
        : null;
    if (bodyQuota) {
      rt.rawQuota = bodyQuota;
      dirty = true;
    } else if (res?.headers) {
      // 3. Check HTTP quota & rate-limit headers
      const headerQuota = parseQuotaFromHeaders(res.headers);
      if (headerQuota) {
        const curSrc = rt.rawQuota?.source || "";
        const isAuthoritativeBilling =
          curSrc === "billing_usd" || curSrc === "credit_grants" || curSrc === "quota_api";
        // Always update if header carries explicit quota/balance/tokens, or if no authoritative billing is cached
        if (headerQuota.source !== "ratelimit_requests" || !isAuthoritativeBilling) {
          rt.rawQuota = headerQuota;
          dirty = true;
        }
      }
    }

    if (dirty) {
      this._keyRuntimeMap.set(entry.key, rt);
      this._persistRuntimeToStore(entry, rt);
    }
  }

  _refreshQuotaInBackground(entry, { force = false, minIntervalMs = 15000 } = {}) {
    if (!entry || !entry.key) return;
    const rt = this._getOrInitRuntime(entry);
    const lastAt = Number(rt.rawQuota?.checkedAt || 0);
    if (!force && lastAt > 0 && Date.now() - lastAt < minIntervalMs) {
      return;
    }
    this.checkKeyQuota(entry).catch(() => {});
  }

  _recordKeySuccess(entry, kind, latencyMs = 0) {
    const rt = this._getOrInitRuntime(entry);
    rt.requests = Number(rt.requests || 0) + 1;
    rt.lastOk = true;
    rt.lastError = "";
    rt.cooldownUntil = 0;
    if (latencyMs > 0) rt.lastLatencyMs = latencyMs;
    if (kind === "video") {
      rt.videosCreated = Number(rt.videosCreated || 0) + 1;
      // Live decrement cached video quota immediately before background refresh completes
      if (rt.rawQuota && rt.rawQuota.unit === "videos" && typeof rt.rawQuota.remaining === "number") {
        rt.rawQuota.remaining = Math.max(0, rt.rawQuota.remaining - 1);
        if (typeof rt.rawQuota.used === "number") rt.rawQuota.used += 1;
        rt.rawQuota.exhausted = rt.rawQuota.remaining <= 0;
        rt.rawQuota.checkedAt = Date.now();
      }
    }
    if (kind === "image") rt.imagesCreated = Number(rt.imagesCreated || 0) + 1;
    if (kind === "chat") rt.chatsCompleted = Number(rt.chatsCompleted || 0) + 1;
    if (!rt.rawQuota) {
      rt.rawQuota = {
        checked: true,
        checkedAt: Date.now(),
        source: "live_probe",
        unit: "live",
      };
    }
    this._keyRuntimeMap.set(entry.key, rt);
    this._persistRuntimeToStore(entry, rt);

    if (this.store && this.store.settings) {
      const prev = this.store.settings.museApiStats || {};
      const nextStats = {
        ...prev,
        videosCreated: Number(prev.videosCreated || 0) + (kind === "video" ? 1 : 0),
        imagesCreated: Number(prev.imagesCreated || 0) + (kind === "image" ? 1 : 0),
        chatsCompleted: Number(prev.chatsCompleted || 0) + (kind === "chat" ? 1 : 0),
        lastUsedAt: Date.now(),
        lastError: "",
      };
      this.store.saveSettings({ museApiStats: nextStats });
    }

    // Trigger non-blocking quota refresh after real generation so balance updates live while running
    if (kind === "video" || kind === "image" || kind === "chat") {
      this._refreshQuotaInBackground(entry, {
        force: kind === "video" || kind === "image",
        minIntervalMs: 10000,
      });
    }
  }

  _recordKeyFailure(entry, errMsg, statusCode = 0) {
    const rt = this._getOrInitRuntime(entry);
    rt.requests = Number(rt.requests || 0) + 1;
    rt.lastOk = false;
    rt.lastError = String(errMsg || "").slice(0, 180);
    const isQuotaExhausted =
      statusCode === 402 ||
      /insufficient_quota|quota\s*exceeded|billing_hard_limit|credit.*exhaust|out\s*of\s*credits|balance.*insufficient|hết\s*dung\s*lượng|hết\s*quota/i.test(
        rt.lastError
      );
    if (isQuotaExhausted) {
      rt.cooldownUntil = Date.now() + 5 * 60 * 1000;
      rt.rawQuota = {
        ...(rt.rawQuota || {}),
        checked: true,
        checkedAt: Date.now(),
        source: `http_${statusCode || 429}_quota`,
        exhausted: true,
        remaining: 0,
        errorVi: "Hết dung lượng / Hết quota API (0%)",
      };
    } else if (statusCode === 429 || /rate\s*limit/i.test(rt.lastError)) {
      rt.cooldownUntil = Date.now() + 60 * 1000;
    } else if (statusCode === 401 || statusCode === 403) {
      rt.cooldownUntil = Date.now() + 5 * 60 * 1000;
      rt.rawQuota = {
        checked: true,
        checkedAt: Date.now(),
        source: `http_${statusCode}_auth`,
        invalid: true,
        errorVi: `API Key không hợp lệ / bị từ chối (HTTP ${statusCode})`,
      };
    }
    this._keyRuntimeMap.set(entry.key, rt);
    this._persistRuntimeToStore(entry, rt);
    if (this.store && this.store.settings) {
      const prev = this.store.settings.museApiStats || {};
      this.store.saveSettings({
        museApiStats: {
          ...prev,
          lastError: String(errMsg || "").slice(0, 200),
        },
      });
    }
  }

  async _fetchWithTimeout(url, options = {}, timeoutMs = 45000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    if (typeof timer.unref === "function") timer.unref();
    try {
      return await fetch(url, { ...options, signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }
  }

  async _downloadBinaryFromUrl(mediaUrl, apiKey = "", baseOrigin = "", timeoutMs = 120000) {
    const headers = {};
    try {
      const u = new URL(mediaUrl);
      if (apiKey && baseOrigin && u.origin === baseOrigin) {
        headers.Authorization = `Bearer ${apiKey}`;
      }
    } catch (_e) {}
    const res = await this._fetchWithTimeout(mediaUrl, { method: "GET", headers }, timeoutMs);
    if (!res.ok) {
      throw new Error(`Tải file kết quả từ Muse API thất bại (HTTP ${res.status})`);
    }
    const mime = String(res.headers.get("content-type") || "").split(";")[0].trim();
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 16) {
      throw new Error("File kết quả tải từ Muse API bị rỗng");
    }
    return { buffer: buf, mime };
  }

  async checkKeyQuota(entry) {
    if (!entry || !entry.key) {
      throw new Error("Thiếu thông tin API Key để kiểm tra dung lượng");
    }
    if (this._inflightQuotaChecks.has(entry.cacheId)) {
      return this._inflightQuotaChecks.get(entry.cacheId);
    }

    const runCheck = async () => {
      const cfg = this.getSettings();
      const rt = this._getOrInitRuntime(entry);
      const baseCandidates = buildV1BaseCandidates(entry.baseUrl);
      const authHeaders = {
        Authorization: `Bearer ${entry.key}`,
        Accept: "application/json",
      };
      const t0 = Date.now();
      let detectedQuota = null;
      let sawLive200 = false;
      let authErrCode = 0;
      let quotaErrCode = 0;
      let lastNetErr = null;

      const safeGetJson = async (url, timeoutMs = 7500) => {
        try {
          const res = await this._fetchWithTimeout(url, { method: "GET", headers: authHeaders }, timeoutMs);
          let json = null;
          if (res.status !== 404 && res.status !== 405) {
            const txt = await res.text().catch(() => "");
            try {
              json = txt ? JSON.parse(txt) : null;
            } catch (_e) {
              json = null;
            }
          }
          return { ok: res.ok, status: res.status, headers: res.headers, json };
        } catch (err) {
          lastNetErr = err;
          return { ok: false, status: 0, headers: null, json: null, error: err };
        }
      };

      for (const v1Base of baseCandidates) {
        let origin = "";
        try {
          origin = new URL(v1Base).origin;
        } catch (_e) {}

        // Fire primary billing, quota, credits, key, and models probes concurrently (1 single RTT)
        const probeUrls = {
          sub: `${v1Base}/dashboard/billing/subscription`,
          grants: `${v1Base}/billing/credit_grants`,
          quota: `${v1Base}/quota`,
          credits: `${v1Base}/credits`,
          keyInfo: `${v1Base}/key`,
          authKey: origin ? `${origin}/api/v1/auth/key` : "",
          models: `${v1Base}/models`,
        };

        const [subRes, grantsRes, quotaRes, creditsRes, keyRes, authKeyRes, modelsRes] = await Promise.all([
          safeGetJson(probeUrls.sub),
          safeGetJson(probeUrls.grants),
          safeGetJson(probeUrls.quota),
          safeGetJson(probeUrls.credits),
          safeGetJson(probeUrls.keyInfo),
          probeUrls.authKey && probeUrls.authKey !== probeUrls.keyInfo
            ? safeGetJson(probeUrls.authKey)
            : Promise.resolve({ ok: false, status: 404 }),
          safeGetJson(probeUrls.models),
        ]);

        const allRes = [subRes, grantsRes, quotaRes, creditsRes, keyRes, authKeyRes, modelsRes];
        if (allRes.some((r) => r && r.ok)) {
          sawLive200 = true;
        }
        if (modelsRes.status === 401 || modelsRes.status === 403) {
          authErrCode = modelsRes.status;
        } else if (!sawLive200) {
          const any401 = allRes.find((r) => r.status === 401);
          if (any401) authErrCode = 401;
        }
        if (modelsRes.status === 402 || subRes.status === 402 || quotaRes.status === 402) {
          quotaErrCode = 402;
        }

        // Priority 1: Dashboard Billing Subscription + Usage (OpenAI / OneAPI / NewAPI standard)
        if (
          subRes.ok &&
          subRes.json &&
          (subRes.json.hard_limit_usd !== undefined || subRes.json.system_hard_limit_usd !== undefined)
        ) {
          const totalUsd = Number(subRes.json.hard_limit_usd ?? subRes.json.system_hard_limit_usd ?? 0);
          const nowDate = new Date();
          const startDate = new Date(nowDate.getTime() - 95 * 24 * 3600 * 1000)
            .toISOString()
            .slice(0, 10);
          const endDate = new Date(nowDate.getTime() + 24 * 3600 * 1000).toISOString().slice(0, 10);
          const usageRes = await safeGetJson(
            `${v1Base}/dashboard/billing/usage?start_date=${startDate}&end_date=${endDate}`,
            7000
          );
          const usedUsd =
            usageRes.ok && usageRes.json && usageRes.json.total_usage !== undefined
              ? Math.max(0, Number(usageRes.json.total_usage || 0) / 100)
              : 0;

          if (totalUsd >= 10000000 || subRes.json.is_unlimited === true) {
            detectedQuota = {
              checked: true,
              checkedAt: Date.now(),
              source: "billing_usd",
              unit: "usd",
              unlimited: true,
              used: usedUsd,
            };
          } else {
            const remUsd = Math.max(0, totalUsd - usedUsd);
            detectedQuota = {
              checked: true,
              checkedAt: Date.now(),
              source: "billing_usd",
              unit: "usd",
              total: totalUsd,
              used: usedUsd,
              remaining: remUsd,
              exhausted: totalUsd > 0 && remUsd <= 0,
            };
          }
          break;
        }

        // Priority 2: Credit Grants
        if (grantsRes.ok && grantsRes.json) {
          const q = parseQuotaFromFlexibleJson(grantsRes.json, "credit_grants");
          if (q) {
            detectedQuota = q;
            break;
          }
        }

        // Priority 3: /quota, /credits, /key, /api/v1/auth/key
        for (const [candidateRes, srcName] of [
          [quotaRes, "quota_api"],
          [creditsRes, "credits_api"],
          [keyRes, "key_api"],
          [authKeyRes, "key_api"],
        ]) {
          if (candidateRes.ok && candidateRes.json) {
            const q = parseQuotaFromFlexibleJson(candidateRes.json, srcName);
            if (q) {
              detectedQuota = q;
              break;
            }
          }
        }
        if (detectedQuota) break;

        // Priority 4: Quota / Rate-limit HTTP headers from any successful endpoint (especially /models)
        for (const r of [modelsRes, quotaRes, creditsRes, keyRes, subRes]) {
          if (r && r.headers) {
            const hq = parseQuotaFromHeaders(r.headers);
            if (hq) {
              detectedQuota = hq;
              break;
            }
          }
        }
        if (detectedQuota || sawLive200 || authErrCode) break;

        // Fallback for gateways that don't expose GET /models: minimal 1-token chat ping
        try {
          const chatRes = await this._fetchWithTimeout(
            `${v1Base}/chat/completions`,
            {
              method: "POST",
              headers: {
                Authorization: `Bearer ${entry.key}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                model: cfg.chatModel || cfg.videoModel,
                messages: [{ role: "user", content: "ping" }],
                max_tokens: 1,
              }),
            },
            9000
          );
          if (chatRes.status === 401 || chatRes.status === 403) {
            authErrCode = chatRes.status;
            break;
          }
          if (chatRes.status === 402) {
            quotaErrCode = 402;
            break;
          }
          if (chatRes.ok) {
            sawLive200 = true;
            const hq = parseQuotaFromHeaders(chatRes.headers);
            if (hq) detectedQuota = hq;
            break;
          }
        } catch (_e) {}
      }

      const latencyMs = Math.max(1, Date.now() - t0);
      rt.lastLatencyMs = latencyMs;

      if (detectedQuota) {
        rt.rawQuota = detectedQuota;
        rt.lastOk = !detectedQuota.invalid;
        rt.lastError = "";
      } else if (quotaErrCode === 402) {
        rt.rawQuota = {
          checked: true,
          checkedAt: Date.now(),
          source: "http_402_quota",
          exhausted: true,
          remaining: 0,
          errorVi: "Hết dung lượng / Hết số dư API (HTTP 402)",
        };
        rt.lastOk = false;
      } else if (authErrCode) {
        rt.rawQuota = {
          checked: true,
          checkedAt: Date.now(),
          source: `http_${authErrCode}_auth`,
          invalid: true,
          errorVi: `API Key không hợp lệ / hết hạn (HTTP ${authErrCode})`,
        };
        rt.lastOk = false;
      } else if (sawLive200) {
        rt.rawQuota = {
          checked: true,
          checkedAt: Date.now(),
          source: "live_probe",
          unit: "live",
        };
        rt.lastOk = true;
        rt.lastError = "";
      } else {
        rt.rawQuota = {
          checked: true,
          checkedAt: Date.now(),
          source: "network_error",
          invalid: true,
          errorVi: `Không kết nối được cổng API (${lastNetErr?.message?.slice(0, 60) || entry.baseUrl})`,
        };
        rt.lastOk = false;
      }

      this._keyRuntimeMap.set(entry.key, rt);
      this._persistRuntimeToStore(entry, rt);
      return buildNormalizedQuotaView(rt.rawQuota, rt, cfg.budgetLimit);
    };

    const p = runCheck().finally(() => {
      this._inflightQuotaChecks.delete(entry.cacheId);
    });
    this._inflightQuotaChecks.set(entry.cacheId, p);
    return p;
  }

  async checkAllKeysQuota({ apiKeys, baseUrl, budgetLimit } = {}) {
    const cfg = this.getSettings();
    if (budgetLimit !== undefined && !Number.isNaN(Number(budgetLimit)) && this.store) {
      this.store.saveSettings({ museApiBudgetLimit: Math.max(0, Number(budgetLimit) || 0) });
    }
    const effBase = normalizeMuseApiBaseUrl(baseUrl || cfg.baseUrl);
    const entries = parseMuseApiKeyEntries(
      apiKeys !== undefined ? apiKeys : cfg.keysRaw,
      effBase
    );
    if (!entries.length) {
      throw new Error("Vui lòng nhập ít nhất 1 Muse API Key để kiểm tra dung lượng còn lại!");
    }

    // Run checks with concurrency 4 across all keys
    const concurrency = Math.min(4, entries.length);
    let cursor = 0;
    const results = new Array(entries.length);
    const workers = Array.from({ length: concurrency }, async () => {
      while (cursor < entries.length) {
        const idx = cursor;
        cursor += 1;
        results[idx] = await this.checkKeyQuota(entries[idx]);
      }
    });
    await Promise.all(workers);

    if (this.store?.settings) {
      const prev = this.store.settings.museApiStats || {};
      this.store.saveSettings({
        museApiStats: {
          ...prev,
          lastQuotaCheckAt: Date.now(),
        },
      });
    }

    // If caller passed unsaved preview keys not yet saved in settings, build temporary status for those keys
    const savedRaw = String(this.store?.settings?.museApiKeys || "").trim();
    const passedRaw = apiKeys !== undefined ? String(apiKeys || "").trim() : savedRaw;
    if (passedRaw && passedRaw !== savedRaw) {
      const effBudget =
        budgetLimit !== undefined ? Math.max(0, Number(budgetLimit) || 0) : cfg.budgetLimit;
      const tempKeysSummary = entries.map((e, idx) => {
        const rt = this._getOrInitRuntime(e);
        const quota = results[idx] || buildNormalizedQuotaView(rt.rawQuota, rt, effBudget);
        return {
          index: idx + 1,
          masked: e.masked,
          baseUrl: e.baseUrl,
          status: quota.invalid ? "invalid" : quota.exhausted ? "exhausted" : "ready",
          videosCreated: Number(rt.videosCreated || 0),
          imagesCreated: Number(rt.imagesCreated || 0),
          tokensUsed: Number(rt.tokensUsed || 0),
          requests: Number(rt.requests || 0),
          lastLatencyMs: Number(rt.lastLatencyMs || 0),
          lastError: String(rt.lastError || ""),
          quota,
        };
      });
      const quotaSummary = this._buildAggregateQuotaSummary(
        tempKeysSummary,
        this.store?.settings?.museApiStats || {},
        { ...cfg, enabled: true }
      );
      return {
        ...this.getStatus(),
        keyCount: entries.length,
        readyKeyCount: tempKeysSummary.filter((k) => k.status === "ready").length,
        keys: tempKeysSummary,
        quotaSummary,
        message: `Đã kiểm tra dung lượng ${entries.length} Muse API Key: ${quotaSummary.headlineVi}`,
      };
    }

    const fullStatus = this.getStatus();
    return {
      ...fullStatus,
      message: `Đã kiểm tra dung lượng ${entries.length} Muse API Key: ${fullStatus.quotaSummary.headlineVi}`,
    };
  }

  async testConnection({ apiKeys, baseUrl, videoModel, chatModel } = {}) {
    const cfg = this.getSettings();
    const effBase = normalizeMuseApiBaseUrl(baseUrl || cfg.baseUrl);
    const entries = parseMuseApiKeyEntries(
      apiKeys !== undefined ? apiKeys : cfg.keysRaw,
      effBase
    );
    if (!entries.length) {
      throw new Error("Vui lòng nhập ít nhất 1 Muse API Key để kiểm tra kết nối!");
    }

    const first = entries[0];
    const baseCandidates = buildV1BaseCandidates(first.baseUrl);
    const t0 = Date.now();
    let lastErr = null;

    for (const v1Base of baseCandidates) {
      try {
        const modelsRes = await this._fetchWithTimeout(
          `${v1Base}/models`,
          {
            method: "GET",
            headers: {
              Authorization: `Bearer ${first.key}`,
              Accept: "application/json",
            },
          },
          15000
        );

        if (modelsRes.status === 401 || modelsRes.status === 403) {
          const errTxt = await modelsRes.text().catch(() => "");
          this._recordKeyFailure(first, errTxt || `HTTP ${modelsRes.status}`, modelsRes.status);
          throw new Error(
            `Muse API Key không hợp lệ hoặc bị từ chối (HTTP ${modelsRes.status}${
              errTxt ? `: ${errTxt.slice(0, 110)}` : ""
            })`
          );
        }

        if (modelsRes.ok) {
          const data = await modelsRes.json().catch(() => ({}));
          this._captureQuotaFromResponse(first, modelsRes, data);
          const rawList = Array.isArray(data.data)
            ? data.data
            : Array.isArray(data.models)
            ? data.models
            : [];
          const modelIds = rawList
            .map((m) => (typeof m === "string" ? m : m?.id || m?.name || ""))
            .filter(Boolean)
            .slice(0, 12);
          const latencyMs = Math.max(1, Date.now() - t0);
          this._recordKeySuccess(first, "probe", latencyMs);
          this._refreshQuotaInBackground(first, { force: true });
          return {
            ok: true,
            baseUrl: v1Base,
            latencyMs,
            keyCount: entries.length,
            activeKeyMasked: first.masked,
            models: modelIds,
            message: `Kết nối Muse API thành công (${latencyMs}ms · ${entries.length} API Key sẵn sàng${
              modelIds.length ? ` · ${modelIds.length} model` : ""
            })`,
          };
        }

        if (modelsRes.status !== 404 && modelsRes.status !== 405) {
          const bodyTxt = await modelsRes.text().catch(() => "");
          lastErr = new Error(`HTTP ${modelsRes.status}: ${bodyTxt.slice(0, 120)}`);
        }
      } catch (e) {
        if (/không hợp lệ|401|403/i.test(e.message)) throw e;
        lastErr = e;
      }

      // Fallback probe via minimal chat completion if gateway doesn't expose GET /models
      try {
        const chatRes = await this._fetchWithTimeout(
          `${v1Base}/chat/completions`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${first.key}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              model: chatModel || cfg.chatModel || videoModel || cfg.videoModel,
              messages: [{ role: "user", content: "ping" }],
              max_tokens: 4,
            }),
          },
          18000
        );
        if (chatRes.status === 401 || chatRes.status === 403) {
          this._recordKeyFailure(first, `HTTP ${chatRes.status}`, chatRes.status);
          throw new Error(`Muse API Key không hợp lệ (HTTP ${chatRes.status})`);
        }
        if (chatRes.ok) {
          const chatJson = await chatRes.json().catch(() => ({}));
          this._captureQuotaFromResponse(first, chatRes, chatJson);
          const latencyMs = Math.max(1, Date.now() - t0);
          this._recordKeySuccess(first, "probe", latencyMs);
          this._refreshQuotaInBackground(first, { force: true });
          return {
            ok: true,
            baseUrl: v1Base,
            latencyMs,
            keyCount: entries.length,
            activeKeyMasked: first.masked,
            models: [videoModel || cfg.videoModel, chatModel || cfg.chatModel].filter(Boolean),
            message: `Kết nối cổng Muse API thành công (${latencyMs}ms · ${entries.length} API Key sẵn sàng)`,
          };
        }
      } catch (e2) {
        if (/không hợp lệ|401|403/i.test(e2.message)) throw e2;
        lastErr = e2;
      }
    }

    throw (
      lastErr ||
      new Error(`Không kết nối được tới cổng Muse API (${effBase}). Vui lòng kiểm tra lại Base URL & API Key.`)
    );
  }

  async generateVideo({
    prompt,
    model = "",
    aspectRatio = "9:16",
    duration = "10s",
    quality = "2K",
    voice = "",
    referenceImages = [],
    timeoutMs = 480000,
    onProgress = null,
  }) {
    const cfg = this.getSettings();
    const orderedKeys = this._pickOrderedKeys();
    if (!orderedKeys.length) {
      throw new Error("Chưa cấu hình Muse API Key để tạo Video.");
    }

    const durNumMatch = String(duration || "10s").match(/(\d+(?:\.\d+)?)/);
    const durSec = durNumMatch ? Math.max(4, Math.min(1800, Math.round(Number(durNumMatch[1])))) : 10;
    const videoModel =
      model && !/^muse-video$/i.test(model) ? model : cfg.videoModel || DEFAULT_MUSE_API_VIDEO_MODEL;

    const validRefs = (Array.isArray(referenceImages) ? referenceImages : [])
      .filter((r) => r && r.b64)
      .slice(0, 6)
      .map((r) => `data:${r.mime || "image/png"};base64,${r.b64}`);

    const report = (pct, txt) => {
      if (typeof onProgress === "function") {
        try {
          onProgress(pct, txt);
        } catch (_e) {}
      }
    };

    let lastError = null;

    for (let kIdx = 0; kIdx < orderedKeys.length; kIdx += 1) {
      const entry = orderedKeys[kIdx];
      const tStart = Date.now();
      let baseOrigin = "";
      try {
        baseOrigin = new URL(entry.baseUrl).origin;
      } catch (_e) {}

      // Warm up live quota check in background right when video generation starts
      this._refreshQuotaInBackground(entry, { force: false, minIntervalMs: 20000 });

      const curRt = this._getOrInitRuntime(entry);
      const curQuota = buildNormalizedQuotaView(curRt.rawQuota, curRt, cfg.budgetLimit);
      const quotaTag = curQuota.checked && curQuota.shortPillVi ? ` · ${curQuota.shortPillVi}` : "";

      report(15, `⚡ Đang gửi lệnh tạo Video qua Muse API (${entry.masked}${quotaTag})...`);

      const v1Candidates = buildV1BaseCandidates(entry.baseUrl);
      const submitEndpoints = [];
      for (const b of v1Candidates) {
        if (/\/videos(?:\/generations)?$/i.test(b) || /\/video\/generations$/i.test(b)) {
          submitEndpoints.push({ submitUrl: b, rootBase: b.replace(/\/videos?(?:\/generations)?$/i, "") });
        } else {
          submitEndpoints.push({ submitUrl: `${b}/videos/generations`, rootBase: b });
          submitEndpoints.push({ submitUrl: `${b}/videos`, rootBase: b });
          submitEndpoints.push({ submitUrl: `${b}/video/generations`, rootBase: b });
        }
      }

      const reqPayload = {
        model: videoModel,
        prompt: String(prompt || "").trim(),
        aspect_ratio: aspectRatio || "9:16",
        size: aspectRatio || "9:16",
        duration: durSec,
        duration_seconds: durSec,
        quality: String(quality || "2K").toUpperCase(),
      };
      if (voice && voice !== "mute") {
        reqPayload.voice = voice;
      }
      if (validRefs.length > 0) {
        reqPayload.input_reference = validRefs[0];
        reqPayload.image_url = validRefs[0];
        reqPayload.image = validRefs[0];
        reqPayload.images = validRefs;
      }

      let submitJson = null;
      let matchedRootBase = v1Candidates[0];
      let statusCode = 0;
      let keyFailed = false;

      for (const cand of submitEndpoints) {
        try {
          const res = await this._fetchWithTimeout(
            cand.submitUrl,
            {
              method: "POST",
              headers: {
                Authorization: `Bearer ${entry.key}`,
                "Content-Type": "application/json",
                Accept: "application/json",
              },
              body: JSON.stringify(reqPayload),
            },
            Math.min(120000, timeoutMs)
          );
          statusCode = res.status;

          if (res.status === 404 || res.status === 405) {
            continue;
          }

          const rawText = await res.text();
          let parsed = null;
          try {
            parsed = rawText ? JSON.parse(rawText) : {};
          } catch (_je) {
            parsed = { raw: rawText };
          }

          this._captureQuotaFromResponse(entry, res, parsed);

          if (!res.ok) {
            const apiMsg =
              parsed?.error?.message ||
              (typeof parsed?.error === "string" ? parsed.error : "") ||
              parsed?.message ||
              rawText.slice(0, 160) ||
              `HTTP ${res.status}`;
            const err = new Error(`Muse API (${entry.masked}) báo lỗi HTTP ${res.status}: ${apiMsg}`);
            err.statusCode = res.status;
            throw err;
          }

          submitJson = parsed;
          matchedRootBase = cand.rootBase;
          break;
        } catch (subErr) {
          lastError = subErr;
          if (subErr.statusCode && subErr.statusCode !== 404 && subErr.statusCode !== 405) {
            this._recordKeyFailure(entry, subErr.message, subErr.statusCode);
            keyFailed = true;
            break;
          }
        }
      }

      if (keyFailed || !submitJson) {
        if (!keyFailed) {
          const notFoundMsg =
            lastError?.message ||
            `Cổng Muse API (${entry.baseUrl}) không phản hồi endpoint tạo Video (/videos/generations hoặc /videos)`;
          this._recordKeyFailure(entry, notFoundMsg, statusCode || 404);
          lastError = new Error(notFoundMsg);
        }
        continue;
      }

      try {
        let directMedia = extractVideoPayloadFromJson(submitJson);

        if (!directMedia) {
          const taskInfo = extractAsyncTaskInfo(submitJson);
          if (!taskInfo || (!taskInfo.taskId && !taskInfo.statusUrl)) {
            throw new Error(
              `Muse API không trả về link Video hoặc mã tiến trình (task_id): ${JSON.stringify(submitJson).slice(
                0,
                160
              )}`
            );
          }
          if (taskInfo.status === "failed" || taskInfo.status === "error" || taskInfo.status === "canceled") {
            throw new Error(`Muse API tạo Video thất bại: ${taskInfo.error || taskInfo.status}`);
          }

          const pollUrls = [];
          if (taskInfo.statusUrl && /^https?:\/\//i.test(taskInfo.statusUrl)) {
            pollUrls.push(taskInfo.statusUrl);
          }
          if (taskInfo.taskId) {
            const tid = encodeURIComponent(taskInfo.taskId);
            pollUrls.push(`${matchedRootBase}/videos/${tid}`);
            pollUrls.push(`${matchedRootBase}/videos/generations/${tid}`);
            pollUrls.push(`${matchedRootBase}/video/generations/${tid}`);
            pollUrls.push(`${matchedRootBase}/tasks/${tid}`);
          }

          let activePollUrl = pollUrls[0];
          const deadline = Date.now() + timeoutMs;
          let pollStep = 0;

          while (Date.now() < deadline) {
            await new Promise((r) => setTimeout(r, pollStep === 0 ? 1200 : 2200));
            pollStep += 1;
            const elapsedSec = Math.round((Date.now() - tStart) / 1000);
            const pct = Math.min(91, 24 + Math.round(elapsedSec * 0.9));
            const liveQ = buildNormalizedQuotaView(
              this._getOrInitRuntime(entry).rawQuota,
              this._getOrInitRuntime(entry),
              cfg.budgetLimit
            );
            const liveQLabel = liveQ.checked && liveQ.shortPillVi ? ` · ${liveQ.shortPillVi}` : "";
            report(pct, `⚡ Muse API (${entry.masked}${liveQLabel}) đang render Video (${elapsedSec}s)...`);

            let pollJson = null;
            const candidatesNow = activePollUrl ? [activePollUrl, ...pollUrls.filter((u) => u !== activePollUrl)] : pollUrls;
            for (const pUrl of candidatesNow) {
              const pRes = await this._fetchWithTimeout(
                pUrl,
                {
                  method: "GET",
                  headers: {
                    Authorization: `Bearer ${entry.key}`,
                    Accept: "application/json",
                  },
                },
                25000
              ).catch(() => null);
              if (!pRes) continue;
              if (pRes.status === 404 || pRes.status === 405) continue;
              if (!pRes.ok) {
                const errTxt = await pRes.text().catch(() => "");
                throw new Error(`Lỗi kiểm tra tiến trình Muse API (HTTP ${pRes.status}: ${errTxt.slice(0, 120)})`);
              }
              activePollUrl = pUrl;
              pollJson = await pRes.json().catch(() => null);
              this._captureQuotaFromResponse(entry, pRes, pollJson);
              break;
            }

            if (!pollJson) continue;
            directMedia = extractVideoPayloadFromJson(pollJson);
            if (directMedia) break;

            const curTask = extractAsyncTaskInfo(pollJson);
            const st = curTask?.status || "";
            if (st === "failed" || st === "error" || st === "cancelled" || st === "canceled") {
              throw new Error(`Muse API báo lỗi khi render Video: ${curTask?.error || st}`);
            }
          }

          if (!directMedia) {
            throw new Error(`Quá thời gian chờ Muse API tạo Video (${Math.round(timeoutMs / 1000)}s)`);
          }
        }

        report(94, `⬇ Đang tải file Video từ Muse API (${entry.masked}) về máy...`);
        let buffer = null;
        let mime = directMedia.mime || "video/mp4";
        if (directMedia.kind === "b64") {
          buffer = Buffer.from(directMedia.b64, "base64");
        } else {
          const dl = await this._downloadBinaryFromUrl(directMedia.url, entry.key, baseOrigin);
          buffer = dl.buffer;
          if (dl.mime && dl.mime.startsWith("video/")) mime = dl.mime;
        }

        const latencyMs = Math.max(1, Date.now() - tStart);
        this._recordKeySuccess(entry, "video", latencyMs);
        const afterQ = buildNormalizedQuotaView(
          this._getOrInitRuntime(entry).rawQuota,
          this._getOrInitRuntime(entry),
          cfg.budgetLimit
        );
        this.logger(
          `[🔑 Muse API · ${entry.masked}] 🎉 Đã tạo & tải Video thành công (${Math.round(
            buffer.length / 1024
          )} KB · ${(latencyMs / 1000).toFixed(1)}s · Dung lượng: ${afterQ.shortPillVi})`
        );

        return {
          buffer,
          mime,
          accountName: `Muse API (${entry.masked})`,
          accountId: "__MUSE_API__",
          modelUsed: videoModel,
          museApiQuota: afterQ,
        };
      } catch (pollOrDlErr) {
        lastError = pollOrDlErr;
        this._recordKeyFailure(entry, pollOrDlErr.message, pollOrDlErr.statusCode || 0);
      }
    }

    throw lastError || new Error("Tất cả Muse API Key đều tạo Video thất bại.");
  }

  async generateImage({
    prompt,
    model = "",
    aspectRatio = "1:1",
    quality = "2K",
    referenceImages = [],
    timeoutMs = 180000,
    onProgress = null,
  }) {
    const cfg = this.getSettings();
    const orderedKeys = this._pickOrderedKeys();
    if (!orderedKeys.length) {
      throw new Error("Chưa cấu hình Muse API Key để tạo Ảnh.");
    }
    const imageModel =
      model && !/^muse-image$/i.test(model) ? model : cfg.imageModel || DEFAULT_MUSE_API_IMAGE_MODEL;

    const sizeMap = {
      "9:16": "1024x1792",
      "16:9": "1792x1024",
      "1:1": "1024x1024",
      "4:3": "1365x1024",
      "3:4": "1024x1365",
    };
    const validRefs = (Array.isArray(referenceImages) ? referenceImages : [])
      .filter((r) => r && r.b64)
      .slice(0, 4)
      .map((r) => `data:${r.mime || "image/png"};base64,${r.b64}`);

    let lastError = null;
    for (const entry of orderedKeys) {
      const tStart = Date.now();
      let baseOrigin = "";
      try {
        baseOrigin = new URL(entry.baseUrl).origin;
      } catch (_e) {}
      this._refreshQuotaInBackground(entry, { force: false, minIntervalMs: 20000 });
      if (typeof onProgress === "function") {
        onProgress(20, `⚡ Đang tạo Ảnh qua Muse API (${entry.masked})...`);
      }

      const v1Candidates = buildV1BaseCandidates(entry.baseUrl);
      const endpoints = [];
      for (const b of v1Candidates) {
        endpoints.push(`${b}/images/generations`);
        endpoints.push(`${b}/images`);
      }

      const bodyObj = {
        model: imageModel,
        prompt: String(prompt || "").trim(),
        aspect_ratio: aspectRatio || "1:1",
        size: sizeMap[aspectRatio] || "1024x1024",
        quality: String(quality || "2K").toLowerCase() === "4k" ? "hd" : "standard",
        n: 1,
      };
      if (validRefs.length > 0) {
        bodyObj.image_url = validRefs[0];
        bodyObj.images = validRefs;
      }

      for (const ep of endpoints) {
        try {
          const res = await this._fetchWithTimeout(
            ep,
            {
              method: "POST",
              headers: {
                Authorization: `Bearer ${entry.key}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify(bodyObj),
            },
            timeoutMs
          );
          if (res.status === 404 || res.status === 405) continue;
          const rawTxt = await res.text();
          let json = {};
          try {
            json = rawTxt ? JSON.parse(rawTxt) : {};
          } catch (_e) {}
          this._captureQuotaFromResponse(entry, res, json);
          if (!res.ok) {
            const msg = json?.error?.message || json?.message || rawTxt.slice(0, 140) || `HTTP ${res.status}`;
            const err = new Error(`Muse API (${entry.masked}) lỗi tạo Ảnh HTTP ${res.status}: ${msg}`);
            err.statusCode = res.status;
            throw err;
          }

          const imgData = extractImagePayloadFromJson(json);
          if (!imgData) {
            throw new Error("Muse API không trả về dữ liệu Ảnh hợp lệ");
          }
          let buffer = null;
          let mime = imgData.mime || "image/png";
          if (imgData.kind === "b64") {
            buffer = Buffer.from(imgData.b64, "base64");
          } else {
            const dl = await this._downloadBinaryFromUrl(imgData.url, entry.key, baseOrigin);
            buffer = dl.buffer;
            if (dl.mime && dl.mime.startsWith("image/")) mime = dl.mime;
          }

          this._recordKeySuccess(entry, "image", Date.now() - tStart);
          return {
            buffer,
            mime,
            accountName: `Muse API (${entry.masked})`,
            accountId: "__MUSE_API__",
          };
        } catch (err) {
          lastError = err;
          if (err.statusCode && err.statusCode !== 404 && err.statusCode !== 405) {
            this._recordKeyFailure(entry, err.message, err.statusCode);
            break;
          }
        }
      }
    }
    throw lastError || new Error("Tất cả Muse API Key đều tạo Ảnh thất bại.");
  }

  async chatCompletion({ prompt, model = "", referenceImages = [], onDelta = null, timeoutMs = 75000 }) {
    const cfg = this.getSettings();
    const orderedKeys = this._pickOrderedKeys();
    if (!orderedKeys.length) {
      throw new Error("Chưa cấu hình Muse API Key cho Chat/Kịch bản.");
    }
    const chatModel =
      model && !/^muse-spark$/i.test(model) ? model : cfg.chatModel || DEFAULT_MUSE_API_CHAT_MODEL;

    const validRefs = (Array.isArray(referenceImages) ? referenceImages : [])
      .filter((r) => r && r.b64)
      .slice(0, 6);

    const userContent =
      validRefs.length > 0
        ? [
            { type: "text", text: String(prompt || "") },
            ...validRefs.map((r) => ({
              type: "image_url",
              image_url: { url: `data:${r.mime || "image/jpeg"};base64,${r.b64}` },
            })),
          ]
        : String(prompt || "");

    let lastError = null;
    for (const entry of orderedKeys) {
      const tStart = Date.now();
      this._refreshQuotaInBackground(entry, { force: false, minIntervalMs: 30000 });
      const v1Candidates = buildV1BaseCandidates(entry.baseUrl);
      for (const b of v1Candidates) {
        try {
          const res = await this._fetchWithTimeout(
            `${b}/chat/completions`,
            {
              method: "POST",
              headers: {
                Authorization: `Bearer ${entry.key}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                model: chatModel,
                messages: [{ role: "user", content: userContent }],
                temperature: 0.7,
              }),
            },
            timeoutMs
          );
          if (res.status === 404 || res.status === 405) continue;
          const rawTxt = await res.text();
          let json = {};
          try {
            json = rawTxt ? JSON.parse(rawTxt) : {};
          } catch (_e) {}
          this._captureQuotaFromResponse(entry, res, json);
          if (!res.ok) {
            const msg = json?.error?.message || json?.message || rawTxt.slice(0, 140) || `HTTP ${res.status}`;
            const err = new Error(`Muse API (${entry.masked}) lỗi Chat HTTP ${res.status}: ${msg}`);
            err.statusCode = res.status;
            throw err;
          }
          const content =
            json.choices?.[0]?.message?.content ||
            json.output_text ||
            json.text ||
            "";
          const textOut = Array.isArray(content)
            ? content.map((c) => c?.text || "").join("")
            : String(content || "").trim();
          if (!textOut) {
            throw new Error("Muse API trả về nội dung văn bản rỗng");
          }
          if (typeof onDelta === "function") {
            onDelta(textOut);
          }
          this._recordKeySuccess(entry, "chat", Date.now() - tStart);
          return {
            text: textOut,
            accountName: `Muse API (${entry.masked})`,
            accountId: "__MUSE_API__",
          };
        } catch (err) {
          lastError = err;
          if (err.statusCode && err.statusCode !== 404 && err.statusCode !== 405) {
            this._recordKeyFailure(entry, err.message, err.statusCode);
            break;
          }
        }
      }
    }
    throw lastError || new Error("Tất cả Muse API Key đều xử lý Chat thất bại.");
  }
}

module.exports = {
  DEFAULT_MUSE_API_BASE_URL,
  DEFAULT_MUSE_API_VIDEO_MODEL,
  DEFAULT_MUSE_API_IMAGE_MODEL,
  DEFAULT_MUSE_API_CHAT_MODEL,
  normalizeMuseApiBaseUrl,
  maskMuseApiKey,
  parseMuseApiKeyEntries,
  extractVideoPayloadFromJson,
  extractImagePayloadFromJson,
  parseQuotaFromHeaders,
  parseQuotaFromFlexibleJson,
  buildNormalizedQuotaView,
  MuseApiClient,
};
