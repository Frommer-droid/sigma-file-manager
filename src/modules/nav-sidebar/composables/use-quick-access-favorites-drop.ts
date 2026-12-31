// SPDX-License-Identifier: GPL-3.0-or-later
// License: GNU GPLv3 or later. See the license file in the project root for more information.
// Copyright © 2021 - present Aleksey Hoffman. All rights reserved.

import { onMounted, onUnmounted, ref, type Ref } from 'vue';
import { getCurrentWebview } from '@tauri-apps/api/webview';
import { storeToRefs } from 'pinia';
import { useDropOverlayStore } from '@/stores/runtime/drop-overlay';
import { useUserStatsStore } from '@/stores/storage/user-stats';
import { resolveSourcePathIsDir } from '@/utils/copy-move-operation';
import { toLogicalPosition } from '@/utils/drag-position';

/**
 * Accepts folders dragged from the OS file explorer onto the favorites panel.
 * They are added to favorites instead of moving or copying them anywhere.
 */
export function useQuickAccessFavoritesExternalDrop(panelRef: Ref<HTMLElement | null>) {
  const { isBackgroundManagerOpen } = storeToRefs(useDropOverlayStore());
  const userStatsStore = useUserStatsStore();
  const isExternalDragOver = ref(false);
  let unlistenDragDrop: (() => void) | null = null;
  let isUnmounted = false;

  function isPositionInPanel(position: {
    x: number;
    y: number;
  }): boolean {
    const element = panelRef.value;

    if (!element) {
      return false;
    }

    const { x, y } = toLogicalPosition(position.x, position.y);
    const rect = element.getBoundingClientRect();

    return rect.width > 0
      && rect.height > 0
      && x >= rect.left
      && x <= rect.right
      && y >= rect.top
      && y <= rect.bottom;
  }

  async function addDroppedFolders(paths: string[]): Promise<void> {
    const pathIsDirectory = await resolveSourcePathIsDir(paths);
    const folderPaths = paths.filter((_, index) => pathIsDirectory[index]);

    if (folderPaths.length > 0) {
      await userStatsStore.setFavoritePaths(folderPaths, true);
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
          isExternalDragOver.value = isPositionInPanel(payload.position);
          break;

        case 'drop': {
          const isDroppedInside = isPositionInPanel(payload.position);

          isExternalDragOver.value = false;

          if (isDroppedInside && payload.paths.length > 0) {
            void addDroppedFolders(payload.paths);
          }

          break;
        }

        case 'leave':
          isExternalDragOver.value = false;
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
    isExternalDragOver.value = false;
    unlistenDragDrop?.();
  });

  return {
    isExternalDragOver,
  };
}
