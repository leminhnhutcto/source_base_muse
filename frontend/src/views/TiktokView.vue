<template>
  <div>
    <div class="card">
      <div class="card-header">
        <div>
          <div class="card-title">Xây Kênh &amp; Đăng TikTok Tự Động</div>
          <div class="card-sub">Quản lý tài khoản TikTok, lên lịch đăng khung giờ vàng và chạy daemon tự động (quyền điều khiển qua Strapi).</div>
        </div>
        <div class="row">
          <button class="btn btn-sm" @click="loadState">↻ Tải lại</button>
          <button class="btn btn-sm" :class="daemonRunning ? 'btn-danger' : 'btn-success'" @click="toggleDaemon">
            {{ daemonRunning ? "■ Tắt Daemon tự động" : "▶ Bật Daemon tự động" }}
          </button>
          <button class="btn btn-sm btn-primary" @click="generateSchedule">🗓 Tạo lịch đăng</button>
          <button class="btn btn-sm" @click="postBulkNow">🚀 Đăng ngay hàng loạt</button>
        </div>
      </div>

      <div class="grid-4" style="margin-bottom: 12px">
        <div class="stat-box">
          <div class="stat-label">Kênh TikTok</div>
          <div class="stat-value">{{ accounts.length }}</div>
        </div>
        <div class="stat-box">
          <div class="stat-label">Lịch chờ đăng</div>
          <div class="stat-value" style="color: var(--accent)">{{ pendingSchedules }}</div>
        </div>
        <div class="stat-box">
          <div class="stat-label">Đã đăng thành công</div>
          <div class="stat-value" style="color: var(--success)">{{ postedSchedules }}</div>
        </div>
        <div class="stat-box">
          <div class="stat-label">Trạng thái Daemon</div>
          <div class="stat-value" :style="{ color: daemonRunning ? 'var(--success)' : 'var(--text-muted)' }">
            {{ daemonRunning ? "ĐANG CHẠY" : "TẮT" }}
          </div>
        </div>
      </div>

      <div class="field">
        <label>Nhập nhanh tài khoản TikTok (Cookie / Token, mỗi dòng 1 kênh)</label>
        <textarea v-model="importText" placeholder="Dán cookie hoặc sessionid TikTok..."></textarea>
      </div>
      <div class="row">
        <button class="btn btn-primary" @click="importAccounts">+ Nhập tài khoản TikTok</button>
        <button class="btn" @click="pickSourceFolder">📁 Chọn thư mục video nguồn</button>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-header">
          <div class="card-title">Danh sách kênh TikTok ({{ accounts.length }})</div>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Kênh</th>
                <th>Trạng thái</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="accounts.length === 0">
                <td colspan="3" class="empty-state">Chưa có kênh TikTok nào.</td>
              </tr>
              <tr v-for="acc in accounts" :key="acc.id">
                <td>
                  <strong>{{ acc.handle || acc.nickname || acc.id }}</strong>
                  <div class="card-sub">{{ acc.uid || "" }}</div>
                </td>
                <td>
                  <span class="badge" :class="acc.status === 'live' || acc.valid ? 'badge-success' : ''">
                    {{ acc.status || "ready" }}
                  </span>
                </td>
                <td>
                  <div class="row">
                    <button class="btn btn-sm" @click="openBrowser(acc.id)">🌐 Mở</button>
                    <button class="btn btn-sm" @click="checkAccount(acc.id)">✓ Check</button>
                    <button class="btn btn-sm btn-danger" @click="deleteAccount(acc.id)">✕</button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div class="card-title">Lịch đăng tự động ({{ schedules.length }})</div>
          <button class="btn btn-sm btn-danger" @click="clearSchedules" v-if="schedules.length">Xóa lịch</button>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Video</th>
                <th>Thời gian</th>
                <th>Trạng thái</th>
                <th>Chạy</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="schedules.length === 0">
                <td colspan="4" class="empty-state">Chưa có lịch đăng nào.</td>
              </tr>
              <tr v-for="item in schedules" :key="item.id">
                <td class="mono" style="font-size: 11.5px">{{ item.filename || item.title || item.id }}</td>
                <td>{{ item.scheduledAt || item.timeSlot || "—" }}</td>
                <td><span class="badge">{{ item.status || "pending" }}</span></td>
                <td>
                  <button class="btn btn-sm btn-primary" @click="runScheduleNow(item.id)">▶</button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useAppState } from "../composables/useAppState";
import { useStudioApi } from "../composables/useStudioApi";

interface TikTokAccount {
  id: string;
  handle?: string;
  nickname?: string;
  uid?: string;
  status?: string;
  valid?: boolean;
}

interface TikTokSchedule {
  id: string;
  filename?: string;
  title?: string;
  scheduledAt?: string;
  timeSlot?: string;
  status?: string;
}

const { request } = useStudioApi();
const { pushToast } = useAppState();

const accounts = ref<TikTokAccount[]>([]);
const schedules = ref<TikTokSchedule[]>([]);
const daemonRunning = ref(false);
const importText = ref("");

const pendingSchedules = computed(() => schedules.value.filter((s) => s.status !== "posted" && s.status !== "done").length);
const postedSchedules = computed(() => schedules.value.filter((s) => s.status === "posted" || s.status === "done").length);

async function loadState() {
  const res = await request<{
    accounts?: TikTokAccount[];
    schedules?: TikTokSchedule[];
    schedule?: TikTokSchedule[];
    daemonRunning?: boolean;
    config?: { daemonEnabled?: boolean };
  }>("/admin/tiktok-channel/state");

  if (res.ok && res.data) {
    accounts.value = res.data.accounts || [];
    schedules.value = res.data.schedules || res.data.schedule || [];
    daemonRunning.value = Boolean(res.data.daemonRunning ?? res.data.config?.daemonEnabled);
  }
}

async function importAccounts() {
  if (!importText.value.trim()) return;
  const res = await request("/admin/tiktok-channel/accounts/import", {
    method: "POST",
    body: { raw: importText.value },
  });
  if (res.ok) {
    importText.value = "";
    pushToast("Đã nhập tài khoản TikTok.", "success");
    await loadState();
  }
}

async function toggleDaemon() {
  const res = await request("/admin/tiktok-channel/daemon/toggle", {
    method: "POST",
    body: { enabled: !daemonRunning.value },
  });
  if (res.ok) {
    daemonRunning.value = !daemonRunning.value;
    pushToast(daemonRunning.value ? "Đã bật Daemon đăng TikTok." : "Đã tắt Daemon.", "info");
  }
}

async function pickSourceFolder() {
  const picked = await window.megaToolApi.chooseCustomFolder("Chọn thư mục chứa video TikTok");
  if (picked.canceled || !picked.folderPath) return;
  const res = await request("/admin/tiktok-channel/config", {
    method: "POST",
    body: { sourceFolder: picked.folderPath },
  });
  if (res.ok) pushToast(`Đã đặt thư mục nguồn: ${picked.folderPath}`, "success");
}

async function generateSchedule() {
  const res = await request("/admin/tiktok-channel/schedule/generate", { method: "POST", body: {} });
  if (res.ok) {
    pushToast("Đã tạo lịch đăng khung giờ vàng.", "success");
    await loadState();
  }
}

async function postBulkNow() {
  const res = await request("/admin/tiktok-channel/post-bulk-now", { method: "POST", body: {} });
  if (res.ok) pushToast("Đã khởi chạy đăng video hàng loạt.", "info");
}

async function openBrowser(accountId: string) {
  await request("/admin/tiktok-channel/accounts/open-browser", { method: "POST", body: { accountId } });
}

async function checkAccount(accountId: string) {
  const res = await request("/admin/tiktok-channel/accounts/check", { method: "POST", body: { accountId } });
  if (res.ok) {
    pushToast("Đã kiểm tra kênh TikTok.", "success");
    await loadState();
  }
}

async function deleteAccount(accountId: string) {
  const res = await request("/admin/tiktok-channel/accounts/delete", { method: "POST", body: { accountId } });
  if (res.ok) await loadState();
}

async function runScheduleNow(scheduleId: string) {
  const res = await request("/admin/tiktok-channel/schedule/run-now", { method: "POST", body: { id: scheduleId } });
  if (res.ok) pushToast("Đã kích hoạt đăng bài ngay.", "info");
}

async function clearSchedules() {
  const res = await request("/admin/tiktok-channel/schedule/clear", { method: "POST", body: {} });
  if (res.ok) await loadState();
}

onMounted(loadState);
</script>
