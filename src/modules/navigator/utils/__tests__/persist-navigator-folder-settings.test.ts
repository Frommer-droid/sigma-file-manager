// SPDX-License-Identifier: GPL-3.0-or-later
// License: GNU GPLv3 or later. See the license file in the project root for more information.
// Copyright © 2021 - present Aleksey Hoffman. All rights reserved.

import {
  beforeEach, describe, expect, it, vi,
} from 'vitest';
import type { NavigatorFolderSettings, NavigatorFolderSettingsMap, UserSettingsNavigator } from '@/types/user-settings';
import { normalizePathForComparison } from '@/utils/file-operation-paths';
import {
  applyNavigatorFolderColumnSettingsToAllFolders,
  clearNavigatorFolderSettings,
  persistNavigatorFolderColumnSettings,
  persistNavigatorFolderColumnWidth,
  persistNavigatorOptions,
} from '../persist-navigator-folder-settings';
import { getStoredNavigatorFolderSettingsMap } from '../resolve-navigator-folder-settings';

const {
  setMock,
  setManyMock,
  updateFolderSettingsMock,
  userSettings,
} = vi.hoisted(() => ({
  setMock: vi.fn(),
  setManyMock: vi.fn(),
  updateFolderSettingsMock: vi.fn(),
  userSettings: {
    navigator: {} as UserSettingsNavigator,
  },
}));

vi.mock('@/stores/storage/user-settings', () => ({
  useUserSettingsStore: () => ({
    userSettings,
    set: setMock,
    setMany: setManyMock,
    updateFolderSettings: updateFolderSettingsMock,
  }),
}));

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

function createFolderSettings(
  overrides: Partial<NavigatorFolderSettings> = {},
): NavigatorFolderSettings {
  return {
    layout: 'grid',
    view: 'thumbnails',
    listSortColumn: 'modified',
    listSortDirection: 'desc',
    gridSortColumn: 'size',
    gridSortDirection: 'asc',
    showHiddenFiles: true,
    grouping: 'modified',
    ...overrides,
  };
}

describe('persist navigator folder settings', () => {
  beforeEach(() => {
    setMock.mockReset();
    setManyMock.mockReset();
    updateFolderSettingsMock.mockReset();
    updateFolderSettingsMock.mockImplementation(async (mutator) => {
      const nextMap = mutator(getStoredNavigatorFolderSettingsMap(userSettings.navigator));

      if (!nextMap) {
        return;
      }

      userSettings.navigator.folderSettings = nextMap as NavigatorFolderSettingsMap;
      setMock('navigator.folderSettings', nextMap);
    });
    userSettings.navigator = createNavigator();
  });

  it('writes a sparse folder snapshot without rewriting other stored folders', async () => {
    const otherSettings = { layout: 'list' };
    userSettings.navigator = createNavigator({
      folderSettings: {
        'C:/Users/aleks/Other': otherSettings as NavigatorFolderSettings,
      },
    });

    await persistNavigatorOptions({ folder: 'C:\\Users\\aleks\\Documents\\' }, {
      showHiddenFiles: true,
    });

    expect(setManyMock).not.toHaveBeenCalled();
    expect(setMock).toHaveBeenCalledWith('navigator.folderSettings', {
      [normalizePathForComparison('C:/Users/aleks/Other')]: otherSettings,
      [normalizePathForComparison('C:/Users/aleks/Documents')]: {
        showHiddenFiles: true,
      },
    });
  });

  it('drops the folder override when layout, sort, grouping, and hidden files match the defaults again', async () => {
    userSettings.navigator = createNavigator({
      folderSettings: {
        'C:/Users/aleks/Documents': createFolderSettings({
          layout: 'grid',
          listSortColumn: 'modified',
          listSortDirection: 'desc',
          gridSortColumn: 'size',
          gridSortDirection: 'desc',
          showHiddenFiles: true,
          grouping: 'none',
        }),
      },
    });

    await persistNavigatorOptions({ folder: 'C:/Users/aleks/Documents' }, {
      layout: 'list',
      listSortColumn: null,
      listSortDirection: 'asc',
      gridSortColumn: 'name',
      gridSortDirection: 'asc',
      showHiddenFiles: false,
      grouping: 'kind',
    });

    expect(setManyMock).not.toHaveBeenCalled();
    expect(setMock).toHaveBeenCalledWith('navigator.folderSettings', {});
  });

  it('prunes folder fields that match the defaults and keeps the ones that still differ', async () => {
    userSettings.navigator = createNavigator({
      folderSettings: {
        'C:/Users/aleks/Documents': {
          layout: 'grid',
          listSortColumn: 'modified',
          listSortDirection: 'desc',
          showHiddenFiles: true,
          grouping: 'none',
        } as NavigatorFolderSettings,
      },
    });

    await persistNavigatorOptions({ folder: 'C:/Users/aleks/Documents' }, {
      layout: 'list',
      listSortColumn: null,
      listSortDirection: 'asc',
      grouping: 'kind',
    });

    expect(setMock).toHaveBeenCalledWith('navigator.folderSettings', {
      [normalizePathForComparison('C:/Users/aleks/Documents')]: {
        showHiddenFiles: true,
      },
    });
  });

  it('writes grouping onto the folder the menu is editing', async () => {
    await persistNavigatorOptions({ folder: 'C:\\Users\\aleks\\Documents\\' }, {
      grouping: 'none',
    });

    expect(setManyMock).not.toHaveBeenCalled();
    expect(setMock).toHaveBeenCalledWith('navigator.folderSettings', {
      [normalizePathForComparison('C:/Users/aleks/Documents')]: {
        grouping: 'none',
      },
    });
  });

  it('writes a global grouping change without a folder snapshot', async () => {
    await persistNavigatorOptions('global', {
      grouping: 'modified',
    });

    expect(updateFolderSettingsMock).not.toHaveBeenCalled();
    expect(setManyMock).toHaveBeenCalledWith([
      {
        key: 'navigator.grouping',
        value: 'modified',
      },
    ]);
  });

  it('copies layout, sort, grouping, and hidden files onto the global default', async () => {
    await persistNavigatorOptions('global', createFolderSettings());

    expect(updateFolderSettingsMock).not.toHaveBeenCalled();
    expect(setManyMock).toHaveBeenCalledWith([
      {
        key: 'navigator.layout.type',
        value: {
          title: 'gridLayout',
          name: 'grid',
        },
      },
      {
        key: 'navigator.view',
        value: 'thumbnails',
      },
      {
        key: 'navigator.listSortColumn',
        value: 'modified',
      },
      {
        key: 'navigator.listSortDirection',
        value: 'desc',
      },
      {
        key: 'navigator.gridSortColumn',
        value: 'size',
      },
      {
        key: 'navigator.gridSortDirection',
        value: 'asc',
      },
      {
        key: 'navigator.showHiddenFiles',
        value: true,
      },
      {
        key: 'navigator.grouping',
        value: 'modified',
      },
    ]);
  });

  it('writes a global multi-field patch in one setMany call', async () => {
    await persistNavigatorOptions('global', {
      layout: 'grid',
      showHiddenFiles: true,
    });

    expect(setMock).not.toHaveBeenCalled();
    expect(setManyMock).toHaveBeenCalledWith([
      {
        key: 'navigator.layout.type',
        value: {
          title: 'gridLayout',
          name: 'grid',
        },
      },
      {
        key: 'navigator.view',
        value: 'thumbnails',
      },
      {
        key: 'navigator.showHiddenFiles',
        value: true,
      },
    ]);
  });

  it('does not write global settings when the folder target is empty', async () => {
    await persistNavigatorOptions({ folder: '' }, {
      showHiddenFiles: true,
    });

    expect(updateFolderSettingsMock).not.toHaveBeenCalled();
    expect(setManyMock).not.toHaveBeenCalled();
  });

  it('clears a folder snapshot without touching other folders', async () => {
    const keepSettings = createFolderSettings({ layout: 'list' });
    userSettings.navigator = createNavigator({
      folderSettings: {
        'C:/Users/aleks/Documents': createFolderSettings(),
        'C:/Users/aleks/Keep': keepSettings,
      },
    });

    await clearNavigatorFolderSettings('C:/Users/aleks/Documents/');

    expect(setMock).toHaveBeenCalledWith('navigator.folderSettings', {
      [normalizePathForComparison('C:/Users/aleks/Keep')]: keepSettings,
    });
  });

  it('stores per-folder column widths without touching the global widths', async () => {
    userSettings.navigator = createNavigator({
      folderSettings: {
        'C:/Users/aleks/Documents': {
          grouping: 'none',
        } as NavigatorFolderSettings,
      },
    });

    await persistNavigatorFolderColumnWidth('C:/Users/aleks/Documents', 'extension', 128);

    expect(setManyMock).not.toHaveBeenCalled();
    expect(setMock).toHaveBeenCalledWith('navigator.folderSettings', {
      [normalizePathForComparison('C:/Users/aleks/Documents')]: {
        grouping: 'none',
        listColumnWidths: {
          extension: 128,
        },
      },
    });
  });

  it('removes a folder column width override and keeps the other overrides', async () => {
    userSettings.navigator = createNavigator({
      folderSettings: {
        'C:/Users/aleks/Documents': {
          listColumnWidths: {
            extension: 128,
            kind: 84,
          },
        } as NavigatorFolderSettings,
      },
    });

    await persistNavigatorFolderColumnWidth('C:/Users/aleks/Documents', 'extension', null);

    expect(setMock).toHaveBeenCalledWith('navigator.folderSettings', {
      [normalizePathForComparison('C:/Users/aleks/Documents')]: {
        listColumnWidths: {
          kind: 84,
        },
      },
    });
  });

  it('keeps folder column widths when changing another folder setting', async () => {
    userSettings.navigator = createNavigator({
      folderSettings: {
        'C:/Users/aleks/Documents': {
          listColumnWidths: {
            extension: 128,
          },
        } as NavigatorFolderSettings,
      },
    });

    await persistNavigatorOptions({ folder: 'C:/Users/aleks/Documents' }, {
      grouping: 'none',
    });

    expect(setMock).toHaveBeenCalledWith('navigator.folderSettings', {
      [normalizePathForComparison('C:/Users/aleks/Documents')]: {
        grouping: 'none',
        listColumnWidths: {
          extension: 128,
        },
      },
    });
  });

  it('stores per-folder column visibility and order without touching global settings', async () => {
    userSettings.navigator = createNavigator();
    const visibility = {
      ...userSettings.navigator.listColumnVisibility,
      created: true,
    };

    await persistNavigatorFolderColumnSettings('C:\\Users\\aleks\\Documents\\', {
      listColumnVisibility: visibility,
    });

    expect(setManyMock).not.toHaveBeenCalled();
    expect(setMock).toHaveBeenCalledWith('navigator.folderSettings', {
      [normalizePathForComparison('C:/Users/aleks/Documents')]: {
        listColumnVisibility: visibility,
      },
    });

    setMock.mockClear();
    userSettings.navigator.folderSettings = {
      [normalizePathForComparison('C:/Users/aleks/Documents')]: {
        listColumnVisibility: visibility,
      } as NavigatorFolderSettings,
    };

    await persistNavigatorFolderColumnSettings('C:/Users/aleks/Documents', {
      listColumnOrder: ['created', 'size', 'modified'],
    });

    expect(setManyMock).not.toHaveBeenCalled();
    expect(setMock).toHaveBeenCalledWith('navigator.folderSettings', {
      [normalizePathForComparison('C:/Users/aleks/Documents')]: {
        listColumnVisibility: visibility,
        listColumnOrder: expect.arrayContaining(['created', 'size', 'modified']),
      },
    });
  });

  it('drops the folder column override when it matches the global columns again', async () => {
    userSettings.navigator = createNavigator({
      folderSettings: {
        'C:/Users/aleks/Documents': {
          listColumnVisibility: {
            ...createNavigator().listColumnVisibility,
            created: true,
          },
        } as NavigatorFolderSettings,
      },
    });

    await persistNavigatorFolderColumnSettings('C:/Users/aleks/Documents', {
      listColumnVisibility: {
        ...userSettings.navigator.listColumnVisibility,
      },
      listColumnOrder: [...userSettings.navigator.listColumnOrder],
    });

    expect(setManyMock).not.toHaveBeenCalled();
    expect(setMock).toHaveBeenCalledWith('navigator.folderSettings', {});
  });

  it('keeps column overrides when changing another folder setting', async () => {
    const visibility = {
      ...createNavigator().listColumnVisibility,
      created: true,
    };
    const order = ['created', 'size', 'modified'];

    userSettings.navigator = createNavigator({
      folderSettings: {
        'C:/Users/aleks/Documents': {
          listColumnVisibility: visibility,
          listColumnOrder: order,
        } as NavigatorFolderSettings,
      },
    });

    await persistNavigatorOptions({ folder: 'C:/Users/aleks/Documents' }, {
      grouping: 'none',
    });

    expect(setMock).toHaveBeenCalledWith('navigator.folderSettings', {
      [normalizePathForComparison('C:/Users/aleks/Documents')]: {
        grouping: 'none',
        listColumnVisibility: visibility,
        listColumnOrder: expect.arrayContaining(order),
      },
    });
  });

  it('applies the current folder columns to all folders and clears only column overrides', async () => {
    const globalNavigator = createNavigator();
    const visibility = {
      ...globalNavigator.listColumnVisibility,
      created: true,
    };
    const order = ['created', 'size', 'modified'];

    userSettings.navigator = createNavigator({
      folderSettings: {
        'C:/Users/aleks/Documents': {
          listColumnVisibility: visibility,
          listColumnOrder: order,
          grouping: 'none',
        } as NavigatorFolderSettings,
        'C:/Users/aleks/Other': {
          listColumnVisibility: {
            ...globalNavigator.listColumnVisibility,
            tags: true,
          },
        } as NavigatorFolderSettings,
        'C:/Users/aleks/Keep': {
          showHiddenFiles: true,
          listColumnWidths: {
            size: 150,
          },
        } as NavigatorFolderSettings,
      },
    });

    await applyNavigatorFolderColumnSettingsToAllFolders('C:/Users/aleks/Documents');

    expect(setManyMock).toHaveBeenCalledWith([
      {
        key: 'navigator.listColumnVisibility',
        value: visibility,
      },
      {
        key: 'navigator.listColumnOrder',
        value: expect.arrayContaining(order),
      },
    ]);
    expect(setMock).toHaveBeenCalledWith('navigator.folderSettings', {
      [normalizePathForComparison('C:/Users/aleks/Documents')]: {
        grouping: 'none',
      },
      [normalizePathForComparison('C:/Users/aleks/Keep')]: {
        showHiddenFiles: true,
        listColumnWidths: {
          size: 150,
        },
      },
    });
  });
});
