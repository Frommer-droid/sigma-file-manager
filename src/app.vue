<!-- SPDX-License-Identifier: GPL-3.0-or-later
License: GNU GPLv3 or later. See the license file in the project root for more information.
Copyright © 2021 - present Aleksey Hoffman. All rights reserved.
-->

<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import { getCurrentWebviewWindow } from '@tauri-apps/api/webviewWindow';
import { ConfigProvider } from 'reka-ui';
import { useInit } from '@/composables/use-init';
import { useTextDirection } from '@/composables/use-text-direction';
import { WindowAppLayout, WindowFileDialogLayout, WindowQuickViewLayout } from '@/layouts';

const route = useRoute();
const windowLabel = getCurrentWebviewWindow().label;
const { init } = useInit();
const { textDirection } = useTextDirection();

const layoutComponent = computed(() => {
  // The initial route is unresolved on first render. Avoid mounting the main shell
  // and its global dialogs just to tear them down once the preview route resolves.
  if (windowLabel === 'quick-view' || windowLabel === 'print-view' || route.meta.layout === 'quick-view') {
    return WindowQuickViewLayout;
  }

  if (route.meta.layout === 'file-dialog') {
    return WindowFileDialogLayout;
  }

  return WindowAppLayout;
});

init();
</script>

<template>
  <ConfigProvider :dir="textDirection">
    <component :is="layoutComponent" />
  </ConfigProvider>
</template>

<style>
#app {
  display: flex;
  height: 100vh;
  background-color: hsl(var(--background-3));
}
</style>
