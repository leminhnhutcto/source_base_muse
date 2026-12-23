<template>
  <div v-if="open" class="modal-backdrop" @click.self="$emit('close')">
    <div class="modal-box" style="max-width: 960px; width: 96vw">
      <div class="acc-modal-header">
        <div class="acc-modal-header-left">
          <span class="acc-modal-badge-icon">🎁</span>
          <div>
            <div class="acc-modal-title">
              BUFF MÃ MỜI MUSE.AI HÀNG LOẠT — CÁC NÍCH TỰ BUFF CHÉO CHẠY NGẦM
            </div>
            <div class="acc-modal-sub">
              Chạy ngầm 100% không mở Chrome · Các ních tự lấy mã mời &amp; tự nhập mã chéo cho nhau
              (<strong>+1 Tỷ Token Muse</strong> cho cả 2 ních) · Có thông báo trực tiếp
            </div>
          </div>
        </div>
        <button class="btn btn-sm" type="button" @click="$emit('close')">✕ Đóng</button>
      </div>

      <div class="acc-modal-body">
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 8px; align-items: end">
          <div>
            <label class="acc-field-label">🔄 Chế độ tự buff mã mời:</label>
            <select v-model="mode" style="font-weight: 700">
              <option value="mutual_ring">🔄 Các ních tự buff chéo vòng tròn đều nhau (Khuyên dùng)</option>
              <option value="target_account">🎯 Ưu tiên dồn buff vào 1 Ních Chính (Đầy 30 lượt tự xoay ních kế)</option>
              <option value="custom_codes">🎟️ Ưu tiên mã mời nhập tay (+ Tự buff chéo phần còn lại)</option>
            </select>
          </div>

          <div v-if="mode === 'target_account'">
            <label class="acc-field-label">🎯 Chọn Ních Chính nhận dồn buff:</label>
            <select v-model="targetAccountId" style="font-weight: 700">
              <option v-if="liveAccounts.length === 0" value="">(Chưa có ních LIVE)</option>
              <option v-for="a in liveAccounts" :key="a.id" :value="a.id">
                🟢 {{ a.name || a.email || a.id }}
                {{
                  a.invite_info?.code
                    ? ` · Mã ${a.invite_info.code} (Còn ${a.invite_info.uses_remaining ?? 30} lượt)`
                    : ""
                }}
              </option>
            </select>
          </div>

          <div>
            <label class="acc-field-label">⚡ Số luồng chạy ngầm (Không mở Chrome):</label>
            <select v-model.number="concurrency" style="font-weight: 700">
              <option :value="2">2 luồng ngầm</option>
              <option :value="4">4 luồng ngầm</option>
              <option :value="6">6 luồng ngầm (Nhanh &amp; Ổn định nhất)</option>
              <option :value="8">8 luồng ngầm</option>
              <option :value="10">10 luồng ngầm (Tối đa)</option>
            </select>
          </div>
        </div>

        <div>
          <div class="row" style="justify-content: space-between; margin-bottom: 4px">
            <label class="acc-field-label" style="margin-bottom: 0">
              🎟️ Mã mời bổ sung bên ngoài (Tùy chọn — Để trống để các ních trong tool tự lấy mã buff cho nhau):
            </label>
            <button type="button" class="btn btn-sm" @click="copyAllInviteCodes">
              📋 Copy Tất Cả Mã Mời Đàn Ních
            </button>
          </div>
          <input
            v-model="customCodesText"
            type="text"
            placeholder="Để trống để các ních tự buff cho nhau, hoặc dán thêm mã mời ngoài cách nhau dấu phẩy (VD: E2C0PG, A9K3M2)..."
          />
        </div>

        <div class="row" style="justify-content: space-between; gap: 10px">
          <label class="acc-pill-toggle">
            <input
              type="checkbox"
              :checked="autoBuffInviteOnLogin"
              @change="$emit('update:autoBuffInviteOnLogin', ($event.target as HTMLInputElement).checked)"
            />
            <span>🤖 Tự động chạy ngầm Buff Mã Mời khi đăng nhập ních mới</span>
          </label>

          <div class="row" style="gap: 7px">
            <button
              type="button"
              class="btn"
              style="font-weight: 700"
              :disabled="Boolean(status.running)"
              @click="triggerStart(true)"
            >
              🔍 Quét &amp; Lấy Mã Mời Đàn Ních
            </button>
            <button
              v-if="status.running"
              type="button"
              class="btn btn-danger"
              style="font-weight: 800"
              @click="$emit('stop')"
            >
              ⏹ Dừng Buff Ngầm
            </button>
            <button
              type="button"
              class="btn btn-primary"
              style="padding: 8px 16px; font-weight: 800; background: linear-gradient(135deg, #f59e0b 0%, #d97706 100%); border: none"
              :disabled="Boolean(status.running)"
              @click="triggerStart(false)"
            >
              {{
                status.running
                  ? `⏳ Đang chạy ngầm Buff Mã Mời (${progressPct}%)...`
                  : "🎁 Bắt Đầu Tự Buff Chéo Ngầm Ngay"
              }}
            </button>
          </div>
        </div>

        <div style="display: flex; flex-direction: column; gap: 8px">
          <div class="row" style="justify-content: space-between; gap: 8px">
            <div class="row" style="gap: 6px">
              <span class="badge">Tổng ních LIVE: <strong>{{ status.totalAccounts ?? liveAccounts.length }}</strong></span>
              <span class="badge badge-success">🔑 Có mã mời: <strong>{{ status.codesReadyCount ?? codesReadyCount }}</strong></span>
              <span class="badge" style="background: var(--accent-soft); color: var(--accent)">
                🎁 Buff mới thành công: <strong>{{ status.buffedSuccessCount || 0 }}</strong>
              </span>
              <span class="badge badge-warning">
                💎 Cộng thêm: <strong>+{{ displayBonusBillions }} Tỷ Token</strong>
              </span>
              <span class="badge">✅ Đã buff trước: <strong>{{ actualBuffedCount }}</strong></span>
            </div>
            <span style="font-size: 12px; font-weight: 800">{{ progressPct }}%</span>
          </div>

          <div class="acc-mini-progress-track" style="height: 7px">
            <div
              class="acc-mini-progress-fill"
              style="background: linear-gradient(90deg, #f59e0b, #10b981)"
              :style="{ width: `${progressPct}%` }"
            ></div>
          </div>

          <div
            style="
              padding: 7px 11px;
              border-radius: 8px;
              background: var(--success-soft);
              border: 1px solid rgba(16, 185, 129, 0.3);
              font-size: 12px;
              font-weight: 700;
              color: var(--success);
            "
          >
            {{ status.phaseLabel || "Sẵn sàng chạy ngầm tự buff mã mời chéo giữa các ních Muse.ai" }}
          </div>

          <div
            style="
              max-height: 110px;
              overflow-y: auto;
              padding: 7px 10px;
              border-radius: 8px;
              background: var(--bg-input);
              border: 1px dashed var(--border-strong);
              font-size: 11.5px;
              display: flex;
              flex-direction: column;
              gap: 4px;
            "
          >
            <div v-if="feedLog.length === 0" style="color: var(--text-muted)">
              🔔 Thông báo trực tiếp các cặp ních tự buff mã cho nhau sẽ hiển thị tại đây...
            </div>
            <div
              v-for="item in feedLog.slice(0, 30)"
              :key="item.seq"
              :style="{
                color:
                  item.level === 'success'
                    ? 'var(--success)'
                    : item.level === 'warn' || item.level === 'error'
                    ? 'var(--warning)'
                    : 'var(--text)',
                fontWeight: item.type === 'pair_buffed' || item.type === 'completed' ? 700 : 600,
              }"
            >
              [{{ item.timeStr }}] {{ item.message }}
            </div>
          </div>

          <div class="acc-modal-table-scroll" style="max-height: 245px">
            <table>
              <thead>
                <tr>
                  <th style="width: 36px">#</th>
                  <th style="width: 205px">Tài khoản Muse.ai</th>
                  <th style="width: 155px">🔑 Mã mời của ních</th>
                  <th style="width: 135px">Trạng thái Buff</th>
                  <th>Chi tiết tự buff chéo &amp; Thông báo</th>
                </tr>
              </thead>
              <tbody>
                <tr v-if="rowsToShow.length === 0">
                  <td colspan="5" style="text-align: center; padding: 18px; color: var(--text-muted)">
                    Chưa có ních Muse.ai LIVE nào trong danh sách.
                  </td>
                </tr>
                <tr v-for="it in rowsToShow" :key="it.accountId">
                  <td><strong>{{ it.index }}</strong></td>
                  <td style="font-weight: 700; word-break: break-all">
                    {{ it.accountName }}
                    <div
                      v-if="it.buffedPeersThisRun && it.buffedPeersThisRun > 0"
                      style="font-size: 10.5px; color: var(--success)"
                    >
                      💎 Vừa buff cho +{{ it.buffedPeersThisRun }} ních khác
                    </div>
                  </td>
                  <td>
                    <span
                      v-if="it.ownCode"
                      class="badge badge-success"
                      style="cursor: pointer"
                      title="Bấm để sao chép mã mời"
                      @click="copyCode(it.ownCode)"
                    >
                      🔑 {{ it.ownCode }} ({{ it.useCount || 0 }}/{{ it.maxUses || 30 }})
                    </span>
                    <span v-else class="badge">Chưa quét</span>
                  </td>
                  <td>
                    <span
                      v-if="it.status === 'buffing' || it.status === 'scanning'"
                      class="badge"
                      style="background: var(--accent-soft); color: var(--accent)"
                    >
                      ⏳ Đang xử lý...
                    </span>
                    <span
                      v-else-if="it.actuallyBuffed || (it.useCount || 0) > 0 || it.redeemedCode"
                      class="badge badge-success"
                    >
                      ✅ Đã được buff
                    </span>
                    <span v-else-if="it.status === 'error'" class="badge badge-danger">🔴 Lỗi</span>
                    <span v-else class="badge badge-warning">⏳ 0/{{ it.maxUses || 30 }} chờ buff</span>
                  </td>
                  <td
                    :style="{
                      fontSize: '12px',
                      color:
                        it.status === 'error'
                          ? 'var(--danger)'
                          : it.phase === 'buffed'
                          ? 'var(--success)'
                          : 'var(--text)',
                      fontWeight: it.status === 'error' || it.phase === 'buffed' ? 700 : 400,
                    }"
                  >
                    {{ it.stepText || "" }}
                  </td>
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
import type { InviteBuffItem, InviteBuffStatus, MuseAccountItem } from "../types/accounts";

export interface InviteBuffFeedEntry {
  seq: number;
  timeStr: string;
  type?: string;
  level?: string;
  message: string;
}

const props = defineProps<{
  open: boolean;
  accounts: MuseAccountItem[];
  status: InviteBuffStatus;
  feedLog: InviteBuffFeedEntry[];
  autoBuffInviteOnLogin: boolean;
  defaultMode?: string;
}>();

const emit = defineEmits<{
  (e: "close"): void;
  (e: "update:autoBuffInviteOnLogin", val: boolean): void;
  (
    e: "start",
    payload: {
      mode: string;
      targetAccountId: string;
      customCodesText: string;
      concurrency: number;
      onlyScan: boolean;
    }
  ): void;
  (e: "stop"): void;
}>();

const { pushToast } = useAppState();

const mode = ref(props.defaultMode || "mutual_ring");
const targetAccountId = ref("");
const concurrency = ref(6);
const customCodesText = ref("");

watch(
  () => props.defaultMode,
  (val) => {
    if (val) mode.value = val;
  }
);

const liveAccounts = computed(() =>
  props.accounts.filter((a) => a.status === "live" || a.status === "active")
);

watch(
  liveAccounts,
  (list) => {
    if (!targetAccountId.value && list.length > 0) {
      targetAccountId.value = list[0].id;
    }
  },
  { immediate: true }
);

const codesReadyCount = computed(
  () =>
    liveAccounts.value.filter(
      (a) => a.invite_info?.code && Number(a.invite_info.uses_remaining ?? 30) > 0
    ).length
);

const actualBuffedCount = computed(() => {
  if (props.status.actualBuffedAccountsCount !== undefined) {
    return Number(props.status.actualBuffedAccountsCount || 0);
  }
  return props.accounts.filter(
    (a) => Number(a.invite_info?.use_count || 0) > 0 || Boolean(a.invite_info?.redeemed_code)
  ).length;
});

const displayBonusBillions = computed(() => {
  if (props.status.running) return Number(props.status.tokensBonusBillions || 0);
  const poolB = Number(props.status.totalPoolBonusBillions || 0);
  if (poolB > 0) return poolB;
  return Number(props.status.tokensBonusBillions || 0);
});

const progressPct = computed(() => {
  if (props.status.running) return Number(props.status.progressPct || 8);
  return Number(props.status.totalAccounts || 0) > 0 ? 100 : 0;
});

const rowsToShow = computed<InviteBuffItem[]>(() => {
  if (Array.isArray(props.status.items) && props.status.items.length > 0) {
    return props.status.items;
  }
  return liveAccounts.value.map((a, idx) => {
    const inf = a.invite_info || {};
    const uCnt = Number(inf.use_count || 0);
    const trulyBuffed =
      uCnt > 0 || Boolean(inf.redeemed_code) || Number(inf.buffed_peers_count || 0) > 0;
    return {
      index: idx + 1,
      accountId: a.id,
      accountName: a.name || a.email || a.id,
      email: a.email || "",
      ownCode: inf.code || "",
      usesRemaining: inf.uses_remaining !== undefined ? inf.uses_remaining : Math.max(0, 30 - uCnt),
      maxUses: inf.max_uses || 30,
      useCount: uCnt,
      hasRedeemed: Boolean(inf.has_redeemed_invite_code),
      actuallyBuffed: trulyBuffed,
      redeemedCode: inf.redeemed_code || "",
      redeemWindowExpired: Boolean(inf.redeem_window_expired),
      status: trulyBuffed ? "done" : "idle",
      stepText: trulyBuffed
        ? `✅ Đã được buff (${uCnt}/${inf.max_uses || 30} lượt${
            inf.redeemed_code ? ` · Nhập mã ${inf.redeemed_code}` : ""
          })`
        : inf.code
        ? `⏳ Mã [${inf.code}] đang 0/${inf.max_uses || 30} lượt · Sẵn sàng nhận buff chéo`
        : "Sẵn sàng chạy ngầm tự buff chéo",
    };
  });
});

function triggerStart(onlyScan: boolean) {
  emit("start", {
    mode: mode.value,
    targetAccountId: targetAccountId.value,
    customCodesText: customCodesText.value.trim(),
    concurrency: concurrency.value,
    onlyScan,
  });
}

async function copyAllInviteCodes() {
  const lines = props.accounts
    .filter((a) => a.invite_info?.code)
    .map(
      (a) =>
        `${a.invite_info?.code} | ${a.name || a.email || a.id} | Còn ${
          a.invite_info?.uses_remaining ?? 30
        }/${a.invite_info?.max_uses || 30} lượt`
    );
  if (!lines.length) {
    pushToast("Chưa có mã mời nào được quét! Đang chạy ngầm quét mã mời cho bạn...", "info");
    triggerStart(true);
    return;
  }
  await window.megaToolApi.copyText(lines.join("\n")).catch(() => {
    navigator.clipboard?.writeText(lines.join("\n")).catch(() => {});
  });
  pushToast(`📋 Đã sao chép ${lines.length} mã mời của đàn ních vào bộ nhớ tạm!`, "success");
}

async function copyCode(code: string) {
  await window.megaToolApi.copyText(code).catch(() => {
    navigator.clipboard?.writeText(code).catch(() => {});
  });
  pushToast(`📋 Đã sao chép mã mời: ${code}`, "success");
}
</script>
