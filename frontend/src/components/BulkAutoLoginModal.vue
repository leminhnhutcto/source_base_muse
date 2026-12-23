<template>
  <div v-if="open" class="modal-backdrop" @click.self="$emit('close')">
    <div class="modal-box" style="max-width: 960px; width: 96vw">
      <div class="acc-modal-header">
        <div class="acc-modal-header-left">
          <span class="acc-modal-badge-icon">🚀</span>
          <div>
            <div class="acc-modal-title">
              TỰ ĐỘNG ĐĂNG NHẬP TÀI KHOẢN MUSE.AI HÀNG LOẠT (TỐI ĐA 10 LUỒNG)
            </div>
            <div class="acc-modal-sub">
              Tự nhận diện mọi kiểu Link nhận mã Mail (<strong>email|link_nhận_mã</strong> ·
              <strong>Link Web Lấy Mã chung</strong> · <strong>Hotmail OAuth2</strong> ·
              <strong>email|pass|2fa</strong>) · Gắn <strong>1 Proxy riêng / 1 Ních</strong>
            </div>
          </div>
        </div>
        <button class="btn btn-sm" type="button" @click="$emit('close')">✕ Đóng</button>
      </div>

      <div class="acc-modal-body">
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 8px; align-items: end">
          <div>
            <label class="acc-field-label">⚡ Số luồng mở song song (Tối đa 10):</label>
            <select v-model.number="concurrency" style="font-weight: 700">
              <option v-for="n in 10" :key="n" :value="n">
                {{ n }} luồng Chrome{{ n === 5 ? " (Mượt nhất)" : n === 10 ? " (Tối đa)" : "" }}
              </option>
            </select>
          </div>

          <div>
            <label class="acc-field-label">🌐 Chế độ đăng nhập:</label>
            <select v-model="provider" style="font-weight: 700">
              <option value="muse_direct">🌐 Trực tiếp Muse.ai (Mã 2FA / Link Hộp thư OTP)</option>
              <option value="facebook">📘 Qua Facebook (Tùy chọn phụ)</option>
              <option value="instagram">📸 Qua Instagram (Tùy chọn phụ)</option>
            </select>
          </div>

          <div>
            <label class="acc-field-label">🏷️ Tiền tố tên ních (Tùy chọn):</label>
            <input v-model="namePrefix" type="text" placeholder="VD: Nhóm tài khoản #1 (Để trống tự đặt)" />
          </div>

          <div>
            <label class="acc-field-label">⏱️ Thời gian chờ mỗi ních (giây):</label>
            <input v-model.number="timeoutSec" type="number" min="60" max="360" />
          </div>
        </div>

        <div
          style="
            display: flex;
            align-items: center;
            gap: 8px;
            flex-wrap: wrap;
            padding: 7px 10px;
            border-radius: 10px;
            border: 1px dashed rgba(16, 185, 129, 0.4);
            background: rgba(16, 185, 129, 0.06);
          "
        >
          <label class="acc-field-label" style="margin: 0; white-space: nowrap; font-weight: 800">
            📩 Link Web Nhận Mã Mail (Tùy chọn):
          </label>
          <input
            v-model="sharedMailUrl"
            type="text"
            style="flex: 1; min-width: 240px; height: 30px; font-family: Consolas, monospace; font-size: 11.8px"
            placeholder="VD: https://hop-thu.example/inbox?email={email} hoặc bất kỳ web đọc mail nào"
          />
        </div>

        <div style="display: grid; grid-template-columns: 1.85fr 1.15fr; gap: 10px">
          <div style="display: flex; flex-direction: column; gap: 4px; min-width: 0">
            <div class="row" style="justify-content: space-between; gap: 6px">
              <label class="acc-field-label" style="margin-bottom: 0">
                📋 Danh sách Tài khoản (<code>email|link_nhận_mã</code> · <code>email|pass|2fa</code>):
              </label>
              <div class="row" style="gap: 5px">
                <button
                  type="button"
                  class="btn btn-xs"
                  title="Nạp toàn bộ tài khoản đang bị DIE đã lưu thông tin đăng nhập"
                  @click="loadSavedLogins({ onlyDead: true })"
                >
                  📂 Nạp Ních DIE Đã Lưu
                </button>
                <button
                  type="button"
                  class="btn btn-xs"
                  title="Nạp toàn bộ danh sách tài khoản đã lưu trong Kho"
                  @click="loadSavedLogins({ includeAllVault: true })"
                >
                  💾 Kho Đã Lưu
                </button>
                <span class="badge badge-success">{{ parseSummaryText }}</span>
              </div>
            </div>
            <textarea
              v-model="linesText"
              rows="6"
              spellcheck="false"
              style="font-family: Consolas, monospace; font-size: 12px; line-height: 1.45"
              placeholder="taikhoan1@domain.site|https://web-nhan-ma.example/inbox?email=taikhoan1%40domain.site&#10;taikhoan2@outlook.com|x|REFRESH_TOKEN_OUTLOOK|CLIENT_ID&#10;taikhoan3@example.com|MatKhau123|MA2FA16KYTU"
              @paste="onPasteLines"
            ></textarea>
          </div>

          <div style="display: flex; flex-direction: column; gap: 4px; min-width: 0">
            <div class="row" style="justify-content: space-between; gap: 6px">
              <label class="acc-field-label" style="margin-bottom: 0">
                🌍 Gắn Proxy riêng từng ních (Dòng 1 → Ních 1):
              </label>
              <span class="badge" :class="proxyCount > 0 ? 'badge-success' : ''">
                {{ proxyCount > 0 ? `🌍 Đã gắn: ${proxyCount} Proxy riêng` : "🇺🇸🇨🇦 Tự cấp riêng từ Kho" }}
              </span>
            </div>
            <textarea
              v-model="proxiesText"
              rows="6"
              spellcheck="false"
              style="font-family: Consolas, monospace; font-size: 11.5px; line-height: 1.45"
              placeholder="Dán mỗi dòng 1 Proxy (Dòng 1 gắn cố định vào Ních 1...):&#10;104.28.12.10:8080:user1:pass1&#10;104.28.12.11:8080:user2:pass2&#10;&#10;(Để trống: Tool tự lấy & gắn cố định mỗi ních 1 Proxy US/CA từ Kho!)"
            ></textarea>
          </div>
        </div>

        <div class="row" style="justify-content: space-between; gap: 10px">
          <div class="row" style="gap: 8px">
            <label class="acc-pill-toggle">
              <input v-model="closeAfterSuccess" type="checkbox" />
              <span>✅ Tự đóng Chrome khi lưu Cookie LIVE</span>
            </label>
            <label class="acc-pill-toggle">
              <input v-model="strictOneProxyPerAccount" type="checkbox" />
              <span>🔒 1 Proxy riêng = 1 Ních (Không trùng IP)</span>
            </label>
            <label
              class="acc-pill-toggle"
              style="border-color: rgba(245, 158, 11, 0.45); background: rgba(245, 158, 11, 0.08)"
            >
              <input
                type="checkbox"
                :checked="autoBuffInviteOnLogin"
                @change="$emit('update:autoBuffInviteOnLogin', ($event.target as HTMLInputElement).checked)"
              />
              <span style="color: var(--warning); font-weight: 700">
                🎁 Tự chạy ngầm Buff Mã Mời chéo khi đăng nhập xong
              </span>
            </label>
          </div>

          <div class="row" style="gap: 7px">
            <button
              type="button"
              class="btn"
              style="border-color: rgba(245, 158, 11, 0.45); color: var(--warning); font-weight: 700"
              @click="$emit('open-invite-buff')"
            >
              🎁 Buff Mã Mời Đàn Ních
            </button>
            <button type="button" class="btn" :disabled="Boolean(status.running)" @click="clearList">
              🧹 Xóa danh sách
            </button>
            <button
              v-if="!status.running && retryableCount > 0"
              type="button"
              class="btn"
              style="color: var(--warning); border-color: rgba(245, 158, 11, 0.45); font-weight: 700"
              :disabled="starting"
              @click="retryFailed"
            >
              🔄 Chạy lại {{ retryableCount }} Ních Lỗi
            </button>
            <button
              v-if="status.running"
              type="button"
              class="btn btn-danger"
              style="font-weight: 700"
              @click="stopRun"
            >
              ⏹ Dừng Đăng Nhập Hàng Loạt
            </button>
            <button
              type="button"
              class="btn btn-primary"
              style="padding: 8px 16px; font-weight: 800"
              :disabled="Boolean(status.running) || starting"
              @click="startRun"
            >
              {{
                status.running
                  ? `⏳ Đang chạy ${status.runningCount || status.activeWorkers || 0}/${status.concurrency || concurrency} luồng (${status.completed || 0}/${status.total || 0})...`
                  : starting
                  ? "⏳ Đang gắn Proxy riêng & mở các luồng..."
                  : "🚀 Bắt đầu Mở Luồng & Đăng Nhập Muse.ai"
              }}
            </button>
          </div>
        </div>

        <div v-if="(status.total || 0) > 0" style="display: flex; flex-direction: column; gap: 7px">
          <div class="row" style="justify-content: space-between; gap: 8px">
            <div class="row" style="gap: 6px">
              <span class="badge">Tổng: <strong>{{ status.total || 0 }}</strong></span>
              <span class="badge" style="background: var(--accent-soft); color: var(--accent)">
                🚀 Đang mở: <strong>{{ status.runningCount || status.activeWorkers || 0 }}</strong> luồng
              </span>
              <span class="badge badge-success">🟢 Thành công: <strong>{{ status.succeeded || 0 }}</strong></span>
              <span v-if="(status.waitingManual || 0) > 0" class="badge badge-warning">
                ⏸️ Chờ tay: <strong>{{ status.waitingManual }}</strong>
              </span>
              <span class="badge badge-danger">🔴 Lỗi: <strong>{{ status.failed || 0 }}</strong></span>
            </div>
            <span style="font-size: 12px; font-weight: 800">
              {{ progressPct }}% ({{ status.completed || 0 }}/{{ status.total || 0 }})
            </span>
          </div>

          <div class="acc-mini-progress-track" style="height: 7px">
            <div class="acc-mini-progress-fill" :style="{ width: `${progressPct}%` }"></div>
          </div>

          <div class="acc-modal-table-scroll" style="max-height: 260px">
            <table>
              <thead>
                <tr>
                  <th style="width: 34px">#</th>
                  <th style="width: 190px">Email / Tài khoản</th>
                  <th style="width: 86px">2FA / OTP</th>
                  <th style="width: 155px">🌍 Proxy gắn riêng</th>
                  <th style="width: 112px">Luồng / Cổng</th>
                  <th>Trạng thái trực tiếp</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="it in status.items || []" :key="it.index">
                  <td><strong>{{ it.index }}</strong></td>
                  <td style="font-family: Consolas, monospace; font-size: 11.8px; font-weight: 700; word-break: break-all">
                    {{ it.loginId }}
                  </td>
                  <td>
                    <span v-if="it.hasTwoFa" class="badge badge-success">🔐 2fa.live</span>
                    <span
                      v-else-if="it.loginMode === 'likemmo_hotmail_otp' || it.inboxProvider === 'likemmo.tech'"
                      class="badge"
                      style="background: var(--accent-soft); color: var(--accent)"
                    >
                      📨 Hotmail OTP
                    </span>
                    <span
                      v-else-if="it.hasInboxUrl"
                      class="badge"
                      style="background: var(--accent-soft); color: var(--accent)"
                      :title="it.inboxUrl || ''"
                    >
                      📩 Link OTP
                    </span>
                    <span v-else class="badge">Không</span>
                  </td>
                  <td>
                    <span
                      v-if="it.proxyLabel"
                      class="badge badge-success"
                      style="max-width: 148px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; display: inline-block"
                      :title="it.assignedProxy || it.proxyLabel"
                    >
                      {{ it.proxyLabel }}
                    </span>
                    <span v-else class="badge">🇺🇸🇨🇦 Cấp riêng</span>
                  </td>
                  <td>
                    <span v-if="it.cdpPort && it.cdpPort > 0" class="badge">
                      Luồng #{{ (it.workerSlot !== undefined && it.workerSlot >= 0 ? it.workerSlot : 0) + 1 }} · :{{ it.cdpPort }}
                    </span>
                    <span v-else-if="it.workerSlot !== undefined && it.workerSlot >= 0" class="badge">
                      Luồng #{{ it.workerSlot + 1 }}
                    </span>
                    <span v-else style="color: var(--text-muted)">—</span>
                  </td>
                  <td :style="rowStepStyle(it)">{{ it.stepText || "" }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useAppState } from "../composables/useAppState";
import { useStudioApi } from "../composables/useStudioApi";
import type { BulkAutoLoginItem, BulkAutoLoginStatus } from "../types/accounts";

const props = defineProps<{
  open: boolean;
  status: BulkAutoLoginStatus;
  autoBuffInviteOnLogin: boolean;
}>();

const emit = defineEmits<{
  (e: "close"): void;
  (e: "update:autoBuffInviteOnLogin", val: boolean): void;
  (e: "status-updated", status: BulkAutoLoginStatus): void;
  (e: "start-polling"): void;
  (e: "stop-polling"): void;
  (e: "open-invite-buff"): void;
  (e: "refresh-accounts"): void;
}>();

const { request } = useStudioApi();
const { pushToast } = useAppState();

const DRAFT_KEY = "mega_tool_bulk_login_draft_v1";

const concurrency = ref(5);
const provider = ref("muse_direct");
const namePrefix = ref("");
const timeoutSec = ref(180);
const sharedMailUrl = ref("");
const linesText = ref("");
const proxiesText = ref("");
const closeAfterSuccess = ref(true);
const strictOneProxyPerAccount = ref(true);
const starting = ref(false);

try {
  const saved = JSON.parse(localStorage.getItem(DRAFT_KEY) || "null");
  if (saved && typeof saved === "object") {
    if (saved.linesText) linesText.value = String(saved.linesText);
    if (saved.sharedMailUrl) sharedMailUrl.value = String(saved.sharedMailUrl);
    if (saved.proxiesText) proxiesText.value = String(saved.proxiesText);
  }
} catch {
  // ignore
}

watch([linesText, sharedMailUrl, proxiesText], () => {
  try {
    localStorage.setItem(
      DRAFT_KEY,
      JSON.stringify({
        linesText: linesText.value,
        sharedMailUrl: sharedMailUrl.value,
        proxiesText: proxiesText.value,
      })
    );
  } catch {
    // ignore
  }
});

function splitCredentialLines(raw: string): string[] {
  return String(raw || "")
    .replace(/\r\n|\r|[\u2028\u2029\u0085\v\f]/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#") && !l.startsWith("//"));
}

const parseSummaryText = computed(() => {
  const lines = splitCredentialLines(linesText.value);
  let validCnt = 0;
  let twoFaCnt = 0;
  let inboxCnt = 0;
  let hotmailCnt = 0;
  const hasShared = /^https?:\/\/[^\s|]+/i.test(sharedMailUrl.value.trim());

  const isInboxTok = (tok: string) =>
    /^https?:\/\/[^\s|]+/i.test(tok) && !/2fa\.live\/tok\//i.test(tok);
  const isMsOAuth = (tok: string) =>
    tok.length >= 22 &&
    !tok.includes("@") &&
    !/^https?:\/\//i.test(tok) &&
    (/^M\.[A-Za-z0-9_.*!$-]{18,}/.test(tok) || /^[01]\.A[A-Za-z0-9_.*!$-]{28,}/.test(tok));
  const isUuid = (tok: string) =>
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(tok);

  for (const line of lines) {
    const parts = line.includes("|")
      ? line.split("|").map((p) => p.trim()).filter(Boolean)
      : line.includes("\t")
      ? line.split("\t").map((p) => p.trim()).filter(Boolean)
      : [line];
    if (!parts.length) continue;
    if (parts.length === 1 && (isInboxTok(parts[0]) || (parts[0].includes("@") && hasShared))) {
      validCnt += 1;
      inboxCnt += 1;
      continue;
    }
    if (parts[0] && (parts[1] || (parts[0].includes("@") && hasShared))) {
      validCnt += 1;
      if (parts[0].includes("@") && (parts.slice(1).some(isMsOAuth) || parts.slice(2).some(isUuid))) {
        hotmailCnt += 1;
        continue;
      }
      if (parts.slice(1).some(isInboxTok) || hasShared) inboxCnt += 1;
      const has2fa = parts.slice(1).some((tok) => {
        if (isInboxTok(tok)) return false;
        const clean = tok.replace(/[\s\-=]+/g, "");
        return (
          /^otpauth:\/\//i.test(tok) ||
          /^\d{6,8}$/.test(clean) ||
          (/^[A-Za-z2-7]{12,64}$/.test(clean) && !tok.includes("@") && !tok.includes(":"))
        );
      });
      if (has2fa) twoFaCnt += 1;
    }
  }
  return `📋 Đã nhận: ${validCnt} ních (${twoFaCnt} 2FA · ${hotmailCnt} Hotmail OTP · ${inboxCnt} Link Mail)`;
});

const proxyCount = computed(() => {
  return String(proxiesText.value || "")
    .split(/\r\n|\r|\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#"))
    .join("\n")
    .split(/[\s,;]+/)
    .map((s) => s.trim())
    .filter(Boolean).length;
});

const retryableCount = computed(
  () => Number(props.status.failed || 0) + Number(props.status.cancelled || 0)
);

const progressPct = computed(() => {
  const t = Number(props.status.total || 0);
  const c = Number(props.status.completed || 0);
  return t > 0 ? Math.min(100, Math.round((c / t) * 100)) : 0;
});

function rowStepStyle(it: BulkAutoLoginItem) {
  if (it.status === "success") return "color: var(--success); font-weight: 800; font-size: 12px";
  if (it.status === "error") return "color: var(--danger); font-weight: 700; font-size: 12px";
  if (it.waitingManual) return "color: var(--warning); font-weight: 800; font-size: 12px";
  if (it.status === "running") return "color: var(--accent); font-weight: 700; font-size: 12px";
  return "color: var(--text-muted); font-size: 12px";
}

function onPasteLines() {
  // Let v-model update first
}

function clearList() {
  linesText.value = "";
  sharedMailUrl.value = "";
  proxiesText.value = "";
  emit("status-updated", { running: false, total: 0, items: [] });
}

async function loadSavedLogins(opts: {
  accountIds?: string[];
  onlyDead?: boolean;
  includeAllVault?: boolean;
  autoStart?: boolean;
}) {
  const res = await request<{
    matchedCount?: number;
    missingCount?: number;
    linesText?: string;
    sharedMailUrl?: string;
  }>("/admin/accounts/saved-logins", {
    method: "POST",
    body: {
      accountIds: opts.accountIds || [],
      onlyDead: Boolean(opts.onlyDead),
      includeAllVault: Boolean(opts.includeAllVault),
    },
  });
  if (!res.ok) return null;
  const data = res.data;
  if (!data || !data.matchedCount || !data.linesText) {
    pushToast(
      opts.onlyDead
        ? "Hiện chưa có ních DIE nào đã lưu thông tin đăng nhập trong Kho!"
        : "Kho đăng nhập hiện chưa có tài khoản lưu sẵn!",
      "error"
    );
    return data || null;
  }
  linesText.value = data.linesText;
  if (data.sharedMailUrl && !sharedMailUrl.value.trim()) {
    sharedMailUrl.value = data.sharedMailUrl;
  }
  if (opts.autoStart && !props.status.running) {
    setTimeout(() => startRun(), 80);
  } else {
    pushToast(
      `📂 Đã nạp ${data.matchedCount} tài khoản đã lưu${
        data.missingCount ? ` (${data.missingCount} ních Cookie cũ chưa có thông tin lưu)` : ""
      }!`,
      "success"
    );
  }
  return data;
}

async function startRun() {
  if (!linesText.value.trim()) {
    pushToast("Vui lòng dán danh sách tài khoản (email|link_mail hoặc id|pass|2fa)!", "error");
    return;
  }
  starting.value = true;
  try {
    const res = await request<BulkAutoLoginStatus>("/admin/accounts/bulk-auto-login/start", {
      method: "POST",
      body: {
        linesText: linesText.value.trim(),
        sharedMailUrl: sharedMailUrl.value.trim(),
        concurrency: Math.max(1, Math.min(10, Number(concurrency.value || 5))),
        provider: provider.value,
        proxiesText: proxiesText.value.trim(),
        strictOneProxyPerAccount: strictOneProxyPerAccount.value,
        namePrefix: namePrefix.value.trim(),
        closeAfterSuccess: closeAfterSuccess.value,
        autoBuffInvite: props.autoBuffInviteOnLogin,
        timeoutSec: Math.max(60, Math.min(360, Number(timeoutSec.value || 180))),
      },
    });
    if (res.ok && res.data) {
      emit("status-updated", res.data);
      pushToast(
        `🚀 Đã bắt đầu mở tối đa ${res.data.concurrency || concurrency.value} luồng Chrome để tự đăng nhập ${res.data.total || 0} ních Muse.ai!`,
        "info"
      );
      emit("start-polling");
    }
  } finally {
    starting.value = false;
  }
}

async function stopRun() {
  const res = await request<{ status?: BulkAutoLoginStatus }>(
    "/admin/accounts/bulk-auto-login/stop",
    { method: "POST", body: {} }
  );
  emit("stop-polling");
  if (res.ok && res.data?.status) {
    emit("status-updated", res.data.status);
  }
  emit("refresh-accounts");
  pushToast("⏹ Đã dừng tiến trình đăng nhập hàng loạt.", "info");
}

async function retryFailed() {
  starting.value = true;
  try {
    const res = await request<BulkAutoLoginStatus>("/admin/accounts/bulk-auto-login/retry-failed", {
      method: "POST",
      body: {
        sharedMailUrl: sharedMailUrl.value.trim(),
        concurrency: Math.max(1, Math.min(10, Number(concurrency.value || 5))),
        provider: provider.value,
        closeAfterSuccess: closeAfterSuccess.value,
        timeoutSec: Math.max(60, Math.min(360, Number(timeoutSec.value || 180))),
      },
    });
    if (res.ok && res.data) {
      emit("status-updated", res.data);
      pushToast(`🔄 Đang mở luồng chạy lại ${res.data.total || 0} ních lỗi với Proxy sạch mới!`, "info");
      emit("start-polling");
    }
  } finally {
    starting.value = false;
  }
}

defineExpose({ loadSavedLogins });
</script>
