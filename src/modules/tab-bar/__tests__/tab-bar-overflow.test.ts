// SPDX-License-Identifier: GPL-3.0-or-later
// License: GNU GPLv3 or later. See the license file in the project root for more information.

import { describe, expect, it } from 'vitest';
import {
  getTabBarScrollLeftFromThumbDrag,
  getTabBarScrollLeftFromTrackPointer,
  getTabBarScrollStep,
  getTabBarScrollTarget,
  getTabBarScrollThumbMetrics,
} from '../tab-bar-overflow';

describe('tab bar overflow helpers', () => {
  it('scrolls by a page-sized step but not past the edges', () => {
    expect(getTabBarScrollStep(300)).toBe(240);
    expect(getTabBarScrollStep(50)).toBe(120);
    expect(getTabBarScrollTarget(0, 900, 300, 'right')).toBe(240);
    expect(getTabBarScrollTarget(50, 900, 300, 'left')).toBe(0);
    expect(getTabBarScrollTarget(300, 900, 300, 'right')).toBe(540);
    expect(getTabBarScrollTarget(550, 900, 300, 'right')).toBe(600);
    expect(getTabBarScrollTarget(500, 900, 300, 'left')).toBe(260);
  });

  it('returns a full thumb when content fits and clamps thumb geometry on overflow', () => {
    expect(getTabBarScrollThumbMetrics({
      scrollLeft: 0,
      scrollWidth: 300,
      clientWidth: 300,
    })).toEqual({
      leftPercent: 0,
      widthPercent: 100,
    });

    const start = getTabBarScrollThumbMetrics({
      scrollLeft: 0,
      scrollWidth: 900,
      clientWidth: 300,
    });
    expect(start.leftPercent).toBe(0);
    expect(start.widthPercent).toBeCloseTo(100 / 3);

    const middle = getTabBarScrollThumbMetrics({
      scrollLeft: 300,
      scrollWidth: 900,
      clientWidth: 300,
    });
    expect(middle.leftPercent).toBeCloseTo(100 / 3);
    expect(middle.widthPercent).toBeCloseTo(100 / 3);

    const end = getTabBarScrollThumbMetrics({
      scrollLeft: 600,
      scrollWidth: 900,
      clientWidth: 300,
    });
    expect(end.leftPercent).toBeCloseTo(200 / 3);
    expect(end.leftPercent + end.widthPercent).toBeCloseTo(100);
  });

  it('keeps the thumb readable for very long strips', () => {
    const metrics = getTabBarScrollThumbMetrics({
      scrollLeft: 0,
      scrollWidth: 10000,
      clientWidth: 300,
    });

    expect(metrics.widthPercent).toBe(8);
  });

  it('maps thumb dragging and track clicks to scroll positions', () => {
    const metrics = {
      scrollLeft: 0,
      scrollWidth: 900,
      clientWidth: 300,
    };

    expect(getTabBarScrollLeftFromThumbDrag(metrics, 200, 75, 200, 50)).toBe(500);
    expect(getTabBarScrollLeftFromThumbDrag(metrics, 200, -1000, 200, 50)).toBe(0);
    expect(getTabBarScrollLeftFromThumbDrag(metrics, 200, 1000, 200, 50)).toBe(600);
    expect(getTabBarScrollLeftFromTrackPointer(metrics, 275, 100, 200, 50)).toBe(600);
    expect(getTabBarScrollLeftFromTrackPointer(metrics, 100, 100, 200, 50)).toBe(0);
  });
});
