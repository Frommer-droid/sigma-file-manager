// SPDX-License-Identifier: GPL-3.0-or-later
// License: GNU GPLv3 or later. See the license file in the project root for more information.

//! Portable startup belongs to this Windows account. Never import it from portable settings.
use std::io::ErrorKind;
use std::path::Path;
use winreg::enums::{HKEY_CURRENT_USER, KEY_QUERY_VALUE, KEY_SET_VALUE, REG_SZ};
use winreg::transaction::Transaction;
use winreg::RegKey;

use crate::{app_dirs, SIGMA_AUTOSTART_CLI_FLAG};

const RUN_KEY: &str = r"Software\Microsoft\Windows\CurrentVersion\Run";
const ENTRY: &str = "Sigma File Manager (Portable)";

fn command(exe: &str) -> String {
    format!("\"{exe}\" {SIGMA_AUTOSTART_CLI_FLAG}")
}

fn read_entry(key: &RegKey) -> Result<Option<String>, String> {
    match key.get_raw_value(ENTRY) {
        Err(e) if e.kind() == ErrorKind::NotFound => Ok(None),
        Err(e) => Err(e.to_string()),
        Ok(value) if value.vtype == REG_SZ => {
            use winreg::types::FromRegValue;
            String::from_reg_value(&value)
                .map(Some)
                .map_err(|e| e.to_string())
        }
        Ok(_) => Err("The portable startup entry belongs to another application.".into()),
    }
}

fn owns_entry(value: &str, exe: &str) -> Result<bool, String> {
    if value.eq_ignore_ascii_case(&command(exe)) {
        return Ok(true);
    }
    // Allow explicit re-registration after moving the folder, but never replace
    // a second live copy or a manually edited command line.
    let old = value
        .strip_prefix('"')
        .and_then(|s| s.strip_suffix(SIGMA_AUTOSTART_CLI_FLAG))
        .and_then(|s| s.strip_suffix("\" "))
        .filter(|s| !s.contains('"') && Path::new(s).is_absolute())
        .filter(|s| Path::new(s).file_name() == Path::new(exe).file_name());
    if let Some(path) = old {
        if !Path::new(path).try_exists().map_err(|e| e.to_string())? {
            return Ok(false);
        }
    }
    Err("Another startup command is registered for Sigma File Manager (Portable).".into())
}

/// A missing argument is a read-only status request. The caller never supplies a path.
#[tauri::command]
pub fn portable_autostart(enabled: Option<bool>) -> Result<bool, String> {
    if !app_dirs::is_portable() || app_dirs::is_isolated() {
        return Err("Portable startup is unavailable for this profile.".into());
    }
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    let exe = exe.to_str().ok_or("Unsupported executable path")?;
    let user = RegKey::predef(HKEY_CURRENT_USER);
    let Some(enabled) = enabled else {
        let key = match user.open_subkey(RUN_KEY) {
            Ok(key) => key,
            Err(e) if e.kind() == ErrorKind::NotFound => return Ok(false),
            Err(e) => return Err(e.to_string()),
        };
        return read_entry(&key)?.map_or(Ok(false), |value| owns_entry(&value, exe));
    };

    let tx = Transaction::new().map_err(|e| e.to_string())?;
    let access = KEY_QUERY_VALUE | KEY_SET_VALUE;
    let key = if enabled {
        user.create_subkey_transacted_with_flags(RUN_KEY, &tx, access)
            .map_err(|e| e.to_string())?
            .0
    } else {
        match user.open_subkey_transacted_with_flags(RUN_KEY, &tx, access) {
            Ok(key) => key,
            Err(e) if e.kind() == ErrorKind::NotFound => return Ok(false),
            Err(e) => return Err(e.to_string()),
        }
    };
    let current = read_entry(&key)?.map_or(Ok(false), |value| owns_entry(&value, exe))?;
    if current != enabled {
        if enabled {
            key.set_value(ENTRY, &command(exe))
        } else {
            key.delete_value(ENTRY)
        }
        .map_err(|e| e.to_string())?;
        drop(key);
        tx.commit().map_err(|e| e.to_string())?;
    }
    Ok(enabled)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn quotes_the_exe_and_preserves_custom_arguments() {
        let exe = r"C:\Portable Apps\Sigma.exe";
        let value = command(exe);
        assert_eq!(value, r#""C:\Portable Apps\Sigma.exe" --sigma-autostart"#);
        assert!(owns_entry(&value, exe).unwrap());
        assert!(owns_entry(&format!("{value} --custom"), exe).is_err());
        assert!(owns_entry("other.exe", exe).is_err());
    }

    #[test]
    fn moved_folder_can_be_registered_again_without_taking_over_a_live_copy() {
        let dir = tempfile::tempdir().unwrap();
        let old = dir.path().join("Sigma.exe");
        let value = command(old.to_str().unwrap());
        assert!(owns_entry(&value, "different.exe").is_err());
        assert!(!owns_entry(&value, "Sigma.exe").unwrap());
        std::fs::write(&old, b"test").unwrap();
        assert!(owns_entry(&value, "Sigma.exe").is_err());
    }
}
