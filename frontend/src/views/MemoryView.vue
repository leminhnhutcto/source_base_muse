<template>
  <div>
    <div class="card">
      <div class="card-header">
        <div>
          <div class="card-title">Giải Phóng Bộ Nhớ RAM &amp; Tối Ưu Hệ Thống</div>
          <div class="card-sub">Kiểm tra mức tiêu thụ RAM của Electron, Node.js, Chrome nền và dọn dẹp bộ nhớ đệm 1 chạm.</div>
        </div>
        <div class="row">
          <button class="btn btn-sm" @click="loadDiagnostics">↻ Đo lại</button>
          <button class="btn btn-primary" :disabled="optimizing" @click="runOptimize">
            {{ optimizing ? "Đang dọn dẹp..." : "🧹 Giải phóng RAM ngay" }}
          </button>
        </div>
      </div>

      <div class="grid-4" v-if="diag">
        <div class="stat-box">
          <div class="stat-label">RSS Process</div>
          <div class="stat-value">{{ diag.rssMb ?? "—" }} MB</div>
        </div>
        <div class="stat-box">
          <div class="stat-label">Heap Used</div>
          <div class="stat-value">{{ diag.heapUsedMb ?? "—" }} MB</div>
        </div>
        <div class="stat-box">
          <div class="stat-label">RAM Hệ thống trống</div>
          <div class="stat-value" style="color: var(--success)">{{ diag.freeSystemMb ?? "—" }} MB</div>
        </div>
        <div class="stat-box">
          <div class="stat-label">Tiến trình Chrome</div>
          <div class="stat-value">{{ diag.chromeProcesses ?? 0 }}</div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from "vue";
import { useAppState } from "../composables/useAppState";
import { useStudioApi } from "../composables/useStudioApi";

interface MemoryDiag {
  rssMb?: number;
  heapUsedMb?: number;
  freeSystemMb?: number;
  chromeProcesses?: number;
}

const { request } = useStudioApi();
const { pushToast } = useAppState();

const diag = ref<MemoryDiag | null>(null);
const optimizing = ref(false);

async function loadDiagnostics() {
  const res = await request<MemoryDiag>("/admin/memory/diagnostics");
  if (res.ok && res.data) {
    diag.value = res.data;
  }
}

async function runOptimize() {
  optimizing.value = true;
  const res = await request("/admin/memory/optimize", { method: "POST", body: {} });
  optimizing.value = false;
  if (res.ok) {
    pushToast("Đã giải phóng bộ nhớ RAM & cache thành công!", "success");
    await loadDiagnostics();
  }
}

onMounted(loadDiagnostics);
</script>
