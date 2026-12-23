<template>
  <div v-if="open" class="modal-backdrop" @click.self="$emit('close')">
    <div class="modal-box" style="max-width: 580px; width: 95vw">
      <div class="acc-modal-header">
        <div class="acc-modal-header-left">
          <span class="acc-modal-badge-icon">🌍</span>
          <div>
            <div class="acc-modal-title">CẤU HÌNH PROXY RIÊNG CHO TÀI KHOẢN MUSE.AI</div>
            <div class="acc-modal-sub">{{ subtitleText }}</div>
          </div>
        </div>
        <button class="btn btn-sm" type="button" @click="$emit('close')">✕ Đóng</button>
      </div>

      <div class="acc-modal-body">
        <div class="field" style="margin-bottom: 0">
          <label class="acc-field-label">
            Chuỗi Proxy của ních này (Hỗ trợ HTTP / HTTPS / SOCKS5 có hoặc không mật khẩu):
          </label>
          <input
            ref="proxyInputRef"
            v-model="proxyValue"
            type="text"
            placeholder="VD: 104.28.15.99:8080:myuser:mypass hoặc socks5://user:pass@ip:port"
          />
        </div>

        <div class="proxy-format-help-box">
          <strong>Định dạng hỗ trợ tự động:</strong>
          <code>ip:port:user:pass</code> · <code>user:pass@ip:port</code> ·
          <code>http://user:pass@ip:port</code> · <code>socks5://user:pass@ip:port</code> ·
          <code>socks4://ip:port</code> · Hoặc bấm nút bên dưới để tự xoay vòng kho US/Canada!
        </div>

        <div style="display: flex; flex-direction: column; gap: 6px">
          <button
            type="button"
            class="btn"
            style="width: 100%; font-weight: 700; border-color: rgba(245, 158, 11, 0.45); color: var(--warning)"
            :disabled="saving"
            @click="setQuickMode('DIRECT')"
          >
            🏠 Bỏ chọn Proxy — Cho Ních Này Chạy Trực Tiếp Bằng IP Của Mình
          </button>
          <button
            type="button"
            class="btn"
            style="width: 100%; font-weight: 700"
            :disabled="saving"
            @click="setQuickMode('AUTO_US_CA')"
          >
            🇺🇸🇨🇦 Cho Ních Này Chạy Xoay Vòng Tự Động Kho Proxy US &amp; Canada
          </button>
        </div>

        <div v-if="statusText" class="acc-status-box" :class="{ 'is-error': statusIsError }">
          {{ statusText }}
        </div>

        <div class="row" style="gap: 8px; margin-top: 2px">
          <button type="button" class="btn" :disabled="testing || saving" @click="testProxy">
            {{ testing ? "⏳..." : "📡 Check IP & Quốc gia" }}
          </button>
          <button
            type="button"
            class="btn btn-primary"
            style="flex: 1; font-weight: 800"
            :disabled="saving || testing"
            @click="saveProxy"
          >
            {{ saving ? "⏳ Đang lưu & kiểm tra IP Quốc gia..." : "💾 Lưu & Áp dụng Proxy cho Ních này" }}
          </button>
          <button
            type="button"
            class="btn btn-danger"
            :disabled="saving || testing"
            title="Gỡ Proxy riêng khỏi ních này"
            @click="clearProxy"
          >
            🗑 Gỡ Proxy
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import { useAppState } from "../composables/useAppState";
import { useStudioApi } from "../composables/useStudioApi";
import type { AccountProxyInfo, MuseAccountItem } from "../types/accounts";

const props = defineProps<{
  open: boolean;
  account: MuseAccountItem | null;
}>();

const emit = defineEmits<{
  (e: "close"): void;
  (e: "updated"): void;
}>();

const { request } = useStudioApi();
const { pushToast } = useAppState();

const proxyInputRef = ref<HTMLInputElement | null>(null);
const proxyValue = ref("");
const testing = ref(false);
const saving = ref(false);
const statusText = ref("");
const statusIsError = ref(false);

const subtitleText = computed(() => {
  if (!props.account) {
    return "Định tuyến 100% Chrome của ních qua IP quốc tế & chống rò rỉ WebRTC/DNS";
  }
  const label = props.account.name || props.account.email || props.account.id;
  return `Ních: ${label} (Profile Chrome :${props.account.cdp_port || 9225}) — Mỗi ních chạy IP độc lập`;
});

function formatProxyTestSummary(res?: AccountProxyInfo | null): string {
  if (!res || !res.ok) {
    return `🔴 Lỗi kết nối Proxy: ${res?.error || "Không phản hồi"}`;
  }
  const flag = res.flag || "🌍";
  const country = res.country || res.countryCode || "Quốc tế";
  const ispPart = res.isp ? ` · ${res.isp}` : "";
  const msPart = res.latencyMs ? ` · ${res.latencyMs}ms` : "";
  return `🟢 Proxy LIVE: ${flag} ${country} — IP: ${res.ip}${ispPart}${msPart}`;
}

watch(
  () => [props.open, props.account?.id] as const,
  async ([isOpen]) => {
    if (!isOpen || !props.account) return;
    proxyValue.value = props.account.proxy || "";
    const pInfo = props.account.proxy_info;
    if (pInfo && (pInfo.ip || pInfo.error)) {
      statusText.value = formatProxyTestSummary(pInfo);
      statusIsError.value = !pInfo.ok;
    } else {
      statusText.value = "";
      statusIsError.value = false;
    }
    await nextTick();
    proxyInputRef.value?.focus();
  }
);

async function testProxy() {
  const clean = proxyValue.value.trim();
  if (!clean) {
    pushToast("Vui lòng nhập Proxy trước khi kiểm tra (VD: ip:port:user:pass)!", "error");
    return;
  }
  testing.value = true;
  try {
    const res = await request<AccountProxyInfo>("/admin/proxy/test", {
      method: "POST",
      body: { proxy: clean },
      silentError: true,
    });
    const info: AccountProxyInfo = res.data || { ok: false, error: res.error || "Không phản hồi" };
    statusText.value = formatProxyTestSummary(info);
    statusIsError.value = !info.ok;
    pushToast(statusText.value, info.ok ? "success" : "error");
  } finally {
    testing.value = false;
  }
}

async function saveProxy() {
  if (!props.account) return;
  const rawProxy = proxyValue.value.trim();
  saving.value = true;
  try {
    const res = await request<{ proxy_test?: AccountProxyInfo }>(
      `/admin/accounts/${encodeURIComponent(props.account.id)}/proxy`,
      {
        method: "POST",
        body: { proxy: rawProxy, autoTest: Boolean(rawProxy) },
      }
    );
    if (!res.ok) return;
    emit("updated");
    const pt = res.data?.proxy_test;
    if (pt) {
      statusText.value = formatProxyTestSummary(pt);
      statusIsError.value = !pt.ok;
    }
    if (rawProxy.toUpperCase() === "DIRECT") {
      pushToast("🏠 Đã bỏ chọn Proxy — Ních này chạy trực tiếp bằng IP của máy bạn!", "success");
      emit("close");
    } else if (rawProxy) {
      if (pt && !pt.ok) {
        pushToast(`Đã lưu Proxy nhưng kiểm tra kết nối báo lỗi: ${pt.error || "Lỗi"}`, "error");
      } else {
        pushToast(
          pt
            ? `🌍 Đã gắn Proxy thành công! ${formatProxyTestSummary(pt)}`
            : "🌍 Đã lưu Proxy cho tài khoản!",
          "success"
        );
        emit("close");
      }
    } else {
      pushToast("🏠 Đã gỡ Proxy riêng khỏi tài khoản này.", "info");
      emit("close");
    }
  } finally {
    saving.value = false;
  }
}

async function setQuickMode(mode: "DIRECT" | "AUTO_US_CA") {
  proxyValue.value = mode;
  await saveProxy();
}

async function clearProxy() {
  if (!props.account) return;
  saving.value = true;
  try {
    const res = await request(`/admin/accounts/${encodeURIComponent(props.account.id)}/proxy`, {
      method: "POST",
      body: { proxy: "", autoTest: false },
    });
    if (res.ok) {
      proxyValue.value = "";
      emit("updated");
      emit("close");
      pushToast("🗑 Đã gỡ Proxy riêng khỏi tài khoản.", "info");
    }
  } finally {
    saving.value = false;
  }
}
</script>
