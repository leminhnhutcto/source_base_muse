import fs from "fs";
import http from "http";
import https from "https";
import path from "path";
import { spawn } from "child_process";
import { app, shell } from "electron";
import { AppUpdateCheckResult, UpdateProgressPayload } from "../types/account";
import { getEnvConfig } from "./env";

const MAX_REDIRECTS = 8;

export class UpdateService {
  private lastCheck: AppUpdateCheckResult | null = null;
  private updating = false;

  getCurrentVersion(): string {
    return app.getVersion() || "1.0.0";
  }

  cleanupStaleArtifactsOnStartup(): void {
    if (!app.isPackaged) return;
    try {
      const exePath = process.execPath;
      const staleFiles = [`${exePath}.bak`, `${exePath}.update.tmp`];
      for (const file of staleFiles) {
        if (fs.existsSync(file)) {
          fs.unlinkSync(file);
        }
      }
    } catch {
      // ignore cleanup failures
    }
  }

  async checkForUpdate(): Promise<AppUpdateCheckResult> {
    const env = getEnvConfig();
    const currentVersion = this.getCurrentVersion();
    const url =
      `${env.strapiUrl}/api/app-version/check-update` +
      `?app_code=${encodeURIComponent(env.appCode)}` +
      `&current_version=${encodeURIComponent(currentVersion)}`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const res = await fetch(url, {
        headers: { Accept: "application/json", "X-App-Code": env.appCode },
        signal: controller.signal,
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = (await res.json()) as AppUpdateCheckResult;
      this.lastCheck = {
        ok: Boolean(data.ok),
        app_code: data.app_code || env.appCode,
        app_name: data.app_name || env.appName,
        current_version: currentVersion,
        has_update: Boolean(data.has_update),
        latest: data.latest || null,
      };
      return this.lastCheck;
    } catch (err) {
      return {
        ok: false,
        app_code: env.appCode,
        current_version: currentVersion,
        has_update: false,
        latest: null,
        error: err instanceof Error ? err.message : String(err),
      };
    } finally {
      clearTimeout(timer);
    }
  }

  private downloadFileWithRedirects(
    urlStr: string,
    destPath: string,
    onProgress: (downloaded: number, total: number) => void,
    redirectCount = 0
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      if (redirectCount > MAX_REDIRECTS) {
        reject(new Error("Quá số lần chuyển hướng (redirect) khi tải bản cập nhật."));
        return;
      }

      const parsedUrl = new URL(urlStr);
      const client = parsedUrl.protocol === "https:" ? https : http;
      const req = client.get(
        urlStr,
        {
          headers: { "User-Agent": `MegaToolMuse/${this.getCurrentVersion()}` },
        },
        (res) => {
          const status = res.statusCode || 0;
          if (status >= 300 && status < 400 && res.headers.location) {
            res.resume();
            const nextUrl = new URL(res.headers.location, urlStr).toString();
            this.downloadFileWithRedirects(nextUrl, destPath, onProgress, redirectCount + 1)
              .then(resolve)
              .catch(reject);
            return;
          }

          if (status < 200 || status >= 300) {
            res.resume();
            reject(new Error(`Tải bản cập nhật thất bại (HTTP ${status}).`));
            return;
          }

          const total = Number(res.headers["content-length"] || 0);
          let downloaded = 0;
          const out = fs.createWriteStream(destPath);

          res.on("data", (chunk: Buffer) => {
            downloaded += chunk.length;
            onProgress(downloaded, total);
          });

          res.pipe(out);
          out.on("finish", () => {
            out.close();
            resolve();
          });
          out.on("error", (err) => {
            try {
              fs.unlinkSync(destPath);
            } catch {
              // ignore
            }
            reject(err);
          });
        }
      );

      req.on("error", reject);
      req.setTimeout(60000, () => {
        req.destroy(new Error("Hết thời gian tải bản cập nhật."));
      });
    });
  }

  async performUpdate(
    downloadUrl: string,
    onProgress: (payload: UpdateProgressPayload) => void
  ): Promise<{ ok: boolean; error?: string }> {
    if (this.updating) {
      return { ok: false, error: "Đang trong quá trình cập nhật." };
    }
    this.updating = true;

    try {
      const targetUrl = downloadUrl || this.lastCheck?.latest?.link || "";
      if (!targetUrl) {
        throw new Error("Không tìm thấy đường dẫn tải bản cập nhật.");
      }

      if (!app.isPackaged) {
        onProgress({
          phase: "Dev Mode",
          percent: 100,
          message: "Đang chạy chế độ Dev — mở liên kết tải trong trình duyệt.",
        });
        await shell.openExternal(targetUrl);
        return { ok: true };
      }

      const exePath = process.execPath;
      const isWindowsExe =
        process.platform === "win32" && /\.exe(\?|$)/i.test(targetUrl);

      if (!isWindowsExe) {
        onProgress({
          phase: "Đang mở liên kết tải",
          percent: 100,
          message: "Đang mở bộ cài đặt trên trình duyệt mặc định...",
        });
        await shell.openExternal(targetUrl);
        return { ok: true };
      }

      const tmpPath = `${exePath}.update.tmp`;
      const bakPath = `${exePath}.bak`;

      onProgress({
        phase: "Đang tải xuống",
        percent: 5,
        message: "Đang kết nối máy chủ tải bản cập nhật...",
      });

      await this.downloadFileWithRedirects(targetUrl, tmpPath, (downloaded, total) => {
        const pct = total > 0 ? Math.min(95, Math.round((downloaded / total) * 90) + 5) : 50;
        const mbDone = (downloaded / (1024 * 1024)).toFixed(1);
        const mbTotal = total > 0 ? ` / ${(total / (1024 * 1024)).toFixed(1)} MB` : " MB";
        onProgress({
          phase: "Đang tải xuống",
          percent: pct,
          message: `Đã tải ${mbDone}${mbTotal}`,
          downloadedBytes: downloaded,
          totalBytes: total,
        });
      });

      const stat = fs.statSync(tmpPath);
      if (stat.size < 1024 * 1024) {
        fs.unlinkSync(tmpPath);
        throw new Error("File cập nhật tải về quá nhỏ hoặc bị hỏng.");
      }

      onProgress({
        phase: "Đang cài đặt",
        percent: 98,
        message: "Đang thay thế bản thực thi và khởi động lại ứng dụng...",
      });

      if (fs.existsSync(bakPath)) {
        fs.unlinkSync(bakPath);
      }
      fs.renameSync(exePath, bakPath);
      fs.renameSync(tmpPath, exePath);

      const child = spawn(exePath, [], {
        detached: true,
        stdio: "ignore",
        cwd: path.dirname(exePath),
      });
      child.unref();

      onProgress({
        phase: "Hoàn tất",
        percent: 100,
        message: "Cập nhật thành công! Đang khởi động phiên bản mới...",
      });

      setTimeout(() => app.exit(0), 600);
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      onProgress({
        phase: "Lỗi cập nhật",
        percent: 0,
        message: "Cập nhật không thành công.",
        error: msg,
      });
      return { ok: false, error: msg };
    } finally {
      this.updating = false;
    }
  }
}
