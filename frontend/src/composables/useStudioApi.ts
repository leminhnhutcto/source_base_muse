import type { StudioResponsePayload } from "../types/api";
import { useAppState } from "./useAppState";
import { useAuthStore } from "./useAuthStore";

export function useStudioApi() {
  const { guardRunnableTask } = useAuthStore();
  const { pushToast, studioBaseUrl } = useAppState();

  async function request<T = unknown>(
    path: string,
    options: {
      method?: string;
      body?: unknown;
      query?: Record<string, string | number | boolean | undefined>;
      requireRunnable?: boolean;
      silentError?: boolean;
    } = {}
  ): Promise<StudioResponsePayload<T>> {
    const method = String(options.method || "GET").toUpperCase();
    const needsGuard = options.requireRunnable ?? method !== "GET";
    if (needsGuard && !guardRunnableTask()) {
      return { ok: false, status: 403, error: "Chưa sẵn sàng thực thi tác vụ." };
    }

    const res = await window.megaToolApi.studioRequest<T>({
      method,
      path,
      body: options.body,
      query: options.query,
    });

    if (!res.ok && !options.silentError && res.error) {
      pushToast(res.error, "error");
    }
    return res;
  }

  function mediaUrl(relOrPath: string): string {
    if (!relOrPath) return "";
    if (/^https?:\/\//i.test(relOrPath)) return relOrPath;
    const base = studioBaseUrl.value || "http://127.0.0.1:18638";
    const clean = relOrPath.startsWith("/") ? relOrPath : `/v1/media/${encodeURIComponent(relOrPath)}`;
    return `${base}${clean}`;
  }

  return {
    request,
    mediaUrl,
  };
}
