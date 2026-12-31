// SPDX-License-Identifier: GPL-3.0-or-later
// License: GNU GPLv3 or later. See the license file in the project root for more information.
// Copyright © 2021 - present Aleksey Hoffman. All rights reserved.

import type { NavigatorFolderLayoutName, NavigatorViewMode } from '@/types/user-settings';

export const NAVIGATOR_VIEW_MODES: readonly NavigatorViewMode[] = [
  'thumbnails',
  'list',
  'table',
];

export type NavigatorGridViewMetrics = {
  minColumnWidth: number;
  fileHeight: number;
  dirHeight: number;
};

const DEFAULT_GRID_METRICS: NavigatorGridViewMetrics = {
  minColumnWidth: 170,
  fileHeight: 120,
  dirHeight: 52,
};

export function isNavigatorViewMode(value: unknown): value is NavigatorViewMode {
  return value === 'thumbnails'
    || value === 'table'
    || value === 'list';
}

export function getLayoutForNavigatorView(view: NavigatorViewMode): NavigatorFolderLayoutName {
  return view === 'table' || view === 'list' ? 'list' : 'grid';
}

export function getDefaultNavigatorViewForLayout(layout: NavigatorFolderLayoutName): NavigatorViewMode {
  return layout === 'grid' ? 'thumbnails' : 'table';
}

export function resolveNavigatorViewForLayout(
  view: unknown,
  layout: NavigatorFolderLayoutName,
  fallback?: NavigatorViewMode,
): NavigatorViewMode {
  if (isNavigatorViewMode(view) && getLayoutForNavigatorView(view) === layout) {
    return view;
  }

  if (fallback && getLayoutForNavigatorView(fallback) === layout) {
    return fallback;
  }

  return getDefaultNavigatorViewForLayout(layout);
}

export function getNavigatorGridViewMetrics(): NavigatorGridViewMetrics {
  return DEFAULT_GRID_METRICS;
}
