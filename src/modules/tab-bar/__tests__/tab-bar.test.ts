// SPDX-License-Identifier: GPL-3.0-or-later
// License: GNU GPLv3 or later. See the license file in the project root for more information.

import { reactive, nextTick } from 'vue';
import {
  afterEach, beforeEach, describe, expect, it, vi,
} from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import type { Tab, TabGroup } from '@/types/workspaces';

type MutableWorkspace = {
  tabGroups: TabGroup[];
  currentTabGroupIndex: number;
  currentTabIndex: number;
};

const workspacesStore = reactive({
  currentWorkspace: null as MutableWorkspace | null,
  currentTabGroup: null as TabGroup | null,
  openNewTabGroup: vi.fn(),
  closeTabGroup: vi.fn(),
  setTabs: vi.fn(),
  openTabGroup: vi.fn<(...args: [TabGroup, { preload: boolean }]) => Promise<void>>(() => Promise.resolve()),
});

vi.mock('@/stores/storage/workspaces', () => ({
  useWorkspacesStore: () => workspacesStore,
}));

vi.mock('@/stores/runtime/shortcuts', () => ({
  useShortcutsStore: () => ({
    getShortcutLabel: (id: string) => `key:${id}`,
  }),
}));

vi.mock('@/stores/storage/user-settings', () => ({
  useUserSettingsStore: () => ({
    userSettings: {
      preventDropdownCloseFocusReturn: false,
    },
  }),
}));

vi.mock('@/modules/home/composables/use-user-directories', async () => {
  const { h, ref } = await import('vue');
  const DirectoryIcon = { render: () => h('span', { class: 'directory-icon-stub' }) };

  return {
    getDirectoryIconComponent: () => DirectoryIcon,
    useUserDirectories: () => ({ userDirectories: ref([]) }),
  };
});

vi.mock('vue-i18n', () => ({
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

vi.mock('../tab/tab.vue', () => ({
  default: {
    props: {
      tabGroup: {
        type: Array,
        required: true,
      },
      previewEnabled: Boolean,
      userDirectories: Array,
    },
    emits: ['close-tab'],
    template: '<div class="tab">{{ tabGroup[0]?.id }}</div>',
  },
}));

vi.mock('../tab-draggable/tab-draggable.vue', () => ({
  default: {
    props: {
      items: {
        type: Array,
        required: true,
      },
      draggableBgColorVar: String,
      parentSelector: String,
    },
    emits: ['set', 'drag-start', 'drag-end'],
    template: `
      <div class="tab-draggable-stub">
        <template v-for="(item, index) in items" :key="index">
          <slot name="item" :item="item" />
        </template>
      </div>
    `,
  },
}));

import TabBar from '../tab-bar.vue';

function makeTab(id: string): Tab {
  return {
    id,
    name: `Tab ${id}`,
    path: `/projects/Tab ${id}`,
    type: 'directory',
    paneWidth: 100,
    filterQuery: '',
    dirEntries: [],
    selectedDirEntries: [],
  };
}

function makeTabGroups(count: number): TabGroup[] {
  return Array.from({ length: count }, (_, index) => [makeTab(String(index + 1))]);
}

function setMetrics(container: HTMLElement, {
  scrollLeft = 0,
  clientWidth = 0,
  scrollWidth = 0,
}: {
  scrollLeft?: number;
  clientWidth?: number;
  scrollWidth?: number;
}) {
  Object.defineProperty(container, 'clientWidth', {
    configurable: true,
    value: clientWidth,
  });
  Object.defineProperty(container, 'scrollWidth', {
    configurable: true,
    value: scrollWidth,
  });
  container.scrollLeft = scrollLeft;
}

async function applyMetrics(wrapper: VueWrapper, metrics: Parameters<typeof setMetrics>[1]) {
  const container = wrapper.get('.tab-bar__base-container');
  setMetrics(container.element as HTMLElement, metrics);
  await container.trigger('scroll');
  await nextTick();
}

function mountTabBar() {
  return mount(TabBar, {
    props: {
      teleportTarget: '',
    },
    attachTo: document.body,
  });
}

function pointerEvent(type: string, clientX: number, pointerId = 1) {
  const event = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    button: 0,
    clientX,
  });
  Object.defineProperty(event, 'pointerId', { value: pointerId });
  return event;
}

describe('tab bar overflow controls', () => {
  beforeEach(() => {
    vi.stubGlobal('ResizeObserver', class {
      observe() {}
      unobserve() {}
      disconnect() {}
    });

    const tabGroups = makeTabGroups(3);
    workspacesStore.currentWorkspace = {
      tabGroups,
      currentTabGroupIndex: 0,
      currentTabIndex: 0,
    };
    workspacesStore.currentTabGroup = tabGroups[0] ?? null;
    workspacesStore.openNewTabGroup.mockReset();
    workspacesStore.closeTabGroup.mockReset();
    workspacesStore.setTabs.mockReset();
    workspacesStore.openTabGroup.mockClear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    document.body.replaceChildren();
  });

  it('hides arrows, thumb and tab list when every tab fits', async () => {
    const wrapper = mountTabBar();

    try {
      await applyMetrics(wrapper, {
        clientWidth: 300,
        scrollWidth: 300,
      });

      expect(wrapper.find('.tab-bar__scroll-button--left').exists()).toBe(false);
      expect(wrapper.find('.tab-bar__scroll-button--right').exists()).toBe(false);
      expect(wrapper.find('.tab-bar__tab-list-button').exists()).toBe(false);
      expect(wrapper.find('.tab-bar__scrollbar').exists()).toBe(false);
    }
    finally {
      wrapper.unmount();
    }
  });

  it('shows arrows, thumb and tab list on overflow and disables arrows at the edges', async () => {
    const wrapper = mountTabBar();

    try {
      await applyMetrics(wrapper, {
        clientWidth: 300,
        scrollWidth: 900,
        scrollLeft: 0,
      });

      const leftButton = wrapper.get('.tab-bar__scroll-button--left').element as HTMLButtonElement;
      const rightButton = wrapper.get('.tab-bar__scroll-button--right').element as HTMLButtonElement;
      expect(wrapper.find('.tab-bar__tab-list-button').exists()).toBe(true);
      expect(wrapper.find('.tab-bar__scrollbar').exists()).toBe(true);
      expect(wrapper.find('.tab-bar__scrollbar-thumb').attributes('style')).toContain('width:');
      expect(leftButton.disabled).toBe(true);
      expect(rightButton.disabled).toBe(false);

      await applyMetrics(wrapper, {
        clientWidth: 300,
        scrollWidth: 900,
        scrollLeft: 300,
      });
      expect(leftButton.disabled).toBe(false);
      expect(rightButton.disabled).toBe(false);

      await applyMetrics(wrapper, {
        clientWidth: 300,
        scrollWidth: 900,
        scrollLeft: 600,
      });
      expect(leftButton.disabled).toBe(false);
      expect(rightButton.disabled).toBe(true);
    }
    finally {
      wrapper.unmount();
    }
  });

  it('scrolls the strip by one page when arrows are clicked', async () => {
    const wrapper = mountTabBar();

    try {
      const container = wrapper.get('.tab-bar__base-container');
      const scrollTo = vi.fn();
      Object.defineProperty(container.element, 'scrollTo', {
        configurable: true,
        value: scrollTo,
      });
      await applyMetrics(wrapper, {
        clientWidth: 300,
        scrollWidth: 900,
        scrollLeft: 100,
      });

      await wrapper.get('.tab-bar__scroll-button--right').trigger('click');
      expect(scrollTo).toHaveBeenLastCalledWith({
        left: 340,
        behavior: 'instant',
      });

      await wrapper.get('.tab-bar__scroll-button--left').trigger('click');
      expect(scrollTo).toHaveBeenLastCalledWith({
        left: 0,
        behavior: 'instant',
      });
    }
    finally {
      wrapper.unmount();
    }
  });

  it('lists tabs by name and switches to the selected tab', async () => {
    const wrapper = mountTabBar();

    try {
      await applyMetrics(wrapper, {
        clientWidth: 300,
        scrollWidth: 900,
      });

      await wrapper.get('.tab-bar__tab-list-button').trigger('keydown', { key: 'Enter' });
      await flushPromises();

      const entries = [...document.querySelectorAll<HTMLElement>('.tab-bar__tab-list [role="menuitem"]')];
      expect(entries).toHaveLength(3);
      expect(entries[0].textContent).toContain('Tab 1');
      expect(entries[0].textContent).toContain('/projects/Tab 1');
      expect(entries[0].getAttribute('data-active')).toBe('true');
      expect(entries[1].getAttribute('data-active')).toBeNull();

      entries[1].dispatchEvent(new KeyboardEvent('keydown', {
        key: 'Enter',
        bubbles: true,
      }));
      await flushPromises();

      expect(workspacesStore.openTabGroup).toHaveBeenCalledWith(
        workspacesStore.currentWorkspace?.tabGroups[1],
        { preload: false },
      );
      expect(wrapper.get('.tab-bar__tab-list-button').attributes('aria-expanded')).toBe('false');
    }
    finally {
      wrapper.unmount();
    }
  });

  it('drags the scrollbar thumb and jumps by clicking the track', async () => {
    const wrapper = mountTabBar();

    try {
      await applyMetrics(wrapper, {
        clientWidth: 300,
        scrollWidth: 900,
        scrollLeft: 0,
      });

      const container = wrapper.get('.tab-bar__base-container').element as HTMLElement;
      const track = wrapper.get('.tab-bar__scrollbar').element as HTMLElement;
      const thumb = wrapper.get('.tab-bar__scrollbar-thumb').element as HTMLElement;
      Object.defineProperty(track, 'clientWidth', {
        configurable: true,
        value: 200,
      });
      Object.defineProperty(track, 'getBoundingClientRect', {
        configurable: true,
        value: () => ({
          left: 0,
          right: 200,
          top: 0,
          bottom: 12,
          width: 200,
          height: 12,
          x: 0,
          y: 0,
          toJSON: () => ({}),
        }),
      });
      Object.defineProperty(thumb, 'offsetWidth', {
        configurable: true,
        value: 50,
      });

      thumb.dispatchEvent(pointerEvent('pointerdown', 10));
      await nextTick();
      expect(thumb.classList.contains('tab-bar__scrollbar-thumb--dragging')).toBe(true);

      thumb.dispatchEvent(pointerEvent('pointermove', 85));
      await nextTick();
      expect(container.scrollLeft).toBe(300);

      thumb.dispatchEvent(pointerEvent('pointerup', 85));
      await nextTick();
      expect(thumb.classList.contains('tab-bar__scrollbar-thumb--dragging')).toBe(false);

      container.scrollLeft = 0;
      track.dispatchEvent(pointerEvent('pointerdown', 175));
      await nextTick();
      expect(container.scrollLeft).toBe(600);
    }
    finally {
      wrapper.unmount();
    }
  });
});
