// SPDX-License-Identifier: GPL-3.0-or-later
// License: GNU GPLv3 or later. See the license file in the project root for more information.
// Copyright © 2021 - present Aleksey Hoffman. All rights reserved.

import { onMounted, onUnmounted, ref, type Ref } from 'vue';
import { getCurrentWebview } from '@tauri-apps/api/webview';
import { storeToRefs } from 'pinia';
import { isPointInItemDropTarget } from '@/composables/use-drop-target-registry';
import { useDropOverlayStore } from '@/stores/runtime/drop-overlay';
import { resolveSourcePathIsDir } from '@/utils/copy-move-operation';
import { toLogicalPosition } from '@/utils/drag-position';
import { folderCategoryDropTargets } from '../drop-targets';
import { useFolderCategories } from './use-folder-categories';

/**
 * Accepts folders dragged from the OS file explorer onto a folder category button
 * or onto an empty spot of the category bar (which pins the folder on the bar).
 * File browser windows ignore such drops because the category bar is a registered item drop target.
 */
export function useFolderCategoryExternalDrop(panelRef: Ref<HTMLElement | null>) {
  const { isBackgroundManagerOpen } = storeToRefs(useDropOverlayStore());
  const { addFolderPaths, pinFolderPaths } = useFolderCategories();
  const externalDropCategoryId = ref<string | null>(null);
  const externalDropOnPanel = ref(false);
  let unlistenDragDrop: (() => void) | null = null;
  let isUnmounted = false;

  function findCategoryAtLogicalPosition(x: number, y: number): string | null {
    for (const [categoryId, target] of folderCategoryDropTargets) {
      if (isPointInItemDropTarget(target, x, y)) {
        return categoryId;
      }
    }

    return null;
  }

  function isLogicalPositionInPanel(x: number, y: number): boolean {
    const element = panelRef.value;

    if (!element) {
      return false;
    }

    const rect = element.getBoundingClientRect();

    return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
  }

  function updateDropTarget(position: {
    x: number;
    y: number;
  }) {
    const { x, y } = toLogicalPosition(position.x, position.y);
    const categoryId = findCategoryAtLogicalPosition(x, y);

    externalDropCategoryId.value = categoryId;
    externalDropOnPanel.value = !categoryId && isLogicalPositionInPanel(x, y);
  }

  function resetDropTarget() {
    externalDropCategoryId.value = null;
    externalDropOnPanel.value = false;
  }

  async function resolveDroppedFolderPaths(paths: string[]): Promise<string[]> {
    const pathIsDirectory = await resolveSourcePathIsDir(paths);

    return paths.filter((_, index) => pathIsDirectory[index]);
  }

  async function addDroppedPathsToCategory(categoryId: string, paths: string[]) {
    const folderPaths = await resolveDroppedFolderPaths(paths);

    if (folderPaths.length > 0) {
      await addFolderPaths(categoryId, folderPaths);
    }
  }

  async function addDroppedPathsToPanel(paths: string[]) {
    const folderPaths = await resolveDroppedFolderPaths(paths);

    if (folderPaths.length > 0) {
      await pinFolderPaths(folderPaths);
    }
  }

  onMounted(async () => {
    const unlisten = await getCurrentWebview().onDragDropEvent(({ payload }) => {
      if (isBackgroundManagerOpen.value) {
        return;
      }

      switch (payload.type) {
        case 'enter':
        case 'over':
          updateDropTarget(payload.position);
          break;

        case 'drop': {
          const { x, y } = toLogicalPosition(payload.position.x, payload.position.y);
          const categoryId = findCategoryAtLogicalPosition(x, y);
          const isOnPanel = !categoryId && isLogicalPositionInPanel(x, y);

          resetDropTarget();

          if (payload.paths.length === 0) {
            break;
          }

          if (categoryId) {
            void addDroppedPathsToCategory(categoryId, payload.paths);
          }
          else if (isOnPanel) {
            void addDroppedPathsToPanel(payload.paths);
          }

          break;
        }

        case 'leave':
          resetDropTarget();
          break;
      }
    });

    if (isUnmounted) {
      unlisten();
    }
    else {
      unlistenDragDrop = unlisten;
    }
  });

  onUnmounted(() => {
    isUnmounted = true;
    resetDropTarget();
    unlistenDragDrop?.();
  });

  return {
    externalDropCategoryId,
    externalDropOnPanel,
  };
}
