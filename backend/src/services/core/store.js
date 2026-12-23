"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const { parseProxyInput } = require("./proxy-bridge");
const {
  DEFAULT_GEMINI_MODEL,
  normalizeGeminiApiKeyInput,
  normalizeGeminiModelId,
} = require("./gemini-client");
const {
  listAllMediaFilesRecursive,
  resolveSafeMediaPath,
  buildMediaUrlFromRelPath,
  describeMediaFileInVietnamese,
} = require("./media-naming");

const ESSENTIAL_COOKIES = [
  "hatch_sess",
  "hatch_gw",
  "hatch_vml",
  "hatch_native_auth_device",
];

let _atomicWriteSeq = 0;
const _pendingAsyncBakTimers = new Map();

function writeFileAtomicFast(targetPath, contentStr) {
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  _atomicWriteSeq = (_atomicWriteSeq + 1) % 1000000;
  const tmpPath = `${targetPath}.${process.pid}.${Date.now()}.${_atomicWriteSeq}.tmp`;
  fs.writeFileSync(tmpPath, contentStr, "utf-8");
  let renamed = false;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      fs.renameSync(tmpPath, targetPath);
      renamed = true;
      break;
    } catch (_renErr) {
      // transient Windows AV handle lock fallback below
    }
  }
  if (!renamed) {
    try {
      fs.copyFileSync(tmpPath, targetPath);
    } finally {
      try {
        if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
      } catch (_e) {}
    }
  }
}

function scheduleAsyncBackupWrite(bakPath, payloadStr) {
  const prev = _pendingAsyncBakTimers.get(bakPath);
  if (prev) clearTimeout(prev);
  const t = setTimeout(async () => {
    _pendingAsyncBakTimers.delete(bakPath);
    const tmpBak = `${bakPath}.${process.pid}.${Date.now()}.tmp`;
    try {
      await fs.promises.mkdir(path.dirname(bakPath), { recursive: true });
      await fs.promises.writeFile(tmpBak, payloadStr, "utf-8");
      await fs.promises.rename(tmpBak, bakPath).catch(async () => {
        await fs.promises.copyFile(tmpBak, bakPath);
        await fs.promises.unlink(tmpBak).catch(() => {});
      });
    } catch (_e) {
      await fs.promises.unlink(tmpBak).catch(() => {});
    }
  }, 1800);
  if (typeof t.unref === "function") t.unref();
  _pendingAsyncBakTimers.set(bakPath, t);
}

function tryParseJsonFileSafe(filePath) {
  try {
    if (!filePath || !fs.existsSync(filePath)) return { ok: false };
    const st = fs.statSync(filePath);
    if (!st.isFile() || st.size === 0) return { ok: false };
    const raw = fs.readFileSync(filePath, "utf-8");
    if (!raw || !raw.trim() || raw.includes("\u0000")) return { ok: false };
    return { ok: true, value: JSON.parse(raw), raw };
  } catch (_err) {
    return { ok: false };
  }
}

function writeFileAtomicWithFsync(targetPath, contentStr) {
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  _atomicWriteSeq = (_atomicWriteSeq + 1) % 1000000;
  const tmpPath = `${targetPath}.${process.pid}.${Date.now()}.${_atomicWriteSeq}.tmp`;
  const buf = Buffer.from(contentStr, "utf-8");
  let fd = null;
  try {
    fd = fs.openSync(tmpPath, "w");
    fs.writeSync(fd, buf, 0, buf.length, 0);
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd = null;
  } catch (writeErr) {
    if (fd !== null) {
      try {
        fs.closeSync(fd);
      } catch (_e) {
        // ignore
      }
    }
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch (_e2) {
      // ignore
    }
    throw writeErr;
  }

  let renamed = false;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      fs.renameSync(tmpPath, targetPath);
      renamed = true;
      break;
    } catch (_renErr) {
      // Windows antivirus / transient handle lock fallback below
    }
  }
  if (!renamed) {
    try {
      fs.copyFileSync(tmpPath, targetPath);
      try {
        const destFd = fs.openSync(targetPath, "r+");
        fs.fsyncSync(destFd);
        fs.closeSync(destFd);
      } catch (_fsyncErr) {
        // ignore
      }
    } finally {
      try {
        if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
      } catch (_e3) {
        // ignore
      }
    }
  }
}

function hasMeaningfulBatchRows(rows) {
  if (!Array.isArray(rows) || rows.length === 0) return false;
  return rows.some(
    (r) =>
      r &&
      (r.status === "done" ||
        Boolean(r.mediaUrl) ||
        Boolean(r.filename) ||
        Boolean(r.cloneSourceUrl) ||
        Boolean(r.cloneTag) ||
        Boolean(r.customLinePrompt) ||
        (Array.isArray(r.productImages) && r.productImages.length > 0) ||
        Boolean(r.productImage))
  );
}

function normalizeMediaRelKey(raw = "") {
  let s = String(raw || "").trim();
  if (!s) return "";
  s = s.split("?")[0].split("#")[0];
  try {
    s = decodeURIComponent(s);
  } catch (_e) {
    // keep raw if malformed URI encoding
  }
  s = s.replace(/\\/g, "/");
  s = s.replace(/^https?:\/\/[^/]+/i, "");
  s = s.replace(/^\/?(?:v1|admin)\/media\//i, "");
  s = s.replace(/^\/+/, "");
  if (typeof s.normalize === "function") {
    s = s.normalize("NFC");
  }
  return s.toLowerCase().trim();
}

function copyMissingFilesRecursive(srcDir, dstDir, maxDepth = 4, skipRelSet = null, relPrefix = "") {
  if (maxDepth < 0 || !srcDir || !dstDir || !fs.existsSync(srcDir)) return 0;
  let copiedCount = 0;
  try {
    fs.mkdirSync(dstDir, { recursive: true });
    const entries = fs.readdirSync(srcDir, { withFileTypes: true });
    for (const ent of entries) {
      const name = ent.name;
      if (
        !name ||
        /\.tmp$/i.test(name) ||
        /^(SingletonLock|SingletonCookie|SingletonSocket|lockfile|DevToolsActivePort|Cache|Code Cache|GPUCache|GrShaderCache|GraphiteDawnCache|DawnCache|DawnGraphiteCache|DawnWebGPUCache|ShaderCache|Crashpad|BrowserMetrics|CacheStorage|ScriptCache)$/i.test(
          name
        )
      ) {
        continue;
      }
      const relPath = relPrefix ? `${relPrefix}/${name}` : name;
      const normRel = normalizeMediaRelKey(relPath);
      const normBase = normalizeMediaRelKey(name);
      if (skipRelSet && (skipRelSet.has(normRel) || skipRelSet.has(`base:${normBase}`))) {
        continue;
      }
      const sPath = path.join(srcDir, name);
      const dPath = path.join(dstDir, name);
      if (ent.isDirectory()) {
        copiedCount += copyMissingFilesRecursive(sPath, dPath, maxDepth - 1, skipRelSet, relPath);
      } else if (ent.isFile()) {
        if (!fs.existsSync(dPath)) {
          try {
            fs.copyFileSync(sPath, dPath);
            copiedCount += 1;
          } catch (_e) {
            // ignore locked file
          }
        }
      }
    }
  } catch (_err) {
    // ignore
  }
  return copiedCount;
}

/**
 * Safely migrates accounts, videos (media/), clone cache, voice clones, Chrome sessions,
 * batch rows, settings, and license key across app upgrades, Setup <-> Portable switches,
 * or legacy AppData directories without ever resurrecting intentionally deleted accounts or deleted videos.
 */
function migrateLegacyDataIfNeeded(targetDir, candidateDirs = []) {
  try {
    fs.mkdirSync(targetDir, { recursive: true });
    const targetAccFile = path.join(targetDir, "accounts.json");
    const targetDelFile = path.join(targetDir, "deleted-accounts.json");
    const targetDelMediaFile = path.join(targetDir, "deleted-media.json");
    const targetBatchFile = path.join(targetDir, "batch-rows.json");
    const targetSettingsFile = path.join(targetDir, "settings.json");

    const parsedTargetAcc = tryParseJsonFileSafe(targetAccFile).ok
      ? tryParseJsonFileSafe(targetAccFile)
      : tryParseJsonFileSafe(`${targetAccFile}.bak`);
    const hasTombstones = fs.existsSync(targetDelFile);
    let targetAccountsInitialized =
      hasTombstones ||
      (parsedTargetAcc.ok && Array.isArray(parsedTargetAcc.value) && parsedTargetAcc.value.length > 0);

    const parsedTargetBatch = tryParseJsonFileSafe(targetBatchFile).ok
      ? tryParseJsonFileSafe(targetBatchFile)
      : tryParseJsonFileSafe(`${targetBatchFile}.bak`);
    const targetHasMeaningfulRows =
      parsedTargetBatch.ok && hasMeaningfulBatchRows(parsedTargetBatch.value);

    const parsedDelMedia = tryParseJsonFileSafe(targetDelMediaFile);
    const deletedMediaSkipSet = new Set(
      parsedDelMedia.ok && Array.isArray(parsedDelMedia.value)
        ? parsedDelMedia.value.map((x) => String(x || "").toLowerCase()).filter(Boolean)
        : []
    );

    const parsedTargetSettings = tryParseJsonFileSafe(targetSettingsFile);
    const mediaAlreadyMigratedOnce = Boolean(
      parsedTargetSettings.ok &&
        parsedTargetSettings.value &&
        parsedTargetSettings.value._legacyMediaMigratedOnce
    );
    const userClearedBatch =
      fs.existsSync(targetDelMediaFile) ||
      deletedMediaSkipSet.size > 0 ||
      Boolean(
        parsedTargetSettings.ok &&
          parsedTargetSettings.value &&
          parsedTargetSettings.value.userClearedBatchAt
      ) ||
      mediaAlreadyMigratedOnce;

    // Migrate batch-rows.json ONLY if target has no meaningful rows AND user has never cleared/migrated it before
    let targetBatchInitialized = targetHasMeaningfulRows || userClearedBatch;
    const legacyMigratedV2Flag = path.join(targetDir, ".legacy_migrated_v2.flag");
    if (
      targetAccountsInitialized &&
      targetBatchInitialized &&
      mediaAlreadyMigratedOnce &&
      fs.existsSync(legacyMigratedV2Flag)
    ) {
      return;
    }

    for (const srcDir of candidateDirs) {
      if (!srcDir || path.resolve(srcDir) === path.resolve(targetDir) || !fs.existsSync(srcDir)) {
        continue;
      }

      // 1. Accounts (with .bak fallback)
      if (!targetAccountsInitialized) {
        const srcAccParsed = tryParseJsonFileSafe(path.join(srcDir, "accounts.json")).ok
          ? tryParseJsonFileSafe(path.join(srcDir, "accounts.json"))
          : tryParseJsonFileSafe(path.join(srcDir, "accounts.json.bak"));
        if (srcAccParsed.ok && Array.isArray(srcAccParsed.value) && srcAccParsed.value.length > 0) {
          try {
            writeFileAtomicWithFsync(targetAccFile, JSON.stringify(srcAccParsed.value, null, 2));
            writeFileAtomicWithFsync(`${targetAccFile}.bak`, JSON.stringify(srcAccParsed.value, null, 2));
            targetAccountsInitialized = true;
          } catch (_e) {
            // ignore
          }
        }
      }

      // 2. Batch Rows — migrate ONLY on initial setup/upgrade when target has no meaningful rows and was never user-cleared
      if (!targetBatchInitialized) {
        const srcBatchParsed = tryParseJsonFileSafe(path.join(srcDir, "batch-rows.json")).ok
          ? tryParseJsonFileSafe(path.join(srcDir, "batch-rows.json"))
          : tryParseJsonFileSafe(path.join(srcDir, "batch-rows.json.bak"));
        if (srcBatchParsed.ok && Array.isArray(srcBatchParsed.value)) {
          const filteredSrcRows = srcBatchParsed.value.filter((r) => {
            if (!r) return false;
            const rid = String(r.id || "").trim().toLowerCase();
            if (rid && deletedMediaSkipSet.has(`row:${rid}`)) return false;
            const relKey = normalizeMediaRelKey(r.filename || r.mediaUrl || "");
            if (relKey) {
              const base = path.posix.basename(relKey);
              if (deletedMediaSkipSet.has(relKey) || (base && deletedMediaSkipSet.has(`base:${base}`))) {
                return false;
              }
            }
            return true;
          });
          if (!fs.existsSync(targetBatchFile) || hasMeaningfulBatchRows(filteredSrcRows)) {
            try {
              writeFileAtomicWithFsync(targetBatchFile, JSON.stringify(filteredSrcRows, null, 2));
              writeFileAtomicWithFsync(`${targetBatchFile}.bak`, JSON.stringify(filteredSrcRows, null, 2));
              targetBatchInitialized = true;
            } catch (_e) {
              // ignore
            }
          }
        }
      }

      // 3. Settings, License, Tasks, Deleted Media Tombstones, Image Rows, Consistent Studio & Proxy Pool cache
      for (const file of [
        "settings.json",
        "license-v2.key",
        "deleted-media.json",
        "tasks.json",
        "free-proxy-pool.json",
        "image-rows.json",
        "consistent-studio.json",
      ]) {
        const sFile = path.join(srcDir, file);
        const sBak = `${sFile}.bak`;
        const tFile = path.join(targetDir, file);
        if (!fs.existsSync(tFile)) {
          const pickSrc = fs.existsSync(sFile) ? sFile : fs.existsSync(sBak) ? sBak : "";
          if (pickSrc) {
            try {
              fs.copyFileSync(pickSrc, tFile);
            } catch (_e) {
              // ignore
            }
          }
        }
      }

      // 4. Migrate media/ ONLY once on initial setup (never copy deleted videos back from old legacy directories on subsequent launches!)
      if (!mediaAlreadyMigratedOnce) {
        copyMissingFilesRecursive(
          path.join(srcDir, "media"),
          path.join(targetDir, "media"),
          4,
          deletedMediaSkipSet
        );
      }
      copyMissingFilesRecursive(path.join(srcDir, "clone_cache"), path.join(targetDir, "clone_cache"), 2);
      copyMissingFilesRecursive(path.join(srcDir, "vieneu_voices"), path.join(targetDir, "vieneu_voices"), 3);
      copyMissingFilesRecursive(path.join(srcDir, "chrome-profiles"), path.join(targetDir, "chrome-profiles"), 4);
      copyMissingFilesRecursive(
        path.join(srcDir, "chrome-visible-profile"),
        path.join(targetDir, "chrome-visible-profile"),
        4
      );
    }

    if (!mediaAlreadyMigratedOnce) {
      const curSet = tryParseJsonFileSafe(targetSettingsFile);
      if (curSet.ok && curSet.value && typeof curSet.value === "object") {
        curSet.value._legacyMediaMigratedOnce = true;
        writeFileAtomicFast(targetSettingsFile, JSON.stringify(curSet.value, null, 2));
      }
    }
    try {
      fs.writeFileSync(legacyMigratedV2Flag, String(Date.now()), "utf-8");
    } catch (_e) {}
  } catch (_err) {
    // ignore
  }
}

function stripInternalPromptTags(text) {
  return String(text || "")
    .replace(/\[\[\s*PRODUCT_TITLE\s*:[\s\S]*?\]\]/gi, "")
    .replace(/\[\[\s*MUSE_RESET_OK\s*\]\]/gi, "")
    .replace(/\[\[\s*MUSE_TRAIN_OK\s*\]\]/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

function slimTaskResultForDisk(result) {
  if (!result || typeof result !== "object") return result;
  const slim = {};
  for (const [k, v] of Object.entries(result)) {
    if (k === "b64_json" || k === "b64" || k === "dataUrl" || k === "serverFrames") continue;
    if (k === "text" && typeof v === "string") {
      slim.text = v.slice(0, 600);
    } else if (k === "images" && Array.isArray(v)) {
      slim.images = v.slice(0, 8).map((img) => {
        if (!img || typeof img !== "object") return img;
        const { b64_json: _b1, b64: _b2, dataUrl: _d1, ...rest } = img;
        return rest;
      });
    } else if (k === "video" && v && typeof v === "object") {
      const { b64_json: _b1, b64: _b2, dataUrl: _d1, ...rest } = v;
      slim.video = rest;
    } else {
      slim[k] = v;
    }
  }
  return slim;
}

function formatCleanAccountError(rawError, accountName = "") {
  const raw = stripInternalPromptTags(rawError);
  if (!raw) return "";
  const lower = raw.toLowerCase();
  const prefix = accountName ? `[${accountName}] ` : "";

  if (
    /403\s*video_not_available|\bvideo_not_available\b|giới hạn lâu dài theo khu vực|video generation is not available in your/i.test(
      raw
    )
  ) {
    return `${prefix}🌍 Bị chặn tạo Video theo vùng (403 video_not_available) — Bấm [🔄 Đổi IP] hoặc [🧹 Sửa lỗi & Reset Memory]`;
  }

  if (
    /không gọi lại công cụ tạo video|không gọi được công cụ tạo video|không gọi lại công cụ|không thể tạo mới\s*\d*\s*clip|won't retry|cannot call.*video|từ chối gọi công cụ tạo video|kẹt bộ nhớ lỗi vùng|từ chối hoặc bị chặn công cụ tạo video/i.test(
      raw
    )
  ) {
    return `${prefix}⚠️ Muse đang kẹt bộ nhớ từ chối gọi công cụ tạo Video — Bấm [🛠️ Sửa lỗi & Reset Memory] để mở khóa`;
  }

  if (/0 clip video sau \d+ lần nhắc|chỉ trả lời chữ|chỉ trả lời văn bản/i.test(raw)) {
    return `${prefix}⚠️ Muse chỉ trả lời chữ, chưa gọi công cụ tạo Video — Hãy bấm [🧹 Sửa lỗi & Reset Memory] hoặc chạy lại`;
  }

  if (
    /usage limit|get more muse tokens|weekly usage will reset|hết hạn mức|out of credits|token limit/i.test(
      raw
    )
  ) {
    return `${prefix}🔴 Ních đã hết hạn mức tạo Video trong tuần (Usage Limit) — Vui lòng chuyển sang ních LIVE khác`;
  }

  if (
    /thiếu cookie|hatch_sess|cookie đã hết hạn|đăng xuất|sign in to muse|log in to muse|http 401/i.test(
      lower
    )
  ) {
    return `${prefix}🔴 Phiên đăng nhập hết hạn (Cookie DIE) — Bấm [🌐 Mở Chrome] để đăng nhập lại`;
  }

  if (
    /something went wrong|datacenter|err_proxy|err_tunnel|err_socks|proxy-error|econnreset|etimedout|kết nối proxy/i.test(
      lower
    )
  ) {
    return `${prefix}🌍 Kênh Proxy bị nghẽn hoặc Muse từ chối IP — Hệ thống tự xoay IP mới (hoặc bấm [🔄 Đổi IP])`;
  }

  if (/quá thời gian chờ|timeout/i.test(lower)) {
    return `${prefix}⏳ Máy chủ Muse xử lý quá thời gian chờ — Vui lòng bấm [▶ Chạy lại] luồng này`;
  }

  // Strip redundant nested prefixes if already formatted
  const cleaned = raw
    .replace(/^Muse\.ai\s*/i, "Muse ")
    .replace(/^\[[^\]]+\]\s*/, "");
  return `${prefix}${cleaned}`.slice(0, 240);
}

function defaultCookieDomain(name, rawDomain) {
  const dom = String(rawDomain || "").trim();
  const cname = String(name || "").trim();
  if (
    cname.startsWith("hatch_native_auth_") ||
    cname.startsWith("__Host-") ||
    cname === "theme"
  ) {
    return "muse.ai";
  }
  if (dom) {
    return dom === "muse.ai" ? ".muse.ai" : dom;
  }
  return ".muse.ai";
}

function parseCookieInput(raw) {
  raw = String(raw || "").trim();
  if (!raw) return [];

  if (raw.startsWith("[")) {
    try {
      const items = JSON.parse(raw);
      return items
        .filter((c) => c && typeof c === "object" && c.name && c.value !== undefined)
        .map((c) => {
          const d = {
            name: String(c.name),
            value: String(c.value),
            domain: defaultCookieDomain(c.name, c.domain),
            path: c.path || "/",
            secure: c.secure !== undefined ? Boolean(c.secure) : true,
            httpOnly:
              c.httpOnly !== undefined
                ? Boolean(c.httpOnly)
                : ["hatch_sess", "hatch_vml", "hatch_native_auth_device"].includes(String(c.name)),
          };
          for (const k of ["sameSite", "expires", "expirationDate"]) {
            if (c[k] !== undefined) d[k] = c[k];
          }
          if (!d.expires && d.expirationDate) {
            d.expires = Number(d.expirationDate);
          }
          return d;
        });
    } catch (_err) {
      // fallthrough
    }
  }

  if (raw.startsWith("{")) {
    try {
      const obj = JSON.parse(raw);
      if (obj.name && obj.value !== undefined) {
        return [
          {
            name: String(obj.name),
            value: String(obj.value),
            domain: defaultCookieDomain(obj.name, obj.domain),
            path: obj.path || "/",
            secure: true,
            httpOnly:
              obj.httpOnly !== undefined
                ? Boolean(obj.httpOnly)
                : ["hatch_sess", "hatch_vml", "hatch_native_auth_device"].includes(String(obj.name)),
          },
        ];
      }
      return Object.entries(obj).map(([k, v]) => ({
        name: String(k),
        value: String(v),
        domain: defaultCookieDomain(k, ""),
        path: "/",
        secure: true,
        httpOnly: ["hatch_sess", "hatch_vml", "hatch_native_auth_device"].includes(String(k)),
      }));
    } catch (_err) {
      // fallthrough
    }
  }

  const cookies = [];
  for (const part of raw.split(";")) {
    const trimmed = part.trim();
    if (trimmed.includes("=")) {
      const idx = trimmed.indexOf("=");
      const k = trimmed.slice(0, idx).trim();
      const v = trimmed.slice(idx + 1).trim();
      if (k) {
        cookies.push({
          name: k,
          value: v,
          domain: defaultCookieDomain(k, ""),
          path: "/",
          secure: true,
          httpOnly: ["hatch_sess", "hatch_vml", "hatch_native_auth_device"].includes(k),
        });
      }
    }
  }
  return cookies;
}

function extractSessionUuid(cookiesOrVal) {
  let rawVal = "";
  if (typeof cookiesOrVal === "string") {
    rawVal = cookiesOrVal.trim();
  } else if (Array.isArray(cookiesOrVal)) {
    const sessObj = cookiesOrVal.find((c) => c && c.name === "hatch_sess" && c.value);
    rawVal = sessObj ? String(sessObj.value).trim() : "";
  }
  if (!rawVal) return "";
  const dotV1Idx = rawVal.indexOf(".v1");
  if (dotV1Idx > 0) {
    return rawVal.slice(0, dotV1Idx).trim();
  }
  return rawVal.split(/[.%:]/)[0].trim();
}

function parseMultiCookieInputs(raw) {
  const text = String(raw || "").trim();
  if (!text) return [];

  if (text.startsWith("[")) {
    try {
      const parsed = JSON.parse(text);
      if (Array.isArray(parsed)) {
        if (parsed.length > 0 && Array.isArray(parsed[0])) {
          return parsed
            .map((arr) => parseCookieInput(JSON.stringify(arr)))
            .filter((list) => list.length > 0);
        }
        const single = parseCookieInput(text);
        return single.length > 0 ? [single] : [];
      }
    } catch (_err) {
      const arrayBlocks = text.match(/\[\s*\{[\s\S]*?\}\s*\]/g);
      if (arrayBlocks && arrayBlocks.length > 1) {
        return arrayBlocks
          .map((block) => parseCookieInput(block))
          .filter((list) => list.length > 0);
      }
    }
  }

  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const linesWithSess = lines.filter((l) => l.includes("hatch_sess="));
  if (linesWithSess.length > 1) {
    return linesWithSess
      .map((line) => parseCookieInput(line))
      .filter((list) => list.length > 0);
  }

  const single = parseCookieInput(text);
  return single.length > 0 ? [single] : [];
}

function getCookieFingerprint(cookies) {
  const sessCookie = (cookies || []).find((c) => c && c.name === "hatch_sess" && c.value);
  if (sessCookie) {
    const sessUuid = extractSessionUuid(sessCookie.value) || sessCookie.value;
    return crypto
      .createHash("sha256")
      .update(`hatch_sess_uuid=${sessUuid}`)
      .digest("hex")
      .slice(0, 16);
  }
  const devCookie = (cookies || []).find(
    (c) => c && c.name === "hatch_native_auth_device" && c.value
  );
  if (devCookie) {
    return crypto
      .createHash("sha256")
      .update(`hatch_dev=${String(devCookie.value).slice(0, 48)}`)
      .digest("hex")
      .slice(0, 16);
  }
  const names = new Set(ESSENTIAL_COOKIES);
  const parts = [];
  const sorted = [...(cookies || [])].sort((a, b) => String(a.name).localeCompare(String(b.name)));
  for (const c of sorted) {
    if (names.has(c.name)) {
      parts.push(`${c.name}=${c.value || ""}`);
    }
  }
  if (parts.length === 0) {
    for (const c of sorted) {
      parts.push(`${c.name || ""}=${c.value || ""}`);
    }
  }
  const raw = parts.join(";");
  return crypto.createHash("sha256").update(raw).digest("hex").slice(0, 16);
}

function getCookieExpires(cookies) {
  for (const c of cookies || []) {
    const exp = Number(c.expires || c.expirationDate || 0);
    if (c.name === "hatch_vml" && exp > 0) {
      return exp;
    }
  }
  let minExp = 0;
  for (const c of cookies || []) {
    const exp = Number(c.expires || c.expirationDate || 0);
    if (exp > 0 && (minExp === 0 || exp < minExp)) {
      minExp = exp;
    }
  }
  return minExp;
}

function getMissingEssentialCookies(cookies) {
  const present = new Set(
    (cookies || []).filter((c) => c && c.name && c.value).map((c) => c.name)
  );
  return ESSENTIAL_COOKIES.filter((name) => !present.has(name));
}

class Store {
  constructor(dataDir) {
    this.dataDir = dataDir;
    this.mediaDir = path.join(dataDir, "media");
    this.cloneCacheDir = path.join(dataDir, "clone_cache");
    this.accountsFile = path.join(dataDir, "accounts.json");
    this.deletedAccountsFile = path.join(dataDir, "deleted-accounts.json");
    this.deletedMediaFile = path.join(dataDir, "deleted-media.json");
    this.tasksFile = path.join(dataDir, "tasks.json");
    this.settingsFile = path.join(dataDir, "settings.json");
    this.batchRowsFile = path.join(dataDir, "batch-rows.json");
    this.imageRowsFile = path.join(dataDir, "image-rows.json");
    this.consistentStudioFile = path.join(dataDir, "consistent-studio.json");
    this.loginVaultFile = path.join(dataDir, "account-login-vault.json");
    this._useSeq = 0;

    this._hadExistingSettingsFileOnStartup =
      fs.existsSync(this.settingsFile) || fs.existsSync(`${this.settingsFile}.bak`);
    this._hadExistingBatchRowsFileOnStartup =
      fs.existsSync(this.batchRowsFile) || fs.existsSync(`${this.batchRowsFile}.bak`);

    fs.mkdirSync(this.mediaDir, { recursive: true });
    fs.mkdirSync(this.cloneCacheDir, { recursive: true });
    this._cleanupOrphanTmpFiles();
    this._migrateLegacyCloneMedia();
    this._pruneCloneCache(100);

    this.accounts = this._loadJson(this.accountsFile, []);
    const rawVault = this._loadJson(this.loginVaultFile, null);
    this.loginVault =
      rawVault && typeof rawVault === "object"
        ? {
            byEmail:
              rawVault.byEmail && typeof rawVault.byEmail === "object" ? rawVault.byEmail : {},
            byAccountId:
              rawVault.byAccountId && typeof rawVault.byAccountId === "object"
                ? rawVault.byAccountId
                : {},
            lastSharedMailUrl: String(rawVault.lastSharedMailUrl || ""),
          }
        : { byEmail: {}, byAccountId: {}, lastSharedMailUrl: "" };
    this.deletedTombstones = this._loadJson(this.deletedAccountsFile, []);
    const loadedDelMedia = this._loadJson(this.deletedMediaFile, []);
    this.deletedMediaTombstones = Array.isArray(loadedDelMedia) ? loadedDelMedia : [];
    this._deletedMediaSet = new Set(
      this.deletedMediaTombstones.map((x) => String(x || "").toLowerCase()).filter(Boolean)
    );
    this._deletedRowIdSet = new Set();
    for (const entry of this._deletedMediaSet) {
      if (entry.startsWith("row:")) {
        this._deletedRowIdSet.add(entry.slice(4));
      }
    }
    this.tasks = this._loadJson(this.tasksFile, []);
    this.settings = this._loadJson(this.settingsFile, {
      apiKey: "",
      port: 18638,
      maxConcurrency: 4,
      genTimeout: 240,
      videoTimeout: 600,
      keepaliveIntervalMinutes: 360,
      defaultAspectRatio: "9:16",
      defaultDuration: "20s",
      defaultQuality: "2K",
      defaultMode: "video",
      autoKeepalive: true,
      autoRepairOnRed: true,
      showChromeWindow: false,
      autoResetMuseBeforeRun: true,
      keepOriginalCloneAudio: false,
      vieneuAutoCloneAffVoice: false,
      vieneuVoiceType: "preset",
      vieneuClonedVoiceId: "",
      vieneuPresetVoice: "Ngọc Huyền",
      vieneuMode: "v3turbo",
      vieneuDenoise: true,
      vieneuContinuousFlow: true,
      vieneuBgmMode: "auto_bgm",
      vieneuBgmTrackId: "aff_bright_upbeat",
      vieneuKeepBgm: true,
      vieneuBgmVolume: 0.24,
      vieneuVoiceSpeed: 1.0,
      vieneuSyncSource: "auto",
      globalFallbackProxy: "",
      useFreeProxyPool: true,
      freeProxyCountries: "US,CA",
      autoBuffInviteOnLogin: true,
      inviteBuffMode: "mutual_ring",
      geminiApiKey: "",
      geminiModel: DEFAULT_GEMINI_MODEL,
      museApiEnabled: false,
      museApiMode: "prefer_api",
      museApiBaseUrl: "https://api.meta.ai/v1",
      museApiKeys: "",
      museApiVideoModel: "muse-video-2",
      museApiImageModel: "muse-image",
      museApiChatModel: "muse-spark",
      museApiBudgetLimit: 0,
      museApiQuotaCache: {},
      museApiStats: {
        videosCreated: 0,
        imagesCreated: 0,
        chatsCompleted: 0,
        tokensUsed: 0,
        lastUsedAt: 0,
        lastQuotaCheckAt: 0,
        lastError: "",
      },
      batchBgmEnabled: false,
      batchBgmTrackId: "aff_bright_upbeat",
      batchBgmTrackMode: "single",
      batchBgmKeepVoice: true,
      batchBgmVolume: 0.24,
      batchOrigVolume: 1.0,
      autoTrainAllAccounts: true,
      trainConcurrency: 4,
    });
    if (this.settings.autoTrainAllAccounts === undefined) {
      this.settings.autoTrainAllAccounts = true;
    }
    if (!Number(this.settings.trainConcurrency)) {
      this.settings.trainConcurrency = 4;
    }
    if (this.settings.globalFallbackProxy === undefined) {
      this.settings.globalFallbackProxy = "";
    }
    if (this.settings.useFreeProxyPool === undefined) {
      this.settings.useFreeProxyPool = true;
    }
    if (this.settings.autoRepairOnRed === undefined) {
      this.settings.autoRepairOnRed = true;
    }
    if (this.settings.autoBuffInviteOnLogin === undefined) {
      this.settings.autoBuffInviteOnLogin = true;
    }
    if (!this.settings.inviteBuffMode) {
      this.settings.inviteBuffMode = "mutual_ring";
    }
    if (!this.settings.freeProxyCountries) {
      this.settings.freeProxyCountries = "US,CA";
    }
    if (!this.settings._migratedDefaultUsCaV274) {
      if (!this.settings.freeProxyCountries || this.settings.freeProxyCountries === "US,CA,MX,SG") {
        this.settings.freeProxyCountries = "US,CA";
      }
      this.settings._migratedDefaultUsCaV274 = true;
      this._saveJson(this.settingsFile, this.settings);
    }
    if (this.settings.museApiEnabled === undefined) {
      this.settings.museApiEnabled = false;
    }
    if (!this.settings.museApiMode) {
      this.settings.museApiMode = "prefer_api";
    }
    if (!this.settings.museApiBaseUrl) {
      this.settings.museApiBaseUrl = "https://api.meta.ai/v1";
    }
    if (this.settings.museApiKeys === undefined) {
      this.settings.museApiKeys = "";
    }
    if (!this.settings.museApiVideoModel) {
      this.settings.museApiVideoModel = "muse-video-2";
    }
    if (!this.settings.museApiImageModel) {
      this.settings.museApiImageModel = "muse-image";
    }
    if (!this.settings.museApiChatModel) {
      this.settings.museApiChatModel = "muse-spark";
    }
    if (this.settings.museApiBudgetLimit === undefined || Number.isNaN(Number(this.settings.museApiBudgetLimit))) {
      this.settings.museApiBudgetLimit = 0;
    }
    if (!this.settings.museApiQuotaCache || typeof this.settings.museApiQuotaCache !== "object") {
      this.settings.museApiQuotaCache = {};
    }
    if (this.settings.showChromeWindow === undefined) {
      this.settings.showChromeWindow = false;
    }
    if (!this.settings._migratedSilentChrome218) {
      this.settings.showChromeWindow = false;
      this.settings._migratedSilentChrome218 = true;
      this._saveJson(this.settingsFile, this.settings);
    }
    if (this.settings.autoResetMuseBeforeRun === undefined) {
      this.settings.autoResetMuseBeforeRun = true;
    }
    if (this.settings.vieneuAutoCloneAffVoice === undefined) {
      this.settings.vieneuAutoCloneAffVoice = false;
    }
    if (!this.settings.vieneuVoiceType) {
      this.settings.vieneuVoiceType = "cloned";
    }
    if (this.settings.vieneuClonedVoiceId === undefined) {
      this.settings.vieneuClonedVoiceId = "";
    }
    if (!this.settings.vieneuPresetVoice) {
      this.settings.vieneuPresetVoice = "Ngọc Huyền";
    }
    if (!this.settings.vieneuMode) {
      this.settings.vieneuMode = "v3turbo";
    }
    if (this.settings.vieneuDenoise === undefined) {
      this.settings.vieneuDenoise = true;
    }
    if (this.settings.vieneuContinuousFlow === undefined) {
      this.settings.vieneuContinuousFlow = true;
    }
    if (!this.settings.vieneuBgmMode) {
      this.settings.vieneuBgmMode = "auto_bgm";
    }
    if (!this.settings.vieneuBgmTrackId) {
      this.settings.vieneuBgmTrackId = "aff_bright_upbeat";
    }
    if (this.settings.vieneuKeepBgm === undefined) {
      this.settings.vieneuKeepBgm = true;
    }
    if (this.settings.vieneuBgmVolume === undefined || Number(this.settings.vieneuBgmVolume) <= 0.13) {
      this.settings.vieneuBgmVolume = 0.24;
    }
    if (
      this.settings.vieneuVoiceSpeed === undefined ||
      !Number.isFinite(Number(this.settings.vieneuVoiceSpeed)) ||
      Number(this.settings.vieneuVoiceSpeed) <= 0
    ) {
      this.settings.vieneuVoiceSpeed = 1.0;
    } else {
      this.settings.vieneuVoiceSpeed =
        Math.round(Math.max(0.75, Math.min(1.5, Number(this.settings.vieneuVoiceSpeed))) * 100) /
        100;
    }
    if (!this.settings.vieneuSyncSource) {
      this.settings.vieneuSyncSource = "auto";
    }
    if (!this.settings.defaultQuality) {
      this.settings.defaultQuality = "2K";
    }
    if (!this.settings._migratedQuality2K) {
      this.settings.defaultQuality = "2K";
      this.settings._migratedQuality2K = true;
      this._saveJson(this.settingsFile, this.settings);
    }
    if (!this.settings.geminiModel) {
      this.settings.geminiModel = DEFAULT_GEMINI_MODEL;
    }
    if (!this.settings._migratedGeminiAuto241) {
      if (this.settings.geminiApiKey) {
        this.settings.geminiApiKey = normalizeGeminiApiKeyInput(this.settings.geminiApiKey);
      }
      if (
        !this.settings.geminiModel ||
        /^gemini-(?:1\.|2\.0|2\.5-flash$)/i.test(String(this.settings.geminiModel).trim())
      ) {
        this.settings.geminiModel = DEFAULT_GEMINI_MODEL;
      }
      this.settings._migratedGeminiAuto241 = true;
      this._saveJson(this.settingsFile, this.settings);
    }
    this.batchRows = this._loadJson(this.batchRowsFile, []);
    this.imageRows = this._loadJson(this.imageRowsFile, []);
    this.consistentStudio = this._loadJson(this.consistentStudioFile, {
      settings: {
        columns: 5,
        aspectRatio: "16:9",
        duration: "10s",
        quality: "2K",
        voice: "female_young",
        characterLockEnabled: true,
        voiceLockEnabled: true,
        characterVoiceNote: "",
        stylePreset: "cinematic_story",
        characterBible: "",
        filterStatus: "all",
      },
      masterAssets: {
        characters: [],
        backgrounds: [],
      },
      cards: [],
      chatHistory: [],
      lastMergedFilm: null,
    });

    if (!this.settings.apiKey) {
      this.settings.apiKey = "sk-muse-" + crypto.randomBytes(12).toString("hex");
      this._saveJson(this.settingsFile, this.settings);
    }

    let accountsChanged = false;
    const usedPorts = new Set();
    const seenFingerprints = new Set();
    const deduplicatedAccounts = [];

    for (let idx = 0; idx < this.accounts.length; idx += 1) {
      const acc = this.accounts[idx];
      if (!acc || typeof acc !== "object") {
        accountsChanged = true;
        continue;
      }
      if (Array.isArray(acc.cookies)) {
        for (const c of acc.cookies) {
          if (c && c.name) {
            const expectedDom = defaultCookieDomain(c.name, c.domain);
            if (c.domain !== expectedDom) {
              c.domain = expectedDom;
              accountsChanged = true;
            }
          }
        }
      }
      const computedFp = getCookieFingerprint(acc.cookies || []);
      if (acc.fingerprint !== computedFp) {
        acc.fingerprint = computedFp;
        accountsChanged = true;
      }
      if (seenFingerprints.has(computedFp)) {
        accountsChanged = true;
        continue;
      }
      seenFingerprints.add(computedFp);

      if (acc.cookie_expires === undefined) {
        acc.cookie_expires = getCookieExpires(acc.cookies || []);
        accountsChanged = true;
      }
      if (!acc.quota) {
        acc.quota = {};
      }
      // Recover accounts on startup if they have a valid hatch_sess cookie so restarting the tool never logs out valid accounts
      const hasSessCookie = (acc.cookies || []).some((c) => c && c.name === "hatch_sess" && c.value);
      if (acc.status === "invalid") {
        acc.status = hasSessCookie && !acc.confirmed_dead ? "live" : "die";
        accountsChanged = true;
      }
      if (acc.status === "die" && hasSessCookie && !acc.confirmed_dead) {
        acc.status = "live";
        acc.verified_live = true;
        acc.fail_count = 0;
        acc.last_error = "";
        accountsChanged = true;
      }
      // Heal accounts accidentally stamped with "DIRECT" by bulk login while US/CA Proxy Pool is enabled
      if (
        this.settings.useFreeProxyPool !== false &&
        acc.manual_direct !== true &&
        String(acc.proxy || "").trim().toUpperCase() === "DIRECT"
      ) {
        acc.proxy = "AUTO_US_CA";
        acc.proxy_info = null;
        if (
          acc.error_category === "video_refusal" ||
          /video_not_available|tạo video|chặn quốc gia|chặn tạo video/i.test(
            String(acc.last_error || "")
          )
        ) {
          acc.fail_count = 0;
          acc.last_error = "";
          acc.last_fail_at = 0;
          acc.error_category = "";
          acc.cooldown_until = 0;
          acc.video_refusal_cooldown_until = 0;
          acc.video_refusal_streak = 0;
        }
        accountsChanged = true;
      }
      let port = Number(acc.cdp_port || 0);
      if (!port || usedPorts.has(port)) {
        port = 9225 + deduplicatedAccounts.length;
        while (usedPorts.has(port)) port += 1;
        acc.cdp_port = port;
        accountsChanged = true;
      }
      usedPorts.add(port);
      deduplicatedAccounts.push(acc);
    }

    if (deduplicatedAccounts.length !== this.accounts.length) {
      this.accounts = deduplicatedAccounts;
      accountsChanged = true;
    }
    if (this._seedAndSyncAccountRealVideoCounts()) {
      accountsChanged = true;
    }
    if (accountsChanged) {
      this.saveAccounts();
    }

    let tasksChanged = false;
    for (const t of this.tasks) {
      if (t && t.status === "running") {
        t.status = "failed";
        t.error = "Đã hủy do khởi động lại ứng dụng";
        tasksChanged = true;
      }
    }
    if (this._pruneTasksInMemory(200)) {
      tasksChanged = true;
    }
    if (tasksChanged) {
      this.saveTasks();
    }
    if (!this.settings.uiDrafts || typeof this.settings.uiDrafts !== "object") {
      this.settings.uiDrafts = {};
    }
    this._reconcileLoginVaultOnStartup();
    this._pruneToLatestActiveMediaOnUpgrade236();
    this._reconcileBatchRowsWithCompletedTasks();
  }

  isMediaTombstoned(relOrUrl = "") {
    const key = normalizeMediaRelKey(relOrUrl);
    if (!key) return false;
    if (this._deletedMediaSet.has(key)) return true;
    const base = key.includes("/") ? key.split("/").pop() : key;
    if (base && this._deletedMediaSet.has(`base:${base}`)) return true;
    return false;
  }

  isRowDeleted(rowId = "") {
    const clean = String(rowId || "").trim().toLowerCase();
    return Boolean(clean && this._deletedRowIdSet.has(clean));
  }

  _saveDeletedMediaTombstones() {
    const arr = Array.from(this._deletedMediaSet).slice(-5000);
    this.deletedMediaTombstones = arr;
    this._deletedMediaSet = new Set(arr);
    this._saveJson(this.deletedMediaFile, arr);
  }

  _collectActiveReferencedMediaSet() {
    const refs = new Set();
    const addRef = (raw) => {
      const k = normalizeMediaRelKey(raw);
      if (k && !this.isMediaTombstoned(k)) refs.add(k);
    };
    for (const r of this.batchRows || []) {
      if (!r || this.isRowDeleted(r.id)) continue;
      addRef(r.filename);
      addRef(r.mediaUrl);
    }
    for (const r of this.imageRows || []) {
      if (!r || this.isRowDeleted(r.id)) continue;
      addRef(r.filename);
      addRef(r.mediaUrl);
    }
    const cs = this.getConsistentStudioState();
    for (const c of cs.cards || []) {
      if (!c || this.isRowDeleted(c.id)) continue;
      addRef(c.filename);
      addRef(c.mediaUrl);
    }
    if (cs.lastMergedFilm) {
      addRef(cs.lastMergedFilm.filename);
      addRef(cs.lastMergedFilm.mediaUrl);
    }
    return refs;
  }

  /**
   * Lists ONLY the active / latest media files that belong to the current workspace or were created
   * after `settings.mediaCutoffMs`, strictly excluding any deleted media tombstones.
   */
  listVisibleMediaItems() {
    const allDisk = listAllMediaFilesRecursive(this.mediaDir, 4);
    const cutoffMs = Number(this.settings?.mediaCutoffMs || 0);
    const activeRefs = this._collectActiveReferencedMediaSet();
    return allDisk.filter((item) => {
      const normKey = normalizeMediaRelKey(item.name);
      if (!normKey || this.isMediaTombstoned(normKey)) return false;
      if (activeRefs.has(normKey)) return true;
      if (cutoffMs > 0 && Number(item.mtimeMs || 0) < cutoffMs) {
        return false;
      }
      return true;
    });
  }

  /**
   * Advances `mediaCutoffMs` so superseded historical runs stop appearing in the tool's media view,
   * keeping ONLY the newest currently running / active batch on the tool.
   */
  advanceMediaCutoffForNewBatch({
    clearCompletedBatchRows = false,
    clearCompletedImageRows = false,
  } = {}) {
    let batchChanged = false;
    let imgChanged = false;
    if (clearCompletedBatchRows && Array.isArray(this.batchRows)) {
      const before = this.batchRows.length;
      this.batchRows = this.batchRows.filter((r) => r && r.status !== "done");
      if (this.batchRows.length !== before) {
        batchChanged = true;
      }
    }
    if (clearCompletedImageRows && Array.isArray(this.imageRows)) {
      const before = this.imageRows.length;
      this.imageRows = this.imageRows.filter((r) => r && r.status !== "done");
      if (this.imageRows.length !== before) {
        imgChanged = true;
      }
    }
    this.settings.mediaCutoffMs = Date.now() - 200;
    this._mediaCountCacheAt = 0;
    this._saveJson(this.settingsFile, this.settings);
    if (batchChanged) this.saveBatchRowsToDisk();
    if (imgChanged) this.saveImageRowsToDisk();
    return { ok: true, mediaCutoffMs: this.settings.mediaCutoffMs };
  }

  /**
   * Permanently hides/tombstones media files & row IDs inside the tool so deleted videos NEVER reappear anywhere on the tool
   * (across Batch Table, Consistent Studio, Image Studio, Media Library, Tasks, or restarts/upgrades),
   * while leaving the physical files in the user's computer folder (`mediaDir`) untouched by default (`deleteFromDisk = false`).
   */
  purgeMediaFiles(filenames = [], { rowIds = [], deleteFromDisk = false } = {}) {
    const targetRelKeys = new Set();
    const targetRowIds = new Set();

    for (const rid of Array.isArray(rowIds) ? rowIds : []) {
      const cleanId = String(rid || "").trim();
      if (!cleanId) continue;
      targetRowIds.add(cleanId);
      const lowerId = cleanId.toLowerCase();
      this._deletedRowIdSet.add(lowerId);
      this._deletedMediaSet.add(`row:${lowerId}`);
    }

    const registerMediaTarget = (rawName) => {
      const norm = normalizeMediaRelKey(rawName);
      if (!norm) return;
      targetRelKeys.add(norm);
      this._deletedMediaSet.add(norm);
      if (!norm.includes("/")) {
        this._deletedMediaSet.add(`base:${norm}`);
      }
      const resolved = resolveSafeMediaPath(this.mediaDir, rawName);
      if (resolved) {
        const resNorm = normalizeMediaRelKey(resolved.relPath);
        if (resNorm) {
          targetRelKeys.add(resNorm);
          this._deletedMediaSet.add(resNorm);
        }
      }
    };

    for (const fn of Array.isArray(filenames) ? filenames : []) {
      registerMediaTarget(fn);
    }

    // Also harvest filenames attached to any deleted rowIds before removing those rows
    const matchesTargetRowOrMedia = (item) => {
      if (!item) return false;
      if (item.id && targetRowIds.has(String(item.id))) return true;
      const fnKey = normalizeMediaRelKey(item.filename || item.mediaUrl || "");
      return Boolean(fnKey && targetRelKeys.has(fnKey));
    };

    for (const list of [
      this.batchRows || [],
      this.imageRows || [],
      this.getConsistentStudioState().cards || [],
    ]) {
      for (const it of list) {
        if (it && it.id && targetRowIds.has(String(it.id))) {
          if (it.filename) registerMediaTarget(it.filename);
          if (it.mediaUrl) registerMediaTarget(it.mediaUrl);
        }
      }
    }

    let unlinkedCount = 0;
    if (deleteFromDisk === true) {
      for (const relKey of targetRelKeys) {
        const resolved = resolveSafeMediaPath(this.mediaDir, relKey);
        if (resolved && fs.existsSync(resolved.fullPath)) {
          try {
            fs.unlinkSync(resolved.fullPath);
            unlinkedCount += 1;
            let parentDir = path.dirname(resolved.fullPath);
            for (let depth = 0; depth < 2; depth += 1) {
              if (
                path.resolve(parentDir) !== path.resolve(this.mediaDir) &&
                fs.existsSync(parentDir) &&
                fs.readdirSync(parentDir).length === 0
              ) {
                fs.rmdirSync(parentDir);
                parentDir = path.dirname(parentDir);
              } else {
                break;
              }
            }
          } catch (_e) {
            // ignore locked file; tombstone still hides it permanently from the tool
          }
        }
      }
    }

    let removedRowsCount = 0;
    if (Array.isArray(this.batchRows) && this.batchRows.length > 0) {
      const before = this.batchRows.length;
      this.batchRows = this.batchRows.filter((r) => !matchesTargetRowOrMedia(r));
      if (this.batchRows.length !== before) {
        removedRowsCount += before - this.batchRows.length;
        this.saveBatchRowsToDisk();
      }
    }

    if (Array.isArray(this.imageRows) && this.imageRows.length > 0) {
      const before = this.imageRows.length;
      this.imageRows = this.imageRows.filter((r) => !matchesTargetRowOrMedia(r));
      if (this.imageRows.length !== before) {
        removedRowsCount += before - this.imageRows.length;
        this.saveImageRowsToDisk();
      }
    }

    const csState = this.getConsistentStudioState();
    let csChanged = false;
    if (Array.isArray(csState.cards) && csState.cards.length > 0) {
      const before = csState.cards.length;
      csState.cards = csState.cards.filter((c) => !matchesTargetRowOrMedia(c));
      if (csState.cards.length !== before) {
        removedRowsCount += before - csState.cards.length;
        csChanged = true;
      }
    }
    if (csState.lastMergedFilm) {
      const filmKey = normalizeMediaRelKey(
        csState.lastMergedFilm.filename || csState.lastMergedFilm.mediaUrl || ""
      );
      if (filmKey && targetRelKeys.has(filmKey)) {
        csState.lastMergedFilm = null;
        csChanged = true;
      }
    }
    if (csChanged) {
      this.saveConsistentStudioToDisk();
    }

    // Purge matching tasks from tasks.json so completed-task reconciliation never resurrects deleted media
    if (Array.isArray(this.tasks) && this.tasks.length > 0) {
      const beforeTasks = this.tasks.length;
      this.tasks = this.tasks.filter((t) => {
        if (!t) return false;
        if (t.row_id && targetRowIds.has(String(t.row_id))) return false;
        const vidObj = t.result?.video || t.result || {};
        const tKey = normalizeMediaRelKey(vidObj.filename || vidObj.url || "");
        if (tKey && targetRelKeys.has(tKey)) return false;
        return true;
      });
      if (this.tasks.length !== beforeTasks) {
        this.saveTasks();
      }
    }

    if (!hasMeaningfulBatchRows(this.batchRows)) {
      this.settings.userClearedBatchAt = Date.now();
      this.settings.mediaCutoffMs = Date.now();
      this._saveJson(this.settingsFile, this.settings);
    }
    this._saveDeletedMediaTombstones();
    this._mediaCountCacheAt = 0;

    return {
      ok: true,
      deletedCount: Math.max(unlinkedCount, targetRelKeys.size),
      unlinkedCount,
      removedRowsCount,
    };
  }

  /**
   * Removes completed rows/cards whose underlying video/image file was manually deleted by the user
   * directly inside their computer's file explorer (`mediaDir`).
   */
  pruneRowsWithMissingDiskMedia({ excludeRowIds = null } = {}) {
    const missingRowIds = [];
    const missingCardIds = [];
    let batchChanged = false;
    let imgChanged = false;
    let csChanged = false;

    const isLocalDiskMediaMissing = (item) => {
      if (!item || item.status !== "done" || (!item.filename && !item.mediaUrl)) return false;
      if (excludeRowIds && item.id && excludeRowIds.has(String(item.id))) return false;
      const rawUrl = String(item.mediaUrl || "").trim();
      const rawFn = String(item.filename || "").trim();
      if (rawUrl.startsWith("data:")) return false;
      if (/^https?:\/\//i.test(rawUrl) && !/\/(?:v1|admin)\/media\//i.test(rawUrl) && !rawFn) {
        return false;
      }
      const targetRef = rawFn || rawUrl;
      if (!targetRef) return false;
      const resolved = resolveSafeMediaPath(this.mediaDir, targetRef);
      return !resolved || !fs.existsSync(resolved.fullPath);
    };

    if (Array.isArray(this.batchRows) && this.batchRows.length > 0) {
      const hadMeaningfulBefore = hasMeaningfulBatchRows(this.batchRows);
      const kept = [];
      for (const r of this.batchRows) {
        if (isLocalDiskMediaMissing(r)) {
          if (r.id) missingRowIds.push(String(r.id));
          batchChanged = true;
        } else {
          kept.push(r);
        }
      }
      if (batchChanged) {
        this.batchRows = kept;
        this.saveBatchRowsToDisk();
        if (hadMeaningfulBefore && !hasMeaningfulBatchRows(this.batchRows)) {
          this.settings.userClearedBatchAt = Date.now();
          this._saveJson(this.settingsFile, this.settings);
        }
      }
    }

    if (Array.isArray(this.imageRows) && this.imageRows.length > 0) {
      const keptImg = [];
      for (const r of this.imageRows) {
        if (isLocalDiskMediaMissing(r)) {
          if (r.id) missingRowIds.push(String(r.id));
          imgChanged = true;
        } else {
          keptImg.push(r);
        }
      }
      if (imgChanged) {
        this.imageRows = keptImg;
        this.saveImageRowsToDisk();
      }
    }

    const csState = this.getConsistentStudioState();
    if (Array.isArray(csState.cards) && csState.cards.length > 0) {
      for (const c of csState.cards) {
        if (isLocalDiskMediaMissing(c)) {
          if (c.id) missingCardIds.push(String(c.id));
          c.mediaUrl = "";
          c.filename = "";
          c.status = "idle";
          c.progressPct = 0;
          c.progressText = "";
          csChanged = true;
        }
      }
    }
    if (
      csState.lastMergedFilm &&
      isLocalDiskMediaMissing({ status: "done", ...csState.lastMergedFilm })
    ) {
      csState.lastMergedFilm = null;
      csChanged = true;
    }
    if (csChanged) {
      this.saveConsistentStudioToDisk();
    }
    if (batchChanged || imgChanged || csChanged) {
      this._mediaCountCacheAt = 0;
    }

    return {
      missingRowIds,
      missingCardIds,
      changed: batchChanged || imgChanged || csChanged,
    };
  }

  /**
   * One-time upgrade cleanup for pre-v2.3.6 machines so old accumulated historical runs & auto-recovered
   * orphan dumps no longer flood the tool — keeping ONLY pending work + the single newest completed batch.
   */
  _pruneToLatestActiveMediaOnUpgrade236() {
    if (this.settings._migratedLatestOnly236) return;
    if (!this._hadExistingSettingsFileOnStartup) {
      this.settings._migratedLatestOnly236 = true;
      this._saveJson(this.settingsFile, this.settings);
      return;
    }

    const filterRowsToNewestCompletedBatch = (rows = []) => {
      if (!Array.isArray(rows) || !rows.length) return [];
      const pending = [];
      const validDone = [];
      for (const r of rows) {
        if (!r || this.isRowDeleted(r.id)) continue;
        if (r.status !== "done" && !r.mediaUrl) {
          pending.push(r);
          continue;
        }
        const key = r.filename || r.mediaUrl || "";
        if (!key || this.isMediaTombstoned(key)) continue;
        const resolved = resolveSafeMediaPath(this.mediaDir, key);
        if (!resolved || !fs.existsSync(resolved.fullPath)) continue;
        let mtimeMs = 0;
        try {
          mtimeMs = fs.statSync(resolved.fullPath).mtimeMs || 0;
        } catch (_e) {}
        const folderRel = resolved.relPath.includes("/")
          ? resolved.relPath.slice(0, resolved.relPath.lastIndexOf("/"))
          : String(r.runFolder || "");
        const stampMs = Math.max(Number(r._serverCompletedAt || 0), mtimeMs);
        validDone.push({
          row: r,
          isRecovered: /^recovered_vid_/i.test(String(r.id || "")),
          folderRel,
          stampMs,
        });
      }

      if (!validDone.length) return pending;

      // Drop artificial recovered_vid_* dumps if real user rows exist
      const hasRealDone = validDone.some((d) => !d.isRecovered);
      const candidates = hasRealDone ? validDone.filter((d) => !d.isRecovered) : validDone;

      let newest = candidates[0];
      for (const c of candidates) {
        if (c.stampMs > newest.stampMs) newest = c;
      }

      const keptDone = newest.folderRel
        ? candidates.filter((c) => c.folderRel === newest.folderRel).map((c) => c.row)
        : candidates
            .filter((c) => c.stampMs >= newest.stampMs - 20 * 60 * 1000)
            .map((c) => c.row);

      return [...keptDone, ...pending];
    };

    this.batchRows = filterRowsToNewestCompletedBatch(this.batchRows);
    this.imageRows = filterRowsToNewestCompletedBatch(this.imageRows);
    this.settings.mediaCutoffMs = Date.now();
    this.settings._migratedLatestOnly236 = true;
    this._mediaCountCacheAt = 0;
    this.saveBatchRowsToDisk();
    this.saveImageRowsToDisk();
    this._saveJson(this.settingsFile, this.settings);
  }

  allocateNextCdpPort(basePort = 9225, reservedPorts = null) {
    const used = new Set(
      this.accounts.map((a) => Number(a.cdp_port || 0)).filter((p) => p > 0)
    );
    if (reservedPorts) {
      for (const p of reservedPorts) {
        if (Number(p) > 0) used.add(Number(p));
      }
    }
    let port = Number(basePort || 9225);
    while (used.has(port)) {
      port += 1;
    }
    return port;
  }

  _nextAutoAccountName() {
    let idx = 1;
    const names = new Set(this.accounts.map((a) => String(a.name || "").trim()));
    while (names.has(`Ních Muse #${idx}`)) {
      idx += 1;
    }
    return `Ních Muse #${idx}`;
  }

  _cleanupOrphanTmpFiles() {
    try {
      const names = fs.readdirSync(this.dataDir);
      for (const name of names) {
        if (/\.tmp$/i.test(name)) {
          try {
            fs.unlinkSync(path.join(this.dataDir, name));
          } catch (_e) {
            // ignore
          }
        }
      }
    } catch (_err) {
      // ignore
    }
  }

  _reconcileBatchRowsWithCompletedTasks() {
    const csState = this.getConsistentStudioState();
    let csCards = Array.isArray(csState.cards) ? csState.cards : [];
    let reconciledRows = false;
    let reconciledCards = false;

    // 0. Strip any deleted / tombstoned rows or cards immediately
    if (Array.isArray(this.batchRows) && this.batchRows.length > 0) {
      const filteredRows = this.batchRows.filter((r) => {
        if (!r || this.isRowDeleted(r.id)) return false;
        if ((r.filename || r.mediaUrl) && this.isMediaTombstoned(r.filename || r.mediaUrl)) {
          return false;
        }
        return true;
      });
      if (filteredRows.length !== this.batchRows.length) {
        this.batchRows = filteredRows;
        reconciledRows = true;
      }
    }
    if (csCards.length > 0) {
      const filteredCards = csCards.filter((c) => {
        if (!c || this.isRowDeleted(c.id)) return false;
        if ((c.filename || c.mediaUrl) && this.isMediaTombstoned(c.filename || c.mediaUrl)) {
          return false;
        }
        return true;
      });
      if (filteredCards.length !== csCards.length) {
        csState.cards = filteredCards;
        csCards = filteredCards;
        reconciledCards = true;
      }
    }

    const rowById = new Map();
    for (const r of this.batchRows || []) {
      if (r && r.id) rowById.set(String(r.id), r);
    }
    const cardById = new Map();
    for (const c of csCards) {
      if (c && c.id) cardById.set(String(c.id), c);
    }

    // 1. Reconcile existing rows/cards with succeeded tasks in tasks.json (skipping deleted/tombstoned items)
    if (Array.isArray(this.tasks)) {
      for (const t of this.tasks) {
        if (!t || t.status !== "succeeded" || !t.row_id) continue;
        if (this.isRowDeleted(t.row_id)) continue;
        const vidObj = t.result?.video || t.result || {};
        const rawFilename = String(vidObj.filename || "").trim();
        const rawUrl = String(vidObj.url || "").trim();
        if (!rawFilename && !rawUrl) continue;
        if (this.isMediaTombstoned(rawFilename || rawUrl)) continue;
        const resolved = resolveSafeMediaPath(this.mediaDir, rawFilename || rawUrl);
        if (!resolved || this.isMediaTombstoned(resolved.relPath)) continue;
        const finalRelName = resolved.relPath;
        const finalUrl = buildMediaUrlFromRelPath(finalRelName);

        const row = rowById.get(String(t.row_id));
        if (row && !(row.status === "done" && row.mediaUrl)) {
          row.status = "done";
          row.filename = finalRelName;
          row.mediaUrl = finalUrl;
          row.progressPct = 100;
          row.progressText = row.progressText || "Hoàn tất 100%";
          row.error = "";
          reconciledRows = true;
        }

        const card = cardById.get(String(t.row_id));
        if (card && !(card.status === "done" && card.mediaUrl)) {
          card.status = "done";
          card.filename = finalRelName;
          card.mediaUrl = finalUrl;
          card.progressPct = 100;
          card.progressText = "Hoàn thành";
          card.error = "";
          reconciledCards = true;
        }
      }
    }

    // 2. Verify existing done rows have valid resolved mediaUrl (e.g. if moved into date/run subfolder or NFC normalized)
    for (const r of this.batchRows || []) {
      if (!r || (!r.filename && !r.mediaUrl)) continue;
      const resolved = resolveSafeMediaPath(this.mediaDir, r.filename || r.mediaUrl);
      if (resolved && !this.isMediaTombstoned(resolved.relPath)) {
        const expectedUrl = buildMediaUrlFromRelPath(resolved.relPath);
        const baseCurrent = String(r.mediaUrl || "").split("?")[0];
        const queryPart = String(r.mediaUrl || "").includes("?")
          ? `?${String(r.mediaUrl).split("?").slice(1).join("?")}`
          : "";
        if (r.filename !== resolved.relPath || baseCurrent !== expectedUrl || r.status !== "done") {
          r.filename = resolved.relPath;
          r.mediaUrl = `${expectedUrl}${queryPart}`;
          r.status = "done";
          r.progressPct = 100;
          r.progressText = r.progressText || "Hoàn tất 100%";
          reconciledRows = true;
        }
      }
    }

    // 2b. Remove any completed rows/cards whose physical file was manually deleted by the user in their OS file explorer
    this.pruneRowsWithMissingDiskMedia();

    // 3. Missing-file recovery ONLY when batch-rows.json did NOT exist at all on disk AND user has never deleted/cleared rows,
    //    and ONLY recover videos from the single most recent run folder (NEVER dump old historical runs back onto the tool!).
    if (
      !this._hadExistingBatchRowsFileOnStartup &&
      !this.settings?.userClearedBatchAt &&
      this._deletedMediaSet.size === 0 &&
      !hasMeaningfulBatchRows(this.batchRows)
    ) {
      const cutoffMs = Number(this.settings?.mediaCutoffMs || 0);
      const diskMedia = listAllMediaFilesRecursive(this.mediaDir, 4).filter(
        (m) =>
          m.type === "video" &&
          !this.isMediaTombstoned(m.name) &&
          (cutoffMs <= 0 || Number(m.mtimeMs || 0) >= cutoffMs) &&
          !/^00\s*-\s*Phim\s+Đồng\s+Nhất/i.test(m.basename) &&
          !/^film_consistent_/i.test(m.basename)
      );
      const referencedInCs = new Set(
        csCards
          .map((c) => String(c?.filename || "").trim().toLowerCase())
          .filter(Boolean)
      );
      let orphanVideos = diskMedia
        .filter((m) => !referencedInCs.has(m.name.toLowerCase()) && !referencedInCs.has(m.basename.toLowerCase()))
        .sort((a, b) => a.mtimeMs - b.mtimeMs);

      if (orphanVideos.length > 0) {
        const newestVid = orphanVideos[orphanVideos.length - 1];
        if (newestVid.folderRel) {
          orphanVideos = orphanVideos.filter((v) => v.folderRel === newestVid.folderRel);
        } else {
          orphanVideos = orphanVideos.filter((v) => v.mtimeMs >= newestVid.mtimeMs - 20 * 60 * 1000);
        }
        this.batchRows = orphanVideos.map((vid, idx) => {
          const desc = describeMediaFileInVietnamese(vid.basename, idx + 1, orphanVideos.length);
          return {
            id: `recovered_vid_${idx + 1}_${Math.round(vid.mtimeMs)}`,
            streamIndex: idx + 1,
            streamLabel: `Luồng #${idx + 1}`,
            mode: "video",
            prompt: desc.displayTitleVi,
            aspectRatio: "9:16",
            duration: "30s",
            quality: "2K",
            voice: "female_young",
            selected: true,
            status: "done",
            progressPct: 100,
            progressText: "Hoàn tất 100%",
            filename: vid.name,
            mediaUrl: buildMediaUrlFromRelPath(vid.name),
            productTitle: desc.displayTitleVi,
            runFolder: vid.folderRel || "",
            error: "",
            _serverCompletedAt: Date.now(),
          };
        });
        reconciledRows = true;
      }
    }

    if (reconciledRows) {
      this.saveBatchRowsToDisk();
    }
    if (reconciledCards) {
      this.saveConsistentStudioToDisk();
    }
  }

  _loadJson(filePath, fallback) {
    const primary = tryParseJsonFileSafe(filePath);
    const bakPath = `${filePath}.bak`;
    if (primary.ok) {
      if (!fs.existsSync(bakPath) && primary.raw) {
        try {
          writeFileAtomicWithFsync(bakPath, primary.raw);
        } catch (_e) {
          // ignore
        }
      }
      return primary.value;
    }

    // Power-loss / crash recovery: if primary file was truncated or corrupted mid-write, restore from .bak!
    const backup = tryParseJsonFileSafe(bakPath);
    if (backup.ok) {
      try {
        writeFileAtomicWithFsync(filePath, JSON.stringify(backup.value, null, 2));
      } catch (_e) {
        // ignore
      }
      return backup.value;
    }
    return fallback;
  }

  _saveJson(filePath, data) {
    try {
      // Use compact JSON for large row/account tables so serialization & disk I/O stay <2ms on Electron Main Process
      const isCompactCollection =
        Array.isArray(data) || /consistent-studio\.json$/i.test(String(filePath || ""));
      const payload = isCompactCollection
        ? JSON.stringify(data)
        : JSON.stringify(data, null, 2);
      const bakPath = `${filePath}.bak`;
      writeFileAtomicFast(filePath, payload);
      if (payload.length > 65536 && fs.existsSync(bakPath)) {
        scheduleAsyncBackupWrite(bakPath, payload);
      } else {
        writeFileAtomicFast(bakPath, payload);
      }
    } catch (_err) {
      try {
        fs.mkdirSync(path.dirname(filePath), { recursive: true });
        fs.writeFileSync(filePath, JSON.stringify(data), "utf-8");
      } catch (_err2) {
        // ignore
      }
    }
  }

  saveAccounts() {
    this._saveJson(this.accountsFile, this.accounts);
  }

  _pruneTasksInMemory(maxFinished = 200) {
    if (!Array.isArray(this.tasks)) {
      this.tasks = [];
      return true;
    }
    let changed = false;
    const running = [];
    const finished = [];
    for (const t of this.tasks) {
      if (!t || typeof t !== "object") {
        changed = true;
        continue;
      }
      if (t.prompt && t.prompt.length > 500) {
        t.prompt = t.prompt.slice(0, 500);
        changed = true;
      }
      if (t.result && typeof t.result === "object") {
        const hasHeavy =
          t.result.b64_json ||
          t.result.b64 ||
          t.result.dataUrl ||
          t.result.serverFrames ||
          (typeof t.result.text === "string" && t.result.text.length > 600) ||
          (Array.isArray(t.result.images) && t.result.images.some((im) => im && (im.b64_json || im.b64)));
        if (hasHeavy) {
          t.result = slimTaskResultForDisk(t.result);
          changed = true;
        }
      }
      if (t.status === "running") {
        running.push(t);
      } else {
        finished.push(t);
      }
    }
    if (finished.length > maxFinished) {
      const keptFinished = finished.slice(-maxFinished);
      this.tasks = [...keptFinished, ...running];
      return true;
    }
    if (changed) {
      this.tasks = [...finished, ...running];
    }
    return changed;
  }

  saveTasks() {
    this._pruneTasksInMemory(200);
    const snapshot = this.tasks.slice(-220);
    try {
      fs.mkdirSync(path.dirname(this.tasksFile), { recursive: true });
      const tmp = `${this.tasksFile}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(snapshot), "utf-8");
      try {
        fs.renameSync(tmp, this.tasksFile);
      } catch (_renErr) {
        fs.copyFileSync(tmp, this.tasksFile);
        try {
          fs.unlinkSync(tmp);
        } catch (_e) {
          // ignore
        }
      }
    } catch (_err) {
      // ignore transient task log write error
    }
  }

  saveSettings(partial = {}) {
    const nextPartial = { ...partial };
    if (nextPartial.geminiApiKey !== undefined) {
      const rawK = String(nextPartial.geminiApiKey || "").trim();
      nextPartial.geminiApiKey = rawK ? normalizeGeminiApiKeyInput(rawK) : "";
    }
    if (nextPartial.geminiModel !== undefined) {
      nextPartial.geminiModel = normalizeGeminiModelId(nextPartial.geminiModel);
    }
    if (nextPartial.vieneuVoiceSpeed !== undefined) {
      const sp = Number(nextPartial.vieneuVoiceSpeed);
      nextPartial.vieneuVoiceSpeed =
        Number.isFinite(sp) && sp > 0
          ? Math.round(Math.max(0.75, Math.min(1.5, sp)) * 100) / 100
          : 1.0;
    }
    if (nextPartial.uiDrafts && typeof nextPartial.uiDrafts === "object") {
      nextPartial.uiDrafts = {
        ...(this.settings?.uiDrafts && typeof this.settings.uiDrafts === "object"
          ? this.settings.uiDrafts
          : {}),
        ...nextPartial.uiDrafts,
      };
    }
    this.settings = { ...this.settings, ...nextPartial };
    this._saveJson(this.settingsFile, this.settings);
    return this.settings;
  }

  saveUiDrafts(partialDrafts = {}) {
    if (!partialDrafts || typeof partialDrafts !== "object") {
      return this.getUiDrafts();
    }
    const current =
      this.settings?.uiDrafts && typeof this.settings.uiDrafts === "object"
        ? this.settings.uiDrafts
        : {};
    this.settings = {
      ...this.settings,
      uiDrafts: {
        ...current,
        ...partialDrafts,
        updatedAt: Date.now(),
      },
    };
    this._saveJson(this.settingsFile, this.settings);
    if (
      typeof partialDrafts.bulkLoginLines === "string" &&
      partialDrafts.bulkLoginLines.trim()
    ) {
      this._harvestBulkLoginLinesToVault(
        partialDrafts.bulkLoginLines,
        partialDrafts.bulkLoginSharedMailUrl || this.settings.uiDrafts?.bulkLoginSharedMailUrl || ""
      );
    }
    return this.settings.uiDrafts;
  }

  getUiDrafts() {
    return this.settings?.uiDrafts && typeof this.settings.uiDrafts === "object"
      ? this.settings.uiDrafts
      : {};
  }

  _slimImageRefItemForDisk(img, isRowDone = false) {
    if (!img || typeof img !== "object") return null;
    const out = {
      name: img.name || "",
      mime: img.mime || "image/png",
      role: img.role || "",
      linkedFilename: img.linkedFilename || undefined,
    };
    let b64 = String(img.b64 || "");
    if (!b64 && typeof img.dataUrl === "string" && img.dataUrl.startsWith("data:")) {
      const commaIdx = img.dataUrl.indexOf(",");
      if (commaIdx > 0) b64 = img.dataUrl.slice(commaIdx + 1);
    }
    // Never store both b64 and dataUrl (cuts disk JSON size by 50%);
    // if row already completed and b64 is huge (>450KB), drop bulky base64 so 100+ rows never overflow JSON!
    if (b64 && (!isRowDone || b64.length <= 450000)) {
      out.b64 = b64;
    }
    return out;
  }

  _slimBatchRowForDisk(row) {
    if (!row || typeof row !== "object") return row;
    const isDone = row.status === "done" && Boolean(row.mediaUrl);
    const slimArr = (arr) =>
      Array.isArray(arr)
        ? arr.map((x) => this._slimImageRefItemForDisk(x, isDone)).filter(Boolean)
        : [];
    const copy = {
      ...row,
      cloneSourceFrames: isDone ? [] : Array.isArray(row.cloneSourceFrames) ? row.cloneSourceFrames.slice(0, 8).map((x) => this._slimImageRefItemForDisk(x, false)).filter(Boolean) : [],
      productImages: slimArr(row.productImages),
      characterImages: slimArr(row.characterImages),
      backgroundImages: slimArr(row.backgroundImages),
      productImage: row.productImage ? this._slimImageRefItemForDisk(row.productImage, isDone) : null,
      characterImage: row.characterImage ? this._slimImageRefItemForDisk(row.characterImage, isDone) : null,
      backgroundImage: row.backgroundImage ? this._slimImageRefItemForDisk(row.backgroundImage, isDone) : null,
      referenceImage: row.referenceImage ? this._slimImageRefItemForDisk(row.referenceImage, isDone) : null,
    };
    delete copy._explicitReset;
    return copy;
  }

  saveBatchRows(rows) {
    if (Array.isArray(rows)) {
      const hadDoneBefore = (this.batchRows || []).some((r) => r && r.status === "done");
      const prevById = new Map();
      for (const oldRow of this.batchRows || []) {
        if (oldRow && oldRow.id) {
          prevById.set(String(oldRow.id), oldRow);
        }
      }
      const now = Date.now();
      this.batchRows = rows.map((incoming) => {
        if (!incoming || !incoming.id) return this._slimBatchRowForDisk(incoming);
        const prev = prevById.get(String(incoming.id));
        // Permanently protect server-completed videos against stale in-flight or beforeunload client snapshots
        // unless the user explicitly clicked re-run (_explicitReset === true)
        if (
          prev &&
          prev.status === "done" &&
          prev.mediaUrl &&
          !incoming.mediaUrl &&
          incoming.status !== "done" &&
          incoming._explicitReset !== true
        ) {
          return this._slimBatchRowForDisk({
            ...incoming,
            status: "done",
            mediaUrl: prev.mediaUrl,
            filename: prev.filename || incoming.filename || "",
            runFolder: prev.runFolder || incoming.runFolder || "",
            accountName: prev.accountName || incoming.accountName || "",
            productTitle: prev.productTitle || incoming.productTitle || "",
            progressPct: 100,
            progressText: prev.progressText || "Hoàn tất 100%",
            audioMuxedWithSource: Boolean(prev.audioMuxedWithSource),
            vieneuVoiceDubbed: Boolean(prev.vieneuVoiceDubbed),
            vieneuVoiceLabel: prev.vieneuVoiceLabel || "",
            subtitled: Boolean(prev.subtitled),
            error: "",
            _serverCompletedAt: prev._serverCompletedAt || now,
          });
        }
        // Also protect server-cloned prompt if client snapshot still carries placeholder "⏳ Đang tải ngầm"
        if (
          prev &&
          prev.prompt &&
          !/^⏳\s*Đang tải ngầm/i.test(String(prev.prompt).trim()) &&
          /^⏳\s*Đang tải ngầm/i.test(String(incoming.prompt || "").trim()) &&
          Number(prev._serverClonedAt || 0) > 0 &&
          now - Number(prev._serverClonedAt || 0) < 300000
        ) {
          return this._slimBatchRowForDisk({
            ...incoming,
            prompt: prev.prompt,
            customLinePrompt: true,
            _serverClonedAt: prev._serverClonedAt,
          });
        }
        return this._slimBatchRowForDisk(incoming);
      });
      const hasDoneNow = this.batchRows.some((r) => r && r.status === "done");
      if (hadDoneBefore && !hasDoneNow) {
        this.settings.userClearedBatchAt = Date.now();
        this.settings.mediaCutoffMs = Date.now() - 150;
        this._saveJson(this.settingsFile, this.settings);
      }
      this._mediaCountCacheAt = 0;
      this.saveBatchRowsToDisk();
    }
    return this.batchRows;
  }

  patchBatchRowById(rowId, patch = {}, options = {}) {
    const cleanId = String(rowId || "").trim();
    if (!cleanId || !Array.isArray(this.batchRows) || !this.batchRows.length) {
      return null;
    }
    const idx = this.batchRows.findIndex((r) => r && String(r.id) === cleanId);
    if (idx < 0) return null;
    const prev = this.batchRows[idx];
    const filteredPatch = {};
    for (const [k, v] of Object.entries(patch || {})) {
      if (v !== undefined) filteredPatch[k] = v;
    }
    const updated = {
      ...prev,
      ...filteredPatch,
    };
    if (options.clearCompletionLock) {
      delete updated._serverCompletedAt;
    } else if (updated.status === "done" && updated.mediaUrl) {
      updated._serverCompletedAt = Date.now();
    }
    if (options.markClonedPrompt) {
      updated._serverClonedAt = Date.now();
    }
    this.batchRows[idx] = updated;
    this.saveBatchRowsToDisk();
    return updated;
  }

  saveBatchRowsToDisk() {
    this._saveJson(this.batchRowsFile, this.batchRows);
  }

  saveImageRows(rows) {
    if (Array.isArray(rows)) {
      const prevById = new Map();
      for (const oldRow of this.imageRows || []) {
        if (oldRow && oldRow.id) {
          prevById.set(String(oldRow.id), oldRow);
        }
      }
      const now = Date.now();
      this.imageRows = rows.map((incoming) => {
        if (!incoming || !incoming.id) return incoming;
        const prev = prevById.get(String(incoming.id));
        if (
          prev &&
          prev.status === "done" &&
          prev.mediaUrl &&
          !incoming.mediaUrl &&
          incoming.status !== "done" &&
          incoming._explicitReset !== true
        ) {
          return {
            ...incoming,
            status: "done",
            mediaUrl: prev.mediaUrl,
            filename: prev.filename || incoming.filename || "",
            accountName: prev.accountName || incoming.accountName || "",
            productTitle: prev.productTitle || incoming.productTitle || "",
            progressPct: 100,
            progressText: prev.progressText || "Hoàn tất 100%",
            error: "",
            _serverCompletedAt: prev._serverCompletedAt,
          };
        }
        return incoming;
      });
      this.saveImageRowsToDisk();
    }
    return this.imageRows;
  }

  patchImageRowById(rowId, patch = {}, options = {}) {
    const cleanId = String(rowId || "").trim();
    if (!cleanId || !Array.isArray(this.imageRows) || !this.imageRows.length) {
      return null;
    }
    const idx = this.imageRows.findIndex((r) => r && String(r.id) === cleanId);
    if (idx < 0) return null;
    const prev = this.imageRows[idx];
    const filteredPatch = {};
    for (const [k, v] of Object.entries(patch || {})) {
      if (v !== undefined) filteredPatch[k] = v;
    }
    const updated = {
      ...prev,
      ...filteredPatch,
    };
    if (options.clearCompletionLock) {
      delete updated._serverCompletedAt;
    } else if (updated.status === "done" && updated.mediaUrl) {
      updated._serverCompletedAt = Date.now();
    }
    this.imageRows[idx] = updated;
    this.saveImageRowsToDisk();
    return updated;
  }

  saveImageRowsToDisk() {
    this._saveJson(this.imageRowsFile, this.imageRows);
  }

  getImageRows() {
    return this.imageRows;
  }

  getConsistentStudioState() {
    if (!this.consistentStudio || typeof this.consistentStudio !== "object") {
      this.consistentStudio = {
        settings: {
          columns: 5,
          aspectRatio: "16:9",
          duration: "10s",
          quality: "2K",
          voice: "female_young",
          characterLockEnabled: true,
          voiceLockEnabled: true,
          characterVoiceNote: "",
          stylePreset: "cinematic_story",
          characterBible: "",
          filterStatus: "all",
        },
        masterAssets: { characters: [], backgrounds: [] },
        cards: [],
        chatHistory: [],
        lastMergedFilm: null,
      };
    }
    return this.consistentStudio;
  }

  saveConsistentStudioState(payload = {}) {
    const prev = this.getConsistentStudioState();
    const prevById = new Map();
    for (const oldCard of prev.cards || []) {
      if (oldCard && oldCard.id) {
        prevById.set(String(oldCard.id), oldCard);
      }
    }
    const now = Date.now();
    const nextCards = Array.isArray(payload.cards)
      ? payload.cards.map((incoming) => {
          if (!incoming || !incoming.id) return incoming;
          const oldCard = prevById.get(String(incoming.id));
          if (
            oldCard &&
            oldCard.status === "done" &&
            oldCard.mediaUrl &&
            !incoming.mediaUrl &&
            incoming.status !== "done" &&
            incoming._explicitReset !== true
          ) {
            return {
              ...incoming,
              status: "done",
              mediaUrl: oldCard.mediaUrl,
              filename: oldCard.filename || incoming.filename || "",
              accountName: oldCard.accountName || incoming.accountName || "",
              progressPct: 100,
              progressText: oldCard.progressText || "Hoàn thành",
              error: "",
              _serverCompletedAt: oldCard._serverCompletedAt,
            };
          }
          return incoming;
        })
      : prev.cards || [];

    this.consistentStudio = {
      settings:
        payload.settings && typeof payload.settings === "object"
          ? { ...(prev.settings || {}), ...payload.settings }
          : prev.settings || {},
      masterAssets:
        payload.masterAssets && typeof payload.masterAssets === "object"
          ? {
              characters: Array.isArray(payload.masterAssets.characters)
                ? payload.masterAssets.characters.slice(0, 24)
                : prev.masterAssets?.characters || [],
              backgrounds: Array.isArray(payload.masterAssets.backgrounds)
                ? payload.masterAssets.backgrounds.slice(0, 12)
                : prev.masterAssets?.backgrounds || [],
            }
          : prev.masterAssets || { characters: [], backgrounds: [] },
      cards: nextCards,
      chatHistory: Array.isArray(payload.chatHistory)
        ? payload.chatHistory.slice(-40)
        : prev.chatHistory || [],
      lastMergedFilm:
        payload.lastMergedFilm !== undefined ? payload.lastMergedFilm : prev.lastMergedFilm || null,
    };
    this.saveConsistentStudioToDisk();
    return this.consistentStudio;
  }

  patchConsistentCardById(cardId, patch = {}, options = {}) {
    const cleanId = String(cardId || "").trim();
    const state = this.getConsistentStudioState();
    if (!cleanId || !Array.isArray(state.cards) || !state.cards.length) {
      return null;
    }
    const idx = state.cards.findIndex((c) => c && String(c.id) === cleanId);
    if (idx < 0) return null;
    const prev = state.cards[idx];
    const filteredPatch = {};
    for (const [k, v] of Object.entries(patch || {})) {
      if (v !== undefined) filteredPatch[k] = v;
    }
    const updated = {
      ...prev,
      ...filteredPatch,
    };
    if (options.clearCompletionLock) {
      delete updated._serverCompletedAt;
    } else if (updated.status === "done" && updated.mediaUrl) {
      updated._serverCompletedAt = Date.now();
    }
    state.cards[idx] = updated;
    this.saveConsistentStudioToDisk();
    return updated;
  }

  saveConsistentStudioToDisk() {
    this._saveJson(this.consistentStudioFile, this.getConsistentStudioState());
  }

  flushAllToDisk() {
    this.saveAccounts();
    this.saveBatchRowsToDisk();
    this.saveImageRowsToDisk();
    this.saveConsistentStudioToDisk();
    this._saveJson(this.settingsFile, this.settings);
    this.saveTasks();
  }

  getBatchRows() {
    return this.batchRows;
  }

  rotateApiKey() {
    const newKey = "sk-muse-" + crypto.randomBytes(12).toString("hex");
    this.saveSettings({ apiKey: newKey });
    return newKey;
  }

  listAccounts() {
    const now = Date.now() / 1000;
    const runningTasksByAccId = new Map();
    if (Array.isArray(this.tasks)) {
      for (let i = 0; i < this.tasks.length; i += 1) {
        const t = this.tasks[i];
        if (t && t.status === "running" && t.account_id) {
          runningTasksByAccId.set(t.account_id, (runningTasksByAccId.get(t.account_id) || 0) + 1);
        }
      }
    }
    const fallbackProxy = String(this.settings?.globalFallbackProxy || "").trim();
    const poolEnabled = Boolean(this.settings?.useFreeProxyPool);
    let parsedFallbackDisplay = fallbackProxy;
    if (fallbackProxy) {
      try {
        parsedFallbackDisplay = parseProxyInput(fallbackProxy)?.display || fallbackProxy;
      } catch (_e) {
        parsedFallbackDisplay = fallbackProxy;
      }
    }

    return this.accounts.map((a, idx) => {
      const exp = Number(a.cookie_expires || 0);
      let expiresInHours = null;
      if (exp > 0) {
        expiresInHours = Math.round(((exp - now) / 3600) * 10) / 10;
      }
      const missingEssential = getMissingEssentialCookies(a.cookies || []);
      const hasSess = (a.cookies || []).some((c) => c.name === "hatch_sess" && c.value);
      // Do NOT mark an account DIE just because hatch_vml timestamp passed if hatch_sess is still present;
      // Chrome profile will auto-refresh hatch_vml when opened!
      let effectiveStatus = a.status || "active";
      if (!hasSess && effectiveStatus !== "disabled") {
        effectiveStatus = "die";
      }
      const activeTasksOnAcc = runningTasksByAccId.get(a.id) || 0;

      const rawProxy = String(a.proxy || "").trim();
      const rawUpper = rawProxy.toUpperCase();
      let proxyDisplay = "";
      let usingGlobalProxy = false;
      let usingFreePool = false;
      let usingDirectIp = false;
      try {
        if (rawUpper === "DIRECT") {
          if (a.manual_direct === true || !poolEnabled) {
            usingDirectIp = true;
            proxyDisplay = "🏠 IP của mình (Đã tắt Proxy)";
          } else {
            usingFreePool = true;
            proxyDisplay = "🔄 Xoay vòng US/Canada";
          }
        } else if (rawUpper === "AUTO_US_CA") {
          if (poolEnabled) {
            usingFreePool = true;
            proxyDisplay = "🔄 Xoay vòng US/Canada";
          } else if (fallbackProxy) {
            proxyDisplay = parsedFallbackDisplay;
            usingGlobalProxy = true;
          } else {
            usingDirectIp = true;
          }
        } else if (rawProxy) {
          proxyDisplay = parseProxyInput(rawProxy)?.display || rawProxy;
        } else if (poolEnabled) {
          usingFreePool = true;
          proxyDisplay = "🔄 Xoay vòng US/Canada";
        } else if (fallbackProxy) {
          proxyDisplay = parsedFallbackDisplay;
          usingGlobalProxy = true;
        } else {
          usingDirectIp = true;
        }
      } catch (_pErr) {
        proxyDisplay = rawProxy || fallbackProxy;
      }

      const failCnt = Number(a.fail_count || 0);
      const cleanLastErr = a.last_error ? formatCleanAccountError(a.last_error) : "";
      const hasWarning = Boolean(
        (effectiveStatus === "live" || effectiveStatus === "active") && (failCnt > 0 || cleanLastErr)
      );

      const sessCookie = (a.cookies || []).find((c) => c && c.name === "hatch_sess" && c.value);
      const cookiePreview =
        effectiveStatus === "die" || !sessCookie
          ? `sid=expired_${String(a.id || "401").slice(0, 6)}...`
          : `sid=${String(sessCookie.value).slice(0, 17)}...`;

      return {
        id: a.id,
        name: a.name,
        email: a.email || "",
        cookie_preview: cookiePreview,
        cdp_port: Number(a.cdp_port || 9225 + idx),
        proxy: rawProxy,
        proxy_display: proxyDisplay,
        using_global_proxy: usingGlobalProxy,
        using_free_pool: usingFreePool,
        using_direct_ip: usingDirectIp,
        proxy_info: a.proxy_info || null,
        status: effectiveStatus,
        verified_live: Boolean(a.verified_live && effectiveStatus === "live"),
        verified_usable: Boolean(a.verified_usable && effectiveStatus === "live"),
        confirmed_dead: Boolean(a.confirmed_dead || effectiveStatus === "die"),
        auto_closed_dead: Boolean(a.auto_closed_dead),
        last_verified_at: Number(a.last_verified_at || 0),
        check_latency_ms: Number(a.check_latency_ms || 0),
        vm_state: a.vm_state || "",
        cookie_count: (a.cookies || []).length,
        has_session: hasSess,
        missing_essential: missingEssential,
        created_at: a.created_at,
        last_used: a.last_used,
        last_keepalive: a.last_keepalive || 0,
        use_count: a.use_count || 0,
        fail_count: failCnt,
        active_tasks: activeTasksOnAcc,
        last_error: cleanLastErr,
        last_fail_at: Number(a.last_fail_at || 0),
        error_category: a.error_category || "",
        cooldown_until: Number(a.cooldown_until || 0),
        has_warning: hasWarning,
        cookie_expires: exp,
        expires_in_hours: expiresInHours !== null && expiresInHours > 0 ? expiresInHours : 48,
        quota: a.quota || {},
        invite_info: a.invite_info || null,
        last_memory_reset_at: a.last_memory_reset_at || 0,
        last_memory_reset_summary: a.last_memory_reset_summary || "",
        last_auto_repair_at: Number(a.last_auto_repair_at || 0),
        unrecoverable_die_until: Number(a.unrecoverable_die_until || 0),
        muse_trained: Boolean(a.muse_trained),
        muse_trained_at: Number(a.muse_trained_at || 0),
        muse_train_status: a.muse_train_status || (a.muse_trained ? "trained" : "untrained"),
        muse_train_note: String(a.muse_train_note || ""),
        effective_trained: Boolean(a.muse_trained || this.settings.autoTrainAllAccounts !== false),
        video_limited: this.isAccountVideoLimited(a),
        can_create_video: this.isAccountVideoLimited(a)
          ? false
          : a.can_create_video !== undefined
          ? Boolean(a.can_create_video)
          : null,
        video_reset_at: Number(a.video_reset_at || a.quota?.reset_at_ts || 0),
        video_reset_display: String(a.video_reset_display || a.quota?.reset_display_vi || ""),
        video_limit_reason: String(a.video_limit_reason || a.quota?.limit_reason || ""),
        real_videos_created: Math.max(
          0,
          Number(a.real_videos_created || 0),
          Number(a.tool_videos_created || 0),
          Number(a.vm_videos_counted || 0)
        ),
        tool_videos_created: Math.max(0, Number(a.tool_videos_created || 0)),
        vm_videos_counted:
          a.vm_videos_counted !== undefined && a.vm_videos_counted !== null
            ? Math.max(0, Number(a.vm_videos_counted))
            : null,
        real_video_clips_created: Math.max(
          0,
          Number(a.real_video_clips_created || 0),
          Number(a.real_videos_created || 0)
        ),
        has_saved_login: Boolean(this.getSavedLoginForAccount(a)?.hasSaved),
        saved_login_mode: String(this.getSavedLoginForAccount(a)?.loginMode || ""),
        real_video_audit_at: Number(a.real_video_audit_at || a.quota?.real_video_audit_at || 0),
        video_refusal_streak: Math.max(0, Number(a.video_refusal_streak || 0)),
      };
    });
  }

  _seedAndSyncAccountRealVideoCounts() {
    if (!Array.isArray(this.accounts) || !this.accounts.length) {
      if (this.settings && !this.settings._migratedRealVideoLimitV260) {
        this.settings._migratedRealVideoLimitV260 = true;
        this._saveJson(this.settingsFile, this.settings);
      }
      return false;
    }

    const byId = new Map();
    const byName = new Map();
    for (const a of this.accounts) {
      if (!a || !a.id) continue;
      byId.set(String(a.id), a);
      if (a.name) byName.set(String(a.name).trim().toLowerCase(), a);
      if (a.email) byName.set(String(a.email).trim().toLowerCase(), a);
    }

    const seenKeysByAccId = new Map();
    const recordUniqueVideoForAcc = (acc, keyStr) => {
      if (!acc || !acc.id) return;
      const cleanKey = String(keyStr || "").trim().toLowerCase();
      if (!cleanKey) return;
      let set = seenKeysByAccId.get(acc.id);
      if (!set) {
        set = new Set();
        seenKeysByAccId.set(acc.id, set);
      }
      set.add(cleanKey);
    };

    const normalizeMediaDedupKey = (urlOrName = "", fallbackId = "") => {
      const raw = String(urlOrName || "").trim();
      if (raw) {
        try {
          const decoded = decodeURIComponent(raw.split("?")[0]);
          const base = path.basename(decoded).toLowerCase();
          if (base) return `file:${base}`;
        } catch (_e) {
          const base = path.basename(raw.split("?")[0]).toLowerCase();
          if (base) return `file:${base}`;
        }
      }
      return fallbackId ? `id:${fallbackId}` : "";
    };

    for (const t of Array.isArray(this.tasks) ? this.tasks : []) {
      if (!t || t.type !== "video" || t.status !== "succeeded" || !t.account_id) continue;
      const acc = byId.get(String(t.account_id));
      if (!acc) continue;
      const fname = t.result?.video?.filename || t.result?.video?.url || "";
      recordUniqueVideoForAcc(acc, normalizeMediaDedupKey(fname, t.id));
    }

    for (const r of Array.isArray(this.batchRows) ? this.batchRows : []) {
      if (!r || r.status !== "done" || !r.videoUrl) continue;
      const acc =
        (r.accountId && byId.get(String(r.accountId))) ||
        (r.accountName && byName.get(String(r.accountName).trim().toLowerCase())) ||
        null;
      if (!acc) continue;
      recordUniqueVideoForAcc(acc, normalizeMediaDedupKey(r.videoUrl, r.id));
    }

    const csCards = Array.isArray(this.consistentStudio?.cards) ? this.consistentStudio.cards : [];
    for (const c of csCards) {
      if (!c || c.status !== "done" || !c.videoUrl) continue;
      const acc =
        (c.accountId && byId.get(String(c.accountId))) ||
        (c.accountName && byName.get(String(c.accountName).trim().toLowerCase())) ||
        null;
      if (!acc) continue;
      recordUniqueVideoForAcc(acc, normalizeMediaDedupKey(c.videoUrl, c.id));
    }

    const shouldMigrateV260 = Boolean(this.settings && !this.settings._migratedRealVideoLimitV260);
    const nowSec = Math.floor(Date.now() / 1000);
    let changed = false;

    for (const acc of this.accounts) {
      if (!acc) continue;
      const histCount = seenKeysByAccId.get(acc.id)?.size || 0;
      const nextToolCount = Math.max(0, Number(acc.tool_videos_created || 0), histCount);
      if (acc.tool_videos_created !== nextToolCount) {
        acc.tool_videos_created = nextToolCount;
        changed = true;
      }
      const vmCnt =
        acc.vm_videos_counted !== undefined && acc.vm_videos_counted !== null
          ? Math.max(0, Number(acc.vm_videos_counted))
          : 0;
      const nextRealCount = Math.max(0, Number(acc.real_videos_created || 0), nextToolCount, vmCnt);
      if (acc.real_videos_created !== nextRealCount) {
        acc.real_videos_created = nextRealCount;
        changed = true;
      }

      if (shouldMigrateV260 && !acc.video_limited) {
        const streak = Number(acc.video_refusal_streak || 0);
        const usedPct100 =
          String(acc.quota?.weekly_used_percent || acc.quota?.used_percent || "") === "100%";
        if ((usedPct100 && streak >= 2) || streak >= 4) {
          const rTs = Number(acc.video_reset_at || acc.quota?.reset_at_ts || 0);
          acc.video_limited = true;
          acc.can_create_video = false;
          acc.verified_usable = false;
          acc.video_reset_at = rTs > nowSec ? rTs : nowSec + 7 * 86400;
          acc.video_reset_display =
            acc.video_reset_display ||
            acc.quota?.reset_display_vi ||
            "Khi chu kỳ tuần Muse mở lại";
          acc.video_limit_reason =
            "Muse đã giới hạn tạo Video trên ních này — Đã xếp riêng sang mục Giới hạn Video";
          acc.error_category = "video_quota_limited";
          acc.last_error = acc.video_limit_reason;
          changed = true;
        }
      }
    }

    if (shouldMigrateV260) {
      this.settings._migratedRealVideoLimitV260 = true;
      this._saveJson(this.settingsFile, this.settings);
    }

    return changed;
  }

  getAccount(accId) {
    return this.accounts.find((a) => a.id === accId) || null;
  }

  saveDeletedTombstones() {
    if (!Array.isArray(this.deletedTombstones)) {
      this.deletedTombstones = [];
    }
    if (this.deletedTombstones.length > 500) {
      this.deletedTombstones = this.deletedTombstones.slice(-500);
    }
    this._saveJson(this.deletedAccountsFile, this.deletedTombstones);
  }

  isDeletedAccountSession(cookies = [], email = "") {
    if (!Array.isArray(this.deletedTombstones) || this.deletedTombstones.length === 0) {
      return false;
    }
    const fp = Array.isArray(cookies) && cookies.length ? getCookieFingerprint(cookies) : "";
    const sessUuid = Array.isArray(cookies) && cookies.length ? extractSessionUuid(cookies) : "";
    const em = String(email || "").trim().toLowerCase();
    return this.deletedTombstones.some((t) => {
      if (!t) return false;
      if (fp && t.fingerprint && t.fingerprint === fp) return true;
      if (sessUuid && t.session_uuid && t.session_uuid === sessUuid) return true;
      if (em && t.email && t.email === em) return true;
      return false;
    });
  }

  clearDeletedAccountTombstone(cookies = [], email = "") {
    if (!Array.isArray(this.deletedTombstones) || this.deletedTombstones.length === 0) {
      return;
    }
    const fp = Array.isArray(cookies) && cookies.length ? getCookieFingerprint(cookies) : "";
    const sessUuid = Array.isArray(cookies) && cookies.length ? extractSessionUuid(cookies) : "";
    const em = String(email || "").trim().toLowerCase();
    const before = this.deletedTombstones.length;
    this.deletedTombstones = this.deletedTombstones.filter((t) => {
      if (!t) return false;
      if (fp && t.fingerprint && t.fingerprint === fp) return false;
      if (sessUuid && t.session_uuid && t.session_uuid === sessUuid) return false;
      if (em && t.email && t.email === em) return false;
      return true;
    });
    if (this.deletedTombstones.length !== before) {
      this.saveDeletedTombstones();
    }
  }

  addAccount(name, cookieRaw, email = "", options = {}) {
    const cookies = Array.isArray(cookieRaw) ? cookieRaw : parseCookieInput(cookieRaw);
    if (!cookies.length) {
      throw new Error("Không nhận diện được dữ liệu Cookie hợp lệ");
    }
    if (options && options.isPassiveSync) {
      if (this.isDeletedAccountSession(cookies, email)) {
        return { account: null, isNew: false, skippedDeleted: true };
      }
    } else {
      // Explicit user add / browser login intentionally restores this account if it was deleted earlier
      this.clearDeletedAccountTombstone(cookies, email);
    }
    const fp = getCookieFingerprint(cookies);
    const incomingSessUuid = extractSessionUuid(cookies);
    const exp = getCookieExpires(cookies);
    const hasSess = cookies.some((c) => c.name === "hatch_sess" && c.value);
    const initialStatus = hasSess ? "active" : "die";
    const initialError = hasSess ? "" : "Thiếu cookie cốt lõi hatch_sess (Ních DIE)";

    const isAutoName =
      !name ||
      name.startsWith("Ních #") ||
      name.startsWith("Ních Muse #") ||
      name.startsWith("账号#");

    const requestedAccId = options && options.accountId ? String(options.accountId) : "";
    const requestedPort = options && options.cdpPort ? Number(options.cdpPort) : 0;
    const rawIncomingProxy =
      options && options.proxy !== undefined ? String(options.proxy || "").trim() : undefined;
    const incomingProxy =
      rawIncomingProxy &&
      rawIncomingProxy.toUpperCase() === "DIRECT" &&
      !(options && options.manualDirect === true) &&
      this.settings?.useFreeProxyPool !== false
        ? "AUTO_US_CA"
        : rawIncomingProxy;
    if (
      incomingProxy &&
      incomingProxy.toUpperCase() !== "AUTO_US_CA" &&
      incomingProxy.toUpperCase() !== "DIRECT"
    ) {
      parseProxyInput(incomingProxy); // validate early if provided
    }

    const targetExisting = requestedAccId
      ? this.accounts.find((acc) => acc.id === requestedAccId)
      : this.accounts.find((acc) => {
          if (acc.fingerprint === fp) return true;
          const accSessUuid = extractSessionUuid(acc.cookies || []);
          if (incomingSessUuid && accSessUuid && incomingSessUuid === accSessUuid) return true;
          if (email && acc.email && acc.email.toLowerCase() === email.toLowerCase()) return true;
          if (!isAutoName && name && acc.name === name) return true;
          return false;
        });

    if (targetExisting) {
      targetExisting.cookies = cookies;
      targetExisting.fingerprint = fp;
      targetExisting.cookie_expires = exp;
      targetExisting.status = initialStatus;
      targetExisting.verified_live = false;
      targetExisting.confirmed_dead = !hasSess;
      targetExisting.auto_closed_dead = false;
      targetExisting.unrecoverable_die_until = 0;
      targetExisting.fail_count = 0;
      targetExisting.last_error = initialError;
      targetExisting.last_keepalive = Math.floor(Date.now() / 1000);
      if (name && !isAutoName) {
        targetExisting.name = name;
      }
      if (email) targetExisting.email = email;
      if (incomingProxy !== undefined && incomingProxy) {
        targetExisting.proxy = incomingProxy;
      }
      if (
        requestedPort > 0 &&
        !this.accounts.some((a) => a.id !== targetExisting.id && Number(a.cdp_port) === requestedPort)
      ) {
        targetExisting.cdp_port = requestedPort;
      } else if (!targetExisting.cdp_port) {
        targetExisting.cdp_port = this.allocateNextCdpPort(9225);
      }
      this.saveAccounts();
      return { account: targetExisting, isNew: false };
    }

    const assignedPort =
      requestedPort > 0 && !this.accounts.some((a) => Number(a.cdp_port) === requestedPort)
        ? requestedPort
        : this.allocateNextCdpPort(9225);

    const acc = {
      id: crypto.randomUUID().slice(0, 8),
      name: (!isAutoName && name) || email || this._nextAutoAccountName(),
      email: email || "",
      cdp_port: assignedPort,
      proxy: incomingProxy || "",
      proxy_info: null,
      cookies,
      fingerprint: fp,
      cookie_expires: exp,
      status: initialStatus,
      verified_live: false,
      vm_state: "",
      created_at: Math.floor(Date.now() / 1000),
      last_used: 0,
      _lastUseSeq: 0,
      last_keepalive: Math.floor(Date.now() / 1000),
      use_count: 0,
      fail_count: 0,
      last_error: initialError,
      quota: {},
    };
    this.accounts.push(acc);
    this.saveAccounts();
    return { account: acc, isNew: true };
  }

  updateAccountCookies(accId, newCookies, email = "", vmState = "", options = {}) {
    const acc = this.getAccount(accId);
    if (!acc) return false;
    const wasDead = acc.status === "die" || acc.status === "invalid";
    const cookieMap = new Map();
    for (const c of acc.cookies || []) {
      cookieMap.set(c.name, c);
    }
    for (const c of newCookies || []) {
      if (c && c.name && c.value !== undefined && c.value !== "") {
        cookieMap.set(c.name, {
          name: c.name,
          value: c.value,
          domain: defaultCookieDomain(c.name, c.domain),
          path: c.path || "/",
          secure: c.secure !== undefined ? Boolean(c.secure) : true,
          httpOnly:
            c.httpOnly !== undefined
              ? Boolean(c.httpOnly)
              : ["hatch_sess", "hatch_vml", "hatch_native_auth_device"].includes(String(c.name)),
          sameSite: c.sameSite || "Lax",
          expires: Number(c.expires || c.expirationDate || 0),
        });
      }
    }
    acc.cookies = Array.from(cookieMap.values());
    acc.fingerprint = getCookieFingerprint(acc.cookies);
    const exp = getCookieExpires(acc.cookies);
    if (exp > 0) acc.cookie_expires = exp;
    acc.last_keepalive = Math.floor(Date.now() / 1000);
    acc.status = "live";
    acc.verified_live = true;
    if (vmState) acc.vm_state = vmState;
    // CRITICAL: Never wipe per-account generation errors during passive 2s cookie sync!
    // Only clear errors when explicitly requested or when recovering an account that was marked DIE due to expired cookies.
    if (options && options.clearErrors) {
      acc.fail_count = 0;
      acc.last_error = "";
      acc.last_fail_at = 0;
      acc.error_category = "";
      acc.cooldown_until = 0;
      acc.confirmed_dead = false;
      acc.auto_closed_dead = false;
      acc.unrecoverable_die_until = 0;
    } else if (wasDead && !acc.confirmed_dead && acc.error_category !== "video_refusal") {
      acc.last_error = "";
      acc.error_category = "";
      acc.cooldown_until = 0;
    }
    if (email) {
      acc.email = email;
      if (acc.name.startsWith("Ních #") || acc.name.startsWith("Ních Muse #")) {
        acc.name = email;
      }
    }
    this.saveAccounts();
    return true;
  }

  updateAccountQuota(accId, quota) {
    const acc = this.getAccount(accId);
    if (acc) {
      acc.quota = quota || {};
      this.saveAccounts();
    }
  }

  updateAccountInviteInfo(accId, patch = {}) {
    const acc = this.getAccount(accId);
    if (!acc || !patch || typeof patch !== "object") return null;
    const prev = acc.invite_info && typeof acc.invite_info === "object" ? acc.invite_info : {};
    acc.invite_info = {
      ...prev,
      ...patch,
      updated_at: Math.floor(Date.now() / 1000),
    };
    this.saveAccounts();
    return acc.invite_info;
  }

  updateAccountProxy(accId, rawProxy, proxyInfo = undefined) {
    const acc = this.getAccount(accId);
    if (!acc) {
      throw new Error("Không tìm thấy tài khoản cần cập nhật Proxy.");
    }
    const rawUpper = String(rawProxy || "").trim().toUpperCase();
    const clean =
      rawUpper === "AUTO_US_CA"
        ? "AUTO_US_CA"
        : rawUpper === "DIRECT"
        ? "DIRECT"
        : String(rawProxy || "").trim();
    if (clean && clean !== "AUTO_US_CA" && clean !== "DIRECT") {
      parseProxyInput(clean); // throws friendly error if malformed
    }
    const changed = String(acc.proxy || "").trim() !== clean;
    acc.proxy = clean;
    acc.manual_direct = clean === "DIRECT";
    if (proxyInfo !== undefined && clean !== "DIRECT") {
      acc.proxy_info = proxyInfo;
    } else if (changed || !clean || clean === "DIRECT") {
      acc.proxy_info = null;
    }
    this.saveAccounts();
    return { account: acc, changed };
  }

  disableAllProxies() {
    this.saveSettings({ useFreeProxyPool: false, globalFallbackProxy: "" });
    let clearedCount = 0;
    const ports = new Set([9225]);
    for (const acc of this.accounts) {
      if (acc.cdp_port) ports.add(Number(acc.cdp_port));
      if (acc.proxy || acc.proxy_info || acc.manual_direct) {
        acc.proxy = "";
        acc.proxy_info = null;
        acc.manual_direct = false;
        clearedCount += 1;
      }
    }
    if (clearedCount > 0) {
      this.saveAccounts();
    }
    return {
      clearedCount,
      totalAccounts: this.accounts.length,
      ports: Array.from(ports),
    };
  }

  bulkAssignProxies(proxyList, mode = "all") {
    const cleanProxies = (Array.isArray(proxyList) ? proxyList : String(proxyList || "").split(/\r?\n/))
      .map((line) => String(line || "").trim())
      .filter((line) => line && !line.startsWith("#"));

    if (cleanProxies.length === 0) {
      throw new Error("Danh sách Proxy trống! Vui lòng dán mỗi dòng 1 Proxy hợp lệ.");
    }
    for (const p of cleanProxies) {
      if (p.toUpperCase() !== "AUTO_US_CA") {
        parseProxyInput(p); // validate all upfront
      }
    }

    const isEmptyOnly = mode === "empty_only" || mode === "empty-only";
    const isRotate = mode === "rotate" || mode === "round-robin";

    const targets = isEmptyOnly
      ? this.accounts.filter((a) => !String(a.proxy || "").trim())
      : this.accounts;

    let assignedCount = 0;
    const changedAccountIds = [];

    for (let i = 0; i < targets.length; i += 1) {
      let chosen = "";
      if (i < cleanProxies.length) {
        chosen = cleanProxies[i];
      } else if (isRotate) {
        chosen = cleanProxies[i % cleanProxies.length];
      } else {
        break;
      }
      const acc = targets[i];
      if (String(acc.proxy || "").trim() !== chosen) {
        acc.proxy = chosen;
        acc.proxy_info = null;
        changedAccountIds.push(acc.id);
      }
      assignedCount += 1;
    }

    this.saveAccounts();
    return {
      assigned: assignedCount,
      assignedCount,
      totalAccounts: this.accounts.length,
      totalProxies: cleanProxies.length,
      updatedIds: changedAccountIds,
      changedAccountIds,
    };
  }

  _saveAccounts() {
    return this.saveAccounts();
  }

  markMemoryReset(accId, summary = "", options = {}) {
    const acc = this.getAccount(accId);
    if (acc) {
      acc.last_memory_reset_at = Math.floor(Date.now() / 1000);
      acc.last_memory_reset_summary = String(summary || "").slice(0, 300);
      if (options && options.fullReset) {
        acc.video_refusal_streak = 0;
        acc.video_refusal_cooldown_until = 0;
      }
      this.saveAccounts();
    }
  }

  markAccountTraining(accId) {
    const acc = this.getAccount(accId);
    if (acc) {
      acc.muse_train_status = "training";
      acc.muse_train_note = "⏳ Đang huấn luyện ngầm trên Muse.ai...";
      this.saveAccounts();
    }
  }

  markAccountTrained(accId, note = "") {
    const acc = this.getAccount(accId);
    if (acc) {
      acc.muse_trained = true;
      acc.muse_trained_ver = "v1";
      acc.muse_trained_at = Math.floor(Date.now() / 1000);
      acc.muse_train_status = "trained";
      acc.muse_train_note = String(note || "✅ Đã huấn luyện khóa chuẩn 100% yêu cầu").slice(0, 220);
      this.saveAccounts();
    }
  }

  markAccountTrainError(accId, errText = "") {
    const acc = this.getAccount(accId);
    if (acc) {
      acc.muse_train_status = acc.muse_trained ? "trained" : "error";
      acc.muse_train_note = String(errText || "⚠️ Huấn luyện chưa thành công").slice(0, 220);
      this.saveAccounts();
    }
  }

  markAccountVideoLimited(accId, info = {}) {
    const acc = this.getAccount(accId);
    if (!acc) return null;
    const nowSec = Math.floor(Date.now() / 1000);
    const resetAtTs = Number(info.reset_at_ts || info.resetAtTs || 0);
    const resetDisplay = String(
      info.reset_display_vi || info.resetDisplayVi || "Khi chu kỳ tuần Muse mở lại"
    );
    const reason = String(
      info.limit_reason ||
        info.limitReason ||
        `Đã chạm giới hạn tạo Video — Mở lại: ${resetDisplay}`
    );
    acc.status = "live";
    acc.verified_live = true;
    acc.verified_usable = false;
    acc.confirmed_dead = false;
    acc.auto_closed_dead = false;
    acc.video_limited = true;
    acc.can_create_video = false;
    acc.video_reset_at = resetAtTs > nowSec ? resetAtTs : nowSec + 7 * 86400;
    acc.video_reset_display = resetDisplay;
    acc.video_limit_reason = reason;
    acc.cooldown_until = acc.video_reset_at;
    acc.error_category = "video_quota_limited";
    acc.last_error = reason;
    acc.last_verified_at = nowSec;
    if (info.quota && typeof info.quota === "object") {
      acc.quota = {
        ...(acc.quota || {}),
        ...info.quota,
        estimated_videos_10s_left: 0,
        videos_10s_display_vi: "0 video 10s",
      };
    } else if (acc.quota && typeof acc.quota === "object") {
      acc.quota.estimated_videos_10s_left = 0;
      acc.quota.videos_10s_display_vi = "0 video 10s";
    }
    this.saveAccounts();
    return acc;
  }

  markAccountVideoCapable(accId, info = {}) {
    const acc = this.getAccount(accId);
    if (!acc) return null;
    const nowSec = Math.floor(Date.now() / 1000);
    acc.status = "live";
    acc.verified_live = true;
    acc.verified_usable = true;
    acc.confirmed_dead = false;
    acc.auto_closed_dead = false;
    acc.video_limited = false;
    acc.can_create_video = true;
    acc.video_limit_reason = "";
    if (Number(info.reset_at_ts || info.resetAtTs || 0) > 0) {
      acc.video_reset_at = Number(info.reset_at_ts || info.resetAtTs);
    }
    if (info.reset_display_vi || info.resetDisplayVi) {
      acc.video_reset_display = String(info.reset_display_vi || info.resetDisplayVi);
    }
    if (acc.error_category === "video_quota_limited") {
      acc.error_category = "";
      acc.last_error = "";
      acc.fail_count = 0;
      acc.cooldown_until = 0;
    }
    acc.last_verified_at = nowSec;
    if (info.quota && typeof info.quota === "object") {
      acc.quota = { ...(acc.quota || {}), ...info.quota };
      if (info.quota.estimated_videos_10s_left === undefined && Number(acc.quota.estimated_videos_10s_left) <= 0) {
        delete acc.quota.estimated_videos_10s_left;
        delete acc.quota.videos_10s_display_vi;
      }
    } else if (acc.quota && typeof acc.quota === "object") {
      acc.quota.video_limited = false;
      acc.quota.can_create_video = true;
      if (Number(acc.quota.estimated_videos_10s_left) <= 0) {
        delete acc.quota.estimated_videos_10s_left;
        delete acc.quota.videos_10s_display_vi;
      }
    }
    this.saveAccounts();
    return acc;
  }

  recordAccountRealVideoAudit(accId, audit = {}) {
    const acc = this.getAccount(accId);
    if (!acc) return null;
    const nowSec = Math.floor(Date.now() / 1000);
    if (audit.vmVideosCounted !== undefined && audit.vmVideosCounted !== null) {
      acc.vm_videos_counted = Math.max(0, Number(audit.vmVideosCounted) || 0);
    }
    const toolCnt = Math.max(0, Number(acc.tool_videos_created || 0));
    const vmCnt =
      acc.vm_videos_counted !== undefined && acc.vm_videos_counted !== null
        ? Math.max(0, Number(acc.vm_videos_counted))
        : 0;
    const explicitReal =
      audit.realVideosCreated !== undefined && audit.realVideosCreated !== null
        ? Math.max(0, Number(audit.realVideosCreated) || 0)
        : 0;
    acc.real_videos_created = Math.max(
      0,
      Number(acc.real_videos_created || 0),
      toolCnt,
      vmCnt,
      explicitReal
    );
    if (audit.vmImagineClips !== undefined && audit.vmImagineClips !== null) {
      acc.real_video_clips_created = Math.max(
        acc.real_videos_created,
        Number(acc.real_video_clips_created || 0),
        Math.max(0, Number(audit.vmImagineClips) || 0)
      );
    }
    acc.real_video_audit_at = nowSec;
    if (!acc.quota || typeof acc.quota !== "object") {
      acc.quota = {};
    }
    acc.quota.real_videos_created = acc.real_videos_created;
    acc.quota.vm_videos_counted = acc.vm_videos_counted;
    acc.quota.real_video_audit_at = nowSec;

    if (audit.videoLimited === true) {
      return this.markAccountVideoLimited(accId, {
        reset_at_ts: audit.resetAtTs || audit.reset_at_ts || acc.video_reset_at || 0,
        reset_display_vi:
          audit.resetDisplayVi || audit.reset_display_vi || acc.video_reset_display || "",
        limit_reason:
          audit.limitReason ||
          audit.limit_reason ||
          `Đã bị giới hạn tạo Video (Đã tạo thật: ${acc.real_videos_created} video)`,
        quota: audit.quota ? { ...acc.quota, ...audit.quota } : acc.quota,
      });
    }

    if (audit.canCreateVideo === true) {
      if (audit.clearRefusalStreak) {
        acc.video_refusal_streak = 0;
        acc.video_refusal_cooldown_until = 0;
      }
      return this.markAccountVideoCapable(accId, {
        reset_at_ts: audit.resetAtTs || audit.reset_at_ts || 0,
        reset_display_vi: audit.resetDisplayVi || audit.reset_display_vi || "",
        quota: audit.quota ? { ...acc.quota, ...audit.quota } : acc.quota,
      });
    }

    this.saveAccounts();
    return acc;
  }

  unlockAccountFromVideoLimit(accId) {
    const acc = this.getAccount(accId);
    if (!acc) return null;
    acc.video_limited = false;
    acc.can_create_video = true;
    acc.video_limit_reason = "";
    acc.video_refusal_streak = 0;
    acc.video_refusal_cooldown_until = 0;
    acc.cooldown_until = 0;
    acc.fail_count = 0;
    acc.last_error = "";
    acc.error_category = "";
    if (acc.quota && typeof acc.quota === "object") {
      acc.quota.video_limited = false;
      acc.quota.can_create_video = true;
      acc.quota.limit_reason = "";
      delete acc.quota.estimated_videos_10s_left;
      delete acc.quota.videos_10s_display_vi;
    }
    const hasSess = (acc.cookies || []).some((c) => c && c.name === "hatch_sess" && c.value);
    if (hasSess && acc.status !== "disabled") {
      acc.status = "live";
      acc.verified_live = true;
      acc.verified_usable = true;
      acc.confirmed_dead = false;
      acc.auto_closed_dead = false;
    }
    this.saveAccounts();
    return acc;
  }

  unlockAccountsFromVideoLimitBulk(accountIds = []) {
    const idSet = new Set(
      (Array.isArray(accountIds) ? accountIds : [])
        .map((x) => String(x || "").trim())
        .filter(Boolean)
    );
    const targets = idSet.size
      ? this.accounts.filter((a) => a && idSet.has(String(a.id)))
      : this.accounts.filter((a) => a && this.isAccountVideoLimited(a));
    let unlockedCount = 0;
    for (const acc of targets) {
      if (this.unlockAccountFromVideoLimit(acc.id)) {
        unlockedCount += 1;
      }
    }
    return { ok: true, unlockedCount };
  }

  markAccountsVideoLimitedBulk(accountIds = [], resetHours = 168) {
    const idSet = new Set(
      (Array.isArray(accountIds) ? accountIds : [])
        .map((x) => String(x || "").trim())
        .filter(Boolean)
    );
    if (!idSet.size) return { ok: true, limitedCount: 0 };
    const resetAt = Date.now() + Math.max(1, Number(resetHours) || 168) * 3600 * 1000;
    const d = new Date(resetAt);
    const pad = (n) => String(n).padStart(2, "0");
    const disp = `${pad(d.getHours())}:${pad(d.getMinutes())} ngày ${pad(d.getDate())}/${pad(
      d.getMonth() + 1
    )}/${d.getFullYear()}`;
    let limitedCount = 0;
    for (const acc of this.accounts) {
      if (!acc || !idSet.has(String(acc.id))) continue;
      acc.video_limited = true;
      acc.can_create_video = false;
      if (!acc.video_reset_at || acc.video_reset_at <= Date.now()) {
        acc.video_reset_at = resetAt;
      }
      if (!acc.video_reset_display) {
        acc.video_reset_display = disp;
      }
      acc.video_limit_reason = acc.video_limit_reason || "Đã chuyển vào Mục Giới Hạn Tuần";
      limitedCount += 1;
    }
    if (limitedCount > 0) this.saveAccounts();
    return { ok: true, limitedCount };
  }

  exportAccountCookiesBulk(accountIds = []) {
    const idSet = new Set(
      (Array.isArray(accountIds) ? accountIds : [])
        .map((x) => String(x || "").trim())
        .filter(Boolean)
    );
    const targets = idSet.size
      ? this.accounts.filter((a) => a && idSet.has(String(a.id)))
      : this.accounts;
    const items = targets.map((a) => {
      const hdr = (a.cookies || [])
        .filter((c) => c && c.name && c.value !== undefined)
        .map((c) => `${c.name}=${c.value}`)
        .join("; ");
      return {
        id: a.id,
        email: a.email || a.name || a.id,
        proxy: a.proxy || "",
        cookieHeader: hdr,
      };
    });
    return { ok: true, items };
  }

  deleteAccountWithInfo(accId) {
    const target = this.getAccount(accId);
    if (!target) {
      return { ok: false, account: null };
    }
    const fp = target.fingerprint || getCookieFingerprint(target.cookies || []);
    const sessUuid = extractSessionUuid(target.cookies || []);
    const em = String(target.email || "").trim().toLowerCase();
    if (!Array.isArray(this.deletedTombstones)) {
      this.deletedTombstones = [];
    }
    if (fp || sessUuid || em) {
      this.deletedTombstones.push({
        id: target.id,
        fingerprint: fp || "",
        session_uuid: sessUuid || "",
        email: em,
        cdp_port: Number(target.cdp_port || 0),
        deleted_at: Math.floor(Date.now() / 1000),
      });
      this.saveDeletedTombstones();
    }
    this.accounts = this.accounts.filter((a) => a.id !== accId);
    this.saveAccounts();
    return { ok: true, account: target };
  }

  deleteAccount(accId) {
    return this.deleteAccountWithInfo(accId).ok;
  }

  deleteAccountsBulk(accountIds = [], { filter = "" } = {}) {
    const cleanFilter = String(filter || "").trim().toLowerCase();
    let targets = [];
    if (cleanFilter === "all") {
      targets = [...this.accounts];
    } else if (cleanFilter === "video_limited") {
      targets = this.accounts.filter((a) => a && this.isAccountVideoLimited(a));
    } else if (cleanFilter === "dead") {
      targets = this.accounts.filter(
        (a) => a && (a.status === "die" || a.status === "invalid" || a.confirmed_dead === true)
      );
    } else if (cleanFilter === "error") {
      targets = this.accounts.filter(
        (a) =>
          a &&
          (a.status === "die" ||
            a.status === "invalid" ||
            a.confirmed_dead === true ||
            Number(a.fail_count || 0) > 0 ||
            Boolean(a.last_error))
      );
    } else {
      const idSet = new Set(
        (Array.isArray(accountIds) ? accountIds : [accountIds])
          .map((x) => String(x || "").trim())
          .filter(Boolean)
      );
      targets = this.accounts.filter((a) => a && idSet.has(String(a.id)));
    }

    const deletedIds = [];
    const deletedAccounts = [];
    for (const acc of targets) {
      const r = this.deleteAccountWithInfo(acc.id);
      if (r.ok && r.account) {
        deletedIds.push(r.account.id);
        deletedAccounts.push(r.account);
      }
    }
    return {
      ok: true,
      deletedCount: deletedAccounts.length,
      deletedIds,
      deletedAccounts,
      remainingCount: this.accounts.length,
    };
  }

  isAccountVideoLimited(accOrId) {
    const acc =
      typeof accOrId === "string"
        ? this.getAccount(accOrId)
        : accOrId && typeof accOrId === "object"
        ? accOrId
        : null;
    if (!acc) return false;

    const nowSec = Math.floor(Date.now() / 1000);
    const rTs = Number(acc.video_reset_at || acc.quota?.reset_at_ts || 0);
    if (rTs > 0 && nowSec >= rTs) {
      if (acc.video_limited || acc.can_create_video === false || acc.error_category === "video_quota_limited") {
        acc.video_limited = false;
        acc.can_create_video = true;
        acc.video_limit_reason = "";
        if (acc.error_category === "video_quota_limited") {
          acc.error_category = "";
          acc.last_error = "";
          acc.cooldown_until = 0;
        }
      }
      return false;
    }

    if (
      acc.video_limited === true ||
      acc.can_create_video === false ||
      acc.error_category === "video_quota_limited"
    ) {
      return true;
    }

    if (acc.quota && typeof acc.quota === "object") {
      if (acc.quota.video_limited === true || acc.quota.can_create_video === false) {
        return true;
      }
      const estLeft = Number(acc.quota.estimated_videos_10s_left);
      const pctUsed = parseInt(
        String(acc.quota.weekly_used_percent || acc.quota.used_percent || "").replace(/[^\d]/g, ""),
        10
      );
      if (
        Number.isFinite(estLeft) &&
        estLeft <= 0 &&
        (String(acc.quota.videos_10s_display_vi || "").startsWith("0 video") ||
          (Number.isFinite(pctUsed) && pctUsed >= 100))
      ) {
        return true;
      }
    }

    return false;
  }

  pruneDeadAccounts() {
    const deadList = this.accounts.filter(
      (a) => a && (a.status === "die" || a.status === "invalid" || a.confirmed_dead === true)
    );
    const removedPorts = [];
    let removedCount = 0;
    for (const acc of deadList) {
      if (acc.cdp_port) removedPorts.push(Number(acc.cdp_port));
      if (this.deleteAccountWithInfo(acc.id).ok) {
        removedCount += 1;
      }
    }
    return {
      ok: true,
      removedCount,
      remainingCount: this.accounts.length,
      removedPorts,
    };
  }

  toggleAccount(accId) {
    const acc = this.getAccount(accId);
    if (!acc) return null;
    if (acc.status === "disabled") {
      acc.status = acc.verified_live ? "live" : "active";
      acc.confirmed_dead = false;
      acc.auto_closed_dead = false;
      acc.unrecoverable_die_until = 0;
      acc.fail_count = 0;
      acc.last_error = "";
    } else {
      acc.status = "disabled";
    }
    this.saveAccounts();
    return acc;
  }

  pickAccount(preferredId = "", excludeIds = null) {
    const excludeSet = new Set(
      Array.isArray(excludeIds) ? excludeIds.map((x) => String(x)) : []
    );

    const isCurrentlyVideoLimited = (acc) => this.isAccountVideoLimited(acc);

    if (preferredId && !excludeSet.has(preferredId)) {
      const pref = this.getAccount(preferredId);
      if (
        pref &&
        !pref.confirmed_dead &&
        !isCurrentlyVideoLimited(pref) &&
        pref.status !== "disabled" &&
        pref.status !== "die" &&
        pref.status !== "invalid"
      ) {
        this._useSeq = (this._useSeq || 0) + 1;
        pref._lastUseSeq = this._useSeq;
        pref.last_used = Math.floor(Date.now() / 1000);
        pref.use_count = (pref.use_count || 0) + 1;
        this.saveAccounts();
        return pref;
      }
    }

    const runningCountByAcc = new Map();
    for (const t of this.tasks) {
      if (t && t.status === "running" && t.account_id) {
        runningCountByAcc.set(t.account_id, (runningCountByAcc.get(t.account_id) || 0) + 1);
      }
    }

    let candidates = this.accounts.filter((a) => {
      if (excludeSet.has(String(a.id))) return false;
      if (a.confirmed_dead || a.status === "disabled" || a.status === "die" || a.status === "invalid") {
        return false;
      }
      if (isCurrentlyVideoLimited(a)) return false;
      const hasSess = (a.cookies || []).some((c) => c && c.name === "hatch_sess" && c.value);
      return hasSess;
    });
    if (!candidates.length && excludeSet.size === 0) {
      // Auto-recovery fallback ONLY for transient network errors — NEVER resurrect confirmed_dead or video_limited accounts!
      candidates = this.accounts.filter((a) => {
        if (
          excludeSet.has(String(a.id)) ||
          a.status === "disabled" ||
          a.confirmed_dead ||
          isCurrentlyVideoLimited(a)
        ) {
          return false;
        }
        return (a.cookies || []).some((c) => c && c.name === "hatch_sess" && c.value);
      });
    }
    if (!candidates.length) return null;

    const nowSec = Math.floor(Date.now() / 1000);
    candidates.sort((a, b) => {
      // 1. Deprioritize accounts currently in short cooldown after a video-tool refusal/error
      const coolA =
        Number(a.cooldown_until || 0) > nowSec ||
        Number(a.video_refusal_cooldown_until || 0) > nowSec
          ? 1
          : 0;
      const coolB =
        Number(b.cooldown_until || 0) > nowSec ||
        Number(b.video_refusal_cooldown_until || 0) > nowSec
          ? 1
          : 0;
      if (coolA !== coolB) return coolA - coolB;

      // 2. Balance concurrent active tasks across accounts
      const runA = runningCountByAcc.get(a.id) || 0;
      const runB = runningCountByAcc.get(b.id) || 0;
      if (runA !== runB) return runA - runB;

      // 3. Prefer clean, 0-error healthy accounts and 0 video-refusal streak accounts first
      const warnA =
        Number(a.fail_count || 0) > 0 ||
        Boolean(a.last_error) ||
        Number(a.video_refusal_streak || 0) > 0
          ? 1
          : 0;
      const warnB =
        Number(b.fail_count || 0) > 0 ||
        Boolean(b.last_error) ||
        Number(b.video_refusal_streak || 0) > 0
          ? 1
          : 0;
      if (warnA !== warnB) return warnA - warnB;

      // 4. Rank proxy protocol throughput: dedicated TLS VLESS/Trojan/HTTP/SOCKS5 (0) > AUTO_US_CA/VMess (1) > slow Shadowsocks ss:// (2) > manual DIRECT when pool is ON (3)
      const poolOn = this.settings?.useFreeProxyPool !== false;
      const rankAccProxy = (acc) => {
        const p = String(acc?.proxy || "").trim();
        const pu = p.toUpperCase();
        if (pu === "DIRECT") return poolOn && acc?.manual_direct === true ? 3 : 1;
        if (!p || pu === "AUTO_US_CA") return 1;
        if (/^ss:\/\//i.test(p)) return 2;
        if (/^vmess:\/\//i.test(p)) return 1;
        return 0;
      };
      const dedA = rankAccProxy(a);
      const dedB = rankAccProxy(b);
      if (dedA !== dedB) return dedA - dedB;

      // 5. Prefer accounts verified usable / proven recent video generation success & warm RUNNING VM
      const readyScore = (acc) => {
        if (Number(acc.last_video_success_at || 0) > 0) return 0;
        if (acc.verified_usable && acc.vm_state === "RUNNING") return 0;
        if (acc.verified_usable) return 1;
        return 2;
      };
      const rA = readyScore(a);
      const rB = readyScore(b);
      if (rA !== rB) return rA - rB;

      // 6. Round-robin LRU among equally healthy accounts
      const seqA = Number(a._lastUseSeq || 0);
      const seqB = Number(b._lastUseSeq || 0);
      if (seqA !== seqB) return seqA - seqB;
      return (a.last_used || 0) - (b.last_used || 0);
    });

    const chosen = candidates[0];
    this._useSeq = (this._useSeq || 0) + 1;
    chosen._lastUseSeq = this._useSeq;
    chosen.last_used = Math.floor(Date.now() / 1000);
    chosen.use_count = (chosen.use_count || 0) + 1;
    this.saveAccounts();
    return chosen;
  }

  markLive(accId, detail = {}) {
    const acc = this.getAccount(accId);
    if (acc) {
      acc.status = "live";
      acc.verified_live = true;
      acc.confirmed_dead = false;
      acc.auto_closed_dead = false;
      const nowSec = Math.floor(Date.now() / 1000);
      const isActiveVideoLimit =
        Boolean(acc.video_limited) &&
        (!Number(acc.video_reset_at || 0) || Number(acc.video_reset_at) > nowSec) &&
        !(detail && detail.videoSucceeded);
      const shouldPreserveToolWarn =
        (Boolean(detail && detail.keepToolWarning) && acc.error_category === "video_refusal") ||
        isActiveVideoLimit;
      if (!shouldPreserveToolWarn) {
        acc.fail_count = 0;
        acc.last_error = "";
        acc.last_fail_at = 0;
        acc.error_category = "";
        acc.cooldown_until = 0;
        acc.unrecoverable_die_until = 0;
      }
      if (detail && detail.videoSucceeded) {
        acc.video_limited = false;
        acc.can_create_video = true;
        acc.video_limit_reason = "";
      }
      if (!isActiveVideoLimit && detail && (detail.videoSucceeded || detail.verifiedUsable)) {
        acc.verified_usable = true;
        acc.last_verified_at = nowSec;
      }
      if (detail && Number(detail.checkLatencyMs) > 0) {
        acc.check_latency_ms = Math.round(Number(detail.checkLatencyMs));
      }
      if (detail && detail.videoSucceeded) {
        acc.last_video_success_at = Math.floor(Date.now() / 1000);
        acc.video_refusal_streak = 0;
        acc.video_refusal_cooldown_until = 0;
        const durSecForCount = Math.max(5, Number(detail.videoDurationSec || 10));
        const clipsGenerated = Math.max(1, Math.round(durSecForCount / 10));
        acc.tool_videos_created = Math.max(0, Number(acc.tool_videos_created || 0)) + 1;
        acc.real_videos_created = Math.max(
          acc.tool_videos_created,
          Number(acc.real_videos_created || 0) + 1
        );
        acc.real_video_clips_created = Math.max(
          acc.real_videos_created,
          Number(acc.real_video_clips_created || 0) + clipsGenerated
        );
        if (acc.quota && typeof acc.quota === "object") {
          acc.quota.real_videos_created = acc.real_videos_created;
        }
        if (
          acc.quota &&
          typeof acc.quota === "object" &&
          Number.isFinite(Number(acc.quota.estimated_videos_10s_left)) &&
          Number(acc.quota.estimated_videos_10s_left) > 0
        ) {
          const durSec = Math.max(5, Number(detail.videoDurationSec || 10));
          const units10s = Math.max(1, Math.round(durSec / 10));
          const nextEst = Math.max(0, Number(acc.quota.estimated_videos_10s_left) - units10s);
          acc.quota.estimated_videos_10s_left = nextEst;
          if (nextEst > 0) {
            acc.quota.videos_10s_display_vi = `~${nextEst} video 10s`;
          } else {
            acc.quota.videos_10s_display_vi = "Cần kiểm tra lại";
            acc.quota.checked_at = 0;
          }
        }
      } else if (!detail || !detail.keepRefusalCooldown) {
        // Keep video_refusal_cooldown_until intact unless explicitly cleared or video succeeded
      }
      acc.last_keepalive = Math.floor(Date.now() / 1000);
      if (detail.vm_state) acc.vm_state = detail.vm_state;
      if (detail.email) acc.email = detail.email;
      this.saveAccounts();
    }
  }

  markSuccess(accId) {
    this.markLive(accId);
  }

  clearAccountError(accId) {
    const acc = this.getAccount(accId);
    if (!acc) return null;
    acc.fail_count = 0;
    acc.last_error = "";
    acc.last_fail_at = 0;
    acc.error_category = "";
    acc.cooldown_until = 0;
    acc.confirmed_dead = false;
    acc.auto_closed_dead = false;
    acc.unrecoverable_die_until = 0;
    acc.video_limited = false;
    acc.video_limit_reason = "";
    const hasSess = (acc.cookies || []).some((c) => c && c.name === "hatch_sess" && c.value);
    if ((acc.status === "die" || acc.status === "invalid") && hasSess) {
      acc.status = acc.verified_live ? "live" : "active";
    }
    this.saveAccounts();
    return acc;
  }

  markDie(accId, reason = "Cookie hết hạn hoặc bị đăng xuất (DIE)", options = {}) {
    const acc = this.getAccount(accId);
    if (acc) {
      const nowSec = Math.floor(Date.now() / 1000);
      const isHardDead =
        Boolean(options && (options.confirmedUnrecoverable || options.confirmedDead)) ||
        /hết hạn mức|usage limit|out of credits|token limit|get more muse tokens|weekly usage will reset/i.test(
          String(reason || "")
        );
      acc.status = "die";
      acc.verified_live = false;
      acc.verified_usable = false;
      acc.fail_count = (acc.fail_count || 0) + 1;
      acc.last_error = formatCleanAccountError(reason || "Ních DIE");
      acc.last_fail_at = nowSec;
      acc.error_category = "auth_die";
      acc.last_keepalive = nowSec;
      if (isHardDead) {
        acc.confirmed_dead = true;
        acc.auto_closed_dead = true;
        acc.unrecoverable_die_until = nowSec + Number(options?.cooldownSec || 86400 * 30);
      } else {
        acc.unrecoverable_die_until = 0;
      }
      this.saveAccounts();
    }
  }

  markFail(accId, error, detail = {}) {
    const acc = this.getAccount(accId);
    if (acc) {
      const nowSec = Math.floor(Date.now() / 1000);
      acc.fail_count = (acc.fail_count || 0) + 1;
      acc.last_error = formatCleanAccountError(error || "Lỗi xử lý trên Muse");
      acc.last_fail_at = nowSec;
      const errRaw = String(error || "");
      const errLower = errRaw.toLowerCase();
      if (detail && detail.category) {
        acc.error_category = detail.category;
      } else if (
        /không gọi lại công cụ|không gọi được công cụ|từ chối gọi công cụ tạo video|kẹt bộ nhớ lỗi vùng|không thể tạo mới\s*\d*\s*clip|video_not_available|0 clip video|chỉ trả lời chữ|kẹt công cụ/i.test(
          errRaw
        )
      ) {
        acc.error_category = "video_refusal";
      } else {
        acc.error_category = "runtime_error";
      }

      if (detail && Number(detail.cooldownSec) > 0) {
        acc.cooldown_until = nowSec + Number(detail.cooldownSec);
      }
      if (acc.error_category === "video_refusal") {
        acc.video_refusal_streak = (acc.video_refusal_streak || 0) + 1;
        acc.video_refusal_cooldown_until = nowSec + Number(detail?.cooldownSec || 240);
        acc.pending_inline_memory_clean = true;
        const usedPct100 =
          String(acc.quota?.weekly_used_percent || acc.quota?.used_percent || "") === "100%";
        if (
          Boolean(detail?.promoteToVideoLimited) ||
          acc.video_refusal_streak >= 3 ||
          (usedPct100 && acc.video_refusal_streak >= 2)
        ) {
          this.markAccountVideoLimited(accId, {
            reset_at_ts: Number(acc.video_reset_at || acc.quota?.reset_at_ts || 0),
            reset_display_vi:
              acc.video_reset_display ||
              acc.quota?.reset_display_vi ||
              "Khi chu kỳ tuần Muse mở lại",
            limit_reason: formatCleanAccountError(
              error || "Muse đã giới hạn công cụ tạo Video trên ních này"
            ),
          });
          return;
        }
      }
      if (detail && detail.forceMemoryReset) {
        acc.last_memory_reset_at = 0;
      }

      const isAuthFailure =
        errLower.includes("http 401") ||
        errLower.includes("sign in to muse") ||
        errLower.includes("log in to muse") ||
        errLower.includes("thiếu cookie");
      if (isAuthFailure) {
        acc.status = "die";
        acc.verified_live = false;
        acc.error_category = "auth_die";
      }
      this.saveAccounts();
    }
  }

  createTask(taskType, prompt, model, accountId = "", extra = {}) {
    const t = {
      id: "task_" + crypto.randomUUID().replace(/-/g, "").slice(0, 12),
      type: taskType,
      model,
      prompt: String(prompt || "").slice(0, 500),
      account_id: accountId,
      status: "running",
      progress: 5,
      progress_text: "Đang khởi tạo Chrome...",
      created_at: Math.floor(Date.now() / 1000),
      finished_at: 0,
      duration_ms: 0,
      result: null,
      error: "",
      ...extra,
    };
    this.tasks.push(t);
    this.saveTasks();
    return t;
  }

  updateTaskProgress(taskId, progressPct, progressText) {
    for (let i = this.tasks.length - 1; i >= 0; i -= 1) {
      const t = this.tasks[i];
      if (t.id === taskId) {
        if (typeof progressPct === "number") t.progress = progressPct;
        if (progressText) t.progress_text = progressText;
        return t;
      }
    }
    return null;
  }

  finishTask(taskId, result = null, error = "") {
    for (let i = this.tasks.length - 1; i >= 0; i -= 1) {
      const t = this.tasks[i];
      if (t.id === taskId) {
        const now = Math.floor(Date.now() / 1000);
        t.finished_at = now;
        t.duration_ms = Math.max(0, (now - t.created_at) * 1000);
        if (error) {
          t.status = "failed";
          t.progress_text = `Lỗi: ${String(error).slice(0, 120)}`;
          t.error = String(error).slice(0, 500);
        } else {
          t.status = "succeeded";
          t.progress = 100;
          t.progress_text = "Hoàn tất 100%";
          t.result = slimTaskResultForDisk(result);
        }
        this.saveTasks();
        return t;
      }
    }
    return null;
  }

  getTask(taskId) {
    for (let i = this.tasks.length - 1; i >= 0; i -= 1) {
      if (this.tasks[i].id === taskId) return this.tasks[i];
    }
    return null;
  }

  listActiveTasks() {
    return this.tasks.filter((t) => t && t.status === "running");
  }

  listTasks(limit = 50) {
    return [...this.tasks].reverse().slice(0, limit);
  }

  clearTasks() {
    this.tasks = [];
    this.saveTasks();
  }

  _migrateLegacyCloneMedia() {
    try {
      const names = fs.readdirSync(this.mediaDir);
      for (const name of names) {
        if (!/^clone_src_/i.test(name)) continue;
        const src = path.join(this.mediaDir, name);
        const dst = path.join(this.cloneCacheDir, name);
        try {
          if (!fs.statSync(src).isFile()) continue;
          if (fs.existsSync(dst)) {
            fs.unlinkSync(src);
          } else {
            try {
              fs.renameSync(src, dst);
            } catch (_renameErr) {
              fs.copyFileSync(src, dst);
              fs.unlinkSync(src);
            }
          }
        } catch (_itemErr) {
          // ignore locked/individual file error
        }
      }
    } catch (_err) {
      // ignore
    }
  }

  _pruneCloneCache(maxFiles = 100) {
    try {
      const cap = Math.max(20, Number(maxFiles) || 100);
      const entries = fs
        .readdirSync(this.cloneCacheDir)
        .map((name) => {
          const full = path.join(this.cloneCacheDir, name);
          try {
            const st = fs.statSync(full);
            return st.isFile() ? { name, full, mtimeMs: st.mtimeMs } : null;
          } catch (_err) {
            return null;
          }
        })
        .filter(Boolean);
      if (entries.length <= cap) return;
      entries.sort((a, b) => b.mtimeMs - a.mtimeMs);
      for (const item of entries.slice(cap)) {
        try {
          fs.unlinkSync(item.full);
        } catch (_err) {
          // ignore
        }
      }
    } catch (_err) {
      // ignore
    }
  }

  stats() {
    const listed = this.listAccounts();
    const totalAcc = listed.length;
    const liveAcc = listed.filter((a) => a.status === "live" || a.status === "active").length;
    const dieAcc = listed.filter((a) => a.status === "die").length;
    const warnAcc = listed.filter((a) => a.has_warning).length;
    const disabledAcc = listed.filter((a) => a.status === "disabled").length;
    const totalTasks = this.tasks.length;
    const okTasks = this.tasks.filter((t) => t.status === "succeeded").length;
    const failTasks = this.tasks.filter((t) => t.status === "failed").length;
    const runningTasks = this.tasks.filter((t) => t.status === "running").length;

    let mediaFiles = this._mediaCountCache || 0;
    const nowMs = Date.now();
    if (!this._mediaCountCacheAt || nowMs - this._mediaCountCacheAt > 5000) {
      try {
        mediaFiles = this.listVisibleMediaItems().length;
        this._mediaCountCache = mediaFiles;
        this._mediaCountCacheAt = nowMs;
      } catch (_err) {
        // ignore
      }
    }

    return {
      accounts: {
        total: totalAcc,
        active: liveAcc,
        live: liveAcc,
        warning: warnAcc,
        invalid: dieAcc,
        die: dieAcc,
        disabled: disabledAcc,
      },
      tasks: {
        total: totalTasks,
        succeeded: okTasks,
        failed: failTasks,
        running: runningTasks,
      },
      media_count: mediaFiles,
    };
  }

  saveLoginVault() {
    this._saveJson(this.loginVaultFile, this.loginVault);
  }

  _buildCanonicalLoginRawLine(entry = {}) {
    const directRaw = String(entry.rawLine || entry.raw_line || "").trim();
    if (directRaw && directRaw.includes("|")) return directRaw;
    const loginId = String(entry.email || entry.loginId || entry.login_id || "").trim();
    if (!loginId) return directRaw;
    const inboxUrl = String(entry.inboxUrl || entry.inbox_url || "").trim();
    const msRefreshToken = String(entry.msRefreshToken || entry.ms_refresh_token || "").trim();
    const msClientId = String(entry.msClientId || entry.ms_client_id || "").trim();
    const password = String(entry.password || "").trim();
    const twoFa = String(entry.twoFaSecret || entry.two_fa_secret || "").trim();
    if (msRefreshToken) {
      return [loginId, password || "x", msRefreshToken, msClientId].filter(Boolean).join("|");
    }
    if (inboxUrl && !password && !twoFa) {
      return `${loginId}|${inboxUrl}`;
    }
    if (password || twoFa) {
      const parts = [loginId, password];
      if (twoFa) parts.push(twoFa);
      if (inboxUrl) parts.push(inboxUrl);
      return parts.join("|");
    }
    return directRaw;
  }

  saveAccountLoginCredential(entry = {}, { skipSave = false } = {}) {
    if (!entry || typeof entry !== "object") return null;
    const rawLine = this._buildCanonicalLoginRawLine(entry);
    const loginId = String(entry.loginId || entry.login_id || entry.email || "").trim();
    const email = String(entry.email || (loginId.includes("@") ? loginId : "")).trim();
    const keyEmail = (email || loginId).toLowerCase();
    const accountId = String(entry.accountId || entry.account_id || "").trim();
    if (!rawLine || (!keyEmail && !accountId)) return null;

    const cleanSharedMail = String(
      entry.sharedMailUrl || entry.shared_mail_url || this.loginVault?.lastSharedMailUrl || ""
    ).trim();
    if (cleanSharedMail) {
      this.loginVault.lastSharedMailUrl = cleanSharedMail;
    }

    const record = {
      raw_line: rawLine,
      login_id: loginId || email,
      email: email || loginId,
      password: String(entry.password || "").trim(),
      two_fa_secret: String(entry.twoFaSecret || entry.two_fa_secret || "").trim(),
      inbox_url: String(entry.inboxUrl || entry.inbox_url || "").trim(),
      inbox_provider: String(entry.inboxProvider || entry.inbox_provider || "").trim(),
      login_mode: String(entry.loginMode || entry.login_mode || "saved").trim(),
      provider: String(entry.provider || "muse_direct").trim(),
      shared_mail_url: cleanSharedMail,
      inline_proxy: String(entry.inlineProxy || entry.inline_proxy || "").trim(),
      saved_at: Math.floor(Date.now() / 1000),
    };

    if (!this.loginVault || typeof this.loginVault !== "object") {
      this.loginVault = { byEmail: {}, byAccountId: {}, lastSharedMailUrl: cleanSharedMail };
    }
    if (keyEmail) {
      this.loginVault.byEmail[keyEmail] = {
        ...(this.loginVault.byEmail[keyEmail] || {}),
        ...record,
      };
    }
    if (accountId) {
      this.loginVault.byAccountId[accountId] = {
        ...(this.loginVault.byAccountId[accountId] || {}),
        ...record,
      };
    }

    let accMutated = false;
    for (const acc of this.accounts || []) {
      if (!acc) continue;
      const matchById = accountId && String(acc.id) === accountId;
      const accEm = String(acc.email || "").trim().toLowerCase();
      const accNm = String(acc.name || "").trim().toLowerCase();
      const matchByEmail = keyEmail && (accEm === keyEmail || accNm === keyEmail);
      if (matchById || matchByEmail) {
        acc.saved_login = { ...(acc.saved_login || {}), ...record };
        this.loginVault.byAccountId[String(acc.id)] = acc.saved_login;
        accMutated = true;
      }
    }

    if (!skipSave) {
      this.saveLoginVault();
      if (accMutated) this.saveAccounts();
    }
    return { record, accMutated };
  }

  saveAccountLoginCredentialsBulk(entries = [], sharedMailUrl = "") {
    if (!Array.isArray(entries) || !entries.length) return { savedCount: 0 };
    const cleanShared = String(sharedMailUrl || "").trim();
    if (cleanShared) {
      this.loginVault.lastSharedMailUrl = cleanShared;
    }
    let savedCount = 0;
    let anyAccMutated = false;
    for (const item of entries) {
      const res = this.saveAccountLoginCredential(
        {
          ...item,
          sharedMailUrl: cleanShared || item?.sharedMailUrl || item?.shared_mail_url || "",
        },
        { skipSave: true }
      );
      if (res) {
        savedCount += 1;
        if (res.accMutated) anyAccMutated = true;
      }
    }
    if (savedCount > 0) {
      this.saveLoginVault();
      if (anyAccMutated) this.saveAccounts();
    }
    return { savedCount };
  }

  _harvestBulkLoginLinesToVault(rawText = "", sharedMailUrl = "") {
    const text = String(rawText || "").trim();
    if (!text) return 0;
    const lines = text
      .replace(/\r\n|\r|[\u2028\u2029]/g, "\n")
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith("#") && !l.startsWith("//"));
    const entries = [];
    for (const line of lines) {
      const collapsed = line.replace(/[ \t]*\|[ \t]*/g, "|");
      const firstToken = collapsed.split("|")[0]?.trim() || "";
      const isEmail = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(firstToken);
      if (!isEmail) continue;
      if (!collapsed.includes("|") && !String(sharedMailUrl || "").trim()) continue;
      const mode = /^[^|]+\|https?:\/\//i.test(collapsed)
        ? "mail_link"
        : /^[^|]+\|[^|]*\|M\./i.test(collapsed)
        ? "hotmail_oauth"
        : collapsed.split("|").length >= 3
        ? "password_2fa"
        : sharedMailUrl
        ? "shared_mail_portal"
        : "password";
      entries.push({
        rawLine: collapsed,
        loginId: firstToken,
        email: firstToken,
        loginMode: mode,
        sharedMailUrl,
      });
    }
    if (!entries.length) return 0;
    return this.saveAccountLoginCredentialsBulk(entries, sharedMailUrl).savedCount;
  }

  _reconcileLoginVaultOnStartup() {
    try {
      let vaultDirty = false;
      let accDirty = false;
      for (const acc of this.accounts || []) {
        if (!acc) continue;
        if (acc.saved_login && acc.saved_login.raw_line) {
          const emKey = String(acc.saved_login.email || acc.email || acc.name || "")
            .trim()
            .toLowerCase();
          if (emKey && !this.loginVault.byEmail[emKey]) {
            this.loginVault.byEmail[emKey] = acc.saved_login;
            vaultDirty = true;
          }
          if (!this.loginVault.byAccountId[String(acc.id)]) {
            this.loginVault.byAccountId[String(acc.id)] = acc.saved_login;
            vaultDirty = true;
          }
        } else {
          const found = this.getSavedLoginForAccount(acc);
          if (found && found.hasSaved && found.record) {
            acc.saved_login = found.record;
            accDirty = true;
          }
        }
      }
      const draftLines = String(this.settings?.uiDrafts?.bulkLoginLines || "").trim();
      const draftSharedUrl = String(this.settings?.uiDrafts?.bulkLoginSharedMailUrl || "").trim();
      if (draftLines) {
        this._harvestBulkLoginLinesToVault(draftLines, draftSharedUrl);
      } else {
        if (vaultDirty) this.saveLoginVault();
        if (accDirty) this.saveAccounts();
      }
    } catch (_err) {
      // ignore startup vault sync error
    }
  }

  getSavedLoginForAccount(accOrId) {
    const acc =
      accOrId && typeof accOrId === "object" ? accOrId : this.getAccount(String(accOrId || ""));
    if (!acc) return { hasSaved: false };
    const idKey = String(acc.id || "");
    const emKey = String(acc.email || "").trim().toLowerCase();
    const nmKey = String(acc.name || "").trim().toLowerCase();
    const rec =
      (acc.saved_login && acc.saved_login.raw_line ? acc.saved_login : null) ||
      (idKey && this.loginVault?.byAccountId?.[idKey]?.raw_line
        ? this.loginVault.byAccountId[idKey]
        : null) ||
      (emKey && this.loginVault?.byEmail?.[emKey]?.raw_line ? this.loginVault.byEmail[emKey] : null) ||
      (nmKey && this.loginVault?.byEmail?.[nmKey]?.raw_line ? this.loginVault.byEmail[nmKey] : null);
    if (!rec || !rec.raw_line) {
      return { hasSaved: false };
    }
    return {
      hasSaved: true,
      rawLine: String(rec.raw_line),
      loginMode: String(rec.login_mode || "saved"),
      sharedMailUrl: String(rec.shared_mail_url || this.loginVault?.lastSharedMailUrl || ""),
      provider: String(rec.provider || "muse_direct"),
      record: rec,
    };
  }

  getSavedLoginsForAccounts(accountIds = [], { includeAllVault = false, onlyDead = false } = {}) {
    const cleanIds = (Array.isArray(accountIds) ? accountIds : [])
      .map((x) => String(x || "").trim())
      .filter(Boolean);
    const accById = new Map((this.accounts || []).map((a) => [String(a.id), a]));

    let targetAccs = [];
    if (cleanIds.length > 0) {
      // Strictly preserve caller's exact accountIds order!
      targetAccs = cleanIds.map((id) => accById.get(id)).filter(Boolean);
    } else {
      targetAccs = [...(this.accounts || [])].filter((a) => {
        if (!a) return false;
        if (onlyDead) {
          const hasSess = (a.cookies || []).some((c) => c && c.name === "hatch_sess" && c.value);
          return a.status === "die" || a.status === "invalid" || Boolean(a.confirmed_dead) || !hasSess;
        }
        return true;
      });
    }

    const items = [];
    const rawLines = [];
    const seenLines = new Set();
    const missingEmails = [];
    let resolvedSharedMailUrl = String(this.loginVault?.lastSharedMailUrl || "");

    for (const acc of targetAccs) {
      const sv = this.getSavedLoginForAccount(acc);
      if (sv.hasSaved && sv.rawLine) {
        if (!seenLines.has(sv.rawLine)) {
          seenLines.add(sv.rawLine);
          rawLines.push(sv.rawLine);
        }
        if (sv.sharedMailUrl && !resolvedSharedMailUrl) {
          resolvedSharedMailUrl = sv.sharedMailUrl;
        }
        items.push({
          accountId: acc.id,
          email: acc.email || acc.name || acc.id,
          status: acc.status,
          rawLine: sv.rawLine,
          loginMode: sv.loginMode,
        });
      } else {
        missingEmails.push(acc.email || acc.name || acc.id);
      }
    }

    if (includeAllVault && cleanIds.length === 0) {
      for (const rec of Object.values(this.loginVault?.byEmail || {})) {
        if (rec && rec.raw_line && !seenLines.has(rec.raw_line)) {
          seenLines.add(rec.raw_line);
          rawLines.push(String(rec.raw_line));
          if (rec.shared_mail_url && !resolvedSharedMailUrl) {
            resolvedSharedMailUrl = String(rec.shared_mail_url);
          }
        }
      }
    }

    const vaultTotal = Object.keys(this.loginVault?.byEmail || {}).length;
    return {
      ok: true,
      matchedCount: rawLines.length,
      missingCount: missingEmails.length,
      missingEmails,
      linesText: rawLines.join("\n"),
      rawLines,
      sharedMailUrl: resolvedSharedMailUrl,
      vaultTotal,
      items,
    };
  }
}

module.exports = {
  Store,
  migrateLegacyDataIfNeeded,
  tryParseJsonFileSafe,
  writeFileAtomicWithFsync,
  parseCookieInput,
  parseMultiCookieInputs,
  extractSessionUuid,
  getCookieFingerprint,
  getCookieExpires,
  getMissingEssentialCookies,
  formatCleanAccountError,
  stripInternalPromptTags,
  ESSENTIAL_COOKIES,
};
