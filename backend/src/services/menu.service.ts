import { AppMenuItem } from "../types/account";
import { AuthService, getLocalHwid } from "./auth.service";
import { getEnvConfig } from "./env";

interface RawStrapiRecord {
  id?: number | string;
  documentId?: string;
  attributes?: Record<string, unknown>;
  [key: string]: unknown;
}

export class MenuService {
  private readonly auth: AuthService;
  private cachedRawMenus: AppMenuItem[] = [];

  constructor(auth: AuthService) {
    this.auth = auth;
  }

  private normalizeMenuRecord(raw: RawStrapiRecord): { item: AppMenuItem; appCode: string } | null {
    const attrs = (raw.attributes && typeof raw.attributes === "object"
      ? raw.attributes
      : raw) as Record<string, unknown>;

    const menuCode = String(attrs.menu_code || "").trim();
    if (!menuCode) return null;

    // Extract app_code from relation (Strapi v5 flat or v4 nested data.attributes)
    let appCode = "";
    const appRel = attrs.app as Record<string, unknown> | undefined;
    if (appRel) {
      if (typeof appRel.app_code === "string") {
        appCode = appRel.app_code;
      } else if (appRel.data && typeof appRel.data === "object") {
        const d = appRel.data as Record<string, unknown>;
        const dAttrs = (d.attributes as Record<string, unknown> | undefined) || d;
        if (typeof dAttrs.app_code === "string") {
          appCode = dAttrs.app_code;
        }
      }
    }

    // Extract package codes from `packages` relation, `package_codes` array, or `package` string
    const pkgCodes = new Set<string>();
    const addPkg = (val: unknown) => {
      if (typeof val === "string" && val.trim()) {
        pkgCodes.add(val.trim().toLowerCase());
      }
    };

    const packagesRel = attrs.packages as unknown;
    const extractFromPkgArray = (arr: unknown[]) => {
      for (const entry of arr) {
        if (typeof entry === "string") {
          addPkg(entry);
        } else if (entry && typeof entry === "object") {
          const obj = entry as Record<string, unknown>;
          const pAttrs = (obj.attributes as Record<string, unknown> | undefined) || obj;
          addPkg(pAttrs.package_code || pAttrs.code || pAttrs.name);
        }
      }
    };

    if (Array.isArray(packagesRel)) {
      extractFromPkgArray(packagesRel);
    } else if (
      packagesRel &&
      typeof packagesRel === "object" &&
      Array.isArray((packagesRel as { data?: unknown[] }).data)
    ) {
      extractFromPkgArray((packagesRel as { data: unknown[] }).data);
    }

    if (Array.isArray(attrs.package_codes)) {
      extractFromPkgArray(attrs.package_codes);
    }
    if (typeof attrs.package === "string" && attrs.package.trim()) {
      attrs.package
        .split(",")
        .map((s) => s.trim())
        .forEach(addPkg);
    }

    const rawType = attrs.type;
    const isCustom =
      rawType === 1 ||
      rawType === "1" ||
      String(rawType || "").trim().toLowerCase() === "custom";

    const rawSortOrder = attrs.sort_order ?? attrs.sort;
    const sortVal = rawSortOrder === null || rawSortOrder === undefined || rawSortOrder === ""
      ? Number.MAX_SAFE_INTEGER
      : Number(rawSortOrder);
    const normalizedSort = Number.isFinite(sortVal) ? sortVal : Number.MAX_SAFE_INTEGER;

    const item: AppMenuItem = {
      id: raw.id ?? menuCode,
      documentId: typeof raw.documentId === "string" ? raw.documentId : undefined,
      name: String(attrs.name || menuCode),
      menu_code: menuCode,
      type: isCustom ? "Custom" : "Default",
      sort_order: normalizedSort,
      sort: normalizedSort,
      icon: typeof attrs.icon === "string" ? attrs.icon : undefined,
      isNew: Boolean(attrs.isNew ?? attrs.is_new),
      subText:
        typeof attrs.subText === "string"
          ? attrs.subText
          : typeof attrs.sub_text === "string"
            ? attrs.sub_text
            : undefined,
      package_codes: [...pkgCodes],
    };

    return { item, appCode: appCode.trim() };
  }

  private filterAndSortMenusForUser(rawItems: AppMenuItem[]): AppMenuItem[] {
    const env = getEnvConfig();
    const activePkg = this.auth.getValidActiveUserPackage(env.appCode).toLowerCase();

    const filtered = rawItems.filter((item) => {
      if (item.type === "Default") return true;
      if (!activePkg) return false;
      const allowed = item.package_codes || [];
      return allowed.includes(activePkg);
    });

    return filtered.sort((a, b) => {
      if (a.sort_order !== b.sort_order) return a.sort_order - b.sort_order;
      return String(a.id).localeCompare(String(b.id), undefined, { numeric: true });
    });
  }

  async getAppMenus(): Promise<{ ok: boolean; menus: AppMenuItem[]; fromCache?: boolean; error?: string }> {
    const env = getEnvConfig();
    const leaseToken = this.auth.getLeaseToken();
    const activePkg = this.auth.getValidActiveUserPackage(env.appCode);

    const url =
      `${env.strapiUrl}/api/menus` +
      `?filters[app][app_code][$eq]=${encodeURIComponent(env.appCode)}` +
      `&populate[0]=app&populate[1]=packages` +
      `&sort[0]=sort_order:asc&sort[1]=id:asc` +
      `&pagination[pageSize]=100`;

    const headers: Record<string, string> = {
      Accept: "application/json",
      "X-App-Code": env.appCode,
      "X-Device-Hwid": getLocalHwid(),
    };
    if (leaseToken) {
      headers.Authorization = `Bearer ${leaseToken}`;
    }
    if (activePkg) {
      headers["X-User-Package"] = activePkg;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const res = await fetch(url, { headers, signal: controller.signal });
      if (!res.ok) {
        throw new Error(`Strapi /api/menus returned HTTP ${res.status}`);
      }
      const json = (await res.json()) as { data?: RawStrapiRecord[] };
      const rows = Array.isArray(json.data) ? json.data : [];

      const parsed: AppMenuItem[] = [];
      for (const row of rows) {
        const norm = this.normalizeMenuRecord(row);
        if (!norm) continue;
        if (norm.appCode && norm.appCode !== env.appCode) continue;
        parsed.push(norm.item);
      }

      this.cachedRawMenus = parsed;
      return {
        ok: true,
        menus: this.filterAndSortMenusForUser(parsed),
        fromCache: false,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (this.cachedRawMenus.length > 0) {
        return {
          ok: true,
          menus: this.filterAndSortMenusForUser(this.cachedRawMenus),
          fromCache: true,
          error: msg,
        };
      }
      return {
        ok: false,
        menus: [],
        error: msg,
      };
    } finally {
      clearTimeout(timer);
    }
  }
}
