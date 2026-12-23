<template>
  <div v-if="open" class="modal-backdrop" @click.self="$emit('close')">
    <div class="modal-box" style="max-width: 940px; width: 95vw">
      <div class="acc-modal-header">
        <div class="acc-modal-header-left">
          <span class="acc-modal-badge-icon">🇺🇸</span>
          <div>
            <div class="acc-modal-title">KHO PROXY US &amp; CANADA TỰ ĐỘNG XOAY VÒNG</div>
            <div class="acc-modal-sub">
              Hỗ trợ kết nối quốc tế ổn định cho tài khoản Muse.ai, kiểm tra trạng thái trực tiếp và tự động chuyển đổi IP khi cần
            </div>
          </div>
        </div>
        <button class="btn btn-sm" type="button" @click="$emit('close')">✕ Đóng</button>
      </div>

      <div class="acc-modal-body">
        <div class="free-pool-modal-control-bar">
          <label class="acc-pill-toggle">
            <input type="checkbox" :checked="Boolean(stats.useFreeProxyPool)" @change="onToggleEnabled" />
            <span>🔄 Bật Xoay Vòng Tự Động Proxy Uy Tín (Mặc định US &amp; Canada)</span>
          </label>

          <select
            class="acc-compact-select"
            style="width: 225px"
            :value="stats.freeProxyCountries || 'US,CA'"
            @change="onChangeCountries"
          >
            <option value="US,CA">🇺🇸 + 🇨🇦 Mỹ &amp; Canada (Mặc định)</option>
            <option value="US,CA,MX,SG">🇺🇸🇨🇦🇲🇽🇸🇬 Mỹ · Canada · Mexico · Singapore</option>
            <option value="US">🇺🇸 Chỉ dùng IP Mỹ (US)</option>
            <option value="CA">🇨🇦 Chỉ dùng IP Canada (CA)</option>
            <option value="SG">🇸🇬 Chỉ dùng IP Singapore (SG)</option>
            <option value="MX">🇲🇽 Chỉ dùng IP Mexico (MX)</option>
          </select>

          <div class="row" style="margin-left: auto; gap: 6px">
            <button
              type="button"
              class="btn btn-sm"
              style="color: var(--warning); border-color: rgba(245, 158, 11, 0.45)"
              @click="$emit('disable-all-proxies')"
            >
              🏠 Bỏ chọn Proxy (Chạy IP mình)
            </button>
            <button
              type="button"
              class="btn btn-primary btn-sm"
              @click="$emit('start-check', 'priority')"
            >
              ⚡ Check Nhanh Kênh US/CA Sạch
            </button>
            <button type="button" class="btn btn-sm" @click="$emit('start-check', 'all')">
              🔍 Quét Hết Toàn Bộ Kho
            </button>
            <button
              v-if="stats.checkJob?.running"
              type="button"
              class="btn btn-danger btn-sm"
              @click="$emit('stop-check')"
            >
              ⏹ Dừng Check
            </button>
            <button type="button" class="btn btn-sm" :disabled="rotating" @click="rotateAll">
              {{ rotating ? "⏳ Đang dò & đổi IP..." : "🎲 Đổi IP Mới Cho Các Ních" }}
            </button>
            <button type="button" class="btn btn-sm" :disabled="syncing" @click="syncCloud">
              {{ syncing ? "⏳ Đang cập nhật nguồn mới..." : "🔄 Cập Nhật Nguồn Proxy Mới" }}
            </button>
          </div>
        </div>

        <div v-if="showProgress" class="free-pool-progress-wrap">
          <div class="row" style="justify-content: space-between; font-size: 11.5px; font-weight: 800; margin-bottom: 4px">
            <span>{{ progressText }}</span>
            <span>{{ progressPct }}%</span>
          </div>
          <div class="acc-mini-progress-track" style="height: 7px">
            <div class="acc-mini-progress-fill" :style="{ width: `${progressPct}%` }"></div>
          </div>
        </div>

        <div class="free-pool-filter-bar">
          <div class="row" style="gap: 6px">
            <span class="badge">
              Tổng: <strong>{{ stats.total || 0 }}</strong> (🇺🇸 {{ stats.usTotal || 0 }} · 🇨🇦 {{ stats.caTotal || 0 }} · 🇲🇽 {{ stats.mxTotal || 0 }} · 🇸🇬 {{ stats.sgTotal || 0 }})
            </span>
            <span class="badge badge-success">🟢 LIVE: <strong>{{ stats.liveCount || 0 }}</strong></span>
            <span class="badge badge-danger">🔴 DIE: <strong>{{ stats.dieCount || 0 }}</strong></span>
          </div>

          <div class="row" style="margin-left: auto; gap: 6px">
            <select v-model="filterStatus" class="acc-compact-select" style="width: 145px" @change="loadData">
              <option value="all">Tất cả trạng thái</option>
              <option value="live">🟢 Chỉ hiện LIVE</option>
              <option value="repo_alive">⭐ Nguồn báo Alive</option>
              <option value="untested">⏳ Chưa Check</option>
              <option value="die">🔴 Đã DIE</option>
            </select>
            <select v-model="filterCountry" class="acc-compact-select" style="width: 148px" @change="loadData">
              <option value="all">🇺🇸🇨🇦🇲🇽🇸🇬 Tất cả</option>
              <option value="US">🇺🇸 Mỹ (US)</option>
              <option value="CA">🇨🇦 Canada (CA)</option>
              <option value="MX">🇲🇽 Mexico (MX)</option>
              <option value="SG">🇸🇬 Singapore (SG)</option>
            </select>
            <select v-model="filterProto" class="acc-compact-select" style="width: 168px" @change="loadData">
              <option value="all">Mọi giao thức</option>
              <option value="encrypted">⚡ Tất cả Kênh Mã Hóa</option>
              <option value="vless">⚡ VLESS (TLS 443)</option>
              <option value="trojan">⚡ TROJAN (TLS 443)</option>
              <option value="vmess">⚡ VMESS</option>
              <option value="ss">⚡ SHADOWSOCKS (SS)</option>
              <option value="socks5">SOCKS5</option>
              <option value="http">HTTP / HTTPS</option>
              <option value="socks4">SOCKS4</option>
            </select>
            <input
              v-model="searchQuery"
              type="text"
              style="width: 155px; height: 28px; padding: 0 8px; font-size: 11.5px"
              placeholder="Tìm IP hoặc thành phố..."
              @input="onSearchInput"
            />
          </div>
        </div>

        <div class="acc-modal-table-scroll" style="max-height: 390px">
          <table>
            <thead>
              <tr>
                <th>Quốc gia / TP</th>
                <th>Địa chỉ Proxy</th>
                <th>Giao thức</th>
                <th>Trạng thái LIVE / DIE</th>
                <th>Độ trễ</th>
                <th>Thao tác trực tiếp</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="items.length === 0">
                <td colspan="6" style="text-align: center; padding: 24px; color: var(--text-muted)">
                  Không có Proxy nào khớp bộ lọc hiện tại. Hãy đổi bộ lọc hoặc bấm
                  <strong>⚡ Check Nhanh Kênh US/CA Sạch</strong>!
                </td>
              </tr>
              <tr v-for="it in items" :key="it.addr || it.proxyUrl">
                <td>
                  <strong>{{ it.flag || "🇺🇸" }} {{ it.country }}</strong>
                  <div v-if="it.city || it.isp" style="font-size: 10.5px; color: var(--text-muted)">
                    {{ [it.city, it.isp].filter(Boolean).join(" · ") }}
                  </div>
                </td>
                <td>
                  <code :title="it.proxyUrl" style="font-size: 11.2px">{{ it.displayAddr || it.proxyUrl }}</code>
                </td>
                <td>
                  <span class="badge" :class="it.isEncryptedTunnel ? 'badge-success' : ''">
                    {{ (it.protocols || [it.activeScheme || "HTTP"]).join(", ").toUpperCase() }}
                  </span>
                </td>
                <td>
                  <span v-if="it.status === 'live' && it.isEncryptedTunnel" class="badge badge-success">
                    🟢 LIVE ⚡ Kênh Mã Hóa
                  </span>
                  <span v-else-if="it.status === 'live'" class="badge badge-success">
                    🟢 LIVE (Vào Muse OK)
                  </span>
                  <span
                    v-else-if="it.isDatacenter && it.status === 'die'"
                    class="badge badge-danger"
                    title="IP Datacenter bị Muse chặn"
                  >
                    🚫 Datacenter (Đã lọc bỏ)
                  </span>
                  <span v-else-if="it.status === 'die'" class="badge badge-danger" :title="it.lastError || ''">
                    🔴 DIE
                  </span>
                  <span v-else-if="it.isEncryptedTunnel" class="badge badge-success">
                    ⚡ Kênh Mã Hóa US/CA Sạch
                  </span>
                  <span v-else-if="!it.isDatacenter" class="badge badge-success">
                    🏠 Residential Sạch
                  </span>
                  <span v-else-if="it.repoAlive" class="badge badge-warning">🏢 Datacenter</span>
                  <span v-else class="badge">⏳ Chưa Check</span>
                </td>
                <td>
                  <strong v-if="it.status === 'live' && it.latencyMs" style="color: var(--success)">
                    {{ it.latencyMs }}ms
                  </strong>
                  <span
                    v-else-if="it.repoLatencyMs && it.repoLatencyMs < 9000"
                    style="color: var(--text-muted)"
                  >
                    ~{{ it.repoLatencyMs }}ms
                  </span>
                  <span v-else>—</span>
                </td>
                <td>
                  <div class="row" style="gap: 4px">
                    <button
                      type="button"
                      class="btn btn-xs"
                      :disabled="checkingAddr === it.addr"
                      @click="checkOne(it)"
                    >
                      {{ checkingAddr === it.addr ? "⏳..." : "📡 Check" }}
                    </button>
                    <button
                      type="button"
                      class="btn btn-primary btn-xs"
                      title="Đưa vào ô Proxy mở Chrome & Proxy chung"
                      @click="$emit('use-proxy', it.proxyUrl)"
                    >
                      📌 Chọn dùng
                    </button>
                    <button type="button" class="btn btn-xs" @click="copyUrl(it.proxyUrl)">📋</button>
                  </div>
                </td>
              </tr>
              <tr v-if="totalFiltered > items.length">
                <td colspan="6" style="text-align: center; font-size: 11.5px; color: var(--text-muted)">
                  Đang hiển thị {{ items.length }}/{{ totalFiltered }} Proxy (dùng ô Tìm kiếm hoặc lọc 🟢 LIVE để thu hẹp).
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
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { useAppState } from "../composables/useAppState";
import { useStudioApi } from "../composables/useStudioApi";
import type { FreeProxyItem, FreeProxyPoolStats } from "../types/accounts";

const props = defineProps<{
  open: boolean;
  stats: FreeProxyPoolStats;
}>();

const emit = defineEmits<{
  (e: "close"): void;
  (e: "update-stats", stats: FreeProxyPoolStats): void;
  (e: "toggle-pool", payload: { enabled: boolean; countries: string }): void;
  (e: "disable-all-proxies"): void;
  (e: "start-check", scope: "priority" | "all"): void;
  (e: "stop-check"): void;
  (e: "use-proxy", proxyUrl: string): void;
  (e: "refresh-accounts"): void;
}>();

const { request } = useStudioApi();
const { pushToast } = useAppState();

const filterStatus = ref("all");
const filterCountry = ref("all");
const filterProto = ref("all");
const searchQuery = ref("");
const items = ref<FreeProxyItem[]>([]);
const totalFiltered = ref(0);
const rotating = ref(false);
const syncing = ref(false);
const checkingAddr = ref("");

let searchTimer: ReturnType<typeof setTimeout> | null = null;
let pollTimer: ReturnType<typeof setInterval> | null = null;

const showProgress = computed(() => {
  const job = props.stats.checkJob;
  if (!job) return false;
  if (job.running) return true;
  return Boolean(job.checked && job.finishedAt && Date.now() - job.finishedAt < 25000);
});

const progressPct = computed(() => {
  const job = props.stats.checkJob;
  if (!job) return 0;
  if (!job.running && job.checked) return 100;
  return job.totalTarget ? Math.min(100, Math.round(((job.checked || 0) / job.totalTarget) * 100)) : 0;
});

const progressText = computed(() => {
  const job = props.stats.checkJob || {};
  if (job.running) {
    return `⚡ Đang Check LIVE/DIE trực tiếp tới Muse.ai: ${job.checked || 0}/${job.totalTarget || 0} · 🟢 ${job.liveFound || 0} LIVE · 🔴 ${job.deadFound || 0} DIE`;
  }
  return `✅ Đã Check xong ${job.checked || 0}/${job.totalTarget || 0}: 🟢 ${job.liveFound || 0} LIVE · 🔴 ${job.deadFound || 0} DIE`;
});

async function loadData() {
  const res = await request<{
    stats?: FreeProxyPoolStats;
    items?: FreeProxyItem[];
    totalFiltered?: number;
  }>("/admin/free-proxies", {
    query: {
      status: filterStatus.value,
      country: filterCountry.value,
      protocol: filterProto.value,
      q: searchQuery.value.trim(),
      limit: 200,
    },
    silentError: true,
  });
  if (res.ok && res.data) {
    if (res.data.stats) emit("update-stats", res.data.stats);
    items.value = res.data.items || [];
    totalFiltered.value = Number(res.data.totalFiltered || items.value.length);
  }
}

function onSearchInput() {
  if (searchTimer) clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    loadData();
  }, 260);
}

function onToggleEnabled(ev: Event) {
  const checked = (ev.target as HTMLInputElement).checked;
  emit("toggle-pool", {
    enabled: checked,
    countries: props.stats.freeProxyCountries || "US,CA",
  });
}

function onChangeCountries(ev: Event) {
  const countries = (ev.target as HTMLSelectElement).value || "US,CA";
  emit("toggle-pool", {
    enabled: Boolean(props.stats.useFreeProxyPool),
    countries,
  });
}

async function rotateAll() {
  rotating.value = true;
  try {
    const res = await request<{ stats?: FreeProxyPoolStats; liveCount?: number }>(
      "/admin/free-proxies/rotate",
      { method: "POST", body: {} }
    );
    if (res.ok && res.data) {
      if (res.data.stats) emit("update-stats", res.data.stats);
      emit("refresh-accounts");
      pushToast(
        `🔄 Đã xoay sang dàn IP US/Canada LIVE mới (Hiện có ${res.data.liveCount || res.data.stats?.liveCount || 0} IP LIVE sẵn sàng)!`,
        "success"
      );
    }
  } finally {
    rotating.value = false;
  }
}

async function syncCloud() {
  syncing.value = true;
  try {
    const res = await request<FreeProxyPoolStats & { added?: number }>("/admin/free-proxies/sync", {
      method: "POST",
      body: {},
    });
    if (res.ok && res.data) {
      emit("update-stats", res.data);
      await loadData();
      pushToast(
        `✅ Đã cập nhật kho Kênh & Proxy US/Canada mới nhất: Tổng ${res.data.total || 0} kênh (Thêm mới: ${res.data.added || 0}, Đang LIVE: ${res.data.liveCount || 0})!`,
        "success"
      );
    }
  } finally {
    syncing.value = false;
  }
}

async function checkOne(it: FreeProxyItem) {
  if (!it.addr) return;
  checkingAddr.value = it.addr;
  try {
    const res = await request<{
      ok?: boolean;
      latencyMs?: number;
      error?: string;
      item?: FreeProxyItem;
      stats?: FreeProxyPoolStats;
    }>("/admin/free-proxies/check", {
      method: "POST",
      body: { addr: it.addr, timeoutMs: 6500 },
      silentError: true,
    });
    if (res.data?.stats) emit("update-stats", res.data.stats);
    if (res.ok && res.data?.ok) {
      pushToast(
        `🟢 LIVE (${res.data.latencyMs || 0}ms): ${res.data.item?.flag || "🇺🇸"} ${res.data.item?.proxyUrl || it.proxyUrl}`,
        "success"
      );
    } else {
      pushToast(`🔴 Proxy DIE: ${res.data?.error || res.error || "Không phản hồi"}`, "error");
    }
    await loadData();
  } finally {
    checkingAddr.value = "";
  }
}

async function copyUrl(url: string) {
  try {
    await window.megaToolApi.copyText(url);
    pushToast("📋 Đã sao chép địa chỉ Proxy!", "success");
  } catch {
    navigator.clipboard?.writeText(url).catch(() => {});
    pushToast("📋 Đã sao chép địa chỉ Proxy!", "success");
  }
}

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      loadData();
      if (!pollTimer) {
        pollTimer = setInterval(() => {
          if (props.open && props.stats.checkJob?.running) {
            loadData();
          }
        }, 1500);
      }
    } else if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  }
);

onBeforeUnmount(() => {
  if (searchTimer) clearTimeout(searchTimer);
  if (pollTimer) clearInterval(pollTimer);
});

defineExpose({ loadData });
</script>
