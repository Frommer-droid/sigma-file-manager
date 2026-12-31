<!-- SPDX-License-Identifier: GPL-3.0-or-later
License: GNU GPLv3 or later. See the license file in the project root for more information.
Copyright © 2021 - present Aleksey Hoffman. All rights reserved.
-->

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useUserStatsStore } from '@/stores/storage/user-stats';
import FolderCategoryIcon from '@/modules/navigator/components/folder-categories-bar/folder-category-icon.vue';
import {
  DEFAULT_FOLDER_CATEGORY_ICON,
  FOLDER_CATEGORY_ICON_IDS,
  FOLDER_CATEGORY_NAME_MAX_LENGTH,
  normalizeFolderCategoryIcon,
} from '@/modules/navigator/utils/folder-categories';

const props = defineProps<{
  path: string | null;
}>();

const open = defineModel<boolean>('open', { required: true });

const { t } = useI18n();
const userStatsStore = useUserStatsStore();
const nameInput = ref('');

const favorite = computed(() => (
  userStatsStore.favorites.find(item => item.path === props.path) ?? null
));
const selectedIcon = computed(() => normalizeFolderCategoryIcon(favorite.value?.icon));

watch(
  () => [open.value, props.path] as const,
  ([isOpen]) => {
    if (isOpen) {
      nameInput.value = favorite.value?.name ?? '';
    }
  },
  { immediate: true },
);

function commitName() {
  const currentFavorite = favorite.value;

  if (!currentFavorite) {
    return;
  }

  const trimmedName = nameInput.value.trim().slice(0, FOLDER_CATEGORY_NAME_MAX_LENGTH);

  nameInput.value = trimmedName;

  if (trimmedName === (currentFavorite.name ?? '')) {
    return;
  }

  void userStatsStore.setFavoriteDetails(currentFavorite.path, { name: trimmedName });
}

function selectIcon(iconId: string) {
  const currentFavorite = favorite.value;

  if (!currentFavorite) {
    return;
  }

  const nextIcon = iconId === DEFAULT_FOLDER_CATEGORY_ICON
    ? null
    : normalizeFolderCategoryIcon(iconId);

  if ((currentFavorite.icon ?? null) === nextIcon) {
    return;
  }

  void userStatsStore.setFavoriteDetails(currentFavorite.path, { icon: nextIcon });
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="favorite-settings-dialog">
      <DialogHeader>
        <DialogTitle>{{ t('navigator.folderCategories.edit') }}</DialogTitle>
      </DialogHeader>
      <template v-if="favorite">
        <Input
          v-model="nameInput"
          class="favorite-settings-dialog__name"
          :maxlength="FOLDER_CATEGORY_NAME_MAX_LENGTH"
          :placeholder="t('fileProperties.name')"
          :aria-label="t('fileProperties.name')"
          @keydown.enter.prevent="commitName"
          @blur="commitName"
        />
        <div class="favorite-settings-dialog__section">
          <div class="favorite-settings-dialog__label">
            {{ t('navigator.folderCategories.icon') }}
          </div>
          <div class="favorite-settings-dialog__icons">
            <button
              v-for="iconId in FOLDER_CATEGORY_ICON_IDS"
              :key="iconId"
              type="button"
              class="favorite-settings-dialog__icon-option"
              :class="{ 'favorite-settings-dialog__icon-option--selected': iconId === selectedIcon }"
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
      </template>
      <DialogFooter class="favorite-settings-dialog__footer">
        <Button @click="open = false">
          {{ t('common.done') }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>

<style scoped>
.favorite-settings-dialog {
  display: flex;
  width: 460px;
  max-width: calc(100vw - 32px);
  max-height: calc(100vh - 48px);
  box-sizing: border-box;
  flex-direction: column;
  gap: 14px;
  overflow-y: auto;
}

.favorite-settings-dialog__name {
  flex-shrink: 0;
}

.favorite-settings-dialog__section {
  display: flex;
  min-height: 0;
  flex-direction: column;
  gap: 8px;
}

.favorite-settings-dialog__label {
  color: hsl(var(--muted-foreground));
  font-size: 0.75rem;
  font-weight: 600;
  letter-spacing: 0.02em;
}

.favorite-settings-dialog__icons {
  display: grid;
  gap: 4px;
  grid-template-columns: repeat(7, minmax(0, 1fr));
}

.favorite-settings-dialog__icon-option {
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

.favorite-settings-dialog__icon-option:hover {
  background-color: hsl(var(--foreground) / 8%);
  color: hsl(var(--foreground));
}

.favorite-settings-dialog__icon-option--selected {
  border-color: hsl(var(--primary) / 60%);
  background-color: hsl(var(--primary) / 15%);
  color: hsl(var(--primary));
}

.favorite-settings-dialog__footer {
  flex-shrink: 0;
}
</style>
