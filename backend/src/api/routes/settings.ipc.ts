import { ipcMain } from "electron";
import { DbService } from "../../services/db.service";

export function registerSettingsIpcRoutes(deps: { db: DbService }): void {
  const { db } = deps;

  ipcMain.handle("settings:get", async (_evt, key?: string) => {
    if (key) {
      if (key === "lease_token") return { ok: false, error: "Forbidden" };
      return { ok: true, value: db.getSetting(key) };
    }
    const all = db.getAllSettings();
    delete all.lease_token;
    return { ok: true, settings: all };
  });

  ipcMain.handle("settings:set", async (_evt, key: string, value: string) => {
    if (!key || key === "lease_token") {
      return { ok: false, error: "Khóa cấu hình không hợp lệ." };
    }
    db.setSetting(key, String(value ?? ""));
    return { ok: true };
  });

  ipcMain.handle("settings:save", async (_evt, entries: Record<string, string>) => {
    if (!entries || typeof entries !== "object") {
      return { ok: false, error: "Dữ liệu cấu hình không hợp lệ." };
    }
    db.saveSettingsBatch(entries);
    return { ok: true };
  });
}
