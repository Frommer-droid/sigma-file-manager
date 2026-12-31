// SPDX-License-Identifier: GPL-3.0-or-later
// License: GNU GPLv3 or later. See the license file in the project root for more information.
// Copyright © 2021 - present Aleksey Hoffman. All rights reserved.

import {
  beforeEach, describe, expect, it, vi,
} from 'vitest';
import { nextTick, type Ref } from 'vue';
import { mount } from '@vue/test-utils';

const state = vi.hoisted(() => ({
  autoFitEnabled: null as Ref<boolean> | null,
  currentPath: null as Ref<string> | null,
}));

vi.mock('vue-i18n', async importOriginal => ({
  ...await importOriginal<typeof import('vue-i18n')>(),
  useI18n: () => ({
    t: (key: string) => key,
  }),
}));

vi.mock('@/stores/storage/user-settings', () => ({
  useUserSettingsStore: () => ({
    userSettings: {
      navigator: {
        listColumnFillWidth: true,
      },
    },
  }),
}));

vi.mock('reka-ui', () => ({
  ScrollAreaRoot: { template: '<div class="scroll-area-root"><slot /></div>' },
  ScrollAreaViewport: { template: '<div class="scroll-area-viewport"><slot /></div>' },
  ScrollAreaCorner: { template: '<div />' },
}));

vi.mock('@/components/ui/scroll-area', () => ({
  ScrollBar: {
    props: {
      orientation: {
        type: String,
        required: true,
      },
    },
    template: '<div class="scrollbar-stub" :data-orientation="orientation" />',
  },
}));

vi.mock('../file-browser-list-header.vue', () => ({
  default: { template: '<div class="header-stub" />' },
}));

vi.mock('../file-browser-content-body.vue', () => ({
  default: { template: '<div class="content-body-stub" />' },
}));

vi.mock('../composables/use-file-browser-list-columns', async () => {
  const { computed, ref } = await import('vue');
  const autoFitEnabled = ref(true);
  state.autoFitEnabled = autoFitEnabled;

  return {
    useFileBrowserListColumns: () => ({
      listColumnsTemplate: computed(() => 'minmax(0, 1fr)'),
      setScrollViewportElement: vi.fn(),
      autoFitEnabled,
    }),
  };
});

vi.mock('../composables/use-file-browser-context', async () => {
  const { computed, ref } = await import('vue');
  const currentPath = ref('C:/');
  state.currentPath = currentPath;

  return {
    useFileBrowserContext: () => ({
      currentPath: computed(() => currentPath.value),
      isLoading: ref(false),
      error: ref(null),
      isDirectoryEmpty: ref(false),
      increaseFileViewGaps: computed(() => false),
      virtualRows: computed(() => []),
      handleVirtualScroll: vi.fn(),
      setScrollViewportRef: vi.fn(),
      entries: computed(() => []),
    }),
  };
});

import FileBrowserContent from '../file-browser-content.vue';

function mountContent(options: {
  layout?: 'list' | 'grid';
  view?: 'table' | 'list' | 'thumbnails';
} = {}) {
  return mount(FileBrowserContent, {
    props: {
      layout: options.layout ?? 'list',
      view: options.view ?? 'table',
    },
  });
}

function hasHorizontalScrollbar(wrapper: ReturnType<typeof mountContent>): boolean {
  return wrapper.find('.scrollbar-stub[data-orientation="horizontal"]').exists();
}

function hasVerticalScrollbar(wrapper: ReturnType<typeof mountContent>): boolean {
  return wrapper.find('.scrollbar-stub[data-orientation="vertical"]').exists();
}

describe('file browser content scroll areas', () => {
  beforeEach(() => {
    if (!state.autoFitEnabled || !state.currentPath) {
      throw new Error('file browser content test state was not created');
    }

    state.autoFitEnabled.value = true;
    state.currentPath.value = 'C:/';
  });

  it('hides the horizontal scrollbar in auto-fit table view but keeps the vertical one', () => {
    const wrapper = mountContent({
      layout: 'list',
      view: 'table',
    });

    expect(wrapper.get('.file-browser__content').classes()).toContain('file-browser__content--horizontal-scroll-hidden');
    expect(hasHorizontalScrollbar(wrapper)).toBe(false);
    expect(hasVerticalScrollbar(wrapper)).toBe(true);
  });

  it('shows the horizontal scrollbar when auto-fit is off', async () => {
    const wrapper = mountContent({
      layout: 'list',
      view: 'table',
    });

    state.autoFitEnabled!.value = false;
    await nextTick();

    expect(wrapper.get('.file-browser__content').classes()).not.toContain('file-browser__content--horizontal-scroll-hidden');
    expect(hasHorizontalScrollbar(wrapper)).toBe(true);
    expect(hasVerticalScrollbar(wrapper)).toBe(true);
  });

  it('keeps the vertical scrollbar when switching from thumbnails to an auto-fit table', async () => {
    const wrapper = mountContent({
      layout: 'grid',
      view: 'thumbnails',
    });

    expect(hasVerticalScrollbar(wrapper)).toBe(true);

    await wrapper.setProps({
      layout: 'list',
      view: 'table',
    });

    expect(wrapper.get('.file-browser__content').classes()).toContain('file-browser__content--horizontal-scroll-hidden');
    expect(hasHorizontalScrollbar(wrapper)).toBe(false);
    expect(hasVerticalScrollbar(wrapper)).toBe(true);
  });

  it('hides the horizontal scrollbar in compact list and locations views', async () => {
    const wrapper = mountContent({
      layout: 'list',
      view: 'table',
    });
    state.autoFitEnabled!.value = false;
    await nextTick();

    await wrapper.setProps({ view: 'list' });
    expect(wrapper.get('.file-browser__content').classes()).toContain('file-browser__content--horizontal-scroll-hidden');
    expect(hasHorizontalScrollbar(wrapper)).toBe(false);
    expect(hasVerticalScrollbar(wrapper)).toBe(true);

    await wrapper.setProps({ view: 'table' });
    state.currentPath!.value = 'sfm://locations';
    await nextTick();
    expect(wrapper.get('.file-browser__content').classes()).toContain('file-browser__content--horizontal-scroll-hidden');
    expect(hasHorizontalScrollbar(wrapper)).toBe(false);
    expect(hasVerticalScrollbar(wrapper)).toBe(true);
  });
});
