// SPDX-License-Identifier: GPL-3.0-or-later
// License: GNU GPLv3 or later. See the license file in the project root for more information.
// Copyright © 2021 - present Aleksey Hoffman. All rights reserved.

import type { DirEntry } from '@/types/dir-entry';
import { getPathDisplayValue } from '@/utils/normalize-path';
import toReadableBytes from '@/utils/to-readable-bytes';

export const DRIVE_DETAILS_LOW_SPACE_THRESHOLD = 85;

export type FileBrowserDriveDetails = {
  isMounted: boolean;
  hasSpaceData: boolean;
  percentUsed: number;
  isLowSpace: boolean;
  fileSystem: string;
  spaceInfo: string;
};

export function getFileBrowserDriveDetails(
  entry: DirEntry,
  translate: (key: string, params?: Record<string, unknown>) => string,
): FileBrowserDriveDetails {
  const metadata = entry.drive_metadata;
  const totalSpace = metadata?.total_space ?? entry.size;
  const availableSpace = metadata?.available_space ?? 0;
  const isMounted = metadata?.is_mounted ?? true;
  const hasSpaceData = isMounted && totalSpace > 0;
  const percentUsed = hasSpaceData
    ? Math.min(100, Math.max(0, metadata?.percent_used ?? 0))
    : 0;
  const fileSystem = metadata?.file_system?.trim() ?? '';

  let spaceInfo: string;

  if (!isMounted) {
    spaceInfo = translate('drives.notMounted');
  }
  else if (!hasSpaceData) {
    spaceInfo = metadata?.mount_point ? getPathDisplayValue(metadata.mount_point) : '';
  }
  else {
    const available = toReadableBytes(availableSpace, 1);
    const total = toReadableBytes(totalSpace, 1);

    spaceInfo = translate('drives.freeOf', {
      available,
      total,
    });
  }

  return {
    isMounted,
    hasSpaceData,
    percentUsed,
    isLowSpace: hasSpaceData && percentUsed >= DRIVE_DETAILS_LOW_SPACE_THRESHOLD,
    fileSystem,
    spaceInfo,
  };
}
