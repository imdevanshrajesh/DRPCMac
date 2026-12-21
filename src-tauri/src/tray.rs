use serde::Serialize;
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager,
};

pub struct TrayState {
    pub start_pause: MenuItem<tauri::Wry>,
    pub rpc_toggle: MenuItem<tauri::Wry>,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TrayAction {
    pub action: String,
}

pub fn create(app: &AppHandle) -> tauri::Result<()> {
    let show = MenuItem::with_id(app, "show", "Show Focus", true, None::<&str>)?;
    let start_pause = MenuItem::with_id(app, "start-pause", "Start", true, None::<&str>)?;
    let skip = MenuItem::with_id(app, "skip", "Skip", true, None::<&str>)?;
    let rpc_toggle = MenuItem::with_id(app, "toggle-rpc", "Turn RPC Off", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;

    let menu = Menu::with_items(app, &[&show, &start_pause, &skip, &rpc_toggle, &quit])?;

    app.manage(TrayState {
        start_pause: start_pause.clone(),
        rpc_toggle: rpc_toggle.clone(),
    });

    let mut builder = TrayIconBuilder::with_id("main")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .tooltip("Focus")
        .on_menu_event(|app, event| match event.id.as_ref() {
            "show" => show_window(app),
            "start-pause" => emit_action(app, "start-pause"),
            "skip" => emit_action(app, "skip"),
            "toggle-rpc" => emit_action(app, "toggle-rpc"),
            "quit" => {
                if let Some(rpc) = app.try_state::<crate::rpc::RpcHandle>() {
                    rpc.send_quit();
                }
                std::thread::sleep(std::time::Duration::from_millis(150));
                app.exit(0);
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                show_window(tray.app_handle());
            }
        });

    if let Some(icon) = app.default_window_icon().cloned() {
        builder = builder.icon(icon);
    }

    builder.build(app)?;

    Ok(())
}

fn emit_action(app: &AppHandle, action: &str) {
    let _ = app.emit(
        "tray-action",
        TrayAction {
            action: action.to_string(),
        },
    );
}

pub fn show_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

#[tauri::command]
pub fn update_tray(app: AppHandle, running: bool, rpc_enabled: bool, tooltip: String) {
    if let Some(state) = app.try_state::<TrayState>() {
        let _ = state
            .start_pause
            .set_text(if running { "Pause" } else { "Start" });
        let _ = state.rpc_toggle.set_text(if rpc_enabled {
            "Turn RPC Off"
        } else {
            "Turn RPC On"
        });
    }
    if let Some(tray) = app.tray_by_id("main") {
        let _ = tray.set_tooltip(Some(tooltip));
    }
}
