<template>
  <div v-if="open && item" class="modal-backdrop" @click.self="$emit('close')">
    <div class="modal-box" style="max-width: 560px">
      <div class="tt-modal-header">
        <strong>✏️ Tùy Chỉnh Hàng Chờ Đăng Ngầm</strong>
        <button type="button" class="btn btn-sm" @click="$emit('close')">✕ Đóng</button>
      </div>

      <div class="tt-modal-body">
        <div>
          <label style="display: block; font-size: 11.5px; font-weight: 700; color: var(--text-muted); margin-bottom: 4px">
            🎬 Video Đang Chọn
          </label>
          <input
            type="text"
            :value="item.videoTitle || item.videoFilename || ''"
            readonly
            style="font-weight: 700; opacity: 0.85"
          />
        </div>

        <div class="grid-2" style="gap: 10px">
          <div>
            <label style="display: block; font-size: 11.5px; font-weight: 700; color: var(--text-muted); margin-bottom: 4px">
              👥 Kênh TikTok Đăng Bài (Profile Độc Lập)
            </label>
            <select v-model="form.accountId">
              <option v-for="acc in accounts" :key="acc.id" :value="acc.id">
                {{ acc.name || acc.handle }} ({{ acc.handle }})
              </option>
            </select>
          </div>
          <div>
            <label style="display: block; font-size: 11.5px; font-weight: 700; color: var(--text-muted); margin-bottom: 4px">
              ⚙️ Chế Độ Đăng Ngầm
            </label>
            <select v-model="form.publishMode">
              <option value="rolling_auto_daemon">⏰ Treo Tool đợi tới giờ mở Chrome ẩn đăng thẳng</option>
              <option value="immediate_post">🚀 Mở Chrome ẩn đăng ngầm ngay</option>
            </select>
          </div>
        </div>

        <div class="grid-2" style="gap: 10px">
          <div>
            <label style="display: block; font-size: 11.5px; font-weight: 700; color: var(--text-muted); margin-bottom: 4px">
              📅 Ngày đăng
            </label>
            <input
              v-model="form.scheduledYmd"
              type="date"
              style="
                width: 100%;
                background: var(--bg-input);
                color: var(--text);
                border: 1px solid var(--border-strong);
                border-radius: 8px;
                padding: 7px 10px;
                font-weight: 800;
              "
            />
          </div>
          <div>
            <label style="display: block; font-size: 11.5px; font-weight: 700; color: var(--text-muted); margin-bottom: 4px">
              ⏰ Giờ đăng
            </label>
            <input
              v-model="form.scheduledHm"
              type="time"
              class="mono"
              style="
                width: 100%;
                background: var(--bg-input);
                color: var(--text);
                border: 1px solid var(--border-strong);
                border-radius: 8px;
                padding: 7px 10px;
                font-weight: 800;
              "
            />
          </div>
        </div>

        <div>
          <label style="display: block; font-size: 11.5px; font-weight: 700; color: var(--text-muted); margin-bottom: 4px">
            ✍️ Nội Dung Caption &amp; Hashtag
          </label>
          <textarea v-model="form.caption" rows="4" style="font-size: 12px"></textarea>
        </div>

        <div style="display: flex; justify-content: flex-end; gap: 8px">
          <button type="button" class="btn" @click="$emit('close')">Hủy</button>
          <button
            type="button"
            class="btn btn-primary"
            style="font-weight: 800"
            :disabled="saving"
            @click="handleSave"
          >
            {{ saving ? "⏳ Đang lưu..." : "💾 Lưu Thay Đổi" }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { reactive, watch } from "vue";
import type { TikTokAccount, TikTokScheduleItem } from "../types/tiktok";

const props = defineProps<{
  open: boolean;
  item: TikTokScheduleItem | null;
  accounts: TikTokAccount[];
  saving?: boolean;
}>();

const emit = defineEmits<{
  (e: "close"): void;
  (
    e: "save",
    payload: {
      id: string;
      accountId: string;
      publishMode: string;
      scheduledYmd: string;
      scheduledHm: string;
      caption: string;
    }
  ): void;
}>();

const form = reactive({
  accountId: "",
  publishMode: "rolling_auto_daemon",
  scheduledYmd: "",
  scheduledHm: "19:30",
  caption: "",
});

watch(
  () => [props.open, props.item] as const,
  ([isOpen, item]) => {
    if (isOpen && item) {
      form.accountId = item.accountId || "";
      form.publishMode = item.publishMode === "immediate_post" ? "immediate_post" : "rolling_auto_daemon";
      form.scheduledYmd = item.scheduledYmd || "";
      form.scheduledHm = item.scheduledHm || "19:30";
      form.caption = item.caption || "";
    }
  },
  { immediate: true }
);

function handleSave() {
  if (!props.item) return;
  emit("save", {
    id: props.item.id,
    accountId: form.accountId,
    publishMode: form.publishMode,
    scheduledYmd: form.scheduledYmd,
    scheduledHm: form.scheduledHm,
    caption: form.caption,
  });
}
</script>
