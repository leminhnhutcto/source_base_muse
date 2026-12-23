<template>
  <div>
    <div class="card">
      <div class="card-header">
        <div>
          <div class="card-title">Tạo Ảnh AI hàng loạt</div>
          <div class="card-sub">Tạo ảnh nhân vật, sản phẩm, bối cảnh để làm đầu vào cho Video AI.</div>
        </div>
        <div class="row">
          <button class="btn btn-sm" @click="loadRows">↻ Tải lại</button>
          <button class="btn btn-sm" @click="saveRows">💾 Lưu</button>
          <button class="btn btn-primary" @click="runAll" :disabled="running || rows.length === 0">
            {{ running ? "Đang tạo ảnh..." : "▶ Tạo tất cả" }}
          </button>
        </div>
      </div>

      <div class="grid-2">
        <div class="field">
          <label>Prompt tạo ảnh (mỗi dòng 1 ảnh)</label>
          <textarea v-model="bulkText" placeholder="Mô tả ảnh cần tạo..."></textarea>
        </div>
        <div class="col">
          <div class="field">
            <label>Tỷ lệ ảnh</label>
            <select v-model="aspectRatio">
              <option value="9:16">9:16 (Dọc)</option>
              <option value="16:9">16:9 (Ngang)</option>
              <option value="1:1">1:1 (Vuông)</option>
              <option value="3:4">3:4 (Chân dung)</option>
            </select>
          </div>
          <div class="row">
            <button class="btn btn-primary" @click="addBulk">+ Thêm vào danh sách</button>
            <button class="btn btn-danger" @click="rows = []" v-if="rows.length">Xóa hết</button>
          </div>
        </div>
      </div>
    </div>

    <div class="grid-3">
      <div v-for="(row, idx) in rows" :key="row.id || idx" class="card">
        <div class="row" style="justify-content: space-between; margin-bottom: 8px">
          <strong>Ảnh #{{ idx + 1 }}</strong>
          <span class="badge" :class="row.status === 'done' ? 'badge-success' : ''">{{ row.status || "pending" }}</span>
        </div>
        <img
          v-if="row.outputFilename || row.imageUrl"
          :src="mediaUrl(row.imageUrl || row.outputFilename || '')"
          class="media-thumb"
          alt="Generated"
        />
        <textarea v-model="row.prompt" style="min-height: 64px; margin-top: 8px"></textarea>
        <div class="row" style="margin-top: 8px; justify-content: space-between">
          <button class="btn btn-sm btn-primary" @click="generateOne(row)" :disabled="running">▶ Tạo ảnh</button>
          <button class="btn btn-sm btn-danger" @click="rows.splice(idx, 1)">✕</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from "vue";
import { useAppState } from "../composables/useAppState";
import { useStudioApi } from "../composables/useStudioApi";

interface ImageRow {
  id: string;
  prompt: string;
  aspectRatio?: string;
  status?: string;
  outputFilename?: string;
  imageUrl?: string;
}

const { request, mediaUrl } = useStudioApi();
const { pushToast, setNavCount } = useAppState();

const rows = ref<ImageRow[]>([]);
const bulkText = ref("");
const aspectRatio = ref("9:16");
const running = ref(false);

async function loadRows() {
  const res = await request<{ rows?: ImageRow[] } | ImageRow[]>("/admin/image-rows");
  if (res.ok && res.data) {
    rows.value = Array.isArray(res.data) ? res.data : res.data.rows || [];
    setNavCount("images", rows.value.length);
  }
}

async function saveRows() {
  const res = await request("/admin/image-rows", { method: "POST", body: { rows: rows.value } });
  if (res.ok) pushToast("Đã lưu danh sách ảnh.", "success");
}

function addBulk() {
  const lines = bulkText.value
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  for (const prompt of lines) {
    rows.value.push({
      id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      prompt,
      aspectRatio: aspectRatio.value,
      status: "pending",
    });
  }
  bulkText.value = "";
  setNavCount("images", rows.value.length);
}

async function generateOne(row: ImageRow) {
  if (!row.prompt.trim()) return;
  row.status = "running";
  const res = await request<{ filename?: string; imageUrl?: string; url?: string }>("/admin/generate", {
    method: "POST",
    body: { mode: "image", prompt: row.prompt, aspectRatio: row.aspectRatio || aspectRatio.value },
  });
  if (res.ok && res.data) {
    row.status = "done";
    row.outputFilename = res.data.filename;
    row.imageUrl = res.data.imageUrl || res.data.url;
    await saveRows();
  } else {
    row.status = "error";
  }
}

async function runAll() {
  running.value = true;
  try {
    for (const row of rows.value) {
      if (row.status === "done" || !row.prompt.trim()) continue;
      await generateOne(row);
    }
  } finally {
    running.value = false;
  }
}

onMounted(loadRows);
</script>
