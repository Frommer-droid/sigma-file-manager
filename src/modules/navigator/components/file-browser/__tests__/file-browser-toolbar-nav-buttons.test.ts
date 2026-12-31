// SPDX-License-Identifier: GPL-3.0-or-later
// License: GNU GPLv3 or later. See the license file in the project root for more information.
// Copyright © 2021 - present Aleksey Hoffman. All rights reserved.

import { describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';

vi.mock('vue-i18n', async importOriginal => ({
  ...await importOriginal<typeof import('vue-i18n')>(),
  useI18n: () => ({
    t: (key: string) => key,
  }),
}));

vi.mock('@/stores/runtime/shortcuts', () => ({
  useShortcutsStore: () => ({
    getShortcutLabel: (id: string) => id,
  }),
}));

vi.mock('@/composables/use-text-direction', () => ({
  useTextDirection: () => ({
    isRtl: { value: false },
    inlineEndSide: { value: 'left' },
  }),
}));

vi.mock('@/components/ui/button', () => ({
  Button: {
    inheritAttrs: false,
    emits: ['click'],
    template: '<button v-bind="$attrs" @click="$emit(\'click\')"><slot /></button>',
  },
}));

vi.mock('@/components/ui/tooltip', () => ({
  Tooltip: { template: '<div><slot /></div>' },
  TooltipTrigger: { template: '<slot />' },
  TooltipContent: { template: '<div class="tooltip-content"><slot /></div>' },
}));

vi.mock('@/components/ui/context-menu', () => ({
  ContextMenuShortcut: { template: '<span class="shortcut"><slot /></span>' },
}));

vi.mock('@/components/ui/dropdown-menu', () => ({
  DropdownMenu: { template: '<div><slot /></div>' },
  DropdownMenuTrigger: { template: '<slot />' },
  DropdownMenuContent: { template: '<div class="dropdown-content"><slot /></div>' },
  DropdownMenuItem: {
    inheritAttrs: false,
    emits: ['click'],
    template: '<button v-bind="$attrs" @click="$emit(\'click\')"><slot /></button>',
  },
  DropdownMenuSeparator: { template: '<span class="separator" />' },
}));

import FileBrowserToolbarNavButtons from '../file-browser-toolbar-nav-buttons.vue';

function mountNavButtons() {
  return mount(FileBrowserToolbarNavButtons, {
    props: {
      canGoBack: false,
      canGoForward: false,
      canCreateItems: true,
    },
  });
}

describe('file browser toolbar nav buttons', () => {
  it('shows the Locations home button after the navigation history buttons', () => {
    const wrapper = mountNavButtons();
    const buttons = wrapper.findAll('.file-browser-toolbar-nav-buttons--expanded button');

    expect(buttons).toHaveLength(3);
    expect(buttons[0]?.find('.file-browser-toolbar-nav-buttons__icon').exists()).toBe(true);
    expect(buttons[1]?.find('.file-browser-toolbar-nav-buttons__icon').exists()).toBe(true);
    expect(buttons[2]?.attributes('data-action')).toBe('open-locations');
    expect(buttons[2]?.attributes('aria-label')).toBe('drives.openLocations');
    expect(wrapper.get('.file-browser-toolbar-nav-buttons--expanded [data-action="open-locations"]').find('svg').exists()).toBe(true);
  });

  it('emits openLocations from the toolbar button and the compact menu item', async () => {
    const wrapper = mountNavButtons();

    await wrapper.get('[data-action="open-locations"]').trigger('click');
    await wrapper.get('[data-action="open-locations-menu"]').trigger('click');

    expect(wrapper.emitted('openLocations')).toEqual([[], []]);
  });
});
