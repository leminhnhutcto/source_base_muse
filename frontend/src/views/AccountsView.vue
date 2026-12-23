<template>
  <div>
    <div class="card">
      <div class="card-header">
        <div>
          <div class="card-title">Quản lý Tài khoản Muse.ai &amp; Proxy</div>
          <div class="card-sub">Thêm cookie/tài khoản, kiểm tra trạng thái sống/chết, đào tạo Muse, buff invite và quản lý proxy pool.</div>
        </div>
        <div class="row">
          <button class="btn btn-sm" @click="loadAccounts">↻ Tải lại</button>
          <button class="btn btn-sm btn-primary" @click="browserLogin">🌐 Đăng nhập bằng trình duyệt</button>
          <button class="btn btn-sm" @click="startSmartCheck">✓ Smart Check</button>
          <button class="btn btn-sm" @click="startMuseTraining">⚡ Train Muse</button>
          <button class="btn btn-sm" @click="syncFreeProxies">🛡 Đồng bộ Proxy</button>
          <button class="btn btn-sm btn-danger" @click="pruneDead">🧹 Xóa nick lỗi</button>
        </div>
      </div>

      <div class="grid-4" style="margin-bottom: 12px">
        <div class="stat-box">
          <div class="stat-label">Tổng tài khoản</div>
          <div class="stat-value">{{ accounts.length }}</div>
        </div>
        <div class="stat-box">
          <div class="stat-label">Đang hoạt động</div>
          <div class="stat-value" style="color: var(--success)">{{ activeCount }}</div>
        </div>
        <div class="stat-box">
          <div class="stat-label">Giới hạn Video</div>
          <div class="stat-value" style="color: var(--warning)">{{ limitedCount }}</div>
        </div>
        <div class="stat-box">
          <div class="stat-label">Proxy Pool sống</div>
          <div class="stat-value" style="color: var(--accent)">{{ liveProxyCount }}</div>
        </div>
      </div>

      <div class="field">
        <label>Nhập nhanh Cookie / Token Muse (hỗ trợ dán nhiều dòng)</label>
        <textarea v-model="cookieInput" placeholder="Dán cookie JSON hoặc header cookie Muse.ai tại đây..."></textarea>
      </div>
      <div class="row">
        <button class="btn btn-primary" @click="importCookies">+ Thêm tài khoản</button>
        <button class="btn" @click="renewAll">↻ Gia hạn phiên tất cả</button>
        <button class="btn" @click="showChrome">Hiện trình duyệt Chrome</button>
        <button class="btn" @click="closeChrome">Đóng trình duyệt</button>
      </div>
    </div>

    <div class="card">
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Email / Tên</th>
              <th>Trạng thái</th>
              <th>Quota / Video</th>
              <th>Proxy</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="accounts.length === 0">
              <td colspan="6" class="empty-state">Chưa có tài khoản Muse.ai nào.</td>
            </tr>
            <tr v-for="(acc, idx) in accounts" :key="acc.id">
              <td>{{ idx + 1 }}</td>
              <td>
                <div style="font-weight: 700">{{ acc.label || acc.email || acc.id }}</div>
                <div class="card-sub mono">{{ acc.email || acc.id }}</div>
              </td>
              <td>
                <span class="badge" :class="acc.enabled !== false && !acc.lastError ? 'badge-success' : 'badge-danger'">
                  {{ acc.lastError ? "Lỗi" : acc.enabled === false ? "Tạm tắt" : "Sẵn sàng" }}
                </span>
              </td>
              <td>{{ acc.remainingVideos10s ?? acc.quotaText ?? "—" }}</td>
              <td class="mono" style="font-size: 11.5px">{{ acc.proxy || "Direct" }}</td>
              <td>
                <div class="row">
                  <button class="btn btn-sm" @click="trainOne(acc.id)">Train</button>
                  <button class="btn btn-sm btn-danger" @click="deleteAccount(acc.id)">Xóa</button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useAppState } from "../composables/useAppState";
import { useStudioApi } from "../composables/useStudioApi";

interface MuseAccount {
  id: string;
  label?: string;
  email?: string;
  enabled?: boolean;
  lastError?: string;
  videoLimited?: boolean;
  remainingVideos10s?: number | string;
  quotaText?: string;
  proxy?: string;
}

const { request } = useStudioApi();
const { pushToast, setNavCount } = useAppState();

const accounts = ref<MuseAccount[]>([]);
const cookieInput = ref("");
const liveProxyCount = ref(0);

const activeCount = computed(() => accounts.value.filter((a) => a.enabled !== false && !a.lastError).length);
const limitedCount = computed(() => accounts.value.filter((a) => a.videoLimited).length);

async function loadAccounts() {
  const res = await request<{ accounts?: MuseAccount[] } | MuseAccount[]>("/admin/accounts");
  if (res.ok && res.data) {
    accounts.value = Array.isArray(res.data) ? res.data : res.data.accounts || [];
    setNavCount("accounts", accounts.value.length);
  }
  const fp = await request<{ live?: number; stats?: { live?: number } }>("/admin/free-proxies", {
    silentError: true,
  });
  if (fp.ok && fp.data) {
    liveProxyCount.value = fp.data.live ?? fp.data.stats?.live ?? 0;
  }
}

async function importCookies() {
  if (!cookieInput.value.trim()) return;
  const res = await request("/admin/accounts", {
    method: "POST",
    body: { cookie: cookieInput.value },
  });
  if (res.ok) {
    cookieInput.value = "";
    pushToast("Đã thêm tài khoản Muse.ai.", "success");
    await loadAccounts();
  }
}

async function browserLogin() {
  const res = await request("/admin/accounts/browser-login", { method: "POST", body: {} });
  if (res.ok) {
    pushToast("Đã mở trình duyệt đăng nhập Muse.ai.", "info");
    await loadAccounts();
  }
}

async function startSmartCheck() {
  const res = await request("/admin/accounts/smart-check/start", { method: "POST", body: {} });
  if (res.ok) pushToast("Đã khởi chạy Smart Check tài khoản.", "info");
}

async function startMuseTraining() {
  const res = await request("/admin/muse-training/start", { method: "POST", body: {} });
  if (res.ok) pushToast("Đã bắt đầu đào tạo Muse cho các tài khoản.", "info");
}

async function trainOne(id: string) {
  const res = await request("/admin/muse-training/train-one", { method: "POST", body: { accountId: id } });
  if (res.ok) pushToast("Đã gửi lệnh train cho tài khoản.", "success");
}

async function syncFreeProxies() {
  const res = await request("/admin/free-proxies/sync", { method: "POST", body: {} });
  if (res.ok) {
    pushToast("Đã đồng bộ danh sách Proxy miễn phí.", "success");
    await loadAccounts();
  }
}

async function renewAll() {
  const res = await request("/admin/accounts/renew-all", { method: "POST", body: {} });
  if (res.ok) pushToast("Đã gửi lệnh gia hạn phiên tất cả tài khoản.", "info");
}

async function pruneDead() {
  const res = await request("/admin/accounts/prune-dead", { method: "POST", body: {} });
  if (res.ok) {
    pushToast("Đã dọn các tài khoản lỗi.", "success");
    await loadAccounts();
  }
}

async function deleteAccount(id: string) {
  const res = await request(`/admin/accounts/${encodeURIComponent(id)}`, { method: "DELETE" });
  if (res.ok) {
    pushToast("Đã xóa tài khoản.", "info");
    await loadAccounts();
  }
}

async function showChrome() {
  await request("/admin/chrome/show", { method: "POST", body: {} });
}

async function closeChrome() {
  await request("/admin/chrome/close", { method: "POST", body: {} });
}

onMounted(loadAccounts);
</script>
