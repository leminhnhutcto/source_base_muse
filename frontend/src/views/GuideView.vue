<template>
  <div>
    <div class="card">
      <div class="card-title" style="margin-bottom: 8px">Hướng dẫn sử dụng Mega Tool Muse v1.0.0</div>
      <div class="card-sub">Quy trình chuẩn từ đăng nhập, kết nối tài khoản Muse.ai cho đến xuất bản video tự động.</div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-title" style="margin-bottom: 8px">1. Xác thực &amp; Phân quyền Menu</div>
        <ul style="margin: 0; padding-left: 18px; color: var(--text-muted); line-height: 1.7">
          <li>Đăng nhập bằng tài khoản Google đã đăng ký trên hệ thống.</li>
          <li>Các tính năng hiển thị ở thanh bên được đồng bộ tự động theo gói cước của bạn trên Strapi.</li>
          <li>Ứng dụng tự kiểm tra kết nối định kỳ mỗi 60 giây. Nếu mất mạng, các tác vụ mới sẽ tạm khóa cho đến khi kết nối lại.</li>
        </ul>
      </div>

      <div class="card">
        <div class="card-title" style="margin-bottom: 8px">2. Quy trình tạo Video AI hàng loạt</div>
        <ul style="margin: 0; padding-left: 18px; color: var(--text-muted); line-height: 1.7">
          <li>Vào mục <strong>Ních Muse.ai</strong> để thêm cookie hoặc đăng nhập bằng trình duyệt.</li>
          <li>Vào mục <strong>Cổng API &amp; Cài đặt</strong> để nhập Gemini API Key nếu dùng biên kịch / Clone Video AI.</li>
          <li>Vào <strong>Sản xuất hàng loạt</strong> hoặc <strong>Video Đồng Nhất</strong>, nhập prompt và bấm chạy.</li>
          <li>Xem và xuất video tại mục <strong>Thư Mục Lưu Video Đã Tạo</strong>.</li>
        </ul>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts"></script>
