// SPDX-License-Identifier: GPL-3.0-or-later
// License: GNU GPLv3 or later. See the license file in the project root for more information.
// Copyright © 2021 - present Aleksey Hoffman. All rights reserved.

import { watch } from 'vue';
import { invoke } from '@tauri-apps/api/core';
import { i18n } from '@/localization';

export async function syncTrayMenuLocale(): Promise<void> {
  try {
    await invoke('update_tray_locale', {
      labels: {
        openWindow: i18n.global.t('tray.openWindow'),
        openWindowWithShortcut: i18n.global.t('tray.openWindowWithShortcut'),
        reloadWindow: i18n.global.t('window.reloadWindow'),
        quit: i18n.global.t('tray.quit'),
      },
    });
  }
  catch (error) {
    console.error('Failed to sync tray menu locale:', error);
  }
}

export function useTrayLocaleSync(): void {
  watch(
    () => i18n.global.locale.value,
    () => {
      void syncTrayMenuLocale();
    },
    { immediate: true },
  );
}
