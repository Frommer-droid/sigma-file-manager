// SPDX-License-Identifier: GPL-3.0-or-later
// License: GNU GPLv3 or later. See the license file in the project root for more information.
// Copyright © 2021 - present Aleksey Hoffman. All rights reserved.

import { computed } from 'vue';
import { useUserSettingsStore } from '@/stores/storage/user-settings';
import type { DirEntry } from '@/types/dir-entry';
import type { FolderCategory, FolderCategoryShortcut } from '@/types/user-settings';
import {
  addFolderPathToCategory,
  addFolderPathsToCategory,
  addFoldersToCategory,
  addPinnedFolderPathsToPanel,
  addPinnedFoldersToPanel,
  createFolderCategory,
  deleteFolderCategory,
  moveFolderShortcut,
  normalizeFolderCategories,
  removeFolderShortcut,
  renameFolderCategory,
  reorderFolderShortcuts,
  setFolderCategoryDetails,
} from '@/modules/navigator/utils/folder-categories';

export function useFolderCategories() {
  const userSettingsStore = useUserSettingsStore();

  const categories = computed<FolderCategory[]>(() => normalizeFolderCategories(
    userSettingsStore.userSettings.navigator.folderCategories?.categories,
  ));

  async function saveCategories(nextCategories: FolderCategory[]) {
    await userSettingsStore.set('navigator.folderCategories.categories', nextCategories);
  }

  async function createCategory(name: string): Promise<FolderCategory | null> {
    const category = createFolderCategory(name);

    if (!category) {
      return null;
    }

    await saveCategories([...categories.value, category]);
    return category;
  }

  async function renameCategory(categoryId: string, name: string) {
    const nextCategories = renameFolderCategory(categories.value, categoryId, name);

    if (nextCategories !== categories.value) {
      await saveCategories(nextCategories);
    }
  }

  async function deleteCategory(categoryId: string) {
    const nextCategories = deleteFolderCategory(categories.value, categoryId);

    if (nextCategories.length !== categories.value.length) {
      await saveCategories(nextCategories);
    }
  }

  async function addFolders(categoryId: string, entries: DirEntry[]) {
    const nextCategories = addFoldersToCategory(categories.value, categoryId, entries);

    if (nextCategories !== categories.value) {
      await saveCategories(nextCategories);
    }
  }

  async function pinFolders(entries: DirEntry[]) {
    const nextCategories = addPinnedFoldersToPanel(categories.value, entries);

    if (nextCategories !== categories.value) {
      await saveCategories(nextCategories);
    }
  }

  async function pinFolderPaths(paths: string[]) {
    const nextCategories = addPinnedFolderPathsToPanel(categories.value, paths);

    if (nextCategories !== categories.value) {
      await saveCategories(nextCategories);
    }
  }

  async function addFolderPath(categoryId: string, path: string) {
    const nextCategories = addFolderPathToCategory(categories.value, categoryId, path);

    if (nextCategories !== categories.value) {
      await saveCategories(nextCategories);
    }
  }

  async function addFolderPaths(categoryId: string, paths: string[]) {
    const nextCategories = addFolderPathsToCategory(categories.value, categoryId, paths);

    if (nextCategories !== categories.value) {
      await saveCategories(nextCategories);
    }
  }

  async function updateCategoryDetails(categoryId: string, patch: {
    name?: string;
    icon?: string;
  }) {
    const nextCategories = setFolderCategoryDetails(categories.value, categoryId, patch);

    if (nextCategories !== categories.value) {
      await saveCategories(nextCategories);
    }
  }

  async function moveShortcut(fromCategoryId: string, shortcutId: string, toCategoryId: string) {
    const nextCategories = moveFolderShortcut(categories.value, fromCategoryId, shortcutId, toCategoryId);

    if (nextCategories !== categories.value) {
      await saveCategories(nextCategories);
    }
  }

  async function removeShortcut(categoryId: string, shortcutId: string) {
    const nextCategories = removeFolderShortcut(categories.value, categoryId, shortcutId);

    if (nextCategories !== categories.value) {
      await saveCategories(nextCategories);
    }
  }

  async function reorderShortcuts(categoryId: string, orderedShortcuts: FolderCategoryShortcut[]) {
    await saveCategories(reorderFolderShortcuts(categories.value, categoryId, orderedShortcuts));
  }

  return {
    categories,
    createCategory,
    renameCategory,
    deleteCategory,
    addFolders,
    pinFolders,
    pinFolderPaths,
    addFolderPath,
    addFolderPaths,
    updateCategoryDetails,
    moveShortcut,
    removeShortcut,
    reorderShortcuts,
  };
}
