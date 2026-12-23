<template>
  <div>
    <div class="card">
      <div class="card-header">
        <div>
          <div class="card-title">Cổng API Nội bộ (/v1/*) &amp; Cài đặt Hệ thống</div>
          <div class="card-sub">Cấu hình Gemini API Key, Muse API, trình duyệt Chrome và cổng API tương thích OpenAI trên 127.0.0.1.</div>
        </div>
        <div class="row">
          <button class="btn btn-sm" @click="loadSettings">↻ Tải lại</button>
          <button class="btn btn-primary" :disabled="saving" @click="saveSettings">
            {{ saving ? "Đang lưu..." : "💾 Lưu cài đặt" }}
          </button>
        </div>
      </div>

      <div class="grid-2">
        <div class="field">
          <label>Địa chỉ Local API (OpenAI-compatible)</label>
          <div class="row">
            <input type="text" :value="`${studioBaseUrl || 'http://127.0.0.1:18638'}/v1`" readonly />
            <button class="btn btn-sm" @click="copy(`${studioBaseUrl || 'http://127.0.0.1:18638'}/v1`)">Copy</button>
          </div>
        </div>

        <div class="field">
          <label>Local API Key</label>
          <div class="row">
            <input type="text" v-model="settings.apiKey" readonly />
            <button class="btn btn-sm" @click="rotateApiKey">↻ Đổi Key</button>
          </div>
        </div>

        <div class="field">
          <label>Gemini API Key (hỗ trợ nhiều key cách nhau bằng dấu phẩy hoặc xuống dòng)</label>
          <textarea v-model="settings.geminiApiKey" placeholder="AIza..."></textarea>
        </div>

        <div class="field">
          <label>Model Gemini mặc định</label>
          <input type="text" v-model="settings.geminiModel" placeholder="gemini-2.5-flash" />
        </div>

        <div class="field">
          <label>Đường dẫn Chrome / Chromium (để trống = tự phát hiện)</label>
          <input type="text" v-model="settings.chromePath" placeholder="C:\Program Files\Google\Chrome\Application\chrome.exe" />
        </div>

        <div class="field">
          <label>Số luồng đồng thời tối đa</label>
          <input type="number" v-model.number="settings.maxConcurrency" min="1" max="10" />
        </div>
      </div>

      <div class="row" style="margin-top: 8px">
        <button class="btn btn-sm" @click="testGemini">✓ Kiểm tra Gemini API</button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from "vue";
import { useAppState } from "../composables/useAppState";
import { useStudioApi } from "../composables/useStudioApi";

const { request } = useStudioApi();
const { pushToast, studioBaseUrl } = useAppState();

const saving = ref(false);
const settings = reactive({
  apiKey: "",
  geminiApiKey: "",
  geminiModel: "gemini-2.5-flash",
  chromePath: "",
  maxConcurrency: 2,
});

async function loadSettings() {
  const res = await request<Record<string, unknown>>("/admin/settings");
  if (res.ok && res.data) {
    Object.assign(settings, res.data);
  }
}

async function saveSettings() {
  saving.value = true;
  const res = await request("/admin/settings", {
    method: "POST",
    body: { ...settings },
  });
  saving.value = false;
  if (res.ok) pushToast("Đã lưu cài đặt hệ thống!", "success");
}

async function rotateApiKey() {
  const res = await request<{ apiKey?: string }>("/admin/apikey/rotate", { method: "POST", body: {} });
  if (res.ok && res.data?.apiKey) {
    settings.apiKey = res.data.apiKey;
    pushToast("Đã tạo Local API Key mới.", "success");
  }
}

async function testGemini() {
  const res = await request("/admin/ai/test-gemini", {
    method: "POST",
    body: { apiKey: settings.geminiApiKey, model: settings.geminiModel },
  });
  if (res.ok) pushToast("Kết nối Gemini API thành công!", "success");
}

async function copy(val: string) {
  await window.megaToolApi.copyText(val);
  pushToast("Đã sao chép!", "success");
}

onMounted(loadSettings);
</script>
