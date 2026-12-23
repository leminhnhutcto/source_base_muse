import { AppNoticeContent, AppNoticeItem } from "../types/account";
import { AuthService, getLocalHwid } from "./auth.service";
import { getEnvConfig } from "./env";

interface RawNoticeRecord {
  id?: number | string;
  attributes?: Record<string, unknown>;
  [key: string]: unknown;
}

export class NoticeService {
  private readonly auth: AuthService;

  constructor(auth: AuthService) {
    this.auth = auth;
  }

  private resolveImageUrl(imageField: unknown, strapiUrl: string): string | null {
    if (!imageField) return null;
    let rawUrl = "";
    if (typeof imageField === "string") {
      rawUrl = imageField;
    } else if (typeof imageField === "object") {
      const obj = imageField as Record<string, unknown>;
      if (typeof obj.url === "string") {
        rawUrl = obj.url;
      } else if (obj.data && typeof obj.data === "object") {
        const d = obj.data as Record<string, unknown>;
        const dAttrs = (d.attributes as Record<string, unknown> | undefined) || d;
        if (typeof dAttrs.url === "string") {
          rawUrl = dAttrs.url;
        }
      }
    }
    if (!rawUrl) return null;
    if (/^https?:\/\//i.test(rawUrl)) return rawUrl;
    return `${strapiUrl}${rawUrl.startsWith("/") ? "" : "/"}${rawUrl}`;
  }

  async getAppNotices(): Promise<{ ok: boolean; notices: AppNoticeItem[]; error?: string }> {
    const env = getEnvConfig();
    const leaseToken = this.auth.getLeaseToken();

    const url =
      `${env.strapiUrl}/api/app-notices` +
      `?filters[app][app_code][$eq]=${encodeURIComponent(env.appCode)}` +
      `&filters[is_active][$eq]=true` +
      `&sort=sort_order:asc` +
      `&populate=image`;

    const headers: Record<string, string> = {
      Accept: "application/json",
      "X-App-Code": env.appCode,
      "X-Device-Hwid": getLocalHwid(),
    };
    if (leaseToken) {
      headers.Authorization = `Bearer ${leaseToken}`;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const res = await fetch(url, { headers, signal: controller.signal });
      if (!res.ok) {
        throw new Error(`Strapi /api/app-notices returned HTTP ${res.status}`);
      }
      const json = (await res.json()) as { data?: RawNoticeRecord[] };
      const rows = Array.isArray(json.data) ? json.data : [];

      const notices: AppNoticeItem[] = rows.map((row, idx) => {
        const attrs = (row.attributes && typeof row.attributes === "object"
          ? row.attributes
          : row) as Record<string, unknown>;
        return {
          id: row.id ?? idx,
          title: String(attrs.title || ""),
          position: String(attrs.position || "right").toLowerCase(),
          sort_order: Number(attrs.sort_order ?? idx) || 0,
          is_active: attrs.is_active !== false,
          image_url: this.resolveImageUrl(attrs.image, env.strapiUrl),
          notice_content:
            attrs.notice_content && typeof attrs.notice_content === "object"
              ? (attrs.notice_content as AppNoticeContent)
              : null,
        };
      });

      notices.sort((a, b) => a.sort_order - b.sort_order);
      return { ok: true, notices };
    } catch (err) {
      return {
        ok: false,
        notices: [],
        error: err instanceof Error ? err.message : String(err),
      };
    } finally {
      clearTimeout(timer);
    }
  }
}
