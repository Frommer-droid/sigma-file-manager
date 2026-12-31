// SPDX-License-Identifier: GPL-3.0-or-later
// License: GNU GPLv3 or later. See the license file in the project root for more information.

export type TabBarScrollDirection = 'left' | 'right';

export interface TabBarScrollMetrics {
  scrollLeft: number;
  scrollWidth: number;
  clientWidth: number;
}

export interface TabBarScrollThumbMetrics {
  leftPercent: number;
  widthPercent: number;
}

const SCROLL_STEP_RATIO = 0.8;
const MIN_SCROLL_STEP_PX = 120;
const MIN_THUMB_WIDTH_PERCENT = 8;

function getMaxScrollLeft(scrollWidth: number, clientWidth: number) {
  return Math.max(0, scrollWidth - clientWidth);
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export function getTabBarScrollStep(clientWidth: number) {
  return Math.max(MIN_SCROLL_STEP_PX, clientWidth * SCROLL_STEP_RATIO);
}

export function getTabBarScrollTarget(
  scrollLeft: number,
  scrollWidth: number,
  clientWidth: number,
  direction: TabBarScrollDirection,
) {
  const maxScrollLeft = getMaxScrollLeft(scrollWidth, clientWidth);
  const delta = getTabBarScrollStep(clientWidth) * (direction === 'right' ? 1 : -1);
  return clamp(scrollLeft + delta, 0, maxScrollLeft);
}

export function getTabBarScrollThumbMetrics(metrics: TabBarScrollMetrics): TabBarScrollThumbMetrics {
  const maxScrollLeft = getMaxScrollLeft(metrics.scrollWidth, metrics.clientWidth);

  if (maxScrollLeft <= 0 || metrics.scrollWidth <= 0 || metrics.clientWidth <= 0) {
    return {
      leftPercent: 0,
      widthPercent: 100,
    };
  }

  const widthPercent = Math.max(
    MIN_THUMB_WIDTH_PERCENT,
    Math.min(100, (metrics.clientWidth / metrics.scrollWidth) * 100),
  );
  const progress = clamp(metrics.scrollLeft / maxScrollLeft, 0, 1);

  return {
    leftPercent: progress * (100 - widthPercent),
    widthPercent,
  };
}

export function getTabBarScrollLeftFromThumbDrag(
  metrics: TabBarScrollMetrics,
  startScrollLeft: number,
  deltaX: number,
  trackWidth: number,
  thumbWidth: number,
) {
  const maxScrollLeft = getMaxScrollLeft(metrics.scrollWidth, metrics.clientWidth);
  const trackTravel = Math.max(1, trackWidth - thumbWidth);
  return clamp(startScrollLeft + (deltaX / trackTravel) * maxScrollLeft, 0, maxScrollLeft);
}

export function getTabBarScrollLeftFromTrackPointer(
  metrics: TabBarScrollMetrics,
  pointerX: number,
  trackLeft: number,
  trackWidth: number,
  thumbWidth: number,
) {
  const maxScrollLeft = getMaxScrollLeft(metrics.scrollWidth, metrics.clientWidth);
  const trackTravel = Math.max(1, trackWidth - thumbWidth);
  const thumbLeft = clamp(pointerX - trackLeft - thumbWidth / 2, 0, trackTravel);
  return clamp((thumbLeft / trackTravel) * maxScrollLeft, 0, maxScrollLeft);
}
