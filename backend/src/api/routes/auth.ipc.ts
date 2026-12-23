import { app, clipboard, ipcMain, shell } from "electron";
import { AuthService } from "../../services/auth.service";
import { MenuService } from "../../services/menu.service";
import { NoticeService } from "../../services/notice.service";

export function registerAuthIpcRoutes(deps: {
  auth: AuthService;
  menu: MenuService;
  notice: NoticeService;
}): void {
  const { auth, menu, notice } = deps;

  ipcMain.handle("auth:get-snapshot", async () => auth.getSnapshot());

  ipcMain.handle("auth:login-google", async () => {
    try {
      const snapshot = await auth.loginWithGoogleDesktop();
      return { ok: true, snapshot };
    } catch (err) {
      return {
        ok: false,
        snapshot: auth.getSnapshot(),
        error: err instanceof Error ? err.message : String(err),
      };
    }
  });

  ipcMain.handle("auth:refresh", async () => {
    const snapshot = await auth.refreshLease();
    return { ok: snapshot.mode === "AUTHENTICATED", snapshot };
  });

  ipcMain.handle("auth:logout", async () => {
    const snapshot = await auth.logout();
    return { ok: true, snapshot };
  });

  ipcMain.handle("app:get-menus", async () => menu.getAppMenus());

  ipcMain.handle("app:get-notices", async () => notice.getAppNotices());

  ipcMain.handle("app:copy-text", async (_evt, text: string) => {
    clipboard.writeText(String(text || ""));
    return { ok: true };
  });

  ipcMain.handle("app:quit", async () => {
    app.quit();
    return { ok: true };
  });

  ipcMain.handle("shell:open-external", async (_evt, url: string) => {
    if (url && typeof url === "string" && /^https?:\/\//i.test(url)) {
      await shell.openExternal(url);
      return { ok: true };
    }
    return { ok: false, error: "URL không hợp lệ." };
  });
}
