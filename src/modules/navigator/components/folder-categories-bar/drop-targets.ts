// SPDX-License-Identifier: GPL-3.0-or-later
// License: GNU GPLv3 or later. See the license file in the project root for more information.
// Copyright © 2021 - present Aleksey Hoffman. All rights reserved.

import type { ItemDropTarget } from '@/composables/use-drop-target-registry';

/** Drop targets of the folder category buttons, by category id. Used for folder drops from the OS and the file browser. */
export const folderCategoryDropTargets = new Map<string, ItemDropTarget>();
