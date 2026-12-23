<template>
  <section class="memory-view">
    <!-- TOPBAR -->
    <div class="mem-topbar">
      <div class="mem-topbar-main">
        <div class="mem-topbar-left">
          <div class="mem-view-title">
            <span>🧹</span>
            <span>Giải Phóng Bộ Nhớ Tool &amp; Chrome — Chống Đơ &amp; Giật Lag Máy</span>
          </div>
          <div class="mem-stat-pills">
            <span class="mem-stat-pill">
              RAM Máy: <strong>{{ sysPctDisplay }}</strong>
            </span>
            <span class="mem-stat-pill">
              Chrome của Tool: <strong>{{ chromeCount }}</strong>
            </span>
            <span class="mem-stat-pill">
              Cache dọn được: <strong>{{ cacheTotalMb }} MB</strong>
            </span>
          </div>
        </div>
        <div class="mem-action-cluster">
          <button
            type="button"
            class="btn btn-soft btn-sm"
            style="font-weight: 800"
            :disabled="busy || loadingDiag"
            @click="loadMemoryDiagnostics({ toast: true })"
          >
            {{ loadingDiag ? "⏳ Đang đo RAM..." : "🔄 Kiểm Tra Lại RAM" }}
          </button>
          <button
            type="button"
            class="btn btn-primary btn-sm btn-glow-run"
            style="font-weight: 900"
            :disabled="busy"
            @click="runMemoryOptimization('smart')"
          >
            {{ busy ? "⏳ Đang giải phóng RAM..." : "⚡ Giải Phóng Bộ Nhớ & Chrome Ngay" }}
          </button>
        </div>
      </div>
    </div>

    <div class="mem-stack">
      <!-- 4 LIVE DIAGNOSTIC CARDS -->
      <div class="mem-diag-grid">
        <div class="card mem-diag-card">
          <div class="mem-card-kicker">💻 RAM MÁY TÍNH HIỆN TẠI</div>
          <div class="mem-card-value" :style="{ color: sysPctColor }">{{ sysPctDisplay }}</div>
          <div class="mem-progress-track">
            <div
              class="mem-progress-fill"
              :style="{ width: sysBarWidth, background: sysBarGradient }"
            ></div>
          </div>
          <div class="mem-card-detail">{{ sysDetailText }}</div>
        </div>

        <div class="card mem-diag-card">
          <div class="mem-card-kicker">🚀 BỘ NHỚ CỦA TOOL (APP &amp; SERVER)</div>
          <div class="mem-card-value mem-val-green">{{ toolRssDisplay }}</div>
          <div class="mem-card-detail">{{ toolDetailText }}</div>
        </div>

        <div class="card mem-diag-card">
          <div class="mem-card-kicker">🌐 CHROME CHẠY NGẦM CỦA TOOL</div>
          <div class="mem-card-value mem-val-blue">{{ chromeCount }} phiên</div>
          <div class="mem-card-detail">{{ chromeDetailText }}</div>
        </div>

        <div class="card mem-diag-card">
          <div class="mem-card-kicker">🗂️ BỘ NHỚ ĐỆM CACHE &amp; FILE TẠM</div>
          <div class="mem-card-value mem-val-amber">{{ cacheTotalMb }} MB</div>
          <div class="mem-card-detail">{{ cacheDetailText }}</div>
        </div>
      </div>

      <!-- MAIN CLEANUP ACTIONS CARD -->
      <div class="card mem-cleanup-card">
        <div class="mem-cleanup-head">
          <span class="card-title">⚡ Trung Tâm Giải Phóng RAM &amp; Chống Đơ Lag Cho Tool + Chrome</span>
          <span class="badge mem-badge-ok">
            An toàn 100% · Không mất Ních · Không mất Video · Không đụng Chrome cá nhân
          </span>
        </div>

        <p class="mem-cleanup-desc">
          Khi chạy nhiều luồng tạo Video, Clone hoặc đăng kênh trong thời gian dài, các tiến trình Chrome ngầm và bộ nhớ
          đệm (GPUCache, Code Cache, dữ liệu tạm) sẽ tích tụ gây tốn RAM và đơ máy. Bấm nút bên dưới để thu hồi toàn bộ
          RAM ngay lập tức mà vẫn giữ nguyên phiên đăng nhập của tất cả Ních!
        </p>

        <div class="mem-actions-grid">
          <button
            type="button"
            class="btn btn-primary btn-glow-run mem-action-btn"
            :disabled="busy"
            @click="runMemoryOptimization('smart')"
          >
            <strong class="mem-action-title">⚡ 1. Giải Phóng RAM &amp; Đóng Chrome Nhàn Rỗi (Khuyên dùng)</strong>
            <span class="mem-action-sub">
              Lưu Cookie an toàn, đóng toàn bộ Chrome ngầm đang rảnh, xả RAM của Tool &amp; dọn Cache đệm (Không làm gián
              đoạn luồng đang tạo dở).
            </span>
          </button>

          <button
            type="button"
            class="btn btn-danger mem-action-btn"
            :disabled="busy"
            @click="runMemoryOptimization('force_all_chrome')"
          >
            <strong class="mem-action-title">🔥 2. Đóng Cưỡng Bức 100% Chrome Của Tool (Khi Máy Đơ Nặng)</strong>
            <span class="mem-action-sub">
              Tắt sạch toàn bộ Chrome do Tool mở ra, mở khóa Profile bị kẹt &amp; giải phóng tối đa RAM tức thì (Không
              đóng Chrome cá nhân bên ngoài của bạn).
            </span>
          </button>

          <button
            type="button"
            class="btn btn-soft mem-action-btn"
            :disabled="busy"
            @click="runMemoryOptimization('cache_only')"
          >
            <strong class="mem-action-title">🧹 3. Chỉ Dọn Sạch Cache Trình Duyệt &amp; File Tạm</strong>
            <span class="mem-action-sub">
              Xóa sạch hàng trăm MB/GB Cache rác trong các Profile Chrome và file render tạm trên ổ cứng, giữ nguyên 100%
              Cookie đăng nhập &amp; Video.
            </span>
          </button>
        </div>

        <div class="mem-banner">
          <template v-if="busy">
            ⏳ Đang lưu Cookie an toàn, đóng các tiến trình Chrome ngầm, xả RAM của Tool &amp; dọn sạch Cache đệm...
          </template>
          <template v-else-if="lastCleanup">
            ✅ <strong>Lần dọn gần nhất ({{ lastCleanupTime }}):</strong> Đã thu hồi
            <strong>~{{ lastCleanup.freedRamMb ?? 0 }} MB RAM</strong>, đóng
            <strong>{{ lastCleanup.closedChromeInstances ?? 0 }} phiên Chrome ngầm</strong> &amp; dọn sạch
            <strong>{{ lastCleanup.freedCacheMb ?? 0 }} MB Cache</strong> (RAM máy:
            {{ lastCleanup.usedRamPctBefore ?? sysPct }}% ➔
            <strong>{{ lastCleanup.usedRamPctAfter ?? sysPct }}%</strong> — Giữ nguyên 100% Cookie Ních &amp; Video).
          </template>
          <template v-else>
            🟢 Sẵn sàng tối ưu — Bấm [⚡ Giải Phóng RAM &amp; Đóng Chrome Nhàn Rỗi] bất cứ khi nào thấy máy nặng hoặc sau
            mỗi đợt chạy lớn!
          </template>
        </div>
      </div>

      <!-- AUTO ANTI-FREEZE PROTECTION SETTINGS -->
      <div class="card mem-autoguard-card">
        <div class="mem-autoguard-info">
          <strong class="mem-autoguard-title">
            🛡️ Chế Độ Tự Động Chống Đơ &amp; Giải Phóng RAM Cho Máy Cấu Hình Yếu
          </strong>
          <span class="mem-autoguard-sub">
            Khi bật: Mỗi khi RAM máy vượt 78% hoặc sau khi các luồng tạo Video đã chạy xong, Tool tự động thu hồi Chrome
            ngầm nhàn rỗi và xả bộ nhớ đệm để máy luôn mượt mà không bị treo.
          </span>
        </div>
        <label class="mem-autoguard-pill">
          <input
            type="checkbox"
            :checked="autoGuardEnabled"
            :disabled="autoGuardSaving"
            @change="onAutoGuardChange"
          />
          <span>⚡ Tự động bảo vệ &amp; xả RAM ngầm</span>
        </label>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useAppState } from "../composables/useAppState";
import { useStudioApi } from "../composables/useStudioApi";

interface MemorySystemDiag {
  usedRamPct?: number;
  usedRamMb?: number;
  totalRamMb?: number;
  freeRamMb?: number;
  cpuCores?: number;
}

interface MemoryToolDiag {
  rssMb?: number;
  heapUsedMb?: number;
  inMemoryJobsCount?: number;
}

interface MemoryChromeDiag {
  totalOpenInstances?: number;
  busyInstances?: number;
  idleInstances?: number;
  estimatedRamMb?: number;
}

interface MemoryCacheDiag {
  totalCleanableMb?: number;
  profileCount?: number;
  cacheMb?: number;
  tempMb?: number;
}

interface MemoryCleanupSummary {
  ts?: number;
  freedRamMb?: number;
  closedChromeInstances?: number;
  freedCacheMb?: number;
  usedRamPctBefore?: number;
  usedRamPctAfter?: number;
}

interface MemoryDiagnosticsPayload {
  system?: MemorySystemDiag;
  tool?: MemoryToolDiag;
  chrome?: MemoryChromeDiag;
  cache?: MemoryCacheDiag;
  autoGuardEnabled?: boolean;
  lastCleanup?: MemoryCleanupSummary | null;
}

interface MemoryOptimizeResponse {
  ok?: boolean;
  summary?: MemoryCleanupSummary;
  diagnostics?: MemoryDiagnosticsPayload;
  error?: string;
}

interface MemoryAutoGuardResponse {
  ok?: boolean;
  autoGuardEnabled?: boolean;
  diagnostics?: MemoryDiagnosticsPayload;
}

type OptimizeMode = "smart" | "force_all_chrome" | "cache_only";

const { request } = useStudioApi();
const { pushToast } = useAppState();

const diag = ref<MemoryDiagnosticsPayload | null>(null);
const loadingDiag = ref(false);
const busy = ref(false);
const autoGuardEnabled = ref(true);
const autoGuardSaving = ref(false);

const sysPct = computed(() => Number(diag.value?.system?.usedRamPct ?? 0));
const sysPctDisplay = computed(() => (diag.value ? `${sysPct.value}%` : "--%"));

const sysPctColor = computed(() => {
  if (!diag.value) return "var(--text)";
  if (sysPct.value >= 82) return "#dc2626";
  if (sysPct.value >= 70) return "#d97706";
  return "var(--text)";
});

const sysBarWidth = computed(() => {
  if (!diag.value) return "35%";
  return `${Math.min(100, Math.max(4, sysPct.value))}%`;
});

const sysBarGradient = computed(() => {
  if (sysPct.value >= 82) return "linear-gradient(90deg, #ef4444, #dc2626)";
  if (sysPct.value >= 70) return "linear-gradient(90deg, #f59e0b, #d97706)";
  return "linear-gradient(90deg, #10b981, #059669)";
});

const sysDetailText = computed(() => {
  if (!diag.value?.system) return "Đang đo dung lượng RAM máy...";
  const sys = diag.value.system;
  const usedGb = (Number(sys.usedRamMb || 0) / 1024).toFixed(1);
  const totalGb = (Number(sys.totalRamMb || 0) / 1024).toFixed(1);
  const freeMb = Number(sys.freeRamMb ?? 0);
  const cores = sys.cpuCores || 4;
  return `Đã dùng ${usedGb} GB / ${totalGb} GB (Trống ${freeMb} MB · ${cores} nhân CPU)`;
});

const toolRssDisplay = computed(() => {
  if (!diag.value?.tool) return "-- MB";
  return `${diag.value.tool.rssMb ?? 0} MB`;
});

const toolDetailText = computed(() => {
  if (!diag.value?.tool) return "Heap JS: -- MB · Tác vụ đệm: 0";
  const t = diag.value.tool;
  return `Heap JS: ${t.heapUsedMb ?? 0} MB · Tác vụ đệm: ${t.inMemoryJobsCount ?? 0}`;
});

const chromeCount = computed(() => Number(diag.value?.chrome?.totalOpenInstances ?? 0));

const chromeDetailText = computed(() => {
  if (!diag.value?.chrome) return "Đang bận: 0 · Nhàn rỗi (nên đóng): 0";
  const c = diag.value.chrome;
  return `Đang bận: ${c.busyInstances ?? 0} · Nhàn rỗi (nên đóng): ${c.idleInstances ?? 0} (~${c.estimatedRamMb ?? 0} MB)`;
});

const cacheTotalMb = computed(() => Number(diag.value?.cache?.totalCleanableMb ?? 0));

const cacheDetailText = computed(() => {
  if (!diag.value?.cache) return "Giữ nguyên 100% Cookie Ních & Video đã tạo";
  const c = diag.value.cache;
  return `${c.profileCount ?? 0} Profile (${c.cacheMb ?? 0} MB Cache · ${c.tempMb ?? 0} MB File tạm) — Giữ 100% Ních & Video`;
});

const lastCleanup = computed(() => diag.value?.lastCleanup ?? null);

const lastCleanupTime = computed(() => {
  const ts = lastCleanup.value?.ts;
  const d = new Date(ts || Date.now());
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}:${String(
    d.getSeconds()
  ).padStart(2, "0")}`;
});

function applyDiagnostics(next: MemoryDiagnosticsPayload | null | undefined) {
  if (!next || typeof next !== "object") return;
  diag.value = next;
  if (typeof next.autoGuardEnabled === "boolean") {
    autoGuardEnabled.value = next.autoGuardEnabled;
  }
}

function releaseRendererMediaDecoders() {
  try {
    document.querySelectorAll<HTMLMediaElement>("video, audio").forEach((el) => {
      try {
        if (!el.paused) el.pause();
      } catch {
        // ignore
      }
    });
  } catch {
    // ignore
  }
}

async function loadMemoryDiagnostics(opts: { toast?: boolean; silent?: boolean; fast?: boolean } = {}) {
  const { toast = false, silent = false, fast = false } = opts;
  loadingDiag.value = true;
  try {
    const query: Record<string, string | number | boolean | undefined> = {};
    if (fast && !toast) {
      query.fast = 1;
    } else if (toast) {
      query.force = 1;
    }

    const res = await request<MemoryDiagnosticsPayload>("/admin/memory/diagnostics", {
      method: "GET",
      query: Object.keys(query).length ? query : undefined,
      silentError: silent,
    });

    if (res.ok && res.data) {
      applyDiagnostics(res.data);
      if (toast) {
        const d = res.data;
        pushToast(
          `💻 RAM máy hiện tại: ${d.system?.usedRamPct ?? 0}% · Chrome ngầm của Tool: ${
            d.chrome?.totalOpenInstances ?? 0
          } phiên · Cache dọn được: ${d.cache?.totalCleanableMb ?? 0} MB`,
          "info"
        );
      }
    }
  } finally {
    loadingDiag.value = false;
  }
}

async function runMemoryOptimization(mode: OptimizeMode = "smart") {
  if (busy.value) return;
  busy.value = true;
  try {
    releaseRendererMediaDecoders();
    const res = await request<MemoryOptimizeResponse>("/admin/memory/optimize", {
      method: "POST",
      body: { mode },
    });

    if (!res.ok) return;

    const payload = res.data || {};
    if (payload.diagnostics) {
      applyDiagnostics(payload.diagnostics);
    } else {
      await loadMemoryDiagnostics({ silent: true });
    }

    const s = payload.summary || {};
    pushToast(
      `🧹 Đã giải phóng ~${s.freedRamMb ?? 0} MB RAM, đóng ${s.closedChromeInstances ?? 0} Chrome ngầm & dọn ${
        s.freedCacheMb ?? 0
      } MB Cache (RAM: ${s.usedRamPctBefore ?? "--"}% ➔ ${s.usedRamPctAfter ?? "--"}%)!`,
      "success"
    );
  } finally {
    busy.value = false;
  }
}

async function onAutoGuardChange(event: Event) {
  const input = event.target as HTMLInputElement;
  const nextEnabled = Boolean(input.checked);
  const prevEnabled = autoGuardEnabled.value;
  autoGuardEnabled.value = nextEnabled;
  autoGuardSaving.value = true;
  try {
    const res = await request<MemoryAutoGuardResponse>("/admin/memory/auto-guard", {
      method: "POST",
      body: { enabled: nextEnabled },
    });

    if (!res.ok) {
      autoGuardEnabled.value = prevEnabled;
      return;
    }

    if (res.data?.diagnostics) {
      applyDiagnostics(res.data.diagnostics);
    }

    pushToast(
      nextEnabled
        ? "🛡️ Đã BẬT tự động bảo vệ & xả RAM ngầm khi RAM máy cao hoặc chạy xong luồng!"
        : "⏸ Đã TẮT tự động xả RAM ngầm (Bạn vẫn bấm nút Giải phóng RAM thủ công bất cứ lúc nào).",
      "info"
    );
  } catch {
    autoGuardEnabled.value = prevEnabled;
  } finally {
    autoGuardSaving.value = false;
  }
}

onMounted(() => {
  loadMemoryDiagnostics({ silent: true });
});
</script>

<style scoped>
.memory-view {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.mem-topbar {
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 11px 15px;
}

.mem-topbar-main {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px 14px;
  flex-wrap: wrap;
}

.mem-topbar-left {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.mem-view-title {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 15px;
  font-weight: 800;
  letter-spacing: -0.01em;
  color: var(--text);
}

.mem-stat-pills {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.mem-stat-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 25px;
  padding: 0 9px;
  border-radius: 99px;
  background: var(--bg-input);
  border: 1px solid var(--border-strong);
  font-size: 11.8px;
  font-weight: 700;
  color: var(--text-muted);
}

.mem-stat-pill strong {
  color: var(--text);
  font-size: 12.2px;
  font-weight: 900;
}

.mem-action-cluster {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  padding: 4px 6px;
  border-radius: 10px;
  background: var(--success-soft);
  border: 1px solid rgba(16, 185, 129, 0.4);
}

.mem-stack {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.mem-diag-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 10px;
}

.mem-diag-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-bottom: 0;
}

.mem-card-kicker {
  font-size: 11.5px;
  font-weight: 800;
  color: var(--text-muted);
}

.mem-card-value {
  font-size: 22px;
  font-weight: 900;
  color: var(--text);
  line-height: 1.2;
}

.mem-val-green {
  color: var(--success);
}

.mem-val-blue {
  color: #0284c7;
}

.mem-val-amber {
  color: var(--warning);
}

.mem-progress-track {
  height: 8px;
  border-radius: 99px;
  background: rgba(16, 185, 129, 0.14);
  overflow: hidden;
}

.mem-progress-fill {
  height: 100%;
  transition: width 0.3s ease;
}

.mem-card-detail {
  font-size: 11.4px;
  color: var(--text-muted);
}

.mem-cleanup-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-bottom: 0;
  border: 1.5px solid rgba(16, 185, 129, 0.38);
}

.mem-cleanup-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
}

.mem-badge-ok {
  background: var(--success-soft);
  color: var(--success);
  border: 1px solid rgba(16, 185, 129, 0.3);
  padding: 3px 9px;
  font-size: 11px;
  font-weight: 700;
}

.mem-cleanup-desc {
  font-size: 12.2px;
  color: var(--text-muted);
  margin: 0;
  line-height: 1.5;
}

.mem-actions-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
  gap: 10px;
}

.mem-action-btn {
  height: auto;
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: flex-start;
  gap: 4px;
  text-align: left;
  white-space: normal;
}

.mem-action-title {
  font-size: 13.5px;
  line-height: 1.35;
}

.mem-action-sub {
  font-size: 11.3px;
  font-weight: 500;
  opacity: 0.92;
  white-space: normal;
  line-height: 1.45;
}

.btn-soft {
  background: var(--bg-input);
  border-color: var(--border-strong);
  color: var(--text);
}

.btn-soft:hover:not(:disabled) {
  background: var(--bg-hover);
  border-color: var(--accent);
}

.btn-glow-run {
  background: linear-gradient(135deg, #10b981, #059669);
  border-color: #059669;
  color: #ffffff;
  box-shadow: 0 4px 14px rgba(16, 185, 129, 0.28);
  transition: transform 0.16s ease, box-shadow 0.16s ease, filter 0.16s ease;
}

.btn-glow-run:hover:not(:disabled) {
  transform: translateY(-1px);
  box-shadow: 0 6px 20px rgba(16, 185, 129, 0.42);
  filter: brightness(1.04);
}

.mem-banner {
  padding: 10px 12px;
  border-radius: 9px;
  background: rgba(16, 185, 129, 0.09);
  border: 1px solid rgba(16, 185, 129, 0.28);
  font-size: 12.2px;
  font-weight: 700;
  color: var(--success);
  line-height: 1.5;
}

.mem-autoguard-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 0;
}

.mem-autoguard-info {
  display: flex;
  flex-direction: column;
  gap: 3px;
  flex: 1;
  min-width: 240px;
}

.mem-autoguard-title {
  font-size: 13px;
  color: var(--text);
}

.mem-autoguard-sub {
  font-size: 11.8px;
  color: var(--text-muted);
  line-height: 1.45;
}

.mem-autoguard-pill {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 7px 14px;
  border-radius: 99px;
  background: rgba(16, 185, 129, 0.12);
  border: 1px solid rgba(16, 185, 129, 0.35);
  cursor: pointer;
  font-weight: 800;
  font-size: 12.2px;
  color: var(--success);
  user-select: none;
}

.mem-autoguard-pill input[type="checkbox"] {
  width: 15px;
  height: 15px;
  accent-color: #10b981;
  cursor: pointer;
}
</style>
