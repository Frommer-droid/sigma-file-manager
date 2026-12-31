// SPDX-License-Identifier: GPL-3.0-or-later
// License: GNU GPLv3 or later. See the license file in the project root for more information.
// Copyright © 2021 - present Aleksey Hoffman. All rights reserved.

use std::sync::Mutex;

use serde::{Deserialize, Serialize};
use tauri::{
    menu::{Menu, MenuItem, PredefinedMenuItem},
    tray::{TrayIconBuilder, TrayIconEvent},
    AppHandle, Manager, Runtime,
};

use crate::main_window;

#[cfg(windows)]
const FILE_DIALOG_POLL_INTERVAL: std::time::Duration = std::time::Duration::from_millis(500);

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TrayLabels {
    pub open_window: String,
    pub open_window_with_shortcut: String,
    pub reload_window: String,
    pub quit: String,
}

impl Default for TrayLabels {
    fn default() -> Self {
        Self {
            open_window: "Open window".to_string(),
            open_window_with_shortcut: "Open window ({shortcut})".to_string(),
            reload_window: "Reload window".to_string(),
            quit: "Quit".to_string(),
        }
    }
}

#[derive(Default)]
pub struct TrayState {
    pub shortcut_hint: Mutex<Option<String>>,
    pub labels: Mutex<TrayLabels>,
}

fn show_window_label(shortcut_hint: Option<&str>, labels: &TrayLabels) -> String {
    match shortcut_hint {
        Some(hint) => labels.open_window_with_shortcut.replace("%shortcut%", hint),
        None => labels.open_window.clone(),
    }
}

fn build_tray_menu<R: Runtime>(
    app: &AppHandle<R>,
    shortcut_hint: Option<&str>,
    labels: &TrayLabels,
) -> tauri::Result<Menu<R>> {
    let app_version = app.package_info().version.to_string();
    let app_name = app.package_info().name.to_string();
    let main_title_text = format!("{} – v{}", app_name, app_version);

    let show_text = show_window_label(shortcut_hint, labels);
    let title_item = MenuItem::with_id(app, "title", &main_title_text, false, None::<&str>)?;
    let show_item = MenuItem::with_id(app, "show_main_window", &show_text, true, None::<&str>)?;
    let reload_item = MenuItem::with_id(
        app,
        "reload_main_window",
        &labels.reload_window,
        true,
        None::<&str>,
    )?;
    let quit_item = MenuItem::with_id(app, "quit", &labels.quit, true, None::<&str>)?;

    Menu::with_items(
        app,
        &[
            &title_item,
            &PredefinedMenuItem::separator(app)?,
            &show_item,
            &reload_item,
            &PredefinedMenuItem::separator(app)?,
            &quit_item,
        ],
    )
}

pub fn setup_system_tray(app: &AppHandle) -> tauri::Result<()> {
    let app_version = app.package_info().version.to_string();
    let app_name = app.package_info().name.to_string();
    let tooltip_text = format!("{} – v{}", app_name, app_version);
    let labels = app
        .state::<TrayState>()
        .labels
        .lock()
        .map(|value| value.clone())
        .unwrap_or_default();

    let menu = build_tray_menu(app, None, &labels)?;

    let _tray = TrayIconBuilder::with_id("main")
        .tooltip(&tooltip_text)
        .icon(app.default_window_icon().unwrap().clone())
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_tray_icon_event(|tray, event| {
            on_system_tray_event(tray.app_handle(), event);
        })
        .build(app)?;

    Ok(())
}

pub fn on_system_tray_event(app: &AppHandle, event: TrayIconEvent) {
    match event {
        TrayIconEvent::Click {
            button: tauri::tray::MouseButton::Left,
            button_state: tauri::tray::MouseButtonState::Up,
            ..
        } => {
            focus_main_window(app);
        }
        TrayIconEvent::Click {
            button: tauri::tray::MouseButton::Right,
            button_state: tauri::tray::MouseButtonState::Up,
            ..
        } => {
            // Right click handled by context menu
        }
        TrayIconEvent::Enter { .. } => {
            // Mouse entered tray icon area
        }
        TrayIconEvent::Leave { .. } => {
            // Mouse left tray icon area
        }
        _ => {}
    }
}

pub fn handle_menu_event(app: &AppHandle, event: tauri::menu::MenuEvent) {
    match event.id.as_ref() {
        "show_main_window" => show_main_window(app),
        "reload_main_window" => reload_main_window(app),
        "quit" => quit_app(app),
        _ => {}
    }
}

pub fn show_main_window(app: &AppHandle) {
    main_window::with_main_window(app, |window| {
        let _ = window.show();
        let _ = window.set_focus();
    });
}

pub fn focus_main_window(app: &AppHandle) {
    main_window::with_main_window(app, |window| {
        if window.is_minimized().unwrap_or(false) {
            let _ = window.unminimize();
        } else if window.is_focused().unwrap_or(false) {
            return;
        }
        let _ = window.show();
        let _ = window.set_focus();
    });
}

pub fn reload_main_window<R: Runtime>(app: &AppHandle<R>) {
    if let Some(window) = app.get_webview_window(main_window::LABEL) {
        if let Err(error) = window.reload() {
            eprintln!("Failed to reload window: {:?}", error);
        }
    } else {
        eprintln!("Main window not found");
    }
}

#[tauri::command]
pub fn reload_webview(app: tauri::AppHandle) {
    reload_main_window(&app);
}

fn rebuild_tray_menu(app: &AppHandle) {
    let Some(tray) = app.tray_by_id("main") else {
        return;
    };
    let state = app.state::<TrayState>();
    let shortcut_hint = match state.shortcut_hint.lock() {
        Ok(guard) => (*guard).clone(),
        Err(_) => None,
    };
    let labels = match state.labels.lock() {
        Ok(guard) => guard.clone(),
        Err(_) => TrayLabels::default(),
    };

    if let Ok(menu) = build_tray_menu(app, shortcut_hint.as_deref(), &labels) {
        let _ = tray.set_menu(Some(menu));
    }
}

#[tauri::command]
pub fn update_tray_shortcut(app: tauri::AppHandle, shortcut: String) {
    let state = app.state::<TrayState>();
    let shortcut_hint = if shortcut.is_empty() {
        None
    } else {
        Some(shortcut)
    };

    if let Ok(mut guard) = state.shortcut_hint.lock() {
        *guard = shortcut_hint;
    }

    rebuild_tray_menu(&app);
}

#[tauri::command]
pub fn update_tray_locale(app: tauri::AppHandle, labels: TrayLabels) {
    let state = app.state::<TrayState>();

    if let Ok(mut guard) = state.labels.lock() {
        *guard = labels;
    }

    rebuild_tray_menu(&app);
}

/// Called once the page has saved its state. An app whose file dialog SFM is showing keeps
/// waiting for the answer, and the user can open the main window again in the meantime.
#[tauri::command]
pub async fn quit_after_main_window_closed(app: AppHandle) {
    #[cfg(windows)]
    while crate::file_dialog::has_open_sessions(&app) {
        tokio::time::sleep(FILE_DIALOG_POLL_INTERVAL).await;
    }

    let is_main_window_open = app
        .get_webview_window(main_window::LABEL)
        .is_some_and(|window| window.is_visible().unwrap_or(false));
    if !is_main_window_open {
        quit_app(&app);
    }
}

pub fn quit_app<R: tauri::Runtime>(app: &tauri::AppHandle<R>) {
    app.exit(0);
}
