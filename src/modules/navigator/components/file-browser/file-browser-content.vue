<!-- SPDX-License-Identifier: GPL-3.0-or-later
License: GNU GPLv3 or later. See the license file in the project root for more information.
Copyright © 2021 - present Aleksey Hoffman. All rights reserved.
-->

<script setup lang="ts">
import { computed, ref, type ComponentPublicInstance } from 'vue';
import { useI18n } from 'vue-i18n';
import {
  ScrollAreaCorner,
  ScrollAreaRoot,
  ScrollAreaViewport,
} from 'reka-ui';
import { ScrollBar } from '@/components/ui/scroll-area';
import FileBrowserListHeader from './file-browser-list-header.vue';
import FileBrowserContentBody from './file-browser-content-body.vue';
import { useFileBrowserContext } from './composables/use-file-browser-context';
import { useFileBrowserListColumns } from './composables/use-file-browser-list-columns';
import { useUserSettingsStore } from '@/stores/storage/user-settings';
import type { NavigatorViewMode } from '@/types/user-settings';
import { getPathDisplayName } from '@/utils/normalize-path';
import { isLocationsVirtualPath } from '@/utils/virtual-locations';
import {
  getNavigatorGridViewMetrics,
  resolveNavigatorViewForLayout,
} from '@/modules/navigator/utils/navigator-view-mode';
import {
  getFileBrowserGridGap,
  getFileBrowserListSideGutter,
} from './utils/file-browser-layout-gaps';

const props = withDefaults(defineProps<{
  layout?: 'list' | 'grid';
  view?: NavigatorViewMode;
  trackRelativeTime?: boolean;
}>(), {
  layout: undefined,
  view: undefined,
  trackRelativeTime: true,
});

const ctx = useFileBrowserContext();
const { t } = useI18n();
const userSettingsStore = useUserSettingsStore();
const { listColumnsTemplate, setScrollViewportElement, autoFitEnabled } = useFileBrowserListColumns();
const effectiveView = computed(() => resolveNavigatorViewForLayout(props.view, props.layout ?? 'list'));
const isTableView = computed(() => props.layout === 'list' && effectiveView.value === 'table');
const isCompactList = computed(() => props.layout === 'list' && effectiveView.value === 'list');
const isAutoFitList = computed(() => isTableView.value && autoFitEnabled.value);
const isLocationsView = computed(() => isLocationsVirtualPath(ctx.currentPath.value));
const showHorizontalScrollBar = computed(() => (
  !isAutoFitList.value && !isCompactList.value && !isLocationsView.value
));
const listColumnFillWidth = computed(() => {
  return isTableView.value
    && !autoFitEnabled.value
    && userSettingsStore.userSettings.navigator.listColumnFillWidth;
});
const contentStyle = computed(() => {
  const listSideGutter = getFileBrowserListSideGutter(ctx.increaseFileViewGaps.value);
  const gridGap = getFileBrowserGridGap(ctx.increaseFileViewGaps.value);
  const gridMetrics = getNavigatorGridViewMetrics();

  return {
    '--file-browser-list-columns': listColumnsTemplate.value,
    '--file-browser-list-side-gutter': `${listSideGutter}px`,
    '--file-browser-grid-gap': `${gridGap}px`,
    '--navigator-grid-view-entry-height': `${gridMetrics.fileHeight}px`,
    '--navigator-grid-view-dir-entry-height': `${gridMetrics.dirHeight}px`,
  };
});
const hasEntries = computed(() => !ctx.isLoading.value && !ctx.error.value && !ctx.isDirectoryEmpty.value);
const showListHeader = computed(() => isTableView.value && !isLocationsView.value);
/** The header is outside of the scrolled list, so the grid starts here and not at the list. */
const gridAttributes = computed(() => props.layout !== 'grid' && hasEntries.value && !isLocationsView.value
  ? {
      'role': 'grid',
      'aria-label': getPathDisplayName(ctx.currentPath.value, t) || ctx.currentPath.value,
      'aria-multiselectable': true,
      'aria-rowcount': ctx.virtualRows.value.length + 1,
    }
  : {});
const listHeaderRef = ref<InstanceType<typeof FileBrowserListHeader> | null>(null);

function handleScrollViewportRef(element: Element | ComponentPublicInstance | null) {
  ctx.setScrollViewportRef(element);
  setScrollViewportElement(element);
}

function handleViewportScroll(event: Event) {
  ctx.handleVirtualScroll(event);

  const viewport = event.target;

  if (!(viewport instanceof HTMLElement)) {
    return;
  }

  listHeaderRef.value?.syncHorizontalScroll(viewport.scrollLeft);
}
</script>

<template>
  <div
    v-bind="gridAttributes"
    class="file-browser__content"
    :class="{
      'file-browser__content--fill-column-width': listColumnFillWidth,
      'file-browser__content--auto-fit-columns': isAutoFitList,
      'file-browser__content--grid': props.layout === 'grid',
      'file-browser__content--increased-gaps': ctx.increaseFileViewGaps,
      'file-browser__content--horizontal-scroll-hidden': !showHorizontalScrollBar,
      [`file-browser__content--view-${effectiveView}`]: true,
    }"
    :style="contentStyle"
  >
    <div
      v-if="showListHeader"
      class="file-browser__list-header-shell"
    >
      <FileBrowserListHeader ref="listHeaderRef" />
    </div>

    <ScrollAreaRoot
      type="auto"
      class="file-browser__content-scroll"
    >
      <ScrollAreaViewport
        :ref="handleScrollViewportRef"
        class="file-browser__scroll-area-viewport"
        @scroll.passive="handleViewportScroll"
      >
        <div
          class="file-browser__content-inner"
          :class="{
            'file-browser__content-inner--side-gutter':
              ctx.isLoading.value || !!ctx.error.value || ctx.isDirectoryEmpty.value,
          }"
          @pointerdown="ctx.handleEntriesContainerPointerDown"
        >
          <FileBrowserContentBody
            :layout="props.layout"
            :view="effectiveView"
            :track-relative-time="props.trackRelativeTime"
          />
        </div>
      </ScrollAreaViewport>
      <ScrollBar
        v-if="showHorizontalScrollBar"
        orientation="horizontal"
      />
      <ScrollBar orientation="vertical" />
      <ScrollAreaCorner />
    </ScrollAreaRoot>
  </div>
</template>

<style scoped>
.file-browser__content {
  position: relative;
  display: flex;
  overflow: hidden;
  min-height: 0;
  flex: 1;
  flex-direction: column;
  background-color: hsl(var(--file-browser-surface));

  --file-browser-list-row-padding-y: 5px;
  --file-browser-list-row-padding-x: 16px;
  --file-browser-list-header-padding-x: 16px;
  --file-browser-list-header-padding-y: 10px;
  --file-browser-list-header-height: calc((var(--file-browser-list-header-padding-y) * 2) + 1rem + 1px);
  --file-browser-grid-section-header-height: calc(8px + 2px + 1rem + 16px);
  --file-browser-grid-section-header-bleed: 1px;
  --file-browser-list-column-gap: 16px;
  --file-browser-grid-gap: 12px;
  --file-browser-list-side-gutter: 0;
  --file-browser-list-fill-width-inset: var(--file-browser-list-row-padding-x);
  --file-browser-scrollbar-gutter: 0;
  --file-browser-list-columns: minmax(300px, 1fr) minmax(70px, 90px) minmax(50px, 100px) minmax(60px, 160px) minmax(120px, 160px) minmax(140px, 180px) minmax(90px, 130px) minmax(50px, 80px) minmax(90px, 120px);
}

.file-browser__content--grid {
  --file-browser-scrollbar-gutter: 1.25rem;
}

.file-browser__content--view-list :deep(.file-browser-list-view__column-width-sizer) {
  display: none;
}

.file-browser__content--view-list :deep(.file-browser-list-view__entry) {
  width: 100%;
  min-width: 0;
  max-width: 100%;
  grid-template-columns: minmax(0, 1fr);
}

.file-browser__content--view-list :deep(.file-browser-list-view__entry > :not(.file-browser-list-view__entry-name)) {
  display: none;
}

.file-browser__content--grid :deep(.file-browser__entries-container),
.file-browser__content--grid .file-browser__content-inner--side-gutter {
  padding-inline: var(--file-browser-scrollbar-gutter);
}

.file-browser__content--increased-gaps:not(.file-browser__content--grid) {
  --file-browser-scrollbar-gutter: 20px;
}

.file-browser__content--increased-gaps:not(.file-browser__content--grid) :deep(.file-browser__entries-container),
.file-browser__content--increased-gaps:not(.file-browser__content--grid) .file-browser__content-inner--side-gutter {
  padding-inline: var(--file-browser-list-side-gutter);
}

.file-browser__content--increased-gaps:not(.file-browser__content--grid) .file-browser__list-header-shell {
  padding-inline: var(--file-browser-list-side-gutter);
}

.file-browser__list-header-shell {
  width: 100%;
  flex-shrink: 0;
  padding-inline-end: var(--file-browser-scrollbar-gutter);
}

.file-browser__content-scroll {
  position: relative;
  display: flex;
  overflow: hidden;
  min-height: 0;
  flex: 1;
  flex-direction: column;
}

:global(.file-browser__scroll-area-viewport) {
  overflow: auto !important;
  width: 100%;
  height: 100%;
  min-height: 0;
  flex: 1;
  align-self: stretch;
  border: none;
  border-radius: inherit;
  outline: none;
}

:global(.file-browser__scroll-area-viewport > div) {
  display: flex;
  width: 100%;
  min-height: 100%;
  box-sizing: border-box;
  flex: 1 1 auto;
  flex-direction: column;
}

.file-browser__content-inner {
  display: flex;
  min-height: 0;
  flex: 1;
  flex-direction: column;
}

.file-browser__content:not(.file-browser__content--grid, .file-browser__content--increased-gaps) :deep(.file-browser__entries-container),
.file-browser__content:not(.file-browser__content--grid, .file-browser__content--increased-gaps) .file-browser__content-inner--side-gutter {
  padding-inline-end: var(--file-browser-scrollbar-gutter);
}

:deep(.file-browser-list-view .sigma-ui-scroll-area-scrollbar) {
  z-index: 5;
}

.file-browser__content--horizontal-scroll-hidden :deep(.file-browser__scroll-area-viewport) {
  overflow-x: hidden !important;
}

.file-browser__content--auto-fit-columns :deep(.file-browser-list-view__column-width-sizer) {
  display: none;
}

.file-browser__content--fill-column-width :deep(.file-browser-list-view__entry),
.file-browser__content--fill-column-width :deep(.file-browser-loading__row) {
  width: 100%;
  min-width: calc(100% - var(--file-browser-list-fill-width-inset));
  max-width: 100%;
}

.file-browser__content--fill-column-width :deep(.file-browser-list-view__column-width-sizer) {
  width: 100%;
  min-width: calc(100% - var(--file-browser-list-fill-width-inset));
  max-width: 100%;
  padding: 0;
}

:global(.file-browser-box-selection-overlay) {
  position: absolute;
  z-index: 9;
  top: 0;
  left: 0;
  display: none;
  box-sizing: border-box;
  border: 1px solid hsl(var(--primary) / 55%);
  background: hsl(var(--primary) / 18%);
  pointer-events: none;
  will-change: transform, width, height;
}
</style>
