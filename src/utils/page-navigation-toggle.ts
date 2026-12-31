// SPDX-License-Identifier: GPL-3.0-or-later
// License: GNU GPLv3 or later. See the license file in the project root for more information.
// Copyright © 2021 - present Aleksey Hoffman. All rights reserved.

import type { RouteLocationRaw, RouteRecordName } from 'vue-router';

/**
 * Returns the page route for a toolbar page button: clicking the active page
 * closes it and goes back to the navigator; another page opens normally.
 */
export function getPageToggleLocation(
  currentPageName: RouteRecordName | null | undefined,
  targetPageName: RouteRecordName | null | undefined,
): RouteLocationRaw | null {
  if (targetPageName === null || targetPageName === undefined) {
    return null;
  }

  if (currentPageName === targetPageName) {
    return { name: 'navigator' };
  }

  return { name: targetPageName };
}
