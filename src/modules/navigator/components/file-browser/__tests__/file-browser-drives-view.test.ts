// SPDX-License-Identifier: GPL-3.0-or-later
// License: GNU GPLv3 or later. See the license file in the project root for more information.
// Copyright © 2021 - present Aleksey Hoffman. All rights reserved.

import { computed, ref } from 'vue';
import { mount } from '@vue/test-utils';
import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import type { DirEntry } from '@/types/dir-entry';
import type { DriveEntryMetadata } from '@/types/drive-info';

const { contextHolder } = vi.hoisted(() => ({
  contextHolder: {
    current: null as unknown,
  },
}));

vi.mock('../composables/use-file-browser-context', () => ({
  useFileBrowserContext: () => contextHolder.current,
}));

vi.mock('@/stores/runtime/platform', () => ({
  usePlatformStore: () => ({
    isWindows: true,
  }),
}));

vi.mock('../file-browser-entry-icon.vue', () => ({
  default: {
    props: {
      entry: {
        type: Object,
        required: true,
      },
      size: {
        type: Number,
        required: true,
      },
    },
    template: '<span class="file-browser-drives-view-icon-stub" />',
  },
}));

vi.mock('vue-i18n', async importOriginal => ({
  ...await importOriginal<typeof import('vue-i18n')>(),
  useI18n: () => ({
    t: (key: string, params?: Record<string, unknown>) => {
      return params ? `${key}:${String(params.available)}/${String(params.total)}` : key;
    },
  }),
}));

import FileBrowserDrivesView from '../file-browser-drives-view.vue';

const driveMetadata: DriveEntryMetadata = {
  drive_type: 'SSD',
  is_removable: false,
  is_mounted: true,
  mount_point: 'C:\\',
  device_path: '\\\\.\\C:',
  file_system: 'NTFS',
  total_space: 150 * 1024 ** 3,
  available_space: 38.3 * 1024 ** 3,
  used_space: 111.7 * 1024 ** 3,
  percent_used: 74.5,
};

function createDriveEntry(): DirEntry {
  return {
    name: 'System (C:)',
    path: 'C:/',
    is_file: false,
    is_dir: true,
    is_hidden: false,
    is_symlink: false,
    size: 150 * 1024 ** 3,
    item_count: null,
    created_time: 0,
    modified_time: 0,
    accessed_time: 0,
    ext: null,
    mime: null,
    drive_metadata: driveMetadata,
  };
}

describe('file browser drives view', () => {
  let entries = ref<DirEntry[]>([]);
  let selectedEntries = ref<DirEntry[]>([]);
  let toggleEntrySelectionMock = vi.fn();
  let onEntryMouseUpMock = vi.fn();
  let handleEntryContextMenuMock = vi.fn();
  let openPropertiesMock = vi.fn();

  beforeEach(() => {
    entries = ref<DirEntry[]>([createDriveEntry()]);
    selectedEntries = ref<DirEntry[]>([]);
    toggleEntrySelectionMock = vi.fn();
    onEntryMouseUpMock = vi.fn();
    handleEntryContextMenuMock = vi.fn();
    openPropertiesMock = vi.fn();

    contextHolder.current = {
      entries,
      selectedEntries,
      tabStopPath: computed(() => entries.value[0]?.path ?? null),
      activatingEntryPath: ref<string | null>(null),
      isEntrySelected: (entry: DirEntry) => selectedEntries.value.some(selected => selected.path === entry.path),
      toggleEntrySelection: toggleEntrySelectionMock,
      onEntryMouseDown: vi.fn(),
      onEntryMouseUp: onEntryMouseUpMock,
      handleEntryFocus: vi.fn(),
      handleEntryContextMenu: handleEntryContextMenuMock,
      openProperties: openPropertiesMock,
    };
  });

  it('renders a mounted drive as an Explorer-style row with capacity meter', () => {
    const wrapper = mount(FileBrowserDrivesView);
    const row = wrapper.get('[data-entry-path="C:/"]');

    expect(wrapper.text()).toContain('drives.title');
    expect(row.text()).toContain('System (C:)');
    expect(row.text()).toContain('NTFS');
    expect(row.text()).toContain('drives.freeOf:38.3 GB/150.0 GB');
    expect(row.classes()).toContain('file-browser-drives-view__entry');
    expect(row.get('[role="progressbar"]').attributes('aria-valuenow')).toBe('75');
    expect(row.get('.file-browser-drives-view__meter-fill').attributes('style')).toContain('width: 74.5%');
    expect(row.attributes('data-selected')).toBeUndefined();
  });

  it('shows network locations in their own section with the server address', () => {
    entries.value = [
      ...entries.value,
      {
        ...createDriveEntry(),
        name: 'RN 10 Pro',
        path: 'ftp://192.168.0.100:9999/',
        size: 0,
        drive_metadata: {
          drive_type: 'Network',
          is_removable: false,
          is_mounted: true,
          mount_point: 'ftp://192.168.0.100:9999/',
          device_path: 'ftp',
          file_system: 'FTP',
          network_protocol: 'ftp',
        },
      },
    ];

    const wrapper = mount(FileBrowserDrivesView);
    const row = wrapper.get('[data-entry-path="ftp://192.168.0.100:9999/"]');

    expect(wrapper.text()).toContain('drives.networkLocationsTitle');
    expect(row.text()).toContain('RN 10 Pro');
    expect(row.text()).toContain('FTP');
    expect(row.text()).toContain('ftp://192.168.0.100:9999/');
    expect(row.find('[role="progressbar"]').exists()).toBe(false);
  });

  it('shows mapped network drives in the network locations section', () => {
    entries.value = [
      ...entries.value,
      {
        ...createDriveEntry(),
        name: 'Data (Z:)',
        path: 'Z:/',
        size: 0,
        drive_metadata: {
          drive_type: 'Network',
          is_removable: false,
          is_mounted: true,
          mount_point: 'Z:\\',
          device_path: 'Z:\\',
          file_system: 'NTFS',
          total_space: 100 * 1024 ** 3,
          available_space: 40 * 1024 ** 3,
          used_space: 60 * 1024 ** 3,
          percent_used: 60,
        },
      },
      {
        ...createDriveEntry(),
        name: 'RN 10 Pro',
        path: 'ftp://192.168.0.100:9999/',
        size: 0,
        drive_metadata: {
          drive_type: 'Network',
          is_removable: false,
          is_mounted: true,
          mount_point: 'ftp://192.168.0.100:9999/',
          device_path: 'ftp',
          file_system: 'FTP',
          network_protocol: 'ftp',
        },
      },
    ];

    const wrapper = mount(FileBrowserDrivesView);
    const headers = wrapper.findAll('.file-browser-drives-view__section-header');
    const lists = wrapper.findAll('.file-browser-drives-view__list');

    expect(headers).toHaveLength(2);
    expect(headers[0]?.text()).toContain('drives.title');
    expect(headers[1]?.text()).toContain('drives.networkLocationsTitle');
    expect(lists[0]?.text()).toContain('System (C:)');
    expect(lists[0]?.text()).not.toContain('Data (Z:)');
    expect(lists[1]?.text()).toContain('Data (Z:)');
    expect(lists[1]?.text()).toContain('RN 10 Pro');
  });

  it('keeps selection, activation and context menu interactions', async () => {
    const wrapper = mount(FileBrowserDrivesView);
    const row = wrapper.get('[data-entry-path="C:/"]');

    await row.get('.file-browser-drives-view__icon-button').trigger('click');
    expect(toggleEntrySelectionMock).toHaveBeenCalledWith(entries.value[0], false);

    selectedEntries.value = [entries.value[0]];
    await wrapper.vm.$nextTick();
    expect(wrapper.get('[data-entry-path="C:/"]').attributes('data-selected')).toBe('true');

    await row.trigger('mouseup');
    expect(onEntryMouseUpMock).toHaveBeenCalled();

    await row.trigger('contextmenu');
    expect(handleEntryContextMenuMock).toHaveBeenCalledWith(entries.value[0]);
  });
});
