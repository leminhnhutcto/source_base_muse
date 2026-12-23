<template>
  <div>
    <div class="card">
      <div class="card-header">
        <div>
          <div class="card-title">Video Đồng Nhất &amp; Story Studio</div>
          <div class="card-sub">Dựng kịch bản nhiều phân cảnh đồng nhất nhân vật, bối cảnh, ghép phim hoàn chỉnh.</div>
        </div>
        <div class="row">
          <button class="btn btn-sm" @click="loadState">↻ Tải lại</button>
          <button class="btn btn-sm" @click="saveState">💾 Lưu dự án</button>
          <button class="btn btn-sm btn-success" @click="mergeFilm" :disabled="merging">
            {{ merging ? "Đang ghép phim..." : "🎬 Ghép thành phim" }}
          </button>
        </div>
      </div>

      <div class="grid-2">
        <div class="field">
          <label>Ý tưởng / Bản thảo câu chuyện (Story Studio)</label>
          <textarea v-model="storyBrief" placeholder="Nhập ý tưởng câu chuyện, nhân vật chính, thông điệp..."></textarea>
        </div>
        <div class="col">
          <div class="grid-2">
            <div class="field">
              <label>Phong cách hình ảnh</label>
              <select v-model="storyStyle">
                <option value="cinematic">Điện ảnh Cinematic</option>
                <option value="anime">Anime 2D / 3D</option>
                <option value="realistic">Tả thực Realistic</option>
                <option value="pixar">Hoạt hình 3D Pixar</option>
              </select>
            </div>
            <div class="field">
              <label>Số phân cảnh</label>
              <input type="number" v-model.number="sceneCount" min="2" max="24" />
            </div>
          </div>
          <div class="row">
            <button class="btn btn-primary" @click="generateStory" :disabled="generatingStory">
              {{ generatingStory ? "AI đang biên kịch..." : "✦ Tạo phân cảnh Story Studio" }}
            </button>
            <button class="btn" @click="addScene">+ Thêm cảnh</button>
          </div>
        </div>
      </div>
    </div>

    <div class="grid-2">
      <div v-for="(scene, idx) in scenes" :key="scene.id || idx" class="card">
        <div class="row" style="justify-content: space-between; margin-bottom: 8px">
          <strong>Cảnh #{{ idx + 1 }}</strong>
          <div class="row">
            <span class="badge" :class="scene.status === 'done' ? 'badge-success' : ''">{{ scene.status || "draft" }}</span>
            <button class="btn btn-sm btn-primary" @click="renderScene(scene)">▶ Render</button>
            <button class="btn btn-sm btn-danger" @click="scenes.splice(idx, 1)">✕</button>
          </div>
        </div>
        <video
          v-if="scene.outputFilename || scene.videoUrl"
          class="media-thumb"
          controls
          :src="mediaUrl(scene.videoUrl || scene.outputFilename || '')"
          style="margin-bottom: 8px"
        />
        <div class="field">
          <label>Prompt hình ảnh / hành động</label>
          <textarea v-model="scene.prompt" style="min-height: 70px"></textarea>
        </div>
        <div class="field" style="margin-bottom: 0">
          <label>Lời thoại / Ghi chú đồng nhất</label>
          <input type="text" v-model="scene.dialogue" placeholder="Lời thoại nhân vật hoặc ghi chú bối cảnh..." />
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from "vue";
import { useAppState } from "../composables/useAppState";
import { useStudioApi } from "../composables/useStudioApi";

interface ConsistentScene {
  id: string;
  prompt: string;
  dialogue?: string;
  status?: string;
  outputFilename?: string;
  videoUrl?: string;
}

const { request, mediaUrl } = useStudioApi();
const { pushToast } = useAppState();

const scenes = ref<ConsistentScene[]>([]);
const storyBrief = ref("");
const storyStyle = ref("cinematic");
const sceneCount = ref(5);
const generatingStory = ref(false);
const merging = ref(false);

async function loadState() {
  const res = await request<{ cards?: ConsistentScene[]; scenes?: ConsistentScene[] }>("/admin/consistent/state");
  if (res.ok && res.data) {
    scenes.value = res.data.cards || res.data.scenes || [];
  }
}

async function saveState() {
  const res = await request("/admin/consistent/state", {
    method: "POST",
    body: { cards: scenes.value },
  });
  if (res.ok) pushToast("Đã lưu trạng thái Video Đồng Nhất.", "success");
}

function addScene() {
  scenes.value.push({
    id: `scene_${Date.now()}`,
    prompt: "",
    dialogue: "",
    status: "draft",
  });
}

async function generateStory() {
  if (!storyBrief.value.trim()) {
    pushToast("Vui lòng nhập ý tưởng câu chuyện.", "error");
    return;
  }
  generatingStory.value = true;
  const res = await request<{ scenes?: ConsistentScene[]; cards?: ConsistentScene[] }>(
    "/admin/consistent/story-studio/generate",
    {
      method: "POST",
      body: {
        manuscript: storyBrief.value,
        visualStyle: storyStyle.value,
        sceneCount: sceneCount.value,
      },
    }
  );
  generatingStory.value = false;
  if (res.ok && res.data) {
    const generated = res.data.cards || res.data.scenes || [];
    if (generated.length) {
      scenes.value = generated;
      pushToast(`Đã tạo ${generated.length} phân cảnh đồng nhất.`, "success");
    }
  }
}

async function renderScene(scene: ConsistentScene) {
  if (!scene.prompt.trim()) return;
  scene.status = "running";
  const res = await request<{ filename?: string; videoUrl?: string }>("/admin/generate", {
    method: "POST",
    body: { mode: "video", prompt: scene.prompt, aspectRatio: "9:16", duration: 10 },
  });
  if (res.ok && res.data) {
    scene.status = "done";
    scene.outputFilename = res.data.filename;
    scene.videoUrl = res.data.videoUrl;
    await saveState();
  } else {
    scene.status = "error";
  }
}

async function mergeFilm() {
  const files = scenes.value.map((s) => s.outputFilename).filter(Boolean);
  if (files.length < 2) {
    pushToast("Cần ít nhất 2 cảnh đã render xong để ghép phim.", "error");
    return;
  }
  merging.value = true;
  const res = await request<{ filename?: string }>("/admin/consistent/merge-film", {
    method: "POST",
    body: { filenames: files },
  });
  merging.value = false;
  if (res.ok) {
    pushToast(`Đã ghép phim hoàn chỉnh: ${res.data?.filename || "OK"}`, "success");
  }
}

onMounted(loadState);
</script>
