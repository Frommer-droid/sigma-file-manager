<!-- SPDX-License-Identifier: GPL-3.0-or-later
License: GNU GPLv3 or later. See the license file in the project root for more information.
Copyright © 2021 - present Aleksey Hoffman. All rights reserved.
-->

<script setup lang="ts">
import { computed, type Component } from 'vue';
import { useRouter, type RouteRecordName } from 'vue-router';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Button } from '@/components/ui/button';
import { ContextMenuShortcut } from '@/components/ui/context-menu';
import { BUILTIN_NAVIGATION_PAGE_SHORTCUTS, useShortcutsStore } from '@/stores/runtime/shortcuts';
import { useUserSettingsStore } from '@/stores/storage/user-settings';
import { useTextDirection } from '@/composables/use-text-direction';
import { getPageToggleLocation } from '@/utils/page-navigation-toggle';
import NavSidebarButton from './nav-sidebar-button.vue';
import QuickAccessPanel from './quick-access-panel.vue';

type SidebarPage = {
  name?: RouteRecordName;
  title: string;
  icon: Component;
};

const props = defineProps<{
  page: SidebarPage;
  quickAccessOpen?: boolean;
}>();

const emit = defineEmits<{
  'update:quickAccessOpen': [value: boolean];
  'quick-access-drag-start': [];
  'quick-access-drag-end': [];
}>();

const router = useRouter();
const shortcutsStore = useShortcutsStore();
const userSettingsStore = useUserSettingsStore();
const { inlineEndSide } = useTextDirection();

const quickAccessOnHover = computed(() => userSettingsStore.userSettings.quickAccessOnHover);
const isQuickAccessPage = computed(() => (
  props.page.name === 'dashboard' && quickAccessOnHover.value
));
const isActive = computed(() => props.page.name === router.currentRoute.value.name);
const shortcutLabel = computed(() => {
  const shortcut = BUILTIN_NAVIGATION_PAGE_SHORTCUTS.find(item => item.routeName === props.page.name);
  return shortcut ? shortcutsStore.getShortcutLabel(shortcut.id) : '';
});

function openPage() {
  const location = getPageToggleLocation(router.currentRoute.value.name, props.page.name);

  if (location) {
    void router.push(location);
  }
}

function handleQuickAccessOpenChange(value: boolean) {
  emit('update:quickAccessOpen', value);
}
</script>

<template>
  <Tooltip
    v-if="isQuickAccessPage"
    :open="quickAccessOpen"
    @update:open="handleQuickAccessOpenChange"
  >
    <TooltipTrigger as-child>
      <Button
        class="nav-sidebar-item"
        size="icon"
        :is-active="isActive"
        @click="openPage"
      >
        <component
          :is="page.icon"
          :size="18"
          class="nav-sidebar-item-icon"
        />
      </Button>
    </TooltipTrigger>
    <TooltipContent
      :side="inlineEndSide"
      align="start"
      :side-offset="12"
      :collision-padding="6"
      class="nav-sidebar__quick-access-tooltip"
    >
      <div class="nav-sidebar__quick-access-title">
        <div class="nav-sidebar__tooltip-row">
          <span>{{ page.title }}</span>
          <ContextMenuShortcut v-if="shortcutLabel">
            {{ shortcutLabel }}
          </ContextMenuShortcut>
        </div>
      </div>
      <QuickAccessPanel
        @drag-start="emit('quick-access-drag-start')"
        @drag-end="emit('quick-access-drag-end')"
      />
    </TooltipContent>
  </Tooltip>
  <NavSidebarButton
    v-else
    :icon="page.icon"
    :title="page.title"
    :shortcut="shortcutLabel"
    :is-active="isActive"
    :value="page.name"
    @click="openPage"
  />
</template>
