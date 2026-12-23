import { contextBridge, ipcRenderer, webFrame } from "electron";
import type {
  AuthSnapshot,
  StudioRequestPayload,
  UpdateProgressPayload,
} from "./types/account";

const api = {
  // Auth & Strapi Core
  getAuthSnapshot: () => ipcRenderer.invoke("auth:get-snapshot"),
  loginGoogle: () => ipcRenderer.invoke("auth:login-google"),
  refreshAuth: () => ipcRenderer.invoke("auth:refresh"),
  logout: () => ipcRenderer.invoke("auth:logout"),
  onAuthUpdated: (callback: (snapshot: AuthSnapshot) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, snapshot: AuthSnapshot) => {
      callback(snapshot);
    };
    ipcRenderer.on("auth:updated", handler);
    return () => ipcRenderer.removeListener("auth:updated", handler);
  },

  // Dynamic Menu & App Notice
  getAppMenus: () => ipcRenderer.invoke("app:get-menus"),
  getAppNotices: () => ipcRenderer.invoke("app:get-notices"),
  copyText: (text: string) => ipcRenderer.invoke("app:copy-text", text),
  quitApp: () => ipcRenderer.invoke("app:quit"),
  openExternal: (url: string) => ipcRenderer.invoke("shell:open-external", url),

  // Auto-Update
  getAppVersion: () => ipcRenderer.invoke("update:get-version"),
  checkAppUpdate: () => ipcRenderer.invoke("update:check"),
  startAppUpdate: (downloadUrl?: string) => ipcRenderer.invoke("update:start", downloadUrl),
  onUpdateProgress: (callback: (progress: UpdateProgressPayload) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, payload: UpdateProgressPayload) => {
      callback(payload);
    };
    ipcRenderer.on("update:progress", handler);
    return () => ipcRenderer.removeListener("update:progress", handler);
  },

  // Local SQLite Settings
  getSettings: (key?: string) => ipcRenderer.invoke("settings:get", key),
  setSetting: (key: string, value: string) => ipcRenderer.invoke("settings:set", key, value),
  saveSettings: (entries: Record<string, string>) => ipcRenderer.invoke("settings:save", entries),

  // Studio Runtime (22 core modules via IPC + Media Stream Base URL)
  getStudioBaseUrl: () => ipcRenderer.invoke("studio:get-base-url"),
  studioRequest: <T = unknown>(payload: StudioRequestPayload) =>
    ipcRenderer.invoke("studio:request", payload) as Promise<{
      ok: boolean;
      status: number;
      data?: T;
      error?: string;
    }>,
  openMediaFolder: (subFolder = "") => ipcRenderer.invoke("studio:open-media-folder", subFolder),
  chooseDownloadFolder: () => ipcRenderer.invoke("studio:choose-download-folder"),
  chooseCustomFolder: (title = "") => ipcRenderer.invoke("studio:choose-custom-folder", title),
  chooseVideoFiles: (title = "") => ipcRenderer.invoke("studio:choose-video-files", title),
  exportMediaFiles: (options: {
    files?: Array<string | { filename?: string; exportName?: string }>;
    filenames?: string[];
    targetDir?: string;
  }) => ipcRenderer.invoke("studio:export-media-files", options),
  flushStateBeforeClose: (payload: {
    batchRows?: unknown[];
    imageRows?: unknown[];
    consistentStudio?: Record<string, unknown>;
  }) => ipcRenderer.sendSync("studio:flush-state-sync", payload),

  // Window Zoom
  setZoomFactor: (factor: number) => {
    const clamped = Math.min(1.5, Math.max(0.6, Number(factor) || 1));
    webFrame.setZoomFactor(clamped);
    return clamped;
  },
  getZoomFactor: () => webFrame.getZoomFactor(),
};

contextBridge.exposeInMainWorld("megaToolApi", api);
