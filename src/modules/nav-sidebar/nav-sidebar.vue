<!-- SPDX-License-Identifier: GPL-3.0-or-later
License: GNU GPLv3 or later. See the license file in the project root for more information.
Copyright © 2021 - present Aleksey Hoffman. All rights reserved.
-->

<script setup lang="ts">
import { computed, onMounted } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import {
  HardDriveIcon,
  NetworkIcon,
  ServerIcon,
  Trash2Icon,
  TrashIcon,
  UsbIcon,
} from '@lucide/vue';
import { useRecycleBinStore } from '@/stores/runtime/recycle-bin';
import { useShortcutsStore } from '@/stores/runtime/shortcuts';
import { useWorkspacesStore } from '@/stores/storage/workspaces';
import { openNavigatorPath, openNavigatorPathInNewTab, openRecycleBin } from '@/utils/open-navigator-directory';
import { isRecycleBinVirtualPath, RECYCLE_BIN_VIRTUAL_PATH } from '@/utils/virtual-path-constants';
import { useDrives } from '@/modules/home/composables';
import { DriveCard } from '@/modules/home/components';
import type { DriveInfo, NetworkLocation } from '@/types/drive-info';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { Button } from '@/components/ui/button';
import { RecycleBinNavMenu } from '@/modules/recycle-bin';
import { ShelfNavItem } from '@/modules/shelf';
import NavSidebarButton from './components/nav-sidebar-button.vue';
import { useTextDirection } from '@/composables/use-text-direction';

const router = useRouter();
const recycleBinStore = useRecycleBinStore();
const shortcutsStore = useShortcutsStore();
const workspacesStore = useWorkspacesStore();
const { t } = useI18n();
const { drives, networkLocations } = useDrives();
const { inlineEndSide } = useTextDirection();

const sidebarLocalDrives = computed(() => drives.value.filter(drive => (
  drive.drive_type !== 'WSL' && drive.drive_type !== 'Network'
)));
const sidebarNetworkDrives = computed(() => drives.value.filter(drive => drive.drive_type === 'Network'));

const isRecycleBinActive = computed(() =>
  router.currentRoute.value.name === 'navigator'
  && isRecycleBinVirtualPath(workspacesStore.currentTab?.path ?? ''));

onMounted(recycleBinStore.trackIsEmpty);

function openDrive(path: string) {
  openNavigatorPath(router, path);
}

function handlePathMouseDown(event: MouseEvent, path: string) {
  if (event.button !== 1) {
    return;
  }

  event.preventDefault();
  event.stopPropagation();
  openNavigatorPathInNewTab(router, path);
}

function getDriveIcon(drive: {
  drive_type: string;
  is_removable: boolean;
}) {
  if (drive.drive_type === 'Network') {
    return NetworkIcon;
  }

  return drive.is_removable ? UsbIcon : HardDriveIcon;
}

function getDriveLabel(drive: DriveInfo): string {
  const mountPoint = drive.mount_point?.trim() ?? '';
  const driveLetter = /^([A-Za-z]):/.exec(mountPoint);

  if (driveLetter) {
    return `${driveLetter[1].toUpperCase()}:`;
  }

  const nameDriveLetter = /\(([A-Za-z]:)\)\s*$/.exec(drive.name ?? '');

  if (nameDriveLetter) {
    return nameDriveLetter[1].toUpperCase();
  }

  const lastSegment = mountPoint
    .replace(/[\\/]+$/, '')
    .split(/[\\/]/)
    .filter(Boolean)
    .pop();

  return lastSegment || drive.name || '?';
}

function getNetworkLocationLabel(location: NetworkLocation): string {
  if (location.protocol?.trim().toLowerCase() === 'ftp') {
    return location.protocol.trim().toUpperCase();
  }

  return location.name || location.protocol?.trim().toUpperCase() || '?';
}
</script>

<template>
  <div
    class="nav-sidebar"
    data-e2e-root="nav-sidebar"
  >
    <ShelfNavItem />

    <div class="nav-sidebar-top-divider" />

    <div class="nav-sidebar-drives">
      <Tooltip
        v-for="drive in sidebarLocalDrives"
        :key="drive.path"
      >
        <TooltipTrigger as-child>
          <Button
            class="nav-sidebar-drive"
            size="icon"
            :aria-label="drive.name"
            @click="openDrive(drive.path)"
            @mousedown="handlePathMouseDown($event, drive.path)"
          >
            <component
              :is="getDriveIcon(drive)"
              :size="16"
              class="nav-sidebar-drive-icon"
            />
            <span class="nav-sidebar-drive-label">
              {{ getDriveLabel(drive) }}
            </span>
          </Button>
        </TooltipTrigger>
        <TooltipContent
          :side="inlineEndSide"
          :side-offset="12"
          :collision-padding="6"
          class="nav-sidebar-drive-tooltip"
        >
          <DriveCard :drive="drive" />
        </TooltipContent>
      </Tooltip>

      <Tooltip
        v-for="location in networkLocations"
        :key="`network-location:${location.path}`"
      >
        <TooltipTrigger as-child>
          <Button
            class="nav-sidebar-drive nav-sidebar-drive--network-location"
            size="icon"
            :aria-label="location.name"
            @click="openDrive(location.path)"
            @mousedown="handlePathMouseDown($event, location.path)"
          >
            <ServerIcon
              :size="16"
              class="nav-sidebar-drive-icon"
            />
            <span class="nav-sidebar-drive-label">
              {{ getNetworkLocationLabel(location) }}
            </span>
          </Button>
        </TooltipTrigger>
        <TooltipContent
          :side="inlineEndSide"
          :side-offset="12"
          :collision-padding="6"
          class="nav-sidebar-drive-tooltip"
        >
          <div class="nav-sidebar-network-location-tooltip">
            <span class="nav-sidebar-network-location-tooltip__name">
              {{ location.name }}
            </span>
            <span class="nav-sidebar-network-location-tooltip__path">
              {{ location.path }}
            </span>
          </div>
        </TooltipContent>
      </Tooltip>

      <Tooltip
        v-for="drive in sidebarNetworkDrives"
        :key="drive.path"
      >
        <TooltipTrigger as-child>
          <Button
            class="nav-sidebar-drive nav-sidebar-drive--network"
            size="icon"
            :aria-label="drive.name"
            @click="openDrive(drive.path)"
            @mousedown="handlePathMouseDown($event, drive.path)"
          >
            <component
              :is="getDriveIcon(drive)"
              :size="16"
              class="nav-sidebar-drive-icon"
            />
            <span class="nav-sidebar-drive-label">
              {{ getDriveLabel(drive) }}
            </span>
          </Button>
        </TooltipTrigger>
        <TooltipContent
          :side="inlineEndSide"
          :side-offset="12"
          :collision-padding="6"
          class="nav-sidebar-drive-tooltip"
        >
          <DriveCard :drive="drive" />
        </TooltipContent>
      </Tooltip>
    </div>

    <div class="nav-sidebar-items nav-sidebar-items--bottom">
      <RecycleBinNavMenu>
        <NavSidebarButton
          :icon="recycleBinStore.isEmpty ? TrashIcon : Trash2Icon"
          :title="t('recycleBin.title')"
          :shortcut="shortcutsStore.getShortcutLabel('openRecycleBin')"
          :is-active="isRecycleBinActive"
          @click="openRecycleBin(router)"
          @mousedown="handlePathMouseDown($event, RECYCLE_BIN_VIRTUAL_PATH)"
        />
      </RecycleBinNavMenu>
    </div>
  </div>
</template>

<style scoped>
.nav-sidebar {
  z-index: 10;
  display: flex;
  width: var(--nav-sidebar-width);
  height: 100%;
  flex-direction: column;
  border-radius: var(--radius-sm);
  background-color: hsl(var(--background-2));
}

.nav-sidebar-items {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 2px;
  gap: 12px;
}

.nav-sidebar-items--bottom {
  padding-bottom: 12px;
  margin-top: auto;
}

.nav-sidebar-top-divider {
  width: 20px;
  height: 1px;
  flex-shrink: 0;
  border-radius: 999px;
  margin: 2px auto 4px;
  background-color: hsl(var(--foreground) / 24%);
}

.nav-sidebar-drives {
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
  align-items: center;
  padding: 2px;
  gap: 4px;
}

.nav-sidebar-drive {
  display: flex;
  width: 32px;
  height: 34px;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  border-radius: var(--radius-sm);
  background-color: transparent;
  cursor: pointer;
  gap: 2px;
  transition: background-color var(--motion-quick) var(--motion-ease), box-shadow var(--motion-quick) var(--motion-ease);
}

.nav-sidebar-drive:hover {
  background-color: hsl(var(--primary) / 12%);
  box-shadow: inset 0 0 0 1px hsl(var(--primary) / 40%);
}

.nav-sidebar-drive-icon {
  color: hsl(var(--muted-foreground));
  stroke: hsl(var(--muted-foreground));
}

.nav-sidebar-drive:hover .nav-sidebar-drive-icon {
  color: hsl(var(--foreground));
  stroke: hsl(var(--foreground));
}

.nav-sidebar-drive-label {
  overflow: hidden;
  max-width: 100%;
  color: hsl(var(--muted-foreground));
  font-size: 9px;
  font-weight: 600;
  line-height: 1;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.nav-sidebar-drive:hover .nav-sidebar-drive-label {
  color: hsl(var(--foreground));
}

</style>

<style>
.nav-sidebar-item {
  display: flex;
  width: 28px;
  height: 28px;
  align-items: center;
  justify-content: center;
  border-radius: var(--radius-sm);
  background-color: transparent;
  cursor: pointer;
  transition: background-color var(--motion-quick) var(--motion-ease), box-shadow var(--motion-quick) var(--motion-ease);
}

.nav-sidebar-item:hover {
  background-color: hsl(var(--primary) / 12%);
  box-shadow: inset 0 0 0 1px hsl(var(--primary) / 40%);
}

.nav-sidebar-item:disabled {
  cursor: default;
  opacity: 0.35;
}

.nav-sidebar-item:disabled:hover {
  background-color: transparent;
}

.nav-sidebar-item[is-active="true"] {
  background-color: hsl(var(--foreground) / 5%);
}

.nav-sidebar-item-icon {
  stroke: hsl(var(--icon));
}

.nav-sidebar-item[is-active="true"] .nav-sidebar-item-icon {
  stroke: hsl(var(--primary));
}

.sigma-ui-tooltip-content.nav-sidebar__quick-access-tooltip {
  overflow: visible;
  padding: 0;
  border: 1px solid hsl(var(--border) / 50%);
  margin-top: 0;
}

.nav-sidebar__quick-access-title {
  padding: 8px 10px;
  border-bottom: 1px solid hsl(var(--border) / 50%);
}

.nav-sidebar-drive-tooltip {
  padding: 0;
  border: none;
  background: transparent;
}

.nav-sidebar__tooltip-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.nav-sidebar-drive-tooltip .drive-card {
  min-width: 260px;
}

.nav-sidebar-network-location-tooltip {
  display: flex;
  overflow: hidden;
  max-width: 280px;
  flex-direction: column;
  padding: 10px 12px;
  border: 1px solid hsl(var(--border));
  border-radius: var(--radius);
  background-color: hsl(var(--popover));
  box-shadow: var(--shadow-md);
  gap: 2px;
}

.nav-sidebar-network-location-tooltip__name {
  color: hsl(var(--foreground));
  font-size: 13px;
  font-weight: 500;
  line-height: 1.3;
}

.nav-sidebar-network-location-tooltip__path {
  overflow: hidden;
  color: hsl(var(--muted-foreground));
  font-size: 11px;
  line-height: 1.3;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
