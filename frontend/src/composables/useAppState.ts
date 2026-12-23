import { ref } from "vue";
import type { AppMenuItem } from "../types/api";

export type CanonicalViewKey =
  | "batch"
  | "consistent"
  | "images"
  | "accounts"
  | "skills"
  | "autopost"
  | "tiktok"
  | "chat"
  | "links"
  | "vieneu"
  | "media"
  | "guide"
  | "memory"
  | "tasks"
  | "api";

export const RECOMMENDED_MENU_CODES: Record<CanonicalViewKey, string> = {
  batch: "batch-muse-ai",
  consistent: "consistent-muse-ai",
  images: "image-muse-ai",
  accounts: "accounts-muse-ai",
  skills: "skills-muse-ai",
  autopost: "autopost-muse-ai",
  tiktok: "tiktok-muse-ai",
  chat: "chat-muse-ai",
  links: "links-muse-ai",
  vieneu: "vieneu-muse-ai",
  media: "media-muse-ai",
  guide: "guide-muse-ai",
  memory: "memory-muse-ai",
  tasks: "tasks-muse-ai",
  api: "api-muse-ai",
};

const VIEW_ALIASES: Record<string, CanonicalViewKey> = {
  // Base canonical keys & aliases
  batch: "batch",
  bulk: "batch",
  video_batch: "batch",
  consistent: "consistent",
  consistent_video: "consistent",
  story: "consistent",
  images: "images",
  image: "images",
  image_ai: "images",
  accounts: "accounts",
  account: "accounts",
  muse_accounts: "accounts",
  skills: "skills",
  skill: "skills",
  prompt_library: "skills",
  autopost: "autopost",
  auto_post: "autopost",
  page_autopost: "autopost",
  tiktok: "tiktok",
  tiktok_channel: "tiktok",
  chat: "chat",
  script: "chat",
  links: "links",
  link: "links",
  clone: "links",
  video_clone: "links",
  vieneu: "vieneu",
  voice: "vieneu",
  tts: "vieneu",
  media: "media",
  library: "media",
  guide: "guide",
  docs: "guide",
  memory: "memory",
  ram: "memory",
  tasks: "tasks",
  task: "tasks",
  logs: "tasks",
  api: "api",
  settings: "api",
  setting: "api",
};

const APP_SCOPE_PATTERNS = [
  /_mega_tool_muse$/,
  /^mega_tool_muse_/,
  /_muse_ai$/,
  /^muse_ai_/,
  /_muse$/,
  /^muse_/,
];

export function resolveCanonicalViewKey(menuCode: string): CanonicalViewKey | null {
  const clean = String(menuCode || "")
    .trim()
    .toLowerCase()
    .replace(/[-\s]+/g, "_")
    .replace(/^_+|_+$/g, "");

  if (!clean) return null;
  if (VIEW_ALIASES[clean]) return VIEW_ALIASES[clean];

  // Strip app-scoped suffix/prefix (e.g. batch-muse-ai -> batch, image-muse -> image -> images)
  for (const pattern of APP_SCOPE_PATTERNS) {
    if (pattern.test(clean)) {
      const stripped = clean.replace(pattern, "").replace(/^_+|_+$/g, "");
      if (stripped && VIEW_ALIASES[stripped]) {
        return VIEW_ALIASES[stripped];
      }
    }
  }

  return null;
}

export interface ToastMessage {
  id: number;
  text: string;
  type: "info" | "success" | "error";
}

const dynamicMenus = ref<AppMenuItem[]>([]);
const menusLoaded = ref(false);
const menusLoading = ref(false);
const activeTab = ref<string>("");
const theme = ref<"dark" | "light">(
  (localStorage.getItem("mega_tool_theme") as "dark" | "light") || "dark"
);
const studioBaseUrl = ref<string>("");
const toasts = ref<ToastMessage[]>([]);
const navCounts = ref<Record<string, number>>({});
const welcomeModalOpen = ref(false);

let toastSeq = 1;

function applyTheme(next: "dark" | "light"): void {
  theme.value = next;
  document.documentElement.setAttribute("data-theme", next);
  localStorage.setItem("mega_tool_theme", next);
}

applyTheme(theme.value);

export function useAppState() {
  function pushToast(text: string, type: "info" | "success" | "error" = "info"): void {
    const id = toastSeq++;
    toasts.value.push({ id, text, type });
    setTimeout(() => {
      toasts.value = toasts.value.filter((t) => t.id !== id);
    }, 4200);
  }

  function toggleTheme(): void {
    applyTheme(theme.value === "dark" ? "light" : "dark");
  }

  async function refreshMenus(): Promise<AppMenuItem[]> {
    menusLoading.value = true;
    try {
      const res = await window.megaToolApi.getAppMenus();
      const list = (Array.isArray(res.menus) ? [...res.menus] : []).sort((a, b) => {
        const sa = Number.isFinite(a.sort_order) ? a.sort_order : Number.isFinite(a.sort) ? a.sort : Number.MAX_SAFE_INTEGER;
        const sb = Number.isFinite(b.sort_order) ? b.sort_order : Number.isFinite(b.sort) ? b.sort : Number.MAX_SAFE_INTEGER;
        if (sa !== sb) return sa - sb;
        return String(a.id).localeCompare(String(b.id), undefined, { numeric: true });
      });
      dynamicMenus.value = list;
      menusLoaded.value = true;

      // Kick user out of a tab if permission was revoked
      const stillValid = list.some((m) => m.menu_code === activeTab.value);
      if (!stillValid) {
        activeTab.value = list.length > 0 ? list[0].menu_code : "";
      }
      return list;
    } catch {
      menusLoaded.value = true;
      return dynamicMenus.value;
    } finally {
      menusLoading.value = false;
    }
  }

  async function ensureStudioBaseUrl(): Promise<string> {
    if (studioBaseUrl.value) return studioBaseUrl.value;
    try {
      const res = await window.megaToolApi.getStudioBaseUrl();
      if (res.ok && res.baseUrl) {
        studioBaseUrl.value = res.baseUrl;
      }
    } catch {
      // ignore
    }
    return studioBaseUrl.value;
  }

  function setActiveTab(menuCode: string): void {
    const allowed = dynamicMenus.value.some((m) => m.menu_code === menuCode);
    if (allowed) {
      activeTab.value = menuCode;
    }
  }

  function setNavCount(key: string, count: number): void {
    navCounts.value = { ...navCounts.value, [key]: count };
  }

  return {
    dynamicMenus,
    menusLoaded,
    menusLoading,
    activeTab,
    theme,
    studioBaseUrl,
    toasts,
    navCounts,
    welcomeModalOpen,
    pushToast,
    toggleTheme,
    refreshMenus,
    ensureStudioBaseUrl,
    setActiveTab,
    setNavCount,
    resolveCanonicalViewKey,
  };
}
