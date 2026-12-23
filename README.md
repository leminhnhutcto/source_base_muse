# Mega Tool Muse v1.0.0

Ứng dụng Desktop tự động hóa tạo Video AI, Video Đồng Nhất, Ảnh AI, Clone Giọng Nói AI và Xây Kênh TikTok, xây dựng trên kiến trúc **Electron 35 + Node.js/TypeScript + Vue 3 + Vite + SQLite (`sql.js`) + Strapi v5 Multi-App Auth**.

---

## 1. Cấu trúc dự án

```text
new_project/
├── package.json                    # Scripts dev/build/dist, Electron Fuses, asarUnpack
├── .env / .env.example             # Ghi đè cấu hình Dev (KHÔNG đóng gói vào bản thương mại)
├── assets/                         # Icon ứng dụng, muse-thumbs, updater.html
├── scripts/                        # dev-electron, copy-core, obfuscate-backend, compile-bytecode, after-pack
├── tools/                          # Vieneu TTS worker, clone-video-skill, fonts phụ đề
├── extension/                      # Extension hỗ trợ lấy cookie
├── backend/                        # Electron Main Process (TypeScript -> dist-backend/)
│   └── src/
│       ├── main.ts                 # Khởi tạo app, lockDownWindow (production), updater window
│       ├── preload.ts              # contextBridge -> window.megaToolApi
│       ├── config/app.config.ts    # APP_CODE, STRAPI_URL, GOOGLE_CLIENT_ID
│       ├── api/                    # ipc-router.ts + routes (auth, update, settings, studio)
│       └── services/               # auth, db (sql.js), menu, notice, update, muse-runtime + core/ (22 modules)
└── frontend/                       # Renderer Process (Vue 3 + Vite + TypeScript -> dist-frontend/)
    └── src/
        ├── App.vue                 # Layout chính + VIEW_MAP ánh xạ menu_code -> View
        ├── composables/            # useAuthStore, useAppState, useStudioApi
        ├── components/             # SidebarNav, AuthLoginModal, ConnectionStatusBar, WelcomeModal, SystemAlertModal
        └── views/                  # 15 màn hình nghiệp vụ
```

---

## 2. Danh sách Menu động trên Strapi (`menu_code`)

Vì bảng `Menu` trên Strapi dùng chung cho nhiều ứng dụng, tất cả `menu_code` của **Mega Tool Muse** sử dụng hậu tố theo app (`-muse-ai` hoặc `-muse`) để tránh trùng lặp.

| # | Tên chức năng | `menu_code` chuẩn trên Strapi | Alias được hỗ trợ thêm | Component Vue |
| :-: | :--- | :--- | :--- | :--- |
| 1 | Sản xuất hàng loạt | `batch-muse-ai` | `batch-muse`, `bulk-muse-ai`, `video-batch-muse-ai` | `BatchView.vue` |
| 2 | Video Đồng Nhất | `consistent-muse-ai` | `consistent-muse`, `story-muse-ai` | `ConsistentView.vue` |
| 3 | Tạo Ảnh AI | `image-muse-ai` | `image-muse`, `images-muse-ai`, `images-muse` | `ImagesView.vue` |
| 4 | Ních Muse.ai | `accounts-muse-ai` | `account-muse-ai`, `accounts-muse` | `AccountsView.vue` |
| 5 | SKILL + CHATBOT | `skills-muse-ai` | `skill-muse-ai`, `skills-muse` | `SkillsView.vue` |
| 6 | Tự Động Đăng Page Hàng Loạt | `autopost-muse-ai` | `auto-post-muse-ai`, `autopost-muse` | `AutopostView.vue` |
| 7 | Xây Kênh - Đăng TikTok Tự Động | `tiktok-muse-ai` | `tiktok-channel-muse-ai`, `tiktok-muse` | `TiktokView.vue` |
| 8 | Chat & Kịch bản AI | `chat-muse-ai` | `script-muse-ai`, `chat-muse` | `ChatView.vue` |
| 9 | Tải Link Video | `links-muse-ai` | `link-muse-ai`, `clone-muse-ai`, `links-muse` | `LinksView.vue` |
| 10 | Clone Giọng Nói AI | `vieneu-muse-ai` | `voice-muse-ai`, `tts-muse-ai`, `vieneu-muse` | `VieneuView.vue` |
| 11 | Thư Mục Lưu Video Đã Tạo | `media-muse-ai` | `library-muse-ai`, `media-muse` | `MediaView.vue` |
| 12 | Hướng dẫn sử dụng | `guide-muse-ai` | `docs-muse-ai`, `guide-muse` | `GuideView.vue` |
| 13 | Giải Phóng Bộ Nhớ RAM | `memory-muse-ai` | `ram-muse-ai`, `memory-muse` | `MemoryView.vue` |
| 14 | Nhật ký & Tiến trình | `tasks-muse-ai` | `task-muse-ai`, `logs-muse-ai`, `tasks-muse` | `TasksView.vue` |
| 15 | Cổng API & Cài đặt | `api-muse-ai` | `settings-muse-ai`, `api-muse` | `ApiSettingsView.vue` |

> **Ghi chú cấu hình trên Strapi AdminCP**:
> - Gắn relation `app` vào bản ghi `AppManager` khớp với `APP_CODE` trong `backend/src/config/app.config.ts`.
> - `type = Default` (hoặc `0`): luôn hiển thị cho mọi gói.
> - `type = Custom` (hoặc `1`): chỉ hiển thị cho các gói được gắn trong relation `packages`.
> - Hỗ trợ thêm các field UI: `sort`, `icon`, `subText`, `isNew`.
> - Hàm `resolveCanonicalViewKey()` trong `frontend/src/composables/useAppState.ts` tự động nhận diện cả đuôi `-muse-ai`, `-muse`, `-mega-tool-muse`, tiền tố `muse-ai-`, `muse-`, không phân biệt hoa/thường và `-`/`_`.

---

## 3. Cơ chế Xác thực (Strapi Auth)

- **Đăng nhập**: Google OAuth 2.0 Loopback Desktop (`127.0.0.1` random port) → `POST /api/auth/google-desktop`.
- **Verify Token**: `lease_token` (JWT) được xác minh chữ ký số **Ed25519 (`EdDSA`)** bằng `jose.jwtVerify` với `LICENSE_PUBLIC_KEY` nhúng cứng trong `backend/src/services/auth.service.ts` + đối chiếu `hwid` thiết bị.
- **Heartbeat**: Định kỳ mỗi `60s` gọi `POST /api/auth/refresh-lease`.
  - Nếu bị thu hồi (`401/403/404`): chuyển `REVOKED`, tự dừng toàn bộ worker/Chrome/daemon và yêu cầu thoát app.
  - Nếu mất mạng lúc đang dùng: chuyển `RUNTIME_OFFLINE`, khóa thực thi tác vụ (2 lớp FE `guardRunnableTask()` + BE `auth.ensureTaskRunnable()`), tự thử lại mỗi `12s`.

---

## 4. Lệnh phát triển & đóng gói

```bash
# Cài đặt dependencies
npm install

# Chạy phát triển (Vite + Watch TS + Electron DevTools)
npm run serve

# Build bản phát hành đầy đủ bảo mật (Vite Obfuscator + TS + Obfuscate BE + Bytenode .jsc)
npm run build

# Đóng gói thương mại (kèm asarmor + đồng bộ SHA-256 + Electron Fuses)
npm run dist:win
npm run dist:mac
```

> Trước khi chạy `npm run dist:win` / `npm run dist:mac`, nhớ cập nhật `APP_CODE` và `STRAPI_URL` sang domain VPS production trong `backend/src/config/app.config.ts`.
