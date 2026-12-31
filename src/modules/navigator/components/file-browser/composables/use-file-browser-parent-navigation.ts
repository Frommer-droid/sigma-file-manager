// SPDX-License-Identifier: GPL-3.0-or-later
// License: GNU GPLv3 or later. See the license file in the project root for more information.
// Copyright © 2021 - present Aleksey Hoffman. All rights reserved.

import type { Ref } from 'vue';
import type { DirEntry } from '@/types/dir-entry';
import type { PendingFocusRequest } from '../types';
import { arePathsEquivalent } from '@/utils/file-operation-paths';

/**
 * Going up to the parent folder keeps the folder we left selected and visible,
 * like Windows Explorer: the child entry is focused at the top of the list.
 */
export function useFileBrowserParentNavigation(options: {
  currentPath: Ref<string>;
  parentPath: Ref<string | null>;
  entries: Ref<DirEntry[]>;
  error: Ref<string | null>;
  pendingFocusRequest: Ref<PendingFocusRequest | null>;
  requestFocusEntryAfterRefresh: (
    parentDirectoryPath: string,
    entryPath: string,
    requestOptions?: { align?: ScrollLogicalPosition },
  ) => void;
  clearPendingFocusRequest: () => void;
  navigateToParent: () => Promise<void>;
}) {
  async function navigateToParentAndRevealChild(): Promise<void> {
    const childPath = options.currentPath.value;
    const targetPath = options.parentPath.value;

    if (!targetPath || !childPath) {
      await options.navigateToParent();
      return;
    }

    options.requestFocusEntryAfterRefresh(targetPath, childPath, { align: 'start' });
    await options.navigateToParent();

    const request = options.pendingFocusRequest.value;
    const isThisRequest = request?.type === 'path'
      && request.align === 'start'
      && arePathsEquivalent(request.targetPath, targetPath)
      && arePathsEquivalent(request.path, childPath);

    if (!isThisRequest) {
      return;
    }

    const isInTargetDirectory = arePathsEquivalent(options.currentPath.value, targetPath);
    const hasChildEntry = options.entries.value.some(
      entry => arePathsEquivalent(entry.path, childPath),
    );

    if (!isInTargetDirectory || options.error.value || !hasChildEntry) {
      options.clearPendingFocusRequest();
    }
  }

  return {
    navigateToParentAndRevealChild,
  };
}
