<template>
  <div class="cs-view-root">
    <!-- ==================== STUDIO TOPBAR (2 ROWS) ==================== -->
    <div class="studio-topbar">
      <div class="studio-topbar-main">
        <div class="topbar-left">
          <div class="view-title">
            <span>🎬</span>
            <span>Video Đồng Nhất — Phim &amp; YouTube</span>
            <span class="cs-title-new-badge">✨ MỚI</span>
          </div>
          <div class="stat-pills">
            <span class="stat-pill">Tổng ô: <strong>{{ stats.total }}</strong></span>
            <span class="stat-pill accent">Đã chọn: <strong>{{ stats.selected }}</strong></span>
            <span class="stat-pill">Đang tạo: <strong>{{ stats.running }}</strong></span>
            <span class="stat-pill">Hoàn thành: <strong>{{ stats.done }}</strong></span>
          </div>
        </div>

        <div class="topbar-action-cluster primary-cluster">
          <label
            class="cs-thread-quick-pill"
            title="Chọn số luồng chạy song song cùng lúc cho các Ô Video Đồng Nhất (1–16 luồng)"
          >
            <span>⚡ Luồng chạy:</span>
            <select
              v-model.number="studio.settings.maxConcurrency"
              class="cs-thread-quick-select"
              @change="applyConcurrencyChange(studio.settings.maxConcurrency)"
            >
              <option v-for="n in 16" :key="n" :value="n">{{ n }} luồng</option>
            </select>
          </label>
          <button
            class="btn btn-primary btn-sm btn-glow-run"
            type="button"
            title="Chỉ chạy tạo các Ô đang được tích chọn ☑ theo đúng số luồng đã chọn"
            @click="runSelectedCards"
          >
            ▶️ Tạo Ô Đã Chọn
          </button>
          <button
            class="btn btn-soft btn-sm"
            type="button"
            title="Chạy tạo đồng loạt toàn bộ các Ô Video Đồng Nhất theo đúng số luồng đã chọn"
            @click="runAllCards"
          >
            🚀 Tạo Tất Cả
          </button>
          <button
            class="btn btn-warn btn-sm"
            type="button"
            title="Hủy tạo các Ô đang chạy hoặc đang xếp hàng chờ"
            @click="cancelConsistentCards()"
          >
            ⏹ Hủy Tạo
          </button>
          <button
            class="btn btn-warn btn-sm"
            type="button"
            :disabled="mergingFilm"
            title="Ghép nối toàn bộ các Ô đã hoàn thành theo thứ tự #1 ➔ #N thành 1 bộ Phim / Video YouTube dài hoàn chỉnh"
            @click="mergeConsistentFilm"
          >
            {{ mergingFilm ? mergingFilmLabel : "🎞️ Ghép Phim Dài" }}
          </button>
          <button
            class="btn btn-soft btn-sm"
            type="button"
            title="Tải toàn bộ các Ô Video đã hoàn thành về máy theo đúng thứ tự Ô 01 ➔ Ô N và tên Tiếng Việt"
            @click="downloadAllConsistentCards"
          >
            ⬇ Tải các Ô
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
            title="Xóa hàng loạt các Ô đang được tích chọn"
            @click="deleteSelectedCards"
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
            title="Thu gọn hoặc mở bảng Thiết lập Thông số & Nhân vật đồng nhất"
            @click="setupCardVisible = !setupCardVisible"
          >
            ⚙ Thiết lập
          </button>
          <button
            class="btn btn-soft btn-sm cs-ai-toggle-btn"
            :class="{ active: aiDrawerOpen }"
            type="button"
            title="Mở / Đóng Chatbot Đạo Diễn viết Prompt & Skill Clone Video từ Link"
            @click="aiDrawerOpen = !aiDrawerOpen"
          >
            🤖 Chatbot &amp; Clone Link
          </button>
          <button
            class="btn btn-primary btn-sm cs-story-toggle-btn"
            :class="{ active: storyStudioOpen }"
            type="button"
            style="font-weight: 800; background: linear-gradient(135deg, #0ea5e9 0%, #059669 100%); border: none"
            title="Mở Bộ Skill Story Studio: Kể Chuyện Lịch Sử & Nhân Vật · Mở Đầu 3s Vàng · 3 Hệ Mỹ Thuật · Khớp Thoại–Cảnh & Xuất SRT/Timeline"
            @click="storyStudioOpen = !storyStudioOpen"
          >
            🎬 Story Studio (Kể Chuyện)
          </button>
          <button
            class="btn btn-primary btn-sm"
            type="button"
            style="font-weight: 800"
            title="Mở Kho 126 Prompt Mẫu Muse & Skill Đạo Diễn 6 Tầng để nạp vào các Ô Video Đồng Nhất"
            @click="promptLibModalOpen = true"
          >
            📚 Kho 126 Prompt Mẫu
          </button>
          <button
            class="btn btn-soft btn-sm"
            type="button"
            title="Nhập hoặc sửa kịch bản chuẩn [CHARACTERS Description] ... [END CHARACTERS Description] + SCENE 1..N"
            @click="openBulkPromptModal('')"
          >
            📥 Nhập Prompt
          </button>
          <button
            class="btn btn-soft btn-sm"
            type="button"
            title="Upload file .TXT từ máy tính để tự động tách kịch bản SCENE 1..N vào các Ô Video Đồng Nhất"
            @click="promptTxtInputRef?.click()"
          >
            📄 Upload .TXT Prompt
          </button>
          <button
            class="btn btn-soft btn-sm"
            type="button"
            title="Copy trọn bộ Prompt chuẩn [CHARACTERS Description] ... [END CHARACTERS Description] + SCENE 1..N của các Ô hiện tại"
            @click="copyFullStructuredPrompt"
          >
            📋 Copy Prompt Chuẩn
          </button>
          <button
            class="btn btn-soft btn-sm"
            type="button"
            title="Thêm 1 Ô Video Đồng Nhất mới"
            @click="addConsistentCard"
          >
            ➕ Thêm Ô
          </button>
          <button
            class="btn btn-soft btn-sm"
            type="button"
            title="Mở đủ 15 Ô Video Đồng Nhất (Lưới 5×3)"
            @click="ensureCardCount(15, 5)"
          >
            ▦ 15 Ô
          </button>
          <button
            class="btn btn-soft btn-sm"
            type="button"
            title="Mở đủ 24 Ô Video Đồng Nhất (Lưới 6×4)"
            @click="ensureCardCount(24, 6)"
          >
            ▦ 24 Ô
          </button>
          <button
            class="btn btn-soft btn-sm"
            type="button"
            title="Mở đủ 30 Ô Video Đồng Nhất cho tập YouTube dài"
            @click="ensureCardCount(30, 6)"
          >
            ▦ 30 Ô
          </button>
        </div>

        <div class="topbar-action-cluster">
          <div
            v-if="museApiStatus.enabled && (museApiStatus.keyCount || 0) > 0"
            class="muse-api-live-quota-pill"
            title="Dung lượng còn lại của API Muse đang chạy Video Đồng Nhất"
          >
            <button
              type="button"
              class="muse-api-quota-main-btn"
              @click="navigateToView('api')"
            >
              <span class="muse-api-quota-icon">🔑</span>
              <span class="muse-api-quota-body">
                <span class="muse-api-quota-line">
                  <strong>API Muse:</strong>
                  <span>{{ museApiQuotaText }}</span>
                </span>
                <span class="muse-api-quota-mini-track">
                  <span
                    class="muse-api-quota-mini-fill"
                    :class="`level-${museApiStatus.quotaSummary?.level || 'ok'}`"
                    :style="{ width: `${museApiQuotaPct}%` }"
                  />
                </span>
              </span>
            </button>
            <button
              type="button"
              class="btn btn-soft btn-xs muse-api-quota-check-btn"
              :disabled="checkingMuseQuota"
              title="Kiểm tra ngay dung lượng còn lại của API Muse"
              @click="checkMuseApiQuota"
            >
              {{ checkingMuseQuota ? "⏳" : "🔍 Check" }}
            </button>
          </div>
          <button
            class="btn btn-sm"
            type="button"
            title="Làm mới danh sách các Ô"
            @click="clearAllConsistentCards"
          >
            🧹 Làm mới danh sách Ô
          </button>
        </div>
      </div>
    </div>

    <!-- ==================== ALWAYS-VISIBLE QUICK BAR ==================== -->
    <div class="cs-always-bar">
      <!-- Row 1: Selection, Filters, Scene Duration, Grid Columns -->
      <div class="cs-always-row">
        <div class="cs-always-group">
          <label
            style="display: inline-flex; align-items: center; gap: 5px; font-size: 11.5px; font-weight: 800; cursor: pointer"
            title="Tích chọn hoặc bỏ chọn tất cả các Ô Video Đồng Nhất"
          >
            <input
              type="checkbox"
              class="cs-card-select-chk"
              :checked="allSelected"
              @change="toggleSelectAll(($event.target as HTMLInputElement).checked)"
            />
            <span>Chọn tất cả</span>
          </label>
          <button
            type="button"
            class="btn btn-soft btn-sm"
            style="padding: 2px 7px; font-size: 10.8px"
            title="Chỉ tích chọn những Ô chưa tạo xong hoặc báo lỗi"
            @click="selectPendingCards"
          >
            ☑ Ô chưa xong
          </button>
          <button
            type="button"
            class="btn btn-sm"
            style="padding: 2px 7px; font-size: 10.8px"
            title="Bỏ tích chọn tất cả các Ô"
            @click="unselectAllCards"
          >
            ☐ Bỏ chọn
          </button>

          <div class="cs-filter-pills">
            <button
              v-for="f in FILTER_OPTIONS"
              :key="f.value"
              type="button"
              class="cs-pill-btn"
              :class="{ active: studio.settings.filterStatus === f.value }"
              @click="setFilterStatus(f.value)"
            >
              {{ f.label }}
            </button>
          </div>
        </div>

        <div class="cs-always-group">
          <span class="cs-section-mini-label">⏱️ Phân cảnh:</span>
          <div class="cs-col-pills">
            <button
              v-for="d in QUICK_DURATIONS"
              :key="d.value"
              type="button"
              class="cs-pill-btn"
              :class="{ active: studio.settings.duration === d.value }"
              @click="applySceneDuration(d.value, true)"
            >
              {{ d.label }}
            </button>
          </div>

          <span class="cs-section-mini-label" style="margin-left: 6px">▦ Bố cục:</span>
          <div class="cs-col-pills">
            <button
              v-for="col in COLUMN_OPTIONS"
              :key="col.value"
              type="button"
              class="cs-pill-btn"
              :class="{ active: studio.settings.columns === col.value }"
              :title="col.title"
              @click="setGridColumns(col.value)"
            >
              {{ col.label }}
            </button>
          </div>
        </div>
      </div>

      <!-- Row 2: Character Identity Lock, Continuity Seam Lock & Voice Sync -->
      <div class="cs-voice-clone-strip">
        <label
          class="cs-voice-clone-toggle"
          title="Khi bật: Khóa cứng nhận diện theo từng Nhân vật (khuôn mặt, kiểu tóc, ngoại hình, trang phục, tính cách & giọng nói riêng) đồng bộ 100%"
        >
          <input
            type="checkbox"
            v-model="studio.settings.characterLockEnabled"
            @change="onCharacterLockToggle"
          />
          <span>🔒 Khóa Nhận Diện Từng NV:</span>
        </label>
        <button
          type="button"
          class="btn btn-primary btn-sm"
          style="padding: 3px 9px; font-size: 11px; font-weight: 800"
          @click="masterCharInputRef?.click()"
        >
          👥 +Ảnh NV Khóa
        </button>

        <label
          class="cs-voice-clone-toggle"
          style="margin-left: 5px"
          title="Khóa mạch nối liền mạch cho phim dài: Cảnh cuối phân cảnh trước = Mở đầu phân cảnh sau"
        >
          <input
            type="checkbox"
            v-model="studio.settings.continuityLockEnabled"
            @change="onContinuityLockToggle"
          />
          <span>🔗 Khóa Mạch Nối (Cuối trước = Đầu sau):</span>
        </label>
        <select
          v-model="studio.settings.continuityMode"
          class="cs-voice-clone-select"
          style="min-width: 192px; max-width: 245px"
          @change="onContinuityModeChange"
        >
          <option value="smart_hybrid">⚡ Đa luồng + Khóa mạch nối Cuối=Đầu</option>
          <option value="strict_frame_chain">⛓️ Khóa Frame cuối thật 100% (Nối tuần tự)</option>
        </select>

        <label
          class="cs-voice-clone-toggle"
          style="margin-left: 5px"
          title="Khi bật: Tự động khóa đúng Giọng nói đã gán theo từng Nhân vật xuyên suốt các phân cảnh"
        >
          <input
            type="checkbox"
            v-model="studio.settings.voiceLockEnabled"
            @change="onVoiceLockToggle"
          />
          <span>🎙️ Giọng Mặc Định:</span>
        </label>
        <select
          v-model="studio.settings.voice"
          class="cs-voice-clone-select"
          style="min-width: 185px"
          @change="applyCharacterVoice(studio.settings.voice, true)"
        >
          <option v-for="vo in CS_QUICK_VOICE_OPTIONS" :key="vo.value" :value="vo.value">
            {{ vo.label }}
          </option>
        </select>
        <input
          v-model="studio.settings.characterVoiceNote"
          type="text"
          style="flex: 1; min-width: 155px; height: 28px; font-size: 11.4px"
          placeholder="Ghi chú chất giọng (VD: ấm áp, điềm tĩnh, nhịp đều)..."
          @input="scheduleSaveState"
        />
        <span class="cs-status-pill" :class="syncLockBadgeClass" style="flex-shrink: 0">
          {{ syncLockBadgeText }}
        </span>
      </div>

      <!-- Row 3: Inline Voice Clone AI (48kHz) -->
      <div class="cs-voice-clone-strip">
        <label
          class="cs-voice-clone-toggle"
          title="Khi bật: Mỗi Ô Video Đồng Nhất tạo xong sẽ tự động lồng Giọng Clone AI 48kHz khớp lời kịch bản kèm nhạc nền!"
        >
          <input
            type="checkbox"
            v-model="studio.settings.autoCloneVoice"
            @change="onAutoCloneVoiceChange"
          />
          <span>🎙️ Clone Giọng Nói AI (48kHz):</span>
        </label>
        <select
          v-model="selectedVieneuVoiceKey"
          class="cs-voice-clone-select"
          @change="onVieneuVoiceChange"
        >
          <option v-for="opt in vieneuVoiceOptions" :key="opt.value" :value="opt.value">
            {{ opt.label }}
          </option>
        </select>
        <div class="row" style="gap: 4px; flex-shrink: 0">
          <span style="font-size: 11px; font-weight: 800; white-space: nowrap">⚡ Tốc độ:</span>
          <select
            v-model="selectedVoiceSpeed"
            class="cs-voice-clone-select"
            style="width: 146px; min-width: 138px"
            @change="onVoiceSpeedChange"
          >
            <option v-for="sp in VOICE_SPEED_OPTIONS" :key="sp.value" :value="sp.value">
              {{ sp.label }}
            </option>
          </select>
        </div>
        <label
          style="display: inline-flex; align-items: center; gap: 4px; font-size: 11.2px; font-weight: 700; cursor: pointer"
          title="Giữ nhạc nền phim hòa quyện tự nhiên dưới giọng Clone AI"
        >
          <input type="checkbox" v-model="studio.settings.keepBgm" @change="scheduleSaveState" />
          <span>🎵 Nhạc nền</span>
        </label>
        <button
          type="button"
          class="btn btn-soft btn-sm"
          style="padding: 3px 8px; font-size: 11px"
          :disabled="previewingVoice"
          @click="previewCloneVoice"
        >
          {{ previewingVoice ? "⏳ Đang đọc..." : "🔊 Nghe thử" }}
        </button>
        <button
          type="button"
          class="btn btn-primary btn-sm"
          style="padding: 3px 9px; font-size: 11px; font-weight: 800"
          :disabled="dubbingAllDone"
          @click="dubAllDoneCards"
        >
          {{ dubbingAllDone ? dubbingAllLabel : "🎙️ Lồng Giọng Ô Đã Xong" }}
        </button>
        <button
          type="button"
          class="btn btn-soft btn-sm"
          style="padding: 3px 8px; font-size: 11px"
          @click="navigateToView('vieneu')"
        >
          ➕ Kho Giọng / Clone Mới
        </button>
        <audio ref="previewAudioRef" style="display: none" />
        <span
          class="cs-status-pill"
          :class="vieneuStatus.ready ? 'ready' : 'warn'"
          style="margin-left: auto"
        >
          {{ vieneuStatus.ready ? "🟢 48kHz Sẵn sàng" : vieneuStatus.statusText || "🟡 Đang kiểm tra 48kHz" }}
        </span>
      </div>

      <!-- Row 4: Per-Run Date Folder & CapCut Subtitles -->
      <div class="cs-subtitle-folder-strip">
        <div class="cs-run-folder-group">
          <span class="cs-run-folder-label">📁 Folder đợt chạy (Theo ngày):</span>
          <input
            v-model="studio.settings.runFolderName"
            type="text"
            class="cs-run-folder-input"
            placeholder="Tên folder riêng đợt này (Trống = tự đặt theo Ngày & Giờ)..."
            @input="scheduleSaveState"
          />
        </div>

        <div class="cs-subtitle-group">
          <label class="cs-voice-clone-toggle">
            <input
              type="checkbox"
              v-model="studio.settings.enableSubtitles"
              @change="scheduleSaveState"
            />
            <span>📝 Phụ đề CapCut (Từ Voice):</span>
          </label>
          <select
            v-model="studio.settings.subtitleFont"
            class="cs-voice-clone-select"
            style="min-width: 190px"
            @change="scheduleSaveState"
          >
            <option v-for="f in SUBTITLE_FONT_OPTIONS" :key="f.value" :value="f.value">
              {{ f.label }}
            </option>
          </select>
          <select
            v-model="studio.settings.subtitleStyle"
            class="cs-voice-clone-select"
            style="min-width: 175px"
            @change="scheduleSaveState"
          >
            <option v-for="s in SUBTITLE_STYLE_OPTIONS" :key="s.value" :value="s.value">
              {{ s.label }}
            </option>
          </select>
        </div>
      </div>
    </div>

    <!-- ==================== COLLAPSIBLE SETUP & MASTER CAST PANEL ==================== -->
    <div v-if="setupCardVisible" class="card cs-control-card">
      <div class="cs-setup-clean-grid">
        <div class="cs-specs-grid">
          <div>
            <label class="field-label">📐 Tỉ lệ khung</label>
            <select v-model="studio.settings.aspectRatio" @change="onGlobalSpecChange('aspectRatio')">
              <option value="16:9">16:9 (YouTube / Phim)</option>
              <option value="9:16">9:16 (Shorts / TikTok)</option>
              <option value="1:1">1:1 (Vuông)</option>
              <option value="4:3">4:3 (Cổ điển)</option>
            </select>
          </div>
          <div>
            <label class="field-label">⏱️ Phân cảnh / Ô (5s · 10s)</label>
            <select
              v-model="studio.settings.duration"
              @change="applySceneDuration(studio.settings.duration, true)"
            >
              <option v-for="d in CS_DURATION_OPTIONS" :key="d.value" :value="d.value">
                {{ d.label }}
              </option>
            </select>
          </div>
          <div>
            <label class="field-label">💎 Chất lượng</label>
            <select v-model="studio.settings.quality" @change="onGlobalSpecChange('quality')">
              <option value="1K">1080P (Full HD)</option>
              <option value="2K">2K (QHD Điện ảnh)</option>
              <option value="4K">4K (Ultra HD)</option>
            </select>
          </div>
          <div>
            <label class="field-label">🎨 Phong cách khóa</label>
            <select v-model="studio.settings.stylePreset" @change="scheduleSaveState">
              <option v-for="st in CS_STYLE_PRESET_OPTIONS" :key="st.value" :value="st.value">
                {{ st.label }}
              </option>
            </select>
          </div>
          <div>
            <label class="field-label">🎙️ Giọng Nói Nhân Vật</label>
            <select
              v-model="studio.settings.voice"
              @change="applyCharacterVoice(studio.settings.voice, true)"
            >
              <option v-for="vo in CS_QUICK_VOICE_OPTIONS" :key="vo.value" :value="vo.value">
                {{ vo.label }}
              </option>
            </select>
          </div>
          <div>
            <label class="field-label">⚡ Số luồng</label>
            <select
              v-model.number="studio.settings.maxConcurrency"
              @change="applyConcurrencyChange(studio.settings.maxConcurrency)"
            >
              <option v-for="n in 16" :key="n" :value="n">{{ n }} luồng</option>
            </select>
          </div>
          <div>
            <label class="field-label">♙ Ních xử lý</label>
            <select v-model="selectedAccountId">
              <option value="">🔄 Xoay vòng LIVE</option>
              <option v-for="acc in accounts" :key="acc.id" :value="acc.id">
                {{ acc.name || acc.email || acc.id }}
              </option>
            </select>
          </div>
        </div>

        <!-- Master Cast Bar with Drag & Drop -->
        <div
          class="cs-master-cast-bar"
          :class="{ 'drag-over': masterDragOver }"
          title="Kéo thả hoặc chọn nhiều ảnh Nhân vật & Bối cảnh tham chiếu để khóa nhận diện từng nhân vật"
          @dragover.prevent="masterDragOver = true"
          @dragleave="masterDragOver = false"
          @drop.prevent="onMasterDrop"
        >
          <div class="row" style="gap: 5px; flex-shrink: 0; flex-wrap: wrap">
            <button
              type="button"
              class="btn btn-primary btn-sm"
              @click="masterCharInputRef?.click()"
            >
              👥 +Ảnh NV Tham Chiếu
            </button>
            <button
              type="button"
              class="btn btn-soft btn-sm"
              @click="addEmptyCharacterProfile"
            >
              ➕ Hồ Sơ NV
            </button>
            <button
              type="button"
              class="btn btn-soft btn-sm"
              @click="masterBgInputRef?.click()"
            >
              🏞️ +Ảnh Bối Cảnh
            </button>
          </div>
          <span
            class="badge badge-success"
            style="font-family: Consolas, monospace; font-size: 10.5px; flex-shrink: 0"
          >
            [CHARACTERS Description]
          </span>
          <input
            v-model="studio.settings.characterBible"
            type="text"
            style="flex: 1; min-width: 210px; height: 29px; font-size: 11.8px"
            placeholder="Khóa nhận diện toàn đoàn phim: ngoại hình, trang phục, tính cách & giọng nói từng nhân vật xuyên suốt các SCENE..."
            @input="scheduleSaveState"
          />
          <span
            class="badge"
            style="font-family: Consolas, monospace; font-size: 10px; flex-shrink: 0"
          >
            [END CHARACTERS Description]
          </span>
          <button
            type="button"
            class="btn btn-soft btn-sm"
            @click="compileBibleFromProfiles"
          >
            🪄 Gộp Hồ Sơ NV
          </button>
          <button
            type="button"
            class="btn btn-soft btn-sm"
            @click="syncMasterToAllCards"
          >
            🔄 Đồng bộ xuống các Ô
          </button>
        </div>

        <!-- Per-Character Identity Lock Registry + Named Backgrounds -->
        <div class="cs-identity-registry-wrap">
          <div
            v-if="studio.masterAssets.characters.length > 0"
            class="cs-char-profiles-rack"
          >
            <div
              v-for="(ch, idx) in studio.masterAssets.characters"
              :key="ch.id"
              class="cs-char-profile-card"
            >
              <div class="cs-char-avatar-box">
                <span class="cs-char-code-badge">🔒 {{ ch.code }}</span>
                <img
                  v-if="ch.dataUrl"
                  :src="ch.dataUrl"
                  alt=""
                  @click="
                    openPreview(
                      ch.dataUrl,
                      false,
                      `${ch.code} · ${ch.charName} (${ch.personality || 'Ảnh khóa nhận diện'})`
                    )
                  "
                />
                <button
                  v-else
                  type="button"
                  class="cs-char-avatar-empty"
                  @click="triggerReplaceCharPhoto(idx)"
                >
                  📷<br />+Ảnh NV
                </button>
                <button
                  type="button"
                  class="cs-char-photo-swap-btn"
                  @click="triggerReplaceCharPhoto(idx)"
                >
                  {{ ch.dataUrl ? "📷 Đổi" : "📷 Gắn" }}
                </button>
                <button
                  type="button"
                  class="cs-thumb-remove"
                  :title="`Xóa hồ sơ nhân vật ${ch.code}`"
                  @click="removeMasterAsset('char', idx)"
                >
                  ×
                </button>
              </div>
              <div class="cs-char-profile-fields">
                <div class="cs-char-profile-row">
                  <input
                    v-model="ch.charName"
                    type="text"
                    class="cs-char-mini-input"
                    style="flex: 0.95; font-weight: 800"
                    :placeholder="`Tên ${ch.code} (VD: Minh, Linh...)`"
                    @input="scheduleSaveState"
                  />
                  <select
                    v-model="ch.voice"
                    class="cs-char-mini-select"
                    style="flex: 1.05"
                    @change="onMasterCharVoiceChange(ch)"
                  >
                    <option
                      v-for="vo in consistentVoiceOptions"
                      :key="vo.value"
                      :value="vo.value"
                    >
                      {{ vo.fullLabel }}
                    </option>
                  </select>
                </div>
                <div class="cs-char-profile-row">
                  <input
                    v-model="ch.personality"
                    type="text"
                    class="cs-char-mini-input"
                    style="flex: 1.35"
                    placeholder="Tính cách, thần thái, ngoại hình & trang phục khóa nhận diện..."
                    @input="scheduleSaveState"
                  />
                  <input
                    v-model="ch.voiceNote"
                    type="text"
                    class="cs-char-mini-input"
                    style="flex: 0.75"
                    placeholder="Chất giọng (ấm, đều...)"
                    @input="scheduleSaveState"
                  />
                </div>
              </div>
            </div>
          </div>

          <div class="cs-cast-thumbs-strip">
            <div
              v-for="(bg, idx) in studio.masterAssets.backgrounds"
              :key="bg.id"
              class="cs-bg-profile-chip"
            >
              <img
                v-if="bg.dataUrl"
                :src="bg.dataUrl"
                alt=""
                @click="openPreview(bg.dataUrl, false, `${bg.code} · ${bg.bgName}`)"
              />
              <span class="cs-bg-code-tag">🏞️ {{ bg.code }}</span>
              <input
                v-model="bg.bgName"
                type="text"
                class="cs-char-mini-input"
                style="width: 138px; font-weight: 700"
                :placeholder="`Tên bối cảnh ${bg.code}...`"
                @input="scheduleSaveState"
              />
              <button
                type="button"
                class="cs-thumb-remove"
                style="position: static; margin-left: 2px"
                :title="`Gỡ bối cảnh ${bg.code}`"
                @click="removeMasterAsset('bg', idx)"
              >
                ×
              </button>
            </div>
            <span
              v-if="
                studio.masterAssets.backgrounds.length === 0 &&
                studio.masterAssets.characters.length === 0
              "
              style="font-size: 11.2px; color: var(--text-muted)"
            >
              💡 Tải <strong>👥 +Ảnh NV Tham Chiếu</strong> (hoặc bấm <strong>➕ Hồ Sơ NV</strong>) để khóa nhận diện riêng từng Nhân vật (Tên · Tính cách · Giọng nói) và <strong>🏞️ +Ảnh Bối Cảnh</strong> để chọn trực tiếp trong từng phân cảnh!
            </span>
          </div>
        </div>
      </div>

      <!-- Hidden File Inputs -->
      <input
        ref="masterCharInputRef"
        type="file"
        accept="image/*"
        multiple
        style="display: none"
        @change="onMasterCharFilesSelected"
      />
      <input
        ref="replaceCharPhotoInputRef"
        type="file"
        accept="image/*"
        style="display: none"
        @change="onReplaceCharPhotoSelected"
      />
      <input
        ref="masterBgInputRef"
        type="file"
        accept="image/*"
        multiple
        style="display: none"
        @change="onMasterBgFilesSelected"
      />
      <input
        ref="cardSingleImgInputRef"
        type="file"
        accept="image/*"
        multiple
        style="display: none"
        @change="onCardExtraImgsSelected"
      />
      <input
        ref="promptTxtInputRef"
        type="file"
        accept=".txt,text/plain"
        style="display: none"
        @change="onTopPromptTxtSelected"
      />
    </div>

    <!-- ==================== STORY STUDIO SKILL SUITE ==================== -->
    <ConsistentStoryStudioPanel
      :open="storyStudioOpen"
      :settings="studio.settings"
      :master-characters="studio.masterAssets.characters"
      :master-backgrounds="studio.masterAssets.backgrounds"
      :cards="studio.cards"
      :voice-speed="Number(selectedVoiceSpeed) || 1.0"
      :compiled-bible="compiledBibleText"
      @close="storyStudioOpen = false"
      @update-style-preset="onStoryUpdateStylePreset"
      @apply-hook-dialogue="onStoryApplyHookDialogue"
      @apply-cards="onApplyExternalCards"
      @apply-pacing-balance="onStoryApplyPacingBalance"
    />

    <!-- ==================== 2-COLUMN AI DRAWER ==================== -->
    <ConsistentAiDrawer
      :open="aiDrawerOpen"
      :settings="studio.settings"
      :master-characters="studio.masterAssets.characters"
      :master-backgrounds="studio.masterAssets.backgrounds"
      :chat-history="studio.chatHistory"
      :compiled-bible="compiledBibleText"
      @update-skill-mode="onUpdateSkillMode"
      @open-format-sample="openFormatSampleModal"
      @clear-chat="clearChatHistory"
      @append-chat="appendChatMessage"
      @update-character-bible="onUpdateCharacterBible"
      @apply-cards="onApplyExternalCards"
    />

    <!-- ==================== MERGED FULL FILM BANNER ==================== -->
    <div
      v-if="studio.lastMergedFilm && studio.lastMergedFilm.mediaUrl && !mergedBannerHidden"
      class="cs-merged-banner"
    >
      <video
        :src="mediaUrl(studio.lastMergedFilm.mediaUrl)"
        controls
        preload="metadata"
        playsinline
      />
      <div style="flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 5px">
        <div style="font-size: 13.5px; font-weight: 800; color: var(--accent)">
          🎞️ {{ studio.lastMergedFilm.title || "Phim Video Đồng Nhất" }} ({{
            studio.lastMergedFilm.mergedCount || 2
          }}
          Ô đã nối liền mạch)
        </div>
        <div style="font-size: 12px; color: var(--text-muted)">
          File: {{ studio.lastMergedFilm.filename || "film.mp4"
          }}{{
            studio.lastMergedFilm.size
              ? ` · ${(studio.lastMergedFilm.size / (1024 * 1024)).toFixed(2)} MB`
              : ""
          }}
          — Sẵn sàng đăng YouTube / Phim dài!
        </div>
        <div class="row" style="gap: 8px; flex-wrap: wrap; margin-top: 2px">
          <a
            class="btn btn-primary btn-sm"
            :href="mediaUrl(studio.lastMergedFilm.mediaUrl)"
            :download="
              studio.lastMergedFilm.filename ||
              `00 - Phim Đồng Nhất Hoàn Chỉnh (${studio.lastMergedFilm.mergedCount || 2} Cảnh).mp4`
            "
          >
            ⬇ Tải Phim Dài (.MP4)
          </a>
          <button
            type="button"
            class="btn btn-soft btn-sm"
            @click="
              openPreview(
                mediaUrl(studio.lastMergedFilm.mediaUrl),
                true,
                studio.lastMergedFilm.title || studio.lastMergedFilm.filename || 'Phim Đồng Nhất'
              )
            "
          >
            🔍 Phóng to toàn màn hình
          </button>
          <button type="button" class="btn btn-sm" @click="mergedBannerHidden = true">
            Ẩn khung
          </button>
        </div>
      </div>
    </div>

    <!-- ==================== MULTI-CARD STORYBOARD GRID ==================== -->
    <div
      class="cs-cards-grid"
      :data-cols="studio.settings.columns"
      :style="{ '--cs-cols': studio.settings.columns }"
    >
      <div
        v-if="visibleCards.length === 0"
        class="card"
        style="grid-column: 1 / -1; padding: 36px 18px; text-align: center"
      >
        <div style="font-size: 30px; margin-bottom: 6px">🎬</div>
        <div style="font-weight: 800; font-size: 14px; margin-bottom: 4px">
          {{
            studio.cards.length === 0
              ? "Chưa có Ô Video Đồng Nhất nào"
              : "Không có Ô Video nào khớp bộ lọc đang chọn"
          }}
        </div>
        <div style="font-size: 12.2px; color: var(--text-muted)">
          Dùng <strong>🤖 Chatbot Skill Chuẩn Format</strong>,
          <strong>⚡ Skill Clone Video Từ Link</strong>, hoặc bấm <strong>➕ Thêm Ô</strong> /
          <strong>📥 Nhập Prompt</strong> để dựng phim ngay!
        </div>
      </div>

      <div
        v-for="{ card, realIdx } in visibleCards"
        :key="card.id"
        class="cs-card"
        :class="[cardStatusClass(card), { 'is-selected': card.selected !== false }]"
      >
        <!-- Card Header -->
        <div class="cs-card-header">
          <div style="display: flex; align-items: flex-start; gap: 6px; min-width: 0">
            <input
              type="checkbox"
              class="cs-card-select-chk"
              :checked="card.selected !== false"
              :title="`Tích chọn Ô #${realIdx + 1}`"
              @change="
                card.selected = ($event.target as HTMLInputElement).checked;
                scheduleSaveState();
              "
            />
            <div style="min-width: 0">
              <div class="cs-card-tag">
                <span>SCENE {{ realIdx + 1 }}</span>
                <span
                  v-if="studio.settings.characterLockEnabled"
                  class="badge badge-success"
                  style="font-size: 9px; padding: 1px 5px"
                >
                  🔒 NV·Giọng
                </span>
                <span
                  v-if="studio.settings.continuityLockEnabled && realIdx > 0"
                  class="badge"
                  style="font-size: 9px; padding: 1px 5px; color: #38bdf8"
                >
                  🔗 Nối #{{ realIdx }}
                </span>
              </div>
              <div class="cs-card-state-title">{{ getCardStateTitle(card) }}</div>
            </div>
          </div>

          <div class="cs-card-top-btns">
            <button
              type="button"
              class="cs-icon-sq-btn"
              title="Đưa Ô này lên trước"
              @click="moveCard(realIdx, -1)"
            >
              ↑
            </button>
            <button
              type="button"
              class="cs-icon-sq-btn"
              title="Đưa Ô này xuống sau"
              @click="moveCard(realIdx, 1)"
            >
              ↓
            </button>
            <button
              type="button"
              class="cs-icon-sq-btn"
              title="Chèn thêm 1 Ô đồng nhất ngay sau Ô này"
              @click="insertCardAfter(realIdx)"
            >
              +
            </button>
            <button
              type="button"
              class="cs-icon-sq-btn danger"
              title="Xóa Ô này"
              @click="deleteSingleCard(card.id)"
            >
              ×
            </button>
          </div>
        </div>

        <!-- Short Title -->
        <div class="row" style="gap: 5px">
          <span
            style="
              font-family: Consolas, monospace;
              font-size: 10.4px;
              font-weight: 800;
              color: var(--accent);
              white-space: nowrap;
            "
          >
            SCENE {{ realIdx + 1 }}:
          </span>
          <input
            v-model="card.shortTitle"
            type="text"
            :placeholder="`short title (Tiêu đề ngắn cảnh ${realIdx + 1})...`"
            style="height: 24px; font-size: 11px; font-weight: 700; padding: 2px 7px; flex: 1; min-width: 0"
            @input="
              card.title = `SCENE ${realIdx + 1}: ${card.shortTitle || `Scene ${realIdx + 1}`}`;
              scheduleSaveState();
            "
          />
        </div>

        <!-- Scene Director Controls -->
        <div class="cs-scene-director-box">
          <div class="cs-scene-ctrl-grid">
            <div class="cs-scene-ctrl-cell">
              <span class="cs-scene-ctrl-icon">👤</span>
              <select
                v-if="studio.masterAssets.characters.length > 0"
                class="cs-scene-ctrl-select"
                :value="getCardCharSelectMode(card)"
                @change="onCardCharSelectChange(card, ($event.target as HTMLSelectElement).value)"
              >
                <option value="ALL">
                  👥 Tất cả NV ({{ studio.masterAssets.characters.length }})
                </option>
                <option
                  v-for="ch in studio.masterAssets.characters"
                  :key="ch.id"
                  :value="ch.id"
                >
                  👤 {{ ch.code }} · {{ ch.charName }}
                </option>
                <option v-if="getCardCharSelectMode(card) === 'MULTI'" value="MULTI">
                  👥 {{ getSelectedCharactersForCard(card).map((c) => c.code).join("+") }} ({{
                    getSelectedCharactersForCard(card).length
                  }}
                  NV)
                </option>
                <option value="NONE">🚫 Không gắn NV chung</option>
              </select>
              <input
                v-else
                v-model="card.characterLabel"
                type="text"
                class="cs-scene-ctrl-input"
                :placeholder="`Nhân vật cảnh ${realIdx + 1} (VD: NV1 Minh)...`"
                @input="scheduleSaveState"
              />
            </div>

            <div class="cs-scene-ctrl-cell">
              <span class="cs-scene-ctrl-icon">🎙️</span>
              <select
                class="cs-scene-ctrl-select"
                :value="card.voice || 'auto_character'"
                @change="onCardVoiceChange(card, ($event.target as HTMLSelectElement).value)"
              >
                <option value="auto_character">
                  🔒 Theo NV ({{ getCardAutoVoiceShort(card) }})
                </option>
                <option
                  v-for="vo in consistentVoiceOptions"
                  :key="vo.value"
                  :value="vo.value"
                >
                  {{ vo.shortLabel }}
                </option>
              </select>
            </div>
          </div>

          <!-- Multi-char toggle chips -->
          <div v-if="studio.masterAssets.characters.length >= 2" class="cs-scene-char-pills">
            <button
              v-for="ch in studio.masterAssets.characters"
              :key="ch.id"
              type="button"
              class="cs-char-mini-chip"
              :class="{ active: isCharActiveOnCard(card, ch.id) }"
              @click="toggleCardCharacterChip(card, ch.id)"
            >
              {{ ch.code }}·{{ ch.charName.slice(0, 10) }}
            </button>
          </div>

          <!-- Background -->
          <div class="cs-scene-ctrl-cell">
            <span class="cs-scene-ctrl-icon">🏞️</span>
            <select
              v-if="studio.masterAssets.backgrounds.length > 0"
              v-model="card.selectedBackgroundId"
              class="cs-scene-ctrl-select"
              style="max-width: 108px; flex-shrink: 0"
              @change="scheduleSaveState"
            >
              <option value="ALL">BC chung</option>
              <option
                v-for="b in studio.masterAssets.backgrounds"
                :key="b.id"
                :value="b.id"
              >
                {{ b.code }}·{{ b.bgName.slice(0, 10) }}
              </option>
              <option value="NONE">Bối cảnh riêng</option>
            </select>
            <input
              v-model="card.backgroundNote"
              type="text"
              class="cs-scene-ctrl-input"
              :placeholder="`Bối cảnh & ánh sáng cảnh ${realIdx + 1}...`"
              @input="scheduleSaveState"
            />
          </div>

          <!-- Dialogue -->
          <div class="cs-scene-ctrl-cell">
            <span class="cs-scene-ctrl-icon">💬</span>
            <input
              v-model="card.dialogue"
              type="text"
              class="cs-scene-ctrl-input"
              :placeholder="`Lời thoại cảnh ${realIdx + 1} (Khớp khẩu hình, giọng NV & phụ đề)...`"
              @input="scheduleSaveState"
            />
          </div>

          <!-- Continuity Seam Bar -->
          <div v-if="studio.settings.continuityLockEnabled" class="cs-continuity-seam-bar">
            <span class="cs-continuity-seam-tag">
              {{ realIdx === 0 ? "🎬 Mạch #1➔#2:" : `🔗 Cuối #${realIdx}=Đầu #${realIdx + 1}:` }}
            </span>
            <input
              v-model="card.continuityBridge"
              type="text"
              class="cs-scene-ctrl-input"
              style="height: 19px !important; font-size: 9.8px !important"
              :placeholder="
                realIdx === 0
                  ? 'Khung dừng cuối SCENE 1 để nối vào mở đầu SCENE 2...'
                  : `Mở đầu khớp khung cuối SCENE ${realIdx} -> Cuối cảnh...`
              "
              @input="scheduleSaveState"
            />
            <img
              v-if="realIdx > 0 && studio.cards[realIdx - 1]?._lastFrameObj?.dataUrl"
              class="cs-prev-frame-thumb"
              :src="studio.cards[realIdx - 1]._lastFrameObj!.dataUrl"
              alt=""
              :title="`Đã khóa Frame cuối thật của SCENE ${realIdx} (Bấm để xem)`"
              @click="
                openPreview(
                  studio.cards[realIdx - 1]._lastFrameObj!.dataUrl,
                  false,
                  `🔗 Frame cuối SCENE ${realIdx} = Khung 0.0s mở đầu SCENE ${realIdx + 1}`
                )
              "
            />
            <button
              v-if="realIdx > 0 && studio.cards[realIdx - 1]?.filename"
              type="button"
              class="cs-prev-frame-btn"
              :disabled="grabbingFrameCardId === card.id"
              :title="`Trích xuất Frame cuối thật từ Video SCENE ${realIdx}`"
              @click="grabPrevFrameForCard(realIdx, card.id)"
            >
              {{ grabbingFrameCardId === card.id ? "⏳" : `🖼️ #${realIdx}` }}
            </button>
          </div>
        </div>

        <!-- Prompt Textarea (supports smart paste of structured scripts) -->
        <textarea
          v-model="card.prompt"
          class="cs-card-prompt"
          spellcheck="false"
          :placeholder="`prompt ${realIdx + 1} (Mô tả chuyển động camera 0-5s / 5-10s, hành động & biểu cảm đồng nhất)...`"
          @input="scheduleSaveState"
          @paste="onCardPromptPaste"
        />

        <!-- Reference Images Strip -->
        <div class="cs-card-refs-grid">
          <div
            v-for="ch in getEffectiveMasterCharThumbs(card)"
            :key="`mc_${ch.id}`"
            class="cs-card-ref-item"
            :title="`🔒 Nhân vật khóa ${ch.code} (${ch.charName})`"
          >
            <img
              :src="ch.dataUrl"
              alt=""
              @click="openPreview(ch.dataUrl, false, `${ch.code} · ${ch.charName}`)"
            />
          </div>
          <div
            v-for="bg in getEffectiveMasterBgThumbs(card)"
            :key="`mb_${bg.id}`"
            class="cs-card-ref-item"
            :title="`🏞️ Bối cảnh khóa ${bg.code} (${bg.bgName})`"
          >
            <img
              :src="bg.dataUrl"
              alt=""
              style="border-color: #38bdf8"
              @click="openPreview(bg.dataUrl, false, `${bg.code} · ${bg.bgName}`)"
            />
          </div>
          <div
            v-for="(img, eIdx) in card.characterImages"
            :key="`cc_${img.id || eIdx}`"
            class="cs-card-ref-item"
            :title="`Ảnh gắn riêng Ô #${realIdx + 1}: ${img.name}`"
          >
            <img
              :src="img.dataUrl"
              alt=""
              @click="openPreview(img.dataUrl, false, img.name || 'Ảnh tham chiếu Ô')"
            />
            <button
              type="button"
              class="cs-thumb-remove"
              @click="removeCardExtraRef(card, 'char', eIdx)"
            >
              ×
            </button>
          </div>
          <div
            v-for="(img, eIdx) in card.backgroundImages"
            :key="`cb_${img.id || eIdx}`"
            class="cs-card-ref-item"
            :title="`Ảnh bối cảnh riêng Ô #${realIdx + 1}: ${img.name}`"
          >
            <img
              :src="img.dataUrl"
              alt=""
              @click="openPreview(img.dataUrl, false, img.name || 'Ảnh bối cảnh Ô')"
            />
            <button
              type="button"
              class="cs-thumb-remove"
              @click="removeCardExtraRef(card, 'bg', eIdx)"
            >
              ×
            </button>
          </div>
          <button
            type="button"
            class="cs-card-ref-add"
            :title="`Thêm ảnh tham chiếu riêng cho Ô #${realIdx + 1}`"
            @click="triggerAddCardExtraImg(card.id)"
          >
            +
          </button>
        </div>

        <!-- Card Specs Row -->
        <div class="cs-card-specs-row">
          <select
            v-model="card.aspectRatio"
            class="cs-spec-select"
            @change="scheduleSaveState"
          >
            <option value="16:9">16:9</option>
            <option value="9:16">9:16</option>
            <option value="1:1">1:1</option>
            <option value="4:3">4:3</option>
          </select>
          <select
            v-model="card.duration"
            class="cs-spec-select"
            @change="scheduleSaveState"
          >
            <option v-for="d in ['5s', '6s', '10s', '15s', '20s', '30s', '45s', '60s', '120s']" :key="d" :value="d">
              {{ d }}
            </option>
          </select>
          <select
            v-model="card.quality"
            class="cs-spec-select"
            @change="scheduleSaveState"
          >
            <option value="1K">1080P</option>
            <option value="2K">2K</option>
            <option value="4K">4K</option>
          </select>
        </div>

        <!-- Viewport -->
        <div
          class="cs-card-viewport"
          :class="{ 'ar-9-16': (card.aspectRatio || '16:9') === '9:16' }"
        >
          <div v-if="card.status === 'running' || card.status === 'queued'" class="cs-render-stage">
            <div class="cs-orbital-spinner">
              <span class="cs-orbital-ring-outer" />
              <span class="cs-orbital-ring-inner" />
              <span class="cs-orbital-pct">
                {{ card.status === "queued" ? "⏳" : `${cardProgressPct(card)}%` }}
              </span>
            </div>
            <div class="cs-render-label">
              {{
                card.status === "queued"
                  ? card.progressText || "Đang chờ luồng trống..."
                  : `${card.progressText || "Đang dựng cảnh Video Đồng Nhất..."} · ${cardElapsedSec(card)}s`
              }}
            </div>
            <div class="cs-render-track">
              <div class="cs-render-fill" :style="{ width: `${cardProgressPct(card)}%` }" />
            </div>
          </div>

          <video
            v-else-if="card.mediaUrl"
            :src="mediaUrl(card.mediaUrl)"
            :poster="buildVideoPosterUrl(mediaUrl(card.mediaUrl)) || undefined"
            controls
            preload="metadata"
            playsinline
          />

          <div v-else-if="card.status === 'error'" class="cs-card-placeholder">
            <div style="font-size: 20px">⚠️</div>
            <div style="color: #fca5a5; font-weight: 700">
              {{ (card.error || "Lỗi tạo cảnh").slice(0, 110) }}
            </div>
          </div>

          <div v-else class="cs-card-placeholder">
            <div style="font-size: 22px; opacity: 0.78">🎞️</div>
            <div>
              Ô #{{ realIdx + 1 }} sẵn sàng dựng phim ({{ card.aspectRatio || "16:9" }} ·
              {{ card.duration || "10s" }})
            </div>
          </div>
        </div>

        <!-- Footer -->
        <div class="cs-card-footer">
          <div class="cs-card-ready-text" :title="card.error || getCardReadyCaption(card)">
            {{ getCardReadyCaption(card) }}
          </div>
          <div class="cs-card-mini-tools">
            <button
              type="button"
              class="cs-icon-sq-btn"
              :title="`Tạo lại Ô #${realIdx + 1}`"
              @click="enqueueCards([card])"
            >
              ↻
            </button>
            <button
              type="button"
              class="cs-icon-sq-btn"
              :disabled="!card.filename || card.status === 'running' || card.status === 'queued' || dubbingCardId === card.id"
              :title="`Lồng Giọng Clone AI 48kHz Ô #${realIdx + 1}`"
              @click="dubSingleCard(card)"
            >
              {{ dubbingCardId === card.id ? "⏳" : "🎙️" }}
            </button>
            <button
              type="button"
              class="cs-icon-sq-btn"
              :disabled="!card.mediaUrl"
              :title="`Xem phóng to Video Ô #${realIdx + 1}`"
              @click="
                openPreview(
                  mediaUrl(card.mediaUrl),
                  true,
                  `${card.title || 'Video Đồng Nhất'} — ${card.filename || ''}`
                )
              "
            >
              🔍
            </button>
            <button
              type="button"
              class="cs-icon-sq-btn"
              :disabled="!card.mediaUrl"
              :title="`Tải Video Ô #${realIdx + 1} (.MP4)`"
              @click="downloadSingleCard(card, realIdx)"
            >
              ⬇
            </button>
          </div>
          <button
            v-if="card.status === 'running' || card.status === 'queued'"
            type="button"
            class="cs-run-card-btn is-cancel-btn"
            @click="cancelConsistentCards([card])"
          >
            ⏹ Hủy tạo
          </button>
          <button
            v-else
            type="button"
            class="cs-run-card-btn"
            @click="enqueueCards([card])"
          >
            Tạo card này
          </button>
        </div>
      </div>
    </div>

    <!-- ==================== MODALS ==================== -->
    <ConsistentBulkPromptModal
      :open="bulkPromptModalOpen"
      :initial-text="bulkPromptInitialText"
      :sample-template="sampleFormatTemplate"
      :current-structured-text="currentStructuredText"
      @close="bulkPromptModalOpen = false"
      @import="onBulkPromptImport"
    />

    <MusePromptLibraryModal
      :open="promptLibModalOpen"
      target-studio="consistent"
      @close="promptLibModalOpen = false"
      @push-prompts="onPushPromptsFromLibrary"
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
import { computed, onActivated, onBeforeUnmount, onMounted, reactive, ref } from "vue";
import "../styles/batch.css";
import "../styles/consistent.css";
import ConsistentAiDrawer from "../components/ConsistentAiDrawer.vue";
import ConsistentBulkPromptModal from "../components/ConsistentBulkPromptModal.vue";
import ConsistentStoryStudioPanel from "../components/ConsistentStoryStudioPanel.vue";
import MediaPreviewModal from "../components/MediaPreviewModal.vue";
import MusePromptLibraryModal from "../components/MusePromptLibraryModal.vue";
import { useAppState, type CanonicalViewKey } from "../composables/useAppState";
import { useAuthStore } from "../composables/useAuthStore";
import { useStudioApi } from "../composables/useStudioApi";
import {
  SUBTITLE_FONT_OPTIONS,
  SUBTITLE_STYLE_OPTIONS,
  VOICE_SPEED_OPTIONS,
  buildClientRunFolderTag,
  buildOrderedVietnameseExportName,
  buildVideoPosterUrl,
  extractCleanClientVietnameseTitle,
  fileToImageRef,
  formatCleanClientError,
  normalizeVoiceSpeed,
  readTextFile,
  rehydrateImageRefList,
  uid,
  type AccountItem,
  type MuseApiStatusPayload,
  type MusePromptItem,
  type VieneuStatusPayload,
} from "../types/batch";
import {
  CS_DURATION_OPTIONS,
  CS_QUICK_VOICE_OPTIONS,
  CS_STYLE_PRESET_OPTIONS,
  DEFAULT_STARTER_CONSISTENT_CARDS,
  buildContinuityLockedCardPrompt,
  buildSlimConsistentStateForDisk,
  buildStandardToolFormatSampleText,
  compileCharacterBibleFromMasterProfiles,
  createDefaultConsistentSettings,
  deriveFriendlyAssetName,
  extractClientSceneShortTitle,
  extractRefBase64Safe,
  getConsistentVoiceDisplayLabel,
  mapClientVoiceTextToCode,
  matchBackgroundIdFromNote,
  matchCharacterIdsFromLabel,
  normalizeMasterBackgroundProfile,
  normalizeMasterCharacterProfile,
  parseClientCharacterProfilesFromBible,
  parseClientDiversePromptsToCards,
  rehydrateMasterBackgrounds,
  rehydrateMasterCharacters,
  buildConsistentVoiceOptionsList,
  type ConsistentCard,
  type ConsistentChatMessage,
  type ConsistentSettings,
  type ConsistentStudioState,
  type LastFrameCache,
  type MasterBackgroundProfile,
  type MasterCharacterProfile,
} from "../types/consistent";

const { request, mediaUrl } = useStudioApi();
const { guardRunnableTask } = useAuthStore();
const { dynamicMenus, setActiveTab, resolveCanonicalViewKey, pushToast } = useAppState();

const FILTER_OPTIONS: Array<{ value: ConsistentSettings["filterStatus"]; label: string }> = [
  { value: "all", label: "Tất cả Ô" },
  { value: "idle", label: "Chờ tạo" },
  { value: "running", label: "Đang tạo" },
  { value: "done", label: "Hoàn thành" },
  { value: "error", label: "Báo lỗi" },
];

const QUICK_DURATIONS = [
  { value: "5s", label: "⚡ 5s" },
  { value: "10s", label: "🎬 10s" },
  { value: "15s", label: "15s" },
  { value: "30s", label: "30s" },
];

const COLUMN_OPTIONS = [
  { value: 1, label: "📜 Cuộn", title: "Bố cục Cuộn: Xem danh sách cuộn dọc chi tiết từng Ô" },
  { value: 3, label: "3 Ô", title: "3 Ô mỗi hàng" },
  { value: 4, label: "4 Ô", title: "4 Ô mỗi hàng (12 Ô)" },
  { value: 5, label: "🔥 5×3 (15 Ô)", title: "5 Ô mỗi hàng — Xem trọn 15 Ô (5×3)" },
  { value: 6, label: "6×3 (18 Ô)", title: "6 Ô mỗi hàng — Xem trọn 18–24 Ô" },
  { value: 8, label: "8 Cột (32 Ô)", title: "8 Ô mỗi hàng — Xem trọn 24–32 Ô cùng lúc" },
  { value: 10, label: "10 Cột (40+ Ô)", title: "10 Ô siêu gọn mỗi hàng — Xem trọn 40+ Ô cùng lúc" },
];

// Core State
const studio = reactive<ConsistentStudioState>({
  settings: createDefaultConsistentSettings(),
  masterAssets: {
    characters: [],
    backgrounds: [],
  },
  cards: [],
  chatHistory: [],
  lastMergedFilm: null,
});

const accounts = ref<AccountItem[]>([]);
const selectedAccountId = ref("");
const vieneuStatus = ref<VieneuStatusPayload>({});
const selectedVieneuVoiceKey = ref("preset:Ngọc Huyền");
const selectedVoiceSpeed = ref("1.00");
const museApiStatus = ref<MuseApiStatusPayload>({});
const checkingMuseQuota = ref(false);

// UI Toggles & Modals
const setupCardVisible = ref(true);
const aiDrawerOpen = ref(false);
const storyStudioOpen = ref(false);
const mergedBannerHidden = ref(false);
const masterDragOver = ref(false);

const bulkPromptModalOpen = ref(false);
const bulkPromptInitialText = ref("");
const promptLibModalOpen = ref(false);
const mediaPreview = reactive({
  open: false,
  title: "",
  src: "",
  isVideo: false,
  downloadName: "",
});

// Busy states
const mergingFilm = ref(false);
const mergingFilmLabel = ref("⏳ Đang ghép phim...");
const previewingVoice = ref(false);
const dubbingAllDone = ref(false);
const dubbingAllLabel = ref("⏳ Đang lồng giọng...");
const dubbingCardId = ref("");
const grabbingFrameCardId = ref("");

// Hidden file input refs
const masterCharInputRef = ref<HTMLInputElement | null>(null);
const replaceCharPhotoInputRef = ref<HTMLInputElement | null>(null);
const masterBgInputRef = ref<HTMLInputElement | null>(null);
const cardSingleImgInputRef = ref<HTMLInputElement | null>(null);
const promptTxtInputRef = ref<HTMLInputElement | null>(null);
const previewAudioRef = ref<HTMLAudioElement | null>(null);

let pendingReplaceCharIdx = -1;
let pendingCardExtraImgId = "";

// Runtime queue & timers
let hydrated = false;
let saveTimer: ReturnType<typeof setTimeout> | null = null;
let tickTimer: ReturnType<typeof setInterval> | null = null;
const nowTick = ref(Date.now());
const activeCardIds = new Set<string>();
const chromeBusyCardIds = new Set<string>();
const activeQueue: string[] = [];

// Computed
const stats = computed(() => {
  const total = studio.cards.length;
  const selected = studio.cards.filter((c) => c.selected !== false).length;
  const running = studio.cards.filter((c) => c.status === "running" || c.status === "queued").length;
  const done = studio.cards.filter((c) => c.status === "done" && Boolean(c.mediaUrl)).length;
  return { total, selected, running, done };
});

const allSelected = computed(() => stats.value.total > 0 && stats.value.selected === stats.value.total);

const visibleCards = computed(() => {
  const filter = studio.settings.filterStatus || "all";
  return studio.cards
    .map((card, realIdx) => ({ card, realIdx }))
    .filter(({ card }) => {
      if (filter === "all") return true;
      if (filter === "running") return card.status === "running" || card.status === "queued";
      if (filter === "done") return card.status === "done" && Boolean(card.mediaUrl);
      if (filter === "error") return card.status === "error";
      return (
        card.status === "idle" ||
        (!card.mediaUrl &&
          card.status !== "running" &&
          card.status !== "queued" &&
          card.status !== "error")
      );
    });
});

const consistentVoiceOptions = computed(() =>
  buildConsistentVoiceOptionsList(vieneuStatus.value.clonedVoices || [])
);

const vieneuVoiceOptions = computed(() => {
  const opts: Array<{ value: string; label: string }> = [];
  for (const v of vieneuStatus.value.clonedVoices || []) {
    opts.push({ value: `cloned:${v.id}`, label: `⭐ Clone: ${v.name}` });
  }
  const presets = vieneuStatus.value.presetVoices || [];
  if (presets.length > 0) {
    for (const p of presets) {
      const name = typeof p === "string" ? p : p.name;
      const label = typeof p === "string" ? `🎙️ ${p} (48kHz)` : p.label || `🎙️ ${p.name}`;
      opts.push({ value: `preset:${name}`, label });
    }
  } else {
    opts.push({ value: "preset:Ngọc Huyền", label: "⭐ Ngọc Huyền (Nữ Bắc · 48kHz)" });
  }
  return opts;
});

const syncLockBadgeText = computed(() => {
  const parts: string[] = [];
  if (studio.settings.characterLockEnabled) {
    parts.push(
      studio.masterAssets.characters.length > 0
        ? `${studio.masterAssets.characters.length} NV`
        : "NV"
    );
  }
  if (studio.settings.voiceLockEnabled) parts.push("Giọng");
  if (studio.settings.continuityLockEnabled) parts.push("Mạch nối");
  return parts.length > 0 ? `🔒 Khóa ${parts.join(" · ")}` : "🔓 Tùy chỉnh từng Ô";
});

const syncLockBadgeClass = computed(() =>
  studio.settings.characterLockEnabled ||
  studio.settings.voiceLockEnabled ||
  studio.settings.continuityLockEnabled
    ? "ready"
    : ""
);

const museApiQuotaText = computed(
  () => museApiStatus.value.quotaSummary?.toolbarPillVi || "Sẵn sàng"
);
const museApiQuotaPct = computed(() => {
  const pct = museApiStatus.value.quotaSummary?.overallRemainPct;
  return typeof pct === "number" ? Math.max(0, Math.min(100, pct)) : 100;
});

const compiledBibleText = computed(() =>
  compileCharacterBibleFromMasterProfiles(
    studio.masterAssets.characters,
    studio.masterAssets.backgrounds,
    vieneuStatus.value.clonedVoices || []
  )
);

const sampleFormatTemplate = computed(() =>
  buildStandardToolFormatSampleText(
    studio.masterAssets.characters,
    studio.masterAssets.backgrounds,
    studio.settings.characterBible,
    vieneuStatus.value.clonedVoices || []
  )
);

const currentStructuredText = computed(() =>
  formatStructuredText(studio.cards, studio.settings.characterBible)
);

// Navigation helper
function navigateToView(canonicalKey: CanonicalViewKey) {
  const target = dynamicMenus.value.find(
    (m) => resolveCanonicalViewKey(m.menu_code) === canonicalKey
  );
  if (target) {
    setActiveTab(target.menu_code);
  } else {
    pushToast("Tài khoản hiện không có quyền mở mục này.", "error");
  }
}

function openPreview(src: string, isVideo: boolean, title = "", downloadName = "") {
  mediaPreview.src = src;
  mediaPreview.isVideo = isVideo;
  mediaPreview.title = title;
  mediaPreview.downloadName = downloadName;
  mediaPreview.open = true;
}

// Persistence
function scheduleSaveState() {
  if (!hydrated) return;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    request("/admin/consistent/state", {
      method: "POST",
      body: buildSlimConsistentStateForDisk(studio),
      silentError: true,
    }).catch(() => {});
  }, 420);
}

function normalizeMasterRegistry() {
  studio.masterAssets.characters = studio.masterAssets.characters.map((c, idx) =>
    normalizeMasterCharacterProfile(c, idx, studio.settings.voice)
  );
  studio.masterAssets.backgrounds = studio.masterAssets.backgrounds.map((b, idx) =>
    normalizeMasterBackgroundProfile(b, idx)
  );
}

function createCardObj(overrides: Partial<ConsistentCard> = {}, indexHint = 0): ConsistentCard {
  const cfg = studio.settings;
  const num = indexHint > 0 ? indexHint : studio.cards.length + 1;
  const cleanPrompt = String(overrides.prompt || "").trim();
  const shortTitle = extractClientSceneShortTitle(
    overrides.shortTitle || overrides.title || "",
    cleanPrompt,
    num
  );
  const characterLabel = String(overrides.characterLabel || "").trim();
  const backgroundNote = String(overrides.backgroundNote || "").trim();
  const incomingSelectedChars = Array.isArray(overrides.selectedCharacterIds)
    ? overrides.selectedCharacterIds.filter(Boolean)
    : matchCharacterIdsFromLabel(characterLabel, studio.masterAssets.characters);
  const incomingSelectedBg =
    overrides.selectedBackgroundId ||
    matchBackgroundIdFromNote(backgroundNote, studio.masterAssets.backgrounds) ||
    "ALL";
  const rawVoice = String(overrides.voice || "").trim();
  const normalizedVoice = rawVoice
    ? mapClientVoiceTextToCode(rawVoice, "auto_character")
    : "auto_character";

  return {
    id: overrides.id || uid("cscard"),
    shortTitle,
    title: `SCENE ${num}: ${shortTitle}`,
    prompt: cleanPrompt,
    selectedCharacterIds: incomingSelectedChars,
    characterLabel,
    dialogue: String(overrides.dialogue || "").trim(),
    selectedBackgroundId: incomingSelectedBg,
    backgroundNote,
    continuityBridge: String(overrides.continuityBridge || "").trim(),
    _hasExplicitSceneVoice: Boolean(
      overrides._hasExplicitSceneVoice || (rawVoice && rawVoice !== "auto_character")
    ),
    aspectRatio: overrides.aspectRatio || cfg.aspectRatio || "16:9",
    duration: overrides.duration || cfg.duration || "10s",
    quality: overrides.quality || cfg.quality || "2K",
    voice: normalizedVoice,
    accountId: overrides.accountId || selectedAccountId.value || "",
    accountName: overrides.accountName || "",
    selected: overrides.selected !== false,
    vieneuVoiceDubbed: Boolean(overrides.vieneuVoiceDubbed),
    vieneuVoiceLabel: overrides.vieneuVoiceLabel || "",
    subtitled: Boolean(overrides.subtitled),
    runFolder: overrides.runFolder || "",
    status: overrides.status || "idle",
    progressPct: overrides.progressPct || 0,
    progressText: overrides.progressText || "",
    mediaUrl: overrides.mediaUrl || "",
    filename: overrides.filename || "",
    error: overrides.error || "",
    characterImages: Array.isArray(overrides.characterImages)
      ? overrides.characterImages.map((x) => ({ ...x }))
      : [],
    backgroundImages: Array.isArray(overrides.backgroundImages)
      ? overrides.backgroundImages.map((x) => ({ ...x }))
      : [],
  };
}

// Card Helpers
function getSelectedCharactersForCard(card: ConsistentCard): MasterCharacterProfile[] {
  const masterChars = studio.masterAssets.characters;
  if (!masterChars.length) return [];
  if (Array.isArray(card.selectedCharacterIds) && card.selectedCharacterIds.length > 0) {
    if (card.selectedCharacterIds.includes("NONE")) return [];
    const picked = masterChars.filter((ch) => card.selectedCharacterIds.includes(ch.id));
    if (picked.length > 0) return picked;
  }
  if (String(card.characterLabel || "").trim()) {
    const matchedIds = matchCharacterIdsFromLabel(card.characterLabel, masterChars);
    if (matchedIds.length > 0) {
      return masterChars.filter((ch) => matchedIds.includes(ch.id));
    }
  }
  return studio.settings.characterLockEnabled ? masterChars : [];
}

function getCardResolvedCharacterSummary(card: ConsistentCard): string {
  const masterChars = studio.masterAssets.characters;
  if (Array.isArray(card.selectedCharacterIds) && card.selectedCharacterIds.length > 0) {
    if (card.selectedCharacterIds.includes("NONE")) return "";
    const picked = masterChars.filter((ch) => card.selectedCharacterIds.includes(ch.id));
    if (picked.length > 0) return picked.map((ch) => `${ch.code} (${ch.charName})`).join(", ");
  }
  if (String(card.characterLabel || "").trim()) return String(card.characterLabel).trim();
  if (masterChars.length > 0 && studio.settings.characterLockEnabled) {
    return masterChars.map((ch) => `${ch.code} (${ch.charName})`).join(", ");
  }
  return "";
}

function getCardResolvedBackgroundSummary(card: ConsistentCard): string {
  const masterBgs = studio.masterAssets.backgrounds;
  const bgId = String(card.selectedBackgroundId || "ALL");
  const note = String(card.backgroundNote || "").trim();
  if (bgId && bgId !== "ALL" && bgId !== "NONE" && bgId !== "CUSTOM") {
    const found = masterBgs.find((b) => b.id === bgId);
    if (found) return note ? `${found.code} (${found.bgName}) — ${note}` : `${found.code} (${found.bgName})`;
  }
  return note;
}

function resolveEffectiveVoiceForCard(card: ConsistentCard): string {
  const lockedGlobalVoice = studio.settings.voice || "female_young";
  const selectedChars = getSelectedCharactersForCard(card);
  const primaryCharVoice = selectedChars[0]?.voice || "";
  const cardVoice = String(card.voice || "auto_character").trim();
  if (cardVoice && cardVoice !== "auto_character") {
    if (card._hasExplicitSceneVoice || !studio.settings.voiceLockEnabled) {
      return cardVoice;
    }
  }
  if (primaryCharVoice && primaryCharVoice !== "auto_character") {
    return primaryCharVoice;
  }
  return lockedGlobalVoice;
}

function formatStructuredText(cardsList: ConsistentCard[], bible = ""): string {
  const cleanBible = String(bible || "").trim() || compiledBibleText.value;
  const lines = ["[CHARACTERS Description]"];
  if (cleanBible) lines.push(cleanBible);
  lines.push("[END CHARACTERS Description]", "");
  for (let i = 0; i < cardsList.length; i += 1) {
    const c = cardsList[i];
    const promptBody = String(c.prompt || "").trim();
    const st = extractClientSceneShortTitle(c.shortTitle || c.title || "", promptBody, i + 1);
    lines.push(`SCENE ${i + 1}: ${st}`);
    const charText = getCardResolvedCharacterSummary(c);
    const bgText = getCardResolvedBackgroundSummary(c);
    const dlgText = String(c.dialogue || "")
      .trim()
      .replace(/^["'“”]+|["'“”]+$/g, "")
      .trim();
    const contText = String(c.continuityBridge || "").trim();
    const hasStructuredMeta = Boolean(charText || bgText || dlgText || contText);
    if (hasStructuredMeta) {
      if (charText) lines.push(`Nhân vật: ${charText}`);
      const effV = resolveEffectiveVoiceForCard(c);
      const vLabel = getConsistentVoiceDisplayLabel(
        effV,
        false,
        vieneuStatus.value.clonedVoices || []
      )
        .replace(/^[^\wÀ-ỹ]+/, "")
        .trim();
      if (vLabel) lines.push(`Giọng: ${vLabel}`);
      if (bgText) lines.push(`Bối cảnh: ${bgText}`);
      if (dlgText) lines.push(`Lời thoại: "${dlgText}"`);
      if (contText) {
        lines.push(`Khóa mạch nối: ${contText}`);
      } else if (i > 0 && studio.settings.continuityLockEnabled) {
        lines.push(
          `Khóa mạch nối: Mở đầu khớp 100% khung hình cuối SCENE ${i} (Cảnh cuối phân cảnh trước = Mở đầu phân cảnh sau)`
        );
      }
    }
    if (promptBody) lines.push(promptBody);
    if (hasStructuredMeta && i + 1 < cardsList.length) lines.push("");
  }
  return lines.join("\n").trim();
}

function cardStatusClass(card: ConsistentCard): string {
  if (card.status === "running") return "status-running";
  if (card.status === "queued") return "status-queued";
  if (card.status === "done" && card.mediaUrl) return "status-done";
  if (card.status === "error") return "status-error";
  return "status-idle";
}

function cardElapsedSec(card: ConsistentCard): number {
  return card._startedAt ? Math.max(1, Math.floor((nowTick.value - card._startedAt) / 1000)) : 1;
}

function cardProgressPct(card: ConsistentCard): number {
  return Math.max(6, Math.min(99, Number(card.progressPct || 12)));
}

function getCardStateTitle(card: ConsistentCard): string {
  if (card.status === "running") {
    return `⏳ Đang tạo ${cardProgressPct(card)}% (${cardElapsedSec(card)}s)`;
  }
  if (card.status === "queued") {
    return card.progressText || "⏳ Hàng chờ...";
  }
  if (card.status === "done" && card.mediaUrl) {
    return card.vieneuVoiceDubbed ? "✓ Hoàn thành · 🎙️ Clone" : "✓ Hoàn thành";
  }
  if (card.status === "error") return "Báo lỗi";
  return "Chờ tạo";
}

function getCardReadyCaption(card: ConsistentCard): string {
  if (card.status === "running" || card.status === "queued") {
    return card.accountName ? `Đang chạy trên ${card.accountName}` : "Đang xử lý...";
  }
  if (card.status === "done" && card.mediaUrl) {
    const base = card.vieneuVoiceDubbed
      ? `🎙️ ${card.vieneuVoiceLabel || "Đã lồng giọng"}`
      : "Đã sẵn sàng";
    return card.accountName ? `${base} · ${card.accountName}` : base;
  }
  if (card.status === "error") {
    return formatCleanClientError(card.error || "Bấm Tạo card này để thử lại");
  }
  return "Chờ tạo — Bấm Tạo khi sẵn sàng";
}

function getCardCharSelectMode(card: ConsistentCard): string {
  const masterChars = studio.masterAssets.characters;
  const explicitIds = Array.isArray(card.selectedCharacterIds) ? card.selectedCharacterIds : [];
  if (explicitIds.includes("NONE")) return "NONE";
  const valid = explicitIds.filter((id) => masterChars.some((ch) => ch.id === id));
  if (valid.length === 1) return valid[0];
  if (valid.length > 1) return "MULTI";
  return "ALL";
}

function getCardAutoVoiceShort(card: ConsistentCard): string {
  const selectedChars = getSelectedCharactersForCard(card);
  const primaryVoice = selectedChars[0]?.voice || studio.settings.voice || "female_young";
  return getConsistentVoiceDisplayLabel(primaryVoice, true, vieneuStatus.value.clonedVoices || []);
}

function isCharActiveOnCard(card: ConsistentCard, charId: string): boolean {
  const masterChars = studio.masterAssets.characters;
  const explicitIds = Array.isArray(card.selectedCharacterIds) ? card.selectedCharacterIds : [];
  if (explicitIds.includes("NONE")) return false;
  const valid = explicitIds.filter((id) => masterChars.some((ch) => ch.id === id));
  return valid.length === 0 || valid.includes(charId);
}

function getEffectiveMasterCharThumbs(card: ConsistentCard): MasterCharacterProfile[] {
  return getSelectedCharactersForCard(card).filter((ch) => Boolean(ch.dataUrl));
}

function getEffectiveMasterBgThumbs(card: ConsistentCard): MasterBackgroundProfile[] {
  const bgId = String(card.selectedBackgroundId || "ALL");
  if (bgId === "NONE") return [];
  const list =
    bgId !== "ALL" && bgId !== "CUSTOM"
      ? studio.masterAssets.backgrounds.filter((b) => b.id === bgId)
      : studio.masterAssets.backgrounds;
  return list.filter((b) => Boolean(b.dataUrl));
}

// Initial Data Loading
async function loadConsistentState() {
  const res = await request<{ state?: Record<string, unknown> }>("/admin/consistent/state", {
    silentError: true,
  });
  const st = res.data?.state as Partial<ConsistentStudioState> | undefined;
  if (st && typeof st === "object") {
    Object.assign(studio.settings, st.settings || {});
    studio.masterAssets.characters = rehydrateMasterCharacters(
      st.masterAssets?.characters,
      studio.settings.voice
    );
    studio.masterAssets.backgrounds = rehydrateMasterBackgrounds(st.masterAssets?.backgrounds);
    studio.chatHistory = Array.isArray(st.chatHistory) ? st.chatHistory : [];
    studio.lastMergedFilm = st.lastMergedFilm || null;

    const masterCharSigs = new Set(
      studio.masterAssets.characters
        .map((m) => extractRefBase64Safe(m))
        .filter(Boolean)
        .map((b) => `${b.slice(0, 96)}:${b.length}`)
    );
    const masterBgSigs = new Set(
      studio.masterAssets.backgrounds
        .map((m) => extractRefBase64Safe(m))
        .filter(Boolean)
        .map((b) => `${b.slice(0, 96)}:${b.length}`)
    );

    if (Array.isArray(st.cards) && st.cards.length > 0) {
      studio.cards = st.cards.map((c, idx) => {
        const cardChars = rehydrateImageRefList(c.characterImages).filter((img) => {
          const b = extractRefBase64Safe(img);
          return !b || !masterCharSigs.has(`${b.slice(0, 96)}:${b.length}`);
        });
        const cardBgs = rehydrateImageRefList(c.backgroundImages).filter((img) => {
          const b = extractRefBase64Safe(img);
          return !b || !masterBgSigs.has(`${b.slice(0, 96)}:${b.length}`);
        });
        return createCardObj(
          {
            ...c,
            characterImages: cardChars,
            backgroundImages: cardBgs,
            status:
              c.status === "running" || c.status === "queued"
                ? c.mediaUrl
                  ? "done"
                  : "idle"
                : c.status || "idle",
          },
          idx + 1
        );
      });
    }
  }

  const isUntouchedLegacy4 =
    studio.cards.length === 4 &&
    studio.cards.every((c) => !c.mediaUrl && c.status === "idle") &&
    String(studio.cards[0]?.prompt || "").includes(
      "Establish the main characters gathering in a sunlit forest clearing"
    );

  if (!studio.cards.length || isUntouchedLegacy4) {
    studio.settings.columns = 5;
    studio.cards = DEFAULT_STARTER_CONSISTENT_CARDS.map((item, idx) =>
      createCardObj({ shortTitle: item.shortTitle, prompt: item.prompt }, idx + 1)
    );
  }
  hydrated = true;
}

async function loadAccounts() {
  const res = await request<{ accounts?: AccountItem[] }>("/admin/accounts", { silentError: true });
  if (res.ok && res.data?.accounts) {
    accounts.value = res.data.accounts;
  }
}

async function loadVieneuStatus() {
  const res = await request<VieneuStatusPayload>("/admin/vieneu/status", { silentError: true });
  if (res.ok && res.data) {
    vieneuStatus.value = res.data;
    const settings = res.data.settings || {};
    const vType = String(settings.vieneuVoiceType || "preset");
    const clonedId = String(settings.vieneuClonedVoiceId || "");
    const presetName = String(settings.vieneuPresetVoice || "Ngọc Huyền");
    if (vType === "cloned" && clonedId) {
      selectedVieneuVoiceKey.value = `cloned:${clonedId}`;
    } else {
      selectedVieneuVoiceKey.value = `preset:${presetName}`;
    }
    const spd = normalizeVoiceSpeed(settings.vieneuVoiceSpeed, 1.0);
    selectedVoiceSpeed.value = spd.toFixed(2);
  }
}

async function loadMuseApiStatus() {
  const res = await request<MuseApiStatusPayload>("/admin/muse-api/status", { silentError: true });
  if (res.ok && res.data) {
    museApiStatus.value = res.data;
  }
}

async function checkMuseApiQuota() {
  if (!guardRunnableTask()) return;
  checkingMuseQuota.value = true;
  try {
    const res = await request<MuseApiStatusPayload>("/admin/muse-api/check-quota", {
      method: "POST",
      body: {},
    });
    if (res.ok && res.data) {
      museApiStatus.value = res.data;
      pushToast(`🔑 Đã cập nhật dung lượng API Muse: ${museApiQuotaText.value}`, "success");
    }
  } finally {
    checkingMuseQuota.value = false;
  }
}

// Toolbar & Quick Bar Handlers
function toggleSelectAll(checked: boolean) {
  for (const c of studio.cards) c.selected = checked;
  scheduleSaveState();
}

function selectPendingCards() {
  let count = 0;
  for (const c of studio.cards) {
    const isPending = c.status !== "done" || !c.mediaUrl;
    c.selected = isPending;
    if (isPending) count += 1;
  }
  scheduleSaveState();
  pushToast(`☑ Đã chọn ${count} Ô chưa tạo xong!`, "info");
}

function unselectAllCards() {
  for (const c of studio.cards) c.selected = false;
  scheduleSaveState();
  pushToast("☐ Đã bỏ tích chọn tất cả các Ô!", "info");
}

function setFilterStatus(status: ConsistentSettings["filterStatus"]) {
  studio.settings.filterStatus = status;
  scheduleSaveState();
}

function setGridColumns(cols: number) {
  const picked = Math.max(1, Math.min(10, cols));
  studio.settings.columns = picked;
  const minTarget =
    picked === 5 ? 15 : picked === 6 ? 18 : picked === 8 ? 24 : picked === 10 ? 30 : 0;
  if (minTarget > 0 && studio.cards.length < minTarget) {
    for (let i = studio.cards.length; i < minTarget; i += 1) {
      const fallback = DEFAULT_STARTER_CONSISTENT_CARDS[i]?.prompt || "";
      studio.cards.push(createCardObj({ prompt: fallback }, i + 1));
    }
  }
  scheduleSaveState();
}

function ensureCardCount(targetCount: number, preferredCols = 5) {
  studio.settings.columns = preferredCols;
  studio.settings.filterStatus = "all";
  for (let i = studio.cards.length; i < targetCount; i += 1) {
    const fallbackPrompt =
      i < DEFAULT_STARTER_CONSISTENT_CARDS.length
        ? DEFAULT_STARTER_CONSISTENT_CARDS[i].prompt
        : "";
    studio.cards.push(createCardObj({ prompt: fallbackPrompt }, i + 1));
  }
  scheduleSaveState();
  pushToast(
    `▦ Đã mở bố cục Lưới ${preferredCols} cột — Tổng ${studio.cards.length} Ô Video Đồng Nhất sẵn sàng!`,
    "success"
  );
}

function applySceneDuration(newDur: string, showToastMsg = true) {
  studio.settings.duration = newDur;
  let updated = 0;
  for (const c of studio.cards) {
    if (!activeCardIds.has(c.id) && !(c.status === "done" && c.mediaUrl)) {
      c.duration = newDur;
      updated += 1;
    }
  }
  scheduleSaveState();
  if (showToastMsg) {
    pushToast(
      `⏱️ Đã chọn phân cảnh ${newDur} (Đã đồng bộ ${updated} Ô chờ tạo · Giữ đồng nhất Nhân vật & Giọng nói)!`,
      "info"
    );
  }
}

function applyCharacterVoice(newVoice: string, showToastMsg = true) {
  studio.settings.voice = newVoice;
  if (studio.settings.voiceLockEnabled) {
    for (const c of studio.cards) {
      if (!activeCardIds.has(c.id)) {
        c.voice = newVoice;
      }
    }
  }
  scheduleSaveState();
  if (showToastMsg) {
    const lbl = getConsistentVoiceDisplayLabel(
      newVoice,
      false,
      vieneuStatus.value.clonedVoices || []
    );
    pushToast(`🎙️ Đã khóa Giọng nói Nhân vật: ${lbl}!`, "info");
  }
}

async function applyConcurrencyChange(rawVal: number) {
  const val = Math.max(1, Math.min(16, Number(rawVal) || 4));
  studio.settings.maxConcurrency = val;
  scheduleSaveState();
  await request("/admin/settings", {
    method: "POST",
    body: { maxConcurrency: val },
    silentError: true,
  });
  pumpQueue();
  pushToast(`⚡ Đã đặt chạy song song tối đa ${val} luồng cho Video Đồng Nhất!`, "info");
}

function onGlobalSpecChange(key: "aspectRatio" | "quality") {
  for (const c of studio.cards) {
    if (!activeCardIds.has(c.id) && !(c.status === "done" && c.mediaUrl)) {
      c[key] = studio.settings[key];
    }
  }
  scheduleSaveState();
}

function onCharacterLockToggle() {
  scheduleSaveState();
  pushToast(
    studio.settings.characterLockEnabled
      ? "🔒 Đã BẬT Khóa Nhận Diện Từng Nhân Vật!"
      : "🔓 Đã tắt khóa chung Nhân vật — chỉ dùng ảnh gắn riêng trên từng Ô.",
    "info"
  );
}

function onContinuityLockToggle() {
  scheduleSaveState();
  pumpQueue();
  pushToast(
    studio.settings.continuityLockEnabled
      ? "🔗 Đã BẬT Khóa Mạch Nối: Cảnh cuối phân cảnh trước = Mở đầu phân cảnh sau!"
      : "Đã tắt khóa mạch nối giữa các phân cảnh.",
    "info"
  );
}

function onContinuityModeChange() {
  scheduleSaveState();
  pumpQueue();
  pushToast(
    studio.settings.continuityMode === "strict_frame_chain"
      ? "⛓️ Đã chọn Khóa Frame cuối thật 100% (Chạy nối cảnh tuần tự)!"
      : "⚡ Đã chọn Đa luồng + Khóa mạch nối Cuối=Đầu!",
    "info"
  );
}

function onVoiceLockToggle() {
  scheduleSaveState();
  pushToast(
    studio.settings.voiceLockEnabled
      ? "🎙️ Đã BẬT Khóa Giọng Nói theo từng Nhân vật!"
      : "🔓 Đã cho phép tùy chỉnh giọng nói độc lập trên từng phân cảnh.",
    "info"
  );
}

function onAutoCloneVoiceChange() {
  scheduleSaveState();
  pushToast(
    studio.settings.autoCloneVoice
      ? "🎙️ Đã BẬT: Mỗi Ô Video Đồng Nhất tạo xong sẽ tự động lồng Giọng Clone AI 48kHz!"
      : "Đã tắt tự động lồng Giọng Clone AI khi tạo Ô mới.",
    "info"
  );
}

function getSelectedVieneuConfig() {
  const rawVal = selectedVieneuVoiceKey.value;
  let voiceType = "preset";
  let clonedVoiceId = "";
  let presetVoice = "Ngọc Huyền";
  if (rawVal.startsWith("cloned:")) {
    voiceType = "cloned";
    clonedVoiceId = rawVal.slice("cloned:".length);
  } else if (rawVal.startsWith("preset:")) {
    voiceType = "preset";
    presetVoice = rawVal.slice("preset:".length);
  }
  return {
    voiceType,
    clonedVoiceId,
    presetVoice,
    keepBgm: studio.settings.keepBgm,
  };
}

async function onVieneuVoiceChange() {
  const cfg = getSelectedVieneuConfig();
  await request("/admin/vieneu/settings", {
    method: "POST",
    body: {
      vieneuVoiceType: cfg.voiceType,
      vieneuClonedVoiceId: cfg.clonedVoiceId,
      vieneuPresetVoice: cfg.presetVoice,
    },
    silentError: true,
  });
}

async function onVoiceSpeedChange() {
  const spd = normalizeVoiceSpeed(selectedVoiceSpeed.value, 1.0);
  await request("/admin/vieneu/settings", {
    method: "POST",
    body: { vieneuVoiceSpeed: spd },
    silentError: true,
  });
  pushToast(`⚡ Đã đặt tốc độ giọng đọc đồng bộ: ${spd.toFixed(2)}x`, "info");
}

async function previewCloneVoice() {
  if (!guardRunnableTask()) return;
  const cfg = getSelectedVieneuConfig();
  const firstSelected =
    studio.cards.find(
      (c) => c.selected !== false && (c.dialogue.trim() || c.prompt.trim())
    ) || studio.cards[0];
  const sampleText =
    firstSelected?.dialogue.trim() ||
    "Xin chào các bạn, đây là bản nghe thử giọng đọc phim và YouTube đồng nhất chuẩn phòng thu bốn mươi tám kilôhéc!";

  previewingVoice.value = true;
  try {
    const res = await request<{ ok?: boolean; audioUrl?: string; voiceLabel?: string }>(
      "/admin/vieneu/preview",
      {
        method: "POST",
        body: {
          text: sampleText,
          voiceType: cfg.voiceType,
          clonedVoiceId: cfg.clonedVoiceId,
          presetVoice: cfg.presetVoice,
          mode: String(vieneuStatus.value.settings?.vieneuMode || "v3turbo"),
          denoise: true,
          voiceSpeed: normalizeVoiceSpeed(selectedVoiceSpeed.value, 1.0),
          cardContext: firstSelected?.title || "",
        },
      }
    );
    if (res.ok && res.data?.audioUrl && previewAudioRef.value) {
      previewAudioRef.value.src = mediaUrl(res.data.audioUrl);
      previewAudioRef.value.play().catch(() => {});
      pushToast(`🔊 Đang phát thử giọng [${res.data.voiceLabel || "Clone AI 48kHz"}]!`, "success");
    }
  } finally {
    previewingVoice.value = false;
  }
}

async function dubSingleCard(card: ConsistentCard): Promise<boolean> {
  if (!guardRunnableTask()) return false;
  if (!card.filename) {
    pushToast("Ô này chưa có file Video hoàn thành để lồng giọng Clone!", "error");
    return false;
  }
  const vneuCfg = getSelectedVieneuConfig();
  const effVoice = resolveEffectiveVoiceForCard(card);
  if (effVoice.startsWith("vieneu:cloned:")) {
    vneuCfg.voiceType = "cloned";
    vneuCfg.clonedVoiceId = effVoice.slice("vieneu:cloned:".length);
  } else if (effVoice.startsWith("vieneu:preset:")) {
    vneuCfg.voiceType = "preset";
    vneuCfg.presetVoice = effVoice.slice("vieneu:preset:".length);
  }
  const cleanDialogue = card.dialogue
    .trim()
    .replace(/^["'“”]+|["'“”]+$/g, "")
    .trim();

  dubbingCardId.value = card.id;
  try {
    const res = await request<{ ok?: boolean; mediaUrl?: string; dub?: { voiceLabel?: string } }>(
      "/admin/vieneu/dub-video",
      {
        method: "POST",
        body: {
          videoFilename: card.filename,
          prompt: card.prompt || "",
          customScript: cleanDialogue,
          voiceType: vneuCfg.voiceType,
          clonedVoiceId: vneuCfg.clonedVoiceId,
          presetVoice: vneuCfg.presetVoice,
          mode: String(vieneuStatus.value.settings?.vieneuMode || "v3turbo"),
          denoise: true,
          continuousFlow: true,
          bgmMode: vneuCfg.keepBgm ? "auto_bgm" : "mute_ai",
          bgmTrackId: String(vieneuStatus.value.settings?.vieneuBgmTrackId || "aff_bright_upbeat"),
          keepBgm: vneuCfg.keepBgm,
          bgmVolume: Number(vieneuStatus.value.settings?.vieneuBgmVolume ?? 0.24),
          voiceSpeed: normalizeVoiceSpeed(selectedVoiceSpeed.value, 1.0),
          syncSource: "auto",
        },
      }
    );
    if (res.ok && res.data?.ok) {
      card.mediaUrl =
        res.data.mediaUrl || `${card.mediaUrl.split("?")[0]}?vneu=${Date.now()}`;
      card.vieneuVoiceDubbed = true;
      card.vieneuVoiceLabel = res.data.dub?.voiceLabel || "Giọng Clone AI";
      scheduleSaveState();
      pushToast(`🎙️ Đã lồng giọng [${card.vieneuVoiceLabel}] vào [${card.title}] thành công!`, "success");
      return true;
    }
    return false;
  } finally {
    dubbingCardId.value = "";
  }
}

async function dubAllDoneCards() {
  if (!guardRunnableTask()) return;
  const doneCards = studio.cards.filter(
    (c) => c.filename && c.status === "done" && !activeCardIds.has(c.id)
  );
  const selectedDone = doneCards.filter((c) => c.selected !== false);
  const targets = selectedDone.length > 0 ? selectedDone : doneCards;
  if (!targets.length) {
    pushToast("Chưa có Ô Video nào đã tạo xong để lồng giọng Clone AI!", "error");
    return;
  }
  dubbingAllDone.value = true;
  let okCount = 0;
  try {
    for (let i = 0; i < targets.length; i += 1) {
      dubbingAllLabel.value = `⏳ Đang lồng giọng ${i + 1}/${targets.length} Ô...`;
      const ok = await dubSingleCard(targets[i]);
      if (ok) okCount += 1;
    }
    pushToast(
      `🎙️ Đã lồng Giọng Clone AI 48kHz hoàn tất cho ${okCount}/${targets.length} Ô Video Đồng Nhất!`,
      "success"
    );
  } finally {
    dubbingAllDone.value = false;
  }
}

// Master Cast & Character Profiles
function addEmptyCharacterProfile() {
  const idx = studio.masterAssets.characters.length;
  const defaultVoices = ["male_north", "female_north", "male_young", "female_young", "elder_warm", "child_cute"];
  studio.masterAssets.characters.push(
    normalizeMasterCharacterProfile(
      {
        charName: `Nhân vật ${idx + 1}`,
        personality: "",
        voice: defaultVoices[idx % defaultVoices.length],
        voiceNote: "",
      },
      idx,
      studio.settings.voice
    )
  );
  scheduleSaveState();
  pushToast(`👤 Đã thêm Hồ sơ NV${idx + 1} — Hãy nhập Tên, Tính cách, chọn Giọng riêng và gắn Ảnh tham chiếu!`, "info");
}

function compileBibleFromProfiles() {
  const compiled = compiledBibleText.value;
  if (!compiled) {
    pushToast("Hãy thêm Hồ sơ Nhân vật hoặc tải +Ảnh NV Tham Chiếu trước!", "error");
    return;
  }
  studio.settings.characterBible = compiled;
  scheduleSaveState();
  pushToast("🪄 Đã tổng hợp Hồ sơ khóa nhận diện từng Nhân vật vào [CHARACTERS Description]!", "success");
}

function syncMasterToAllCards() {
  normalizeMasterRegistry();
  if (!studio.settings.characterBible.trim() && compiledBibleText.value) {
    studio.settings.characterBible = compiledBibleText.value;
  }
  let synced = 0;
  for (const c of studio.cards) {
    if (activeCardIds.has(c.id)) continue;
    c.aspectRatio = studio.settings.aspectRatio || "16:9";
    c.duration = studio.settings.duration || "10s";
    c.quality = studio.settings.quality || "2K";
    if (!c._hasExplicitSceneVoice) c.voice = "auto_character";
    synced += 1;
  }
  scheduleSaveState();
  pushToast(`🔄 Đã đồng bộ Hồ sơ Nhân vật, Bối cảnh, Khóa mạch nối & Thông số xuống ${synced} Ô Video!`, "success");
}

function onMasterCharVoiceChange(ch: MasterCharacterProfile) {
  scheduleSaveState();
  const lbl = getConsistentVoiceDisplayLabel(
    ch.voice,
    true,
    vieneuStatus.value.clonedVoices || []
  );
  pushToast(`🎙️ Đã khóa giọng [${lbl}] cho ${ch.code} (${ch.charName})!`, "info");
}

function triggerReplaceCharPhoto(idx: number) {
  pendingReplaceCharIdx = idx;
  replaceCharPhotoInputRef.value?.click();
}

async function onReplaceCharPhotoSelected(e: Event) {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  const idx = pendingReplaceCharIdx;
  pendingReplaceCharIdx = -1;
  if (!file || idx < 0) return;
  const refObj = await fileToImageRef(file, "character");
  const target = studio.masterAssets.characters[idx];
  if (target) {
    target.b64 = refObj.b64;
    target.dataUrl = refObj.dataUrl;
    target.mime = refObj.mime;
    target.name = refObj.name;
    if (!target.charName || /^Nhân vật \d+$/i.test(target.charName)) {
      target.charName = deriveFriendlyAssetName(refObj.name, target.charName || `Nhân vật ${idx + 1}`);
    }
    scheduleSaveState();
    pushToast(`📷 Đã gắn ảnh tham chiếu khóa nhận diện cho ${target.code} (${target.charName})!`, "success");
  }
}

async function handleMasterCastFiles(files: File[], kind: "char" | "bg") {
  if (!files.length) return;
  const objs = await Promise.all(
    files.map((f) => fileToImageRef(f, kind === "bg" ? "background" : "character"))
  );
  if (kind === "bg") {
    const startLen = studio.masterAssets.backgrounds.length;
    const added = objs.map((obj, i) => normalizeMasterBackgroundProfile(obj, startLen + i));
    studio.masterAssets.backgrounds.push(...added);
    pushToast(
      `🏞️ Đã thêm ${added.length} Ảnh Bối Cảnh Tham Chiếu (${added.map((b) => b.code).join(", ")})!`,
      "success"
    );
  } else {
    const startLen = studio.masterAssets.characters.length;
    const added = objs.map((obj, i) =>
      normalizeMasterCharacterProfile(obj, startLen + i, studio.settings.voice)
    );
    studio.masterAssets.characters.push(...added);
    pushToast(
      `👥 Đã thêm ${added.length} Hồ sơ Nhân vật Tham Chiếu (${added.map((c) => `${c.code}: ${c.charName}`).join(", ")})!`,
      "success"
    );
  }
  scheduleSaveState();
}

async function onMasterCharFilesSelected(e: Event) {
  const input = e.target as HTMLInputElement;
  const files = Array.from(input.files || []);
  input.value = "";
  await handleMasterCastFiles(files, "char");
}

async function onMasterBgFilesSelected(e: Event) {
  const input = e.target as HTMLInputElement;
  const files = Array.from(input.files || []);
  input.value = "";
  await handleMasterCastFiles(files, "bg");
}

async function onMasterDrop(e: DragEvent) {
  masterDragOver.value = false;
  const files = Array.from(e.dataTransfer?.files || []).filter(
    (f) => !f.type || f.type.startsWith("image/")
  );
  await handleMasterCastFiles(files, "char");
}

function removeMasterAsset(kind: "char" | "bg", idx: number) {
  if (kind === "bg") {
    const [removed] = studio.masterAssets.backgrounds.splice(idx, 1);
    if (removed?.id) {
      for (const c of studio.cards) {
        if (c.selectedBackgroundId === removed.id) c.selectedBackgroundId = "ALL";
      }
    }
  } else {
    const [removed] = studio.masterAssets.characters.splice(idx, 1);
    if (removed?.id) {
      for (const c of studio.cards) {
        c.selectedCharacterIds = c.selectedCharacterIds.filter((id) => id !== removed.id);
      }
    }
  }
  normalizeMasterRegistry();
  scheduleSaveState();
}

// Per-Card Director Controls
function onCardCharSelectChange(card: ConsistentCard, val: string) {
  if (val === "MULTI") return;
  if (val === "ALL") card.selectedCharacterIds = [];
  else if (val === "NONE") card.selectedCharacterIds = ["NONE"];
  else card.selectedCharacterIds = [val];
  card.characterLabel = getCardResolvedCharacterSummary(card);
  if (!card._hasExplicitSceneVoice) card.voice = "auto_character";
  scheduleSaveState();
}

function toggleCardCharacterChip(card: ConsistentCard, charId: string) {
  const allIds = studio.masterAssets.characters.map((ch) => ch.id);
  let cur = card.selectedCharacterIds.filter((id) => allIds.includes(id));
  const isNone = card.selectedCharacterIds.includes("NONE");
  if (isNone) {
    cur = [charId];
  } else if (cur.length === 0) {
    cur = allIds.filter((id) => id !== charId);
    if (!cur.length) cur = ["NONE"];
  } else if (cur.includes(charId)) {
    cur = cur.filter((id) => id !== charId);
    if (!cur.length) cur = ["NONE"];
  } else {
    cur = [...cur, charId];
    if (cur.length === allIds.length) cur = [];
  }
  card.selectedCharacterIds = cur;
  card.characterLabel = getCardResolvedCharacterSummary(card);
  scheduleSaveState();
}

function onCardVoiceChange(card: ConsistentCard, val: string) {
  card.voice = val;
  card._hasExplicitSceneVoice = val !== "auto_character";
  scheduleSaveState();
}

function triggerAddCardExtraImg(cardId: string) {
  pendingCardExtraImgId = cardId;
  cardSingleImgInputRef.value?.click();
}

async function onCardExtraImgsSelected(e: Event) {
  const input = e.target as HTMLInputElement;
  const files = Array.from(input.files || []);
  input.value = "";
  const card = studio.cards.find((c) => c.id === pendingCardExtraImgId);
  pendingCardExtraImgId = "";
  if (!card || !files.length) return;
  const objs = await Promise.all(files.map((f) => fileToImageRef(f, "character")));
  card.characterImages.push(...objs);
  scheduleSaveState();
}

function removeCardExtraRef(card: ConsistentCard, kind: "char" | "bg", idx: number) {
  if (kind === "bg") card.backgroundImages.splice(idx, 1);
  else card.characterImages.splice(idx, 1);
  scheduleSaveState();
}

function onCardPromptPaste(e: ClipboardEvent) {
  const pasted = String(e.clipboardData?.getData("text") || "").trim();
  if (
    pasted &&
    /\[\s*CHARACTERS?\s+Description\s*\]/i.test(pasted) &&
    /(?:^|\n)\s*SCENE\s+1\s*:/i.test(pasted) &&
    /(?:^|\n)\s*SCENE\s+2\s*:/i.test(pasted)
  ) {
    const parsed = parseClientDiversePromptsToCards(pasted, "auto", studio.settings.voice);
    if (parsed.cards.length >= 2) {
      e.preventDefault();
      applyIncomingCards(parsed.cards, {
        characterBible: parsed.characterBible,
        characterProfiles: parsed.characterProfiles,
        append: false,
        autoRun: false,
      });
    }
  }
}

// Card CRUD & Reorder
function addConsistentCard() {
  const nextNum = studio.cards.length + 1;
  studio.cards.push(
    createCardObj(
      {
        prompt: "",
        continuityBridge:
          nextNum > 1
            ? `Mở đầu khớp 100% khung hình cuối SCENE ${nextNum - 1} -> Cuối cảnh chuyển mượt sang cảnh tiếp theo`
            : "",
      },
      nextNum
    )
  );
  studio.settings.filterStatus = "all";
  scheduleSaveState();
  pushToast(`➕ Đã thêm SCENE ${studio.cards.length}!`, "info");
}

function moveCard(idx: number, delta: number) {
  const nextIdx = idx + delta;
  if (nextIdx < 0 || nextIdx >= studio.cards.length) return;
  const arr = [...studio.cards];
  [arr[idx], arr[nextIdx]] = [arr[nextIdx], arr[idx]];
  studio.cards = arr;
  scheduleSaveState();
}

function insertCardAfter(idx: number) {
  const src = studio.cards[idx];
  const cloned = createCardObj(
    {
      prompt: "",
      selectedCharacterIds: src?.selectedCharacterIds ? [...src.selectedCharacterIds] : [],
      characterLabel: src?.characterLabel || "",
      selectedBackgroundId: src?.selectedBackgroundId || "ALL",
      backgroundNote: src?.backgroundNote || "",
      voice: src?.voice || "auto_character",
      _hasExplicitSceneVoice: src?._hasExplicitSceneVoice,
      continuityBridge: `Mở đầu khớp 100% khung hình cuối SCENE ${Math.max(1, idx + 1)} -> Cuối cảnh...`,
      aspectRatio: src?.aspectRatio,
      duration: src?.duration,
      quality: src?.quality,
      characterImages: src?.characterImages,
      backgroundImages: src?.backgroundImages,
    },
    idx + 2
  );
  studio.cards.splice(idx + 1, 0, cloned);
  scheduleSaveState();
}

function purgeDeletedMediaOnServer(filenames: string[]) {
  const clean = filenames.filter(Boolean);
  if (!clean.length) return;
  request("/admin/media/delete-batch", {
    method: "POST",
    body: { filenames: clean },
    silentError: true,
  }).catch(() => {});
}

function deleteSingleCard(cardId: string) {
  const card = studio.cards.find((c) => c.id === cardId);
  if (card) cancelConsistentCards([card], true);
  const remaining = studio.cards.filter((c) => c.id !== cardId);
  studio.cards = remaining.length ? remaining : [createCardObj({ prompt: "" }, 1)];
  scheduleSaveState();
  if (card?.filename) purgeDeletedMediaOnServer([card.filename]);
}

function deleteSelectedCards() {
  const selected = studio.cards.filter((c) => c.selected !== false);
  if (!selected.length) {
    pushToast("Vui lòng tích chọn ☑ các Ô Video Đồng Nhất cần xóa hàng loạt!", "error");
    return;
  }
  cancelConsistentCards(selected, true);
  const removeSet = new Set(selected.map((c) => c.id));
  const remaining = studio.cards.filter((c) => !removeSet.has(c.id));
  const mergedFilename = !remaining.length ? studio.lastMergedFilm?.filename : "";
  if (!remaining.length) studio.lastMergedFilm = null;
  studio.cards = remaining.length ? remaining : [createCardObj({ prompt: "" }, 1)];
  scheduleSaveState();
  purgeDeletedMediaOnServer([
    ...selected.map((c) => c.filename).filter(Boolean),
    ...(mergedFilename ? [mergedFilename] : []),
  ]);
  pushToast(`🗑 Đã xóa hàng loạt ${selected.length} Ô Video Đồng Nhất đã chọn.`, "info");
}

function clearAllConsistentCards() {
  const removed = studio.cards.filter((c) => !activeCardIds.has(c.id));
  const running = studio.cards.filter((c) => activeCardIds.has(c.id));
  const mergedFilename = !running.length ? studio.lastMergedFilm?.filename : "";
  studio.cards = running.length ? running : [createCardObj({ prompt: "" }, 1)];
  if (!running.length) studio.lastMergedFilm = null;
  scheduleSaveState();
  purgeDeletedMediaOnServer([
    ...removed.map((c) => c.filename).filter(Boolean),
    ...(mergedFilename ? [mergedFilename] : []),
  ]);
  pushToast("🧹 Đã làm mới bảng Ô Video Đồng Nhất!", "info");
}

// Frame Extraction & Generation Engine
async function extractLastFrame(prevCard: ConsistentCard, silent = true): Promise<LastFrameCache | null> {
  if (!prevCard.filename) return null;
  if (prevCard._lastFrameObj?.b64 && prevCard._lastFrameForFile === prevCard.filename) {
    return prevCard._lastFrameObj;
  }
  const res = await request<{ ok?: boolean; b64?: string; mime?: string; dataUrl?: string }>(
    "/admin/consistent/extract-last-frame",
    {
      method: "POST",
      body: { filename: prevCard.filename },
      silentError: silent,
    }
  );
  if (res.ok && res.data?.b64) {
    const mime = res.data.mime || "image/jpeg";
    const frameObj: LastFrameCache = {
      b64: res.data.b64,
      mime,
      dataUrl: res.data.dataUrl || `data:${mime};base64,${res.data.b64}`,
      name: `last_frame_${prevCard.filename}.jpg`,
    };
    prevCard._lastFrameObj = frameObj;
    prevCard._lastFrameForFile = prevCard.filename;
    return frameObj;
  }
  return null;
}

async function grabPrevFrameForCard(realIdx: number, cardId: string) {
  if (!guardRunnableTask()) return;
  const prevCard = studio.cards[realIdx - 1];
  if (!prevCard?.filename) {
    pushToast(`SCENE ${realIdx} chưa có file Video hoàn thành để trích xuất Frame cuối!`, "error");
    return;
  }
  grabbingFrameCardId.value = cardId;
  try {
    delete prevCard._lastFrameObj;
    const frame = await extractLastFrame(prevCard, false);
    if (frame?.dataUrl) {
      pushToast(
        `🔗 Đã trích xuất & khóa Frame cuối thật của SCENE ${realIdx} làm mở đầu SCENE ${realIdx + 1}!`,
        "success"
      );
    }
  } finally {
    grabbingFrameCardId.value = "";
  }
}

function resolveLockedCharImagesForCard(card: ConsistentCard) {
  const selectedMaster = studio.settings.characterLockEnabled
    ? getSelectedCharactersForCard(card)
    : [];
  const sourceList = [...selectedMaster, ...(card.characterImages || [])];
  const seen = new Set<string>();
  const out: Array<{ b64: string; mime: string; name: string }> = [];
  for (const img of sourceList) {
    const b64 = extractRefBase64Safe(img);
    if (!b64) continue;
    const sig = `${b64.slice(0, 120)}:${b64.length}`;
    if (seen.has(sig)) continue;
    seen.add(sig);
    const ch = img as Partial<MasterCharacterProfile>;
    out.push({
      b64,
      mime: img.mime || "image/png",
      name: ch.charName ? `${ch.code}_${ch.charName}.png` : img.name || "locked_character.png",
    });
  }
  return out;
}

function resolveLockedBgImagesForCard(card: ConsistentCard) {
  const bgId = String(card.selectedBackgroundId || "ALL");
  const pickedMaster =
    bgId === "NONE"
      ? []
      : bgId !== "ALL" && bgId !== "CUSTOM"
      ? studio.masterAssets.backgrounds.filter((b) => b.id === bgId)
      : studio.masterAssets.backgrounds;
  const seen = new Set<string>();
  const out: Array<{ b64: string; mime: string; name: string }> = [];
  for (const img of [...pickedMaster, ...(card.backgroundImages || [])]) {
    const b64 = extractRefBase64Safe(img);
    if (!b64) continue;
    const sig = `${b64.slice(0, 120)}:${b64.length}`;
    if (seen.has(sig)) continue;
    seen.add(sig);
    const bg = img as Partial<MasterBackgroundProfile>;
    out.push({
      b64,
      mime: img.mime || "image/png",
      name: bg.bgName ? `${bg.code}_${bg.bgName}.png` : img.name || "bg.png",
    });
  }
  return out;
}

async function runSingleCard(card: ConsistentCard) {
  if (activeCardIds.has(card.id)) return;
  if (!card.prompt.trim() && !card.dialogue.trim()) {
    card.status = "error";
    card.error = "Ô này chưa có nội dung Prompt hoặc Lời thoại.";
    return;
  }

  activeCardIds.add(card.id);
  chromeBusyCardIds.add(card.id);
  card.status = "running";
  card._startedAt = Date.now();
  card.progressPct = 10;
  card.progressText = "Đang khởi tạo cảnh đồng nhất...";
  card.error = "";
  delete card._lastFrameObj;
  delete card._lastFrameForFile;

  try {
    const cardIdx = Math.max(0, studio.cards.findIndex((x) => x.id === card.id));
    const prevCard = cardIdx > 0 ? studio.cards[cardIdx - 1] : null;

    let continuityBridgeImage: { b64: string; mime: string; name: string } | null = null;
    if (studio.settings.continuityLockEnabled && cardIdx > 0 && prevCard?.filename) {
      card.progressText = `🔗 Đang khóa Frame cuối SCENE ${cardIdx} làm mở đầu SCENE ${cardIdx + 1}...`;
      const extracted = await extractLastFrame(prevCard, true);
      if (extracted?.b64) {
        continuityBridgeImage = {
          b64: extracted.b64,
          mime: extracted.mime,
          name: extracted.name,
        };
      }
    }

    const lockedCharsPayload = resolveLockedCharImagesForCard(card);
    const lockedBgsPayload = resolveLockedBgImagesForCard(card);
    const effectiveVoice = resolveEffectiveVoiceForCard(card);
    const voiceSpeedNum = normalizeVoiceSpeed(selectedVoiceSpeed.value, 1.0);

    const finalPrompt = buildContinuityLockedCardPrompt({
      card,
      cardIndex: cardIdx,
      totalCards: studio.cards.length,
      prevCard,
      settings: studio.settings,
      selectedChars: getSelectedCharactersForCard(card),
      effectiveVoice,
      resolvedBgSummary: getCardResolvedBackgroundSummary(card),
      resolvedCharSummary: getCardResolvedCharacterSummary(card),
      charCount: lockedCharsPayload.length,
      bgCount: lockedBgsPayload.length,
      hasContinuityFrame: Boolean(continuityBridgeImage),
      voiceSpeed: voiceSpeedNum,
      clonedVoices: vieneuStatus.value.clonedVoices || [],
    });

    const autoCloneVoice =
      effectiveVoice.startsWith("vieneu:") || Boolean(studio.settings.autoCloneVoice);
    const vneuCfg = getSelectedVieneuConfig();
    if (effectiveVoice.startsWith("vieneu:cloned:")) {
      vneuCfg.voiceType = "cloned";
      vneuCfg.clonedVoiceId = effectiveVoice.slice("vieneu:cloned:".length);
    } else if (effectiveVoice.startsWith("vieneu:preset:")) {
      vneuCfg.voiceType = "preset";
      vneuCfg.presetVoice = effectiveVoice.slice("vieneu:preset:".length);
    }

    const csCleanTitle = extractCleanClientVietnameseTitle({
      prompt: card.shortTitle || card.prompt || card.dialogue || "",
      expect: "video",
      sourceView: "consistent",
    });
    const cardRunFolder =
      card.runFolder ||
      buildClientRunFolderTag(studio.settings.runFolderName, "Video Đồng Nhất");
    card.runFolder = cardRunFolder;

    const cleanCardDialogue = card.dialogue
      .trim()
      .replace(/^["'“”]+|["'“”]+$/g, "")
      .trim();

    const startRes = await request<{ jobId?: string; error?: string }>("/admin/generate", {
      method: "POST",
      body: {
        async: true,
        mode: "video",
        rowId: card.id,
        orderIndex: cardIdx + 1,
        totalCount: studio.cards.length,
        outputTitle: csCleanTitle,
        runFolder: cardRunFolder,
        enableSubtitles: studio.settings.enableSubtitles,
        subtitleFont: studio.settings.subtitleFont,
        subtitleStyle: studio.settings.subtitleStyle,
        sourceView: "consistent",
        prompt: finalPrompt,
        aspectRatio: card.aspectRatio || "16:9",
        duration: card.duration || studio.settings.duration || "10s",
        quality: card.quality || "2K",
        voice: effectiveVoice,
        accountId: card.accountId || selectedAccountId.value || "",
        maxConcurrency: studio.settings.maxConcurrency || 4,
        vieneuAutoCloneVoice: autoCloneVoice,
        vieneuVoiceType: vneuCfg.voiceType,
        vieneuClonedVoiceId: vneuCfg.clonedVoiceId,
        vieneuPresetVoice: vneuCfg.presetVoice,
        vieneuCustomScript: cleanCardDialogue,
        vieneuKeepBgm: vneuCfg.keepBgm,
        vieneuBgmMode: vneuCfg.keepBgm ? "auto_bgm" : "mute_ai",
        vieneuBgmTrackId: String(vieneuStatus.value.settings?.vieneuBgmTrackId || "aff_bright_upbeat"),
        vieneuBgmVolume: Number(vieneuStatus.value.settings?.vieneuBgmVolume ?? 0.24),
        vieneuVoiceSpeed: voiceSpeedNum,
        voiceSpeed: voiceSpeedNum,
        vieneuContinuousFlow: true,
        characterImages: lockedCharsPayload,
        backgroundImages: lockedBgsPayload,
        continuityBridgeImage,
      },
    });

    if (!startRes.ok || !startRes.data?.jobId) {
      throw new Error(startRes.error || startRes.data?.error || "Không khởi tạo được tiến trình tạo Ô Video");
    }

    const jobId = startRes.data.jobId;
    let finished: Record<string, unknown> | null = null;
    const deadline = Date.now() + 45 * 60 * 1000;

    while (Date.now() < deadline) {
      if (card._cancelRequested || !studio.cards.some((x) => x.id === card.id)) return;
      await new Promise((r) => setTimeout(r, 1500));
      if (card._cancelRequested || !studio.cards.some((x) => x.id === card.id)) return;

      const poll = await request<{
        status?: string;
        progress?: number;
        progress_text?: string;
        chrome_slot_released?: boolean;
        raw_media_url?: string;
        raw_filename?: string;
        account_name?: string;
        result?: Record<string, unknown>;
        error?: string;
      }>(`/admin/generate/job/${encodeURIComponent(jobId)}`, { silentError: true });

      if (!poll.ok) {
        if (poll.status === 404) {
          throw new Error("Tiến trình tạo cảnh trên máy chủ đã bị ngắt hoặc hết hạn");
        }
        continue;
      }
      const job = poll.data || {};
      if (card._cancelRequested || job.status === "cancelled") return;

      if (job.chrome_slot_released && chromeBusyCardIds.has(card.id)) {
        chromeBusyCardIds.delete(card.id);
        pumpQueue();
      }
      if (job.raw_media_url && !card.mediaUrl) {
        card.mediaUrl = job.raw_media_url;
        if (job.raw_filename) card.filename = job.raw_filename;
      }
      if (job.account_name) card.accountName = job.account_name;
      if (job.status === "running") {
        card.progressPct = Math.max(10, Number(job.progress || 18));
        card.progressText = job.progress_text || "Đang dựng Video trên Muse.ai...";
      } else if (job.status === "done") {
        finished = job.result || null;
        break;
      } else if (job.status === "error") {
        throw new Error(job.error || "Tạo cảnh thất bại");
      }
    }

    if (!finished || !finished.mediaUrl) {
      throw new Error("Quá thời gian chờ hoặc chưa nhận được file Video.");
    }

    delete card._explicitReset;
    card.status = "done";
    card.mediaUrl = String(finished.mediaUrl);
    card.filename = String(finished.filename || card.filename || "");
    card.runFolder = String(finished.runFolder || card.runFolder || "");
    card.accountName = String(finished.accountName || card.accountName || "");
    card.vieneuVoiceDubbed = Boolean(finished.vieneuVoiceDubbed);
    const vInfo = finished.vieneuVoiceInfo as { voiceLabel?: string } | undefined;
    card.vieneuVoiceLabel = vInfo?.voiceLabel || card.vieneuVoiceLabel || "";
    card.subtitled = Boolean(finished.subtitled);
    card.progressPct = 100;
    card.progressText = "Hoàn thành";
    card.error = "";

    if (studio.settings.continuityLockEnabled && card.filename) {
      extractLastFrame(card, true).catch(() => {});
    }
    pushToast(
      `🎬 Đã hoàn thành [${card.title || "Ô Video Đồng Nhất"}]${
        continuityBridgeImage ? " · 🔗 Đã khớp mạch nối Frame cuối" : ""
      }${card.vieneuVoiceDubbed ? ` · 🎙️ ${card.vieneuVoiceLabel || "Đã lồng Giọng Clone"}` : ""}!`,
      "success"
    );
  } catch (err) {
    if (card._cancelRequested || !studio.cards.some((x) => x.id === card.id)) return;
    card.status = "error";
    card.error = formatCleanClientError(err instanceof Error ? err.message : "Lỗi tạo Video");
  } finally {
    card._cancelRequested = false;
    chromeBusyCardIds.delete(card.id);
    activeCardIds.delete(card.id);
    scheduleSaveState();
    pumpQueue();
  }
}

function pumpQueue() {
  for (const busyId of Array.from(chromeBusyCardIds)) {
    if (!activeCardIds.has(busyId)) chromeBusyCardIds.delete(busyId);
  }
  const strictFrameChain =
    studio.settings.continuityLockEnabled && studio.settings.continuityMode === "strict_frame_chain";
  const maxConc = Math.max(1, Math.min(16, Number(studio.settings.maxConcurrency) || 4));

  while (
    chromeBusyCardIds.size < maxConc &&
    activeCardIds.size < maxConc + 10 &&
    activeQueue.length > 0
  ) {
    let pickIdx = -1;
    for (let qIdx = 0; qIdx < activeQueue.length; qIdx += 1) {
      const candId = activeQueue[qIdx];
      const cIdx = studio.cards.findIndex((c) => c.id === candId);
      const cand = cIdx >= 0 ? studio.cards[cIdx] : null;
      if (!cand || cand.status !== "queued") {
        activeQueue.splice(qIdx, 1);
        qIdx -= 1;
        continue;
      }
      if (strictFrameChain && cIdx > 0) {
        const prev = studio.cards[cIdx - 1];
        const prevBusy =
          prev &&
          (prev.status === "running" ||
            prev.status === "queued" ||
            activeCardIds.has(prev.id));
        if (prevBusy) {
          cand.progressText = `⛓️ Chờ Frame cuối SCENE ${cIdx}...`;
          continue;
        }
      }
      pickIdx = qIdx;
      break;
    }
    if (pickIdx < 0) break;
    const [nextId] = activeQueue.splice(pickIdx, 1);
    const card = studio.cards.find((c) => c.id === nextId);
    if (card && card.status === "queued") {
      runSingleCard(card);
    }
  }
}

async function enqueueCards(cardsToRun: ConsistentCard[]) {
  if (!guardRunnableTask()) return;
  const valid = cardsToRun.filter(
    (c) => (c.prompt.trim() || c.dialogue.trim()) && !activeCardIds.has(c.id)
  );
  if (!valid.length) {
    pushToast("Vui lòng nhập nội dung Prompt hoặc Lời thoại cho các Ô cần tạo!", "error");
    return;
  }
  const maxConc = Math.max(1, Math.min(16, Number(studio.settings.maxConcurrency) || 4));
  await request("/admin/settings", {
    method: "POST",
    body: { maxConcurrency: maxConc },
    silentError: true,
  });
  const batchRunFolder = buildClientRunFolderTag(
    studio.settings.runFolderName,
    "Video Đồng Nhất"
  );
  for (const c of valid) {
    c._cancelRequested = false;
    if (c.status === "done") c._explicitReset = true;
    c.runFolder = batchRunFolder;
    if (!activeQueue.includes(c.id)) {
      c.status = "queued";
      c.error = "";
      activeQueue.push(c.id);
    }
  }
  pumpQueue();
}

async function runSelectedCards() {
  const selected = studio.cards.filter((c) => c.selected !== false);
  if (!selected.length) {
    pushToast("Chưa có Ô nào được tích chọn ☑! Hãy tích chọn các Ô cần chạy trước.", "error");
    return;
  }
  let targets = selected.filter(
    (c) =>
      !activeCardIds.has(c.id) &&
      c.status !== "queued" &&
      (c.status !== "done" || !c.mediaUrl) &&
      (c.prompt.trim() || c.dialogue.trim())
  );
  if (!targets.length) {
    targets = selected.filter(
      (c) =>
        !activeCardIds.has(c.id) &&
        c.status !== "queued" &&
        (c.prompt.trim() || c.dialogue.trim())
    );
  }
  await enqueueCards(targets);
}

async function runAllCards() {
  let targets = studio.cards.filter(
    (c) =>
      !activeCardIds.has(c.id) &&
      c.status !== "queued" &&
      (c.status !== "done" || !c.mediaUrl) &&
      (c.prompt.trim() || c.dialogue.trim())
  );
  if (!targets.length) {
    targets = studio.cards.filter(
      (c) =>
        !activeCardIds.has(c.id) &&
        c.status !== "queued" &&
        (c.prompt.trim() || c.dialogue.trim())
    );
  }
  await enqueueCards(targets);
}

function cancelConsistentCards(explicitCards?: ConsistentCard[], silent = false) {
  let toCancel: ConsistentCard[] = [];
  if (Array.isArray(explicitCards)) {
    toCancel = explicitCards.filter(
      (c) => c.status === "running" || c.status === "queued" || activeCardIds.has(c.id)
    );
  } else {
    const allBusy = studio.cards.filter(
      (c) => c.status === "running" || c.status === "queued" || activeCardIds.has(c.id)
    );
    const selectedBusy = allBusy.filter((c) => c.selected !== false);
    toCancel =
      selectedBusy.length > 0 && selectedBusy.length < allBusy.length ? selectedBusy : allBusy;
  }
  if (!toCancel.length) {
    if (!silent) pushToast("Hiện không có Ô Video Đồng Nhất nào đang chạy hoặc trong hàng chờ để hủy.", "info");
    return;
  }
  const cancelSet = new Set(toCancel.map((c) => c.id));
  for (let i = activeQueue.length - 1; i >= 0; i -= 1) {
    if (cancelSet.has(activeQueue[i])) activeQueue.splice(i, 1);
  }
  for (const c of toCancel) {
    c._cancelRequested = true;
    activeCardIds.delete(c.id);
    chromeBusyCardIds.delete(c.id);
    c.status = c.mediaUrl ? "done" : "idle";
    c.progressPct = c.mediaUrl ? 100 : 0;
    c.progressText = c.mediaUrl ? "Hoàn thành" : "";
    c.error = "";
  }
  request("/admin/generate/cancel", {
    method: "POST",
    body: { rowIds: Array.from(cancelSet) },
    silentError: true,
  }).catch(() => {});
  pumpQueue();
  scheduleSaveState();
  if (!silent) pushToast(`⏹ Đã hủy tạo ${toCancel.length} Ô Video Đồng Nhất!`, "info");
}

// Merge Film & Downloads
async function mergeConsistentFilm() {
  if (!guardRunnableTask()) return;
  const doneCards = studio.cards.filter((c) => c.status === "done" && c.filename);
  if (doneCards.length < 2) {
    pushToast("Cần ít nhất 2 Ô Video đã hoàn thành để ghép thành 1 Phim / Video YouTube dài!", "error");
    return;
  }
  const { enableSubtitles, subtitleFont, subtitleStyle } = studio.settings;
  const mergeRunFolder = buildClientRunFolderTag(
    studio.settings.runFolderName,
    "Phim Đồng Nhất"
  );
  mergingFilm.value = true;
  mergingFilmLabel.value = enableSubtitles
    ? `⏳ Đang ghép ${doneCards.length} Ô & phụ đề CapCut (${subtitleFont})...`
    : `⏳ Đang ghép ${doneCards.length} Ô thành Phim...`;

  try {
    const res = await request<{
      filename?: string;
      mediaUrl?: string;
      mergedCount?: number;
      size?: number;
      subtitled?: boolean;
      subtitleSkippedNoVoice?: boolean;
    }>("/admin/consistent/merge-film", {
      method: "POST",
      body: {
        filenames: doneCards.map((c) => c.filename),
        aspectRatio: studio.settings.aspectRatio || "16:9",
        title: `Phim Đồng Nhất (${doneCards.length} Cảnh)`,
        runFolder: mergeRunFolder,
        enableSubtitles,
        subtitleFont,
        subtitleStyle,
      },
    });
    if (res.ok && res.data?.mediaUrl) {
      const mergedCount = res.data.mergedCount || doneCards.length;
      studio.lastMergedFilm = {
        filename: res.data.filename || "film.mp4",
        mediaUrl: res.data.mediaUrl,
        mergedCount,
        size: res.data.size,
        title: `Phim Đồng Nhất (${mergedCount} Cảnh)${
          res.data.subtitled ? ` · 📝 Phụ đề CapCut (${subtitleFont})` : ""
        }`,
        subtitled: Boolean(res.data.subtitled),
        subtitleFont,
      };
      mergedBannerHidden.value = false;
      scheduleSaveState();
      if (enableSubtitles && res.data.subtitleSkippedNoVoice) {
        pushToast(
          `🎞️ Đã ghép xong ${mergedCount} Ô (${res.data.filename}) — Các cảnh không có giọng nói Voice nên tự động không chèn phụ đề!`,
          "success"
        );
      } else {
        pushToast(
          `🎞️ Đã ghép xong ${mergedCount} Ô thành 1 Phim hoàn chỉnh (${res.data.filename})!`,
          "success"
        );
      }
    }
  } finally {
    mergingFilm.value = false;
  }
}

function downloadSingleCard(card: ConsistentCard, realIdx: number) {
  if (!card.mediaUrl) return;
  const a = document.createElement("a");
  a.href = mediaUrl(card.mediaUrl);
  a.download = buildOrderedVietnameseExportName({
    filename: card.filename,
    orderIndex: realIdx + 1,
    totalCount: studio.cards.length,
    expect: "video",
    sourceView: "consistent",
    prompt: card.shortTitle || card.prompt || "",
  });
  document.body.appendChild(a);
  a.click();
  a.remove();
}

async function downloadAllConsistentCards() {
  const ordered: Array<{ orderIndex: number; filename: string; mediaUrl: string; exportName: string }> = [];
  const film = studio.lastMergedFilm;
  if (film?.mediaUrl && film.filename) {
    ordered.push({
      orderIndex: 0,
      filename: film.filename,
      mediaUrl: film.mediaUrl,
      exportName: /^00\s*-/.test(film.filename)
        ? film.filename
        : `00 - Phim Đồng Nhất Hoàn Chỉnh (${film.mergedCount || 2} Cảnh).mp4`,
    });
  }
  studio.cards.forEach((c, idx) => {
    if (c.mediaUrl && c.filename) {
      ordered.push({
        orderIndex: idx + 1,
        filename: c.filename,
        mediaUrl: c.mediaUrl,
        exportName: buildOrderedVietnameseExportName({
          filename: c.filename,
          orderIndex: idx + 1,
          totalCount: studio.cards.length,
          expect: "video",
          sourceView: "consistent",
          prompt: c.shortTitle || c.prompt || "",
        }),
      });
    }
  });
  if (!ordered.length) {
    pushToast("Chưa có Ô Video nào hoàn thành để tải về!", "error");
    return;
  }
  ordered.sort((a, b) => a.orderIndex - b.orderIndex);
  const pick = await window.megaToolApi.chooseDownloadFolder();
  if (pick.canceled || !pick.folderPath) return;
  const exp = await window.megaToolApi.exportMediaFiles({
    files: ordered.map((o) => ({ filename: o.filename, exportName: o.exportName })),
    targetDir: pick.folderPath,
  });
  if (exp.ok) {
    pushToast(
      `⬇ Đã xuất ${exp.copied || ordered.length} file Ô Video Đồng Nhất vào thư mục đã chọn!`,
      "success"
    );
  } else {
    pushToast(exp.error || "Xuất file thất bại.", "error");
  }
}

async function openMediaFolder() {
  await window.megaToolApi.openMediaFolder();
}

// Prompt Import / Export / Sub-Component Event Handlers
async function copyFullStructuredPrompt() {
  await window.megaToolApi.copyText(currentStructuredText.value);
  pushToast(
    "📋 Đã copy trọn bộ Prompt chuẩn Format Tool ([CHARACTERS Description] + SCENE 1..N)!",
    "success"
  );
}

function openBulkPromptModal(initialText = "") {
  bulkPromptInitialText.value = initialText;
  bulkPromptModalOpen.value = true;
}

function openFormatSampleModal() {
  openBulkPromptModal(sampleFormatTemplate.value);
  pushToast("📋 Đã mở Mẫu Prompt Chuẩn Format Tool!", "info");
}

function syncIncomingProfilesToMaster(incomingProfiles: Partial<MasterCharacterProfile>[]) {
  if (!incomingProfiles.length) return;
  normalizeMasterRegistry();
  const existing = studio.masterAssets.characters;
  for (let i = 0; i < incomingProfiles.length; i += 1) {
    const p = incomingProfiles[i];
    if (!p) continue;
    const pCode = String(p.code || `NV${i + 1}`).toUpperCase();
    const pName = String(p.charName || p.name || "").trim();
    const target = existing.find(
      (ex) =>
        ex.code.toUpperCase() === pCode ||
        (pName && ex.charName.toLowerCase() === pName.toLowerCase())
    );
    if (target) {
      if (pName && (/^Nhân vật \d+$/i.test(target.charName) || !target.charName)) {
        target.charName = pName;
      }
      if (p.personality) target.personality = String(p.personality).trim();
      if (p.voice) target.voice = mapClientVoiceTextToCode(p.voice, target.voice);
      if (p.voiceNote && !target.voiceNote) target.voiceNote = String(p.voiceNote).trim();
    } else {
      existing.push(
        normalizeMasterCharacterProfile(
          {
            code: pCode,
            charName: pName || `Nhân vật ${existing.length + 1}`,
            personality: p.personality || "",
            voice: p.voice || studio.settings.voice,
            voiceNote: p.voiceNote || "",
          },
          existing.length,
          studio.settings.voice
        )
      );
    }
  }
  normalizeMasterRegistry();
}

async function applyIncomingCards(
  incomingCards: Partial<ConsistentCard>[],
  options: {
    characterBible?: string;
    characterProfiles?: Partial<MasterCharacterProfile>[];
    append?: boolean;
    autoRun?: boolean;
  } = {}
) {
  if (!incomingCards.length) {
    pushToast("Không tìm thấy phân cảnh hợp lệ để đưa vào Ô!", "error");
    return;
  }
  if (options.characterBible) {
    studio.settings.characterBible = options.characterBible;
  }
  const profilesToSync =
    options.characterProfiles && options.characterProfiles.length > 0
      ? options.characterProfiles
      : parseClientCharacterProfilesFromBible(
          options.characterBible || "",
          studio.settings.voice
        );
  if (profilesToSync.length > 0) {
    syncIncomingProfilesToMaster(profilesToSync);
  }

  const baseIdx = options.append ? studio.cards.length : 0;
  const normalized = incomingCards.map((c, idx) =>
    createCardObj(
      {
        shortTitle: c.shortTitle || c.title || "",
        title: c.title || "",
        prompt: c.prompt || "",
        characterLabel: c.characterLabel || "",
        selectedCharacterIds: c.selectedCharacterIds,
        voice: c.voice || "",
        dialogue: c.dialogue || "",
        selectedBackgroundId: c.selectedBackgroundId,
        backgroundNote: c.backgroundNote || "",
        continuityBridge: c.continuityBridge || "",
        aspectRatio: c.aspectRatio || studio.settings.aspectRatio,
        duration: c.duration || studio.settings.duration,
        quality: c.quality || studio.settings.quality,
      },
      baseIdx + idx + 1
    )
  );

  if (options.append) {
    studio.cards.push(...normalized);
  } else {
    const stillRunning = studio.cards.filter((c) => activeCardIds.has(c.id));
    studio.cards = [...stillRunning, ...normalized];
  }
  studio.settings.filterStatus = "all";
  scheduleSaveState();
  pushToast(
    `🎬 Đã nạp ${normalized.length} SCENE Đồng Nhất (gồm Nhân vật · Giọng · Thoại · Bối cảnh · Mạch nối)!`,
    "success"
  );
  if (options.autoRun) {
    await enqueueCards(normalized);
  }
}

async function onBulkPromptImport(payload: {
  rawText: string;
  splitMode: "auto" | "blank_line" | "each_line";
  append: boolean;
  autoRun: boolean;
}) {
  const parsed = parseClientDiversePromptsToCards(
    payload.rawText,
    payload.splitMode,
    studio.settings.voice
  );
  if (!parsed.cards.length) {
    pushToast("Không tách được cảnh nào từ nội dung đã dán.", "error");
    return;
  }
  bulkPromptModalOpen.value = false;
  await applyIncomingCards(parsed.cards, {
    characterBible: parsed.characterBible,
    characterProfiles: parsed.characterProfiles,
    append: payload.append,
    autoRun: payload.autoRun,
  });
}

async function onTopPromptTxtSelected(e: Event) {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;
  try {
    const txt = (await readTextFile(file)).trim();
    if (!txt) {
      pushToast("File .TXT đang trống!", "error");
      return;
    }
    const parsed = parseClientDiversePromptsToCards(txt, "auto", studio.settings.voice);
    if (!parsed.cards.length) {
      openBulkPromptModal(txt);
      pushToast(`📄 Đã đọc file [${file.name}] — Vui lòng kiểm tra và bấm Tách Vào Các Ô!`, "info");
      return;
    }
    await applyIncomingCards(parsed.cards, {
      characterBible: parsed.characterBible,
      characterProfiles: parsed.characterProfiles,
      append: false,
      autoRun: false,
    });
  } catch (err) {
    pushToast(
      `❌ Không đọc được file .TXT: ${err instanceof Error ? err.message : "Lỗi"}`,
      "error"
    );
  }
}

async function onPushPromptsFromLibrary(payload: {
  target: "batch" | "consistent" | "images";
  items: MusePromptItem[];
}) {
  if (!payload.items.length) return;
  if (payload.items.length === 1) {
    const raw = payload.items[0].promptEn || payload.items[0].prompt || "";
    if (/(?:^|\n)\s*SCENE\s+1\s*:/i.test(raw)) {
      const parsed = parseClientDiversePromptsToCards(raw, "auto", studio.settings.voice);
      if (parsed.cards.length > 0) {
        await applyIncomingCards(parsed.cards, {
          characterBible: parsed.characterBible,
          characterProfiles: parsed.characterProfiles,
          append: false,
          autoRun: false,
        });
        return;
      }
    }
  }
  const incoming: Partial<ConsistentCard>[] = payload.items.map((it) => ({
    shortTitle: it.titleVi || "",
    prompt: it.promptEn || it.prompt || "",
    aspectRatio: it.ratio || studio.settings.aspectRatio,
    duration: it.duration || studio.settings.duration,
  }));
  await applyIncomingCards(incoming, { append: true, autoRun: false });
}

// Story Studio & AI Drawer callbacks
function onStoryUpdateStylePreset(style: string) {
  if (CS_STYLE_PRESET_OPTIONS.some((o) => o.value === style)) {
    studio.settings.stylePreset = style;
    scheduleSaveState();
  }
}

function onStoryApplyHookDialogue(dialogue: string) {
  if (studio.cards[0] && !activeCardIds.has(studio.cards[0].id)) {
    studio.cards[0].dialogue = dialogue;
    scheduleSaveState();
  }
}

function onStoryApplyPacingBalance(updatedCards: Partial<ConsistentCard>[]) {
  const nonEmpty = studio.cards.filter((c) => (c.prompt || c.dialogue).trim().length > 0);
  nonEmpty.forEach((origCard, idx) => {
    const upd = updatedCards[idx];
    if (!upd || activeCardIds.has(origCard.id)) return;
    if (upd.dialogue) origCard.dialogue = upd.dialogue;
    if (upd.continuityBridge) origCard.continuityBridge = upd.continuityBridge;
    if (upd.prompt) origCard.prompt = upd.prompt;
  });
  scheduleSaveState();
}

function onUpdateSkillMode(mode: string) {
  studio.settings.skillMode = mode;
  scheduleSaveState();
}

function clearChatHistory() {
  studio.chatHistory = [];
  scheduleSaveState();
}

function appendChatMessage(msg: ConsistentChatMessage) {
  studio.chatHistory.push(msg);
  scheduleSaveState();
}

function onUpdateCharacterBible(bible: string) {
  studio.settings.characterBible = bible;
  scheduleSaveState();
}

async function onApplyExternalCards(payload: {
  cards: Partial<ConsistentCard>[];
  characterBible?: string;
  characterProfiles?: Partial<MasterCharacterProfile>[];
  autoRun: boolean;
}) {
  await applyIncomingCards(payload.cards, {
    characterBible: payload.characterBible,
    characterProfiles: payload.characterProfiles,
    append: false,
    autoRun: payload.autoRun,
  });
}

function handleBeforeUnload() {
  if (!hydrated) return;
  try {
    window.megaToolApi.flushStateBeforeClose({
      consistentStudio: buildSlimConsistentStateForDisk(studio),
    });
  } catch {
    // ignore
  }
}

onMounted(async () => {
  await Promise.all([
    loadConsistentState(),
    loadAccounts(),
    loadVieneuStatus(),
    loadMuseApiStatus(),
  ]);
  tickTimer = setInterval(() => {
    if (activeCardIds.size > 0) nowTick.value = Date.now();
  }, 1000);
  window.addEventListener("beforeunload", handleBeforeUnload);
});

onActivated(() => {
  if (localStorage.getItem("mtm_consistent_state_dirty") === "1") {
    localStorage.removeItem("mtm_consistent_state_dirty");
    if (activeCardIds.size === 0) {
      loadConsistentState().catch(() => {});
    }
  }
});

onBeforeUnmount(() => {
  if (tickTimer) clearInterval(tickTimer);
  if (saveTimer) clearTimeout(saveTimer);
  window.removeEventListener("beforeunload", handleBeforeUnload);
  handleBeforeUnload();
});
</script>
