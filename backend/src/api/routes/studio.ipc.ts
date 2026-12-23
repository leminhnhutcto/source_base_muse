import fs from "fs";
import path from "path";
import { BrowserWindow, dialog, ipcMain } from "electron";
import { AuthService } from "../../services/auth.service";
import { MuseRuntimeService } from "../../services/muse-runtime.service";
import { StudioRequestPayload } from "../../types/account";

const READONLY_SAFE_PATHS = new Set<string>([
  "/admin/status",
  "/admin/logs",
  "/admin/tasks",
  "/admin/settings",
  "/admin/accounts",
  "/admin/batch-rows",
  "/admin/image-rows",
  "/admin/consistent/state",
  "/admin/media",
  "/admin/muse-prompts/library",
  "/admin/consistent/story-studio/catalog",
  "/admin/memory/diagnostics",
  "/admin/vieneu/status",
  "/admin/vieneu/voices",
  "/admin/tiktok-channel/state",
  "/admin/tiktok-channel/report",
  "/admin/tiktok-channel/videos",
  "/admin/free-proxies",
  "/admin/muse-api/status",
  "/admin/subtitles/fonts",
]);

function isReadOnlyRequest(payload: StudioRequestPayload): boolean {
  const method = String(payload.method || "GET").toUpperCase();
  if (method !== "GET" && method !== "HEAD") return false;
  const cleanPath = String(payload.path || "").split("?")[0];
  return (
    READONLY_SAFE_PATHS.has(cleanPath) ||
    cleanPath.startsWith("/admin/generate/job/") ||
    cleanPath.endsWith("/status")
  );
}

export function registerStudioIpcRoutes(deps: {
  auth: AuthService;
  runtime: MuseRuntimeService;
  getMainWindow: () => BrowserWindow | null;
}): void {
  const { auth, runtime, getMainWindow } = deps;

  ipcMain.handle("studio:get-base-url", async () => {
    const baseUrl = await runtime.ensureStarted();
    return { ok: true, baseUrl };
  });

  ipcMain.handle("studio:request", async (_evt, payload: StudioRequestPayload) => {
    try {
      // Two-layer gate: every execution / mutating studio IPC requires active AUTHENTICATED session
      if (!isReadOnlyRequest(payload)) {
        auth.ensureTaskRunnable();
      }
      return await runtime.request(payload);
    } catch (err) {
      return {
        ok: false,
        status: 403,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  });

  ipcMain.handle("studio:open-media-folder", async (_evt, subFolder = "") => {
    return runtime.openMediaFolder(String(subFolder || ""));
  });

  ipcMain.handle("studio:choose-download-folder", async () => {
    const win = getMainWindow();
    const res = await dialog.showOpenDialog(win || undefined as unknown as BrowserWindow, {
      title: "Chọn thư mục lưu video đã tạo",
      properties: ["openDirectory", "createDirectory"],
    });
    if (res.canceled || !res.filePaths.length) return { canceled: true };
    return { canceled: false, folderPath: res.filePaths[0] };
  });

  ipcMain.handle("studio:choose-custom-folder", async (_evt, customTitle = "") => {
    const win = getMainWindow();
    const res = await dialog.showOpenDialog(win || undefined as unknown as BrowserWindow, {
      title: String(customTitle || "Chọn thư mục video"),
      properties: ["openDirectory", "createDirectory"],
    });
    if (res.canceled || !res.filePaths.length) return { canceled: true };
    return { canceled: false, folderPath: res.filePaths[0] };
  });

  ipcMain.handle("studio:choose-video-files", async (_evt, customTitle = "") => {
    const win = getMainWindow();
    const res = await dialog.showOpenDialog(win || undefined as unknown as BrowserWindow, {
      title: String(customTitle || "Chọn file video MP4 / MOV"),
      properties: ["openFile", "multiSelections"],
      filters: [
        { name: "Video MP4 / MOV", extensions: ["mp4", "mov", "m4v", "webm"] },
        { name: "Tất cả file", extensions: ["*"] },
      ],
    });
    if (res.canceled || !res.filePaths.length) return { canceled: true, files: [] };

    const files = [];
    for (const fp of res.filePaths) {
      try {
        const st = fs.statSync(fp);
        files.push({
          fullPath: fp,
          filename: path.basename(fp),
          title: path.parse(fp).name,
          size: st.size,
          mtimeMs: st.mtimeMs || Date.now(),
        });
      } catch {
        // skip unreadable file
      }
    }
    return { canceled: false, files };
  });

  ipcMain.handle(
    "studio:export-media-files",
    async (
      _evt,
      options: {
        files?: Array<string | { filename?: string; exportName?: string }>;
        filenames?: string[];
        targetDir?: string;
      }
    ) => {
      try {
        auth.ensureTaskRunnable();
        return await runtime.exportMediaFiles(options || {});
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : String(err),
        };
      }
    }
  );

  ipcMain.on(
    "studio:flush-state-sync",
    (
      evt,
      payload: {
        batchRows?: unknown[];
        imageRows?: unknown[];
        consistentStudio?: Record<string, unknown>;
      }
    ) => {
      evt.returnValue = runtime.flushStateSync(payload || {});
    }
  );
}
