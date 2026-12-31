// SPDX-License-Identifier: GPL-3.0-or-later
// License: GNU GPLv3 or later. See the license file in the project root for more information.
// Copyright © 2021 - present Aleksey Hoffman. All rights reserved.

import type { DirEntry } from '@/types/dir-entry';

/** The name shown in file lists; hides the extension of files when requested. */
export function getEntryDisplayName(
  entry: Pick<DirEntry, 'name' | 'ext' | 'is_file'>,
  showFileExtensions: boolean,
): string {
  if (showFileExtensions || !entry.is_file || !entry.ext) {
    return entry.name;
  }

  const suffix = `.${entry.ext}`;

  if (entry.name.length > suffix.length && entry.name.toLowerCase().endsWith(suffix.toLowerCase())) {
    return entry.name.slice(0, -suffix.length);
  }

  return entry.name;
}
