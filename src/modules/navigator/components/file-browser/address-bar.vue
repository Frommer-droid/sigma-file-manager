<!-- SPDX-License-Identifier: GPL-3.0-or-later
License: GNU GPLv3 or later. See the license file in the project root for more information.
Copyright © 2021 - present Aleksey Hoffman. All rights reserved.
-->

<script setup lang="ts">
import {
  ref,
  computed,
  watch,
  nextTick,
  onMounted,
  onUnmounted,
} from 'vue';
import { useI18n } from 'vue-i18n';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from '@/components/ui/dropdown-menu';
import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
} from '@/components/ui/tooltip';
import { ContextMenuShortcut } from '@/components/ui/context-menu';
import {
  CopyIcon,
  ClipboardPasteIcon,
  FolderIcon,
  FolderRootIcon,
  ChevronRightIcon,
} from '@lucide/vue';
import { DirEntryInteractive } from '@/components/dir-entry-interactive';
import { registerDropContainer, unregisterDropContainer } from '@/composables/use-drop-target-registry';
import { useShortcutsStore } from '@/stores/runtime/shortcuts';
import { usePlatformStore } from '@/stores/runtime/platform';
import { copyTextWithToast } from '@/utils/copy-text-with-toast';
import { getPathDisplayName } from '@/utils/normalize-path';
import {
  buildLocationsDirectoryFromDrives,
  resolveDirectoryContents,
} from '@/utils/virtual-locations';
import { useDrives } from '@/modules/home/composables/use-drives';
import { useOpenCopiedPath } from './composables/use-open-copied-path';
import { buildAddressBarParts } from './address-bar-parts';

const props = defineProps<{
  currentPath: string;
}>();

const emit = defineEmits<{
  navigate: [path: string];
  openFile: [path: string];
  edit: [];
}>();

const { t } = useI18n();
const shortcutsStore = useShortcutsStore();
const platformStore = usePlatformStore();
const { drives } = useDrives();
const locationsDirectoryPaths = computed(() => {
  return buildLocationsDirectoryFromDrives(drives.value).entries.map(entry => entry.path);
});
const { openCopiedPath } = useOpenCopiedPath({
  openDirectory: path => emit('navigate', path),
  openFile: path => emit('openFile', path),
});
const openCopiedPathShortcutLabel = computed(() => shortcutsStore.getShortcutLabel('openCopiedPath'));

const addressBarRef = ref<HTMLElement | null>(null);
const breadcrumbsContainerRef = ref<HTMLElement | null>(null);
const separatorDropdowns = ref<{ [key: number]: string[] }>({});
const openSeparatorIndex = ref<number | null>(null);

const addressParts = computed(() => buildAddressBarParts(
  props.currentPath,
  platformStore.currentPlatform,
  t('drives.locationsTitle'),
  t('recycleBin.title'),
));

watch(() => props.currentPath, () => {
  nextTick(() => {
    scrollBreadcrumbsToEnd();
  });
});

function scrollBreadcrumbsToEnd() {
  if (breadcrumbsContainerRef.value) {
    breadcrumbsContainerRef.value.scrollLeft = breadcrumbsContainerRef.value.scrollWidth;
  }
}

async function loadSeparatorDirectories(index: number) {
  const part = addressParts.value[index];
  if (!part) return;

  if (part.useLocationsDropdown) {
    return;
  }

  try {
    const result = await resolveDirectoryContents(part.path);
    const directories = result.entries
      .filter(entry => entry.is_dir)
      .map(entry => ({
        path: entry.path,
        name: entry.name,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
    separatorDropdowns.value[index] = directories.map(d => d.path);
  }
  catch {
    separatorDropdowns.value[index] = [];
  }
}

function handleSeparatorNavigate(path: string) {
  emit('navigate', path);
}

function handleBreadcrumbsWheel(event: WheelEvent) {
  if (breadcrumbsContainerRef.value) {
    event.preventDefault();
    breadcrumbsContainerRef.value.scrollLeft += event.deltaY;
  }
}

function navigateToPart(path: string) {
  emit('navigate', path);
}

function openEditor() {
  emit('edit');
}

async function copyPathToClipboard() {
  await copyTextWithToast(props.currentPath, t('lanShare.addressCopied'));
}

let dropContainerId: number | null = null;

onMounted(() => {
  nextTick(() => {
    scrollBreadcrumbsToEnd();
  });

  dropContainerId = registerDropContainer({
    componentRef: addressBarRef,
    entriesContainerRef: addressBarRef,
    disableBackgroundDrop: true,
  });
});

onUnmounted(() => {
  if (dropContainerId !== null) {
    unregisterDropContainer(dropContainerId);
  }
});
</script>

<template>
  <div
    ref="addressBarRef"
    class="address-bar"
  >
    <div
      ref="breadcrumbsContainerRef"
      class="address-bar__breadcrumbs"
      data-e2e-root="address-bar-breadcrumbs"
      :data-e2e-current-path="props.currentPath ?? ''"
      @wheel="handleBreadcrumbsWheel"
      @click="openEditor"
    >
      <div class="address-bar__breadcrumbs-inner">
        <template
          v-for="(part, index) in addressParts"
          :key="index"
        >
          <DirEntryInteractive
            :path="part.path"
            :is-file="false"
            :disable-drop-target="part.disableDropTarget"
            :is-current-directory-context="part.isLast"
          >
            <button
              class="address-bar__part"
              :class="{ 'address-bar__part--last': part.isLast }"
              :aria-label="part.displayRootIcon ? t('drives.locationsTitle') : part.name"
              @click.stop="!part.isLast && navigateToPart(part.path)"
            >
              <FolderRootIcon
                v-if="part.displayRootIcon"
                :size="14"
                class="address-bar__part-icon"
              />
              <bdi v-else>{{ part.name }}</bdi>
            </button>
          </DirEntryInteractive>
          <DropdownMenu
            v-if="!part.isLast"
            @update:open="(open: boolean) => {
              if (open) {
                loadSeparatorDirectories(index);
                openSeparatorIndex = index;
              } else {
                openSeparatorIndex = null;
              }
            }"
          >
            <DropdownMenuTrigger as-child>
              <button
                class="address-bar__separator"
                @click.stop
              >
                <ChevronRightIcon
                  :size="12"
                  :class="{ 'address-bar__separator-icon--open': openSeparatorIndex === index }"
                />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              :side="'bottom'"
              :align="'start'"
              class="address-bar__separator-menu"
            >
              <ScrollArea
                as-child
                class="address-bar__separator-menu-scroll"
              >
                <DropdownMenuItem
                  v-for="dirPath in part.useLocationsDropdown ? locationsDirectoryPaths : separatorDropdowns[index]"
                  :key="dirPath"
                  @select="handleSeparatorNavigate(dirPath)"
                >
                  <FolderIcon
                    :size="14"
                    class="address-bar__separator-menu-icon"
                  />
                  <span class="address-bar__separator-menu-path"><bdi>{{ getPathDisplayName(dirPath) || dirPath }}</bdi></span>
                </DropdownMenuItem>
              </ScrollArea>
            </DropdownMenuContent>
          </DropdownMenu>
        </template>
      </div>
    </div>
    <Tooltip>
      <TooltipTrigger as-child>
        <Button
          variant="ghost"
          size="icon"
          class="address-bar__action-button"
          :aria-label="t('addressBar.copyPathToClipboard')"
          @click="copyPathToClipboard"
        >
          <CopyIcon :size="14" />
        </Button>
      </TooltipTrigger>
      <TooltipContent>
        <div class="address-bar__tooltip-row">
          {{ t('addressBar.copyPathToClipboard') }}
          <ContextMenuShortcut>{{ shortcutsStore.getShortcutLabel('copyCurrentDirectoryPath') }}</ContextMenuShortcut>
        </div>
      </TooltipContent>
    </Tooltip>
    <Tooltip>
      <TooltipTrigger as-child>
        <Button
          variant="ghost"
          size="icon"
          class="address-bar__action-button"
          :aria-label="t('addressBar.openCopiedPath')"
          @click="openCopiedPath"
        >
          <ClipboardPasteIcon :size="14" />
        </Button>
      </TooltipTrigger>
      <TooltipContent>
        <div class="address-bar__tooltip-row">
          {{ t('addressBar.openCopiedPath') }}
          <ContextMenuShortcut>{{ openCopiedPathShortcutLabel }}</ContextMenuShortcut>
        </div>
      </TooltipContent>
    </Tooltip>
  </div>
</template>

<style scoped>
.address-bar {
  position: relative;
  display: flex;
  overflow: hidden;
  min-width: 0;
  height: 36px;
  flex: 1;
  align-items: center;
  padding: 0 2px;
  border: 1px solid hsl(var(--border) / 50%);
  border-radius: var(--radius-md);
  background-color: hsl(var(--background) / 50%);
  gap: 2px;
  transition: background-color var(--motion-quick) var(--motion-ease), border-color var(--motion-quick) var(--motion-ease);
}

.address-bar:hover {
  border-color: hsl(var(--border));
  background-color: hsl(var(--muted) / 50%);
}

.address-bar__action-button {
  width: 28px;
  height: 28px;
  flex-shrink: 0;
}

.address-bar__tooltip-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.address-bar__breadcrumbs {
  display: flex;
  min-width: 0;
  height: 100%;
  flex: 1;
  align-items: center;
  padding: 0 2px;
  cursor: text;
  overflow-x: auto;
  scrollbar-width: none;
}

.address-bar__breadcrumbs::-webkit-scrollbar {
  display: none;
}

.address-bar__breadcrumbs-inner {
  display: flex;
  min-width: max-content;
  align-items: center;
  padding-inline-end: 8px;
}

.address-bar__part {
  display: inline-flex;
  min-height: 26px;
  align-items: center;
  justify-content: center;
  padding: 4px 6px;
  border: none;
  border-radius: var(--radius-sm);
  background: transparent;
  color: hsl(var(--foreground));
  cursor: pointer;
  font-size: 13px;
  line-height: 18px;
  transition: background-color var(--motion-quick) var(--motion-ease), box-shadow var(--motion-quick) var(--motion-ease), color var(--motion-quick) var(--motion-ease);
  white-space: nowrap;
}

.address-bar__part:focus-visible {
  outline: 2px solid hsl(var(--ring) / 50%);
  outline-offset: var(--ring-outline-offset);
}

.address-bar__part:hover:not(:disabled) {
  background-color: hsl(var(--primary) / 12%);
  box-shadow: inset 0 0 0 1px hsl(var(--primary) / 40%);
  color: hsl(var(--foreground));
}

.address-bar__part--last {
  color: hsl(var(--muted-foreground));
}

.address-bar__part-icon {
  flex-shrink: 0;
}

.address-bar__separator {
  padding: 4px 6px;
  border: none;
  border-radius: var(--radius-sm);
  background: transparent;
  color: hsl(var(--muted-foreground) / 60%);
  cursor: pointer;
  font-size: 13px;
  transition: background-color var(--motion-quick) var(--motion-ease), color var(--motion-quick) var(--motion-ease);
}

.address-bar__separator:hover {
  background-color: hsl(var(--primary) / 12%);
  box-shadow: inset 0 0 0 1px hsl(var(--primary) / 40%);
  color: hsl(var(--foreground));
}

.address-bar__separator:focus-visible {
  outline: 2px solid hsl(var(--ring) / 50%);
  outline-offset: var(--ring-outline-offset);
}

.address-bar__separator-icon--open {
  transform: rotate(90deg);
}

.address-bar__separator svg {
  transition: transform var(--motion-quick) var(--motion-ease);
}
</style>

<style>
.address-bar__separator-menu.sigma-ui-dropdown-menu-content {
  min-width: 180px;
  max-width: 300px;
  padding: 0;
}

.address-bar__separator-menu-scroll {
  max-height: calc(var(--reka-dropdown-menu-content-available-height, 100vh) - 8px);
  padding: 4px 0;
}

.address-bar__separator-menu .sigma-ui-dropdown-menu-item {
  padding: 6px 12px;
  font-size: 12px;
  gap: 8px;
}

.address-bar__separator-menu-path {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.address-bar__separator-menu-icon {
  flex-shrink: 0;
  color: hsl(var(--primary));
}

.address-bar .dir-entry-interactive[data-drag-over] > .address-bar__part {
  background-color: var(--drop-target-background);
  outline: var(--drop-target-outline);
  outline-offset: var(--drop-target-outline-offset);
}
</style>
