# Uninstall Feature Design (Desktop App & Terminal CLI)

## Intent & Goals
Provide a safe, cross-platform uninstall flow in both the **Desktop App (`Focus`)** and the **Terminal CLI (`focus-cli`)** so users can cleanly remove Focus without manually locating application bundles, CLI binaries, login items, or local `settings.json` files.

## Approaches Considered
1. **Separate single-target uninstallers** — App only removes app, CLI only removes CLI. Leaves users hunting down shared data or the companion install.
2. **Two-level interactive uninstaller (Selected)** — Each surface removes its own target by default while detecting and offering optional checkboxes/prompts to also delete the shared local data (`com.focus.rpc`) and/or the companion component (CLI or Desktop App).

## Desktop App Design (`Focus`)
- **UI (`SettingsScreen.tsx` + `UninstallModal.tsx`):**
  - Add a **Danger Zone / Uninstall** section at the bottom of Settings with an `Uninstall Focus…` button.
  - Clicking opens a modal showing detected targets:
    - Desktop App path / install kind (e.g. `/Applications/Focus.app`, Windows NSIS/MSI/portable, Linux AppImage/package, or dev build warning).
    - Local data directory path (`com.focus.rpc`).
    - Detected `focus-cli` binary path(s) if found.
  - Checkboxes:
    - `Delete saved profiles & local settings` (unchecked by default if `focus-cli` is detected or user wants to keep data; clearly labeled).
    - `Also remove Terminal CLI (focus-cli)` (shown/enabled when `focus-cli` is detected).
  - Confirmation action triggers Rust `uninstall_app` command.
- **Backend (`src-tauri/src/uninstall.rs` + `lib.rs` + `src/lib/rpc.ts`):**
  - `get_uninstall_info`: inspects current executable / bundle, OS installer registration (Windows Registry), autostart status, data directory, and `PATH` / standard directories for `focus-cli`.
  - `uninstall_app(delete_data, remove_cli)`:
    1. Clears & shuts down Discord RPC (`RpcHandle::send_quit()`).
    2. Disables `tauri_plugin_autostart` (if enabled) and cleans up OS login items.
    3. Deletes app data/cache directories if `delete_data` is true.
    4. Removes detected `focus-cli` binaries/symlinks if `remove_cli` is true (using detached script if needed).
    5. Spawns a detached OS cleanup helper that waits for the app PID to exit and removes/trashes the Desktop App (moves `.app` to Trash on macOS; runs NSIS/MSI uninstaller or deletes portable `.exe` on Windows; deletes `.AppImage` or triggers/guides package removal on Linux), avoiding ever deleting a development `target/debug` or `target/release` build inside a repo.
    6. Exits the app cleanly (`app.exit(0)`).

## Terminal CLI Design (`focus-cli`)
- **CLI Subcommand (`focus-cli uninstall`):**
  - Flags:
    - `--yes` / `-y`: Skip interactive confirmation prompt.
    - `--all`: Remove `focus-cli`, shared local data (`settings.json` / `com.focus.rpc`), and Desktop App (if found).
    - `--keep-data`: Keep local profiles/settings (default when `--all` is not passed unless confirmed interactively).
    - `--delete-data` / `--purge`: Delete local profiles/settings.
    - `--with-app`: Also remove Desktop App if detected.
  - Interactive flow (default without `--yes`):
    - Detects `focus-cli` installation path(s) (distinguishing standalone binary vs global npm install vs local source dev run), shared `storePath` / data directory, and Desktop App install(s).
    - Prints a clear summary of what was found and asks the user whether to proceed, whether to delete local profiles/settings, and whether to also remove the Desktop App (if found).
- **TUI Shortcut (`[u] Uninstall`):**
  - Added to the TUI footer and key handler (`u` / `U`), pausing raw mode via `withPrompt` to run the interactive uninstall confirmation; if confirmed, clears Discord presence, shuts down RPC, executes uninstall, and exits cleanly.

## Safety & Verification
- Never delete `node`/`bun` runtimes or local source repository files (`dist-cli/focus-cli.mjs`, `target/debug/*`).
- Unit tests in `src/cli/uninstall.test.ts` (and/or `cli.test.ts`) covering target detection, safe filtering of dev/runtime paths, flag parsing, and data/binary removal in temporary directories.
- Rust `cargo check` / `cargo test` in `src-tauri`, plus `npm test`, `npm run typecheck`, `npm run build`, and `npm run cli:build`.
