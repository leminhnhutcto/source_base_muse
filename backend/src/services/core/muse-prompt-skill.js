"use strict";

const fs = require("fs");
const path = require("path");

const LIBRARY_JSON_PATH = path.join(__dirname, "data", "muse-prompt-library.json");

let _cachedLibrary = null;

const MUSE_NATIVE_SKILLS = [
  {
    id: "muse_native_video",
    icon: "🎬",
    kind: "video",
    titleVi: "Skill Muse Video Thực Chiến 6 Tầng (Chuẩn Siêu Thực 1x)",
    shortDescVi:
      "Cấu trúc 6 tầng gốc của Muse Video: Khóa quang học 1x + Khóa khung đầu Image 1 + Bố cục % khung hình + Timeline giây vật lý + Âm thanh/Khẩu hình + Negative chống biến dạng.",
  },
  {
    id: "muse_selfie_pov_vlog",
    icon: "📱",
    kind: "video",
    titleVi: "Skill Selfie Vlog & POV Tương Tác Một Cú Máy (One-Take)",
    shortDescVi:
      "Chuyên cho Vlog cầm tay, POV đời thực, review gần gũi: độ rung vi mô tự nhiên của camera điện thoại, giao tiếp ánh mắt, chớp mắt và nhịp thở thật.",
  },
  {
    id: "muse_outfit_transition",
    icon: "👗",
    kind: "video",
    titleVi: "Skill Biến Hình & Thay Trang Phục Hard-Cut Chuẩn Khung",
    shortDescVi:
      "Khóa cố định máy quay, bối cảnh và tỷ lệ đỉnh đầu/đường mắt (~7–16% chiều cao khung), chuyển trang phục khớp đúng nhịp beat không lệch mặt.",
  },
  {
    id: "muse_dance_beat_sync",
    icon: "💃",
    kind: "video",
    titleVi: "Skill Vũ Đạo & Nhịp Beat BPM Không Lặp Động Tác",
    shortDescVi:
      "Chia nhịp 1.5s–2s chuẩn BPM, quán tính tóc & vạt áo theo chuyển động, dứt khoát đúng phách mạnh, tuyệt đối không lặp động tác robot.",
  },
  {
    id: "muse_fpv_cinematic",
    icon: "🏔️",
    kind: "video",
    titleVi: "Skill FPV Drone & Điện Ảnh Hoài Niệm 24fps",
    shortDescVi:
      "Quay tracking one-take tốc độ cao hoặc chất phim điện ảnh 24fps hạt film tự nhiên, chiều sâu không gian và ánh sáng khí quyển chân thực.",
  },
  {
    id: "muse_native_image",
    icon: "🖼️",
    kind: "image",
    titleVi: "Skill Muse Image Siêu Thực (E-Commerce / Chân Dung / Poster)",
    shortDescVi:
      "Tạo ảnh sản phẩm TMĐT, Lookbook, Poster và Chân dung CCD siêu thực: giữ chất liệu da/vải/vật liệu thật, không bị bóng nhựa AI.",
  },
];

function loadMusePromptLibraryData() {
  if (_cachedLibrary) return _cachedLibrary;
  try {
    const raw = fs.readFileSync(LIBRARY_JSON_PATH, "utf8");
    const parsed = JSON.parse(raw);
    _cachedLibrary = {
      version: parsed.version || "2.7.5",
      counts: parsed.counts || { topics: 0, prompts: 0, videos: 0, images: 0, firstFrameLocked: 0 },
      topics: Array.isArray(parsed.topics) ? parsed.topics : [],
      prompts: Array.isArray(parsed.prompts) ? parsed.prompts : [],
    };
  } catch (_err) {
    _cachedLibrary = {
      version: "2.7.5",
      counts: { topics: 0, prompts: 0, videos: 0, images: 0, firstFrameLocked: 0 },
      topics: [],
      prompts: [],
    };
  }
  return _cachedLibrary;
}

function queryMusePromptLibrary(filters = {}) {
  const lib = loadMusePromptLibraryData();
  const topic = String(filters.topic || "all").trim();
  const kind = String(filters.kind || "all").trim().toLowerCase();
  const ratio = String(filters.ratio || "all").trim();
  const firstFrameOnly = Boolean(
    filters.firstFrameOnly === true ||
      filters.firstFrameOnly === "1" ||
      filters.firstFrameOnly === "true"
  );
  const q = String(filters.q || "").trim().toLowerCase();

  const items = lib.prompts.filter((item) => {
    if (topic && topic !== "all" && item.topicSlug !== topic) return false;
    if (kind && kind !== "all" && item.kind !== kind) return false;
    if (ratio && ratio !== "all") {
      if (ratio === "other") {
        if (item.ratio === "9:16" || item.ratio === "16:9") return false;
      } else if (item.ratio !== ratio) {
        return false;
      }
    }
    if (firstFrameOnly && !item.hasFirstFrameLock) return false;
    if (q) {
      const hay = [
        item.titleVi,
        item.titleEn,
        item.slug,
        item.topicTitleVi,
        ...(item.tagsVi || []),
        ...(item.tagsEn || []),
        String(item.promptEn || "").slice(0, 600),
      ]
        .join(" ")
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  return {
    ok: true,
    counts: lib.counts,
    totalMatched: items.length,
    topics: lib.topics,
    skills: MUSE_NATIVE_SKILLS,
    items,
  };
}

function findMusePromptBySlugOrId(key = "") {
  const clean = String(key || "").trim();
  if (!clean) return null;
  const lib = loadMusePromptLibraryData();
  return lib.prompts.find((p) => p.slug === clean || p.id === clean) || null;
}

function parseSecondsFromDuration(durationStr = "10s") {
  const m = String(durationStr || "10s").match(/(\d+)/);
  const n = m ? Number(m[1]) : 10;
  return Math.max(5, Math.min(180, n || 10));
}

function buildMuseTimelineWindows(totalSec = 10, skillId = "muse_native_video", idea = "", basePromptText = "") {
  const ideaClean = String(idea || "natural realistic subject performance and camera motion").trim();
  if (skillId === "muse_outfit_transition") {
    const cutAt = totalSec <= 6 ? "2.2s" : "3.8s";
    return [
      `• 0.0s–${cutAt}: Subject holds natural opening pose in casual outfit with gentle breathing, subtle eye contact, and preparatory hand/head transition gesture toward the lens.`,
      `• ${cutAt} (Hard Cut on Downbeat): Instant clean outfit transformation at identical head-top (~9% frame height) and eye-line (~17% frame height) coordinates while camera position and background remain 100% locked.`,
      `• ${cutAt}–${totalSec}.0s: Subject settles naturally into the upgraded outfit with realistic fabric drape, confident subtle smile, natural blink, and poised final hold.`,
    ].join("\n");
  }
  if (skillId === "muse_dance_beat_sync") {
    const s1 = (totalSec * 0.2).toFixed(1);
    const s2 = (totalSec * 0.45).toFixed(1);
    const s3 = (totalSec * 0.72).toFixed(1);
    return [
      `• 0.0–${s1}s: Crisp opening beat hit (${ideaClean}); right shoulder accents forward with sharp rhythm control, eyes locked directly on the lens.`,
      `• ${s1}–${s2}s: Syncopated arm and upper-body groove landing cleanly on downbeats; hair and fabric swing naturally with real physical inertia.`,
      `• ${s2}–${s3}s: Varied fluid transition phrase (zero repetitive looping), subtle head tilt and expressive gaze shift matching tempo.`,
      `• ${s3}–${totalSec}.0s: Energetic climax beat accents leading into a clean, confident final pose held smoothly to the last frame.`,
    ].join("\n");
  }
  if (skillId === "muse_fpv_cinematic") {
    const mid1 = Math.round(totalSec * 0.35);
    const mid2 = Math.round(totalSec * 0.7);
    return [
      `• [0–${mid1}s: Establishing Atmospheric Entry] Smooth cinema camera glide introducing ${ideaClean}, rich environmental depth, realistic natural light interplay and foreground parallax.`,
      `• [${mid1}–${mid2}s: Dynamic Tracking & Subject Focus] Fluid continuous camera movement revealing fine surface textures, natural wind/light motion, and grounded physical realism.`,
      `• [${mid2}–${totalSec}s: Poetic Resolve & Hold] Gentle deceleration into a balanced cinematic composition with authentic film grain and zero visual artifacts.`,
    ].join("\n");
  }
  if (totalSec <= 6) {
    return [
      `• 0.0–2.0s: Start directly from the opening composition (${ideaClean}); natural micro-expression, authentic posture, and subtle handheld breathing drift.`,
      `• 2.0–${totalSec}.0s: Smooth continuous physical action with natural eye blink, realistic hair/clothing inertia, and clean closing hold.`,
    ].join("\n");
  }
  const t1 = Math.round(totalSec * 0.3);
  const t2 = Math.round(totalSec * 0.68);
  const baseHint = basePromptText
    ? ` Inspired by reference shot rhythm (${basePromptText.replace(/\s+/g, " ").slice(0, 140)}...).`
    : "";
  return [
    `• 0–${t1}s: Establish opening frame and subject presence (${ideaClean}), natural eye contact, subtle handheld micro-sway, realistic ambient light.${baseHint}`,
    `• ${t1}–${t2}s: Primary continuous action unfolds at real-time 1x speed with natural hand/head coordination, realistic fabric folds, and hair inertia.`,
    `• ${t2}–${totalSec}s: Expressive natural follow-through, gentle blink and subtle smile, holding a clean well-balanced final frame.`,
  ].join("\n");
}

function buildMuseNativeSkillSystemInstruction(opts = {}) {
  const skillId = String(opts.skillId || "muse_native_video").trim();
  const kind = skillId === "muse_native_image" || opts.kind === "image" ? "image" : "video";
  const ratio = String(opts.aspectRatio || "9:16").trim();
  const duration = String(opts.duration || "10s").trim();
  const hasRef = opts.hasReferenceImage !== false;
  const targetFormat = String(opts.targetFormat || "single").trim();
  const sceneCount = Math.max(2, Math.min(20, Number(opts.sceneCount || 4)));

  if (targetFormat === "consistent_scenes") {
    return [
      "You are the Official Muse Native 6-Layer Film Prompt Director.",
      `Convert the user's request into EXACTLY ${sceneCount} sequential scenes (${duration} each, ${ratio}) using the tool's strict output format AND Muse Video's native 6-layer realism formula.`,
      "STRICT OUTPUT FORMAT (DO NOT wrap in markdown code fences, DO NOT add intro/outro commentary):",
      "[CHARACTERS Description]",
      "- NV1 (<Tên>): <Exact facial structure, real skin texture, hair, exact outfit> | Tính cách: <demeanor & micro-expressions> | Giọng nói: <locked Vietnamese/English voice>",
      "- Khóa thế giới & quang học Muse Native: Real-time 1x speed, viewer's left/right perspective, authentic live-action lens texture, no CG/plastic HDR sharpening.",
      "[END CHARACTERS Description]",
      "",
      "For EACH scene from 1 to " + sceneCount + ":",
      "SCENE <N>: <short title>",
      "Nhân vật: <NV codes & names>",
      "Giọng: <exact locked voice>",
      "Bối cảnh: <spatial left/center/right layout & lighting>",
      "Lời thoại: \"<natural spoken line or empty if silent>\"",
      "Khóa mạch nối: <Opening 0.0s matches 100% final frame of SCENE N-1 -> Ending pose anchor>",
      "<6-layer Muse Video body in English with 0-5s / 5-10s sub-second physical choreography, frame-height % composition, hair/fabric inertia, and concise Negative prompt line>",
    ].join("\n");
  }

  if (kind === "image") {
    return [
      "You are the Official Muse Image Native Prompt Director (distilled from 126 production Muse prompts).",
      `Write ONE high-precision English Muse Image prompt for aspect ratio ${ratio} (preserve any Vietnamese brand/text labels in quotes if requested).`,
      "MANDATORY MUSE IMAGE ARCHITECTURE:",
      "1. Framing, camera optics (e.g., candid 35mm / retro CCD / studio 85mm macro), and exact subject position.",
      hasRef
        ? "2. Strict Reference Identity Lock: keep 100% identical face/product geometry, proportions, and details from attached Image 1."
        : "2. Micro-texture realism: natural skin pores, fine sheen, authentic fabric weave or product surface reflections — zero plastic AI airbrushing.",
      "3. Spatial foreground/midground/background layers and directional natural/studio lighting.",
      "4. Clean Negative guardrails against distortion, extra fingers, watermark, or over-sharpened CGI look.",
      "Output ONLY the final ready-to-run prompt text without commentary or markdown fences.",
    ].join("\n");
  }

  return [
    `You are the Official Muse Video Native 6-Layer Prompt Director (Skill: ${skillId}).`,
    `Write ONE production-grade Muse Video prompt (${ratio}, ${duration}, real-time 1x speed).`,
    "MANDATORY 6-LAYER MUSE VIDEO STRUCTURE:",
    "1. [Specs & Optical Texture]: Exact duration, ratio, fps (24/30/60fps), 'All left/right are from viewer's perspective. Real-time 1x speed, no unwanted slow motion.', authentic camera feel (smartphone direct-output / handheld digital compact / 35mm cinema / FPV), no CG or plastic HDR sharpening.",
    hasRef
      ? "2. [Character & First-Frame Lock]: Strictly lock Image 1 (attached reference image) as frame 0.0s — preserve 100% identical face, hairstyle, skin texture, body proportions, and exact outfit/product."
      : "2. [Subject & Wardrobe Anchor]: Precise facial structure, realistic skin pores and natural sheen, hair physics, and opaque well-fitted outfit details.",
    "3. [Space & Frame-Height Composition]: Left/center/right spatial anchors and headroom / eye-line frame-height percentages so anatomy stays rock-solid.",
    "4. [Action Timeline]: Sub-second or beat-by-beat physical timeline across the full " +
      duration +
      " with natural blink, gaze direction, and hair/fabric inertia (zero repetitive robotic looping).",
    "5. [Audio & Lip-Sync]: Exact ambient foley, music beat alignment, and spoken dialogue (keep Vietnamese dialogue in exact Vietnamese quotes if provided).",
    "6. [Negative Prompt]: face swap, facial distortion, outfit morphing, extra fingers, twisted limbs, robotic twitching, looping phrases, text watermark, subtitles.",
    "Output ONLY the final ready-to-run prompt text without markdown fences or extra explanation.",
  ].join("\n");
}

function compileMuseNativePromptFallback(opts = {}) {
  const skillId = String(opts.skillId || "muse_native_video").trim();
  const baseItem = opts.basePromptSlug ? findMusePromptBySlugOrId(opts.basePromptSlug) : null;
  const kind =
    skillId === "muse_native_image" || opts.kind === "image" || baseItem?.kind === "image"
      ? "image"
      : "video";
  const ratio = String(opts.aspectRatio || baseItem?.ratio || "9:16").trim();
  const duration = String(opts.duration || baseItem?.duration || "10s").trim();
  const totalSec = parseSecondsFromDuration(duration);
  const rawIdea = String(opts.idea || "").trim();
  const dialogue = String(opts.dialogue || "").trim().replace(/^["'“”]+|["'“”]+$/g, "").trim();
  const hasRef = opts.hasReferenceImage !== false;

  // If user picked a base prompt from the 126 library and provided a customization note, fuse them cleanly
  if (baseItem && !rawIdea && !dialogue) {
    return baseItem.promptEn;
  }

  const subjectCore =
    rawIdea ||
    (baseItem ? `${baseItem.titleEn} (${baseItem.titleVi})` : "Realistic cinematic lifestyle scene with natural human presence");

  if (kind === "image") {
    return [
      `${ratio === "9:16" ? "Vertical 9:16" : ratio === "16:9" ? "Horizontal 16:9" : `Aspect ratio ${ratio}`} ultra-authentic live-action photography — ${subjectCore}.`,
      hasRef
        ? "Strictly lock subject/product identity 100% to attached reference Image 1: identical facial features or product geometry, exact proportions, colors, surface texture, and details."
        : "Micro-texture realism: authentic natural skin pores and soft sheen, realistic fabric weave and natural folds, crisp tactile material reflections without plastic AI smoothing.",
      baseItem
        ? `Visual & lighting composition adapted from reference style: ${baseItem.promptEn.slice(0, 520)}`
        : "Balanced natural directional key light with soft realistic shadow falloff, layered foreground-to-background depth of field, authentic 50mm f/1.8 optical bokeh, fine natural film grain.",
      "Negative prompt: plastic CGI skin, over-sharpened HDR halo, deformed hands, extra fingers, warped text/logo, watermark, artificial studio cutout look.",
    ].join("\n\n");
  }

  const opticalPreset =
    skillId === "muse_selfie_pov_vlog"
      ? "True handheld smartphone camera look, subtle natural breathing micro-sway, close-range intimate perspective, natural skin pores, slight shadow grain, zero plastic HDR sharpening."
      : skillId === "muse_outfit_transition"
      ? "Fixed locked camera throughout, zero digital zoom, zero pan/tilt/dolly; vertical phone direct-output look; background geometry remains 100% unchanged across the outfit cut."
      : skillId === "muse_dance_beat_sync"
      ? "Static eye-level smartphone framing with ~18% headroom, crisp 135–140 BPM rhythmic motion clarity, natural shutter blur on fast hand accents, zero tempo drag."
      : skillId === "muse_fpv_cinematic"
      ? "24fps live-action cinema optics, smooth continuous tracking movement, rich atmospheric perspective, subtle organic film grain, zero CG or plastic render feel."
      : "Authentic live-action cinema & high-end handheld camera texture, 24–30fps natural motion cadence, soft highlight roll-off, zero HDR over-sharpening.";

  const lines = [
    `[Specs & Optical Texture]`,
    `All left/right are from viewer's perspective. Real-time 1x speed, no unwanted slow motion. Generate a ${totalSec}-second (${ratio}) live-action video. ${opticalPreset}`,
    "",
    `[Character & First-Frame Lock]`,
    hasRef
      ? `Strictly use Image 1 (attached reference image) as frame 0.0s; start directly from its subject identity, facial features, hairstyle, skin tone, outfit/product geometry, and proportions. Maintain 100% consistent identity from first frame to final frame. Scene focus: ${subjectCore}.`
      : `Lock a single 100% consistent subject and wardrobe throughout the entire ${totalSec}s shot (${subjectCore}): realistic skin texture with natural sheen, natural blinking, and physically accurate hair and fabric drape.`,
    "",
    `[Space, Layout & Composition]`,
    `Balanced ${ratio} composition: head top at ~10–14% frame height, eye-line steady at ~20–24% frame height, stable spatial left/center/right anchors with coherent environmental lighting and depth.`,
    "",
    `[Action Timeline]`,
    buildMuseTimelineWindows(totalSec, skillId, subjectCore, baseItem?.promptEn || ""),
    "",
    `[Audio & Lip-Sync]`,
    dialogue
      ? `Spoken Vietnamese dialogue (100% accurate natural lip-sync, locked single-speaker voice, natural studio cadence): "${dialogue}". Subtle realistic ambient room/environment tone, no text subtitles.`
      : skillId === "muse_dance_beat_sync" || skillId === "muse_outfit_transition"
      ? " Crisp beat-aligned movement timing, clean ambient acoustics, no speaking mouth movements, no subtitles or watermarks."
      : "Natural realistic environmental foley and gentle atmospheric ambience, no unwanted dialogue or subtitles.",
    "",
    `[Negative Prompt]`,
    `face swap, facial distortion, hairstyle or outfit morphing, extra fingers, twisted limbs, robotic twitching, repetitive looping gestures, slow-motion drift, flickering background, text watermark, subtitles.`,
  ];

  return lines.join("\n");
}

module.exports = {
  MUSE_NATIVE_SKILLS,
  loadMusePromptLibraryData,
  queryMusePromptLibrary,
  findMusePromptBySlugOrId,
  buildMuseNativeSkillSystemInstruction,
  compileMuseNativePromptFallback,
};
