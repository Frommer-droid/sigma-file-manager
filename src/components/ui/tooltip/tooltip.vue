<!-- SPDX-License-Identifier: GPL-3.0-or-later
License: GNU GPLv3 or later. See the license file in the project root for more information.
Copyright © 2021 - present Aleksey Hoffman. All rights reserved.
-->

<script setup lang="ts">
import { computed } from 'vue';
import { TooltipRoot, type TooltipRootEmits, type TooltipRootProps, useForwardPropsEmits } from 'reka-ui';

const props = defineProps<TooltipRootProps>();
const emits = defineEmits<TooltipRootEmits>();

const forwarded = useForwardPropsEmits(props, emits);
// Tooltips are removed application-wide: even an explicit :disabled="false" must not show them.
const disabledProps = computed(() => ({
  ...forwarded.value,
  disabled: true,
}));
</script>

<template>
  <TooltipRoot v-bind="disabledProps">
    <slot />
  </TooltipRoot>
</template>
