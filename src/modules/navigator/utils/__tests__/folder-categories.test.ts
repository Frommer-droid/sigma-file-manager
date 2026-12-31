// SPDX-License-Identifier: GPL-3.0-or-later
// License: GNU GPLv3 or later. See the license file in the project root for more information.
// Copyright © 2021 - present Aleksey Hoffman. All rights reserved.

import { describe, expect, it } from 'vitest';
import type { DirEntry } from '@/types/dir-entry';
import type { FolderCategory } from '@/types/user-settings';
import { rememberArchiveListing } from '@/utils/archive-paths';
import {
  addFolderPathToCategory,
  addFolderPathsToCategory,
  addFoldersToCategory,
  addPinnedFolderPathsToPanel,
  addPinnedFoldersToPanel,
  createFolderCategory,
  deleteFolderCategory,
  getFolderContentEntries,
  getFolderShortcutLabel,
  isFolderShortcutEntry,
  getFolderContentItems,
  isDirectoryShortcutEntry,
  moveFolderShortcut,
  normalizeFolderCategories,
  normalizeFolderCategoryIcon,
  groupFolderContentItems,
  removeFolderShortcut,
  renameFolderCategory,
  reorderFolderShortcuts,
  setFolderCategoryDetails,
} from '../folder-categories';

function createEntry(overrides: Partial<DirEntry> = {}): DirEntry {
  return {
    name: 'folder',
    ext: null,
    path: 'D:/Dir/folder',
    size: 0,
    item_count: null,
    modified_time: 0,
    accessed_time: 0,
    created_time: 0,
    mime: null,
    is_file: false,
    is_dir: true,
    is_symlink: false,
    is_hidden: false,
    link_type: null,
    link_target: null,
    link_status: null,
    hard_link_count: null,
    ...overrides,
  };
}

function createCategory(name = 'Photos'): FolderCategory {
  return {
    id: 'category-1',
    name,
    icon: 'folder',
    shortcuts: [
      {
        id: 'shortcut-1',
        path: 'D:/Photos',
        name: '',
      },
      {
        id: 'shortcut-2',
        path: 'D:/Wallpapers',
        name: '',
      },
    ],
  };
}

describe('folder categories', () => {
  it('creates a category with a trimmed name and rejects blank names', () => {
    const category = createFolderCategory('  Photos  ');

    expect(category).not.toBeNull();
    expect(category?.name).toBe('Photos');
    expect(category?.icon).toBe('folder');
    expect(category?.shortcuts).toEqual([]);
    expect(category?.id).toBeTruthy();
    expect(createFolderCategory('   ')).toBeNull();
  });

  it('normalizes persisted categories and drops malformed entries and duplicate shortcuts', () => {
    const categories = normalizeFolderCategories([
      {
        id: 'cat-1',
        name: ' Photos ',
        icon: 'star',
        shortcuts: [
          {
            id: 'shortcut-1',
            path: 'D:/Photos',
            name: '',
          },
          {
            id: 'shortcut-2',
            path: 'D:/Photos',
            name: 'Duplicate',
          },
          {
            id: 'shortcut-3',
            path: '',
          },
          null,
          {
            id: 'shortcut-4',
            path: 'D:/Wallpapers',
            name: '  Walls  ',
          },
        ],
      },
      {
        id: 'cat-1',
        name: 'Duplicate category',
        shortcuts: [],
      },
      {
        id: 'cat-2',
        name: '   ',
        shortcuts: [],
      },
      'invalid',
    ]);

    expect(categories).toHaveLength(1);
    expect(categories[0].name).toBe('Photos');
    expect(categories[0].icon).toBe('star');
    expect(categories[0].shortcuts).toEqual([
      {
        id: 'shortcut-1',
        path: 'D:/Photos',
        name: '',
      },
      {
        id: 'shortcut-4',
        path: 'D:/Wallpapers',
        name: 'Walls',
      },
    ]);
    expect(normalizeFolderCategories(undefined)).toEqual([]);
    expect(normalizeFolderCategories({})).toEqual([]);
  });

  it('renames and deletes categories without touching other categories', () => {
    const other: FolderCategory = {
      id: 'category-2',
      name: 'Work',
      icon: 'folder',
      shortcuts: [],
    };
    const categories = [createCategory(), other];

    expect(renameFolderCategory(categories, 'category-1', '  Wallpapers ')[0].name).toBe('Wallpapers');
    expect(renameFolderCategory(categories, 'category-1', '   ')[0].name).toBe('Photos');
    expect(renameFolderCategory(categories, 'unknown', 'Other')[0].name).toBe('Photos');
    expect(deleteFolderCategory(categories, 'category-1')).toEqual([other]);
    expect(deleteFolderCategory(categories, 'unknown')).toBe(categories);
  });

  it('normalizes the category icon and updates the category details', () => {
    const categories = [createCategory()];
    const updated = setFolderCategoryDetails(categories, 'category-1', {
      name: '  Holidays ',
      icon: 'heart',
    });

    expect(updated[0]).toMatchObject({
      name: 'Holidays',
      icon: 'heart',
    });
    expect(normalizeFolderCategoryIcon('unknown-icon')).toBe('folder');
    expect(normalizeFolderCategoryIcon('')).toBe('folder');
    expect(normalizeFolderCategoryIcon(null)).toBe('folder');
    expect(normalizeFolderCategories([{
      id: 'cat-1',
      name: 'Photos',
      shortcuts: [],
    }])[0].icon).toBe('folder');
    expect(normalizeFolderCategories([{
      id: 'cat-1',
      name: 'Photos',
      icon: 'not-an-icon',
      shortcuts: [],
    }])[0].icon).toBe('folder');
    expect(setFolderCategoryDetails(categories, 'category-1', {
      icon: 'folder',
      name: 'Photos',
    })).toBe(categories);
    expect(setFolderCategoryDetails(categories, 'unknown', { icon: 'star' })).toBe(categories);
    expect(setFolderCategoryDetails(categories, 'category-1', { name: '  ' })[0].name).toBe('Photos');
  });

  it('moves a shortcut to another category and avoids duplicates there', () => {
    const target: FolderCategory = {
      id: 'category-2',
      name: 'Work',
      icon: 'folder',
      shortcuts: [{
        id: 'shortcut-3',
        path: 'D:/Work',
        name: '',
      }],
    };
    const categories = [createCategory(), target];
    const moved = moveFolderShortcut(categories, 'category-1', 'shortcut-1', 'category-2');

    expect(moved[0].shortcuts.map(shortcut => shortcut.id)).toEqual(['shortcut-2']);
    expect(moved[1].shortcuts.map(shortcut => shortcut.id)).toEqual(['shortcut-3', 'shortcut-1']);
    expect(moved[1].shortcuts[1].path).toBe('D:/Photos');

    const duplicate = moveFolderShortcut(moved, 'category-1', 'shortcut-2', 'category-2');
    expect(duplicate[1].shortcuts.map(shortcut => shortcut.path)).toEqual(['D:/Work', 'D:/Photos', 'D:/Wallpapers']);
    expect(moveFolderShortcut(categories, 'category-1', 'shortcut-1', 'category-1')).toBe(categories);
    expect(moveFolderShortcut(categories, 'category-1', 'unknown', 'category-2')).toBe(categories);
    expect(moveFolderShortcut(categories, 'category-1', 'shortcut-1', 'unknown')).toBe(categories);
  });

  it('adds several folder paths at once for dropped folders', () => {
    const categories = [createCategory()];
    const next = addFolderPathsToCategory(categories, 'category-1', [
      'D:/Photos',
      'D:/Projects',
      'D:/Projects',
    ]);

    expect(next[0].shortcuts.map(shortcut => shortcut.path)).toEqual([
      'D:/Photos',
      'D:/Wallpapers',
      'D:/Projects',
    ]);
    expect(addFolderPathsToCategory(categories, 'category-1', [])).toBe(categories);
  });

  it('lists folders and files for a folder menu, folders first, hidden and dot entries excluded', () => {
    const entries = getFolderContentEntries([
      createEntry({
        name: 'notes.txt',
        path: 'D:/Folder/notes.txt',
        is_dir: false,
        is_file: true,
      }),
      createEntry({
        name: 'zeta',
        path: 'D:/Folder/zeta',
      }),
      createEntry({
        name: '.git',
        path: 'D:/Folder/.git',
      }),
      createEntry({
        name: 'hidden',
        path: 'D:/Folder/hidden',
        is_hidden: true,
      }),
      createEntry({
        name: 'Alpha',
        path: 'D:/Folder/Alpha',
      }),
      createEntry({
        name: 'movie.mkv',
        path: 'D:/Folder/movie.mkv',
        is_dir: false,
        is_file: true,
      }),
    ]);

    expect(entries.map(entry => entry.name)).toEqual([
      'Alpha',
      'zeta',
      'movie.mkv',
      'notes.txt',
    ]);
    expect(getFolderContentEntries([])).toEqual([]);
  });

  it('treats shortcuts to folders like folders in folder menus', async () => {
    const folder = createEntry({
      name: 'Folder',
      path: 'D:/Root/Folder',
    });
    const folderShortcut = createEntry({
      name: 'Shortcut',
      ext: 'lnk',
      path: 'D:/Root/Shortcut.lnk',
      is_file: true,
      is_dir: false,
    });
    const fileShortcut = createEntry({
      name: 'Beta',
      ext: 'LNK',
      path: 'D:/Root/Beta.lnk',
      is_file: true,
      is_dir: false,
    });
    const file = createEntry({
      name: 'Alpha.txt',
      ext: 'txt',
      path: 'D:/Root/Alpha.txt',
      is_file: true,
      is_dir: false,
    });
    const resolvedPaths: string[] = [];
    const items = await getFolderContentItems([folder, folderShortcut, fileShortcut, file], async (path) => {
      resolvedPaths.push(path);

      return path === folderShortcut.path ? 'D:/Target Folder' : null;
    });

    expect(resolvedPaths.sort()).toEqual(['D:/Root/Beta.lnk', 'D:/Root/Shortcut.lnk']);
    expect(items).toEqual([
      {
        entry: folder,
        folderPath: 'D:/Root/Folder',
      },
      {
        entry: folderShortcut,
        folderPath: 'D:/Target Folder',
      },
      {
        entry: file,
        folderPath: null,
      },
      {
        entry: fileShortcut,
        folderPath: null,
      },
    ]);
    expect(isDirectoryShortcutEntry(folderShortcut)).toBe(true);
    expect(isDirectoryShortcutEntry(file)).toBe(false);
    expect(isDirectoryShortcutEntry(folder)).toBe(false);
  });

  it('moves pinned items to the top of folder menus while keeping their order', () => {
    const notes = {
      entry: createEntry({
        name: 'notes.txt',
        path: 'D:/Dir/notes.txt',
        is_dir: false,
        is_file: true,
      }),
      folderPath: null,
    };
    const pinnedFolder = {
      entry: createEntry({
        name: 'Pinned',
        path: 'D:/Dir/Pinned',
      }),
      folderPath: 'D:/Dir/Pinned',
    };
    const tasks = {
      entry: createEntry({
        name: 'tasks.txt',
        path: 'D:/Dir/tasks.txt',
        is_dir: false,
        is_file: true,
      }),
      folderPath: null,
    };
    const items = [notes, pinnedFolder, tasks];

    const groups = groupFolderContentItems(
      items,
      path => path === pinnedFolder.entry.path || path === tasks.entry.path,
    );

    expect(groups.pinned.map(item => item.entry.path)).toEqual([
      'D:/Dir/Pinned',
      'D:/Dir/tasks.txt',
    ]);
    expect(groups.regular.map(item => item.entry.path)).toEqual([
      'D:/Dir/notes.txt',
    ]);
    expect(groupFolderContentItems(items)).toEqual({
      pinned: [],
      regular: items,
    });
    expect(groupFolderContentItems(items, () => false)).toEqual({
      pinned: [],
      regular: items,
    });
  });

  it('adds regular folders from a drop and skips duplicates, files and virtual entries', () => {
    const categories = [createCategory()];

    const next = addFoldersToCategory(categories, 'category-1', [
      createEntry({
        name: 'Photos',
        path: 'D:/Photos',
      }),
      createEntry({
        name: 'New folder',
        path: 'D:/New folder',
      }),
      createEntry({
        name: 'New folder',
        path: 'D:/new folder',
      }),
      createEntry({
        name: 'file.txt',
        path: 'D:/file.txt',
        is_dir: false,
        is_file: true,
      }),
      createEntry({
        name: 'Recycle bin',
        path: 'sfm://recycle-bin',
      }),
    ]);

    expect(next[0].shortcuts.map(shortcut => shortcut.path)).toEqual([
      'D:/Photos',
      'D:/Wallpapers',
      'D:/New folder',
    ]);
    expect(next[0].shortcuts[2]).toMatchObject({
      path: 'D:/New folder',
      name: '',
    });
    expect(next[0].shortcuts[2].id).toBeTruthy();
    expect(next).not.toBe(categories);
  });

  it('returns the same categories when nothing can be added', () => {
    const categories = [createCategory()];

    expect(addFoldersToCategory(categories, 'category-1', [
      createEntry({ path: 'D:/Photos' }),
      createEntry({
        path: 'D:/file.txt',
        is_dir: false,
        is_file: true,
      }),
    ])).toBe(categories);
    expect(addFoldersToCategory(categories, 'unknown', [
      createEntry({ path: 'D:/New folder' }),
    ])).toBe(categories);
  });

  it('pins dropped folders as separate folder buttons on the panel', () => {
    const categories = [createCategory()];

    const next = addPinnedFoldersToPanel(categories, [
      createEntry({
        name: 'Projects',
        path: 'D:/Projects',
      }),
      createEntry({
        name: 'Archive',
        path: 'D:/Archive',
      }),
      createEntry({
        name: 'file.txt',
        path: 'D:/file.txt',
        is_dir: false,
        is_file: true,
      }),
      createEntry({
        name: 'Recycle bin',
        path: 'sfm://recycle-bin',
      }),
    ]);

    expect(next).not.toBe(categories);
    expect(next).toHaveLength(3);
    expect(next[1]).toMatchObject({
      name: 'Projects',
      icon: 'folder',
      pinnedFolderPath: 'D:/Projects',
      shortcuts: [],
    });
    expect(next[2]).toMatchObject({
      name: 'Archive',
      icon: 'folder',
      pinnedFolderPath: 'D:/Archive',
      shortcuts: [],
    });
  });

  it('does not duplicate already pinned folders and keeps categories with the same name', () => {
    const categories = [createCategory('Projects')];

    const withPinned = addPinnedFoldersToPanel(categories, [
      createEntry({
        name: 'Projects',
        path: 'D:/Projects',
      }),
    ]);

    expect(withPinned).toHaveLength(2);
    expect(withPinned[0]).toBe(categories[0]);
    expect(withPinned[1]).toMatchObject({
      name: 'Projects',
      pinnedFolderPath: 'D:/Projects',
    });

    const again = addPinnedFoldersToPanel(withPinned, [
      createEntry({
        name: 'Projects',
        path: 'D:/projects',
      }),
    ]);

    expect(again).toBe(withPinned);
  });

  it('pins folder paths dropped from the OS as folder buttons', () => {
    const categories = [createCategory()];

    const next = addPinnedFolderPathsToPanel(categories, [
      'D:/Projects/Alpha',
      '',
      'D:/Projects/Alpha',
    ]);

    expect(next).toHaveLength(2);
    expect(next[1]).toMatchObject({
      name: 'Alpha',
      pinnedFolderPath: 'D:/Projects/Alpha',
      shortcuts: [],
    });
  });

  it('does not add shortcuts to a pinned folder', () => {
    const pinned: FolderCategory = {
      ...createCategory('Projects'),
      shortcuts: [],
      pinnedFolderPath: 'D:/Projects',
    };
    const categories = [pinned];

    expect(addFoldersToCategory(categories, 'category-1', [
      createEntry({
        name: 'Docs',
        path: 'D:/Docs',
      }),
    ])).toBe(categories);
  });

  it('normalizes pinned folders and ignores their shortcuts', () => {
    const categories = normalizeFolderCategories([{
      id: 'pinned-1',
      name: 'Projects',
      icon: 'star',
      shortcuts: [{
        id: 'shortcut-1',
        path: 'D:/Projects',
        name: '',
      }],
      pinnedFolderPath: ' D:/Projects ',
    }]);

    expect(categories).toEqual([{
      id: 'pinned-1',
      name: 'Projects',
      icon: 'star',
      shortcuts: [],
      pinnedFolderPath: 'D:/Projects',
    }]);
  });

  it('adds the current folder path to a category', () => {
    const categories = [createCategory()];

    const next = addFolderPathToCategory(categories, 'category-1', 'D:/Projects');

    expect(next[0].shortcuts.map(shortcut => shortcut.path)).toEqual([
      'D:/Photos',
      'D:/Wallpapers',
      'D:/Projects',
    ]);
    expect(addFolderPathToCategory(next, 'category-1', 'D:/projects')).toBe(next);
  });

  it('removes shortcuts and reorders them within a category', () => {
    const categories = [createCategory()];
    const removed = removeFolderShortcut(categories, 'category-1', 'shortcut-1');

    expect(removed[0].shortcuts.map(shortcut => shortcut.id)).toEqual(['shortcut-2']);
    expect(removeFolderShortcut(categories, 'category-1', 'unknown')).toBe(categories);

    const reordered = reorderFolderShortcuts(categories, 'category-1', [
      {
        id: 'shortcut-2',
        path: 'D:/Wallpapers',
        name: '',
      },
      {
        id: 'shortcut-1',
        path: 'D:/Photos',
        name: '',
      },
    ]);

    expect(reordered[0].shortcuts.map(shortcut => shortcut.id)).toEqual(['shortcut-2', 'shortcut-1']);
  });

  it('detects folder entries that can become shortcuts', () => {
    rememberArchiveListing({
      path: 'D:/archive.zip',
      entries: [],
      total_count: 0,
      dir_count: 0,
      file_count: 0,
      opened_directory_times: {
        modified_time: 0,
        accessed_time: 0,
        created_time: 0,
      },
      archive: {
        archivePath: 'D:/archive.zip',
        innerPath: '',
        needsPassword: false,
      },
    });

    expect(isFolderShortcutEntry(createEntry())).toBe(true);
    expect(isFolderShortcutEntry(createEntry({
      is_dir: false,
      is_file: true,
    }))).toBe(false);
    expect(isFolderShortcutEntry(createEntry({ path: 'sfm://recycle-bin' }))).toBe(false);
    expect(isFolderShortcutEntry(createEntry({ path: 'D:/archive.zip/folder' }))).toBe(false);
    expect(isFolderShortcutEntry(createEntry({
      path: 'D:/$RECYCLE.BIN/folder',
      trash_metadata: {
        id: 'trash-1',
        original_path: 'D:/folder',
        original_folder: 'D:/',
        deleted_at: 0,
        size: null,
      },
    }))).toBe(false);
  });

  it('uses a custom shortcut name when set and the folder name otherwise', () => {
    expect(getFolderShortcutLabel({
      path: 'D:/Photos/Summer',
      name: '',
    })).toBe('Summer');
    expect(getFolderShortcutLabel({
      path: 'D:/Photos/Summer',
      name: '  Holidays  ',
    })).toBe('Holidays');
  });
});
