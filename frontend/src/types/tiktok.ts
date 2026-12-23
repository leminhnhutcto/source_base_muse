export type TikTokSubTab = "accounts" | "scheduler" | "realtime";
export type TikTokSchedMode = "golden" | "custom";
export type TikTokAccFilter = "all" | "live" | "posted" | "need_login";
export type TikTokSchedFilter = "all" | "pending" | "running" | "done" | "error";

export interface TikTokProfileStats {
  followerCount?: number;
  followingCount?: number;
  heartCount?: number;
  videoCount?: number;
  totalRecentViews?: number;
  verified?: boolean;
}

export interface TikTokRecentChannelVideo {
  videoId?: string;
  desc?: string;
  playCount?: number;
  diggCount?: number;
  commentCount?: number;
  createTime?: number;
  url?: string;
}

export interface TikTokAccount {
  id: string;
  name?: string;
  handle: string;
  status?: "live" | "need_login" | string;
  authMethod?: "chrome" | "token" | string;
  tokenPreview?: string;
  avatarUrl?: string;
  proxy?: string;
  videoSource?: string;
  isolatedProfileTag?: string;
  profileSlotIndex?: number;
  lastWarning?: string;
  statusNote?: string;
  lastSyncedAt?: number;
  postedTodayCount?: number;
  completedPostCount?: number;
  pendingScheduleCount?: number;
  lastPostTitle?: string;
  channelUrl?: string;
  profileStats?: TikTokProfileStats;
  recentChannelVideos?: TikTokRecentChannelVideo[];
}

export interface TikTokLiveMetrics {
  playCount?: number;
  diggCount?: number;
  commentCount?: number;
}

export interface TikTokScheduleItem {
  id: string;
  accountId: string;
  accountName?: string;
  handle?: string;
  videoTitle?: string;
  videoFilename?: string;
  previewUrl?: string;
  caption?: string;
  scheduledYmd?: string;
  scheduledHm?: string;
  slotLabel?: string;
  isCustomSchedule?: boolean;
  publishMode?: "rolling_auto_daemon" | "immediate_post" | string;
  status?: "pending" | "running" | "posted" | "scheduled_tiktok" | "error" | string;
  resultNote?: string;
  error?: string;
  completedAt?: number;
  liveProgressPct?: number;
  postUrl?: string;
  liveMetrics?: TikTokLiveMetrics | null;
}

export interface TikTokVideoSource {
  id: string;
  label: string;
}

export interface TikTokCatalogVideo {
  fullPath: string;
  relPath?: string;
  filename: string;
  title?: string;
  size?: number;
  mtimeMs?: number;
  previewUrl?: string;
  usedOnAccounts?: Array<{ accountId: string }>;
  isExternal?: boolean;
}

export interface TikTokConfig {
  defaultVideoSource?: string;
  goldenPreset?: string;
  goldenHours?: string[];
  bulkVideosPerAccount?: number;
  postIntervalMinutes?: number;
  maxConcurrency?: number;
  videosPerDay?: number;
  daysAhead?: number;
  bulkScheduleLimit?: number;
  publishMode?: string;
  captionTemplate?: string;
  defaultHashtags?: string;
  autoRefillDaily?: boolean;
  autoScheduleOnSelect?: boolean;
  autoDeletePostedVideo?: boolean;
  showChromeOnUpload?: boolean;
  customFolderPath?: string;
}

export interface TikTokDaemonState {
  running?: boolean;
  busy?: boolean;
  paused?: boolean;
}

export interface TikTokActiveUpload {
  id: string;
  handle: string;
  videoTitle?: string;
  videoFilename?: string;
  progressPct: number;
  elapsedSec: number;
  stepText?: string;
}

export interface TikTokNextUpcoming {
  handle: string;
  videoTitle?: string;
  scheduledYmd?: string;
  scheduledHm?: string;
  countdownSec?: number;
}

export interface TikTokActivityEvent {
  ts?: number;
  handle?: string;
  message?: string;
  level?: "info" | "warn" | "error" | string;
}

export interface TikTokReportSummary {
  totalAccounts?: number;
  liveAccounts?: number;
  chromeAccounts?: number;
  tokenAccounts?: number;
  activeUploadCount?: number;
  postedTodayCount?: number;
  totalCompletedCount?: number;
  pendingQueueCount?: number;
  scheduledOnTikTokCount?: number;
  failedCount?: number;
  successRatePct?: number;
}

export interface TikTokFleetStats {
  totalFollowers?: number;
  totalChannelVideos?: number;
  totalHearts?: number;
  totalViews?: number;
}

export interface TikTokReport {
  summary?: TikTokReportSummary;
  fleetStats?: TikTokFleetStats;
  nextUpcoming?: TikTokNextUpcoming | null;
  activeUploads?: TikTokActiveUpload[];
  postedHistory?: TikTokScheduleItem[];
  activityFeed?: TikTokActivityEvent[];
  paused?: boolean;
  daemonRunning?: boolean;
  workerBusy?: boolean;
}

export interface TikTokStateResponse {
  accounts?: TikTokAccount[];
  schedule?: TikTokScheduleItem[];
  schedules?: TikTokScheduleItem[];
  videoSources?: TikTokVideoSource[];
  goldenPresets?: unknown[];
  config?: TikTokConfig;
  daemon?: TikTokDaemonState;
  report?: TikTokReport | null;
  stats?: Record<string, unknown>;
}

export const GOLDEN_PRESET_MAP: Record<string, [string, string, string, string]> = {
  viral_standard: ["07:30", "11:45", "18:15", "20:45"],
  tiktok_shop_aff: ["08:00", "12:00", "19:30", "21:30"],
  entertainment_film: ["07:00", "12:15", "18:30", "21:45"],
};

export function fmtCompactNum(n: number | string | undefined | null): string {
  const v = Number(n || 0);
  if (!Number.isFinite(v) || v <= 0) return "0";
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  return String(Math.round(v));
}

export function fmtTimeAgoOrClock(tsMs: number | string | undefined | null): string {
  const t = Number(tsMs || 0);
  if (!t) return "Chưa đồng bộ";
  const diffSec = Math.max(0, Math.round((Date.now() - t) / 1000));
  if (diffSec < 60) return "Vừa cập nhật";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} phút trước`;
  const d = new Date(t);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")} ${String(
    d.getDate()
  ).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function fmtCountdown(sec: number | string | undefined | null): string {
  const s = Math.max(0, Number(sec || 0));
  if (s <= 0) return "Đến giờ đăng";
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h > 24) return `còn ${Math.floor(h / 24)} ngày ${h % 24}h`;
  if (h > 0) return `còn ${h}h ${m}p`;
  return `còn ${m}p ${s % 60}s`;
}
