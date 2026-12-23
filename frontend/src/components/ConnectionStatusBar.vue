<template>
  <div v-if="isRuntimeOffline" class="conn-banner">
    <div>
      <strong>⚠ Mất kết nối máy chủ xác thực:</strong>
      {{ snapshot.errorMessage || "Các tác vụ thực thi tạm thời bị khóa cho đến khi kết nối lại." }}
    </div>
    <button class="btn btn-sm btn-primary" :disabled="refreshLoading" @click="retryConnection">
      {{ refreshLoading ? "Đang thử lại..." : "↻ Thử lại ngay" }}
    </button>
  </div>
</template>

<script setup lang="ts">
import { useAuthStore } from "../composables/useAuthStore";

const { snapshot, isRuntimeOffline, refreshLoading, retryConnection } = useAuthStore();
</script>
