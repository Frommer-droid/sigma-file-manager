// SPDX-License-Identifier: GPL-3.0-or-later
// License: GNU GPLv3 or later. See the license file in the project root for more information.
// Copyright © 2021 - present Aleksey Hoffman. All rights reserved.

import { reactive } from 'vue';
import { mount } from '@vue/test-utils';
import {
  beforeEach, describe, expect, it, vi,
} from 'vitest';

const fileActions = reactive({
  hasActivePane: true,
  hasSelection: false,
  canPaste: false,
  canGoUp: false,
  isLoading: false,
  run: vi.fn(),
});

const workspacesStore = reactive({
  currentWorkspace: {
    tabGroups: [[], [], []] as unknown[][],
    currentTabGroupIndex: 1,
    currentTabIndex: 0,
  } as {
    tabGroups: unknown[][];
    currentTabGroupIndex: number;
    currentTabIndex: number;
  } | null,
  closeOtherTabGroups: vi.fn(),
  closeTabGroupsToLeft: vi.fn(),
  closeTabGroupsToRight: vi.fn(),
});

vi.mock('@/stores/runtime/navigator-file-actions', () => ({
  useNavigatorFileActionsStore: () => fileActions,
}));

vi.mock('@/stores/storage/workspaces', () => ({
  useWorkspacesStore: () => workspacesStore,
}));

vi.mock('@/stores/runtime/shortcuts', () => ({
  useShortcutsStore: () => ({
    getShortcutLabel: (id: string) => `key:${id}`,
  }),
}));

vi.mock('vue-i18n', async importOriginal => ({
  ...await importOriginal<typeof import('vue-i18n')>(),
  useI18n: () => ({
    t: (key: string) => key,
  }),
}));

vi.mock('@/components/ui/tooltip', () => ({
  Tooltip: { template: '<div><slot /></div>' },
  TooltipTrigger: {
    inheritAttrs: false,
    template: '<slot />',
  },
  TooltipContent: { template: '<div class="tooltip-content"><slot /></div>' },
}));

vi.mock('@/components/ui/context-menu', () => ({
  ContextMenuShortcut: { template: '<span class="shortcut"><slot /></span>' },
}));

vi.mock('@/modules/tab-bar', () => ({
  RecentItemsMenu: {
    props: {
      kind: {
        type: String,
        required: true,
      },
    },
    emits: ['open'],
    template: `
      <button
        class="recent-items__trigger"
        :data-kind="kind"
        @click="$emit('open', kind === 'file' ? '/recent/file.txt' : '/recent/folder')"
      />
    `,
  },
}));

import NavigatorActionsBar from '../navigator-actions-bar.vue';

function mountBar(activeView = 'table') {
  return mount(NavigatorActionsBar, {
    props: {
      activeView: activeView as never,
    },
    slots: {
      'file-browser-actions': '<div class="file-browser-slot-content">slot</div>',
    },
  });
}

describe('navigator actions bar', () => {
  beforeEach(() => {
    fileActions.hasActivePane = true;
    fileActions.hasSelection = false;
    fileActions.canPaste = false;
    fileActions.canGoUp = false;
    fileActions.isLoading = false;
    fileActions.run.mockReset();
    workspacesStore.currentWorkspace = {
      tabGroups: [[], [], []],
      currentTabGroupIndex: 1,
      currentTabIndex: 0,
    };
    workspacesStore.closeOtherTabGroups.mockReset();
    workspacesStore.closeTabGroupsToLeft.mockReset();
    workspacesStore.closeTabGroupsToRight.mockReset();
  });

  it('places all button groups in the requested order with separators between them', () => {
    const wrapper = mountBar();
    const content = wrapper.get('.navigator-actions-bar__content');

    expect(content.findAll('[data-action]').map(button => button.attributes('data-action'))).toEqual([
      'up',
      'rename',
      'copy',
      'cut',
      'paste',
      'delete',
      'properties',
      'refresh',
      'select-all',
      'invert-selection',
      'clear-selection',
      'close-other-tabs',
      'close-tabs-left',
      'close-tabs-right',
      'copy-path',
      'copy-name',
    ]);
    expect(content.findAll('[data-view]').map(button => button.attributes('data-view'))).toEqual([
      'thumbnails',
      'list',
      'table',
    ]);
    expect(content.findAll('.navigator-actions-bar__separator')).toHaveLength(7);

    const children = [...content.element.children];
    const classes = children.map(child => child.className);
    expect(classes[0]).toContain('navigator-actions-bar__group');
    expect(classes[1]).toContain('navigator-actions-bar__separator');
    expect(classes[3]).toContain('navigator-actions-bar__separator');
    expect(classes[5]).toContain('navigator-actions-bar__separator');
    expect(classes[7]).toContain('navigator-actions-bar__separator');
    expect(classes[8]).toContain('navigator-actions-bar__file-browser-actions');
    expect(wrapper.find('.navigator-actions-bar__file-browser-actions .file-browser-slot-content').exists()).toBe(true);
    expect(classes[9]).toContain('navigator-actions-bar__separator');
    expect(classes[10]).toContain('navigator-actions-bar__group');
    expect(classes[11]).toContain('navigator-actions-bar__separator');
    expect(classes[12]).toContain('navigator-actions-bar__group');
    expect(classes[13]).toContain('navigator-actions-bar__separator');
    expect(classes[14]).toContain('navigator-actions-bar__recent');

    expect(wrapper.findAll('.navigator-actions-bar__recent .recent-items__trigger')
      .map(button => button.attributes('data-kind'))).toEqual(['file', 'folder']);
  });

  it('disables actions that need a selection or an upper folder', async () => {
    const wrapper = mountBar();

    function findAction(name: string) {
      return wrapper.get(`[data-action="${name}"]`);
    }

    expect(findAction('up').attributes('disabled')).toBeDefined();
    expect(findAction('rename').attributes('disabled')).toBeDefined();
    expect(findAction('paste').attributes('disabled')).toBeDefined();
    expect(findAction('select-all').attributes('disabled')).toBeUndefined();
    expect(findAction('clear-selection').attributes('disabled')).toBeDefined();

    fileActions.hasSelection = true;
    fileActions.canPaste = true;
    fileActions.canGoUp = true;
    await wrapper.vm.$nextTick();

    expect(findAction('up').attributes('disabled')).toBeUndefined();
    expect(findAction('rename').attributes('disabled')).toBeUndefined();
    expect(findAction('paste').attributes('disabled')).toBeUndefined();
    expect(findAction('clear-selection').attributes('disabled')).toBeUndefined();
  });

  it('disables tab and copy buttons when their action is not available', async () => {
    const wrapper = mountBar();

    expect(wrapper.get('[data-action="copy-path"]').attributes('disabled')).toBeDefined();
    expect(wrapper.get('[data-action="copy-name"]').attributes('disabled')).toBeDefined();
    expect(wrapper.get('[data-action="close-other-tabs"]').attributes('disabled')).toBeUndefined();
    expect(wrapper.get('[data-action="close-tabs-left"]').attributes('disabled')).toBeUndefined();
    expect(wrapper.get('[data-action="close-tabs-right"]').attributes('disabled')).toBeUndefined();

    fileActions.hasSelection = true;
    workspacesStore.currentWorkspace = {
      tabGroups: [[], [], []],
      currentTabGroupIndex: 0,
      currentTabIndex: 0,
    };
    await wrapper.vm.$nextTick();

    expect(wrapper.get('[data-action="copy-path"]').attributes('disabled')).toBeUndefined();
    expect(wrapper.get('[data-action="copy-name"]').attributes('disabled')).toBeUndefined();
    expect(wrapper.get('[data-action="close-tabs-left"]').attributes('disabled')).toBeDefined();
    expect(wrapper.get('[data-action="close-tabs-right"]').attributes('disabled')).toBeUndefined();

    workspacesStore.currentWorkspace = {
      tabGroups: [[]],
      currentTabGroupIndex: 0,
      currentTabIndex: 0,
    };
    await wrapper.vm.$nextTick();

    expect(wrapper.get('[data-action="close-other-tabs"]').attributes('disabled')).toBeDefined();
    expect(wrapper.get('[data-action="close-tabs-right"]').attributes('disabled')).toBeDefined();
  });

  it('runs tab closing and selected path/name copy actions', async () => {
    fileActions.hasSelection = true;
    const wrapper = mountBar();

    await wrapper.get('[data-action="close-other-tabs"]').trigger('click');
    await wrapper.get('[data-action="close-tabs-left"]').trigger('click');
    await wrapper.get('[data-action="close-tabs-right"]').trigger('click');
    await wrapper.get('[data-action="copy-path"]').trigger('click');
    await wrapper.get('[data-action="copy-name"]').trigger('click');

    expect(workspacesStore.closeOtherTabGroups).toHaveBeenCalledTimes(1);
    expect(workspacesStore.closeTabGroupsToLeft).toHaveBeenCalledTimes(1);
    expect(workspacesStore.closeTabGroupsToRight).toHaveBeenCalledTimes(1);
    expect(fileActions.run.mock.calls.map(call => call[0])).toEqual([
      'copyPath',
      'copyName',
    ]);
  });

  it('runs file actions and emits view and recent selections', async () => {
    fileActions.hasSelection = true;
    fileActions.canGoUp = true;
    const wrapper = mountBar('table');

    expect(wrapper.get('[data-view="table"]').attributes('aria-pressed')).toBe('true');
    expect(wrapper.get('[data-view="table"]').attributes('data-view')).toBe('table');

    await wrapper.get('[data-action="up"]').trigger('click');
    await wrapper.get('[data-action="rename"]').trigger('click');
    await wrapper.get('[data-action="refresh"]').trigger('click');
    await wrapper.get('[data-action="select-all"]').trigger('click');
    await wrapper.get('[data-action="invert-selection"]').trigger('click');
    await wrapper.get('[data-action="clear-selection"]').trigger('click');

    expect(fileActions.run.mock.calls.map(call => call[0])).toEqual([
      'goUp',
      'rename',
      'refresh',
      'selectAll',
      'invertSelection',
      'clearSelection',
    ]);

    await wrapper.get('[data-view="list"]').trigger('click');
    expect(wrapper.emitted('selectView')).toEqual([['list']]);

    const recentButtons = wrapper.findAll('.recent-items__trigger');
    await recentButtons[0].trigger('click');
    await recentButtons[1].trigger('click');
    expect(wrapper.emitted('openRecent')).toEqual([
      ['/recent/file.txt', true],
      ['/recent/folder', false],
    ]);
  });
});
