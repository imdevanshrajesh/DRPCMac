import crypto from "node:crypto";
import net from "node:net";
import path from "node:path";
import type { PresencePayload } from "../types";

export const IPC_OP_HANDSHAKE = 0;
export const IPC_OP_FRAME = 1;
export const IPC_OP_CLOSE = 2;

export function encodeFrame(op: number, payload: unknown): Buffer {
  const json = Buffer.from(JSON.stringify(payload), "utf8");
  const packet = Buffer.allocUnsafe(8 + json.length);
  packet.writeUInt32LE(op, 0);
  packet.writeUInt32LE(json.length, 4);
  json.copy(packet, 8);
  return packet;
}

export function decodeFrames(buffer: Buffer): {
  frames: Array<{ op: number; data: unknown }>;
  rest: Buffer;
} {
  const frames: Array<{ op: number; data: unknown }> = [];
  let offset = 0;

  while (offset + 8 <= buffer.length) {
    const op = buffer.readUInt32LE(offset);
    const length = buffer.readUInt32LE(offset + 4);
    if (offset + 8 + length > buffer.length) break;
    const raw = buffer.subarray(offset + 8, offset + 8 + length).toString("utf8");
    try {
      frames.push({ op, data: JSON.parse(raw) });
    } catch {
      frames.push({ op, data: raw });
    }
    offset += 8 + length;
  }

  return {
    frames,
    rest: offset === 0 ? buffer : buffer.subarray(offset),
  };
}

export function candidateIpcPaths(
  platform: NodeJS.Platform = process.platform,
  env: NodeJS.ProcessEnv = process.env,
  uid?: number,
): string[] {
  if (platform === "win32") {
    return Array.from({ length: 10 }, (_, i) => `\\\\?\\pipe\\discord-ipc-${i}`);
  }

  const dirs = new Set<string>();
  for (const candidate of [env.XDG_RUNTIME_DIR, env.TMPDIR, env.TMP, env.TEMP, "/tmp"]) {
    if (candidate && candidate.trim()) dirs.add(candidate.trim());
  }
  if (platform === "linux") {
    const resolvedUid = uid ?? (typeof process.getuid === "function" ? process.getuid() : undefined);
    if (resolvedUid !== undefined) {
      dirs.add(`/run/user/${resolvedUid}`);
      dirs.add(`/run/user/${resolvedUid}/app/com.discordapp.Discord`);
      dirs.add(`/run/user/${resolvedUid}/snap.discord`);
    }
  }

  const paths: string[] = [];
  for (const dir of dirs) {
    for (let i = 0; i < 10; i++) {
      paths.push(path.join(dir, `discord-ipc-${i}`));
    }
  }
  return paths;
}

function isHttpUrl(url: string): boolean {
  const lower = url.toLowerCase();
  return (lower.startsWith("https://") || lower.startsWith("http://")) && url.length <= 512;
}

export function mapPresenceToDiscordActivity(payload: PresencePayload): Record<string, unknown> {
  const typeMap: Record<string, number> = {
    playing: 0,
    listening: 2,
    watching: 3,
    competing: 5,
  };

  const activity: Record<string, unknown> = {
    details: payload.details,
    state: payload.state,
    type: typeMap[payload.activityType] ?? 0,
  };

  if (payload.start !== undefined || payload.end !== undefined) {
    const timestamps: Record<string, number> = {};
    if (payload.start !== undefined) timestamps.start = payload.start;
    if (payload.end !== undefined) timestamps.end = payload.end;
    activity.timestamps = timestamps;
  }

  const large = payload.largeImage?.trim();
  const small = payload.smallImage?.trim();
  if (large || small) {
    const assets: Record<string, string> = {};
    if (large) {
      assets.large_image = large;
      if (payload.largeText?.trim()) assets.large_text = payload.largeText.trim();
    }
    if (small) {
      assets.small_image = small;
      if (payload.smallText?.trim()) assets.small_text = payload.smallText.trim();
    }
    activity.assets = assets;
  }

  const buttons = payload.buttons
    .filter((b) => b.label.trim().length > 0 && isHttpUrl(b.url))
    .slice(0, 2)
    .map((b) => ({ label: b.label, url: b.url }));
  if (buttons.length > 0) {
    activity.buttons = buttons;
  }

  return activity;
}

export class DiscordRpcClient {
  private socket: net.Socket | null = null;
  private clientId = "";
  private wantConnect = false;
  private connected = false;
  private connecting = false;
  private lastActivity: PresencePayload | null = null;
  private reconnectTimer: ReturnType<typeof setInterval> | null = null;
  private recvBuffer = Buffer.alloc(0);
  private onStatus?: (connected: boolean) => void;

  constructor(onStatus?: (connected: boolean) => void) {
    this.onStatus = onStatus;
    this.reconnectTimer = setInterval(() => {
      if (this.wantConnect && !this.connected && !this.connecting && this.clientId) {
        void this.tryConnect();
      }
    }, 5000);
    this.reconnectTimer.unref();
  }

  isConnected(): boolean {
    return this.connected;
  }

  connect(clientId: string): void {
    const trimmed = clientId.trim();
    if (trimmed === this.clientId && (this.connected || this.connecting) && this.wantConnect) {
      return;
    }
    this.clientId = trimmed;
    this.wantConnect = trimmed.length > 0;
    this.closeSocket();
    if (this.wantConnect) {
      void this.tryConnect();
    }
  }

  setActivity(payload: PresencePayload): void {
    this.lastActivity = payload;
    if (!this.wantConnect || !this.clientId) return;
    if (!this.connected) {
      if (!this.connecting) void this.tryConnect();
      return;
    }
    this.sendActivity(payload);
  }

  clearActivity(): void {
    this.lastActivity = null;
    if (!this.connected) return;
    this.sendActivity(null);
  }

  disconnect(): void {
    this.wantConnect = false;
    this.lastActivity = null;
    if (this.connected) {
      this.sendActivity(null);
    }
    this.closeSocket();
  }

  shutdown(): void {
    if (this.reconnectTimer) {
      clearInterval(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.disconnect();
  }

  private setConnected(next: boolean): void {
    if (this.connected === next) return;
    this.connected = next;
    this.onStatus?.(next);
  }

  private closeSocket(): void {
    this.connecting = false;
    this.recvBuffer = Buffer.alloc(0);
    if (this.socket) {
      try {
        this.socket.destroy();
      } catch {
        // Ignore socket destroy errors.
      }
      this.socket = null;
    }
    this.setConnected(false);
  }

  private sendActivity(payload: PresencePayload | null): void {
    if (!this.socket || !this.connected) return;
    try {
      const frame = encodeFrame(IPC_OP_FRAME, {
        cmd: "SET_ACTIVITY",
        args: {
          pid: process.pid,
          activity: payload ? mapPresenceToDiscordActivity(payload) : null,
        },
        nonce: crypto.randomUUID(),
      });
      this.socket.write(frame);
    } catch {
      this.closeSocket();
    }
  }

  private async tryConnect(): Promise<void> {
    if (!this.wantConnect || !this.clientId || this.connecting) return;
    this.connecting = true;
    const expectedClientId = this.clientId;

    for (const ipcPath of candidateIpcPaths()) {
      if (!this.wantConnect || this.clientId !== expectedClientId) {
        this.connecting = false;
        return;
      }
      const socket = await this.connectAndHandshake(ipcPath, expectedClientId);
      if (socket) {
        if (!this.wantConnect || this.clientId !== expectedClientId) {
          socket.destroy();
          this.connecting = false;
          return;
        }
        this.socket = socket;
        this.connecting = false;
        this.setConnected(true);
        socket.on("data", (chunk) => {
          this.recvBuffer = Buffer.concat([this.recvBuffer, chunk]);
          const parsed = decodeFrames(this.recvBuffer);
          this.recvBuffer = Buffer.from(parsed.rest);
          for (const frame of parsed.frames) {
            if (frame.op === IPC_OP_CLOSE) {
              this.closeSocket();
              return;
            }
          }
        });
        socket.on("close", () => this.closeSocket());
        socket.on("error", () => this.closeSocket());
        if (this.lastActivity) {
          this.sendActivity(this.lastActivity);
        }
        return;
      }
    }

    this.connecting = false;
    this.setConnected(false);
  }

  private connectAndHandshake(ipcPath: string, clientId: string): Promise<net.Socket | null> {
    return new Promise((resolve) => {
      let settled = false;
      let buf = Buffer.alloc(0);
      const socket = net.createConnection(ipcPath);

      const finish = (result: net.Socket | null) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        socket.removeAllListeners("connect");
        socket.removeAllListeners("data");
        socket.removeAllListeners("error");
        socket.removeAllListeners("close");
        if (!result) {
          socket.destroy();
        }
        resolve(result);
      };

      const timeout = setTimeout(() => finish(null), 1500);

      socket.on("error", () => finish(null));
      socket.on("close", () => finish(null));
      socket.on("connect", () => {
        try {
          socket.write(encodeFrame(IPC_OP_HANDSHAKE, { v: 1, client_id: clientId }));
        } catch {
          finish(null);
        }
      });
      socket.on("data", (chunk) => {
        buf = Buffer.concat([buf, chunk]);
        const { frames, rest } = decodeFrames(buf);
        buf = Buffer.from(rest);
        for (const frame of frames) {
          if (frame.op === IPC_OP_CLOSE) {
            finish(null);
            return;
          }
          if (frame.op === IPC_OP_FRAME && frame.data && typeof frame.data === "object") {
            const evt = (frame.data as { evt?: string }).evt;
            if (evt === "READY") {
              finish(socket);
              return;
            }
            if (evt === "ERROR") {
              finish(null);
              return;
            }
          }
        }
      });
    });
  }
}
