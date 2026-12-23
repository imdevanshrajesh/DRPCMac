import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";

const APP_ID = "com.focus.rpc";
const RUNTIME_BASENAMES = new Set(["node", "node.exe", "nodejs", "bun", "bun.exe"]);

export interface UninstallFlags {
  yes: boolean;
  all: boolean;
  deleteData?: boolean;
  removeApp?: boolean;
  help: boolean;
}

export interface DesktopAppTarget {
  kind: "macos-app" | "windows-installer" | "windows-portable" | "linux-appimage" | "linux-package";
  label: string;
  path: string;
  uninstallCommand?: string;
}

export interface UninstallTargets {
  platform: NodeJS.Platform;
  storePath: string;
  storeExists: boolean;
  dataDir: string | null;
  extraDataPaths: string[];
  cliPaths: string[];
  selfExeDeferred: string | null;
  runningFromSource: boolean;
  appTargets: DesktopAppTarget[];
}

export interface UninstallOptions {
  deleteData: boolean;
  removeCli: boolean;
  removeApp: boolean;
}

export interface UninstallExecutionResult {
  removedCliPaths: string[];
  scheduledCliPaths: string[];
  failedCliPaths: Array<{ path: string; reason: string }>;
  removedDataPaths: string[];
  failedDataPaths: Array<{ path: string; reason: string }>;
  removedAppTargets: string[];
  failedAppTargets: Array<{ label: string; reason: string }>;
}

export interface DiscoveryEnv {
  storePath: string;
  platform?: NodeJS.Platform;
  env?: NodeJS.ProcessEnv;
  home?: string;
  execPath?: string;
  argv1?: string;
  pathExists?: (p: string) => boolean;
  isSymlink?: (p: string) => boolean;
  isDir?: (p: string) => boolean;
  findDesktopApps?: () => DesktopAppTarget[];
}

export function parseUninstallFlags(args: string[]): UninstallFlags {
  const flags: UninstallFlags = {
    yes: false,
    all: false,
    help: false,
  };
  for (const arg of args) {
    if (arg === "-y" || arg === "--yes") flags.yes = true;
    else if (arg === "--all") {
      flags.all = true;
      flags.deleteData = true;
      flags.removeApp = true;
    } else if (arg === "--delete-data" || arg === "--purge") {
      flags.deleteData = true;
    } else if (arg === "--keep-data") {
      flags.deleteData = false;
    } else if (arg === "--with-app") {
      flags.removeApp = true;
    } else if (arg === "-h" || arg === "--help") {
      flags.help = true;
    }
  }
  return flags;
}

export function printUninstallHelp(): void {
  console.log(`Usage: focus-cli uninstall [options]

Remove focus-cli, and optionally delete shared local profiles/settings or the Focus Desktop App.

Options:
  -y, --yes          Skip confirmation prompts
      --delete-data  Delete local settings.json and app cache (shared with Desktop App)
      --keep-data    Keep local settings.json and profiles (default unless --all)
      --with-app     Also remove the Focus Desktop App if installed
      --all          Remove focus-cli, shared local data, and Focus Desktop App
  -h, --help         Show this help message
`);
}

function defaultExists(p: string): boolean {
  try {
    fs.lstatSync(p);
    return true;
  } catch {
    return false;
  }
}

function defaultIsSymlink(p: string): boolean {
  try {
    return fs.lstatSync(p).isSymbolicLink();
  } catch {
    return false;
  }
}

function defaultIsDir(p: string): boolean {
  try {
    return fs.statSync(p).isDirectory();
  } catch {
    return false;
  }
}

export function isInsideDevRepo(
  targetPath: string,
  exists: (p: string) => boolean = defaultExists,
): boolean {
  let cur = path.dirname(path.resolve(targetPath));
  while (true) {
    if (
      exists(path.join(cur, "package.json")) &&
      exists(path.join(cur, "src", "cli", "index.ts"))
    ) {
      return true;
    }
    const parent = path.dirname(cur);
    if (parent === cur) return false;
    cur = parent;
  }
}

function isRuntimeExecutable(execPath: string): boolean {
  const base = path.basename(execPath).toLowerCase();
  return RUNTIME_BASENAMES.has(base);
}

function candidateCliDirs(
  platform: NodeJS.Platform,
  env: NodeJS.ProcessEnv,
  home: string,
): string[] {
  const dirs: string[] = [];
  const pathEnv = env.PATH || "";
  const delimiter = platform === "win32" ? ";" : ":";
  for (const part of pathEnv.split(delimiter)) {
    if (part.trim()) dirs.push(part.trim());
  }

  if (platform === "win32") {
    dirs.push(path.join(home, ".local", "bin"));
    if (env.LOCALAPPDATA) {
      dirs.push(path.join(env.LOCALAPPDATA, "Programs", "focus-cli"));
      dirs.push(path.join(env.LOCALAPPDATA, "focus-cli"));
    }
    if (env.APPDATA) {
      dirs.push(path.join(env.APPDATA, "npm"));
    }
  } else {
    dirs.push(
      path.join(home, ".local", "bin"),
      path.join(home, "bin"),
      path.join(home, ".npm-global", "bin"),
      path.join(home, ".bun", "bin"),
      "/usr/local/bin",
      "/opt/homebrew/bin",
    );
  }
  return dirs;
}

function detectDesktopAppsOnSystem(
  platform: NodeJS.Platform,
  env: NodeJS.ProcessEnv,
  home: string,
  exists: (p: string) => boolean,
  isDir: (p: string) => boolean,
): DesktopAppTarget[] {
  const found: DesktopAppTarget[] = [];

  if (platform === "darwin") {
    for (const candidate of [
      "/Applications/Focus.app",
      path.join(home, "Applications", "Focus.app"),
    ]) {
      if (isDir(candidate)) {
        found.push({
          kind: "macos-app",
          label: `Focus.app (${candidate})`,
          path: candidate,
        });
      }
    }
    return found;
  }

  if (platform === "win32") {
    const roots = [
      "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall",
      "HKLM\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall",
      "HKLM\\Software\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall",
    ];
    let foundInstaller = false;
    for (const root of roots) {
      try {
        const res = spawnSync("reg", ["query", root, "/s", "/f", "Focus", "/d"], {
          encoding: "utf8",
        });
        if (res.status !== 0 || !res.stdout) continue;
        let currentKey = "";
        for (const line of res.stdout.split(/\r?\n/)) {
          const trimmed = line.trim();
          if (trimmed.startsWith("HKEY_")) {
            currentKey = trimmed;
          } else if (trimmed.startsWith("DisplayName") && trimmed.endsWith("Focus") && currentKey) {
            const keyRes = spawnSync("reg", ["query", currentKey], { encoding: "utf8" });
            if (keyRes.status === 0 && keyRes.stdout) {
              const uninstallLine = keyRes.stdout
                .split(/\r?\n/)
                .find((l) => l.trim().startsWith("UninstallString"));
              const cmd = uninstallLine?.split(/REG_(?:EXPAND_)?SZ/).slice(1).join("").trim();
              if (cmd) {
                found.push({
                  kind: "windows-installer",
                  label: "Focus Desktop App (Windows Installer)",
                  path: cmd,
                  uninstallCommand: cmd,
                });
                foundInstaller = true;
                break;
              }
            }
          }
        }
      } catch {
        // Ignore registry query failures.
      }
      if (foundInstaller) break;
    }

    if (!foundInstaller) {
      const localPrograms = env.LOCALAPPDATA
        ? path.join(env.LOCALAPPDATA, "Programs", "Focus", "Focus.exe")
        : "";
      if (localPrograms && exists(localPrograms)) {
        found.push({
          kind: "windows-portable",
          label: `Focus.exe (${localPrograms})`,
          path: localPrograms,
        });
      }
    }
    return found;
  }

  // Linux
  try {
    const deb = spawnSync("dpkg-query", ["-W", "-f=${Status}", "focus"], { encoding: "utf8" });
    if (deb.status === 0) {
      found.push({
        kind: "linux-package",
        label: "focus (.deb package)",
        path: "/usr/bin/focus",
        uninstallCommand: "sudo apt-get remove -y focus",
      });
    }
  } catch {
    // Ignore missing dpkg-query.
  }

  try {
    const rpm = spawnSync("rpm", ["-q", "focus"], { encoding: "utf8" });
    if (rpm.status === 0) {
      found.push({
        kind: "linux-package",
        label: "focus (.rpm package)",
        path: "/usr/bin/focus",
        uninstallCommand: "sudo dnf remove -y focus || sudo rpm -e focus",
      });
    }
  } catch {
    // Ignore missing rpm.
  }

  for (const dir of [
    path.join(home, ".local", "bin"),
    path.join(home, "Applications"),
    path.join(home, "bin"),
  ]) {
    try {
      if (!isDir(dir)) continue;
      for (const entry of fs.readdirSync(dir)) {
        if (/^Focus.*\.AppImage$/i.test(entry)) {
          const full = path.join(dir, entry);
          found.push({
            kind: "linux-appimage",
            label: `AppImage (${full})`,
            path: full,
          });
        }
      }
    } catch {
      // Ignore unreadable dir.
    }
  }

  return found;
}

export function discoverUninstallTargets(opts: DiscoveryEnv): UninstallTargets {
  const platform = opts.platform ?? process.platform;
  const env = opts.env ?? process.env;
  const home = opts.home ?? os.homedir();
  const execPath = opts.execPath ?? process.execPath;
  const argv1 = opts.argv1 ?? process.argv[1] ?? "";
  const exists = opts.pathExists ?? defaultExists;
  const symlink = opts.isSymlink ?? defaultIsSymlink;
  const dirCheck = opts.isDir ?? defaultIsDir;

  const cliSet = new Set<string>();
  const names =
    platform === "win32"
      ? ["focus-cli.exe", "focus-cli.cmd", "focus-cli.ps1"]
      : ["focus-cli"];

  let selfExeDeferred: string | null = null;
  if (execPath && !isRuntimeExecutable(execPath) && exists(execPath)) {
    const resolvedSelf = path.resolve(execPath);
    if (symlink(resolvedSelf) || !isInsideDevRepo(resolvedSelf, exists)) {
      cliSet.add(resolvedSelf);
      if (platform === "win32") {
        selfExeDeferred = resolvedSelf;
      }
    }
  }

  for (const dir of candidateCliDirs(platform, env, home)) {
    for (const name of names) {
      const candidate = path.join(dir, name);
      if (!exists(candidate)) continue;
      const resolved = path.resolve(candidate);
      if (!symlink(resolved) && isInsideDevRepo(resolved, exists)) continue;
      cliSet.add(resolved);
    }
  }

  const runningFromSource = Boolean(
    isRuntimeExecutable(execPath) && argv1 && isInsideDevRepo(argv1, exists),
  );

  const resolvedStore = path.resolve(opts.storePath);
  const storeParent = path.dirname(resolvedStore);
  const dataDir = path.basename(storeParent) === APP_ID ? storeParent : null;

  const extraDataPaths: string[] = [];
  if (dataDir) {
    if (platform === "darwin") {
      extraDataPaths.push(
        path.join(home, "Library", "Caches", APP_ID),
        path.join(home, "Library", "WebKit", APP_ID),
        path.join(home, "Library", "HTTPStorages", APP_ID),
        path.join(home, "Library", "Saved Application State", `${APP_ID}.savedState`),
        path.join(home, "Library", "Preferences", `${APP_ID}.plist`),
        path.join(home, "Library", "LaunchAgents", `${APP_ID}.plist`),
        path.join(home, "Library", "LaunchAgents", "Focus.plist"),
      );
    } else if (platform === "win32") {
      if (env.LOCALAPPDATA) {
        extraDataPaths.push(path.join(env.LOCALAPPDATA, APP_ID));
      }
    } else {
      const xdgCache = env.XDG_CACHE_HOME || path.join(home, ".cache");
      const xdgConfig = env.XDG_CONFIG_HOME || path.join(home, ".config");
      extraDataPaths.push(
        path.join(xdgCache, APP_ID),
        path.join(xdgConfig, "autostart", "Focus.desktop"),
        path.join(xdgConfig, "autostart", `${APP_ID}.desktop`),
      );
    }
  }

  const appTargets = opts.findDesktopApps
    ? opts.findDesktopApps()
    : detectDesktopAppsOnSystem(platform, env, home, exists, dirCheck);

  return {
    platform,
    storePath: resolvedStore,
    storeExists: exists(resolvedStore),
    dataDir,
    extraDataPaths: extraDataPaths.filter((p) => exists(p)),
    cliPaths: Array.from(cliSet),
    selfExeDeferred,
    runningFromSource,
    appTargets,
  };
}

function removeEntry(target: string): void {
  const stat = fs.lstatSync(target);
  if (stat.isSymbolicLink() || stat.isFile()) {
    fs.unlinkSync(target);
  } else {
    fs.rmSync(target, { recursive: true, force: true });
  }
}

export function executeCliUninstall(
  targets: UninstallTargets,
  options: UninstallOptions,
  hooks?: {
    scheduleWindowsSelfDelete?: (exePath: string) => void;
    removeDesktopApp?: (target: DesktopAppTarget) => { ok: boolean; reason?: string };
  },
): UninstallExecutionResult {
  const result: UninstallExecutionResult = {
    removedCliPaths: [],
    scheduledCliPaths: [],
    failedCliPaths: [],
    removedDataPaths: [],
    failedDataPaths: [],
    removedAppTargets: [],
    failedAppTargets: [],
  };

  if (options.removeCli) {
    for (const cliPath of targets.cliPaths) {
      if (
        targets.platform === "win32" &&
        targets.selfExeDeferred &&
        path.resolve(cliPath).toLowerCase() === targets.selfExeDeferred.toLowerCase()
      ) {
        try {
          if (hooks?.scheduleWindowsSelfDelete) {
            hooks.scheduleWindowsSelfDelete(cliPath);
          } else {
            const quoted = cliPath.replace(/"/g, "");
            const child = spawn(
              "cmd",
              ["/C", `ping 127.0.0.1 -n 2 >NUL & del /F /Q "${quoted}"`],
              { detached: true, stdio: "ignore" },
            );
            child.unref();
          }
          result.scheduledCliPaths.push(cliPath);
        } catch (err) {
          result.failedCliPaths.push({
            path: cliPath,
            reason: err instanceof Error ? err.message : String(err),
          });
        }
        continue;
      }

      try {
        removeEntry(cliPath);
        result.removedCliPaths.push(cliPath);
      } catch (err) {
        result.failedCliPaths.push({
          path: cliPath,
          reason: err instanceof Error ? err.message : String(err),
        });
      }
    }
  }

  if (options.deleteData) {
    const primaryData = targets.dataDir ?? targets.storePath;
    if (defaultExists(primaryData)) {
      try {
        removeEntry(primaryData);
        result.removedDataPaths.push(primaryData);
      } catch (err) {
        result.failedDataPaths.push({
          path: primaryData,
          reason: err instanceof Error ? err.message : String(err),
        });
      }
    }

    for (const extra of targets.extraDataPaths) {
      if (!defaultExists(extra)) continue;
      try {
        removeEntry(extra);
        result.removedDataPaths.push(extra);
      } catch (err) {
        result.failedDataPaths.push({
          path: extra,
          reason: err instanceof Error ? err.message : String(err),
        });
      }
    }
  }

  if (options.removeApp) {
    for (const app of targets.appTargets) {
      if (hooks?.removeDesktopApp) {
        const res = hooks.removeDesktopApp(app);
        if (res.ok) result.removedAppTargets.push(app.label);
        else result.failedAppTargets.push({ label: app.label, reason: res.reason || "failed" });
        continue;
      }
      const res = removeDesktopAppTarget(app, targets.platform);
      if (res.ok) result.removedAppTargets.push(app.label);
      else result.failedAppTargets.push({ label: app.label, reason: res.reason || "failed" });
    }
  }

  return result;
}

function removeDesktopAppTarget(
  app: DesktopAppTarget,
  platform: NodeJS.Platform,
): { ok: boolean; reason?: string } {
  try {
    if (app.kind === "macos-app" && platform === "darwin") {
      const escaped = app.path.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
      const trash = spawnSync("osascript", [
        "-e",
        `tell application "Finder" to delete POSIX file "${escaped}"`,
      ]);
      if (trash.status === 0) return { ok: true };
      fs.rmSync(app.path, { recursive: true, force: true });
      return { ok: true };
    }

    if (app.kind === "windows-installer" && app.uninstallCommand) {
      const child = spawn("cmd", ["/C", `start "" ${app.uninstallCommand}`], {
        detached: true,
        stdio: "ignore",
      });
      child.unref();
      return { ok: true };
    }

    if (app.kind === "windows-portable" || app.kind === "linux-appimage") {
      fs.rmSync(app.path, { force: true });
      return { ok: true };
    }

    if (app.kind === "linux-package" && app.uninstallCommand) {
      const parts = app.uninstallCommand.split(" ");
      const res = spawnSync(parts[0], parts.slice(1), { stdio: "inherit" });
      if (res.status === 0) return { ok: true };
      return { ok: false, reason: `Run manually: ${app.uninstallCommand}` };
    }

    return { ok: false, reason: "Unsupported uninstall target" };
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : String(err) };
  }
}

async function askYesNo(
  rl: readline.Interface,
  question: string,
  defaultYes = false,
): Promise<boolean> {
  const suffix = defaultYes ? " [Y/n]: " : " [y/N]: ";
  const raw = (await rl.question(`${question}${suffix}`)).trim().toLowerCase();
  if (!raw) return defaultYes;
  return raw === "y" || raw === "yes";
}

export async function runCliUninstall(
  args: string[],
  storePath: string,
): Promise<{ executed: boolean }> {
  const flags = parseUninstallFlags(args);
  if (flags.help) {
    printUninstallHelp();
    return { executed: false };
  }

  const targets = discoverUninstallTargets({ storePath });

  console.log("\n=== Focus Uninstall ===");
  console.log("Detected items:");
  if (targets.cliPaths.length > 0) {
    for (const p of targets.cliPaths) {
      console.log(`  - Terminal CLI: ${p}`);
    }
  } else if (targets.runningFromSource) {
    console.log("  - Terminal CLI: running from local source repo (source files will not be deleted)");
  } else {
    console.log("  - Terminal CLI: none detected in PATH");
  }

  console.log(
    `  - Local Data: ${targets.dataDir ?? targets.storePath} (${targets.storeExists ? "exists" : "not found"})`,
  );

  if (targets.appTargets.length > 0) {
    for (const app of targets.appTargets) {
      console.log(`  - Desktop App: ${app.label}`);
    }
  } else {
    console.log("  - Desktop App: not detected");
  }
  console.log("");

  let deleteData = flags.deleteData ?? false;
  let removeApp = flags.removeApp ?? false;

  if (!flags.yes) {
    const rl = readline.createInterface({ input, output, crlfDelay: Infinity });
    try {
      const proceed = await askYesNo(rl, "Proceed with uninstalling Focus?", false);
      if (!proceed) {
        console.log("Uninstall cancelled.");
        return { executed: false };
      }

      if (flags.deleteData === undefined && (targets.storeExists || targets.extraDataPaths.length > 0)) {
        deleteData = await askYesNo(
          rl,
          `Delete saved profiles & local data (${targets.dataDir ?? targets.storePath}, shared with Desktop App)?`,
          false,
        );
      }

      if (flags.removeApp === undefined && targets.appTargets.length > 0) {
        removeApp = await askYesNo(
          rl,
          "Also remove the Focus Desktop App?",
          false,
        );
      }
    } finally {
      rl.close();
    }
  }

  const result = executeCliUninstall(targets, {
    removeCli: true,
    deleteData,
    removeApp,
  });

  console.log("");
  for (const p of result.removedCliPaths) console.log(`Removed CLI: ${p}`);
  for (const p of result.scheduledCliPaths) console.log(`Scheduled CLI removal on exit: ${p}`);
  for (const p of result.removedDataPaths) console.log(`Removed data: ${p}`);
  for (const a of result.removedAppTargets) console.log(`Removed app: ${a}`);

  for (const f of result.failedCliPaths) {
    console.error(`Failed to remove CLI (${f.path}): ${f.reason}`);
  }
  for (const f of result.failedDataPaths) {
    console.error(`Failed to remove data (${f.path}): ${f.reason}`);
  }
  for (const f of result.failedAppTargets) {
    console.error(`Failed to remove app (${f.label}): ${f.reason}`);
  }

  if (
    result.removedCliPaths.length === 0 &&
    result.scheduledCliPaths.length === 0 &&
    result.removedDataPaths.length === 0 &&
    result.removedAppTargets.length === 0 &&
    result.failedCliPaths.length === 0
  ) {
    console.log("Nothing needed to be removed.");
  } else {
    console.log("\nFocus uninstall complete.");
  }

  return { executed: true };
}
