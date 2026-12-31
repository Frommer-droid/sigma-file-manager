// SPDX-License-Identifier: GPL-3.0-or-later
// License: GNU GPLv3 or later. See the license file in the project root for more information.
// Copyright © 2021 - present Aleksey Hoffman. All rights reserved.

import type {
  ListColumnOrder,
  ListColumnVisibility,
  RecycleBinListColumnId,
  UserSettingsNavigator,
} from '@/types/user-settings';
import { isRecycleBinVirtualPath } from '@/utils/virtual-path-constants';
import { resolveNavigatorFolderSettings } from '@/modules/navigator/utils/resolve-navigator-folder-settings';
import { normalizeListColumnOrder } from './file-browser-list-columns';

export interface FileBrowserListColumnSettings {
  visibility: ListColumnVisibility;
  order: ListColumnOrder;
}

const RECYCLE_BIN_LIST_COLUMN_IDS: readonly RecycleBinListColumnId[] = [
  'originalLocation',
  'deletedAt',
  'size',
  'kind',
];

const HIDDEN_FOLDER_COLUMNS: ListColumnVisibility = {
  kind: false,
  extension: false,
  links: false,
  linkTarget: false,
  linkStatus: false,
  items: false,
  size: false,
  modified: false,
  created: false,
  tags: false,
};

export function isRecycleBinListColumnId(columnId: string): columnId is RecycleBinListColumnId {
  return RECYCLE_BIN_LIST_COLUMN_IDS.some(binColumnId => binColumnId === columnId);
}

/** The recycle bin keeps its own columns, apart from those of the folders. */
export function getFileBrowserListColumnSettings(
  navigator: UserSettingsNavigator,
  path: string,
): FileBrowserListColumnSettings {
  if (isRecycleBinVirtualPath(path)) {
    return {
      visibility: {
        ...HIDDEN_FOLDER_COLUMNS,
        ...navigator.recycleBinColumnVisibility,
      },
      order: normalizeListColumnOrder(navigator.recycleBinColumnOrder, RECYCLE_BIN_LIST_COLUMN_IDS)
        .filter(isRecycleBinListColumnId),
    };
  }

  const folderSettings = resolveNavigatorFolderSettings(navigator, path);

  return {
    visibility: {
      ...navigator.listColumnVisibility,
      ...(folderSettings.listColumnVisibility ?? {}),
    },
    order: folderSettings.listColumnOrder ?? navigator.listColumnOrder,
  };
}
