use crate::rpc::RpcHandle;
use serde::Serialize;
use std::collections::BTreeSet;
use std::path::{Path, PathBuf};
use std::process::Command;
use tauri::{AppHandle, Manager, State};
use tauri_plugin_autostart::ManagerExt;

const APP_ID: &str = "com.focus.rpc";
const SETTINGS_FILE: &str = "settings.json";

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UninstallInfo {
    pub platform: String,
    pub app_install_kind: String,
    pub app_path: Option<String>,
    pub can_remove_app: bool,
    pub data_dir: String,
    pub settings_path: String,
    pub settings_exists: bool,
    pub cli_paths: Vec<String>,
    pub autostart_enabled: bool,
    pub package_manager_hint: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UninstallResult {
    pub exited: bool,
    pub removed_cli_paths: Vec<String>,
    pub failed_cli_paths: Vec<String>,
    pub removed_data: bool,
    pub message: String,
}

#[derive(Debug, Clone)]
struct AppInstallTarget {
    kind: String,
    app_path: Option<PathBuf>,
    can_remove: bool,
    uninstall_command: Option<String>,
    package_manager_hint: Option<String>,
}

fn is_dev_target_path(path: &Path) -> bool {
    let normalized = path.to_string_lossy().replace('\\', "/");
    normalized.contains("/src-tauri/target/")
        || normalized.contains("/target/debug/")
        || normalized.contains("/target/release/")
}

fn is_dev_repo_dir(dir: &Path) -> bool {
    dir.join("package.json").is_file() && dir.join("src/cli/index.ts").is_file()
}

fn is_inside_dev_repo(path: &Path) -> bool {
    let mut cur = path.parent();
    while let Some(dir) = cur {
        if is_dev_repo_dir(dir) {
            return true;
        }
        cur = dir.parent();
    }
    false
}

fn is_symlink(path: &Path) -> bool {
    std::fs::symlink_metadata(path)
        .map(|m| m.file_type().is_symlink())
        .unwrap_or(false)
}

pub fn detect_cli_paths() -> Vec<String> {
    let mut candidates = BTreeSet::new();
    let names: &[&str] = if cfg!(target_os = "windows") {
        &["focus-cli.exe", "focus-cli.cmd", "focus-cli.ps1"]
    } else {
        &["focus-cli"]
    };

    let mut search_dirs: Vec<PathBuf> = Vec::new();
    if let Some(path_var) = std::env::var_os("PATH") {
        search_dirs.extend(std::env::split_paths(&path_var));
    }

    if let Some(home) = home_dir() {
        if cfg!(target_os = "windows") {
            search_dirs.push(home.join(".local").join("bin"));
            if let Some(local) = std::env::var_os("LOCALAPPDATA") {
                let local_path = PathBuf::from(local);
                search_dirs.push(local_path.join("Programs").join("focus-cli"));
                search_dirs.push(local_path.join("focus-cli"));
            }
            if let Some(appdata) = std::env::var_os("APPDATA") {
                search_dirs.push(PathBuf::from(appdata).join("npm"));
            }
        } else {
            search_dirs.push(home.join(".local").join("bin"));
            search_dirs.push(home.join("bin"));
            search_dirs.push(home.join(".npm-global").join("bin"));
            search_dirs.push(home.join(".bun").join("bin"));
            search_dirs.push(PathBuf::from("/usr/local/bin"));
            search_dirs.push(PathBuf::from("/opt/homebrew/bin"));
        }
    }

    for dir in search_dirs {
        for name in names {
            let candidate = dir.join(name);
            let exists = std::fs::symlink_metadata(&candidate).is_ok();
            if !exists {
                continue;
            }
            if !is_symlink(&candidate) && is_inside_dev_repo(&candidate) {
                continue;
            }
            candidates.insert(candidate.to_string_lossy().into_owned());
        }
    }

    candidates.into_iter().collect()
}

fn home_dir() -> Option<PathBuf> {
    #[cfg(target_os = "windows")]
    {
        std::env::var_os("USERPROFILE").map(PathBuf::from)
    }
    #[cfg(not(target_os = "windows"))]
    {
        std::env::var_os("HOME").map(PathBuf::from)
    }
}

#[cfg(target_os = "macos")]
fn detect_app_install() -> AppInstallTarget {
    if let Ok(exe) = std::env::current_exe() {
        if !is_dev_target_path(&exe) {
            let mut cur = exe.parent();
            while let Some(dir) = cur {
                if dir.extension().and_then(|e| e.to_str()) == Some("app") {
                    return AppInstallTarget {
                        kind: "macos-app".into(),
                        app_path: Some(dir.to_path_buf()),
                        can_remove: true,
                        uninstall_command: None,
                        package_manager_hint: None,
                    };
                }
                cur = dir.parent();
            }
        }
    }
    AppInstallTarget {
        kind: "dev".into(),
        app_path: None,
        can_remove: false,
        uninstall_command: None,
        package_manager_hint: None,
    }
}

#[cfg(target_os = "windows")]
fn find_windows_uninstall_entry() -> Option<(String, Option<PathBuf>)> {
    let roots = [
        r"HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall",
        r"HKLM\Software\Microsoft\Windows\CurrentVersion\Uninstall",
        r"HKLM\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall",
    ];
    for root in roots {
        let Ok(output) = Command::new("reg")
            .args(["query", root, "/s", "/f", "Focus", "/d"])
            .output()
        else {
            continue;
        };
        if !output.status.success() {
            continue;
        }
        let stdout = String::from_utf8_lossy(&output.stdout);
        let mut current_key: Option<String> = None;
        for line in stdout.lines() {
            let trimmed = line.trim();
            if trimmed.starts_with("HKEY_") {
                current_key = Some(trimmed.to_string());
                continue;
            }
            if trimmed.starts_with("DisplayName") && trimmed.ends_with("Focus") {
                if let Some(key) = &current_key {
                    let Ok(key_out) = Command::new("reg").args(["query", key]).output() else {
                        continue;
                    };
                    let key_text = String::from_utf8_lossy(&key_out.stdout);
                    let mut uninstall = None;
                    let mut location = None;
                    for kline in key_text.lines() {
                        let kt = kline.trim();
                        if kt.starts_with("UninstallString") {
                            if let Some(val) = kt.split("REG_SZ").nth(1).or_else(|| kt.split("REG_EXPAND_SZ").nth(1)) {
                                uninstall = Some(val.trim().to_string());
                            }
                        } else if kt.starts_with("InstallLocation") {
                            if let Some(val) = kt.split("REG_SZ").nth(1) {
                                let trimmed_loc = val.trim();
                                if !trimmed_loc.is_empty() {
                                    location = Some(PathBuf::from(trimmed_loc));
                                }
                            }
                        }
                    }
                    if let Some(cmd) = uninstall {
                        return Some((cmd, location));
                    }
                }
            }
        }
    }
    None
}

#[cfg(target_os = "windows")]
fn detect_app_install() -> AppInstallTarget {
    if let Ok(exe) = std::env::current_exe() {
        if is_dev_target_path(&exe) {
            return AppInstallTarget {
                kind: "dev".into(),
                app_path: None,
                can_remove: false,
                uninstall_command: None,
                package_manager_hint: None,
            };
        }
        if let Some((cmd, loc)) = find_windows_uninstall_entry() {
            return AppInstallTarget {
                kind: "windows-installer".into(),
                app_path: Some(loc.unwrap_or(exe)),
                can_remove: true,
                uninstall_command: Some(cmd),
                package_manager_hint: None,
            };
        }
        return AppInstallTarget {
            kind: "windows-portable".into(),
            app_path: Some(exe),
            can_remove: true,
            uninstall_command: None,
            package_manager_hint: None,
        };
    }
    AppInstallTarget {
        kind: "unknown".into(),
        app_path: None,
        can_remove: false,
        uninstall_command: None,
        package_manager_hint: None,
    }
}

#[cfg(target_os = "linux")]
fn detect_app_install() -> AppInstallTarget {
    if let Some(appimage) = std::env::var_os("APPIMAGE") {
        let p = PathBuf::from(appimage);
        if p.exists() {
            return AppInstallTarget {
                kind: "linux-appimage".into(),
                app_path: Some(p),
                can_remove: true,
                uninstall_command: None,
                package_manager_hint: None,
            };
        }
    }
    if let Ok(exe) = std::env::current_exe() {
        if is_dev_target_path(&exe) {
            return AppInstallTarget {
                kind: "dev".into(),
                app_path: None,
                can_remove: false,
                uninstall_command: None,
                package_manager_hint: None,
            };
        }
        let deb_ok = Command::new("dpkg-query")
            .args(["-W", "-f=${Status}", "focus"])
            .output()
            .map(|o| o.status.success())
            .unwrap_or(false);
        if deb_ok {
            return AppInstallTarget {
                kind: "linux-package".into(),
                app_path: Some(exe),
                can_remove: true,
                uninstall_command: Some("apt-get remove -y focus".into()),
                package_manager_hint: Some("sudo apt remove focus".into()),
            };
        }
        let rpm_ok = Command::new("rpm")
            .args(["-q", "focus"])
            .output()
            .map(|o| o.status.success())
            .unwrap_or(false);
        if rpm_ok {
            return AppInstallTarget {
                kind: "linux-package".into(),
                app_path: Some(exe),
                can_remove: true,
                uninstall_command: Some("dnf remove -y focus || rpm -e focus".into()),
                package_manager_hint: Some("sudo dnf remove focus".into()),
            };
        }
        return AppInstallTarget {
            kind: "linux-binary".into(),
            app_path: Some(exe),
            can_remove: true,
            uninstall_command: None,
            package_manager_hint: None,
        };
    }
    AppInstallTarget {
        kind: "unknown".into(),
        app_path: None,
        can_remove: false,
        uninstall_command: None,
        package_manager_hint: None,
    }
}

#[cfg(not(target_os = "windows"))]
fn sh_quote(s: &str) -> String {
    format!("'{}'", s.replace('\'', "'\\''"))
}

fn remove_path_if_exists(path: &Path) -> std::io::Result<()> {
    if std::fs::symlink_metadata(path).is_err() {
        return Ok(());
    }
    if is_symlink(path) || path.is_file() {
        std::fs::remove_file(path)
    } else {
        std::fs::remove_dir_all(path)
    }
}

#[cfg(target_os = "macos")]
fn spawn_post_exit_cleanup(
    pid: u32,
    target: &AppInstallTarget,
    extra_remove_paths: &[PathBuf],
) -> Result<(), String> {
    let mut cmds = vec![format!(
        "while kill -0 {pid} 2>/dev/null; do sleep 0.2; done; sleep 0.2"
    )];

    for p in extra_remove_paths {
        let q = sh_quote(&p.to_string_lossy());
        cmds.push(format!("rm -rf {q} 2>/dev/null || true"));
    }

    if target.can_remove {
        if let Some(app_path) = &target.app_path {
            let escaped = app_path
                .to_string_lossy()
                .replace('\\', "\\\\")
                .replace('"', "\\\"");
            let q = sh_quote(&app_path.to_string_lossy());
            cmds.push(format!(
                "osascript -e 'tell application \"Finder\" to delete POSIX file \"{escaped}\"' >/dev/null 2>&1 || rm -rf {q}"
            ));
        }
    }

    let script = cmds.join("; ");
    Command::new("/bin/sh")
        .args(["-c", &script])
        .spawn()
        .map_err(|e| format!("failed to launch cleanup script: {e}"))?;
    Ok(())
}

#[cfg(target_os = "windows")]
fn spawn_post_exit_cleanup(
    _pid: u32,
    target: &AppInstallTarget,
    extra_remove_paths: &[PathBuf],
) -> Result<(), String> {
    let mut cmds = vec!["ping 127.0.0.1 -n 3 >NUL".to_string()];

    for p in extra_remove_paths {
        let s = p.to_string_lossy().replace('"', "");
        cmds.push(format!("rmdir /S /Q \"{s}\" 2>NUL & del /F /Q \"{s}\" 2>NUL"));
    }

    if target.can_remove {
        if let Some(uninstall_cmd) = &target.uninstall_command {
            cmds.push(format!("start \"\" {uninstall_cmd}"));
        } else if let Some(app_path) = &target.app_path {
            let s = app_path.to_string_lossy().replace('"', "");
            cmds.push(format!("del /F /Q \"{s}\" 2>NUL"));
        }
    }

    let script = cmds.join(" & ");
    Command::new("cmd")
        .args(["/C", &script])
        .spawn()
        .map_err(|e| format!("failed to launch cleanup script: {e}"))?;
    Ok(())
}

#[cfg(target_os = "linux")]
fn spawn_post_exit_cleanup(
    pid: u32,
    target: &AppInstallTarget,
    extra_remove_paths: &[PathBuf],
) -> Result<(), String> {
    let mut cmds = vec![format!(
        "while kill -0 {pid} 2>/dev/null; do sleep 0.2; done; sleep 0.2"
    )];

    for p in extra_remove_paths {
        let q = sh_quote(&p.to_string_lossy());
        cmds.push(format!("rm -rf {q} 2>/dev/null || true"));
    }

    if target.can_remove {
        if let Some(pkg_cmd) = &target.uninstall_command {
            cmds.push(format!(
                "if command -v pkexec >/dev/null 2>&1; then pkexec /bin/sh -c {}; fi",
                sh_quote(pkg_cmd)
            ));
        } else if let Some(app_path) = &target.app_path {
            let q = sh_quote(&app_path.to_string_lossy());
            cmds.push(format!("rm -f {q} 2>/dev/null || true"));
        }
    }

    let script = cmds.join("; ");
    Command::new("/bin/sh")
        .args(["-c", &script])
        .spawn()
        .map_err(|e| format!("failed to launch cleanup script: {e}"))?;
    Ok(())
}

#[tauri::command]
pub fn get_uninstall_info(app: AppHandle) -> Result<UninstallInfo, String> {
    let data_dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("app data dir: {e}"))?;
    let settings_path = data_dir.join(SETTINGS_FILE);
    let target = detect_app_install();
    let autostart_enabled = app.autolaunch().is_enabled().unwrap_or(false);

    Ok(UninstallInfo {
        platform: std::env::consts::OS.to_string(),
        app_install_kind: target.kind,
        app_path: target.app_path.map(|p| p.to_string_lossy().into_owned()),
        can_remove_app: target.can_remove,
        data_dir: data_dir.to_string_lossy().into_owned(),
        settings_path: settings_path.to_string_lossy().into_owned(),
        settings_exists: settings_path.exists(),
        cli_paths: detect_cli_paths(),
        autostart_enabled,
        package_manager_hint: target.package_manager_hint,
    })
}

#[tauri::command]
pub fn uninstall_app(
    app: AppHandle,
    rpc: State<RpcHandle>,
    delete_data: bool,
    remove_cli: bool,
) -> Result<UninstallResult, String> {
    rpc.send_quit();
    let _ = app.autolaunch().disable();

    let mut removed_cli_paths = Vec::new();
    let mut failed_cli_paths = Vec::new();
    let mut deferred_paths: Vec<PathBuf> = Vec::new();

    if remove_cli {
        for raw_path in detect_cli_paths() {
            let p = PathBuf::from(&raw_path);
            match remove_path_if_exists(&p) {
                Ok(()) => removed_cli_paths.push(raw_path),
                Err(_) => failed_cli_paths.push(raw_path),
            }
        }
    }

    let mut removed_data = false;
    if delete_data {
        if let Ok(data_dir) = app.path().app_data_dir() {
            if data_dir.exists() {
                if cfg!(target_os = "windows") {
                    let _ = std::fs::remove_file(data_dir.join(SETTINGS_FILE));
                    removed_data = true;
                } else if std::fs::remove_dir_all(&data_dir).is_ok() {
                    removed_data = true;
                }
            } else {
                removed_data = true;
            }
            deferred_paths.push(data_dir);
        }
        if let Ok(local_data_dir) = app.path().app_local_data_dir() {
            deferred_paths.push(local_data_dir);
        }
        if let Ok(cache_dir) = app.path().app_cache_dir() {
            deferred_paths.push(cache_dir);
        }
        if cfg!(target_os = "macos") {
            if let Some(home) = home_dir() {
                deferred_paths.push(home.join("Library/WebKit").join(APP_ID));
                deferred_paths.push(home.join("Library/Caches").join(APP_ID));
                deferred_paths.push(home.join("Library/HTTPStorages").join(APP_ID));
                deferred_paths.push(
                    home.join("Library/Saved Application State")
                        .join(format!("{APP_ID}.savedState")),
                );
                deferred_paths.push(
                    home.join("Library/Preferences")
                        .join(format!("{APP_ID}.plist")),
                );
            }
        }
    }

    let target = detect_app_install();
    if !target.can_remove {
        if !deferred_paths.is_empty() {
            for p in &deferred_paths {
                let _ = remove_path_if_exists(p);
            }
        }
        return Ok(UninstallResult {
            exited: false,
            removed_cli_paths,
            failed_cli_paths,
            removed_data,
            message: "Development build detected — Focus executable was kept, while login item and selected data/CLI targets were cleaned up.".into(),
        });
    }

    spawn_post_exit_cleanup(std::process::id(), &target, &deferred_paths)?;

    let exit_handle = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(std::time::Duration::from_millis(180));
        exit_handle.exit(0);
    });

    Ok(UninstallResult {
        exited: true,
        removed_cli_paths,
        failed_cli_paths,
        removed_data,
        message: "Focus is closing and finishing uninstallation.".into(),
    })
}
