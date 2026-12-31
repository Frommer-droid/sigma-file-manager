// SPDX-License-Identifier: GPL-3.0-or-later
// License: GNU GPLv3 or later. See the license file in the project root for more information.
// Copyright © 2021 - present Aleksey Hoffman. All rights reserved.

import { computed, shallowRef, type ComputedRef } from 'vue';
import { defineStore } from 'pinia';

export type NavigatorFileActionHandlers = {
  copyPath: () => void;
  copyName: () => void;
  rename: () => void;
  copy: () => void;
  cut: () => void;
  paste: () => void;
  remove: () => void;
  properties: () => void;
  selectAll: () => void;
  invertSelection: () => void;
  clearSelection: () => void;
  goUp: () => void;
  refresh: () => void;
};

export type NavigatorFileActionRegistration = {
  handlers: NavigatorFileActionHandlers;
  hasSelection: ComputedRef<boolean>;
  canPaste: ComputedRef<boolean>;
  canGoUp: ComputedRef<boolean>;
  isLoading: ComputedRef<boolean>;
};

/** Commands for the active navigator pane, registered by the navigator page and used by the sidebar. */
export const useNavigatorFileActionsStore = defineStore('navigatorFileActions', () => {
  const registration = shallowRef<NavigatorFileActionRegistration | null>(null);

  const hasActivePane = computed(() => registration.value !== null);
  const hasSelection = computed(() => registration.value?.hasSelection.value ?? false);
  const canPaste = computed(() => registration.value?.canPaste.value ?? false);
  const canGoUp = computed(() => registration.value?.canGoUp.value ?? false);
  const isLoading = computed(() => registration.value?.isLoading.value ?? false);

  function register(next: NavigatorFileActionRegistration) {
    registration.value = next;
  }

  function unregister(target?: NavigatorFileActionRegistration) {
    if (!target || registration.value === target) {
      registration.value = null;
    }
  }

  function run(action: keyof NavigatorFileActionHandlers) {
    registration.value?.handlers[action]();
  }

  return {
    hasActivePane,
    hasSelection,
    canPaste,
    canGoUp,
    isLoading,
    register,
    unregister,
    run,
  };
});
