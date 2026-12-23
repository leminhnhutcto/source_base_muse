<template>
  <div v-if="open" class="cs-ai-drawer">
    <!-- LEFT: CHATBOT ĐẠO DIỄN VIẾT PROMPT ĐỒNG NHẤT CHUẨN FORMAT TOOL -->
    <div class="cs-ai-panel">
      <div class="cs-ai-panel-head">
        <div class="cs-ai-panel-title">
          <span>🤖</span>
          <span>Chatbot Skill Tạo Prompt Phim Dài Chuẩn Format Tool</span>
        </div>
        <div class="row" style="gap: 5px">
          <select
            v-model.number="chatCardCount"
            style="width: 102px; height: 26px; font-size: 11px; font-weight: 800; padding: 2px 6px"
          >
            <option v-for="n in [4, 6, 8, 12, 15, 20, 30]" :key="n" :value="n">Chia {{ n }} Ô</option>
          </select>
          <button
            type="button"
            class="btn btn-sm"
            title="Xóa hội thoại Chatbot"
            @click="$emit('clear-chat')"
          >
            🧹
          </button>
        </div>
      </div>

      <div class="cs-skill-format-bar">
        <span class="badge badge-success" style="font-size: 10px; font-weight: 900; flex-shrink: 0">
          🎯 SKILL CHUẨN FORMAT TOOL
        </span>
        <select
          :value="settings.skillMode"
          style="flex: 1; min-width: 180px; height: 26px; font-size: 11.2px; font-weight: 800; padding: 2px 6px"
          title="Chọn chế độ Skill Đạo Diễn: luôn xuất đúng 100% cấu trúc [CHARACTERS Description] + SCENE 1..N"
          @change="$emit('update-skill-mode', ($event.target as HTMLSelectElement).value)"
        >
          <option value="film_long_continuity">
            🎬 Skill Phim Dài Đồng Nhất Toàn Bộ (Khóa NV · Thoại · Mạch Nối Cuối=Đầu)
          </option>
          <option value="story_studio_history">
            📜 Story Studio: Kể Chuyện Lịch Sử &amp; Sự Kiện (Khóa Niên Đại · Khớp Thoại–Cảnh)
          </option>
          <option value="story_studio_biography">
            👤 Story Studio: Kể Chuyện Nhân Vật &amp; Huyền Thoại (Hook 3s · Cấu Trúc Chữ T)
          </option>
          <option value="muse_native_6layer">
            ⚡ Skill Muse Native 6 Tầng (Chuẩn Kho 126 Mẫu Thực Chiến)
          </option>
          <option value="dialogue_drama">
            🎭 Skill Phim Thoại Đa Nhân Vật (Khóa Tính Cách &amp; Giọng Riêng Từng NV)
          </option>
          <option value="youtube_story_doc">
            📺 Skill YouTube Kể Chuyện / Phim Tài Liệu Dài Đồng Nhất
          </option>
          <option value="animation_3d_anime">
            🧚 Skill Hoạt Hình 3D / Anime Điện Ảnh Khóa Mạch Nối
          </option>
        </select>
        <button
          type="button"
          class="btn btn-soft btn-sm"
          style="height: 26px; padding: 0 8px; font-size: 10.8px; font-weight: 800"
          title="Xem & chèn mẫu cấu trúc Prompt chuẩn Format của Tool vào trình nhập nhanh"
          @click="$emit('open-format-sample')"
        >
          📋 Mẫu Format
        </button>
      </div>

      <div class="cs-quick-chips">
        <button
          v-for="chip in CHAT_PRESETS"
          :key="chip.label"
          type="button"
          class="cs-quick-chip"
          @click="sendChat(chip.prompt)"
        >
          {{ chip.label }}
        </button>
      </div>

      <div ref="chatBoxRef" class="cs-chat-thread">
        <div
          v-if="!chatHistory.length"
          style="font-size: 11.4px; color: var(--text-muted); padding: 6px 4px"
        >
          🎯 <strong>Skill Tạo Prompt Chuẩn Format Tool:</strong> Nhập ý tưởng phim dài / nhân vật / bối cảnh — Chatbot tự động xuất chuẩn <code>[CHARACTERS Description]</code> (khóa Tính cách &amp; Giọng từng NV) + <code>SCENE 1..N</code> (Nhân vật · Giọng · Bối cảnh · Lời thoại · Khóa mạch nối Cuối=Đầu)!
        </div>

        <template v-for="(m, idx) in chatHistory" :key="m.id || idx">
          <div v-if="m.role === 'user'" class="cs-chat-msg user">
            <strong>Bạn:</strong> {{ m.content }}
          </div>
          <div v-else class="cs-chat-msg assistant">
            <div>
              <strong>🎬 Skill Đạo Diễn AI:</strong>
              {{ m.content.length > 820 ? m.content.slice(0, 820) + "\n...(Đã xuất đầy đủ cấu trúc chuẩn Format Tool cho toàn bộ các SCENE)" : m.content }}
            </div>
            <div v-if="m.cards && m.cards.length > 0" class="cs-chat-msg-actions">
              <button
                type="button"
                class="btn btn-primary btn-sm"
                @click="applyChatMessage(m, false)"
              >
                📥 Đổ {{ m.cards.length }} SCENE vào các Ô
              </button>
              <button
                type="button"
                class="btn btn-warn btn-sm"
                @click="applyChatMessage(m, true)"
              >
                🚀 Đổ vào Ô &amp; Chạy Ngay
              </button>
              <button
                type="button"
                class="btn btn-soft btn-sm"
                title="Sao chép trọn bộ Prompt chuẩn Format Tool"
                @click="copyChatMessage(m)"
              >
                📋 Copy Format
              </button>
            </div>
          </div>
        </template>
      </div>

      <div class="row" style="gap: 6px">
        <input
          v-model="chatInput"
          type="text"
          style="flex: 1; height: 32px; font-size: 12px"
          placeholder="Nhập cốt truyện phim dài / nhân vật / bối cảnh để Skill xuất trọn bộ Prompt chuẩn Format Tool..."
          @keydown.enter.prevent="sendChat()"
        />
        <button
          type="button"
          class="btn btn-primary btn-sm"
          style="height: 32px; padding: 0 12px; font-weight: 800"
          :disabled="sendingChat"
          @click="sendChat()"
        >
          {{ sendingChat ? "⏳ Skill đang viết..." : "✨ Skill Tạo Prompt" }}
        </button>
      </div>
    </div>

    <!-- RIGHT: PHÂN TÍCH VIDEO TỪ LINK -> RA BỘ PROMPT NHẬP VÀO CHẠY -->
    <div class="cs-ai-panel">
      <div class="cs-ai-panel-head">
        <div class="cs-ai-panel-title">
          <span>⚡</span>
          <span>Tách Bố Cục Video Từ Link ➔ Xuất Bộ Mô Tả Đồng Nhất</span>
        </div>
        <span class="badge badge-success" style="font-size: 10px">CHUẨN FORMAT TOOL</span>
      </div>

      <div class="row" style="gap: 6px">
        <input
          v-model="cloneUrl"
          type="text"
          style="flex: 1; height: 31px; font-size: 12px"
          placeholder="Dán link YouTube / TikTok / Facebook / IG / Shopee cần Clone ra bộ Prompt..."
        />
        <button
          type="button"
          class="btn btn-soft btn-sm"
          style="height: 31px"
          title="Dán link từ bộ nhớ tạm"
          @click="pasteCloneUrl"
        >
          📋 Dán
        </button>
        <button
          type="button"
          class="btn btn-soft btn-sm"
          style="height: 31px"
          title="Chọn file video .MP4 có sẵn trên máy để bóc tách ra bộ Prompt đồng nhất"
          @click="localVideoInputRef?.click()"
        >
          📁 File MP4
        </button>
        <input
          ref="localVideoInputRef"
          type="file"
          accept="video/mp4,video/*"
          style="display: none"
          @change="onLocalVideoPicked"
        />
      </div>

      <div class="row" style="gap: 6px">
        <input
          v-model="cloneCustomNote"
          type="text"
          style="flex: 1; height: 29px; font-size: 11.8px"
          placeholder="Biến tấu thêm (VD: Thay bằng dàn nhân vật của mình, chuyển sang hoạt hình 3D / điện ảnh...)"
        />
        <select
          v-model.number="cloneTargetCards"
          style="width: 136px; height: 29px; font-size: 11px; font-weight: 800; padding: 2px 6px"
        >
          <option :value="15">Chia chuẩn 15 Ô</option>
          <option :value="0">Tự chia theo độ dài</option>
          <option :value="4">Chia chuẩn 4 Ô</option>
          <option :value="6">Chia chuẩn 6 Ô</option>
          <option :value="8">Chia chuẩn 8 Ô</option>
          <option :value="10">Chia chuẩn 10 Ô</option>
          <option :value="12">Chia chuẩn 12 Ô</option>
          <option :value="20">Chia chuẩn 20 Ô</option>
        </select>
      </div>

      <textarea
        v-model="clonedPreview"
        rows="4"
        spellcheck="false"
        style="font-family: Consolas, monospace; font-size: 11.2px; min-height: 92px; resize: vertical"
        placeholder="[CHARACTERS Description]
- NV1 (Tên): Ngoại hình & Trang phục | Tính cách: ... | Giọng nói: ...
[END CHARACTERS Description]

SCENE 1: short title
Nhân vật: NV1
Giọng: Nữ miền Bắc
Bối cảnh: ...
Lời thoại: &quot;...&quot;
Khóa mạch nối: Mở đầu ... -> Cuối cảnh ...
prompt 1..."
      />

      <div class="row" style="gap: 6px; flex-wrap: wrap">
        <button
          type="button"
          class="btn btn-primary btn-sm"
          style="font-weight: 800"
          :disabled="cloningLink"
          @click="runLinkCloneSkill(null)"
        >
          {{ cloningLink ? "⏳ Đang phân tích cảnh video & viết bộ Prompt..." : "⚡ Quét Link ➔ Xuất Bộ Prompt" }}
        </button>
        <button
          type="button"
          class="btn btn-soft btn-sm"
          title="Đổ toàn bộ bộ Prompt ở ô trên xuống các Ô Video Đồng Nhất"
          @click="pushClonedToCards(false)"
        >
          📥 Đổ Vào Các Ô
        </button>
        <button
          type="button"
          class="btn btn-warn btn-sm"
          style="font-weight: 800"
          title="Đổ bộ Prompt xuống các Ô và tự động bấm Chạy tạo Video ngay"
          @click="pushClonedToCards(true)"
        >
          🚀 Đổ Vào Ô &amp; Chạy Ngay
        </button>
        <button
          type="button"
          class="btn btn-sm"
          style="margin-left: auto"
          title="Copy toàn bộ bộ Prompt"
          @click="copyClonedPrompts"
        >
          📋 Copy
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { nextTick, ref, watch } from "vue";
import { useAppState } from "../composables/useAppState";
import { useAuthStore } from "../composables/useAuthStore";
import { useStudioApi } from "../composables/useStudioApi";
import {
  extractRefBase64Safe,
  parseClientDiversePromptsToCards,
  type ConsistentCard,
  type ConsistentChatMessage,
  type ConsistentSettings,
  type MasterBackgroundProfile,
  type MasterCharacterProfile,
} from "../types/consistent";

const props = defineProps<{
  open: boolean;
  settings: ConsistentSettings;
  masterCharacters: MasterCharacterProfile[];
  masterBackgrounds: MasterBackgroundProfile[];
  chatHistory: ConsistentChatMessage[];
  compiledBible: string;
}>();

const emit = defineEmits<{
  (e: "update-skill-mode", mode: string): void;
  (e: "open-format-sample"): void;
  (e: "clear-chat"): void;
  (e: "append-chat", msg: ConsistentChatMessage): void;
  (e: "update-character-bible", bible: string): void;
  (
    e: "apply-cards",
    payload: {
      cards: Partial<ConsistentCard>[];
      characterBible?: string;
      characterProfiles?: Partial<MasterCharacterProfile>[];
      autoRun: boolean;
    }
  ): void;
}>();

const { request } = useStudioApi();
const { guardRunnableTask } = useAuthStore();
const { pushToast } = useAppState();

const CHAT_PRESETS = [
  {
    label: "🧚 Hoạt hình 3D Rừng Xanh (15 Ô)",
    prompt:
      "Viết kịch bản 15 cảnh phim hoạt hình 3D nhóm bạn thám hiểm rừng xanh khôi phục Trái Tim Rừng, khóa tính cách & giọng từng nhân vật, lời thoại từng cảnh và khóa mạch nối cuối cảnh trước = mở đầu cảnh sau",
  },
  {
    label: "🎬 Phim Dài 2 NV Đối Thoại (15 Ô)",
    prompt:
      "Viết 15 cảnh phim dài điện ảnh YouTube 2 nhân vật chính hành trình khám phá hòn đảo cổ đại bí ẩn, có lời thoại đối đáp, bối cảnh và khóa mạch nối liền mạch từng cảnh",
  },
  {
    label: "📜 Lịch Sử / Tài Liệu YT (15 Ô)",
    prompt:
      "Viết 15 cảnh phim kể chuyện lịch sử hào hùng Việt Nam góc máy điện ảnh hoành tráng, khóa nhân vật, giọng thuyết minh, bối cảnh và mạch nối liên hoàn",
  },
  {
    label: "⛩️ Anime Điện Ảnh (8 Ô)",
    prompt:
      "Viết 8 cảnh phim Anime giả tưởng thiếu niên thức tỉnh sức mạnh bảo vệ thành phố lúc hoàng hôn, khóa nhận diện nhân vật, lời thoại và mạch nối cuối=đầu",
  },
];

const chatCardCount = ref(15);
const chatInput = ref("");
const sendingChat = ref(false);
const chatBoxRef = ref<HTMLDivElement | null>(null);

const cloneUrl = ref("");
const cloneCustomNote = ref("");
const cloneTargetCards = ref(15);
const clonedPreview = ref("");
const cloningLink = ref(false);
const localVideoInputRef = ref<HTMLInputElement | null>(null);
const lastClonedResult = ref<{
  cards?: Partial<ConsistentCard>[];
  characterBible?: string;
  formattedText?: string;
  sourceMeta?: { shotCount?: number };
} | null>(null);

watch(
  () => props.chatHistory.length,
  async () => {
    await nextTick();
    if (chatBoxRef.value) {
      chatBoxRef.value.scrollTop = chatBoxRef.value.scrollHeight;
    }
  }
);

async function sendChat(overrideMsg = "") {
  if (!guardRunnableTask()) return;
  const msg = String(overrideMsg || chatInput.value || "").trim();
  if (!msg) {
    pushToast("Vui lòng nhập ý tưởng phim dài / nhân vật / bối cảnh cho Chatbot Skill!", "error");
    return;
  }
  if (!overrideMsg) chatInput.value = "";
  const count = Math.max(1, Math.min(30, Number(chatCardCount.value) || 15));

  emit("append-chat", {
    id: `u_${Date.now()}`,
    role: "user",
    content: msg,
  });

  sendingChat.value = true;
  try {
    const res = await request<{
      reply?: string;
      cards?: Partial<ConsistentCard>[];
      characterBible?: string;
      characterProfiles?: Partial<MasterCharacterProfile>[];
    }>("/admin/consistent/chatbot", {
      method: "POST",
      body: {
        message: msg,
        cardCount: count,
        cardDuration: props.settings.duration || "10s",
        aspectRatio: props.settings.aspectRatio || "16:9",
        stylePreset: props.settings.stylePreset || "cinematic_story",
        skillMode: props.settings.skillMode || "film_long_continuity",
        characterBible: props.settings.characterBible || props.compiledBible || "",
        characterVoice: props.settings.voice || "female_young",
        characterVoiceNote: props.settings.characterVoiceNote || "",
        history: props.chatHistory.slice(-6),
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

    if (!res.ok || !res.data) {
      emit("append-chat", {
        id: `err_${Date.now()}`,
        role: "assistant",
        content: `❌ Lỗi viết kịch bản: ${res.error || "Không kết nối được máy chủ"}`,
      });
      return;
    }

    emit("append-chat", {
      id: `a_${Date.now()}`,
      role: "assistant",
      content: res.data.reply || "",
      cards: res.data.cards || [],
      characterBible: res.data.characterBible || "",
      characterProfiles: res.data.characterProfiles || [],
    });

    if (res.data.characterBible && !props.settings.characterBible.trim()) {
      emit("update-character-bible", res.data.characterBible);
    }

    pushToast(
      `🎯 Chatbot Skill đã xuất chuẩn Format Tool (${res.data.cards?.length || count} SCENE gồm Nhân vật · Giọng · Thoại · Bối cảnh · Khóa mạch nối)!`,
      "success"
    );
  } finally {
    sendingChat.value = false;
  }
}

function applyChatMessage(m: ConsistentChatMessage, autoRun: boolean) {
  if (!m.cards?.length) return;
  emit("apply-cards", {
    cards: m.cards,
    characterBible: m.characterBible || "",
    characterProfiles: m.characterProfiles || [],
    autoRun,
  });
}

async function copyChatMessage(m: ConsistentChatMessage) {
  if (!m.content) return;
  await window.megaToolApi.copyText(m.content);
  pushToast("📋 Đã sao chép trọn bộ Prompt chuẩn Format Tool!", "success");
}

async function pasteCloneUrl() {
  try {
    const clip = await navigator.clipboard.readText();
    if (clip) {
      cloneUrl.value = clip.trim();
      pushToast("📋 Đã dán Link Video!", "info");
    }
  } catch {
    pushToast("Vui lòng nhấn Ctrl+V trực tiếp vào ô Link.", "info");
  }
}

async function onLocalVideoPicked(e: Event) {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;
  if (file.size > 120 * 1024 * 1024) {
    pushToast("Vui lòng chọn file video mẫu dưới 120MB!", "error");
    return;
  }
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Không đọc được file video"));
    reader.readAsDataURL(file);
  });
  await runLinkCloneSkill({ fileBase64: dataUrl, filename: file.name });
}

async function runLinkCloneSkill(localFile: { fileBase64: string; filename: string } | null) {
  if (!guardRunnableTask()) return;
  const url = cloneUrl.value.trim();
  if (!localFile && !url) {
    pushToast("Vui lòng dán Link Video (YouTube, TikTok, FB, IG, Shopee) hoặc chọn File MP4!", "error");
    return;
  }
  cloningLink.value = true;
  try {
    const res = await request<{
      cards?: Partial<ConsistentCard>[];
      characterBible?: string;
      formattedText?: string;
      sourceMeta?: { shotCount?: number };
    }>("/admin/consistent/clone-link-to-prompts", {
      method: "POST",
      body: {
        url: localFile ? "" : url,
        fileBase64: localFile?.fileBase64 || "",
        filename: localFile?.filename || "",
        customNote: cloneCustomNote.value.trim(),
        targetCardCount: Number(cloneTargetCards.value) || 0,
        cardDuration: props.settings.duration || "10s",
        aspectRatio: props.settings.aspectRatio || "16:9",
        stylePreset: props.settings.stylePreset || "cinematic_story",
        characterBible: props.settings.characterBible || "",
        masterCharacters: props.masterCharacters
          .slice(0, 4)
          .map((c) => ({ b64: extractRefBase64Safe(c), mime: c.mime || "image/png" }))
          .filter((c) => c.b64),
      },
    });
    if (!res.ok || !res.data) return;
    lastClonedResult.value = res.data;
    clonedPreview.value = res.data.formattedText || "";
    if (res.data.characterBible) {
      emit("update-character-bible", res.data.characterBible);
    }
    pushToast(
      `⚡ Skill Clone đã xuất ${res.data.cards?.length || 0} SCENE chuẩn Format Tool từ video (${res.data.sourceMeta?.shotCount || 0} cảnh gốc)!`,
      "success"
    );
  } finally {
    cloningLink.value = false;
  }
}

async function pushClonedToCards(autoRun: boolean) {
  if (!clonedPreview.value.trim() && !lastClonedResult.value?.cards?.length) {
    if (cloneUrl.value.trim()) {
      await runLinkCloneSkill(null);
    }
  }
  const latestTxt = clonedPreview.value.trim();
  if (latestTxt) {
    const parsed = parseClientDiversePromptsToCards(latestTxt, "auto", props.settings.voice);
    if (parsed.cards.length > 0) {
      emit("apply-cards", {
        cards: parsed.cards,
        characterBible: parsed.characterBible || lastClonedResult.value?.characterBible || "",
        characterProfiles: parsed.characterProfiles,
        autoRun,
      });
      return;
    }
  }
  if (lastClonedResult.value?.cards?.length) {
    emit("apply-cards", {
      cards: lastClonedResult.value.cards,
      characterBible: lastClonedResult.value.characterBible || "",
      autoRun,
    });
  } else {
    pushToast("Chưa có bộ Prompt nào từ Link Video để đổ vào Ô!", "error");
  }
}

async function copyClonedPrompts() {
  if (!clonedPreview.value.trim()) {
    pushToast("Chưa có nội dung Prompt để sao chép!", "error");
    return;
  }
  await window.megaToolApi.copyText(clonedPreview.value);
  pushToast("📋 Đã sao chép trọn bộ Prompt Đồng Nhất!", "success");
}
</script>
