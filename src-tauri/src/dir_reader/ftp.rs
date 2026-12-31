// SPDX-License-Identifier: GPL-3.0-or-later
// License: GNU GPLv3 or later. See the license file in the project root for more information.
// Copyright © 2021 - present Aleksey Hoffman. All rights reserved.

use std::collections::HashMap;
use std::convert::TryFrom;
use std::fs;
use std::net::{SocketAddr, TcpStream, ToSocketAddrs};
use std::path::Path;
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use sha2::{Digest, Sha256};
use suppaftp::list::File as FtpListFile;
use suppaftp::types::{FileType as FtpFileType, FtpError};
use suppaftp::FtpStream;

use super::read::get_mime_type;
use super::types::{DirContents, DirEntry, NetworkLocation, OpenedDirectoryTimes};
use crate::utils::normalize_path;

const FTP_CONNECT_TIMEOUT: Duration = Duration::from_secs(5);

type CredentialCache = Mutex<HashMap<String, (String, String)>>;

fn credential_cache() -> &'static CredentialCache {
    static CACHE: OnceLock<CredentialCache> = OnceLock::new();
    CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

fn credential_key(host: &str, port: u16) -> String {
    format!("{}:{port}", host.to_lowercase())
}

fn remember_credentials(host: &str, port: u16, username: &str, password: Option<&str>) {
    if let Ok(mut cache) = credential_cache().lock() {
        cache.insert(
            credential_key(host, port),
            (
                username.to_string(),
                password.unwrap_or_default().to_string(),
            ),
        );
    }
}

fn credentials_for(host: &str, port: u16) -> (String, String) {
    if let Ok(cache) = credential_cache().lock() {
        if let Some((username, password)) = cache.get(&credential_key(host, port)) {
            return (username.clone(), password.clone());
        }
    }

    ("anonymous".to_string(), "anonymous@".to_string())
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct FtpUrl {
    pub host: String,
    pub port: u16,
    pub path: String,
    pub username: Option<String>,
    pub password: Option<String>,
}

impl FtpUrl {
    pub fn parse(input: &str) -> Result<Self, String> {
        let normalized = input.trim().replace('\\', "/");
        let trimmed = normalized.as_str();

        if !is_ftp_path(trimmed) {
            return Err(format!("Not an FTP address: {input}"));
        }

        let rest = &trimmed[6..];
        let (authority, raw_path) = match rest.find('/') {
            Some(index) => (&rest[..index], &rest[index..]),
            None => (rest, "/"),
        };

        if authority.is_empty() {
            return Err(format!("FTP address has no server: {input}"));
        }

        let (userinfo, host_port) = match authority.rsplit_once('@') {
            Some((userinfo, host_port)) => (Some(userinfo), host_port),
            None => (None, authority),
        };

        let (username, password) = match userinfo {
            Some(info) => {
                let (username, password) = info.split_once(':').unwrap_or((info, ""));
                (
                    Some(decode_component(username)),
                    if info.contains(':') {
                        Some(decode_component(password))
                    } else {
                        None
                    },
                )
            }
            None => (None, None),
        };

        let (host, port) = parse_host_port(host_port)?;
        let normalized_host = host.to_ascii_lowercase();

        if normalized_host.is_empty()
            || normalized_host
                .chars()
                .any(|character| character.is_whitespace() || character.is_control())
        {
            return Err(format!("FTP address has an invalid server: {input}"));
        }

        let decoded_path = urlencoding::decode(raw_path)
            .map(|value| value.into_owned())
            .unwrap_or_else(|_| raw_path.to_string());
        let mut path = format!("/{}", decoded_path.trim_start_matches('/'));

        while path.len() > 1 && path.ends_with('/') {
            path.pop();
        }

        if let (Some(username), Some(password)) = (&username, &password) {
            remember_credentials(&normalized_host, port, username, Some(password));
        } else if let Some(username) = &username {
            remember_credentials(&normalized_host, port, username, None);
        }

        Ok(Self {
            host: normalized_host,
            port,
            path,
            username,
            password,
        })
    }

    pub fn root(&self) -> Self {
        Self {
            path: "/".to_string(),
            ..self.clone()
        }
    }

    pub fn parent(&self) -> Option<Self> {
        if self.path == "/" {
            return None;
        }

        let parent_path = self
            .path
            .rsplit_once('/')
            .map(|(parent, _)| if parent.is_empty() { "/" } else { parent })
            .unwrap_or("/");

        Some(Self {
            path: parent_path.to_string(),
            ..self.clone()
        })
    }

    pub fn with_path(&self, path: &str) -> Self {
        let mut next_path = format!("/{}", path.trim_matches('/'));

        if next_path.len() > 1 && next_path.ends_with('/') {
            next_path.pop();
        }

        Self {
            path: if next_path.is_empty() {
                "/".to_string()
            } else {
                next_path
            },
            ..self.clone()
        }
    }

    pub fn canonical(&self) -> String {
        let authority = authority_for(&self.host, self.port);
        let encoded_path = if self.path == "/" {
            "/".to_string()
        } else {
            format!(
                "/{}",
                self.path
                    .split('/')
                    .filter(|segment| !segment.is_empty())
                    .map(|segment| urlencoding::encode(segment).into_owned())
                    .collect::<Vec<String>>()
                    .join("/")
            )
        };
        format!("ftp://{authority}{encoded_path}")
    }

    pub fn child_path(&self, name: &str) -> String {
        if self.path == "/" {
            format!("/{name}")
        } else {
            format!("{}/{name}", self.path.trim_end_matches('/'))
        }
    }

    fn socket_address(&self) -> Result<SocketAddr, String> {
        if self.host.contains(':') {
            if let Ok(address) = format!("[{}]:{}", self.host, self.port).parse::<SocketAddr>() {
                return Ok(address);
            }
        }

        let mut addresses = (self.host.as_str(), self.port)
            .to_socket_addrs()
            .map_err(|error| format!("FTP: failed to resolve {}: {error}", self.host))?;

        addresses
            .next()
            .ok_or_else(|| format!("FTP: no address found for {}", self.host))
    }
}

fn parse_host_port(host_port: &str) -> Result<(String, u16), String> {
    if let Some(rest) = host_port.strip_prefix('[') {
        let Some(end) = rest.find(']') else {
            return Err("FTP address has an invalid IPv6 server".to_string());
        };
        let host = &rest[..end];
        let remainder = &rest[end + 1..];
        let port = if let Some(port_text) = remainder.strip_prefix(':') {
            port_text
                .parse::<u16>()
                .map_err(|_| "FTP address has an invalid port".to_string())?
        } else if remainder.is_empty() {
            21
        } else {
            return Err("FTP address has an invalid IPv6 server".to_string());
        };

        if port == 0 {
            return Err("FTP address has an invalid port".to_string());
        }

        return Ok((host.to_string(), port));
    }

    if let Some((host, port_text)) = host_port.rsplit_once(':') {
        if !host.is_empty()
            && !port_text.is_empty()
            && port_text
                .chars()
                .all(|character| character.is_ascii_digit())
        {
            let port = port_text
                .parse::<u16>()
                .map_err(|_| "FTP address has an invalid port".to_string())?;

            if port == 0 {
                return Err("FTP address has an invalid port".to_string());
            }

            return Ok((host.to_string(), port));
        }
    }

    Ok((host_port.to_string(), 21))
}

fn authority_for(host: &str, port: u16) -> String {
    let host_text = if host.contains(':') {
        format!("[{host}]")
    } else {
        host.to_string()
    };

    if port == 21 {
        host_text
    } else {
        format!("{host_text}:{port}")
    }
}

fn decode_component(value: &str) -> String {
    urlencoding::decode(value)
        .map(|decoded| decoded.into_owned())
        .unwrap_or_else(|_| value.to_string())
}

pub fn is_ftp_path(path: &str) -> bool {
    let normalized = path.trim().replace('\\', "/");

    normalized
        .get(..6)
        .is_some_and(|scheme| scheme.eq_ignore_ascii_case("ftp://"))
}

pub fn parent_url(path: &str) -> Option<String> {
    FtpUrl::parse(path)
        .ok()?
        .parent()
        .map(|parent| parent.canonical())
}

fn connect(url: &FtpUrl) -> Result<FtpStream, String> {
    let address = url.socket_address()?;
    let ftp = FtpStream::connect_timeout(address, FTP_CONNECT_TIMEOUT).map_err(|error| {
        format!(
            "FTP: failed to connect to {}:{}: {error}",
            url.host, url.port
        )
    })?;

    ftp.get_ref()
        .set_read_timeout(Some(FTP_CONNECT_TIMEOUT))
        .map_err(|error| format!("FTP: failed to set read timeout: {error}"))?;
    let _ = ftp.get_ref().set_write_timeout(Some(FTP_CONNECT_TIMEOUT));

    let mut ftp = ftp.passive_stream_builder(|address| {
        let stream = TcpStream::connect_timeout(&address, FTP_CONNECT_TIMEOUT)
            .map_err(FtpError::ConnectionError)?;
        let _ = stream.set_read_timeout(Some(FTP_CONNECT_TIMEOUT));
        let _ = stream.set_write_timeout(Some(FTP_CONNECT_TIMEOUT));
        Ok(stream)
    });

    let (username, password) = credentials_for(&url.host, url.port);
    ftp.login(username.as_str(), password.as_str())
        .map_err(|error| {
            format!(
                "FTP: failed to sign in to {}:{}: {error}",
                url.host, url.port
            )
        })?;

    ftp.transfer_type(FtpFileType::Binary)
        .map_err(|error| format!("FTP: failed to set binary mode: {error}"))?;

    Ok(ftp)
}

fn change_directory(ftp: &mut FtpStream, path: &str) -> Result<(), String> {
    if path == "/" {
        return Ok(());
    }

    ftp.cwd(path)
        .map_err(|error| format!("FTP: failed to open folder {path}: {error}"))
}

fn parse_directory_listing(ftp: &mut FtpStream, path: &str) -> Result<Vec<FtpListFile>, String> {
    match ftp.mlsd(None) {
        Ok(lines) => {
            let parsed: Vec<FtpListFile> = lines
                .iter()
                .filter_map(|line| FtpListFile::from_mlsx_line(line.trim_end_matches('\r')).ok())
                .filter(|file| is_valid_listing_name(file.name()))
                .collect();

            if !parsed.is_empty() || lines.iter().all(|line| line.trim().is_empty()) {
                return Ok(parsed);
            }
        }
        Err(_) => {}
    }

    let lines = ftp
        .list(None)
        .map_err(|error| format!("FTP: failed to read folder {path}: {error}"))?;

    Ok(lines
        .iter()
        .filter_map(|line| FtpListFile::try_from(line.trim_end_matches('\r')).ok())
        .filter(|file| is_valid_listing_name(file.name()))
        .collect())
}

fn is_valid_listing_name(name: &str) -> bool {
    let name = name.trim_end_matches('\r');
    !name.is_empty() && name != "." && name != ".."
}

fn system_time_to_unix_ms(time: SystemTime) -> u64 {
    time.duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_millis() as u64)
        .unwrap_or(0)
}

fn entry_extension(name: &str) -> Option<String> {
    let searchable = name.trim_start_matches('.');
    let (_, extension) = searchable.rsplit_once('.')?;

    if extension.is_empty() {
        return None;
    }

    Some(extension.to_lowercase())
}

fn empty_entry(name: String, path: String, is_dir: bool) -> DirEntry {
    DirEntry {
        name,
        ext: None,
        path,
        size: 0,
        item_count: None,
        modified_time: 0,
        accessed_time: 0,
        created_time: 0,
        mime: None,
        is_file: !is_dir,
        is_dir,
        is_symlink: false,
        is_hidden: false,
        is_online_only: false,
        link_type: None,
        link_target: None,
        link_status: None,
        hard_link_count: None,
        trash_metadata: None,
    }
}

fn drive_entry(url: &FtpUrl) -> DirEntry {
    empty_entry(
        authority_for(&url.host, url.port),
        url.root().canonical(),
        true,
    )
}

fn listed_entry(url: &FtpUrl, file: &FtpListFile) -> DirEntry {
    let name = file.name().trim_end_matches('\r').to_string();
    let is_dir = file.is_directory();
    let ext = if is_dir { None } else { entry_extension(&name) };
    let entry_path = url.with_path(&url.child_path(&name)).canonical();

    DirEntry {
        name,
        ext: ext.clone(),
        path: entry_path,
        size: if is_dir { 0 } else { file.size() as u64 },
        item_count: None,
        modified_time: system_time_to_unix_ms(file.modified()),
        accessed_time: 0,
        created_time: 0,
        mime: if is_dir { None } else { get_mime_type(&ext) },
        is_file: !is_dir,
        is_dir,
        is_symlink: file.is_symlink(),
        is_hidden: false,
        is_online_only: false,
        link_type: None,
        link_target: None,
        link_status: None,
        hard_link_count: None,
        trash_metadata: None,
    }
}

pub fn read_dir(path: &str, directories_only: bool) -> Result<DirContents, String> {
    let url = FtpUrl::parse(path)?;
    let mut ftp = connect(&url)?;
    change_directory(&mut ftp, &url.path)?;

    let listed = parse_directory_listing(&mut ftp, &url.path)?;
    let mut entries: Vec<DirEntry> = listed
        .iter()
        .map(|file| listed_entry(&url, file))
        .filter(|entry| !directories_only || entry.is_dir)
        .collect();

    entries.sort_by_cached_key(|entry| (!entry.is_dir, entry.name.to_lowercase()));
    let dir_count = entries.iter().filter(|entry| entry.is_dir).count();
    let file_count = entries.iter().filter(|entry| entry.is_file).count();

    Ok(DirContents {
        path: url.canonical(),
        entries,
        total_count: dir_count + file_count,
        dir_count,
        file_count,
        opened_directory_times: OpenedDirectoryTimes {
            modified_time: 0,
            accessed_time: 0,
            created_time: 0,
        },
        archive: None,
    })
}

pub fn get_dir_entry(path: &str) -> Result<DirEntry, String> {
    let url = FtpUrl::parse(path)?;

    if url.path == "/" {
        return Ok(drive_entry(&url));
    }

    let name = url
        .path
        .rsplit('/')
        .next()
        .filter(|segment| !segment.is_empty())
        .ok_or_else(|| format!("FTP: invalid path: {path}"))?
        .to_string();
    let parent = url
        .parent()
        .ok_or_else(|| format!("FTP: invalid path: {path}"))?;
    let contents = read_dir(&parent.canonical(), false)?;

    contents
        .entries
        .into_iter()
        .find(|entry| entry.name == name)
        .ok_or_else(|| format!("Path does not exist: {}", url.canonical()))
}

pub fn directory_is_accessible(path: &str) -> bool {
    let Ok(url) = FtpUrl::parse(path) else {
        return false;
    };
    let Ok(mut ftp) = connect(&url) else {
        return false;
    };

    change_directory(&mut ftp, &url.path).is_ok()
}

pub fn path_exists(path: &str) -> bool {
    get_dir_entry(path).is_ok()
}

pub fn path_is_regular_file(path: &str) -> bool {
    get_dir_entry(path)
        .map(|entry| entry.is_file)
        .unwrap_or(false)
}

pub fn is_directory(path: &str) -> bool {
    get_dir_entry(path)
        .map(|entry| entry.is_dir)
        .unwrap_or(false)
}

fn sanitize_local_file_name(name: &str) -> String {
    let cleaned: String = name
        .chars()
        .map(|character| {
            if matches!(
                character,
                '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*'
            ) || character.is_control()
            {
                '_'
            } else {
                character
            }
        })
        .collect();
    let trimmed = cleaned.trim().trim_end_matches(['.', ' ']).to_string();

    if trimmed.is_empty() {
        "file".to_string()
    } else {
        trimmed
    }
}

fn cache_key(url: &str) -> String {
    let digest = Sha256::digest(url.as_bytes());
    digest
        .iter()
        .take(12)
        .map(|byte| format!("{byte:02x}"))
        .collect()
}

fn download_to_file(
    ftp: &mut FtpStream,
    remote_path: &str,
    destination: &Path,
    replace_existing: bool,
) -> Result<u64, String> {
    if let Some(parent) = destination.parent() {
        fs::create_dir_all(parent).map_err(|error| error.to_string())?;
    }

    let parent = destination.parent().ok_or("Missing destination parent")?;
    let mut file = tempfile::NamedTempFile::new_in(parent).map_err(|e| e.to_string())?;
    let bytes = ftp.retr(remote_path, |reader| {
        std::io::copy(reader, file.as_file_mut()).map_err(FtpError::ConnectionError)
    }).map_err(|error| format!("FTP: failed to download {remote_path}: {error}"))?;
    file.as_file().sync_all().map_err(|e| e.to_string())?;

    if replace_existing && destination.is_dir() {
        replace_other_type(file.path(), destination)?;
    } else if replace_existing {
        file.persist(destination).map_err(|e| e.error.to_string())?;
    } else {
        file.persist_noclobber(destination).map_err(|e| e.error.to_string())?;
    }
    Ok(bytes)
}

// The complete download is on the destination volume before we move the old entry.
fn replace_other_type(staged: &Path, target: &Path) -> Result<(), String> {
    let parent = target.parent().ok_or("Missing destination parent")?;
    let backup = tempfile::tempdir_in(parent).map_err(|e| e.to_string())?;
    let original = backup.path().join("original");
    fs::rename(target, &original).map_err(|e| e.to_string())?;
    if let Err(error) = fs::rename(staged, target) {
        if let Err(restore) = fs::rename(&original, target) {
            let _ = backup.keep();
            return Err(format!("FTP: {error}; restore failed: {restore}. Original: {}", original.display()));
        }
        return Err(error.to_string());
    }
    Ok(())
}

pub fn prepare_files(cache_root: &Path, paths: &[String]) -> Result<Vec<String>, String> {
    let mut local_paths = Vec::with_capacity(paths.len());

    for path in paths {
        if !is_ftp_path(path) {
            local_paths.push(path.clone());
            continue;
        }

        let url = FtpUrl::parse(path)?;
        let canonical = url.canonical();
        let name = url
            .path
            .rsplit('/')
            .next()
            .filter(|segment| !segment.is_empty())
            .map(sanitize_local_file_name)
            .unwrap_or_else(|| "file".to_string());
        let destination = cache_root.join(cache_key(&canonical)).join(name);

        let mut ftp = connect(&url)?;
        download_to_file(&mut ftp, &url.path, &destination, true)?;
        local_paths.push(normalize_path(&destination.to_string_lossy()));
    }

    Ok(local_paths)
}

fn remote_child_path(remote_parent: &str, child_name: &str) -> String {
    if remote_parent == "/" {
        format!("/{child_name}")
    } else {
        format!("{}/{}", remote_parent.trim_end_matches('/'), child_name)
    }
}

fn download_remote_directory(
    ftp: &mut FtpStream,
    remote_path: &str,
    local_directory: &Path,
    replace_existing: bool,
) -> Result<(), String> {
    if let Ok(metadata) = fs::symlink_metadata(local_directory) {
        if metadata.file_type().is_symlink() {
            return Err(format!("Refusing to merge through a link: {}", local_directory.display()));
        }
        if !metadata.is_dir() {
            if !replace_existing {
                return Err(format!("Destination already exists: {}", local_directory.display()));
            }
            let parent = local_directory.parent().ok_or("Missing destination parent")?;
            let staging = tempfile::tempdir_in(parent).map_err(|e| e.to_string())?;
            let folder = staging.path().join("download");
            download_remote_directory(ftp, remote_path, &folder, false)?;
            return replace_other_type(&folder, local_directory);
        }
    }

    fs::create_dir_all(local_directory).map_err(|error| error.to_string())?;
    ftp.cwd(remote_path)
        .map_err(|error| format!("FTP: failed to open folder {remote_path}: {error}"))?;
    let children = parse_directory_listing(ftp, remote_path)?;

    for child in children {
        let raw_name = child.name().trim_end_matches('\r').to_string();
        let sanitized_name = sanitize_local_file_name(&raw_name);
        let child_remote_path = remote_child_path(remote_path, &raw_name);
        let child_local_path = local_directory.join(&sanitized_name);

        if child.is_directory() {
            download_remote_directory(
                ftp,
                &child_remote_path,
                &child_local_path,
                replace_existing,
            )?;
            ftp.cwd(remote_path)
                .map_err(|error| format!("FTP: failed to reopen folder {remote_path}: {error}"))?;
        } else {
            if !replace_existing && child_local_path.exists() {
                continue;
            }
            download_to_file(ftp, &child_remote_path, &child_local_path, replace_existing)?;
        }
    }

    Ok(())
}

fn copy_remote_entry(
    url: &FtpUrl,
    entry: &DirEntry,
    local_destination: &Path,
    replace_existing: bool,
) -> Result<(), String> {
    let exists = fs::symlink_metadata(local_destination).is_ok();

    if exists && !replace_existing {
        return Err(format!(
            "Destination already exists: {}",
            local_destination.display()
        ));
    }

    if entry.is_dir {
        let mut ftp = connect(url)?;
        download_remote_directory(&mut ftp, &url.path, local_destination, replace_existing)
    } else {
        let mut ftp = connect(url)?;
        download_to_file(&mut ftp, &url.path, local_destination, replace_existing)?;
        Ok(())
    }
}

fn ftp_entry_name(url: &FtpUrl) -> Option<String> {
    url.path
        .rsplit('/')
        .next()
        .filter(|segment| !segment.is_empty())
        .map(|segment| segment.to_string())
}

fn system_time_to_unix_ms_option(time: Option<SystemTime>) -> Option<u64> {
    time.and_then(|value| value.duration_since(UNIX_EPOCH).ok())
        .map(|duration| duration.as_millis() as u64)
}

// Bound memory to one listing per operation and never share entries across credentials.
#[derive(Default)]
struct BatchListing {
    parent: Option<FtpUrl>,
    entries: HashMap<String, DirEntry>,
}

impl BatchListing {
    fn lookup(&mut self, url: &FtpUrl) -> Result<&DirEntry, String> {
        let parent = url.parent().ok_or("Cannot copy the FTP server root")?;
        if self.parent.as_ref() != Some(&parent) {
            let listing = read_dir(&parent.canonical(), false)?;
            self.entries = listing.entries.into_iter().map(|entry| (entry.name.clone(), entry)).collect();
            self.parent = Some(parent);
        }
        let name = url.path.rsplit('/').next().unwrap_or_default();
        self.entries.get(name).ok_or_else(|| format!("Path does not exist: {}", url.canonical()))
    }
}

pub fn check_conflicts(
    source_paths: Vec<String>,
    destination_path: String,
) -> Result<Vec<crate::file_operations::ConflictItem>, String> {
    use crate::file_operations::ConflictItem;

    let destination = Path::new(&destination_path);
    let mut conflicts = Vec::new();

    if !destination.is_dir() {
        return Ok(conflicts);
    }

    let mut listing = BatchListing::default();
    for source_path in source_paths {
        let Ok(url) = FtpUrl::parse(&source_path) else {
            continue;
        };
        let Some(name) = ftp_entry_name(&url) else {
            continue;
        };
        let target = destination.join(&name);
        let Ok(destination_metadata) = fs::symlink_metadata(&target) else {
            continue;
        };
        let entry = listing.lookup(&url)?;
        let destination_is_dir = destination_metadata.is_dir();

        conflicts.push(ConflictItem {
            source_path: source_path.clone(),
            source_name: name.clone(),
            source_is_dir: entry.is_dir,
            source_size: if entry.is_dir { None } else { Some(entry.size) },
            source_modified_ms: (entry.modified_time > 0).then_some(entry.modified_time),
            destination_path: normalize_path(&target.to_string_lossy()),
            destination_is_dir,
            destination_version: None,
            destination_size: if destination_is_dir {
                None
            } else {
                Some(destination_metadata.len())
            },
            destination_modified_ms: system_time_to_unix_ms_option(
                destination_metadata.modified().ok(),
            ),
            relative_path: name,
            replace_removes_source: false,
        });
    }

    Ok(conflicts)
}

pub fn copy_ftp_items(
    source_paths: Vec<String>,
    destination_path: String,
    conflict_resolution: Option<String>,
    per_path_resolutions: Option<Vec<crate::file_operations::PathResolution>>,
) -> crate::file_operations::FileOperationResult {
    use crate::file_operations::{ConflictResolution, FileOperationResult};

    let rejected = |error: String| FileOperationResult {
        success: false,
        error: Some(error),
        copied_count: Some(0),
        failed_count: Some(0),
        skipped_count: Some(0),
        moved_paths: Vec::new(),
    };

    let destination = Path::new(&destination_path);

    if !destination.is_dir() {
        return rejected(format!(
            "Destination path does not exist: {destination_path}"
        ));
    }

    let legacy_resolution = conflict_resolution.as_deref().map(|value| match value {
        "replace" => ConflictResolution::Replace,
        "skip" => ConflictResolution::Skip,
        _ => ConflictResolution::AutoRename,
    });
    let resolutions =
        per_path_resolutions.map(crate::file_operations::path_resolution_from_entries);

    let mut copied_count: u32 = 0;
    let mut skipped_count: u32 = 0;
    let mut failed_count: u32 = 0;
    let mut last_error: Option<String> = None;

    let mut listing = BatchListing::default();
    for source_path in &source_paths {
        let url = match FtpUrl::parse(source_path) {
            Ok(url) => url,
            Err(error) => {
                failed_count += 1;
                last_error = Some(error);
                continue;
            }
        };
        let Some(name) = ftp_entry_name(&url) else {
            failed_count += 1;
            last_error = Some("Cannot copy the FTP server root".to_string());
            continue;
        };

        let entry = match listing.lookup(&url) {
            Ok(entry) => entry,
            Err(error) => {
                failed_count += 1;
                last_error = Some(error);
                continue;
            }
        };

        let base_target = destination.join(&name);
        let resolution = if let Some(map) = &resolutions {
            crate::file_operations::get_path_resolution(map, &base_target)
        } else {
            legacy_resolution.unwrap_or(ConflictResolution::Skip)
        };
        let mut target = base_target.clone();
        let mut replace_existing = false;

        if fs::symlink_metadata(&target).is_ok() {
            match resolution {
                ConflictResolution::Skip => {
                    skipped_count += 1;
                    continue;
                }
                ConflictResolution::AutoRename => {
                    target = crate::utils::unique_path_with_index(&target, 1, &name, None, None);
                }
                ConflictResolution::Replace => {
                    replace_existing = true;
                }
            }
        }

        match copy_remote_entry(&url, entry, &target, replace_existing) {
            Ok(()) => copied_count += 1,
            Err(error) => {
                failed_count += 1;
                last_error = Some(error);
            }
        }
    }

    if failed_count > 0 {
        let error = crate::file_operations::summarize_failures(failed_count, last_error);
        return FileOperationResult {
            success: false,
            error,
            copied_count: Some(copied_count),
            failed_count: Some(failed_count),
            skipped_count: Some(skipped_count),
            moved_paths: Vec::new(),
        };
    }

    FileOperationResult {
        success: true,
        error: None,
        copied_count: Some(copied_count),
        failed_count: Some(0),
        skipped_count: Some(skipped_count),
        moved_paths: Vec::new(),
    }
}

pub fn get_network_locations() -> Result<Vec<NetworkLocation>, String> {
    #[cfg(windows)]
    {
        super::network_locations::get_windows_network_locations()
    }
    #[cfg(not(windows))]
    {
        Ok(Vec::new())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_ftp_urls_and_builds_canonical_paths() {
        let url = FtpUrl::parse("FTP://192.168.0.100:9999/Photos/").unwrap();

        assert_eq!(url.host, "192.168.0.100");
        assert_eq!(url.port, 9999);
        assert_eq!(url.path, "/Photos");
        assert_eq!(url.canonical(), "ftp://192.168.0.100:9999/Photos");
        assert_eq!(url.root().canonical(), "ftp://192.168.0.100:9999/");
        assert_eq!(
            url.parent().unwrap().canonical(),
            "ftp://192.168.0.100:9999/"
        );
        assert_eq!(url.parent().unwrap().parent(), None);
        assert_eq!(
            url.with_path(&url.child_path("Привет мир.jpg")).canonical(),
            format!(
                "ftp://192.168.0.100:9999/Photos/{}",
                urlencoding::encode("Привет мир.jpg")
            )
        );
    }

    #[test]
    fn parses_default_port_and_url_credentials() {
        let url = FtpUrl::parse("ftp://user:secret@example.com/pub/file.txt").unwrap();

        assert_eq!(url.host, "example.com");
        assert_eq!(url.port, 21);
        assert_eq!(url.path, "/pub/file.txt");
        assert_eq!(url.username.as_deref(), Some("user"));
        assert_eq!(url.password.as_deref(), Some("secret"));
        assert_eq!(url.canonical(), "ftp://example.com/pub/file.txt");
        assert_eq!(
            credentials_for("example.com", 21),
            ("user".to_string(), "secret".to_string())
        );
    }

    #[test]
    fn creates_extensions_mime_types_and_local_cache_names() {
        assert_eq!(entry_extension("Photo.JPG"), Some("jpg".to_string()));
        assert_eq!(entry_extension("README"), None);
        assert_eq!(entry_extension(".gitignore"), None);
        assert_eq!(entry_extension("archive.tar.gz"), Some("gz".to_string()));
        assert_eq!(sanitize_local_file_name("a:b*c?.txt"), "a_b_c_.txt");
        assert_eq!(sanitize_local_file_name("..."), "file");
        assert_eq!(
            get_mime_type(&Some("jpg".to_string())).as_deref(),
            Some("image/jpeg")
        );
    }

    #[test]
    fn recognizes_ftp_paths() {
        assert!(is_ftp_path("ftp://host/file"));
        assert!(is_ftp_path("FTP://host/"));
        assert!(!is_ftp_path("C:/file"));
        assert!(!is_ftp_path("https://host/file"));
        assert_eq!(
            parent_url("ftp://host/folder/file.txt").as_deref(),
            Some("ftp://host/folder")
        );
        assert_eq!(parent_url("ftp://host/").as_deref(), None);
        assert!(is_ftp_path("ftp:\\\\host\\pub\\file.txt"));
        assert_eq!(
            FtpUrl::parse("ftp:\\\\host:2122\\pub\\")
                .unwrap()
                .canonical(),
            "ftp://host:2122/pub"
        );
    }

    mod ftp_server {
        use std::collections::{HashMap, HashSet};
        use std::io::{BufRead, BufReader, Write};
        use std::net::{SocketAddr, TcpListener, TcpStream};
        use std::sync::Arc;
        use std::thread;

        pub struct TestFtpServer {
            pub address: SocketAddr,
        }

        impl TestFtpServer {
            pub fn start() -> Self {
                let files = HashMap::from([
                    ("/readme.txt".to_string(), "root file".to_string()),
                    ("/pub/note.txt".to_string(), "hello".to_string()),
                    ("/pub/nested/deep.txt".to_string(), "deep".to_string()),
                ]);
                let directories = HashSet::from([
                    "/pub".to_string(),
                    "/pub/nested".to_string(),
                    "/pub/empty".to_string(),
                ]);
                let listener = TcpListener::bind("127.0.0.1:0").expect("bind test FTP server");
                let address = listener.local_addr().expect("test FTP server address");
                let files = Arc::new(files);
                let directories = Arc::new(directories);

                thread::spawn(move || {
                    for stream in listener.incoming().flatten() {
                        let connection_files = Arc::clone(&files);
                        let connection_directories = Arc::clone(&directories);

                        thread::spawn(move || {
                            handle_connection(stream, connection_files, connection_directories);
                        });
                    }
                });

                Self { address }
            }

            pub fn url(&self, path: &str) -> String {
                format!(
                    "ftp://{}:{}{}",
                    self.address.ip(),
                    self.address.port(),
                    path
                )
            }
        }

        fn child_entries(
            directory: &str,
            files: &HashMap<String, String>,
            directories: &HashSet<String>,
        ) -> Vec<(String, bool, usize)> {
            let prefix = if directory == "/" {
                "/".to_string()
            } else {
                format!("{directory}/")
            };
            let mut entries: Vec<(String, bool, usize)> = Vec::new();

            for name in directories {
                if let Some(rest) = name.strip_prefix(&prefix) {
                    if !rest.is_empty() && !rest.contains('/') {
                        entries.push((rest.to_string(), true, 0));
                    }
                }
            }

            for (path, contents) in files {
                if let Some(rest) = path.strip_prefix(&prefix) {
                    if !rest.is_empty() && !rest.contains('/') {
                        entries.push((rest.to_string(), false, contents.len()));
                    }
                }
            }

            entries
        }

        fn handle_data_transfer(
            stream: &mut TcpStream,
            listener: Option<TcpListener>,
            payload: &str,
        ) {
            let Some(listener) = listener else {
                let _ = writeln!(stream, "425 Use PASV first");
                return;
            };
            let _ = writeln!(stream, "150 Opening data connection");
            let _ = stream.flush();

            if let Ok((mut data_stream, _)) = listener.accept() {
                let _ = data_stream.write_all(payload.as_bytes());
                let _ = data_stream.flush();
            }

            let _ = writeln!(stream, "226 Transfer complete");
            let _ = stream.flush();
        }

        fn handle_connection(
            stream: TcpStream,
            files: Arc<HashMap<String, String>>,
            directories: Arc<HashSet<String>>,
        ) {
            let Ok(reader_stream) = stream.try_clone() else {
                return;
            };
            let mut reader = BufReader::new(reader_stream);
            let mut writer = stream;
            let mut current_directory = "/".to_string();
            let mut data_listener: Option<TcpListener> = None;

            let _ = writeln!(writer, "220 Test FTP server ready");
            let _ = writer.flush();

            let mut line = String::new();

            loop {
                line.clear();

                if reader.read_line(&mut line).unwrap_or(0) == 0 {
                    break;
                }

                let trimmed = line.trim_end_matches(['\r', '\n']);
                let (command, argument) = match trimmed.split_once(' ') {
                    Some((command, argument)) => (command.to_ascii_uppercase(), argument.trim()),
                    None => (trimmed.to_ascii_uppercase(), ""),
                };

                match command.as_str() {
                    "USER" => {
                        let _ = writeln!(writer, "331 User name okay, need password");
                    }
                    "PASS" => {
                        let _ = writeln!(writer, "230 User logged in");
                    }
                    "SYST" => {
                        let _ = writeln!(writer, "215 UNIX Type: L8");
                    }
                    "FEAT" => {
                        let _ = writeln!(
                            writer,
                            "211-Features:\r\n MLST type*;size*;modify*;\r\n211 End"
                        );
                    }
                    "TYPE" => {
                        let _ = writeln!(writer, "200 Type set");
                    }
                    "PWD" => {
                        let _ = writeln!(
                            writer,
                            "257 \"{current_directory}\" is the current directory"
                        );
                    }
                    "CWD" => {
                        let target = if argument.is_empty() { "/" } else { argument };

                        if target == "/" || directories.contains(target) {
                            current_directory = target.to_string();
                            let _ = writeln!(writer, "250 Directory changed");
                        } else {
                            let _ = writeln!(writer, "550 No such directory");
                        }
                    }
                    "PASV" => match TcpListener::bind("127.0.0.1:0") {
                        Ok(listener) => match listener.local_addr() {
                            Ok(address) => {
                                data_listener = Some(listener);
                                let port = address.port();
                                let _ = writeln!(
                                    writer,
                                    "227 Entering Passive Mode (127,0,0,1,{},{})",
                                    port / 256,
                                    port % 256
                                );
                            }
                            Err(_) => {
                                let _ = writeln!(writer, "425 Cannot open data connection");
                            }
                        },
                        Err(_) => {
                            let _ = writeln!(writer, "425 Cannot open data connection");
                        }
                    },
                    "MLSD" | "LIST" => {
                        let entries = child_entries(&current_directory, &files, &directories);
                        let mut payload = String::new();

                        for (name, is_directory, size) in entries {
                            if command == "MLSD" {
                                if is_directory {
                                    payload.push_str(&format!(
                                        "type=dir;modify=20240101120000; {name}\r\n"
                                    ));
                                } else {
                                    payload.push_str(&format!(
                                        "type=file;size={size};modify=20240101120000; {name}\r\n"
                                    ));
                                }
                            } else if is_directory {
                                payload.push_str(&format!(
                                    "drwxr-xr-x 1 owner group 0 Jan 01 12:00 {name}\r\n"
                                ));
                            } else {
                                payload.push_str(&format!(
                                    "-rw-r--r-- 1 owner group {size} Jan 01 12:00 {name}\r\n"
                                ));
                            }
                        }

                        handle_data_transfer(&mut writer, data_listener.take(), &payload);
                    }
                    "RETR" => match files.get(argument) {
                        Some(contents) => {
                            handle_data_transfer(&mut writer, data_listener.take(), contents);
                        }
                        None => {
                            let _ = writeln!(writer, "550 File not found");
                        }
                    },
                    "QUIT" => {
                        let _ = writeln!(writer, "221 Bye");
                        let _ = writer.flush();
                        break;
                    }
                    _ => {
                        let _ = writeln!(writer, "200 OK");
                    }
                }

                if writer.flush().is_err() {
                    break;
                }
            }
        }

        pub fn temp_dir() -> tempfile::TempDir {
            tempfile::tempdir().expect("temp dir should be created")
        }
    }

    #[test]
    fn reads_ftp_directory_and_downloads_files() {
        use ftp_server::TestFtpServer;

        let server = TestFtpServer::start();
        let directory_url = server.url("/pub");

        let contents = read_dir(&directory_url, false).expect("read FTP directory");
        let names: Vec<&str> = contents
            .entries
            .iter()
            .map(|entry| entry.name.as_str())
            .collect();

        assert_eq!(contents.path, directory_url);
        assert_eq!(names, vec!["empty", "nested", "note.txt"]);

        let note = contents
            .entries
            .iter()
            .find(|entry| entry.name == "note.txt")
            .expect("note.txt should be listed");
        assert!(note.is_file);
        assert_eq!(note.size, 5);
        assert_eq!(note.mime.as_deref(), Some("text/plain"));
        assert_eq!(note.path, format!("{directory_url}/note.txt"));

        let nested_entry = get_dir_entry(&format!("{directory_url}/nested")).expect("folder entry");
        assert!(nested_entry.is_dir);
        assert!(path_exists(&format!("{directory_url}/nested/deep.txt")));
        assert!(!path_exists(&format!("{directory_url}/missing.txt")));
        assert!(directory_is_accessible(&directory_url));
        assert!(!directory_is_accessible(&format!(
            "{directory_url}/missing"
        )));
        assert!(is_directory(&format!("{directory_url}/nested")));
        assert!(path_is_regular_file(&format!("{directory_url}/note.txt")));

        let cache_root = ftp_server::temp_dir();
        let local_paths = prepare_files(cache_root.path(), &[format!("{directory_url}/note.txt")])
            .expect("download FTP file to cache");
        let contents = fs::read_to_string(&local_paths[0]).expect("read cached file");
        assert_eq!(contents, "hello");
    }

    #[test]
    fn failed_transfers_preserve_type_conflicts_and_unrelated_part_files() {
        let server = ftp_server::TestFtpServer::start();
        let temp = ftp_server::temp_dir();
        let target = temp.path().join("local");
        fs::create_dir(&target).unwrap();
        fs::write(target.join("keep"), b"old").unwrap();
        let part = temp.path().join(".local.part");
        fs::write(&part, b"existing").unwrap();
        let url = FtpUrl::parse(&server.url("/missing")).unwrap();
        let mut ftp = connect(&url).unwrap();
        assert!(download_to_file(&mut ftp, &url.path, &target, true).is_err());
        assert_eq!(fs::read(target.join("keep")).unwrap(), b"old");
        assert_eq!(fs::read(part).unwrap(), b"existing");
        let file = temp.path().join("file");
        fs::write(&file, b"old").unwrap();
        let mut ftp = connect(&url).unwrap();
        assert!(download_remote_directory(&mut ftp, &url.path, &file, true).is_err());
        assert_eq!(fs::read(file).unwrap(), b"old");
        assert!(replace_other_type(&temp.path().join("missing"), &target).is_err());
        assert_eq!(fs::read(target.join("keep")).unwrap(), b"old");
        download_to_file(&mut ftp, "/readme.txt", &target, true).unwrap();
        assert_eq!(fs::read(target).unwrap(), b"root file");
    }

    #[test]
    fn copies_ftp_folders_to_disk_and_resolves_conflicts() {
        use crate::file_operations::FileOperationResult;
        use ftp_server::TestFtpServer;

        let server = TestFtpServer::start();
        let destination_dir = ftp_server::temp_dir();
        let destination = destination_dir.path();
        let source_folder = server.url("/pub");
        let source_file = server.url("/readme.txt");

        let conflicts = check_conflicts(
            vec![source_folder.clone()],
            destination.to_string_lossy().into_owned(),
        )
        .expect("check FTP conflicts on empty destination");
        assert!(conflicts.is_empty());

        let result: FileOperationResult = copy_ftp_items(
            vec![source_folder.clone(), source_file.clone()],
            destination.to_string_lossy().into_owned(),
            None,
            None,
        );
        assert!(result.success, "{:?}", result.error);
        assert_eq!(result.copied_count, Some(2));
        assert_eq!(
            fs::read_to_string(destination.join("pub").join("note.txt")).expect("copied note"),
            "hello"
        );
        assert_eq!(
            fs::read_to_string(destination.join("pub").join("nested").join("deep.txt"))
                .expect("copied nested file"),
            "deep"
        );
        assert!(destination.join("pub").join("empty").is_dir());
        assert_eq!(
            fs::read_to_string(destination.join("readme.txt")).expect("copied root file"),
            "root file"
        );

        let conflicts = check_conflicts(
            vec![source_file.clone()],
            destination.to_string_lossy().into_owned(),
        )
        .expect("check FTP conflicts");
        assert_eq!(conflicts.len(), 1);
        assert_eq!(conflicts[0].source_name, "readme.txt");
        assert!(!conflicts[0].destination_is_dir);

        let skipped = copy_ftp_items(
            vec![source_file.clone()],
            destination.to_string_lossy().into_owned(),
            Some("skip".to_string()),
            None,
        );
        assert!(skipped.success);
        assert_eq!(skipped.copied_count, Some(0));
        assert_eq!(skipped.skipped_count, Some(1));

        let renamed = copy_ftp_items(
            vec![source_file.clone()],
            destination.to_string_lossy().into_owned(),
            Some("auto-rename".to_string()),
            None,
        );
        assert!(renamed.success, "{:?}", renamed.error);
        assert!(destination.join("readme (1).txt").is_file());

        fs::write(destination.join("readme.txt"), "old").expect("replace local file");
        let replaced = copy_ftp_items(
            vec![source_file.clone()],
            destination.to_string_lossy().into_owned(),
            Some("replace".to_string()),
            None,
        );
        assert!(replaced.success, "{:?}", replaced.error);
        assert_eq!(
            fs::read_to_string(destination.join("readme.txt")).expect("replaced file"),
            "root file"
        );
    }
}
