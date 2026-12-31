<!-- SPDX-License-Identifier: GPL-3.0-or-later
License: GNU GPLv3 or later. See the license file in the project root for more information.
Copyright © 2021 - present Aleksey Hoffman. All rights reserved.
-->

<script setup lang="ts">
import { computed } from 'vue';
import { useRouter } from 'vue-router';
import { BlocksIcon } from '@lucide/vue';
import { useAppStore } from '@/stores/runtime/app';
import { useExtensionsStore } from '@/stores/runtime/extensions';
import { getLucideIcon } from '@/utils/lucide-icons';
import { formatKeybindingKeys } from '@/modules/extensions/api';
import NavSidebarButton from '@/modules/nav-sidebar/components/nav-sidebar-button.vue';
import NavSidebarPageItem from '@/modules/nav-sidebar/components/nav-sidebar-page-item.vue';

const router = useRouter();
const appStore = useAppStore();
const extensionsStore = useExtensionsStore();

const settingsPage = computed(() => appStore.pages.find(page => page.name === 'settings'));
const extensionsPage = computed(() => appStore.pages.find(page => page.name === 'extensions'));

const sortedExtensionPages = computed(() => {
  return [...extensionsStore.sidebarPages].sort((a, b) => {
    const orderA = a.page.order ?? 0;
    const orderB = b.page.order ?? 0;
    return orderA - orderB;
  });
});

function isExtensionPageActive(pageId: string) {
  return router.currentRoute.value.name === 'extension-page'
    && router.currentRoute.value.params.fullPageId === pageId;
}

function openExtensionPage(pageId: string) {
  void router.push({
    name: 'extension-page',
    params: { fullPageId: pageId },
  });
}

function toggleExtensionPage(pageId: string) {
  if (isExtensionPageActive(pageId)) {
    void router.push({ name: 'navigator' });
    return;
  }

  openExtensionPage(pageId);
}

function getExtensionPageShortcutLabel(pageId: string): string {
  const keybinding = extensionsStore.getSidebarPageKeybinding(pageId);
  return keybinding?.keys?.key ? formatKeybindingKeys(keybinding.keys) : '';
}
</script>

<template>
  <div class="window-toolbar-nav-actions">
    <NavSidebarPageItem
      v-if="settingsPage"
      :page="settingsPage"
    />
    <slot />
    <NavSidebarPageItem
      v-if="extensionsPage"
      :page="extensionsPage"
    />
    <NavSidebarButton
      v-for="registration in sortedExtensionPages"
      :key="registration.page.id"
      :icon="getLucideIcon(registration.page.icon) ?? BlocksIcon"
      :title="registration.page.title"
      :shortcut="getExtensionPageShortcutLabel(registration.page.id)"
      :is-active="isExtensionPageActive(registration.page.id)"
      @click="toggleExtensionPage(registration.page.id)"
    />
  </div>
</template>

<style scoped>
.window-toolbar-nav-actions {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  align-self: stretch;
  gap: 2px;
}
</style>
