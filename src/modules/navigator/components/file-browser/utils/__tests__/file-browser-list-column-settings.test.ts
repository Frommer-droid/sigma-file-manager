// SPDX-License-Identifier: GPL-3.0-or-later
// License: GNU GPLv3 or later. See the license file in the project root for more information.
// Copyright © 2021 - present Aleksey Hoffman. All rights reserved.

import { describe, expect, it } from 'vitest';
import type { UserSettingsNavigator } from '@/types/user-settings';
import { RECYCLE_BIN_VIRTUAL_PATH } from '@/utils/virtual-path-constants';
import { getFileBrowserListColumnSettings } from '../file-browser-list-column-settings';

function createNavigator(overrides: Partial<UserSettingsNavigator> = {}): UserSettingsNavigator {
  return {
    lastTabCloseBehavior: 'createDefaultTab',
    defaultDirectory: {
      kind: 'userHome',
      customPath: '',
    },
    boldActiveTabTitle: false,
    browseArchives: true,
    splitViewMode: 'split',
    view: 'table',
    layout: {
      type: {
        title: 'listLayout',
        name: 'list',
      },
      dirItemOptions: {
        title: { height: 32 },
        directory: { height: 48 },
        file: { height: 48 },
      },
    },
    infoPanel: {
      show: false,
      dynamicSize: false,
      widthPx: null,
      previewHeightPx: null,
      showFullSizeImagePreview: false,
      muteVideoPreviewByDefault: false,
      autoplayVideoPreview: false,
      mediaFit: 'cover',
      autoPreviewFileTypes: {
        image: true,
        video: true,
        audio: true,
        pdf: true,
        text: true,
      },
      autoPreviewMaxSizeMb: 25,
    },
    navigationPanel: {
      show: false,
      widthPx: null,
    },
    folderCategories: {
      categories: [],
    },
    showFileExtensions: true,
    showHiddenFiles: false,
    folderSettings: {},
    folderIconTheme: 'sigma',
    fileIconTheme: 'sigma',
    listColumnVisibility: {
      kind: true,
      extension: false,
      links: false,
      linkTarget: false,
      linkStatus: false,
      items: true,
      size: true,
      modified: true,
      created: false,
      tags: false,
    },
    listColumnFillWidth: true,
    autoFitColumnWidths: true,
    listColumnWidths: {},
    listColumnFlexWeights: {},
    listColumnOrder: ['items', 'size', 'modified', 'created', 'tags', 'kind', 'links', 'linkStatus'],
    recycleBinColumnVisibility: {
      originalLocation: true,
      deletedAt: true,
      size: true,
      kind: false,
    },
    recycleBinColumnOrder: ['originalLocation', 'deletedAt', 'size', 'kind'],
    listSortColumn: null,
    listSortDirection: 'asc',
    gridSortColumn: 'name',
    gridSortDirection: 'asc',
    enableBoxSelection: false,
    pinFavorites: false,
    increaseFileViewGaps: false,
    gridThumbnailFit: 'cover',
    grouping: 'kind',
    skippedShellExtensions: [],
    ...overrides,
  };
}

describe('getFileBrowserListColumnSettings', () => {
  it('uses the global columns when the folder has no overrides', () => {
    const navigator = createNavigator();
    const settings = getFileBrowserListColumnSettings(navigator, 'C:/Users/aleks/Documents');

    expect(settings.visibility).toEqual(navigator.listColumnVisibility);
    expect(settings.order).toEqual(navigator.listColumnOrder);
  });

  it('merges per-folder column visibility and order over the global values', () => {
    const navigator = createNavigator({
      folderSettings: {
        'C:/Users/aleks/Documents': {
          listColumnVisibility: {
            created: true,
            size: false,
          },
          listColumnOrder: ['created', 'modified', 'size'],
        } as never,
      },
    });
    const settings = getFileBrowserListColumnSettings(navigator, 'C:\\Users\\aleks\\Documents\\');

    expect(settings.visibility).toMatchObject({
      kind: true,
      items: true,
      size: false,
      modified: true,
      created: true,
    });
    expect(settings.order.slice(0, 3)).toEqual(['created', 'modified', 'size']);
    expect(settings.order).toContain('items');
  });

  it('keeps the per-folder override away from other folders', () => {
    const navigator = createNavigator({
      folderSettings: {
        'C:/Users/aleks/Documents': {
          listColumnVisibility: {
            created: true,
          },
        } as never,
      },
    });

    expect(getFileBrowserListColumnSettings(navigator, 'C:/Users/aleks/Documents').visibility.created).toBe(true);
    expect(getFileBrowserListColumnSettings(navigator, 'C:/Users/aleks/Other').visibility.created).toBe(false);
  });

  it('keeps the recycle bin columns separate from folder overrides', () => {
    const navigator = createNavigator({
      folderSettings: {
        [RECYCLE_BIN_VIRTUAL_PATH]: {
          listColumnVisibility: {
            size: false,
          },
        } as never,
      },
    });
    const settings = getFileBrowserListColumnSettings(navigator, RECYCLE_BIN_VIRTUAL_PATH);

    expect(settings.visibility.size).toBe(true);
    expect(settings.visibility.modified).toBe(false);
    expect(settings.order).toEqual(['originalLocation', 'deletedAt', 'size', 'kind']);
  });
});
