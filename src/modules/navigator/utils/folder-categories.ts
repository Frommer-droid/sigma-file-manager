// SPDX-License-Identifier: GPL-3.0-or-later
// License: GNU GPLv3 or later. See the license file in the project root for more information.
// Copyright © 2021 - present Aleksey Hoffman. All rights reserved.

import type { DirEntry } from '@/types/dir-entry';
import type { FolderCategory, FolderCategoryShortcut } from '@/types/user-settings';
import { isArchiveEntry } from '@/utils/archive-paths';
import { hasVirtualOrTrashedEntry } from '@/utils/entry-action-policy';
import { normalizePathForComparison } from '@/utils/file-operation-paths';
import { getPathDisplayName } from '@/utils/normalize-path';

export const FOLDER_CATEGORY_NAME_MAX_LENGTH = 100;

export const DEFAULT_FOLDER_CATEGORY_ICON = 'folder';

/** Icons a folder category can use. The first one is the default. */
export const FOLDER_CATEGORY_ICON_IDS = [
  'folder',
  'star',
  'heart',
  'home',
  'monitor',
  'image',
  'video',
  'music',
  'film',
  'camera',
  'book',
  'file-text',
  'code',
  'terminal',
  'gamepad-2',
  'briefcase',
  'archive',
  'download',
  'cloud',
  'globe',
  'palette',
  'sparkles',
  'wrench',
  'graduation-cap',
  'plane',
  'coffee',
  'gift',
  'bookmark',
] as const;

const fileNameCollator = new Intl.Collator(undefined, {
  sensitivity: 'base',
  numeric: true,
});

export function generateFolderCategoryId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().replace(/-/g, '').slice(0, 8);
  }

  return Math.random().toString(36).slice(2, 10);
}

function normalizeName(value: unknown): string {
  if (typeof value !== 'string') {
    return '';
  }

  return value.trim().slice(0, FOLDER_CATEGORY_NAME_MAX_LENGTH);
}

export function normalizeFolderCategoryIcon(value: unknown): string {
  if (typeof value !== 'string' || !value) {
    return DEFAULT_FOLDER_CATEGORY_ICON;
  }

  return (FOLDER_CATEGORY_ICON_IDS as readonly string[]).includes(value)
    ? value
    : DEFAULT_FOLDER_CATEGORY_ICON;
}

function normalizeShortcut(value: unknown): FolderCategoryShortcut | null {
  if (!value || typeof value !== 'object') {
    return null;
  }

  const candidate = value as Partial<FolderCategoryShortcut>;
  const path = typeof candidate.path === 'string' ? candidate.path : '';

  if (!path) {
    return null;
  }

  return {
    id: typeof candidate.id === 'string' && candidate.id ? candidate.id : generateFolderCategoryId(),
    path,
    name: normalizeName(candidate.name),
  };
}

function normalizeCategory(value: unknown): FolderCategory | null {
  if (!value || typeof value !== 'object') {
    return null;
  }

  const candidate = value as Partial<FolderCategory>;
  const name = normalizeName(candidate.name);

  if (!name) {
    return null;
  }

  const pinnedFolderPath = typeof candidate.pinnedFolderPath === 'string' && candidate.pinnedFolderPath.trim()
    ? candidate.pinnedFolderPath.trim()
    : undefined;
  const shortcuts: FolderCategoryShortcut[] = [];
  const seenPaths = new Set<string>();

  if (!pinnedFolderPath && Array.isArray(candidate.shortcuts)) {
    for (const rawShortcut of candidate.shortcuts) {
      const shortcut = normalizeShortcut(rawShortcut);

      if (!shortcut) {
        continue;
      }

      const pathKey = normalizePathForComparison(shortcut.path);

      if (seenPaths.has(pathKey)) {
        continue;
      }

      seenPaths.add(pathKey);
      shortcuts.push(shortcut);
    }
  }

  return {
    id: typeof candidate.id === 'string' && candidate.id ? candidate.id : generateFolderCategoryId(),
    name,
    icon: normalizeFolderCategoryIcon(candidate.icon),
    shortcuts,
    ...(pinnedFolderPath ? { pinnedFolderPath } : {}),
  };
}

/** Restores the category list from persisted settings, dropping malformed entries. */
export function normalizeFolderCategories(value: unknown): FolderCategory[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const categories: FolderCategory[] = [];
  const seenIds = new Set<string>();

  for (const rawCategory of value) {
    const category = normalizeCategory(rawCategory);

    if (!category || seenIds.has(category.id)) {
      continue;
    }

    seenIds.add(category.id);
    categories.push(category);
  }

  return categories;
}

export function createFolderCategory(name: string): FolderCategory | null {
  const normalizedName = normalizeName(name);

  if (!normalizedName) {
    return null;
  }

  return {
    id: generateFolderCategoryId(),
    name: normalizedName,
    icon: DEFAULT_FOLDER_CATEGORY_ICON,
    shortcuts: [],
  };
}

/** Creates a shortcut button for a folder pinned directly to the category bar. */
export function createPinnedFolderCategory(path: string, name?: string): FolderCategory | null {
  const folderPath = path.trim();

  if (!folderPath) {
    return null;
  }

  const normalizedName = normalizeName(name || getPathDisplayName(folderPath) || folderPath);

  if (!normalizedName) {
    return null;
  }

  return {
    id: generateFolderCategoryId(),
    name: normalizedName,
    icon: DEFAULT_FOLDER_CATEGORY_ICON,
    shortcuts: [],
    pinnedFolderPath: folderPath,
  };
}

export function renameFolderCategory(
  categories: FolderCategory[],
  categoryId: string,
  name: string,
): FolderCategory[] {
  const normalizedName = normalizeName(name);

  if (!normalizedName) {
    return categories;
  }

  let didChange = false;

  const nextCategories = categories.map((category) => {
    if (category.id !== categoryId) {
      return category;
    }

    didChange = true;

    return category.name === normalizedName
      ? category
      : {
          ...category,
          name: normalizedName,
        };
  });

  return didChange ? nextCategories : categories;
}

/** Changes the category name and/or icon. */
export function setFolderCategoryDetails(
  categories: FolderCategory[],
  categoryId: string,
  patch: {
    name?: string;
    icon?: string;
  },
): FolderCategory[] {
  let didChange = false;

  const nextCategories = categories.map((category) => {
    if (category.id !== categoryId) {
      return category;
    }

    const nextName = patch.name === undefined ? category.name : normalizeName(patch.name) || category.name;
    const nextIcon = patch.icon === undefined
      ? category.icon
      : normalizeFolderCategoryIcon(patch.icon);

    if (nextName === category.name && nextIcon === category.icon) {
      return category;
    }

    didChange = true;

    return {
      ...category,
      name: nextName,
      icon: nextIcon,
    };
  });

  return didChange ? nextCategories : categories;
}

export function deleteFolderCategory(
  categories: FolderCategory[],
  categoryId: string,
): FolderCategory[] {
  const nextCategories = categories.filter(category => category.id !== categoryId);

  return nextCategories.length === categories.length ? categories : nextCategories;
}

/** A folder that can be pinned as a shortcut: a regular folder, not a virtual location or archive entry. */
export function isFolderShortcutEntry(entry: DirEntry): boolean {
  return entry.is_dir && !hasVirtualOrTrashedEntry([entry]);
}

function addShortcutPaths(
  categories: FolderCategory[],
  categoryId: string,
  paths: string[],
): FolderCategory[] {
  const candidatePaths: string[] = [];
  const seenCandidatePaths = new Set<string>();

  for (const path of paths) {
    if (!path) {
      continue;
    }

    const pathKey = normalizePathForComparison(path);

    if (seenCandidatePaths.has(pathKey)) {
      continue;
    }

    seenCandidatePaths.add(pathKey);
    candidatePaths.push(path);
  }

  if (candidatePaths.length === 0) {
    return categories;
  }

  let didChange = false;

  const nextCategories = categories.map((category) => {
    if (category.id !== categoryId || category.pinnedFolderPath) {
      return category;
    }

    const knownPaths = new Set(category.shortcuts.map(shortcut => normalizePathForComparison(shortcut.path)));
    const additions = candidatePaths
      .filter(path => !knownPaths.has(normalizePathForComparison(path)))
      .map<FolderCategoryShortcut>(path => ({
        id: generateFolderCategoryId(),
        path,
        name: '',
      }));

    if (additions.length === 0) {
      return category;
    }

    didChange = true;

    return {
      ...category,
      shortcuts: [...category.shortcuts, ...additions],
    };
  });

  return didChange ? nextCategories : categories;
}

/** Adds the regular folders from a file-browser drop to the category, ignoring duplicates. */
export function addFoldersToCategory(
  categories: FolderCategory[],
  categoryId: string,
  entries: DirEntry[],
): FolderCategory[] {
  return addShortcutPaths(
    categories,
    categoryId,
    entries.filter(isFolderShortcutEntry).map(entry => entry.path),
  );
}

function appendPinnedFolders(
  categories: FolderCategory[],
  folders: Array<{
    path: string;
    name?: string;
  }>,
): FolderCategory[] {
  const knownPaths = new Set(
    categories
      .filter(category => category.pinnedFolderPath)
      .map(category => normalizePathForComparison(category.pinnedFolderPath as string)),
  );
  const additions: FolderCategory[] = [];

  for (const folder of folders) {
    const pathKey = normalizePathForComparison(folder.path);

    if (knownPaths.has(pathKey)) {
      continue;
    }

    knownPaths.add(pathKey);

    const category = createPinnedFolderCategory(folder.path, folder.name);

    if (category) {
      additions.push(category);
    }
  }

  return additions.length > 0 ? [...categories, ...additions] : categories;
}

/** Pins regular folders dropped on the category bar as separate folder buttons, skipping already pinned paths. */
export function addPinnedFoldersToPanel(
  categories: FolderCategory[],
  entries: DirEntry[],
): FolderCategory[] {
  return appendPinnedFolders(
    categories,
    entries.filter(isFolderShortcutEntry).map(entry => ({
      path: entry.path,
      name: entry.name,
    })),
  );
}

/** Pins regular folders dropped on the category bar from the OS as separate folder buttons. */
export function addPinnedFolderPathsToPanel(
  categories: FolderCategory[],
  paths: string[],
): FolderCategory[] {
  return appendPinnedFolders(
    categories,
    paths.filter(Boolean).map(path => ({ path })),
  );
}

/** Adds the folder path (for example, the folder currently open in the active pane) to the category. */
export function addFolderPathToCategory(
  categories: FolderCategory[],
  categoryId: string,
  path: string,
): FolderCategory[] {
  return addShortcutPaths(categories, categoryId, [path]);
}

/** Adds several folder paths (for example, folders dropped from the OS explorer). */
export function addFolderPathsToCategory(
  categories: FolderCategory[],
  categoryId: string,
  paths: string[],
): FolderCategory[] {
  return addShortcutPaths(categories, categoryId, paths);
}

export function removeFolderShortcut(
  categories: FolderCategory[],
  categoryId: string,
  shortcutId: string,
): FolderCategory[] {
  let didChange = false;

  const nextCategories = categories.map((category) => {
    if (category.id !== categoryId) {
      return category;
    }

    const nextShortcuts = category.shortcuts.filter(shortcut => shortcut.id !== shortcutId);

    if (nextShortcuts.length === category.shortcuts.length) {
      return category;
    }

    didChange = true;

    return {
      ...category,
      shortcuts: nextShortcuts,
    };
  });

  return didChange ? nextCategories : categories;
}

/** Moves a shortcut to another category. A shortcut whose path already exists there is only removed. */
export function moveFolderShortcut(
  categories: FolderCategory[],
  fromCategoryId: string,
  shortcutId: string,
  toCategoryId: string,
): FolderCategory[] {
  if (fromCategoryId === toCategoryId) {
    return categories;
  }

  const fromCategory = categories.find(category => category.id === fromCategoryId);
  const toCategory = categories.find(category => category.id === toCategoryId);
  const shortcut = fromCategory?.shortcuts.find(item => item.id === shortcutId);

  if (!fromCategory || !toCategory || !shortcut) {
    return categories;
  }

  const targetPaths = new Set(toCategory.shortcuts.map(item => normalizePathForComparison(item.path)));
  const isDuplicate = targetPaths.has(normalizePathForComparison(shortcut.path));

  return categories.map((category) => {
    if (category.id === fromCategoryId) {
      return {
        ...category,
        shortcuts: category.shortcuts.filter(item => item.id !== shortcutId),
      };
    }

    if (category.id === toCategoryId && !isDuplicate) {
      return {
        ...category,
        shortcuts: [...category.shortcuts, shortcut],
      };
    }

    return category;
  });
}

/** Applies the order produced by the sortable shortcut list. */
export function reorderFolderShortcuts(
  categories: FolderCategory[],
  categoryId: string,
  orderedShortcuts: FolderCategoryShortcut[],
): FolderCategory[] {
  const orderedIds = new Set(orderedShortcuts.map(shortcut => shortcut.id));

  return categories.map((category) => {
    if (category.id !== categoryId) {
      return category;
    }

    const reordered = orderedShortcuts.filter(shortcut => (
      category.shortcuts.some(existing => existing.id === shortcut.id)
    ));
    const remaining = category.shortcuts.filter(shortcut => !orderedIds.has(shortcut.id));

    return {
      ...category,
      shortcuts: [...reordered, ...remaining],
    };
  });
}

export function getFolderShortcutLabel(shortcut: Pick<FolderCategoryShortcut, 'path' | 'name'>): string {
  return normalizeName(shortcut.name) || getPathDisplayName(shortcut.path) || shortcut.path;
}

/**
 * Entries shown for a folder in the category shortcut menu: regular folders and files, hidden
 * and archive entries excluded, folders first and names in natural order.
 */
export interface FolderContentItem {
  entry: DirEntry;
  /** Folder path whose contents the item shows in its cascading submenu. */
  folderPath: string | null;
}

export interface FolderContentGroups {
  pinned: FolderContentItem[];
  regular: FolderContentItem[];
}

/** Splits pinned items from regular ones while keeping the existing order within each group. */
export function groupFolderContentItems(
  items: FolderContentItem[],
  isPinned?: (path: string) => boolean,
): FolderContentGroups {
  const pinned: FolderContentItem[] = [];
  const regular: FolderContentItem[] = [];

  for (const item of items) {
    if (isPinned?.(item.entry.path)) {
      pinned.push(item);
    }
    else {
      regular.push(item);
    }
  }

  return {
    pinned,
    regular,
  };
}

export function isDirectoryShortcutEntry(entry: DirEntry): boolean {
  return entry.is_file && !entry.is_dir && entry.ext?.toLowerCase() === 'lnk';
}

/** Resolves folder shortcuts so they behave like folders in folder content menus. */
export async function getFolderContentItems(
  entries: DirEntry[],
  resolveDirectoryShortcut: (path: string) => Promise<string | null>,
): Promise<FolderContentItem[]> {
  const folderShortcutPaths = new Map<string, string>();

  await Promise.all(entries.filter(isDirectoryShortcutEntry).map(async (entry) => {
    const folderPath = await resolveDirectoryShortcut(entry.path);

    if (folderPath) {
      folderShortcutPaths.set(entry.path, folderPath);
    }
  }));

  const visibleEntries = getFolderContentEntries(entries, {
    isDirectory: entry => entry.is_dir || folderShortcutPaths.has(entry.path),
  });

  return visibleEntries.map(entry => ({
    entry,
    folderPath: entry.is_dir ? entry.path : folderShortcutPaths.get(entry.path) ?? null,
  }));
}

export function getFolderContentEntries(
  entries: DirEntry[],
  options?: {
    isDirectory?: (entry: DirEntry) => boolean;
  },
): DirEntry[] {
  const isDirectory = options?.isDirectory ?? (entry => entry.is_dir);

  return entries
    .filter(entry => (
      !entry.is_hidden
      && !entry.name.startsWith('.')
      && !isArchiveEntry(entry)
    ))
    .sort((left, right) => {
      const leftIsDirectory = isDirectory(left);
      const rightIsDirectory = isDirectory(right);

      if (leftIsDirectory !== rightIsDirectory) {
        return leftIsDirectory ? -1 : 1;
      }

      return fileNameCollator.compare(left.name, right.name);
    });
}
