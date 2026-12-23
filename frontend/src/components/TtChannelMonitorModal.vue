<template>
  <div v-if="open && account" class="modal-backdrop" @click.self="$emit('close')">
    <div class="modal-box" style="max-width: 900px">
      <div class="tt-modal-header">
        <div style="display: flex; align-items: center; gap: 8px; min-width: 0">
          <span style="font-size: 18px">📊</span>
          <strong style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap">
            Theo Dõi Kênh: {{ account.name || account.handle }} ({{ account.handle }})
          </strong>
        </div>
        <div style="display: inline-flex; gap: 6px; flex-shrink: 0">
          <button
            type="button"
            class="btn btn-primary btn-sm"
            style="font-weight: 800"
            @click="$emit('sync', account.id)"
          >
            🔄 Cập Nhật Mới Nhất
          </button>
          <button
            type="button"
            class="btn btn-sm"
            @click="$emit('openExternal', account.channelUrl || `https://www.tiktok.com/${account.handle}`)"
          >
            🌐 Mở Kênh Trên Web
          </button>
          <button type="button" class="btn btn-sm" @click="$emit('close')">✕ Đóng</button>
        </div>
      </div>

      <div class="tt-modal-body" style="max-height: 76vh; overflow-y: auto">
        <div class="tt-monitor-kpi-grid">
          <div class="tt-kpi-card">
            <div class="tt-kpi-head">👥 FOLLOWERS</div>
            <div class="tt-kpi-val">{{ fmtCompactNum(ps.followerCount) }}</div>
            <div class="tt-kpi-sub">Đang follow: {{ fmtCompactNum(ps.followingCount) }}</div>
          </div>
          <div class="tt-kpi-card">
            <div class="tt-kpi-head">❤️ TỔNG TIM KÊNH</div>
            <div class="tt-kpi-val" style="color: #e11d48">{{ fmtCompactNum(ps.heartCount) }}</div>
            <div class="tt-kpi-sub">{{ fmtTimeAgoOrClock(account.lastSyncedAt) }}</div>
          </div>
          <div class="tt-kpi-card">
            <div class="tt-kpi-head">🎬 VIDEO TRÊN KÊNH</div>
            <div class="tt-kpi-val">{{ fmtCompactNum(ps.videoCount) }}</div>
            <div class="tt-kpi-sub">View gần đây: {{ fmtCompactNum(ps.totalRecentViews) }}</div>
          </div>
          <div class="tt-kpi-card">
            <div class="tt-kpi-head">✅ TOOL ĐÃ ĐĂNG / HẸN</div>
            <div class="tt-kpi-val" style="color: #10b981">{{ account.completedPostCount || 0 }}</div>
            <div class="tt-kpi-sub">
              Hôm nay: {{ account.postedTodayCount || 0 }} · Chờ: {{ account.pendingScheduleCount || 0 }}
            </div>
          </div>
        </div>

        <div>
          <strong style="font-size: 13px; display: block; margin-bottom: 6px">
            🔥 Các Video Mới Nhất Đang Hiển Thị Trên Kênh TikTok ({{ recentVids.length }})
          </strong>
          <div
            v-if="recentVids.length === 0"
            style="padding: 14px; border-radius: 9px; background: var(--bg-input); color: var(--text-muted); font-size: 12px"
          >
            Chưa tải được danh sách video công khai trên kênh — Bấm <strong>[🔄 Cập Nhật Mới Nhất]</strong> ở góc trên để quét trực tiếp từ TikTok.
          </div>
          <div v-else class="table-wrap" style="max-height: 220px; overflow-y: auto">
            <table>
              <thead>
                <tr>
                  <th>MÔ TẢ VIDEO TRÊN KÊNH</th>
                  <th>LƯỢT XEM</th>
                  <th>TIM</th>
                  <th>BÌNH LUẬN</th>
                  <th>NGÀY ĐĂNG</th>
                  <th>LINK</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="(v, idx) in recentVids" :key="v.videoId || idx">
                  <td style="font-size: 11.5px; max-width: 300px">
                    {{ (v.desc || `Video #${v.videoId || idx + 1}`).slice(0, 80) }}
                  </td>
                  <td><strong>👁 {{ fmtCompactNum(v.playCount) }}</strong></td>
                  <td>❤️ {{ fmtCompactNum(v.diggCount) }}</td>
                  <td>💬 {{ fmtCompactNum(v.commentCount) }}</td>
                  <td style="font-size: 11px; color: var(--text-muted)">
                    {{ v.createTime ? fmtTimeAgoOrClock(v.createTime) : "—" }}
                  </td>
                  <td>
                    <button
                      type="button"
                      class="btn btn-sm"
                      @click="$emit('openExternal', v.url || '')"
                    >
                      🔗 Mở
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div>
          <strong style="font-size: 13px; display: block; margin-bottom: 6px">
            📅 Lịch Sử &amp; Lịch Hẹn Của Kênh Này Trên Tool ({{ accountSchedules.length }})
          </strong>
          <div
            v-if="accountSchedules.length === 0"
            style="padding: 14px; border-radius: 9px; background: var(--bg-input); color: var(--text-muted); font-size: 12px"
          >
            Chưa có bài đăng hoặc lịch hẹn nào cho kênh này trên Tool.
          </div>
          <div v-else class="table-wrap" style="max-height: 220px; overflow-y: auto">
            <table>
              <thead>
                <tr>
                  <th>VIDEO</th>
                  <th>THỜI GIAN LỊCH</th>
                  <th>TRẠNG THÁI</th>
                  <th>CHỈ SỐ CẬP NHẬT</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="p in accountSchedules" :key="p.id">
                  <td style="font-size: 11.6px">
                    <strong>{{ (p.videoTitle || p.videoFilename || "").slice(0, 50) }}</strong>
                  </td>
                  <td class="mono" style="font-size: 11.4px">
                    {{ p.scheduledYmd }} · {{ p.scheduledHm }}
                  </td>
                  <td>{{ p.resultNote || p.status }}</td>
                  <td style="font-size: 11.2px">
                    {{
                      p.liveMetrics
                        ? `👁 ${fmtCompactNum(p.liveMetrics.playCount)} · ❤️ ${fmtCompactNum(p.liveMetrics.diggCount)}`
                        : "—"
                    }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import {
  fmtCompactNum,
  fmtTimeAgoOrClock,
  type TikTokAccount,
  type TikTokScheduleItem,
} from "../types/tiktok";

const props = defineProps<{
  open: boolean;
  account: TikTokAccount | null;
  schedules: TikTokScheduleItem[];
}>();

defineEmits<{
  (e: "close"): void;
  (e: "sync", accountId: string): void;
  (e: "openExternal", url: string): void;
}>();

const ps = computed(() => props.account?.profileStats || {});
const recentVids = computed(() =>
  Array.isArray(props.account?.recentChannelVideos) ? props.account!.recentChannelVideos! : []
);
const accountSchedules = computed(() => {
  if (!props.account) return [];
  return props.schedules.filter((s) => s.accountId === props.account!.id);
});
</script>
