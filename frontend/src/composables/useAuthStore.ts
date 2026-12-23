import { computed, ref } from "vue";
import type { AuthSnapshot } from "../types/api";
import { useAppState } from "./useAppState";

const snapshot = ref<AuthSnapshot>({
  mode: "BOOTING",
  session: null,
  hwid: "",
  deviceName: "",
  appCode: "mega_tool_muse",
  strapiUrl: "",
  errorMessage: null,
  revokedReason: null,
  lastVerifiedAt: null,
  bootId: "",
});

const loginLoading = ref(false);
const refreshLoading = ref(false);
let initialized = false;
let lastPermissionSignature = "";
let offlineRetryTimer: ReturnType<typeof setInterval> | null = null;

const WELCOME_SEEN_KEY = "mega_tool_welcome_boot_id";

export function useAuthStore() {
  const { refreshMenus, pushToast, welcomeModalOpen, ensureStudioBaseUrl } = useAppState();

  const isLocked = computed(
    () =>
      snapshot.value.mode === "BOOTING" ||
      snapshot.value.mode === "UNAUTHENTICATED" ||
      snapshot.value.mode === "STARTUP_OFFLINE"
  );

  const isAuthenticated = computed(() => snapshot.value.mode === "AUTHENTICATED");
  const isRuntimeOffline = computed(() => snapshot.value.mode === "RUNTIME_OFFLINE");
  const isRevoked = computed(() => snapshot.value.mode === "REVOKED");

  function stopOfflineRetry(): void {
    if (offlineRetryTimer) {
      clearInterval(offlineRetryTimer);
      offlineRetryTimer = null;
    }
  }

  function startOfflineRetry(): void {
    if (offlineRetryTimer) return;
    offlineRetryTimer = setInterval(() => {
      if (snapshot.value.mode === "RUNTIME_OFFLINE") {
        retryConnection().catch(() => {});
      } else {
        stopOfflineRetry();
      }
    }, 12000);
  }

  function applySnapshot(next: AuthSnapshot): void {
    snapshot.value = next;

    if (next.mode === "RUNTIME_OFFLINE") {
      startOfflineRetry();
    } else {
      stopOfflineRetry();
    }

    if (next.mode === "REVOKED") {
      welcomeModalOpen.value = false;
    }

    const s = next.session;
    const permSig = [
      next.mode,
      s?.email || "",
      s?.package_code || "",
      s?.expires_at || "",
      (s?.menus || []).join(","),
    ].join("|");

    if (permSig !== lastPermissionSignature) {
      lastPermissionSignature = permSig;
      if (next.mode === "AUTHENTICATED" || next.mode === "RUNTIME_OFFLINE") {
        refreshMenus().catch(() => {});
        ensureStudioBaseUrl().catch(() => {});
      }
    }

    if (next.mode === "AUTHENTICATED" && next.bootId) {
      const seenBootId = localStorage.getItem(WELCOME_SEEN_KEY);
      if (seenBootId !== next.bootId) {
        localStorage.setItem(WELCOME_SEEN_KEY, next.bootId);
        welcomeModalOpen.value = true;
      }
    }
  }

  async function initAuthStore(): Promise<void> {
    if (initialized) return;
    initialized = true;

    window.megaToolApi.onAuthUpdated((next) => {
      applySnapshot(next);
    });

    window.addEventListener("online", () => {
      if (snapshot.value.mode === "RUNTIME_OFFLINE" || snapshot.value.mode === "STARTUP_OFFLINE") {
        retryConnection().catch(() => {});
      }
    });

    const current = await window.megaToolApi.getAuthSnapshot();
    applySnapshot(current);
  }

  async function loginWithGoogle(): Promise<boolean> {
    if (loginLoading.value) return false;
    loginLoading.value = true;
    try {
      const res = await window.megaToolApi.loginGoogle();
      if (res.snapshot) {
        applySnapshot(res.snapshot);
      }
      if (!res.ok) {
        pushToast(res.error || "Đăng nhập Google thất bại.", "error");
        return false;
      }
      pushToast("Đăng nhập thành công!", "success");
      return true;
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Lỗi đăng nhập Google.", "error");
      return false;
    } finally {
      loginLoading.value = false;
    }
  }

  async function retryConnection(): Promise<boolean> {
    if (refreshLoading.value) return false;
    refreshLoading.value = true;
    try {
      const res = await window.megaToolApi.refreshAuth();
      if (res.snapshot) {
        applySnapshot(res.snapshot);
      }
      return res.ok;
    } finally {
      refreshLoading.value = false;
    }
  }

  async function logout(): Promise<void> {
    const res = await window.megaToolApi.logout();
    if (res.snapshot) {
      applySnapshot(res.snapshot);
    }
    welcomeModalOpen.value = false;
    pushToast("Đã đăng xuất.", "info");
  }

  function guardRunnableTask(showToast = true): boolean {
    if (snapshot.value.mode === "AUTHENTICATED" && snapshot.value.session) {
      return true;
    }
    if (showToast) {
      if (snapshot.value.mode === "RUNTIME_OFFLINE") {
        pushToast(
          "Đang mất kết nối máy chủ xác thực. Vui lòng kiểm tra mạng và bấm 'Thử lại'.",
          "error"
        );
      } else {
        pushToast("Vui lòng đăng nhập và xác thực để thực hiện tác vụ này.", "error");
      }
    }
    return false;
  }

  return {
    snapshot,
    loginLoading,
    refreshLoading,
    isLocked,
    isAuthenticated,
    isRuntimeOffline,
    isRevoked,
    initAuthStore,
    loginWithGoogle,
    retryConnection,
    logout,
    guardRunnableTask,
  };
}
