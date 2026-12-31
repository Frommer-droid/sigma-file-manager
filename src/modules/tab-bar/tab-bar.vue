<!-- SPDX-License-Identifier: GPL-3.0-or-later
License: GNU GPLv3 or later. See the license file in the project root for more information.
Copyright © 2021 - present Aleksey Hoffman. All rights reserved.
-->

<script setup lang="ts">
import { motion } from '@/utils/motion';
import {
  ref, onBeforeUnmount, onMounted, computed, watch, nextTick,
} from 'vue';
import { useI18n } from 'vue-i18n';
import Tab from './tab/tab.vue';
import TabDraggable from './tab-draggable/tab-draggable.vue';
import { Button } from '@/components/ui/button';
import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
} from '@/components/ui/tooltip';
import { ContextMenuShortcut } from '@/components/ui/context-menu';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useWorkspacesStore } from '@/stores/storage/workspaces';
import { useShortcutsStore } from '@/stores/runtime/shortcuts';
import { useUserDirectories } from '@/modules/home/composables/use-user-directories';
import { useHorizontalScrollFade } from '@/composables/use-horizontal-scroll-fade';
import { getScrollLeftToRevealInFadedContainer } from '@/composables/get-scroll-left-to-reveal-in-faded-container';
import type { Tab as TabType, TabGroup } from '@/types/workspaces';
import {
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ListIcon,
  PlusIcon,
} from '@lucide/vue';
import { getTabGroupLabel, getTabGroupPath, getTabIcon } from './tab-display';
import {
  getTabBarScrollLeftFromThumbDrag,
  getTabBarScrollLeftFromTrackPointer,
  getTabBarScrollTarget,
  getTabBarScrollThumbMetrics,
  type TabBarScrollDirection,
} from './tab-bar-overflow';

const { t } = useI18n();

const props = withDefaults(defineProps<{
  teleportTarget?: string;
  compact?: boolean;
}>(), {
  teleportTarget: '.window-toolbar-primary-teleport-target',
  compact: false,
});

const workspacesStore = useWorkspacesStore();
const shortcutsStore = useShortcutsStore();
const { userDirectories } = useUserDirectories();

const tabGroupCount = computed(() => workspacesStore.currentWorkspace?.tabGroups?.length ?? 0);
const lastTabId = computed(() => workspacesStore.currentWorkspace?.tabGroups?.at(-1)?.at(-1)?.id);
const teleportDisabled = computed(() => !props.teleportTarget);
const teleportTo = computed(() => props.teleportTarget || 'body');
const { openNewTabGroup, closeTabGroup, setTabs } = workspacesStore;

const previewEnabled = ref(true);
const scrollContainerRef = ref<HTMLElement | null>(null);
const scrollContentRef = ref<HTMLElement | null>(null);
const scrollbarTrackRef = ref<HTMLElement | null>(null);
const scrollbarThumbRef = ref<HTMLElement | null>(null);
const isDraggingThumb = ref(false);
const isTabListOpen = ref(false);
let scrollDisableTimeoutId: number | null = null;
let activeThumbPointerId: number | null = null;
let thumbDragStartX = 0;
let thumbDragStartScrollLeft = 0;
const {
  canScrollLeft,
  canScrollRight,
  hasOverflow,
  scrollState,
  fadeWidth,
  scrollFadeClass,
  scrollFadeStyle,
  updateScrollFade,
} = useHorizontalScrollFade(scrollContainerRef, {
  scrollContentRef,
});

const tabGroups = computed(() => (workspacesStore.currentWorkspace?.tabGroups || []).filter(group => group.length > 0));
const activeTabGroupId = computed(() => workspacesStore.currentTabGroup?.[0]?.id);
const scrollbarThumbStyle = computed(() => {
  const metrics = getTabBarScrollThumbMetrics(scrollState.value);

  return {
    left: `${metrics.leftPercent}%`,
    width: `${metrics.widthPercent}%`,
  };
});

watch([tabGroupCount, lastTabId], ([newCount, newLastTabId], [previousCount, previousLastTabId]) => {
  nextTick(() => {
    if (newCount > previousCount && newLastTabId !== previousLastTabId) {
      scrollTabBarToEnd();
      return;
    }

    updateScrollFade();
  });
});

watch(
  [
    () => workspacesStore.currentTabGroup?.[0]?.id,
    () => workspacesStore.currentTabGroup?.length,
  ],
  ([currentTabId]) => {
    if (!currentTabId) {
      return;
    }

    scrollSelectedTabGroupIntoView();
  },
);

watch(hasOverflow, (overflow) => {
  if (!overflow) {
    isTabListOpen.value = false;
  }
});

function handleScrollActivity() {
  previewEnabled.value = false;

  if (scrollDisableTimeoutId !== null) {
    clearTimeout(scrollDisableTimeoutId);
  }

  scrollDisableTimeoutId = window.setTimeout(() => {
    previewEnabled.value = true;
  }, 200);
}

function handleWheel(event: WheelEvent) {
  const container = scrollContainerRef.value;
  if (!container) return;
  container.scrollLeft += event.deltaY || event.deltaX || 0;
  handleScrollActivity();
}

function onScroll() {
  handleScrollActivity();
  updateScrollFade();
}

function scrollTabBarToEnd() {
  nextTick(() => {
    const container = scrollContainerRef.value;
    if (!container) return;

    container.scrollTo({
      left: container.scrollWidth - container.clientWidth,
      behavior: motion.value.layout ? 'smooth' : 'instant',
    });

    updateScrollFade();
  });
}

function scrollTabBar(direction: TabBarScrollDirection) {
  const container = scrollContainerRef.value;
  if (!container) return;

  container.scrollTo({
    left: getTabBarScrollTarget(
      container.scrollLeft,
      container.scrollWidth,
      container.clientWidth,
      direction,
    ),
    behavior: motion.value.layout ? 'smooth' : 'instant',
  });

  updateScrollFade();
}

function handleScrollbarTrackPointerDown(event: PointerEvent) {
  if (event.button !== 0 || event.target !== event.currentTarget) {
    return;
  }

  const container = scrollContainerRef.value;
  const track = scrollbarTrackRef.value;
  const thumb = scrollbarThumbRef.value;
  if (!container || !track || !thumb) return;

  const trackRect = track.getBoundingClientRect();
  container.scrollLeft = getTabBarScrollLeftFromTrackPointer(
    {
      scrollLeft: container.scrollLeft,
      scrollWidth: container.scrollWidth,
      clientWidth: container.clientWidth,
    },
    event.clientX,
    trackRect.left,
    trackRect.width,
    thumb.offsetWidth,
  );
  updateScrollFade();
}

function handleThumbPointerDown(event: PointerEvent) {
  if (event.button !== 0) {
    return;
  }

  const container = scrollContainerRef.value;
  const thumb = scrollbarThumbRef.value;
  if (!container || !thumb) return;

  event.preventDefault();
  activeThumbPointerId = event.pointerId;
  thumbDragStartX = event.clientX;
  thumbDragStartScrollLeft = container.scrollLeft;
  isDraggingThumb.value = true;
  thumb.setPointerCapture?.(event.pointerId);
}

function handleThumbPointerMove(event: PointerEvent) {
  if (activeThumbPointerId !== event.pointerId) {
    return;
  }

  const container = scrollContainerRef.value;
  const track = scrollbarTrackRef.value;
  const thumb = scrollbarThumbRef.value;
  if (!container || !track || !thumb) return;

  container.scrollLeft = getTabBarScrollLeftFromThumbDrag(
    {
      scrollLeft: container.scrollLeft,
      scrollWidth: container.scrollWidth,
      clientWidth: container.clientWidth,
    },
    thumbDragStartScrollLeft,
    event.clientX - thumbDragStartX,
    track.clientWidth,
    thumb.offsetWidth,
  );
  updateScrollFade();
}

function handleThumbPointerUp(event: PointerEvent) {
  if (activeThumbPointerId !== event.pointerId) {
    return;
  }

  activeThumbPointerId = null;
  isDraggingThumb.value = false;
  const thumb = scrollbarThumbRef.value;

  if (thumb?.hasPointerCapture?.(event.pointerId)) {
    thumb.releasePointerCapture(event.pointerId);
  }
}

function readTabGroupLabel(tabGroup: TabGroup) {
  return getTabGroupLabel(tabGroup, t);
}

function readTabGroupPath(tabGroup: TabGroup) {
  return getTabGroupPath(tabGroup);
}

function readTabGroupTitle(tabGroup: TabGroup) {
  return [readTabGroupLabel(tabGroup), readTabGroupPath(tabGroup)].filter(Boolean).join('\n');
}

function readTabGroupIcon(tabGroup: TabGroup) {
  return tabGroup[0] ? getTabIcon(tabGroup[0], userDirectories.value) : ListIcon;
}

function isActiveTabGroup(tabGroup: TabGroup) {
  return Boolean(tabGroup[0] && tabGroup[0].id === activeTabGroupId.value);
}

function openTabFromList(tabGroup: TabGroup) {
  isTabListOpen.value = false;
  workspacesStore.openTabGroup(tabGroup, { preload: false });
}

function scrollSelectedTabGroupIntoView() {
  nextTick(() => {
    const container = scrollContainerRef.value;
    const selectedTab = container?.querySelector('.tab[is-active="true"]');

    if (!container || !(selectedTab instanceof HTMLElement)) {
      return;
    }

    const elementOffsetLeft = selectedTab.getBoundingClientRect().left
      - container.getBoundingClientRect().left
      + container.scrollLeft;

    container.scrollTo({
      left: getScrollLeftToRevealInFadedContainer({
        containerScrollLeft: container.scrollLeft,
        containerClientWidth: container.clientWidth,
        containerScrollWidth: container.scrollWidth,
        elementOffsetLeft,
        elementWidth: selectedTab.offsetWidth,
        fadeWidth,
      }),
      behavior: 'instant',
    });

    updateScrollFade();
  });
}

onMounted(() => {
  scrollSelectedTabGroupIntoView();
});

onBeforeUnmount(() => {
  if (scrollDisableTimeoutId !== null) {
    clearTimeout(scrollDisableTimeoutId);
  }
});
</script>

<template>
  <Teleport
    :to="teleportTo"
    :disabled="teleportDisabled"
  >
    <div
      class="tab-bar animate-sigma-ui-fade-in"
      :class="{ 'tab-bar--compact': compact }"
    >
      <Button
        v-if="hasOverflow"
        class="tab-bar__control tab-bar__scroll-button tab-bar__scroll-button--left"
        variant="ghost"
        size="sm"
        :disabled="!canScrollLeft"
        :aria-label="t('tabs.scrollTabsLeft')"
        @click="scrollTabBar('left')"
      >
        <ChevronLeftIcon :size="14" />
      </Button>

      <div class="tab-bar__tabs">
        <div
          ref="scrollContainerRef"
          class="tab-bar__base-container"
          :class="scrollFadeClass"
          :style="scrollFadeStyle"
          @wheel.prevent="handleWheel"
          @scroll="onScroll"
        >
          <div
            ref="scrollContentRef"
            class="tab-bar__base"
          >
            <TabDraggable
              :items="workspacesStore.currentWorkspace?.tabGroups || []"
              :draggable-bg-color-var="'window-toolbar-color'"
              parent-selector=".tab-bar"
              @set="setTabs($event as TabGroup[])"
              @drag-start="previewEnabled = false"
              @drag-end="previewEnabled = true"
            >
              <template #item="{ item }">
                <Tab
                  :tab-group="(item as TabType[])"
                  :preview-enabled="previewEnabled"
                  :user-directories="userDirectories"
                  @close-tab="closeTabGroup($event)"
                />
              </template>
            </TabDraggable>
          </div>
        </div>

        <div
          v-if="hasOverflow"
          ref="scrollbarTrackRef"
          class="tab-bar__scrollbar"
          @pointerdown="handleScrollbarTrackPointerDown"
        >
          <div
            ref="scrollbarThumbRef"
            class="tab-bar__scrollbar-thumb"
            :class="{ 'tab-bar__scrollbar-thumb--dragging': isDraggingThumb }"
            :style="scrollbarThumbStyle"
            @pointerdown.stop="handleThumbPointerDown"
            @pointermove="handleThumbPointerMove"
            @pointerup="handleThumbPointerUp"
            @pointercancel="handleThumbPointerUp"
          />
        </div>
      </div>

      <Button
        v-if="hasOverflow"
        class="tab-bar__control tab-bar__scroll-button tab-bar__scroll-button--right"
        variant="ghost"
        size="sm"
        :disabled="!canScrollRight"
        :aria-label="t('tabs.scrollTabsRight')"
        @click="scrollTabBar('right')"
      >
        <ChevronRightIcon :size="14" />
      </Button>

      <DropdownMenu
        v-if="hasOverflow"
        v-model:open="isTabListOpen"
      >
        <DropdownMenuTrigger as-child>
          <Button
            class="tab-bar__control tab-bar__tab-list-button"
            variant="ghost"
            size="sm"
            :aria-label="t('tabs.tabList')"
          >
            <ListIcon :size="14" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          class="tab-bar__tab-list"
          :aria-label="t('tabs.tabList')"
        >
          <DropdownMenuItem
            v-for="tabGroup in tabGroups"
            :key="tabGroup[0]?.id"
            :title="readTabGroupTitle(tabGroup)"
            :data-active="isActiveTabGroup(tabGroup) ? 'true' : undefined"
            @select="openTabFromList(tabGroup)"
          >
            <component
              :is="readTabGroupIcon(tabGroup)"
              :size="16"
              class="tab-bar__tab-list-icon"
            />
            <span class="tab-bar__tab-list-details">
              <bdi class="tab-bar__tab-list-name">{{ readTabGroupLabel(tabGroup) }}</bdi>
              <span
                v-if="readTabGroupPath(tabGroup)"
                class="tab-bar__tab-list-path"
                dir="ltr"
              >{{ readTabGroupPath(tabGroup) }}</span>
            </span>
            <CheckIcon
              v-if="isActiveTabGroup(tabGroup)"
              :size="14"
              class="tab-bar__tab-list-check"
            />
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Tooltip>
        <TooltipTrigger as-child>
          <Button
            class="tab-bar__add-tab-button"
            variant="ghost"
            size="sm"
            @click="openNewTabGroup()"
          >
            <PlusIcon :size="14" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>
          <div class="tab-bar__tooltip">
            <div class="tab-bar__tooltip-row">
              {{ t('tabs.newTab') }}
              <ContextMenuShortcut>{{ shortcutsStore.getShortcutLabel('openNewTab') }}</ContextMenuShortcut>
            </div>
            <div class="tab-bar__tooltip-row">
              {{ t('shortcuts.duplicateCurrentTab') }}
              <ContextMenuShortcut>{{ shortcutsStore.getShortcutLabel('duplicateCurrentTab') }}</ContextMenuShortcut>
            </div>
          </div>
        </TooltipContent>
      </Tooltip>
    </div>
  </Teleport>
</template>

<style>
.tab-bar,
.tab-bar * {
  -webkit-app-region: no-drag;
}

.tab-bar {
  display: flex;
  max-width: 100%;
  height: 100%;
  align-items: center;
  gap: 4px;
}

.tab-bar__tabs {
  position: relative;
  display: flex;
  overflow: hidden;
  min-width: 0;
  max-width: 100%;
  height: 100%;
  flex: 0 1 auto;
  align-items: center;
}

.tab-bar__base-container {
  display: flex;
  overflow: auto;
  width: 100%;
  min-width: 0;
  max-width: 100%;
  align-items: center;
  scrollbar-width: none;
}

.tab-bar__base {
  display: flex;
  width: fit-content;
  height: calc(var(--window-toolbar-height) - 4px);
  align-items: center;
  justify-content: center;
}

.tab-bar__control {
  flex-shrink: 0;
  padding: 0 0.375rem;
  color: hsl(var(--muted-foreground));
}

.tab-bar__control[data-state="open"] {
  background-color: hsl(var(--primary) / 12%);
  color: hsl(var(--foreground));
}

.tab-bar__scrollbar {
  position: absolute;
  right: 0;
  bottom: 1px;
  left: 0;
  height: 12px;
  cursor: pointer;
  touch-action: none;
}

.tab-bar__scrollbar-thumb {
  position: absolute;
  top: 6px;
  height: 3px;
  border-radius: 999px;
  background-color: hsl(var(--muted-foreground) / 35%);
  cursor: grab;
  transition: background-color var(--motion-quick) var(--motion-ease);
}

.tab-bar__scrollbar:hover .tab-bar__scrollbar-thumb,
.tab-bar__scrollbar-thumb--dragging {
  background-color: hsl(var(--foreground) / 55%);
}

.tab-bar__scrollbar-thumb--dragging {
  cursor: grabbing;
}

.tab-bar__tab-list {
  width: min(22rem, calc(100vw - 1rem));
  max-height: min(60vh, var(--reka-dropdown-menu-content-available-height, 60vh));
  overflow-y: auto;
}

.tab-bar__tab-list-icon {
  flex-shrink: 0;
  color: hsl(var(--primary));
}

.tab-bar__tab-list-details {
  display: grid;
  min-width: 0;
  flex: 1;
}

.tab-bar__tab-list-name,
.tab-bar__tab-list-path {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tab-bar__tab-list-path {
  color: hsl(var(--muted-foreground));
  font-size: 0.75rem;
  line-height: 1.4;
}

.tab-bar__tab-list-check {
  flex-shrink: 0;
  margin-left: auto;
  color: hsl(var(--primary));
}

.tab-bar__tab-list [data-active="true"] {
  color: hsl(var(--foreground));
}

.tab-bar__add-tab-button {
  flex-shrink: 0;
  color: hsl(var(--muted-foreground));
}

.tab-bar__tooltip {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.tab-bar__tooltip-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.tab-bar--compact {
  width: 100%;
  height: var(--window-toolbar-height);
  padding: 0;
}

.tab-bar--compact .tab-bar__tabs {
  flex: 1 1 auto;
}

.tab-bar--compact .tab-bar__base-container {
  overflow: auto hidden;
  min-width: 0;
  flex: 1;
}
</style>
