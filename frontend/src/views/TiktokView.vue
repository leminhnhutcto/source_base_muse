<template>
  <div class="tiktok-view-root">
    <!-- TOPBAR -->
    <div class="tt-studio-topbar">
      <div class="tt-studio-topbar-main">
        <div class="tt-topbar-left">
          <div class="tt-view-title">
            <span>📈</span>
            <span>Xây Kênh - Đăng Ngầm TikTok Hàng Loạt</span>
            <span class="tt-title-new-badge">✨ MỚI</span>
          </div>
          <div class="tt-stat-pills">
            <span
              class="tt-stat-pill"
              style="
                background: rgba(16, 185, 129, 0.16);
                color: var(--tt-accent-strong);
                border-color: rgba(16, 185, 129, 0.42);
                font-weight: 900;
              "
              title="Hệ thống Xây Kênh - Đăng TikTok Tự Động Mega Tool Muse"
            >
              💎 Mega Tool Muse
            </span>
            <span
              class="tt-stat-pill tt-live-pulse-pill"
              title="Báo cáo & theo dõi trạng thái đăng ngầm theo thời gian thực"
            >
              <span class="tt-live-dot"></span> REAL-TIME
            </span>
            <span
              class="tt-stat-pill"
              style="
                background: rgba(16, 185, 129, 0.14);
                color: var(--tt-accent-strong);
                border-color: rgba(16, 185, 129, 0.38);
                font-weight: 800;
              "
              title="Mỗi Profile Chrome ẩn khóa cứng 1 ních TikTok riêng biệt, tách biệt hoàn toàn và không bao giờ lẫn lộn"
            >
              🔒 1 Profile = 1 Ních Riêng
            </span>
            <span
              v-if="isPaused"
              class="tt-stat-pill"
              style="
                background: rgba(245, 158, 11, 0.16);
                color: #d97706;
                border-color: rgba(245, 158, 11, 0.45);
                font-weight: 900;
              "
            >
              ⏸ ĐANG TẠM DỪNG
            </span>
            <span class="tt-stat-pill">Kênh: <strong>{{ kpi.totalAcc }}</strong></span>
            <span class="tt-stat-pill" style="color: var(--tt-accent-strong)">
              LIVE: <strong>{{ kpi.liveAcc }}</strong>
            </span>
            <span class="tt-stat-pill">Hôm nay: <strong>{{ kpi.postedToday }}</strong></span>
            <span class="tt-stat-pill">Chờ đăng: <strong>{{ kpi.pendingQ }}</strong></span>
            <span class="tt-stat-pill">Đã đăng: <strong>{{ kpi.totalDone }}</strong></span>
          </div>
        </div>

        <div class="tt-topbar-actions">
          <button
            type="button"
            class="btn btn-primary btn-sm"
            style="font-weight: 800"
            :disabled="openingChrome"
            title="Mở cửa sổ Chrome riêng để đăng nhập trực tiếp kênh TikTok mới (Mỗi Profile khóa cứng 1 ních riêng biệt)"
            @click="openChromeLoginForNewAccounts"
          >
            🌐 + Mở Chrome Đăng Nhập
          </button>
          <button
            type="button"
            class="btn btn-soft btn-sm"
            style="font-weight: 800"
            title="Đăng nhập 1 hoặc hàng loạt ních TikTok bằng mã Token (Mỗi ních 1 Profile riêng)"
            @click="openTokenLoginModal()"
          >
            🔑 Nhập Token
          </button>
          <button
            type="button"
            class="btn btn-soft btn-sm"
            style="font-weight: 800"
            title="Chọn lẻ video bất kỳ để đăng ngầm ngay hoặc đặt giờ Tool tự mở Chrome ẩn đăng thẳng"
            @click="openQuickCustomSchedule"
          >
            🎯 Chọn Lẻ Video
          </button>
          <button
            type="button"
            class="btn btn-primary btn-sm btn-glow-run"
            style="font-weight: 900"
            title="Mở Chrome ẩn chạy ngầm hàng loạt nhiều ních TikTok song song (1 Profile = 1 Ních riêng) để đăng công khai ngay lập tức!"
            @click="startBulkDirectPostNowFlow"
          >
            🚀 Đăng Ngầm Hàng Loạt Ngay
          </button>
          <button
            type="button"
            class="btn btn-sm"
            :class="isDaemonRunning ? 'btn-warn' : 'btn-soft'"
            style="font-weight: 800"
            title="Treo Tool tự đợi đúng khung giờ đã cài rồi mở Chrome ẩn đăng thẳng công khai"
            @click="toggleTikTokDaemonRun"
          >
            {{ daemonBtnLabel }}
          </button>
          <button
            type="button"
            class="btn btn-sm"
            :class="isPaused ? 'btn-primary' : 'btn-warn'"
            style="font-weight: 800"
            title="Tạm dừng hoặc Tiếp tục tiến trình đăng ngầm TikTok"
            @click="triggerTogglePauseExecution"
          >
            {{ isPaused ? "▶️ Tiếp Tục Chạy" : "⏸ Tạm Dừng" }}
          </button>
          <button
            type="button"
            class="btn btn-danger btn-sm"
            style="font-weight: 800"
            :disabled="!canCancelExecution"
            title="Huỷ ngay lập tức tiến trình đang tải lên & dừng chạy (Giữ nguyên file video)"
            @click="triggerCancelExecution([])"
          >
            ⏹ Huỷ Chạy
          </button>
          <button
            type="button"
            class="btn btn-soft btn-sm"
            style="font-weight: 800"
            title="Cập nhật chỉ số Follower, Tim, Video trên kênh & kết quả bài đã đăng theo thời gian thực"
            @click="triggerRefreshChannelStats(null)"
          >
            🔄 Cập Nhật Số Liệu
          </button>
        </div>
      </div>
    </div>

    <!-- REAL-TIME KPI SUMMARY STRIP (6 CARDS) -->
    <div class="tt-kpi-strip">
      <div class="tt-kpi-card">
        <div class="tt-kpi-head">👥 DÀN KÊNH ĐỘC LẬP (1 PROFILE/NÍCH)</div>
        <div class="tt-kpi-val">{{ kpi.totalAcc }} <small>kênh</small></div>
        <div class="tt-kpi-sub">
          🟢 {{ kpi.liveAcc }} LIVE · 🌐 {{ kpi.chromeAcc }} Chrome · 🔑 {{ kpi.tokAcc }} Token
        </div>
      </div>
      <div class="tt-kpi-card">
        <div class="tt-kpi-head">⚡ TIẾN TRÌNH ĐĂNG NGẦM</div>
        <div class="tt-kpi-val" style="color: #0284c7">{{ kpi.activeUp }} <small>đang chạy</small></div>
        <div class="tt-kpi-sub">{{ kpi.nextCountdownText }}</div>
      </div>
      <div class="tt-kpi-card">
        <div class="tt-kpi-head">✅ BÀI ĐÃ ĐĂNG NGẦM &amp; TỈ LỆ</div>
        <div class="tt-kpi-val" style="color: #10b981">{{ kpi.totalDone }} <small>bài hoàn tất</small></div>
        <div class="tt-kpi-sub">
          Hôm nay: <strong>{{ kpi.postedToday }}</strong> · Thành công: <strong>{{ kpi.ratePct }}%</strong>
        </div>
      </div>
      <div class="tt-kpi-card">
        <div class="tt-kpi-head">⏳ HÀNG CHỜ ĐĂNG NGẦM</div>
        <div class="tt-kpi-val" style="color: #d97706">{{ kpi.pendingQ }} <small>chờ đăng</small></div>
        <div class="tt-kpi-sub">
          Đã hoàn tất: <strong>{{ kpi.totalDone }}</strong> · Lỗi:
          <strong style="color: var(--danger)">{{ kpi.failedCnt }}</strong>
        </div>
      </div>
      <div class="tt-kpi-card">
        <div class="tt-kpi-head">📈 TỔNG FOLLOWER &amp; VIDEO KÊNH</div>
        <div class="tt-kpi-val">{{ fmtCompactNum(fleetStats.totalFollowers) }} <small>followers</small></div>
        <div class="tt-kpi-sub">
          Tổng video trên dàn kênh: <strong>{{ fmtCompactNum(fleetStats.totalChannelVideos) }}</strong>
        </div>
      </div>
      <div class="tt-kpi-card">
        <div class="tt-kpi-head">❤️ TỔNG TIM &amp; VIEW CẬP NHẬT</div>
        <div class="tt-kpi-val" style="color: #e11d48">
          {{ fmtCompactNum(fleetStats.totalHearts) }} <small>lượt thích</small>
        </div>
        <div class="tt-kpi-sub">
          Lượt xem mới nhất: <strong>{{ fmtCompactNum(fleetStats.totalViews) }}</strong>
        </div>
      </div>
    </div>

    <!-- QUICK AUTO-FOLDER BAR -->
    <div class="card tt-auto-folder-bar">
      <div class="tt-auto-folder-bar-left">
        <span class="badge badge-ok" style="font-weight: 900">📂 THƯ MỤC LẤY VIDEO ĐĂNG NGẦM</span>
        <select
          v-model="configForm.defaultVideoSource"
          class="select-compact"
          style="min-width: 280px; width: auto; flex: 1; font-weight: 800"
          title="Chọn thư mục chứa Video (Mỗi ních có thể chọn thư mục riêng ở bảng dưới; nếu dùng chung thư mục, mỗi video chỉ giao cho 1 ních duy nhất không trùng lặp)"
          @change="applyAutoFolderSelectionAndDailyRun(configForm.defaultVideoSource)"
        >
          <option v-if="videoSources.length === 0" value="tool_output_all">
            📂 Tất cả file Video ở Thư Mục Tool Đã Chạy
          </option>
          <option v-for="s in videoSources" :key="s.id" :value="s.id">
            {{ s.label }}
          </option>
        </select>
        <button
          type="button"
          class="btn btn-soft btn-sm"
          style="font-weight: 800"
          title="Chọn một thư mục chứa file Video bất kỳ trên máy tính để đăng ngầm hàng loạt"
          @click="chooseCustomFolderAndAutoApply"
        >
          📁 Chọn Folder Máy
        </button>
        <button
          type="button"
          class="btn btn-soft btn-sm"
          style="font-weight: 700"
          title="Mở xem Thư Mục Lưu Video Tool Đã Chạy trên máy tính"
          @click="openToolMediaFolder"
        >
          📂 Mở Thư Mục Video
        </button>
      </div>
      <div class="tt-auto-folder-bar-right">
        <label
          class="tt-auto-delete-toggle"
          title="Khi tích: Mỗi khi đăng xong 1 video lên TikTok, Tool sẽ tự động xóa file Video đã đăng đó khỏi thư mục để không bao giờ đăng lại!"
        >
          <input
            type="checkbox"
            :checked="configForm.autoDeletePostedVideo"
            @change="syncAutoDeleteToggle(($event.target as HTMLInputElement).checked)"
          />
          <span style="font-weight: 800; color: #ef4444">🗑 Tự xóa video đã đăng</span>
        </label>
        <span
          class="tt-stat-pill"
          title="Bấm sang mục 2 để chỉnh số lượng video đăng ngầm mỗi đợt hoặc khung giờ treo Tool"
        >
          🔒 <strong>1 Profile = 1 Ních</strong> · Ngầm: <strong>{{ autoDailyVpaLabel }}</strong>
          ({{ configForm.maxConcurrency }} luồng)
        </span>
        <button
          type="button"
          class="btn btn-primary btn-sm btn-glow-run"
          style="font-weight: 900"
          title="Mở Chrome ẩn đăng ngầm hàng loạt ngay lập tức cho các ních TikTok (Chỉ chạy khi bạn bấm nút)"
          @click="startBulkDirectPostNowFlow"
        >
          🚀 Đăng Ngầm Ngay
        </button>
        <button
          type="button"
          class="btn btn-sm"
          :class="isDaemonRunning ? 'btn-warn' : 'btn-soft'"
          style="font-weight: 800"
          title="Treo Tool tự đợi tới khung giờ đã chọn rồi mở Chrome ẩn đăng thẳng công khai"
          @click="toggleTikTokDaemonRun"
        >
          {{ daemonBtnLabel }}
        </button>
      </div>
    </div>

    <!-- 3 WORKSPACE SUB-TABS -->
    <div class="tt-subtabs-bar">
      <button
        type="button"
        class="tt-subtab-btn"
        :class="{ active: activeSubTab === 'accounts' }"
        @click="switchSubTab('accounts')"
      >
        👥 1. Quản Lý Ních Độc Lập (🔒 1 Profile = 1 Ních) &amp; Theo Dõi Kênh
      </button>
      <button
        type="button"
        class="tt-subtab-btn"
        :class="{ active: activeSubTab === 'scheduler' }"
        @click="switchSubTab('scheduler')"
      >
        🚀 2. Đăng Ngầm Hàng Loạt Theo Thư Mục &amp; Treo Tool Canh Giờ Đăng Thẳng
      </button>
      <button
        type="button"
        class="tt-subtab-btn"
        :class="{ active: activeSubTab === 'realtime' }"
        @click="switchSubTab('realtime')"
      >
        📡 3. Báo Cáo Kết Quả Đăng Ngầm Thời Gian Thực
        <span class="tt-subtab-live-badge">
          {{ kpi.activeUp > 0 ? `⚡ ${kpi.activeUp} ĐANG ĐĂNG NGẦM` : "LIVE" }}
        </span>
      </button>
    </div>

    <!-- ==================== SUB-TAB 1: QUẢN LÝ NÍCH & THEO DÕI KÊNH ==================== -->
    <div v-show="activeSubTab === 'accounts'" class="tt-tab-pane">
      <div class="tt-login-methods-grid">
        <!-- DIRECT CHROME LOGIN QUICK CARD -->
        <div class="card tt-auth-card tt-chrome-auth-card">
          <div class="card-title" style="justify-content: space-between; flex-wrap: wrap; gap: 6px">
            <span>🌐 Mở Chrome Đăng Nhập Ních TikTok Trực Tiếp</span>
            <span class="badge badge-ok">Tự động lưu phiên LIVE &amp; nhận @id_kenh</span>
          </div>
          <p style="font-size: 11.8px; color: var(--text-muted); margin: 0; line-height: 1.45">
            Mở cửa sổ trình duyệt Chrome riêng biệt cho từng kênh TikTok (hỗ trợ gắn Proxy riêng). Ngay khi bạn đăng nhập trên Chrome xong, Tool tự lưu phiên LIVE vĩnh viễn, đồng bộ chỉ số kênh và tự xếp lịch đăng hằng ngày theo thư mục đã chọn!
          </p>
          <div class="form-row">
            <div>
              <label class="field-label">Tên gợi nhớ kênh (Không bắt buộc)</label>
              <input
                v-model="chromeLoginForm.name"
                type="text"
                placeholder="VD: Kênh Gia Dụng #01 (Để trống tự lấy theo TikTok)"
              />
            </div>
            <div>
              <label class="field-label">Proxy gắn riêng cho ních (Không bắt buộc)</label>
              <input
                v-model="chromeLoginForm.proxy"
                type="text"
                placeholder="ip:port:user:pass hoặc socks5://..."
              />
            </div>
          </div>
          <div style="display: flex; gap: 8px; flex-wrap: wrap; align-items: center; margin-top: auto">
            <select
              v-model.number="chromeLoginForm.count"
              style="width: 170px; font-weight: 800"
              title="Chọn số cửa sổ Chrome riêng muốn mở cùng lúc để đăng nhập nhiều kênh"
            >
              <option :value="1">🌐 Mở 1 Chrome mới</option>
              <option :value="2">🌐 Mở 2 Chrome mới</option>
              <option :value="3">🌐 Mở 3 Chrome mới</option>
              <option :value="5">🌐 Mở 5 Chrome mới</option>
            </select>
            <button
              type="button"
              class="btn btn-primary"
              style="flex: 1; font-weight: 800"
              :disabled="openingChrome"
              @click="openChromeLoginForNewAccounts"
            >
              {{ openingChrome ? "⏳ Đang mở Chrome..." : "🌐 + Mở Chrome Đăng Nhập TikTok Ngay" }}
            </button>
          </div>
        </div>

        <!-- TOKEN LOGIN QUICK CARD -->
        <div class="card tt-auth-card tt-token-auth-card">
          <div class="card-title" style="justify-content: space-between; flex-wrap: wrap; gap: 6px">
            <span>🔑 Đăng Nhập Ních Bằng Token (1 Ních Hoặc Hàng Loạt)</span>
            <span class="badge badge-info">Hỗ trợ mọi định dạng Token</span>
          </div>
          <textarea
            v-model="bulkAccountsText"
            rows="3"
            spellcheck="false"
            class="mono"
            style="font-size: 11.5px"
            placeholder="Dán 1 hoặc nhiều dòng Token TikTok (Mỗi dòng = 1 ních):&#10;eb94a1c2d3e4f5061728394a5b6c7d8e&#10;@shop_giadung_01 | eb94a1c2d3e4f5061728394a5b6c7d8e | ip:port:user:pass&#10;@review_mypham_02 | sessionid=...; sid_tt=..."
          ></textarea>
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: wrap">
            <div style="display: inline-flex; gap: 6px; flex-wrap: wrap">
              <button
                type="button"
                class="btn btn-primary btn-sm"
                style="font-weight: 800"
                :disabled="importingTokens"
                @click="importBulkTokenAccounts"
              >
                {{ importingTokens ? "⏳ Đang đồng bộ..." : "🔑 Đăng Nhập Token & Đồng Bộ Kênh" }}
              </button>
              <button type="button" class="btn btn-soft btn-sm" @click="pasteBulkAccountsText">
                📋 Dán Token
              </button>
            </div>
            <span style="font-size: 11px; color: var(--text-muted)">Tự động kiểm tra LIVE &amp; lấy số liệu kênh</span>
          </div>
        </div>
      </div>

      <!-- CHANNEL MANAGEMENT & POSTED ACCOUNT TRACKING TABLE -->
      <div class="card" style="display: flex; flex-direction: column; gap: 10px">
        <div class="card-title" style="justify-content: space-between; flex-wrap: wrap; gap: 8px">
          <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap">
            <span>📊 Quản Lý Dàn Ních &amp; Xem Theo Dõi Cập Nhật Của Ních Đã Đăng</span>
            <div class="tt-filter-pills">
              <button
                type="button"
                class="tt-pill-btn"
                :class="{ active: accFilter === 'all' }"
                @click="accFilter = 'all'"
              >
                Tất cả
              </button>
              <button
                type="button"
                class="tt-pill-btn"
                :class="{ active: accFilter === 'live' }"
                @click="accFilter = 'live'"
              >
                🟢 Đang LIVE
              </button>
              <button
                type="button"
                class="tt-pill-btn"
                :class="{ active: accFilter === 'posted' }"
                @click="accFilter = 'posted'"
              >
                ✅ Ních đã đăng bài
              </button>
              <button
                type="button"
                class="tt-pill-btn"
                :class="{ active: accFilter === 'need_login' }"
                @click="accFilter = 'need_login'"
              >
                ⚠ Cần đăng nhập
              </button>
            </div>
          </div>
          <div style="display: inline-flex; gap: 6px; flex-wrap: wrap; align-items: center">
            <input
              v-model="accSearchQuery"
              type="text"
              class="input-compact"
              style="width: 190px; height: 28px; font-size: 11.5px"
              placeholder="🔍 Tìm @handle, tên kênh..."
            />
            <button
              type="button"
              class="btn btn-primary btn-sm"
              style="font-weight: 800"
              title="Cập nhật Follower, Tim, Tổng Video và lượt xem mới nhất của toàn bộ ních đã đăng"
              @click="triggerRefreshChannelStats(null)"
            >
              🔄 Cập Nhật Theo Dõi Kênh
            </button>
            <button
              type="button"
              class="btn btn-soft btn-sm"
              title="Kiểm tra nhanh phiên Chrome / Token còn hiệu lực hay không"
              @click="checkAllAccountsLive"
            >
              🔍 Check LIVE
            </button>
            <button type="button" class="btn btn-danger btn-sm" @click="deleteSelectedAccounts">
              🗑 Xóa kênh chọn
            </button>
          </div>
        </div>

        <div class="table-wrap" style="max-height: 430px; overflow-y: auto">
          <table>
            <thead>
              <tr>
                <th style="width: 30px">
                  <input
                    type="checkbox"
                    :checked="allAccountsSelected"
                    @change="toggleSelectAllAccounts(($event.target as HTMLInputElement).checked)"
                  />
                </th>
                <th>KÊNH TIKTOK (@HANDLE)</th>
                <th>PHIÊN &amp; PROFILE ĐỘC LẬP</th>
                <th>CHỈ SỐ KÊNH CẬP NHẬT</th>
                <th>THEO DÕI BÀI ĐÃ ĐĂNG</th>
                <th>THƯ MỤC VIDEO RIÊNG</th>
                <th>QUẢN LÝ &amp; XEM KÊNH</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="filteredAccounts.length === 0">
                <td colspan="7" style="text-align: center; color: var(--text-muted); padding: 24px">
                  <template v-if="accounts.length === 0">
                    Chưa có ních TikTok nào — Hãy bấm <strong>[🌐 + Mở Chrome Đăng Nhập TikTok Ngay]</strong> hoặc dán
                    <strong>[🔑 Token]</strong> ở trên để thêm kênh!
                  </template>
                  <template v-else>Không có kênh nào khớp bộ lọc đang chọn.</template>
                </td>
              </tr>
              <tr v-for="acc in filteredAccounts" :key="acc.id">
                <td>
                  <input
                    type="checkbox"
                    :checked="selectedAccIds.includes(acc.id)"
                    @change="toggleAccSelection(acc.id, ($event.target as HTMLInputElement).checked)"
                  />
                </td>
                <td>
                  <div style="display: flex; align-items: center; gap: 8px">
                    <img
                      v-if="acc.avatarUrl && !brokenAvatars[acc.id]"
                      :src="acc.avatarUrl"
                      class="tt-acc-avatar"
                      alt=""
                      @error="brokenAvatars[acc.id] = true"
                    />
                    <span v-else class="tt-acc-avatar-fallback">{{ getAccountInitials(acc) }}</span>
                    <div>
                      <strong>{{ acc.name || acc.handle }}</strong>
                      <span v-if="acc.profileStats?.verified" title="Tích xanh TikTok" style="color: #0284c7"> ✔</span>
                      <br />
                      <span class="mono" style="font-size: 11px; color: var(--text-muted)">
                        {{ acc.handle }}{{ acc.proxy ? " · 🌐 Proxy" : "" }}
                      </span>
                    </div>
                  </div>
                </td>
                <td>
                  <div style="display: flex; gap: 4px; flex-wrap: wrap; align-items: center">
                    <span v-if="acc.status === 'live'" class="badge badge-ok">🟢 LIVE</span>
                    <span v-else class="badge badge-warn">⚠ Cần đăng nhập</span>
                    <span
                      class="badge badge-info"
                      style="font-weight: 800"
                      :title="`Profile Chrome riêng biệt khóa cứng cho duy nhất ních ${acc.handle}`"
                    >
                      {{ acc.isolatedProfileTag || `🔒 Profile Riêng #${acc.profileSlotIndex || 1}` }}
                    </span>
                    <span v-if="acc.authMethod === 'token'" class="badge badge-info">
                      🔑 Token{{ acc.tokenPreview ? ` (${acc.tokenPreview})` : "" }}
                    </span>
                    <span v-else class="badge badge-ok">🌐 Chrome</span>
                  </div>
                  <div
                    v-if="acc.lastWarning || acc.statusNote"
                    style="font-size: 10.3px; margin-top: 2px"
                    :style="{
                      color: acc.lastWarning ? '#d97706' : 'var(--text-muted)',
                      fontWeight: acc.lastWarning ? 700 : 400,
                    }"
                  >
                    {{ acc.lastWarning || acc.statusNote }}
                  </div>
                </td>
                <td>
                  <div style="font-size: 11.4px; font-weight: 700; line-height: 1.45">
                    👥 <strong>{{ fmtCompactNum(acc.profileStats?.followerCount) }}</strong> Flw &nbsp;·&nbsp; ❤️
                    <strong>{{ fmtCompactNum(acc.profileStats?.heartCount) }}</strong> Tim<br />
                    🎬 <strong>{{ fmtCompactNum(acc.profileStats?.videoCount) }}</strong> Video kênh &nbsp;·&nbsp; 👁
                    <strong>{{ fmtCompactNum(acc.profileStats?.totalRecentViews) }}</strong> View
                  </div>
                  <div style="font-size: 10.2px; color: var(--text-muted)">
                    {{ fmtTimeAgoOrClock(acc.lastSyncedAt) }}
                  </div>
                </td>
                <td>
                  <div style="font-size: 11.4px; line-height: 1.45">
                    Hôm nay: <strong style="color: #10b981">{{ acc.postedTodayCount || 0 }}</strong> · Tổng đăng:
                    <strong>{{ acc.completedPostCount || 0 }}</strong> · Chờ:
                    <strong style="color: #d97706">{{ acc.pendingScheduleCount || 0 }}</strong>
                  </div>
                  <div
                    v-if="acc.lastPostTitle"
                    style="
                      font-size: 10.4px;
                      color: var(--text-muted);
                      max-width: 205px;
                      white-space: nowrap;
                      overflow: hidden;
                      text-overflow: ellipsis;
                    "
                    :title="acc.lastPostTitle"
                  >
                    📌 Mới đăng: {{ acc.lastPostTitle }}
                  </div>
                  <div v-else style="font-size: 10.4px; color: var(--text-muted)">Chưa có bài đăng từ Tool</div>
                </td>
                <td>
                  <select
                    class="select-compact"
                    style="max-width: 175px; font-size: 11px"
                    :value="acc.videoSource || ''"
                    @change="updateAccountVideoSource(acc.id, ($event.target as HTMLSelectElement).value)"
                  >
                    <option value="">🔄 Theo thư mục chung</option>
                    <option v-for="s in videoSources" :key="s.id" :value="s.id">
                      {{ s.label.slice(0, 40) }}
                    </option>
                  </select>
                </td>
                <td>
                  <div style="display: flex; gap: 4px; flex-wrap: wrap">
                    <button
                      type="button"
                      class="btn btn-primary btn-sm"
                      title="Xem chi tiết theo dõi kênh, chỉ số & toàn bộ danh sách bài đã đăng"
                      @click="openChannelMonitorModal(acc.id)"
                    >
                      📊 Xem Kênh
                    </button>
                    <button
                      type="button"
                      class="btn btn-soft btn-sm"
                      title="Cập nhật Follower, Tim & bài đã đăng ngay"
                      @click="triggerRefreshChannelStats([acc.id])"
                    >
                      🔄
                    </button>
                    <button
                      type="button"
                      class="btn btn-soft btn-sm"
                      title="Mở Chrome riêng của kênh này để đăng nhập hoặc quản lý TikTok Studio"
                      @click="openExistingAccountBrowser(acc.id)"
                    >
                      🌐 Mở Chrome
                    </button>
                    <button
                      type="button"
                      class="btn btn-soft btn-sm"
                      title="Cập nhật mã Token mới cho kênh này"
                      @click="openTokenLoginModal({ accountId: acc.id, handle: acc.handle, proxy: acc.proxy || '' })"
                    >
                      🔑 Token
                    </button>
                    <button
                      type="button"
                      class="btn btn-danger btn-sm"
                      title="Xóa kênh này"
                      @click="deleteSingleAccount(acc.id)"
                    >
                      ✕
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- ==================== SUB-TAB 2: ĐĂNG NGẦM HÀNG LOẠT & LÊN LỊCH TÙY CHỈNH ==================== -->
    <div v-show="activeSubTab === 'scheduler'" class="tt-tab-pane">
      <!-- SCHEDULER MODE SWITCHER -->
      <div class="tt-sched-mode-switcher">
        <button
          type="button"
          class="tt-sched-mode-btn"
          :class="{ active: activeSchedMode === 'golden' }"
          @click="activeSchedMode = 'golden'"
        >
          🚀 Đăng Ngầm Hàng Loạt Theo Thư Mục &amp; Treo Tool Tự Đợi Đến Khung Giờ Đăng Thẳng (🔒 1 Profile = 1 Ních)
        </button>
        <button
          type="button"
          class="tt-sched-mode-btn"
          :class="{ active: activeSchedMode === 'custom' }"
          @click="activeSchedMode = 'custom'"
        >
          🎯 Chọn Lẻ Video Để Đăng Ngầm Ngay Hoặc Đặt Giờ Tool Tự Mở Đăng
        </button>
      </div>

      <!-- MODE A: CUSTOM VIDEO SELECTION & FLEXIBLE CUSTOM SCHEDULING -->
      <div v-show="activeSchedMode === 'custom'" class="tt-studio-two-col">
        <!-- LEFT: VISUAL MULTI-VIDEO PICKER -->
        <div class="card" style="display: flex; flex-direction: column; gap: 9px">
          <div class="card-title" style="justify-content: space-between; flex-wrap: wrap; gap: 6px">
            <span>🎬 Bước 1: Chọn Video Muốn Đăng (Xem Trước &amp; Tích Chọn Tùy Ý)</span>
            <span class="tt-stat-pill accent">
              Đã chọn: <strong>{{ customSelectedVideoPaths.length }}</strong> video
            </span>
          </div>

          <div style="display: flex; gap: 6px; flex-wrap: wrap; align-items: center">
            <select
              v-model="customVideoSource"
              style="flex: 1; min-width: 195px; width: auto; font-weight: 700"
              @change="onCustomVideoSourceChange"
            >
              <option v-if="videoSources.length === 0" value="tool_output_all">
                📂 Tất cả file Video ở Thư Mục Tool Đã Chạy
              </option>
              <option v-for="s in videoSources" :key="s.id" :value="s.id">
                {{ s.label }}
              </option>
            </select>
            <button
              type="button"
              class="btn btn-soft btn-sm"
              style="font-weight: 800"
              title="Chọn trực tiếp 1 hoặc nhiều file Video .MP4 / .MOV bất kỳ từ máy tính"
              @click="pickExternalVideoFiles"
            >
              💻 Chọn File MP4 Trên Máy
            </button>
            <button type="button" class="btn btn-sm" title="Làm mới danh sách video" @click="reloadVideoCatalogWithToast">
              🔄
            </button>
          </div>

          <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: wrap">
            <input
              v-model="customVideoSearch"
              type="text"
              class="input-compact"
              style="flex: 1; min-width: 160px; width: auto; height: 28px; font-size: 11.5px"
              placeholder="🔍 Tìm tên video / sản phẩm..."
            />
            <div style="display: inline-flex; gap: 4px; flex-wrap: wrap">
              <button type="button" class="btn btn-soft btn-sm" @click="pickAllVideos">☑ Chọn hết</button>
              <button
                type="button"
                class="btn btn-soft btn-sm"
                title="Chỉ chọn các video chưa từng đăng trên kênh đang chọn"
                @click="pickUnusedVideos"
              >
                ✨ Chưa đăng
              </button>
              <button type="button" class="btn btn-sm" @click="unpickAllVideos">☐ Bỏ chọn</button>
            </div>
          </div>

          <div class="tt-video-picker-grid">
            <div
              v-if="filteredCatalogVideos.length === 0"
              style="grid-column: 1 / -1; text-align: center; color: var(--text-muted); padding: 26px; font-size: 12px"
            >
              Chưa có video nào trong nguồn này — Bạn có thể tạo video ở mục <em>Sản xuất hàng loạt</em> hoặc bấm
              <strong>[💻 Chọn File MP4 Trên Máy]</strong> để chọn trực tiếp video bất kỳ!
            </div>
            <div
              v-for="v in filteredCatalogVideos"
              :key="v.fullPath"
              class="tt-vid-pick-card"
              :class="{ selected: getVideoPickOrder(v.fullPath) > 0 }"
              @click="togglePickVideo(v.fullPath)"
            >
              <span v-if="getVideoPickOrder(v.fullPath) > 0" class="tt-vid-pick-order">
                #{{ getVideoPickOrder(v.fullPath) }}
              </span>
              <input v-else type="checkbox" style="margin-top: 3px; pointer-events: none" :checked="false" />
              <div style="flex: 1; min-width: 0">
                <div
                  style="
                    font-size: 11.8px;
                    font-weight: 800;
                    color: var(--text);
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                  "
                  :title="v.title || v.filename"
                >
                  {{ v.isExternal ? "💻 " : "🎬 " }}{{ v.title || v.filename }}
                </div>
                <div
                  style="
                    font-size: 10.4px;
                    color: var(--text-muted);
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                  "
                >
                  {{ v.filename }}{{ v.size ? ` · ${(v.size / (1024 * 1024)).toFixed(1)} MB` : "" }}
                </div>
                <div style="margin-top: 3px; display: flex; align-items: center; gap: 5px; flex-wrap: wrap">
                  <span
                    v-if="(v.usedOnAccounts?.length || 0) > 0"
                    class="badge badge-warn"
                    style="font-size: 9.8px"
                  >
                    Đã lên lịch/đăng {{ v.usedOnAccounts?.length }} kênh
                  </span>
                  <span v-else class="badge badge-ok" style="font-size: 9.8px">✨ Mới (Chưa đăng)</span>
                </div>
              </div>
              <button
                v-if="v.previewUrl"
                type="button"
                class="btn btn-soft btn-sm"
                style="padding: 0 7px; height: 25px"
                title="Xem trước Video"
                @click.stop="openVideoPreview(v.previewUrl, v.title || v.filename)"
              >
                ▶
              </button>
            </div>
          </div>
        </div>

        <!-- RIGHT: TARGET CHANNELS + CUSTOM DATE/TIME/INTERVAL/CAPTION BUILDER -->
        <div class="card" style="display: flex; flex-direction: column; gap: 10px">
          <div class="card-title" style="justify-content: space-between; flex-wrap: wrap; gap: 6px">
            <span>⏰ Bước 2: Chọn Kênh &amp; Lên Lịch Đăng Tùy Chỉnh Theo Ý Muốn</span>
            <button type="button" class="btn btn-sm btn-soft" @click="selectAllTargetChannels">
              ☑ Chọn tất cả kênh
            </button>
          </div>

          <div>
            <label class="field-label">👥 Chọn Kênh TikTok Nhận Bài Đăng (Chọn 1 hoặc nhiều kênh)</label>
            <div class="tt-target-channels-box">
              <span v-if="accounts.length === 0" style="font-size: 11.8px; color: var(--text-muted)">
                Chưa có kênh TikTok nào — Hãy bấm [🌐 + Mở Chrome Đăng Nhập] hoặc [🔑 Nhập Token] để thêm kênh trước!
              </span>
              <label
                v-for="acc in accounts"
                :key="acc.id"
                class="tt-channel-chip"
                :class="{ selected: customTargetChannelIds.includes(acc.id) }"
              >
                <input
                  type="checkbox"
                  :checked="customTargetChannelIds.includes(acc.id)"
                  style="margin: 0"
                  @change="toggleCustomTargetChannel(acc.id, ($event.target as HTMLInputElement).checked)"
                />
                <span>
                  {{ acc.status === "live" ? "🟢" : "⚠️" }} {{ acc.name || acc.handle }}
                  <small style="opacity: 0.75">({{ acc.handle }})</small>
                </span>
              </label>
            </div>
          </div>

          <div class="form-row">
            <div>
              <label class="field-label">🎯 Kiểu Chạy Đăng Ngầm Tùy Chỉnh</label>
              <select v-model="customForm.scheduleMode" style="font-weight: 800">
                <option value="post_now">🚀 Mở Chrome Ẩn Đăng Ngầm Công Khai Ngay</option>
                <option value="interval_sequence">⏱️ Rải Đều Tự Động Cách Nhau Mỗi X Phút / Giờ</option>
                <option value="exact_datetime">📅 Treo Tool Đợi Đúng Ngày &amp; Giờ Rồi Tự Mở Đăng Thẳng</option>
                <option value="custom_daily_slots">🕒 Treo Tool Theo Các Khung Giờ Hằng Ngày Tùy Ý</option>
              </select>
            </div>
            <div>
              <label class="field-label">⚙️ Cơ Chế Đăng Ngầm (Đã Bỏ Nút Lên Lịch TikTok)</label>
              <select v-model="customForm.publishMode" style="font-weight: 700">
                <option value="rolling_auto_daemon">🔒 Chrome Ẩn Độc Lập (1 Profile = 1 Ních) Đăng Thẳng</option>
                <option value="immediate_post">⚡ Mở Chrome Ẩn Đăng Ngay Lập Tức</option>
              </select>
            </div>
          </div>

          <!-- DYNAMIC TIME INPUTS -->
          <div v-if="customForm.scheduleMode !== 'post_now'" class="tt-custom-time-panel">
            <div class="form-row">
              <div>
                <label class="field-label">📅 Ngày bắt đầu đăng</label>
                <input v-model="customForm.date" type="date" style="font-weight: 800" />
              </div>
              <div v-if="customForm.scheduleMode !== 'custom_daily_slots'">
                <label class="field-label">⏰ Giờ đăng mong muốn</label>
                <input v-model="customForm.time" type="time" style="font-weight: 800" />
              </div>
              <div v-if="customForm.scheduleMode !== 'custom_daily_slots'" style="grid-column: 1 / -1">
                <label class="field-label">⏱️ Khoảng cách khi chọn nhiều video</label>
                <select v-model.number="customForm.intervalMinutes" style="font-weight: 700">
                  <option :value="15">Cách nhau 15 phút / bài</option>
                  <option :value="30">Cách nhau 30 phút / bài</option>
                  <option :value="60">Cách nhau 1 giờ (60 phút)</option>
                  <option :value="120">Cách nhau 2 giờ (120 phút)</option>
                  <option :value="180">Cách nhau 3 giờ (180 phút)</option>
                  <option :value="240">Cách nhau 4 giờ (240 phút)</option>
                  <option :value="360">Cách nhau 6 giờ (360 phút)</option>
                  <option :value="1440">Mỗi ngày 1 bài cùng giờ</option>
                </select>
              </div>
            </div>

            <div v-if="customForm.scheduleMode === 'custom_daily_slots'" style="margin-top: 8px">
              <label class="field-label">
                🕒 Nhập các khung giờ đăng trong ngày tùy ý (Ngăn cách bằng dấu phẩy — bao nhiêu khung giờ cũng được)
              </label>
              <input
                v-model="customForm.dailySlots"
                type="text"
                class="mono"
                style="font-weight: 800"
                placeholder="VD: 07:30, 11:30, 16:00, 19:30, 21:45"
              />
            </div>
          </div>

          <div>
            <label class="field-label">
              ✍️ Nội Dung Caption Bài Đăng ({title} = Tự điền tên Video, {index} = Số thứ tự)
            </label>
            <textarea
              v-model="customForm.caption"
              rows="2"
              placeholder="{title}"
              style="font-size: 12px"
            ></textarea>
          </div>

          <div>
            <div
              style="
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 6px;
                flex-wrap: wrap;
                margin-bottom: 4px;
              "
            >
              <label class="field-label" style="margin-bottom: 0">🏷️ Hashtag Đi Kèm (Bấm chèn nhanh)</label>
              <div style="display: inline-flex; gap: 4px; flex-wrap: wrap">
                <button
                  v-for="tag in quickHashtags"
                  :key="tag"
                  type="button"
                  class="tt-quick-chip"
                  @click="appendQuickHashtag(tag)"
                >
                  {{ tag }}
                </button>
              </div>
            </div>
            <input v-model="customForm.hashtags" type="text" @input="customHashtagsTouched = true" />
          </div>

          <label style="display: inline-flex; align-items: center; gap: 6px; font-size: 11.8px; font-weight: 700; cursor: pointer">
            <input v-model="customForm.skipAlreadyUsed" type="checkbox" />
            <span>Bỏ qua nếu video này đã từng đăng trên kênh đó (Chống đăng trùng)</span>
          </label>

          <div style="display: flex; gap: 8px; flex-wrap: wrap; margin-top: auto">
            <button
              type="button"
              class="btn btn-soft"
              style="font-weight: 800"
              @click="submitCustomSchedule({ runImmediately: false, forcePostNow: false })"
            >
              📋 Thêm Vào Hàng Chờ
            </button>
            <button
              type="button"
              class="btn btn-soft"
              style="font-weight: 800"
              title="Treo Tool tự đợi đúng giờ đã chọn rồi mở Chrome ẩn đăng thẳng công khai"
              @click="submitCustomSchedule({ runImmediately: true, forcePostNow: false })"
            >
              ⏰ Treo Tool Đợi Giờ Đăng
            </button>
            <button
              type="button"
              class="btn btn-primary btn-glow-run"
              style="flex: 1; font-weight: 900"
              title="Mở Chrome ẩn riêng từng ních đăng công khai ngay lập tức các video đã chọn"
              @click="submitCustomSchedule({ runImmediately: true, forcePostNow: true })"
            >
              🚀 Đăng Ngầm Hàng Loạt Ngay
            </button>
          </div>
        </div>
      </div>

      <!-- MODE B: DIRECT HEADLESS BULK POSTER & TOOL EXACT-HOUR AUTO WAITER -->
      <div v-show="activeSchedMode === 'golden'" class="card" style="display: flex; flex-direction: column; gap: 10px">
        <div class="card-title" style="justify-content: space-between; flex-wrap: wrap; gap: 6px">
          <span>🚀 Setup Đăng Ngầm Hàng Loạt Nhiều Ních TikTok (🔒 Khóa Cứng 1 Profile = 1 Ních · Không Lẫn Lộn)</span>
          <div style="display: inline-flex; gap: 6px; flex-wrap: wrap">
            <button type="button" class="btn btn-soft btn-sm" style="font-weight: 800" @click="saveGoldenConfig">
              💾 Lưu Cấu Hình
            </button>
            <button
              type="button"
              class="btn btn-soft btn-sm"
              style="font-weight: 800"
              title="Lấy file Video từ thư mục xếp sẵn vào hàng chờ theo khung giờ vàng (Chưa tự chạy cho tới khi bấm Chạy)"
              @click="triggerGenerateGoldenSchedule"
            >
              📅 Xếp Hàng Chờ Giờ Vàng
            </button>
            <button
              type="button"
              class="btn btn-soft btn-sm"
              style="font-weight: 800"
              title="Treo Tool tự đợi đúng tới khung giờ vàng rồi mở Chrome ẩn đăng thẳng công khai"
              @click="startBulkMultiVideoScheduleNow"
            >
              ⏰ Bật Treo Tool Canh Giờ Đăng
            </button>
            <button
              type="button"
              class="btn btn-primary btn-sm btn-glow-run"
              style="font-weight: 900"
              title="Mở Chrome ẩn chạy ngầm hàng loạt nhiều ních song song (1 Profile = 1 Ních) để đăng thẳng công khai ngay lập tức!"
              @click="startBulkDirectPostNowFlow"
            >
              🚀 Chạy Đăng Ngầm Hàng Loạt Ngay
            </button>
          </div>
        </div>

        <div class="tt-studio-two-col">
          <div style="display: flex; flex-direction: column; gap: 9px">
            <div>
              <label class="field-label">
                📂 Chọn Thư Mục File Video Để Đăng Ngầm (Mỗi ních tự lấy file riêng — Không đăng trùng 1 file lên 2 ních)
              </label>
              <div style="display: flex; gap: 6px; flex-wrap: wrap">
                <select
                  v-model="configForm.defaultVideoSource"
                  style="flex: 1; min-width: 220px; width: auto; font-weight: 700"
                  @change="applyAutoFolderSelectionAndDailyRun(configForm.defaultVideoSource)"
                >
                  <option v-if="videoSources.length === 0" value="tool_output_all">
                    📂 Tất cả file Video ở Thư Mục Tool Đã Chạy
                  </option>
                  <option v-for="s in videoSources" :key="s.id" :value="s.id">
                    {{ s.label }}
                  </option>
                </select>
                <button
                  type="button"
                  class="btn btn-soft btn-sm"
                  style="font-weight: 700"
                  title="Chọn một thư mục chứa video MP4 bất kỳ trên máy tính"
                  @click="chooseCustomFolderAndAutoApply"
                >
                  📁 Chọn Folder Máy
                </button>
                <button
                  type="button"
                  class="btn btn-sm"
                  title="Cập nhật danh sách thư mục đợt chạy mới nhất"
                  @click="refreshSourcesWithToast"
                >
                  🔄
                </button>
              </div>
            </div>

            <div>
              <label class="field-label">
                ⏰ Khung Giờ Vàng Khi Dùng Chế Độ Treo Tool Tự Đợi Tới Giờ Mở Đăng Thẳng
              </label>
              <select v-model="configForm.goldenPreset" style="font-weight: 700" @change="onGoldenPresetChange">
                <option value="viral_standard">🔥 Chuẩn Xu Hướng TikTok (07:30 · 11:45 · 18:15 · 20:45)</option>
                <option value="tiktok_shop_aff">🛒 Affiliate / Giỏ Hàng Chốt Đơn (08:00 · 12:00 · 19:30 · 21:30)</option>
                <option value="entertainment_film">🎬 Phim Ngắn / Giải Trí Đêm (07:00 · 12:15 · 18:30 · 21:45)</option>
                <option value="custom">⚙️ Tùy chỉnh 4 khung giờ vàng riêng</option>
              </select>
            </div>

            <div class="tt-golden-slots-grid">
              <div class="tt-slot-box">
                <span>🌅 Giờ Vàng 1 (Sáng)</span>
                <input v-model="configForm.goldenHours[0]" type="time" />
              </div>
              <div class="tt-slot-box">
                <span>☀️ Giờ Vàng 2 (Trưa)</span>
                <input v-model="configForm.goldenHours[1]" type="time" />
              </div>
              <div class="tt-slot-box">
                <span>🌇 Giờ Vàng 3 (Chiều)</span>
                <input v-model="configForm.goldenHours[2]" type="time" />
              </div>
              <div class="tt-slot-box">
                <span>🌙 Giờ Vàng 4 (Prime Đêm)</span>
                <input v-model="configForm.goldenHours[3]" type="time" />
              </div>
            </div>
          </div>

          <div style="display: flex; flex-direction: column; gap: 9px">
            <!-- ROW 1: BULK DIRECT POSTING CONTROLS -->
            <div class="form-row" style="grid-template-columns: repeat(auto-fit, minmax(150px, 1fr))">
              <div>
                <label class="field-label">🚀 Số video đăng / mỗi ních</label>
                <select v-model.number="configForm.bulkVideosPerAccount" style="font-weight: 800">
                  <option :value="1">⚡ 1 video / mỗi ních</option>
                  <option :value="2">2 video / mỗi ních</option>
                  <option :value="3">3 video / mỗi ních</option>
                  <option :value="4">🔥 4 video / mỗi ních</option>
                  <option :value="5">5 video / mỗi ních</option>
                  <option :value="10">10 video / mỗi ních</option>
                  <option :value="0">🚀 Đăng hết video trong thư mục</option>
                </select>
              </div>
              <div>
                <label class="field-label">⏱️ Giãn cách cùng 1 ních</label>
                <select v-model.number="configForm.postIntervalMinutes" style="font-weight: 700">
                  <option :value="0">⚡ Đăng liên tiếp ngay</option>
                  <option :value="2">Cách nhau 2 phút / bài</option>
                  <option :value="5">Cách nhau 5 phút / bài</option>
                  <option :value="10">Cách nhau 10 phút / bài</option>
                  <option :value="15">Cách nhau 15 phút / bài</option>
                  <option :value="30">Cách nhau 30 phút / bài</option>
                  <option :value="60">Cách nhau 60 phút / bài</option>
                </select>
              </div>
              <div>
                <label class="field-label">🔒 Số Ních chạy ngầm song song</label>
                <select v-model.number="configForm.maxConcurrency" style="font-weight: 800">
                  <option :value="1">1 ních / lượt (Máy yếu)</option>
                  <option :value="2">2 ních song song</option>
                  <option :value="3">🔥 3 ních song song (Chuẩn)</option>
                  <option :value="4">4 ních song song</option>
                  <option :value="6">6 ních song song (Máy khỏe)</option>
                </select>
              </div>
            </div>

            <!-- ROW 2: TOOL GOLDEN-HOUR AUTO-WAIT CONTROLS -->
            <div class="form-row" style="grid-template-columns: repeat(auto-fit, minmax(145px, 1fr))">
              <div>
                <label class="field-label">Số video / ngày (Treo giờ vàng)</label>
                <select v-model.number="configForm.videosPerDay">
                  <option :value="1">1 video / ngày</option>
                  <option :value="2">2 video / ngày</option>
                  <option :value="3">3 video / ngày</option>
                  <option :value="4">🔥 4 video / ngày (4 Giờ Vàng)</option>
                  <option :value="6">6 video / ngày</option>
                  <option :value="8">8 video / ngày</option>
                </select>
              </div>
              <div>
                <label class="field-label">Số ngày xếp chờ trước</label>
                <select v-model.number="configForm.daysAhead">
                  <option :value="1">1 ngày (Hôm nay)</option>
                  <option :value="3">3 ngày tới</option>
                  <option :value="5">5 ngày tới</option>
                  <option :value="7">7 ngày tới</option>
                  <option :value="10">10 ngày tới</option>
                  <option :value="30">30 ngày (Cả thư mục)</option>
                </select>
              </div>
              <div>
                <label class="field-label">Giới hạn bài mỗi đợt quét</label>
                <select v-model.number="configForm.bulkScheduleLimit" style="font-weight: 700">
                  <option :value="0">🚀 Toàn bộ bài tới giờ</option>
                  <option :value="40">40 video / đợt</option>
                  <option :value="20">20 video / đợt</option>
                  <option :value="12">12 video / đợt</option>
                  <option :value="4">4 video / đợt</option>
                </select>
              </div>
            </div>

            <div class="form-row">
              <div>
                <label class="field-label">Mẫu Caption ({title} = Tên Video / Sản phẩm)</label>
                <input v-model="configForm.captionTemplate" type="text" placeholder="{title}" />
              </div>
              <div>
                <label class="field-label">Hashtag Xu Hướng Mặc Định</label>
                <input v-model="configForm.defaultHashtags" type="text" />
              </div>
            </div>

            <div
              style="
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 10px;
                flex-wrap: wrap;
                font-size: 12px;
                margin-top: auto;
              "
            >
              <label style="display: inline-flex; align-items: center; gap: 6px; cursor: pointer; font-weight: 800; color: #ef4444">
                <input
                  type="checkbox"
                  :checked="configForm.autoDeletePostedVideo"
                  @change="syncAutoDeleteToggle(($event.target as HTMLInputElement).checked)"
                />
                <span>🗑 Tự động xóa file Video khỏi thư mục sau khi đã đăng</span>
              </label>
              <label style="display: inline-flex; align-items: center; gap: 6px; cursor: pointer; font-weight: 700">
                <input v-model="configForm.autoRefillDaily" type="checkbox" />
                <span>⚡ Tự lấy thêm file video mới khi treo Tool hằng ngày</span>
              </label>
              <label
                style="display: inline-flex; align-items: center; gap: 6px; cursor: pointer; font-weight: 700"
                title="Mặc định bỏ tích = Chạy Chrome ẩn hoàn toàn dưới nền; Tích vào nếu bạn muốn mở hiện cửa sổ Chrome để quan sát trực tiếp"
              >
                <input v-model="configForm.showChromeOnUpload" type="checkbox" />
                <span>👁 Hiện Chrome khi đăng (Bỏ tích = Chạy ngầm ẩn 100%)</span>
              </label>
            </div>
          </div>
        </div>
      </div>

      <!-- EDITABLE DIRECT-POST QUEUE TABLE -->
      <div class="card" style="display: flex; flex-direction: column; gap: 10px">
        <div class="card-title" style="justify-content: space-between; flex-wrap: wrap; gap: 8px">
          <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap">
            <span>📋 Danh Sách Hàng Chờ Đăng Ngầm (🔒 Mỗi Kênh 1 Profile Chrome Riêng · Không Lẫn Lộn)</span>
            <div class="tt-filter-pills">
              <button
                type="button"
                class="tt-pill-btn"
                :class="{ active: schedFilter === 'all' }"
                @click="schedFilter = 'all'"
              >
                Tất cả
              </button>
              <button
                type="button"
                class="tt-pill-btn"
                :class="{ active: schedFilter === 'pending' }"
                @click="schedFilter = 'pending'"
              >
                ⏳ Chờ đăng
              </button>
              <button
                type="button"
                class="tt-pill-btn"
                :class="{ active: schedFilter === 'running' }"
                @click="schedFilter = 'running'"
              >
                📤 Đang đăng ngầm
              </button>
              <button
                type="button"
                class="tt-pill-btn"
                :class="{ active: schedFilter === 'done' }"
                @click="schedFilter = 'done'"
              >
                ✅ Đã đăng xong
              </button>
              <button
                type="button"
                class="tt-pill-btn"
                :class="{ active: schedFilter === 'error' }"
                @click="schedFilter = 'error'"
              >
                ❌ Báo lỗi
              </button>
            </div>
          </div>
          <div style="display: inline-flex; gap: 6px; flex-wrap: wrap">
            <button
              type="button"
              class="btn btn-primary btn-sm btn-glow-run"
              style="font-weight: 900"
              title="Mở Chrome ẩn riêng từng ních đăng công khai ngay lập tức các dòng đang chọn (hoặc toàn bộ hàng chờ)"
              @click="triggerRunSchedule(selectedSchedIds.length > 0 ? [...selectedSchedIds] : [], true)"
            >
              🚀 Đăng Ngầm Dòng Chọn Ngay
            </button>
            <button
              type="button"
              class="btn btn-soft btn-sm"
              style="font-weight: 800"
              title="Chỉ đăng những dòng đã tới giờ; dòng chưa tới giờ Tool tiếp tục giữ chờ đến đúng giờ"
              @click="triggerRunSchedule(selectedSchedIds.length > 0 ? [...selectedSchedIds] : [], false)"
            >
              ⏰ Kiểm Tra &amp; Đăng Bài Tới Giờ
            </button>
            <button
              type="button"
              class="btn btn-sm"
              :class="isPaused ? 'btn-primary' : 'btn-warn'"
              style="font-weight: 800"
              title="Tạm dừng hoặc Tiếp tục chạy hàng đợi đăng ngầm"
              @click="triggerTogglePauseExecution"
            >
              {{ isPaused ? "▶️ Tiếp Tục Chạy" : "⏸ Tạm Dừng" }}
            </button>
            <button
              type="button"
              class="btn btn-danger btn-sm"
              style="font-weight: 800"
              :disabled="!canCancelExecution"
              title="Huỷ ngay bài đang tải lên & dừng chạy (Giữ nguyên file video)"
              @click="triggerCancelExecution([])"
            >
              ⏹ Huỷ Chạy
            </button>
            <button type="button" class="btn btn-sm" @click="clearCompletedSchedules">🧹 Dọn mục đã xong</button>
            <button type="button" class="btn btn-danger btn-sm" @click="deleteSelectedSchedules">
              🗑 Xóa dòng chọn
            </button>
          </div>
        </div>

        <div class="table-wrap" style="max-height: 390px; overflow-y: auto">
          <table>
            <thead>
              <tr>
                <th style="width: 32px">
                  <input
                    type="checkbox"
                    :checked="allSchedulesSelected"
                    @change="toggleSelectAllSchedules(($event.target as HTMLInputElement).checked)"
                  />
                </th>
                <th style="width: 44px">#</th>
                <th>KÊNH TIKTOK &amp; PROFILE</th>
                <th>THỜI ĐIỂM ĐĂNG NGẦM</th>
                <th>VIDEO ĐÃ CHỌN</th>
                <th>CAPTION &amp; HASHTAG</th>
                <th>TRẠNG THÁI THỰC TẾ</th>
                <th style="width: 145px">TÙY CHỈNH / CHẠY</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="filteredSchedules.length === 0">
                <td colspan="8" style="text-align: center; color: var(--text-muted); padding: 24px">
                  <template v-if="schedules.length === 0">
                    Chưa có bài nào trong hàng chờ — Bấm <strong>[🚀 Chạy Đăng Ngầm Hàng Loạt Ngay]</strong> ở trên để tự lấy Video đăng ngầm!
                  </template>
                  <template v-else>Không có bài đăng nào khớp bộ lọc trạng thái.</template>
                </td>
              </tr>
              <tr v-for="(item, idx) in filteredSchedules" :key="item.id">
                <td>
                  <input
                    type="checkbox"
                    :checked="selectedSchedIds.includes(item.id)"
                    @change="toggleSchedSelection(item.id, ($event.target as HTMLInputElement).checked)"
                  />
                </td>
                <td><strong>#{{ idx + 1 }}</strong></td>
                <td>
                  <strong>{{ item.accountName || item.handle }}</strong>
                  <br />
                  <span class="mono" style="font-size: 11px; color: var(--text-muted)">
                    {{ item.handle || "" }}{{ getAccountSlotTag(item.accountId) }}
                  </span>
                </td>
                <td>
                  <strong
                    class="mono"
                    :style="{ color: item.isCustomSchedule ? '#0284c7' : '#d97706' }"
                  >
                    📅 {{ item.scheduledYmd }} · ⏰ {{ item.scheduledHm }}
                  </strong>
                  <br />
                  <span style="font-size: 10.6px; color: var(--text-muted)">{{ item.slotLabel || "" }}</span>
                </td>
                <td>
                  <div style="display: flex; align-items: center; gap: 6px">
                    <button
                      v-if="item.previewUrl"
                      type="button"
                      class="btn btn-sm btn-soft"
                      title="Xem trước Video"
                      @click="openVideoPreview(item.previewUrl, item.videoTitle || item.videoFilename || 'Video')"
                    >
                      ▶
                    </button>
                    <div>
                      <strong style="font-size: 11.8px">
                        {{ (item.videoTitle || item.videoFilename || "").slice(0, 40) }}
                      </strong>
                      <br />
                      <span style="font-size: 10.4px; color: var(--text-muted)">
                        {{ (item.videoFilename || "").slice(0, 42) }}
                      </span>
                    </div>
                  </div>
                </td>
                <td style="max-width: 230px; font-size: 11.2px; white-space: pre-line">
                  {{ (item.caption || "").slice(0, 105) }}
                </td>
                <td>
                  <span
                    v-if="item.status === 'scheduled_tiktok' || item.status === 'posted'"
                    class="badge badge-ok"
                  >
                    {{ item.resultNote || "✅ Hoàn tất" }}
                  </span>
                  <span v-else-if="item.status === 'running'" class="badge badge-run">
                    {{ item.resultNote || "⏳ Đang tải lên..." }}
                  </span>
                  <span
                    v-else-if="item.status === 'error'"
                    class="badge badge-err"
                    :title="item.error"
                  >
                    ❌ {{ (item.error || "Lỗi").slice(0, 60) }}
                  </span>
                  <span v-else class="badge" :title="item.resultNote || ''">
                    {{ getPendingScheduleNote(item) }}
                  </span>
                </td>
                <td>
                  <div style="display: flex; gap: 4px; flex-wrap: wrap">
                    <button
                      v-if="item.status === 'running'"
                      type="button"
                      class="btn btn-danger btn-sm"
                      style="font-weight: 800"
                      title="Huỷ ngay bài đang tải lên này (Giữ nguyên file video)"
                      @click="triggerCancelExecution([item.id])"
                    >
                      ⏹ Huỷ
                    </button>
                    <template v-else>
                      <button
                        type="button"
                        class="btn btn-soft btn-sm"
                        title="Chỉnh sửa Ngày, Giờ, Kênh hoặc Caption của bài này"
                        @click="openEditScheduleModal(item)"
                      >
                        ✏️ Sửa
                      </button>
                      <button
                        type="button"
                        class="btn btn-primary btn-sm"
                        title="Mở Chrome ẩn riêng của ních này đăng công khai ngay lập tức!"
                        @click="triggerRunSchedule([item.id], true)"
                      >
                        🚀
                      </button>
                      <button
                        type="button"
                        class="btn btn-danger btn-sm"
                        title="Xóa dòng này"
                        @click="deleteSingleSchedule(item.id)"
                      >
                        ✕
                      </button>
                    </template>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- ==================== SUB-TAB 3: BÁO CÁO KẾT QUẢ THEO THỜI GIAN THỰC ==================== -->
    <div v-show="activeSubTab === 'realtime'" class="tt-tab-pane">
      <!-- LIVE ACTIVE PROGRESS & STREAM BANNER -->
      <div class="card tt-realtime-banner-card">
        <div style="display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap">
          <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap">
            <span class="tt-live-streaming-tag">
              <span class="tt-live-dot"></span> BÁO CÁO THỜI GIAN THỰC
            </span>
            <span style="font-size: 12px; color: var(--text-muted)">{{ realtimeClockLabel }}</span>
          </div>
          <div style="display: inline-flex; gap: 6px; flex-wrap: wrap">
            <button
              type="button"
              class="btn btn-sm"
              :class="isPaused ? 'btn-primary' : 'btn-warn'"
              style="font-weight: 800"
              title="Tạm dừng hoặc Tiếp tục tiến trình đang chạy"
              @click="triggerTogglePauseExecution"
            >
              {{ isPaused ? "▶️ Tiếp Tục Chạy" : "⏸ Tạm Dừng" }}
            </button>
            <button
              type="button"
              class="btn btn-danger btn-sm"
              style="font-weight: 800"
              :disabled="!canCancelExecution"
              title="Huỷ ngay lập tức tiến trình đang tải lên & dừng chạy"
              @click="triggerCancelExecution([])"
            >
              ⏹ Huỷ Chạy
            </button>
            <button
              type="button"
              class="btn btn-primary btn-sm"
              style="font-weight: 800"
              @click="triggerRefreshChannelStats(null)"
            >
              🔄 Đồng Bộ Lượt Xem &amp; Follower Thực Tế Ngay
            </button>
            <button
              type="button"
              class="btn btn-soft btn-sm"
              style="font-weight: 800"
              @click="triggerRunSchedule(selectedSchedIds.length > 0 ? [...selectedSchedIds] : [], true)"
            >
              🚀 Đẩy Toàn Bộ Bài Đang Chờ
            </button>
            <button type="button" class="btn btn-soft btn-sm" style="font-weight: 700" @click="exportReportCsv">
              📥 Xuất Báo Cáo (.CSV)
            </button>
          </div>
        </div>

        <div class="tt-active-uploads-box">
          <template v-if="activeUploads.length > 0">
            <div v-for="u in activeUploads" :key="u.id" class="tt-active-upload-item">
              <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; font-size: 12px">
                <span>
                  <strong>{{ u.handle }}</strong> · 🎬
                  {{ (u.videoTitle || u.videoFilename || "").slice(0, 48) }}
                </span>
                <span style="display: inline-flex; align-items: center; gap: 8px">
                  <strong style="color: #0284c7">{{ u.progressPct }}% ({{ u.elapsedSec }}s)</strong>
                  <button
                    type="button"
                    class="btn btn-danger btn-sm"
                    style="padding: 1px 8px; height: 22px; font-weight: 800"
                    title="Huỷ ngay bài đang tải lên này"
                    @click="triggerCancelExecution([u.id])"
                  >
                    ⏹ Huỷ
                  </button>
                </span>
              </div>
              <div class="tt-progress-track">
                <div class="tt-progress-fill" :style="{ width: `${Math.max(8, u.progressPct)}%` }"></div>
              </div>
              <div style="font-size: 11px; color: var(--text-muted)">{{ u.stepText || "" }}</div>
            </div>
          </template>
          <div v-else-if="isPaused" style="font-size: 12px; color: #d97706; font-weight: 700">
            ⏸ <strong>Đang tạm dừng chạy tự động:</strong> Các lịch đăng vẫn được giữ nguyên — Bấm
            <strong>[▶️ Tiếp Tục Chạy]</strong> khi bạn muốn chạy tiếp!
          </div>
          <div v-else-if="report?.nextUpcoming" style="font-size: 12px">
            ⏰ <strong>Bài sắp lên sóng tiếp theo:</strong> Kênh
            <strong>{{ report.nextUpcoming.handle }}</strong> — Video
            <em>"{{ (report.nextUpcoming.videoTitle || "").slice(0, 50) }}"</em> vào lúc
            <strong>{{ report.nextUpcoming.scheduledYmd }} · {{ report.nextUpcoming.scheduledHm }}</strong>
            (<span style="color: #10b981; font-weight: 800">{{ fmtCountdown(report.nextUpcoming.countdownSec) }}</span>)
          </div>
          <div v-else style="font-size: 12px; color: var(--text-muted)">
            🟢 Hệ thống theo dõi thời gian thực đang hoạt động — Mọi tiến trình tải Video, hẹn lịch và kết quả đăng kênh sẽ cập nhật tức thì tại đây.
          </div>
        </div>
      </div>

      <div class="tt-realtime-grid">
        <!-- LEFT: POSTED VIDEOS & LIVE METRICS HISTORY -->
        <div class="card" style="display: flex; flex-direction: column; gap: 9px">
          <div class="card-title" style="justify-content: space-between; flex-wrap: wrap; gap: 6px">
            <span>📊 Kết Quả Các Bài Đã Đăng Ngầm &amp; Chỉ Số Cập Nhật Thực Tế</span>
            <span class="tt-stat-pill">{{ postedHistory.length }} bản ghi</span>
          </div>

          <div class="table-wrap" style="max-height: 450px; overflow-y: auto">
            <table>
              <thead>
                <tr>
                  <th>KÊNH ĐÃ ĐĂNG</th>
                  <th>VIDEO &amp; CAPTION</th>
                  <th>THỜI GIAN LÊN SÓNG</th>
                  <th>CHỈ SỐ CẬP NHẬT</th>
                  <th>TRẠNG THÁI THỰC TẾ</th>
                  <th>XEM BÀI</th>
                </tr>
              </thead>
              <tbody>
                <tr v-if="postedHistory.length === 0">
                  <td colspan="6" style="text-align: center; color: var(--text-muted); padding: 24px">
                    Chưa có bài đăng nào hoàn tất. Kết quả đăng bài và lượt xem/tim sẽ tự động cập nhật theo thời gian thực tại đây!
                  </td>
                </tr>
                <tr v-for="h in postedHistory" :key="h.id">
                  <td>
                    <strong>{{ h.accountName || h.handle }}</strong>
                    <br />
                    <span class="mono" style="font-size: 11px; color: var(--text-muted)">{{ h.handle || "" }}</span>
                  </td>
                  <td>
                    <div style="display: flex; align-items: center; gap: 6px">
                      <button
                        v-if="h.previewUrl"
                        type="button"
                        class="btn btn-sm btn-soft"
                        title="Xem lại Video này"
                        @click="openVideoPreview(h.previewUrl, h.videoTitle || h.videoFilename || 'Video')"
                      >
                        ▶
                      </button>
                      <div>
                        <strong style="font-size: 11.8px">
                          {{ (h.videoTitle || h.videoFilename || "").slice(0, 44) }}
                        </strong>
                        <br />
                        <span style="font-size: 10.8px; color: var(--text-muted)">
                          {{ (h.caption || "").slice(0, 58) }}
                        </span>
                      </div>
                    </div>
                  </td>
                  <td style="font-size: 11.4px">
                    <template v-if="h.completedAt">
                      {{ fmtTimeAgoOrClock(h.completedAt) }}
                      <br />
                      <span style="font-size: 10.5px; color: var(--text-muted)">
                        Lịch: {{ h.scheduledYmd }} {{ h.scheduledHm }}
                      </span>
                    </template>
                    <template v-else>{{ h.scheduledYmd }} · {{ h.scheduledHm }}</template>
                  </td>
                  <td>
                    <div v-if="h.liveMetrics" style="font-size: 11.2px; font-weight: 700">
                      👁 {{ fmtCompactNum(h.liveMetrics.playCount) }} · ❤️ {{ fmtCompactNum(h.liveMetrics.diggCount) }}
                      · 💬 {{ fmtCompactNum(h.liveMetrics.commentCount) }}
                    </div>
                    <span v-else style="font-size: 11px; color: var(--text-muted)">
                      Bấm [🔄 Đồng bộ] để lấy view
                    </span>
                  </td>
                  <td>
                    <span v-if="h.status === 'posted'" class="badge badge-ok">✅ Đã đăng công khai</span>
                    <span v-else-if="h.status === 'scheduled_tiktok'" class="badge badge-ok">
                      📅 Đã hẹn trên TikTok
                    </span>
                    <span v-else-if="h.status === 'running'" class="badge badge-run">
                      📤 Đang tải {{ h.liveProgressPct || 15 }}%
                    </span>
                    <span v-else class="badge badge-err" :title="h.error">
                      ❌ {{ (h.error || "Lỗi").slice(0, 46) }}
                    </span>
                  </td>
                  <td>
                    <button
                      type="button"
                      class="btn btn-soft btn-sm"
                      :disabled="!h.postUrl"
                      @click="openExternalSafe(h.postUrl || '')"
                    >
                      🔗 Xem
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <!-- RIGHT: LIVE ACTIVITY EVENT STREAM -->
        <div class="card" style="display: flex; flex-direction: column; gap: 9px">
          <div class="card-title" style="justify-content: space-between; flex-wrap: wrap; gap: 6px">
            <span>⚡ Nhật Ký Hoạt Động Trực Tiếp</span>
            <span style="font-size: 11px; color: #10b981; font-weight: 800">Tự làm mới 2.5s</span>
          </div>
          <div class="tt-live-feed-list">
            <div
              v-if="activityFeed.length === 0"
              style="text-align: center; color: var(--text-muted); padding: 20px; font-size: 12px"
            >
              Chưa có hoạt động nào được ghi nhận.
            </div>
            <div
              v-for="(ev, idx) in activityFeed.slice(0, 50)"
              :key="idx"
              class="tt-feed-item"
              :class="{ warn: ev.level === 'warn' || ev.level === 'error' }"
            >
              <div
                style="
                  display: flex;
                  justify-content: space-between;
                  font-size: 10.4px;
                  color: var(--text-muted);
                  margin-bottom: 2px;
                "
              >
                <strong>{{ ev.handle || "Hệ thống" }}</strong>
                <span>{{ fmtClockHms(ev.ts) }}</span>
              </div>
              <div>{{ ev.message || "" }}</div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- MODALS -->
    <TtTokenLoginModal
      :open="tokenModal.open"
      :target-account-id="tokenModal.accountId"
      :initial-handle="tokenModal.handle"
      :initial-proxy="tokenModal.proxy"
      :submitting="tokenModal.submitting"
      @close="tokenModal.open = false"
      @submit="handleTokenModalSubmit"
    />

    <TtChannelMonitorModal
      :open="monitorModalOpen"
      :account="monitorAccount"
      :schedules="schedules"
      @close="monitorModalOpen = false"
      @sync="(accId) => triggerRefreshChannelStats([accId])"
      @open-external="openExternalSafe"
    />

    <TtEditScheduleModal
      :open="editSchedModal.open"
      :item="editSchedModal.item"
      :accounts="accounts"
      :saving="editSchedModal.saving"
      @close="editSchedModal.open = false"
      @save="handleSaveEditSchedule"
    />

    <MediaPreviewModal
      :open="previewModal.open"
      :title="previewModal.title"
      :src="previewModal.src"
      :is-video="true"
      :download-name="previewModal.downloadName"
      @close="previewModal.open = false"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref } from "vue";
import MediaPreviewModal from "../components/MediaPreviewModal.vue";
import TtChannelMonitorModal from "../components/TtChannelMonitorModal.vue";
import TtEditScheduleModal from "../components/TtEditScheduleModal.vue";
import TtTokenLoginModal from "../components/TtTokenLoginModal.vue";
import { useAppState } from "../composables/useAppState";
import { useStudioApi } from "../composables/useStudioApi";
import "../styles/tiktok.css";
import {
  fmtCompactNum,
  fmtCountdown,
  fmtTimeAgoOrClock,
  GOLDEN_PRESET_MAP,
  type TikTokAccFilter,
  type TikTokAccount,
  type TikTokCatalogVideo,
  type TikTokConfig,
  type TikTokDaemonState,
  type TikTokReport,
  type TikTokSchedFilter,
  type TikTokSchedMode,
  type TikTokScheduleItem,
  type TikTokStateResponse,
  type TikTokSubTab,
  type TikTokVideoSource,
} from "../types/tiktok";

const { request, mediaUrl } = useStudioApi();
const { pushToast } = useAppState();

// ==================== CORE STATE ====================
const accounts = ref<TikTokAccount[]>([]);
const schedules = ref<TikTokScheduleItem[]>([]);
const videoSources = ref<TikTokVideoSource[]>([]);
const daemon = ref<TikTokDaemonState>({ running: false, busy: false, paused: false });
const report = ref<TikTokReport | null>(null);
const lastUpdatedClock = ref("--:--:--");
const brokenAvatars = reactive<Record<string, boolean>>({});

// Navigation & Filters
const activeSubTab = ref<TikTokSubTab>("accounts");
const activeSchedMode = ref<TikTokSchedMode>("golden");
const accFilter = ref<TikTokAccFilter>("all");
const accSearchQuery = ref("");
const schedFilter = ref<TikTokSchedFilter>("all");

// Selections
const selectedAccIds = ref<string[]>([]);
const selectedSchedIds = ref<string[]>([]);

// Login forms
const openingChrome = ref(false);
const importingTokens = ref(false);
const chromeLoginForm = reactive({
  name: "",
  proxy: "",
  count: 1,
});
const bulkAccountsText = ref("");

// Golden / Bulk Config Form
const configForm = reactive({
  defaultVideoSource: "tool_output_all",
  goldenPreset: "viral_standard",
  goldenHours: ["07:30", "11:45", "18:15", "20:45"] as [string, string, string, string],
  bulkVideosPerAccount: 1,
  postIntervalMinutes: 0,
  maxConcurrency: 3,
  videosPerDay: 4,
  daysAhead: 10,
  bulkScheduleLimit: 40,
  captionTemplate: "{title}",
  defaultHashtags: "#xuhuong #fyp #xh #viral #tiktokvietnam",
  autoRefillDaily: true,
  autoDeletePostedVideo: true,
  showChromeOnUpload: false,
});

// Custom Video Picker & Custom Schedule Form
const catalogVideos = ref<TikTokCatalogVideo[]>([]);
const externalPickedVideos = ref<TikTokCatalogVideo[]>([]);
const customVideoSource = ref("tool_output_all");
const customVideoSourceUserChanged = ref(false);
const customVideoSearch = ref("");
const customSelectedVideoPaths = ref<string[]>([]);
const customTargetChannelIds = ref<string[]>([]);
const customHashtagsTouched = ref(false);
const quickHashtags = ["#xuhuong", "#fyp", "#tiktokshop", "#review", "#viral"];

function getInitialCustomDateTime() {
  const d = new Date(Date.now() + 45 * 60 * 1000);
  const ymd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const hm = `${String(d.getHours()).padStart(2, "0")}:${String(
    Math.min(55, Math.ceil(d.getMinutes() / 5) * 5)
  ).padStart(2, "0")}`;
  return { ymd, hm };
}

const initDt = getInitialCustomDateTime();
const customForm = reactive({
  scheduleMode: "post_now",
  publishMode: "rolling_auto_daemon",
  date: initDt.ymd,
  time: initDt.hm,
  intervalMinutes: 60,
  dailySlots: "08:00, 12:15, 17:30, 20:30, 22:15",
  caption: "{title}",
  hashtags: "#xuhuong #fyp #xh #viral #tiktokvietnam",
  skipAlreadyUsed: false,
});

// Modals
const tokenModal = reactive({
  open: false,
  accountId: "",
  handle: "",
  proxy: "",
  submitting: false,
});

const monitorModalOpen = ref(false);
const monitorAccountId = ref("");

const editSchedModal = reactive<{
  open: boolean;
  item: TikTokScheduleItem | null;
  saving: boolean;
}>({
  open: false,
  item: null,
  saving: false,
});

const previewModal = reactive({
  open: false,
  title: "",
  src: "",
  downloadName: "",
});

// ==================== COMPUTED ====================
const isPaused = computed(() => Boolean(daemon.value.paused || report.value?.paused));
const isDaemonRunning = computed(() => Boolean(daemon.value.running || report.value?.daemonRunning));
const isWorkerBusy = computed(() =>
  Boolean(daemon.value.busy || report.value?.workerBusy || (report.value?.summary?.activeUploadCount || 0) > 0)
);
const canCancelExecution = computed(() => isWorkerBusy.value || isDaemonRunning.value || isPaused.value);

const daemonBtnLabel = computed(() => {
  if (!isDaemonRunning.value) return "⏰ Treo Tool Canh Giờ";
  return isPaused.value ? "⏸ Tạm Dừng (Bấm Tắt)" : "⏹ Đang Treo Canh Giờ";
});

const fleetStats = computed(() => report.value?.fleetStats || {});
const activeUploads = computed(() => (Array.isArray(report.value?.activeUploads) ? report.value!.activeUploads! : []));
const postedHistory = computed(() => (Array.isArray(report.value?.postedHistory) ? report.value!.postedHistory! : []));
const activityFeed = computed(() => (Array.isArray(report.value?.activityFeed) ? report.value!.activityFeed! : []));

const kpi = computed(() => {
  const sum = report.value?.summary || {};
  const totalAcc = sum.totalAccounts ?? accounts.value.length;
  const liveAcc = sum.liveAccounts ?? accounts.value.filter((a) => a.status === "live").length;
  const chromeAcc = sum.chromeAccounts ?? accounts.value.filter((a) => a.authMethod !== "token").length;
  const tokAcc = sum.tokenAccounts ?? accounts.value.filter((a) => a.authMethod === "token").length;
  const activeUp = sum.activeUploadCount ?? 0;
  const postedToday = sum.postedTodayCount ?? 0;
  const totalDone = sum.totalCompletedCount ?? 0;
  const pendingQ = sum.pendingQueueCount ?? 0;
  const failedCnt = sum.failedCount ?? 0;
  const ratePct = sum.successRatePct ?? 100;

  const nxt = report.value?.nextUpcoming;
  const nextCountdownText = nxt
    ? `Kế tiếp: ${nxt.handle} (${nxt.scheduledHm} · ${fmtCountdown(nxt.countdownSec)})`
    : isDaemonRunning.value
    ? "🟢 Đang canh tự động 24/7"
    : "Chưa có bài chờ gần nhất";

  return {
    totalAcc,
    liveAcc,
    chromeAcc,
    tokAcc,
    activeUp,
    postedToday,
    totalDone,
    pendingQ,
    failedCnt,
    ratePct,
    nextCountdownText,
  };
});

const autoDailyVpaLabel = computed(() => {
  const bVpa = Number(configForm.bulkVideosPerAccount ?? 1);
  return bVpa === 0 ? "Hết folder" : `${bVpa} video/ních`;
});

const realtimeClockLabel = computed(() => `Cập nhật trực tiếp lúc: ${lastUpdatedClock.value}`);

const filteredAccounts = computed(() => {
  const q = accSearchQuery.value.trim().toLowerCase();
  return accounts.value.filter((a) => {
    if (accFilter.value === "live" && a.status !== "live") return false;
    if (accFilter.value === "need_login" && a.status === "live") return false;
    if (accFilter.value === "posted" && !((a.completedPostCount || 0) > 0)) return false;
    if (q) {
      const hay = `${a.name || ""} ${a.handle || ""} ${a.proxy || ""}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
});

const allAccountsSelected = computed(
  () => accounts.value.length > 0 && selectedAccIds.value.length === accounts.value.length
);

const filteredSchedules = computed(() => {
  return schedules.value.filter((item) => {
    if (schedFilter.value === "pending") return item.status === "pending";
    if (schedFilter.value === "running") return item.status === "running";
    if (schedFilter.value === "done") return item.status === "posted" || item.status === "scheduled_tiktok";
    if (schedFilter.value === "error") return item.status === "error";
    return true;
  });
});

const allSchedulesSelected = computed(
  () => schedules.value.length > 0 && selectedSchedIds.value.length === schedules.value.length
);

const combinedSelectableVideos = computed<TikTokCatalogVideo[]>(() => {
  const seen = new Set<string>();
  const combined: TikTokCatalogVideo[] = [];
  for (const extV of externalPickedVideos.value) {
    if (!extV.fullPath) continue;
    const k = extV.fullPath.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    combined.push({ ...extV, isExternal: true });
  }
  for (const v of catalogVideos.value) {
    if (!v.fullPath) continue;
    const k = v.fullPath.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    combined.push(v);
  }
  return combined;
});

const filteredCatalogVideos = computed(() => {
  const q = customVideoSearch.value.trim().toLowerCase();
  if (!q) return combinedSelectableVideos.value;
  return combinedSelectableVideos.value.filter(
    (v) =>
      String(v.title || "").toLowerCase().includes(q) || String(v.filename || "").toLowerCase().includes(q)
  );
});

const monitorAccount = computed(() => {
  if (!monitorAccountId.value) return null;
  return accounts.value.find((a) => a.id === monitorAccountId.value) || null;
});

// ==================== HELPERS ====================
function updateClock() {
  const now = new Date();
  lastUpdatedClock.value = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(
    2,
    "0"
  )}:${String(now.getSeconds()).padStart(2, "0")}`;
}

function fmtClockHms(ts?: number) {
  const d = new Date(ts || Date.now());
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}:${String(
    d.getSeconds()
  ).padStart(2, "0")}`;
}

function getAccountInitials(acc: TikTokAccount) {
  return String(acc.name || acc.handle || "TT")
    .replace(/^@+/, "")
    .slice(0, 2)
    .toUpperCase();
}

function getAccountSlotTag(accountId: string) {
  const matched = accounts.value.find((a) => a.id === accountId);
  return matched?.profileSlotIndex ? ` · 🔒 Profile #${matched.profileSlotIndex}` : "";
}

function getPendingScheduleNote(item: TikTokScheduleItem) {
  if (item.resultNote && /^(?:⏹|⏸|⏰)/.test(String(item.resultNote).trim())) {
    return String(item.resultNote).trim().slice(0, 68);
  }
  return "⏳ Chờ đến lịch";
}

function openExternalSafe(url: string) {
  if (!url) return;
  window.megaToolApi.openExternal(url).catch(() => {});
}

function openVideoPreview(rawUrl: string, title = "Xem trước Video") {
  if (!rawUrl) {
    pushToast("Không có đường dẫn xem trước cho video này.", "error");
    return;
  }
  previewModal.src = mediaUrl(rawUrl);
  previewModal.title = `🎬 ${title}`;
  previewModal.downloadName = title.replace(/[^\w\-.]+/g, "_") + ".mp4";
  previewModal.open = true;
}

function applyConfigToForm(cfg: TikTokConfig = {}) {
  if (cfg.defaultVideoSource) configForm.defaultVideoSource = cfg.defaultVideoSource;
  if (cfg.goldenPreset) configForm.goldenPreset = cfg.goldenPreset;
  if (Array.isArray(cfg.goldenHours) && cfg.goldenHours.length >= 4) {
    configForm.goldenHours = [
      cfg.goldenHours[0] || "07:30",
      cfg.goldenHours[1] || "11:45",
      cfg.goldenHours[2] || "18:15",
      cfg.goldenHours[3] || "20:45",
    ];
  }
  if (cfg.bulkVideosPerAccount !== undefined) configForm.bulkVideosPerAccount = Number(cfg.bulkVideosPerAccount);
  if (cfg.postIntervalMinutes !== undefined) configForm.postIntervalMinutes = Number(cfg.postIntervalMinutes);
  if (cfg.maxConcurrency !== undefined) configForm.maxConcurrency = Number(cfg.maxConcurrency);
  if (cfg.videosPerDay !== undefined) configForm.videosPerDay = Number(cfg.videosPerDay);
  if (cfg.daysAhead !== undefined) configForm.daysAhead = Number(cfg.daysAhead);
  if (cfg.bulkScheduleLimit !== undefined) configForm.bulkScheduleLimit = Number(cfg.bulkScheduleLimit);
  if (cfg.captionTemplate !== undefined) configForm.captionTemplate = cfg.captionTemplate;
  if (cfg.defaultHashtags !== undefined) {
    configForm.defaultHashtags = cfg.defaultHashtags;
    if (!customHashtagsTouched.value) {
      customForm.hashtags = cfg.defaultHashtags;
    }
  }
  if (cfg.autoRefillDaily !== undefined) configForm.autoRefillDaily = Boolean(cfg.autoRefillDaily);
  if (cfg.showChromeOnUpload !== undefined) configForm.showChromeOnUpload = Boolean(cfg.showChromeOnUpload);
  configForm.autoDeletePostedVideo = cfg.autoDeletePostedVideo !== false;
}

function collectConfigFromForm(): TikTokConfig {
  return {
    defaultVideoSource: configForm.defaultVideoSource || "tool_output_all",
    goldenPreset: configForm.goldenPreset || "viral_standard",
    goldenHours: [...configForm.goldenHours],
    bulkVideosPerAccount: Number(configForm.bulkVideosPerAccount ?? 1),
    postIntervalMinutes: Number(configForm.postIntervalMinutes ?? 0),
    maxConcurrency: Number(configForm.maxConcurrency || 3),
    videosPerDay: Number(configForm.videosPerDay || 4),
    daysAhead: Number(configForm.daysAhead || 10),
    bulkScheduleLimit: Number(configForm.bulkScheduleLimit ?? 40),
    publishMode: "rolling_auto_daemon",
    captionTemplate: configForm.captionTemplate || "{title}",
    defaultHashtags: configForm.defaultHashtags || "#xuhuong #fyp #xh #viral",
    autoRefillDaily: Boolean(configForm.autoRefillDaily),
    autoScheduleOnSelect: true,
    autoDeletePostedVideo: Boolean(configForm.autoDeletePostedVideo),
    showChromeOnUpload: Boolean(configForm.showChromeOnUpload),
  };
}

function syncInitialTargetChannels() {
  if (customTargetChannelIds.value.length === 0 && accounts.value.length > 0) {
    const liveIds = accounts.value.filter((a) => a.status === "live").map((a) => a.id);
    if (liveIds.length > 0) {
      customTargetChannelIds.value = liveIds;
    } else if (accounts.value[0]) {
      customTargetChannelIds.value = [accounts.value[0].id];
    }
  }
}

// ==================== DATA LOADING & POLLING ====================
async function loadTikTokChannelView({ hydrateForm = true, silent = false } = {}) {
  const res = await request<TikTokStateResponse>("/admin/tiktok-channel/state", {
    silentError: silent,
  });
  if (!res.ok || !res.data) return;

  const data = res.data;
  accounts.value = Array.isArray(data.accounts) ? data.accounts : [];
  schedules.value = Array.isArray(data.schedule)
    ? data.schedule
    : Array.isArray(data.schedules)
    ? data.schedules
    : [];
  if (Array.isArray(data.videoSources)) {
    videoSources.value = data.videoSources;
  }
  if (data.daemon) {
    daemon.value = data.daemon;
  }
  report.value = data.report ?? null;

  if (hydrateForm && data.config) {
    applyConfigToForm(data.config);
    if (!customVideoSourceUserChanged.value && data.config.defaultVideoSource) {
      customVideoSource.value = data.config.defaultVideoSource;
    }
  }

  syncInitialTargetChannels();
  updateClock();

  if (hydrateForm && (activeSubTab.value === "scheduler" || catalogVideos.value.length === 0)) {
    loadSelectableVideosCatalog();
  }
}

async function loadSelectableVideosCatalog() {
  const sourceId = customVideoSource.value || configForm.defaultVideoSource || "tool_output_all";
  const res = await request<{ videos?: TikTokCatalogVideo[]; videoSources?: TikTokVideoSource[] }>(
    "/admin/tiktok-channel/videos",
    {
      query: { sourceId },
      silentError: true,
    }
  );
  if (res.ok && res.data) {
    catalogVideos.value = Array.isArray(res.data.videos) ? res.data.videos : [];
    if (Array.isArray(res.data.videoSources)) {
      videoSources.value = res.data.videoSources;
    }
  }
}

let pollTimer: ReturnType<typeof setInterval> | null = null;

onMounted(async () => {
  await loadTikTokChannelView({ hydrateForm: true });
  pollTimer = setInterval(() => {
    if (!document.hidden) {
      loadTikTokChannelView({ hydrateForm: false, silent: true }).catch(() => {});
    }
  }, 2500);
});

onUnmounted(() => {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
});

// ==================== NAVIGATION ACTIONS ====================
function switchSubTab(tab: TikTokSubTab) {
  activeSubTab.value = tab;
  if (tab === "scheduler") {
    loadSelectableVideosCatalog();
  } else if (tab === "realtime") {
    loadTikTokChannelView({ hydrateForm: false, silent: true });
  }
}

function openQuickCustomSchedule() {
  switchSubTab("scheduler");
  activeSchedMode.value = "custom";
}

// ==================== 1. CHROME & TOKEN LOGIN ====================
async function openChromeLoginForNewAccounts() {
  if (openingChrome.value) return;
  openingChrome.value = true;
  try {
    const count = Math.max(1, Math.min(5, Number(chromeLoginForm.count || 1)));
    pushToast(
      count > 1
        ? `🌐 Đang mở ${count} cửa sổ Chrome riêng để đăng nhập trực tiếp các ních TikTok mới...`
        : "🌐 Đang mở cửa sổ Chrome riêng để đăng nhập trực tiếp ních TikTok...",
      "info"
    );
    const res = await request<{ openedCount?: number }>("/admin/tiktok-channel/accounts/open-browser", {
      method: "POST",
      body: {
        accountId: "",
        name: chromeLoginForm.name.trim(),
        proxy: chromeLoginForm.proxy.trim(),
        videoSource: configForm.defaultVideoSource || "tool_output_all",
        count,
      },
    });
    if (res.ok) {
      await loadTikTokChannelView({ hydrateForm: false });
      pushToast(
        `🌐 Đã mở ${res.data?.openedCount || 1} cửa sổ Chrome đăng nhập TikTok — Đăng nhập xong Tool tự lưu LIVE & xếp sẵn lịch chờ!`,
        "success"
      );
    }
  } finally {
    openingChrome.value = false;
  }
}

function openTokenLoginModal(opts: { accountId?: string; handle?: string; proxy?: string } = {}) {
  tokenModal.accountId = opts.accountId || "";
  tokenModal.handle = opts.handle || "";
  tokenModal.proxy = opts.proxy || "";
  tokenModal.open = true;
}

async function handleTokenModalSubmit(payload: {
  targetAccountId: string;
  handle: string;
  proxy: string;
  tokensText: string;
}) {
  if (!payload.tokensText) {
    pushToast("Vui lòng dán mã Token TikTok vào ô nhập!", "error");
    return;
  }
  tokenModal.submitting = true;
  try {
    if (payload.targetAccountId && !payload.tokensText.includes("\n")) {
      const res = await request("/admin/tiktok-channel/accounts/update", {
        method: "POST",
        body: {
          accountId: payload.targetAccountId,
          handle: payload.handle || undefined,
          proxy: payload.proxy || undefined,
          rawToken: payload.tokensText,
        },
      });
      if (res.ok) {
        await request("/admin/tiktok-channel/accounts/refresh-stats", {
          method: "POST",
          body: { accountIds: [payload.targetAccountId] },
          silentError: true,
        });
        tokenModal.open = false;
        await loadTikTokChannelView({ hydrateForm: false });
        pushToast("🔑 Đã cập nhật Token mới & đồng bộ thông tin kênh thành công!", "success");
      }
    } else {
      const res = await request<{ addedCount?: number; updatedCount?: number }>(
        "/admin/tiktok-channel/auth/token-login",
        {
          method: "POST",
          body: {
            tokensText: payload.tokensText,
            handle: payload.handle,
            proxy: payload.proxy,
            syncProfile: true,
            autoSchedule: true,
          },
        }
      );
      if (res.ok) {
        tokenModal.open = false;
        await loadTikTokChannelView({ hydrateForm: false });
        pushToast(
          `🔑 Đã đăng nhập bằng Token thành công: Thêm mới ${res.data?.addedCount || 0} kênh · Cập nhật ${
            res.data?.updatedCount || 0
          } kênh!`,
          "success"
        );
      }
    }
  } finally {
    tokenModal.submitting = false;
  }
}

async function pasteBulkAccountsText() {
  try {
    const clip = await navigator.clipboard.readText();
    if (clip?.trim()) {
      const cur = bulkAccountsText.value.trim();
      bulkAccountsText.value = cur ? `${cur}\n${clip.trim()}` : clip.trim();
    }
  } catch {
    // ignore
  }
}

async function importBulkTokenAccounts() {
  const text = bulkAccountsText.value.trim();
  if (!text) {
    pushToast("Vui lòng dán Token TikTok (1 hoặc nhiều dòng) vào ô bên trên!", "error");
    return;
  }
  importingTokens.value = true;
  try {
    let res = await request<{ addedCount?: number; updatedCount?: number }>(
      "/admin/tiktok-channel/auth/token-login",
      {
        method: "POST",
        body: { tokensText: text, syncProfile: true, autoSchedule: true },
        silentError: true,
      }
    );
    if (!res.ok && /Token không hợp lệ/i.test(res.error || "")) {
      res = await request<{ addedCount?: number; updatedCount?: number }>(
        "/admin/tiktok-channel/accounts/import",
        {
          method: "POST",
          body: { text, autoSchedule: true },
        }
      );
    } else if (!res.ok && res.error) {
      pushToast(res.error, "error");
    }

    if (res.ok) {
      bulkAccountsText.value = "";
      await loadTikTokChannelView({ hydrateForm: false });
      pushToast(
        `🔑 Đã nạp & đồng bộ ních TikTok: Thêm mới ${res.data?.addedCount || 0} kênh · Cập nhật ${
          res.data?.updatedCount || 0
        } kênh!`,
        "success"
      );
    }
  } finally {
    importingTokens.value = false;
  }
}

// ==================== 2. ACCOUNT TABLE ACTIONS ====================
function toggleSelectAllAccounts(checked: boolean) {
  selectedAccIds.value = checked ? accounts.value.map((a) => a.id) : [];
}

function toggleAccSelection(id: string, checked: boolean) {
  if (checked) {
    if (!selectedAccIds.value.includes(id)) selectedAccIds.value.push(id);
  } else {
    selectedAccIds.value = selectedAccIds.value.filter((x) => x !== id);
  }
}

async function triggerRefreshChannelStats(accountIds: string[] | null) {
  pushToast("🔄 Đang đồng bộ chỉ số Follower, Tim, Video trên kênh & kết quả bài đã đăng từ TikTok...", "info");
  const res = await request<{ syncedCount?: number; totalTargets?: number }>(
    "/admin/tiktok-channel/accounts/refresh-stats",
    {
      method: "POST",
      body: { accountIds },
    }
  );
  if (res.ok) {
    await loadTikTokChannelView({ hydrateForm: false });
    pushToast(
      `✅ Đã cập nhật chỉ số theo dõi thời gian thực cho ${res.data?.syncedCount ?? 0}/${
        res.data?.totalTargets ?? 0
      } kênh!`,
      "success"
    );
  }
}

async function checkAllAccountsLive() {
  const res = await request<{ checkedCount?: number; liveCount?: number }>(
    "/admin/tiktok-channel/accounts/check",
    {
      method: "POST",
      body: {},
    }
  );
  if (res.ok) {
    await loadTikTokChannelView({ hydrateForm: false });
    pushToast(
      `🔍 Đã kiểm tra ${res.data?.checkedCount ?? 0} kênh TikTok: ${res.data?.liveCount ?? 0} kênh đang LIVE sẵn sàng!`,
      "success"
    );
  }
}

async function deleteSelectedAccounts() {
  if (!selectedAccIds.value.length) {
    pushToast("Vui lòng tích chọn kênh TikTok cần xóa!", "error");
    return;
  }
  const toDelete = [...selectedAccIds.value];
  const res = await request("/admin/tiktok-channel/accounts/delete", {
    method: "POST",
    body: { accountIds: toDelete },
  });
  if (res.ok) {
    customTargetChannelIds.value = customTargetChannelIds.value.filter((id) => !toDelete.includes(id));
    selectedAccIds.value = [];
    await loadTikTokChannelView({ hydrateForm: false });
    pushToast("🗑 Đã xóa các kênh TikTok đã chọn.", "success");
  }
}

async function deleteSingleAccount(id: string) {
  const res = await request("/admin/tiktok-channel/accounts/delete", {
    method: "POST",
    body: { accountIds: [id] },
  });
  if (res.ok) {
    selectedAccIds.value = selectedAccIds.value.filter((x) => x !== id);
    customTargetChannelIds.value = customTargetChannelIds.value.filter((x) => x !== id);
    await loadTikTokChannelView({ hydrateForm: false });
  }
}

async function updateAccountVideoSource(accountId: string, videoSource: string) {
  const res = await request<{ addedCount?: number }>("/admin/tiktok-channel/accounts/update", {
    method: "POST",
    body: { accountId, videoSource, autoApplyDailySetup: true },
  });
  if (res.ok) {
    await loadTikTokChannelView({ hydrateForm: false });
    pushToast(
      (res.data?.addedCount || 0) > 0
        ? `📂 Đã chọn thư mục Video riêng cho kênh & xếp sẵn ${res.data?.addedCount} lịch chờ!`
        : "📂 Đã chọn thư mục Video riêng cho kênh!",
      "success"
    );
  }
}

async function openExistingAccountBrowser(accountId: string) {
  pushToast("🌐 Đang mở Chrome riêng của kênh TikTok này...", "info");
  await request("/admin/tiktok-channel/accounts/open-browser", {
    method: "POST",
    body: { accountId },
  });
}

function openChannelMonitorModal(accId: string) {
  monitorAccountId.value = accId;
  monitorModalOpen.value = true;
}

// ==================== 3. CUSTOM VIDEO PICKER & CUSTOM SCHEDULE ====================
function onCustomVideoSourceChange() {
  customVideoSourceUserChanged.value = true;
  loadSelectableVideosCatalog();
}

async function reloadVideoCatalogWithToast() {
  await loadSelectableVideosCatalog();
  pushToast("🔄 Đã làm mới kho Video để chọn lên lịch!", "info");
}

async function pickExternalVideoFiles() {
  const res = await window.megaToolApi.chooseVideoFiles(
    "Chọn 1 Hoặc Nhiều Video MP4 Để Lên Lịch Đăng TikTok Tùy Chỉnh"
  );
  if (!res || res.canceled || !Array.isArray(res.files) || res.files.length === 0) return;
  for (const f of res.files) {
    if (!externalPickedVideos.value.some((x) => x.fullPath === f.fullPath)) {
      externalPickedVideos.value.unshift({
        ...f,
        previewUrl: "",
        usedOnAccounts: [],
        isExternal: true,
      });
    }
    if (!customSelectedVideoPaths.value.includes(f.fullPath)) {
      customSelectedVideoPaths.value.push(f.fullPath);
    }
  }
  pushToast(`💻 Đã chọn thêm ${res.files.length} file Video từ máy tính!`, "success");
}

function getVideoPickOrder(fullPath: string) {
  return customSelectedVideoPaths.value.indexOf(fullPath) + 1;
}

function togglePickVideo(fullPath: string) {
  const idx = customSelectedVideoPaths.value.indexOf(fullPath);
  if (idx >= 0) {
    customSelectedVideoPaths.value.splice(idx, 1);
  } else {
    customSelectedVideoPaths.value.push(fullPath);
  }
}

function pickAllVideos() {
  for (const v of combinedSelectableVideos.value) {
    if (v.fullPath && !customSelectedVideoPaths.value.includes(v.fullPath)) {
      customSelectedVideoPaths.value.push(v.fullPath);
    }
  }
}

function pickUnusedVideos() {
  const next: string[] = [];
  for (const v of combinedSelectableVideos.value) {
    const usedIds = new Set((v.usedOnAccounts || []).map((u) => u.accountId));
    const unusedOnAnyTarget =
      customTargetChannelIds.value.length === 0
        ? usedIds.size === 0
        : customTargetChannelIds.value.some((chId) => !usedIds.has(chId));
    if (v.fullPath && unusedOnAnyTarget) {
      next.push(v.fullPath);
    }
  }
  customSelectedVideoPaths.value = next;
  pushToast(`✨ Đã chọn ${next.length} video chưa từng đăng!`, "info");
}

function unpickAllVideos() {
  customSelectedVideoPaths.value = [];
}

function toggleCustomTargetChannel(id: string, checked: boolean) {
  if (checked) {
    if (!customTargetChannelIds.value.includes(id)) customTargetChannelIds.value.push(id);
  } else {
    customTargetChannelIds.value = customTargetChannelIds.value.filter((x) => x !== id);
  }
}

function selectAllTargetChannels() {
  customTargetChannelIds.value = accounts.value.map((a) => a.id);
}

function appendQuickHashtag(tag: string) {
  const cur = customForm.hashtags.trim();
  if (!cur.toLowerCase().includes(tag.toLowerCase())) {
    customForm.hashtags = cur ? `${cur} ${tag}` : tag;
    customHashtagsTouched.value = true;
  }
}

async function submitCustomSchedule({ runImmediately = false, forcePostNow = false } = {}) {
  if (!customSelectedVideoPaths.value.length) {
    pushToast("Vui lòng tích chọn ít nhất 1 Video ở Bước 1 bên trái!", "error");
    return;
  }
  if (!customTargetChannelIds.value.length) {
    pushToast("Vui lòng tích chọn ít nhất 1 Kênh TikTok nhận bài đăng ở Bước 2!", "error");
    return;
  }

  const allMap = new Map(combinedSelectableVideos.value.map((v) => [v.fullPath, v]));
  const selectedVideosPayload = customSelectedVideoPaths.value
    .map((fp) => allMap.get(fp))
    .filter((v): v is TikTokCatalogVideo => Boolean(v))
    .map((v) => ({
      fullPath: v.fullPath,
      relPath: v.relPath || "",
      filename: v.filename,
      title: v.title,
      previewUrl: v.previewUrl || "",
    }));

  const scheduleMode = forcePostNow ? "post_now" : customForm.scheduleMode || "exact_datetime";

  const res = await request<{ addedCount?: number }>("/admin/tiktok-channel/schedule/custom", {
    method: "POST",
    body: {
      accountIds: [...customTargetChannelIds.value],
      videos: selectedVideosPayload,
      sourceId: customVideoSource.value || "custom_pick",
      scheduleMode,
      publishMode: scheduleMode === "post_now" ? "immediate_post" : customForm.publishMode || "rolling_auto_daemon",
      scheduledYmd: customForm.date || "",
      scheduledHm: customForm.time || "19:30",
      intervalMinutes: Number(customForm.intervalMinutes || 60),
      customSlots: customForm.dailySlots || "",
      captionTemplate: customForm.caption || "{title}",
      hashtags: customForm.hashtags || "",
      skipAlreadyUsed: Boolean(customForm.skipAlreadyUsed),
      runImmediately,
      forcePostNow,
    },
  });

  if (res.ok) {
    customSelectedVideoPaths.value = [];
    await loadTikTokChannelView({ hydrateForm: false });
    await loadSelectableVideosCatalog();

    if (runImmediately) {
      switchSubTab("realtime");
      pushToast(
        forcePostNow
          ? `⚡ Đang tải lên & đăng công khai ngay ${res.data?.addedCount ?? 0} bài — Theo dõi tiến trình thời gian thực bên dưới!`
          : `🚀 Đang đẩy ${res.data?.addedCount ?? 0} lịch đăng tùy chỉnh — Theo dõi trực tiếp thời gian thực!`,
        "success"
      );
    } else {
      pushToast(`🎯 Đã thêm ${res.data?.addedCount ?? 0} bài vào Bảng Lịch Đăng Tùy Chỉnh bên dưới!`, "success");
    }
  }
}

// ==================== 4. GOLDEN CONFIG, FOLDER & BULK EXECUTION ====================
function onGoldenPresetChange() {
  const slots = GOLDEN_PRESET_MAP[configForm.goldenPreset];
  if (slots) {
    configForm.goldenHours = [...slots] as [string, string, string, string];
  }
}

async function applyAutoFolderSelectionAndDailyRun(chosenSourceId: string, extraPatch: Partial<TikTokConfig> = {}) {
  const srcVal = chosenSourceId || configForm.defaultVideoSource || "tool_output_all";
  configForm.defaultVideoSource = srcVal;

  const res = await request<{
    config?: TikTokConfig;
    daemon?: TikTokDaemonState;
    videoSources?: TikTokVideoSource[];
    autoScheduled?: boolean;
    addedCount?: number;
  }>("/admin/tiktok-channel/select-source-auto", {
    method: "POST",
    body: {
      config: {
        ...collectConfigFromForm(),
        defaultVideoSource: srcVal,
        ...extraPatch,
      },
      defaultVideoSource: srcVal,
      startDaemon: false,
    },
  });

  if (res.ok && res.data) {
    if (res.data.daemon) daemon.value = res.data.daemon;
    if (Array.isArray(res.data.videoSources)) videoSources.value = res.data.videoSources;
    await loadTikTokChannelView({ hydrateForm: false });
    if (!customVideoSourceUserChanged.value) {
      customVideoSource.value = srcVal;
    }
    loadSelectableVideosCatalog();

    const autoDelTag = configForm.autoDeletePostedVideo ? " · Tự xóa video sau khi đăng" : "";
    if (res.data.autoScheduled && (res.data.addedCount || 0) > 0) {
      pushToast(`📂 Đã chọn thư mục Video & xếp sẵn ${res.data.addedCount} lịch chờ hằng ngày${autoDelTag}!`, "success");
    } else {
      pushToast(`📂 Đã chọn thư mục lấy Video hằng ngày${autoDelTag}!`, "info");
    }
  }
}

async function syncAutoDeleteToggle(checked: boolean) {
  configForm.autoDeletePostedVideo = checked;
  const res = await request("/admin/tiktok-channel/config", {
    method: "POST",
    body: {
      ...collectConfigFromForm(),
      autoDeletePostedVideo: checked,
      autoApplyDailySetup: true,
    },
  });
  if (res.ok) {
    await loadTikTokChannelView({ hydrateForm: false });
    pushToast(
      checked
        ? "🗑 Đã BẬT: Khi đăng xong Tool sẽ tự động xóa file Video đã đăng khỏi thư mục!"
        : "📁 Đã TẮT tự xóa file Video sau khi đăng (Giữ nguyên file trong thư mục).",
      "info"
    );
  }
}

async function openToolMediaFolder() {
  const curSrc = configForm.defaultVideoSource || "";
  const subFolder = curSrc.startsWith("media_subfolder:") ? curSrc.slice("media_subfolder:".length) : "";
  await window.megaToolApi.openMediaFolder(subFolder);
}

async function chooseCustomFolderAndAutoApply() {
  const picked = await window.megaToolApi.chooseCustomFolder(
    "Chọn Thư Mục Chứa File Video Để Tự Động Đăng Hằng Ngày Lên TikTok"
  );
  if (!picked || picked.canceled || !picked.folderPath) return;
  const srcId = `custom_dir:${picked.folderPath}`;
  await applyAutoFolderSelectionAndDailyRun(srcId, { customFolderPath: picked.folderPath });
}

async function saveGoldenConfig() {
  const res = await request<{ addedCount?: number; videoSources?: TikTokVideoSource[] }>(
    "/admin/tiktok-channel/config",
    {
      method: "POST",
      body: {
        ...collectConfigFromForm(),
        autoApplyDailySetup: true,
      },
    }
  );
  if (res.ok) {
    if (Array.isArray(res.data?.videoSources)) videoSources.value = res.data!.videoSources!;
    await loadTikTokChannelView({ hydrateForm: false });
    pushToast(
      (res.data?.addedCount || 0) > 0
        ? `💾 Đã lưu Setup Hằng Ngày & xếp sẵn ${res.data?.addedCount} lịch chờ!`
        : "💾 Đã lưu Setup Hằng Ngày & Nguồn Thư Mục Video!",
      "success"
    );
  }
}

async function refreshSourcesWithToast() {
  await loadTikTokChannelView({ hydrateForm: false });
  pushToast("🔄 Đã cập nhật danh sách các file & thư mục Video Tool đã chạy mới nhất!", "info");
}

async function triggerGenerateGoldenSchedule() {
  const res = await request<{ addedCount?: number; perAccountSummary?: Array<{ reason?: string }> }>(
    "/admin/tiktok-channel/select-source-auto",
    {
      method: "POST",
      body: {
        config: collectConfigFromForm(),
        startDaemon: false,
      },
    }
  );
  if (res.ok) {
    await loadTikTokChannelView({ hydrateForm: false });
    switchSubTab("scheduler");
    activeSchedMode.value = "golden";
    if ((res.data?.addedCount || 0) > 0) {
      pushToast(`📅 Đã xếp sẵn ${res.data?.addedCount} lịch chờ từ thư mục đã chọn!`, "success");
    } else {
      const hint =
        res.data?.perAccountSummary?.[0]?.reason || "Chưa có thêm file video mới chưa đăng trong thư mục đã chọn.";
      pushToast(`ℹ️ ${hint}`, "info");
    }
  }
}

async function toggleTikTokDaemonRun() {
  const res = await request<{ daemon?: TikTokDaemonState }>("/admin/tiktok-channel/daemon/toggle", {
    method: "POST",
    body: {
      config: collectConfigFromForm(),
      prepareBulkSchedule: true,
    },
  });
  if (res.ok) {
    if (res.data?.daemon) daemon.value = res.data.daemon;
    await loadTikTokChannelView({ hydrateForm: false });
    pushToast(
      res.data?.daemon?.running
        ? "⏰ Đã BẬT chế độ Treo Tool Tự Đợi Đến Khung Giờ Rồi Mở Chrome Ẩn Đăng Thẳng Công Khai (🔒 1 Profile = 1 Ních)!"
        : "⏹ Đã TẮT chế độ treo Tool canh giờ đăng ngầm.",
      "info"
    );
  }
}

async function startBulkMultiVideoScheduleNow() {
  const res = await request<{ daemon?: TikTokDaemonState; queuedBulkCount?: number; addedCount?: number }>(
    "/admin/tiktok-channel/schedule/start-bulk",
    {
      method: "POST",
      body: {
        config: collectConfigFromForm(),
        async: true,
      },
    }
  );
  if (res.ok) {
    if (res.data?.daemon) daemon.value = res.data.daemon;
    await loadTikTokChannelView({ hydrateForm: false });
    switchSubTab("realtime");
    pushToast(
      `⏰ Đã xếp ${res.data?.queuedBulkCount || res.data?.addedCount || 0} bài vào hàng chờ — Treo Tool sẽ tự mở Chrome ẩn đăng thẳng đúng giờ vàng!`,
      "success"
    );
  }
}

async function startBulkDirectPostNowFlow() {
  const cfg = collectConfigFromForm();
  const targetAccs = selectedAccIds.value.length > 0 ? [...selectedAccIds.value] : null;
  const res = await request<{
    daemon?: TikTokDaemonState;
    targetAccountCount?: number;
    immediateCount?: number;
    spacedCount?: number;
  }>("/admin/tiktok-channel/post-bulk-now", {
    method: "POST",
    body: {
      config: cfg,
      accountIds: targetAccs,
      videosPerAccount: cfg.bulkVideosPerAccount,
      postIntervalMinutes: cfg.postIntervalMinutes,
      async: true,
    },
  });
  if (res.ok) {
    if (res.data?.daemon) daemon.value = res.data.daemon;
    await loadTikTokChannelView({ hydrateForm: false });
    switchSubTab("realtime");
    const spacedNote = (res.data?.spacedCount || 0) > 0 ? ` · Hẹn cách phút ${res.data?.spacedCount} bài tiếp theo` : "";
    pushToast(
      `🚀 Đang mở Chrome ẩn chạy ngầm hàng loạt cho ${res.data?.targetAccountCount ?? 0} ních TikTok độc lập (Đăng ngay ${
        res.data?.immediateCount ?? 0
      } video${spacedNote})!`,
      "success"
    );
  }
}

async function triggerRunSchedule(ids: string[], forcePostNow: boolean) {
  const res = await request("/admin/tiktok-channel/schedule/run-now", {
    method: "POST",
    body: { ids, forcePostNow, async: true },
  });
  if (res.ok) {
    switchSubTab("realtime");
    await loadTikTokChannelView({ hydrateForm: false });
    pushToast(
      forcePostNow
        ? "🚀 Đang mở Chrome ẩn riêng từng ních để đăng công khai ngay — Xem tiến trình % trực tiếp!"
        : "⏰ Đang kiểm tra & mở Chrome ẩn đăng những bài đã tới giờ!",
      "info"
    );
  }
}

async function triggerTogglePauseExecution() {
  const res = await request<{ daemon?: TikTokDaemonState; paused?: boolean }>(
    "/admin/tiktok-channel/execution/pause",
    {
      method: "POST",
      body: {},
    }
  );
  if (res.ok) {
    if (res.data?.daemon) daemon.value = res.data.daemon;
    await loadTikTokChannelView({ hydrateForm: false });
    pushToast(
      res.data?.paused
        ? "⏸ Đã TẠM DỪNG tiến trình tự động đăng / lên lịch TikTok!"
        : "▶️ Đã TIẾP TỤC chạy tự động canh lịch & đăng TikTok!",
      "info"
    );
  }
}

async function triggerCancelExecution(ids: string[]) {
  const cleanIds = ids.filter(Boolean);
  const res = await request<{ daemon?: TikTokDaemonState; cancelledCount?: number }>(
    "/admin/tiktok-channel/execution/cancel",
    {
      method: "POST",
      body: { ids: cleanIds, stopDaemon: cleanIds.length === 0 },
    }
  );
  if (res.ok) {
    if (res.data?.daemon) daemon.value = res.data.daemon;
    await loadTikTokChannelView({ hydrateForm: false });
    pushToast(
      cleanIds.length > 0
        ? "⏹ Đã huỷ ngay bài đang tải lên TikTok (Giữ nguyên file video & lịch chờ)!"
        : `⏹ Đã HUỶ CHẠY tiến trình tải lên${
            (res.data?.cancelledCount || 0) > 0 ? ` (${res.data?.cancelledCount} bài)` : ""
          } & tạm dừng chạy tự động!`,
      "info"
    );
  }
}

// ==================== 5. SCHEDULE TABLE ACTIONS & EDIT MODAL ====================
function toggleSelectAllSchedules(checked: boolean) {
  selectedSchedIds.value = checked ? schedules.value.map((s) => s.id) : [];
}

function toggleSchedSelection(id: string, checked: boolean) {
  if (checked) {
    if (!selectedSchedIds.value.includes(id)) selectedSchedIds.value.push(id);
  } else {
    selectedSchedIds.value = selectedSchedIds.value.filter((x) => x !== id);
  }
}

function openEditScheduleModal(item: TikTokScheduleItem) {
  editSchedModal.item = item;
  editSchedModal.open = true;
}

async function handleSaveEditSchedule(payload: {
  id: string;
  accountId: string;
  publishMode: string;
  scheduledYmd: string;
  scheduledHm: string;
  caption: string;
}) {
  editSchedModal.saving = true;
  try {
    const res = await request("/admin/tiktok-channel/schedule/update", {
      method: "POST",
      body: payload,
    });
    if (res.ok) {
      editSchedModal.open = false;
      await loadTikTokChannelView({ hydrateForm: false });
      pushToast("✏️ Đã lưu thay đổi Ngày, Giờ & Caption lịch đăng!", "success");
    }
  } finally {
    editSchedModal.saving = false;
  }
}

async function clearCompletedSchedules() {
  const res = await request("/admin/tiktok-channel/schedule/clear", {
    method: "POST",
    body: { statusFilter: "completed" },
  });
  if (res.ok) {
    await loadTikTokChannelView({ hydrateForm: false });
    pushToast("🧹 Đã dọn gọn các mục lịch đã hoàn tất.", "success");
  }
}

async function deleteSelectedSchedules() {
  if (!selectedSchedIds.value.length) {
    pushToast("Vui lòng tích chọn dòng lịch đăng cần xóa!", "error");
    return;
  }
  const res = await request("/admin/tiktok-channel/schedule/delete", {
    method: "POST",
    body: { ids: [...selectedSchedIds.value] },
  });
  if (res.ok) {
    selectedSchedIds.value = [];
    await loadTikTokChannelView({ hydrateForm: false });
    pushToast("🗑 Đã xóa các dòng lịch đăng đã chọn.", "success");
  }
}

async function deleteSingleSchedule(id: string) {
  const res = await request("/admin/tiktok-channel/schedule/delete", {
    method: "POST",
    body: { ids: [id] },
  });
  if (res.ok) {
    selectedSchedIds.value = selectedSchedIds.value.filter((x) => x !== id);
    await loadTikTokChannelView({ hydrateForm: false });
  }
}

// ==================== 6. CSV EXPORT ====================
function exportReportCsv() {
  const rows = postedHistory.value.length > 0 ? postedHistory.value : schedules.value;
  if (!rows.length) {
    pushToast("Chưa có dữ liệu bài đăng để xuất báo cáo!", "error");
    return;
  }
  const escCsv = (val: unknown) => `"${String(val ?? "").replace(/"/g, '""').replace(/\r?\n/g, " ")}"`;
  const header = [
    "STT",
    "Kenh_Handle",
    "Ten_Kenh",
    "Tieu_De_Video",
    "Ngay_Hen",
    "Gio_Hen",
    "Trang_Thai",
    "Luot_Xem",
    "Tim",
    "Binh_Luan",
    "Link_Bai",
  ];
  const csvLines = [header.join(",")];
  rows.forEach((r, idx) => {
    csvLines.push(
      [
        idx + 1,
        escCsv(r.handle),
        escCsv(r.accountName),
        escCsv(r.videoTitle || r.videoFilename),
        escCsv(r.scheduledYmd),
        escCsv(r.scheduledHm),
        escCsv(r.resultNote || r.status),
        r.liveMetrics?.playCount ?? 0,
        r.liveMetrics?.diggCount ?? 0,
        r.liveMetrics?.commentCount ?? 0,
        escCsv(r.postUrl || ""),
      ].join(",")
    );
  });
  const blob = new Blob(["\uFEFF" + csvLines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `Bao_Cao_Xay_Kenh_TikTok_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  pushToast("📥 Đã xuất file Báo Cáo Kết Quả Xây Kênh TikTok (.CSV)!", "success");
}
</script>
