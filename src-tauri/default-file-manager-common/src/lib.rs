// SPDX-License-Identifier: GPL-3.0-or-later
// License: GNU GPLv3 or later. See the license file in the project root for more information.
// Copyright © 2021 - present Aleksey Hoffman. All rights reserved.

use serde::{Deserialize, Serialize};

pub const DEFAULT_FILE_MANAGER_DATA_DIR_NAME: &str = "com.sigma-file-manager.default-file-manager";
pub const DEFAULT_FILE_MANAGER_LAUNCH_TARGET_FILE_NAME: &str = "launch-target.txt";
pub const DEFAULT_FILE_MANAGER_REGISTRY_SNAPSHOT_FILE_NAME: &str = "registry-snapshot.json";

pub const FOLDER_OPEN_COMMAND_KEY: &str = r"SOFTWARE\Classes\Folder\shell\open\command";
pub const FOLDER_EXPLORE_COMMAND_KEY: &str = r"SOFTWARE\Classes\Folder\shell\explore\command";
pub const OPEN_NEW_WINDOW_COMMAND_KEY: &str =
    r"SOFTWARE\Classes\CLSID\{52205fd8-5dfb-447d-801a-d0b52f2e83e1}\shell\opennewwindow\command";

pub const ROOT_REGISTRY_KEYS: [&str; 3] = [
    r"SOFTWARE\Classes\Folder\shell\open",
    r"SOFTWARE\Classes\Folder\shell\explore",
    r"SOFTWARE\Classes\CLSID\{52205fd8-5dfb-447d-801a-d0b52f2e83e1}",
];

pub const SNAPSHOT_VERSION: u32 = 1;

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
pub struct RegistryValueSnapshot {
    pub name: String,
    pub value_type: String,
    pub bytes: Vec<u8>,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
pub struct RegistryKeySnapshot {
    pub path: String,
    pub existed: bool,
    pub values: Vec<RegistryValueSnapshot>,
    pub subkeys: Vec<RegistryKeySnapshot>,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct DefaultFileManagerRegistrySnapshot {
    pub version: u32,
    pub created_at_unix_seconds: u64,
    pub executable_path: String,
    // The parent contains third-party commands. Never snapshot/replace its entire tree.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub original_folder_priority: Option<String>,
    pub original_keys: Vec<RegistryKeySnapshot>,
    pub owned_keys: Vec<RegistryKeySnapshot>,
}

fn registry_key_is_within_root(key: &RegistryKeySnapshot, root_path: &str) -> bool {
    let path_is_valid = key.path == root_path
        || key
            .path
            .strip_prefix(root_path)
            .is_some_and(|suffix| suffix.starts_with('\\'));
    path_is_valid
        && (key.existed || (key.values.is_empty() && key.subkeys.is_empty()))
        && key
            .subkeys
            .iter()
            .all(|subkey| registry_key_is_within_root(subkey, root_path))
}

pub fn registry_roots_are_valid(
    roots: &[RegistryKeySnapshot],
    expected_root_paths: &[&str],
) -> bool {
    roots.len() == expected_root_paths.len()
        && roots
            .iter()
            .zip(expected_root_paths)
            .all(|(root, expected_path)| {
                root.path == *expected_path && registry_key_is_within_root(root, expected_path)
            })
}

pub fn snapshot_is_valid(
    snapshot: &DefaultFileManagerRegistrySnapshot,
    expected_root_paths: &[&str],
) -> bool {
    snapshot.version == SNAPSHOT_VERSION
        && registry_roots_are_valid(&snapshot.original_keys, expected_root_paths)
        && registry_roots_are_valid(&snapshot.owned_keys, expected_root_paths)
}

#[cfg(windows)]
pub mod folder_priority {
    use std::io::ErrorKind;
    use winreg::{
        enums::{HKEY_CURRENT_USER, KEY_QUERY_VALUE, KEY_SET_VALUE, REG_SZ},
        types::FromRegValue,
        RegKey,
    };

    const SHELL: &str = r"SOFTWARE\Classes\Folder\shell";

    fn is_qttabbar(value: &str) -> bool {
        value
            .split(',')
            .next()
            .unwrap_or_default()
            .trim()
            .split_once('.')
            .is_some_and(|(prefix, _)| prefix.eq_ignore_ascii_case("QTTabBar"))
    }

    fn read(key: &RegKey) -> Result<Option<String>, String> {
        match key.get_raw_value("") {
            Ok(raw) if raw.vtype == REG_SZ => String::from_reg_value(&raw)
                .map(Some)
                .map_err(|e| e.to_string()),
            Ok(_) => Ok(None),
            Err(e) if e.kind() == ErrorKind::NotFound => Ok(None),
            Err(e) => Err(e.to_string()),
        }
    }

    pub fn conflict() -> Result<Option<String>, String> {
        match RegKey::predef(HKEY_CURRENT_USER).open_subkey(SHELL) {
            Ok(key) => Ok(read(&key)?.filter(|v| is_qttabbar(v))),
            Err(e) if e.kind() == ErrorKind::NotFound => Ok(None),
            Err(e) => Err(e.to_string()),
        }
    }

    fn change(key: &RegKey, original: &str, enable: bool) -> Result<bool, String> {
        if !is_qttabbar(original) {
            return Err("Invalid folder priority backup".into());
        }
        let owned = format!("open, {original}");
        let (from, to) = if enable {
            (original, owned.as_str())
        } else {
            (owned.as_str(), original)
        };
        let current = read(key)?;
        if current.as_deref() != Some(from) {
            if enable && current.as_deref() != Some(to) {
                return Err("Folder priority changed while enabling Sigma".into());
            }
            // Another program changed the order after registration. Leave it untouched.
            return Ok(false);
        }
        key.set_value("", &to).map_err(|e| e.to_string())?;
        Ok(true)
    }

    pub fn apply(original: Option<&str>, enable: bool) -> Result<(), String> {
        let Some(original) = original else {
            return Ok(());
        };
        let key = RegKey::predef(HKEY_CURRENT_USER)
            .open_subkey_with_flags(SHELL, KEY_QUERY_VALUE | KEY_SET_VALUE)
            .map_err(|e| e.to_string())?;
        if change(&key, original, enable)? {
            #[link(name = "shell32")]
            extern "system" {
                fn SHChangeNotify(event: i32, flags: u32, item1: *const u8, item2: *const u8);
            }
            // SHCNE_ASSOCCHANGED, SHCNF_IDLIST, no item identifiers.
            unsafe { SHChangeNotify(0x08000000, 0, std::ptr::null(), std::ptr::null()) };
        }
        Ok(())
    }

    #[cfg(test)]
    mod tests {
        use super::*;

        #[test]
        fn round_trip_does_not_overwrite_an_external_order_or_sibling_values() {
            let hkcu = RegKey::predef(HKEY_CURRENT_USER);
            let path = format!(r"Software\SigmaFolderPriorityTest-{}", std::process::id());
            let (key, disposition) = hkcu.create_subkey(&path).unwrap();
            assert_eq!(disposition, winreg::enums::REG_CREATED_NEW_KEY);
            let original = "QTTabBar.openInTab, QTTabBar.openNewTab, opennewwindow";
            key.set_value("", &original).unwrap();
            key.set_value("other", &"keep").unwrap();
            assert!(change(&key, original, true).unwrap());
            assert_eq!(read(&key).unwrap().unwrap(), format!("open, {original}"));
            assert!(!change(&key, original, true).unwrap());
            assert!(change(&key, original, false).unwrap());
            assert_eq!(read(&key).unwrap().unwrap(), original);
            assert!(change(&key, original, true).unwrap());
            key.set_value("", &"third-party").unwrap();
            assert!(!change(&key, original, false).unwrap());
            assert_eq!(read(&key).unwrap().unwrap(), "third-party");
            assert_eq!(key.get_value::<String, _>("other").unwrap(), "keep");
            drop(key);
            hkcu.delete_subkey(&path).unwrap();
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn snapshot_validation_rejects_paths_outside_owned_roots() {
        let expected_roots = [r"SOFTWARE\Classes\Folder\shell\open"];
        let invalid_root = RegistryKeySnapshot {
            path: expected_roots[0].to_string(),
            existed: true,
            values: Vec::new(),
            subkeys: vec![RegistryKeySnapshot {
                path: r"SOFTWARE\Microsoft\Windows\CurrentVersion\Run".to_string(),
                existed: true,
                values: Vec::new(),
                subkeys: Vec::new(),
            }],
        };
        let snapshot = DefaultFileManagerRegistrySnapshot {
            version: SNAPSHOT_VERSION,
            original_folder_priority: None,
            created_at_unix_seconds: 1,
            executable_path: "application.exe".to_string(),
            original_keys: vec![invalid_root.clone()],
            owned_keys: vec![invalid_root],
        };

        assert!(!snapshot_is_valid(&snapshot, &expected_roots));
    }
}
