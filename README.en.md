<p align="center">
  <img src="./src/assets/icons/logo-1024x1024.png" width="96" alt="Sigma File Manager">
</p>

<h1 align="center">Sigma File Manager</h1>

<p align="center">
  Unofficial fork of an open-source file manager for Windows, Linux and macOS.
</p>

<p align="center">
  <a href="./README.md">Русский</a>
</p>

## About

This is a significantly reworked unofficial fork of [Sigma File Manager](https://github.com/aleksey-hoffman/sigma-file-manager) by Aleksey Hoffman. This fork is not affiliated with the original project's author.

## Features

- Multiple view modes: thumbnails, list and table; column and view settings are remembered per folder.
- Tabs, split view, and recent files and folders with pinning; overflow arrows, scrollbar thumb and a tab list for many tabs.
- Local and network locations: drives, FTP, SMB/UNC and mapped network drives; copying files from FTP to a local disk.
- Export and import of user data: settings, workspaces, statistics, extensions and their storage.
- Quick filter, global search, favorites, tags and history.
- File preview, ZIP archives, extensions and a multilingual interface.
- Windows Explorer integration: default file manager, Open / Save dialogs and optional portable autostart.
- Windows shortcuts (`.lnk`), including creating a desktop shortcut, with the source name and target icon.
- Reworked actions bar: tab management, copying paths and names of selected files and folders, recent items.
- Built-in online updates and the changelog have been removed: the app is updated together with its source code.

## Installation

The ready-to-install Windows x64 installer is available on the [latest release](https://github.com/Frommer-droid/sigma-file-manager/releases/latest) page. The installer is in Russian, installs per user and contains no personal data.

Prebuilt Linux and macOS packages are not published; build the app from source instead.

## Build from source

Requirements: Node.js 24.16 or newer, Rust 1.92 or newer and the [Tauri system prerequisites](https://v2.tauri.app/start/prerequisites/) for your OS.

Install dependencies and start the app in development mode:

```bash
npm ci
npm run tauri:dev
```

Build the portable executable:

```bash
npm run tauri:build:portable
```

The resulting executable is written to `src-tauri/target/release/sigma-file-manager.exe`.

## License and attribution

This project is licensed under the [GNU GPLv3 or later](./LICENSE.md).

- Original code: Copyright © 2021 - present Aleksey Hoffman, [original repository](https://github.com/aleksey-hoffman/sigma-file-manager).
- Modifications in this fork: Copyright © 2026 Frommer-droid, [fork repository](https://github.com/Frommer-droid/sigma-file-manager).

See [NOTICE](./NOTICE) for details.
