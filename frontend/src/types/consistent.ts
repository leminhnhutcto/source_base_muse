import {
  VOICE_OPTIONS,
  normalizeVoiceSpeed,
  rehydrateImageRefList,
  slimImageRefListForSave,
  uid,
  type ImageRefItem,
} from "./batch";

export interface MasterCharacterProfile extends ImageRefItem {
  id: string;
  code: string;
  charName: string;
  personality: string;
  voice: string;
  voiceNote: string;
}

export interface MasterBackgroundProfile extends ImageRefItem {
  id: string;
  code: string;
  bgName: string;
}

export interface LastFrameCache {
  b64: string;
  mime: string;
  dataUrl: string;
  name: string;
}

export interface ConsistentCard {
  id: string;
  shortTitle: string;
  title: string;
  prompt: string;
  selectedCharacterIds: string[];
  characterLabel: string;
  dialogue: string;
  selectedBackgroundId: string;
  backgroundNote: string;
  continuityBridge: string;
  _hasExplicitSceneVoice?: boolean;
  aspectRatio: string;
  duration: string;
  quality: string;
  voice: string;
  accountId: string;
  accountName: string;
  selected: boolean;
  vieneuVoiceDubbed: boolean;
  vieneuVoiceLabel: string;
  subtitled: boolean;
  runFolder: string;
  status: "idle" | "queued" | "running" | "done" | "error";
  progressPct: number;
  progressText: string;
  mediaUrl: string;
  filename: string;
  error: string;
  characterImages: ImageRefItem[];
  backgroundImages: ImageRefItem[];
  // Runtime-only fields
  _startedAt?: number;
  _cancelRequested?: boolean;
  _explicitReset?: boolean;
  _lastFrameObj?: LastFrameCache;
  _lastFrameForFile?: string;
}

export interface ConsistentSettings {
  columns: number;
  maxConcurrency: number;
  aspectRatio: string;
  duration: string;
  quality: string;
  voice: string;
  characterLockEnabled: boolean;
  voiceLockEnabled: boolean;
  continuityLockEnabled: boolean;
  continuityMode: "smart_hybrid" | "strict_frame_chain";
  skillMode: string;
  characterVoiceNote: string;
  stylePreset: string;
  characterBible: string;
  filterStatus: "all" | "idle" | "running" | "done" | "error";
  autoCloneVoice: boolean;
  keepBgm: boolean;
  runFolderName: string;
  enableSubtitles: boolean;
  subtitleFont: string;
  subtitleStyle: string;
}

export interface ConsistentChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  cards?: Partial<ConsistentCard>[];
  characterBible?: string;
  characterProfiles?: Partial<MasterCharacterProfile>[];
}

export interface MergedFilmInfo {
  filename: string;
  mediaUrl: string;
  mergedCount: number;
  size?: number;
  title: string;
  subtitled?: boolean;
  subtitleFont?: string;
}

export interface StoryStudioHookCandidate {
  badgeVi?: string;
  hookDialogueVi?: string;
  visualOpeningVi?: string;
}

export interface StoryStudioPacingReport {
  summaryVi?: string;
  totalDurationSec?: number;
  totalWords?: number;
}

export interface StoryStudioResult {
  ok?: boolean;
  reply?: string;
  cards?: Partial<ConsistentCard>[];
  characterBible?: string;
  characterProfiles?: Partial<MasterCharacterProfile>[];
  hookCandidates?: StoryStudioHookCandidate[];
  pacingReport?: StoryStudioPacingReport;
  srtText?: string;
  timelinePlan?: Record<string, unknown>;
}

export interface ConsistentStudioState {
  settings: ConsistentSettings;
  masterAssets: {
    characters: MasterCharacterProfile[];
    backgrounds: MasterBackgroundProfile[];
  };
  cards: ConsistentCard[];
  chatHistory: ConsistentChatMessage[];
  lastMergedFilm: MergedFilmInfo | null;
}

export interface ConsistentVoiceOption {
  value: string;
  shortLabel: string;
  fullLabel: string;
}

export const CS_STYLE_LABELS: Record<string, string> = {
  cinematic_story:
    "Cinematic live-action filmmaking, ARRI Alexa anamorphic lens, cohesive color grading, 100% consistent character wardrobe and facial identity across scenes.",
  pixar_3d:
    "3D Pixar/Disney feature animation style, expressive eyes, warm volumetric sunlight, vibrant storybook palette, 100% consistent character proportions and outfits.",
  anime_film:
    "High-budget theatrical anime film aesthetic, crisp linework, dramatic volumetric lighting, strict character design sheet consistency across shots.",
  youtube_doc:
    "Ultra-sharp 4K YouTube storytelling & documentary cinematography, smooth B-roll transitions, consistent visual identity from opening hook to finale.",
  realistic_drama:
    "Photorealistic dramatic series cinematography, 35mm prime lens, shallow depth of field, grounded acting and strict scene-to-scene continuity.",
  fantasy_adventure:
    "Epic fantasy worldbuilding cinema, lush magical environment details, sweeping tracking shots, locked party character designs.",
  commercial_tvc:
    "Premium international brand TVC look, studio-grade rim lighting, crisp subject focus, smooth gimbal motion.",
  historical_realism:
    "Realistic historical narrative cinema frame blended with classical matte oil-painting depth, authentic facial bone structure and period-accurate fabrics, desaturated slate-ochre-indigo palette, natural directional light, uncluttered lower-third.",
  historical_comic:
    "Dramatic historical impasto graphic-novel cinema painting, sculptural chiaroscuro facial planes, expressive textured brushstrokes on environment and garments with crisp readable faces, antique gold, burnt umber and charcoal palette.",
  monochrome_narrative:
    "Pure true monochrome black-and-white archival biography cinema still (zero sepia/blue tint), 35mm silver-halide photographic realism, rich midtones, chronological age-stage realism, natural window light.",
};

export const CS_STYLE_PRESET_OPTIONS = [
  { value: "cinematic_story", label: "🎬 Điện ảnh Live-Action" },
  { value: "pixar_3d", label: "🧚 Hoạt hình 3D Pixar" },
  { value: "anime_film", label: "⛩️ Anime Điện ảnh" },
  { value: "youtube_doc", label: "📺 YouTube Kể chuyện" },
  { value: "realistic_drama", label: "🎭 Phim Đời thực" },
  { value: "fantasy_adventure", label: "🐉 Phiêu lưu Kỳ ảo" },
  { value: "commercial_tvc", label: "💎 TVC Thương hiệu" },
  { value: "historical_realism", label: "🏞️ Story Studio: Lịch sử Tả thực" },
  { value: "historical_comic", label: "🖌️ Story Studio: Sơn dày Kịch tính" },
  { value: "monochrome_narrative", label: "📷 Story Studio: Tư liệu Đen trắng" },
];

export const CS_DURATION_OPTIONS = [
  { value: "5s", label: "⚡ 5 giây / Phân cảnh" },
  { value: "6s", label: "6 giây / Phân cảnh" },
  { value: "10s", label: "🎬 10 giây / Phân cảnh (Chuẩn)" },
  { value: "15s", label: "15 giây / Ô" },
  { value: "20s", label: "20 giây / Ô" },
  { value: "30s", label: "30 giây / Ô" },
  { value: "45s", label: "45 giây / Ô" },
  { value: "60s", label: "1 phút / Ô" },
  { value: "120s", label: "2 phút / Ô" },
];

export const CS_QUICK_VOICE_OPTIONS = [
  { value: "female_young", label: "👩 Nữ trẻ trung · Tự nhiên (Việt)" },
  { value: "female_north", label: "👩 Nữ miền Bắc · Trong trẻo" },
  { value: "female_south", label: "👩 Nữ miền Nam · Ngọt ngào" },
  { value: "female_story", label: "👩 Nữ kể chuyện Điện ảnh" },
  { value: "male_young", label: "👨 Nam trẻ trung · Trầm ấm (Việt)" },
  { value: "male_north", label: "👨 Nam miền Bắc · Lịch lãm" },
  { value: "male_south", label: "👨 Nam miền Nam · Thân thiện" },
  { value: "male_epic", label: "👨 Nam Điện ảnh / Thuyết minh Phim" },
  { value: "child_cute", label: "🧒 Nhân vật Thiếu nhi / Hoạt hình 3D" },
  { value: "elder_warm", label: "🧓 Nhân vật Lớn tuổi · Trầm tĩnh" },
  { value: "en_female", label: "🇺🇸 Nữ Tiếng Anh (English Female)" },
  { value: "en_male", label: "🇺🇸 Nam Tiếng Anh (English Male)" },
  { value: "auto", label: "🎭 Tự khớp theo giới tính Nhân vật" },
  { value: "mute", label: "🔇 Không thoại (Chỉ nhạc phim)" },
];

export const DEFAULT_STARTER_CONSISTENT_CARDS: Array<{ shortTitle: string; prompt: string }> = [
  {
    shortTitle: "Sunlit forest clearing & quest",
    prompt:
      "Establish the main characters gathering in a sunlit forest clearing, introducing the team and their quest to restore the Forest Heart.\n0-5s: Slow camera push-in on the glowing crystal seed.\n5-15s: Golden rays filter through ancient trees across the whole group.",
  },
  {
    shortTitle: "Crossing the crystal stream",
    prompt:
      "0-5s: The group follows a mossy forest path beside a crystal stream, crossing a wooden bridge under glowing lantern flowers.\n5-15s: They discover ancient glowing runes leading toward the sanctuary.",
  },
  {
    shortTitle: "Awakening the emerald rune pillar",
    prompt:
      "0-5s: Close-up tracking shot as the lead hero touches an ancient rune pillar that lights up with emerald energy.\n5-15s: Companions gather around in awe, maintaining 100% consistent outfits.",
  },
  {
    shortTitle: "Misty valley of floating arches",
    prompt:
      "0-5s: Wide aerial crane shot over a misty valley of floating stone arches at dawn.\n5-15s: The team walks together along the ridge with warm rim lighting.",
  },
  {
    shortTitle: "Bioluminescent crystal cavern",
    prompt:
      "0-5s: Inside a bioluminescent crystal cavern, soft blue-green reflections illuminate every character's face.\n5-15s: They solve a light-beam puzzle opening a hidden passage.",
  },
  {
    shortTitle: "Gliding on giant lotus leaves",
    prompt:
      "0-5s: Dynamic side-tracking shot as the friends ride gentle wind currents across glowing giant lotus leaves.\n5-15s: Joyful expressions and smooth parallax depth.",
  },
  {
    shortTitle: "Twilight shrine & guardian statue",
    prompt:
      "0-5s: At an overgrown twilight shrine, fireflies swirl around a dormant guardian statue.\n5-15s: The smallest companion offers a glowing flower, awakening gentle eyes on the statue.",
  },
  {
    shortTitle: "Path to the Sacred Waterfall",
    prompt:
      "0-5s: The ancient stone guardian parts the thorny vines, revealing the path to the Sacred Waterfall.\n5-15s: Medium group shot nodding with gratitude in cohesive golden-blue lighting.",
  },
  {
    shortTitle: "Standing united before the storm",
    prompt:
      "0-5s: Dark storm clouds briefly gather over the withered heart-tree at the center of the sanctuary.\n5-15s: Low-angle hero shot of the team standing united against the wind.",
  },
  {
    shortTitle: "Channeling elemental light circle",
    prompt:
      "0-5s: The lead character weaves a stream of light while companions form a circle channeling elemental energy.\n5-15s: Smooth 360-degree gimbal orbit capturing glowing particles.",
  },
  {
    shortTitle: "Pulse of the awakened Forest Heart",
    prompt:
      "0-5s: A wave of vibrant emerald light pulses outward from the awakened Forest Heart seed.\n5-15s: Dry branches burst into luminous blossoms across the valley.",
  },
  {
    shortTitle: "Rejuvenated waterfall & rainbow",
    prompt:
      "0-5s: Crystal waterfalls cascade down rejuvenated cliffs as rainbows arc across the clearing.\n5-15s: Medium reaction shots of the companions cheering together.",
  },
  {
    shortTitle: "Golden meadow & glowing butterflies",
    prompt:
      "0-5s: Forest creatures and glowing butterflies fill the meadow around the main cast.\n5-15s: Warm golden-hour sunlight bathes every character in rich cinematic color.",
  },
  {
    shortTitle: "Campfire beside the crystal river",
    prompt:
      "0-5s: The team gathers around a cozy campfire beside the crystal river at dusk, sharing warm smiles.\n5-15s: Soft shallow depth-of-field close-ups highlighting friendship.",
  },
  {
    shortTitle: "Starry twilight waterfall finale",
    prompt:
      "Finale: the companions stand by the majestic waterfall at sunset, the forest restored and glowing with life.\n0-15s: Smooth wide pull-back shot of the entire united cast under starry twilight skies.",
  },
];

export function createDefaultConsistentSettings(): ConsistentSettings {
  return {
    columns: 5,
    maxConcurrency: 4,
    aspectRatio: "16:9",
    duration: "10s",
    quality: "2K",
    voice: "female_young",
    characterLockEnabled: true,
    voiceLockEnabled: true,
    continuityLockEnabled: true,
    continuityMode: "smart_hybrid",
    skillMode: "film_long_continuity",
    characterVoiceNote: "",
    stylePreset: "cinematic_story",
    characterBible: "",
    filterStatus: "all",
    autoCloneVoice: false,
    keepBgm: true,
    runFolderName: "",
    enableSubtitles: false,
    subtitleFont: "Montserrat",
    subtitleStyle: "capcut_white",
  };
}

export function mapClientVoiceTextToCode(rawVoice = "", fallback = "female_young"): string {
  const s = String(rawVoice || "").trim();
  if (!s) return fallback;
  if (s === "auto_character") return "auto_character";
  if (s.startsWith("vieneu:")) return s;
  const validDirect = new Set([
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
  if (validDirect.has(s)) return s;
  const low = s.toLowerCase();
  if (/không\s*(?:lời\s*)?thoại|\bmute\b|nhạc\s*phim|\bsilent\b/i.test(low)) return "mute";
  if (/thiếu\s*nhi|trẻ\s*em|em\s*bé|\bchild\b|\bkid\b/i.test(low)) return "child_cute";
  if (/lớn\s*tuổi|ông|bà|già|\belder\b/i.test(low)) return "elder_warm";
  const lowNoRegion = low.replace(/miền\s*nam|phía\s*nam|việt\s*nam/g, " ");
  if (/\benglish\b|tiếng\s*anh/i.test(low)) {
    return /(?:^|[^a-zA-ZÀ-ỹ])nam(?:$|[^a-zA-ZÀ-ỹ])|\bmale\b|\bman\b/i.test(lowNoRegion)
      ? "en_male"
      : "en_female";
  }
  const isSouth = /miền\s*nam|sài\s*gòn|\bsouth(?:ern)?\b/i.test(low);
  const isNorth = /miền\s*bắc|hà\s*nội|\bnorth(?:ern)?\b/i.test(low);
  const isFemale = /(?:^|[^a-zA-ZÀ-ỹ])nữ(?:$|[^a-zA-ZÀ-ỹ])|\bfemale\b|cô\s*gái|trong\s*trẻo|ngọt\s*ngào/i.test(low);
  const isMale =
    !isFemale &&
    /(?:^|[^a-zA-ZÀ-ỹ])nam(?:$|[^a-zA-ZÀ-ỹ])|\bmale\b|đàn\s*ông|lịch\s*lãm|thuyết\s*minh|trầm\s*ấm/i.test(
      lowNoRegion
    );
  if (isFemale) {
    if (/kể\s*chuyện|\bstory\b/i.test(low)) return "female_story";
    if (isSouth) return "female_south";
    if (isNorth) return "female_north";
    return "female_young";
  }
  if (isMale) {
    if (/thuyết\s*minh|điện\s*ảnh|hùng\s*hồn|\bepic\b/i.test(low)) return "male_epic";
    if (isSouth) return "male_south";
    if (isNorth) return "male_north";
    return "male_young";
  }
  return fallback;
}

export function buildConsistentVoiceOptionsList(
  clonedVoices: Array<{ id: string; name: string }> = []
): ConsistentVoiceOption[] {
  const combined: ConsistentVoiceOption[] = [
    ...clonedVoices.map((v) => ({
      value: `vieneu:cloned:${v.id}`,
      shortLabel: `⭐ ${String(v.name || "Clone").slice(0, 11)}`,
      fullLabel: `⭐ Clone 48kHz: ${v.name || "Giọng Clone"}`,
    })),
    ...VOICE_OPTIONS.filter((vo) => vo.value !== "clone_original").map((vo) => ({
      value: vo.value,
      shortLabel: vo.shortLabel,
      fullLabel: vo.label,
    })),
  ];
  return combined.filter((vo, idx, arr) => arr.findIndex((x) => x.value === vo.value) === idx);
}

export function getConsistentVoiceDisplayLabel(
  voiceCode = "",
  shortMode = false,
  clonedVoices: Array<{ id: string; name: string }> = []
): string {
  const code = String(voiceCode || "female_young").trim();
  const list = buildConsistentVoiceOptionsList(clonedVoices);
  const found = list.find((v) => v.value === code);
  if (found) return shortMode ? found.shortLabel : found.fullLabel || found.shortLabel;
  if (code.startsWith("vieneu:")) return shortMode ? "⭐ Clone 48kHz" : "⭐ Giọng Clone AI 48kHz";
  return shortMode ? "👩 Nữ VN" : "👩 Nữ Tiếng Việt trẻ trung";
}

export function deriveFriendlyAssetName(rawName = "", fallbackLabel = ""): string {
  const cleaned = String(rawName || "")
    .replace(/\.[^.]+$/, "")
    .replace(/[_-]+/g, " ")
    .trim();
  if (
    !cleaned ||
    /^(?:image|img|photo|screenshot|untitled|whatsapp|zalo|download|locked_character|bg)\b/i.test(cleaned)
  ) {
    return fallbackLabel;
  }
  return cleaned.slice(0, 36);
}

export function normalizeMasterCharacterProfile(
  raw: Partial<MasterCharacterProfile> = {},
  idx = 0,
  defaultVoice = "female_young"
): MasterCharacterProfile {
  const code = `NV${idx + 1}`;
  const charName =
    String(raw.charName || "").trim() || deriveFriendlyAssetName(raw.name || "", `Nhân vật ${idx + 1}`);
  return {
    id: String(raw.id || uid(`cschar_${idx + 1}`)),
    code,
    role: "character",
    charName,
    personality: String(raw.personality || "").trim(),
    voice: mapClientVoiceTextToCode(raw.voice || defaultVoice, defaultVoice),
    voiceNote: String(raw.voiceNote || "").trim(),
    name: raw.name || `${code}_${charName}.png`,
    mime: raw.mime || "image/png",
    b64: String(raw.b64 || ""),
    dataUrl: String(raw.dataUrl || (raw.b64 ? `data:${raw.mime || "image/png"};base64,${raw.b64}` : "")),
    sourceUrl: raw.sourceUrl,
  };
}

export function normalizeMasterBackgroundProfile(
  raw: Partial<MasterBackgroundProfile> = {},
  idx = 0
): MasterBackgroundProfile {
  const code = `BC${idx + 1}`;
  const bgName =
    String(raw.bgName || "").trim() || deriveFriendlyAssetName(raw.name || "", `Bối cảnh ${idx + 1}`);
  return {
    id: String(raw.id || uid(`csbg_${idx + 1}`)),
    code,
    role: "background",
    bgName,
    name: raw.name || `${code}_${bgName}.png`,
    mime: raw.mime || "image/png",
    b64: String(raw.b64 || ""),
    dataUrl: String(raw.dataUrl || (raw.b64 ? `data:${raw.mime || "image/png"};base64,${raw.b64}` : "")),
    sourceUrl: raw.sourceUrl,
  };
}

export function extractRefBase64Safe(img: Partial<ImageRefItem> | null | undefined): string {
  if (!img) return "";
  if (img.b64 && String(img.b64).trim()) return String(img.b64).trim();
  const du = String(img.dataUrl || "").trim();
  const commaIdx = du.indexOf(",");
  return commaIdx > 0 ? du.slice(commaIdx + 1).trim() : "";
}

export function extractClientSceneShortTitle(rawTitle = "", rawPrompt = "", sceneNum = 1): string {
  let cleaned = String(rawTitle || "")
    .replace(
      /^\s*(?:\*{0,2}\[?\s*(?:SCENE|CARD|Ô|CẢNH|PHÂN\s*CẢNH|VIDEO\s*ĐỒNG\s*NHẤT)\s*#?\s*\d+\s*\]?\*{0,2})\s*[:\-–—|]?\s*/i,
      ""
    )
    .replace(/\((?:16:9|9:16|1:1|4:3|3:4|\d+s)[^)]*\)/gi, "")
    .replace(/^[\s:–—\-*#"']+|[\s*#"']+$/g, "")
    .trim();
  if (!cleaned && rawPrompt) {
    const firstLine = String(rawPrompt || "")
      .split(/\n+/)[0]
      .replace(/^\d+-\d+s\s*:?\s*/i, "")
      .trim();
    if (firstLine) {
      cleaned = firstLine.split(/[.!?;|—–]/)[0].trim().slice(0, 54);
    }
  }
  return (cleaned || `Scene ${sceneNum}`).slice(0, 72).trim();
}

export function compileCharacterBibleFromMasterProfiles(
  characters: MasterCharacterProfile[],
  backgrounds: MasterBackgroundProfile[],
  clonedVoices: Array<{ id: string; name: string }> = []
): string {
  const lines: string[] = [];
  for (const ch of characters) {
    const vLbl = getConsistentVoiceDisplayLabel(ch.voice || "female_young", false, clonedVoices)
      .replace(/^[^\wÀ-ỹ]+/, "")
      .trim();
    const traits =
      ch.personality || "Giữ đồng nhất 100% khuôn mặt, kiểu tóc, vóc dáng và trang phục theo ảnh tham chiếu";
    const vExtra = ch.voiceNote ? ` (${ch.voiceNote})` : "";
    lines.push(
      `- ${ch.code} (${ch.charName}): ${traits} | Tính cách & thần thái khóa cố định | Giọng nói: ${vLbl}${vExtra}`
    );
  }
  for (const bg of backgrounds) {
    lines.push(
      `- Bối cảnh tham chiếu ${bg.code} (${bg.bgName}): giữ đồng nhất kiến trúc, đạo cụ và ánh sáng không gian`
    );
  }
  return lines.join("\n").trim();
}

export function matchCharacterIdsFromLabel(
  rawLabel: string,
  masterChars: MasterCharacterProfile[]
): string[] {
  const lbl = String(rawLabel || "").trim();
  if (!lbl || !masterChars.length) return [];
  const low = lbl.toLowerCase();
  if (/^(?:all|tất\s*cả|toàn\s*bộ)\b/i.test(low)) return [];
  const matched: string[] = [];
  for (const ch of masterChars) {
    const codeLow = String(ch.code || "").toLowerCase();
    const nameLow = String(ch.charName || "").toLowerCase();
    const codeHit =
      codeLow &&
      new RegExp(`\\b${codeLow.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(low);
    const nameHit = nameLow && nameLow.length >= 2 && low.includes(nameLow);
    if (codeHit || nameHit) matched.push(ch.id);
  }
  return matched;
}

export function matchBackgroundIdFromNote(
  rawNote: string,
  masterBgs: MasterBackgroundProfile[]
): string {
  const note = String(rawNote || "").trim();
  if (!note || !masterBgs.length) return "ALL";
  const low = note.toLowerCase();
  for (const bg of masterBgs) {
    const codeLow = String(bg.code || "").toLowerCase();
    const nameLow = String(bg.bgName || "").toLowerCase();
    const codeHit =
      codeLow &&
      new RegExp(`\\b${codeLow.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(low);
    const nameHit = nameLow && nameLow.length >= 3 && low.includes(nameLow);
    if (codeHit || nameHit) return bg.id;
  }
  return "ALL";
}

export function parseClientCharacterProfilesFromBible(
  bibleText = "",
  defaultVoice = "female_young"
): Partial<MasterCharacterProfile>[] {
  const lines = String(bibleText || "")
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  const profiles: Partial<MasterCharacterProfile>[] = [];
  for (const rawLine of lines) {
    const line = rawLine.replace(/^[-*•\d.)\s]+/, "").trim();
    if (!line) continue;
    if (
      /^(?:khóa\s*thế\s*giới|bối\s*cảnh\s*chung|phong\s*cách|world|visual\s*style|environment)/i.test(
        line
      )
    ) {
      continue;
    }
    const m = line.match(
      /^(?:(NV\s*\d+|NHÂN\s*VẬT\s*\d+|CHARACTER\s*\d+)(?:\s*\(([^)]+)\)|\s*[-–—:]\s*([^:|]+))?|([^:|]{2,34}))\s*:\s*(.+)$/i
    );
    if (!m) continue;
    const rawCode = String(m[1] || "")
      .replace(/\s+/g, "")
      .toUpperCase();
    const code = /^NV\d+$/i.test(rawCode) ? rawCode : `NV${profiles.length + 1}`;
    const charName = String(m[2] || m[3] || m[4] || code).trim();
    const rest = String(m[5] || "").trim();
    if (
      !/^NV\d+$/i.test(rawCode) &&
      !/\b(tính\s*cách|giọng|nam|nữ|tuổi|áo|tóc|personality|voice)\b/i.test(rest)
    ) {
      continue;
    }
    const voiceSeg = rest.match(/(?:giọng(?:\s*nói)?|voice)\s*[:\-–]\s*([^|;\n]+)/i);
    const traitSeg = rest.match(/(?:tính\s*cách|thần\s*thái|personality|traits?)\s*[:\-–]\s*([^|;\n]+)/i);
    const appearancePart = rest.split(/\s*\|\s*/)[0].trim();
    const personality = [appearancePart, traitSeg ? `Tính cách: ${traitSeg[1].trim()}` : ""]
      .filter(Boolean)
      .join(" · ");
    const voiceRaw = voiceSeg ? voiceSeg[1].trim() : rest;
    profiles.push({
      code,
      charName,
      personality: personality || rest,
      voice: mapClientVoiceTextToCode(voiceRaw, defaultVoice),
      voiceNote: voiceSeg ? voiceSeg[1].trim() : "",
    });
  }
  return profiles;
}

export function extractClientStructuredSceneFields(chunkText = ""): {
  characterLabel: string;
  voice: string;
  backgroundNote: string;
  dialogue: string;
  continuityBridge: string;
  prompt: string;
} {
  const lines = String(chunkText || "")
    .replace(/\r\n/g, "\n")
    .split("\n");
  let characterLabel = "";
  let voice = "";
  let backgroundNote = "";
  let dialogue = "";
  let continuityBridge = "";
  const promptLines: string[] = [];

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      if (promptLines.length > 0 && promptLines[promptLines.length - 1] !== "") {
        promptLines.push("");
      }
      continue;
    }
    const clean = trimmed
      .replace(/^[-*•]+\s*/, "")
      .replace(/^\*{1,2}|\*{1,2}$/g, "")
      .trim();
    const charM = clean.match(
      /^(?:👤\s*)?(?:nhân\s*vật(?:\s*xuất\s*hiện)?|characters?)\s*[:\-–]\s*(.+)$/i
    );
    if (charM && !characterLabel) {
      characterLabel = charM[1].replace(/\*{1,2}/g, "").trim();
      continue;
    }
    const voiceM = clean.match(
      /^(?:🎙️?\s*)?(?:giọng(?:\s*nói|\s*đọc|\s*thoại)?|voice)\s*[:\-–]\s*(.+)$/i
    );
    if (voiceM && !voice) {
      voice = mapClientVoiceTextToCode(voiceM[1].replace(/\*{1,2}/g, "").trim(), "auto_character");
      continue;
    }
    const bgM = clean.match(
      /^(?:🏞️?\s*)?(?:bối\s*cảnh|không\s*gian|background|setting)\s*[:\-–]\s*(.+)$/i
    );
    if (bgM && !backgroundNote) {
      backgroundNote = bgM[1].replace(/\*{1,2}/g, "").trim();
      continue;
    }
    const dlgM = clean.match(
      /^(?:💬\s*)?(?:lời\s*thoại|thoại|dialogue|voiceover)\s*[:\-–]\s*(.+)$/i
    );
    if (dlgM && !dialogue) {
      const val = dlgM[1]
        .trim()
        .replace(/^["'“”]+|["'“”]+$/g, "")
        .trim();
      dialogue = /^(?:không\s*(?:có\s*)?(?:lời\s*)?thoại|none|n\/a|mute|-)$/i.test(val) ? "" : val;
      continue;
    }
    const contM = clean.match(
      /^(?:🔗\s*)?(?:khóa\s*mạch\s*nối|mạch\s*nối|nối\s*cảnh|continuity(?:\s*lock|\s*seam)?)\s*[:\-–]\s*(.+)$/i
    );
    if (contM && !continuityBridge) {
      continuityBridge = contM[1].replace(/\*{1,2}/g, "").trim();
      continue;
    }
    const promptPrefixM = clean.match(
      /^(?:🎬\s*)?(?:prompt(?:\s*chuyển\s*động|\s*hình\s*ảnh|\s*quay)?|mô\s*tả\s*cảnh)\s*[:\-–]\s*(.+)$/i
    );
    if (promptPrefixM) {
      promptLines.push(promptPrefixM[1].trim());
      continue;
    }
    promptLines.push(rawLine.trimEnd());
  }

  const prompt = promptLines.join("\n").trim();
  return {
    characterLabel,
    voice,
    backgroundNote,
    dialogue,
    continuityBridge,
    prompt: prompt || String(chunkText || "").trim(),
  };
}

export function parseClientDiversePromptsToCards(
  rawText: string,
  splitMode: "auto" | "blank_line" | "each_line" = "auto",
  defaultVoice = "female_young"
): {
  cards: Partial<ConsistentCard>[];
  characterBible: string;
  characterProfiles: Partial<MasterCharacterProfile>[];
} {
  let txt = String(rawText || "")
    .replace(/\r\n/g, "\n")
    .trim();
  if (!txt) return { cards: [], characterBible: "", characterProfiles: [] };
  if (
    /^```(?:text|markdown|prompt|plaintext)?\s*\n[\s\S]*\n```$/i.test(txt) &&
    !/^```json/i.test(txt)
  ) {
    txt = txt
      .replace(/^```[a-z]*\s*\n/i, "")
      .replace(/\n```$/i, "")
      .trim();
  }

  let characterBible = "";
  const closedCharBlock = txt.match(
    /\[\s*CHARACTERS?\s+Description\s*\]\s*:?\s*([\s\S]*?)\[\s*END\s+CHARACTERS?\s+Description\s*\]/i
  );
  if (closedCharBlock) {
    characterBible = String(closedCharBlock[1] || "").trim();
  } else {
    const openCharBlock = txt.match(
      /\[\s*CHARACTERS?\s+Description\s*\]\s*:?\s*([\s\S]*?)(?=\n\s*\*{0,2}\[?\s*(?:SCENE|CARD|Ô|CẢNH|PHÂN\s*CẢNH)\s*#?\s*\d+|$)/i
    );
    if (openCharBlock && openCharBlock[1]) {
      characterBible = String(openCharBlock[1] || "").trim();
    } else {
      const bibleMatch = txt.match(/\[CHARACTER_BIBLE\]\s*:?\s*([^\n]+)/i);
      if (bibleMatch && bibleMatch[1]) {
        characterBible = bibleMatch[1].trim();
      }
    }
  }
  const characterProfiles = parseClientCharacterProfilesFromBible(characterBible, defaultVoice);

  const bodyTxt = txt
    .replace(
      /\[\s*CHARACTERS?\s+Description\s*\]\s*:?\s*[\s\S]*?\[\s*END\s+CHARACTERS?\s+Description\s*\]/gi,
      ""
    )
    .replace(
      /\[\s*CHARACTERS?\s+Description\s*\]\s*:?\s*[\s\S]*?(?=\n\s*\*{0,2}\[?\s*(?:SCENE|CARD|Ô|CẢNH|PHÂN\s*CẢNH)\s*#?\s*\d+)/gi,
      ""
    )
    .replace(/\[\s*(?:END\s+)?CHARACTERS?\s+Description\s*\]\s*:?/gi, "")
    .replace(/\[CHARACTER_BIBLE\]\s*:?\s*[^\n]+/gi, "")
    .trim();

  if (splitMode === "each_line") {
    const lines = bodyTxt
      .split("\n")
      .map((l) => l.replace(/^\s*(?:\d+[\.\)\-]|[-*•])\s*/, "").trim())
      .filter((l) => l.length >= 4);
    return {
      characterBible,
      characterProfiles,
      cards: lines.map((p) => ({ prompt: p })),
    };
  }

  if (splitMode === "auto") {
    if (bodyTxt.startsWith("[{") || bodyTxt.startsWith("{")) {
      try {
        const parsed = JSON.parse(bodyTxt);
        const arr = Array.isArray(parsed) ? parsed : Array.isArray(parsed.cards) ? parsed.cards : [];
        if (arr.length > 0) {
          return {
            characterBible: parsed.characterBible || characterBible,
            characterProfiles: Array.isArray(parsed.characterProfiles)
              ? parsed.characterProfiles
              : characterProfiles,
            cards: arr
              .map((it: Record<string, unknown> | string) =>
                typeof it === "string"
                  ? { prompt: it }
                  : {
                      shortTitle: String(it.shortTitle || it.title || ""),
                      prompt: String(it.prompt || it.scene || ""),
                      characterLabel: String(it.characterLabel || it.character || ""),
                      voice: String(it.voice || ""),
                      dialogue: String(it.dialogue || ""),
                      backgroundNote: String(it.backgroundNote || it.background || ""),
                      continuityBridge: String(it.continuityBridge || ""),
                      duration: it.duration ? String(it.duration) : undefined,
                      aspectRatio: it.aspectRatio ? String(it.aspectRatio) : undefined,
                    }
              )
              .filter((c: Partial<ConsistentCard>) => Boolean(c.prompt || c.dialogue)),
          };
        }
      } catch {
        // fall through
      }
    }

    const headerRe =
      /(?:^|\n)[ \t]*(?:#{1,4}[ \t]*)?\*{0,2}\[?[ \t]*(?:SCENE|CARD|Ô|VIDEO[ \t]*ĐỒNG[ \t]*NHẤT|CẢNH|PHÂN[ \t]*CẢNH)[ \t]*#?[ \t]*(\d+)[ \t]*\]?\*{0,2}[ \t]*(?:[:\-–—|][ \t]*([^\n]*?))?\*{0,2}[ \t]*(?=\n|$)/gi;
    const matches = [...bodyTxt.matchAll(headerRe)];
    if (matches.length >= 1) {
      const out: Partial<ConsistentCard>[] = [];
      for (let i = 0; i < matches.length; i += 1) {
        const headerTail = String(matches[i][2] || "")
          .replace(/\]\*{0,2}\s*$/, "")
          .trim();
        const start = (matches[i].index ?? 0) + matches[i][0].length;
        const end = i + 1 < matches.length ? (matches[i + 1].index ?? bodyTxt.length) : bodyTxt.length;
        const chunk = bodyTxt
          .slice(start, end)
          .replace(/^\s*\n+/, "")
          .trim();
        if (chunk.length >= 3 || headerTail.length >= 3) {
          const sceneIdx = out.length + 1;
          const extracted = chunk
            ? extractClientStructuredSceneFields(chunk)
            : {
                characterLabel: "",
                voice: "",
                backgroundNote: "",
                dialogue: "",
                continuityBridge: "",
                prompt: headerTail,
              };
          const promptBody = extracted.prompt || headerTail;
          const shortTitle = extractClientSceneShortTitle(
            chunk ? headerTail : "",
            promptBody,
            sceneIdx
          );
          out.push({
            shortTitle,
            title: `SCENE ${sceneIdx}: ${shortTitle}`,
            prompt: promptBody,
            characterLabel: extracted.characterLabel,
            voice: extracted.voice,
            dialogue: extracted.dialogue,
            backgroundNote: extracted.backgroundNote,
            continuityBridge: extracted.continuityBridge,
          });
        }
      }
      if (out.length > 0) return { characterBible, characterProfiles, cards: out };
    }
  }

  const rawBlocks = bodyTxt
    .split(/\n\s*\n+/)
    .map((b) => b.trim())
    .filter(Boolean);
  const mergedBlocks: string[] = [];
  for (const blk of rawBlocks) {
    const startsMidTimestamp = /^\s*(?:[1-9]\d*)\s*[-–]\s*\d+\s*s\b/i.test(blk);
    if (startsMidTimestamp && mergedBlocks.length > 0) {
      mergedBlocks[mergedBlocks.length - 1] += `\n\n${blk}`;
    } else {
      mergedBlocks.push(blk);
    }
  }
  return {
    characterBible,
    characterProfiles,
    cards: mergedBlocks.map((blk) => {
      const ex = extractClientStructuredSceneFields(blk);
      return {
        prompt: ex.prompt,
        characterLabel: ex.characterLabel,
        voice: ex.voice,
        dialogue: ex.dialogue,
        backgroundNote: ex.backgroundNote,
        continuityBridge: ex.continuityBridge,
      };
    }),
  };
}

export function buildStandardToolFormatSampleText(
  masterChars: MasterCharacterProfile[],
  masterBgs: MasterBackgroundProfile[],
  existingBible = "",
  clonedVoices: Array<{ id: string; name: string }> = []
): string {
  const customBible = String(
    existingBible ||
      compileCharacterBibleFromMasterProfiles(masterChars, masterBgs, clonedVoices) ||
      [
        "- NV1 (Minh): Nam 26 tuổi, tóc ngắn gọn, áo khoác nâu rêu | Tính cách: điềm tĩnh, quyết đoán, ánh mắt sắc bén | Giọng nói: Nam miền Bắc · trầm ấm",
        "- NV2 (Linh): Nữ 24 tuổi, tóc dài buộc nửa, áo len kem và khăn choàng xanh | Tính cách: thông minh, ấm áp, tinh tế | Giọng nói: Nữ miền Bắc · trong trẻo",
        "- Khóa thế giới & bối cảnh chung: Thư viện cổ & Thung lũng di tích ánh sáng điện ảnh đồng nhất",
      ].join("\n")
  ).trim();
  const c1 = masterChars[0] ? `${masterChars[0].code} (${masterChars[0].charName})` : "NV1 (Minh)";
  const c2 = masterChars[1] ? `${masterChars[1].code} (${masterChars[1].charName})` : "NV2 (Linh)";
  const b1 = masterBgs[0]
    ? `${masterBgs[0].code} (${masterBgs[0].bgName})`
    : "Thư viện gỗ cổ ánh nắng chiều chiếu qua khung cửa";
  return [
    "[CHARACTERS Description]",
    customBible,
    "[END CHARACTERS Description]",
    "",
    "SCENE 1: Phát hiện ký hiệu phát sáng",
    `Nhân vật: ${c1}, ${c2}`,
    "Giọng: Nam miền Bắc",
    `Bối cảnh: ${b1}`,
    'Lời thoại: "Nhìn kỹ đi, ký hiệu cổ trên tấm bản đồ vừa phát sáng ngay dưới tay anh!"',
    "Khóa mạch nối: Mở đầu toàn cảnh bàn gỗ -> Cuối cảnh dừng tại khoảnh khắc tay nhân vật đặt trên chiếc la bàn đồng rực sáng xanh ngọc",
    "0-5s: Máy quay dolly đẩy nhẹ vào bàn gỗ nơi bản đồ cổ mở rộng dưới ánh nắng ấm.",
    "5-10s: Nhân vật đặt tay lên chiếc la bàn đồng phát sáng xanh ngọc, người đồng hành nghiêng mình quan sát đầy kinh ngạc.",
    "",
    "SCENE 2: Cánh cổng ánh sáng mở lối",
    `Nhân vật: ${c2}, ${c1}`,
    "Giọng: Nữ miền Bắc",
    `Bối cảnh: ${b1} chuyển sang ánh sáng xanh ngọc từ la bàn`,
    'Lời thoại: "Giữ chặt tay em nhé, cánh cổng dẫn sang thung lũng cổ đang mở ra rồi!"',
    "Khóa mạch nối: Mở đầu khớp 100% khung hình cuối SCENE 1 (bàn tay vẫn đặt trên la bàn đồng sáng xanh ngọc) -> Cuối cảnh cả hai bước tới trước vòm cổng sáng",
    "0-5s: Khớp chính xác khung cuối cảnh 1, luồng sáng xanh từ chiếc la bàn bung mở thành vòm cổng đá cổ trước mặt hai nhân vật.",
    "5-10s: Hai nhân vật nắm tay nhau bước tới trước thềm cổng sáng, máy quay tracking mượt từ phía sau giữ nguyên trang phục và ánh sáng.",
    "",
    "SCENE 3: Bước chân đầu tiên vào thung lũng cổ",
    `Nhân vật: ${c1}, ${c2}`,
    "Giọng: Nam miền Bắc",
    "Bối cảnh: Thềm đá phủ rêu nhìn ra thung lũng sương sớm và thác nước hùng vĩ",
    'Lời thoại: "Chúng ta đã tới đúng nơi trong truyền thuyết rồi, đi theo con đường đá kia thôi!"',
    "Khóa mạch nối: Mở đầu khớp 100% khung hình cuối SCENE 2 (hai nhân vật vừa bước qua vòm cổng sáng ra thềm đá) -> Cuối cảnh dừng khi cả hai hướng tay về cây cầu đá trước thác nước",
    "0-5s: Nối liền mạch bước chân cuối cảnh 2 khi hai nhân vật bước hẳn qua vòm cổng ra thềm đá ngập nắng sớm.",
    "5-10s: Góc máy crane mở rộng toàn cảnh thung lũng, nhân vật chỉ tay về phía cây cầu đá dẫn tới thác nước phía xa.",
    "",
    "SCENE 4: Tiến qua cây cầu đá trước thác nước",
    `Nhân vật: ${c2}, ${c1}`,
    "Giọng: Nữ miền Bắc",
    "Bối cảnh: Cây cầu đá cổ bắc ngang dòng suối trong vắt dưới chân thác nước",
    'Lời thoại: "Phía sau màn thác kia chính là trung tâm di tích mà chúng ta tìm kiếm bấy lâu!"',
    "Khóa mạch nối: Mở đầu khớp 100% khung hình cuối SCENE 3 (tư thế hai nhân vật đứng đầu cầu đá hướng về thác nước) -> Cuối cảnh dừng ở trung cảnh giữa cầu dưới ánh cầu vồng",
    "0-5s: Mở đầu đúng vị trí cuối cảnh 3 ở đầu cầu đá, hai nhân vật bắt đầu sải bước song song qua cầu.",
    "5-10s: Bụi nước lấp lánh tạo cầu vồng nhẹ dưới nắng, máy quay pan ngang giữ trọn thần thái và trang phục đồng nhất 100%.",
  ].join("\n");
}

export function buildSlimConsistentStateForDisk(
  studio: ConsistentStudioState
): Record<string, unknown> {
  return {
    settings: { ...studio.settings },
    masterAssets: {
      characters: studio.masterAssets.characters.slice(0, 16).map((ch) => ({
        ...ch,
        dataUrl: "",
      })),
      backgrounds: studio.masterAssets.backgrounds.slice(0, 8).map((bg) => ({
        ...bg,
        dataUrl: "",
      })),
    },
    cards: studio.cards.map((c, idx) => {
      const hasMedia = Boolean(c && c.mediaUrl);
      const nextStatus =
        c.status === "running" || c.status === "queued"
          ? hasMedia
            ? "done"
            : "idle"
          : c.status || "idle";
      const isCompleted = nextStatus === "done" && hasMedia;
      const cardShortTitle = extractClientSceneShortTitle(
        c.shortTitle || c.title || "",
        c.prompt || "",
        idx + 1
      );
      return {
        id: c.id || uid(`cscard_${idx + 1}`),
        shortTitle: cardShortTitle,
        title: `SCENE ${idx + 1}: ${cardShortTitle}`,
        prompt: c.prompt || "",
        selectedCharacterIds: Array.isArray(c.selectedCharacterIds)
          ? c.selectedCharacterIds.slice(0, 12)
          : [],
        characterLabel: String(c.characterLabel || ""),
        dialogue: String(c.dialogue || ""),
        selectedBackgroundId: String(c.selectedBackgroundId || "ALL"),
        backgroundNote: String(c.backgroundNote || ""),
        continuityBridge: String(c.continuityBridge || ""),
        _hasExplicitSceneVoice: Boolean(c._hasExplicitSceneVoice) || undefined,
        aspectRatio: c.aspectRatio || studio.settings.aspectRatio || "16:9",
        duration: c.duration || studio.settings.duration || "10s",
        quality: c.quality || studio.settings.quality || "2K",
        voice: c.voice || "auto_character",
        accountId: c.accountId || "",
        accountName: c.accountName || "",
        selected: c.selected !== false,
        vieneuVoiceDubbed: Boolean(c.vieneuVoiceDubbed),
        vieneuVoiceLabel: c.vieneuVoiceLabel || "",
        subtitled: Boolean(c.subtitled),
        runFolder: c.runFolder || "",
        status: nextStatus,
        progressPct: nextStatus === "done" ? 100 : 0,
        progressText: nextStatus === "done" ? "Hoàn thành" : "",
        mediaUrl: c.mediaUrl || "",
        filename: c.filename || "",
        error: nextStatus === "error" ? c.error || "" : "",
        _explicitReset: isCompleted ? undefined : Boolean(c._explicitReset) || undefined,
        characterImages: slimImageRefListForSave(c.characterImages, 10, isCompleted),
        backgroundImages: slimImageRefListForSave(c.backgroundImages, 4, isCompleted),
      };
    }),
    chatHistory: studio.chatHistory.slice(-24).map((m) => ({
      id: m.id || "",
      role: m.role,
      content: String(m.content || "").slice(0, 6000),
      cards: Array.isArray(m.cards) ? m.cards.slice(0, 30) : undefined,
      characterBible: m.characterBible || "",
      characterProfiles: Array.isArray(m.characterProfiles)
        ? m.characterProfiles.slice(0, 12)
        : undefined,
    })),
    lastMergedFilm: studio.lastMergedFilm || null,
  };
}

export function rehydrateMasterCharacters(
  arr: unknown,
  defaultVoice = "female_young"
): MasterCharacterProfile[] {
  if (!Array.isArray(arr)) return [];
  return arr
    .filter((x) => x && typeof x === "object")
    .map((x, idx) => {
      const raw = x as Partial<MasterCharacterProfile>;
      const mime = raw.mime || "image/png";
      let b64 = String(raw.b64 || "");
      let dataUrl = String(raw.dataUrl || "");
      if (!b64 && dataUrl.startsWith("data:")) {
        const i = dataUrl.indexOf("base64,");
        if (i >= 0) b64 = dataUrl.slice(i + 7);
      }
      if (!dataUrl && b64) {
        dataUrl = `data:${mime};base64,${b64}`;
      }
      return normalizeMasterCharacterProfile({ ...raw, mime, b64, dataUrl }, idx, defaultVoice);
    });
}

export function rehydrateMasterBackgrounds(arr: unknown): MasterBackgroundProfile[] {
  return rehydrateImageRefList(arr).map((img, idx) =>
    normalizeMasterBackgroundProfile(img as Partial<MasterBackgroundProfile>, idx)
  );
}

export function buildContinuityLockedCardPrompt(opts: {
  card: ConsistentCard;
  cardIndex: number;
  totalCards: number;
  prevCard: ConsistentCard | null;
  settings: ConsistentSettings;
  selectedChars: MasterCharacterProfile[];
  effectiveVoice: string;
  resolvedBgSummary: string;
  resolvedCharSummary: string;
  charCount: number;
  bgCount: number;
  hasContinuityFrame: boolean;
  voiceSpeed: number;
  clonedVoices: Array<{ id: string; name: string }>;
}): string {
  const {
    card,
    cardIndex,
    totalCards,
    prevCard,
    settings: cfg,
    selectedChars,
    effectiveVoice,
    resolvedBgSummary,
    resolvedCharSummary,
    charCount,
    bgCount,
    hasContinuityFrame,
    voiceSpeed,
    clonedVoices,
  } = opts;

  const styleLine = CS_STYLE_LABELS[cfg.stylePreset] || CS_STYLE_LABELS.cinematic_story;
  const bible = String(cfg.characterBible || "").trim();
  const globalVoiceNote = String(cfg.characterVoiceNote || "").trim();
  const voiceFullLabel = getConsistentVoiceDisplayLabel(effectiveVoice, false, clonedVoices);
  const primaryVoiceNote = selectedChars[0]?.voiceNote || globalVoiceNote;
  const sceneDur = card.duration || cfg.duration || "10s";
  const sceneNum = cardIndex + 1;
  const sceneShortTitle = extractClientSceneShortTitle(
    card.shortTitle || card.title || "",
    card.prompt || "",
    sceneNum
  );

  const characterDescLines: string[] = [];
  if (bible) {
    characterDescLines.push(bible);
  }
  if (selectedChars.length > 0) {
    for (const ch of selectedChars) {
      const chVoiceLbl = getConsistentVoiceDisplayLabel(
        ch.voice || effectiveVoice,
        false,
        clonedVoices
      );
      characterDescLines.push(
        `ACTIVE SCENE CHARACTER LOCK [${ch.code} — ${ch.charName}]: ${
          ch.personality
            ? `Personality, demeanor & visual identity: ${ch.personality}. `
            : "100% locked face, hair, body proportions, and outfit from reference image. "
        }Locked Voice: ${chVoiceLbl}${ch.voiceNote ? ` (${ch.voiceNote})` : ""}.`
      );
    }
  } else if (String(card.characterLabel || "").trim()) {
    characterDescLines.push(`ACTIVE SCENE CHARACTERS: ${String(card.characterLabel).trim()}`);
  }

  characterDescLines.push(
    `Visual & World Style (${card.aspectRatio || "16:9"} · ${sceneDur} · Scene ${sceneNum}/${Math.max(1, totalCards)}): ${styleLine}`
  );
  if (cfg.characterLockEnabled) {
    characterDescLines.push(
      `STRICT CHARACTER IDENTITY & WARDROBE LOCK (Per-Character Personality & Demeanor Lock): Preserve 100% identical facial structure, age, hairstyle, exact outfit, personality traits, and acting expressions for each character across Scene ${sceneNum}/${Math.max(1, totalCards)} with zero character drift.`
    );
  }
  if (charCount > 0) {
    characterDescLines.push(
      `REFERENCE CHARACTER IMAGE LOCK: Strictly match 100% face, hairstyle, body proportions, and outfit from the ${charCount} attached character reference image(s).`
    );
  }
  if (effectiveVoice !== "mute") {
    const csSpd = normalizeVoiceSpeed(voiceSpeed, 1.0);
    const lowerV = String(effectiveVoice || "female_young").toLowerCase();
    const combinedHint = `${primaryVoiceNote} ${bible}`;
    const isEnglishVoice = lowerV.startsWith("en_") || lowerV === "en";
    const isSouthAccent =
      lowerV.includes("south") ||
      (/(giọng\s*(?:miền\s*)?nam|giọng\s*sài\s*gòn|\bsouthern\s*vietnamese\b)/i.test(combinedHint) &&
        !lowerV.includes("north"));
    const lockedDialectRule = isEnglishVoice
      ? "100% SINGLE UNIFIED NATIVE AMERICAN ENGLISH SPEAKER FOR THIS CHARACTER"
      : isSouthAccent
      ? "100% LOCKED SOUTHERN VIETNAMESE (SAIGON STANDARD) ACCENT FOR THIS CHARACTER — ZERO Northern/Central drift"
      : "100% LOCKED NORTHERN VIETNAMESE (HANOI STANDARD) ACCENT FOR THIS CHARACTER — ZERO Southern/Central drift";
    characterDescLines.push(
      `STRICT CHARACTER VOICE SYNCHRONIZATION LOCK: Speaking character voice MUST remain 100% locked (${voiceFullLabel}${
        primaryVoiceNote ? ` — ${primaryVoiceNote}` : ""
      }) — ${lockedDialectRule} — with consistent vocal timbre, pitch, natural human studio cadence (${csSpd.toFixed(
        2
      )}x), and accurate lip-sync (NEVER mix Northern and Southern Vietnamese accents in one film!).`
    );
  }
  if (bgCount > 0 || resolvedBgSummary) {
    characterDescLines.push(
      `SCENE ENVIRONMENT & LIGHTING LOCK: ${
        resolvedBgSummary ? `${resolvedBgSummary}. ` : ""
      }${
        bgCount > 0
          ? `Keep environment architecture, spatial layout, props, and lighting consistent with the ${bgCount} attached background reference image(s).`
          : "Keep environment architecture and color temperature consistent across adjacent scenes."
      }`
    );
  }
  if (cfg.continuityLockEnabled && sceneNum > 1) {
    const prevSnippet = prevCard
      ? String(prevCard.continuityBridge || prevCard.prompt || "")
          .replace(/\s+/g, " ")
          .trim()
          .slice(-200)
      : "";
    const curSeam = String(card.continuityBridge || "").trim();
    characterDescLines.push(
      `STRICT CONTINUITY SEAM LOCK (End of Scene ${sceneNum - 1} === Opening 0.0s of Scene ${sceneNum} — Cảnh cuối phân cảnh trước = Mở đầu phân cảnh sau): ${
        hasContinuityFrame
          ? "An extracted final video frame from Scene " +
            (sceneNum - 1) +
            " is attached as the continuity bridge reference — anchor 0.0s opening spatial positions, character pose, camera angle, and lighting directly to that final frame, then evolve smoothly into Scene " +
            sceneNum +
            "'s motion."
          : "Start 0.0s directly from the ending spatial positions, pose, lighting, and camera axis of Scene " +
            (sceneNum - 1) +
            " for a seamless film cut."
      }${curSeam ? ` Seam note: ${curSeam}.` : prevSnippet ? ` Previous scene ending context: ${prevSnippet}` : ""}`
    );
  }

  const sceneBodyLines: string[] = [];
  if (resolvedCharSummary) sceneBodyLines.push(`Characters in scene: ${resolvedCharSummary}`);
  if (resolvedBgSummary) sceneBodyLines.push(`Setting & Background: ${resolvedBgSummary}`);
  if (cfg.continuityLockEnabled && (String(card.continuityBridge || "").trim() || sceneNum > 1)) {
    sceneBodyLines.push(
      `Continuity Seam (End of Scene ${Math.max(1, sceneNum - 1)} -> Opening of Scene ${sceneNum}): ${
        String(card.continuityBridge || "").trim() ||
        `Opening frame at 0.0s matches the exact final pose, environment, and lighting of Scene ${sceneNum - 1}`
      }`
    );
  }
  const cleanDialogue = String(card.dialogue || "")
    .trim()
    .replace(/^["'“”]+|["'“”]+$/g, "")
    .trim();
  if (cleanDialogue && effectiveVoice !== "mute") {
    const isEn = String(effectiveVoice || "").toLowerCase().startsWith("en");
    sceneBodyLines.push(
      isEn
        ? `English dialogue / voiceover (exact lip-sync): "${cleanDialogue}"`
        : `Lời thoại nhân vật / Vietnamese dialogue (khớp khẩu hình 100% đúng giọng nhân vật đã khóa): "${cleanDialogue}"`
    );
  }
  sceneBodyLines.push(String(card.prompt || "").trim());

  return [
    "[CHARACTERS Description]",
    characterDescLines.join("\n"),
    "[END CHARACTERS Description]",
    "",
    `SCENE ${sceneNum}: ${sceneShortTitle}`,
    sceneBodyLines.filter(Boolean).join("\n"),
  ].join("\n");
}
