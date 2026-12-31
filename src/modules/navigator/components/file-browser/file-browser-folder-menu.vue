<!-- SPDX-License-Identifier: GPL-3.0-or-later
License: GNU GPLv3 or later. See the license file in the project root for more information.
Copyright © 2021 - present Aleksey Hoffman. All rights reserved.
-->

<script setup lang="ts">
import { provide, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import { ChevronRightIcon } from '@lucide/vue';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import FolderContentList from '@/modules/navigator/components/folder-categories-bar/folder-content-list.vue';
import { folderCategoryMenuContextKey } from '@/modules/navigator/components/folder-categories-bar/context';
import { openNavigatorPathInNewTab } from '@/utils/open-navigator-directory';
import { openPathDefault } from '@/utils/open-path-default';
import { useUserStatsStore } from '@/stores/storage/user-stats';

const props = defineProps<{
  path: string;
}>();

const { t } = useI18n();
const router = useRouter();
const stats = useUserStatsStore();
const isOpen = ref(false);

function handleNavigate(path: string) {
  isOpen.value = false;
  openNavigatorPathInNewTab(router, path);
}

function handleOpenFile(path: string) {
  isOpen.value = false;
  void openPathDefault(path).then(() => stats.recordOpenedFiles([path])).catch((error: unknown) => {
    console.error('Failed to open file from folder menu:', error);
  });
}

provide(folderCategoryMenuContextKey, {
  navigate: handleNavigate,
  openFile: handleOpenFile,
});
</script>

<template>
  <div class="file-browser-folder-menu">
    <DropdownMenu v-model:open="isOpen">
      <DropdownMenuTrigger as-child>
        <Button
          variant="ghost"
          size="icon"
          class="file-browser-folder-menu__button"
          :aria-label="t('fileBrowser.folderMenu.open')"
          @mousedown.stop
          @mouseup.stop
          @click.stop
          @dblclick.stop
          @keydown.stop
        >
          <ChevronRightIcon :size="14" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side="right"
        align="start"
        :side-offset="8"
        class="file-browser-folder-menu__content"
      >
        <FolderContentList :path="props.path" />
      </DropdownMenuContent>
    </DropdownMenu>
  </div>
</template>

<style scoped>
.file-browser-folder-menu {
  position: absolute;
  z-index: 2;
  top: 50%;
  right: 0;
  opacity: 0;
  pointer-events: none;
  transform: translateY(-50%);
  transition: opacity var(--motion-quick) var(--motion-ease);
}

.file-browser-folder-menu__button {
  width: 24px;
  min-width: 24px;
  height: 24px;
  padding: 0;
  border-radius: var(--radius-sm);
  color: hsl(var(--foreground));
}

.file-browser-folder-menu__button:hover,
.file-browser-folder-menu__button[data-state="open"] {
  background-color: transparent;
  box-shadow: none;
  color: hsl(var(--foreground));
}

.file-browser-folder-menu__button:focus-visible {
  outline: 2px solid hsl(var(--ring) / 50%);
  outline-offset: var(--ring-outline-offset);
}
</style>

<style>
.file-browser-folder-menu__content.sigma-ui-dropdown-menu-content {
  overflow: hidden auto;
  min-width: 220px;
  max-width: 340px;
  max-height: calc(var(--reka-dropdown-menu-content-available-height, calc(100vh - 16px)) - 8px);
  overscroll-behavior: contain;
}
</style>
