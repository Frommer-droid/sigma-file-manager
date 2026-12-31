<!-- SPDX-License-Identifier: GPL-3.0-or-later
License: GNU GPLv3 or later. See the license file in the project root for more information.
Copyright © 2021 - present Aleksey Hoffman. All rights reserved.
-->

<script setup lang="ts">
import { computed, type Component } from 'vue';
import { useI18n } from 'vue-i18n';
import {
  ALargeSmallIcon,
  ArrowLeftRightIcon,
  ArrowLeftToLineIcon,
  ArrowRightToLineIcon,
  ArrowUpIcon,
  ClipboardPasteIcon,
  CopyIcon,
  ImagesIcon,
  InfoIcon,
  ListChecksIcon,
  ListIcon,
  PencilIcon,
  RefreshCwIcon,
  RouteIcon,
  ScissorsIcon,
  Table2Icon,
  Trash2Icon,
  XIcon,
  XLineTopIcon,
} from '@lucide/vue';
import { Button } from '@/components/ui/button';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { ContextMenuShortcut } from '@/components/ui/context-menu';
import { useNavigatorFileActionsStore } from '@/stores/runtime/navigator-file-actions';
import { useShortcutsStore } from '@/stores/runtime/shortcuts';
import { useWorkspacesStore } from '@/stores/storage/workspaces';
import { RecentItemsMenu } from '@/modules/tab-bar';
import type { NavigatorViewMode } from '@/types/user-settings';

type ActionBarButton = {
  key: string;
  icon: Component;
  label: string;
  shortcut?: string;
  disabled: boolean;
  run: () => void;
};

type ViewModeButton = {
  view: NavigatorViewMode;
  icon: Component;
  label: string;
};

const props = defineProps<{
  activeView: NavigatorViewMode;
}>();

const emit = defineEmits<{
  (event: 'selectView', view: NavigatorViewMode): void;
  (event: 'openRecent', path: string, isFile: boolean): void;
}>();

const { t } = useI18n();
const fileActions = useNavigatorFileActionsStore();
const shortcutsStore = useShortcutsStore();
const workspacesStore = useWorkspacesStore();

function shortcutLabel(shortcutId: Parameters<typeof shortcutsStore.getShortcutLabel>[0]): string {
  return shortcutsStore.getShortcutLabel(shortcutId);
}

const hasActivePane = computed(() => fileActions.hasActivePane);
const hasSelection = computed(() => fileActions.hasSelection);

const upButton = computed<ActionBarButton>(() => ({
  key: 'up',
  icon: ArrowUpIcon,
  label: t('fileBrowser.goUp'),
  shortcut: shortcutLabel('goUpDirectory'),
  disabled: !hasActivePane.value || !fileActions.canGoUp,
  run: () => fileActions.run('goUp'),
}));

const primaryButtons = computed<ActionBarButton[]>(() => [
  {
    key: 'rename',
    icon: PencilIcon,
    label: t('fileBrowser.actions.rename'),
    shortcut: shortcutLabel('rename'),
    disabled: !hasSelection.value,
    run: () => fileActions.run('rename'),
  },
  {
    key: 'copy',
    icon: CopyIcon,
    label: t('fileBrowser.actions.copy'),
    shortcut: shortcutLabel('copy'),
    disabled: !hasSelection.value,
    run: () => fileActions.run('copy'),
  },
  {
    key: 'cut',
    icon: ScissorsIcon,
    label: t('fileBrowser.actions.cut'),
    shortcut: shortcutLabel('cut'),
    disabled: !hasSelection.value,
    run: () => fileActions.run('cut'),
  },
  {
    key: 'paste',
    icon: ClipboardPasteIcon,
    label: t('fileBrowser.actions.paste'),
    shortcut: shortcutLabel('paste'),
    disabled: !fileActions.canPaste,
    run: () => fileActions.run('paste'),
  },
  {
    key: 'delete',
    icon: Trash2Icon,
    label: t('fileBrowser.actions.delete'),
    shortcut: shortcutLabel('delete'),
    disabled: !hasSelection.value,
    run: () => fileActions.run('remove'),
  },
  {
    key: 'properties',
    icon: InfoIcon,
    label: t('fileBrowser.actions.properties'),
    shortcut: shortcutLabel('properties'),
    disabled: !hasSelection.value,
    run: () => fileActions.run('properties'),
  },
  {
    key: 'refresh',
    icon: RefreshCwIcon,
    label: t('common.refresh'),
    shortcut: shortcutLabel('reloadCurrentDirectory'),
    disabled: !hasActivePane.value || fileActions.isLoading,
    run: () => fileActions.run('refresh'),
  },
]);

const selectionButtons = computed<ActionBarButton[]>(() => [
  {
    key: 'select-all',
    icon: ListChecksIcon,
    label: t('fileBrowser.selection.selectAll'),
    shortcut: shortcutLabel('selectAll'),
    disabled: !hasActivePane.value,
    run: () => fileActions.run('selectAll'),
  },
  {
    key: 'invert-selection',
    icon: ArrowLeftRightIcon,
    label: t('fileBrowser.selection.invert'),
    disabled: !hasActivePane.value,
    run: () => fileActions.run('invertSelection'),
  },
  {
    key: 'clear-selection',
    icon: XIcon,
    label: t('fileBrowser.selection.clear'),
    disabled: !hasSelection.value,
    run: () => fileActions.run('clearSelection'),
  },
]);

const viewButtons = computed<ViewModeButton[]>(() => [
  {
    view: 'thumbnails',
    icon: ImagesIcon,
    label: t('navigator.viewModes.thumbnails'),
  },
  {
    view: 'list',
    icon: ListIcon,
    label: t('navigator.viewModes.list'),
  },
  {
    view: 'table',
    icon: Table2Icon,
    label: t('navigator.viewModes.table'),
  },
]);

const tabActionButtons = computed<ActionBarButton[]>(() => {
  const tabGroups = workspacesStore.currentWorkspace?.tabGroups ?? [];
  const tabGroupCount = tabGroups.length;
  const activeTabGroupIndex = workspacesStore.currentWorkspace?.currentTabGroupIndex ?? 0;

  return [
    {
      key: 'close-other-tabs',
      icon: XLineTopIcon,
      label: t('tabs.closeOtherTabs'),
      disabled: tabGroupCount <= 1,
      run: () => workspacesStore.closeOtherTabGroups(),
    },
    {
      key: 'close-tabs-left',
      icon: ArrowLeftToLineIcon,
      label: t('tabs.closeTabsToLeft'),
      disabled: activeTabGroupIndex <= 0,
      run: () => workspacesStore.closeTabGroupsToLeft(),
    },
    {
      key: 'close-tabs-right',
      icon: ArrowRightToLineIcon,
      label: t('tabs.closeTabsToRight'),
      disabled: tabGroupCount === 0 || activeTabGroupIndex >= tabGroupCount - 1,
      run: () => workspacesStore.closeTabGroupsToRight(),
    },
  ];
});

const clipboardButtons = computed<ActionBarButton[]>(() => [
  {
    key: 'copy-path',
    icon: RouteIcon,
    label: t('addressBar.copyPathToClipboard'),
    disabled: !hasSelection.value,
    run: () => fileActions.run('copyPath'),
  },
  {
    key: 'copy-name',
    icon: ALargeSmallIcon,
    label: t('addressBar.copyNameToClipboard'),
    disabled: !hasSelection.value,
    run: () => fileActions.run('copyName'),
  },
]);
</script>

<template>
  <div
    class="navigator-actions-bar"
    role="toolbar"
  >
    <div class="navigator-actions-bar__content">
      <div class="navigator-actions-bar__group">
        <Tooltip>
          <TooltipTrigger as-child>
            <Button
              variant="ghost"
              size="icon"
              class="navigator-actions-bar__button"
              :aria-label="upButton.label"
              :data-action="upButton.key"
              :disabled="upButton.disabled"
              @click="upButton.run()"
            >
              <component
                :is="upButton.icon"
                :size="16"
                class="navigator-actions-bar__icon"
              />
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            <div class="navigator-actions-bar__tooltip-row">
              <span>{{ upButton.label }}</span>
              <ContextMenuShortcut v-if="upButton.shortcut">
                {{ upButton.shortcut }}
              </ContextMenuShortcut>
            </div>
          </TooltipContent>
        </Tooltip>
      </div>

      <span class="navigator-actions-bar__separator" />

      <div class="navigator-actions-bar__group">
        <Tooltip
          v-for="button in primaryButtons"
          :key="button.key"
        >
          <TooltipTrigger as-child>
            <Button
              variant="ghost"
              size="icon"
              class="navigator-actions-bar__button"
              :aria-label="button.label"
              :data-action="button.key"
              :disabled="button.disabled"
              @click="button.run()"
            >
              <component
                :is="button.icon"
                :size="16"
                class="navigator-actions-bar__icon"
              />
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            <div class="navigator-actions-bar__tooltip-row">
              <span>{{ button.label }}</span>
              <ContextMenuShortcut v-if="button.shortcut">
                {{ button.shortcut }}
              </ContextMenuShortcut>
            </div>
          </TooltipContent>
        </Tooltip>
      </div>

      <span class="navigator-actions-bar__separator" />

      <div class="navigator-actions-bar__group">
        <Tooltip
          v-for="button in selectionButtons"
          :key="button.key"
        >
          <TooltipTrigger as-child>
            <Button
              variant="ghost"
              size="icon"
              class="navigator-actions-bar__button"
              :aria-label="button.label"
              :data-action="button.key"
              :disabled="button.disabled"
              @click="button.run()"
            >
              <component
                :is="button.icon"
                :size="16"
                class="navigator-actions-bar__icon"
              />
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            <div class="navigator-actions-bar__tooltip-row">
              <span>{{ button.label }}</span>
              <ContextMenuShortcut v-if="button.shortcut">
                {{ button.shortcut }}
              </ContextMenuShortcut>
            </div>
          </TooltipContent>
        </Tooltip>
      </div>

      <span class="navigator-actions-bar__separator" />

      <div class="navigator-actions-bar__group">
        <Tooltip
          v-for="button in viewButtons"
          :key="button.view"
        >
          <TooltipTrigger as-child>
            <Button
              variant="ghost"
              size="icon"
              class="navigator-actions-bar__button"
              :class="{ 'navigator-actions-bar__button--active': props.activeView === button.view }"
              :aria-label="button.label"
              :aria-pressed="props.activeView === button.view"
              :data-view="button.view"
              :disabled="!hasActivePane"
              @click="emit('selectView', button.view)"
            >
              <component
                :is="button.icon"
                :size="16"
                class="navigator-actions-bar__icon"
              />
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            {{ button.label }}
          </TooltipContent>
        </Tooltip>
      </div>

      <span class="navigator-actions-bar__separator" />

      <div class="navigator-actions-bar__file-browser-actions">
        <slot name="file-browser-actions" />
      </div>

      <span class="navigator-actions-bar__separator" />

      <div class="navigator-actions-bar__group">
        <Tooltip
          v-for="button in tabActionButtons"
          :key="button.key"
        >
          <TooltipTrigger as-child>
            <Button
              variant="ghost"
              size="icon"
              class="navigator-actions-bar__button"
              :aria-label="button.label"
              :data-action="button.key"
              :disabled="button.disabled"
              @click="button.run()"
            >
              <component
                :is="button.icon"
                :size="16"
                class="navigator-actions-bar__icon"
              />
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            {{ button.label }}
          </TooltipContent>
        </Tooltip>
      </div>

      <span class="navigator-actions-bar__separator" />

      <div class="navigator-actions-bar__group">
        <Tooltip
          v-for="button in clipboardButtons"
          :key="button.key"
        >
          <TooltipTrigger as-child>
            <Button
              variant="ghost"
              size="icon"
              class="navigator-actions-bar__button"
              :aria-label="button.label"
              :data-action="button.key"
              :disabled="button.disabled"
              @click="button.run()"
            >
              <component
                :is="button.icon"
                :size="16"
                class="navigator-actions-bar__icon"
              />
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            {{ button.label }}
          </TooltipContent>
        </Tooltip>
      </div>

      <span class="navigator-actions-bar__separator" />

      <div class="navigator-actions-bar__group navigator-actions-bar__recent">
        <RecentItemsMenu
          kind="file"
          @open="emit('openRecent', $event, true)"
        />
        <RecentItemsMenu
          kind="folder"
          @open="emit('openRecent', $event, false)"
        />
      </div>
    </div>
  </div>
</template>

<style scoped>
.navigator-actions-bar {
  display: flex;
  width: 100%;
  min-height: 34px;
  box-sizing: border-box;
  flex-shrink: 0;
  align-items: center;
  border-bottom: 1px solid hsl(var(--border));
  background-color: hsl(var(--background-2) / 55%);
  overflow-x: auto;
  scrollbar-width: none;
}

.navigator-actions-bar::-webkit-scrollbar {
  display: none;
}

.navigator-actions-bar__content {
  display: flex;
  min-width: max-content;
  flex-shrink: 0;
  align-items: center;
  padding: 2px 8px;
  gap: 2px;
  margin-inline: auto;
}

.navigator-actions-bar__group,
.navigator-actions-bar__file-browser-actions {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 2px;
}

.navigator-actions-bar__file-browser-actions {
  gap: 4px;
}

.navigator-actions-bar__button {
  width: 28px;
  height: 28px;
  color: hsl(var(--muted-foreground));
  transition:
    background-color var(--motion-quick) var(--motion-ease),
    box-shadow var(--motion-quick) var(--motion-ease),
    color var(--motion-quick) var(--motion-ease);
}

.navigator-actions-bar :deep(.sigma-ui-button--ghost:hover:not(:disabled)) {
  background-color: hsl(var(--primary) / 12%);
  box-shadow: inset 0 0 0 1px hsl(var(--primary) / 40%);
  color: hsl(var(--foreground));
}

.navigator-actions-bar__button--active,
.navigator-actions-bar__button--active:hover:not(:disabled) {
  background-color: hsl(var(--primary) / 16%);
  box-shadow: inset 0 0 0 1px hsl(var(--primary) / 50%);
  color: hsl(var(--primary));
}

.navigator-actions-bar__button--active .navigator-actions-bar__icon {
  stroke: hsl(var(--primary));
}

.navigator-actions-bar__icon {
  flex-shrink: 0;
  stroke: hsl(var(--muted-foreground));
}

.navigator-actions-bar__separator {
  width: 1px;
  height: 18px;
  flex-shrink: 0;
  border-radius: 999px;
  margin: 0 5px;
  background-color: hsl(var(--border));
}

.navigator-actions-bar__tooltip-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
</style>
