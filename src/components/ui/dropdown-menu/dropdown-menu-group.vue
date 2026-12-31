<!-- SPDX-License-Identifier: GPL-3.0-or-later
License: GNU GPLv3 or later. See the license file in the project root for more information.
Copyright © 2021 - present Aleksey Hoffman. All rights reserved.
-->

<script setup lang="ts">
import { DropdownMenuGroup, type DropdownMenuGroupProps } from 'reka-ui';

const props = defineProps<DropdownMenuGroupProps>();
</script>

<template>
  <DropdownMenuGroup
    v-bind="props"
    class="sigma-ui-dropdown-menu-group"
  >
    <slot />
  </DropdownMenuGroup>
</template>

<style>
.sigma-ui-dropdown-menu-group[data-pinned] {
  padding: 2px;
  border: 1px solid hsl(var(--primary) / 45%);
  border-radius: var(--radius-sm);
  margin-bottom: 4px;
  background-color: hsl(var(--primary) / 5%);
}
</style>
