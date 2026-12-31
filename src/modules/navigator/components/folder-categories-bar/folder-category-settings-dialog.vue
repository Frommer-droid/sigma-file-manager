<!-- SPDX-License-Identifier: GPL-3.0-or-later
License: GNU GPLv3 or later. See the license file in the project root for more information.
Copyright © 2021 - present Aleksey Hoffman. All rights reserved.
-->

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import {
  ArrowRightLeftIcon,
  FolderIcon,
  GripVerticalIcon,
  XIcon,
} from '@lucide/vue';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { SortableList } from '@/components/sortable-list';
import type { FolderCategoryShortcut } from '@/types/user-settings';
import {
  FOLDER_CATEGORY_ICON_IDS,
  FOLDER_CATEGORY_NAME_MAX_LENGTH,
  getFolderShortcutLabel,
  normalizeFolderCategoryIcon,
} from '@/modules/navigator/utils/folder-categories';
import FolderCategoryIcon from './folder-category-icon.vue';
import { useFolderCategories } from './composables/use-folder-categories';

const props = defineProps<{
  categoryId: string | null;
}>();

const open = defineModel<boolean>('open', { required: true });

const { t } = useI18n();
const {
  categories,
  moveShortcut,
  removeShortcut,
  reorderShortcuts,
  updateCategoryDetails,
} = useFolderCategories();

const category = computed(() => categories.value.find(item => item.id === props.categoryId) ?? null);
const isPinnedFolder = computed(() => Boolean(category.value?.pinnedFolderPath));
const otherCategories = computed(() => categories.value.filter(item => item.id !== props.categoryId));
const shortcuts = computed(() => category.value?.shortcuts ?? []);
const selectedIcon = computed(() => normalizeFolderCategoryIcon(category.value?.icon));
const nameInput = ref('');

watch(
  () => [open.value, props.categoryId] as const,
  ([isOpen]) => {
    if (isOpen) {
      nameInput.value = category.value?.name ?? '';
    }
  },
  { immediate: true },
);

function getShortcutKey(shortcut: FolderCategoryShortcut): string {
  return shortcut.id;
}

function commitName() {
  const categoryId = props.categoryId;

  if (!categoryId) {
    return;
  }

  const trimmedName = nameInput.value.trim();

  if (!trimmedName) {
    nameInput.value = category.value?.name ?? '';
    return;
  }

  nameInput.value = trimmedName;

  if (trimmedName !== category.value?.name) {
    void updateCategoryDetails(categoryId, { name: trimmedName });
  }
}

function selectIcon(iconId: string) {
  const categoryId = props.categoryId;

  if (!categoryId || iconId === category.value?.icon) {
    return;
  }

  void updateCategoryDetails(categoryId, { icon: iconId });
}

function handleReorder(nextShortcuts: FolderCategoryShortcut[]) {
  const categoryId = props.categoryId;

  if (categoryId) {
    void reorderShortcuts(categoryId, nextShortcuts);
  }
}

function handleMove(shortcutId: string, targetCategoryId: string) {
  const categoryId = props.categoryId;

  if (categoryId) {
    void moveShortcut(categoryId, shortcutId, targetCategoryId);
  }
}

function handleRemove(shortcutId: string) {
  const categoryId = props.categoryId;

  if (categoryId) {
    void removeShortcut(categoryId, shortcutId);
  }
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="folder-category-settings">
      <DialogHeader>
        <DialogTitle>
          {{ isPinnedFolder ? t('navigator.folderCategories.edit') : t('navigator.folderCategories.manageCategory') }}
        </DialogTitle>
      </DialogHeader>
      <template v-if="category">
        <Input
          v-model="nameInput"
          class="folder-category-settings__name"
          :maxlength="FOLDER_CATEGORY_NAME_MAX_LENGTH"
          :placeholder="t('navigator.folderCategories.categoryName')"
          :aria-label="t('navigator.folderCategories.categoryName')"
          @keydown.enter.prevent="commitName"
          @blur="commitName"
        />
        <div class="folder-category-settings__section">
          <div class="folder-category-settings__label">
            {{ t('navigator.folderCategories.icon') }}
          </div>
          <div class="folder-category-settings__icons">
            <button
              v-for="iconId in FOLDER_CATEGORY_ICON_IDS"
              :key="iconId"
              type="button"
              class="folder-category-settings__icon-option"
              :class="{ 'folder-category-settings__icon-option--selected': iconId === selectedIcon }"
              :aria-label="iconId"
              :aria-pressed="iconId === selectedIcon"
              @click="selectIcon(iconId)"
            >
              <FolderCategoryIcon
                :name="iconId"
                :size="16"
              />
            </button>
          </div>
        </div>
        <div
          v-if="!isPinnedFolder"
          class="folder-category-settings__section"
        >
          <div class="folder-category-settings__label">
            {{ t('navigator.folderCategories.shortcuts') }}
          </div>
          <div
            v-if="shortcuts.length === 0"
            class="folder-category-settings__empty"
          >
            {{ t('navigator.folderCategories.empty') }}
          </div>
          <SortableList
            v-else
            :items="shortcuts"
            :get-key="getShortcutKey"
            class="folder-category-settings__shortcuts"
            @set="handleReorder"
          >
            <template #item="{ item }">
              <div class="folder-category-settings__shortcut">
                <GripVerticalIcon
                  :size="14"
                  class="folder-category-settings__shortcut-grip"
                />
                <FolderIcon
                  :size="14"
                  class="folder-category-settings__shortcut-icon"
                />
                <span class="folder-category-settings__shortcut-name">{{ getFolderShortcutLabel(item) }}</span>
                <DropdownMenu>
                  <DropdownMenuTrigger as-child>
                    <button
                      type="button"
                      class="folder-category-settings__shortcut-action"
                      :disabled="otherCategories.length === 0"
                      :aria-label="t('navigator.folderCategories.moveTo')"
                      @pointerdown.stop
                    >
                      <ArrowRightLeftIcon :size="14" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent
                    side="right"
                    align="start"
                    :side-offset="4"
                    class="folder-category-settings__move-menu"
                  >
                    <DropdownMenuLabel>{{ t('navigator.folderCategories.moveTo') }}</DropdownMenuLabel>
                    <DropdownMenuItem
                      v-for="target in otherCategories"
                      :key="target.id"
                      @select="handleMove(item.id, target.id)"
                    >
                      <FolderCategoryIcon
                        :name="target.icon"
                        :size="14"
                        class="folder-category-settings__move-icon"
                      />
                      <span class="folder-category-settings__move-name">{{ target.name }}</span>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
                <button
                  type="button"
                  class="folder-category-settings__shortcut-action"
                  :aria-label="t('navigator.folderCategories.removeShortcut')"
                  @pointerdown.stop
                  @click.stop="handleRemove(item.id)"
                >
                  <XIcon :size="14" />
                </button>
              </div>
            </template>
          </SortableList>
        </div>
      </template>
      <DialogFooter class="folder-category-settings__footer">
        <Button @click="open = false">
          {{ t('common.done') }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>

<style scoped>
.folder-category-settings {
  display: flex;
  width: 460px;
  max-width: calc(100vw - 32px);
  max-height: calc(100vh - 48px);
  box-sizing: border-box;
  flex-direction: column;
  gap: 14px;
  overflow-y: auto;
}

.folder-category-settings__name {
  flex-shrink: 0;
}

.folder-category-settings__section {
  display: flex;
  min-height: 0;
  flex-direction: column;
  gap: 8px;
}

.folder-category-settings__label {
  color: hsl(var(--muted-foreground));
  font-size: 0.75rem;
  font-weight: 600;
  letter-spacing: 0.02em;
}

.folder-category-settings__icons {
  display: grid;
  gap: 4px;
  grid-template-columns: repeat(7, minmax(0, 1fr));
}

.folder-category-settings__icon-option {
  display: inline-flex;
  height: 32px;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  background: transparent;
  color: hsl(var(--foreground) / 75%);
  cursor: pointer;
  transition: background-color var(--motion-quick) var(--motion-ease), color var(--motion-quick) var(--motion-ease);
}

.folder-category-settings__icon-option:hover {
  background-color: hsl(var(--foreground) / 8%);
  color: hsl(var(--foreground));
}

.folder-category-settings__icon-option--selected {
  border-color: hsl(var(--primary) / 60%);
  background-color: hsl(var(--primary) / 15%);
  color: hsl(var(--primary));
}

.folder-category-settings__empty {
  padding: 6px 0;
  color: hsl(var(--muted-foreground));
  font-size: 0.8125rem;
}

.folder-category-settings__shortcuts {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.folder-category-settings__shortcut {
  display: flex;
  align-items: center;
  padding: 4px 6px;
  border-radius: var(--radius-sm);
  background-color: hsl(var(--foreground) / 4%);
  cursor: grab;
  gap: 8px;
  user-select: none;
}

.folder-category-settings__shortcut-grip {
  flex-shrink: 0;
  color: hsl(var(--muted-foreground));
}

.folder-category-settings__shortcut-icon {
  flex-shrink: 0;
  color: hsl(var(--primary));
}

.folder-category-settings__shortcut-name {
  overflow: hidden;
  min-width: 0;
  flex: 1;
  color: hsl(var(--foreground));
  font-size: 0.8125rem;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.folder-category-settings__shortcut-action {
  display: inline-flex;
  width: 24px;
  height: 24px;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: none;
  border-radius: var(--radius-sm);
  background: transparent;
  color: hsl(var(--muted-foreground));
  cursor: pointer;
  transition: background-color var(--motion-quick) var(--motion-ease), color var(--motion-quick) var(--motion-ease);
}

.folder-category-settings__shortcut-action:hover:not(:disabled) {
  background-color: hsl(var(--foreground) / 10%);
  color: hsl(var(--foreground));
}

.folder-category-settings__shortcut-action:disabled {
  cursor: default;
  opacity: 0.4;
}

.folder-category-settings__move-menu {
  max-width: 280px;
}

.folder-category-settings__move-icon {
  flex-shrink: 0;
  color: hsl(var(--primary));
}

.folder-category-settings__move-name {
  overflow: hidden;
  min-width: 0;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.folder-category-settings__footer {
  flex-shrink: 0;
}
</style>
