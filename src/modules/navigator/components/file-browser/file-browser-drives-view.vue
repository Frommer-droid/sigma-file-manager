<!-- SPDX-License-Identifier: GPL-3.0-or-later
License: GNU GPLv3 or later. See the license file in the project root for more information.
Copyright © 2021 - present Aleksey Hoffman. All rights reserved.
-->

<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { HardDriveIcon, NetworkIcon } from '@lucide/vue';
import type { DirEntry } from '@/types/dir-entry';
import { usePlatformStore } from '@/stores/runtime/platform';
import { normalizePathForComparison } from '@/utils/file-operation-paths';
import { useFileBrowserContext } from './composables/use-file-browser-context';
import FileBrowserEntryIcon from './file-browser-entry-icon.vue';
import { getFileBrowserDriveDetails } from './utils/file-browser-drive-details';

const ctx = useFileBrowserContext();
const platformStore = usePlatformStore();
const { t } = useI18n();

const drives = computed(() => ctx.entries.value.map((entry) => {
  const details = getFileBrowserDriveDetails(
    entry,
    (key, params) => params ? t(key, params) : t(key),
  );

  return {
    entry,
    details,
  };
}));

function isNetworkEntry(entry: DirEntry): boolean {
  const metadata = entry.drive_metadata;

  return Boolean(metadata?.network_protocol) || metadata?.drive_type === 'Network';
}

const sections = computed(() => [
  {
    key: 'drives',
    title: t('drives.title'),
    icon: HardDriveIcon,
    items: drives.value.filter(item => !isNetworkEntry(item.entry)),
  },
  {
    key: 'network',
    title: t('drives.networkLocationsTitle'),
    icon: NetworkIcon,
    items: drives.value.filter(item => isNetworkEntry(item.entry)),
  },
].filter(section => section.items.length > 0));

function isEntrySelected(entry: DirEntry): boolean {
  return ctx.isEntrySelected(entry);
}

function isEntryActivating(entry: DirEntry): boolean {
  return ctx.activatingEntryPath.value === normalizePathForComparison(entry.path);
}

function handleIconClick(entry: DirEntry, event: MouseEvent) {
  ctx.toggleEntrySelection(entry, event.shiftKey);
}

function handleEntryKeydown(event: KeyboardEvent, entry: DirEntry): void {
  if (event.code === 'Space') {
    event.preventDefault();
    return;
  }

  if (event.key === 'Enter' && event.altKey && platformStore.isWindows) {
    event.preventDefault();
    event.stopPropagation();

    const entriesForProperties = ctx.selectedEntries.value.length > 0
      ? [...ctx.selectedEntries.value]
      : [entry];

    void ctx.openProperties(entriesForProperties);
  }
}
</script>

<template>
  <div class="file-browser-drives-view">
    <template
      v-for="section in sections"
      :key="section.key"
    >
      <div class="file-browser-drives-view__section-header">
        <component
          :is="section.icon"
          :size="15"
          class="file-browser-drives-view__section-icon"
        />
        <span class="file-browser-drives-view__section-title">{{ section.title }}</span>
        <span class="file-browser-drives-view__section-count">{{ section.items.length }}</span>
      </div>

      <div
        class="file-browser-drives-view__list"
        role="listbox"
        aria-multiselectable="true"
        :aria-label="section.title"
      >
        <div
          v-for="item in section.items"
          :key="item.entry.path"
          class="file-browser-drives-view__entry"
          role="option"
          :aria-selected="isEntrySelected(item.entry)"
          :tabindex="ctx.tabStopPath.value === item.entry.path ? 0 : -1"
          :data-entry-path="item.entry.path"
          :data-selected="isEntrySelected(item.entry) || undefined"
          :data-activating="isEntryActivating(item.entry) || undefined"
          :data-drop-target="(item.entry.is_dir && !item.entry.trash_metadata) || undefined"
          @mousedown="ctx.onEntryMouseDown(item.entry, $event)"
          @mouseup="ctx.onEntryMouseUp(item.entry, $event)"
          @focus="ctx.handleEntryFocus(item.entry, $event)"
          @contextmenu="ctx.handleEntryContextMenu(item.entry)"
          @keydown="handleEntryKeydown($event, item.entry)"
        >
          <button
            type="button"
            class="file-browser-drives-view__icon-button"
            :aria-pressed="isEntrySelected(item.entry)"
            :aria-label="t('fileBrowser.toggleSelection', { name: item.entry.name })"
            tabindex="-1"
            @mousedown.stop
            @mouseup.stop
            @click.stop="handleIconClick(item.entry, $event)"
            @dblclick.stop
            @keydown.stop
          >
            <FileBrowserEntryIcon
              :entry="item.entry"
              :size="30"
              class="file-browser-drives-view__icon"
            />
          </button>

          <div class="file-browser-drives-view__main">
            <span class="file-browser-drives-view__name">
              <bdi>{{ item.entry.name }}</bdi>
            </span>

            <div
              v-if="item.details.hasSpaceData"
              class="file-browser-drives-view__meter"
              role="progressbar"
              :aria-valuemin="0"
              :aria-valuemax="100"
              :aria-valuenow="Math.round(item.details.percentUsed)"
              :aria-label="`${item.entry.name}: ${Math.round(item.details.percentUsed)}%`"
            >
              <div
                class="file-browser-drives-view__meter-fill"
                :class="{ 'file-browser-drives-view__meter-fill--low': item.details.isLowSpace }"
                :style="{ width: `${item.details.percentUsed}%` }"
              />
            </div>
          </div>

          <div
            v-if="item.entry.drive_metadata || item.details.spaceInfo"
            class="file-browser-drives-view__meta"
          >
            <span
              v-if="item.details.fileSystem"
              class="file-browser-drives-view__file-system"
            >{{ item.details.fileSystem }}</span>
            <span class="file-browser-drives-view__space">{{ item.details.spaceInfo }}</span>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
.file-browser-drives-view {
  display: flex;
  width: 100%;
  box-sizing: border-box;
  flex-direction: column;
  padding: 8px 16px 24px;
  animation: sigma-ui-fade-in var(--motion-standard) var(--motion-ease);
  container-type: inline-size;
  gap: 10px;
}

.file-browser-drives-view__section-header {
  display: flex;
  align-items: center;
  padding: 2px 2px 0;
  color: hsl(var(--muted-foreground));
  gap: 8px;
}

.file-browser-drives-view__section-icon {
  flex-shrink: 0;
}

.file-browser-drives-view__section-title {
  color: hsl(var(--foreground));
  font-size: 13px;
  font-weight: 600;
}

.file-browser-drives-view__section-count {
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}

.file-browser-drives-view__list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.file-browser-drives-view__entry {
  position: relative;
  display: grid;
  min-height: 72px;
  align-items: center;
  padding: 12px 16px;
  border: 1px solid hsl(var(--border) / 65%);
  border-radius: var(--radius);
  background-color: hsl(var(--card) / 55%);
  color: hsl(var(--foreground));
  column-gap: 14px;
  cursor: pointer;
  grid-template-columns: auto minmax(0, 1fr) auto;
  outline: none;
  transition:
    border-color var(--motion-quick) var(--motion-ease),
    background-color var(--motion-quick) var(--motion-ease),
    box-shadow var(--motion-quick) var(--motion-ease);
  user-select: none;
}

.file-browser-drives-view__entry:hover {
  border-color: hsl(var(--primary) / 35%);
  background-color: hsl(var(--muted) / 70%);
}

.file-browser-drives-view__entry:focus-visible {
  border-color: hsl(var(--ring) / 70%);
  box-shadow: 0 0 0 2px hsl(var(--ring) / 20%);
}

.file-browser-drives-view__entry[data-selected] {
  border-color: hsl(var(--primary) / 55%);
  background-color: hsl(var(--primary) / 12%);
  box-shadow: inset 0 0 0 1px hsl(var(--primary) / 35%);
}

.file-browser-drives-view__entry[data-activating] {
  animation: file-browser-drive-activate 160ms ease-out;
}

.file-browser-drives-view__entry[data-drag-over] {
  border-color: transparent;
  background-color: var(--drop-target-background);
  outline: var(--drop-target-outline);
  outline-offset: var(--drop-target-outline-offset);
}

@keyframes file-browser-drive-activate {
  0% {
    background-color: hsl(var(--primary) / 0%);
    box-shadow: inset 0 0 0 1px hsl(var(--primary) / 0%);
  }

  40% {
    background-color: hsl(var(--primary) / 24%);
    box-shadow: inset 0 0 0 1px hsl(var(--primary) / 55%);
  }

  100% {
    background-color: hsl(var(--primary) / 0%);
    box-shadow: inset 0 0 0 1px hsl(var(--primary) / 0%);
  }
}

.file-browser-drives-view__icon-button {
  display: flex;
  width: 44px;
  height: 44px;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: none;
  border-radius: var(--radius-sm);
  background-color: transparent;
  cursor: pointer;
  transition: background-color var(--motion-quick) var(--motion-ease);
}

.file-browser-drives-view__icon-button:hover {
  background-color: hsl(var(--muted) / 85%);
}

.file-browser-drives-view__icon-button:focus-visible {
  outline: 2px solid hsl(var(--ring) / 50%);
  outline-offset: var(--ring-outline-offset);
}

.file-browser-drives-view__icon {
  flex-shrink: 0;
  color: hsl(var(--primary));
}

.file-browser-drives-view__main {
  display: flex;
  overflow: hidden;
  min-width: 0;
  flex-direction: column;
  gap: 9px;
}

.file-browser-drives-view__name {
  overflow: hidden;
  color: hsl(var(--foreground));
  font-size: 13.5px;
  font-weight: 600;
  line-height: 1.3;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.file-browser-drives-view__meter {
  position: relative;
  overflow: hidden;
  width: 100%;
  height: 8px;
  border-radius: 999px;
  background-color: hsl(var(--foreground) / 8%);
  box-shadow: inset 0 0 0 1px hsl(var(--border) / 55%);
}

.file-browser-drives-view__meter-fill {
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(90deg, hsl(var(--primary)), hsl(var(--primary) / 78%));
  box-shadow: 0 0 12px hsl(var(--primary) / 22%);
  transition: width var(--motion-layout) var(--motion-ease);
}

.file-browser-drives-view__meter-fill--low {
  background: linear-gradient(90deg, hsl(var(--destructive)), hsl(var(--destructive) / 78%));
  box-shadow: 0 0 12px hsl(var(--destructive) / 22%);
}

.file-browser-drives-view__meta {
  display: flex;
  min-width: 176px;
  flex-direction: column;
  align-items: flex-start;
  color: hsl(var(--muted-foreground));
  gap: 4px;
  justify-self: end;
  line-height: 1.35;
  white-space: nowrap;
}

.file-browser-drives-view__file-system {
  color: hsl(var(--muted-foreground));
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.file-browser-drives-view__space {
  overflow: hidden;
  max-width: 320px;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  text-overflow: ellipsis;
}

@container (max-width: 560px) {
  .file-browser-drives-view__entry {
    min-height: 0;
    grid-template-columns: auto minmax(0, 1fr);
  }

  .file-browser-drives-view__meta {
    min-width: 0;
    flex-direction: row;
    align-items: center;
    gap: 10px;
    grid-column: 2;
    justify-self: start;
    white-space: normal;
  }
}
</style>
