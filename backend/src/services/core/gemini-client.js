"use strict";

const crypto = require("crypto");

const GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta";
const DEFAULT_GEMINI_MODEL = "auto";
const MODEL_CACHE_TTL_MS = 15 * 60 * 1000;

/**
 * Built-in catalog of current & evergreen Google Gemini API models (ordered newest/recommended first),
 * supplemented dynamically at runtime via `GET /v1beta/models` for the user's exact API key.
 */
const BUILTIN_GEMINI_MODELS = [
  {
    id: "auto",
    label: "✨ Tự động (Chọn Model Gemini mới & ổn định nhất)",
    tier: "auto",
  },
  {
    id: "gemini-4-hydrogen",
    label: "gemini-4-hydrogen (Gemini 4 Mới nhất · Nhanh & Multimodal)",
    tier: "flash",
  },
  {
    id: "gemini-4-neon",
    label: "gemini-4-neon (Gemini 4 Mới nhất · Cân bằng Tốc độ & Tư duy)",
    tier: "pro",
  },
  {
    id: "gemini-4-carbon",
    label: "gemini-4-carbon (Gemini 4 Mới nhất · Sáng tạo & Lập luận sâu)",
    tier: "pro",
  },
  {
    id: "gemini-3.8-flash",
    label: "gemini-3.8-flash (Tốc độ cao & Multimodal)",
    tier: "flash",
  },
  {
    id: "gemini-3.5-flash",
    label: "gemini-3.5-flash (Nhanh & Ổn định)",
    tier: "flash",
  },
  {
    id: "gemini-3.5-flash-lite",
    label: "gemini-3.5-flash-lite (Siêu nhanh & Tiết kiệm Quota)",
    tier: "lite",
  },
  {
    id: "gemini-3.1-pro-preview",
    label: "gemini-3.1-pro-preview (Phân tích chuyên sâu)",
    tier: "pro",
  },
  {
    id: "gemini-3.1-flash-lite",
    label: "gemini-3.1-flash-lite (Nhẹ & Tốc độ cao)",
    tier: "lite",
  },
  {
    id: "gemini-3-flash-preview",
    label: "gemini-3-flash-preview (Gemini 3 Flash)",
    tier: "flash",
  },
  {
    id: "gemini-flash-latest",
    label: "gemini-flash-latest (Luôn trỏ bản Flash mới nhất của Google)",
    tier: "flash",
  },
  {
    id: "gemini-pro-latest",
    label: "gemini-pro-latest (Luôn trỏ bản Pro mới nhất của Google)",
    tier: "pro",
  },
  {
    id: "gemini-2.5-flash",
    label: "gemini-2.5-flash (Tương thích cũ — Tự nâng cấp nếu ngừng hỗ trợ)",
    tier: "flash",
  },
  {
    id: "gemini-2.5-pro",
    label: "gemini-2.5-pro (Tương thích cũ — Tự nâng cấp nếu ngừng hỗ trợ)",
    tier: "pro",
  },
  {
    id: "gemini-2.5-flash-lite",
    label: "gemini-2.5-flash-lite (Tương thích cũ)",
    tier: "lite",
  },
];

const STATIC_FALLBACK_FLASH_ORDER = [
  "gemini-4-hydrogen",
  "gemini-3.8-flash",
  "gemini-3.5-flash",
  "gemini-flash-latest",
  "gemini-3-flash-preview",
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-2.5-flash",
  "gemini-2.5-flash-lite",
  "gemini-4-neon",
  "gemini-3.1-pro-preview",
  "gemini-pro-latest",
];

const STATIC_FALLBACK_PRO_ORDER = [
  "gemini-4-carbon",
  "gemini-4-neon",
  "gemini-3.1-pro-preview",
  "gemini-pro-latest",
  "gemini-4-hydrogen",
  "gemini-3.8-flash",
  "gemini-3.5-flash",
  "gemini-flash-latest",
  "gemini-2.5-pro",
  "gemini-2.5-flash",
];

// Cache live `GET /v1beta/models` results by SHA-256 key hash
const _liveModelsCache = new Map();
let _keyRotationCursor = 0;

function hashApiKey(key = "") {
  return crypto.createHash("sha256").update(String(key)).digest("hex").slice(0, 16);
}

/**
 * Sanitizes and parses one or multiple Gemini API Keys pasted by the user.
 * Handles invisible characters, surrounding quotes, `GEMINI_API_KEY=...`, `Bearer ...`,
 * and multi-key rotation lists separated by newline, comma, semicolon, or pipe.
 */
function parseGeminiApiKeys(rawInput = "") {
  const cleanedRaw = String(rawInput || "")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .trim();
  if (!cleanedRaw) return [];

  // 1. Direct extraction of standard Google `AIza...` keys if present anywhere in the input
  const aizaMatches = cleanedRaw.match(/AIza[A-Za-z0-9_-]{20,80}/g);
  if (aizaMatches && aizaMatches.length > 0) {
    const unique = [];
    const seen = new Set();
    for (const k of aizaMatches) {
      if (!seen.has(k)) {
        seen.add(k);
        unique.push(k);
      }
    }
    return unique;
  }

  // 2. Fallback for custom/mock/proxy keys
  const tokens = cleanedRaw.split(/[\r\n,;|]+/);
  const out = [];
  const seen = new Set();
  for (const rawTok of tokens) {
    let tok = String(rawTok || "").trim();
    if (!tok || tok.startsWith("#")) continue;
    tok = tok
      .replace(/^(?:export\s+)?(?:GEMINI_API_KEY|GOOGLE_API_KEY|GOOGLE_GENAI_API_KEY|API_KEY)\s*=\s*/i, "")
      .replace(/^Bearer\s+/i, "")
      .replace(/^["'`]+|["'`]+$/g, "")
      .replace(/\s+/g, "")
      .trim();
    if (tok.length >= 6 && !seen.has(tok)) {
      seen.add(tok);
      out.push(tok);
    }
  }
  return out;
}

function normalizeGeminiApiKeyInput(rawInput = "") {
  const keys = parseGeminiApiKeys(rawInput);
  return keys.join("\n");
}

function normalizeGeminiModelId(rawModel = "") {
  const s = String(rawModel || "")
    .trim()
    .replace(/^models\//i, "");
  if (!s) return DEFAULT_GEMINI_MODEL;
  return s;
}

function inferPreferredTier(modelId = "") {
  const lower = String(modelId || "").toLowerCase();
  if (!lower || lower === "auto") return "flash";
  if (/(?:\bpro\b|-pro\b|carbon|neon|ultra)/i.test(lower)) return "pro";
  if (/(?:lite)/i.test(lower)) return "lite";
  return "flash";
}

/**
 * Filters `GET /v1beta/models` entries to general multimodal text-returning `generateContent` models.
 */
function isUsableGeminiGenerateModel(modelId = "", supportedMethods = null) {
  const cleanId = normalizeGeminiModelId(modelId).toLowerCase();
  if (!cleanId.startsWith("gemini-")) return false;
  if (Array.isArray(supportedMethods) && !supportedMethods.includes("generateContent")) {
    return false;
  }
  // Exclude specialized non-text/non-chat endpoints
  if (
    /(?:embedding|imagen|veo|aqa|-tts\b|tts-|-image\b|-image-preview|-image-generation|robotics|computer-use|learnlm|-live\b|live-|audio-dialog|native-audio|transcribe-live|exp-image)/i.test(
      cleanId
    )
  ) {
    return false;
  }
  return true;
}

/**
 * Scores a Gemini model ID so newer generations and matching speed/reasoning tiers rank highest.
 */
function scoreGeminiModel(modelId = "", preferredTier = "flash") {
  const id = normalizeGeminiModelId(modelId).toLowerCase();
  let score = 0;

  // Generation score
  const verMatch = id.match(/^gemini-(\d+(?:\.\d+)?)/);
  if (verMatch) {
    const ver = parseFloat(verMatch[1]);
    if (Number.isFinite(ver)) {
      score += Math.round(ver * 100); // e.g. 4.0 -> 400, 3.8 -> 380, 3.5 -> 350, 2.5 -> 250
    }
  } else if (id === "gemini-flash-latest" || id === "gemini-pro-latest") {
    score += 365;
  }

  // Gemini 4 named tiers
  if (id.includes("gemini-4-hydrogen")) score += 45;
  if (id.includes("gemini-4-neon")) score += 40;
  if (id.includes("gemini-4-carbon")) score += 38;

  // Tier affinity
  const isPro = /(?:pro|carbon|neon)/.test(id);
  const isLite = /lite/.test(id);
  const isFlash = /(?:flash|hydrogen)/.test(id) && !isLite;

  if (preferredTier === "pro") {
    if (isPro) score += 85;
    else if (isFlash) score += 35;
  } else if (preferredTier === "lite") {
    if (isLite) score += 90;
    else if (isFlash) score += 55;
  } else {
    // Default ("flash" / "auto"): fast multimodal workhorse first so batch/vision requests are fast & high-quota
    if (isFlash) score += 85;
    else if (isLite) score += 50;
    else if (isPro) score += 35;
  }

  // Prefer stable release aliases over dated snapshots / experimental tags
  if (/-\d{2}-\d{4}$|-\d{4}-\d{2}-\d{2}$|-00\d$/.test(id)) score -= 12;
  if (/exp|experimental/.test(id)) score -= 25;
  if (/preview/.test(id)) score -= 5;

  // Deprioritize legacy retired 1.0 / 1.5 / 2.0 families
  if (/^gemini-(?:1\.0|1\.5|2\.0)\b/.test(id)) score -= 220;

  return score;
}

function classifyGeminiHttpError(httpStatus, errorPayload = {}, rawBodyText = "") {
  const errObj = (errorPayload && errorPayload.error) || {};
  const msg = String(errObj.message || rawBodyText || `HTTP ${httpStatus}`).trim();
  const statusStr = String(errObj.status || "").toUpperCase();
  const details = Array.isArray(errObj.details) ? errObj.details : [];
  const reasons = details.map((d) => String(d?.reason || "").toUpperCase()).filter(Boolean);
  const combined = `${msg} ${statusStr} ${reasons.join(" ")}`;

  if (reasons.includes("API_KEY_INVALID") || /API key not valid|API_KEY_INVALID|pass a valid API key/i.test(combined)) {
    return {
      fatalForKey: true,
      retryNextModel: false,
      retryNextKey: true,
      code: "API_KEY_INVALID",
      viMessage:
        "Gemini API Key không hợp lệ (sai mã hoặc thừa/thiếu ký tự). Vui lòng kiểm tra lại mã AIzaSy... hoặc tạo Key mới tại Google AI Studio (aistudio.google.com/apikey).",
    };
  }

  if (reasons.includes("API_KEY_EXPIRED") || /API key expired|API_KEY_EXPIRED/i.test(combined)) {
    return {
      fatalForKey: true,
      retryNextModel: false,
      retryNextKey: true,
      code: "API_KEY_EXPIRED",
      viMessage:
        "Gemini API Key đã hết hạn sử dụng. Vui lòng tạo API Key mới trên Google AI Studio (aistudio.google.com/apikey).",
    };
  }

  if (/reported as leaked|key.*revoked/i.test(combined)) {
    return {
      fatalForKey: true,
      retryNextModel: false,
      retryNextKey: true,
      code: "API_KEY_LEAKED",
      viMessage:
        "Gemini API Key này đã bị Google khóa do lộ công khai. Vui lòng tạo API Key mới trên Google AI Studio.",
    };
  }

  if (
    reasons.includes("API_KEY_HTTP_REFERRER_BLOCKED") ||
    reasons.includes("API_KEY_IP_ADDRESS_BLOCKED") ||
    reasons.includes("API_KEY_SERVICE_BLOCKED") ||
    /requests from referer|IP address restriction|API_KEY_SERVICE_BLOCKED/i.test(combined)
  ) {
    return {
      fatalForKey: true,
      retryNextModel: false,
      retryNextKey: true,
      code: "API_KEY_RESTRICTED",
      viMessage:
        "Gemini API Key đang bị chặn giới hạn quyền/IP/Referer trên Google Cloud. Vui lòng mở giới hạn Key hoặc tạo Key mới trên Google AI Studio.",
    };
  }

  if (
    httpStatus === 404 ||
    statusStr === "NOT_FOUND" ||
    /not found for API version|is not supported for generateContent|model.*deprecated|no longer available|retired|has been shut down/i.test(
      combined
    )
  ) {
    return {
      fatalForKey: false,
      retryNextModel: true,
      retryNextKey: false,
      code: "MODEL_NOT_FOUND_OR_RETIRED",
      viMessage: `Model Gemini đã ngừng hỗ trợ hoặc chưa mở cho Key này (${msg}).`,
    };
  }

  if (httpStatus === 429 || statusStr === "RESOURCE_EXHAUSTED" || /quota|rate limit|RESOURCE_EXHAUSTED/i.test(combined)) {
    return {
      fatalForKey: false,
      retryNextModel: true,
      retryNextKey: true,
      code: "QUOTA_EXCEEDED",
      viMessage:
        "Gemini API Key đang chạm giới hạn tần suất/hạn mức (Quota 429). Vui lòng chờ 30-60 giây, chọn Model Flash/Flash-Lite, hoặc dán nhiều API Key (mỗi dòng 1 Key) để Tool tự xoay vòng.",
    };
  }

  if (httpStatus === 503 || httpStatus === 502 || httpStatus === 500 || statusStr === "UNAVAILABLE" || /overloaded|temporarily unavailable/i.test(combined)) {
    return {
      fatalForKey: false,
      retryNextModel: true,
      retryNextKey: false,
      code: "MODEL_OVERLOADED",
      viMessage: `Máy chủ Model Gemini đang quá tải tạm thời (${httpStatus}).`,
    };
  }

  if (httpStatus === 403 || statusStr === "PERMISSION_DENIED") {
    return {
      fatalForKey: false,
      retryNextModel: true,
      retryNextKey: true,
      code: "PERMISSION_DENIED",
      viMessage: `Gemini API từ chối quyền truy cập Model này (${msg}).`,
    };
  }

  return {
    fatalForKey: false,
    retryNextModel: httpStatus === 400 && /model|unsupported|deprecated/i.test(combined),
    retryNextKey: false,
    code: `HTTP_${httpStatus}`,
    viMessage: msg,
  };
}

/**
 * Queries Google's `GET /v1beta/models` endpoint to discover the exact live `generateContent` models
 * currently enabled for the user's API key.
 */
async function fetchAvailableGeminiModels(rawKeyInput = "", options = {}) {
  const fetchFn = options.fetchImpl || global.fetch;
  const forceRefresh = Boolean(options.forceRefresh);
  const timeoutMs = Math.max(4000, Number(options.timeoutMs) || 12000);
  const keys = parseGeminiApiKeys(rawKeyInput);

  if (!keys.length) {
    return {
      ok: false,
      source: "builtin",
      models: BUILTIN_GEMINI_MODELS,
      liveModelIds: [],
      error: "Vui lòng nhập Google Gemini API Key",
    };
  }

  let lastClassification = null;
  for (const key of keys) {
    const cacheKey = hashApiKey(key);
    if (!forceRefresh && _liveModelsCache.has(cacheKey)) {
      const cached = _liveModelsCache.get(cacheKey);
      if (Date.now() - cached.fetchedAt < MODEL_CACHE_TTL_MS) {
        return cached.result;
      }
    }

    try {
      const res = await fetchFn(`${GEMINI_API_BASE}/models?pageSize=100`, {
        method: "GET",
        headers: {
          Accept: "application/json",
          "x-goog-api-key": key,
        },
        signal: AbortSignal.timeout(timeoutMs),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        lastClassification = classifyGeminiHttpError(res.status, data);
        if (lastClassification.retryNextKey) continue;
        break;
      }

      const rawList = Array.isArray(data.models) ? data.models : [];
      const discovered = [];
      const seenIds = new Set();

      for (const m of rawList) {
        const id = normalizeGeminiModelId(m?.name || "");
        if (!id || seenIds.has(id)) continue;
        if (!isUsableGeminiGenerateModel(id, m?.supportedGenerationMethods)) continue;
        seenIds.add(id);
        const builtinMatch = BUILTIN_GEMINI_MODELS.find((b) => b.id === id);
        const displayName = String(m?.displayName || "").trim();
        discovered.push({
          id,
          label: builtinMatch
            ? builtinMatch.label
            : displayName && !displayName.toLowerCase().includes(id.toLowerCase())
            ? `${id} (${displayName})`
            : id,
          displayName: displayName || id,
          tier: inferPreferredTier(id),
          inputTokenLimit: Number(m?.inputTokenLimit) || 0,
          outputTokenLimit: Number(m?.outputTokenLimit) || 0,
          liveVerified: true,
        });
      }

      discovered.sort((a, b) => scoreGeminiModel(b.id, "flash") - scoreGeminiModel(a.id, "flash"));

      const mergedModels = [
        BUILTIN_GEMINI_MODELS[0], // "auto"
        ...discovered,
      ];
      if (discovered.length === 0) {
        mergedModels.push(...BUILTIN_GEMINI_MODELS.slice(1));
      }

      const result = {
        ok: true,
        source: discovered.length > 0 ? "live_google_api" : "builtin",
        models: mergedModels,
        liveModelIds: discovered.map((d) => d.id),
        recommendedModel: discovered[0]?.id || "gemini-4-hydrogen",
      };
      _liveModelsCache.set(cacheKey, { fetchedAt: Date.now(), result });
      return result;
    } catch (err) {
      lastClassification = {
        code: "NETWORK_ERROR",
        viMessage: `Không thể kết nối máy chủ Google Gemini API (${err.message}).`,
      };
    }
  }

  return {
    ok: false,
    source: "builtin",
    models: BUILTIN_GEMINI_MODELS,
    liveModelIds: [],
    error: lastClassification ? lastClassification.viMessage : "Không lấy được danh sách Model từ Google Gemini API.",
    errorCode: lastClassification ? lastClassification.code : "UNKNOWN",
  };
}

/**
 * Extracts non-thought text output cleanly from a Gemini `generateContent` JSON response.
 */
function extractGeminiText(data = {}) {
  const candidates = Array.isArray(data?.candidates) ? data.candidates : [];
  for (const cand of candidates) {
    const parts = Array.isArray(cand?.content?.parts) ? cand.content.parts : [];
    const textParts = parts
      .filter((p) => p && !p.thought && typeof p.text === "string" && p.text.length > 0)
      .map((p) => p.text);
    if (textParts.length > 0) {
      return textParts.join("\n").trim();
    }
    // Fallback if all parts had text without thought flag check
    const anyText = parts
      .filter((p) => p && typeof p.text === "string" && p.text.length > 0)
      .map((p) => p.text);
    if (anyText.length > 0) {
      return anyText.join("\n").trim();
    }
  }
  return "";
}

/**
 * Builds the ordered list of candidate models to try for a request:
 * - Honors a live-verified requested model first.
 * - Automatically skips retired/missing models (e.g. deprecated `gemini-2.0-flash` or retired `gemini-2.5-*`) when `ListModels` shows they are gone!
 * - Appends top-ranked live fallback models so transient 404/429/503 on one model transparently succeeds on the next.
 */
async function buildCandidateModelsForKey(singleKey, requestedModel, options = {}) {
  const cleanRequested = normalizeGeminiModelId(requestedModel);
  const preferredTier = inferPreferredTier(cleanRequested);
  const staticOrder =
    preferredTier === "pro" ? STATIC_FALLBACK_PRO_ORDER : STATIC_FALLBACK_FLASH_ORDER;

  let liveIds = [];
  if (options.skipListModels !== true) {
    const listed = await fetchAvailableGeminiModels(singleKey, {
      fetchImpl: options.fetchImpl,
      timeoutMs: Math.min(8000, Number(options.timeoutMs) || 8000),
    }).catch(() => null);
    if (listed && listed.ok && Array.isArray(listed.liveModelIds) && listed.liveModelIds.length > 0) {
      liveIds = [...listed.liveModelIds].sort(
        (a, b) => scoreGeminiModel(b, preferredTier) - scoreGeminiModel(a, preferredTier)
      );
    }
  }

  const queue = [];
  const pushUnique = (id) => {
    const norm = normalizeGeminiModelId(id);
    if (norm && norm !== "auto" && !queue.includes(norm)) {
      queue.push(norm);
    }
  };

  if (liveIds.length > 0) {
    // If the user explicitly picked a model AND Google's live ListModels confirms it exists, try it first!
    // If Google's live ListModels confirms that model is retired/absent, skip straight to the best live model!
    if (cleanRequested !== "auto" && liveIds.includes(cleanRequested)) {
      pushUnique(cleanRequested);
    }
    for (const id of liveIds) {
      pushUnique(id);
    }
  } else {
    if (cleanRequested !== "auto") {
      pushUnique(cleanRequested);
    }
    for (const id of staticOrder) {
      pushUnique(id);
    }
  }

  return queue.slice(0, Math.max(1, Number(options.maxModelAttempts) || 5));
}

/**
 * Executes `POST /v1beta/models/{model}:generateContent` with:
 * - Automatic key sanitization & multi-key rotation/failover
 * - `x-goog-api-key` header authentication
 * - Live `ListModels` discovery & seamless fallback when an older model is retired, unavailable, overloaded, or rate-limited
 * - Clean extraction of non-thinking text parts
 */
async function callGeminiGenerateContent({
  apiKey,
  model = DEFAULT_GEMINI_MODEL,
  contents,
  systemInstruction,
  generationConfig,
  safetySettings,
  timeoutMs = 45000,
  maxModelAttempts = 4,
  skipListModels = false,
  fetchImpl,
} = {}) {
  const fetchFn = fetchImpl || global.fetch;
  const keys = parseGeminiApiKeys(apiKey);
  if (!keys.length) {
    throw new Error("Chưa nhập Google Gemini API Key! Vui lòng dán mã AIzaSy... từ Google AI Studio.");
  }

  // Rotate starting key index across calls when multiple keys are configured
  const startKeyIdx = keys.length > 1 ? _keyRotationCursor % keys.length : 0;
  if (keys.length > 1) {
    _keyRotationCursor = (_keyRotationCursor + 1) % keys.length;
  }

  const orderedKeys = [];
  for (let offset = 0; offset < keys.length; offset += 1) {
    orderedKeys.push(keys[(startKeyIdx + offset) % keys.length]);
  }

  const requestedModel = normalizeGeminiModelId(model);
  let lastErrorMessage = "Không gọi được Google Gemini API.";
  const attemptedModels = [];

  for (let kIdx = 0; kIdx < orderedKeys.length; kIdx += 1) {
    const activeKey = orderedKeys[kIdx];
    const candidateModels = await buildCandidateModelsForKey(activeKey, requestedModel, {
      fetchImpl: fetchFn,
      timeoutMs,
      maxModelAttempts,
      skipListModels,
    });

    for (let mIdx = 0; mIdx < candidateModels.length; mIdx += 1) {
      const candidateModel = candidateModels[mIdx];
      attemptedModels.push(candidateModel);

      const payload = { contents };
      if (systemInstruction) payload.systemInstruction = systemInstruction;
      if (generationConfig) payload.generationConfig = generationConfig;
      if (safetySettings) payload.safetySettings = safetySettings;

      let res;
      let rawBody = "";
      try {
        res = await fetchFn(
          `${GEMINI_API_BASE}/models/${encodeURIComponent(candidateModel)}:generateContent`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-goog-api-key": activeKey,
            },
            body: JSON.stringify(payload),
            signal: AbortSignal.timeout(timeoutMs),
          }
        );
        rawBody = await res.text();
      } catch (err) {
        const isTimeout =
          err?.name === "TimeoutError" ||
          err?.name === "AbortError" ||
          /timed?\s*out|aborted/i.test(String(err?.message || ""));
        if (isTimeout) {
          lastErrorMessage = `Quá thời gian chờ phản hồi từ Gemini (${candidateModel}).`;
          if (mIdx < candidateModels.length - 1) continue;
        } else {
          lastErrorMessage = `Lỗi kết nối mạng tới máy chủ Google Gemini API (${err.message}).`;
        }
        if (kIdx === orderedKeys.length - 1) {
          throw new Error(lastErrorMessage);
        }
        break;
      }

      let data = {};
      try {
        data = rawBody ? JSON.parse(rawBody) : {};
      } catch (_e) {
        data = {};
      }

      if (!res.ok) {
        const classified = classifyGeminiHttpError(res.status, data, rawBody);
        lastErrorMessage = classified.viMessage;

        // Fatal key error (invalid/expired/leaked/restricted): move to next API key immediately
        if (classified.fatalForKey) {
          break;
        }

        // Model retired / not found / overloaded / per-model quota: try next candidate model!
        if (classified.retryNextModel && mIdx < candidateModels.length - 1) {
          if (classified.code === "MODEL_NOT_FOUND_OR_RETIRED") {
            _liveModelsCache.delete(hashApiKey(activeKey));
          }
          continue;
        }

        // Try next API key if available (e.g. 429 quota exhausted across models on key #1)
        if (classified.retryNextKey && kIdx < orderedKeys.length - 1) {
          break;
        }

        throw new Error(classified.viMessage);
      }

      const text = extractGeminiText(data);
      if (!text && data?.promptFeedback?.blockReason) {
        throw new Error(
          `Nội dung bị bộ lọc an toàn Gemini từ chối (${data.promptFeedback.blockReason}). Hãy điều chỉnh lại từ ngữ chủ đề.`
        );
      }

      return {
        ok: true,
        data,
        text,
        model: candidateModel,
        requestedModel,
        autoUpgraded:
          requestedModel !== "auto" &&
          requestedModel.toLowerCase() !== candidateModel.toLowerCase(),
        keyCount: keys.length,
        sanitizedApiKey: keys.join("\n"),
      };
    }
  }

  throw new Error(lastErrorMessage);
}

function clearGeminiModelCache() {
  _liveModelsCache.clear();
}

module.exports = {
  GEMINI_API_BASE,
  DEFAULT_GEMINI_MODEL,
  BUILTIN_GEMINI_MODELS,
  parseGeminiApiKeys,
  normalizeGeminiApiKeyInput,
  normalizeGeminiModelId,
  isUsableGeminiGenerateModel,
  scoreGeminiModel,
  classifyGeminiHttpError,
  fetchAvailableGeminiModels,
  extractGeminiText,
  callGeminiGenerateContent,
  clearGeminiModelCache,
};
