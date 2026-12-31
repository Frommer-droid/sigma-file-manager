// SPDX-License-Identifier: GPL-3.0-or-later
// License: GNU GPLv3 or later. See the license file in the project root for more information.
// Copyright © 2021 - present Aleksey Hoffman. All rights reserved.

import { describe, expect, it } from 'vitest';
import externalLinks from '@/data/external-links';

describe('external links', () => {
  it('points project links to the fork repository and keeps a link to the original project', () => {
    expect(externalLinks.githubRepoLink).toBe('https://github.com/Frommer-droid/sigma-file-manager');
    expect(externalLinks.githubIssuesLink).toBe('https://github.com/Frommer-droid/sigma-file-manager/issues/');
    expect(externalLinks.githubAllReleases).toBe('https://github.com/Frommer-droid/sigma-file-manager/releases');
    expect(externalLinks.extensionsTypesUrl).toBe(
      'https://raw.githubusercontent.com/Frommer-droid/sigma-file-manager/main/packages/api/index.d.ts',
    );
    expect(externalLinks.originalGithubRepoLink).toBe('https://github.com/aleksey-hoffman/sigma-file-manager');
    expect(externalLinks.originalGithubUserLink).toBe('https://github.com/aleksey-hoffman');
  });
});
