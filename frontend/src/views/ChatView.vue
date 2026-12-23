<template>
  <div class="chat-view-root">
    <!-- TOPBAR -->
    <div class="chat-topbar">
      <div class="chat-topbar-left">
        <div class="chat-view-title">
          <span>✦</span>
          <span>Trợ lý Chat Muse-Spark &amp; Xưởng viết Kịch bản Hàng loạt</span>
        </div>
      </div>
      <div class="chat-topbar-actions">
        <select v-model="chatModel" class="chat-model-select">
          <option value="muse-spark">✦ muse-spark (Chat thông minh)</option>
          <option value="muse-code">💻 muse-code (Chuyên lập trình)</option>
          <option value="muse-image">🖼 muse-image (Vẽ ảnh trong Chat)</option>
          <option value="muse-video">🎬 muse-video (Tạo video trong Chat)</option>
        </select>
        <button type="button" class="btn" @click="clearChat">🧹 Xóa hội thoại</button>
      </div>
    </div>

    <!-- MAIN 2-COLUMN CHAT & SCRIPT LAYOUT -->
    <div class="chat-layout">
      <!-- LEFT COLUMN: MUSE-SPARK LIVE CHAT -->
      <div class="chat-box">
        <div ref="chatMessagesEl" class="chat-messages">
          <div
            v-for="msg in chatMessages"
            :key="msg.id"
            class="chat-msg"
            :class="msg.role"
          >
            <div v-if="msg.isWelcome" class="chat-msg-text">
              Xin chào! Tôi là <strong>Muse-Spark AI</strong> bên trong <strong>Mega Tool Muse Studio</strong>.
              Bạn có thể trò chuyện trực tiếp, nhờ viết code, phân tích ý tưởng hoặc dùng khung bên phải để
              tạo danh sách Prompt cảnh quay rồi đẩy thẳng sang <strong>Bảng sản xuất hàng loạt</strong>!
            </div>
            <div v-else class="chat-msg-text">{{ msg.content }}</div>

            <div
              v-if="msg.role === 'assistant' && !msg.isWelcome && !msg.streaming && msg.content.trim()"
              class="chat-msg-actions"
            >
              <button
                type="button"
                class="btn btn-soft chat-msg-action-btn"
                @click="copyText(msg.content, '📋 Đã sao chép nội dung Prompt từ Chatbot!')"
              >
                📋 Sao chép
              </button>
              <button
                type="button"
                class="btn chat-msg-action-btn"
                @click="moveChatMsgToScript(msg.content)"
              >
                📝 Đưa sang ô Kịch bản
              </button>
              <button
                type="button"
                class="btn btn-primary chat-msg-action-btn"
                @click="pushChatMsgToBatch(msg.content)"
              >
                📥 Chuyển qua Tạo Video
              </button>
            </div>
          </div>
        </div>

        <div class="chat-input-bar">
          <input
            v-model="chatPromptInput"
            type="text"
            placeholder="Nhập câu hỏi hoặc yêu cầu cho Muse-Spark AI (Nhấn Enter để gửi)..."
            :disabled="chatSending"
            @keydown.enter.prevent="sendChat"
          />
          <button
            type="button"
            class="btn btn-primary"
            :disabled="chatSending"
            @click="sendChat"
          >
            {{ chatSending ? "⏳ Đang gửi..." : "Gửi lệnh ➤" }}
          </button>
        </div>
      </div>

      <!-- RIGHT COLUMN: AI SCRIPT GENERATOR & BULK VIDEO CLONER -->
      <div class="chat-script-card">
        <div class="card-title">
          <span>🎬 Tạo kịch bản bằng AI (Google Gemini API / Muse-Spark)</span>
        </div>

        <!-- Provider & Gemini Model -->
        <div class="chat-form-row">
          <div>
            <label class="chat-field-label">Nguồn AI viết kịch bản</label>
            <select v-model="scriptProvider">
              <option value="gemini">✨ Google Gemini API (Nhìn ảnh SP &amp; viết siêu chuẩn)</option>
              <option value="muse-spark">✦ Muse-Spark (Dùng tài khoản Muse.ai)</option>
            </select>
          </div>
          <div>
            <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-bottom: 4px">
              <label class="chat-field-label" style="margin-bottom: 0">Model Gemini (Mới nhất)</label>
              <button
                type="button"
                class="btn btn-sm"
                style="padding: 1px 7px; font-size: 10.5px; font-weight: 700"
                title="Tải danh sách Model Gemini mới nhất trực tiếp từ Google AI Studio theo API Key của bạn"
                :disabled="refreshingGeminiModels"
                @click="refreshGeminiModels"
              >
                {{ refreshingGeminiModels ? "⏳ Đang quét..." : "🔄 Cập nhật Model" }}
              </button>
            </div>
            <select
              v-model="scriptGeminiModel"
              :disabled="scriptProvider !== 'gemini'"
              @change="onGeminiModelChange"
            >
              <option v-for="m in geminiModels" :key="m.id" :value="m.id">
                {{ m.label }}
              </option>
            </select>
          </div>
        </div>

        <!-- Gemini API Key Box -->
        <div v-show="scriptProvider === 'gemini'" class="chat-gemini-key-box">
          <label class="chat-field-label">🔑 Google Gemini API Key (Lưu tự động vào máy)</label>
          <div style="display: flex; gap: 6px">
            <input
              ref="geminiKeyInputEl"
              v-model="scriptGeminiKey"
              type="password"
              placeholder="Dán mã AIzaSy... từ Google AI Studio vào đây"
            />
            <button
              type="button"
              class="btn btn-soft btn-sm"
              style="white-space: nowrap"
              :disabled="testingGeminiKey"
              @click="testAndSaveGeminiKey"
            >
              {{ testingGeminiKey ? "⏳ Đang kiểm tra..." : "🧪 Lưu & Test Key" }}
            </button>
          </div>
        </div>

        <!-- TIKTOK / FACEBOOK / YOUTUBE / INSTAGRAM / SHOPEE BULK VIDEO CLONER CARD -->
        <div class="clone-chat-card">
          <div class="clone-chat-header">
            <span class="clone-chat-title">
              🔥 Clone Hàng Loạt TikTok / FB / YouTube / Instagram / Shopee (Mỗi link = 1 Video Giống 100%)
            </span>
            <div style="display: inline-flex; align-items: center; gap: 4px">
              <span class="chat-panel-badge">{{ cloneLinksBadgeLabel }}</span>
              <button
                type="button"
                class="btn btn-sm"
                style="padding: 2px 7px; font-size: 10.5px"
                @click="pasteCloneUrls"
              >
                📋 Dán Link
              </button>
              <button
                type="button"
                class="btn btn-danger btn-sm"
                style="padding: 2px 6px; font-size: 10.5px"
                title="Xóa danh sách link"
                @click="clearCloneUrls"
              >
                🧹
              </button>
            </div>
          </div>

          <textarea
            ref="cloneUrlsTextareaEl"
            v-model="cloneUrlsText"
            rows="3"
            spellcheck="false"
            style="min-height: 68px; font-size: 11.5px; line-height: 1.4; resize: vertical"
            placeholder="🔗 Dán 1 hoặc nhiều link video TikTok, Facebook, YouTube, Instagram hoặc Shopee vào đây (Mỗi dòng 1 link = 1 Video)..."
            @keydown.ctrl.enter.prevent="runBulkClone(false)"
            @keydown.meta.enter.prevent="runBulkClone(false)"
          />

          <div class="clone-chat-controls-grid">
            <select v-model="cloneVideoMode" style="font-weight: 700">
              <option value="exact_100_clone">🎯 Sao chép bố cục 1:1 (Giữ sát mẫu + Sản phẩm)</option>
              <option value="plate_mode">🧩 Giữ khung nền gốc</option>
              <option value="exact_character_swap">🎭 Thay Sản phẩm / Nhân vật / Bối cảnh</option>
              <option value="similar_script">📝 Lấy ý tưởng kịch bản tương tự</option>
            </select>

            <select
              v-model="cloneVoice"
              style="font-weight: 700"
              title="Chọn Giọng giống 100% Video Clone, Giọng Tiếng Việt (Nam/Nữ) hoặc Giọng Tiếng Anh (Nam/Nữ)"
            >
              <option v-for="v in CLONE_VOICE_OPTIONS" :key="v.value" :value="v.value">
                {{ v.label }}
              </option>
            </select>

            <input
              v-model="cloneCustomNote"
              type="text"
              placeholder="Ghi chú thay đổi (Tự áp dụng ảnh NV, SP & Bối cảnh đính kèm)..."
            />
          </div>

          <!-- Clone Reference Assets Bar (Character / Product / Background) -->
          <div
            class="clone-ref-assets-bar"
            title="Thêm ảnh Nhân vật, Sản phẩm và Bối cảnh mẫu tham chiếu cho Clone Video"
          >
            <!-- Character -->
            <div
              class="clone-ref-slot"
              :class="{ 'has-items': cloneCharacterImages.length > 0, 'drag-over': dragOverSlot === 'clone-character' }"
              @dragover.prevent="dragOverSlot = 'clone-character'"
              @dragleave="dragOverSlot = ''"
              @drop.prevent="onDropImages($event, 'clone', 'character')"
            >
              <button
                type="button"
                class="btn btn-soft btn-sm clone-ref-btn"
                @click="triggerFileInput('clone', 'character')"
              >
                👤 +Nhân vật
              </button>
              <div class="chat-chips-strip">
                <span
                  v-for="(img, idx) in cloneCharacterImages"
                  :key="img.id || idx"
                  class="chat-ref-chip"
                  :title="img.name"
                >
                  <img :src="img.dataUrl" alt="" @click="openImagePreview(img)" />
                  <span class="chat-ref-chip-name">{{ img.name }}</span>
                  <button
                    type="button"
                    class="chat-ref-chip-del"
                    @click="removeRefImage('clone', 'character', idx)"
                  >
                    ×
                  </button>
                </span>
              </div>
              <button
                v-if="cloneCharacterImages.length > 0"
                type="button"
                class="btn btn-danger btn-sm clone-ref-clear"
                @click="cloneCharacterImages = []"
              >
                ×
              </button>
            </div>

            <!-- Product -->
            <div
              class="clone-ref-slot"
              :class="{ 'has-items': cloneProductImages.length > 0, 'drag-over': dragOverSlot === 'clone-product' }"
              @dragover.prevent="dragOverSlot = 'clone-product'"
              @dragleave="dragOverSlot = ''"
              @drop.prevent="onDropImages($event, 'clone', 'product')"
            >
              <button
                type="button"
                class="btn btn-soft btn-sm clone-ref-btn"
                @click="triggerFileInput('clone', 'product')"
              >
                📦 +Sản phẩm
              </button>
              <button
                type="button"
                class="btn btn-soft btn-sm clone-ref-btn"
                title="Dán link sản phẩm để tự lấy ảnh sản phẩm gắn vào Clone Video"
                @click="openProductLinksModal('clone')"
              >
                🔗 +Link SP
              </button>
              <div class="chat-chips-strip">
                <span
                  v-for="(img, idx) in cloneProductImages"
                  :key="img.id || idx"
                  class="chat-ref-chip"
                  :title="img.name"
                >
                  <img :src="img.dataUrl" alt="" @click="openImagePreview(img)" />
                  <span class="chat-ref-chip-name">{{ img.name }}</span>
                  <button
                    type="button"
                    class="chat-ref-chip-del"
                    @click="removeRefImage('clone', 'product', idx)"
                  >
                    ×
                  </button>
                </span>
              </div>
              <button
                v-if="cloneProductImages.length > 0"
                type="button"
                class="btn btn-danger btn-sm clone-ref-clear"
                @click="cloneProductImages = []"
              >
                ×
              </button>
            </div>

            <!-- Background -->
            <div
              class="clone-ref-slot"
              :class="{ 'has-items': cloneBackgroundImages.length > 0, 'drag-over': dragOverSlot === 'clone-background' }"
              @dragover.prevent="dragOverSlot = 'clone-background'"
              @dragleave="dragOverSlot = ''"
              @drop.prevent="onDropImages($event, 'clone', 'background')"
            >
              <button
                type="button"
                class="btn btn-soft btn-sm clone-ref-btn"
                @click="triggerFileInput('clone', 'background')"
              >
                🏞️ +Bối cảnh
              </button>
              <div class="chat-chips-strip">
                <span
                  v-for="(img, idx) in cloneBackgroundImages"
                  :key="img.id || idx"
                  class="chat-ref-chip"
                  :title="img.name"
                >
                  <img :src="img.dataUrl" alt="" @click="openImagePreview(img)" />
                  <span class="chat-ref-chip-name">{{ img.name }}</span>
                  <button
                    type="button"
                    class="chat-ref-chip-del"
                    @click="removeRefImage('clone', 'background', idx)"
                  >
                    ×
                  </button>
                </span>
              </div>
              <button
                v-if="cloneBackgroundImages.length > 0"
                type="button"
                class="btn btn-danger btn-sm clone-ref-clear"
                @click="cloneBackgroundImages = []"
              >
                ×
              </button>
            </div>
          </div>

          <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: wrap">
            <label
              class="clone-audio-mux-toggle"
              title="Khi tích: Tự động TẮT 100% âm thanh clip AI vừa làm ra và GHÉP đúng 100% nhạc nền + lời của video mẫu gốc vào video thành phẩm!"
            >
              <input
                v-model="keepOriginalCloneAudio"
                type="checkbox"
                @change="onKeepOriginalCloneAudioChange"
              />
              <span>🎵 Tự ghép 100% nhạc &amp; lời video mẫu gốc (Tắt âm AI)</span>
            </label>
          </div>

          <div v-if="cloneStatusText" class="clone-progress-note">
            {{ cloneStatusText }}
          </div>

          <div style="display: flex; gap: 6px; flex-wrap: wrap">
            <button
              type="button"
              class="btn btn-soft btn-sm"
              style="flex: 1; height: 30px; font-weight: 700"
              :disabled="isCloningVideo"
              @click="runBulkClone(false)"
            >
              {{ isCloningVideo ? "⏳ Đang tải ngầm & Clone..." : "🔍 Tải ngầm & Clone Hàng Loạt" }}
            </button>
            <button
              type="button"
              class="btn btn-primary btn-sm"
              style="height: 30px; font-weight: 800"
              :disabled="isCloningVideo"
              @click="runBulkClone(true)"
            >
              🚀 Clone &amp; Tạo Video Ngay
            </button>
          </div>
        </div>

        <!-- Script Topic Input -->
        <div>
          <label class="chat-field-label">Chủ đề hoặc ý tưởng kịch bản Video / Bộ ảnh</label>
          <textarea
            ref="scriptTopicInputEl"
            v-model="scriptTopic"
            rows="2"
            style="min-height: 58px"
            placeholder="VD: 5 cảnh video review & quảng cáo sản phẩm thực tế phong cách TikTok triệu view, giữ nguyên sản phẩm mẫu, góc quay điện ảnh 4K..."
          />
        </div>

        <!-- Script Reference Images -->
        <div>
          <label class="chat-field-label">
            Ảnh tham chiếu đính kèm (Nhiều ảnh Nhân vật · Sản phẩm · Bối cảnh)
          </label>
          <div class="chat-ref-group">
            <div class="chat-ref-slot">
              <button
                type="button"
                class="btn btn-soft btn-sm"
                style="padding: 3px 8px"
                title="Chọn 1 hoặc nhiều ảnh chi tiết Nhân vật"
                @click="triggerFileInput('script', 'character')"
              >
                👤 +Nhân vật
              </button>
              <div class="chat-chips-list">
                <span
                  v-for="(img, idx) in scriptCharacterImages"
                  :key="img.id || idx"
                  class="chat-ref-chip"
                  :title="img.name"
                >
                  <img :src="img.dataUrl" alt="" @click="openImagePreview(img)" />
                  <span class="chat-ref-chip-name">{{ img.name }}</span>
                  <button
                    type="button"
                    class="chat-ref-chip-del"
                    @click="removeRefImage('script', 'character', idx)"
                  >
                    ×
                  </button>
                </span>
              </div>
              <button
                v-if="scriptCharacterImages.length > 0"
                type="button"
                class="btn btn-danger btn-sm"
                style="padding: 1px 5px"
                @click="scriptCharacterImages = []"
              >
                × NV
              </button>
            </div>

            <span class="chat-ref-divider"></span>

            <div class="chat-ref-slot">
              <button
                type="button"
                class="btn btn-soft btn-sm"
                style="padding: 3px 8px"
                title="Chọn 1 hoặc nhiều ảnh Bối cảnh (Không gian / Phòng / Nền)"
                @click="triggerFileInput('script', 'background')"
              >
                🏞️ +Bối cảnh
              </button>
              <div class="chat-chips-list">
                <span
                  v-for="(img, idx) in scriptBackgroundImages"
                  :key="img.id || idx"
                  class="chat-ref-chip"
                  :title="img.name"
                >
                  <img :src="img.dataUrl" alt="" @click="openImagePreview(img)" />
                  <span class="chat-ref-chip-name">{{ img.name }}</span>
                  <button
                    type="button"
                    class="chat-ref-chip-del"
                    @click="removeRefImage('script', 'background', idx)"
                  >
                    ×
                  </button>
                </span>
              </div>
              <button
                v-if="scriptBackgroundImages.length > 0"
                type="button"
                class="btn btn-danger btn-sm"
                style="padding: 1px 5px"
                @click="scriptBackgroundImages = []"
              >
                × BC
              </button>
            </div>

            <span class="chat-ref-divider"></span>

            <div class="chat-ref-slot" style="flex: 1; min-width: 0">
              <button
                type="button"
                class="btn btn-soft btn-sm"
                style="padding: 3px 8px"
                @click="triggerFileInput('script', 'product')"
              >
                📦 +Sản phẩm
              </button>
              <button
                type="button"
                class="btn btn-soft btn-sm"
                style="padding: 3px 8px; font-weight: 800"
                title="Dán link sản phẩm để tự lấy ảnh sản phẩm đính kèm"
                @click="openProductLinksModal('script')"
              >
                🔗 +Link SP
              </button>
              <div class="chat-chips-list">
                <span
                  v-for="(img, idx) in scriptProductImages"
                  :key="img.id || idx"
                  class="chat-ref-chip"
                  :title="img.name"
                >
                  <img :src="img.dataUrl" alt="" @click="openImagePreview(img)" />
                  <span class="chat-ref-chip-name">{{ img.name }}</span>
                  <button
                    type="button"
                    class="chat-ref-chip-del"
                    @click="removeRefImage('script', 'product', idx)"
                  >
                    ×
                  </button>
                </span>
              </div>
              <button
                v-if="scriptProductImages.length > 0"
                type="button"
                class="btn btn-danger btn-sm"
                style="padding: 1px 6px"
                @click="scriptProductImages = []"
              >
                × SP
              </button>
            </div>
          </div>
        </div>

        <!-- 4-Column Options: Scenes, Voice, Duration, Quality -->
        <div class="chat-form-row-4">
          <div>
            <label class="chat-field-label">Số cảnh</label>
            <select v-model.number="scriptCount">
              <option :value="2">2 cảnh</option>
              <option :value="3">3 cảnh</option>
              <option :value="5">5 cảnh</option>
              <option :value="8">8 cảnh</option>
              <option :value="10">10 cảnh</option>
            </select>
          </div>
          <div>
            <label class="chat-field-label">🎙️ Giọng nói (Việt / Anh / Clone)</label>
            <select v-model="scriptVoice">
              <option v-for="v in SCRIPT_VOICE_OPTIONS" :key="v.value" :value="v.value">
                {{ v.label }}
              </option>
            </select>
          </div>
          <div>
            <label class="chat-field-label">Thời lượng (Tới 30p)</label>
            <select v-model="scriptDuration">
              <option v-for="d in SCRIPT_DURATION_OPTIONS" :key="d" :value="d">
                {{ DURATION_FULL_LABELS[d] || d }}
              </option>
            </select>
          </div>
          <div>
            <label class="chat-field-label">Độ phân giải</label>
            <select v-model="scriptQuality">
              <option value="1K">1K (1080p)</option>
              <option value="2K">2K (1440p)</option>
              <option value="4K">4K (Ultra)</option>
            </select>
          </div>
        </div>

        <!-- Generate / Skill / Prompt Library Buttons -->
        <div style="display: flex; gap: 6px; flex-wrap: wrap">
          <button
            type="button"
            class="btn btn-primary"
            style="flex: 1"
            :disabled="generatingScript"
            @click="generateScriptPrompts"
          >
            {{
              generatingScript
                ? scriptProvider === "gemini"
                  ? `⏳ Gemini (${scriptGeminiModel}) đang phân tích & viết kịch bản Video...`
                  : "⏳ Muse-Spark đang viết kịch bản Video..."
                : "✨ Tạo kịch bản Video bằng AI (Gemini / Muse-Spark)"
            }}
          </button>
          <button
            type="button"
            class="btn btn-soft"
            style="font-weight: 800"
            title="Chạy Skill Đạo Diễn Phim Dài xuất chuẩn Format Tool ([CHARACTERS Description] + SCENE 1..N gồm Nhân vật · Giọng · Bối cảnh · Lời thoại · Khóa mạch nối)"
            :disabled="generatingConsistentSkill"
            @click="generateConsistentSkillInChat"
          >
            {{
              generatingConsistentSkill
                ? "⏳ Skill đang viết chuẩn Format Tool..."
                : "🎬 Skill Prompt Chuẩn Format Đồng Nhất"
            }}
          </button>
          <button
            type="button"
            class="btn btn-soft"
            style="font-weight: 800"
            title="Mở Kho 126 Prompt Mẫu Muse Viral & 6 Skill Viết Prompt 6 Tầng"
            @click="promptLibOpen = true"
          >
            📚 Kho 126 Prompt &amp; Skill
          </button>
        </div>

        <!-- Script Output Header & Textarea -->
        <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 2px">
          <label class="chat-field-label" style="margin-bottom: 0">
            Kết quả kịch bản Prompt Tạo Video (có thể chỉnh sửa &amp; sao chép)
          </label>
          <button
            type="button"
            class="btn btn-soft btn-sm"
            style="padding: 2px 8px; font-size: 11px"
            @click="copyScriptResult"
          >
            📋 Sao chép Prompt
          </button>
        </div>
        <textarea
          ref="scriptResultEl"
          v-model="scriptResultOutput"
          class="chat-script-result-textarea"
          placeholder="Nội dung Prompt Tạo Video sẽ xuất hiện tại đây..."
        />

        <!-- Bottom Transfer Actions -->
        <div style="display: flex; gap: 6px; flex-wrap: wrap">
          <button
            type="button"
            class="btn btn-soft"
            style="flex: 1"
            :disabled="transferring"
            @click="pushScriptToBatchTable('', false)"
          >
            📥 Chuyển qua Tạo Video (Tạo Luồng)
          </button>
          <button
            type="button"
            class="btn btn-soft"
            style="font-weight: 800"
            title="Tách bộ Prompt chuẩn Format Tool sang các Ô Video Đồng Nhất (giữ nguyên Nhân vật, Giọng, Lời thoại, Bối cảnh & Khóa mạch nối)"
            :disabled="transferring"
            @click="pushScriptToConsistentStudio()"
          >
            🎞️ Đổ Sang Ô Video Đồng Nhất
          </button>
          <button
            type="button"
            class="btn btn-primary"
            :disabled="transferring"
            @click="pushScriptToBatchTable('', true)"
          >
            🚀 Chuyển qua Bảng &amp; Chạy ngay
          </button>
        </div>
      </div>
    </div>

    <!-- Hidden multi-image file picker -->
    <input
      ref="hiddenImageInputEl"
      type="file"
      accept="image/*"
      multiple
      style="display: none"
      @change="onHiddenImageInputChange"
    />

    <!-- Reusable Modals -->
    <BulkProductLinksModal
      :open="productLinksModalOpen"
      :target="productLinksTarget"
      :target-label="productLinksTarget === 'clone' ? 'Clone Video' : 'Kịch bản AI'"
      @close="productLinksModalOpen = false"
      @imported="onProductLinksImported"
    />

    <MusePromptLibraryModal
      :open="promptLibOpen"
      target-studio="batch"
      @close="promptLibOpen = false"
      @push-prompts="onPushPromptsFromLibrary"
    />

    <MediaPreviewModal
      :open="previewModal.open"
      :title="previewModal.title"
      :src="previewModal.src"
      :is-video="previewModal.isVideo"
      :download-name="previewModal.downloadName"
      @close="previewModal.open = false"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, reactive, ref, watch } from "vue";
import "../styles/chat.css";
import BulkProductLinksModal from "../components/BulkProductLinksModal.vue";
import MediaPreviewModal from "../components/MediaPreviewModal.vue";
import MusePromptLibraryModal from "../components/MusePromptLibraryModal.vue";
import { useAppState, type CanonicalViewKey } from "../composables/useAppState";
import { useAuthStore } from "../composables/useAuthStore";
import { useStudioApi } from "../composables/useStudioApi";
import {
  CLONE_VOICE_OPTIONS,
  DEFAULT_FIXED_VIDEO_PROMPT,
  DURATION_FULL_LABELS,
  buildSlimBatchRowsForDisk,
  fileToImageRef,
  parsePromptLinesFromText,
  parseUrlsFromText,
  snapClientDuration,
  uid,
  type BatchRow,
  type ImageRefItem,
  type MusePromptItem,
  type ProductLinkGroup,
} from "../types/batch";
import {
  buildSlimConsistentStateForDisk,
  compileCharacterBibleFromMasterProfiles,
  createDefaultConsistentSettings,
  matchBackgroundIdFromNote,
  matchCharacterIdsFromLabel,
  normalizeMasterCharacterProfile,
  parseClientDiversePromptsToCards,
  rehydrateMasterBackgrounds,
  rehydrateMasterCharacters,
  type ConsistentCard,
  type ConsistentStudioState,
  type MasterBackgroundProfile,
  type MasterCharacterProfile,
} from "../types/consistent";

interface ChatMessageItem {
  id: string;
  role: "user" | "assistant";
  content: string;
  isWelcome?: boolean;
  streaming?: boolean;
}

interface GeminiModelOption {
  id: string;
  label: string;
}

const BUILTIN_GEMINI_MODEL_OPTIONS: GeminiModelOption[] = [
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

const SCRIPT_VOICE_OPTIONS = [
  { value: "female_young", label: "👩 Nữ Tiếng Việt trẻ trung" },
  { value: "male_young", label: "👨 Nam Tiếng Việt trầm ấm" },
  { value: "female_north", label: "👩 Nữ Tiếng Việt miền Bắc" },
  { value: "female_south", label: "👩 Nữ Tiếng Việt miền Nam" },
  { value: "male_north", label: "👨 Nam Tiếng Việt miền Bắc" },
  { value: "male_south", label: "👨 Nam Tiếng Việt miền Nam" },
  { value: "en_female", label: "🇺🇸 Nữ Tiếng Anh (English)" },
  { value: "en_male", label: "🇺🇸 Nam Tiếng Anh (English)" },
  { value: "en_auto", label: "🇺🇸 Tiếng Anh (Tự theo NV)" },
  { value: "clone_original", label: "🔄 Giống 100% Giọng Video Clone" },
  { value: "auto", label: "🎙️ Tiếng Việt (Tự theo NV)" },
  { value: "mute", label: "🔇 Không lời thoại" },
];

const SCRIPT_DURATION_OPTIONS = [
  "5s",
  "8s",
  "10s",
  "15s",
  "20s",
  "30s",
  "40s",
  "45s",
  "50s",
  "60s",
  "90s",
  "120s",
  "180s",
  "240s",
  "300s",
  "360s",
  "420s",
  "480s",
  "540s",
  "600s",
  "720s",
  "900s",
  "1200s",
  "1500s",
  "1800s",
];

const CHAT_HISTORY_STORAGE_KEY = "mtm_chat_messages_v1";

const { request, mediaUrl } = useStudioApi();
const { guardRunnableTask } = useAuthStore();
const {
  dynamicMenus,
  studioBaseUrl,
  pushToast,
  setActiveTab,
  ensureStudioBaseUrl,
  resolveCanonicalViewKey,
} = useAppState();

// DOM refs
const chatMessagesEl = ref<HTMLElement | null>(null);
const geminiKeyInputEl = ref<HTMLInputElement | null>(null);
const cloneUrlsTextareaEl = ref<HTMLTextAreaElement | null>(null);
const scriptTopicInputEl = ref<HTMLTextAreaElement | null>(null);
const scriptResultEl = ref<HTMLTextAreaElement | null>(null);
const hiddenImageInputEl = ref<HTMLInputElement | null>(null);

// Chat state
const chatModel = ref(localStorage.getItem("mtm_chat_model") || "muse-spark");
const chatPromptInput = ref("");
const chatSending = ref(false);

function createWelcomeMessage(): ChatMessageItem {
  return {
    id: "welcome",
    role: "assistant",
    content: "",
    isWelcome: true,
  };
}

function loadSavedChatMessages(): ChatMessageItem[] {
  try {
    const raw = localStorage.getItem(CHAT_HISTORY_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map((m: Partial<ChatMessageItem>) => ({
          id: m.id || uid("msg"),
          role: m.role === "user" ? "user" : "assistant",
          content: String(m.content || ""),
          isWelcome: Boolean(m.isWelcome),
          streaming: false,
        }));
      }
    }
  } catch {
    // ignore
  }
  return [createWelcomeMessage()];
}

const chatMessages = ref<ChatMessageItem[]>(loadSavedChatMessages());

// Script & Gemini state
const scriptProvider = ref<"gemini" | "muse-spark">(
  (localStorage.getItem("mtm_script_provider") as "gemini" | "muse-spark") || "gemini"
);
const geminiModels = ref<GeminiModelOption[]>([...BUILTIN_GEMINI_MODEL_OPTIONS]);
const scriptGeminiModel = ref(localStorage.getItem("mtm_gemini_model") || "auto");
const scriptGeminiKey = ref("");
const refreshingGeminiModels = ref(false);
const testingGeminiKey = ref(false);

// Clone card state
const cloneUrlsText = ref(localStorage.getItem("mtm_clone_urls_text") || "");
const cloneVideoMode = ref(localStorage.getItem("mtm_clone_video_mode") || "exact_100_clone");
const cloneVoice = ref(localStorage.getItem("mtm_clone_voice") || "clone_original");
const cloneCustomNote = ref(localStorage.getItem("mtm_clone_custom_note") || "");
const keepOriginalCloneAudio = ref(localStorage.getItem("mtm_keep_original_clone_audio") === "1");
const cloneCharacterImages = ref<ImageRefItem[]>([]);
const cloneProductImages = ref<ImageRefItem[]>([]);
const cloneBackgroundImages = ref<ImageRefItem[]>([]);
const isCloningVideo = ref(false);
const cloneStatusText = ref("");

// Script generator state
const scriptTopic = ref(localStorage.getItem("mtm_script_topic") || "");
const scriptCharacterImages = ref<ImageRefItem[]>([]);
const scriptBackgroundImages = ref<ImageRefItem[]>([]);
const scriptProductImages = ref<ImageRefItem[]>([]);
const scriptCount = ref(Number(localStorage.getItem("mtm_script_count") || 3));
const scriptVoice = ref(localStorage.getItem("mtm_script_voice") || "female_young");
const scriptDuration = ref(localStorage.getItem("mtm_script_duration") || "30s");
const scriptQuality = ref(localStorage.getItem("mtm_script_quality") || "2K");
const scriptResultOutput = ref(localStorage.getItem("mtm_script_result") || "");
const generatingScript = ref(false);
const generatingConsistentSkill = ref(false);
const transferring = ref(false);

// File upload & drag/drop state
const pendingUploadScope = ref<"clone" | "script">("script");
const pendingUploadRole = ref<"character" | "background" | "product">("product");
const dragOverSlot = ref("");

// Modals state
const productLinksModalOpen = ref(false);
const productLinksTarget = ref<"clone" | "script">("script");
const promptLibOpen = ref(false);
const previewModal = reactive({
  open: false,
  title: "",
  src: "",
  isVideo: false,
  downloadName: "",
});

const parsedCloneUrls = computed(() => parseUrlsFromText(cloneUrlsText.value));
const cloneLinksBadgeLabel = computed(() =>
  parsedCloneUrls.value.length > 0
    ? `🔗 ${parsedCloneUrls.value.length} link (${parsedCloneUrls.value.length} Video)`
    : "🔗 0 link"
);

// Persist lightweight drafts in localStorage
watch(chatModel, (v) => localStorage.setItem("mtm_chat_model", v));
watch(scriptProvider, (v) => localStorage.setItem("mtm_script_provider", v));
watch(scriptGeminiModel, (v) => localStorage.setItem("mtm_gemini_model", v));
watch(cloneUrlsText, (v) => localStorage.setItem("mtm_clone_urls_text", v));
watch(cloneVideoMode, (v) => localStorage.setItem("mtm_clone_video_mode", v));
watch(cloneVoice, (v) => localStorage.setItem("mtm_clone_voice", v));
watch(cloneCustomNote, (v) => localStorage.setItem("mtm_clone_custom_note", v));
watch(scriptTopic, (v) => localStorage.setItem("mtm_script_topic", v));
watch(scriptCount, (v) => localStorage.setItem("mtm_script_count", String(v)));
watch(scriptVoice, (v) => localStorage.setItem("mtm_script_voice", v));
watch(scriptDuration, (v) => localStorage.setItem("mtm_script_duration", v));
watch(scriptQuality, (v) => localStorage.setItem("mtm_script_quality", v));
watch(scriptResultOutput, (v) => localStorage.setItem("mtm_script_result", v));

function saveChatHistory() {
  try {
    const slim = chatMessages.value.slice(-60).map((m) => ({
      id: m.id,
      role: m.role,
      content: m.content,
      isWelcome: m.isWelcome,
    }));
    localStorage.setItem(CHAT_HISTORY_STORAGE_KEY, JSON.stringify(slim));
  } catch {
    // ignore
  }
}

function scrollChatToBottom() {
  nextTick(() => {
    if (chatMessagesEl.value) {
      chatMessagesEl.value.scrollTop = chatMessagesEl.value.scrollHeight;
    }
  });
}

function switchToCanonicalView(canonicalKey: CanonicalViewKey) {
  const found = dynamicMenus.value.find(
    (m) => resolveCanonicalViewKey(m.menu_code) === canonicalKey
  );
  if (found) {
    setActiveTab(found.menu_code);
  }
}

function syncGeminiModelList(
  modelsList: Array<string | { id?: string; label?: string }> = [],
  selectedModel = ""
) {
  const nextList: GeminiModelOption[] = [];
  if (Array.isArray(modelsList) && modelsList.length > 0) {
    for (const m of modelsList) {
      const id = typeof m === "string" ? m : String(m?.id || "").trim();
      if (!id) continue;
      const label = typeof m === "object" && m?.label ? m.label : id;
      nextList.push({ id, label });
    }
  }
  const listToUse = nextList.length > 0 ? nextList : [...geminiModels.value];
  const targetVal = selectedModel || scriptGeminiModel.value || "auto";
  if (targetVal && !listToUse.some((x) => x.id === targetVal)) {
    listToUse.push({ id: targetVal, label: targetVal });
  }
  geminiModels.value = listToUse;
  scriptGeminiModel.value = targetVal || "auto";
}

async function loadInitialSettings() {
  await ensureStudioBaseUrl();
  const res = await request<Record<string, unknown>>("/admin/settings", {
    silentError: true,
  });
  if (res.ok && res.data) {
    const s = (res.data.settings as Record<string, unknown>) || res.data;
    if (typeof s.geminiApiKey === "string" && s.geminiApiKey.trim()) {
      scriptGeminiKey.value = s.geminiApiKey.trim();
    }
    if (typeof s.geminiModel === "string" && s.geminiModel.trim()) {
      syncGeminiModelList([], s.geminiModel.trim());
    }
    if (typeof s.keepOriginalCloneAudio === "boolean") {
      keepOriginalCloneAudio.value = s.keepOriginalCloneAudio;
      localStorage.setItem("mtm_keep_original_clone_audio", s.keepOriginalCloneAudio ? "1" : "0");
    }
  }
}

onMounted(() => {
  loadInitialSettings();
  scrollChatToBottom();
});

// ==================== CHAT HANDLERS ====================
async function sendChat() {
  const prompt = chatPromptInput.value.trim();
  if (!prompt || chatSending.value) return;
  if (!guardRunnableTask()) return;

  chatPromptInput.value = "";
  chatSending.value = true;

  chatMessages.value.push({
    id: uid("user"),
    role: "user",
    content: prompt,
  });

  const botMsg = reactive<ChatMessageItem>({
    id: uid("bot"),
    role: "assistant",
    content: "⏳ Muse-Spark đang suy nghĩ...",
    streaming: true,
  });
  chatMessages.value.push(botMsg);
  scrollChatToBottom();

  let fullText = "";
  try {
    const base = (await ensureStudioBaseUrl()) || studioBaseUrl.value;
    let streamedOk = false;

    if (base) {
      try {
        const res = await fetch(`${base}/v1/chat/completions`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            model: chatModel.value,
            messages: [{ role: "user", content: prompt }],
            stream: true,
          }),
        });

        if (!res.ok) {
          const errData = (await res.json().catch(() => ({}))) as {
            error?: { message?: string } | string;
          };
          const errMsg =
            typeof errData.error === "string"
              ? errData.error
              : errData.error?.message || `HTTP ${res.status}`;
          throw new Error(errMsg);
        }

        if (res.body) {
          const reader = res.body.getReader();
          const decoder = new TextDecoder("utf-8");
          botMsg.content = "";

          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            const chunkStr = decoder.decode(value, { stream: true });
            for (const line of chunkStr.split("\n")) {
              if (line.startsWith("data: ") && line !== "data: [DONE]") {
                try {
                  const payload = JSON.parse(line.slice(6)) as {
                    choices?: Array<{ delta?: { content?: string } }>;
                  };
                  const delta = payload.choices?.[0]?.delta?.content || "";
                  if (delta) {
                    fullText += delta;
                    botMsg.content = fullText;
                    scrollChatToBottom();
                  }
                } catch {
                  // ignore partial JSON
                }
              }
            }
          }
          streamedOk = true;
        }
      } catch (streamErr) {
        if (!fullText) {
          // Fall back to studioRequest non-streaming call
          const fallback = await request<{
            choices?: Array<{ message?: { content?: string } }>;
          }>("/v1/chat/completions", {
            method: "POST",
            body: {
              model: chatModel.value,
              messages: [{ role: "user", content: prompt }],
              stream: false,
            },
            silentError: true,
          });
          if (fallback.ok && fallback.data?.choices?.[0]?.message?.content) {
            fullText = fallback.data.choices[0].message.content;
            botMsg.content = fullText;
            streamedOk = true;
          } else {
            throw streamErr;
          }
        }
      }
    }

    if (!streamedOk && !fullText) {
      const res = await request<{
        choices?: Array<{ message?: { content?: string } }>;
      }>("/v1/chat/completions", {
        method: "POST",
        body: {
          model: chatModel.value,
          messages: [{ role: "user", content: prompt }],
          stream: false,
        },
      });
      if (!res.ok) {
        throw new Error(res.error || "Không nhận được phản hồi từ Muse-Spark");
      }
      fullText = res.data?.choices?.[0]?.message?.content || "";
    }

    if (!fullText) {
      botMsg.content = "(Không có nội dung trả về)";
    } else {
      botMsg.content = fullText;
      if (!scriptResultOutput.value.trim()) {
        scriptResultOutput.value = fullText;
      }
    }
  } catch (err) {
    botMsg.content = `❌ Lỗi: ${err instanceof Error ? err.message : String(err)}`;
  } finally {
    botMsg.streaming = false;
    chatSending.value = false;
    saveChatHistory();
    scrollChatToBottom();
  }
}

function clearChat() {
  chatMessages.value = [];
  saveChatHistory();
  pushToast("🧹 Đã xóa toàn bộ hội thoại.", "info");
}

function moveChatMsgToScript(text: string) {
  const txt = String(text || "").trim();
  if (!txt) return;
  scriptResultOutput.value = txt;
  nextTick(() => scriptResultEl.value?.focus());
  pushToast("📝 Đã đưa nội dung từ Chatbot sang ô Kịch bản bên phải!", "success");
}

async function pushChatMsgToBatch(text: string) {
  const txt = String(text || "").trim();
  if (!txt) return;
  scriptResultOutput.value = txt;
  await pushScriptToBatchTable(txt, false);
}

// ==================== GEMINI MODELS & API KEY ====================
async function onGeminiModelChange() {
  const cleanModel = String(scriptGeminiModel.value || "auto").trim() || "auto";
  await request("/admin/settings", {
    method: "POST",
    body: { geminiModel: cleanModel },
    silentError: true,
  });
}

async function refreshGeminiModels() {
  refreshingGeminiModels.value = true;
  try {
    const res = await request<{
      models?: Array<string | { id?: string; label?: string }>;
      liveModelIds?: string[];
    }>("/admin/ai/gemini-models", {
      method: "POST",
      body: {
        apiKey: scriptGeminiKey.value.trim(),
        forceRefresh: true,
      },
    });
    if (res.ok && res.data) {
      syncGeminiModelList(res.data.models || [], scriptGeminiModel.value);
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
    }
  } finally {
    refreshingGeminiModels.value = false;
  }
}

async function testAndSaveGeminiKey() {
  const apiKey = scriptGeminiKey.value.trim();
  if (!apiKey) {
    pushToast("Vui lòng nhập Google Gemini API Key (AIzaSy...)!", "error");
    geminiKeyInputEl.value?.focus();
    return;
  }
  testingGeminiKey.value = true;
  try {
    const res = await request<{
      model?: string;
      savedModel?: string;
      autoUpgraded?: boolean;
      models?: Array<string | { id?: string; label?: string }>;
    }>("/admin/ai/test-gemini", {
      method: "POST",
      body: {
        apiKey,
        model: scriptGeminiModel.value || "auto",
      },
    });
    if (res.ok && res.data) {
      syncGeminiModelList(
        res.data.models || [],
        res.data.savedModel || res.data.model || "auto"
      );
      const upgradeNote = res.data.autoUpgraded
        ? ` (Tự nâng cấp lên ${res.data.model} mới nhất)`
        : ` (Model: ${res.data.model})`;
      pushToast(`🟢 Gemini API Key hoạt động tốt${upgradeNote}! Đã lưu tự động.`, "success");
    }
  } finally {
    testingGeminiKey.value = false;
  }
}

// ==================== IMAGE ATTACHMENTS (CLONE & SCRIPT) ====================
function getRefList(scope: "clone" | "script", role: "character" | "background" | "product") {
  if (scope === "clone") {
    if (role === "character") return cloneCharacterImages;
    if (role === "background") return cloneBackgroundImages;
    return cloneProductImages;
  }
  if (role === "character") return scriptCharacterImages;
  if (role === "background") return scriptBackgroundImages;
  return scriptProductImages;
}

function triggerFileInput(
  scope: "clone" | "script",
  role: "character" | "background" | "product"
) {
  pendingUploadScope.value = scope;
  pendingUploadRole.value = role;
  hiddenImageInputEl.value?.click();
}

async function appendFilesToRefList(
  files: FileList | File[],
  scope: "clone" | "script",
  role: "character" | "background" | "product"
) {
  const targetRef = getRefList(scope, role);
  const arr = Array.from(files).filter((f) => f.type.startsWith("image/"));
  if (!arr.length) return;
  for (const f of arr) {
    try {
      const refItem = await fileToImageRef(f, role);
      targetRef.value.push(refItem);
    } catch {
      // ignore unreadable image
    }
  }
  pushToast(`🖼️ Đã đính kèm ${arr.length} ảnh tham chiếu.`, "success");
}

async function onHiddenImageInputChange(e: Event) {
  const input = e.target as HTMLInputElement;
  const files = input.files;
  if (files && files.length > 0) {
    await appendFilesToRefList(files, pendingUploadScope.value, pendingUploadRole.value);
  }
  input.value = "";
}

async function onDropImages(
  e: DragEvent,
  scope: "clone" | "script",
  role: "character" | "background" | "product"
) {
  dragOverSlot.value = "";
  const files = e.dataTransfer?.files;
  if (files && files.length > 0) {
    await appendFilesToRefList(files, scope, role);
  }
}

function removeRefImage(
  scope: "clone" | "script",
  role: "character" | "background" | "product",
  index: number
) {
  const targetRef = getRefList(scope, role);
  targetRef.value.splice(index, 1);
}

function openProductLinksModal(target: "clone" | "script") {
  productLinksTarget.value = target;
  productLinksModalOpen.value = true;
}

function onProductLinksImported(payload: {
  target: string;
  groups: ProductLinkGroup[];
  runImmediately: boolean;
}) {
  const imgs = payload.groups.flatMap((g) => g.prodImgs);
  if (!imgs.length) return;
  if (payload.target === "clone") {
    cloneProductImages.value.push(...imgs);
    pushToast(`📦 Đã gắn ${imgs.length} ảnh sản phẩm vào mục Clone Video!`, "success");
  } else {
    scriptProductImages.value.push(...imgs);
    pushToast(`📦 Đã gắn ${imgs.length} ảnh sản phẩm vào Kịch bản AI!`, "success");
  }
}

function openImagePreview(img: ImageRefItem) {
  previewModal.title = img.name || "Ảnh tham chiếu";
  previewModal.src = img.dataUrl || mediaUrl(img.sourceUrl || "");
  previewModal.isVideo = false;
  previewModal.downloadName = img.name || "reference.png";
  previewModal.open = true;
}

// ==================== BULK CLONE HANDLERS ====================
async function pasteCloneUrls() {
  try {
    const clip = (await navigator.clipboard.readText())?.trim() || "";
    if (clip) {
      cloneUrlsText.value = cloneUrlsText.value.trim()
        ? `${cloneUrlsText.value.trim()}\n${clip}`
        : clip;
      pushToast(
        `📋 Đã dán danh sách link Clone (Tổng: ${parsedCloneUrls.value.length} link = ${parsedCloneUrls.value.length} Video)!`,
        "success"
      );
    }
  } catch {
    cloneUrlsTextareaEl.value?.focus();
    pushToast("Không thể đọc clipboard, hãy bấm Ctrl+V trực tiếp vào ô nhập.", "error");
  }
}

function clearCloneUrls() {
  cloneUrlsText.value = "";
  cloneStatusText.value = "";
  pushToast("🧹 Đã xóa danh sách link Clone.", "info");
}

async function onKeepOriginalCloneAudioChange() {
  localStorage.setItem(
    "mtm_keep_original_clone_audio",
    keepOriginalCloneAudio.value ? "1" : "0"
  );
  await request("/admin/settings", {
    method: "POST",
    body: { keepOriginalCloneAudio: keepOriginalCloneAudio.value },
    silentError: true,
  });
}

async function extractVideoFramesFallback(
  videoUrl: string,
  count = 12
): Promise<{
  durationSec: number;
  aspectRatio: string;
  frames: Array<{ b64: string; mime: string; timeSec: number; dataUrl: string; shot?: number }>;
}> {
  return await new Promise((resolve) => {
    const vid = document.createElement("video");
    vid.crossOrigin = "anonymous";
    vid.muted = true;
    vid.playsInline = true;
    vid.preload = "auto";
    vid.src = mediaUrl(videoUrl);

    const cleanup = () => {
      vid.src = "";
      vid.load();
    };

    const failTimer = setTimeout(() => {
      cleanup();
      resolve({ durationSec: 30, aspectRatio: "9:16", frames: [] });
    }, 15000);

    vid.onloadedmetadata = async () => {
      try {
        const dur = Math.max(1, Math.round(vid.duration || 30));
        const vw = vid.videoWidth || 720;
        const vh = vid.videoHeight || 1280;
        const ratio = vw > vh * 1.15 ? "16:9" : vh > vw * 1.15 ? "9:16" : "1:1";
        const canvas = document.createElement("canvas");
        const scale = Math.min(1, 512 / Math.max(vw, vh));
        canvas.width = Math.max(128, Math.round(vw * scale));
        canvas.height = Math.max(128, Math.round(vh * scale));
        const ctx = canvas.getContext("2d");
        const frames: Array<{ b64: string; mime: string; timeSec: number; dataUrl: string }> = [];

        if (ctx) {
          const total = Math.max(4, Math.min(count, 12));
          for (let i = 0; i < total; i += 1) {
            const t = Math.min(Math.max(0.1, (dur * (i + 0.5)) / total), Math.max(0.2, dur - 0.1));
            await new Promise<void>((resSeek) => {
              const doneSeek = () => {
                vid.removeEventListener("seeked", doneSeek);
                resSeek();
              };
              vid.addEventListener("seeked", doneSeek);
              vid.currentTime = t;
              setTimeout(doneSeek, 1200);
            });
            ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
            const dataUrl = canvas.toDataURL("image/jpeg", 0.78);
            const b64 = dataUrl.split(",")[1] || "";
            if (b64) {
              frames.push({ b64, mime: "image/jpeg", timeSec: Math.round(t * 10) / 10, dataUrl });
            }
          }
        }
        clearTimeout(failTimer);
        cleanup();
        resolve({ durationSec: dur, aspectRatio: ratio, frames });
      } catch {
        clearTimeout(failTimer);
        cleanup();
        resolve({ durationSec: 30, aspectRatio: "9:16", frames: [] });
      }
    };

    vid.onerror = () => {
      clearTimeout(failTimer);
      cleanup();
      resolve({ durationSec: 30, aspectRatio: "9:16", frames: [] });
    };
  });
}

async function runBulkClone(autoRun: boolean) {
  if (isCloningVideo.value) {
    pushToast("⏳ Đang tải ngầm & Clone danh sách video, vui lòng đợi giây lát...", "info");
    return;
  }
  const urls = parsedCloneUrls.value;
  if (!urls.length) {
    pushToast(
      "Vui lòng dán ít nhất 1 link video TikTok, Facebook, YouTube, Instagram hoặc Shopee hợp lệ (bắt đầu bằng https://...)!",
      "error"
    );
    cloneUrlsTextareaEl.value?.focus();
    return;
  }
  if (!guardRunnableTask()) return;

  isCloningVideo.value = true;
  cloneStatusText.value = `⏳ Đang bắt đầu tải ngầm & Clone ${urls.length} link video...`;

  const charList =
    cloneCharacterImages.value.length > 0
      ? cloneCharacterImages.value
      : scriptCharacterImages.value;
  const bgList =
    cloneBackgroundImages.value.length > 0
      ? cloneBackgroundImages.value
      : scriptBackgroundImages.value;
  const prodList =
    cloneProductImages.value.length > 0
      ? cloneProductImages.value
      : scriptProductImages.value;

  const defaultAspect = localStorage.getItem("mtm_bulk_aspect") || "9:16";
  const defaultDuration = localStorage.getItem("mtm_bulk_duration") || scriptDuration.value || "30s";
  const targetQuality = localStorage.getItem("mtm_bulk_quality") || scriptQuality.value || "2K";
  const rowVoice = cloneVoice.value || "clone_original";
  const modeTag =
    cloneVideoMode.value === "similar_script"
      ? "Kịch bản Clone"
      : cloneVideoMode.value === "exact_character_swap"
      ? "Clone 100% Đổi NV"
      : "Clone Giống 100%";

  const createdRows: BatchRow[] = [];
  const clonedPrompts: string[] = [];
  let failedCount = 0;

  try {
    for (let idx = 0; idx < urls.length; idx += 1) {
      const linkUrl = urls[idx];
      const prefixTag = urls.length > 1 ? `[Link ${idx + 1}/${urls.length}] ` : "";
      cloneStatusText.value = `⬇ ${prefixTag}Đang tải ngầm video gốc...`;

      try {
        const dlRes = await request<{
          mediaUrl?: string;
          filename?: string;
          platform?: string;
          title?: string;
          author?: string;
          description?: string;
          transcript?: string;
          durationSec?: number;
          aspectRatio?: string;
          serverFrames?: Array<{
            b64: string;
            mime: string;
            timeSec: number;
            dataUrl?: string;
            shot?: number;
            name?: string;
          }>;
          cloneScan?: {
            scanned?: boolean;
            scanner?: string;
            meta?: Record<string, unknown>;
            dna?: Record<string, unknown> & { shot_count?: number; aspect?: string };
            shots?: unknown[];
          };
        }>("/admin/video/download-source", {
          method: "POST",
          body: { url: linkUrl },
          silentError: true,
        });

        if (!dlRes.ok || !dlRes.data) {
          throw new Error(dlRes.error || "Không tải được video gốc từ đường link này");
        }
        const dl = dlRes.data;

        cloneStatusText.value = `🎞️ ${prefixTag}Đang trích xuất khung hình & phân tích cảnh...`;
        const hasSkillFrames =
          Boolean(dl.cloneScan?.scanned) &&
          Array.isArray(dl.serverFrames) &&
          dl.serverFrames.length > 0;

        let extracted = hasSkillFrames
          ? {
              durationSec: dl.durationSec || Number(dl.cloneScan?.meta?.duration || 30),
              aspectRatio: dl.aspectRatio || dl.cloneScan?.dna?.aspect || defaultAspect,
              frames: dl.serverFrames || [],
            }
          : dl.mediaUrl
          ? await extractVideoFramesFallback(dl.mediaUrl, 12)
          : {
              durationSec: dl.durationSec || 30,
              aspectRatio: dl.aspectRatio || defaultAspect,
              frames: [],
            };

        const finalFrames =
          extracted.frames.length > 0
            ? extracted.frames
            : Array.isArray(dl.serverFrames)
            ? dl.serverFrames
            : [];

        const finalDurationSec = extracted.durationSec || dl.durationSec || 30;
        const targetDuration = snapClientDuration(finalDurationSec);
        const targetAspect = extracted.aspectRatio || dl.aspectRatio || defaultAspect;
        const platTag = String(dl.platform || "VIDEO").toUpperCase();
        const rowId = uid("clone");

        cloneStatusText.value = `✨ ${prefixTag}AI đang phân tích & viết Prompt Clone 100%...`;
        const cloneRes = await request<{ prompt?: string; accountName?: string }>(
          "/admin/ai/clone-video",
          {
            method: "POST",
            body: {
              rowId,
              provider: scriptProvider.value || "auto",
              apiKey: scriptGeminiKey.value.trim(),
              model: scriptGeminiModel.value || "auto",
              videoFilename: dl.filename || "",
              cloneScan: dl.cloneScan || null,
              videoMeta: {
                platform: dl.platform,
                title: dl.title,
                author: dl.author,
                description: dl.description || "",
                transcript: dl.transcript || "",
                durationSec: finalDurationSec,
                aspectRatio: targetAspect,
                sourceUrl: linkUrl,
              },
              frames: finalFrames.map((f) => ({
                b64: f.b64,
                mime: f.mime || "image/jpeg",
                timeSec: f.timeSec ?? 0,
                shot: f.shot || 0,
              })),
              cloneMode: cloneVideoMode.value,
              customInstruction: cloneCustomNote.value.trim(),
              duration: targetDuration,
              aspectRatio: targetAspect,
              quality: targetQuality,
              voice: rowVoice,
              characterImages: charList.map((c) => ({ b64: c.b64, mime: c.mime, name: c.name })),
              backgroundImages: bgList.map((b) => ({ b64: b.b64, mime: b.mime, name: b.name })),
              productImages: prodList.map((p) => ({ b64: p.b64, mime: p.mime, name: p.name })),
            },
            silentError: true,
          }
        );

        if (!cloneRes.ok || !cloneRes.data?.prompt) {
          throw new Error(cloneRes.error || "AI không trả về nội dung Prompt sau khi phân tích video");
        }

        const clonedPrompt = String(cloneRes.data.prompt).trim();
        clonedPrompts.push(clonedPrompt);

        const pickedCloneFrames: ImageRefItem[] = [];
        if (cloneVideoMode.value !== "similar_script" && finalFrames.length > 0) {
          const pickCount = Math.min(8, finalFrames.length);
          for (let fi = 0; fi < pickCount; fi += 1) {
            const srcIdx =
              pickCount === 1
                ? 0
                : Math.round((fi / (pickCount - 1)) * (finalFrames.length - 1));
            const fr = finalFrames[srcIdx];
            if (fr && fr.b64) {
              pickedCloneFrames.push({
                id: uid("cframe"),
                b64: fr.b64,
                mime: fr.mime || "image/jpeg",
                dataUrl: fr.dataUrl || `data:${fr.mime || "image/jpeg"};base64,${fr.b64}`,
                timeSec: fr.timeSec ?? fi,
                name: `shot_${fi + 1}_at_${fr.timeSec ?? fi}s.jpg`,
                role: "clone_frame",
              });
            }
          }
        }

        const clonedChars = charList.map((c) => ({ ...c, role: "character" }));
        const clonedBgs = bgList.map((b) => ({ ...b, role: "background" }));
        const clonedProds = prodList.map((p) => ({ ...p, role: "product" }));
        const shotBadge = dl.cloneScan?.dna?.shot_count
          ? `${dl.cloneScan.dna.shot_count} cảnh`
          : `${pickedCloneFrames.length} ảnh`;

        createdRows.push({
          id: rowId,
          selected: true,
          streamId: `stream_clone_${Date.now()}_${idx + 1}`,
          streamIndex: idx + 1,
          streamLabel:
            cloneVideoMode.value === "plate_mode"
              ? `🧩 PLATE #${idx + 1} (${platTag} · ${shotBadge})`
              : pickedCloneFrames.length > 0
              ? `⚡ Clone 1:1 #${idx + 1} (${platTag} · ${shotBadge})`
              : `Clone #${idx + 1} (${platTag})`,
          productTitle: String(dl.title || `[${modeTag}] Link #${idx + 1}`).trim(),
          stepOrder: 1,
          mode: "video",
          prompt: clonedPrompt,
          customLinePrompt: true,
          aspectRatio: targetAspect,
          duration: targetDuration || defaultDuration,
          quality: targetQuality,
          voice: rowVoice,
          characterImages: clonedChars,
          characterImage: clonedChars[0] || null,
          backgroundImages: clonedBgs,
          backgroundImage: clonedBgs[0] || null,
          productImages: clonedProds,
          productImage: clonedProds[0] || null,
          referenceImage: null,
          linkedImageRowId: "",
          accountId: "",
          accountName: cloneRes.data.accountName || "Tự động LRU",
          status: "idle",
          progressPct: 0,
          progressText: "",
          mediaUrl: "",
          filename: "",
          error: "",
          cloneTag: platTag,
          cloneMode: cloneVideoMode.value,
          cloneSourceUrl: linkUrl,
          cloneSourceVideoFilename: dl.filename || "",
          cloneSourceFrames: pickedCloneFrames,
          cloneScan: dl.cloneScan
            ? {
                scanned: Boolean(dl.cloneScan.scanned),
                scanner: dl.cloneScan.scanner || "",
                meta: dl.cloneScan.meta || {},
                dna: dl.cloneScan.dna || {},
                shots: Array.isArray(dl.cloneScan.shots) ? dl.cloneScan.shots.slice(0, 40) : [],
              }
            : null,
        });
      } catch (linkErr) {
        failedCount += 1;
        pushToast(
          `${prefixTag}Lỗi Clone: ${linkErr instanceof Error ? linkErr.message : String(linkErr)}`,
          "error"
        );
      }
    }

    if (createdRows.length > 0) {
      scriptResultOutput.value =
        createdRows.length === 1
          ? clonedPrompts[0]
          : clonedPrompts.map((p, i) => `[VIDEO #${i + 1}] ${p}`).join("\n\n");

      const linesText = clonedPrompts.map((p) => p.replace(/\r?\n+/g, " ").trim()).join("\n");
      localStorage.setItem("mtm_bulk_lines_text", linesText);
      if (clonedPrompts.length === 1) {
        localStorage.setItem("mtm_fixed_video_prompt", clonedPrompts[0]);
      }

      await prependRowsToBatchStorage(createdRows);
      localStorage.setItem("mtm_batch_rows_dirty", "1");
      cloneStatusText.value =
        failedCount === 0
          ? `✅ Đã Clone xong ${createdRows.length}/${urls.length} Video và đưa sang Bảng Tạo Video!`
          : `⚠️ Clone xong ${createdRows.length}/${urls.length} (Lỗi ${failedCount})`;

      pushToast(
        `🔥 Đã tải ngầm & Clone xong ${createdRows.length}/${urls.length} Link Video!`,
        "success"
      );

      if (autoRun) {
        localStorage.setItem("mtm_prompt_panel_mode", "lines");
        localStorage.setItem("mtm_batch_autorun_pending", "1");
        switchToCanonicalView("batch");
      }
    } else {
      cloneStatusText.value = "❌ Không thể Clone được link video nào. Vui lòng kiểm tra lại link!";
    }
  } finally {
    isCloningVideo.value = false;
  }
}

// ==================== AI SCRIPT GENERATOR ====================
async function generateScriptPrompts() {
  const topic = scriptTopic.value.trim();
  if (!topic) {
    pushToast("Vui lòng nhập chủ đề kịch bản!", "error");
    scriptTopicInputEl.value?.focus();
    return;
  }
  if (scriptProvider.value === "gemini" && !scriptGeminiKey.value.trim()) {
    pushToast(
      "Vui lòng dán Google Gemini API Key vào ô phía trên (hoặc đổi sang nguồn Muse-Spark)!",
      "error"
    );
    geminiKeyInputEl.value?.focus();
    return;
  }

  generatingScript.value = true;
  try {
    const res = await request<{
      provider?: string;
      model?: string;
      text?: string;
      prompts?: string[];
      videoPrompts?: string[];
    }>("/admin/ai/generate-script", {
      method: "POST",
      body: {
        provider: scriptProvider.value,
        apiKey: scriptGeminiKey.value.trim(),
        model: scriptGeminiModel.value || "auto",
        topic,
        count: scriptCount.value,
        mode: "video",
        duration: scriptDuration.value,
        quality: scriptQuality.value,
        voice: scriptVoice.value,
        characterImage: scriptCharacterImages.value[0]
          ? {
              b64: scriptCharacterImages.value[0].b64,
              mime: scriptCharacterImages.value[0].mime,
              name: scriptCharacterImages.value[0].name,
            }
          : null,
        characterImages: scriptCharacterImages.value.map((c) => ({
          b64: c.b64,
          mime: c.mime,
          name: c.name,
        })),
        backgroundImages: scriptBackgroundImages.value.map((b) => ({
          b64: b.b64,
          mime: b.mime,
          name: b.name,
        })),
        productImages: scriptProductImages.value.map((p) => ({
          b64: p.b64,
          mime: p.mime,
          name: p.name,
        })),
      },
    });

    if (res.ok && res.data) {
      const data = res.data;
      const generatedLines =
        Array.isArray(data.videoPrompts) && data.videoPrompts.length > 0
          ? data.videoPrompts
          : Array.isArray(data.prompts) && data.prompts.length > 0
          ? data.prompts.map((l) => l.replace(/^\[(IMAGE|ANH|ẢNH|VIDEO|VID)\]\s*:?\s*/i, "").trim())
          : parsePromptLinesFromText(data.text || "");

      const outText = generatedLines.join("\n") || String(data.text || "").trim();
      scriptResultOutput.value = outText;

      if (outText) {
        localStorage.setItem("mtm_bulk_lines_text", outText);
        localStorage.setItem("mtm_fixed_video_prompt", generatedLines.join(" "));
      }

      pushToast(
        `✨ Đã tạo xong kịch bản Video bằng ${
          data.provider === "gemini" ? `Google Gemini (${data.model || scriptGeminiModel.value})` : "Muse-Spark"
        }! Bấm "📥 Chuyển qua Tạo Video" để đưa sang bảng ngay.`,
        "success"
      );
    }
  } finally {
    generatingScript.value = false;
  }
}

// ==================== CONSISTENT FILM CONTINUITY SKILL ====================
async function generateConsistentSkillInChat() {
  const topic = scriptTopic.value.trim();
  if (!topic) {
    pushToast("Vui lòng nhập chủ đề / cốt truyện phim vào ô Chủ đề trước!", "error");
    scriptTopicInputEl.value?.focus();
    return;
  }

  generatingConsistentSkill.value = true;
  try {
    // Load existing master registry from Consistent Studio if available
    let masterCharacters: MasterCharacterProfile[] = [];
    let masterBackgrounds: MasterBackgroundProfile[] = [];
    let csSettings = createDefaultConsistentSettings();

    const stateRes = await request<{ state?: Record<string, unknown> }>("/admin/consistent/state", {
      silentError: true,
    });
    if (stateRes.ok && stateRes.data?.state) {
      const st = stateRes.data.state as Partial<ConsistentStudioState>;
      if (st.settings) {
        csSettings = { ...csSettings, ...st.settings };
      }
      if (st.masterAssets?.characters) {
        masterCharacters = rehydrateMasterCharacters(st.masterAssets.characters, csSettings.voice);
      }
      if (st.masterAssets?.backgrounds) {
        masterBackgrounds = rehydrateMasterBackgrounds(st.masterAssets.backgrounds);
      }
    }

    const count = Math.max(2, Math.min(30, Number(scriptCount.value || 6)));
    const voice = scriptVoice.value || csSettings.voice || "female_young";

    const res = await request<{ reply?: string; cards?: unknown[] }>("/admin/consistent/chatbot", {
      method: "POST",
      body: {
        message: topic,
        cardCount: count,
        cardDuration: csSettings.duration || "10s",
        aspectRatio: csSettings.aspectRatio || "16:9",
        stylePreset: csSettings.stylePreset || "cinematic_story",
        skillMode: "film_long_continuity",
        characterBible:
          csSettings.characterBible ||
          compileCharacterBibleFromMasterProfiles(masterCharacters, masterBackgrounds),
        characterVoice: voice,
        masterCharacters: masterCharacters.slice(0, 6).map((c) => ({
          code: c.code,
          charName: c.charName,
          personality: c.personality,
          voice: c.voice,
          voiceNote: c.voiceNote,
        })),
        masterBackgrounds: masterBackgrounds.slice(0, 6).map((b) => ({
          code: b.code,
          bgName: b.bgName,
        })),
      },
    });

    if (res.ok && res.data) {
      scriptResultOutput.value = res.data.reply || "";
      pushToast(
        `🎬 Đã tạo kịch bản ${res.data.cards?.length || count} SCENE chuẩn Format Tool! Bấm [🎞️ Đổ Sang Ô Video Đồng Nhất] để dựng phim.`,
        "success"
      );
    }
  } finally {
    generatingConsistentSkill.value = false;
  }
}

// ==================== TRANSFER TO BATCH & CONSISTENT STUDIO ====================
async function prependRowsToBatchStorage(newRows: BatchRow[]) {
  const existingRes = await request<{ rows?: BatchRow[] }>("/admin/batch-rows", {
    silentError: true,
  });
  const existingRows: BatchRow[] = Array.isArray(existingRes.data?.rows)
    ? existingRes.data!.rows.map((r) => ({
        ...r,
        selected: r.status === "running" ? r.selected : false,
      }))
    : [];

  const nowEpoch = Date.now();
  const stampedNew = newRows.map((r, idx) => ({
    ...r,
    batchOrderEpoch: nowEpoch,
    batchOrderSeq: idx + 1,
  }));

  const combined = [...stampedNew, ...existingRows];
  const slim = buildSlimBatchRowsForDisk(combined);
  await request("/admin/batch-rows", {
    method: "POST",
    body: { rows: slim },
  });
}

async function pushScriptToBatchTable(overrideText = "", runImmediately = false) {
  let rawText = String(overrideText || scriptResultOutput.value || "").trim();
  if (!rawText) {
    const assistantMsgs = chatMessages.value.filter(
      (m) => m.role === "assistant" && !m.isWelcome && m.content.trim()
    );
    if (assistantMsgs.length > 0) {
      rawText = assistantMsgs[assistantMsgs.length - 1].content.trim();
      scriptResultOutput.value = rawText;
    }
  }

  const lines = rawText
    .split(/\r?\n/)
    .map((l) =>
      l
        .replace(/^\[(IMAGE|ANH|ẢNH|VIDEO|VID)\]\s*:?\s*/i, "")
        .replace(/^(?:(?:dòng|dong|prompt|cảnh|canh|luồng|luong)\s*\d+\s*[:.\-)]|\d+\s*[.)\-:])\s*/i, "")
        .trim()
    )
    .filter(Boolean);

  if (!lines.length) {
    pushToast("Chưa có nội dung Prompt Video nào để chuyển sang bảng!", "error");
    return false;
  }

  transferring.value = true;
  try {
    const duration = scriptDuration.value || localStorage.getItem("mtm_bulk_duration") || "30s";
    const quality = scriptQuality.value || localStorage.getItem("mtm_bulk_quality") || "2K";
    const voice = scriptVoice.value || localStorage.getItem("mtm_bulk_voice") || "female_young";
    const aspectRatio = localStorage.getItem("mtm_bulk_aspect") || "9:16";

    const joinedLinesText = lines.join("\n");
    const fullPromptText = lines.join(" ");

    localStorage.setItem("mtm_bulk_lines_text", joinedLinesText);
    localStorage.setItem("mtm_fixed_video_prompt", fullPromptText);
    localStorage.setItem("mtm_bulk_duration", duration);
    localStorage.setItem("mtm_bulk_quality", quality);
    localStorage.setItem("mtm_bulk_voice", voice);
    localStorage.setItem("mtm_prompt_panel_mode", "lines");

    const clonedChars = scriptCharacterImages.value.map((c) => ({ ...c, role: "character" }));
    const clonedBgs = scriptBackgroundImages.value.map((b) => ({ ...b, role: "background" }));
    const createdRows: BatchRow[] = [];

    if (scriptProductImages.value.length > 0) {
      for (let i = 0; i < scriptProductImages.value.length; i += 1) {
        const prodImg = scriptProductImages.value[i];
        const nextIdx = i + 1;
        const streamId = prodImg.id || `stream_sp_${Date.now()}_${nextIdx}`;
        const shortName = (prodImg.name || `SP ${nextIdx}`).replace(/\.[^.]+$/, "").slice(0, 18);
        const rowPrompt = lines[i] || fullPromptText || DEFAULT_FIXED_VIDEO_PROMPT;
        const prodItem: ImageRefItem = { ...prodImg, id: streamId, role: "product" };
        createdRows.push({
          id: uid("script"),
          selected: true,
          streamId,
          streamIndex: nextIdx,
          streamLabel: `Luồng SP #${nextIdx} (${shortName})`,
          stepOrder: 1,
          mode: "video",
          prompt: rowPrompt,
          customLinePrompt: true,
          aspectRatio,
          duration,
          quality,
          voice,
          characterImages: clonedChars.map((c) => ({ ...c })),
          characterImage: clonedChars[0] || null,
          backgroundImages: clonedBgs.map((b) => ({ ...b })),
          backgroundImage: clonedBgs[0] || null,
          productImages: [prodItem],
          productImage: prodItem,
          referenceImage: null,
          linkedImageRowId: "",
          accountId: "",
          accountName: "Tự động LRU",
          status: "idle",
          progressPct: 0,
          progressText: "",
          mediaUrl: "",
          filename: "",
          error: "",
        });
      }
    } else {
      lines.forEach((linePrompt, idx) => {
        const nextIdx = idx + 1;
        const rowId = uid("script");
        createdRows.push({
          id: rowId,
          selected: true,
          streamId: `stream_script_${nextIdx}_${rowId}`,
          streamIndex: nextIdx,
          streamLabel: `Luồng Video #${nextIdx}`,
          stepOrder: 1,
          mode: "video",
          prompt: linePrompt,
          customLinePrompt: true,
          aspectRatio,
          duration,
          quality,
          voice,
          characterImages: clonedChars.map((c) => ({ ...c })),
          characterImage: clonedChars[0] || null,
          backgroundImages: clonedBgs.map((b) => ({ ...b })),
          backgroundImage: clonedBgs[0] || null,
          productImages: [],
          productImage: null,
          referenceImage: null,
          linkedImageRowId: "",
          accountId: "",
          accountName: "Tự động LRU",
          status: "idle",
          progressPct: 0,
          progressText: "",
          mediaUrl: "",
          filename: "",
          error: "",
        });
      });
    }

    await prependRowsToBatchStorage(createdRows);
    localStorage.setItem("mtm_batch_rows_dirty", "1");
    if (runImmediately) {
      localStorage.setItem("mtm_batch_autorun_pending", "1");
    }
    switchToCanonicalView("batch");
    pushToast(
      runImmediately
        ? `🚀 Đã chuyển ${createdRows.length} Luồng Video sang Bảng Tạo Video & tự động bắt đầu chạy!`
        : `📥 Đã chuyển ${lines.length} dòng Prompt sang Bảng Tạo Video (Sẵn sàng ${createdRows.length} Luồng ở Chờ chạy)!`,
      "success"
    );
    return true;
  } finally {
    transferring.value = false;
  }
}

async function pushScriptToConsistentStudio(overrideText = "") {
  const raw = String(overrideText || scriptResultOutput.value || "").trim();
  if (!raw) {
    pushToast("Chưa có nội dung Prompt trong ô Kết quả để đổ sang Video Đồng Nhất!", "error");
    return;
  }

  const parsed = parseClientDiversePromptsToCards(raw, "auto");
  if (!parsed.cards.length) {
    pushToast("Không tách được SCENE hợp lệ từ nội dung hiện tại.", "error");
    return;
  }

  transferring.value = true;
  try {
    let currentSettings = createDefaultConsistentSettings();
    let masterCharacters: MasterCharacterProfile[] = [];
    let masterBackgrounds: MasterBackgroundProfile[] = [];
    let existingMergedFilm = null;

    const stateRes = await request<{ state?: Record<string, unknown> }>("/admin/consistent/state", {
      silentError: true,
    });
    if (stateRes.ok && stateRes.data?.state) {
      const st = stateRes.data.state as Partial<ConsistentStudioState>;
      if (st.settings) currentSettings = { ...currentSettings, ...st.settings };
      if (st.masterAssets?.characters) {
        masterCharacters = rehydrateMasterCharacters(st.masterAssets.characters, currentSettings.voice);
      }
      if (st.masterAssets?.backgrounds) {
        masterBackgrounds = rehydrateMasterBackgrounds(st.masterAssets.backgrounds);
      }
      existingMergedFilm = st.lastMergedFilm || null;
    }

    if (parsed.characterBible) {
      currentSettings.characterBible = parsed.characterBible;
    }

    // Merge any newly parsed character profiles into masterCharacters if not already present
    if (Array.isArray(parsed.characterProfiles) && parsed.characterProfiles.length > 0) {
      for (let i = 0; i < parsed.characterProfiles.length; i += 1) {
        const prof = parsed.characterProfiles[i];
        const exists = masterCharacters.some(
          (c) =>
            (prof.code && c.code.toLowerCase() === prof.code.toLowerCase()) ||
            (prof.charName && c.charName.toLowerCase() === prof.charName.toLowerCase())
        );
        if (!exists && (prof.charName || prof.code)) {
          masterCharacters.push(
            normalizeMasterCharacterProfile(prof, masterCharacters.length, currentSettings.voice)
          );
        }
      }
    }

    const newCards: ConsistentCard[] = parsed.cards.map((c, idx) => {
      const charLabel = String(c.characterLabel || "").trim();
      const bgNote = String(c.backgroundNote || "").trim();
      const matchedCharIds = matchCharacterIdsFromLabel(charLabel, masterCharacters);
      const matchedBgId = matchBackgroundIdFromNote(bgNote, masterBackgrounds);
      return {
        id: uid(`cs_${idx + 1}`),
        shortTitle: String(c.shortTitle || `Cảnh ${idx + 1}`),
        title: String(c.title || `Cảnh ${idx + 1}`),
        prompt: String(c.prompt || ""),
        selectedCharacterIds: matchedCharIds,
        characterLabel: charLabel,
        dialogue: String(c.dialogue || ""),
        selectedBackgroundId: matchedBgId,
        backgroundNote: bgNote,
        continuityBridge: String(c.continuityBridge || ""),
        _hasExplicitSceneVoice: Boolean(c._hasExplicitSceneVoice),
        aspectRatio: currentSettings.aspectRatio || "16:9",
        duration: currentSettings.duration || "10s",
        quality: scriptQuality.value || currentSettings.quality || "2K",
        voice: String(c.voice || scriptVoice.value || currentSettings.voice || "female_young"),
        accountId: "",
        accountName: "Tự động LRU",
        selected: true,
        vieneuVoiceDubbed: false,
        vieneuVoiceLabel: "",
        subtitled: false,
        runFolder: "",
        status: "idle",
        progressPct: 0,
        progressText: "",
        mediaUrl: "",
        filename: "",
        error: "",
        characterImages: [],
        backgroundImages: [],
      };
    });

    const nextState: ConsistentStudioState = {
      settings: currentSettings,
      masterAssets: {
        characters: masterCharacters,
        backgrounds: masterBackgrounds,
      },
      cards: newCards,
      chatHistory: [],
      lastMergedFilm: existingMergedFilm,
    };

    await request("/admin/consistent/state", {
      method: "POST",
      body: { state: buildSlimConsistentStateForDisk(nextState) },
    });
    localStorage.setItem("mtm_consistent_state_dirty", "1");

    switchToCanonicalView("consistent");
    pushToast(
      `🎞️ Đã đổ ${newCards.length} SCENE sang Ô Video Đồng Nhất!`,
      "success"
    );
  } finally {
    transferring.value = false;
  }
}

// ==================== MUSE 126 PROMPT LIBRARY CALLBACK ====================
async function onPushPromptsFromLibrary(payload: {
  target: "batch" | "consistent" | "images";
  items: MusePromptItem[];
}) {
  const texts = payload.items
    .map((it) => String(it.promptEn || it.prompt || "").trim())
    .filter(Boolean);
  if (!texts.length) return;

  const combined = texts.join("\n");
  scriptResultOutput.value = combined;

  if (payload.target === "consistent") {
    await pushScriptToConsistentStudio(combined);
  } else if (payload.target === "batch") {
    await pushScriptToBatchTable(combined, false);
  } else {
    pushToast(`📚 Đã nạp ${texts.length} mẫu Prompt vào khung Kịch bản!`, "success");
  }
}

// ==================== CLIPBOARD HELPERS ====================
async function copyText(text: string, toastMsg = "📋 Đã sao chép nội dung!") {
  const clean = String(text || "").trim();
  if (!clean) {
    pushToast("Không có nội dung để sao chép.", "error");
    return;
  }
  await window.megaToolApi.copyText(clean);
  pushToast(toastMsg, "success");
}

async function copyScriptResult() {
  await copyText(scriptResultOutput.value, "📋 Đã sao chép toàn bộ Prompt kịch bản!");
}
</script>
