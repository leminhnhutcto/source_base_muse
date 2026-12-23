<template>
  <div v-if="open" class="modal-backdrop" @click.self="$emit('close')">
    <div class="modal-box" style="max-width: 660px; width: 95vw">
      <div class="acc-modal-header">
        <div class="acc-modal-header-left">
          <span class="acc-modal-badge-icon">🌍</span>
          <div>
            <div class="acc-modal-title">GẮN PROXY HÀNG LOẠT CHO DÀN NÍCH MUSE.AI</div>
            <div class="acc-modal-sub">
              Gắn mỗi tài khoản 1 IP quốc tế riêng (Mỹ / Singapore / Nhật / Hàn / Châu Âu...) vượt chặn quốc gia
            </div>
          </div>
        </div>
        <button class="btn btn-sm" type="button" @click="$emit('close')">✕ Đóng</button>
      </div>

      <div class="acc-modal-body">
        <div>
          <label class="acc-field-label">
            🛡️ Proxy mặc định dùng chung (Fallback cho ních chưa gắn Proxy riêng - Để trống nếu không dùng):
          </label>
          <div class="row" style="gap: 6px">
            <input
              v-model="globalProxy"
              type="text"
              style="flex: 1"
              placeholder="VD: ip:port:user:pass hoặc socks5://user:pass@ip:port"
            />
            <button
              type="button"
              class="btn btn-sm"
              style="flex-shrink: 0"
              :disabled="testingGlobal"
              @click="testGlobalProxy"
            >
              {{ testingGlobal ? "⏳..." : "📡 Check IP" }}
            </button>
          </div>
        </div>

        <div>
          <div class="row" style="justify-content: space-between; margin-bottom: 4px">
            <label class="acc-field-label" style="margin-bottom: 0">
              📋 Danh sách Proxy riêng từng ních (1 dòng = 1 Proxy):
            </label>
            <select v-model="assignMode" class="acc-compact-select" style="width: 245px">
              <option value="all">Gắn lần lượt từ Ních #1 → hết danh sách</option>
              <option value="round-robin">Xoay vòng chia đều cho tất cả Ních</option>
              <option value="empty-only">Chỉ gắn cho Ních chưa có Proxy riêng</option>
            </select>
          </div>
          <textarea
            v-model="proxiesText"
            rows="6"
            placeholder="104.28.12.10:8080:user1:pass1&#10;104.28.12.11:8080:user2:pass2&#10;socks5://user3:pass3@45.76.100.20:1080&#10;http://user4:pass4@139.180.55.12:3128"
          ></textarea>
        </div>

        <div v-if="statusText" class="acc-status-box" :class="{ 'is-error': statusIsError }">
          {{ statusText }}
        </div>

        <div class="row" style="gap: 8px">
          <button
            type="button"
            class="btn btn-primary"
            style="flex: 1; padding: 9px 14px; font-weight: 800"
            :disabled="applying || checkingAll"
            @click="applyBulkProxy"
          >
            {{ applying ? "⏳ Đang gắn Proxy cho dàn ních..." : "⚡ Lưu & Gắn Proxy Hàng Loạt Ngay" }}
          </button>
          <button
            type="button"
            class="btn"
            :disabled="applying || checkingAll"
            @click="checkAllProxiedAccounts"
          >
            {{ checkingAll ? checkProgressLabel : "📡 Check IP Tất Cả Ních Có Proxy" }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from "vue";
import { useAppState } from "../composables/useAppState";
import { useStudioApi } from "../composables/useStudioApi";
import type { AccountProxyInfo, MuseAccountItem } from "../types/accounts";

const props = defineProps<{
  open: boolean;
  accounts: MuseAccountItem[];
  globalFallbackProxy: string;
}>();

const emit = defineEmits<{
  (e: "close"): void;
  (e: "updated"): void;
}>();

const { request } = useStudioApi();
const { pushToast } = useAppState();

const globalProxy = ref("");
const proxiesText = ref("");
const assignMode = ref<"all" | "round-robin" | "empty-only">("all");
const applying = ref(false);
const testingGlobal = ref(false);
const checkingAll = ref(false);
const checkProgressLabel = ref("⏳ Đang Check IP...");
const statusText = ref("");
const statusIsError = ref(false);

watch(
  () => props.open,
  (isOpen) => {
    if (!isOpen) return;
    globalProxy.value = props.globalFallbackProxy || "";
    if (!proxiesText.value.trim()) {
      const existing = props.accounts
        .map((a) => String(a.proxy || "").trim())
        .filter((p) => p && p.toUpperCase() !== "DIRECT" && p.toUpperCase() !== "AUTO_US_CA");
      if (existing.length > 0) {
        proxiesText.value = existing.join("\n");
      }
    }
    statusText.value = "";
    statusIsError.value = false;
  }
);

async function testGlobalProxy() {
  const clean = globalProxy.value.trim();
  if (!clean) {
    pushToast("Vui lòng nhập Proxy trước khi kiểm tra!", "error");
    return;
  }
  testingGlobal.value = true;
  try {
    const res = await request<AccountProxyInfo>("/admin/proxy/test", {
      method: "POST",
      body: { proxy: clean },
      silentError: true,
    });
    const info = res.data;
    if (info?.ok) {
      pushToast(
        `🟢 Proxy LIVE: ${info.flag || "🌍"} ${info.country || info.countryCode || "Quốc tế"} — IP: ${info.ip}${info.latencyMs ? ` · ${info.latencyMs}ms` : ""}`,
        "success"
      );
    } else {
      pushToast(`🔴 Lỗi kết nối Proxy: ${info?.error || res.error || "Không phản hồi"}`, "error");
    }
  } finally {
    testingGlobal.value = false;
  }
}

async function applyBulkProxy() {
  applying.value = true;
  statusIsError.value = false;
  try {
    const res = await request<{ assigned?: number; totalAccounts?: number }>(
      "/admin/accounts/bulk-proxy",
      {
        method: "POST",
        body: {
          globalFallbackProxy: globalProxy.value.trim(),
          proxies: proxiesText.value,
          mode: assignMode.value,
        },
        silentError: true,
      }
    );
    if (!res.ok) {
      statusIsError.value = true;
      statusText.value = `❌ ${res.error || "Lỗi gắn Proxy hàng loạt"}`;
      pushToast(res.error || "Lỗi gắn Proxy hàng loạt", "error");
      return;
    }
    emit("updated");
    const assigned = Number(res.data?.assigned || 0);
    const total = Number(res.data?.totalAccounts || props.accounts.length);
    const msg =
      assigned > 0
        ? `✅ Đã gắn Proxy riêng thành công cho ${assigned}/${total} ních Muse.ai!${
            globalProxy.value.trim() ? " (Đã lưu thêm Proxy mặc định dùng chung)" : ""
          }`
        : globalProxy.value.trim()
        ? "✅ Đã lưu Proxy mặc định dùng chung cho toàn bộ ních!"
        : "Đã cập nhật cấu hình Proxy.";
    statusText.value = `${msg}\n💡 Bấm nút [📡 Check IP Tất Cả Ních Có Proxy] bên dưới để xác nhận quốc gia & độ trễ của từng ních.`;
    pushToast(msg, "success");
  } finally {
    applying.value = false;
  }
}

async function checkAllProxiedAccounts() {
  const targets = props.accounts.filter((a) => Boolean(a.proxy || a.using_global_proxy));
  if (!targets.length) {
    pushToast("Chưa có ních nào gắn Proxy để kiểm tra IP!", "error");
    return;
  }
  checkingAll.value = true;
  checkProgressLabel.value = `⏳ Đang Check IP (0/${targets.length})...`;
  let okCount = 0;
  let failCount = 0;
  let done = 0;
  const lines: string[] = [];
  let cursor = 0;
  const concurrency = Math.min(4, targets.length);

  const worker = async () => {
    while (cursor < targets.length) {
      const acc = targets[cursor++];
      const res = await request<AccountProxyInfo>(
        `/admin/accounts/${encodeURIComponent(acc.id)}/test-proxy`,
        { method: "POST", silentError: true }
      );
      const r = res.data;
      if (res.ok && r?.ok) {
        okCount += 1;
        lines.push(
          `🟢 [${acc.name || acc.email || acc.id}]: ${r.flag || "🌍"} ${r.country || r.countryCode || ""} (${r.ip} · ${r.latencyMs || 0}ms)`
        );
      } else {
        failCount += 1;
        lines.push(`🔴 [${acc.name || acc.email || acc.id}]: Lỗi — ${r?.error || res.error || "Thất bại"}`);
      }
      done += 1;
      checkProgressLabel.value = `⏳ Đang Check IP (${done}/${targets.length})...`;
    }
  };

  try {
    await Promise.all(Array.from({ length: concurrency }, () => worker()));
    emit("updated");
    const summary = `📡 Kiểm tra Proxy hoàn tất: 🟢 ${okCount} LIVE · 🔴 ${failCount} Lỗi`;
    statusIsError.value = okCount === 0 && failCount > 0;
    statusText.value = `${summary}\n${lines.join("\n")}`;
    pushToast(summary, okCount === 0 && failCount > 0 ? "error" : "success");
  } finally {
    checkingAll.value = false;
  }
}
</script>
