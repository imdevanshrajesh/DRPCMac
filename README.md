# Focus

Cross-platform Pomodoro timer with Discord Rich Presence — available as a **Desktop App** and a **Terminal Edition (`focus-cli`)** for **macOS**, **Windows**, and **Linux**.

Focus tracks your study, coding, reading, watching, or custom work sessions, updates your Discord status in real time with countdown timers and animated GIFs/anime artwork, and stores all your profiles locally on your machine.

> **Requirement:** The **Discord desktop app** must be running for Rich Presence. Browser Discord does not support local Rich Presence IPC.

---

## Download Installers

Download prebuilt installers for **macOS**, **Windows**, and **Linux** from GitHub Releases:

- **Repository:** https://github.com/imdevanshrajesh/Focus-Discord-RPC
- **Latest Installers:** https://github.com/imdevanshrajesh/Focus-Discord-RPC/releases/latest
- **All Releases:** https://github.com/imdevanshrajesh/Focus-Discord-RPC/releases

| Platform | Desktop App | Terminal CLI |
|---|---|---|
| **macOS (Apple Silicon / M-series)** | `Focus_*_aarch64.dmg` | `focus-cli-macos-arm64.tar.gz` |
| **macOS (Intel)** | `Focus_*_x64.dmg` | `focus-cli-macos-x64.tar.gz` |
| **Windows (64-bit)** | `Focus_*_x64-setup.exe` / `.msi` | `focus-cli-windows-x64.zip` |
| **Linux (x64)** | `Focus_*.AppImage` / `.deb` / `.rpm` | `focus-cli-linux-x64.tar.gz` |

### First-Open Notes
- **macOS (unnotarized build):** After dragging `Focus.app` to `/Applications`, if macOS blocks the first launch, go to **System Settings → Privacy & Security → Open Anyway**, or run:
  ```bash
  xattr -cr /Applications/Focus.app
  ```
- **Linux AppImage:** Make the file executable before running:
  ```bash
  chmod +x Focus_*.AppImage
  ./Focus_*.AppImage
  ```

---

## Two Versions

### 1. Desktop App (`Focus`)
- Runs natively on **macOS**, **Windows**, and **Linux** (built with Tauri v2 + React).
- **Draggable window** from the top bar or any empty background space.
- **System tray / menu bar controls** for Start/Pause, Skip, Show/Hide, and toggling Discord Rich Presence.
- **Compact Mini Mode** & **Always on Top** pin toggle.
- **Live Discord Preview** card showing exactly how your Rich Presence looks.
- **Anime Library** with live AniList search, cover/GIF art, and Wiki + Trailer buttons on Discord.

### 2. Terminal Edition (`focus-cli`)
- Runs inside any terminal on **macOS**, **Windows**, and **Linux** with native cross-platform Discord IPC (Windows named pipes & macOS/Linux Unix sockets).
- **Shares the exact same local `settings.json`** and profiles as the Desktop App.
- Interactive live dashboard with countdown timer, progress bar, Discord live status indicator, task editor, profile switcher/creator, and AniList anime search.

Terminal keyboard shortcuts:
- `Space` or `s` — Start / Pause
- `r` — Reset phase
- `n` — Skip to next phase
- `1` / `2` / `3` — Switch between Focus / Short Break / Long Break
- `p` — Profiles (Switch, Create, Edit, Delete)
- `t` — Set current task
- `a` — Anime library (Search AniList / Equip / Unequip)
- `d` — Toggle Discord Rich Presence On / Off
- `c` — Timer settings
- `w` — Re-run first-time setup wizard
- `u` — Uninstall Focus
- `q` — Save, clear Discord presence, and quit

Terminal subcommands:
```bash
focus-cli                        # Launch interactive terminal timer
focus-cli setup                  # Run first-time setup wizard
focus-cli config-path            # Show local settings.json path
focus-cli profile list           # List saved local profiles
focus-cli profile add            # Create and save a new local profile
focus-cli profile use <name|id>  # Switch active profile
focus-cli profile remove <name>  # Delete a saved profile
focus-cli uninstall              # Uninstall focus-cli (and optionally local data / Desktop App)
```

---

## First-Time Setup & Local Profiles

Focus **does not** use hardcoded default Discord Application IDs.

On your first launch (in either the Desktop App or Terminal Edition), Focus asks you to set up your own local profile:
1. **Profile Name** (e.g. `Studying`, `Coding`, `Work`, `Watching`)
2. **Discord Application ID** — create an app in the [Discord Developer Portal](https://discord.com/developers/applications) (its name becomes the activity name in Discord) and paste its Application ID (or continue offline without Discord ID and add it later).
3. **Activity Type** (`Playing`, `Watching`, `Listening`, `Competing`), **Accent Color**, optional **GIF/Image URL**, and **Timer Durations**.

You can create, switch, edit, and delete as many profiles as you want using `+ Profile` (App) or `p` / `focus-cli profile add` (Terminal).

### Where Profiles & Settings Are Saved Locally
Both the Desktop App and Terminal Edition store everything locally in the same file:

- **macOS:** `~/Library/Application Support/com.focus.rpc/settings.json`
- **Windows:** `%APPDATA%\com.focus.rpc\settings.json`
- **Linux:** `~/.local/share/com.focus.rpc/settings.json` (or `$XDG_DATA_HOME/com.focus.rpc/settings.json`)

---

## Run or Build from Source

### Prerequisites
- [Node.js 22+](https://nodejs.org/)
- [Rust](https://rustup.rs/) (only needed for the Desktop App; Terminal CLI runs with Node.js alone)
- Platform dependencies for Tauri:
  - **macOS:** Xcode Command Line Tools (`xcode-select --install`)
  - **Windows:** Microsoft C++ Build Tools & WebView2
  - **Linux (Debian/Ubuntu):**
    ```bash
    sudo apt-get install -y libwebkit2gtk-4.1-dev libappindicator3-dev librsvg2-dev patchelf libgtk-3-dev libssl-dev
    ```

### Commands
```bash
git clone https://github.com/imdevanshrajesh/Focus-Discord-RPC.git
cd Focus-Discord-RPC
npm install
```

Run the **Terminal Version**:
```bash
npm run cli
```

Run the **Desktop App** in development:
```bash
npm run tauri:dev
```

Build **Desktop App** installers for your OS (`.dmg`, `.exe`/`.msi`, or `.AppImage`/`.deb`):
```bash
npm run tauri:build
```

Run tests and checks:
```bash
npm test
npm run typecheck
npm run build
npm run cli:build
```

---

## Automated GitHub Releases

Every push to `main` or version tag (`v*`) triggers [`.github/workflows/release.yml`](.github/workflows/release.yml), which builds and publishes installers for **macOS** (`.dmg` + `.app.tar.gz`), **Windows** (`.exe` + `.msi`), **Linux** (`.AppImage` + `.deb` + `.rpm`), and standalone **`focus-cli`** binaries to [Releases](https://github.com/imdevanshrajesh/Focus-Discord-RPC/releases).

## License

MIT. See [LICENSE](LICENSE).
