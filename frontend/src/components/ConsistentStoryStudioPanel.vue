<template>
  <div v-if="open" class="cs-story-studio-panel">
    <div class="cs-story-head">
      <div class="cs-story-title-group">
        <span class="cs-story-badge-new">STORY STUDIO</span>
        <strong>🎬 Bộ Skill Story Studio — Kể Chuyện Lịch Sử &amp; Nhân Vật Đồng Nhất Toàn Trình</strong>
        <span class="cs-story-sub-hint">
          Từ Ý tưởng / Văn bản ➔ Mở đầu 3s vàng ➔ Khóa niên đại &amp; 3 Hệ mỹ thuật ➔ Khớp nhịp Thoại–Cảnh &amp; Xuất SCENE 1..N + .SRT
        </span>
      </div>
      <div class="cs-story-switches-bar">
        <label class="cs-story-switch-pill" title="Bật/Tắt bước Biên kịch lời bình & Mở đầu 3s thu hút">
          <input type="checkbox" v-model="switches.write" />
          <span>✍️ 1. Biên kịch &amp; Hook 3s</span>
        </label>
        <label class="cs-story-switch-pill" title="Bật/Tắt bước Tách phân cảnh hình ảnh, khóa niên đại/độ tuổi & hệ mỹ thuật">
          <input type="checkbox" v-model="switches.illustrate" />
          <span>🎨 2. Phân cảnh &amp; Mỹ thuật</span>
        </label>
        <label class="cs-story-switch-pill" title="Bật/Tắt bước Kiểm tra khớp nhịp Thoại–Hình, vận máy Push/Pull & tạo phụ đề .SRT / Timeline">
          <input type="checkbox" v-model="switches.draft" />
          <span>🎞️ 3. Cân nhịp &amp; Timeline .SRT</span>
        </label>
        <select
          v-model.number="cardCount"
          style="width: 108px; height: 28px; font-size: 11.2px; font-weight: 800; padding: 2px 6px"
          title="Số lượng phân cảnh (SCENE) muốn tách"
        >
          <option v-for="n in [4, 6, 8, 12, 15, 20, 24, 30]" :key="n" :value="n">Chia {{ n }} Ô</option>
        </select>
        <button type="button" class="btn btn-sm" title="Thu gọn bảng Story Studio" @click="$emit('close')">
          ✕
        </button>
      </div>
    </div>

    <div class="cs-story-controls-row">
      <div class="cs-story-field">
        <label class="field-label">🧭 Tuyến Kể Chuyện</label>
        <select v-model="track" @change="onTrackChange">
          <option value="historical_narrative">📜 Kể Chuyện Lịch Sử &amp; Sự Kiện Chiều Sâu</option>
          <option value="character_biography">👤 Kể Chuyện Nhân Vật Đời Thực &amp; Huyền Thoại</option>
        </select>
      </div>
      <div class="cs-story-field">
        <label class="field-label">🏛️ Cấu Trúc Mạch Truyện / Tập</label>
        <select v-model="structureId">
          <option value="t1_fate_flashback">T1 · Hồi Ức Vận Mệnh (Kết cục nghịch lý ➔ Bước ngoặt)</option>
          <option value="t2_dilemma_breakdown">T2 · Giải Mã Thế Kẹt (Hai ngả đường sinh tử ➔ Hệ quả)</option>
          <option value="t3_cross_era_compare">T3 · Đối Chiếu Chủ Đề Xuyên Thời Đại</option>
          <option value="t4_merit_reappraisal">T4 · Đánh Giá Lại Công Trạng &amp; Cái Giá Thực Tế</option>
          <option value="t5_artifact_heritage">T5 · Bí Ẩn Cổ Vật · Công Trình &amp; Di Sản</option>
          <option value="t6_folklore_legend">T6 · Dân Gian &amp; Truyền Thuyết Kỳ Ảo</option>
          <option value="bio_single">Chữ T · Nhân Vật Tập Đơn Trọn Vẹn (Đỉnh cao ➔ Biến cố ➔ Bản lĩnh)</option>
          <option value="bio_ep1">Series Tập 1/3 · Xuất Thân &amp; Đỉnh Cao Rực Rỡ</option>
          <option value="bio_ep2">Series Tập 2/3 · Đi Sâu Vào Biến Cố &amp; Cảnh Đời Thật</option>
          <option value="bio_ep3">Series Tập 3/3 · Vượt Nghịch Cảnh &amp; Di Sản Hậu Thế</option>
        </select>
      </div>
      <div class="cs-story-field">
        <label class="field-label">⚡ Công Thức Mở Đầu 3 Giây Vàng</label>
        <select v-model="hookType">
          <option value="auto_best">✨ Tự chọn Mở đầu 3s cuốn hút nhất</option>
          <option value="numbers_bomb">🔢 Loại A · Chuỗi Con Số &amp; Dấu Mốc Định Mệnh</option>
          <option value="destiny_duality">⚖️ Loại B · Hai Nửa Cuộc Đời Đối Lập</option>
          <option value="paradox_scene">⚡ Loại C · Khung Cảnh Nghịch Lý Hiện Trường</option>
          <option value="ending_first_question">🕯️ Loại D · Đặt Kết Cục Lên Đầu + Câu Hỏi Lớn</option>
          <option value="time_place_action">📍 Loại E · Thời Điểm · Địa Điểm · Hành Động Mở Màn</option>
          <option value="historical_mystery">❓ Truy Vấn Lịch Sử &amp; Lật Lại Nhận Định Cũ</option>
        </select>
      </div>
      <div class="cs-story-field">
        <label class="field-label">🎨 Hệ Mỹ Thuật Khóa Niên Đại</label>
        <select v-model="visualStyle">
          <option value="historical_realism">🏞️ Điện Ảnh Lịch Sử Tả Thực (Historical Realism)</option>
          <option value="historical_comic">🖌️ Tranh Truyện Sơn Dày Kịch Tính (Impasto Graphic)</option>
          <option value="monochrome_narrative">📷 Tư Liệu Đen Trắng Điện Ảnh (Monochrome 35mm)</option>
          <option value="keep_tool_style">🎬 Giữ theo Phong cách khóa đang chọn của Tool</option>
        </select>
      </div>
    </div>

    <div class="cs-quick-chips">
      <button
        v-for="p in QUICK_PRESETS"
        :key="p.label"
        type="button"
        class="cs-quick-chip"
        @click="applyQuickPreset(p)"
      >
        {{ p.label }}
      </button>
    </div>

    <div class="cs-story-body-grid">
      <!-- LEFT: TOPIC + MANUSCRIPT + 3 HOOK CANDIDATES -->
      <div class="cs-story-col">
        <input
          v-model="topic"
          type="text"
          style="height: 31px; font-size: 12px"
          placeholder="Nhập Tên nhân vật / Sự kiện lịch sử / Cốt truyện cần làm phim đồng nhất..."
        />
        <textarea
          v-model="manuscriptText"
          rows="4"
          style="font-size: 11.6px; min-height: 78px; resize: vertical"
          placeholder="(Tùy chọn) Dán sẵn bài viết / kịch bản lời bình dài vào đây: Story Studio sẽ tự chia đều cân đối từ câu đầu đến câu cuối qua N phân cảnh, khớp hình ảnh đúng câu thoại và căn nhịp đọc tự động..."
        />
        <div v-if="hookCandidates.length > 0" class="cs-story-hooks-rack">
          <div v-for="(h, idx) in hookCandidates" :key="idx" class="cs-story-hook-card">
            <div class="cs-story-hook-card-top">
              <span class="cs-story-hook-badge">{{ h.badgeVi || `Mở đầu #${idx + 1}` }}</span>
              <button
                type="button"
                class="btn btn-soft btn-sm"
                style="height: 22px; padding: 0 7px; font-size: 10.4px; font-weight: 800"
                @click="applyHookToScene1(h)"
              >
                ⚡ Áp vào Cảnh 1
              </button>
            </div>
            <div style="font-weight: 700; line-height: 1.38">"{{ h.hookDialogueVi || "" }}"</div>
            <div style="font-size: 10.6px; color: var(--text-muted)">
              🎥 Khung 0.0s: {{ h.visualOpeningVi || "" }}
            </div>
          </div>
        </div>
      </div>

      <!-- RIGHT: GENERATED STRUCTURED OUTPUT + PACING AUDIT + 1-CLICK PUSH -->
      <div class="cs-story-col">
        <textarea
          v-model="outputPreview"
          rows="5"
          spellcheck="false"
          style="font-family: Consolas, monospace; font-size: 11.2px; min-height: 110px; resize: vertical"
          placeholder="Kết quả Story Studio xuất chuẩn 100% Format Tool:
[CHARACTERS Description] ... [END CHARACTERS Description]
SCENE 1..N (Nhân vật · Giọng · Bối cảnh niên đại · Lời thoại cân nhịp · Khóa mạch nối · Prompt vận máy Push/Pull)..."
        />
        <div class="cs-story-pacing-bar">
          <span v-if="pacingSummary">
            ✅ <strong>Story Studio Pacing &amp; Khớp Thoại–Cảnh:</strong> {{ pacingSummary }}
          </span>
          <span v-else>
            ⏱️ Nhịp đọc &amp; Khớp Thoại–Cảnh: Sẵn sàng kiểm tra số từ / giây, khung 0.0s, vận máy Slow Push/Pull &amp; xuất phụ đề .SRT.
          </span>
        </div>
        <div class="row" style="gap: 6px; flex-wrap: wrap">
          <button
            type="button"
            class="btn btn-primary btn-sm"
            style="font-weight: 800"
            :disabled="generating"
            @click="runGenerate(false)"
          >
            {{ generating ? "⏳ Story Studio đang biên kịch & tách cảnh..." : "🎬 Tạo Kịch Bản & Phân Cảnh" }}
          </button>
          <button
            type="button"
            class="btn btn-soft btn-sm"
            :disabled="generatingHooks"
            title="Tạo nhanh 3 phương án Mở đầu 3 giây vàng khác nhau để chọn"
            @click="runGenerate(true)"
          >
            {{ generatingHooks ? "⏳ Đang tạo 3 Hook..." : "🎯 Gợi Ý 3 Mở Đầu (3s)" }}
          </button>
          <button
            type="button"
            class="btn btn-soft btn-sm"
            :disabled="auditing"
            title="Kiểm tra & tự động cân nhịp số từ lời thoại, khớp vận máy Push/Pull cho toàn bộ các Ô hiện tại"
            @click="auditCurrentCards"
          >
            {{ auditing ? "⏳ Đang cân nhịp..." : "⏱️ Cân Nhịp Các Ô Hiện Tại" }}
          </button>
          <button
            type="button"
            class="btn btn-soft btn-sm"
            title="Đổ toàn bộ bộ phân cảnh Story Studio xuống các Ô Video Đồng Nhất (Chờ bấm Chạy)"
            @click="pushToCards(false)"
          >
            📥 Đổ Vào Các Ô
          </button>
          <button
            type="button"
            class="btn btn-warn btn-sm"
            style="font-weight: 800"
            title="Đổ xuống các Ô Video Đồng Nhất và bắt đầu chạy tạo Video ngay"
            @click="pushToCards(true)"
          >
            🚀 Đổ Vào Ô &amp; Chạy Ngay
          </button>
          <button
            type="button"
            class="btn btn-sm"
            style="margin-left: auto"
            title="Tải file Phụ đề .SRT & Kế hoạch Timeline vận máy (.JSON) để dựng hậu kỳ"
            @click="exportSrtPlan"
          >
            ⬇ Xuất .SRT &amp; Timeline
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { reactive, ref } from "vue";
import { useAppState } from "../composables/useAppState";
import { useAuthStore } from "../composables/useAuthStore";
import { useStudioApi } from "../composables/useStudioApi";
import {
  extractRefBase64Safe,
  parseClientDiversePromptsToCards,
  type ConsistentCard,
  type ConsistentSettings,
  type MasterBackgroundProfile,
  type MasterCharacterProfile,
  type StoryStudioHookCandidate,
  type StoryStudioResult,
} from "../types/consistent";

const props = defineProps<{
  open: boolean;
  settings: ConsistentSettings;
  masterCharacters: MasterCharacterProfile[];
  masterBackgrounds: MasterBackgroundProfile[];
  cards: ConsistentCard[];
  voiceSpeed: number;
  compiledBible: string;
}>();

const emit = defineEmits<{
  (e: "close"): void;
  (e: "update-style-preset", style: string): void;
  (e: "apply-hook-dialogue", dialogue: string): void;
  (
    e: "apply-cards",
    payload: {
      cards: Partial<ConsistentCard>[];
      characterBible?: string;
      characterProfiles?: Partial<MasterCharacterProfile>[];
      autoRun: boolean;
    }
  ): void;
  (e: "apply-pacing-balance", updatedCards: Partial<ConsistentCard>[]): void;
}>();

const { request } = useStudioApi();
const { guardRunnableTask } = useAuthStore();
const { pushToast } = useAppState();

const QUICK_PRESETS = [
  {
    label: "📜 Lịch sử: Giải mã thế kẹt & Quyết sách bước ngoặt",
    track: "historical_narrative",
    structureId: "t2_dilemma_breakdown",
    visualStyle: "historical_comic",
    topic: "Cuộc cải cách táo bạo xoay chuyển vận mệnh quốc gia giữa vòng vây thế kẹt tứ phía",
  },
  {
    label: "👤 Nhân vật: Chân dung huyền thoại vượt giông bão",
    track: "character_biography",
    structureId: "bio_single",
    visualStyle: "monochrome_narrative",
    topic: "Chân dung người nghệ sĩ tài hoa đi qua giông bão thời cuộc vẫn giữ trọn nhân cách và di sản bất hủ",
  },
  {
    label: "🏛️ Cổ vật & Công trình: Bí ẩn kỹ thuật trăm năm",
    track: "historical_narrative",
    structureId: "t5_artifact_heritage",
    visualStyle: "historical_realism",
    topic: "Bí ẩn kỹ thuật chế tác công trình cổ đại đứng vững hàng thế kỷ trước thiên nhiên khắc nghiệt",
  },
  {
    label: "🕯️ Đời thực: Người mẹ 30 năm kiên định",
    track: "character_biography",
    structureId: "bio_ep1",
    visualStyle: "historical_realism",
    topic: "Hành trình người mẹ kiên cường âm thầm nuôi dưỡng ước mơ qua 30 năm thăng trầm",
  },
];

const switches = reactive({
  write: true,
  illustrate: true,
  draft: true,
});
const cardCount = ref(15);
const track = ref("historical_narrative");
const structureId = ref("t1_fate_flashback");
const hookType = ref("auto_best");
const visualStyle = ref("historical_realism");
const topic = ref("");
const manuscriptText = ref("");
const outputPreview = ref("");
const hookCandidates = ref<StoryStudioHookCandidate[]>([]);
const pacingSummary = ref("");
const lastResult = ref<StoryStudioResult | null>(null);

const generating = ref(false);
const generatingHooks = ref(false);
const auditing = ref(false);

function onTrackChange() {
  structureId.value = track.value === "character_biography" ? "bio_single" : "t1_fate_flashback";
  if (visualStyle.value !== "keep_tool_style") {
    visualStyle.value =
      track.value === "character_biography" ? "monochrome_narrative" : "historical_realism";
  }
}

function applyQuickPreset(p: (typeof QUICK_PRESETS)[number]) {
  track.value = p.track;
  structureId.value = p.structureId;
  visualStyle.value = p.visualStyle;
  topic.value = p.topic;
  runGenerate(false);
}

function applyHookToScene1(h: StoryStudioHookCandidate) {
  if (!h.hookDialogueVi) return;
  if (lastResult.value?.cards?.[0]) {
    lastResult.value.cards[0].dialogue = h.hookDialogueVi;
  }
  emit("apply-hook-dialogue", h.hookDialogueVi);
  pushToast(`⚡ Đã áp dụng Mở đầu 3s (${h.badgeVi || "Hook"}) vào Cảnh 1!`, "success");
}

async function runGenerate(hooksOnly: boolean): Promise<StoryStudioResult | null> {
  if (!guardRunnableTask()) return null;
  if (!topic.value.trim() && !manuscriptText.value.trim()) {
    pushToast("Vui lòng nhập Chủ đề / Nhân vật hoặc dán Văn bản kịch bản vào Story Studio!", "error");
    return null;
  }
  if (hooksOnly) generatingHooks.value = true;
  else generating.value = true;

  try {
    const res = await request<StoryStudioResult>("/admin/consistent/story-studio/generate", {
      method: "POST",
      body: {
        topic: topic.value.trim(),
        manuscriptText: manuscriptText.value.trim(),
        hooksOnly,
        track: track.value,
        structureId: structureId.value,
        hookType: hookType.value,
        visualStyle: visualStyle.value === "keep_tool_style" ? "" : visualStyle.value,
        stylePreset:
          visualStyle.value !== "keep_tool_style"
            ? visualStyle.value
            : props.settings.stylePreset || "cinematic_story",
        cardCount: Math.max(1, Math.min(30, Number(cardCount.value) || 15)),
        cardDuration: props.settings.duration || "10s",
        aspectRatio: props.settings.aspectRatio || "16:9",
        voiceSpeed: props.voiceSpeed || 1.0,
        characterBible: props.settings.characterBible || props.compiledBible || "",
        characterVoice: props.settings.voice || "female_young",
        characterVoiceNote: props.settings.characterVoiceNote || "",
        switches: { ...switches },
        masterCharacters: props.masterCharacters.slice(0, 6).map((c) => ({
          code: c.code,
          charName: c.charName,
          personality: c.personality,
          voice: c.voice,
          voiceNote: c.voiceNote,
          b64: extractRefBase64Safe(c),
          mime: c.mime || "image/png",
        })),
        masterBackgrounds: props.masterBackgrounds.slice(0, 6).map((b) => ({
          code: b.code,
          bgName: b.bgName,
        })),
      },
    });

    if (!res.ok || !res.data) return null;
    const data = res.data;

    if (Array.isArray(data.hookCandidates) && data.hookCandidates.length > 0) {
      hookCandidates.value = data.hookCandidates;
    }
    if (hooksOnly) {
      pushToast("🎯 Đã tạo 3 phương án Mở đầu 3 giây vàng — bấm [⚡ Áp vào Cảnh 1] để chọn!", "success");
      return data;
    }

    lastResult.value = data;
    outputPreview.value = data.reply || "";
    if (visualStyle.value !== "keep_tool_style") {
      emit("update-style-preset", visualStyle.value);
    }
    if (data.pacingReport?.summaryVi) {
      pacingSummary.value = data.pacingReport.summaryVi;
    }
    pushToast(
      `🎬 Story Studio đã xuất ${data.cards?.length || cardCount.value} SCENE đồng nhất chuẩn Format Tool kèm báo cáo nhịp đọc & phụ đề .SRT!`,
      "success"
    );
    return data;
  } finally {
    generating.value = false;
    generatingHooks.value = false;
  }
}

async function pushToCards(autoRun: boolean) {
  let txt = outputPreview.value.trim();
  if (!txt && !lastResult.value?.cards?.length) {
    const gen = await runGenerate(false);
    if (!gen) return;
    txt = outputPreview.value.trim() || gen.reply || "";
  }
  if (txt) {
    const parsed = parseClientDiversePromptsToCards(txt, "auto", props.settings.voice);
    if (parsed.cards.length > 0) {
      emit("apply-cards", {
        cards: parsed.cards,
        characterBible: parsed.characterBible || lastResult.value?.characterBible || "",
        characterProfiles: parsed.characterProfiles.length
          ? parsed.characterProfiles
          : lastResult.value?.characterProfiles || [],
        autoRun,
      });
      return;
    }
  }
  if (lastResult.value?.cards?.length) {
    emit("apply-cards", {
      cards: lastResult.value.cards,
      characterBible: lastResult.value.characterBible || "",
      characterProfiles: lastResult.value.characterProfiles || [],
      autoRun,
    });
  }
}

async function auditCurrentCards() {
  if (!guardRunnableTask()) return;
  const currentCards = props.cards.filter(
    (c) => String(c.prompt || c.dialogue || "").trim().length > 0
  );
  if (!currentCards.length) {
    pushToast("Chưa có nội dung trong các Ô Video Đồng Nhất để kiểm tra nhịp!", "error");
    return;
  }
  auditing.value = true;
  try {
    const res = await request<StoryStudioResult>("/admin/consistent/story-studio/check-pacing", {
      method: "POST",
      body: {
        cards: currentCards,
        cardDuration: props.settings.duration || "10s",
        aspectRatio: props.settings.aspectRatio || "16:9",
        voiceSpeed: props.voiceSpeed || 1.0,
        visualStyle: visualStyle.value === "keep_tool_style" ? "" : visualStyle.value,
        characterBible: props.settings.characterBible || "",
        autoBalance: true,
      },
    });
    if (!res.ok || !res.data) return;
    const data = res.data;
    lastResult.value = { ...(lastResult.value || {}), ...data };
    if (data.reply) outputPreview.value = data.reply;
    if (data.pacingReport?.summaryVi) pacingSummary.value = data.pacingReport.summaryVi;
    if (Array.isArray(data.cards)) {
      emit("apply-pacing-balance", data.cards);
    }
    pushToast(
      `⏱️ Đã cân nhịp lời thoại & vận máy Push/Pull (${data.pacingReport?.totalDurationSec || 0}s · ${data.pacingReport?.totalWords || 0} từ)!`,
      "success"
    );
  } finally {
    auditing.value = false;
  }
}

async function exportSrtPlan() {
  if (!lastResult.value?.srtText && !lastResult.value?.timelinePlan) {
    if (!guardRunnableTask()) return;
    const currentCards = props.cards.filter(
      (c) => String(c.prompt || c.dialogue || "").trim().length > 0
    );
    if (!currentCards.length) {
      pushToast("Hãy tạo kịch bản Story Studio hoặc nhập các Ô trước khi xuất .SRT & Timeline!", "error");
      return;
    }
    const res = await request<StoryStudioResult>("/admin/consistent/story-studio/check-pacing", {
      method: "POST",
      body: {
        cards: currentCards,
        cardDuration: props.settings.duration || "10s",
        aspectRatio: props.settings.aspectRatio || "16:9",
        voiceSpeed: props.voiceSpeed || 1.0,
        autoBalance: false,
      },
    });
    if (!res.ok || !res.data) return;
    lastResult.value = res.data;
    if (res.data.pacingReport?.summaryVi) pacingSummary.value = res.data.pacingReport.summaryVi;
  }

  const stamp = new Date().toISOString().slice(0, 10);
  const triggerDownload = (filename: string, content: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  if (lastResult.value?.srtText) {
    triggerDownload(
      `Story-Studio-Phu-De-${stamp}.srt`,
      lastResult.value.srtText,
      "text/plain;charset=utf-8"
    );
  }
  if (lastResult.value?.timelinePlan) {
    triggerDownload(
      `Story-Studio-Timeline-Plan-${stamp}.json`,
      JSON.stringify(lastResult.value.timelinePlan, null, 2),
      "application/json;charset=utf-8"
    );
  }
  pushToast("⬇ Đã tải file Phụ đề .SRT & Kế hoạch Timeline vận máy (.JSON) của Story Studio!", "success");
}
</script>
