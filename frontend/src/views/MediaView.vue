<template>
  <section class="media-view-panel" id="view-media">
    <div class="media-topbar studio-topbar">
      <div class="studio-topbar-main">
        <div class="topbar-left">
          <div class="view-title">
            <span>📂</span>
            <span>Thư Mục Lưu Video Đã Tạo</span>
          </div>
          <div class="stat-pills">
            <span class="stat-pill accent">
              Tổng file: <strong id="mediaStatTotal">{{ filteredItems.length }}</strong>
            </span>
          </div>
        </div>

        <div class="topbar-action-cluster primary-cluster">
          <button
            class="btn btn-primary btn-sm"
            id="btnExportOrderedMedia"
            type="button"
            :disabled="exporting || filteredItems.length === 0"
            title="Tải hàng loạt toàn bộ file đang hiển thị ra thư mục máy tính theo đúng thứ tự 01, 02, 03... và tên Tiếng Việt"
            @click="exportOrderedMedia"
          >
            {{ exporting ? "⏳ Đang xuất..." : "⬇ Tải về theo thứ tự" }}
          </button>
          <button
            class="btn btn-soft btn-sm"
            id="btnOpenMediaFolderGallery"
            type="button"
            title="Mở Thư Mục Lưu Video Đã Tạo trên máy tính"
            @click="openMediaFolder"
          >
            📂 Mở Thư Mục Lưu Video Đã Tạo
          </button>
          <button
            class="btn btn-sm"
            id="btnRefreshMedia"
            type="button"
            :disabled="loading"
            @click="loadMedia"
          >
            {{ loading ? "⏳ Đang tải..." : "🔄 Làm mới" }}
          </button>
          <button
            class="btn btn-danger btn-sm"
            id="btnBulkDeleteMedia"
            type="button"
            :disabled="bulkDeleting || filteredItems.length === 0"
            title="Xóa hàng loạt các file đang hiển thị theo bộ lọc trong Thư Mục Lưu Video Đã Tạo"
            @click="bulkDeleteMedia"
          >
            {{ bulkDeleting ? "⏳ Đang xóa..." : "🗑 Xóa hàng loạt" }}
          </button>
        </div>
      </div>

      <div class="studio-topbar-sub">
        <div class="topbar-action-cluster">
          <select
            id="mediaSortSelect"
            v-model="sortMode"
            class="select select-compact"
            style="width: 220px; font-weight: 700"
            title="Chọn thứ tự sắp xếp danh sách file đã tạo"
          >
            <option value="order">🔢 Thứ tự luồng chạy (01 ➔ 99)</option>
            <option value="newest">🕒 Mới tạo gần nhất</option>
            <option value="oldest">🕒 Cũ ➔ Mới theo thời gian</option>
          </select>

          <select
            id="mediaFilterSelect"
            v-model="typeFilter"
            class="select select-compact"
            style="width: 155px; font-weight: 700"
          >
            <option value="all">Tất cả Video &amp; Ảnh</option>
            <option value="video">🎬 Chỉ Video</option>
            <option value="image">🖼 Chỉ Ảnh</option>
          </select>

          <select
            id="mediaFolderFilterSelect"
            v-model="folderFilter"
            class="select select-compact"
            style="width: 255px; font-weight: 700"
            title="Chọn xem theo Ngày & Thư mục đợt chạy riêng"
          >
            <option value="">
              📁 Tất cả Ngày &amp; Folder đợt chạy ({{ allMedia.length }})
            </option>
            <option
              v-for="f in mediaFolders"
              :key="f.folderRel"
              :value="f.folderRel"
            >
              {{ formatFolderOptionLabel(f) }}
            </option>
          </select>
        </div>

        <div class="topbar-action-cluster">
          <button
            class="btn btn-warn btn-sm"
            id="btnPushAllMediaImagesToVideo"
            type="button"
            :disabled="pushingImages"
            title="Chuyển toàn bộ Ảnh AI đã tạo sang mục Sản xuất Video (Mỗi ảnh 1 Luồng ở trạng thái Chờ chạy — Không tự động chạy)"
            @click="pushAllMediaImagesToVideo"
          >
            {{
              pushingImages
                ? `⏳ Đang chuyển ${pushingCount} ảnh...`
                : "🎬 Chuyển Toàn Bộ Ảnh ➔ Tạo Video (Chờ Chạy)"
            }}
          </button>
        </div>
      </div>
    </div>

    <div class="media-grid" id="mediaGalleryGrid">
      <div
        v-if="filteredItems.length === 0"
        class="card media-empty-card"
      >
        {{
          loading
            ? "⏳ Đang tải danh sách Video & Ảnh đã tạo..."
            : "Chưa có Video hoặc Ảnh nào trong Thư Mục Lưu Video Đã Tạo."
        }}
      </div>

      <div
        v-for="card in renderedCards"
        :key="card.item.name"
        class="media-item"
      >
        <span class="media-order-badge">
          #{{ card.seqBadge }} · {{ card.isVideo ? "Video" : "Ảnh" }}
        </span>

        <video
          v-if="card.isVideo"
          :src="card.resolvedUrl"
          :poster="card.posterUrl || undefined"
          :style="card.posterStyle"
          class="media-preview"
          :preload="card.posterUrl ? 'none' : 'metadata'"
          playsinline
          muted
          loop
          @mouseenter="onVideoMouseEnter"
          @mouseleave="onVideoMouseLeave"
          @click="openPreview(card)"
        />
        <img
          v-else
          :src="card.resolvedUrl"
          :alt="card.displayVi"
          class="media-preview"
          loading="lazy"
          @click="openPreview(card)"
        />

        <div class="media-meta">
          <div
            v-if="card.item.folder_rel"
            class="media-folder-badge"
            :title="`Thư mục đợt chạy: ${card.item.folder_rel}`"
          >
            📅 {{ card.item.date_folder || ""
            }}{{ card.item.run_folder_label ? ` · 📁 ${card.item.run_folder_label}` : "" }}
          </div>

          <div class="media-name-vi" :title="card.exportVi">
            {{ card.displayVi }}
          </div>

          <div class="media-sub-info">
            <span>{{ card.isVideo ? "🎬 Video" : "🖼 Ảnh" }} · {{ card.kb }} KB</span>
            <span>{{ card.timeAgo }}</span>
          </div>

          <div class="media-actions-row">
            <button
              type="button"
              class="btn btn-soft btn-sm media-btn-preview"
              @click="openPreview(card)"
            >
              🔍 Xem
            </button>

            <button
              v-if="card.isVideo"
              type="button"
              class="btn btn-soft btn-sm"
              :disabled="busySubtitleMap[card.item.name]"
              title="📝 Tự nhận diện Voice trong video & tạo phụ đề phông chữ CapCut đang chọn"
              @click="burnCapcutSubtitles(card.item)"
            >
              {{ busySubtitleMap[card.item.name] ? "⏳" : "📝" }}
            </button>

            <button
              v-if="card.isVideo"
              type="button"
              class="btn btn-soft btn-sm"
              :disabled="busyDubMap[card.item.name]"
              title="🎙️ Chạy Clone Giọng AI 48kHz & chèn khớp lời kèm nhạc nền vào video này"
              @click="dubVideoWithVieneu(card.item)"
            >
              {{ busyDubMap[card.item.name] ? "⏳" : "🎙️" }}
            </button>

            <a
              class="btn btn-sm"
              :href="card.resolvedUrl"
              :download="card.exportVi"
              :title="`Tải về: ${card.exportVi}`"
            >
              ⬇
            </a>

            <button
              type="button"
              class="btn btn-danger btn-sm"
              :disabled="busyDeleteMap[card.item.name]"
              title="Xóa file này"
              @click="deleteSingleMedia(card.item)"
            >
              {{ busyDeleteMap[card.item.name] ? "⏳" : "🗑" }}
            </button>
          </div>
        </div>
      </div>
    </div>

    <MediaPreviewModal
      :open="previewModal.open"
      :title="previewModal.title"
      :src="previewModal.src"
      :is-video="previewModal.isVideo"
      :download-name="previewModal.downloadName"
      @close="previewModal.open = false"
    />
  </section>
</template>

<script setup lang="ts">
import { computed, onActivated, onMounted, reactive, ref } from "vue";
import MediaPreviewModal from "../components/MediaPreviewModal.vue";
import {
  resolveCanonicalViewKey,
  useAppState,
  type CanonicalViewKey,
} from "../composables/useAppState";
import { useAuthStore } from "../composables/useAuthStore";
import { useStudioApi } from "../composables/useStudioApi";
import {
  buildOrderedVietnameseExportName,
  buildVideoPosterUrl,
  fileToImageRef,
  formatSeqOrderNum,
  normalizeVoiceSpeed,
  uid,
  type VieneuStatusPayload,
} from "../types/batch";

interface MediaEntry {
  name: string;
  basename?: string;
  filename?: string;
  relPath?: string;
  url: string;
  type: "video" | "image";
  size?: number;
  created_at?: number;
  folder_rel?: string;
  date_folder?: string;
  run_folder_label?: string;
  order_num?: number;
  has_explicit_order?: boolean;
  display_name_vi?: string;
  export_name_vi?: string;
}

interface MediaFolderEntry {
  folderRel: string;
  dateFolder?: string;
  runLabel?: string;
  count: number;
}

interface MediaListResponse {
  media?: MediaEntry[];
  files?: MediaEntry[];
  items?: MediaEntry[];
  folders?: MediaFolderEntry[];
}

interface RenderedMediaCard {
  item: MediaEntry;
  isVideo: boolean;
  seqNum: number;
  seqBadge: string;
  displayVi: string;
  exportVi: string;
  resolvedUrl: string;
  posterUrl: string;
  posterStyle: Record<string, string> | undefined;
  kb: number;
  timeAgo: string;
}

const { request, mediaUrl } = useStudioApi();
const { guardRunnableTask } = useAuthStore();
const { dynamicMenus, pushToast, setActiveTab, setNavCount, ensureStudioBaseUrl } = useAppState();

const allMedia = ref<MediaEntry[]>([]);
const mediaFolders = ref<MediaFolderEntry[]>([]);
const loading = ref(false);
const exporting = ref(false);
const bulkDeleting = ref(false);
const pushingImages = ref(false);
const pushingCount = ref(0);

const sortMode = ref<"order" | "newest" | "oldest">("order");
const typeFilter = ref<"all" | "video" | "image">("all");
const folderFilter = ref<string>("");

const busySubtitleMap = reactive<Record<string, boolean>>({});
const busyDubMap = reactive<Record<string, boolean>>({});
const busyDeleteMap = reactive<Record<string, boolean>>({});

const previewModal = reactive({
  open: false,
  title: "",
  src: "",
  isVideo: false,
  downloadName: "",
});

function isVideoFilename(name: string): boolean {
  return /\.(mp4|mov|webm|m4v|mkv)$/i.test(name);
}

function normalizeMediaEntry(raw: Partial<MediaEntry>): MediaEntry | null {
  const name = String(raw.name || raw.relPath || raw.filename || "").trim();
  const url = String(raw.url || raw.relPath || raw.name || raw.filename || "").trim();
  if (!name && !url) return null;
  const detectedType: "video" | "image" =
    raw.type === "video" || raw.type === "image"
      ? raw.type
      : isVideoFilename(name || url)
      ? "video"
      : "image";
  return {
    name: name || url,
    basename: raw.basename || name.split("/").pop() || name,
    filename: raw.filename || name,
    relPath: raw.relPath || name,
    url,
    type: detectedType,
    size: Number(raw.size) || 0,
    created_at: Number(raw.created_at) || 0,
    folder_rel: raw.folder_rel || "",
    date_folder: raw.date_folder || "",
    run_folder_label: raw.run_folder_label || "",
    order_num: raw.order_num,
    has_explicit_order: Boolean(raw.has_explicit_order),
    display_name_vi: raw.display_name_vi || "",
    export_name_vi: raw.export_name_vi || "",
  };
}

function formatTimeAgo(tsSec?: number): string {
  if (!tsSec) return "Chưa từng";
  const diff = Math.max(0, Math.floor(Date.now() / 1000) - Number(tsSec));
  if (diff < 60) return `${diff}s trước`;
  if (diff < 3600) return `${Math.floor(diff / 60)} phút trước`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} giờ trước`;
  return `${Math.floor(diff / 86400)} ngày trước`;
}

function formatFolderOptionLabel(f: MediaFolderEntry): string {
  if (f.dateFolder && f.runLabel && f.runLabel !== f.dateFolder) {
    return `📅 ${f.dateFolder} · 📁 ${f.runLabel} (${f.count})`;
  }
  return `📁 ${f.folderRel} (${f.count})`;
}

const filteredItems = computed<MediaEntry[]>(() => {
  const list = allMedia.value
    .filter(
      (m) =>
        (typeFilter.value === "all" || m.type === typeFilter.value) &&
        (!folderFilter.value || (m.folder_rel || "") === folderFilter.value)
    )
    .map((m) => ({ ...m }));

  if (sortMode.value === "newest") {
    list.sort((a, b) => (b.created_at || 0) - (a.created_at || 0));
  } else if (sortMode.value === "oldest") {
    list.sort((a, b) => (a.created_at || 0) - (b.created_at || 0));
  } else {
    // Group by newest run folder, then exact running order (00, 01, 02, 03...)
    list.sort((a, b) => {
      if ((a.folder_rel || "") !== (b.folder_rel || "")) {
        return String(b.folder_rel || "").localeCompare(String(a.folder_rel || ""));
      }
      const aExp = Boolean(a.has_explicit_order);
      const bExp = Boolean(b.has_explicit_order);
      if (aExp !== bExp) return aExp ? -1 : 1;
      const aOrd = Number.isFinite(Number(a.order_num)) ? Number(a.order_num) : 999999;
      const bOrd = Number.isFinite(Number(b.order_num)) ? Number(b.order_num) : 999999;
      if (aOrd !== bOrd) return aOrd - bOrd;
      return (
        (a.created_at || 0) - (b.created_at || 0) ||
        String(a.name || "").localeCompare(String(b.name || ""))
      );
    });
  }
  return list;
});

const renderedCards = computed<RenderedMediaCard[]>(() => {
  const items = filteredItems.value;
  const totalLen = items.length;
  return items.map((item, idx) => {
    const isVideo = item.type === "video";
    const seqNum =
      item.has_explicit_order && Number.isFinite(Number(item.order_num))
        ? Number(item.order_num)
        : idx + 1;
    const seqBadge = formatSeqOrderNum(seqNum, totalLen);
    const fallbackExport = buildOrderedVietnameseExportName({
      filename: item.basename || item.name,
      orderIndex: seqNum,
      totalCount: totalLen,
      expect: isVideo ? "video" : "image",
    });
    const exportVi = item.export_name_vi || fallbackExport;
    const displayVi =
      item.display_name_vi ||
      fallbackExport.replace(/\.(?:mp4|webm|mov|png|jpe?g|webp)$/i, "");
    const resolvedUrl = mediaUrl(item.url);
    const posterUrl = isVideo ? buildVideoPosterUrl(resolvedUrl) : "";
    const posterStyle = posterUrl
      ? {
          backgroundImage: `url('${posterUrl}')`,
          backgroundSize: "cover",
          backgroundPosition: "center",
          backgroundRepeat: "no-repeat",
        }
      : undefined;

    return {
      item,
      isVideo,
      seqNum,
      seqBadge,
      displayVi,
      exportVi,
      resolvedUrl,
      posterUrl,
      posterStyle,
      kb: Math.round((item.size || 0) / 1024),
      timeAgo: formatTimeAgo(item.created_at),
    };
  });
});

function navigateToView(target: CanonicalViewKey) {
  const found = dynamicMenus.value.find(
    (m) => resolveCanonicalViewKey(m.menu_code) === target
  );
  if (found) {
    setActiveTab(found.menu_code);
  } else {
    pushToast("Gói hiện tại chưa bật mục này trong menu.", "info");
  }
}

async function loadMedia() {
  loading.value = true;
  try {
    await ensureStudioBaseUrl();
    const res = await request<MediaListResponse | MediaEntry[]>("/admin/media", {
      query: { sort: "order" },
    });
    if (res.ok && res.data) {
      const rawList = Array.isArray(res.data)
        ? res.data
        : res.data.media || res.data.files || res.data.items || [];
      allMedia.value = rawList
        .map((it) => normalizeMediaEntry(it))
        .filter((x): x is MediaEntry => Boolean(x));

      const folders = !Array.isArray(res.data) && Array.isArray(res.data.folders)
        ? res.data.folders
        : [];
      mediaFolders.value = folders;

      if (folderFilter.value && !folders.some((f) => f.folderRel === folderFilter.value)) {
        folderFilter.value = "";
      }

      setNavCount("media", allMedia.value.length);
    }
  } finally {
    loading.value = false;
  }
}

function onVideoMouseEnter(e: MouseEvent) {
  const video = e.currentTarget as HTMLVideoElement | null;
  if (video) {
    video.play().catch(() => {});
  }
}

function onVideoMouseLeave(e: MouseEvent) {
  const video = e.currentTarget as HTMLVideoElement | null;
  if (video) {
    video.pause();
  }
}

function openPreview(card: RenderedMediaCard) {
  previewModal.open = true;
  previewModal.title = card.displayVi;
  previewModal.src = card.resolvedUrl;
  previewModal.isVideo = card.isVideo;
  previewModal.downloadName = card.exportVi;
}

async function openMediaFolder() {
  await window.megaToolApi.openMediaFolder(folderFilter.value || "");
}

async function exportOrderedMedia() {
  const cards = renderedCards.value;
  if (!cards.length) {
    pushToast("Chưa có file nào trong Thư Mục Lưu Video Đã Tạo để tải về!", "error");
    return;
  }

  exporting.value = true;
  try {
    if (window.megaToolApi?.chooseDownloadFolder && window.megaToolApi?.exportMediaFiles) {
      const folderRes = await window.megaToolApi.chooseDownloadFolder();
      if (folderRes.canceled || !folderRes.folderPath) return;

      const out = await window.megaToolApi.exportMediaFiles({
        files: cards.map((c) => ({
          filename: c.item.name,
          exportName: c.exportVi || c.item.name,
        })),
        targetDir: folderRes.folderPath,
      });

      if (out && out.ok) {
        const endSeq = formatSeqOrderNum(cards.length, cards.length);
        pushToast(
          `✅ Đã lưu ${out.copied ?? cards.length} file đã tạo theo đúng thứ tự (01 ➔ ${endSeq}) vào: ${folderRes.folderPath}`,
          "success"
        );
      } else {
        pushToast(out?.error || "Xuất file thất bại.", "error");
      }
      return;
    }

    // Fallback browser download
    cards.forEach((c, idx) => {
      setTimeout(() => {
        const a = document.createElement("a");
        a.href = c.resolvedUrl;
        a.download = c.exportVi || c.item.name;
        document.body.appendChild(a);
        a.click();
        a.remove();
      }, idx * 200);
    });
    const endSeq = formatSeqOrderNum(cards.length, cards.length);
    pushToast(
      `⬇ Đang tải xuống ${cards.length} file đã tạo theo đúng thứ tự 01 ➔ ${endSeq}...`,
      "info"
    );
  } finally {
    exporting.value = false;
  }
}

async function burnCapcutSubtitles(item: MediaEntry) {
  if (!guardRunnableTask()) return;
  const chosenFont = localStorage.getItem("mtm_batch_subtitle_font") || "Montserrat";
  const chosenStyle = localStorage.getItem("mtm_batch_subtitle_style") || "capcut_white";

  busySubtitleMap[item.name] = true;
  try {
    pushToast(
      `📝 Đang nhận diện Voice trong video & tạo phụ đề CapCut (${chosenFont})...`,
      "info"
    );
    const res = await request<{ subtitleInfo?: { cueCount?: number } }>(
      "/admin/video/burn-subtitles",
      {
        method: "POST",
        body: {
          videoFilename: item.name,
          subtitleFont: chosenFont,
          subtitleStyle: chosenStyle,
        },
      }
    );
    if (res.ok) {
      const countText = res.data?.subtitleInfo?.cueCount ?? "";
      pushToast(
        `📝 Đã tạo xong ${countText} dòng phụ đề CapCut (${chosenFont}) từ Voice trong video!`,
        "success"
      );
      await loadMedia();
    }
  } finally {
    busySubtitleMap[item.name] = false;
  }
}

async function dubVideoWithVieneu(item: MediaEntry) {
  if (!guardRunnableTask()) return;
  busyDubMap[item.name] = true;
  try {
    pushToast(`🎙️ Đang nhận diện lời & lồng giọng Clone AI cho [${item.name}]...`, "info");

    // Fetch latest VieNeu settings from studio backend if available
    const statusRes = await request<VieneuStatusPayload>("/admin/vieneu/status", {
      silentError: true,
    });
    const s = (statusRes.data?.settings || {}) as Record<string, unknown>;

    const res = await request<{ dub?: { voiceLabel?: string }; voiceLabel?: string }>(
      "/admin/vieneu/dub-video",
      {
        method: "POST",
        body: {
          videoFilename: item.name,
          voiceType: String(s.vieneuVoiceType || "cloned"),
          clonedVoiceId: String(s.vieneuClonedVoiceId || ""),
          presetVoice: String(s.vieneuPresetVoice || "Ngọc Huyền"),
          mode: String(s.vieneuMode || "v3turbo"),
          denoise: s.vieneuDenoise !== false,
          continuousFlow: s.vieneuContinuousFlow !== false,
          bgmMode: String(s.vieneuBgmMode || "auto_bgm"),
          bgmTrackId: String(s.vieneuBgmTrackId || "aff_bright_upbeat"),
          keepBgm: s.vieneuKeepBgm !== false,
          bgmVolume: Number(s.vieneuBgmVolume ?? 0.24),
          voiceSpeed: normalizeVoiceSpeed(s.vieneuVoiceSpeed, 1.0),
          syncSource: String(s.vieneuSyncSource || "auto"),
        },
      }
    );

    if (res.ok) {
      const label = res.data?.dub?.voiceLabel || res.data?.voiceLabel || "Giọng Clone AI";
      pushToast(
        `🎙️ Đã chèn giọng [${label}] liên mạch kèm nhạc nền vào ${item.name}!`,
        "success"
      );
      await loadMedia();
    }
  } finally {
    busyDubMap[item.name] = false;
  }
}

async function deleteSingleMedia(item: MediaEntry) {
  if (!guardRunnableTask()) return;
  busyDeleteMap[item.name] = true;
  try {
    const res = await request("/admin/media/delete-batch", {
      method: "POST",
      body: {
        filenames: [item.name],
        rowIds: [],
        deleteFromDisk: false,
      },
    });
    if (res.ok) {
      pushToast(
        `Đã xóa ${item.name} khỏi danh sách trên tool (File gốc trong thư mục máy tính vẫn giữ nguyên).`,
        "info"
      );
      await loadMedia();
    }
  } finally {
    busyDeleteMap[item.name] = false;
  }
}

async function bulkDeleteMedia() {
  if (!guardRunnableTask()) return;
  const targets = filteredItems.value;
  if (!targets.length) {
    pushToast("Chưa có file nào trong danh sách đang lọc để xóa hàng loạt!", "error");
    return;
  }

  const label =
    typeFilter.value === "video"
      ? `${targets.length} file Video`
      : typeFilter.value === "image"
      ? `${targets.length} file Ảnh`
      : `${targets.length} file Video & Ảnh`;

  if (
    !window.confirm(
      `Bạn có chắc muốn xóa hàng loạt ${label} khỏi danh sách hiển thị trên tool?\n(Các file gốc lưu trong thư mục trên máy tính vẫn được giữ nguyên)`
    )
  ) {
    return;
  }

  bulkDeleting.value = true;
  try {
    const allNames = targets.map((it) => it.name).filter(Boolean);
    const res = await request("/admin/media/delete-batch", {
      method: "POST",
      body: {
        filenames: allNames,
        rowIds: [],
        deleteFromDisk: false,
      },
    });
    if (res.ok) {
      if (typeFilter.value === "all" && !folderFilter.value) {
        request("/admin/media/advance-cutoff", {
          method: "POST",
          body: { clearCompletedBatchRows: false },
          silentError: true,
        }).catch(() => {});
      }
      pushToast(
        `🗑 Đã xóa hàng loạt ${allNames.length} mục khỏi tool (File gốc trên máy tính vẫn giữ nguyên).`,
        "success"
      );
      await loadMedia();
    }
  } finally {
    bulkDeleting.value = false;
  }
}

async function pushAllMediaImagesToVideo() {
  if (!guardRunnableTask()) return;
  if (pushingImages.value) return;

  // Prefer images matching current folder filter if any, else all images in Media Library
  const filteredImgs = filteredItems.value.filter((m) => m.type === "image" && m.url);
  const imgFiles = filteredImgs.length
    ? filteredImgs
    : allMedia.value.filter((m) => m.type === "image" && m.url);

  if (!imgFiles.length) {
    pushToast("Chưa có ảnh nào đã tạo xong để chuyển sang mục Tạo Video!", "error");
    return;
  }

  pushingImages.value = true;
  pushingCount.value = imgFiles.length;

  try {
    const existingRes = await request<{ rows?: Record<string, unknown>[] }>("/admin/batch-rows", {
      silentError: true,
    });
    const existing = (Array.isArray(existingRes.data?.rows) ? existingRes.data.rows : []).map(
      (r) => ({ ...r, selected: false })
    );

    const defaultFixedPrompt =
      "Tạo video chuyển động điện ảnh mượt mà 2K dựa trên hình ảnh đính kèm, giữ nguyên 100% chi tiết chủ thể, màu sắc và ánh sáng tự nhiên.";

    const newlyPushedRows: Record<string, unknown>[] = [];
    for (let i = 0; i < imgFiles.length; i += 1) {
      const m = imgFiles[i];
      try {
        const resp = await fetch(mediaUrl(m.url));
        if (!resp.ok) continue;
        const blob = await resp.blob();
        const filename = m.basename || m.name || `media_image_${i + 1}.png`;
        const file = new File([blob], filename, { type: blob.type || "image/png" });
        const refObj = await fileToImageRef(file, "product");
        const slimRef = { ...refObj, dataUrl: "" };
        const nextIdx = newlyPushedRows.length + 1;
        const shortLabel = String(m.display_name_vi || filename)
          .replace(/\.[^.]+$/, "")
          .slice(0, 16);

        newlyPushedRows.push({
          id: uid("row"),
          streamId: refObj.id || uid("stream"),
          streamIndex: nextIdx,
          streamLabel: `🎬 Luồng Ảnh #${nextIdx} (${shortLabel})`,
          stepOrder: 1,
          mode: "video",
          prompt: defaultFixedPrompt,
          customLinePrompt: false,
          aspectRatio: "9:16",
          duration: "30s",
          voice: "female_young",
          quality: "2K",
          accountId: "",
          accountName: "Tự động LRU",
          selected: true,
          status: "idle",
          progressPct: 0,
          progressText: "",
          mediaUrl: "",
          filename: "",
          error: "",
          productImage: slimRef,
          productImages: [slimRef],
          characterImage: null,
          characterImages: [],
          backgroundImage: null,
          backgroundImages: [],
        });
      } catch {
        // continue remaining images
      }
    }

    if (!newlyPushedRows.length) {
      pushToast("Không đọc được file ảnh để tạo luồng Video!", "error");
      return;
    }

    const saveRes = await request("/admin/batch-rows", {
      method: "POST",
      body: { rows: [...newlyPushedRows, ...existing] },
    });

    if (saveRes.ok) {
      localStorage.setItem("mtm_batch_rows_dirty", "1");
      pushToast(
        `🎬 Đã chuyển toàn bộ ${newlyPushedRows.length} Ảnh sang mục Tạo Video (${newlyPushedRows.length} luồng Chờ chạy — Chỉ chạy khi bạn bấm Chạy)!`,
        "success"
      );
      navigateToView("batch");
    }
  } finally {
    pushingImages.value = false;
    pushingCount.value = 0;
  }
}

onMounted(() => {
  loadMedia();
});

onActivated(() => {
  loadMedia();
});
</script>

<style scoped>
.media-view-panel {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.media-topbar.studio-topbar {
  background: var(--bg-card);
  border: 1px solid var(--border-strong);
  border-radius: 12px;
  padding: 11px 15px;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 8px;
}

.studio-topbar-main {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px 14px;
  flex-wrap: wrap;
  width: 100%;
}

.studio-topbar-sub {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
  flex-wrap: wrap;
  width: 100%;
  padding-top: 8px;
  border-top: 1px dashed var(--border-strong);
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

.stat-pills {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.stat-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 25px;
  padding: 0 9px;
  border-radius: 999px;
  font-size: 11.8px;
  font-weight: 700;
  background: var(--bg-input);
  border: 1px solid var(--border-strong);
  color: var(--text-muted);
}

.stat-pill strong {
  font-size: 12.2px;
  font-weight: 900;
  color: var(--text);
}

.stat-pill.accent {
  background: var(--accent-soft);
  border-color: rgba(59, 130, 246, 0.35);
  color: var(--accent);
}

.stat-pill.accent strong {
  color: var(--accent);
}

.topbar-action-cluster {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  padding: 4px 6px;
  border-radius: 10px;
  background: var(--bg-input);
  border: 1px solid var(--border);
}

.topbar-action-cluster.primary-cluster {
  background: var(--accent-soft);
  border-color: rgba(59, 130, 246, 0.32);
}

.studio-topbar .btn,
.studio-topbar .btn-sm,
.studio-topbar .select {
  height: 30px;
  min-height: 30px;
  padding: 0 10px;
  font-size: 12px;
  font-weight: 700;
  border-radius: 8px;
}

.studio-topbar .select {
  width: auto;
  padding: 0 24px 0 10px;
}

.btn-soft {
  background: var(--bg-elevated);
  border-color: var(--border-strong);
  color: var(--text);
}

.btn-soft:hover:not(:disabled) {
  background: var(--bg-hover);
  border-color: var(--accent);
  color: var(--accent);
}

.btn-warn {
  background: var(--warning-soft);
  border-color: rgba(245, 158, 11, 0.45);
  color: var(--warning);
}

.btn-warn:hover:not(:disabled) {
  background: var(--warning);
  border-color: var(--warning);
  color: #fff;
}

.media-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 12px;
}

.media-empty-card {
  grid-column: 1 / -1;
  text-align: center;
  padding: 36px;
  color: var(--text-muted);
  margin-bottom: 0;
}

.media-item {
  position: relative;
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: 12px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  box-shadow: var(--shadow);
  transition: transform 0.15s ease, box-shadow 0.15s ease, border-color 0.15s ease;
}

.media-item:hover {
  transform: translateY(-2px);
  border-color: var(--accent);
}

.media-order-badge {
  position: absolute;
  top: 8px;
  left: 8px;
  z-index: 3;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 8px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.86);
  border: 1px solid rgba(59, 130, 246, 0.55);
  color: #ffffff;
  font-size: 11px;
  font-weight: 800;
  box-shadow: 0 3px 10px rgba(0, 0, 0, 0.28);
  pointer-events: none;
}

.media-preview {
  width: 100%;
  height: 165px;
  object-fit: cover;
  background: var(--bg-input);
  cursor: pointer;
  display: block;
}

.media-meta {
  padding: 9px 10px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  flex: 1;
}

.media-folder-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 7px;
  border-radius: 6px;
  font-size: 10.5px;
  font-weight: 800;
  background: var(--accent-soft);
  color: var(--accent);
  border: 1px solid rgba(59, 130, 246, 0.28);
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  align-self: flex-start;
}

.media-name-vi {
  font-size: 12.5px;
  font-weight: 800;
  color: var(--text);
  line-height: 1.32;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  min-height: 32px;
}

.media-sub-info {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 11px;
  color: var(--text-muted);
}

.media-actions-row {
  display: flex;
  gap: 6px;
  margin-top: auto;
  padding-top: 4px;
}

.media-btn-preview {
  flex: 1;
}

.media-actions-row a.btn {
  text-decoration: none;
}
</style>
