<template>
  <div>
    <div class="card">
      <div class="card-header">
        <div>
          <div class="card-title">Thư viện Muse Prompt Skills &amp; Chatbot</div>
          <div class="card-sub">Chọn mẫu prompt chuyên nghiệp, áp dụng skill đạo diễn và sao chép sang công cụ tạo video.</div>
        </div>
        <button class="btn btn-sm" @click="loadLibrary">↻ Tải lại thư viện</button>
      </div>

      <div class="row" style="margin-bottom: 12px">
        <input
          type="text"
          v-model="search"
          placeholder="Tìm theo từ khóa, phong cách, chủ đề..."
          style="max-width: 340px"
        />
        <select v-model="selectedTopic" style="max-width: 220px">
          <option value="">Tất cả chủ đề ({{ topics.length }})</option>
          <option v-for="t in topics" :key="t" :value="t">{{ t }}</option>
        </select>
        <span class="card-sub">Hiển thị: {{ filteredItems.length }} / {{ items.length }} mẫu</span>
      </div>
    </div>

    <div class="grid-3">
      <div v-for="item in filteredItems" :key="item.id || item.slug" class="card">
        <div class="row" style="justify-content: space-between; margin-bottom: 6px">
          <strong>{{ item.title || item.name }}</strong>
          <span v-if="item.topic || item.category" class="badge badge-accent">{{ item.topic || item.category }}</span>
        </div>
        <p class="card-sub" style="margin: 0 0 10px; max-height: 76px; overflow: hidden">
          {{ item.prompt || item.description }}
        </p>
        <div class="row">
          <button class="btn btn-sm btn-primary" @click="copyPrompt(item.prompt || '')">📋 Sao chép Prompt</button>
          <button class="btn btn-sm" @click="applySkill(item)">⚡ Tối ưu Skill</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useAppState } from "../composables/useAppState";
import { useStudioApi } from "../composables/useStudioApi";

interface PromptSkillItem {
  id?: string;
  slug?: string;
  title?: string;
  name?: string;
  topic?: string;
  category?: string;
  prompt?: string;
  description?: string;
}

const { request } = useStudioApi();
const { pushToast } = useAppState();

const items = ref<PromptSkillItem[]>([]);
const search = ref("");
const selectedTopic = ref("");

const topics = computed(() => {
  const set = new Set<string>();
  for (const it of items.value) {
    const t = it.topic || it.category;
    if (t) set.add(t);
  }
  return [...set];
});

const filteredItems = computed(() => {
  const q = search.value.trim().toLowerCase();
  return items.value.filter((it) => {
    const topic = it.topic || it.category || "";
    if (selectedTopic.value && topic !== selectedTopic.value) return false;
    if (!q) return true;
    const hay = `${it.title || ""} ${it.name || ""} ${it.prompt || ""} ${topic}`.toLowerCase();
    return hay.includes(q);
  });
});

async function loadLibrary() {
  const res = await request<{ items?: PromptSkillItem[]; prompts?: PromptSkillItem[] }>("/admin/muse-prompts/library");
  if (res.ok && res.data) {
    items.value = res.data.items || res.data.prompts || [];
  }
}

async function copyPrompt(text: string) {
  if (!text) return;
  await window.megaToolApi.copyText(text);
  pushToast("Đã sao chép Prompt!", "success");
}

async function applySkill(item: PromptSkillItem) {
  const res = await request<{ prompt?: string; compiled?: string }>("/admin/muse-prompts/apply-skill", {
    method: "POST",
    body: { prompt: item.prompt, slug: item.slug || item.id },
  });
  if (res.ok && res.data) {
    const compiled = res.data.compiled || res.data.prompt || item.prompt || "";
    await window.megaToolApi.copyText(compiled);
    pushToast("Đã áp dụng Skill và sao chép Prompt tối ưu vào clipboard!", "success");
  }
}

onMounted(loadLibrary);
</script>
