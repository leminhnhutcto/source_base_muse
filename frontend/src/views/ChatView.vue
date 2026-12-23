<template>
  <div>
    <div class="card">
      <div class="card-header">
        <div>
          <div class="card-title">Chat &amp; Biên kịch Kịch bản AI</div>
          <div class="card-sub">Sử dụng Gemini / Muse AI để viết kịch bản video ngắn, phân cảnh, lời thoại và hook giữ chân người xem.</div>
        </div>
        <button class="btn btn-sm" @click="messages = []" v-if="messages.length">Xóa hội thoại</button>
      </div>

      <div class="grid-3" style="margin-bottom: 12px">
        <div class="field">
          <label>Chủ đề / Sản phẩm</label>
          <input type="text" v-model="topic" placeholder="VD: Review máy pha cà phê mini cho dân văn phòng" />
        </div>
        <div class="field">
          <label>Số cảnh / Thời lượng</label>
          <input type="number" v-model.number="scenes" min="1" max="20" />
        </div>
        <div class="field">
          <label>Phong cách</label>
          <select v-model="tone">
            <option value="viral">Viral TikTok / Nhịp nhanh</option>
            <option value="review">Review chân thực</option>
            <option value="story">Kể chuyện cảm xúc</option>
            <option value="cinematic">Điện ảnh / TVC</option>
          </select>
        </div>
      </div>

      <div class="field">
        <label>Yêu cầu chi tiết</label>
        <textarea v-model="promptInput" placeholder="Nhập yêu cầu chi tiết cho AI..."></textarea>
      </div>
      <div class="row">
        <button class="btn btn-primary" :disabled="sending" @click="sendScriptRequest">
          {{ sending ? "AI đang trả lời..." : "✦ Tạo kịch bản AI" }}
        </button>
      </div>
    </div>

    <div class="card" v-if="messages.length">
      <div class="card-title" style="margin-bottom: 12px">Kết quả hội thoại</div>
      <div class="col" style="gap: 10px">
        <div
          v-for="(msg, idx) in messages"
          :key="idx"
          style="padding: 12px; border-radius: 10px; background: var(--bg-input); border: 1px solid var(--border)"
        >
          <div class="row" style="justify-content: space-between; margin-bottom: 6px">
            <strong>{{ msg.role === "user" ? "Bạn" : "Mega Tool AI" }}</strong>
            <button v-if="msg.role === 'assistant'" class="btn btn-sm" @click="copyText(msg.content)">📋 Sao chép</button>
          </div>
          <pre style="white-space: pre-wrap; margin: 0; font-family: inherit">{{ msg.content }}</pre>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from "vue";
import { useAppState } from "../composables/useAppState";
import { useStudioApi } from "../composables/useStudioApi";

const { request } = useStudioApi();
const { pushToast } = useAppState();

const topic = ref("");
const scenes = ref(5);
const tone = ref("viral");
const promptInput = ref("");
const sending = ref(false);
const messages = ref<Array<{ role: "user" | "assistant"; content: string }>>([]);

async function sendScriptRequest() {
  const combined = promptInput.value.trim() || topic.value.trim();
  if (!combined) {
    pushToast("Vui lòng nhập chủ đề hoặc yêu cầu.", "error");
    return;
  }
  messages.value.push({ role: "user", content: combined });
  sending.value = true;
  const res = await request<{ script?: string; text?: string; reply?: string }>("/admin/ai/generate-script", {
    method: "POST",
    body: {
      topic: topic.value || combined,
      prompt: combined,
      sceneCount: scenes.value,
      tone: tone.value,
    },
  });
  sending.value = false;
  if (res.ok && res.data) {
    const out = res.data.script || res.data.text || res.data.reply || JSON.stringify(res.data, null, 2);
    messages.value.push({ role: "assistant", content: out });
    promptInput.value = "";
  }
}

async function copyText(text: string) {
  await window.megaToolApi.copyText(text);
  pushToast("Đã sao chép nội dung.", "success");
}
</script>
