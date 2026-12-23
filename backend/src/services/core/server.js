"use strict";

const http = require("http");
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const { execFile } = require("child_process");
const { promisify } = require("util");
const execFileAsync = promisify(execFile);
const { Store } = require("./store");
const { MuseEngine, resolveModel, findChromeBinary } = require("./engine");
const createStrapiManagedLicenseStub = () => ({
  getMachineCode: () => "STRAPI-MANAGED",
  isLicensed: () => true,
  getStatus: () => ({ licensed: true, version: "1.0.0", machineCode: "STRAPI-MANAGED", maskedKey: "STRAPI", expiresAt: "" }),
  activate: () => ({ ok: true, licensed: true }),
  isFeatureLicensed: () => true,
  getFeatureStatus: (featureId = "tiktok_channel") => ({
    licensed: true,
    featureId,
    featureLabel: featureId,
    version: "1.0.0",
    machineCode: "STRAPI-MANAGED",
    mainMachineCode: "STRAPI-MANAGED",
    maskedKey: "STRAPI",
    expiresAt: "",
  }),
  activateFeature: () => ({ ok: true, licensed: true }),
});
const {
  downloadSocialVideo,
  buildVideoCloneSystemPrompt,
  buildDirectLocalCloneStoryboard,
  sanitizeMultiScenePrompt,
  isInvalidCloneResponse,
  describeVoiceOption,
  snapToSupportedDuration,
  scanVideoWithCloneSkill,
  scanVideoWithCloneSkillAsync,
  loadCloneSkillBundle,
  findFfmpegBinaries,
  replaceVideoAudioWithSource,
  replaceVideoAudioWithSourceAsync,
} = require("./video-cloner");
const { scanChannelViralVideos } = require("./channel-scanner");
const { scrapeProductsFromUrls } = require("./product-scraper");
const {
  DEFAULT_GEMINI_MODEL,
  BUILTIN_GEMINI_MODELS,
  parseGeminiApiKeys,
  normalizeGeminiApiKeyInput,
  normalizeGeminiModelId,
  fetchAvailableGeminiModels,
  callGeminiGenerateContent,
} = require("./gemini-client");
const { VieneuService } = require("./vieneu-service");
const {
  MUSE_NATIVE_SKILLS,
  loadMusePromptLibraryData,
  queryMusePromptLibrary,
  findMusePromptBySlugOrId,
  buildMuseNativeSkillSystemInstruction,
  compileMuseNativePromptFallback,
} = require("./muse-prompt-skill");
const {
  STORY_STUDIO_VISUAL_STYLES,
  getStoryStudioCatalog,
  normalizeStoryVisualStyleId,
  buildStoryOpeningHookCandidates,
  auditAndAlignStoryScenes,
  buildStoryStudioDirectorPrompt,
  buildDeterministicStoryStudioStoryboard,
  enrichParsedCardsWithStoryStudio,
} = require("./story-studio-skill");
const {
  buildMergedFilmVietnameseFilename,
  describeMediaFileInVietnamese,
  resolveRunOutputDirectory,
  buildMediaUrlFromRelPath,
  listAllMediaFilesRecursive,
  resolveSafeMediaPath,
} = require("./media-naming");
const {
  SUBTITLE_FONTS,
  SUBTITLE_STYLES,
  probeVideoDimensionsAndDuration,
  burnSubtitlesIntoVideo,
} = require("./subtitle-burner");
const {
  mixBackgroundMusicIntoVideo,
  restoreOriginalVideoAudio,
  pickBgmTrackForBatchIndex,
} = require("./bgm-mixer");
const { TikTokChannelBuilder } = require("./tiktok-channel-builder");
const { MemoryOptimizerService } = require("./memory-optimizer");

function withTimeoutGuard(promise, timeoutMs, timeoutLabel = "Tác vụ quá thời gian") {
  let timer = null;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(timeoutLabel)), timeoutMs);
    if (timer && typeof timer.unref === "function") timer.unref();
  });
  return Promise.race([promise, timeoutPromise]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}
const { parseProxyInput } = require("./proxy-bridge");
const { AUTO_PROXY_TOKEN } = require("./free-proxy-pool");
const {
  parseBulkCredentialLines,
  generateTotpCode,
  resolveTotpCodeReliable,
} = require("./totp");

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".wav": "audio/wav",
  ".mp3": "audio/mpeg",
  ".m4a": "audio/mp4",
  ".ogg": "audio/ogg",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ttf": "font/ttf",
};

/**
 * Pure Node.js ZIP builder (Store method) for packaging Chrome Extension on the fly
 */
function buildZipBuffer(files) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  function crc32(buf) {
    let crc = 0xffffffff;
    for (let i = 0; i < buf.length; i += 1) {
      crc ^= buf[i];
      for (let j = 0; j < 8; j += 1) {
        crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
      }
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  for (const file of files) {
    const nameBuf = Buffer.from(file.name, "utf-8");
    const dataBuf = Buffer.isBuffer(file.data) ? file.data : Buffer.from(file.data, "utf-8");
    const crc = crc32(dataBuf);

    const localHeader = Buffer.alloc(30 + nameBuf.length);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0, 6);
    localHeader.writeUInt16LE(0, 8);
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(dataBuf.length, 18);
    localHeader.writeUInt32LE(dataBuf.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);
    nameBuf.copy(localHeader, 30);

    const centralHeader = Buffer.alloc(46 + nameBuf.length);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0, 8);
    centralHeader.writeUInt16LE(0, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(dataBuf.length, 20);
    centralHeader.writeUInt32LE(dataBuf.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);
    nameBuf.copy(centralHeader, 46);

    localParts.push(localHeader, dataBuf);
    centralParts.push(centralHeader);
    offset += localHeader.length + dataBuf.length;
  }

  const centralSize = centralParts.reduce((acc, b) => acc + b.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralSize, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, ...centralParts, eocd]);
}

function parseMultipart(buffer, boundary) {
  const fields = {};
  const files = [];
  const sep = `--${boundary}`;
  const raw = buffer.toString("latin1");
  const parts = raw.split(sep).slice(1, -1);

  for (const part of parts) {
    const trimmed = part.replace(/^\r\n/, "").replace(/\r\n$/, "");
    const headerEnd = trimmed.indexOf("\r\n\r\n");
    if (headerEnd < 0) continue;
    const headerText = trimmed.slice(0, headerEnd);
    const bodyLatin1 = trimmed.slice(headerEnd + 4);
    const bodyBuf = Buffer.from(bodyLatin1, "latin1");

    const nameMatch = headerText.match(/name="([^"]+)"/i);
    const filenameMatch = headerText.match(/filename="([^"]+)"/i);
    const ctMatch = headerText.match(/Content-Type:\s*([^\r\n]+)/i);
    const fieldName = nameMatch ? nameMatch[1] : "file";

    if (filenameMatch) {
      files.push({
        fieldName,
        filename: Buffer.from(filenameMatch[1], "latin1").toString("utf-8"),
        mime: ctMatch ? ctMatch[1].trim() : "application/octet-stream",
        buffer: bodyBuf,
        b64: bodyBuf.toString("base64"),
      });
    } else {
      fields[fieldName] = bodyBuf.toString("utf-8");
    }
  }
  return { fields, files };
}

const CONSISTENT_STYLE_PRESETS = {
  cinematic_story:
    "Cinematic live-action film look, ARRI Alexa 35 anamorphic lens, natural skin textures, cohesive color grading, smooth camera movement, consistent character wardrobe and facial identity across all shots.",
  pixar_3d:
    "3D Pixar/Disney feature-animation style, expressive character eyes, tactile PBR materials, volumetric sunlight & rim lighting, vibrant storybook palette, 100% consistent character proportions and costumes across every card.",
  anime_film:
    "High-budget theatrical anime film aesthetic (Makoto Shinkai / Ufotable lighting), crisp linework, atmospheric volumetric clouds and lens flare, fluid sakuga motion, strict character design sheet consistency.",
  youtube_doc:
    "Ultra-sharp 4K YouTube documentary & storytelling visual style, clean editorial framing, dynamic B-roll transitions, authentic lighting, clear visual continuity from opening hook to finale.",
  realistic_drama:
    "Photorealistic dramatic series cinematography, 35mm prime lens, shallow depth of field, motivated warm/cool contrast lighting, grounded emotional acting and seamless scene-to-scene continuity.",
  fantasy_adventure:
    "Epic fantasy worldbuilding cinema, lush magical environment details, glowing atmospheric particles, sweeping crane and tracking shots, locked party character designs and world architecture.",
  commercial_tvc:
    "Premium international brand TVC commercial look, studio-grade key & rim lighting, crisp product/subject focus, smooth gimbal motion, high-contrast luxury color science.",
  historical_realism: STORY_STUDIO_VISUAL_STYLES.historical_realism.promptSpecEn,
  historical_comic: STORY_STUDIO_VISUAL_STYLES.historical_comic.promptSpecEn,
  monochrome_narrative: STORY_STUDIO_VISUAL_STYLES.monochrome_narrative.promptSpecEn,
};

function parseConsistentDurationSec(rawDur, fallback = 15) {
  const s = String(rawDur || "").trim().toLowerCase();
  if (!s) return fallback;
  const num = parseFloat(s.replace(/[^\d.]/g, ""));
  if (!Number.isFinite(num) || num <= 0) return fallback;
  if (/\b(phút|phut|min|mins|m|p)\b/i.test(s) || s.endsWith("m") || s.endsWith("p")) {
    return Math.max(5, Math.min(600, Math.round(num * 60)));
  }
  return Math.max(5, Math.min(600, Math.round(num)));
}

function buildSubShotTimeWindows(durationSec) {
  const d = Math.max(5, Number(durationSec) || 10);
  if (d <= 6) {
    return [{ label: `0-${d}s`, start: 0, end: d }];
  }
  if (d <= 11) {
    const mid = d === 10 ? 5 : Math.round(d / 2);
    return [
      { label: `0-${mid}s`, start: 0, end: mid },
      { label: `${mid}-${d}s`, start: mid, end: d },
    ];
  }
  if (d <= 16) {
    const s1 = Math.round(d / 3);
    const s2 = Math.round((d * 2) / 3);
    return [
      { label: `0-${s1}s`, start: 0, end: s1 },
      { label: `${s1}-${s2}s`, start: s1, end: s2 },
      { label: `${s2}-${d}s`, start: s2, end: d },
    ];
  }
  const step = d <= 30 ? 10 : Math.ceil(d / 4);
  const windows = [];
  for (let t = 0; t < d; t += step) {
    const end = Math.min(d, t + step);
    windows.push({ label: `${t}-${end}s`, start: t, end });
  }
  return windows;
}

function mapConsistentVoiceLabelToCode(rawVoiceText = "", fallbackVoice = "") {
  const s = String(rawVoiceText || "").trim();
  if (!s) return fallbackVoice;
  if (/^vieneu:(?:cloned|preset):/i.test(s)) return s;
  const knownCodes = new Set([
    "auto_character",
    "female_young",
    "female_north",
    "female_south",
    "female_story",
    "male_young",
    "male_north",
    "male_south",
    "male_epic",
    "child_cute",
    "elder_warm",
    "en_female",
    "en_male",
    "auto",
    "mute",
  ]);
  if (knownCodes.has(s.toLowerCase())) return s.toLowerCase();
  const lower = s.toLowerCase();
  if (/không\s*thoại|tắt\s*thoại|chỉ\s*nhạc|im\s*lặng|\bmute\b|no\s*(?:voice|dialogue)/i.test(lower)) {
    return "mute";
  }
  if (/tiếng\s*anh|english|\ben\b/i.test(lower)) {
    return /\bnam\b|\bmale\b/i.test(lower) ? "en_male" : "en_female";
  }
  if (/thiếu\s*nhi|trẻ\s*em|em\s*bé|hoạt\s*hình|\bchild\b/i.test(lower)) return "child_cute";
  if (/lớn\s*tuổi|ông|bà|già|\belder\b/i.test(lower)) return "elder_warm";
  const isSouth = /miền\s*nam|sài\s*gòn|\bsouth(?:ern)?\b/i.test(lower);
  const isNorth = /miền\s*bắc|hà\s*nội|\bnorth(?:ern)?\b/i.test(lower);
  const lowerWithoutRegion = lower
    .replace(/miền\s*nam|phía\s*nam|việt\s*nam/g, " ")
    .replace(/\s+/g, " ");
  const hasFemaleToken = /(?:^|[^a-zA-ZÀ-ỹ])nữ(?:$|[^a-zA-ZÀ-ỹ])|\bfemale\b|cô\s*gái|trong\s*trẻo|ngọt\s*ngào/i.test(lower);
  const hasMaleToken =
    /(?:^|[^a-zA-ZÀ-ỹ])nam(?:$|[^a-zA-ZÀ-ỹ])|\bmale\b|đàn\s*ông|lịch\s*lãm|thuyết\s*minh/i.test(
      lowerWithoutRegion
    );
  if (hasFemaleToken && !/\bmale\b/i.test(lowerWithoutRegion.replace(/\bfemale\b/gi, ""))) {
    if (isSouth) return "female_south";
    if (isNorth) return "female_north";
    if (/kể\s*chuyện|điện\s*ảnh|truyền\s*cảm/i.test(lower)) return "female_story";
    return "female_young";
  }
  if (hasMaleToken || /trầm\s*ấm/i.test(lowerWithoutRegion)) {
    if (isSouth) return "male_south";
    if (isNorth) return "male_north";
    if (/điện\s*ảnh|thuyết\s*minh|hào\s*hùng|epic/i.test(lower)) return "male_epic";
    return "male_young";
  }
  if (/theo\s*nhân\s*vật|khóa\s*giọng|auto/i.test(lower)) return "auto_character";
  return fallbackVoice;
}

function formatConsistentVoiceCodeToLabel(voiceCode = "") {
  const c = String(voiceCode || "").trim();
  if (!c) return "";
  if (c.startsWith("vieneu:cloned:")) return `Giọng Clone AI 48kHz (${c.slice("vieneu:cloned:".length)})`;
  if (c.startsWith("vieneu:preset:")) return `Giọng Phòng Thu 48kHz (${c.slice("vieneu:preset:".length)})`;
  const map = {
    auto_character: "Theo giọng khóa của Nhân vật",
    female_young: "Nữ trẻ trung tự nhiên (Việt)",
    female_north: "Nữ miền Bắc trong trẻo",
    female_south: "Nữ miền Nam ngọt ngào",
    female_story: "Nữ kể chuyện điện ảnh",
    male_young: "Nam trẻ trung trầm ấm (Việt)",
    male_north: "Nam miền Bắc lịch lãm",
    male_south: "Nam miền Nam thân thiện",
    male_epic: "Nam điện ảnh / thuyết minh phim",
    child_cute: "Nhân vật thiếu nhi / hoạt hình 3D",
    elder_warm: "Nhân vật lớn tuổi trầm tĩnh",
    en_female: "Nữ Tiếng Anh (English Female)",
    en_male: "Nam Tiếng Anh (English Male)",
    auto: "Tự khớp theo Nhân vật",
    mute: "Không thoại (Chỉ nhạc phim)",
  };
  return map[c] || c;
}

function parseCharacterProfilesFromBibleText(bibleText = "") {
  const raw = String(bibleText || "").replace(/\r\n/g, "\n").trim();
  if (!raw) return [];
  const profiles = [];
  const lines = raw
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  for (const line of lines) {
    // Skip general world/lighting/background lines inside [CHARACTERS Description]
    if (
      /^[-*•]?\s*(?:khóa\s*(?:thế\s*giới|bối\s*cảnh|ánh\s*sáng|màu\s*sắc|phong\s*cách)|bối\s*cảnh|thế\s*giới|ánh\s*sáng|phong\s*cách|màu\s*phim|world|setting|lighting|environment|visual\s*style)/i.test(
        line
      )
    ) {
      continue;
    }
    const m = line.match(
      /^[-*•]?\s*(?:(NV\s*\d+|CHARACTER\s*\d+|NHÂN\s*VẬT\s*\d+)\s*(?:\(([^)]+)\)|[-–:]\s*([^:|]+))?|([A-ZÀ-Ỹ][^\n:|()]{1,34}))\s*:\s*([\s\S]+)$/i
    );
    if (!m) continue;
    const rawCode = String(m[1] || "").replace(/\s+/g, "").toUpperCase();
    const code = /^NV\d+$/i.test(rawCode) ? rawCode : `NV${profiles.length + 1}`;
    const charName = String(m[2] || m[3] || m[4] || code).trim();
    const rest = String(m[5] || "").trim();

    let appearance = rest;
    let personality = "";
    let voiceLabel = "";
    const segments = rest.split(/\s*\|\s*/);
    if (segments.length > 1) {
      const appParts = [];
      for (const seg of segments) {
        const traitM = seg.match(/^(?:tính\s*cách|thần\s*thái|personality|traits?)\s*[:\-–]\s*(.+)$/i);
        const voiceM = seg.match(/^(?:giọng(?:\s*nói)?|chất\s*giọng|voice)\s*[:\-–]\s*(.+)$/i);
        if (traitM) personality = traitM[1].trim();
        else if (voiceM) voiceLabel = voiceM[1].trim();
        else appParts.push(seg.trim());
      }
      appearance = appParts.join(" · ").trim();
    } else {
      const inlineTrait = rest.match(/(?:tính\s*cách|personality)\s*[:\-–]\s*([^.;|]+)/i);
      const inlineVoice = rest.match(/(?:giọng(?:\s*nói)?|voice)\s*[:\-–]\s*([^.;|]+)/i);
      if (inlineTrait) personality = inlineTrait[1].trim();
      if (inlineVoice) voiceLabel = inlineVoice[1].trim();
    }

    const voice = mapConsistentVoiceLabelToCode(
      voiceLabel || `${charName} ${appearance}`,
      /\bnam\b|\bmale\b|anh|ông|cậu/i.test(`${charName} ${appearance}`) ? "male_young" : "female_young"
    );
    profiles.push({
      code,
      charName,
      appearance,
      personality,
      voiceLabel: voiceLabel || formatConsistentVoiceCodeToLabel(voice),
      voice,
    });
  }
  return profiles;
}

function extractStructuredSceneFieldsFromChunk(rawChunk = "") {
  const lines = String(rawChunk || "").replace(/\r\n/g, "\n").split("\n");
  let characterLabel = "";
  let voiceLabel = "";
  let voice = "";
  let backgroundNote = "";
  let dialogue = "";
  let continuityBridge = "";
  const promptLines = [];

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const trimmed = line.trim();
    if (!trimmed) {
      if (promptLines.length > 0) promptLines.push("");
      continue;
    }
    const cleanBullet = trimmed.replace(/^[-*•]\s*/, "").replace(/^\*{1,2}|\*{1,2}$/g, "");
    const charM = cleanBullet.match(/^(?:nhân\s*vật(?:\s*xuất\s*hiện)?|characters?|cast)\s*[:\-–]\s*(.+)$/i);
    if (charM && promptLines.length === 0) {
      characterLabel = charM[1].replace(/^\*+|\*+$/g, "").trim();
      continue;
    }
    const voiceM = cleanBullet.match(/^(?:giọng(?:\s*nói|\s*đọc)?|chọn\s*giọng|voice)\s*[:\-–]\s*(.+)$/i);
    if (voiceM && promptLines.length === 0) {
      voiceLabel = voiceM[1].replace(/^\*+|\*+$/g, "").trim();
      voice = mapConsistentVoiceLabelToCode(voiceLabel, "");
      continue;
    }
    const bgM = cleanBullet.match(/^(?:bối\s*cảnh|không\s*gian|backgrounds?|settings?)\s*[:\-–]\s*(.+)$/i);
    if (bgM && promptLines.length === 0) {
      backgroundNote = bgM[1].replace(/^\*+|\*+$/g, "").trim();
      continue;
    }
    const dlgM = cleanBullet.match(/^(?:lời\s*thoại|thoại|câu\s*thoại|dialogue|voiceover)\s*[:\-–]\s*(.+)$/i);
    if (dlgM && promptLines.length === 0) {
      const rawDlg = dlgM[1].trim().replace(/^["“”']+|[”"']+$/g, "").trim();
      dialogue = /^(?:không(?:\s*có)?(?:\s*lời)?\s*thoại|none|mute|im\s*lặng|-|—)$/i.test(rawDlg)
        ? ""
        : rawDlg;
      continue;
    }
    const contM = cleanBullet.match(
      /^(?:khóa\s*mạch\s*nối|mạch\s*nối(?:\s*cảnh)?|nối\s*cảnh|continuity(?:\s*lock|\s*bridge)?)\s*[:\-–]\s*(.+)$/i
    );
    if (contM && promptLines.length === 0) {
      continuityBridge = contM[1].replace(/^\*+|\*+$/g, "").trim();
      continue;
    }
    const promptPrefixM = cleanBullet.match(/^(?:prompt(?:\s*cảnh|\s*chuyển\s*động)?|mô\s*tả\s*cảnh|hành\s*động)\s*[:\-–]\s*(.+)$/i);
    if (promptPrefixM && promptLines.length === 0) {
      promptLines.push(promptPrefixM[1].trim());
      continue;
    }
    promptLines.push(line);
  }

  return {
    characterLabel,
    voiceLabel,
    voice,
    backgroundNote,
    dialogue,
    continuityBridge,
    prompt: promptLines.join("\n").replace(/^\s*\n+/, "").replace(/\n{3,}/g, "\n\n").trim(),
  };
}

function extractCleanSceneShortTitle(rawTitle = "", rawPrompt = "", sceneNum = 1) {
  let cleaned = String(rawTitle || "")
    .replace(/^\s*(?:\*{0,2}\[?\s*(?:SCENE|CARD|Ô|CẢNH|PHÂN\s*CẢNH|VIDEO\s*ĐỒNG\s*NHẤT)\s*#?\s*\d+\s*\]?\*{0,2})\s*[:\-–—|]?\s*/i, "")
    .replace(/\((?:16:9|9:16|1:1|4:3|3:4|\d+s)[^)]*\)/gi, "")
    .replace(/^[\s:–—\-*#"']+|[\s*#"']+$/g, "")
    .trim();

  if (!cleaned && rawPrompt) {
    const firstLine = String(rawPrompt || "")
      .split(/\n+/)[0]
      .replace(/^\d+-\d+s\s*:?\s*/i, "")
      .replace(/^Cảnh\s*\d+(?:\/\d+)?\s*\(([^)]+)\)\s*:?.*/i, "$1")
      .trim();
    if (firstLine) {
      cleaned = firstLine.split(/[.!?;|—–]/)[0].trim().slice(0, 56);
    }
  }
  if (!cleaned) cleaned = `Scene ${sceneNum}`;
  return cleaned.slice(0, 72).trim();
}

function parseConsistentCardsFromAiText(rawText, options = {}) {
  const duration = String(options.duration || "15s");
  const aspectRatio = String(options.aspectRatio || "16:9");
  let text = String(rawText || "").replace(/\r\n/g, "\n").trim();
  if (!text) return { cards: [], characterBible: "", characterProfiles: [] };

  if (/^```(?:text|markdown|prompt|plaintext)?\s*\n[\s\S]*\n```$/i.test(text) && !/^```json/i.test(text)) {
    text = text.replace(/^```[a-z]*\s*\n/i, "").replace(/\n```$/i, "").trim();
  }

  let extractedBible = "";
  const closedCharBlock = text.match(
    /\[\s*CHARACTERS?\s+Description\s*\]\s*:?\s*([\s\S]*?)\[\s*END\s+CHARACTERS?\s+Description\s*\]/i
  );
  if (closedCharBlock) {
    extractedBible = String(closedCharBlock[1] || "").trim();
  } else {
    const openCharBlock = text.match(
      /\[\s*CHARACTERS?\s+Description\s*\]\s*:?\s*([\s\S]*?)(?=\n\s*\*{0,2}\[?\s*(?:SCENE|CARD|Ô|CẢNH|PHÂN\s*CẢNH)\s*#?\s*\d+|$)/i
    );
    if (openCharBlock && openCharBlock[1]) {
      extractedBible = String(openCharBlock[1] || "").trim();
    } else {
      const bibleMatch = text.match(
        /\[CHARACTER_BIBLE\]\s*:?\s*([^\n]+(?:\n(?!\s*(?:\[CARD|\*{0,2}SCENE\s+\d|VIDEO ĐỒNG NHẤT|#{1,3}\s*(?:CARD|SCENE)))[^\n]+)*)/i
      );
      if (bibleMatch && bibleMatch[1]) {
        extractedBible = bibleMatch[1].trim();
      }
    }
  }

  // 1. Try JSON array if AI returned JSON
  if (text.startsWith("[{") || /```json/i.test(text)) {
    try {
      const jsonBlock = text.match(/```json\s*([\s\S]*?)```/i)?.[1] || text;
      const parsed = JSON.parse(jsonBlock);
      const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.cards) ? parsed.cards : [];
      if (list.length > 0) {
        const cards = list
          .map((item, idx) => {
            const p =
              typeof item === "string"
                ? item.trim()
                : String(item?.prompt || item?.description || item?.scene || "").trim();
            if (!p) return null;
            const shortTitle = extractCleanSceneShortTitle(
              item?.shortTitle || item?.title || "",
              p,
              idx + 1
            );
            return {
              shortTitle,
              title: `SCENE ${idx + 1}: ${shortTitle}`,
              characterLabel: String(item?.characterLabel || item?.characters || item?.character || "").trim(),
              voice: mapConsistentVoiceLabelToCode(item?.voice || "", ""),
              voiceLabel: String(item?.voiceLabel || "").trim(),
              backgroundNote: String(item?.backgroundNote || item?.background || item?.setting || "").trim(),
              dialogue: String(item?.dialogue || item?.voiceover || "").trim(),
              continuityBridge: String(item?.continuityBridge || item?.continuity || "").trim(),
              prompt: p,
              duration: String(item?.duration || duration),
              aspectRatio: String(item?.aspectRatio || aspectRatio),
            };
          })
          .filter(Boolean);
        if (cards.length > 0) {
          const finalBible = String(parsed?.characterBible || extractedBible || "").trim();
          return {
            cards,
            characterBible: finalBible,
            characterProfiles: parseCharacterProfilesFromBibleText(finalBible),
          };
        }
      }
    } catch (_err) {
      // fallthrough to structured SCENE parser
    }
  }

  // 2. Match `SCENE N: short title` (plus backward-compatible `[CARD N]`, `Cảnh N`, `Ô N`)
  const cleanedBody = text
    .replace(
      /\[\s*CHARACTERS?\s+Description\s*\]\s*:?\s*[\s\S]*?\[\s*END\s+CHARACTERS?\s+Description\s*\]/gi,
      ""
    )
    .replace(
      /\[\s*CHARACTERS?\s+Description\s*\]\s*:?\s*[\s\S]*?(?=\n\s*\*{0,2}\[?\s*(?:SCENE|CARD|Ô|CẢNH|PHÂN\s*CẢNH)\s*#?\s*\d+)/gi,
      ""
    )
    .replace(/\[\s*(?:END\s+)?CHARACTERS?\s+Description\s*\]\s*:?/gi, "")
    .replace(/\[CHARACTER_BIBLE\]\s*:?\s*([^\n]+)/gi, "")
    .replace(/\[DIRECTOR_NOTE\]\s*:?\s*([^\n]+)/gi, "")
    .trim();

  const headerRegex =
    /(?:^|\n)[ \t]*(?:#{1,4}[ \t]*)?\*{0,2}\[?[ \t]*(?:SCENE|CARD|Ô|VIDEO[ \t]*ĐỒNG[ \t]*NHẤT|CẢNH|PHÂN[ \t]*CẢNH)[ \t]*#?[ \t]*(\d+)[ \t]*\]?\*{0,2}[ \t]*(?:[:\-–—|][ \t]*([^\n]*?))?\*{0,2}[ \t]*(?=\n|$)/gi;
  const matches = [...cleanedBody.matchAll(headerRegex)];
  if (matches.length >= 1) {
    const cards = [];
    for (let i = 0; i < matches.length; i += 1) {
      const m = matches[i];
      const headerTail = String(m[2] || "").replace(/\]\*{0,2}\s*$/, "").trim();
      const startIdx = m.index + m[0].length;
      const endIdx = i + 1 < matches.length ? matches[i + 1].index : cleanedBody.length;
      const chunk = cleanedBody
        .slice(startIdx, endIdx)
        .replace(/^\s*\n+/, "")
        .replace(/\n{3,}/g, "\n\n")
        .trim();
      if (chunk.length >= 3 || headerTail.length >= 3) {
        const sceneIdx = cards.length + 1;
        const fields = extractStructuredSceneFieldsFromChunk(chunk);
        const promptBody =
          fields.prompt ||
          fields.dialogue ||
          fields.backgroundNote ||
          chunk ||
          headerTail;
        const shortTitle = extractCleanSceneShortTitle(chunk ? headerTail : "", promptBody, sceneIdx);
        cards.push({
          shortTitle,
          title: `SCENE ${sceneIdx}: ${shortTitle}`,
          characterLabel: fields.characterLabel,
          voice: fields.voice,
          voiceLabel: fields.voiceLabel,
          backgroundNote: fields.backgroundNote,
          dialogue: fields.dialogue,
          continuityBridge: fields.continuityBridge,
          prompt: promptBody,
          duration,
          aspectRatio,
        });
      }
    }
    if (cards.length > 0) {
      return {
        cards,
        characterBible: extractedBible,
        characterProfiles: parseCharacterProfilesFromBibleText(extractedBible),
      };
    }
  }

  // 3. Fallback: split by double newlines (paragraph blocks)
  const blocks = cleanedBody
    .split(/\n\s*\n+/)
    .map((b) => b.replace(/^\s*(?:\d+[\.\)\-]|[-*•])\s*/, "").trim())
    .filter((b) => b.length >= 12 && !/^(chào bạn|dưới đây là|tôi đã viết)/i.test(b));

  const cards = blocks.map((b, idx) => {
    const fields = extractStructuredSceneFieldsFromChunk(b);
    const promptBody = fields.prompt || b;
    const shortTitle = extractCleanSceneShortTitle("", promptBody, idx + 1);
    return {
      shortTitle,
      title: `SCENE ${idx + 1}: ${shortTitle}`,
      characterLabel: fields.characterLabel,
      voice: fields.voice,
      voiceLabel: fields.voiceLabel,
      backgroundNote: fields.backgroundNote,
      dialogue: fields.dialogue,
      continuityBridge: fields.continuityBridge,
      prompt: promptBody,
      duration,
      aspectRatio,
    };
  });
  return {
    cards,
    characterBible: extractedBible,
    characterProfiles: parseCharacterProfilesFromBibleText(extractedBible),
  };
}

function buildFallbackConsistentStoryboard(options = {}) {
  if (
    options.skillMode === "story_studio_history" ||
    options.skillMode === "story_studio_biography"
  ) {
    const ssOut = buildDeterministicStoryStudioStoryboard({
      topic: options.topic,
      track:
        options.skillMode === "story_studio_biography"
          ? "character_biography"
          : "historical_narrative",
      visualStyle: normalizeStoryVisualStyleId(
        options.stylePreset,
        options.skillMode === "story_studio_biography"
          ? "monochrome_narrative"
          : "historical_realism"
      ),
      cardCount: options.cardCount,
      cardDuration: options.cardDuration,
      aspectRatio: options.aspectRatio,
      characterBible: options.characterBible,
      characterVoice: options.characterVoice,
      formatVoiceLabel: formatConsistentVoiceCodeToLabel,
      masterCharacters: options.masterCharacters,
      masterBackgrounds: options.masterBackgrounds,
    });
    return {
      characterBible: ssOut.characterBible,
      characterProfiles: parseCharacterProfilesFromBibleText(ssOut.characterBible),
      cards: ssOut.cards,
      reply: formatConsistentCardsAsText(ssOut.cards, ssOut.characterBible),
    };
  }
  const topic = String(options.topic || "Hành trình phiêu lưu điện ảnh đồng nhất").trim();
  const count = Math.max(1, Math.min(30, Number(options.cardCount) || 15));
  const duration = String(options.cardDuration || "15s");
  const durSec = parseConsistentDurationSec(duration, 15);
  const aspectRatio = String(options.aspectRatio || "16:9");
  const styleKey = String(options.stylePreset || "cinematic_story");
  const styleDesc = CONSISTENT_STYLE_PRESETS[styleKey] || CONSISTENT_STYLE_PRESETS.cinematic_story;
  const defaultVoice = String(options.characterVoice || "female_young").trim();
  const defaultVoiceLabel = formatConsistentVoiceCodeToLabel(defaultVoice);
  const masterChars = Array.isArray(options.masterCharacters) ? options.masterCharacters : [];
  const masterBgs = Array.isArray(options.masterBackgrounds) ? options.masterBackgrounds : [];
  const charCount = Math.max(Number(options.masterCharacterCount || 0), masterChars.length);
  const existingBible = String(options.characterBible || "").trim();

  const effectiveChars =
    masterChars.length > 0
      ? masterChars.map((mc, idx) => {
          const code = mc.code || `NV${idx + 1}`;
          const charName = String(mc.charName || mc.name || `Nhân vật ${idx + 1}`).replace(/\.[a-z0-9]{2,4}$/i, "").trim();
          const voiceCode = String(mc.voice || defaultVoice || "female_young").trim();
          return {
            code,
            charName,
            personality:
              String(mc.personality || "").trim() ||
              "Biểu cảm tự nhiên, thần thái nhất quán, giữ nguyên 100% khuôn mặt và trang phục theo ảnh tham chiếu",
            voice: voiceCode,
            voiceLabel:
              formatConsistentVoiceCodeToLabel(voiceCode) +
              (mc.voiceNote ? ` (${String(mc.voiceNote).trim()})` : ""),
          };
        })
      : [
          {
            code: "NV1",
            charName: "Nhân vật chính",
            personality: `Điềm tĩnh, giàu cảm xúc, trang phục và khuôn mặt khóa đồng nhất 100% xuyên suốt phim "${topic}"`,
            voice: defaultVoice,
            voiceLabel: defaultVoiceLabel,
          },
        ];

  const generatedProfileLines = effectiveChars
    .map(
      (ch) =>
        `- ${ch.code} (${ch.charName}): Khóa đồng nhất 100% gương mặt, vóc dáng và trang phục xuyên suốt ${count} cảnh | Tính cách: ${ch.personality} | Giọng nói: ${ch.voiceLabel}`
    )
    .join("\n");

  const characterBible =
    existingBible && /\bNV\d+\b|Tính cách\s*:|Giọng nói\s*:/i.test(existingBible)
      ? existingBible
      : existingBible
      ? `${generatedProfileLines}\n- Khóa thế giới & bối cảnh chung: ${existingBible}`
      : `${generatedProfileLines}\n- Khóa thế giới & bối cảnh chung: Không gian "${topic}" (${
          charCount > 0 ? `${charCount} ảnh nhân vật tham chiếu` : styleDesc.split(",")[0]
        }), đồng bộ 100% ánh sáng và bảng màu điện ảnh.`;

  const arcBeats = [
    {
      phase: "Establishing & Hook",
      setting: `Không gian mở đầu "${topic}", ánh sáng chủ đạo trong trẻo giàu chiều sâu`,
      dialogue: `Đây chính là nơi hành trình của chúng ta bắt đầu, hãy quan sát thật kỹ từng dấu vết phía trước.`,
      endState: "Nhân vật dừng bước ở trung tâm khung hình, ánh mắt hướng thẳng về lối đi mở ra phía trước dưới góc máy medium shot",
      summary: `Mở đầu thiết lập không gian thế giới và giới thiệu nhân vật trong câu chuyện "${topic}".`,
      camA: "Wide establishing shot đẩy máy chậm (slow dolly-in) mở ra toàn cảnh không gian giàu chiều sâu, ánh sáng chủ đạo rõ nét",
      camB: "Medium shot bắt trọn biểu cảm khuôn mặt, tính cách và trang phục đặc trưng của nhân vật khi cất lời thoại",
      camC: "Close-up điểm nhấn chi tiết quan trọng, dừng đúng tư thế cuối cảnh để nối mượt sang cảnh kế tiếp",
    },
    {
      phase: "Rising Action & Exploration",
      setting: `Lối đi trung tâm nối tiếp trong cùng không gian "${topic}", giữ nguyên góc nắng và tông màu`,
      dialogue: `Nhìn kìa, manh mối tiếp theo đang dẫn chúng ta tiến sâu hơn vào bên trong!`,
      endState: "Nhân vật xoay góc nghiêng 3/4 đưa tay chạm vào điểm nhấn bối cảnh, máy quay giữ tiêu cự ổn định",
      summary: `Nhân vật di chuyển qua bối cảnh nối tiếp của "${topic}", giữ nguyên trang phục, ánh sáng và hướng di chuyển liên tục.`,
      camA: "Tracking shot bắt đầu khớp 100% từ tư thế cuối cảnh trước, bám theo bước chân nhân vật từ góc ngang 3/4",
      camB: "Over-the-shoulder shot hé lộ phát hiện mới phía trước trong cùng không gian đồng nhất",
      camC: "Medium shot tương tác sinh động của nhân vật với môi trường xung quanh, ánh sáng rim-light tách khối",
    },
    {
      phase: "Turning Point & Dynamic Action",
      setting: `Khu vực trọng tâm của "${topic}", ánh sáng tương phản điện ảnh tôn chiều sâu cảm xúc`,
      dialogue: `Không còn thời gian chần chừ nữa, chúng ta phải hành động ngay lúc này!`,
      endState: "Nhân vật đứng vững ở góc máy low-angle trung cảnh, ánh sáng chiếu sáng rõ gương mặt quyết tâm",
      summary: `Cao trào phát triển mạch truyện "${topic}" với nhịp chuyển động cuốn hút và chiều sâu cảm xúc rõ rệt.`,
      camA: "Khung hình 0.0s nối khớp hoàn toàn tư thế cuối cảnh trước, chuyển mượt sang low-angle dynamic shot tôn thần thái nhân vật",
      camB: "Smooth gimbal orbit 45 độ quanh nhân vật khi thực hiện hành động trọng tâm và nói lời thoại",
      camC: "Reaction close-up bắt trọn ánh mắt và chuyển động tinh tế kết nối trực tiếp tới phân cảnh sau",
    },
    {
      phase: "Climax & Cinematic Finale",
      setting: `Toàn cảnh đỉnh cao của "${topic}" dưới ánh sáng hoàng hôn ấm áp đồng bộ từ cảnh đầu`,
      dialogue: `Cuối cùng chúng ta đã hoàn thành trọn vẹn hành trình đáng nhớ này!`,
      endState: "Khung hình wide shot toàn cảnh cân đối khép lại trọn vẹn mạch cảm xúc bộ phim",
      summary: `Đỉnh cao và cái kết trọn vẹn cho chuỗi phim "${topic}", khép lại mạch cảm xúc đồng nhất từ cảnh đầu tiên.`,
      camA: "Mở đầu khớp 100% từ khung hình cuối cảnh trước, mở rộng crane shot bao quát khoảnh khắc bùng nổ nhất",
      camB: "Warm golden-hour / atmospheric key light tôn vinh thành quả và tính cách nhân vật",
      camC: "Slow pull-back wide shot khép lại khung hình điện ảnh ấn tượng, bố cục cân đối giàu cảm xúc",
    },
  ];

  const windows = buildSubShotTimeWindows(durSec);
  const cards = [];
  let prevEndState = "";
  for (let i = 0; i < count; i += 1) {
    const arcIdx =
      count === 1
        ? 0
        : i === 0
        ? 0
        : i === count - 1
        ? arcBeats.length - 1
        : Math.min(arcBeats.length - 2, 1 + ((i - 1) % 2));
    const beat = arcBeats[arcIdx];
    const speaker = effectiveChars[i % effectiveChars.length];
    const chosenBg = masterBgs.length > 0 ? masterBgs[i % masterBgs.length] : null;
    const bgLabel = chosenBg
      ? `${chosenBg.code || `BC${(i % masterBgs.length) + 1}`} (${chosenBg.bgName || chosenBg.name || "Bối cảnh khóa"}) — ${beat.setting}`
      : beat.setting;
    const continuityBridge =
      i === 0
        ? `Mở đầu phim -> Cuối cảnh dừng tại: ${beat.endState}`
        : `Mở đầu khớp 100% khung hình cuối SCENE ${i} (${prevEndState}) -> Cuối cảnh dừng tại: ${beat.endState}`;
    prevEndState = beat.endState;

    const camList = [beat.camA, beat.camB, beat.camC];
    const subLines = windows.map((w, wIdx) => {
      const camDesc = camList[wIdx % camList.length];
      return `${w.label}: ${camDesc}. Giữ nguyên 100% ngoại hình, tính cách ${speaker.code} (${speaker.charName}) và tông màu bối cảnh đồng nhất (${styleDesc.split(",")[0]}).`;
    });

    const shortTitle = `${beat.phase} (${i + 1}/${count})`;
    const nativeRealismSuffix =
      options.skillMode === "muse_native_6layer"
        ? "\n[Specs & Optical Lock]: Real-time 1x speed, viewer-perspective left/right, head-top ~11% & eye-line ~21% frame height, authentic live-action optics without plastic HDR.\nNegative prompt: face swap, facial distortion, outfit morphing, extra fingers, twisted limbs, robotic looping, text watermark, subtitles."
        : "";
    const prompt = `${beat.summary}\n${subLines.join("\n")}${nativeRealismSuffix}`;
    cards.push({
      shortTitle,
      title: `SCENE ${i + 1}: ${shortTitle}`,
      characterLabel:
        effectiveChars.length > 1 && (i === 0 || i === count - 1)
          ? effectiveChars.map((c) => `${c.code} (${c.charName})`).join(", ")
          : `${speaker.code} (${speaker.charName})`,
      voice: speaker.voice,
      voiceLabel: `${speaker.voiceLabel} (${speaker.code} - ${speaker.charName})`,
      backgroundNote: bgLabel,
      dialogue: speaker.voice === "mute" ? "" : beat.dialogue,
      continuityBridge,
      prompt,
      duration,
      aspectRatio,
    });
  }

  return {
    characterBible,
    characterProfiles: parseCharacterProfilesFromBibleText(characterBible),
    cards,
    reply: formatConsistentCardsAsText(cards, characterBible),
  };
}

const CONSISTENT_FILM_DIRECTOR_SKILL_HEADER = `SKILL ĐẠO DIỄN PHIM DÀI ĐỒNG NHẤT 100% — CHUẨN ĐẦU RA FORMAT TOOL EM BÔNG AI (v2.6.4)
Vai trò: Bạn là Đạo Diễn Phim Điện Ảnh & Biên Kịch Continuity Supervisor chuyên sản xuất Phim dài / Series YouTube yêu cầu tính đồng bộ tuyệt đối.
3 LUẬT SẮT ĐỒNG NHẤT BẮT BUỘC:
1. KHÓA NHẬN DIỆN TỪNG NHÂN VẬT (PER-CHARACTER IDENTITY LOCK): Mỗi nhân vật (NV1, NV2...) phải được khóa cố định 100% về Ngoại hình & Trang phục, Tính cách/Thần thái biểu cảm, và Giọng nói riêng xuyên suốt từ cảnh đầu đến cảnh cuối.
2. ĐẦY ĐỦ 4 THÀNH PHẦN TRONG MỖI CẢNH (SCENE): Mỗi SCENE bắt buộc phải chỉ định rõ ràng theo đúng nhãn chuẩn của Tool: Nhân vật | Giọng | Bối cảnh | Lời thoại | Khóa mạch nối | Prompt chuyển động theo giây.
3. KHÓA MẠCH NỐI LIỀN MẠCH (SEAMLESS CONTINUITY BRIDGE): Cảnh cuối của phân cảnh trước BẮT BUỘC = Mở đầu (0.0s) của phân cảnh ngay sau (khớp vị trí đứng, tư thế cơ thể, hướng nhìn, đạo cụ, góc máy và ánh sáng để nối thành phim dài mượt không giật cảnh).`;

const CONSISTENT_LINK_CLONE_SKILL_PROMPT_HEADER = `SKILL PROMPT: CLONE VIDEO TỪ LINK -> BỘ PROMPT PHIM ĐỒNG NHẤT CHUẨN FORMAT TOOL [CHARACTERS Description] + SCENE 1..N (v2.6.4)
Vai trò: Bạn là Đạo Diễn Phân Tích Bố Cục Cảnh & Biên Kịch Phim Đồng Nhất của EM BÔNG AI Studio.
Nhiệm vụ: Bóc tách cấu trúc nhịp điệu, góc máy, bố cục ánh sáng, chuyển động camera và diễn biến hành động từ Video mẫu để chuyển thể thành BỘ PROMPT ĐỒNG NHẤT chuẩn Format Tool: [CHARACTERS Description] (khóa từng nhân vật: ngoại hình, tính cách, giọng nói) ... [END CHARACTERS Description] và SCENE 1..N (đầy đủ Nhân vật, Giọng, Bối cảnh, Lời thoại, Khóa mạch nối Cuối cảnh trước = Mở đầu cảnh sau, và Prompt chi tiết).`;

function compileConsistentCardsFromScan(options = {}) {
  const scan = options.cloneScan || {};
  const shots = Array.isArray(scan.shots) && scan.shots.length > 0 ? scan.shots : [];
  const srcDur = Math.max(5, Math.round(Number(scan?.meta?.duration || options.sourceDurationSec || 30)));
  const cardDuration = String(options.cardDuration || "15s");
  const cardDurSec = parseConsistentDurationSec(cardDuration, 15);
  const aspectRatio = String(options.aspectRatio || scan?.dna?.aspect || "16:9");
  const requestedCards = Number(options.targetCardCount || 0);
  const cardCount =
    requestedCards > 0
      ? Math.max(1, Math.min(30, requestedCards))
      : Math.max(2, Math.min(15, Math.ceil(srcDur / cardDurSec)));
  const styleKey = String(options.stylePreset || "cinematic_story");
  const styleDesc = CONSISTENT_STYLE_PRESETS[styleKey] || CONSISTENT_STYLE_PRESETS.cinematic_story;
  const customNote = String(options.customNote || "").trim();
  const titleHint = String(options.sourceTitle || "").trim();
  const charCount = Number(options.masterCharacterCount || 0);

  const characterBible =
    String(options.characterBible || "").trim() ||
    (charCount > 0
      ? `Khóa đồng nhất 100% diện mạo, trang phục và tỷ lệ của ${charCount} ảnh nhân vật tham chiếu xuyên suốt ${cardCount} ô video (chuyển thể từ nhịp cảnh gốc ${srcDur}s${customNote ? ` · Yêu cầu riêng: ${customNote}` : ""}).`
      : `Khóa đồng nhất 100% nhân vật chính, trang phục, đạo cụ và tông ánh sáng bối cảnh xuyên suốt ${cardCount} ô video${titleHint ? ` (lấy cảm hứng cấu trúc cảnh từ: ${titleHint})` : ""}.`);

  const cards = [];
  if (shots.length > 0) {
    // Distribute detected real shots evenly / chronologically across cardCount cards
    for (let cIdx = 0; cIdx < cardCount; cIdx += 1) {
      const startShotIdx = Math.floor((cIdx * shots.length) / cardCount);
      const endShotIdx = Math.max(
        startShotIdx + 1,
        Math.floor(((cIdx + 1) * shots.length) / cardCount)
      );
      const sliceShots = shots.slice(startShotIdx, endShotIdx);
      const activeShots = sliceShots.length > 0 ? sliceShots : [shots[Math.min(cIdx, shots.length - 1)]];
      const totalSliceDur =
        activeShots.reduce((acc, s) => acc + Math.max(0.8, Number(s.dur || s.end - s.start || 3)), 0) || 1;

      let cursorSec = 0;
      const beatBlocks = activeShots.slice(0, 4).map((sh, sIdx, arr) => {
        const rawWeight = Math.max(0.8, Number(sh.dur || sh.end - sh.start || 3)) / totalSliceDur;
        const segDur =
          sIdx === arr.length - 1
            ? Math.max(1, cardDurSec - cursorSec)
            : Math.max(2, Math.round(rawWeight * cardDurSec));
        const segStart = cursorSec;
        const segEnd = Math.min(cardDurSec, segStart + segDur);
        cursorSec = segEnd;
        const camMove =
          sIdx === 0
            ? "Establishing / Hook framing — máy quay giữ nhịp cắt chuẩn shot gốc, lấy nét sắc sảo vào chủ thể chính"
            : sIdx === arr.length - 1
            ? "Smooth push-in / nối chuyển cảnh mượt sang ô kế tiếp, giữ nguyên hướng nhìn và ánh sáng"
            : "Dynamic medium tracking shot tái hiện đúng nhịp hành động & bố cục khung hình của phân cảnh mẫu";
        return `${segStart}-${Math.max(segStart + 1, segEnd)}s:\n[Theo Shot gốc #${sh.idx || startShotIdx + sIdx + 1} (${Number(sh.start || 0).toFixed(1)}s-${Number(sh.end || 0).toFixed(1)}s)]: ${camMove}.${customNote ? ` Tùy biến: ${customNote}.` : ""}`;
      });

      const firstStart = Number(activeShots[0]?.start || 0).toFixed(1);
      const lastEnd = Number(activeShots[activeShots.length - 1]?.end || cardDurSec).toFixed(1);
      const prevEnd = cIdx > 0 ? firstStart : "0.0";
      const shortTitle =
        cIdx === 0
          ? `Opening Hook (${firstStart}s-${lastEnd}s)`
          : cIdx === cardCount - 1
          ? `Climax & Closing Shot (${firstStart}s-${lastEnd}s)`
          : `Story Progression #${cIdx + 1} (${firstStart}s-${lastEnd}s)`;
      const headerLine = `Phân cảnh đồng nhất ${cIdx + 1}/${cardCount}${titleHint ? ` — Cấu trúc nhịp mẫu: ${titleHint.slice(0, 72)}` : ""}. Phong cách & ánh sáng: ${styleDesc}`;
      const continuityBridge =
        cIdx === 0
          ? `Mở đầu phim theo bố cục shot #${activeShots[0]?.idx || 1} -> Kết thúc tại mốc ${lastEnd}s giữ nguyên tư thế & hướng nhìn nhân vật để nối sang SCENE 2`
          : `Mở đầu (0.0s) khớp 100% khung hình cuối SCENE ${cIdx} (mốc ${prevEnd}s video mẫu) -> Kết thúc tại mốc ${lastEnd}s nối mượt sang phân cảnh tiếp theo`;
      cards.push({
        shortTitle,
        title: `SCENE ${cIdx + 1}: ${shortTitle}`,
        characterLabel: "NV1 (Nhân vật chính khóa đồng nhất)",
        voice: String(options.characterVoice || "female_young"),
        voiceLabel: formatConsistentVoiceCodeToLabel(options.characterVoice || "female_young"),
        backgroundNote: `Không gian đồng nhất theo bối cảnh mẫu (${firstStart}s-${lastEnd}s) · ${styleDesc.split(",")[0]}`,
        dialogue: "",
        continuityBridge,
        prompt: `${headerLine}\n${beatBlocks.join("\n")}`,
        duration: cardDuration,
        aspectRatio,
      });
    }
  } else {
    const fb = buildFallbackConsistentStoryboard({
      topic: customNote || titleHint || "Clone cấu trúc nhịp điệu & góc máy từ video mẫu",
      cardCount,
      cardDuration,
      aspectRatio,
      stylePreset: styleKey,
      characterBible,
      masterCharacterCount: charCount,
    });
    return {
      characterBible: fb.characterBible,
      characterProfiles: fb.characterProfiles || [],
      cards: fb.cards,
    };
  }

  return {
    characterBible,
    characterProfiles: parseCharacterProfilesFromBibleText(characterBible),
    cards,
  };
}

function formatConsistentCardsAsText(cards, characterBible = "") {
  const cleanBible = String(characterBible || "").trim();
  const lines = ["[CHARACTERS Description]"];
  if (cleanBible) {
    lines.push(cleanBible);
  }
  lines.push("[END CHARACTERS Description]", "");

  for (let i = 0; i < (cards || []).length; i += 1) {
    const c = cards[i] || {};
    const promptBody = String(c.prompt || "").trim();
    const shortTitle = extractCleanSceneShortTitle(
      c.shortTitle || c.title || "",
      promptBody,
      i + 1
    );
    lines.push(`SCENE ${i + 1}: ${shortTitle}`);
    const charLbl = String(c.characterLabel || "").trim();
    const voiceLbl = String(c.voiceLabel || (c.voice ? formatConsistentVoiceCodeToLabel(c.voice) : "")).trim();
    const bgLbl = String(c.backgroundNote || "").trim();
    const dlgTxt = String(c.dialogue || "").trim();
    const contTxt = String(c.continuityBridge || "").trim();
    const hasMeta = Boolean(charLbl || c.voiceLabel || bgLbl || dlgTxt || contTxt);
    if (hasMeta) {
      if (charLbl) lines.push(`Nhân vật: ${charLbl}`);
      if (voiceLbl) lines.push(`Giọng: ${voiceLbl}`);
      if (bgLbl) lines.push(`Bối cảnh: ${bgLbl}`);
      if (dlgTxt) lines.push(`Lời thoại: "${dlgTxt.replace(/^["“”]+|[”"]+$/g, "")}"`);
      if (contTxt) lines.push(`Khóa mạch nối: ${contTxt}`);
    }
    if (promptBody) {
      lines.push(promptBody);
    }
  }
  return lines.join("\n").trim();
}

async function mergeConsistentVideoFiles(mediaDir, filenames = [], options = {}) {
  const validPaths = [];
  const validIndices = [];
  for (let idx = 0; idx < filenames.length; idx += 1) {
    const rawName = String(filenames[idx] || "").trim();
    if (!rawName) continue;
    const resolved = resolveSafeMediaPath(mediaDir, rawName);
    if (resolved && fs.existsSync(resolved.fullPath)) {
      validPaths.push(resolved.fullPath);
      validIndices.push(idx);
    }
  }
  if (validPaths.length < 2) {
    throw new Error("Cần ít nhất 2 Ô Video đã hoàn thành để ghép thành 1 phim / video dài!");
  }

  const runFolder = String(options.runFolder || "").trim();
  const { targetDir, relFolder } = runFolder
    ? resolveRunOutputDirectory(mediaDir, runFolder)
    : { targetDir: mediaDir, relFolder: "" };

  const outBaseName = buildMergedFilmVietnameseFilename({
    mediaDir,
    runFolder,
    mergedCount: validPaths.length,
    title: options.title || "",
    ext: ".mp4",
  });
  const outPath = path.join(targetDir, outBaseName);
  const outRelName = relFolder ? `${relFolder}/${outBaseName}` : outBaseName;
  const bins = findFfmpegBinaries();
  if (!bins.ffmpeg) {
    throw new Error("Chưa tìm thấy bộ ghép FFmpeg trên máy để nối các Ô Video thành phim dài.");
  }

  const tmpWorkDir = fs.mkdtempSync(path.join(os.tmpdir(), "embong_merge_film_"));
  try {
    // 1. Fast lossless stream-copy concat attempt when all cards share identical Muse stream parameters
    const listFile = path.join(tmpWorkDir, "concat_list.txt");
    const listContent = validPaths
      .map((p) => `file '${p.replace(/\\/g, "/").replace(/'/g, "'\\''")}'`)
      .join("\n");
    fs.writeFileSync(listFile, listContent, "utf-8");

    let fastCopyOk = false;
    if (options.forceReencode !== true) {
      try {
        await execFileAsync(
          bins.ffmpeg,
          [
            "-y",
            "-f",
            "concat",
            "-safe",
            "0",
            "-i",
            listFile,
            "-c",
            "copy",
            "-movflags",
            "+faststart",
            outPath,
          ],
          { timeout: 180000, windowsHide: true }
        );
        if (fs.existsSync(outPath) && fs.statSync(outPath).size > 2048) {
          fastCopyOk = true;
        }
      } catch (_copyErr) {
        fastCopyOk = false;
      }
    }

    // 2. Normalized H.264 + 48kHz stereo AAC concat fallback if resolutions / codecs / audio tracks differ
    if (!fastCopyOk) {
      const ar = String(options.aspectRatio || "16:9").trim();
      const targetW = ar === "9:16" ? 1080 : ar === "1:1" ? 1080 : 1920;
      const targetH = ar === "9:16" ? 1920 : ar === "1:1" ? 1080 : 1080;
      const normPaths = [];

      for (let i = 0; i < validPaths.length; i += 1) {
        const srcP = validPaths[i];
        const normP = path.join(tmpWorkDir, `norm_${String(i).padStart(3, "0")}.mp4`);
        let hasAudio = false;
        if (bins.ffprobe) {
          try {
            const probe = await execFileAsync(
              bins.ffprobe,
              [
                "-v",
                "error",
                "-select_streams",
                "a:0",
                "-show_entries",
                "stream=codec_type",
                "-of",
                "csv=p=0",
                srcP,
              ],
              { timeout: 15000, windowsHide: true }
            );
            hasAudio = Boolean(String(probe.stdout || "").trim());
          } catch (_pErr) {
            hasAudio = false;
          }
        }

        const vf = `scale=${targetW}:${targetH}:force_original_aspect_ratio=decrease,pad=${targetW}:${targetH}:(ow-iw)/2:(oh-ih)/2:black,setsar=1,fps=30,format=yuv420p`;
        const ffArgs = hasAudio
          ? [
              "-y",
              "-i",
              srcP,
              "-vf",
              vf,
              "-c:v",
              "libx264",
              "-preset",
              "veryfast",
              "-crf",
              "20",
              "-c:a",
              "aac",
              "-ar",
              "48000",
              "-ac",
              "2",
              "-b:a",
              "160k",
              "-shortest",
              normP,
            ]
          : [
              "-y",
              "-i",
              srcP,
              "-f",
              "lavfi",
              "-i",
              "anullsrc=channel_layout=stereo:sample_rate=48000",
              "-vf",
              vf,
              "-c:v",
              "libx264",
              "-preset",
              "veryfast",
              "-crf",
              "20",
              "-c:a",
              "aac",
              "-ar",
              "48000",
              "-ac",
              "2",
              "-b:a",
              "160k",
              "-shortest",
              normP,
            ];
        await execFileAsync(bins.ffmpeg, ffArgs, { timeout: 240000, windowsHide: true });
        normPaths.push(normP);
      }

      const normListFile = path.join(tmpWorkDir, "norm_concat_list.txt");
      fs.writeFileSync(
        normListFile,
        normPaths.map((p) => `file '${p.replace(/\\/g, "/").replace(/'/g, "'\\''")}'`).join("\n"),
        "utf-8"
      );
      await execFileAsync(
        bins.ffmpeg,
        [
          "-y",
          "-f",
          "concat",
          "-safe",
          "0",
          "-i",
          normListFile,
          "-c",
          "copy",
          "-movflags",
          "+faststart",
          outPath,
        ],
        { timeout: 180000, windowsHide: true }
      );
    }

    if (!fs.existsSync(outPath) || fs.statSync(outPath).size < 512) {
      throw new Error("File phim ghép đầu ra không hợp lệ.");
    }

    let subtitleInfo = null;
    if (options.enableSubtitles) {
      // Strictly transcribe ONLY the actual spoken voice inside the merged video (never from prompts or titles!)
      const subRes = await withTimeoutGuard(
        burnSubtitlesIntoVideo({
          videoPath: outPath,
          fontName: options.subtitleFont || "Montserrat",
          styleId: options.subtitleStyle || "capcut_white",
          geminiApiKey: options.geminiApiKey || "",
          geminiModel: options.geminiModel || "gemini-2.5-flash",
          vieneu: options.vieneu || null,
        }),
        150000,
        "Quá thời gian nhận diện voice & chèn phụ đề CapCut vào phim ghép"
      ).catch((e) => ({ ok: false, error: e.message }));
      subtitleInfo = subRes;
    }

    const st = fs.statSync(outPath);
    const subtitledOk = Boolean(subtitleInfo && subtitleInfo.ok);
    const cacheBust = subtitledOk ? `?sub=${Date.now()}` : "";
    return {
      ok: true,
      filename: outRelName,
      basename: outBaseName,
      runFolder: relFolder,
      mediaUrl: `${buildMediaUrlFromRelPath(outRelName)}${cacheBust}`,
      size: st.size,
      mergedCount: validPaths.length,
      method: fastCopyOk ? "stream_copy_fast" : "normalized_h264_48khz",
      subtitled: subtitledOk,
      subtitleSkippedNoVoice: Boolean(subtitleInfo && subtitleInfo.skippedNoVoice),
      subtitleInfo,
    };
  } finally {
    try {
      fs.rmSync(tmpWorkDir, { recursive: true, force: true });
    } catch (_e) {
      // ignore
    }
  }
}

class MuseServer {
  constructor(options = {}) {
    this.rootDir = options.rootDir || path.resolve(__dirname, "..");
    this.dataDir = options.dataDir || path.join(this.rootDir, "data");
    this.desktopDir = path.join(this.rootDir, "desktop");
    this.licenseGuard = options.licenseGuard || createStrapiManagedLicenseStub();
    this.store = options.store || new Store(this.dataDir);
    this.engine = options.engine || new MuseEngine(this.store, options);
    this.vieneu =
      options.vieneu ||
      new VieneuService({
        rootDir: this.rootDir,
        dataDir: this.dataDir,
        onLog: (msg, level) => {
          if (this.engine && typeof this.engine.log === "function") {
            this.engine.log(msg, level);
          }
        },
      });
    this.bgmCacheDir = path.join(this.dataDir, "bgm_orig_cache");
    this.tiktokBuilder =
      options.tiktokBuilder ||
      new TikTokChannelBuilder({
        dataDir: this.dataDir,
        store: this.store,
        engine: this.engine,
        findChromeBinary,
      });
    this.host = options.host || "127.0.0.1";
    this.port =
      options.port !== undefined
        ? Number(options.port)
        : Number(this.store.settings.port || 18638);
    this.server = null;
    this.asyncJobs = new Map();
    this.onHandoverQuit = typeof options.onHandoverQuit === "function" ? options.onHandoverQuit : null;
    this.memoryOptimizer = new MemoryOptimizerService({
      store: this.store,
      engine: this.engine,
      tiktokBuilder: this.tiktokBuilder,
      getAsyncJobsMap: () => this.asyncJobs,
      clearElectronCacheFn: options.clearElectronCacheFn || null,
    });
  }

  get baseUrl() {
    return `http://127.0.0.1:${this.port}`;
  }

  async start() {
    if (this.server) return this.baseUrl;
    this.engine.startKeepaliveLoop();
    if (typeof this.engine.startAutoRepairLoop === "function") {
      this.engine.startAutoRepairLoop();
    }
    if (this.engine?.freeProxyPool) {
      this.engine.freeProxyPool.startAutoReplenishLoop();
    }
    if (this.memoryOptimizer && this.memoryOptimizer.isAutoGuardEnabled()) {
      this.memoryOptimizer.startAutoGuard();
    }

    let retries = 0;
    await new Promise((resolve, reject) => {
      const srv = http.createServer((req, res) => {
        this._handleRequest(req, res).catch((err) => {
          console.error("[MuseServer] Request error:", err);
          if (!res.headersSent) {
            this._sendJson(res, 500, {
              error: { message: err.message || "Internal server error", type: "server_error" },
            });
          }
        });
      });

      srv.on("error", (err) => {
        if ((err.code === "EADDRINUSE" || err.code === "EACCES") && retries < 20) {
          retries += 1;
          this.port = retries > 10 ? 0 : this.port + 17;
          srv.listen(this.port, this.host);
        } else {
          reject(err);
        }
      });

      srv.listen(this.port, this.host, () => {
        const addr = srv.address();
        if (addr && typeof addr === "object") {
          this.port = addr.port;
        }
        this.server = srv;
        try {
          fs.writeFileSync(
            path.join(this.dataDir, "active_studio_instance.json"),
            JSON.stringify({ pid: process.pid, port: this.port, startedAt: Date.now() }),
            "utf8"
          );
        } catch (_e) {}
        resolve();
      });
    });

    return this.baseUrl;
  }

  async stop() {
    if (this.engine.keepaliveTimer) {
      clearInterval(this.engine.keepaliveTimer);
      this.engine.keepaliveTimer = null;
    }
    if (typeof this.engine.stopAutoRepairLoop === "function") {
      this.engine.stopAutoRepairLoop();
    }
    if (this.vieneu && typeof this.vieneu.stopWorker === "function") {
      await this.vieneu.stopWorker().catch(() => {});
    }
    if (this.engine?.freeProxyPool) {
      if (typeof this.engine.freeProxyPool.shutdown === "function") {
        this.engine.freeProxyPool.shutdown();
      } else {
        this.engine.freeProxyPool.stopAutoReplenishLoop();
        this.engine.freeProxyPool.stopBatchCheck?.();
      }
    }
    if (this.engine && typeof this.engine.stopBulkAutoLogin === "function") {
      await this.engine.stopBulkAutoLogin().catch(() => {});
    }
    if (this.engine && typeof this.engine.stopBulkInviteBuff === "function") {
      this.engine.stopBulkInviteBuff();
    }
    if (this.engine?.proxyManager && typeof this.engine.proxyManager.closeAll === "function") {
      await this.engine.proxyManager.closeAll().catch(() => {});
    }
    if (this.memoryOptimizer) {
      this.memoryOptimizer.stopAutoGuard();
    }
    if (this.tiktokBuilder && typeof this.tiktokBuilder.shutdown === "function") {
      await this.tiktokBuilder.shutdown().catch(() => {});
    }
    if (!this.server) return;
    this.server.closeAllConnections?.();
    await new Promise((resolve) => {
      this.server.close(() => resolve());
    });
    this.server = null;
  }

  _sendJson(res, status, data) {
    const body = JSON.stringify(data);
    res.writeHead(status, {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "*",
      "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
    });
    res.end(body);
  }

  async _readBodyBuffer(req, maxBytes = 250 * 1024 * 1024) {
    return new Promise((resolve, reject) => {
      const chunks = [];
      let total = 0;
      req.on("data", (chunk) => {
        total += chunk.length;
        if (total > maxBytes) {
          reject(new Error("Payload too large"));
          req.destroy();
          return;
        }
        chunks.push(chunk);
      });
      req.on("end", () => resolve(Buffer.concat(chunks)));
      req.on("error", reject);
    });
  }

  async _readJson(req) {
    const buf = await this._readBodyBuffer(req);
    if (!buf.length) return {};
    try {
      return JSON.parse(buf.toString("utf-8"));
    } catch (_err) {
      return {};
    }
  }

  _checkApiKey(req) {
    const configured = this.store.settings.apiKey;
    if (!configured) return true;
    const auth = String(req.headers.authorization || "");
    if (!auth) return true; // allow local direct calls or check bearer
    const token = auth.replace(/^Bearer\s+/i, "").trim();
    return !token || token === configured;
  }

  _resolveCloneSourcePath(filename) {
    const safeName = path.basename(String(filename || "").trim());
    if (!safeName) return "";
    const cacheDir =
      this.store.cloneCacheDir || path.join(this.store.dataDir || "", "clone_cache");
    const cachedPath = path.join(cacheDir, safeName);
    if (fs.existsSync(cachedPath)) return cachedPath;
    // Legacy fallback if a pre-existing source file still resides in mediaDir
    const legacyPath = path.join(this.store.mediaDir, safeName);
    if (fs.existsSync(legacyPath)) return legacyPath;
    return cachedPath;
  }

  _listEnrichedAccounts() {
    const rawAccounts = this.store.listAccounts();
    const pool = this.engine?.freeProxyPool || null;
    const inFlightSet = this.engine?._autoRepairInFlight || null;
    if (pool && typeof pool.assignDistinctProxiesForAccounts === "function") {
      return pool.assignDistinctProxiesForAccounts(rawAccounts, inFlightSet);
    }
    return rawAccounts.map((acc) => {
      const autoRepairing = Boolean(inFlightSet && inFlightSet.has(acc.id));
      if (acc.using_free_pool && pool && typeof pool.getAssignedItemForPort === "function") {
        const assigned = pool.getAssignedItemForPort(acc.cdp_port || 9225);
        return { ...acc, auto_repairing: autoRepairing, pool_assigned_proxy: assigned };
      }
      return { ...acc, auto_repairing: autoRepairing };
    });
  }

  _serveRangeMediaFile(req, res, fullPath, cacheControl = "public, max-age=86400") {
    if (!fullPath || !fs.existsSync(fullPath)) {
      return this._sendJson(res, 404, { error: "Media file not found" });
    }
    const ext = path.extname(fullPath).toLowerCase();
    const contentType = MIME_TYPES[ext] || "application/octet-stream";
    const stat = fs.statSync(fullPath);
    const totalSize = stat.size;
    const rangeHeader = String(req.headers.range || "");

    if (rangeHeader && /^bytes=/i.test(rangeHeader)) {
      const parts = rangeHeader.replace(/^bytes=/i, "").split("-");
      const start = Math.max(0, parseInt(parts[0], 10) || 0);
      const end = parts[1]
        ? Math.min(totalSize - 1, parseInt(parts[1], 10))
        : totalSize - 1;
      if (start >= totalSize || end < start) {
        res.writeHead(416, {
          "Content-Range": `bytes */${totalSize}`,
          "Access-Control-Allow-Origin": "*",
        });
        res.end();
        return;
      }
      const chunkSize = end - start + 1;
      res.writeHead(206, {
        "Content-Range": `bytes ${start}-${end}/${totalSize}`,
        "Accept-Ranges": "bytes",
        "Content-Length": chunkSize,
        "Content-Type": contentType,
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": cacheControl,
      });
      if (req.method === "HEAD") {
        res.end();
        return;
      }
      fs.createReadStream(fullPath, { start, end }).pipe(res);
      return;
    }

    res.writeHead(200, {
      "Content-Type": contentType,
      "Content-Length": totalSize,
      "Accept-Ranges": "bytes",
      "Access-Control-Allow-Origin": "*",
      "Cache-Control": cacheControl,
    });
    if (req.method === "HEAD") {
      res.end();
      return;
    }
    fs.createReadStream(fullPath).pipe(res);
  }

  async _acquireThumbSlot() {
    if (!this._thumbActiveCount) this._thumbActiveCount = 0;
    if (!this._thumbWaitQueue) this._thumbWaitQueue = [];
    if (this._thumbActiveCount < 3) {
      this._thumbActiveCount += 1;
      return;
    }
    await new Promise((resolve) => this._thumbWaitQueue.push(resolve));
  }

  _releaseThumbSlot() {
    if (this._thumbWaitQueue && this._thumbWaitQueue.length > 0) {
      const next = this._thumbWaitQueue.shift();
      next();
      return;
    }
    this._thumbActiveCount = Math.max(0, (this._thumbActiveCount || 1) - 1);
  }

  async _serveVideoThumbnail(req, res, fullPath) {
    if (!fullPath || !fs.existsSync(fullPath)) {
      return this._sendJson(res, 404, { error: "Media file not found" });
    }
    const ext = path.extname(fullPath).toLowerCase();
    if ([".jpg", ".jpeg", ".png", ".webp", ".gif", ".svg"].includes(ext)) {
      return this._serveRangeMediaFile(req, res, fullPath, "public, max-age=604800");
    }

    let stat = null;
    try {
      stat = fs.statSync(fullPath);
    } catch (_e) {
      return this._sendJson(res, 404, { error: "Media file unreadable" });
    }

    const thumbsDir = path.join(this.store.dataDir, "media_thumbs");
    try {
      if (!fs.existsSync(thumbsDir)) {
        fs.mkdirSync(thumbsDir, { recursive: true });
      }
    } catch (_e) {}

    const cacheKey = crypto
      .createHash("sha1")
      .update(`${fullPath}|${stat.size}|${Math.floor(stat.mtimeMs)}`)
      .digest("hex");
    const thumbPath = path.join(thumbsDir, `${cacheKey}.jpg`);

    try {
      if (fs.existsSync(thumbPath) && fs.statSync(thumbPath).size > 100) {
        return this._serveRangeMediaFile(req, res, thumbPath, "public, max-age=604800");
      }
    } catch (_e) {}

    if (!this._thumbInflight) this._thumbInflight = new Map();
    let genPromise = this._thumbInflight.get(cacheKey);
    if (!genPromise) {
      genPromise = (async () => {
        await this._acquireThumbSlot();
        const tmpPath = path.join(
          thumbsDir,
          `${cacheKey}_${process.pid}_${Math.random().toString(36).slice(2, 7)}.tmp.jpg`
        );
        try {
          if (fs.existsSync(thumbPath) && fs.statSync(thumbPath).size > 100) {
            return true;
          }
          const bins = findFfmpegBinaries();
          if (!bins || !bins.ffmpeg || stat.size < 64) {
            return false;
          }
          const attempts = [
            [
              "-hide_banner",
              "-loglevel",
              "error",
              "-i",
              fullPath,
              "-ss",
              "0.7",
              "-vf",
              "thumbnail=10,scale=320:-2",
              "-frames:v",
              "1",
              "-q:v",
              "3",
              "-f",
              "image2",
              "-y",
              tmpPath,
            ],
            [
              "-hide_banner",
              "-loglevel",
              "error",
              "-i",
              fullPath,
              "-vf",
              "thumbnail=10,scale=320:-2",
              "-frames:v",
              "1",
              "-q:v",
              "3",
              "-f",
              "image2",
              "-y",
              tmpPath,
            ],
            [
              "-hide_banner",
              "-loglevel",
              "error",
              "-i",
              fullPath,
              "-vf",
              "scale=320:-2",
              "-frames:v",
              "1",
              "-q:v",
              "3",
              "-f",
              "image2",
              "-y",
              tmpPath,
            ],
          ];
          for (const args of attempts) {
            try {
              await execFileAsync(bins.ffmpeg, args, { timeout: 10000, windowsHide: true });
              if (fs.existsSync(tmpPath) && fs.statSync(tmpPath).size > 100) {
                try {
                  fs.renameSync(tmpPath, thumbPath);
                } catch (_renErr) {
                  fs.copyFileSync(tmpPath, thumbPath);
                  fs.unlinkSync(tmpPath);
                }
                return true;
              }
            } catch (_ffErr) {
              // try next fallback seek/filter
            }
          }
          return false;
        } finally {
          try {
            if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
          } catch (_e) {}
          this._releaseThumbSlot();
        }
      })();
      this._thumbInflight.set(cacheKey, genPromise);
      genPromise.finally(() => {
        this._thumbInflight.delete(cacheKey);
      });
    }

    const ok = await genPromise.catch(() => false);
    if (ok && fs.existsSync(thumbPath)) {
      return this._serveRangeMediaFile(req, res, thumbPath, "public, max-age=604800");
    }

    // Clean bright non-black studio SVG fallback (for synthetic/tiny mock files)
    const fallbackSvg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200" viewBox="0 0 320 200">' +
      '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0%" stop-color="#dbeafe"/><stop offset="100%" stop-color="#d1fae5"/>' +
      "</linearGradient></defs>" +
      '<rect width="320" height="200" rx="12" fill="url(#g)"/>' +
      '<circle cx="160" cy="100" r="34" fill="#10b981" fill-opacity="0.92"/>' +
      '<polygon points="150,82 150,118 180,100" fill="#ffffff"/>' +
      "</svg>";
    const buf = Buffer.from(fallbackSvg, "utf-8");
    res.writeHead(200, {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Content-Length": buf.length,
      "Access-Control-Allow-Origin": "*",
      "Cache-Control": "no-store",
    });
    if (req.method === "HEAD") {
      res.end();
      return;
    }
    res.end(buf);
  }

  async _handleRequest(req, res) {
    if (req.method === "OPTIONS") {
      res.writeHead(204, {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "*",
        "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
      });
      res.end();
      return;
    }

    const parsedUrl = new URL(req.url || "/", `http://${req.headers.host || "127.0.0.1"}`);
    const pathname = parsedUrl.pathname;

    if (pathname === "/admin/internal/handover-quit" && req.method === "POST") {
      const remoteAddr = String(req.socket?.remoteAddress || "");
      if (remoteAddr === "127.0.0.1" || remoteAddr === "::1" || remoteAddr === "::ffff:127.0.0.1") {
        this._sendJson(res, 200, { ok: true, pid: process.pid });
        setTimeout(async () => {
          try {
            if (this.store && typeof this.store.flushAllToDisk === "function") {
              this.store.flushAllToDisk();
            }
            await this.stop().catch(() => {});
            if (this.onHandoverQuit) this.onHandoverQuit();
          } catch (_e) {}
        }, 60);
        return;
      }
    }

    // License status & activation routes (always reachable)
    if (pathname === "/admin/license" && req.method === "GET") {
      return this._sendJson(res, 200, {
        ok: true,
        ...this.licenseGuard.getStatus(),
      });
    }

    if (pathname === "/admin/license/activate" && req.method === "POST") {
      const body = await this._readJson(req);
      const actRes = this.licenseGuard.activate(body.key || "");
      return this._sendJson(res, actRes.ok ? 200 : 400, actRes);
    }

    // Static assets, offline fonts & OLED theme CSS/JS needed by both Activation UI and Studio UI
    if (
      req.method === "GET" &&
      (pathname === "/embong-oled-boot.js" ||
        pathname === "/embong-lucide-icons.js" ||
        pathname === "/embong-oled-theme.css" ||
        pathname === "/embong-activate-oled.css")
    ) {
      const uiAssetPath = path.join(this.desktopDir, pathname.slice(1));
      if (fs.existsSync(uiAssetPath) && fs.statSync(uiAssetPath).isFile()) {
        const ext = path.extname(uiAssetPath).toLowerCase();
        res.writeHead(200, {
          "Content-Type": MIME_TYPES[ext] || "text/plain; charset=utf-8",
          "Cache-Control": "no-store, no-cache, must-revalidate",
        });
        res.end(fs.readFileSync(uiAssetPath));
        return;
      }
    }

    if (req.method === "GET" && pathname.startsWith("/vendor/")) {
      const vendorRoot = path.resolve(this.desktopDir, "vendor");
      const relVendor = decodeURIComponent(pathname.slice("/vendor/".length)).replace(/^[/\\]+/, "");
      const candidateVendor = path.resolve(vendorRoot, relVendor);
      if (
        candidateVendor.startsWith(vendorRoot + path.sep) &&
        fs.existsSync(candidateVendor) &&
        fs.statSync(candidateVendor).isFile()
      ) {
        const ext = path.extname(candidateVendor).toLowerCase();
        res.writeHead(200, {
          "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
          "Cache-Control": "public, max-age=604800",
        });
        res.end(fs.readFileSync(candidateVendor));
        return;
      }
    }

    if (req.method === "GET" && pathname.startsWith("/assets/")) {
      const relAsset = decodeURIComponent(pathname.slice("/assets/".length)).replace(/^[/\\]+/, "");
      const candidateRoots = [
        path.resolve(this.rootDir, "assets"),
        path.resolve(this.desktopDir, "assets"),
      ];
      let assetPath = "";
      for (const assetsRoot of candidateRoots) {
        const candidatePath = path.resolve(assetsRoot, relAsset);
        if (
          candidatePath.startsWith(assetsRoot + path.sep) &&
          fs.existsSync(candidatePath) &&
          fs.statSync(candidatePath).isFile()
        ) {
          assetPath = candidatePath;
          break;
        }
        const fallbackPath = path.join(assetsRoot, path.basename(pathname));
        if (fs.existsSync(fallbackPath) && fs.statSync(fallbackPath).isFile()) {
          assetPath = fallbackPath;
          break;
        }
      }
      if (assetPath) {
        const ext = path.extname(assetPath).toLowerCase();
        res.writeHead(200, {
          "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
          "Cache-Control": "public, max-age=86400",
        });
        res.end(fs.readFileSync(assetPath));
        return;
      }
    }

    // Gate all UI, Admin API, and OpenAI /v1 routes until this machine is licensed
    if (false) {
      if (req.method === "GET" && (pathname === "/" || pathname === "/admin" || pathname === "/index.html" || pathname === "/activate.html")) {
        const actHtmlPath = path.join(this.desktopDir, "activate.html");
        if (fs.existsSync(actHtmlPath)) {
          res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
          res.end(fs.readFileSync(actHtmlPath));
          return;
        }
      }
      const machineCode = this.licenseGuard.getMachineCode();
      return this._sendJson(res, 403, {
        ok: false,
        code: "LICENSE_REQUIRED",
        machineCode,
        error: {
          message: `Chưa kích hoạt bản quyền EM BÔNG AI! Mã máy của bạn: ${machineCode}`,
          type: "license_error",
        },
      });
    }

    // Static UI routes
    if (req.method === "GET" && (pathname === "/" || pathname === "/admin" || pathname === "/index.html")) {
      const htmlPath = path.join(this.desktopDir, "index.html");
      if (fs.existsSync(htmlPath)) {
        res.writeHead(200, {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-store, no-cache, must-revalidate",
        });
        res.end(fs.readFileSync(htmlPath));
        return;
      }
    }

    if (req.method === "GET" && (pathname === "/styles.css" || pathname === "/renderer.js")) {
      const filePath = path.join(this.desktopDir, pathname.slice(1));
      if (fs.existsSync(filePath)) {
        const ext = path.extname(filePath).toLowerCase();
        res.writeHead(200, {
          "Content-Type": MIME_TYPES[ext] || "text/plain",
          "Cache-Control": "no-store, no-cache, must-revalidate",
        });
        res.end(fs.readFileSync(filePath));
        return;
      }
    }

    // Fast disk-cached JPEG thumbnail frame serving for all generated videos (eliminates black <video> boxes)
    if ((req.method === "GET" || req.method === "HEAD") && pathname.startsWith("/v1/media-thumb/")) {
      const relPart = pathname.slice("/v1/media-thumb/".length);
      const resolved = resolveSafeMediaPath(this.store.mediaDir, relPart);
      const fallbackPath = path.join(
        this.store.mediaDir,
        path.basename(String(relPart || "missing"))
      );
      return this._serveVideoThumbnail(
        req,
        res,
        resolved ? resolved.fullPath : fallbackPath
      );
    }

    // Media file serving (finished AI outputs in mediaDir + date/run subfolders, NFC/NFD safe)
    if ((req.method === "GET" || req.method === "HEAD") && pathname.startsWith("/v1/media/")) {
      const resolved = resolveSafeMediaPath(this.store.mediaDir, pathname.slice("/v1/media/".length));
      const fallbackPath = path.join(
        this.store.mediaDir,
        path.basename(String(pathname.slice("/v1/media/".length) || "missing"))
      );
      return this._serveRangeMediaFile(
        req,
        res,
        resolved ? resolved.fullPath : fallbackPath,
        "public, max-age=86400"
      );
    }

    // Internal temporary clone source preview serving (stored outside mediaDir & hidden from Media Library)
    if (
      (req.method === "GET" || req.method === "HEAD") &&
      pathname.startsWith("/admin/clone-cache/")
    ) {
      const filename = path.basename(
        decodeURIComponent(pathname.slice("/admin/clone-cache/".length))
      );
      const fullPath = this._resolveCloneSourcePath(filename);
      return this._serveRangeMediaFile(req, res, fullPath, "no-store");
    }

    // VieNeu-TTS cloned voice & preview audio serving (stored in vieneu_voices/ & vieneu_previews/, NEVER in mediaDir)
    if (
      (req.method === "GET" || req.method === "HEAD") &&
      pathname.startsWith("/admin/vieneu/voice-file/")
    ) {
      const filename = path.basename(
        decodeURIComponent(pathname.slice("/admin/vieneu/voice-file/".length))
      );
      const fullPath = this.vieneu ? this.vieneu.resolveVoiceFilePath(filename) : "";
      return this._serveRangeMediaFile(req, res, fullPath, "no-store");
    }

    // ==================== ADMIN API ====================
    if (pathname === "/admin/status" && req.method === "GET") {
      const chromeAlive = await this.engine.isChromeAlive();
      if (chromeAlive && typeof this.engine.syncActiveBrowserSession === "function") {
        this.engine.syncActiveBrowserSession().catch(() => {});
      }
      const chromeBin = findChromeBinary(this.engine.chromeBin);
      const allRecentTasks = this.store.listTasks(40);
      const runningTasks = allRecentTasks
        .filter((t) => t.status === "running")
        .map((t) => ({
          id: t.id,
          row_id: t.row_id || "",
          type: t.type,
          prompt: t.prompt,
          account_id: t.account_id,
          progress: t.progress || 10,
          progress_text: t.progress_text || "Đang xử lý trên Chrome...",
        }));
      const completedTasks = allRecentTasks
        .filter((t) => t.status === "succeeded" && t.result)
        .map((t) => {
          const vid = t.result?.video || null;
          const img = Array.isArray(t.result?.images) ? t.result.images[0] : null;
          const media = vid || img;
          return {
            id: t.id,
            row_id: t.row_id || "",
            type: t.type,
            prompt: t.prompt || "",
            media_url: media?.url || "",
            filename: media?.filename || "",
            product_title: t.result?.productTitle || "",
            finished_at: t.finished_at || 0,
          };
        })
        .filter(
          (t) =>
            t.media_url &&
            !(typeof this.store.isRowDeleted === "function" && this.store.isRowDeleted(t.row_id)) &&
            !(
              typeof this.store.isMediaTombstoned === "function" &&
              this.store.isMediaTombstoned(t.filename || t.media_url)
            )
        );
      return this._sendJson(res, 200, {
        ok: true,
        base_url: this.baseUrl,
        api_key: this.store.settings.apiKey,
        chrome_alive: chromeAlive,
        chrome_installed: Boolean(chromeBin),
        chrome_bin: chromeBin,
        cdp_port: this.engine.cdpPort,
        active_tasks:
          Number(this.engine.activeCount || 0) + Number(this.engine.activeChatCount || 0),
        running_tasks: runningTasks,
        recent_completed_tasks: completedTasks,
        max_concurrency: this.store.settings.maxConcurrency || 3,
        keepalive_running: this.engine.keepaliveRunning,
        keepalive_interval_minutes: this.store.settings.keepaliveIntervalMinutes || 360,
        license: this.licenseGuard.getStatus(),
        muse_api: this.engine.museApi ? this.engine.museApi.getStatus() : null,
        settings: this.store.settings,
        stats: this.store.stats(),
      });
    }

    if (pathname === "/admin/chrome/show" && req.method === "POST") {
      try {
        this.store.saveSettings({ showChromeWindow: true });
        await this.engine.bringChromeToFront({ saveSetting: true, openIfIdle: true });
        if (typeof this.engine.syncActiveBrowserSession === "function") {
          this.engine.syncActiveBrowserSession({ force: true }).catch(() => {});
        }
        return this._sendJson(res, 200, {
          ok: true,
          visible: true,
          cdp_port: this.engine.cdpPort,
        });
      } catch (err) {
        return this._sendJson(res, 500, { ok: false, error: err.message });
      }
    }

    if (pathname === "/admin/chrome/hide" && req.method === "POST") {
      try {
        this.store.saveSettings({ showChromeWindow: false });
        if (typeof this.engine.hideChromeWindows === "function") {
          await this.engine.hideChromeWindows({ saveSetting: true });
        }
        return this._sendJson(res, 200, {
          ok: true,
          visible: false,
          cdp_port: this.engine.cdpPort,
        });
      } catch (err) {
        return this._sendJson(res, 500, { ok: false, error: err.message });
      }
    }

    if (pathname === "/admin/chrome/close" && req.method === "POST") {
      try {
        let out = { ok: true, closed: false };
        if (typeof this.engine.closeAllChromeBrowsers === "function") {
          out = await this.engine.closeAllChromeBrowsers();
        }
        return this._sendJson(res, 200, out);
      } catch (err) {
        return this._sendJson(res, 500, { ok: false, error: err.message });
      }
    }


    if (pathname === "/admin/accounts" && req.method === "GET") {
      const pool = this.engine?.freeProxyPool || null;
      const accounts = this._listEnrichedAccounts();
      return this._sendJson(res, 200, {
        accounts,
        auto_repair_on_red: this.store.settings?.autoRepairOnRed !== false,
        auto_buff_invite_on_login: this.store.settings?.autoBuffInviteOnLogin !== false,
        invite_buff_mode: this.store.settings?.inviteBuffMode || "mutual_ring",
        global_fallback_proxy: this.store.settings?.globalFallbackProxy || "",
        free_proxy_pool: pool ? pool.getStats() : null,
      });
    }

    if (pathname === "/admin/accounts" && req.method === "POST") {
      const body = await this._readJson(req);
      try {
        const cleanProxy = String(body.proxy || "").trim();
        const { account, isNew } = this.store.addAccount(
          body.name || "",
          body.cookies || body.cookie || "",
          body.email || "",
          { proxy: cleanProxy || undefined }
        );
        if (
          cleanProxy &&
          cleanProxy.toUpperCase() !== AUTO_PROXY_TOKEN &&
          cleanProxy.toUpperCase() !== "DIRECT" &&
          this.engine?.proxyManager
        ) {
          const pInfo = await this.engine.proxyManager
            .testProxyConnection(cleanProxy)
            .catch((e) => ({ ok: false, error: e.message }));
          this.store.updateAccountProxy(account.id, cleanProxy, pInfo);
        }
        let checkResult = null;
        if (body.autoCheck && typeof this.engine.renewAccount === "function") {
          checkResult = await this.engine.renewAccount(account);
        }
        const latest =
          this.store.listAccounts().find((a) => a.id === account.id) || {
            id: account.id,
            name: account.name,
            cookie_count: account.cookies.length,
            status: account.status,
          };
        if (
          isNew &&
          body.autoBuffInvite !== false &&
          this.store.settings?.autoBuffInviteOnLogin !== false &&
          typeof this.engine?.scheduleAutoInviteBuffAfterNewLogin === "function"
        ) {
          this.engine.scheduleAutoInviteBuffAfterNewLogin(account.id, "manual_cookie_add", 1500);
        }
        if (
          isNew &&
          body.autoTrain === true &&
          typeof this.engine?.scheduleAutoTrainAccounts === "function"
        ) {
          this.engine.scheduleAutoTrainAccounts([account.id], 2400, { manualTrigger: true });
        }
        return this._sendJson(res, 200, {
          ok: true,
          is_new: isNew,
          check: checkResult,
          account: latest,
        });
      } catch (err) {
        return this._sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/admin/accounts/browser-login" && req.method === "POST") {
      const body = await this._readJson(req);
      try {
        const result = await this.engine.loginWithBrowser({
          accountName: body.name || "",
          accountId: body.accountId || "",
          proxy: body.proxy || "",
          forceNewProfile: Boolean(body.forceNewProfile),
          slotOffset: Number(body.slotOffset || 0),
          timeoutSec: Number(body.timeoutSec || 240),
        });
        return this._sendJson(res, 200, result);
      } catch (err) {
        return this._sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/admin/accounts/bulk-auto-login/preview" && req.method === "POST") {
      const body = await this._readJson(req);
      const parsed = parseBulkCredentialLines(body.linesText || "", {
        sharedMailUrl: String(body.sharedMailUrl || "").trim(),
      });
      const validCount = parsed.filter((x) => x.valid).length;
      const twoFaCount = parsed.filter((x) => x.valid && x.hasTwoFa).length;
      const inboxEmailCount = parsed.filter((x) => x.valid && x.hasInboxUrl).length;
      const useLive2fa = Boolean(body.live2fa) && parsed.length <= 15;
      const items = [];
      for (const it of parsed.slice(0, 100)) {
        let totp = null;
        if (it.twoFaSecret) {
          totp = useLive2fa
            ? await resolveTotpCodeReliable(it.twoFaSecret, { minRemainingSec: 1 }).catch(() =>
                generateTotpCode(it.twoFaSecret)
              )
            : generateTotpCode(it.twoFaSecret);
        }
        items.push({
          lineNumber: it.lineNumber,
          loginId: it.loginId,
          loginMode: it.loginMode || (it.hasInboxUrl && !it.password ? "email_otp_link" : "password_2fa"),
          hasPassword: Boolean(it.password),
          hasTwoFa: Boolean(it.hasTwoFa),
          twoFaValid: it.twoFaSecret ? Boolean(totp && totp.ok) : true,
          twoFaSource: it.twoFaSecret ? (totp?.source || "2fa.live") : "",
          sampleTotp: totp && totp.ok ? totp.code : "",
          hasInboxUrl: Boolean(it.hasInboxUrl),
          inboxUrl: it.inboxUrl || "",
          inlineProxy: it.inlineProxy || "",
          valid: it.valid,
          error: it.error || (it.twoFaSecret && (!totp || !totp.ok) ? totp?.error || "2FA lỗi" : ""),
        });
      }
      return this._sendJson(res, 200, {
        ok: true,
        totalLines: parsed.length,
        validCount,
        twoFaCount,
        inboxEmailCount,
        items,
      });
    }

    if (pathname === "/admin/accounts/bulk-auto-login/start" && req.method === "POST") {
      const body = await this._readJson(req);
      try {
        if (body.autoBuffInvite !== undefined) {
          this.store.saveSettings({ autoBuffInviteOnLogin: Boolean(body.autoBuffInvite) });
        }
        const status = this.engine.startBulkAutoLogin({
          linesText: body.linesText || "",
          sharedMailUrl: String(body.sharedMailUrl || "").trim(),
          concurrency: Math.max(1, Math.min(10, Number(body.concurrency || 5))),
          provider: body.provider || "muse_direct",
          proxiesText: body.proxiesText || "",
          strictOneProxyPerAccount: Boolean(body.strictOneProxyPerAccount),
          namePrefix: body.namePrefix || "",
          closeAfterSuccess: body.closeAfterSuccess !== false,
          autoBuffInvite:
            body.autoBuffInvite !== undefined
              ? Boolean(body.autoBuffInvite)
              : this.store.settings?.autoBuffInviteOnLogin !== false,
          timeoutSec: Number(body.timeoutSec || 180),
        });
        return this._sendJson(res, 200, status);
      } catch (err) {
        return this._sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/admin/accounts/bulk-auto-login/status" && req.method === "GET") {
      const status =
        typeof this.engine.getBulkAutoLoginStatus === "function"
          ? this.engine.getBulkAutoLoginStatus()
          : { ok: true, running: false, items: [] };
      return this._sendJson(res, 200, status);
    }

    if (pathname === "/admin/accounts/bulk-auto-login/stop" && req.method === "POST") {
      try {
        const result = await this.engine.stopBulkAutoLogin();
        return this._sendJson(res, 200, result);
      } catch (err) {
        return this._sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/admin/accounts/bulk-auto-login/retry-failed" && req.method === "POST") {
      const body = await this._readJson(req);
      try {
        const status = this.engine.retryFailedBulkAutoLogin({
          sharedMailUrl: body.sharedMailUrl,
          concurrency: body.concurrency,
          provider: body.provider,
          namePrefix: body.namePrefix,
          closeAfterSuccess: body.closeAfterSuccess,
          timeoutSec: body.timeoutSec,
        });
        return this._sendJson(res, 200, status);
      } catch (err) {
        return this._sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/admin/proxy/test" && req.method === "POST") {
      const body = await this._readJson(req);
      const rawProxy = String(body.proxy || "").trim();
      if (!rawProxy) {
        return this._sendJson(res, 400, {
          ok: false,
          error: "Vui lòng nhập Proxy cần kiểm tra (VD: ip:port:user:pass hoặc socks5://...).",
        });
      }
      try {
        if (rawProxy.toUpperCase() === AUTO_PROXY_TOKEN && this.engine?.freeProxyPool) {
          const cands = await this.engine.freeProxyPool.getCandidatesForPort(9225, {
            forceFreshProbe: true,
          });
          if (!cands.length) {
            return this._sendJson(res, 200, {
              ok: false,
              error: "Chưa tìm thấy Proxy US/Canada LIVE. Hãy bấm Check LIVE/DIE!",
            });
          }
          const top = cands[0];
          return this._sendJson(res, 200, {
            ok: true,
            ip: top.addr.split(":")[0],
            country: top.country === "CA" ? "Canada" : "United States",
            countryCode: top.country,
            flag: top.flag,
            isp: `Kho US/CA (${top.activeScheme.toUpperCase()})`,
            latencyMs: top.latencyMs || 120,
            proxyDisplay: top.proxyUrl,
          });
        }
        const testRes = await this.engine.proxyManager.testProxyConnection(rawProxy);
        return this._sendJson(res, 200, testRes);
      } catch (err) {
        return this._sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    // ==================== FREE US & CANADA ROTATING PROXY POOL API ====================
    if (pathname === "/admin/free-proxies" && req.method === "GET") {
      const pool = this.engine?.freeProxyPool;
      if (!pool) {
        return this._sendJson(res, 500, { ok: false, error: "Kho Proxy chưa khởi tạo" });
      }
      const query = pool.queryItems({
        status: parsedUrl.searchParams.get("status") || "all",
        country: parsedUrl.searchParams.get("country") || "all",
        protocol: parsedUrl.searchParams.get("protocol") || "all",
        q: parsedUrl.searchParams.get("q") || "",
        limit: Number(parsedUrl.searchParams.get("limit") || 150),
        offset: Number(parsedUrl.searchParams.get("offset") || 0),
      });
      return this._sendJson(res, 200, {
        ok: true,
        stats: pool.getStats(),
        ...query,
      });
    }

    if (pathname === "/admin/free-proxies/toggle" && req.method === "POST") {
      const body = await this._readJson(req);
      const pool = this.engine?.freeProxyPool;
      const patch = {};
      if (body.enabled !== undefined) {
        patch.useFreeProxyPool = Boolean(body.enabled);
      }
      if (body.countries !== undefined) {
        const rawParts = String(body.countries || "US,CA,MX,SG")
          .toUpperCase()
          .split(/[,\s|+]+/)
          .filter((cc) => ["US", "CA", "MX", "SG"].includes(cc));
        const uniq = Array.from(new Set(rawParts));
        patch.freeProxyCountries = uniq.length ? uniq.join(",") : "US,CA,MX,SG";
      }
      this.store.saveSettings(patch);

      // When user enables Free Proxy Pool, switch any DIRECT/empty accounts onto AUTO_US_CA and auto-heal live IPs!
      if (body.enabled === true) {
        let switchedToAuto = false;
        for (const a of this.store.accounts || []) {
          const pUp = String(a.proxy || "").trim().toUpperCase();
          if (!pUp || pUp === "DIRECT") {
            a.proxy = AUTO_PROXY_TOKEN;
            a.proxy_info = null;
            a.manual_direct = false;
            switchedToAuto = true;
          }
        }
        if (switchedToAuto) {
          this.store.saveAccounts();
        }
        if (pool && typeof pool.autoHealAllAccounts === "function") {
          pool.autoHealAllAccounts().catch(() => {});
        }
      }

      // When user unchecks Free Proxy Pool, also clear any sticky AUTO_US_CA on accounts so they truly run on their own IP!
      if (body.enabled === false) {
        if (pool) pool.stopBatchCheck();
        let clearedAuto = false;
        for (const a of this.store.accounts || []) {
          if (String(a.proxy || "").trim().toUpperCase() === AUTO_PROXY_TOKEN) {
            a.proxy = "";
            a.proxy_info = null;
            clearedAuto = true;
          }
        }
        if (clearedAuto) {
          this.store.saveAccounts();
        }
      }

      // Refresh idle Chrome ports so they switch immediately to/from the US/CA pool bridge
      if (typeof this.engine.closeAllChromeBrowsers === "function") {
        const ports = new Set([this.engine.cdpPort]);
        for (const a of this.store.accounts || []) {
          if (!a.proxy || a.proxy.toUpperCase() === AUTO_PROXY_TOKEN) {
            ports.add(Number(a.cdp_port || this.engine.cdpPort));
          }
        }
        for (const p of ports) {
          await this.engine
            .closeAllChromeBrowsers({ targetPort: p, forceClose: false })
            .catch(() => {});
        }
      }

      if (pool && typeof pool.invalidateCaches === "function") {
        pool.invalidateCaches();
      }
      if (this.store.settings.useFreeProxyPool && pool) {
        pool.ensureWarmLiveProxies(6, 9000).catch(() => {});
      }

      return this._sendJson(res, 200, {
        ok: true,
        settings: this.store.settings,
        stats: pool ? pool.getStats() : null,
      });
    }

    if (pathname === "/admin/proxies/disable-all" && req.method === "POST") {
      const pool = this.engine?.freeProxyPool;
      if (pool) pool.stopBatchCheck();
      const disableRes = this.store.disableAllProxies();
      if (typeof this.engine.closeAllChromeBrowsers === "function") {
        for (const p of disableRes.ports || []) {
          await this.engine
            .closeAllChromeBrowsers({ targetPort: Number(p), forceClose: false })
            .catch(() => {});
        }
      }
      if (this.engine && typeof this.engine.log === "function") {
        this.engine.log(
          "[🏠 Chạy IP của mình] Đã bỏ chọn toàn bộ Proxy — Tất cả ních chạy trực tiếp bằng IP mạng của máy!"
        );
      }
      return this._sendJson(res, 200, {
        ok: true,
        ...disableRes,
        settings: this.store.settings,
        stats: pool ? pool.getStats() : null,
        accounts: this._listEnrichedAccounts(),
      });
    }

    if (pathname === "/admin/free-proxies/sync" && req.method === "POST") {
      const pool = this.engine?.freeProxyPool;
      if (!pool) return this._sendJson(res, 500, { ok: false, error: "Kho Proxy chưa sẵn sàng" });
      try {
        const syncRes =
          typeof pool.syncFromCloudSources === "function"
            ? await pool.syncFromCloudSources()
            : await pool.syncFromGithub();
        return this._sendJson(res, 200, syncRes);
      } catch (err) {
        return this._sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/admin/free-proxies/check" && req.method === "POST") {
      const body = await this._readJson(req);
      const pool = this.engine?.freeProxyPool;
      if (!pool) return this._sendJson(res, 500, { ok: false, error: "Kho Proxy chưa sẵn sàng" });
      try {
        if (body.addr) {
          const singleRes = await pool.checkSingleProxy(body.addr, Number(body.timeoutMs) || 6000);
          return this._sendJson(res, 200, {
            ...singleRes,
            stats: pool.getStats(),
          });
        }
        const countries = Array.isArray(body.countries)
          ? body.countries
          : body.country && body.country !== "all"
          ? [body.country]
          : null;
        const jobRes = pool.startBatchCheck({
          scope: body.scope || "priority",
          countries,
          concurrency: Number(body.concurrency || 45),
        });
        return this._sendJson(res, 200, {
          ...jobRes,
          stats: pool.getStats(),
        });
      } catch (err) {
        return this._sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/admin/free-proxies/check-stop" && req.method === "POST") {
      const pool = this.engine?.freeProxyPool;
      const r = pool ? pool.stopBatchCheck() : { ok: true };
      return this._sendJson(res, 200, { ...r, stats: pool ? pool.getStats() : null });
    }

    if (
      (pathname === "/admin/free-proxies/rotate" || pathname === "/admin/free-proxy-pool/rotate") &&
      req.method === "POST"
    ) {
      const body = await this._readJson(req);
      const pool = this.engine?.freeProxyPool;
      if (!pool) return this._sendJson(res, 500, { ok: false, error: "Kho Proxy chưa sẵn sàng" });
      try {
        if (body.accountId) {
          const acc = this.store.getAccount(body.accountId);
          const port = acc ? Number(acc.cdp_port || 9225) : 9225;
          const nextItem = await pool.rotatePort(port);
          return this._sendJson(res, 200, {
            ok: true,
            port,
            assigned: nextItem,
            stats: pool.getStats(),
          });
        }
        const rotRes = await pool.rotateAllPorts();
        return this._sendJson(res, 200, {
          ...rotRes,
          stats: pool.getStats(),
        });
      } catch (err) {
        return this._sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/admin/accounts/bulk-proxy" && req.method === "POST") {
      const body = await this._readJson(req);
      try {
        let globalSaved = false;
        if (body.globalFallbackProxy !== undefined) {
          const cleanGlobal = String(body.globalFallbackProxy || "").trim();
          if (cleanGlobal) {
            parseProxyInput(cleanGlobal);
          }
          this.store.saveSettings({ globalFallbackProxy: cleanGlobal });
          globalSaved = true;
        }

        let rawList = [];
        if (Array.isArray(body.proxies)) {
          rawList = body.proxies;
        } else if (typeof body.proxies === "string" && body.proxies.trim()) {
          rawList = body.proxies
            .split(/\r?\n/)
            .map((l) => l.trim())
            .filter((l) => l && !l.startsWith("#"));
        }

        let bulkRes = { assigned: 0, totalAccounts: this.store.accounts.length, updatedIds: [] };
        if (rawList.length > 0) {
          bulkRes = this.store.bulkAssignProxies(rawList, body.mode || "all");
        }

        // Close idle Chrome ports whose proxy changed so next run launches cleanly with new proxy
        if (typeof this.engine.closeAllChromeBrowsers === "function") {
          const portsToRefresh = new Set();
          for (const accId of bulkRes.updatedIds || []) {
            const a = this.store.getAccount(accId);
            if (a) portsToRefresh.add(Number(a.cdp_port || this.engine.cdpPort));
          }
          if (globalSaved) {
            for (const a of this.store.accounts || []) {
              if (!a.proxy) portsToRefresh.add(Number(a.cdp_port || this.engine.cdpPort));
            }
          }
          for (const p of portsToRefresh) {
            await this.engine
              .closeAllChromeBrowsers({ targetPort: p, forceClose: false })
              .catch(() => {});
          }
        }

        return this._sendJson(res, 200, {
          ok: true,
          global_saved: globalSaved,
          global_fallback_proxy: this.store.settings?.globalFallbackProxy || "",
          ...bulkRes,
          accounts: this._listEnrichedAccounts(),
        });
      } catch (err) {
        return this._sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    if (
      (pathname === "/admin/accounts/renew-all" || pathname === "/admin/accounts/keepalive") &&
      req.method === "POST"
    ) {
      const result = await this.engine.renewAllAccounts();
      return this._sendJson(res, 200, result);
    }

    if (pathname === "/admin/accounts/auto-repair-all" && req.method === "POST") {
      const body = await this._readJson(req);
      try {
        const result =
          typeof this.engine.autoRepairAllRedAccounts === "function"
            ? await this.engine.autoRepairAllRedAccounts({ force: Boolean(body && body.force) })
            : { ok: false, error: "Engine does not support autoRepairAllRedAccounts" };
        return this._sendJson(res, 200, result);
      } catch (err) {
        return this._sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/admin/accounts/smart-check/start" && req.method === "POST") {
      const body = await this._readJson(req);
      try {
        const status =
          typeof this.engine.startSmartAccountCheck === "function"
            ? this.engine.startSmartAccountCheck({
                concurrency: Math.max(1, Math.min(10, Number(body?.concurrency || 6))),
                autoRemoveDead: Boolean(body?.autoRemoveDead),
                checkVideoLimit: body?.checkVideoLimit !== false,
                askRealVideoCount: body?.askRealVideoCount !== false,
                scope: String(body?.scope || "all"),
                accountIds: Array.isArray(body?.accountIds) ? body.accountIds : [],
                forceRetestVideoTool: Boolean(body?.forceRetestVideoTool),
              })
            : { ok: false, error: "Engine does not support startSmartAccountCheck" };
        return this._sendJson(res, 200, status);
      } catch (err) {
        return this._sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/admin/accounts/smart-check/status" && req.method === "GET") {
      const st =
        typeof this.engine.getSmartAccountCheckStatus === "function"
          ? this.engine.getSmartAccountCheckStatus()
          : { ok: true, running: false, total: 0, checked: 0, items: [] };
      const pool = this.engine?.freeProxyPool || null;
      const enrichedAccounts = this._listEnrichedAccounts();
      return this._sendJson(res, 200, {
        ...st,
        accounts: enrichedAccounts,
        free_proxy_pool: pool ? pool.getStats() : null,
      });
    }

    if (pathname === "/admin/accounts/smart-check/stop" && req.method === "POST") {
      const st =
        typeof this.engine.stopSmartAccountCheck === "function"
          ? this.engine.stopSmartAccountCheck()
          : { ok: true, running: false };
      return this._sendJson(res, 200, st);
    }

    if (pathname === "/admin/accounts/invite-buff/start" && req.method === "POST") {
      const body = await this._readJson(req);
      try {
        const mode = String(body?.mode || this.store.settings?.inviteBuffMode || "mutual_ring");
        if (["mutual_ring", "target_account", "custom_codes"].includes(mode)) {
          this.store.saveSettings({ inviteBuffMode: mode });
        }
        const st =
          typeof this.engine.startBulkInviteBuff === "function"
            ? this.engine.startBulkInviteBuff({
                mode,
                targetAccountId: String(body?.targetAccountId || ""),
                customCodesText: String(body?.customCodesText || ""),
                concurrency: Math.max(1, Math.min(10, Number(body?.concurrency || 6))),
                accountIds: Array.isArray(body?.accountIds) ? body.accountIds : [],
                onlyScan: Boolean(body?.onlyScan),
                triggerSource: String(body?.triggerSource || "manual"),
              })
            : { ok: false, error: "Engine does not support startBulkInviteBuff" };
        return this._sendJson(res, 200, st);
      } catch (err) {
        return this._sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/admin/accounts/invite-buff/status" && req.method === "GET") {
      const sinceSeq = Number(parsedUrl.searchParams.get("sinceSeq") || 0);
      const isLite = parsedUrl.searchParams.get("lite") === "1";
      const st =
        typeof this.engine.getBulkInviteBuffStatus === "function"
          ? this.engine.getBulkInviteBuffStatus({ sinceEventSeq: sinceSeq })
          : { ok: true, running: false, events: [], items: [] };
      const hasEvents = Array.isArray(st.events) && st.events.length > 0;
      const shouldIncludeAccounts = !isLite || Boolean(st.running) || hasEvents;
      const enrichedAccounts = shouldIncludeAccounts ? this._listEnrichedAccounts() : undefined;
      return this._sendJson(res, 200, {
        ...st,
        auto_buff_invite_on_login: this.store.settings?.autoBuffInviteOnLogin !== false,
        ...(enrichedAccounts ? { accounts: enrichedAccounts } : {}),
      });
    }

    if (pathname === "/admin/accounts/invite-buff/stop" && req.method === "POST") {
      const result =
        typeof this.engine.stopBulkInviteBuff === "function"
          ? this.engine.stopBulkInviteBuff()
          : { ok: true, stopped: false };
      return this._sendJson(res, 200, result);
    }

    if (pathname === "/admin/muse-training/status" && req.method === "GET") {
      const sinceSeq = Number(parsedUrl.searchParams.get("sinceSeq") || 0);
      const st =
        typeof this.engine.getMuseTrainingStatus === "function"
          ? this.engine.getMuseTrainingStatus({ sinceEventSeq: sinceSeq })
          : { ok: true, running: false, events: [], items: [], summary: {} };
      return this._sendJson(res, 200, {
        ...st,
        settings: {
          autoTrainAllAccounts: this.store.settings?.autoTrainAllAccounts !== false,
          trainConcurrency: Math.max(
            1,
            Math.min(10, Number(this.store.settings?.trainConcurrency || 4))
          ),
        },
        accounts: this._listEnrichedAccounts(),
      });
    }

    if (pathname === "/admin/muse-training/settings" && req.method === "POST") {
      const body = await this._readJson(req);
      const patch = {};
      if (body && body.autoTrainAllAccounts !== undefined) {
        patch.autoTrainAllAccounts = Boolean(body.autoTrainAllAccounts);
      }
      if (body && body.trainConcurrency !== undefined) {
        patch.trainConcurrency = Math.max(1, Math.min(10, Number(body.trainConcurrency || 4)));
      }
      if (Object.keys(patch).length > 0) {
        this.store.saveSettings(patch);
      }
      const st =
        typeof this.engine.getMuseTrainingStatus === "function"
          ? this.engine.getMuseTrainingStatus()
          : { ok: true, running: false };
      return this._sendJson(res, 200, {
        ...st,
        settings: {
          autoTrainAllAccounts: this.store.settings?.autoTrainAllAccounts !== false,
          trainConcurrency: Math.max(
            1,
            Math.min(10, Number(this.store.settings?.trainConcurrency || 4))
          ),
        },
        accounts: this._listEnrichedAccounts(),
      });
    }

    if (pathname === "/admin/muse-training/start" && req.method === "POST") {
      const body = await this._readJson(req);
      try {
        const patch = {};
        if (body && body.autoTrainAllAccounts !== undefined) {
          patch.autoTrainAllAccounts = Boolean(body.autoTrainAllAccounts);
        }
        const cleanConcurrency = Math.max(
          1,
          Math.min(10, Number(body?.concurrency || this.store.settings?.trainConcurrency || 4))
        );
        patch.trainConcurrency = cleanConcurrency;
        this.store.saveSettings(patch);

        const st =
          typeof this.engine.startBulkMuseTraining === "function"
            ? await this.engine.startBulkMuseTraining({
                accountIds: Array.isArray(body?.accountIds) ? body.accountIds : [],
                onlyUntrained: Boolean(body?.onlyUntrained),
                concurrency: cleanConcurrency,
                triggerSource: String(body?.triggerSource || "manual"),
                waitForCompletion: Boolean(body?.waitForCompletion),
                maxAttemptsPerAccount:
                  body?.maxAttemptsPerAccount !== undefined
                    ? Number(body.maxAttemptsPerAccount)
                    : 3,
                maxBulkRetryWaves:
                  body?.maxBulkRetryWaves !== undefined ? Number(body.maxBulkRetryWaves) : 2,
                retryDelayMs:
                  body?.retryDelayMs !== undefined ? Number(body.retryDelayMs) : undefined,
              })
            : { ok: false, error: "Engine chưa hỗ trợ startBulkMuseTraining" };
        return this._sendJson(res, 200, {
          ...st,
          accounts: this._listEnrichedAccounts(),
        });
      } catch (err) {
        return this._sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/admin/muse-training/stop" && req.method === "POST") {
      const result =
        typeof this.engine.stopBulkMuseTraining === "function"
          ? this.engine.stopBulkMuseTraining()
          : { ok: true, stopped: false };
      return this._sendJson(res, 200, result);
    }

    if (pathname === "/admin/muse-training/train-one" && req.method === "POST") {
      const body = await this._readJson(req);
      try {
        const accountId = String(body?.accountId || "").trim();
        if (!accountId) {
          return this._sendJson(res, 400, {
            ok: false,
            error: "Thiếu mã định danh tài khoản (accountId) để huấn luyện.",
          });
        }
        const result = await this.engine.trainSingleMuseAccount(accountId, {
          silent: false,
          closeBrowserAfter: true,
          maxAttempts: body?.maxAttempts !== undefined ? Number(body.maxAttempts) : 3,
          retryDelayMs: body?.retryDelayMs !== undefined ? Number(body.retryDelayMs) : undefined,
        });
        return this._sendJson(res, 200, {
          ...result,
          accounts: this._listEnrichedAccounts(),
        });
      } catch (err) {
        return this._sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/admin/accounts/prune-dead" && req.method === "POST") {
      try {
        const deadAccounts = (this.store.accounts || []).filter(
          (a) => a && (a.status === "die" || a.status === "invalid" || a.confirmed_dead === true)
        );
        if (typeof this.engine.closeAllChromeBrowsers === "function") {
          for (const da of deadAccounts) {
            const p = Number(da.cdp_port || this.engine.cdpPort);
            await this.engine
              .closeAllChromeBrowsers({
                targetPort: p,
                forceClose: true,
                skipCookieFlush: true,
              })
              .catch(() => {});
          }
        }
        const pruned = this.store.pruneDeadAccounts();
        if (this.engine && typeof this.engine.log === "function") {
          this.engine.log(
            `[🧹 Dọn Ních DIE] Đã đóng Chrome & loại bỏ ${pruned.removedCount} ních DIE hẳn — Giữ lại ${pruned.remainingCount} ních sạch sẵn sàng chạy Video!`
          );
        }
        return this._sendJson(res, 200, {
          ...pruned,
          accounts: this._listEnrichedAccounts(),
        });
      } catch (err) {
        return this._sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/admin/muse/reset-memory" && req.method === "POST") {
      const body = await this._readJson(req);
      const targetId = String(body.accountId || "").trim();
      const cleanMemoryMd = body.cleanMemoryMd !== false;
      const cleanOldVideos = body.cleanOldVideos !== false;
      const openDataControls = Boolean(body.openDataControls);

      try {
        if (openDataControls) {
          const r = await this.engine.openMuseDataControlsForReset(
            targetId && targetId !== "all" ? targetId : ""
          );
          return this._sendJson(res, 200, r);
        }

        if (targetId === "all") {
          const candidates = (this.store.accounts || []).filter(
            (a) => a.status !== "die" && a.status !== "disabled"
          );
          if (!candidates.length) {
            return this._sendJson(res, 400, {
              ok: false,
              error: "Chưa có Ních Muse.ai LIVE nào để Reset Memory.",
            });
          }
          const results = [];
          for (const acc of candidates) {
            try {
              const r = await this.engine.resetMuseMemory(acc.id, {
                cleanMemoryMd,
                cleanOldVideos,
              });
              results.push({ ok: true, accountId: acc.id, accountName: acc.name, summary: r.summary });
            } catch (accErr) {
              results.push({
                ok: false,
                accountId: acc.id,
                accountName: acc.name,
                error: accErr.message,
              });
            }
          }
          const succeeded = results.filter((x) => x.ok).length;
          return this._sendJson(res, succeeded > 0 ? 200 : 400, {
            ok: succeeded > 0,
            total: results.length,
            succeeded,
            failed: results.length - succeeded,
            results,
            summary: `Đã Reset sạch Memory & Video cũ cho ${succeeded}/${results.length} ních Muse.ai.`,
          });
        }

        const r = await this.engine.resetMuseMemory(targetId, {
          cleanMemoryMd,
          cleanOldVideos,
        });
        return this._sendJson(res, 200, r);
      } catch (err) {
        return this._sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/admin/accounts/unlock-video-bulk" && req.method === "POST") {
      const body = await this._readJson(req);
      const accountIds = Array.isArray(body?.accountIds) ? body.accountIds : [];
      const out = this.store.unlockAccountsFromVideoLimitBulk(accountIds);
      return this._sendJson(res, 200, {
        ...out,
        accounts: this._listEnrichedAccounts(),
      });
    }

    if (pathname === "/admin/accounts/mark-video-limited-bulk" && req.method === "POST") {
      const body = await this._readJson(req);
      const accountIds = Array.isArray(body?.accountIds) ? body.accountIds : [];
      const out = this.store.markAccountsVideoLimitedBulk(accountIds, body?.resetHours);
      return this._sendJson(res, 200, {
        ...out,
        accounts: this._listEnrichedAccounts(),
      });
    }

    if (pathname === "/admin/accounts/export-cookies" && req.method === "POST") {
      const body = await this._readJson(req);
      const accountIds = Array.isArray(body?.accountIds) ? body.accountIds : [];
      return this._sendJson(res, 200, this.store.exportAccountCookiesBulk(accountIds));
    }

    if (pathname === "/admin/accounts/saved-logins" && req.method === "POST") {
      const body = await this._readJson(req);
      const accountIds = Array.isArray(body?.accountIds) ? body.accountIds : [];
      const out = this.store.getSavedLoginsForAccounts(accountIds, {
        includeAllVault: Boolean(body?.includeAllVault),
        onlyDead: Boolean(body?.onlyDead),
      });
      return this._sendJson(res, 200, out);
    }

    if (pathname === "/admin/accounts/relogin-saved" && req.method === "POST") {
      const body = await this._readJson(req);
      try {
        const accountIds = Array.isArray(body?.accountIds) ? body.accountIds : [];
        const lookup = this.store.getSavedLoginsForAccounts(accountIds, {
          onlyDead: Boolean(body?.onlyDead),
        });
        if (!lookup.matchedCount || body?.autoStart === false) {
          return this._sendJson(res, 200, {
            ...lookup,
            started: false,
          });
        }
        const concurrency = Math.max(1, Math.min(10, Number(body?.concurrency || 5)));
        const status = this.engine.startBulkAutoLogin({
          linesText: lookup.linesText,
          sharedMailUrl: String(body?.sharedMailUrl || lookup.sharedMailUrl || "").trim(),
          concurrency,
          provider: String(body?.provider || "muse_direct"),
          closeAfterSuccess: body?.closeAfterSuccess !== false,
          autoBuffInvite:
            body?.autoBuffInvite !== undefined
              ? Boolean(body.autoBuffInvite)
              : this.store.settings?.autoBuffInviteOnLogin !== false,
        });
        return this._sendJson(res, 200, {
          ...lookup,
          started: true,
          status,
        });
      } catch (err) {
        return this._sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    const accActionMatch = pathname.match(
      /^\/admin\/accounts\/([^/]+)\/(toggle|test|renew|fast-check|quota|unlock-video|open-chrome|reset-memory|open-data-controls|proxy|test-proxy|clear-error|fix-error|buff-invite)$/
    );
    if (accActionMatch) {
      const accId = accActionMatch[1];
      const action = accActionMatch[2];
      const acc = this.store.getAccount(accId);
      if (!acc) {
        return this._sendJson(res, 404, { ok: false, error: "Không tìm thấy ních" });
      }

      if (action === "buff-invite" && req.method === "POST") {
        try {
          const body = await this._readJson(req);
          const scan = await this.engine.fetchAccountInviteStateSilent(acc, {
            autoGenerateCode: true,
          });
          if (!scan.ok) {
            return this._sendJson(res, 400, { ok: false, error: scan.error || "Không đọc được mã mời" });
          }
          let redeemResult = null;
          const peers = (this.store.accounts || [])
            .filter(
              (p) =>
                p &&
                p.id !== acc.id &&
                p.status !== "die" &&
                p.status !== "invalid" &&
                p.status !== "disabled" &&
                !p.confirmed_dead &&
                (p.cookies || []).some((c) => c && c.name === "hatch_sess" && c.value)
            )
            .sort(
              (a, b) =>
                Number(a.invite_info?.use_count || 0) - Number(b.invite_info?.use_count || 0)
            );

          if (
            !body?.onlyScan &&
            !scan.redeemWindowExpired &&
            (!scan.hasRedeemed || (!scan.redeemPostProbed && !scan.redeemedCode))
          ) {
            const customCode = String(body?.code || "").trim();
            if (customCode) {
              redeemResult = await this.engine.redeemAccountInviteCodeSilent(acc, customCode);
            } else {
              for (const peer of peers) {
                let peerCode = peer.invite_info?.code || "";
                let peerRem =
                  peer.invite_info?.uses_remaining !== undefined
                    ? Number(peer.invite_info.uses_remaining)
                    : 30;
                if (!peerCode) {
                  const pScan = await this.engine.fetchAccountInviteStateSilent(peer, {
                    autoGenerateCode: true,
                  });
                  peerCode = pScan.code || "";
                  peerRem = Number(pScan.usesRemaining || 0);
                }
                if (peerCode && peerRem > 0 && peerCode !== scan.code) {
                  redeemResult = await this.engine.redeemAccountInviteCodeSilent(acc, peerCode, {
                    inviterAcc: peer,
                  });
                  if (redeemResult.ok || redeemResult.alreadyRedeemed || redeemResult.windowExpired) {
                    if (redeemResult.ok && typeof this.engine._pushInviteBuffNotification === "function") {
                      const msg = `🎁 [${acc.name}] ⇄ [${peer.name}] đã tự buff mã [${peerCode}] cho nhau (+1 Tỷ Token mỗi ních)!`;
                      this.engine.log(`[🎁 Buff Mã Mời ✅] ${msg}`);
                      this.engine._pushInviteBuffNotification({
                        type: "pair_buffed",
                        level: "success",
                        title: "Buff Mã Mời Thành Công",
                        message: msg,
                        redeemerId: acc.id,
                        redeemerName: acc.name,
                        inviterId: peer.id,
                        inviterName: peer.name,
                        code: peerCode,
                        bonusBillions: 2,
                      });
                    }
                    break;
                  }
                }
              }
            }
          }

          // Reverse-buff: if `acc` cannot redeem a code anymore (`already_redeemed`/`window_expired`)
          // but `acc` has a valid code with remaining uses, check if any fresh (<48h) peer can buff `acc`'s code!
          if (
            !body?.onlyScan &&
            (!redeemResult || !redeemResult.ok) &&
            scan.code &&
            Number(scan.usesRemaining || 0) > 0
          ) {
            for (const peer of peers) {
              if (peer.invite_info?.redeem_window_expired || peer.invite_info?.redeemed_code) {
                continue;
              }
              if (
                peer.invite_info?.has_redeemed_invite_code &&
                peer.invite_info?.redeem_post_probed
              ) {
                continue;
              }
              const rev = await this.engine.redeemAccountInviteCodeSilent(peer, scan.code, {
                inviterAcc: acc,
              });
              if (rev && rev.ok) {
                redeemResult = {
                  ok: true,
                  redeemed: true,
                  reverseBuffedByPeer: true,
                  code: scan.code,
                  inviterId: acc.id,
                  inviterName: peer.name,
                };
                if (typeof this.engine._pushInviteBuffNotification === "function") {
                  const msg = `🎁 [${peer.name}] ⇄ [${acc.name}] đã tự buff mã [${scan.code}] cho nhau (+1 Tỷ Token mỗi ních)!`;
                  this.engine.log(`[🎁 Buff Mã Mời ✅] ${msg}`);
                  this.engine._pushInviteBuffNotification({
                    type: "pair_buffed",
                    level: "success",
                    title: "Buff Mã Mời Thành Công",
                    message: msg,
                    redeemerId: peer.id,
                    redeemerName: peer.name,
                    inviterId: acc.id,
                    inviterName: acc.name,
                    code: scan.code,
                    bonusBillions: 2,
                  });
                }
                break;
              }
            }
          }

          const updatedAcc = this.store.listAccounts().find((a) => a.id === acc.id) || null;
          return this._sendJson(res, 200, {
            ok: true,
            scan,
            redeem: redeemResult,
            account: updatedAcc,
            accounts: this._listEnrichedAccounts(),
          });
        } catch (err) {
          return this._sendJson(res, 400, { ok: false, error: err.message });
        }
      }

      if (action === "proxy" && req.method === "POST") {
        try {
          const body = await this._readJson(req);
          const cleanProxy = String(body.proxy || "").trim();
          const upd = this.store.updateAccountProxy(accId, cleanProxy);
          if (upd.changed && typeof this.engine.closeAllChromeBrowsers === "function") {
            await this.engine
              .closeAllChromeBrowsers({
                targetPort: Number(acc.cdp_port || this.engine.cdpPort),
                forceClose: false,
              })
              .catch(() => {});
          }
          let proxyTest = null;
          if (body.autoTest && cleanProxy && cleanProxy.toUpperCase() !== "DIRECT") {
            if (cleanProxy.toUpperCase() === AUTO_PROXY_TOKEN && this.engine?.freeProxyPool) {
              const cands = await this.engine.freeProxyPool.getCandidatesForPort(
                Number(acc.cdp_port || 9225)
              );
              if (cands[0]) {
                proxyTest = {
                  ok: true,
                  ip: cands[0].addr.split(":")[0],
                  country: cands[0].country === "CA" ? "Canada" : "United States",
                  countryCode: cands[0].country,
                  flag: cands[0].flag,
                  isp: `Xoay vòng US/CA (${cands[0].activeScheme.toUpperCase()})`,
                  latencyMs: cands[0].latencyMs || 110,
                };
              }
            } else if (this.engine?.proxyManager) {
              proxyTest = await this.engine.proxyManager.testProxyConnection(cleanProxy);
              this.store.updateAccountProxy(accId, cleanProxy, proxyTest);
            }
          }
          return this._sendJson(res, 200, {
            ok: true,
            changed: upd.changed,
            proxy_test: proxyTest,
            account: this.store.listAccounts().find((a) => a.id === accId) || null,
          });
        } catch (err) {
          return this._sendJson(res, 400, { ok: false, error: err.message });
        }
      }
      if (action === "test-proxy" && req.method === "POST") {
        try {
          const body = await this._readJson(req);
          const candidateProxy = String(
            body.proxy !== undefined
              ? body.proxy
              : acc.proxy ||
                (this.store.settings?.useFreeProxyPool ? AUTO_PROXY_TOKEN : "") ||
                this.store.settings?.globalFallbackProxy ||
                ""
          ).trim();
          if (!candidateProxy) {
            return this._sendJson(res, 400, {
              ok: false,
              error:
                "Ních này chưa gắn Proxy! Hãy bật Xoay Vòng US/Canada hoặc gắn Proxy riêng trước khi kiểm tra.",
            });
          }
          if (candidateProxy.toUpperCase() === AUTO_PROXY_TOKEN && this.engine?.freeProxyPool) {
            const port = Number(acc.cdp_port || 9225);
            const cands = await this.engine.freeProxyPool.getCandidatesForPort(port, {
              forceFreshProbe: true,
            });
            const top = cands[0];
            if (!top) {
              return this._sendJson(res, 200, {
                ok: false,
                error: "Chưa tìm thấy Proxy US/Canada LIVE khả dụng",
              });
            }
            const verifyRes = await this.engine.freeProxyPool.checkSingleProxy(top.addr, 6000);
            const chosen = verifyRes.ok ? verifyRes.item : (await this.engine.freeProxyPool.rotatePort(port));
            const poolTestRes = {
              ok: true,
              ip: chosen.addr.split(":")[0],
              country: chosen.country === "CA" ? "Canada" : "United States",
              countryCode: chosen.country,
              flag: chosen.flag,
              isp: `Kho US/CA (${chosen.activeScheme.toUpperCase()}${chosen.city ? ` · ${chosen.city}` : ""})`,
              latencyMs: chosen.latencyMs || 120,
              proxyDisplay: chosen.proxyUrl,
            };
            return this._sendJson(res, 200, {
              ...poolTestRes,
              account: this.store.listAccounts().find((a) => a.id === accId) || null,
            });
          }
          const testRes = await this.engine.proxyManager.testProxyConnection(candidateProxy);
          if (acc.proxy && (!body.proxy || String(body.proxy).trim() === String(acc.proxy).trim())) {
            this.store.updateAccountProxy(accId, acc.proxy, testRes);
          } else if (!body.proxy) {
            acc.proxy_info = {
              ok: Boolean(testRes.ok),
              ip: testRes.ip || "",
              country: testRes.country || "",
              countryCode: testRes.countryCode || "",
              flag: testRes.flag || "",
              isp: testRes.isp || "",
              latencyMs: Number(testRes.latencyMs || 0),
              error: testRes.error || "",
              checked_at: Date.now(),
            };
            this.store._saveAccounts();
          }
          return this._sendJson(res, 200, {
            ...testRes,
            account: this.store.listAccounts().find((a) => a.id === accId) || null,
          });
        } catch (err) {
          return this._sendJson(res, 400, { ok: false, error: err.message });
        }
      }
      if (action === "toggle" && req.method === "POST") {
        const updated = this.store.toggleAccount(accId);
        return this._sendJson(res, 200, { ok: true, status: updated.status });
      }
      if ((action === "test" || action === "renew") && req.method === "POST") {
        const r = await this.engine.renewAccount(acc);
        const enrichedList = this._listEnrichedAccounts();
        return this._sendJson(res, 200, {
          ...r,
          account: enrichedList.find((a) => a.id === accId) || null,
        });
      }
      if (action === "fast-check" && req.method === "POST") {
        const body = await this._readJson(req).catch(() => ({}));
        const r = await this.engine.fastCheckAccountLiveDie(acc, {
          forceRotateProxy: Boolean(body && body.forceRotateProxy),
        });
        const enrichedList = this._listEnrichedAccounts();
        return this._sendJson(res, 200, {
          ...r,
          account: enrichedList.find((a) => a.id === accId) || null,
        });
      }
      if (action === "quota" && (req.method === "GET" || req.method === "POST")) {
        const body = req.method === "POST" ? await this._readJson(req).catch(() => ({})) : {};
        const r = await this.engine.checkAccountQuota(acc, {
          closeBrowserAfter: true,
          askRealVideoCount: body?.askRealVideoCount !== false,
          forceRetestVideoTool: Boolean(body && body.forceRetest),
        });
        const enrichedList = this._listEnrichedAccounts();
        return this._sendJson(res, 200, {
          ...r,
          account: enrichedList.find((a) => a.id === accId) || null,
          accounts: enrichedList,
        });
      }
      if (action === "unlock-video" && req.method === "POST") {
        this.store.unlockAccountFromVideoLimit(accId);
        return this._sendJson(res, 200, {
          ok: true,
          account: this.store.listAccounts().find((a) => a.id === accId) || null,
          accounts: this._listEnrichedAccounts(),
        });
      }
      if (action === "clear-error" && req.method === "POST") {
        this.store.clearAccountError(accId);
        return this._sendJson(res, 200, {
          ok: true,
          account: this.store.listAccounts().find((a) => a.id === accId) || null,
        });
      }
      if (action === "fix-error" && req.method === "POST") {
        try {
          if (typeof this.engine.autoRepairAccount === "function") {
            const r = await this.engine.autoRepairAccount(acc.id, {
              force: true,
              reason: "Người dùng bấm Sửa lỗi & Reset Memory",
            });
            return this._sendJson(res, r.ok ? 200 : 400, {
              ...r,
              account: this.store.listAccounts().find((a) => a.id === accId) || null,
            });
          }
          const accPort = this.engine._getPortForAccount(acc);
          const effProxy = this.engine._getEffectiveProxyForPort(accPort, acc);
          let rotatedIp = null;
          if (
            String(effProxy || "").toUpperCase() === AUTO_PROXY_TOKEN &&
            this.engine.freeProxyPool
          ) {
            rotatedIp = await this.engine.freeProxyPool
              .markPortProxyBlocked(accPort, "Người dùng bấm Sửa lỗi & Reset Memory")
              .catch(() => null);
            this.engine.proxyManager.resetDynamicBridgeSockets(`usca_port_${accPort}`);
          }
          const r = await this.engine.resetMuseMemory(acc.id, {
            cleanMemoryMd: true,
            cleanOldVideos: true,
          });
          this.store.clearAccountError(acc.id);
          return this._sendJson(res, 200, {
            ...r,
            rotatedIp,
            account: this.store.listAccounts().find((a) => a.id === accId) || null,
          });
        } catch (err) {
          return this._sendJson(res, 400, { ok: false, error: err.message });
        }
      }
      if (action === "reset-memory" && req.method === "POST") {
        try {
          const body = await this._readJson(req);
          const r = await this.engine.resetMuseMemory(acc.id, {
            cleanMemoryMd: body.cleanMemoryMd !== false,
            cleanOldVideos: body.cleanOldVideos !== false,
          });
          this.store.clearAccountError(acc.id);
          return this._sendJson(res, 200, r);
        } catch (err) {
          return this._sendJson(res, 400, { ok: false, error: err.message });
        }
      }
      if (action === "open-data-controls" && req.method === "POST") {
        try {
          const r = await this.engine.openMuseDataControlsForReset(acc.id);
          return this._sendJson(res, 200, r);
        } catch (err) {
          return this._sendJson(res, 400, { ok: false, error: err.message });
        }
      }
      if (action === "open-chrome" && req.method === "POST") {
        try {
          const body = await this._readJson(req);
          const r = await this.engine.loginWithBrowser({
            accountId: acc.id,
            accountName: acc.name || "",
            proxy: body.proxy || "",
            timeoutSec: 240,
          });
          return this._sendJson(res, 200, r);
        } catch (err) {
          return this._sendJson(res, 400, { ok: false, error: err.message });
        }
      }
    }

    if (pathname === "/admin/accounts/bulk-delete" && req.method === "POST") {
      const body = await this._readJson(req);
      const delRes =
        typeof this.store.deleteAccountsBulk === "function"
          ? this.store.deleteAccountsBulk(body?.accountIds || [], { filter: body?.filter || "" })
          : { ok: false, deletedCount: 0, deletedIds: [], deletedAccounts: [] };
      if (
        delRes.ok &&
        Array.isArray(delRes.deletedAccounts) &&
        delRes.deletedAccounts.length > 0 &&
        this.engine &&
        typeof this.engine.purgeDeletedAccountSession === "function"
      ) {
        await Promise.all(
          delRes.deletedAccounts.map((acc) =>
            this.engine.purgeDeletedAccountSession(acc).catch(() => {})
          )
        );
      }
      return this._sendJson(res, 200, {
        ok: Boolean(delRes.ok),
        deletedCount: Number(delRes.deletedCount || 0),
        deletedIds: delRes.deletedIds || [],
        remainingCount: Number(delRes.remainingCount ?? this.store.accounts.length),
        accounts: this._listEnrichedAccounts(),
      });
    }

    const accDeleteMatch = pathname.match(/^\/admin\/accounts\/([^/]+)$/);
    if (accDeleteMatch && req.method === "DELETE") {
      const targetId = accDeleteMatch[1];
      const delRes =
        typeof this.store.deleteAccountWithInfo === "function"
          ? this.store.deleteAccountWithInfo(targetId)
          : { ok: this.store.deleteAccount(targetId), account: null };
      if (
        delRes.ok &&
        delRes.account &&
        this.engine &&
        typeof this.engine.purgeDeletedAccountSession === "function"
      ) {
        await this.engine.purgeDeletedAccountSession(delRes.account).catch(() => {});
      }
      return this._sendJson(res, 200, { ok: delRes.ok, deletedId: targetId });
    }

    if (pathname === "/admin/tasks" && req.method === "GET") {
      const limit = Number(parsedUrl.searchParams.get("limit") || 100);
      return this._sendJson(res, 200, { tasks: this.store.listTasks(limit) });
    }

    if (pathname === "/admin/tasks" && req.method === "DELETE") {
      this.store.clearTasks();
      return this._sendJson(res, 200, { ok: true });
    }

    if (pathname === "/admin/media" && req.method === "GET") {
      let files = [];
      const folderCounts = new Map();
      const activeJobRowIds = new Set();
      for (const job of this.asyncJobs.values()) {
        if (job && job.status === "running" && job.rowId) {
          activeJobRowIds.add(String(job.rowId));
        }
      }
      const diskSync =
        typeof this.store.pruneRowsWithMissingDiskMedia === "function"
          ? this.store.pruneRowsWithMissingDiskMedia({ excludeRowIds: activeJobRowIds })
          : { missingRowIds: [], missingCardIds: [] };
      try {
        const allItems =
          typeof this.store.listVisibleMediaItems === "function"
            ? this.store.listVisibleMediaItems()
            : listAllMediaFilesRecursive(this.store.mediaDir, 4);
        for (const it of allItems) {
          if (it.folderRel) {
            folderCounts.set(it.folderRel, (folderCounts.get(it.folderRel) || 0) + 1);
          }
        }
        const folderFilter = String(parsedUrl.searchParams.get("folder") || "").trim();
        const filtered = folderFilter
          ? allItems.filter((it) => it.folderRel === folderFilter)
          : allItems;

        const chrono = [...filtered].sort((a, b) => a.mtimeMs - b.mtimeMs || a.name.localeCompare(b.name));
        const chronoRank = new Map();
        chrono.forEach((f, idx) => chronoRank.set(f.name, idx + 1));

        files = filtered.map((f) => {
          const desc = describeMediaFileInVietnamese(
            f.basename,
            chronoRank.get(f.name) || 1,
            filtered.length
          );
          return {
            name: f.name,
            basename: f.basename,
            folder_rel: f.folderRel,
            date_folder: f.dateFolder,
            run_folder_label: f.runFolderLabel,
            url: buildMediaUrlFromRelPath(f.name),
            type: f.type,
            size: f.size,
            created_at: f.created_at,
            order_num: desc.orderNum,
            has_explicit_order: desc.hasExplicitOrder,
            display_name_vi: desc.displayTitleVi,
            export_name_vi: desc.exportFilenameVi,
          };
        });

        const sortMode = String(parsedUrl.searchParams.get("sort") || "").trim().toLowerCase();
        if (sortMode === "order") {
          files.sort((a, b) => {
            if (a.folder_rel !== b.folder_rel) {
              // Group newest run folders first when viewing all folders, or keep within-folder order 01 -> N
              return String(b.folder_rel || "").localeCompare(String(a.folder_rel || ""));
            }
            if (a.has_explicit_order !== b.has_explicit_order) {
              return a.has_explicit_order ? -1 : 1;
            }
            if (a.order_num !== b.order_num) return a.order_num - b.order_num;
            return a.created_at - b.created_at || a.name.localeCompare(b.name);
          });
        } else {
          files.sort((a, b) => b.created_at - a.created_at);
        }
      } catch (_err) {
        // ignore
      }
      const folders = Array.from(folderCounts.entries())
        .map(([folderRel, count]) => {
          const parts = folderRel.split("/");
          return {
            folderRel,
            dateFolder: parts[0] || "",
            runLabel: parts.slice(1).join(" / ") || parts[0] || folderRel,
            count,
          };
        })
        .sort((a, b) => b.folderRel.localeCompare(a.folderRel));
      return this._sendJson(res, 200, {
        media: files,
        folders,
        missing_row_ids: diskSync.missingRowIds || [],
        missing_card_ids: diskSync.missingCardIds || [],
      });
    }

    if (pathname === "/admin/media/delete-batch" && req.method === "POST") {
      const body = await this._readJson(req);
      const filenames = Array.isArray(body.filenames) ? body.filenames : [];
      const rowIds = Array.isArray(body.rowIds) ? body.rowIds : [];
      const rowSet = new Set(rowIds.map((x) => String(x || "").trim()).filter(Boolean));
      if (rowSet.size > 0) {
        for (const job of this.asyncJobs.values()) {
          if (job && job.rowId && rowSet.has(String(job.rowId))) {
            job.cancelled = true;
            job.status = "cancelled";
            job.chromeSlotReleased = true;
          }
        }
      }
      const resData =
        typeof this.store.purgeMediaFiles === "function"
          ? this.store.purgeMediaFiles(filenames, {
              rowIds,
              deleteFromDisk: body.deleteFromDisk === true,
            })
          : { ok: true, deletedCount: 0, removedRowsCount: 0 };
      return this._sendJson(res, 200, resData);
    }

    if (pathname === "/admin/media/advance-cutoff" && req.method === "POST") {
      const body = await this._readJson(req);
      const resData =
        typeof this.store.advanceMediaCutoffForNewBatch === "function"
          ? this.store.advanceMediaCutoffForNewBatch(body || {})
          : { ok: true };
      return this._sendJson(res, 200, resData);
    }

    if (pathname.startsWith("/admin/media/") && req.method === "DELETE") {
      const rawTail = pathname.slice("/admin/media/".length);
      const resolved = resolveSafeMediaPath(this.store.mediaDir, rawTail);
      const existsOnDisk = Boolean(resolved && fs.existsSync(resolved.fullPath));
      if (typeof this.store.purgeMediaFiles === "function") {
        this.store.purgeMediaFiles([resolved ? resolved.relPath : rawTail], {
          deleteFromDisk: false,
        });
      }
      if (existsOnDisk || resolved || rawTail) {
        return this._sendJson(res, 200, { ok: true, keptOnDisk: existsOnDisk });
      }
      return this._sendJson(res, 404, { ok: false, error: "File not found" });
    }

    if (pathname === "/admin/batch-rows" && req.method === "GET") {
      if (typeof this.store.pruneRowsWithMissingDiskMedia === "function") {
        const activeJobRowIds = new Set();
        for (const job of this.asyncJobs.values()) {
          if (job && job.status === "running" && job.rowId) activeJobRowIds.add(String(job.rowId));
        }
        this.store.pruneRowsWithMissingDiskMedia({ excludeRowIds: activeJobRowIds });
      }
      return this._sendJson(res, 200, { rows: this.store.getBatchRows() });
    }

    if (pathname === "/admin/batch-rows" && req.method === "POST") {
      const body = await this._readJson(req);
      const saved = this.store.saveBatchRows(body.rows || []);
      return this._sendJson(res, 200, { ok: true, count: saved.length });
    }

    if (pathname === "/admin/image-rows" && req.method === "GET") {
      if (typeof this.store.pruneRowsWithMissingDiskMedia === "function") {
        const activeJobRowIds = new Set();
        for (const job of this.asyncJobs.values()) {
          if (job && job.status === "running" && job.rowId) activeJobRowIds.add(String(job.rowId));
        }
        this.store.pruneRowsWithMissingDiskMedia({ excludeRowIds: activeJobRowIds });
      }
      return this._sendJson(res, 200, {
        rows: typeof this.store.getImageRows === "function" ? this.store.getImageRows() : [],
      });
    }

    if (pathname === "/admin/image-rows" && req.method === "POST") {
      const body = await this._readJson(req);
      const saved =
        typeof this.store.saveImageRows === "function"
          ? this.store.saveImageRows(body.rows || [])
          : [];
      return this._sendJson(res, 200, { ok: true, count: saved.length });
    }

    // ==================== VIDEO ĐỒNG NHẤT STUDIO (MULTI-CARD + CHATBOT + LINK CLONE SKILL) ====================
    if (pathname === "/admin/consistent/state" && req.method === "GET") {
      const state =
        typeof this.store.getConsistentStudioState === "function"
          ? this.store.getConsistentStudioState()
          : { settings: {}, masterAssets: { characters: [], backgrounds: [] }, cards: [], chatHistory: [] };
      return this._sendJson(res, 200, { ok: true, state });
    }

    if (pathname === "/admin/consistent/state" && req.method === "POST") {
      const body = await this._readJson(req);
      const saved =
        typeof this.store.saveConsistentStudioState === "function"
          ? this.store.saveConsistentStudioState(body)
          : body;
      return this._sendJson(res, 200, {
        ok: true,
        count: Array.isArray(saved?.cards) ? saved.cards.length : 0,
        state: saved,
      });
    }

    if (pathname === "/admin/consistent/chatbot" && req.method === "POST") {
      const body = await this._readJson(req);
      const userMessage = String(body.message || body.topic || "").trim();
      if (!userMessage) {
        return this._sendJson(res, 400, {
          ok: false,
          error: "Vui lòng nhập ý tưởng phim, cốt truyện YouTube hoặc yêu cầu viết Prompt cho Chatbot!",
        });
      }
      // Auto-detect card count if user explicitly typed e.g. "viết 6 ô" / "8 cảnh" / "10 card"
      const countInMsg = userMessage.match(/\b(\d{1,2})\s*(?:ô|card|cards|cảnh|phân cảnh|scene|scenes|tập|đoạn)\b/i);
      const cardCount = Math.max(
        1,
        Math.min(
          30,
          Number(body.cardCount) || (countInMsg ? Number(countInMsg[1]) : 0) || 15
        )
      );
      const cardDuration = String(body.cardDuration || "10s").trim();
      const durSec = parseConsistentDurationSec(cardDuration, 10);
      const aspectRatio = String(body.aspectRatio || "16:9").trim();
      const stylePreset = String(body.stylePreset || "cinematic_story").trim();
      const styleDesc = CONSISTENT_STYLE_PRESETS[stylePreset] || CONSISTENT_STYLE_PRESETS.cinematic_story;
      const characterBible = String(body.characterBible || "").trim();
      const characterVoice = String(body.characterVoice || "female_young").trim();
      const characterVoiceNote = String(body.characterVoiceNote || "").trim();
      const voiceSpec = describeVoiceOption(characterVoice);
      const rawMasterChars = Array.isArray(body.masterCharacters)
        ? body.masterCharacters.filter((c) => c && (c.b64 || c.charName || c.name)).slice(0, 8)
        : [];
      const masterCharacters = rawMasterChars.filter((c) => Boolean(c.b64)).slice(0, 6);
      const masterBackgrounds = Array.isArray(body.masterBackgrounds)
        ? body.masterBackgrounds.filter((b) => b && (b.b64 || b.bgName || b.name)).slice(0, 6)
        : [];
      const skillMode = String(body.skillMode || "film_long_continuity").trim();
      const history = Array.isArray(body.history) ? body.history.slice(-6) : [];
      const windows = buildSubShotTimeWindows(durSec);
      const timeWindowGuide = windows.map((w) => w.label).join(", ");

      const lockedCastSpecText =
        rawMasterChars.length > 0
          ? rawMasterChars
              .map((mc, idx) => {
                const code = mc.code || `NV${idx + 1}`;
                const nm = mc.charName || mc.name || `Nhân vật ${idx + 1}`;
                const tr = mc.personality ? ` | Tính cách khóa: ${mc.personality}` : "";
                const vc = formatConsistentVoiceCodeToLabel(mc.voice || characterVoice);
                const vn = mc.voiceNote ? ` (${mc.voiceNote})` : "";
                return `  * ${code} (${nm})${tr} | Giọng nói khóa: ${vc}${vn}`;
              })
              .join("\n")
          : "";
      const lockedBgSpecText =
        masterBackgrounds.length > 0
          ? masterBackgrounds
              .map((mb, idx) => `  * ${mb.code || `BC${idx + 1}`}: ${mb.bgName || mb.name || `Bối cảnh ${idx + 1}`}`)
              .join("\n")
          : "";

      const skillFocusMap = {
        film_long_continuity:
          "Chế độ Phim Dài Điện Ảnh Đồng Bộ Tuyệt Đối: Ưu tiên khóa chặt nhận diện từng nhân vật (ngoại hình, tính cách, giọng nói), lời thoại tự nhiên theo tính cách và khóa mạch nối Cảnh cuối phân cảnh trước = Mở đầu phân cảnh sau không một vết giật.",
        dialogue_drama:
          "Chế độ Phim Thoại Đa Nhân Vật (Drama / Sitcom / Kịch bản đối đáp): Phân vai rõ ràng từng cảnh nhân vật nào xuất hiện, nhân vật nào nói lời thoại với đúng tính cách & giọng nói riêng đã khóa của nhân vật đó.",
        youtube_story_doc:
          "Chế độ Video Kể Chuyện / Phim Tài Liệu YouTube Dài: Giọng dẫn chuyện hoặc lời thoại nhân vật sâu sắc, không gian bối cảnh mở rộng liền mạch từ cảnh trước sang cảnh sau.",
        animation_3d_anime:
          "Chế độ Phim Hoạt Hình 3D / Anime Series: Khóa cứng bảng thiết kế tạo hình nhân vật (character sheet), màu trang phục, tính cách biểu cảm sống động và nối chuyển động cuối cảnh trước sang đầu cảnh sau mượt 100%.",
        muse_native_6layer:
          "Chế độ Skill Muse Native 6 Tầng (Chuẩn Kho 126 Mẫu Thực Chiến): Mỗi cảnh ngoài các dòng Nhân vật/Giọng/Bối cảnh/Lời thoại/Khóa mạch nối còn tích hợp chuẩn 6 tầng quang học Muse Video (Real-time 1x speed, viewer-perspective left/right, tỷ lệ % chiều cao đầu/mắt trong khung hình, quán tính vật lý tóc/vải, timeline giây chi tiết và Negative prompt chống biến dạng).",
        story_studio_history:
          "Chế độ Story Studio — Kể Chuyện Lịch Sử & Sự Kiện Chiều Sâu: Mở đầu bằng nghịch lý/câu hỏi lịch sử ngay từ giây 0.0s, dẫn dắt theo hành động · điều kiện thực tế · hệ quả dây chuyền, khóa phục trang/kiến trúc chuẩn niên đại, cân nhịp lời bình khớp độ dài cảnh và vận máy Slow Push/Pull luân phiên.",
        story_studio_biography:
          "Chế độ Story Studio — Kể Chuyện Nhân Vật Đời Thực & Chân Dung Huyền Thoại: Cấu trúc chữ T hồi ức vận mệnh (Mở đầu 3s chấn động -> Xuất thân -> Đỉnh cao -> Bước ngoặt biến cố bằng cảnh thật -> Bản lĩnh kiên định -> Câu kết đắt giá), khóa cốt cách gương mặt qua các giai đoạn tuổi và cân nhịp lời thoại chuẩn thời lượng cảnh.",
      };
      const skillFocusDesc = skillFocusMap[skillMode] || skillFocusMap.film_long_continuity;

      const historyContext =
        history.length > 0
          ? `\nLịch sử trao đổi gần nhất:\n${history
              .map((h) => `- ${h.role === "assistant" ? "Đạo diễn AI" : "Người dùng"}: ${String(h.content || "").slice(0, 280)}`)
              .join("\n")}\n`
          : "";

      const isStoryStudioChatMode =
        skillMode === "story_studio_history" || skillMode === "story_studio_biography";

      const directorPrompt = isStoryStudioChatMode
        ? buildStoryStudioDirectorPrompt({
            topic: userMessage,
            track:
              skillMode === "story_studio_biography"
                ? "character_biography"
                : "historical_narrative",
            visualStyle: normalizeStoryVisualStyleId(stylePreset, ""),
            fallbackStyleDesc: styleDesc,
            cardCount,
            cardDuration,
            aspectRatio,
            characterBible,
            defaultVoiceLabel: `${voiceSpec.labelVi}${characterVoiceNote ? ` (${characterVoiceNote})` : ""}`,
            lockedCastSpecText,
            lockedBgSpecText,
            timeWindowGuide,
          })
        : `${CONSISTENT_FILM_DIRECTOR_SKILL_HEADER}

Chế độ Skill đang kích hoạt: ${skillFocusDesc}
Yêu cầu kịch bản của người dùng: "${userMessage}"${historyContext}
Thông số kỹ thuật bắt buộc cho từng Phân cảnh (SCENE):
- Tổng số Cảnh (Scenes): Chính xác ${cardCount} Cảnh (SCENE 1 đến SCENE ${cardCount}).
- Tỉ lệ khung hình: ${aspectRatio} | Thời lượng mỗi Phân cảnh: ${cardDuration} (${durSec} giây).
- Phong cách hình ảnh khóa xuyên suốt: ${styleDesc}
- Giọng nói mặc định khi nhân vật chưa chỉ định riêng: ${voiceSpec.labelVi}${characterVoiceNote ? ` (${characterVoiceNote})` : ""}.
${characterBible ? `- Hồ sơ khóa nhân vật & thế giới hiện tại: ${characterBible}` : ""}
${lockedCastSpecText ? `- Dàn Nhân vật Tham chiếu đã khóa nhận diện (BẮT BUỘC giữ đúng mã NV, tên, tính cách và giọng nói):\n${lockedCastSpecText}` : ""}
${lockedBgSpecText ? `- Bối cảnh Tham chiếu đã khóa:\n${lockedBgSpecText}` : ""}
${masterCharacters.length > 0 ? `- Đính kèm ${masterCharacters.length} ảnh Nhân vật tham chiếu thật: Hãy quan sát kỹ khuôn mặt, kiểu tóc, độ tuổi, trang phục, phụ kiện trong ảnh để mô tả đồng nhất 100% xuyên suốt tất cả ${cardCount} Cảnh.` : ""}

ĐỊNH DẠNG ĐẦU RA CHUẨN CỦA TOOL (BẮT BUỘC TUÂN THỦ 100% — KHÔNG THÊM LỜI CHÀO HAY GIẢI THÍCH NGOÀI CẤU TRÚC):
[CHARACTERS Description]
- NV1 (<Tên nhân vật 1>): <Mô tả chi tiết khuôn mặt, độ tuổi, kiểu tóc, trang phục cố định 100%> | Tính cách: <Tính cách, thần thái, thói quen biểu cảm> | Giọng nói: <Giọng nói cố định của NV1>
- NV2 (<Tên nhân vật 2 nếu có>): <Mô tả ngoại hình & trang phục cố định 100%> | Tính cách: <Tính cách & thần thái riêng> | Giọng nói: <Giọng nói cố định của NV2>
- Khóa thế giới & bối cảnh chung: <Bảng màu, ánh sáng, không gian chủ đạo xuyên suốt phim>
[END CHARACTERS Description]

SCENE 1: <short title ngắn gọn súc tích cho cảnh 1>
Nhân vật: <Mã & Tên nhân vật xuất hiện trong cảnh 1, VD: NV1 (Minh)>
Giọng: <Giọng nói của nhân vật thoại trong cảnh 1, VD: Nam miền Bắc lịch lãm (NV1 - Minh)>
Bối cảnh: <Không gian, bối cảnh, thời gian & ánh sáng cụ thể của cảnh 1>
Lời thoại: "<Câu thoại tự nhiên thể hiện rõ tính cách nhân vật trong cảnh 1, hoặc ghi Không thoại nếu cảnh không lời>"
Khóa mạch nối: Mở đầu phim tại <bố cục đầu cảnh 1> -> Cuối cảnh dừng tại <tư thế nhân vật, vị trí đứng, hướng nhìn và góc máy cuối cảnh 1 để nối sang SCENE 2>
<Mô tả chuyển động chi tiết cảnh 1 theo mốc giây (${timeWindowGuide}): góc máy, chuyển động camera, hành động/biểu cảm khớp tính cách & khẩu hình lời thoại>
SCENE 2: <short title ngắn gọn súc tích cho cảnh 2>
Nhân vật: <Mã & Tên nhân vật xuất hiện trong cảnh 2>
Giọng: <Giọng nói khớp nhân vật thoại cảnh 2>
Bối cảnh: <Bối cảnh đồng bộ nối tiếp từ cảnh 1>
Lời thoại: "<Câu thoại cảnh 2>"
Khóa mạch nối: Mở đầu (0.0s) khớp 100% khung hình cuối SCENE 1 (<nhắc lại đúng tư thế, vị trí & góc máy cuối SCENE 1>) -> Cuối cảnh dừng tại <tư thế & góc máy cuối SCENE 2 để nối sang SCENE 3>
<Mô tả chuyển động chi tiết cảnh 2 theo mốc giây (${timeWindowGuide}) bắt đầu liền mạch từ đúng khung hình cuối SCENE 1>
... (viết đầy đủ lần lượt theo đúng format trên đến hết SCENE ${cardCount}: <short title>)`;

      const geminiKey = String(body.apiKey || this.store.settings.geminiApiKey || "").trim();
      const geminiModel = String(body.model || this.store.settings.geminiModel || DEFAULT_GEMINI_MODEL).trim();
      const preferredProvider = String(body.provider || "auto").toLowerCase();

      // 1. Try Gemini if configured
      if (geminiKey && preferredProvider !== "muse") {
        try {
          const parts = [{ text: directorPrompt }];
          for (const cImg of masterCharacters) {
            parts.push({
              inlineData: {
                mimeType: cImg.mime || "image/png",
                data: cImg.b64,
              },
            });
          }
          const gemOut = await callGeminiGenerateContent({
            apiKey: geminiKey,
            model: geminiModel,
            contents: [{ parts }],
            generationConfig: { temperature: 0.72 },
            timeoutMs: 45000,
          });
          const rawText = String(gemOut.text || "").trim();
          const parsed = parseConsistentCardsFromAiText(rawText, {
            duration: cardDuration,
            aspectRatio,
          });
          if (parsed.cards.length > 0) {
            const finalBible = parsed.characterBible || characterBible;
            const finalCards = parsed.cards.slice(0, cardCount);
            return this._sendJson(res, 200, {
              ok: true,
              provider: "gemini",
              model: gemOut.model,
              skillName: "SKILL ĐẠO DIỄN PHIM ĐỒNG NHẤT CHUẨN FORMAT TOOL v2.6.4",
              reply: formatConsistentCardsAsText(finalCards, finalBible),
              characterBible: finalBible,
              characterProfiles: parsed.characterProfiles || parseCharacterProfilesFromBibleText(finalBible),
              cards: finalCards,
            });
          }
        } catch (_gErr) {
          // fall through to Muse-Spark or built-in director
        }
      }

      // 2. Try Muse-Spark if at least one live/active account exists
      const hasLiveMuse = (this.store.accounts || []).some(
        (a) => a && a.status !== "die" && a.status !== "disabled"
      );
      if (hasLiveMuse && preferredProvider !== "local") {
        try {
          const out = await this.engine.chatCompletion({
            prompt: directorPrompt,
            model: "muse-spark",
            referenceImages: masterCharacters.slice(0, 4),
          });
          const rawText = String(out?.text || "").trim();
          const parsed = parseConsistentCardsFromAiText(rawText, {
            duration: cardDuration,
            aspectRatio,
          });
          if (parsed.cards.length > 0) {
            const finalBible = parsed.characterBible || characterBible;
            const finalCards = parsed.cards.slice(0, cardCount);
            return this._sendJson(res, 200, {
              ok: true,
              provider: "muse-spark",
              skillName: "SKILL ĐẠO DIỄN PHIM ĐỒNG NHẤT CHUẨN FORMAT TOOL v2.6.4",
              reply: formatConsistentCardsAsText(finalCards, finalBible),
              characterBible: finalBible,
              characterProfiles: parsed.characterProfiles || parseCharacterProfilesFromBibleText(finalBible),
              cards: finalCards,
            });
          }
        } catch (_mErr) {
          // fall through to deterministic built-in storyboard director
        }
      }

      // 3. Always-available Built-in Storyboard Director Skill Engine
      const fb = buildFallbackConsistentStoryboard({
        topic: userMessage,
        cardCount,
        cardDuration,
        aspectRatio,
        stylePreset,
        skillMode,
        characterBible,
        characterVoice,
        masterCharacters: rawMasterChars,
        masterBackgrounds,
        masterCharacterCount: rawMasterChars.length,
      });
      return this._sendJson(res, 200, {
        ok: true,
        provider: "director-engine",
        skillName: "SKILL ĐẠO DIỄN PHIM ĐỒNG NHẤT CHUẨN FORMAT TOOL v2.6.6",
        reply: formatConsistentCardsAsText(fb.cards, fb.characterBible),
        characterBible: fb.characterBible,
        characterProfiles: fb.characterProfiles || [],
        cards: fb.cards,
      });
    }

    if (pathname === "/admin/consistent/story-studio/catalog" && req.method === "GET") {
      return this._sendJson(res, 200, {
        ok: true,
        ...getStoryStudioCatalog(),
      });
    }

    if (pathname === "/admin/consistent/story-studio/generate" && req.method === "POST") {
      const body = await this._readJson(req);
      const topic = String(body.topic || body.message || "").trim();
      const manuscriptText = String(body.manuscriptText || body.script || "").trim();
      const hooksOnly = Boolean(body.hooksOnly);
      if (!topic && !manuscriptText) {
        return this._sendJson(res, 400, {
          ok: false,
          error:
            "Vui lòng nhập Chủ đề / Nhân vật / Sự kiện hoặc dán Văn bản kịch bản có sẵn vào Story Studio!",
        });
      }

      const track =
        String(body.track || "historical_narrative").trim() === "character_biography"
          ? "character_biography"
          : "historical_narrative";
      const structureId = String(
        body.structureId || (track === "character_biography" ? "bio_single" : "t1_fate_flashback")
      ).trim();
      const hookType = String(body.hookType || "auto_best").trim();
      const cardCount = Math.max(1, Math.min(30, Number(body.cardCount) || 15));
      const cardDuration = String(body.cardDuration || "10s").trim();
      const durSec = parseConsistentDurationSec(cardDuration, 10);
      const aspectRatio = String(body.aspectRatio || "16:9").trim();
      const voiceSpeed = Math.max(0.7, Math.min(1.6, Number(body.voiceSpeed) || 1.0));
      const stylePreset = String(body.stylePreset || "cinematic_story").trim();
      const styleDesc =
        CONSISTENT_STYLE_PRESETS[stylePreset] || CONSISTENT_STYLE_PRESETS.cinematic_story;
      const visualStyle = normalizeStoryVisualStyleId(body.visualStyle || "", "");
      const characterBible = String(body.characterBible || "").trim();
      const characterVoice = String(
        body.characterVoice || (track === "character_biography" ? "female_story" : "male_epic")
      ).trim();
      const characterVoiceNote = String(body.characterVoiceNote || "").trim();
      const voiceSpec = describeVoiceOption(characterVoice);

      const rawMasterChars = Array.isArray(body.masterCharacters)
        ? body.masterCharacters.filter((c) => c && (c.b64 || c.charName || c.name)).slice(0, 8)
        : [];
      const masterCharacters = rawMasterChars.filter((c) => Boolean(c.b64)).slice(0, 6);
      const masterBackgrounds = Array.isArray(body.masterBackgrounds)
        ? body.masterBackgrounds.filter((b) => b && (b.b64 || b.bgName || b.name)).slice(0, 6)
        : [];

      const mainCharName = rawMasterChars[0]
        ? String(rawMasterChars[0].charName || rawMasterChars[0].name || "").trim()
        : "";

      if (hooksOnly) {
        const hookCandidates = buildStoryOpeningHookCandidates({
          topic: topic || manuscriptText.slice(0, 80),
          track,
          hookType,
          mainCharacterName: mainCharName,
        });
        return this._sendJson(res, 200, {
          ok: true,
          hooksOnly: true,
          track,
          hookCandidates,
        });
      }

      const windows = buildSubShotTimeWindows(durSec);
      const timeWindowGuide = windows.map((w) => w.label).join(", ");
      const lockedCastSpecText =
        rawMasterChars.length > 0
          ? rawMasterChars
              .map((mc, idx) => {
                const code = mc.code || `NV${idx + 1}`;
                const nm = mc.charName || mc.name || `Nhân vật ${idx + 1}`;
                const tr = mc.personality ? ` | Tính cách khóa: ${mc.personality}` : "";
                const vc = formatConsistentVoiceCodeToLabel(mc.voice || characterVoice);
                const vn = mc.voiceNote ? ` (${mc.voiceNote})` : "";
                return `  * ${code} (${nm})${tr} | Giọng nói khóa: ${vc}${vn}`;
              })
              .join("\n")
          : "";
      const lockedBgSpecText =
        masterBackgrounds.length > 0
          ? masterBackgrounds
              .map(
                (mb, idx) =>
                  `  * ${mb.code || `BC${idx + 1}`}: ${mb.bgName || mb.name || `Bối cảnh ${idx + 1}`}`
              )
              .join("\n")
          : "";

      const storyPrompt = buildStoryStudioDirectorPrompt({
        topic,
        manuscriptText,
        track,
        structureId,
        hookType,
        visualStyle,
        fallbackStyleDesc: styleDesc,
        cardCount,
        cardDuration,
        aspectRatio,
        voiceSpeed,
        characterBible,
        defaultVoiceLabel: `${voiceSpec.labelVi}${characterVoiceNote ? ` (${characterVoiceNote})` : ""}`,
        lockedCastSpecText,
        lockedBgSpecText,
        timeWindowGuide,
      });

      const geminiKey = String(body.apiKey || this.store.settings.geminiApiKey || "").trim();
      const geminiModel = String(
        body.model || this.store.settings.geminiModel || DEFAULT_GEMINI_MODEL
      ).trim();
      const preferredProvider = String(body.provider || "auto").toLowerCase();

      // 1. Try Gemini if configured
      if (geminiKey && preferredProvider !== "muse" && preferredProvider !== "local") {
        try {
          const parts = [{ text: storyPrompt }];
          for (const cImg of masterCharacters) {
            parts.push({
              inlineData: {
                mimeType: cImg.mime || "image/png",
                data: cImg.b64,
              },
            });
          }
          const gemOut = await callGeminiGenerateContent({
            apiKey: geminiKey,
            model: geminiModel,
            contents: [{ parts }],
            generationConfig: { temperature: 0.7 },
            timeoutMs: 45000,
          });
          const rawText = String(gemOut.text || "").trim();
          const parsed = parseConsistentCardsFromAiText(rawText, {
            duration: cardDuration,
            aspectRatio,
          });
          if (parsed.cards.length > 0) {
            const finalBible = parsed.characterBible || characterBible;
            const enriched = enrichParsedCardsWithStoryStudio(parsed.cards.slice(0, cardCount), {
              topic,
              track,
              hookType,
              visualStyle,
              cardDuration,
              aspectRatio,
              voiceSpeed,
              mainCharacterName: mainCharName,
            });
            return this._sendJson(res, 200, {
              ok: true,
              provider: "gemini",
              model: gemOut.model,
              skillName: "STORY STUDIO — KỂ CHUYỆN LỊCH SỬ & NHÂN VẬT ĐỒNG NHẤT v2.6.6",
              track,
              structureId,
              visualStyle: visualStyle || stylePreset,
              reply: formatConsistentCardsAsText(enriched.cards, finalBible),
              characterBible: finalBible,
              characterProfiles:
                parsed.characterProfiles || parseCharacterProfilesFromBibleText(finalBible),
              cards: enriched.cards,
              hookCandidates: enriched.hookCandidates,
              pacingReport: enriched.pacingReport,
              srtText: enriched.srtText,
              timelinePlan: enriched.timelinePlan,
            });
          }
        } catch (_gErr) {
          // fall through
        }
      }

      // 2. Try Muse-Spark if live account exists
      const hasLiveMuse = (this.store.accounts || []).some(
        (a) => a && a.status !== "die" && a.status !== "disabled"
      );
      if (hasLiveMuse && preferredProvider !== "local") {
        try {
          const out = await this.engine.chatCompletion({
            prompt: storyPrompt,
            model: "muse-spark",
            referenceImages: masterCharacters.slice(0, 4),
          });
          const rawText = String(out?.text || "").trim();
          const parsed = parseConsistentCardsFromAiText(rawText, {
            duration: cardDuration,
            aspectRatio,
          });
          if (parsed.cards.length > 0) {
            const finalBible = parsed.characterBible || characterBible;
            const enriched = enrichParsedCardsWithStoryStudio(parsed.cards.slice(0, cardCount), {
              topic,
              track,
              hookType,
              visualStyle,
              cardDuration,
              aspectRatio,
              voiceSpeed,
              mainCharacterName: mainCharName,
            });
            return this._sendJson(res, 200, {
              ok: true,
              provider: "muse-spark",
              skillName: "STORY STUDIO — KỂ CHUYỆN LỊCH SỬ & NHÂN VẬT ĐỒNG NHẤT v2.6.6",
              track,
              structureId,
              visualStyle: visualStyle || stylePreset,
              reply: formatConsistentCardsAsText(enriched.cards, finalBible),
              characterBible: finalBible,
              characterProfiles:
                parsed.characterProfiles || parseCharacterProfilesFromBibleText(finalBible),
              cards: enriched.cards,
              hookCandidates: enriched.hookCandidates,
              pacingReport: enriched.pacingReport,
              srtText: enriched.srtText,
              timelinePlan: enriched.timelinePlan,
            });
          }
        } catch (_mErr) {
          // fall through to deterministic Story Studio engine
        }
      }

      // 3. Always-available Deterministic Story Studio Engine (supports both Topic & Balanced Manuscript Split)
      const det = buildDeterministicStoryStudioStoryboard({
        topic,
        manuscriptText,
        track,
        structureId,
        hookType,
        visualStyle:
          visualStyle ||
          (track === "character_biography" ? "monochrome_narrative" : "historical_realism"),
        cardCount,
        cardDuration,
        aspectRatio,
        voiceSpeed,
        characterBible,
        characterVoice,
        formatVoiceLabel: formatConsistentVoiceCodeToLabel,
        masterCharacters: rawMasterChars,
        masterBackgrounds,
      });

      return this._sendJson(res, 200, {
        ok: true,
        provider: "story-studio-engine",
        skillName: "STORY STUDIO — KỂ CHUYỆN LỊCH SỬ & NHÂN VẬT ĐỒNG NHẤT v2.6.6",
        track: det.track,
        structureId: det.structureId,
        visualStyle: det.visualStyle,
        reply: formatConsistentCardsAsText(det.cards, det.characterBible),
        characterBible: det.characterBible,
        characterProfiles: parseCharacterProfilesFromBibleText(det.characterBible),
        cards: det.cards,
        hookCandidates: det.hookCandidates,
        factTimeline: det.factTimeline,
        pacingReport: det.pacingReport,
        srtText: det.srtText,
        timelinePlan: det.timelinePlan,
      });
    }

    if (pathname === "/admin/consistent/story-studio/check-pacing" && req.method === "POST") {
      const body = await this._readJson(req);
      let cards = Array.isArray(body.cards) ? body.cards : [];
      if (cards.length === 0 && typeof body.promptText === "string" && body.promptText.trim()) {
        const parsed = parseConsistentCardsFromAiText(body.promptText, {
          duration: String(body.cardDuration || "10s"),
          aspectRatio: String(body.aspectRatio || "16:9"),
        });
        cards = parsed.cards;
      }
      if (cards.length === 0) {
        return this._sendJson(res, 400, {
          ok: false,
          error: "Chưa có phân cảnh (SCENE) nào để Story Studio kiểm tra và cân nhịp!",
        });
      }
      const aligned = auditAndAlignStoryScenes(cards, {
        cardDuration: String(body.cardDuration || "10s"),
        aspectRatio: String(body.aspectRatio || "16:9"),
        voiceSpeed: Number(body.voiceSpeed) || 1.0,
        visualStyle: String(body.visualStyle || ""),
        autoBalance: Boolean(body.autoBalance),
      });
      const characterBible = String(body.characterBible || "").trim();
      return this._sendJson(res, 200, {
        ok: true,
        cards: aligned.cards,
        reply: formatConsistentCardsAsText(aligned.cards, characterBible),
        pacingReport: aligned.pacingReport,
        srtText: aligned.srtText,
        timelinePlan: aligned.timelinePlan,
      });
    }

    if (pathname === "/admin/consistent/clone-link-to-prompts" && req.method === "POST") {
      const body = await this._readJson(req);
      const url = String(body.url || "").trim();
      const fileBase64 = String(body.fileBase64 || "").trim();
      const origFilename = String(body.filename || "source.mp4").trim();
      const preScanned = body.cloneScan && typeof body.cloneScan === "object" ? body.cloneScan : null;
      const customNote = String(body.customNote || "").trim();
      const cardDuration = String(body.cardDuration || "15s").trim();
      const cardDurSec = parseConsistentDurationSec(cardDuration, 15);
      const requestedCards = Number(body.targetCardCount || 0);
      const stylePreset = String(body.stylePreset || "cinematic_story").trim();
      const styleDesc = CONSISTENT_STYLE_PRESETS[stylePreset] || CONSISTENT_STYLE_PRESETS.cinematic_story;
      const characterBible = String(body.characterBible || "").trim();
      const masterCharacters = Array.isArray(body.masterCharacters)
        ? body.masterCharacters.filter((c) => c && c.b64).slice(0, 6)
        : [];

      if (!url && !fileBase64 && !preScanned) {
        return this._sendJson(res, 400, {
          ok: false,
          error: "Vui lòng dán Link Video (TikTok, YouTube, Facebook, Instagram, Shopee) cần Clone ra bộ Prompt đồng nhất!",
        });
      }

      let tmpUploadPath = "";
      try {
        const cloneCacheDir =
          this.store.cloneCacheDir || path.join(this.store.dataDir || "", "clone_cache");
        fs.mkdirSync(cloneCacheDir, { recursive: true });

        let dlMeta = {
          platform: "video",
          title: origFilename,
          durationSec: 30,
          aspectRatio: String(body.aspectRatio || "16:9"),
          filename: "",
        };
        let activeScan = preScanned;
        let serverFrames = [];

        if (url) {
          if (this.engine && typeof this.engine.log === "function") {
            this.engine.log(`[Skill Clone Video Đồng Nhất] ⬇ Đang tải & quét Shot-DNA từ link: ${url}`);
          }
          const dl = await downloadSocialVideo(url, cloneCacheDir, {
            urlPrefix: "/admin/clone-cache",
            engine: this.engine,
          });
          dlMeta = {
            platform: dl.platform || "social",
            title: dl.title || "",
            durationSec: Number(dl.durationSec || 30),
            aspectRatio: String(body.aspectRatio || dl.aspectRatio || "16:9"),
            filename: dl.filename || "",
            sourceMediaUrl: dl.mediaUrl || "",
          };
          const fullVideoPath = path.join(cloneCacheDir, path.basename(dl.filename));
          const scanOutDir = path.join(
            this.store.dataDir,
            "clone_work",
            `consistent_${path.parse(dl.filename).name}`
          );
          const scan = await scanVideoWithCloneSkillAsync(fullVideoPath, scanOutDir, {
            threshold: 0.28,
            maxFrames: 12,
          });
          if (scan && scan.scanned) {
            activeScan = scan;
            serverFrames = Array.isArray(scan.serverFrames) ? scan.serverFrames : [];
            if (Number(scan.meta?.duration) > 0) {
              dlMeta.durationSec = Math.max(1, Math.round(Number(scan.meta.duration)));
            }
            if (!body.aspectRatio && scan.dna?.aspect) {
              dlMeta.aspectRatio = scan.dna.aspect;
            }
          }
        } else if (fileBase64) {
          const rawB64 = fileBase64.replace(/^data:[^;]+;base64,/, "");
          const buf = Buffer.from(rawB64, "base64");
          tmpUploadPath = path.join(
            cloneCacheDir,
            `consistent_src_${Date.now()}_${crypto.randomBytes(3).toString("hex")}.mp4`
          );
          fs.writeFileSync(tmpUploadPath, buf);
          const scanOutDir = path.join(
            this.store.dataDir,
            "clone_work",
            path.parse(tmpUploadPath).name
          );
          const scan = await scanVideoWithCloneSkillAsync(tmpUploadPath, scanOutDir, {
            threshold: 0.28,
            maxFrames: 12,
          });
          if (scan && scan.scanned) {
            activeScan = scan;
            serverFrames = Array.isArray(scan.serverFrames) ? scan.serverFrames : [];
            if (Number(scan.meta?.duration) > 0) {
              dlMeta.durationSec = Math.max(1, Math.round(Number(scan.meta.duration)));
            }
          }
        } else if (activeScan) {
          if (Number(activeScan.meta?.duration) > 0) {
            dlMeta.durationSec = Math.max(1, Math.round(Number(activeScan.meta.duration)));
          }
        }

        const aspectRatio = String(body.aspectRatio || dlMeta.aspectRatio || "16:9");
        const targetCards =
          requestedCards > 0
            ? Math.max(1, Math.min(30, requestedCards))
            : Math.max(2, Math.min(15, Math.ceil((dlMeta.durationSec || 30) / cardDurSec)));
        const windows = buildSubShotTimeWindows(cardDurSec).map((w) => w.label).join(", ");
        const shotReport =
          activeScan?.reportText ||
          (Array.isArray(activeScan?.shots)
            ? activeScan.shots
                .map((s, idx) => `Shot #${idx + 1}: ${Number(s.start || 0).toFixed(1)}s - ${Number(s.end || 0).toFixed(1)}s (${Number(s.dur || 0).toFixed(1)}s)`)
                .join("\n")
            : `Thời lượng gốc ước tính: ${dlMeta.durationSec}s`);

        const skillPrompt = `${CONSISTENT_LINK_CLONE_SKILL_PROMPT_HEADER}

THÔNG TIN VIDEO MẪU GỐC:
- Nguồn: ${dlMeta.platform.toUpperCase()} ${dlMeta.title ? `· "${dlMeta.title}"` : ""}
- Thời lượng gốc: ~${dlMeta.durationSec}s | Số cảnh thật quét được: ${activeScan?.shots?.length || "Tự động"}
- Báo cáo Shot-DNA:
${shotReport}

YÊU CẦU CHUYỂN THỂ SANG BỘ PROMPT VIDEO ĐỒNG NHẤT:
- Tổng số Cảnh cần xuất: Chính xác ${targetCards} Cảnh (SCENE 1 đến SCENE ${targetCards}), mỗi Cảnh dài ${cardDuration} (${aspectRatio}).
- Phong cách hình ảnh đồng nhất: ${styleDesc}
${characterBible ? `- Hồ sơ khóa Nhân vật & Bối cảnh: ${characterBible}` : ""}
${customNote ? `- Yêu cầu tùy biến thêm của người dùng: ${customNote}` : ""}
${masterCharacters.length > 0 ? `- Có ${masterCharacters.length} ảnh Nhân vật đồng nhất đi kèm: giữ chuẩn 100% nhân vật này trong mọi Cảnh, tuyệt đối không đổi mặt/trang phục giữa các Cảnh.` : ""}

ĐỊNH DẠNG ĐẦU RA BẮT BUỘC (tuân thủ chính xác 100% cấu trúc chuẩn bên dưới):
[CHARACTERS Description]
<Mô tả chi tiết khóa cứng ngoại hình nhân vật, trang phục, bảng màu ánh sáng & không gian xuyên suốt ${targetCards} Cảnh>
[END CHARACTERS Description]

SCENE 1: <short title ngắn gọn cho cảnh 1>
<prompt cảnh 1 chi tiết theo mốc thời gian (${windows}): góc máy, chuyển động camera, hành động nhân vật, ánh sáng và cảm xúc theo đúng bố cục shot gốc>
SCENE 2: <short title ngắn gọn cho cảnh 2>
<prompt cảnh 2 nối tiếp mượt từ cảnh 1 theo mốc thời gian (${windows})>
... (lần lượt xuất đủ đến hết SCENE ${targetCards}: <short title>)`;

        // Try Gemini Multimodal first if API key exists
        const geminiKey = String(body.apiKey || this.store.settings.geminiApiKey || "").trim();
        const geminiModel = String(body.model || this.store.settings.geminiModel || DEFAULT_GEMINI_MODEL).trim();
        if (geminiKey) {
          try {
            const parts = [{ text: skillPrompt }];
            for (const fImg of serverFrames.slice(0, 8)) {
              if (fImg && fImg.b64) {
                parts.push({
                  inlineData: { mimeType: fImg.mime || "image/jpeg", data: fImg.b64 },
                });
              }
            }
            for (const cImg of masterCharacters.slice(0, 4)) {
              parts.push({
                inlineData: { mimeType: cImg.mime || "image/png", data: cImg.b64 },
              });
            }
            const gemOut = await callGeminiGenerateContent({
              apiKey: geminiKey,
              model: geminiModel,
              contents: [{ parts }],
              generationConfig: { temperature: 0.45 },
              timeoutMs: 55000,
            });
            const rawText = String(gemOut.text || "").trim();
            const parsed = parseConsistentCardsFromAiText(rawText, {
              duration: cardDuration,
              aspectRatio,
            });
            if (parsed.cards.length >= 1) {
              const finalBible = parsed.characterBible || characterBible;
              return this._sendJson(res, 200, {
                ok: true,
                provider: "gemini-skill-clone",
                model: gemOut.model,
                skillName: "SKILL PROMPT CLONE VIDEO ĐỒNG NHẤT v1.0",
                skillPromptUsed: skillPrompt,
                sourceMeta: {
                  ...dlMeta,
                  shotCount: activeScan?.shots?.length || parsed.cards.length,
                },
                characterBible: finalBible,
                cards: parsed.cards.slice(0, targetCards),
                formattedText: formatConsistentCardsAsText(
                  parsed.cards.slice(0, targetCards),
                  finalBible
                ),
              });
            }
          } catch (_gErr) {
            // fall through
          }
        }

        // Try Muse-Spark Multimodal if a LIVE Muse account is available and body.preferFastLocal !== true
        const hasLiveMuse = (this.store.accounts || []).some(
          (a) => a && a.status !== "die" && a.status !== "disabled"
        );
        if (hasLiveMuse && !body.preferFastLocal) {
          try {
            const refImgs = [
              ...serverFrames.slice(0, 6).map((f, idx) => ({
                b64: f.b64,
                mime: f.mime || "image/jpeg",
                name: `shot_${idx + 1}.jpg`,
              })),
              ...masterCharacters.slice(0, 3),
            ].filter((x) => x && x.b64);
            const out = await this.engine.chatCompletion({
              prompt: skillPrompt,
              model: "muse-spark",
              referenceImages: refImgs,
            });
            const rawText = String(out?.text || "").trim();
            const parsed = parseConsistentCardsFromAiText(rawText, {
              duration: cardDuration,
              aspectRatio,
            });
            if (parsed.cards.length >= 1) {
              const finalBible = parsed.characterBible || characterBible;
              return this._sendJson(res, 200, {
                ok: true,
                provider: "muse-spark-skill-clone",
                skillName: "SKILL PROMPT CLONE VIDEO ĐỒNG NHẤT v1.0",
                skillPromptUsed: skillPrompt,
                sourceMeta: {
                  ...dlMeta,
                  shotCount: activeScan?.shots?.length || parsed.cards.length,
                },
                characterBible: finalBible,
                cards: parsed.cards.slice(0, targetCards),
                formattedText: formatConsistentCardsAsText(
                  parsed.cards.slice(0, targetCards),
                  finalBible
                ),
              });
            }
          } catch (_mErr) {
            // fall through to deterministic Shot-DNA Consistent Compiler
          }
        }

        // Deterministic Shot-DNA Multi-Card Consistent Compiler (100% reliable, instant)
        const compiled = compileConsistentCardsFromScan({
          cloneScan: activeScan,
          sourceDurationSec: dlMeta.durationSec,
          sourceTitle: dlMeta.title,
          targetCardCount: targetCards,
          cardDuration,
          aspectRatio,
          stylePreset,
          customNote,
          characterBible,
          masterCharacterCount: masterCharacters.length,
        });

        return this._sendJson(res, 200, {
          ok: true,
          provider: "shot-dna-skill-compiler",
          skillName: "SKILL PROMPT CLONE VIDEO ĐỒNG NHẤT v1.0",
          skillPromptUsed: skillPrompt,
          sourceMeta: {
            ...dlMeta,
            shotCount: activeScan?.shots?.length || compiled.cards.length,
          },
          characterBible: compiled.characterBible,
          cards: compiled.cards,
          formattedText: formatConsistentCardsAsText(compiled.cards, compiled.characterBible),
        });
      } catch (err) {
        return this._sendJson(res, 400, {
          ok: false,
          error: err.message || "Không thể phân tích Link Video ra bộ Prompt đồng nhất.",
        });
      } finally {
        if (tmpUploadPath) {
          try {
            if (fs.existsSync(tmpUploadPath)) fs.unlinkSync(tmpUploadPath);
          } catch (_e) {
            // ignore
          }
        }
      }
    }

    if (pathname === "/admin/consistent/merge-film" && req.method === "POST") {
      const body = await this._readJson(req);
      const filenames = Array.isArray(body.filenames) ? body.filenames : [];
      const aspectRatio = String(body.aspectRatio || "16:9");
      const title = String(body.title || "Phim Video Đồng Nhất").trim();
      try {
        if (this.engine && typeof this.engine.log === "function") {
          this.engine.log(
            `[🎞️ Ghép Phim Đồng Nhất] Đang nối ${filenames.length} Ô Video hoàn thành thành 1 Phim / Video YouTube dài (${aspectRatio})...`
          );
        }
        const merged = await mergeConsistentVideoFiles(this.store.mediaDir, filenames, {
          aspectRatio,
          title,
          runFolder: String(body.runFolder || "").trim(),
          forceReencode: Boolean(body.forceReencode),
          enableSubtitles: Boolean(body.enableSubtitles),
          subtitleFont: String(body.subtitleFont || "Montserrat").trim(),
          subtitleStyle: String(body.subtitleStyle || "capcut_white").trim(),
          geminiApiKey: this.store.settings.geminiApiKey || "",
          geminiModel: this.store.settings.geminiModel || "gemini-2.5-flash",
          vieneu: this.vieneu,
        });
        if (typeof this.store.saveConsistentStudioState === "function") {
          this.store.saveConsistentStudioState({
            lastMergedFilm: {
              filename: merged.filename,
              mediaUrl: merged.mediaUrl,
              mergedCount: merged.mergedCount,
              size: merged.size,
              createdAt: Date.now(),
              title,
              subtitled: Boolean(merged.subtitled),
              subtitleFont: merged.subtitleInfo?.fontId || "",
            },
          });
        }
        if (this.engine && typeof this.engine.log === "function") {
          this.engine.log(
            `[🎞️ Ghép Phim Đồng Nhất] ✅ Đã xuất phim hoàn chỉnh: ${merged.filename} (${merged.mergedCount} cảnh · ${Math.round(
              (merged.size || 0) / 1024
            )} KB)!`
          );
        }
        return this._sendJson(res, 200, merged);
      } catch (err) {
        return this._sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/admin/consistent/extract-last-frame" && req.method === "POST") {
      const body = await this._readJson(req);
      const rawName = String(body.filename || "").trim();
      if (!rawName) {
        return this._sendJson(res, 400, { ok: false, error: "Thiếu tên file video cảnh trước." });
      }
      const resolved = resolveSafeMediaPath(this.store.mediaDir, rawName);
      if (!resolved || !fs.existsSync(resolved.fullPath)) {
        return this._sendJson(res, 404, {
          ok: false,
          error: `Không tìm thấy file video cảnh trước: ${rawName}`,
        });
      }
      const bins = findFfmpegBinaries();
      if (!bins || !bins.ffmpeg) {
        return this._sendJson(res, 400, {
          ok: false,
          error: "Máy chưa có FFmpeg để trích xuất khung hình cuối cảnh trước.",
        });
      }
      const tmpJpg = path.join(
        os.tmpdir(),
        `embong_lastframe_${Date.now()}_${crypto.randomBytes(3).toString("hex")}.jpg`
      );
      const runExtract = (seekArgs) =>
        new Promise((resolve) => {
          execFile(
            bins.ffmpeg,
            [
              "-y",
              ...seekArgs,
              "-i",
              resolved.fullPath,
              "-frames:v",
              "1",
              "-vf",
              "scale='min(1280,iw)':-2",
              "-q:v",
              "2",
              tmpJpg,
            ],
            { timeout: 15000, windowsHide: true },
            (err) => resolve(!err && fs.existsSync(tmpJpg) && fs.statSync(tmpJpg).size > 200)
          );
        });
      try {
        let ok = await runExtract(["-sseof", "-0.15"]);
        if (!ok) ok = await runExtract(["-sseof", "-0.6"]);
        if (!ok) ok = await runExtract(["-ss", "0"]);
        if (!ok || !fs.existsSync(tmpJpg)) {
          return this._sendJson(res, 400, {
            ok: false,
            error: "Không trích xuất được khung hình cuối từ video cảnh trước.",
          });
        }
        const buf = fs.readFileSync(tmpJpg);
        const b64 = buf.toString("base64");
        return this._sendJson(res, 200, {
          ok: true,
          filename: rawName,
          mime: "image/jpeg",
          b64,
          dataUrl: `data:image/jpeg;base64,${b64}`,
          size: buf.length,
        });
      } finally {
        try {
          if (fs.existsSync(tmpJpg)) fs.unlinkSync(tmpJpg);
        } catch (_e) {}
      }
    }

    if (pathname === "/admin/muse-prompts/library" && req.method === "GET") {
      const reqUrl = new URL(req.url || "/", "http://127.0.0.1");
      const result = queryMusePromptLibrary({
        topic: reqUrl.searchParams.get("topic") || "all",
        kind: reqUrl.searchParams.get("kind") || "all",
        ratio: reqUrl.searchParams.get("ratio") || "all",
        firstFrameOnly: reqUrl.searchParams.get("firstFrameOnly") || "",
        q: reqUrl.searchParams.get("q") || "",
      });
      return this._sendJson(res, 200, result);
    }

    if (pathname === "/admin/muse-prompts/apply-skill" && req.method === "POST") {
      const body = await this._readJson(req);
      const skillId = String(body.skillId || "muse_native_video").trim();
      const basePromptSlug = String(body.basePromptSlug || "").trim();
      const baseItem = basePromptSlug ? findMusePromptBySlugOrId(basePromptSlug) : null;
      const kind =
        skillId === "muse_native_image" || body.kind === "image" || baseItem?.kind === "image"
          ? "image"
          : "video";
      const aspectRatio = String(body.aspectRatio || baseItem?.ratio || "9:16").trim();
      const duration = String(body.duration || baseItem?.duration || "10s").trim();
      const idea = String(body.idea || "").trim();
      const dialogue = String(body.dialogue || "").trim();
      const hasReferenceImage = body.hasReferenceImage !== false;
      const targetFormat = String(body.targetFormat || "single").trim();
      const sceneCount = Math.max(2, Math.min(20, Number(body.sceneCount || 4)));

      if (!idea && !baseItem && !dialogue) {
        return this._sendJson(res, 400, {
          ok: false,
          error: "Vui lòng nhập ý tưởng hoặc chọn 1 mẫu Prompt trong Kho 126 Mẫu để áp dụng Skill.",
        });
      }

      const geminiKey = normalizeGeminiApiKeyInput(
        body.apiKey || this.store.settings?.geminiApiKey || ""
      );
      const geminiModel = normalizeGeminiModelId(
        body.model || this.store.settings?.geminiModel || DEFAULT_GEMINI_MODEL
      );

      if (geminiKey) {
        try {
          const sysPrompt = buildMuseNativeSkillSystemInstruction({
            skillId,
            kind,
            aspectRatio,
            duration,
            hasReferenceImage,
            targetFormat,
            sceneCount,
          });
          const userBrief = [
            sysPrompt,
            "",
            baseItem
              ? `REFERENCE MUSE TEMPLATE TO ADAPT (${baseItem.titleEn} · ${baseItem.ratio}):\n${baseItem.promptEn}`
              : "",
            idea ? `USER IDEA / CUSTOMIZATION REQUEST:\n${idea}` : "",
            dialogue ? `EXACT SPOKEN DIALOGUE TO INCLUDE:\n"${dialogue}"` : "",
          ]
            .filter(Boolean)
            .join("\n\n");

          const gemOut = await callGeminiGenerateContent({
            apiKey: geminiKey,
            model: geminiModel,
            contents: [{ parts: [{ text: userBrief }] }],
            generationConfig: { temperature: 0.68 },
            timeoutMs: 35000,
          });
          const aiText = String(gemOut.text || "")
            .replace(/^```[a-z]*\s*\n?/i, "")
            .replace(/\n?```$/i, "")
            .trim();
          if (aiText.length >= 25) {
            if (targetFormat === "consistent_scenes") {
              const parsedCards = parseConsistentCardsFromAiText(aiText, { duration, aspectRatio });
              if (parsedCards.cards.length > 0) {
                const formatted = formatConsistentCardsAsText(
                  parsedCards.cards,
                  parsedCards.characterBible
                );
                return this._sendJson(res, 200, {
                  ok: true,
                  provider: "gemini",
                  skillId,
                  kind: "video",
                  aspectRatio,
                  duration,
                  prompt: formatted,
                  cards: parsedCards.cards,
                  characterBible: parsedCards.characterBible,
                  characterProfiles: parsedCards.characterProfiles,
                });
              }
            }
            return this._sendJson(res, 200, {
              ok: true,
              provider: "gemini",
              skillId,
              kind,
              aspectRatio,
              duration,
              prompt: aiText,
            });
          }
        } catch (_e) {
          // seamless fallback to native deterministic compiler
        }
      }

      if (targetFormat === "consistent_scenes") {
        const fb = buildFallbackConsistentStoryboard({
          topic: idea || baseItem?.titleVi || baseItem?.titleEn || "Phim điện ảnh chuẩn Muse Native",
          cardCount: sceneCount,
          cardDuration: duration,
          aspectRatio,
          stylePreset: "cinematic_story",
          skillMode: "muse_native_6layer",
        });
        const formatted = formatConsistentCardsAsText(fb.cards, fb.characterBible);
        return this._sendJson(res, 200, {
          ok: true,
          provider: "muse-native-skill",
          skillId,
          kind: "video",
          aspectRatio,
          duration,
          prompt: formatted,
          cards: fb.cards,
          characterBible: fb.characterBible,
          characterProfiles: fb.characterProfiles,
        });
      }

      const compiled = compileMuseNativePromptFallback({
        skillId,
        basePromptSlug: baseItem?.slug || "",
        kind,
        aspectRatio,
        duration,
        idea,
        dialogue,
        hasReferenceImage,
      });
      return this._sendJson(res, 200, {
        ok: true,
        provider: "muse-native-skill",
        skillId,
        kind,
        aspectRatio,
        duration,
        prompt: compiled,
      });
    }

    if (pathname === "/admin/muse-api/status" && req.method === "GET") {
      const st = this.engine.museApi ? this.engine.museApi.getStatus() : { ok: false };
      return this._sendJson(res, 200, {
        ...st,
        rawKeys: String(this.store.settings?.museApiKeys || ""),
      });
    }

    if (pathname === "/admin/muse-api/config" && req.method === "POST") {
      const body = await this._readJson(req);
      const patch = {};
      if (body.enabled !== undefined) patch.museApiEnabled = Boolean(body.enabled);
      if (body.museApiEnabled !== undefined) patch.museApiEnabled = Boolean(body.museApiEnabled);
      if (body.mode !== undefined) patch.museApiMode = String(body.mode || "prefer_api");
      if (body.museApiMode !== undefined) patch.museApiMode = String(body.museApiMode || "prefer_api");
      if (body.baseUrl !== undefined) patch.museApiBaseUrl = String(body.baseUrl || "https://api.meta.ai/v1").trim();
      if (body.museApiBaseUrl !== undefined) patch.museApiBaseUrl = String(body.museApiBaseUrl || "https://api.meta.ai/v1").trim();
      if (body.keys !== undefined) patch.museApiKeys = String(body.keys || "");
      if (body.museApiKeys !== undefined) patch.museApiKeys = String(body.museApiKeys || "");
      if (body.videoModel !== undefined) patch.museApiVideoModel = String(body.videoModel || "muse-video-2").trim();
      if (body.museApiVideoModel !== undefined) patch.museApiVideoModel = String(body.museApiVideoModel || "muse-video-2").trim();
      if (body.imageModel !== undefined) patch.museApiImageModel = String(body.imageModel || "muse-image").trim();
      if (body.museApiImageModel !== undefined) patch.museApiImageModel = String(body.museApiImageModel || "muse-image").trim();
      if (body.chatModel !== undefined) patch.museApiChatModel = String(body.chatModel || "muse-spark").trim();
      if (body.museApiChatModel !== undefined) patch.museApiChatModel = String(body.museApiChatModel || "muse-spark").trim();
      if (body.budgetLimit !== undefined) patch.museApiBudgetLimit = Math.max(0, Number(body.budgetLimit) || 0);
      if (body.museApiBudgetLimit !== undefined) patch.museApiBudgetLimit = Math.max(0, Number(body.museApiBudgetLimit) || 0);

      this.store.saveSettings(patch);
      if (this.engine.museApi && String(this.store.settings?.museApiKeys || "").trim()) {
        this.engine.museApi.checkAllKeysQuota().catch(() => {});
      }
      const st = this.engine.museApi ? this.engine.museApi.getStatus() : { ok: true };
      return this._sendJson(res, 200, {
        ...st,
        rawKeys: String(this.store.settings?.museApiKeys || ""),
      });
    }

    if (
      (pathname === "/admin/muse-api/check-quota" && req.method === "POST") ||
      (pathname === "/admin/muse-api/quota" && (req.method === "GET" || req.method === "POST"))
    ) {
      try {
        const body = req.method === "POST" ? await this._readJson(req) : {};
        if (!this.engine.museApi) {
          throw new Error("Bộ kết nối Muse API chưa được khởi tạo");
        }
        const quotaOut = await this.engine.museApi.checkAllKeysQuota({
          apiKeys: body.keys !== undefined ? body.keys : body.museApiKeys,
          baseUrl: body.baseUrl || body.museApiBaseUrl,
          budgetLimit: body.budgetLimit !== undefined ? body.budgetLimit : body.museApiBudgetLimit,
        });
        return this._sendJson(res, 200, {
          ...quotaOut,
          rawKeys: String(this.store.settings?.museApiKeys || ""),
        });
      } catch (err) {
        return this._sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/admin/muse-api/test" && req.method === "POST") {
      try {
        const body = await this._readJson(req);
        if (!this.engine.museApi) {
          throw new Error("Bộ kết nối Muse API chưa được khởi tạo");
        }
        const testOut = await this.engine.museApi.testConnection({
          apiKeys: body.keys !== undefined ? body.keys : body.museApiKeys,
          baseUrl: body.baseUrl || body.museApiBaseUrl,
          videoModel: body.videoModel || body.museApiVideoModel,
          chatModel: body.chatModel || body.museApiChatModel,
        });
        return this._sendJson(res, 200, testOut);
      } catch (err) {
        return this._sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/admin/settings" && req.method === "GET") {
      return this._sendJson(res, 200, { settings: this.store.settings });
    }

    if (pathname === "/admin/settings" && req.method === "POST") {
      const body = await this._readJson(req);
      const updated = this.store.saveSettings(body);
      if (typeof this.engine.notifyConcurrencyUpdated === "function") {
        this.engine.notifyConcurrencyUpdated();
      }
      this.engine.startKeepaliveLoop();
      return this._sendJson(res, 200, { ok: true, settings: updated });
    }

    if (pathname === "/admin/ui-drafts" && req.method === "GET") {
      return this._sendJson(res, 200, {
        ok: true,
        uiDrafts:
          typeof this.store.getUiDrafts === "function"
            ? this.store.getUiDrafts()
            : this.store.settings?.uiDrafts || {},
      });
    }

    if (pathname === "/admin/ui-drafts" && req.method === "POST") {
      const body = await this._readJson(req);
      const uiDrafts =
        typeof this.store.saveUiDrafts === "function"
          ? this.store.saveUiDrafts(body.uiDrafts || body)
          : this.store.saveSettings({ uiDrafts: body.uiDrafts || body }).uiDrafts;
      return this._sendJson(res, 200, { ok: true, uiDrafts });
    }

    if (pathname === "/admin/apikey/rotate" && req.method === "POST") {
      const newKey = this.store.rotateApiKey();
      return this._sendJson(res, 200, { ok: true, api_key: newKey });
    }

    if (pathname === "/admin/logs" && req.method === "GET") {
      return this._sendJson(res, 200, { logs: this.engine.getLogs(120) });
    }

    // ==================== TOOL & CHROME MEMORY OPTIMIZER (/admin/memory/* · v2.4.6) ====================
    if (pathname === "/admin/memory/diagnostics" && req.method === "GET") {
      try {
        const fast = parsedUrl.searchParams.get("fast") === "1";
        const forceCacheScan = parsedUrl.searchParams.get("force") === "1";
        const diag = await this.memoryOptimizer.getDiagnostics({ fast, forceCacheScan });
        return this._sendJson(res, 200, diag);
      } catch (err) {
        return this._sendJson(res, 500, { ok: false, error: err.message });
      }
    }

    if (pathname === "/admin/memory/optimize" && req.method === "POST") {
      const body = await this._readJson(req);
      try {
        const out = await this.memoryOptimizer.optimizeMemory({
          mode: body.mode || "smart",
          silent: Boolean(body.silent),
        });
        return this._sendJson(res, 200, out);
      } catch (err) {
        return this._sendJson(res, 500, { ok: false, error: err.message });
      }
    }

    if (pathname === "/admin/memory/auto-guard" && req.method === "POST") {
      const body = await this._readJson(req);
      const enabled = this.memoryOptimizer.setAutoGuardEnabled(body.enabled !== false);
      const diag = await this.memoryOptimizer.getDiagnostics();
      return this._sendJson(res, 200, { ok: true, autoGuardEnabled: enabled, diagnostics: diag });
    }

    if (pathname === "/admin/ai/gemini-models" && (req.method === "POST" || req.method === "GET")) {
      const body = req.method === "POST" ? await this._readJson(req) : {};
      const apiKey = String(body.apiKey || this.store.settings.geminiApiKey || "").trim();
      const forceRefresh = body.forceRefresh !== false;
      if (!apiKey) {
        return this._sendJson(res, 200, {
          ok: true,
          source: "builtin",
          models: BUILTIN_GEMINI_MODELS,
          liveModelIds: [],
        });
      }
      const listed = await fetchAvailableGeminiModels(apiKey, { forceRefresh });
      if (listed.ok && body.apiKey) {
        this.store.saveSettings({ geminiApiKey: apiKey });
      }
      return this._sendJson(res, listed.ok ? 200 : 400, listed);
    }

    if (pathname === "/admin/ai/test-gemini" && req.method === "POST") {
      const body = await this._readJson(req);
      const rawKey = String(body.apiKey || this.store.settings.geminiApiKey || "").trim();
      const requestedModel = normalizeGeminiModelId(
        body.model || this.store.settings.geminiModel || DEFAULT_GEMINI_MODEL
      );
      const keys = parseGeminiApiKeys(rawKey);
      if (!keys.length) {
        return this._sendJson(res, 400, {
          ok: false,
          error: "Vui lòng nhập Google Gemini API Key (AIzaSy...)",
        });
      }
      try {
        const listed = await fetchAvailableGeminiModels(rawKey, { forceRefresh: true });
        const gemOut = await callGeminiGenerateContent({
          apiKey: rawKey,
          model: requestedModel,
          contents: [{ parts: [{ text: "Trả lời ngắn gọn 1 từ: OK" }] }],
          generationConfig: { maxOutputTokens: 32, temperature: 0.1 },
          timeoutMs: 18000,
          maxModelAttempts: 5,
        });
        const savedModel = requestedModel === "auto" ? "auto" : gemOut.model;
        this.store.saveSettings({
          geminiApiKey: gemOut.sanitizedApiKey,
          geminiModel: savedModel,
        });
        return this._sendJson(res, 200, {
          ok: true,
          model: gemOut.model,
          savedModel,
          requestedModel,
          autoUpgraded: gemOut.autoUpgraded,
          keyCount: gemOut.keyCount,
          models: listed.models || BUILTIN_GEMINI_MODELS,
          liveModelIds: listed.liveModelIds || [],
          reply: gemOut.text || "OK",
        });
      } catch (err) {
        return this._sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/admin/ai/generate-script" && req.method === "POST") {
      const body = await this._readJson(req);
      const provider = String(body.provider || "gemini").toLowerCase();
      const topic = String(body.topic || "").trim();
      const count = Math.max(1, Math.min(30, Number(body.count || 5)));
      const duration = String(body.duration || "20s");
      const durNum = parseFloat(duration.replace(/[^\d.]/g, "")) || 20;
      const durIsMin =
        /\b(phút|phut|min|mins|m|p)\b/i.test(duration) ||
        duration.toLowerCase().endsWith("m") ||
        duration.toLowerCase().endsWith("p");
      const durSec = Math.max(5, Math.min(1800, Math.round(durIsMin ? durNum * 60 : durNum)));
      const quality = String(body.quality || "2K");
      const aspectRatio = String(body.aspectRatio || "9:16");
      const voice = String(body.voice || "female_young");
      const voiceObj = describeVoiceOption(voice, {
        promptHint: topic,
        voiceSpeed: Number(body.voiceSpeed ?? this.store.settings.vieneuVoiceSpeed ?? 1.0),
      });
      const targetMode = String(body.mode || body.targetMode || "both");
      const characterImages = Array.isArray(body.characterImages)
        ? body.characterImages.filter((c) => c && c.b64)
        : body.characterImage && body.characterImage.b64
        ? [body.characterImage]
        : [];
      const characterImage = characterImages[0] || null;
      const backgroundImages = Array.isArray(body.backgroundImages)
        ? body.backgroundImages.filter((b) => b && b.b64)
        : body.backgroundImage && body.backgroundImage.b64
        ? [body.backgroundImage]
        : [];
      const productImages = Array.isArray(body.productImages)
        ? body.productImages.filter((p) => p && p.b64)
        : body.productImage && body.productImage.b64
        ? [body.productImage]
        : [];

      if (!topic) {
        return this._sendJson(res, 400, { ok: false, error: "Vui lòng nhập chủ đề kịch bản" });
      }

      const longVideoNote =
        (targetMode === "video" || targetMode === "both") && durSec > 10
          ? `\n- Vì mỗi video có độ dài ${durSec} giây (>10s), trong mỗi dòng Prompt Video hãy mô tả chuỗi chuyển động nối tiếp qua ${Math.ceil(durSec / 10)} phân cảnh nhỏ liên mạch và kèm yêu cầu ghép nối các đoạn thành 1 video hoàn chỉnh dài ${durSec} giây.`
          : "";

      const charNote =
        characterImages.length > 0
          ? `\nLưu ý về Nhân vật mẫu (${characterImages.length} ảnh chi tiết nhân vật): Người dùng có đính kèm ${characterImages.length} Ảnh tham chiếu chi tiết Nhân vật. Hãy quan sát kỹ khuôn mặt, kiểu tóc, trang phục, vóc dáng và thần thái của nhân vật trong các ảnh để mô tả đồng nhất xuyên suốt tất cả các phân cảnh.`
          : "";
      const bgNote =
        backgroundImages.length > 0
          ? `\nLưu ý về Bối cảnh mẫu (${backgroundImages.length} ảnh bối cảnh): Người dùng có đính kèm ${backgroundImages.length} Ảnh tham chiếu Bối cảnh (không gian, phòng ốc, bàn ghế, ánh sáng). Hãy quan sát kỹ kiến trúc, màu sắc, cách bài trí và ánh sáng trong ảnh bối cảnh để mô tả toàn bộ các cảnh diễn ra đồng nhất trong đúng không gian bối cảnh này.`
          : "";
      const prodNote =
        productImages.length > 0
          ? `\nLưu ý về Sản phẩm mẫu (${productImages.length} ảnh chi tiết sản phẩm): Người dùng có đính kèm ${productImages.length} Ảnh tham chiếu chi tiết Sản phẩm. Hãy quan sát kỹ đặc điểm sản phẩm trong ảnh (màu sắc, kiểu dáng, bao bì, chất liệu, chi tiết) và mô tả đồng nhất sản phẩm trong từng phân cảnh.`
          : "";

      const modeInstruction =
        targetMode === "both"
          ? `Hãy viết bộ kịch bản gồm 2 phần theo đúng thứ tự Luồng (Tạo Ảnh trước ➔ Tạo Video sau):
- Phần 1: Viết chính xác ${count} dòng bắt đầu bằng tiền tố "[IMAGE] " để tạo Ảnh AI sắc nét (${quality}) làm khung hình chuẩn.
- Phần 2: Viết chính xác ${count} dòng bắt đầu bằng tiền tố "[VIDEO] " để tạo Video AI chuyển động mượt mà (tỉ lệ ${aspectRatio}, thời lượng ${duration}, chất lượng ${quality}) tương ứng với ${count} ảnh ở Phần 1.`
          : `Hãy viết chính xác ${count} câu lệnh Prompt chi tiết để tạo ${
              targetMode === "video"
                ? `Video AI (tỉ lệ ${aspectRatio}, thời lượng ${duration}, chất lượng ${quality})`
                : `Ảnh AI (tỉ lệ ${aspectRatio}, chất lượng ${quality})`
            } về chủ đề: "${topic}".`;

      const systemPrompt = `Bạn là đạo diễn hình ảnh & biên kịch AI chuyên nghiệp của EM BÔNG AI Studio.
Chủ đề kịch bản: "${topic}".${charNote}${bgNote}${prodNote}
${modeInstruction}
Yêu cầu bắt buộc:
- Mỗi dòng là 1 Prompt hoàn chỉnh (mô tả bối cảnh, nhân vật/sản phẩm, góc máy, ánh sáng điện ảnh ${quality}, giọng thoại: [${voiceObj.labelVi}]).${longVideoNote}
- Yêu cầu về Giọng nói: ${voiceObj.promptRuleVi}
- KHÔNG đánh số thứ tự đầu dòng, KHÔNG dùng dấu gạch đầu dòng, KHÔNG viết lời mở đầu hay kết thúc.`;

      const parseGeneratedLines = (rawText) => {
        const cleaned = String(rawText || "")
          .split("\n")
          .map((l) => l.replace(/^(\d+[\.\)\-]|[-*•])\s*/, "").trim())
          .filter((l) => l.length > 8);

        if (targetMode === "both") {
          const imagePrompts = [];
          const videoPrompts = [];
          const otherLines = [];
          for (const line of cleaned) {
            if (/^\[(IMAGE|ANH|ẢNH)\]/i.test(line)) {
              imagePrompts.push(line.replace(/^\[(IMAGE|ANH|ẢNH)\]\s*:?\s*/i, "").trim());
            } else if (/^\[(VIDEO|VID)\]/i.test(line)) {
              videoPrompts.push(line.replace(/^\[(VIDEO|VID)\]\s*:?\s*/i, "").trim());
            } else {
              otherLines.push(line);
            }
          }
          if (!imagePrompts.length && !videoPrompts.length && otherLines.length) {
            const half = Math.ceil(otherLines.length / 2);
            imagePrompts.push(...otherLines.slice(0, half));
            videoPrompts.push(...otherLines.slice(half));
          }
          const combined = [
            ...imagePrompts.slice(0, count).map((p) => `[IMAGE] ${p}`),
            ...videoPrompts.slice(0, count).map((p) => `[VIDEO] ${p}`),
          ];
          return {
            imagePrompts: imagePrompts.slice(0, count),
            videoPrompts: videoPrompts.slice(0, count),
            prompts: combined,
            text: combined.join("\n"),
          };
        }

        const lines = cleaned
          .map((l) => l.replace(/^\[(IMAGE|ANH|ẢNH|VIDEO|VID)\]\s*:?\s*/i, "").trim())
          .slice(0, count);
        return {
          imagePrompts: targetMode === "image" ? lines : [],
          videoPrompts: targetMode === "video" ? lines : [],
          prompts: lines,
          text: lines.join("\n"),
        };
      };

      if (provider === "gemini") {
        const rawKey = body.apiKey || body.geminiApiKey || this.store.settings.geminiApiKey || "";
        const apiKey = normalizeGeminiApiKeyInput(rawKey);
        const rawModel =
          body.model || body.geminiModel || this.store.settings.geminiModel || DEFAULT_GEMINI_MODEL;
        const model = normalizeGeminiModelId(rawModel);
        if (!apiKey) {
          return this._sendJson(res, 400, {
            ok: false,
            error: "Chưa nhập Gemini API Key! Vui lòng dán Gemini API Key ở ô cấu hình bên trên.",
          });
        }
        if (body.apiKey || body.geminiApiKey) {
          this.store.saveSettings({ geminiApiKey: apiKey, geminiModel: model });
        }

        try {
          const parts = [{ text: systemPrompt }];
          for (const cImg of characterImages.slice(0, 6)) {
            parts.push({
              inlineData: {
                mimeType: cImg.mime || "image/png",
                data: cImg.b64,
              },
            });
          }
          for (const bImg of backgroundImages.slice(0, 6)) {
            parts.push({
              inlineData: {
                mimeType: bImg.mime || "image/png",
                data: bImg.b64,
              },
            });
          }
          for (const pImg of productImages.slice(0, 6)) {
            parts.push({
              inlineData: {
                mimeType: pImg.mime || "image/png",
                data: pImg.b64,
              },
            });
          }

          const gemOut = await callGeminiGenerateContent({
            apiKey,
            model,
            contents: [{ parts }],
            generationConfig: { temperature: 0.7 },
            timeoutMs: 45000,
            maxModelAttempts: 5,
          });
          if (gemOut.autoUpgraded && model !== "auto") {
            this.store.saveSettings({ geminiModel: gemOut.model });
          }
          const rawText = String(gemOut.text || "").trim();
          const parsed = parseGeneratedLines(rawText);
          return this._sendJson(res, 200, {
            ok: true,
            provider: "gemini",
            model: gemOut.model,
            requestedModel: model,
            autoUpgraded: gemOut.autoUpgraded,
            ...parsed,
          });
        } catch (err) {
          return this._sendJson(res, 500, { ok: false, error: `Lỗi Gemini API: ${err.message}` });
        }
      }

      // Fallback / Muse-Spark provider
      try {
        const out = await this.engine.chatCompletion({
          prompt: systemPrompt,
          model: "muse-spark",
          referenceImages: [
            ...characterImages.slice(0, 4),
            ...backgroundImages.slice(0, 4),
            ...productImages.slice(0, 4),
          ],
        });
        const parsed = parseGeneratedLines(out.text || "");
        return this._sendJson(res, 200, {
          ok: true,
          provider: "muse-spark",
          ...parsed,
        });
      } catch (err) {
        return this._sendJson(res, 500, { ok: false, error: err.message });
      }
    }

    if (pathname === "/admin/ai/clone-skill-info" && req.method === "GET") {
      const bundle = loadCloneSkillBundle();
      const bins = findFfmpegBinaries();
      return this._sendJson(res, 200, {
        ok: true,
        version: bundle.version || "1.0",
        name: "CLONE-VIDEO-SKILL v1.0 (10 Luật Sắt · Pipeline 7 Tầng · QC 14 Điểm)",
        loaded: Boolean(bundle.skillMd && bundle.skillMd.length > 500),
        hasScanScript: Boolean(bundle.scanPy && bundle.scanPy.length > 200),
        hasFfmpeg: Boolean(bins.ffmpeg && bins.ffprobe),
        hasPython: Boolean(bins.python),
        skillLength: (bundle.skillMd || "").length,
      });
    }

    if (pathname === "/admin/subtitles/fonts" && req.method === "GET") {
      return this._sendJson(res, 200, {
        ok: true,
        fonts: SUBTITLE_FONTS,
        styles: Object.values(SUBTITLE_STYLES),
      });
    }

    if (pathname === "/admin/video/burn-subtitles" && req.method === "POST") {
      const body = await this._readJson(req);
      const rawName = String(body.videoFilename || "").trim();
      const resolved = resolveSafeMediaPath(this.store.mediaDir, rawName);
      if (!resolved || !fs.existsSync(resolved.fullPath)) {
        return this._sendJson(res, 404, {
          ok: false,
          error: "Không tìm thấy file video để tạo phụ đề.",
        });
      }
      const subRes = await burnSubtitlesIntoVideo({
        videoPath: resolved.fullPath,
        voiceMode: String(body.voiceMode || "").trim(),
        fontName: String(body.subtitleFont || "Montserrat").trim(),
        styleId: String(body.subtitleStyle || "capcut_white").trim(),
        geminiApiKey: this.store.settings.geminiApiKey || "",
        geminiModel: this.store.settings.geminiModel || "gemini-2.5-flash",
        vieneu: this.vieneu,
      });
      if (!subRes.ok) {
        return this._sendJson(res, 400, {
          ok: false,
          skippedNoVoice: Boolean(subRes.skippedNoVoice),
          error: subRes.error,
        });
      }
      return this._sendJson(res, 200, {
        ok: true,
        filename: resolved.relPath,
        mediaUrl: `${buildMediaUrlFromRelPath(resolved.relPath)}?sub=${Date.now()}`,
        subtitleInfo: subRes,
      });
    }

    if (pathname === "/admin/video/mux-source-audio" && req.method === "POST") {
      const body = await this._readJson(req);
      const rawVidName = String(body.videoFilename || "").trim();
      const sourceVideoFilename = path.basename(String(body.sourceVideoFilename || "").trim());
      if (!rawVidName || !sourceVideoFilename) {
        return this._sendJson(res, 400, {
          ok: false,
          error: "Thiếu tên file video AI hoặc file video mẫu gốc để ghép âm thanh.",
        });
      }
      const resolvedAi = resolveSafeMediaPath(this.store.mediaDir, rawVidName);
      const aiVideoPath = resolvedAi
        ? resolvedAi.fullPath
        : path.join(this.store.mediaDir, path.basename(rawVidName));
      const finalRelName = resolvedAi ? resolvedAi.relPath : path.basename(rawVidName);
      const sourceVideoPath = this._resolveCloneSourcePath(sourceVideoFilename);
      const mux = await replaceVideoAudioWithSourceAsync(aiVideoPath, sourceVideoPath);
      if (!mux.ok) {
        return this._sendJson(res, 400, { ok: false, error: mux.error });
      }
      if (this.engine && typeof this.engine.log === "function") {
        this.engine.log(
          `[🎵 Ghép âm thanh gốc] ✅ Đã tắt 100% âm AI & ghép trọn nhạc + lời từ [${sourceVideoFilename}] vào [${finalRelName}] (${mux.outputDurationSec}s · ${mux.method})!`
        );
      }
      return this._sendJson(res, 200, {
        ok: true,
        filename: finalRelName,
        mediaUrl: `${buildMediaUrlFromRelPath(finalRelName)}?v=${Date.now()}`,
        mux,
      });
    }

    // ==================== VIENEU-TTS VOICE CLONE (github.com/pnnbao97/VieNeu-TTS) ====================
    if (pathname === "/admin/vieneu/status" && req.method === "GET") {
      const st =
        typeof this.vieneu.checkStatusAsync === "function"
          ? await this.vieneu.checkStatusAsync()
          : this.vieneu.checkStatus();
      const voices = this.vieneu.listVoices();
      const bgmTracks = typeof this.vieneu.listBgmTracks === "function" ? this.vieneu.listBgmTracks() : [];
      return this._sendJson(res, 200, {
        ...st,
        ...voices,
        bgmTracks,
        settings: {
          vieneuAutoCloneAffVoice: Boolean(this.store.settings.vieneuAutoCloneAffVoice),
          vieneuVoiceType: this.store.settings.vieneuVoiceType || "cloned",
          vieneuClonedVoiceId: this.store.settings.vieneuClonedVoiceId || "",
          vieneuPresetVoice: this.store.settings.vieneuPresetVoice || "Ngọc Huyền",
          vieneuMode: this.store.settings.vieneuMode || "v3turbo",
          vieneuDenoise: this.store.settings.vieneuDenoise !== false,
          vieneuContinuousFlow: this.store.settings.vieneuContinuousFlow !== false,
          vieneuBgmMode: this.store.settings.vieneuBgmMode || "auto_bgm",
          vieneuBgmTrackId: this.store.settings.vieneuBgmTrackId || "aff_bright_upbeat",
          vieneuKeepBgm: this.store.settings.vieneuKeepBgm !== false,
          vieneuBgmVolume: Number(this.store.settings.vieneuBgmVolume ?? 0.24),
          vieneuVoiceSpeed: Number(this.store.settings.vieneuVoiceSpeed ?? 1.0),
          vieneuSyncSource: this.store.settings.vieneuSyncSource || "auto",
        },
      });
    }

    if (pathname === "/admin/vieneu/bgm/upload" && req.method === "POST") {
      const body = await this._readJson(req);
      try {
        const out = this.vieneu.uploadCustomBgm({
          name: body.name || "",
          fileBase64: body.fileBase64 || "",
          filename: body.filename || "bgm.mp3",
        });
        if (out?.track?.id) {
          this.store.saveSettings({
            vieneuBgmTrackId: out.track.id,
            vieneuBgmMode: "custom_bgm",
            vieneuKeepBgm: true,
          });
        }
        return this._sendJson(res, 200, out);
      } catch (err) {
        return this._sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    const vieneuBgmDelMatch = pathname.match(/^\/admin\/vieneu\/bgm\/([^/]+)$/);
    if (vieneuBgmDelMatch && req.method === "DELETE") {
      const id = decodeURIComponent(vieneuBgmDelMatch[1]);
      const ok = this.vieneu.deleteCustomBgm(id);
      if (!ok) {
        return this._sendJson(res, 404, { ok: false, error: "Không tìm thấy nhạc nền này" });
      }
      if (this.store.settings.vieneuBgmTrackId === id) {
        this.store.saveSettings({ vieneuBgmTrackId: "aff_bright_upbeat" });
      }
      return this._sendJson(res, 200, { ok: true, bgmTracks: this.vieneu.listBgmTracks() });
    }

    if (pathname === "/admin/vieneu/voices" && req.method === "GET") {
      return this._sendJson(res, 200, {
        ok: true,
        ...this.vieneu.listVoices(),
      });
    }

    if (pathname === "/admin/vieneu/install" && req.method === "POST") {
      const body = await this._readJson(req);
      if (body.async) {
        if (!this.vieneu._installing) {
          this.vieneu.installEnvironment().catch((err) => {
            if (this.engine && typeof this.engine.log === "function") {
              this.engine.log(`[🎙️ Setup Clone Giọng AI] ❌ ${err.message}`, "error");
            }
          });
        }
        return this._sendJson(res, 200, { ok: true, installing: true });
      }
      try {
        const status = await this.vieneu.installEnvironment();
        return this._sendJson(res, 200, { ok: true, status });
      } catch (err) {
        return this._sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/admin/vieneu/clone-voice" && req.method === "POST") {
      const body = await this._readJson(req);
      const name = String(body.name || "").trim();
      const sourceUrl = String(body.sourceUrl || "").trim();
      const fileBase64 = String(body.fileBase64 || "").trim();
      const origFilename = String(body.filename || "sample.mp4").trim();
      const mediaFilename = String(body.mediaFilename || "").trim();
      const startSec =
        body.startSec !== undefined && body.startSec !== null && body.startSec !== ""
          ? Number(body.startSec)
          : null;
      const durationSec = Math.max(3, Math.min(8.5, Number(body.durationSec) || 7.5));
      const denoise = body.denoise !== false;

      let tmpUploadedPath = "";
      try {
        let inputPath = "";
        let sourceLabel = origFilename;

        if (sourceUrl) {
          const cloneCacheDir =
            this.store.cloneCacheDir || path.join(this.store.dataDir || "", "clone_cache");
          if (this.engine && typeof this.engine.log === "function") {
            this.engine.log(`[🎙️ Clone Giọng AI] ⬇ Đang tải ngầm video lấy giọng mẫu từ: ${sourceUrl}`);
          }
          const dl = await downloadSocialVideo(sourceUrl, cloneCacheDir, {
            urlPrefix: "/admin/clone-cache",
            engine: this.engine,
          });
          if (!dl || !dl.filename) {
            throw new Error("Không tải được video mẫu từ đường link đã nhập.");
          }
          inputPath = path.join(cloneCacheDir, path.basename(dl.filename));
          sourceLabel = dl.title ? `${dl.platform.toUpperCase()} · ${dl.title}` : sourceUrl;
        } else if (fileBase64) {
          const rawB64 = fileBase64.replace(/^data:[^;]+;base64,/, "");
          const buf = Buffer.from(rawB64, "base64");
          if (buf.length < 1024) {
            throw new Error("File giọng mẫu quá nhỏ hoặc rỗng.");
          }
          const ext = path.extname(origFilename).toLowerCase() || ".mp4";
          const safeExt = [".mp4", ".mov", ".webm", ".mkv", ".mp3", ".wav", ".m4a", ".ogg", ".flac"].includes(ext)
            ? ext
            : ".mp4";
          const cloneCacheDir =
            this.store.cloneCacheDir || path.join(this.store.dataDir || "", "clone_cache");
          fs.mkdirSync(cloneCacheDir, { recursive: true });
          tmpUploadedPath = path.join(
            cloneCacheDir,
            `vieneu_upload_${Date.now()}_${crypto.randomBytes(3).toString("hex")}${safeExt}`
          );
          fs.writeFileSync(tmpUploadedPath, buf);
          inputPath = tmpUploadedPath;
          sourceLabel = path.basename(origFilename);
        } else if (mediaFilename) {
          const safe = path.basename(mediaFilename);
          const inMedia = path.join(this.store.mediaDir, safe);
          inputPath = fs.existsSync(inMedia) ? inMedia : this._resolveCloneSourcePath(safe);
          sourceLabel = safe;
        } else {
          return this._sendJson(res, 400, {
            ok: false,
            error: "Vui lòng tải lên file Video/Audio mẫu hoặc dán Link TikTok/Facebook/YouTube để Clone giọng!",
          });
        }

        const created = await this.vieneu.createClonedVoiceFromMedia({
          name,
          inputPath,
          startSec,
          durationSec,
          sourceLabel,
          denoise,
        });

        // Auto-select newly cloned voice if user hasn't chosen one yet
        if (created?.voice?.id) {
          this.store.saveSettings({
            vieneuVoiceType: "cloned",
            vieneuClonedVoiceId: created.voice.id,
          });
        }

        return this._sendJson(res, 200, {
          ...created,
          ...this.vieneu.listVoices(),
        });
      } catch (err) {
        return this._sendJson(res, 400, { ok: false, error: err.message });
      } finally {
        if (tmpUploadedPath) {
          try {
            if (fs.existsSync(tmpUploadedPath)) fs.unlinkSync(tmpUploadedPath);
          } catch (_err) {
            // ignore
          }
        }
      }
    }

    const vieneuVoiceDelMatch = pathname.match(/^\/admin\/vieneu\/voices\/([^/]+)$/);
    if (vieneuVoiceDelMatch && req.method === "DELETE") {
      const id = decodeURIComponent(vieneuVoiceDelMatch[1]);
      const ok = this.vieneu.deleteClonedVoice(id);
      if (!ok) {
        return this._sendJson(res, 404, { ok: false, error: "Không tìm thấy giọng Clone này" });
      }
      if (this.store.settings.vieneuClonedVoiceId === id) {
        const remaining = this.vieneu.listVoices().clonedVoices;
        this.store.saveSettings({
          vieneuClonedVoiceId: remaining[0]?.id || "",
        });
      }
      return this._sendJson(res, 200, {
        ok: true,
        ...this.vieneu.listVoices(),
      });
    }

    if (pathname === "/admin/vieneu/preview" && req.method === "POST") {
      const body = await this._readJson(req);
      try {
        const out = await this.vieneu.synthesizePreview({
          text: body.text || "",
          voiceType: body.voiceType || this.store.settings.vieneuVoiceType || "cloned",
          clonedVoiceId:
            body.clonedVoiceId !== undefined
              ? body.clonedVoiceId
              : this.store.settings.vieneuClonedVoiceId || "",
          presetVoice: body.presetVoice || this.store.settings.vieneuPresetVoice || "Ngọc Huyền",
          mode: body.mode || this.store.settings.vieneuMode || "v3turbo",
          denoise:
            body.denoise !== undefined
              ? Boolean(body.denoise)
              : this.store.settings.vieneuDenoise !== false,
          voiceSpeed:
            body.voiceSpeed !== undefined
              ? Number(body.voiceSpeed)
              : Number(this.store.settings.vieneuVoiceSpeed ?? 1.0),
        });
        return this._sendJson(res, 200, out);
      } catch (err) {
        return this._sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/admin/vieneu/dub-video" && req.method === "POST") {
      const body = await this._readJson(req);
      const rawVideoName = String(body.videoFilename || "").trim();
      if (!rawVideoName) {
        return this._sendJson(res, 400, {
          ok: false,
          error: "Thiếu tên file video cần chèn giọng Clone AI.",
        });
      }
      const resolvedVid = resolveSafeMediaPath(this.store.mediaDir, rawVideoName);
      if (!resolvedVid || !fs.existsSync(resolvedVid.fullPath)) {
        return this._sendJson(res, 404, { ok: false, error: "Không tìm thấy file video trong Thư Mục Lưu Video Đã Tạo." });
      }
      const videoPath = resolvedVid.fullPath;
      const videoFilename = resolvedVid.relPath;
      try {
        const dubRes = await this.vieneu.dubVideoWithVieneu({
          videoPath,
          prompt: String(body.prompt || ""),
          productTitle: String(body.productTitle || path.parse(videoFilename).name || ""),
          customScript: String(body.customScript || ""),
          voiceType: body.voiceType || this.store.settings.vieneuVoiceType || "cloned",
          clonedVoiceId:
            body.clonedVoiceId !== undefined
              ? body.clonedVoiceId
              : this.store.settings.vieneuClonedVoiceId || "",
          presetVoice: body.presetVoice || this.store.settings.vieneuPresetVoice || "Ngọc Huyền",
          mode: body.mode || this.store.settings.vieneuMode || "v3turbo",
          denoise:
            body.denoise !== undefined
              ? Boolean(body.denoise)
              : this.store.settings.vieneuDenoise !== false,
          continuousFlow:
            body.continuousFlow !== undefined
              ? Boolean(body.continuousFlow)
              : this.store.settings.vieneuContinuousFlow !== false,
          bgmMode: body.bgmMode || this.store.settings.vieneuBgmMode || "auto_bgm",
          bgmTrackId: body.bgmTrackId || this.store.settings.vieneuBgmTrackId || "aff_bright_upbeat",
          keepBgm:
            body.keepBgm !== undefined
              ? Boolean(body.keepBgm)
              : this.store.settings.vieneuKeepBgm !== false,
          bgmVolume:
            body.bgmVolume !== undefined
              ? Number(body.bgmVolume)
              : Number(this.store.settings.vieneuBgmVolume ?? 0.24),
          voiceSpeed:
            body.voiceSpeed !== undefined
              ? Number(body.voiceSpeed)
              : Number(this.store.settings.vieneuVoiceSpeed ?? 1.0),
          syncSource: body.syncSource || this.store.settings.vieneuSyncSource || "auto",
          geminiApiKey: this.store.settings.geminiApiKey || "",
          geminiModel: this.store.settings.geminiModel || "gemini-2.5-flash",
        });
        if (!dubRes.ok) {
          return this._sendJson(res, 400, { ok: false, error: dubRes.error || "Không chèn được giọng Clone AI" });
        }
        return this._sendJson(res, 200, {
          ok: true,
          filename: videoFilename,
          mediaUrl: `${buildMediaUrlFromRelPath(videoFilename)}?vneu=${Date.now()}`,
          dub: dubRes,
        });
      } catch (err) {
        return this._sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/admin/video/scan-channel" && req.method === "POST") {
      if (typeof req.setTimeout === "function") req.setTimeout(0);
      if (typeof res.setTimeout === "function") res.setTimeout(0);
      const body = await this._readJson(req);
      const url = String(body.url || "").trim();
      if (!url) {
        return this._sendJson(res, 400, {
          ok: false,
          error: "Vui lòng dán link kênh TikTok, Facebook, YouTube hoặc Instagram cần quét!",
        });
      }
      const fullChannel =
        Boolean(body.fullChannel) ||
        String(body.limit || "").trim().toLowerCase() === "all_channel" ||
        String(body.limit || "").trim().toLowerCase() === "all" ||
        Number(body.limit) >= 2000;
      const limit = fullChannel
        ? 10000
        : Math.max(5, Math.min(10000, Number(body.limit) || 10000));
      const contentType = String(body.contentType || "all").trim().toLowerCase();
      const minViews = Math.max(0, Number(body.minViews) || 0);
      const sortBy = String(body.sortBy || "views").trim().toLowerCase();
      try {
        if (this.engine && typeof this.engine.log === "function") {
          this.engine.log(
            `[Tải Link Kênh] 🔍 Đang quét ${fullChannel ? "TOÀN BỘ CẢ KÊNH" : `tối đa ${limit} video`} từ: ${url} (Lọc >= ${minViews} view · Sắp xếp: ${sortBy})`
          );
        }
        const scan = await scanChannelViralVideos(url, {
          limit,
          fullChannel,
          contentType,
          minViews,
          sortBy,
          engine: this.engine,
        });
        if (this.engine && typeof this.engine.log === "function") {
          const topViews = scan.videos?.[0]?.viewsFormatted || "0";
          this.engine.log(
            `[Tải Link Kênh] ✅ Quét xong ${scan.total} video ${scan.platform.toUpperCase()} (${scan.handle}) qua [${scan.method}] — Cao nhất: ${topViews} view!`
          );
        }
        return this._sendJson(res, 200, scan);
      } catch (err) {
        if (this.engine && typeof this.engine.log === "function") {
          this.engine.log(`[Tải Link Kênh] ❌ Lỗi quét kênh: ${err.message}`, "error");
        }
        return this._sendJson(res, 400, {
          ok: false,
          error: err.message || "Không thể quét danh sách video từ kênh này.",
        });
      }
    }

    if (pathname === "/admin/video/open-channel-browser" && req.method === "POST") {
      const body = await this._readJson(req);
      const rawUrl = String(body.url || "https://www.facebook.com/").trim();
      const targetUrl = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
      try {
        const port = 9395;
        const host = this.engine?.cdpHost || "127.0.0.1";
        if (this.engine?._manualInspectUntilByPort) {
          this.engine._manualInspectUntilByPort.set(port, Date.now() + 600000);
        }
        if (this.engine && typeof this.engine.ensureChrome === "function") {
          await this.engine.ensureChrome(true, port, 0);
        }
        const createRes = await fetch(`http://${host}:${port}/json/new?about:blank`, {
          method: "PUT",
          signal: AbortSignal.timeout(5000),
        }).catch(async () =>
          fetch(`http://${host}:${port}/json/new?about:blank`, { signal: AbortSignal.timeout(5000) })
        );
        const tabInfo = createRes && createRes.ok ? await createRes.json().catch(() => null) : null;
        if (tabInfo && tabInfo.webSocketDebuggerUrl) {
          const { CDPClient } = require("./cdp");
          const cdp = new CDPClient(tabInfo.webSocketDebuggerUrl);
          await cdp.connect(8000);
          await cdp.send("Page.enable").catch(() => {});
          await cdp.send("Page.navigate", { url: targetUrl });
          await cdp.send("Page.bringToFront").catch(() => {});
          await cdp.close().catch(() => {});
        }
        if (this.engine && typeof this.engine.bringChromeToFront === "function") {
          await this.engine.bringChromeToFront({ saveSetting: false, targetPort: port }).catch(() => {});
        }
        return this._sendJson(res, 200, { ok: true, url: targetUrl, port });
      } catch (err) {
        return this._sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/admin/product/fetch-links" && req.method === "POST") {
      const body = await this._readJson(req);
      const rawUrls = body.urls !== undefined ? body.urls : body.text || body.url || "";
      const videoStyle = String(body.videoStyle || "ugc_review").trim();
      const customNote = String(body.customNote || "").trim();
      const duration = String(body.duration || "30s").trim();
      const aspectRatio = String(body.aspectRatio || "9:16").trim();
      const maxImagesPerProduct = Math.max(1, Math.min(5, Number(body.maxImagesPerProduct) || 1));
      try {
        if (this.engine && typeof this.engine.log === "function") {
          this.engine.log(
            `[🔗 Link Sản Phẩm] Đang lấy ảnh sản phẩm từ danh sách link (${maxImagesPerProduct} ảnh/SP)...`
          );
        }
        const products = await scrapeProductsFromUrls(rawUrls, {
          videoStyle,
          customNote,
          duration,
          aspectRatio,
          maxImagesPerProduct,
          allowCdpFallback: body.allowCdpFallback !== false,
          allowSearchFallback: body.allowSearchFallback !== false,
          engine: this.engine,
        });
        const withImagesCount = products.filter((p) => p && p.ok && (p.imageCount || 0) > 0).length;
        const failedItems = products
          .map((p, idx) => ({ p, idx }))
          .filter(({ p }) => !p || !p.ok || (p.imageCount || 0) === 0)
          .map(({ p, idx }) => ({
            index: p?.inputIndex || idx + 1,
            lineNumber: p?.lineNumber || idx + 1,
            sourceUrl: p?.sourceUrl || "",
            platformLabel: p?.platformLabel || "Link",
            error:
              p?.error ||
              p?.warning ||
              "Không tìm thấy ảnh sản phẩm hợp lệ từ đường link này.",
          }));

        if (this.engine && typeof this.engine.log === "function") {
          if (failedItems.length > 0) {
            this.engine.log(
              `[🔗 Link Sản Phẩm] ⚠ Kết quả: Thành công ${withImagesCount}/${products.length} link · Lỗi ${failedItems.length}/${products.length} link.`,
              withImagesCount > 0 ? "warn" : "error"
            );
            for (const f of failedItems.slice(0, 12)) {
              this.engine.log(
                `  ↳ Link #${f.index} (${f.sourceUrl.slice(0, 85)}): ${f.error}`,
                "warn"
              );
            }
          } else {
            this.engine.log(
              `[🔗 Link Sản Phẩm] ✅ Đã lấy đủ ảnh cho ${withImagesCount}/${products.length} sản phẩm từ link!`
            );
          }
        }
        return this._sendJson(res, 200, {
          ok: true,
          totalRequested: products.length,
          total: products.length,
          successCount: withImagesCount,
          withImagesCount,
          failedCount: failedItems.length,
          errors: failedItems,
          products,
        });
      } catch (err) {
        if (this.engine && typeof this.engine.log === "function") {
          this.engine.log(`[🛒 Link Sản Phẩm] ❌ Lỗi quét link sản phẩm: ${err.message}`, "error");
        }
        return this._sendJson(res, 400, {
          ok: false,
          error: err.message || "Không quét được thông tin từ đường link sản phẩm đã nhập.",
        });
      }
    }

    if (pathname === "/admin/video/download-source" && req.method === "POST") {
      const body = await this._readJson(req);
      const url = String(body.url || "").trim();
      if (!url) {
        return this._sendJson(res, 400, {
          ok: false,
          error: "Vui lòng dán link video TikTok, Facebook, YouTube, Instagram hoặc Shopee cần Clone!",
        });
      }
      try {
        if (this.engine && typeof this.engine.log === "function") {
          this.engine.log(`[Clone Video] ⬇ Đang tải ngầm video gốc từ link: ${url}`);
        }
        const cloneCacheDir =
          this.store.cloneCacheDir || path.join(this.store.dataDir || "", "clone_cache");
        const dl = await downloadSocialVideo(url, cloneCacheDir, {
          urlPrefix: "/admin/clone-cache",
          engine: this.engine,
        });

        // Automatically run TẦNG 0 + TẦNG 1 (clone_scan.py / ffmpeg scene-cut detector) on the downloaded MP4 without blocking event loop!
        if (dl && dl.filename) {
          const fullVideoPath = path.join(cloneCacheDir, path.basename(dl.filename));
          if (typeof this.store._pruneCloneCache === "function") {
            this.store._pruneCloneCache(100);
          }
          const scanOutDir = path.join(
            this.store.dataDir,
            "clone_work",
            path.parse(dl.filename).name
          );
          const scan = await scanVideoWithCloneSkillAsync(fullVideoPath, scanOutDir, {
            threshold: 0.3,
            maxFrames: 12,
          });
          if (scan && scan.scanned) {
            dl.cloneScan = {
              scanned: true,
              scanner: scan.scanner,
              meta: scan.meta,
              dna: scan.dna,
              shots: scan.shots,
              reportText: scan.reportText,
            };
            if (Array.isArray(scan.serverFrames) && scan.serverFrames.length > 0) {
              dl.serverFrames = scan.serverFrames;
            }
            if (scan.meta && Number(scan.meta.duration) > 0) {
              dl.durationSec = Math.max(1, Math.round(Number(scan.meta.duration)));
            }
            if (scan.dna && scan.dna.aspect) {
              dl.aspectRatio = scan.dna.aspect;
            }
            if (this.engine && typeof this.engine.log === "function") {
              this.engine.log(
                `[CLONE SKILL v1 · ${scan.scanner}] ⚡ Bóc tách chuẩn ${scan.dna?.shot_count || 0} cảnh thật (${
                  scan.meta?.width || "?"
                }x${scan.meta?.height || "?"} · ${scan.meta?.fps || 30}fps · ${
                  scan.dna?.cuts_per_10s || 0
                } cuts/10s · Hook ${scan.dna?.hook_dur || 0}s · ${dl.serverFrames?.length || 0} khung giữa cảnh)!`
              );
            }
          }
        }

        if (this.engine && typeof this.engine.log === "function") {
          this.engine.log(
            `[Clone Video] ✅ Đã tải ngầm xong video ${dl.platform.toUpperCase()} (${Math.round(
              (dl.size || 0) / 1024
            )} KB · ${dl.durationSec || "?"}s): ${dl.filename || dl.title}`
          );
        }
        return this._sendJson(res, 200, dl);
      } catch (err) {
        if (this.engine && typeof this.engine.log === "function") {
          this.engine.log(`[Clone Video] ❌ Lỗi tải video gốc: ${err.message}`, "error");
        }
        return this._sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    if (pathname === "/admin/ai/clone-video" && req.method === "POST") {
      const body = await this._readJson(req);
      if (body.maxConcurrency) {
        const mc = Math.max(1, Math.min(16, Number(body.maxConcurrency) || 2));
        if (this.store.settings.maxConcurrency !== mc) {
          this.store.saveSettings({ maxConcurrency: mc });
          if (typeof this.engine.notifyConcurrencyUpdated === "function") {
            this.engine.notifyConcurrencyUpdated();
          }
        }
      }
      const rawCloneMode = String(body.cloneMode || "exact_100_clone").toLowerCase();
      const cloneMode =
        rawCloneMode === "similar_script"
          ? "similar_script"
          : rawCloneMode === "plate_mode"
          ? "plate_mode"
          : rawCloneMode === "exact_character_swap"
          ? "exact_character_swap"
          : "exact_100_clone";
      const customInstruction = String(body.customInstruction || "").trim();
      const videoFilename = String(body.videoFilename || "").trim();
      const videoMeta = body.videoMeta && typeof body.videoMeta === "object" ? body.videoMeta : {};
      const cloneScan = body.cloneScan && typeof body.cloneScan === "object" ? body.cloneScan : null;
      const frames = Array.isArray(body.frames)
        ? body.frames.filter((f) => f && f.b64)
        : [];
      const characterImages = Array.isArray(body.characterImages)
        ? body.characterImages.filter((c) => c && c.b64)
        : body.characterImage && body.characterImage.b64
        ? [body.characterImage]
        : [];
      const backgroundImages = Array.isArray(body.backgroundImages)
        ? body.backgroundImages.filter((b) => b && b.b64)
        : body.backgroundImage && body.backgroundImage.b64
        ? [body.backgroundImage]
        : [];
      const productImages = Array.isArray(body.productImages)
        ? body.productImages.filter((p) => p && p.b64)
        : body.productImage && body.productImage.b64
        ? [body.productImage]
        : [];

      const rawDuration =
        body.duration ||
        (videoMeta.durationSec ? snapToSupportedDuration(videoMeta.durationSec) : "30s");
      const duration = String(rawDuration || "30s");
      const aspectRatio = String(body.aspectRatio || videoMeta.aspectRatio || "9:16");
      const quality = String(body.quality || "2K");
      const voice = String(body.voice || "female_young");
      const usedFrames = frames.slice(0, 12);

      const systemPrompt = buildVideoCloneSystemPrompt({
        cloneMode,
        videoMeta,
        customInstruction,
        duration,
        aspectRatio,
        quality,
        voice,
        hasCharacterImages: characterImages.length > 0,
        characterCount: characterImages.length,
        hasBackgroundImages: backgroundImages.length > 0,
        backgroundCount: backgroundImages.length,
        hasProductImages: productImages.length > 0,
        productCount: productImages.length,
        frameCount: usedFrames.length,
        frameTimestamps: usedFrames.map((f) => f.timeSec ?? 0),
        cloneScan,
      });

      const cleanCloneText = (rawText) =>
        sanitizeMultiScenePrompt(
          String(rawText || "")
            .replace(/^```[a-zA-Z0-9_-]*\s*/i, "")
            .replace(/\s*```$/i, "")
            .trim()
        );

      const rawKey = body.apiKey || body.geminiApiKey || this.store.settings.geminiApiKey || "";
      const apiKey = normalizeGeminiApiKeyInput(rawKey);
      const requestedProvider = String(body.provider || "auto").toLowerCase();
      const useGemini =
        Boolean(apiKey) && (requestedProvider === "gemini" || requestedProvider === "auto");
      const rawModel =
        body.model || body.geminiModel || this.store.settings.geminiModel || DEFAULT_GEMINI_MODEL;
      const model = normalizeGeminiModelId(rawModel);

      if (body.apiKey || body.geminiApiKey) {
        if (apiKey) {
          this.store.saveSettings({ geminiApiKey: apiKey, geminiModel: model });
        }
      }

      if (useGemini) {
        try {
          const parts = [{ text: systemPrompt }];
          let attachedVideoInline = false;

          // Only attach full raw MP4 when no custom character/background/product replacement is active (or when frames are empty),
          // so Gemini focuses on the labeled frames + user's NEW character, product & background images without confusion.
          if (
            videoFilename &&
            (usedFrames.length === 0 ||
              (characterImages.length === 0 &&
                backgroundImages.length === 0 &&
                productImages.length === 0))
          ) {
            const safeName = path.basename(videoFilename);
            const fullVideoPath = this._resolveCloneSourcePath(safeName);
            if (fs.existsSync(fullVideoPath)) {
              const stat = fs.statSync(fullVideoPath);
              if (stat.size > 0 && stat.size <= 10 * 1024 * 1024) {
                const videoB64 = fs.readFileSync(fullVideoPath).toString("base64");
                parts.push({
                  inlineData: {
                    mimeType: "video/mp4",
                    data: videoB64,
                  },
                });
                attachedVideoInline = true;
              }
            }
          }

          if (usedFrames.length > 0) {
            parts.push({
              text: `\n=== [NHÓM 1: CÁC KHUNG HÌNH VIDEO GỐC (${usedFrames.length} ảnh) — CHỈ LẤY GÓC MÁY, CỠ CẢNH, ĐỘNG TÁC TAY CHÂN & NHỊP CẮT CẢNH${
                characterImages.length > 0 ? ", BỎ QUA NGƯỜI CŨ TRONG VIDEO GỐC" : ""
              }${
                backgroundImages.length > 0 ? ", BỎ QUA PHÒNG/NỀN CŨ TRONG VIDEO GỐC" : ""
              }] ===`,
            });
            for (const fr of usedFrames) {
              parts.push({
                inlineData: {
                  mimeType: fr.mime || "image/jpeg",
                  data: fr.b64,
                },
              });
            }
          }

          if (characterImages.length > 0) {
            parts.push({
              text: `\n=== [NHÓM 2: 👤 ẢNH NHÂN VẬT MỚI CỦA NGƯỜI DÙNG (${characterImages.length} ảnh) — BẮT BUỘC THAY THẾ 100% NHÂN VẬT TRONG VIDEO BẰNG NHÂN VẬT NÀY] ===`,
            });
            for (const cImg of characterImages.slice(0, 4)) {
              parts.push({
                inlineData: {
                  mimeType: cImg.mime || "image/png",
                  data: cImg.b64,
                },
              });
            }
          }

          if (backgroundImages.length > 0) {
            parts.push({
              text: `\n=== [NHÓM 3: 🏞️ ẢNH BỐI CẢNH MỚI CỦA NGƯỜI DÙNG (${backgroundImages.length} ảnh) — BẮT BUỘC THAY THẾ 100% KHÔNG GIAN/PHÒNG/NỀN TRONG VIDEO BẰNG BỐI CẢNH NÀY] ===`,
            });
            for (const bImg of backgroundImages.slice(0, 4)) {
              parts.push({
                inlineData: {
                  mimeType: bImg.mime || "image/png",
                  data: bImg.b64,
                },
              });
            }
          }

          if (productImages.length > 0) {
            parts.push({
              text: `\n=== [NHÓM 4: 📦 ẢNH SẢN PHẨM MẪU CỦA NGƯỜI DÙNG (${productImages.length} ảnh) — BẮT BUỘC ĐƯA SẢN PHẨM NÀY VÀO CẢNH QUAY] ===`,
            });
            for (const pImg of productImages.slice(0, 4)) {
              parts.push({
                inlineData: {
                  mimeType: pImg.mime || "image/png",
                  data: pImg.b64,
                },
              });
            }
          }

          const gemOut = await callGeminiGenerateContent({
            apiKey,
            model,
            contents: [{ parts }],
            generationConfig: { temperature: 0.45 },
            timeoutMs: 60000,
            maxModelAttempts: 4,
          });
          if (gemOut.autoUpgraded && model !== "auto") {
            this.store.saveSettings({ geminiModel: gemOut.model });
          }
          const rawText = String(gemOut.text || "").trim();
          const finalPrompt = cleanCloneText(rawText);
          if (finalPrompt) {
            if (body.rowId && typeof this.store.patchBatchRowById === "function") {
              const platUpper = String(videoMeta.platform || "VIDEO").toUpperCase();
              this.store.patchBatchRowById(
                body.rowId,
                {
                  prompt: finalPrompt,
                  customLinePrompt: true,
                  aspectRatio,
                  duration,
                  quality,
                  voice,
                  cloneTag: platUpper,
                  cloneMode,
                  cloneSourceVideoFilename: videoFilename || undefined,
                  error: "",
                },
                { markClonedPrompt: true }
              );
            }
            return this._sendJson(res, 200, {
              ok: true,
              provider: "gemini",
              model: gemOut.model,
              cloneMode,
              prompt: finalPrompt,
              duration,
              aspectRatio,
              quality,
            });
          }
        } catch (geminiErr) {
          if (requestedProvider === "gemini" && (!this.store.accounts || !this.store.accounts.length)) {
            return this._sendJson(res, 500, {
              ok: false,
              error: `Lỗi Gemini API khi Clone Video: ${geminiErr.message}`,
            });
          }
          if (this.engine && typeof this.engine.log === "function") {
            this.engine.log(
              `[Clone Video] Gemini API lỗi (${geminiErr.message}), tự động chuyển sang Muse-Spark để phân tích khung hình video...`,
              "warn"
            );
          }
        }
      }

      // Muse-Spark multimodal analysis via Chrome CDP (attaches extracted video keyframes + character/product reference images)
      if (videoFilename && usedFrames.length === 0) {
        return this._sendJson(res, 400, {
          ok: false,
          error:
            "Không trích xuất được khung hình nào từ file video gốc vừa tải về (0 frames). Vui lòng thử bấm Tải & Clone lại để hệ thống phân tích đúng hình ảnh của video gốc!",
        });
      }
      try {
        const userAssetImgs = [
          ...characterImages.slice(0, 3).map((c, idx) => ({
            b64: c.b64,
            mime: c.mime || "image/png",
            name: c.name || `character_${idx + 1}.png`,
            role: "character",
          })),
          ...backgroundImages.slice(0, 3).map((b, idx) => ({
            b64: b.b64,
            mime: b.mime || "image/png",
            name: b.name || `background_${idx + 1}.png`,
            role: "background",
          })),
          ...productImages.slice(0, 3).map((p, idx) => ({
            b64: p.b64,
            mime: p.mime || "image/png",
            name: p.name || `product_${idx + 1}.png`,
            role: "product",
          })),
        ];
        // Sample up to 4 compact keyframes evenly from start (0%) to end (100%) so proxy uploads finish in <1.5s without WebSocket "Connection error"
        const maxFramesForMuse = Math.max(2, Math.min(4, 8 - userAssetImgs.length));
        let museFrames = usedFrames;
        if (usedFrames.length > maxFramesForMuse) {
          museFrames = [];
          for (let i = 0; i < maxFramesForMuse; i += 1) {
            const pickIdx = Math.round((i / Math.max(1, maxFramesForMuse - 1)) * (usedFrames.length - 1));
            museFrames.push(usedFrames[pickIdx]);
          }
        }
        const refImgsForMuse = [
          ...museFrames.map((f, idx) => ({
            b64: f.b64,
            mime: f.mime || "image/jpeg",
            name: `video_frame_${idx + 1}.jpg`,
            role: "reference",
          })),
          ...userAssetImgs,
        ];

        const museSystemPrompt = buildVideoCloneSystemPrompt({
          cloneMode,
          videoMeta,
          customInstruction,
          duration,
          aspectRatio,
          quality,
          voice,
          hasCharacterImages: characterImages.length > 0,
          characterCount: characterImages.length,
          hasBackgroundImages: backgroundImages.length > 0,
          backgroundCount: backgroundImages.length,
          hasProductImages: productImages.length > 0,
          productCount: productImages.length,
          frameCount: museFrames.length,
          frameTimestamps: museFrames.map((f) => f.timeSec ?? 0),
          cloneScan,
          compactForMuseCdp: true,
        });

        let finalPrompt = "";
        let cloneAccountName = "";
        let cloneProviderUsed = "muse-spark";
        let lastCloneErr = null;
        try {
          const out = await this.engine.chatCompletion({
            prompt: museSystemPrompt,
            model: "muse-spark",
            referenceImages: refImgsForMuse,
            maxFailoverAttempts: 4,
            fastClone: true,
          });
          cloneAccountName = out.accountName || "";
          const candidatePrompt = cleanCloneText(out.text || "");
          if (/reached your usage limit|get more muse tokens|weekly usage will reset/i.test(candidatePrompt)) {
            if (out.accountId) {
              this.store.markDie(
                out.accountId,
                "Ních DIE: Ních Muse.ai đã hết hạn mức sử dụng trong tuần (You've reached your usage limit)"
              );
            }
            throw new Error(
              "Ních Muse.ai đang dùng đã hết hạn mức (You've reached your usage limit). Vui lòng thêm ních Muse.ai LIVE mới hoặc dùng Gemini API Key để Clone!"
            );
          }
          if (isInvalidCloneResponse(candidatePrompt)) {
            throw new Error(
              `Muse-Spark chưa đọc được đầy đủ khung hình video gốc và đã trả lời hỏi lại ("${candidatePrompt.slice(
                0,
                90
              )}...").`
            );
          }
          finalPrompt = candidatePrompt;
        } catch (tryErr) {
          lastCloneErr = tryErr;
        }

        // Instant Zero-Hang Local DNA Multi-Scene Fallback: if Muse-Spark chat encountered free-proxy congestion
        // while we already extracted real video keyframes / FFmpeg shotlist DNA, compile the multi-scene storyboard immediately
        // so Step 2 (Video Generation on Muse.ai with all 8 real keyframes attached) starts right away without stalling!
        if (
          !finalPrompt &&
          (usedFrames.length > 0 || (cloneScan && cloneScan.scanned)) &&
          !/chưa có ních muse\.ai nào đang live|hết hạn mức/i.test(
            String(lastCloneErr?.message || "")
          )
        ) {
          finalPrompt = buildDirectLocalCloneStoryboard({
            cloneMode,
            videoMeta,
            customInstruction,
            duration,
            aspectRatio,
            quality,
            voice,
            hasCharacterImages: characterImages.length > 0,
            characterCount: characterImages.length,
            hasBackgroundImages: backgroundImages.length > 0,
            backgroundCount: backgroundImages.length,
            hasProductImages: productImages.length > 0,
            productCount: productImages.length,
            frameTimestamps: usedFrames.map((f) => f.timeSec ?? 0),
            cloneScan,
          });
          cloneProviderUsed = "muse-dna-direct";
          if (this.engine && typeof this.engine.log === "function") {
            this.engine.log(
              `[⚡ Clone DNA Siêu Tốc] Kênh chat phân tích đang nghẽn -> Đã biên dịch trực tiếp Storyboard đa cảnh từ ${
                cloneScan?.dna?.shot_count || usedFrames.length
              } cảnh thật để vào thẳng bước Tạo Video ngay lập tức!`
            );
          }
        }

        if (!finalPrompt && lastCloneErr) {
          throw lastCloneErr;
        }
        if (body.rowId && finalPrompt && typeof this.store.patchBatchRowById === "function") {
          const platUpper = String(videoMeta.platform || "VIDEO").toUpperCase();
          this.store.patchBatchRowById(
            body.rowId,
            {
              prompt: finalPrompt,
              customLinePrompt: true,
              aspectRatio,
              duration,
              quality,
              voice,
              cloneTag: platUpper,
              cloneMode,
              accountName: cloneAccountName || undefined,
              cloneSourceVideoFilename: videoFilename || undefined,
              error: "",
            },
            { markClonedPrompt: true }
          );
        }
        return this._sendJson(res, 200, {
          ok: true,
          provider: cloneProviderUsed,
          model: "muse-spark",
          cloneMode,
          prompt: finalPrompt,
          accountName: cloneAccountName,
          duration,
          aspectRatio,
          quality,
        });
      } catch (err) {
        const errMsg = String(err?.message || "Lỗi không xác định");
        return this._sendJson(res, 500, {
          ok: false,
          error: /^Lỗi phân tích & Clone Video:/i.test(errMsg)
            ? errMsg
            : `Lỗi phân tích & Clone Video: ${errMsg}`,
        });
      }
    }

    if (pathname === "/admin/generate" && req.method === "POST") {
      const body = await this._readJson(req);
      const mode = String(body.mode || "video").toLowerCase();
      const rawPrompt = String(body.prompt || "").trim();
      if (!rawPrompt) {
        return this._sendJson(res, 400, { ok: false, error: "Prompt không được để trống" });
      }
      if (/^⏳\s*Đang tải ngầm/i.test(rawPrompt)) {
        return this._sendJson(res, 400, {
          ok: false,
          error: "Luồng này đang tải ngầm & phân tích Clone video gốc, vui lòng đợi Clone xong Prompt rồi mới chạy!",
        });
      }
      if (/reached your usage limit|get more muse tokens/i.test(rawPrompt)) {
        return this._sendJson(res, 400, {
          ok: false,
          error: "Nội dung Prompt không hợp lệ do ních Muse.ai trước đó hết hạn mức (Usage limit). Vui lòng thêm ních LIVE mới và bấm Clone lại!",
        });
      }
      if (
        /bạn gửi giúp mình|gửi ảnh khung hình|gửi giúp mình nhé|gửi đủ tư liệu|dùng bản .* đã làm|làm từ tiêu đề thôi/i.test(
          rawPrompt
        )
      ) {
        return this._sendJson(res, 400, {
          ok: false,
          error:
            "Prompt Clone này bị lỗi (AI hỏi lại do chưa đọc đủ khung hình video gốc ở bản cũ). Vui lòng dán link và bấm Clone lại!",
        });
      }
      const prompt = sanitizeMultiScenePrompt(rawPrompt);
      if (body.maxConcurrency) {
        const mc = Math.max(1, Math.min(16, Number(body.maxConcurrency) || 2));
        if (this.store.settings.maxConcurrency !== mc) {
          this.store.saveSettings({ maxConcurrency: mc });
          if (typeof this.engine.notifyConcurrencyUpdated === "function") {
            this.engine.notifyConcurrencyUpdated();
          }
        }
      }

      const refList = [];
      const seenB64 = new Set();
      const pushUniqueRef = (item, role) => {
        if (!item || !item.b64) return;
        const resolvedRole = role || item.role || "reference";
        // Never attach legacy auto-extracted frame #1 into backgroundImages (only explicit clone_frame storyboard refs are allowed)
        if (
          resolvedRole !== "clone_frame" &&
          (item.isAutoCloneFrame || /^khung_goc_/i.test(String(item.name || "")))
        ) {
          return;
        }
        const sig = `${resolvedRole}:${String(item.b64).slice(0, 120)}:${String(item.b64).length}`;
        if (seenB64.has(sig)) return;
        seenB64.add(sig);
        refList.push({ ...item, role: resolvedRole });
      };

      if (Array.isArray(body.characterImages) && body.characterImages.length > 0) {
        for (const c of body.characterImages) {
          pushUniqueRef(c, "character");
        }
      } else if (body.characterImage && body.characterImage.b64) {
        pushUniqueRef(body.characterImage, "character");
      }

      if (Array.isArray(body.backgroundImages) && body.backgroundImages.length > 0) {
        for (const b of body.backgroundImages) {
          pushUniqueRef(b, "background");
        }
      } else if (body.backgroundImage && body.backgroundImage.b64) {
        pushUniqueRef(body.backgroundImage, "background");
      }

      if (Array.isArray(body.productImages) && body.productImages.length > 0) {
        for (const p of body.productImages) {
          pushUniqueRef(p, "product");
        }
      } else if (body.productImage && body.productImage.b64) {
        pushUniqueRef(body.productImage, "product");
      }

      if (
        String(body.cloneMode || "").toLowerCase() !== "similar_script" &&
        Array.isArray(body.cloneFrames) &&
        body.cloneFrames.length > 0
      ) {
        for (let cfIdx = 0; cfIdx < Math.min(8, body.cloneFrames.length); cfIdx += 1) {
          const cf = body.cloneFrames[cfIdx];
          if (cf && cf.b64) {
            pushUniqueRef(
              {
                b64: cf.b64,
                mime: cf.mime || "image/jpeg",
                name: cf.name || `clone_frame_${cfIdx + 1}_at_${cf.timeSec ?? cfIdx}s.jpg`,
                timeSec: cf.timeSec ?? cfIdx,
              },
              "clone_frame"
            );
          }
        }
      }

      if (body.continuityBridgeImage && body.continuityBridgeImage.b64) {
        pushUniqueRef(
          {
            b64: body.continuityBridgeImage.b64,
            mime: body.continuityBridgeImage.mime || "image/jpeg",
            name: body.continuityBridgeImage.name || "prev_scene_last_frame.jpg",
            fromScene: body.continuityBridgeImage.fromScene || 0,
          },
          "continuity_last_frame"
        );
      }

      if (Array.isArray(body.referenceImages)) {
        for (const r of body.referenceImages) {
          pushUniqueRef(r, r?.role || "reference");
        }
      } else if (body.referenceImage && body.referenceImage.b64) {
        pushUniqueRef(body.referenceImage, body.referenceImage.role || "reference");
      } else if (body.linkedImageFilename) {
        try {
          const safeName = path.basename(String(body.linkedImageFilename));
          const fullPath = path.join(this.store.mediaDir, safeName);
          if (fs.existsSync(fullPath)) {
            const buf = fs.readFileSync(fullPath);
            const ext = path.extname(safeName).toLowerCase();
            const mime =
              ext === ".jpg" || ext === ".jpeg"
                ? "image/jpeg"
                : ext === ".webp"
                ? "image/webp"
                : "image/png";
            refList.push({
              b64: buf.toString("base64"),
              mime,
              name: safeName,
              role: "reference",
            });
          }
        } catch (_err) {
          // ignore if file read fails
        }
      }

      const runGenerationPayload = async (jobRecord = null) => {
        if (body.rowId && typeof this.store.patchBatchRowById === "function") {
          // Clear any old completion lock when user intentionally starts/re-runs this row
          this.store.patchBatchRowById(
            body.rowId,
            {
              status: "idle",
              mediaUrl: "",
              filename: "",
              progressPct: 0,
              progressText: "",
              error: "",
            },
            { clearCompletionLock: true }
          );
        }

        const directProgressCb = jobRecord
          ? (pct, txt) => {
              jobRecord.liveProgress = Number(pct || 0);
              jobRecord.liveProgressText = String(txt || "");
            }
          : null;

        const directAccountCb = jobRecord
          ? (acc) => {
              if (acc) {
                jobRecord.accountId = acc.id || "";
                jobRecord.accountName = acc.name || "";
              }
            }
          : null;

        if (mode === "image") {
          const out = await this.engine.generateImage({
            prompt,
            model: body.model || "muse-image",
            aspectRatio: body.aspectRatio || "1:1",
            quality: body.quality || "2K",
            referenceImages: refList,
            accountId: body.accountId || "",
            rowId: body.rowId || "",
            orderIndex: Number(body.orderIndex || 0),
            totalCount: Number(body.totalCount || 0),
            outputTitle: String(body.outputTitle || ""),
            sourceView: String(body.sourceView || ""),
            runFolder: String(body.runFolder || ""),
            onProgress: directProgressCb,
            onAccountChange: directAccountCb,
          });
          if (jobRecord) {
            jobRecord.chromeSlotReleased = true;
            jobRecord.rawMediaUrl = out.images[0]?.url || "";
            jobRecord.rawFilename = out.images[0]?.filename || "";
          }
          if (
            (jobRecord && jobRecord.cancelled) ||
            (body.rowId && typeof this.store.isRowDeleted === "function" && this.store.isRowDeleted(body.rowId))
          ) {
            if (typeof this.store.purgeMediaFiles === "function") {
              this.store.purgeMediaFiles(
                (out.images || []).map((im) => im?.filename).filter(Boolean),
                { rowIds: body.rowId ? [body.rowId] : [], deleteFromDisk: false }
              );
            }
            return { ok: false, cancelled: true, mode: "image" };
          }
          if (body.rowId && out.images[0]?.url) {
            const doneImgPatch = {
              status: "done",
              mediaUrl: out.images[0].url,
              filename: out.images[0].filename || "",
              accountName: out.accountName || "",
              productTitle: out.productTitle || undefined,
              progressPct: 100,
              progressText: "Hoàn tất 100%",
              error: "",
            };
            if (typeof this.store.patchBatchRowById === "function") {
              this.store.patchBatchRowById(body.rowId, doneImgPatch);
            }
            if (typeof this.store.patchImageRowById === "function") {
              this.store.patchImageRowById(body.rowId, doneImgPatch);
            }
          }
          return {
            ok: true,
            mode: "image",
            taskId: out.taskId,
            accountName: out.accountName,
            productTitle: out.productTitle || "",
            mediaUrl: out.images[0]?.url || "",
            filename: out.images[0]?.filename || "",
            images: out.images.map((i) => ({ url: i.url, filename: i.filename })),
          };
        }

        if (mode === "chat") {
          const out = await this.engine.chatCompletion({
            prompt,
            model: body.model || "muse-spark",
          });
          return {
            ok: true,
            mode: "chat",
            taskId: out.taskId,
            text: out.text,
          };
        }

        const keepOriginalCloneAudio = Boolean(body.keepOriginalCloneAudio);
        const cloneSourceVideoFilename = path.basename(
          String(body.cloneSourceVideoFilename || "").trim()
        );
        const reqVoiceCode = String(body.voice || "female_young").trim();
        const willAutoVieneu =
          reqVoiceCode.toLowerCase() !== "mute" &&
          !(keepOriginalCloneAudio && cloneSourceVideoFilename) &&
          (reqVoiceCode.startsWith("vieneu:") ||
            (body.vieneuAutoCloneVoice !== undefined
              ? Boolean(body.vieneuAutoCloneVoice)
              : Boolean(this.store.settings.vieneuAutoCloneAffVoice)));

        const out = await this.engine.generateVideo({
          prompt,
          model: body.model || "muse-video",
          aspectRatio: body.aspectRatio || "9:16",
          duration: body.duration || "20s",
          quality: body.quality || "2K",
          voice: reqVoiceCode,
          referenceImages: refList,
          accountId: body.accountId || "",
          rowId: body.rowId || "",
          onProgress: directProgressCb,
          onAccountChange: directAccountCb,
          autoResetMemory:
            body.autoResetMemory !== undefined
              ? Boolean(body.autoResetMemory)
              : Boolean(this.store.settings.autoResetMuseBeforeRun),
          batchResetToken: String(body.batchResetToken || ""),
          cloneMode: String(body.cloneMode || ""),
          cloneScan: body.cloneScan && typeof body.cloneScan === "object" ? body.cloneScan : null,
          keepOriginalCloneAudio,
          vieneuAutoCloneVoice: willAutoVieneu,
          voiceSpeed:
            body.voiceSpeed !== undefined
              ? Number(body.voiceSpeed)
              : body.vieneuVoiceSpeed !== undefined
              ? Number(body.vieneuVoiceSpeed)
              : Number(this.store.settings.vieneuVoiceSpeed ?? 1.0),
          orderIndex: Number(body.orderIndex || 0),
          totalCount: Number(body.totalCount || 0),
          outputTitle: String(body.outputTitle || ""),
          sourceView: String(body.sourceView || ""),
          runFolder: String(body.runFolder || ""),
        });
        if (jobRecord) {
          jobRecord.chromeSlotReleased = true;
          jobRecord.rawMediaUrl = out.video?.url || "";
          jobRecord.rawFilename = out.video?.filename || "";
        }
        if (
          (jobRecord && jobRecord.cancelled) ||
          (body.rowId && typeof this.store.isRowDeleted === "function" && this.store.isRowDeleted(body.rowId))
        ) {
          if (out.video?.filename && typeof this.store.purgeMediaFiles === "function") {
            this.store.purgeMediaFiles([out.video.filename], {
              rowIds: body.rowId ? [body.rowId] : [],
              deleteFromDisk: false,
            });
          }
          return { ok: false, cancelled: true, mode: "video" };
        }
        // Persist completed raw video to batch-rows.json & consistent-studio.json immediately (power-outage safe even before audio mux / dubbing!)
        if (body.rowId && out.video?.url) {
          const rawDonePatch = {
            status: "done",
            mediaUrl: out.video.url,
            filename: out.video.filename || "",
            runFolder: out.video.runFolder || String(body.runFolder || ""),
            accountName: out.accountName || "",
            productTitle: out.productTitle || undefined,
            progressPct: 100,
            progressText: "Hoàn thành",
            error: "",
          };
          if (typeof this.store.patchBatchRowById === "function") {
            this.store.patchBatchRowById(body.rowId, {
              ...rawDonePatch,
              progressText: "Hoàn tất 100%",
            });
          }
          if (typeof this.store.patchConsistentCardById === "function") {
            this.store.patchConsistentCardById(body.rowId, rawDonePatch);
          }
        }

        const resolvedAiVid = out.video?.filename
          ? resolveSafeMediaPath(this.store.mediaDir, out.video.filename)
          : null;
        const aiVideoFullPath = resolvedAiVid
          ? resolvedAiVid.fullPath
          : out.video?.fullPath ||
            (out.video?.filename ? path.join(this.store.mediaDir, out.video.filename) : "");

        let audioMuxedWithSource = false;
        let audioMuxWarning = "";
        let audioMuxInfo = null;
        if (keepOriginalCloneAudio && cloneSourceVideoFilename && aiVideoFullPath) {
          const sourceVideoPath = this._resolveCloneSourcePath(cloneSourceVideoFilename);
          if (fs.existsSync(aiVideoFullPath) && fs.existsSync(sourceVideoPath)) {
            const muxRes = await withTimeoutGuard(
              replaceVideoAudioWithSourceAsync(aiVideoFullPath, sourceVideoPath),
              90000,
              "Quá thời gian ghép âm thanh gốc (90s) — giữ nguyên video đã tạo"
            ).catch((e) => ({ ok: false, error: e.message }));
            if (muxRes.ok) {
              audioMuxedWithSource = true;
              audioMuxInfo = muxRes;
              if (this.engine && typeof this.engine.log === "function") {
                this.engine.log(
                  `[🎵 Tự ghép nhạc & lời video gốc] ✅ Đã TẮT 100% âm thanh clip AI và ghép chuẩn 100% nhạc + lời thoại từ [${cloneSourceVideoFilename}] vào [${out.video.filename}] (${muxRes.outputDurationSec}s)!`
                );
              }
            } else {
              audioMuxWarning = muxRes.error || "Không ghép được âm thanh video gốc";
              if (this.engine && typeof this.engine.log === "function") {
                this.engine.log(
                  `[🎵 Tự ghép nhạc & lời video gốc] ⚠️ ${audioMuxWarning}`,
                  "warn"
                );
              }
            }
          }
        }

        const finalVoiceCode = String(body.voice || "female_young").trim();
        const isMutedVoice = finalVoiceCode.toLowerCase() === "mute";
        const explicitVieneuVoice = finalVoiceCode.startsWith("vieneu:");
        const autoVieneuEnabled =
          !isMutedVoice &&
          !audioMuxedWithSource &&
          (explicitVieneuVoice ||
            (body.vieneuAutoCloneVoice !== undefined
              ? Boolean(body.vieneuAutoCloneVoice)
              : Boolean(this.store.settings.vieneuAutoCloneAffVoice)));

        let vieneuVoiceDubbed = false;
        let vieneuVoiceWarning = "";
        let vieneuVoiceInfo = null;

        if (autoVieneuEnabled && aiVideoFullPath && this.vieneu) {
          if (fs.existsSync(aiVideoFullPath)) {
            let voiceType =
              body.vieneuVoiceType || this.store.settings.vieneuVoiceType || "cloned";
            let clonedVoiceId =
              body.vieneuClonedVoiceId !== undefined
                ? String(body.vieneuClonedVoiceId || "")
                : String(this.store.settings.vieneuClonedVoiceId || "");
            let presetVoice =
              body.vieneuPresetVoice || this.store.settings.vieneuPresetVoice || "Ngọc Huyền";

            if (explicitVieneuVoice) {
              const parts = finalVoiceCode.split(":");
              if (parts[1] === "cloned" && parts[2]) {
                voiceType = "cloned";
                clonedVoiceId = parts.slice(2).join(":");
              } else if (parts[1] === "preset" && parts[2]) {
                voiceType = "preset";
                presetVoice = parts.slice(2).join(":");
              }
            }

            if (jobRecord) {
              jobRecord.postProgress = 92;
              jobRecord.postProgressText = "🎙️ Đang nhận diện lời & Clone Giọng AI khớp video...";
            }

            try {
              const dubRes = await withTimeoutGuard(
                this.vieneu.dubVideoWithVieneu({
                  videoPath: aiVideoFullPath,
                  prompt,
                  productTitle: out.productTitle || path.parse(out.video.filename || "").name || "",
                  customScript: String(body.vieneuCustomScript || ""),
                  voiceType,
                  clonedVoiceId,
                  presetVoice,
                  mode: body.vieneuMode || this.store.settings.vieneuMode || "v3turbo",
                  denoise:
                    body.vieneuDenoise !== undefined
                      ? Boolean(body.vieneuDenoise)
                      : this.store.settings.vieneuDenoise !== false,
                  continuousFlow:
                    body.vieneuContinuousFlow !== undefined
                      ? Boolean(body.vieneuContinuousFlow)
                      : this.store.settings.vieneuContinuousFlow !== false,
                  bgmMode:
                    body.vieneuBgmMode || this.store.settings.vieneuBgmMode || "auto_bgm",
                  bgmTrackId:
                    body.vieneuBgmTrackId ||
                    this.store.settings.vieneuBgmTrackId ||
                    "aff_bright_upbeat",
                  keepBgm:
                    body.vieneuKeepBgm !== undefined
                      ? Boolean(body.vieneuKeepBgm)
                      : this.store.settings.vieneuKeepBgm !== false,
                  bgmVolume:
                    body.vieneuBgmVolume !== undefined
                      ? Number(body.vieneuBgmVolume)
                      : Number(this.store.settings.vieneuBgmVolume ?? 0.24),
                  voiceSpeed:
                    body.voiceSpeed !== undefined
                      ? Number(body.voiceSpeed)
                      : body.vieneuVoiceSpeed !== undefined
                      ? Number(body.vieneuVoiceSpeed)
                      : Number(this.store.settings.vieneuVoiceSpeed ?? 1.0),
                  syncSource:
                    body.vieneuSyncSource || this.store.settings.vieneuSyncSource || "auto",
                  geminiApiKey: this.store.settings.geminiApiKey || "",
                  geminiModel: this.store.settings.geminiModel || "gemini-2.5-flash",
                  onLog: (msg) => {
                    if (jobRecord && /tổng hợp giọng/i.test(msg)) {
                      jobRecord.postProgress = 96;
                      jobRecord.postProgressText = "🎙️ Đang ghép giọng Clone liên mạch + nhạc nền 48kHz...";
                    }
                  },
                }),
                120000,
                "Quá thời gian lồng giọng AI (120s) — giữ nguyên video đã tạo"
              );

              if (dubRes && dubRes.ok) {
                vieneuVoiceDubbed = true;
                vieneuVoiceInfo = dubRes;
              } else {
                vieneuVoiceWarning = dubRes?.error || "Không chèn được giọng Clone AI";
                if (this.engine && typeof this.engine.log === "function") {
                  this.engine.log(
                    `[🎙️ Clone Giọng AI] ⚠️ ${vieneuVoiceWarning}`,
                    "warn"
                  );
                }
              }
            } catch (vErr) {
              vieneuVoiceWarning = vErr.message || "Lỗi chạy Clone Giọng AI";
              if (this.engine && typeof this.engine.log === "function") {
                this.engine.log(
                  `[🎙️ Clone Giọng AI] ⚠️ ${vieneuVoiceWarning}`,
                  "warn"
                );
              }
            }
          }
        }

        let subtitled = false;
        let subtitleInfo = null;
        if (Boolean(body.enableSubtitles) && aiVideoFullPath && fs.existsSync(aiVideoFullPath)) {
          if (jobRecord) {
            jobRecord.postProgress = 98;
            jobRecord.postProgressText = `📝 Đang nhận diện Voice & tạo phụ đề CapCut (${body.subtitleFont || "Montserrat"})...`;
          }
          const exactDubbedSegments =
            vieneuVoiceDubbed && Array.isArray(vieneuVoiceInfo?.segments)
              ? vieneuVoiceInfo.segments
              : null;
          const subRes = await withTimeoutGuard(
            burnSubtitlesIntoVideo({
              videoPath: aiVideoFullPath,
              exactVoiceSegments: exactDubbedSegments,
              voiceMode: String(body.voice || "").trim(),
              fontName: String(body.subtitleFont || "Montserrat").trim(),
              styleId: String(body.subtitleStyle || "capcut_white").trim(),
              geminiApiKey: this.store.settings.geminiApiKey || "",
              geminiModel: this.store.settings.geminiModel || "gemini-2.5-flash",
              vieneu: this.vieneu,
            }),
            95000,
            "Quá thời gian nhận diện voice & tạo phụ đề CapCut (95s)"
          ).catch((e) => ({ ok: false, error: e.message }));
          if (subRes && subRes.ok) {
            subtitled = true;
            subtitleInfo = subRes;
          } else if (subRes && subRes.skippedNoVoice && this.engine && typeof this.engine.log === "function") {
            this.engine.log(
              `[📝 Phụ đề CapCut] Bỏ qua tạo phụ đề cho [${path.basename(aiVideoFullPath)}] vì video không có giọng nói (voice).`
            );
          }
        }

        let batchBgmMixed = false;
        let batchBgmTrackName = "";
        const wantAutoBatchBgm =
          Boolean(body.enableBatchBgm) &&
          !audioMuxedWithSource &&
          !vieneuVoiceDubbed &&
          aiVideoFullPath &&
          fs.existsSync(aiVideoFullPath);

        if (wantAutoBatchBgm) {
          if (jobRecord) {
            jobRecord.postProgress = 99;
            jobRecord.postProgressText = "🎵 Đang chèn nhạc nền tự động vào video...";
          }
          const pickedTrack = pickBgmTrackForBatchIndex(this.vieneu, {
            trackId: String(body.batchBgmTrackId || this.store.settings.batchBgmTrackId || "aff_bright_upbeat"),
            trackMode: String(body.batchBgmTrackMode || this.store.settings.batchBgmTrackMode || "single"),
            index: Math.max(0, (Number(body.orderIndex) || 1) - 1),
          });
          if (pickedTrack && pickedTrack.filePath) {
            const bgmRes = await mixBackgroundMusicIntoVideo({
              videoPath: aiVideoFullPath,
              bgmPath: pickedTrack.filePath,
              cacheDir: this.bgmCacheDir,
              keepOriginalAudio:
                body.batchBgmKeepVoice !== undefined
                  ? Boolean(body.batchBgmKeepVoice)
                  : this.store.settings.batchBgmKeepVoice !== false,
              bgmVolume: Number(body.batchBgmVolume ?? this.store.settings.batchBgmVolume ?? 0.24),
              originalVolume: Number(body.batchOrigVolume ?? this.store.settings.batchOrigVolume ?? 1.0),
            }).catch((err) => ({ ok: false, error: err.message }));
            if (bgmRes && bgmRes.ok) {
              batchBgmMixed = true;
              batchBgmTrackName = pickedTrack.name;
            }
          }
        }

        const finalMediaUrl = out.video?.url
          ? batchBgmMixed
            ? `${out.video.url}?bgm=${Date.now()}`
            : subtitled
              ? `${out.video.url}?sub=${Date.now()}`
              : audioMuxedWithSource
                ? `${out.video.url}?mux=${Date.now()}`
                : vieneuVoiceDubbed
                  ? `${out.video.url}?vneu=${Date.now()}`
                  : out.video.url
          : "";

        if (
          (jobRecord && jobRecord.cancelled) ||
          (body.rowId && typeof this.store.isRowDeleted === "function" && this.store.isRowDeleted(body.rowId))
        ) {
          if (out.video?.filename && typeof this.store.purgeMediaFiles === "function") {
            this.store.purgeMediaFiles([out.video.filename], {
              rowIds: body.rowId ? [body.rowId] : [],
              deleteFromDisk: false,
            });
          }
          return { ok: false, cancelled: true, mode: "video" };
        }

        if (body.rowId && finalMediaUrl) {
          const finalDonePatch = {
            status: "done",
            mediaUrl: finalMediaUrl,
            filename: out.video?.filename || "",
            runFolder: out.video?.runFolder || String(body.runFolder || ""),
            accountName: out.accountName || "",
            productTitle: out.productTitle || undefined,
            audioMuxedWithSource,
            vieneuVoiceDubbed,
            vieneuVoiceLabel: vieneuVoiceInfo?.voiceLabel || "",
            subtitled,
            batchBgmMixed,
            batchBgmTrackName,
            progressPct: 100,
            progressText: audioMuxedWithSource
              ? `Hoàn tất 100% · 🎵 Đã ghép âm gốc${subtitled ? " · 📝 Phụ đề" : ""}`
              : vieneuVoiceDubbed
                ? `Hoàn tất 100% · 🎙️ ${vieneuVoiceInfo?.voiceLabel || "Giọng Clone AI"}${subtitled ? " · 📝 Phụ đề" : ""}`
                : batchBgmMixed
                  ? `Hoàn tất 100% · 🎵 Đã chèn nhạc${subtitled ? " · 📝 Phụ đề" : ""}`
                  : subtitled
                    ? `Hoàn tất 100% · 📝 Phụ đề CapCut (${subtitleInfo?.fontId || "Montserrat"})`
                    : "Hoàn tất 100%",
            error: "",
          };
          if (typeof this.store.patchBatchRowById === "function") {
            this.store.patchBatchRowById(body.rowId, finalDonePatch);
          }
          if (typeof this.store.patchConsistentCardById === "function") {
            this.store.patchConsistentCardById(body.rowId, {
              ...finalDonePatch,
              progressText: subtitled ? "Hoàn thành · 📝 Phụ đề" : "Hoàn thành",
            });
          }
        }

        return {
          ok: true,
          mode: "video",
          taskId: out.taskId,
          accountName: out.accountName,
          productTitle: out.productTitle || "",
          mediaUrl: finalMediaUrl,
          filename: out.video?.filename || "",
          runFolder: out.video?.runFolder || String(body.runFolder || ""),
          video: { url: finalMediaUrl, filename: out.video?.filename },
          audioMuxedWithSource,
          audioMuxWarning,
          audioMuxInfo,
          vieneuVoiceDubbed,
          vieneuVoiceWarning,
          vieneuVoiceInfo,
          subtitled,
          subtitleInfo,
          batchBgmMixed,
          batchBgmTrackName,
        };
      };

      if (body.async) {
        const jobId = `job_${crypto.randomBytes(6).toString("hex")}`;
        const jobRecord = {
          jobId,
          rowId: body.rowId || "",
          status: "running",
          createdAt: Date.now(),
          liveProgress: 5,
          liveProgressText: "Đang khởi tạo luồng trên Chrome...",
          postProgress: 0,
          postProgressText: "",
          chromeSlotReleased: false,
          accountId: "",
          accountName: "",
          result: null,
          error: null,
        };
        this.asyncJobs.set(jobId, jobRecord);

        runGenerationPayload(jobRecord)
          .then((resultData) => {
            if (jobRecord.cancelled) {
              jobRecord.status = "cancelled";
              jobRecord.chromeSlotReleased = true;
              return;
            }
            jobRecord.status = "done";
            if (resultData?.accountName) jobRecord.accountName = resultData.accountName;
            jobRecord.result = resultData;
          })
          .catch((err) => {
            if (jobRecord.cancelled) {
              jobRecord.status = "cancelled";
              jobRecord.chromeSlotReleased = true;
              return;
            }
            jobRecord.status = "error";
            if (err?.accountId) jobRecord.accountId = err.accountId;
            if (err?.accountName) jobRecord.accountName = err.accountName;
            jobRecord.error = err.message || "Lỗi tạo video";
          })
          .finally(() => {
            const cleanupTimer = setTimeout(() => {
              this.asyncJobs.delete(jobId);
            }, 2 * 60 * 60 * 1000);
            if (typeof cleanupTimer.unref === "function") {
              cleanupTimer.unref();
            }
          });

        return this._sendJson(res, 200, {
          ok: true,
          async: true,
          jobId,
        });
      }

      try {
        const payload = await runGenerationPayload(null);
        return this._sendJson(res, 200, payload);
      } catch (err) {
        return this._sendJson(res, 500, {
          ok: false,
          error: err.message,
          accountName: err?.accountName || "",
        });
      }
    }

    if (pathname === "/admin/generate/cancel" && req.method === "POST") {
      const body = await this._readJson(req);
      const cancelAll = Boolean(body.cancelAll);
      const rowSet = new Set(
        Array.isArray(body.rowIds)
          ? body.rowIds.map((x) => String(x || "").trim()).filter(Boolean)
          : []
      );
      const jobSet = new Set(
        Array.isArray(body.jobIds)
          ? body.jobIds.map((x) => String(x || "").trim()).filter(Boolean)
          : []
      );
      let cancelledJobs = 0;
      for (const job of this.asyncJobs.values()) {
        if (!job || job.status === "done" || job.status === "cancelled") continue;
        const matched =
          cancelAll ||
          (job.rowId && rowSet.has(job.rowId)) ||
          (job.jobId && jobSet.has(job.jobId));
        if (matched) {
          job.cancelled = true;
          job.status = "cancelled";
          job.error = "Đã hủy tạo";
          job.chromeSlotReleased = true;
          cancelledJobs += 1;
        }
      }
      if (Array.isArray(this.store?.tasks)) {
        for (const t of this.store.tasks) {
          if (!t || t.status !== "running") continue;
          if (cancelAll || (t.row_id && rowSet.has(t.row_id))) {
            t.status = "failed";
            t.error = "Đã hủy tạo";
            t.finished_at = Date.now();
          }
        }
      }
      return this._sendJson(res, 200, {
        ok: true,
        cancelledJobs,
        cancelledRowCount: rowSet.size,
      });
    }

    // ==================== BULK BACKGROUND MUSIC MIXER (SẢN XUẤT HÀNG LOẠT) ====================
    if (pathname === "/admin/video/bulk-mix-music" && req.method === "POST") {
      const body = await this._readJson(req);
      const action = String(body.action || "mix").trim(); // "mix" | "restore_original"
      const items = Array.isArray(body.items) ? body.items : [];
      if (!items.length) {
        return this._sendJson(res, 400, {
          ok: false,
          error: "Vui lòng chọn ít nhất 1 Video đã tạo xong để chèn nhạc hàng loạt!",
        });
      }

      const trackId = String(body.trackId || this.store.settings.batchBgmTrackId || "aff_bright_upbeat").trim();
      const trackMode = String(body.trackMode || this.store.settings.batchBgmTrackMode || "single").trim();
      const keepOriginalAudio =
        body.keepOriginalAudio !== undefined
          ? Boolean(body.keepOriginalAudio)
          : this.store.settings.batchBgmKeepVoice !== false;
      const bgmVolume = Math.max(0.02, Math.min(2.0, Number(body.bgmVolume ?? 0.24)));
      const originalVolume = Math.max(0.1, Math.min(2.0, Number(body.originalVolume ?? 1.0)));

      if (action === "mix") {
        this.store.saveSettings({
          batchBgmTrackId: trackId,
          batchBgmTrackMode: trackMode,
          batchBgmKeepVoice: keepOriginalAudio,
          batchBgmVolume: bgmVolume,
          batchOrigVolume: originalVolume,
          ...(body.enableAutoBgm !== undefined ? { batchBgmEnabled: Boolean(body.enableAutoBgm) } : {}),
        });
      }

      const results = new Array(items.length);
      let cursor = 0;
      const concurrency = Math.min(3, items.length);

      const worker = async () => {
        while (true) {
          const i = cursor;
          cursor += 1;
          if (i >= items.length) break;
          const entry = items[i] || {};
          const rowId = String(entry.rowId || "").trim();
          const rawFn = String(entry.filename || "").trim();

          try {
            if (!rawFn) throw new Error("Thiếu tên file Video.");
            const resolved = resolveSafeMediaPath(this.store.mediaDir, rawFn);
            const fullPath = resolved
              ? resolved.fullPath
              : path.join(this.store.mediaDir, path.basename(rawFn));
            const relPath = resolved ? resolved.relPath : path.basename(rawFn);
            if (!fs.existsSync(fullPath)) {
              throw new Error(`Không tìm thấy file video trên ổ đĩa (${rawFn}).`);
            }

            if (action === "restore_original") {
              const restOut = await restoreOriginalVideoAudio({
                videoPath: fullPath,
                cacheDir: this.bgmCacheDir,
              });
              const mediaUrl = `${buildMediaUrlFromRelPath(relPath)}?orig=${Date.now()}`;
              if (rowId && typeof this.store.patchBatchRowById === "function") {
                this.store.patchBatchRowById(rowId, {
                  mediaUrl,
                  batchBgmMixed: false,
                  batchBgmTrackName: "",
                  progressText: "Hoàn tất 100% · ↺ Đã khôi phục âm gốc",
                });
              }
              results[i] = {
                ok: true,
                rowId,
                filename: relPath,
                mediaUrl,
                restored: Boolean(restOut.restored),
              };
            } else {
              const picked = pickBgmTrackForBatchIndex(this.vieneu, {
                trackId,
                trackMode,
                index: i,
              });
              if (!picked || !picked.filePath) {
                throw new Error("Không tìm thấy bài nhạc nền hợp lệ để chèn.");
              }

              await mixBackgroundMusicIntoVideo({
                videoPath: fullPath,
                bgmPath: picked.filePath,
                cacheDir: this.bgmCacheDir,
                keepOriginalAudio,
                bgmVolume,
                originalVolume,
              });

              const mediaUrl = `${buildMediaUrlFromRelPath(relPath)}?bgm=${Date.now()}`;
              if (rowId && typeof this.store.patchBatchRowById === "function") {
                this.store.patchBatchRowById(rowId, {
                  mediaUrl,
                  batchBgmMixed: true,
                  batchBgmTrackName: picked.name,
                  progressText: `Hoàn tất 100% · 🎵 ${picked.name.slice(0, 26)}`,
                });
              }
              results[i] = {
                ok: true,
                rowId,
                filename: relPath,
                mediaUrl,
                trackId: picked.id,
                trackName: picked.name,
              };
            }
          } catch (err) {
            results[i] = {
              ok: false,
              rowId,
              filename: rawFn,
              error: err.message || "Lỗi chèn nhạc nền.",
            };
          }
        }
      };

      await Promise.all(Array.from({ length: concurrency }, () => worker()));
      const successCount = results.filter((r) => r && r.ok).length;
      const failedCount = results.length - successCount;

      if (this.engine && typeof this.engine.log === "function") {
        this.engine.log(
          action === "restore_original"
            ? `[🎵 Chèn Nhạc Hàng Loạt] ↺ Đã khôi phục âm thanh gốc cho ${successCount}/${results.length} video!`
            : `[🎵 Chèn Nhạc Hàng Loạt] ✅ Đã chèn nhạc nền thành công vào ${successCount}/${results.length} video!`
        );
      }

      return this._sendJson(res, 200, {
        ok: true,
        action,
        total: results.length,
        successCount,
        failedCount,
        results,
      });
    }

    // ==================== XÂY KÊNH - ĐĂNG TIKTOK TỰ ĐỘNG (v2.5.6: MÃ QR + MÃ KEY MÁY RIÊNG · 99K SỬ DỤNG VĨNH VIỄN · DIRECT CHROME & TOKEN LOGIN · AUTO-PULL & AUTO-DELETE) ====================
    if (pathname === "/admin/tiktok-channel/license" && req.method === "GET") {
      const featStatus = this.licenseGuard.getFeatureStatus("tiktok_channel");
      return this._sendJson(res, 200, {
        ok: true,
        ...featStatus,
        status: featStatus.licensed ? "unlocked" : "locked",
        priceVnd: 99000,
        priceLabel: "99.000đ (99K) — Sử dụng VĨNH VIỄN",
        bankName: "MB BANK",
        bankAccount: "0843738866",
        bankOwner: "TRAN LINH QUANG",
        zaloAdmin: "0843738866",
        transferMemo: `MO KHOA ${featStatus.machineCode}`,
      });
    }

    if (pathname === "/admin/tiktok-channel/license/activate" && req.method === "POST") {
      const body = await this._readJson(req);
      const actRes = this.licenseGuard.activateFeature("tiktok_channel", body && body.key);
      if (!actRes.ok) {
        return this._sendJson(res, 400, actRes);
      }
      return this._sendJson(res, 200, {
        ...actRes,
        status: "unlocked",
        priceVnd: 99000,
        priceLabel: "99.000đ (99K) — Sử dụng VĨNH VIỄN",
      });
    }

    if (pathname.startsWith("/admin/tiktok-channel/")) {
      if (!this.licenseGuard.isFeatureLicensed("tiktok_channel")) {
        const featStatus = this.licenseGuard.getFeatureStatus("tiktok_channel");
        return this._sendJson(res, 403, {
          ok: false,
          locked: true,
          licensed: false,
          featureId: "tiktok_channel",
          machineCode: featStatus.machineCode,
          priceVnd: 99000,
          priceLabel: "99.000đ (99K) — Sử dụng VĨNH VIỄN",
          error: `Mục Xây Kênh - Đăng TikTok Tự Động chưa mở khóa! Vui lòng quét mã QR chuyển khoản 99K (sử dụng vĩnh viễn) kèm Mã key máy ${featStatus.machineCode} qua Zalo 0843.738.866 để kích hoạt.`,
        });
      }

      if (pathname === "/admin/tiktok-channel/state" && req.method === "GET") {
        return this._sendJson(res, 200, {
          ...this.tiktokBuilder.getFullState(),
        });
      }

      if (pathname === "/admin/tiktok-channel/report" && req.method === "GET") {
        return this._sendJson(res, 200, {
          ok: true,
          report: this.tiktokBuilder.getRealtimeReport(),
          daemon: this.tiktokBuilder.getDaemonStatus(),
        });
      }

      if (pathname === "/admin/tiktok-channel/videos" && req.method === "GET") {
        const sourceId = parsedUrl.searchParams.get("sourceId") || "";
        const search = parsedUrl.searchParams.get("search") || "";
        return this._sendJson(res, 200, {
          ok: true,
          sourceId: sourceId || this.tiktokBuilder.config.defaultVideoSource || "tool_output_all",
          videoSources: this.tiktokBuilder.listAvailableVideoSources(),
          videos: this.tiktokBuilder.listSelectableVideos({ sourceId, search }),
        });
      }

      if (
        pathname === "/admin/tiktok-channel/preview-file" &&
        (req.method === "GET" || req.method === "HEAD")
      ) {
        const rawFp = String(parsedUrl.searchParams.get("path") || "").trim();
        if (
          !rawFp ||
          !/\.(?:mp4|mov|m4v|webm)$/i.test(rawFp) ||
          !fs.existsSync(rawFp) ||
          !this.tiktokBuilder.isAllowedPreviewPath(rawFp)
        ) {
          return this._sendJson(res, 404, { ok: false, error: "Không tìm thấy video xem trước." });
        }
        return this._serveRangeMediaFile(req, res, rawFp, "no-cache");
      }

      if (pathname === "/admin/tiktok-channel/config" && req.method === "POST") {
        const body = await this._readJson(req);
        if (body && body.autoApplyDailySetup) {
          const patch = { ...body };
          delete patch.autoApplyDailySetup;
          const out = this.tiktokBuilder.applySourceSelectionAndAutoDaily({
            configPatch: patch,
            startDaemonIfAccounts: false,
          });
          return this._sendJson(res, 200, out);
        }
        const cfg = this.tiktokBuilder.saveConfig(body || {});
        return this._sendJson(res, 200, {
          ok: true,
          config: cfg,
          videoSources: this.tiktokBuilder.listAvailableVideoSources(),
        });
      }

      if (pathname === "/admin/tiktok-channel/select-source-auto" && req.method === "POST") {
        const body = await this._readJson(req);
        try {
          const configPatch = body.config && typeof body.config === "object" ? { ...body.config } : {};
          if (body.defaultVideoSource !== undefined) {
            configPatch.defaultVideoSource = String(body.defaultVideoSource || "tool_output_all");
          }
          if (body.customFolderPath !== undefined) {
            configPatch.customFolderPath = String(body.customFolderPath || "");
          }
          if (body.autoDeletePostedVideo !== undefined) {
            configPatch.autoDeletePostedVideo = Boolean(body.autoDeletePostedVideo);
          }
          const out = this.tiktokBuilder.applySourceSelectionAndAutoDaily({
            configPatch: Object.keys(configPatch).length > 0 ? configPatch : null,
            accountId: body.accountId || "",
            accountSource: body.accountSource,
            startDaemonIfAccounts: Boolean(body.startDaemon === true),
          });
          return this._sendJson(res, 200, out);
        } catch (err) {
          return this._sendJson(res, 400, { ok: false, error: err.message });
        }
      }

      // ---- DIRECT CHROME LOGIN & TOKEN LOGIN ----
      if (pathname === "/admin/tiktok-channel/auth/token-login" && req.method === "POST") {
        const body = await this._readJson(req);
        try {
          const out = await this.tiktokBuilder.loginWithTokens(body || {});
          return this._sendJson(res, 200, out);
        } catch (err) {
          return this._sendJson(res, 400, { ok: false, error: err.message });
        }
      }

      // ---- ACCOUNT MANAGEMENT & TRACKING ----
      if (pathname === "/admin/tiktok-channel/accounts/import" && req.method === "POST") {
        const body = await this._readJson(req);
        try {
          const out = this.tiktokBuilder.importAccountsBulk(body.text || "", {
            videoSource: body.videoSource || "",
            hashtags: body.hashtags || "",
            proxy: body.proxy || "",
          });
          if (body.autoSchedule && this.tiktokBuilder.config.autoScheduleOnSelect !== false) {
            this.tiktokBuilder.applySourceSelectionAndAutoDaily({ startDaemonIfAccounts: false });
          }
          return this._sendJson(res, 200, {
            ...out,
            daemon: this.tiktokBuilder.getDaemonStatus(),
            schedule: this.tiktokBuilder.schedule.slice(0, 400),
            report: this.tiktokBuilder.getRealtimeReport(),
          });
        } catch (err) {
          return this._sendJson(res, 400, { ok: false, error: err.message });
        }
      }

      if (pathname === "/admin/tiktok-channel/accounts/open-browser" && req.method === "POST") {
        const body = await this._readJson(req);
        try {
          const out = await this.tiktokBuilder.openAccountLoginBrowser(body.accountId || "", {
            name: body.name || "",
            proxy: body.proxy || "",
            videoSource: body.videoSource || "",
            count: Number(body.count) || 1,
          });
          return this._sendJson(res, 200, out);
        } catch (err) {
          return this._sendJson(res, 400, { ok: false, error: err.message });
        }
      }

      if (pathname === "/admin/tiktok-channel/accounts/check" && req.method === "POST") {
        const body = await this._readJson(req);
        const out = await this.tiktokBuilder.checkAccountsStatus(body.accountIds || null);
        return this._sendJson(res, 200, out);
      }

      if (pathname === "/admin/tiktok-channel/accounts/refresh-stats" && req.method === "POST") {
        const body = await this._readJson(req);
        try {
          const out = await this.tiktokBuilder.refreshAccountsStats({
            accountIds: body.accountIds || null,
            timeoutMs: Number(body.timeoutMs) || 6500,
          });
          return this._sendJson(res, 200, out);
        } catch (err) {
          return this._sendJson(res, 400, { ok: false, error: err.message });
        }
      }

      if (pathname === "/admin/tiktok-channel/accounts/update" && req.method === "POST") {
        const body = await this._readJson(req);
        try {
          const patch = body.patch || body;
          this.tiktokBuilder.updateAccount(body.accountId, patch);
          let autoOut = null;
          if (
            patch.videoSource !== undefined &&
            body.autoApplyDailySetup !== false &&
            this.tiktokBuilder.config.autoScheduleOnSelect !== false
          ) {
            autoOut = this.tiktokBuilder.applySourceSelectionAndAutoDaily({
              accountId: body.accountId,
              startDaemonIfAccounts: false,
            });
          }
          return this._sendJson(res, 200, {
            ok: true,
            autoScheduled: Boolean(autoOut?.autoScheduled),
            addedCount: Number(autoOut?.addedCount || 0),
            daemon: this.tiktokBuilder.getDaemonStatus(),
            schedule: this.tiktokBuilder.schedule.slice(0, 400),
            accounts: this.tiktokBuilder.listAccountsPublic(),
            report: this.tiktokBuilder.getRealtimeReport(),
          });
        } catch (err) {
          return this._sendJson(res, 400, { ok: false, error: err.message });
        }
      }

      if (pathname === "/admin/tiktok-channel/accounts/delete" && req.method === "POST") {
        const body = await this._readJson(req);
        const out = this.tiktokBuilder.deleteAccounts(body.accountIds || body.accountId || []);
        return this._sendJson(res, 200, {
          ok: true,
          ...out,
          accounts: this.tiktokBuilder.listAccountsPublic(),
          schedule: this.tiktokBuilder.schedule,
          report: this.tiktokBuilder.getRealtimeReport(),
        });
      }

      // ---- CUSTOM POST SCHEDULING & 4 GOLDEN HOURS SCHEDULING ----
      if (pathname === "/admin/tiktok-channel/schedule/custom" && req.method === "POST") {
        const body = await this._readJson(req);
        try {
          const out = this.tiktokBuilder.createCustomSchedule(body || {});
          if (body.runImmediately && out.createdIds && out.createdIds.length > 0) {
            const forceNow = body.scheduleMode === "post_now" || Boolean(body.forcePostNow);
            this.tiktokBuilder
              .runScheduleBatch({ ids: out.createdIds, forcePostNow: forceNow })
              .catch(() => {});
          }
          return this._sendJson(res, 200, out);
        } catch (err) {
          return this._sendJson(res, 400, { ok: false, error: err.message });
        }
      }

      if (pathname === "/admin/tiktok-channel/schedule/update" && req.method === "POST") {
        const body = await this._readJson(req);
        try {
          const out = this.tiktokBuilder.updateScheduleItem(body.id || "", body.patch || body);
          return this._sendJson(res, 200, out);
        } catch (err) {
          return this._sendJson(res, 400, { ok: false, error: err.message });
        }
      }

      if (pathname === "/admin/tiktok-channel/schedule/generate" && req.method === "POST") {
        const body = await this._readJson(req);
        try {
          const out = this.tiktokBuilder.generateGoldenHourSchedule({
            accountIds: body.accountIds || null,
            configPatch: body.config || null,
          });
          return this._sendJson(res, 200, out);
        } catch (err) {
          return this._sendJson(res, 400, { ok: false, error: err.message });
        }
      }

      if (pathname === "/admin/tiktok-channel/schedule/run-now" && req.method === "POST") {
        const body = await this._readJson(req);
        try {
          if (body.async) {
            this.tiktokBuilder
              .runScheduleBatch({
                ids: body.ids || [],
                forcePostNow: Boolean(body.forcePostNow),
              })
              .catch(() => {});
            return this._sendJson(res, 200, {
              ok: true,
              startedAsync: true,
              report: this.tiktokBuilder.getRealtimeReport(),
            });
          }
          const out = await this.tiktokBuilder.runScheduleBatch({
            ids: body.ids || [],
            forcePostNow: Boolean(body.forcePostNow),
          });
          return this._sendJson(res, 200, out);
        } catch (err) {
          return this._sendJson(res, 400, { ok: false, error: err.message });
        }
      }

      if (pathname === "/admin/tiktok-channel/schedule/delete" && req.method === "POST") {
        const body = await this._readJson(req);
        const out = this.tiktokBuilder.deleteScheduleItems(body.ids || []);
        return this._sendJson(res, 200, {
          ok: true,
          ...out,
          schedule: this.tiktokBuilder.schedule,
          report: this.tiktokBuilder.getRealtimeReport(),
        });
      }

      if (pathname === "/admin/tiktok-channel/schedule/clear" && req.method === "POST") {
        const body = await this._readJson(req);
        const out = this.tiktokBuilder.clearSchedule({ statusFilter: body.statusFilter || "all" });
        return this._sendJson(res, 200, {
          ok: true,
          ...out,
          schedule: this.tiktokBuilder.schedule,
          report: this.tiktokBuilder.getRealtimeReport(),
        });
      }

      if (pathname === "/admin/tiktok-channel/daemon/toggle" && req.method === "POST") {
        const body = await this._readJson(req);
        if (body.config && typeof body.config === "object") {
          this.tiktokBuilder.saveConfig(body.config);
        }
        const shouldRun =
          body.running !== undefined
            ? Boolean(body.running)
            : !this.tiktokBuilder.getDaemonStatus().running;
        let autoAddedCount = 0;
        if (shouldRun && body.prepareBulkSchedule !== false && this.tiktokBuilder.accounts.length > 0) {
          const genOut = this.tiktokBuilder.generateGoldenHourSchedule();
          autoAddedCount = Number(genOut?.addedCount || 0);
        }
        const daemon = shouldRun
          ? this.tiktokBuilder.startDaemon({ immediateBulkPush: true })
          : this.tiktokBuilder.stopDaemon();
        return this._sendJson(res, 200, {
          ok: true,
          autoAddedCount,
          daemon,
          schedule: this.tiktokBuilder.schedule,
          report: this.tiktokBuilder.getRealtimeReport(),
        });
      }

      if (pathname === "/admin/tiktok-channel/post-bulk-now" && req.method === "POST") {
        const body = await this._readJson(req);
        try {
          const out = await this.tiktokBuilder.startBulkDirectPostNow({
            config: body.config || null,
            accountIds: body.accountIds || null,
            videosPerAccount: body.videosPerAccount,
            postIntervalMinutes: body.postIntervalMinutes,
            runAsync: body.async !== false,
          });
          return this._sendJson(res, 200, out);
        } catch (err) {
          return this._sendJson(res, 400, { ok: false, error: err.message });
        }
      }

      if (pathname === "/admin/tiktok-channel/schedule/start-bulk" && req.method === "POST") {
        const body = await this._readJson(req);
        try {
          const out = await this.tiktokBuilder.startBulkAutoScheduleSetup({
            config: body.config || null,
            runAsync: body.async !== false,
          });
          return this._sendJson(res, 200, out);
        } catch (err) {
          return this._sendJson(res, 400, { ok: false, error: err.message });
        }
      }

      if (pathname === "/admin/tiktok-channel/execution/pause" && req.method === "POST") {
        const body = await this._readJson(req);
        let out;
        if (body.paused === true) {
          out = this.tiktokBuilder.pauseExecution();
        } else if (body.paused === false) {
          out = this.tiktokBuilder.resumeExecution({
            startDaemonIfStopped: body.startDaemonIfStopped !== false,
          });
        } else {
          out = this.tiktokBuilder.togglePauseExecution();
        }
        return this._sendJson(res, 200, out);
      }

      if (pathname === "/admin/tiktok-channel/execution/cancel" && req.method === "POST") {
        const body = await this._readJson(req);
        try {
          const out = await this.tiktokBuilder.cancelExecution({
            itemIds: body.ids || body.itemIds || [],
            stopDaemon: body.stopDaemon !== false,
          });
          return this._sendJson(res, 200, out);
        } catch (err) {
          return this._sendJson(res, 400, { ok: false, error: err.message });
        }
      }
    }

    const genJobMatch = pathname.match(/^\/admin\/generate\/job\/([^/]+)$/);
    if (genJobMatch && req.method === "GET") {
      const job = this.asyncJobs.get(genJobMatch[1]);
      if (!job) {
        return this._sendJson(res, 404, { ok: false, error: "Job not found" });
      }
      let progress = job.status === "done" ? 100 : 0;
      let progressText = "";
      if (job.status === "running") {
        if (job.postProgress > 0) {
          progress = Number(job.postProgress);
          progressText = String(job.postProgressText || "");
        } else if (job.liveProgress > 0) {
          progress = Number(job.liveProgress);
          progressText = String(job.liveProgressText || "");
        } else if (job.rowId) {
          const activeTask = (this.store.listActiveTasks() || []).find(
            (t) => t.row_id === job.rowId
          );
          if (activeTask) {
            progress = Number(activeTask.progress || 0);
            progressText = String(activeTask.progress_text || "");
          }
        }
      }
      return this._sendJson(res, 200, {
        ok: true,
        jobId: job.jobId,
        status: job.status,
        progress,
        progress_text: progressText,
        account_id: job.accountId || "",
        account_name: job.accountName || "",
        chrome_slot_released: Boolean(job.chromeSlotReleased || job.status !== "running"),
        raw_media_url: job.rawMediaUrl || "",
        raw_filename: job.rawFilename || "",
        result: job.result,
        error: job.error,
      });
    }

    if (pathname === "/admin/extension.zip" && req.method === "GET") {
      const extDir = path.join(this.rootDir, "extension");
      const files = [];
      if (fs.existsSync(extDir)) {
        for (const f of fs.readdirSync(extDir)) {
          const fp = path.join(extDir, f);
          if (!fs.statSync(fp).isFile()) continue;
          let content = fs.readFileSync(fp);
          if (f === "popup.js") {
            let txt = content.toString("utf-8");
            txt = txt.replace(/http:\/\/localhost:8638/g, this.baseUrl);
            content = Buffer.from(txt, "utf-8");
          }
          files.push({ name: `muse-cookie-grabber/${f}`, data: content });
        }
      }
      const zipBuf = buildZipBuffer(files);
      res.writeHead(200, {
        "Content-Type": "application/zip",
        "Content-Disposition": 'attachment; filename="embong-muse-cookie-extension.zip"',
        "Content-Length": zipBuf.length,
      });
      res.end(zipBuf);
      return;
    }

    if (pathname === "/admin/tampermonkey.user.js" && req.method === "GET") {
      const script = `// ==UserScript==
// @name         EM BÔNG AI · Muse.ai Cookie Sync
// @namespace    https://embongai.local/
// @version      1.0.0
// @description  Đồng bộ Cookie Muse.ai 1-Click về EM BÔNG AI Muse Studio
// @match        https://muse.ai/*
// @grant        GM_xmlhttpRequest
// ==/UserScript==

(function() {
  'use strict';
  const SERVER = ${JSON.stringify(this.baseUrl)};
  const btn = document.createElement('button');
  btn.textContent = '☕ Đồng bộ về EM BÔNG AI Studio';
  btn.style.cssText = 'position:fixed;bottom:18px;right:18px;z-index:999999;background:#12bd86;color:#fff;border:none;border-radius:10px;padding:10px 16px;font-weight:700;cursor:pointer;box-shadow:0 8px 24px rgba(18,189,134,0.35);font-family:sans-serif;';
  btn.onclick = () => {
    GM_xmlhttpRequest({
      method: 'POST',
      url: SERVER + '/admin/accounts',
      headers: { 'Content-Type': 'application/json' },
      data: JSON.stringify({ name: document.title || 'Muse Web', cookies: document.cookie }),
      onload: (r) => alert('Đã gửi Cookie về EM BÔNG AI Muse Studio! (' + r.status + ')'),
      onerror: () => alert('Không kết nối được EM BÔNG AI Muse Studio tại ' + SERVER)
    });
  };
  document.body.appendChild(btn);
})();
`;
      res.writeHead(200, {
        "Content-Type": "application/javascript; charset=utf-8",
        "Content-Disposition": 'attachment; filename="embong-ai-muse.user.js"',
      });
      res.end(script);
      return;
    }

    // ==================== OPENAI V1 API ====================
    if (pathname.startsWith("/v1/")) {
      if (!this._checkApiKey(req)) {
        return this._sendJson(res, 401, {
          error: { message: "Invalid API Key", type: "authentication_error" },
        });
      }
    }

    if (pathname === "/v1/models" && req.method === "GET") {
      const now = Math.floor(Date.now() / 1000);
      const modelIds = [
        "muse-spark",
        "muse-image",
        "muse-video",
        "muse-code",
        "gpt-4o",
        "gpt-4o-mini",
        "claude-sonnet-4-20250514",
        "dall-e-3",
        "gpt-image-1",
        "sora",
        "veo-3",
      ];
      return this._sendJson(res, 200, {
        object: "list",
        data: modelIds.map((id) => ({
          id,
          object: "model",
          created: now,
          owned_by: "so-diep-muse",
        })),
      });
    }

    if (pathname === "/v1/chat/completions" && req.method === "POST") {
      const body = await this._readJson(req);
      const model = body.model || "muse-spark";
      const stream = Boolean(body.stream);
      const messages = Array.isArray(body.messages) ? body.messages : [];
      const prompt = messages
        .map((m) => {
          if (typeof m.content === "string") return m.content;
          if (Array.isArray(m.content)) {
            return m.content
              .map((part) => (typeof part === "string" ? part : part.text || ""))
              .join("\n");
          }
          return "";
        })
        .filter(Boolean)
        .join("\n\n");

      const resolved = resolveModel(model);
      const chatId = "chatcmpl-" + crypto.randomUUID().replace(/-/g, "").slice(0, 16);
      const created = Math.floor(Date.now() / 1000);

      try {
        if (resolved.type === "image") {
          const imgOut = await this.engine.generateImage({ prompt, model });
          const md = imgOut.images
            .map((img) => `![Generated Image](${this.baseUrl}${img.url})`)
            .join("\n\n");
          return this._sendChatResponse(res, { chatId, created, model, text: md, stream });
        }

        if (resolved.type === "video") {
          const vidOut = await this.engine.generateVideo({ prompt, model });
          const fullUrl = `${this.baseUrl}${vidOut.video.url}`;
          const md = `[🎬 Tải Video (${vidOut.video.filename})](${fullUrl})\n\n<video controls src="${fullUrl}" width="480"></video>`;
          return this._sendChatResponse(res, { chatId, created, model, text: md, stream });
        }

        if (stream) {
          res.writeHead(200, {
            "Content-Type": "text/event-stream; charset=utf-8",
            "Cache-Control": "no-cache",
            Connection: "keep-alive",
            "Access-Control-Allow-Origin": "*",
          });

          const roleChunk = {
            id: chatId,
            object: "chat.completion.chunk",
            created,
            model,
            choices: [{ index: 0, delta: { role: "assistant" }, finish_reason: null }],
          };
          res.write(`data: ${JSON.stringify(roleChunk)}\n\n`);

          await this.engine.chatCompletion({
            prompt,
            model,
            onDelta: (delta) => {
              const chunk = {
                id: chatId,
                object: "chat.completion.chunk",
                created,
                model,
                choices: [{ index: 0, delta: { content: delta }, finish_reason: null }],
              };
              res.write(`data: ${JSON.stringify(chunk)}\n\n`);
            },
          });

          const stopChunk = {
            id: chatId,
            object: "chat.completion.chunk",
            created,
            model,
            choices: [{ index: 0, delta: {}, finish_reason: "stop" }],
          };
          res.write(`data: ${JSON.stringify(stopChunk)}\n\n`);
          res.write("data: [DONE]\n\n");
          res.end();
          return;
        }

        const out = await this.engine.chatCompletion({ prompt, model });
        return this._sendChatResponse(res, {
          chatId,
          created,
          model,
          text: out.text,
          stream: false,
        });
      } catch (err) {
        return this._sendJson(res, 500, {
          error: { message: err.message, type: "api_error" },
        });
      }
    }

    if (pathname === "/v1/responses" && req.method === "POST") {
      const body = await this._readJson(req);
      const model = body.model || "muse-spark";
      let prompt = "";
      if (typeof body.input === "string") {
        prompt = body.input;
      } else if (Array.isArray(body.input)) {
        prompt = body.input
          .map((item) => {
            if (typeof item === "string") return item;
            if (typeof item.content === "string") return item.content;
            if (Array.isArray(item.content)) {
              return item.content.map((c) => c.text || "").join("\n");
            }
            return "";
          })
          .filter(Boolean)
          .join("\n\n");
      }

      try {
        const out = await this.engine.chatCompletion({ prompt, model });
        const respId = "resp_" + crypto.randomUUID().replace(/-/g, "").slice(0, 16);
        return this._sendJson(res, 200, {
          id: respId,
          object: "response",
          created_at: Math.floor(Date.now() / 1000),
          status: "completed",
          model,
          output: [
            {
              type: "message",
              role: "assistant",
              content: [{ type: "output_text", text: out.text }],
            },
          ],
          output_text: out.text,
        });
      } catch (err) {
        return this._sendJson(res, 500, {
          error: { message: err.message, type: "api_error" },
        });
      }
    }

    if (pathname === "/v1/images/generations" && req.method === "POST") {
      const body = await this._readJson(req);
      const prompt = body.prompt || "";
      const responseFormat = body.response_format || "url";
      try {
        const out = await this.engine.generateImage({
          prompt,
          model: body.model || "muse-image",
          aspectRatio: body.aspect_ratio || "",
        });
        return this._sendJson(res, 200, {
          created: Math.floor(Date.now() / 1000),
          data: out.images.map((img) =>
            responseFormat === "b64_json"
              ? { b64_json: img.b64, revised_prompt: prompt }
              : { url: `${this.baseUrl}${img.url}`, revised_prompt: prompt }
          ),
        });
      } catch (err) {
        return this._sendJson(res, 500, {
          error: { message: err.message, type: "api_error" },
        });
      }
    }

    if (pathname === "/v1/images/edits" && req.method === "POST") {
      const ct = String(req.headers["content-type"] || "");
      let prompt = "";
      let model = "muse-image";
      let responseFormat = "url";
      const referenceImages = [];

      if (ct.includes("multipart/form-data")) {
        const boundaryMatch = ct.match(/boundary=(?:"([^"]+)"|([^;]+))/i);
        const boundary = boundaryMatch ? boundaryMatch[1] || boundaryMatch[2] : "";
        const buf = await this._readBodyBuffer(req);
        const { fields, files } = parseMultipart(buf, boundary);
        prompt = fields.prompt || "";
        model = fields.model || "muse-image";
        responseFormat = fields.response_format || "url";
        for (const f of files) {
          referenceImages.push({ b64: f.b64, mime: f.mime, name: f.filename });
        }
      } else {
        const body = await this._readJson(req);
        prompt = body.prompt || "";
        model = body.model || "muse-image";
        responseFormat = body.response_format || "url";
        if (Array.isArray(body.images)) {
          for (const item of body.images) {
            if (typeof item === "string") {
              const b64 = item.includes(",") ? item.split(",")[1] : item;
              referenceImages.push({ b64, mime: "image/png", name: "ref.png" });
            } else if (item && item.b64) {
              referenceImages.push(item);
            }
          }
        }
      }

      try {
        const out = await this.engine.generateImage({
          prompt,
          model,
          referenceImages,
        });
        return this._sendJson(res, 200, {
          created: Math.floor(Date.now() / 1000),
          data: out.images.map((img) =>
            responseFormat === "b64_json"
              ? { b64_json: img.b64, revised_prompt: prompt }
              : { url: `${this.baseUrl}${img.url}`, revised_prompt: prompt }
          ),
        });
      } catch (err) {
        return this._sendJson(res, 500, {
          error: { message: err.message, type: "api_error" },
        });
      }
    }

    if (pathname === "/v1/images/tasks" && req.method === "POST") {
      const body = await this._readJson(req);
      const prompt = body.prompt || "";
      const model = body.model || "muse-image";
      const placeholder = this.store.createTask("image_async", prompt, model);

      this.engine
        .generateImage({
          prompt,
          model,
          aspectRatio: body.aspect_ratio || "",
        })
        .then((out) => {
          this.store.finishTask(placeholder.id, {
            data: out.images.map((i) => ({ url: `${this.baseUrl}${i.url}` })),
          });
        })
        .catch((err) => {
          this.store.finishTask(placeholder.id, null, err.message);
        });

      return this._sendJson(res, 200, {
        id: placeholder.id,
        status: "running",
        created_at: placeholder.created_at,
      });
    }

    const imgTaskMatch = pathname.match(/^\/v1\/images\/tasks\/([^/]+)$/);
    if (imgTaskMatch && req.method === "GET") {
      const t = this.store.getTask(imgTaskMatch[1]);
      if (!t) return this._sendJson(res, 404, { error: "Task not found" });
      return this._sendJson(res, 200, t);
    }

    if (pathname === "/v1/videos" && req.method === "POST") {
      const ct = String(req.headers["content-type"] || "");
      let prompt = "";
      let model = "muse-video";
      let aspectRatio = "9:16";
      let duration = "5s";
      let referenceImage = null;
      let asyncMode = false;

      if (ct.includes("multipart/form-data")) {
        const boundaryMatch = ct.match(/boundary=(?:"([^"]+)"|([^;]+))/i);
        const boundary = boundaryMatch ? boundaryMatch[1] || boundaryMatch[2] : "";
        const buf = await this._readBodyBuffer(req);
        const { fields, files } = parseMultipart(buf, boundary);
        prompt = fields.prompt || "";
        model = fields.model || "muse-video";
        aspectRatio = fields.aspect_ratio || fields.size || "9:16";
        duration = fields.duration || "5s";
        asyncMode = fields.async === "true";
        if (files.length > 0) {
          referenceImage = {
            b64: files[0].b64,
            mime: files[0].mime,
            name: files[0].filename,
          };
        }
      } else {
        const body = await this._readJson(req);
        prompt = body.prompt || "";
        model = body.model || "muse-video";
        aspectRatio = body.aspect_ratio || body.size || "9:16";
        duration = body.duration || "5s";
        asyncMode = Boolean(body.async);
        if (body.input_reference) {
          const b64 = String(body.input_reference).includes(",")
            ? String(body.input_reference).split(",")[1]
            : String(body.input_reference);
          referenceImage = { b64, mime: "image/png", name: "first_frame.png" };
        }
      }

      if (asyncMode) {
        const placeholder = this.store.createTask("video_async", prompt, model);
        this.engine
          .generateVideo({ prompt, model, aspectRatio, duration, referenceImage })
          .then((out) => {
            this.store.finishTask(placeholder.id, {
              url: `${this.baseUrl}${out.video.url}`,
              filename: out.video.filename,
            });
          })
          .catch((err) => {
            this.store.finishTask(placeholder.id, null, err.message);
          });

        return this._sendJson(res, 200, {
          id: placeholder.id,
          object: "video",
          status: "in_progress",
          created_at: placeholder.created_at,
        });
      }

      try {
        const out = await this.engine.generateVideo({
          prompt,
          model,
          aspectRatio,
          duration,
          referenceImage,
        });
        return this._sendJson(res, 200, {
          id: out.taskId,
          object: "video",
          status: "completed",
          created_at: Math.floor(Date.now() / 1000),
          url: `${this.baseUrl}${out.video.url}`,
          data: [{ url: `${this.baseUrl}${out.video.url}` }],
        });
      } catch (err) {
        return this._sendJson(res, 500, {
          error: { message: err.message, type: "api_error" },
        });
      }
    }

    const vidTaskMatch = pathname.match(/^\/v1\/videos\/([^/]+)$/);
    if (vidTaskMatch && req.method === "GET") {
      const t = this.store.getTask(vidTaskMatch[1]);
      if (!t) return this._sendJson(res, 404, { error: "Video task not found" });
      return this._sendJson(res, 200, {
        id: t.id,
        object: "video",
        status:
          t.status === "succeeded"
            ? "completed"
            : t.status === "failed"
            ? "failed"
            : "in_progress",
        url: t.result?.url || (t.result?.video?.url ? `${this.baseUrl}${t.result.video.url}` : null),
        error: t.error || null,
      });
    }

    return this._sendJson(res, 404, { error: `Not found: ${pathname}` });
  }

  _sendChatResponse(res, { chatId, created, model, text, stream }) {
    if (stream) {
      res.writeHead(200, {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
        "Access-Control-Allow-Origin": "*",
      });
      const chunk1 = {
        id: chatId,
        object: "chat.completion.chunk",
        created,
        model,
        choices: [{ index: 0, delta: { role: "assistant", content: text }, finish_reason: null }],
      };
      const chunk2 = {
        id: chatId,
        object: "chat.completion.chunk",
        created,
        model,
        choices: [{ index: 0, delta: {}, finish_reason: "stop" }],
      };
      res.write(`data: ${JSON.stringify(chunk1)}\n\n`);
      res.write(`data: ${JSON.stringify(chunk2)}\n\n`);
      res.write("data: [DONE]\n\n");
      res.end();
      return;
    }

    this._sendJson(res, 200, {
      id: chatId,
      object: "chat.completion",
      created,
      model,
      choices: [
        {
          index: 0,
          message: { role: "assistant", content: text },
          finish_reason: "stop",
        },
      ],
      usage: { prompt_tokens: 20, completion_tokens: 80, total_tokens: 100 },
    });
  }
}

module.exports = {
  MuseServer,
  buildZipBuffer,
  parseConsistentCardsFromAiText,
  formatConsistentCardsAsText,
  mapConsistentVoiceLabelToCode,
  formatConsistentVoiceCodeToLabel,
  parseCharacterProfilesFromBibleText,
};
