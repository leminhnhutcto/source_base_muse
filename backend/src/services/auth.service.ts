import crypto from "crypto";
import http from "http";
import os from "os";
import { shell } from "electron";
import { OAuth2Client } from "google-auth-library";
import { machineIdSync } from "node-machine-id";
import { AuthConnectionMode, AuthSnapshot, UserSession } from "../types/account";
import { DbService } from "./db.service";
import { getEnvConfig, RuntimeEnvConfig } from "./env";

const LICENSE_PUBLIC_KEY = `-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEAMgmArldZb5izvZsDTG0x/kT+HVCKTtOAvFyYFfDaDK4=
-----END PUBLIC KEY-----`;

const LEASE_TOKEN_KEY = "lease_token";
const REQUEST_TIMEOUT_MS = 15000;
const OAUTH_TIMEOUT_MS = 180000;

interface JoseModule {
  importSPKI: (spki: string, alg: string) => Promise<unknown>;
  jwtVerify: (
    jwt: string,
    key: unknown,
    options?: { algorithms?: string[] }
  ) => Promise<{ payload: Record<string, unknown> }>;
}

const dynamicImport = new Function("specifier", "return import(specifier);") as (
  specifier: string
) => Promise<unknown>;

let cachedHwid: string | null = null;
let cachedPublicKeyPromise: Promise<unknown> | null = null;
let cachedJosePromise: Promise<JoseModule> | null = null;

async function loadJose(): Promise<JoseModule> {
  if (!cachedJosePromise) {
    cachedJosePromise = dynamicImport("jose") as Promise<JoseModule>;
  }
  return cachedJosePromise;
}

async function getEd25519PublicKey(): Promise<unknown> {
  if (!cachedPublicKeyPromise) {
    cachedPublicKeyPromise = (async () => {
      const jose = await loadJose();
      return jose.importSPKI(LICENSE_PUBLIC_KEY, "EdDSA");
    })();
  }
  return cachedPublicKeyPromise;
}

export function getLocalHwid(): string {
  if (cachedHwid) return cachedHwid;
  let baseId = "";
  try {
    baseId = machineIdSync(true);
  } catch {
    baseId = `${os.hostname()}-${os.userInfo().username}`;
  }
  const cpuModel = os.cpus()?.[0]?.model || "unknown-cpu";
  const raw = `${baseId}|${os.platform()}|${os.arch()}|${cpuModel}`;
  cachedHwid = crypto.createHash("sha256").update(raw, "utf8").digest("hex");
  return cachedHwid;
}

function escapeHtml(text: string): string {
  return String(text || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function buildCallbackHtml(ok: boolean, title: string, message: string): string {
  const accent = ok ? "#10b981" : "#ef4444";
  const badge = ok ? "ĐĂNG NHẬP THÀNH CÔNG" : "ĐĂNG NHẬP THẤT BẠI";
  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(title)} — Mega Tool Muse</title>
  <style>
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; background: #0b0f17; color: #f3f6fc; min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 24px; }
    .card { max-width: 460px; width: 100%; background: #131a27; border: 1px solid rgba(255,255,255,0.1); border-radius: 16px; padding: 28px; text-align: center; box-shadow: 0 20px 60px rgba(0,0,0,0.45); }
    .badge { display: inline-block; padding: 5px 12px; border-radius: 999px; font-size: 11px; font-weight: 700; letter-spacing: 0.06em; background: ${accent}22; color: ${accent}; border: 1px solid ${accent}55; margin-bottom: 14px; }
    h1 { font-size: 20px; margin: 0 0 10px; }
    p { font-size: 14px; color: #9aa7bd; line-height: 1.55; margin: 0; }
  </style>
</head>
<body>
  <div class="card">
    <div class="badge">${badge}</div>
    <h1>${escapeHtml(title)}</h1>
    <p>${escapeHtml(message)}</p>
  </div>
</body>
</html>`;
}

export interface AuthServiceHooks {
  onSnapshotChanged?: (snapshot: AuthSnapshot) => void;
  onForceCloseBrowsers?: () => Promise<void> | void;
  onFocusMainWindow?: () => void;
}

export class AuthService {
  private readonly db: DbService;
  private readonly env: RuntimeEnvConfig;
  private readonly bootId: string;
  private mode: AuthConnectionMode = "BOOTING";
  private session: UserSession | null = null;
  private leaseToken: string | null = null;
  private errorMessage: string | null = null;
  private revokedReason: string | null = null;
  private lastVerifiedAt: string | null = null;
  private heartbeatTimer: NodeJS.Timeout | null = null;
  private refreshInFlight: Promise<AuthSnapshot> | null = null;
  private loginInFlight: Promise<AuthSnapshot> | null = null;
  private hooks: AuthServiceHooks = {};

  constructor(db: DbService) {
    this.db = db;
    this.env = getEnvConfig();
    this.bootId = `${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
  }

  setHooks(hooks: AuthServiceHooks): void {
    this.hooks = { ...this.hooks, ...hooks };
  }

  getSnapshot(): AuthSnapshot {
    return {
      mode: this.mode,
      session: this.session ? { ...this.session, menus: [...this.session.menus] } : null,
      hwid: getLocalHwid(),
      deviceName: os.hostname(),
      appCode: this.env.appCode,
      strapiUrl: this.env.strapiUrl,
      errorMessage: this.errorMessage,
      revokedReason: this.revokedReason,
      lastVerifiedAt: this.lastVerifiedAt,
      bootId: this.bootId,
    };
  }

  getLeaseToken(): string | null {
    return this.leaseToken;
  }

  getValidActiveUserPackage(appCode?: string): string {
    const targetApp = appCode || this.env.appCode;
    if (this.mode !== "AUTHENTICATED" && this.mode !== "RUNTIME_OFFLINE") {
      return "";
    }
    if (!this.session) return "";
    if (this.session.app_code && this.session.app_code !== targetApp) {
      return "";
    }
    const nowSec = Math.floor(Date.now() / 1000);
    if (typeof this.session.exp === "number" && this.session.exp <= nowSec) {
      return "";
    }
    if (this.session.expires_at) {
      const expMs = Date.parse(this.session.expires_at);
      if (Number.isFinite(expMs) && expMs <= Date.now()) {
        return "";
      }
    }
    return String(this.session.package_code || "").trim();
  }

  ensureTaskRunnable(): UserSession {
    if (this.mode !== "AUTHENTICATED" || !this.session) {
      if (this.mode === "RUNTIME_OFFLINE") {
        throw new Error(
          "Mất kết nối tới máy chủ xác thực. Vui lòng kiểm tra Internet và bấm 'Thử lại' trước khi tiếp tục."
        );
      }
      if (this.mode === "REVOKED") {
        throw new Error(this.revokedReason || "Phiên đăng nhập đã bị thu hồi.");
      }
      throw new Error("Bạn chưa đăng nhập hoặc phiên làm việc chưa được xác thực.");
    }
    return this.session;
  }

  ensureMenuAllowed(menuCode: string): void {
    const session = this.ensureTaskRunnable();
    const norm = String(menuCode || "").trim().toLowerCase();
    if (!norm) return;
    if (Array.isArray(session.menus) && session.menus.length > 0) {
      const allowed = session.menus.map((m) => String(m).trim().toLowerCase());
      if (!allowed.includes(norm)) {
        throw new Error(`Tài khoản của bạn không có quyền sử dụng tính năng "${menuCode}".`);
      }
    }
  }

  private emitSnapshot(): void {
    const snap = this.getSnapshot();
    try {
      this.hooks.onSnapshotChanged?.(snap);
    } catch (err) {
      console.error("[AuthService] onSnapshotChanged error:", err);
    }
  }

  private clearSavedToken(): void {
    this.leaseToken = null;
    try {
      this.db.deleteSetting(LEASE_TOKEN_KEY);
    } catch {
      // ignore
    }
  }

  private saveToken(token: string): void {
    this.leaseToken = token;
    this.db.setSetting(LEASE_TOKEN_KEY, token);
  }

  private stopHeartbeat(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    const intervalMs = Math.max(15, this.env.authHeartbeatSec) * 1000;
    this.heartbeatTimer = setInterval(() => {
      this.refreshLease({ isStartup: false }).catch((err) => {
        console.warn("[AuthService] Heartbeat error:", err);
      });
    }, intervalMs);
  }

  async verifyLeaseToken(token: string): Promise<UserSession> {
    const trimmed = String(token || "").trim();
    if (!trimmed) {
      throw new Error("Thiếu lease_token.");
    }

    const jose = await loadJose();
    const publicKey = await getEd25519PublicKey();
    const { payload } = await jose.jwtVerify(trimmed, publicKey, {
      algorithms: ["EdDSA"],
    });

    const localHwid = getLocalHwid();
    const tokenHwid = String(payload.hwid || "").trim();
    if (!tokenHwid || tokenHwid !== localHwid) {
      throw new Error("Phiên đăng nhập không khớp với thiết bị (HWID mismatch).");
    }

    const tokenAppCode = String(payload.app_code || "").trim();
    if (tokenAppCode && tokenAppCode !== this.env.appCode) {
      throw new Error(`Token không dành cho ứng dụng ${this.env.appCode}.`);
    }

    const rawMenus = Array.isArray(payload.menus)
      ? payload.menus.map((m) => String(m || "").trim()).filter(Boolean)
      : [];

    const rawConfig =
      payload.config && typeof payload.config === "object" && !Array.isArray(payload.config)
        ? (payload.config as Record<string, unknown>)
        : {};

    const session: UserSession = {
      sub: String(payload.sub || ""),
      email: String(payload.email || ""),
      name: String(payload.name || payload.email || "User"),
      avatar: typeof payload.avatar === "string" ? payload.avatar : undefined,
      app_code: tokenAppCode || this.env.appCode,
      package_code: String(payload.package_code || ""),
      package_name: String(payload.package_name || payload.package_code || "Mặc định"),
      expires_at:
        typeof payload.expires_at === "string" && payload.expires_at.trim()
          ? payload.expires_at
          : null,
      menus: rawMenus,
      config: rawConfig,
      hwid: tokenHwid,
      iat: typeof payload.iat === "number" ? payload.iat : undefined,
      exp: typeof payload.exp === "number" ? payload.exp : undefined,
    };

    if (!session.email) {
      throw new Error("Payload token thiếu thông tin email.");
    }

    return session;
  }

  private async postJson(
    endpointPath: string,
    payload: Record<string, unknown>
  ): Promise<{ status: number; data: Record<string, unknown> }> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const url = `${this.env.strapiUrl}${endpointPath}`;
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-App-Code": this.env.appCode,
          "X-Device-Hwid": getLocalHwid(),
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      let data: Record<string, unknown> = {};
      try {
        const text = await res.text();
        data = text ? (JSON.parse(text) as Record<string, unknown>) : {};
      } catch {
        data = {};
      }
      return { status: res.status, data };
    } finally {
      clearTimeout(timer);
    }
  }

  private async handleRevoked(reason: string): Promise<AuthSnapshot> {
    this.stopHeartbeat();
    this.clearSavedToken();
    this.session = null;
    this.mode = "REVOKED";
    this.revokedReason =
      reason || "Phiên đăng nhập của bạn đã bị thu hồi hoặc hết hạn. Ứng dụng sẽ đóng lại.";
    this.errorMessage = this.revokedReason;

    try {
      await this.hooks.onForceCloseBrowsers?.();
    } catch (err) {
      console.error("[AuthService] onForceCloseBrowsers failed:", err);
    }

    this.emitSnapshot();
    return this.getSnapshot();
  }

  async bootstrap(): Promise<AuthSnapshot> {
    this.mode = "BOOTING";
    this.errorMessage = null;
    this.revokedReason = null;
    this.emitSnapshot();

    const savedToken = this.db.getSetting(LEASE_TOKEN_KEY);
    if (!savedToken) {
      this.mode = "UNAUTHENTICATED";
      this.session = null;
      this.leaseToken = null;
      this.emitSnapshot();
      return this.getSnapshot();
    }

    // Verify local signature + HWID before talking to server
    try {
      const verifiedSession = await this.verifyLeaseToken(savedToken);
      this.leaseToken = savedToken;
      this.session = verifiedSession;
    } catch (err) {
      console.warn("[AuthService] Saved lease_token failed local verify:", err);
      this.clearSavedToken();
      this.session = null;
      this.mode = "UNAUTHENTICATED";
      this.errorMessage = "Phiên đăng nhập cũ không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.";
      this.emitSnapshot();
      return this.getSnapshot();
    }

    // Startup MUST verify online with Strapi
    return this.refreshLease({ isStartup: true });
  }

  async refreshLease(options: { isStartup?: boolean } = {}): Promise<AuthSnapshot> {
    if (this.refreshInFlight) return this.refreshInFlight;

    const isStartup =
      typeof options.isStartup === "boolean"
        ? options.isStartup
        : this.mode === "BOOTING" || this.mode === "STARTUP_OFFLINE";

    this.refreshInFlight = (async () => {
      const token = this.leaseToken || this.db.getSetting(LEASE_TOKEN_KEY);
      if (!token) {
        this.stopHeartbeat();
        this.mode = "UNAUTHENTICATED";
        this.session = null;
        this.emitSnapshot();
        return this.getSnapshot();
      }

      try {
        const { status, data } = await this.postJson("/api/auth/refresh-lease", {
          lease_token: token,
          app_code: this.env.appCode,
          hwid: getLocalHwid(),
          device_name: os.hostname(),
        });

        if (status === 401 || status === 403 || status === 404) {
          const msg =
            (typeof data.message === "string" && data.message) ||
            (typeof (data.error as { message?: string } | undefined)?.message === "string"
              ? (data.error as { message: string }).message
              : "") ||
            "Tài khoản hoặc thiết bị đã bị thu hồi quyền truy cập.";
          return this.handleRevoked(msg);
        }

        if (status >= 500 || status === 429) {
          throw new Error(
            (typeof data.message === "string" && data.message) ||
              `Máy chủ xác thực đang tạm gián đoạn (HTTP ${status}).`
          );
        }

        if (status < 200 || status >= 300 || !data.ok || typeof data.lease_token !== "string") {
          const msg =
            (typeof data.message === "string" && data.message) ||
            "Không thể làm mới phiên đăng nhập.";
          if (isStartup) {
            this.clearSavedToken();
            this.session = null;
            this.mode = "UNAUTHENTICATED";
            this.errorMessage = msg;
            this.emitSnapshot();
            return this.getSnapshot();
          }
          return this.handleRevoked(msg);
        }

        const verified = await this.verifyLeaseToken(data.lease_token);
        this.saveToken(data.lease_token);
        this.session = verified;
        this.mode = "AUTHENTICATED";
        this.errorMessage = null;
        this.revokedReason = null;
        this.lastVerifiedAt = new Date().toISOString();
        this.startHeartbeat();
        this.emitSnapshot();
        return this.getSnapshot();
      } catch (err) {
        const errMsg =
          err instanceof Error && err.name === "AbortError"
            ? "Kết nối tới máy chủ xác thực quá thời gian chờ (timeout)."
            : err instanceof Error
              ? err.message
              : "Không thể kết nối tới máy chủ xác thực.";

        if (isStartup) {
          this.stopHeartbeat();
          this.mode = "STARTUP_OFFLINE";
          this.errorMessage = `Không thể xác thực lúc khởi động: ${errMsg}`;
        } else if (this.mode === "AUTHENTICATED" || this.mode === "RUNTIME_OFFLINE") {
          this.mode = "RUNTIME_OFFLINE";
          this.errorMessage = `Mất kết nối máy chủ: ${errMsg}`;
        }
        this.emitSnapshot();
        return this.getSnapshot();
      } finally {
        this.refreshInFlight = null;
      }
    })();

    return this.refreshInFlight;
  }

  async loginWithGoogleDesktop(): Promise<AuthSnapshot> {
    if (this.loginInFlight) return this.loginInFlight;

    this.loginInFlight = (async () => {
      let server: http.Server | null = null;
      let timeoutHandle: NodeJS.Timeout | null = null;

      try {
        const authResult = await new Promise<{ code: string; redirectUri: string }>(
          (resolve, reject) => {
            server = http.createServer((req, res) => {
              try {
                const reqUrl = new URL(req.url || "/", "http://127.0.0.1");
                if (reqUrl.pathname !== "/callback") {
                  res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
                  res.end("Not Found");
                  return;
                }

                const oauthErr = reqUrl.searchParams.get("error");
                const code = reqUrl.searchParams.get("code");
                if (oauthErr || !code) {
                  const errDesc =
                    reqUrl.searchParams.get("error_description") ||
                    oauthErr ||
                    "Không nhận được mã xác thực từ Google.";
                  res.writeHead(400, { "Content-Type": "text/html; charset=utf-8" });
                  res.end(buildCallbackHtml(false, "Đăng nhập không thành công", errDesc));
                  reject(new Error(errDesc));
                  return;
                }

                const addr = server?.address();
                const port = typeof addr === "object" && addr ? addr.port : 0;
                const redirectUri = `http://127.0.0.1:${port}/callback`;

                res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
                res.end(
                  buildCallbackHtml(
                    true,
                    "Xác thực thành công!",
                    "Bạn có thể đóng tab trình duyệt này và quay lại ứng dụng Mega Tool Muse."
                  )
                );
                resolve({ code, redirectUri });
              } catch (e) {
                reject(e);
              }
            });

            server.on("error", (err) => reject(err));

            server.listen(this.env.googleCallbackPort, "127.0.0.1", () => {
              const addr = server?.address();
              const port = typeof addr === "object" && addr ? addr.port : 0;
              const redirectUri = `http://127.0.0.1:${port}/callback`;

              const oauthClient = new OAuth2Client(
                this.env.googleClientId,
                undefined,
                redirectUri
              );
              const authorizeUrl = oauthClient.generateAuthUrl({
                access_type: "offline",
                scope: ["openid", "email", "profile"],
                prompt: "select_account",
                redirect_uri: redirectUri,
              });

              shell.openExternal(authorizeUrl).catch((err) => {
                reject(new Error(`Không thể mở trình duyệt đăng nhập Google: ${err.message}`));
              });
            });

            timeoutHandle = setTimeout(() => {
              reject(new Error("Quá thời gian đăng nhập Google (3 phút). Vui lòng thử lại."));
            }, OAUTH_TIMEOUT_MS);
          }
        );

        const { status, data } = await this.postJson("/api/auth/google-desktop", {
          code: authResult.code,
          redirect_uri: authResult.redirectUri,
          app_code: this.env.appCode,
          hwid: getLocalHwid(),
          device_name: os.hostname(),
        });

        if (status < 200 || status >= 300 || !data.ok || typeof data.lease_token !== "string") {
          const serverMsg =
            (typeof data.message === "string" && data.message) ||
            (typeof (data.error as { message?: string } | undefined)?.message === "string"
              ? (data.error as { message: string }).message
              : "") ||
            `Đăng nhập bị từ chối bởi máy chủ (HTTP ${status}).`;
          this.errorMessage = serverMsg;
          this.mode = "UNAUTHENTICATED";
          this.emitSnapshot();
          throw new Error(serverMsg);
        }

        const verified = await this.verifyLeaseToken(data.lease_token);
        this.saveToken(data.lease_token);
        this.session = verified;
        this.mode = "AUTHENTICATED";
        this.errorMessage = null;
        this.revokedReason = null;
        this.lastVerifiedAt = new Date().toISOString();
        this.startHeartbeat();
        this.emitSnapshot();

        try {
          this.hooks.onFocusMainWindow?.();
        } catch {
          // ignore
        }

        return this.getSnapshot();
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err || "Đăng nhập thất bại.");
        this.errorMessage = msg;
        if (this.mode !== "AUTHENTICATED") {
          this.mode = "UNAUTHENTICATED";
        }
        this.emitSnapshot();
        throw new Error(msg);
      } finally {
        if (timeoutHandle) clearTimeout(timeoutHandle);
        if (server) {
          try {
            (server as http.Server).close();
          } catch {
            // ignore
          }
        }
        this.loginInFlight = null;
      }
    })();

    return this.loginInFlight;
  }

  async logout(): Promise<AuthSnapshot> {
    this.stopHeartbeat();
    this.clearSavedToken();
    this.session = null;
    this.mode = "UNAUTHENTICATED";
    this.errorMessage = null;
    this.revokedReason = null;

    try {
      await this.hooks.onForceCloseBrowsers?.();
    } catch (err) {
      console.error("[AuthService] onForceCloseBrowsers during logout error:", err);
    }

    this.emitSnapshot();
    return this.getSnapshot();
  }

  destroy(): void {
    this.stopHeartbeat();
  }
}
