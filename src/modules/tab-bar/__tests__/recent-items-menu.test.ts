// SPDX-License-Identifier: GPL-3.0-or-later
// License: GNU GPLv3 or later. See the license file in the project root for more information.

import { flushPromises, mount } from '@vue/test-utils';
import { reactive } from 'vue';
import {
  afterEach, beforeEach, describe, expect, it, vi,
} from 'vitest';
import RecentItemsMenu from '../recent-items-menu.vue';

const stats = vi.hoisted(() => ({
  recentFiles: ['/alpha/notes.txt', '/beta/notes.txt'],
  recentFolders: ['/data/photos', '/data/music'],
  isRecentPinned: vi.fn(),
  setRecentPinned: vi.fn(),
}));

vi.mock('@/stores/storage/user-stats', () => ({ useUserStatsStore: () => stats }));
vi.mock('@/stores/storage/user-settings', () => ({ useUserSettingsStore: () => ({ userSettings: {} }) }));
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string) => key }) }));

describe('tab bar recent items', () => {
  beforeEach(() => {
    const pins = reactive(new Set<string>());
    stats.isRecentPinned.mockImplementation((path: string) => pins.has(path));
    stats.setRecentPinned.mockReset().mockImplementation((path: string, pinned: boolean) => {
      if (pinned) pins.add(path);
      else pins.delete(path);
    });

    vi.stubGlobal('ResizeObserver', class {
      observe() {}
      unobserve() {}
      disconnect() {}
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    document.body.replaceChildren();
  });

  it.each(['file', 'folder'] as const)('selects the exact %s path from the keyboard-opened dropdown', async (kind) => {
    const wrapper = mount(RecentItemsMenu, {
      props: { kind },
      attachTo: document.body,
    });

    try {
      const button = wrapper.get('button');
      expect(button.attributes('aria-label')).toBe(kind === 'file' ? 'tabs.recentFiles' : 'tabs.recentFolders');
      await button.trigger('keydown', { key: 'Enter' });
      await flushPromises();
      const entries = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')];
      const paths = kind === 'file' ? stats.recentFiles : stats.recentFolders;
      expect(entries.map(entry => entry.title)).toEqual(paths);
      expect(entries.map(entry => entry.querySelector('.recent-items__parent')?.textContent))
        .toEqual(kind === 'file' ? ['/alpha', '/beta'] : ['/data', '/data']);

      entries.at(-1)!.dispatchEvent(new KeyboardEvent('keydown', {
        key: 'Enter',
        bubbles: true,
      }));
      await flushPromises();
      expect(wrapper.emitted('open')).toEqual([[paths.at(-1)]]);
      expect(button.attributes('aria-expanded')).toBe('false');
    }
    finally {
      wrapper.unmount();
    }
  });

  it.each(['file', 'folder'] as const)('pins and unpins a %s without opening it', async (kind) => {
    const wrapper = mount(RecentItemsMenu, {
      props: { kind },
      attachTo: document.body,
    });
    const paths = kind === 'file' ? stats.recentFiles : stats.recentFolders;

    function rows() {
      return [...document.querySelectorAll<HTMLElement>('.recent-items__menu [role="menuitem"]')];
    }

    async function chooseAction(row: HTMLElement, label: string) {
      row.dispatchEvent(new MouseEvent('contextmenu', {
        bubbles: true,
        button: 2,
        cancelable: true,
      }));
      await flushPromises();
      const action = document.querySelector<HTMLElement>('.sigma-ui-context-menu-item');
      expect(action?.textContent).toContain(label);
      action!.click();
      await flushPromises();
    }

    try {
      await wrapper.get('button').trigger('keydown', { key: 'Enter' });
      await flushPromises();
      await chooseAction(rows()[1], 'fileBrowser.actions.pinToTop');
      expect(stats.setRecentPinned).toHaveBeenCalledWith(paths[1], true);
      expect(rows().map(row => row.title)).toEqual([paths[1], paths[0]]);
      expect(rows()[0].closest('[data-pinned]')).not.toBeNull();
      expect(rows()[1].closest('[data-pinned]')).toBeNull();
      await chooseAction(rows()[1], 'fileBrowser.actions.pinToTop');
      expect(document.querySelectorAll('.recent-items__menu [data-pinned]')).toHaveLength(1);
      expect(document.querySelectorAll('.recent-items__menu [data-pinned] [role="menuitem"]')).toHaveLength(2);
      await chooseAction(rows()[0], 'fileBrowser.actions.unpin');
      await chooseAction(rows()[0], 'fileBrowser.actions.unpin');
      expect(stats.setRecentPinned).toHaveBeenCalledWith(paths[1], false);
      expect(rows().map(row => row.title)).toEqual(paths);
      expect(document.querySelector('[data-pinned]')).toBeNull();
      expect(wrapper.emitted('open')).toBeUndefined();
      rows()[0].click();
      await flushPromises();
      expect(wrapper.emitted('open')).toEqual([[paths[0]]]);
      expect(wrapper.get('button').attributes('aria-expanded')).toBe('false');
    }
    finally {
      wrapper.unmount();
    }
  });
});
