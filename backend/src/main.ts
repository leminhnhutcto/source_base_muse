import fs from "fs";
import path from "path";
import { app, BrowserWindow, Menu, shell } from "electron";
import { registerAllIpcRoutes } from "./api/ipc-router";
import { AuthService } from "./services/auth.service";
import { DbService } from "./services/db.service";
import { getEnvConfig } from "./services/env";
import { MenuService } from "./services/menu.service";
import { MuseRuntimeService } from "./services/muse-runtime.service";
import { NoticeService } from "./services/notice.service";
import { UpdateService } from "./services/update.service";

app.name = "Mega Tool Muse";
try {
  app.commandLine.appendSwitch("js-flags", "--expose-gc --max-old-space-size=2048");
  app.commandLine.appendSwitch("renderer-process-limit", "4");
} catch {
  // ignore
}

if (process.platform === "win32" && typeof app.setAppUserModelId === "function") {
  app.setAppUserModelId("com.megatool.muse");
}

let mainWindow: BrowserWindow | null = null;
let updaterWindow: BrowserWindow | null = null;
let dbService: DbService | null = null;
let authService: AuthService | null = null;
let runtimeService: MuseRuntimeService | null = null;
let updateService: UpdateService | null = null;

function resolveRootDir(): string {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, "app.asar.unpacked");
  }
  return path.resolve(__dirname, "..");
}

function resolveDataDir(): string {
  if (!app.isPackaged) {
    const devData = path.resolve(__dirname, "..", "data");
    fs.mkdirSync(devData, { recursive: true });
    return devData;
  }
  const prodData = path.join(app.getPath("appData"), "MegaToolMuseData");
  fs.mkdirSync(prodData, { recursive: true });
  return prodData;
}

function resolveIconPath(): string {
  const iconFile = process.platform === "win32" ? "icon.ico" : "icon.png";
  const candidates = [
    path.join(__dirname, "..", "assets", iconFile),
    path.join(process.resourcesPath || "", "app.asar.unpacked", "assets", iconFile),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return candidates[0];
}

function resolveUpdaterHtmlPath(): string {
  const candidates = [
    path.join(process.resourcesPath || "", "app.asar.unpacked", "assets", "updater.html"),
    path.join(__dirname, "..", "assets", "updater.html"),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return candidates[1];
}

function lockDownWindow(win: BrowserWindow, isDevMode: boolean): void {
  if (isDevMode) return;

  Menu.setApplicationMenu(null);
  win.setMenuBarVisibility(false);

  win.webContents.on("before-input-event", (event, input) => {
    const key = String(input.key || "").toUpperCase();
    const ctrlOrMeta = input.control || input.meta;
    const blocked =
      key === "F12" ||
      key === "F5" ||
      (ctrlOrMeta && input.shift && ["I", "J", "C"].includes(key)) ||
      (ctrlOrMeta && ["R", "U"].includes(key));
    if (blocked) {
      event.preventDefault();
    }
  });

  win.webContents.on("context-menu", (event) => {
    event.preventDefault();
  });

  win.webContents.on("devtools-opened", () => {
    win.webContents.closeDevTools();
  });
}

async function openUpdaterWindow(downloadUrl: string): Promise<{ ok: boolean; error?: string }> {
  if (!updateService) {
    return { ok: false, error: "UpdateService chưa sẵn sàng." };
  }

  // Stop background workers and close main window before replacing binary
  if (runtimeService) {
    await runtimeService.forceStopAllWorkers();
  }

  if (updaterWindow && !updaterWindow.isDestroyed()) {
    updaterWindow.focus();
  } else {
    updaterWindow = new BrowserWindow({
      width: 500,
      height: 290,
      resizable: false,
      minimizable: false,
      maximizable: false,
      title: "Cập nhật Mega Tool Muse",
      backgroundColor: "#0b0f17",
      icon: resolveIconPath(),
      autoHideMenuBar: true,
      webPreferences: {
        preload: path.join(__dirname, "preload.js"),
        contextIsolation: true,
        nodeIntegration: false,
        devTools: false,
      },
    });
    await updaterWindow.loadFile(resolveUpdaterHtmlPath());
    updaterWindow.on("closed", () => {
      updaterWindow = null;
    });
  }

  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.hide();
  }

  return updateService.performUpdate(downloadUrl, (progress) => {
    if (updaterWindow && !updaterWindow.isDestroyed()) {
      updaterWindow.webContents.send("update:progress", progress);
    }
  });
}

async function createMainWindow(): Promise<void> {
  const env = getEnvConfig();

  mainWindow = new BrowserWindow({
    width: 1520,
    height: 920,
    minWidth: 1120,
    minHeight: 700,
    title: `${env.appName} v${app.getVersion() || "1.0.0"}`,
    backgroundColor: "#0b0f17",
    icon: resolveIconPath(),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      devTools: env.isDevMode,
    },
  });

  lockDownWindow(mainWindow, env.isDevMode);

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url && /^https?:\/\//i.test(url) && !url.includes("127.0.0.1")) {
      shell.openExternal(url).catch(() => {});
      return { action: "deny" };
    }
    return { action: "allow" };
  });

  await mainWindow.webContents.session.setProxy({ mode: "direct" }).catch(() => {});

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (env.isDevMode && devUrl) {
    await mainWindow.loadURL(devUrl);
  } else {
    const indexHtml = path.join(__dirname, "..", "dist-frontend", "index.html");
    await mainWindow.loadFile(indexHtml);
  }

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

async function bootstrapApplication(): Promise<void> {
  const env = getEnvConfig();
  if (app.isPackaged && !env.isDevMode) {
    const gotLock = app.requestSingleInstanceLock();
    if (!gotLock) {
      app.quit();
      return;
    }

    app.on("second-instance", () => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.focus();
      }
    });
  }

  const dataDir = resolveDataDir();
  const rootDir = resolveRootDir();

  updateService = new UpdateService();
  updateService.cleanupStaleArtifactsOnStartup();

  dbService = new DbService(dataDir, "mega_tool_muse.db");
  await dbService.init();

  authService = new AuthService(dbService);
  const menuService = new MenuService(authService);
  const noticeService = new NoticeService(authService);
  runtimeService = new MuseRuntimeService({
    rootDir,
    dataDir,
    getMainWindow: () => mainWindow,
  });

  registerAllIpcRoutes({
    db: dbService,
    auth: authService,
    menu: menuService,
    notice: noticeService,
    update: updateService,
    runtime: runtimeService,
    getMainWindow: () => mainWindow,
    startUpdateWindow: openUpdaterWindow,
  });

  await createMainWindow();

  // Start local studio runtime in background and run Auth bootstrap
  runtimeService.ensureStarted().catch((err) => {
    console.error("[Main] Failed to start MuseRuntimeService:", err);
  });

  authService.bootstrap().catch((err) => {
    console.error("[Main] Auth bootstrap error:", err);
  });
}

app.whenReady().then(() => {
  bootstrapApplication().catch((err) => {
    console.error("[Main] Fatal startup error:", err);
    try {
      const logFile = path.join(resolveDataDir(), "main-error.log");
      fs.appendFileSync(
        logFile,
        `[${new Date().toISOString()}] ${err instanceof Error ? err.stack || err.message : String(err)}\n`
      );
    } catch {
      // ignore
    }
    app.quit();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

app.on("before-quit", async () => {
  authService?.destroy();
  dbService?.close();
  if (runtimeService) {
    await runtimeService.stop().catch(() => {});
  }
});
