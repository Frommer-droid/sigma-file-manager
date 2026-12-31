// SPDX-License-Identifier: GPL-3.0-or-later
// License: GNU GPLv3 or later. See the license file in the project root for more information.
// Copyright © 2021 - present Aleksey Hoffman. All rights reserved.

import type { DirEntry } from '@/types/dir-entry';
import type {
  DateTime,
  ListColumnWidths,
  ListReorderableColumnId,
  ListSortColumn,
} from '@/types/user-settings';
import type { ItemTag } from '@/types/user-stats';
import type { useDirSizesStore } from '@/stores/runtime/dir-sizes';
import type { useItemCountsStore } from '@/stores/runtime/item-counts';
import type { useLinkMetadataStore } from '@/stores/runtime/link-metadata';
import type { useMediaDetailsStore } from '@/stores/runtime/media-details';
import type { useUserStatsStore } from '@/stores/storage/user-stats';
import { formatBytes } from '@/modules/navigator/components/file-browser/utils';
import {
  getKnownDirSizeBytes,
  getSettledDirSizeDisplay,
  UNKNOWN_DIR_SIZE,
} from '@/utils/dir-size-display';
import {
  getDirEntryKindKey,
  getDirEntryLinksDisplay,
  getDirEntryLinkStatusKey,
} from '@/utils/dir-entry-link-metadata';
import { getOriginalLocationDisplay } from '@/utils/trash-entry';
import {
  formatAbsoluteDateDisplay,
  formatRelativeDateDisplay,
} from '@/utils/relative-date-display';
import {
  getMediaColumnText,
  getMediaDateTimestamp,
  isMediaListColumnId,
} from '@/utils/media-details';
import { getTagsByIdsInListOrder } from '@/utils/item-tag-order';
import { normalizePathForComparison } from '@/utils/file-operation-paths';

/** Matches the header item button styles in file-browser-list-view.vue / header cell. */
const AUTO_FIT_HEADER_PADDING_X = 6;
const AUTO_FIT_HEADER_GAP = 8;
const AUTO_FIT_HEADER_ICON_SIZE = 12;
const AUTO_FIT_CELL_TEXT_BUFFER = 2;

export interface FileBrowserAutoFitTextContext {
  dirSizesStore: ReturnType<typeof useDirSizesStore>;
  itemCountsStore: ReturnType<typeof useItemCountsStore>;
  linkMetadataStore: ReturnType<typeof useLinkMetadataStore>;
  mediaDetailsStore: ReturnType<typeof useMediaDetailsStore>;
  userStatsStore: ReturnType<typeof useUserStatsStore>;
  translate: (key: string, params?: Record<string, unknown>) => string;
  locale: string;
  dateTime: DateTime;
  referenceNowMs: number;
  showHiddenFiles: boolean;
}

interface AutoFitTagIndex {
  tags: ItemTag[];
  tagIdsByPath: Map<string, string[]>;
}

export function getAutoFitHeaderWidth(
  columnId: ListReorderableColumnId,
  label: string,
  sortColumn: ListSortColumn | null,
  measureText: (text: string) => number,
): number {
  let width = measureText(label.toUpperCase()) + AUTO_FIT_HEADER_PADDING_X * 2;

  if (columnId === 'size') {
    width += AUTO_FIT_HEADER_GAP + AUTO_FIT_HEADER_ICON_SIZE;
  }

  if (sortColumn === columnId) {
    width += AUTO_FIT_HEADER_GAP + AUTO_FIT_HEADER_ICON_SIZE;
  }

  return Math.ceil(width);
}

function createAutoFitTagIndex(context: FileBrowserAutoFitTextContext): AutoFitTagIndex {
  const tagIdsByPath = new Map<string, string[]>();

  for (const taggedItem of context.userStatsStore.taggedItems) {
    tagIdsByPath.set(normalizePathForComparison(taggedItem.path), taggedItem.tagIds);
  }

  return {
    tags: context.userStatsStore.tags,
    tagIdsByPath,
  };
}

function getDateTexts(timestamp: number, context: FileBrowserAutoFitTextContext): string[] {
  return [
    formatRelativeDateDisplay({
      timestamp,
      referenceNowMs: context.referenceNowMs,
      dateTimeOptions: context.dateTime,
      appLocale: context.locale,
      translate: (key, values) => context.translate(
        key,
        values as Record<string, unknown> | undefined,
      ),
    }),
    formatAbsoluteDateDisplay(timestamp, context.dateTime, context.locale),
  ];
}

function getSizeText(entry: DirEntry, context: FileBrowserAutoFitTextContext): string {
  if (entry.is_file) {
    return formatBytes(entry.size);
  }

  const knownSize = getKnownDirSizeBytes(entry);

  if (knownSize !== null) {
    return formatBytes(knownSize);
  }

  const sizeInfo = context.dirSizesStore.getSize(entry.path);

  if (!sizeInfo) {
    return UNKNOWN_DIR_SIZE;
  }

  const settledSize = getSettledDirSizeDisplay(sizeInfo);

  if (settledSize) {
    return settledSize.text;
  }

  if (sizeInfo.status === 'Loading' && sizeInfo.size > 0) {
    return formatBytes(sizeInfo.size);
  }

  return UNKNOWN_DIR_SIZE;
}

function getTagText(
  entry: DirEntry,
  context: FileBrowserAutoFitTextContext,
  tagIndex: AutoFitTagIndex,
): string {
  const tagIds = tagIndex.tagIdsByPath.get(normalizePathForComparison(entry.path)) ?? [];

  if (tagIds.length === 0) {
    return context.translate('tags.title');
  }

  const tags = getTagsByIdsInListOrder(tagIndex.tags, tagIds);

  return tags.map(tag => tag.name).join(', ');
}

export function getFileBrowserAutoFitCellTexts(
  columnId: ListReorderableColumnId,
  entry: DirEntry,
  context: FileBrowserAutoFitTextContext,
  tagIndex: AutoFitTagIndex,
): string[] {
  const linkedEntry = context.linkMetadataStore.mergeEntry(entry);
  const mergedEntry = context.itemCountsStore.mergeEntry(linkedEntry, context.showHiddenFiles);

  switch (columnId) {
    case 'items':
      return [
        mergedEntry.is_file || mergedEntry.item_count === null
          ? '—'
          : context.translate('common.itemCount', { count: mergedEntry.item_count }),
      ];
    case 'size':
      return [getSizeText(mergedEntry, context)];
    case 'modified':
      return getDateTexts(mergedEntry.modified_time, context);
    case 'created':
      return getDateTexts(mergedEntry.created_time, context);
    case 'deletedAt':
      return getDateTexts(mergedEntry.trash_metadata?.deleted_at ?? 0, context);
    case 'originalLocation':
      return [getOriginalLocationDisplay(mergedEntry, context.translate)];
    case 'tags':
      return [getTagText(mergedEntry, context, tagIndex)];
    case 'kind':
      return [context.translate(getDirEntryKindKey(mergedEntry))];
    case 'extension':
      return [mergedEntry.is_dir ? '' : (mergedEntry.ext ?? '')];
    case 'links':
      return [getDirEntryLinksDisplay(mergedEntry)];

    case 'linkStatus': {
      const statusKey = getDirEntryLinkStatusKey(mergedEntry);

      return [statusKey ? context.translate(statusKey) : '—'];
    }

    case 'dateTaken': {
      const details = context.mediaDetailsStore.getDetails(mergedEntry);
      const timestamp = details ? getMediaDateTimestamp(details) : 0;

      return timestamp ? getDateTexts(timestamp, context) : ['—'];
    }

    default: {
      if (isMediaListColumnId(columnId)) {
        const details = context.mediaDetailsStore.getDetails(mergedEntry);

        return [
          getMediaColumnText(details, columnId, context.locale, context.translate) ?? '—',
        ];
      }

      return [];
    }
  }
}

export interface ComputeAutoFitColumnWidthsInput {
  entries: readonly DirEntry[];
  columns: readonly ListReorderableColumnId[];
  sortColumn: ListSortColumn | null;
  getHeaderLabel: (columnId: ListReorderableColumnId) => string;
  measureHeaderText: (text: string) => number;
  measureCellText: (text: string) => number;
  textContext: FileBrowserAutoFitTextContext;
}

export function computeAutoFitColumnWidths(
  input: ComputeAutoFitColumnWidthsInput,
): Partial<Record<ListReorderableColumnId, number>> {
  const widths: Partial<Record<ListReorderableColumnId, number>> = {};

  if (input.columns.length === 0) {
    return widths;
  }

  const maxWidths = new Map<ListReorderableColumnId, number>();

  for (const columnId of input.columns) {
    maxWidths.set(columnId, getAutoFitHeaderWidth(
      columnId,
      input.getHeaderLabel(columnId),
      input.sortColumn,
      input.measureHeaderText,
    ));
  }

  const tagIndex = createAutoFitTagIndex(input.textContext);

  for (const entry of input.entries) {
    for (const columnId of input.columns) {
      const texts = getFileBrowserAutoFitCellTexts(columnId, entry, input.textContext, tagIndex);

      for (const text of texts) {
        if (!text) {
          continue;
        }

        const width = input.measureCellText(text) + AUTO_FIT_CELL_TEXT_BUFFER;
        const currentWidth = maxWidths.get(columnId) ?? 0;

        if (width > currentWidth) {
          maxWidths.set(columnId, width);
        }
      }
    }
  }

  for (const columnId of input.columns) {
    widths[columnId] = Math.ceil(maxWidths.get(columnId) ?? 0);
  }

  return widths;
}

export interface BuildAutoFitListColumnsTemplateInput {
  columns: readonly ListReorderableColumnId[];
  naturalWidths: Partial<Record<ListReorderableColumnId, number>>;
  overrides?: ListColumnWidths;
  previewWidths?: ListColumnWidths;
  availableTrackWidth: number;
}

export function buildAutoFitListColumnsTemplate(input: BuildAutoFitListColumnsTemplateInput): string {
  if (input.columns.length === 0) {
    return 'minmax(0, 1fr)';
  }

  const naturalWidths = input.columns.map(columnId => (
    Math.max(0, Math.ceil(input.naturalWidths[columnId] ?? 0))
  ));
  const widths = input.columns.map((columnId, index) => {
    const naturalWidth = naturalWidths[index];
    const previewWidth = input.previewWidths?.[columnId];

    if (typeof previewWidth === 'number' && Number.isFinite(previewWidth)) {
      return Math.max(naturalWidth, previewWidth);
    }

    const overrideWidth = input.overrides?.[columnId];

    if (typeof overrideWidth === 'number' && Number.isFinite(overrideWidth)) {
      return Math.max(naturalWidth, overrideWidth);
    }

    return naturalWidth;
  });

  const availableWidth = input.availableTrackWidth;

  if (availableWidth > 0) {
    input.columns.forEach((columnId, index) => {
      const previewWidth = input.previewWidths?.[columnId];

      if (typeof previewWidth !== 'number' || !Number.isFinite(previewWidth)) {
        return;
      }

      const otherWidths = widths.reduce((sum, width, widthIndex) => (
        widthIndex === index ? sum : sum + width
      ), 0);
      const maxWidth = Math.max(naturalWidths[index], availableWidth - otherWidths);

      widths[index] = Math.max(naturalWidths[index], Math.min(widths[index], maxWidth));
    });
  }

  const totalWidth = widths.reduce((sum, width) => sum + width, 0);
  const scale = availableWidth > 0 && totalWidth > availableWidth
    ? availableWidth / totalWidth
    : 1;
  const finalWidths = widths.map(width => Math.floor(width * scale * 100) / 100);

  return ['minmax(0, 1fr)', ...finalWidths.map(width => `${width}px`)].join(' ');
}
