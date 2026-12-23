<template>
  <div class="app-shell" :class="{ 'app-locked': isLocked }">
    <SidebarNav />

    <div class="main-area">
      <ConnectionStatusBar />

      <header class="topbar">
        <div class="topbar-title">
          <span>{{ currentMenuItem?.icon || "" }}</span>
          <span>{{ currentMenuItem?.name || "Mega Tool Muse" }}</span>
        </div>

        <div class="row">
          <span class="conn-pill" :class="{ offline: isRuntimeOffline }">
            <span class="conn-dot"></span>
            {{ isRuntimeOffline ? "Máy chủ: Mất kết nối" : "Máy chủ: Đã kết nối" }}
          </span>
        </div>
      </header>

      <main class="workspace-body">
        <div v-if="menusLoaded && dynamicMenus.length === 0" class="card empty-state">
          <div style="font-size: 17px; font-weight: 700; margin-bottom: 8px">
            Tài khoản chưa được cấp quyền menu nào
          </div>
          <p class="card-sub">
            Gói cước hiện tại của bạn trên Strapi chưa có menu khả dụng. Vui lòng liên hệ quản trị viên hoặc bấm tải lại menu.
          </p>
          <button class="btn btn-primary" @click="refreshMenus">↻ Tải lại danh sách Menu</button>
        </div>

        <KeepAlive v-else-if="activeViewComponent">
          <component :is="activeViewComponent" />
        </KeepAlive>

        <div v-else class="card empty-state">
          Đang tải giao diện làm việc...
        </div>
      </main>
    </div>
  </div>

  <!-- Auth / Notice / System Modals -->
  <AuthLoginModal />
  <WelcomeModal />
  <SystemAlertModal />

  <!-- Toast Stack -->
  <div class="toast-stack">
    <div v-for="t in toasts" :key="t.id" class="toast-item" :class="t.type">
      {{ t.text }}
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, type Component } from "vue";
import AuthLoginModal from "./components/AuthLoginModal.vue";
import ConnectionStatusBar from "./components/ConnectionStatusBar.vue";
import SidebarNav from "./components/SidebarNav.vue";
import SystemAlertModal from "./components/SystemAlertModal.vue";
import WelcomeModal from "./components/WelcomeModal.vue";
import {
  resolveCanonicalViewKey,
  useAppState,
  type CanonicalViewKey,
} from "./composables/useAppState";
import { useAuthStore } from "./composables/useAuthStore";

import AccountsView from "./views/AccountsView.vue";
import ApiSettingsView from "./views/ApiSettingsView.vue";
import AutopostView from "./views/AutopostView.vue";
import BatchView from "./views/BatchView.vue";
import ChatView from "./views/ChatView.vue";
import ConsistentView from "./views/ConsistentView.vue";
import GuideView from "./views/GuideView.vue";
import ImagesView from "./views/ImagesView.vue";
import LinksView from "./views/LinksView.vue";
import MediaView from "./views/MediaView.vue";
import MemoryView from "./views/MemoryView.vue";
import SkillsView from "./views/SkillsView.vue";
import TasksView from "./views/TasksView.vue";
import TiktokView from "./views/TiktokView.vue";
import VieneuView from "./views/VieneuView.vue";

const VIEW_MAP: Record<CanonicalViewKey, Component> = {
  batch: BatchView,
  consistent: ConsistentView,
  images: ImagesView,
  accounts: AccountsView,
  skills: SkillsView,
  autopost: AutopostView,
  tiktok: TiktokView,
  chat: ChatView,
  links: LinksView,
  vieneu: VieneuView,
  media: MediaView,
  guide: GuideView,
  memory: MemoryView,
  tasks: TasksView,
  api: ApiSettingsView,
};

const { dynamicMenus, menusLoaded, activeTab, toasts, refreshMenus } = useAppState();
const { isLocked, isRuntimeOffline, initAuthStore } = useAuthStore();

const currentMenuItem = computed(
  () => dynamicMenus.value.find((m) => m.menu_code === activeTab.value) || null
);

const activeViewComponent = computed<Component | null>(() => {
  if (!activeTab.value) return null;
  const canonical = resolveCanonicalViewKey(activeTab.value);
  return canonical ? VIEW_MAP[canonical] : null;
});

onMounted(() => {
  initAuthStore();
});
</script>
