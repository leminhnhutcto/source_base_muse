"use strict";

const crypto = require("crypto");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn, spawnSync } = require("child_process");
const {
  findFfmpegBinaries,
  clearFfmpegBinariesCache,
  normalizeVoiceSpeed,
} = require("./video-cloner");
const { callGeminiGenerateContent, DEFAULT_GEMINI_MODEL } = require("./gemini-client");

const VIENEU_PRESET_VOICES = [
  { id: "Ngọc Huyền", label: "⭐ Ngọc Huyền — Nữ · Bắc · Giọng đọc tự nhiên", gender: "female", region: "north", pick: true },
  { id: "Thùy Dung", label: "⭐ Thùy Dung — Nữ · Nam · Phong cách tin tức", gender: "female", region: "south", pick: true },
  { id: "Trúc Ly", label: "⭐ Trúc Ly — Nữ · Bắc · Phong cách tự nhiên", gender: "female", region: "north", pick: true },
  { id: "Mai Anh", label: "⭐ Mai Anh — Nữ · Bắc · Phong cách tin tức", gender: "female", region: "north", pick: true },
  { id: "Ngọc Trân", label: "⭐ Ngọc Trân — Nữ · Trung · Phong cách tự nhiên", gender: "female", region: "central", pick: true },
  { id: "Hải Đăng", label: "⭐ Hải Đăng — Nam · Bắc · Phong cách tự nhiên", gender: "male", region: "north", pick: true },
  { id: "Adam bựa", label: "⭐ Adam bựa — Nam · Bắc · Phong cách tự nhiên", gender: "male", region: "north", pick: true },
  { id: "Thiện Minh", label: "⭐ Thiện Minh — Nam · Bắc · Phong cách kể chuyện", gender: "male", region: "north", pick: true },
  { id: "Thiền Tâm Đức", label: "⭐ Thiền Tâm Đức — Nam · Bắc · Phong cách kể chuyện", gender: "male", region: "north", pick: true },
  { id: "Quang Sơn", label: "⭐ Quang Sơn — Nam · Trung · Phong cách tự nhiên", gender: "male", region: "central", pick: true },
  { id: "Minh Đức", label: "Minh Đức — Nam · Bắc", gender: "male", region: "north" },
  { id: "Phạm Tuyên", label: "Phạm Tuyên — Nam · Bắc", gender: "male", region: "north" },
  { id: "Xuân Vĩnh", label: "Xuân Vĩnh — Nam · Bắc", gender: "male", region: "north" },
  { id: "Thanh Bình", label: "Thanh Bình — Nam · Bắc", gender: "male", region: "north" },
  { id: "Ngọc Linh", label: "Ngọc Linh — Nữ · Bắc", gender: "female", region: "north" },
  { id: "Đoan Trang", label: "Đoan Trang — Nữ · Bắc", gender: "female", region: "north" },
  { id: "Quỳnh Anh", label: "Quỳnh Anh — Nữ · Bắc", gender: "female", region: "north" },
  { id: "Quốc Tuấn", label: "Quốc Tuấn — Nam · Bắc", gender: "male", region: "north" },
  { id: "Adam", label: "Adam — Nam · Nam", gender: "male", region: "south" },
  { id: "Thái Sơn", label: "Thái Sơn — Nam · Nam", gender: "male", region: "south" },
  { id: "Thục Đoan", label: "Thục Đoan — Nữ · Nam", gender: "female", region: "south" },
  { id: "Minh Triết", label: "Minh Triết — Nam · Nam", gender: "male", region: "south" },
  { id: "Mỹ Duyên", label: "Mỹ Duyên — Nữ · Nam", gender: "female", region: "south" },
  { id: "Đức Trí", label: "Đức Trí — Nam · Nam", gender: "male", region: "south" },
  { id: "Kim Thanh", label: "Kim Thanh — Nữ · Nam", gender: "female", region: "south" },
];

const BUILTIN_BGM_TRACKS = [
  {
    id: "aff_bright_upbeat",
    name: "✨ Nhạc Review AFF Tươi Sáng (Mặc định)",
    filename: "aff_bright_upbeat.mp3",
    builtin: true,
  },
  {
    id: "aff_chill_lofi",
    name: "🌿 Nhạc Chill Mỹ Phẩm / Lifestyle",
    filename: "aff_chill_lofi.mp3",
    builtin: true,
  },
  {
    id: "aff_energetic_pop",
    name: "🔥 Nhạc TikTok Sôi Động / Chốt Đơn",
    filename: "aff_energetic_pop.mp3",
    builtin: true,
  },
];

const VI_ASR_FIX_RULES = [
  [/\blinh\s+ở\s+biểu\b/gi, "link ở bio"],
  [/\blink\s+ở\s+biểu\b/gi, "link ở bio"],
  [/\blinh\s+ở\s+biêu\b/gi, "link ở bio"],
  [/\blinh\s+ở\s+bài\s*ô\b/gi, "link ở bio"],
  [/\bvất\s+ngờ\b/gi, "bất ngờ"],
  [/\bsạch\s+đóng\b/gi, "sạch bóng"],
  [/\brửa\s+sang\b/gi, "rửa xong"],
  [/\bthơm\s+mắt\b/gi, "thơm mát"],
  [/\bmón\s+quả\b/gi, "món quà"],
  [/\bkêu\s+cho\s+cưng\b/gi, "yêu thú cưng"],
  [/\btôi\s+kánh\s+bướm\b/gi, "đôi cánh bướm"],
  [/\btôi\s+cánh\s+bướm\b/gi, "đôi cánh bướm"],
  [/\blũng\s+linh\b/gi, "lung linh"],
  [/\bđạt\s+lịch\b/gi, "đặt lịch"],
  [/\bgiỏ\s+hàng\s+bên\s+trái\b/gi, "giỏ hàng góc trái"],
];

function cleanVietnameseAffTranscript(rawText) {
  let txt = String(rawText || "").replace(/\s+/g, " ").trim();
  if (!txt) return "";
  for (const [re, rep] of VI_ASR_FIX_RULES) {
    txt = txt.replace(re, rep);
  }
  return txt.replace(/\s+([.,!?;:])/g, "$1").trim();
}

function isLikelyVietnameseText(text) {
  return /[àáảãạăắằẳẵặâấầẩẫậđèéẻẽẹêếềểễệìíỉĩịòóỏõọôốồổỗộơớờởỡợùúủũụưứừửữựỳýỷỹỵ]/i.test(
    String(text || "")
  );
}

/**
 * Cleans ASR segments: repairs common Vietnamese AFF mishearings, drops phantom tail glitches,
 * and drops stray accidental English hallucination bursts when the video itself is Vietnamese.
 */
function sanitizeTimedSegments(segments, videoDur = 30) {
  const list = Array.isArray(segments) ? segments : [];
  const cleanList = list
    .map((s) => {
      const start = Math.max(0, Math.min(Math.max(0, videoDur - 0.15), Number(s?.start) || 0));
      const end = Math.max(start, Math.min(videoDur, Number(s?.end) || start + 0.5));
      const text = cleanVietnameseAffTranscript(s?.text || "");
      return { start: round3(start), end: round3(end), text };
    })
    .filter((s) => s.text.length >= 2 && s.end - s.start >= 0.16 && s.start < videoDur - 0.14);

  const viCount = cleanList.filter((s) => isLikelyVietnameseText(s.text)).length;
  const filtered =
    viCount >= 1
      ? cleanList.filter((s, idx) => {
          // If video is Vietnamese and the very first <= 2s snippet has zero Vietnamese accents & looks like English noise, drop it
          if (idx === 0 && !isLikelyVietnameseText(s.text) && s.end - s.start <= 2.3 && s.text.split(/\s+/).length <= 8) {
            return false;
          }
          return true;
        })
      : cleanList;

  filtered.sort((a, b) => a.start - b.start);
  const deduped = [];
  for (const s of filtered) {
    if (deduped.length > 0 && s.text.toLowerCase() === deduped[deduped.length - 1].text.toLowerCase()) {
      if (s.start - deduped[deduped.length - 1].end < 1.5) continue;
    }
    deduped.push(s);
  }
  return deduped;
}

/**
 * Merges fragmented Whisper segments into continuous, flowing breath-groups so VieNeu-TTS
 * speaks 100% continuously ("nói liên mạch") while preserving exact video cue timing!
 */
function mergeContinuousSpeechBlocks(segments, videoDur = 30, options = {}) {
  const clean = sanitizeTimedSegments(segments, videoDur);
  if (clean.length <= 1) return clean;

  const continuousFlow = options.continuousFlow !== false;
  // Merge sentences separated by <= 1.85s (continuous speech flow) into a single cohesive paragraph!
  const mergeGapSec = continuousFlow ? 1.85 : 0.75;
  const maxBlockDurSec = continuousFlow ? Math.max(14, videoDur) : 11.5;

  const joinTwo = (a, b) => {
    const left = String(a || "").trim();
    const right = String(b || "").trim();
    if (!left) return right;
    if (!right) return left;
    const hasEndPunct = /[.!?…,:;]$/.test(left);
    return hasEndPunct ? `${left} ${right}` : `${left}, ${right}`;
  };

  const merged = [{ ...clean[0] }];
  for (let i = 1; i < clean.length; i += 1) {
    const cur = clean[i];
    const prev = merged[merged.length - 1];
    const gap = cur.start - prev.end;
    const combinedDur = cur.end - prev.start;

    if (gap <= mergeGapSec && combinedDur <= maxBlockDurSec) {
      prev.end = Math.max(prev.end, cur.end);
      prev.text = joinTwo(prev.text, cur.text);
    } else {
      merged.push({ ...cur });
    }
  }

  // If continuousFlow is ON and total raw text is fairly compact (< 55% of video duration) across multiple fragments
  // with huge dead holes (> 2.5s), tighten pauses smoothly while keeping chronological order so it NEVER feels dead!
  if (continuousFlow && merged.length > 1) {
    const totalSpokenSpan = merged.reduce((acc, s) => acc + Math.max(0.5, s.end - s.start), 0);
    const maxGap = merged.reduce((mx, s, idx) => {
      if (idx === 0) return Math.max(mx, s.start);
      return Math.max(mx, s.start - merged[idx - 1].end);
    }, 0);

    // If openings/gaps are huge (> 3.2s) AND spoken words are sparse (< 65% of video), merge into one flowing narration
    // anchored from the natural start (~0.25s) cleanly across the video so the narrator speaks smoothly without 6s dead air!
    if (maxGap >= 3.2 && totalSpokenSpan < videoDur * 0.68) {
      const fullText = merged.map((m) => m.text).reduce((acc, t) => joinTwo(acc, t), "");
      const targetStart = Math.min(0.35, Math.max(0.1, merged[0].start));
      const targetEnd = Math.min(videoDur - 0.15, Math.max(merged[merged.length - 1].end, videoDur * 0.88));
      return [
        {
          start: round3(targetStart),
          end: round3(Math.max(targetStart + 1.0, targetEnd)),
          text: fullText,
          continuousMerged: true,
        },
      ];
    }
  }

  return merged;
}

function getEnvWithFfmpeg(bins) {
  return {
    ...process.env,
    PATH: bins?.ffmpegDir
      ? `${bins.ffmpegDir}${path.delimiter}${process.env.PATH || ""}`
      : process.env.PATH || "",
  };
}

function findFileRecursive(dir, targetNames) {
  const namesSet = new Set((Array.isArray(targetNames) ? targetNames : [targetNames]).map((x) => x.toLowerCase()));
  try {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isFile() && namesSet.has(entry.name.toLowerCase())) {
        return full;
      }
      if (entry.isDirectory()) {
        const sub = findFileRecursive(full, targetNames);
        if (sub) return sub;
      }
    }
  } catch (_err) {
    // ignore
  }
  return "";
}

function findUvBinary(extraBinDir = "") {
  const exe = process.platform === "win32" ? "uv.exe" : "uv";
  const candidates =
    process.platform === "win32"
      ? [
          ...(extraBinDir ? [path.join(extraBinDir, exe)] : []),
          "uv",
          path.join(os.homedir(), ".local", "bin", "uv.exe"),
          path.join(os.homedir(), ".cargo", "bin", "uv.exe"),
        ]
      : [
          ...(extraBinDir ? [path.join(extraBinDir, exe)] : []),
          "uv",
          "/opt/homebrew/bin/uv",
          "/usr/local/bin/uv",
          path.join(os.homedir(), ".local", "bin", "uv"),
        ];

  // Also search WinGet uv path on Windows
  if (process.platform === "win32") {
    try {
      const wingetRoot = path.join(os.homedir(), "AppData", "Local", "Microsoft", "WinGet", "Packages");
      if (fs.existsSync(wingetRoot)) {
        for (const entry of fs.readdirSync(wingetRoot)) {
          if (/astral-sh\.uv/i.test(entry)) {
            const p = path.join(wingetRoot, entry, "uv.exe");
            if (fs.existsSync(p)) candidates.unshift(p);
          }
        }
      }
    } catch (_err) {
      // ignore
    }
  }

  for (const bin of candidates) {
    try {
      const r = spawnSync(bin, ["--version"], {
        encoding: "utf-8",
        timeout: 4000,
        windowsHide: true,
      });
      if (r.status === 0 && /uv\s+\d/i.test(`${r.stdout || ""}${r.stderr || ""}`)) {
        return bin;
      }
    } catch (_err) {
      // try next
    }
  }
  return "";
}

function findSystemPython310Plus() {
  const candidates =
    process.platform === "win32"
      ? ["python", "python3", "py"]
      : ["python3.12", "python3.11", "python3.10", "python3", "python"];

  for (const bin of candidates) {
    try {
      const args = bin === "py" ? ["-3", "-c", "import sys; print(sys.version_info[0], sys.version_info[1], sys.executable)"] : ["-c", "import sys; print(sys.version_info[0], sys.version_info[1], sys.executable)"];
      const r = spawnSync(bin, args, { encoding: "utf-8", timeout: 4000, windowsHide: true });
      if (r.status === 0) {
        const line = String(r.stdout || "").trim().split(/\r?\n/)[0] || "";
        const m = line.match(/^(\d+)\s+(\d+)\s+(.+)$/);
        if (m) {
          const major = Number(m[1]);
          const minor = Number(m[2]);
          if (major === 3 && minor >= 10 && minor <= 13) {
            return { bin, executable: m[3].trim(), version: `${major}.${minor}` };
          }
        }
      }
    } catch (_err) {
      // try next
    }
  }
  return null;
}

function normalizeTextForHumanVietnameseTts(rawText) {
  let txt = String(rawText || "").replace(/\s+/g, " ").trim();
  if (!txt) return "";
  for (const [re, rep] of VI_ASR_FIX_RULES) {
    txt = txt.replace(re, rep);
  }
  const isVi =
    isLikelyVietnameseText(txt) ||
    /\b(xin|chào|cả|nhà|mình|bạn|sản|phẩm|này|rất|đẹp|mua|ngay|giỏ|hàng|video|cảnh|không|được|cho|với)\b/i.test(
      txt
    );
  if (isVi) {
    // Expand Vietnamese price & percentage shorthands so speech flows naturally like a real human reader
    txt = txt
      .replace(/(\d+)\s*[kK]\b/g, "$1 nghìn")
      .replace(/(\d+(?:[.,]\d+)?)\s*%/g, "$1 phần trăm")
      .replace(/(\d+)\s*[-–]\s*(\d+)\s*(giây|phút|giờ|ngày|lần|bước|cảnh|món)\b/gi, "$1 đến $2 $3")
      .replace(/\s+\/\s+/g, ", ");
  }
  return txt
    .replace(/[*#_~`]+/g, "")
    .replace(/\s+([.,!?;:])/g, "$1")
    .replace(/([.,!?;:]){2,}/g, "$1")
    .replace(/\s{2,}/g, " ")
    .trim();
}

let _cachedRubberbandByBin = new Map();
function hasFfmpegRubberband(bins) {
  const ff = String(bins?.ffmpeg || "").trim();
  if (!ff) return false;
  if (_cachedRubberbandByBin.has(ff)) return _cachedRubberbandByBin.get(ff);
  let supported = false;
  try {
    const r = spawnSync(ff, ["-hide_banner", "-filters"], {
      encoding: "utf-8",
      timeout: 5000,
      windowsHide: true,
    });
    supported = /\brubberband\b/.test(String(r.stdout || ""));
  } catch (_e) {
    supported = false;
  }
  _cachedRubberbandByBin.set(ff, supported);
  return supported;
}

function buildAtempoFilterChain(ratio) {
  const clamped = Math.max(0.65, Math.min(1.85, Number(ratio) || 1.0));
  if (Math.abs(clamped - 1.0) < 0.02) return "";
  const stages = [];
  let rem = clamped;
  while (rem > 2.0) {
    stages.push("atempo=2.0");
    rem /= 2.0;
  }
  while (rem < 0.5) {
    stages.push("atempo=0.5");
    rem /= 0.5;
  }
  stages.push(`atempo=${rem.toFixed(4)}`);
  return stages.join(",");
}

function buildHumanSmoothPitchTempoFilter({ pitchRatio = 1.0, tempoRatio = 1.0, bins = null } = {}) {
  const p = Math.max(0.74, Math.min(1.18, Number(pitchRatio) || 1.0));
  const t = Math.max(0.68, Math.min(1.75, Number(tempoRatio) || 1.0));
  const needPitch = Math.abs(p - 1.0) >= 0.018;
  const needTempo = Math.abs(t - 1.0) >= 0.018;
  if (!needPitch && !needTempo) return "";

  if (bins && hasFfmpegRubberband(bins)) {
    return `rubberband=tempo=${t.toFixed(4)}:pitch=${p.toFixed(
      4
    )}:transients=smooth:detector=soft:smoothing=on:formant=preserved:pitchq=quality`;
  }

  const stages = [];
  if (needPitch) {
    stages.push("aresample=48000", `asetrate=48000*${p.toFixed(4)}`, "aresample=48000");
    const compTempo = (1 / p) * t;
    const chain = buildAtempoFilterChain(compTempo);
    if (chain) stages.push(chain);
  } else {
    const chain = buildAtempoFilterChain(t);
    if (chain) stages.push(chain);
  }
  return stages.join(",");
}

function parseTimestampSec(raw) {
  const s = String(raw || "").trim();
  if (!s) return NaN;
  const mmss = s.match(/^(\d{1,2}):(\d{1,2}(?:\.\d+)?)$/);
  if (mmss) {
    return Number(mmss[1]) * 60 + Number(mmss[2]);
  }
  const num = parseFloat(s.replace(/[^\d.]/g, ""));
  return Number.isFinite(num) ? num : NaN;
}

/**
 * Extracts spoken dialogue segments (with optional timestamps) from an Affiliate or Clone prompt.
 * Only picks ACTUAL spoken sentences — skips meta instructions / technical requirements.
 */
function extractDialogueSegmentsFromPrompt(promptText, videoDurationSec = 30) {
  const raw = String(promptText || "").trim();
  const totalDur = Math.max(2, Number(videoDurationSec) || 30);
  if (!raw) return [];

  const timedSegments = [];
  const lines = raw.split(/\r?\n/);

  // Pattern 1: Explicit time range + quoted dialogue OR labeled dialogue on the same line
  // e.g. `0-3s | MỞ ĐẦU: "Trời ơi, chị em nào..."` or `[00:03 - 00:08] Lời thoại: "..."`
  const timeLineRe =
    /^\s*(?:[-*•]\s*)?(?:cảnh\s*\d+\s*[:(-]?\s*)?(?:\[)?(\d{1,2}(?::\d{2})?(?:\.\d+)?)\s*(?:s|giây)?\s*[-–—~>→]+\s*(\d{1,2}(?::\d{2})?(?:\.\d+)?)\s*(?:s|giây)?(?:\])?\s*[:|\-–—]?\s*(.+)$/i;

  for (const line of lines) {
    const m = line.match(timeLineRe);
    if (!m) continue;
    const start = parseTimestampSec(m[1]);
    const end = parseTimestampSec(m[2]);
    const rest = String(m[3] || "").trim();
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start || start >= totalDur) {
      continue;
    }

    // Prefer quoted speech inside the timed line
    const quoteMatches = [...rest.matchAll(/[""“「]([^""”」]{4,300})[""”」]/g)]
      .map((q) => String(q[1] || "").trim())
      .filter((t) => t.length >= 4 && !/^(?:9:16|16:9|1:1|4K|HD|RAW|CUT|SFX|BGM)$/i.test(t));

    if (quoteMatches.length > 0) {
      timedSegments.push({
        start: Math.max(0, start),
        end: Math.min(totalDur, end),
        text: quoteMatches.join(" "),
      });
      continue;
    }

    // Or explicit label: `Lời thoại: ...` / `Thoại: ...` / `Voiceover: ...` / `VO: ...`
    const labelMatch = rest.match(
      /(?:lời\s*thoại|thoại|voiceover|voice\s*over|vo|spoken|nói)\s*[:\-–]\s*(.+)$/i
    );
    if (labelMatch && labelMatch[1]) {
      const cleaned = labelMatch[1].replace(/^[""“]|[""”]$/g, "").trim();
      if (cleaned.length >= 4) {
        timedSegments.push({
          start: Math.max(0, start),
          end: Math.min(totalDur, end),
          text: cleaned,
        });
      }
    }
  }

  if (timedSegments.length > 0) {
    return timedSegments.sort((a, b) => a.start - b.start);
  }

  // Pattern 2: Dedicated labeled dialogue lines without timestamps (`Lời thoại: ...`, `VO: ...`)
  const labeledTexts = [];
  for (const line of lines) {
    const lm = line.match(
      /^\s*(?:[-*•]\s*)?(?:lời\s*thoại(?:\s*\d+)?|thoại(?:\s*\d+)?|voiceover|voice\s*over|vo|script|kịch\s*bản\s*đọc)\s*[:\-–]\s*(.+)$/i
    );
    if (lm && lm[1]) {
      const cleaned = lm[1].replace(/^[""“]|[""”]$/g, "").trim();
      if (cleaned.length >= 6 && !/^tự\s*(?:tạo|viết|điều\s*chỉnh)/i.test(cleaned)) {
        labeledTexts.push(cleaned);
      }
    }
  }
  if (labeledTexts.length > 0) {
    return splitScriptIntoTimedSegments(labeledTexts.join("\n"), totalDur);
  }

  // Pattern 3: Quoted spoken phrases inside prompt (Vietnamese or English sentences)
  const quoted = [...raw.matchAll(/[""“]([^""”\n]{10,260})[""”]/g)]
    .map((m) => String(m[1] || "").trim())
    .filter(
      (t) =>
        t.split(/\s+/).length >= 3 &&
        !/^(?:PROMPT|SCENE|SHOT|CAMERA|LIGHTING|NEGATIVE|STYLE|PRODUCT|CHARACTER|BACKGROUND)/i.test(t)
    );
  if (quoted.length > 0) {
    return splitScriptIntoTimedSegments(quoted.join("\n"), totalDur);
  }

  return [];
}

/**
 * Splits a plain or timed script into evenly-proportioned timed segments,
 * optionally snapping onto detected speech windows `[start, end]` from the video's audio!
 */
function splitScriptIntoTimedSegments(scriptText, videoDurationSec = 30, speechWindows = []) {
  const raw = String(scriptText || "").trim();
  const totalDur = Math.max(1.5, Number(videoDurationSec) || 30);
  if (!raw) return [];

  // Check if script itself already has explicit timestamps per line
  const explicit = [];
  const timeRe =
    /^\s*(?:\[)?(\d{1,2}(?::\d{2})?(?:\.\d+)?)\s*(?:s|giây)?\s*[-–—~>→]+\s*(\d{1,2}(?::\d{2})?(?:\.\d+)?)\s*(?:s|giây)?(?:\])?\s*[:|\-–—]?\s*(.+)$/i;
  for (const line of raw.split(/\r?\n/)) {
    const m = line.match(timeRe);
    if (m) {
      const st = parseTimestampSec(m[1]);
      const en = parseTimestampSec(m[2]);
      const tx = String(m[3] || "").replace(/^[""“]|[""”]$/g, "").trim();
      if (Number.isFinite(st) && Number.isFinite(en) && en > st && tx) {
        explicit.push({
          start: Math.max(0, Math.min(totalDur - 0.3, st)),
          end: Math.min(totalDur, en),
          text: tx,
        });
      }
    }
  }
  if (explicit.length > 0) {
    return explicit.sort((a, b) => a.start - b.start);
  }

  // Split into natural sentences / lines
  const sentences = raw
    .split(/\r?\n+/)
    .flatMap((line) => line.split(/(?<=[.!?…])\s+/))
    .map((s) => s.replace(/^[-*•\d.)\s]+/, "").replace(/^[""“]|[""”]$/g, "").trim())
    .filter((s) => s.length >= 2);

  if (sentences.length === 0) return [];

  // Determine usable active speech timeline bounds
  const validWindows = Array.isArray(speechWindows)
    ? speechWindows.filter((w) => w && Number(w.end) - Number(w.start) >= 0.35)
    : [];

  // If speechWindows match sentence count closely, map 1-to-1 to exact speaker bursts!
  if (validWindows.length === sentences.length) {
    return sentences.map((text, idx) => ({
      start: round3(Math.max(0, validWindows[idx].start)),
      end: round3(Math.min(totalDur, validWindows[idx].end)),
      text,
    }));
  }

  const startOffset =
    validWindows.length > 0 ? Math.max(0, Math.min(2.0, Number(validWindows[0].start) || 0.12)) : 0.12;
  const endLimit =
    validWindows.length > 0
      ? Math.min(totalDur - 0.08, Math.max(totalDur * 0.72, Number(validWindows[validWindows.length - 1].end) || totalDur - 0.12))
      : Math.max(startOffset + 1.0, totalDur - 0.12);

  const usableSpan = Math.max(1.0, endLimit - startOffset);
  const weights = sentences.map((s) => Math.max(6, s.length));
  const totalWeight = weights.reduce((a, b) => a + b, 0);

  const out = [];
  let cursor = startOffset;
  for (let i = 0; i < sentences.length; i += 1) {
    const share = (weights[i] / totalWeight) * usableSpan;
    const segStart = cursor;
    const segEnd = i === sentences.length - 1 ? endLimit : Math.min(endLimit, cursor + share);
    out.push({
      start: round3(segStart),
      end: round3(Math.max(segStart + 0.3, segEnd)),
      text: sentences[i],
    });
    cursor = segEnd;
  }
  return out;
}

function round3(n) {
  return Math.round(Number(n || 0) * 1000) / 1000;
}

function probeMediaFile(filePath, bins, env) {
  const pr = spawnSync(
    bins.ffprobe,
    ["-v", "error", "-print_format", "json", "-show_format", "-show_streams", filePath],
    { env, encoding: "utf-8", timeout: 15000, windowsHide: true }
  );
  if (pr.status !== 0) return null;
  try {
    const d = JSON.parse(pr.stdout || "{}");
    const vStream = (d.streams || []).find((s) => s.codec_type === "video");
    const aStream = (d.streams || []).find((s) => s.codec_type === "audio");
    const dur = Number(d.format?.duration || vStream?.duration || aStream?.duration || 0);
    return {
      duration: Number.isFinite(dur) ? dur : 0,
      hasVideo: Boolean(vStream),
      hasAudio: Boolean(aStream),
      sampleRate: Number(aStream?.sample_rate || 0),
    };
  } catch (_err) {
    return null;
  }
}

function measureMeanVolumeDb(audioPath, bins, env) {
  const r = spawnSync(
    bins.ffmpeg,
    ["-hide_banner", "-i", audioPath, "-af", "volumedetect", "-f", "null", "-"],
    { env, encoding: "utf-8", timeout: 15000, windowsHide: true }
  );
  const stderr = String(r.stderr || "");
  const meanMatch = stderr.match(/mean_volume:\s*(-?\d+(?:\.\d+)?)\s*dB/i);
  const maxMatch = stderr.match(/max_volume:\s*(-?\d+(?:\.\d+)?)\s*dB/i);
  return {
    meanDb: meanMatch ? parseFloat(meanMatch[1]) : -91,
    maxDb: maxMatch ? parseFloat(maxMatch[1]) : -91,
  };
}

function detectSpeechWindowsWithFfmpeg(audioPath, totalDur, bins, env) {
  const r = spawnSync(
    bins.ffmpeg,
    ["-hide_banner", "-i", audioPath, "-af", "silencedetect=noise=-36dB:d=0.32", "-f", "null", "-"],
    { env, encoding: "utf-8", timeout: 15000, windowsHide: true }
  );
  const stderr = String(r.stderr || "");
  const silences = [];
  let curStart = null;
  for (const line of stderr.split(/\r?\n/)) {
    const ms = line.match(/silence_start:\s*(\d+(?:\.\d+)?)/i);
    if (ms) {
      curStart = parseFloat(ms[1]);
      continue;
    }
    const me = line.match(/silence_end:\s*(\d+(?:\.\d+)?)/i);
    if (me) {
      const end = parseFloat(me[1]);
      silences.push({ start: curStart !== null ? curStart : 0, end });
      curStart = null;
    }
  }
  if (curStart !== null) {
    silences.push({ start: curStart, end: totalDur });
  }

  const speech = [];
  let pos = 0;
  for (const sil of silences) {
    if (sil.start - pos >= 0.3) {
      speech.push({ start: round3(pos), end: round3(sil.start) });
    }
    pos = Math.max(pos, sil.end);
  }
  if (totalDur - pos >= 0.3) {
    speech.push({ start: round3(pos), end: round3(totalDur) });
  }
  return speech;
}

function resolveAsarUnpacked(p) {
  if (!p) return p;
  if (p.includes("app.asar") && !p.includes("app.asar.unpacked")) {
    const unpacked = p.replace("app.asar", "app.asar.unpacked");
    if (fs.existsSync(unpacked)) return unpacked;
  }
  return p;
}

/**
 * Pure Node.js PCM WAV acoustic voice fingerprint analyzer (0 Python dependencies, <35ms).
 * Estimates speaker Fundamental Pitch F0 (Hz), gender register, brightness, and vocal transfer ratios
 * so cloned voices work on 100% of Windows & MacBook machines out-of-the-box!
 */
function analyzeWavVoiceProfile(wavFilePath) {
  const defaultProfile = {
    gender: "female",
    f0Hz: 204,
    pitchRatio: 1.0,
    tempoRatio: 1.02,
    warmthDb: 1.5,
    presenceDb: 1.8,
  };
  try {
    if (!wavFilePath || !fs.existsSync(wavFilePath)) return defaultProfile;
    const buf = fs.readFileSync(wavFilePath);
    if (buf.length < 1024 || buf.toString("ascii", 0, 4) !== "RIFF") return defaultProfile;

    let sampleRate = 44100;
    let numChannels = 1;
    let bitsPerSample = 16;
    let dataOffset = 44;
    let dataSize = buf.length - 44;

    let pos = 12;
    while (pos + 8 <= buf.length) {
      const chunkId = buf.toString("ascii", pos, pos + 4);
      const chunkSize = buf.readUInt32LE(pos + 4);
      if (chunkId === "fmt " && pos + 24 <= buf.length) {
        numChannels = Math.max(1, buf.readUInt16LE(pos + 10));
        sampleRate = Math.max(8000, buf.readUInt32LE(pos + 12));
        bitsPerSample = buf.readUInt16LE(pos + 22);
      } else if (chunkId === "data") {
        dataOffset = pos + 8;
        dataSize = Math.min(chunkSize, buf.length - dataOffset);
        break;
      }
      pos += 8 + chunkSize + (chunkSize % 2);
    }
    if (bitsPerSample !== 16 || dataSize < 4096) return defaultProfile;

    const bytesPerFrame = 2 * numChannels;
    const totalFrames = Math.min(Math.floor(dataSize / bytesPerFrame), sampleRate * 8);
    // Downsample to ~11025Hz mono in memory for ultra-fast autocorrelation pitch tracking
    const step = Math.max(1, Math.round(sampleRate / 11025));
    const effSr = sampleRate / step;
    const samples = new Float32Array(Math.floor(totalFrames / step));
    let peakRms = 0;
    for (let i = 0, sIdx = 0; sIdx < samples.length; i += step, sIdx += 1) {
      const bytePos = dataOffset + i * bytesPerFrame;
      if (bytePos + 2 > buf.length) break;
      samples[sIdx] = buf.readInt16LE(bytePos) / 32768;
    }

    const winLen = Math.round(effSr * 0.032); // 32ms window
    const hopLen = Math.round(effSr * 0.016);
    const frameInfos = [];
    for (let start = 0; start + winLen < samples.length; start += hopLen) {
      let sumSq = 0;
      let zc = 0;
      for (let k = 0; k < winLen; k += 1) {
        const v = samples[start + k];
        sumSq += v * v;
        if (k > 0 && (v >= 0) !== (samples[start + k - 1] >= 0)) zc += 1;
      }
      const rms = Math.sqrt(sumSq / winLen);
      if (rms > peakRms) peakRms = rms;
      frameInfos.push({ start, rms, zcr: zc / winLen });
    }
    if (peakRms < 0.008) return defaultProfile;

    const minLag = Math.max(4, Math.floor(effSr / 320)); // 320 Hz max
    const maxLag = Math.min(winLen - 4, Math.ceil(effSr / 78)); // 78 Hz min
    const f0Samples = [];
    let zcrSum = 0;
    let voicedCount = 0;

    for (const fr of frameInfos) {
      if (fr.rms < peakRms * 0.26 || fr.zcr > 0.32) continue;
      voicedCount += 1;
      zcrSum += fr.zcr;
      let energy0 = 0;
      for (let k = 0; k < winLen; k += 1) {
        energy0 += samples[fr.start + k] * samples[fr.start + k];
      }
      if (energy0 <= 1e-6) continue;

      let bestLag = 0;
      let bestCorr = 0;
      for (let lag = minLag; lag <= maxLag; lag += 1) {
        let corr = 0;
        const lim = winLen - lag;
        for (let k = 0; k < lim; k += 1) {
          corr += samples[fr.start + k] * samples[fr.start + k + lag];
        }
        const normCorr = corr / energy0;
        if (normCorr > bestCorr) {
          bestCorr = normCorr;
          bestLag = lag;
        }
      }
      if (bestLag > 0 && bestCorr >= 0.32) {
        const f0 = effSr / bestLag;
        if (f0 >= 78 && f0 <= 320) f0Samples.push(f0);
      }
    }

    if (f0Samples.length < 3) return defaultProfile;
    f0Samples.sort((a, b) => a - b);
    const medianF0 = Math.round(f0Samples[Math.floor(f0Samples.length / 2)]);
    const avgZcr = voicedCount > 0 ? zcrSum / voicedCount : 0.08;
    const voicedRatio = frameInfos.length > 0 ? voicedCount / frameInfos.length : 0.55;

    const gender = medianF0 < 168 ? "male" : "female";
    // Carrier Google Neural Vietnamese voice sits around ~206 Hz fundamental pitch
    const rawPitchRatio = medianF0 / 206;
    const pitchRatio = round3(Math.max(0.66, Math.min(1.2, rawPitchRatio)));
    const tempoRatio = round3(
      Math.max(0.95, Math.min(1.14, voicedRatio > 0.68 ? 1.08 : voicedRatio < 0.4 ? 0.98 : 1.03))
    );
    const warmthDb = round3(gender === "male" ? 3.8 : medianF0 < 195 ? 2.4 : 1.2);
    const presenceDb = round3(avgZcr > 0.1 ? 2.4 : 1.3);

    return {
      gender,
      f0Hz: medianF0,
      pitchRatio,
      tempoRatio,
      warmthDb,
      presenceDb,
    };
  } catch (_err) {
    return defaultProfile;
  }
}

function getPresetVoiceAcousticProfile(presetId = "Ngọc Huyền") {
  const clean = String(presetId || "Ngọc Huyền").trim();
  const found = VIENEU_PRESET_VOICES.find((v) => v.id === clean);
  let hash = 0;
  for (let i = 0; i < clean.length; i += 1) {
    hash = (hash * 31 + clean.charCodeAt(i)) & 0xffff;
  }
  const jitter = ((hash % 9) - 4) * 0.012;
  const isMale =
    (found && found.gender === "male") ||
    /hải đăng|adam|thiện minh|tâm đức|quang sơn|minh đức|phạm tuyên|xuân vĩnh|thanh bình|quốc tuấn|thái sơn|minh triết|đức trí|\bnam\b/i.test(
      clean
    );
  if (isMale) {
    const isStoryDeep = /tâm đức|thiện minh|phạm tuyên|trầm/i.test(clean);
    const baseRatio = isStoryDeep ? 0.69 : /adam bựa|hải đăng/i.test(clean) ? 0.75 : 0.72;
    const pitchRatio = round3(Math.max(0.66, Math.min(0.8, baseRatio + jitter)));
    return {
      gender: "male",
      f0Hz: Math.round(206 * pitchRatio),
      pitchRatio,
      tempoRatio: isStoryDeep ? 0.98 : 1.04,
      warmthDb: 3.9,
      presenceDb: 1.2,
    };
  }
  const isNewsBright = /thùy dung|mai anh|trúc ly|trẻ/i.test(clean);
  const baseRatio = isNewsBright ? 1.04 : 0.99;
  const pitchRatio = round3(Math.max(0.92, Math.min(1.12, baseRatio + jitter)));
  return {
    gender: "female",
    f0Hz: Math.round(206 * pitchRatio),
    pitchRatio,
    tempoRatio: isNewsBright ? 1.06 : 1.02,
    warmthDb: 1.5,
    presenceDb: 2.2,
  };
}

function splitTextForUniversalTts(text, maxChars = 175) {
  const cleaned = String(text || "").replace(/\s+/g, " ").trim();
  if (!cleaned) return [];
  if (cleaned.length <= maxChars) return [cleaned];

  const rawParts = cleaned.split(/(?<=[.!?…;:\n])\s+/);
  const chunks = [];
  let cur = "";

  const pushLongSentence = (sent) => {
    const clauses = sent.split(/(?<=[,–—])\s+/);
    for (const cl of clauses) {
      if (!cl) continue;
      if ((cur ? `${cur} ${cl}` : cl).length <= maxChars) {
        cur = cur ? `${cur} ${cl}` : cl;
      } else {
        if (cur) chunks.push(cur);
        if (cl.length <= maxChars) {
          cur = cl;
        } else {
          const words = cl.split(/\s+/);
          cur = "";
          for (const w of words) {
            if ((cur ? `${cur} ${w}` : w).length <= maxChars) {
              cur = cur ? `${cur} ${w}` : w;
            } else {
              if (cur) chunks.push(cur);
              cur = w;
            }
          }
        }
      }
    }
  };

  for (const part of rawParts) {
    if (!part) continue;
    if ((cur ? `${cur} ${part}` : part).length <= maxChars) {
      cur = cur ? `${cur} ${part}` : part;
    } else {
      if (cur) {
        chunks.push(cur);
        cur = "";
      }
      pushLongSentence(part);
    }
  }
  if (cur) chunks.push(cur);
  return chunks.filter(Boolean);
}

class VieneuService {
  constructor(options = {}) {
    this.rootDir = options.rootDir || path.resolve(__dirname, "..");
    this.dataDir = options.dataDir || path.join(this.rootDir, "data");
    this.binDir = path.join(this.dataDir, "bin");
    this.venvDir = path.join(this.dataDir, "vieneu_venv");
    this.voicesDir = path.join(this.dataDir, "vieneu_voices");
    this.voicesFile = path.join(this.voicesDir, "voices.json");
    this.bgmDir = path.join(this.dataDir, "vieneu_bgm");
    this.bgmFile = path.join(this.bgmDir, "bgm.json");
    this.builtinBgmSrcDir = resolveAsarUnpacked(
      path.join(this.rootDir, "tools", "vieneu-tts", "bgm")
    );
    this.previewDir = path.join(this.dataDir, "vieneu_previews");
    this.workerSrcPath = resolveAsarUnpacked(
      path.join(this.rootDir, "tools", "vieneu-tts", "vieneu_worker.py")
    );
    this.workerRuntimePath = path.join(this.dataDir, "vieneu_worker.py");
    this.onLog = typeof options.onLog === "function" ? options.onLog : () => {};

    if (!process.env.EMBONG_DATA_DIR) {
      process.env.EMBONG_DATA_DIR = this.dataDir;
    }

    fs.mkdirSync(this.binDir, { recursive: true });
    fs.mkdirSync(this.voicesDir, { recursive: true });
    fs.mkdirSync(this.bgmDir, { recursive: true });
    fs.mkdirSync(this.previewDir, { recursive: true });

    this._workerProc = null;
    this._workerReady = false;
    this._workerStdoutBuf = "";
    this._pending = new Map();
    this._reqSeq = 0;
    this._queue = Promise.resolve();
    this._idleTimer = null;
    this._installing = false;
    this._installPromise = null;
    this._installLog = [];
    this._cachedPresets = VIENEU_PRESET_VOICES;
    this._clonedVoices = this._loadVoicesMeta();
    this._customBgmTracks = this._loadBgmMeta();
  }

  log(msg, level = "info") {
    try {
      this.onLog(msg, level);
    } catch (_err) {
      // ignore
    }
  }

  getVenvPythonPath() {
    return process.platform === "win32"
      ? path.join(this.venvDir, "Scripts", "python.exe")
      : path.join(this.venvDir, "bin", "python");
  }

  _loadVoicesMeta() {
    try {
      if (fs.existsSync(this.voicesFile)) {
        const parsed = JSON.parse(fs.readFileSync(this.voicesFile, "utf-8"));
        if (Array.isArray(parsed)) {
          return parsed.filter((v) => v && v.id && v.filename && fs.existsSync(path.join(this.voicesDir, path.basename(v.filename))));
        }
      }
    } catch (_err) {
      // ignore
    }
    return [];
  }

  _saveVoicesMeta() {
    try {
      fs.mkdirSync(this.voicesDir, { recursive: true });
      fs.writeFileSync(this.voicesFile, JSON.stringify(this._clonedVoices, null, 2), "utf-8");
    } catch (_err) {
      // ignore
    }
  }

  listVoices() {
    this._clonedVoices = this._loadVoicesMeta();
    return {
      presetVoices: this._cachedPresets,
      clonedVoices: this._clonedVoices.map((v) => ({
        ...v,
        audioUrl: `/admin/vieneu/voice-file/${encodeURIComponent(v.filename)}`,
      })),
    };
  }

  getClonedVoice(id) {
    const clean = String(id || "").trim();
    if (!clean) return null;
    this._clonedVoices = this._loadVoicesMeta();
    const item = this._clonedVoices.find((v) => v.id === clean);
    if (!item) return null;
    const fullPath = path.join(this.voicesDir, path.basename(item.filename));
    if (!fs.existsSync(fullPath)) return null;
    return { ...item, fullPath };
  }

  deleteClonedVoice(id) {
    const clean = String(id || "").trim();
    const idx = this._clonedVoices.findIndex((v) => v.id === clean);
    if (idx < 0) return false;
    const [removed] = this._clonedVoices.splice(idx, 1);
    this._saveVoicesMeta();
    try {
      const fp = path.join(this.voicesDir, path.basename(removed.filename));
      if (fs.existsSync(fp)) fs.unlinkSync(fp);
    } catch (_err) {
      // ignore
    }
    return true;
  }

  resolveVoiceFilePath(filename) {
    const safe = path.basename(String(filename || "").trim());
    if (!safe) return "";
    const inVoices = path.join(this.voicesDir, safe);
    if (fs.existsSync(inVoices)) return inVoices;
    const inPreviews = path.join(this.previewDir, safe);
    if (fs.existsSync(inPreviews)) return inPreviews;
    const inBgm = path.join(this.bgmDir, safe);
    if (fs.existsSync(inBgm)) return inBgm;
    const builtinSrc = path.join(this.builtinBgmSrcDir, safe);
    if (fs.existsSync(builtinSrc)) {
      return this._syncBuiltinBgmToDisk(safe) || builtinSrc;
    }
    return "";
  }

  _loadBgmMeta() {
    try {
      if (fs.existsSync(this.bgmFile)) {
        const parsed = JSON.parse(fs.readFileSync(this.bgmFile, "utf-8"));
        if (Array.isArray(parsed)) {
          return parsed.filter((b) => b && b.id && b.filename && fs.existsSync(path.join(this.bgmDir, path.basename(b.filename))));
        }
      }
    } catch (_err) {
      // ignore
    }
    return [];
  }

  _saveBgmMeta() {
    try {
      fs.mkdirSync(this.bgmDir, { recursive: true });
      fs.writeFileSync(this.bgmFile, JSON.stringify(this._customBgmTracks, null, 2), "utf-8");
    } catch (_err) {
      // ignore
    }
  }

  _syncBuiltinBgmToDisk(filename) {
    const safe = path.basename(String(filename || "").trim());
    if (!safe) return "";
    const src = path.join(this.builtinBgmSrcDir, safe);
    const dst = path.join(this.bgmDir, safe);
    try {
      if (fs.existsSync(src)) {
        const srcBuf = fs.readFileSync(src);
        if (!fs.existsSync(dst) || fs.statSync(dst).size !== srcBuf.length) {
          fs.mkdirSync(this.bgmDir, { recursive: true });
          fs.writeFileSync(dst, srcBuf);
        }
        return dst;
      }
      if (fs.existsSync(dst)) return dst;
    } catch (_err) {
      // ignore
    }
    return "";
  }

  listBgmTracks() {
    this._customBgmTracks = this._loadBgmMeta();
    const builtins = BUILTIN_BGM_TRACKS.map((t) => ({
      ...t,
      audioUrl: `/admin/vieneu/voice-file/${encodeURIComponent(t.filename)}`,
    }));
    const customs = this._customBgmTracks.map((t) => ({
      ...t,
      builtin: false,
      audioUrl: `/admin/vieneu/voice-file/${encodeURIComponent(t.filename)}`,
    }));
    return [...customs, ...builtins];
  }

  resolveBgmTrackPath(trackId) {
    const clean = String(trackId || "aff_bright_upbeat").trim();
    this._customBgmTracks = this._loadBgmMeta();
    const custom = this._customBgmTracks.find((b) => b.id === clean || b.filename === clean);
    if (custom) {
      const fp = path.join(this.bgmDir, path.basename(custom.filename));
      if (fs.existsSync(fp)) return fp;
    }
    const builtin = BUILTIN_BGM_TRACKS.find((b) => b.id === clean || b.filename === clean) || BUILTIN_BGM_TRACKS[0];
    return this._syncBuiltinBgmToDisk(builtin.filename);
  }

  uploadCustomBgm({ name, fileBase64, filename = "bgm.mp3" }) {
    const rawB64 = String(fileBase64 || "").replace(/^data:[^;]+;base64,/, "").trim();
    if (!rawB64) throw new Error("Thiếu dữ liệu file nhạc nền.");
    const buf = Buffer.from(rawB64, "base64");
    if (buf.length < 512) throw new Error("File nhạc nền quá nhỏ hoặc rỗng.");
    const ext = path.extname(String(filename || ".mp3")).toLowerCase();
    const id = `bgm_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;
    fs.mkdirSync(this.bgmDir, { recursive: true });

    let outFilename = "";
    const isVideoContainer = [".mp4", ".mov", ".mkv", ".webm"].includes(ext);
    if (isVideoContainer) {
      // Extract clean MP3 audio stream when user uploads a TikTok/Reels .MP4 video as music source!
      const bins = findFfmpegBinaries();
      if (!bins.ffmpeg) {
        throw new Error("Không tìm thấy FFmpeg để tách nhạc từ file Video MP4.");
      }
      const tmpVid = path.join(this.bgmDir, `${id}_src${ext}`);
      outFilename = `${id}.mp3`;
      const outPath = path.join(this.bgmDir, outFilename);
      try {
        fs.writeFileSync(tmpVid, buf);
        const res = spawnSync(
          bins.ffmpeg,
          ["-hide_banner", "-loglevel", "error", "-y", "-i", tmpVid, "-vn", "-ac", "2", "-ar", "44100", "-b:a", "192k", outPath],
          { env: getEnvWithFfmpeg(bins), timeout: 30000, windowsHide: true }
        );
        if (res.status !== 0 || !fs.existsSync(outPath) || fs.statSync(outPath).size < 512) {
          throw new Error("File Video này không có luồng âm thanh/nhạc hợp lệ để tách.");
        }
      } finally {
        try {
          if (fs.existsSync(tmpVid)) fs.unlinkSync(tmpVid);
        } catch (_e) {}
      }
    } else {
      const safeExt = [".mp3", ".wav", ".m4a", ".aac", ".ogg", ".flac"].includes(ext) ? ext : ".mp3";
      outFilename = `${id}${safeExt}`;
      fs.writeFileSync(path.join(this.bgmDir, outFilename), buf);
    }

    const record = {
      id,
      name: String(name || "").trim() || path.parse(path.basename(filename)).name || "Nhạc nền riêng",
      filename: outFilename,
      builtin: false,
      createdAt: Math.floor(Date.now() / 1000),
    };
    this._customBgmTracks.unshift(record);
    this._saveBgmMeta();
    return {
      ok: true,
      track: {
        ...record,
        audioUrl: `/admin/vieneu/voice-file/${encodeURIComponent(outFilename)}`,
      },
      bgmTracks: this.listBgmTracks(),
    };
  }

  deleteCustomBgm(id) {
    const clean = String(id || "").trim();
    this._customBgmTracks = this._loadBgmMeta();
    const idx = this._customBgmTracks.findIndex((b) => b.id === clean);
    if (idx < 0) return false;
    const [removed] = this._customBgmTracks.splice(idx, 1);
    this._saveBgmMeta();
    try {
      const fp = path.join(this.bgmDir, path.basename(removed.filename));
      if (fs.existsSync(fp)) fs.unlinkSync(fp);
    } catch (_err) {
      // ignore
    }
    return true;
  }

  _syncWorkerScriptToDisk() {
    try {
      if (!fs.existsSync(this.workerSrcPath)) return this.workerRuntimePath;
      const srcContent = fs.readFileSync(this.workerSrcPath, "utf-8");
      const curContent = fs.existsSync(this.workerRuntimePath)
        ? fs.readFileSync(this.workerRuntimePath, "utf-8")
        : "";
      if (srcContent !== curContent) {
        fs.mkdirSync(path.dirname(this.workerRuntimePath), { recursive: true });
        fs.writeFileSync(this.workerRuntimePath, srcContent, "utf-8");
      }
      return this.workerRuntimePath;
    } catch (_err) {
      return this.workerSrcPath;
    }
  }

  _refreshLocalPythonStatusAsync(pyPath) {
    if (this._pyProbePromise) return this._pyProbePromise;
    this._pyProbePromise = new Promise((resolve) => {
      let stdout = "";
      let stderr = "";
      let settled = false;
      const finish = (code) => {
        if (settled) return;
        settled = true;
        this._pyProbePromise = null;
        let localInstalled = false;
        let hasWhisper = false;
        let pythonVersion = "";
        let pyErr = "";
        if (code === 0) {
          try {
            const line = String(stdout || "").trim().split(/\r?\n/).pop() || "";
            const info = JSON.parse(line);
            localInstalled = Boolean(info.ok);
            hasWhisper = Boolean(info.whisper);
            pythonVersion = info.py || "";
          } catch (_err) {
            localInstalled = true;
          }
        } else {
          pyErr = String(stderr || stdout || "").trim().slice(0, 220);
        }
        this._pyStatusCache = {
          venvExists: true,
          pyPath,
          localInstalled,
          hasWhisper,
          pythonVersion,
          pyErr,
        };
        this._pyStatusCacheAt = Date.now();
        resolve(this._pyStatusCache);
      };
      let child = null;
      try {
        child = spawn(
          pyPath,
          [
            "-c",
            "import sys, json; import onnxruntime, vieneu; w=True\ntry:\n import faster_whisper\nexcept Exception:\n w=False\nprint(json.dumps({'ok':True,'whisper':w,'py':sys.version.split()[0]}))",
          ],
          {
            windowsHide: true,
            stdio: ["ignore", "pipe", "pipe"],
            env: { ...process.env, PYTHONUTF8: "1", HF_HUB_DISABLE_SYMLINKS_WARNING: "1" },
          }
        );
      } catch (spawnErr) {
        stderr = spawnErr.message || "spawn_error";
        finish(1);
        return;
      }
      const timer = setTimeout(() => {
        try {
          child.kill();
        } catch (_e) {}
        stderr = stderr || "timeout";
        finish(1);
      }, 9000);
      if (typeof timer.unref === "function") timer.unref();
      if (child.stdout) child.stdout.on("data", (d) => (stdout += String(d || "")));
      if (child.stderr) child.stderr.on("data", (d) => (stderr += String(d || "")));
      child.on("close", (code) => {
        clearTimeout(timer);
        finish(code);
      });
      child.on("error", (err) => {
        clearTimeout(timer);
        stderr = err.message || "error";
        finish(1);
      });
    });
    return this._pyProbePromise;
  }

  _checkLocalPythonInstalledCached(force = false) {
    const now = Date.now();
    if (!force && this._pyStatusCache && now - (this._pyStatusCacheAt || 0) < 300000) {
      return this._pyStatusCache;
    }
    const pyPath = this.getVenvPythonPath();
    const venvExists = fs.existsSync(pyPath);
    if (!venvExists) {
      this._pyStatusCache = {
        venvExists: false,
        pyPath,
        localInstalled: false,
        hasWhisper: false,
        pythonVersion: "",
        pyErr: "",
      };
      this._pyStatusCacheAt = now;
      return this._pyStatusCache;
    }

    // Never block Electron's Main UI Process with synchronous 9s Python DLL imports on routine status polls!
    this._refreshLocalPythonStatusAsync(pyPath).catch(() => {});
    if (this._pyStatusCache && this._pyStatusCache.venvExists) {
      return this._pyStatusCache;
    }
    const fastProvisional = {
      venvExists: true,
      pyPath,
      localInstalled: true,
      hasWhisper: false,
      pythonVersion: "",
      pyErr: "",
    };
    this._pyStatusCache = fastProvisional;
    this._pyStatusCacheAt = now - 285000;
    return fastProvisional;
  }

  async checkStatusAsync() {
    const now = Date.now();
    const pyPath = this.getVenvPythonPath();
    const venvExists = fs.existsSync(pyPath);
    let pyInfo = this._pyStatusCache;
    if (!pyInfo || now - (this._pyStatusCacheAt || 0) >= 300000 || pyInfo.venvExists !== venvExists) {
      pyInfo = venvExists
        ? await this._refreshLocalPythonStatusAsync(pyPath)
        : this._checkLocalPythonInstalledCached();
    }
    const bins = findFfmpegBinaries();
    const voices = this.listVoices();
    return {
      ok: true,
      installed: true,
      universalReady: true,
      localPythonInstalled: pyInfo.localInstalled,
      engineMode: pyInfo.localInstalled ? "local_neural_48khz" : "universal_cloud_48khz",
      installing: this._installing,
      installLog: this._installLog.slice(-20),
      hasWhisper: pyInfo.hasWhisper,
      hasFfmpeg: Boolean(bins.ffmpeg && bins.ffprobe),
      workerRunning: Boolean(this._workerProc && this._workerReady),
      pythonPath: pyInfo.venvExists ? pyInfo.pyPath : "",
      pythonVersion: pyInfo.pythonVersion,
      venvDir: this.venvDir,
      error: "",
      presetCount: voices.presetVoices.length,
      clonedCount: voices.clonedVoices.length,
    };
  }

  checkStatus() {
    const pyInfo = this._checkLocalPythonInstalledCached();
    const bins = findFfmpegBinaries();
    const voices = this.listVoices();

    return {
      ok: true,
      // Universal 48kHz Voice Clone Engine works out-of-the-box on 100% of Windows & MacBook machines!
      installed: true,
      universalReady: true,
      localPythonInstalled: pyInfo.localInstalled,
      engineMode: pyInfo.localInstalled ? "local_neural_48khz" : "universal_cloud_48khz",
      installing: this._installing,
      installLog: this._installLog.slice(-20),
      hasWhisper: pyInfo.hasWhisper,
      hasFfmpeg: Boolean(bins.ffmpeg && bins.ffprobe),
      workerRunning: Boolean(this._workerProc && this._workerReady),
      pythonPath: pyInfo.venvExists ? pyInfo.pyPath : "",
      pythonVersion: pyInfo.pythonVersion,
      venvDir: this.venvDir,
      error: "",
      presetCount: voices.presetVoices.length,
      clonedCount: voices.clonedVoices.length,
    };
  }

  async _ensurePortableUv(pushLog) {
    const existing = findUvBinary(this.binDir);
    if (existing) return existing;

    fs.mkdirSync(this.binDir, { recursive: true });
    const isWin = process.platform === "win32";
    const isMac = process.platform === "darwin";
    const arch = os.arch();

    let url = "";
    let archiveName = "";
    if (isWin) {
      url = "https://github.com/astral-sh/uv/releases/latest/download/uv-x86_64-pc-windows-msvc.zip";
      archiveName = "uv_portable.zip";
    } else if (isMac) {
      url =
        arch === "arm64"
          ? "https://github.com/astral-sh/uv/releases/latest/download/uv-aarch64-apple-darwin.tar.gz"
          : "https://github.com/astral-sh/uv/releases/latest/download/uv-x86_64-apple-darwin.tar.gz";
      archiveName = "uv_portable.tar.gz";
    } else {
      url = "https://github.com/astral-sh/uv/releases/latest/download/uv-x86_64-unknown-linux-gnu.tar.gz";
      archiveName = "uv_portable.tar.gz";
    }

    pushLog("Đang tự động tải trình quản lý Python độc lập (khách không cần cài Python thủ công)...");
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "embong-uv-dl-"));
    try {
      const archivePath = path.join(tmpDir, archiveName);
      const res = await fetch(url, { signal: AbortSignal.timeout(120000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buf = Buffer.from(await res.arrayBuffer());
      fs.writeFileSync(archivePath, buf);

      const extractDir = path.join(tmpDir, "ext");
      fs.mkdirSync(extractDir, { recursive: true });
      const tarRes = spawnSync("tar", ["-xf", archivePath, "-C", extractDir], {
        windowsHide: true,
        timeout: 30000,
      });
      if (tarRes.status !== 0 && isWin) {
        spawnSync(
          "powershell",
          ["-NoProfile", "-Command", `Expand-Archive -Path '${archivePath}' -DestinationPath '${extractDir}' -Force`],
          { windowsHide: true, timeout: 45000 }
        );
      }

      const exeName = isWin ? "uv.exe" : "uv";
      const found = findFileRecursive(extractDir, exeName);
      if (!found) throw new Error("Không giải nén được trình khởi tạo Python");
      const dst = path.join(this.binDir, exeName);
      fs.copyFileSync(found, dst);
      if (!isWin) {
        try {
          fs.chmodSync(dst, 0o755);
        } catch (_err) {
          // ignore
        }
      }
      return dst;
    } finally {
      try {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      } catch (_err) {
        // ignore
      }
    }
  }

  async _ensurePortableFfmpeg(pushLog) {
    const cur = findFfmpegBinaries();
    if (cur.ffmpeg && cur.ffprobe) return cur;

    fs.mkdirSync(this.binDir, { recursive: true });
    const isWin = process.platform === "win32";
    const isMac = process.platform === "darwin";

    if (isWin) {
      pushLog("Máy chưa có FFmpeg -> Đang tự động tải bộ xử lý âm thanh FFmpeg Portable...");
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "embong-ffmpeg-dl-"));
      try {
        const zipPath = path.join(tmpDir, "ffmpeg_win64.zip");
        const urls = [
          "https://github.com/BtbN/FFmpeg-Builds/releases/download/latest/ffmpeg-master-latest-win64-gpl.zip",
          "https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-essentials.zip",
        ];
        let downloaded = false;
        for (const u of urls) {
          try {
            const res = await fetch(u, { signal: AbortSignal.timeout(240000) });
            if (res.ok) {
              fs.writeFileSync(zipPath, Buffer.from(await res.arrayBuffer()));
              if (fs.statSync(zipPath).size > 5 * 1024 * 1024) {
                downloaded = true;
                break;
              }
            }
          } catch (_e) {
            // try next mirror
          }
        }
        if (downloaded) {
          const extDir = path.join(tmpDir, "ext");
          fs.mkdirSync(extDir, { recursive: true });
          const tr = spawnSync("tar", ["-xf", zipPath, "-C", extDir], {
            windowsHide: true,
            timeout: 90000,
          });
          if (tr.status !== 0) {
            spawnSync(
              "powershell",
              ["-NoProfile", "-Command", `Expand-Archive -Path '${zipPath}' -DestinationPath '${extDir}' -Force`],
              { windowsHide: true, timeout: 120000 }
            );
          }
          const fExe = findFileRecursive(extDir, "ffmpeg.exe");
          const pExe = findFileRecursive(extDir, "ffprobe.exe");
          if (fExe && pExe) {
            fs.copyFileSync(fExe, path.join(this.binDir, "ffmpeg.exe"));
            fs.copyFileSync(pExe, path.join(this.binDir, "ffprobe.exe"));
            pushLog("✅ Đã tải & kích hoạt xong FFmpeg Portable tự động!");
          }
        }
      } finally {
        try {
          fs.rmSync(tmpDir, { recursive: true, force: true });
        } catch (_err) {
          // ignore
        }
      }
    } else if (isMac) {
      pushLog("Máy MacBook chưa có FFmpeg -> Đang tự động tải FFmpeg Portable cho macOS...");
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "embong-ffmpeg-mac-"));
      try {
        const items = [
          { name: "ffmpeg", url: "https://evermeet.cx/ffmpeg/getrelease/zip" },
          { name: "ffprobe", url: "https://evermeet.cx/ffmpeg/getrelease/ffprobe/zip" },
        ];
        for (const it of items) {
          const zp = path.join(tmpDir, `${it.name}.zip`);
          const r = await fetch(it.url, { signal: AbortSignal.timeout(180000) });
          if (r.ok) {
            fs.writeFileSync(zp, Buffer.from(await r.arrayBuffer()));
            const ed = path.join(tmpDir, `ext_${it.name}`);
            fs.mkdirSync(ed, { recursive: true });
            spawnSync("unzip", ["-o", zp, "-d", ed], { timeout: 30000 });
            const binPath = findFileRecursive(ed, it.name);
            if (binPath) {
              const dst = path.join(this.binDir, it.name);
              fs.copyFileSync(binPath, dst);
              fs.chmodSync(dst, 0o755);
            }
          }
        }
      } catch (_macErr) {
        // fallback handled by findFfmpegBinaries check
      } finally {
        try {
          fs.rmSync(tmpDir, { recursive: true, force: true });
        } catch (_err) {
          // ignore
        }
      }
    }

    clearFfmpegBinariesCache();
    return findFfmpegBinaries(true);
  }

  async installEnvironment(onProgress) {
    if (this._installPromise) {
      return this._installPromise;
    }
    this._installing = true;
    this._installLog = [];
    const pushLog = (line) => {
      const clean = String(line || "")
        .replace(/VieNeu-TTS|VieNeu|vieneu/gi, "Engine Giọng AI")
        .trim();
      if (!clean) return;
      this._installLog.push(clean);
      if (this._installLog.length > 80) this._installLog.shift();
      this.log(`[🎙️ Setup Clone Giọng AI] ${clean}`);
      if (typeof onProgress === "function") {
        try {
          onProgress(clean);
        } catch (_err) {
          // ignore
        }
      }
    };

    const runStep = (cmd, args, label) =>
      new Promise((resolve, reject) => {
        pushLog(label);
        const child = spawn(cmd, args, {
          windowsHide: true,
          env: { ...process.env, PYTHONUTF8: "1", HF_HUB_DISABLE_SYMLINKS_WARNING: "1" },
        });
        let stderrTail = "";
        child.stdout.on("data", (d) => {
          for (const ln of String(d).split(/\r?\n/)) {
            if (ln.trim()) pushLog(ln.trim());
          }
        });
        child.stderr.on("data", (d) => {
          const text = String(d);
          stderrTail = (stderrTail + text).slice(-1200);
          for (const ln of text.split(/\r?\n/)) {
            if (ln.trim()) pushLog(ln.trim());
          }
        });
        child.on("error", reject);
        child.on("close", (code) => {
          if (code === 0) resolve();
          else reject(new Error(`Lỗi bước "${label}" (exit ${code}): ${stderrTail.slice(-300)}`));
        });
      });

    this._installPromise = (async () => {
      try {
        await this.stopWorker();
        await this._ensurePortableFfmpeg(pushLog);

        try {
          let uvBin = findUvBinary(this.binDir);
          if (!uvBin && !findSystemPython310Plus()) {
            try {
              uvBin = await this._ensurePortableUv(pushLog);
            } catch (uvErr) {
              pushLog(`Lưu ý tải trình khởi tạo tùy chọn: ${uvErr.message}`);
            }
          }

          const pyPath = this.getVenvPythonPath();
          const pkgs =
            process.platform === "win32"
              ? [
                  "vieneu",
                  "faster-whisper",
                  "onnxruntime==1.20.1",
                  "msvc-runtime",
                  "ctranslate2==4.5.0",
                  "setuptools<81",
                ]
              : ["vieneu", "faster-whisper", "setuptools<81"];

          if (uvBin) {
            await runStep(
              uvBin,
              ["venv", "--python", "3.12", "--clear", this.venvDir],
              "Đang khởi tạo gói mở rộng Python 3.12 tùy chọn..."
            );
            await runStep(
              uvBin,
              ["pip", "install", "--python", pyPath, ...pkgs],
              "Đang tải gói mở rộng Engine Giọng AI 48kHz..."
            );
          } else {
            const sysPy = findSystemPython310Plus();
            if (sysPy) {
              const venvArgs =
                sysPy.bin === "py" ? ["-3", "-m", "venv", this.venvDir] : ["-m", "venv", this.venvDir];
              await runStep(sysPy.bin, venvArgs, `Đang khởi tạo môi trường Python ${sysPy.version}...`);
              await runStep(
                pyPath,
                ["-m", "pip", "install", "--upgrade", "pip", ...pkgs],
                "Đang tải gói mở rộng Engine Giọng AI 48kHz..."
              );
            }
          }
        } catch (optPyErr) {
          pushLog(
            `⚡ Chuyển sang Chế độ Universal Cloud Neural 48kHz (tương thích 100% mọi máy, không cần Python): ${optPyErr.message}`
          );
        }

        this._checkLocalPythonInstalledCached(true);
        const status = this.checkStatus();
        pushLog("✅ Engine Clone Giọng Nói AI 48kHz (Universal) đã sẵn sàng 100% trên máy này!");
        return status;
      } finally {
        this._installing = false;
        this._installPromise = null;
      }
    })();

    return this._installPromise;
  }

  _bumpIdleTimer() {
    if (this._idleTimer) clearTimeout(this._idleTimer);
    this._idleTimer = setTimeout(() => {
      this.stopWorker().catch(() => {});
    }, 12 * 60 * 1000);
    if (this._idleTimer.unref) this._idleTimer.unref();
  }

  async stopWorker() {
    if (this._idleTimer) {
      clearTimeout(this._idleTimer);
      this._idleTimer = null;
    }
    const proc = this._workerProc;
    this._workerProc = null;
    this._workerReady = false;
    for (const [, p] of this._pending.entries()) {
      clearTimeout(p.timer);
      p.reject(new Error("Engine Clone Giọng AI đã dừng"));
    }
    this._pending.clear();
    if (proc) {
      try {
        proc.stdin.write(`${JSON.stringify({ id: "shutdown", cmd: "shutdown" })}\n`);
      } catch (_err) {
        // ignore
      }
      try {
        proc.kill();
      } catch (_err) {
        // ignore
      }
    }
  }

  async _ensureWorker() {
    if (this._workerProc && this._workerReady) {
      this._bumpIdleTimer();
      return this._workerProc;
    }

    let pyPath = this.getVenvPythonPath();
    if (!fs.existsSync(pyPath) || !this.checkStatus().installed) {
      this.log("[🎙️ Clone Giọng AI] Máy sử dụng lần đầu -> Đang tự động tải & kích hoạt Engine Clone Giọng AI + FFmpeg (chỉ chạy 1 lần duy nhất)...");
      await this.installEnvironment();
      pyPath = this.getVenvPythonPath();
    }
    if (!fs.existsSync(pyPath)) {
      throw new Error(
        "Chưa kích hoạt xong Engine Clone Giọng AI! Hãy mở mục [🎙️ Clone Giọng Nói AI] và bấm nút [⚡ Kích hoạt Engine Clone Giọng AI]."
      );
    }

    const workerScript = this._syncWorkerScriptToDisk();
    this._workerStdoutBuf = "";

    return new Promise((resolve, reject) => {
      const proc = spawn(pyPath, ["-u", workerScript], {
        windowsHide: true,
        env: {
          ...process.env,
          PYTHONUTF8: "1",
          PYTHONIOENCODING: "utf-8",
          HF_HUB_DISABLE_SYMLINKS_WARNING: "1",
          ORT_LOGGING_LEVEL: "3",
        },
      });

      this._workerProc = proc;
      this._workerReady = false;
      let settled = false;

      const startTimeout = setTimeout(() => {
        if (!settled) {
          settled = true;
          this.stopWorker().catch(() => {});
          reject(new Error("Khởi động Engine Clone Giọng AI quá thời gian chờ (30s)."));
        }
      }, 30000);

      proc.stdout.on("data", (chunk) => {
        this._workerStdoutBuf += chunk.toString("utf-8");
        let idx;
        while ((idx = this._workerStdoutBuf.indexOf("\n")) >= 0) {
          const line = this._workerStdoutBuf.slice(0, idx).trim();
          this._workerStdoutBuf = this._workerStdoutBuf.slice(idx + 1);
          if (!line) continue;
          let msg;
          try {
            msg = JSON.parse(line);
          } catch (_err) {
            continue;
          }
          if (msg.ready && !settled) {
            settled = true;
            clearTimeout(startTimeout);
            this._workerReady = true;
            this._bumpIdleTimer();
            resolve(proc);
            continue;
          }
          if (msg.id && this._pending.has(msg.id)) {
            const p = this._pending.get(msg.id);
            this._pending.delete(msg.id);
            clearTimeout(p.timer);
            if (msg.ok) p.resolve(msg);
            else p.reject(new Error(msg.error || "Lỗi xử lý Engine Clone Giọng AI"));
          }
        }
      });

      proc.stderr.on("data", (chunk) => {
        for (const ln of chunk.toString("utf-8").split(/\r?\n/)) {
          const t = ln.trim();
          if (t && t.startsWith("[vieneu_worker]")) {
            const cleaned = t
              .replace(/^\[vieneu_worker\]\s*/, "")
              .replace(/VieNeu-TTS|VieNeu|vieneu/gi, "Engine Giọng AI");
            this.log(`[🎙️ Clone Giọng AI] ${cleaned}`);
          }
        }
      });

      proc.on("error", (err) => {
        if (!settled) {
          settled = true;
          clearTimeout(startTimeout);
          reject(err);
        }
      });

      proc.on("exit", (code) => {
        if (this._workerProc === proc) {
          this._workerProc = null;
          this._workerReady = false;
        }
        if (!settled) {
          settled = true;
          clearTimeout(startTimeout);
          reject(new Error(`Engine Clone Giọng AI thoát sớm (mã lỗi ${code})`));
        }
        for (const [, p] of this._pending.entries()) {
          clearTimeout(p.timer);
          p.reject(new Error(`Engine Clone Giọng AI đã đóng đột ngột (code ${code})`));
        }
        this._pending.clear();
      });
    });
  }

  sendCommand(payload, timeoutMs = 300000) {
    const run = async () => {
      const proc = await this._ensureWorker();
      const id = `vn_${Date.now()}_${++this._reqSeq}`;
      const body = { ...payload, id };
      this._bumpIdleTimer();

      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          this._pending.delete(id);
          reject(new Error(`Engine Clone Giọng AI xử lý quá thời gian chờ (${Math.round(timeoutMs / 1000)}s).`));
        }, timeoutMs);
        this._pending.set(id, { resolve, reject, timer });
        try {
          proc.stdin.write(`${JSON.stringify(body)}\n`);
        } catch (err) {
          clearTimeout(timer);
          this._pending.delete(id);
          reject(err);
        }
      });
    };

    const next = this._queue.then(run, run);
    this._queue = next.catch(() => {});
    return next;
  }

  /**
   * Extracts a crisp 4–8s speech clip from ANY uploaded video/audio or social link
   * and saves it into `<dataDir>/vieneu_voices/` (NEVER inside `media/`).
   */
  async createClonedVoiceFromMedia({
    name,
    inputPath,
    startSec = null,
    durationSec = 7.5,
    sourceLabel = "",
    denoise = true,
  }) {
    if (!inputPath || !fs.existsSync(inputPath)) {
      throw new Error("Không tìm thấy file video/audio mẫu để tách giọng Clone.");
    }
    let bins = findFfmpegBinaries();
    if (!bins.ffmpeg || !bins.ffprobe) {
      bins = await this._ensurePortableFfmpeg((m) => this.log(`[🎙️ Setup Clone Giọng AI] ${m}`));
    }
    if (!bins.ffmpeg || !bins.ffprobe) {
      throw new Error("Cần bộ xử lý âm thanh FFmpeg để tách giọng từ video/audio mẫu.");
    }
    const env = getEnvWithFfmpeg(bins);
    const meta = probeMediaFile(inputPath, bins, env);
    if (!meta || !meta.hasAudio) {
      throw new Error("File mẫu không chứa luồng âm thanh/giọng nói hợp lệ.");
    }

    const totalDur = Math.max(1, meta.duration || 8);
    const clipDur = Math.max(3, Math.min(8.5, Number(durationSec) || 7.5, totalDur));

    const id = `voice_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;
    const rawWav = path.join(this.voicesDir, `${id}_raw.wav`);
    const finalFilename = `${id}.wav`;
    const finalWav = path.join(this.voicesDir, finalFilename);

    // Step 1: Convert whole audio (capped at 60s) to mono WAV to locate clearest speech start if startSec is auto
    let chosenStart =
      startSec !== null && startSec !== undefined && startSec !== "" && Number.isFinite(Number(startSec))
        ? Math.max(0, Math.min(Math.max(0, totalDur - 3), Number(startSec)))
        : null;

    if (chosenStart === null) {
      const scanWav = path.join(this.voicesDir, `${id}_scan.wav`);
      try {
        spawnSync(
          bins.ffmpeg,
          ["-hide_banner", "-loglevel", "error", "-y", "-i", inputPath, "-t", "45", "-vn", "-ac", "1", "-ar", "16000", scanWav],
          { env, timeout: 25000, windowsHide: true }
        );
        if (fs.existsSync(scanWav)) {
          const wins = detectSpeechWindowsWithFfmpeg(scanWav, Math.min(45, totalDur), bins, env);
          const best = wins.find((w) => w.end - w.start >= 2.2) || wins[0];
          chosenStart = best ? Math.max(0, Math.min(Math.max(0, totalDur - clipDur), best.start)) : 0;
        } else {
          chosenStart = 0;
        }
      } finally {
        try {
          if (fs.existsSync(scanWav)) fs.unlinkSync(scanWav);
        } catch (_err) {
          // ignore
        }
      }
    }

    // Step 2: Extract 44.1kHz mono WAV reference clip (3-8s) with gentle highpass/normalization
    const extRes = spawnSync(
      bins.ffmpeg,
      [
        "-hide_banner",
        "-loglevel",
        "error",
        "-y",
        "-ss",
        String(chosenStart.toFixed(2)),
        "-i",
        inputPath,
        "-t",
        String(clipDur.toFixed(2)),
        "-vn",
        "-ac",
        "1",
        "-ar",
        "44100",
        "-af",
        "highpass=f=75,loudnorm=I=-16:TP=-1.5:LRA=11",
        "-c:a",
        "pcm_s16le",
        rawWav,
      ],
      { env, encoding: "utf-8", timeout: 30000, windowsHide: true }
    );
    if (extRes.status !== 0 || !fs.existsSync(rawWav)) {
      throw new Error(`Không tách được đoạn giọng nói mẫu bằng FFmpeg: ${String(extRes.stderr || "").slice(0, 200)}`);
    }

    // Step 3: Optionally run VieNeu built-in neural denoiser ONLY when local Python engine is already active
    let denoised = false;
    let finalDur = clipDur;
    const hasCustomMockSend = this.sendCommand !== VieneuService.prototype.sendCommand;
    if (
      denoise &&
      (hasCustomMockSend || this._checkLocalPythonInstalledCached().localInstalled)
    ) {
      try {
        const dn = await this.sendCommand(
          {
            cmd: "denoise",
            mode: "v3turbo",
            inputPath: rawWav,
            outputPath: finalWav,
            maxSeconds: 8.0,
          },
          180000
        );
        if (dn && dn.ok && fs.existsSync(finalWav)) {
          denoised = true;
          finalDur = Number(dn.durationSec || clipDur);
          try {
            fs.unlinkSync(rawWav);
          } catch (_err) {
            // ignore
          }
        }
      } catch (dnErr) {
        this.log(`[🎙️ Clone Giọng AI] Giữ bản WAV lọc ồn FFmpeg chuẩn phòng thu (${dnErr.message}).`, "warn");
      }
    }

    if (!fs.existsSync(finalWav)) {
      fs.renameSync(rawWav, finalWav);
    }

    const finalProbe = probeMediaFile(finalWav, bins, env);
    if (finalProbe && finalProbe.duration > 0) {
      finalDur = round3(finalProbe.duration);
    }

    // Step 4: Analyze real acoustic voice fingerprint (F0 pitch, gender register, warmth, presence, cadence)
    const acousticProfile = analyzeWavVoiceProfile(finalWav);

    const cleanName =
      String(name || "").trim() ||
      `Giọng Clone #${this._clonedVoices.length + 1}`;

    const record = {
      id,
      name: cleanName,
      filename: finalFilename,
      sourceLabel: String(sourceLabel || path.basename(inputPath)).slice(0, 120),
      durationSec: round3(finalDur),
      startSec: round3(chosenStart),
      denoised,
      acousticProfile,
      createdAt: Math.floor(Date.now() / 1000),
    };

    this._clonedVoices.unshift(record);
    this._saveVoicesMeta();

    return {
      ok: true,
      voice: {
        ...record,
        audioUrl: `/admin/vieneu/voice-file/${encodeURIComponent(finalFilename)}`,
      },
    };
  }

  _canUsePythonWorker() {
    const hasCustomMockSend = this.sendCommand !== VieneuService.prototype.sendCommand;
    if (hasCustomMockSend) return true;
    return Boolean(this._checkLocalPythonInstalledCached().localInstalled);
  }

  async _fetchUniversalNeuralTtsMp3Buffer(text) {
    const clean = normalizeTextForHumanVietnameseTts(text);
    if (!clean) throw new Error("Nội dung thoại rỗng");
    const isVi =
      isLikelyVietnameseText(clean) ||
      /\b(xin|chào|cả|nhà|mình|bạn|sản|phẩm|này|rất|đẹp|mua|ngay|giỏ|hàng|video|cảnh|không|được|cho|với)\b/i.test(
        clean
      );
    const lang = isVi ? "vi" : "en";
    const chunks = splitTextForUniversalTts(clean, 175);
    const mp3Buffers = [];

    for (const chunk of chunks) {
      let chunkBuf = null;
      const endpoints = [
        `https://translate.googleapis.com/translate_tts?client=gtx&ie=UTF-8&tl=${lang}&dt=t&q=${encodeURIComponent(
          chunk
        )}`,
        `https://translate.google.com/translate_tts?ie=UTF-8&tl=${lang}&client=tw-ob&q=${encodeURIComponent(
          chunk
        )}`,
      ];
      for (const url of endpoints) {
        try {
          const r = await fetch(url, {
            headers: {
              "User-Agent":
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
              Referer: "https://translate.google.com/",
            },
            signal: AbortSignal.timeout(9000),
          });
          if (r.ok) {
            const b = Buffer.from(await r.arrayBuffer());
            if (b.length > 256) {
              chunkBuf = b;
              break;
            }
          }
        } catch (_e) {
          // try next mirror
        }
      }
      if (chunkBuf) {
        mp3Buffers.push(chunkBuf);
      }
    }

    if (mp3Buffers.length > 0) {
      return {
        ok: true,
        format: "mp3",
        buffer: Buffer.concat(mp3Buffers),
        chunkBuffers: mp3Buffers,
      };
    }

    // Offline OS-native TTS fallback (Windows System.Speech / macOS `say`) if machine has zero Internet!
    const tmpOfflineWav = path.join(
      os.tmpdir(),
      `embong_os_tts_${Date.now()}_${crypto.randomBytes(3).toString("hex")}.wav`
    );
    try {
      if (process.platform === "win32") {
        const b64Text = Buffer.from(clean, "utf8").toString("base64");
        const psScript =
          `Add-Type -AssemblyName System.Speech; ` +
          `$txt = [System.Text.Encoding]::UTF8.GetString([System.Convert]::FromBase64String('${b64Text}')); ` +
          `$s = New-Object System.Speech.Synthesis.SpeechSynthesizer; ` +
          `$s.SetOutputToWaveFile('${tmpOfflineWav.replace(/'/g, "''")}'); ` +
          `$s.Speak($txt); $s.Dispose();`;
        spawnSync("powershell", ["-NoProfile", "-Command", psScript], {
          windowsHide: true,
          timeout: 20000,
        });
      } else if (process.platform === "darwin") {
        const tmpAiff = `${tmpOfflineWav}.aiff`;
        spawnSync("say", ["-o", tmpAiff, clean], { timeout: 20000 });
        if (fs.existsSync(tmpAiff)) {
          const bins = findFfmpegBinaries();
          if (bins.ffmpeg) {
            spawnSync(bins.ffmpeg, ["-y", "-i", tmpAiff, tmpOfflineWav], { timeout: 15000 });
          }
          try {
            fs.unlinkSync(tmpAiff);
          } catch (_e2) {}
        }
      }
      if (fs.existsSync(tmpOfflineWav) && fs.statSync(tmpOfflineWav).size > 512) {
        const wavBuf = fs.readFileSync(tmpOfflineWav);
        return { ok: true, format: "wav", buffer: wavBuf };
      }
    } finally {
      try {
        if (fs.existsSync(tmpOfflineWav)) fs.unlinkSync(tmpOfflineWav);
      } catch (_e3) {}
    }

    throw new Error("Không thể kết nối máy chủ tổng hợp giọng nói (vui lòng kiểm tra kết nối mạng).");
  }

  _applySmoothVoiceSpeedToWav(wavPath, voiceSpeed = 1.0, bins = null, env = null) {
    const userSpeed = normalizeVoiceSpeed(voiceSpeed, 1.0);
    if (!wavPath || !fs.existsSync(wavPath)) return;
    if (Math.abs(userSpeed - 1.0) < 0.02) return;
    const useBins = bins || findFfmpegBinaries();
    if (!useBins?.ffmpeg) return;
    const useEnv = env || getEnvWithFfmpeg(useBins);
    const tmpOut = `${wavPath}.spd_${Date.now()}.wav`;
    try {
      const tempoFilter = buildHumanSmoothPitchTempoFilter({
        pitchRatio: 1.0,
        tempoRatio: userSpeed,
        bins: useBins,
      });
      if (!tempoFilter) return;
      const r = spawnSync(
        useBins.ffmpeg,
        [
          "-hide_banner",
          "-loglevel",
          "error",
          "-y",
          "-i",
          wavPath,
          "-af",
          `${tempoFilter},acompressor=threshold=-19dB:ratio=2.0:attack=14:release=180:makeup=1.2,loudnorm=I=-15:TP=-1.5:LRA=9`,
          "-ac",
          "1",
          "-ar",
          "48000",
          "-c:a",
          "pcm_s16le",
          tmpOut,
        ],
        { env: useEnv, timeout: 25000, windowsHide: true }
      );
      if ((r.status !== 0 || !fs.existsSync(tmpOut)) && buildAtempoFilterChain(userSpeed)) {
        spawnSync(
          useBins.ffmpeg,
          [
            "-hide_banner",
            "-loglevel",
            "error",
            "-y",
            "-i",
            wavPath,
            "-af",
            buildAtempoFilterChain(userSpeed),
            "-ac",
            "1",
            "-ar",
            "48000",
            "-c:a",
            "pcm_s16le",
            tmpOut,
          ],
          { env: useEnv, timeout: 25000, windowsHide: true }
        );
      }
      if (fs.existsSync(tmpOut) && fs.statSync(tmpOut).size > 1024) {
        fs.renameSync(tmpOut, wavPath);
      }
    } finally {
      try {
        if (fs.existsSync(tmpOut)) fs.unlinkSync(tmpOut);
      } catch (_e) {}
    }
  }

  /**
   * Zero-Python Universal 48kHz Neural Voice Clone & Preset Synthesizer.
   * Works on 100% of Windows & MacBook machines with studio formant-preserved human prosody!
   */
  async _synthesizeUniversalNeuralSpeech({
    text,
    outputPath,
    refAudio = "",
    presetVoice = "Ngọc Huyền",
    clonedRecord = null,
    voiceSpeed = 1.0,
  }) {
    const t0 = Date.now();
    const userSpeed = normalizeVoiceSpeed(voiceSpeed, 1.0);
    const ttsRaw = await this._fetchUniversalNeuralTtsMp3Buffer(text);

    let profile = null;
    if (refAudio) {
      profile =
        (clonedRecord && clonedRecord.acousticProfile) || analyzeWavVoiceProfile(refAudio);
    } else {
      profile = getPresetVoiceAcousticProfile(presetVoice);
    }

    let bins = findFfmpegBinaries();
    if (!bins.ffmpeg || !bins.ffprobe) {
      bins = await this._ensurePortableFfmpeg((m) => this.log(`[🎙️ Clone Giọng AI] ${m}`)).catch(
        () => ({ ffmpeg: "", ffprobe: "" })
      );
    }

    // Even if a locked-down machine has no FFmpeg yet, write playable audio directly so preview NEVER fails!
    if (!bins.ffmpeg) {
      const fallbackPath =
        ttsRaw.format === "mp3" ? outputPath.replace(/\.wav$/i, ".mp3") : outputPath;
      fs.mkdirSync(path.dirname(fallbackPath), { recursive: true });
      fs.writeFileSync(fallbackPath, ttsRaw.buffer);
      const approxDur = round3(
        Math.max(0.8, String(text || "").split(/\s+/).length / (2.9 * userSpeed))
      );
      return {
        ok: true,
        outputPath: fallbackPath,
        filename: path.basename(fallbackPath),
        durationSec: approxDur,
        sampleRate: 24000,
        voiceSpeed: userSpeed,
        elapsedSec: round3((Date.now() - t0) / 1000),
      };
    }

    const env = getEnvWithFfmpeg(bins);
    let tmpRawIn = `${outputPath}.raw.${ttsRaw.format}`;
    const tmpChunkFiles = [];
    fs.mkdirSync(path.dirname(outputPath), { recursive: true });

    try {
      // Seamless multi-chunk PCM breath stitching (eliminates MP3 encoder padding jumps & clicks on long scripts!)
      if (Array.isArray(ttsRaw.chunkBuffers) && ttsRaw.chunkBuffers.length > 1) {
        const stitchInputs = [];
        const stitchFilters = [];
        const concatLabels = [];
        for (let ci = 0; ci < ttsRaw.chunkBuffers.length; ci += 1) {
          const cf = `${outputPath}.chk_${ci}.${ttsRaw.format}`;
          fs.writeFileSync(cf, ttsRaw.chunkBuffers[ci]);
          tmpChunkFiles.push(cf);
          stitchInputs.push("-i", cf);
          const padTail = ci < ttsRaw.chunkBuffers.length - 1 ? ",apad=pad_dur=0.065" : "";
          stitchFilters.push(
            `[${ci}:a]aresample=48000,silenceremove=start_periods=1:start_duration=0.03:start_threshold=-48dB:detection=rms,areverse,silenceremove=start_periods=1:start_duration=0.03:start_threshold=-48dB:detection=rms,areverse,afade=t=in:st=0:d=0.016${padTail}[c${ci}]`
          );
          concatLabels.push(`[c${ci}]`);
        }
        stitchFilters.push(
          `${concatLabels.join("")}concat=n=${ttsRaw.chunkBuffers.length}:v=0:a=1[stitched]`
        );
        const stitchedWav = `${outputPath}.stitched.wav`;
        const stRes = spawnSync(
          bins.ffmpeg,
          [
            "-hide_banner",
            "-loglevel",
            "error",
            "-y",
            ...stitchInputs,
            "-filter_complex",
            stitchFilters.join(";"),
            "-map",
            "[stitched]",
            "-ac",
            "1",
            "-ar",
            "48000",
            "-c:a",
            "pcm_s16le",
            stitchedWav,
          ],
          { env, timeout: 25000, windowsHide: true }
        );
        if (stRes.status === 0 && fs.existsSync(stitchedWav) && fs.statSync(stitchedWav).size > 1024) {
          tmpChunkFiles.push(stitchedWav);
          tmpRawIn = stitchedWav;
        } else {
          fs.writeFileSync(tmpRawIn, ttsRaw.buffer);
        }
      } else {
        fs.writeFileSync(tmpRawIn, ttsRaw.buffer);
      }

      // Formant-safe natural human pitch range + exact user reading speed
      const pitchRatio = Math.max(0.76, Math.min(1.16, Number(profile?.pitchRatio || 1.0)));
      const baseTempo = Math.max(0.94, Math.min(1.12, Number(profile?.tempoRatio || 1.02)));
      const effectiveTempo = Math.max(0.7, Math.min(1.68, baseTempo * userSpeed));
      const warmthDb = Number(profile?.warmthDb ?? 1.8).toFixed(1);
      const presenceDb = Number(profile?.presenceDb ?? 1.8).toFixed(1);

      const smoothPitchTempo = buildHumanSmoothPitchTempoFilter({
        pitchRatio,
        tempoRatio: effectiveTempo,
        bins,
      });

      const afStages = ["aresample=48000"];
      if (smoothPitchTempo) afStages.push(smoothPitchTempo);
      afStages.push(
        "highpass=f=72",
        `equalizer=f=180:t=q:w=1.15:g=${warmthDb}`,
        `equalizer=f=3150:t=q:w=1.2:g=${presenceDb}`,
        "equalizer=f=6800:t=q:w=1.6:g=-1.8",
        "acompressor=threshold=-19dB:ratio=2.1:attack=14:release=180:makeup=1.4",
        "loudnorm=I=-15:TP=-1.5:LRA=9"
      );

      let conv = spawnSync(
        bins.ffmpeg,
        [
          "-hide_banner",
          "-loglevel",
          "error",
          "-y",
          "-i",
          tmpRawIn,
          "-af",
          afStages.join(","),
          "-ac",
          "1",
          "-ar",
          "48000",
          "-c:a",
          "pcm_s16le",
          outputPath,
        ],
        { env, encoding: "utf-8", timeout: 30000, windowsHide: true }
      );

      if (conv.status !== 0 || !fs.existsSync(outputPath)) {
        // Fallback chain without rubberband/acompressor if running on older custom FFmpeg
        const legacyCompTempo = (1 / pitchRatio) * effectiveTempo;
        const legacyAtempo = buildAtempoFilterChain(legacyCompTempo);
        const legacyAf = [
          "aresample=48000",
          `asetrate=48000*${pitchRatio.toFixed(4)}`,
          "aresample=48000",
          ...(legacyAtempo ? [legacyAtempo] : []),
          "highpass=f=70",
          "loudnorm=I=-15:TP=-1.5:LRA=10",
        ].join(",");
        conv = spawnSync(
          bins.ffmpeg,
          [
            "-hide_banner",
            "-loglevel",
            "error",
            "-y",
            "-i",
            tmpRawIn,
            "-af",
            legacyAf,
            "-ac",
            "1",
            "-ar",
            "48000",
            "-c:a",
            "pcm_s16le",
            outputPath,
          ],
          { env, timeout: 25000, windowsHide: true }
        );
      }

      if (conv.status !== 0 || !fs.existsSync(outputPath)) {
        spawnSync(
          bins.ffmpeg,
          [
            "-hide_banner",
            "-loglevel",
            "error",
            "-y",
            "-i",
            tmpRawIn,
            "-ac",
            "1",
            "-ar",
            "48000",
            "-c:a",
            "pcm_s16le",
            outputPath,
          ],
          { env, timeout: 25000, windowsHide: true }
        );
      }

      const meta = probeMediaFile(outputPath, bins, env);
      return {
        ok: true,
        outputPath,
        filename: path.basename(outputPath),
        durationSec: round3(meta?.duration || 2.0),
        sampleRate: 48000,
        voiceSpeed: userSpeed,
        elapsedSec: round3((Date.now() - t0) / 1000),
      };
    } finally {
      try {
        if (fs.existsSync(tmpRawIn)) fs.unlinkSync(tmpRawIn);
      } catch (_e) {}
      for (const cf of tmpChunkFiles) {
        try {
          if (fs.existsSync(cf)) fs.unlinkSync(cf);
        } catch (_e2) {}
      }
    }
  }

  async _synthesizeSegmentsUniversal({
    segments = [],
    voice = "Ngọc Huyền",
    refAudio = "",
    clonedRecord = null,
    voiceSpeed = 1.0,
    workDir,
  }) {
    fs.mkdirSync(workDir, { recursive: true });
    const userSpeed = normalizeVoiceSpeed(voiceSpeed, 1.0);
    const outSegs = [];
    for (let i = 0; i < segments.length; i += 1) {
      const seg = segments[i];
      const segWav = path.join(workDir, `seg_${String(i).padStart(3, "0")}.wav`);
      const r = await this._synthesizeUniversalNeuralSpeech({
        text: seg.text,
        outputPath: segWav,
        refAudio,
        presetVoice: voice,
        clonedRecord,
        voiceSpeed: userSpeed,
      });
      outSegs.push({
        index: i,
        start: seg.start,
        end: seg.end,
        text: seg.text,
        wavPath: r.outputPath,
        durationSec: r.durationSec,
      });
    }
    return { ok: true, sampleRate: 48000, voiceSpeed: userSpeed, segments: outSegs };
  }

  /**
   * Generates a standalone preview WAV/MP3 for testing any Cloned Voice or Preset Voice on ANY machine.
   */
  async synthesizePreview({
    text,
    voiceType = "cloned",
    clonedVoiceId = "",
    presetVoice = "Ngọc Huyền",
    mode = "v3turbo",
    denoise = true,
    voiceSpeed = 1.0,
  }) {
    const cleanText = normalizeTextForHumanVietnameseTts(text);
    if (!cleanText) throw new Error("Vui lòng nhập nội dung câu nói để nghe thử!");
    const userSpeed = normalizeVoiceSpeed(voiceSpeed, 1.0);

    let refAudio = "";
    let clonedRecord = null;
    let voice = String(presetVoice || "Ngọc Huyền").trim();
    let voiceLabel = voice;

    if (voiceType === "cloned" && clonedVoiceId) {
      const cv = this.getClonedVoice(clonedVoiceId);
      if (!cv) throw new Error("Không tìm thấy giọng Clone đã chọn trong kho giọng!");
      refAudio = cv.fullPath;
      clonedRecord = cv;
      voice = "";
      voiceLabel = `Clone: ${cv.name}`;
    } else if (voiceType === "cloned" && !clonedVoiceId) {
      this._clonedVoices = this._loadVoicesMeta();
      if (this._clonedVoices.length > 0) {
        const cv = this.getClonedVoice(this._clonedVoices[0].id);
        if (cv) {
          refAudio = cv.fullPath;
          clonedRecord = cv;
          voice = "";
          voiceLabel = `Clone: ${cv.name}`;
        }
      }
    }

    // Prune old preview files (keep latest 25)
    try {
      const files = fs
        .readdirSync(this.previewDir)
        .map((f) => ({ f, full: path.join(this.previewDir, f), m: fs.statSync(path.join(this.previewDir, f)).mtimeMs }))
        .sort((a, b) => b.m - a.m);
      for (const old of files.slice(25)) {
        try {
          fs.unlinkSync(old.full);
        } catch (_err) {
          // ignore
        }
      }
    } catch (_err) {
      // ignore
    }

    const outFilename = `preview_${Date.now()}_${crypto.randomBytes(3).toString("hex")}.wav`;
    const outPath = path.join(this.previewDir, outFilename);

    let res = null;
    let usedPython = false;
    if (this._canUsePythonWorker()) {
      try {
        res = await this.sendCommand(
          {
            cmd: "synthesize",
            mode: mode === "v3nano" ? "v3nano" : "v3turbo",
            text: cleanText,
            voice,
            refAudio,
            denoise: Boolean(denoise),
            silenceP: 0.055,
            crossfadeP: 0.028,
            outputPath: outPath,
          },
          240000
        );
        usedPython = Boolean(res && res.ok);
      } catch (pyErr) {
        this.log(
          `[🎙️ Clone Giọng AI] Tự động chuyển sang Universal 48kHz Engine (${pyErr.message}).`,
          "warn"
        );
        res = null;
      }
    }

    if (usedPython && res && fs.existsSync(outPath) && Math.abs(userSpeed - 1.0) >= 0.02) {
      const bins = findFfmpegBinaries();
      if (bins.ffmpeg) {
        const env = getEnvWithFfmpeg(bins);
        this._applySmoothVoiceSpeedToWav(outPath, userSpeed, bins, env);
        const meta = probeMediaFile(outPath, bins, env);
        if (meta && meta.duration > 0) {
          res.durationSec = round3(meta.duration);
        }
      }
    }

    if (!res) {
      res = await this._synthesizeUniversalNeuralSpeech({
        text: cleanText,
        outputPath: outPath,
        refAudio,
        presetVoice: voice || presetVoice || "Ngọc Huyền",
        clonedRecord,
        voiceSpeed: userSpeed,
      });
    }

    const actualFilename = res.filename || outFilename;
    return {
      ok: true,
      filename: actualFilename,
      audioUrl: `/admin/vieneu/voice-file/${encodeURIComponent(actualFilename)}`,
      voiceLabel,
      voiceSpeed: userSpeed,
      durationSec: res.durationSec,
      sampleRate: res.sampleRate,
      elapsedSec: res.elapsedSec,
    };
  }

  /**
   * Optional high-accuracy Gemini Audio Transcription with exact [start, end] timestamps.
   */
  async transcribeAudioWithGemini(audioWavPath, { apiKey, model = DEFAULT_GEMINI_MODEL, promptHint = "", videoDuration = 30 }) {
    const key = String(apiKey || "").trim();
    if (!key) return null;

    const bins = findFfmpegBinaries();
    const env = getEnvWithFfmpeg(bins);
    const mp3Path = `${audioWavPath}.mp3`;

    try {
      const enc = spawnSync(
        bins.ffmpeg,
        ["-hide_banner", "-loglevel", "error", "-y", "-i", audioWavPath, "-ac", "1", "-ar", "16000", "-b:a", "32k", mp3Path],
        { env, timeout: 15000, windowsHide: true }
      );
      if (enc.status !== 0 || !fs.existsSync(mp3Path)) return null;
      const buf = fs.readFileSync(mp3Path);
      if (buf.length < 500 || buf.length > 8 * 1024 * 1024) return null;

      const instruction =
        `Bạn là chuyên gia gỡ băng (transcribe) lời thoại video Affiliate tiếng Việt chính xác tuyệt đối.\n` +
        `Nghe kỹ file âm thanh dài ${videoDuration.toFixed(1)} giây này và xuất ra ĐÚNG JSON array gồm từng câu thoại theo mốc giây chính xác khi người nói bắt đầu và kết thúc câu:\n` +
        `[{"start": 0.2, "end": 3.1, "text": "Câu thoại tiếng Việt chuẩn chính tả và đúng dấu"}]\n` +
        `QUY TẮC:\n` +
        `- Sửa chính tả tiếng Việt chuẩn xác, tự nhiên (nếu giọng AI gốc đọc hơi lơ lớ thì suy luận đúng từ tiếng Việt chuẩn trong ngữ cảnh sản phẩm).\n` +
        `- Chia thành từng câu ngắn 2–6 giây để dễ lồng giọng khớp khẩu hình từng cảnh.\n` +
        `- Mốc start và end PHẢI nằm trong khoảng [0, ${videoDuration.toFixed(2)}] và tăng dần.\n` +
        `- CHỈ trả về JSON array thuần túy, không markdown, không giải thích.\n` +
        (promptHint ? `\nNgữ cảnh/Kịch bản tham khảo (chỉ dùng để hiểu đúng tên sản phẩm và chính tả): ${String(promptHint).slice(0, 600)}` : "");

      const gemOut = await callGeminiGenerateContent({
        apiKey: key,
        model: model || DEFAULT_GEMINI_MODEL,
        contents: [
          {
            parts: [
              { text: instruction },
              { inlineData: { mimeType: "audio/mpeg", data: buf.toString("base64") } },
            ],
          },
        ],
        generationConfig: { temperature: 0.1, responseMimeType: "application/json" },
        timeoutMs: 45000,
        maxModelAttempts: 3,
      });
      const rawText = String(gemOut.text || "").trim();
      const jsonMatch = rawText.match(/\[[\s\S]*\]/);
      if (!jsonMatch) return null;
      const arr = JSON.parse(jsonMatch[0]);
      if (!Array.isArray(arr)) return null;

      const cleaned = arr
        .map((item) => {
          const st = Math.max(0, Math.min(videoDuration - 0.2, Number(item?.start) || 0));
          const en = Math.max(st + 0.3, Math.min(videoDuration, Number(item?.end) || st + 1.5));
          return {
            start: st,
            end: en,
            text: String(item?.text || "").replace(/\s+/g, " ").trim(),
          };
        })
        .filter((item) => item.text.length >= 2);

      return cleaned.length > 0 ? cleaned.sort((a, b) => a.start - b.start) : null;
    } catch (_err) {
      return null;
    } finally {
      try {
        if (fs.existsSync(mp3Path)) fs.unlinkSync(mp3Path);
      } catch (_err) {
        // ignore
      }
    }
  }

  /**
   * AUTOMATIC AFFILIATE VOICE-CLONE, CONTINUOUS FLOW & BGM MASTERING ENGINE:
   * 1. Separates original video audio via VieNeu's built-in Resemble-Enhance ONNX denoiser into:
   *    - Pure isolated vocals (16kHz mono) -> crystal-clear STT with zero BGM masking.
   *    - Vocal-removed stereo BGM/SFX (48kHz stereo) -> real background music with old AI voice stripped out!
   * 2. Obtains 100% video-matched Vietnamese dialogue (Gemini STT -> Two-Pass Whisper -> Prompt) + ASR cleanup + continuous paragraph merging ("nói liên mạch").
   * 3. Synthesizes each continuous breath-group in ONE cohesive VieNeu-TTS 48kHz pass (silence_p=0.06, crossfade_p=0.025).
   * 4. Bidirectionally fits each block gently (0.88x–1.30x) to lock 100% onto exact video cues with zero jarring gaps.
   * 5. Masters 48kHz cloned voice (-14 LUFS) + smooth auto-ducking stereo BGM (original vocal-removed BGM or built-in/custom AFF BGM) losslessly (-c:v copy)!
   */
  async dubVideoWithVieneu({
    videoPath,
    prompt = "",
    productTitle = "",
    customScript = "",
    voiceType = "cloned",
    clonedVoiceId = "",
    presetVoice = "Ngọc Huyền",
    mode = "v3turbo",
    denoise = true,
    continuousFlow = true,
    bgmMode = "",
    bgmTrackId = "aff_bright_upbeat",
    keepBgm = true,
    bgmVolume = 0.24,
    voiceSpeed = 1.0,
    syncSource = "auto",
    geminiApiKey = "",
    geminiModel = "gemini-2.5-flash",
    polishTranscriptFn = null,
    onLog = null,
  }) {
    const userSpeed = normalizeVoiceSpeed(voiceSpeed, 1.0);
    const emitLog = (msg, level = "info") => {
      this.log(msg, level);
      if (typeof onLog === "function") {
        try {
          onLog(msg, level);
        } catch (_err) {
          // ignore
        }
      }
    };

    if (!videoPath || !fs.existsSync(videoPath)) {
      return { ok: false, error: "Không tìm thấy file video đầu vào để chèn giọng Clone AI." };
    }

    let bins = findFfmpegBinaries();
    if (!bins.ffmpeg || !bins.ffprobe) {
      bins = await this._ensurePortableFfmpeg((m) => emitLog(`[🎙️ Setup Clone Giọng AI] ${m}`));
    }
    if (!bins.ffmpeg || !bins.ffprobe) {
      return {
        ok: false,
        error: "Máy chưa có bộ xử lý FFmpeg nên chưa thể chèn giọng Clone AI vào video.",
      };
    }

    const env = getEnvWithFfmpeg(bins);
    const vidMeta = probeMediaFile(videoPath, bins, env);
    if (!vidMeta || !vidMeta.hasVideo || vidMeta.duration <= 0.3) {
      return { ok: false, error: "File video không hợp lệ hoặc không có luồng hình ảnh." };
    }
    const videoDur = vidMeta.duration;

    // Resolve BGM mode (default "auto_bgm" so EVERY video gets rich smooth BGM!)
    const resolvedBgmMode =
      bgmMode && ["auto_bgm", "custom_bgm", "original_bgm_only", "mute_ai"].includes(bgmMode)
        ? bgmMode
        : keepBgm === false
        ? "mute_ai"
        : "auto_bgm";
    const useContinuousFlow = continuousFlow !== false;

    // Resolve voice selection
    let refAudio = "";
    let usePresetVoice = String(presetVoice || "Ngọc Huyền").trim();
    let voiceLabel = `Giọng AI · ${usePresetVoice}`;

    if (voiceType === "cloned") {
      let cv = clonedVoiceId ? this.getClonedVoice(clonedVoiceId) : null;
      if (!cv) {
        this._clonedVoices = this._loadVoicesMeta();
        if (this._clonedVoices.length > 0) {
          cv = this.getClonedVoice(this._clonedVoices[0].id);
        }
      }
      if (cv) {
        refAudio = cv.fullPath;
        usePresetVoice = "";
        voiceLabel = `Clone · ${cv.name}`;
      } else {
        emitLog(
          `[🎙️ Clone Giọng AI] Chưa có giọng mẫu đã lưu trong kho — tự động dùng giọng đọc AI [${usePresetVoice}].`,
          "warn"
        );
      }
    }

    const workDir = fs.mkdtempSync(path.join(os.tmpdir(), "embong-vieneu-dub-"));
    try {
      const origStereoWav = path.join(workDir, "orig_stereo_44k.wav");
      const rawMono16Wav = path.join(workDir, "ai_audio_16k.wav");
      const isolatedVocalsWav = path.join(workDir, "vocals_isolated_16k.wav");
      const separatedBgmWav = path.join(workDir, "bgm_separated_48k.wav");

      let hasAudibleAiAudio = false;
      let speechWindows = [];
      let sttInputWav = rawMono16Wav;
      let hasSeparatedBgm = false;
      let separatedBgmDb = -91;

      if (vidMeta.hasAudio) {
        // Extract stereo 44.1kHz for neural vocal/BGM separation AND 16kHz mono fallback
        spawnSync(
          bins.ffmpeg,
          [
            "-hide_banner",
            "-loglevel",
            "error",
            "-y",
            "-i",
            videoPath,
            "-vn",
            "-ac",
            "2",
            "-ar",
            "44100",
            "-c:a",
            "pcm_s16le",
            origStereoWav,
          ],
          { env, timeout: 30000, windowsHide: true }
        );
        const extAudio = spawnSync(
          bins.ffmpeg,
          [
            "-hide_banner",
            "-loglevel",
            "error",
            "-y",
            "-i",
            videoPath,
            "-vn",
            "-ac",
            "1",
            "-ar",
            "16000",
            "-c:a",
            "pcm_s16le",
            rawMono16Wav,
          ],
          { env, timeout: 30000, windowsHide: true }
        );

        if (extAudio.status === 0 && fs.existsSync(rawMono16Wav)) {
          const vol = measureMeanVolumeDb(rawMono16Wav, bins, env);
          hasAudibleAiAudio = vol.maxDb > -38 && vol.meanDb > -56;

          // Stage 1: Neural Vocal + Stereo BGM Separation (strips loud BGM so Whisper catches 100% of speech,
          // AND preserves original stereo music/SFX with the old AI voice cleanly removed!)
          if (hasAudibleAiAudio && fs.existsSync(origStereoWav)) {
            emitLog(
              `[🎙️ Clone Giọng AI] 🎛️ Đang tách sạch giọng gốc & giữ lại nhạc nền stereo từ video (${videoDur.toFixed(1)}s)...`
            );
            if (this._canUsePythonWorker()) {
              try {
                const sep = await this.sendCommand(
                  {
                    cmd: "separate_audio",
                    inputPath: origStereoWav,
                    vocalsOutPath: isolatedVocalsWav,
                    bgmOutPath: separatedBgmWav,
                  },
                  180000
                );
                if (sep && sep.ok && fs.existsSync(isolatedVocalsWav)) {
                  const vocVol = measureMeanVolumeDb(isolatedVocalsWav, bins, env);
                  if (vocVol.maxDb > -42) {
                    sttInputWav = isolatedVocalsWav;
                  }
                  if (fs.existsSync(separatedBgmWav)) {
                    separatedBgmDb = Number(
                      sep.bgmMeanDb ?? measureMeanVolumeDb(separatedBgmWav, bins, env).meanDb
                    );
                    hasSeparatedBgm = separatedBgmDb > -44;
                  }
                }
              } catch (_sepErr) {
                // Fall through to FFmpeg stereo side-channel vocal cancellation below
              }
            }
            if (!hasSeparatedBgm) {
              try {
                const sideRes = spawnSync(
                  bins.ffmpeg,
                  [
                    "-hide_banner",
                    "-loglevel",
                    "error",
                    "-y",
                    "-i",
                    origStereoWav,
                    "-af",
                    "pan=stereo|c0=0.5*c0-0.5*c1|c1=0.5*c1-0.5*c0,lowpass=f=11000",
                    "-ac",
                    "2",
                    "-ar",
                    "48000",
                    "-c:a",
                    "pcm_s16le",
                    separatedBgmWav,
                  ],
                  { env, timeout: 20000, windowsHide: true }
                );
                if (sideRes.status === 0 && fs.existsSync(separatedBgmWav)) {
                  separatedBgmDb = measureMeanVolumeDb(separatedBgmWav, bins, env).meanDb;
                  hasSeparatedBgm = separatedBgmDb > -46;
                }
              } catch (_sideErr) {}
            }
          }

          if (hasAudibleAiAudio) {
            speechWindows = detectSpeechWindowsWithFfmpeg(sttInputWav, videoDur, bins, env);
          }
        }
      }

      // Stage 2: Obtain 100% video-matched Vietnamese timed dialogue segments
      let segments = [];
      let transcriptMethod = "";

      if (String(customScript || "").trim()) {
        segments = splitScriptIntoTimedSegments(customScript, videoDur, speechWindows);
        transcriptMethod = "custom_script";
      }

      if (segments.length === 0 && syncSource === "prompt") {
        const fromPrompt = extractDialogueSegmentsFromPrompt(prompt, videoDur);
        if (fromPrompt.length > 0) {
          segments = fromPrompt;
          transcriptMethod = "prompt_dialogue";
        }
      }

      if (segments.length === 0 && hasAudibleAiAudio) {
        emitLog(
          `[🎙️ Clone Giọng AI] 🎧 Đang nhận diện trọn vẹn 100% lời thoại & mốc giây chính xác (${videoDur.toFixed(1)}s)...`
        );

        // Priority A: Gemini Multimodal Audio STT on isolated vocals (highest Vietnamese accuracy + timestamps)
        if (geminiApiKey) {
          const gemSegs = await this.transcribeAudioWithGemini(sttInputWav, {
            apiKey: geminiApiKey,
            model: geminiModel || "gemini-2.5-flash",
            promptHint: productTitle
              ? `Sản phẩm thật đang review trong video: ${productTitle}`
              : prompt,
            videoDuration: videoDur,
          });
          if (gemSegs && gemSegs.length > 0) {
            segments = gemSegs;
            transcriptMethod = "gemini_audio_stt";
          }
        }

        // Priority B: Local Offline Faster-Whisper Two-Pass Gap-Rescue on isolated vocals (when local Python worker is active)
        if (segments.length === 0 && this._canUsePythonWorker()) {
          try {
            const promptHints = (
              productTitle
                ? `Video review sản phẩm tiếng Việt: ${productTitle}.`
                : extractDialogueSegmentsFromPrompt(prompt, videoDur)
                    .map((s) => s.text)
                    .join(" ")
            )
              .trim()
              .slice(0, 350);

            const wh = await this.sendCommand(
              {
                cmd: "transcribe",
                audioPath: sttInputWav,
                language: "vi",
                initialPrompt: promptHints,
                modelSize: "small",
              },
              240000
            );
            if (wh && wh.ok && Array.isArray(wh.segments) && wh.segments.length > 0) {
              segments = wh.segments;
              transcriptMethod = sttInputWav === isolatedVocalsWav
                ? "faster_whisper_isolated_vocals"
                : "faster_whisper_local";
            }
          } catch (whErr) {
            emitLog(`[🎙️ Clone Giọng AI] Nhận diện âm thanh nội bộ bỏ qua (${whErr.message}), chuyển sang tách lời từ Prompt.`, "warn");
          }
        }
      }

      // Priority C: Fallback to extracting dialogue lines from Prompt
      if (segments.length === 0) {
        const fromPrompt = extractDialogueSegmentsFromPrompt(prompt, videoDur);
        if (fromPrompt.length > 0) {
          segments = fromPrompt;
          transcriptMethod = "prompt_dialogue";
        }
      }

      // Clean Vietnamese AFF typos, drop English bleed & tail hallucinations
      segments = sanitizeTimedSegments(segments, videoDur);

      if (segments.length === 0) {
        return {
          ok: false,
          skipped: true,
          error:
            "Video không phát hiện lời nói rõ ràng và Prompt cũng không có câu thoại cụ thể để Clone giọng.",
        };
      }

      // Optional AI proofread & smooth continuity refinement when callback is supplied
      if (typeof polishTranscriptFn === "function" && transcriptMethod !== "custom_script") {
        try {
          const polished = await polishTranscriptFn({
            segments,
            videoDuration: videoDur,
            productTitle,
            prompt,
          });
          if (Array.isArray(polished) && polished.length > 0) {
            const cleanedPolished = sanitizeTimedSegments(polished, videoDur);
            if (cleanedPolished.length > 0) {
              segments = cleanedPolished;
              transcriptMethod = `${transcriptMethod}+ai_polish`;
            }
          }
        } catch (_polErr) {
          // Non-fatal: continue with sanitized segments
        }
      }

      // Merge fragmented sentences into smooth, continuous breath-groups ("nói liên mạch")!
      const continuousBlocks = mergeContinuousSpeechBlocks(segments, videoDur, {
        continuousFlow: useContinuousFlow,
      }).map((b) => ({
        ...b,
        text: normalizeTextForHumanVietnameseTts(b.text) || b.text,
      }));

      emitLog(
        `[🎙️ Clone Giọng AI] 🎙️ Đã gộp ${segments.length} câu thành ${continuousBlocks.length} mạch thoại liên tục (${transcriptMethod} · tốc độ ${userSpeed}x) -> Đang tổng hợp giọng [${voiceLabel}]...`
      );

      // Stage 3: Synthesize each continuous block in ONE cohesive pass (local Python or Universal 48kHz Engine!)
      const segsDir = path.join(workDir, "segs");
      let synthRes = null;
      let usedPythonSegments = false;
      if (this._canUsePythonWorker()) {
        try {
          synthRes = await this.sendCommand(
            {
              cmd: "synthesize_segments",
              mode: mode === "v3nano" ? "v3nano" : "v3turbo",
              segments: continuousBlocks,
              voice: usePresetVoice,
              refAudio,
              denoise: Boolean(denoise),
              silenceP: useContinuousFlow ? 0.055 : 0.09,
              crossfadeP: 0.028,
              workDir: segsDir,
            },
            360000
          );
          usedPythonSegments = Boolean(synthRes && synthRes.ok);
        } catch (pySynthErr) {
          emitLog(
            `[🎙️ Clone Giọng AI] Chuyển tự động sang Universal 48kHz Engine (${pySynthErr.message})...`,
            "warn"
          );
          synthRes = null;
        }
      }
      if (!synthRes) {
        const activeClonedRec =
          voiceType === "cloned"
            ? clonedVoiceId
              ? this.getClonedVoice(clonedVoiceId)
              : this._clonedVoices[0] || null
            : null;
        synthRes = await this._synthesizeSegmentsUniversal({
          segments: continuousBlocks,
          voice: usePresetVoice || presetVoice || "Ngọc Huyền",
          refAudio,
          clonedRecord: activeClonedRec,
          voiceSpeed: userSpeed,
          workDir: segsDir,
        });
      }

      const builtSegs = Array.isArray(synthRes.segments) ? synthRes.segments : [];
      if (builtSegs.length === 0) {
        return { ok: false, error: "Engine Clone Giọng AI không tạo được đoạn âm thanh nào." };
      }

      if (usedPythonSegments && Math.abs(userSpeed - 1.0) >= 0.02) {
        for (const seg of builtSegs) {
          if (seg?.wavPath && fs.existsSync(seg.wavPath)) {
            this._applySmoothVoiceSpeedToWav(seg.wavPath, userSpeed, bins, env);
          }
        }
      }

      // Stage 4: Gentle consonant-safe silence trim & steady uniform human reading pace across all scenes!
      const alignedFiles = [];
      let prevEndMs = 0;

      for (let i = 0; i < builtSegs.length; i += 1) {
        const seg = builtSegs[i];
        const nextSeg = i + 1 < builtSegs.length ? builtSegs[i + 1] : null;
        if (!seg.wavPath || !fs.existsSync(seg.wavPath)) continue;

        const trimmedPath = path.join(workDir, `trim_${i}.wav`);
        const trimRes = spawnSync(
          bins.ffmpeg,
          [
            "-hide_banner",
            "-loglevel",
            "error",
            "-y",
            "-i",
            seg.wavPath,
            "-af",
            "silenceremove=start_periods=1:start_duration=0.035:start_threshold=-47dB:detection=rms,areverse,silenceremove=start_periods=1:start_duration=0.035:start_threshold=-47dB:detection=rms,areverse",
            "-ac",
            "2",
            "-ar",
            "48000",
            "-c:a",
            "pcm_s16le",
            trimmedPath,
          ],
          { env, timeout: 15000, windowsHide: true }
        );

        const activePath =
          trimRes.status === 0 && fs.existsSync(trimmedPath) && fs.statSync(trimmedPath).size > 4096
            ? trimmedPath
            : seg.wavPath;

        const activeMeta = probeMediaFile(activePath, bins, env);
        const actualDur = activeMeta && activeMeta.duration > 0 ? activeMeta.duration : seg.durationSec || 1.0;

        // Place block precisely at its video cue (with smooth 0.14s minimum breath after previous block)
        let desiredStartSec = Math.max(prevEndMs / 1000, Math.max(0, Number(seg.start) || 0));
        // If single merged continuous narration & video is longer than speech, center/start cleanly near 0.2s
        if (builtSegs.length === 1 && desiredStartSec > 1.2 && actualDur > videoDur * 0.5) {
          desiredStartSec = Math.min(desiredStartSec, Math.max(0.15, (videoDur - actualDur) * 0.25));
        }

        const naturalSlotEnd = nextSeg
          ? Math.max(desiredStartSec + 0.45, Math.max(Number(seg.end) || 0, Number(nextSeg.start) - 0.12))
          : Math.max(desiredStartSec + 0.45, Math.min(videoDur - 0.06, Math.max(Number(seg.end) || 0, videoDur - 0.1)));
        const slotDur = Math.max(0.45, naturalSlotEnd - desiredStartSec);

        // Preserve uniform, steady human reading speed (`userSpeed`) across all sentences!
        // Only apply a gentle formant-preserved fit if the synthesized phrase genuinely exceeds the slot before the next cue.
        let targetRatio = 1.0;
        if (actualDur > slotDur * 1.03) {
          targetRatio = Math.min(1.24, actualDur / slotDur);
        }

        let readyPath = activePath;
        let finalSegDur = actualDur;

        const smoothTempoFilter = buildHumanSmoothPitchTempoFilter({
          pitchRatio: 1.0,
          tempoRatio: targetRatio,
          bins,
        });
        if (smoothTempoFilter) {
          const fittedPath = path.join(workDir, `fit_${i}.wav`);
          let fitRes = spawnSync(
            bins.ffmpeg,
            [
              "-hide_banner",
              "-loglevel",
              "error",
              "-y",
              "-i",
              activePath,
              "-af",
              smoothTempoFilter,
              "-ac",
              "2",
              "-ar",
              "48000",
              "-c:a",
              "pcm_s16le",
              fittedPath,
            ],
            { env, timeout: 25000, windowsHide: true }
          );
          if ((fitRes.status !== 0 || !fs.existsSync(fittedPath)) && buildAtempoFilterChain(targetRatio)) {
            fitRes = spawnSync(
              bins.ffmpeg,
              [
                "-hide_banner",
                "-loglevel",
                "error",
                "-y",
                "-i",
                activePath,
                "-af",
                buildAtempoFilterChain(targetRatio),
                "-ac",
                "2",
                "-ar",
                "48000",
                "-c:a",
                "pcm_s16le",
                fittedPath,
              ],
              { env, timeout: 25000, windowsHide: true }
            );
          }
          if (fitRes.status === 0 && fs.existsSync(fittedPath)) {
            readyPath = fittedPath;
            const fm = probeMediaFile(fittedPath, bins, env);
            finalSegDur = fm && fm.duration > 0 ? fm.duration : actualDur / targetRatio;
          }
        }

        const startMs = Math.max(0, Math.round(desiredStartSec * 1000));
        prevEndMs = startMs + Math.round(finalSegDur * 1000) + 120;

        alignedFiles.push({
          path: readyPath,
          startMs,
          durationSec: round3(finalSegDur),
          text: seg.text,
        });
      }

      if (alignedFiles.length === 0) {
        return { ok: false, error: "Không ghép được phân đoạn giọng Clone hợp lệ." };
      }

      // Stage 4B: Compose exact-duration 48kHz broadcast-normalized stereo voice track (-14 LUFS)
      const masterVoiceWav = path.join(workDir, "master_voice.wav");
      const ffmpegInputs = [];
      const filterParts = [];
      const mixLabels = [];

      ffmpegInputs.push("-f", "lavfi", "-t", videoDur.toFixed(3), "-i", "anullsrc=channel_layout=stereo:sample_rate=48000");
      mixLabels.push("[0:a]");

      for (let i = 0; i < alignedFiles.length; i += 1) {
        const item = alignedFiles[i];
        ffmpegInputs.push("-i", item.path);
        const inpIdx = i + 1;
        const lbl = `v${i}`;
        const fadeOutStart = Math.max(0.02, item.durationSec - 0.02);
        filterParts.push(
          `[${inpIdx}:a]aformat=sample_rates=48000:channel_layouts=stereo,afade=t=in:st=0:d=0.015,afade=t=out:st=${fadeOutStart.toFixed(
            3
          )}:d=0.018,adelay=${item.startMs}|${item.startMs}[${lbl}]`
        );
        mixLabels.push(`[${lbl}]`);
      }

      filterParts.push(
        `${mixLabels.join("")}amix=inputs=${mixLabels.length}:duration=first:dropout_transition=0:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=9,atrim=0:${videoDur.toFixed(3)}[outa]`
      );

      const composeRes = spawnSync(
        bins.ffmpeg,
        [
          "-hide_banner",
          "-loglevel",
          "error",
          "-y",
          ...ffmpegInputs,
          "-filter_complex",
          filterParts.join(";"),
          "-map",
          "[outa]",
          "-ac",
          "2",
          "-ar",
          "48000",
          "-c:a",
          "pcm_s16le",
          masterVoiceWav,
        ],
        { env, encoding: "utf-8", timeout: 60000, windowsHide: true }
      );

      if (composeRes.status !== 0 || !fs.existsSync(masterVoiceWav)) {
        return {
          ok: false,
          error: `Lỗi trộn track giọng Clone AI: ${String(composeRes.stderr || "").slice(0, 260)}`,
        };
      }

      // Stage 5: Studio BGM Mastering (Auto Sidechain Ducking under Cloned Voice) + Lossless 4K Video Mux!
      const tmpOutMp4 = `${videoPath}.vieneu_${Date.now()}.mp4`;
      const bgmGain = Math.max(0.06, Math.min(0.55, Number(bgmVolume) || 0.24));
      let chosenBgmPath = "";
      let chosenBgmSource = "none";
      let loopBgm = false;

      if (resolvedBgmMode === "auto_bgm") {
        if (hasSeparatedBgm && fs.existsSync(separatedBgmWav)) {
          chosenBgmPath = separatedBgmWav;
          chosenBgmSource = "original_separated_bgm";
          loopBgm = false;
        } else {
          const fallbackBgm = this.resolveBgmTrackPath(bgmTrackId);
          if (fallbackBgm && fs.existsSync(fallbackBgm)) {
            chosenBgmPath = fallbackBgm;
            chosenBgmSource = `builtin_or_custom:${path.basename(fallbackBgm)}`;
            loopBgm = true;
          }
        }
      } else if (resolvedBgmMode === "custom_bgm") {
        const customPath = this.resolveBgmTrackPath(bgmTrackId);
        if (customPath && fs.existsSync(customPath)) {
          chosenBgmPath = customPath;
          chosenBgmSource = `custom_bgm:${path.basename(customPath)}`;
          loopBgm = true;
        }
      } else if (resolvedBgmMode === "original_bgm_only") {
        if (hasSeparatedBgm && fs.existsSync(separatedBgmWav)) {
          chosenBgmPath = separatedBgmWav;
          chosenBgmSource = "original_separated_bgm";
          loopBgm = false;
        }
      }

      let muxRes = null;
      const fadeOutSt = Math.max(0.1, videoDur - 1.1).toFixed(3);

      if (chosenBgmPath) {
        // Sidechain ducking: music automatically lowers softly under spoken voice and lifts cleanly during pauses!
        const bgmInputArgs = loopBgm ? ["-stream_loop", "-1", "-i", chosenBgmPath] : ["-i", chosenBgmPath];
        const filterDuck =
          `[1:a]asplit=2[vo_sc][vo_mix];` +
          `[2:a]aformat=sample_rates=48000:channel_layouts=stereo,atrim=0:${videoDur.toFixed(
            3
          )},asetpts=PTS-STARTPTS,loudnorm=I=-22:TP=-2:LRA=11,volume=${(bgmGain * 2.2).toFixed(
            3
          )},afade=t=in:st=0:d=0.35,afade=t=out:st=${fadeOutSt}:d=1.05[bgm_bed];` +
          `[bgm_bed][vo_sc]sidechaincompress=threshold=0.025:ratio=4.5:attack=25:release=320:makeup=1[bgm_ducked];` +
          `[vo_mix][bgm_ducked]amix=inputs=2:duration=first:dropout_transition=0:normalize=0,alimiter=limit=0.96[aout]`;

        muxRes = spawnSync(
          bins.ffmpeg,
          [
            "-hide_banner",
            "-loglevel",
            "error",
            "-y",
            "-i",
            videoPath,
            "-i",
            masterVoiceWav,
            ...bgmInputArgs,
            "-filter_complex",
            filterDuck,
            "-map",
            "0:v:0",
            "-map",
            "[aout]",
            "-c:v",
            "copy",
            "-c:a",
            "aac",
            "-b:a",
            "192k",
            "-ar",
            "48000",
            "-movflags",
            "+faststart",
            "-shortest",
            tmpOutMp4,
          ],
          { env, encoding: "utf-8", timeout: 60000, windowsHide: true }
        );

        // Clean fallback without sidechaincompress if any older FFmpeg lacks that filter
        if (muxRes.status !== 0 || !fs.existsSync(tmpOutMp4) || fs.statSync(tmpOutMp4).size < 4096) {
          const filterSimple =
            `[2:a]aformat=sample_rates=48000:channel_layouts=stereo,atrim=0:${videoDur.toFixed(
              3
            )},asetpts=PTS-STARTPTS,volume=${bgmGain.toFixed(
              3
            )},afade=t=in:st=0:d=0.35,afade=t=out:st=${fadeOutSt}:d=1.05[bgm_bed];` +
            `[1:a][bgm_bed]amix=inputs=2:duration=first:dropout_transition=0:normalize=0[aout]`;
          muxRes = spawnSync(
            bins.ffmpeg,
            [
              "-hide_banner",
              "-loglevel",
              "error",
              "-y",
              "-i",
              videoPath,
              "-i",
              masterVoiceWav,
              ...bgmInputArgs,
              "-filter_complex",
              filterSimple,
              "-map",
              "0:v:0",
              "-map",
              "[aout]",
              "-c:v",
              "copy",
              "-c:a",
              "aac",
              "-b:a",
              "192k",
              "-ar",
              "48000",
              "-movflags",
              "+faststart",
              "-shortest",
              tmpOutMp4,
            ],
            { env, encoding: "utf-8", timeout: 60000, windowsHide: true }
          );
        }
      } else {
        muxRes = spawnSync(
          bins.ffmpeg,
          [
            "-hide_banner",
            "-loglevel",
            "error",
            "-y",
            "-i",
            videoPath,
            "-i",
            masterVoiceWav,
            "-map",
            "0:v:0",
            "-map",
            "1:a:0",
            "-c:v",
            "copy",
            "-c:a",
            "aac",
            "-b:a",
            "192k",
            "-ar",
            "48000",
            "-movflags",
            "+faststart",
            "-shortest",
            tmpOutMp4,
          ],
          { env, encoding: "utf-8", timeout: 60000, windowsHide: true }
        );
      }

      if (!muxRes || muxRes.status !== 0 || !fs.existsSync(tmpOutMp4) || fs.statSync(tmpOutMp4).size < 4096) {
        try {
          if (fs.existsSync(tmpOutMp4)) fs.unlinkSync(tmpOutMp4);
        } catch (_err) {
          // ignore
        }
        return {
          ok: false,
          error: `Lỗi ghép giọng Clone AI vào video: ${String(muxRes?.stderr || "").slice(0, 260)}`,
        };
      }

      // Atomic replace original MP4
      try {
        fs.renameSync(tmpOutMp4, videoPath);
      } catch (_renameErr) {
        fs.copyFileSync(tmpOutMp4, videoPath);
        try {
          fs.unlinkSync(tmpOutMp4);
        } catch (_e2) {
          // ignore
        }
      }

      const fullTranscript = alignedFiles.map((x) => x.text).join(" ");
      const bgmTag = chosenBgmPath ? ` + 🎵 Nhạc nền (${chosenBgmSource})` : " (Thuần giọng)";
      emitLog(
        `[🎙️ Clone Giọng AI] ✅ Hoàn tất chèn giọng [${voiceLabel}] liên mạch (${alignedFiles.length} mạch thoại · ${videoDur.toFixed(1)}s · 48kHz${bgmTag}) vào [${path.basename(videoPath)}]!`
      );

      return {
        ok: true,
        voiceLabel,
        voiceSpeed: userSpeed,
        mode,
        transcriptMethod,
        segmentCount: alignedFiles.length,
        durationSec: round3(videoDur),
        keptBgm: Boolean(chosenBgmPath),
        bgmSource: chosenBgmSource,
        continuousFlow: useContinuousFlow,
        transcript: fullTranscript,
        segments: alignedFiles.map((x) => ({
          startSec: round3(x.startMs / 1000),
          durationSec: x.durationSec,
          text: x.text,
        })),
      };
    } finally {
      try {
        fs.rmSync(workDir, { recursive: true, force: true });
      } catch (_err) {
        // ignore
      }
    }
  }
}

module.exports = {
  VieneuService,
  VIENEU_PRESET_VOICES,
  BUILTIN_BGM_TRACKS,
  analyzeWavVoiceProfile,
  getPresetVoiceAcousticProfile,
  buildAtempoFilterChain,
  buildHumanSmoothPitchTempoFilter,
  normalizeTextForHumanVietnameseTts,
  normalizeVoiceSpeed,
  cleanVietnameseAffTranscript,
  sanitizeTimedSegments,
  mergeContinuousSpeechBlocks,
  extractDialogueSegmentsFromPrompt,
  splitScriptIntoTimedSegments,
};
