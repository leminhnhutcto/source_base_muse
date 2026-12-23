<template>
  <section class="vieneu-view-root">
    <!-- TOPBAR -->
    <div class="vieneu-topbar">
      <div class="vieneu-topbar-left">
        <div class="vieneu-view-title">
          <span>🎙️</span>
          <span>Studio Clone Giọng Nói AI (48kHz · Liên Mạch · Kèm Nhạc Nền)</span>
        </div>
        <div class="vieneu-stat-pills">
          <span class="vieneu-stat-pill accent">
            Engine:
            <strong :style="{ color: engineStatusColor }">{{ engineStatusText }}</strong>
          </span>
          <span class="vieneu-stat-pill">
            Giọng đã Clone: <strong>{{ clonedVoices.length }}</strong>
          </span>
          <span class="vieneu-stat-pill">
            Giọng có sẵn: <strong>{{ presetVoices.length || 25 }}</strong>
          </span>
        </div>
      </div>

      <div class="vieneu-topbar-actions">
        <button class="btn btn-soft" type="button" :disabled="refreshingStatus" @click="handleRefreshStatus">
          {{ refreshingStatus ? "⏳ Đang kiểm tra..." : "🔄 Kiểm tra trạng thái" }}
        </button>
        <button
          :class="installBtnClass"
          type="button"
          :disabled="Boolean(vieneuStatus?.installing)"
          title="Tích hợp sẵn Engine Universal 48kHz chạy ngay trên 100% máy Windows &amp; MacBook không cần cài đặt phụ thuộc"
          @click="handleInstallEngine"
        >
          {{ installBtnLabel }}
        </button>
      </div>
    </div>

    <!-- INSTALL / ERROR BANNER -->
    <div v-if="showInstallBanner" class="vieneu-install-banner">
      <div class="vieneu-install-banner-head">
        <strong>⚙️ Đang tự động tải &amp; kích hoạt Engine Clone Giọng AI 48kHz...</strong>
        <span style="font-size: 11px; color: var(--text-muted)">
          Chỉ tải 1 lần đầu tiên — tự cài trọn gói không cần thao tác tay
        </span>
      </div>
      <pre ref="installLogRef" class="vieneu-install-log">{{ installLogText }}</pre>
    </div>

    <!-- 2-COLUMN WORKSPACE -->
    <div class="vieneu-workspace-grid">
      <!-- LEFT COLUMN: CREATE CLONED VOICE + SAVED VOICE VAULT -->
      <div class="card vieneu-col-card">
        <div class="vieneu-card-head">
          <span class="card-title">🎙️ Clone Giọng Mẫu Mới (Từ Video / Audio / Link)</span>
          <span class="badge vieneu-badge-ok">3–8 giây · Tự khử nhiễu AI</span>
        </div>

        <div class="vieneu-source-tabs">
          <button
            class="btn btn-sm"
            :class="sourceMode === 'file' ? 'btn-primary' : 'btn-soft'"
            type="button"
            @click="sourceMode = 'file'"
          >
            📁 Tải lên Video / Audio
          </button>
          <button
            class="btn btn-sm"
            :class="sourceMode === 'url' ? 'btn-primary' : 'btn-soft'"
            type="button"
            @click="sourceMode = 'url'"
          >
            🔗 Dán Link TikTok / FB / YT
          </button>
        </div>

        <div class="vieneu-form-stack">
          <div>
            <label class="vieneu-field-label">Tên giọng Clone (để phân biệt khi chọn chạy AFF)</label>
            <input
              v-model="voiceNameInput"
              type="text"
              spellcheck="false"
              placeholder="VD: Giọng Review Mega Tool, Giọng Nam Trầm TikTok..."
            />
          </div>

          <div v-if="sourceMode === 'file'">
            <label class="vieneu-field-label">
              Chọn file Video (.mp4, .mov, .webm) hoặc Audio (.mp3, .wav, .m4a)
            </label>
            <input
              ref="voiceFileInputRef"
              type="file"
              class="vieneu-file-input"
              accept="video/*,audio/*,.mp4,.mov,.webm,.mkv,.mp3,.wav,.m4a,.ogg,.flac"
              @change="onVoiceFileChange"
            />
          </div>

          <div v-else>
            <label class="vieneu-field-label">
              Link video công khai TikTok / Facebook Reels / YouTube Shorts
            </label>
            <input
              v-model="voiceUrlInput"
              type="text"
              spellcheck="false"
              placeholder="https://www.tiktok.com/@.../video/... hoặc https://www.facebook.com/reel/..."
            />
          </div>

          <div class="vieneu-form-row-extract">
            <div>
              <label class="vieneu-field-label">Giây bắt đầu (Trống = tự tìm lời rõ)</label>
              <input
                v-model="startSecInput"
                type="number"
                min="0"
                step="0.5"
                placeholder="Tự động"
              />
            </div>
            <div>
              <label class="vieneu-field-label">Độ dài mẫu (3–8s)</label>
              <select v-model.number="clipDurSec">
                <option :value="5">5 giây (Nhanh)</option>
                <option :value="7.5">7.5 giây (Chuẩn nhất)</option>
                <option :value="8">8 giây (Tối đa)</option>
              </select>
            </div>
            <label
              class="vieneu-inline-check"
              title="Tự tách tạp âm &amp; nhạc nền khỏi video mẫu bằng bộ khử ồn AI"
            >
              <input v-model="extractDenoise" type="checkbox" />
              <span>✨ Khử nhiễu AI</span>
            </label>
          </div>

          <button
            class="btn btn-primary"
            type="button"
            style="width: 100%"
            :disabled="creatingVoice"
            @click="createClonedVoice"
          >
            {{
              creatingVoice
                ? "⏳ Đang tách giọng mẫu & khử nhiễu AI..."
                : "🎙️ Trích xuất & Lưu Giọng Clone (Không lưu vào Thư Mục Lưu Video Đã Tạo)"
            }}
          </button>
        </div>

        <div class="vieneu-vault-header">
          <strong>🗂️ Kho Giọng Đã Clone của bạn</strong>
          <span style="font-size: 11px; color: var(--text-muted)">
            Lưu riêng ngoài Thư Mục Lưu Video Đã Tạo
          </span>
        </div>

        <div class="vieneu-voices-list">
          <div v-if="clonedVoices.length === 0" class="vieneu-empty-hint">
            Chưa có giọng mẫu nào được Clone. Hãy tải lên 1 video/audio 3–8 giây hoặc dán link TikTok/FB/YT ở trên!
          </div>

          <div
            v-for="v in clonedVoices"
            :key="v.id"
            class="vieneu-voice-card"
            :class="{ active: isClonedVoiceActive(v.id) }"
          >
            <div class="vieneu-voice-card-top">
              <div style="min-width: 0">
                <div class="vieneu-voice-name">
                  🦜 {{ v.name }}
                  <span
                    v-if="isClonedVoiceActive(v.id)"
                    class="badge vieneu-badge-ok"
                    style="font-size: 9.5px; margin-left: 4px"
                  >
                    Đang dùng
                  </span>
                </div>
                <div class="vieneu-voice-meta">
                  {{ v.sourceLabel || "Mẫu giọng" }} · {{ v.durationSec || 0 }}s{{
                    v.denoised ? " · ✨ Đã khử nhiễu AI" : ""
                  }}
                </div>
              </div>
              <div style="display: flex; gap: 4px; flex-shrink: 0">
                <button
                  class="btn btn-sm"
                  :class="isClonedVoiceActive(v.id) ? 'btn-primary' : 'btn-soft'"
                  type="button"
                  style="padding: 3px 7px; font-size: 11px"
                  @click="selectClonedVoice(v.id)"
                >
                  {{ isClonedVoiceActive(v.id) ? "⭐ Đang chọn" : "Chọn dùng" }}
                </button>
                <button
                  class="btn btn-danger btn-sm"
                  type="button"
                  style="padding: 3px 6px; font-size: 11px"
                  title="Xóa giọng mẫu này"
                  @click="deleteClonedVoice(v.id)"
                >
                  🗑
                </button>
              </div>
            </div>
            <audio
              v-if="v.audioUrl"
              controls
              :src="mediaUrl(v.audioUrl)"
              style="width: 100%; height: 30px"
            ></audio>
          </div>
        </div>
      </div>

      <!-- RIGHT COLUMN: AUTO AFF VOICE SYNC + LIVE VOICE LAB -->
      <div class="card vieneu-col-card">
        <div class="vieneu-card-head">
          <span class="card-title">🤖 Tự Động Clone Giọng &amp; Khớp Lời Cho Video AFF</span>
          <span class="badge vieneu-badge-idle">Auto Lip/Time-Sync</span>
        </div>

        <div class="vieneu-auto-hero">
          <label class="vieneu-hero-toggle">
            <input
              v-model="settings.vieneuAutoCloneAffVoice"
              type="checkbox"
              @change="saveSettings({ vieneuAutoCloneAffVoice: settings.vieneuAutoCloneAffVoice }, true)"
            />
            <div>
              <div class="vieneu-hero-title">
                🎙️ Bật Tự Động Chạy Clone Giọng AI Khi Tạo Video AFF Có Giọng Nói
              </div>
              <div class="vieneu-hero-desc">
                Ngay sau khi xuất video AFF (khác chế độ Tắt thoại), Tool sẽ tự động tách nhạc nền,
                nghe &amp; bóc chuẩn 100% lời thoại trong video, tổng hợp lại liên mạch bằng giọng
                Clone AI 48kHz kèm nhạc nền tự hạ khi nói (giữ nguyên chất lượng 4K)!
              </div>
            </div>
          </label>
        </div>

        <div class="vieneu-form-row">
          <div>
            <label class="vieneu-field-label">Nguồn giọng sử dụng</label>
            <select
              v-model="settings.vieneuVoiceType"
              @change="saveSettings({ vieneuVoiceType: settings.vieneuVoiceType }, true)"
            >
              <option value="cloned">🎙️ Giọng đã Clone từ Video/Audio của bạn</option>
              <option value="preset">🎧 25 Giọng Đọc AI 48kHz (Bắc/Trung/Nam)</option>
            </select>
          </div>

          <div v-if="settings.vieneuVoiceType !== 'preset'">
            <label class="vieneu-field-label">Chọn Giọng Clone mặc định</label>
            <select
              v-model="settings.vieneuClonedVoiceId"
              @change="
                saveSettings(
                  { vieneuVoiceType: 'cloned', vieneuClonedVoiceId: settings.vieneuClonedVoiceId },
                  true
                )
              "
            >
              <option v-if="clonedVoices.length === 0" value="">
                -- Chưa có giọng Clone (Tải lên ở cột trái) --
              </option>
              <option v-for="v in clonedVoices" :key="v.id" :value="v.id">
                🦜 {{ v.name }} ({{ v.durationSec || 0 }}s)
              </option>
            </select>
          </div>

          <div v-else>
            <label class="vieneu-field-label">Chọn Giọng AI có sẵn (25 giọng)</label>
            <select
              v-model="settings.vieneuPresetVoice"
              @change="
                saveSettings(
                  { vieneuVoiceType: 'preset', vieneuPresetVoice: settings.vieneuPresetVoice },
                  true
                )
              "
            >
              <option v-for="p in normalizedPresetVoices" :key="p.id" :value="p.id">
                {{ p.label }}
              </option>
            </select>
          </div>
        </div>

        <div class="vieneu-form-row">
          <div>
            <label class="vieneu-field-label">Chất lượng Engine Giọng AI</label>
            <select
              v-model="settings.vieneuMode"
              @change="saveSettings({ vieneuMode: settings.vieneuMode }, true)"
            >
              <option value="v3turbo">⭐ Chuẩn Pro Turbo (48kHz — Tự nhiên nhất)</option>
              <option value="v3nano">🪶 Bản Nhanh Nano (24kHz — Nhẹ, nhanh hơn 3x)</option>
            </select>
          </div>
          <div>
            <label class="vieneu-field-label">Cách bắt lời thoại khớp video</label>
            <select
              v-model="settings.vieneuSyncSource"
              @change="saveSettings({ vieneuSyncSource: settings.vieneuSyncSource }, true)"
            >
              <option value="auto">🎯 Tự nhận diện lời &amp; mốc giây từ video AI (Khớp 100%)</option>
              <option value="prompt">📝 Ưu tiên lời thoại viết sẵn trong Prompt</option>
            </select>
          </div>
        </div>

        <div class="vieneu-form-row" style="align-items: center">
          <div>
            <label class="vieneu-field-label">🎵 Nhạc nền đi kèm giọng Clone (Tự hạ nhạc khi nói)</label>
            <select
              v-model="settings.vieneuBgmMode"
              @change="
                saveSettings(
                  {
                    vieneuBgmMode: settings.vieneuBgmMode,
                    vieneuKeepBgm: settings.vieneuBgmMode !== 'mute_ai',
                  },
                  true
                )
              "
            >
              <option value="auto_bgm">🎵 Tự động kèm nhạc nền (Tách nhạc gốc / Tự lồng nhạc AFF)</option>
              <option value="custom_bgm">🎶 Luôn lồng nhạc nền AFF đã chọn bên dưới</option>
              <option value="original_bgm_only">🎼 Chỉ giữ nhạc nền tách từ video gốc</option>
              <option value="mute_ai">🔇 Chỉ giọng Clone thuần (Không nhạc nền)</option>
            </select>
          </div>
          <div>
            <label class="vieneu-field-label">🌊 Nhịp đọc &amp; Độ liền mạch</label>
            <label class="vieneu-inline-check" style="height: 32px">
              <input
                v-model="settings.vieneuContinuousFlow"
                type="checkbox"
                @change="saveSettings({ vieneuContinuousFlow: settings.vieneuContinuousFlow }, true)"
              />
              <span>Nói liên mạch tự nhiên 100% khớp video</span>
            </label>
          </div>
        </div>

        <!-- VOICE SPEED SLIDER + PRESETS -->
        <div class="vieneu-form-row-speed">
          <div>
            <label class="vieneu-field-label">
              ⚡ Tăng chỉnh tốc độ giọng đọc (Giữ nguyên âm sắc mượt như người thật):
              <strong style="color: var(--accent)">
                {{ formatClientVoiceSpeedLabel(settings.vieneuVoiceSpeed) }}
              </strong>
            </label>
            <input
              v-model.number="settings.vieneuVoiceSpeed"
              type="range"
              min="0.75"
              max="1.5"
              step="0.05"
              style="width: 100%"
              title="Kéo thanh để chỉnh tốc độ giọng đọc từ 0.75x (chậm sâu lắng) đến 1.50x (nhanh sôi động) mà không bị méo giọng"
              @change="onVoiceSpeedCommit"
            />
          </div>
          <div class="vieneu-speed-pills">
            <button
              v-for="pill in SPEED_PRESETS"
              :key="pill.value"
              type="button"
              class="btn btn-sm"
              :class="Math.abs(settings.vieneuVoiceSpeed - pill.value) < 0.015 ? 'btn-primary' : 'btn-soft'"
              style="padding: 2px 7px; font-size: 11px"
              @click="pickSpeedPreset(pill.value)"
            >
              {{ pill.label }}
            </button>
          </div>
        </div>

        <!-- BGM TRACK + VOLUME + SAVE -->
        <div class="vieneu-form-row-bgm">
          <div>
            <label class="vieneu-field-label">🎼 Chọn bản nhạc nền AFF / Tải nhạc riêng (.mp3, .wav)</label>
            <div style="display: flex; gap: 5px; align-items: center">
              <select
                v-model="settings.vieneuBgmTrackId"
                style="flex: 1"
                @change="saveSettings({ vieneuBgmTrackId: settings.vieneuBgmTrackId }, true)"
              >
                <option v-for="t in bgmTracks" :key="t.id" :value="t.id">
                  {{ t.builtin ? "" : "🎵 [Riêng] " }}{{ t.name }}
                </option>
              </select>
              <button
                class="btn btn-soft btn-sm"
                type="button"
                title="Nghe thử bản nhạc nền đang chọn"
                @click="previewSelectedBgm"
              >
                ▶
              </button>
              <button
                class="btn btn-soft btn-sm"
                type="button"
                :disabled="uploadingBgm"
                title="Tải lên file nhạc nền MP3/WAV riêng của bạn"
                @click="bgmFileInputRef?.click()"
              >
                {{ uploadingBgm ? "⏳" : "+ Nhạc" }}
              </button>
              <input
                ref="bgmFileInputRef"
                type="file"
                accept="audio/*,.mp3,.wav,.m4a,.ogg"
                style="display: none"
                @change="onBgmFileSelected"
              />
            </div>
          </div>

          <div style="min-width: 112px">
            <label class="vieneu-field-label">
              Âm lượng nhạc: <strong>{{ bgmVolumePct }}%</strong>
            </label>
            <input
              v-model.number="bgmVolumePct"
              type="range"
              min="10"
              max="45"
              step="2"
              style="width: 100%"
              @change="onBgmVolumeCommit"
            />
          </div>

          <div>
            <button class="btn btn-primary" type="button" :disabled="savingConfig" @click="handleSaveAllConfig">
              {{ savingConfig ? "⏳ Đang lưu..." : "💾 Lưu cấu hình" }}
            </button>
          </div>
        </div>

        <audio
          v-if="bgmPreviewUrl"
          ref="bgmPreviewAudioRef"
          :src="bgmPreviewUrl"
          controls
          style="width: 100%; height: 28px"
        ></audio>

        <!-- LIVE VOICE LAB -->
        <div class="vieneu-lab-box">
          <div class="vieneu-lab-title">🎧 Phòng Thử Giọng Clone (Nghe thử trước khi chạy hàng loạt)</div>
          <textarea
            v-model="previewText"
            rows="3"
            spellcheck="false"
            placeholder="Nhập 1 câu review affiliate để nghe thử giọng đã Clone..."
          ></textarea>
          <div class="vieneu-lab-actions">
            <button
              class="btn btn-primary btn-sm"
              type="button"
              :disabled="previewingVoice"
              @click="runVoicePreview"
            >
              {{
                previewingVoice
                  ? `⏳ Đang tổng hợp giọng 48kHz (${settings.vieneuVoiceSpeed.toFixed(2)}x)...`
                  : "🔊 Đọc thử bằng giọng đang chọn"
              }}
            </button>
            <span style="font-size: 11px; color: var(--text-muted)">{{ previewMeta }}</span>
          </div>
          <audio
            v-if="previewAudioUrl"
            ref="previewAudioRef"
            :src="previewAudioUrl"
            controls
            style="width: 100%; height: 34px; margin-top: 6px"
          ></audio>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, reactive, ref } from "vue";
import { useAppState } from "../composables/useAppState";
import { useStudioApi } from "../composables/useStudioApi";
import "../styles/vieneu.css";

interface ClonedVoiceItem {
  id: string;
  name: string;
  sourceLabel?: string;
  durationSec?: number;
  denoised?: boolean;
  audioUrl?: string;
}

interface PresetVoiceItem {
  id: string;
  label?: string;
  name?: string;
}

interface BgmTrackItem {
  id: string;
  name: string;
  builtin?: boolean;
  audioUrl?: string;
}

interface VieneuSettingsState {
  vieneuAutoCloneAffVoice: boolean;
  vieneuVoiceType: "cloned" | "preset";
  vieneuClonedVoiceId: string;
  vieneuPresetVoice: string;
  vieneuMode: "v3turbo" | "v3nano";
  vieneuDenoise: boolean;
  vieneuContinuousFlow: boolean;
  vieneuBgmMode: "auto_bgm" | "custom_bgm" | "original_bgm_only" | "mute_ai";
  vieneuBgmTrackId: string;
  vieneuKeepBgm: boolean;
  vieneuBgmVolume: number;
  vieneuVoiceSpeed: number;
  vieneuSyncSource: "auto" | "prompt";
}

interface VieneuStatusResponse {
  installed?: boolean;
  installing?: boolean;
  engineMode?: string;
  error?: string;
  installLog?: string[];
  presetVoices?: Array<string | PresetVoiceItem>;
  clonedVoices?: ClonedVoiceItem[];
  bgmTracks?: BgmTrackItem[];
  settings?: Partial<VieneuSettingsState>;
}

const SPEED_PRESETS = [
  { value: 0.9, label: "0.90x" },
  { value: 1.0, label: "1.00x Chuẩn" },
  { value: 1.1, label: "1.10x Review" },
  { value: 1.2, label: "1.20x TikTok" },
];

const { request, mediaUrl } = useStudioApi();
const { pushToast, setNavCount } = useAppState();

const vieneuStatus = ref<VieneuStatusResponse | null>(null);
const presetVoices = ref<Array<string | PresetVoiceItem>>([]);
const clonedVoices = ref<ClonedVoiceItem[]>([]);
const bgmTracks = ref<BgmTrackItem[]>([]);

const settings = reactive<VieneuSettingsState>({
  vieneuAutoCloneAffVoice: false,
  vieneuVoiceType: "cloned",
  vieneuClonedVoiceId: "",
  vieneuPresetVoice: "Ngọc Huyền",
  vieneuMode: "v3turbo",
  vieneuDenoise: true,
  vieneuContinuousFlow: true,
  vieneuBgmMode: "auto_bgm",
  vieneuBgmTrackId: "aff_bright_upbeat",
  vieneuKeepBgm: true,
  vieneuBgmVolume: 0.24,
  vieneuVoiceSpeed: 1.0,
  vieneuSyncSource: "auto",
});

const bgmVolumePct = ref(24);
const refreshingStatus = ref(false);
const savingConfig = ref(false);

// Left column form state
const sourceMode = ref<"file" | "url">("file");
const voiceNameInput = ref("");
const voiceUrlInput = ref("");
const selectedVoiceFile = ref<File | null>(null);
const voiceFileInputRef = ref<HTMLInputElement | null>(null);
const startSecInput = ref("");
const clipDurSec = ref(7.5);
const extractDenoise = ref(true);
const creatingVoice = ref(false);

// BGM preview & upload
const bgmFileInputRef = ref<HTMLInputElement | null>(null);
const bgmPreviewAudioRef = ref<HTMLAudioElement | null>(null);
const bgmPreviewUrl = ref("");
const uploadingBgm = ref(false);

// Live Voice Lab
const previewText = ref(
  "Trời ơi chị em ơi, dùng thử em này một lần là mê luôn! Thiết kế siêu tiện lợi, cầm chắc tay mà chất lượng thì đỉnh khỏi bàn nhé!"
);
const previewingVoice = ref(false);
const previewMeta = ref("");
const previewAudioUrl = ref("");
const previewAudioRef = ref<HTMLAudioElement | null>(null);

// Install log polling
const installLogRef = ref<HTMLPreElement | null>(null);
let installPollTimer: ReturnType<typeof setInterval> | null = null;

function normalizeClientVoiceSpeed(rawVal: unknown, fallback = 1.0): number {
  const n = Number(rawVal);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.round(Math.max(0.75, Math.min(1.5, n)) * 100) / 100;
}

function formatClientVoiceSpeedLabel(rawVal: unknown): string {
  const s = normalizeClientVoiceSpeed(rawVal, 1.0);
  const numTxt = `${s.toFixed(2)}x`;
  if (s <= 0.8) return `${numTxt} · Chậm sâu lắng`;
  if (s <= 0.88) return `${numTxt} · Chậm ấm áp`;
  if (s <= 0.93) return `${numTxt} · Thư thả`;
  if (s <= 0.98) return `${numTxt} · Dịu nhẹ`;
  if (s <= 1.02) return `${numTxt} · Chuẩn người thật`;
  if (s <= 1.07) return `${numTxt} · Mượt tự nhiên`;
  if (s <= 1.13) return `${numTxt} · Nhanh vừa (Review)`;
  if (s <= 1.18) return `${numTxt} · Cuốn hút`;
  if (s <= 1.25) return `${numTxt} · Nhanh TikTok`;
  if (s <= 1.35) return `${numTxt} · Nhanh sôi động`;
  return `${numTxt} · Tốc độ cao`;
}

const normalizedPresetVoices = computed(() =>
  presetVoices.value.map((p) => {
    if (typeof p === "string") return { id: p, label: p };
    const id = p.id || p.name || "";
    return { id, label: p.label || p.name || id };
  })
);

const engineStatusText = computed(() => {
  const st = vieneuStatus.value;
  if (!st) return "Đang kiểm tra...";
  if (st.installing) return "⏳ Đang tự động kích hoạt...";
  if (st.installed) {
    return st.engineMode === "local_neural_48khz"
      ? "🟢 Sẵn sàng (48kHz Neural + Universal)"
      : "🟢 Sẵn sàng trên mọi máy (48kHz Universal)";
  }
  return "⚡ Tự cài khi bấm dùng lần đầu";
});

const engineStatusColor = computed(() => {
  const st = vieneuStatus.value;
  if (!st) return "inherit";
  if (st.installed) return "var(--success)";
  if (!st.installing) return "var(--warning)";
  return "inherit";
});

const installBtnLabel = computed(() => {
  const st = vieneuStatus.value;
  if (st?.installing) return "⏳ Đang tự động tải Engine Giọng AI...";
  if (st?.installed) {
    return st.engineMode === "local_neural_48khz"
      ? "🟢 Đã kích hoạt Full 48kHz"
      : "🟢 Sẵn sàng trên mọi máy (48kHz)";
  }
  return "⚡ Kích hoạt Engine Clone Giọng AI (1 Click)";
});

const installBtnClass = computed(() => {
  const st = vieneuStatus.value;
  if (st?.installed || st?.installing) return "btn btn-soft";
  return "btn btn-primary";
});

const showInstallBanner = computed(() => {
  const st = vieneuStatus.value;
  if (!st) return false;
  return Boolean(st.installing || (!st.installed && st.error));
});

const installLogText = computed(() => {
  const st = vieneuStatus.value;
  if (!st) return "";
  if (st.installing) {
    return (
      (st.installLog || []).join("\n") ||
      "Đang tự động khởi tạo môi trường & tải Engine Clone Giọng AI..."
    );
  }
  return st.error || "";
});

function isClonedVoiceActive(id: string): boolean {
  const activeId = settings.vieneuClonedVoiceId || clonedVoices.value[0]?.id || "";
  return settings.vieneuVoiceType !== "preset" && id === activeId;
}

function syncBatchLocalStorage() {
  localStorage.setItem("mtm_batch_auto_vieneu", settings.vieneuAutoCloneAffVoice ? "1" : "0");
  const voiceKey =
    settings.vieneuVoiceType === "cloned" && clonedVoices.value.length > 0
      ? `cloned:${settings.vieneuClonedVoiceId || clonedVoices.value[0].id}`
      : `preset:${settings.vieneuPresetVoice || "Ngọc Huyền"}`;
  localStorage.setItem("mtm_batch_vieneu_voice", voiceKey);
  localStorage.setItem(
    "mtm_batch_voice_speed",
    normalizeClientVoiceSpeed(settings.vieneuVoiceSpeed, 1.0).toFixed(2)
  );
}

function stopInstallPolling() {
  if (installPollTimer) {
    clearInterval(installPollTimer);
    installPollTimer = null;
  }
}

async function loadVieneuStatus() {
  const res = await request<VieneuStatusResponse>("/admin/vieneu/status", {
    silentError: true,
  });
  if (!res.ok || !res.data) return;

  const data = res.data;
  vieneuStatus.value = data;
  presetVoices.value = Array.isArray(data.presetVoices) ? data.presetVoices : [];
  clonedVoices.value = Array.isArray(data.clonedVoices) ? data.clonedVoices : [];
  bgmTracks.value = Array.isArray(data.bgmTracks) ? data.bgmTracks : [];

  setNavCount("vieneu", clonedVoices.value.length);

  if (data.settings && typeof data.settings === "object") {
    const s = data.settings;
    settings.vieneuAutoCloneAffVoice = Boolean(s.vieneuAutoCloneAffVoice);
    settings.vieneuVoiceType = s.vieneuVoiceType === "preset" ? "preset" : "cloned";
    settings.vieneuClonedVoiceId =
      s.vieneuClonedVoiceId && clonedVoices.value.some((v) => v.id === s.vieneuClonedVoiceId)
        ? s.vieneuClonedVoiceId
        : clonedVoices.value[0]?.id || "";
    settings.vieneuPresetVoice = s.vieneuPresetVoice || "Ngọc Huyền";
    settings.vieneuMode = s.vieneuMode === "v3nano" ? "v3nano" : "v3turbo";
    settings.vieneuDenoise = s.vieneuDenoise !== false;
    settings.vieneuContinuousFlow = s.vieneuContinuousFlow !== false;
    settings.vieneuBgmMode =
      s.vieneuBgmMode || (s.vieneuKeepBgm === false ? "mute_ai" : "auto_bgm");
    settings.vieneuBgmTrackId = s.vieneuBgmTrackId || "aff_bright_upbeat";
    settings.vieneuKeepBgm = s.vieneuKeepBgm !== false;
    settings.vieneuBgmVolume = Number(s.vieneuBgmVolume ?? 0.24);
    settings.vieneuVoiceSpeed = normalizeClientVoiceSpeed(s.vieneuVoiceSpeed, 1.0);
    settings.vieneuSyncSource = s.vieneuSyncSource === "prompt" ? "prompt" : "auto";
    bgmVolumePct.value = Math.round(
      Math.max(10, Math.min(45, settings.vieneuBgmVolume * 100))
    );
  } else if (!settings.vieneuClonedVoiceId && clonedVoices.value.length > 0) {
    settings.vieneuClonedVoiceId = clonedVoices.value[0].id;
  }

  syncBatchLocalStorage();

  if (data.installing) {
    nextTick(() => {
      if (installLogRef.value) {
        installLogRef.value.scrollTop = installLogRef.value.scrollHeight;
      }
    });
    if (!installPollTimer) {
      installPollTimer = setInterval(() => {
        loadVieneuStatus();
      }, 2500);
    }
  } else {
    stopInstallPolling();
  }
}

async function handleRefreshStatus() {
  refreshingStatus.value = true;
  try {
    await loadVieneuStatus();
    pushToast("🔄 Đã cập nhật trạng thái Engine Clone Giọng AI!", "info");
  } finally {
    refreshingStatus.value = false;
  }
}

async function handleInstallEngine() {
  pushToast("⚡ Đang tự động tải & kích hoạt trọn gói Engine Clone Giọng AI 48kHz...", "info");
  const res = await request("/admin/vieneu/install", {
    method: "POST",
    body: { async: true },
    silentError: true,
  });
  if (!res.ok) {
    pushToast(`❌ Lỗi kích hoạt Engine Giọng AI: ${res.error || "Lỗi không xác định"}`, "error");
    return;
  }
  await loadVieneuStatus();
}

async function saveSettings(patch: Partial<VieneuSettingsState> = {}, silent = false) {
  if (patch.vieneuVoiceSpeed !== undefined) {
    patch = {
      ...patch,
      vieneuVoiceSpeed: normalizeClientVoiceSpeed(patch.vieneuVoiceSpeed, 1.0),
    };
  }
  Object.assign(settings, patch);
  syncBatchLocalStorage();

  const savedSpeed = normalizeClientVoiceSpeed(settings.vieneuVoiceSpeed, 1.0);
  const res = await request("/admin/settings", {
    method: "POST",
    body: {
      vieneuAutoCloneAffVoice: Boolean(settings.vieneuAutoCloneAffVoice),
      vieneuVoiceType: settings.vieneuVoiceType || "cloned",
      vieneuClonedVoiceId: settings.vieneuClonedVoiceId || "",
      vieneuPresetVoice: settings.vieneuPresetVoice || "Ngọc Huyền",
      vieneuMode: settings.vieneuMode || "v3turbo",
      vieneuDenoise: settings.vieneuDenoise !== false,
      vieneuContinuousFlow: settings.vieneuContinuousFlow !== false,
      vieneuBgmMode: settings.vieneuBgmMode || "auto_bgm",
      vieneuBgmTrackId: settings.vieneuBgmTrackId || "aff_bright_upbeat",
      vieneuKeepBgm: settings.vieneuKeepBgm !== false,
      vieneuBgmVolume: Number(settings.vieneuBgmVolume ?? 0.24),
      vieneuVoiceSpeed: savedSpeed,
      vieneuSyncSource: settings.vieneuSyncSource || "auto",
    },
    silentError: true,
  });

  if (!res.ok) {
    pushToast(
      `❌ Lỗi lưu cấu hình Clone Giọng AI: ${res.error || "Lỗi không xác định"}`,
      "error"
    );
    return;
  }
  if (!silent) {
    pushToast("💾 Đã lưu cấu hình tự động Clone Giọng AI cho Video AFF!", "success");
  }
}

async function handleSaveAllConfig() {
  savingConfig.value = true;
  try {
    const pct = Math.max(10, Math.min(45, Number(bgmVolumePct.value || 24)));
    await saveSettings(
      {
        vieneuAutoCloneAffVoice: settings.vieneuAutoCloneAffVoice,
        vieneuVoiceType: settings.vieneuVoiceType,
        vieneuClonedVoiceId: settings.vieneuClonedVoiceId,
        vieneuPresetVoice: settings.vieneuPresetVoice,
        vieneuMode: settings.vieneuMode,
        vieneuSyncSource: settings.vieneuSyncSource,
        vieneuContinuousFlow: settings.vieneuContinuousFlow,
        vieneuBgmMode: settings.vieneuBgmMode,
        vieneuBgmTrackId: settings.vieneuBgmTrackId,
        vieneuKeepBgm: settings.vieneuBgmMode !== "mute_ai",
        vieneuBgmVolume: pct / 100,
        vieneuVoiceSpeed: normalizeClientVoiceSpeed(settings.vieneuVoiceSpeed, 1.0),
      },
      false
    );
  } finally {
    savingConfig.value = false;
  }
}

function onVoiceSpeedCommit() {
  const spd = normalizeClientVoiceSpeed(settings.vieneuVoiceSpeed, 1.0);
  saveSettings({ vieneuVoiceSpeed: spd }, true);
  pushToast(`⚡ Đã đặt tốc độ giọng đọc: ${formatClientVoiceSpeedLabel(spd)}`, "success");
}

function pickSpeedPreset(val: number) {
  const spd = normalizeClientVoiceSpeed(val, 1.0);
  saveSettings({ vieneuVoiceSpeed: spd }, true);
  pushToast(`⚡ Đã chọn tốc độ giọng đọc: ${formatClientVoiceSpeedLabel(spd)}`, "success");
}

function onBgmVolumeCommit() {
  const pct = Math.max(10, Math.min(45, Number(bgmVolumePct.value || 24)));
  saveSettings({ vieneuBgmVolume: pct / 100 }, true);
}

function onVoiceFileChange(e: Event) {
  const input = e.target as HTMLInputElement;
  selectedVoiceFile.value = input.files?.[0] || null;
}

function readFileAsDataUrl(file: File, errMsg: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error(errMsg));
    reader.readAsDataURL(file);
  });
}

async function createClonedVoice() {
  const payload: Record<string, unknown> = {
    name: voiceNameInput.value.trim(),
    startSec: startSecInput.value.trim() !== "" ? Number(startSecInput.value.trim()) : null,
    durationSec: Number(clipDurSec.value || 7.5),
    denoise: extractDenoise.value,
  };

  if (sourceMode.value === "url") {
    const url = voiceUrlInput.value.trim();
    if (!url) {
      pushToast("Vui lòng dán đường link video TikTok / Facebook / YouTube!", "error");
      return;
    }
    payload.sourceUrl = url;
  } else {
    const file = selectedVoiceFile.value;
    if (!file) {
      pushToast("Vui lòng chọn file Video (.mp4) hoặc Audio (.mp3/.wav) chứa giọng mẫu!", "error");
      return;
    }
    if (file.size > 120 * 1024 * 1024) {
      pushToast("File quá lớn (> 120MB). Vui lòng chọn clip ngắn gọn dưới 120MB!", "error");
      return;
    }
    try {
      payload.fileBase64 = await readFileAsDataUrl(file, "Không đọc được file đã chọn");
      payload.filename = file.name;
    } catch (err) {
      pushToast(`❌ ${(err as Error).message}`, "error");
      return;
    }
  }

  creatingVoice.value = true;
  try {
    const res = await request<{
      ok?: boolean;
      voice?: ClonedVoiceItem;
      clonedVoices?: ClonedVoiceItem[];
    }>("/admin/vieneu/clone-voice", {
      method: "POST",
      body: payload,
      silentError: true,
    });

    if (!res.ok || !res.data?.voice) {
      pushToast(
        `❌ Lỗi trích xuất giọng Clone: ${res.error || "Không trích xuất được giọng mẫu"}`,
        "error"
      );
      return;
    }

    const voice = res.data.voice;
    if (Array.isArray(res.data.clonedVoices)) {
      clonedVoices.value = res.data.clonedVoices;
    } else {
      clonedVoices.value = [voice, ...clonedVoices.value.filter((v) => v.id !== voice.id)];
    }
    setNavCount("vieneu", clonedVoices.value.length);

    settings.vieneuVoiceType = "cloned";
    settings.vieneuClonedVoiceId = voice.id;
    syncBatchLocalStorage();

    voiceNameInput.value = "";
    voiceUrlInput.value = "";
    selectedVoiceFile.value = null;
    if (voiceFileInputRef.value) voiceFileInputRef.value.value = "";

    pushToast(
      `🦜 Đã trích xuất & lưu giọng Clone [${voice.name}] (${voice.durationSec || 0}s${
        voice.denoised ? " · Đã khử nhiễu AI" : ""
      })!`,
      "success"
    );
  } finally {
    creatingVoice.value = false;
  }
}

async function selectClonedVoice(id: string) {
  await saveSettings({ vieneuVoiceType: "cloned", vieneuClonedVoiceId: id }, true);
  pushToast("⭐ Đã chọn làm giọng Clone mặc định cho Video AFF!", "success");
}

async function deleteClonedVoice(id: string) {
  const res = await request<{ ok?: boolean; clonedVoices?: ClonedVoiceItem[] }>(
    `/admin/vieneu/voices/${encodeURIComponent(id)}`,
    {
      method: "DELETE",
      silentError: true,
    }
  );
  if (!res.ok) {
    pushToast(`❌ Lỗi xóa giọng: ${res.error || "Lỗi không xác định"}`, "error");
    return;
  }
  clonedVoices.value = Array.isArray(res.data?.clonedVoices)
    ? res.data.clonedVoices
    : clonedVoices.value.filter((v) => v.id !== id);
  setNavCount("vieneu", clonedVoices.value.length);
  if (settings.vieneuClonedVoiceId === id) {
    settings.vieneuClonedVoiceId = clonedVoices.value[0]?.id || "";
  }
  syncBatchLocalStorage();
  pushToast("🗑 Đã xóa giọng Clone khỏi kho!", "success");
}

function previewSelectedBgm() {
  const track =
    bgmTracks.value.find((t) => t.id === settings.vieneuBgmTrackId) || bgmTracks.value[0];
  if (!track?.audioUrl) {
    pushToast("Không tìm thấy file âm thanh cho bản nhạc nền này.", "error");
    return;
  }
  bgmPreviewUrl.value = mediaUrl(track.audioUrl);
  nextTick(() => {
    bgmPreviewAudioRef.value?.play().catch(() => {});
  });
}

async function onBgmFileSelected(e: Event) {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;

  uploadingBgm.value = true;
  try {
    const dataUrl = await readFileAsDataUrl(file, "Không đọc được file nhạc nền");
    const res = await request<{
      ok?: boolean;
      track?: BgmTrackItem;
      bgmTracks?: BgmTrackItem[];
    }>("/admin/vieneu/bgm/upload", {
      method: "POST",
      body: {
        fileBase64: dataUrl,
        filename: file.name,
        name: file.name.replace(/\.[^.]+$/, ""),
      },
      silentError: true,
    });
    if (!res.ok || !res.data) {
      pushToast(`❌ Lỗi tải nhạc nền: ${res.error || "Lỗi không xác định"}`, "error");
      return;
    }
    if (Array.isArray(res.data.bgmTracks)) {
      bgmTracks.value = res.data.bgmTracks;
    }
    if (res.data.track?.id) {
      settings.vieneuBgmTrackId = res.data.track.id;
    }
    settings.vieneuBgmMode = "custom_bgm";
    settings.vieneuKeepBgm = true;
    pushToast(`🎵 Đã thêm nhạc nền riêng [${res.data.track?.name || file.name}]!`, "success");
  } catch (err) {
    pushToast(`❌ Lỗi tải nhạc nền: ${(err as Error).message}`, "error");
  } finally {
    uploadingBgm.value = false;
  }
}

async function runVoicePreview() {
  const text = previewText.value.trim();
  if (!text) {
    pushToast("Vui lòng nhập nội dung câu nói để nghe thử!", "error");
    return;
  }

  const previewSpeed = normalizeClientVoiceSpeed(settings.vieneuVoiceSpeed, 1.0);
  previewingVoice.value = true;
  previewMeta.value = `Đang tổng hợp giọng AI 48kHz mượt tự nhiên (${previewSpeed.toFixed(2)}x)...`;

  try {
    const res = await request<{
      ok?: boolean;
      audioUrl?: string;
      voiceLabel?: string;
      voiceSpeed?: number;
      durationSec?: number;
      sampleRate?: number;
      elapsedSec?: number;
    }>("/admin/vieneu/preview", {
      method: "POST",
      body: {
        text,
        voiceType: settings.vieneuVoiceType || "cloned",
        clonedVoiceId: settings.vieneuClonedVoiceId || "",
        presetVoice: settings.vieneuPresetVoice || "Ngọc Huyền",
        mode: settings.vieneuMode || "v3turbo",
        denoise: true,
        voiceSpeed: previewSpeed,
      },
      silentError: true,
    });

    if (!res.ok || !res.data?.audioUrl) {
      const msg = res.error || "Không tạo được file nghe thử";
      previewMeta.value = `❌ ${msg}`;
      pushToast(`❌ Lỗi đọc thử giọng Clone AI: ${msg}`, "error");
      return;
    }

    const d = res.data;
    previewAudioUrl.value = mediaUrl(d.audioUrl || "");
    previewMeta.value = `✅ ${d.voiceLabel || "Giọng AI"} · Tốc độ ${(
      d.voiceSpeed || previewSpeed
    ).toFixed(2)}x · ${d.durationSec || 0}s @ ${Math.round(
      (d.sampleRate || 48000) / 1000
    )}kHz (xử lý ${d.elapsedSec || 0}s)`;

    nextTick(() => {
      previewAudioRef.value?.play().catch(() => {});
    });
    pushToast(
      `🔊 Đã tạo giọng thử [${d.voiceLabel || "Giọng AI"} · ${previewSpeed.toFixed(2)}x] mượt tự nhiên!`,
      "success"
    );
  } finally {
    previewingVoice.value = false;
  }
}

onMounted(() => {
  loadVieneuStatus();
});

onUnmounted(() => {
  stopInstallPolling();
});
</script>
