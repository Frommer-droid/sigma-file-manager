// SPDX-License-Identifier: GPL-3.0-or-later
// License: GNU GPLv3 or later. See the license file in the project root for more information.
// Copyright © 2021 - present Aleksey Hoffman. All rights reserved.

import { useUserSettingsStore } from '@/stores/storage/user-settings';
import { normalizePathForComparison } from '@/utils/file-operation-paths';
import { isRecord } from '@/stores/schemas/schema-utils';
import type {
  ListColumnOrder,
  ListColumnVisibility,
  ListColumnWidths,
  ListReorderableColumnId,
  UserSettingsNavigator,
  UserSettingsPath,
} from '@/types/user-settings';
import type {
  NavigatorFolderSettingsPatch,
  NavigatorOptionsTarget,
} from '@/modules/navigator/utils/resolve-navigator-folder-settings';
import {
  createNavigatorFolderSettingsOverrideSnapshot,
  getNavigatorFolderColumnWidths,
  lookupStoredNavigatorFolderSettings,
  resolveNavigatorFolderSettings,
  sanitizeFolderColumnOrder,
  sanitizeFolderColumnVisibility,
  toNavigatorFolderLayoutType,
} from '@/modules/navigator/utils/resolve-navigator-folder-settings';
import { getDefaultNavigatorViewForLayout } from '@/modules/navigator/utils/navigator-view-mode';
import {
  LIST_COLUMN_VISIBILITY_KEYS,
  normalizeListColumnOrder,
} from '@/modules/navigator/components/file-browser/utils/file-browser-list-columns';

export interface NavigatorFolderColumnSettingsPatch {
  listColumnVisibility?: ListColumnVisibility;
  listColumnOrder?: ListColumnOrder;
}

function getGlobalNavigatorOptionEntries(
  patch: NavigatorFolderSettingsPatch,
): Array<{
  key: UserSettingsPath;
  value: unknown;
}> {
  const entries: Array<{
    key: UserSettingsPath;
    value: unknown;
  }> = [];

  if (patch.layout !== undefined) {
    entries.push({
      key: 'navigator.layout.type',
      value: toNavigatorFolderLayoutType(patch.layout),
    });

    if (patch.view === undefined) {
      entries.push({
        key: 'navigator.view',
        value: getDefaultNavigatorViewForLayout(patch.layout),
      });
    }
  }

  if (patch.view !== undefined) {
    entries.push({
      key: 'navigator.view',
      value: patch.view,
    });
  }

  if (patch.listSortColumn !== undefined) {
    entries.push({
      key: 'navigator.listSortColumn',
      value: patch.listSortColumn,
    });
  }

  if (patch.listSortDirection !== undefined) {
    entries.push({
      key: 'navigator.listSortDirection',
      value: patch.listSortDirection,
    });
  }

  if (patch.gridSortColumn !== undefined) {
    entries.push({
      key: 'navigator.gridSortColumn',
      value: patch.gridSortColumn,
    });
  }

  if (patch.gridSortDirection !== undefined) {
    entries.push({
      key: 'navigator.gridSortDirection',
      value: patch.gridSortDirection,
    });
  }

  if (patch.showHiddenFiles !== undefined) {
    entries.push({
      key: 'navigator.showHiddenFiles',
      value: patch.showHiddenFiles,
    });
  }

  if (patch.grouping !== undefined) {
    entries.push({
      key: 'navigator.grouping',
      value: patch.grouping,
    });
  }

  return entries;
}

function areColumnVisibilityEqual(
  left: ListColumnVisibility,
  right: ListColumnVisibility,
): boolean {
  return LIST_COLUMN_VISIBILITY_KEYS.every((key) => {
    return Boolean(left[key]) === Boolean(right[key]);
  });
}

function areColumnOrdersEqual(left: ListColumnOrder, right: ListColumnOrder): boolean {
  const normalizedLeft = normalizeListColumnOrder(left);
  const normalizedRight = normalizeListColumnOrder(right);

  return normalizedLeft.length === normalizedRight.length
    && normalizedLeft.every((columnId, index) => columnId === normalizedRight[index]);
}

function getStoredFolderColumnOverrides(
  navigator: UserSettingsNavigator,
  comparisonPath: string,
): {
  listColumnWidths?: ListColumnWidths;
  listColumnVisibility?: ListColumnVisibility;
  listColumnOrder?: ListColumnOrder;
} {
  const overrides: {
    listColumnWidths?: ListColumnWidths;
    listColumnVisibility?: ListColumnVisibility;
    listColumnOrder?: ListColumnOrder;
  } = {};
  const columnWidths = getNavigatorFolderColumnWidths(navigator, comparisonPath);

  if (columnWidths) {
    overrides.listColumnWidths = columnWidths;
  }

  const storedSettings = lookupStoredNavigatorFolderSettings(navigator, comparisonPath);

  if (!storedSettings) {
    return overrides;
  }

  const visibility = sanitizeFolderColumnVisibility(storedSettings.listColumnVisibility);

  if (visibility) {
    overrides.listColumnVisibility = visibility;
  }

  const order = sanitizeFolderColumnOrder(storedSettings.listColumnOrder);

  if (order) {
    overrides.listColumnOrder = order;
  }

  return overrides;
}

async function persistFolderSettingsRecord(
  path: string,
  record: Record<string, unknown>,
) {
  if (Object.keys(record).length === 0) {
    await clearNavigatorFolderSettings(path);
    return;
  }

  const comparisonPath = normalizePathForComparison(path);
  const userSettingsStore = useUserSettingsStore();

  await userSettingsStore.updateFolderSettings(currentMap => ({
    ...currentMap,
    [comparisonPath]: record,
  }));
}

async function persistNavigatorFolderSettingsPatch(
  path: string,
  patch: NavigatorFolderSettingsPatch,
) {
  const userSettingsStore = useUserSettingsStore();
  const comparisonPath = normalizePathForComparison(path);

  if (!comparisonPath) {
    return;
  }

  const navigator = userSettingsStore.userSettings.navigator;
  const overrides = createNavigatorFolderSettingsOverrideSnapshot(
    navigator,
    comparisonPath,
    patch,
  );
  const columnOverrides = getStoredFolderColumnOverrides(navigator, comparisonPath);
  const nextSettings: Record<string, unknown> = {
    ...(overrides ?? {}),
    ...columnOverrides,
  };

  await persistFolderSettingsRecord(path, nextSettings);
}

export async function persistNavigatorFolderColumnWidth(
  path: string,
  columnId: ListReorderableColumnId,
  width: number | null,
) {
  const userSettingsStore = useUserSettingsStore();
  const comparisonPath = normalizePathForComparison(path);

  if (!comparisonPath) {
    return;
  }

  const navigator = userSettingsStore.userSettings.navigator;
  const overrides = createNavigatorFolderSettingsOverrideSnapshot(
    navigator,
    comparisonPath,
    {},
  ) ?? {};
  const columnOverrides = getStoredFolderColumnOverrides(navigator, comparisonPath);
  const columnWidths = {
    ...(columnOverrides.listColumnWidths ?? {}),
  };

  if (width === null || !Number.isFinite(width) || width <= 0) {
    delete columnWidths[columnId];
  }
  else {
    columnWidths[columnId] = Math.round(width * 100) / 100;
  }

  const nextSettings: Record<string, unknown> = {
    ...overrides,
    ...columnOverrides,
  };

  if (Object.keys(columnWidths).length > 0) {
    nextSettings.listColumnWidths = columnWidths;
  }
  else {
    delete nextSettings.listColumnWidths;
  }

  await persistFolderSettingsRecord(path, nextSettings);
}

export async function persistNavigatorFolderColumnSettings(
  path: string,
  patch: NavigatorFolderColumnSettingsPatch,
) {
  const userSettingsStore = useUserSettingsStore();
  const comparisonPath = normalizePathForComparison(path);

  if (!comparisonPath) {
    return;
  }

  const navigator = userSettingsStore.userSettings.navigator;
  const overrides = createNavigatorFolderSettingsOverrideSnapshot(
    navigator,
    comparisonPath,
    {},
  ) ?? {};
  const columnOverrides = getStoredFolderColumnOverrides(navigator, comparisonPath);
  const requestedVisibility = patch.listColumnVisibility !== undefined
    ? sanitizeFolderColumnVisibility(patch.listColumnVisibility)
    : columnOverrides.listColumnVisibility;
  const requestedOrder = patch.listColumnOrder !== undefined
    ? sanitizeFolderColumnOrder(patch.listColumnOrder)
    : columnOverrides.listColumnOrder;
  let visibilityOverride: ListColumnVisibility | undefined;
  let orderOverride: ListColumnOrder | undefined;

  if (requestedVisibility) {
    const mergedVisibility = {
      ...navigator.listColumnVisibility,
      ...requestedVisibility,
    };

    if (!areColumnVisibilityEqual(mergedVisibility, navigator.listColumnVisibility)) {
      visibilityOverride = mergedVisibility;
    }
  }

  if (requestedOrder) {
    const normalizedOrder = normalizeListColumnOrder(requestedOrder);

    if (!areColumnOrdersEqual(normalizedOrder, navigator.listColumnOrder)) {
      orderOverride = normalizedOrder;
    }
  }

  const nextSettings: Record<string, unknown> = {
    ...overrides,
  };

  if (columnOverrides.listColumnWidths) {
    nextSettings.listColumnWidths = columnOverrides.listColumnWidths;
  }

  if (visibilityOverride) {
    nextSettings.listColumnVisibility = visibilityOverride;
  }

  if (orderOverride) {
    nextSettings.listColumnOrder = orderOverride;
  }

  await persistFolderSettingsRecord(path, nextSettings);
}

export async function applyNavigatorFolderColumnSettingsToAllFolders(path: string) {
  const comparisonPath = normalizePathForComparison(path);

  if (!comparisonPath) {
    return;
  }

  const userSettingsStore = useUserSettingsStore();
  const navigator = userSettingsStore.userSettings.navigator;
  const resolved = resolveNavigatorFolderSettings(navigator, path);
  const visibility = {
    ...navigator.listColumnVisibility,
    ...(resolved.listColumnVisibility ?? {}),
  };
  const order = normalizeListColumnOrder(resolved.listColumnOrder ?? navigator.listColumnOrder);

  await userSettingsStore.setMany([
    {
      key: 'navigator.listColumnVisibility',
      value: visibility,
    },
    {
      key: 'navigator.listColumnOrder',
      value: order,
    },
  ]);

  await userSettingsStore.updateFolderSettings((currentMap) => {
    const nextMap = { ...currentMap };
    let didChange = false;

    for (const [storedPath, storedSettings] of Object.entries(nextMap)) {
      if (!isRecord(storedSettings)) {
        continue;
      }

      if (!('listColumnVisibility' in storedSettings) && !('listColumnOrder' in storedSettings)) {
        continue;
      }

      const nextRecord = { ...storedSettings };
      delete nextRecord.listColumnVisibility;
      delete nextRecord.listColumnOrder;
      didChange = true;

      if (Object.keys(nextRecord).length === 0) {
        delete nextMap[storedPath];
      }
      else {
        nextMap[storedPath] = nextRecord;
      }
    }

    return didChange ? nextMap : null;
  });
}

async function persistNavigatorOptionsGlobalPatch(patch: NavigatorFolderSettingsPatch) {
  const entries = getGlobalNavigatorOptionEntries(patch);

  if (entries.length === 0) {
    return;
  }

  const userSettingsStore = useUserSettingsStore();
  await userSettingsStore.setMany(entries);
}

export async function persistNavigatorOptions(
  target: NavigatorOptionsTarget,
  patch: NavigatorFolderSettingsPatch,
) {
  if (target === 'global') {
    await persistNavigatorOptionsGlobalPatch(patch);
    return;
  }

  if (!normalizePathForComparison(target.folder)) {
    return;
  }

  await persistNavigatorFolderSettingsPatch(target.folder, patch);
}

export async function clearNavigatorFolderSettings(path: string) {
  const comparisonPath = normalizePathForComparison(path);

  if (!comparisonPath) {
    return;
  }

  const userSettingsStore = useUserSettingsStore();

  await userSettingsStore.updateFolderSettings((currentMap) => {
    const nextMap = { ...currentMap };
    let didChange = false;

    for (const storedPath of Object.keys(nextMap)) {
      if (normalizePathForComparison(storedPath) === comparisonPath) {
        delete nextMap[storedPath];
        didChange = true;
      }
    }

    return didChange ? nextMap : null;
  });
}
