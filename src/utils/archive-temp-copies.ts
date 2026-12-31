// SPDX-License-Identifier: GPL-3.0-or-later
// License: GNU GPLv3 or later. See the license file in the project root for more information.
// Copyright © 2021 - present Aleksey Hoffman. All rights reserved.

import { markRaw } from 'vue';
import { invoke } from '@tauri-apps/api/core';
import { toast, ToastStatic } from '@/components/ui/toaster';
import { i18n } from '@/localization';
import { useArchiveJobsStore } from '@/stores/runtime/archive-jobs';
import { useArchivePasswordStore } from '@/stores/runtime/archive-password';
import { getContainingArchive, isInsideArchive } from '@/utils/archive-paths';
import { isFtpPath } from '@/utils/ftp-path';
import {
  getErrorText,
  isArchiveCancelledError,
  translateArchiveErrorMessage,
} from '@/utils/translate-archive-error-message';

export function showArchiveErrorToast(error: unknown): void {
  toast.custom(markRaw(ToastStatic), {
    componentProps: {
      data: {
        type: 'error',
        title: i18n.global.t('archive.operationErrorTitle'),
        description: translateArchiveErrorMessage(getErrorText(error)),
      },
    },
    duration: 5000,
  });
}

/**
 * Programs can't read files inside of an archive, so they get temporary copies. Other paths stay as
 * they are. Returns null when the user cancelled it or it failed, which the user was told about.
 */
export async function getPathsOnDisk(
  paths: string[],
  options: { readOnly: boolean } = { readOnly: true },
): Promise<string[] | null> {
  const pathsByArchive = new Map<string, string[]>();
  const ftpPaths: string[] = [];

  for (const path of paths) {
    if (isFtpPath(path)) {
      ftpPaths.push(path);
      continue;
    }

    const archivePath = isInsideArchive(path) ? getContainingArchive(path) : null;

    if (archivePath) {
      pathsByArchive.set(archivePath, [...(pathsByArchive.get(archivePath) ?? []), path]);
    }
  }

  if (pathsByArchive.size === 0 && ftpPaths.length === 0) {
    return paths;
  }

  const copies = new Map<string, string>();

  try {
    for (const [archivePath, entryPaths] of pathsByArchive) {
      const copiedPaths = await useArchivePasswordStore().runUnlocked(
        archivePath,
        () => useArchiveJobsStore().copyEntriesToTemp(entryPaths, options.readOnly),
      );

      if (!copiedPaths) {
        return null;
      }

      entryPaths.forEach((path, index) => copies.set(path, copiedPaths[index]));
    }
  }
  catch (error) {
    if (!isArchiveCancelledError(error)) {
      showArchiveErrorToast(error);
    }

    return null;
  }

  if (ftpPaths.length > 0) {
    try {
      const localPaths = await invoke<string[]>('prepare_ftp_files', { paths: ftpPaths });

      ftpPaths.forEach((path, index) => {
        if (localPaths[index]) {
          copies.set(path, localPaths[index]);
        }
      });
    }
    catch (error) {
      toast.custom(markRaw(ToastStatic), {
        componentProps: {
          data: {
            type: 'error',
            title: i18n.global.t('notifications.failedToOpenFile'),
            description: getErrorText(error),
          },
        },
        duration: 5000,
      });

      return null;
    }
  }

  return paths.map(path => copies.get(path) ?? path);
}
