// SPDX-License-Identifier: GPL-3.0-or-later
// License: GNU GPLv3 or later. See the license file in the project root for more information.
// Copyright © 2021 - present Aleksey Hoffman. All rights reserved.

import { describe, expect, it } from 'vitest';
import { getPageToggleLocation } from '@/utils/page-navigation-toggle';

describe('page-navigation-toggle', () => {
  it('opens a page from the navigator or another section', () => {
    expect(getPageToggleLocation('navigator', 'settings')).toEqual({ name: 'settings' });
    expect(getPageToggleLocation('navigator', 'extensions')).toEqual({ name: 'extensions' });
    expect(getPageToggleLocation('settings', 'extensions')).toEqual({ name: 'extensions' });
    expect(getPageToggleLocation('extensions', 'settings')).toEqual({ name: 'settings' });
  });

  it('closes the active page and returns to the navigator', () => {
    expect(getPageToggleLocation('settings', 'settings')).toEqual({ name: 'navigator' });
    expect(getPageToggleLocation('extensions', 'extensions')).toEqual({ name: 'navigator' });
  });

  it('always returns to the navigator when the last opened section is clicked again', () => {
    let currentPageName: string | null = 'navigator';
    const clicks = ['settings', 'extensions', 'settings', 'settings'];

    for (const clickedPage of clicks) {
      const location = getPageToggleLocation(currentPageName, clickedPage);
      expect(location).not.toBeNull();
      currentPageName = (location as { name: string }).name;
    }

    expect(currentPageName).toBe('navigator');
  });

  it('ignores buttons without a page', () => {
    expect(getPageToggleLocation('settings', undefined)).toBeNull();
    expect(getPageToggleLocation('settings', null)).toBeNull();
  });
});
