// SPDX-License-Identifier: GPL-3.0-or-later
// License: GNU GPLv3 or later. See the license file in the project root for more information.
// Copyright © 2021 - present Aleksey Hoffman. All rights reserved.

use super::types::NetworkLocation;

#[cfg(windows)]
fn parse_network_location_target(target: &str) -> Option<(String, String)> {
    use super::ftp::FtpUrl;

    let trimmed = target.trim();

    if let Ok(url) = FtpUrl::parse(trimmed) {
        return Some((url.canonical(), "ftp".to_string()));
    }

    let normalized = trimmed.replace('/', "\\");
    let unc_path = normalized.strip_prefix("\\\\")?;
    let mut segments = unc_path.split('\\').filter(|segment| !segment.is_empty());
    let host = segments.next()?;
    let share = segments.next()?;
    let rest: Vec<&str> = segments.collect();
    let mut path = format!("//{host}/{share}");

    if !rest.is_empty() {
        path.push('/');
        path.push_str(&rest.join("/"));
    }

    Some((path, "smb".to_string()))
}

#[cfg(windows)]
fn read_shortcut_location(name: &str, shortcut_path: &std::path::Path) -> Option<NetworkLocation> {
    use super::read::{resolve_windows_shortcut_description, resolve_windows_shortcut_target};

    let (path, protocol) = resolve_windows_shortcut_description(shortcut_path)
        .and_then(|target| parse_network_location_target(&target))
        .or_else(|| {
            resolve_windows_shortcut_target(shortcut_path)
                .and_then(|target| parse_network_location_target(&target))
        })?;

    Some(NetworkLocation {
        name: name.trim().to_string(),
        path,
        protocol,
    })
}

#[cfg(windows)]
pub fn read_network_locations_from(shortcuts_directory: &std::path::Path) -> Vec<NetworkLocation> {
    use std::fs;

    let Ok(entries) = fs::read_dir(shortcuts_directory) else {
        return Vec::new();
    };

    let mut locations = Vec::new();

    for entry in entries.flatten() {
        let path = entry.path();

        if path.is_dir() {
            let name = entry.file_name().to_string_lossy().trim().to_string();

            if name.is_empty() {
                continue;
            }

            let target_shortcut = path.join("target.lnk");

            if !target_shortcut.is_file() {
                continue;
            }

            if let Some(location) = read_shortcut_location(&name, &target_shortcut) {
                locations.push(location);
            }

            continue;
        }

        let is_shortcut = path
            .extension()
            .is_some_and(|extension| extension.eq_ignore_ascii_case("lnk"));

        if !is_shortcut {
            continue;
        }

        let Some(stem) = path.file_stem() else {
            continue;
        };
        let name = stem.to_string_lossy().trim().to_string();

        if name.is_empty() {
            continue;
        }

        if let Some(location) = read_shortcut_location(&name, &path) {
            locations.push(location);
        }
    }

    locations.sort_by_cached_key(|location| location.name.to_lowercase());
    locations.dedup_by(|first, second| first.path == second.path);

    locations
}

#[cfg(windows)]
pub fn get_windows_network_locations() -> Result<Vec<NetworkLocation>, String> {
    let Some(config_directory) = dirs::config_dir() else {
        return Ok(Vec::new());
    };
    let shortcuts_directory = config_directory
        .join("Microsoft")
        .join("Windows")
        .join("Network Shortcuts");

    Ok(read_network_locations_from(&shortcuts_directory))
}

#[cfg(all(test, windows))]
mod tests {
    use super::read_network_locations_from;
    use std::fs;
    use std::path::Path;
    use std::process::Command;

    fn create_ftp_shortcut(shortcut_path: &Path, description: &str) {
        let escaped_shortcut_path = shortcut_path.to_string_lossy().replace('\'', "''");
        let escaped_description = description.replace('\'', "''");
        let command = format!(
            "$shortcut = (New-Object -ComObject WScript.Shell).CreateShortcut('{escaped_shortcut_path}'); $shortcut.Description = '{escaped_description}'; $shortcut.Save()"
        );
        let status = Command::new("powershell.exe")
            .args(["-NoProfile", "-NonInteractive", "-Command", &command])
            .status()
            .expect("shortcut creation command should run");

        assert!(status.success());
    }

    fn create_network_target_shortcut(shortcut_path: &Path, target: &str) {
        let escaped_shortcut_path = shortcut_path.to_string_lossy().replace('\'', "''");
        let escaped_target = target.replace('\'', "''");
        let command = format!(
            "$shortcut = (New-Object -ComObject WScript.Shell).CreateShortcut('{escaped_shortcut_path}'); $shortcut.Description = '{escaped_target}'; $shortcut.Save()"
        );
        let status = Command::new("powershell.exe")
            .args(["-NoProfile", "-NonInteractive", "-Command", &command])
            .status()
            .expect("shortcut creation command should run");

        assert!(status.success());
    }

    #[test]
    fn reads_ftp_network_locations_from_shortcuts() {
        let temp_directory = tempfile::tempdir().expect("temp dir should be created");
        let shortcuts_directory = temp_directory.path();
        let location_directory = shortcuts_directory.join("RN 10 Pro");
        fs::create_dir(&location_directory).expect("location directory should be created");
        create_ftp_shortcut(
            &location_directory.join("target.lnk"),
            "ftp://192.168.0.100:9999/",
        );

        let credential_shortcut = shortcuts_directory.join("Private FTP.lnk");
        create_ftp_shortcut(
            &credential_shortcut,
            "ftp://user:secret@example.com:2121/pub/",
        );

        let locations = read_network_locations_from(shortcuts_directory);

        assert_eq!(locations.len(), 2);
        assert_eq!(locations[0].name, "Private FTP");
        assert_eq!(locations[0].path, "ftp://example.com:2121/pub");
        assert_eq!(locations[0].protocol, "ftp");
        assert_eq!(locations[1].name, "RN 10 Pro");
        assert_eq!(locations[1].path, "ftp://192.168.0.100:9999/");
        assert_eq!(locations[1].protocol, "ftp");
    }

    #[test]
    fn reads_smb_network_locations_from_shortcuts() {
        let temp_directory = tempfile::tempdir().expect("temp dir should be created");
        let shortcuts_directory = temp_directory.path();
        let shortcut = shortcuts_directory.join("Laptop Z.lnk");
        create_network_target_shortcut(&shortcut, r"\\192.168.0.104\D");

        let locations = read_network_locations_from(shortcuts_directory);

        assert_eq!(locations.len(), 1);
        assert_eq!(locations[0].name, "Laptop Z");
        assert_eq!(locations[0].path, "//192.168.0.104/D");
        assert_eq!(locations[0].protocol, "smb");
    }
}
