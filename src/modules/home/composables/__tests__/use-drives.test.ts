// SPDX-License-Identifier: GPL-3.0-or-later
// License: GNU GPLv3 or later. See the license file in the project root for more information.
// Copyright © 2021 - present Aleksey Hoffman. All rights reserved.

import { mount } from '@vue/test-utils';
import { afterEach, expect, it, vi } from 'vitest';
import { useDrives, refreshDrives } from '../use-drives';

const { invoke, settings } = vi.hoisted(() => ({
  invoke: vi.fn<(command: string) => Promise<unknown[]>>().mockResolvedValue([]),
  settings: { focusWindowOnDriveConnected: false },
}));

vi.mock('@tauri-apps/api/core', () => ({ invoke }));
vi.mock('@/stores/storage/user-settings', () => ({
  useUserSettingsStore: () => ({ userSettings: settings }),
}));

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  invoke.mockClear();
});

it('shares polling, defers network scans and refreshes immediately on return', async () => {
  vi.useFakeTimers();
  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
  const wrapper = mount({
    setup() {
      useDrives();
      useDrives();
      return () => null;
    },
  });

  function calls(name: string) {
    return invoke.mock.calls.filter(([command]) => command === name);
  }

  try {
    await vi.advanceTimersByTimeAsync(9001);
    expect(calls('get_system_drives')).toHaveLength(4);
    expect(calls('get_network_locations')).toHaveLength(1);
    await refreshDrives();
    expect(calls('get_network_locations')).toHaveLength(2);
    hidden.mockReturnValue(true);
    document.dispatchEvent(new Event('visibilitychange'));
    await vi.advanceTimersByTimeAsync(29000);
    expect(calls('get_system_drives')).toHaveLength(5);
    hidden.mockReturnValue(false);
    document.dispatchEvent(new Event('visibilitychange'));
    await vi.advanceTimersByTimeAsync(1);
    expect(calls('get_network_locations')).toHaveLength(3);
    expect(calls('get_system_drives')).toHaveLength(6);
  }
  finally {
    wrapper.unmount();
  }

  await vi.advanceTimersByTimeAsync(60000);
  expect(calls('get_system_drives')).toHaveLength(6);
});
