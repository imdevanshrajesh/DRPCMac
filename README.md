# Focus

macOS pomodoro timer with Discord Rich Presence.

Focus sits in your menu bar, runs a Pomofocus-style timer, and updates Discord so friends can see whether you are studying, coding, reading, or watching — with GIFs, an anime library, and a live preview of your status.

The Discord **desktop** app must be running. Browser Discord does not support Rich Presence.

## Features

- Pomodoro timer (25 / 5 / 15, editable) synced to Discord as a countdown
- Modes: Studying, Coding, Reading, Watching — each uses its own Discord application so the **name in About Me** matches the mode
- Anime library with AniList search, wiki + trailer buttons
- Animated GIFs per activity and break
- Menu bar controls, always-on-top, compact window
- Local settings only — no account, no cloud

## Install a built app

After you compile it (below), you get:

| File | What it is |
|---|---|
| `Focus.app` | The Mac app. Drag it to `/Applications`. |
| `Focus_0.1.0_aarch64.dmg` | Disk image for Apple Silicon (M1 / M2 / M3 / M4). |

First open may be blocked because the build is unsigned. Right-click the app → **Open** → **Open**. Or:

```bash
xattr -cr /Applications/Focus.app
```

## Run from source (development)

You need:

- macOS 12+
- [Node.js 22+](https://nodejs.org/)
- [Rust](https://rustup.rs/) (`curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh`)
- Xcode Command Line Tools (`xcode-select --install`)
- Discord desktop, not the browser

```bash
git clone https://github.com/YOUR_USERNAME/focus.git
cd focus
npm install
npm run tauri:dev
```

### Discord applications

Each mode has its own Application ID (this is what Discord shows as the activity name). Defaults ship in the app. Change them anytime in **Settings → Discord**.

Keep Discord desktop open while Focus RPC is on. VS Code / Blender “Playing” statuses will be replaced until you turn RPC off from the tray. Spotify Listening is separate and stays.

## Compile a Mac app

From the project root:

```bash
npm install
npm run tauri:build
```

When it finishes:

```
src-tauri/target/release/bundle/macos/Focus.app
src-tauri/target/release/bundle/dmg/Focus_0.1.0_aarch64.dmg
```

Copy the `.app` to Applications, or share the `.dmg`.

Apple Silicon only (this machine):

```bash
npm run tauri:build -- --target aarch64-apple-darwin
```

Intel Mac too:

```bash
rustup target add x86_64-apple-darwin
npm run tauri:build -- --target x86_64-apple-darwin
```

Bump the version in both [`package.json`](package.json) and [`src-tauri/tauri.conf.json`](src-tauri/tauri.conf.json) before a release.

## Publish on GitHub

You do this once. After that, pushing code and tags is enough.

### 1. Create the repo

On [github.com/new](https://github.com/new):

- Repository name: `focus` (or anything you like)
- Visibility: Public or Private
- **Do not** add a README, .gitignore, or license — this project already has them

### 2. Push this project

In the project folder:

```bash
git add .
git commit -m "Initial commit: Focus for macOS"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPO.git
git push -u origin main
```

If you use the GitHub CLI:

```bash
gh repo create focus --public --source=. --remote=origin --push
```

### 3. Put a downloadable app on GitHub Releases

**Option A — build on your Mac, upload by hand**

1. `npm run tauri:build`
2. GitHub → **Releases** → **Draft a new release**
3. Tag: `v0.1.0`
4. Attach the `.dmg` (and `.app` zip if you want)
5. Publish

**Option B — GitHub builds it for you**

This repo includes [`.github/workflows/release.yml`](.github/workflows/release.yml). After the code is on GitHub:

```bash
git tag v0.1.0
git push origin v0.1.0
```

Wait for the **Release** Action to finish. It creates a **draft** release with Apple Silicon and Intel DMGs. Open Releases, check the files, then click **Publish**.

Unsigned builds still need Right-click → Open on other Macs. Apple notarization needs a paid Apple Developer account and extra secrets; skip it until you want to distribute widely.

## Project layout

```
src/                 UI, timer, anime library, Discord payload mapper
src-tauri/           Rust: Discord IPC, tray, settings file
.github/workflows/   CI tests + release builds
```

Settings live on your Mac at:

`~/Library/Application Support/com.focus.rpc/settings.json`

## Scripts

| Command | What it does |
|---|---|
| `npm run tauri:dev` | Run the app in development |
| `npm run tauri:build` | Compile `.app` + `.dmg` |
| `npm test` | Unit tests |
| `npm run typecheck` | TypeScript check |

## License

MIT. See [LICENSE](LICENSE).
