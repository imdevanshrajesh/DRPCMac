import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  discoverUninstallTargets,
  executeCliUninstall,
  isInsideDevRepo,
  parseUninstallFlags,
} from "./uninstall";

describe("CLI uninstall flag parsing", () => {
  it("parses flags for silent, full, and partial uninstalls", () => {
    expect(parseUninstallFlags([])).toEqual({
      yes: false,
      all: false,
      help: false,
    });

    expect(parseUninstallFlags(["--yes", "--all"])).toEqual({
      yes: true,
      all: true,
      deleteData: true,
      removeApp: true,
      help: false,
    });

    expect(parseUninstallFlags(["-y", "--keep-data", "--with-app"])).toEqual({
      yes: true,
      all: false,
      deleteData: false,
      removeApp: true,
      help: false,
    });

    expect(parseUninstallFlags(["--purge", "-h"])).toEqual({
      yes: false,
      all: false,
      deleteData: true,
      help: true,
    });
  });
});

describe("CLI uninstall target discovery & execution", () => {
  it("discovers standalone binary and symlink while protecting dev repo files", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "focus-uninstall-"));
    try {
      const repoDir = path.join(root, "repo");
      fs.mkdirSync(path.join(repoDir, "src", "cli"), { recursive: true });
      fs.mkdirSync(path.join(repoDir, "dist-cli"), { recursive: true });
      fs.writeFileSync(path.join(repoDir, "package.json"), "{}");
      fs.writeFileSync(path.join(repoDir, "src", "cli", "index.ts"), "");
      const repoScript = path.join(repoDir, "dist-cli", "focus-cli.mjs");
      fs.writeFileSync(repoScript, "#!/usr/bin/env node\n");

      const binDir = path.join(root, "bin");
      fs.mkdirSync(binDir, { recursive: true });
      const binName = process.platform === "win32" ? "focus-cli.cmd" : "focus-cli";
      const symlinkPath = path.join(binDir, binName);
      fs.symlinkSync(repoScript, symlinkPath);

      const dataDir = path.join(root, "home", ".local", "share", "com.focus.rpc");
      fs.mkdirSync(dataDir, { recursive: true });
      const storePath = path.join(dataDir, "settings.json");
      fs.writeFileSync(storePath, "{}");

      const targets = discoverUninstallTargets({
        storePath,
        platform: process.platform,
        home: path.join(root, "home"),
        env: { PATH: [binDir, path.join(repoDir, "dist-cli")].join(path.delimiter) },
        execPath: process.execPath,
        argv1: repoScript,
        findDesktopApps: () => [],
      });

      expect(targets.runningFromSource).toBe(true);
      expect(targets.cliPaths).toEqual([symlinkPath]);
      expect(targets.dataDir).toBe(dataDir);
      expect(targets.storeExists).toBe(true);
      expect(isInsideDevRepo(repoScript)).toBe(true);

      const result = executeCliUninstall(targets, {
        removeCli: true,
        deleteData: false,
        removeApp: false,
      });

      expect(result.removedCliPaths).toEqual([symlinkPath]);
      expect(fs.existsSync(symlinkPath)).toBe(false);
      // Symlink target in repo and settings.json must remain intact
      expect(fs.existsSync(repoScript)).toBe(true);
      expect(fs.existsSync(storePath)).toBe(true);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it("removes com.focus.rpc data & cache when deleteData is true, but preserves siblings for custom --config", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "focus-uninstall-data-"));
    try {
      const home = path.join(root, "home");
      const dataDir = path.join(home, ".local", "share", "com.focus.rpc");
      const cacheDir = path.join(home, ".cache", "com.focus.rpc");
      fs.mkdirSync(dataDir, { recursive: true });
      fs.mkdirSync(cacheDir, { recursive: true });
      const storePath = path.join(dataDir, "settings.json");
      fs.writeFileSync(storePath, "{}");
      fs.writeFileSync(path.join(cacheDir, "cache.bin"), "abc");

      const installedBin = path.join(home, ".local", "bin", "focus-cli");
      fs.mkdirSync(path.dirname(installedBin), { recursive: true });
      fs.writeFileSync(installedBin, "binary");

      const targets = discoverUninstallTargets({
        storePath,
        platform: "linux",
        home,
        env: { PATH: path.dirname(installedBin) },
        execPath: installedBin,
        argv1: "/$bunfs/root/focus-cli.mjs",
        findDesktopApps: () => [
          { kind: "linux-appimage", label: "Focus.AppImage", path: path.join(home, "Focus.AppImage") },
        ],
      });

      expect(targets.runningFromSource).toBe(false);
      expect(targets.cliPaths).toEqual([installedBin]);
      expect(targets.extraDataPaths).toEqual([cacheDir]);

      const removeAppMock = vi.fn(() => ({ ok: true }));
      const res = executeCliUninstall(
        targets,
        { removeCli: true, deleteData: true, removeApp: true },
        { removeDesktopApp: removeAppMock },
      );

      expect(res.removedCliPaths).toEqual([installedBin]);
      expect(res.removedDataPaths).toContain(dataDir);
      expect(res.removedDataPaths).toContain(cacheDir);
      expect(res.removedAppTargets).toEqual(["Focus.AppImage"]);
      expect(removeAppMock).toHaveBeenCalledTimes(1);
      expect(fs.existsSync(installedBin)).toBe(false);
      expect(fs.existsSync(dataDir)).toBe(false);
      expect(fs.existsSync(cacheDir)).toBe(false);

      // Custom config path outside com.focus.rpc should only delete the file itself
      const customDir = path.join(root, "custom");
      fs.mkdirSync(customDir, { recursive: true });
      const customStore = path.join(customDir, "my-focus.json");
      const unrelatedFile = path.join(customDir, "keep-me.txt");
      fs.writeFileSync(customStore, "{}");
      fs.writeFileSync(unrelatedFile, "important");

      const customTargets = discoverUninstallTargets({
        storePath: customStore,
        platform: "linux",
        home,
        env: { PATH: "" },
        execPath: "/usr/bin/node",
        findDesktopApps: () => [],
      });
      expect(customTargets.dataDir).toBeNull();

      executeCliUninstall(customTargets, {
        removeCli: false,
        deleteData: true,
        removeApp: false,
      });
      expect(fs.existsSync(customStore)).toBe(false);
      expect(fs.existsSync(unrelatedFile)).toBe(true);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it("defers Windows self-executable deletion until exit", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "focus-uninstall-win-"));
    try {
      const binDir = path.join(root, "Programs", "focus-cli");
      fs.mkdirSync(binDir, { recursive: true });
      const exePath = path.join(binDir, "focus-cli.exe");
      fs.writeFileSync(exePath, "exe");

      const targets = discoverUninstallTargets({
        storePath: path.join(root, "AppData", "com.focus.rpc", "settings.json"),
        platform: "win32",
        home: root,
        env: { PATH: binDir, LOCALAPPDATA: root },
        execPath: exePath,
        findDesktopApps: () => [],
      });

      expect(targets.selfExeDeferred).toBe(path.resolve(exePath));

      const scheduleSpy = vi.fn();
      const res = executeCliUninstall(
        targets,
        { removeCli: true, deleteData: false, removeApp: false },
        { scheduleWindowsSelfDelete: scheduleSpy },
      );

      expect(scheduleSpy).toHaveBeenCalledWith(path.resolve(exePath));
      expect(res.scheduledCliPaths).toEqual([path.resolve(exePath)]);
      expect(res.removedCliPaths).toEqual([]);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});
