<!-- SPDX-License-Identifier: GPL-3.0-or-later
License: GNU GPLv3 or later. See the license file in the project root for more information.
Copyright © 2021 - present Aleksey Hoffman. All rights reserved.
-->

<script setup lang="ts">
import { computed } from 'vue';
import { getContainingArchive } from '@/utils/archive-paths';
import { isRecycleBinVirtualPath } from '@/utils/virtual-path-constants';
import { isFtpPath } from '@/utils/ftp-path';
import FileBrowserToolbarEmptyBinButton from './file-browser-toolbar-empty-bin-button.vue';
import FileBrowserToolbarExtractButton from './file-browser-toolbar-extract-button.vue';
import FileBrowserToolbarCreateButton from './file-browser-toolbar-create-button.vue';
import FileBrowserToolbarFilter from './file-browser-toolbar-filter.vue';
import FileBrowserPaneOptionsMenu from './file-browser-pane-options-menu.vue';
import FileBrowserToolbarScrollButtons from './file-browser-toolbar-scroll-buttons.vue';

const props = withDefaults(defineProps<{
  pathInput: string;
  filterQuery: string;
  isFilterOpen: boolean;
  focusFilterInput: boolean;
  canScrollToStart?: boolean;
  canScrollToEnd?: boolean;
  folderPath?: string;
}>(), {
  canScrollToStart: false,
  canScrollToEnd: false,
  folderPath: '',
});

const emit = defineEmits<{
  (event: 'update:filterQuery', value: string): void;
  (event: 'update:isFilterOpen', value: boolean): void;
  (event: 'createNewDirectory'): void;
  (event: 'createNewFile'): void;
  (event: 'filterInputFocused'): void;
  (event: 'scrollToStart'): void;
  (event: 'scrollToEnd'): void;
}>();

const archivePath = computed(() => getContainingArchive(props.pathInput));
</script>

<template>
  <div class="file-browser-toolbar-actions">
    <FileBrowserToolbarEmptyBinButton v-if="isRecycleBinVirtualPath(pathInput)" />
    <FileBrowserToolbarExtractButton
      v-else-if="archivePath"
      :archive-path="archivePath"
    />
    <FileBrowserToolbarCreateButton
      v-else-if="!isFtpPath(pathInput)"
      @create-new-directory="emit('createNewDirectory')"
      @create-new-file="emit('createNewFile')"
    />
    <FileBrowserToolbarFilter
      :filter-query="filterQuery"
      :is-filter-open="isFilterOpen"
      :focus-input="focusFilterInput"
      @update:filter-query="emit('update:filterQuery', $event)"
      @update:is-filter-open="emit('update:isFilterOpen', $event)"
      @filter-input-focused="emit('filterInputFocused')"
    />
    <FileBrowserPaneOptionsMenu :path="folderPath" />
    <FileBrowserToolbarScrollButtons
      :can-scroll-to-start="canScrollToStart"
      :can-scroll-to-end="canScrollToEnd"
      @scroll-to-start="emit('scrollToStart')"
      @scroll-to-end="emit('scrollToEnd')"
    />
  </div>
</template>

<style scoped>
.file-browser-toolbar-actions {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 4px;
}
</style>
