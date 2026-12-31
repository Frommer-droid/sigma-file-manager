// SPDX-License-Identifier: GPL-3.0-or-later
// License: GNU GPLv3 or later. See the license file in the project root for more information.
// Copyright © 2021 - present Aleksey Hoffman. All rights reserved.

import {
  computed,
  inject,
  nextTick,
  onScopeDispose,
  provide,
  ref,
  watch,
  type ComponentPublicInstance,
  type InjectionKey,
  type Ref,
} from 'vue';
import { useDebounceFn } from '@vueuse/core';
import { useI18n } from 'vue-i18n';
import type {
  ListColumnFlexWeights,
  ListColumnWidths,
  ListReorderableColumnId,
} from '@/types/user-settings';
import { useUserSettingsStore } from '@/stores/storage/user-settings';
import { useDirSizesStore } from '@/stores/runtime/dir-sizes';
import { useItemCountsStore } from '@/stores/runtime/item-counts';
import { useLinkMetadataStore } from '@/stores/runtime/link-metadata';
import { useMediaDetailsStore } from '@/stores/runtime/media-details';
import { useUserStatsStore } from '@/stores/storage/user-stats';
import { persistNavigatorFolderColumnWidth } from '@/modules/navigator/utils/persist-navigator-folder-settings';
import { resolveNavigatorFolderSettings } from '@/modules/navigator/utils/resolve-navigator-folder-settings';
import {
  buildListColumnsGridTemplate,
  clampListColumnWidth,
  convertWidthsToFlexWeights,
  getListColumnDefinition,
  getVisibleListColumnDefinitions,
  measureHeaderColumnWidths,
  normalizeListColumnOrder,
  redistributeListColumnWidths,
  type FileBrowserListColumnId,
} from '../utils/file-browser-list-columns';
import { getFileBrowserListColumnSettings } from '../utils/file-browser-list-column-settings';
import {
  buildAutoFitListColumnsTemplate,
  computeAutoFitColumnWidths,
} from '../utils/file-browser-auto-fit-columns';
import { getFileBrowserListColumnLabel } from '../utils/file-browser-sort-columns';
import { useFileBrowserContext, type FileBrowserContext } from './use-file-browser-context';
import {
  refreshScrollAreaHorizontalMetrics,
  resolveScrollAreaViewportElement,
} from '../utils/refresh-scroll-area-horizontal';

export interface FileBrowserListColumnsContext {
  listColumnsTemplate: Ref<string>;
  activeResizeColumnId: Ref<FileBrowserListColumnId | null>;
  resizePreviewWidths: Ref<ListColumnWidths>;
  autoFitEnabled: Ref<boolean>;
  setMeasuredColumnWidths: (columnWidths: ListColumnWidths) => void;
  setHeaderGridElement: (headerGridElement: HTMLElement | null) => void;
  setScrollViewportElement: (scrollViewportElement: Element | ComponentPublicInstance | null) => void;
  beginColumnResize: (
    columnId: FileBrowserListColumnId,
    startWidth: number,
  ) => void;
  updateColumnResize: (columnId: FileBrowserListColumnId, width: number) => void;
  finishColumnResize: (columnId: FileBrowserListColumnId) => Promise<void>;
  cancelColumnResize: () => void;
  resetColumnWidth: (columnId: FileBrowserListColumnId) => Promise<void>;
}

const FILE_BROWSER_LIST_COLUMNS_KEY: InjectionKey<FileBrowserListColumnsContext> = Symbol('fileBrowserListColumns');

export function provideFileBrowserListColumns(
  browserContext?: FileBrowserContext,
): FileBrowserListColumnsContext {
  const userSettingsStore = useUserSettingsStore();
  const dirSizesStore = useDirSizesStore();
  const itemCountsStore = useItemCountsStore();
  const linkMetadataStore = useLinkMetadataStore();
  const mediaDetailsStore = useMediaDetailsStore();
  const userStatsStore = useUserStatsStore();
  const { t, locale } = useI18n();
  const ctx = browserContext ?? useFileBrowserContext();
  const activeResizeColumnId = ref<FileBrowserListColumnId | null>(null);
  const resizePreviewWidths = ref<ListColumnWidths>({});
  const resizePreviewFlexWeights = ref<ListColumnFlexWeights>({});
  const resizeStartWidths = ref<ListColumnWidths>({});
  const measuredColumnWidths = ref<ListColumnWidths>({});
  const headerGridElementRef = ref<HTMLElement | null>(null);
  const scrollViewportElementRef = ref<HTMLElement | null>(null);
  const autoFitAvailableTrackWidth = ref(0);
  let headerResizeObserver: ResizeObserver | null = null;
  let hasResizeUpdate = false;

  function translate(key: string, params?: Record<string, unknown>): string {
    return params ? t(key, params) : t(key);
  }

  const columnSettings = computed(() => getFileBrowserListColumnSettings(
    userSettingsStore.userSettings.navigator,
    ctx.currentPath.value,
  ));
  const columnVisibility = computed(() => columnSettings.value.visibility);
  const listColumnFillWidth = computed(() => userSettingsStore.userSettings.navigator.listColumnFillWidth);
  const listColumnOrder = computed(() => columnSettings.value.order);
  const autoFitEnabled = computed(() => userSettingsStore.userSettings.navigator.autoFitColumnWidths !== false);
  const appliedFolderSettings = computed(() => resolveNavigatorFolderSettings(
    userSettingsStore.userSettings.navigator,
    ctx.currentPath.value,
  ));
  const visibleOptionalColumns = computed<ListReorderableColumnId[]>(() => {
    return normalizeListColumnOrder(columnSettings.value.order)
      .filter(columnId => columnSettings.value.visibility[columnId] === true);
  });

  const textWidthCache = new Map<string, number>();
  let measureCanvasContext: CanvasRenderingContext2D | null | undefined;

  function getMeasureCanvasContext(): CanvasRenderingContext2D | null {
    if (measureCanvasContext === undefined) {
      try {
        measureCanvasContext = document.createElement('canvas').getContext('2d');
      }
      catch {
        measureCanvasContext = null;
      }
    }

    return measureCanvasContext;
  }

  function getAppFontFamily(): string {
    const root = document.querySelector('.app-layout') ?? document.body;
    return root ? getComputedStyle(root).fontFamily : 'system-ui';
  }

  function measureTextWithFont(text: string, font: string): number {
    if (!text) {
      return 0;
    }

    const cacheKey = `${font}\u0000${text}`;
    const cachedWidth = textWidthCache.get(cacheKey);

    if (cachedWidth !== undefined) {
      return cachedWidth;
    }

    const context = getMeasureCanvasContext();
    let width: number;

    if (!context) {
      width = text.length * 7;
    }
    else {
      context.font = font;
      width = context.measureText(text).width;
    }

    if (textWidthCache.size > 50000) {
      textWidthCache.clear();
    }

    textWidthCache.set(cacheKey, width);
    return width;
  }

  function areColumnWidthsEqual(left: ListColumnWidths, right: ListColumnWidths) {
    const leftEntries = Object.entries(left);
    const rightEntries = Object.entries(right);

    if (leftEntries.length !== rightEntries.length) {
      return false;
    }

    return leftEntries.every(([columnId, width]) => {
      return right[columnId as keyof ListColumnWidths] === width;
    });
  }

  function setMeasuredColumnWidths(columnWidths: ListColumnWidths) {
    if (areColumnWidthsEqual(measuredColumnWidths.value, columnWidths)) {
      return;
    }

    measuredColumnWidths.value = columnWidths;
  }

  function measureAutoFitAvailableTrackWidth() {
    const element = headerGridElementRef.value;

    if (!element) {
      autoFitAvailableTrackWidth.value = 0;
      return;
    }

    const style = getComputedStyle(element);
    const paddingLeft = Number.parseFloat(style.paddingLeft) || 0;
    const paddingRight = Number.parseFloat(style.paddingRight) || 0;
    const columnGap = Number.parseFloat(style.columnGap) || 0;
    const columnCount = visibleOptionalColumns.value.length + 1;
    const contentWidth = element.clientWidth - paddingLeft - paddingRight;
    const tracksWidth = contentWidth - Math.max(0, columnCount - 1) * columnGap;

    autoFitAvailableTrackWidth.value = Math.max(0, tracksWidth);
  }

  watch(headerGridElementRef, (element) => {
    headerResizeObserver?.disconnect();
    headerResizeObserver = null;

    if (!element) {
      autoFitAvailableTrackWidth.value = 0;
      return;
    }

    headerResizeObserver = new ResizeObserver(measureAutoFitAvailableTrackWidth);
    headerResizeObserver.observe(element);
    measureAutoFitAvailableTrackWidth();
  }, { flush: 'post' });

  watch(
    [visibleOptionalColumns, autoFitEnabled, () => ctx.increaseFileViewGaps.value],
    () => {
      void nextTick(() => measureAutoFitAvailableTrackWidth());
    },
    { flush: 'post' },
  );

  onScopeDispose(() => {
    headerResizeObserver?.disconnect();
    headerResizeObserver = null;
  });

  function setHeaderGridElement(headerGridElement: HTMLElement | null) {
    headerGridElementRef.value = headerGridElement;
  }

  function setScrollViewportElement(scrollViewportElement: Element | ComponentPublicInstance | null) {
    const rawElement = scrollViewportElement instanceof HTMLElement
      ? scrollViewportElement
      : scrollViewportElement && '$el' in scrollViewportElement && scrollViewportElement.$el instanceof HTMLElement
        ? scrollViewportElement.$el
        : null;

    scrollViewportElementRef.value = rawElement
      ? resolveScrollAreaViewportElement(rawElement)
      : null;
  }

  const autoFitNaturalWidths = computed<Partial<Record<ListReorderableColumnId, number>>>(() => {
    if (!autoFitEnabled.value) {
      return {};
    }

    const columns = visibleOptionalColumns.value;

    if (columns.length === 0) {
      return {};
    }

    const fontFamily = getAppFontFamily();

    return computeAutoFitColumnWidths({
      entries: ctx.entries.value,
      columns,
      sortColumn: appliedFolderSettings.value.listSortColumn,
      getHeaderLabel: columnId => getFileBrowserListColumnLabel(t, columnId),
      measureHeaderText: text => measureTextWithFont(text, `500 12px ${fontFamily}`),
      measureCellText: text => measureTextWithFont(text, `400 12px ${fontFamily}`),
      textContext: {
        dirSizesStore,
        itemCountsStore,
        linkMetadataStore,
        mediaDetailsStore,
        userStatsStore,
        translate,
        locale: locale.value,
        dateTime: userSettingsStore.userSettings.dateTime,
        referenceNowMs: Date.now(),
        showHiddenFiles: ctx.showHiddenFiles.value,
      },
    });
  });

  function getAutoFitMaxColumnWidth(columnId: FileBrowserListColumnId): number {
    const naturalWidths = autoFitNaturalWidths.value;
    const naturalWidth = naturalWidths[columnId as ListReorderableColumnId] ?? 0;

    if (columnId === 'name') {
      return naturalWidth;
    }

    const overrides = appliedFolderSettings.value.listColumnWidths;
    let otherColumnsWidth = 0;

    for (const otherColumnId of visibleOptionalColumns.value) {
      if (otherColumnId === columnId) {
        continue;
      }

      const otherNaturalWidth = naturalWidths[otherColumnId] ?? 0;
      const otherOverride = overrides?.[otherColumnId];
      otherColumnsWidth += Math.max(
        otherNaturalWidth,
        typeof otherOverride === 'number' ? otherOverride : otherNaturalWidth,
      );
    }

    if (autoFitAvailableTrackWidth.value <= 0) {
      return Number.POSITIVE_INFINITY;
    }

    return Math.max(naturalWidth, autoFitAvailableTrackWidth.value - otherColumnsWidth);
  }

  function clampAutoFitColumnWidth(columnId: FileBrowserListColumnId, width: number): number {
    if (columnId === 'name') {
      return width;
    }

    const naturalWidth = autoFitNaturalWidths.value[columnId] ?? 0;
    const maxWidth = getAutoFitMaxColumnWidth(columnId);

    return Math.max(naturalWidth, Math.min(width, maxWidth));
  }

  const autoFitColumnsTemplate = computed(() => {
    return buildAutoFitListColumnsTemplate({
      columns: visibleOptionalColumns.value,
      naturalWidths: autoFitNaturalWidths.value,
      overrides: appliedFolderSettings.value.listColumnWidths,
      previewWidths: resizePreviewWidths.value,
      availableTrackWidth: autoFitAvailableTrackWidth.value,
    });
  });

  const refreshHorizontalScrollArea = useDebounceFn(() => {
    if (!scrollViewportElementRef.value) {
      return;
    }

    refreshScrollAreaHorizontalMetrics(scrollViewportElementRef.value);
  }, 16);

  const listColumnsTemplate = computed(() => {
    if (autoFitEnabled.value) {
      return autoFitColumnsTemplate.value;
    }

    return buildListColumnsGridTemplate(
      columnVisibility.value,
      {
        fillWidth: listColumnFillWidth.value,
        columnWidths: userSettingsStore.userSettings.navigator.listColumnWidths,
        flexWeights: userSettingsStore.userSettings.navigator.listColumnFlexWeights,
        resizePreviewWidths: resizePreviewWidths.value,
        resizePreviewFlexWeights: resizePreviewFlexWeights.value,
        isResizing: activeResizeColumnId.value !== null,
      },
      listColumnOrder.value,
    );
  });

  function clearResizeState() {
    activeResizeColumnId.value = null;
    resizePreviewWidths.value = {};
    resizePreviewFlexWeights.value = {};
    resizeStartWidths.value = {};
    hasResizeUpdate = false;
    document.body.style.removeProperty('cursor');
    document.body.style.removeProperty('user-select');
  }

  async function persistColumnWidth(columnId: FileBrowserListColumnId, width: number) {
    const definition = getListColumnDefinition(columnId);
    const clampedWidth = clampListColumnWidth(width, definition.defaultMin);
    const savedWidths = userSettingsStore.userSettings.navigator.listColumnWidths;
    const currentWidth = savedWidths[columnId];

    if (currentWidth === clampedWidth) {
      return;
    }

    await userSettingsStore.set('navigator.listColumnWidths', {
      ...savedWidths,
      [columnId]: clampedWidth,
    });
  }

  function beginColumnResize(columnId: FileBrowserListColumnId, startWidth: number) {
    if (autoFitEnabled.value) {
      if (columnId === 'name') {
        return;
      }

      activeResizeColumnId.value = columnId;
      hasResizeUpdate = false;
      resizeStartWidths.value = {
        [columnId]: startWidth,
      };
      resizePreviewWidths.value = {
        [columnId]: clampAutoFitColumnWidth(columnId, startWidth),
      };
      document.body.style.cursor = 'col-resize';
      document.body.style.userSelect = 'none';
      return;
    }

    const definition = getListColumnDefinition(columnId);
    const resolvedStartWidth = clampListColumnWidth(startWidth, definition.defaultMin);

    activeResizeColumnId.value = columnId;

    if (listColumnFillWidth.value && headerGridElementRef.value) {
      const visibleDefinitions = getVisibleListColumnDefinitions(
        columnVisibility.value,
        listColumnOrder.value,
      );

      resizeStartWidths.value = measureHeaderColumnWidths(
        headerGridElementRef.value,
        columnVisibility.value,
        listColumnOrder.value,
      );
      resizePreviewFlexWeights.value = convertWidthsToFlexWeights(
        visibleDefinitions,
        resizeStartWidths.value,
      );
    }
    else {
      resizeStartWidths.value = {
        [columnId]: resolvedStartWidth,
      };
      resizePreviewWidths.value = {
        [columnId]: resolvedStartWidth,
      };
    }

    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
  }

  function updateColumnResize(columnId: FileBrowserListColumnId, width: number) {
    if (autoFitEnabled.value) {
      if (columnId === 'name') {
        return;
      }

      hasResizeUpdate = true;
      resizePreviewWidths.value = {
        ...resizePreviewWidths.value,
        [columnId]: clampAutoFitColumnWidth(columnId, width),
      };
      return;
    }

    const definition = getListColumnDefinition(columnId);

    if (listColumnFillWidth.value && Object.keys(resizeStartWidths.value).length > 0) {
      const visibleDefinitions = getVisibleListColumnDefinitions(
        columnVisibility.value,
        listColumnOrder.value,
      );

      const redistributedWidths = redistributeListColumnWidths(
        visibleDefinitions,
        resizeStartWidths.value,
        columnId,
        width,
      );

      resizePreviewFlexWeights.value = convertWidthsToFlexWeights(
        visibleDefinitions,
        redistributedWidths,
      );
      return;
    }

    resizePreviewWidths.value = {
      ...resizePreviewWidths.value,
      [columnId]: clampListColumnWidth(width, definition.defaultMin),
    };
  }

  async function finishColumnResize(columnId: FileBrowserListColumnId) {
    if (autoFitEnabled.value) {
      const previewWidth = resizePreviewWidths.value[columnId];
      const didUpdate = hasResizeUpdate;
      const naturalWidth = autoFitNaturalWidths.value[columnId as ListReorderableColumnId] ?? 0;
      const currentOverride = appliedFolderSettings.value.listColumnWidths?.[columnId];

      clearResizeState();

      if (!didUpdate || previewWidth === undefined || columnId === 'name') {
        return;
      }

      const nextWidth = Math.max(naturalWidth, previewWidth);
      const currentWidth = Math.max(
        naturalWidth,
        typeof currentOverride === 'number' ? currentOverride : naturalWidth,
      );

      if (Math.abs(nextWidth - currentWidth) < 0.5) {
        return;
      }

      if (nextWidth <= naturalWidth + 0.5) {
        await persistNavigatorFolderColumnWidth(ctx.currentPath.value, columnId, null);
        return;
      }

      await persistNavigatorFolderColumnWidth(ctx.currentPath.value, columnId, nextWidth);
      return;
    }

    const previewFlexWeights = { ...resizePreviewFlexWeights.value };
    const previewWidths = { ...resizePreviewWidths.value };
    const isFillWidth = listColumnFillWidth.value;

    clearResizeState();

    if (isFillWidth && Object.keys(previewFlexWeights).length > 0) {
      await userSettingsStore.set('navigator.listColumnFlexWeights', {
        ...userSettingsStore.userSettings.navigator.listColumnFlexWeights,
        ...previewFlexWeights,
      });
      return;
    }

    const previewWidth = previewWidths[columnId];

    if (previewWidth !== undefined) {
      await persistColumnWidth(columnId, previewWidth);
    }
  }

  function cancelColumnResize() {
    clearResizeState();
  }

  async function resetColumnWidth(columnId: FileBrowserListColumnId) {
    if (!autoFitEnabled.value || columnId === 'name') {
      return;
    }

    await persistNavigatorFolderColumnWidth(ctx.currentPath.value, columnId, null);
  }

  watch(listColumnsTemplate, async () => {
    if (activeResizeColumnId.value !== null) {
      return;
    }

    await nextTick();
    refreshHorizontalScrollArea();
  }, { flush: 'post' });

  const context: FileBrowserListColumnsContext = {
    listColumnsTemplate,
    activeResizeColumnId,
    resizePreviewWidths,
    autoFitEnabled,
    setMeasuredColumnWidths,
    setHeaderGridElement,
    setScrollViewportElement,
    beginColumnResize,
    updateColumnResize,
    finishColumnResize,
    cancelColumnResize,
    resetColumnWidth,
  };

  provide(FILE_BROWSER_LIST_COLUMNS_KEY, context);

  return context;
}

export function useFileBrowserListColumns(): FileBrowserListColumnsContext {
  const context = inject(FILE_BROWSER_LIST_COLUMNS_KEY);

  if (!context) {
    throw new Error('useFileBrowserListColumns must be used within a file browser list columns provider');
  }

  return context;
}
