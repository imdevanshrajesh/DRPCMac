import { invoke } from "@tauri-apps/api/core";
import type { PresencePayload } from "../types";

export async function loadStore(): Promise<unknown> {
  return invoke<unknown>("load_store");
}

export async function saveStore(data: unknown): Promise<void> {
  await invoke("save_store", { data });
}

export async function getStorePath(): Promise<string> {
  return invoke<string>("get_store_path");
}

export async function connectRpc(clientId: string): Promise<void> {
  await invoke("connect_rpc", { clientId });
}

export async function setActivity(payload: PresencePayload): Promise<void> {
  await invoke("set_activity", { payload });
}

export async function clearActivity(): Promise<void> {
  await invoke("clear_activity");
}

export async function disconnectRpc(): Promise<void> {
  await invoke("disconnect_rpc");
}

export async function updateTray(running: boolean, rpcEnabled: boolean, tooltip: string): Promise<void> {
  await invoke("update_tray", { running, rpcEnabled, tooltip });
}

export interface UninstallInfo {
  platform: string;
  appInstallKind: string;
  appPath: string | null;
  canRemoveApp: boolean;
  dataDir: string;
  settingsPath: string;
  settingsExists: boolean;
  cliPaths: string[];
  autostartEnabled: boolean;
  packageManagerHint: string | null;
}

export interface UninstallResult {
  exited: boolean;
  removedCliPaths: string[];
  failedCliPaths: string[];
  removedData: boolean;
  message: string;
}

export async function getUninstallInfo(): Promise<UninstallInfo> {
  return invoke<UninstallInfo>("get_uninstall_info");
}

export async function uninstallApp(
  deleteData: boolean,
  removeCli: boolean,
): Promise<UninstallResult> {
  return invoke<UninstallResult>("uninstall_app", { deleteData, removeCli });
}
