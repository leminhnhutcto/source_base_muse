<template>
  <div class="accounts-view-root" @click="onRootClick">
    <!-- ==================== ROW 1: TOP ACTION & SEARCH BAR ==================== -->
    <div class="acc-mc-topbar">
      <div class="acc-mc-topbar-left">
        <!-- 1. + Thêm tài khoản -->
        <div class="acc-mc-dropdown-wrap" @click.stop>
          <button
            type="button"
            class="btn acc-mc-btn-add"
            @click="togglePopover('add')"
          >
            + Thêm tài khoản
          </button>
          <div v-if="activePopover === 'add'" class="acc-mc-popover">
            <button type="button" class="acc-mc-pop-item" @click="onAddChoice('bulk-login')">
              🚀 Đăng nhập Hàng Loạt (email|pass|2fa · email|link_mail)
            </button>
            <button type="button" class="acc-mc-pop-item" @click="onAddChoice('chrome-login')">
              🌐 Mở Chrome đăng nhập Ních mới
            </button>
            <button type="button" class="acc-mc-pop-item" @click="onAddChoice('muse-api')">
              🔑 Tích hợp API của Muse (Dùng &amp; Tạo Video bằng API)
            </button>
          </div>
        </div>

        <!-- 2. Thư mục ních -->
        <div class="acc-mc-dropdown-wrap" @click.stop>
          <button
            type="button"
            class="btn acc-mc-btn-outline"
            @click="togglePopover('folder')"
          >
            📁 Thư mục ních
          </button>
          <div v-if="activePopover === 'folder'" class="acc-mc-popover">
            <div class="acc-mc-pop-title">CHỌN THƯ MỤC PHÂN LOẠI NÍCH</div>
            <button type="button" class="acc-mc-pop-item" @click="setFilterMode('all')">
              📂 Tất cả tài khoản Muse.ai
            </button>
            <button type="button" class="acc-mc-pop-item" @click="setFilterMode('capable')">
              🎬 Thư mục: Cho đi tạo Video
            </button>
            <button type="button" class="acc-mc-pop-item" @click="setFilterMode('limited')">
              ⏳ Thư mục: Mục Giới Hạn Tuần
            </button>
            <button type="button" class="acc-mc-pop-item" @click="setFilterMode('trained')">
              ✅ Thư mục: Đã huấn luyện xong
            </button>
            <button type="button" class="acc-mc-pop-item" @click="setFilterMode('untrained')">
              ⚪ Thư mục: Chưa huấn luyện
            </button>
            <button type="button" class="acc-mc-pop-item" @click="setFilterMode('die')">
              🔴 Thư mục: Ních DIE / Hết hạn phiên
            </button>
          </div>
        </div>

        <!-- 3. Lọc theo tình trạng -->
        <select
          v-model="statusFilter"
          class="acc-mc-filter-select"
          title="Lọc danh sách tài khoản theo tình trạng"
        >
          <option value="all">Lọc: [ Tất cả tình trạng ({{ accounts.length }}) ]</option>
          <option value="live">Lọc: [ LIVE hoạt động ({{ stats.liveCount }}) ]</option>
          <option value="capable">Lọc: [ Cho đi tạo Video ({{ stats.cleanReadyCount }}) ]</option>
          <option value="limited">Lọc: [ Giới hạn tuần ({{ stats.limitedCount }}) ]</option>
          <option value="die">Lọc: [ DIE / Hết hạn ({{ stats.dieCount }}) ]</option>
          <option value="trained">Lọc: [ Đã huấn luyện ({{ stats.trainedCount }}) ]</option>
          <option value="untrained">Lọc: [ Chưa huấn luyện ({{ stats.untrainedCount }}) ]</option>
        </select>

        <!-- 4. Proxy US-CA Default Pill -->
        <button
          type="button"
          class="btn acc-mc-btn-proxy-pill"
          title="Mở cấu hình Kho Proxy xoay vòng (Mặc định Mỹ & Canada)"
          @click="openFreeProxyModal"
        >
          🌐 {{ topProxySummary }}
        </button>

        <!-- 4B. Muse API Quick Integration Pill -->
        <button
          type="button"
          class="btn acc-mc-btn-outline"
          title="Mở bảng Tích hợp API của Muse để dùng & tạo Video trực tiếp"
          @click="openMuseApiInlinePanel"
        >
          🔑 {{ topMuseApiSummary }}
        </button>

        <!-- 5. Chạy ngầm: Tự HL · Buff Mã · Tách Limit -->
        <button
          type="button"
          class="btn acc-mc-btn-outline"
          title="Mở / Ẩn bảng điều khiển Tiến trình chạy ngầm (Tự Huấn Luyện · Tự Buff Mã Mời · Tự Tách Limit)"
          @click="toggleBgAutomationPanels"
        >
          ⚡ Chạy ngầm: Tự HL · Buff Mã · Tách Limit
        </button>

        <!-- 6. Cấu hình hiển thị -->
        <div class="acc-mc-dropdown-wrap" @click.stop>
          <button
            type="button"
            class="btn acc-mc-btn-outline"
            title="Tùy chỉnh ẩn/hiện cột bảng & các khung công cụ mở rộng"
            @click="togglePopover('display')"
          >
            ☷ Cấu hình hiển thị
          </button>
          <div v-if="activePopover === 'display'" class="acc-mc-popover acc-mc-display-popover">
            <div class="acc-mc-pop-title">CỘT HIỂN THỊ TRÊN BẢNG</div>
            <label
              v-for="col in TOGGLEABLE_COLS"
              :key="col.key"
              class="acc-mc-col-chk"
            >
              <input
                type="checkbox"
                :checked="!hiddenCols.has(col.key)"
                @change="toggleColumnVisibility(col.key, ($event.target as HTMLInputElement).checked)"
              />
              <span>{{ col.label }}</span>
            </label>
            <div class="acc-mc-pop-divider"></div>
            <div class="acc-mc-pop-title">ĐỘ RỘNG CỘT (KÉO VẠCH TIÊU ĐỀ)</div>
            <div class="acc-mc-drawer-pills-grid">
              <button type="button" class="btn btn-xs" @click="autoFitAllColumns">
                ↔ Tự mở đủ chữ
              </button>
              <button type="button" class="btn btn-xs" @click="resetColumnWidths">
                ↺ Mặc định cột
              </button>
            </div>
            <div class="acc-mc-pop-divider"></div>
            <div class="acc-mc-pop-title">KHUNG CÔNG CỤ MỞ RỘNG</div>
            <div class="acc-mc-drawer-pills-grid">
              <button type="button" class="btn btn-xs" @click="toggleBox('setupCards')">
                {{ boxHidePrefs.setupCards ? "👁 Hiện API & Proxy" : "🙈 Ẩn API & Proxy" }}
              </button>
              <button type="button" class="btn btn-xs" @click="toggleBox('training')">
                {{ boxHidePrefs.training ? "👁 Hiện Huấn luyện" : "🙈 Ẩn Huấn luyện" }}
              </button>
              <button type="button" class="btn btn-xs" @click="toggleBox('inviteBuff')">
                {{ boxHidePrefs.inviteBuff ? "👁 Hiện Buff mã" : "🙈 Ẩn Buff mã" }}
              </button>
              <button type="button" class="btn btn-xs" @click="toggleBox('smartCheck')">
                {{ boxHidePrefs.smartCheck ? "👁 Hiện Bộ lọc" : "🙈 Ẩn Bộ lọc" }}
              </button>
              <button type="button" class="btn btn-xs" @click="toggleBox('topToolbar')">
                {{ boxHidePrefs.topToolbar ? "👁 Hiện thanh nút" : "🙈 Ẩn thanh nút" }}
              </button>
              <button type="button" class="btn btn-xs" @click="toggleAllFourBoxes">
                {{ allFourBoxesHidden ? "👁 Hiện lại 4 mục" : "🙈 Ẩn hết 4 mục" }}
              </button>
            </div>
          </div>
        </div>

        <!-- 7. Xóa đã chọn -->
        <button
          type="button"
          class="btn acc-mc-btn-delete"
          :disabled="selectedAccountIds.size === 0"
          title="Xóa các tài khoản đang tích chọn (Phím tắt: DEL)"
          @click="deleteSelectedAccounts"
        >
          🗑 Xóa đã chọn ({{ selectedAccountIds.size }})
        </button>
      </div>

      <!-- Right Search Cluster -->
      <div class="acc-mc-topbar-right">
        <span class="acc-mc-search-label">Tùy chọn tìm kiếm:</span>
        <select v-model="searchField" class="acc-mc-search-select">
          <option value="all">Email / Tên ních</option>
          <option value="proxy">Proxy / IP Quốc gia</option>
          <option value="note">Tình trạng / Ghi chú</option>
        </select>
        <div class="acc-mc-search-input-wrap">
          <input
            v-model="searchQuery"
            type="text"
            class="acc-mc-search-input"
            placeholder="Nhập từ khóa lọc nhanh..."
          />
          <span class="acc-mc-search-magnifier">🔍</span>
        </div>
      </div>

      <!-- SECONDARY ADVANCED TOOLBAR (Mặc định ẩn gọn) -->
      <div v-if="!boxHidePrefs.topToolbar" class="acc-secondary-toolbar">
        <div class="acc-login-proxy-bar">
          <input
            v-model="loginProxyInput"
            type="text"
            class="acc-login-proxy-input"
            placeholder="🌍 Proxy đăng nhập ních mới (ip:port:user:pass)..."
          />
          <button
            type="button"
            class="btn btn-sm"
            :disabled="testingLoginProxy"
            @click="testLoginProxy"
          >
            {{ testingLoginProxy ? "⏳..." : "📡" }}
          </button>
          <select v-model.number="multiLoginCount" class="acc-compact-select" style="width: 118px">
            <option v-for="n in 10" :key="n" :value="n">
              {{ n === 1 ? "1 ních mới" : `${n} ních cùng lúc` }}
            </option>
          </select>
          <button type="button" class="btn btn-primary btn-sm" @click="startBrowserLogin">
            {{
              pendingBrowserLogins > 0
                ? `🌐 + Mở thêm Chrome (Đang chờ ${pendingBrowserLogins} cửa sổ...)`
                : "🌐 + Mở Chrome đăng nhập Ních mới"
            }}
          </button>
        </div>

        <button type="button" class="btn btn-primary btn-sm" @click="openBulkAutoLoginModal">
          🚀 Đăng nhập Hàng Loạt
        </button>
        <button type="button" class="btn btn-sm" @click="openInviteBuffModal">
          🎁 Buff Mã Mời Hàng Loạt
        </button>
        <button
          type="button"
          class="btn btn-sm"
          :disabled="Boolean(trainingStatus.running)"
          @click="startBulkTraining(false)"
        >
          {{
            trainingStatus.running
              ? `⏳ Đang huấn luyện (${trainingProgressPct}%)...`
              : "🎯 Huấn Luyện Tất Cả"
          }}
        </button>
        <button type="button" class="btn btn-sm" @click="openFreeProxyModal">
          🌍 Kho Proxy 4 Nước
        </button>
        <button type="button" class="btn btn-sm" @click="bulkProxyModalOpen = true">
          🌍 Gắn Proxy Hàng Loạt
        </button>
        <label class="acc-pill-toggle">
          <input v-model="autoRepairOnRed" type="checkbox" @change="onToggleAutoRepairOnRed" />
          <span>🛠️ Tự sửa lỗi khi báo đỏ</span>
        </label>
        <button
          type="button"
          class="btn btn-sm"
          :disabled="repairingRed"
          @click="autoRepairAllRed"
        >
          {{ repairingRed ? "⏳ Đang sửa ngầm..." : "⚡ Tự sửa hết Ních Đỏ" }}
        </button>
        <button
          type="button"
          class="btn btn-primary btn-sm"
          :disabled="Boolean(smartCheckStatus.running)"
          @click="startSmartCheckFlow({})"
        >
          {{
            smartCheckStatus.running
              ? `⏳ Đang Hỏi & Đếm (${smartCheckStatus.checked || 0}/${smartCheckStatus.total || 0})...`
              : "🔍 Hỏi & Đếm Video Thật Từng Ních"
          }}
        </button>
        <button
          type="button"
          class="btn btn-danger btn-sm"
          :disabled="purgingDead"
          @click="purgeDeadAccounts"
        >
          🧹 Dọn Sạch Ních DIE
        </button>
        <button
          type="button"
          class="btn btn-danger btn-sm"
          :disabled="accounts.length === 0"
          @click="bulkDeleteTopAction"
        >
          {{
            selectedAccountIds.size > 0
              ? `🗑 Xóa Hàng Loạt (${selectedAccountIds.size})`
              : "🗑 Xóa Hàng Loạt Ních"
          }}
        </button>
        <button
          type="button"
          class="btn btn-sm"
          :disabled="Boolean(smartCheckStatus.running)"
          @click="startSmartCheckFlow({ forceAutoRemove: false })"
        >
          🔍 Check LIVE / DIE (+48h)
        </button>
        <button
          type="button"
          class="btn btn-sm"
          style="color: var(--warning); border-color: rgba(245, 158, 11, 0.45)"
          @click="openResetMemoryModal('all')"
        >
          🧹 Làm mới dữ liệu phiên
        </button>
        <button type="button" class="btn btn-sm" @click="openStudioDownload('/admin/extension.zip')">
          🧩 Tải Chrome Extension (.zip)
        </button>
        <button
          type="button"
          class="btn btn-sm"
          @click="openStudioDownload('/admin/tampermonkey.user.js')"
        >
          🐒 Script Tampermonkey
        </button>
      </div>
    </div>

    <!-- ==================== COLLAPSIBLE INLINE DRAWERS ==================== -->
    <div v-if="!allThreeInlineDrawersHidden" class="acc-inline-bars-wrap">
      <!-- Smart Account Check Drawer -->
      <div v-if="!boxHidePrefs.smartCheck" class="acc-clean-drawer">
        <div class="acc-clean-drawer-row">
          <div class="acc-clean-drawer-left">
            <strong class="acc-clean-drawer-title">🛡️ Hỏi Đếm Video &amp; Tách Ních Giới Hạn:</strong>
            <span class="badge badge-success">
              🎬 Tạo Video: <strong>{{ smartCheckStatus.running ? smartCheckStatus.usableCount || 0 : stats.cleanReadyCount }}</strong>
            </span>
            <span class="badge">
              📼 Đã tạo: <strong>{{ smartCheckStatus.running ? smartCheckStatus.totalRealVideosCounted || 0 : stats.totalRealVideos }} video</strong>
            </span>
            <span class="badge badge-warning">
              ⏳ Giới hạn: <strong>{{ smartCheckStatus.running ? smartCheckStatus.limitedCount || 0 : stats.limitedCount }}</strong>
            </span>
            <span class="badge">🔄 Tối ưu IP: <strong>{{ smartCheckStatus.upgradedProxyCount || 0 }}</strong></span>
            <span class="badge badge-danger">
              🔴 DIE: <strong>{{ smartCheckStatus.running ? smartCheckStatus.deadClosedCount || 0 : stats.dieCount }}</strong>
            </span>
            <span class="acc-clean-drawer-hint">{{ smartCheckSummaryText }}</span>
          </div>
          <div class="acc-clean-drawer-right">
            <label class="acc-pill-toggle">
              <input v-model="autoRemoveDeadOnCheck" type="checkbox" @change="saveAutoRemoveDeadPref" />
              <span>🗑️ Tự đóng &amp; bỏ ních DIE</span>
            </label>
            <button
              type="button"
              class="btn btn-primary btn-sm"
              :disabled="Boolean(smartCheckStatus.running)"
              @click="startSmartCheckFlow({})"
            >
              {{
                smartCheckStatus.running
                  ? `⏳ Đang hỏi đếm ${smartCheckStatus.checked || 0}/${smartCheckStatus.total || 0}...`
                  : "🔍 Check & Đếm Ngay"
              }}
            </button>
            <button
              v-if="smartCheckStatus.running"
              type="button"
              class="btn btn-danger btn-sm"
              @click="stopSmartCheck"
            >
              ⏹ Dừng Check
            </button>
            <button type="button" class="btn btn-sm" @click="hideBox('smartCheck')">🙈 Ẩn</button>
          </div>
        </div>
        <div v-if="smartCheckStatus.running || (smartCheckStatus.checked || 0) > 0" style="margin-top: 6px">
          <div class="acc-mini-progress-track">
            <div class="acc-mini-progress-fill" :style="{ width: `${smartCheckPct}%` }"></div>
          </div>
        </div>
        <div v-if="stats.limitedCount > 0 && !smartCheckStatus.running" class="acc-limited-mini-note">
          ⏳ Đã tự tách riêng <strong>{{ stats.limitedCount }}</strong> ních giới hạn tuần (không đưa vào luồng tạo Video).
        </div>
      </div>

      <!-- Muse Training Inline Drawer -->
      <div v-if="!boxHidePrefs.training" class="acc-clean-drawer">
        <div class="acc-clean-drawer-row">
          <div class="acc-clean-drawer-left">
            <strong class="acc-clean-drawer-title">🎯 Huấn Luyện Muse Hàng Loạt:</strong>
            <span class="badge badge-success">✅ Đã HL: <strong>{{ stats.trainedCount }}</strong></span>
            <span class="badge badge-warning">⚪ Chưa HL: <strong>{{ stats.untrainedCount }}</strong></span>
            <span class="acc-clean-drawer-hint">
              {{ trainingStatus.phaseLabel || "Đồng bộ ngầm 100% mô tả yêu cầu (tự chạy lại khi lỗi)" }}
            </span>
          </div>
          <div class="acc-clean-drawer-right">
            <label class="acc-pill-toggle">
              <input v-model="autoTrainAllAccounts" type="checkbox" @change="onToggleAutoTrain" />
              <span>⚡ Tự huấn luyện</span>
            </label>
            <select
              v-model.number="trainConcurrency"
              class="acc-compact-select"
              style="width: 94px"
              @change="onChangeTrainConcurrency"
            >
              <option v-for="n in [1, 2, 3, 4, 5, 6, 8, 10]" :key="n" :value="n">
                {{ n }} luồng
              </option>
            </select>
            <button
              type="button"
              class="btn btn-primary btn-sm"
              :disabled="Boolean(trainingStatus.running)"
              @click="startBulkTraining(false)"
            >
              {{
                trainingStatus.running
                  ? `⏳ Đang huấn luyện (${trainingProgressPct}%)...`
                  : "🚀 Huấn Luyện Tất Cả"
              }}
            </button>
            <button
              type="button"
              class="btn btn-sm"
              :disabled="Boolean(trainingStatus.running)"
              @click="startBulkTraining(true)"
            >
              ⚡ Ních Chưa HL
            </button>
            <button
              v-if="trainingStatus.running"
              type="button"
              class="btn btn-danger btn-sm"
              @click="stopBulkTraining"
            >
              ⏹ Dừng
            </button>
            <button type="button" class="btn btn-sm" @click="hideBox('training')">🙈 Ẩn</button>
          </div>
        </div>
        <div v-if="trainingStatus.running || trainingStatus.jobId" style="margin-top: 6px">
          <div class="acc-mini-progress-track">
            <div class="acc-mini-progress-fill" :style="{ width: `${trainingProgressPct}%` }"></div>
          </div>
          <div v-if="trainingLiveEventText" style="margin-top: 4px; font-size: 11px; font-weight: 600">
            {{ trainingLiveEventText }}
          </div>
        </div>
      </div>

      <!-- Invite Buff Inline Drawer -->
      <div v-if="!boxHidePrefs.inviteBuff" class="acc-clean-drawer">
        <div class="acc-clean-drawer-row">
          <div class="acc-clean-drawer-left">
            <strong class="acc-clean-drawer-title">🎁 Buff Mã Mời Hàng Loạt (Chạy Ngầm):</strong>
            <span class="badge badge-success">🔑 Có mã: <strong>{{ inviteStatsSummary.codes }}</strong></span>
            <span class="badge badge-success">🎁 Đã buff: <strong>{{ inviteStatsSummary.buffed }}</strong></span>
            <span class="badge badge-warning">💎 <strong>+{{ inviteStatsSummary.tokens }} Tỷ Token</strong></span>
            <span class="badge">🟡 Chờ buff: <strong>{{ inviteStatsSummary.pending }}</strong></span>
            <span class="acc-clean-drawer-hint">
              {{ inviteBuffStatus.phaseLabel || "Tự lấy mã & buff chéo ngầm (+1 Tỷ Token/ních)" }}
            </span>
          </div>
          <div class="acc-clean-drawer-right">
            <label class="acc-pill-toggle">
              <input
                type="checkbox"
                :checked="autoBuffInviteOnLogin"
                @change="setAutoBuffInviteOnLogin(($event.target as HTMLInputElement).checked)"
              />
              <span>🤖 Tự buff khi đăng nhập</span>
            </label>
            <button
              type="button"
              class="btn btn-primary btn-sm"
              :disabled="Boolean(inviteBuffStatus.running)"
              @click="startInviteBuffFlow({ onlyScan: false })"
            >
              {{
                inviteBuffStatus.running
                  ? `⏳ Đang chạy ngầm (${inviteBuffPct}%)...`
                  : "🎁 Tự Buff Chéo Tất Cả"
              }}
            </button>
            <button
              type="button"
              class="btn btn-sm"
              :disabled="Boolean(inviteBuffStatus.running)"
              @click="startInviteBuffFlow({ onlyScan: true })"
            >
              🔍 Quét Mã
            </button>
            <button type="button" class="btn btn-sm" @click="openInviteBuffModal">
              📋 Chi Tiết
            </button>
            <button
              v-if="inviteBuffStatus.running"
              type="button"
              class="btn btn-danger btn-sm"
              @click="stopInviteBuff"
            >
              ⏹ Dừng Buff
            </button>
            <button type="button" class="btn btn-sm" @click="hideBox('inviteBuff')">🙈 Ẩn</button>
          </div>
        </div>
        <div v-if="inviteBuffStatus.running || (inviteBuffStatus.totalAccounts || 0) > 0" style="margin-top: 6px">
          <div class="acc-mini-progress-track">
            <div class="acc-mini-progress-fill" :style="{ width: `${inviteBuffPct}%` }"></div>
          </div>
          <div v-if="inviteLiveFeedText" style="margin-top: 4px; font-size: 11px; font-weight: 600">
            {{ inviteLiveFeedText }}
          </div>
        </div>
      </div>
    </div>

    <!-- Bulk Auto-Login Live Banner -->
    <div v-if="showBulkLoginBanner" class="acc-clean-drawer">
      <div class="acc-clean-drawer-row">
        <span style="font-size: 12px; font-weight: 700">
          🚀 Đang tự động đăng nhập hàng loạt: Đã xong {{ bulkLoginStatus.completed || 0 }}/{{ bulkLoginStatus.total || 0 }} ních
          (🟢 LIVE: {{ bulkLoginStatus.succeeded || 0 }} · 🔴 Lỗi: {{ bulkLoginStatus.failed || 0 }} · Đang mở {{ bulkLoginStatus.runningCount || bulkLoginStatus.activeWorkers || 0 }} luồng Chrome)
        </span>
        <div class="acc-clean-drawer-right">
          <button type="button" class="btn btn-primary btn-sm" @click="openBulkAutoLoginModal">
            👁 Xem tiến trình
          </button>
          <button type="button" class="btn btn-danger btn-sm" @click="stopBulkLoginFromBanner">
            ⏹ Dừng chạy
          </button>
          <button type="button" class="btn btn-sm" @click="bulkBannerUserHidden = true">
            🙈 Ẩn
          </button>
        </div>
      </div>
    </div>

    <!-- ==================== SETUP CARDS GRID (MUSE API & PROXY) ==================== -->
    <div v-if="!boxHidePrefs.setupCards" class="acc-setup-grid">
      <!-- Card 1: Muse API Integration -->
      <div class="acc-clean-setup-card">
        <div class="acc-setup-card-head">
          <span>🔑 Tích Hợp API Của Muse — Dùng &amp; Tạo Video Trực Tiếp</span>
          <div class="row" style="gap: 6px">
            <button type="button" class="btn btn-primary btn-sm" @click="openBulkAutoLoginModal">
              🚀 Tự Đăng Nhập Hàng Loạt (Tối đa 10 luồng)
            </button>
            <button type="button" class="btn btn-sm" @click="hideBox('setupCards')">🙈 Ẩn</button>
          </div>
        </div>

        <div class="row" style="justify-content: space-between; gap: 8px">
          <label class="acc-pill-toggle">
            <input v-model="museApiForm.enabled" type="checkbox" @change="saveMuseApiConfig(false)" />
            <span>⚡ Bật dùng API Muse để tạo Video / Ảnh / Chat</span>
          </label>
          <select v-model="museApiForm.mode" class="acc-compact-select" style="width: 245px">
            <option value="prefer_api">Ưu tiên API Muse (Hết quota tự sang Ních)</option>
            <option value="api_only">Chỉ chạy bằng API Muse (Không mở Chrome)</option>
            <option value="hybrid_pool">Chạy song song API Muse + Ních Muse</option>
          </select>
        </div>

        <div class="acc-form-row-2">
          <div>
            <label class="acc-field-label">🌐 Muse API Base URL</label>
            <input
              v-model="museApiForm.baseUrl"
              type="text"
              placeholder="https://api.meta.ai/v1"
              @input="museApiDirty = true"
            />
          </div>
          <div>
            <label class="acc-field-label">🎬 Model Tạo Video &amp; 🎯 Hạn mức lượt/Key (0 = Auto)</label>
            <div class="row" style="gap: 6px">
              <input
                v-model="museApiForm.videoModel"
                type="text"
                style="flex: 1"
                placeholder="muse-video-2"
                @input="museApiDirty = true"
              />
              <input
                v-model.number="museApiForm.budgetLimit"
                type="number"
                min="0"
                step="1"
                style="width: 92px"
                placeholder="0 = Auto"
                @input="museApiDirty = true"
              />
            </div>
          </div>
        </div>

        <div>
          <label class="acc-field-label">🔑 Danh sách Muse API Key (Mỗi dòng 1 Key — Tự xoay vòng nhiều Key)</label>
          <textarea
            ref="museApiKeysInputRef"
            v-model="museApiForm.keys"
            rows="2"
            placeholder="Dán Muse API Key (VD: sk-muse-... hoặc key|https://api.meta.ai/v1)..."
            @input="museApiDirty = true"
          ></textarea>
        </div>

        <div class="row" style="justify-content: space-between; gap: 8px">
          <span class="badge" :class="museApiStatusBadgeClass">{{ museApiStatusBadgeText }}</span>
          <div class="row" style="gap: 6px">
            <button
              type="button"
              class="btn btn-sm"
              :disabled="checkingMuseQuota"
              @click="checkMuseApiQuota"
            >
              {{ checkingMuseQuota ? "⏳ Đang check..." : "🔍 Check Dung Lượng" }}
            </button>
            <button
              type="button"
              class="btn btn-sm"
              :disabled="testingMuseApi"
              @click="testMuseApi"
            >
              {{ testingMuseApi ? "⏳ Đang test..." : "🧪 Kiểm tra API" }}
            </button>
            <button
              type="button"
              class="btn btn-primary btn-sm"
              :disabled="savingMuseApi"
              @click="saveMuseApiConfig(true)"
            >
              {{ savingMuseApi ? "⏳ Đang lưu..." : "💾 Lưu & Dùng API Muse" }}
            </button>
          </div>
        </div>

        <div v-if="(museApiStatus.keyCount || 0) > 0" class="muse-api-quota-box">
          <div class="muse-api-quota-summary-row">
            <span class="muse-api-quota-summary-title">
              📊 Dung lượng còn lại: {{ museApiStatus.quotaSummary?.headlineVi || `${museApiStatus.keyCount} API Key` }}
            </span>
            <span class="muse-api-quota-summary-sub">
              {{ museApiQuotaSubline }}
            </span>
          </div>
          <div class="muse-api-quota-key-grid">
            <div
              v-for="k in museApiStatus.keys || []"
              :key="`${k.index}-${k.masked}`"
              class="muse-api-key-meter-card"
            >
              <div class="muse-api-key-meter-top">
                <span class="muse-api-key-id">#{{ k.index || 1 }} {{ k.masked || "API Key" }}</span>
                <span class="badge" :class="museKeyBadge(k).cls" style="font-size: 10px; padding: 1px 6px">
                  {{ museKeyBadge(k).text }}
                </span>
              </div>
              <div class="muse-api-key-remain" :class="museKeyTone(k)">
                {{ k.quota?.displayRemainingVi || "Sẵn sàng chạy" }}
              </div>
              <div class="muse-api-key-bar-track">
                <div
                  class="muse-api-key-bar-fill"
                  :class="museKeyTone(k)"
                  :style="{ width: `${museKeyPct(k)}%` }"
                ></div>
              </div>
              <div class="muse-api-key-sub">
                <span>{{ k.quota?.displaySubVi || `Đã tạo: ${k.videosCreated || 0} Video` }}</span>
                <span>{{ k.lastLatencyMs ? `${k.lastLatencyMs}ms` : "" }}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Card 2: Proxy Pool & Quick Global Proxy -->
      <div class="acc-clean-setup-card">
        <div class="acc-setup-card-head">
          <span>🇺🇸🇨🇦 Chế độ Proxy Mặc Định (US &amp; Canada) / Chạy IP Mình</span>
          <div class="row" style="gap: 5px">
            <button
              type="button"
              class="btn btn-sm"
              style="color: var(--warning); border-color: rgba(245, 158, 11, 0.45)"
              @click="disableAllProxies"
            >
              🏠 Chạy IP mình
            </button>
            <button type="button" class="btn btn-primary btn-sm" @click="openFreeProxyModal">
              📋 Kho Proxy ({{ freeProxyStats.total || 0 }})
            </button>
            <button type="button" class="btn btn-sm" @click="bulkProxyModalOpen = true">
              ➕ Dán Proxy Riêng
            </button>
            <button type="button" class="btn btn-sm" @click="hideBox('setupCards')">🙈 Ẩn</button>
          </div>
        </div>

        <div class="free-pool-hero-box">
          <div class="free-pool-hero-top">
            <label class="acc-pill-toggle">
              <input
                type="checkbox"
                :checked="Boolean(freeProxyStats.useFreeProxyPool)"
                @change="
                  toggleFreeProxyPool({
                    enabled: ($event.target as HTMLInputElement).checked,
                    countries: freeProxyStats.freeProxyCountries || 'US,CA',
                  })
                "
              />
              <span>🔄 Tự động Xoay Vòng Proxy Mỹ &amp; Canada (Mặc định)</span>
            </label>
            <select
              class="acc-compact-select"
              style="width: 205px"
              :value="freeProxyStats.freeProxyCountries || 'US,CA'"
              @change="
                toggleFreeProxyPool({
                  enabled: Boolean(freeProxyStats.useFreeProxyPool),
                  countries: ($event.target as HTMLSelectElement).value || 'US,CA',
                })
              "
            >
              <option value="US,CA">🇺🇸🇨🇦 Mỹ &amp; Canada (Mặc định)</option>
              <option value="US,CA,MX,SG">US · CA · MX · SG (4 nước)</option>
              <option value="US">Chỉ Mỹ (US)</option>
              <option value="CA">Chỉ Canada (CA)</option>
              <option value="SG">Chỉ Singapore (SG)</option>
              <option value="MX">Chỉ Mexico (MX)</option>
            </select>
          </div>

          <div class="free-pool-stats-row">
            <div class="row" style="gap: 6px">
              <span class="badge">Tổng kho: <strong>{{ freeProxyStats.total || 0 }}</strong></span>
              <span class="badge badge-success">🟢 LIVE: <strong>{{ freeProxyStats.liveCount || 0 }}</strong></span>
              <span class="badge badge-danger">🔴 DIE: <strong>{{ freeProxyStats.dieCount || 0 }}</strong></span>
            </div>
            <div class="row" style="gap: 5px">
              <button
                type="button"
                class="btn btn-primary btn-sm"
                @click="quickCheckFreePool"
              >
                ⚡ Check LIVE/DIE
              </button>
              <button
                type="button"
                class="btn btn-sm"
                :disabled="rotatingPool"
                @click="rotateAllFreePool"
              >
                {{ rotatingPool ? "⏳ Đang đổi..." : "🔄 Đổi IP Mới" }}
              </button>
            </div>
          </div>
        </div>

        <div class="proxy-quick-global-box">
          <div class="row" style="gap: 6px">
            <input
              v-model="quickGlobalProxyInput"
              type="text"
              style="flex: 1; min-width: 170px"
              placeholder="Proxy / VLESS dùng chung (ip:port:user:pass / vless://)..."
            />
            <button
              type="button"
              class="btn btn-sm"
              :disabled="testingQuickGlobal"
              @click="testQuickGlobalProxy"
            >
              {{ testingQuickGlobal ? "⏳..." : "📡 Check IP" }}
            </button>
            <button
              type="button"
              class="btn btn-primary btn-sm"
              :disabled="savingQuickGlobal"
              @click="saveQuickGlobalProxy"
            >
              💾 Lưu
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- ==================== MAIN 12-COLUMN SPREADSHEET BOARD ==================== -->
    <div class="acc-mc-board">
      <!-- Summary Strip -->
      <div class="acc-mc-summary-strip">
        <div class="acc-mc-summary-left">
          <span class="acc-mc-summary-lead">
            Danh sách tài khoản: [ Đã chọn: <strong>{{ selectedAccountIds.size }}</strong> |
            Bôi đen: <strong class="acc-mc-hl-num">{{ highlightedAccountIds.size }}</strong> |
            Tổng: <strong>{{ accounts.length }}</strong> ]
          </span>
          <span
            class="acc-mc-stat-chip chip-live"
            title="Bấm để lọc toàn bộ ních LIVE"
            @click="toggleQuickFilter('live')"
          >
            ● LIVE: <strong>{{ stats.liveCount }}</strong>
          </span>
          <span
            class="acc-mc-stat-chip chip-video"
            title="Bấm để lọc ních Cho đi tạo Video"
            @click="toggleQuickFilter('capable')"
          >
            ▶ Cho đi tạo Video: <strong>{{ stats.cleanReadyCount }}</strong>
          </span>
          <span
            class="acc-mc-stat-chip chip-limit"
            title="Bấm để lọc ních Giới hạn tuần"
            @click="toggleQuickFilter('limited')"
          >
            ⏳ Giới hạn tuần: <strong>{{ stats.limitedCount }}</strong>
          </span>
          <span
            class="acc-mc-stat-chip chip-die"
            title="Bấm để lọc ních DIE / Hết hạn"
            @click="toggleQuickFilter('die')"
          >
            ✕ DIE: <strong>{{ stats.dieCount }}</strong>
          </span>
          <span
            class="acc-mc-stat-chip chip-blue"
            title="Tổng số lượng Video đã tạo (Bấm để sắp xếp theo Video đã tạo)"
            @click="sortByRealVideos"
          >
            🎬 Video đã tạo: <strong>{{ stats.totalRealVideos }}</strong>
          </span>
          <span class="acc-mc-stat-chip chip-buff" title="Tổng thưởng Token từ tự buff mã mời chéo">
            🎁 Thưởng Buff: <strong>+{{ stats.bonusBillions }} Tỷ Token</strong>
          </span>
        </div>
        <div class="acc-mc-summary-right">
          <span>Bôi đen dòng + bấm</span>
          <span class="acc-mc-kbd-pill">Chuột phải</span>
          <span>để chọn mục Check</span>
        </div>
      </div>

      <!-- 12-Column Resizable & Sortable Table -->
      <div ref="tableScrollRef" class="acc-mc-table-scroll">
        <table
          ref="tableRef"
          class="acc-mc-table"
          :style="{ minWidth: `${totalVisibleTableWidth}px`, width: tableWidthStyle }"
        >
          <colgroup>
            <col
              v-for="(col, cIdx) in COLUMNS"
              :key="col.key"
              :style="col.toggleKey && hiddenCols.has(col.toggleKey) ? { display: 'none' } : { width: `${colWidths[cIdx]}px` }"
            />
          </colgroup>
          <thead>
            <tr>
              <th class="col-chk">
                <label
                  class="acc-mc-th-chk-label"
                  title="Tích chọn / bỏ chọn tất cả dòng đang hiển thị"
                  @click.prevent="toggleSelectAllVisible"
                >
                  <span>Chọn</span>
                </label>
              </th>
              <th
                v-for="(col, cIdx) in COLUMNS.slice(1)"
                :key="col.key"
                v-show="!col.toggleKey || !hiddenCols.has(col.toggleKey)"
                :class="[
                  col.thClass,
                  'acc-sortable-th',
                  { 'is-sorted': sortBy === col.sortKey },
                ]"
                :title="col.title"
                @click="onHeaderClick(col.sortKey)"
              >
                {{ col.label }}
                <span class="acc-sort-ind" aria-hidden="true">
                  {{ sortBy !== col.sortKey ? "⇅" : sortDir === "asc" ? "▲" : "▼" }}
                </span>
                <span
                  class="eb-col-resizer"
                  :class="{ 'is-resizing': resizingColIdx === cIdx + 1 }"
                  title="Kéo qua trái / phải để xem đủ chữ · Nhấp đúp để tự mở rộng vừa đủ chữ"
                  @click.stop
                  @mousedown.stop.prevent="startColumnResize($event, cIdx + 1)"
                  @dblclick.stop.prevent="autoFitColumn(cIdx + 1)"
                ></span>
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="accounts.length === 0" class="acc-mc-empty-row">
              <td :colspan="visibleColumnCount">
                Chưa có tài khoản Muse.ai nào. Bấm <strong>+ Thêm tài khoản</strong> hoặc
                <strong>🔑 API Muse</strong> ở góc trái trên để Đăng nhập Hàng Loạt hoặc dùng API Muse trực tiếp.
              </td>
            </tr>
            <tr v-else-if="preparedRows.length === 0" class="acc-mc-empty-row">
              <td :colspan="visibleColumnCount">
                Không có tài khoản nào khớp bộ lọc hiện tại. Hãy đổi mục <strong>Lọc</strong> hoặc xóa từ khóa tìm kiếm.
              </td>
            </tr>
            <tr
              v-for="(r, idx) in preparedRows"
              :key="r.accId"
              class="acc-mc-row"
              :class="{
                'row-limit': r.isLim,
                'row-die': r.isDead,
                'is-checked': selectedAccountIds.has(r.accId),
                'is-highlighted': highlightedAccountIds.has(r.accId),
              }"
              @mousedown="onRowMouseDown($event, r.accId, idx)"
              @mouseover="onRowMouseOver($event, idx)"
              @contextmenu.prevent="onRowContextMenu($event, r.accId)"
            >
              <td class="col-chk">
                <input
                  type="checkbox"
                  :checked="selectedAccountIds.has(r.accId)"
                  @click.stop
                  @change="toggleRowSelect(r.accId, ($event.target as HTMLInputElement).checked)"
                />
              </td>
              <td class="col-stt">{{ idx + 1 }}</td>
              <td
                class="col-email"
                :title="`${r.emailLabel} (ID: ${r.accId} · :${r.acc.cdp_port || 9225})`"
              >
                {{ r.emailLabel }}
              </td>
              <td v-show="!hiddenCols.has('tokens')" class="col-tokens">
                <div
                  class="acc-meter-cell"
                  :title="`${r.meter.tokenTitleTxt} (${r.meter.tokenRemainPct}%) · ${r.meter.weeklySubTxt}`"
                >
                  <div class="acc-meter-top">
                    <span class="acc-meter-tok-title" :class="{ 'is-dead': r.isDead }">
                      {{ r.meter.tokenTitleTxt }}
                    </span>
                    <span class="acc-meter-tok-pct">{{ r.meter.tokenRemainPct }}%</span>
                  </div>
                  <div class="acc-meter-bar">
                    <div
                      class="acc-meter-fill"
                      :class="r.isDead ? 'fill-dead' : 'fill-token'"
                      :style="{ width: `${r.meter.tokenRemainPct}%` }"
                    ></div>
                  </div>
                  <div class="acc-meter-bottom">
                    <span class="acc-meter-sub">{{ r.meter.weeklySubTxt }}</span>
                  </div>
                </div>
              </td>
              <td v-show="!hiddenCols.has('videos')" class="col-videos col-turns">
                <div
                  class="acc-meter-cell"
                  :title="`🎬 Đã tạo: ${r.realVideos} video (Hạn mức tuần ~${r.meter.maxTurnsCap} lượt)`"
                >
                  <div class="acc-meter-top">
                    <span class="acc-turns-ratio" :class="r.turnsRatioCls">
                      {{ r.meter.usedTurnsDisplay }} / ~{{ r.meter.maxTurnsCap }}
                    </span>
                    <span v-if="r.isDead" class="acc-turns-die-pill">Hết phiên</span>
                    <span v-else-if="r.isPaused" class="acc-turns-limit-pill">Tạm dừng</span>
                    <span v-else-if="r.isLim" class="acc-turns-limit-pill">Hết lượt 7d</span>
                    <span v-else class="acc-turns-rem">~{{ r.meter.remTurns }} còn</span>
                  </div>
                  <div class="acc-meter-bar">
                    <div
                      class="acc-meter-fill"
                      :class="r.turnsBarCls"
                      :style="{ width: `${r.turnsBarPct}%` }"
                    ></div>
                  </div>
                  <div class="acc-meter-bottom">
                    <template v-if="r.isDead">
                      <span class="acc-meter-sub">Cần đăng nhập lại</span>
                    </template>
                    <template v-else-if="r.isPaused">
                      <span class="acc-meter-sub">Đang tạm dừng</span>
                    </template>
                    <template v-else-if="r.isLim">
                      <span class="acc-meter-sub">Mở lại: {{ r.meter.reopenShort }}</span>
                      <button
                        type="button"
                        class="acc-turns-reopen-btn"
                        title="Bấm để mở lại cho ních này đi tạo Video"
                        @click.stop="unlockSingleAccount(r.accId)"
                      >
                        Mở lại
                      </button>
                    </template>
                    <template v-else>
                      <span class="acc-meter-sub">Ảnh &amp; Video sẵn sàng</span>
                    </template>
                  </div>
                </div>
              </td>
              <td
                v-show="!hiddenCols.has('proxy')"
                class="col-proxy"
                :title="r.acc.proxy_display || r.proxyText"
              >
                {{ r.proxyText }}
              </td>
              <td class="col-cat">
                <span v-if="r.isDead" class="acc-mc-cat cat-die">Hết hạn phiên</span>
                <span v-else-if="r.isPaused" class="acc-mc-cat cat-muted">Tạm dừng</span>
                <span v-else-if="r.isLim" class="acc-mc-cat cat-limit">Giới hạn tuần</span>
                <span v-else class="acc-mc-cat cat-video">Cho tạo Video</span>
              </td>
              <td v-show="!hiddenCols.has('train')" class="col-train">
                <span
                  v-if="r.acc.muse_trained"
                  class="acc-mc-train train-yes"
                  title="✅ Đã huấn luyện"
                >
                  Đã HL ✓
                </span>
                <span v-else class="acc-mc-train train-no" title="⚪ Chưa huấn luyện">
                  Chưa HL
                </span>
              </td>
              <td
                v-show="!hiddenCols.has('buff')"
                class="col-buff"
                :title="r.acc.invite_info?.code ? `Mã mời: ${r.acc.invite_info.code}` : ''"
              >
                <span :class="r.accBonus > 0 ? 'acc-buff-pos' : 'acc-buff-zero'">
                  {{ r.accBonus > 0 ? `+${r.accBonus} Tỷ Token` : "0 Token" }}
                </span>
              </td>
              <td v-show="!hiddenCols.has('reset')" class="col-reset" :class="r.resetCls">
                {{ r.resetText }}
              </td>
              <td class="col-state">
                <span v-if="r.isDead" class="acc-mc-badge badge-st-die">DIE</span>
                <span v-else-if="r.isLim" class="acc-mc-badge badge-st-limit">LIMIT</span>
                <span v-else-if="r.isPaused" class="acc-mc-badge badge-st-idle">PAUSE</span>
                <span v-else class="acc-mc-badge badge-st-live">LIVE</span>
              </td>
              <td v-show="!hiddenCols.has('note')" class="col-note" :title="r.latestNote">
                {{ r.latestNote }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Bottom Background Process & Count Status Bar -->
      <div class="acc-mc-bottom-bar">
        <div class="acc-mc-bottom-left">
          <span class="acc-mc-bottom-dot">●</span>
          <strong class="acc-mc-bottom-title">Tiến trình ngầm:</strong>
          <span>{{ bottomLiveSummary }}</span>
          <button
            v-if="fastAccCheckRunning || smartCheckStatus.running"
            type="button"
            class="btn btn-danger btn-xs"
            style="margin-left: 6px; height: 21px; padding: 0 8px"
            @click="stopAnyRunningCheck"
          >
            ⏹ Dừng Check
          </button>
        </div>
        <div class="acc-mc-bottom-right">
          {{
            preparedRows.length > 0
              ? `Hiển thị 1–${preparedRows.length} / ${accounts.length} tài khoản`
              : `Hiển thị 0 / ${accounts.length} tài khoản`
          }}
        </div>
      </div>
    </div>

    <!-- ==================== FLOATING CASCADING RIGHT-CLICK CONTEXT MENU ==================== -->
    <div
      v-if="contextMenu.open"
      class="acc-ctx-menu"
      :class="{ 'flip-sub-left': contextMenu.flipSubLeft }"
      :style="{ left: `${contextMenu.left}px`, top: `${contextMenu.top}px` }"
      @click.stop
    >
      <div class="acc-ctx-header">
        <span class="acc-ctx-header-title">⚡ Menu Thao Tác Nhanh</span>
        <span class="acc-ctx-header-count">
          {{ selectedAccountIds.size > 0 ? `Đã chọn: ${selectedAccountIds.size} ních` : `Đang chọn: ${contextTargetIds.length} ních` }}
        </span>
      </div>

      <button type="button" class="acc-ctx-item" @click="runContextAction('toggle-highlighted')">
        <span class="acc-ctx-item-left">✓ {{ ctxToggleHighlightLabel }}</span>
        <kbd class="acc-ctx-kbd">Space</kbd>
      </button>

      <div class="acc-ctx-item acc-ctx-has-sub">
        <span class="acc-ctx-item-left">▽ Chọn nhanh theo tình trạng</span>
        <span class="acc-ctx-caret">▸</span>
        <div class="acc-ctx-submenu">
          <div class="acc-ctx-sub-header">TÍCH CHỌN NHANH THEO NHÓM</div>
          <button type="button" class="acc-ctx-item" @click="runContextAction('select-group-live')">
            🟢 Chọn tất cả ních LIVE
          </button>
          <button type="button" class="acc-ctx-item" @click="runContextAction('select-group-capable')">
            🎬 Chọn ních Cho tạo Video
          </button>
          <button type="button" class="acc-ctx-item" @click="runContextAction('select-group-limited')">
            ⏳ Chọn ních Giới hạn tuần (Limit)
          </button>
          <button type="button" class="acc-ctx-item" @click="runContextAction('select-group-die')">
            🔴 Chọn ních DIE / Hết hạn
          </button>
          <button type="button" class="acc-ctx-item" @click="runContextAction('select-group-untrained')">
            ⚪ Chọn ních Chưa huấn luyện
          </button>
          <div class="acc-ctx-divider"></div>
          <button type="button" class="acc-ctx-item" @click="runContextAction('select-group-none')">
            ✕ Bỏ tích chọn toàn bộ
          </button>
        </div>
      </div>

      <div class="acc-ctx-divider"></div>
      <div class="acc-ctx-section-label">KIỂM TRA &amp; CHECK TÀI KHOẢN</div>

      <div class="acc-ctx-item acc-ctx-has-sub acc-ctx-item-highlight">
        <span class="acc-ctx-item-left">🔍 Kiểm tra / Check tài khoản ({{ contextTargetIds.length }})</span>
        <span class="acc-ctx-caret">▸</span>
        <div class="acc-ctx-submenu">
          <div class="acc-ctx-sub-header">CHỌN MỤC CHECK CHO {{ contextTargetIds.length }} NÍCH</div>
          <button
            type="button"
            class="acc-ctx-item acc-ctx-sub-primary"
            @click="runContextAction('check-live-die')"
          >
            🟢 Check LIVE / DIE &amp; Bộ đếm Token
          </button>
          <button type="button" class="acc-ctx-item" @click="runContextAction('check-real-videos')">
            🎬 Check &amp; Đếm Video đã tạo
          </button>
          <button type="button" class="acc-ctx-item" @click="runContextAction('check-limit-separate')">
            ⏳ Check Limit &amp; Tự tách mục riêng
          </button>
          <button type="button" class="acc-ctx-item" @click="runContextAction('check-rotate-proxy')">
            🌐 Check IP &amp; Đổi Proxy Xoay Vòng
          </button>
          <button type="button" class="acc-ctx-item" @click="runContextAction('relogin-bulk')">
            🔑 Đăng nhập lại tự động (Ních đã lưu / Nhập mới)
          </button>
        </div>
      </div>

      <button type="button" class="acc-ctx-item" @click="runContextAction('train-muse')">
        <span class="acc-ctx-item-left">🎯 Huấn luyện Muse.ai ({{ trainConcurrency }} luồng)</span>
      </button>
      <button type="button" class="acc-ctx-item" @click="runContextAction('buff-invite')">
        <span class="acc-ctx-item-left">🎁 Tự Buff Chéo Mã Mời (+1 Tỷ Token)</span>
      </button>

      <div class="acc-ctx-divider"></div>
      <div class="acc-ctx-section-label">PHÂN LOẠI &amp; TRÌNH DUYỆT</div>

      <button type="button" class="acc-ctx-item" @click="runContextAction('move-to-capable')">
        <span class="acc-ctx-item-left">▶ Chuyển vào "Cho đi tạo Video"</span>
      </button>
      <button type="button" class="acc-ctx-item" @click="runContextAction('move-to-limited')">
        <span class="acc-ctx-item-left">⏳ Chuyển sang "Mục Giới Hạn Tuần"</span>
      </button>
      <button type="button" class="acc-ctx-item" @click="runContextAction('open-chrome')">
        <span class="acc-ctx-item-left">🌐 Mở Chrome Profile ních này</span>
      </button>
      <button type="button" class="acc-ctx-item" @click="runContextAction('edit-proxy')">
        <span class="acc-ctx-item-left">🌍 Gắn / Đổi Proxy riêng...</span>
      </button>
      <button type="button" class="acc-ctx-item" @click="runContextAction('reset-memory')">
        <span class="acc-ctx-item-left">🧹 Làm mới phiên (Reset Memory)</span>
      </button>

      <div class="acc-ctx-item acc-ctx-has-sub">
        <span class="acc-ctx-item-left">📋 Copy (Email | Proxy | Mã mời)</span>
        <span class="acc-ctx-caret">▸</span>
        <div class="acc-ctx-submenu">
          <div class="acc-ctx-sub-header">SAO CHÉP NHANH</div>
          <button type="button" class="acc-ctx-item" @click="runContextAction('copy-email')">
            📧 Copy Email / Tên ních
          </button>
          <button type="button" class="acc-ctx-item" @click="runContextAction('copy-saved-login')">
            🔑 Copy Tài khoản đăng nhập đã lưu
          </button>
          <button type="button" class="acc-ctx-item" @click="runContextAction('copy-proxy')">
            🌍 Copy Proxy
          </button>
          <button type="button" class="acc-ctx-item" @click="runContextAction('copy-full')">
            📄 Copy Email|Proxy|Mã mời
          </button>
        </div>
      </div>

      <div class="acc-ctx-divider"></div>

      <button
        type="button"
        class="acc-ctx-item acc-ctx-item-danger"
        @click="runContextAction('delete-accounts')"
      >
        <span class="acc-ctx-item-left">🗑 Xóa các tài khoản đã chọn ({{ contextTargetIds.length }})</span>
        <kbd class="acc-ctx-kbd">DEL</kbd>
      </button>
    </div>

    <!-- ==================== MODALS ==================== -->
    <AccountProxyModal
      :open="singleProxyModalOpen"
      :account="singleProxyTargetAccount"
      @close="singleProxyModalOpen = false"
      @updated="loadAccounts"
    />

    <BulkProxyModal
      :open="bulkProxyModalOpen"
      :accounts="accounts"
      :global-fallback-proxy="globalFallbackProxy"
      @close="bulkProxyModalOpen = false"
      @updated="loadAccounts"
    />

    <FreeProxyPoolModal
      ref="freeProxyModalRef"
      :open="freeProxyModalOpen"
      :stats="freeProxyStats"
      @close="freeProxyModalOpen = false"
      @update-stats="onUpdateFreeProxyStats"
      @toggle-pool="toggleFreeProxyPool"
      @disable-all-proxies="disableAllProxies"
      @start-check="startFreePoolBatchCheck"
      @stop-check="stopFreePoolBatchCheck"
      @use-proxy="onUseProxyFromPool"
      @refresh-accounts="loadAccounts"
    />

    <BulkAutoLoginModal
      ref="bulkAutoLoginModalRef"
      :open="bulkAutoLoginModalOpen"
      :status="bulkLoginStatus"
      :auto-buff-invite-on-login="autoBuffInviteOnLogin"
      @close="bulkAutoLoginModalOpen = false"
      @update:auto-buff-invite-on-login="setAutoBuffInviteOnLogin"
      @status-updated="bulkLoginStatus = $event"
      @start-polling="startBulkLoginPolling"
      @stop-polling="stopBulkLoginPolling"
      @open-invite-buff="openInviteBuffFromBulkModal"
      @refresh-accounts="loadAccounts"
    />

    <InviteBuffModal
      :open="inviteBuffModalOpen"
      :accounts="accounts"
      :status="inviteBuffStatus"
      :feed-log="inviteBuffFeedLog"
      :auto-buff-invite-on-login="autoBuffInviteOnLogin"
      :default-mode="inviteBuffDefaultMode"
      @close="inviteBuffModalOpen = false"
      @update:auto-buff-invite-on-login="setAutoBuffInviteOnLogin"
      @start="onStartInviteBuffFromModal"
      @stop="stopInviteBuff"
    />

    <MuseResetMemoryModal
      :open="resetMemoryModalOpen"
      :accounts="resetMemoryAccountsList"
      :default-account-id="resetMemoryDefaultId"
      :auto-reset-before-run="autoResetBeforeRun"
      @close="resetMemoryModalOpen = false"
      @update:auto-reset-before-run="autoResetBeforeRun = $event"
      @refresh-accounts="loadAccounts"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref } from "vue";
import AccountProxyModal from "../components/AccountProxyModal.vue";
import BulkAutoLoginModal from "../components/BulkAutoLoginModal.vue";
import BulkProxyModal from "../components/BulkProxyModal.vue";
import FreeProxyPoolModal from "../components/FreeProxyPoolModal.vue";
import InviteBuffModal, { type InviteBuffFeedEntry } from "../components/InviteBuffModal.vue";
import MuseResetMemoryModal from "../components/MuseResetMemoryModal.vue";
import { useAppState } from "../composables/useAppState";
import { useStudioApi } from "../composables/useStudioApi";
import "../styles/accounts.css";
import type {
  AccountFilterMode,
  AccountProxyInfo,
  AccountSearchField,
  AccountSortCol,
  AccountToggleableCol,
  BulkAutoLoginStatus,
  FreeProxyPoolStats,
  InviteBuffStatus,
  MuseAccountItem,
  MuseApiKeyItem,
  MuseApiStatus,
  MuseTrainingItem,
  MuseTrainingStatus,
  SmartCheckItem,
  SmartCheckStatus,
} from "../types/accounts";
import type { AccountItem } from "../types/batch";

const { request, mediaUrl } = useStudioApi();
const { pushToast, setNavCount, ensureStudioBaseUrl } = useAppState();

// ==================== CONSTANTS & COLUMN DEFINITIONS ====================
const COLLAPSE_STORAGE_KEY = "mega_tool_acc_boxes_v2";
const HIDDEN_COLS_STORAGE_KEY = "mega_tool_acc_hidden_cols_v1";
const COL_WIDTHS_STORAGE_KEY = "mega_tool_acc_col_widths_v2";
const AUTO_REMOVE_DEAD_KEY = "mega_tool_auto_remove_dead_on_check";

const DEFAULT_COL_WIDTHS = [36, 52, 176, 148, 168, 152, 98, 92, 92, 108, 72, 230];
const MIN_COL_WIDTHS = [34, 46, 105, 132, 150, 100, 78, 76, 76, 86, 66, 140];

const TOGGLEABLE_COLS: Array<{ key: AccountToggleableCol; label: string }> = [
  { key: "tokens", label: "Bộ đếm Token" },
  { key: "videos", label: "Lượt tạo (~30)" },
  { key: "proxy", label: "Proxy / IP Quốc gia" },
  { key: "train", label: "Huấn luyện" },
  { key: "buff", label: "Buff mã mời" },
  { key: "reset", label: "Mở lại / Hạn" },
  { key: "note", label: "Trạng thái gần nhất" },
];

interface ColDef {
  key: string;
  label: string;
  thClass: string;
  sortKey: AccountSortCol;
  title: string;
  toggleKey?: AccountToggleableCol;
}

const COLUMNS: ColDef[] = [
  { key: "chk", label: "Chọn", thClass: "col-chk", sortKey: "", title: "Chọn" },
  { key: "stt", label: "STT", thClass: "col-stt", sortKey: "stt", title: "Sắp xếp theo số thứ tự" },
  { key: "email", label: "Email / Tài khoản Muse", thClass: "col-email", sortKey: "email", title: "Sắp xếp theo Email / Tên ních" },
  { key: "tokens", label: "Bộ đếm Token", thClass: "col-tokens", sortKey: "tokens", title: "Sắp xếp theo Bộ đếm Token & % Gói tuần", toggleKey: "tokens" },
  { key: "videos", label: "Lượt tạo (~30)", thClass: "col-videos col-turns", sortKey: "videos", title: "Sắp xếp theo Lượt tạo & số Video đã tạo", toggleKey: "videos" },
  { key: "proxy", label: "Proxy / IP Quốc gia", thClass: "col-proxy", sortKey: "proxy", title: "Sắp xếp theo Quốc gia & IP Proxy", toggleKey: "proxy" },
  { key: "category", label: "Danh mục", thClass: "col-cat", sortKey: "category", title: "Sắp xếp theo Danh mục" },
  { key: "train", label: "Huấn luyện", thClass: "col-train", sortKey: "train", title: "Sắp xếp theo trạng thái Huấn luyện", toggleKey: "train" },
  { key: "buff", label: "Buff mã mời", thClass: "col-buff", sortKey: "buff", title: "Sắp xếp theo thưởng Buff mã mời", toggleKey: "buff" },
  { key: "reset", label: "Mở lại / Hạn", thClass: "col-reset", sortKey: "reset", title: "Sắp xếp theo thời gian Mở lại / Hạn", toggleKey: "reset" },
  { key: "state", label: "Tình trạng", thClass: "col-state", sortKey: "state", title: "Sắp xếp theo Tình trạng (LIVE → LIMIT → DIE)" },
  { key: "note", label: "Trạng thái gần nhất", thClass: "col-note", sortKey: "note", title: "Sắp xếp theo Trạng thái gần nhất", toggleKey: "note" },
];

// ==================== CORE STATE ====================
const accounts = ref<MuseAccountItem[]>([]);
const globalFallbackProxy = ref("");
const autoRepairOnRed = ref(true);
const autoBuffInviteOnLogin = ref(true);
const inviteBuffDefaultMode = ref("mutual_ring");

// Filters & Sorting
const statusFilter = ref<AccountFilterMode>("all");
const searchField = ref<AccountSearchField>("all");
const searchQuery = ref("");
const sortBy = ref<AccountSortCol>("");
const sortDir = ref<"asc" | "desc">("asc");

// Popovers & Drawers
const activePopover = ref<"" | "add" | "folder" | "display">("");
const boxHidePrefs = reactive({
  smartCheck: false,
  training: false,
  inviteBuff: false,
  setupCards: false,
  topToolbar: true,
});

try {
  const savedBoxes = JSON.parse(localStorage.getItem(COLLAPSE_STORAGE_KEY) || "null");
  if (savedBoxes && typeof savedBoxes === "object") {
    boxHidePrefs.smartCheck = savedBoxes.smartCheck !== undefined ? Boolean(savedBoxes.smartCheck) : false;
    boxHidePrefs.training = savedBoxes.training !== undefined ? Boolean(savedBoxes.training) : false;
    boxHidePrefs.inviteBuff = savedBoxes.inviteBuff !== undefined ? Boolean(savedBoxes.inviteBuff) : false;
    boxHidePrefs.setupCards = savedBoxes.setupCards !== undefined ? Boolean(savedBoxes.setupCards) : false;
    boxHidePrefs.topToolbar = savedBoxes.topToolbar !== undefined ? Boolean(savedBoxes.topToolbar) : true;
  }
} catch {
  // ignore
}

function persistBoxPrefs() {
  try {
    localStorage.setItem(COLLAPSE_STORAGE_KEY, JSON.stringify({ ...boxHidePrefs }));
  } catch {
    // ignore
  }
}

const hiddenCols = ref<Set<AccountToggleableCol>>(new Set());
try {
  const savedCols = JSON.parse(localStorage.getItem(HIDDEN_COLS_STORAGE_KEY) || "null");
  if (Array.isArray(savedCols)) {
    hiddenCols.value = new Set(savedCols as AccountToggleableCol[]);
  }
} catch {
  // ignore
}

// Column Widths & Resizing
const colWidths = ref<number[]>([...DEFAULT_COL_WIDTHS]);
try {
  const savedWidths = JSON.parse(localStorage.getItem(COL_WIDTHS_STORAGE_KEY) || "null");
  if (Array.isArray(savedWidths) && savedWidths.length === DEFAULT_COL_WIDTHS.length) {
    colWidths.value = savedWidths.map((w, i) => Math.max(MIN_COL_WIDTHS[i], Number(w) || DEFAULT_COL_WIDTHS[i]));
  }
} catch {
  // ignore
}

const tableScrollRef = ref<HTMLElement | null>(null);
const tableRef = ref<HTMLTableElement | null>(null);
const resizingColIdx = ref<number>(-1);
let suppressSortUntil = 0;

// Selection & Highlighting
const selectedAccountIds = ref<Set<string>>(new Set());
const highlightedAccountIds = ref<Set<string>>(new Set());
const rowLiveNotes = ref<Map<string, string>>(new Map());
let isDraggingRows = false;
let dragStartRowIdx = -1;
let lastClickedRowIdx = -1;
let dragBaseHighlights = new Set<string>();

// Secondary Toolbar State
const loginProxyInput = ref("");
const testingLoginProxy = ref(false);
const multiLoginCount = ref(1);
const pendingBrowserLogins = ref(0);
const repairingRed = ref(false);
const purgingDead = ref(false);

// Quick Global Proxy & Free Proxy Pool
const quickGlobalProxyInput = ref("");
const testingQuickGlobal = ref(false);
const savingQuickGlobal = ref(false);
const rotatingPool = ref(false);
const freeProxyStats = ref<FreeProxyPoolStats>({
  total: 0,
  liveCount: 0,
  dieCount: 0,
  useFreeProxyPool: false,
  freeProxyCountries: "US,CA",
});

// Muse API State
const museApiKeysInputRef = ref<HTMLTextAreaElement | null>(null);
const museApiStatus = ref<MuseApiStatus>({});
const museApiDirty = ref(false);
const savingMuseApi = ref(false);
const testingMuseApi = ref(false);
const checkingMuseQuota = ref(false);
const museApiForm = reactive({
  enabled: false,
  mode: "prefer_api",
  baseUrl: "https://api.meta.ai/v1",
  videoModel: "muse-video-2",
  budgetLimit: 0,
  keys: "",
});

// Smart Check State
const autoRemoveDeadOnCheck = ref(localStorage.getItem(AUTO_REMOVE_DEAD_KEY) !== "0");
const smartCheckStatus = ref<SmartCheckStatus>({ running: false });
const smartCheckItemsById = ref<Map<string, SmartCheckItem>>(new Map());
let smartCheckPollTimer: ReturnType<typeof setInterval> | null = null;
let smartCheckPollInFlight = false;
let smartCheckFailStreak = 0;

// Fast Ordered Check State
const fastAccCheckRunning = ref(false);
const fastAccCheckProgressText = ref("");
let cancelFastAccCheck = false;

// Muse Training State
const trainingStatus = ref<MuseTrainingStatus>({ running: false });
const trainItemsById = ref<Map<string, MuseTrainingItem>>(new Map());
const autoTrainAllAccounts = ref(true);
const trainConcurrency = ref(4);
const trainingLiveEventText = ref("");
let lastTrainSeq = 0;

// Invite Buff State
const inviteBuffStatus = ref<InviteBuffStatus>({ running: false });
const inviteBuffFeedLog = ref<InviteBuffFeedEntry[]>([]);
const inviteLiveFeedText = ref("");
let lastInviteBuffEventSeq = 0;
let inviteBuffFastTimer: ReturnType<typeof setInterval> | null = null;
let inviteBuffPassiveTimer: ReturnType<typeof setInterval> | null = null;
let inviteBuffPollInFlight = false;

// Bulk Auto-Login State
const bulkLoginStatus = ref<BulkAutoLoginStatus>({ running: false, total: 0, items: [] });
const bulkBannerUserHidden = ref(false);
let bulkLoginPollTimer: ReturnType<typeof setInterval> | null = null;
let lastSeenBulkSucceeded = 0;

// Free Proxy Poller
let freePoolPollTimer: ReturnType<typeof setInterval> | null = null;
let accountsBgTimer: ReturnType<typeof setInterval> | null = null;
let accountsLoadInFlight = false;

// Context Menu State
const contextMenu = reactive({
  open: false,
  left: 0,
  top: 0,
  flipSubLeft: false,
  anchorAccId: "",
});

// Modals State
const singleProxyModalOpen = ref(false);
const singleProxyTargetId = ref("");
const bulkProxyModalOpen = ref(false);
const freeProxyModalOpen = ref(false);
const freeProxyModalRef = ref<InstanceType<typeof FreeProxyPoolModal> | null>(null);
const bulkAutoLoginModalOpen = ref(false);
const bulkAutoLoginModalRef = ref<InstanceType<typeof BulkAutoLoginModal> | null>(null);
const inviteBuffModalOpen = ref(false);
const resetMemoryModalOpen = ref(false);
const resetMemoryDefaultId = ref("all");
const autoResetBeforeRun = ref(false);

// ==================== HELPERS ====================
function isAccountVideoLimited(acc: MuseAccountItem | null | undefined): boolean {
  if (!acc) return false;
  const nowSec = Math.floor(Date.now() / 1000);
  const rTs = Number(acc.video_reset_at || acc.quota?.reset_at_ts || 0);
  if (rTs > 0 && nowSec >= rTs) return false;
  if (
    acc.video_limited === true ||
    acc.videoLimited === true ||
    acc.can_create_video === false ||
    acc.error_category === "video_quota_limited"
  ) {
    return true;
  }
  if (acc.quota && typeof acc.quota === "object") {
    if (acc.quota.video_limited === true || acc.quota.can_create_video === false) return true;
    const estLeft = Number(acc.quota.estimated_videos_10s_left);
    const pctUsed = parseInt(
      String(acc.quota.weekly_used_percent || acc.quota.used_percent || "").replace(/[^\d]/g, ""),
      10
    );
    if (
      Number.isFinite(estLeft) &&
      estLeft <= 0 &&
      (String(acc.quota.videos_10s_display_vi || "").startsWith("0 video") ||
        (Number.isFinite(pctUsed) && pctUsed >= 100))
    ) {
      return true;
    }
  }
  return false;
}

function getAccountRealVideoCount(acc: MuseAccountItem): number {
  return Math.max(
    0,
    Number(acc.real_videos_created ?? 0),
    Number(acc.quota?.real_videos_created ?? 0),
    Number(acc.tool_videos_created ?? 0),
    Number(acc.vm_videos_counted ?? 0)
  );
}

function getAccBonusBillions(acc: MuseAccountItem): number {
  const inf = acc.invite_info;
  if (!inf) return 0;
  return Math.max(
    Number(inf.buff_received_count || 0),
    Number(inf.use_count || 0) + (inf.redeemed_code ? 1 : 0)
  );
}

function isAccTrulyBuffed(acc: MuseAccountItem): boolean {
  const inf = acc.invite_info;
  if (!inf) return false;
  return (
    Number(inf.use_count || 0) > 0 ||
    Boolean(inf.redeemed_code) ||
    Number(inf.buffed_peers_count || 0) > 0
  );
}

function formatProxySpreadsheetCell(acc: MuseAccountItem): string {
  const rawUp = String(acc.proxy || "").trim().toUpperCase();
  if (rawUp === "DIRECT" && acc.manual_direct) return "IP máy (Direct)";
  if (acc.using_free_pool) {
    const asg = acc.pool_assigned_proxy;
    if (asg && (asg.displayAddr || asg.addr)) {
      const cc = String(asg.country || "US").slice(0, 2).toUpperCase();
      const addr = String(asg.displayAddr || asg.addr).replace(/^[a-z0-9]+:\/\//i, "");
      return `${cc} · ${addr}`;
    }
    return "US·CA (Xoay vòng)";
  }
  if (acc.proxy && rawUp !== "AUTO_US_CA" && rawUp !== "DIRECT") {
    const cc = acc.proxy_info?.countryCode ? `${acc.proxy_info.countryCode} · ` : "";
    const disp = String(acc.proxy_display || acc.proxy).replace(/^[a-z0-9]+:\/\//i, "");
    return `${cc}${disp}`;
  }
  if (acc.using_global_proxy) {
    const disp = String(acc.proxy_display || "Proxy chung").replace(/^[a-z0-9]+:\/\//i, "");
    return `Chung · ${disp}`;
  }
  return "IP máy (Direct)";
}

function normalizeResetMs(acc: MuseAccountItem): number {
  const rawTs = Number(acc.video_reset_at || acc.quota?.reset_at_ts || 0);
  if (!rawTs || rawTs <= 0) return 0;
  return rawTs < 1e11 ? rawTs * 1000 : rawTs;
}

function formatShortResetCell(
  acc: MuseAccountItem,
  isDead: boolean,
  isLim: boolean,
  resetMs: number
): string {
  if (isDead) return acc.has_saved_login ? "Cần đăng nhập lại 🔑" : "Cần đăng nhập lại";
  if (!isLim) return "Sẵn sàng ngay";
  if (resetMs > Date.now()) {
    const d = new Date(resetMs);
    const pad = (n: number) => String(n).padStart(2, "0");
    const diffH = Math.max(1, Math.round((resetMs - Date.now()) / 3600000));
    const remTxt = diffH >= 24 ? `${Math.round(diffH / 24)}d` : `${diffH}h`;
    return `${pad(d.getHours())}:${pad(d.getMinutes())} ${pad(d.getDate())}/${pad(d.getMonth() + 1)} (${remTxt})`;
  }
  const rawDisp = String(acc.video_reset_display || acc.quota?.reset_display_vi || "").trim();
  if (rawDisp) return rawDisp.replace(/^Mở lại từ:\s*/i, "").slice(0, 22);
  return "Chu kỳ tuần (~7d)";
}

function formatReopenShort(acc: MuseAccountItem, resetMs: number): string {
  if (resetMs > 0) {
    const d = new Date(resetMs);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${pad(d.getHours())}:${pad(d.getMinutes())} ${pad(d.getDate())}-${pad(d.getMonth() + 1)}`;
  }
  const rawDisp = String(acc.video_reset_display || acc.quota?.reset_display_vi || "").trim();
  if (rawDisp) {
    const m = rawDisp.match(/(\d{1,2}:\d{2})\s*(?:ngày\s*)?(\d{1,2})[/-](\d{1,2})/i);
    if (m) {
      return `${m[1]} ${String(m[2]).padStart(2, "0")}-${String(m[3]).padStart(2, "0")}`;
    }
    return rawDisp.replace(/^Mở lại(?:\s*từ)?:\s*/i, "").slice(0, 16);
  }
  return "Chu kỳ 7d";
}

function buildLatestNote(
  acc: MuseAccountItem,
  isDead: boolean,
  isLim: boolean,
  isPaused: boolean,
  realVideos: number,
  proxyStr: string
): string {
  const liveNote = rowLiveNotes.value.get(acc.id);
  if (liveNote) return liveNote;
  const scItem = smartCheckStatus.value.running ? smartCheckItemsById.value.get(acc.id) : null;
  if (scItem?.state === "checking") return "Đang kiểm tra phiên & tạo Video...";
  if (acc.auto_repairing) return "Đang tự động đổi IP sạch & khôi phục phiên...";
  const trItem = trainItemsById.value.get(acc.id);
  if (trItem && (trItem.status === "training" || trItem.status === "retrying")) {
    return "Đang chạy huấn luyện ngầm Muse.ai...";
  }
  if (isDead) {
    return acc.has_saved_login
      ? "Phiên đăng nhập hết hạn (401) · 🔑 Đã lưu đăng nhập -> Chuột phải Đăng nhập lại ngay"
      : "Phiên đăng nhập hết hạn (401) · Chuột phải để Đăng nhập lại hoặc Xóa";
  }
  if (isPaused) return "Đang tạm dừng · Chuột phải để bật lại";
  if (isLim) {
    return realVideos > 0
      ? `Đã tạo thật ${realVideos} video · Tự tách riêng chờ mở lại chu kỳ tuần`
      : "Đạt giới hạn tuần · Tự tách vào mục Giới hạn (Không xếp luồng chạy)";
  }
  if (acc.last_error || acc.lastError) {
    const errTxt = String(acc.last_error || acc.lastError || "").slice(0, 68);
    return `Cảnh báo: ${errTxt}`;
  }
  if (realVideos > 0) return `Check LIVE thành công · Đã tạo thật ${realVideos} video`;
  if (acc.muse_trained) return "Check LIVE thành công · Đã huấn luyện đầy đủ";
  if (acc.check_latency_ms && acc.check_latency_ms > 0) {
    return `Check LIVE thành công · Phản hồi ${acc.check_latency_ms}ms`;
  }
  return `Check LIVE thành công · Sẵn sàng nhận luồng mới (${proxyStr.split("·")[0].trim()})`;
}

// ==================== COMPUTED STATS & ROWS ====================
const stats = computed(() => {
  const all = accounts.value;
  const limitedList = all.filter((a) => isAccountVideoLimited(a));
  const capableList = all.filter((a) => !isAccountVideoLimited(a));
  const liveList = all.filter((a) => a.status === "live" || a.status === "active");
  const dieCount = all.filter(
    (a) => a.status === "die" || a.status === "invalid" || Boolean(a.confirmed_dead)
  ).length;
  const cleanReadyCount = capableList.filter(
    (a) =>
      (a.status === "live" || a.status === "active") &&
      !Boolean(a.has_warning || (a.fail_count || 0) > 0 || a.last_error)
  ).length;
  const trainedCount = liveList.filter((a) => Boolean(a.muse_trained)).length;
  const untrainedCount = Math.max(0, liveList.length - trainedCount);
  const totalRealVideos = all.reduce((s, a) => s + getAccountRealVideoCount(a), 0);
  const bonusBillions = all.reduce((s, a) => s + getAccBonusBillions(a), 0);

  return {
    liveCount: liveList.length,
    limitedCount: limitedList.length,
    dieCount,
    cleanReadyCount,
    trainedCount,
    untrainedCount,
    totalRealVideos,
    bonusBillions,
  };
});

const preparedRows = computed(() => {
  const sf = statusFilter.value;
  const field = searchField.value;
  const q = searchQuery.value.trim().toLowerCase();

  const rows = [];
  for (let origIdx = 0; origIdx < accounts.value.length; origIdx += 1) {
    const acc = accounts.value[origIdx];
    const accId = String(acc.id);
    const isDead =
      acc.status === "die" || acc.status === "invalid" || Boolean(acc.confirmed_dead);
    const isPaused = !isDead && acc.status === "disabled";
    const isLim = !isDead && !isPaused && isAccountVideoLimited(acc);
    const isLive = (acc.status === "live" || acc.status === "active") && !isDead;

    if (sf === "live" && !isLive) continue;
    if (sf === "capable" && (!isLive || isLim)) continue;
    if (sf === "limited" && !isLim) continue;
    if (sf === "die" && !isDead) continue;
    if (sf === "trained" && (!isLive || !acc.muse_trained)) continue;
    if (sf === "untrained" && (!isLive || acc.muse_trained)) continue;

    const emailLabel = acc.email || acc.name || acc.label || accId;
    const proxyText = formatProxySpreadsheetCell(acc);

    if (q) {
      const emailName = `${acc.email || ""} ${acc.name || ""} ${accId}`;
      const noteStr = `${acc.last_error || ""} ${
        isLim ? "limit giới hạn hết lượt" : isDead ? "die hết hạn" : "live"
      }`;
      const target =
        field === "proxy" ? proxyText : field === "note" ? noteStr : `${emailName} ${proxyText}`;
      if (!target.toLowerCase().includes(q)) continue;
    }

    const realVideos = getAccountRealVideoCount(acc);
    const accBonus = getAccBonusBillions(acc);
    const resetMs = normalizeResetMs(acc);
    const resetText = formatShortResetCell(acc, isDead, isLim, resetMs);
    const latestNote = buildLatestNote(acc, isDead, isLim, isPaused, realVideos, proxyText);

    const maxTurnsCap = Math.max(10, Number(acc.quota?.max_video_turns || 30) || 30);
    const usedTurnsDisplay = isLim && realVideos === 0 ? maxTurnsCap : realVideos;
    const remTurns = Math.max(0, maxTurnsCap - usedTurnsDisplay);

    let tokenTitleTxt = "0 token";
    let tokenRemainPct = 0;
    let weeklyRemainPct = 0;
    let weeklySubTxt = "Phiên hết hạn";
    let tokenNumericScore = -1;

    if (!isDead) {
      let billionsVal = accBonus > 0 ? accBonus : 1;
      tokenTitleTxt = "";
      const rawBonusLeft = String(acc.quota?.bonus_tokens_left || "").trim();
      if (rawBonusLeft) {
        const m = rawBonusLeft.match(/([0-9.,]+)\s*([KMBTkmbt])?/);
        if (m && m[1]) {
          const num = parseFloat(m[1].replace(/,/g, ""));
          const unit = String(m[2] || "").toUpperCase();
          if (Number.isFinite(num) && num > 0) {
            if (unit === "B" || unit === "T") {
              billionsVal = unit === "T" ? num * 1000 : num;
              const cleanNum = Number.isInteger(num) ? String(num) : num.toFixed(1).replace(/\.0$/, "");
              tokenTitleTxt = `${cleanNum} tỷ token`;
            } else if (unit === "M") {
              billionsVal = num / 1000;
              tokenTitleTxt =
                num >= 1000
                  ? `${(num / 1000).toFixed(1).replace(/\.0$/, "")} tỷ token`
                  : `${Math.round(num)}M token`;
            } else if (unit === "K") {
              billionsVal = num / 1e6;
              tokenTitleTxt = `${Math.round(num)}K token`;
            }
          }
        }
      }
      if (!tokenTitleTxt) {
        const cleanB = Number.isInteger(billionsVal)
          ? String(billionsVal)
          : billionsVal.toFixed(1).replace(/\.0$/, "");
        tokenTitleTxt = `${cleanB} tỷ token`;
      }
      tokenRemainPct =
        acc.quota?.bonus_used_pct !== undefined && acc.quota?.bonus_used_pct !== null
          ? Math.max(0, Math.min(100, Math.round(100 - Number(acc.quota.bonus_used_pct))))
          : 100;
      if (acc.quota?.weekly_used_pct !== undefined && acc.quota?.weekly_used_pct !== null) {
        weeklyRemainPct = Math.max(
          0,
          Math.min(100, Math.round(100 - Number(acc.quota.weekly_used_pct)))
        );
      } else if (acc.quota?.used_percent) {
        const parsedUsed = parseInt(String(acc.quota.used_percent), 10);
        weeklyRemainPct = Number.isFinite(parsedUsed)
          ? Math.max(0, Math.min(100, 100 - parsedUsed))
          : 100;
      } else {
        weeklyRemainPct = Math.max(
          0,
          Math.min(100, Math.round(100 - Math.min(67, (usedTurnsDisplay / maxTurnsCap) * 67)))
        );
      }
      weeklySubTxt = `Gói tuần: còn ${weeklyRemainPct}%`;
      tokenNumericScore = billionsVal * 1000 + weeklyRemainPct;
    }

    const isNearCap =
      !isLim && !isDead && !isPaused && usedTurnsDisplay >= Math.max(20, maxTurnsCap - 6);
    const turnsRatioCls =
      isDead || isLim
        ? "ratio-limit"
        : isPaused
        ? "ratio-muted"
        : isNearCap
        ? "ratio-warn"
        : "ratio-ok";
    const turnsBarCls =
      isDead || isPaused
        ? "fill-dead"
        : isLim
        ? "fill-turns-limit"
        : isNearCap
        ? "fill-turns-warn"
        : "fill-turns-ok";
    const turnsBarPct =
      isDead || isPaused
        ? 0
        : isLim
        ? 100
        : usedTurnsDisplay <= 0
        ? 0
        : Math.min(100, Math.max(6, Math.round((usedTurnsDisplay / maxTurnsCap) * 100)));

    const stateRank = isDead ? 3 : isPaused ? 2 : isLim ? 1 : 0;
    const resetSortVal = isDead
      ? 3e15
      : isPaused
      ? 2.5e15
      : isLim
      ? resetMs > 0
        ? resetMs
        : 2e15
      : 0;

    rows.push({
      acc,
      accId,
      origIdx,
      isDead,
      isPaused,
      isLim,
      emailLabel,
      proxyText,
      realVideos,
      accBonus,
      resetText,
      resetCls: isDead ? "reset-die" : isLim ? "reset-limit" : "reset-ready",
      latestNote,
      meter: {
        tokenTitleTxt,
        tokenRemainPct,
        weeklyRemainPct,
        weeklySubTxt,
        maxTurnsCap,
        usedTurnsDisplay,
        remTurns,
        reopenShort: isLim ? formatReopenShort(acc, resetMs) : "",
      },
      turnsRatioCls,
      turnsBarCls,
      turnsBarPct,
      tokenNumericScore,
      stateRank,
      trainRank: acc.muse_trained ? 0 : 1,
      resetSortVal,
    });
  }

  if (sortBy.value && rows.length > 1) {
    const dirMul = sortDir.value === "desc" ? -1 : 1;
    const cmpText = (a: string, b: string) =>
      String(a || "").localeCompare(String(b || ""), "vi", {
        numeric: true,
        sensitivity: "base",
      });
    rows.sort((a, b) => {
      let diff = 0;
      const col = sortBy.value;
      if (col === "state" || col === "category") diff = a.stateRank - b.stateRank;
      else if (col === "videos") diff = a.realVideos - b.realVideos;
      else if (col === "buff") diff = a.accBonus - b.accBonus;
      else if (col === "train") diff = a.trainRank - b.trainRank;
      else if (col === "reset") diff = a.resetSortVal - b.resetSortVal;
      else if (col === "stt") diff = a.origIdx - b.origIdx;
      else if (col === "email") diff = cmpText(a.emailLabel, b.emailLabel);
      else if (col === "tokens") diff = a.tokenNumericScore - b.tokenNumericScore;
      else if (col === "proxy") diff = cmpText(a.proxyText, b.proxyText);
      else if (col === "note") diff = cmpText(a.latestNote, b.latestNote);
      if (diff !== 0) return diff * dirMul;
      if (a.stateRank !== b.stateRank) return a.stateRank - b.stateRank;
      return a.origIdx - b.origIdx;
    });
  }

  return rows;
});

const allThreeInlineDrawersHidden = computed(
  () => boxHidePrefs.smartCheck && boxHidePrefs.training && boxHidePrefs.inviteBuff
);

const allFourBoxesHidden = computed(
  () =>
    boxHidePrefs.smartCheck &&
    boxHidePrefs.training &&
    boxHidePrefs.inviteBuff &&
    boxHidePrefs.setupCards
);

const showBulkLoginBanner = computed(
  () => Boolean(bulkLoginStatus.value.running) && !bulkBannerUserHidden.value
);

const topProxySummary = computed(() => {
  const c = String(freeProxyStats.value.freeProxyCountries || "US,CA").replace(/,/g, "·");
  const total = freeProxyStats.value.total || 0;
  const on = Boolean(freeProxyStats.value.useFreeProxyPool);
  return `Proxy ${c} (${total} IP · ${on ? "BẬT" : "TẮT"})`;
});

const topMuseApiSummary = computed(() => {
  const st = museApiStatus.value;
  const cnt = Number(st.keyCount || 0);
  const on = Boolean(st.enabled && cnt > 0);
  if (on) {
    return st.quotaSummary?.hasQuotaData && st.quotaSummary.toolbarPillVi
      ? `API Muse: ${st.quotaSummary.toolbarPillVi}`
      : `API Muse (${cnt} Key · BẬT)`;
  }
  return cnt > 0 ? `API Muse (${cnt} Key · TẮT)` : "API Muse";
});

const museApiStatusBadgeText = computed(() => {
  const st = museApiStatus.value;
  const cnt = Number(st.keyCount || 0);
  const on = Boolean(st.enabled && cnt > 0);
  const qs = st.quotaSummary || {};
  if (on) {
    return qs.hasQuotaData && qs.headlineVi
      ? `🟢 API Muse BẬT · ${qs.headlineVi}`
      : `🟢 Đang bật API Muse (${cnt} Key · ${st.videoModel || museApiForm.videoModel})`;
  }
  if (cnt > 0) {
    return `🟡 Đã lưu ${cnt} Key (Đang tắt)${qs.hasQuotaData ? ` · ${qs.headlineVi}` : ""}`;
  }
  return "API Muse: Chưa kích hoạt";
});

const museApiStatusBadgeClass = computed(() => {
  const st = museApiStatus.value;
  const cnt = Number(st.keyCount || 0);
  const on = Boolean(st.enabled && cnt > 0);
  const lvl = st.quotaSummary?.level;
  if (on && lvl === "danger") return "badge-danger";
  if (on && lvl === "warn") return "badge-warning";
  if (on) return "badge-success";
  if (cnt > 0) return "badge-warning";
  return "";
});

const museApiQuotaSubline = computed(() => {
  const qs = museApiStatus.value.quotaSummary;
  const parts: string[] = [];
  if (qs?.sublineVi) parts.push(qs.sublineVi);
  if (qs?.lastCheckedAt) {
    parts.push(`Cập nhật lúc ${new Date(qs.lastCheckedAt).toLocaleTimeString("vi-VN")}`);
  }
  return parts.join(" · ");
});

const smartCheckPct = computed(() => {
  const st = smartCheckStatus.value;
  const total = Number(st.total || 0);
  const checked = Number(st.checked || 0);
  const pct = total > 0 ? Math.min(100, Math.round((checked / total) * 100)) : 0;
  return st.running && total > 0 && pct < 5 ? 5 : pct;
});

const smartCheckSummaryText = computed(() => {
  const st = smartCheckStatus.value;
  const total = Number(st.total || 0);
  const checked = Number(st.checked || 0);
  if (st.running) {
    const activeNames = (st.items || [])
      .filter((x) => x.state === "checking")
      .slice(0, 3)
      .map((x) => x.name || x.id);
    const hint = activeNames.length ? ` · Đang hỏi đếm: ${activeNames.join(", ")}` : "";
    return `🔍 Đang hỏi & đếm Video thật ${checked}/${total} ních (${smartCheckPct.value}%)${hint}`;
  }
  if (total > 0) {
    return `✅ Hoàn tất ${total} ních: 🎬 Tạo Video: ${st.usableCount || 0} · 📼 Tổng: ${st.totalRealVideosCounted || 0} video · ⏳ Giới hạn: ${st.limitedCount || 0}`;
  }
  return "Tự tách ních giới hạn tuần sang danh mục riêng";
});

const trainingProgressPct = computed(() => {
  const pct = Math.min(100, Math.max(0, Number(trainingStatus.value.progressPct ?? 0)));
  return trainingStatus.value.running ? Math.max(5, pct) : pct;
});

const inviteStatsSummary = computed(() => {
  const st = inviteBuffStatus.value;
  const liveList = accounts.value.filter((a) => a.status === "live" || a.status === "active");
  const codes = st.running || (st.totalAccounts || 0) > 0
    ? Number(st.codesReadyCount || 0)
    : liveList.filter((a) => a.invite_info?.code && Number(a.invite_info.uses_remaining ?? 30) > 0).length;
  const actualBuffed = accounts.value.filter((a) => isAccTrulyBuffed(a)).length;
  const buffed = st.running
    ? Math.max(Number(st.buffedSuccessCount || 0), actualBuffed)
    : Number(st.actualBuffedAccountsCount ?? actualBuffed);
  const pending = st.waitingZeroUseCount !== undefined
    ? Number(st.waitingZeroUseCount)
    : liveList.filter((a) => !isAccTrulyBuffed(a)).length;
  const tokens = st.running
    ? Number(st.tokensBonusBillions || 0)
    : Number(st.totalPoolBonusBillions || stats.value.bonusBillions);
  return { codes, buffed, pending, tokens };
});

const inviteBuffPct = computed(() => {
  if (inviteBuffStatus.value.running) return Number(inviteBuffStatus.value.progressPct || 8);
  return (inviteBuffStatus.value.totalAccounts || 0) > 0 ? 100 : 0;
});

const bottomLiveSummary = computed(() => {
  const autoDie = autoRemoveDeadOnCheck.value ? "BẬT" : "TẮT";
  if (fastAccCheckRunning.value && fastAccCheckProgressText.value) {
    return fastAccCheckProgressText.value;
  }
  if (smartCheckStatus.value.running) return smartCheckSummaryText.value;
  if (trainingStatus.value.running) {
    return trainingLiveEventText.value || "Đang huấn luyện ngầm tài khoản Muse.ai...";
  }
  return `Đã tự tách ${stats.value.limitedCount} ních giới hạn tuần vào mục riêng · Huấn luyện hoàn tất ${stats.value.trainedCount}/${stats.value.liveCount} ních LIVE · Tự đóng ních DIE: ${autoDie}`;
});

const visibleColumnCount = computed(() =>
  COLUMNS.filter((c) => !c.toggleKey || !hiddenCols.value.has(c.toggleKey)).length
);

const totalVisibleTableWidth = computed(() => {
  let sum = 0;
  COLUMNS.forEach((c, i) => {
    if (!c.toggleKey || !hiddenCols.value.has(c.toggleKey)) {
      sum += colWidths.value[i] || DEFAULT_COL_WIDTHS[i];
    }
  });
  return sum;
});

const tableWidthStyle = computed(() => {
  const wrapW = tableScrollRef.value?.clientWidth || 0;
  return wrapW > totalVisibleTableWidth.value ? "100%" : `${totalVisibleTableWidth.value}px`;
});

const contextTargetIds = computed(() => {
  if (selectedAccountIds.value.size > 0) return [...selectedAccountIds.value];
  if (highlightedAccountIds.value.size > 0) return [...highlightedAccountIds.value];
  return contextMenu.anchorAccId ? [contextMenu.anchorAccId] : [];
});

const ctxToggleHighlightLabel = computed(() => {
  const hl = [...highlightedAccountIds.value];
  const cnt = hl.length || 1;
  const allChecked = hl.length > 0 && hl.every((id) => selectedAccountIds.value.has(id));
  return allChecked ? `Bỏ tích ${cnt} dòng đang bôi đen` : `Tích chọn ${cnt} dòng đang bôi đen`;
});

const singleProxyTargetAccount = computed(
  () => accounts.value.find((a) => a.id === singleProxyTargetId.value) || null
);

const resetMemoryAccountsList = computed<AccountItem[]>(() =>
  accounts.value.map((a) => ({
    id: a.id,
    name: a.name || a.email || a.id,
    status: a.status,
  }))
);

// ==================== MUSE API METER HELPERS ====================
function museKeyPct(k: MuseApiKeyItem): number {
  const q = k.quota || {};
  if (q.remainPct !== null && q.remainPct !== undefined) {
    return Math.max(0, Math.min(100, Number(q.remainPct)));
  }
  return k.status === "invalid" || k.status === "exhausted" ? 0 : 100;
}

function museKeyTone(k: MuseApiKeyItem): string {
  const q = k.quota || {};
  const pct = museKeyPct(k);
  if (q.invalid || q.exhausted || pct <= 10) return "is-danger";
  if (pct < 35 || k.status === "cooldown") return "is-warn";
  return "";
}

function museKeyBadge(k: MuseApiKeyItem): { cls: string; text: string } {
  const q = k.quota || {};
  const pct = museKeyPct(k);
  if (q.invalid || k.status === "invalid") return { cls: "badge-danger", text: "🔴 Key lỗi" };
  if (q.exhausted || k.status === "exhausted") return { cls: "badge-danger", text: "🔴 Hết quota" };
  if (museKeyTone(k) === "is-warn") return { cls: "badge-warning", text: `🟡 Sắp hết (${pct}%)` };
  if (q.checked && q.remainPct !== null && !q.unlimited && q.unit !== "live") {
    return { cls: "badge-success", text: `🟢 Còn ${pct}%` };
  }
  return { cls: "badge-success", text: "🟢 LIVE" };
}

// ==================== API LOADERS ====================
async function loadAccounts() {
  if (accountsLoadInFlight) return;
  accountsLoadInFlight = true;
  try {
    const res = await request<{
      accounts?: MuseAccountItem[];
      auto_repair_on_red?: boolean;
      auto_buff_invite_on_login?: boolean;
      invite_buff_mode?: string;
      global_fallback_proxy?: string;
      free_proxy_pool?: FreeProxyPoolStats;
    }>("/admin/accounts", { silentError: true });

    if (res.ok && res.data) {
      const list = Array.isArray(res.data)
        ? (res.data as unknown as MuseAccountItem[])
        : res.data.accounts || [];
      accounts.value = list;
      setNavCount("accounts", list.length);

      // Scrub deleted IDs from selection/highlight sets
      const validIds = new Set(list.map((a) => String(a.id)));
      for (const sid of [...selectedAccountIds.value]) {
        if (!validIds.has(sid)) selectedAccountIds.value.delete(sid);
      }
      for (const hid of [...highlightedAccountIds.value]) {
        if (!validIds.has(hid)) highlightedAccountIds.value.delete(hid);
      }

      if (res.data.auto_repair_on_red !== undefined) {
        autoRepairOnRed.value = Boolean(res.data.auto_repair_on_red);
      }
      if (res.data.auto_buff_invite_on_login !== undefined) {
        autoBuffInviteOnLogin.value = Boolean(res.data.auto_buff_invite_on_login);
      }
      if (res.data.invite_buff_mode) {
        inviteBuffDefaultMode.value = res.data.invite_buff_mode;
      }
      if (res.data.global_fallback_proxy !== undefined) {
        globalFallbackProxy.value = res.data.global_fallback_proxy || "";
        if (!quickGlobalProxyInput.value) {
          quickGlobalProxyInput.value = globalFallbackProxy.value;
        }
      }
      if (res.data.free_proxy_pool) {
        onUpdateFreeProxyStats(res.data.free_proxy_pool);
      }
    }
  } finally {
    accountsLoadInFlight = false;
  }
}

async function loadMuseApiStatus() {
  const res = await request<{ muse_api?: MuseApiStatus; settings?: Record<string, unknown> }>(
    "/admin/status",
    { silentError: true }
  );
  if (res.ok && res.data?.muse_api) {
    syncMuseApiFromStatus(res.data.muse_api);
  }
}

function syncMuseApiFromStatus(st: MuseApiStatus) {
  museApiStatus.value = st;
  if (!museApiDirty.value) {
    museApiForm.enabled = Boolean(st.enabled);
    museApiForm.mode = st.mode || "prefer_api";
    museApiForm.baseUrl = st.baseUrl || "https://api.meta.ai/v1";
    museApiForm.videoModel = st.videoModel || "muse-video-2";
    museApiForm.budgetLimit = Math.max(0, Number(st.budgetLimit || 0));
    if (st.rawKeys && !museApiForm.keys) {
      museApiForm.keys = st.rawKeys;
    }
  }
}

// ==================== TOPBAR & DRAWER ACTIONS ====================
function onRootClick() {
  activePopover.value = "";
  contextMenu.open = false;
}

function togglePopover(name: "add" | "folder" | "display") {
  contextMenu.open = false;
  activePopover.value = activePopover.value === name ? "" : name;
}

function setFilterMode(mode: AccountFilterMode) {
  statusFilter.value = mode;
  activePopover.value = "";
}

function toggleQuickFilter(mode: AccountFilterMode) {
  statusFilter.value = statusFilter.value === mode && mode !== "all" ? "all" : mode;
}

function sortByRealVideos() {
  statusFilter.value = "all";
  onHeaderClick("videos");
}

function toggleBox(key: keyof typeof boxHidePrefs) {
  boxHidePrefs[key] = !boxHidePrefs[key];
  persistBoxPrefs();
}

function hideBox(key: keyof typeof boxHidePrefs) {
  boxHidePrefs[key] = true;
  persistBoxPrefs();
}

function toggleAllFourBoxes() {
  const nextHidden = !allFourBoxesHidden.value;
  boxHidePrefs.smartCheck = nextHidden;
  boxHidePrefs.training = nextHidden;
  boxHidePrefs.inviteBuff = nextHidden;
  boxHidePrefs.setupCards = nextHidden;
  persistBoxPrefs();
}

function toggleBgAutomationPanels() {
  activePopover.value = "";
  contextMenu.open = false;
  const anyHidden = boxHidePrefs.smartCheck || boxHidePrefs.training || boxHidePrefs.inviteBuff;
  boxHidePrefs.smartCheck = !anyHidden;
  boxHidePrefs.training = !anyHidden;
  boxHidePrefs.inviteBuff = !anyHidden;
  persistBoxPrefs();
}

async function openMuseApiInlinePanel() {
  activePopover.value = "";
  contextMenu.open = false;
  if (boxHidePrefs.setupCards) {
    boxHidePrefs.setupCards = false;
    persistBoxPrefs();
  }
  await nextTick();
  museApiKeysInputRef.value?.focus();
}

function onAddChoice(choice: "bulk-login" | "chrome-login" | "muse-api") {
  activePopover.value = "";
  if (choice === "bulk-login") openBulkAutoLoginModal();
  else if (choice === "chrome-login") startBrowserLogin();
  else if (choice === "muse-api") openMuseApiInlinePanel();
}

function toggleColumnVisibility(colKey: AccountToggleableCol, visible: boolean) {
  const next = new Set(hiddenCols.value);
  if (visible) next.delete(colKey);
  else next.add(colKey);
  hiddenCols.value = next;
  try {
    localStorage.setItem(HIDDEN_COLS_STORAGE_KEY, JSON.stringify([...next]));
  } catch {
    // ignore
  }
}

// ==================== COLUMN SORTING & RESIZING ====================
function onHeaderClick(col: AccountSortCol) {
  if (!col) return;
  if (Date.now() < suppressSortUntil) return;
  const primaryDir = col === "videos" || col === "buff" ? "desc" : "asc";
  const secondaryDir = primaryDir === "asc" ? "desc" : "asc";
  if (sortBy.value !== col) {
    sortBy.value = col;
    sortDir.value = primaryDir;
  } else if (sortDir.value === primaryDir) {
    sortDir.value = secondaryDir;
  } else {
    sortBy.value = "";
    sortDir.value = "asc";
  }
}

function persistColWidths() {
  try {
    localStorage.setItem(COL_WIDTHS_STORAGE_KEY, JSON.stringify(colWidths.value));
  } catch {
    // ignore
  }
}

function startColumnResize(ev: MouseEvent, colIdx: number) {
  suppressSortUntil = Date.now() + 350;
  resizingColIdx.value = colIdx;
  const startX = ev.clientX;
  const startW = colWidths.value[colIdx] || DEFAULT_COL_WIDTHS[colIdx];
  const minW = MIN_COL_WIDTHS[colIdx] || 40;

  const onMove = (moveEv: MouseEvent) => {
    const nextW = Math.round(Math.min(860, Math.max(minW, startW + (moveEv.clientX - startX))));
    colWidths.value[colIdx] = nextW;
  };

  const onUp = () => {
    window.removeEventListener("mousemove", onMove);
    window.removeEventListener("mouseup", onUp);
    resizingColIdx.value = -1;
    suppressSortUntil = Date.now() + 260;
    persistColWidths();
  };

  window.addEventListener("mousemove", onMove);
  window.addEventListener("mouseup", onUp);
}

function autoFitColumn(colIdx: number) {
  suppressSortUntil = Date.now() + 300;
  const tableEl = tableRef.value;
  if (!tableEl) return;
  const minW = MIN_COL_WIDTHS[colIdx] || 48;
  const rows = tableEl.tBodies?.[0]?.rows;
  let maxLen = (COLUMNS[colIdx]?.label || "").length * 8 + 28;
  if (rows) {
    const limit = Math.min(rows.length, 200);
    for (let i = 0; i < limit; i += 1) {
      const cell = rows[i]?.cells?.[colIdx];
      if (!cell) continue;
      const txt = (cell.textContent || "").trim();
      const est = txt.length * 7.2 + 26;
      if (est > maxLen) maxLen = est;
    }
  }
  colWidths.value[colIdx] = Math.round(Math.min(720, Math.max(minW, maxLen)));
  persistColWidths();
}

function autoFitAllColumns() {
  for (let i = 1; i < COLUMNS.length; i += 1) {
    const col = COLUMNS[i];
    if (!col.toggleKey || !hiddenCols.value.has(col.toggleKey)) {
      autoFitColumn(i);
    }
  }
  pushToast("↔ Đã tự mở rộng toàn bộ các cột vừa đủ chữ!", "success");
}

function resetColumnWidths() {
  colWidths.value = [...DEFAULT_COL_WIDTHS];
  try {
    localStorage.removeItem(COL_WIDTHS_STORAGE_KEY);
  } catch {
    // ignore
  }
  pushToast("↺ Đã khôi phục độ rộng mặc định các cột!", "info");
}

// ==================== ROW SELECTION, DRAG HIGHLIGHT & CONTEXT MENU ====================
function toggleSelectAllVisible() {
  const visIds = preparedRows.value.map((r) => r.accId);
  const allSelected = visIds.length > 0 && visIds.every((id) => selectedAccountIds.value.has(id));
  const next = new Set(selectedAccountIds.value);
  for (const id of visIds) {
    if (allSelected) next.delete(id);
    else next.add(id);
  }
  selectedAccountIds.value = next;
}

function toggleRowSelect(accId: string, checked: boolean) {
  const next = new Set(selectedAccountIds.value);
  if (checked) next.add(accId);
  else next.delete(accId);
  selectedAccountIds.value = next;
}

function onRowMouseDown(ev: MouseEvent, accId: string, idx: number) {
  if (ev.button !== 0) return;
  const targetEl = ev.target as HTMLElement | null;
  if (targetEl?.closest("input, button, a, select")) return;
  contextMenu.open = false;
  activePopover.value = "";
  ev.preventDefault();

  isDraggingRows = true;
  dragStartRowIdx = idx;
  const nextHl = new Set(highlightedAccountIds.value);

  if (ev.shiftKey && lastClickedRowIdx >= 0) {
    const lo = Math.min(lastClickedRowIdx, idx);
    const hi = Math.max(lastClickedRowIdx, idx);
    if (!ev.ctrlKey && !ev.metaKey) nextHl.clear();
    for (let k = lo; k <= hi; k += 1) {
      if (preparedRows.value[k]) nextHl.add(preparedRows.value[k].accId);
    }
  } else if (ev.ctrlKey || ev.metaKey) {
    if (nextHl.has(accId)) nextHl.delete(accId);
    else nextHl.add(accId);
    lastClickedRowIdx = idx;
  } else {
    nextHl.clear();
    nextHl.add(accId);
    lastClickedRowIdx = idx;
  }

  highlightedAccountIds.value = nextHl;
  dragBaseHighlights = new Set(nextHl);
}

function onRowMouseOver(ev: MouseEvent, idx: number) {
  if (!isDraggingRows || dragStartRowIdx < 0) return;
  const lo = Math.min(dragStartRowIdx, idx);
  const hi = Math.max(dragStartRowIdx, idx);
  const nextHl = new Set(ev.ctrlKey || ev.metaKey ? dragBaseHighlights : []);
  for (let k = lo; k <= hi; k += 1) {
    if (preparedRows.value[k]) nextHl.add(preparedRows.value[k].accId);
  }
  highlightedAccountIds.value = nextHl;
}

function onWindowMouseUp() {
  isDraggingRows = false;
}

function toggleCheckOnHighlightedRows() {
  const hlIds = [...highlightedAccountIds.value];
  const targets = hlIds.length ? hlIds : contextMenu.anchorAccId ? [contextMenu.anchorAccId] : [];
  if (!targets.length) return;
  const allChecked = targets.every((id) => selectedAccountIds.value.has(id));
  const next = new Set(selectedAccountIds.value);
  for (const id of targets) {
    if (allChecked) next.delete(id);
    else next.add(id);
  }
  selectedAccountIds.value = next;
}

function onRowContextMenu(ev: MouseEvent, accId: string) {
  activePopover.value = "";
  contextMenu.anchorAccId = accId;
  if (!selectedAccountIds.value.has(accId) && !highlightedAccountIds.value.has(accId)) {
    if (selectedAccountIds.value.size === 0) {
      highlightedAccountIds.value = new Set([accId]);
    }
  }

  const mw = 274;
  const mh = 430;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  let left = ev.clientX;
  let top = ev.clientY;
  if (left + mw > vw - 10) left = Math.max(10, vw - mw - 10);
  if (top + mh > vh - 10) top = Math.max(10, vh - mh - 10);

  contextMenu.left = left;
  contextMenu.top = top;
  contextMenu.flipSubLeft = left + mw + 280 > vw;
  contextMenu.open = true;
}

function sortIdsByVisualOrder(rawIds: string[]): string[] {
  const rank = new Map<string, number>();
  preparedRows.value.forEach((r, idx) => rank.set(r.accId, idx));
  accounts.value.forEach((a, idx) => {
    if (!rank.has(a.id)) rank.set(a.id, 100000 + idx);
  });
  return [...new Set(rawIds.filter(Boolean))].sort(
    (a, b) => (rank.get(a) ?? 999999) - (rank.get(b) ?? 999999)
  );
}

async function runOrderedFastTask(
  ids: string[],
  opts: {
    taskTitle: string;
    concurrency: number;
    workerFn: (id: string) => Promise<{ ok?: boolean; account?: MuseAccountItem } | null>;
    doneToast: (s: {
      okCnt: number;
      total: number;
      liveCnt: number;
      limCnt: number;
      dieCnt: number;
      totalSec: string;
    }) => string;
  }
) {
  const seqIds = sortIdsByVisualOrder(ids);
  const total = seqIds.length;
  if (!total) return;

  cancelFastAccCheck = false;
  fastAccCheckRunning.value = true;
  const startedAt = Date.now();
  let doneCount = 0;
  let okCnt = 0;
  let liveCnt = 0;
  let limCnt = 0;
  let dieCnt = 0;

  const notes = new Map(rowLiveNotes.value);
  seqIds.forEach((id, i) => {
    notes.set(
      id,
      i < opts.concurrency
        ? `⚡ Đang ${opts.taskTitle} [Thứ tự #${i + 1}/${total}]...`
        : `⏳ Chờ tới lượt [#${i + 1}/${total}]...`
    );
  });
  rowLiveNotes.value = notes;
  fastAccCheckProgressText.value = `⚡ Đang ${opts.taskTitle} theo thứ tự 1 ➔ ${total}: 0/${total} ních...`;

  let cursor = 0;
  const workerCount = Math.min(Math.max(1, opts.concurrency), total);
  const workers = Array.from({ length: workerCount }, async () => {
    while (!cancelFastAccCheck && cursor < total) {
      const idx = cursor++;
      const id = seqIds[idx];
      rowLiveNotes.value = new Map(rowLiveNotes.value).set(
        id,
        `⚡ Đang ${opts.taskTitle} [Thứ tự #${idx + 1}/${total}]...`
      );
      try {
        const res = await opts.workerFn(id);
        if (res?.account) {
          const accIdx = accounts.value.findIndex((a) => a.id === res.account?.id);
          if (accIdx >= 0) {
            accounts.value[accIdx] = { ...accounts.value[accIdx], ...res.account };
          }
        }
        if (res && res.ok !== false) okCnt += 1;
        const updated = res?.account || accounts.value.find((a) => a.id === id);
        if (updated) {
          const isDead =
            updated.status === "die" ||
            updated.status === "invalid" ||
            Boolean(updated.confirmed_dead);
          const isLim = !isDead && isAccountVideoLimited(updated);
          if (isDead) dieCnt += 1;
          else if (isLim) limCnt += 1;
          else liveCnt += 1;
        }
      } finally {
        doneCount += 1;
        const nextMap = new Map(rowLiveNotes.value);
        nextMap.delete(id);
        rowLiveNotes.value = nextMap;
        const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(1);
        fastAccCheckProgressText.value = `⚡ Đang ${opts.taskTitle} thứ tự: ${doneCount}/${total} ních (${elapsedSec}s) · LIVE: ${liveCnt} · LIMIT: ${limCnt} · DIE: ${dieCnt}`;
      }
    }
  });

  await Promise.all(workers);
  const finalMap = new Map(rowLiveNotes.value);
  seqIds.forEach((id) => finalMap.delete(id));
  rowLiveNotes.value = finalMap;
  fastAccCheckRunning.value = false;
  fastAccCheckProgressText.value = "";
  await loadAccounts();

  const totalSec = ((Date.now() - startedAt) / 1000).toFixed(1);
  if (cancelFastAccCheck) {
    pushToast(`⏹ Đã dừng tại ${doneCount}/${total} tài khoản (${totalSec}s).`, "info");
  } else {
    pushToast(opts.doneToast({ okCnt, total, liveCnt, limCnt, dieCnt, totalSec }), "success");
  }
}

async function runContextAction(action: string) {
  const targets = [...contextTargetIds.value];
  const anchorId = contextMenu.anchorAccId;
  contextMenu.open = false;

  if (action === "toggle-highlighted") {
    toggleCheckOnHighlightedRows();
    return;
  }

  if (action.startsWith("select-group-")) {
    const grp = action.slice("select-group-".length);
    const next = new Set<string>();
    if (grp !== "none") {
      for (const a of accounts.value) {
        const isDead = a.status === "die" || a.status === "invalid" || Boolean(a.confirmed_dead);
        const isLim = !isDead && isAccountVideoLimited(a);
        const isLive = (a.status === "live" || a.status === "active") && !isDead;
        if (
          (grp === "live" && isLive) ||
          (grp === "capable" && isLive && !isLim) ||
          (grp === "limited" && isLim) ||
          (grp === "die" && isDead) ||
          (grp === "untrained" && isLive && !a.muse_trained)
        ) {
          next.add(a.id);
        }
      }
    }
    selectedAccountIds.value = next;
    pushToast(
      grp === "none"
        ? "Đã bỏ tích chọn toàn bộ tài khoản."
        : `✓ Đã tích chọn ${next.size} tài khoản theo nhóm!`,
      "info"
    );
    return;
  }

  if (!targets.length) {
    pushToast("Hãy bôi đen hoặc tích chọn ít nhất 1 tài khoản!", "error");
    return;
  }

  const ordered = sortIdsByVisualOrder(targets);

  if (action === "check-live-die") {
    pushToast(`⚡ Bắt đầu Check nhanh LIVE / DIE cho ${ordered.length} tài khoản...`, "info");
    await runOrderedFastTask(ordered, {
      taskTitle: "Check LIVE/DIE",
      concurrency: 6,
      workerFn: async (id) => {
        const res = await request<{ ok?: boolean; account?: MuseAccountItem }>(
          `/admin/accounts/${encodeURIComponent(id)}/fast-check`,
          { method: "POST", body: {}, silentError: true }
        );
        return res.data || { ok: res.ok };
      },
      doneToast: ({ total, liveCnt, limCnt, dieCnt, totalSec }) =>
        `✅ Đã Check xong ${total} ních trong ${totalSec}s (🟢 LIVE: ${liveCnt} · ⏳ LIMIT: ${limCnt} · 🔴 DIE: ${dieCnt})!`,
    });
    return;
  }

  if (action === "check-real-videos") {
    if (ordered.length > 8) {
      await startSmartCheckFlow({
        forceAutoRemove: false,
        scope: "all",
        accountIds: ordered,
        askRealVideoCount: true,
      });
    } else {
      pushToast(`🎬 Đang hỏi & đếm Video đã tạo cho ${ordered.length} tài khoản...`, "info");
      await runOrderedFastTask(ordered, {
        taskTitle: "Đếm Video đã tạo",
        concurrency: 4,
        workerFn: async (id) => {
          const res = await request<{ ok?: boolean; account?: MuseAccountItem }>(
            `/admin/accounts/${encodeURIComponent(id)}/quota`,
            { method: "POST", body: { askRealVideoCount: true }, silentError: true }
          );
          return res.data || { ok: res.ok };
        },
        doneToast: ({ okCnt, total, totalSec }) =>
          `🎬 Đã đếm xong Video đã tạo cho ${okCnt}/${total} tài khoản (${totalSec}s)!`,
      });
    }
    return;
  }

  if (action === "check-limit-separate") {
    if (ordered.length > 8) {
      await startSmartCheckFlow({
        forceAutoRemove: false,
        scope: "all",
        accountIds: ordered,
        askRealVideoCount: false,
      });
    } else {
      pushToast(`⏳ Đang kiểm tra Limit cho ${ordered.length} tài khoản...`, "info");
      await runOrderedFastTask(ordered, {
        taskTitle: "Check Limit tuần",
        concurrency: 4,
        workerFn: async (id) => {
          const res = await request<{ ok?: boolean; account?: MuseAccountItem }>(
            `/admin/accounts/${encodeURIComponent(id)}/quota`,
            { method: "POST", body: { askRealVideoCount: false }, silentError: true }
          );
          return res.data || { ok: res.ok };
        },
        doneToast: ({ total, liveCnt, limCnt, dieCnt, totalSec }) =>
          `✅ Đã Check Limit xong ${total} ních trong ${totalSec}s (Cho tạo Video: ${liveCnt} · Giới hạn tuần: ${limCnt} · DIE: ${dieCnt})!`,
      });
    }
    return;
  }

  if (action === "check-rotate-proxy") {
    pushToast(`🌐 Đang kiểm tra IP & xoay vòng Proxy cho ${ordered.length} tài khoản...`, "info");
    await runOrderedFastTask(ordered, {
      taskTitle: "Đổi IP & Check Proxy",
      concurrency: 6,
      workerFn: async (id) => {
        const accObj = accounts.value.find((a) => a.id === id);
        if (accObj?.using_free_pool) {
          const res = await request<{ ok?: boolean; account?: MuseAccountItem }>(
            "/admin/free-proxies/rotate",
            { method: "POST", body: { accountId: id }, silentError: true }
          );
          return res.data || { ok: res.ok };
        }
        const res = await request<{ ok?: boolean; account?: MuseAccountItem }>(
          `/admin/accounts/${encodeURIComponent(id)}/test-proxy`,
          { method: "POST", body: {}, silentError: true }
        );
        return res.data || { ok: res.ok };
      },
      doneToast: ({ total, totalSec }) =>
        `🌐 Đã đổi IP & kiểm tra Proxy cho ${total} tài khoản (${totalSec}s)!`,
    });
    return;
  }

  if (action === "relogin-bulk") {
    await openBulkAutoLoginModal();
    await nextTick();
    await bulkAutoLoginModalRef.value?.loadSavedLogins({
      accountIds: ordered,
      autoStart: true,
    });
    return;
  }

  if (action === "train-muse") {
    const res = await request("/admin/muse-training/start", {
      method: "POST",
      body: { accountIds: ordered, concurrency: trainConcurrency.value },
    });
    if (res.ok) {
      pushToast(`🎯 Đã bắt đầu huấn luyện ngầm cho ${ordered.length} tài khoản Muse.ai!`, "info");
      loadMuseTrainingStatus(true);
    }
    return;
  }

  if (action === "buff-invite") {
    await startInviteBuffFlow({ onlyScan: false });
    return;
  }

  if (action === "move-to-capable") {
    const res = await request<{ accounts?: MuseAccountItem[] }>(
      "/admin/accounts/unlock-video-bulk",
      { method: "POST", body: { accountIds: ordered } }
    );
    if (res.ok) {
      if (Array.isArray(res.data?.accounts)) accounts.value = res.data.accounts;
      else await loadAccounts();
      pushToast(`▶ Đã chuyển ${ordered.length} tài khoản vào mục "Cho đi tạo Video"!`, "success");
    }
    return;
  }

  if (action === "move-to-limited") {
    const res = await request<{ accounts?: MuseAccountItem[] }>(
      "/admin/accounts/mark-video-limited-bulk",
      { method: "POST", body: { accountIds: ordered } }
    );
    if (res.ok) {
      if (Array.isArray(res.data?.accounts)) accounts.value = res.data.accounts;
      else await loadAccounts();
      pushToast(`⏳ Đã chuyển ${ordered.length} tài khoản sang "Mục Giới Hạn Tuần"!`, "info");
    }
    return;
  }

  if (action === "open-chrome") {
    const primaryId = anchorId || ordered[0];
    const res = await request(`/admin/accounts/${encodeURIComponent(primaryId)}/open-chrome`, {
      method: "POST",
      body: {},
    });
    if (res.ok) pushToast("🌐 Đã mở cửa sổ Chrome Profile của tài khoản!", "success");
    return;
  }

  if (action === "edit-proxy") {
    if (ordered.length === 1) {
      singleProxyTargetId.value = ordered[0];
      singleProxyModalOpen.value = true;
    } else {
      bulkProxyModalOpen.value = true;
    }
    return;
  }

  if (action === "reset-memory") {
    pushToast(`🧹 Đang làm mới phiên (Reset Memory) cho ${ordered.length} tài khoản...`, "info");
    await runOrderedFastTask(ordered, {
      taskTitle: "Reset Memory",
      concurrency: 4,
      workerFn: async (id) => {
        const res = await request<{ ok?: boolean; account?: MuseAccountItem }>(
          `/admin/accounts/${encodeURIComponent(id)}/reset-memory`,
          { method: "POST", body: {}, silentError: true }
        );
        return res.data || { ok: res.ok };
      },
      doneToast: ({ okCnt, total, totalSec }) =>
        `🧹 Đã làm mới phiên cho ${okCnt}/${total} tài khoản (${totalSec}s)!`,
    });
    return;
  }

  if (action.startsWith("copy-")) {
    const accById = new Map(accounts.value.map((a) => [a.id, a]));
    const rows = ordered.map((id) => accById.get(id)).filter(Boolean) as MuseAccountItem[];
    let textOut = "";
    if (action === "copy-email") {
      textOut = rows.map((a) => a.email || a.name || a.id).join("\n");
    } else if (action === "copy-saved-login") {
      const sv = await request<{ matchedCount?: number; linesText?: string }>(
        "/admin/accounts/saved-logins",
        { method: "POST", body: { accountIds: ordered } }
      );
      if (!sv.ok || !sv.data?.matchedCount || !sv.data.linesText) {
        pushToast("Các tài khoản này chưa có thông tin đăng nhập lưu sẵn trong Kho!", "error");
        return;
      }
      textOut = sv.data.linesText;
    } else if (action === "copy-proxy") {
      textOut = rows
        .map((a) => a.proxy || a.pool_assigned_proxy?.displayAddr || "DIRECT")
        .join("\n");
    } else if (action === "copy-full") {
      textOut = rows
        .map((a) => `${a.email || a.name || a.id}|${a.proxy || "AUTO"}|${a.invite_info?.code || ""}`)
        .join("\n");
    }
    await window.megaToolApi.copyText(textOut).catch(() => {
      navigator.clipboard?.writeText(textOut).catch(() => {});
    });
    pushToast(`📋 Đã sao chép dữ liệu của ${rows.length} tài khoản vào Clipboard!`, "success");
    return;
  }

  if (action === "delete-accounts") {
    await runBulkDeleteAccounts({
      accountIds: ordered,
      confirmText: `Xóa vĩnh viễn ${ordered.length} tài khoản Muse.ai đã chọn và đóng phiên Chrome tương ứng?`,
    });
  }
}

async function unlockSingleAccount(accId: string) {
  const res = await request<{ accounts?: MuseAccountItem[] }>(
    "/admin/accounts/unlock-video-bulk",
    { method: "POST", body: { accountIds: [accId] } }
  );
  if (res.ok) {
    if (Array.isArray(res.data?.accounts)) accounts.value = res.data.accounts;
    else await loadAccounts();
    pushToast("▶ Đã mở lại lượt tạo Video cho tài khoản!", "success");
  }
}

// ==================== DELETE & REPAIR & BROWSER LOGIN ====================
async function runBulkDeleteAccounts(opts: {
  accountIds?: string[];
  filter?: string;
  confirmText?: string;
}) {
  if (opts.confirmText && !window.confirm(opts.confirmText)) return;
  const res = await request<{ deletedCount?: number; accounts?: MuseAccountItem[] }>(
    "/admin/accounts/bulk-delete",
    {
      method: "POST",
      body: { accountIds: opts.accountIds || [], filter: opts.filter || "" },
    }
  );
  if (res.ok) {
    if (Array.isArray(res.data?.accounts)) {
      accounts.value = res.data.accounts;
      setNavCount("accounts", accounts.value.length);
    } else {
      await loadAccounts();
    }
    selectedAccountIds.value = new Set();
    pushToast(
      `🗑 Đã xóa hàng loạt ${res.data?.deletedCount || opts.accountIds?.length || 0} ních Muse.ai & đóng sạch phiên Chrome!`,
      "info"
    );
  }
}

async function deleteSelectedAccounts() {
  const ids = [...selectedAccountIds.value];
  if (!ids.length) {
    pushToast("Vui lòng tích chọn ít nhất 1 ních Muse trong bảng để xóa!", "error");
    return;
  }
  await runBulkDeleteAccounts({
    accountIds: ids,
    confirmText: `Xóa vĩnh viễn ${ids.length} tài khoản Muse.ai đang tích chọn?`,
  });
}

async function bulkDeleteTopAction() {
  if (selectedAccountIds.value.size > 0) {
    await deleteSelectedAccounts();
  } else {
    await runBulkDeleteAccounts({
      filter: "all",
      confirmText: `Bạn có chắc chắn muốn XÓA VĨNH VIỄN toàn bộ ${accounts.value.length} tài khoản Muse.ai hiện có?`,
    });
  }
}

async function purgeDeadAccounts() {
  purgingDead.value = true;
  try {
    const res = await request<{ removedCount?: number; remainingCount?: number }>(
      "/admin/accounts/prune-dead",
      { method: "POST", body: {} }
    );
    if (res.ok) {
      await loadAccounts();
      const removed = Number(res.data?.removedCount || 0);
      if (removed > 0) {
        pushToast(
          `🧹 Đã đóng Chrome & dọn sạch ${removed} ních DIE hẳn — Còn lại ${res.data?.remainingCount ?? accounts.value.length} ních khỏe!`,
          "success"
        );
      } else {
        pushToast("✅ Danh sách hiện không có ních DIE nào!", "success");
      }
    }
  } finally {
    purgingDead.value = false;
  }
}

async function onToggleAutoRepairOnRed() {
  await request("/admin/settings", {
    method: "POST",
    body: { autoRepairOnRed: autoRepairOnRed.value },
    silentError: true,
  });
  if (autoRepairOnRed.value) {
    pushToast("🛠️ Đã BẬT Tự động sửa lỗi ngầm khi báo đỏ!", "success");
    request("/admin/accounts/auto-repair-all", {
      method: "POST",
      body: { force: false },
      silentError: true,
    }).then(() => loadAccounts());
  } else {
    pushToast("⏸ Đã tạm tắt chế độ tự động sửa lỗi ngầm khi báo đỏ.", "info");
  }
}

async function autoRepairAllRed() {
  repairingRed.value = true;
  pushToast("🛠️ Đang sửa lỗi ngầm: tự đổi IP sạch + khôi phục toàn bộ Ních báo lỗi...", "info");
  try {
    const res = await request<{ totalRed?: number; repairedCount?: number }>(
      "/admin/accounts/auto-repair-all",
      { method: "POST", body: { force: true } }
    );
    if (res.ok && res.data) {
      await loadAccounts();
      if (!res.data.totalRed) {
        pushToast("✅ Tất cả Ních đều đang xanh sạch, không có ních nào báo đỏ!", "success");
      } else {
        pushToast(
          `🟢 Đã tự động sửa thành công ${res.data.repairedCount || 0}/${res.data.totalRed} ních báo đỏ về trạng thái LIVE!`,
          "success"
        );
      }
    }
  } finally {
    repairingRed.value = false;
  }
}

async function startBrowserLogin() {
  const rawLoginProxy = loginProxyInput.value.trim();
  const proxyItems = rawLoginProxy
    ? rawLoginProxy
        .split(/[,;\n]/)
        .map((s) => s.trim())
        .filter(Boolean)
    : [];
  const count = Math.max(1, Math.min(10, Number(multiLoginCount.value || 1)));
  pushToast(
    count > 1
      ? `🌐 Đang mở ${count} cửa sổ Chrome độc lập để đăng nhập ${count} ních Muse.ai cùng lúc!`
      : "🌐 Đang mở cửa sổ Chrome độc lập! Hãy đăng nhập tài khoản Muse.ai, tool sẽ tự bắt Cookie & lưu Proxy...",
    "info"
  );

  for (let i = 0; i < count; i += 1) {
    if (i > 0) await new Promise((r) => setTimeout(r, 700));
    const winProxy =
      proxyItems.length > 0
        ? proxyItems[i % proxyItems.length]
        : freeProxyStats.value.useFreeProxyPool
        ? "AUTO_US_CA"
        : "";
    pendingBrowserLogins.value += 1;
    request<{ account?: MuseAccountItem; cdp_port?: number; cookie_count?: number }>(
      "/admin/accounts/browser-login",
      {
        method: "POST",
        body: {
          name: "",
          proxy: winProxy,
          forceNewProfile: true,
          slotOffset: i,
          timeoutSec: 240,
        },
      }
    )
      .then(async (res) => {
        if (res.ok && res.data?.account) {
          pushToast(
            `🟢 Đã lưu [${res.data.account.name || res.data.account.email}] LIVE — ${res.data.cookie_count || 0} cookies!`,
            "success"
          );
          await loadAccounts();
        }
      })
      .finally(() => {
        pendingBrowserLogins.value = Math.max(0, pendingBrowserLogins.value - 1);
      });
  }
}

async function openStudioDownload(path: string) {
  await ensureStudioBaseUrl();
  const url = mediaUrl(path);
  if (url) {
    window.megaToolApi.openExternal(url).catch(() => {});
  }
}

function openResetMemoryModal(defaultAccId: string) {
  resetMemoryDefaultId.value = defaultAccId || "all";
  resetMemoryModalOpen.value = true;
}

// ==================== PROXY POOL & QUICK PROXY ====================
function onUpdateFreeProxyStats(next: FreeProxyPoolStats) {
  freeProxyStats.value = { ...freeProxyStats.value, ...next };
  if (next.checkJob?.running) {
    ensureFreePoolPoller();
  }
}

function ensureFreePoolPoller() {
  if (freePoolPollTimer) return;
  freePoolPollTimer = setInterval(async () => {
    const res = await request<{ stats?: FreeProxyPoolStats }>("/admin/free-proxies", {
      query: { limit: 1 },
      silentError: true,
    });
    if (res.ok && res.data?.stats) {
      freeProxyStats.value = res.data.stats;
      if (!res.data.stats.checkJob?.running) {
        if (freePoolPollTimer) {
          clearInterval(freePoolPollTimer);
          freePoolPollTimer = null;
        }
        await loadAccounts();
      }
    }
  }, 1500);
}

function openFreeProxyModal() {
  activePopover.value = "";
  contextMenu.open = false;
  freeProxyModalOpen.value = true;
}

async function toggleFreeProxyPool(payload: { enabled: boolean; countries: string }) {
  const res = await request<{ stats?: FreeProxyPoolStats }>("/admin/free-proxies/toggle", {
    method: "POST",
    body: payload,
  });
  if (res.ok && res.data?.stats) {
    onUpdateFreeProxyStats(res.data.stats);
    await loadAccounts();
    pushToast(
      payload.enabled
        ? `🇺🇸🇨🇦 Đã BẬT Xoay Vòng Tự Động Proxy (${payload.countries})!`
        : "Đã tắt chế độ Xoay Vòng Proxy US/Canada tự động.",
      "success"
    );
  }
}

async function disableAllProxies() {
  const res = await request<{ stats?: FreeProxyPoolStats }>("/admin/proxies/disable-all", {
    method: "POST",
    body: {},
  });
  if (res.ok) {
    globalFallbackProxy.value = "";
    quickGlobalProxyInput.value = "";
    loginProxyInput.value = "";
    if (res.data?.stats) onUpdateFreeProxyStats(res.data.stats);
    await loadAccounts();
    pushToast(
      "🏠 Đã bỏ chọn toàn bộ Proxy! Tất cả ních đang chạy trực tiếp bằng IP mạng của máy bạn.",
      "success"
    );
  }
}

async function startFreePoolBatchCheck(scope: "priority" | "all") {
  const res = await request<{ stats?: FreeProxyPoolStats; checkJob?: { totalTarget?: number } }>(
    "/admin/free-proxies/check",
    { method: "POST", body: { scope, concurrency: 45 } }
  );
  if (res.ok && res.data) {
    if (res.data.stats) onUpdateFreeProxyStats(res.data.stats);
    ensureFreePoolPoller();
    pushToast(
      scope === "all"
        ? `🔍 Đang quét LIVE/DIE toàn bộ ${res.data.checkJob?.totalTarget || 0} Proxy US/Canada...`
        : `⚡ Đang Check nhanh LIVE/DIE ${res.data.checkJob?.totalTarget || 480} Proxy ưu tiên!`,
      "info"
    );
  }
}

async function stopFreePoolBatchCheck() {
  const res = await request<{ stats?: FreeProxyPoolStats }>("/admin/free-proxies/check-stop", {
    method: "POST",
    body: {},
  });
  if (res.ok && res.data?.stats) {
    onUpdateFreeProxyStats(res.data.stats);
    pushToast("⏹ Đã dừng tiến trình quét Proxy.", "info");
  }
}

function quickCheckFreePool() {
  freeProxyModalOpen.value = true;
  startFreePoolBatchCheck("priority");
}

async function rotateAllFreePool() {
  rotatingPool.value = true;
  try {
    const res = await request<{ stats?: FreeProxyPoolStats; liveCount?: number }>(
      "/admin/free-proxies/rotate",
      { method: "POST", body: {} }
    );
    if (res.ok && res.data) {
      if (res.data.stats) onUpdateFreeProxyStats(res.data.stats);
      await loadAccounts();
      pushToast(
        `🔄 Đã xoay sang dàn IP US/Canada LIVE mới (${res.data.liveCount || res.data.stats?.liveCount || 0} IP LIVE)!`,
        "success"
      );
    }
  } finally {
    rotatingPool.value = false;
  }
}

function onUseProxyFromPool(proxyUrl: string) {
  loginProxyInput.value = proxyUrl;
  quickGlobalProxyInput.value = proxyUrl;
  pushToast(`📌 Đã điền Proxy [${proxyUrl}] vào ô Mở Chrome & Proxy dùng chung!`, "success");
}

async function testProxyString(raw: string) {
  const clean = raw.trim();
  if (!clean) {
    pushToast("Vui lòng nhập Proxy trước khi kiểm tra!", "error");
    return;
  }
  const res = await request<AccountProxyInfo>("/admin/proxy/test", {
    method: "POST",
    body: { proxy: clean },
    silentError: true,
  });
  const info = res.data;
  if (info?.ok) {
    pushToast(
      `🟢 Proxy LIVE: ${info.flag || "🌍"} ${info.country || info.countryCode || "Quốc tế"} — IP: ${info.ip}${info.latencyMs ? ` · ${info.latencyMs}ms` : ""}`,
      "success"
    );
  } else {
    pushToast(`🔴 Lỗi kết nối Proxy: ${info?.error || res.error || "Không phản hồi"}`, "error");
  }
}

async function testLoginProxy() {
  const first = loginProxyInput.value.split(/[,;\n]/)[0] || "";
  testingLoginProxy.value = true;
  try {
    await testProxyString(first);
  } finally {
    testingLoginProxy.value = false;
  }
}

async function testQuickGlobalProxy() {
  testingQuickGlobal.value = true;
  try {
    await testProxyString(quickGlobalProxyInput.value);
  } finally {
    testingQuickGlobal.value = false;
  }
}

async function saveQuickGlobalProxy() {
  savingQuickGlobal.value = true;
  try {
    const val = quickGlobalProxyInput.value.trim();
    const res = await request("/admin/accounts/bulk-proxy", {
      method: "POST",
      body: { globalFallbackProxy: val },
    });
    if (res.ok) {
      globalFallbackProxy.value = val;
      await loadAccounts();
      pushToast(
        val
          ? "🛡️ Đã lưu Proxy mặc định dùng chung cho các ních chưa có Proxy riêng!"
          : "Đã xóa Proxy mặc định dùng chung.",
        "success"
      );
    }
  } finally {
    savingQuickGlobal.value = false;
  }
}

// ==================== MUSE API ACTIONS ====================
async function saveMuseApiConfig(autoEnableIfKeys: boolean) {
  const payload = {
    enabled: autoEnableIfKeys && museApiForm.keys.trim() ? true : museApiForm.enabled,
    mode: museApiForm.mode,
    baseUrl: museApiForm.baseUrl.trim() || "https://api.meta.ai/v1",
    keys: museApiForm.keys.trim(),
    videoModel: museApiForm.videoModel.trim() || "muse-video-2",
    budgetLimit: Math.max(0, Number(museApiForm.budgetLimit || 0)),
  };
  savingMuseApi.value = true;
  try {
    const res = await request<MuseApiStatus>("/admin/muse-api/config", {
      method: "POST",
      body: payload,
    });
    if (res.ok && res.data) {
      museApiDirty.value = false;
      museApiForm.enabled = Boolean(res.data.enabled);
      syncMuseApiFromStatus(res.data);
      pushToast(
        res.data.enabled && (res.data.keyCount || 0) > 0
          ? `🔑 Đã lưu & BẬT API Muse (${res.data.keyCount} Key · Model: ${res.data.videoModel})!`
          : "💾 Đã lưu cấu hình API Muse!",
        "success"
      );
    }
  } finally {
    savingMuseApi.value = false;
  }
}

async function testMuseApi() {
  testingMuseApi.value = true;
  try {
    const res = await request<{ message?: string }>("/admin/muse-api/test", {
      method: "POST",
      body: {
        enabled: museApiForm.enabled,
        mode: museApiForm.mode,
        baseUrl: museApiForm.baseUrl.trim() || "https://api.meta.ai/v1",
        keys: museApiForm.keys.trim(),
        videoModel: museApiForm.videoModel.trim() || "muse-video-2",
        budgetLimit: Math.max(0, Number(museApiForm.budgetLimit || 0)),
      },
    });
    if (res.ok) {
      pushToast(`🟢 ${res.data?.message || "Kết nối Muse API thành công!"}`, "success");
    }
  } finally {
    testingMuseApi.value = false;
  }
}

async function checkMuseApiQuota() {
  checkingMuseQuota.value = true;
  try {
    const body: Record<string, unknown> = {};
    if (museApiForm.keys.trim()) {
      body.keys = museApiForm.keys.trim();
      body.baseUrl = museApiForm.baseUrl.trim() || "https://api.meta.ai/v1";
      body.budgetLimit = Math.max(0, Number(museApiForm.budgetLimit || 0));
    }
    const res = await request<MuseApiStatus>("/admin/muse-api/check-quota", {
      method: "POST",
      body,
    });
    if (res.ok && res.data) {
      syncMuseApiFromStatus(res.data);
      const qs = res.data.quotaSummary || {};
      pushToast(
        `📊 Dung lượng API Muse: ${qs.headlineVi || "Đã cập nhật"} ${qs.sublineVi ? `(${qs.sublineVi})` : ""}`,
        "success"
      );
    }
  } finally {
    checkingMuseQuota.value = false;
  }
}

// ==================== SMART ACCOUNT CHECK ====================
function saveAutoRemoveDeadPref() {
  try {
    localStorage.setItem(AUTO_REMOVE_DEAD_KEY, autoRemoveDeadOnCheck.value ? "1" : "0");
  } catch {
    // ignore
  }
}

function stopSmartCheckPolling() {
  if (smartCheckPollTimer) {
    clearInterval(smartCheckPollTimer);
    smartCheckPollTimer = null;
  }
  smartCheckPollInFlight = false;
  smartCheckFailStreak = 0;
}

function applySmartCheckStatus(st: SmartCheckStatus) {
  smartCheckStatus.value = st;
  smartCheckItemsById.value = new Map((st.items || []).map((it) => [it.id, it]));
  if (st.free_proxy_pool) onUpdateFreeProxyStats(st.free_proxy_pool);
  if (Array.isArray(st.accounts)) {
    accounts.value = st.accounts;
    setNavCount("accounts", accounts.value.length);
  }
}

function attachSmartCheckPolling() {
  stopSmartCheckPolling();
  smartCheckPollTimer = setInterval(async () => {
    if (smartCheckPollInFlight) return;
    smartCheckPollInFlight = true;
    try {
      const res = await request<SmartCheckStatus>("/admin/accounts/smart-check/status", {
        silentError: true,
      });
      if (!res.ok || !res.data) {
        smartCheckFailStreak += 1;
        if (smartCheckFailStreak >= 8) {
          stopSmartCheckPolling();
          smartCheckStatus.value = { running: false };
        }
        return;
      }
      smartCheckFailStreak = 0;
      applySmartCheckStatus(res.data);
      if (!res.data.running) {
        stopSmartCheckPolling();
        await loadAccounts();
        if ((res.data.total || 0) > 0) {
          pushToast(
            `✅ Hoàn tất hỏi đếm: 🎬 Cho đi tạo Video: ${res.data.usableCount || 0} ních · 📼 Tổng đã tạo: ${res.data.totalRealVideosCounted || 0} video · ⏳ Giới hạn: ${res.data.limitedCount || 0}`,
            "success"
          );
        }
      }
    } finally {
      smartCheckPollInFlight = false;
    }
  }, 550);
}

async function startSmartCheckFlow(opts: {
  forceAutoRemove?: boolean | null;
  scope?: "all" | "limited";
  forceRetestVideoTool?: boolean;
  accountIds?: string[];
  askRealVideoCount?: boolean;
}) {
  if (!accounts.value.length) await loadAccounts();
  if (!accounts.value.length) {
    pushToast("Chưa có ních Muse.ai nào trong danh sách để kiểm tra!", "error");
    return;
  }
  const orderedIds =
    opts.accountIds && opts.accountIds.length
      ? opts.accountIds
      : opts.scope !== "limited" && statusFilter.value === "all" && !searchQuery.value
      ? preparedRows.value.map((r) => r.accId)
      : [];

  const res = await request<SmartCheckStatus>("/admin/accounts/smart-check/start", {
    method: "POST",
    body: {
      concurrency: 6,
      autoRemoveDead:
        opts.forceAutoRemove !== undefined && opts.forceAutoRemove !== null
          ? Boolean(opts.forceAutoRemove)
          : autoRemoveDeadOnCheck.value,
      scope: opts.scope || "all",
      forceRetestVideoTool: Boolean(opts.forceRetestVideoTool),
      accountIds: orderedIds,
      askRealVideoCount: opts.askRealVideoCount !== false,
    },
  });
  if (res.ok && res.data) {
    applySmartCheckStatus(res.data);
    pushToast(`🔍 Đang hỏi & đếm số lượng thật tạo Video cho ${res.data.total || 0} ních...`, "info");
    if (res.data.running) attachSmartCheckPolling();
    else await loadAccounts();
  }
}

async function stopSmartCheck() {
  stopSmartCheckPolling();
  const res = await request<SmartCheckStatus>("/admin/accounts/smart-check/stop", {
    method: "POST",
    body: {},
    silentError: true,
  });
  if (res.ok && res.data) applySmartCheckStatus(res.data);
  else smartCheckStatus.value = { ...smartCheckStatus.value, running: false };
  await loadAccounts();
  pushToast("⏹ Đã dừng tiến trình kiểm tra ních.", "info");
}

function stopAnyRunningCheck() {
  if (fastAccCheckRunning.value) cancelFastAccCheck = true;
  if (smartCheckStatus.value.running) stopSmartCheck();
}

// ==================== MUSE TRAINING ====================
function applyTrainingStatus(st: MuseTrainingStatus, showToasts: boolean) {
  const wasRunning = Boolean(trainingStatus.value.running);
  trainingStatus.value = st;
  if (st.settings?.autoTrainAllAccounts !== undefined) {
    autoTrainAllAccounts.value = Boolean(st.settings.autoTrainAllAccounts);
  } else if (st.autoTrainAllAccounts !== undefined) {
    autoTrainAllAccounts.value = Boolean(st.autoTrainAllAccounts);
  }
  if (!st.running && st.settings?.trainConcurrency) {
    trainConcurrency.value = Number(st.settings.trainConcurrency) || 4;
  }
  if (Array.isArray(st.accounts)) {
    accounts.value = st.accounts;
    setNavCount("accounts", accounts.value.length);
  }
  trainItemsById.value = new Map((st.items || []).map((it) => [it.accountId, it]));

  let announced = false;
  for (const ev of st.events || []) {
    if (!ev || ev.seq <= lastTrainSeq) continue;
    lastTrainSeq = ev.seq;
    const d = new Date(ev.ts || Date.now());
    const hm = d.toLocaleTimeString("vi-VN");
    if (ev.message) trainingLiveEventText.value = `🔔 [${hm}] ${ev.message}`;
    if (showToasts && ev.type === "completed" && ev.message) {
      announced = true;
      pushToast(ev.message, ev.level === "error" ? "error" : "success");
    }
  }
  if (wasRunning && !st.running && !announced && st.phaseLabel && showToasts) {
    pushToast(st.phaseLabel, "success");
  }
}

async function loadMuseTrainingStatus(showToasts = false) {
  const res = await request<MuseTrainingStatus>("/admin/muse-training/status", {
    query: { sinceSeq: lastTrainSeq },
    silentError: true,
  });
  if (res.ok && res.data) {
    applyTrainingStatus(res.data, showToasts);
  }
}

async function startBulkTraining(onlyUntrained: boolean) {
  const res = await request<MuseTrainingStatus>("/admin/muse-training/start", {
    method: "POST",
    body: {
      onlyUntrained,
      concurrency: trainConcurrency.value,
      autoTrainAllAccounts: true,
    },
  });
  if (res.ok && res.data) {
    applyTrainingStatus(res.data, true);
    if (res.data.alreadyAllTrained && res.data.message) {
      pushToast(res.data.message, "info");
    } else {
      pushToast(
        onlyUntrained
          ? `⚡ Đang huấn luyện ngầm các ních chưa huấn luyện (${trainConcurrency.value} luồng)...`
          : `🚀 Đang huấn luyện ngầm cho tất cả ních (${trainConcurrency.value} luồng)...`,
        "info"
      );
    }
  }
}

async function stopBulkTraining() {
  const res = await request<{ status?: MuseTrainingStatus }>("/admin/muse-training/stop", {
    method: "POST",
    body: {},
  });
  if (res.ok && res.data?.status) {
    applyTrainingStatus(res.data.status, false);
  }
  pushToast("⏹ Đã dừng tiến trình Huấn Luyện Muse.", "info");
}

async function onToggleAutoTrain() {
  const res = await request<MuseTrainingStatus>("/admin/muse-training/settings", {
    method: "POST",
    body: { autoTrainAllAccounts: autoTrainAllAccounts.value },
  });
  if (res.ok && res.data) {
    applyTrainingStatus(res.data, false);
    pushToast(
      autoTrainAllAccounts.value
        ? "✅ Đã BẬT tự động huấn luyện cho tất cả ních!"
        : "⏸ Đã TẮT tự động huấn luyện ních mới.",
      "info"
    );
  }
}

async function onChangeTrainConcurrency() {
  await request("/admin/muse-training/settings", {
    method: "POST",
    body: { trainConcurrency: trainConcurrency.value },
    silentError: true,
  });
}

// ==================== INVITE BUFF ====================
async function setAutoBuffInviteOnLogin(val: boolean) {
  autoBuffInviteOnLogin.value = val;
  await request("/admin/settings", {
    method: "POST",
    body: { autoBuffInviteOnLogin: val },
    silentError: true,
  });
}

function stopFastInviteBuffPolling() {
  if (inviteBuffFastTimer) {
    clearInterval(inviteBuffFastTimer);
    inviteBuffFastTimer = null;
  }
}

async function pollInviteBuffOnce(showToasts: boolean) {
  if (inviteBuffPollInFlight) return;
  inviteBuffPollInFlight = true;
  try {
    const res = await request<InviteBuffStatus>("/admin/accounts/invite-buff/status", {
      query: {
        sinceSeq: lastInviteBuffEventSeq,
        lite: !inviteBuffFastTimer ? 1 : undefined,
      },
      silentError: true,
    });
    if (!res.ok || !res.data) return;
    const st = res.data;
    if (Array.isArray(st.events) && st.events.length > 0) {
      let pairToasts = 0;
      for (const ev of st.events) {
        if (!ev || Number(ev.seq || 0) <= lastInviteBuffEventSeq) continue;
        lastInviteBuffEventSeq = Number(ev.seq);
        const timeStr = new Date(ev.ts || Date.now()).toLocaleTimeString("vi-VN");
        const entry: InviteBuffFeedEntry = {
          seq: ev.seq,
          timeStr,
          type: ev.type,
          level: ev.level,
          message: ev.message || "",
        };
        inviteBuffFeedLog.value = [entry, ...inviteBuffFeedLog.value].slice(0, 60);
        if (ev.message) inviteLiveFeedText.value = `🔔 [${timeStr}] ${ev.message}`;
        if (showToasts && ev.message) {
          if (ev.type === "completed") {
            pushToast(ev.message, ev.level === "error" ? "error" : "success");
          } else if (ev.type === "pair_buffed" && pairToasts < 2) {
            pushToast(ev.message, "success");
            pairToasts += 1;
          } else if (ev.type === "started") {
            pushToast(ev.message, "info");
          }
        }
      }
    } else if ((st.latestEventSeq || 0) > lastInviteBuffEventSeq && !showToasts) {
      lastInviteBuffEventSeq = Number(st.latestEventSeq);
    }

    if (Array.isArray(st.accounts)) {
      accounts.value = st.accounts;
      setNavCount("accounts", accounts.value.length);
    }
    inviteBuffStatus.value = st;

    if (st.running && !inviteBuffFastTimer) {
      inviteBuffFastTimer = setInterval(() => {
        pollInviteBuffOnce(true);
      }, 800);
    } else if (!st.running && inviteBuffFastTimer) {
      stopFastInviteBuffPolling();
    }
  } finally {
    inviteBuffPollInFlight = false;
  }
}

async function startInviteBuffFlow(opts: {
  onlyScan?: boolean;
  mode?: string;
  targetAccountId?: string;
  customCodesText?: string;
  concurrency?: number;
}) {
  if (!accounts.value.length) await loadAccounts();
  if (stats.value.liveCount === 0) {
    pushToast("Chưa có ních Muse.ai LIVE nào để chạy Buff Mã Mời!", "error");
    return;
  }
  const res = await request<InviteBuffStatus>("/admin/accounts/invite-buff/start", {
    method: "POST",
    body: {
      mode: opts.mode || "mutual_ring",
      targetAccountId: opts.targetAccountId || "",
      customCodesText: opts.customCodesText || "",
      concurrency: opts.concurrency || 6,
      onlyScan: Boolean(opts.onlyScan),
      triggerSource: "manual",
    },
  });
  if (res.ok && res.data) {
    inviteBuffStatus.value = res.data;
    if (!inviteBuffFastTimer) {
      inviteBuffFastTimer = setInterval(() => {
        pollInviteBuffOnce(true);
      }, 800);
    }
    pollInviteBuffOnce(true);
  }
}

async function onStartInviteBuffFromModal(payload: {
  mode: string;
  targetAccountId: string;
  customCodesText: string;
  concurrency: number;
  onlyScan: boolean;
}) {
  await startInviteBuffFlow(payload);
}

async function stopInviteBuff() {
  stopFastInviteBuffPolling();
  const res = await request<{ status?: InviteBuffStatus }>("/admin/accounts/invite-buff/stop", {
    method: "POST",
    body: {},
    silentError: true,
  });
  if (res.ok && res.data?.status) {
    inviteBuffStatus.value = res.data.status;
  } else {
    inviteBuffStatus.value = { ...inviteBuffStatus.value, running: false };
  }
  await loadAccounts();
  pushToast("⏹ Đã dừng tiến trình Buff Mã Mời chạy ngầm.", "info");
}

async function openInviteBuffModal() {
  activePopover.value = "";
  contextMenu.open = false;
  inviteBuffModalOpen.value = true;
  await pollInviteBuffOnce(false);
}

function openInviteBuffFromBulkModal() {
  bulkAutoLoginModalOpen.value = false;
  openInviteBuffModal();
}

// ==================== BULK AUTO-LOGIN ====================
function stopBulkLoginPolling() {
  if (bulkLoginPollTimer) {
    clearInterval(bulkLoginPollTimer);
    bulkLoginPollTimer = null;
  }
}

function startBulkLoginPolling() {
  stopBulkLoginPolling();
  const tick = async () => {
    const res = await request<BulkAutoLoginStatus>("/admin/accounts/bulk-auto-login/status", {
      silentError: true,
    });
    if (!res.ok || !res.data) return;
    const st = res.data;
    bulkLoginStatus.value = st;
    if (!st.running) bulkBannerUserHidden.value = false;
    if (Number(st.succeeded || 0) !== lastSeenBulkSucceeded) {
      lastSeenBulkSucceeded = Number(st.succeeded || 0);
      await loadAccounts();
    }
    if (!st.running) {
      stopBulkLoginPolling();
      await loadAccounts();
      if ((st.total || 0) > 0) {
        pushToast(
          `🏁 Đăng nhập hàng loạt hoàn tất: 🟢 ${st.succeeded || 0} ních LIVE · 🔴 ${st.failed || 0} lỗi!`,
          Number(st.succeeded || 0) === 0 && Number(st.failed || 0) > 0 ? "error" : "success"
        );
        if (autoBuffInviteOnLogin.value && (st.succeeded || 0) > 0) {
          setTimeout(() => pollInviteBuffOnce(true), 1200);
        }
      }
    }
  };
  tick();
  bulkLoginPollTimer = setInterval(tick, 1400);
}

async function openBulkAutoLoginModal() {
  activePopover.value = "";
  contextMenu.open = false;
  bulkAutoLoginModalOpen.value = true;
  const res = await request<BulkAutoLoginStatus>("/admin/accounts/bulk-auto-login/status", {
    silentError: true,
  });
  if (res.ok && res.data) {
    lastSeenBulkSucceeded = Number(res.data.succeeded || 0);
    bulkLoginStatus.value = res.data;
    if (res.data.running) startBulkLoginPolling();
  }
}

async function stopBulkLoginFromBanner() {
  const res = await request<{ status?: BulkAutoLoginStatus }>(
    "/admin/accounts/bulk-auto-login/stop",
    { method: "POST", body: {} }
  );
  stopBulkLoginPolling();
  if (res.ok && res.data?.status) bulkLoginStatus.value = res.data.status;
  await loadAccounts();
  pushToast("⏹ Đã dừng tiến trình đăng nhập hàng loạt.", "info");
}

// ==================== KEYBOARD SHORTCUTS ====================
function onKeyDown(ev: KeyboardEvent) {
  if (ev.key === "Escape") {
    contextMenu.open = false;
    activePopover.value = "";
    return;
  }
  const activeTag = String(document.activeElement?.tagName || "").toUpperCase();
  if (
    activeTag === "INPUT" ||
    activeTag === "TEXTAREA" ||
    activeTag === "SELECT" ||
    (document.activeElement as HTMLElement | null)?.isContentEditable
  ) {
    return;
  }
  if (ev.code === "Space" && highlightedAccountIds.value.size > 0) {
    ev.preventDefault();
    toggleCheckOnHighlightedRows();
  } else if (ev.key === "Delete" && selectedAccountIds.value.size > 0) {
    ev.preventDefault();
    deleteSelectedAccounts();
  } else if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "a") {
    if (preparedRows.value.length > 0) {
      ev.preventDefault();
      highlightedAccountIds.value = new Set(preparedRows.value.map((r) => r.accId));
    }
  }
}

// ==================== LIFECYCLE ====================
onMounted(async () => {
  window.addEventListener("mouseup", onWindowMouseUp);
  window.addEventListener("keydown", onKeyDown);

  await Promise.all([loadAccounts(), loadMuseApiStatus()]);

  // Reconnect any active background jobs
  request<SmartCheckStatus>("/admin/accounts/smart-check/status", { silentError: true }).then(
    (res) => {
      if (res.ok && res.data) {
        if (res.data.running || (res.data.total || 0) > 0) applySmartCheckStatus(res.data);
        if (res.data.running) attachSmartCheckPolling();
      }
    }
  );
  request<BulkAutoLoginStatus>("/admin/accounts/bulk-auto-login/status", {
    silentError: true,
  }).then((res) => {
    if (res.ok && res.data?.running) {
      lastSeenBulkSucceeded = Number(res.data.succeeded || 0);
      bulkLoginStatus.value = res.data;
      startBulkLoginPolling();
    }
  });
  loadMuseTrainingStatus(false);
  pollInviteBuffOnce(false);

  inviteBuffPassiveTimer = setInterval(() => {
    if (!document.hidden && !inviteBuffFastTimer) {
      pollInviteBuffOnce(true);
    }
  }, 20000);

  accountsBgTimer = setInterval(() => {
    if (!document.hidden && !isDraggingRows && !contextMenu.open && !activePopover.value) {
      loadAccounts();
      if (trainingStatus.value.running) {
        loadMuseTrainingStatus(true);
      }
    }
  }, 6000);
});

onBeforeUnmount(() => {
  window.removeEventListener("mouseup", onWindowMouseUp);
  window.removeEventListener("keydown", onKeyDown);
  stopSmartCheckPolling();
  stopFastInviteBuffPolling();
  stopBulkLoginPolling();
  if (inviteBuffPassiveTimer) clearInterval(inviteBuffPassiveTimer);
  if (freePoolPollTimer) clearInterval(freePoolPollTimer);
  if (accountsBgTimer) clearInterval(accountsBgTimer);
});
</script>
