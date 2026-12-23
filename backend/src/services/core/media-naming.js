"use strict";

const fs = require("fs");
const path = require("path");

/**
 * Normalize Unicode to NFC so Vietnamese diacritics match identically across Windows, macOS, and browsers.
 */
function toNfc(str = "") {
  return String(str || "").normalize("NFC");
}

/**
 * Sanitize a filename or folder segment while preserving full Vietnamese Unicode characters.
 */
function sanitizeVietnameseSegment(raw = "", maxLen = 72) {
  let s = toNfc(raw)
    .replace(/[\r\n\t]+/g, " ")
    .replace(/[<>:"/\\|?*\x00-\x1f]+/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^[.\-–—_,\s]+|[.\-–—_,\s]+$/g, "")
    .trim();

  if (!s) return "";
  if (s.length > maxLen) {
    const sliced = s.slice(0, maxLen);
    const lastSpace = sliced.lastIndexOf(" ");
    s = (lastSpace >= Math.floor(maxLen * 0.55) ? sliced.slice(0, lastSpace) : sliced)
      .replace(/[.\-–—_,\s]+$/g, "")
      .trim();
  }
  return s;
}

/**
 * Check if a candidate title is just a technical placeholder / camera hash / internal clone tag.
 */
function isTechnicalNoiseTitle(raw = "") {
  const s = toNfc(raw).trim();
  if (!s) return true;
  if (
    /^(?:none|null|undefined|n\/a|unknown|muse_media|video|image|img|vid|char|bg|product|sample|test|clone|sao\s*chép|-+)$/i.test(
      s
    )
  ) {
    return true;
  }
  if (
    /^(?:img|vid|dsc|pxl|screenshot|photo|image|video|clone_src|clone_frame|film_consistent)[_-]?\d[\w-]*$/i.test(
      s
    )
  ) {
    return true;
  }
  if (/^[0-9a-f]{10,}$/i.test(s) || /^\d{9,}$/.test(s)) {
    return true;
  }
  return false;
}

/**
 * Strip internal prompt wrappers, clone tags, URLs, timestamps, and "sao chép" labels to extract a clean Vietnamese title.
 */
function extractCleanVietnameseTitle({
  outputTitle = "",
  productTitle = "",
  prompt = "",
  expect = "video",
  sourceView = "",
} = {}) {
  const stripPromptNoise = (input = "") => {
    let txt = toNfc(input);
    txt = txt.replace(/\.(?:mp4|webm|mov|png|jpe?g|webp|gif)$/i, "");
    txt = txt.replace(/https?:\/\/\S+/gi, " ");
    txt = txt.replace(/\[\[?[^\]]{2,120}\]?\]/g, " ");
    txt = txt.replace(/\b\d+\s*-\s*\d+\s*s\s*:\s*/gi, " ");
    // Never include "Video Sản Phẩm", "Video Sao Chép", "Sao chép", or "Clone" tags in saved video titles
    txt = txt
      .replace(/^\s*video\s+sản\s+phẩm\s*[-:–—]?\s*/i, " ")
      .replace(/\bvideo\s+sản\s+phẩm\s*[-:–—]\s*/gi, " ")
      .replace(/\b(?:video\s+sao\s+chép|sao\s+chép\s+bố\s+cục(?:\s*1:1)?|sao\s+chép|clone\s+1:1|clone\s+pro\s+max|clone_src_\S+|clone)\b/gi, " ")
      .replace(
        /\b(?:MULTI-SCENE|EXACT_CLONE|STORYBOARD|CONTINUITY[\s_-]*LOCK(?:ED)?|SHOT[\s_-]*DNA|PRODUCT[\s_-]*IDENTITY[\s_-]*LOCK)[^\n.]*/gi,
        " "
      )
      .replace(/⏳\s*Đang tải ngầm[^.\n]*/gi, " ")
      .replace(/🎙️?\s*Giọng nói bắt buộc[^.\n]*/gi, " ");
    const firstLine =
      txt
        .split(/[\r\n]+/)
        .map((l) => l.trim())
        .find((l) => l.length >= 3) || txt;
    const firstClause = firstLine.split(/[.!?;|•]+/)[0] || firstLine;
    return sanitizeVietnameseSegment(firstClause, 64);
  };

  const cleanProd = stripPromptNoise(productTitle);
  if (cleanProd && !isTechnicalNoiseTitle(cleanProd)) {
    return cleanProd;
  }

  const cleanOut = stripPromptNoise(outputTitle);
  if (cleanOut && !isTechnicalNoiseTitle(cleanOut)) {
    return cleanOut;
  }

  const cleanPrompt = stripPromptNoise(prompt);
  if (cleanPrompt && !isTechnicalNoiseTitle(cleanPrompt)) {
    if (!/^Tạo video giới thiệu sản phẩm tự nhiên/i.test(cleanPrompt)) {
      return cleanPrompt;
    }
  }

  if (sourceView === "consistent") return "Cảnh Phim Đồng Nhất";
  if (expect === "image" || sourceView === "images") return "Ảnh Tạo Tự Động";
  return "Video Hoàn Chỉnh";
}

function formatOrderNumber(num, totalCount = 0) {
  const n = Math.max(0, Math.floor(Number(num) || 0));
  const width = Math.max(2, String(Math.max(n, Number(totalCount) || 0)).length);
  return String(n).padStart(width, "0");
}

function formatLocalDateFolder(d = new Date()) {
  const dt = d instanceof Date && !Number.isNaN(d.getTime()) ? d : new Date();
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const day = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function formatLocalTimeTag(d = new Date()) {
  const dt = d instanceof Date && !Number.isNaN(d.getTime()) ? d : new Date();
  const hh = String(dt.getHours()).padStart(2, "0");
  const mm = String(dt.getMinutes()).padStart(2, "0");
  return `${hh}h${mm}`;
}

/**
 * Resolve a clean per-day + per-run subfolder inside mediaDir when runFolder is specified.
 * Example: mediaDir/2026-12-13/Chảo Chống Dính  or  mediaDir/2026-12-13/Đợt Chạy 15h10
 */
function resolveRunOutputDirectory(mediaDir = "", runFolder = "", runDate = "") {
  if (!mediaDir) return { targetDir: "", relFolder: "" };
  const rawFolder = toNfc(runFolder).replace(/\\/g, "/").trim();
  if (!rawFolder) {
    return { targetDir: mediaDir, relFolder: "" };
  }

  const parts = rawFolder
    .split("/")
    .map((p) => sanitizeVietnameseSegment(p, 58))
    .filter((p) => p && p !== "." && p !== "..");

  let datePart = sanitizeVietnameseSegment(runDate, 20);
  let runNamePart = "";

  if (parts.length >= 2 && /^\d{4}-\d{2}-\d{2}$/.test(parts[0])) {
    datePart = parts[0];
    runNamePart = parts.slice(1).join(" - ");
  } else if (parts.length === 1 && /^\d{4}-\d{2}-\d{2}$/.test(parts[0])) {
    datePart = parts[0];
    runNamePart = `Đợt Chạy ${formatLocalTimeTag()}`;
  } else {
    if (!datePart || !/^\d{4}-\d{2}-\d{2}$/.test(datePart)) {
      datePart = formatLocalDateFolder();
    }
    runNamePart = parts.join(" - ") || `Đợt Chạy ${formatLocalTimeTag()}`;
  }

  const safeDate = sanitizeVietnameseSegment(datePart, 20) || formatLocalDateFolder();
  const safeRun = sanitizeVietnameseSegment(runNamePart, 58) || `Đợt Chạy ${formatLocalTimeTag()}`;
  const relFolder = `${safeDate}/${safeRun}`;
  const targetDir = path.join(mediaDir, safeDate, safeRun);
  fs.mkdirSync(targetDir, { recursive: true });
  return { targetDir, relFolder, dateFolder: safeDate, runName: safeRun };
}

function buildMediaUrlFromRelPath(relPath = "") {
  const cleanRel = toNfc(relPath)
    .replace(/\\/g, "/")
    .split("/")
    .map((s) => s.trim())
    .filter((s) => s && s !== "." && s !== "..");
  if (!cleanRel.length) return "";
  return `/v1/media/${cleanRel.map((s) => encodeURIComponent(s)).join("/")}`;
}

function safeDecodeUriSegment(seg = "") {
  try {
    return decodeURIComponent(seg);
  } catch (_e) {
    return String(seg || "");
  }
}

/**
 * Recursively list all valid media files inside mediaDir (root + date/run subfolders).
 */
function listAllMediaFilesRecursive(mediaDir = "", maxDepth = 4) {
  const results = [];
  if (!mediaDir || !fs.existsSync(mediaDir)) return results;
  const validExts = new Set([".png", ".jpg", ".jpeg", ".webp", ".mp4", ".webm"]);

  const walk = (absDir, relPrefix, depth) => {
    if (depth > maxDepth) return;
    let entries = [];
    try {
      entries = fs.readdirSync(absDir, { withFileTypes: true });
    } catch (_e) {
      return;
    }
    for (const ent of entries) {
      const name = ent.name;
      if (!name || name.startsWith(".") || /\.tmp$/i.test(name)) continue;
      const fullPath = path.join(absDir, name);
      const relPath = relPrefix ? `${relPrefix}/${toNfc(name)}` : toNfc(name);
      if (ent.isDirectory()) {
        if (/^(?:clone_cache|vieneu_voices|chrome-profiles)$/i.test(name)) continue;
        walk(fullPath, relPath, depth + 1);
      } else if (ent.isFile()) {
        if (/^clone_src_/i.test(name)) continue;
        const ext = path.extname(name).toLowerCase();
        if (!validExts.has(ext)) continue;
        try {
          const st = fs.statSync(fullPath);
          const relParts = relPath.split("/");
          const folderRel = relParts.length > 1 ? relParts.slice(0, -1).join("/") : "";
          const dateFolder = relParts.length >= 2 && /^\d{4}-\d{2}-\d{2}$/.test(relParts[0]) ? relParts[0] : "";
          const runFolderLabel =
            relParts.length >= 3
              ? relParts.slice(1, -1).join(" / ")
              : relParts.length === 2
                ? relParts[0]
                : "";
          results.push({
            name: relPath, // relative POSIX path (works as unique ID & URL key)
            basename: toNfc(name),
            fullPath,
            folderRel,
            dateFolder,
            runFolderLabel,
            ext,
            type: [".mp4", ".webm"].includes(ext) ? "video" : "image",
            size: st.size,
            mtimeMs: st.mtimeMs,
            created_at: Math.floor(st.mtimeMs / 1000),
          });
        } catch (_stErr) {
          // ignore
        }
      }
    }
  };

  walk(mediaDir, "", 0);
  return results;
}

/**
 * Resolve a requested media URL suffix or relative/bare filename safely inside mediaDir,
 * handling URL encoding, subfolders (YYYY-MM-DD/RunName/file.mp4), and NFC/NFD Unicode differences.
 */
function resolveSafeMediaPath(mediaDir = "", rawInput = "") {
  if (!mediaDir || !rawInput) return null;
  const rootResolved = path.resolve(mediaDir);
  const cleanedRaw = String(rawInput || "")
    .split("?")[0]
    .replace(/^\/?(?:v1\/media\/|admin\/media\/)/i, "")
    .replace(/\\/g, "/");

  const segments = cleanedRaw
    .split("/")
    .map((s) => toNfc(safeDecodeUriSegment(s)).trim())
    .filter((s) => s && s !== "." && s !== "..");

  if (!segments.length) return null;

  const candidateAbs = path.resolve(rootResolved, ...segments);
  if (
    candidateAbs !== rootResolved &&
    candidateAbs.startsWith(rootResolved + path.sep) &&
    fs.existsSync(candidateAbs)
  ) {
    try {
      if (fs.statSync(candidateAbs).isFile()) {
        return {
          fullPath: candidateAbs,
          relPath: segments.join("/"),
          basename: segments[segments.length - 1],
        };
      }
    } catch (_e) {
      // fall through
    }
  }

  // Fallback: NFC-normalized recursive match (handles macOS/Windows NFD vs NFC or bare filename inside a subfolder)
  const wantedRelNfc = segments.join("/").toLowerCase();
  const wantedBaseNfc = segments[segments.length - 1].toLowerCase();
  const allFiles = listAllMediaFilesRecursive(rootResolved, 4);

  const exactRel = allFiles.find((f) => f.name.toLowerCase() === wantedRelNfc);
  if (exactRel) {
    return {
      fullPath: exactRel.fullPath,
      relPath: exactRel.name,
      basename: exactRel.basename,
    };
  }

  const byBase = allFiles
    .filter((f) => f.basename.toLowerCase() === wantedBaseNfc)
    .sort((a, b) => b.mtimeMs - a.mtimeMs);
  if (byBase.length > 0) {
    return {
      fullPath: byBase[0].fullPath,
      relPath: byBase[0].name,
      basename: byBase[0].basename,
    };
  }

  return null;
}

function resolveUniqueFileInDir(dirPath, baseName, ext) {
  const safeExt = ext.startsWith(".") ? ext : `.${ext}`;
  const trimmedBase = sanitizeVietnameseSegment(baseName, 118) || "01 - Video Đã Tạo";
  if (!dirPath) return `${trimmedBase}${safeExt}`;
  let candidate = `${trimmedBase}${safeExt}`;
  if (!fs.existsSync(path.join(dirPath, candidate))) {
    return candidate;
  }
  let idx = 2;
  while (idx < 9999) {
    candidate = `${trimmedBase} (Bản ${idx})${safeExt}`;
    if (!fs.existsSync(path.join(dirPath, candidate))) {
      return candidate;
    }
    idx += 1;
  }
  return `${trimmedBase} (${Date.now().toString().slice(-4)})${safeExt}`;
}

function nextAutoOrderInDir(dirPath = "") {
  if (!dirPath || !fs.existsSync(dirPath)) return 1;
  try {
    const names = fs.readdirSync(dirPath).filter((n) => {
      if (/^clone_src_/i.test(n)) return false;
      const ext = path.extname(n).toLowerCase();
      return [".mp4", ".webm", ".png", ".jpg", ".jpeg", ".webp"].includes(ext);
    });
    let maxExplicit = 0;
    for (const n of names) {
      const m = n.match(/^(\d{1,4})\s*[-_.]/);
      if (m) {
        const val = Number(m[1]);
        if (Number.isFinite(val) && val > maxExplicit) maxExplicit = val;
      }
    }
    return Math.max(names.length + 1, maxExplicit + 1, 1);
  } catch (_err) {
    return 1;
  }
}

/**
 * Build a sequentially numbered, clearly named Vietnamese filename (NEVER containing "Sao Chép").
 */
function buildSequentialVietnameseFilename({
  mediaDir = "",
  runFolder = "",
  expect = "video",
  ext = ".mp4",
  orderIndex = 0,
  totalCount = 0,
  sourceView = "",
  preferredTitle = "",
  outputTitle = "",
  prompt = "",
} = {}) {
  const { targetDir } = runFolder
    ? resolveRunOutputDirectory(mediaDir, runFolder)
    : { targetDir: mediaDir };

  const parsedOrder = Math.floor(Number(orderIndex) || 0);
  const seqNum = parsedOrder > 0 ? parsedOrder : nextAutoOrderInDir(targetDir);
  const seqStr = formatOrderNumber(seqNum, totalCount);

  const viTitle = extractCleanVietnameseTitle({
    outputTitle,
    productTitle: preferredTitle,
    prompt,
    expect,
    sourceView,
  });

  let typeLabel = "";
  if (sourceView === "consistent") {
    typeLabel = `Video Đồng Nhất Ô ${seqStr}`;
  } else if (expect === "image" || sourceView === "images") {
    typeLabel = "Ảnh AI";
  }

  const genericFallbacks = new Set([
    "Cảnh Phim Đồng Nhất",
    "Ảnh Tạo Tự Động",
    "Video Hoàn Chỉnh",
  ]);
  let baseName = "";
  if (!viTitle || genericFallbacks.has(viTitle) || (typeLabel && viTitle.toLowerCase() === typeLabel.toLowerCase())) {
    baseName = typeLabel ? `${seqStr} - ${typeLabel}` : `${seqStr} - Video Đã Tạo ${seqStr}`;
  } else if (!typeLabel) {
    // Number + Product / Video name directly (e.g. "01 - Bình Giữ Nhiệt Inox 304.mp4") — never include "Video Sản Phẩm"
    baseName = `${seqStr} - ${viTitle}`;
  } else {
    baseName = `${seqStr} - ${typeLabel} - ${viTitle}`;
  }

  return resolveUniqueFileInDir(targetDir, baseName, ext);
}

/**
 * Build a clean Vietnamese filename for merged long films in Video Đồng Nhất.
 */
function buildMergedFilmVietnameseFilename({
  mediaDir = "",
  runFolder = "",
  mergedCount = 2,
  title = "",
  ext = ".mp4",
} = {}) {
  const { targetDir } = runFolder
    ? resolveRunOutputDirectory(mediaDir, runFolder)
    : { targetDir: mediaDir };

  const cleanCustom = sanitizeVietnameseSegment(
    String(title || "").replace(/\(\s*\d+\s*Cảnh\s*\)/gi, ""),
    64
  );
  const hasCustom =
    cleanCustom &&
    !/^Phim Đồng Nhất$/i.test(cleanCustom) &&
    !/^Phim Video Đồng Nhất$/i.test(cleanCustom) &&
    !/^Test Consistent Film$/i.test(cleanCustom);
  const baseName = hasCustom
    ? `00 - Phim Đồng Nhất - ${cleanCustom} (${mergedCount} Cảnh)`
    : `00 - Phim Đồng Nhất Hoàn Chỉnh (${mergedCount} Cảnh)`;
  return resolveUniqueFileInDir(targetDir, baseName, ext);
}

/**
 * Parse any media filename (including subfolder paths & legacy vid_... / img_...) into
 * sequential order metadata and a clean Vietnamese display & export filename (without "Sao Chép").
 */
function describeMediaFileInVietnamese(filename = "", fallbackOrder = 1, totalCount = 0) {
  const safeName = path.basename(toNfc(filename).replace(/\\/g, "/").trim());
  const parsed = path.parse(safeName);
  const ext = parsed.ext || ".mp4";
  const isVideo = [".mp4", ".webm", ".mov"].includes(ext.toLowerCase());
  const rawBase = parsed.name || "";

  const explicitMatch = rawBase.match(/^(\d{1,4})\s*-\s*(.+)$/);
  if (explicitMatch) {
    const orderNum = Number(explicitMatch[1]);
    // Strip legacy "Video Sản Phẩm - " and "Video Sao Chép - " prefixes so saved videos show "<số> - <tên sản phẩm>" directly
    const cleanedRest = explicitMatch[2]
      .replace(/^Video\s+Sản\s+Phẩm\s*-\s*/i, "")
      .replace(/^Video\s+Sản\s+Phẩm$/i, "Video Đã Tạo")
      .replace(/^Video\s+Sao\s+Chép\s*-\s*/i, "")
      .replace(/^Video\s+Sao\s+Chép$/i, "Video Đã Tạo");
    const restTitle =
      sanitizeVietnameseSegment(cleanedRest, 96) || (isVideo ? "Video Đã Tạo" : "Ảnh Đã Tạo");
    const seqStr = formatOrderNumber(orderNum, totalCount);
    return {
      orderNum,
      hasExplicitOrder: true,
      displayTitleVi: `${seqStr} - ${restTitle}`,
      exportFilenameVi: `${seqStr} - ${restTitle}${ext}`,
    };
  }

  const seqStr = formatOrderNumber(fallbackOrder, totalCount);
  if (/^film_consistent_/i.test(rawBase)) {
    const title = "Phim Đồng Nhất Ghép Hoàn Chỉnh";
    return {
      orderNum: 0,
      hasExplicitOrder: false,
      displayTitleVi: `00 - ${title}`,
      exportFilenameVi: `00 - ${title}${ext}`,
    };
  }

  if (/^(?:vid|img)_\d{10,}_[0-9a-f]+$/i.test(rawBase)) {
    const label = isVideo ? `Video Đã Tạo Luồng ${seqStr}` : `Ảnh AI Đã Tạo ${seqStr}`;
    return {
      orderNum: fallbackOrder,
      hasExplicitOrder: false,
      displayTitleVi: `${seqStr} - ${label}`,
      exportFilenameVi: `${seqStr} - ${label}${ext}`,
    };
  }

  const cleanedLegacy = sanitizeVietnameseSegment(
    rawBase
      .replace(/_\d{4}$/, "")
      .replace(/\b(?:Video\s+Sản\s+Phẩm|Video\s+Sao\s+Chép|Sao\s+Chép)\b/gi, ""),
    80
  );
  const finalTitle =
    cleanedLegacy && !isTechnicalNoiseTitle(cleanedLegacy)
      ? isVideo
        ? cleanedLegacy
        : `Ảnh AI - ${cleanedLegacy}`
      : isVideo
        ? `Video Đã Tạo Luồng ${seqStr}`
        : `Ảnh AI Đã Tạo ${seqStr}`;

  return {
    orderNum: fallbackOrder,
    hasExplicitOrder: false,
    displayTitleVi: `${seqStr} - ${finalTitle}`,
    exportFilenameVi: `${seqStr} - ${finalTitle}${ext}`,
  };
}

module.exports = {
  toNfc,
  sanitizeVietnameseSegment,
  extractCleanVietnameseTitle,
  formatOrderNumber,
  formatLocalDateFolder,
  formatLocalTimeTag,
  resolveRunOutputDirectory,
  buildMediaUrlFromRelPath,
  listAllMediaFilesRecursive,
  resolveSafeMediaPath,
  buildSequentialVietnameseFilename,
  buildMergedFilmVietnameseFilename,
  describeMediaFileInVietnamese,
};
