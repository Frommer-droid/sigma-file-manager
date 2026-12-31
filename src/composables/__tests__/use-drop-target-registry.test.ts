// SPDX-License-Identifier: GPL-3.0-or-later
// License: GNU GPLv3 or later. See the license file in the project root for more information.
// Copyright © 2021 - present Aleksey Hoffman. All rights reserved.

import {
  afterEach, describe, expect, it, vi,
} from 'vitest';
import { ref } from 'vue';
import type { DirEntry } from '@/types/dir-entry';
import {
  findItemDropTarget,
  registerItemDropTarget,
  type ItemDropTarget,
} from '../use-drop-target-registry';

const unregisters: (() => void)[] = [];
const items = [] as DirEntry[];

function createTarget(options: {
  x: number;
  y: number;
  priority?: number;
  onDrop?: (items: DirEntry[]) => void;
}): ItemDropTarget {
  const element = document.createElement('div');
  element.getBoundingClientRect = () => new DOMRect(options.x, options.y, 100, 30);

  return {
    elementRef: ref(element),
    priority: options.priority,
    canDrop: () => true,
    getLabel: () => '',
    onDrop: options.onDrop ?? vi.fn(),
  };
}

afterEach(() => {
  unregisters.splice(0).forEach(unregister => unregister());
});

describe('findItemDropTarget', () => {
  it('prefers a higher-priority target when targets overlap', () => {
    const panel = createTarget({
      x: 0,
      y: 100,
      priority: 0,
    });
    const category = createTarget({
      x: 20,
      y: 100,
      priority: 1,
    });

    unregisters.push(registerItemDropTarget(panel), registerItemDropTarget(category));

    expect(findItemDropTarget(items, 40, 110)).toBe(category);
    expect(findItemDropTarget(items, 5, 110)).toBe(panel);
    expect(findItemDropTarget(items, 500, 500)).toBeNull();
  });

  it('skips a target whose canDropAt rejects the pointer position', () => {
    const panel = createTarget({
      x: 0,
      y: 100,
    });
    panel.canDropAt = (_items, clientX) => clientX < 50;

    unregisters.push(registerItemDropTarget(panel));

    expect(findItemDropTarget(items, 40, 110)).toBe(panel);
    expect(findItemDropTarget(items, 60, 110)).toBeNull();
  });
});
