mod rpc;
mod store;
mod tray;

use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_autostart::Builder::new().build())
        .setup(|app| {
            let handle = app.handle().clone();
            tray::create(&handle)?;
            let rpc = rpc::RpcHandle::start(handle);
            app.manage(rpc);
            Ok(())
        })
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                let _ = window.hide();
                api.prevent_close();
            }
        })
        .invoke_handler(tauri::generate_handler![
            store::load_store,
            store::save_store,
            rpc::connect_rpc,
            rpc::set_activity,
            rpc::clear_activity,
            rpc::disconnect_rpc,
            rpc::rpc_connected,
            tray::update_tray,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
