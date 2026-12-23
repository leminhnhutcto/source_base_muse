<template>
  <div>
    <div class="card">
      <div class="card-header">
        <div>
          <div class="card-title">Nhật ký &amp; Tiến trình hệ thống</div>
          <div class="card-sub">Theo dõi các tác vụ đang chạy và nhật ký hoạt động thời gian thực.</div>
        </div>
        <div class="row">
          <button class="btn btn-sm" @click="loadAll">↻ Làm mới</button>
          <button class="btn btn-sm btn-danger" @click="cancelAll">■ Hủy tác vụ đang chạy</button>
        </div>
      </div>

      <div class="table-wrap" style="margin-bottom: 14px">
        <table>
          <thead>
            <tr>
              <th>ID</th>
              <th>Loại</th>
              <th>Prompt / Mô tả</th>
              <th>Trạng thái</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="tasks.length === 0">
              <td colspan="4" class="empty-state">Không có tiến trình nào.</td>
            </tr>
            <tr v-for="t in tasks" :key="t.id">
              <td class="mono">{{ t.id }}</td>
              <td>{{ t.type || t.mode || "video" }}</td>
              <td>{{ t.prompt || t.title || "—" }}</td>
              <td><span class="badge">{{ t.status || "pending" }}</span></td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="card-title" style="margin-bottom: 8px">Nhật ký gần nhất ({{ logs.length }})</div>
      <div
        class="mono"
        style="
          background: var(--bg-input);
          border: 1px solid var(--border);
          border-radius: 10px;
          padding: 12px;
          max-height: 300px;
          overflow-y: auto;
          font-size: 11.5px;
          line-height: 1.55;
        "
      >
        <div v-if="logs.length === 0" style="color: var(--text-muted)">Chưa có nhật ký nào.</div>
        <div v-for="(l, idx) in logs" :key="idx">
          [{{ l.ts || l.time || "" }}] [{{ l.level || "info" }}] {{ l.message || l.msg || l }}
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from "vue";
import { useAppState } from "../composables/useAppState";
import { useStudioApi } from "../composables/useStudioApi";

interface TaskItem {
  id: string;
  type?: string;
  mode?: string;
  prompt?: string;
  title?: string;
  status?: string;
}

interface LogItem {
  ts?: string;
  time?: string;
  level?: string;
  message?: string;
  msg?: string;
}

const { request } = useStudioApi();
const { pushToast, setNavCount } = useAppState();

const tasks = ref<TaskItem[]>([]);
const logs = ref<LogItem[]>([]);

async function loadAll() {
  const tRes = await request<{ tasks?: TaskItem[] } | TaskItem[]>("/admin/tasks");
  if (tRes.ok && tRes.data) {
    tasks.value = Array.isArray(tRes.data) ? tRes.data : tRes.data.tasks || [];
    setNavCount("tasks", tasks.value.length);
  }
  const lRes = await request<{ logs?: LogItem[] } | LogItem[]>("/admin/logs");
  if (lRes.ok && lRes.data) {
    logs.value = Array.isArray(lRes.data) ? lRes.data : lRes.data.logs || [];
  }
}

async function cancelAll() {
  const res = await request("/admin/generate/cancel", { method: "POST", body: {} });
  if (res.ok) pushToast("Đã gửi lệnh hủy tác vụ.", "info");
}

onMounted(loadAll);
</script>
