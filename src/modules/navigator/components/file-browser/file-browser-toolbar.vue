<!-- SPDX-License-Identifier: GPL-3.0-or-later
License: GNU GPLv3 or later. See the license file in the project root for more information.
Copyright © 2021 - present Aleksey Hoffman. All rights reserved.
-->

<script setup lang="ts">
import { computed } from 'vue';
import FileBrowserToolbarAddressBar from './file-browser-toolbar-address-bar.vue';
import FileBrowserToolbarNavButtons from './file-browser-toolbar-nav-buttons.vue';
import FileBrowserToolbarActions from './file-browser-toolbar-actions.vue';
import { isRecycleBinVirtualPath } from '@/utils/virtual-path-constants';
import { getContainingArchive } from '@/utils/archive-paths';
import { isFtpPath } from '@/utils/ftp-path';

const props = withDefaults(defineProps<{
  pathInput: string;
  filterQuery: string;
  isFilterOpen: boolean;
  focusFilterInput: boolean;
  canGoBack: boolean;
  canGoForward: boolean;
  canScrollToStart?: boolean;
  canScrollToEnd?: boolean;
  folderPath?: string;
  isSplitView?: boolean;
  showTrailingActions?: boolean;
}>(), {
  canScrollToStart: false,
  canScrollToEnd: false,
  folderPath: '',
  isSplitView: false,
  showTrailingActions: true,
});

const emit = defineEmits<{
  (event: 'update:pathInput', value: string): void;
  (event: 'update:filterQuery', value: string): void;
  (event: 'update:isFilterOpen', value: boolean): void;
  (event: 'goBack'): void;
  (event: 'goForward'): void;
  (event: 'openLocations'): void;
  (event: 'submitPath'): void;
  (event: 'navigateTo', path: string): void;
  (event: 'openFile', path: string): void;
  (event: 'openAddressEditor'): void;
  (event: 'createNewDirectory'): void;
  (event: 'createNewFile'): void;
  (event: 'filterInputFocused'): void;
  (event: 'scrollToStart'): void;
  (event: 'scrollToEnd'): void;
}>();

const canCreateItems = computed(() => (
  !isRecycleBinVirtualPath(props.pathInput)
  && !getContainingArchive(props.pathInput)
  && !isFtpPath(props.pathInput)
));

function handleAddressBarNavigate(path: string) {
  emit('update:pathInput', path);
  emit('navigateTo', path);
}
</script>

<template>
  <div class="file-browser-toolbar">
    <div
      class="file-browser-toolbar__layout"
      :class="{ 'file-browser-toolbar__layout--split-view': isSplitView }"
    >
      <FileBrowserToolbarNavButtons
        :can-go-back="canGoBack"
        :can-go-forward="canGoForward"
        :can-create-items="canCreateItems"
        @go-back="emit('goBack')"
        @go-forward="emit('goForward')"
        @open-locations="emit('openLocations')"
        @create-new-directory="emit('createNewDirectory')"
        @create-new-file="emit('createNewFile')"
      />

      <FileBrowserToolbarAddressBar
        class="file-browser-toolbar__address-bar"
        :current-path="pathInput"
        @navigate="handleAddressBarNavigate"
        @open-file="emit('openFile', $event)"
        @edit="emit('openAddressEditor')"
      />

      <div
        v-if="showTrailingActions"
        class="file-browser-toolbar__actions"
      >
        <FileBrowserToolbarActions
          :path-input="pathInput"
          :filter-query="filterQuery"
          :is-filter-open="isFilterOpen"
          :focus-filter-input="focusFilterInput"
          :can-scroll-to-start="canScrollToStart"
          :can-scroll-to-end="canScrollToEnd"
          :folder-path="folderPath"
          @update:filter-query="emit('update:filterQuery', $event)"
          @update:is-filter-open="emit('update:isFilterOpen', $event)"
          @create-new-directory="emit('createNewDirectory')"
          @create-new-file="emit('createNewFile')"
          @filter-input-focused="emit('filterInputFocused')"
          @scroll-to-start="emit('scrollToStart')"
          @scroll-to-end="emit('scrollToEnd')"
        />
      </div>
    </div>
  </div>
</template>

<style scoped>
.file-browser-toolbar {
  position: relative;
  z-index: 10;
  width: 100%;
  border-bottom: 1px solid hsl(var(--border));
  container-type: inline-size;
}

.file-browser-toolbar__layout {
  display: flex;
  height: 48px;
  align-items: center;
  padding: 8px;
  gap: 12px;
}

.file-browser-toolbar__address-bar {
  min-width: 0;
  flex: 1;
}

.file-browser-toolbar__actions {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 4px;
}

.file-browser-toolbar :deep(.sigma-ui-button--ghost:hover:not(:disabled)) {
  background-color: hsl(var(--primary) / 12%);
  box-shadow: inset 0 0 0 1px hsl(var(--primary) / 40%);
  color: hsl(var(--foreground));
}

@container (width < 300px) {
  .file-browser-toolbar__layout {
    height: auto;
    min-height: 48px;
    flex-wrap: wrap;
    gap: 4px 12px;
  }

  .file-browser-toolbar__address-bar {
    flex-basis: 100%;
    order: 2;
  }

  .file-browser-toolbar__actions {
    margin-inline-start: auto;
  }
}
</style>
