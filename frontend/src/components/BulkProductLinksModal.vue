<template>
  <div v-if="open" class="modal-backdrop" @click.self="$emit('close')">
    <div class="modal-box" style="max-width: 730px; width: 95vw">
      <div class="muse-reset-modal-header">
        <div class="muse-reset-header-left">
          <span class="muse-reset-header-badge">🔗</span>
          <div>
            <div class="muse-reset-header-title">
              DÁN HÀNG LOẠT LINK SẢN PHẨM ➔ TỰ ĐỘNG LẤY ẢNH SẢN PHẨM ĐỂ TẠO
            </div>
            <div class="muse-reset-header-sub">{{ targetHint }}</div>
          </div>
        </div>
        <button class="btn btn-sm" type="button" @click="$emit('close')">✕ Đóng</button>
      </div>

      <div class="col" style="gap: 10px">
        <div class="row" style="justify-content: space-between">
          <div class="row" style="gap: 6px">
            <span class="bulk-panel-badge">🔗 {{ parsedUrls.length }} link SP</span>
            <span class="bulk-panel-badge">🌐 Shopee · TikTok · Lazada · Tiki · Web</span>
          </div>
          <div class="row" style="gap: 6px">
            <select
              v-model.number="maxImagesPerProduct"
              style="width: 196px; padding: 4px 7px; font-size: 11.5px; font-weight: 700"
            >
              <option :value="1">📸 Lấy 1 ảnh chính / 1 Link SP</option>
              <option :value="2">📸 Lấy 2 ảnh góc chụp / 1 Link SP</option>
              <option :value="3">📸 Lấy 3 ảnh chi tiết / 1 Link SP</option>
            </select>
            <button type="button" class="btn btn-soft btn-sm" @click="pasteLinks">📋 Dán</button>
            <button type="button" class="btn btn-soft btn-sm" @click="txtInputRef?.click()">
              📄 Upload .TXT
            </button>
            <button type="button" class="btn btn-danger btn-sm" @click="clearLinks">🧹 Xóa</button>
            <input
              ref="txtInputRef"
              type="file"
              accept=".txt,.csv,text/plain"
              style="display: none"
              @change="onImportTxt"
            />
          </div>
        </div>

        <textarea
          v-model="linksText"
          rows="8"
          spellcheck="false"
          style="font-family: Consolas, 'Courier New', monospace; font-size: 12px; line-height: 1.48"
          placeholder="Dán hàng loạt link sản phẩm vào đây (Mỗi dòng = 1 link sản phẩm = 1 Sản phẩm):&#10;https://shopee.vn/Binh-Giu-Nhiet-Inox-304-500ml-i.112233.445566&#10;https://www.lazada.vn/products/noi-chien-khong-dau-6l-i123456.html"
          @keydown.ctrl.enter.prevent="importLinks(false)"
          @keydown.meta.enter.prevent="importLinks(false)"
        />

        <!-- Status / Audit box -->
        <div
          v-if="statusMessage || failedGroups.length > 0"
          class="muse-reset-status-box"
          :class="{ 'is-error': failedGroups.length > 0 && validGroups.length === 0 }"
          style="margin-bottom: 0"
        >
          <div v-if="failedGroups.length === 0">{{ statusMessage }}</div>
          <template v-else>
            <div class="row" style="justify-content: space-between; margin-bottom: 6px">
              <strong>
                📊 Kiểm tra đủ {{ totalChecked }} Link: ✅ Thành công {{ validGroups.length }}/{{ totalChecked }} ·
                ❌ Lỗi {{ failedGroups.length }}/{{ totalChecked }} link
              </strong>
              <button type="button" class="btn btn-soft btn-xs" @click="keepFailedOnly">
                🔄 Giữ lại {{ failedGroups.length }} link lỗi để thử lại
              </button>
            </div>
            <div style="max-height: 140px; overflow-y: auto; display: flex; flex-direction: column; gap: 4px">
              <div v-for="f in failedGroups" :key="f.index" style="font-size: 11px">
                <strong>#{{ f.index }} [{{ f.platformLabel }}]</strong> {{ f.sourceUrl.slice(0, 90) }}
                <div style="color: var(--danger)">↳ ❌ {{ f.error }}</div>
              </div>
            </div>
          </template>
        </div>

        <!-- Preview Thumbs -->
        <div
          v-if="previewThumbs.length > 0"
          class="row"
          style="max-height: 92px; overflow-y: auto; gap: 6px"
        >
          <span v-for="(im, idx) in previewThumbs" :key="idx" class="product-chip" :title="im.name">
            <img :src="im.dataUrl" alt="" />
            <span>{{ im.name.slice(0, 18) }}</span>
          </span>
        </div>

        <div class="row" style="justify-content: space-between">
          <span style="font-size: 11.5px; color: var(--text-muted)">
            💡 Giữ nguyên Prompt đang chọn của bạn — Tool tự lấy Ảnh Sản Phẩm từ từng link gắn vào!
          </span>
          <div class="row">
            <button
              type="button"
              class="btn btn-soft"
              style="font-weight: 800"
              :disabled="loading"
              @click="importLinks(false)"
            >
              {{ loading ? `⏳ Đang lấy ảnh ${parsedUrls.length} link SP...` : primaryBtnText }}
            </button>
            <button
              v-if="showRunBtn"
              type="button"
              class="btn btn-primary"
              style="font-weight: 800"
              :disabled="loading"
              @click="importLinks(true)"
            >
              🚀 Lấy Ảnh SP &amp; Chạy Ngay
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useAppState } from "../composables/useAppState";
import { useStudioApi } from "../composables/useStudioApi";
import {
  parseUrlsFromText,
  readTextFile,
  uid,
  type ImageRefItem,
  type ProductLinkGroup,
} from "../types/batch";

const props = defineProps<{
  open: boolean;
  target: string; // "bulk" | "clone" | rowId
  targetLabel?: string;
}>();

const emit = defineEmits<{
  (e: "close"): void;
  (e: "imported", payload: { target: string; groups: ProductLinkGroup[]; runImmediately: boolean }): void;
}>();

const STORAGE_KEY = "mtm_product_links_text";
const { request } = useStudioApi();
const { pushToast } = useAppState();

const linksText = ref(localStorage.getItem(STORAGE_KEY) || "");
const maxImagesPerProduct = ref(1);
const loading = ref(false);
const statusMessage = ref("");
const validGroups = ref<ProductLinkGroup[]>([]);
const failedGroups = ref<ProductLinkGroup[]>([]);
const totalChecked = ref(0);
const txtInputRef = ref<HTMLInputElement | null>(null);

const parsedUrls = computed(() => parseUrlsFromText(linksText.value));
const previewThumbs = computed(() =>
  validGroups.value.flatMap((g) => g.prodImgs).slice(0, 18)
);

const showRunBtn = computed(() => props.target === "bulk" || props.target === "image_studio");

const targetHint = computed(() => {
  if (props.target === "clone") {
    return "Tự động lấy Ảnh Sản Phẩm từ danh sách link để gắn vào mục Sản phẩm tham chiếu Clone Video";
  }
  if (props.target === "image_studio") {
    return "Dán hàng loạt link sản phẩm (Shopee, TikTok Shop, Lazada, Tiki, Amazon, Website...) — Tool tự lấy Ảnh Sản Phẩm & tạo Luồng Ảnh AI 2K/4K!";
  }
  if (props.target && props.target !== "bulk") {
    return `Tự động lấy Ảnh Sản Phẩm từ link để gắn trực tiếp vào [${props.targetLabel || "Luồng đang chọn"}]`;
  }
  return "Thay vì bỏ file ảnh thủ công: Dán hàng loạt link sản phẩm (Shopee, TikTok Shop, Lazada, Tiki, Amazon, Website...) — Tool tự lấy Ảnh Sản Phẩm gắn vào từng Luồng & giữ nguyên Prompt đang chọn!";
});

const primaryBtnText = computed(() => {
  if (props.target === "clone") return "📦 Lấy Ảnh SP & Gắn Vào Clone";
  if (props.target === "image_studio") return "📦 Lấy Ảnh SP & Tạo Luồng Ảnh (Chờ Chạy)";
  if (props.target && props.target !== "bulk") return "📦 Lấy Ảnh SP & Gắn Vào Dòng Này";
  return "📦 Lấy Ảnh SP & Gắn Vào (Chờ Chạy)";
});

watch(linksText, (val) => {
  try {
    localStorage.setItem(STORAGE_KEY, val);
  } catch {
    // ignore
  }
});

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      statusMessage.value = "";
      validGroups.value = [];
      failedGroups.value = [];
      totalChecked.value = 0;
    }
  }
);

async function pasteLinks() {
  try {
    const txt = await navigator.clipboard.readText();
    if (txt) {
      linksText.value = linksText.value.trim() ? `${linksText.value.trim()}\n${txt.trim()}` : txt.trim();
      pushToast("📋 Đã dán danh sách link sản phẩm!", "info");
    }
  } catch {
    pushToast("Không thể đọc clipboard, hãy bấm Ctrl+V trực tiếp vào ô nhập.", "error");
  }
}

async function onImportTxt(evt: Event) {
  const input = evt.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;
  try {
    const txt = await readTextFile(file);
    linksText.value = txt.trim();
    pushToast(`📄 Đã tải ${parsedUrls.value.length} link sản phẩm từ ${file.name}!`, "success");
  } catch (err) {
    pushToast(err instanceof Error ? err.message : "Lỗi đọc file .TXT", "error");
  }
}

function clearLinks() {
  linksText.value = "";
  statusMessage.value = "";
  validGroups.value = [];
  failedGroups.value = [];
}

function keepFailedOnly() {
  linksText.value = failedGroups.value.map((f) => f.sourceUrl).filter(Boolean).join("\n");
  pushToast(`🔄 Đã lọc giữ lại ${failedGroups.value.length} link lỗi để kiểm tra/thử lại.`, "info");
}

async function importLinks(runImmediately: boolean) {
  if (loading.value) return;
  if (!parsedUrls.value.length) {
    pushToast("🔗 Vui lòng dán ít nhất 1 đường link sản phẩm!", "error");
    return;
  }

  loading.value = true;
  statusMessage.value = `⏳ Đang lấy ảnh sản phẩm từ ${parsedUrls.value.length} đường link...`;
  validGroups.value = [];
  failedGroups.value = [];
  totalChecked.value = 0;

  try {
    const res = await request<{
      products?: Array<{
        inputIndex?: number;
        lineNumber?: number;
        ok?: boolean;
        error?: string;
        warning?: string;
        title?: string;
        finalUrl?: string;
        sourceUrl?: string;
        platformLabel?: string;
        images?: Array<{ name?: string; mime?: string; b64?: string; sourceUrl?: string }>;
      }>;
    }>("/admin/product/fetch-links", {
      method: "POST",
      body: {
        urls: linksText.value.trim(),
        maxImagesPerProduct: maxImagesPerProduct.value,
      },
    });

    if (!res.ok || !res.data?.products?.length) {
      throw new Error(res.error || "Không đọc được sản phẩm nào từ danh sách link đã nhập.");
    }

    const allGroups: ProductLinkGroup[] = res.data.products.map((prod, i) => {
      const itemIdx = prod.inputIndex || i + 1;
      const prodImgs: ImageRefItem[] = (Array.isArray(prod.images) ? prod.images : [])
        .filter((im) => im && im.b64)
        .map((im, imIdx) => {
          const mime = im.mime || "image/jpeg";
          return {
            id: uid(`plink_${itemIdx}_${imIdx}`),
            name: im.name || `${prod.title || `San_pham_${itemIdx}`}.jpg`,
            mime,
            b64: im.b64 || "",
            dataUrl: `data:${mime};base64,${im.b64 || ""}`,
            sourceUrl: im.sourceUrl || "",
            role: "product",
          };
        });
      const ok = Boolean(prod.ok !== false && prodImgs.length > 0);
      return {
        index: itemIdx,
        lineNumber: prod.lineNumber || itemIdx,
        ok,
        error: ok
          ? ""
          : prod.error || prod.warning || "Không lấy được ảnh sản phẩm hợp lệ từ đường link này.",
        title: prod.title || `Sản phẩm #${itemIdx}`,
        linkUrl: prod.finalUrl || prod.sourceUrl || "",
        sourceUrl: prod.sourceUrl || prod.finalUrl || "",
        platformLabel: prod.platformLabel || "SP",
        prodImgs,
      };
    });

    totalChecked.value = allGroups.length;
    validGroups.value = allGroups.filter((g) => g.ok && g.prodImgs.length > 0);
    failedGroups.value = allGroups.filter((g) => !g.ok || g.prodImgs.length === 0);

    if (validGroups.value.length > 0) {
      statusMessage.value = `✅ Hoàn tất đủ ${validGroups.value.length}/${allGroups.length} Link Sản Phẩm! Toàn bộ ảnh sản phẩm đã được gắn vào đúng thứ tự.`;
      emit("imported", {
        target: props.target,
        groups: validGroups.value,
        runImmediately,
      });
      if (failedGroups.value.length === 0) {
        emit("close");
      }
    } else {
      statusMessage.value = "❌ Không lấy được ảnh sản phẩm nào từ các link vừa nhập.";
    }
  } catch (err) {
    statusMessage.value = `❌ ${err instanceof Error ? err.message : String(err)}`;
  } finally {
    loading.value = false;
  }
}
</script>
