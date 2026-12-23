<template>
  <div class="autopost-view-root">
    <!-- ==================== HERO BANNER ==================== -->
    <div class="autopost-vip-hero">
      <div class="autopost-hero-left">
        <div class="autopost-hero-ribbon">
          <span class="autopost-hero-dot"></span>
          <span>✨ HỆ THỐNG XÂY DÀN PAGE TỰ ĐỘNG · MEGA TOOL MUSE</span>
        </div>
        <h2 class="autopost-hero-heading">📢 TỰ ĐỘNG ĐĂNG PAGE HÀNG LOẠT — Phủ Kín Reels &amp; Video Đa Kênh 24/7</h2>
        <p class="autopost-hero-sub">
          Tự động lấy Video &amp; Ảnh vừa tạo trên Mega Tool Muse để lập lịch &amp; quản lý hàng đợi đăng hàng loạt lên Fanpage Facebook, Reels, TikTok, YouTube Shorts và Instagram.
        </p>
      </div>

      <div class="autopost-hero-stats">
        <div class="autopost-hero-pill">
          <span class="autopost-hero-pill-icon">✅</span>
          <div>
            <strong>Trạng Thái: Sẵn Sàng</strong>
            <span>{{ activePlatforms.length }} nền tảng đang bật</span>
          </div>
        </div>
        <div class="autopost-hero-pill">
          <span class="autopost-hero-pill-icon">📡</span>
          <div>
            <strong>Đa Nền Tảng 24/7</strong>
            <span>FB Page · TikTok · YT</span>
          </div>
        </div>
        <div class="autopost-hero-pill">
          <span class="autopost-hero-pill-icon">🎬</span>
          <div>
            <strong>{{ queueItems.length }} Video Chờ Đăng</strong>
            <span>{{ readyCount }} đã cấu hình</span>
          </div>
        </div>
      </div>
    </div>

    <!-- ==================== 2-COLUMN SUITE & CAMPAIGN CONFIG ==================== -->
    <div class="autopost-vault-grid">
      <!-- LEFT: Feature Suite & Unlocked Queue Preview Strip -->
      <div class="card autopost-suite-card">
        <div class="autopost-card-top-bar">
          <div class="autopost-card-badges">
            <span class="autopost-badge-launch">🔥 TỰ ĐỘNG HÓA DÀN PAGE</span>
            <span class="autopost-badge-ready">✅ ĐÃ KÍCH HOẠT</span>
          </div>
          <span class="autopost-card-platform">Facebook Reels · Fanpage · TikTok · YouTube Shorts</span>
        </div>

        <div class="autopost-card-header-row">
          <div class="autopost-emblem" title="Hệ thống Tự Động Đăng Page Hàng Loạt — Mega Tool Muse">
            <span>📢</span>
          </div>
          <div style="flex: 1; min-width: 0">
            <h3 class="autopost-card-title">Hệ Thống Tự Động Đăng Page Hàng Loạt &amp; Nuôi Kênh Đa Luồng</h3>
            <div class="autopost-card-subtitle">
              Kết nối trực tiếp kho Video Mega Tool Muse vừa xuất ra ➔ Tự gắn Caption viral, bình luận Link Affiliate &amp; rải lịch đăng khung giờ vàng cho nhiều Page cùng lúc
            </div>
          </div>
        </div>

        <!-- Clickable Platform / Feature Filter Tags -->
        <div class="autopost-platform-tags">
          <button
            v-for="pf in PLATFORM_TAGS"
            :key="pf.id"
            type="button"
            class="autopost-tag"
            :class="{ active: selectedPlatforms.includes(pf.id) }"
            @click="togglePlatform(pf.id)"
          >
            {{ pf.label }}
          </button>
          <span class="autopost-tag" :class="{ active: selectedSlots.length > 0 }">
            ⏰ {{ selectedSlots.length }} Khung Giờ Vàng
          </span>
          <span class="autopost-tag" :class="{ active: autoCommentEnabled }" @click="autoCommentEnabled = !autoCommentEnabled">
            💬 Tự Thả Link Comment: {{ autoCommentEnabled ? "BẬT" : "TẮT" }}
          </span>
        </div>

        <div class="autopost-feature-list">
          <div class="autopost-feature-item">
            <span class="autopost-feature-check">✓</span>
            <div>
              <strong>Quản lý hàng đợi đăng nhiều Fanpage &amp; Kênh cùng lúc:</strong> Tùy chỉnh tiêu đề, caption, hashtag và nền tảng cho từng video trước khi xuất bản hàng loạt.
            </div>
          </div>
          <div class="autopost-feature-item">
            <span class="autopost-feature-check">✓</span>
            <div>
              <strong>Liên thông 1 chạm với Kho Media Mega Tool Muse:</strong> Nạp trực tiếp toàn bộ Video vừa render từ Bảng Sản Xuất Video &amp; Video Đồng Nhất mà không cần tìm file thủ công.
            </div>
          </div>
          <div class="autopost-feature-item">
            <span class="autopost-feature-check">✓</span>
            <div>
              <strong>Lên lịch rải bài 24/7 &amp; tự động gắn Link Affiliate dưới bình luận:</strong> Tự động phân bổ các khung giờ vàng ({{ selectedSlots.join(" / ") || "07:00 / 12:00 / 20:00" }}) và kèm link Shopee / TikTok / Bio dưới comment.
            </div>
          </div>
        </div>

        <!-- Live Unlocked Campaign Summary Strip -->
        <div class="autopost-preview-strip">
          <div class="autopost-mock-row">
            <span>📘 Chiến dịch: {{ campaignName || "Fanpage Reels & Shorts Tổng Hợp" }}</span>
            <span>🎬 {{ queueItems.length }} video · {{ selectedSlots.join(" / ") || "Chưa chọn giờ" }}</span>
            <span class="badge badge-success">{{ queueItems.length > 0 ? "Sẵn sàng" : "Chờ nạp video" }}</span>
          </div>
          <div class="autopost-mock-row">
            <span>📡 Nền tảng đích: {{ activePlatformLabels || "Chưa chọn" }}</span>
            <span>💬 Comment Affiliate: {{ autoCommentEnabled && affiliateCommentLink ? "Đã cấu hình" : "Tắt" }}</span>
            <span class="badge badge-accent">Rải lịch tự động</span>
          </div>
        </div>

        <div class="autopost-actions-bar">
          <button type="button" class="btn-autopost-primary" @click="pickVideos">
            🎬 Chọn Nhiều File Video
          </button>
          <button type="button" class="btn btn-primary" :disabled="loadingMedia" @click="loadFromStudioMedia">
            {{ loadingMedia ? "⏳ Đang nạp..." : "📥 Nạp Từ Kho Media Studio" }}
          </button>
          <button type="button" class="btn btn-soft" @click="pickFolder">
            📁 Chọn Thư Mục Nguồn
          </button>
          <button type="button" class="btn btn-soft" @click="openMediaFolder">
            📂 Mở Thư Mục Media
          </button>
        </div>
      </div>

      <!-- RIGHT: Campaign Configuration & Golden-Hour Scheduler -->
      <div class="card autopost-config-card">
        <div class="card-header" style="margin-bottom: 4px">
          <div class="card-title">⚙️ CẤU HÌNH CHIẾN DỊCH &amp; HẸN GIỜ ĐĂNG</div>
          <span class="badge badge-success">Mega Tool Muse</span>
        </div>

        <div class="autopost-config-box">
          <div class="autopost-config-title">1. Thông tin chiến dịch &amp; thư mục nguồn</div>
          <div class="field" style="margin-bottom: 4px">
            <label>Tên chiến dịch / Nhóm Fanpage</label>
            <input v-model="campaignName" type="text" placeholder="VD: Dàn Page Review Gia Dụng #01..#25" />
          </div>
          <div class="field" style="margin-bottom: 0">
            <label>Thư mục nguồn video đã chọn</label>
            <div class="row" style="gap: 6px; flex-wrap: nowrap">
              <input v-model="sourceFolder" type="text" placeholder="Chưa chọn thư mục..." readonly />
              <button type="button" class="btn btn-soft btn-sm" @click="pickFolder">📁 Chọn</button>
            </div>
          </div>
        </div>

        <div class="autopost-config-box">
          <div class="autopost-config-title">2. Nền tảng xuất bản mặc định</div>
          <div class="autopost-platform-checks">
            <label v-for="pf in PLATFORM_TAGS" :key="pf.id" class="autopost-check-pill">
              <input
                type="checkbox"
                :checked="selectedPlatforms.includes(pf.id)"
                @change="togglePlatform(pf.id)"
              />
              <span>{{ pf.shortLabel }}</span>
            </label>
          </div>
        </div>

        <div class="autopost-config-box">
          <div class="autopost-config-title">3. Caption / Hashtag &amp; Comment Link Affiliate</div>
          <div class="field" style="margin-bottom: 4px">
            <label>Caption &amp; Hashtag mặc định</label>
            <input
              v-model="defaultHashtags"
              type="text"
              placeholder="#reels #viral #megatoolmuse #affiliate"
            />
          </div>
          <div class="field" style="margin-bottom: 0">
            <label style="display: flex; align-items: center; gap: 6px; cursor: pointer">
              <input v-model="autoCommentEnabled" type="checkbox" style="width: auto; accent-color: #10b981" />
              <span>Tự động bình luận ghim Link Affiliate dưới bài đăng</span>
            </label>
            <input
              v-model="affiliateCommentLink"
              type="text"
              :disabled="!autoCommentEnabled"
              placeholder="VD: Link sản phẩm chính hãng tại đây: https://..."
            />
          </div>
        </div>

        <div class="autopost-config-box">
          <div class="autopost-config-title">4. Khung giờ vàng rải lịch tự động</div>
          <div class="autopost-slot-pills">
            <button
              v-for="slot in GOLDEN_SLOTS"
              :key="slot"
              type="button"
              class="autopost-slot-pill"
              :class="{ active: selectedSlots.includes(slot) }"
              @click="toggleSlot(slot)"
            >
              ⏰ {{ slot }}
            </button>
          </div>
          <div class="row" style="gap: 6px; margin-top: 4px">
            <button type="button" class="btn btn-primary btn-sm" style="flex: 1" @click="saveConfig">
              💾 Lưu Cấu Hình
            </button>
            <button type="button" class="btn btn-soft btn-sm" style="flex: 1" @click="applyDefaultsToQueue">
              ⚡ Áp Dụng Vào Hàng Đợi
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- ==================== VIDEO PUBLISHING QUEUE TABLE ==================== -->
    <div class="card autopost-queue-card">
      <div class="card-header">
        <div>
          <div class="card-title">📋 Danh Sách Video Chờ Xuất Bản ({{ filteredQueue.length }} / {{ queueItems.length }})</div>
          <div class="card-sub">Chỉnh sửa trực tiếp tiêu đề, caption, nền tảng và khung giờ dự kiến cho từng video.</div>
        </div>
        <div class="row">
          <button
            type="button"
            class="btn btn-primary btn-sm"
            :disabled="queueItems.length === 0"
            @click="markQueueReady"
          >
            ✅ Kiểm Tra &amp; Chốt Hàng Đợi
          </button>
          <button
            type="button"
            class="btn btn-soft btn-sm"
            :disabled="queueItems.length === 0"
            @click="copyScheduleCsv"
          >
            📋 Copy Lịch Đăng (CSV)
          </button>
          <button
            v-if="selectedIds.size > 0"
            type="button"
            class="btn btn-danger btn-sm"
            @click="removeSelectedRows"
          >
            🗑 Xóa Đã Chọn ({{ selectedIds.size }})
          </button>
          <button
            v-if="queueItems.length > 0"
            type="button"
            class="btn btn-danger btn-sm"
            @click="clearQueue"
          >
            🧹 Xóa Tất Cả
          </button>
        </div>
      </div>

      <div class="autopost-queue-toolbar">
        <div class="row" style="flex: 1; min-width: 240px">
          <input
            v-model="queueSearch"
            type="text"
            style="max-width: 320px"
            placeholder="🔍 Tìm theo tên file hoặc tiêu đề đăng..."
          />
          <select v-model="queuePlatformFilter" style="max-width: 190px">
            <option value="all">Tất cả nền tảng</option>
            <option v-for="pf in PLATFORM_TAGS" :key="pf.id" :value="pf.id">
              {{ pf.shortLabel }}
            </option>
          </select>
        </div>
        <div class="row">
          <button type="button" class="btn btn-soft btn-sm" @click="toggleSelectAll">
            {{ allFilteredSelected ? "☐ Bỏ chọn tất cả" : "☑ Chọn tất cả đang lọc" }}
          </button>
          <button type="button" class="btn btn-soft btn-sm" @click="autoDistributeSlots">
            ⏰ Rải Giờ Vàng Tự Động
          </button>
        </div>
      </div>

      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th style="width: 34px">
                <input
                  type="checkbox"
                  :checked="allFilteredSelected"
                  style="width: auto; accent-color: #10b981"
                  @change="toggleSelectAll"
                />
              </th>
              <th style="width: 40px">#</th>
              <th style="min-width: 170px">Tên file</th>
              <th style="min-width: 190px">Tiêu đề đăng</th>
              <th style="min-width: 190px">Caption / Hashtag</th>
              <th style="width: 150px">Nền tảng</th>
              <th style="width: 96px">Khung giờ</th>
              <th style="width: 82px">Dung lượng</th>
              <th style="width: 96px">Trạng thái</th>
              <th style="width: 120px">Thao tác</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="filteredQueue.length === 0">
              <td colspan="10" class="empty-state">
                Chưa có video nào trong hàng đợi. Bấm <strong>"🎬 Chọn Nhiều File Video"</strong> hoặc <strong>"📥 Nạp Từ Kho Media Studio"</strong> ở trên.
              </td>
            </tr>
            <tr v-for="(item, idx) in filteredQueue" :key="item.id">
              <td>
                <input
                  type="checkbox"
                  :checked="selectedIds.has(item.id)"
                  style="width: auto; accent-color: #10b981"
                  @change="toggleRowSelect(item.id)"
                />
              </td>
              <td>{{ idx + 1 }}</td>
              <td class="mono" style="max-width: 200px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap" :title="item.fullPath">
                {{ item.filename }}
              </td>
              <td>
                <input v-model="item.title" type="text" class="autopost-table-input" />
              </td>
              <td>
                <input
                  v-model="item.caption"
                  type="text"
                  class="autopost-table-input"
                  placeholder="#reels #viral"
                />
              </td>
              <td>
                <select v-model="item.platform" class="autopost-table-input">
                  <option v-for="pf in PLATFORM_TAGS" :key="pf.id" :value="pf.id">
                    {{ pf.shortLabel }}
                  </option>
                </select>
              </td>
              <td>
                <input v-model="item.scheduleSlot" type="text" class="autopost-table-input" placeholder="20:00" />
              </td>
              <td>{{ formatSizeMb(item.size) }}</td>
              <td>
                <span
                  class="badge"
                  :class="item.status === 'ready' ? 'badge-success' : 'badge-warning'"
                >
                  {{ item.status === "ready" ? "Sẵn sàng" : "Chờ cấu hình" }}
                </span>
              </td>
              <td>
                <div class="row" style="gap: 4px; flex-wrap: nowrap">
                  <button
                    v-if="item.mediaUrlPath"
                    type="button"
                    class="btn btn-soft btn-sm"
                    title="Xem trước video"
                    @click="openVideoPreview(item)"
                  >
                    ▶
                  </button>
                  <button
                    type="button"
                    class="btn btn-soft btn-sm"
                    title="Sao chép Tiêu đề + Caption"
                    @click="copyRowMeta(item)"
                  >
                    📋
                  </button>
                  <button
                    type="button"
                    class="btn btn-danger btn-sm"
                    title="Xóa khỏi hàng đợi"
                    @click="removeRow(item.id)"
                  >
                    ✕
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <MediaPreviewModal
      :open="previewModal.open"
      :title="previewModal.title"
      :src="previewModal.src"
      :is-video="true"
      :download-name="previewModal.downloadName"
      @close="previewModal.open = false"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import MediaPreviewModal from "../components/MediaPreviewModal.vue";
import { useAppState } from "../composables/useAppState";
import { useAuthStore } from "../composables/useAuthStore";
import { useStudioApi } from "../composables/useStudioApi";
import "../styles/autopost.css";

interface PlatformOption {
  id: string;
  label: string;
  shortLabel: string;
}

interface AutopostQueueItem {
  id: string;
  fullPath: string;
  filename: string;
  title: string;
  caption: string;
  platform: string;
  scheduleSlot: string;
  size: number;
  status: "draft" | "ready";
  mediaUrlPath?: string;
}

interface StudioMediaItem {
  name: string;
  basename?: string;
  url?: string;
  type?: string;
  size?: number;
  display_name_vi?: string;
}

const PLATFORM_TAGS: PlatformOption[] = [
  { id: "fb_reels", label: "📘 Fanpage Facebook & Reels", shortLabel: "📘 FB Reels / Page" },
  { id: "tiktok", label: "🎵 TikTok & Gắn Giỏ Hàng", shortLabel: "🎵 TikTok" },
  { id: "yt_shorts", label: "▶️ YouTube Shorts & Video", shortLabel: "▶️ YT Shorts" },
  { id: "ig_reels", label: "📸 Instagram Reels", shortLabel: "📸 IG Reels" },
];

const GOLDEN_SLOTS = ["07:00", "11:30", "12:00", "18:00", "20:00", "21:30"];
const STORAGE_KEY_CONFIG = "mtm_autopost_config_v1";

const { request, mediaUrl } = useStudioApi();
const { pushToast, ensureStudioBaseUrl } = useAppState();
const { guardRunnableTask } = useAuthStore();

const campaignName = ref("Chiến dịch Fanpage Reels & Shorts");
const sourceFolder = ref("");
const defaultHashtags = ref("#reels #viral #megatoolmuse");
const autoCommentEnabled = ref(true);
const affiliateCommentLink = ref("");
const selectedPlatforms = ref<string[]>(["fb_reels", "tiktok"]);
const selectedSlots = ref<string[]>(["07:00", "12:00", "20:00"]);

const queueItems = ref<AutopostQueueItem[]>([]);
const selectedIds = ref<Set<string>>(new Set());
const queueSearch = ref("");
const queuePlatformFilter = ref("all");
const loadingMedia = ref(false);

const previewModal = ref({
  open: false,
  title: "",
  src: "",
  downloadName: "",
});

const activePlatforms = computed(() =>
  PLATFORM_TAGS.filter((p) => selectedPlatforms.value.includes(p.id))
);

const activePlatformLabels = computed(() =>
  activePlatforms.value.map((p) => p.shortLabel).join(" · ")
);

const readyCount = computed(() => queueItems.value.filter((i) => i.status === "ready").length);

const filteredQueue = computed(() => {
  const q = queueSearch.value.trim().toLowerCase();
  return queueItems.value.filter((item) => {
    if (queuePlatformFilter.value !== "all" && item.platform !== queuePlatformFilter.value) {
      return false;
    }
    if (q) {
      const hay = `${item.filename} ${item.title} ${item.caption}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
});

const allFilteredSelected = computed(
  () =>
    filteredQueue.value.length > 0 &&
    filteredQueue.value.every((it) => selectedIds.value.has(it.id))
);

function formatSizeMb(bytes: number): string {
  if (!bytes || bytes <= 0) return "—";
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function togglePlatform(id: string) {
  if (selectedPlatforms.value.includes(id)) {
    selectedPlatforms.value = selectedPlatforms.value.filter((p) => p !== id);
  } else {
    selectedPlatforms.value = [...selectedPlatforms.value, id];
  }
}

function toggleSlot(slot: string) {
  if (selectedSlots.value.includes(slot)) {
    selectedSlots.value = selectedSlots.value.filter((s) => s !== slot);
  } else {
    selectedSlots.value = [...selectedSlots.value, slot].sort();
  }
}

function toggleRowSelect(id: string) {
  const next = new Set(selectedIds.value);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  selectedIds.value = next;
}

function toggleSelectAll() {
  if (allFilteredSelected.value) {
    const next = new Set(selectedIds.value);
    for (const it of filteredQueue.value) next.delete(it.id);
    selectedIds.value = next;
  } else {
    const next = new Set(selectedIds.value);
    for (const it of filteredQueue.value) next.add(it.id);
    selectedIds.value = next;
  }
}

function nextDefaultSlot(index: number): string {
  const slots = selectedSlots.value.length ? selectedSlots.value : GOLDEN_SLOTS;
  return slots[index % slots.length];
}

function nextDefaultPlatform(index: number): string {
  const pfs = selectedPlatforms.value.length ? selectedPlatforms.value : ["fb_reels"];
  return pfs[index % pfs.length];
}

async function pickFolder() {
  if (!guardRunnableTask()) return;
  const res = await window.megaToolApi.chooseCustomFolder("Chọn thư mục video đăng Page");
  if (!res.canceled && res.folderPath) {
    sourceFolder.value = res.folderPath;
    pushToast(`📁 Đã chọn thư mục nguồn: ${res.folderPath}`, "success");
  }
}

async function openMediaFolder() {
  await window.megaToolApi.openMediaFolder();
}

async function pickVideos() {
  if (!guardRunnableTask()) return;
  const res = await window.megaToolApi.chooseVideoFiles("Chọn video xuất bản hàng loạt");
  if (!res.canceled && res.files?.length) {
    const baseIdx = queueItems.value.length;
    const added: AutopostQueueItem[] = res.files.map((f, i) => ({
      id: `local_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 7)}`,
      fullPath: f.fullPath,
      filename: f.filename,
      title: f.title || f.filename.replace(/\.[^.]+$/, ""),
      caption: defaultHashtags.value,
      platform: nextDefaultPlatform(baseIdx + i),
      scheduleSlot: nextDefaultSlot(baseIdx + i),
      size: f.size || 0,
      status: "draft",
    }));
    queueItems.value = [...queueItems.value, ...added];
    pushToast(`🎬 Đã thêm ${added.length} video vào hàng đợi đăng Page!`, "success");
  }
}

async function loadFromStudioMedia() {
  if (!guardRunnableTask()) return;
  loadingMedia.value = true;
  try {
    await ensureStudioBaseUrl();
    const res = await request<{ files?: StudioMediaItem[] }>("/admin/media");
    if (res.ok && res.data?.files) {
      const videos = res.data.files.filter(
        (f) => f.type === "video" || /\.(mp4|mov|webm|mkv)$/i.test(f.name || "")
      );
      if (!videos.length) {
        pushToast("Kho Media Studio hiện chưa có file video nào.", "info");
        return;
      }
      const existingPaths = new Set(queueItems.value.map((i) => i.fullPath));
      const baseIdx = queueItems.value.length;
      const added: AutopostQueueItem[] = [];
      videos.forEach((v, i) => {
        if (existingPaths.has(v.name)) return;
        added.push({
          id: `media_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 7)}`,
          fullPath: v.name,
          filename: v.basename || v.name,
          title: v.display_name_vi || (v.basename || v.name).replace(/\.[^.]+$/, ""),
          caption: defaultHashtags.value,
          platform: nextDefaultPlatform(baseIdx + i),
          scheduleSlot: nextDefaultSlot(baseIdx + i),
          size: v.size || 0,
          status: "draft",
          mediaUrlPath: v.url || v.name,
        });
      });
      if (added.length) {
        queueItems.value = [...queueItems.value, ...added];
        pushToast(`📥 Đã nạp ${added.length} video mới từ Kho Media Studio!`, "success");
      } else {
        pushToast("Tất cả video trong Kho Media đã có sẵn trong hàng đợi.", "info");
      }
    }
  } finally {
    loadingMedia.value = false;
  }
}

function applyDefaultsToQueue() {
  if (!queueItems.value.length) {
    pushToast("Hàng đợi đang trống!", "info");
    return;
  }
  const targetIds = selectedIds.value.size > 0 ? selectedIds.value : null;
  let updated = 0;
  queueItems.value.forEach((item, idx) => {
    if (targetIds && !targetIds.has(item.id)) return;
    item.caption = defaultHashtags.value;
    item.platform = nextDefaultPlatform(idx);
    item.scheduleSlot = nextDefaultSlot(idx);
    updated += 1;
  });
  pushToast(`⚡ Đã áp dụng cấu hình mặc định cho ${updated} video!`, "success");
}

function autoDistributeSlots() {
  if (!queueItems.value.length) return;
  queueItems.value.forEach((item, idx) => {
    item.scheduleSlot = nextDefaultSlot(idx);
  });
  pushToast("⏰ Đã rải lại khung giờ vàng tự động cho toàn bộ hàng đợi!", "success");
}

function markQueueReady() {
  if (!guardRunnableTask()) return;
  let count = 0;
  for (const item of queueItems.value) {
    if (item.title.trim()) {
      item.status = "ready";
      count += 1;
    }
  }
  pushToast(`✅ Đã kiểm tra và chốt sẵn sàng ${count} video trong hàng đợi!`, "success");
}

async function copyRowMeta(item: AutopostQueueItem) {
  const parts = [
    item.title,
    item.caption,
    autoCommentEnabled.value && affiliateCommentLink.value
      ? `Comment: ${affiliateCommentLink.value}`
      : "",
  ].filter(Boolean);
  await window.megaToolApi.copyText(parts.join("\n"));
  pushToast(`📋 Đã sao chép nội dung đăng cho: ${item.filename}`, "success");
}

async function copyScheduleCsv() {
  const header = "STT,File,TieuDe,Caption,NenTang,KhungGio,CommentAffiliate";
  const rows = queueItems.value.map((it, idx) => {
    const esc = (v: string) => `"${String(v || "").replace(/"/g, '""')}"`;
    return [
      idx + 1,
      esc(it.filename),
      esc(it.title),
      esc(it.caption),
      esc(it.platform),
      esc(it.scheduleSlot),
      esc(autoCommentEnabled.value ? affiliateCommentLink.value : ""),
    ].join(",");
  });
  await window.megaToolApi.copyText([header, ...rows].join("\n"));
  pushToast(`📋 Đã sao chép lịch xuất bản (${queueItems.value.length} dòng CSV)!`, "success");
}

function removeRow(id: string) {
  queueItems.value = queueItems.value.filter((i) => i.id !== id);
  const next = new Set(selectedIds.value);
  next.delete(id);
  selectedIds.value = next;
}

function removeSelectedRows() {
  queueItems.value = queueItems.value.filter((i) => !selectedIds.value.has(i.id));
  selectedIds.value = new Set();
  pushToast("🗑 Đã xóa các dòng đã chọn khỏi hàng đợi.", "info");
}

function clearQueue() {
  queueItems.value = [];
  selectedIds.value = new Set();
  pushToast("🧹 Đã xóa toàn bộ danh sách chờ xuất bản.", "info");
}

function openVideoPreview(item: AutopostQueueItem) {
  if (!item.mediaUrlPath) return;
  previewModal.value = {
    open: true,
    title: item.title || item.filename,
    src: mediaUrl(item.mediaUrlPath),
    downloadName: item.filename,
  };
}

async function saveConfig() {
  const payload = {
    campaignName: campaignName.value,
    sourceFolder: sourceFolder.value,
    defaultHashtags: defaultHashtags.value,
    autoCommentEnabled: autoCommentEnabled.value,
    affiliateCommentLink: affiliateCommentLink.value,
    selectedPlatforms: selectedPlatforms.value,
    selectedSlots: selectedSlots.value,
  };
  const serialized = JSON.stringify(payload);
  localStorage.setItem(STORAGE_KEY_CONFIG, serialized);
  try {
    await window.megaToolApi.setSetting(STORAGE_KEY_CONFIG, serialized);
  } catch {
    // fallback to localStorage already saved
  }
  pushToast("💾 Đã lưu cấu hình chiến dịch Tự Động Đăng Page!", "success");
}

async function loadConfig() {
  try {
    const res = await window.megaToolApi.getSettings(STORAGE_KEY_CONFIG);
    const raw = res?.ok && res.value ? res.value : localStorage.getItem(STORAGE_KEY_CONFIG);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Partial<{
      campaignName: string;
      sourceFolder: string;
      defaultHashtags: string;
      autoCommentEnabled: boolean;
      affiliateCommentLink: string;
      selectedPlatforms: string[];
      selectedSlots: string[];
    }>;
    if (typeof parsed.campaignName === "string") campaignName.value = parsed.campaignName;
    if (typeof parsed.sourceFolder === "string") sourceFolder.value = parsed.sourceFolder;
    if (typeof parsed.defaultHashtags === "string") defaultHashtags.value = parsed.defaultHashtags;
    if (typeof parsed.autoCommentEnabled === "boolean") {
      autoCommentEnabled.value = parsed.autoCommentEnabled;
    }
    if (typeof parsed.affiliateCommentLink === "string") {
      affiliateCommentLink.value = parsed.affiliateCommentLink;
    }
    if (Array.isArray(parsed.selectedPlatforms) && parsed.selectedPlatforms.length > 0) {
      selectedPlatforms.value = parsed.selectedPlatforms;
    }
    if (Array.isArray(parsed.selectedSlots) && parsed.selectedSlots.length > 0) {
      selectedSlots.value = parsed.selectedSlots;
    }
  } catch {
    // ignore invalid stored config
  }
}

onMounted(async () => {
  await ensureStudioBaseUrl();
  await loadConfig();
});
</script>
