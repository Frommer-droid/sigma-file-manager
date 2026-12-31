// SPDX-License-Identifier: GPL-3.0-or-later
// License: GNU GPLv3 or later. See the license file in the project root for more information.
// Copyright © 2021 - present Aleksey Hoffman. All rights reserved.

import { describe, expect, it } from 'vitest';
import {
  canonicalizeFtpPath,
  encodeFtpSegment,
  getFtpAuthority,
  getFtpCrumbs,
  getFtpParentPath,
  getFtpRootPath,
  getFtpSegments,
  isFtpPath,
  isFtpRootPath,
  joinFtpPath,
  parseFtpPathParts,
} from '@/utils/ftp-path';

describe('ftp-path', () => {
  it('recognizes FTP addresses', () => {
    expect(isFtpPath('ftp://192.168.0.100:9999/')).toBe(true);
    expect(isFtpPath('FTP://example.com/pub')).toBe(true);
    expect(isFtpPath('ftp:\\\\127.0.0.1:2122\\pub\\note.txt')).toBe(true);
    expect(isFtpPath('https://example.com/pub')).toBe(false);
    expect(isFtpPath('C:/ftp/file.txt')).toBe(false);
  });

  it('parses authority, default port and path segments', () => {
    expect(parseFtpPathParts('FTP://User:Secret@Example.COM:21/Photos/')).toEqual({
      authority: 'example.com',
      rawSegments: ['Photos'],
      segments: ['Photos'],
      hasRootSlash: true,
    });
    expect(parseFtpPathParts('ftp://192.168.0.100:9999/dir%20name/photo.jpg')).toMatchObject({
      authority: '192.168.0.100:9999',
      rawSegments: ['dir%20name', 'photo.jpg'],
      segments: ['dir name', 'photo.jpg'],
    });
    expect(parseFtpPathParts('ftp://[::1]:2121/pub')).toMatchObject({
      authority: '[::1]:2121',
      segments: ['pub'],
    });
    expect(parseFtpPathParts('ftp://host:99999/')).toBeNull();
    expect(parseFtpPathParts('ftp:///pub')).toBeNull();
  });

  it('canonicalizes FTP addresses without credentials and keeps a root slash', () => {
    expect(canonicalizeFtpPath('FTP://User:Pass@Example.COM:21/Photos/')).toBe('ftp://example.com/Photos');
    expect(canonicalizeFtpPath('ftp://192.168.0.100:9999')).toBe('ftp://192.168.0.100:9999/');
    expect(canonicalizeFtpPath('ftp://192.168.0.100:9999/')).toBe('ftp://192.168.0.100:9999/');
    expect(canonicalizeFtpPath('ftp:\\\\127.0.0.1:2122\\pub\\')).toBe('ftp://127.0.0.1:2122/pub');
    expect(isFtpRootPath('ftp://host:9999/')).toBe(true);
    expect(isFtpRootPath('ftp://host:9999/file')).toBe(false);
    expect(getFtpAuthority('ftp://user@host:2121/pub')).toBe('host:2121');
    expect(getFtpRootPath('ftp://host:2121/pub/file.txt')).toBe('ftp://host:2121/');
    expect(getFtpSegments('ftp://host:2121/a%20b/c')).toEqual(['a b', 'c']);
  });

  it('builds parents, children and breadcrumbs', () => {
    expect(getFtpParentPath('ftp://host/a/b')).toBe('ftp://host/a');
    expect(getFtpParentPath('ftp://host/a')).toBe('ftp://host/');
    expect(getFtpParentPath('ftp://host/')).toBeNull();
    expect(joinFtpPath('ftp://host/', 'Новая папка')).toBe('ftp://host/%D0%9D%D0%BE%D0%B2%D0%B0%D1%8F%20%D0%BF%D0%B0%D0%BF%D0%BA%D0%B0');
    expect(joinFtpPath('ftp://host/a/', 'b')).toBe('ftp://host/a/b');
    expect(getFtpCrumbs('ftp://host:2121/a%20b/c')).toEqual([
      {
        path: 'ftp://host:2121/',
        name: 'host:2121',
      },
      {
        path: 'ftp://host:2121/a%20b',
        name: 'a b',
      },
      {
        path: 'ftp://host:2121/a%20b/c',
        name: 'c',
      },
    ]);
    expect(encodeFtpSegment('a b')).toBe('a%20b');
  });
});
