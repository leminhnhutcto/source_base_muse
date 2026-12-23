<template>
  <div class="batch-view-root">
    <!-- ==================== STUDIO TOPBAR (2 ROWS) ==================== -->
    <div class="studio-topbar">
      <div class="studio-topbar-main">
        <div class="topbar-left">
          <div class="view-title">
            <span>🎬</span>
            <span>Bảng sản xuất Video hàng loạt</span>
          </div>
          <div class="stat-pills">
            <span class="stat-pill">Tổng: <strong>{{ stats.total }}</strong></span>
            <span class="stat-pill accent">Đã chọn: <strong>{{ stats.selected }}</strong></span>
            <span class="stat-pill">Đang tạo: <strong>{{ stats.running }}</strong></span>
            <span class="stat-pill">Hoàn tất: <strong>{{ stats.done }}</strong></span>
          </div>
        </div>

        <div class="topbar-action-cluster">
          <label
            class="cs-thread-quick-pill"
            title="Chọn nhanh số luồng chạy song song cùng lúc (1–16 luồng)"
          >
            <span>⚡ Luồng:</span>
            <select v-model.number="config.concurrency" class="cs-thread-quick-select" @change="onConcurrencyChange">
              <option v-for="n in 16" :key="n" :value="n">{{ n }} luồng</option>
            </select>
          </label>
          <button
            class="btn btn-soft btn-sm"
            type="button"
            title="Tạo ngay các Luồng Video mới theo số luồng hoặc danh sách Prompt đang nhập"
            @click="quickCreateStreamsTop"
          >
            ➕ Tạo Luồng
          </button>
          <button
            class="btn btn-primary btn-sm btn-glow-run"
            type="button"
            @click="runSelectedBatch"
          >
            🚀 Chạy hàng loạt
          </button>
          <button
            class="btn btn-warn btn-sm"
            type="button"
            title="Hủy tạo các luồng đang chạy hoặc đang xếp hàng chờ"
            @click="cancelBatchGeneration()"
          >
            ⏹ Hủy Tạo
          </button>
          <button
            class="btn btn-soft btn-sm"
            type="button"
            style="font-weight: 800"
            title="Chèn nhạc nền hàng loạt vào các Video đã tạo"
            @click="openBulkMusicModal"
          >
            🎵 Chèn Nhạc Hàng Loạt
          </button>
          <button
            class="btn btn-soft btn-sm"
            type="button"
            title="Tải các Video đã chọn về máy theo đúng thứ tự luồng 01, 02, 03... và tên Tiếng Việt"
            @click="downloadSelectedBatch"
          >
            ⬇ Tải Video
          </button>
          <button
            class="btn btn-soft btn-sm"
            type="button"
            title="Mở Thư Mục Lưu Video Đã Tạo trên máy tính"
            @click="openMediaFolder"
          >
            📂 Thư Mục Lưu Video Đã Tạo
          </button>
          <button
            class="btn btn-danger btn-sm"
            type="button"
            title="Xóa hàng loạt các luồng đã tích chọn"
            @click="deleteSelectedBatch"
          >
            🗑 Xóa hàng loạt
          </button>
        </div>
      </div>

      <div class="studio-topbar-sub">
        <div class="topbar-action-cluster">
          <button
            class="btn btn-soft btn-sm"
            type="button"
            title="Ẩn hoặc hiện khung thiết lập thông số & kịch bản phía trên"
            @click="toggleSetupDrawer"
          >
            {{ setupDrawerHidden ? "👁 Hiện thiết lập" : "🙈 Ẩn thiết lập" }}
          </button>
          <button
            class="btn btn-soft btn-sm"
            type="button"
            @click="navigateToView('chat')"
          >
            ✨ Kịch bản AI
          </button>
          <button
            class="btn btn-primary btn-sm"
            type="button"
            style="font-weight: 800"
            title="Mở Kho 126 Prompt Mẫu Muse Viral + 6 Skill Viết Prompt Chuẩn Muse 6 Tầng"
            @click="promptLibModalOpen = true"
          >
            📚 Kho 126 Prompt &amp; Skill
          </button>
          <button
            class="btn btn-soft btn-sm"
            type="button"
            title="Dán link video TikTok, Facebook, YouTube, Instagram hoặc Shopee để tải ngầm và Clone"
            @click="openPromptMode('clone')"
          >
            🔥 Clone Video
          </button>
          <button
            class="btn btn-soft btn-sm"
            type="button"
            title="Nhập hoặc dán danh sách nhiều Prompt theo từng dòng (Mỗi dòng = 1 Luồng Video)"
            @click="openPromptMode('lines')"
          >
            📝 Prompt dòng
          </button>
          <button
            class="btn btn-soft btn-sm"
            type="button"
            title="Upload file .TXT từ máy tính để tự động nhập danh sách Prompt"
            @click="linesTxtInputRef?.click()"
          >
            📄 Upload .TXT Prompt
          </button>
          <button
            class="btn btn-soft btn-sm"
            type="button"
            title="Chọn hoặc ném nhiều ảnh sản phẩm vào — Mỗi sản phẩm tự động tạo 1 Luồng Video"
            @click="triggerUploadAsset('bulk', 'product')"
          >
            📦 +Ném Ảnh SP
          </button>
          <button
            class="btn btn-primary btn-sm"
            type="button"
            title="Dán hàng loạt link sản phẩm để Tool tự lấy ảnh sản phẩm từ link đi tạo Video"
            @click="openProductLinksModal('bulk')"
          >
            🔗 +Dán Link SP
          </button>
        </div>

        <div class="topbar-action-cluster">
          <!-- Live Muse API Quota Pill -->
          <div
            class="muse-api-live-quota-pill"
            :class="`is-${museApiQuotaUi.level}`"
            title="Hiển thị & kiểm tra dung lượng còn lại của API Muse theo thời gian thực"
          >
            <button
              type="button"
              class="muse-api-quota-main-btn"
              @click="museApiDrawerOpen = !museApiDrawerOpen"
            >
              <span>🔑</span>
              <span class="muse-api-quota-body">
                <span class="muse-api-quota-line">
                  <strong>API Muse:</strong> {{ museApiQuotaUi.pillText }}
                </span>
                <span v-if="museApiQuotaUi.keyCount > 0" class="muse-api-quota-mini-track">
                  <span
                    class="muse-api-quota-mini-fill"
                    :class="`level-${museApiQuotaUi.level}`"
                    :style="{ width: `${museApiQuotaUi.pct}%` }"
                  />
                </span>
              </span>
            </button>
            <button
              type="button"
              class="btn btn-soft btn-xs"
              :disabled="checkingMuseQuota"
              title="Kiểm tra ngay dung lượng còn lại của API Muse"
              @click="checkMuseApiQuota(true)"
            >
              {{ checkingMuseQuota ? "⏳" : "🔍 Check" }}
            </button>
          </div>

          <button
            class="btn btn-soft btn-sm"
            type="button"
            title="Hiện và xếp gọn các cửa sổ Chrome dạng lưới nhỏ trên màn hình"
            @click="showChromeWindows"
          >
            👁 Hiện Chrome
          </button>
          <button
            class="btn btn-sm"
            type="button"
            title="Ẩn toàn bộ cửa sổ Chrome khỏi màn hình (Chạy ngầm)"
            @click="hideChromeWindows"
          >
            🙈 Ẩn
          </button>
          <label
            class="auto-reset-pill-toggle"
            title="Bỏ tích = Chạy trực tiếp bằng IP máy mình. Tích chọn = Bật xoay vòng Proxy US/Canada."
          >
            <input type="checkbox" v-model="useProxyInline" @change="onToggleProxyInline" />
            <span>{{ useProxyInline ? "🌍 Xoay Proxy" : "🏠 IP của mình" }}</span>
          </label>
          <label
            class="auto-reset-pill-toggle"
            title="Tự động làm mới phiên làm việc trên tài khoản trước khi tạo video mới"
          >
            <input type="checkbox" v-model="autoResetMuseBeforeRun" @change="saveAutoResetPref" />
            <span>⚡ Tự làm mới</span>
          </label>
          <button
            class="btn btn-warn btn-sm"
            type="button"
            title="Làm mới dữ liệu phiên cũ trên tài khoản Muse.ai"
            @click="museResetModalOpen = true"
          >
            🧹 Làm mới phiên
          </button>
        </div>
      </div>
    </div>

    <!-- ==================== LIVE MUSE API QUOTA INLINE DRAWER ==================== -->
    <div v-if="museApiDrawerOpen" class="card muse-api-inline-drawer">
      <div class="muse-api-inline-drawer-head">
        <div class="row" style="gap: 8px">
          <strong>📊 Dung Lượng Còn Lại API Muse (Cập nhật trực tiếp khi chạy)</strong>
          <span class="badge" :class="museApiQuotaUi.badgeClass">{{ museApiQuotaUi.headline }}</span>
          <span v-if="museApiQuotaUi.subline" style="font-size: 11.5px; color: var(--text-muted)">
            {{ museApiQuotaUi.subline }}
          </span>
        </div>
        <div class="row" style="gap: 6px">
          <button
            type="button"
            class="btn btn-primary btn-sm"
            :disabled="checkingMuseQuota"
            @click="checkMuseApiQuota(true)"
          >
            {{ checkingMuseQuota ? "⏳ Đang kiểm tra..." : "🔍 Check Dung Lượng Ngay" }}
          </button>
          <button
            type="button"
            class="btn btn-soft btn-sm"
            @click="navigateToView('api')"
          >
            ⚙ Cài đặt API Key
          </button>
          <button type="button" class="btn btn-sm" @click="museApiDrawerOpen = false">
            ✕ Thu gọn
          </button>
        </div>
      </div>

      <div v-if="museApiStatus.keys && museApiStatus.keys.length > 0" class="muse-api-quota-key-grid">
        <div v-for="(k, idx) in museApiStatus.keys" :key="k.id || idx" class="muse-api-key-card">
          <div class="row" style="justify-content: space-between">
            <strong>{{ k.label || k.maskedKey || `API Key #${idx + 1}` }}</strong>
            <span
              class="badge"
              :class="
                k.level === 'danger'
                  ? 'badge-danger'
                  : k.level === 'warn'
                  ? 'badge-warning'
                  : 'badge-success'
              "
            >
              {{ k.headlineVi || k.status || "OK" }}
            </span>
          </div>
          <div v-if="k.sublineVi || k.error" style="font-size: 11px; color: var(--text-muted)">
            {{ k.error || k.sublineVi }}
          </div>
          <div v-if="k.remainPct !== undefined && k.remainPct !== null" class="mini-progress-track">
            <div class="mini-progress-fill" :style="{ width: `${Math.max(0, Math.min(100, k.remainPct))}%` }" />
          </div>
        </div>
      </div>
      <div v-else style="font-size: 12px; color: var(--text-muted)">
        Chưa gắn API Key Muse. Bấm <strong>⚙ Cài đặt API Key</strong> để cấu hình hoặc tiếp tục chạy qua trình duyệt Chrome.
      </div>
    </div>

    <!-- ==================== COLLAPSIBLE BULK SETUP DRAWER ==================== -->
    <div v-show="!setupDrawerHidden" class="batch-drawer">
      <div class="batch-drawer-grid">
        <!-- LEFT PANEL: 3 PROMPT MODES (LINES / FIXED / CLONE) -->
        <div class="bulk-prompt-panel">
          <div class="bulk-panel-header">
            <div class="row" style="gap: 4px">
              <button
                type="button"
                class="btn btn-sm"
                :class="promptMode === 'lines' ? 'btn-primary' : ''"
                style="padding: 3px 8px; font-size: 11px; font-weight: 800"
                @click="setPromptMode('lines')"
              >
                📝 Prompt Theo Dòng
              </button>
              <button
                type="button"
                class="btn btn-sm"
                :class="promptMode === 'fixed' ? 'btn-primary' : ''"
                style="padding: 3px 8px; font-size: 11px; font-weight: 700"
                @click="setPromptMode('fixed')"
              >
                📌 Prompt Cố Định
              </button>
              <button
                type="button"
                class="btn btn-sm"
                :class="promptMode === 'clone' ? 'btn-primary' : ''"
                style="padding: 3px 8px; font-size: 11px; font-weight: 800"
                @click="setPromptMode('clone')"
              >
                🔥 Clone Video (TikTok/FB/YT/IG/Shopee)
              </button>
            </div>

            <!-- Controls for Lines Mode -->
            <div v-if="promptMode === 'lines'" class="row" style="gap: 4px">
              <span class="bulk-panel-badge">📝 {{ promptLinesList.length }} dòng</span>
              <button
                type="button"
                class="btn btn-soft btn-xs"
                @click="promptLibModalOpen = true"
              >
                📚 126 Mẫu Muse
              </button>
              <button type="button" class="btn btn-soft btn-xs" @click="linesTxtInputRef?.click()">
                📄 Upload .TXT
              </button>
              <button type="button" class="btn btn-xs" @click="pasteIntoLines">📋 Dán</button>
              <button type="button" class="btn btn-danger btn-xs" @click="bulkLinesText = ''">
                🧹
              </button>
            </div>

            <!-- Controls for Fixed Mode -->
            <div v-else-if="promptMode === 'fixed'" class="row" style="gap: 4px">
              <button type="button" class="btn btn-soft btn-xs" @click="fixedTxtInputRef?.click()">
                📄 Upload .TXT
              </button>
              <button
                type="button"
                class="btn btn-primary btn-xs"
                @click="applyFixedPromptToPendingRows"
              >
                🎯 Áp mô tả chung cho bảng
              </button>
              <button type="button" class="btn btn-xs" @click="resetDefaultFixedPrompt">
                ↺ Mẫu mặc định
              </button>
            </div>

            <!-- Controls for Clone Mode -->
            <div v-else class="row" style="gap: 4px">
              <span class="bulk-panel-badge">🔗 {{ cloneUrlsList.length }} link</span>
              <span class="bulk-panel-badge">{{ cloneStatusLabel }}</span>
              <button type="button" class="btn btn-xs" @click="cloneTxtInputRef?.click()">
                📂 .TXT
              </button>
              <button type="button" class="btn btn-xs" @click="pasteIntoClone">📋 Dán</button>
              <button type="button" class="btn btn-danger btn-xs" @click="cloneUrlsText = ''">
                🧹
              </button>
            </div>
          </div>

          <!-- MODE 1: LINE-BY-LINE -->
          <div v-if="promptMode === 'lines'" class="col" style="flex: 1; gap: 6px">
            <textarea
              v-model="bulkLinesText"
              class="bulk-resizable-prompt"
              rows="6"
              spellcheck="false"
              placeholder="Dán danh sách Prompt hàng loạt vào đây (Mỗi dòng = 1 Prompt = 1 Luồng Video riêng)...&#10;Dòng 1: Cảnh quay cận cảnh sản phẩm trên bàn gỗ sáng tự nhiên, chuyển động mượt 4K...&#10;Dòng 2: Người mẫu cầm sản phẩm trải nghiệm thực tế, phong cách UGC chân thực 9:16..."
            />
            <div class="row" style="gap: 5px">
              <button
                type="button"
                class="btn btn-primary btn-sm"
                style="font-weight: 800; font-size: 11px"
                @click="createStreamsFromLines('append')"
              >
                ➕ Tạo Luồng theo từng dòng
              </button>
              <button
                type="button"
                class="btn btn-soft btn-sm"
                style="font-weight: 700; font-size: 11px"
                @click="assignLinesToExistingRows"
              >
                🎯 Gán theo dòng vào Luồng
              </button>
              <button
                type="button"
                class="btn btn-sm"
                style="font-size: 11px"
                @click="createStreamsFromLines('replace')"
              >
                🔄 Thay mới bảng
              </button>
              <button
                type="button"
                class="btn btn-soft btn-sm"
                style="font-weight: 800; font-size: 11px"
                @click="linesTxtInputRef?.click()"
              >
                📄 Upload file .TXT
              </button>
            </div>
          </div>

          <!-- MODE 2: FIXED PROMPT -->
          <div v-else-if="promptMode === 'fixed'" class="col" style="flex: 1; gap: 6px">
            <textarea
              v-model="fixedPromptText"
              class="bulk-resizable-prompt"
              rows="6"
              spellcheck="false"
              placeholder="Nhập Prompt Tạo Video cố định. Tự động lưu và áp dụng cho mọi Luồng..."
            />
            <div class="row" style="justify-content: space-between; gap: 6px">
              <div class="row" style="gap: 5px">
                <span style="font-size: 11px; color: var(--text-muted); font-weight: 600">
                  Số luồng:
                </span>
                <input
                  v-model.number="promptStreamCount"
                  type="number"
                  min="1"
                  step="1"
                  style="width: 62px; height: 27px; padding: 2px 5px; text-align: center; font-weight: 700"
                />
                <button
                  type="button"
                  class="btn btn-primary btn-sm"
                  style="font-size: 11px; font-weight: 700"
                  @click="createStreamsFromPrompt(promptStreamCount)"
                >
                  ➕ Tạo Luồng từ Prompt
                </button>
                <button
                  type="button"
                  class="btn btn-soft btn-sm"
                  style="font-size: 11px"
                  @click="createStreamsFromPrompt(1)"
                >
                  + Thêm 1 Luồng
                </button>
              </div>
              <div class="row" style="gap: 5px">
                <button
                  type="button"
                  class="btn btn-soft btn-sm"
                  style="font-size: 11px"
                  @click="triggerUploadAsset('bulk', 'product')"
                >
                  📦 +Ảnh SP
                </button>
                <button
                  type="button"
                  class="btn btn-primary btn-sm"
                  style="font-size: 11px; font-weight: 800"
                  @click="openProductLinksModal('bulk')"
                >
                  🔗 +Link SP
                </button>
              </div>
            </div>
          </div>

          <!-- MODE 3: CLONE VIDEO -->
          <div v-else class="col" style="flex: 1; gap: 6px">
            <textarea
              v-model="cloneUrlsText"
              class="bulk-resizable-clone-prompt"
              rows="4"
              spellcheck="false"
              placeholder="🔗 Dán 1 hoặc nhiều link Video TikTok / Facebook / YouTube / Instagram / Shopee (Mỗi dòng 1 link = 1 Luồng Video riêng)..."
            />

            <div class="clone-controls-row">
              <select v-model="cloneMode" style="height: 28px; padding: 2px 5px; font-size: 11px; font-weight: 700">
                <option value="exact_100_clone">🎯 Sao chép bố cục 1:1</option>
                <option value="plate_mode">🧩 Giữ khung nền gốc</option>
                <option value="exact_character_swap">🎭 Đổi Nhân vật / SP / Bối cảnh</option>
                <option value="similar_script">📝 Lấy ý tưởng kịch bản tương tự</option>
              </select>
              <select v-model="cloneVoice" style="height: 28px; padding: 2px 5px; font-size: 11px; font-weight: 700">
                <option v-for="v in CLONE_VOICE_OPTIONS" :key="v.value" :value="v.value">
                  {{ v.label }}
                </option>
              </select>
              <input
                v-model="cloneCustomNote"
                type="text"
                style="height: 28px; padding: 3px 6px; font-size: 11px"
                placeholder="Ghi chú thêm (Tự nhận NV, BC, SP)..."
              />
              <button
                type="button"
                class="btn btn-soft btn-sm"
                style="height: 28px; font-size: 11px; font-weight: 700"
                :disabled="isCloningVideo"
                @click="runCloneVideos(false)"
              >
                {{ isCloningVideo ? "⏳ Đang Clone..." : "🔍 Tải & Clone" }}
              </button>
              <button
                type="button"
                class="btn btn-primary btn-sm"
                style="height: 28px; font-size: 11px; font-weight: 800"
                :disabled="isCloningVideo"
                @click="runCloneVideos(true)"
              >
                🚀 Clone &amp; Chạy
              </button>
            </div>

            <!-- Clone Reference Assets Slots -->
            <div class="clone-ref-assets-bar">
              <div
                class="clone-ref-slot"
                :class="{ 'has-items': cloneCharacterImages.length > 0 }"
                @dragover.prevent
                @drop.prevent="onDropAssets($event, 'clone', 'character')"
              >
                <button
                  type="button"
                  class="btn btn-soft btn-sm clone-ref-btn"
                  @click="triggerUploadAsset('clone', 'character')"
                >
                  👤 +Nhân vật
                </button>
                <div class="product-chips-strip">
                  <span v-for="(img, idx) in cloneCharacterImages" :key="img.id || idx" class="product-chip">
                    <img :src="img.dataUrl" alt="" @click="openImagePreview(img.dataUrl, img.name)" />
                    <button type="button" class="product-chip-del" @click="cloneCharacterImages.splice(idx, 1)">×</button>
                  </span>
                </div>
                <button
                  v-if="cloneCharacterImages.length > 0"
                  type="button"
                  class="btn btn-danger btn-xs"
                  @click="cloneCharacterImages = []"
                >
                  ×
                </button>
              </div>

              <div
                class="clone-ref-slot"
                :class="{ 'has-items': cloneProductImages.length > 0 }"
                @dragover.prevent
                @drop.prevent="onDropAssets($event, 'clone', 'product')"
              >
                <button
                  type="button"
                  class="btn btn-soft btn-sm clone-ref-btn"
                  @click="triggerUploadAsset('clone', 'product')"
                >
                  📦 +Sản phẩm
                </button>
                <button
                  type="button"
                  class="btn btn-soft btn-sm clone-ref-btn"
                  @click="openProductLinksModal('clone')"
                >
                  🔗
                </button>
                <div class="product-chips-strip">
                  <span v-for="(img, idx) in cloneProductImages" :key="img.id || idx" class="product-chip">
                    <img :src="img.dataUrl" alt="" @click="openImagePreview(img.dataUrl, img.name)" />
                    <button type="button" class="product-chip-del" @click="cloneProductImages.splice(idx, 1)">×</button>
                  </span>
                </div>
                <button
                  v-if="cloneProductImages.length > 0"
                  type="button"
                  class="btn btn-danger btn-xs"
                  @click="cloneProductImages = []"
                >
                  ×
                </button>
              </div>

              <div
                class="clone-ref-slot"
                :class="{ 'has-items': cloneBackgroundImages.length > 0 }"
                @dragover.prevent
                @drop.prevent="onDropAssets($event, 'clone', 'background')"
              >
                <button
                  type="button"
                  class="btn btn-soft btn-sm clone-ref-btn"
                  @click="triggerUploadAsset('clone', 'background')"
                >
                  🏞️ +Bối cảnh
                </button>
                <div class="product-chips-strip">
                  <span v-for="(img, idx) in cloneBackgroundImages" :key="img.id || idx" class="product-chip">
                    <img :src="img.dataUrl" alt="" @click="openImagePreview(img.dataUrl, img.name)" />
                    <button type="button" class="product-chip-del" @click="cloneBackgroundImages.splice(idx, 1)">×</button>
                  </span>
                </div>
                <button
                  v-if="cloneBackgroundImages.length > 0"
                  type="button"
                  class="btn btn-danger btn-xs"
                  @click="cloneBackgroundImages = []"
                >
                  ×
                </button>
              </div>
            </div>

            <div class="clone-audio-mux-bar">
              <label class="clone-audio-mux-toggle">
                <input type="checkbox" v-model="keepOriginalCloneAudio" />
                <span>🎵 Ghép nhạc &amp; lời từ video mẫu</span>
              </label>
              <span class="clone-skill-pill">⚡ Đồng bộ cảnh mẫu</span>
            </div>

            <!-- Source video preview strip after clone -->
            <div v-if="lastClonedPreview.mediaUrl" class="clone-preview-strip">
              <video
                :src="mediaUrl(lastClonedPreview.mediaUrl)"
                class="clone-source-thumb"
                muted
                loop
                playsinline
                @click="openVideoPreview(mediaUrl(lastClonedPreview.mediaUrl), lastClonedPreview.title)"
              />
              <div class="clone-preview-meta">
                <div class="clone-meta-title">{{ lastClonedPreview.title || "Video gốc đã tải ngầm" }}</div>
                <div class="clone-frames-row">
                  <img
                    v-for="(fr, fi) in lastClonedPreview.frames"
                    :key="fi"
                    :src="fr.dataUrl"
                    class="clone-frame-thumb"
                    @click="openImagePreview(fr.dataUrl, fr.name)"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- RIGHT PANEL: CONFIG, ASSETS, VIENEU VOICE, RUN FOLDER + SUBTITLES, BGM -->
        <div
          class="bulk-config-panel"
          :class="{ 'drag-over': productDropHover }"
          @dragover.prevent="productDropHover = true"
          @dragleave.prevent="productDropHover = false"
          @drop.prevent="onDropProductZone"
        >
          <div class="bulk-panel-header">
            <span class="bulk-panel-title">
              📦 Thiết Lập Thông Số &amp; Tài Nguyên (Nhân vật · Bối cảnh · Sản phẩm)
            </span>
            <div class="row" style="gap: 6px; margin-left: auto">
              <span class="bulk-panel-badge">
                📦 {{ bulkProductImages.length }} SP ({{ rows.length }} luồng) · 🔗 Tối đa 30 phút
              </span>
              <button type="button" class="btn btn-xs" @click="toggleSetupDrawer">
                🙈 Ẩn mục này
              </button>
            </div>
          </div>

          <!-- 6-column Config Selectors -->
          <div class="bulk-grid-top">
            <div>
              <label class="field-label">Tỉ lệ khung</label>
              <select v-model="config.aspectRatio">
                <option v-for="ar in ASPECT_OPTIONS" :key="ar.value" :value="ar.value">
                  {{ ar.label }}
                </option>
              </select>
            </div>
            <div>
              <label class="field-label">Thời lượng (Tới 30p)</label>
              <select v-model="config.duration">
                <option v-for="d in DURATION_OPTIONS" :key="d" :value="d">
                  {{ DURATION_FULL_LABELS[d] || d }}
                </option>
              </select>
            </div>
            <div>
              <label class="field-label">🎙️ Giọng nói (Việt / Anh / Clone)</label>
              <select v-model="config.voice">
                <option v-for="v in VOICE_OPTIONS" :key="v.value" :value="v.value">
                  {{ v.label }}
                </option>
              </select>
            </div>
            <div>
              <label class="field-label">Độ phân giải</label>
              <select v-model="config.quality">
                <option value="1K">1K (1080p HD)</option>
                <option value="2K">2K (QHD 1440p)</option>
                <option value="4K">4K (Ultra HD)</option>
              </select>
            </div>
            <div>
              <label class="field-label">Số luồng chạy (Max 16)</label>
              <select v-model.number="config.concurrency" @change="onConcurrencyChange">
                <option v-for="n in 16" :key="n" :value="n">
                  {{ n === 16 ? "16 luồng (Tối đa)" : `${n} luồng` }}
                </option>
              </select>
            </div>
            <div>
              <label class="field-label">Ních Muse.ai xử lý</label>
              <select v-model="config.accountId">
                <option value="">🔄 Xoay vòng LIVE</option>
                <option v-for="acc in accounts" :key="acc.id" :value="acc.id">
                  {{ acc.name }} ({{ acc.status || "LIVE" }})
                </option>
              </select>
            </div>
          </div>

          <!-- Reference Assets Strip + Run Now -->
          <div class="bulk-grid-bottom-clean">
            <div style="min-width: 0">
              <label class="field-label">👤 Ảnh Nhân vật cố định (Nhiều ảnh)</label>
              <div class="bulk-ref-box">
                <button
                  type="button"
                  class="btn btn-soft btn-xs"
                  @click="triggerUploadAsset('bulk', 'character')"
                >
                  👤 +Nhân vật
                </button>
                <div class="product-chips-strip">
                  <span v-for="(img, idx) in bulkCharacterImages" :key="img.id || idx" class="product-chip">
                    <img :src="img.dataUrl" alt="" @click="openImagePreview(img.dataUrl, img.name)" />
                    <button type="button" class="product-chip-del" @click="removeBulkAsset('character', idx)">×</button>
                  </span>
                </div>
                <button
                  v-if="bulkCharacterImages.length > 0"
                  type="button"
                  class="btn btn-danger btn-xs"
                  @click="clearBulkAsset('character')"
                >
                  ×
                </button>
              </div>
            </div>

            <div style="min-width: 0">
              <label class="field-label">🏞️ Ảnh Bối cảnh (Không gian / Phòng)</label>
              <div class="bulk-ref-box">
                <button
                  type="button"
                  class="btn btn-soft btn-xs"
                  @click="triggerUploadAsset('bulk', 'background')"
                >
                  🏞️ +Bối cảnh
                </button>
                <div class="product-chips-strip">
                  <span v-for="(img, idx) in bulkBackgroundImages" :key="img.id || idx" class="product-chip">
                    <img :src="img.dataUrl" alt="" @click="openImagePreview(img.dataUrl, img.name)" />
                    <button type="button" class="product-chip-del" @click="removeBulkAsset('background', idx)">×</button>
                  </span>
                </div>
                <button
                  v-if="bulkBackgroundImages.length > 0"
                  type="button"
                  class="btn btn-danger btn-xs"
                  @click="clearBulkAsset('background')"
                >
                  ×
                </button>
              </div>
            </div>

            <div style="min-width: 0">
              <label class="field-label">📦 Danh sách Sản phẩm (Ảnh hoặc Dán Link SP)</label>
              <div class="bulk-ref-box">
                <button
                  type="button"
                  class="btn btn-primary btn-xs"
                  @click="triggerUploadAsset('bulk', 'product')"
                >
                  📦 +Ảnh SP
                </button>
                <button
                  type="button"
                  class="btn btn-soft btn-xs"
                  @click="openProductLinksModal('bulk')"
                >
                  🔗 +Link SP
                </button>
                <div class="product-chips-strip">
                  <span v-for="(img, idx) in bulkProductImages" :key="img.id || idx" class="product-chip">
                    <img :src="img.dataUrl" alt="" @click="openImagePreview(img.dataUrl, img.name)" />
                    <button type="button" class="product-chip-del" @click="removeBulkAsset('product', idx)">×</button>
                  </span>
                </div>
                <button
                  v-if="bulkProductImages.length > 0"
                  type="button"
                  class="btn btn-danger btn-xs"
                  @click="clearBulkAsset('product')"
                >
                  × Xóa
                </button>
              </div>
            </div>

            <div>
              <button
                type="button"
                class="btn btn-primary btn-sm"
                style="height: 32px; padding: 0 13px; font-weight: 800"
                @click="runSelectedBatch"
              >
                🚀 Chạy ngay
              </button>
            </div>
          </div>

          <!-- Auto Affiliate AI Voice-Clone Bar -->
          <div class="batch-vieneu-bar">
            <label class="batch-vieneu-toggle">
              <input type="checkbox" v-model="vieneuPrefs.autoCloneAffVoice" @change="saveVieneuPrefs" />
              <span>🎙️ Tự động Clone Giọng AI khớp lời video AFF</span>
            </label>
            <select
              v-model="vieneuPrefs.selectedVoiceKey"
              class="batch-vieneu-select"
              @change="saveVieneuPrefs"
            >
              <option v-for="opt in vieneuVoiceOptions" :key="opt.value" :value="opt.value">
                {{ opt.label }}
              </option>
            </select>
            <div class="row" style="gap: 4px; flex-wrap: nowrap">
              <span style="font-size: 11px; font-weight: 800; white-space: nowrap">⚡ Tốc độ:</span>
              <select
                v-model="vieneuPrefs.voiceSpeed"
                class="batch-vieneu-select"
                style="min-width: 142px; flex: 0 0 auto"
                @change="saveVieneuPrefs"
              >
                <option v-for="sp in VOICE_SPEED_OPTIONS" :key="sp.value" :value="sp.value">
                  {{ sp.label }}
                </option>
              </select>
            </div>
            <span
              class="batch-vieneu-status-pill"
              :class="vieneuStatus.ready ? 'ready' : 'warn'"
            >
              {{ vieneuStatusLabel }}
            </span>
            <button
              type="button"
              class="btn btn-soft btn-xs"
              @click="navigateToView('vieneu')"
            >
              🎙️ Kho giọng
            </button>
          </div>

          <!-- Per-Run Date Folder & CapCut Subtitle Bar -->
          <div class="batch-run-subtitle-bar">
            <div class="run-folder-inline-group">
              <span class="run-folder-inline-label">📁 Folder đợt chạy (Theo ngày):</span>
              <input
                v-model="runFolderName"
                type="text"
                class="run-folder-inline-input"
                placeholder="Đặt tên folder riêng (Trống = tự đặt theo Ngày & Giờ)..."
              />
            </div>

            <div class="subtitle-inline-group">
              <label class="batch-vieneu-toggle">
                <input type="checkbox" v-model="subtitlePrefs.enabled" />
                <span>📝 Phụ đề CapCut (Từ Voice):</span>
              </label>
              <select v-model="subtitlePrefs.font" class="subtitle-font-select">
                <option v-for="f in SUBTITLE_FONT_OPTIONS" :key="f.value" :value="f.value">
                  {{ f.label }}
                </option>
              </select>
              <select v-model="subtitlePrefs.style" class="subtitle-style-select">
                <option v-for="s in SUBTITLE_STYLE_OPTIONS" :key="s.value" :value="s.value">
                  {{ s.label }}
                </option>
              </select>
            </div>
          </div>

          <!-- Bulk Background Music Inline Bar -->
          <div class="batch-bgm-inline-bar">
            <label class="batch-vieneu-toggle">
              <input type="checkbox" v-model="bgmPrefs.enabled" @change="saveQuickBgmPrefs(true)" />
              <span>🎵 Tự chèn nhạc khi tạo xong:</span>
            </label>

            <select
              v-model="bgmPrefs.trackValue"
              class="batch-bgm-track-select"
              @change="saveQuickBgmPrefs(false)"
            >
              <option value="__rotate_custom__">🔀 Xoay vòng các bài nhạc bạn tải lên (Mỗi video 1 bài)</option>
              <option value="__random__">🎲 Ngẫu nhiên bài nhạc trong kho (Chống trùng âm thanh)</option>
              <option v-for="t in bgmTracks" :key="t.id" :value="t.id">
                {{ t.builtin ? t.name : `🎵 [Nhạc của bạn] ${t.name}` }}
              </option>
            </select>

            <select
              v-model="bgmPrefs.mixMode"
              class="batch-bgm-mode-select"
              @change="onQuickBgmMixModeChange"
            >
              <option value="keep_voice">🎙️ Giữ giọng nói + Nhạc nền êm</option>
              <option value="replace_audio">🔇 Tắt âm gốc + Thay 100% Nhạc</option>
            </select>

            <label class="bgm-vol-inline-wrap">
              <span>🔊 <strong>{{ bgmPrefs.volume }}%</strong></span>
              <input
                v-model.number="bgmPrefs.volume"
                type="range"
                min="5"
                max="100"
                step="1"
                @change="saveQuickBgmPrefs(false)"
              />
            </label>

            <button
              type="button"
              class="btn btn-soft btn-xs"
              @click="toggleQuickBgmPreview"
            >
              {{ quickBgmPlaying ? "⏹ Dừng nghe" : "▶ Nghe thử" }}
            </button>
            <button
              type="button"
              class="btn btn-soft btn-xs"
              style="font-weight: 800"
              @click="bgmFileInputRef?.click()"
            >
              ➕ Tải Nhạc Lên
            </button>
            <button
              type="button"
              class="btn btn-primary btn-xs"
              style="font-weight: 800"
              @click="openBulkMusicModal"
            >
              🎵 Chèn Nhạc Hàng Loạt
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- ==================== ALWAYS-VISIBLE BATCH LAYOUT BAR ==================== -->
    <div class="batch-layout-bar">
      <div class="batch-layout-left">
        <label style="display: inline-flex; align-items: center; gap: 5px; font-size: 11.5px; font-weight: 800; cursor: pointer">
          <input type="checkbox" :checked="allSelected" @change="toggleSelectAll(($event.target as HTMLInputElement).checked)" />
          <span>Chọn tất cả</span>
        </label>

        <div class="cs-filter-pills">
          <button
            v-for="f in FILTER_TABS"
            :key="f.value"
            type="button"
            class="cs-pill-btn"
            :class="{ active: filterStatus === f.value }"
            @click="filterStatus = f.value"
          >
            {{ f.label }}
          </button>
        </div>

        <button
          v-if="setupDrawerHidden"
          type="button"
          class="btn btn-soft btn-xs"
          style="font-weight: 800"
          @click="toggleSetupDrawer"
        >
          👁 Hiện khung Thiết lập
        </button>
      </div>

      <div class="batch-layout-right">
        <span class="cs-section-mini-label">Chế độ xem:</span>
        <div class="cs-col-pills">
          <button
            type="button"
            class="cs-pill-btn"
            :class="{ active: layoutMode === 'scroll' }"
            @click="setLayoutMode('scroll')"
          >
            📜 Bố cục Cuộn
          </button>
          <button
            type="button"
            class="cs-pill-btn"
            :class="{ active: layoutMode === 'grid' }"
            @click="setLayoutMode('grid')"
          >
            ▦ Bố cục Lưới (Nhiều ô)
          </button>
        </div>

        <div class="cs-col-pills">
          <button
            v-for="col in GRID_COL_OPTIONS"
            :key="col.value"
            type="button"
            class="cs-pill-btn"
            :class="{ active: layoutMode === 'grid' && gridCols === col.value }"
            @click="setGridCols(col.value)"
          >
            {{ col.label }}
          </button>
        </div>
      </div>
    </div>

    <!-- ==================== TABLE / HIGH-DENSITY GRID ==================== -->
    <div
      class="batch-table-card"
      @dragover.prevent
      @drop.prevent="onDropProductZone"
    >
      <!-- Empty State -->
      <div v-if="rows.length === 0" class="empty-state">
        <div style="margin-bottom: 10px">
          🎬 <strong>Chưa có Luồng Video nào trong danh sách.</strong> Bạn có thể bấm Tạo Luồng ngay từ Prompt cố định hoặc Ném ảnh sản phẩm vào!
        </div>
        <div class="row" style="justify-content: center; gap: 8px; margin-bottom: 8px">
          <button type="button" class="btn btn-primary btn-sm" @click="createStreamsFromPrompt(promptStreamCount)">
            ➕ Tạo Luồng từ Prompt cố định
          </button>
          <button type="button" class="btn btn-soft btn-sm" @click="triggerUploadAsset('bulk', 'product')">
            📦 +Ném / Chọn nhiều Ảnh Sản phẩm (Mỗi SP = 1 Luồng)
          </button>
          <button type="button" class="btn btn-soft btn-sm" @click="openProductLinksModal('bulk')">
            🔗 +Dán Hàng Loạt Link Sản Phẩm (Tự lấy ảnh SP)
          </button>
        </div>
        <div style="font-size: 11.5px">Hoặc kéo thả trực tiếp các file ảnh sản phẩm từ máy tính vào khu vực này</div>
      </div>

      <div v-else-if="visibleEntries.length === 0" class="empty-state">
        Không có luồng nào thuộc bộ lọc hiện tại.
      </div>

      <!-- SCROLL TABLE VIEW -->
      <div v-else-if="layoutMode === 'scroll'" class="batch-table-scroll">
        <table class="batch-data-table">
          <thead>
            <tr>
              <th style="width: 28px">
                <input
                  type="checkbox"
                  :checked="allSelected"
                  @change="toggleSelectAll(($event.target as HTMLInputElement).checked)"
                />
              </th>
              <th style="width: 28px">#</th>
              <th style="width: 118px">Luồng</th>
              <th style="width: 210px">Prompt Video (Gọn)</th>
              <th style="width: 226px">Ảnh NV · SP · Bối cảnh (Nhiều)</th>
              <th style="width: 222px">Tỉ lệ · Giây · Giọng · CL</th>
              <th style="width: 88px">Ních</th>
              <th style="width: 122px">Trạng thái</th>
              <th style="width: 140px">Kết quả</th>
              <th class="sticky-action-col" style="width: 78px">Thao tác</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="{ row, idx } in visibleEntries"
              :key="row.id"
              :class="{ 'row-selected': row.selected }"
            >
              <td>
                <input type="checkbox" v-model="row.selected" />
              </td>
              <td><strong>{{ idx + 1 }}</strong></td>
              <td>
                <span class="stream-badge" :title="row.productTitle || row.filename || row.streamLabel">
                  🎬 {{ row.streamLabel || `Luồng #${idx + 1}` }}
                </span>
              </td>
              <td>
                <textarea
                  v-model="row.prompt"
                  class="cell-prompt-textarea"
                  spellcheck="false"
                  placeholder="Prompt Tạo Video..."
                  @input="onRowPromptEdit(row)"
                />
              </td>
              <td>
                <div class="ref-box">
                  <!-- Character capsule -->
                  <div class="ref-capsule" :class="{ 'has-items': row.characterImages.length > 0 }">
                    <span
                      v-for="(cImg, cIdx) in row.characterImages"
                      :key="cImg.id || cIdx"
                      class="thumb-mini-wrap"
                    >
                      <img
                        :src="cImg.dataUrl"
                        class="ref-thumb"
                        @click="openImagePreview(cImg.dataUrl, cImg.name)"
                      />
                      <button
                        type="button"
                        class="thumb-mini-del"
                        @click="removeRowAsset(row, 'character', cIdx)"
                      >
                        ×
                      </button>
                    </span>
                    <button
                      type="button"
                      class="btn btn-soft btn-xs"
                      style="padding: 1px 4px; font-size: 9.5px"
                      @click="triggerUploadAsset(row.id, 'character')"
                    >
                      👤+{{ row.characterImages.length || "NV" }}
                    </button>
                  </div>

                  <!-- Product capsule -->
                  <div class="ref-capsule" :class="{ 'has-items': row.productImages.length > 0 }">
                    <span
                      v-for="(pImg, pIdx) in row.productImages"
                      :key="pImg.id || pIdx"
                      class="thumb-mini-wrap"
                    >
                      <img
                        :src="pImg.dataUrl"
                        class="ref-thumb"
                        @click="openImagePreview(pImg.dataUrl, pImg.name)"
                      />
                      <button
                        type="button"
                        class="thumb-mini-del"
                        @click="removeRowAsset(row, 'product', pIdx)"
                      >
                        ×
                      </button>
                    </span>
                    <button
                      type="button"
                      class="btn btn-soft btn-xs"
                      style="padding: 1px 4px; font-size: 9.5px"
                      @click="triggerUploadAsset(row.id, 'product')"
                    >
                      📦+{{ row.productImages.length || "SP" }}
                    </button>
                    <button
                      type="button"
                      class="btn btn-soft btn-xs"
                      style="padding: 1px 4px; font-size: 9.5px"
                      title="Dán link sản phẩm gắn vào luồng này"
                      @click="openProductLinksModal(row.id, row.streamLabel)"
                    >
                      🔗
                    </button>
                  </div>

                  <!-- Background capsule -->
                  <div class="ref-capsule" :class="{ 'has-items': row.backgroundImages.length > 0 }">
                    <span
                      v-for="(bImg, bIdx) in row.backgroundImages"
                      :key="bImg.id || bIdx"
                      class="thumb-mini-wrap"
                    >
                      <img
                        :src="bImg.dataUrl"
                        class="ref-thumb"
                        @click="openImagePreview(bImg.dataUrl, bImg.name)"
                      />
                      <button
                        type="button"
                        class="thumb-mini-del"
                        @click="removeRowAsset(row, 'background', bIdx)"
                      >
                        ×
                      </button>
                    </span>
                    <button
                      type="button"
                      class="btn btn-soft btn-xs"
                      style="padding: 1px 4px; font-size: 9.5px"
                      @click="triggerUploadAsset(row.id, 'background')"
                    >
                      🏞️+{{ row.backgroundImages.length || "BC" }}
                    </button>
                  </div>
                </div>
              </td>
              <td>
                <div class="row" style="gap: 2px; flex-wrap: nowrap">
                  <select
                    v-model="row.aspectRatio"
                    style="padding: 2px; font-size: 10px; width: 48px"
                    @change="scheduleSaveRows"
                  >
                    <option v-for="ar in ASPECT_OPTIONS" :key="ar.value" :value="ar.value">
                      {{ ar.short }}
                    </option>
                  </select>
                  <select
                    v-model="row.duration"
                    style="padding: 2px; font-size: 10px; width: 58px"
                    @change="scheduleSaveRows"
                  >
                    <option v-for="d in DURATION_OPTIONS" :key="d" :value="d">
                      {{ formatDurationBadgeLabel(d) }}
                    </option>
                  </select>
                  <select
                    v-model="row.voice"
                    style="padding: 2px; font-size: 10px; width: 64px; font-weight: 700"
                    @change="scheduleSaveRows"
                  >
                    <option v-for="v in VOICE_OPTIONS" :key="v.value" :value="v.value">
                      {{ v.shortLabel }}
                    </option>
                  </select>
                  <select
                    v-model="row.quality"
                    style="padding: 2px; font-size: 10px; width: 42px; font-weight: 700"
                    @change="scheduleSaveRows"
                  >
                    <option v-for="q in QUALITY_OPTIONS" :key="q" :value="q">{{ q }}</option>
                  </select>
                </div>
              </td>
              <td>
                <span class="badge" :title="row.accountName || 'Tự động LRU'">
                  {{ (row.accountName || "Tự động").slice(0, 14) }}
                </span>
              </td>
              <td>
                <div
                  v-if="row.status === 'running'"
                  class="compact-status-wrap"
                  :title="runningBadge(row).fullTitle"
                >
                  <span class="badge badge-accent">{{ runningBadge(row).shortText }}</span>
                  <div class="mini-progress-track">
                    <div class="mini-progress-fill" :style="{ width: `${runningBadge(row).pct}%` }" />
                  </div>
                </div>
                <span v-else-if="row.status === 'done'" class="badge badge-success">✓ Hoàn tất</span>
                <span
                  v-else-if="row.status === 'error'"
                  class="badge badge-danger"
                  style="cursor: pointer"
                  :title="row.error"
                  @click="showRowError(row)"
                >
                  ✕ Báo lỗi
                </span>
                <span v-else-if="queueRankMap.get(row.id)" class="badge badge-warning">
                  ⏳ Hàng chờ #{{ queueRankMap.get(row.id) }}
                </span>
                <span v-else class="badge">Chờ chạy</span>
              </td>
              <td>
                <div v-if="row.mediaUrl" class="result-thumb-wrap">
                  <video
                    :src="mediaUrl(row.mediaUrl)"
                    :poster="buildVideoPosterUrl(mediaUrl(row.mediaUrl)) || undefined"
                    class="result-thumb"
                    preload="metadata"
                    playsinline
                    muted
                    loop
                    @mouseenter="($event.target as HTMLVideoElement).play().catch(() => {})"
                    @mouseleave="($event.target as HTMLVideoElement).pause()"
                    @click="openRowMediaPreview(row, idx)"
                  />
                  <div class="col" style="gap: 2px; min-width: 0">
                    <div class="row" style="gap: 2px">
                      <button
                        type="button"
                        class="btn btn-soft btn-xs"
                        style="padding: 1px 5px"
                        title="Xem trước"
                        @click="openRowMediaPreview(row, idx)"
                      >
                        🔍
                      </button>
                      <a
                        class="btn btn-xs"
                        style="padding: 1px 5px"
                        :href="mediaUrl(row.mediaUrl)"
                        :download="getRowExportName(row, idx)"
                        title="Tải về"
                      >
                        ⬇
                      </a>
                      <button
                        v-if="row.cloneSourceVideoFilename && row.filename"
                        type="button"
                        class="btn btn-xs"
                        :class="row.audioMuxedWithSource ? 'btn-primary' : 'btn-warn'"
                        style="padding: 1px 5px"
                        title="Ghép nhạc & lời của video mẫu gốc"
                        @click="muxRowSourceAudio(row)"
                      >
                        🎵
                      </button>
                      <button
                        v-if="row.filename"
                        type="button"
                        class="btn btn-xs"
                        :class="row.vieneuVoiceDubbed ? 'btn-primary' : 'btn-soft'"
                        style="padding: 1px 5px"
                        title="Lồng Giọng Clone AI 48kHz vào video này"
                        @click="dubRowWithVieneu(row)"
                      >
                        🎙️
                      </button>
                    </div>
                    <div class="result-order-file-tag" :title="getRowExportName(row, idx)">
                      {{ getRowExportName(row, idx) }}
                    </div>
                  </div>
                </div>
                <div v-else-if="row.status === 'error' && row.error" class="row" style="gap: 4px; flex-wrap: nowrap">
                  <span
                    style="color: var(--danger); font-size: 10.5px; cursor: pointer; overflow: hidden; text-overflow: ellipsis; max-width: 115px; white-space: nowrap"
                    :title="row.error"
                    @click="showRowError(row)"
                  >
                    {{ row.error }}
                  </span>
                </div>
                <span v-else style="color: var(--text-muted)">—</span>
              </td>
              <td class="sticky-action-col">
                <div class="row" style="gap: 3px; justify-content: center; flex-wrap: nowrap">
                  <button
                    v-if="isRowBusyOrQueued(row)"
                    type="button"
                    class="btn btn-warn btn-xs"
                    title="Hủy tạo luồng này"
                    @click="cancelBatchGeneration([row])"
                  >
                    ⏹
                  </button>
                  <button
                    v-else
                    type="button"
                    class="btn btn-primary btn-xs"
                    title="Chạy tạo Video cho luồng này"
                    @click="runSingleRow(row)"
                  >
                    ▶
                  </button>
                  <button
                    type="button"
                    class="btn btn-danger btn-xs"
                    title="Xóa luồng"
                    @click="deleteSingleRow(row)"
                  >
                    🗑
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- HIGH-DENSITY MULTI-CELL GRID VIEW -->
      <div v-else class="batch-grid-scroll">
        <div class="batch-cards-grid" :style="{ '--batch-cols': String(gridCols) }">
          <div
            v-for="{ row, idx } in visibleEntries"
            :key="row.id"
            class="batch-grid-card"
            :class="[`status-${row.status}`, { 'is-selected': row.selected }]"
          >
            <div class="batch-card-head">
              <div class="batch-card-head-left">
                <input type="checkbox" v-model="row.selected" />
                <span class="batch-card-idx">{{ idx + 1 }}</span>
                <span class="batch-card-title" :title="row.productTitle || row.streamLabel">
                  {{ row.streamLabel || `Luồng #${idx + 1}` }}
                </span>
              </div>
              <span v-if="row.status === 'done'" class="badge badge-success" style="font-size: 9.5px">✓ Xong</span>
              <span v-else-if="row.status === 'running'" class="badge badge-accent" style="font-size: 9.5px">
                {{ runningBadge(row).shortText }}
              </span>
              <span
                v-else-if="row.status === 'error'"
                class="badge badge-danger"
                style="font-size: 9.5px; cursor: pointer"
                @click="showRowError(row)"
              >
                ✕ Lỗi
              </span>
              <span v-else-if="queueRankMap.get(row.id)" class="badge badge-warning" style="font-size: 9.5px">
                ⏳ #{{ queueRankMap.get(row.id) }}
              </span>
              <span v-else class="badge" style="font-size: 9.5px">Chờ</span>
            </div>

            <div class="batch-card-viewport">
              <template v-if="row.mediaUrl">
                <video
                  :src="mediaUrl(row.mediaUrl)"
                  :poster="buildVideoPosterUrl(mediaUrl(row.mediaUrl)) || undefined"
                  preload="metadata"
                  playsinline
                  muted
                  loop
                  @mouseenter="($event.target as HTMLVideoElement).play().catch(() => {})"
                  @mouseleave="($event.target as HTMLVideoElement).pause()"
                  @click="openRowMediaPreview(row, idx)"
                />
                <div class="batch-card-overlay-tools">
                  <button
                    type="button"
                    class="btn btn-soft btn-xs"
                    style="padding: 1px 4px; font-size: 10px"
                    @click="openRowMediaPreview(row, idx)"
                  >
                    🔍
                  </button>
                  <a
                    class="btn btn-xs"
                    style="padding: 1px 4px; font-size: 10px"
                    :href="mediaUrl(row.mediaUrl)"
                    :download="getRowExportName(row, idx)"
                  >
                    ⬇
                  </a>
                  <button
                    v-if="row.filename"
                    type="button"
                    class="btn btn-xs"
                    :class="row.vieneuVoiceDubbed ? 'btn-primary' : 'btn-soft'"
                    style="padding: 1px 4px; font-size: 10px"
                    @click="dubRowWithVieneu(row)"
                  >
                    🎙️
                  </button>
                </div>
              </template>
              <div
                v-else-if="row.status === 'error' && row.error"
                style="padding: 6px; font-size: 10px; color: var(--danger); text-align: center; cursor: pointer"
                @click="showRowError(row)"
              >
                ⚠️ {{ row.error.slice(0, 62) }}
              </div>
              <div
                v-else-if="row.productImages.length || row.characterImages.length || row.backgroundImages.length"
                class="batch-card-ref-collage"
              >
                <img
                  v-for="(im, ti) in [
                    ...row.productImages.slice(0, 2),
                    ...row.characterImages.slice(0, 1),
                    ...row.backgroundImages.slice(0, 1),
                  ]"
                  :key="ti"
                  :src="im.dataUrl"
                  @click="openImagePreview(im.dataUrl, im.name)"
                />
              </div>
              <div v-else style="font-size: 10.5px; color: var(--text-muted); font-weight: 700">
                {{ row.status === "running" ? "⚡ Đang dựng..." : "🎬 Sẵn sàng" }}
              </div>

              <span class="batch-card-spec-tag">
                {{ row.aspectRatio }} · {{ formatDurationBadgeLabel(row.duration) }} · {{ row.quality }}
              </span>
            </div>

            <textarea
              v-model="row.prompt"
              class="batch-card-prompt"
              spellcheck="false"
              placeholder="Prompt Tạo Video..."
              @input="onRowPromptEdit(row)"
            />

            <div class="batch-card-foot">
              <div class="batch-card-assets-mini">
                <button
                  type="button"
                  class="btn btn-soft btn-xs"
                  style="padding: 1px 4px; font-size: 9.5px"
                  @click="triggerUploadAsset(row.id, 'product')"
                >
                  📦{{ row.productImages.length || "+" }}
                </button>
                <button
                  type="button"
                  class="btn btn-soft btn-xs"
                  style="padding: 1px 4px; font-size: 9.5px"
                  @click="triggerUploadAsset(row.id, 'character')"
                >
                  👤{{ row.characterImages.length || "+" }}
                </button>
              </div>
              <div class="batch-card-actions-mini">
                <button
                  v-if="isRowBusyOrQueued(row)"
                  type="button"
                  class="btn btn-warn btn-xs"
                  style="padding: 1px 6px; font-size: 10px"
                  @click="cancelBatchGeneration([row])"
                >
                  ⏹
                </button>
                <button
                  v-else
                  type="button"
                  class="btn btn-primary btn-xs"
                  style="padding: 1px 6px; font-size: 10px"
                  @click="runSingleRow(row)"
                >
                  ▶
                </button>
                <button
                  type="button"
                  class="btn btn-danger btn-xs"
                  style="padding: 1px 5px; font-size: 10px"
                  @click="deleteSingleRow(row)"
                >
                  🗑
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- ==================== HIDDEN FILE INPUTS ==================== -->
    <input
      ref="linesTxtInputRef"
      type="file"
      accept=".txt,.csv,text/plain"
      style="display: none"
      @change="onImportLinesTxt"
    />
    <input
      ref="fixedTxtInputRef"
      type="file"
      accept=".txt,text/plain"
      style="display: none"
      @change="onImportFixedTxt"
    />
    <input
      ref="cloneTxtInputRef"
      type="file"
      accept=".txt,.csv,text/plain"
      style="display: none"
      @change="onImportCloneTxt"
    />
    <input
      ref="assetImageInputRef"
      type="file"
      accept="image/*"
      multiple
      style="display: none"
      @change="onAssetImagesPicked"
    />
    <input
      ref="bgmFileInputRef"
      type="file"
      accept=".mp3,.wav,.m4a,.aac,.ogg,.flac,.mp4,.mov,audio/*,video/mp4"
      multiple
      style="display: none"
      @change="onUploadBgmFiles"
    />

    <!-- ==================== MODALS ==================== -->
    <MuseResetMemoryModal
      :open="museResetModalOpen"
      :accounts="accounts"
      :default-account-id="config.accountId || 'all'"
      :auto-reset-before-run="autoResetMuseBeforeRun"
      @close="museResetModalOpen = false"
      @update:auto-reset-before-run="onUpdateAutoResetFromModal"
      @clear-local-assets="clearAllLocalDraftAssets"
      @refresh-accounts="loadAccounts"
    />

    <MusePromptLibraryModal
      :open="promptLibModalOpen"
      target-studio="batch"
      @close="promptLibModalOpen = false"
      @push-prompts="onPushPromptsFromLibrary"
    />

    <BulkProductLinksModal
      :open="productLinksModalOpen"
      :target="productLinksTarget"
      :target-label="productLinksTargetLabel"
      @close="productLinksModalOpen = false"
      @imported="onProductLinksImported"
    />

    <BulkMusicMixModal
      :open="bulkMusicModalOpen"
      :rows="rows"
      :tracks="bgmTracks"
      :initial-track-id="bgmPrefs.trackValue.startsWith('__') ? bgmTracks[0]?.id : bgmPrefs.trackValue"
      :initial-volume="bgmPrefs.volume"
      :initial-mix-mode="bgmPrefs.mixMode"
      @close="bulkMusicModalOpen = false"
      @trigger-upload="bgmFileInputRef?.click()"
      @tracks-updated="(t) => (bgmTracks = t)"
      @applied="onBulkMusicApplied"
    />

    <MediaPreviewModal
      :open="mediaPreview.open"
      :title="mediaPreview.title"
      :src="mediaPreview.src"
      :is-video="mediaPreview.isVideo"
      :download-name="mediaPreview.downloadName"
      @close="mediaPreview.open = false"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onActivated, onBeforeUnmount, onMounted, reactive, ref, watch } from "vue";
import "../styles/batch.css";
import BulkMusicMixModal from "../components/BulkMusicMixModal.vue";
import BulkProductLinksModal from "../components/BulkProductLinksModal.vue";
import MediaPreviewModal from "../components/MediaPreviewModal.vue";
import MusePromptLibraryModal from "../components/MusePromptLibraryModal.vue";
import MuseResetMemoryModal from "../components/MuseResetMemoryModal.vue";
import { useAppState, type CanonicalViewKey } from "../composables/useAppState";
import { useAuthStore } from "../composables/useAuthStore";
import { useStudioApi } from "../composables/useStudioApi";
import {
  ASPECT_OPTIONS,
  CLONE_VOICE_OPTIONS,
  DEFAULT_FIXED_VIDEO_PROMPT,
  DURATION_FULL_LABELS,
  DURATION_OPTIONS,
  QUALITY_OPTIONS,
  SUBTITLE_FONT_OPTIONS,
  SUBTITLE_STYLE_OPTIONS,
  VOICE_OPTIONS,
  VOICE_SPEED_OPTIONS,
  buildClientRunFolderTag,
  buildCompactRunningBadgeParts,
  buildOrderedVietnameseExportName,
  buildSlimBatchRowsForDisk,
  buildVideoPosterUrl,
  extractCleanClientVietnameseTitle,
  fileToImageRef,
  formatCleanClientError,
  formatDurationBadgeLabel,
  normalizeVoiceSpeed,
  parsePromptLinesFromText,
  parseUrlsFromText,
  readTextFile,
  rehydrateImageRefList,
  rehydrateImageRefObj,
  snapClientDuration,
  uid,
  type AccountItem,
  type BatchRow,
  type BgmTrackItem,
  type ImageRefItem,
  type MuseApiStatusPayload,
  type MusePromptItem,
  type ProductLinkGroup,
  type VieneuStatusPayload,
} from "../types/batch";

const { request, mediaUrl } = useStudioApi();
const { guardRunnableTask } = useAuthStore();
const { dynamicMenus, pushToast, setActiveTab, setNavCount, resolveCanonicalViewKey } = useAppState();

const FILTER_TABS: Array<{ value: "all" | "idle" | "running" | "done" | "error"; label: string }> = [
  { value: "all", label: "Tất cả" },
  { value: "idle", label: "⏳ Chờ chạy" },
  { value: "running", label: "⚡ Đang tạo" },
  { value: "done", label: "✓ Hoàn tất" },
  { value: "error", label: "✕ Báo lỗi" },
];

const GRID_COL_OPTIONS = [
  { value: 4, label: "4 Cột" },
  { value: 5, label: "5 Cột (15+ Ô)" },
  { value: 6, label: "🔥 6 Cột (24 Ô)" },
  { value: 8, label: "8 Cột (32 Ô)" },
  { value: 10, label: "10 Cột (40+ Ô)" },
  { value: 12, label: "12 Cột (Siêu nhiều)" },
];

// ==================== CORE STATE ====================
const rows = ref<BatchRow[]>([]);
const accounts = ref<AccountItem[]>([]);
const rowsHydrated = ref(false);
const batchRunning = ref(false);
const tickClock = ref(Date.now());

const setupDrawerHidden = ref(localStorage.getItem("mtm_hide_bulk_setup_drawer") === "1");
const promptMode = ref<"lines" | "fixed" | "clone">(
  (localStorage.getItem("mtm_prompt_panel_mode") as "lines" | "fixed" | "clone") || "lines"
);
const layoutMode = ref<"scroll" | "grid">(
  (localStorage.getItem("mtm_batch_layout_mode") as "scroll" | "grid") || "scroll"
);
const gridCols = ref<number>(
  Math.max(4, Math.min(12, Number(localStorage.getItem("mtm_batch_grid_cols") || 6)))
);
const filterStatus = ref<"all" | "idle" | "running" | "done" | "error">("all");

const bulkLinesText = ref(localStorage.getItem("mtm_bulk_lines_text") || "");
const fixedPromptText = ref(localStorage.getItem("mtm_fixed_video_prompt") || DEFAULT_FIXED_VIDEO_PROMPT);
const initialConcurrency = Math.max(
  1,
  Math.min(16, Number(localStorage.getItem("mtm_bulk_concurrency") || 2))
);
const promptStreamCount = ref(initialConcurrency);

const cloneUrlsText = ref(localStorage.getItem("mtm_clone_urls_text") || "");
const cloneMode = ref("exact_100_clone");
const cloneVoice = ref("clone_original");
const cloneCustomNote = ref("");
const keepOriginalCloneAudio = ref(false);
const isCloningVideo = ref(false);
const cloneStatusLabel = ref("📲 1 link = 1 Video");
const lastClonedPreview = reactive<{ mediaUrl: string; title: string; frames: ImageRefItem[] }>({
  mediaUrl: "",
  title: "",
  frames: [],
});

const bulkCharacterImages = ref<ImageRefItem[]>([]);
const bulkBackgroundImages = ref<ImageRefItem[]>([]);
const bulkProductImages = ref<ImageRefItem[]>([]);
const cloneCharacterImages = ref<ImageRefItem[]>([]);
const cloneProductImages = ref<ImageRefItem[]>([]);
const cloneBackgroundImages = ref<ImageRefItem[]>([]);
const productDropHover = ref(false);

const config = reactive({
  aspectRatio: localStorage.getItem("mtm_bulk_aspect") || "9:16",
  duration: localStorage.getItem("mtm_bulk_duration") || "30s",
  voice: localStorage.getItem("mtm_bulk_voice") || "female_young",
  quality: localStorage.getItem("mtm_bulk_quality") || "2K",
  concurrency: initialConcurrency,
  accountId: "",
});

const useProxyInline = ref(false);
const autoResetMuseBeforeRun = ref(localStorage.getItem("mtm_auto_reset_muse") !== "0");
const runFolderName = ref("");

const subtitlePrefs = reactive({
  enabled: localStorage.getItem("mtm_batch_subtitles") === "1",
  font: localStorage.getItem("mtm_batch_subtitle_font") || "Montserrat",
  style: localStorage.getItem("mtm_batch_subtitle_style") || "capcut_white",
});

// Vieneu AI Voice-Clone
const vieneuStatus = ref<VieneuStatusPayload>({});
const vieneuPrefs = reactive({
  autoCloneAffVoice: localStorage.getItem("mtm_batch_auto_vieneu") === "1",
  selectedVoiceKey: localStorage.getItem("mtm_batch_vieneu_voice") || "preset:Ngọc Huyền",
  voiceSpeed: localStorage.getItem("mtm_batch_voice_speed") || "1.00",
});

// BGM
const bgmTracks = ref<BgmTrackItem[]>([
  { id: "aff_bright_upbeat", name: "✨ Nhạc Review AFF Tươi Sáng (Mặc định)", builtin: true },
  { id: "aff_chill_lofi", name: "🌿 Nhạc Chill Mỹ Phẩm / Lifestyle", builtin: true },
  { id: "aff_energetic_pop", name: "🔥 Nhạc TikTok Sôi Động / Chốt Đơn", builtin: true },
]);
const bgmPrefs = reactive({
  enabled: localStorage.getItem("mtm_batch_auto_bgm") === "1",
  trackValue: localStorage.getItem("mtm_batch_bgm_track") || "aff_bright_upbeat",
  mixMode: (localStorage.getItem("mtm_batch_bgm_mode") as "keep_voice" | "replace_audio") || "keep_voice",
  volume: Math.max(5, Math.min(100, Number(localStorage.getItem("mtm_batch_bgm_vol") || 24))),
});
let quickPreviewAudio: HTMLAudioElement | null = null;
const quickBgmPlaying = ref(false);

// Live Muse API Quota
const museApiStatus = ref<MuseApiStatusPayload>({});
const museApiDrawerOpen = ref(false);
const checkingMuseQuota = ref(false);
let lastMuseQuotaCheckAt = 0;

// Modals
const museResetModalOpen = ref(false);
const promptLibModalOpen = ref(false);
const productLinksModalOpen = ref(false);
const productLinksTarget = ref("bulk");
const productLinksTargetLabel = ref("");
const bulkMusicModalOpen = ref(false);
const mediaPreview = reactive({
  open: false,
  title: "",
  src: "",
  isVideo: true,
  downloadName: "",
});

// File inputs & upload target
const linesTxtInputRef = ref<HTMLInputElement | null>(null);
const fixedTxtInputRef = ref<HTMLInputElement | null>(null);
const cloneTxtInputRef = ref<HTMLInputElement | null>(null);
const assetImageInputRef = ref<HTMLInputElement | null>(null);
const bgmFileInputRef = ref<HTMLInputElement | null>(null);
const pendingAssetUpload = reactive<{ scope: string; role: "character" | "product" | "background" }>({
  scope: "bulk",
  role: "product",
});

// Queue & Concurrency tracking
const activeClientRowIds = new Set<string>();
const chromeSlotBusyRowIds = new Set<string>();
const activeBatchQueue = ref<BatchRow[]>([]);
let currentBatchSnapshot: BatchRow[] = [];
let saveTimer: ReturnType<typeof setTimeout> | null = null;
let autoCloseChromeTimer: ReturnType<typeof setTimeout> | null = null;
let clockInterval: ReturnType<typeof setInterval> | null = null;

// ==================== COMPUTED ====================
const promptLinesList = computed(() => parsePromptLinesFromText(bulkLinesText.value));
const cloneUrlsList = computed(() => parseUrlsFromText(cloneUrlsText.value));

const stats = computed(() => {
  const total = rows.value.length;
  const selected = rows.value.filter((r) => r.selected).length;
  const running = rows.value.filter((r) => r.status === "running").length;
  const done = rows.value.filter((r) => r.status === "done").length;
  return { total, selected, running, done };
});

const allSelected = computed(
  () => rows.value.length > 0 && rows.value.every((r) => r.selected)
);

const queueRankMap = computed(() => {
  const map = new Map<string, number>();
  let rank = 0;
  for (const q of activeBatchQueue.value) {
    if (!q || q._cancelled) continue;
    const live = rows.value.find((r) => r.id === q.id);
    if (live && live.status !== "running" && live.status !== "done" && !map.has(live.id)) {
      rank += 1;
      map.set(live.id, rank);
    }
  }
  return map;
});

const visibleEntries = computed(() => {
  return rows.value
    .map((row, idx) => ({ row, idx }))
    .filter(({ row }) => {
      if (filterStatus.value === "all") return true;
      if (filterStatus.value === "running") {
        return row.status === "running" || queueRankMap.value.has(row.id);
      }
      if (filterStatus.value === "done") return row.status === "done";
      if (filterStatus.value === "error") return row.status === "error";
      return row.status === "idle";
    });
});

const vieneuVoiceOptions = computed(() => {
  const out: Array<{ value: string; label: string }> = [];
  const cloned = vieneuStatus.value.clonedVoices || [];
  for (const cv of cloned) {
    out.push({ value: `cloned:${cv.id}`, label: `🎙️ [Giọng Clone] ${cv.label || cv.name}` });
  }
  const presets = vieneuStatus.value.presetVoices || [];
  if (presets.length > 0) {
    for (const pv of presets) {
      const name = typeof pv === "string" ? pv : pv.name;
      const lbl = typeof pv === "string" ? `⭐ ${pv} (48kHz)` : pv.label || `⭐ ${pv.name} (48kHz)`;
      out.push({ value: `preset:${name}`, label: lbl });
    }
  } else {
    out.push({ value: "preset:Ngọc Huyền", label: "⭐ Ngọc Huyền (Nữ Bắc · 48kHz)" });
  }
  return out;
});

const vieneuStatusLabel = computed(() => {
  if (vieneuStatus.value.ready) return "✅ Engine 48kHz sẵn sàng";
  if (vieneuStatus.value.statusText) return vieneuStatus.value.statusText;
  return "⏳ Chưa cài Engine giọng";
});

const museApiQuotaUi = computed(() => {
  const st = museApiStatus.value || {};
  const qs = st.quotaSummary || {};
  const keyCount = Number(st.keyCount ?? (Array.isArray(st.keys) ? st.keys.length : 0));
  const isEnabled = Boolean(st.enabled);
  const activeReady = Boolean(st.activeReady ?? (isEnabled && keyCount > 0));
  const pct =
    keyCount === 0
      ? 0
      : qs.overallRemainPct !== undefined && qs.overallRemainPct !== null
      ? Math.max(0, Math.min(100, Number(qs.overallRemainPct)))
      : activeReady
      ? 100
      : 0;
  const level =
    keyCount === 0 || !isEnabled
      ? "idle"
      : qs.level === "danger"
      ? "danger"
      : qs.level === "warn"
      ? "warn"
      : "ok";
  const pillText =
    keyCount === 0
      ? "Chưa gắn Key"
      : !isEnabled
      ? `${keyCount} Key (Đang TẮT)${qs.hasQuotaData && qs.toolbarPillVi ? ` · ${qs.toolbarPillVi}` : ""}`
      : qs.toolbarPillVi || `${keyCount} Key LIVE`;
  const headline =
    keyCount > 0 ? qs.headlineVi || `${keyCount} API Key` : "Chưa gắn API Key";
  const badgeClass =
    level === "danger" && activeReady
      ? "badge-danger"
      : level === "warn" && activeReady
      ? "badge-warning"
      : activeReady
      ? "badge-success"
      : "badge";
  return { keyCount, pct, level, pillText, headline, subline: qs.sublineVi || "", badgeClass };
});

// ==================== WATCHERS FOR LOCAL PERSISTENCE ====================
watch(bulkLinesText, (v) => localStorage.setItem("mtm_bulk_lines_text", v));
watch(fixedPromptText, (v) => localStorage.setItem("mtm_fixed_video_prompt", v));
watch(cloneUrlsText, (v) => localStorage.setItem("mtm_clone_urls_text", v));
watch(
  () => [config.aspectRatio, config.duration, config.voice, config.quality],
  () => {
    localStorage.setItem("mtm_bulk_aspect", config.aspectRatio);
    localStorage.setItem("mtm_bulk_duration", config.duration);
    localStorage.setItem("mtm_bulk_voice", config.voice);
    localStorage.setItem("mtm_bulk_quality", config.quality);
  }
);
watch(
  () => [subtitlePrefs.enabled, subtitlePrefs.font, subtitlePrefs.style],
  () => {
    localStorage.setItem("mtm_batch_subtitles", subtitlePrefs.enabled ? "1" : "0");
    localStorage.setItem("mtm_batch_subtitle_font", subtitlePrefs.font);
    localStorage.setItem("mtm_batch_subtitle_style", subtitlePrefs.style);
  }
);

// ==================== NAVIGATION HELPER ====================
function navigateToView(canonicalKey: CanonicalViewKey) {
  const found = dynamicMenus.value.find(
    (m) => resolveCanonicalViewKey(m.menu_code) === canonicalKey
  );
  if (found) {
    setActiveTab(found.menu_code);
  } else {
    pushToast("Gói hiện tại chưa bật mục này trong menu.", "info");
  }
}

// ==================== UI TOGGLES & PREFS ====================
function toggleSetupDrawer() {
  setupDrawerHidden.value = !setupDrawerHidden.value;
  localStorage.setItem("mtm_hide_bulk_setup_drawer", setupDrawerHidden.value ? "1" : "0");
}

function setPromptMode(mode: "lines" | "fixed" | "clone") {
  promptMode.value = mode;
  localStorage.setItem("mtm_prompt_panel_mode", mode);
}

function openPromptMode(mode: "lines" | "fixed" | "clone") {
  setupDrawerHidden.value = false;
  localStorage.setItem("mtm_hide_bulk_setup_drawer", "0");
  setPromptMode(mode);
}

function setLayoutMode(mode: "scroll" | "grid") {
  layoutMode.value = mode;
  localStorage.setItem("mtm_batch_layout_mode", mode);
}

function setGridCols(cols: number) {
  gridCols.value = cols;
  layoutMode.value = "grid";
  localStorage.setItem("mtm_batch_grid_cols", String(cols));
  localStorage.setItem("mtm_batch_layout_mode", "grid");
}

function isUntouchedDefaultStarterRow(r: BatchRow): boolean {
  return (
    r.status === "idle" &&
    !r.mediaUrl &&
    !r.customLinePrompt &&
    !r.cloneSourceUrl &&
    r.productImages.length === 0 &&
    !isRowBusyOrQueued(r)
  );
}

function onConcurrencyChange() {
  const val = Math.max(1, Math.min(16, Number(config.concurrency) || 2));
  config.concurrency = val;
  promptStreamCount.value = val;
  localStorage.setItem("mtm_bulk_concurrency", String(val));
  request("/admin/settings", {
    method: "POST",
    body: { maxConcurrency: val },
    silentError: true,
  }).catch(() => {});

  const onlyUntouchedStarters =
    rows.value.length > 0 &&
    !batchRunning.value &&
    rows.value.every((r) => isUntouchedDefaultStarterRow(r));

  if (onlyUntouchedStarters) {
    rows.value = [];
    createStreamsFromPrompt(val, true);
  } else if (batchRunning.value || activeBatchQueue.value.length > 0) {
    pumpBatchQueue();
  }
  pushToast(`⚡ Đã chọn chạy tối đa ${val} luồng cùng lúc!`, "info");
}

function saveAutoResetPref() {
  localStorage.setItem("mtm_auto_reset_muse", autoResetMuseBeforeRun.value ? "1" : "0");
}

function onUpdateAutoResetFromModal(val: boolean) {
  autoResetMuseBeforeRun.value = val;
  saveAutoResetPref();
}

function saveVieneuPrefs() {
  localStorage.setItem("mtm_batch_auto_vieneu", vieneuPrefs.autoCloneAffVoice ? "1" : "0");
  localStorage.setItem("mtm_batch_vieneu_voice", vieneuPrefs.selectedVoiceKey);
  localStorage.setItem("mtm_batch_voice_speed", vieneuPrefs.voiceSpeed);
}

function getSelectedVieneuPayload() {
  const key = vieneuPrefs.selectedVoiceKey || "preset:Ngọc Huyền";
  const isCloned = key.startsWith("cloned:");
  return {
    vieneuAutoCloneVoice: vieneuPrefs.autoCloneAffVoice,
    vieneuVoiceType: isCloned ? "cloned" : "preset",
    vieneuClonedVoiceId: isCloned ? key.slice(7) : "",
    vieneuPresetVoice: isCloned ? "Ngọc Huyền" : key.replace(/^preset:/, ""),
    vieneuVoiceSpeed: normalizeVoiceSpeed(vieneuPrefs.voiceSpeed, 1.0),
    voiceSpeed: normalizeVoiceSpeed(vieneuPrefs.voiceSpeed, 1.0),
  };
}

function saveQuickBgmPrefs(toast = false) {
  const trackMode =
    bgmPrefs.trackValue === "__rotate_custom__"
      ? "rotate_custom"
      : bgmPrefs.trackValue === "__random__"
      ? "random"
      : "single";
  const trackId = trackMode === "single" ? bgmPrefs.trackValue : "aff_bright_upbeat";
  const keepVoice = bgmPrefs.mixMode !== "replace_audio";
  localStorage.setItem("mtm_batch_auto_bgm", bgmPrefs.enabled ? "1" : "0");
  localStorage.setItem("mtm_batch_bgm_track", bgmPrefs.trackValue);
  localStorage.setItem("mtm_batch_bgm_mode", bgmPrefs.mixMode);
  localStorage.setItem("mtm_batch_bgm_vol", String(bgmPrefs.volume));

  request("/admin/settings", {
    method: "POST",
    body: {
      batchBgmEnabled: bgmPrefs.enabled,
      batchBgmTrackId: trackId,
      batchBgmTrackMode: trackMode,
      batchBgmKeepVoice: keepVoice,
      batchBgmVolume: bgmPrefs.volume / 100,
    },
    silentError: true,
  }).catch(() => {});

  if (toast) {
    pushToast(
      bgmPrefs.enabled
        ? "🎵 Đã BẬT tự động chèn nhạc nền ngay khi tạo xong Video hàng loạt!"
        : "Đã tắt tự động chèn nhạc nền khi tạo Video.",
      "info"
    );
  }
}

function onQuickBgmMixModeChange() {
  if (bgmPrefs.mixMode === "replace_audio" && bgmPrefs.volume < 50) {
    bgmPrefs.volume = 85;
  } else if (bgmPrefs.mixMode === "keep_voice" && bgmPrefs.volume > 55) {
    bgmPrefs.volume = 24;
  }
  saveQuickBgmPrefs(false);
}

// ==================== CHROME & PROXY & QUOTA ====================
async function showChromeWindows() {
  const res = await request("/admin/chrome/show", { method: "POST", body: {} });
  if (res.ok) pushToast("👁 Đã hiện cửa sổ Chrome trên màn hình.", "info");
}

async function hideChromeWindows() {
  const res = await request("/admin/chrome/hide", { method: "POST", body: {} });
  if (res.ok) pushToast("🙈 Đã ẩn cửa sổ Chrome (chạy ngầm).", "info");
}

async function onToggleProxyInline() {
  if (useProxyInline.value) {
    const res = await request("/admin/free-proxies/toggle", {
      method: "POST",
      body: { enabled: true, countries: "US,CA" },
    });
    if (res.ok) {
      pushToast("🌍 Đã BẬT xoay vòng Proxy US/Canada tự động!", "success");
    } else {
      useProxyInline.value = false;
    }
  } else {
    const res = await request("/admin/proxies/disable-all", { method: "POST", body: {} });
    if (res.ok) {
      pushToast("🏠 Đã tắt toàn bộ Proxy — Đang dùng trực tiếp IP mạng máy bạn.", "info");
    }
  }
}

async function loadMuseApiStatus() {
  const res = await request<MuseApiStatusPayload>("/admin/muse-api/status", { silentError: true });
  if (res.ok && res.data) {
    museApiStatus.value = res.data;
  }
}

async function checkMuseApiQuota(forceToast = false) {
  if (checkingMuseQuota.value) return;
  checkingMuseQuota.value = true;
  lastMuseQuotaCheckAt = Date.now();
  try {
    const res = await request<MuseApiStatusPayload>("/admin/muse-api/check-quota", {
      method: "POST",
      body: {},
      silentError: !forceToast,
    });
    if (res.ok && res.data) {
      museApiStatus.value = res.data;
      if (forceToast) {
        pushToast(`🔑 Đã cập nhật dung lượng API Muse: ${museApiQuotaUi.value.pillText}`, "success");
      }
    }
  } finally {
    checkingMuseQuota.value = false;
  }
}

function maybeAutoCheckMuseQuota() {
  if (Date.now() - lastMuseQuotaCheckAt > 18000 && museApiQuotaUi.value.keyCount > 0) {
    checkMuseApiQuota(false).catch(() => {});
  }
}

// ==================== LOAD & SAVE ROWS ====================
function makeBatchRow(partial: Partial<BatchRow> = {}): BatchRow {
  const idx = rows.value.length + 1;
  const chars = (partial.characterImages || bulkCharacterImages.value).map((c) => ({ ...c }));
  const bgs = (partial.backgroundImages || bulkBackgroundImages.value).map((b) => ({ ...b }));
  const prods = (partial.productImages || []).map((p) => ({ ...p }));
  const accName =
    accounts.value.find((a) => a.id === (partial.accountId ?? config.accountId))?.name ||
    "Tự động LRU";
  return {
    id: uid("row"),
    selected: true,
    streamId: uid("stream"),
    streamIndex: idx,
    streamLabel: `Luồng Video #${idx}`,
    stepOrder: 1,
    mode: "video",
    prompt: fixedPromptText.value.trim() || DEFAULT_FIXED_VIDEO_PROMPT,
    aspectRatio: config.aspectRatio,
    duration: config.duration,
    quality: config.quality,
    voice: config.voice,
    characterImages: chars,
    characterImage: chars[0] || null,
    backgroundImages: bgs,
    backgroundImage: bgs[0] || null,
    productImages: prods,
    productImage: prods[0] || null,
    referenceImage: null,
    accountId: config.accountId,
    accountName: accName,
    status: "idle",
    progressPct: 0,
    progressText: "",
    mediaUrl: "",
    filename: "",
    error: "",
    ...partial,
  };
}

function refreshStreamLabels() {
  rows.value.forEach((r, idx) => {
    r.streamIndex = idx + 1;
    r.batchOrderSeq = idx + 1;
    const firstProd = r.productImages[0];
    const shortName = firstProd?.name
      ? firstProd.name.replace(/\.[^.]+$/, "").slice(0, 14)
      : String(r.productTitle || "").slice(0, 14);
    const cntTag = r.productImages.length > 1 ? ` · ${r.productImages.length} ảnh` : "";
    if (r.cloneTag) {
      r.streamLabel = `Clone #${idx + 1} (${r.cloneTag})`;
    } else if (r.productLinkUrl) {
      r.streamLabel = `🛒 ${r.productPlatform || "SP"} #${idx + 1}${shortName ? ` (${shortName}${cntTag})` : ""}`;
    } else if (firstProd) {
      r.streamLabel = `Luồng SP #${idx + 1}${shortName ? ` (${shortName}${cntTag})` : ""}`;
    } else if (!r.streamLabel || /^Luồng Video #\d+$/i.test(r.streamLabel)) {
      r.streamLabel = `Luồng Video #${idx + 1}`;
    }
  });
  setNavCount("batch", rows.value.length);
}

async function loadAccounts() {
  const res = await request<{ accounts?: AccountItem[] }>("/admin/accounts", { silentError: true });
  if (res.ok && res.data) {
    accounts.value = Array.isArray(res.data.accounts) ? res.data.accounts : [];
  }
}

async function loadVieneuAndBgm() {
  const res = await request<VieneuStatusPayload>("/admin/vieneu/status", { silentError: true });
  if (res.ok && res.data) {
    vieneuStatus.value = res.data;
    if (Array.isArray(res.data.bgmTracks) && res.data.bgmTracks.length > 0) {
      bgmTracks.value = res.data.bgmTracks;
    }
  }
}

async function loadBatchRows() {
  const res = await request<{ rows?: Record<string, unknown>[] } | Record<string, unknown>[]>(
    "/admin/batch-rows",
    { silentError: true }
  );
  if (res.ok && res.data) {
    const rawList = Array.isArray(res.data) ? res.data : res.data.rows || [];
    const videoRows = rawList.filter((r) => r && r.mode !== "image");
    rows.value = videoRows.map((raw, idx) => {
      const r = raw as Partial<BatchRow>;
      const recoveredStatus: BatchRow["status"] =
        r.status === "running" && !activeClientRowIds.has(String(r.id || ""))
          ? r.mediaUrl
            ? "done"
            : "idle"
          : r.status === "done" && !r.mediaUrl
          ? "idle"
          : (r.status as BatchRow["status"]) || "idle";

      const chars = rehydrateImageRefList(r.characterImages);
      const bgs = rehydrateImageRefList(r.backgroundImages);
      const prods = rehydrateImageRefList(r.productImages);
      return makeBatchRow({
        ...r,
        id: r.id || uid("row"),
        selected: r.selected !== false,
        streamIndex: idx + 1,
        status: recoveredStatus,
        progressPct: recoveredStatus === "done" ? 100 : 0,
        progressText: recoveredStatus === "done" ? r.progressText || "Hoàn tất 100%" : "",
        error: formatCleanClientError(r.error || ""),
        characterImages: chars,
        characterImage: chars[0] || rehydrateImageRefObj(r.characterImage) || null,
        backgroundImages: bgs,
        backgroundImage: bgs[0] || rehydrateImageRefObj(r.backgroundImage) || null,
        productImages: prods,
        productImage: prods[0] || rehydrateImageRefObj(r.productImage) || null,
        referenceImage: rehydrateImageRefObj(r.referenceImage) || null,
      });
    });
    refreshStreamLabels();
  }
  rowsHydrated.value = true;
}

async function flushBatchRowsNow() {
  if (!rowsHydrated.value) return;
  const slim = buildSlimBatchRowsForDisk(rows.value);
  await request("/admin/batch-rows", {
    method: "POST",
    body: { rows: slim },
    silentError: true,
  });
}

function scheduleSaveRows() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    flushBatchRowsNow().catch(() => {});
  }, 350);
}

function onRowPromptEdit(row: BatchRow) {
  row.customLinePrompt = true;
  scheduleSaveRows();
}

// ==================== STREAM CREATION & PROMPT MODES ====================
function quickCreateStreamsTop() {
  if (promptMode.value === "lines" && promptLinesList.value.length > 0) {
    createStreamsFromLines("append");
    return;
  }
  if (promptMode.value === "clone" && cloneUrlsList.value.length > 0) {
    runCloneVideos(false);
    return;
  }
  const desired =
    promptMode.value === "fixed"
      ? Math.max(1, Number(promptStreamCount.value || config.concurrency || 2))
      : Math.max(1, Number(config.concurrency || 2));
  createStreamsFromPrompt(desired);
}

function createStreamsFromPrompt(count: number, silent = false) {
  const n = Math.max(1, Math.min(200, Math.floor(Number(count) || 1)));
  const basePrompt = fixedPromptText.value.trim() || DEFAULT_FIXED_VIDEO_PROMPT;
  for (const r of rows.value) {
    if (r.status === "done" || isRowBusyOrQueued(r)) r.selected = false;
  }
  const newRows: BatchRow[] = [];
  for (let i = 0; i < n; i += 1) {
    newRows.push(makeBatchRow({ prompt: basePrompt }));
  }
  rows.value.unshift(...newRows);
  refreshStreamLabels();
  scheduleSaveRows();
  if (!silent) {
    pushToast(`➕ Đã tạo ${n} Luồng Video mới (Trạng thái Chờ chạy)!`, "success");
  }
}

function createStreamsFromLines(mode: "append" | "replace") {
  const lines = promptLinesList.value;
  if (!lines.length) {
    pushToast("Vui lòng nhập ít nhất 1 dòng Prompt!", "error");
    return;
  }
  if (mode === "replace") {
    rows.value = rows.value.filter((r) => isRowBusyOrQueued(r) || r.status === "done");
  }
  for (const r of rows.value) {
    if (r.status === "done" || isRowBusyOrQueued(r)) r.selected = false;
  }
  const newRows = lines.map((line) => makeBatchRow({ prompt: line, customLinePrompt: true }));
  rows.value.unshift(...newRows);
  refreshStreamLabels();
  scheduleSaveRows();
  pushToast(`📝 Đã tạo ${newRows.length} Luồng Video theo từng dòng Prompt!`, "success");
}

function assignLinesToExistingRows() {
  const lines = promptLinesList.value;
  if (!lines.length) {
    pushToast("Vui lòng nhập danh sách Prompt theo dòng trước!", "error");
    return;
  }
  const editable = rows.value.filter((r) => r.status !== "done" && !isRowBusyOrQueued(r));
  lines.forEach((line, idx) => {
    if (editable[idx]) {
      editable[idx].prompt = line;
      editable[idx].customLinePrompt = true;
    } else {
      rows.value.push(makeBatchRow({ prompt: line, customLinePrompt: true }));
    }
  });
  refreshStreamLabels();
  scheduleSaveRows();
  pushToast(`🎯 Đã gán ${lines.length} dòng Prompt vào danh sách Luồng!`, "success");
}

function applyFixedPromptToPendingRows() {
  const txt = fixedPromptText.value.trim();
  if (!txt) {
    pushToast("Ô Prompt cố định đang trống!", "error");
    return;
  }
  let updated = 0;
  for (const r of rows.value) {
    if (r.status !== "done" && !isRowBusyOrQueued(r)) {
      r.prompt = txt;
      r.customLinePrompt = false;
      updated += 1;
    }
  }
  scheduleSaveRows();
  pushToast(`🎯 Đã áp dụng Prompt cố định cho ${updated} luồng đang chờ!`, "success");
}

function resetDefaultFixedPrompt() {
  fixedPromptText.value = DEFAULT_FIXED_VIDEO_PROMPT;
  pushToast("↺ Đã khôi phục Prompt mẫu mặc định.", "info");
}

async function pasteIntoLines() {
  try {
    const txt = await navigator.clipboard.readText();
    if (txt) {
      bulkLinesText.value = bulkLinesText.value.trim()
        ? `${bulkLinesText.value.trim()}\n${txt.trim()}`
        : txt.trim();
    }
  } catch {
    pushToast("Hãy bấm Ctrl+V trực tiếp vào khung nhập Prompt.", "info");
  }
}

async function pasteIntoClone() {
  try {
    const txt = await navigator.clipboard.readText();
    if (txt) {
      cloneUrlsText.value = cloneUrlsText.value.trim()
        ? `${cloneUrlsText.value.trim()}\n${txt.trim()}`
        : txt.trim();
    }
  } catch {
    pushToast("Hãy bấm Ctrl+V trực tiếp vào ô link Clone.", "info");
  }
}

async function onImportLinesTxt(evt: Event) {
  const input = evt.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;
  try {
    const txt = await readTextFile(file);
    bulkLinesText.value = txt.trim();
    openPromptMode("lines");
    pushToast(`📄 Đã nhập ${promptLinesList.value.length} dòng Prompt từ ${file.name}!`, "success");
  } catch (err) {
    pushToast(err instanceof Error ? err.message : "Lỗi đọc file .TXT", "error");
  }
}

async function onImportFixedTxt(evt: Event) {
  const input = evt.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;
  try {
    fixedPromptText.value = (await readTextFile(file)).trim();
    pushToast(`📄 Đã nạp Prompt cố định từ ${file.name}!`, "success");
  } catch (err) {
    pushToast(err instanceof Error ? err.message : "Lỗi đọc file .TXT", "error");
  }
}

async function onImportCloneTxt(evt: Event) {
  const input = evt.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;
  try {
    cloneUrlsText.value = (await readTextFile(file)).trim();
    pushToast(`📂 Đã nhập ${cloneUrlsList.value.length} link video từ ${file.name}!`, "success");
  } catch (err) {
    pushToast(err instanceof Error ? err.message : "Lỗi đọc file .TXT", "error");
  }
}

// ==================== ASSETS UPLOAD & DRAG-DROP ====================
function triggerUploadAsset(scope: string, role: "character" | "product" | "background") {
  pendingAssetUpload.scope = scope;
  pendingAssetUpload.role = role;
  assetImageInputRef.value?.click();
}

async function onAssetImagesPicked(evt: Event) {
  const input = evt.target as HTMLInputElement;
  const files = Array.from(input.files || []);
  input.value = "";
  if (!files.length) return;
  await addImageFilesToTarget(files, pendingAssetUpload.scope, pendingAssetUpload.role);
}

async function onDropAssets(
  evt: DragEvent,
  scope: string,
  role: "character" | "product" | "background"
) {
  const files = Array.from(evt.dataTransfer?.files || []).filter((f) =>
    f.type.startsWith("image/")
  );
  if (!files.length) return;
  await addImageFilesToTarget(files, scope, role);
}

async function onDropProductZone(evt: DragEvent) {
  productDropHover.value = false;
  const files = Array.from(evt.dataTransfer?.files || []).filter((f) =>
    f.type.startsWith("image/")
  );
  if (!files.length) return;
  await addImageFilesToTarget(files, "bulk", "product");
}

async function addImageFilesToTarget(
  files: File[],
  scope: string,
  role: "character" | "product" | "background"
) {
  const refs: ImageRefItem[] = [];
  for (const f of files) {
    try {
      refs.push(await fileToImageRef(f, role));
    } catch {
      // skip invalid file
    }
  }
  if (!refs.length) return;

  if (scope === "clone") {
    if (role === "character") cloneCharacterImages.value.push(...refs);
    else if (role === "product") cloneProductImages.value.push(...refs);
    else cloneBackgroundImages.value.push(...refs);
    pushToast(`✅ Đã thêm ${refs.length} ảnh vào mục Clone (${role}).`, "success");
    return;
  }

  if (scope === "bulk") {
    if (role === "character") {
      bulkCharacterImages.value.push(...refs);
      for (const r of rows.value) {
        if (r.status !== "done" && !isRowBusyOrQueued(r)) {
          r.characterImages.push(...refs.map((x) => ({ ...x })));
          r.characterImage = r.characterImages[0] || null;
        }
      }
      scheduleSaveRows();
      pushToast(`👤 Đã thêm ${refs.length} ảnh Nhân vật cố định!`, "success");
      return;
    }
    if (role === "background") {
      bulkBackgroundImages.value.push(...refs);
      for (const r of rows.value) {
        if (r.status !== "done" && !isRowBusyOrQueued(r)) {
          r.backgroundImages.push(...refs.map((x) => ({ ...x })));
          r.backgroundImage = r.backgroundImages[0] || null;
        }
      }
      scheduleSaveRows();
      pushToast(`🏞️ Đã thêm ${refs.length} ảnh Bối cảnh cố định!`, "success");
      return;
    }
    // Bulk product images -> each product creates 1 stream row!
    bulkProductImages.value.push(...refs);
    for (const r of rows.value) {
      if (r.status === "done" || isRowBusyOrQueued(r)) r.selected = false;
    }
    const newRows = refs.map((img) =>
      makeBatchRow({
        productImages: [{ ...img }],
        productImage: { ...img },
        productTitle: img.name.replace(/\.[^.]+$/, ""),
      })
    );
    rows.value.unshift(...newRows);
    refreshStreamLabels();
    scheduleSaveRows();
    pushToast(`📦 Đã thêm ${refs.length} ảnh Sản phẩm ➔ tạo ${newRows.length} Luồng Video!`, "success");
    return;
  }

  // Row-specific upload
  const row = rows.value.find((r) => r.id === scope);
  if (!row) return;
  if (role === "character") {
    row.characterImages.push(...refs);
    row.characterImage = row.characterImages[0] || null;
  } else if (role === "product") {
    row.productImages.push(...refs);
    row.productImage = row.productImages[0] || null;
  } else {
    row.backgroundImages.push(...refs);
    row.backgroundImage = row.backgroundImages[0] || null;
  }
  refreshStreamLabels();
  scheduleSaveRows();
}

function removeBulkAsset(role: "character" | "product" | "background", idx: number) {
  if (role === "character") bulkCharacterImages.value.splice(idx, 1);
  else if (role === "product") bulkProductImages.value.splice(idx, 1);
  else bulkBackgroundImages.value.splice(idx, 1);
}

function clearBulkAsset(role: "character" | "product" | "background") {
  if (role === "character") bulkCharacterImages.value = [];
  else if (role === "product") bulkProductImages.value = [];
  else bulkBackgroundImages.value = [];
}

function removeRowAsset(row: BatchRow, role: "character" | "product" | "background", idx: number) {
  if (role === "character") {
    row.characterImages.splice(idx, 1);
    row.characterImage = row.characterImages[0] || null;
  } else if (role === "product") {
    row.productImages.splice(idx, 1);
    row.productImage = row.productImages[0] || null;
  } else {
    row.backgroundImages.splice(idx, 1);
    row.backgroundImage = row.backgroundImages[0] || null;
  }
  refreshStreamLabels();
  scheduleSaveRows();
}

function clearAllLocalDraftAssets() {
  bulkCharacterImages.value = [];
  bulkBackgroundImages.value = [];
  bulkProductImages.value = [];
  cloneCharacterImages.value = [];
  cloneProductImages.value = [];
  cloneBackgroundImages.value = [];
  bulkLinesText.value = "";
  cloneUrlsText.value = "";
  lastClonedPreview.mediaUrl = "";
  lastClonedPreview.frames = [];
  rows.value = rows.value.filter(
    (r) => isRowBusyOrQueued(r) || (r.status === "done" && Boolean(r.mediaUrl))
  );
  refreshStreamLabels();
  scheduleSaveRows();
}

// ==================== PRODUCT LINKS MODAL ====================
function openProductLinksModal(target: string, label = "") {
  productLinksTarget.value = target;
  productLinksTargetLabel.value = label;
  productLinksModalOpen.value = true;
}

async function onProductLinksImported(payload: {
  target: string;
  groups: ProductLinkGroup[];
  runImmediately: boolean;
}) {
  const { target, groups, runImmediately } = payload;
  if (!groups.length) return;

  if (target === "clone") {
    for (const g of groups) {
      cloneProductImages.value.push(...g.prodImgs);
    }
    pushToast(`📦 Đã gắn ${groups.length} sản phẩm từ link vào mục Clone!`, "success");
    return;
  }

  if (target && target !== "bulk") {
    const row = rows.value.find((r) => r.id === target);
    if (row) {
      const imgs = groups.flatMap((g) => g.prodImgs);
      row.productImages.push(...imgs);
      row.productImage = row.productImages[0] || null;
      row.productTitle = groups[0].title;
      row.productLinkUrl = groups[0].linkUrl;
      row.productPlatform = groups[0].platformLabel;
      refreshStreamLabels();
      scheduleSaveRows();
      pushToast(`📦 Đã gắn ${imgs.length} ảnh SP vào ${row.streamLabel}!`, "success");
    }
    return;
  }

  // Bulk mode: 1 product link group = 1 stream row
  for (const r of rows.value) {
    if (r.status === "done" || isRowBusyOrQueued(r)) r.selected = false;
  }
  const newRows = groups.map((g) =>
    makeBatchRow({
      productImages: g.prodImgs.map((x) => ({ ...x })),
      productImage: g.prodImgs[0] ? { ...g.prodImgs[0] } : null,
      productTitle: g.title,
      productLinkUrl: g.linkUrl,
      productPlatform: g.platformLabel,
    })
  );
  bulkProductImages.value.push(...groups.map((g) => g.prodImgs[0]).filter(Boolean));
  rows.value.unshift(...newRows);
  refreshStreamLabels();
  await flushBatchRowsNow();
  pushToast(`📦 Đã tạo ${newRows.length} Luồng Video từ Link Sản Phẩm!`, "success");

  if (runImmediately) {
    await runSelectedBatch();
  }
}

// ==================== MUSE PROMPT LIBRARY CALLBACK ====================
async function onPushPromptsFromLibrary(payload: {
  target: "batch" | "consistent" | "images";
  items: MusePromptItem[];
}) {
  const valid = payload.items.filter((x) => x && String(x.prompt || x.promptEn || "").trim());
  if (!valid.length) return;

  if (payload.target === "batch") {
    for (const r of rows.value) {
      if (r.status === "done" || isRowBusyOrQueued(r)) r.selected = false;
    }
    const newRows = valid.map((it, idx) =>
      makeBatchRow({
        streamLabel: `Mẫu: ${(it.titleVi || it.titleEn || `Mẫu #${idx + 1}`).slice(0, 28)}`,
        productTitle: it.titleVi || it.titleEn || "",
        prompt: String(it.prompt || it.promptEn || "").trim(),
        customLinePrompt: true,
        aspectRatio:
          it.ratio && ["9:16", "16:9", "1:1", "4:3", "3:4"].includes(it.ratio)
            ? it.ratio
            : config.aspectRatio,
        duration: it.duration || config.duration,
      })
    );
    rows.value.unshift(...newRows);
    refreshStreamLabels();
    scheduleSaveRows();
    pushToast(`📥 Đã đưa ${newRows.length} Prompt Mẫu Muse vào Bảng Tạo Video!`, "success");
    return;
  }

  if (payload.target === "images") {
    const existingRes = await request<{ rows?: Record<string, unknown>[] }>("/admin/image-rows", {
      silentError: true,
    });
    const existing = Array.isArray(existingRes.data?.rows) ? existingRes.data.rows : [];
    const added = valid.map((it, idx) => ({
      id: uid("imgrow"),
      label: `Ảnh #${existing.length + idx + 1} (${(it.titleVi || "Mẫu").slice(0, 22)})`,
      prompt: String(it.prompt || it.promptEn || "").trim(),
      aspectRatio: it.ratio || "9:16",
      quality: "2K",
      selected: true,
      status: "idle",
    }));
    await request("/admin/image-rows", {
      method: "POST",
      body: { rows: [...added, ...existing] },
    });
    pushToast(`🖼️ Đã đẩy ${added.length} Prompt Mẫu sang Bảng Tạo Ảnh AI!`, "success");
    navigateToView("images");
    return;
  }

  if (payload.target === "consistent") {
    pushToast(`🎞️ Đã chuyển sang Video Đồng Nhất với ${valid.length} mẫu Prompt.`, "info");
    navigateToView("consistent");
  }
}

// ==================== CLONE VIDEO FLOW ====================
async function runCloneVideos(autoRun: boolean) {
  if (!guardRunnableTask()) return;
  const urls = cloneUrlsList.value;
  if (!urls.length) {
    pushToast("🔗 Vui lòng dán ít nhất 1 link Video (TikTok, Facebook, YouTube, Instagram, Shopee)!", "error");
    return;
  }

  isCloningVideo.value = true;
  cloneStatusLabel.value = `⏳ Đang tải & Clone ${urls.length} link...`;

  const charList =
    cloneCharacterImages.value.length > 0 ? cloneCharacterImages.value : bulkCharacterImages.value;
  const bgList =
    cloneBackgroundImages.value.length > 0 ? cloneBackgroundImages.value : bulkBackgroundImages.value;
  const prodList = cloneProductImages.value;

  for (const r of rows.value) {
    if (!isRowBusyOrQueued(r)) r.selected = false;
  }

  const createdRows: BatchRow[] = urls.map((linkUrl, idx) =>
    makeBatchRow({
      cloneTag: `Link #${idx + 1}`,
      cloneMode: cloneMode.value,
      cloneSourceUrl: linkUrl,
      streamLabel: `Clone #${idx + 1}`,
      productTitle: `Clone Link #${idx + 1}: ${linkUrl}`,
      prompt: `⏳ Đang tải ngầm & Clone 100% từ link #${idx + 1}: ${linkUrl}`,
      customLinePrompt: true,
      voice: cloneVoice.value,
      characterImages: charList.map((c) => ({ ...c, role: "character" })),
      characterImage: charList[0] ? { ...charList[0], role: "character" } : null,
      backgroundImages: bgList.map((b) => ({ ...b, role: "background" })),
      backgroundImage: bgList[0] ? { ...bgList[0], role: "background" } : null,
      productImages: prodList.map((p) => ({ ...p, role: "product" })),
      productImage: prodList[0] ? { ...prodList[0], role: "product" } : null,
      status: "running",
      progressPct: 6,
      progressText: "⬇ Đang tải ngầm video gốc...",
      _isCloning: true,
      _runStartedAt: Date.now(),
    })
  );

  rows.value.unshift(...createdRows);
  refreshStreamLabels();
  await flushBatchRowsNow();

  try {
    for (const row of createdRows) {
      if (row._cancelled) continue;
      try {
        await cloneSingleRowInPlace(row);
        row._isCloning = false;
        if (autoRun && !row._cancelled) {
          row.status = "idle";
          row._preserveCloneTimer = true;
          enqueueRows([row]);
        } else {
          row.status = "idle";
          row.progressPct = 0;
          row.progressText = "";
        }
      } catch (err) {
        row._isCloning = false;
        row.status = "error";
        row.error = formatCleanClientError(err instanceof Error ? err.message : String(err));
      }
      scheduleSaveRows();
    }
    pushToast(
      autoRun
        ? `🚀 Đã Clone xong ${createdRows.length} link & đưa vào hàng đợi tạo Video!`
        : `✅ Đã tải & Clone xong ${createdRows.length} link Video (Trạng thái Chờ chạy)!`,
      "success"
    );
  } finally {
    isCloningVideo.value = false;
    cloneStatusLabel.value = "📲 1 link = 1 Video";
  }
}

async function cloneSingleRowInPlace(row: BatchRow) {
  const linkUrl = row.cloneSourceUrl || "";
  if (!linkUrl) throw new Error("Không tìm thấy đường link video gốc để Clone.");

  row.progressPct = 8;
  row.progressText = "⬇ Đang tải video gốc...";

  const dlRes = await request<{
    filename?: string;
    mediaUrl?: string;
    platform?: string;
    title?: string;
    author?: string;
    description?: string;
    transcript?: string;
    durationSec?: number;
    aspectRatio?: string;
    serverFrames?: Array<{ b64: string; mime?: string; timeSec?: number; shot?: number; name?: string }>;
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
    throw new Error(dlRes.error || "Không tải được video gốc từ link đã nhập");
  }
  const dl = dlRes.data;
  const serverFrames = Array.isArray(dl.serverFrames) ? dl.serverFrames : [];
  const finalDurationSec = dl.durationSec || Number(dl.cloneScan?.meta?.duration || 30);
  const targetDuration = snapClientDuration(finalDurationSec);
  const targetAspect = dl.aspectRatio || dl.cloneScan?.dna?.aspect || row.aspectRatio || config.aspectRatio;

  if (dl.mediaUrl) {
    lastClonedPreview.mediaUrl = dl.mediaUrl;
    lastClonedPreview.title = dl.title || linkUrl;
    lastClonedPreview.frames = serverFrames.slice(0, 8).map((f, fi) => ({
      name: f.name || `frame_${fi + 1}.jpg`,
      mime: f.mime || "image/jpeg",
      b64: f.b64,
      dataUrl: `data:${f.mime || "image/jpeg"};base64,${f.b64}`,
      timeSec: f.timeSec ?? fi,
    }));
  }

  row.progressPct = 14;
  row.progressText = "🧠 Đang phân tích kịch bản & khung hình...";

  const cloneRes = await request<{ prompt?: string; accountName?: string }>("/admin/ai/clone-video", {
    method: "POST",
    body: {
      rowId: row.id,
      maxConcurrency: config.concurrency,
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
      frames: serverFrames.map((f) => ({
        b64: f.b64,
        mime: f.mime || "image/jpeg",
        timeSec: f.timeSec ?? 0,
        shot: f.shot || 0,
      })),
      cloneMode: row.cloneMode || cloneMode.value,
      customInstruction: cloneCustomNote.value.trim(),
      duration: targetDuration,
      aspectRatio: targetAspect,
      quality: row.quality || config.quality,
      voice: row.voice || cloneVoice.value,
      characterImages: row.characterImages.map((c) => ({ b64: c.b64, mime: c.mime, name: c.name })),
      backgroundImages: row.backgroundImages.map((b) => ({ b64: b.b64, mime: b.mime, name: b.name })),
      productImages: row.productImages.map((p) => ({ b64: p.b64, mime: p.mime, name: p.name })),
    },
    silentError: true,
  });

  if (!cloneRes.ok || !cloneRes.data?.prompt) {
    throw new Error(cloneRes.error || "AI không trả về nội dung Prompt sau khi phân tích video");
  }

  const platTag = String(dl.platform || "VIDEO").toUpperCase();
  row.prompt = cloneRes.data.prompt.trim();
  row.aspectRatio = targetAspect;
  row.duration = targetDuration;
  row.cloneTag = platTag;
  row.cloneSourceVideoFilename = dl.filename || "";
  if (cloneRes.data.accountName) row.accountName = cloneRes.data.accountName;
  row.productTitle = String(dl.title || "").trim();
  row.cloneScan = dl.cloneScan
    ? {
        scanned: Boolean(dl.cloneScan.scanned),
        scanner: dl.cloneScan.scanner,
        meta: dl.cloneScan.meta,
        dna: dl.cloneScan.dna,
        shots: Array.isArray(dl.cloneScan.shots) ? dl.cloneScan.shots.slice(0, 40) : [],
      }
    : null;

  if (row.cloneMode !== "similar_script" && serverFrames.length > 0) {
    row.cloneSourceFrames = serverFrames.slice(0, 8).map((fr, fi) => ({
      b64: fr.b64,
      mime: fr.mime || "image/jpeg",
      dataUrl: `data:${fr.mime || "image/jpeg"};base64,${fr.b64}`,
      timeSec: fr.timeSec ?? fi,
      name: fr.name || `shot_${fi + 1}.jpg`,
      role: "clone_frame",
    }));
  }
  refreshStreamLabels();
}

// ==================== BGM INLINE UPLOAD & PREVIEW ====================
async function onUploadBgmFiles(evt: Event) {
  const input = evt.target as HTMLInputElement;
  const files = Array.from(input.files || []);
  input.value = "";
  if (!files.length) return;
  if (!guardRunnableTask()) return;

  pushToast(`⏳ Đang tải ${files.length} bài nhạc lên kho nhạc nền...`, "info");
  let lastAddedId = "";
  let addedCount = 0;

  for (const f of files) {
    try {
      const b64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(new Error("Không đọc được file nhạc"));
        reader.readAsDataURL(f);
      });
      const res = await request<{ track?: BgmTrackItem; bgmTracks?: BgmTrackItem[] }>(
        "/admin/vieneu/bgm/upload",
        {
          method: "POST",
          body: {
            name: f.name.replace(/\.[^.]+$/, ""),
            filename: f.name,
            fileBase64: b64,
          },
        }
      );
      if (res.ok && res.data) {
        if (res.data.track?.id) {
          lastAddedId = res.data.track.id;
          addedCount += 1;
        }
        if (Array.isArray(res.data.bgmTracks)) {
          bgmTracks.value = res.data.bgmTracks;
        }
      }
    } catch {
      // toast already handled
    }
  }

  if (addedCount > 0) {
    bgmPrefs.trackValue = files.length > 1 ? "__rotate_custom__" : lastAddedId || bgmPrefs.trackValue;
    saveQuickBgmPrefs(false);
    pushToast(`🎵 Đã tải lên ${addedCount} bài nhạc vào kho nhạc nền!`, "success");
  }
}

function toggleQuickBgmPreview() {
  if (quickPreviewAudio && !quickPreviewAudio.paused) {
    quickPreviewAudio.pause();
    quickPreviewAudio = null;
    quickBgmPlaying.value = false;
    return;
  }
  const cleanId = bgmPrefs.trackValue.startsWith("__")
    ? (bgmTracks.value.find((t) => !t.builtin) || bgmTracks.value[0])?.id
    : bgmPrefs.trackValue;
  const track = bgmTracks.value.find((t) => t.id === cleanId) || bgmTracks.value[0];
  if (!track || !track.audioUrl) {
    pushToast("Chưa có file âm thanh cho bài nhạc này để nghe thử!", "error");
    return;
  }
  quickPreviewAudio = new Audio(mediaUrl(track.audioUrl));
  quickBgmPlaying.value = true;
  quickPreviewAudio.onended = () => {
    quickBgmPlaying.value = false;
  };
  quickPreviewAudio.play().catch(() => {
    quickBgmPlaying.value = false;
  });
}

async function openBulkMusicModal() {
  await loadVieneuAndBgm();
  bulkMusicModalOpen.value = true;
}

function onBulkMusicApplied(payload: {
  action: "mix" | "restore_original";
  results: Array<{ rowId: string; ok: boolean; mediaUrl?: string; trackName?: string }>;
}) {
  const byRow = new Map(payload.results.map((x) => [x.rowId, x]));
  for (const r of rows.value) {
    const out = byRow.get(r.id);
    if (out && out.ok) {
      if (out.mediaUrl) r.mediaUrl = out.mediaUrl;
      r.batchBgmMixed = payload.action === "mix";
      r.batchBgmTrackName = out.trackName || "";
      r.progressText =
        payload.action === "restore_original"
          ? "Hoàn tất 100% · ↺ Đã khôi phục âm gốc"
          : `Hoàn tất 100% · 🎵 ${(out.trackName || "Đã chèn nhạc").slice(0, 24)}`;
    }
  }
  flushBatchRowsNow().catch(() => {});
}

// ==================== BATCH QUEUE & EXECUTION ENGINE ====================
function isRowBusyOrQueued(row: BatchRow): boolean {
  return (
    row.status === "running" ||
    Boolean(row._isCloning) ||
    activeClientRowIds.has(row.id) ||
    activeBatchQueue.value.some((q) => q.id === row.id)
  );
}

function runningBadge(row: BatchRow) {
  // Reference tickClock so elapsed timer updates reactively every second
  void tickClock.value;
  return buildCompactRunningBadgeParts(row);
}

function scheduleAutoCloseChrome() {
  if (autoCloseChromeTimer) clearTimeout(autoCloseChromeTimer);
  autoCloseChromeTimer = setTimeout(() => {
    autoCloseChromeTimer = null;
    if (activeClientRowIds.size === 0 && chromeSlotBusyRowIds.size === 0 && !batchRunning.value) {
      request("/admin/chrome/close", { method: "POST", body: {}, silentError: true }).catch(() => {});
    }
  }, 1500);
}

function enqueueRows(targets: BatchRow[]) {
  const batchResetToken = `batch_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const batchRunFolder = buildClientRunFolderTag(runFolderName.value, "Đợt Chạy Video");
  for (const t of targets) {
    if (!activeClientRowIds.has(t.id) && !activeBatchQueue.value.some((q) => q.id === t.id)) {
      t._cancelled = false;
      t._batchResetToken = batchResetToken;
      t.runFolder = batchRunFolder;
      activeBatchQueue.value.push(t);
      if (!currentBatchSnapshot.some((s) => s.id === t.id)) {
        currentBatchSnapshot.push(t);
      }
    }
  }
  pumpBatchQueue();
}

function pumpBatchQueue() {
  const liveConc = Math.max(1, Math.min(16, Number(config.concurrency) || 2));

  while (chromeSlotBusyRowIds.size < liveConc && activeClientRowIds.size < liveConc + 12) {
    const nextRow = activeBatchQueue.value.shift();
    if (!nextRow) break;
    if (nextRow._cancelled) continue;
    const liveRow = rows.value.find((r) => r.id === nextRow.id);
    if (!liveRow || liveRow._cancelled || activeClientRowIds.has(liveRow.id)) continue;
    if (liveRow.status === "done" || liveRow.status === "running") continue;

    batchRunning.value = true;
    runSingleRow(liveRow, true);
  }

  const hasMore = activeBatchQueue.value.some((q) => !q._cancelled);
  if (activeClientRowIds.size === 0 && chromeSlotBusyRowIds.size === 0 && !hasMore && batchRunning.value) {
    batchRunning.value = false;
    scheduleAutoCloseChrome();
    if (currentBatchSnapshot.length > 0) {
      const snap = currentBatchSnapshot;
      currentBatchSnapshot = [];
      const doneCount = snap.filter((r) => r.status === "done" && r.mediaUrl).length;
      const errCount = snap.filter((r) => r.status === "error").length;
      if (errCount === 0 && doneCount > 0) {
        pushToast(`✅ Đã hoàn tất toàn bộ ${doneCount}/${snap.length} Luồng sản xuất Video!`, "success");
      } else if (doneCount > 0 || errCount > 0) {
        pushToast(
          `⚠️ Đã xử lý xong: Hoàn tất ${doneCount}/${snap.length} luồng, lỗi ${errCount} luồng.`,
          errCount === snap.length ? "error" : "info"
        );
      }
    }
  }
}

async function runSelectedBatch() {
  if (!guardRunnableTask()) return;

  if (rows.value.length === 0) {
    if (promptMode.value === "lines" && promptLinesList.value.length > 0) {
      createStreamsFromLines("append");
    } else {
      const desired =
        promptMode.value === "fixed"
          ? Math.max(1, Number(promptStreamCount.value || config.concurrency || 2))
          : Math.max(1, Number(config.concurrency || 2));
      createStreamsFromPrompt(desired, true);
    }
  }

  const runnable = rows.value.filter((r) => !isRowBusyOrQueued(r) && r.prompt.trim().length > 0);
  const selected = runnable.filter((r) => r.selected);
  const selectedPending = selected.filter((r) => r.status !== "done");

  let targets: BatchRow[] = [];
  if (selectedPending.length > 0) {
    targets = selectedPending;
  } else if (selected.length > 0) {
    for (const r of selected) {
      r._explicitReset = true;
      r.status = "idle";
      r.error = "";
    }
    targets = selected;
  } else {
    const allPending = runnable.filter((r) => r.status !== "done");
    allPending.forEach((r) => (r.selected = true));
    targets = allPending;
  }

  if (!targets.length) {
    pushToast("Vui lòng tích chọn ít nhất 1 luồng (hoặc tạo luồng mới) để chạy!", "error");
    return;
  }

  await flushBatchRowsNow();
  const parallelWindows = Math.min(config.concurrency, targets.length);
  pushToast(
    `🚀 Bắt đầu chạy ${targets.length} Luồng Video (Mở song song tối đa ${parallelWindows} luồng)...`,
    "info"
  );
  enqueueRows(targets);
}

async function runSingleRow(row: BatchRow, fromBatch = false) {
  if (!guardRunnableTask()) return;
  if (!row.prompt.trim()) {
    pushToast("Prompt không được để trống!", "error");
    return;
  }
  if (activeClientRowIds.has(row.id)) return;

  activeClientRowIds.add(row.id);
  chromeSlotBusyRowIds.add(row.id);
  const keepTimer = Boolean(row._preserveCloneTimer && row._runStartedAt);
  row._preserveCloneTimer = false;
  row._cancelled = false;
  row.status = "running";
  if (!keepTimer) row._runStartedAt = Date.now();
  row.error = "";
  row.mediaUrl = "";
  row.filename = "";
  row.progressPct = keepTimer ? Math.max(18, row.progressPct || 18) : 5;
  row.progressText = "Đang khởi tạo trên Chrome...";
  maybeAutoCheckMuseQuota();

  let shouldAutoRetry = false;

  try {
    if (/^⏳\s*Đang tải ngầm/i.test(row.prompt.trim()) && row.cloneSourceUrl) {
      await cloneSingleRowInPlace(row);
      if (row._cancelled) return;
    }

    const rowIdx = Math.max(1, rows.value.findIndex((x) => x.id === row.id) + 1);
    const activeRunFolder =
      row.runFolder || buildClientRunFolderTag(runFolderName.value, "Đợt Chạy Video");
    row.runFolder = activeRunFolder;

    const rawBgmVal = bgmPrefs.trackValue || "aff_bright_upbeat";
    const batchBgmTrackMode =
      rawBgmVal === "__rotate_custom__"
        ? "rotate_custom"
        : rawBgmVal === "__random__"
        ? "random"
        : "single";
    const batchBgmTrackId = batchBgmTrackMode === "single" ? rawBgmVal : "aff_bright_upbeat";

    const charImgsPayload = row.characterImages
      .filter((c) => c && c.b64)
      .map((c, i) => ({ b64: c.b64, mime: c.mime || "image/png", name: c.name || `char_${i + 1}.png`, role: "character" }));
    const prodImgsPayload = row.productImages
      .filter((p) => p && p.b64)
      .map((p, i) => ({ b64: p.b64, mime: p.mime || "image/png", name: p.name || `prod_${i + 1}.png`, role: "product" }));
    const bgImgsPayload = row.backgroundImages
      .filter((b) => b && b.b64)
      .map((b, i) => ({ b64: b.b64, mime: b.mime || "image/png", name: b.name || `bg_${i + 1}.png`, role: "background" }));

    const startRes = await request<{
      async?: boolean;
      jobId?: string;
      mediaUrl?: string;
      filename?: string;
      runFolder?: string;
      accountName?: string;
      productTitle?: string;
      audioMuxedWithSource?: boolean;
      vieneuVoiceDubbed?: boolean;
      vieneuVoiceInfo?: { voiceLabel?: string };
      batchBgmMixed?: boolean;
      batchBgmTrackName?: string;
      subtitled?: boolean;
    }>("/admin/generate", {
      method: "POST",
      body: {
        async: true,
        rowId: row.id,
        orderIndex: rowIdx,
        totalCount: Math.max(rowIdx, rows.value.length),
        outputTitle: extractCleanClientVietnameseTitle({
          productTitle: row.productTitle || row.productImages[0]?.name || "",
          prompt: row.prompt,
          sourceView: "batch",
          cloneMode: row.cloneMode || "",
        }),
        runFolder: activeRunFolder,
        enableSubtitles: subtitlePrefs.enabled,
        subtitleFont: subtitlePrefs.font,
        subtitleStyle: subtitlePrefs.style,
        enableBatchBgm: bgmPrefs.enabled,
        batchBgmTrackId,
        batchBgmTrackMode,
        batchBgmKeepVoice: bgmPrefs.mixMode !== "replace_audio",
        batchBgmVolume: bgmPrefs.volume / 100,
        sourceView: "batch",
        mode: "video",
        prompt: row.prompt,
        aspectRatio: row.aspectRatio || config.aspectRatio,
        duration: row.duration || config.duration,
        quality: row.quality || config.quality,
        voice: row.voice || config.voice,
        characterImage: charImgsPayload[0] || null,
        characterImages: charImgsPayload,
        backgroundImage: bgImgsPayload[0] || null,
        backgroundImages: bgImgsPayload,
        productImage: prodImgsPayload[0] || null,
        productImages: prodImgsPayload,
        referenceImages: row.referenceImage?.b64
          ? [{ b64: row.referenceImage.b64, mime: row.referenceImage.mime, name: row.referenceImage.name, role: "reference" }]
          : [],
        cloneMode: row.cloneMode || "",
        cloneScan: row.cloneScan || null,
        cloneSourceVideoFilename: row.cloneSourceVideoFilename || "",
        keepOriginalCloneAudio:
          Boolean(row.cloneSourceVideoFilename) && keepOriginalCloneAudio.value,
        cloneFrames:
          row.cloneMode !== "similar_script" && Array.isArray(row.cloneSourceFrames)
            ? row.cloneSourceFrames.slice(0, 8).map((cf, fi) => ({
                b64: cf.b64,
                mime: cf.mime || "image/jpeg",
                timeSec: cf.timeSec ?? fi,
                name: cf.name || `clone_frame_${fi + 1}.jpg`,
                role: "clone_frame",
              }))
            : [],
        ...getSelectedVieneuPayload(),
        accountId: row.accountId || config.accountId || "",
        maxConcurrency: config.concurrency,
        autoResetMemory: autoResetMuseBeforeRun.value,
        batchResetToken: row._batchResetToken || `single_${row.id}_${Date.now()}`,
      },
      silentError: true,
    });

    if (!startRes.ok || !startRes.data) {
      throw new Error(startRes.error || "Không thể khởi chạy tiến trình tạo video");
    }

    let finalRes = startRes.data;
    if (startRes.data.async && startRes.data.jobId) {
      const jobId = startRes.data.jobId;
      const pollStart = Date.now();
      const maxPollMs = 120 * 60 * 1000;
      let doneResult: typeof finalRes | null = null;

      while (Date.now() - pollStart < maxPollMs) {
        await new Promise((r) => setTimeout(r, 1500));
        if (row._cancelled || !rows.value.some((x) => x.id === row.id)) return;

        const jobRes = await request<{
          status?: string;
          progress?: number;
          progress_text?: string;
          account_name?: string;
          chrome_slot_released?: boolean;
          raw_media_url?: string;
          raw_filename?: string;
          error?: string;
          result?: typeof finalRes;
        }>(`/admin/generate/job/${encodeURIComponent(jobId)}`, { silentError: true });

        if (!jobRes.ok || !jobRes.data) {
          if (jobRes.status === 404) {
            throw new Error("Tiến trình tạo video trên máy chủ đã bị ngắt hoặc hết hạn");
          }
          continue;
        }

        const j = jobRes.data;
        if (j.chrome_slot_released && chromeSlotBusyRowIds.has(row.id)) {
          chromeSlotBusyRowIds.delete(row.id);
          pumpBatchQueue();
        }
        if (j.raw_media_url && !row.mediaUrl) {
          row.mediaUrl = j.raw_media_url;
          if (j.raw_filename) row.filename = j.raw_filename;
        }
        if (j.account_name) row.accountName = j.account_name;
        if (typeof j.progress === "number" && j.progress > 0) row.progressPct = j.progress;
        if (j.progress_text) row.progressText = j.progress_text;

        if (j.status === "cancelled") {
          row._cancelled = true;
          return;
        }
        if (j.status === "done" && j.result) {
          doneResult = j.result;
          break;
        }
        if (j.status === "error") {
          throw new Error(j.error || "Lỗi tạo video trên Chrome");
        }
      }

      if (!doneResult) {
        throw new Error("Quá thời gian chờ tạo & ghép video hoàn tất");
      }
      finalRes = doneResult;
    }

    if (row._cancelled || !rows.value.some((x) => x.id === row.id)) return;
    if (!finalRes.mediaUrl) throw new Error("Chưa xuất xong file Video hoàn chỉnh");

    row._autoHealRetries = 0;
    row.status = "done";
    row.progressPct = 100;
    row.progressText = finalRes.audioMuxedWithSource
      ? "Hoàn tất 100% · 🎵 Đã ghép âm gốc"
      : finalRes.vieneuVoiceDubbed
      ? `Hoàn tất 100% · 🎙️ ${finalRes.vieneuVoiceInfo?.voiceLabel || "Giọng Clone AI"}`
      : finalRes.batchBgmMixed
      ? `Hoàn tất 100% · 🎵 ${(finalRes.batchBgmTrackName || "Đã chèn nhạc").slice(0, 22)}`
      : finalRes.subtitled
      ? "Hoàn tất 100% · 📝 Đã gắn phụ đề"
      : "Hoàn tất 100%";
    row.mediaUrl = finalRes.mediaUrl;
    row.filename = finalRes.filename || row.filename || "";
    row.runFolder = finalRes.runFolder || row.runFolder || "";
    row.cloneSourceFrames = [];
    row.audioMuxedWithSource = Boolean(finalRes.audioMuxedWithSource);
    row.vieneuVoiceDubbed = Boolean(finalRes.vieneuVoiceDubbed);
    row.vieneuVoiceLabel = finalRes.vieneuVoiceInfo?.voiceLabel || "";
    row.batchBgmMixed = Boolean(finalRes.batchBgmMixed);
    row.batchBgmTrackName = finalRes.batchBgmTrackName || "";
    if (finalRes.productTitle) row.productTitle = finalRes.productTitle;
    if (finalRes.accountName) row.accountName = finalRes.accountName;

    await flushBatchRowsNow();
    if (!fromBatch) pushToast(`✅ Hoàn tất [${row.streamLabel}]!`, "success");
  } catch (err) {
    if (row._cancelled || !rows.value.some((x) => x.id === row.id)) return;
    const cleanErr = formatCleanClientError(err instanceof Error ? err.message : String(err));
    const elapsedMs = Date.now() - Number(row._runStartedAt || Date.now());
    const canAutoHeal =
      elapsedMs < 75000 &&
      Number(row._autoHealRetries || 0) < 1 &&
      !/chưa có ních muse|hết hạn mức/i.test(cleanErr);

    if (canAutoHeal) {
      row._autoHealRetries = 1;
      row.status = "running";
      row.progressPct = 10;
      row.progressText = "🛠️ Tự sửa lỗi Ních/IP & chạy lại (1/1)...";
      await request("/admin/accounts/auto-repair-all", {
        method: "POST",
        body: { force: false },
        silentError: true,
      });
      await loadAccounts();
      await new Promise((r) => setTimeout(r, 900));
      if (!row._cancelled) shouldAutoRetry = true;
    } else {
      row.status = "error";
      row.error = cleanErr;
      scheduleSaveRows();
      pushToast(`❌ [${row.streamLabel}]: ${cleanErr}`, "error");
    }
  } finally {
    chromeSlotBusyRowIds.delete(row.id);
    activeClientRowIds.delete(row.id);
    if (shouldAutoRetry && !row._cancelled) {
      runSingleRow(row, fromBatch);
    } else {
      pumpBatchQueue();
      if (!fromBatch && activeClientRowIds.size === 0 && !batchRunning.value) {
        scheduleAutoCloseChrome();
      }
    }
  }
}

async function cancelBatchGeneration(specificRows?: BatchRow[]) {
  const targets =
    specificRows && specificRows.length > 0
      ? specificRows
      : rows.value.filter((r) => isRowBusyOrQueued(r));

  if (!targets.length) {
    pushToast("Không có luồng nào đang chạy hoặc chờ để hủy.", "info");
    return;
  }

  const targetIds = new Set(targets.map((r) => r.id));
  activeBatchQueue.value = activeBatchQueue.value.filter((q) => !targetIds.has(q.id));

  for (const r of targets) {
    r._cancelled = true;
    r._isCloning = false;
    activeClientRowIds.delete(r.id);
    chromeSlotBusyRowIds.delete(r.id);
    if (r.status === "running") {
      r.status = r.mediaUrl ? "done" : "idle";
      r.progressPct = r.mediaUrl ? 100 : 0;
      r.progressText = r.mediaUrl ? "Hoàn tất 100%" : "";
    }
  }

  if (activeClientRowIds.size === 0 && activeBatchQueue.value.length === 0) {
    batchRunning.value = false;
  }

  await request("/admin/generate/cancel", {
    method: "POST",
    body: { rowIds: Array.from(targetIds) },
    silentError: true,
  });

  scheduleSaveRows();
  pushToast(`⏹ Đã hủy tạo ${targets.length} luồng Video!`, "info");
}

// ==================== ROW ACTIONS: DUB, MUX, DELETE, DOWNLOAD, PREVIEW ====================
async function muxRowSourceAudio(row: BatchRow) {
  if (!row.filename || !row.cloneSourceVideoFilename) return;
  pushToast(`🎵 Đang ghép nhạc & lời gốc cho ${row.streamLabel}...`, "info");
  const res = await request<{ mediaUrl?: string }>("/admin/video/mux-source-audio", {
    method: "POST",
    body: {
      targetFilename: row.filename,
      sourceFilename: row.cloneSourceVideoFilename,
    },
  });
  if (res.ok && res.data) {
    if (res.data.mediaUrl) row.mediaUrl = res.data.mediaUrl;
    row.audioMuxedWithSource = true;
    scheduleSaveRows();
    pushToast("🎵 Đã ghép thành công nhạc & lời video mẫu gốc!", "success");
  }
}

async function dubRowWithVieneu(row: BatchRow) {
  if (!row.filename) return;
  pushToast(`🎙️ Đang lồng Giọng Clone AI 48kHz cho ${row.streamLabel}...`, "info");
  const res = await request<{ mediaUrl?: string; voiceLabel?: string }>("/admin/vieneu/dub-video", {
    method: "POST",
    body: {
      filename: row.filename,
      ...getSelectedVieneuPayload(),
    },
  });
  if (res.ok && res.data) {
    if (res.data.mediaUrl) row.mediaUrl = res.data.mediaUrl;
    row.vieneuVoiceDubbed = true;
    row.vieneuVoiceLabel = res.data.voiceLabel || "Giọng Clone AI";
    scheduleSaveRows();
    pushToast(`🎙️ Đã lồng giọng [${row.vieneuVoiceLabel}] thành công!`, "success");
  }
}

async function deleteSingleRow(row: BatchRow) {
  if (isRowBusyOrQueued(row)) {
    await cancelBatchGeneration([row]);
  }
  rows.value = rows.value.filter((r) => r.id !== row.id);
  refreshStreamLabels();
  await flushBatchRowsNow();
  if (row.filename) {
    request("/admin/media/delete-batch", {
      method: "POST",
      body: { filenames: [row.filename] },
      silentError: true,
    }).catch(() => {});
  }
}

async function deleteSelectedBatch() {
  const removed = rows.value.filter((r) => r.selected);
  if (!removed.length) {
    pushToast("Vui lòng tích chọn các luồng Video cần xóa hàng loạt!", "error");
    return;
  }
  const busy = removed.filter((r) => isRowBusyOrQueued(r));
  if (busy.length > 0) {
    await cancelBatchGeneration(busy);
  }
  const removedIds = new Set(removed.map((r) => r.id));
  rows.value = rows.value.filter((r) => !removedIds.has(r.id));
  refreshStreamLabels();
  await flushBatchRowsNow();

  const filenames = removed.map((r) => r.filename).filter(Boolean);
  if (filenames.length > 0) {
    request("/admin/media/delete-batch", {
      method: "POST",
      body: { filenames },
      silentError: true,
    }).catch(() => {});
  }
  pushToast(`🗑 Đã xóa hàng loạt ${removed.length} luồng Video đã chọn.`, "success");
}

function toggleSelectAll(checked: boolean) {
  for (const r of rows.value) {
    r.selected = checked;
  }
}

function getRowExportName(row: BatchRow, idx: number): string {
  return buildOrderedVietnameseExportName({
    filename: row.filename,
    orderIndex: idx + 1,
    totalCount: rows.value.length,
    expect: "video",
    sourceView: "batch",
    cloneMode: row.cloneMode || "",
    productTitle: row.productTitle || row.productImages[0]?.name || "",
    prompt: row.prompt || "",
  });
}

async function downloadSelectedBatch() {
  if (!guardRunnableTask()) return;
  const ready = rows.value
    .map((r, idx) => ({ row: r, idx }))
    .filter(({ row }) => row.selected && row.mediaUrl && row.filename);

  if (!ready.length) {
    pushToast("Chưa có dòng nào được chọn có sẵn file Video hoàn tất!", "error");
    return;
  }

  const picked = await window.megaToolApi.chooseDownloadFolder();
  if (picked.canceled || !picked.folderPath) return;

  const res = await window.megaToolApi.exportMediaFiles({
    files: ready.map(({ row, idx }) => ({
      filename: row.filename,
      exportName: getRowExportName(row, idx),
    })),
    targetDir: picked.folderPath,
  });

  if (res.ok) {
    pushToast(`✅ Đã xuất ${res.copied || 0} video theo đúng thứ tự vào: ${picked.folderPath}`, "success");
  } else {
    pushToast(res.error || "Xuất video thất bại.", "error");
  }
}

async function openMediaFolder() {
  await window.megaToolApi.openMediaFolder("");
}

function openRowMediaPreview(row: BatchRow, idx: number) {
  mediaPreview.open = true;
  mediaPreview.src = mediaUrl(row.mediaUrl);
  mediaPreview.isVideo = true;
  mediaPreview.downloadName = getRowExportName(row, idx);
  mediaPreview.title = mediaPreview.downloadName;
}

function openVideoPreview(src: string, title = "Xem trước Video") {
  mediaPreview.open = true;
  mediaPreview.src = src;
  mediaPreview.isVideo = true;
  mediaPreview.title = title;
  mediaPreview.downloadName = "video.mp4";
}

function openImagePreview(src: string, title = "Xem trước Ảnh") {
  mediaPreview.open = true;
  mediaPreview.src = src;
  mediaPreview.isVideo = false;
  mediaPreview.title = title;
  mediaPreview.downloadName = title || "image.png";
}

function showRowError(row: BatchRow) {
  pushToast(`❌ [${row.streamLabel}]: ${row.error || "Lỗi không xác định"}`, "error");
}

// ==================== LIFECYCLE ====================
function handleBeforeUnload() {
  if (rowsHydrated.value) {
    window.megaToolApi.flushStateBeforeClose({
      batchRows: buildSlimBatchRowsForDisk(rows.value),
    });
  }
}

async function syncFromCrossTabHandoff() {
  // Sync shared preferences & inputs updated from LinksView / ChatView / VieneuView
  const lsCloneUrls = localStorage.getItem("mtm_clone_urls_text");
  if (lsCloneUrls !== null && lsCloneUrls !== cloneUrlsText.value) {
    cloneUrlsText.value = lsCloneUrls;
  }
  const lsMode = localStorage.getItem("mtm_prompt_panel_mode") as "lines" | "fixed" | "clone" | null;
  if (lsMode && (lsMode === "lines" || lsMode === "fixed" || lsMode === "clone")) {
    promptMode.value = lsMode;
  }
  const lsHideDrawer = localStorage.getItem("mtm_hide_bulk_setup_drawer");
  if (lsHideDrawer !== null) {
    setupDrawerHidden.value = lsHideDrawer === "1";
  }
  const lsBulkLines = localStorage.getItem("mtm_bulk_lines_text");
  if (lsBulkLines !== null && lsBulkLines !== bulkLinesText.value) {
    bulkLinesText.value = lsBulkLines;
  }
  const lsFixed = localStorage.getItem("mtm_fixed_video_prompt");
  if (lsFixed !== null && lsFixed !== fixedPromptText.value) {
    fixedPromptText.value = lsFixed;
  }
  const lsAutoVieneu = localStorage.getItem("mtm_batch_auto_vieneu");
  if (lsAutoVieneu !== null) {
    vieneuPrefs.autoCloneAffVoice = lsAutoVieneu === "1";
  }
  const lsVieneuVoice = localStorage.getItem("mtm_batch_vieneu_voice");
  if (lsVieneuVoice !== null) {
    vieneuPrefs.selectedVoiceKey = lsVieneuVoice;
  }
  const lsVoiceSpeed = localStorage.getItem("mtm_batch_voice_speed");
  if (lsVoiceSpeed !== null) {
    vieneuPrefs.voiceSpeed = String(normalizeVoiceSpeed(lsVoiceSpeed));
  }

  const shouldAutoClone = localStorage.getItem("mtm_clone_autorun_pending") === "1";
  const shouldAutoBatch = localStorage.getItem("mtm_batch_autorun_pending") === "1";
  const rowsDirty = localStorage.getItem("mtm_batch_rows_dirty") === "1";

  if (shouldAutoClone) localStorage.removeItem("mtm_clone_autorun_pending");
  if (shouldAutoBatch) localStorage.removeItem("mtm_batch_autorun_pending");
  if (rowsDirty) localStorage.removeItem("mtm_batch_rows_dirty");

  if ((rowsDirty || shouldAutoBatch) && activeClientRowIds.size === 0 && !batchRunning.value) {
    await loadBatchRows();
  }

  if (shouldAutoClone && cloneUrlsText.value.trim()) {
    await runCloneVideos(true);
  } else if (shouldAutoBatch) {
    await runSelectedBatch();
  }
}

onMounted(async () => {
  window.addEventListener("beforeunload", handleBeforeUnload);
  clockInterval = setInterval(() => {
    if (activeClientRowIds.size > 0 || isCloningVideo.value) {
      tickClock.value = Date.now();
    }
  }, 1000);

  await Promise.all([
    loadAccounts(),
    loadVieneuAndBgm(),
    loadMuseApiStatus(),
    loadBatchRows(),
  ]);
  await syncFromCrossTabHandoff();
});

onActivated(() => {
  syncFromCrossTabHandoff().catch(() => {});
});

onBeforeUnmount(() => {
  window.removeEventListener("beforeunload", handleBeforeUnload);
  if (clockInterval) clearInterval(clockInterval);
  if (saveTimer) clearTimeout(saveTimer);
  if (autoCloseChromeTimer) clearTimeout(autoCloseChromeTimer);
  if (quickPreviewAudio) {
    quickPreviewAudio.pause();
    quickPreviewAudio = null;
  }
});
</script>
