// SPDX-License-Identifier: GPL-3.0-or-later
// License: GNU GPLv3 or later. See the license file in the project root for more information.
// Copyright © 2021 - present Aleksey Hoffman. All rights reserved.

import { describe, expect, it } from 'vitest';
import { getEntryDisplayName } from '../entry-display-name';

function createEntry(name: string, ext: string | null, isFile = true) {
  return {
    name,
    ext,
    is_file: isFile,
  };
}

describe('getEntryDisplayName', () => {
  it('keeps the full name when file extensions are shown', () => {
    expect(getEntryDisplayName(createEntry('report.pdf', 'pdf'), true)).toBe('report.pdf');
  });

  it('removes only the last extension when file extensions are hidden', () => {
    expect(getEntryDisplayName(createEntry('archive.tar.gz', 'gz'), false)).toBe('archive.tar');
  });

  it('matches the extension case-insensitively', () => {
    expect(getEntryDisplayName(createEntry('PHOTO.JPG', 'jpg'), false)).toBe('PHOTO');
  });

  it('keeps folder names unchanged', () => {
    expect(getEntryDisplayName(createEntry('folder.name', null, false), false)).toBe('folder.name');
  });

  it('keeps names without an extension unchanged', () => {
    expect(getEntryDisplayName(createEntry('README', null), false)).toBe('README');
    expect(getEntryDisplayName(createEntry('.gitignore', null), false)).toBe('.gitignore');
  });

  it('keeps the name when the extension does not match the suffix', () => {
    expect(getEntryDisplayName(createEntry('document', 'txt'), false)).toBe('document');
  });
});
