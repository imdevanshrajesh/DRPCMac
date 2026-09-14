use crate::store::ActivityPayload;
use discord_rich_presence::{
    activity::{Activity, ActivityType, Assets, Button, Timestamps},
    DiscordIpc, DiscordIpcClient,
};
use serde::Serialize;
use std::sync::mpsc::{self, Receiver, Sender};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::{AppHandle, Emitter, State};

#[derive(Debug, Clone, Serialize)]
pub struct RpcStatus {
    pub connected: bool,
}

pub enum RpcCommand {
    Connect(String),
    SetActivity(ActivityPayload),
    Clear,
    Disconnect,
    Shutdown,
}

#[derive(Clone)]
pub struct RpcHandle {
    tx: Sender<RpcCommand>,
    connected: Arc<Mutex<bool>>,
}

impl RpcHandle {
    pub fn start(app: AppHandle) -> Self {
        let (tx, rx) = mpsc::channel();
        let connected = Arc::new(Mutex::new(false));
        let connected_worker = Arc::clone(&connected);
        std::thread::Builder::new()
            .name("discord-rpc".into())
            .spawn(move || worker(app, rx, connected_worker))
            .expect("spawn discord rpc thread");
        Self { tx, connected }
    }

    fn send(&self, cmd: RpcCommand) {
        let _ = self.tx.send(cmd);
    }

    pub fn send_quit(&self) {
        self.send(RpcCommand::Clear);
        self.send(RpcCommand::Disconnect);
        self.send(RpcCommand::Shutdown);
    }

    pub fn is_connected(&self) -> bool {
        *self.connected.lock().unwrap_or_else(|e| e.into_inner())
    }
}

fn set_connected(flag: &Arc<Mutex<bool>>, app: &AppHandle, connected: bool) {
    if let Ok(mut guard) = flag.lock() {
        *guard = connected;
    }
    let _ = app.emit("rpc-status", RpcStatus { connected });
}

fn worker(app: AppHandle, rx: Receiver<RpcCommand>, connected: Arc<Mutex<bool>>) {
    let mut client: Option<DiscordIpcClient> = None;
    let mut client_id = String::new();
    let mut last_activity: Option<ActivityPayload> = None;
    let mut want_connect = false;

    loop {
        let cmd = rx.recv_timeout(Duration::from_secs(5));
        match cmd {
            Ok(RpcCommand::Shutdown) => {
                if let Some(mut c) = client.take() {
                    let _ = c.clear_activity();
                    let _ = c.close();
                }
                set_connected(&connected, &app, false);
                break;
            }
            Ok(RpcCommand::Connect(id)) => {
                client_id = id;
                want_connect = !client_id.is_empty();
                if let Some(mut c) = client.take() {
                    let _ = c.clear_activity();
                    let _ = c.close();
                }
                set_connected(&connected, &app, false);
                if want_connect {
                    try_connect(
                        &mut client,
                        &client_id,
                        &mut last_activity,
                        &connected,
                        &app,
                    );
                }
            }
            Ok(RpcCommand::SetActivity(payload)) => {
                last_activity = Some(payload.clone());
                if client.is_none() && want_connect {
                    try_connect(
                        &mut client,
                        &client_id,
                        &mut last_activity,
                        &connected,
                        &app,
                    );
                }
                if let Some(c) = client.as_mut() {
                    if apply_activity(c, &payload).is_err() {
                        let _ = c.close();
                        client = None;
                        set_connected(&connected, &app, false);
                    }
                }
            }
            Ok(RpcCommand::Clear) => {
                last_activity = None;
                if let Some(c) = client.as_mut() {
                    if c.clear_activity().is_err() {
                        let _ = c.close();
                        client = None;
                        set_connected(&connected, &app, false);
                    }
                }
            }
            Ok(RpcCommand::Disconnect) => {
                want_connect = false;
                last_activity = None;
                if let Some(mut c) = client.take() {
                    let _ = c.clear_activity();
                    let _ = c.close();
                }
                set_connected(&connected, &app, false);
            }
            Err(mpsc::RecvTimeoutError::Timeout) => {
                if want_connect && client.is_none() {
                    try_connect(
                        &mut client,
                        &client_id,
                        &mut last_activity,
                        &connected,
                        &app,
                    );
                }
            }
            Err(mpsc::RecvTimeoutError::Disconnected) => break,
        }
    }
}

fn try_connect(
    client: &mut Option<DiscordIpcClient>,
    client_id: &str,
    last_activity: &mut Option<ActivityPayload>,
    connected: &Arc<Mutex<bool>>,
    app: &AppHandle,
) {
    if client_id.is_empty() {
        return;
    }
    match DiscordIpcClient::new(client_id) {
        Ok(mut next) => match next.connect() {
            Ok(()) => {
                let mut ok = true;
                if let Some(payload) = last_activity.as_ref() {
                    if apply_activity(&mut next, payload).is_err() {
                        ok = false;
                    }
                }
                if ok {
                    *client = Some(next);
                    set_connected(connected, app, true);
                } else {
                    let _ = next.close();
                    set_connected(connected, app, false);
                }
            }
            Err(_) => set_connected(connected, app, false),
        },
        Err(_) => set_connected(connected, app, false),
    }
}

fn apply_activity(client: &mut DiscordIpcClient, payload: &ActivityPayload) -> Result<(), ()> {
    let mut activity = Activity::new()
        .details(payload.details.as_str())
        .state(payload.state.as_str())
        .activity_type(match payload.activity_type.as_str() {
            "watching" => ActivityType::Watching,
            "listening" => ActivityType::Listening,
            "competing" => ActivityType::Competing,
            _ => ActivityType::Playing,
        });

    if payload.start.is_some() || payload.end.is_some() {
        let mut timestamps = Timestamps::new();
        if let Some(start) = payload.start {
            timestamps = timestamps.start(start);
        }
        if let Some(end) = payload.end {
            timestamps = timestamps.end(end);
        }
        activity = activity.timestamps(timestamps);
    }

    let large = payload.large_image.as_deref().filter(|s| !s.is_empty());
    let small = payload.small_image.as_deref().filter(|s| !s.is_empty());
    if large.is_some() || small.is_some() {
        let mut assets = Assets::new();
        if let Some(image) = large {
            assets = assets.large_image(image);
            if let Some(text) = payload.large_text.as_deref().filter(|s| !s.is_empty()) {
                assets = assets.large_text(text);
            }
        }
        if let Some(image) = small {
            assets = assets.small_image(image);
            if let Some(text) = payload.small_text.as_deref().filter(|s| !s.is_empty()) {
                assets = assets.small_text(text);
            }
        }
        activity = activity.assets(assets);
    }

    let buttons: Vec<Button> = payload
        .buttons
        .iter()
        .filter(|b| !b.label.is_empty() && is_http_url(&b.url))
        .take(2)
        .map(|b| Button::new(b.label.as_str(), b.url.as_str()))
        .collect();
    if !buttons.is_empty() {
        activity = activity.buttons(buttons);
    }

    client.set_activity(activity).map_err(|_| ())
}

fn is_http_url(url: &str) -> bool {
    let lower = url.to_ascii_lowercase();
    (lower.starts_with("https://") || lower.starts_with("http://")) && url.len() <= 512
}

#[tauri::command]
pub fn connect_rpc(handle: State<RpcHandle>, client_id: String) -> Result<(), String> {
    handle.send(RpcCommand::Connect(client_id.trim().to_string()));
    Ok(())
}

#[tauri::command]
pub fn set_activity(handle: State<RpcHandle>, payload: ActivityPayload) -> Result<(), String> {
    handle.send(RpcCommand::SetActivity(payload));
    Ok(())
}

#[tauri::command]
pub fn clear_activity(handle: State<RpcHandle>) -> Result<(), String> {
    handle.send(RpcCommand::Clear);
    Ok(())
}

#[tauri::command]
pub fn disconnect_rpc(handle: State<RpcHandle>) -> Result<(), String> {
    handle.send(RpcCommand::Disconnect);
    Ok(())
}

#[tauri::command]
pub fn rpc_connected(handle: State<RpcHandle>) -> bool {
    handle.is_connected()
}
