<template>
  <div v-if="open" class="modal-backdrop" @click.self="closeModal">
    <div class="modal-box" style="max-width: 680px; width: 95vw">
      <div class="muse-reset-modal-header">
        <div class="muse-reset-header-left">
          <span class="muse-reset-header-badge">🎵</span>
          <div>
            <div class="muse-reset-header-title">
              CHÈN NHẠC HÀNG LOẠT VÀO VIDEO ĐÃ TẠO (SẢN XUẤT HÀNG LOẠT)
            </div>
            <div class="muse-reset-header-sub">
              Giữ nguyên chất lượng Video gốc 2K/4K (không render lại hình) — Giữ giọng nói êm kèm nhạc nền hoặc thay nhạc 100% siêu tốc!
            </div>
          </div>
        </div>
        <button class="btn btn-sm" type="button" @click="closeModal">✕ Đóng</button>
      </div>

      <div class="col" style="gap: 12px">
        <div class="row" style="justify-content: space-between">
          <span class="bulk-panel-badge">🎬 {{ targetRows.length }} video sẵn sàng chèn nhạc</span>
          <div class="row" style="gap: 6px">
            <button
              type="button"
              class="btn btn-primary btn-sm"
              style="font-weight: 800"
              @click="$emit('trigger-upload')"
            >
              ➕ Tải Nhiều Bài Nhạc Lên (MP3 / WAV / Video MP4)
            </button>
            <button type="button" class="btn btn-soft btn-sm" @click="previewSelectedTrack">
              ▶ Nghe thử bài đang chọn
            </button>
            <button
              type="button"
              class="btn btn-danger btn-sm"
              title="Xóa bài nhạc riêng đang chọn khỏi kho"
              @click="deleteSelectedCustomTrack"
            >
              🗑 Xóa bài nhạc này
            </button>
          </div>
        </div>

        <div class="grid-2">
          <div class="field" style="margin-bottom: 0">
            <label>🎵 Chọn Chế Độ Phân Bổ Nhạc Cho Hàng Loạt Video</label>
            <select v-model="trackMode" style="font-weight: 700">
              <option value="single">🎯 Dùng 1 bài nhạc đang chọn bên cạnh cho toàn bộ Video</option>
              <option value="rotate_custom">🔀 Xoay vòng tuần tự các bài nhạc bạn đã tải lên (Mỗi video 1 bài khác nhau)</option>
              <option value="rotate_all">🔄 Xoay vòng toàn bộ kho nhạc hiện có</option>
              <option value="random">🎲 Ngẫu nhiên bài nhạc cho từng Video (Chống trùng âm thanh)</option>
            </select>
          </div>
          <div class="field" style="margin-bottom: 0">
            <label>🎼 Chọn Bài Nhạc Nền Trong Kho</label>
            <select v-model="selectedTrackId" style="font-weight: 700">
              <option v-for="t in tracks" :key="t.id" :value="t.id">
                {{ t.builtin ? t.name : `🎵 [Nhạc của bạn] ${t.name}` }}
              </option>
            </select>
          </div>
        </div>

        <audio
          v-if="previewAudioUrl"
          ref="audioElRef"
          :src="previewAudioUrl"
          controls
          style="width: 100%; height: 36px"
        />

        <div class="grid-2">
          <div class="field" style="margin-bottom: 0">
            <label>🎙️ Chế Độ Âm Thanh Gốc Của Video</label>
            <select v-model="audioMixMode" style="font-weight: 700" @change="onMixModeChange">
              <option value="keep_voice">🎙️ Giữ nguyên giọng nói trong Video + Chèn nhạc nền êm phía dưới</option>
              <option value="replace_audio">🔇 Tắt sạch âm gốc của Video + Thay hoàn toàn 100% bằng Nhạc mới</option>
            </select>
          </div>
          <div class="field" style="margin-bottom: 0">
            <label>📌 Phạm Vi Video Áp Dụng Trong Bảng</label>
            <select v-model="targetScope" style="font-weight: 700">
              <option value="selected_or_all">✅ Các Video đang tích chọn (Nếu chưa tích thì áp dụng tất cả Video đã xong)</option>
              <option value="all_done">🎬 Toàn bộ tất cả Video đã tạo xong trong bảng</option>
            </select>
          </div>
        </div>

        <div class="grid-2">
          <div class="field" style="margin-bottom: 0">
            <label>🔊 Âm lượng Nhạc nền chèn vào: <strong>{{ bgmVolume }}%</strong></label>
            <input type="range" v-model.number="bgmVolume" min="5" max="100" step="1" />
          </div>
          <div class="field" style="margin-bottom: 0">
            <label>🗣️ Âm lượng Giọng nói gốc: <strong>{{ origVolume }}%</strong></label>
            <input type="range" v-model.number="origVolume" min="40" max="160" step="5" />
          </div>
        </div>

        <div v-if="statusText" class="muse-reset-status-box" :class="{ 'is-error': statusIsError }" style="margin-bottom: 0">
          {{ statusText }}
        </div>

        <div class="row" style="justify-content: space-between">
          <button
            type="button"
            class="btn btn-soft"
            :disabled="busy"
            title="Gỡ nhạc nền đã chèn để trả lại 100% giọng gốc ban đầu của Video"
            @click="executeAction('restore_original')"
          >
            ↺ Gỡ nhạc nền (Khôi phục âm gốc)
          </button>
          <button
            type="button"
            class="btn btn-primary"
            style="font-weight: 900; padding: 0 18px"
            :disabled="busy"
            @click="executeAction('mix')"
          >
            {{ busy ? "⏳ Đang xử lý..." : "🎵 Chèn Nhạc Hàng Loạt Ngay" }}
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
import type { BatchRow, BgmTrackItem } from "../types/batch";

const props = defineProps<{
  open: boolean;
  rows: BatchRow[];
  tracks: BgmTrackItem[];
  initialTrackId?: string;
  initialVolume?: number;
  initialMixMode?: "keep_voice" | "replace_audio";
}>();

const emit = defineEmits<{
  (e: "close"): void;
  (e: "trigger-upload"): void;
  (e: "tracks-updated", tracks: BgmTrackItem[]): void;
  (
    e: "applied",
    payload: {
      action: "mix" | "restore_original";
      results: Array<{ rowId: string; ok: boolean; mediaUrl?: string; trackName?: string }>;
    }
  ): void;
}>();

const { request, mediaUrl } = useStudioApi();
const { pushToast } = useAppState();

const trackMode = ref<"single" | "rotate_custom" | "rotate_all" | "random">("single");
const selectedTrackId = ref(props.initialTrackId || "aff_bright_upbeat");
const audioMixMode = ref<"keep_voice" | "replace_audio">(props.initialMixMode || "keep_voice");
const targetScope = ref<"selected_or_all" | "all_done">("selected_or_all");
const bgmVolume = ref(props.initialVolume ?? 24);
const origVolume = ref(100);
const previewAudioUrl = ref("");
const audioElRef = ref<HTMLAudioElement | null>(null);
const busy = ref(false);
const statusText = ref("");
const statusIsError = ref(false);

const targetRows = computed(() => {
  const allDone = props.rows.filter(
    (r) => r && r.status === "done" && r.filename && /\.mp4$/i.test(r.filename)
  );
  if (targetScope.value === "all_done") return allDone;
  const selectedDone = allDone.filter((r) => r.selected);
  return selectedDone.length > 0 ? selectedDone : allDone;
});

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      statusText.value = "";
      statusIsError.value = false;
      previewAudioUrl.value = "";
      if (props.initialVolume !== undefined) bgmVolume.value = props.initialVolume;
      if (props.initialMixMode) audioMixMode.value = props.initialMixMode;
      if (props.tracks.length && !props.tracks.some((t) => t.id === selectedTrackId.value)) {
        selectedTrackId.value = props.tracks[0].id;
      }
    }
  }
);

function onMixModeChange() {
  if (audioMixMode.value === "replace_audio" && bgmVolume.value < 50) {
    bgmVolume.value = 85;
  } else if (audioMixMode.value === "keep_voice" && bgmVolume.value > 55) {
    bgmVolume.value = 24;
  }
}

async function previewSelectedTrack() {
  const tr = props.tracks.find((t) => t.id === selectedTrackId.value) || props.tracks[0];
  if (!tr || !tr.audioUrl) {
    pushToast("Chưa có bài nhạc nào để nghe thử!", "error");
    return;
  }
  previewAudioUrl.value = mediaUrl(tr.audioUrl);
  await nextTick();
  audioElRef.value?.play().catch(() => {});
}

async function deleteSelectedCustomTrack() {
  const tr = props.tracks.find((t) => t.id === selectedTrackId.value);
  if (!tr || tr.builtin) {
    pushToast("Bài nhạc mặc định của hệ thống không thể xóa (chỉ xóa bài nhạc bạn tải lên).", "error");
    return;
  }
  const res = await request<{ bgmTracks?: BgmTrackItem[] }>(
    `/admin/vieneu/bgm/${encodeURIComponent(tr.id)}`,
    { method: "DELETE" }
  );
  if (res.ok) {
    const nextTracks = res.data?.bgmTracks || props.tracks.filter((t) => t.id !== tr.id);
    emit("tracks-updated", nextTracks);
    selectedTrackId.value = nextTracks[0]?.id || "aff_bright_upbeat";
    pushToast(`🗑 Đã xóa bài nhạc [${tr.name}] khỏi kho.`, "success");
  }
}

async function executeAction(action: "mix" | "restore_original") {
  if (!targetRows.value.length) {
    pushToast(
      "Chưa có Video nào đã tạo xong trong bảng! Bạn cũng có thể tích [🎵 Tự chèn nhạc khi tạo xong] trước khi bấm Chạy.",
      "error"
    );
    return;
  }
  busy.value = true;
  statusIsError.value = false;
  statusText.value =
    action === "restore_original"
      ? `⏳ Đang gỡ nhạc nền & khôi phục âm gốc cho ${targetRows.value.length} video...`
      : `⏳ Đang chèn nhạc nền hàng loạt vào ${targetRows.value.length} video (Giữ nguyên chất lượng hình 2K/4K)...`;

  try {
    const res = await request<{
      successCount?: number;
      failedCount?: number;
      total?: number;
      results?: Array<{ rowId: string; ok: boolean; mediaUrl?: string; trackName?: string }>;
    }>("/admin/video/bulk-mix-music", {
      method: "POST",
      body: {
        action,
        trackId: selectedTrackId.value || "aff_bright_upbeat",
        trackMode: trackMode.value,
        keepOriginalAudio: audioMixMode.value !== "replace_audio",
        bgmVolume: bgmVolume.value / 100,
        originalVolume: origVolume.value / 100,
        items: targetRows.value.map((r) => ({ rowId: r.id, filename: r.filename })),
      },
    });

    if (!res.ok || !res.data) {
      throw new Error(res.error || "Chèn nhạc hàng loạt thất bại");
    }

    const { successCount = 0, failedCount = 0, total = targetRows.value.length, results = [] } = res.data;
    emit("applied", { action, results });

    statusText.value =
      action === "restore_original"
        ? `✅ Đã khôi phục âm gốc thành công cho ${successCount}/${total} video!`
        : `✅ Đã chèn nhạc nền thành công vào ${successCount}/${total} video!${
            failedCount > 0 ? ` (Lỗi ${failedCount} video)` : ""
          }`;
    pushToast(statusText.value, "success");
  } catch (err) {
    statusIsError.value = true;
    statusText.value = `❌ Lỗi: ${err instanceof Error ? err.message : String(err)}`;
  } finally {
    busy.value = false;
  }
}

function closeModal() {
  audioElRef.value?.pause();
  emit("close");
}
</script>
