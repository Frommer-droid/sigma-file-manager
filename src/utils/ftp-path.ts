// SPDX-License-Identifier: GPL-3.0-or-later
// License: GNU GPLv3 or later. See the license file in the project root for more information.
// Copyright © 2021 - present Aleksey Hoffman. All rights reserved.

export type FtpPathParts = {
  /** Host and port without credentials, lowercased; default port 21 is omitted. */
  authority: string;
  /** Path segments as they appear in the URL (still percent-encoded). */
  rawSegments: string[];
  /** Decoded path segments for display. */
  segments: string[];
  /** Whether the server part is followed by a slash. */
  hasRootSlash: boolean;
};

function normalizeFtpInput(path: string): string {
  return path.trim().replace(/\\/g, '/');
}

export function isFtpPath(path: string): boolean {
  return /^ftp:\/\//i.test(normalizeFtpInput(path));
}

export function decodeFtpSegment(segment: string): string {
  try {
    return decodeURIComponent(segment);
  }
  catch {
    return segment;
  }
}

/** Same set of characters as the `urlencoding` crate uses on the backend. */
export function encodeFtpSegment(segment: string): string {
  const bytes = new TextEncoder().encode(segment);
  let encoded = '';

  for (const byte of bytes) {
    const character = String.fromCharCode(byte);
    const isUnreserved = /[A-Za-z0-9\-_.~]/.test(character);
    encoded += isUnreserved ? character : `%${byte.toString(16).toUpperCase().padStart(2, '0')}`;
  }

  return encoded;
}

export function parseFtpPathParts(path: string): FtpPathParts | null {
  const trimmed = normalizeFtpInput(path);

  if (!/^ftp:\/\//i.test(trimmed)) {
    return null;
  }

  const rest = trimmed.slice(6);
  const slashIndex = rest.indexOf('/');
  const rawAuthority = slashIndex === -1 ? rest : rest.slice(0, slashIndex);
  const rawPath = slashIndex === -1 ? '' : rest.slice(slashIndex);

  if (!rawAuthority) {
    return null;
  }

  const credentialsIndex = rawAuthority.lastIndexOf('@');
  const hostPort = credentialsIndex === -1 ? rawAuthority : rawAuthority.slice(credentialsIndex + 1);

  if (!hostPort) {
    return null;
  }

  let host = hostPort;
  let portText = '';
  let isIpv6 = false;

  if (hostPort.startsWith('[')) {
    const closingIndex = hostPort.indexOf(']');

    if (closingIndex === -1) {
      return null;
    }

    host = hostPort.slice(1, closingIndex);
    const remainder = hostPort.slice(closingIndex + 1);

    if (remainder.startsWith(':')) {
      portText = remainder.slice(1);
    }
    else if (remainder) {
      return null;
    }

    isIpv6 = true;
  }
  else if (hostPort.includes(':')) {
    const colonIndex = hostPort.lastIndexOf(':');
    const possiblePort = hostPort.slice(colonIndex + 1);

    if (possiblePort && /^\d+$/.test(possiblePort)) {
      host = hostPort.slice(0, colonIndex);
      portText = possiblePort;
    }
  }

  if (!host) {
    return null;
  }

  let port = 21;

  if (portText) {
    port = Number(portText);

    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      return null;
    }
  }

  const normalizedHost = host.toLowerCase();
  const hostForAuthority = isIpv6 ? `[${normalizedHost}]` : normalizedHost;
  const authority = port === 21 ? hostForAuthority : `${hostForAuthority}:${port}`;
  const rawSegments = rawPath.split('/').filter(Boolean);

  return {
    authority,
    rawSegments,
    segments: rawSegments.map(decodeFtpSegment),
    hasRootSlash: rawPath.startsWith('/'),
  };
}

export function getFtpAuthority(path: string): string {
  return parseFtpPathParts(path)?.authority ?? '';
}

export function getFtpSegments(path: string): string[] {
  return parseFtpPathParts(path)?.segments ?? [];
}

export function canonicalizeFtpPath(path: string): string {
  const parts = parseFtpPathParts(path);

  if (!parts) {
    return path.replace(/^ftp:\/\//i, 'ftp://');
  }

  if (parts.rawSegments.length === 0) {
    return `ftp://${parts.authority}/`;
  }

  return `ftp://${parts.authority}/${parts.rawSegments.join('/')}`;
}

export function getFtpRootPath(path: string): string {
  const parts = parseFtpPathParts(path);
  return parts ? `ftp://${parts.authority}/` : path;
}

export function getFtpParentPath(path: string): string | null {
  const parts = parseFtpPathParts(path);

  if (!parts || parts.rawSegments.length === 0) {
    return null;
  }

  const parentSegments = parts.rawSegments.slice(0, -1);

  if (parentSegments.length === 0) {
    return `ftp://${parts.authority}/`;
  }

  return `ftp://${parts.authority}/${parentSegments.join('/')}`;
}

export function isFtpRootPath(path: string): boolean {
  const parts = parseFtpPathParts(path);
  return Boolean(parts && parts.rawSegments.length === 0);
}

export function joinFtpPath(parentPath: string, childName: string): string {
  const parts = parseFtpPathParts(parentPath);

  if (!parts) {
    return parentPath;
  }

  const trimmedChildName = childName.replace(/^\/+|\/+$/g, '');

  if (!trimmedChildName) {
    return canonicalizeFtpPath(parentPath);
  }

  return `ftp://${parts.authority}/${[...parts.rawSegments, encodeFtpSegment(trimmedChildName)].join('/')}`;
}

export type FtpCrumb = {
  path: string;
  name: string;
};

export function getFtpCrumbs(path: string): FtpCrumb[] {
  const parts = parseFtpPathParts(path);

  if (!parts) {
    return [];
  }

  const crumbs: FtpCrumb[] = [{
    path: `ftp://${parts.authority}/`,
    name: parts.authority,
  }];

  parts.segments.forEach((segment, index) => {
    crumbs.push({
      path: `ftp://${parts.authority}/${parts.rawSegments.slice(0, index + 1).join('/')}`,
      name: segment,
    });
  });

  return crumbs;
}
