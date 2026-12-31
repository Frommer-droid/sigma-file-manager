<!-- SPDX-License-Identifier: GPL-3.0-or-later
License: GNU GPLv3 or later. See the license file in the project root for more information.
Copyright © 2021 - present Aleksey Hoffman. All rights reserved.
-->

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FOLDER_CATEGORY_NAME_MAX_LENGTH } from '@/modules/navigator/utils/folder-categories';

const open = defineModel<boolean>('open', { required: true });

const emit = defineEmits<{
  submit: [name: string];
}>();

const { t } = useI18n();
const name = ref('');
const inputComponentRef = ref<{ $el?: HTMLElement } | null>(null);

const trimmedName = computed(() => name.value.trim());
const isValid = computed(() => trimmedName.value.length > 0 && trimmedName.value.length <= FOLDER_CATEGORY_NAME_MAX_LENGTH);

watch(open, async (isOpen) => {
  if (!isOpen) {
    return;
  }

  name.value = '';

  await nextTick();
  const inputElement = inputComponentRef.value?.$el;

  inputElement?.focus();

  if (inputElement instanceof HTMLInputElement) {
    inputElement.select();
  }
});

function handleSubmit() {
  if (!isValid.value) {
    return;
  }

  emit('submit', trimmedName.value);
  open.value = false;
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="folder-category-dialog">
      <DialogHeader>
        <DialogTitle>{{ t('navigator.folderCategories.newCategory') }}</DialogTitle>
      </DialogHeader>
      <div class="folder-category-dialog__field">
        <Input
          ref="inputComponentRef"
          v-model="name"
          :maxlength="FOLDER_CATEGORY_NAME_MAX_LENGTH"
          :placeholder="t('navigator.folderCategories.categoryName')"
          :aria-label="t('navigator.folderCategories.categoryName')"
          @keydown.enter.prevent="handleSubmit"
        />
        <Button
          :disabled="!isValid"
          @click="handleSubmit"
        >
          {{ t('common.create') }}
        </Button>
      </div>
    </DialogContent>
  </Dialog>
</template>

<style>
.folder-category-dialog {
  width: 380px;
  max-width: calc(100vw - 32px);
  box-sizing: border-box;
}

.folder-category-dialog__field {
  display: flex;
  align-items: center;
  gap: 8px;
}
</style>
