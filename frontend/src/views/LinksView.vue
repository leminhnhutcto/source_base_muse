<template>
  <section class="links-view-root">
    <!-- TOPBAR -->
    <div class="links-topbar">
      <div class="links-topbar-left">
        <div class="links-view-title">
          <span>🔗</span>
          <span>Tải Link Video Viral Theo Kênh (TikTok · Facebook · YouTube · Instagram)</span>
        </div>
        <div class="links-stat-pills">
          <span class="links-stat-pill accent">
            Tổng video: <strong>{{ visibleSortedVideos.length }}</strong>
          </span>
          <span class="links-stat-pill">
            Đã chọn: <strong>{{ selectedLinksCount }}</strong>
          </span>
          <span class="links-stat-pill">
            Kênh: <strong>{{ platformStatLabel }}</strong>
          </span>
        </div>
      </div>
      <div class="links-topbar-actions">
        <button class="btn btn-soft" type="button" @click="copyAllChannelLinks">
          📋 Copy tất cả Link
        </button>
        <button class="btn btn-primary" type="button" @click="pushTextareaLinksToClone(false)">
          🔥 Đẩy sang Clone Video
        </button>
      </div>
    </div>

    <!-- CHANNEL SCANNER CONTROLS CARD -->
    <div class="card channel-scan-card">
      <div class="channel-scan-input-row">
        <input
          ref="urlInputRef"
          v-model="channelScanUrl"
          type="text"
          class="channel-scan-url-input"
          spellcheck="false"
          placeholder="Dán link Kênh hoặc link 1 Video/Reel bất kỳ của TikTok, Facebook, YouTube, Instagram (Tool tự nhận diện Kênh gốc &amp; quét toàn bộ video)..."
          @keydown.enter.prevent="runChannelScan()"
        />
        <button
          class="btn btn-soft"
          type="button"
          title="Dán link kênh từ bộ nhớ tạm"
          @click="pasteChannelUrl"
        >
          📋 Dán Link
        </button>
        <button
          class="btn btn-soft"
          type="button"
          :disabled="openingChrome"
          title="Mở Facebook / TikTok trên Chrome của Tool để đăng nhập 1 lần giúp quét sâu 100–200 video trên các Page Facebook"
          @click="openChannelOnChrome"
        >
          {{ openingChrome ? "⏳ Đang mở Chrome..." : "🌐 Mở Chrome (Quét sâu FB)" }}
        </button>
        <button
          class="btn btn-primary"
          type="button"
          :disabled="channelScanning"
          title="Tự động quét video viral của kênh theo số lượng đang chọn và sắp xếp lượt xem từ lớn đến bé"
          @click="runChannelScan()"
        >
          {{ channelScanning && !scanningFullMode ? "⏳ Đang quét kênh..." : "🔥 Quét Link Viral Kênh" }}
        </button>
        <button
          class="btn btn-warn"
          type="button"
          style="font-weight: 800"
          :disabled="channelScanning"
          title="Quét và tải toàn bộ link video của cả kênh (tất cả video đã đăng trên kênh)"
          @click="runFullChannelScan"
        >
          {{ channelScanning && scanningFullMode ? "⏳ Đang tải cả kênh..." : "📺 Tải Link Cả Kênh" }}
        </button>
      </div>

      <div class="channel-scan-controls-row">
        <div class="channel-filter-group">
          <label class="channel-filter-label" for="channelScanTypeSelect">Loại:</label>
          <select id="channelScanTypeSelect" v-model="scanContentType" class="channel-filter-select">
            <option value="all">🎬 Tất cả (Shorts/Reels + Video)</option>
            <option value="shorts">📱 Chỉ Shorts / Reels dọc</option>
            <option value="videos">🎥 Chỉ Video thường</option>
          </select>
        </div>

        <div class="channel-filter-group">
          <label class="channel-filter-label" for="channelScanLimitSelect">Số lượng:</label>
          <select id="channelScanLimitSelect" v-model="scanLimit" class="channel-filter-select">
            <option value="20">Top 20 video</option>
            <option value="50">Top 50 video</option>
            <option value="100">Top 100 video</option>
            <option value="200">Top 200 video</option>
            <option value="300">Top 300 video</option>
            <option value="500">Top 500 video</option>
            <option value="1000">Top 1000 video</option>
            <option value="all_channel">📺 Tải Link Cả Kênh (Toàn bộ kênh)</option>
          </select>
        </div>

        <div class="channel-filter-group">
          <label class="channel-filter-label" for="channelScanMinViewsSelect">Lọc view:</label>
          <select id="channelScanMinViewsSelect" v-model.number="minViewsFilter" class="channel-filter-select">
            <option :value="0">🌐 Tất cả lượt xem</option>
            <option :value="1000">🔥 &ge; 1K view</option>
            <option :value="10000">🔥 &ge; 10K view</option>
            <option :value="50000">🔥 &ge; 50K view</option>
            <option :value="100000">🚀 &ge; 100K view</option>
            <option :value="500000">🚀 &ge; 500K view</option>
            <option :value="1000000">💎 &ge; 1 Triệu view</option>
          </select>
        </div>

        <div class="channel-filter-group">
          <label class="channel-filter-label" for="channelScanSortSelect">Sắp xếp:</label>
          <select id="channelScanSortSelect" v-model="sortBy" class="channel-filter-select">
            <option value="views">📈 Lượt xem: Lớn ➔ Bé (Viral nhất)</option>
            <option value="likes">❤️ Lượt thích: Lớn ➔ Bé</option>
            <option value="newest">🕒 Mới đăng nhất</option>
          </select>
        </div>

        <div class="channel-quick-pick-group">
          <button class="btn btn-sm" type="button" title="Chọn 5 video viral nhất" @click="quickPick('5')">
            Top 5
          </button>
          <button class="btn btn-sm" type="button" title="Chọn 10 video viral nhất" @click="quickPick('10')">
            Top 10
          </button>
          <button class="btn btn-sm" type="button" title="Chọn 20 video viral nhất" @click="quickPick('20')">
            Top 20
          </button>
          <button class="btn btn-sm" type="button" title="Chọn toàn bộ danh sách" @click="quickPick('all')">
            Tất cả
          </button>
          <button class="btn btn-sm" type="button" title="Bỏ chọn tất cả" @click="quickPick('none')">
            Bỏ chọn
          </button>
        </div>
      </div>

      <div class="channel-scan-status-bar" :class="statusMode" v-html="statusHtml"></div>
    </div>

    <!-- MAIN 2-COLUMN WORKSPACE -->
    <div class="channel-links-workspace">
      <!-- LEFT: RANKING TABLE -->
      <div class="channel-videos-table-card">
        <div class="channel-panel-header">
          <span class="channel-panel-title">🏆 Bảng Xếp Hạng Video Viral (Lớn ➔ Bé)</span>
          <span class="channel-panel-sub">Tích chọn video để tự động cập nhật danh sách link bên phải</span>
        </div>
        <div class="channel-table-scroll">
          <table class="channel-videos-table">
            <thead>
              <tr>
                <th style="width: 34px; text-align: center">
                  <input
                    ref="selectAllCheckboxRef"
                    type="checkbox"
                    :checked="allVisibleSelected"
                    title="Chọn / Bỏ chọn tất cả"
                    @change="toggleSelectAll(($event.target as HTMLInputElement).checked)"
                  />
                </th>
                <th style="width: 58px; text-align: center">TOP</th>
                <th>VIDEO VIRAL &amp; TIÊU ĐỀ</th>
                <th style="width: 122px; text-align: right">LƯỢT XEM ⬇</th>
                <th style="width: 118px; text-align: center">THAO TÁC</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="visibleSortedVideos.length === 0">
                <td colspan="5">
                  <div class="empty-state" style="padding: 36px 16px">
                    <div style="font-size: 28px; margin-bottom: 6px">🔗</div>
                    <div style="font-weight: 800; font-size: 13.5px; margin-bottom: 4px; color: var(--text)">
                      {{
                        channelVideos.length > 0
                          ? "Không có video nào đạt mức lọc lượt xem hiện tại"
                          : "Chưa có danh sách video nào được quét"
                      }}
                    </div>
                    <div style="font-size: 12px; color: var(--text-muted)">
                      <template v-if="channelVideos.length > 0">
                        Hãy hạ mức Lọc view (ví dụ: Tất cả lượt xem) để xem toàn bộ video của kênh.
                      </template>
                      <template v-else>
                        Dán link kênh TikTok, Facebook, YouTube hoặc Instagram ở ô phía trên rồi bấm
                        <strong>🔥 Quét Link Viral Kênh</strong>.
                      </template>
                    </div>
                  </div>
                </td>
              </tr>

              <tr v-for="(v, idx) in visibleSortedVideos" :key="v.id">
                <td style="text-align: center">
                  <input
                    type="checkbox"
                    :checked="v.selected !== false"
                    @change="toggleRowSelected(v, ($event.target as HTMLInputElement).checked)"
                  />
                </td>
                <td style="text-align: center">
                  <span class="channel-rank-badge" :class="rankClass(idx + 1)">
                    {{ rankLabel(idx + 1) }}
                  </span>
                </td>
                <td>
                  <div class="channel-video-cell">
                    <img
                      v-if="v.thumbnail && !brokenThumbs[v.id]"
                      class="channel-video-thumb"
                      :src="mediaUrl(v.thumbnail)"
                      alt="thumb"
                      loading="lazy"
                      @error="brokenThumbs[v.id] = true"
                    />
                    <div v-else class="channel-video-thumb-placeholder">🎬</div>

                    <div class="channel-video-meta">
                      <div class="channel-video-title" :title="v.title || v.url">
                        {{ v.title || `Video #${idx + 1}` }}
                      </div>
                      <div class="channel-video-link" :title="v.url">{{ v.url }}</div>
                      <div class="channel-video-subtags">
                        <span>{{ platformBadge(v.platform) }}</span>
                        <span v-if="formatChannelDuration(v.durationSec)">
                          ⏱ {{ formatChannelDuration(v.durationSec) }}
                        </span>
                        <span v-if="v.isShort">📱 Dọc/Short</span>
                      </div>
                    </div>
                  </div>
                </td>
                <td style="text-align: right; white-space: nowrap">
                  <div
                    class="channel-views-pill"
                    :class="{ mega: (Number(v.views) || 0) >= 100000 }"
                    :title="formatViewsExact(v.views)"
                  >
                    {{ (Number(v.views) || 0) >= 100000 ? "🔥" : "👁" }}
                    {{ formatViewsShort(v) }}
                  </div>
                  <div v-if="(Number(v.likes) || 0) > 0" class="channel-likes-sub">
                    ❤️ {{ v.likesFormatted || v.likes }}
                  </div>
                </td>
                <td style="text-align: center">
                  <div class="channel-row-actions">
                    <button
                      class="btn btn-primary btn-sm"
                      type="button"
                      style="padding: 3px 7px; font-size: 11px"
                      title="Đẩy riêng link video này sang mục Clone Video"
                      @click="pushLinksToClone([v.url], { autoRun: false, appendOverride: false })"
                    >
                      🚀 Clone
                    </button>
                    <button
                      class="btn btn-soft btn-sm"
                      type="button"
                      style="padding: 3px 6px; font-size: 11px"
                      title="Mở video gốc trên trình duyệt"
                      @click="openExternalUrl(v.url)"
                    >
                      🌐
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- RIGHT: EXTRACTED LINKS TEXTAREA & ACTIONS -->
      <div class="card channel-links-output-card">
        <div class="channel-panel-header" style="padding: 0 0 8px 0">
          <div>
            <div class="channel-panel-title">📋 Link Video Theo Từng Hàng (Lớn ➔ Bé)</div>
            <div class="channel-panel-sub">Mỗi dòng = 1 link video · Sẵn sàng đẩy sang Clone Video</div>
          </div>
          <span class="links-stat-pill accent">🔗 {{ selectedLinksCount }} link</span>
        </div>

        <textarea
          v-model="extractedLinksText"
          class="channel-links-textarea"
          spellcheck="false"
          placeholder="Toàn bộ link video đang viral sẽ tự động xuất từng hàng tại đây (từ lượt xem lớn nhất đến bé nhất)...&#10;https://www.tiktok.com/@channel/video/123456789&#10;https://www.youtube.com/shorts/abcdefghijk&#10;https://www.facebook.com/reel/987654321"
        ></textarea>

        <div class="channel-push-mode-row">
          <label class="channel-push-mode-label">
            <input v-model="appendToClone" type="checkbox" />
            <span>Nối thêm vào danh sách link đang có ở mục Clone (bỏ tích = thay mới)</span>
          </label>
        </div>

        <div class="channel-output-actions-primary">
          <button
            class="btn btn-primary"
            type="button"
            style="flex: 1"
            @click="pushTextareaLinksToClone(false)"
          >
            🔥 Đẩy sang mục Clone Video
          </button>
          <button
            class="btn btn-warn"
            type="button"
            title="Đẩy toàn bộ link sang Clone Video, tự tải ngầm &amp; chạy Clone ngay lập tức"
            @click="pushTextareaLinksToClone(true)"
          >
            🚀 Đẩy &amp; Clone Ngay
          </button>
        </div>

        <div class="channel-output-actions-secondary">
          <button class="btn btn-soft btn-sm" type="button" @click="copyAllChannelLinks">
            📋 Copy tất cả Link
          </button>
          <button class="btn btn-soft btn-sm" type="button" @click="exportChannelLinksTxt">
            💾 Xuất file .TXT
          </button>
          <button class="btn btn-danger btn-sm" type="button" @click="clearChannelLinks">
            🧹 Xóa
          </button>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch, watchEffect } from "vue";
import { useAppState } from "../composables/useAppState";
import { useStudioApi } from "../composables/useStudioApi";
import "../styles/links.css";

interface ChannelVideoItem {
  id: string;
  url: string;
  title?: string;
  thumbnail?: string;
  views?: number;
  viewsFormatted?: string;
  likes?: number;
  likesFormatted?: string;
  durationSec?: number;
  timestamp?: number;
  platform?: string;
  isShort?: boolean;
  selected?: boolean;
}

interface ChannelScanMeta {
  platform: string;
  handle: string;
  channelUrl: string;
  method: string;
  total: number;
}

interface ScanChannelResponse {
  videos?: ChannelVideoItem[];
  platform?: string;
  handle?: string;
  channelUrl?: string;
  method?: string;
}

const DEFAULT_STATUS_HTML =
  '💡 Hỗ trợ quét trực tiếp link kênh <strong>TikTok</strong>, <strong>YouTube</strong> (Shorts/Video) và <strong>Facebook</strong> (Page/Reels/Video) — tự động sắp xếp từ lượt xem <strong>lớn nhất ➔ bé nhất</strong>, xuất mỗi link 1 hàng để đẩy thẳng qua mục Clone Video!';

const { request, mediaUrl } = useStudioApi();
const { dynamicMenus, pushToast, setActiveTab, setNavCount, resolveCanonicalViewKey } = useAppState();

const urlInputRef = ref<HTMLInputElement | null>(null);
const selectAllCheckboxRef = ref<HTMLInputElement | null>(null);

const channelScanUrl = ref(
  localStorage.getItem("mtm_last_channel_scan_url") || ""
);
const scanContentType = ref<"all" | "shorts" | "videos">("all");
const scanLimit = ref<string>(
  localStorage.getItem("mtm_channel_scan_limit") || "all_channel"
);
const minViewsFilter = ref<number>(0);
const sortBy = ref<"views" | "likes" | "newest">("views");

const channelScanning = ref(false);
const scanningFullMode = ref(false);
const openingChrome = ref(false);

const channelVideos = ref<ChannelVideoItem[]>([]);
const channelScanMeta = ref<ChannelScanMeta | null>(null);
const brokenThumbs = reactive<Record<string, boolean>>({});

const statusHtml = ref(DEFAULT_STATUS_HTML);
const statusMode = ref<"" | "loading" | "success" | "error">("");

const extractedLinksText = ref("");
const appendToClone = ref(false);

watch(channelScanUrl, (val) => {
  localStorage.setItem("mtm_last_channel_scan_url", val.trim());
});

watch(scanLimit, (val) => {
  localStorage.setItem("mtm_channel_scan_limit", val || "all_channel");
});

function escapeHtml(raw: string): string {
  return String(raw || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function parseSocialUrlsFromText(rawText: string): string[] {
  const matches = String(rawText || "").match(/https?:\/\/[^\s"'<>]+/gi) || [];
  return matches.map((u) => u.replace(/[),.;]+$/, "").trim()).filter(Boolean);
}

function formatChannelDuration(sec?: number): string {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  if (!s) return "";
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return m > 0 ? `${m}:${String(rem).padStart(2, "0")}` : `${rem}s`;
}

function sanitizeViFilenamePart(raw = "", maxLen = 64): string {
  let s = String(raw || "")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/[<>:"/\\|?*\x00-\x1f]+/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^[.\-–—_,\s]+|[.\-–—_,\s]+$/g, "")
    .trim();
  if (!s) return "";
  if (s.length > maxLen) {
    const sliced = s.slice(0, maxLen);
    const sp = sliced.lastIndexOf(" ");
    s = (sp >= Math.floor(maxLen * 0.55) ? sliced.slice(0, sp) : sliced)
      .replace(/[.\-–—_,\s]+$/g, "")
      .trim();
  }
  return s;
}

const visibleSortedVideos = computed<ChannelVideoItem[]>(() => {
  const minV = Math.max(0, Number(minViewsFilter.value) || 0);
  const mode = sortBy.value;
  const list = channelVideos.value.filter((v) => {
    if (!minV) return true;
    return (Number(v.views) || 0) >= minV;
  });
  return [...list].sort((a, b) => {
    if (mode === "likes") {
      const ld = (Number(b.likes) || 0) - (Number(a.likes) || 0);
      if (ld !== 0) return ld;
      return (Number(b.views) || 0) - (Number(a.views) || 0);
    }
    if (mode === "newest") {
      const td = (Number(b.timestamp) || 0) - (Number(a.timestamp) || 0);
      if (td !== 0) return td;
      return (Number(b.views) || 0) - (Number(a.views) || 0);
    }
    const vd = (Number(b.views) || 0) - (Number(a.views) || 0);
    if (vd !== 0) return vd;
    const ld = (Number(b.likes) || 0) - (Number(a.likes) || 0);
    if (ld !== 0) return ld;
    return (Number(b.timestamp) || 0) - (Number(a.timestamp) || 0);
  });
});

function syncTextareaFromVisible() {
  const list = visibleSortedVideos.value;
  const selectedUrls = list.filter((v) => v.selected !== false && v.url).map((v) => v.url);
  extractedLinksText.value = selectedUrls.join("\n");
  setNavCount("links", list.length);
}

watch([visibleSortedVideos], () => {
  syncTextareaFromVisible();
});

const selectedVisibleCount = computed(
  () => visibleSortedVideos.value.filter((v) => v.selected !== false && v.url).length
);

const selectedLinksCount = computed(() => parseSocialUrlsFromText(extractedLinksText.value).length);

const allVisibleSelected = computed(
  () =>
    visibleSortedVideos.value.length > 0 &&
    selectedVisibleCount.value === visibleSortedVideos.value.length
);

watchEffect(() => {
  if (selectAllCheckboxRef.value) {
    const total = visibleSortedVideos.value.length;
    const sel = selectedVisibleCount.value;
    selectAllCheckboxRef.value.indeterminate = sel > 0 && sel < total;
  }
});

const platformStatLabel = computed(() => {
  const meta = channelScanMeta.value;
  if (!meta) return "Chưa quét";
  if (meta.platform === "tiktok") return `🎵 TikTok (${meta.handle || ""})`;
  if (meta.platform === "youtube") return `▶ YouTube (${meta.handle || ""})`;
  if (meta.platform === "facebook") return `📘 Facebook (${meta.handle || ""})`;
  if (meta.platform === "instagram") return `📸 Instagram (${meta.handle || ""})`;
  return meta.handle || "Kênh";
});

function rankClass(rank: number): string {
  if (rank === 1) return "rank-1";
  if (rank === 2) return "rank-2";
  if (rank === 3) return "rank-3";
  return "";
}

function rankLabel(rank: number): string {
  if (rank === 1) return "🥇 #1";
  if (rank === 2) return "🥈 #2";
  if (rank === 3) return "🥉 #3";
  return `#${rank}`;
}

function platformBadge(platform?: string): string {
  if (platform === "tiktok") return "🎵 TikTok";
  if (platform === "youtube") return "▶ YouTube";
  if (platform === "facebook") return "📘 Facebook";
  if (platform === "instagram") return "📸 Instagram";
  return "🎬 Video";
}

function formatViewsShort(v: ChannelVideoItem): string {
  const viewsNum = Number(v.views) || 0;
  return v.viewsFormatted || (viewsNum > 0 ? String(viewsNum) : "—");
}

function formatViewsExact(views?: number): string {
  const viewsNum = Number(views) || 0;
  return viewsNum > 0 ? `${viewsNum.toLocaleString("vi-VN")} lượt xem` : "Không hiện số view";
}

function toggleRowSelected(video: ChannelVideoItem, checked: boolean) {
  video.selected = checked;
  syncTextareaFromVisible();
}

function toggleSelectAll(checked: boolean) {
  for (const v of visibleSortedVideos.value) {
    v.selected = checked;
  }
  syncTextareaFromVisible();
}

function quickPick(mode: "5" | "10" | "20" | "all" | "none") {
  const visible = visibleSortedVideos.value;
  if (!visible.length) {
    pushToast("Hãy quét 1 kênh trước khi chọn Top video!", "error");
    return;
  }
  if (mode === "all") {
    visible.forEach((v) => {
      v.selected = true;
    });
  } else if (mode === "none") {
    visible.forEach((v) => {
      v.selected = false;
    });
  } else {
    const topN = Math.max(1, Number(mode) || 10);
    visible.forEach((v, idx) => {
      v.selected = idx < topN;
    });
    pushToast(`🏆 Đã chọn Top ${Math.min(topN, visible.length)} video viral cao view nhất!`, "success");
  }
  syncTextareaFromVisible();
}

async function pasteChannelUrl() {
  try {
    const clip = (await navigator.clipboard.readText())?.trim() || "";
    if (clip) {
      channelScanUrl.value = clip;
      pushToast("📋 Đã dán link kênh vào ô quét!", "success");
    }
  } catch {
    urlInputRef.value?.focus();
  }
}

async function openChannelOnChrome() {
  const rawUrl = channelScanUrl.value.trim() || "https://www.facebook.com/";
  openingChrome.value = true;
  try {
    const res = await request("/admin/video/open-channel-browser", {
      method: "POST",
      body: { url: rawUrl },
      silentError: true,
    });
    if (!res.ok) {
      pushToast(`❌ Không mở được Chrome: ${res.error || "Lỗi không xác định"}`, "error");
      return;
    }
    statusMode.value = "success";
    statusHtml.value =
      "🌐 Đã mở trang kênh trên Chrome của Tool! Nếu là Page Facebook có nhiều video cũ bị ẩn khi chưa đăng nhập, hãy đăng nhập Facebook 1 lần trên cửa sổ Chrome vừa mở rồi bấm lại <strong>🔥 Quét Link Viral Kênh</strong> để cuộn &amp; lấy sâu 50–200 video!";
    pushToast("🌐 Đã mở Chrome của Tool! Đăng nhập FB (nếu cần quét sâu) rồi bấm Quét lại.", "success");
  } finally {
    openingChrome.value = false;
  }
}

async function runFullChannelScan() {
  scanLimit.value = "all_channel";
  await runChannelScan({ fullChannel: true });
}

async function runChannelScan(opts: { fullChannel?: boolean } = {}) {
  if (channelScanning.value) return;
  const rawUrl = channelScanUrl.value.trim();
  if (!rawUrl) {
    pushToast("Vui lòng nhập hoặc dán link kênh TikTok, Facebook hoặc YouTube!", "error");
    urlInputRef.value?.focus();
    return;
  }

  localStorage.setItem("mtm_last_channel_scan_url", rawUrl);
  const rawLimitVal = String(scanLimit.value || "all_channel").trim();
  const isFullChannel =
    Boolean(opts.fullChannel) || rawLimitVal === "all_channel" || rawLimitVal === "full";
  const limit = isFullChannel ? "all_channel" : Number(rawLimitVal || 10000);

  channelScanning.value = true;
  scanningFullMode.value = isFullChannel;
  statusMode.value = "loading";
  statusHtml.value = isFullChannel
    ? `⏳ Đang quét &amp; tải <strong>TOÀN BỘ LINK VIDEO CỦA CẢ KÊNH</strong> từ <strong>${escapeHtml(
        rawUrl
      )}</strong> và sắp xếp lượt xem từ lớn nhất ➔ bé nhất...`
    : `⏳ Đang quét toàn bộ video viral từ kênh <strong>${escapeHtml(
        rawUrl
      )}</strong> và sắp xếp lượt xem từ lớn nhất ➔ bé nhất (có thể mất 5–30 giây tùy nền tảng)...`;

  try {
    const res = await request<ScanChannelResponse>("/admin/video/scan-channel", {
      method: "POST",
      body: {
        url: rawUrl,
        limit,
        fullChannel: isFullChannel,
        contentType: scanContentType.value,
        minViews: Number(minViewsFilter.value) || 0,
        sortBy: sortBy.value,
      },
      silentError: true,
    });

    if (!res.ok || !res.data) {
      const msg = res.error || "Không quét được kênh";
      statusMode.value = "error";
      statusHtml.value = `❌ Không quét được kênh: <strong>${escapeHtml(msg)}</strong>`;
      pushToast(`❌ Lỗi quét kênh: ${msg}`, "error");
      return;
    }

    const data = res.data;
    const videos: ChannelVideoItem[] = Array.isArray(data.videos)
      ? data.videos.map((v, i) => ({
          ...v,
          id: v.id || `vid_${i + 1}`,
          selected: true,
        }))
      : [];

    Object.keys(brokenThumbs).forEach((k) => delete brokenThumbs[k]);
    channelVideos.value = videos;
    channelScanMeta.value = {
      platform: data.platform || "",
      handle: data.handle || "",
      channelUrl: data.channelUrl || rawUrl,
      method: data.method || "",
      total: videos.length,
    };

    syncTextareaFromVisible();

    const topView = videos[0]?.viewsFormatted || "—";
    const platLabel = platformStatLabel.value;
    statusMode.value = "success";
    statusHtml.value = `✅ Đã quét xong <strong>${videos.length} video viral</strong> từ <strong>${escapeHtml(
      platLabel
    )}</strong> (sắp xếp Lớn ➔ Bé · Cao nhất: <strong>${escapeHtml(
      topView
    )} view</strong> · Nguồn: ${escapeHtml(
      data.method || "auto"
    )}). Bấm <strong>🔥 Đẩy sang mục Clone Video</strong> để chạy hàng loạt ngay!`;
    pushToast(
      `🔥 Đã xuất ${videos.length} link video viral từ ${platLabel} (sắp xếp từ lớn đến bé)!`,
      "success"
    );
  } finally {
    channelScanning.value = false;
    scanningFullMode.value = false;
  }
}

function pushLinksToClone(
  urls: string[],
  opts: { autoRun?: boolean; appendOverride?: boolean | null } = {}
) {
  const cleanUrls = urls.map((u) => String(u || "").trim()).filter(Boolean);
  if (!cleanUrls.length) {
    pushToast("Chưa có link video nào được chọn để đẩy sang mục Clone Video!", "error");
    return false;
  }

  const shouldAppend =
    opts.appendOverride !== null && opts.appendOverride !== undefined
      ? Boolean(opts.appendOverride)
      : appendToClone.value;

  const existingUrls = shouldAppend
    ? parseSocialUrlsFromText(localStorage.getItem("mtm_clone_urls_text") || "")
    : [];

  const seen = new Set<string>();
  const merged: string[] = [];
  for (const u of [...existingUrls, ...cleanUrls]) {
    const key = u.trim();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    merged.push(key);
  }

  localStorage.setItem("mtm_clone_urls_text", merged.join("\n"));
  localStorage.setItem("mtm_prompt_panel_mode", "clone");
  localStorage.setItem("mtm_hide_bulk_setup_drawer", "0");
  if (opts.autoRun) {
    localStorage.setItem("mtm_clone_autorun_pending", "1");
  }

  const batchMenu = dynamicMenus.value.find(
    (m) => resolveCanonicalViewKey(m.menu_code) === "batch"
  );
  if (batchMenu) {
    setActiveTab(batchMenu.menu_code);
  }

  pushToast(
    opts.autoRun
      ? `🚀 Đã đẩy ${cleanUrls.length} link video viral sang mục Clone Video (Tổng: ${merged.length} link) — bấm 🚀 Clone & Chạy để khởi chạy ngay!`
      : `🔥 Đã đẩy ${cleanUrls.length} link video viral (Lớn ➔ Bé) sang mục Clone Video (Tổng: ${merged.length} link)!`,
    "success"
  );
  return true;
}

function pushTextareaLinksToClone(autoRun: boolean) {
  const urls = parseSocialUrlsFromText(extractedLinksText.value);
  pushLinksToClone(urls, { autoRun });
}

async function copyAllChannelLinks() {
  const urls = parseSocialUrlsFromText(extractedLinksText.value);
  if (!urls.length) {
    pushToast("Chưa có link video nào để sao chép!", "error");
    return;
  }
  await window.megaToolApi.copyText(urls.join("\n"));
  pushToast(
    `📋 Đã sao chép ${urls.length} link video viral (sắp xếp từ lớn đến bé)!`,
    "success"
  );
}

function exportChannelLinksTxt() {
  const urls = parseSocialUrlsFromText(extractedLinksText.value);
  if (!urls.length) {
    pushToast("Chưa có link video nào để xuất file .TXT!", "error");
    return;
  }
  const platMapVi: Record<string, string> = {
    tiktok: "TikTok",
    facebook: "Facebook",
    youtube: "YouTube",
    instagram: "Instagram",
    shopee: "Shopee",
  };
  const platKey = String(channelScanMeta.value?.platform || "").toLowerCase();
  const platVi = platMapVi[platKey] || "Kênh Video";
  const handleSlug =
    sanitizeViFilenamePart(channelScanMeta.value?.handle || "Danh Sách", 32) || "Danh Sách";
  const filename = `01 - Danh Sách Link Video ${platVi} - ${handleSlug} (${urls.length} Link).txt`;

  const blob = new Blob([urls.join("\n") + "\n"], { type: "text/plain;charset=utf-8" });
  const blobUrl = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = blobUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(blobUrl), 3000);
  pushToast(`💾 Đã xuất ${urls.length} link video viral ra file [${filename}]!`, "success");
}

function clearChannelLinks() {
  channelVideos.value = [];
  channelScanMeta.value = null;
  extractedLinksText.value = "";
  setNavCount("links", 0);
  statusMode.value = "";
  statusHtml.value = "🧹 Đã xóa danh sách kết quả. Dán link kênh mới ở phía trên để quét tiếp!";
}

async function openExternalUrl(url: string) {
  if (!url) return;
  await window.megaToolApi.openExternal(url);
}
</script>
