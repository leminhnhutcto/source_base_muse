<template>
  <div v-if="welcomeModalOpen && !isRevoked" class="modal-backdrop" @click.self="closeModal">
    <div class="modal-box modal-lg">
      <!-- Header Notice -->
      <div class="row" style="justify-content: space-between; margin-bottom: 14px">
        <div class="row">
          <img
            :src="headerNotice?.image_url || '/logo.png'"
            alt="Logo"
            style="width: 44px; height: 44px; border-radius: 10px; object-fit: cover"
          />
          <div>
            <div class="row" style="gap: 8px">
              <span style="font-size: 18px; font-weight: 800">
                {{ headerNotice?.title || "Chào mừng đến với Mega Tool Muse" }}
              </span>
              <span v-if="headerNotice?.notice_content?.badge" class="badge badge-accent">
                {{ headerNotice.notice_content.badge }}
              </span>
            </div>
            <div class="card-sub">
              {{
                headerNotice?.notice_content?.subtitle ||
                `Xin chào ${snapshot.session?.name || snapshot.session?.email || ""} · Gói: ${snapshot.session?.package_name || snapshot.session?.package_code || "Mặc định"}`
              }}
            </div>
          </div>
        </div>
        <button class="btn btn-sm" @click="closeModal">✕ Đóng</button>
      </div>

      <!-- Body: Left & Right notices -->
      <div v-if="leftNotices.length || rightNotices.length" class="grid-2" style="margin-bottom: 14px">
        <div v-if="leftNotices.length" class="col" style="gap: 10px">
          <div v-for="n in leftNotices" :key="n.id" class="card" style="margin-bottom: 0">
            <div v-if="n.title" class="card-title" style="margin-bottom: 8px">{{ n.title }}</div>
            <img
              v-if="n.image_url"
              :src="n.image_url"
              alt="Notice"
              style="width: 100%; border-radius: 10px; margin-bottom: 8px; max-height: 260px; object-fit: cover"
            />
            <div v-if="n.notice_content?.banner_text" class="card-sub" style="margin-bottom: 8px">
              {{ n.notice_content.banner_text }}
            </div>
            <button
              v-if="n.notice_content?.copy_value"
              class="btn btn-sm btn-primary"
              @click="copyValue(n.notice_content.copy_value)"
            >
              📋 {{ n.notice_content.copy_label || "Sao chép" }}
            </button>
          </div>
        </div>

        <div class="col" style="gap: 10px" :style="!leftNotices.length ? 'grid-column: 1 / -1' : ''">
          <div v-for="n in rightNotices" :key="n.id" class="card" style="margin-bottom: 0">
            <div v-if="n.title" class="card-title" style="margin-bottom: 8px">{{ n.title }}</div>
            <div
              v-if="Array.isArray(n.notice_content?.items) && n.notice_content.items.length"
              class="col"
              style="gap: 8px"
            >
              <div
                v-for="(item, idx) in n.notice_content.items"
                :key="idx"
                class="row"
                style="
                  justify-content: space-between;
                  padding: 9px 11px;
                  border-radius: 9px;
                  background: var(--bg-input);
                  border: 1px solid var(--border);
                "
              >
                <div>
                  <div style="font-weight: 700; font-size: 13px">
                    {{ item.icon ? `${item.icon} ` : "" }}{{ item.title }}
                  </div>
                  <div v-if="item.subtitle" class="card-sub">{{ item.subtitle }}</div>
                </div>
                <button
                  v-if="item.url"
                  class="btn btn-sm btn-primary"
                  @click="openUrl(item.url)"
                >
                  {{ item.btn_text || "Mở" }}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Fallback account summary when Strapi has no notices yet -->
      <div v-else class="card">
        <div class="grid-3">
          <div class="stat-box">
            <div class="stat-label">Tài khoản</div>
            <div style="font-weight: 700; margin-top: 4px">{{ snapshot.session?.email }}</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Gói đang dùng</div>
            <div style="font-weight: 700; margin-top: 4px">
              {{ snapshot.session?.package_name || snapshot.session?.package_code || "Mặc định" }}
            </div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Hạn sử dụng</div>
            <div style="font-weight: 700; margin-top: 4px">
              {{ snapshot.session?.expires_at ? new Date(snapshot.session.expires_at).toLocaleDateString("vi-VN") : "Vĩnh viễn" }}
            </div>
          </div>
        </div>
      </div>

      <!-- Footer Notice -->
      <div
        v-if="footerNotice?.notice_content"
        class="row"
        style="
          justify-content: space-between;
          padding-top: 12px;
          border-top: 1px solid var(--border);
        "
      >
        <div class="row">
          <span class="card-sub">{{ footerNotice.notice_content.support_label || "Hỗ trợ:" }}</span>
          <button
            v-if="footerNotice.notice_content.hotline_display"
            class="btn btn-sm"
            @click="copyValue(footerNotice.notice_content.hotline_copy || footerNotice.notice_content.hotline_display)"
          >
            ☎ {{ footerNotice.notice_content.hotline_display }}
          </button>
          <button
            v-if="footerNotice.notice_content.zalo_url"
            class="btn btn-sm btn-primary"
            @click="openUrl(footerNotice.notice_content.zalo_url)"
          >
            {{ footerNotice.notice_content.zalo_btn_text || "Zalo hỗ trợ" }}
          </button>
        </div>
        <button
          v-if="footerNotice.notice_content.community_url"
          class="btn btn-sm"
          @click="openUrl(footerNotice.notice_content.community_url)"
        >
          {{ footerNotice.notice_content.community_btn_text || "Cộng đồng" }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useAppState } from "../composables/useAppState";
import { useAuthStore } from "../composables/useAuthStore";
import type { AppNoticeItem } from "../types/api";

const { welcomeModalOpen, pushToast } = useAppState();
const { snapshot, isRevoked } = useAuthStore();

const notices = ref<AppNoticeItem[]>([]);
const loaded = ref(false);

const headerNotice = computed(() => notices.value.find((n) => n.position === "header") || null);
const leftNotices = computed(() => notices.value.filter((n) => n.position === "left"));
const rightNotices = computed(() => notices.value.filter((n) => n.position === "right"));
const footerNotice = computed(() => notices.value.find((n) => n.position === "footer") || null);

async function loadNotices() {
  try {
    const res = await window.megaToolApi.getAppNotices();
    if (res.ok) {
      notices.value = res.notices || [];
      loaded.value = true;
    }
  } catch {
    // ignore
  }
}

watch(welcomeModalOpen, (open) => {
  if (open && !loaded.value) {
    loadNotices();
  }
});

function closeModal() {
  welcomeModalOpen.value = false;
}

async function copyValue(val?: string) {
  if (!val) return;
  await window.megaToolApi.copyText(val);
  pushToast(`Đã sao chép: ${val}`, "success");
}

async function openUrl(url?: string) {
  if (!url) return;
  await window.megaToolApi.openExternal(url);
}
</script>
