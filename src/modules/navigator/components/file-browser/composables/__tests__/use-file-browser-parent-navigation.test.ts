// SPDX-License-Identifier: GPL-3.0-or-later
// License: GNU GPLv3 or later. See the license file in the project root for more information.
// Copyright © 2021 - present Aleksey Hoffman. All rights reserved.

import { ref } from 'vue';
import { describe, expect, it, vi } from 'vitest';
import type { DirEntry } from '@/types/dir-entry';
import type { PendingFocusRequest } from '../../types';
import { useFileBrowserParentNavigation } from '../use-file-browser-parent-navigation';

function createEntry(name: string, path: string, isDirectory = true): DirEntry {
  return {
    name,
    path,
    is_dir: isDirectory,
    is_file: !isDirectory,
    is_hidden: false,
    is_symlink: false,
    size: 0,
    created_time: 0,
    modified_time: 0,
    accessed_time: 0,
    item_count: isDirectory ? 0 : null,
    ext: null,
    mime: null,
  };
}

const childEntry = createEntry('child', '/docs/child');
const siblingEntry = createEntry('sibling', '/docs/sibling');

function createParentNavigationHarness(options: {
  currentPath?: string;
  parentPath?: string | null;
  entries?: DirEntry[];
  error?: string | null;
  navigateToParent?: () => Promise<void>;
} = {}) {
  const currentPath = ref(options.currentPath ?? '/docs/child');
  const parentPath = ref<string | null>(options.parentPath === undefined ? '/docs' : options.parentPath);
  const entries = ref<DirEntry[]>(options.entries ?? []);
  const error = ref<string | null>(options.error ?? null);
  const pendingFocusRequest = ref<PendingFocusRequest | null>(null);

  const requestFocusEntryAfterRefresh = vi.fn((
    parentDirectoryPath: string,
    entryPath: string,
    requestOptions?: { align?: ScrollLogicalPosition },
  ) => {
    pendingFocusRequest.value = {
      type: 'path',
      targetPath: parentDirectoryPath,
      path: entryPath,
      align: requestOptions?.align,
    };
  });
  const clearPendingFocusRequest = vi.fn(() => {
    pendingFocusRequest.value = null;
  });
  const navigateToParent = vi.fn(options.navigateToParent ?? (async () => {
    currentPath.value = parentPath.value ?? currentPath.value;
    entries.value = [childEntry, siblingEntry];
  }));

  const navigation = useFileBrowserParentNavigation({
    currentPath,
    parentPath,
    entries,
    error,
    pendingFocusRequest,
    requestFocusEntryAfterRefresh,
    clearPendingFocusRequest,
    navigateToParent,
  });

  return {
    navigation,
    currentPath,
    parentPath,
    entries,
    error,
    pendingFocusRequest,
    requestFocusEntryAfterRefresh,
    clearPendingFocusRequest,
    navigateToParent,
  };
}

describe('useFileBrowserParentNavigation', () => {
  it('requests a top-aligned focus for the child folder and keeps the request for the parent load', async () => {
    const harness = createParentNavigationHarness();

    await harness.navigation.navigateToParentAndRevealChild();

    expect(harness.requestFocusEntryAfterRefresh).toHaveBeenCalledWith(
      '/docs',
      '/docs/child',
      { align: 'start' },
    );
    expect(harness.navigateToParent).toHaveBeenCalledOnce();
    expect(harness.pendingFocusRequest.value).toEqual({
      type: 'path',
      targetPath: '/docs',
      path: '/docs/child',
      align: 'start',
    });
    expect(harness.clearPendingFocusRequest).not.toHaveBeenCalled();
  });

  it('clears the request when the loaded parent does not contain the child folder', async () => {
    const harness = createParentNavigationHarness({
      navigateToParent: async () => {
        harness.currentPath.value = '/docs';
        harness.entries.value = [siblingEntry];
      },
    });

    await harness.navigation.navigateToParentAndRevealChild();

    expect(harness.clearPendingFocusRequest).toHaveBeenCalledOnce();
    expect(harness.pendingFocusRequest.value).toBeNull();
  });

  it('clears the request when the parent folder fails to load', async () => {
    const harness = createParentNavigationHarness({
      navigateToParent: async () => {
        harness.currentPath.value = '/docs';
        harness.error.value = 'Access denied';
      },
    });

    await harness.navigation.navigateToParentAndRevealChild();

    expect(harness.clearPendingFocusRequest).toHaveBeenCalledOnce();
  });

  it('clears the request when navigation ends in another folder', async () => {
    const harness = createParentNavigationHarness({
      navigateToParent: async () => {
        harness.currentPath.value = '/elsewhere';
        harness.entries.value = [childEntry];
      },
    });

    await harness.navigation.navigateToParentAndRevealChild();

    expect(harness.clearPendingFocusRequest).toHaveBeenCalledOnce();
  });

  it('does not clear a different focus request created while the parent was loading', async () => {
    const replacementRequest: PendingFocusRequest = {
      type: 'path',
      targetPath: '/other',
      path: '/other/file.txt',
      align: 'start',
    };
    const harness = createParentNavigationHarness({
      navigateToParent: async () => {
        harness.currentPath.value = '/docs';
        harness.entries.value = [childEntry];
        harness.pendingFocusRequest.value = replacementRequest;
      },
    });

    await harness.navigation.navigateToParentAndRevealChild();

    expect(harness.clearPendingFocusRequest).not.toHaveBeenCalled();
    expect(harness.pendingFocusRequest.value).toEqual(replacementRequest);
  });

  it('only navigates when there is no parent folder', async () => {
    const harness = createParentNavigationHarness({ parentPath: null });

    await harness.navigation.navigateToParentAndRevealChild();

    expect(harness.requestFocusEntryAfterRefresh).not.toHaveBeenCalled();
    expect(harness.navigateToParent).toHaveBeenCalledOnce();
    expect(harness.clearPendingFocusRequest).not.toHaveBeenCalled();
  });
});
