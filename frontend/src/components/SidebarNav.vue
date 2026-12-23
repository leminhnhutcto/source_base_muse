<template>
  <aside class="sidebar">
    <div class="sidebar-brand">
      <img src="/logo.png" alt="Mega Tool Muse" />
      <div>
        <div class="brand-title">Mega Tool Muse</div>
        <div class="brand-sub">v{{ appVersion }}</div>
      </div>
    </div>

    <nav class="sidebar-nav">
      <div v-if="menusLoading && dynamicMenus.length === 0" class="empty-state" style="padding: 18px 10px">
        Đang tải danh sách menu...
      </div>

      <button
        v-for="item in dynamicMenus"
        :key="item.menu_code"
        class="nav-item"
        :class="{ active: activeTab === item.menu_code }"
        @click="setActiveTab(item.menu_code)"
      >
        <span class="nav-icon">{{ item.icon || defaultIcon(item.menu_code) }}</span>
        <div class="nav-texts">
          <div class="nav-label">{{ item.name }}</div>
          <div v-if="item.subText" class="nav-sub">{{ item.subText }}</div>
        </div>
        <span v-if="item.isNew" class="nav-badge-new">MỚI</span>
        <span
          v-else-if="navCounts[resolveCanonicalViewKey(item.menu_code) || item.menu_code] !== undefined"
          class="nav-badge-count"
        >
          {{ navCounts[resolveCanonicalViewKey(item.menu_code) || item.menu_code] }}
        </span>
      </button>
    </nav>

    <div class="sidebar-footer">
      <button
        v-if="updateInfo?.has_update && updateInfo.latest"
        class="btn btn-primary"
        style="width: 100%"
        @click="startUpdate"
      >
        ⬆ Cập nhật v{{ updateInfo.latest.version }}
      </button>

      <div class="theme-palette-bar" role="radiogroup" aria-label="Chọn màu giao diện">
        <span class="theme-palette-label">Màu chủ đạo</span>
        <div class="theme-palette-dots">
          <button
            v-for="item in COLOR_THEMES"
            :key="item.id"
            type="button"
            class="theme-dot-btn"
            :class="{ active: colorTheme === item.id }"
            :style="{ '--swatch-color': item.swatch }"
            :title="item.name"
            :data-tooltip="item.name"
            :aria-label="item.name"
            :aria-checked="colorTheme === item.id"
            role="radio"
            @click="setColorTheme(item.id)"
          ></button>
        </div>
      </div>

      <div v-if="snapshot.session" class="user-card" @click="welcomeModalOpen = true" title="Xem bảng tin & gói cước">
        <img v-if="snapshot.session.avatar" :src="snapshot.session.avatar" class="user-avatar" alt="Avatar" />
        <div v-else class="user-avatar">
          {{ (snapshot.session.name || snapshot.session.email || "U").slice(0, 1).toUpperCase() }}
        </div>
        <div class="user-meta">
          <div class="user-name">{{ snapshot.session.name || snapshot.session.email }}</div>
          <div class="user-pkg">
            {{ snapshot.session.package_name || snapshot.session.package_code || "Gói mặc định" }}
            <span v-if="expiresText"> · {{ expiresText }}</span>
          </div>
        </div>
      </div>

      <div class="sidebar-actions">
        <button class="btn btn-sm" style="flex: 1" @click="toggleTheme">
          {{ theme === "dark" ? "☀ Sáng" : "🌙 Tối" }}
        </button>
        <button class="btn btn-sm" style="flex: 1" @click="refreshMenus" :disabled="menusLoading">
          ↻ Menu
        </button>
        <button class="btn btn-sm btn-danger" @click="logout" title="Đăng xuất">
          ⎋
        </button>
      </div>
    </div>
  </aside>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { COLOR_THEMES, resolveCanonicalViewKey, useAppState } from "../composables/useAppState";
import { useAuthStore } from "../composables/useAuthStore";
import type { AppUpdateCheckResult } from "../types/api";

const {
  dynamicMenus,
  menusLoading,
  activeTab,
  theme,
  colorTheme,
  navCounts,
  welcomeModalOpen,
  toggleTheme,
  setColorTheme,
  refreshMenus,
  setActiveTab,
  pushToast,
} = useAppState();

const { snapshot, logout } = useAuthStore();

const appVersion = ref("1.0.0");
const updateInfo = ref<AppUpdateCheckResult | null>(null);

const expiresText = computed(() => {
  const exp = snapshot.value.session?.expires_at;
  if (!exp) return "Vĩnh viễn";
  const dt = new Date(exp);
  if (Number.isNaN(dt.getTime())) return "";
  return dt.toLocaleDateString("vi-VN");
});

function defaultIcon(menuCode: string): string {
  const key = resolveCanonicalViewKey(menuCode) || menuCode;
  const map: Record<string, string> = {
    batch: "▦",
    consistent: "🎬",
    images: "🖼️",
    accounts: "👤",
    skills: "⚡",
    autopost: "📢",
    tiktok: "📈",
    chat: "✦",
    links: "🔗",
    vieneu: "🎙️",
    media: "📂",
    guide: "📖",
    memory: "🧹",
    tasks: "◷",
    api: "⚙",
  };
  return map[key] || "•";
}

async function startUpdate() {
  const link = updateInfo.value?.latest?.link;
  if (!link) return;
  const res = await window.megaToolApi.startAppUpdate(link);
  if (!res.ok) {
    pushToast(res.error || "Không thể bắt đầu cập nhật.", "error");
  }
}

onMounted(async () => {
  try {
    const v = await window.megaToolApi.getAppVersion();
    if (v?.version) appVersion.value = v.version;
  } catch {
    // ignore
  }
  try {
    updateInfo.value = await window.megaToolApi.checkAppUpdate();
  } catch {
    // ignore
  }
});
</script>
