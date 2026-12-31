// SPDX-License-Identifier: GPL-3.0-or-later
// License: GNU GPLv3 or later. See the license file in the project root for more information.
// Copyright © 2021 - present Aleksey Hoffman. All rights reserved.

import { computed, onMounted, ref } from 'vue';
import { defineStore } from 'pinia';
import { invoke } from '@tauri-apps/api/core';
import { toast } from '@/components/ui/toaster';
import { usePlatformStore } from '@/stores/runtime/platform';
import { useUserSettingsStore } from '@/stores/storage/user-settings';
import { applyLaunchAtStartupPreference } from '@/utils/autostart-sync';

// Both General and Experimental can change the same machine-local preference.
const useStartupState = defineStore('startupPreference', () => {
  const portableEnabled = ref<boolean | null>(null);
  const busy = ref(false);
  return {
    portableEnabled,
    busy,
  };
});

export function useLaunchAtStartup() {
  const userSettingsStore = useUserSettingsStore();
  const platform = usePlatformStore();
  const state = useStartupState();

  const startupSupported = computed(() => !platform.isIsolated && (!platform.isPortable || platform.isWindows));
  const startupDisabled = computed(() => !startupSupported.value || state.busy
    || (platform.isPortable && state.portableEnabled === null));
  const launchAtStartup = computed(() => platform.isPortable
    ? state.portableEnabled === true
    : userSettingsStore.userSettings.launchAtStartup);
  const launchAtStartupHidden = computed(() => userSettingsStore.userSettings.launchAtStartupHidden);

  onMounted(async () => {
    if (!platform.isPortable || !startupSupported.value || state.busy) {
      return;
    }

    state.busy = true;

    try {
      state.portableEnabled = await invoke<boolean>('portable_autostart');
    }
    catch (error) {
      state.portableEnabled = null;
      toast.error(error instanceof Error ? error.message : String(error));
    }
    finally {
      state.busy = false;
    }
  });

  async function setLaunchAtStartup(enabled: boolean) {
    if (startupDisabled.value) {
      return;
    }

    state.busy = true;

    try {
      if (platform.isPortable) {
        state.portableEnabled = await invoke<boolean>('portable_autostart', { enabled });
      }
      else {
        await applyLaunchAtStartupPreference(enabled);
        await userSettingsStore.set('launchAtStartup', enabled);
      }

      if (!enabled && launchAtStartupHidden.value) {
        await userSettingsStore.set('launchAtStartupHidden', false);
      }
    }
    catch (error) {
      toast.error(error instanceof Error ? error.message : String(error));
    }
    finally {
      state.busy = false;
    }
  }

  async function setLaunchAtStartupHidden(enabled: boolean) {
    if (startupDisabled.value || !launchAtStartup.value) {
      return;
    }

    await userSettingsStore.set('launchAtStartupHidden', enabled);
  }

  return {
    startupSupported,
    startupDisabled,
    launchAtStartup,
    launchAtStartupHidden,
    setLaunchAtStartup,
    setLaunchAtStartupHidden,
  };
}
