// SPDX-License-Identifier: GPL-3.0-or-later
// License: GNU GPLv3 or later. See the license file in the project root for more information.
// Copyright © 2021 - present Aleksey Hoffman. All rights reserved.

import {
  beforeEach, describe, expect, it, vi,
} from 'vitest';
import { invoke } from '@tauri-apps/api/core';

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }));
vi.mock('@/components/ui/toaster', () => ({
  toast: {
    custom: vi.fn(),
    error: vi.fn(),
  },
  ToastStatic: {},
}));
vi.mock('@/localization', () => ({
  i18n: {
    global: {
      t: (key: string) => key,
    },
  },
}));
vi.mock('@/stores/runtime/archive-jobs', () => ({
  useArchiveJobsStore: vi.fn(),
}));
vi.mock('@/stores/runtime/archive-password', () => ({
  useArchivePasswordStore: vi.fn(),
}));

import { getPathsOnDisk } from '@/utils/archive-temp-copies';

describe('getPathsOnDisk for FTP entries', () => {
  beforeEach(() => {
    vi.mocked(invoke).mockReset();
  });

  it('prepares only FTP entries and keeps local paths as they are', async () => {
    vi.mocked(invoke).mockResolvedValueOnce([
      'C:/cache/ftp/note.txt',
      'C:/cache/ftp/photo.jpg',
    ]);

    const result = await getPathsOnDisk([
      'C:/Users/report.txt',
      'ftp://host/pub/note.txt',
      'ftp://host/pub/photo.jpg',
    ]);

    expect(invoke).toHaveBeenCalledWith('prepare_ftp_files', {
      paths: ['ftp://host/pub/note.txt', 'ftp://host/pub/photo.jpg'],
    });
    expect(result).toEqual([
      'C:/Users/report.txt',
      'C:/cache/ftp/note.txt',
      'C:/cache/ftp/photo.jpg',
    ]);
  });

  it('returns null when an FTP file could not be downloaded', async () => {
    vi.mocked(invoke).mockRejectedValueOnce(new Error('FTP: failed to connect'));

    const result = await getPathsOnDisk(['ftp://host/pub/note.txt']);

    expect(result).toBeNull();
  });
});
