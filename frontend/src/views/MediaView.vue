<template>
  <div>
    <div class="card">
      <div class="card-header">
        <div>
          <div class="card-title">Thư Mục Lưu Video &amp; Ảnh Đã Tạo</div>
          <div class="card-sub">Duyệt, xem trước, xuất ra thư mục đích hoặc dọn dẹp các tệp media đã tạo.</div>
        </div>
        <div class="row">
          <button class="btn btn-sm" @click="loadMedia">↻ Làm mới</button>
          <button class="btn btn-sm btn-primary" @click="openFolder">📂 Mở thư mục trên máy</button>
        </div>
      </div>
    </div>

    <div v-if="items.length === 0" class="card empty-state">
      Chưa có tệp video hoặc ảnh nào trong thư mục lưu trữ.
    </div>

    <div v-else class="grid-4">
      <div v-for="item in items" :key="item.filename || item.relPath" class="card">
        <video
          v-if="isVideo(item.filename || '')"
          class="media-thumb"
          controls
          preload="metadata"
          :src="mediaUrl(item.url || item.relPath || item.filename || '')"
        />
        <img
          v-else
          class="media-thumb"
          :src="mediaUrl(item.url || item.relPath || item.filename || '')"
          :alt="item.filename"
        />
        <div style="font-weight: 600; font-size: 12px; margin-top: 8px; word-break: break-all">
          {{ item.filename }}
        </div>
        <div class="row" style="margin-top: 8px; justify-content: space-between">
          <span class="card-sub">{{ formatSize(item.size) }}</span>
          <button class="btn btn-sm btn-danger" @click="deleteItem(item)">Xóa</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from "vue";
import { useAppState } from "../composables/useAppState";
import { useStudioApi } from "../composables/useStudioApi";

interface MediaItem {
  filename: string;
  relPath?: string;
  url?: string;
  size?: number;
}

const { request, mediaUrl } = useStudioApi();
const { pushToast, setNavCount } = useAppState();

const items = ref<MediaItem[]>([]);

function isVideo(name: string) {
  return /\.(mp4|mov|webm|m4v|mkv)$/i.test(name);
}

function formatSize(bytes?: number) {
  if (!bytes) return "";
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

async function loadMedia() {
  const res = await request<{ files?: MediaItem[]; items?: MediaItem[] } | MediaItem[]>("/admin/media");
  if (res.ok && res.data) {
    const list = Array.isArray(res.data) ? res.data : res.data.files || res.data.items || [];
    items.value = list;
    setNavCount("media", list.length);
  }
}

async function openFolder() {
  await window.megaToolApi.openMediaFolder();
}

async function deleteItem(item: MediaItem) {
  const target = item.relPath || item.filename;
  const res = await request(`/admin/media/${encodeURIComponent(target)}`, { method: "DELETE" });
  if (res.ok) {
    pushToast(`Đã xóa ${item.filename}`, "info");
    await loadMedia();
  }
}

onMounted(loadMedia);
</script>
