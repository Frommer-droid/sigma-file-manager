// SPDX-License-Identifier: GPL-3.0-or-later
// License: GNU GPLv3 or later. See the license file in the project root for more information.
// Copyright © 2021 - present Aleksey Hoffman. All rights reserved.

/**
 * One Dark Pro palette (Atom One Dark).
 *
 * - File list area: #282c34 -> hsl(220 13.043% 18.039%)
 * - Everything else (window, panels, toolbars, menus, dialogs): #21252b -> hsl(216 13.158% 14.902%)
 * - Foreground #abb2bf, muted #5c6370, border #3e4451, secondary surface #2c313a,
 *   blue #61afef, green #98c379, red #e06c75, yellow #e5c07b, purple #c678dd, cyan #56b6c2.
 *
 * The values are the exact HSL conversions of the palette colors.
 */
export const ONE_DARK_PRO_THEME_VARIABLES: Record<`--${string}`, string> = {
  '--light': '219 13.514% 78%',
  '--dark': '216 13.158% 12%',
  '--icon': '219 13.514% 62%',

  // Everything around the file list: #21252b.
  '--background-2': '216 13.158% 14.902%',
  '--background-3': '216 13.158% 14.902%',
  '--window-toolbar': '216 13.158% 14.902%',
  '--background': '216 13.158% 14.902%',
  '--popover': '216 13.158% 14.902%',
  '--card': '216 13.158% 14.902%',
  '--input': '216 13.158% 14.902%',

  // File list area: #282c34.
  '--file-browser-surface': '220 13.043% 18.039%',

  // Dropdown menus: #282c34 surface, #21252b hovered folder/file row.
  '--dropdown-surface': '220 13.043% 18.039%',
  '--dropdown-item-hover': '216 13.158% 14.902%',

  // All text uses the same brightness as the foreground; secondary text is not dimmed.
  '--foreground': '219 13.514% 70.98%',
  '--muted': '218.571 13.725% 20%',
  '--muted-foreground': '219 13.514% 70.98%',
  '--popover-foreground': '219 13.514% 70.98%',
  '--card-foreground': '219 13.514% 70.98%',
  '--border': '221.053 13.287% 28.039%',
  '--primary': '207.042 81.609% 65.882%',
  '--primary-foreground': '216 13.158% 14.902%',
  '--secondary': '218.571 13.725% 20%',
  '--secondary-foreground': '219 13.514% 70.98%',
  '--destructive': '355.345 65.169% 65.098%',
  '--destructive-foreground': '0 0% 98%',
  '--ring': '219 13.514% 70.98%',
  '--success': '94.865 38.144% 61.961%',
  '--dangerous': '355.345 65.169% 65.098%',
  '--warning': '39.057 67.089% 69.02%',
};
