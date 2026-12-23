<template>
  <div>
    <div class="card">
      <div class="card-header">
        <div>
          <div class="card-title">Tự Động Đăng Page Hàng Loạt</div>
          <div class="card-sub">Chọn thư mục video nguồn, thiết lập tiêu đề/hashtag mặc định và quản lý lịch xuất bản hàng loạt.</div>
        </div>
        <div class="row">
          <button class="btn btn-sm" @click="pickFolder">📁 Chọn thư mục video</button>
          <button class="btn btn-sm" @click="pickVideos">🎬 Chọn nhiều file video</button>
        </div>
      </div>

      <div class="grid-2">
        <div class="field">
          <label>Thư mục nguồn đã chọn</label>
          <input type="text" v-model="sourceFolder" placeholder="Chưa chọn thư mục..." readonly />
        </div>
        <div class="field">
          <label>Hashtag / Caption mẫu</label>
          <input type="text" v-model="defaultHashtags" placeholder="#reels #viral #megatoolmuse" />
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <div class="card-title">Danh sách Video chờ xuất bản ({{ selectedFiles.length }})</div>
        <button class="btn btn-sm btn-danger" @click="selectedFiles = []" v-if="selectedFiles.length">Xóa danh sách</button>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Tên file</th>
              <th>Tiêu đề đăng</th>
              <th>Dung lượng</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="selectedFiles.length === 0">
              <td colspan="4" class="empty-state">Chưa chọn video nào. Nhấn "Chọn nhiều file video" ở trên.</td>
            </tr>
            <tr v-for="(file, idx) in selectedFiles" :key="file.fullPath">
              <td>{{ idx + 1 }}</td>
              <td class="mono">{{ file.filename }}</td>
              <td><input type="text" v-model="file.title" /></td>
              <td>{{ (file.size / (1024 * 1024)).toFixed(2) }} MB</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from "vue";
import { useAppState } from "../composables/useAppState";
import { useAuthStore } from "../composables/useAuthStore";

interface VideoPick {
  fullPath: string;
  filename: string;
  title: string;
  size: number;
  mtimeMs: number;
}

const { pushToast } = useAppState();
const { guardRunnableTask } = useAuthStore();

const sourceFolder = ref("");
const defaultHashtags = ref("");
const selectedFiles = ref<VideoPick[]>([]);

async function pickFolder() {
  if (!guardRunnableTask()) return;
  const res = await window.megaToolApi.chooseCustomFolder("Chọn thư mục video đăng Page");
  if (!res.canceled && res.folderPath) {
    sourceFolder.value = res.folderPath;
    pushToast(`Đã chọn thư mục: ${res.folderPath}`, "success");
  }
}

async function pickVideos() {
  if (!guardRunnableTask()) return;
  const res = await window.megaToolApi.chooseVideoFiles("Chọn video xuất bản hàng loạt");
  if (!res.canceled && res.files?.length) {
    selectedFiles.value = [...selectedFiles.value, ...res.files];
    pushToast(`Đã thêm ${res.files.length} video.`, "success");
  }
}
</script>
