// SPDX-License-Identifier: GPL-3.0-or-later
// License: GNU GPLv3 or later. See the license file in the project root for more information.
// Copyright © 2021 - present Aleksey Hoffman. All rights reserved.

import {
  afterEach, describe, expect, it, vi,
} from 'vitest';
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import DeleteConfirmDialog from '../delete-confirm-dialog.vue';

vi.mock('vue-i18n', async importOriginal => ({
  ...await importOriginal<typeof import('vue-i18n')>(),
  useI18n: () => ({ t: (key: string) => key }),
}));

enableAutoUnmount(afterEach);

async function mountDialog(paths: string[]) {
  mount(DeleteConfirmDialog, {
    props: {
      open: true,
      paths,
    },
    attachTo: document.body,
  });
  await flushPromises();
}

function confirmButton() {
  return document.querySelector<HTMLButtonElement>('.sigma-ui-button--destructive');
}

describe('DeleteConfirmDialog', () => {
  it('focuses the delete button so Enter confirms right away', async () => {
    await mountDialog(['C:/Users/Frommer/Documents/a.txt', 'C:/Users/Frommer/Documents/b.txt']);

    expect(confirmButton()?.textContent).toContain('fileBrowser.actions.delete');
    expect(document.activeElement).toBe(confirmButton());
  });
});
