// SPDX-License-Identifier: GPL-3.0-or-later
// License: GNU GPLv3 or later. See the license file in the project root for more information.
// Copyright © 2021 - present Aleksey Hoffman. All rights reserved.

import {
  beforeEach, describe, expect, it, vi,
} from 'vitest';

const mocks = vi.hoisted(() => ({
  invokeMock: vi.fn(),
  locale: null as unknown,
}));

vi.mock('@tauri-apps/api/core', () => ({
  invoke: (...args: unknown[]) => mocks.invokeMock(...args),
}));

vi.mock('@/localization', async () => {
  const { ref: createRef } = await import('vue');
  const locale = createRef('en');
  mocks.locale = locale;
  const messages: Record<string, Record<string, string>> = {
    en: {
      'tray.openWindow': 'Open window',
      'tray.openWindowWithShortcut': 'Open window (%shortcut%)',
      'window.reloadWindow': 'Reload window',
      'tray.quit': 'Quit',
    },
    ru: {
      'tray.openWindow': 'Открыть окно',
      'tray.openWindowWithShortcut': 'Открыть окно (%shortcut%)',
      'window.reloadWindow': 'Перезагрузить окно',
      'tray.quit': 'Выход',
    },
  };

  return {
    i18n: {
      global: {
        locale,
        t: (key: string) => messages[locale.value]?.[key] ?? key,
      },
    },
  };
});

import {
  syncTrayMenuLocale,
  useTrayLocaleSync,
} from '@/composables/use-tray-locale-sync';

function setLocale(locale: string): void {
  (mocks.locale as { value: string }).value = locale;
}

describe('tray menu locale sync', () => {
  beforeEach(() => {
    mocks.invokeMock.mockReset().mockResolvedValue(undefined);
    setLocale('en');
  });

  it('sends localized tray labels to the backend', async () => {
    setLocale('ru');

    await syncTrayMenuLocale();

    expect(mocks.invokeMock).toHaveBeenCalledWith('update_tray_locale', {
      labels: {
        openWindow: 'Открыть окно',
        openWindowWithShortcut: 'Открыть окно (%shortcut%)',
        reloadWindow: 'Перезагрузить окно',
        quit: 'Выход',
      },
    });
  });

  it('syncs labels when the active locale changes', async () => {
    useTrayLocaleSync();
    await Promise.resolve();

    expect(mocks.invokeMock).toHaveBeenCalledWith('update_tray_locale', {
      labels: {
        openWindow: 'Open window',
        openWindowWithShortcut: 'Open window (%shortcut%)',
        reloadWindow: 'Reload window',
        quit: 'Quit',
      },
    });

    mocks.invokeMock.mockClear();
    setLocale('ru');
    await Promise.resolve();
    await Promise.resolve();

    expect(mocks.invokeMock).toHaveBeenCalledWith('update_tray_locale', {
      labels: {
        openWindow: 'Открыть окно',
        openWindowWithShortcut: 'Открыть окно (%shortcut%)',
        reloadWindow: 'Перезагрузить окно',
        quit: 'Выход',
      },
    });
  });
});
