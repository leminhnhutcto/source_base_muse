import path from "path";
import fs from "fs";
import dotenv from "dotenv";
import { app } from "electron";
import { APP_CONFIG } from "../config/app.config";

export interface RuntimeEnvConfig {
  appCode: string;
  appName: string;
  strapiUrl: string;
  googleClientId: string;
  googleCallbackPort: number;
  authHeartbeatSec: number;
  localApiPort: number;
  isPackaged: boolean;
  isDevMode: boolean;
}

let cachedEnv: RuntimeEnvConfig | null = null;

export function getEnvConfig(): RuntimeEnvConfig {
  if (cachedEnv) return cachedEnv;

  const isPackaged = Boolean(app && app.isPackaged);
  const isDevMode = !isPackaged || process.env.ELECTRON_DEV === "1";

  // Packaged builds NEVER load external .env files to avoid tampering
  if (!isPackaged) {
    const candidateEnvPaths = [
      path.resolve(__dirname, "..", "..", ".env"),
      path.resolve(process.cwd(), ".env"),
    ];
    for (const p of candidateEnvPaths) {
      if (fs.existsSync(p)) {
        dotenv.config({ path: p });
        break;
      }
    }
  }

  const pickStr = (envKey: string, fallback: string): string => {
    if (isPackaged) return fallback;
    const raw = process.env[envKey];
    return raw && raw.trim() ? raw.trim() : fallback;
  };

  const pickNum = (envKey: string, fallback: number): number => {
    if (isPackaged) return fallback;
    const raw = process.env[envKey];
    if (!raw || !raw.trim()) return fallback;
    const n = Number(raw.trim());
    return Number.isFinite(n) ? n : fallback;
  };

  const strapiUrl = pickStr("STRAPI_URL", APP_CONFIG.STRAPI_URL).replace(/\/+$/, "");

  cachedEnv = {
    // APP_CODE is ALWAYS locked to APP_CONFIG (never overridden by .env)
    appCode: APP_CONFIG.APP_CODE,
    appName: APP_CONFIG.APP_NAME,
    strapiUrl,
    googleClientId: pickStr("GOOGLE_CLIENT_ID", APP_CONFIG.GOOGLE_CLIENT_ID),
    googleCallbackPort: pickNum("GOOGLE_CALLBACK_PORT", APP_CONFIG.GOOGLE_CALLBACK_PORT),
    authHeartbeatSec: Math.max(15, pickNum("AUTH_HEARTBEAT_SEC", APP_CONFIG.AUTH_HEARTBEAT_SEC)),
    localApiPort: pickNum("LOCAL_API_PORT", APP_CONFIG.LOCAL_API_PORT),
    isPackaged,
    isDevMode,
  };

  return cachedEnv;
}
