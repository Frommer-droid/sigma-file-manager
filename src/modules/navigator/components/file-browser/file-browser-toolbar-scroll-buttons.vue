<!-- SPDX-License-Identifier: GPL-3.0-or-later
License: GNU GPLv3 or later. See the license file in the project root for more information.
Copyright © 2021 - present Aleksey Hoffman. All rights reserved.
-->

<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { ChevronsDownIcon, ChevronsUpIcon } from '@lucide/vue';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

defineProps<{
  canScrollToStart: boolean;
  canScrollToEnd: boolean;
}>();

const emit = defineEmits<{
  (event: 'scrollToStart'): void;
  (event: 'scrollToEnd'): void;
}>();

const { t } = useI18n();
</script>

<template>
  <Tooltip>
    <TooltipTrigger as-child>
      <Button
        variant="ghost"
        size="icon"
        :disabled="!canScrollToStart"
        :aria-label="t('fileBrowser.scrollToStart')"
        @click="emit('scrollToStart')"
      >
        <ChevronsUpIcon :size="16" />
      </Button>
    </TooltipTrigger>
    <TooltipContent>
      {{ t('fileBrowser.scrollToStart') }}
    </TooltipContent>
  </Tooltip>
  <Tooltip>
    <TooltipTrigger as-child>
      <Button
        variant="ghost"
        size="icon"
        :disabled="!canScrollToEnd"
        :aria-label="t('fileBrowser.scrollToEnd')"
        @click="emit('scrollToEnd')"
      >
        <ChevronsDownIcon :size="16" />
      </Button>
    </TooltipTrigger>
    <TooltipContent>
      {{ t('fileBrowser.scrollToEnd') }}
    </TooltipContent>
  </Tooltip>
</template>
