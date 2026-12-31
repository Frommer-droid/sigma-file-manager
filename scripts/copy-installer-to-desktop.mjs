import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const currentFilePath = fileURLToPath(import.meta.url);
const scriptsDirectory = path.dirname(currentFilePath);
const rootDirectory = path.resolve(scriptsDirectory, '..');
const bundleDirectory = path.join(rootDirectory, 'src-tauri', 'target', 'release', 'bundle', 'nsis');
const installerPattern = /^Sigma File Manager_.+_x64-setup\.exe$/;
const legacyInstallerPattern = /^Sigma-File-Manager-.+-windows-setup\.exe$/;

function expandWindowsVariables(value) {
  return value.replace(/%([^%]+)%/g, (match, variable) => process.env[variable] ?? match);
}

function resolveDesktopDirectory() {
  if (process.platform === 'win32') {
    for (const executable of ['pwsh', 'powershell']) {
      try {
        const output = execFileSync(
          executable,
          [
            '-NoProfile',
            '-NonInteractive',
            '-Command',
            `[Console]::OutputEncoding = [System.Text.Encoding]::UTF8; [Environment]::GetFolderPath('Desktop')`,
          ],
          {
            encoding: 'utf8',
            windowsHide: true,
          },
        ).trim();
        if (output && existsSync(output)) {
          return output;
        }
      }
      catch {
        // Try the next method.
      }
    }

    try {
      const output = execFileSync(
        'reg.exe',
        [
          'query',
          'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\User Shell Folders',
          '/v',
          'Desktop',
        ],
        {
          encoding: 'utf8',
          windowsHide: true,
        },
      );
      const match = output.match(/Desktop\s+REG_(?:EXPAND_)?SZ\s+(.+?)\s*$/m);
      if (match) {
        const expanded = expandWindowsVariables(match[1].trim());
        if (existsSync(expanded)) {
          return expanded;
        }
      }
    }
    catch {
      // Fall back to the default Desktop directory.
    }
  }

  const fallback = path.join(os.homedir(), 'Desktop');
  return existsSync(fallback) ? fallback : null;
}

function sha256(filePath) {
  return createHash('sha256').update(readFileSync(filePath)).digest('hex');
}

function main() {
  if (!existsSync(bundleDirectory)) {
    console.log('NSIS installer directory not found; skipping desktop copy.');
    return;
  }

  const installers = readdirSync(bundleDirectory)
    .filter(name => installerPattern.test(name))
    .map((name) => {
      const filePath = path.join(bundleDirectory, name);
      return {
        name,
        filePath,
        modifiedAt: statSync(filePath).mtimeMs,
      };
    })
    .sort((first, second) => second.modifiedAt - first.modifiedAt);

  if (installers.length === 0) {
    console.log('NSIS installer not found; skipping desktop copy.');
    return;
  }

  const desktopDirectory = resolveDesktopDirectory();
  if (!desktopDirectory) {
    throw new Error('Desktop directory could not be resolved.');
  }

  mkdirSync(desktopDirectory, { recursive: true });

  const installer = installers[0];
  const destinationPath = path.join(desktopDirectory, installer.name);
  copyFileSync(installer.filePath, destinationPath);

  const sourceHash = sha256(installer.filePath);
  const destinationHash = sha256(destinationPath);
  if (
    sourceHash !== destinationHash
    || statSync(installer.filePath).size !== statSync(destinationPath).size
  ) {
    throw new Error(`Installer move verification failed: ${destinationPath}`);
  }

  rmSync(installer.filePath, { force: true });

  for (const entry of readdirSync(desktopDirectory)) {
    if (
      entry !== installer.name
      && (installerPattern.test(entry) || legacyInstallerPattern.test(entry))
    ) {
      rmSync(path.join(desktopDirectory, entry), { force: true });
      console.log(`Removed older installer: ${entry}`);
    }
  }

  console.log(`Installer moved to ${destinationPath}`);
  console.log(`SHA-256: ${destinationHash}`);
}

main();
