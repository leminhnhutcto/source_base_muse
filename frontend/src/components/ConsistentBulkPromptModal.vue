<template>
  <div v-if="open" class="modal-backdrop" @click.self="$emit('close')">
    <div class="modal-box" style="max-width: 740px; width: 95vw">
      <div class="row" style="justify-content: space-between; margin-bottom: 10px">
        <div class="row" style="gap: 10px">
          <span style="font-size: 20px">🎬</span>
          <div>
            <div style="font-weight: 800; font-size: 13.5px">
              NHẬP PROMPT VIDEO ĐỒNG NHẤT CHUẨN FORMAT TOOL ➔ TỰ ĐỘNG TÁCH VÀO TỪNG Ô
            </div>
            <div style="font-size: 11.2px; color: var(--text-muted)">
              Format chuẩn: <code>[CHARACTERS Description] ... [END CHARACTERS Description]</code> +
              <code>SCENE 1..N</code> (gồm <code>Nhân vật</code> · <code>Giọng</code> · <code>Bối cảnh</code> ·
              <code>Lời thoại</code> · <code>Khóa mạch nối</code> · <code>Prompt</code>)
            </div>
          </div>
        </div>
        <button class="btn btn-sm" type="button" @click="$emit('close')">✕ Đóng</button>
      </div>

      <div class="col" style="gap: 10px">
        <div class="row" style="justify-content: space-between; flex-wrap: wrap; gap: 8px">
          <label style="font-size: 11.8px; font-weight: 700; margin: 0">
            📋 Dán kịch bản chuẩn <code>[CHARACTERS Description]</code> + <code>SCENE 1..N</code> (hoặc Upload .TXT):
          </label>
          <div class="row" style="gap: 6px; flex-wrap: wrap">
            <button
              type="button"
              class="btn btn-soft btn-sm"
              style="font-weight: 800"
              title="Chèn khung mẫu chuẩn Format Tool gồm Hồ sơ Nhân vật + SCENE 1..4"
              @click="insertStandardTemplate"
            >
              📝 Chèn Mẫu Chuẩn
            </button>
            <button
              type="button"
              class="btn btn-soft btn-sm"
              style="font-weight: 800"
              title="Nạp toàn bộ các Ô hiện tại ra khung kịch bản chuẩn để xem hoặc chỉnh sửa đồng loạt"
              @click="loadCurrentCards"
            >
              📤 Nạp Từ Các Ô
            </button>
            <button
              type="button"
              class="btn btn-soft btn-sm"
              style="font-weight: 800"
              title="Chọn file .TXT từ máy tính để nạp kịch bản vào khung bên dưới"
              @click="txtInputRef?.click()"
            >
              📄 Upload file .TXT
            </button>
            <select v-model="splitMode" style="width: 230px; height: 28px; font-size: 11.5px; padding: 2px 8px">
              <option value="auto">✨ Chuẩn [CHARACTERS] + SCENE 1..N</option>
              <option value="blank_line">📄 Tách theo đoạn cách dòng trống</option>
              <option value="each_line">📝 Mỗi dòng = 1 Ô Video riêng</option>
            </select>
          </div>
        </div>

        <input
          ref="txtInputRef"
          type="file"
          accept=".txt,text/plain"
          style="display: none"
          @change="onTxtFileSelected"
        />

        <textarea
          ref="textareaRef"
          v-model="rawText"
          rows="12"
          spellcheck="false"
          style="font-family: Consolas, monospace; font-size: 12px; line-height: 1.48; min-height: 240px"
          placeholder="[CHARACTERS Description]
- NV1 (Minh): Nam 26 tuổi, áo khoác nâu rêu | Tính cách: điềm tĩnh, quyết đoán | Giọng nói: Nam miền Bắc · trầm ấm
- NV2 (Linh): Nữ 24 tuổi, áo len kem, khăn choàng xanh | Tính cách: thông minh, ấm áp | Giọng nói: Nữ miền Bắc · trong trẻo
[END CHARACTERS Description]

SCENE 1: Phát hiện bản đồ cổ
Nhân vật: NV1 (Minh), NV2 (Linh)
Giọng: Nam miền Bắc
Bối cảnh: Thư viện gỗ cổ ánh nắng chiều xuyên qua cửa sổ
Lời thoại: &quot;Linh nhìn này, ký hiệu trên tấm bản đồ vừa phát sáng!&quot;
Khóa mạch nối: Mở đầu toàn cảnh bàn gỗ -> Cuối cảnh dừng tại khoảnh khắc Minh đặt tay lên la bàn phát sáng xanh
0-5s: Máy quay đẩy nhẹ vào bàn gỗ nơi Minh mở tấm bản đồ cổ trước mặt Linh.
5-10s: Minh đặt tay lên chiếc la bàn đồng phát sáng xanh ngọc, Linh nghiêng người nhìn chăm chú."
        />

        <div class="row" style="justify-content: space-between; flex-wrap: wrap; gap: 8px">
          <label class="row" style="gap: 6px; font-size: 11.8px; font-weight: 700; cursor: pointer">
            <input type="checkbox" v-model="appendMode" />
            <span>➕ Nối thêm vào cuối các Ô đang có (Bỏ tích = Thay bộ Ô mới)</span>
          </label>

          <div class="row" style="gap: 8px">
            <button type="button" class="btn btn-soft" @click="doImport(false)">
              📥 Tách Vào Các Ô
            </button>
            <button
              type="button"
              class="btn btn-primary"
              style="font-weight: 800"
              @click="doImport(true)"
            >
              🚀 Tách Vào Ô &amp; Chạy Ngay
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { nextTick, ref, watch } from "vue";
import { useAppState } from "../composables/useAppState";
import { readTextFile } from "../types/batch";

const props = defineProps<{
  open: boolean;
  initialText?: string;
  sampleTemplate: string;
  currentStructuredText: string;
}>();

const emit = defineEmits<{
  (e: "close"): void;
  (
    e: "import",
    payload: {
      rawText: string;
      splitMode: "auto" | "blank_line" | "each_line";
      append: boolean;
      autoRun: boolean;
    }
  ): void;
}>();

const { pushToast } = useAppState();
const rawText = ref("");
const splitMode = ref<"auto" | "blank_line" | "each_line">("auto");
const appendMode = ref(false);
const textareaRef = ref<HTMLTextAreaElement | null>(null);
const txtInputRef = ref<HTMLInputElement | null>(null);

watch(
  () => props.open,
  async (isOpen) => {
    if (isOpen) {
      if (props.initialText) {
        rawText.value = props.initialText;
      } else if (!rawText.value.trim()) {
        rawText.value = props.currentStructuredText || "";
      }
      await nextTick();
      textareaRef.value?.focus();
    }
  }
);

function insertStandardTemplate() {
  rawText.value = props.sampleTemplate;
  splitMode.value = "auto";
  pushToast(
    "📝 Đã chèn mẫu chuẩn Format Tool (Hồ sơ Nhân vật + SCENE 1..4 gồm Nhân vật · Giọng · Thoại · Bối cảnh · Mạch nối)!",
    "info"
  );
  nextTick(() => textareaRef.value?.focus());
}

function loadCurrentCards() {
  rawText.value = props.currentStructuredText;
  splitMode.value = "auto";
  pushToast("📤 Đã nạp các SCENE hiện tại ra khung chuẩn Format Tool!", "info");
  nextTick(() => textareaRef.value?.focus());
}

async function onTxtFileSelected(e: Event) {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;
  try {
    const txt = (await readTextFile(file)).trim();
    if (!txt) {
      pushToast("File .TXT đang trống, vui lòng chọn file có nội dung kịch bản Prompt!", "error");
      return;
    }
    rawText.value = txt;
    pushToast(
      `📄 Đã nạp nội dung kịch bản từ file [${file.name}]! Bấm [📥 Tách Vào Các Ô] để áp dụng.`,
      "success"
    );
  } catch (err) {
    pushToast(
      `❌ Không đọc được file .TXT: ${err instanceof Error ? err.message : "Lỗi"}`,
      "error"
    );
  }
}

function doImport(autoRun: boolean) {
  if (!rawText.value.trim()) {
    pushToast("Vui lòng dán nội dung Prompt kịch bản vào ô!", "error");
    return;
  }
  emit("import", {
    rawText: rawText.value.trim(),
    splitMode: splitMode.value,
    append: appendMode.value,
    autoRun,
  });
}
</script>
