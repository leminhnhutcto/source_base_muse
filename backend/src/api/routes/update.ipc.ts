import { ipcMain } from "electron";
import { UpdateService } from "../../services/update.service";

export function registerUpdateIpcRoutes(deps: {
  update: UpdateService;
  startUpdateWindow: (downloadUrl: string) => Promise<{ ok: boolean; error?: string }>;
}): void {
  const { update, startUpdateWindow } = deps;

  ipcMain.handle("update:get-version", async () => ({
    ok: true,
    version: update.getCurrentVersion(),
  }));

  ipcMain.handle("update:check", async () => update.checkForUpdate());

  ipcMain.handle("update:start", async (_evt, downloadUrl?: string) =>
    startUpdateWindow(String(downloadUrl || ""))
  );
}
