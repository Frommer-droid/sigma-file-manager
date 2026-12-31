// SPDX-License-Identifier: GPL-3.0-or-later
// License: GNU GPLv3 or later. See the license file in the project root for more information.
// Copyright © 2021 - present Aleksey Hoffman. All rights reserved.

import type { InjectionKey, Ref } from 'vue';

/**
 * Element of the navigator page (above the folder categories) where the file browser toolbar is
 * rendered. A real element ref is used instead of a selector because the navigator DOM is not yet
 * attached to the document when the file browser mounts.
 */
export const fileBrowserToolbarTargetKey: InjectionKey<Ref<HTMLElement | null>> = Symbol('fileBrowserToolbarTarget');

/**
 * Element of the navigator actions bar where the active file browser shows its create button and
 * the controls that used to live to the right of the address bar.
 */
export const fileBrowserToolbarActionsTargetKey: InjectionKey<Ref<HTMLElement | null>> = Symbol('fileBrowserToolbarActionsTarget');
