// SPDX-License-Identifier: GPL-3.0-or-later
// License: GNU GPLv3 or later. See the license file in the project root for more information.
// Copyright © 2021 - present Aleksey Hoffman. All rights reserved.

import {
  afterEach, beforeEach, describe, expect, it, vi,
} from 'vitest';
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { defineComponent, h, ref } from 'vue';
import { useQuickAccessFavoritesExternalDrop } from '../use-quick-access-favorites-drop';

const {
  setFavoritePathsMock,
  dragDrop,
  directoryPaths,
} = vi.hoisted(() => ({
  setFavoritePathsMock: vi.fn(),
  dragDrop: { emit: null as unknown as (payload: unknown) => void },
  directoryPaths: new Set<string>(),
}));

vi.mock('@tauri-apps/api/webview', () => ({
  getCurrentWebview: () => ({
    onDragDropEvent: async (listener: (event: { payload: unknown }) => void) => {
      dragDrop.emit = payload => listener({ payload });

      return () => {};
    },
  }),
}));

vi.mock('@/stores/runtime/drop-overlay', async () => {
  const { defineStore } = await import('pinia');
  const { ref: vueRef } = await import('vue');

  return {
    useDropOverlayStore: defineStore('drop-overlay-test', () => ({
      isBackgroundManagerOpen: vueRef(false),
    })),
  };
});

vi.mock('@/stores/storage/user-stats', () => ({
  useUserStatsStore: () => ({
    setFavoritePaths: setFavoritePathsMock,
  }),
}));

vi.mock('@/utils/copy-move-operation', () => ({
  resolveSourcePathIsDir: async (paths: string[]) => paths.map(path => directoryPaths.has(path)),
}));

enableAutoUnmount(afterEach);

const panelRect = new DOMRect(10, 100, 200, 300);
const insidePanel = {
  x: 40,
  y: 160,
};
const outsidePanel = {
  x: 500,
  y: 160,
};

async function mountDropZone() {
  let zone!: ReturnType<typeof useQuickAccessFavoritesExternalDrop>;
  const element = document.createElement('div');
  element.getBoundingClientRect = () => panelRect;
  mount(defineComponent({
    setup() {
      zone = useQuickAccessFavoritesExternalDrop(ref(element));

      return () => h('div');
    },
  }));
  await flushPromises();

  return zone;
}

describe('useQuickAccessFavoritesExternalDrop', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
    directoryPaths.clear();
  });

  it('tracks external drag over the favorites panel', async () => {
    const zone = await mountDropZone();

    dragDrop.emit({
      type: 'enter',
      paths: ['C:/Folder'],
      position: insidePanel,
    });
    expect(zone.isExternalDragOver.value).toBe(true);

    dragDrop.emit({
      type: 'over',
      position: outsidePanel,
    });
    expect(zone.isExternalDragOver.value).toBe(false);

    dragDrop.emit({
      type: 'over',
      position: insidePanel,
    });
    expect(zone.isExternalDragOver.value).toBe(true);

    dragDrop.emit({ type: 'leave' });
    expect(zone.isExternalDragOver.value).toBe(false);
  });

  it('adds only dropped folders to favorites', async () => {
    const zone = await mountDropZone();
    directoryPaths.add('C:/Folder');

    dragDrop.emit({
      type: 'enter',
      paths: ['C:/Folder', 'C:/file.txt'],
      position: insidePanel,
    });
    dragDrop.emit({
      type: 'drop',
      paths: ['C:/Folder', 'C:/file.txt'],
      position: insidePanel,
    });
    await flushPromises();

    expect(setFavoritePathsMock).toHaveBeenCalledWith(['C:/Folder'], true);
    expect(zone.isExternalDragOver.value).toBe(false);
  });

  it('ignores drops outside the favorites panel', async () => {
    const zone = await mountDropZone();
    directoryPaths.add('C:/Folder');

    dragDrop.emit({
      type: 'enter',
      paths: ['C:/Folder'],
      position: insidePanel,
    });
    dragDrop.emit({
      type: 'drop',
      paths: ['C:/Folder'],
      position: outsidePanel,
    });
    await flushPromises();

    expect(setFavoritePathsMock).not.toHaveBeenCalled();
    expect(zone.isExternalDragOver.value).toBe(false);
  });
});
