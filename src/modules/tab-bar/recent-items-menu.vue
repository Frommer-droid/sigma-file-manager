<!-- SPDX-License-Identifier: GPL-3.0-or-later
License: GNU GPLv3 or later. See the license file in the project root for more information.
-->

<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import {
  FileClockIcon, FileIcon, FolderClockIcon, FolderIcon, PinIcon, PinOffIcon,
} from '@lucide/vue';
import { Button } from '@/components/ui/button';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from '@/components/ui/context-menu';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useUserStatsStore } from '@/stores/storage/user-stats';
import { getParentPath, getPathDisplayName, getPathDisplayValue } from '@/utils/normalize-path';

const props = defineProps<{ kind: 'file' | 'folder' }>();
const emit = defineEmits<{ open: [path: string] }>();
const { t } = useI18n();
const stats = useUserStatsStore();
const isOpen = ref(false);
const files = computed(() => props.kind === 'file');
const label = computed(() => files.value ? t('tabs.recentFiles') : t('tabs.recentFolders'));
const groups = computed(() => {
  const paths = files.value ? stats.recentFiles : stats.recentFolders;
  const items = paths.map(path => ({
    path,
    name: getPathDisplayName(path),
    parent: getPathDisplayValue(getParentPath(path) ?? ''),
    pinned: stats.isRecentPinned(path),
  }));

  return [true, false].map(pinned => ({
    pinned,
    items: items.filter(item => item.pinned === pinned),
  })).filter(group => group.items.length);
});

function openItem(path: string) {
  isOpen.value = false;
  emit('open', path);
}
</script>

<template>
  <DropdownMenu v-model:open="isOpen">
    <DropdownMenuTrigger as-child>
      <Button
        variant="ghost"
        size="icon"
        class="recent-items__trigger"
        :aria-label="label"
      >
        <component
          :is="files ? FileClockIcon : FolderClockIcon"
          :size="16"
        />
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent
      align="end"
      class="recent-items__menu"
      :aria-label="label"
    >
      <DropdownMenuLabel>{{ label }}</DropdownMenuLabel>
      <DropdownMenuSeparator />
      <DropdownMenuItem
        v-if="!groups.length"
        disabled
      >
        {{ t('dashboard.emptyHistory') }}
      </DropdownMenuItem>
      <DropdownMenuGroup
        v-for="group in groups"
        :key="String(group.pinned)"
        :data-pinned="group.pinned || undefined"
      >
        <ContextMenu
          v-for="item in group.items"
          :key="item.path"
        >
          <ContextMenuTrigger>
            <DropdownMenuItem
              :title="item.path"
              :text-value="item.name"
              @select="openItem(item.path)"
            >
              <component
                :is="files ? FileIcon : FolderIcon"
                :size="16"
                class="recent-items__icon"
              />
              <span class="recent-items__details">
                <bdi>{{ item.name }}</bdi>
                <span
                  v-if="item.parent"
                  class="recent-items__parent"
                  dir="ltr"
                >{{ item.parent }}</span>
              </span>
            </DropdownMenuItem>
          </ContextMenuTrigger>
          <ContextMenuContent>
            <ContextMenuItem @select="stats.setRecentPinned(item.path, !item.pinned)">
              <component
                :is="item.pinned ? PinOffIcon : PinIcon"
                :size="16"
              />
              {{ item.pinned ? t('fileBrowser.actions.unpin') : t('fileBrowser.actions.pinToTop') }}
            </ContextMenuItem>
          </ContextMenuContent>
        </ContextMenu>
      </DropdownMenuGroup>
    </DropdownMenuContent>
  </DropdownMenu>
</template>

<style scoped>
.recent-items__trigger {
  color: hsl(var(--muted-foreground));
}

.recent-items__trigger[data-state="open"] {
  background: hsl(var(--primary) / 12%);
  color: hsl(var(--foreground));
}

.recent-items__menu {
  width: min(23rem, calc(100vw - 1rem));
  max-height: min(70vh, var(--reka-dropdown-menu-content-available-height, 70vh));
  overflow-y: auto;
}

.recent-items__icon {
  flex-shrink: 0;
  color: hsl(var(--primary));
}

.recent-items__details {
  display: grid;
  min-width: 0;
}

.recent-items__details > * {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.recent-items__parent {
  color: hsl(var(--muted-foreground));
  font-size: 0.75rem;
  line-height: 1.4;
}
</style>
