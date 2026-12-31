// SPDX-License-Identifier: GPL-3.0-or-later
// License: GNU GPLv3 or later. See the license file in the project root for more information.
// Copyright © 2021 - present Aleksey Hoffman. All rights reserved.

const EMPTY_AREA_IGNORED_TARGET_SELECTOR = [
  '[data-entry-path]',
  '.file-browser-loading',
  '.file-browser__empty-state-container',
  '.file-browser-error',
].join(', ');

const EMPTY_AREA_CLICK_ROOT_SELECTOR = '.file-browser__scroll-area-viewport';

const BACKGROUND_DOUBLE_CLICK_IGNORED_TARGET_SELECTOR = [
  '[data-entry-path]',
  '.file-browser-loading',
  '.file-browser-error',
  '.file-browser-list-view__section',
  '.file-browser-grid-view__section-bar-wrapper',
  '.file-browser-grid-view__sticky-section-overlay',
].join(', ');

export function isFileBrowserEmptyAreaClickTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) {
    return false;
  }

  if (target.closest(EMPTY_AREA_IGNORED_TARGET_SELECTOR)) {
    return false;
  }

  return target.closest(EMPTY_AREA_CLICK_ROOT_SELECTOR) !== null;
}

export function isFileBrowserBackgroundDoubleClickTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) {
    return false;
  }

  if (target.closest(BACKGROUND_DOUBLE_CLICK_IGNORED_TARGET_SELECTOR)) {
    return false;
  }

  return target.closest(EMPTY_AREA_CLICK_ROOT_SELECTOR) !== null;
}
