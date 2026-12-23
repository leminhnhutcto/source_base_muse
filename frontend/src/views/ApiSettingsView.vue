<template>
  <section class="api-view">
    <!-- Topbar -->
    <div class="api-topbar">
      <div class="api-topbar-left">
        <div class="api-view-title">
          <span>⚙</span>
          <span>Cổng chuẩn OpenAI API (/v1) &amp; Cấu hình Hệ thống</span>
        </div>
        <div class="api-status-pills">
          <span class="api-pill" :class="chromeStatusClass">
            <span class="api-pill-dot"></span>
            {{ chromeStatusText }}
          </span>
          <span v-if="activeTasks > 0" class="api-pill api-pill-accent">
            ⚡ {{ activeTasks }} luồng đang chạy
          </span>
        </div>
      </div>

      <div class="api-topbar-actions">
        <!-- Native Electron Zoom Controls -->
        <div class="zoom-pill" title="Thu phóng toàn bộ giao diện Mega Tool Muse">
          <span class="zoom-pill-label">🔍 Thu phóng</span>
          <div class="zoom-controls">
            <button
              type="button"
              class="zoom-btn"
              title="Thu nhỏ giao diện (Ctrl -)"
              @click="adjustZoom(-5)"
            >
              −
            </button>
            <button
              type="button"
              class="zoom-val"
              title="Bấm để đặt lại 100% (Ctrl 0)"
              @click="applyZoom(100)"
            >
              {{ zoomPercent }}%
            </button>
            <button
              type="button"
              class="zoom-btn"
              title="Phóng to giao diện (Ctrl +)"
              @click="adjustZoom(5)"
            >
              ＋
            </button>
          </div>
        </div>

        <button
          type="button"
          class="btn btn-soft"
          :disabled="loadingStatus"
          @click="loadStatus"
        >
          {{ loadingStatus ? "⏳ Đang tải..." : "↻ Tải lại" }}
        </button>

        <button
          type="button"
          class="btn btn-primary"
          :disabled="savingSettings"
          @click="saveAllSettings"
        >
          {{ savingSettings ? "⏳ Đang lưu..." : "💾 Lưu cấu hình hệ thống" }}
        </button>
      </div>
    </div>

    <!-- Top 2-Column Grid -->
    <div class="grid-2">
      <!-- Card 1: OpenAI-Compatible API Gateway -->
      <div class="card">
        <div class="card-title-row">
          <span class="card-title">🔑 Thông tin kết nối OpenAI-Compatible API</span>
          <button
            type="button"
            class="btn btn-soft btn-sm"
            title="Mở thư mục lưu Media đầu ra"
            @click="openMediaFolder"
          >
            📂 Thư mục Media
          </button>
        </div>

        <div class="api-col-stack">
          <div>
            <label class="field-label">
              OpenAI Base URL (Dùng cho Cursor, Codex, NextChat, OpenWebUI, n8n...)
            </label>
            <div class="input-row">
              <input
                type="text"
                :value="baseUrlV1"
                class="input mono"
                readonly
              />
              <button
                type="button"
                class="btn btn-soft"
                @click="copyText(baseUrlV1, 'Đã sao chép OpenAI Base URL!')"
              >
                📋 Sao chép
              </button>
            </div>
          </div>

          <div>
            <label class="field-label">API Key bảo mật</label>
            <div class="input-row">
              <input
                type="text"
                :value="apiKey"
                class="input mono"
                readonly
              />
              <button
                type="button"
                class="btn btn-soft"
                @click="copyText(apiKey, 'Đã sao chép API Key!')"
              >
                📋 Sao chép
              </button>
              <button
                type="button"
                class="btn btn-warn"
                :disabled="rotatingKey"
                @click="rotateApiKey"
              >
                {{ rotatingKey ? "⏳ Đang đổi..." : "🔄 Đổi Key mới" }}
              </button>
            </div>
          </div>

          <div>
            <label class="field-label">Danh sách Model hỗ trợ (Bấm để sao chép tên Model)</label>
            <div class="model-badge-list">
              <button
                v-for="m in supportedModels"
                :key="m.id"
                type="button"
                class="badge model-badge-btn"
                :class="m.primary ? 'badge-ok' : 'badge-idle'"
                :title="`Sao chép model: ${m.id}`"
                @click="copyText(m.id, `Đã sao chép model: ${m.id}`)"
              >
                {{ m.label }}
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- Card 2: Performance, Gemini API & Keepalive -->
      <div class="card">
        <div class="card-title-row">
          <span class="card-title">⚡ Tinh chỉnh Hiệu năng, Gemini API &amp; Bảo hoạt</span>
        </div>

        <div class="form-row">
          <div>
            <label class="field-label">Số luồng chạy tối đa</label>
            <input
              v-model.number="form.maxConcurrency"
              type="number"
              class="input"
              min="1"
              max="16"
            />
          </div>
          <div>
            <label class="field-label">Chu kỳ làm mới phiên (Phút)</label>
            <input
              v-model.number="form.keepaliveIntervalMinutes"
              type="number"
              class="input"
              min="15"
              max="1440"
            />
          </div>
        </div>

        <div class="form-row">
          <div>
            <label class="field-label">Timeout Chat / Ảnh (Giây)</label>
            <input
              v-model.number="form.genTimeout"
              type="number"
              class="input"
              min="30"
              max="600"
            />
          </div>
          <div>
            <label class="field-label">Timeout Tạo Video (Giây)</label>
            <input
              v-model.number="form.videoTimeout"
              type="number"
              class="input"
              min="60"
              max="7200"
            />
          </div>
        </div>

        <div class="form-row">
          <div>
            <label class="field-label">🌐 Ngôn ngữ giao diện Tool (UI Language)</label>
            <select v-model="uiLanguage" class="select" @change="onLanguageChange">
              <option value="vi">🇻🇳 Tiếng Việt (Mặc định)</option>
              <option value="en">🇺🇸 English (Tiếng Anh)</option>
            </select>
          </div>
          <div>
            <label class="field-label">Google Gemini API Key (Dùng tạo kịch bản AI)</label>
            <div class="input-row-sm">
              <input
                v-model="form.geminiApiKey"
                type="password"
                class="input"
                placeholder="Dán mã AIzaSy... từ Google AI Studio"
                @input="geminiKeyDirty = true"
              />
              <button
                type="button"
                class="btn btn-soft btn-sm nowrap"
                :disabled="testingGemini"
                @click="testAndSaveGeminiKey"
              >
                {{ testingGemini ? "⏳ Đang kiểm tra..." : "🧪 Lưu & Test Key" }}
              </button>
            </div>
          </div>
        </div>

        <div class="form-row-single">
          <div class="label-action-row">
            <label class="field-label" style="margin-bottom: 0">
              ✨ Model Google Gemini API (Cập nhật mới nhất)
            </label>
            <button
              type="button"
              class="btn btn-soft btn-xs"
              :disabled="refreshingGeminiModels"
              title="Quét danh sách Model mới nhất từ Google AI Studio"
              @click="refreshGeminiModels"
            >
              {{ refreshingGeminiModels ? "⏳ Đang quét Model..." : "🔄 Cập nhật Model mới nhất" }}
            </button>
          </div>
          <select
            v-model="form.geminiModel"
            class="select"
            @change="onGeminiModelChange"
          >
            <option
              v-for="m in geminiModels"
              :key="m.id"
              :value="m.id"
            >
              {{ m.label }}
            </option>
          </select>
        </div>
      </div>
    </div>

    <!-- Card 3: Muse.ai API Integration -->
    <div id="settingsMuseApiCard" class="card">
      <div class="card-title-row">
        <span class="card-title">
          🎬 Tích Hợp API Của Muse.ai — Dùng &amp; Tạo Video, Ảnh, Kịch Bản Trực Tiếp
        </span>
        <span class="badge" :class="museApiBadgeClass">
          {{ museApiBadgeText }}
        </span>
      </div>

      <div class="form-row">
        <div>
          <label class="field-label">⚡ Chế độ vận hành Muse API</label>
          <div class="muse-mode-row">
            <label class="auto-reset-pill-toggle">
              <input
                v-model="museForm.enabled"
                type="checkbox"
                @change="saveMuseApiConfig(false)"
              />
              <span>Bật sử dụng Muse API</span>
            </label>
            <select
              v-model="museForm.mode"
              class="select muse-mode-select"
              @change="museInputsDirty = true"
            >
              <option value="prefer_api">Ưu tiên API Muse (Hết quota tự sang Ních Muse)</option>
              <option value="api_only">Chỉ dùng API Muse (Không mở trình duyệt Chrome)</option>
              <option value="hybrid_pool">Xoay vòng song song cả API Muse + Ních Muse</option>
            </select>
          </div>
        </div>

        <div>
          <label class="field-label">🌐 Muse API Base URL (Chuẩn Meta Muse / OpenAI /v1)</label>
          <div class="input-row-sm">
            <input
              v-model="museForm.baseUrl"
              type="text"
              class="input"
              placeholder="https://api.meta.ai/v1"
              @input="museInputsDirty = true"
            />
            <button
              type="button"
              class="btn btn-soft btn-sm nowrap"
              title="Đặt về cổng Meta Muse API chính thức"
              @click="applyMuseBaseUrlPreset('https://api.meta.ai/v1')"
            >
              Meta /v1
            </button>
          </div>
        </div>
      </div>

      <div class="form-row">
        <div>
          <label class="field-label">
            🎬 Model Tạo Video &amp; 🎯 Hạn mức gói/Key (0 = Tự lấy từ API)
          </label>
          <div class="input-row-sm">
            <input
              v-model="museForm.videoModel"
              type="text"
              class="input"
              style="flex: 1"
              placeholder="muse-video-2"
              @input="museInputsDirty = true"
            />
            <input
              v-model.number="museForm.budgetLimit"
              type="number"
              class="input"
              style="width: 120px"
              min="0"
              step="1"
              placeholder="0 = Auto"
              title="Tùy chọn: Tổng lượt tạo mỗi Key (VD: 30) nếu cổng riêng không trả số dư tự động. Để 0 để lấy số dư thật từ API."
              @input="museInputsDirty = true"
            />
          </div>
        </div>

        <div>
          <label class="field-label">🖼 Model Tạo Ảnh &amp; 💬 Model Chat</label>
          <div class="input-row-sm">
            <input
              v-model="museForm.imageModel"
              type="text"
              class="input"
              placeholder="muse-image"
              @input="museInputsDirty = true"
            />
            <input
              v-model="museForm.chatModel"
              type="text"
              class="input"
              placeholder="muse-spark"
              @input="museInputsDirty = true"
            />
          </div>
        </div>
      </div>

      <div class="form-row-single">
        <label class="field-label">
          🔑 Danh sách Muse API Key (Hỗ trợ 1 hoặc nhiều API Key — mỗi dòng 1 Key để tự động xoay vòng)
        </label>
        <textarea
          v-model="museForm.keys"
          class="textarea mono"
          rows="3"
          placeholder="Dán mã API Key của Muse vào đây (VD: sk-muse-... hoặc key|https://api.meta.ai/v1)..."
          @input="museInputsDirty = true"
        ></textarea>
      </div>

      <div class="muse-footer-row">
        <span class="muse-stats-text">{{ museApiStatsText }}</span>
        <div class="muse-footer-actions">
          <button
            type="button"
            class="btn btn-soft"
            :disabled="checkingMuseQuota"
            @click="checkMuseApiQuota"
          >
            {{ checkingMuseQuota ? "⏳ Đang check..." : "🔍 Check Dung Lượng Còn Lại" }}
          </button>
          <button
            type="button"
            class="btn btn-soft"
            :disabled="testingMuseApi"
            @click="testMuseApiConnection"
          >
            {{ testingMuseApi ? "⏳ Đang test API..." : "🧪 Kiểm tra kết nối API Muse" }}
          </button>
          <button
            type="button"
            class="btn btn-primary"
            :disabled="savingMuseApi"
            @click="saveMuseApiConfig(true)"
          >
            {{ savingMuseApi ? "⏳ Đang lưu..." : "💾 Lưu & Kích hoạt API Muse" }}
          </button>
        </div>
      </div>

      <!-- Detailed Per-Key Remaining Capacity Box -->
      <div v-if="effectiveMuseKeyCount > 0" class="muse-api-quota-box">
        <div class="muse-api-quota-summary-row">
          <span class="muse-api-quota-summary-title">
            📊 Dung lượng còn lại: {{ museQuotaSummaryHeadline }}
          </span>
          <span v-if="museQuotaSummarySubline" class="muse-api-quota-summary-sub">
            {{ museQuotaSummarySubline }}
          </span>
        </div>

        <div v-if="museKeyCards.length > 0" class="muse-api-quota-key-grid">
          <div
            v-for="card in museKeyCards"
            :key="`${card.index}-${card.masked}`"
            class="muse-api-key-meter-card"
          >
            <div class="muse-api-key-meter-top">
              <span class="muse-api-key-id">#{{ card.index }} {{ card.masked }}</span>
              <span class="badge badge-xs" :class="card.pillClass">{{ card.pillText }}</span>
            </div>
            <div class="muse-api-key-remain" :class="card.tone">
              {{ card.remainHeadline }}
            </div>
            <div class="muse-api-key-bar-track">
              <div
                class="muse-api-key-bar-fill"
                :class="card.tone"
                :style="{ width: `${card.pct}%` }"
              ></div>
            </div>
            <div class="muse-api-key-sub">
              <span>{{ card.subLeft }}</span>
              <span>{{ card.latRight }}</span>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Card 4: OpenAI-Compatible Code Examples -->
    <div class="card">
      <div class="card-title-row">
        <span class="card-title">💻 Ví dụ gọi API chuẩn OpenAI (Chat, Tạo Ảnh, Tạo Video)</span>
        <div class="snippet-actions">
          <button
            type="button"
            class="btn btn-soft btn-sm"
            @click="copyText(chatCurlSnippet, 'Đã sao chép lệnh cURL Chat!')"
          >
            📋 Copy Chat
          </button>
          <button
            type="button"
            class="btn btn-soft btn-sm"
            @click="copyText(imageCurlSnippet, 'Đã sao chép lệnh cURL Tạo Ảnh!')"
          >
            📋 Copy Ảnh
          </button>
          <button
            type="button"
            class="btn btn-soft btn-sm"
            @click="copyText(videoCurlSnippet, 'Đã sao chép lệnh cURL Tạo Video!')"
          >
            📋 Copy Video
          </button>
          <button
            type="button"
            class="btn btn-primary btn-sm"
            @click="copyText(fullApiExamples, 'Đã sao chép toàn bộ ví dụ cURL!')"
          >
            📋 Sao chép tất cả
          </button>
        </div>
      </div>
      <pre class="code-block">{{ fullApiExamples }}</pre>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";
import { useAppState } from "../composables/useAppState";
import { useStudioApi } from "../composables/useStudioApi";

interface GeminiModelOption {
  id: string;
  label: string;
}

interface MuseKeyQuotaInfo {
  checked?: boolean;
  remainPct?: number | null;
  unlimited?: boolean;
  unit?: string;
  invalid?: boolean;
  exhausted?: boolean;
  displayRemainingVi?: string;
  displaySubVi?: string;
}

interface MuseKeyItem {
  index?: number;
  masked?: string;
  status?: string;
  videosCreated?: number;
  lastLatencyMs?: number;
  quota?: MuseKeyQuotaInfo;
}

interface MuseQuotaSummary {
  hasQuotaData?: boolean;
  level?: "ok" | "warn" | "danger" | "idle" | string;
  overallRemainPct?: number | null;
  toolbarPillVi?: string;
  headlineVi?: string;
  sublineVi?: string;
  lastCheckedAt?: number;
}

interface MuseApiStatus {
  enabled?: boolean;
  mode?: string;
  baseUrl?: string;
  videoModel?: string;
  imageModel?: string;
  chatModel?: string;
  budgetLimit?: number;
  rawKeys?: string;
  keyCount?: number;
  stats?: {
    videosCreated?: number;
    imagesCreated?: number;
    chatsCompleted?: number;
    tokensUsed?: number;
  };
  quotaSummary?: MuseQuotaSummary;
  keys?: MuseKeyItem[];
}

interface AdminSettingsPayload {
  maxConcurrency?: number;
  keepaliveIntervalMinutes?: number;
  genTimeout?: number;
  videoTimeout?: number;
  geminiApiKey?: string;
  geminiModel?: string;
  showChromeWindow?: boolean;
  museApiEnabled?: boolean;
  museApiMode?: string;
  museApiBaseUrl?: string;
  museApiKeys?: string;
  museApiVideoModel?: string;
  museApiImageModel?: string;
  museApiChatModel?: string;
  museApiBudgetLimit?: number;
}

interface AdminStatusResponse {
  ok?: boolean;
  base_url?: string;
  api_key?: string;
  chrome_alive?: boolean;
  chrome_installed?: boolean;
  cdp_port?: number;
  active_tasks?: number;
  settings?: AdminSettingsPayload;
  muse_api?: MuseApiStatus | null;
}

interface GeminiModelsResponse {
  ok?: boolean;
  models?: Array<string | { id?: string; label?: string }>;
  liveModelIds?: string[];
  error?: string;
}

interface TestGeminiResponse {
  ok?: boolean;
  model?: string;
  savedModel?: string;
  autoUpgraded?: boolean;
  models?: Array<string | { id?: string; label?: string }>;
  error?: string;
}

const DEFAULT_GEMINI_MODELS: GeminiModelOption[] = [
  { id: "auto", label: "✨ Tự động (Chọn Model Gemini mới & ổn định nhất)" },
  { id: "gemini-4-hydrogen", label: "gemini-4-hydrogen (Gemini 4 Mới nhất · Nhanh & Multimodal)" },
  { id: "gemini-4-neon", label: "gemini-4-neon (Gemini 4 Mới nhất · Cân bằng Tốc độ & Tư duy)" },
  { id: "gemini-4-carbon", label: "gemini-4-carbon (Gemini 4 Mới nhất · Sáng tạo & Lập luận sâu)" },
  { id: "gemini-3.8-flash", label: "gemini-3.8-flash (Tốc độ cao & Multimodal)" },
  { id: "gemini-3.5-flash", label: "gemini-3.5-flash (Nhanh & Ổn định)" },
  { id: "gemini-3.5-flash-lite", label: "gemini-3.5-flash-lite (Siêu nhanh & Tiết kiệm Quota)" },
  { id: "gemini-3.1-pro-preview", label: "gemini-3.1-pro-preview (Phân tích chuyên sâu)" },
  { id: "gemini-3.1-flash-lite", label: "gemini-3.1-flash-lite (Nhẹ & Tốc độ cao)" },
  { id: "gemini-3-flash-preview", label: "gemini-3-flash-preview (Gemini 3 Flash)" },
  { id: "gemini-flash-latest", label: "gemini-flash-latest (Luôn trỏ bản Flash mới nhất của Google)" },
  { id: "gemini-pro-latest", label: "gemini-pro-latest (Luôn trỏ bản Pro mới nhất của Google)" },
  { id: "gemini-2.5-flash", label: "gemini-2.5-flash (Tương thích cũ — Tự nâng cấp nếu ngừng hỗ trợ)" },
  { id: "gemini-2.5-pro", label: "gemini-2.5-pro (Tương thích cũ — Tự nâng cấp nếu ngừng hỗ trợ)" },
];

const supportedModels = [
  { id: "muse-spark", label: "muse-spark (Chat)", primary: true },
  { id: "muse-code", label: "muse-code (Code)", primary: true },
  { id: "muse-image", label: "muse-image (Tạo/Sửa ảnh)", primary: true },
  { id: "muse-video", label: "muse-video (Tạo Video)", primary: true },
  { id: "gpt-4o", label: "gpt-4o", primary: false },
  { id: "claude-sonnet-4", label: "claude-sonnet-4", primary: false },
  { id: "dall-e-3", label: "dall-e-3", primary: false },
  { id: "sora", label: "sora / veo-3", primary: false },
];

const { request } = useStudioApi();
const { pushToast, studioBaseUrl, ensureStudioBaseUrl } = useAppState();

// Connection & server status
const serverBaseUrl = ref("");
const apiKey = ref("");
const chromeAlive = ref(false);
const chromeInstalled = ref(false);
const chromeHidden = ref(false);
const cdpPort = ref<number | null>(null);
const activeTasks = ref(0);

// Loading / busy states
const loadingStatus = ref(false);
const savingSettings = ref(false);
const rotatingKey = ref(false);
const testingGemini = ref(false);
const refreshingGeminiModels = ref(false);
const savingMuseApi = ref(false);
const testingMuseApi = ref(false);
const checkingMuseQuota = ref(false);

// Dirty flags so background refreshes don't clobber active user edits
const geminiKeyDirty = ref(false);
const geminiModelDirty = ref(false);
const museInputsDirty = ref(false);

// Zoom & UI Language
const zoomPercent = ref<number>(100);
const uiLanguage = ref<"vi" | "en">(
  localStorage.getItem("mega_tool_ui_lang") === "en" ? "en" : "vi"
);

// System & Gemini settings form
const form = reactive({
  maxConcurrency: 16,
  keepaliveIntervalMinutes: 360,
  genTimeout: 180,
  videoTimeout: 600,
  geminiApiKey: "",
  geminiModel: "auto",
});

const geminiModels = ref<GeminiModelOption[]>([...DEFAULT_GEMINI_MODELS]);

// Muse API form & live status
const museForm = reactive({
  enabled: false,
  mode: "prefer_api",
  baseUrl: "https://api.meta.ai/v1",
  videoModel: "muse-video-2",
  budgetLimit: 0,
  imageModel: "muse-image",
  chatModel: "muse-spark",
  keys: "",
});

const museApiStatus = ref<MuseApiStatus | null>(null);

const baseUrlV1 = computed(() => {
  const base = (serverBaseUrl.value || studioBaseUrl.value || "http://127.0.0.1:18638").replace(/\/+$/, "");
  return `${base}/v1`;
});

const chromeStatusText = computed(() => {
  if (chromeAlive.value) {
    return `${chromeHidden.value ? "Chrome: Chạy ngầm" : "Chrome: Đang mở"}${cdpPort.value ? ` (:${cdpPort.value})` : ""}`;
  }
  if (chromeInstalled.value) {
    return "Chrome: Tự bật khi chạy";
  }
  return "Chrome: Chưa phát hiện";
});

const chromeStatusClass = computed(() => {
  if (chromeAlive.value) return "api-pill-ok";
  if (chromeInstalled.value) return "api-pill-idle";
  return "api-pill-warn";
});

function countParsedKeys(raw: string): number {
  return String(raw || "")
    .split(/[\r\n,;]+/)
    .map((s) => s.trim())
    .filter((s) => s && !s.startsWith("#")).length;
}

const effectiveMuseKeyCount = computed(() => {
  if (museApiStatus.value && museApiStatus.value.keyCount !== undefined) {
    return Number(museApiStatus.value.keyCount || 0);
  }
  return countParsedKeys(museForm.keys);
});

const museApiLevel = computed<"ok" | "warn" | "danger" | "idle">(() => {
  const keyCount = effectiveMuseKeyCount.value;
  const isEnabled = museApiStatus.value?.enabled ?? museForm.enabled;
  const qs = museApiStatus.value?.quotaSummary || {};
  if (keyCount === 0 || !isEnabled) return "idle";
  if (qs.level === "danger") return "danger";
  if (qs.level === "warn") return "warn";
  return "ok";
});

const museApiBadgeText = computed(() => {
  const keyCount = effectiveMuseKeyCount.value;
  const isEnabled = museApiStatus.value?.enabled ?? museForm.enabled;
  const videoModel = museApiStatus.value?.videoModel || museForm.videoModel || "muse-video-2";
  const qs = museApiStatus.value?.quotaSummary || {};
  const activeReady = isEnabled && keyCount > 0;
  if (activeReady) {
    if (qs.hasQuotaData && qs.headlineVi) {
      return `🟢 API Muse BẬT · ${qs.headlineVi}`;
    }
    return `🟢 Đang bật API Muse (${keyCount} Key · ${videoModel})`;
  }
  if (keyCount > 0) {
    return `🟡 Đã lưu ${keyCount} Key (Đang tắt)${qs.hasQuotaData && qs.headlineVi ? ` · ${qs.headlineVi}` : ""}`;
  }
  return "API Muse: Chưa kích hoạt";
});

const museApiBadgeClass = computed(() => {
  const keyCount = effectiveMuseKeyCount.value;
  const isEnabled = museApiStatus.value?.enabled ?? museForm.enabled;
  const activeReady = isEnabled && keyCount > 0;
  const level = museApiLevel.value;
  if (level === "danger" && activeReady) return "badge-fail";
  if (level === "warn" && activeReady) return "badge-warn";
  if (activeReady) return "badge-ok";
  if (keyCount > 0) return "badge-warn";
  return "badge-idle";
});

const museApiStatsText = computed(() => {
  const stats = museApiStatus.value?.stats;
  const videos = Number(stats?.videosCreated || 0);
  const images = Number(stats?.imagesCreated || 0);
  const chats = Number(stats?.chatsCompleted || 0);
  const tokens = Number(stats?.tokensUsed || 0);
  const tokPart = tokens > 0 ? ` · ${tokens.toLocaleString("vi-VN")} token` : "";
  return `Đã tạo qua API: ${videos} Video · ${images} Ảnh · ${chats} lượt Chat${tokPart}`;
});

const museQuotaSummaryHeadline = computed(() => {
  const qs = museApiStatus.value?.quotaSummary;
  return qs?.headlineVi || `${effectiveMuseKeyCount.value} API Key`;
});

const museQuotaSummarySubline = computed(() => {
  const qs = museApiStatus.value?.quotaSummary;
  const parts: string[] = [];
  if (qs?.sublineVi) parts.push(qs.sublineVi);
  if (qs?.lastCheckedAt && Number(qs.lastCheckedAt) > 0) {
    parts.push(`Cập nhật lúc ${new Date(Number(qs.lastCheckedAt)).toLocaleTimeString("vi-VN")}`);
  }
  return parts.join(" · ");
});

const museKeyCards = computed(() => {
  const keysList = Array.isArray(museApiStatus.value?.keys) ? museApiStatus.value!.keys! : [];
  return keysList.map((k, idx) => {
    const q = k.quota || {};
    const pct =
      q.remainPct !== undefined && q.remainPct !== null
        ? Math.max(0, Math.min(100, Math.round(Number(q.remainPct))))
        : q.invalid || q.exhausted || k.status === "invalid" || k.status === "exhausted"
          ? 0
          : 100;

    const tone =
      q.invalid || q.exhausted || k.status === "invalid" || k.status === "exhausted" || pct <= 10
        ? "is-danger"
        : pct < 35 || k.status === "cooldown"
          ? "is-warn"
          : "";

    let pillText = "🟢 LIVE";
    let pillClass = "badge-ok";
    if (q.invalid || k.status === "invalid") {
      pillText = "🔴 Key lỗi";
      pillClass = "badge-fail";
    } else if (q.exhausted || k.status === "exhausted") {
      pillText = "🔴 Hết quota";
      pillClass = "badge-fail";
    } else if (tone === "is-warn") {
      pillText = `🟡 Sắp hết (${pct}%)`;
      pillClass = "badge-warn";
    } else if (q.checked && q.remainPct !== null && q.remainPct !== undefined && !q.unlimited && q.unit !== "live") {
      pillText = `🟢 Còn ${pct}%`;
      pillClass = "badge-ok";
    }

    return {
      index: Number(k.index || idx + 1),
      masked: k.masked || "API Key",
      pct,
      tone,
      pillText,
      pillClass,
      remainHeadline: q.displayRemainingVi || "Sẵn sàng chạy",
      subLeft: q.displaySubVi || `Đã tạo: ${k.videosCreated || 0} Video`,
      latRight: k.lastLatencyMs && k.lastLatencyMs > 0 ? `${k.lastLatencyMs}ms` : "",
    };
  });
});

// OpenAI cURL examples
const chatCurlSnippet = computed(
  () => `# 1. Chat / Viết code với Muse-Spark (Chuẩn OpenAI SDK)
curl ${baseUrlV1.value}/chat/completions \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer ${apiKey.value}" \\
  -d '{
    "model": "muse-spark",
    "messages": [{"role": "user", "content": "Viết kịch bản 5 cảnh TikTok về cà phê Việt Nam"}],
    "stream": true
  }'`
);

const imageCurlSnippet = computed(
  () => `# 2. Tạo Ảnh AI (muse-image / dall-e-3) hỗ trợ 1K / 2K / 4K
curl ${baseUrlV1.value}/images/generations \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer ${apiKey.value}" \\
  -d '{
    "model": "muse-image",
    "prompt": "Poster trà sữa kem cheese ánh sáng studio 4K",
    "aspect_ratio": "9:16",
    "quality": "4K"
  }'`
);

const videoCurlSnippet = computed(
  () => `# 3. Tạo Video AI (muse-video / sora / veo-3) hỗ trợ 20s / 30s / 40s / 50s & 1K/2K/4K
curl ${baseUrlV1.value}/videos \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer ${apiKey.value}" \\
  -d '{
    "model": "muse-video",
    "prompt": "Flycam ruộng bậc thang Mù Cang Chải mùa lúa chín vàng óng",
    "aspect_ratio": "9:16",
    "duration": "20s",
    "quality": "4K"
  }'`
);

const fullApiExamples = computed(
  () => `${chatCurlSnippet.value}\n\n${imageCurlSnippet.value}\n\n${videoCurlSnippet.value}`
);

// Zoom helpers using window.megaToolApi
function initZoom() {
  try {
    const saved = Number(localStorage.getItem("mega_tool_zoom"));
    if (Number.isFinite(saved) && saved >= 65 && saved <= 140) {
      applyZoom(saved, false);
      return;
    }
    if (typeof window.megaToolApi?.getZoomFactor === "function") {
      const currentFactor = window.megaToolApi.getZoomFactor();
      if (Number.isFinite(currentFactor) && currentFactor > 0) {
        zoomPercent.value = Math.min(140, Math.max(65, Math.round(currentFactor * 100)));
      }
    }
  } catch {
    zoomPercent.value = 100;
  }
}

function applyZoom(val: number, notify = true) {
  const clamped = Math.min(140, Math.max(65, Math.round(Number(val) || 100)));
  zoomPercent.value = clamped;
  localStorage.setItem("mega_tool_zoom", String(clamped));
  const factor = clamped / 100;
  try {
    if (typeof window.megaToolApi?.setZoomFactor === "function") {
      window.megaToolApi.setZoomFactor(factor);
    }
  } catch {
    // ignore
  }
  if (notify) {
    pushToast(`🔍 Đã đặt tỷ lệ thu phóng: ${clamped}%`, "info");
  }
}

function adjustZoom(delta: number) {
  applyZoom(zoomPercent.value + delta, true);
}

function onLanguageChange() {
  const next = uiLanguage.value === "en" ? "en" : "vi";
  localStorage.setItem("mega_tool_ui_lang", next);
  document.documentElement.setAttribute("lang", next);
  pushToast(
    next === "en"
      ? "🌐 Switched UI language preference to English!"
      : "🌐 Đã chuyển ngôn ngữ giao diện sang Tiếng Việt!",
    "success"
  );
}

function ensureGeminiModelInList(modelId: string, label?: string) {
  if (!modelId) return;
  const exists = geminiModels.value.some((m) => m.id === modelId);
  if (!exists) {
    geminiModels.value.push({
      id: modelId,
      label: label || `${modelId} (Đã chọn)`,
    });
  }
}

function applyGeminiModelsList(rawList: Array<string | { id?: string; label?: string }>, selected?: string) {
  if (Array.isArray(rawList) && rawList.length > 0) {
    const mapped: GeminiModelOption[] = [];
    for (const item of rawList) {
      const id = typeof item === "string" ? item : String(item?.id || "").trim();
      if (!id) continue;
      const label = typeof item === "object" && item?.label ? item.label : id;
      mapped.push({ id, label });
    }
    if (mapped.length > 0) {
      geminiModels.value = mapped;
    }
  }
  const target = selected || form.geminiModel || "auto";
  ensureGeminiModelInList(target);
  form.geminiModel = target;
}

function syncMuseApiState(st: MuseApiStatus | null, cfg?: AdminSettingsPayload) {
  if (st) {
    museApiStatus.value = st;
  }
  if (!museInputsDirty.value) {
    const sourceSt = st || museApiStatus.value;
    if (sourceSt?.enabled !== undefined) {
      museForm.enabled = Boolean(sourceSt.enabled);
    } else if (cfg?.museApiEnabled !== undefined) {
      museForm.enabled = Boolean(cfg.museApiEnabled);
    }
    museForm.mode = sourceSt?.mode || cfg?.museApiMode || "prefer_api";
    museForm.baseUrl = sourceSt?.baseUrl || cfg?.museApiBaseUrl || "https://api.meta.ai/v1";
    museForm.videoModel = sourceSt?.videoModel || cfg?.museApiVideoModel || "muse-video-2";
    museForm.imageModel = sourceSt?.imageModel || cfg?.museApiImageModel || "muse-image";
    museForm.chatModel = sourceSt?.chatModel || cfg?.museApiChatModel || "muse-spark";
    museForm.budgetLimit = Math.max(
      0,
      Number(
        sourceSt?.budgetLimit !== undefined
          ? sourceSt.budgetLimit
          : cfg?.museApiBudgetLimit !== undefined
            ? cfg.museApiBudgetLimit
            : 0
      ) || 0
    );
    const rawKeys =
      sourceSt?.rawKeys !== undefined
        ? String(sourceSt.rawKeys || "")
        : cfg?.museApiKeys !== undefined
          ? String(cfg.museApiKeys || "")
          : "";
    if (rawKeys || !museForm.keys) {
      museForm.keys = rawKeys;
    }
  }
}

async function loadStatus() {
  loadingStatus.value = true;
  try {
    await ensureStudioBaseUrl();
    const res = await request<AdminStatusResponse>("/admin/status");
    if (res.ok && res.data) {
      const data = res.data;
      if (data.base_url) serverBaseUrl.value = data.base_url;
      if (data.api_key !== undefined) apiKey.value = data.api_key || "";
      chromeAlive.value = Boolean(data.chrome_alive);
      chromeInstalled.value = Boolean(data.chrome_installed);
      cdpPort.value = data.cdp_port ?? null;
      activeTasks.value = Number(data.active_tasks || 0);

      const s = data.settings;
      if (s) {
        chromeHidden.value = s.showChromeWindow === false;
        form.maxConcurrency = Math.max(1, Math.min(16, Number(s.maxConcurrency || 16)));
        form.keepaliveIntervalMinutes = Number(s.keepaliveIntervalMinutes || 360);
        form.genTimeout = Number(s.genTimeout || 180);
        form.videoTimeout = Number(s.videoTimeout || 600);
        if (s.geminiApiKey && !geminiKeyDirty.value) {
          form.geminiApiKey = s.geminiApiKey;
        }
        if (s.geminiModel && !geminiModelDirty.value) {
          ensureGeminiModelInList(s.geminiModel);
          form.geminiModel = s.geminiModel;
        }
      }

      syncMuseApiState(data.muse_api || null, data.settings);
    }

    // Also fetch latest rawKeys & quota from /admin/muse-api/status
    const museRes = await request<MuseApiStatus>("/admin/muse-api/status", { silentError: true });
    if (museRes.ok && museRes.data) {
      syncMuseApiState(museRes.data);
    }
  } finally {
    loadingStatus.value = false;
  }
}

async function saveAllSettings() {
  savingSettings.value = true;
  try {
    const maxConcVal = Math.max(1, Math.min(16, Number(form.maxConcurrency || 2)));
    form.maxConcurrency = maxConcVal;
    localStorage.setItem("mega_tool_bulk_concurrency", String(maxConcVal));

    const res = await request("/admin/settings", {
      method: "POST",
      body: {
        maxConcurrency: maxConcVal,
        keepaliveIntervalMinutes: Number(form.keepaliveIntervalMinutes || 360),
        genTimeout: Number(form.genTimeout || 180),
        videoTimeout: Number(form.videoTimeout || 600),
        geminiApiKey: form.geminiApiKey.trim(),
        geminiModel: form.geminiModel || "auto",
        museApiEnabled: Boolean(museForm.enabled),
        museApiMode: museForm.mode || "prefer_api",
        museApiBaseUrl: museForm.baseUrl.trim() || "https://api.meta.ai/v1",
        museApiKeys: museForm.keys.trim(),
        museApiVideoModel: museForm.videoModel.trim() || "muse-video-2",
        museApiImageModel: museForm.imageModel.trim() || "muse-image",
        museApiChatModel: museForm.chatModel.trim() || "muse-spark",
        museApiBudgetLimit: Math.max(0, Number(museForm.budgetLimit) || 0),
      },
    });
    if (res.ok) {
      geminiKeyDirty.value = false;
      geminiModelDirty.value = false;
      museInputsDirty.value = false;
      pushToast("Đã lưu cấu hình hệ thống & Gemini API Key!", "success");
      await loadStatus();
    }
  } finally {
    savingSettings.value = false;
  }
}

async function rotateApiKey() {
  rotatingKey.value = true;
  try {
    const res = await request<{ ok?: boolean; api_key?: string }>("/admin/apikey/rotate", {
      method: "POST",
      body: {},
    });
    if (res.ok && res.data?.api_key) {
      apiKey.value = res.data.api_key;
      pushToast("Đã tạo API Key mới!", "success");
      await loadStatus();
    }
  } finally {
    rotatingKey.value = false;
  }
}

async function onGeminiModelChange() {
  const cleanModel = String(form.geminiModel || "auto").trim() || "auto";
  geminiModelDirty.value = true;
  const res = await request("/admin/settings", {
    method: "POST",
    body: { geminiModel: cleanModel },
    silentError: true,
  });
  if (res.ok) {
    geminiModelDirty.value = false;
  }
}

async function refreshGeminiModels() {
  refreshingGeminiModels.value = true;
  try {
    const res = await request<GeminiModelsResponse>("/admin/ai/gemini-models", {
      method: "POST",
      body: {
        apiKey: form.geminiApiKey.trim(),
        forceRefresh: true,
      },
      silentError: true,
    });
    if (!res.ok || !res.data) {
      pushToast(`🔴 Không lấy được danh sách Model Gemini: ${res.error || "Lỗi kết nối"}`, "error");
      return;
    }
    applyGeminiModelsList(res.data.models || [], form.geminiModel);
    const liveCount = Array.isArray(res.data.liveModelIds) ? res.data.liveModelIds.length : 0;
    if (liveCount > 0) {
      pushToast(
        `🟢 Đã cập nhật ${liveCount} Model Gemini mới nhất trực tiếp từ Google AI Studio!`,
        "success"
      );
    } else {
      pushToast(
        "✨ Đã nạp danh sách Model Gemini mới nhất (Nhập API Key để quét trực tiếp từ Google)!",
        "info"
      );
    }
  } finally {
    refreshingGeminiModels.value = false;
  }
}

async function testAndSaveGeminiKey() {
  const cleanKey = form.geminiApiKey.trim();
  if (!cleanKey) {
    pushToast("Vui lòng nhập Google Gemini API Key (AIzaSy...)!", "error");
    return;
  }
  testingGemini.value = true;
  try {
    const res = await request<TestGeminiResponse>("/admin/ai/test-gemini", {
      method: "POST",
      body: {
        apiKey: cleanKey,
        model: form.geminiModel || "auto",
      },
      silentError: true,
    });
    if (!res.ok || !res.data) {
      pushToast(`🔴 Lỗi Gemini API Key: ${res.error || "Kiểm tra thất bại"}`, "error");
      return;
    }
    geminiKeyDirty.value = false;
    geminiModelDirty.value = false;
    applyGeminiModelsList(res.data.models || [], res.data.savedModel || res.data.model || "auto");
    const upgradeNote = res.data.autoUpgraded
      ? ` (Tự nâng cấp lên ${res.data.model} mới nhất)`
      : ` (Model: ${res.data.model || form.geminiModel})`;
    pushToast(`🟢 Gemini API Key hoạt động tốt${upgradeNote}! Đã lưu tự động.`, "success");
  } finally {
    testingGemini.value = false;
  }
}

function collectMuseApiPayload() {
  return {
    enabled: Boolean(museForm.enabled),
    mode: museForm.mode || "prefer_api",
    baseUrl: museForm.baseUrl.trim() || "https://api.meta.ai/v1",
    keys: museForm.keys.trim(),
    videoModel: museForm.videoModel.trim() || "muse-video-2",
    budgetLimit: Math.max(0, Number(museForm.budgetLimit) || 0),
    imageModel: museForm.imageModel.trim() || "muse-image",
    chatModel: museForm.chatModel.trim() || "muse-spark",
  };
}

function applyMuseBaseUrlPreset(url: string) {
  museForm.baseUrl = url;
  museInputsDirty.value = true;
  pushToast(`🌐 Đã điền Muse API Base URL: ${url}`, "info");
}

async function saveMuseApiConfig(autoEnableIfKeys: boolean) {
  const payload = collectMuseApiPayload();
  if (autoEnableIfKeys && payload.keys && !payload.enabled) {
    payload.enabled = true;
    museForm.enabled = true;
  }
  savingMuseApi.value = true;
  try {
    const res = await request<MuseApiStatus>("/admin/muse-api/config", {
      method: "POST",
      body: payload,
      silentError: true,
    });
    if (!res.ok || !res.data) {
      pushToast(`❌ Lỗi lưu API Muse: ${res.error || "Không thể lưu cấu hình"}`, "error");
      return;
    }
    museInputsDirty.value = false;
    syncMuseApiState(res.data);
    pushToast(
      res.data.enabled && Number(res.data.keyCount || 0) > 0
        ? `🔑 Đã lưu & BẬT API Muse (${res.data.keyCount} Key · Model: ${res.data.videoModel || payload.videoModel}) để tạo Video!`
        : "💾 Đã lưu cấu hình API Muse!",
      "success"
    );
  } finally {
    savingMuseApi.value = false;
  }
}

async function testMuseApiConnection() {
  const payload = collectMuseApiPayload();
  testingMuseApi.value = true;
  try {
    const res = await request<{ ok?: boolean; message?: string; error?: string }>(
      "/admin/muse-api/test",
      {
        method: "POST",
        body: payload,
        silentError: true,
      }
    );
    if (!res.ok || !res.data) {
      pushToast(`🔴 Lỗi kết nối Muse API: ${res.error || "Kết nối thất bại"}`, "error");
      return;
    }
    pushToast(`🟢 ${res.data.message || "Kết nối Muse API thành công!"}`, "success");
  } finally {
    testingMuseApi.value = false;
  }
}

async function checkMuseApiQuota() {
  const payload = collectMuseApiPayload();
  if (!payload.keys && effectiveMuseKeyCount.value === 0) {
    pushToast(
      "🔑 Chưa gắn Muse API Key! Hãy dán API Key vào ô Danh sách Muse API Key trước.",
      "error"
    );
    return;
  }
  checkingMuseQuota.value = true;
  try {
    const body: Record<string, unknown> = {};
    if (payload.keys) {
      body.keys = payload.keys;
      body.baseUrl = payload.baseUrl;
      body.budgetLimit = payload.budgetLimit;
    }
    const res = await request<MuseApiStatus>("/admin/muse-api/check-quota", {
      method: "POST",
      body,
      silentError: true,
    });
    if (!res.ok || !res.data) {
      pushToast(`🔴 Lỗi kiểm tra dung lượng API Muse: ${res.error || "Không thể kiểm tra"}`, "error");
      return;
    }
    syncMuseApiState(res.data);
    const qs = res.data.quotaSummary || {};
    const icon = qs.level === "danger" ? "🔴" : qs.level === "warn" ? "🟡" : "🟢";
    const sub = qs.sublineVi ? ` (${qs.sublineVi})` : "";
    pushToast(`${icon} Dung lượng API Muse: ${qs.headlineVi || "Đã cập nhật"}${sub}`, "info");
  } finally {
    checkingMuseQuota.value = false;
  }
}

async function copyText(val: string, message: string) {
  if (!val) {
    pushToast("Không có nội dung để sao chép.", "error");
    return;
  }
  await window.megaToolApi.copyText(val);
  pushToast(message, "success");
}

async function openMediaFolder() {
  try {
    await window.megaToolApi.openMediaFolder();
  } catch {
    pushToast("Không thể mở thư mục Media.", "error");
  }
}

onMounted(() => {
  initZoom();
  document.documentElement.setAttribute("lang", uiLanguage.value);
  loadStatus();
});
</script>

<style scoped>
.api-view {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.api-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  padding: 12px 16px;
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: 12px;
}

.api-topbar-left {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.api-view-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 15px;
  font-weight: 800;
  color: var(--text);
}

.api-status-pills {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.api-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 9px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 700;
  background: var(--bg-hover);
  color: var(--text-muted);
  border: 1px solid var(--border);
}

.api-pill-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: currentColor;
}

.api-pill-ok {
  background: var(--success-soft);
  color: var(--success);
  border-color: rgba(16, 185, 129, 0.32);
}

.api-pill-warn {
  background: var(--warning-soft);
  color: var(--warning);
  border-color: rgba(245, 158, 11, 0.35);
}

.api-pill-accent {
  background: var(--accent-soft);
  color: var(--accent);
  border-color: rgba(59, 130, 246, 0.32);
}

.api-topbar-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

/* Zoom Controls */
.zoom-pill {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 4px 10px;
  border-radius: 9px;
  background: var(--bg-input);
  border: 1px solid var(--border-strong);
}

.zoom-pill-label {
  font-size: 11.5px;
  font-weight: 600;
  color: var(--text-muted);
  white-space: nowrap;
}

.zoom-controls {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.zoom-btn {
  width: 24px;
  height: 24px;
  border-radius: 6px;
  border: 1px solid var(--border-strong);
  background: var(--bg-hover);
  color: var(--text);
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: border-color 0.15s ease, background 0.15s ease;
}

.zoom-btn:hover {
  border-color: var(--accent);
  background: var(--accent-soft);
  color: var(--accent);
}

.zoom-val {
  min-width: 44px;
  padding: 2px 6px;
  border-radius: 6px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--text);
  font-size: 12px;
  font-weight: 700;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  cursor: pointer;
  text-align: center;
}

.zoom-val:hover {
  border-color: var(--border-strong);
  background: var(--bg-hover);
}

/* Cards & Forms */
.card {
  margin-bottom: 0;
}

.card-title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 12px;
}

.api-col-stack {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.field-label {
  display: block;
  font-size: 12px;
  font-weight: 600;
  color: var(--text-muted);
  margin-bottom: 5px;
}

.form-row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  margin-bottom: 10px;
}

.form-row-single {
  margin-top: 8px;
}

.label-action-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  margin-bottom: 5px;
  flex-wrap: wrap;
}

.input-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.input-row-sm {
  display: flex;
  align-items: center;
  gap: 6px;
}

.nowrap {
  white-space: nowrap;
}

/* Buttons & Badges matching legacy semantics */
.btn-soft {
  background: var(--bg-hover);
  border: 1px solid var(--border-strong);
  color: var(--text);
}

.btn-soft:hover:not(:disabled) {
  border-color: var(--accent);
}

.btn-warn {
  background: var(--warning-soft);
  border: 1px solid rgba(245, 158, 11, 0.45);
  color: var(--warning);
}

.btn-warn:hover:not(:disabled) {
  background: var(--warning);
  color: #fff;
  border-color: var(--warning);
}

.btn-xs {
  padding: 2px 8px;
  font-size: 11px;
  font-weight: 700;
}

.badge-ok {
  background: var(--success-soft);
  color: var(--success);
  border: 1px solid rgba(16, 185, 129, 0.3);
}

.badge-idle {
  background: var(--bg-hover);
  color: var(--text-muted);
  border: 1px solid var(--border);
}

.badge-warn {
  background: var(--warning-soft);
  color: var(--warning);
  border: 1px solid rgba(245, 158, 11, 0.35);
}

.badge-fail {
  background: var(--danger-soft);
  color: var(--danger);
  border: 1px solid rgba(239, 68, 68, 0.35);
}

.badge-xs {
  font-size: 10px;
  padding: 1px 6px;
}

.model-badge-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 4px;
}

.model-badge-btn {
  cursor: pointer;
  transition: transform 0.12s ease, border-color 0.12s ease;
}

.model-badge-btn:hover {
  transform: translateY(-1px);
  border-color: var(--accent);
}

/* Muse API Section */
.muse-mode-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.muse-mode-select {
  flex: 1;
  min-width: 220px;
}

.auto-reset-pill-toggle {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 6px 12px;
  border-radius: 9px;
  background: var(--bg-input);
  border: 1px solid var(--border-strong);
  color: var(--text);
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  user-select: none;
  white-space: nowrap;
  transition: border-color 0.15s ease;
}

.auto-reset-pill-toggle:hover {
  border-color: var(--accent);
}

.auto-reset-pill-toggle input[type="checkbox"] {
  width: 15px;
  height: 15px;
  margin: 0;
  accent-color: var(--accent);
  cursor: pointer;
}

.muse-footer-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-top: 10px;
  flex-wrap: wrap;
}

.muse-stats-text {
  font-size: 12px;
  color: var(--text-muted);
}

.muse-footer-actions {
  display: flex;
  gap: 8px;
  margin-left: auto;
  flex-wrap: wrap;
}

/* Muse API Quota Box */
.muse-api-quota-box {
  margin-top: 10px;
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--bg-input);
  border: 1px solid var(--border-strong);
}

.muse-api-quota-summary-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 8px;
}

.muse-api-quota-summary-title {
  font-size: 12.5px;
  font-weight: 800;
  color: var(--text);
}

.muse-api-quota-summary-sub {
  font-size: 11.5px;
  color: var(--text-muted);
}

.muse-api-quota-key-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(255px, 1fr));
  gap: 8px;
}

.muse-api-key-meter-card {
  padding: 8px 10px;
  border-radius: 8px;
  background: var(--bg-card);
  border: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.muse-api-key-meter-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  font-size: 11.5px;
}

.muse-api-key-id {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-weight: 800;
  color: var(--text);
}

.muse-api-key-remain {
  font-size: 12px;
  font-weight: 800;
  color: var(--success);
}

.muse-api-key-remain.is-warn {
  color: var(--warning);
}

.muse-api-key-remain.is-danger {
  color: var(--danger);
}

.muse-api-key-bar-track {
  width: 100%;
  height: 6px;
  border-radius: 999px;
  background: var(--border-strong);
  overflow: hidden;
}

.muse-api-key-bar-fill {
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, #10b981 0%, #059669 100%);
  transition: width 0.28s ease;
}

.muse-api-key-bar-fill.is-warn {
  background: linear-gradient(90deg, #f59e0b 0%, #d97706 100%);
}

.muse-api-key-bar-fill.is-danger {
  background: linear-gradient(90deg, #ef4444 0%, #dc2626 100%);
}

.muse-api-key-sub {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 11px;
  color: var(--text-muted);
}

/* Code Examples Block */
.snippet-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.code-block {
  margin: 0;
  background: #071915;
  color: #d6fff2;
  padding: 14px;
  border-radius: 10px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px;
  overflow-x: auto;
  line-height: 1.55;
  border: 1px solid rgba(16, 185, 129, 0.28);
  white-space: pre;
}

@media (max-width: 1024px) {
  .grid-2 {
    grid-template-columns: 1fr;
  }
  .form-row {
    grid-template-columns: 1fr;
  }
}
</style>
