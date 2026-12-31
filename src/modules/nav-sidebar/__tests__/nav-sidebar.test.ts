// SPDX-License-Identifier: GPL-3.0-or-later
// License: GNU GPLv3 or later. See the license file in the project root for more information.
// Copyright © 2021 - present Aleksey Hoffman. All rights reserved.

import {
  beforeEach, describe, expect, it, vi,
} from 'vitest';
import type { Ref } from 'vue';
import { mount } from '@vue/test-utils';
import type { DriveInfo, NetworkLocation } from '@/types/drive-info';

const driveState = vi.hoisted(() => ({
  drives: null as Ref<DriveInfo[]> | null,
  networkLocations: null as Ref<NetworkLocation[]> | null,
}));

const openNavigatorPathMock = vi.hoisted(() => vi.fn());
const openNavigatorPathInNewTabMock = vi.hoisted(() => vi.fn());

vi.mock('vue-router', () => ({
  useRouter: () => ({
    currentRoute: {
      value: {
        name: 'navigator',
      },
    },
  }),
}));

vi.mock('vue-i18n', async importOriginal => ({
  ...await importOriginal<typeof import('vue-i18n')>(),
  useI18n: () => ({
    t: (key: string) => key,
  }),
}));

vi.mock('@/stores/runtime/recycle-bin', () => ({
  useRecycleBinStore: () => ({
    isEmpty: true,
    trackIsEmpty: vi.fn(),
  }),
}));

vi.mock('@/stores/runtime/shortcuts', () => ({
  useShortcutsStore: () => ({
    getShortcutLabel: (id: string) => id,
  }),
}));

vi.mock('@/stores/storage/workspaces', () => ({
  useWorkspacesStore: () => ({
    currentTab: {
      path: '',
    },
  }),
}));

vi.mock('@/composables/use-text-direction', () => ({
  useTextDirection: () => ({
    inlineEndSide: { value: 'left' },
  }),
}));

vi.mock('@/modules/home/composables', async () => {
  const { ref } = await import('vue');
  const drives = ref<DriveInfo[]>([]);
  const networkLocations = ref<NetworkLocation[]>([]);
  driveState.drives = drives;
  driveState.networkLocations = networkLocations;

  return {
    useDrives: () => ({
      drives,
      networkLocations,
    }),
  };
});

vi.mock('@/utils/open-navigator-directory', () => ({
  openNavigatorPath: openNavigatorPathMock,
  openNavigatorPathInNewTab: openNavigatorPathInNewTabMock,
  openRecycleBin: vi.fn(),
}));

vi.mock('@/components/ui/tooltip', () => ({
  Tooltip: { template: '<div><slot /></div>' },
  TooltipTrigger: { template: '<slot />' },
  TooltipContent: { template: '<div class="tooltip-content"><slot /></div>' },
}));

vi.mock('@/components/ui/button', () => ({
  Button: {
    inheritAttrs: false,
    emits: ['click'],
    template: '<button v-bind="$attrs" @click="$emit(\'click\')"><slot /></button>',
  },
}));

vi.mock('@/modules/shelf', () => ({
  ShelfNavItem: { template: '<div />' },
}));

vi.mock('@/modules/recycle-bin', () => ({
  RecycleBinNavMenu: { template: '<div><slot /></div>' },
}));

vi.mock('@/modules/home/components', () => ({
  DriveCard: { template: '<div />' },
}));

import NavSidebar from '../nav-sidebar.vue';

function createDrive(overrides: Partial<DriveInfo>): DriveInfo {
  return {
    name: 'Local Disk',
    path: 'C:/',
    mount_point: 'C:\\',
    file_system: 'NTFS',
    drive_type: 'SSD',
    total_space: 1000,
    available_space: 500,
    used_space: 500,
    percent_used: 50,
    is_removable: false,
    is_read_only: false,
    is_mounted: true,
    device_path: '\\\\.\\C:',
    ...overrides,
  };
}

function mountSidebar() {
  return mount(NavSidebar, {
    global: {
      stubs: {
        ShelfNavItem: true,
        RecycleBinNavMenu: { template: '<div><slot /></div>' },
        NavSidebarButton: true,
        DriveCard: true,
      },
    },
  });
}

describe('nav sidebar places', () => {
  beforeEach(() => {
    if (!driveState.drives || !driveState.networkLocations) {
      throw new Error('drive refs were not created');
    }

    driveState.drives.value = [];
    driveState.networkLocations.value = [];
    openNavigatorPathMock.mockReset();
    openNavigatorPathInNewTabMock.mockReset();
  });

  it('lists local drives, network locations and mapped network drives in one strip', () => {
    driveState.drives!.value = [
      createDrive({
        name: 'System (C:)',
        path: 'C:/',
        mount_point: 'C:\\',
      }),
      createDrive({
        name: 'Data (Z:)',
        path: 'Z:/',
        mount_point: 'Z:\\',
        drive_type: 'Network',
        device_path: 'Z:\\',
      }),
    ];
    driveState.networkLocations!.value = [
      {
        name: 'RN 10 Pro',
        path: 'ftp://192.168.0.100:9999/',
        protocol: 'ftp',
      },
    ];

    const wrapper = mountSidebar();
    const buttons = wrapper.findAll('.nav-sidebar-drives .nav-sidebar-drive');

    expect(buttons.map(button => button.attributes('aria-label'))).toEqual([
      'System (C:)',
      'RN 10 Pro',
      'Data (Z:)',
    ]);
    expect(buttons[0]?.text()).toContain('C:');
    expect(buttons[1]?.text()).toContain('FTP');
    expect(buttons[2]?.text()).toContain('Z:');
    expect(buttons[1]?.classes()).toContain('nav-sidebar-drive--network-location');
    expect(buttons[2]?.classes()).toContain('nav-sidebar-drive--network');
  });

  it('opens FTP and mapped network drive paths from the sidebar', async () => {
    driveState.drives!.value = [
      createDrive({
        name: 'Data (Z:)',
        path: 'Z:/',
        mount_point: 'Z:\\',
        drive_type: 'Network',
        device_path: 'Z:\\',
      }),
    ];
    driveState.networkLocations!.value = [
      {
        name: 'RN 10 Pro',
        path: 'ftp://192.168.0.100:9999/',
        protocol: 'ftp',
      },
    ];

    const wrapper = mountSidebar();
    const buttons = wrapper.findAll('.nav-sidebar-drives .nav-sidebar-drive');

    await buttons[0]?.trigger('click');
    await buttons[1]?.trigger('click');

    expect(openNavigatorPathMock).toHaveBeenNthCalledWith(
      1,
      expect.anything(),
      'ftp://192.168.0.100:9999/',
    );
    expect(openNavigatorPathMock).toHaveBeenNthCalledWith(2, expect.anything(), 'Z:/');
  });

  it('shows SMB network shortcuts by name', () => {
    driveState.networkLocations!.value = [
      {
        name: 'Laptop Z',
        path: '//192.168.0.104/D',
        protocol: 'smb',
      },
    ];

    const wrapper = mountSidebar();
    const button = wrapper.get('.nav-sidebar-drive--network-location');

    expect(button.attributes('aria-label')).toBe('Laptop Z');
    expect(button.text()).toContain('Laptop Z');
  });
});
