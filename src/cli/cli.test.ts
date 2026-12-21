import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  candidateIpcPaths,
  decodeFrames,
  encodeFrame,
  IPC_OP_FRAME,
  IPC_OP_HANDSHAKE,
  mapPresenceToDiscordActivity,
} from "./discordIpc";
import { loadCliPersisted, resolveStorePath, saveCliPersisted } from "./store";
import { defaultPersisted } from "../defaults";

describe("CLI store", () => {
  it("resolves OS-native settings paths matching Tauri app_data_dir", () => {
    expect(resolveStorePath(undefined, "darwin", {}, "/Users/dev")).toBe(
      path.join("/Users/dev", "Library", "Application Support", "com.focus.rpc", "settings.json"),
    );
    expect(
      resolveStorePath(undefined, "win32", { APPDATA: "C:\\Users\\dev\\AppData\\Roaming" }, "C:\\Users\\dev"),
    ).toBe(path.join("C:\\Users\\dev\\AppData\\Roaming", "com.focus.rpc", "settings.json"));
    expect(
      resolveStorePath(undefined, "linux", { XDG_DATA_HOME: "/home/dev/.data" }, "/home/dev"),
    ).toBe(path.join("/home/dev/.data", "com.focus.rpc", "settings.json"));
  });

  it("saves and reloads local profiles cleanly", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "focus-cli-test-"));
    const cfg = path.join(tmpDir, "nested", "settings.json");
    try {
      const initial = loadCliPersisted(cfg);
      expect(initial.setupComplete).toBe(false);
      expect(initial.modes).toEqual([]);

      const state = {
        ...defaultPersisted(),
        setupComplete: true,
        currentModeId: "p1",
        modes: [
          {
            id: "p1",
            label: "Study",
            color: "#ba4949",
            activityType: "playing" as const,
            gifUrl: "",
            clientId: "123456789012345678",
          },
        ],
      };
      saveCliPersisted(cfg, state);

      const reloaded = loadCliPersisted(cfg);
      expect(reloaded.setupComplete).toBe(true);
      expect(reloaded.modes).toHaveLength(1);
      expect(reloaded.modes[0].clientId).toBe("123456789012345678");
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

describe("Discord IPC framing & cross-platform paths", () => {
  it("encodes and decodes IPC frames including partial buffers", () => {
    const f1 = encodeFrame(IPC_OP_HANDSHAKE, { v: 1, client_id: "123" });
    const f2 = encodeFrame(IPC_OP_FRAME, { evt: "READY" });
    const combined = Buffer.concat([f1, f2]);

    const partial = decodeFrames(combined.subarray(0, f1.length + 4));
    expect(partial.frames).toEqual([{ op: IPC_OP_HANDSHAKE, data: { v: 1, client_id: "123" } }]);
    expect(partial.rest.length).toBe(4);

    const completed = decodeFrames(Buffer.concat([partial.rest, combined.subarray(f1.length + 4)]));
    expect(completed.frames).toEqual([{ op: IPC_OP_FRAME, data: { evt: "READY" } }]);
    expect(completed.rest.length).toBe(0);
  });

  it("generates candidate IPC socket paths for Windows, macOS, and Linux", () => {
    const win = candidateIpcPaths("win32", {});
    expect(win[0]).toBe("\\\\?\\pipe\\discord-ipc-0");
    expect(win).toHaveLength(10);

    const mac = candidateIpcPaths("darwin", { TMPDIR: "/var/folders/tmp" });
    expect(mac[0]).toBe(path.join("/var/folders/tmp", "discord-ipc-0"));

    const linux = candidateIpcPaths("linux", { XDG_RUNTIME_DIR: "/run/user/1000" }, 1000);
    expect(linux).toContain(path.join("/run/user/1000", "discord-ipc-0"));
    expect(linux).toContain(path.join("/run/user/1000/app/com.discordapp.Discord", "discord-ipc-0"));
    expect(linux).toContain(path.join("/run/user/1000/snap.discord", "discord-ipc-0"));
  });

  it("maps presence payload to Discord activity packet", () => {
    const activity = mapPresenceToDiscordActivity({
      details: "Steins;Gate",
      state: "Episode 12 • Focus",
      activityType: "watching",
      largeImage: "https://example.com/cover.jpg",
      largeText: "Steins;Gate",
      end: 1700000000,
      buttons: [
        { label: "Wiki", url: "https://en.wikipedia.org/wiki/Steins;Gate" },
        { label: "Bad", url: "javascript:alert(1)" },
      ],
    });
    expect(activity).toEqual({
      details: "Steins;Gate",
      state: "Episode 12 • Focus",
      type: 3,
      timestamps: { end: 1700000000 },
      assets: {
        large_image: "https://example.com/cover.jpg",
        large_text: "Steins;Gate",
      },
      buttons: [{ label: "Wiki", url: "https://en.wikipedia.org/wiki/Steins;Gate" }],
    });
  });
});
