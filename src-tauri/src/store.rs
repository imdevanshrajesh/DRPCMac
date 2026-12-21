use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};

const FILE_NAME: &str = "settings.json";

fn store_path(app: &AppHandle) -> Result<std::path::PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("app data dir: {e}"))?;
    std::fs::create_dir_all(&dir).map_err(|e| format!("create data dir: {e}"))?;
    Ok(dir.join(FILE_NAME))
}

#[tauri::command]
pub fn get_store_path(app: AppHandle) -> Result<String, String> {
    let path = store_path(&app)?;
    Ok(path.to_string_lossy().into_owned())
}

#[tauri::command]
pub fn load_store(app: AppHandle) -> Result<serde_json::Value, String> {
    let path = store_path(&app)?;
    if !path.exists() {
        return Ok(serde_json::json!({}));
    }
    let raw = std::fs::read_to_string(&path).map_err(|e| format!("read store: {e}"))?;
    serde_json::from_str(&raw).map_err(|e| format!("parse store: {e}"))
}

#[tauri::command]
pub fn save_store(app: AppHandle, data: serde_json::Value) -> Result<(), String> {
    let path = store_path(&app)?;
    let raw = serde_json::to_string_pretty(&data).map_err(|e| format!("serialize store: {e}"))?;
    std::fs::write(&path, raw).map_err(|e| format!("write store: {e}"))
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ActivityButton {
    pub label: String,
    pub url: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ActivityPayload {
    pub details: String,
    pub state: String,
    pub activity_type: String,
    #[serde(default)]
    pub large_image: Option<String>,
    #[serde(default)]
    pub large_text: Option<String>,
    #[serde(default)]
    pub small_image: Option<String>,
    #[serde(default)]
    pub small_text: Option<String>,
    #[serde(default)]
    pub start: Option<i64>,
    #[serde(default)]
    pub end: Option<i64>,
    #[serde(default)]
    pub buttons: Vec<ActivityButton>,
}
