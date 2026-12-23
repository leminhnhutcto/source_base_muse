<template>
  <div class="images-view-root">
    <!-- ==================== STUDIO TOPBAR (2 ROWS) ==================== -->
    <div class="topbar studio-topbar">
      <div class="studio-topbar-main">
        <div class="topbar-left">
          <div class="view-title">
            <span>🖼️</span>
            <span>Bảng Tạo Ảnh AI Hàng Loạt (2K / 4K)</span>
          </div>
          <div class="stat-pills">
            <span class="stat-pill">Tổng: <strong>{{ stats.total }}</strong></span>
            <span class="stat-pill accent">Đã chọn: <strong>{{ stats.selected }}</strong></span>
            <span class="stat-pill">Đang tạo: <strong>{{ stats.running }}</strong></span>
            <span class="stat-pill">Hoàn tất: <strong>{{ stats.done }}</strong></span>
          </div>
        </div>

        <div class="topbar-action-cluster primary-cluster">
          <button
            class="btn btn-primary btn-sm btn-glow-run"
            type="button"
            @click="runSelectedImagesTop"
          >
            🚀 Chạy Tạo Ảnh Hàng Loạt
          </button>
          <button
            class="btn btn-warn btn-sm"
            type="button"
            title="Hủy tạo các luồng ảnh đang chạy hoặc đang xếp hàng chờ"
            @click="cancelImageStudioRows()"
          >
            ⏹ Hủy Tạo
          </button>
          <button
            class="btn btn-soft btn-sm"
            type="button"
            title="Tải toàn bộ ảnh đã tạo xong về máy theo đúng thứ tự 01, 02, 03... và tên Tiếng Việt"
            @click="downloadAllDoneImages"
          >
            ⬇ Tải Ảnh
          </button>
          <button
            class="btn btn-soft btn-sm"
            type="button"
            title="Mở Thư Mục Lưu Video Đã Tạo trên máy tính"
            @click="openImagesFolder"
          >
            📂 Thư Mục Lưu Video Đã Tạo
          </button>
          <button
            class="btn btn-danger btn-sm"
            type="button"
            title="Xóa hàng loạt các luồng ảnh đang tích chọn"
            @click="deleteSelectedImageRows"
          >
            🗑 Xóa hàng loạt
          </button>
        </div>
      </div>

      <div class="studio-topbar-sub">
        <div class="topbar-action-cluster">
          <select
            v-model="pushToVideoRole"
            class="select-compact"
            style="width: 185px; font-weight: 700"
            title="Chọn vai trò khi chuyển toàn bộ Ảnh đã tạo sang mục Tạo Video"
          >
            <option value="product">📦 Gắn làm Ảnh SP / Mẫu</option>
            <option value="character">👤 Gắn làm Ảnh Nhân vật</option>
            <option value="background">🏞️ Gắn làm Ảnh Bối cảnh</option>
          </select>
          <button
            class="btn btn-warn btn-sm"
            type="button"
            :disabled="pushingToVideo"
            title="Chuyển toàn bộ ảnh đã tạo xong sang mục Sản xuất Video hàng loạt (Mỗi ảnh 1 Luồng ở trạng thái Chờ chạy — Chỉ chạy khi bạn bấm Chạy)"
            @click="pushAllGeneratedImagesToVideoStreams('batch')"
          >
            {{
              pushingToVideo && pushingTarget === "batch"
                ? `⏳ Đang chuyển ${pushingCount} ảnh...`
                : "🎬 Chuyển Toàn Bộ Ảnh ➔ Tạo Video (Chờ Chạy)"
            }}
          </button>
          <button
            class="btn btn-soft btn-sm"
            type="button"
            :disabled="pushingToVideo"
            title="Chuyển toàn bộ ảnh đã tạo xong sang mục Video Đồng Nhất (Mỗi ảnh 1 Ô ở trạng thái Chờ tạo — Chỉ chạy khi bạn bấm Tạo)"
            @click="pushAllGeneratedImagesToVideoStreams('consistent')"
          >
            {{
              pushingToVideo && pushingTarget === "consistent"
                ? `⏳ Đang chuyển ${pushingCount} ảnh...`
                : "🎬 Chuyển Sang Video Đồng Nhất (Chờ Chạy)"
            }}
          </button>
        </div>

        <div class="topbar-action-cluster">
          <!-- Live Muse API Quota Pill -->
          <div
            v-if="museApiQuotaUi.visible"
            class="muse-api-live-quota-pill"
            :class="`is-${museApiQuotaUi.level}`"
            title="Dung lượng còn lại của API Muse đang tạo Ảnh"
          >
            <button
              type="button"
              class="muse-api-quota-main-btn"
              @click="museApiDrawerOpen = !museApiDrawerOpen"
            >
              <span class="muse-api-quota-icon">🔑</span>
              <span class="muse-api-quota-body">
                <span class="muse-api-quota-line">
                  <strong>API Muse:</strong> {{ museApiQuotaUi.pillText }}
                </span>
                <span class="muse-api-quota-mini-track">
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

          <div
            class="run-folder-inline-group"
            title="Lưu ảnh tạo ra vào folder riêng theo tên đặt và theo ngày"
          >
            <span class="run-folder-inline-label">📁 Folder đợt chạy:</span>
            <input
              v-model="runFolderName"
              type="text"
              class="run-folder-inline-input"
              placeholder="Tên folder riêng (Theo ngày)..."
            />
          </div>
        </div>
      </div>
    </div>

    <!-- ==================== LIVE MUSE API QUOTA INLINE DRAWER ==================== -->
    <div v-if="museApiDrawerOpen" class="card muse-api-inline-drawer">
      <div class="muse-api-inline-drawer-head">
        <div class="row" style="gap: 8px">
          <strong>📊 Dung Lượng Còn Lại API Muse (Cập nhật trực tiếp khi tạo ảnh)</strong>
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

      <div
        v-if="museApiStatus.keys && museApiStatus.keys.length > 0"
        class="muse-api-quota-key-grid"
      >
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
          <div
            v-if="k.remainPct !== undefined && k.remainPct !== null"
            class="mini-progress-track"
          >
            <div
              class="mini-progress-fill"
              :style="{ width: `${Math.max(0, Math.min(100, k.remainPct))}%` }"
            />
          </div>
        </div>
      </div>
      <div v-else style="font-size: 12px; color: var(--text-muted)">
        Chưa gắn API Key Muse. Bấm <strong>⚙ Cài đặt API Key</strong> để cấu hình hoặc tiếp tục chạy qua trình duyệt Chrome.
      </div>
    </div>

    <!-- ==================== SETUP CARD ==================== -->
    <div class="card image-studio-setup-card">
      <div class="image-studio-grid">
        <!-- LEFT: MODE TABS + PRESETS + PROMPT TEXTAREA + ACTION BAR -->
        <div class="image-studio-left">
          <div class="image-mode-tabs">
            <button
              type="button"
              class="btn btn-sm"
              :class="{ active: studioMode === 'lines' }"
              @click="setStudioMode('lines')"
            >
              📝 Prompt Theo Dòng (Mỗi dòng 1 Ảnh)
            </button>
            <button
              type="button"
              class="btn btn-sm"
              :class="{ active: studioMode === 'fixed' }"
              @click="setStudioMode('fixed')"
            >
              📌 Prompt Cố Định + Nhiều SP
            </button>
            <button
              type="button"
              class="btn btn-primary btn-sm"
              style="margin-left: auto; font-weight: 800"
              title="Mở Kho Prompt Ảnh Mẫu Muse (E-Commerce, Poster, Chân Dung CCD/Sơn Dầu) & Skill Muse Image Siêu Thực"
              @click="promptLibModalOpen = true"
            >
              📚 Kho Prompt Ảnh &amp; Skill
            </button>
            <button
              type="button"
              class="btn btn-soft btn-sm"
              style="font-weight: 800"
              title="Upload file .TXT từ máy tính để nhập danh sách Prompt tạo Ảnh AI"
              @click="promptTxtInputRef?.click()"
            >
              📄 Upload .TXT Prompt
            </button>
            <input
              ref="promptTxtInputRef"
              type="file"
              accept=".txt,text/plain"
              style="display: none"
              @change="onUploadPromptTxt"
            />
          </div>

          <div class="image-preset-chips">
            <button
              v-for="preset in IMAGE_PRESETS"
              :key="preset.label"
              type="button"
              class="btn btn-soft btn-sm"
              @click="applyPreset(preset.prompt)"
            >
              {{ preset.label }}
            </button>
          </div>

          <textarea
            ref="promptTextareaRef"
            v-model="promptInput"
            class="image-studio-textarea"
            placeholder="Nhập mô tả ảnh cần tạo (Chế độ Theo dòng: mỗi dòng tạo 1 ảnh riêng · Chế độ Cố định: dùng chung 1 prompt cho nhiều ảnh Sản phẩm đính kèm)..."
          />

          <div class="image-studio-action-bar">
            <div style="display: flex; align-items: center; gap: 6px">
              <span class="field-label" style="margin: 0; white-space: nowrap">Số lượng:</span>
              <input
                v-model.number="studioCount"
                type="number"
                min="1"
                max="50"
                style="width: 64px; height: 30px; padding: 3px 7px; text-align: center; font-weight: 700"
              />
            </div>
            <button type="button" class="btn btn-soft btn-sm" @click="onAddRowsFromPrompt">
              ➕ Tạo Luồng Ảnh
            </button>
            <button type="button" class="btn btn-soft btn-sm" @click="addOneEmptyImageRow">
              + Thêm 1 Dòng
            </button>
            <button
              type="button"
              class="btn btn-primary btn-sm"
              style="margin-left: auto"
              @click="createAndRunImagesNow"
            >
              🚀 Tạo Luồng &amp; Chạy Ngay
            </button>
          </div>
        </div>

        <!-- RIGHT: SETTINGS + 3 DRAG-AND-DROP REFERENCE SLOTS -->
        <div class="image-studio-right">
          <div class="image-settings-row">
            <div>
              <label class="field-label">Tỉ lệ khung ảnh</label>
              <select v-model="aspectRatio">
                <option value="9:16">9:16 (Dọc TikTok / Story)</option>
                <option value="1:1">1:1 (Vuông Shopee / FB)</option>
                <option value="16:9">16:9 (Ngang YouTube / Banner)</option>
                <option value="4:5">4:5 (Feed Instagram / FB)</option>
                <option value="3:4">3:4 (Chân dung Lookbook)</option>
              </select>
            </div>
            <div>
              <label class="field-label">Độ phân giải</label>
              <select v-model="quality">
                <option value="1K">1K (Nhanh 1080p)</option>
                <option value="2K">2K (QHD 1440p — Mặc định)</option>
                <option value="4K">4K (Ultra HD Sắc nét)</option>
              </select>
            </div>
            <div>
              <label class="field-label">Số luồng chạy (Max 16)</label>
              <select v-model.number="concurrency" @change="onConcurrencyChange">
                <option v-for="n in CONCURRENCY_OPTIONS" :key="n" :value="n">
                  {{ n === 16 ? "16 luồng (Tối đa)" : `${n} luồng` }}
                </option>
              </select>
            </div>
            <div>
              <label class="field-label">Ních Muse.ai xử lý</label>
              <select v-model="selectedAccountId">
                <option value="">🔄 Xoay vòng ních LIVE</option>
                <option v-for="acc in accounts" :key="acc.id" :value="acc.id">
                  {{ acc.name }} {{ acc.status === "live" ? "✅" : "" }}
                </option>
              </select>
            </div>
          </div>

          <div class="image-refs-grid">
            <!-- Character Slot -->
            <div
              class="bulk-ref-slot"
              :class="{ 'drag-over': dragOverSlot === 'char' }"
              @dragover.prevent="dragOverSlot = 'char'"
              @dragleave="dragOverSlot === 'char' ? (dragOverSlot = '') : null"
              @drop.prevent="onDropFiles($event, 'char')"
            >
              <div
                style="display: flex; align-items: center; justify-content: space-between; gap: 4px; width: 100%"
              >
                <button
                  type="button"
                  class="btn btn-soft btn-sm"
                  @click="charFileInputRef?.click()"
                >
                  👤 +Ảnh Nhân vật
                </button>
                <button
                  v-if="charImages.length > 0"
                  type="button"
                  class="btn btn-danger btn-sm"
                  style="padding: 1px 6px"
                  @click="charImages = []"
                >
                  × Xóa
                </button>
              </div>
              <div class="product-chips-list">
                <span v-for="(img, idx) in charImages" :key="img.id || idx" class="product-chip">
                  <img
                    :src="img.dataUrl"
                    alt=""
                    @click="openImagePreview(img.dataUrl, img.name || 'Ảnh nhân vật')"
                  />
                  <span class="product-chip-name">{{ img.name || `#${idx + 1}` }}</span>
                  <button
                    type="button"
                    class="chip-remove"
                    @click="charImages.splice(idx, 1)"
                  >
                    ×
                  </button>
                </span>
              </div>
            </div>

            <!-- Background Slot -->
            <div
              class="bulk-ref-slot"
              :class="{ 'drag-over': dragOverSlot === 'bg' }"
              @dragover.prevent="dragOverSlot = 'bg'"
              @dragleave="dragOverSlot === 'bg' ? (dragOverSlot = '') : null"
              @drop.prevent="onDropFiles($event, 'bg')"
            >
              <div
                style="display: flex; align-items: center; justify-content: space-between; gap: 4px; width: 100%"
              >
                <button
                  type="button"
                  class="btn btn-soft btn-sm"
                  @click="bgFileInputRef?.click()"
                >
                  🏞️ +Ảnh Bối cảnh
                </button>
                <button
                  v-if="bgImages.length > 0"
                  type="button"
                  class="btn btn-danger btn-sm"
                  style="padding: 1px 6px"
                  @click="bgImages = []"
                >
                  × Xóa
                </button>
              </div>
              <div class="product-chips-list">
                <span v-for="(img, idx) in bgImages" :key="img.id || idx" class="product-chip">
                  <img
                    :src="img.dataUrl"
                    alt=""
                    @click="openImagePreview(img.dataUrl, img.name || 'Ảnh bối cảnh')"
                  />
                  <span class="product-chip-name">{{ img.name || `#${idx + 1}` }}</span>
                  <button
                    type="button"
                    class="chip-remove"
                    @click="bgImages.splice(idx, 1)"
                  >
                    ×
                  </button>
                </span>
              </div>
            </div>

            <!-- Product Slot -->
            <div
              class="bulk-ref-slot"
              :class="{ 'drag-over': dragOverSlot === 'prod' }"
              @dragover.prevent="dragOverSlot = 'prod'"
              @dragleave="dragOverSlot === 'prod' ? (dragOverSlot = '') : null"
              @drop.prevent="onDropFiles($event, 'prod')"
            >
              <div
                style="display: flex; align-items: center; justify-content: space-between; gap: 4px; width: 100%; flex-wrap: wrap"
              >
                <div style="display: inline-flex; align-items: center; gap: 4px; flex-wrap: wrap">
                  <button
                    type="button"
                    class="btn btn-primary btn-sm"
                    @click="prodFileInputRef?.click()"
                  >
                    📦 +Ảnh SP tạo Luồng
                  </button>
                  <button
                    type="button"
                    class="btn btn-soft btn-sm"
                    style="font-weight: 800"
                    title="Dán hàng loạt link sản phẩm để tự lấy ảnh SP & tạo Luồng Ảnh"
                    @click="productLinksModalOpen = true"
                  >
                    🔗 +Link SP
                  </button>
                </div>
                <button
                  v-if="prodImages.length > 0"
                  type="button"
                  class="btn btn-danger btn-sm"
                  style="padding: 1px 6px"
                  @click="prodImages = []"
                >
                  × Xóa
                </button>
              </div>
              <div class="product-chips-list">
                <span v-for="(img, idx) in prodImages" :key="img.id || idx" class="product-chip">
                  <img
                    :src="img.dataUrl"
                    alt=""
                    @click="openImagePreview(img.dataUrl, img.name || 'Ảnh sản phẩm')"
                  />
                  <span class="product-chip-name">{{ img.name || `#${idx + 1}` }}</span>
                  <button
                    type="button"
                    class="chip-remove"
                    @click="prodImages.splice(idx, 1)"
                  >
                    ×
                  </button>
                </span>
              </div>
            </div>
          </div>

          <!-- Hidden File Inputs -->
          <input
            ref="charFileInputRef"
            type="file"
            accept="image/*"
            multiple
            style="display: none"
            @change="onInputFiles($event, 'char')"
          />
          <input
            ref="bgFileInputRef"
            type="file"
            accept="image/*"
            multiple
            style="display: none"
            @change="onInputFiles($event, 'bg')"
          />
          <input
            ref="prodFileInputRef"
            type="file"
            accept="image/*"
            multiple
            style="display: none"
            @change="onInputFiles($event, 'prod')"
          />
          <input
            ref="rowSingleFileInputRef"
            type="file"
            accept="image/*"
            multiple
            style="display: none"
            @change="onRowSingleFilesChange"
          />
        </div>
      </div>
    </div>

    <!-- ==================== IMAGE BATCH TABLE ==================== -->
    <div class="table-card">
      <div class="table-scroll">
        <table class="data-table">
          <thead>
            <tr>
              <th style="width: 34px; text-align: center">
                <input
                  type="checkbox"
                  :checked="allRowsSelected"
                  title="Chọn / Bỏ chọn tất cả luồng ảnh"
                  @change="toggleSelectAllRows(($event.target as HTMLInputElement).checked)"
                />
              </th>
              <th style="width: 38px; text-align: center">#</th>
              <th style="width: 130px">LUỒNG ẢNH</th>
              <th>PROMPT TẠO ẢNH (CÓ THỂ CHỈNH SỬA)</th>
              <th style="width: 175px">ẢNH NV · SP · BỐI CẢNH</th>
              <th style="width: 132px">TỈ LỆ · CL</th>
              <th style="width: 125px">NÍCH</th>
              <th style="width: 145px">TRẠNG THÁI</th>
              <th style="width: 148px">KẾT QUẢ ẢNH</th>
              <th style="width: 82px; text-align: center">THAO TÁC</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="rows.length === 0">
              <td colspan="10">
                <div class="empty-state" style="padding: 36px 16px">
                  <div style="font-size: 28px; margin-bottom: 6px">🖼️</div>
                  <div style="font-weight: 800; font-size: 13.5px; margin-bottom: 4px">
                    Chưa có luồng Tạo Ảnh AI nào
                  </div>
                  <div style="font-size: 12px; color: var(--text-muted)">
                    Nhập mô tả ảnh (mỗi dòng 1 ảnh) hoặc bấm
                    <strong>📦 +Ảnh SP tạo Luồng</strong> để tạo hàng loạt ảnh Sản phẩm / Nhân vật / Bối cảnh 2K–4K sắc nét!
                  </div>
                </div>
              </td>
            </tr>

            <tr v-for="(row, idx) in rows" :key="row.id">
              <td style="text-align: center">
                <input
                  type="checkbox"
                  :checked="row.selected !== false"
                  @change="onToggleRowSelect(row, ($event.target as HTMLInputElement).checked)"
                />
              </td>
              <td style="text-align: center; font-weight: 700">{{ idx + 1 }}</td>
              <td>
                <span class="stat-pill accent img-row-label-pill" :title="row.label || `Ảnh #${idx + 1}`">
                  🖼️ {{ row.label || `Ảnh #${idx + 1}` }}
                </span>
              </td>
              <td>
                <textarea
                  v-model="row.prompt"
                  class="img-row-prompt-ta"
                  rows="2"
                  @input="scheduleSaveImageRows()"
                />
              </td>
              <td>
                <div style="display: flex; align-items: center; gap: 4px; flex-wrap: wrap">
                  <button
                    type="button"
                    class="btn btn-soft btn-sm img-row-ref-btn"
                    title="Đính kèm ảnh Nhân vật"
                    @click="triggerRowRefUpload(row.id, 'char')"
                  >
                    <img
                      v-if="row.characterImages[0]?.dataUrl"
                      :src="row.characterImages[0].dataUrl"
                      class="img-row-ref-thumb"
                      alt=""
                    />
                    <span v-else>👤</span>
                    <span>+{{ row.characterImages.length || "NV" }}</span>
                  </button>
                  <button
                    type="button"
                    class="btn btn-soft btn-sm img-row-ref-btn"
                    title="Đính kèm ảnh Sản phẩm"
                    @click="triggerRowRefUpload(row.id, 'prod')"
                  >
                    <img
                      v-if="row.productImages[0]?.dataUrl"
                      :src="row.productImages[0].dataUrl"
                      class="img-row-ref-thumb"
                      alt=""
                    />
                    <span v-else>📦</span>
                    <span>+{{ row.productImages.length || "SP" }}</span>
                  </button>
                  <button
                    type="button"
                    class="btn btn-soft btn-sm img-row-ref-btn"
                    title="Đính kèm ảnh Bối cảnh"
                    @click="triggerRowRefUpload(row.id, 'bg')"
                  >
                    <img
                      v-if="row.backgroundImages[0]?.dataUrl"
                      :src="row.backgroundImages[0].dataUrl"
                      class="img-row-ref-thumb"
                      alt=""
                    />
                    <span v-else>🏞️</span>
                    <span>+{{ row.backgroundImages.length || "BC" }}</span>
                  </button>
                </div>
              </td>
              <td>
                <div style="display: flex; gap: 4px">
                  <select
                    v-model="row.aspectRatio"
                    class="img-row-select"
                    @change="scheduleSaveImageRows()"
                  >
                    <option v-for="ar in IMAGE_ASPECT_OPTIONS" :key="ar" :value="ar">
                      {{ ar }}
                    </option>
                  </select>
                  <select
                    v-model="row.quality"
                    class="img-row-select"
                    @change="scheduleSaveImageRows()"
                  >
                    <option v-for="q in IMAGE_QUALITY_OPTIONS" :key="q" :value="q">
                      {{ q }}
                    </option>
                  </select>
                </div>
              </td>
              <td
                style="font-size: 11.5px; max-width: 120px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap"
                :title="row.accountName || 'Tự động LRU'"
              >
                {{ row.accountName || "Tự động LRU" }}
              </td>
              <td>
                <span v-if="row.status === 'queued'" class="stat-pill" style="font-size: 11px">
                  ⏳ Hàng chờ
                </span>
                <div
                  v-else-if="row.status === 'running'"
                  class="img-status-running"
                  :title="row.progressText || 'Đang tạo ảnh...'"
                >
                  <span class="img-status-running-label">
                    ⏳ {{ clampPct(row.progressPct) }}% · Đang vẽ
                  </span>
                  <div class="mini-progress-track">
                    <div
                      class="mini-progress-fill"
                      :style="{ width: `${clampPct(row.progressPct)}%` }"
                    />
                  </div>
                </div>
                <span v-else-if="row.status === 'done' && row.mediaUrl" class="img-status-done">
                  ✓ Hoàn tất
                </span>
                <span
                  v-else-if="row.status === 'error'"
                  class="img-status-error"
                  :title="row.error || 'Lỗi'"
                  @click="showRowErrorModal(row)"
                >
                  ✕ Báo lỗi (Xem)
                </span>
                <span v-else style="color: var(--text-muted); font-size: 11.5px">Chờ chạy</span>
              </td>
              <td>
                <div v-if="row.mediaUrl" class="img-result-cell">
                  <img
                    :src="mediaUrl(row.mediaUrl)"
                    class="img-result-thumb"
                    alt="AI Image"
                    title="Bấm xem ảnh kích thước đầy đủ"
                    @click="openRowImagePreview(row, idx)"
                  />
                  <button
                    type="button"
                    class="btn btn-soft btn-sm"
                    style="padding: 3px 6px; font-size: 11px"
                    title="Tải ảnh này về máy"
                    @click="downloadSingleImage(row, idx)"
                  >
                    ⬇
                  </button>
                  <button
                    type="button"
                    class="btn btn-primary btn-sm"
                    style="padding: 3px 6px; font-size: 11px"
                    title="Đưa ảnh này sang Bảng Tạo Video làm ảnh Sản phẩm"
                    @click="pushSingleImageToVideo(row)"
                  >
                    🎬 SP
                  </button>
                </div>
                <span
                  v-else-if="row.status === 'error' && row.error"
                  style="font-size: 11px; color: var(--danger)"
                  :title="row.error"
                >
                  {{ row.error.slice(0, 38) }}{{ row.error.length > 38 ? "..." : "" }}
                </span>
                <span v-else style="color: var(--text-muted)">—</span>
              </td>
              <td style="text-align: center; white-space: nowrap">
                <button
                  v-if="row.status === 'running' || row.status === 'queued'"
                  type="button"
                  class="btn btn-warn btn-sm"
                  style="padding: 3px 7px; margin-right: 4px"
                  title="Hủy tạo dòng ảnh này"
                  @click="cancelImageStudioRows([row])"
                >
                  ⏹
                </button>
                <button
                  v-else
                  type="button"
                  class="btn btn-primary btn-sm"
                  style="padding: 3px 7px; margin-right: 4px"
                  title="Chạy tạo ảnh dòng này"
                  @click="runSingleRowClick(row)"
                >
                  ▶
                </button>
                <button
                  type="button"
                  class="btn btn-danger btn-sm"
                  style="padding: 3px 7px"
                  title="Xóa dòng này"
                  @click="deleteSingleRow(row.id)"
                >
                  🗑
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- ==================== SHARED MODALS ==================== -->
    <MediaPreviewModal
      :open="mediaPreview.open"
      :title="mediaPreview.title"
      :src="mediaPreview.src"
      :is-video="false"
      :download-name="mediaPreview.downloadName"
      @close="mediaPreview.open = false"
    />

    <MusePromptLibraryModal
      :open="promptLibModalOpen"
      target-studio="images"
      @close="promptLibModalOpen = false"
      @push-prompts="onPushFromPromptLibrary"
    />

    <BulkProductLinksModal
      :open="productLinksModalOpen"
      target="image_studio"
      @close="productLinksModalOpen = false"
      @imported="onProductLinksImported"
    />

    <!-- Error Detail Modal -->
    <div v-if="errorDetailModal.open" class="modal-backdrop" @click.self="errorDetailModal.open = false">
      <div class="modal-box" style="max-width: 520px">
        <div class="row" style="justify-content: space-between; margin-bottom: 10px">
          <strong>❌ Chi tiết lỗi ({{ errorDetailModal.label }})</strong>
          <button type="button" class="btn btn-sm" @click="errorDetailModal.open = false">
            ✕ Đóng
          </button>
        </div>
        <div
          style="
            background: var(--bg-input);
            border: 1px solid var(--border);
            border-radius: 9px;
            padding: 12px;
            font-size: 12.5px;
            white-space: pre-wrap;
            word-break: break-word;
            color: var(--danger);
          "
        >
          {{ errorDetailModal.message }}
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from "vue";
import "../styles/images.css";
import BulkProductLinksModal from "../components/BulkProductLinksModal.vue";
import MediaPreviewModal from "../components/MediaPreviewModal.vue";
import MusePromptLibraryModal from "../components/MusePromptLibraryModal.vue";
import {
  resolveCanonicalViewKey,
  useAppState,
  type CanonicalViewKey,
} from "../composables/useAppState";
import { useAuthStore } from "../composables/useAuthStore";
import { useStudioApi } from "../composables/useStudioApi";
import {
  buildClientRunFolderTag,
  buildOrderedVietnameseExportName,
  extractCleanClientVietnameseTitle,
  fileToImageRef,
  readTextFile,
  rehydrateImageRefList,
  slimImageRefListForSave,
  uid,
  type AccountItem,
  type ImageRefItem,
  type MuseApiStatusPayload,
  type MusePromptItem,
  type ProductLinkGroup,
} from "../types/batch";

interface ImageStudioRow {
  id: string;
  label: string;
  prompt: string;
  aspectRatio: string;
  quality: string;
  accountId: string;
  accountName: string;
  selected: boolean;
  status: "idle" | "queued" | "running" | "done" | "error";
  progressPct: number;
  progressText: string;
  mediaUrl: string;
  filename: string;
  runFolder: string;
  productTitle: string;
  productLinkUrl?: string;
  error: string;
  characterImages: ImageRefItem[];
  backgroundImages: ImageRefItem[];
  productImages: ImageRefItem[];
  _cancelled?: boolean;
  _explicitReset?: boolean;
}

const DEFAULT_IMAGE_STUDIO_PROMPT =
  "Ảnh chụp Studio thương mại 2K sắc nét của sản phẩm đính kèm đặt trên bệ đá sáng tối giản phong cách Hàn Quốc, ánh sáng softbox dịu nhẹ tự nhiên, giữ chính xác 100% hình dáng, màu sắc và logo sản phẩm.";

const IMAGE_PRESETS = [
  {
    label: "✨ Ảnh SP Studio 4K",
    prompt:
      "Ảnh chụp Studio thương mại 4K sắc nét của sản phẩm đính kèm đặt trên bệ đá cẩm thạch sáng sang trọng, ánh sáng softbox dịu nhẹ kiểu Hàn Quốc, bố cục quảng cáo Affiliate cao cấp, giữ chính xác 100% thiết kế và logo sản phẩm.",
  },
  {
    label: "👩 Lookbook Mẫu + SP",
    prompt:
      "Ảnh Lookbook thời trang Hàn Quốc trong trẻo 2K: người mẫu trẻ trung (theo ảnh nhân vật đính kèm nếu có) cầm và trải nghiệm tự nhiên sản phẩm đính kèm trong căn phòng sáng nắng tự nhiên, bokeh ống kính 50mm f/1.4 chân thực.",
  },
  {
    label: "🏠 Tạo Bối Cảnh Quay",
    prompt:
      "Không gian bối cảnh phòng khách / căn bếp hiện đại tối giản phong cách Hàn Quốc, ánh sáng ban ngày ấm áp tự nhiên, góc máy rộng sắc nét 2K sẵn sàng làm ảnh nền bối cảnh quay video review.",
  },
  {
    label: "👤 Tạo Nhân Vật Mẫu",
    prompt:
      "Ảnh chân dung người mẫu Việt Nam trẻ trung, gương mặt thân thiện tự nhiên, làn da chân thực sắc nét 2K, ánh sáng studio mềm mại, phù hợp làm ảnh Nhân vật mẫu cố định cho chuỗi video review.",
  },
];

const IMAGE_ASPECT_OPTIONS = ["9:16", "1:1", "16:9", "4:5", "3:4"];
const IMAGE_QUALITY_OPTIONS = ["1K", "2K", "4K"];
const CONCURRENCY_OPTIONS = [1, 2, 3, 4, 5, 6, 8, 10, 12, 16];

const STORAGE_MODE_KEY = "mtm_img_studio_mode";
const STORAGE_FIXED_PROMPT_KEY = "mtm_img_fixed_prompt";
const STORAGE_RUN_FOLDER_KEY = "mtm_img_run_folder_name";

const { request, mediaUrl } = useStudioApi();
const { guardRunnableTask } = useAuthStore();
const {
  dynamicMenus,
  setActiveTab,
  pushToast,
  setNavCount,
  ensureStudioBaseUrl,
} = useAppState();

// Core State
const rows = ref<ImageStudioRow[]>([]);
const accounts = ref<AccountItem[]>([]);
const studioMode = ref<"lines" | "fixed">(
  localStorage.getItem(STORAGE_MODE_KEY) === "fixed" ? "fixed" : "lines"
);
const promptInput = ref<string>(
  studioMode.value === "fixed"
    ? localStorage.getItem(STORAGE_FIXED_PROMPT_KEY) || DEFAULT_IMAGE_STUDIO_PROMPT
    : ""
);
const studioCount = ref<number>(1);
const aspectRatio = ref<string>("9:16");
const quality = ref<string>("2K");
const concurrency = ref<number>(4);
const selectedAccountId = ref<string>("");
const runFolderName = ref<string>(localStorage.getItem(STORAGE_RUN_FOLDER_KEY) || "");
const pushToVideoRole = ref<"product" | "character" | "background">("product");

// Reference Image Slots
const charImages = ref<ImageRefItem[]>([]);
const bgImages = ref<ImageRefItem[]>([]);
const prodImages = ref<ImageRefItem[]>([]);
const dragOverSlot = ref<"" | "char" | "bg" | "prod">("");

// Modals & Drawers
const promptLibModalOpen = ref(false);
const productLinksModalOpen = ref(false);
const museApiDrawerOpen = ref(false);
const checkingMuseQuota = ref(false);
const museApiStatus = ref<MuseApiStatusPayload>({});
const pushingToVideo = ref(false);
const pushingTarget = ref<"batch" | "consistent">("batch");
const pushingCount = ref(0);

const mediaPreview = reactive({
  open: false,
  title: "",
  src: "",
  downloadName: "",
});

const errorDetailModal = reactive({
  open: false,
  label: "",
  message: "",
});

// Template Refs
const promptTextareaRef = ref<HTMLTextAreaElement | null>(null);
const promptTxtInputRef = ref<HTMLInputElement | null>(null);
const charFileInputRef = ref<HTMLInputElement | null>(null);
const bgFileInputRef = ref<HTMLInputElement | null>(null);
const prodFileInputRef = ref<HTMLInputElement | null>(null);
const rowSingleFileInputRef = ref<HTMLInputElement | null>(null);

// Queue & Lifecycle State
let imageRowsHydrated = false;
let imageRowsSaveTimer: ReturnType<typeof setTimeout> | null = null;
let lastMuseQuotaCheckAt = 0;
let isUnmounted = false;
const activeImageRowIds = new Set<string>();
const activeImageQueue: string[] = [];
let pendingSingleImgRowTarget: { rowId: string; kind: "char" | "bg" | "prod" } | null = null;

// Computed Stats
const stats = computed(() => {
  const list = rows.value;
  return {
    total: list.length,
    selected: list.filter((r) => r.selected !== false).length,
    running: list.filter((r) => r.status === "running" || r.status === "queued").length,
    done: list.filter((r) => r.status === "done" && Boolean(r.mediaUrl)).length,
  };
});

const allRowsSelected = computed(
  () => rows.value.length > 0 && stats.value.selected === rows.value.length
);

const museApiQuotaUi = computed(() => {
  const st = museApiStatus.value;
  const keyCount = Number(st.keyCount || st.keys?.length || 0);
  const qs = st.quotaSummary;
  const enabled = Boolean(st.enabled || keyCount > 0);
  const level =
    keyCount === 0
      ? "idle"
      : qs?.level === "danger" || qs?.level === "warn" || qs?.level === "ok"
      ? qs.level
      : "ok";
  const pct =
    qs?.overallRemainPct !== undefined && qs?.overallRemainPct !== null
      ? Math.max(0, Math.min(100, Number(qs.overallRemainPct)))
      : keyCount > 0
      ? 100
      : 0;
  const pillText =
    qs?.toolbarPillVi ||
    (keyCount > 0 ? `${keyCount} Key sẵn sàng` : "Sẵn sàng");
  const headline = qs?.headlineVi || pillText;
  const subline = qs?.sublineVi || "";
  const badgeClass =
    level === "danger"
      ? "badge-danger"
      : level === "warn"
      ? "badge-warning"
      : level === "ok"
      ? "badge-success"
      : "";
  return {
    visible: enabled,
    keyCount,
    level,
    pct,
    pillText,
    headline,
    subline,
    badgeClass,
  };
});

watch(
  () => rows.value.length,
  (len) => {
    setNavCount("images", len);
  },
  { immediate: true }
);

watch(runFolderName, (val) => {
  try {
    localStorage.setItem(STORAGE_RUN_FOLDER_KEY, val);
  } catch {
    // ignore
  }
});

// ==================== HELPERS ====================
function clampPct(val: number): number {
  return Math.max(5, Math.min(99, Math.round(Number(val) || 12)));
}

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

function getAccountNameById(accId: string): string {
  if (!accId) return "Tự động LRU";
  return accounts.value.find((a) => a.id === accId)?.name || "Tự động LRU";
}

function buildSlimImageRowsForDisk(): Record<string, unknown>[] {
  return rows.value.map((r) => {
    const hasMedia = Boolean(r && r.mediaUrl);
    const nextStatus =
      r.status === "running" || r.status === "queued"
        ? hasMedia
          ? "done"
          : "idle"
        : r.status || "idle";
    const isCompleted = nextStatus === "done" && hasMedia;
    return {
      id: r.id,
      label: r.label || "",
      prompt: r.prompt || "",
      aspectRatio: r.aspectRatio || "9:16",
      quality: r.quality || "2K",
      accountId: r.accountId || "",
      accountName: r.accountName || "Tự động LRU",
      selected: r.selected !== false,
      status: nextStatus,
      progressPct: nextStatus === "done" ? 100 : 0,
      progressText: nextStatus === "done" ? "Hoàn tất 100%" : "",
      mediaUrl: r.mediaUrl || "",
      filename: r.filename || "",
      runFolder: r.runFolder || "",
      productTitle: r.productTitle || "",
      productLinkUrl: r.productLinkUrl || "",
      error: nextStatus === "error" ? r.error || "" : "",
      _explicitReset: isCompleted ? undefined : Boolean(r._explicitReset) || undefined,
      characterImages: slimImageRefListForSave(r.characterImages, 2, isCompleted),
      backgroundImages: slimImageRefListForSave(r.backgroundImages, 2, isCompleted),
      productImages: slimImageRefListForSave(r.productImages, 2, isCompleted),
    };
  });
}

function scheduleSaveImageRows() {
  if (!imageRowsHydrated) return;
  if (imageRowsSaveTimer) clearTimeout(imageRowsSaveTimer);
  imageRowsSaveTimer = setTimeout(() => {
    request("/admin/image-rows", {
      method: "POST",
      body: { rows: buildSlimImageRowsForDisk() },
      silentError: true,
    }).catch(() => {});
  }, 400);
}

function purgeDeletedMediaOnServer(targetRows: ImageStudioRow[]) {
  const filenames = targetRows.map((r) => r.filename).filter(Boolean);
  if (!filenames.length) return;
  request("/admin/media/delete-batch", {
    method: "POST",
    body: { filenames },
    silentError: true,
  }).catch(() => {});
}

// ==================== INITIAL DATA LOADING ====================
async function loadImageRows() {
  const res = await request<{ rows?: Record<string, unknown>[] } | Record<string, unknown>[]>(
    "/admin/image-rows",
    { silentError: true }
  );
  if (res.ok && res.data) {
    const rawList = Array.isArray(res.data) ? res.data : res.data.rows || [];
    rows.value = rawList.map((raw, i) => {
      const r = raw as Partial<ImageStudioRow>;
      const statusRaw = r.status || "idle";
      const normalizedStatus: ImageStudioRow["status"] =
        statusRaw === "running" || statusRaw === "queued"
          ? r.mediaUrl
            ? "done"
            : "idle"
          : statusRaw === "done" || statusRaw === "error" || statusRaw === "idle"
          ? statusRaw
          : "idle";
      return {
        id: r.id || uid(`imgrow_${i + 1}`),
        label: r.label || `Ảnh #${i + 1}`,
        prompt: r.prompt || "",
        aspectRatio: r.aspectRatio || "9:16",
        quality: r.quality || "2K",
        accountId: r.accountId || "",
        accountName: r.accountName || "Tự động LRU",
        selected: r.selected !== false,
        status: normalizedStatus,
        progressPct: normalizedStatus === "done" ? 100 : Number(r.progressPct || 0),
        progressText: r.progressText || (normalizedStatus === "done" ? "Hoàn tất 100%" : ""),
        mediaUrl: r.mediaUrl || "",
        filename: r.filename || "",
        runFolder: r.runFolder || "",
        productTitle: r.productTitle || "",
        productLinkUrl: r.productLinkUrl || "",
        error: r.error || "",
        characterImages: rehydrateImageRefList(r.characterImages),
        backgroundImages: rehydrateImageRefList(r.backgroundImages),
        productImages: rehydrateImageRefList(r.productImages),
      };
    });
  }
  imageRowsHydrated = true;
  setNavCount("images", rows.value.length);
}

async function loadAccounts() {
  const res = await request<{ accounts?: AccountItem[] }>("/admin/accounts", {
    silentError: true,
  });
  if (res.ok && Array.isArray(res.data?.accounts)) {
    accounts.value = res.data.accounts;
  }
}

async function loadSettings() {
  const res = await request<{ maxConcurrency?: number }>("/admin/settings", {
    silentError: true,
  });
  if (res.ok && res.data?.maxConcurrency) {
    const val = Math.max(1, Math.min(16, Number(res.data.maxConcurrency)));
    concurrency.value = CONCURRENCY_OPTIONS.includes(val) ? val : 4;
  }
}

async function loadMuseApiStatus() {
  const res = await request<MuseApiStatusPayload>("/admin/muse-api/status", {
    silentError: true,
  });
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

// ==================== MODE & PRESETS ====================
function setStudioMode(mode: "lines" | "fixed") {
  studioMode.value = mode;
  localStorage.setItem(STORAGE_MODE_KEY, mode);
  if (mode === "fixed" && !promptInput.value.trim()) {
    promptInput.value =
      localStorage.getItem(STORAGE_FIXED_PROMPT_KEY) || DEFAULT_IMAGE_STUDIO_PROMPT;
  }
}

function applyPreset(presetPrompt: string) {
  if (!presetPrompt) return;
  if (studioMode.value === "lines" && promptInput.value.trim()) {
    promptInput.value = `${promptInput.value.trim()}\n${presetPrompt}`;
  } else {
    promptInput.value = presetPrompt;
  }
  promptTextareaRef.value?.focus();
}

async function onUploadPromptTxt(evt: Event) {
  const input = evt.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;
  try {
    const txt = (await readTextFile(file)).trim();
    if (!txt) {
      pushToast("File .TXT đang trống!", "error");
      return;
    }
    setStudioMode("lines");
    promptInput.value = txt;
    const ids = createImageRowsFromSetup();
    pushToast(`📄 Đã tải file [${file.name}] và tạo ${ids.length} luồng Ảnh AI (Chờ chạy)!`, "success");
  } catch (err) {
    pushToast(`❌ Lỗi đọc file .TXT: ${err instanceof Error ? err.message : String(err)}`, "error");
  }
}

async function onConcurrencyChange() {
  const val = Math.max(1, Math.min(16, Number(concurrency.value || 4)));
  concurrency.value = val;
  await request("/admin/settings", {
    method: "POST",
    body: { maxConcurrency: val },
    silentError: true,
  });
  pumpImageStudioQueue();
  pushToast(`⚡ Đã đặt chạy song song tối đa ${val} luồng Tạo Ảnh!`, "info");
}

// ==================== ROW CREATION ====================
function createImageRowsFromSetup(): string[] {
  const rawTxt = promptInput.value.trim();
  const mode = studioMode.value;
  const count = Math.max(1, Math.min(50, Number(studioCount.value || 1)));
  const ar = aspectRatio.value || "9:16";
  const q = quality.value || "2K";
  const accId = selectedAccountId.value || "";
  const accName = getAccountNameById(accId);

  for (const r of rows.value) {
    if (r.status === "done" || r.status === "running" || r.status === "queued") {
      r.selected = false;
    }
  }

  const createdIds: string[] = [];
  if (mode === "lines") {
    const lines = rawTxt
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const promptsToUse = lines.length > 0 ? lines : [DEFAULT_IMAGE_STUDIO_PROMPT];
    for (const p of promptsToUse) {
      const repeats = lines.length > 1 ? 1 : count;
      for (let c = 0; c < repeats; c += 1) {
        const nextNum = rows.value.length + 1;
        const id = uid("imgrow");
        rows.value.push({
          id,
          label: `Ảnh #${nextNum}`,
          prompt: p,
          aspectRatio: ar,
          quality: q,
          accountId: accId,
          accountName: accName,
          selected: true,
          status: "idle",
          progressPct: 0,
          progressText: "",
          mediaUrl: "",
          filename: "",
          runFolder: "",
          productTitle: "",
          error: "",
          characterImages: charImages.value.map((x) => ({ ...x })),
          backgroundImages: bgImages.value.map((x) => ({ ...x })),
          productImages: prodImages.value.slice(0, 2).map((x) => ({ ...x })),
        });
        createdIds.push(id);
      }
    }
  } else {
    const fixedPrompt = rawTxt || DEFAULT_IMAGE_STUDIO_PROMPT;
    localStorage.setItem(STORAGE_FIXED_PROMPT_KEY, fixedPrompt);
    if (prodImages.value.length > 0) {
      for (const prod of prodImages.value) {
        const nextNum = rows.value.length + 1;
        const shortProd = String(prod.name || `SP ${nextNum}`)
          .replace(/\.[^.]+$/, "")
          .slice(0, 16);
        const id = uid("imgrow");
        rows.value.push({
          id,
          label: `SP #${nextNum} (${shortProd})`,
          prompt: fixedPrompt,
          aspectRatio: ar,
          quality: q,
          accountId: accId,
          accountName: accName,
          selected: true,
          status: "idle",
          progressPct: 0,
          progressText: "",
          mediaUrl: "",
          filename: "",
          runFolder: "",
          productTitle: prod.name || "",
          error: "",
          characterImages: charImages.value.map((x) => ({ ...x })),
          backgroundImages: bgImages.value.map((x) => ({ ...x })),
          productImages: [{ ...prod }],
        });
        createdIds.push(id);
      }
    } else {
      for (let c = 0; c < count; c += 1) {
        const nextNum = rows.value.length + 1;
        const id = uid("imgrow");
        rows.value.push({
          id,
          label: `Ảnh #${nextNum}`,
          prompt: fixedPrompt,
          aspectRatio: ar,
          quality: q,
          accountId: accId,
          accountName: accName,
          selected: true,
          status: "idle",
          progressPct: 0,
          progressText: "",
          mediaUrl: "",
          filename: "",
          runFolder: "",
          productTitle: "",
          error: "",
          characterImages: charImages.value.map((x) => ({ ...x })),
          backgroundImages: bgImages.value.map((x) => ({ ...x })),
          productImages: [],
        });
        createdIds.push(id);
      }
    }
  }

  scheduleSaveImageRows();
  return createdIds;
}

function onAddRowsFromPrompt() {
  const ids = createImageRowsFromSetup();
  pushToast(`🖼️ Đã tạo thêm ${ids.length} luồng Ảnh AI!`, "success");
}

function addOneEmptyImageRow() {
  const nextNum = rows.value.length + 1;
  const firstLine = promptInput.value.split(/\r?\n/)[0]?.trim() || DEFAULT_IMAGE_STUDIO_PROMPT;
  rows.value.push({
    id: uid("imgrow"),
    label: `Ảnh #${nextNum}`,
    prompt: firstLine,
    aspectRatio: aspectRatio.value || "9:16",
    quality: quality.value || "2K",
    accountId: selectedAccountId.value || "",
    accountName: getAccountNameById(selectedAccountId.value),
    selected: true,
    status: "idle",
    progressPct: 0,
    progressText: "",
    mediaUrl: "",
    filename: "",
    runFolder: "",
    productTitle: "",
    error: "",
    characterImages: charImages.value.map((x) => ({ ...x })),
    backgroundImages: bgImages.value.map((x) => ({ ...x })),
    productImages: [],
  });
  scheduleSaveImageRows();
}

async function createAndRunImagesNow() {
  if (!guardRunnableTask()) return;
  const createdIds = createImageRowsFromSetup();
  const rowsToRun = rows.value.filter((r) => createdIds.includes(r.id));
  await enqueueImageRows(rowsToRun);
}

async function runSelectedImagesTop() {
  if (!guardRunnableTask()) return;
  let targets = rows.value.filter(
    (r) =>
      r.selected !== false &&
      r.status !== "running" &&
      r.status !== "queued" &&
      (r.status !== "done" || !r.mediaUrl)
  );
  if (!targets.length) {
    targets = rows.value.filter(
      (r) => r.selected !== false && r.status !== "running" && r.status !== "queued"
    );
  }
  if (!targets.length && promptInput.value.trim()) {
    const ids = createImageRowsFromSetup();
    targets = rows.value.filter((r) => ids.includes(r.id));
  }
  await enqueueImageRows(targets);
}

async function runSingleRowClick(row: ImageStudioRow) {
  if (!guardRunnableTask()) return;
  row._cancelled = false;
  await enqueueImageRows([row]);
}

// ==================== EXECUTION QUEUE ====================
async function runSingleImageRow(row: ImageStudioRow) {
  if (!row || activeImageRowIds.has(row.id)) return;
  row._cancelled = false;
  activeImageRowIds.add(row.id);
  row.status = "running";
  row.progressPct = 8;
  row.progressText = "Đang khởi tạo luồng tạo ảnh...";
  row.error = "";

  try {
    const refImages = [
      ...(row.characterImages || []).map((x) => ({
        b64: x.b64,
        mime: x.mime || "image/jpeg",
        name: x.name || "character.jpg",
        role: "character",
      })),
      ...(row.backgroundImages || []).map((x) => ({
        b64: x.b64,
        mime: x.mime || "image/jpeg",
        name: x.name || "background.jpg",
        role: "background",
      })),
      ...(row.productImages || []).map((x) => ({
        b64: x.b64,
        mime: x.mime || "image/jpeg",
        name: x.name || "product.jpg",
        role: "product",
      })),
    ].filter((x) => Boolean(x.b64));

    const imgRowIdx = rows.value.findIndex((x) => x.id === row.id);
    const imgOrderIndex = imgRowIdx >= 0 ? imgRowIdx + 1 : 1;
    const imgOutputTitle = extractCleanClientVietnameseTitle({
      productTitle: row.productTitle || row.productImages?.[0]?.name || "",
      outputTitle: row.label || "",
      prompt: row.prompt || "",
      expect: "image",
      sourceView: "images",
    });

    const imgRunFolder =
      row.runFolder || buildClientRunFolderTag(runFolderName.value, "Đợt Tạo Ảnh");
    row.runFolder = imgRunFolder;

    const startRes = await request<{ jobId?: string }>("/admin/generate", {
      method: "POST",
      body: {
        async: true,
        rowId: row.id,
        orderIndex: imgOrderIndex,
        totalCount: Math.max(imgOrderIndex, rows.value.length),
        outputTitle: imgOutputTitle,
        runFolder: imgRunFolder,
        sourceView: "images",
        mode: "image",
        model: "muse-image",
        prompt: row.prompt || DEFAULT_IMAGE_STUDIO_PROMPT,
        aspectRatio: row.aspectRatio || "9:16",
        quality: row.quality || "2K",
        accountId: row.accountId || "",
        referenceImages: refImages,
      },
      silentError: true,
    });

    const jobId = startRes.data?.jobId;
    if (!startRes.ok || !jobId) {
      throw new Error(startRes.error || "Không khởi tạo được job tạo ảnh");
    }

    while (!isUnmounted) {
      await new Promise((r) => setTimeout(r, 900));
      if (isUnmounted || row._cancelled || !rows.value.some((x) => x.id === row.id)) {
        return;
      }

      const pollRes = await request<{
        status?: string;
        progress?: number;
        progress_text?: string;
        accountName?: string;
        error?: string;
        result?: {
          mediaUrl?: string;
          filename?: string;
          runFolder?: string;
          accountName?: string;
          images?: Array<{ url?: string; filename?: string }>;
        };
      }>(`/admin/generate/job/${encodeURIComponent(jobId)}`, { silentError: true });

      if (!pollRes.ok) {
        if (pollRes.status === 404 || /Job not found|404/i.test(String(pollRes.error || ""))) {
          throw new Error("Tiến trình tạo ảnh đã kết thúc hoặc hết hạn");
        }
        continue;
      }

      const job = pollRes.data;
      if (!job) continue;

      if (
        row._cancelled ||
        !rows.value.some((x) => x.id === row.id) ||
        job.status === "cancelled"
      ) {
        return;
      }

      if (job.accountName) row.accountName = job.accountName;

      if (job.status === "running") {
        row.progressPct = Math.max(8, Number(job.progress || 15));
        row.progressText = job.progress_text || "Muse.ai đang tạo ảnh...";
        continue;
      }

      if (job.status === "done") {
        const resObj = job.result || {};
        delete row._explicitReset;
        row.status = "done";
        row.progressPct = 100;
        row.progressText = "Hoàn tất 100%";
        row.mediaUrl = resObj.mediaUrl || resObj.images?.[0]?.url || "";
        row.filename = resObj.filename || resObj.images?.[0]?.filename || "";
        row.runFolder = resObj.runFolder || row.runFolder || "";
        row.accountName = resObj.accountName || row.accountName;
        row.error = "";
        scheduleSaveImageRows();
        maybeAutoCheckMuseQuota();
        pushToast(`🖼️ Tạo ảnh thành công: ${row.label || row.filename}!`, "success");
        break;
      }

      throw new Error(job.error || "Lỗi tạo ảnh trên Muse.ai");
    }
  } catch (err) {
    if (isUnmounted || row._cancelled || !rows.value.some((x) => x.id === row.id)) {
      return;
    }
    row.status = "error";
    row.error = err instanceof Error ? err.message : "Lỗi tạo ảnh";
    row.progressText = row.error;
    scheduleSaveImageRows();
    pushToast(`❌ Lỗi ${row.label || "luồng ảnh"}: ${row.error}`, "error");
  } finally {
    activeImageRowIds.delete(row.id);
    if (!isUnmounted) {
      pumpImageStudioQueue();
    }
  }
}

function pumpImageStudioQueue() {
  const maxConc = Math.max(1, Math.min(16, Number(concurrency.value || 4)));
  while (activeImageRowIds.size < maxConc && activeImageQueue.length > 0) {
    const nextId = activeImageQueue.shift();
    if (!nextId) continue;
    const row = rows.value.find((r) => r.id === nextId);
    if (!row || activeImageRowIds.has(row.id)) continue;
    runSingleImageRow(row);
  }
}

async function enqueueImageRows(targetRows: ImageStudioRow[]) {
  if (!guardRunnableTask()) return;
  const list = targetRows.filter((r) => r && !activeImageRowIds.has(r.id));
  if (!list.length) {
    pushToast("Chưa có luồng ảnh nào được chọn để chạy!", "error");
    return;
  }
  const maxConc = Math.max(1, Math.min(16, Number(concurrency.value || 4)));
  await request("/admin/settings", {
    method: "POST",
    body: { maxConcurrency: maxConc },
    silentError: true,
  });

  const imgBatchRunFolder = buildClientRunFolderTag(runFolderName.value, "Đợt Tạo Ảnh");
  for (const r of list) {
    if (!activeImageQueue.includes(r.id)) {
      if (r.status === "done") r._explicitReset = true;
      r.runFolder = imgBatchRunFolder;
      r.status = "queued";
      r.error = "";
      activeImageQueue.push(r.id);
    }
  }
  pumpImageStudioQueue();
}

function cancelImageStudioRows(
  explicitRows: ImageStudioRow[] | null = null,
  silent = false
): number {
  let toCancel: ImageStudioRow[] = [];
  if (Array.isArray(explicitRows)) {
    toCancel = explicitRows.filter(
      (r) => r && (r.status === "running" || r.status === "queued" || activeImageRowIds.has(r.id))
    );
  } else {
    const allBusy = rows.value.filter(
      (r) => r.status === "running" || r.status === "queued" || activeImageRowIds.has(r.id)
    );
    const selectedBusy = allBusy.filter((r) => r.selected !== false);
    toCancel =
      selectedBusy.length > 0 && selectedBusy.length < allBusy.length ? selectedBusy : allBusy;
  }

  if (!toCancel.length) {
    if (!silent) {
      pushToast("Hiện không có luồng Tạo Ảnh nào đang chạy hoặc trong hàng chờ để hủy.", "info");
    }
    return 0;
  }

  const cancelIds = new Set(toCancel.map((r) => r.id));
  for (let i = activeImageQueue.length - 1; i >= 0; i -= 1) {
    if (cancelIds.has(activeImageQueue[i])) {
      activeImageQueue.splice(i, 1);
    }
  }
  for (const r of toCancel) {
    r._cancelled = true;
    activeImageRowIds.delete(r.id);
    r.status = r.mediaUrl ? "done" : "idle";
    r.progressPct = r.mediaUrl ? 100 : 0;
    r.progressText = r.mediaUrl ? "Hoàn tất 100%" : "";
    r.error = "";
  }

  request("/admin/generate/cancel", {
    method: "POST",
    body: { rowIds: Array.from(cancelIds) },
    silentError: true,
  }).catch(() => {});

  pumpImageStudioQueue();
  scheduleSaveImageRows();
  if (!silent) {
    pushToast(`⏹ Đã hủy tạo ${toCancel.length} luồng Ảnh AI!`, "info");
  }
  return toCancel.length;
}

// ==================== SELECTION & DELETION ====================
function toggleSelectAllRows(checked: boolean) {
  for (const r of rows.value) {
    r.selected = checked;
  }
  scheduleSaveImageRows();
}

function onToggleRowSelect(row: ImageStudioRow, checked: boolean) {
  row.selected = checked;
  scheduleSaveImageRows();
}

function deleteSingleRow(id: string) {
  const row = rows.value.find((r) => r.id === id);
  if (row) {
    cancelImageStudioRows([row], true);
  }
  rows.value = rows.value.filter((r) => r.id !== id);
  scheduleSaveImageRows();
  if (row) purgeDeletedMediaOnServer([row]);
}

function deleteSelectedImageRows() {
  const selectedRows = rows.value.filter((r) => r.selected !== false);
  if (!selectedRows.length) {
    pushToast("Vui lòng tích chọn các luồng ảnh cần xóa hàng loạt!", "error");
    return;
  }
  cancelImageStudioRows(selectedRows, true);
  const removeIds = new Set(selectedRows.map((r) => r.id));
  const before = rows.value.length;
  rows.value = rows.value.filter((r) => !removeIds.has(r.id));
  const removed = before - rows.value.length;
  scheduleSaveImageRows();
  purgeDeletedMediaOnServer(selectedRows);
  pushToast(`🗑 Đã xóa hàng loạt ${removed} luồng ảnh đã chọn.`, "info");
}

// ==================== FILE UPLOADS & DRAG-DROP ====================
async function handleStudioFiles(files: File[], kind: "char" | "bg" | "prod") {
  const imageFiles = files.filter((f) => f && f.type.startsWith("image/"));
  if (!imageFiles.length) return;
  const role = kind === "char" ? "character" : kind === "bg" ? "background" : "product";
  const objs: ImageRefItem[] = [];
  for (const f of imageFiles) {
    try {
      objs.push(await fileToImageRef(f, role));
    } catch {
      // ignore individual unreadable file
    }
  }
  if (!objs.length) return;

  if (kind === "char") {
    charImages.value.push(...objs);
    pushToast(`👤 Đã thêm ${objs.length} ảnh Nhân vật mẫu!`, "success");
  } else if (kind === "bg") {
    bgImages.value.push(...objs);
    pushToast(`🏞️ Đã thêm ${objs.length} ảnh Bối cảnh mẫu!`, "success");
  } else {
    for (const r of rows.value) {
      if (r.status === "done" || r.status === "running" || r.status === "queued") {
        r.selected = false;
      }
    }
    prodImages.value.push(...objs);
    const fixedPrompt =
      promptInput.value.trim() ||
      localStorage.getItem(STORAGE_FIXED_PROMPT_KEY) ||
      DEFAULT_IMAGE_STUDIO_PROMPT;
    const ar = aspectRatio.value || "9:16";
    const q = quality.value || "2K";
    const accId = selectedAccountId.value || "";
    const accName = getAccountNameById(accId);

    for (const prod of objs) {
      const nextNum = rows.value.length + 1;
      const shortName = String(prod.name || `SP ${nextNum}`)
        .replace(/\.[^.]+$/, "")
        .slice(0, 16);
      rows.value.push({
        id: uid("imgrow"),
        label: `SP #${nextNum} (${shortName})`,
        prompt: fixedPrompt,
        aspectRatio: ar,
        quality: q,
        accountId: accId,
        accountName: accName,
        selected: true,
        status: "idle",
        progressPct: 0,
        progressText: "",
        mediaUrl: "",
        filename: "",
        runFolder: "",
        productTitle: prod.name || "",
        error: "",
        characterImages: charImages.value.map((x) => ({ ...x })),
        backgroundImages: bgImages.value.map((x) => ({ ...x })),
        productImages: [{ ...prod }],
      });
    }
    scheduleSaveImageRows();
    pushToast(`📦 Đã thêm ${objs.length} Sản phẩm & tự tạo ${objs.length} Luồng Tạo Ảnh!`, "success");
  }
}

async function onInputFiles(evt: Event, kind: "char" | "bg" | "prod") {
  const input = evt.target as HTMLInputElement;
  const files = Array.from(input.files || []);
  input.value = "";
  await handleStudioFiles(files, kind);
}

async function onDropFiles(evt: DragEvent, kind: "char" | "bg" | "prod") {
  dragOverSlot.value = "";
  const files = Array.from(evt.dataTransfer?.files || []);
  await handleStudioFiles(files, kind);
}

function triggerRowRefUpload(rowId: string, kind: "char" | "bg" | "prod") {
  pendingSingleImgRowTarget = { rowId, kind };
  rowSingleFileInputRef.value?.click();
}

async function onRowSingleFilesChange(evt: Event) {
  const input = evt.target as HTMLInputElement;
  const files = Array.from(input.files || []);
  input.value = "";
  if (!files.length || !pendingSingleImgRowTarget) return;
  const { rowId, kind } = pendingSingleImgRowTarget;
  pendingSingleImgRowTarget = null;
  const row = rows.value.find((r) => r.id === rowId);
  if (!row) return;
  const role = kind === "char" ? "character" : kind === "bg" ? "background" : "product";
  const objs: ImageRefItem[] = [];
  for (const f of files) {
    if (!f.type.startsWith("image/")) continue;
    try {
      objs.push(await fileToImageRef(f, role));
    } catch {
      // ignore
    }
  }
  if (!objs.length) return;
  if (kind === "char") row.characterImages = objs;
  else if (kind === "bg") row.backgroundImages = objs;
  else row.productImages = objs;
  scheduleSaveImageRows();
}

// ==================== PRODUCT LINKS & PROMPT LIBRARY ====================
async function onProductLinksImported(payload: {
  target: string;
  groups: ProductLinkGroup[];
  runImmediately: boolean;
}) {
  const groups = payload.groups || [];
  if (!groups.length) return;

  const fixedPrompt =
    promptInput.value.trim() ||
    localStorage.getItem(STORAGE_FIXED_PROMPT_KEY) ||
    DEFAULT_IMAGE_STUDIO_PROMPT;
  const ar = aspectRatio.value || "9:16";
  const q = quality.value || "2K";
  const accId = selectedAccountId.value || "";
  const accName = getAccountNameById(accId);

  for (const r of rows.value) {
    if (r.status === "done" || r.status === "running" || r.status === "queued") {
      r.selected = false;
    }
  }

  const createdRows: ImageStudioRow[] = [];
  let failedLinkCount = 0;

  for (let i = 0; i < groups.length; i += 1) {
    const grp = groups[i];
    const hasImgs = Boolean(grp.ok !== false && Array.isArray(grp.prodImgs) && grp.prodImgs.length > 0);
    if (hasImgs) {
      prodImages.value.push({ ...grp.prodImgs[0] });
    } else {
      failedLinkCount += 1;
    }
    const nextNum = rows.value.length + 1;
    const linkIdx = grp.index || i + 1;
    const shortName = hasImgs
      ? String(grp.title || grp.prodImgs[0]?.name || `SP ${nextNum}`)
          .replace(/\.[^.]+$/, "")
          .slice(0, 16)
      : `Lỗi Link #${linkIdx}`;
    const errText = hasImgs
      ? ""
      : `❌ Lỗi Link SP #${linkIdx} (${grp.platformLabel || "Link"}): ${
          grp.error || "Không lấy được ảnh sản phẩm từ link này."
        }`;

    const newRow: ImageStudioRow = {
      id: uid("imgrow"),
      label: `SP #${nextNum} (${shortName})`,
      productTitle: grp.title || "",
      productLinkUrl: grp.sourceUrl || grp.linkUrl || "",
      prompt: fixedPrompt,
      aspectRatio: ar,
      quality: q,
      accountId: accId,
      accountName: accName,
      selected: hasImgs,
      status: hasImgs ? "idle" : "error",
      progressPct: 0,
      progressText: errText,
      mediaUrl: "",
      filename: "",
      runFolder: "",
      error: errText,
      characterImages: charImages.value.map((x) => ({ ...x })),
      backgroundImages: bgImages.value.map((x) => ({ ...x })),
      productImages: hasImgs ? grp.prodImgs.map((x) => ({ ...x })) : [],
    };
    rows.value.push(newRow);
    if (hasImgs) createdRows.push(newRow);
  }

  scheduleSaveImageRows();

  if (payload.runImmediately && createdRows.length > 0) {
    pushToast(
      failedLinkCount > 0
        ? `⚠ Đã trả về đủ ${groups.length} dòng: Chạy ngay ${createdRows.length}/${groups.length} link hợp lệ · ❌ ${failedLinkCount} link lỗi!`
        : `🚀 Đã lấy đủ ảnh ${createdRows.length}/${groups.length} Link Sản Phẩm & bắt đầu chạy Tạo Ảnh ngay!`,
      failedLinkCount > 0 ? "error" : "success"
    );
    await enqueueImageRows(createdRows);
  } else {
    pushToast(
      failedLinkCount > 0
        ? `⚠ Đã trả về đủ ${groups.length} dòng: ✅ Thành công ${createdRows.length}/${groups.length} · ❌ Lỗi ${failedLinkCount}/${groups.length} link!`
        : `📦 Đã lấy đủ ảnh từ ${createdRows.length}/${groups.length} Link Sản Phẩm & tự tạo ${createdRows.length} Luồng Tạo Ảnh (Chờ chạy)!`,
      failedLinkCount > 0 ? "error" : "success"
    );
  }
}

async function onPushFromPromptLibrary(payload: {
  target: "batch" | "consistent" | "images";
  items: MusePromptItem[];
}) {
  const valid = (payload.items || []).filter((it) => Boolean(it.prompt || it.promptEn));
  if (!valid.length) return;

  if (payload.target === "images") {
    for (const r of rows.value) {
      if (r.status === "done" || r.status === "running" || r.status === "queued") {
        r.selected = false;
      }
    }
    for (const it of valid) {
      const nextNum = rows.value.length + 1;
      rows.value.push({
        id: uid("imgrow"),
        label: `Ảnh #${nextNum} (${(it.titleVi || "Mẫu").slice(0, 18)})`,
        prompt: String(it.prompt || it.promptEn || "").trim(),
        aspectRatio:
          it.ratio && IMAGE_ASPECT_OPTIONS.includes(it.ratio) ? it.ratio : aspectRatio.value,
        quality: quality.value || "2K",
        accountId: selectedAccountId.value || "",
        accountName: getAccountNameById(selectedAccountId.value),
        selected: true,
        status: "idle",
        progressPct: 0,
        progressText: "",
        mediaUrl: "",
        filename: "",
        runFolder: "",
        productTitle: it.titleVi || "",
        error: "",
        characterImages: charImages.value.map((x) => ({ ...x })),
        backgroundImages: bgImages.value.map((x) => ({ ...x })),
        productImages: prodImages.value.slice(0, 2).map((x) => ({ ...x })),
      });
    }
    scheduleSaveImageRows();
    pushToast(`🖼️ Đã thêm ${valid.length} mẫu Prompt vào Bảng Tạo Ảnh AI!`, "success");
    return;
  }

  if (payload.target === "batch") {
    const existingRes = await request<{ rows?: Record<string, unknown>[] }>("/admin/batch-rows", {
      silentError: true,
    });
    const existing = Array.isArray(existingRes.data?.rows) ? existingRes.data.rows : [];
    const added = valid.map((it, idx) => ({
      id: uid("row"),
      selected: true,
      streamId: uid("stream"),
      streamIndex: idx + 1,
      streamLabel: `📚 Mẫu #${idx + 1} (${(it.titleVi || "Muse").slice(0, 18)})`,
      stepOrder: 1,
      mode: "video",
      prompt: String(it.prompt || it.promptEn || "").trim(),
      customLinePrompt: true,
      aspectRatio: it.ratio || "9:16",
      duration: it.duration || "10s",
      quality: "2K",
      voice: "female_young",
      accountId: "",
      accountName: "Tự động LRU",
      status: "idle",
      progressPct: 0,
      progressText: "",
      mediaUrl: "",
      filename: "",
      error: "",
      characterImages: [],
      backgroundImages: [],
      productImages: [],
    }));
    await request("/admin/batch-rows", {
      method: "POST",
      body: { rows: [...added, ...existing] },
    });
    localStorage.setItem("mtm_batch_rows_dirty", "1");
    pushToast(`🎬 Đã đẩy ${added.length} mẫu Prompt sang Tạo Video Hàng Loạt!`, "success");
    navigateToView("batch");
    return;
  }

  if (payload.target === "consistent") {
    pushToast(`🎞️ Đã chuyển sang Video Đồng Nhất với ${valid.length} mẫu Prompt.`, "info");
    navigateToView("consistent");
  }
}

// ==================== DOWNLOAD, EXPORT & PREVIEW ====================
function getImageExportName(row: ImageStudioRow, idx: number): string {
  return buildOrderedVietnameseExportName({
    filename: row.filename,
    orderIndex: idx + 1,
    totalCount: rows.value.length,
    expect: "image",
    sourceView: "images",
    productTitle: row.productTitle || row.productImages?.[0]?.name || "",
    outputTitle: row.label || "",
    prompt: row.prompt || "",
  });
}

async function downloadAllDoneImages() {
  if (!guardRunnableTask()) return;
  const allUnselected = rows.value.every((x) => !x.selected);
  const ready = rows.value
    .map((row, idx) => ({ row, idx }))
    .filter(({ row }) => Boolean(row.mediaUrl && row.filename) && (row.selected !== false || allUnselected));

  if (!ready.length) {
    pushToast("Chưa có ảnh nào tạo xong để tải về!", "error");
    return;
  }

  const picked = await window.megaToolApi.chooseDownloadFolder();
  if (picked.canceled || !picked.folderPath) return;

  const res = await window.megaToolApi.exportMediaFiles({
    files: ready.map(({ row, idx }) => ({
      filename: row.filename,
      exportName: getImageExportName(row, idx),
    })),
    targetDir: picked.folderPath,
  });

  if (res.ok) {
    pushToast(
      `✅ Đã xuất ${res.copied || ready.length} Ảnh AI theo đúng thứ tự vào: ${picked.folderPath}`,
      "success"
    );
  } else {
    pushToast(res.error || "Xuất ảnh thất bại.", "error");
  }
}

function downloadSingleImage(row: ImageStudioRow, idx: number) {
  if (!row.mediaUrl) return;
  const a = document.createElement("a");
  a.href = mediaUrl(row.mediaUrl);
  a.download = getImageExportName(row, idx);
  document.body.appendChild(a);
  a.click();
  a.remove();
}

async function openImagesFolder() {
  await window.megaToolApi.openMediaFolder("");
}

function openImagePreview(src: string, title = "Xem trước Ảnh") {
  mediaPreview.open = true;
  mediaPreview.src = src;
  mediaPreview.title = title;
  mediaPreview.downloadName = title || "image.png";
}

function openRowImagePreview(row: ImageStudioRow, idx: number) {
  const name = getImageExportName(row, idx);
  mediaPreview.open = true;
  mediaPreview.src = mediaUrl(row.mediaUrl);
  mediaPreview.title = `${row.label || "Ảnh AI"} — ${row.filename || ""}`;
  mediaPreview.downloadName = name;
}

function showRowErrorModal(row: ImageStudioRow) {
  errorDetailModal.label = row.label || "Luồng ảnh";
  errorDetailModal.message = row.error || "Lỗi không xác định";
  errorDetailModal.open = true;
}

// ==================== PUSH GENERATED IMAGES TO VIDEO / CONSISTENT ====================
async function fetchMediaUrlAsImageRef(
  rawUrl: string,
  filename: string,
  role: string
): Promise<ImageRefItem | null> {
  try {
    const resolved = mediaUrl(rawUrl);
    const resp = await fetch(resolved);
    if (!resp.ok) return null;
    const blob = await resp.blob();
    const file = new File([blob], filename || "ai_image.png", {
      type: blob.type || "image/png",
    });
    return await fileToImageRef(file, role);
  } catch {
    return null;
  }
}

async function pushSingleImageToVideo(row: ImageStudioRow) {
  if (!guardRunnableTask()) return;
  if (!row.mediaUrl) return;

  const refObj = await fetchMediaUrlAsImageRef(
    row.mediaUrl,
    row.filename || "ai_product.png",
    "product"
  );
  if (!refObj) {
    pushToast("Không đọc được file ảnh để đẩy sang Video!", "error");
    return;
  }

  const existingRes = await request<{ rows?: Record<string, unknown>[] }>("/admin/batch-rows", {
    silentError: true,
  });
  const existing = Array.isArray(existingRes.data?.rows) ? existingRes.data.rows : [];
  const validVideoAspects = new Set(["9:16", "16:9", "1:1", "4:3", "3:4"]);
  const rowAspect = validVideoAspects.has(row.aspectRatio) ? row.aspectRatio : "9:16";

  const newFromImgRow = {
    id: uid("row"),
    streamId: refObj.id || uid("stream"),
    streamIndex: 1,
    streamLabel: `Luồng SP #1 (${(row.label || "Ảnh AI").slice(0, 16)})`,
    stepOrder: 1,
    mode: "video",
    prompt: row.prompt?.trim()
      ? `Chuyển động video mượt mà, sống động từ ảnh gốc: ${row.prompt.trim()}`
      : "Tạo video review sản phẩm chuyên nghiệp, sắc nét 2K.",
    customLinePrompt: Boolean(row.prompt?.trim()),
    aspectRatio: rowAspect,
    duration: "30s",
    voice: "female_young",
    quality: "2K",
    accountId: "",
    accountName: "Tự động LRU",
    selected: true,
    status: "idle",
    progressPct: 0,
    progressText: "",
    mediaUrl: "",
    filename: "",
    error: "",
    productImage: { ...refObj, dataUrl: "" },
    productImages: [{ ...refObj, dataUrl: "" }],
    characterImages: slimImageRefListForSave(row.characterImages, 2, false),
    backgroundImages: slimImageRefListForSave(row.backgroundImages, 2, false),
  };

  const saveRes = await request("/admin/batch-rows", {
    method: "POST",
    body: { rows: [newFromImgRow, ...existing] },
  });
  if (saveRes.ok) {
    localStorage.setItem("mtm_batch_rows_dirty", "1");
    pushToast("🎬 Đã đẩy Ảnh AI vừa tạo lên đầu Bảng Tạo Video (Chờ chạy)!", "success");
    navigateToView("batch");
  }
}

async function pushAllGeneratedImagesToVideoStreams(target: "batch" | "consistent") {
  if (!guardRunnableTask()) return;
  if (pushingToVideo.value) return;

  const role = pushToVideoRole.value || "product";
  const completedRows = rows.value.filter((r) => Boolean(r.mediaUrl));
  const checkedCompleted = completedRows.filter((r) => r.selected !== false);
  const targetRows =
    checkedCompleted.length > 0 && checkedCompleted.length < completedRows.length
      ? checkedCompleted
      : completedRows;

  interface TransferItem {
    mediaUrl: string;
    filename: string;
    label: string;
    prompt: string;
    aspectRatio: string;
    characterImages: ImageRefItem[];
    backgroundImages: ImageRefItem[];
  }

  let itemsToConvert: TransferItem[] = targetRows.map((r, i) => ({
    mediaUrl: r.mediaUrl,
    filename: r.filename || `ai_image_${i + 1}.png`,
    label: r.label || `Ảnh AI #${i + 1}`,
    prompt: r.prompt || "",
    aspectRatio: r.aspectRatio || "",
    characterImages: Array.isArray(r.characterImages) ? r.characterImages : [],
    backgroundImages: Array.isArray(r.backgroundImages) ? r.backgroundImages : [],
  }));

  // Fallback to Media Library images if none in imageRows
  if (!itemsToConvert.length) {
    const mediaRes = await request<{
      media?: Array<{ type?: string; url?: string; name?: string }>;
    }>("/admin/media", { silentError: true });
    const imgFiles = (mediaRes.data?.media || []).filter((m) => m && m.type === "image" && m.url);
    itemsToConvert = imgFiles.map((m, i) => ({
      mediaUrl: m.url || "",
      filename: m.name || `media_image_${i + 1}.png`,
      label: String(m.name || `Ảnh #${i + 1}`)
        .replace(/\.[^.]+$/, "")
        .slice(0, 22),
      prompt: "",
      aspectRatio: "",
      characterImages: [],
      backgroundImages: [],
    }));
  }

  if (!itemsToConvert.length) {
    pushToast("Chưa có ảnh nào đã tạo xong để chuyển sang mục Tạo Video!", "error");
    return;
  }

  pushingToVideo.value = true;
  pushingTarget.value = target;
  pushingCount.value = itemsToConvert.length;

  try {
    const validVideoAspects = new Set(["9:16", "16:9", "1:1", "4:3", "3:4"]);

    if (target === "consistent") {
      const csStateRes = await request<{ state?: Record<string, unknown> }>(
        "/admin/consistent/state",
        { silentError: true }
      );
      const prevState = (csStateRes.data?.state || {}) as {
        settings?: Record<string, unknown>;
        masterAssets?: { characters?: unknown[]; backgrounds?: unknown[] };
        cards?: Record<string, unknown>[];
        chatHistory?: unknown[];
        lastMergedFilm?: unknown;
      };
      const csCfg = prevState.settings || {};
      const csDefaultPrompt =
        "0-5s:\nChuyển động camera điện ảnh mượt mà tiến nhẹ vào chủ thể theo đúng 100% ảnh tham chiếu đính kèm.\n\n5-15s:\nÁnh sáng tự nhiên sống động, giữ đồng nhất hoàn toàn khuôn mặt, trang phục và bối cảnh.";

      const newCards: Record<string, unknown>[] = [];
      for (let i = 0; i < itemsToConvert.length; i += 1) {
        const item = itemsToConvert[i];
        const csRole = role === "background" ? "background" : "character";
        const refObj = await fetchMediaUrlAsImageRef(item.mediaUrl, item.filename, csRole);
        if (!refObj) continue;
        const cardAspect = validVideoAspects.has(item.aspectRatio)
          ? item.aspectRatio
          : String(csCfg.aspectRatio || "16:9");
        newCards.push({
          id: uid(`cscard_${i + 1}`),
          title: `Cảnh #${i + 1}`,
          shortTitle: item.label || `Cảnh #${i + 1}`,
          prompt: item.prompt ? `${item.prompt}\n\n${csDefaultPrompt}` : csDefaultPrompt,
          aspectRatio: cardAspect,
          duration: String(csCfg.duration || "15s"),
          quality: String(csCfg.quality || "2K"),
          voice: String(csCfg.voice || "female_young"),
          selected: true,
          status: "idle",
          progressPct: 0,
          progressText: "",
          mediaUrl: "",
          filename: "",
          error: "",
          characterImages: csRole === "character" ? [{ ...refObj, dataUrl: "" }] : [],
          backgroundImages: csRole === "background" ? [{ ...refObj, dataUrl: "" }] : [],
          customImages: [],
          selectedCharacterIds: [],
          selectedBackgroundId: "ALL",
        });
      }

      if (!newCards.length) {
        pushToast("Không đọc được file ảnh để chuyển sang Ô Video Đồng Nhất!", "error");
        return;
      }

      const nextState = {
        settings: { ...csCfg, filterStatus: "all" },
        masterAssets: prevState.masterAssets || { characters: [], backgrounds: [] },
        cards: newCards,
        chatHistory: Array.isArray(prevState.chatHistory) ? prevState.chatHistory : [],
        lastMergedFilm: prevState.lastMergedFilm || null,
      };
      const saveCsRes = await request("/admin/consistent/state", {
        method: "POST",
        body: nextState,
      });
      if (saveCsRes.ok) {
        localStorage.setItem("mtm_consistent_state_dirty", "1");
        pushToast(
          `🎬 Đã chuyển ${newCards.length} Ảnh sang Video Đồng Nhất (${newCards.length} Ô ở trạng thái Chờ tạo — Chỉ chạy khi bạn bấm Tạo)!`,
          "success"
        );
        navigateToView("consistent");
      }
      return;
    }

    // Target: Batch Video
    const existingRes = await request<{ rows?: Record<string, unknown>[] }>("/admin/batch-rows", {
      silentError: true,
    });
    const existing = (Array.isArray(existingRes.data?.rows) ? existingRes.data.rows : []).map(
      (r) => ({ ...r, selected: false })
    );

    const defaultFixedPrompt =
      "Tạo video chuyển động điện ảnh mượt mà 2K dựa trên hình ảnh đính kèm, giữ nguyên 100% chi tiết chủ thể, màu sắc và ánh sáng tự nhiên.";

    const newlyPushedRows: Record<string, unknown>[] = [];
    for (let i = 0; i < itemsToConvert.length; i += 1) {
      const item = itemsToConvert[i];
      const refObj = await fetchMediaUrlAsImageRef(item.mediaUrl, item.filename, role);
      if (!refObj) continue;
      const slimRef = { ...refObj, dataUrl: "" };
      const nextIdx = newlyPushedRows.length + 1;
      const rowAspect = validVideoAspects.has(item.aspectRatio) ? item.aspectRatio : "9:16";

      const baseChars =
        role === "character"
          ? [slimRef]
          : slimImageRefListForSave(item.characterImages, 2, false);
      const baseBgs =
        role === "background"
          ? [slimRef]
          : slimImageRefListForSave(item.backgroundImages, 2, false);
      const baseProds = role === "product" ? [slimRef] : [];

      const distinctImgPrompt = String(item.prompt || "").trim();
      const rowVideoPrompt = distinctImgPrompt
        ? `Chuyển động video mượt mà, sống động từ ảnh gốc: ${distinctImgPrompt}`
        : defaultFixedPrompt;

      newlyPushedRows.push({
        id: uid("row"),
        streamId: refObj.id || uid("stream"),
        streamIndex: nextIdx,
        streamLabel: `🎬 Luồng Ảnh #${nextIdx} (${String(item.label || "").slice(0, 16)})`,
        stepOrder: 1,
        mode: "video",
        prompt: rowVideoPrompt,
        customLinePrompt: Boolean(distinctImgPrompt),
        aspectRatio: rowAspect,
        duration: "30s",
        voice: "female_young",
        quality: "2K",
        accountId: "",
        accountName: "Tự động LRU",
        selected: true,
        status: "idle",
        progressPct: 0,
        progressText: "",
        mediaUrl: "",
        filename: "",
        error: "",
        productImage: baseProds[0] || null,
        productImages: baseProds,
        characterImage: baseChars[0] || null,
        characterImages: baseChars,
        backgroundImage: baseBgs[0] || null,
        backgroundImages: baseBgs,
      });
    }

    if (!newlyPushedRows.length) {
      pushToast("Không đọc được file ảnh để tạo luồng Video!", "error");
      return;
    }

    const saveBatchRes = await request("/admin/batch-rows", {
      method: "POST",
      body: { rows: [...newlyPushedRows, ...existing] },
    });
    if (saveBatchRes.ok) {
      localStorage.setItem("mtm_batch_rows_dirty", "1");
      pushToast(
        `🎬 Đã chuyển toàn bộ ${newlyPushedRows.length} Ảnh sang mục Tạo Video (${newlyPushedRows.length} luồng Chờ chạy — Chỉ chạy khi bạn bấm Chạy)!`,
        "success"
      );
      navigateToView("batch");
    }
  } finally {
    pushingToVideo.value = false;
  }
}

// ==================== LIFECYCLE ====================
function handleBeforeUnload() {
  if (!imageRowsHydrated) return;
  try {
    window.megaToolApi.flushStateBeforeClose({
      imageRows: buildSlimImageRowsForDisk(),
    });
  } catch {
    // ignore
  }
}

onMounted(async () => {
  await ensureStudioBaseUrl();
  await Promise.all([loadImageRows(), loadAccounts(), loadSettings(), loadMuseApiStatus()]);
  window.addEventListener("beforeunload", handleBeforeUnload);
});

onBeforeUnmount(() => {
  isUnmounted = true;
  if (imageRowsSaveTimer) {
    clearTimeout(imageRowsSaveTimer);
    imageRowsSaveTimer = null;
  }
  window.removeEventListener("beforeunload", handleBeforeUnload);
});
</script>
