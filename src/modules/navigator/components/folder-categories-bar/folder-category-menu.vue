<!-- SPDX-License-Identifier: GPL-3.0-or-later
License: GNU GPLv3 or later. See the license file in the project root for more information.
Copyright © 2021 - present Aleksey Hoffman. All rights reserved.
-->

<script setup lang="ts">
import {
  computed, inject, onUnmounted, provide, ref,
} from 'vue';
import { useI18n } from 'vue-i18n';
import {
  ChevronDownIcon,
  FolderIcon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
  XIcon,
} from '@lucide/vue';
import { DirEntryInteractive } from '@/components/dir-entry-interactive';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from '@/components/ui/context-menu';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuPortal,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type { FolderCategory } from '@/types/user-settings';
import { arePathsEquivalent } from '@/utils/file-operation-paths';
import { isVirtualLocationPath } from '@/utils/virtual-path-constants';
import {
  isPointInItemDropTarget,
  registerItemDropTarget,
  type ItemDropTarget,
} from '@/composables/use-drop-target-registry';
import { useActiveFileBrowserDragState } from '@/modules/navigator/components/file-browser/composables/use-file-browser-drag';
import {
  getFolderShortcutLabel,
  isFolderShortcutEntry,
} from '@/modules/navigator/utils/folder-categories';
import { folderCategoryExternalDropKey, folderCategoryMenuContextKey } from './context';
import { folderCategoryDropTargets } from './drop-targets';
import FolderCategoryIcon from './folder-category-icon.vue';
import FolderContentList from './folder-content-list.vue';
import { useFolderCategories } from './composables/use-folder-categories';

const props = defineProps<{
  category: FolderCategory;
  currentPath?: string;
}>();

const emit = defineEmits<{
  'navigate': [path: string];
  'open-file': [path: string];
  'manage-requested': [];
}>();

const { t } = useI18n();
const { addFolderPath, addFolders, deleteCategory, removeShortcut } = useFolderCategories();

const isPinnedFolder = computed(() => Boolean(props.category.pinnedFolderPath));
const isOpen = ref(false);
const triggerRef = ref<HTMLElement | null>(null);
const dragState = useActiveFileBrowserDragState();
const externalDropCategoryId = inject(folderCategoryExternalDropKey, ref<string | null>(null));

const canAddCurrentFolder = computed(() => {
  const currentPath = props.currentPath;

  if (!currentPath || isVirtualLocationPath(currentPath)) {
    return false;
  }

  return !props.category.shortcuts.some(shortcut => arePathsEquivalent(shortcut.path, currentPath));
});

const dropTarget: ItemDropTarget | null = isPinnedFolder.value
  ? null
  : {
      elementRef: triggerRef,
      priority: 1,
      canDrop: items => items.some(isFolderShortcutEntry),
      getLabel: () => t('navigator.folderCategories.addToCategory', { name: props.category.name }),
      onDrop: (items) => {
        void addFolders(props.category.id, items);
      },
    };

const unregisterDropTarget = dropTarget ? registerItemDropTarget(dropTarget) : null;

if (dropTarget) {
  folderCategoryDropTargets.set(props.category.id, dropTarget);
}

onUnmounted(() => {
  unregisterDropTarget?.();

  if (dropTarget && folderCategoryDropTargets.get(props.category.id) === dropTarget) {
    folderCategoryDropTargets.delete(props.category.id);
  }
});

const isDragOver = computed(() => {
  const state = dragState.value;
  const target = dropTarget;

  return Boolean(target)
    && state.isActive
    && target !== null
    && target.canDrop(state.items)
    && isPointInItemDropTarget(target, state.cursorX, state.cursorY);
});

const isExternalDragOver = computed(() => externalDropCategoryId.value === props.category.id);

function navigateTo(path: string) {
  isOpen.value = false;
  emit('navigate', path);
}

function openFileWithDefaultApp(path: string) {
  isOpen.value = false;
  emit('open-file', path);
}

provide(folderCategoryMenuContextKey, {
  navigate: navigateTo,
  openFile: openFileWithDefaultApp,
});

function handleContextMenuOpenChange(open: boolean) {
  if (open) {
    isOpen.value = false;
  }
}

function handleManageRequest() {
  isOpen.value = false;
  emit('manage-requested');
}

async function handleDelete() {
  isOpen.value = false;
  await deleteCategory(props.category.id);
}

async function handleAddCurrentFolder() {
  if (!props.currentPath || !canAddCurrentFolder.value) {
    return;
  }

  await addFolderPath(props.category.id, props.currentPath);
}

function handleRemoveShortcut(shortcutId: string) {
  void removeShortcut(props.category.id, shortcutId);
}
</script>

<template>
  <ContextMenu @update:open="handleContextMenuOpenChange">
    <ContextMenuTrigger as-child>
      <div class="folder-category__wrapper">
        <DropdownMenu v-model:open="isOpen">
          <DropdownMenuTrigger as-child>
            <button
              ref="triggerRef"
              type="button"
              class="folder-category"
              :class="{
                'folder-category--open': isOpen,
                'folder-category--drag-over': isDragOver || isExternalDragOver,
              }"
            >
              <FolderCategoryIcon
                :name="category.icon"
                :size="15"
                class="folder-category__icon"
              />
              <span class="folder-category__name">{{ category.name }}</span>
              <ChevronDownIcon
                :size="13"
                class="folder-category__chevron"
              />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            side="bottom"
            align="start"
            :side-offset="4"
            class="folder-category__menu"
          >
            <div
              v-if="category.shortcuts.length === 0"
              class="folder-category__empty"
            >
              {{ t('navigator.folderCategories.empty') }}
            </div>
            <DirEntryInteractive
              v-for="shortcut in category.shortcuts"
              :key="shortcut.id"
              :path="shortcut.path"
              :disable-drop-target="true"
            >
              <DropdownMenuSub>
                <DropdownMenuSubTrigger class="folder-category__shortcut">
                  <span
                    class="folder-category__shortcut-select"
                    @click.stop="navigateTo(shortcut.path)"
                  >
                    <FolderIcon
                      :size="14"
                      class="folder-category__shortcut-icon"
                    />
                    <span class="folder-category__shortcut-name">{{ getFolderShortcutLabel(shortcut) }}</span>
                  </span>
                  <button
                    type="button"
                    class="folder-category__shortcut-remove"
                    :aria-label="t('navigator.folderCategories.removeShortcut')"
                    @click.stop="handleRemoveShortcut(shortcut.id)"
                  >
                    <XIcon :size="12" />
                  </button>
                </DropdownMenuSubTrigger>
                <DropdownMenuPortal>
                  <DropdownMenuSubContent class="folder-category__submenu">
                    <FolderContentList :path="shortcut.path" />
                  </DropdownMenuSubContent>
                </DropdownMenuPortal>
              </DropdownMenuSub>
            </DirEntryInteractive>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              :disabled="!canAddCurrentFolder"
              @select="handleAddCurrentFolder"
            >
              <PlusIcon :size="14" />
              <span>{{ t('navigator.folderCategories.addCurrentFolder') }}</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </ContextMenuTrigger>
    <ContextMenuContent class="folder-category__context-menu">
      <ContextMenuItem @select="handleManageRequest">
        <PencilIcon
          :size="14"
          class="folder-category__context-icon"
        />
        <span>{{ t('navigator.folderCategories.edit') }}</span>
      </ContextMenuItem>
      <ContextMenuItem @select="handleDelete">
        <Trash2Icon
          :size="14"
          class="folder-category__context-icon"
        />
        <span>{{ t('navigator.folderCategories.delete') }}</span>
      </ContextMenuItem>
    </ContextMenuContent>
  </ContextMenu>
</template>

<style scoped>
.folder-category__wrapper {
  display: inline-flex;
}

.folder-category {
  display: inline-flex;
  height: 28px;
  flex-shrink: 0;
  align-items: center;
  padding: 0 8px;
  border: none;
  border-radius: var(--radius-sm);
  background: transparent;
  color: hsl(var(--foreground));
  cursor: pointer;
  font-family: inherit;
  font-size: 0.8125rem;
  gap: 6px;
  outline: none;
  transition: background-color var(--motion-quick) var(--motion-ease), box-shadow var(--motion-quick) var(--motion-ease);
  user-select: none;
  white-space: nowrap;
}

.folder-category:hover,
.folder-category--open {
  background-color: hsl(var(--primary) / 12%);
  box-shadow: inset 0 0 0 1px hsl(var(--primary) / 40%);
}

.folder-category:focus-visible {
  outline: 2px solid hsl(var(--ring) / 50%);
  outline-offset: var(--ring-outline-offset);
}

.folder-category--drag-over {
  background-color: var(--drop-target-background);
  outline: var(--drop-target-outline);
  outline-offset: var(--drop-target-outline-offset);
}

.folder-category__icon {
  flex-shrink: 0;
  color: hsl(var(--primary));
}

.folder-category__name {
  overflow: hidden;
  max-width: 220px;
  text-overflow: ellipsis;
}

.folder-category__chevron {
  flex-shrink: 0;
  color: hsl(var(--muted-foreground));
}

.folder-category__empty {
  padding: 6px 8px;
  color: hsl(var(--muted-foreground));
  font-size: 0.8125rem;
}

.folder-category__shortcut {
  max-width: 340px;
}

.folder-category__shortcut-select {
  display: flex;
  overflow: hidden;
  min-width: 0;
  flex: 1;
  align-items: center;
  gap: 8px;
}

.folder-category__shortcut-icon {
  flex-shrink: 0;
  color: hsl(var(--primary));
}

.folder-category__shortcut-name {
  overflow: hidden;
  min-width: 0;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.folder-category__shortcut-remove {
  display: inline-flex;
  width: 20px;
  height: 20px;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: none;
  border-radius: var(--radius-sm);
  background: transparent;
  color: hsl(var(--muted-foreground));
  cursor: pointer;
  opacity: 0;
  transition: opacity var(--motion-quick) var(--motion-ease), background-color var(--motion-quick) var(--motion-ease), color var(--motion-quick) var(--motion-ease);
}

.folder-category__shortcut:hover .folder-category__shortcut-remove,
.folder-category__shortcut:focus-visible .folder-category__shortcut-remove,
.folder-category__shortcut[data-state="open"] .folder-category__shortcut-remove {
  opacity: 1;
}

.folder-category__shortcut-remove:hover {
  background-color: hsl(var(--primary) / 12%);
  box-shadow: inset 0 0 0 1px hsl(var(--primary) / 40%);
  color: hsl(var(--foreground));
}
</style>

<style>
.folder-category__menu.sigma-ui-dropdown-menu-content {
  overflow: hidden auto;
  min-width: 220px;
  max-width: 340px;
  max-height: calc(var(--reka-dropdown-menu-content-available-height, calc(100vh - 16px)) - 8px);
  overscroll-behavior: contain;
}

.folder-category__submenu.sigma-ui-dropdown-menu-sub-content {
  overflow: hidden auto;
  max-width: 360px;
  max-height: calc(var(--reka-dropdown-menu-content-available-height, calc(100vh - 16px)) - 8px);
  overscroll-behavior: contain;
}

.folder-category__context-menu.sigma-ui-context-menu-content {
  min-width: 170px;
  padding: 4px;
}

.folder-category__context-icon {
  flex-shrink: 0;
  color: hsl(var(--muted-foreground));
}
</style>
