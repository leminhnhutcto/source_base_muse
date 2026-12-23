<template>
  <section class="guide-view">
    <div class="guide-hero-banner">
      <div>
        <h2>📖 Hướng dẫn sử dụng Mega Tool Muse cho người mới</h2>
        <p>
          Tài liệu ngắn gọn giúp bạn nắm nhanh chức năng của công cụ, những gì cần chuẩn bị, 4 bước vận hành cơ bản, ý
          nghĩa các thông số và cách xem kết quả.
        </p>
      </div>
      <div class="guide-hero-actions">
        <button type="button" class="btn btn-hero-soft btn-sm" @click="goToView('accounts')">
          ♙ Mở Ních Muse.ai
        </button>
        <button type="button" class="btn btn-primary btn-sm" @click="goToView('batch')">
          🎬 Bắt đầu Tạo Video
        </button>
      </div>
    </div>

    <div class="guide-grid-2">
      <!-- 1. Tool làm được gì -->
      <div class="guide-card">
        <div class="guide-card-head">
          <span class="guide-num-pill">1</span>
          <span>Tool làm được gì</span>
        </div>
        <ul class="guide-list">
          <li>
            <span class="guide-bullet">✓</span>
            <span>
              <strong>Sản xuất Video hàng loạt:</strong> Tạo nhiều video cùng lúc từ câu mô tả, danh sách mô tả theo
              dòng, ảnh sản phẩm hoặc link video mẫu.
            </span>
          </li>
          <li>
            <span class="guide-bullet">✓</span>
            <span>
              <strong>Video Đồng Nhất:</strong> Dựng chuỗi cảnh giữ đồng bộ nhân vật &amp; bối cảnh theo từng Ô trên bảng
              lưới và ghép thành 1 video dài cho phim hoặc YouTube.
            </span>
          </li>
          <li>
            <span class="guide-bullet">✓</span>
            <span>
              <strong>Tạo Ảnh AI hàng loạt:</strong> Tạo ảnh sản phẩm, nhân vật, bối cảnh độ phân giải 1K / 2K / 4K và
              chuyển sang bảng tạo video khi cần.
            </span>
          </li>
          <li>
            <span class="guide-bullet">✓</span>
            <span>
              <strong>Giọng đọc AI &amp; Quét link kênh:</strong> Lồng giọng đọc tiếng Việt / tiếng Anh hoặc giọng mẫu
              kèm nhạc nền; quét danh sách link video công khai từ một kênh.
            </span>
          </li>
        </ul>
      </div>

      <!-- 2. Cần chuẩn bị gì -->
      <div class="guide-card">
        <div class="guide-card-head">
          <span class="guide-num-pill">2</span>
          <span>Cần chuẩn bị gì trước khi chạy</span>
        </div>
        <ul class="guide-list">
          <li>
            <span class="guide-bullet">✓</span>
            <span><strong>Máy tính cài sẵn Google Chrome</strong> và có kết nối Internet ổn định.</span>
          </li>
          <li>
            <span class="guide-bullet">✓</span>
            <span>
              <strong>Tài khoản Muse.ai đang hoạt động:</strong> Dùng để đăng nhập trong mục <em>Ních Muse.ai</em> (kèm
              Proxy nếu khu vực mạng của bạn yêu cầu).
            </span>
          </li>
          <li>
            <span class="guide-bullet">✓</span>
            <span>
              <strong>Tư liệu đầu vào (tùy nhu cầu):</strong> Câu mô tả nội dung muốn tạo, ảnh sản phẩm / nhân vật / bối
              cảnh rõ nét (<code>.jpg</code>, <code>.png</code>) hoặc đường link video mẫu công khai.
            </span>
          </li>
        </ul>
      </div>
    </div>

    <!-- 3. Các bước để chạy -->
    <div class="guide-card">
      <div class="guide-card-head">
        <span class="guide-num-pill">3</span>
        <span>Các bước để chạy (4 bước cơ bản)</span>
      </div>
      <div class="guide-steps-grid">
        <div class="guide-step-box">
          <strong>Bước 1 · Thêm tài khoản</strong>
          <p>
            Mở mục <strong>Ních Muse.ai</strong>, bấm mở Chrome đăng nhập tài khoản (hoặc đăng nhập hàng loạt) cho đến
            khi trạng thái báo <strong>LIVE</strong>.
          </p>
        </div>
        <div class="guide-step-box">
          <strong>Bước 2 · Chọn mục tạo</strong>
          <p>
            Chọn <strong>Sản xuất hàng loạt</strong> (tạo video lẻ), <strong>Video Đồng Nhất</strong> (làm chuỗi cảnh /
            phim) hoặc <strong>Tạo Ảnh AI</strong>.
          </p>
        </div>
        <div class="guide-step-box">
          <strong>Bước 3 · Nhập mô tả &amp; thông số</strong>
          <p>
            Nhập nội dung mô tả, đính kèm ảnh minh họa (nếu cần), chọn tỉ lệ khung hình, thời lượng, độ phân giải và số
            luồng chạy song song.
          </p>
        </div>
        <div class="guide-step-box">
          <strong>Bước 4 · Chạy, Hủy hoặc Xóa</strong>
          <p>
            Bấm <strong>Chạy</strong> để bắt đầu. Nếu muốn dừng giữa chừng bấm <strong>⏹ Hủy Tạo</strong>; để dọn
            nhiều mục đã chọn bấm <strong>🗑 Xóa hàng loạt</strong>.
          </p>
        </div>
      </div>
    </div>

    <!-- 4. Mô tả những tham số người dùng cần nhập -->
    <div class="guide-card">
      <div class="guide-card-head">
        <span class="guide-num-pill">4</span>
        <span>Ý nghĩa các tham số cần nhập</span>
      </div>
      <div class="guide-table-scroll">
        <table class="guide-param-table">
          <thead>
            <tr>
              <th style="width: 210px">Tham số</th>
              <th>Mô tả ngắn gọn</th>
              <th style="width: 230px">Giá trị gợi ý cho người mới</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><strong>Mô tả nội dung (Prompt)</strong></td>
              <td>
                Câu chữ mô tả cảnh quay, hành động hoặc bức ảnh bạn muốn tạo. Mỗi dòng tương ứng 1 sản phẩm đầu ra khi
                dùng chế độ theo dòng.
              </td>
              <td>Viết ngắn gọn 1–3 câu rõ chủ thể, bối cảnh và chuyển động.</td>
            </tr>
            <tr>
              <td><strong>Ảnh đính kèm (NV · SP · BC)</strong></td>
              <td>
                Ảnh mẫu cho <em>Nhân vật</em>, <em>Sản phẩm</em> hoặc <em>Bối cảnh</em> để hình ảnh tạo ra bám sát mẫu
                thực tế.
              </td>
              <td>Chọn 1–3 ảnh rõ nét, đủ sáng, không bị che khuất.</td>
            </tr>
            <tr>
              <td><strong>Tỉ lệ khung hình</strong></td>
              <td>Kích thước chiều dọc / ngang của video hoặc ảnh.</td>
              <td><code>9:16</code> (TikTok / Reels), <code>16:9</code> (YouTube), <code>1:1</code> (Ảnh vuông).</td>
            </tr>
            <tr>
              <td><strong>Thời lượng</strong></td>
              <td>Độ dài của video cần xuất (từ 5 giây tới video ghép dài).</td>
              <td><code>15s</code> hoặc <code>30s</code> cho video ngắn.</td>
            </tr>
            <tr>
              <td><strong>Độ phân giải</strong></td>
              <td>Mức độ sắc nét của ảnh hoặc video xuất ra (<code>1K</code>, <code>2K</code>, <code>4K</code>).</td>
              <td><code>2K</code> (cân bằng giữa độ nét và thời gian tạo).</td>
            </tr>
            <tr>
              <td><strong>Giọng nói &amp; Nhạc nền</strong></td>
              <td>
                Chọn giọng đọc Nam/Nữ tiếng Việt, tiếng Anh, tắt lời thoại hoặc bật lồng giọng mẫu trong kho giọng.
              </td>
              <td><em>Nữ Tiếng Việt</em> hoặc <em>Không lời thoại</em> (chỉ nhạc/âm cảnh).</td>
            </tr>
            <tr>
              <td><strong>Số luồng chạy</strong></td>
              <td>Số tác vụ chạy song song cùng lúc (tương ứng với số tài khoản LIVE bạn có).</td>
              <td><code>2 – 4 luồng</code> để máy chạy nhẹ và ổn định.</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- 5. Ví dụ đơn giản & 6. Cách xem kết quả -->
    <div class="guide-grid-2">
      <div class="guide-card">
        <div class="guide-card-head">
          <span class="guide-num-pill">5</span>
          <span>Ví dụ đầu vào &amp; đầu ra đơn giản</span>
        </div>
        <div class="guide-example-pair">
          <div class="guide-io-box">
            <span class="guide-io-tag">Ví dụ Tạo Video · Đầu vào</span>
            <div>• <strong>Ảnh sản phẩm:</strong> <code>binh-giu-nhiet.jpg</code></div>
            <div>
              • <strong>Mô tả:</strong>
              <em>"Quay cận cảnh bình giữ nhiệt màu bạc đặt trên bàn gỗ cạnh cửa sổ buổi sáng, ánh nắng dịu nhẹ."</em>
            </div>
            <div>• <strong>Thông số:</strong> Tỉ lệ <code>9:16</code> · Thời lượng <code>15s</code> · Chất lượng <code>2K</code>.</div>
          </div>
          <div class="guide-io-box output">
            <span class="guide-io-tag">Ví dụ Tạo Video · Đầu ra</span>
            <div>• Trạng thái dòng chuyển sang <strong>✓ Hoàn tất</strong>.</div>
            <div>
              • Nhận được file video <code>.mp4</code> dọc <code>9:16</code> dài 15 giây, sắc nét 2K, hiển thị đúng mẫu
              bình giữ nhiệt trên bàn gỗ.
            </div>
          </div>
        </div>
        <div class="guide-example-pair">
          <div class="guide-io-box">
            <span class="guide-io-tag">Ví dụ Tạo Ảnh · Đầu vào</span>
            <div>
              • <strong>Mô tả:</strong>
              <em>"Ly cà phê sữa đá đặt trên bàn gỗ sáng tự nhiên, phông nền quán cà phê tối giản."</em>
            </div>
            <div>• <strong>Thông số:</strong> Tỉ lệ <code>1:1</code> · Chất lượng <code>2K</code>.</div>
          </div>
          <div class="guide-io-box output">
            <span class="guide-io-tag">Ví dụ Tạo Ảnh · Đầu ra</span>
            <div>
              • Nhận được file ảnh <code>.png</code> vuông <code>1:1</code> độ phân giải 2K, có thể tải ngay về máy hoặc
              bấm chuyển sang mục Tạo Video.
            </div>
          </div>
        </div>
      </div>

      <div class="guide-card">
        <div class="guide-card-head">
          <span class="guide-num-pill">6</span>
          <span>Cách xem và tải kết quả</span>
        </div>
        <ul class="guide-list">
          <li>
            <span class="guide-bullet">🔍</span>
            <span>
              <strong>Xem trực tiếp ngay trên bảng:</strong> Khi trạng thái báo <em>Hoàn tất</em>, bấm vào hình thu nhỏ
              hoặc nút <strong>🔍</strong> ở cột <em>Kết quả</em> (hoặc khung video trên từng Ô) để phát thử toàn màn
              hình.
            </span>
          </li>
          <li>
            <span class="guide-bullet">⬇</span>
            <span>
              <strong>Tải về máy tính theo thứ tự:</strong> Bấm nút <strong>⬇</strong> trên từng dòng/ô để lưu lẻ, hoặc
              bấm <strong>⬇ Tải Video / ⬇ Tải Ảnh / ⬇ Tải các Ô</strong> để xuất hàng loạt theo đúng thứ tự luồng chạy
              (<code>01</code>, <code>02</code>, <code>03</code>...) kèm tên tiếng Việt rõ ràng.
            </span>
          </li>
          <li>
            <span class="guide-bullet">📂</span>
            <span>
              <strong>Quản lý tập trung tại Thư Mục Lưu Video Đã Tạo:</strong> Mở mục
              <strong>Thư Mục Lưu Video Đã Tạo</strong> ở thanh menu trái để xem lại toàn bộ video (<code>.mp4</code>)
              và ảnh (<code>.png</code>) theo đúng thứ tự, bấm <strong>📂 Mở Thư Mục Lưu Video Đã Tạo</strong> để lấy
              file gốc trên ổ cứng.
            </span>
          </li>
          <li>
            <span class="guide-bullet">⏹</span>
            <span>
              <strong>Hủy hoặc xóa nhanh khi cần:</strong> Bấm <strong>⏹ Hủy Tạo</strong> để dừng ngay các luồng đang
              chạy/chờ, hoặc tích chọn các mục không dùng nữa rồi bấm <strong>🗑 Xóa hàng loạt</strong>.
            </span>
          </li>
        </ul>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import {
  resolveCanonicalViewKey,
  useAppState,
  type CanonicalViewKey,
} from "../composables/useAppState";

const { dynamicMenus, setActiveTab, pushToast } = useAppState();

function goToView(target: CanonicalViewKey) {
  const found = dynamicMenus.value.find((m) => resolveCanonicalViewKey(m.menu_code) === target);
  if (found) {
    setActiveTab(found.menu_code);
  } else {
    pushToast("Gói cước hiện tại của bạn chưa mở quyền cho mục này.", "info");
  }
}
</script>

<style scoped>
.guide-view {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding-bottom: 16px;
}

.guide-hero-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
  padding: 14px 18px;
  border-radius: 14px;
  background: linear-gradient(135deg, #07382d 0%, #065f46 58%, #049a6c 100%);
  border: 1.5px solid rgba(35, 226, 163, 0.45);
  color: #ffffff;
  box-shadow: 0 8px 22px rgba(7, 56, 45, 0.16);
}

.guide-hero-banner h2 {
  font-size: 17px;
  font-weight: 900;
  margin: 0 0 4px 0;
  color: #ffffff;
}

.guide-hero-banner p {
  font-size: 12.5px;
  color: rgba(236, 255, 248, 0.92);
  max-width: 760px;
  margin: 0;
}

.guide-hero-actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.btn-hero-soft {
  background: rgba(255, 255, 255, 0.14);
  border-color: rgba(255, 255, 255, 0.32);
  color: #ffffff;
}

.btn-hero-soft:hover:not(:disabled) {
  background: rgba(255, 255, 255, 0.24);
  border-color: rgba(255, 255, 255, 0.55);
}

.guide-grid-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

@media (max-width: 980px) {
  .guide-grid-2 {
    grid-template-columns: 1fr;
  }
}

.guide-card {
  background: var(--bg-card);
  border: 1px solid var(--border-strong);
  border-radius: 13px;
  padding: 13px 15px;
  box-shadow: var(--shadow);
  display: flex;
  flex-direction: column;
  gap: 9px;
}

.guide-card-head {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  font-weight: 900;
  color: var(--success);
  padding-bottom: 6px;
  border-bottom: 1px dashed var(--border-strong);
}

.guide-num-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background: linear-gradient(135deg, #10b981 0%, #059669 100%);
  color: #ffffff;
  font-size: 12px;
  font-weight: 900;
  flex-shrink: 0;
}

.guide-list {
  display: flex;
  flex-direction: column;
  gap: 7px;
  list-style: none;
  padding: 0;
  margin: 0;
}

.guide-list li {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  font-size: 12.5px;
  line-height: 1.48;
  color: var(--text);
}

.guide-bullet {
  color: var(--success);
  font-weight: 900;
  flex-shrink: 0;
}

.guide-steps-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}

@media (max-width: 1120px) {
  .guide-steps-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.guide-step-box {
  background: var(--bg-input);
  border: 1px solid var(--border-strong);
  border-radius: 11px;
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.guide-step-box strong {
  font-size: 12.5px;
  color: var(--success);
}

.guide-step-box p {
  font-size: 12px;
  color: var(--text);
  line-height: 1.45;
  margin: 0;
}

.guide-table-scroll {
  width: 100%;
  overflow-x: auto;
}

.guide-param-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12.2px;
}

.guide-param-table th,
.guide-param-table td {
  padding: 7px 9px;
  border-bottom: 1px solid var(--border);
  text-align: left;
  vertical-align: top;
}

.guide-param-table th {
  background: var(--bg-input);
  font-size: 11px;
  font-weight: 800;
  text-transform: uppercase;
  color: var(--text-muted);
}

.guide-example-pair {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

@media (max-width: 820px) {
  .guide-example-pair {
    grid-template-columns: 1fr;
  }
}

.guide-io-box {
  background: var(--bg-input);
  border: 1px solid var(--border-strong);
  border-radius: 10px;
  padding: 10px 12px;
  font-size: 12.2px;
  line-height: 1.5;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.guide-io-box.output {
  background: var(--success-soft);
  border-color: rgba(16, 185, 129, 0.4);
}

.guide-io-tag {
  font-size: 11px;
  font-weight: 900;
  text-transform: uppercase;
  color: var(--success);
}

.guide-view code {
  background: var(--bg-hover);
  border: 1px solid var(--border);
  border-radius: 5px;
  padding: 1px 5px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11.5px;
}
</style>
