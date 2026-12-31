// SPDX-License-Identifier: GPL-3.0-or-later
// License: GNU GPLv3 or later. See the license file in the project root for more information.
// Copyright © 2021 - present Aleksey Hoffman. All rights reserved.

import type { Component } from 'vue';
import { SearchIcon, Trash2Icon } from '@lucide/vue';
import type { Tab } from '@/types/workspaces';
import { getPathDisplayName, getPathDisplayValue } from '@/utils/normalize-path';
import { isRecycleBinVirtualPath } from '@/utils/virtual-path-constants';
import { getDirectoryIconComponent, type UserDirectory } from '@/modules/home/composables/use-user-directories';

type Translate = (key: string) => string;

export function getTabDisplayName(tab: Tab | undefined, t: Translate): string {
  if (!tab) {
    return '';
  }

  return getPathDisplayName(tab.path, t) || getPathDisplayName(tab.name, t) || tab.name || tab.path;
}

export function getTabIcon(tab: Tab, userDirectories: UserDirectory[]): Component {
  if (tab.type === 'search') {
    return SearchIcon;
  }

  if (isRecycleBinVirtualPath(tab.path)) {
    return Trash2Icon;
  }

  return getDirectoryIconComponent(tab.path, userDirectories);
}

export function getTabGroupLabel(tabGroup: Tab[], t: Translate): string {
  return tabGroup
    .map(tab => getTabDisplayName(tab, t))
    .filter(Boolean)
    .join(' + ');
}

export function getTabGroupPath(tabGroup: Tab[]): string {
  return tabGroup
    .map(tab => getPathDisplayValue(tab.path))
    .filter(Boolean)
    .join(' · ');
}
