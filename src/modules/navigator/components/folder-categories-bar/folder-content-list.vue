<!-- SPDX-License-Identifier: GPL-3.0-or-later
License: GNU GPLv3 or later. See the license file in the project root for more information.
Copyright © 2021 - present Aleksey Hoffman. All rights reserved.
-->

<script setup lang="ts">
import {
  computed, inject, onMounted, ref, watch,
} from 'vue';
import { invoke } from '@tauri-apps/api/core';
import { useI18n } from 'vue-i18n';
import { DirEntryInteractive } from '@/components/dir-entry-interactive';
import { DropdownMenuGroup, DropdownMenuItem } from '@/components/ui/dropdown-menu';
import QuickAccessItemIcon from '@/modules/nav-sidebar/components/quick-access-item-icon.vue';
import type { DirContents, DirEntry } from '@/types/dir-entry';
import {
  getFolderContentItems,
  groupFolderContentItems,
  type FolderContentItem,
} from '@/modules/navigator/utils/folder-categories';
import { useUserSettingsStore } from '@/stores/storage/user-settings';
import { useUserStatsStore } from '@/stores/storage/user-stats';
import { useWorkspacesStore } from '@/stores/storage/workspaces';
import { getEntryDisplayName } from '@/utils/entry-display-name';
import { arePathsEquivalent } from '@/utils/file-operation-paths';
import { getParentDirectory } from '@/utils/normalize-path';
import { resolveWindowsDirectoryShortcutPath } from '@/utils/resolve-navigable-item-target';
import { folderCategoryMenuContextKey } from './context';
import FolderTreeSubmenu from './folder-tree-submenu.vue';

const props = defineProps<{
  path: string;
}>();

const { t } = useI18n();
const menuContext = inject(folderCategoryMenuContextKey, null);
const workspacesStore = useWorkspacesStore();
const userSettingsStore = useUserSettingsStore();
const userStatsStore = useUserStatsStore();
const showFileExtensions = computed(
  () => userSettingsStore.userSettings.navigator.showFileExtensions !== false,
);

const isLoading = ref(true);
const children = ref<FolderContentItem[]>([]);
const pinnedMatcher = computed(() => userStatsStore.getFolderPinMatcher(
  props.path,
  userSettingsStore.userSettings.navigator.pinFavorites,
));
const childGroups = computed(() => {
  const groups = groupFolderContentItems(children.value, pinnedMatcher.value);

  const pinnedGroup = groups.pinned.length > 0
    ? [{
        key: 'pinned',
        pinned: true,
        items: groups.pinned,
      }]
    : [];
  const regularGroup = groups.regular.length > 0
    ? [{
        key: 'regular',
        pinned: false,
        items: groups.regular,
      }]
    : [];

  return [...pinnedGroup, ...regularGroup];
});

async function loadChildren(showLoading = false) {
  if (showLoading) {
    isLoading.value = true;
  }

  try {
    const contents = await invoke<DirContents>('read_dir', { path: props.path });

    children.value = await getFolderContentItems(contents.entries, resolveWindowsDirectoryShortcutPath);
  }
  catch (error) {
    console.error('Failed to read folder contents:', error);
    children.value = [];
  }
  finally {
    isLoading.value = false;
  }
}

onMounted(() => {
  void loadChildren(true);
});

function isFolderOrDirectChild(path: string | undefined, folderPath: string): boolean {
  if (!path) {
    return false;
  }

  if (arePathsEquivalent(path, folderPath)) {
    return true;
  }

  const parentPath = getParentDirectory(path);

  return parentPath != null && arePathsEquivalent(parentPath, folderPath);
}

function reloadIfAffected() {
  const affected = workspacesStore.lastModifiedDirectoryPaths?.some(path => arePathsEquivalent(path, props.path))
    || workspacesStore.lastDeletedPaths?.some(path => isFolderOrDirectChild(path, props.path))
    || workspacesStore.lastRenamedPaths?.some(pair => (
      isFolderOrDirectChild(pair.from, props.path) || isFolderOrDirectChild(pair.to, props.path)
    ))
    || workspacesStore.lastMovedPaths?.some(pair => (
      isFolderOrDirectChild(pair.from, props.path) || isFolderOrDirectChild(pair.to, props.path)
    ));

  if (affected) {
    void loadChildren();
  }
}

watch(
  () => [
    workspacesStore.lastModifiedDirectoryPaths,
    workspacesStore.lastDeletedPaths,
    workspacesStore.lastRenamedPaths,
    workspacesStore.lastMovedPaths,
  ],
  reloadIfAffected,
);

function getDisplayName(entry: DirEntry): string {
  return getEntryDisplayName(entry, showFileExtensions.value);
}

function handleOpenFile(path: string) {
  menuContext?.openFile(path);
}
</script>

<template>
  <div
    v-if="isLoading"
    class="folder-content-list__state"
  >
    {{ t('common.loading') }}
  </div>
  <div
    v-else-if="children.length === 0"
    class="folder-content-list__state"
  >
    {{ t('navigator.folderCategories.emptyFolder') }}
  </div>
  <template v-else>
    <DropdownMenuGroup
      v-for="group in childGroups"
      :key="group.key"
      class="folder-content-list__group"
      :data-pinned="group.pinned || undefined"
    >
      <DirEntryInteractive
        v-for="child in group.items"
        :key="child.entry.path"
        :path="child.entry.path"
        :is-file="!child.entry.is_dir"
        :disable-drop-target="true"
      >
        <FolderTreeSubmenu
          v-if="child.folderPath"
          :path="child.folderPath"
          :name="getDisplayName(child.entry)"
        />
        <DropdownMenuItem
          v-else
          class="folder-content-list__file"
          @select="handleOpenFile(child.entry.path)"
        >
          <QuickAccessItemIcon
            :path="child.entry.path"
            :is-file="true"
            :size="14"
          />
          <span class="folder-content-list__file-name">{{ getDisplayName(child.entry) }}</span>
        </DropdownMenuItem>
      </DirEntryInteractive>
    </DropdownMenuGroup>
  </template>
</template>

<style scoped>
.folder-content-list__group {
  display: flex;
  flex-direction: column;
}

.folder-content-list__state {
  padding: 6px 8px;
  color: hsl(var(--muted-foreground));
  font-size: 0.8125rem;
}

.folder-content-list__file {
  max-width: 340px;
  gap: 8px;
}

.folder-content-list__file-name {
  overflow: hidden;
  min-width: 0;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
