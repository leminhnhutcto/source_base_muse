<template>
  <div v-if="open" class="modal-backdrop" @click.self="$emit('close')">
    <div class="modal-box modal-lg">
      <div class="row" style="justify-content: space-between; margin-bottom: 12px">
        <strong style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap">
          {{ title || "Xem trước Video & Ảnh Đã Tạo" }}
        </strong>
        <div class="row">
          <a
            v-if="src"
            class="btn btn-primary btn-sm"
            :href="src"
            :download="downloadName || 'media'"
          >
            ⬇ Tải xuống
          </a>
          <button type="button" class="btn btn-sm" @click="$emit('close')">✕ Đóng</button>
        </div>
      </div>

      <div style="display: flex; justify-content: center; align-items: center; background: #000; border-radius: 10px; overflow: hidden">
        <video
          v-if="isVideo"
          :src="src"
          controls
          autoplay
          playsinline
          style="width: 100%; max-height: 74vh; background: #000"
        />
        <img
          v-else
          :src="src"
          :alt="title || 'Preview'"
          style="max-width: 100%; max-height: 74vh; object-fit: contain"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
defineProps<{
  open: boolean;
  title?: string;
  src: string;
  isVideo?: boolean;
  downloadName?: string;
}>();

defineEmits<{
  (e: "close"): void;
}>();
</script>
