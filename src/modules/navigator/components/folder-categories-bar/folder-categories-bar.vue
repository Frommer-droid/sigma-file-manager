<!-- SPDX-License-Identifier: GPL-3.0-or-later
License: GNU GPLv3 or later. See the license file in the project root for more information.
Copyright © 2021 - present Aleksey Hoffman. All rights reserved.
-->

<script setup lang="ts">
import {
  computed, onMounted, onUnmounted, provide, ref,
} from 'vue';
import { useI18n } from 'vue-i18n';
import { PlusIcon } from '@lucide/vue';
import type { DirEntry } from '@/types/dir-entry';
import type { FolderCategory } from '@/types/user-settings';
import {
  isPointInItemDropTarget,
  registerItemDropTarget,
  type ItemDropTarget,
} from '@/composables/use-drop-target-registry';
import { useActiveFileBrowserDragState } from '@/modules/navigator/components/file-browser/composables/use-file-browser-drag';
import { isFolderShortcutEntry } from '@/modules/navigator/utils/folder-categories';
import { folderCategoryExternalDropKey } from './context';
import { folderCategoryDropTargets } from './drop-targets';
import FolderCategoryMenu from './folder-category-menu.vue';
import PinnedFolderMenu from './pinned-folder-menu.vue';
import FolderCategoryDialog from './folder-category-dialog.vue';
import FolderCategorySettingsDialog from './folder-category-settings-dialog.vue';
import { useFolderCategories } from './composables/use-folder-categories';
import { useFolderCategoryExternalDrop } from './composables/use-folder-category-external-drop';

defineProps<{
  currentPath?: string;
}>();

const emit = defineEmits<{
  'navigate': [path: string];
  'open-file': [path: string];
}>();

const { t } = useI18n();
const { categories, createCategory, pinFolders } = useFolderCategories();

const barRef = ref<HTMLElement | null>(null);
const { externalDropCategoryId, externalDropOnPanel } = useFolderCategoryExternalDrop(barRef);

provide(folderCategoryExternalDropKey, externalDropCategoryId);

const dragState = useActiveFileBrowserDragState();

const panelDropTarget: ItemDropTarget = {
  elementRef: barRef,
  canDrop: items => items.some(isFolderShortcutEntry),
  getLabel: () => t('navigator.folderCategories.pinToPanel'),
  onDrop: (items) => {
    void pinFolders(items);
  },
};

let unregisterPanelDropTarget: (() => void) | null = null;

onMounted(() => {
  unregisterPanelDropTarget = registerItemDropTarget(panelDropTarget);
});

onUnmounted(() => {
  unregisterPanelDropTarget?.();
});

function isPointerOverCategory(clientX: number, clientY: number, items: DirEntry[]): boolean {
  for (const target of folderCategoryDropTargets.values()) {
    if (target.canDrop(items) && isPointInItemDropTarget(target, clientX, clientY)) {
      return true;
    }
  }

  return false;
}

const isPanelDragOver = computed(() => {
  const state = dragState.value;

  return state.isActive
    && panelDropTarget.canDrop(state.items)
    && isPointInItemDropTarget(panelDropTarget, state.cursorX, state.cursorY)
    && !isPointerOverCategory(state.cursorX, state.cursorY, state.items);
});

const dialogOpen = ref(false);
const settingsOpen = ref(false);
const settingsCategoryId = ref<string | null>(null);

function openCreateDialog() {
  dialogOpen.value = true;
}

function openSettingsDialog(category: FolderCategory) {
  settingsCategoryId.value = category.id;
  settingsOpen.value = true;
}

async function handleDialogSubmit(name: string) {
  await createCategory(name);
}
</script>

<template>
  <div
    ref="barRef"
    class="folder-categories-bar"
    :class="{ 'folder-categories-bar--drag-over': isPanelDragOver || externalDropOnPanel }"
  >
    <div class="folder-categories-bar__scroll">
      <template
        v-for="category in categories"
        :key="category.id"
      >
        <PinnedFolderMenu
          v-if="category.pinnedFolderPath"
          :category="category"
          @navigate="emit('navigate', $event)"
          @open-file="emit('open-file', $event)"
          @manage-requested="openSettingsDialog(category)"
        />
        <FolderCategoryMenu
          v-else
          :category="category"
          :current-path="currentPath"
          @navigate="emit('navigate', $event)"
          @open-file="emit('open-file', $event)"
          @manage-requested="openSettingsDialog(category)"
        />
      </template>
      <button
        type="button"
        class="folder-categories-bar__add"
        :aria-label="t('navigator.folderCategories.newCategory')"
        @click="openCreateDialog"
      >
        <PlusIcon :size="15" />
      </button>
    </div>
    <FolderCategoryDialog
      v-model:open="dialogOpen"
      @submit="handleDialogSubmit"
    />
    <FolderCategorySettingsDialog
      v-model:open="settingsOpen"
      :category-id="settingsCategoryId"
    />
  </div>
</template>

<style scoped>
.folder-categories-bar {
  display: flex;
  overflow: hidden;
  min-width: 0;
  flex-shrink: 0;
  padding: 4px 6px;
  border-bottom: 1px solid hsl(var(--border));
  transition: background-color var(--motion-quick) var(--motion-ease), box-shadow var(--motion-quick) var(--motion-ease);
}

.folder-categories-bar--drag-over {
  background-color: var(--drop-target-background);
  box-shadow: inset 0 0 0 1px hsl(var(--primary) / 45%);
}

.folder-categories-bar__scroll {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 2px;
  overflow-x: auto;
  scrollbar-width: none;
}

.folder-categories-bar__scroll::-webkit-scrollbar {
  display: none;
}

.folder-categories-bar__add {
  display: inline-flex;
  width: 28px;
  height: 28px;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: none;
  border-radius: var(--radius-sm);
  background: transparent;
  color: hsl(var(--muted-foreground));
  cursor: pointer;
  outline: none;
  transition: background-color var(--motion-quick) var(--motion-ease), box-shadow var(--motion-quick) var(--motion-ease), color var(--motion-quick) var(--motion-ease);
}

.folder-categories-bar__add:hover {
  background-color: hsl(var(--primary) / 12%);
  box-shadow: inset 0 0 0 1px hsl(var(--primary) / 40%);
  color: hsl(var(--foreground));
}

.folder-categories-bar__add:focus-visible {
  outline: 2px solid hsl(var(--ring) / 50%);
  outline-offset: var(--ring-outline-offset);
}
</style>
