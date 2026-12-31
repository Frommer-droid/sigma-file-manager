// SPDX-License-Identifier: GPL-3.0-or-later
// License: GNU GPLv3 or later. See the license file in the project root for more information.
// Copyright © 2021 - present Aleksey Hoffman. All rights reserved.

import { defineComponent, nextTick, ref, type Ref } from 'vue';
import { flushPromises, mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import type { DirEntry } from '@/types/dir-entry';
import type { PendingFocusRequest } from '../../types';
import { useFileBrowserFocus } from '../use-file-browser-focus';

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

function mountFocus(options: {
  withScrollToPath?: boolean;
} = {}) {
  const childEntry = createEntry('child', '/docs/child');
  const entries = ref<DirEntry[]>([childEntry]);
  const currentPath = ref('/docs');
  const pendingFocusRequest = ref<PendingFocusRequest | null>(null);
  const selectEntryByPath = vi.fn((path: string) => path === childEntry.path);
  const clearPendingFocusRequest = vi.fn(() => {
    pendingFocusRequest.value = null;
  });
  const scrollToPath = vi.fn(async () => true);
  const entryElement = {
    scrollIntoView: vi.fn(),
    focus: vi.fn(),
  } as unknown as HTMLElement;
  const getEntryElement = vi.fn(() => entryElement);

  mount(defineComponent({
    setup() {
      useFileBrowserFocus({
        entries,
        pendingFocusRequest,
        currentPath,
        selectEntryByPath,
        clearPendingFocusRequest,
        scrollToPath: options.withScrollToPath === false ? undefined : scrollToPath,
        getEntryElement,
      });
      return () => null;
    },
  }));

  return {
    entries,
    currentPath,
    pendingFocusRequest,
    selectEntryByPath,
    clearPendingFocusRequest,
    scrollToPath,
    entryElement,
  };
}

async function settleFocusRequest(pendingFocusRequest: Ref<PendingFocusRequest | null>) {
  pendingFocusRequest.value = {
    type: 'path',
    targetPath: '/docs',
    path: '/docs/child',
    align: 'start',
  };
  await nextTick();
  await flushPromises();
}

describe('useFileBrowserFocus', () => {
  it('scrolls the requested entry to the top and selects it', async () => {
    const harness = mountFocus();

    await settleFocusRequest(harness.pendingFocusRequest);

    expect(harness.selectEntryByPath).toHaveBeenCalledWith('/docs/child');
    expect(harness.scrollToPath).toHaveBeenCalledWith('/docs/child', 'start');
    expect(harness.entryElement.scrollIntoView).not.toHaveBeenCalled();
    expect(harness.entryElement.focus).toHaveBeenCalledWith({ preventScroll: true });
    expect(harness.clearPendingFocusRequest).toHaveBeenCalledOnce();
    expect(harness.pendingFocusRequest.value).toBeNull();
  });

  it('centers requests that do not ask for a specific alignment', async () => {
    const harness = mountFocus();
    harness.pendingFocusRequest.value = {
      type: 'path',
      targetPath: '/docs',
      path: '/docs/child',
    };
    await nextTick();
    await flushPromises();

    expect(harness.scrollToPath).toHaveBeenCalledWith('/docs/child', 'center');
  });

  it('falls back to scrollIntoView when the virtual layout cannot scroll', async () => {
    const harness = mountFocus({ withScrollToPath: false });

    await settleFocusRequest(harness.pendingFocusRequest);

    expect(harness.entryElement.scrollIntoView).toHaveBeenCalledWith({
      block: 'start',
      inline: 'nearest',
    });
    expect(harness.entryElement.focus).toHaveBeenCalledWith({ preventScroll: true });
  });
});
