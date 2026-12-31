// SPDX-License-Identifier: GPL-3.0-or-later
// License: GNU GPLv3 or later. See the license file in the project root for more information.
// Copyright © 2021 - present Aleksey Hoffman. All rights reserved.

import {
  beforeEach, describe, expect, it, vi,
} from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';

const mocks = vi.hoisted(() => ({
  invokeMock: vi.fn(),
  openDialogMock: vi.fn(),
  saveDialogMock: vi.fn(),
  confirmDialogMock: vi.fn(),
  toastSuccessMock: vi.fn(),
  toastErrorMock: vi.fn(),
  openNavigatorPathMock: vi.fn(),
  flushPendingChangesMock: vi.fn(),
  saveWorkspacesMock: vi.fn(),
}));

vi.mock('@tauri-apps/api/core', () => ({
  invoke: (...args: unknown[]) => mocks.invokeMock(...args),
}));

vi.mock('@tauri-apps/plugin-dialog', () => ({
  open: (...args: unknown[]) => mocks.openDialogMock(...args),
  save: (...args: unknown[]) => mocks.saveDialogMock(...args),
  confirm: (...args: unknown[]) => mocks.confirmDialogMock(...args),
}));

vi.mock('@/components/ui/toaster', () => ({
  toast: {
    success: (...args: unknown[]) => mocks.toastSuccessMock(...args),
    error: (...args: unknown[]) => mocks.toastErrorMock(...args),
  },
}));

vi.mock('@/components/ui/button', () => ({
  Button: {
    inheritAttrs: false,
    props: {
      disabled: Boolean,
    },
    emits: ['click'],
    template: '<button v-bind="$attrs" :disabled="disabled" @click="$emit(\'click\')"><slot /></button>',
  },
}));

vi.mock('@/modules/settings', () => ({
  SettingsItem: {
    template: '<section><slot /></section>',
  },
}));

vi.mock('@/stores/storage/user-paths', () => ({
  useUserPathsStore: () => ({
    customPaths: {
      appUserDataDir: '/data/user-data',
    },
  }),
}));

vi.mock('@/stores/storage/user-settings', () => ({
  useUserSettingsStore: () => ({
    flushPendingChanges: (...args: unknown[]) => mocks.flushPendingChangesMock(...args),
  }),
}));

vi.mock('@/stores/storage/workspaces', () => ({
  useWorkspacesStore: () => ({
    saveWorkspaces: (...args: unknown[]) => mocks.saveWorkspacesMock(...args),
  }),
}));

vi.mock('@/utils/open-navigator-directory', () => ({
  openNavigatorPath: (...args: unknown[]) => mocks.openNavigatorPathMock(...args),
}));

vi.mock('vue-router', () => ({
  useRouter: () => ({}),
}));

vi.mock('vue-i18n', async importOriginal => ({
  ...await importOriginal<typeof import('vue-i18n')>(),
  useI18n: () => ({
    t: (key: string) => key,
  }),
}));

import UserData from '../user-data.vue';

function mountUserData() {
  return mount(UserData);
}

describe('user data settings section', () => {
  beforeEach(() => {
    mocks.invokeMock.mockReset().mockResolvedValue(undefined);
    mocks.openDialogMock.mockReset();
    mocks.saveDialogMock.mockReset();
    mocks.confirmDialogMock.mockReset();
    mocks.toastSuccessMock.mockReset();
    mocks.toastErrorMock.mockReset();
    mocks.openNavigatorPathMock.mockReset();
    mocks.flushPendingChangesMock.mockReset().mockResolvedValue(undefined);
    mocks.saveWorkspacesMock.mockReset().mockResolvedValue(undefined);
  });

  it('exports settings after flushing pending saves and appends the zip extension', async () => {
    mocks.saveDialogMock.mockResolvedValue('/exports/settings');
    const wrapper = mountUserData();

    await wrapper.get('[data-action="export-settings"]').trigger('click');
    await flushPromises();

    expect(mocks.flushPendingChangesMock).toHaveBeenCalledTimes(1);
    expect(mocks.saveWorkspacesMock).toHaveBeenCalledTimes(1);
    expect(mocks.invokeMock).toHaveBeenCalledWith('export_user_data', {
      destinationPath: '/exports/settings.zip',
    });
    expect(mocks.flushPendingChangesMock.mock.invocationCallOrder[0])
      .toBeLessThan(mocks.invokeMock.mock.invocationCallOrder[0]);
    expect(mocks.toastSuccessMock).toHaveBeenCalledWith('settings.stats.exportSuccess', {
      description: '/exports/settings.zip',
    });
    expect(wrapper.get('[data-action="export-settings"]').attributes('disabled')).toBeUndefined();
  });

  it('does nothing when the export dialog is canceled or the export fails', async () => {
    mocks.saveDialogMock.mockResolvedValueOnce(null);
    const wrapper = mountUserData();

    await wrapper.get('[data-action="export-settings"]').trigger('click');
    await flushPromises();
    expect(mocks.invokeMock).not.toHaveBeenCalled();

    mocks.saveDialogMock.mockResolvedValueOnce('/exports/settings.zip');
    mocks.invokeMock.mockRejectedValueOnce(new Error('disk full'));
    await wrapper.get('[data-action="export-settings"]').trigger('click');
    await flushPromises();

    expect(mocks.toastErrorMock).toHaveBeenCalledWith('settings.stats.exportFailed', {
      description: 'disk full',
    });
    expect(wrapper.get('[data-action="export-settings"]').attributes('disabled')).toBeUndefined();
  });

  it('imports the selected archive only after confirmation and shows errors', async () => {
    mocks.openDialogMock.mockResolvedValueOnce('/archives/settings.zip');
    mocks.confirmDialogMock.mockResolvedValueOnce(false);
    const wrapper = mountUserData();

    await wrapper.get('[data-action="import-settings"]').trigger('click');
    await flushPromises();
    expect(mocks.invokeMock).not.toHaveBeenCalled();

    mocks.openDialogMock.mockResolvedValueOnce('/archives/settings.zip');
    mocks.confirmDialogMock.mockResolvedValueOnce(true);
    mocks.invokeMock.mockRejectedValueOnce(new Error('invalid archive'));
    await wrapper.get('[data-action="import-settings"]').trigger('click');
    await flushPromises();

    expect(mocks.confirmDialogMock).toHaveBeenLastCalledWith('settings.stats.importConfirmMessage', {
      title: 'settings.stats.importConfirmTitle',
      kind: 'warning',
      okLabel: 'settings.stats.importConfirmAction',
      cancelLabel: 'common.cancel',
    });
    expect(mocks.invokeMock).toHaveBeenCalledWith('import_user_data', {
      archivePath: '/archives/settings.zip',
    });
    expect(mocks.toastErrorMock).toHaveBeenCalledWith('settings.stats.importFailed', {
      description: 'invalid archive',
    });
    expect(wrapper.get('[data-action="import-settings"]').attributes('disabled')).toBeUndefined();
  });

  it('opens the user data directory in the navigator', async () => {
    const wrapper = mountUserData();

    await wrapper.findAll('button')[0].trigger('click');

    expect(mocks.openNavigatorPathMock).toHaveBeenCalledWith({}, '/data/user-data');
  });
});
