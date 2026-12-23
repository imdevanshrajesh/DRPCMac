mod rpc;
mod store;
mod tray;
mod uninstall;

use tauri::Manager;

struct TrayAvailable(bool);

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_autostart::Builder::new().build())
        .setup(|app| {
            let handle = app.handle().clone();
            let tray_ok = match tray::create(&handle) {
                Ok(()) => true,
                Err(err) => {
                    eprintln!("tray initialization skipped: {err}");
                    false
                }
            };
            app.manage(TrayAvailable(tray_ok));
            let rpc = rpc::RpcHandle::start(handle);
            app.manage(rpc);
            Ok(())
        })
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                let has_tray = window
                    .app_handle()
                    .try_state::<TrayAvailable>()
                    .map(|s| s.0)
                    .unwrap_or(false);
                if cfg!(target_os = "macos") || has_tray {
                    let _ = window.hide();
                    api.prevent_close();
                } else if let Some(rpc) = window.app_handle().try_state::<rpc::RpcHandle>() {
                    rpc.send_quit();
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            store::get_store_path,
            store::load_store,
            store::save_store,
            rpc::connect_rpc,
            rpc::set_activity,
            rpc::clear_activity,
            rpc::disconnect_rpc,
            rpc::rpc_connected,
            tray::update_tray,
            uninstall::get_uninstall_info,
            uninstall::uninstall_app,
        ])
        .build(tauri::generate_context!())
        .expect("error while building tauri application");

    app.run(|app_handle, event| {
        #[cfg(target_os = "macos")]
        if let tauri::RunEvent::Reopen {
            has_visible_windows: false,
            ..
        } = event
        {
            tray::show_window(app_handle);
        }
        #[cfg(not(target_os = "macos"))]
        let _ = (app_handle, event);
    });
}
