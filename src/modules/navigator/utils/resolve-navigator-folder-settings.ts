// SPDX-License-Identifier: GPL-3.0-or-later
// License: GNU GPLv3 or later. See the license file in the project root for more information.
// Copyright © 2021 - present Aleksey Hoffman. All rights reserved.

import { normalizePathForComparison, type PathResolver } from '@/utils/file-operation-paths';
import { isRecord } from '@/stores/schemas/schema-utils';
import { getFileBrowserSortColumns } from '@/modules/navigator/components/file-browser/utils/file-browser-sort-columns';
import {
  isListReorderableColumnId,
  LIST_COLUMN_VISIBILITY_KEYS,
  normalizeListColumnOrder,
} from '@/modules/navigator/components/file-browser/utils/file-browser-list-columns';
import { isRecycleBinVirtualPath } from '@/utils/virtual-path-constants';
import {
  isNavigatorGrouping,
  type ListColumnOrder,
  type ListColumnVisibility,
  type ListColumnWidths,
  type ListSortColumn,
  type ListSortDirection,
  type NavigatorFolderLayoutName,
  type NavigatorFolderSettings,
  type NavigatorGrouping,
  type NavigatorLayout,
  type UserSettingsNavigator,
} from '@/types/user-settings';
import { resolveNavigatorViewForLayout } from '@/modules/navigator/utils/navigator-view-mode';

export type NavigatorOptionsTarget = 'global' | { folder: string };

export type NavigatorFolderSettingsPatch = Partial<NavigatorFolderSettings>;

type ScalarNavigatorFolderSettingKey = Exclude<
  keyof NavigatorFolderSettings,
  'listColumnWidths' | 'listColumnVisibility' | 'listColumnOrder'
>;

const NAVIGATOR_FOLDER_SETTING_FIELDS = {
  layout: true,
  view: true,
  listSortColumn: true,
  listSortDirection: true,
  gridSortColumn: true,
  gridSortDirection: true,
  showHiddenFiles: true,
  grouping: true,
} satisfies Record<ScalarNavigatorFolderSettingKey, true>;

const NAVIGATOR_FOLDER_SETTING_KEYS = Object.keys(
  NAVIGATOR_FOLDER_SETTING_FIELDS,
) as ScalarNavigatorFolderSettingKey[];

export type StoredNavigatorFolderSettingsMap = Record<string, Record<string, unknown>>;

export function getNavigatorFolderLayoutName(
  layoutName: NavigatorLayout['type']['name'],
): NavigatorFolderLayoutName {
  return layoutName === 'grid' ? 'grid' : 'list';
}

export function toNavigatorFolderLayoutType(
  layoutName: NavigatorFolderLayoutName,
): NavigatorLayout['type'] {
  return {
    title: layoutName === 'grid' ? 'gridLayout' : 'listLayout',
    name: layoutName,
  };
}

function isListSortDirection(value: unknown): value is ListSortDirection {
  return value === 'asc' || value === 'desc';
}

function isNavigatorFolderLayoutName(value: unknown): value is NavigatorFolderLayoutName {
  return value === 'list' || value === 'grid';
}

function resolveFolderLayoutName(value: unknown, fallback: NavigatorFolderLayoutName): NavigatorFolderLayoutName {
  if (value === 'compact-list') {
    return 'list';
  }

  if (isNavigatorFolderLayoutName(value)) {
    return value;
  }

  return fallback;
}

function resolveSortColumn(
  value: unknown,
  fallback: ListSortColumn | null,
  availableColumns: readonly ListSortColumn[],
): ListSortColumn | null {
  if (value === undefined) {
    return fallback;
  }

  if (value === null) {
    return null;
  }

  return availableColumns.find(column => column === value) ?? fallback;
}

function resolveSortDirection(value: unknown, fallback: ListSortDirection): ListSortDirection {
  return isListSortDirection(value) ? value : fallback;
}

function resolveBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function resolveGrouping(value: unknown, fallback: NavigatorGrouping): NavigatorGrouping {
  return isNavigatorGrouping(value) ? value : fallback;
}

function sanitizeFolderColumnWidths(value: unknown): ListColumnWidths {
  if (!isRecord(value)) {
    return {};
  }

  const widths: ListColumnWidths = {};

  for (const [columnId, width] of Object.entries(value)) {
    if (
      isListReorderableColumnId(columnId)
      && typeof width === 'number'
      && Number.isFinite(width)
      && width > 0
    ) {
      widths[columnId] = Math.round(width * 100) / 100;
    }
  }

  return widths;
}

export function sanitizeFolderColumnVisibility(value: unknown): ListColumnVisibility | undefined {
  if (!isRecord(value)) {
    return undefined;
  }

  const visibility: Partial<ListColumnVisibility> = {};

  for (const key of LIST_COLUMN_VISIBILITY_KEYS) {
    if (typeof value[key] === 'boolean') {
      visibility[key] = value[key];
    }
  }

  if (Object.keys(visibility).length === 0) {
    return undefined;
  }

  return visibility as ListColumnVisibility;
}

export function sanitizeFolderColumnOrder(value: unknown): ListColumnOrder | undefined {
  if (!Array.isArray(value)) {
    return undefined;
  }

  return normalizeListColumnOrder(value);
}

export function createNavigatorFolderSettingsSnapshot(
  navigator: UserSettingsNavigator,
): NavigatorFolderSettings {
  const layout = getNavigatorFolderLayoutName(navigator.layout.type.name);

  return {
    layout,
    view: resolveNavigatorViewForLayout(navigator.view, layout),
    listSortColumn: navigator.listSortColumn,
    listSortDirection: navigator.listSortDirection,
    gridSortColumn: navigator.gridSortColumn,
    gridSortDirection: navigator.gridSortDirection,
    showHiddenFiles: navigator.showHiddenFiles,
    grouping: navigator.grouping,
  };
}

/** What a folder looks like until the user changes something in it. */
function createNavigatorFolderSettingsDefaults(
  navigator: UserSettingsNavigator,
  path: string,
): NavigatorFolderSettings {
  const globalSnapshot = createNavigatorFolderSettingsSnapshot(navigator);

  if (!isRecycleBinVirtualPath(path)) {
    return globalSnapshot;
  }

  return {
    ...globalSnapshot,
    listSortColumn: 'deletedAt',
    listSortDirection: 'desc',
    gridSortColumn: 'deletedAt',
    gridSortDirection: 'desc',
    showHiddenFiles: true,
    grouping: 'none',
  };
}

function mergeFolderSettingsWithDefaults(
  folderSettings: Record<string, unknown>,
  navigator: UserSettingsNavigator,
  path: string,
): NavigatorFolderSettings {
  const defaults = createNavigatorFolderSettingsDefaults(navigator, path);
  const sortColumns = getFileBrowserSortColumns(path);
  const listColumnWidths = sanitizeFolderColumnWidths(folderSettings.listColumnWidths);
  const listColumnVisibility = sanitizeFolderColumnVisibility(folderSettings.listColumnVisibility);
  const listColumnOrder = sanitizeFolderColumnOrder(folderSettings.listColumnOrder);
  const layout = resolveFolderLayoutName(folderSettings.layout, defaults.layout);
  const view = resolveNavigatorViewForLayout(folderSettings.view, layout, defaults.view);

  return {
    layout,
    view,
    listSortColumn: resolveSortColumn(folderSettings.listSortColumn, defaults.listSortColumn, sortColumns),
    listSortDirection: resolveSortDirection(folderSettings.listSortDirection, defaults.listSortDirection),
    gridSortColumn: resolveSortColumn(folderSettings.gridSortColumn, defaults.gridSortColumn, sortColumns),
    gridSortDirection: resolveSortDirection(folderSettings.gridSortDirection, defaults.gridSortDirection),
    showHiddenFiles: resolveBoolean(folderSettings.showHiddenFiles, defaults.showHiddenFiles),
    grouping: resolveGrouping(folderSettings.grouping, defaults.grouping),
    ...(Object.keys(listColumnWidths).length > 0 ? { listColumnWidths } : {}),
    ...(listColumnVisibility ? { listColumnVisibility } : {}),
    ...(listColumnOrder ? { listColumnOrder } : {}),
  };
}

export function getStoredNavigatorFolderSettingsMap(
  navigator: UserSettingsNavigator,
): StoredNavigatorFolderSettingsMap {
  if (!isRecord(navigator.folderSettings)) {
    return {};
  }

  const storedMap: StoredNavigatorFolderSettingsMap = {};

  for (const [path, folderSettings] of Object.entries(navigator.folderSettings)) {
    if (!isRecord(folderSettings)) {
      continue;
    }

    const comparisonPath = normalizePathForComparison(path);

    if (!comparisonPath) {
      continue;
    }

    storedMap[comparisonPath] = folderSettings;
  }

  return storedMap;
}

export function lookupStoredNavigatorFolderSettings(
  navigator: UserSettingsNavigator,
  path: string,
): Record<string, unknown> | null {
  const comparisonPath = normalizePathForComparison(path);

  if (!comparisonPath || !isRecord(navigator.folderSettings)) {
    return null;
  }

  const directMatch = navigator.folderSettings[comparisonPath];

  if (isRecord(directMatch)) {
    return directMatch;
  }

  for (const [storedPath, folderSettings] of Object.entries(navigator.folderSettings)) {
    if (!isRecord(folderSettings)) {
      continue;
    }

    if (normalizePathForComparison(storedPath) === comparisonPath) {
      return folderSettings;
    }
  }

  return null;
}

export function navigatorFolderSettingsDifferFromDefaults(
  effective: NavigatorFolderSettings,
  defaults: NavigatorFolderSettings,
): boolean {
  return NAVIGATOR_FOLDER_SETTING_KEYS.some(key => effective[key] !== defaults[key]);
}

export function createNavigatorFolderSettingsOverrideSnapshot(
  navigator: UserSettingsNavigator,
  path: string,
  patch: NavigatorFolderSettingsPatch,
): Record<string, unknown> | null {
  const effective = mergeFolderSettingsWithDefaults(
    createNavigatorFolderSettingsWriteSnapshot(navigator, path, patch),
    navigator,
    path,
  );
  const defaults = createNavigatorFolderSettingsDefaults(navigator, path);
  const overrides: Record<string, unknown> = {};

  for (const key of NAVIGATOR_FOLDER_SETTING_KEYS) {
    if (effective[key] !== defaults[key]) {
      overrides[key] = effective[key];
    }
  }

  return Object.keys(overrides).length > 0 ? overrides : null;
}

export function hasNavigatorFolderSettings(
  navigator: UserSettingsNavigator,
  path: string,
): boolean {
  const storedSettings = lookupStoredNavigatorFolderSettings(navigator, path);

  if (!storedSettings) {
    return false;
  }

  if (navigatorFolderSettingsDifferFromDefaults(
    mergeFolderSettingsWithDefaults(storedSettings, navigator, path),
    createNavigatorFolderSettingsDefaults(navigator, path),
  )) {
    return true;
  }

  if (Object.keys(sanitizeFolderColumnWidths(storedSettings.listColumnWidths)).length > 0) {
    return true;
  }

  return Boolean(
    sanitizeFolderColumnVisibility(storedSettings.listColumnVisibility)
    || sanitizeFolderColumnOrder(storedSettings.listColumnOrder),
  );
}

export function getNavigatorFolderColumnWidths(
  navigator: UserSettingsNavigator,
  path: string,
): ListColumnWidths | undefined {
  const storedSettings = lookupStoredNavigatorFolderSettings(navigator, path);

  if (!storedSettings) {
    return undefined;
  }

  const widths = sanitizeFolderColumnWidths(storedSettings.listColumnWidths);

  return Object.keys(widths).length > 0 ? widths : undefined;
}

export function resolveNavigatorFolderSettings(
  navigator: UserSettingsNavigator,
  path: string,
): NavigatorFolderSettings {
  const storedSettings = lookupStoredNavigatorFolderSettings(navigator, path);

  if (!storedSettings) {
    return createNavigatorFolderSettingsDefaults(navigator, path);
  }

  return mergeFolderSettingsWithDefaults(storedSettings, navigator, path);
}

export function createNavigatorFolderSettingsWriteSnapshot(
  navigator: UserSettingsNavigator,
  path: string,
  patch: NavigatorFolderSettingsPatch,
): Record<string, unknown> {
  const storedSettings = lookupStoredNavigatorFolderSettings(navigator, path) ?? {};

  return {
    ...storedSettings,
    ...patch,
  };
}

export function remapNavigatorFolderSettingsPaths(
  folderSettings: StoredNavigatorFolderSettingsMap,
  resolvePath: PathResolver,
): StoredNavigatorFolderSettingsMap | null {
  const movedSettings: typeof folderSettings = {};
  const nextMap: typeof folderSettings = {};

  for (const [path, settings] of Object.entries(folderSettings)) {
    const remappedPath = resolvePath(path);

    if (remappedPath === null || remappedPath === path) {
      nextMap[path] = settings;
    }
    else {
      movedSettings[remappedPath] = settings;
    }
  }

  const takenPaths = new Set(Object.keys(nextMap).map(normalizePathForComparison));

  for (const [path, settings] of Object.entries(movedSettings)) {
    if (!takenPaths.has(normalizePathForComparison(path))) {
      nextMap[path] = settings;
    }
  }

  return Object.keys(movedSettings).length > 0 ? nextMap : null;
}

export function removeNavigatorFolderSettingsPaths(
  folderSettings: StoredNavigatorFolderSettingsMap,
  deletedPaths: string[],
): StoredNavigatorFolderSettingsMap | null {
  const deletedPrefixes = deletedPaths
    .map(path => normalizePathForComparison(path))
    .filter(path => path.length > 0);

  if (deletedPrefixes.length === 0) {
    return null;
  }

  let didChange = false;
  const nextMap: StoredNavigatorFolderSettingsMap = {};

  for (const [path, settings] of Object.entries(folderSettings)) {
    const comparisonPath = normalizePathForComparison(path);
    const isDeleted = deletedPrefixes.some(deletedPath => (
      comparisonPath === deletedPath || comparisonPath.startsWith(`${deletedPath}/`)
    ));

    if (isDeleted) {
      didChange = true;
      continue;
    }

    nextMap[path] = settings;
  }

  return didChange ? nextMap : null;
}
