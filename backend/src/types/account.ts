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

export interface UpdateProgressPayload {
  phase: string;
  percent: number;
  message: string;
  downloadedBytes?: number;
  totalBytes?: number;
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
