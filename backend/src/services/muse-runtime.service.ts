import fs from "fs";
import path from "path";
import { app, BrowserWindow, shell } from "electron";
import { StudioRequestPayload, StudioResponsePayload } from "../types/account";
import { getEnvConfig } from "./env";

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { MuseServer } = require("./core/server");
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { resolveSafeMediaPath } = require("./core/media-naming");

interface MuseServerInstance {
  start: () => Promise<string>;
  stop: () => Promise<void>;
  store?: {
    mediaDir?: string;
    saveBatchRows?: (rows: unknown[]) => void;
    saveImageRows?: (rows: unknown[]) => void;
    saveConsistentStudioState?: (state: Record<string, unknown>) => void;
  };
  engine?: {
    closeBrowser?: () => Promise<void>;
    stopSmartCheck?: () => void;
    stopInviteBuff?: () => void;
    stopBulkAutoLogin?: () => void;
    stopMuseTraining?: () => void;
    cancelAllGenerations?: () => void;
    proxyManager?: { stopAll?: () => Promise<void> | void };
    freeProxyPool?: { stopCheck?: () => void; stopXray?: () => Promise<void> | void };
  };
  tiktokBuilder?: {
    stopDaemon?: () => void;
    cancelExecution?: () => void;
    closeBrowsers?: () => Promise<void>;
  };
}

export class MuseRuntimeService {
  private readonly rootDir: string;
  private readonly dataDir: string;
  private readonly getMainWindow: () => BrowserWindow | null;
  private museServer: MuseServerInstance | null = null;
  private baseUrl = "";
  private startingPromise: Promise<string> | null = null;

  constructor(options: {
    rootDir: string;
    dataDir: string;
    getMainWindow: () => BrowserWindow | null;
  }) {
    this.rootDir = options.rootDir;
    this.dataDir = options.dataDir;
    this.getMainWindow = options.getMainWindow;
  }

  getBaseUrl(): string {
    return this.baseUrl;
  }

  async ensureStarted(): Promise<string> {
    if (this.baseUrl && this.museServer) return this.baseUrl;
    if (this.startingPromise) return this.startingPromise;

    this.startingPromise = (async () => {
      const env = getEnvConfig();
      const server: MuseServerInstance = new MuseServer({
        rootDir: this.rootDir,
        dataDir: this.dataDir,
        host: "127.0.0.1",
        port: env.localApiPort,
        onHandoverQuit: () => {
          setTimeout(() => app.quit(), 150);
        },
        clearElectronCacheFn: async () => {
          const win = this.getMainWindow();
          if (win && !win.isDestroyed()) {
            await win.webContents.session.clearCache().catch(() => {});
            await win.webContents.session
              .clearStorageData({ storages: ["shadercache", "cachestorage"] })
              .catch(() => {});
          }
        },
      });
      this.museServer = server;
      this.baseUrl = await server.start();
      return this.baseUrl;
    })();

    try {
      return await this.startingPromise;
    } finally {
      this.startingPromise = null;
    }
  }

  async request<T = unknown>(payload: StudioRequestPayload): Promise<StudioResponsePayload<T>> {
    const baseUrl = await this.ensureStarted();
    const method = String(payload.method || "GET").toUpperCase();
    const rawPath = String(payload.path || "/").startsWith("/")
      ? String(payload.path)
      : `/${payload.path}`;

    const url = new URL(`${baseUrl}${rawPath}`);
    if (payload.query && typeof payload.query === "object") {
      for (const [k, v] of Object.entries(payload.query)) {
        if (v !== undefined && v !== null) {
          url.searchParams.set(k, String(v));
        }
      }
    }

    const headers: Record<string, string> = {
      Accept: "application/json",
    };
    let bodyStr: string | undefined;
    if (payload.body !== undefined && method !== "GET" && method !== "HEAD") {
      headers["Content-Type"] = "application/json";
      bodyStr = JSON.stringify(payload.body);
    }

    try {
      const res = await fetch(url.toString(), {
        method,
        headers,
        body: bodyStr,
      });

      const contentType = res.headers.get("content-type") || "";
      let parsed: unknown = null;
      if (contentType.includes("application/json")) {
        parsed = await res.json().catch(() => null);
      } else {
        const text = await res.text().catch(() => "");
        try {
          parsed = text ? JSON.parse(text) : null;
        } catch {
          parsed = text;
        }
      }

      if (!res.ok) {
        let errMsg = `HTTP ${res.status}`;
        if (parsed && typeof parsed === "object") {
          const obj = parsed as { error?: unknown; message?: unknown };
          if (obj.error) errMsg = String(obj.error);
          else if (obj.message) errMsg = String(obj.message);
        }
        return {
          ok: false,
          status: res.status,
          data: parsed as T,
          error: errMsg,
        };
      }

      return {
        ok: true,
        status: res.status,
        data: parsed as T,
      };
    } catch (err) {
      return {
        ok: false,
        status: 0,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  async openMediaFolder(subFolder = ""): Promise<{ ok: boolean; path?: string }> {
    await this.ensureStarted();
    const mediaDir = this.museServer?.store?.mediaDir;
    if (!mediaDir) return { ok: false };

    const rootDir = path.resolve(mediaDir);
    let targetDir = rootDir;
    const cleanSub = String(subFolder || "")
      .replace(/\\/g, "/")
      .split("/")
      .map((s) => s.trim())
      .filter((s) => s && s !== "." && s !== "..");
    if (cleanSub.length > 0) {
      const cand = path.resolve(rootDir, ...cleanSub);
      if (cand.startsWith(rootDir + path.sep) && fs.existsSync(cand)) {
        targetDir = cand;
      }
    }
    await shell.openPath(targetDir);
    return { ok: true, path: targetDir };
  }

  async exportMediaFiles(options: {
    files?: Array<string | { filename?: string; exportName?: string }>;
    filenames?: string[];
    targetDir?: string;
  }): Promise<{ ok: boolean; copied?: number; exportedNames?: string[]; error?: string }> {
    await this.ensureStarted();
    const mediaDir = this.museServer?.store?.mediaDir;
    const targetDir = String(options?.targetDir || "").trim();
    if (!mediaDir || !targetDir) {
      return { ok: false, error: "Thiếu thư mục đích." };
    }

    fs.mkdirSync(targetDir, { recursive: true });
    const normalizedList =
      Array.isArray(options.files) && options.files.length
        ? options.files
        : Array.isArray(options.filenames)
          ? options.filenames.map((fn) => ({ filename: fn, exportName: fn }))
          : [];

    let copied = 0;
    const usedDestNames = new Set<string>();
    const exportedNames: string[] = [];

    for (const entry of normalizedList) {
      const rawEntryName = String(typeof entry === "string" ? entry : entry?.filename || "").trim();
      if (!rawEntryName) continue;

      const resolved = resolveSafeMediaPath(mediaDir, rawEntryName);
      const src = resolved ? resolved.fullPath : path.join(mediaDir, path.basename(rawEntryName));
      if (!fs.existsSync(src)) continue;

      const srcName = resolved ? resolved.basename : path.basename(rawEntryName);
      const rawExport =
        String((typeof entry === "object" && entry?.exportName) || srcName)
          .replace(/[\r\n\t]+/g, " ")
          .replace(/[<>:"/\\|?*\x00-\x1f]/g, "-")
          .replace(/\s+/g, " ")
          .replace(/^[.\s]+|[.\s]+$/g, "")
          .trim() || srcName;

      const parsedDest = path.parse(rawExport);
      const ext = parsedDest.ext || path.extname(srcName) || ".mp4";
      const base = (parsedDest.name || path.parse(srcName).name).slice(0, 140).trim();
      let finalDestName = `${base}${ext}`;
      let dupIdx = 2;
      while (usedDestNames.has(finalDestName.toLowerCase())) {
        finalDestName = `${base} (${dupIdx})${ext}`;
        dupIdx += 1;
      }
      usedDestNames.add(finalDestName.toLowerCase());
      exportedNames.push(finalDestName);
      fs.copyFileSync(src, path.join(targetDir, finalDestName));
      copied += 1;
    }

    await shell.openPath(targetDir);
    return { ok: true, copied, exportedNames };
  }

  flushStateSync(payload: {
    batchRows?: unknown[];
    imageRows?: unknown[];
    consistentStudio?: Record<string, unknown>;
  }): boolean {
    try {
      const store = this.museServer?.store;
      if (!store) return false;
      if (Array.isArray(payload?.batchRows) && store.saveBatchRows) {
        store.saveBatchRows(payload.batchRows);
      }
      if (Array.isArray(payload?.imageRows) && store.saveImageRows) {
        store.saveImageRows(payload.imageRows);
      }
      if (
        payload?.consistentStudio &&
        typeof payload.consistentStudio === "object" &&
        store.saveConsistentStudioState
      ) {
        store.saveConsistentStudioState(payload.consistentStudio);
      }
      return true;
    } catch {
      return false;
    }
  }

  async forceStopAllWorkers(): Promise<void> {
    if (!this.museServer) return;
    const engine = this.museServer.engine;
    const tiktok = this.museServer.tiktokBuilder;

    try {
      engine?.cancelAllGenerations?.();
      engine?.stopSmartCheck?.();
      engine?.stopInviteBuff?.();
      engine?.stopBulkAutoLogin?.();
      engine?.stopMuseTraining?.();
      engine?.freeProxyPool?.stopCheck?.();
    } catch {
      // ignore
    }

    try {
      tiktok?.stopDaemon?.();
      tiktok?.cancelExecution?.();
      await tiktok?.closeBrowsers?.();
    } catch {
      // ignore
    }

    try {
      await engine?.closeBrowser?.();
    } catch {
      // ignore
    }

    try {
      await engine?.proxyManager?.stopAll?.();
      await engine?.freeProxyPool?.stopXray?.();
    } catch {
      // ignore
    }
  }

  async stop(): Promise<void> {
    await this.forceStopAllWorkers();
    if (this.museServer) {
      try {
        await this.museServer.stop();
      } catch {
        // ignore
      }
      this.museServer = null;
      this.baseUrl = "";
    }
  }
}
