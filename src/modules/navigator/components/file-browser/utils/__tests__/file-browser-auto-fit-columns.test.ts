// SPDX-License-Identifier: GPL-3.0-or-later
// License: GNU GPLv3 or later. See the license file in the project root for more information.
// Copyright © 2021 - present Aleksey Hoffman. All rights reserved.

import { describe, expect, it } from 'vitest';
import type { DirEntry } from '@/types/dir-entry';
import type { DateTime, ListReorderableColumnId } from '@/types/user-settings';
import {
  buildAutoFitListColumnsTemplate,
  computeAutoFitColumnWidths,
  getAutoFitHeaderWidth,
  type FileBrowserAutoFitTextContext,
} from '../file-browser-auto-fit-columns';

function createEntry(name: string, overrides: Partial<DirEntry> = {}): DirEntry {
  const isDirectory = overrides.is_dir ?? false;

  return {
    name,
    path: `/folder/${name}`,
    is_dir: isDirectory,
    is_file: !isDirectory,
    is_hidden: false,
    is_symlink: false,
    size: 0,
    created_time: 0,
    modified_time: 0,
    accessed_time: 0,
    item_count: null,
    ext: null,
    mime: null,
    ...overrides,
  };
}

const dateTime: DateTime = {
  month: 'short',
  regionalFormat: {
    code: 'ru-RU',
    name: 'ru-RU',
  },
  autoDetectRegionalFormat: false,
  hour12: false,
  showRelativeDates: false,
  properties: {
    showSeconds: false,
    showMilliseconds: false,
  },
};

const kindLabels: Record<string, string> = {
  'fileBrowser.kinds.folder': 'Папка',
  'fileBrowser.kinds.file': 'Файл',
};

function createTextContext(): FileBrowserAutoFitTextContext {
  return {
    dirSizesStore: {
      getSize: () => undefined,
    } as unknown as FileBrowserAutoFitTextContext['dirSizesStore'],
    itemCountsStore: {
      mergeEntry: (entry: DirEntry) => entry,
    } as unknown as FileBrowserAutoFitTextContext['itemCountsStore'],
    linkMetadataStore: {
      mergeEntry: (entry: DirEntry) => entry,
    } as unknown as FileBrowserAutoFitTextContext['linkMetadataStore'],
    mediaDetailsStore: {
      getDetails: () => null,
    } as unknown as FileBrowserAutoFitTextContext['mediaDetailsStore'],
    userStatsStore: {
      tags: [],
      taggedItems: [],
    } as unknown as FileBrowserAutoFitTextContext['userStatsStore'],
    translate: (key: string) => kindLabels[key] ?? key,
    locale: 'ru',
    dateTime,
    referenceNowMs: 0,
    showHiddenFiles: false,
  };
}

describe('file-browser-auto-fit-columns', () => {
  it('includes header padding and header icons in header widths', () => {
    function measure(text: string) {
      return text.length * 6;
    }

    expect(getAutoFitHeaderWidth('extension', 'EXT', null, measure)).toBe(30);
    expect(getAutoFitHeaderWidth('extension', 'EXT', 'extension', measure)).toBe(50);
    expect(getAutoFitHeaderWidth('size', 'РАЗМЕР', null, measure)).toBe(68);
    expect(getAutoFitHeaderWidth('size', 'РАЗМЕР', 'size', measure)).toBe(88);
  });

  it('sizes columns by their widest value and ignores folder extensions', () => {
    const entries = [
      createEntry('folder.torrent', {
        is_dir: true,
        is_file: false,
        ext: 'torrent',
      }),
      createEntry('photo.exe', { ext: 'exe' }),
      createEntry('загрузка.torrent', { ext: 'torrent' }),
    ];
    const columns: ListReorderableColumnId[] = ['extension', 'kind'];
    const widths = computeAutoFitColumnWidths({
      entries,
      columns,
      sortColumn: null,
      getHeaderLabel: columnId => (columnId === 'extension' ? 'EXT' : 'Тип'),
      measureHeaderText: text => text.length * 6,
      measureCellText: text => text.length * 6,
      textContext: createTextContext(),
    });

    expect(widths).toEqual({
      extension: 44,
      kind: 32,
    });
  });

  it('builds a template with a flexible name column and content-sized other columns', () => {
    expect(buildAutoFitListColumnsTemplate({
      columns: ['extension', 'kind', 'size'],
      naturalWidths: {
        extension: 53,
        kind: 60,
        size: 96,
      },
      availableTrackWidth: 800,
    })).toBe('minmax(0, 1fr) 53px 60px 96px');
  });

  it('never lets overrides shrink a column below its content width', () => {
    expect(buildAutoFitListColumnsTemplate({
      columns: ['extension', 'kind'],
      naturalWidths: {
        extension: 53,
        kind: 60,
      },
      overrides: {
        extension: 30,
        kind: 120,
      },
      availableTrackWidth: 800,
    })).toBe('minmax(0, 1fr) 53px 120px');
  });

  it('clamps a dragged column to the available track width', () => {
    expect(buildAutoFitListColumnsTemplate({
      columns: ['extension', 'kind'],
      naturalWidths: {
        extension: 50,
        kind: 60,
      },
      previewWidths: {
        kind: 300,
      },
      availableTrackWidth: 160,
    })).toBe('minmax(0, 1fr) 50px 110px');
  });

  it('scales column widths down to avoid horizontal overflow when space is tight', () => {
    expect(buildAutoFitListColumnsTemplate({
      columns: ['extension', 'kind'],
      naturalWidths: {
        extension: 100,
        kind: 100,
      },
      availableTrackWidth: 150,
    })).toBe('minmax(0, 1fr) 75px 75px');
  });

  it('uses a flexible name column when there are no optional columns', () => {
    expect(buildAutoFitListColumnsTemplate({
      columns: [],
      naturalWidths: {},
      availableTrackWidth: 500,
    })).toBe('minmax(0, 1fr)');
  });
});
