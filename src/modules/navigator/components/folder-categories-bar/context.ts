// SPDX-License-Identifier: GPL-3.0-or-later
// License: GNU GPLv3 or later. See the license file in the project root for more information.
// Copyright © 2021 - present Aleksey Hoffman. All rights reserved.

import type { InjectionKey, Ref } from 'vue';

export interface FolderCategoryMenuContext {
  /** Closes the category menu and opens the folder in the active pane. */
  navigate: (path: string) => void;
  /** Closes the category menu and opens the file with its default application. */
  openFile: (path: string) => void;
}

export const folderCategoryMenuContextKey: InjectionKey<FolderCategoryMenuContext> = Symbol('folderCategoryMenu');

/** Id of the category under the cursor while folders are dragged from the OS file explorer. */
export const folderCategoryExternalDropKey: InjectionKey<Ref<string | null>> = Symbol('folderCategoryExternalDrop');
