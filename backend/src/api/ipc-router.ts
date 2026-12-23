import { BrowserWindow } from "electron";
import { AuthService } from "../services/auth.service";
import { DbService } from "../services/db.service";
import { MenuService } from "../services/menu.service";
import { MuseRuntimeService } from "../services/muse-runtime.service";
import { NoticeService } from "../services/notice.service";
import { UpdateService } from "../services/update.service";
import { registerAuthIpcRoutes } from "./routes/auth.ipc";
import { registerSettingsIpcRoutes } from "./routes/settings.ipc";
import { registerStudioIpcRoutes } from "./routes/studio.ipc";
import { registerUpdateIpcRoutes } from "./routes/update.ipc";

export interface IpcRouterDeps {
  db: DbService;
  auth: AuthService;
  menu: MenuService;
  notice: NoticeService;
  update: UpdateService;
  runtime: MuseRuntimeService;
  getMainWindow: () => BrowserWindow | null;
  startUpdateWindow: (downloadUrl: string) => Promise<{ ok: boolean; error?: string }>;
}

export function registerAllIpcRoutes(deps: IpcRouterDeps): void {
  const { db, auth, menu, notice, update, runtime, getMainWindow, startUpdateWindow } = deps;

  // Hook AuthService -> broadcast snapshot to renderer + cleanup workers on REVOKED/logout
  auth.setHooks({
    onSnapshotChanged: (snapshot) => {
      const win = getMainWindow();
      if (win && !win.isDestroyed()) {
        win.webContents.send("auth:updated", snapshot);
      }
    },
    onForceCloseBrowsers: async () => {
      await runtime.forceStopAllWorkers();
    },
    onFocusMainWindow: () => {
      const win = getMainWindow();
      if (win && !win.isDestroyed()) {
        if (win.isMinimized()) win.restore();
        win.show();
        win.focus();
      }
    },
  });

  registerAuthIpcRoutes({ auth, menu, notice });
  registerUpdateIpcRoutes({ update, startUpdateWindow });
  registerSettingsIpcRoutes({ db });
  registerStudioIpcRoutes({ auth, runtime, getMainWindow });
}
