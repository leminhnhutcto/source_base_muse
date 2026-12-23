export const APP_CONFIG = {
  /**
   * Mã app duy nhất khớp với cột `app_code` trên bảng AppManager của Strapi.
   * Cập nhật lại nếu bạn đặt tên mã khác trên Strapi AdminCP.
   */
  APP_CODE: "muse_ai",
  APP_NAME: "Mega Tool Muse",
  /**
   * URL Strapi mặc định (khi chạy dev có thể ghi đè qua .env;
   * khi build production nhớ đổi sang domain VPS Strapi thực tế).
   */
  STRAPI_URL: "http://127.0.0.1:1337",
  /**
   * Google OAuth 2.0 Desktop Client ID (khóa công khai, không chứa secret).
   */
  GOOGLE_CLIENT_ID:
    "601200115493-rqdk26i385c0perfru26vsj90nu0d9oi.apps.googleusercontent.com",
  /** 0 = hệ điều hành tự cấp cổng loopback ngẫu nhiên trên 127.0.0.1 */
  GOOGLE_CALLBACK_PORT: 0,
  /** Chu kỳ gửi heartbeat POST /api/auth/refresh-lease (giây) */
  AUTH_HEARTBEAT_SEC: 60,
  /** Cổng local HTTP server (chỉ bind 127.0.0.1) cho media stream & /v1/* API */
  LOCAL_API_PORT: 18638,
} as const;
