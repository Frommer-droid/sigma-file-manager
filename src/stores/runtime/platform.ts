// SPDX-License-Identifier: GPL-3.0-or-later
// License: GNU GPLv3 or later. See the license file in the project root for more information.
// Copyright © 2021 - present Aleksey Hoffman. All rights reserved.

import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import type { Platform } from '@tauri-apps/plugin-os';
import { invokeWithStartupPrefetch } from '@/utils/startup-prefetch';
import { initPlatformInfo as initSharedPlatformInfo } from '@/utils/platform-info';
import { getAppDirs } from '@/utils/app-dirs';

export function canUseDefaultFileManager(
  platform: Platform | null,
  defaultFileManagerAvailable: boolean,
): boolean {
  return platform === 'windows' && defaultFileManagerAvailable;
}

export const usePlatformStore = defineStore('platform', () => {
  const currentPlatform = ref<Platform | null>(null);
  const isMicrosoftStoreInstallation = ref(false);
  const supportsDefaultFileManager = ref(false);
  const isPortable = ref(false);
  const isIsolated = ref(false);
  const webviewCompositingDisabled = ref(false);

  const isWindows = computed(() => currentPlatform.value === 'windows');
  const isMacOS = computed(() => currentPlatform.value === 'macos');
  const isLinux = computed(() => currentPlatform.value === 'linux');
  const isUnix = computed(() => isMacOS.value || isLinux.value);

  async function init() {
    const [
      platformInfo,
      microsoftStoreInstallation,
      appDirs,
      compositingDisabled,
      defaultFileManagerAvailable,
    ] = await Promise.all([
      initSharedPlatformInfo(),
      invokeWithStartupPrefetch<boolean>('is_microsoft_store_installation').catch(() => false),
      getAppDirs().catch(() => null),
      invokeWithStartupPrefetch<boolean>('webview_compositing_disabled').catch(() => false),
      invokeWithStartupPrefetch<boolean>('default_file_manager_available').catch(() => false),
    ]);

    currentPlatform.value = platformInfo.os;
    isMicrosoftStoreInstallation.value = microsoftStoreInstallation;
    isPortable.value = Boolean(appDirs?.portableRoot);
    isIsolated.value = Boolean(appDirs?.isolatedRoot);
    webviewCompositingDisabled.value = compositingDisabled;
    supportsDefaultFileManager.value = canUseDefaultFileManager(
      currentPlatform.value,
      defaultFileManagerAvailable,
    );
  }

  return {
    currentPlatform,
    isMicrosoftStoreInstallation,
    isWindows,
    isMacOS,
    isLinux,
    isUnix,
    supportsDefaultFileManager,
    isPortable,
    isIsolated,
    webviewCompositingDisabled,
    init,
  };
});
