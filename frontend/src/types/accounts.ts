export interface AccountProxyInfo {
  ok?: boolean;
  ip?: string;
  country?: string;
  countryCode?: string;
  flag?: string;
  isp?: string;
  latencyMs?: number;
  error?: string;
}

export interface AccountPoolAssignedProxy {
  addr?: string;
  displayAddr?: string;
  country?: string;
  flag?: string;
  proxyUrl?: string;
}

export interface AccountQuotaInfo {
  video_limited?: boolean;
  can_create_video?: boolean;
  reset_at_ts?: number;
  reset_display_vi?: string;
  real_videos_created?: number;
  estimated_videos_10s_left?: number;
  videos_10s_display_vi?: string;
  weekly_used_percent?: string | number;
  used_percent?: string | number;
  weekly_used_pct?: number;
  bonus_tokens_left?: string;
  bonus_used_pct?: number;
  max_video_turns?: number;
}

export interface AccountInviteInfo {
  code?: string;
  use_count?: number;
  uses_remaining?: number;
  max_uses?: number;
  has_redeemed_invite_code?: boolean;
  redeemed_code?: string;
  redeem_window_expired?: boolean;
  buff_received_count?: number;
  buffed_peers_count?: number;
}

export interface MuseAccountItem {
  id: string;
  name?: string;
  label?: string;
  email?: string;
  status?: string;
  enabled?: boolean;
  confirmed_dead?: boolean;
  has_warning?: boolean;
  fail_count?: number;
  use_count?: number;
  last_error?: string;
  lastError?: string;
  error_category?: string;
  video_limited?: boolean;
  videoLimited?: boolean;
  can_create_video?: boolean;
  video_reset_at?: number;
  video_reset_display?: string;
  real_videos_created?: number;
  tool_videos_created?: number;
  vm_videos_counted?: number;
  muse_trained?: boolean;
  auto_repairing?: boolean;
  has_saved_login?: boolean;
  check_latency_ms?: number;
  cdp_port?: number;
  cookie_count?: number;
  proxy?: string;
  proxy_display?: string;
  proxy_info?: AccountProxyInfo | null;
  manual_direct?: boolean;
  using_free_pool?: boolean;
  using_global_proxy?: boolean;
  pool_assigned_proxy?: AccountPoolAssignedProxy | null;
  quota?: AccountQuotaInfo | null;
  invite_info?: AccountInviteInfo | null;
}

export interface FreeProxyCheckJob {
  running?: boolean;
  checked?: number;
  totalTarget?: number;
  liveFound?: number;
  deadFound?: number;
  finishedAt?: number;
}

export interface FreeProxyPoolStats {
  total?: number;
  usTotal?: number;
  caTotal?: number;
  mxTotal?: number;
  sgTotal?: number;
  liveCount?: number;
  dieCount?: number;
  useFreeProxyPool?: boolean;
  freeProxyCountries?: string;
  checkJob?: FreeProxyCheckJob;
}

export interface FreeProxyItem {
  addr: string;
  displayAddr?: string;
  proxyUrl: string;
  country: string;
  flag?: string;
  city?: string;
  isp?: string;
  protocols?: string[];
  activeScheme?: string;
  status?: "live" | "die" | "untested" | string;
  isEncryptedTunnel?: boolean;
  isDatacenter?: boolean;
  repoAlive?: boolean;
  latencyMs?: number;
  repoLatencyMs?: number;
  lastError?: string;
}

export interface MuseApiKeyQuota {
  checked?: boolean;
  remainPct?: number | null;
  invalid?: boolean;
  exhausted?: boolean;
  unlimited?: boolean;
  unit?: string;
  displayRemainingVi?: string;
  displaySubVi?: string;
}

export interface MuseApiKeyItem {
  index?: number;
  masked?: string;
  status?: string;
  videosCreated?: number;
  lastLatencyMs?: number;
  quota?: MuseApiKeyQuota;
}

export interface MuseApiQuotaSummary {
  hasQuotaData?: boolean;
  overallRemainPct?: number | null;
  level?: "ok" | "warn" | "danger" | "idle" | string;
  toolbarPillVi?: string;
  headlineVi?: string;
  sublineVi?: string;
  lastCheckedAt?: number;
}

export interface MuseApiStatus {
  ok?: boolean;
  enabled?: boolean;
  mode?: string;
  baseUrl?: string;
  videoModel?: string;
  imageModel?: string;
  chatModel?: string;
  budgetLimit?: number;
  rawKeys?: string;
  keyCount?: number;
  keys?: MuseApiKeyItem[];
  quotaSummary?: MuseApiQuotaSummary;
  stats?: {
    videosCreated?: number;
    imagesCreated?: number;
    chatsCompleted?: number;
    tokensUsed?: number;
  };
}

export interface SmartCheckItem {
  id: string;
  name?: string;
  state?: string;
}

export interface SmartCheckLimitedSummary {
  id?: string;
  name?: string;
  realVideosCreated?: number;
  resetDisplayVi?: string;
}

export interface SmartCheckStatus {
  running?: boolean;
  total?: number;
  checked?: number;
  usableCount?: number;
  totalRealVideosCounted?: number;
  limitedCount?: number;
  upgradedProxyCount?: number;
  deadClosedCount?: number;
  removedDeadCount?: number;
  limitedSummaries?: SmartCheckLimitedSummary[];
  items?: SmartCheckItem[];
  accounts?: MuseAccountItem[];
  free_proxy_pool?: FreeProxyPoolStats;
}

export interface MuseTrainingItem {
  accountId: string;
  status?: string;
}

export interface MuseTrainingEvent {
  seq: number;
  ts?: number;
  type?: string;
  level?: string;
  message?: string;
}

export interface MuseTrainingStatus {
  running?: boolean;
  jobId?: string;
  progressPct?: number;
  phaseLabel?: string;
  alreadyAllTrained?: boolean;
  message?: string;
  autoTrainAllAccounts?: boolean;
  settings?: {
    autoTrainAllAccounts?: boolean;
    trainConcurrency?: number;
  };
  summary?: {
    vmTrainedCount?: number;
    untrainedLiveCount?: number;
  };
  items?: MuseTrainingItem[];
  events?: MuseTrainingEvent[];
  accounts?: MuseAccountItem[];
}

export interface InviteBuffItem {
  index: number;
  accountId: string;
  accountName: string;
  email?: string;
  ownCode?: string;
  usesRemaining?: number;
  maxUses?: number;
  useCount?: number;
  hasRedeemed?: boolean;
  actuallyBuffed?: boolean;
  redeemedCode?: string;
  redeemWindowExpired?: boolean;
  buffedPeersThisRun?: number;
  status?: string;
  phase?: string;
  stepText?: string;
}

export interface InviteBuffEvent {
  seq: number;
  ts?: number;
  type?: string;
  level?: string;
  message?: string;
}

export interface InviteBuffStatus {
  running?: boolean;
  totalAccounts?: number;
  codesReadyCount?: number;
  buffedSuccessCount?: number;
  tokensBonusBillions?: number;
  actualBuffedAccountsCount?: number;
  waitingZeroUseCount?: number;
  totalPoolBonusBillions?: number;
  progressPct?: number;
  phaseLabel?: string;
  latestEventSeq?: number;
  events?: InviteBuffEvent[];
  items?: InviteBuffItem[];
  accounts?: MuseAccountItem[];
}

export interface BulkAutoLoginItem {
  index: number;
  loginId: string;
  hasTwoFa?: boolean;
  loginMode?: string;
  inboxProvider?: string;
  hasInboxUrl?: boolean;
  inboxUrl?: string;
  proxyLabel?: string;
  assignedProxy?: string;
  cdpPort?: number;
  workerSlot?: number;
  status?: string;
  waitingManual?: boolean;
  stepText?: string;
}

export interface BulkAutoLoginStatus {
  running?: boolean;
  total?: number;
  completed?: number;
  succeeded?: number;
  failed?: number;
  cancelled?: number;
  runningCount?: number;
  activeWorkers?: number;
  waitingManual?: number;
  concurrency?: number;
  items?: BulkAutoLoginItem[];
}

export type AccountFilterMode =
  | "all"
  | "live"
  | "capable"
  | "limited"
  | "die"
  | "trained"
  | "untrained";

export type AccountSearchField = "all" | "proxy" | "note";

export type AccountSortCol =
  | ""
  | "stt"
  | "email"
  | "tokens"
  | "videos"
  | "proxy"
  | "category"
  | "train"
  | "buff"
  | "reset"
  | "state"
  | "note";

export type AccountToggleableCol =
  | "tokens"
  | "videos"
  | "proxy"
  | "train"
  | "buff"
  | "reset"
  | "note";
