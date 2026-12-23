<template>
  <div v-if="isLocked" class="modal-backdrop">
    <div class="modal-box">
      <div class="row" style="margin-bottom: 14px">
        <img src="/logo.png" alt="Logo" style="width: 42px; height: 42px; border-radius: 10px" />
        <div>
          <div style="font-size: 18px; font-weight: 800">Mega Tool Muse</div>
          <div class="card-sub">Xác thực tài khoản qua Google &amp; Strapi</div>
        </div>
      </div>

      <!-- BOOTING -->
      <div v-if="snapshot.mode === 'BOOTING'" class="col" style="padding: 16px 0">
        <div style="font-weight: 600">Đang kiểm tra phiên đăng nhập...</div>
        <div class="card-sub">Vui lòng đợi trong giây lát trong khi ứng dụng xác thực với máy chủ.</div>
      </div>

      <!-- STARTUP_OFFLINE -->
      <div v-else-if="snapshot.mode === 'STARTUP_OFFLINE'" class="col" style="gap: 12px">
        <div
          style="
            padding: 12px;
            border-radius: 10px;
            background: var(--danger-soft);
            border: 1px solid rgba(239, 68, 68, 0.35);
            color: var(--danger);
            font-size: 13px;
          "
        >
          {{ snapshot.errorMessage || "Không thể kết nối máy chủ xác thực lúc khởi động." }}
        </div>
        <div class="card-sub">
          Ứng dụng yêu cầu kết nối Internet ở bước khởi động để xác minh quyền sử dụng.
        </div>
        <button class="btn btn-primary" :disabled="refreshLoading" @click="retryConnection">
          {{ refreshLoading ? "Đang kết nối lại..." : "↻ Thử lại kết nối ngay" }}
        </button>
        <button class="btn" @click="logout">Đăng xuất &amp; đổi tài khoản</button>
      </div>

      <!-- UNAUTHENTICATED -->
      <div v-else class="col" style="gap: 12px">
        <div
          v-if="snapshot.errorMessage"
          style="
            padding: 11px 12px;
            border-radius: 10px;
            background: var(--danger-soft);
            border: 1px solid rgba(239, 68, 68, 0.35);
            color: var(--danger);
            font-size: 12.5px;
          "
        >
          {{ snapshot.errorMessage }}
        </div>

        <p class="card-sub" style="margin: 0">
          Đăng nhập bằng tài khoản Google đã đăng ký để đồng bộ gói cước và danh sách tính năng được cấp quyền.
        </p>

        <button
          class="btn btn-primary"
          style="padding: 11px 16px; font-size: 14px"
          :disabled="loginLoading"
          @click="loginWithGoogle"
        >
          {{ loginLoading ? "Đang chờ xác thực từ trình duyệt..." : "Đăng nhập bằng Google" }}
        </button>
      </div>

      <div style="margin-top: 18px; padding-top: 14px; border-top: 1px solid var(--border)">
        <div class="card-sub" style="margin-bottom: 6px">Mã thiết bị (HWID):</div>
        <div class="hwid-box">
          <span>{{ snapshot.hwid || "..." }}</span>
          <button class="btn btn-sm" @click="copyHwid">Sao chép</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useAppState } from "../composables/useAppState";
import { useAuthStore } from "../composables/useAuthStore";

const { snapshot, isLocked, loginLoading, refreshLoading, loginWithGoogle, retryConnection, logout } =
  useAuthStore();
const { pushToast } = useAppState();

async function copyHwid() {
  if (!snapshot.value.hwid) return;
  await window.megaToolApi.copyText(snapshot.value.hwid);
  pushToast("Đã sao chép mã thiết bị (HWID).", "success");
}
</script>
