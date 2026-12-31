// SPDX-License-Identifier: GPL-3.0-or-later
// License: GNU GPLv3 or later. See the license file in the project root for more information.
// Copyright © 2021 - present Aleksey Hoffman. All rights reserved.

import { invoke } from '@tauri-apps/api/core';
import { platform } from '@tauri-apps/plugin-os';
import type { DirEntry } from '@/types/dir-entry';

const WINDOWS_UNIQUE_ICON_EXTENSIONS = new Set([
  'exe',
  'dll',
  'ico',
  'lnk',
  'scr',
  'cpl',
  'msi',
  'appx',
  'msix',
]);

const LINUX_UNIQUE_ICON_EXTENSIONS = new Set([
  'desktop',
  'appimage',
]);

const MACOS_UNIQUE_ICON_EXTENSIONS = new Set([
  'icns',
]);

const MAX_ICON_CACHE_ENTRIES = 512;
const MAX_ICON_CACHE_CHARS = 4 * 1024 * 1024;
const SYSTEM_ICON_PREFETCH_CONCURRENCY = 6;

const systemIconCache = new Map<string, string | null>();
let cachedChars = 0;

function readIcon(key: string): string | null | undefined {
  const value = systemIconCache.get(key);

  if (value !== undefined) {
    systemIconCache.delete(key);
    systemIconCache.set(key, value);
  }

  return value;
}

// In-flight requests are deduplicated, so a completed key is inserted only once.
function cacheIcon(key: string, value: string | null): void {
  const cost = key.length + (value?.length ?? 0);
  if (cost > MAX_ICON_CACHE_CHARS) return;

  while (systemIconCache.size >= MAX_ICON_CACHE_ENTRIES || cachedChars + cost > MAX_ICON_CACHE_CHARS) {
    const oldest = systemIconCache.keys().next().value;
    if (oldest === undefined) break;
    cachedChars -= oldest.length + (systemIconCache.get(oldest)?.length ?? 0);
    systemIconCache.delete(oldest);
  }

  systemIconCache.set(key, value);
  cachedChars += cost;
}

const systemIconInFlight = new Map<string, Promise<string | null>>();

export interface SystemIconRequest {
  path: string;
  isDir: boolean;
  extension: string | null;
  size: number;
}

function isSystemIconRequestPath(path: string): boolean {
  const trimmed = path.trim();

  if (!trimmed || trimmed.includes('://')) {
    return false;
  }

  const lower = trimmed.toLowerCase();

  if (trimmed.startsWith('::{') || lower.startsWith('shell:')) {
    return false;
  }

  return true;
}

function getUniqueIconExtensions(): Set<string> {
  const currentPlatform = platform();

  if (currentPlatform === 'linux') {
    return LINUX_UNIQUE_ICON_EXTENSIONS;
  }

  if (currentPlatform === 'macos') {
    return MACOS_UNIQUE_ICON_EXTENSIONS;
  }

  return WINDOWS_UNIQUE_ICON_EXTENSIONS;
}

function isExtensionCacheKey(cacheKey: string): boolean {
  return cacheKey.startsWith('ext:');
}

async function runWithConcurrencyLimit<T>(
  items: T[],
  concurrency: number,
  worker: (item: T) => Promise<unknown>,
): Promise<void> {
  let nextItemIndex = 0;
  const workerCount = Math.min(concurrency, items.length);

  await Promise.all(Array.from({ length: workerCount }, async () => {
    while (nextItemIndex < items.length) {
      const itemIndex = nextItemIndex;
      nextItemIndex += 1;
      const item = items[itemIndex];

      if (item === undefined) {
        return;
      }

      await worker(item);
    }
  }));
}

export function getSystemIconCacheKey(request: SystemIconRequest): string {
  const iconSize = Math.max(8, Math.min(256, Math.round(request.size)));

  if (request.isDir) {
    return `dir:${request.path.toLowerCase()}:${iconSize}`;
  }

  const normalizedExtension = request.extension?.toLowerCase() ?? '';

  if (normalizedExtension && getUniqueIconExtensions().has(normalizedExtension)) {
    return `path:${request.path.toLowerCase()}:${iconSize}`;
  }

  return `ext:${normalizedExtension}:${iconSize}`;
}

export function getCachedSystemIcon(request: SystemIconRequest): string | null | undefined {
  if (!isSystemIconRequestPath(request.path)) {
    return null;
  }

  return readIcon(getSystemIconCacheKey(request));
}

export async function fetchSystemIconCached(request: SystemIconRequest): Promise<string | null> {
  const iconSize = Math.max(8, Math.min(256, Math.round(request.size)));
  const requestCacheKey = getSystemIconCacheKey({
    ...request,
    size: iconSize,
  });

  if (!isSystemIconRequestPath(request.path)) {
    return null;
  }

  const cached = readIcon(requestCacheKey);

  if (cached !== undefined) {
    return cached;
  }

  const existingRequest = systemIconInFlight.get(requestCacheKey);

  if (existingRequest) {
    return await existingRequest;
  }

  const requestPromise = invoke<string | null>('get_system_icon', {
    path: request.path,
    isDir: request.isDir,
    extension: request.extension,
    size: iconSize,
  })
    .then((result) => {
      if (result !== null || !isExtensionCacheKey(requestCacheKey)) {
        cacheIcon(requestCacheKey, result);
      }

      return result;
    })
    .catch(() => {
      if (!isExtensionCacheKey(requestCacheKey)) {
        cacheIcon(requestCacheKey, null);
      }

      return null;
    })
    .finally(() => {
      systemIconInFlight.delete(requestCacheKey);
    });

  systemIconInFlight.set(requestCacheKey, requestPromise);
  return await requestPromise;
}

export function prefetchSystemIconsForEntries(
  entries: DirEntry[],
  sizes: readonly number[],
): void {
  const pendingRequests = new Map<string, SystemIconRequest>();

  for (const entry of entries) {
    if (entry.drive_metadata) {
      continue;
    }

    for (const size of sizes) {
      const request: SystemIconRequest = {
        path: entry.path,
        isDir: entry.is_dir,
        extension: entry.ext,
        size,
      };
      const cacheKey = getSystemIconCacheKey(request);

      if (systemIconCache.has(cacheKey) || systemIconInFlight.has(cacheKey)) {
        continue;
      }

      pendingRequests.set(cacheKey, request);
    }
  }

  void runWithConcurrencyLimit(
    [...pendingRequests.values()],
    SYSTEM_ICON_PREFETCH_CONCURRENCY,
    request => fetchSystemIconCached(request),
  );
}
