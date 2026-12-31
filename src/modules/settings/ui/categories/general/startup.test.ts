// SPDX-License-Identifier: GPL-3.0-or-later
// License: GNU GPLv3 or later. See the license file in the project root for more information.
// Copyright © 2021 - present Aleksey Hoffman. All rights reserved.

import {
  beforeEach, describe, expect, it, vi,
} from 'vitest';
import type * as VueI18nModule from 'vue-i18n';
import { reactive } from 'vue';
import { createPinia, setActivePinia } from 'pinia';
import { flushPromises, mount } from '@vue/test-utils';
import StartupSettings from '@/modules/settings/ui/categories/general/startup.vue';
import { usePlatformStore } from '@/stores/runtime/platform';

const {
  invokeMock,
  showErrorMock,
  applyLaunchAtStartupPreferenceMock,
  userSettingsSetMock,
  userSettingsMock,
} = vi.hoisted(() => ({
  invokeMock: vi.fn(),
  showErrorMock: vi.fn(),
  applyLaunchAtStartupPreferenceMock: vi.fn(),
  userSettingsSetMock: vi.fn(),
  userSettingsMock: {
    launchAtStartup: false,
    launchAtStartupHidden: false,
  },
}));

vi.mock('@tauri-apps/api/core', () => ({ invoke: invokeMock }));
vi.mock('@/components/ui/toaster', () => ({ toast: { error: showErrorMock } }));

vi.mock('@/utils/autostart-sync', () => ({
  applyLaunchAtStartupPreference: applyLaunchAtStartupPreferenceMock,
}));

vi.mock('@/stores/storage/user-settings', () => ({
  useUserSettingsStore: () => ({
    userSettings: reactive(userSettingsMock),
    set: userSettingsSetMock,
  }),
}));

vi.mock('@/modules/settings', () => ({
  SettingsItem: {
    props: ['title', 'description', 'icon'],
    template: `
      <section class="settings-view-item">
        <slot name="title-suffix" />
        <slot />
      </section>
    `,
  },
}));

vi.mock('vue-i18n', async (importOriginal) => {
  const actual = await importOriginal<typeof VueI18nModule>();

  return {
    ...actual,
    useI18n: () => ({
      t: (key: string) => key,
    }),
  };
});

describe('startup settings', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    invokeMock.mockReset().mockResolvedValue(false);
    showErrorMock.mockReset();
    applyLaunchAtStartupPreferenceMock.mockReset().mockResolvedValue(undefined);
    userSettingsSetMock.mockReset().mockResolvedValue(undefined);
    userSettingsMock.launchAtStartup = false;
    userSettingsMock.launchAtStartupHidden = false;
  });

  it('requires an explicit opt-in on each PC and can disable portable startup again', async () => {
    const platform = usePlatformStore();
    platform.currentPlatform = 'windows';
    platform.isPortable = true;
    userSettingsMock.launchAtStartup = true;
    const wrapper = mount(StartupSettings);
    await flushPromises();

    const startup = wrapper.get('#launch-at-startup');
    const hidden = wrapper.get('#launch-at-startup-hidden');
    expect(wrapper.find('.settings-availability-badge').exists()).toBe(false);
    expect(invokeMock).toHaveBeenCalledExactlyOnceWith('portable_autostart');
    expect(startup.attributes('disabled')).toBeUndefined();
    expect(hidden.attributes('disabled')).toBeDefined();

    invokeMock.mockResolvedValueOnce(true);
    await startup.trigger('click');
    await flushPromises();
    expect(invokeMock).toHaveBeenLastCalledWith('portable_autostart', { enabled: true });
    expect(hidden.attributes('disabled')).toBeUndefined();
    await hidden.trigger('click');
    await flushPromises();
    expect(userSettingsSetMock).toHaveBeenCalledWith('launchAtStartupHidden', true);

    reactive(userSettingsMock).launchAtStartupHidden = true;
    await startup.trigger('click');
    await flushPromises();
    expect(invokeMock).toHaveBeenLastCalledWith('portable_autostart', { enabled: false });
    expect(userSettingsSetMock).toHaveBeenCalledWith('launchAtStartupHidden', false);
    expect(hidden.attributes('disabled')).toBeDefined();
    expect(applyLaunchAtStartupPreferenceMock).not.toHaveBeenCalled();
  });

  it('preserves the current switch on a conflicting portable startup command', async () => {
    const platform = usePlatformStore();
    platform.currentPlatform = 'windows';
    platform.isPortable = true;
    invokeMock.mockResolvedValueOnce(true).mockRejectedValueOnce('conflict');
    const wrapper = mount(StartupSettings);
    await flushPromises();
    await wrapper.get('#launch-at-startup').trigger('click');
    await flushPromises();
    expect(showErrorMock).toHaveBeenCalledWith('conflict');
    expect(wrapper.get('#launch-at-startup-hidden').attributes('disabled')).toBeUndefined();
    expect(userSettingsSetMock).not.toHaveBeenCalled();
  });

  it('leaves isolated profiles disconnected from Windows startup', async () => {
    const platform = usePlatformStore();
    platform.currentPlatform = 'windows';
    platform.isIsolated = true;
    const wrapper = mount(StartupSettings);
    await flushPromises();
    expect(wrapper.get('#launch-at-startup').attributes('disabled')).toBeDefined();
    expect(invokeMock).not.toHaveBeenCalled();
  });

  it('keeps portable startup unavailable on Linux', () => {
    const platformStore = usePlatformStore();
    platformStore.currentPlatform = 'linux';
    platformStore.isPortable = true;
    userSettingsMock.launchAtStartup = true;

    const wrapper = mount(StartupSettings);

    expect(wrapper.get('.settings-availability-badge').text()).toBe(
      'settings.unavailableInPortableVersion',
    );
    expect(wrapper.get('#launch-at-startup').attributes('disabled')).toBeDefined();
    expect(wrapper.get('#launch-at-startup-hidden').attributes('disabled')).toBeDefined();
  });

  it('applies the launch at startup preference in the installed version', async () => {
    const wrapper = mount(StartupSettings);

    expect(wrapper.find('.settings-availability-badge').exists()).toBe(false);

    await wrapper.get('#launch-at-startup').trigger('click');
    await flushPromises();

    expect(applyLaunchAtStartupPreferenceMock).toHaveBeenCalledWith(true);
    expect(userSettingsSetMock).toHaveBeenCalledWith('launchAtStartup', true);
  });
});
