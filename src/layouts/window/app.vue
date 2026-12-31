<!-- SPDX-License-Identifier: GPL-3.0-or-later
License: GNU GPLv3 or later. See the license file in the project root for more information.
Copyright © 2021 - present Aleksey Hoffman. All rights reserved.
-->

<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import { NavSidebar, WindowToolbar } from '@/modules/shell';
import { useIsSmallScreen } from '@/composables/use-responsive-query';
import { useTrayLocaleSync } from '@/composables/use-tray-locale-sync';
import { TooltipProvider } from '@/components/ui/tooltip';
import { Toaster } from '@/components/ui/toaster';
import { InfusionWrapper } from '@/components/ui/infusion';
import { BulkRenameDialog } from '@/modules/bulk-rename';
import { FileUnlockDialog } from '@/modules/file-unlock';
import { ArchivePasswordDialog } from '@/modules/archives';
import { FailedItemsDialog, MissingSpaceDialog } from '@/modules/status-center';
import { RecycleBinDeleteDialog } from '@/modules/recycle-bin';
import { PageIframeLayout } from '@/layouts';
import FileBrowserDragOverlay from '@/modules/navigator/components/file-browser/file-browser-drag-overlay.vue';
import { useUserSettingsStore } from '@/stores/storage/user-settings';
import { useEmbedPages } from '@/modules/extensions/composables/use-embed-pages';
import ExtensionDialog from '@/modules/extensions/components/extension-dialog.vue';
import ExtensionEmbed from '@/modules/extensions/components/extension-embed.vue';
import CommandPalette from '@/modules/extensions/components/command-palette.vue';
import ExtensionBinarySetupModal from '@/modules/extensions/components/extension-binary-setup-modal.vue';
import ExtensionModalsContainer from '@/modules/extensions/components/extension-modals-container.vue';

const userSettingsStore = useUserSettingsStore();
const { activeEmbedPageId, visitedEmbedPages } = useEmbedPages();
useTrayLocaleSync();
const route = useRoute();
const isSmallScreen = useIsSmallScreen();
// On the navigator page the sidebar lives inside the workspace row, below the
// full-width toolbar, categories and tabs. On other pages it stays in the app shell.
const showAppSidebar = computed(() => route.name !== 'navigator' || isSmallScreen.value);
</script>

<template>
  <div
    class="app-layout"
    :style="{ '--font': userSettingsStore.defaultFontFamily }"
  >
    <InfusionWrapper v-if="userSettingsStore.hasLoadedSettings && userSettingsStore.userSettings.infusion.enabled" />
    <Toaster />
    <ExtensionDialog />
    <CommandPalette />
    <ExtensionModalsContainer />
    <ExtensionBinarySetupModal />
    <TooltipProvider :delay-duration="userSettingsStore.userSettings.tooltipDelayMs">
      <WindowToolbar />
      <div class="app-layout__body">
        <div
          v-if="showAppSidebar"
          class="app-layout__sidebar"
        >
          <NavSidebar />
        </div>
        <div class="app-layout__main">
          <div class="app-layout__content">
            <PageIframeLayout
              v-for="embedPage in visitedEmbedPages"
              :key="embedPage.pageId"
              :class="[
                'app-layout__extension-embed-page',
                { 'app-layout__extension-embed-page--hidden': activeEmbedPageId !== embedPage.pageId },
              ]"
            >
              <ExtensionEmbed
                class="app-layout__extension-embed"
                :extension-id="embedPage.extensionId"
                :embed-script-path="embedPage.url"
                :icon-path="embedPage.iconPath"
                :is-active="activeEmbedPageId === embedPage.pageId"
              />
            </PageIframeLayout>
            <RouterView v-slot="{ Component }">
              <div
                data-vaul-drawer-wrapper
                class="app-layout__router-view-wrapper"
              >
                <KeepAlive :include="['ExtensionPage']">
                  <component
                    :is="Component"
                    :key="$route.name === 'extension-page' ? $route.params.fullPageId : $route.fullPath"
                  />
                </KeepAlive>
              </div>
            </RouterView>
          </div>
        </div>
      </div>
      <BulkRenameDialog />
      <FileUnlockDialog />
      <FailedItemsDialog />
      <MissingSpaceDialog />
      <ArchivePasswordDialog />
      <RecycleBinDeleteDialog />
      <FileBrowserDragOverlay />
    </TooltipProvider>
  </div>
</template>

<style>
.app-layout {
  --default-font-family: var(--font, system-ui);

  position: relative;
  display: flex;
  width: 100%;
  height: 100%;
  flex-direction: column;
  font-family: var(--default-font-family);
}

.app-layout__body {
  display: flex;
  min-width: 0;
  min-height: 0;
  flex: 1 1 auto;
}

.app-layout__sidebar {
  display: flex;
  width: var(--nav-sidebar-width);
  height: calc(100% - 8px);
  flex-shrink: 0;
  margin: 4px;
}

.app-layout__main {
  position: relative;
  display: flex;
  overflow: hidden;
  width: 100%;
  min-width: 0;
  min-height: 0;
  flex: 1 1 auto;
  flex-direction: column;
  background-color: hsl(var(--background-3));
}

.app-layout__content {
  position: relative;
  overflow: hidden;
  min-width: 0;
  min-height: 0;
  flex: 1;
}

.app-layout__extension-embed-page {
  position: absolute;
  z-index: 1;
  inset: 0;
}

.app-layout__extension-embed-page--hidden {
  pointer-events: none;
  visibility: hidden;
}

.app-layout__router-view-wrapper {
  display: flex;
  overflow: hidden;
  min-width: 0;
  min-height: 0;
  flex: 1;
  flex-direction: column;
}

.app-layout__extension-embed {
  display: flex;
  overflow: hidden;
  min-height: 0;
  flex: 1;
  flex-direction: column;
  border-radius: var(--radius-sm);
}
</style>
