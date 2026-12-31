<!-- SPDX-License-Identifier: GPL-3.0-or-later
License: GNU GPLv3 or later. See the license file in the project root for more information.
Copyright © 2021 - present Aleksey Hoffman. All rights reserved.
-->

<script setup lang="ts">
import { computed, provide, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import {
  ChevronDownIcon,
  PencilIcon,
  Trash2Icon,
} from '@lucide/vue';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from '@/components/ui/context-menu';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type { FolderCategory } from '@/types/user-settings';
import { folderCategoryMenuContextKey } from './context';
import FolderCategoryIcon from './folder-category-icon.vue';
import FolderContentList from './folder-content-list.vue';
import { useFolderCategories } from './composables/use-folder-categories';

const props = defineProps<{
  category: FolderCategory;
}>();

const emit = defineEmits<{
  'navigate': [path: string];
  'open-file': [path: string];
  'manage-requested': [];
}>();

const { t } = useI18n();
const { deleteCategory } = useFolderCategories();

const isOpen = ref(false);
const pinnedPath = computed(() => props.category.pinnedFolderPath ?? '');

function navigateTo(path: string) {
  isOpen.value = false;
  emit('navigate', path);
}

function handleMouseDown(event: MouseEvent) {
  if (event.button !== 1) {
    return;
  }

  event.preventDefault();
  event.stopPropagation();
  navigateTo(pinnedPath.value);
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

function handleEdit() {
  isOpen.value = false;
  emit('manage-requested');
}

function handleDelete() {
  isOpen.value = false;
  void deleteCategory(props.category.id);
}
</script>

<template>
  <ContextMenu @update:open="handleContextMenuOpenChange">
    <ContextMenuTrigger as-child>
      <div class="pinned-folder">
        <DropdownMenu v-model:open="isOpen">
          <DropdownMenuTrigger as-child>
            <button
              type="button"
              class="folder-category"
              :class="{ 'folder-category--open': isOpen }"
              @mousedown="handleMouseDown"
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
            class="pinned-folder__menu"
          >
            <FolderContentList :path="pinnedPath" />
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </ContextMenuTrigger>
    <ContextMenuContent class="pinned-folder__context-menu">
      <ContextMenuItem @select="handleEdit">
        <PencilIcon
          :size="14"
          class="pinned-folder__context-icon"
        />
        <span>{{ t('navigator.folderCategories.edit') }}</span>
      </ContextMenuItem>
      <ContextMenuItem @select="handleDelete">
        <Trash2Icon
          :size="14"
          class="pinned-folder__context-icon"
        />
        <span>{{ t('navigator.folderCategories.delete') }}</span>
      </ContextMenuItem>
    </ContextMenuContent>
  </ContextMenu>
</template>

<style scoped>
.pinned-folder {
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
</style>

<style>
.pinned-folder__menu.sigma-ui-dropdown-menu-content {
  overflow: hidden auto;
  min-width: 220px;
  max-width: 340px;
  max-height: calc(var(--reka-dropdown-menu-content-available-height, calc(100vh - 16px)) - 8px);
  overscroll-behavior: contain;
}

.pinned-folder__context-menu.sigma-ui-context-menu-content {
  min-width: 170px;
  padding: 4px;
}

.pinned-folder__context-icon {
  flex-shrink: 0;
  color: hsl(var(--muted-foreground));
}
</style>
