import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { mergePersisted } from "../defaults";
import type { PersistedState } from "../types";

const APP_ID = "com.focus.rpc";
const FILE_NAME = "settings.json";

export function resolveStorePath(
  customPath?: string,
  platform: NodeJS.Platform = process.platform,
  env: NodeJS.ProcessEnv = process.env,
  home: string = os.homedir(),
): string {
  if (customPath && customPath.trim()) {
    return path.resolve(customPath.trim());
  }
  if (env.FOCUS_CONFIG_PATH && env.FOCUS_CONFIG_PATH.trim()) {
    return path.resolve(env.FOCUS_CONFIG_PATH.trim());
  }
  if (platform === "darwin") {
    return path.join(home, "Library", "Application Support", APP_ID, FILE_NAME);
  }
  if (platform === "win32") {
    const appData = env.APPDATA || path.join(home, "AppData", "Roaming");
    return path.join(appData, APP_ID, FILE_NAME);
  }
  const xdgData = env.XDG_DATA_HOME || path.join(home, ".local", "share");
  return path.join(xdgData, APP_ID, FILE_NAME);
}

export function loadCliPersisted(storePath: string): PersistedState {
  try {
    if (!fs.existsSync(storePath)) {
      return mergePersisted({});
    }
    const raw = fs.readFileSync(storePath, "utf8");
    return mergePersisted(JSON.parse(raw));
  } catch {
    return mergePersisted({});
  }
}

export function saveCliPersisted(storePath: string, data: PersistedState): void {
  const dir = path.dirname(storePath);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(storePath, `${JSON.stringify(data, null, 2)}\n`, "utf8");
}
