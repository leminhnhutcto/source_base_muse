<template>
  <div v-if="open" class="modal-backdrop" @click.self="$emit('close')">
    <div class="modal-box" style="max-width: 680px">
      <div class="tt-modal-header">
        <div style="display: flex; align-items: center; gap: 8px">
          <span style="font-size: 18px">🔑</span>
          <strong>Đăng Nhập Ních TikTok Bằng Token (1 Ních Hoặc Hàng Loạt)</strong>
        </div>
        <button type="button" class="btn btn-sm" @click="$emit('close')">✕ Đóng</button>
      </div>

      <div class="tt-modal-body">
        <div
          style="
            padding: 9px 12px;
            border-radius: 9px;
            background: rgba(16, 185, 129, 0.12);
            border: 1px solid rgba(16, 185, 129, 0.35);
            font-size: 12px;
            line-height: 1.5;
          "
        >
          💡 <strong>Hỗ trợ mọi định dạng Token TikTok</strong> (Mỗi dòng = 1 ních):<br />
          • Chỉ dán mã Token: <code>eb94a1c2d3e4f5061728394a5b6c7d8e</code><br />
          • Kèm @handle &amp; Proxy: <code>@id_kenh | eb94a1c2d3e4f5061728394a5b6c7d8e | ip:port:user:pass</code><br />
          • Hoặc chuỗi <code>sessionid=...; sid_tt=...</code> / JSON Cookie.
        </div>

        <div class="grid-2" style="gap: 10px">
          <div>
            <label class="field-label" style="display: block; font-size: 11.5px; font-weight: 700; color: var(--text-muted); margin-bottom: 4px">
              @Handle hoặc Tên kênh (Tùy chọn cho 1 ních)
            </label>
            <input
              v-model="localHandle"
              type="text"
              placeholder="Để trống Tool tự nhận diện @id_kenh từ Token"
            />
          </div>
          <div>
            <label class="field-label" style="display: block; font-size: 11.5px; font-weight: 700; color: var(--text-muted); margin-bottom: 4px">
              Proxy mặc định gắn kèm (Tùy chọn)
            </label>
            <input
              v-model="localProxy"
              type="text"
              placeholder="ip:port:user:pass hoặc socks5://..."
            />
          </div>
        </div>

        <div>
          <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 4px">
            <label style="font-size: 11.5px; font-weight: 700; color: var(--text-muted)">
              🔑 Mã Token TikTok (1 dòng hoặc nhiều dòng hàng loạt)
            </label>
            <button type="button" class="btn btn-sm" @click="pasteToken">📋 Dán Token</button>
          </div>
          <textarea
            ref="textareaRef"
            v-model="localTokens"
            rows="5"
            spellcheck="false"
            class="mono"
            style="font-size: 12px"
            placeholder="Dán mã Token TikTok vào đây..."
          ></textarea>
        </div>

        <div style="display: flex; justify-content: flex-end; gap: 8px">
          <button type="button" class="btn" @click="$emit('close')">Hủy</button>
          <button
            type="button"
            class="btn btn-primary"
            style="font-weight: 800; padding: 0 18px"
            :disabled="submitting"
            @click="handleSubmit"
          >
            {{ submitting ? "⏳ Đang xử lý..." : "🔑 Đăng Nhập Token & Đồng Bộ Kênh Ngay" }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { nextTick, ref, watch } from "vue";

const props = defineProps<{
  open: boolean;
  targetAccountId?: string;
  initialHandle?: string;
  initialProxy?: string;
  submitting?: boolean;
}>();

const emit = defineEmits<{
  (e: "close"): void;
  (
    e: "submit",
    payload: {
      targetAccountId: string;
      handle: string;
      proxy: string;
      tokensText: string;
    }
  ): void;
}>();

const localHandle = ref("");
const localProxy = ref("");
const localTokens = ref("");
const textareaRef = ref<HTMLTextAreaElement | null>(null);

watch(
  () => props.open,
  async (val) => {
    if (val) {
      localHandle.value = props.initialHandle || "";
      localProxy.value = props.initialProxy || "";
      localTokens.value = "";
      await nextTick();
      textareaRef.value?.focus();
    }
  }
);

async function pasteToken() {
  try {
    const clip = await navigator.clipboard.readText();
    if (clip?.trim()) {
      const cur = localTokens.value.trim();
      localTokens.value = cur ? `${cur}\n${clip.trim()}` : clip.trim();
    }
  } catch {
    textareaRef.value?.focus();
  }
}

function handleSubmit() {
  emit("submit", {
    targetAccountId: (props.targetAccountId || "").trim(),
    handle: localHandle.value.trim(),
    proxy: localProxy.value.trim(),
    tokensText: localTokens.value.trim(),
  });
}
</script>
