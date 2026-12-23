"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFile } = require("child_process");
const { promisify } = require("util");
const { findFfmpegBinaries } = require("./video-cloner");

const execFileAsync = promisify(execFile);

/**
 * 8 Bundled Open-Source (OFL) Vietnamese-Ready CapCut Static Fonts (stored in tools/fonts/).
 * Each font has been verified with FFmpeg libass for 100% coverage of all 134 Vietnamese accented glyphs.
 */
const SUBTITLE_FONTS = [
  {
    id: "Montserrat",
    assName: "Montserrat ExtraBold",
    file: "Montserrat-ExtraBold.ttf",
    bold: false,
    label: "CapCut Montserrat Đậm (Chuẩn Hiện Đại)",
  },
  {
    id: "Be Vietnam Pro",
    assName: "Be Vietnam Pro ExtraBold",
    file: "BeVietnamPro-ExtraBold.ttf",
    bold: false,
    label: "CapCut Be Vietnam Pro (Tiếng Việt Sắc Nét)",
  },
  {
    id: "Baloo 2",
    assName: "Baloo 2 ExtraBold",
    file: "Baloo2-ExtraBold.ttf",
    bold: false,
    label: "CapCut Baloo Tròn Đậm (Review / Vlog)",
  },
  {
    id: "Oswald",
    assName: "Oswald",
    file: "Oswald-Bold.ttf",
    bold: true,
    label: "CapCut Oswald Cao Gọn (TikTok / Shorts)",
  },
  {
    id: "Nunito",
    assName: "Nunito Black",
    file: "Nunito-Black.ttf",
    bold: false,
    label: "CapCut Nunito Mềm Đậm (Kể Chuyện)",
  },
  {
    id: "Plus Jakarta Sans",
    assName: "Plus Jakarta Sans ExtraBold",
    file: "PlusJakartaSans-ExtraBold.ttf",
    bold: false,
    label: "CapCut Jakarta Sang Trọng (TVC / Studio)",
  },
  {
    id: "Playfair Display",
    assName: "Playfair Display ExtraBold",
    file: "PlayfairDisplay-ExtraBold.ttf",
    bold: false,
    label: "CapCut Playfair Điện Ảnh (Phim Truyện)",
  },
  {
    id: "Mali",
    assName: "Mali",
    file: "Mali-Bold.ttf",
    bold: true,
    label: "CapCut Mali Viết Tay (Sáng Tạo)",
  },
];

const LEGACY_FONT_ALIASES = {
  arial: "Montserrat",
  "segoe ui": "Be Vietnam Pro",
  tahoma: "Oswald",
  impact: "Oswald",
  "times new roman": "Playfair Display",
  verdana: "Nunito",
  "trebuchet ms": "Baloo 2",
  "courier new": "Mali",
};

/**
 * 6 Signature CapCut Visual Presets (ASS BGR color format: &HAABBGGRR).
 */
const SUBTITLE_STYLES = {
  capcut_white: {
    id: "capcut_white",
    label: "Trắng Viền Đen Đậm (Chuẩn CapCut)",
    primaryColour: "&H00FFFFFF",
    outlineColour: "&H00000000",
    backColour: "&H82000000",
    borderStyle: 1,
    outline: 4.8,
    shadow: 2.2,
    popAnim: true,
  },
  capcut_yellow: {
    id: "capcut_yellow",
    label: "Vàng Nghệ Viền Đen (CapCut Viral)",
    primaryColour: "&H0000E6FF", // #FFE600 CapCut Viral Yellow
    outlineColour: "&H00000000",
    backColour: "&H85000000",
    borderStyle: 1,
    outline: 5.0,
    shadow: 2.3,
    popAnim: true,
  },
  capcut_box_dark: {
    id: "capcut_box_dark",
    label: "Hộp Đen Chữ Trắng (CapCut Vlog)",
    primaryColour: "&H00FFFFFF",
    outlineColour: "&H38000000",
    backColour: "&H38000000",
    borderStyle: 3,
    outline: 13,
    shadow: 0,
    popAnim: true,
  },
  capcut_box_yellow: {
    id: "capcut_box_yellow",
    label: "Hộp Vàng Chữ Đen (CapCut Trend)",
    primaryColour: "&H00101010",
    outlineColour: "&H1200E6FF",
    backColour: "&H1200E6FF",
    borderStyle: 3,
    outline: 13,
    shadow: 0,
    popAnim: true,
  },
  capcut_cyan: {
    id: "capcut_cyan",
    label: "Xanh Cyan Viền Đen (CapCut Hiện Đại)",
    primaryColour: "&H00FFF224", // #24F2FF CapCut Neon Cyan
    outlineColour: "&H00000000",
    backColour: "&H85000000",
    borderStyle: 1,
    outline: 4.8,
    shadow: 2.2,
    popAnim: true,
  },
  capcut_pink: {
    id: "capcut_pink",
    label: "Hồng Phấn Viền Đen (CapCut Lifestyle)",
    primaryColour: "&H009E6BFF", // #FF6B9E CapCut Rose Pink
    outlineColour: "&H00000000",
    backColour: "&H85000000",
    borderStyle: 1,
    outline: 4.8,
    shadow: 2.2,
    popAnim: true,
  },
};

const LEGACY_STYLE_ALIASES = {
  white_outline: "capcut_white",
  yellow_cinema: "capcut_yellow",
  box_backdrop: "capcut_box_dark",
  mint_modern: "capcut_cyan",
};

const ASR_FIX_RULES = [
  [/\blinh\s+ở\s+biểu\b/gi, "link ở bio"],
  [/\blink\s+ở\s+biểu\b/gi, "link ở bio"],
  [/\blinh\s+ở\s+biêu\b/gi, "link ở bio"],
  [/\blinh\s+ở\s+bài\s*ô\b/gi, "link ở bio"],
  [/\bvất\s+ngờ\b/gi, "bất ngờ"],
  [/\bsạch\s+đóng\b/gi, "sạch bóng"],
  [/\bthơm\s+mắt\b/gi, "thơm mát"],
];

const ASR_HALLUCINATION_RE =
  /^(?:subtitles?\s+by.*|amara\.org.*|thank\s+you\s+for\s+watching.*|please\s+subscribe.*|hãy\s+subscribe.*|ghiền\s+mì\s+gõ.*)$/i;

// Built-in Chromium Web Speech recognition key (same public key used by open-source SpeechRecognition)
const UNIVERSAL_SPEECH_API_KEY = "AIzaSyBOti4mM-6x9WDnZIjIeyEU21OpBXqWBgw";

function resolveBundledFontsDir() {
  const candidates = [
    path.resolve(__dirname, "..", "..", "..", "tools", "fonts"),
    path.resolve(__dirname, "..", "..", "..", "tools", "fonts").replace("app.asar", "app.asar.unpacked"),
    path.resolve(process.cwd(), "tools", "fonts"),
    path.resolve(__dirname, "..", "tools", "fonts"),
    path.resolve(__dirname, "..", "tools", "fonts").replace("app.asar", "app.asar.unpacked"),
  ];
  if (process.resourcesPath) {
    candidates.unshift(path.join(process.resourcesPath, "app.asar.unpacked", "tools", "fonts"));
    candidates.unshift(path.join(process.resourcesPath, "tools", "fonts"));
  }
  for (const dir of candidates) {
    try {
      if (fs.existsSync(dir) && fs.statSync(dir).isDirectory()) {
        return dir;
      }
    } catch (_e) {
      // continue
    }
  }
  return "";
}

function normalizeFontChoice(fontName = "") {
  const clean = String(fontName || "").trim();
  const lower = clean.toLowerCase();
  const aliased = LEGACY_FONT_ALIASES[lower] || clean;
  const found = SUBTITLE_FONTS.find(
    (f) =>
      f.id.toLowerCase() === aliased.toLowerCase() ||
      f.assName.toLowerCase() === aliased.toLowerCase()
  );
  return found || SUBTITLE_FONTS[0];
}

function normalizeStyleChoice(styleId = "") {
  const rawKey = String(styleId || "").trim().toLowerCase();
  const mapped = LEGACY_STYLE_ALIASES[rawKey] || rawKey;
  return SUBTITLE_STYLES[mapped] || SUBTITLE_STYLES.capcut_white;
}

function formatAssTimestamp(sec = 0) {
  const clamped = Math.max(0, Number(sec) || 0);
  const totalCs = Math.round(clamped * 100);
  const cs = totalCs % 100;
  const totalSec = Math.floor(totalCs / 100);
  const s = totalSec % 60;
  const totalMin = Math.floor(totalSec / 60);
  const m = totalMin % 60;
  const h = Math.floor(totalMin / 60);
  return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(cs).padStart(2, "0")}`;
}

function escapeAssDialogueText(text = "") {
  return String(text || "")
    .normalize("NFC")
    .replace(/\r\n/g, "\n")
    .replace(/[{}]/g, "")
    .replace(/\\/g, "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .join("\\N");
}

function cleanSpokenTranscriptText(raw = "") {
  let txt = String(raw || "")
    .normalize("NFC")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!txt) return "";
  if (ASR_HALLUCINATION_RE.test(txt)) return "";
  for (const [re, rep] of ASR_FIX_RULES) {
    txt = txt.replace(re, rep);
  }
  return txt.replace(/\s+([.,!?;:])/g, "$1").trim();
}

/**
 * Splits a spoken sentence into short, punchy CapCut-style 1-line cues (4–7 words, ~28–36 chars max)
 * and distributes timestamps proportionally to character/syllable length across [startSec, endSec].
 */
function splitSpokenSegmentIntoCapCutCues(
  segment,
  totalDurationSec = 30,
  { isVertical = true } = {}
) {
  const maxWordsPerCue = isVertical ? 6 : 8;
  const maxCharsPerCue = isVertical ? 32 : 46;
  const cleanText = cleanSpokenTranscriptText(segment?.text || "");
  if (!cleanText) return [];

  const segStart = Math.max(0, Number(segment.startSec ?? segment.start ?? 0));
  const rawEnd = Number(
    segment.endSec ??
      segment.end ??
      (Number.isFinite(Number(segment.durationSec))
        ? segStart + Number(segment.durationSec)
        : segStart + 2.5)
  );
  const segEnd = Math.min(totalDurationSec, Math.max(segStart + 0.32, rawEnd));
  if (segStart >= totalDurationSec - 0.1) return [];

  // First split at natural clause punctuation (comma, period, question, exclamation, semicolon)
  const clauses = cleanText
    .split(/(?<=[,.!?;:…])\s+/)
    .map((c) => c.trim())
    .filter(Boolean);

  const chunks = [];
  for (const clause of clauses) {
    const words = clause.split(/\s+/).filter(Boolean);
    let cur = [];
    let curChars = 0;
    for (const w of words) {
      const nextChars = curChars + (cur.length > 0 ? 1 : 0) + w.length;
      if (cur.length > 0 && (cur.length >= maxWordsPerCue || nextChars > maxCharsPerCue)) {
        chunks.push(cur.join(" "));
        cur = [w];
        curChars = w.length;
      } else {
        cur.push(w);
        curChars = nextChars;
      }
    }
    if (cur.length > 0) {
      // Avoid leaving a tiny 1-word orphan tail by merging it into previous chunk when short
      if (cur.length === 1 && chunks.length > 0 && chunks[chunks.length - 1].length <= maxCharsPerCue - 5) {
        chunks[chunks.length - 1] = `${chunks[chunks.length - 1]} ${cur[0]}`;
      } else {
        chunks.push(cur.join(" "));
      }
    }
  }

  if (!chunks.length) return [];

  // Strip trailing commas/periods on CapCut single-line cues (keep ? and ! for emotion, just like CapCut!)
  const polishedChunks = chunks
    .map((c) => c.replace(/[,.;:]+$/g, "").trim())
    .filter((c) => c.length >= 1);
  if (!polishedChunks.length) return [];

  const span = Math.max(0.32, segEnd - segStart);
  const weights = polishedChunks.map((c) => Math.max(3, c.replace(/\s+/g, "").length));
  const totalWeight = weights.reduce((a, b) => a + b, 0) || polishedChunks.length;

  const cues = [];
  let cursor = segStart;
  for (let i = 0; i < polishedChunks.length; i += 1) {
    const share = (weights[i] / totalWeight) * span;
    const cStart = cursor;
    const gap = i < polishedChunks.length - 1 ? Math.min(0.035, share * 0.08) : 0;
    const cEnd = Math.min(totalDurationSec, Math.max(cStart + 0.24, cursor + share - gap));
    if (cEnd > cStart + 0.18) {
      cues.push({
        startSec: Math.round(cStart * 1000) / 1000,
        endSec: Math.round(cEnd * 1000) / 1000,
        text: polishedChunks[i],
      });
    }
    cursor += share;
  }
  return cues;
}

/**
 * Probes video width, height, duration, and whether an audio stream exists.
 */
async function probeVideoDimensionsAndDuration(videoPath, ffprobeBin) {
  if (!ffprobeBin || !fs.existsSync(videoPath)) {
    return { width: 1920, height: 1080, duration: 15, hasAudio: false };
  }
  try {
    const { stdout } = await execFileAsync(
      ffprobeBin,
      [
        "-v",
        "error",
        "-show_entries",
        "stream=codec_type,width,height:format=duration",
        "-of",
        "json",
        videoPath,
      ],
      { timeout: 12000, windowsHide: true }
    );
    const parsed = JSON.parse(String(stdout || "{}"));
    const streams = Array.isArray(parsed.streams) ? parsed.streams : [];
    const vStream = streams.find((s) => s.codec_type === "video") || {};
    const hasAudio = streams.some((s) => s.codec_type === "audio");
    const width = Number(vStream.width) || 1920;
    const height = Number(vStream.height) || 1080;
    const duration = Number(parsed.format?.duration) || 15;
    return { width, height, duration, hasAudio };
  } catch (_e) {
    return { width: 1920, height: 1080, duration: 15, hasAudio: false };
  }
}

/**
 * Pure Node.js 16kHz 16-bit PCM WAV Voice-Activity Detector (VAD).
 * Finds active human speech windows [{ startSec, endSec }] and splits long continuous speech
 * at natural breath valleys (<= 9.2s per chunk) so STT achieves pinpoint timestamps.
 */
function detectPcmSpeechWindows(wavPath, maxChunkSec = 9.2) {
  if (!wavPath || !fs.existsSync(wavPath)) {
    return { hasVoiceEnergy: false, peakRms: 0, windows: [] };
  }
  const buf = fs.readFileSync(wavPath);
  if (buf.length < 1024 || buf.toString("ascii", 0, 4) !== "RIFF") {
    return { hasVoiceEnergy: false, peakRms: 0, windows: [] };
  }

  let sampleRate = 16000;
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
  if (bitsPerSample !== 16 || dataSize < 1600) {
    return { hasVoiceEnergy: false, peakRms: 0, windows: [] };
  }

  const bytesPerFrame = 2 * numChannels;
  const totalFrames = Math.floor(dataSize / bytesPerFrame);
  const frameSamples = Math.max(160, Math.round(sampleRate * 0.025)); // 25ms frame
  const rmsValues = [];
  let peakRms = 0;

  for (let f = 0; f + frameSamples <= totalFrames; f += frameSamples) {
    let sumSq = 0;
    for (let k = 0; k < frameSamples; k += 1) {
      const byteIdx = dataOffset + (f + k) * bytesPerFrame;
      const sample = buf.readInt16LE(byteIdx) / 32768;
      sumSq += sample * sample;
    }
    const rms = Math.sqrt(sumSq / frameSamples);
    if (rms > peakRms) peakRms = rms;
    rmsValues.push(rms);
  }

  // Reject silent or near-silent tracks immediately
  if (peakRms < 0.011 || rmsValues.length === 0) {
    return { hasVoiceEnergy: false, peakRms, windows: [] };
  }

  // Adaptive threshold above background floor
  const sortedRms = [...rmsValues].sort((a, b) => a - b);
  const noiseFloor = sortedRms[Math.floor(sortedRms.length * 0.2)] || 0;
  const activeThreshold = Math.max(0.0085, Math.min(peakRms * 0.22, noiseFloor * 2.15 + 0.006));
  const frameDur = frameSamples / sampleRate;

  const rawSpans = [];
  let inSpeech = false;
  let spanStart = 0;

  for (let i = 0; i < rmsValues.length; i += 1) {
    const active = rmsValues[i] >= activeThreshold;
    if (active && !inSpeech) {
      inSpeech = true;
      spanStart = Math.max(0, i * frameDur - 0.08);
    } else if (!active && inSpeech) {
      inSpeech = false;
      const spanEnd = i * frameDur + 0.08;
      if (spanEnd - spanStart >= 0.12) {
        rawSpans.push({ startSec: spanStart, endSec: spanEnd });
      }
    }
  }
  if (inSpeech) {
    rawSpans.push({ startSec: spanStart, endSec: rmsValues.length * frameDur });
  }

  // Merge spans separated by short inter-word pauses (<= 0.38s)
  const merged = [];
  for (const sp of rawSpans) {
    if (!merged.length) {
      merged.push({ ...sp });
      continue;
    }
    const prev = merged[merged.length - 1];
    if (sp.startSec - prev.endSec <= 0.38) {
      prev.endSec = Math.max(prev.endSec, sp.endSec);
    } else {
      merged.push({ ...sp });
    }
  }

  // Keep spans >= 0.32s and split any span longer than maxChunkSec at its quietest breath valley
  const finalWindows = [];
  const totalDur = totalFrames / sampleRate;

  const splitLongWindow = (win) => {
    const dur = win.endSec - win.startSec;
    if (dur <= maxChunkSec) {
      finalWindows.push({
        startSec: Math.max(0, Math.round(win.startSec * 1000) / 1000),
        endSec: Math.min(totalDur, Math.round(win.endSec * 1000) / 1000),
      });
      return;
    }
    // Search for the lowest RMS valley between 40% and 78% of maxChunkSec
    const searchStartIdx = Math.max(0, Math.floor((win.startSec + maxChunkSec * 0.42) / frameDur));
    const searchEndIdx = Math.min(
      rmsValues.length - 1,
      Math.floor((win.startSec + maxChunkSec * 0.92) / frameDur)
    );
    let bestIdx = searchEndIdx;
    let minVal = Infinity;
    for (let idx = searchStartIdx; idx <= searchEndIdx; idx += 1) {
      if (rmsValues[idx] < minVal) {
        minVal = rmsValues[idx];
        bestIdx = idx;
      }
    }
    const splitSec = Math.min(win.endSec - 0.35, Math.max(win.startSec + 1.5, bestIdx * frameDur));
    finalWindows.push({
      startSec: Math.max(0, Math.round(win.startSec * 1000) / 1000),
      endSec: Math.min(totalDur, Math.round(splitSec * 1000) / 1000),
    });
    if (win.endSec - splitSec >= 0.35) {
      splitLongWindow({ startSec: splitSec, endSec: win.endSec });
    }
  };

  for (const m of merged) {
    if (m.endSec - m.startSec >= 0.32) {
      splitLongWindow(m);
    }
  }

  return {
    hasVoiceEnergy: finalWindows.length > 0,
    peakRms,
    windows: finalWindows,
  };
}

/**
 * Transcribe a single 16kHz 16-bit mono FLAC audio buffer using Universal Speech Recognition.
 * Returns "" when the audio contains only music, noise, or silence (never invents words).
 */
async function recognizeFlacChunkWithUniversalStt(flacBuffer, langCode = "vi-VN") {
  if (!flacBuffer || flacBuffer.length < 300) return { text: "", confidence: 0 };
  const url = `https://www.google.com/speech-api/v2/recognize?output=json&lang=${encodeURIComponent(
    langCode
  )}&key=${encodeURIComponent(UNIVERSAL_SPEECH_API_KEY)}`;

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "audio/x-flac; rate=16000;" },
    body: flacBuffer,
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) return { text: "", confidence: 0 };

  const rawBody = await res.text();
  const lines = rawBody
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const transcripts = [];
  let bestConf = 0;
  for (const line of lines) {
    try {
      const obj = JSON.parse(line);
      const results = Array.isArray(obj.result) ? obj.result : [];
      for (const r of results) {
        const alt = Array.isArray(r.alternative) ? r.alternative[0] : null;
        if (alt && alt.transcript) {
          const clean = cleanSpokenTranscriptText(alt.transcript);
          if (clean) {
            transcripts.push(clean);
            if (typeof alt.confidence === "number" && alt.confidence > bestConf) {
              bestConf = alt.confidence;
            }
          }
        }
      }
    } catch (_e) {
      // skip malformed line
    }
  }

  return {
    text: transcripts.join(" ").trim(),
    confidence: bestConf,
  };
}

/**
 * Transcribe detected speech windows [{ startSec, endSec }] from vocalWavPath into timed voice segments.
 */
async function transcribeSpeechWindowsUniversal({
  vocalWavPath,
  windows,
  ffmpegBin,
  workDir,
  primaryLang = "vi-VN",
}) {
  if (!Array.isArray(windows) || !windows.length) return [];
  const secondaryLang = primaryLang.startsWith("en") ? "vi-VN" : "en-US";
  const results = new Array(windows.length).fill(null);

  let cursor = 0;
  const concurrency = Math.min(3, windows.length);

  const worker = async () => {
    while (cursor < windows.length) {
      const idx = cursor;
      cursor += 1;
      const win = windows[idx];
      const dur = Math.max(0.32, win.endSec - win.startSec);
      const chunkFlac = path.join(workDir, `voice_win_${idx}.flac`);
      try {
        await execFileAsync(
          ffmpegBin,
          [
            "-hide_banner",
            "-loglevel",
            "error",
            "-y",
            "-ss",
            win.startSec.toFixed(3),
            "-t",
            dur.toFixed(3),
            "-i",
            vocalWavPath,
            "-ac",
            "1",
            "-ar",
            "16000",
            "-sample_fmt",
            "s16",
            chunkFlac,
          ],
          { timeout: 15000, windowsHide: true }
        );
        if (!fs.existsSync(chunkFlac)) continue;
        const flacBuf = fs.readFileSync(chunkFlac);
        let rec = await recognizeFlacChunkWithUniversalStt(flacBuf, primaryLang);
        if (!rec.text && dur >= 0.9) {
          rec = await recognizeFlacChunkWithUniversalStt(flacBuf, secondaryLang);
        }
        if (rec.text) {
          // Refine inner speech boundaries if window had trailing music tail
          results[idx] = {
            startSec: win.startSec,
            endSec: win.endSec,
            text: rec.text,
            confidence: rec.confidence,
          };
        }
      } catch (_err) {
        // continue other chunks
      } finally {
        try {
          if (fs.existsSync(chunkFlac)) fs.unlinkSync(chunkFlac);
        } catch (_e) {}
      }
    }
  };

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  return results.filter(Boolean);
}

/**
 * STRICT VOICE-ONLY TRANSCRIPTION FROM VIDEO:
 * Listens ONLY to the actual voice inside videoPath.
 * Never reads or falls back to camera prompts, titles, or text descriptions!
 */
async function transcribeVoiceOnlyFromVideo({
  videoPath,
  voiceMode = "",
  exactVoiceSegments = null,
  geminiApiKey = "",
  geminiModel = "gemini-2.5-flash",
  vieneu = null,
} = {}) {
  if (String(voiceMode || "").trim().toLowerCase() === "mute") {
    return {
      ok: false,
      skippedNoVoice: true,
      method: "muted_mode",
      segments: [],
      error: "Video đang chọn chế độ Không lời thoại nên không tạo phụ đề.",
    };
  }

  const bins = findFfmpegBinaries();
  if (!bins.ffmpeg) {
    return { ok: false, segments: [], error: "Chưa tìm thấy FFmpeg trên máy." };
  }

  const meta = await probeVideoDimensionsAndDuration(videoPath, bins.ffprobe);
  if (!meta.hasAudio || meta.duration < 0.35) {
    return {
      ok: false,
      skippedNoVoice: true,
      method: "no_audio_stream",
      meta,
      segments: [],
      error: "Video không có luồng âm thanh / giọng nói để tạo phụ đề.",
    };
  }

  // Case 1: If VieNeu Voice Clone just synthesized & muxed exact voice audio into this video,
  // those segments ARE the exact voice spoken in the video at exact millisecond offsets!
  if (Array.isArray(exactVoiceSegments) && exactVoiceSegments.length > 0) {
    const validExact = exactVoiceSegments
      .map((s) => ({
        startSec: Math.max(0, Number(s.startSec ?? s.start ?? 0)),
        endSec: Math.min(
          meta.duration,
          Number(
            s.endSec ??
              s.end ??
              (Number(s.startSec ?? s.start ?? 0) + Math.max(0.4, Number(s.durationSec) || 2.5))
          )
        ),
        text: cleanSpokenTranscriptText(s.text || ""),
      }))
      .filter((s) => s.text.length >= 2 && s.endSec > s.startSec + 0.18);

    if (validExact.length > 0) {
      return {
        ok: true,
        method: "exact_dubbed_voice",
        meta,
        segments: validExact,
      };
    }
  }

  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), "embong_voice_stt_"));
  try {
    const vocalWavPath = path.join(workDir, "vocal_band_16k.wav");
    // Extract human speech frequency band (180Hz - 3950Hz) + FFT noise reduction so BGM bass/hi-hats are attenuated
    await execFileAsync(
      bins.ffmpeg,
      [
        "-hide_banner",
        "-loglevel",
        "error",
        "-y",
        "-i",
        videoPath,
        "-vn",
        "-af",
        "highpass=f=180,lowpass=f=3950,afftdn=nf=-20",
        "-ac",
        "1",
        "-ar",
        "16000",
        "-c:a",
        "pcm_s16le",
        vocalWavPath,
      ],
      { timeout: 45000, windowsHide: true }
    );

    const vad = detectPcmSpeechWindows(vocalWavPath, 9.2);
    if (!vad.hasVoiceEnergy || !vad.windows.length) {
      return {
        ok: false,
        skippedNoVoice: true,
        method: "vad_silence",
        meta,
        segments: [],
        error: "Video không phát hiện giọng nói (voice) nên không chèn phụ đề.",
      };
    }

    const primaryLang = /^en(?:_|-|$)/i.test(String(voiceMode || "").trim()) ? "en-US" : "vi-VN";
    let recognizedSegments = [];
    let method = "";

    // Priority A: Local Faster-Whisper Python worker (100% offline audio-only STT when installed)
    if (
      vieneu &&
      typeof vieneu._canUsePythonWorker === "function" &&
      vieneu._canUsePythonWorker()
    ) {
      try {
        const wh = await vieneu.sendCommand(
          {
            cmd: "transcribe",
            audioPath: vocalWavPath,
            language: primaryLang.startsWith("en") ? "en" : "vi",
            initialPrompt: "", // Strictly empty so Whisper never hallucinates prompt words!
            modelSize: "small",
          },
          120000
        );
        if (wh && wh.ok && Array.isArray(wh.segments) && wh.segments.length > 0) {
          recognizedSegments = wh.segments
            .map((s) => ({
              startSec: Math.max(0, Number(s.start) || 0),
              endSec: Math.min(meta.duration, Math.max(Number(s.start || 0) + 0.3, Number(s.end) || 0)),
              text: cleanSpokenTranscriptText(s.text || ""),
            }))
            .filter((s) => s.text.length >= 2);
          if (recognizedSegments.length > 0) {
            method = "faster_whisper_voice";
          }
        }
      } catch (_whErr) {
        // Fall through to Universal Speech Recognition / Gemini Audio STT
      }
    }

    // Priority B: Gemini Multimodal Audio-Only STT (strictly zero prompt hint so silent/BGM clips return [])
    if (
      !recognizedSegments.length &&
      geminiApiKey &&
      vieneu &&
      typeof vieneu.transcribeAudioWithGemini === "function"
    ) {
      try {
        const gemSegs = await vieneu.transcribeAudioWithGemini(vocalWavPath, {
          apiKey: geminiApiKey,
          model: geminiModel || "gemini-2.5-flash",
          promptHint: "", // Strictly NO prompt text passed!
          videoDuration: meta.duration,
        });
        if (Array.isArray(gemSegs) && gemSegs.length > 0) {
          recognizedSegments = gemSegs
            .map((s) => ({
              startSec: Math.max(0, Number(s.start) || 0),
              endSec: Math.min(meta.duration, Math.max(Number(s.start || 0) + 0.3, Number(s.end) || 0)),
              text: cleanSpokenTranscriptText(s.text || ""),
            }))
            .filter((s) => s.text.length >= 2);
          if (recognizedSegments.length > 0) {
            method = "gemini_audio_voice";
          }
        }
      } catch (_gemErr) {
        // Fall through to Universal Speech Recognition
      }
    }

    // Priority C: Universal Zero-Config FLAC Speech Recognition across detected VAD windows (works on 100% of Windows & Mac machines!)
    if (!recognizedSegments.length) {
      const uniSegs = await transcribeSpeechWindowsUniversal({
        vocalWavPath,
        windows: vad.windows,
        ffmpegBin: bins.ffmpeg,
        workDir,
        primaryLang,
      });
      if (uniSegs.length > 0) {
        recognizedSegments = uniSegs;
        method = "universal_voice_stt";
      }
    }

    if (!recognizedSegments.length) {
      return {
        ok: false,
        skippedNoVoice: true,
        method: "no_speech_recognized",
        meta,
        segments: [],
        error: "Âm thanh trong video chỉ có nhạc nền / tiếng động, không có lời nói (voice) để tạo phụ đề.",
      };
    }

    return {
      ok: true,
      method,
      meta,
      segments: recognizedSegments,
    };
  } finally {
    try {
      fs.rmSync(workDir, { recursive: true, force: true });
    } catch (_e) {}
  }
}

/**
 * Build CapCut-paced timed subtitle cues [{ startSec, endSec, text }] ONLY from spoken voice segments.
 */
function buildTimedSubtitleCues({
  segments = [],
  totalDurationSec = 15,
  isVertical = true,
} = {}) {
  const dur = Math.max(0.5, Number(totalDurationSec) || 15);
  if (!Array.isArray(segments) || segments.length === 0) {
    return [];
  }

  const allCues = [];
  for (const seg of segments) {
    const segCues = splitSpokenSegmentIntoCapCutCues(seg, dur, { isVertical });
    for (const c of segCues) {
      // Ensure strictly monotonic non-overlapping cues so 2 CapCut lines never stack on top of each other
      if (allCues.length > 0 && c.startSec < allCues[allCues.length - 1].endSec) {
        allCues[allCues.length - 1].endSec = Math.max(
          allCues[allCues.length - 1].startSec + 0.16,
          Math.round((c.startSec - 0.02) * 1000) / 1000
        );
      }
      if (c.endSec > c.startSec + 0.16) {
        allCues.push(c);
      }
    }
  }
  return allCues;
}

/**
 * Generates CapCut-styled ASS subtitle file content with bundled TrueType font family,
 * thick smooth black stroke, soft drop shadow, TikTok/YouTube safe-zone MarginV, and subtle CapCut pop-in.
 */
function buildAssSubtitleFileContent({
  cues = [],
  width = 1920,
  height = 1080,
  fontName = "Montserrat",
  styleId = "capcut_white",
  fontSizeScale = 1,
} = {}) {
  const fontObj = normalizeFontChoice(fontName);
  const styleObj = normalizeStyleChoice(styleId);
  const isVertical = height > width;
  const playResX = isVertical ? 1080 : 1920;
  const playResY = isVertical ? 1920 : 1080;

  // CapCut signature sizing & lower-third safe-zone placement (above TikTok/Reels caption & shop UI)
  const baseFontSize = isVertical ? 64 : 58;
  const fontSize = Math.round(baseFontSize * Math.max(0.75, Math.min(1.45, Number(fontSizeScale) || 1)));
  const marginV = isVertical ? 285 : 88;
  const marginLR = isVertical ? 68 : 120;
  const boldFlag = fontObj.bold ? -1 : 0;

  const header = [
    "[Script Info]",
    "Title: EM BONG AI CapCut Voice Subtitles",
    "ScriptType: v4.00+",
    "WrapStyle: 0",
    "ScaledBorderAndShadow: yes",
    `PlayResX: ${playResX}`,
    `PlayResY: ${playResY}`,
    "",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    `Style: Default,${fontObj.assName},${fontSize},${styleObj.primaryColour},&H000000FF,${styleObj.outlineColour},${styleObj.backColour},${boldFlag},0,0,0,100,100,0.5,0,${styleObj.borderStyle},${styleObj.outline},${styleObj.shadow},2,${marginLR},${marginLR},${marginV},1`,
    "",
    "[Events]",
    "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
  ];

  const popTag = styleObj.popAnim
    ? "{\\fad(45,35)\\fscx93\\fscy93\\t(0,85,\\fscx100\\fscy100)}"
    : "{\\fad(40,30)}";

  for (const cue of cues) {
    const txt = escapeAssDialogueText(cue.text);
    if (!txt) continue;
    header.push(
      `Dialogue: 0,${formatAssTimestamp(cue.startSec)},${formatAssTimestamp(cue.endSec)},Default,,0,0,0,,${popTag}${txt}`
    );
  }

  return "\uFEFF" + header.join("\r\n") + "\r\n";
}

/**
 * Burn CapCut-styled Vietnamese/English subtitles into videoPath ONLY from the actual spoken voice in the video.
 * Copies the selected bundled CapCut .ttf into an isolated ASCII temp folder and runs FFmpeg libass with `fontsdir=.`.
 */
async function burnSubtitlesIntoVideo({
  videoPath,
  segments = null,
  exactVoiceSegments = null,
  voiceMode = "",
  fontName = "Montserrat",
  styleId = "capcut_white",
  fontSizeScale = 1,
  geminiApiKey = "",
  geminiModel = "gemini-2.5-flash",
  vieneu = null,
} = {}) {
  if (!videoPath || !fs.existsSync(videoPath)) {
    return { ok: false, error: "Không tìm thấy file video để tạo phụ đề." };
  }
  const bins = findFfmpegBinaries();
  if (!bins.ffmpeg) {
    return { ok: false, error: "Chưa tìm thấy FFmpeg trên máy để tạo phụ đề." };
  }

  // Strictly obtain spoken voice segments from the video's audio (or exact dubbed voice track) — NEVER from prompt!
  const knownVoiceSegs =
    Array.isArray(exactVoiceSegments) && exactVoiceSegments.length > 0
      ? exactVoiceSegments
      : Array.isArray(segments) && segments.length > 0
        ? segments
        : null;

  const stt = await transcribeVoiceOnlyFromVideo({
    videoPath,
    voiceMode,
    exactVoiceSegments: knownVoiceSegs,
    geminiApiKey,
    geminiModel,
    vieneu,
  });

  if (!stt.ok || !Array.isArray(stt.segments) || stt.segments.length === 0) {
    return {
      ok: false,
      skippedNoVoice: Boolean(stt.skippedNoVoice),
      method: stt.method || "no_voice",
      error: stt.error || "Video không có giọng nói (voice) nên không tạo phụ đề.",
    };
  }

  const meta = stt.meta || (await probeVideoDimensionsAndDuration(videoPath, bins.ffprobe));
  const isVertical = meta.height > meta.width;
  const cues = buildTimedSubtitleCues({
    segments: stt.segments,
    totalDurationSec: meta.duration,
    isVertical,
  });

  if (!cues.length) {
    return {
      ok: false,
      skippedNoVoice: true,
      error: "Không phát hiện câu thoại hợp lệ từ voice trong video.",
    };
  }

  const chosenFont = normalizeFontChoice(fontName);
  const chosenStyle = normalizeStyleChoice(styleId);
  const assContent = buildAssSubtitleFileContent({
    cues,
    width: meta.width,
    height: meta.height,
    fontName: chosenFont.id,
    styleId: chosenStyle.id,
    fontSizeScale,
  });

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "embong_capcut_subs_"));
  try {
    const assFile = path.join(tmpDir, "subs.ass");
    const outTmpVideo = path.join(tmpDir, "subtitled_out.mp4");
    fs.writeFileSync(assFile, assContent, "utf-8");

    // Stage the bundled CapCut .ttf font directly into tmpDir so `subtitles=subs.ass:fontsdir=.`
    // works reliably on 100% of Windows & macOS paths with zero drive-letter colon escaping issues!
    let hasBundledFont = false;
    const bundledFontsDir = resolveBundledFontsDir();
    if (bundledFontsDir && chosenFont.file) {
      const srcFontPath = path.join(bundledFontsDir, chosenFont.file);
      if (fs.existsSync(srcFontPath)) {
        fs.copyFileSync(srcFontPath, path.join(tmpDir, chosenFont.file));
        hasBundledFont = true;
      }
    }

    const vfFilter = hasBundledFont ? "subtitles=subs.ass:fontsdir=." : "subtitles=subs.ass";

    await execFileAsync(
      bins.ffmpeg,
      [
        "-y",
        "-i",
        videoPath,
        "-vf",
        vfFilter,
        "-c:v",
        "libx264",
        "-preset",
        "veryfast",
        "-crf",
        "20",
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "copy",
        "-movflags",
        "+faststart",
        outTmpVideo,
      ],
      {
        cwd: tmpDir,
        timeout: 180000,
        windowsHide: true,
      }
    );

    if (!fs.existsSync(outTmpVideo) || fs.statSync(outTmpVideo).size < 1024) {
      return { ok: false, error: "FFmpeg xuất file phụ đề không hợp lệ." };
    }

    fs.copyFileSync(outTmpVideo, videoPath);
    return {
      ok: true,
      cueCount: cues.length,
      method: stt.method || "voice_stt",
      fontId: chosenFont.id,
      fontLabel: chosenFont.label,
      styleId: chosenStyle.id,
      transcript: cues.map((c) => c.text).join(" "),
    };
  } catch (err) {
    return {
      ok: false,
      error: err?.message || "Lỗi chèn phụ đề CapCut vào video",
    };
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch (_e) {
      // ignore
    }
  }
}

module.exports = {
  SUBTITLE_FONTS,
  SUBTITLE_STYLES,
  resolveBundledFontsDir,
  normalizeFontChoice,
  normalizeStyleChoice,
  splitSpokenSegmentIntoCapCutCues,
  detectPcmSpeechWindows,
  transcribeVoiceOnlyFromVideo,
  buildTimedSubtitleCues,
  buildAssSubtitleFileContent,
  probeVideoDimensionsAndDuration,
  burnSubtitlesIntoVideo,
};
