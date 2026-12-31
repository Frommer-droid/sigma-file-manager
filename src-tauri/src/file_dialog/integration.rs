// SPDX-License-Identifier: GPL-3.0-or-later
// License: GNU GPLv3 or later. See the license file in the project root for more information.
// Copyright © 2021 - present Aleksey Hoffman. All rights reserved.

//! Registers the dialog DLL per user (HKCU, no admin rights) as the COM server of Windows'
//! FileOpenDialog and FileSaveDialog classes. Elevated apps ignore per-user COM registrations,
//! and 32-bit apps read another registry view, so both keep Windows' own dialog.
//!
//! The DLL is written under a name that carries a hash of its contents. Apps keep it loaded
//! until they exit, so an update writes a new file next to the old one instead of failing on
//! a locked file, and the old one is removed once no app holds it.

use std::path::{Path, PathBuf};
use std::sync::OnceLock;

use sfm_file_dialog_common::{
    DIALOG_CLSIDS, DLL_FILE_EXTENSION, DLL_FILE_NAME_PREFIX, FILE_DIALOG_DIR_NAME,
    LAUNCH_TARGET_FILE_NAME,
};
use sha2::{Digest, Sha256};
use winreg::enums::HKEY_CURRENT_USER;
use winreg::transaction::Transaction;
use winreg::RegKey;

use super::{IntegrationStatus, UnavailableReason};
use crate::default_file_manager::launcher;
use crate::windows_installation;

const DIALOG_DLL_BYTES: &[u8] =
    include_bytes!(concat!(env!("OUT_DIR"), "/sigma_file_manager_dialog.dll"));

pub fn data_directory() -> Option<PathBuf> {
    windows_installation::default_file_manager_data_dir()
        .map(|directory| directory.join(FILE_DIALOG_DIR_NAME))
}

fn current_dll_file_name() -> &'static str {
    static NAME: OnceLock<String> = OnceLock::new();
    NAME.get_or_init(|| {
        let digest = Sha256::digest(DIALOG_DLL_BYTES);
        let short_hash: String = digest[..6]
            .iter()
            .map(|byte| format!("{byte:02x}"))
            .collect();
        format!("{DLL_FILE_NAME_PREFIX}{short_hash}{DLL_FILE_EXTENSION}")
    })
}

fn managed_dll(path: &Path, directory: &Path) -> bool {
    path.parent() == Some(directory)
        && path.file_name().is_some_and(|name| {
            let name = name.to_string_lossy().to_ascii_lowercase();
            name.strip_prefix(DLL_FILE_NAME_PREFIX)
                .and_then(|s| s.strip_suffix(DLL_FILE_EXTENSION))
                .is_some_and(|hash| hash.len() == 12 && hash.bytes().all(|b| b.is_ascii_hexdigit()))
        })
}

fn is_our_dll(path: &str) -> bool {
    data_directory().is_some_and(|dir| managed_dll(Path::new(path), &dir))
}

fn target_file() -> Result<PathBuf, String> {
    Ok(data_directory()
        .ok_or("LOCALAPPDATA is unavailable")?
        .join(LAUNCH_TARGET_FILE_NAME))
}

fn targets_this_copy() -> bool {
    let Ok(target) =
        target_file().and_then(|path| std::fs::read_to_string(path).map_err(|e| e.to_string()))
    else {
        return false;
    };
    launcher::application_launch_target().is_ok_and(|exe| target.eq_ignore_ascii_case(&exe))
}

/// A DLL of one architecture can't load into processes of another. On ARM64 Windows x64 and
/// ARM64 apps run side by side and read the same registration, so one of them would lose its
/// dialogs entirely.
fn native_architecture_matches_build() -> bool {
    use windows::Win32::System::SystemInformation::{IMAGE_FILE_MACHINE, IMAGE_FILE_MACHINE_AMD64};
    use windows::Win32::System::Threading::{GetCurrentProcess, IsWow64Process2};

    if !cfg!(target_arch = "x86_64") {
        return false;
    }
    let mut process_machine = IMAGE_FILE_MACHINE::default();
    let mut native_machine = IMAGE_FILE_MACHINE::default();
    let queried = unsafe {
        IsWow64Process2(
            GetCurrentProcess(),
            &mut process_machine,
            Some(&mut native_machine),
        )
    };
    queried.is_ok() && native_machine == IMAGE_FILE_MACHINE_AMD64
}

pub fn unavailable_reason() -> Option<UnavailableReason> {
    if windows_installation::is_windows_store_installation() {
        return Some(UnavailableReason::MicrosoftStore);
    }
    if crate::app_dirs::is_isolated() {
        return Some(UnavailableReason::Isolated);
    }
    if !native_architecture_matches_build() {
        return Some(UnavailableReason::Architecture);
    }
    None
}

fn class_key_path(class_id: &str) -> String {
    format!(r"Software\Classes\CLSID\{class_id}")
}

fn server_key_path(class_id: &str) -> String {
    format!(r"{}\InprocServer32", class_key_path(class_id))
}

fn registered_dll(class_id: &str) -> Option<String> {
    RegKey::predef(HKEY_CURRENT_USER)
        .open_subkey(server_key_path(class_id))
        .and_then(|key| key.get_value::<String, _>(""))
        .ok()
}

fn registered_dlls() -> Vec<Option<String>> {
    DIALOG_CLSIDS
        .iter()
        .map(|class_id| registered_dll(class_id))
        .collect()
}

fn can_manage_registration() -> Result<bool, String> {
    launcher::can_manage_target(&target_file()?, &launcher::application_launch_target()?)
}

fn conflicting_dialog_path() -> Option<String> {
    if any_registered_by_us() && !can_manage_registration().unwrap_or(false) {
        return target_file()
            .ok()
            .and_then(|path| std::fs::read_to_string(path).ok());
    }
    registered_dlls()
        .into_iter()
        .flatten()
        .find(|path| !is_our_dll(path))
}

pub fn is_enabled() -> bool {
    targets_this_copy()
        && registered_dlls()
            .iter()
            .all(|path| path.as_deref().is_some_and(is_our_dll))
}

fn any_registered_by_us() -> bool {
    registered_dlls()
        .iter()
        .any(|path| path.as_deref().is_some_and(is_our_dll))
}

pub fn status() -> IntegrationStatus {
    IntegrationStatus {
        unavailable_reason: unavailable_reason(),
        enabled: any_registered_by_us() && can_manage_registration().unwrap_or(false),
        conflicting_dialog_path: conflicting_dialog_path(),
    }
}

// Never replace an existing per-user dialog implementation, even an empty or
// partially configured one. A fresh registration can then be undone exactly.
fn validate_registration(root: &RegKey, class_id: &str, tx: &Transaction) -> Result<bool, String> {
    let class = match root.open_subkey_transacted(class_key_path(class_id), tx) {
        Ok(key) => key,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(false),
        Err(e) => return Err(e.to_string()),
    };
    let conflict = "The existing Windows dialog settings have been preserved.";
    let info = class.query_info().map_err(|e| e.to_string())?;
    if info.values != 0 || info.sub_keys != 1 {
        return Err(conflict.into());
    }
    let server = root
        .open_subkey_transacted(server_key_path(class_id), tx)
        .map_err(|_| conflict.to_string())?;
    let info = server.query_info().map_err(|e| e.to_string())?;
    if info.values != 2
        || info.sub_keys != 0
        || !server
            .get_value::<String, _>("")
            .is_ok_and(|path| is_our_dll(&path))
        || !server
            .get_value::<String, _>("ThreadingModel")
            .is_ok_and(|value| value == "Apartment")
    {
        return Err(conflict.into());
    }
    Ok(true)
}

fn register(dll_path: &Path, tx: &Transaction) -> Result<(), String> {
    let dll_path = dll_path.to_string_lossy().into_owned();
    for class_id in DIALOG_CLSIDS {
        let (key, _) = RegKey::predef(HKEY_CURRENT_USER)
            .create_subkey_transacted(server_key_path(class_id), tx)
            .map_err(|error| format!("Failed to register the file dialog: {error}"))?;
        key.set_value("", &dll_path)
            .and_then(|()| key.set_value("ThreadingModel", &"Apartment"))
            .map_err(|error| format!("Failed to register the file dialog: {error}"))?;
    }
    Ok(())
}

// Validate and remove both as a unit. An external edit aborts the transaction.
fn unregister() -> Result<(), String> {
    let current_user = RegKey::predef(HKEY_CURRENT_USER);
    let tx = Transaction::new().map_err(|e| e.to_string())?;
    for class_id in DIALOG_CLSIDS {
        if !validate_registration(&current_user, class_id, &tx)? {
            continue;
        }
        current_user
            .delete_subkey_transacted(server_key_path(class_id), &tx)
            .and_then(|()| current_user.delete_subkey_transacted(class_key_path(class_id), &tx))
            .map_err(|error| format!("Failed to unregister the file dialog: {error}"))?;
    }
    tx.commit().map_err(|e| e.to_string())
}

fn remove_stale_dlls(directory: &Path) {
    let Ok(entries) = std::fs::read_dir(directory) else {
        return;
    };
    for entry in entries.flatten() {
        let file_name = entry.file_name().to_string_lossy().to_lowercase();
        let is_previous_dll =
            managed_dll(&entry.path(), directory) && file_name != current_dll_file_name();
        if is_previous_dll {
            let _ = std::fs::remove_file(entry.path());
        }
    }
}

/// Writes the DLL and the path of this executable next to it. Returns the DLL's path.
fn deploy() -> Result<PathBuf, String> {
    let directory = data_directory()
        .ok_or_else(|| "Failed to resolve LOCALAPPDATA for the file dialog".to_string())?;
    std::fs::create_dir_all(&directory).map_err(|error| {
        format!(
            "Failed to create the file dialog folder \"{}\": {error}",
            directory.display()
        )
    })?;

    let launch_target = crate::default_file_manager::launcher::application_launch_target()?;
    crate::utils::write_file_atomically(
        &directory.join(LAUNCH_TARGET_FILE_NAME),
        launch_target.as_bytes(),
    )?;

    let dll_path = directory.join(current_dll_file_name());
    let is_current = std::fs::read(&dll_path).is_ok_and(|bytes| bytes == DIALOG_DLL_BYTES);
    if !is_current {
        crate::utils::write_file_atomically(&dll_path, DIALOG_DLL_BYTES)?;
    }
    Ok(dll_path)
}

/// Older DLLs go only once the registration points at the new one: until then they are what
/// every app's dialog loads.
fn deploy_and_register() -> Result<(), String> {
    let tx = Transaction::new().map_err(|e| e.to_string())?;
    let root = RegKey::predef(HKEY_CURRENT_USER);
    for class_id in DIALOG_CLSIDS {
        if validate_registration(&root, class_id, &tx)? && !targets_this_copy() {
            return Err("Another Sigma copy owns the dialog settings.".into());
        }
    }
    let dll_path = deploy()?;
    register(&dll_path, &tx)?;
    tx.commit().map_err(|e| e.to_string())?;
    if let Some(directory) = dll_path.parent() {
        remove_stale_dlls(directory);
    }
    Ok(())
}

pub fn set_enabled(enabled: bool) -> Result<IntegrationStatus, String> {
    if let Some(reason) = unavailable_reason() {
        return Err(format!(
            "Sigma File Manager can't replace the file dialogs here ({reason:?})"
        ));
    }
    let _lock = windows_installation::integration_lock()?;
    if !enabled {
        if !any_registered_by_us() {
            return Ok(status());
        }
        if !can_manage_registration()? {
            return Err("Disable the dialog integration in the other Sigma copy first.".into());
        }
        unregister()?;
        if let Ok(path) = target_file() {
            let _ = std::fs::remove_file(path);
        }
        return Ok(status());
    }
    if let Some(path) = conflicting_dialog_path() {
        return Err(format!(
            "Another program already replaces the Open and Save dialogs: {path}"
        ));
    }
    deploy_and_register()?;
    Ok(status())
}

/// While enabled, keeps the registration on this build's DLL. A registration whose DLL is gone
/// would break the dialog of every app, so it is pointed at a fresh copy.
pub fn refresh_on_startup() {
    if !is_enabled() || unavailable_reason().is_some() {
        return;
    }
    let Ok(_lock) = windows_installation::integration_lock() else {
        return;
    };
    if !is_enabled() {
        return;
    }
    if let Err(error) = deploy_and_register() {
        log::warn!("Failed to refresh the file dialog integration: {error}");
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_managed_dialog_files_in_the_deployment_directory_count_as_ours() {
        let dir = Path::new(r"C:\test\file-dialog");
        assert!(managed_dll(&dir.join(current_dll_file_name()), dir));
        assert!(!managed_dll(
            &dir.join("sigma-file-manager-dialog-other.dll"),
            dir
        ));
        assert!(!managed_dll(
            &dir.join("other").join(current_dll_file_name()),
            dir
        ));
        assert!(!managed_dll(&dir.join("comdlg32.dll"), dir));
    }
}
