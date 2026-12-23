<template>
  <section class="tasks-view-panel" id="view-tasks">
    <div class="tasks-topbar">
      <div class="topbar-left">
        <div class="view-title">
          <span>◷</span>
          <span>Nhật ký Tiến trình &amp; Hoạt động Hệ thống</span>
        </div>
        <span class="stat-pill">
          Tiến trình: <strong>{{ tasks.length }}</strong>
        </span>
        <span class="stat-pill">
          Nhật ký: <strong>{{ logs.length }}</strong>
        </span>
      </div>

      <div class="topbar-actions">
        <label class="auto-refresh-toggle" title="Tự động cập nhật tiến trình và nhật ký mỗi 5 giây">
          <input v-model="autoRefresh" type="checkbox" />
          <span>⏱ Tự động làm mới (5s)</span>
        </label>
        <button
          class="btn btn-sm"
          id="btnRefreshTasks"
          type="button"
          :disabled="loading"
          @click="loadTasksAndLogs(false)"
        >
          {{ loading ? "⏳ Đang tải..." : "🔄 Làm mới" }}
        </button>
        <button
          class="btn btn-danger btn-sm"
          id="btnClearTasks"
          type="button"
          :disabled="clearing"
          @click="clearTasks"
        >
          {{ clearing ? "⏳ Đang xóa..." : "🗑 Xóa lịch sử tiến trình" }}
        </button>
      </div>
    </div>

    <div class="grid-2 tasks-split-grid">
      <div class="table-card">
        <div class="table-card-header">
          <span>Lịch sử Tiến trình Tạo Video &amp; Ảnh</span>
        </div>
        <div class="table-scroll">
          <table class="data-table">
            <thead>
              <tr>
                <th style="width: 18%">Mã Task</th>
                <th style="width: 22%">Loại / Model</th>
                <th style="width: 34%">Mô tả</th>
                <th style="width: 15%">Trạng thái</th>
                <th style="width: 11%">Thời gian</th>
              </tr>
            </thead>
            <tbody id="tasksTableBody">
              <tr v-if="tasks.length === 0">
                <td colspan="5" class="tasks-empty-cell">
                  Chưa có tiến trình nào.
                </td>
              </tr>
              <tr v-for="t in tasks" :key="t.id">
                <td class="cell-code">
                  <code>{{ t.id }}</code>
                </td>
                <td>
                  <strong>{{ t.type || t.mode || "video" }}</strong>
                  <span v-if="t.model"> · {{ t.model }}</span>
                </td>
                <td class="cell-prompt" :title="t.prompt || t.title || ''">
                  {{ truncatePrompt(t.prompt || t.title || "") }}
                </td>
                <td>
                  <span
                    v-if="t.status === 'succeeded'"
                    class="badge badge-ok"
                  >
                    Thành công
                  </span>
                  <span
                    v-else-if="t.status === 'failed'"
                    class="badge badge-fail"
                    :title="t.error || ''"
                  >
                    Lỗi
                  </span>
                  <span v-else class="badge badge-running">
                    Đang chạy
                  </span>
                </td>
                <td>{{ formatDuration(t.duration_ms) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="table-card">
        <div class="table-card-header">
          <span>Nhật ký hoạt động trực tiếp</span>
        </div>
        <div class="table-scroll logs-scroll">
          <pre class="code-block" id="engineLogsBox">{{ formattedLogsText }}</pre>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useAppState } from "../composables/useAppState";
import { useAuthStore } from "../composables/useAuthStore";
import { useStudioApi } from "../composables/useStudioApi";

interface TaskEntry {
  id: string;
  type?: string;
  mode?: string;
  model?: string;
  prompt?: string;
  title?: string;
  status?: string;
  error?: string;
  duration_ms?: number;
}

interface LogEntry {
  time?: string;
  ts?: string;
  level?: string;
  message?: string;
  msg?: string;
}

const { request } = useStudioApi();
const { guardRunnableTask } = useAuthStore();
const { pushToast, setNavCount } = useAppState();

const tasks = ref<TaskEntry[]>([]);
const logs = ref<Array<LogEntry | string>>([]);
const initialLoaded = ref(false);
const loading = ref(false);
const clearing = ref(false);
const autoRefresh = ref(true);

let refreshTimer: ReturnType<typeof setInterval> | null = null;

function truncatePrompt(text: string): string {
  const s = String(text || "");
  return s.length > 70 ? `${s.slice(0, 70)}…` : s;
}

function formatDuration(ms?: number): string {
  if (!ms) return "—";
  return `${(Number(ms) / 1000).toFixed(1)}s`;
}

const formattedLogsText = computed<string>(() => {
  if (!initialLoaded.value) return "Đang tải nhật ký...";
  if (!logs.value.length) return "Chưa có nhật ký hoạt động.";
  return logs.value
    .map((entry) => {
      if (typeof entry === "string") return entry;
      const t = entry.time || entry.ts || "";
      const lvl = String(entry.level || "info").toUpperCase();
      const msg = entry.message || entry.msg || "";
      return `[${t}] [${lvl}] ${msg}`;
    })
    .join("\n");
});

async function loadTasksAndLogs(silent = false) {
  if (!silent) loading.value = true;
  try {
    const [tRes, lRes] = await Promise.all([
      request<{ tasks?: TaskEntry[] } | TaskEntry[]>("/admin/tasks", {
        silentError: silent,
      }),
      request<{ logs?: Array<LogEntry | string> } | Array<LogEntry | string>>("/admin/logs", {
        silentError: silent,
      }),
    ]);

    if (tRes.ok && tRes.data) {
      tasks.value = Array.isArray(tRes.data) ? tRes.data : tRes.data.tasks || [];
      setNavCount("tasks", tasks.value.length);
    }

    if (lRes.ok && lRes.data) {
      logs.value = Array.isArray(lRes.data) ? lRes.data : lRes.data.logs || [];
    }

    initialLoaded.value = true;
  } finally {
    if (!silent) loading.value = false;
  }
}

async function clearTasks() {
  if (!guardRunnableTask()) return;
  clearing.value = true;
  try {
    const res = await request("/admin/tasks", { method: "DELETE" });
    if (res.ok) {
      pushToast("Đã xóa lịch sử tiến trình.", "success");
      await loadTasksAndLogs(false);
    }
  } finally {
    clearing.value = false;
  }
}

function stopPolling() {
  if (refreshTimer) {
    clearInterval(refreshTimer);
    refreshTimer = null;
  }
}

function startPolling() {
  stopPolling();
  if (!autoRefresh.value) return;
  refreshTimer = setInterval(() => {
    loadTasksAndLogs(true);
  }, 5000);
}

watch(autoRefresh, (enabled) => {
  if (enabled) startPolling();
  else stopPolling();
});

onMounted(() => {
  loadTasksAndLogs(false);
  startPolling();
});

onBeforeUnmount(() => {
  stopPolling();
});
</script>

<style scoped>
.tasks-view-panel {
  display: flex;
  flex-direction: column;
  gap: 14px;
  height: calc(100vh - 96px);
  min-height: 460px;
}

.tasks-topbar {
  background: var(--bg-card);
  border: 1px solid var(--border-strong);
  border-radius: 12px;
  padding: 11px 15px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  flex-shrink: 0;
}

.topbar-left {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.view-title {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 15px;
  font-weight: 800;
  letter-spacing: -0.1px;
  white-space: nowrap;
}

.stat-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 24px;
  padding: 0 9px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 700;
  background: var(--bg-input);
  border: 1px solid var(--border);
  color: var(--text-muted);
}

.stat-pill strong {
  color: var(--text);
  font-weight: 800;
}

.topbar-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.auto-refresh-toggle {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border-radius: 8px;
  background: var(--bg-input);
  border: 1px solid var(--border);
  font-size: 12px;
  font-weight: 600;
  color: var(--text-muted);
  cursor: pointer;
  user-select: none;
}

.auto-refresh-toggle input {
  margin: 0;
  accent-color: var(--accent);
}

.tasks-split-grid {
  flex: 1;
  min-height: 0;
  align-items: stretch;
}

@media (max-width: 1024px) {
  .tasks-view-panel {
    height: auto;
  }
  .tasks-split-grid {
    grid-template-columns: 1fr;
  }
}

.table-card {
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: 12px;
  box-shadow: var(--shadow);
  min-height: 320px;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.table-card-header {
  padding: 10px 12px;
  font-weight: 800;
  font-size: 13px;
  border-bottom: 1px solid var(--border);
  background: var(--bg-elevated);
  flex-shrink: 0;
}

.table-scroll {
  flex: 1;
  overflow: auto;
  min-height: 0;
}

.logs-scroll {
  padding: 12px;
}

.data-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
  table-layout: fixed;
}

.data-table thead th {
  position: sticky;
  top: 0;
  z-index: 4;
  background: var(--bg-input);
  color: var(--text-muted);
  font-size: 10.5px;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.25px;
  padding: 8px 8px;
  text-align: left;
  border-bottom: 1px solid var(--border-strong);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.data-table tbody tr {
  border-bottom: 1px solid var(--border);
  transition: background 0.1s ease;
}

.data-table tbody tr:hover {
  background: var(--bg-hover);
}

.data-table td {
  padding: 7px 8px;
  vertical-align: middle;
  overflow: hidden;
  text-overflow: ellipsis;
}

.cell-code code {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11px;
  color: var(--text-muted);
}

.cell-prompt {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.tasks-empty-cell {
  text-align: center;
  padding: 24px !important;
  color: var(--text-muted);
}

.badge-running {
  background: var(--accent-soft);
  color: var(--accent);
}

.badge-ok {
  background: var(--success-soft);
  color: var(--success);
}

.badge-fail {
  background: var(--danger-soft);
  color: var(--danger);
}

.code-block {
  background: var(--bg-input);
  color: var(--text);
  padding: 12px;
  border-radius: 10px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px;
  line-height: 1.55;
  border: 1px solid var(--border-strong);
  height: 100%;
  min-height: 260px;
  margin: 0;
  overflow: auto;
  white-space: pre-wrap;
  word-break: break-word;
}
</style>
