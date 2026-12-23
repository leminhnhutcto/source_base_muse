<template>
  <div class="skills-view-root">
    <!-- ==================== HERO BANNER ==================== -->
    <div class="skill-launch-hero">
      <div class="skill-launch-hero-left">
        <div class="skill-launch-ribbon">
          <span class="skill-launch-dot"></span>
          <span>✨ CHẾ ĐỘ CHUYÊN SÂU · ĐỘC QUYỀN MEGA TOOL MUSE</span>
        </div>
        <h2 class="skill-launch-heading">⚡ SKILL + CHATBOT — Bộ Skill Chuyên Sâu Cho Muse.ai</h2>
        <p class="skill-launch-sub">
          Biến Muse.ai thành hệ thống sản xuất Video Affiliate &amp; Kịch bản Chatbot thực chiến tự động.
          Chọn bộ Skill 6 Tầng bên dưới hoặc khai thác trực tiếp Kho {{ allPrompts.length || 126 }} Prompt Mẫu Viral đã mở khóa sẵn.
        </p>
      </div>

      <div class="skill-launch-hero-stats">
        <div class="skill-hero-pill">
          <span class="skill-hero-pill-icon">🔓</span>
          <div>
            <strong>6 Bộ Skill Chính</strong>
            <span>Đã mở khóa sẵn</span>
          </div>
        </div>
        <div class="skill-hero-pill">
          <span class="skill-hero-pill-icon">📚</span>
          <div>
            <strong>{{ allPrompts.length || 126 }} Prompt Mẫu</strong>
            <span>{{ videoCount }} Video · {{ imageCount }} Ảnh AI</span>
          </div>
        </div>
        <div class="skill-hero-pill">
          <span class="skill-hero-pill-icon">🤖</span>
          <div>
            <strong>Tích hợp Chatbot</strong>
            <span>Chuẩn form Muse.ai</span>
          </div>
        </div>
      </div>
    </div>

    <!-- ==================== 2-COLUMN SKILL VAULT & LIVE CHATBOT ==================== -->
    <div class="skill-vault-grid">
      <!-- LEFT: Flagship Unlocked Skill Card -->
      <div class="card skill-pack-card featured">
        <div class="skill-card-top-bar">
          <div class="skill-card-badges">
            <span class="skill-badge-launch">🔥 ĐỘC QUYỀN MEGA TOOL MUSE</span>
            <span class="skill-badge-unlocked">✅ ĐÃ MỞ KHÓA</span>
          </div>
          <span class="skill-card-platform">Dành riêng cho Muse.ai</span>
        </div>

        <div class="skill-card-header-row">
          <div class="skill-emblem" title="Bộ Skill + Chatbot đã mở khóa sẵn trên Mega Tool Muse">
            <span class="skill-emblem-icon">⚡</span>
          </div>
          <div class="skill-card-title-block">
            <h3 class="skill-card-title">Bộ Skill Tạo Video Affiliate Đa Ngành Hàng Cho Muse.ai</h3>
            <div class="skill-card-subtitle">
              Trọn bộ SKILL + CHATBOT tự động lên kịch bản, góc máy &amp; prompt chốt đơn chuẩn chuyển đổi cho mọi ngành hàng trên Muse.ai
            </div>
          </div>
        </div>

        <!-- Clickable Industry Quick Presets -->
        <div class="skill-industry-tags">
          <button
            v-for="ind in INDUSTRY_PRESETS"
            :key="ind.id"
            type="button"
            class="skill-tag"
            :class="{ active: selectedIndustryId === ind.id }"
            @click="applyIndustryPreset(ind)"
          >
            {{ ind.label }}
          </button>
        </div>

        <div class="skill-feature-list">
          <div class="skill-feature-item">
            <span class="skill-feature-check">✓</span>
            <div>
              <strong>Tạo video Affiliate đa ngành hàng tự động trên Muse.ai:</strong> Hỗ trợ đầy đủ cấu trúc Hook 3s giữ chân, giới thiệu công dụng cận cảnh, so sánh trực quan và CTA chốt đơn gắn giỏ hàng.
            </div>
          </div>
          <div class="skill-feature-item">
            <span class="skill-feature-check">✓</span>
            <div>
              <strong>Tích hợp Chatbot AI huấn luyện riêng cho Muse.ai:</strong> Chỉ cần đưa tên sản phẩm hoặc ý tưởng, Chatbot tự xuất bộ lệnh đa phân cảnh mượt mà, đồng nhất nhân vật &amp; sản phẩm.
            </div>
          </div>
          <div class="skill-feature-item">
            <span class="skill-feature-check">✓</span>
            <div>
              <strong>Đa dạng phong cách &amp; kịch bản bán hàng:</strong> Review KOC chân thực, trải nghiệm mở hộp, chia sẻ mẹo hay, kể chuyện bán hàng tự nhiên chuẩn thuật toán đề xuất.
            </div>
          </div>
          <div class="skill-feature-item">
            <span class="skill-feature-check">✓</span>
            <div>
              <strong>Mở khóa trọn bộ 6 Skill Muse 6 Tầng &amp; Kho 126 Prompt Mẫu:</strong> Sử dụng trực tiếp ngay trên <strong>Mega Tool Muse</strong>, đẩy thẳng kịch bản sang Bảng Tạo Video, Video Đồng Nhất và Tạo Ảnh AI.
            </div>
          </div>
        </div>

        <div class="skill-unlocked-notice-bar">
          <span>✅ Trạng thái hiện tại: <strong>Đã mở khóa đầy đủ</strong> — Bấm chọn ngành hàng phía trên hoặc nhập ý tưởng ở khung Trợ lý Chatbot Skill bên cạnh để tạo Prompt ngay!</span>
        </div>

        <div class="skill-card-actions">
          <button type="button" class="btn-skill-primary" @click="scrollToWorkbench">
            ⚡ Mở Bàn Làm Việc Skill &amp; Kho 126 Prompt
          </button>
          <button type="button" class="btn btn-soft" @click="promptLibModalOpen = true">
            📚 Xem Toàn Màn Hình
          </button>
          <button type="button" class="btn btn-soft" @click="navigateToView('chat')">
            ✨ Trợ Lý Kịch Bản AI
          </button>
        </div>
      </div>

      <!-- RIGHT: Interactive Live Chatbot Skill + 3-Step Usage Guide -->
      <div class="skill-right-col">
        <div class="card">
          <div class="card-header" style="margin-bottom: 8px">
            <div class="card-title">🤖 TRỢ LÝ CHATBOT SKILL MUSE.AI</div>
            <span class="skill-badge-unlocked-sm">✅ Sẵn sàng</span>
          </div>

          <div class="skill-chatbot-box">
            <div class="skill-chat-bubble user">
              {{ lastChatbotQuery || '"Tạo kịch bản Affiliate 30s cho sản phẩm nồi chiên không dầu, phong cách review mẹ bỉm chốt đơn..."' }}
            </div>
            <div class="skill-chat-bubble bot">
              {{
                lastChatbotOutput ||
                "[SKILL AFF MUSE.AI 6 TẦNG]\n• Phân cảnh 1 (0–5s): Hook cận cảnh món ăn giòn rụm, ánh sáng thực tế 1x...\n• Phân cảnh 2 (5–15s): Mở khay test công dụng thực tế, giữ đồng nhất sản phẩm Image 1...\n• Phân cảnh 3 (15–30s): So sánh trực quan & CTA chốt đơn gắn giỏ hàng."
              }}
            </div>

            <div class="row" style="gap: 6px">
              <input
                v-model="quickChatInput"
                type="text"
                style="flex: 1; min-width: 180px; height: 32px; font-size: 12px"
                placeholder="Nhập tên sản phẩm / ý tưởng video Affiliate..."
                @keydown.enter.prevent="runQuickChatbot('single')"
              />
              <button
                type="button"
                class="btn btn-primary btn-sm"
                :disabled="runningSkill"
                @click="runQuickChatbot('single')"
              >
                {{ runningSkill ? "⏳ Đang viết..." : "✨ Tạo Prompt" }}
              </button>
            </div>

            <div class="row" style="gap: 6px; justify-content: space-between">
              <button
                type="button"
                class="btn btn-soft btn-sm"
                :disabled="runningSkill"
                @click="runQuickChatbot('consistent_scenes')"
              >
                🎬 Xuất 4 SCENE Đồng Nhất
              </button>
              <div class="row" style="gap: 5px">
                <button
                  type="button"
                  class="btn btn-soft btn-sm"
                  :disabled="!lastChatbotOutput"
                  @click="copyText(lastChatbotOutput, 'Đã sao chép Prompt từ Chatbot Skill!')"
                >
                  📋 Copy
                </button>
                <button
                  type="button"
                  class="btn btn-success btn-sm"
                  :disabled="!lastChatbotOutput"
                  @click="pushPromptTextToStudio(lastChatbotOutput, 'batch')"
                >
                  📥 Tạo Video
                </button>
              </div>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-title" style="margin-bottom: 10px">
            📋 QUY TRÌNH SỬ DỤNG SKILL + CHATBOT (3 BƯỚC)
          </div>
          <div class="skill-steps-list">
            <div class="skill-step-row">
              <span class="skill-step-num">1</span>
              <div>
                <strong>Chọn Bộ Skill 6 Tầng Hoặc Mẫu Viral</strong>
                <p>Chọn 1 trong 6 Skill đạo diễn chuẩn Muse (Affiliate, Selfie POV, Biến hình, Vũ đạo, FPV, Ảnh TMĐT) hoặc chọn mẫu trong Kho {{ allPrompts.length || 126 }} Prompt.</p>
              </div>
            </div>
            <div class="skill-step-row">
              <span class="skill-step-num">2</span>
              <div>
                <strong>Nhập Sản Phẩm / Ý Tưởng &amp; Lời Thoại</strong>
                <p>Nhập tên sản phẩm, bối cảnh hoặc lời thoại Tiếng Việt để AI tự động biến tấu Prompt chuẩn quang học Muse 1x và khóa Ảnh đầu Image 1.</p>
              </div>
            </div>
            <div class="skill-step-row">
              <span class="skill-step-num">3</span>
              <div>
                <strong>Sao Chép Hoặc Đẩy Thẳng Sang Studio</strong>
                <p>Copy 1 chạm hoặc đẩy trực tiếp sang <strong>Bảng Tạo Video Hàng Loạt</strong>, <strong>Video Đồng Nhất</strong> hoặc <strong>Tạo Ảnh AI</strong>.</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- ==================== INLINE 6-LAYER SKILL WORKBENCH & 126 PROMPT LIBRARY ==================== -->
    <div ref="workbenchSectionRef" class="skill-library-section">
      <!-- ZONE 1: 6-LAYER NATIVE MUSE SKILL WORKBENCH -->
      <div class="mpl-skill-workbench">
        <div class="mpl-skill-top-row">
          <span class="badge badge-success" style="font-weight: 800">⚡ SKILL VIẾT &amp; BIẾN TẤU PROMPT MUSE 6 TẦNG</span>
          <select v-model="skillId" style="flex: 1.4; min-width: 220px; padding: 6px 8px; font-weight: 700">
            <option value="muse_native_video">🎬 Skill Muse Video Thực Chiến 6 Tầng (Chuẩn Siêu Thực 1x)</option>
            <option value="muse_selfie_pov_vlog">📱 Skill Selfie Vlog &amp; POV Tương Tác Một Cú Máy (One-Take)</option>
            <option value="muse_outfit_transition">👗 Skill Biến Hình &amp; Thay Trang Phục Hard-Cut Chuẩn Khung</option>
            <option value="muse_dance_beat_sync">💃 Skill Vũ Đạo &amp; Nhịp Beat BPM Không Lặp Động Tác</option>
            <option value="muse_fpv_cinematic">🏔️ Skill FPV Drone &amp; Điện Ảnh Hoài Niệm 24fps</option>
            <option value="muse_native_image">🖼️ Skill Muse Image Siêu Thực (E-Commerce / Chân Dung / Poster)</option>
          </select>
          <select v-model="skillRatio" style="width: 112px; padding: 6px; font-weight: 700" title="Tỉ lệ khung hình">
            <option value="9:16">9:16 Dọc</option>
            <option value="16:9">16:9 Ngang</option>
            <option value="1:1">1:1 Vuông</option>
            <option value="4:3">4:3 Cổ điển</option>
            <option value="3:4">3:4 Chân dung</option>
          </select>
          <select v-model="skillDuration" style="width: 96px; padding: 6px; font-weight: 700" title="Thời lượng Video">
            <option value="5s">5 giây</option>
            <option value="10s">10 giây</option>
            <option value="15s">15 giây</option>
            <option value="30s">30 giây</option>
          </select>
          <label class="auto-reset-pill-toggle" title="Khóa khớp ảnh tham chiếu Image 1 làm khung hình đầu tiên">
            <input v-model="lockFirstFrame" type="checkbox" />
            <span>🔒 Khóa Ảnh Đầu</span>
          </label>
        </div>

        <div class="mpl-skill-inputs-row">
          <input
            v-model="skillIdea"
            type="text"
            style="flex: 1.45; min-width: 220px; height: 34px; font-size: 12.2px"
            placeholder="Nhập ý tưởng mới hoặc cách biến tấu mẫu đang chọn (VD: Review son kem lì cho nữ văn phòng, ánh sáng studio tự nhiên)..."
            @keydown.enter.prevent="runWorkbenchSkill('single')"
          />
          <input
            v-model="skillDialogue"
            type="text"
            style="flex: 0.9; min-width: 170px; height: 34px; font-size: 12px"
            placeholder="Lời thoại Tiếng Việt (Tùy chọn)..."
          />
          <button
            type="button"
            class="btn btn-primary btn-sm"
            style="height: 34px; font-weight: 800"
            :disabled="runningSkill"
            @click="runWorkbenchSkill('single')"
          >
            {{ runningSkill ? "⏳ Skill đang viết..." : "✨ Chạy Skill Viết Prompt" }}
          </button>
          <button
            type="button"
            class="btn btn-soft btn-sm"
            style="height: 34px; font-weight: 800"
            :disabled="runningSkill"
            @click="runWorkbenchSkill('consistent_scenes')"
          >
            🎬 Xuất Bộ SCENE Đồng Nhất
          </button>
        </div>

        <div class="mpl-active-editor-box">
          <div class="row" style="justify-content: space-between; gap: 8px">
            <div class="row" style="gap: 6px">
              <span style="font-size: 11.5px; font-weight: 800; color: var(--sk-accent-strong)">
                📝 Prompt Đang Xem / Đã Tạo Bằng Skill:
              </span>
              <span class="badge badge-accent">{{ activeTitleBadge }}</span>
              <button
                v-if="activeBaseTemplate"
                type="button"
                class="btn btn-sm"
                style="padding: 2px 7px; font-size: 11px"
                @click="clearBaseTemplate"
              >
                ✕ Bỏ mẫu gốc
              </button>
            </div>
            <div class="row" style="gap: 5px">
              <button
                type="button"
                class="btn btn-soft btn-sm"
                @click="copyText(activePromptText, '📋 Đã sao chép Prompt chuẩn Muse!')"
              >
                📋 Copy
              </button>
              <button
                type="button"
                class="btn btn-primary btn-sm"
                @click="pushPromptTextToStudio(activePromptText, 'batch')"
              >
                📥 Đưa Vào Tạo Video
              </button>
              <button
                type="button"
                class="btn btn-soft btn-sm"
                @click="pushPromptTextToStudio(activePromptText, 'consistent')"
              >
                🎞️ Video Đồng Nhất
              </button>
              <button
                type="button"
                class="btn btn-soft btn-sm"
                @click="pushPromptTextToStudio(activePromptText, 'images')"
              >
                🖼️ Tạo Ảnh AI
              </button>
            </div>
          </div>
          <textarea
            v-model="activePromptText"
            rows="4"
            spellcheck="false"
            style="font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 11.5px; line-height: 1.44; min-height: 78px"
            placeholder="Bấm [👁 Xem / Biến tấu] trên bất kỳ mẫu nào bên dưới hoặc nhập ý tưởng rồi bấm [✨ Chạy Skill Viết Prompt]..."
          />
        </div>
      </div>

      <!-- ZONE 2: SEARCH, FILTERS, TOPIC TABS & BULK SELECTION -->
      <div class="mpl-filter-toolbar">
        <div class="row" style="gap: 7px">
          <input
            v-model="searchQuery"
            type="text"
            style="flex: 1; min-width: 220px; height: 32px; font-size: 12px"
            placeholder="🔍 Tìm nhanh trong Kho 126 mẫu (VD: selfie, biến hình, vũ đạo, POV, retro 1994, FPV, son môi, poster)..."
          />
          <div class="row" style="gap: 5px">
            <button
              type="button"
              class="mpl-topic-pill"
              :class="{ active: kindFilter === 'all' }"
              @click="kindFilter = 'all'"
            >
              Tất cả ({{ allPrompts.length }})
            </button>
            <button
              type="button"
              class="mpl-topic-pill"
              :class="{ active: kindFilter === 'video' }"
              @click="kindFilter = 'video'"
            >
              🎬 Video ({{ videoCount }})
            </button>
            <button
              type="button"
              class="mpl-topic-pill"
              :class="{ active: kindFilter === 'image' }"
              @click="kindFilter = 'image'"
            >
              🖼️ Ảnh AI ({{ imageCount }})
            </button>
            <button
              type="button"
              class="mpl-topic-pill"
              :class="{ active: kindFilter === 'first_frame' }"
              @click="kindFilter = 'first_frame'"
            >
              🔒 Khóa Ảnh Đầu ({{ firstFrameCount }})
            </button>
          </div>
          <select v-model="ratioFilter" style="width: 142px; height: 32px; padding: 2px 6px; font-weight: 700">
            <option value="all">📐 Mọi tỉ lệ</option>
            <option value="9:16">9:16 Dọc</option>
            <option value="16:9">16:9 Ngang</option>
            <option value="other">1:1 · 4:3 · 3:4</option>
          </select>
          <button type="button" class="btn btn-soft btn-sm" :disabled="loadingLib" @click="loadLibrary">
            ↻ Tải lại
          </button>
        </div>

        <div class="mpl-topic-pills">
          <button
            type="button"
            class="mpl-topic-pill"
            :class="{ active: topicFilter === 'all' }"
            @click="topicFilter = 'all'"
          >
            🔥 Tất cả chủ đề ({{ allPrompts.length }})
          </button>
          <button
            v-for="tp in topics"
            :key="tp.id"
            type="button"
            class="mpl-topic-pill"
            :class="{ active: topicFilter === tp.id }"
            @click="topicFilter = tp.id"
          >
            {{ tp.label }} ({{ tp.count }})
          </button>
        </div>

        <div class="mpl-bulk-selection-bar">
          <div class="row" style="gap: 6px">
            <span style="font-size: 11.5px; font-weight: 800">
              Đang hiển thị <strong>{{ filteredPrompts.length }}</strong> mẫu · Đã tích chọn:
              <strong style="color: var(--sk-accent-strong)">{{ selectedSlugs.size }}</strong>
            </span>
            <button type="button" class="btn btn-soft btn-sm" @click="selectAllFiltered">
              ☑ Chọn tất cả đang lọc
            </button>
            <button type="button" class="btn btn-sm" @click="clearSelection">☐ Bỏ chọn</button>
          </div>
          <div class="row" style="gap: 6px">
            <button type="button" class="btn btn-soft btn-sm" @click="copySelectedPrompts">
              📋 Copy Đã Chọn
            </button>
            <button type="button" class="btn btn-primary btn-sm" @click="pushSelectedToStudio('batch')">
              📥 Đẩy Đã Chọn ➔ Tạo Video Hàng Loạt
            </button>
            <button type="button" class="btn btn-soft btn-sm" @click="pushSelectedToStudio('consistent')">
              🎞️ Đẩy ➔ Video Đồng Nhất
            </button>
            <button type="button" class="btn btn-soft btn-sm" @click="pushSelectedToStudio('images')">
              🖼️ Đẩy ➔ Tạo Ảnh AI
            </button>
          </div>
        </div>
      </div>

      <!-- ZONE 3: VISUAL GALLERY CARDS GRID -->
      <div v-if="loadingLib" class="card empty-state">⏳ Đang tải Kho 126 Prompt Mẫu Muse...</div>
      <div v-else-if="filteredPrompts.length === 0" class="card empty-state">
        Không tìm thấy mẫu Prompt nào phù hợp bộ lọc hiện tại.
      </div>
      <div v-else class="mpl-cards-grid">
        <div
          v-for="item in filteredPrompts"
          :key="item.slug"
          class="mpl-card"
          :class="{
            'is-selected': selectedSlugs.has(item.slug),
            'is-active-template': activeBaseTemplate?.slug === item.slug,
          }"
        >
          <div class="mpl-card-thumb-wrap" @click="inspectTemplate(item)">
            <img
              v-if="item.thumbUrl || item.thumb"
              :src="mediaUrl(item.thumbUrl || item.thumb || '')"
              :alt="item.titleVi || item.titleEn"
              loading="lazy"
            />
            <div v-else class="mpl-card-thumb-placeholder">
              {{ item.kind === "image" ? "🖼️" : "🎬" }}
            </div>
            <input
              type="checkbox"
              class="mpl-card-chk"
              :checked="selectedSlugs.has(item.slug)"
              @click.stop
              @change="toggleSelect(item.slug)"
            />
            <div class="mpl-card-badges">
              <span class="mpl-badge" :class="item.kind === 'image' ? 'kind-image' : 'kind-video'">
                {{ item.kind === "image" ? "🖼️ Ảnh" : `🎞️ ${item.duration || "10s"}` }}
              </span>
              <span v-if="item.ratio" class="mpl-badge">{{ item.ratio }}</span>
              <span v-if="item.hasFirstFrameLock || item.firstFrameLock" class="mpl-badge first-frame">
                🔒 Ảnh 1
              </span>
            </div>
          </div>

          <div class="mpl-card-body">
            <div class="mpl-card-topic">
              {{ item.topicIcon ? `${item.topicIcon} ` : "" }}{{ item.topicTitleVi || item.topicLabel || "Mẫu Muse" }}
            </div>
            <div class="mpl-card-title-vi" :title="item.titleVi || item.titleEn">
              {{ item.titleVi || item.titleEn }}
            </div>
            <div v-if="item.titleEn" class="mpl-card-title-en" :title="item.titleEn">
              {{ item.titleEn }}
            </div>
            <div class="mpl-card-snippet" :title="item.promptEn || item.prompt">
              {{ (item.promptEn || item.prompt || "").slice(0, 140) }}
            </div>
            <div class="mpl-card-actions">
              <button type="button" class="btn btn-soft btn-sm" style="flex: 1" @click="inspectTemplate(item)">
                👁 Xem / Skill
              </button>
              <button
                type="button"
                class="btn btn-soft btn-sm"
                title="Sao chép Prompt"
                @click="copyText(item.promptEn || item.prompt || '', `📋 Đã sao chép mẫu: ${item.titleVi}`)"
              >
                📋
              </button>
              <button
                v-if="item.thumbUrl || item.thumb"
                type="button"
                class="btn btn-soft btn-sm"
                title="Xem ảnh minh họa"
                @click="openThumbPreview(item)"
              >
                🔍
              </button>
              <button
                type="button"
                class="btn btn-success btn-sm"
                @click="pushPromptTextToStudio(item.promptEn || item.prompt || '', item.kind === 'image' ? 'images' : 'batch')"
              >
                ⬇ Dùng
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- ==================== EXTENDED SKILLS ROW ==================== -->
    <div class="skill-upcoming-section">
      <div class="skill-upcoming-header">
        <span>🚀 CÁC BỘ SKILL + CHATBOT MỞ RỘNG TRÊN MEGA TOOL MUSE</span>
        <span class="skill-upcoming-sub">Tất cả bộ Skill nâng cao đều được tích hợp sẵn và sẵn sàng chạy</span>
      </div>
      <div class="skill-upcoming-grid">
        <div class="card skill-mini-card">
          <div class="skill-mini-top">
            <span class="skill-mini-title">🎬 Skill Chatbot Xây Kênh Thương Hiệu &amp; Viral Story</span>
            <span class="skill-badge-ready">✅ Đã tích hợp</span>
          </div>
          <p class="skill-mini-desc">
            Tự động hóa chuỗi kịch bản kể chuyện, nhân vật nhất quán nhiều tập &amp; kéo tương tác tự nhiên cho kênh TikTok / Reels / YouTube Shorts.
          </p>
          <div class="skill-mini-footer">
            <button type="button" class="btn btn-soft btn-sm" @click="activateStorySkill">
              ⚡ Nạp Skill Kể Chuyện Viral
            </button>
            <button type="button" class="btn btn-soft btn-sm" @click="navigateToView('consistent')">
              🎞️ Mở Video Đồng Nhất
            </button>
          </div>
        </div>

        <div class="card skill-mini-card">
          <div class="skill-mini-top">
            <span class="skill-mini-title">🎯 Skill Thiết Kế Kịch Bản Theo Ngành Hàng (Custom Skill)</span>
            <span class="skill-badge-ready">✨ Tùy biến ngay</span>
          </div>
          <p class="skill-mini-desc">
            Tùy chỉnh bộ Skill + Chatbot Muse.ai theo sản phẩm, phong cách thương hiệu, lời thoại Tiếng Việt và quy trình vận hành đội ngũ của bạn.
          </p>
          <div class="skill-mini-footer">
            <button type="button" class="btn btn-soft btn-sm" @click="scrollToWorkbench">
              ⚡ Tùy Biến Skill 6 Tầng
            </button>
            <button type="button" class="btn btn-soft btn-sm" @click="navigateToView('chat')">
              ✨ Mở Trợ Lý Kịch Bản AI
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- ==================== MODALS ==================== -->
    <MusePromptLibraryModal
      :open="promptLibModalOpen"
      target-studio="batch"
      @close="promptLibModalOpen = false"
      @push-prompts="onModalPushPrompts"
    />

    <MediaPreviewModal
      :open="previewModal.open"
      :title="previewModal.title"
      :src="previewModal.src"
      :is-video="false"
      @close="previewModal.open = false"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import MediaPreviewModal from "../components/MediaPreviewModal.vue";
import MusePromptLibraryModal from "../components/MusePromptLibraryModal.vue";
import {
  resolveCanonicalViewKey,
  useAppState,
  type CanonicalViewKey,
} from "../composables/useAppState";
import { useStudioApi } from "../composables/useStudioApi";
import type { MusePromptItem } from "../types/batch";
import "../styles/skills.css";

interface IndustryPreset {
  id: string;
  label: string;
  skillId: string;
  idea: string;
  dialogue: string;
}

const INDUSTRY_PRESETS: IndustryPreset[] = [
  {
    id: "fashion",
    label: "👗 Thời trang",
    skillId: "muse_outfit_transition",
    idea: "Lookbook thời trang nữ trẻ trung, biến hình 2 bộ outfit dạo phố sang chảnh chuẩn khung hình 9:16",
    dialogue: "Một chiếc váy tôn dáng mặc đi làm hay đi chơi đều siêu xinh luôn nha!",
  },
  {
    id: "beauty",
    label: "💄 Mỹ phẩm & Làm đẹp",
    skillId: "muse_selfie_pov_vlog",
    idea: "Review cận cảnh son kem lì và serum dưỡng da ánh sáng tự nhiên, quay one-take POV chân thực",
    dialogue: "Chất son mịn lì không khô môi, đánh lên sáng bừng cả gương mặt luôn!",
  },
  {
    id: "home",
    label: "🏠 Gia dụng thông minh",
    skillId: "muse_native_video",
    idea: "Video Affiliate giới thiệu nồi chiên không dầu thông minh, cận cảnh món ăn giòn rụm và mở khay test thực tế",
    dialogue: "Từ ngày có em nồi chiên này, nấu cơm mỗi tối nhanh gọn hẳn mà không dầu mỡ!",
  },
  {
    id: "mom_baby",
    label: "👶 Mẹ & Bé",
    skillId: "muse_selfie_pov_vlog",
    idea: "Mẹ bỉm review máy hâm sữa cầm tay tiện lợi trong phòng sáng ấm áp, phong cách chia sẻ gần gũi",
    dialogue: "Mẹ bỉm nào hay đưa bé ra ngoài nhất định phải sắm ngay em máy hâm sữa này!",
  },
  {
    id: "tech",
    label: "📱 Công nghệ & Phụ kiện",
    skillId: "muse_native_video",
    idea: "Mở hộp tai nghe không dây chống ồn trên bàn làm việc tối giản, quay cận cảnh chi tiết sản phẩm sắc nét",
    dialogue: "Thiết kế nhỏ gọn, chống ồn cực êm mà pin dùng cả tuần mới phải sạc!",
  },
  {
    id: "fnb",
    label: "🍜 F&B / Đồ ăn",
    skillId: "muse_native_video",
    idea: "Quay cận cảnh đồ ăn vặt giòn rụm, rót sốt hấp dẫn, chuyển động 1x siêu thực kích thích vị giác",
    dialogue: "Nhìn miếng sốt óng ánh thế này thôi là đã thấy thèm không chịu nổi rồi!",
  },
  {
    id: "health",
    label: "💊 Sức khỏe",
    skillId: "muse_selfie_pov_vlog",
    idea: "Chia sẻ thói quen pha trà thảo mộc detox buổi sáng bên cửa sổ nắng nhẹ, phong cách sống khỏe",
    dialogue: "Mỗi sáng một ly thảo mộc thanh mát giúp cơ thể nhẹ nhàng và tỉnh táo cả ngày!",
  },
  {
    id: "ecom",
    label: "🛍️ TikTok / Shopee / FB",
    skillId: "muse_native_image",
    idea: "Ảnh quảng cáo sản phẩm TMĐT siêu thực đặt trên bục đá tối giản, ánh sáng studio cao cấp",
    dialogue: "",
  },
];

const { request, mediaUrl } = useStudioApi();
const { dynamicMenus, setActiveTab, pushToast, ensureStudioBaseUrl } = useAppState();

const workbenchSectionRef = ref<HTMLElement | null>(null);
const promptLibModalOpen = ref(false);
const previewModal = ref({ open: false, title: "", src: "" });

const loadingLib = ref(false);
const allPrompts = ref<MusePromptItem[]>([]);
const selectedSlugs = ref<Set<string>>(new Set());

const selectedIndustryId = ref<string>("");
const quickChatInput = ref("");
const lastChatbotQuery = ref("");
const lastChatbotOutput = ref("");

const skillId = ref("muse_native_video");
const skillRatio = ref("9:16");
const skillDuration = ref("10s");
const lockFirstFrame = ref(true);
const skillIdea = ref("");
const skillDialogue = ref("");
const runningSkill = ref(false);

const activeBaseTemplate = ref<MusePromptItem | null>(null);
const activePromptText = ref("");
const activeTitleBadge = ref("Chưa chọn mẫu (Bấm vào mẫu bên dưới hoặc chạy Skill ở trên)");

const searchQuery = ref("");
const kindFilter = ref<"all" | "video" | "image" | "first_frame">("all");
const ratioFilter = ref<"all" | "9:16" | "16:9" | "other">("all");
const topicFilter = ref("all");

const videoCount = computed(() => allPrompts.value.filter((p) => p.kind !== "image").length);
const imageCount = computed(() => allPrompts.value.filter((p) => p.kind === "image").length);
const firstFrameCount = computed(
  () => allPrompts.value.filter((p) => Boolean(p.hasFirstFrameLock ?? p.firstFrameLock)).length
);

const topics = computed(() => {
  const map = new Map<string, { id: string; label: string; count: number }>();
  for (const p of allPrompts.value) {
    const id = p.topicSlug || p.topic || "other";
    const icon = p.topicIcon ? `${p.topicIcon} ` : "";
    const label = `${icon}${p.topicTitleVi || p.topicLabel || p.topic || "Khác"}`;
    const prev = map.get(id);
    if (prev) prev.count += 1;
    else map.set(id, { id, label, count: 1 });
  }
  return Array.from(map.values());
});

const filteredPrompts = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  return allPrompts.value.filter((p) => {
    const isFirstFrame = Boolean(p.hasFirstFrameLock ?? p.firstFrameLock);
    const topicKey = p.topicSlug || p.topic || "other";
    if (kindFilter.value === "video" && p.kind === "image") return false;
    if (kindFilter.value === "image" && p.kind !== "image") return false;
    if (kindFilter.value === "first_frame" && !isFirstFrame) return false;
    if (topicFilter.value !== "all" && topicKey !== topicFilter.value) return false;
    if (ratioFilter.value === "9:16" && p.ratio !== "9:16") return false;
    if (ratioFilter.value === "16:9" && p.ratio !== "16:9") return false;
    if (ratioFilter.value === "other" && (p.ratio === "9:16" || p.ratio === "16:9")) return false;
    if (q) {
      const hay = [
        p.titleVi || "",
        p.titleEn || "",
        p.slug || "",
        p.promptEn || "",
        p.topicTitleVi || p.topicLabel || "",
        ...(p.tagsVi || []),
        ...(p.tagsEn || []),
        ...(p.tags || []),
      ]
        .join(" ")
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
});

async function loadLibrary() {
  loadingLib.value = true;
  try {
    await ensureStudioBaseUrl();
    const res = await request<{ prompts?: MusePromptItem[]; items?: MusePromptItem[] }>(
      "/admin/muse-prompts/library"
    );
    if (res.ok && res.data) {
      allPrompts.value = res.data.items || res.data.prompts || [];
    }
  } finally {
    loadingLib.value = false;
  }
}

function applyIndustryPreset(ind: IndustryPreset) {
  selectedIndustryId.value = ind.id;
  skillId.value = ind.skillId;
  skillIdea.value = ind.idea;
  skillDialogue.value = ind.dialogue;
  quickChatInput.value = ind.idea;
  pushToast(`⚡ Đã nạp gợi ý ngành hàng ${ind.label}! Bấm [✨ Tạo Prompt] để chạy Skill.`, "info");
}

function activateStorySkill() {
  skillId.value = "muse_fpv_cinematic";
  skillIdea.value =
    "Chuỗi kịch bản kể chuyện thương hiệu nhân vật đồng nhất, góc máy điện ảnh 24fps, ánh sáng tự nhiên kéo tương tác TikTok / Reels";
  scrollToWorkbench();
  pushToast("🎬 Đã nạp Skill Kể Chuyện Viral Story vào Bàn Làm Việc!", "info");
}

function scrollToWorkbench() {
  workbenchSectionRef.value?.scrollIntoView({ behavior: "smooth", block: "start" });
}

function inspectTemplate(item: MusePromptItem) {
  activeBaseTemplate.value = item;
  activePromptText.value = item.promptEn || item.prompt || "";
  activeTitleBadge.value = `${item.titleVi || item.titleEn} (${item.ratio || "9:16"})`;
  if (item.ratio && ["9:16", "16:9", "1:1", "4:3", "3:4"].includes(item.ratio)) {
    skillRatio.value = item.ratio;
  }
  scrollToWorkbench();
  pushToast(`👁 Đã nạp mẫu [${item.titleVi}] lên khung xem & biến tấu Skill!`, "info");
}

function clearBaseTemplate() {
  activeBaseTemplate.value = null;
  activeTitleBadge.value = "Chưa chọn mẫu (Viết từ ý tưởng mới)";
}

function openThumbPreview(item: MusePromptItem) {
  const raw = item.thumbUrl || item.thumb || "";
  if (!raw) return;
  previewModal.value = {
    open: true,
    title: item.titleVi || item.titleEn || "Ảnh minh họa Prompt",
    src: mediaUrl(raw),
  };
}

function toggleSelect(slug: string) {
  const next = new Set(selectedSlugs.value);
  if (next.has(slug)) next.delete(slug);
  else next.add(slug);
  selectedSlugs.value = next;
}

function selectAllFiltered() {
  const next = new Set(selectedSlugs.value);
  for (const it of filteredPrompts.value) next.add(it.slug);
  selectedSlugs.value = next;
  pushToast(`☑ Đã tích chọn ${next.size} mẫu Prompt!`, "info");
}

function clearSelection() {
  selectedSlugs.value = new Set();
}

async function copyText(text: string, msg = "📋 Đã sao chép vào clipboard!") {
  const clean = String(text || "").trim();
  if (!clean) {
    pushToast("Nội dung đang trống!", "error");
    return;
  }
  await window.megaToolApi.copyText(clean);
  pushToast(msg, "success");
}

async function copySelectedPrompts() {
  const picked = allPrompts.value.filter((it) => selectedSlugs.value.has(it.slug));
  if (!picked.length) {
    pushToast("Hãy tích chọn ít nhất 1 mẫu Prompt trước!", "error");
    return;
  }
  const joined = picked.map((it) => it.promptEn || it.prompt || "").filter(Boolean).join("\n\n");
  await copyText(joined, `📋 Đã sao chép ${picked.length} mẫu Prompt đã chọn!`);
}

async function runQuickChatbot(targetFormat: "single" | "consistent_scenes") {
  const idea = quickChatInput.value.trim() || skillIdea.value.trim();
  if (!idea) {
    pushToast("Vui lòng nhập tên sản phẩm hoặc ý tưởng video Affiliate!", "error");
    return;
  }
  lastChatbotQuery.value = `"${idea}"`;
  runningSkill.value = true;
  try {
    const res = await request<{ ok?: boolean; prompt?: string }>("/admin/muse-prompts/apply-skill", {
      method: "POST",
      body: {
        skillId: skillId.value,
        basePromptSlug: activeBaseTemplate.value?.slug || "",
        aspectRatio: skillRatio.value,
        duration: skillDuration.value,
        idea,
        dialogue: skillDialogue.value.trim(),
        hasReferenceImage: lockFirstFrame.value,
        targetFormat,
        sceneCount: 4,
      },
    });
    if (res.ok && res.data?.prompt) {
      lastChatbotOutput.value = res.data.prompt;
      activePromptText.value = res.data.prompt;
      activeTitleBadge.value =
        targetFormat === "consistent_scenes"
          ? `🎬 Bộ SCENE Đồng Nhất (${skillRatio.value} · ${skillDuration.value})`
          : `✨ Prompt Skill Muse 6 Tầng (${skillRatio.value} · ${skillDuration.value})`;
      pushToast("✨ Chatbot Skill Muse 6 Tầng đã viết xong Prompt!", "success");
    }
  } finally {
    runningSkill.value = false;
  }
}

async function runWorkbenchSkill(targetFormat: "single" | "consistent_scenes") {
  if (!skillIdea.value.trim() && !activeBaseTemplate.value && !skillDialogue.value.trim()) {
    pushToast("Hãy nhập ý tưởng hoặc chọn 1 mẫu Prompt bên dưới để áp dụng Skill!", "error");
    return;
  }
  runningSkill.value = true;
  try {
    const res = await request<{ ok?: boolean; prompt?: string }>("/admin/muse-prompts/apply-skill", {
      method: "POST",
      body: {
        skillId: skillId.value,
        basePromptSlug: activeBaseTemplate.value?.slug || "",
        aspectRatio: skillRatio.value,
        duration: skillDuration.value,
        idea: skillIdea.value.trim(),
        dialogue: skillDialogue.value.trim(),
        hasReferenceImage: lockFirstFrame.value,
        targetFormat,
        sceneCount: 4,
      },
    });
    if (res.ok && res.data?.prompt) {
      activePromptText.value = res.data.prompt;
      lastChatbotOutput.value = res.data.prompt;
      if (skillIdea.value.trim()) {
        lastChatbotQuery.value = `"${skillIdea.value.trim()}"`;
      }
      activeTitleBadge.value =
        targetFormat === "consistent_scenes"
          ? `🎬 Bộ SCENE Đồng Nhất (${skillRatio.value} · ${skillDuration.value})`
          : `✨ Prompt Skill Muse 6 Tầng (${skillRatio.value} · ${skillDuration.value})`;
      pushToast(
        targetFormat === "consistent_scenes"
          ? "🎬 Đã xuất trọn bộ SCENE Đồng Nhất! Bạn có thể Copy hoặc Đưa vào Video Đồng Nhất."
          : "✨ Skill Muse 6 Tầng đã viết xong Prompt!",
        "success"
      );
    }
  } finally {
    runningSkill.value = false;
  }
}

function navigateToView(canonical: CanonicalViewKey): boolean {
  const menu = dynamicMenus.value.find((m) => resolveCanonicalViewKey(m.menu_code) === canonical);
  if (menu) {
    setActiveTab(menu.menu_code);
    return true;
  }
  return false;
}

async function pushPromptTextToStudio(text: string, target: "batch" | "consistent" | "images") {
  const clean = String(text || "").trim();
  if (!clean) {
    pushToast("Khung Prompt đang trống!", "error");
    return;
  }
  await window.megaToolApi.copyText(clean);

  if (target === "batch") {
    const prev = localStorage.getItem("mtm_bulk_lines_text") || "";
    const singleLine = clean.replace(/\s*\n+\s*/g, " ");
    localStorage.setItem("mtm_bulk_lines_text", prev ? `${prev}\n${singleLine}` : singleLine);
    localStorage.setItem("mtm_prompt_panel_mode", "lines");
  }

  const navigated = navigateToView(target);
  const labelMap = {
    batch: "Bảng Tạo Video Hàng Loạt",
    consistent: "Video Đồng Nhất",
    images: "Tạo Ảnh AI",
  };
  if (navigated) {
    pushToast(`✅ Đã copy & chuyển Prompt sang ${labelMap[target]}!`, "success");
  } else {
    pushToast(`📋 Đã copy Prompt vào clipboard (sẵn sàng dán vào ${labelMap[target]})!`, "success");
  }
}

async function pushSelectedToStudio(target: "batch" | "consistent" | "images") {
  const picked = allPrompts.value.filter((it) => selectedSlugs.value.has(it.slug));
  if (!picked.length) {
    pushToast("Hãy tích chọn ít nhất 1 mẫu Prompt ở lưới bên dưới trước!", "error");
    return;
  }
  const lines = picked.map((it) => (it.promptEn || it.prompt || "").replace(/\s*\n+\s*/g, " ")).filter(Boolean);
  await window.megaToolApi.copyText(lines.join("\n"));

  if (target === "batch") {
    const prev = localStorage.getItem("mtm_bulk_lines_text") || "";
    localStorage.setItem("mtm_bulk_lines_text", prev ? `${prev}\n${lines.join("\n")}` : lines.join("\n"));
    localStorage.setItem("mtm_prompt_panel_mode", "lines");
  }

  const navigated = navigateToView(target);
  pushToast(
    navigated
      ? `✅ Đã đẩy ${picked.length} mẫu Prompt sang mục đã chọn!`
      : `📋 Đã sao chép ${picked.length} mẫu Prompt vào clipboard!`,
    "success"
  );
}

function onModalPushPrompts(payload: {
  target: "batch" | "consistent" | "images";
  items: MusePromptItem[];
}) {
  const lines = payload.items
    .map((it) => (it.promptEn || it.prompt || "").trim())
    .filter(Boolean);
  if (!lines.length) return;
  if (lines.length === 1) {
    pushPromptTextToStudio(lines[0], payload.target);
  } else {
    const joined = lines.map((l) => l.replace(/\s*\n+\s*/g, " ")).join("\n");
    pushPromptTextToStudio(joined, payload.target);
  }
}

onMounted(loadLibrary);
</script>
