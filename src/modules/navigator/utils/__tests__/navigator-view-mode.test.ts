// SPDX-License-Identifier: GPL-3.0-or-later
// License: GNU GPLv3 or later. See the license file in the project root for more information.
// Copyright © 2021 - present Aleksey Hoffman. All rights reserved.

import { describe, expect, it } from 'vitest';
import {
  NAVIGATOR_VIEW_MODES,
  getDefaultNavigatorViewForLayout,
  getLayoutForNavigatorView,
  getNavigatorGridViewMetrics,
  isNavigatorViewMode,
  resolveNavigatorViewForLayout,
} from '@/modules/navigator/utils/navigator-view-mode';

describe('navigator view modes', () => {
  it('keeps the three display modes in toolbar order', () => {
    expect(NAVIGATOR_VIEW_MODES).toEqual([
      'thumbnails',
      'list',
      'table',
    ]);
    expect(NAVIGATOR_VIEW_MODES.every(isNavigatorViewMode)).toBe(true);
    expect(isNavigatorViewMode('large-icons')).toBe(false);
    expect(isNavigatorViewMode('small-icons')).toBe(false);
    expect(isNavigatorViewMode('grid')).toBe(false);
    expect(isNavigatorViewMode(undefined)).toBe(false);
  });

  it('maps each view to its base layout and default', () => {
    expect(getLayoutForNavigatorView('thumbnails')).toBe('grid');
    expect(getLayoutForNavigatorView('table')).toBe('list');
    expect(getLayoutForNavigatorView('list')).toBe('list');
    expect(getDefaultNavigatorViewForLayout('grid')).toBe('thumbnails');
    expect(getDefaultNavigatorViewForLayout('list')).toBe('table');
  });

  it('falls back to thumbnails for removed icon views and rejects mismatched layouts', () => {
    expect(resolveNavigatorViewForLayout('large-icons', 'grid')).toBe('thumbnails');
    expect(resolveNavigatorViewForLayout('small-icons', 'grid')).toBe('thumbnails');
    expect(resolveNavigatorViewForLayout('list', 'list')).toBe('list');
    expect(resolveNavigatorViewForLayout('list', 'grid')).toBe('thumbnails');
    expect(resolveNavigatorViewForLayout(undefined, 'grid')).toBe('thumbnails');
    expect(resolveNavigatorViewForLayout('unknown', 'list')).toBe('table');
    expect(resolveNavigatorViewForLayout('thumbnails', 'grid', 'thumbnails')).toBe('thumbnails');
    expect(resolveNavigatorViewForLayout(undefined, 'list', 'table')).toBe('table');
    expect(resolveNavigatorViewForLayout('table', 'grid')).toBe('thumbnails');
  });

  it('uses the thumbnail grid metrics', () => {
    expect(getNavigatorGridViewMetrics()).toEqual({
      minColumnWidth: 170,
      fileHeight: 120,
      dirHeight: 52,
    });
  });
});
