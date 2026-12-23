<template>
  <div>
    <div class="card">
      <div class="card-header">
        <div>
          <div class="card-title">Clone Giọng Nói AI (Vieneu TTS) &amp; Lồng Tiếng</div>
          <div class="card-sub">Kiểm tra môi trường Vieneu, chọn giọng đọc tiếng Việt tự nhiên, tạo thử âm thanh và lồng tiếng vào video.</div>
        </div>
        <div class="row">
          <button class="btn btn-sm" @click="loadStatus">↻ Kiểm tra trạng thái</button>
          <button class="btn btn-sm btn-primary" v-if="!installed" @click="installVieneu" :disabled="installing">
            {{ installing ? "Đang cài đặt..." : "⬇ Cài đặt Vieneu TTS" }}
          </button>
        </div>
      </div>

      <div class="grid-3" style="margin-bottom: 12px">
        <div class="stat-box">
          <div class="stat-label">Trạng thái Vieneu</div>
          <div class="stat-value" :style="{ color: installed ? 'var(--success)' : 'var(--warning)' }">
            {{ installed ? "SẴN SÀNG" : "CHƯA CÀI" }}
          </div>
        </div>
        <div class="stat-box">
          <div class="stat-label">Số giọng đọc</div>
          <div class="stat-value">{{ voices.length }}</div>
        </div>
        <div class="stat-box">
          <div class="stat-label">Tốc độ đọc</div>
          <div class="stat-value">{{ speed }}x</div>
        </div>
      </div>

      <div class="grid-2">
        <div class="field">
          <label>Chọn giọng đọc</label>
          <select v-model="selectedVoice">
            <option v-for="v in voices" :key="v.id" :value="v.id">
              {{ v.name || v.label || v.id }}
            </option>
          </select>
        </div>
        <div class="field">
          <label>Tốc độ đọc (0.7 - 1.5)</label>
          <input type="number" step="0.05" min="0.7" max="1.5" v-model.number="speed" />
        </div>
      </div>

      <div class="field">
        <label>Văn bản đọc thử (TTS Preview)</label>
        <textarea v-model="previewText" placeholder="Nhập đoạn văn bản tiếng Việt để nghe thử giọng đọc..."></textarea>
      </div>
      <div class="row">
        <button class="btn btn-primary" :disabled="previewing" @click="runPreview">
          {{ previewing ? "Đang tổng hợp giọng..." : "🔊 Nghe thử giọng đọc" }}
        </button>
        <audio v-if="previewAudioUrl" :src="previewAudioUrl" controls autoplay style="height: 36px" />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from "vue";
import { useAppState } from "../composables/useAppState";
import { useStudioApi } from "../composables/useStudioApi";

interface VoiceItem {
  id: string;
  name?: string;
  label?: string;
}

const { request, mediaUrl } = useStudioApi();
const { pushToast, setNavCount } = useAppState();

const installed = ref(false);
const installing = ref(false);
const voices = ref<VoiceItem[]>([]);
const selectedVoice = ref("");
const speed = ref(1.0);
const previewText = ref("Xin chào, đây là giọng đọc thử nghiệm từ Mega Tool Muse.");
const previewing = ref(false);
const previewAudioUrl = ref("");

async function loadStatus() {
  const st = await request<{ installed?: boolean; ready?: boolean }>("/admin/vieneu/status");
  if (st.ok && st.data) {
    installed.value = Boolean(st.data.installed ?? st.data.ready);
  }
  const vRes = await request<{ voices?: VoiceItem[]; presets?: VoiceItem[] }>("/admin/vieneu/voices");
  if (vRes.ok && vRes.data) {
    voices.value = vRes.data.voices || vRes.data.presets || [];
    if (!selectedVoice.value && voices.value.length) {
      selectedVoice.value = voices.value[0].id;
    }
    setNavCount("vieneu", voices.value.length);
  }
}

async function installVieneu() {
  installing.value = true;
  const res = await request("/admin/vieneu/install", { method: "POST", body: {} });
  installing.value = false;
  if (res.ok) {
    pushToast("Đã khởi chạy cài đặt Vieneu TTS.", "info");
    await loadStatus();
  }
}

async function runPreview() {
  if (!previewText.value.trim()) return;
  previewing.value = true;
  const res = await request<{ audioUrl?: string; url?: string }>("/admin/vieneu/preview", {
    method: "POST",
    body: {
      voiceId: selectedVoice.value,
      text: previewText.value,
      speed: speed.value,
    },
  });
  previewing.value = false;
  if (res.ok && res.data) {
    const raw = res.data.audioUrl || res.data.url || "";
    previewAudioUrl.value = raw ? mediaUrl(raw) : "";
    pushToast("Đã tạo file nghe thử giọng đọc.", "success");
  }
}

onMounted(loadStatus);
</script>
