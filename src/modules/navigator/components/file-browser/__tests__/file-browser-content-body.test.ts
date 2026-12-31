// SPDX-License-Identifier: GPL-3.0-or-later
// License: GNU GPLv3 or later. See the license file in the project root for more information.
// Copyright © 2021 - present Aleksey Hoffman. All rights reserved.

import {
  afterEach, beforeEach, describe, expect, it, vi,
} from 'vitest';
import { nextTick, ref, type Ref } from 'vue';
import { mount } from '@vue/test-utils';
import type { DirEntry } from '@/types/dir-entry';

interface ContextState {
  currentPath: Ref<string>;
  isLoading: Ref<boolean>;
  error: Ref<string | null>;
  isDirectoryEmpty: Ref<boolean>;
  contextMenu: Ref<{
    targetEntry: DirEntry | null;
    selectedEntries: DirEntry[];
  }>;
  navigateToParent: ReturnType<typeof vi.fn>;
  setEntriesContainerRef: ReturnType<typeof vi.fn>;
  handleBackgroundContextMenu: ReturnType<typeof vi.fn>;
}

const { holder } = vi.hoisted(() => ({
  holder: {
    current: null as unknown,
  },
}));

vi.mock('vue-i18n', async importOriginal => ({
  ...await importOriginal<typeof import('vue-i18n')>(),
  useI18n: () => ({
    t: (key: string) => key,
  }),
}));

vi.mock('@/components/ui/context-menu', async () => {
  const { defineComponent } = await import('vue');
  const SlotStub = defineComponent({
    template: '<div><slot /></div>',
  });

  return {
    ContextMenu: SlotStub,
    ContextMenuTrigger: SlotStub,
  };
});

vi.mock('@/components/ui/empty-state', () => ({
  EmptyState: {
    props: {
      title: String,
      description: String,
      icon: Object,
      bordered: Boolean,
    },
    template: '<div class="empty-state-stub">{{ title }}</div>',
  },
}));

vi.mock('../composables/use-file-browser-context', () => ({
  useFileBrowserContext: () => holder.current,
}));

vi.mock('../file-browser-context-menu.vue', () => ({
  default: { template: '<div class="context-menu-stub" />' },
}));

vi.mock('../file-browser-drives-view.vue', () => ({
  default: { template: '<div class="drives-stub" />' },
}));

vi.mock('../file-browser-grid-view.vue', () => ({
  default: {
    template: `
      <div class="grid-stub">
        <div class="grid-entry-stub" data-entry-path="C:/folder/file.txt" />
        <div class="file-browser-grid-view__section-bar-wrapper">
          <span class="grid-section-stub">Folders</span>
        </div>
        <div class="grid-empty-stub">empty area</div>
      </div>
    `,
  },
}));

vi.mock('../file-browser-list-view.vue', () => ({
  default: {
    template: `
      <div class="list-stub">
        <div class="list-entry-stub" data-entry-path="C:/folder/file.txt" />
        <div class="file-browser-list-view__section">
          <span class="list-section-stub">Folders</span>
        </div>
        <div class="list-empty-stub">empty area</div>
      </div>
    `,
  },
}));

vi.mock('../file-browser-loading.vue', () => ({
  default: { template: '<div class="file-browser-loading">loading</div>' },
}));

vi.mock('../file-browser-error.vue', () => ({
  default: { template: '<div class="file-browser-error">error</div>' },
}));

import FileBrowserContentBody from '../file-browser-content-body.vue';

function currentContext(): ContextState {
  return holder.current as ContextState;
}

function mountBody(options: { layout?: 'list' | 'grid' } = {}) {
  const host = document.createElement('div');
  host.className = 'file-browser__scroll-area-viewport';
  document.body.appendChild(host);

  return mount(FileBrowserContentBody, {
    props: {
      layout: options.layout ?? 'list',
    },
    attachTo: host,
  });
}

describe('file browser content body', () => {
  let wrapper: ReturnType<typeof mountBody> | null = null;

  beforeEach(() => {
    holder.current = {
      currentPath: ref('C:/folder'),
      isLoading: ref(false),
      error: ref<string | null>(null),
      isDirectoryEmpty: ref(false),
      contextMenu: ref({
        targetEntry: null,
        selectedEntries: [],
      }),
      navigateToParent: vi.fn().mockResolvedValue(undefined),
      setEntriesContainerRef: vi.fn(),
      handleBackgroundContextMenu: vi.fn(),
    } as ContextState;
  });

  afterEach(() => {
    wrapper?.unmount();
    wrapper = null;
    document.body.innerHTML = '';
  });

  it('goes to the parent directory on double-click in the empty area of a folder', async () => {
    wrapper = mountBody();
    const context = currentContext();

    await wrapper.get('.list-empty-stub').trigger('dblclick');
    expect(context.navigateToParent).toHaveBeenCalledTimes(1);

    await wrapper.get('.list-stub').trigger('dblclick');
    expect(context.navigateToParent).toHaveBeenCalledTimes(2);
  });

  it('does not go up on double-click on entries or section headers', async () => {
    wrapper = mountBody();
    const context = currentContext();

    await wrapper.get('.list-entry-stub').trigger('dblclick');
    await wrapper.get('.list-section-stub').trigger('dblclick');

    wrapper.unmount();
    wrapper = mountBody({ layout: 'grid' });

    await wrapper.get('.grid-entry-stub').trigger('dblclick');
    await wrapper.get('.grid-section-stub').trigger('dblclick');

    expect(context.navigateToParent).not.toHaveBeenCalled();
  });

  it('works in grid view and in an empty folder', async () => {
    wrapper = mountBody({ layout: 'grid' });
    const context = currentContext();

    await wrapper.get('.grid-empty-stub').trigger('dblclick');
    expect(context.navigateToParent).toHaveBeenCalledTimes(1);

    context.isDirectoryEmpty.value = true;
    await nextTick();

    await wrapper.get('.file-browser__empty-state-container').trigger('dblclick');
    expect(context.navigateToParent).toHaveBeenCalledTimes(2);
  });

  it('does not go up when loading or showing an error', async () => {
    wrapper = mountBody();
    const context = currentContext();

    context.isLoading.value = true;
    await nextTick();

    await wrapper.get('.file-browser-loading').trigger('dblclick');
    expect(context.navigateToParent).not.toHaveBeenCalled();

    context.isLoading.value = false;
    context.error.value = 'failed';
    await nextTick();

    await wrapper.get('.file-browser-error').trigger('dblclick');
    expect(context.navigateToParent).not.toHaveBeenCalled();
  });
});
