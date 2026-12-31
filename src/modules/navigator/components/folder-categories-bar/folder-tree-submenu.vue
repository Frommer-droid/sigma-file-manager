<!-- SPDX-License-Identifier: GPL-3.0-or-later
License: GNU GPLv3 or later. See the license file in the project root for more information.
Copyright © 2021 - present Aleksey Hoffman. All rights reserved.
-->

<script setup lang="ts">
import { inject, nextTick, ref } from 'vue';
import { FolderIcon } from '@lucide/vue';
import {
  DropdownMenuPortal,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from '@/components/ui/dropdown-menu';
import { folderCategoryMenuContextKey } from './context';
import FolderContentList from './folder-content-list.vue';

const props = defineProps<{
  path: string;
  name: string;
}>();

const menuContext = inject(folderCategoryMenuContextKey, null);
const hasOpened = ref(false);
const submenuAnchorRef = ref<HTMLElement | null>(null);

function handleOpenChange(open: boolean) {
  if (open) {
    hasOpened.value = true;

    void nextTick(() => {
      const scrollContainer = submenuAnchorRef.value?.closest('.folder-tree-submenu__content');

      if (scrollContainer instanceof HTMLElement) {
        scrollContainer.scrollTop = 0;
      }
    });
  }
}

function handleNavigate() {
  menuContext?.navigate(props.path);
}
</script>

<template>
  <DropdownMenuSub @update:open="handleOpenChange">
    <DropdownMenuSubTrigger class="folder-tree-submenu__trigger">
      <span
        class="folder-tree-submenu__select"
        @click.stop="handleNavigate"
      >
        <FolderIcon
          :size="14"
          class="folder-tree-submenu__icon"
        />
        <span class="folder-tree-submenu__name">{{ name }}</span>
      </span>
    </DropdownMenuSubTrigger>
    <DropdownMenuPortal>
      <DropdownMenuSubContent class="folder-tree-submenu__content">
        <div
          ref="submenuAnchorRef"
          class="folder-tree-submenu__anchor"
        >
          <FolderContentList
            v-if="hasOpened"
            :path="path"
          />
        </div>
      </DropdownMenuSubContent>
    </DropdownMenuPortal>
  </DropdownMenuSub>
</template>

<style scoped>
.folder-tree-submenu__trigger {
  max-width: 340px;
}

.folder-tree-submenu__select {
  display: flex;
  min-width: 0;
  flex: 1;
  align-items: center;
  gap: 8px;
}

.folder-tree-submenu__icon {
  flex-shrink: 0;
  color: hsl(var(--primary));
}

.folder-tree-submenu__name {
  overflow: hidden;
  min-width: 0;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>

<style>
.folder-tree-submenu__content.sigma-ui-dropdown-menu-sub-content {
  overflow: hidden auto;
  max-width: 360px;
  max-height: calc(var(--reka-dropdown-menu-content-available-height, calc(100vh - 16px)) - 8px);
  overscroll-behavior: contain;
}
</style>
