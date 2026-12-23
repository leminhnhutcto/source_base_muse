export interface ImageRefItem {
  id?: string;
  name: string;
  mime: string;
  b64: string;
  dataUrl: string;
  sourceUrl?: string;
  role?: string;
  timeSec?: number;
  isAutoCloneFrame?: boolean;
  linkedFilename?: string;
}

export interface CloneScanInfo {
  scanned: boolean;
  scanner?: string;
  meta?: Record<string, unknown>;
  dna?: Record<string, unknown> & { shot_count?: number; aspect?: string };
  shots?: unknown[];
}

export interface BatchRow {
  id: string;
  selected: boolean;
  streamId: string;
  streamIndex: number;
  streamLabel: string;
  productTitle?: string;
  productLinkUrl?: string;
  productPlatform?: string;
  stepOrder: number;
  mode: "video" | "image";
  prompt: string;
  customLinePrompt?: boolean;
  aspectRatio: string;
  duration: string;
  quality: string;
  voice: string;
  characterImages: ImageRefItem[];
  characterImage: ImageRefItem | null;
  backgroundImages: ImageRefItem[];
  backgroundImage: ImageRefItem | null;
  productImages: ImageRefItem[];
  productImage: ImageRefItem | null;
  referenceImage: ImageRefItem | null;
  linkedImageRowId?: string;
  accountId: string;
  accountName: string;
  status: "idle" | "running" | "done" | "error";
  progressPct: number;
  progressText: string;
  mediaUrl: string;
  filename: string;
  runFolder?: string;
  error: string;
  batchOrderEpoch?: number;
  batchOrderSeq?: number;
  cloneTag?: string;
  cloneMode?: string;
  cloneSourceUrl?: string;
  cloneSourceVideoFilename?: string;
  cloneSourceFrames?: ImageRefItem[];
  cloneScan?: CloneScanInfo | null;
  audioMuxedWithSource?: boolean;
  vieneuVoiceDubbed?: boolean;
  vieneuVoiceLabel?: string;
  batchBgmMixed?: boolean;
  batchBgmTrackName?: string;
  // Runtime-only flags
  _isCloning?: boolean;
  _queuedForClone?: boolean;
  _cancelled?: boolean;
  _explicitReset?: boolean;
  _batchResetToken?: string;
  _runStartedAt?: number;
  _preserveCloneTimer?: boolean;
  _autoHealRetries?: number;
  _batchSize?: number;
  _hideFromBulkProductSlot?: boolean;
}

export interface AccountItem {
  id: string;
  name: string;
  status?: string;
  email?: string;
  videoLimited?: boolean;
}

export interface BgmTrackItem {
  id: string;
  name: string;
  builtin?: boolean;
  audioUrl?: string;
  filename?: string;
}

export interface VieneuClonedVoice {
  id: string;
  name: string;
  label?: string;
}

export interface VieneuPresetVoice {
  id?: string;
  name: string;
  label?: string;
}

export interface VieneuStatusPayload {
  ready?: boolean;
  installed?: boolean;
  statusText?: string;
  error?: string;
  clonedVoices?: VieneuClonedVoice[];
  presetVoices?: Array<string | VieneuPresetVoice>;
  bgmTracks?: BgmTrackItem[];
  settings?: Record<string, unknown>;
}

export interface MuseApiKeyQuotaItem {
  id?: string;
  label?: string;
  maskedKey?: string;
  status?: string;
  level?: string;
  remainPct?: number | null;
  headlineVi?: string;
  sublineVi?: string;
  error?: string;
}

export interface MuseApiStatusPayload {
  enabled?: boolean;
  keyCount?: number;
  activeReady?: boolean;
  videoModel?: string;
  keys?: MuseApiKeyQuotaItem[];
  stats?: {
    videosCreated?: number;
    imagesCreated?: number;
    chatsCompleted?: number;
    tokensUsed?: number;
  };
  quotaSummary?: {
    hasQuotaData?: boolean;
    overallRemainPct?: number | null;
    level?: string;
    toolbarPillVi?: string;
    headlineVi?: string;
    sublineVi?: string;
    lastCheckedAt?: number;
  };
}

export interface MusePromptItem {
  id?: string;
  slug: string;
  titleVi: string;
  titleEn?: string;
  promptEn: string;
  prompt?: string;
  kind: "video" | "image";
  topic?: string;
  topicSlug?: string;
  topicLabel?: string;
  topicTitleVi?: string;
  topicIcon?: string;
  ratio?: string;
  duration?: string;
  firstFrameLock?: boolean;
  hasFirstFrameLock?: boolean;
  thumbUrl?: string;
  thumb?: string;
  tags?: string[];
  tagsVi?: string[];
  tagsEn?: string[];
}

export interface ProductLinkGroup {
  index: number;
  lineNumber: number;
  ok: boolean;
  error: string;
  title: string;
  linkUrl: string;
  sourceUrl: string;
  platformLabel: string;
  prodImgs: ImageRefItem[];
}

export const DEFAULT_FIXED_VIDEO_PROMPT =
  "Tạo video giới thiệu sản phẩm tự nhiên, ánh sáng đẹp sắc nét 4K, chuyển động máy quay mượt mà, nhân vật trải nghiệm thực tế và làm nổi bật chi tiết sản phẩm.";

export const ASPECT_OPTIONS = [
  { value: "9:16", label: "9:16 (Dọc TikTok)", short: "9:16" },
  { value: "16:9", label: "16:9 (Ngang YT)", short: "16:9" },
  { value: "1:1", label: "1:1 (Vuông)", short: "1:1" },
  { value: "4:3", label: "4:3", short: "4:3" },
  { value: "3:4", label: "3:4", short: "3:4" },
];

export const DURATION_OPTIONS = [
  "5s", "6s", "8s", "10s", "15s", "20s", "30s", "40s", "45s", "50s",
  "60s", "90s", "120s", "180s", "240s", "300s", "360s", "420s", "480s",
  "540s", "600s", "720s", "900s", "1200s", "1500s", "1800s",
];

export const DURATION_FULL_LABELS: Record<string, string> = {
  "5s": "5 giây (Đơn)",
  "6s": "6 giây (Đơn)",
  "8s": "8 giây (Đơn)",
  "10s": "10 giây (Đơn)",
  "15s": "15 giây (🔗 Tự ghép)",
  "20s": "20 giây (🔗 Tự ghép)",
  "30s": "30 giây (🔗 Tự ghép)",
  "40s": "40 giây (🔗 Tự ghép)",
  "45s": "45 giây (🔗 Tự ghép)",
  "50s": "50 giây (🔗 Tự ghép)",
  "60s": "1 phút / 60s (🔗 Tự ghép)",
  "90s": "1.5 phút / 90s (🔗 Tự ghép)",
  "120s": "2 phút (🔗 Tự ghép)",
  "180s": "3 phút (🔗 Tự ghép)",
  "240s": "4 phút (🔗 Tự ghép)",
  "300s": "5 phút (🔗 Tự ghép)",
  "360s": "6 phút (🔗 Tự ghép)",
  "420s": "7 phút (🔗 Tự ghép)",
  "480s": "8 phút (🔗 Tự ghép)",
  "540s": "9 phút (🔗 Tự ghép)",
  "600s": "10 phút (🔗 Tự ghép)",
  "720s": "12 phút (🔗 Tự ghép)",
  "900s": "15 phút (🔗 Tự ghép)",
  "1200s": "20 phút (🔗 Tự ghép)",
  "1500s": "25 phút (🔗 Tự ghép)",
  "1800s": "30 phút — Tối đa (🔗 Tự ghép)",
};

export const VOICE_OPTIONS = [
  { value: "female_young", label: "👩 Nữ Tiếng Việt trẻ trung", shortLabel: "👩 Nữ VN" },
  { value: "male_young", label: "👨 Nam Tiếng Việt trầm ấm", shortLabel: "👨 Nam VN" },
  { value: "female_north", label: "👩 Nữ Tiếng Việt miền Bắc", shortLabel: "👩 Bắc" },
  { value: "female_south", label: "👩 Nữ Tiếng Việt miền Nam", shortLabel: "👩 Nam" },
  { value: "female_story", label: "👩 Nữ kể chuyện Điện ảnh", shortLabel: "👩 Kể chuyện" },
  { value: "male_north", label: "👨 Nam Tiếng Việt miền Bắc", shortLabel: "👨 Bắc" },
  { value: "male_south", label: "👨 Nam Tiếng Việt miền Nam", shortLabel: "👨 Nam" },
  { value: "male_epic", label: "👨 Nam thuyết minh Phim", shortLabel: "👨 Phim" },
  { value: "child_cute", label: "🧒 Giọng Thiếu nhi / Hoạt hình 3D", shortLabel: "🧒 Thiếu nhi" },
  { value: "elder_warm", label: "🧓 Giọng Người lớn tuổi trầm ấm", shortLabel: "🧓 Lớn tuổi" },
  { value: "en_female", label: "🇺🇸 Nữ Tiếng Anh (English)", shortLabel: "🇺🇸 Nữ EN" },
  { value: "en_male", label: "🇺🇸 Nam Tiếng Anh (English)", shortLabel: "🇺🇸 Nam EN" },
  { value: "en_auto", label: "🇺🇸 Tiếng Anh (Tự theo NV)", shortLabel: "🇺🇸 EN Auto" },
  { value: "clone_original", label: "🔄 Giống 100% Giọng Video Clone", shortLabel: "🔄 Clone" },
  { value: "auto", label: "🎙️ Tiếng Việt (Tự theo NV)", shortLabel: "🎙️ Auto" },
  { value: "mute", label: "🔇 Không lời thoại", shortLabel: "🔇 Tắt" },
];

export const CLONE_VOICE_OPTIONS = [
  { value: "clone_original", label: "🔄 Giọng giống Clone" },
  { value: "female_young", label: "👩 Nữ Tiếng Việt" },
  { value: "male_young", label: "👨 Nam Tiếng Việt" },
  { value: "female_north", label: "👩 Nữ miền Bắc" },
  { value: "female_south", label: "👩 Nữ miền Nam" },
  { value: "male_north", label: "👨 Nam miền Bắc" },
  { value: "male_south", label: "👨 Nam miền Nam" },
  { value: "en_female", label: "🇺🇸 Nữ Tiếng Anh (EN)" },
  { value: "en_male", label: "🇺🇸 Nam Tiếng Anh (EN)" },
  { value: "en_auto", label: "🇺🇸 Tiếng Anh (Tự động)" },
  { value: "auto", label: "🎙️ Tiếng Việt (Tự động)" },
  { value: "mute", label: "🔇 Không lời thoại" },
];

export const QUALITY_OPTIONS = ["1K", "2K", "4K"];

export const VOICE_SPEED_OPTIONS = [
  { value: "0.75", label: "0.75x · Chậm sâu lắng" },
  { value: "0.85", label: "0.85x · Chậm ấm áp" },
  { value: "0.90", label: "0.90x · Thư thả" },
  { value: "0.95", label: "0.95x · Dịu nhẹ" },
  { value: "1.00", label: "1.00x · Chuẩn người thật" },
  { value: "1.05", label: "1.05x · Mượt tự nhiên" },
  { value: "1.10", label: "1.10x · Nhanh vừa (Review)" },
  { value: "1.15", label: "1.15x · Cuốn hút" },
  { value: "1.20", label: "1.20x · Nhanh TikTok" },
  { value: "1.30", label: "1.30x · Nhanh sôi động" },
  { value: "1.40", label: "1.40x · Tốc độ cao" },
  { value: "1.50", label: "1.50x · Cực nhanh" },
];

export const SUBTITLE_FONT_OPTIONS = [
  { value: "Montserrat", label: "🎬 CapCut Montserrat Đậm (Hiện Đại)" },
  { value: "Be Vietnam Pro", label: "✨ CapCut Be Vietnam Pro (Sắc Nét)" },
  { value: "Baloo 2", label: "🔥 CapCut Baloo Tròn Đậm (Vlog / Review)" },
  { value: "Oswald", label: "⚡ CapCut Oswald Cao Gọn (TikTok / Shorts)" },
  { value: "Nunito", label: "💬 CapCut Nunito Mềm Đậm (Kể Chuyện)" },
  { value: "Plus Jakarta Sans", label: "💎 CapCut Jakarta Sang Trọng (TVC)" },
  { value: "Playfair Display", label: "🎞️ CapCut Playfair Điện Ảnh (Phim)" },
  { value: "Mali", label: "✍️ CapCut Mali Viết Tay (Sáng Tạo)" },
];

export const SUBTITLE_STYLE_OPTIONS = [
  { value: "capcut_white", label: "⚪ Trắng Viền Đen Đậm (CapCut)" },
  { value: "capcut_yellow", label: "🟡 Vàng Nghệ Viền Đen (Viral)" },
  { value: "capcut_box_dark", label: "⬛ Hộp Đen Chữ Trắng (Vlog)" },
  { value: "capcut_box_yellow", label: "🟨 Hộp Vàng Chữ Đen (Trend)" },
  { value: "capcut_cyan", label: "🩵 Xanh Cyan Viền Đen" },
  { value: "capcut_pink", label: "🩷 Hồng Phấn Viền Đen" },
];

export function uid(prefix = "row"): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export function formatDurationBadgeLabel(d: string): string {
  const sec = parseInt(String(d || "30s"), 10) || 30;
  if (sec >= 60) {
    const mins = sec / 60;
    return Number.isInteger(mins) ? `${mins}p` : `${mins.toFixed(1)}p`;
  }
  return `${sec}s`;
}

export function snapClientDuration(rawSec: number): string {
  const sec = Math.max(5, Math.min(1800, Math.round(Number(rawSec) || 30)));
  const nums = DURATION_OPTIONS.map((d) => parseInt(d, 10));
  let best = nums[0];
  let bestDiff = Math.abs(sec - best);
  for (const n of nums) {
    const diff = Math.abs(sec - n);
    if (diff < bestDiff) {
      best = n;
      bestDiff = diff;
    }
  }
  return `${best}s`;
}

export function normalizeVoiceSpeed(val: unknown, fallback = 1.0): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0.75, Math.min(1.5, Math.round(n * 100) / 100));
}

export function formatCleanClientError(raw: unknown): string {
  return String(raw || "")
    .replace(/\s+/g, " ")
    .replace(/^Error:\s*/i, "")
    .trim();
}

export function parsePromptLinesFromText(raw: string): string[] {
  return String(raw || "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !/^#/.test(l));
}

export function parseUrlsFromText(raw: string): string[] {
  const lines = String(raw || "")
    .split(/[\r\n]+/)
    .map((l) => l.trim())
    .filter(Boolean);
  const urls: string[] = [];
  const seen = new Set<string>();
  for (const line of lines) {
    const matches = line.match(/https?:\/\/[^\s"'<>]+/gi) || [];
    for (const m of matches) {
      const clean = m.replace(/[),.;]+$/, "").trim();
      if (clean && !seen.has(clean)) {
        seen.add(clean);
        urls.push(clean);
      }
    }
  }
  return urls;
}

export async function fileToImageRef(file: File, role = "product"): Promise<ImageRefItem> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Không đọc được file ảnh"));
    reader.readAsDataURL(file);
  });
  const m = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  const mime = m ? m[1] : file.type || "image/png";
  const b64 = m ? m[2] : "";
  return {
    id: uid("img"),
    name: file.name || `${role}.png`,
    mime,
    b64,
    dataUrl,
    role,
  };
}

export async function readTextFile(file: File): Promise<string> {
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Không đọc được file văn bản"));
    reader.readAsText(file, "utf-8");
  });
}

export function rehydrateImageRefObj(item: unknown): ImageRefItem | null {
  if (!item || typeof item !== "object") return null;
  const obj = item as Partial<ImageRefItem>;
  const mime = obj.mime || "image/png";
  let b64 = String(obj.b64 || "");
  let dataUrl = String(obj.dataUrl || "");
  if (!b64 && dataUrl.startsWith("data:")) {
    const idx = dataUrl.indexOf("base64,");
    if (idx >= 0) b64 = dataUrl.slice(idx + 7);
  }
  if (!dataUrl && b64) {
    dataUrl = `data:${mime};base64,${b64}`;
  }
  if (!dataUrl && !b64) return null;
  return {
    id: obj.id || uid("img"),
    name: obj.name || "image.png",
    mime,
    b64,
    dataUrl,
    sourceUrl: obj.sourceUrl,
    role: obj.role,
    timeSec: obj.timeSec,
    isAutoCloneFrame: obj.isAutoCloneFrame,
    linkedFilename: obj.linkedFilename,
  };
}

export function rehydrateImageRefList(arr: unknown): ImageRefItem[] {
  if (!Array.isArray(arr)) return [];
  const out: ImageRefItem[] = [];
  for (const it of arr) {
    const r = rehydrateImageRefObj(it);
    if (r) out.push(r);
  }
  return out;
}

export function slimImageRefObjForSave(
  item: ImageRefItem | null | undefined,
  isCompletedRow = false
): ImageRefItem | null {
  if (!item) return null;
  if (isCompletedRow) {
    return {
      id: item.id,
      name: item.name,
      mime: item.mime,
      b64: "",
      dataUrl: item.dataUrl && item.dataUrl.length < 40000 ? item.dataUrl : "",
      role: item.role,
      sourceUrl: item.sourceUrl,
    };
  }
  return {
    id: item.id,
    name: item.name,
    mime: item.mime,
    b64: item.b64,
    dataUrl: "",
    role: item.role,
    sourceUrl: item.sourceUrl,
    timeSec: item.timeSec,
  };
}

export function slimImageRefListForSave(
  arr: ImageRefItem[] | undefined,
  limit = 6,
  isCompletedRow = false
): ImageRefItem[] {
  if (!Array.isArray(arr)) return [];
  return arr
    .slice(0, limit)
    .map((it) => slimImageRefObjForSave(it, isCompletedRow))
    .filter((x): x is ImageRefItem => Boolean(x));
}

export function buildSlimBatchRowsForDisk(rows: BatchRow[]): Record<string, unknown>[] {
  return rows.map((r) => {
    const hasFinishedMedia = Boolean(r && r.mediaUrl);
    const nextStatus =
      r.status === "running" ? (hasFinishedMedia ? "done" : "idle") : r.status;
    const isCompleted = nextStatus === "done" && hasFinishedMedia;
    const slimChars = slimImageRefListForSave(r.characterImages, 6, isCompleted);
    const slimBgs = slimImageRefListForSave(r.backgroundImages, 4, isCompleted);
    const slimProds = slimImageRefListForSave(r.productImages, 4, isCompleted);
    const copy: Record<string, unknown> = {
      ...r,
      status: nextStatus,
      progressPct: nextStatus === "done" ? 100 : 0,
      progressText: nextStatus === "done" ? r.progressText || "Hoàn tất 100%" : "",
      characterImages: slimChars,
      characterImage: slimChars[0] || slimImageRefObjForSave(r.characterImage, isCompleted) || null,
      backgroundImages: slimBgs,
      backgroundImage: slimBgs[0] || slimImageRefObjForSave(r.backgroundImage, isCompleted) || null,
      productImages: slimProds,
      productImage: slimProds[0] || slimImageRefObjForSave(r.productImage, isCompleted) || null,
      referenceImage: slimImageRefObjForSave(r.referenceImage, isCompleted) || null,
    };
    if (isCompleted) {
      copy.cloneSourceFrames = [];
      delete copy._explicitReset;
    } else if (Array.isArray(r.cloneSourceFrames)) {
      copy.cloneSourceFrames = slimImageRefListForSave(r.cloneSourceFrames, 8, false);
    }
    delete copy._isCloning;
    delete copy._queuedForClone;
    delete copy._cancelled;
    delete copy._batchResetToken;
    delete copy._runStartedAt;
    delete copy._preserveCloneTimer;
    delete copy._batchSize;
    return copy;
  });
}

export function buildVideoPosterUrl(rawUrl: string): string {
  const raw = String(rawUrl || "").trim();
  if (!raw) return "";
  const noHash = raw.split("#")[0];
  const qIdx = noHash.indexOf("?");
  const basePath = qIdx >= 0 ? noHash.slice(0, qIdx) : noHash;
  const querySuffix = qIdx >= 0 ? noHash.slice(qIdx) : "";
  const marker = "/v1/media/";
  const mIdx = basePath.indexOf(marker);
  if (mIdx >= 0) {
    return `${basePath.slice(0, mIdx)}/v1/media-thumb/${basePath.slice(mIdx + marker.length)}${querySuffix}`;
  }
  return "";
}

export function formatSeqOrderNum(num: number, totalCount = 0): string {
  const n = Math.max(0, Math.floor(Number(num) || 0));
  const width = Math.max(2, String(Math.max(n, Number(totalCount) || 0)).length);
  return String(n).padStart(width, "0");
}

function sanitizeViFilenamePart(raw = "", maxLen = 64): string {
  let s = String(raw || "")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/[<>:"/\\|?*\x00-\x1f]+/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^[.\-–—_,\s]+|[.\-–—_,\s]+$/g, "")
    .trim();
  if (!s) return "";
  if (s.length > maxLen) {
    const sliced = s.slice(0, maxLen);
    const sp = sliced.lastIndexOf(" ");
    s = (sp >= Math.floor(maxLen * 0.55) ? sliced.slice(0, sp) : sliced)
      .replace(/[.\-–—_,\s]+$/g, "")
      .trim();
  }
  return s;
}

function isTechNoiseName(raw = ""): boolean {
  const s = String(raw || "").trim();
  if (!s) return true;
  if (/^(?:none|null|undefined|muse_media|video|image|img|vid|char|bg|product|sample|-+)$/i.test(s)) return true;
  if (/^(?:img|vid|dsc|pxl|screenshot|photo|image|video|clone_src|clone_frame|film_consistent)[_-]?\d[\w-]*$/i.test(s)) return true;
  if (/^[0-9a-f]{10,}$/i.test(s) || /^\d{9,}$/.test(s)) return true;
  return false;
}

export function extractCleanClientVietnameseTitle(opts: {
  outputTitle?: string;
  productTitle?: string;
  prompt?: string;
  expect?: string;
  sourceView?: string;
  cloneMode?: string;
}): string {
  const cleanOne = (val = "") => {
    const txt = String(val || "")
      .replace(/\.(?:mp4|webm|mov|png|jpe?g|webp|gif)$/i, "")
      .replace(/https?:\/\/\S+/gi, " ")
      .replace(/\[\[?[^\]]{2,120}\]?\]/g, " ")
      .replace(/^\s*Video\s+Sản\s+Phẩm\s*[-:–—]?\s*/i, " ")
      .replace(/\bVideo\s+Sản\s+Phẩm\s*[-:–—]\s*/gi, " ")
      .replace(/\bVideo\s+Sao\s+Chép\b/gi, " ")
      .replace(/\bClone(?:\s+Pro\s+Max|\s+1[-:]1)?(?:\s*#?\d+)?\b/gi, " ")
      .replace(/\b\d+\s*-\s*\d+\s*s\s*:\s*/gi, " ")
      .replace(/⏳\s*Đang tải ngầm[^.\n]*/gi, " ");
    const firstLine =
      txt
        .split(/[\r\n]+/)
        .map((l) => l.trim())
        .find((l) => l.length >= 3) || txt;
    const firstClause = firstLine.split(/[.!?;|•]+/)[0] || firstLine;
    return sanitizeViFilenamePart(firstClause, 60);
  };

  const p1 = cleanOne(opts.productTitle);
  if (p1 && !isTechNoiseName(p1)) return p1;
  const p2 = cleanOne(opts.outputTitle);
  if (p2 && !isTechNoiseName(p2)) return p2;
  const p3 = cleanOne(opts.prompt);
  if (p3 && !isTechNoiseName(p3) && !/^Tạo video giới thiệu sản phẩm tự nhiên/i.test(p3)) {
    return p3;
  }
  if (opts.sourceView === "consistent") return "Cảnh Phim Đồng Nhất";
  if (opts.expect === "image" || opts.sourceView === "images") return "Ảnh Tạo Tự Động";
  return "Video Hoàn Chỉnh";
}

export function buildOrderedVietnameseExportName(opts: {
  filename?: string;
  orderIndex?: number;
  totalCount?: number;
  expect?: string;
  sourceView?: string;
  cloneMode?: string;
  productTitle?: string;
  outputTitle?: string;
  prompt?: string;
}): string {
  const rawPath = String(opts.filename || "").replace(/\\/g, "/").trim();
  const rawName = rawPath.includes("/") ? rawPath.split("/").pop() || rawPath : rawPath;
  const extMatch = rawName.match(/\.(mp4|webm|mov|png|jpe?g|webp)$/i);
  const ext = extMatch ? `.${extMatch[1].toLowerCase()}` : opts.expect === "image" ? ".png" : ".mp4";
  const seqStr = formatSeqOrderNum(opts.orderIndex || 1, opts.totalCount || 0);

  const rawBase = rawName.replace(/\.(?:mp4|webm|mov|png|jpe?g|webp)$/i, "");
  const alreadyNumbered = rawBase.match(/^(\d{1,4})\s*-\s*(.+)$/);
  if (alreadyNumbered) {
    const rest = sanitizeViFilenamePart(alreadyNumbered[2], 96);
    if (rest) return `${seqStr} - ${rest}${ext}`;
  }

  const viTitle = extractCleanClientVietnameseTitle(opts);
  const genericSet = new Set(["Cảnh Phim Đồng Nhất", "Ảnh Tạo Tự Động", "Video Hoàn Chỉnh"]);
  if (!viTitle || genericSet.has(viTitle)) {
    return `${seqStr} - Video Đã Tạo ${seqStr}${ext}`;
  }
  return `${seqStr} - ${viTitle}${ext}`;
}

export function buildClientRunFolderTag(customName = "", fallbackPrefix = "Đợt Chạy Video"): string {
  const clean = sanitizeViFilenamePart(customName, 64);
  if (clean) return clean;
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  return `${fallbackPrefix} ${hh}h${mm}`;
}

export function buildCompactRunningBadgeParts(row: BatchRow): {
  pct: number;
  shortText: string;
  fullTitle: string;
} {
  const pct = Math.max(4, Math.min(99, Math.round(Number(row.progressPct) || 8)));
  const elapsedSec = row._runStartedAt
    ? Math.max(0, Math.floor((Date.now() - row._runStartedAt) / 1000))
    : 0;
  const timeTag =
    elapsedSec >= 60
      ? `${Math.floor(elapsedSec / 60)}p${String(elapsedSec % 60).padStart(2, "0")}s`
      : elapsedSec > 0
      ? `${elapsedSec}s`
      : "";
  const fullText = row.progressText || "Đang tạo Video...";
  const shortText = `⚡ ${pct}%${timeTag ? ` · ${timeTag}` : ""}`;
  return {
    pct,
    shortText,
    fullTitle: `${fullText} (${pct}%${timeTag ? ` · ${timeTag}` : ""})`,
  };
}
