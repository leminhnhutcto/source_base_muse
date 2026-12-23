<template>
  <div>
    <div class="card">
      <div class="card-header">
        <div>
          <div class="card-title">Sản xuất Video AI hàng loạt</div>
          <div class="card-sub">Nhập danh sách prompt (mỗi dòng 1 video), cấu hình model &amp; tỷ lệ khung hình rồi bấm chạy.</div>
        </div>
        <div class="row">
          <button class="btn btn-sm" @click="loadRows" :disabled="loading">↻ Tải lại</button>
          <button class="btn btn-sm" @click="saveRows" :disabled="saving">💾 Lưu danh sách</button>
          <button class="btn btn-sm" @click="exportCompleted">📁 Xuất video hoàn tất</button>
          <button class="btn btn-sm btn-danger" @click="cancelAll" v-if="running">■ Dừng</button>
          <button class="btn btn-primary" @click="runBatch" :disabled="running || rows.length === 0">
            {{ running ? "Đang chạy..." : "▶ Chạy hàng loạt" }}
          </button>
        </div>
      </div>

      <div class="grid-4" style="margin-bottom: 12px">
        <div class="field">
          <label>Model Video</label>
          <select v-model="config.model">
            <option value="seedance-2.0-fast">Seedance 2.0 Fast</option>
            <option value="seedance-2.0">Seedance 2.0</option>
            <option value="seedance-1.5-pro">Seedance 1.5 Pro</option>
          </select>
        </div>
        <div class="field">
          <label>Tỷ lệ khung hình</label>
          <select v-model="config.aspectRatio">
            <option value="9:16">9:16 (TikTok / Reels)</option>
            <option value="16:9">16:9 (YouTube)</option>
            <option value="1:1">1:1 (Vuông)</option>
          </select>
        </div>
        <div class="field">
          <label>Thời lượng (giây)</label>
          <select v-model.number="config.duration">
            <option :value="5">5 giây</option>
            <option :value="10">10 giây</option>
            <option :value="15">15 giây</option>
          </select>
        </div>
        <div class="field">
          <label>Chế độ hiển thị</label>
          <select v-model="layoutMode">
            <option value="table">Dạng bảng</option>
            <option value="grid">Dạng lưới</option>
          </select>
        </div>
      </div>

      <div class="field">
        <label>Thêm nhanh nhiều Prompt (mỗi dòng 1 video)</label>
        <textarea v-model="bulkPromptText" placeholder="Dán mỗi dòng 1 prompt mô tả video..."></textarea>
      </div>
      <div class="row">
        <button class="btn btn-sm btn-primary" @click="addBulkPrompts">+ Thêm vào hàng đợi</button>
        <button class="btn btn-sm" @click="addEmptyRow">+ Thêm 1 dòng trống</button>
        <button class="btn btn-sm btn-danger" @click="clearRows" v-if="rows.length">Xóa toàn bộ</button>
        <span class="card-sub" style="margin-left: auto">Tổng: {{ rows.length }} dòng</span>
      </div>
    </div>

    <!-- Table Layout -->
    <div v-if="layoutMode === 'table'" class="card">
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th style="width: 46px">#</th>
              <th>Prompt kịch bản</th>
              <th style="width: 110px">Tỷ lệ / Giây</th>
              <th style="width: 120px">Trạng thái</th>
              <th style="width: 170px">Kết quả / Thao tác</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="rows.length === 0">
              <td colspan="5" class="empty-state">Chưa có dòng video nào. Thêm prompt ở khung trên để bắt đầu.</td>
            </tr>
            <tr v-for="(row, idx) in rows" :key="row.id || idx">
              <td>{{ idx + 1 }}</td>
              <td>
                <textarea v-model="row.prompt" style="min-height: 54px"></textarea>
              </td>
              <td>{{ row.aspectRatio || config.aspectRatio }} · {{ row.duration || config.duration }}s</td>
              <td>
                <span class="badge" :class="statusClass(row.status)">{{ row.status || "pending" }}</span>
              </td>
              <td>
                <div class="row">
                  <button class="btn btn-sm btn-primary" @click="runSingleRow(row)" :disabled="running">▶</button>
                  <button
                    v-if="row.outputFilename || row.videoUrl"
                    class="btn btn-sm"
                    @click="previewRow = row"
                  >
                    👁 Xem
                  </button>
                  <button class="btn btn-sm btn-danger" @click="removeRow(idx)">✕</button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Grid Layout -->
    <div v-else class="grid-3">
      <div v-for="(row, idx) in rows" :key="row.id || idx" class="card">
        <div class="row" style="justify-content: space-between; margin-bottom: 8px">
          <strong>#{{ idx + 1 }}</strong>
          <span class="badge" :class="statusClass(row.status)">{{ row.status || "pending" }}</span>
        </div>
        <video
          v-if="row.outputFilename || row.videoUrl"
          class="media-thumb"
          controls
          :src="mediaUrl(row.videoUrl || row.outputFilename || '')"
        />
        <textarea v-model="row.prompt" style="min-height: 70px; margin-top: 8px"></textarea>
        <div class="row" style="margin-top: 8px; justify-content: space-between">
          <button class="btn btn-sm btn-primary" @click="runSingleRow(row)" :disabled="running">▶ Tạo</button>
          <button class="btn btn-sm btn-danger" @click="removeRow(idx)">Xóa</button>
        </div>
      </div>
    </div>

    <!-- Preview Modal -->
    <div v-if="previewRow" class="modal-backdrop" @click.self="previewRow = null">
      <div class="modal-box modal-lg">
        <div class="row" style="justify-content: space-between; margin-bottom: 12px">
          <strong>Xem trước video</strong>
          <button class="btn btn-sm" @click="previewRow = null">✕ Đóng</button>
        </div>
        <video
          controls
          autoplay
          style="width: 100%; max-height: 70vh; border-radius: 10px; background: #000"
          :src="mediaUrl(previewRow.videoUrl || previewRow.outputFilename || '')"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from "vue";
import { useAppState } from "../composables/useAppState";
import { useStudioApi } from "../composables/useStudioApi";

interface BatchRow {
  id: string;
  prompt: string;
  aspectRatio?: string;
  duration?: number;
  status?: string;
  outputFilename?: string;
  videoUrl?: string;
  error?: string;
}

const { request, mediaUrl } = useStudioApi();
const { pushToast, setNavCount } = useAppState();

const rows = ref<BatchRow[]>([]);
const bulkPromptText = ref("");
const layoutMode = ref<"table" | "grid">("table");
const loading = ref(false);
const saving = ref(false);
const running = ref(false);
const previewRow = ref<BatchRow | null>(null);

const config = reactive({
  model: "seedance-2.0-fast",
  aspectRatio: "9:16",
  duration: 10,
});

function statusClass(status?: string) {
  if (status === "done" || status === "completed") return "badge-success";
  if (status === "running" || status === "queued") return "badge-accent";
  if (status === "error" || status === "failed") return "badge-danger";
  return "";
}

async function loadRows() {
  loading.value = true;
  const res = await request<{ rows?: BatchRow[] } | BatchRow[]>("/admin/batch-rows");
  loading.value = false;
  if (res.ok && res.data) {
    const list = Array.isArray(res.data) ? res.data : res.data.rows || [];
    rows.value = list;
    setNavCount("batch", list.length);
  }
}

async function saveRows() {
  saving.value = true;
  const res = await request("/admin/batch-rows", {
    method: "POST",
    body: { rows: rows.value },
  });
  saving.value = false;
  if (res.ok) {
    setNavCount("batch", rows.value.length);
    pushToast("Đã lưu danh sách hàng loạt.", "success");
  }
}

function addBulkPrompts() {
  const lines = bulkPromptText.value
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (!lines.length) return;
  for (const prompt of lines) {
    rows.value.push({
      id: `row_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      prompt,
      aspectRatio: config.aspectRatio,
      duration: config.duration,
      status: "pending",
    });
  }
  bulkPromptText.value = "";
  setNavCount("batch", rows.value.length);
}

function addEmptyRow() {
  rows.value.push({
    id: `row_${Date.now()}`,
    prompt: "",
    aspectRatio: config.aspectRatio,
    duration: config.duration,
    status: "pending",
  });
}

function removeRow(idx: number) {
  rows.value.splice(idx, 1);
  setNavCount("batch", rows.value.length);
}

function clearRows() {
  rows.value = [];
  setNavCount("batch", 0);
}

async function runSingleRow(row: BatchRow) {
  if (!row.prompt.trim()) {
    pushToast("Vui lòng nhập prompt cho dòng này.", "error");
    return;
  }
  row.status = "running";
  const res = await request<{ filename?: string; url?: string; videoUrl?: string }>("/admin/generate", {
    method: "POST",
    body: {
      mode: "video",
      prompt: row.prompt,
      model: config.model,
      aspectRatio: row.aspectRatio || config.aspectRatio,
      duration: row.duration || config.duration,
    },
  });
  if (res.ok && res.data) {
    row.status = "done";
    row.outputFilename = res.data.filename;
    row.videoUrl = res.data.videoUrl || res.data.url;
    pushToast("Tạo video thành công!", "success");
    await saveRows();
  } else {
    row.status = "error";
    row.error = res.error;
  }
}

async function runBatch() {
  running.value = true;
  try {
    for (const row of rows.value) {
      if (!running.value) break;
      if (row.status === "done" || !row.prompt.trim()) continue;
      await runSingleRow(row);
    }
  } finally {
    running.value = false;
  }
}

async function cancelAll() {
  running.value = false;
  await request("/admin/generate/cancel", { method: "POST", body: {} });
  pushToast("Đã gửi lệnh dừng tiến trình tạo video.", "info");
}

async function exportCompleted() {
  const doneFiles = rows.value
    .map((r) => r.outputFilename)
    .filter((f): f is string => Boolean(f));
  if (!doneFiles.length) {
    pushToast("Chưa có video nào hoàn tất để xuất.", "error");
    return;
  }
  const picked = await window.megaToolApi.chooseDownloadFolder();
  if (picked.canceled || !picked.folderPath) return;
  const res = await window.megaToolApi.exportMediaFiles({
    filenames: doneFiles,
    targetDir: picked.folderPath,
  });
  if (res.ok) {
    pushToast(`Đã xuất ${res.copied || 0} video vào ${picked.folderPath}`, "success");
  } else {
    pushToast(res.error || "Xuất video thất bại.", "error");
  }
}

onMounted(loadRows);
</script>
