<template>
  <div>
    <div class="grid-2">
      <div class="card">
        <div class="card-header">
          <div>
            <div class="card-title">Tải Link Video &amp; Clone Kịch bản</div>
            <div class="card-sub">Hỗ trợ TikTok, Douyin, YouTube Shorts, Instagram Reels, Shopee Video.</div>
          </div>
        </div>
        <div class="field">
          <label>Đường dẫn Video (URL)</label>
          <input type="url" v-model="videoUrl" placeholder="https://www.tiktok.com/..." />
        </div>
        <div class="row">
          <button class="btn btn-primary" :disabled="downloading" @click="downloadSource">
            {{ downloading ? "Đang tải..." : "⬇ Tải video gốc" }}
          </button>
          <button class="btn btn-success" :disabled="cloning" @click="cloneVideo">
            {{ cloning ? "Đang phân tích..." : "✦ Phân tích & Clone Prompt" }}
          </button>
        </div>
        <div v-if="cloneResult" style="margin-top: 12px">
          <div class="row" style="justify-content: space-between; margin-bottom: 6px">
            <strong>Kết quả Clone Prompt</strong>
            <button class="btn btn-sm" @click="copyResult">📋 Sao chép</button>
          </div>
          <textarea v-model="cloneResult" style="min-height: 150px"></textarea>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <div class="card-title">Quét Kênh &amp; Lấy Link Sản Phẩm</div>
            <div class="card-sub">Quét danh sách video từ URL kênh hoặc trích xuất ảnh/thông tin sản phẩm Shopee, TikTok Shop.</div>
          </div>
        </div>
        <div class="field">
          <label>Link kênh (TikTok / YouTube / Facebook)</label>
          <input type="url" v-model="channelUrl" placeholder="https://www.tiktok.com/@username" />
        </div>
        <div class="row" style="margin-bottom: 12px">
          <button class="btn btn-primary" :disabled="scanning" @click="scanChannel">
            {{ scanning ? "Đang quét kênh..." : "🔍 Quét video kênh" }}
          </button>
        </div>

        <div class="field">
          <label>Danh sách Link sản phẩm (mỗi dòng 1 link)</label>
          <textarea v-model="productLinksText" placeholder="Dán link Shopee / TikTok Shop..."></textarea>
        </div>
        <button class="btn" :disabled="fetchingProducts" @click="fetchProducts">
          {{ fetchingProducts ? "Đang lấy thông tin..." : "🛒 Lấy ảnh & dữ liệu sản phẩm" }}
        </button>
      </div>
    </div>

    <div class="card" v-if="scannedVideos.length">
      <div class="card-title" style="margin-bottom: 10px">Video đã quét ({{ scannedVideos.length }})</div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Tiêu đề</th>
              <th>Lượt xem</th>
              <th>Link</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(v, idx) in scannedVideos" :key="idx">
              <td>{{ idx + 1 }}</td>
              <td>{{ v.title || v.desc || "—" }}</td>
              <td>{{ v.views || v.playCount || "—" }}</td>
              <td>
                <button class="btn btn-sm" @click="videoUrl = v.url || ''">Chọn để Clone</button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from "vue";
import { useAppState } from "../composables/useAppState";
import { useStudioApi } from "../composables/useStudioApi";

const { request } = useStudioApi();
const { pushToast, setNavCount } = useAppState();

const videoUrl = ref("");
const channelUrl = ref("");
const productLinksText = ref("");
const downloading = ref(false);
const cloning = ref(false);
const scanning = ref(false);
const fetchingProducts = ref(false);
const cloneResult = ref("");
const scannedVideos = ref<Array<{ title?: string; desc?: string; views?: string | number; playCount?: number; url?: string }>>([]);

async function downloadSource() {
  if (!videoUrl.value.trim()) return;
  downloading.value = true;
  const res = await request("/admin/video/download-source", {
    method: "POST",
    body: { url: videoUrl.value.trim() },
  });
  downloading.value = false;
  if (res.ok) pushToast("Đã tải xong video gốc!", "success");
}

async function cloneVideo() {
  if (!videoUrl.value.trim()) return;
  cloning.value = true;
  const res = await request<{ prompt?: string; storyboard?: string; text?: string }>("/admin/ai/clone-video", {
    method: "POST",
    body: { url: videoUrl.value.trim() },
  });
  cloning.value = false;
  if (res.ok && res.data) {
    cloneResult.value = res.data.prompt || res.data.storyboard || res.data.text || JSON.stringify(res.data, null, 2);
    pushToast("Đã phân tích & tạo prompt Clone!", "success");
  }
}

async function scanChannel() {
  if (!channelUrl.value.trim()) return;
  scanning.value = true;
  const res = await request<{ videos?: typeof scannedVideos.value }>("/admin/video/scan-channel", {
    method: "POST",
    body: { url: channelUrl.value.trim(), limit: 30 },
  });
  scanning.value = false;
  if (res.ok && res.data) {
    scannedVideos.value = res.data.videos || [];
    setNavCount("links", scannedVideos.value.length);
    pushToast(`Đã quét được ${scannedVideos.value.length} video.`, "success");
  }
}

async function fetchProducts() {
  if (!productLinksText.value.trim()) return;
  fetchingProducts.value = true;
  const res = await request<{ items?: unknown[] }>("/admin/product/fetch-links", {
    method: "POST",
    body: { text: productLinksText.value },
  });
  fetchingProducts.value = false;
  if (res.ok) {
    pushToast(`Đã trích xuất dữ liệu sản phẩm thành công!`, "success");
  }
}

async function copyResult() {
  await window.megaToolApi.copyText(cloneResult.value);
  pushToast("Đã sao chép Prompt!", "success");
}
</script>
