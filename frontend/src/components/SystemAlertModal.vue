<template>
  <div v-if="isRevoked" class="modal-backdrop" style="z-index: 9500">
    <div class="modal-box">
      <div style="font-size: 18px; font-weight: 800; color: var(--danger); margin-bottom: 10px">
        ⚠ Phiên đăng nhập đã bị thu hồi
      </div>
      <p style="margin: 0 0 18px; color: var(--text-muted); line-height: 1.55">
        {{
          snapshot.revokedReason ||
          "Tài khoản hoặc thiết bị của bạn đã bị thu hồi quyền truy cập trên hệ thống. Bấm OK để thoát ứng dụng."
        }}
      </p>
      <div class="row" style="justify-content: flex-end">
        <button class="btn btn-danger" @click="confirmQuit">OK — Thoát ứng dụng</button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useAuthStore } from "../composables/useAuthStore";

const { snapshot, isRevoked } = useAuthStore();

async function confirmQuit() {
  await window.megaToolApi.quitApp();
}
</script>
