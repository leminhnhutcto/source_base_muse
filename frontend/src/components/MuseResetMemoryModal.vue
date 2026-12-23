<template>
  <div v-if="open" class="modal-backdrop" @click.self="$emit('close')">
    <div class="modal-box" style="max-width: 620px; width: 95vw">
      <div class="muse-reset-modal-header">
        <div class="muse-reset-header-left">
          <span class="muse-reset-header-badge">🧹</span>
          <div>
            <div class="muse-reset-header-title">LÀM MỚI DỮ LIỆU PHIÊN &amp; BỘ NHỚ CŨ TRÊN MUSE.AI</div>
            <div class="muse-reset-header-sub">
              Dọn dẹp ngữ cảnh và các tệp nháp cũ trên tài khoản để các lượt tạo mới hoàn toàn độc lập
            </div>
          </div>
        </div>
        <button class="btn btn-sm" type="button" @click="$emit('close')">✕ Đóng</button>
      </div>

      <div class="field">
        <label>Chọn tài khoản Muse.ai cần làm mới:</label>
        <select v-model="selectedAccountId">
          <option value="all">🔄 Tất cả Ních Muse.ai đang LIVE</option>
          <option v-for="acc in accounts" :key="acc.id" :value="acc.id">
            {{ acc.name }} ({{ acc.status || "LIVE" }})
          </option>
        </select>
      </div>

      <div class="muse-reset-options-box">
        <label class="muse-reset-check-row">
          <input type="checkbox" v-model="cleanMemoryMd" />
          <div>
            <strong>🧠 Xóa ngữ cảnh &amp; ghi nhớ phiên làm việc cũ trên Muse.ai</strong>
            <span>Đặt lại trạng thái hội thoại sạch để nội dung mới không bị ảnh hưởng bởi các chủ đề trước đó.</span>
          </div>
        </label>

        <label class="muse-reset-check-row">
          <input type="checkbox" v-model="cleanOldVideos" />
          <div>
            <strong>🎬 Dọn các tệp nháp video &amp; ảnh cũ trên phiên làm việc trực tuyến</strong>
            <span>Giải phóng các tệp tạm của phiên trước trên tài khoản (vẫn giữ nguyên đăng nhập và các file đã lưu trên máy tính).</span>
          </div>
        </label>

        <label class="muse-reset-check-row">
          <input type="checkbox" v-model="cleanLocalStudioAssets" />
          <div>
            <strong>🧼 Đồng thời làm trống Ảnh đính kèm &amp; Mô tả đang nhập trên bảng thiết lập</strong>
            <span>Xóa nhanh ảnh mẫu đang chọn trên khung thiết lập để nhập chủ đề mới (không ảnh hưởng Thư Mục Lưu Video Đã Tạo).</span>
          </div>
        </label>

        <label class="muse-reset-check-row">
          <input
            type="checkbox"
            :checked="autoResetBeforeRun"
            @change="onToggleAutoReset(($event.target as HTMLInputElement).checked)"
          />
          <div>
            <strong>⚡ Tự động làm mới phiên trước mỗi đợt tạo Video mới (Khuyên dùng)</strong>
            <span>Giúp mỗi đợt chạy hàng loạt luôn khởi tạo trên phiên làm việc sạch sẽ và đồng bộ.</span>
          </div>
        </label>
      </div>

      <div class="muse-reset-tip-box">
        💡 <strong>Mẹo đặt lại tài khoản trên trình duyệt:</strong> Nếu muốn xóa toàn bộ lịch sử trò chuyện cũ trên trang web Muse.ai, bạn có thể bấm nút <strong>🌐 Mở trang Cài đặt tài khoản</strong> bên dưới.
      </div>

      <div v-if="statusText" class="muse-reset-status-box" :class="{ 'is-error': statusIsError }">
        {{ statusText }}
      </div>

      <div class="row" style="gap: 8px">
        <button
          type="button"
          class="btn btn-primary"
          style="flex: 1; padding: 10px 16px; font-weight: 800"
          :disabled="running || openingDataControls"
          @click="runResetNow"
        >
          {{ running ? "⏳ Đang làm mới dữ liệu phiên trên Muse.ai..." : "🧹 Chạy Làm Mới Dữ Liệu Ngay" }}
        </button>
        <button
          type="button"
          class="btn btn-soft"
          :disabled="running || openingDataControls"
          title="Mở trang cài đặt dữ liệu tài khoản trên trình duyệt"
          @click="openDataControls"
        >
          {{ openingDataControls ? "⏳ Đang mở Chrome..." : "🌐 Mở trang Cài đặt tài khoản" }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from "vue";
import { useAppState } from "../composables/useAppState";
import { useStudioApi } from "../composables/useStudioApi";
import type { AccountItem } from "../types/batch";

const props = defineProps<{
  open: boolean;
  accounts: AccountItem[];
  defaultAccountId?: string;
  autoResetBeforeRun: boolean;
}>();

const emit = defineEmits<{
  (e: "close"): void;
  (e: "update:autoResetBeforeRun", value: boolean): void;
  (e: "clear-local-assets"): void;
  (e: "refresh-accounts"): void;
}>();

const { request } = useStudioApi();
const { pushToast } = useAppState();

const selectedAccountId = ref("all");
const cleanMemoryMd = ref(true);
const cleanOldVideos = ref(true);
const cleanLocalStudioAssets = ref(false);
const running = ref(false);
const openingDataControls = ref(false);
const statusText = ref("");
const statusIsError = ref(false);

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      selectedAccountId.value = props.defaultAccountId || "all";
      statusText.value = "";
      statusIsError.value = false;
    }
  }
);

function onToggleAutoReset(checked: boolean) {
  emit("update:autoResetBeforeRun", checked);
}

async function runResetNow() {
  if (!cleanMemoryMd.value && !cleanOldVideos.value && !cleanLocalStudioAssets.value) {
    pushToast("Vui lòng chọn ít nhất 1 mục cần làm mới!", "error");
    return;
  }

  running.value = true;
  statusIsError.value = false;
  try {
    const msgs: string[] = [];
    if (cleanMemoryMd.value || cleanOldVideos.value) {
      statusText.value =
        "⏳ Đang kết nối Chrome tới Muse.ai để xóa ngữ cảnh & tệp nháp cũ (khoảng 15–35 giây)...";
      const res = await request<{
        summary?: string;
        accountName?: string;
        results?: Array<{ ok: boolean; accountName: string; summary?: string; error?: string }>;
      }>("/admin/muse/reset-memory", {
        method: "POST",
        body: {
          accountId: selectedAccountId.value,
          cleanMemoryMd: cleanMemoryMd.value,
          cleanOldVideos: cleanOldVideos.value,
        },
      });
      if (!res.ok) {
        throw new Error(res.error || "Lỗi làm mới phiên Muse.ai");
      }
      const data = res.data || {};
      if (Array.isArray(data.results)) {
        const lines = data.results.map((it) =>
          it.ok
            ? `✅ [${it.accountName}]: ${it.summary || "Đã xóa sạch Memory & Video cũ"}`
            : `❌ [${it.accountName}]: ${it.error || "Thất bại"}`
        );
        msgs.push(`🎉 ${data.summary || "Hoàn tất"}\n${lines.join("\n")}`);
      } else {
        msgs.push(
          `✅ [${data.accountName || selectedAccountId.value}]: ${
            data.summary || "Đã xóa sạch ngữ cảnh & tệp nháp cũ trên Muse.ai!"
          }`
        );
      }
    }

    if (cleanLocalStudioAssets.value) {
      emit("clear-local-assets");
      msgs.push(
        "🧼 Đã làm sạch Ảnh NV · Bối cảnh · SP & Prompt cũ đang chọn trên bảng thiết lập."
      );
    }

    statusText.value = `${msgs.join("\n")}\n🚀 Sẵn sàng tạo video mới hoàn toàn độc lập!`;
    pushToast("🧹 Đã làm mới dữ liệu phiên Muse.ai thành công!", "success");
    emit("refresh-accounts");
  } catch (err) {
    statusIsError.value = true;
    statusText.value = `❌ Lỗi làm mới phiên Muse.ai: ${err instanceof Error ? err.message : String(err)}`;
  } finally {
    running.value = false;
  }
}

async function openDataControls() {
  openingDataControls.value = true;
  statusIsError.value = false;
  try {
    statusText.value =
      "🌐 Đang bật cửa sổ Chrome vào Settings > Data Controls của Muse.ai...";
    const res = await request<{ accountName?: string; port?: number }>("/admin/muse/reset-memory", {
      method: "POST",
      body: {
        accountId: selectedAccountId.value === "all" ? "" : selectedAccountId.value,
        openDataControls: true,
      },
    });
    if (!res.ok) {
      throw new Error(res.error || "Không mở được Chrome");
    }
    statusText.value = `✅ Đã mở Chrome của [${res.data?.accountName || "Muse"}]${
      res.data?.port ? ` (:${res.data.port})` : ""
    }. Vào Settings > Data Controls > Reset Muse trên trình duyệt nếu cần xóa gốc toàn bộ.`;
    pushToast("🌐 Đã mở trang Cài đặt tài khoản Muse.ai trên Chrome!", "success");
  } catch (err) {
    statusIsError.value = true;
    statusText.value = `❌ Không mở được Chrome: ${err instanceof Error ? err.message : String(err)}`;
  } finally {
    openingDataControls.value = false;
  }
}
</script>
