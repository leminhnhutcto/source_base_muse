export type AuthConnectionMode =
  | "BOOTING"
  | "UNAUTHENTICATED"
  | "STARTUP_OFFLINE"
  | "AUTHENTICATED"
  | "RUNTIME_OFFLINE"
  | "REVOKED";

export interface UserSession {
  sub: string;
  email: string;
  name: string;
  avatar?: string;
  app_code: string;
  package_code: string;
  package_name: string;
  expires_at: string | null;
  menus: string[];
  config: Record<string, unknown>;
  hwid: string;
  iat?: number;
  exp?: number;
}

export interface AuthSnapshot {
  mode: AuthConnectionMode;
  session: UserSession | null;
  hwid: string;
  deviceName: string;
  appCode: string;
  strapiUrl: string;
  errorMessage: string | null;
  revokedReason: string | null;
  lastVerifiedAt: string | null;
  bootId: string;
}

export interface AppMenuItem {
  id: number | string;
  documentId?: string;
  name: string;
  menu_code: string;
  type: "Default" | "Custom";
  sort_order: number;
  sort: number;
  icon?: string;
  isNew?: boolean;
  subText?: string;
  package_codes?: string[];
}

export interface AppNoticeLinkItem {
  title: string;
  subtitle?: string;
  url?: string;
  btn_text?: string;
  icon?: string;
}

export interface AppNoticeContent {
  type?: string;
  columns?: number;
  badge?: string;
  subtitle?: string;
  banner_text?: string;
  copy_label?: string;
  copy_value?: string;
  support_label?: string;
  hotline_display?: string;
  hotline_copy?: string;
  zalo_url?: string;
  zalo_btn_text?: string;
  community_btn_text?: string;
  community_url?: string;
  items?: AppNoticeLinkItem[];
  [key: string]: unknown;
}

export interface AppNoticeItem {
  id: number | string;
  title: string;
  position: "header" | "left" | "right" | "footer" | string;
  sort_order: number;
  is_active: boolean;
  image_url?: string | null;
  notice_content?: AppNoticeContent | null;
}

export interface AppVersionLatest {
  id?: number | string;
  documentId?: string;
  version_name?: string;
  version: string;
  link: string;
  desc?: string;
  published_at?: string;
}

export interface AppUpdateCheckResult {
  ok: boolean;
  app_code: string;
  app_name?: string;
  current_version: string;
  has_update: boolean;
  latest: AppVersionLatest | null;
  error?: string;
}

export interface StudioRequestPayload {
  method?: string;
  path: string;
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined>;
}

export interface StudioResponsePayload<T = unknown> {
  ok: boolean;
  status: number;
  data?: T;
  error?: string;
}

export interface MegaToolApi {
  getAuthSnapshot: () => Promise<AuthSnapshot>;
  loginGoogle: () => Promise<{ ok: boolean; snapshot: AuthSnapshot; error?: string }>;
  refreshAuth: () => Promise<{ ok: boolean; snapshot: AuthSnapshot }>;
  logout: () => Promise<{ ok: boolean; snapshot: AuthSnapshot }>;
  onAuthUpdated: (callback: (snapshot: AuthSnapshot) => void) => () => void;

  getAppMenus: () => Promise<{ ok: boolean; menus: AppMenuItem[]; fromCache?: boolean; error?: string }>;
  getAppNotices: () => Promise<{ ok: boolean; notices: AppNoticeItem[]; error?: string }>;
  copyText: (text: string) => Promise<{ ok: boolean }>;
  quitApp: () => Promise<{ ok: boolean }>;
  openExternal: (url: string) => Promise<{ ok: boolean; error?: string }>;

  getAppVersion: () => Promise<{ ok: boolean; version: string }>;
  checkAppUpdate: () => Promise<AppUpdateCheckResult>;
  startAppUpdate: (downloadUrl?: string) => Promise<{ ok: boolean; error?: string }>;

  getSettings: (key?: string) => Promise<{ ok: boolean; value?: string | null; settings?: Record<string, string> }>;
  setSetting: (key: string, value: string) => Promise<{ ok: boolean }>;
  saveSettings: (entries: Record<string, string>) => Promise<{ ok: boolean }>;

  getStudioBaseUrl: () => Promise<{ ok: boolean; baseUrl: string }>;
  studioRequest: <T = unknown>(payload: StudioRequestPayload) => Promise<StudioResponsePayload<T>>;
  openMediaFolder: (subFolder?: string) => Promise<{ ok: boolean; path?: string }>;
  chooseDownloadFolder: () => Promise<{ canceled: boolean; folderPath?: string }>;
  chooseCustomFolder: (title?: string) => Promise<{ canceled: boolean; folderPath?: string }>;
  chooseVideoFiles: (title?: string) => Promise<{
    canceled: boolean;
    files: Array<{ fullPath: string; filename: string; title: string; size: number; mtimeMs: number }>;
  }>;
  exportMediaFiles: (options: {
    files?: Array<string | { filename?: string; exportName?: string }>;
    filenames?: string[];
    targetDir?: string;
  }) => Promise<{ ok: boolean; copied?: number; exportedNames?: string[]; error?: string }>;
  flushStateBeforeClose: (payload: {
    batchRows?: unknown[];
    imageRows?: unknown[];
    consistentStudio?: Record<string, unknown>;
  }) => boolean;

  setZoomFactor: (factor: number) => number;
  getZoomFactor: () => number;
}

declare global {
  interface Window {
    megaToolApi: MegaToolApi;
  }
}
