<!-- SPDX-License-Identifier: GPL-3.0-or-later
License: GNU GPLv3 or later. See the license file in the project root for more information.
Copyright © 2021 - present Aleksey Hoffman. All rights reserved.
-->

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import QuickAccessEntry from './quick-access-entry.vue';
import FavoriteSettingsDialog from './favorite-settings-dialog.vue';
import { SortableList } from '@/components/sortable-list';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useUserStatsStore } from '@/stores/storage/user-stats';
import { useWorkspacesStore } from '@/stores/storage/workspaces';
import {
  isPointInItemDropTarget,
  registerDropContainer,
  registerItemDropTarget,
  unregisterDropContainer,
  type ItemDropTarget,
} from '@/composables/use-drop-target-registry';
import { useActiveFileBrowserDragState } from '@/modules/navigator/components/file-browser/composables/use-file-browser-drag';
import { isFolderShortcutEntry } from '@/modules/navigator/utils/folder-categories';
import type { FavoriteItem } from '@/types/user-stats';
import { openNavigatorNavigablePath } from '@/utils/open-navigator-directory';
import { arePathsEquivalent } from '@/utils/file-operation-paths';
import { useQuickAccessFavoritesExternalDrop } from '../composables/use-quick-access-favorites-drop';
import { isFavoriteFile } from '../utils/is-favorite-file';

const { t } = useI18n();
const router = useRouter();
const userStatsStore = useUserStatsStore();
const workspacesStore = useWorkspacesStore();
const emit = defineEmits<{
  'drag-start': [];
  'drag-end': [];
}>();

const listRef = ref<HTMLElement | null>(null);
const { isExternalDragOver } = useQuickAccessFavoritesExternalDrop(listRef);
const dragState = useActiveFileBrowserDragState();
const editingFavoritePath = ref<string | null>(null);
const isFavoriteSettingsOpen = ref(false);
let dropContainerId: number | null = null;
let unregisterPanelDropTarget: (() => void) | null = null;

const panelDropTarget: ItemDropTarget = {
  elementRef: listRef,
  canDrop: items => items.some(isFolderShortcutEntry),
  canDropAt: (_items, clientX, clientY) => {
    const element = document.elementFromPoint(clientX, clientY);
    const folderTarget = element instanceof Element ? element.closest('[data-drop-target]') : null;

    return !folderTarget || !listRef.value?.contains(folderTarget);
  },
  getLabel: () => t('fileBrowser.actions.addToFavorites'),
  onDrop: (items) => {
    const paths = items.filter(isFolderShortcutEntry).map(entry => entry.path);

    if (paths.length > 0) {
      void userStatsStore.setFavoritePaths(paths, true);
    }
  },
};

const isInternalDragOver = computed(() => {
  const state = dragState.value;

  if (
    !state.isActive
    || !panelDropTarget.canDrop(state.items)
    || !isPointInItemDropTarget(panelDropTarget, state.cursorX, state.cursorY)
  ) {
    return false;
  }

  return panelDropTarget.canDropAt?.(state.items, state.cursorX, state.cursorY) ?? true;
});
const isDragOver = computed(() => isExternalDragOver.value || isInternalDragOver.value);

onMounted(() => {
  dropContainerId = registerDropContainer({
    componentRef: listRef,
    entriesContainerRef: listRef,
    disableBackgroundDrop: true,
  });
  unregisterPanelDropTarget = registerItemDropTarget(panelDropTarget);
});

onUnmounted(() => {
  if (dropContainerId !== null) {
    unregisterDropContainer(dropContainerId);
  }

  unregisterPanelDropTarget?.();
});

const favoriteItems = computed(() => userStatsStore.favorites);

function isCurrentDirectoryItem(path: string, isFile: boolean): boolean {
  const currentPath = workspacesStore.currentTab?.path;
  return !isFile && !!currentPath && arePathsEquivalent(path, currentPath);
}

function openItem(path: string, isFile: boolean) {
  openNavigatorNavigablePath(router, path, isFile);
}

function openFavoriteItem(item: FavoriteItem) {
  openItem(item.path, isFavoriteFile(item));
}

function openFavoriteSettings(item: FavoriteItem) {
  editingFavoritePath.value = item.path;
  isFavoriteSettingsOpen.value = true;
}

function getItemKey(item: FavoriteItem): string {
  return item.path;
}

function getFavoriteEntryProps(item: FavoriteItem) {
  const isFile = isFavoriteFile(item);

  return {
    path: item.path,
    isFile,
    isCurrentDirectoryContext: isCurrentDirectoryItem(item.path, isFile),
    name: item.name,
    icon: item.icon,
  };
}

function handleFavoritesReorder(nextItems: FavoriteItem[]) {
  userStatsStore.setFavorites(nextItems);
}
</script>

<template>
  <div
    ref="listRef"
    class="quick-access-list"
    :class="{ 'quick-access-list--drag-over': isDragOver }"
  >
    <ScrollArea class="quick-access-list__scroll">
      <div class="quick-access-list__content">
        <div
          v-if="favoriteItems.length === 0"
          class="quick-access-list__empty"
        >
          {{ t('quickAccess.emptyFavorites') }}
        </div>
        <SortableList
          v-else
          :items="favoriteItems"
          :get-key="getItemKey"
          @set="handleFavoritesReorder"
          @drag-start="emit('drag-start')"
          @drag-end="emit('drag-end')"
        >
          <template #item="{ item }">
            <QuickAccessEntry
              v-bind="getFavoriteEntryProps(item)"
              @open="openFavoriteItem(item)"
              @edit="openFavoriteSettings(item)"
            />
          </template>
        </SortableList>
      </div>
    </ScrollArea>
    <FavoriteSettingsDialog
      v-model:open="isFavoriteSettingsOpen"
      :path="editingFavoritePath"
    />
  </div>
</template>

<style scoped>
.quick-access-list {
  display: flex;
  min-width: 0;
  min-height: 0;
  flex-direction: column;
  border-radius: var(--radius-sm);
  transition:
    background-color var(--motion-quick) var(--motion-ease),
    box-shadow var(--motion-quick) var(--motion-ease);
}

.quick-access-list--drag-over {
  background-color: var(--drop-target-background);
  box-shadow: inset 0 0 0 1px hsl(var(--primary) / 45%);
}

.quick-access-list__scroll {
  min-height: 0;
  max-height: var(--quick-access-list-max-height, none);
  flex: 1 1 auto;
}

.quick-access-list__scroll :deep(.sigma-ui-scroll-area__viewport) {
  max-height: var(--quick-access-list-max-height, none);
}

.quick-access-list__content {
  display: flex;
  flex-direction: column;
  padding: 8px;
  padding-top: 0;
  gap: 4px;
}

.quick-access-list__empty {
  padding: 8px 12px;
  color: hsl(var(--muted-foreground));
  font-size: 0.75rem;
}
</style>
