// SPDX-License-Identifier: GPL-3.0-or-later
// License: GNU GPLv3 or later. See the license file in the project root for more information.
// Copyright © 2021 - present Aleksey Hoffman. All rights reserved.

use std::collections::HashSet;
use std::fs::{self, File};
use std::io::{self, Read, Write};
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use serde_json::{json, Value};
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipArchive, ZipWriter};

use crate::app_dirs;

const ARCHIVE_FORMAT: &str = "sigma-file-manager-user-data";
const ARCHIVE_VERSION: u32 = 1;
const MANIFEST_ENTRY: &str = "manifest.json";
const USER_DATA_DIR: &str = "user-data";
const EXTENSIONS_DIR: &str = "extensions";
const EXTENSIONS_STORAGE_DIR: &str = "extensions-storage";
const PENDING_IMPORT_DIR: &str = ".sfm-pending-import";
const MANAGED_DIRS: [&str; 3] = [USER_DATA_DIR, EXTENSIONS_DIR, EXTENSIONS_STORAGE_DIR];
const SETTINGS_JSON_FILES: [&str; 4] = [
    "user-settings.json",
    "user-stats.json",
    "user-workspaces.json",
    "user-extensions.json",
];
const MAX_ARCHIVE_ENTRIES: usize = 20_000;
const MAX_ARCHIVE_BYTES: u64 = 1_000_000_000;
const MAX_MANIFEST_BYTES: u64 = 64 * 1024;

#[tauri::command]
pub async fn export_user_data(
    app_handle: tauri::AppHandle,
    destination_path: String,
) -> Result<(), String> {
    let app_data_dir = app_dirs::app_data_dir(&app_handle)
        .map_err(|error| format!("Failed to resolve app data directory: {error}"))?;
    let app_version = app_handle.package_info().version.to_string();
    let destination = PathBuf::from(destination_path);

    tauri::async_runtime::spawn_blocking(move || {
        export_user_data_to_path(&app_data_dir, &destination, &app_version)
    })
    .await
    .map_err(|error| format!("Failed to export settings: {error}"))?
}

#[tauri::command]
pub async fn import_user_data(
    app_handle: tauri::AppHandle,
    archive_path: String,
) -> Result<(), String> {
    let app_data_dir = app_dirs::app_data_dir(&app_handle)
        .map_err(|error| format!("Failed to resolve app data directory: {error}"))?;
    let archive = PathBuf::from(archive_path);

    tauri::async_runtime::spawn_blocking(move || {
        stage_import_from_path(&app_data_dir, &archive)
    })
    .await
    .map_err(|error| format!("Failed to import settings: {error}"))??;

    app_handle.restart();
}

fn unique_token() -> String {
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_nanos())
        .unwrap_or(0);
    format!("{}-{nanos}", std::process::id())
}

fn zip_options_for_metadata(metadata: &fs::Metadata) -> SimpleFileOptions {
    let options = SimpleFileOptions::default()
        .compression_method(CompressionMethod::Deflated)
        .large_file(metadata.len() >= u32::MAX as u64);

    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;

        options.unix_permissions(metadata.permissions().mode() & 0o777)
    }

    #[cfg(not(unix))]
    {
        options
    }
}

fn should_skip_archive_entry(managed_dir: &str, path: &Path, is_dir: bool) -> bool {
    let Some(file_name) = path.file_name().and_then(|name| name.to_str()) else {
        return true;
    };

    if file_name == ".DS_Store" || file_name == "Thumbs.db" {
        return true;
    }

    if managed_dir == USER_DATA_DIR && !is_dir && file_name.ends_with(".backup") {
        return true;
    }

    if managed_dir == EXTENSIONS_DIR && is_dir && file_name == ".temp" {
        return true;
    }

    false
}

fn add_directory_tree(
    zip: &mut ZipWriter<&mut File>,
    directory: &Path,
    archive_prefix: &str,
    managed_dir: &str,
) -> Result<(), String> {
    let mut entries = fs::read_dir(directory)
        .map_err(|error| format!("Failed to read {}: {error}", directory.display()))?
        .collect::<io::Result<Vec<_>>>()
        .map_err(|error| format!("Failed to read {}: {error}", directory.display()))?;
    entries.sort_by_key(|entry| entry.file_name());

    for entry in entries {
        let path = entry.path();
        let metadata = fs::symlink_metadata(&path)
            .map_err(|error| format!("Failed to read {}: {error}", path.display()))?;

        if metadata.file_type().is_symlink() {
            continue;
        }

        let file_name = entry.file_name();
        let file_name = file_name
            .to_str()
            .ok_or_else(|| format!("Unsupported file name in {}", directory.display()))?;

        if should_skip_archive_entry(managed_dir, &path, metadata.is_dir()) {
            continue;
        }

        let archive_path = format!("{archive_prefix}/{file_name}");

        if metadata.is_dir() {
            zip.add_directory(format!("{archive_path}/"), SimpleFileOptions::default())
                .map_err(|error| format!("Failed to add {archive_path} to archive: {error}"))?;
            add_directory_tree(zip, &path, &archive_path, managed_dir)?;
        }
        else if metadata.is_file() {
            zip.start_file(&archive_path, zip_options_for_metadata(&metadata))
                .map_err(|error| format!("Failed to add {archive_path} to archive: {error}"))?;

            let mut file = File::open(&path)
                .map_err(|error| format!("Failed to open {}: {error}", path.display()))?;
            io::copy(&mut file, zip)
                .map_err(|error| format!("Failed to write {archive_path} to archive: {error}"))?;
        }
    }

    Ok(())
}

fn add_managed_directory(
    zip: &mut ZipWriter<&mut File>,
    app_data_dir: &Path,
    managed_dir: &str,
) -> Result<(), String> {
    zip.add_directory(format!("{managed_dir}/"), SimpleFileOptions::default())
        .map_err(|error| format!("Failed to add {managed_dir} to archive: {error}"))?;

    let directory = app_data_dir.join(managed_dir);

    if directory.is_dir() {
        add_directory_tree(zip, &directory, managed_dir, managed_dir)?;
    }

    Ok(())
}

fn is_inside_directory(path: &Path, directory: &Path) -> bool {
    let absolute_path = if path.is_absolute() {
        path.to_path_buf()
    }
    else {
        std::env::current_dir()
            .map(|cwd| cwd.join(path))
            .unwrap_or_else(|_| path.to_path_buf())
    };

    let normalized_directory = directory.canonicalize().unwrap_or_else(|_| directory.to_path_buf());

    if absolute_path.starts_with(&normalized_directory) || absolute_path.starts_with(directory) {
        return true;
    }

    let Some(parent) = absolute_path.parent() else {
        return false;
    };

    parent
        .canonicalize()
        .map(|resolved_parent| resolved_parent.starts_with(&normalized_directory))
        .unwrap_or(false)
}

pub fn export_user_data_to_path(
    app_data_dir: &Path,
    destination_path: &Path,
    app_version: &str,
) -> Result<(), String> {
    let user_data_dir = app_data_dir.join(USER_DATA_DIR);

    if !user_data_dir.is_dir() {
        return Err("User data directory was not found.".to_string());
    }

    if is_inside_directory(destination_path, app_data_dir) {
        return Err("Choose a destination outside the app data folder.".to_string());
    }

    validate_extracted_json(app_data_dir)?;
    let parent = destination_path.parent().ok_or("Missing archive parent directory")?;
    let mut temporary = tempfile::NamedTempFile::new_in(parent)
        .map_err(|error| format!("Failed to create temporary archive: {error}"))?;
    {
        let mut zip = ZipWriter::new(temporary.as_file_mut());

        let manifest = json!({
            "format": ARCHIVE_FORMAT,
            "version": ARCHIVE_VERSION,
            "appVersion": app_version,
            "exportedAt": chrono::Utc::now().to_rfc3339(),
            "includes": MANAGED_DIRS,
        });
        let manifest_bytes = serde_json::to_vec_pretty(&manifest)
            .map_err(|error| format!("Failed to serialize archive manifest: {error}"))?;

        zip.start_file(
            MANIFEST_ENTRY,
            SimpleFileOptions::default().compression_method(CompressionMethod::Deflated),
        )
        .map_err(|error| format!("Failed to add manifest to archive: {error}"))?;
        zip.write_all(&manifest_bytes)
            .map_err(|error| format!("Failed to write archive manifest: {error}"))?;

        for managed_dir in MANAGED_DIRS {
            add_managed_directory(&mut zip, app_data_dir, managed_dir)?;
        }

        zip.finish()
            .map_err(|error| format!("Failed to finish settings archive: {error}"))?;
    }
    temporary.as_file().sync_all().map_err(|error| error.to_string())?;
    // Enforce the same limits on both sides before replacing a known-good backup.
    let mut archive = ZipArchive::new(temporary.reopen().map_err(|error| error.to_string())?)
        .map_err(|error| error.to_string())?;
    validate_archive(&mut archive)?;
    drop(archive);
    temporary.persist(destination_path)
        .map_err(|error| format!("Failed to save settings archive: {}", error.error))?;
    Ok(())
}

struct ArchiveEntry {
    index: usize,
    normalized_name: String,
    is_dir: bool,
    size: u64,
}

fn normalize_archive_name(raw_name: &str) -> Result<String, String> {
    let replaced = raw_name.replace('\\', "/");
    let trimmed = replaced.trim_end_matches('/');

    if replaced.is_empty()
        || replaced.starts_with('/')
        || trimmed.is_empty()
        || raw_name.contains('\0')
    {
        return Err("The archive contains an invalid entry path.".to_string());
    }

    let mut parts = Vec::new();

    for part in trimmed.split('/') {
        if part.is_empty() || part == "." || part == ".." || part.contains(':') || part.contains('\0') {
            return Err(format!("The archive contains an invalid entry path: {raw_name}"));
        }

        parts.push(part);
    }

    Ok(parts.join("/"))
}

fn validate_archive(
    archive: &mut ZipArchive<File>,
) -> Result<(Vec<ArchiveEntry>, String), String> {
    if archive.len() > MAX_ARCHIVE_ENTRIES {
        return Err("Settings archive contains too many files.".to_string());
    }

    let mut manifest_text: Option<String> = None;
    let mut entries = Vec::new();
    let mut seen_names = HashSet::new();
    let mut total_size: u64 = 0;

    for index in 0..archive.len() {
        let mut entry = archive
            .by_index(index)
            .map_err(|error| format!("Failed to read archive entry: {error}"))?;
        let raw_name = entry
            .name()
            .map_err(|error| format!("Failed to read archive entry name: {error}"))?
            .into_owned();
        let normalized_name = normalize_archive_name(&raw_name)?;

        if !seen_names.insert(normalized_name.clone()) {
            return Err(format!("The archive contains a duplicate entry: {normalized_name}"));
        }

        if entry.is_symlink() {
            return Err("The archive contains unsupported symbolic links.".to_string());
        }

        if normalized_name == MANIFEST_ENTRY {
            if entry.is_dir() || manifest_text.is_some() {
                return Err("The archive manifest is invalid.".to_string());
            }

            if entry.size() > MAX_MANIFEST_BYTES {
                return Err("The archive manifest is too large.".to_string());
            }

            let mut text = String::new();
            entry
                .by_ref()
                .take(MAX_MANIFEST_BYTES + 1)
                .read_to_string(&mut text)
                .map_err(|error| format!("Failed to read archive manifest: {error}"))?;
            manifest_text = Some(text);
            continue;
        }

        let top_level = normalized_name.split('/').next().unwrap_or_default();

        if !MANAGED_DIRS.contains(&top_level) {
            return Err(format!("Unexpected archive entry: {normalized_name}"));
        }

        let is_dir = entry.is_dir();

        if !is_dir {
            if normalized_name == top_level {
                return Err(format!("Unexpected archive entry: {normalized_name}"));
            }

            total_size = total_size
                .checked_add(entry.size())
                .ok_or_else(|| "Settings archive is too large.".to_string())?;

            if total_size > MAX_ARCHIVE_BYTES {
                return Err("Settings archive is too large.".to_string());
            }
        }

        entries.push(ArchiveEntry {
            index,
            normalized_name,
            is_dir,
            size: entry.size(),
        });
    }

    let Some(manifest_text) = manifest_text else {
        return Err("Not a Sigma File Manager settings archive: manifest.json is missing.".to_string());
    };
    let manifest: Value = serde_json::from_str(&manifest_text)
        .map_err(|error| format!("Invalid archive manifest: {error}"))?;

    if manifest.get("format").and_then(Value::as_str) != Some(ARCHIVE_FORMAT) {
        return Err("Not a Sigma File Manager settings archive.".to_string());
    }

    if manifest.get("version").and_then(Value::as_u64) != Some(ARCHIVE_VERSION as u64) {
        return Err("Unsupported settings archive version.".to_string());
    }

    Ok((entries, manifest_text))
}

fn extract_entries(
    archive: &mut ZipArchive<File>,
    entries: &[ArchiveEntry],
    staging_dir: &Path,
) -> Result<(), String> {
    for managed_dir in MANAGED_DIRS {
        fs::create_dir_all(staging_dir.join(managed_dir))
            .map_err(|error| format!("Failed to prepare import folder: {error}"))?;
    }

    for entry in entries {
        let relative_path: PathBuf = entry.normalized_name.split('/').collect();
        let destination = staging_dir.join(&relative_path);

        if entry.is_dir {
            fs::create_dir_all(&destination)
                .map_err(|error| format!("Failed to create {}: {error}", entry.normalized_name))?;
            continue;
        }

        if let Some(parent) = destination.parent() {
            fs::create_dir_all(parent)
                .map_err(|error| format!("Failed to create archive folder: {error}"))?;
        }

        let mut zip_entry = archive
            .by_index(entry.index)
            .map_err(|error| format!("Failed to read {}: {error}", entry.normalized_name))?;
        let mut output = File::create(&destination)
            .map_err(|error| format!("Failed to write {}: {error}", entry.normalized_name))?;
        let written = io::copy(
            &mut zip_entry.by_ref().take(entry.size + 1),
            &mut output,
        )
        .map_err(|error| format!("Failed to extract {}: {error}", entry.normalized_name))?;

        if written != entry.size {
            return Err(format!("Archive entry size mismatch: {}", entry.normalized_name));
        }

        #[cfg(unix)]
        if let Some(mode) = zip_entry.unix_mode() {
            use std::os::unix::fs::PermissionsExt;

            fs::set_permissions(&destination, fs::Permissions::from_mode(mode & 0o777))
                .map_err(|error| format!("Failed to set permissions on {}: {error}", entry.normalized_name))?;
        }
    }

    Ok(())
}

fn validate_extracted_json(staging_dir: &Path) -> Result<(), String> {
    let user_data_dir = staging_dir.join(USER_DATA_DIR);

    for file_name in SETTINGS_JSON_FILES {
        let path = user_data_dir.join(file_name);

        if file_name != "user-settings.json" && !path.try_exists().map_err(|e| e.to_string())? {
            continue;
        }

        let text = fs::read_to_string(&path)
            .map_err(|error| format!("Failed to read {file_name}: {error}"))?;
        let parsed: Value = serde_json::from_str(&text)
            .map_err(|error| format!("Invalid {file_name} in archive: {error}"))?;

        if !parsed.is_object() {
            return Err(format!("Invalid {file_name} in archive: expected a JSON object."));
        }
    }

    Ok(())
}

// Keep the previous profile inside the pending transaction until one final rename commits
// all three directories. After an interrupted restart we can reverse each move idempotently.
const ROLLBACK_DIR: &str = ".rollback";

fn rollback_import(app_data_dir: &Path, pending: &Path) -> Result<(), String> {
    let backup = pending.join(ROLLBACK_DIR);
    for name in MANAGED_DIRS.into_iter().rev() {
        let target = app_data_dir.join(name);
        let staged = pending.join(name);
        let original = backup.join(name);
        let had_original = original.try_exists().map_err(|e| e.to_string())?;
        if !had_original && !backup.join(format!("{name}.absent")).is_file() {
            continue;
        }
        if !staged.try_exists().map_err(|e| e.to_string())? && target.try_exists().map_err(|e| e.to_string())? {
            fs::rename(&target, &staged).map_err(|e| format!("Cannot roll back {name}: {e}"))?;
        }
        if had_original {
            fs::rename(&original, &target)
                .map_err(|e| format!("Cannot restore {}: {e}", original.display()))?;
        }
    }
    fs::remove_dir_all(pending).map_err(|e| format!("Cannot clear rolled back import: {e}"))
}

fn replace_managed_directories(app_data_dir: &Path, pending: &Path) -> Result<(), String> {
    let backup = pending.join(ROLLBACK_DIR);
    fs::create_dir(&backup).map_err(|e| format!("Cannot prepare rollback: {e}"))?;
    let completed = app_data_dir.join(format!(".sfm-import-completed-{}", unique_token()));
    let install = || -> io::Result<()> {
        for name in MANAGED_DIRS {
            let target = app_data_dir.join(name);
            if target.try_exists()? {
                fs::rename(&target, backup.join(name))?;
            } else {
                File::create(backup.join(format!("{name}.absent")))?;
            }
            fs::rename(pending.join(name), target)?;
        }
        fs::rename(pending, &completed)
    };
    if let Err(error) = install() {
        rollback_import(app_data_dir, pending)
            .map_err(|rollback| format!("Import failed: {error}. {rollback}"))?;
        return Err(format!("Failed to install settings: {error}"));
    }
    if let Err(error) = fs::remove_dir_all(&completed) {
        log::warn!("Cannot remove completed import backup: {error}");
    }
    Ok(())
}

pub fn stage_import_from_path(app_data_dir: &Path, archive_path: &Path) -> Result<(), String> {
    let file = File::open(archive_path).map_err(|error| {
        format!(
            "Failed to open settings archive {}: {error}",
            archive_path.display()
        )
    })?;
    let mut archive = ZipArchive::new(file)
        .map_err(|error| format!("Invalid settings archive: {error}"))?;
    let (entries, _manifest_text) = validate_archive(&mut archive)?;

    fs::create_dir_all(app_data_dir)
        .map_err(|error| format!("Failed to prepare app data directory: {error}"))?;

    let pending_dir = app_data_dir.join(PENDING_IMPORT_DIR);
    if pending_dir.exists() {
        return Err("An earlier import is still pending. Restart before importing again.".into());
    }

    let token = unique_token();
    let staging_dir = app_data_dir.join(format!(".sfm-import-staging-{token}"));
    fs::create_dir_all(&staging_dir)
        .map_err(|error| format!("Failed to create import folder: {error}"))?;

    let result = (|| -> Result<(), String> {
        extract_entries(&mut archive, &entries, &staging_dir)?;
        validate_extracted_json(&staging_dir)?;
        fs::rename(&staging_dir, &pending_dir)
            .map_err(|error| format!("Failed to prepare settings import: {error}"))?;
        Ok(())
    })();

    if result.is_err() {
        let _ = fs::remove_dir_all(&staging_dir);
    }

    result
}

pub fn needs_import_recovery(app_data_dir: &Path) -> bool {
    app_data_dir.join(PENDING_IMPORT_DIR).join(ROLLBACK_DIR).is_dir()
}

pub fn apply_pending_import(app_data_dir: &Path) -> Result<bool, String> {
    let pending_dir = app_data_dir.join(PENDING_IMPORT_DIR);

    if !pending_dir.is_dir() {
        return Ok(false);
    }

    if needs_import_recovery(app_data_dir) {
        rollback_import(app_data_dir, &pending_dir)?;
        return Err("An interrupted import was rolled back.".into());
    }

    for managed_dir in MANAGED_DIRS {
        if !pending_dir.join(managed_dir).is_dir() {
            let _ = fs::remove_dir_all(&pending_dir);
            return Err(format!("Pending settings import is incomplete: missing {managed_dir}."));
        }
    }

    if let Err(error) = validate_extracted_json(&pending_dir) {
        let _ = fs::remove_dir_all(&pending_dir);
        return Err(error);
    }
    replace_managed_directories(app_data_dir, &pending_dir)?;
    Ok(true)
}

#[cfg(test)]
pub fn import_user_data_from_path(app_data_dir: &Path, archive_path: &Path) -> Result<(), String> {
    stage_import_from_path(app_data_dir, archive_path)?;
    apply_pending_import(app_data_dir)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    use tempfile::tempdir;

    fn write_file(path: &Path, contents: &[u8]) {
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent).expect("create parent dirs");
        }
        fs::write(path, contents).expect("write file");
    }

    fn create_zip(path: &Path, entries: &[(&str, &[u8])]) {
        let file = File::create(path).expect("create zip file");
        let mut zip = ZipWriter::new(file);

        for (name, contents) in entries {
            zip.start_file(*name, SimpleFileOptions::default())
                .expect("start zip entry");
            zip.write_all(contents).expect("write zip entry");
        }

        zip.finish().expect("finish zip");
    }

    fn manifest_bytes() -> Vec<u8> {
        serde_json::to_vec(&json!({
            "format": ARCHIVE_FORMAT,
            "version": ARCHIVE_VERSION,
            "appVersion": "2.4.0",
            "includes": MANAGED_DIRS,
        }))
        .expect("manifest json")
    }

    #[test]
    fn exports_and_imports_the_whole_profile_without_caches() {
        let temp = tempdir().expect("tempdir");
        let app_data = temp.path().join("app-data");
        let archive_path = temp.path().join("settings.zip");

        write_file(
            &app_data.join("user-data/user-settings.json"),
            br#"{"theme":"one-dark"}"#,
        );
        write_file(&app_data.join("user-data/user-stats.json"), br#"{"favorites":[]}"#);
        write_file(&app_data.join("user-data/user-workspaces.json"), br#"{"workspaces":[]}"#);
        write_file(&app_data.join("user-data/user-extensions.json"), br#"{"installedExtensions":{}}"#);
        write_file(&app_data.join("user-data/media/custom-backgrounds/bg.png"), b"image-bytes");
        write_file(&app_data.join("user-data/user-settings.json.backup"), b"backup");
        write_file(&app_data.join("extensions/cos-overclock.catppuccin-themes/manifest.json"), b"{\"id\":\"theme\"}");
        write_file(&app_data.join("extensions/.temp/staging.txt"), b"staging");
        write_file(&app_data.join("extensions-storage/cos-overclock.catppuccin-themes/data.json"), b"{\"enabled\":true}");
        write_file(&app_data.join("global-search/index.bin"), b"cache-index");
        write_file(&app_data.join("image-thumbnails/thumb.webp"), b"thumb-cache");
        write_file(&app_data.join("folder-sizes.json"), b"{\"sizes\":{}}");
        write_file(&app_data.join(".window-state.json"), b"{\"width\":1000}");

        export_user_data_to_path(&app_data, &archive_path, "2.4.0").expect("export");

        let archive_file = File::open(&archive_path).expect("open archive");
        let mut archive = ZipArchive::new(archive_file).expect("zip archive");
        let mut names = Vec::new();

        for index in 0..archive.len() {
            names.push(archive.by_index(index).expect("entry").name().expect("name").into_owned());
        }

        assert!(names.contains(&"manifest.json".to_string()));
        assert!(names.contains(&"user-data/user-settings.json".to_string()));
        assert!(names.contains(&"user-data/media/custom-backgrounds/bg.png".to_string()));
        assert!(names.contains(&"extensions/cos-overclock.catppuccin-themes/manifest.json".to_string()));
        assert!(names.contains(&"extensions-storage/cos-overclock.catppuccin-themes/data.json".to_string()));
        assert!(!names.iter().any(|name| name.ends_with(".backup")));
        assert!(!names.iter().any(|name| name.contains(".temp")));
        assert!(!names.iter().any(|name| name.starts_with("global-search")));
        assert!(!names.iter().any(|name| name.starts_with("image-thumbnails")));
        assert!(!names.iter().any(|name| name == "folder-sizes.json"));
        assert!(!names.iter().any(|name| name == ".window-state.json"));

        write_file(&app_data.join("user-data/user-settings.json"), br#"{"theme":"changed"}"#);
        write_file(&app_data.join("extensions/old-extension/manifest.json"), b"old");
        write_file(&app_data.join("extensions-storage/old-extension/data.json"), b"old");
        fs::remove_dir_all(app_data.join("user-data/media")).expect("remove media");

        import_user_data_from_path(&app_data, &archive_path).expect("import");

        assert_eq!(
            fs::read_to_string(app_data.join("user-data/user-settings.json")).expect("settings"),
            r#"{"theme":"one-dark"}"#
        );
        assert_eq!(
            fs::read(app_data.join("user-data/media/custom-backgrounds/bg.png")).expect("bg"),
            b"image-bytes"
        );
        assert!(app_data.join("extensions/cos-overclock.catppuccin-themes/manifest.json").is_file());
        assert!(!app_data.join("extensions/old-extension").exists());
        assert!(!app_data.join("extensions/.temp").exists());
        assert!(app_data.join("extensions-storage/cos-overclock.catppuccin-themes/data.json").is_file());
        assert!(!app_data.join("extensions-storage/old-extension").exists());
        assert!(!app_data.join("user-data/user-settings.json.backup").exists());
        assert_eq!(fs::read(app_data.join("global-search/index.bin")).expect("cache"), b"cache-index");
        assert_eq!(fs::read(app_data.join("image-thumbnails/thumb.webp")).expect("thumb"), b"thumb-cache");
        assert_eq!(fs::read(app_data.join("folder-sizes.json")).expect("folder sizes"), b"{\"sizes\":{}}");
        assert_eq!(
            fs::read(app_data.join(".window-state.json")).expect("window state"),
            b"{\"width\":1000}"
        );

        let leftover_entries = fs::read_dir(&app_data)
            .expect("read app data")
            .filter_map(Result::ok)
            .map(|entry| entry.file_name().to_string_lossy().into_owned())
            .filter(|name| name.starts_with(".sfm-import-"));

        assert_eq!(leftover_entries.count(), 0);
    }

    #[test]
    fn import_clears_extensions_when_the_archive_has_none() {
        let temp = tempdir().expect("tempdir");
        let app_data = temp.path().join("app-data");
        let archive_path = temp.path().join("settings.zip");

        write_file(&app_data.join("user-data/user-settings.json"), br#"{"theme":"dark"}"#);
        export_user_data_to_path(&app_data, &archive_path, "2.4.0").expect("export");

        write_file(&app_data.join("extensions/old-extension/manifest.json"), b"old");
        write_file(&app_data.join("extensions-storage/old-extension/data.json"), b"old");

        import_user_data_from_path(&app_data, &archive_path).expect("import");

        assert!(app_data.join("extensions").is_dir());
        assert_eq!(fs::read_dir(app_data.join("extensions")).expect("extensions").count(), 0);
        assert!(app_data.join("extensions-storage").is_dir());
        assert_eq!(fs::read_dir(app_data.join("extensions-storage")).expect("storage").count(), 0);
    }

    #[test]
    fn interrupted_import_restores_old_profile_before_loading_settings() {
        let temp = tempdir().unwrap();
        let data = temp.path();
        let pending = data.join(PENDING_IMPORT_DIR);
        let backup = pending.join(ROLLBACK_DIR);
        write_file(&backup.join("user-data/user-settings.json"), b"old");
        write_file(&data.join("user-data/user-settings.json"), b"new");
        write_file(&backup.join("extensions/old.txt"), b"old");
        write_file(&pending.join("extensions/new.txt"), b"new");
        assert!(apply_pending_import(data).is_err());
        assert_eq!(fs::read(data.join("user-data/user-settings.json")).unwrap(), b"old");
        assert_eq!(fs::read(data.join("extensions/old.txt")).unwrap(), b"old");
        assert!(!pending.exists());
    }

    #[test]
    fn empty_profile_never_overwrites_settings() {
        let temp = tempdir().unwrap();
        let data = temp.path().join("profile");
        let output = temp.path().join("incomplete.zip");
        let settings = data.join("user-data/user-settings.json");
        write_file(&settings, b"{}");
        create_zip(&output, &[("manifest.json", &manifest_bytes())]);
        assert!(import_user_data_from_path(&data, &output).is_err());
        assert_eq!(fs::read(settings).unwrap(), b"{}");
    }

    #[test]
    fn failed_export_keeps_previous_archive() {
        let temp = tempdir().unwrap();
        let data = temp.path().join("profile");
        let output = temp.path().join("previous.zip");
        write_file(&data.join("user-data/user-settings.json"), b"{}");
        export_user_data_to_path(&data, &output, "2.4.0").unwrap();
        let previous = fs::read(&output).unwrap();
        #[cfg(windows)]
        let _lock = {
            use std::os::windows::fs::OpenOptionsExt;
            let source = data.join("user-data/media/image.png");
            write_file(&source, b"image");
            File::options().read(true).share_mode(0).open(source).unwrap()
        };
        #[cfg(not(windows))]
        write_file(&data.join("user-data/user-stats.json"), b"invalid");
        assert!(export_user_data_to_path(&data, &output, "2.4.0").is_err());
        assert_eq!(fs::read(&output).unwrap(), previous);
    }

    #[test]
    fn import_rejects_unsafe_archives_and_keeps_the_current_profile() {
        let temp = tempdir().expect("tempdir");
        let app_data = temp.path().join("app-data");
        let manifest = manifest_bytes();

        write_file(&app_data.join("user-data/user-settings.json"), br#"{"theme":"current"}"#);

        let unsafe_archive = temp.path().join("unsafe.zip");
        create_zip(
            &unsafe_archive,
            &[
                ("manifest.json", &manifest),
                ("user-data/user-settings.json", br#"{"theme":"unsafe"}"#),
                ("user-data/../../escape.txt", b"escape"),
            ],
        );
        assert!(import_user_data_from_path(&app_data, &unsafe_archive).is_err());
        assert!(!temp.path().join("escape.txt").exists());
        assert_eq!(
            fs::read_to_string(app_data.join("user-data/user-settings.json")).expect("settings"),
            r#"{"theme":"current"}"#
        );

        let missing_manifest = temp.path().join("missing-manifest.zip");
        create_zip(
            &missing_manifest,
            &[("user-data/user-settings.json", br#"{"theme":"unsafe"}"#)],
        );
        assert!(import_user_data_from_path(&app_data, &missing_manifest).is_err());

        let invalid_json = temp.path().join("invalid-json.zip");
        create_zip(
            &invalid_json,
            &[
                ("manifest.json", &manifest),
                ("user-data/user-settings.json", b"not-json"),
            ],
        );
        assert!(import_user_data_from_path(&app_data, &invalid_json).is_err());
        assert_eq!(
            fs::read_to_string(app_data.join("user-data/user-settings.json")).expect("settings"),
            r#"{"theme":"current"}"#
        );

        assert!(export_user_data_to_path(
            &app_data,
            &app_data.join("user-data/export.zip"),
            "2.4.0"
        )
        .is_err());
    }
}
