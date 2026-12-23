<template>
  <div v-if="open" class="modal-backdrop" @click.self="$emit('close')">
    <div class="modal-box" style="max-width: 1180px; width: 96vw; max-height: 92vh">
      <div class="muse-reset-modal-header">
        <div class="muse-reset-header-left">
          <span class="muse-reset-header-badge">📚</span>
          <div>
            <div class="muse-reset-header-title">
              KHO 126 PROMPT MẪU VIRAL &amp; SKILL ĐẠO DIỄN PROMPT CHUẨN MUSE 6 TẦNG
            </div>
            <div class="muse-reset-header-sub">
              Tích hợp trọn bộ <strong>115 Mẫu Muse Video + 11 Mẫu Muse Image</strong> (10 Chủ đề · Có ảnh minh họa Offline) kèm
              <strong>6 Skill Viết &amp; Biến Tấu Prompt Chuẩn Muse Thực Chiến</strong>
            </div>
          </div>
        </div>
        <button class="btn btn-sm" type="button" @click="$emit('close')">✕ Đóng</button>
      </div>

      <!-- ZONE 1: 6-LAYER NATIVE MUSE SKILL DIRECTOR & ACTIVE PROMPT WORKBENCH -->
      <div class="mpl-skill-workbench">
        <div class="mpl-skill-top-row">
          <span class="badge badge-success" style="font-weight: 900">⚡ SKILL VIẾT &amp; BIẾN TẤU PROMPT MUSE</span>
          <select v-model="skillId" style="flex: 1.4; min-width: 220px; padding: 5px 8px; font-weight: 700">
            <option value="muse_native_video">🎬 Skill Muse Video Thực Chiến 6 Tầng (Chuẩn Siêu Thực 1x)</option>
            <option value="muse_selfie_pov_vlog">📱 Skill Selfie Vlog &amp; POV Tương Tác Một Cú Máy (One-Take)</option>
            <option value="muse_outfit_transition">👗 Skill Biến Hình &amp; Thay Trang Phục Hard-Cut Chuẩn Khung</option>
            <option value="muse_dance_beat_sync">💃 Skill Vũ Đạo &amp; Nhịp Beat BPM Không Lặp Động Tác</option>
            <option value="muse_fpv_cinematic">🏔️ Skill FPV Drone &amp; Điện Ảnh Hoài Niệm 24fps</option>
            <option value="muse_native_image">🖼️ Skill Muse Image Siêu Thực (E-Commerce / Chân Dung / Poster)</option>
          </select>
          <select v-model="skillRatio" style="width: 112px; padding: 5px 6px; font-weight: 700">
            <option value="9:16">9:16 Dọc</option>
            <option value="16:9">16:9 Ngang</option>
            <option value="1:1">1:1 Vuông</option>
            <option value="4:3">4:3 Cổ điển</option>
            <option value="3:4">3:4 Chân dung</option>
          </select>
          <select v-model="skillDuration" style="width: 96px; padding: 5px 6px; font-weight: 700">
            <option value="5s">5 giây</option>
            <option value="10s">10 giây</option>
            <option value="15s">15 giây</option>
            <option value="30s">30 giây</option>
          </select>
          <label class="auto-reset-pill-toggle" style="padding: 3px 8px; font-size: 11px">
            <input type="checkbox" v-model="lockFirstFrame" />
            <span>🔒 Khóa Ảnh Đầu</span>
          </label>
        </div>

        <div class="mpl-skill-inputs-row">
          <input
            v-model="skillIdea"
            type="text"
            style="flex: 1.45; min-width: 220px; height: 32px; font-size: 12px"
            placeholder="Nhập ý tưởng mới hoặc cách biến tấu mẫu đang chọn (VD: Đổi thành cô gái Việt mặc áo dài dạo phố cổ Hội An)..."
            @keydown.enter.prevent="runSkill('single')"
          />
          <input
            v-model="skillDialogue"
            type="text"
            style="flex: 0.9; min-width: 170px; height: 32px; font-size: 11.8px"
            placeholder="Lời thoại Tiếng Việt (Tùy chọn)..."
          />
          <button
            type="button"
            class="btn btn-primary btn-sm"
            style="height: 32px; font-weight: 800"
            :disabled="runningSkill"
            @click="runSkill('single')"
          >
            {{ runningSkill ? "⏳ Skill đang viết..." : "✨ Chạy Skill Viết Prompt" }}
          </button>
          <button
            type="button"
            class="btn btn-soft btn-sm"
            style="height: 32px; font-weight: 800"
            :disabled="runningSkill"
            @click="runSkill('consistent_scenes')"
          >
            🎬 Xuất Bộ SCENE Đồng Nhất
          </button>
        </div>

        <div class="col" style="gap: 5px">
          <div class="row" style="justify-content: space-between">
            <div class="row" style="gap: 6px">
              <span style="font-size: 11.4px; font-weight: 800; color: var(--accent)">
                📝 Prompt Đang Xem / Đã Tạo Bằng Skill:
              </span>
              <span class="badge">{{ activeTitleBadge }}</span>
              <button
                v-if="activeBaseTemplate"
                type="button"
                class="btn btn-xs"
                @click="clearBaseTemplate"
              >
                ✕ Bỏ mẫu gốc
              </button>
            </div>
            <div class="row" style="gap: 5px">
              <button type="button" class="btn btn-soft btn-xs" @click="copyActive">📋 Copy</button>
              <button type="button" class="btn btn-primary btn-xs" @click="pushActive('batch')">
                📥 Đưa Vào Tạo Video (Chờ chạy)
              </button>
              <button type="button" class="btn btn-soft btn-xs" @click="pushActive('consistent')">
                🎞️ Đưa Vào Video Đồng Nhất
              </button>
              <button type="button" class="btn btn-soft btn-xs" @click="pushActive('images')">
                🖼️ Đưa Vào Tạo Ảnh AI
              </button>
            </div>
          </div>
          <textarea
            v-model="activePromptText"
            rows="4"
            spellcheck="false"
            style="font-family: Consolas, monospace; font-size: 11.4px; line-height: 1.44; min-height: 76px"
            placeholder="Bấm [👁 Xem / Biến tấu] trên bất kỳ mẫu nào bên dưới hoặc nhập ý tưởng rồi bấm [✨ Chạy Skill Viết Prompt]..."
          />
        </div>
      </div>

      <!-- ZONE 2: SEARCH, FILTERS, TOPIC TABS & BULK SELECTION -->
      <div class="mpl-filter-toolbar">
        <div class="row" style="gap: 7px">
          <input
            v-model="searchQuery"
            type="text"
            style="flex: 1; min-width: 210px; height: 31px; font-size: 12px"
            placeholder="🔍 Tìm nhanh trong 126 mẫu (VD: selfie, biến hình, vũ đạo, POV, retro 1994, FPV, son môi, poster)..."
          />
          <div class="cs-filter-pills">
            <button
              type="button"
              class="cs-pill-btn"
              :class="{ active: kindFilter === 'all' }"
              @click="kindFilter = 'all'"
            >
              Tất cả ({{ allPrompts.length }})
            </button>
            <button
              type="button"
              class="cs-pill-btn"
              :class="{ active: kindFilter === 'video' }"
              @click="kindFilter = 'video'"
            >
              🎬 Video ({{ videoCount }})
            </button>
            <button
              type="button"
              class="cs-pill-btn"
              :class="{ active: kindFilter === 'image' }"
              @click="kindFilter = 'image'"
            >
              🖼️ Ảnh AI ({{ imageCount }})
            </button>
            <button
              type="button"
              class="cs-pill-btn"
              :class="{ active: kindFilter === 'first_frame' }"
              @click="kindFilter = 'first_frame'"
            >
              🔒 Khóa Ảnh Đầu ({{ firstFrameCount }})
            </button>
          </div>
          <select v-model="ratioFilter" style="width: 140px; height: 31px; padding: 2px 6px; font-weight: 700">
            <option value="all">📐 Mọi tỉ lệ</option>
            <option value="9:16">9:16 Dọc</option>
            <option value="16:9">16:9 Ngang</option>
            <option value="other">1:1 · 4:3 · 3:4</option>
          </select>
        </div>

        <div class="mpl-topic-pills">
          <button
            type="button"
            class="cs-pill-btn"
            :class="{ active: topicFilter === 'all' }"
            @click="topicFilter = 'all'"
          >
            Tất cả chủ đề
          </button>
          <button
            v-for="tp in topics"
            :key="tp.id"
            type="button"
            class="cs-pill-btn"
            :class="{ active: topicFilter === tp.id }"
            @click="topicFilter = tp.id"
          >
            {{ tp.label }} ({{ tp.count }})
          </button>
        </div>

        <div class="mpl-bulk-selection-bar">
          <div class="row" style="gap: 6px">
            <span style="font-size: 11.5px; font-weight: 800">
              Đang hiển thị <strong>{{ filteredPrompts.length }}</strong> mẫu · Đã tích chọn:
              <strong style="color: var(--accent)">{{ selectedSlugs.size }}</strong>
            </span>
            <button type="button" class="btn btn-soft btn-xs" @click="selectAllFiltered">
              ☑ Chọn tất cả đang lọc
            </button>
            <button type="button" class="btn btn-xs" @click="clearSelection">☐ Bỏ chọn</button>
          </div>
          <div class="row" style="gap: 6px">
            <button type="button" class="btn btn-primary btn-xs" @click="pushSelected('batch')">
              📥 Đẩy Đã Chọn ➔ Tạo Video Hàng Loạt
            </button>
            <button type="button" class="btn btn-soft btn-xs" @click="pushSelected('consistent')">
              🎞️ Đẩy Đã Chọn ➔ Ô Video Đồng Nhất
            </button>
            <button type="button" class="btn btn-soft btn-xs" @click="pushSelected('images')">
              🖼️ Đẩy Đã Chọn ➔ Tạo Ảnh AI
            </button>
          </div>
        </div>
      </div>

      <!-- ZONE 3: GALLERY CARDS GRID -->
      <div v-if="loadingLib" class="empty-state">⏳ Đang tải Kho 126 Prompt Mẫu Muse...</div>
      <div v-else-if="filteredPrompts.length === 0" class="empty-state">
        Không tìm thấy mẫu Prompt nào phù hợp bộ lọc.
      </div>
      <div v-else class="mpl-cards-grid">
        <div
          v-for="item in filteredPrompts"
          :key="item.slug"
          class="mpl-card"
          :class="{
            'is-selected': selectedSlugs.has(item.slug),
            'is-active-template': activeBaseTemplate?.slug === item.slug,
          }"
        >
          <div class="mpl-card-thumb-wrap" @click="inspectTemplate(item)">
            <img
              v-if="item.thumbUrl || item.thumb"
              :src="mediaUrl(item.thumbUrl || item.thumb || '')"
              :alt="item.titleVi"
              loading="lazy"
            />
            <input
              type="checkbox"
              class="mpl-card-chk"
              :checked="selectedSlugs.has(item.slug)"
              @click.stop
              @change="toggleSelect(item.slug)"
            />
            <div class="mpl-card-badges">
              <span
                class="mpl-badge"
                :class="item.kind === 'image' ? 'kind-image' : 'kind-video'"
              >
                {{ item.kind === "image" ? "🖼️ Ảnh" : `🎞️ ${item.duration || "10s"}` }}
              </span>
              <span v-if="item.ratio" class="mpl-badge">{{ item.ratio }}</span>
              <span v-if="item.hasFirstFrameLock || item.firstFrameLock" class="mpl-badge first-frame">
                🔒 Ảnh 1
              </span>
            </div>
            <div v-if="item.kind !== 'image'" class="mpl-play-overlay" aria-hidden="true">
              ▶
            </div>
          </div>

          <div class="mpl-card-body">
            <div class="mpl-card-topic">
              {{ item.topicIcon ? `${item.topicIcon} ` : "" }}{{ item.topicTitleVi || item.topicLabel || "Mẫu Muse" }}
            </div>
            <div class="mpl-card-title-vi" :title="item.titleVi || item.titleEn">
              {{ item.titleVi || item.titleEn }}
            </div>
            <div v-if="item.titleEn" class="mpl-card-title-en" :title="item.titleEn">
              {{ item.titleEn }}
            </div>
            <div class="mpl-card-snippet" :title="item.promptEn || item.prompt">
              {{ (item.promptEn || item.prompt || "").slice(0, 140) }}
            </div>
            <div class="mpl-card-actions">
              <button
                type="button"
                class="btn btn-soft btn-sm"
                style="flex: 1"
                @click="inspectTemplate(item)"
              >
                👁 Xem / Skill
              </button>
              <button
                type="button"
                class="btn btn-soft btn-sm"
                title="Sao chép Prompt"
                @click="copyTemplate(item)"
              >
                📋
              </button>
              <button
                type="button"
                class="btn btn-success btn-sm"
                style="flex: 1"
                @click="emitPush([item], targetStudio || 'batch')"
              >
                ⬇ Dùng ngay
              </button>
            </div>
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
import type { MusePromptItem } from "../types/batch";

const props = defineProps<{
  open: boolean;
  targetStudio?: "batch" | "consistent" | "images";
}>();

const emit = defineEmits<{
  (e: "close"): void;
  (e: "push-prompts", payload: { target: "batch" | "consistent" | "images"; items: MusePromptItem[] }): void;
}>();

const { request, mediaUrl } = useStudioApi();
const { pushToast, ensureStudioBaseUrl } = useAppState();

const loadingLib = ref(false);
const loaded = ref(false);
const allPrompts = ref<MusePromptItem[]>([]);
const selectedSlugs = ref<Set<string>>(new Set());

const skillId = ref("muse_native_video");
const skillRatio = ref("9:16");
const skillDuration = ref("10s");
const lockFirstFrame = ref(true);
const skillIdea = ref("");
const skillDialogue = ref("");
const runningSkill = ref(false);

const activeBaseTemplate = ref<MusePromptItem | null>(null);
const activePromptText = ref("");
const activeTitleBadge = ref("Chưa chọn mẫu (Bấm vào mẫu bên dưới hoặc chạy Skill ở trên)");

const searchQuery = ref("");
const kindFilter = ref<"all" | "video" | "image" | "first_frame">("all");
const ratioFilter = ref<"all" | "9:16" | "16:9" | "other">("all");
const topicFilter = ref("all");

const videoCount = computed(() => allPrompts.value.filter((p) => p.kind !== "image").length);
const imageCount = computed(() => allPrompts.value.filter((p) => p.kind === "image").length);
const firstFrameCount = computed(
  () => allPrompts.value.filter((p) => Boolean(p.hasFirstFrameLock ?? p.firstFrameLock)).length
);

const topics = computed(() => {
  const map = new Map<string, { id: string; label: string; count: number }>();
  for (const p of allPrompts.value) {
    const id = p.topicSlug || p.topic || "other";
    const icon = p.topicIcon ? `${p.topicIcon} ` : "";
    const label = `${icon}${p.topicTitleVi || p.topicLabel || p.topic || "Khác"}`;
    const prev = map.get(id);
    if (prev) prev.count += 1;
    else map.set(id, { id, label, count: 1 });
  }
  return Array.from(map.values());
});

const filteredPrompts = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  return allPrompts.value.filter((p) => {
    const isFirstFrame = Boolean(p.hasFirstFrameLock ?? p.firstFrameLock);
    const topicKey = p.topicSlug || p.topic || "other";
    if (kindFilter.value === "video" && p.kind === "image") return false;
    if (kindFilter.value === "image" && p.kind !== "image") return false;
    if (kindFilter.value === "first_frame" && !isFirstFrame) return false;
    if (topicFilter.value !== "all" && topicKey !== topicFilter.value) return false;
    if (ratioFilter.value === "9:16" && p.ratio !== "9:16") return false;
    if (ratioFilter.value === "16:9" && p.ratio !== "16:9") return false;
    if (ratioFilter.value === "other" && (p.ratio === "9:16" || p.ratio === "16:9")) return false;
    if (q) {
      const hay = [
        p.titleVi || "",
        p.titleEn || "",
        p.promptEn || "",
        p.topicTitleVi || p.topicLabel || "",
        ...(p.tagsVi || []),
        ...(p.tagsEn || []),
        ...(p.tags || []),
      ]
        .join(" ")
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
});

watch(
  () => props.open,
  async (isOpen) => {
    if (isOpen) {
      await ensureStudioBaseUrl();
      if (!loaded.value) {
        await loadLibrary();
      }
    }
  }
);

async function loadLibrary() {
  loadingLib.value = true;
  try {
    const res = await request<{ prompts?: MusePromptItem[]; items?: MusePromptItem[] }>(
      "/admin/muse-prompts/library"
    );
    if (res.ok && res.data) {
      const list = res.data.prompts || res.data.items || [];
      allPrompts.value = list;
      loaded.value = true;
    }
  } finally {
    loadingLib.value = false;
  }
}

function inspectTemplate(item: MusePromptItem) {
  activeBaseTemplate.value = item;
  activePromptText.value = item.promptEn || item.prompt || "";
  activeTitleBadge.value = `${item.titleVi || item.titleEn} (${item.ratio || "9:16"})`;
  if (item.ratio && ["9:16", "16:9", "1:1", "4:3", "3:4"].includes(item.ratio)) {
    skillRatio.value = item.ratio;
  }
  pushToast(`👁 Đã nạp mẫu [${item.titleVi}] lên khung xem & biến tấu Skill!`, "info");
}

function clearBaseTemplate() {
  activeBaseTemplate.value = null;
  activeTitleBadge.value = "Chưa chọn mẫu (Viết từ ý tưởng mới)";
}

function toggleSelect(slug: string) {
  const next = new Set(selectedSlugs.value);
  if (next.has(slug)) next.delete(slug);
  else next.add(slug);
  selectedSlugs.value = next;
}

function selectAllFiltered() {
  const next = new Set(selectedSlugs.value);
  for (const it of filteredPrompts.value) next.add(it.slug);
  selectedSlugs.value = next;
  pushToast(`☑ Đã chọn ${next.size} mẫu Prompt!`, "info");
}

function clearSelection() {
  selectedSlugs.value = new Set();
}

async function copyTemplate(item: MusePromptItem) {
  const txt = item.promptEn || item.prompt || "";
  await window.megaToolApi.copyText(txt);
  pushToast(`📋 Đã sao chép mẫu: ${item.titleVi}!`, "success");
}

async function copyActive() {
  if (!activePromptText.value.trim()) {
    pushToast("Khung Prompt đang trống!", "error");
    return;
  }
  await window.megaToolApi.copyText(activePromptText.value.trim());
  pushToast("📋 Đã sao chép Prompt chuẩn Muse!", "success");
}

async function runSkill(targetFormat: "single" | "consistent_scenes") {
  if (!skillIdea.value.trim() && !activeBaseTemplate.value && !skillDialogue.value.trim()) {
    pushToast("Hãy nhập ý tưởng của bạn hoặc bấm chọn 1 mẫu bên dưới để Skill biến tấu!", "error");
    return;
  }
  runningSkill.value = true;
  try {
    const res = await request<{ ok?: boolean; prompt?: string }>("/admin/muse-prompts/apply-skill", {
      method: "POST",
      body: {
        skillId: skillId.value,
        basePromptSlug: activeBaseTemplate.value?.slug || "",
        aspectRatio: skillRatio.value,
        duration: skillDuration.value,
        idea: skillIdea.value.trim(),
        dialogue: skillDialogue.value.trim(),
        hasReferenceImage: lockFirstFrame.value,
        targetFormat,
        sceneCount: 4,
      },
    });
    if (res.ok && res.data?.prompt) {
      activePromptText.value = res.data.prompt;
      activeTitleBadge.value =
        targetFormat === "consistent_scenes"
          ? `🎬 Bộ SCENE Đồng Nhất (${skillRatio.value} · ${skillDuration.value})`
          : `✨ Prompt Skill Muse 6 Tầng (${skillRatio.value} · ${skillDuration.value})`;
      pushToast("✨ Skill Muse 6 Tầng đã viết xong Prompt!", "success");
    }
  } finally {
    runningSkill.value = false;
  }
}

function pushActive(target: "batch" | "consistent" | "images") {
  const txt = activePromptText.value.trim();
  if (!txt) {
    pushToast("Hãy chọn 1 mẫu hoặc bấm Chạy Skill trước!", "error");
    return;
  }
  emitPush(
    [
      {
        slug: activeBaseTemplate.value?.slug || `skill_${Date.now()}`,
        titleVi:
          activeBaseTemplate.value?.titleVi ||
          skillIdea.value.trim().slice(0, 36) ||
          "Prompt Skill Muse 6 Tầng",
        promptEn: txt,
        prompt: txt,
        kind: target === "images" ? "image" : "video",
        ratio: skillRatio.value,
        duration: skillDuration.value,
      },
    ],
    target
  );
}

function pushSelected(target: "batch" | "consistent" | "images") {
  const picked = allPrompts.value.filter((it) => selectedSlugs.value.has(it.slug));
  if (!picked.length) {
    pushToast("Hãy tích chọn ít nhất 1 mẫu Prompt ở lưới bên dưới trước!", "error");
    return;
  }
  emitPush(picked, target);
}

function emitPush(items: MusePromptItem[], target: "batch" | "consistent" | "images") {
  emit("push-prompts", { target, items });
  emit("close");
}
</script>
