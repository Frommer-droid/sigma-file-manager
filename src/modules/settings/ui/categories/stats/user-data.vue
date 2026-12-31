<!-- SPDX-License-Identifier: GPL-3.0-or-later
License: GNU GPLv3 or later. See the license file in the project root for more information.
Copyright © 2021 - present Aleksey Hoffman. All rights reserved.
-->

<script setup lang="ts">
import { ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import { invoke } from '@tauri-apps/api/core';
import {
  confirm as confirmDialog,
  open as openDialog,
  save as saveDialog,
} from '@tauri-apps/plugin-dialog';
import {
  DatabaseIcon,
  DownloadIcon,
  FolderOpenIcon,
  UploadIcon,
} from '@lucide/vue';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/toaster';
import { SettingsItem } from '@/modules/settings';
import { useUserPathsStore } from '@/stores/storage/user-paths';
import { useUserSettingsStore } from '@/stores/storage/user-settings';
import { useWorkspacesStore } from '@/stores/storage/workspaces';
import { openNavigatorPath } from '@/utils/open-navigator-directory';

const { t } = useI18n();
const router = useRouter();
const userPathsStore = useUserPathsStore();
const userSettingsStore = useUserSettingsStore();
const workspacesStore = useWorkspacesStore();
const isBusy = ref(false);

function navigateToUserDataDirectory() {
  const userDataDir = userPathsStore.customPaths.appUserDataDir;

  if (userDataDir) {
    openNavigatorPath(router, userDataDir);
  }
}

function exportFileName(): string {
  return `sigma-file-manager-settings-${new Date().toISOString().slice(0, 10)}.zip`;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

async function flushPendingSettings() {
  await userSettingsStore.flushPendingChanges();
  await workspacesStore.saveWorkspaces();
}

async function exportUserData() {
  if (isBusy.value) {
    return;
  }

  const destination = await saveDialog({
    title: t('settings.stats.exportDialogTitle'),
    defaultPath: exportFileName(),
    filters: [{
      name: t('settings.stats.archiveFilter'),
      extensions: ['zip'],
    }],
  });

  if (!destination) {
    return;
  }

  const destinationPath = destination.toLowerCase().endsWith('.zip')
    ? destination
    : `${destination}.zip`;

  isBusy.value = true;

  try {
    await flushPendingSettings();
    await invoke('export_user_data', { destinationPath });
    toast.success(t('settings.stats.exportSuccess'), { description: destinationPath });
  }
  catch (error) {
    toast.error(t('settings.stats.exportFailed'), { description: errorMessage(error) });
  }
  finally {
    isBusy.value = false;
  }
}

async function importUserData() {
  if (isBusy.value) {
    return;
  }

  const archive = await openDialog({
    title: t('settings.stats.importDialogTitle'),
    multiple: false,
    directory: false,
    filters: [{
      name: t('settings.stats.archiveFilter'),
      extensions: ['zip'],
    }],
  });

  if (!archive || Array.isArray(archive)) {
    return;
  }

  const confirmed = await confirmDialog(t('settings.stats.importConfirmMessage'), {
    title: t('settings.stats.importConfirmTitle'),
    kind: 'warning',
    okLabel: t('settings.stats.importConfirmAction'),
    cancelLabel: t('common.cancel'),
  });

  if (!confirmed) {
    return;
  }

  isBusy.value = true;

  try {
    await invoke('import_user_data', { archivePath: archive });
  }
  catch (error) {
    isBusy.value = false;
    toast.error(t('settings.stats.importFailed'), { description: errorMessage(error) });
  }
}
</script>

<template>
  <SettingsItem
    :title="t('settings.stats.title')"
    :description="t('settings.stats.description')"
    :icon="DatabaseIcon"
  >
    <div class="user-data__actions">
      <Button
        variant="outline"
        :disabled="isBusy"
        @click="navigateToUserDataDirectory"
      >
        <FolderOpenIcon class="user-data__button-icon" />
        {{ t('settings.stats.openDataDirectory') }}
      </Button>
      <Button
        variant="outline"
        data-action="export-settings"
        :disabled="isBusy"
        @click="exportUserData"
      >
        <DownloadIcon class="user-data__button-icon" />
        {{ t('settings.stats.exportSettings') }}
      </Button>
      <Button
        variant="outline"
        data-action="import-settings"
        :disabled="isBusy"
        @click="importUserData"
      >
        <UploadIcon class="user-data__button-icon" />
        {{ t('settings.stats.importSettings') }}
      </Button>
    </div>
  </SettingsItem>
</template>

<style scoped>
.user-data__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.user-data__button-icon {
  width: 16px;
  height: 16px;
}
</style>
