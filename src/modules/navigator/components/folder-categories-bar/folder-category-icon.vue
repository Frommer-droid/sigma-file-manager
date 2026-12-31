<!-- SPDX-License-Identifier: GPL-3.0-or-later
License: GNU GPLv3 or later. See the license file in the project root for more information.
Copyright © 2021 - present Aleksey Hoffman. All rights reserved.
-->

<script setup lang="ts">
import { computed, type Component } from 'vue';
import {
  ArchiveIcon,
  BookIcon,
  BookmarkIcon,
  BriefcaseIcon,
  CameraIcon,
  CloudIcon,
  CodeIcon,
  CoffeeIcon,
  DownloadIcon,
  FileTextIcon,
  FilmIcon,
  FolderIcon,
  Gamepad2Icon,
  GiftIcon,
  GlobeIcon,
  GraduationCapIcon,
  HeartIcon,
  HomeIcon,
  ImageIcon,
  MonitorIcon,
  MusicIcon,
  PaletteIcon,
  PlaneIcon,
  SparklesIcon,
  StarIcon,
  TerminalIcon,
  VideoIcon,
  WrenchIcon,
} from '@lucide/vue';
import { DEFAULT_FOLDER_CATEGORY_ICON } from '@/modules/navigator/utils/folder-categories';

const props = defineProps<{
  name?: string;
  size?: number;
}>();

const CATEGORY_ICONS: Record<string, Component> = {
  'folder': FolderIcon,
  'star': StarIcon,
  'heart': HeartIcon,
  'home': HomeIcon,
  'monitor': MonitorIcon,
  'image': ImageIcon,
  'video': VideoIcon,
  'music': MusicIcon,
  'film': FilmIcon,
  'camera': CameraIcon,
  'book': BookIcon,
  'file-text': FileTextIcon,
  'code': CodeIcon,
  'terminal': TerminalIcon,
  'gamepad-2': Gamepad2Icon,
  'briefcase': BriefcaseIcon,
  'archive': ArchiveIcon,
  'download': DownloadIcon,
  'cloud': CloudIcon,
  'globe': GlobeIcon,
  'palette': PaletteIcon,
  'sparkles': SparklesIcon,
  'wrench': WrenchIcon,
  'graduation-cap': GraduationCapIcon,
  'plane': PlaneIcon,
  'coffee': CoffeeIcon,
  'gift': GiftIcon,
  'bookmark': BookmarkIcon,
};

const iconComponent = computed(() => {
  return CATEGORY_ICONS[props.name ?? ''] ?? CATEGORY_ICONS[DEFAULT_FOLDER_CATEGORY_ICON];
});
</script>

<template>
  <component
    :is="iconComponent"
    :size="size ?? 15"
    aria-hidden="true"
  />
</template>
