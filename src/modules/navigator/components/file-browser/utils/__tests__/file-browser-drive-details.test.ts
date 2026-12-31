// SPDX-License-Identifier: GPL-3.0-or-later
// License: GNU GPLv3 or later. See the license file in the project root for more information.
// Copyright © 2021 - present Aleksey Hoffman. All rights reserved.

import { describe, expect, it, vi } from 'vitest';
import {
  DRIVE_DETAILS_LOW_SPACE_THRESHOLD,
  getFileBrowserDriveDetails,
} from '@/modules/navigator/components/file-browser/utils/file-browser-drive-details';
import type { DirEntry } from '@/types/dir-entry';
import type { DriveEntryMetadata } from '@/types/drive-info';

function createDriveEntry(metadata?: DriveEntryMetadata): DirEntry {
  return {
    name: 'System (C:)',
    path: 'C:/',
    is_file: false,
    is_dir: true,
    is_hidden: false,
    is_symlink: false,
    size: metadata?.total_space ?? 0,
    item_count: null,
    created_time: 0,
    modified_time: 0,
    accessed_time: 0,
    ext: null,
    mime: null,
    drive_metadata: metadata,
  };
}

describe('file browser drive details', () => {
  it('formats mounted drive capacity like Explorer and clamps percentages', () => {
    const translate = vi.fn((key: string, params?: Record<string, unknown>) => {
      return params ? `${key}:${String(params.available)}/${String(params.total)}` : key;
    });
    const details = getFileBrowserDriveDetails(
      createDriveEntry({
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
      }),
      translate,
    );

    expect(details.hasSpaceData).toBe(true);
    expect(details.isMounted).toBe(true);
    expect(details.fileSystem).toBe('NTFS');
    expect(details.percentUsed).toBe(74.5);
    expect(details.isLowSpace).toBe(false);
    expect(translate).toHaveBeenCalledWith('drives.freeOf', {
      available: '38.3 GB',
      total: '150.0 GB',
    });
    expect(details.spaceInfo).toBe('drives.freeOf:38.3 GB/150.0 GB');

    const clamped = getFileBrowserDriveDetails(
      createDriveEntry({
        drive_type: 'SSD',
        is_removable: false,
        is_mounted: true,
        mount_point: 'D:\\',
        device_path: '\\\\.\\D:',
        total_space: 1024,
        available_space: 0,
        percent_used: 140,
      }),
      translate,
    );

    expect(clamped.percentUsed).toBe(100);
    expect(clamped.isLowSpace).toBe(true);
    expect(DRIVE_DETAILS_LOW_SPACE_THRESHOLD).toBe(85);
  });

  it('marks unmounted drives without a capacity meter', () => {
    const translate = vi.fn((key: string) => key);
    const details = getFileBrowserDriveDetails(
      createDriveEntry({
        drive_type: 'USB',
        is_removable: true,
        is_mounted: false,
        mount_point: 'E:\\',
        device_path: '\\\\.\\E:',
        total_space: 0,
        available_space: 0,
        percent_used: 0,
      }),
      translate,
    );

    expect(details.isMounted).toBe(false);
    expect(details.hasSpaceData).toBe(false);
    expect(details.spaceInfo).toBe('drives.notMounted');
    expect(details.isLowSpace).toBe(false);
  });

  it('handles virtual entries without drive metadata', () => {
    const translate = vi.fn((key: string) => key);
    const details = getFileBrowserDriveDetails(createDriveEntry(), translate);

    expect(details.hasSpaceData).toBe(false);
    expect(details.fileSystem).toBe('');
    expect(details.spaceInfo).toBe('');
    expect(translate).not.toHaveBeenCalled();
  });
});
