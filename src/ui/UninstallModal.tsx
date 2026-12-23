import { useEffect, useState } from "react";
import {
  getUninstallInfo,
  saveStore,
  uninstallApp,
  type UninstallInfo,
  type UninstallResult,
} from "../lib/rpc";
import { setPersistHandler } from "../store";

export function UninstallModal({ onClose }: { onClose: () => void }) {
  const [info, setInfo] = useState<UninstallInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [deleteData, setDeleteData] = useState(false);
  const [removeCli, setRemoveCli] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<UninstallResult | null>(null);

  useEffect(() => {
    let active = true;
    void getUninstallInfo()
      .then((data) => {
        if (!active) return;
        setInfo(data);
        setRemoveCli(data.cliPaths.length > 0);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : String(err));
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleConfirm() {
    setBusy(true);
    setError("");
    if (deleteData) {
      setPersistHandler(null);
    }
    try {
      const res = await uninstallApp(deleteData, removeCli);
      setResult(res);
      if (!res.exited && deleteData) {
        setPersistHandler((data) => {
          void saveStore(data);
        });
      }
    } catch (err) {
      if (deleteData) {
        setPersistHandler((data) => {
          void saveStore(data);
        });
      }
      setError(err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  }

  return (
    <div
      data-no-drag
      className="fixed inset-0 z-50 flex items-end justify-center overflow-y-auto bg-black/65 p-3 sm:items-center"
      onClick={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <div className="panel w-full max-w-md space-y-3 bg-[#1d1f24] p-4 text-left shadow-2xl">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-extrabold text-red-200">Uninstall Focus</h2>
          {!busy ? (
            <button
              type="button"
              className="rounded-lg px-2 py-1 text-xs font-bold text-white/70 hover:bg-white/10"
              onClick={onClose}
            >
              Close
            </button>
          ) : null}
        </div>

        {loading ? (
          <p className="text-xs text-white/75">Inspecting installed components…</p>
        ) : result ? (
          <div className="space-y-3">
            <p className="text-xs leading-5 text-white/90">{result.message}</p>
            {result.failedCliPaths.length > 0 ? (
              <p className="rounded-lg bg-amber-500/15 p-2 font-mono text-[11px] text-amber-200">
                Could not remove without elevated permissions: {result.failedCliPaths.join(", ")}
              </p>
            ) : null}
            {!result.exited ? (
              <div className="flex justify-end">
                <button
                  type="button"
                  className="rounded-lg bg-white px-4 py-2 text-xs font-extrabold text-black"
                  onClick={onClose}
                >
                  Done
                </button>
              </div>
            ) : null}
          </div>
        ) : info ? (
          <>
            <p className="text-xs leading-5 text-white/80">
              This will disconnect Discord Rich Presence, disable Start at login, and remove Focus
              from your system.
            </p>

            <div className="space-y-1.5 rounded-xl bg-black/25 p-3 text-[11px] text-white/75">
              <div>
                <span className="font-bold text-white/90">Desktop App: </span>
                <span className="font-mono break-all">
                  {info.appPath
                    ? info.appPath
                    : "Development build (executable will not be deleted)"}
                </span>
              </div>
              {info.packageManagerHint ? (
                <div className="text-amber-200">
                  Installed via system package. If prompted, authorize removal or run:{" "}
                  <span className="font-mono">{info.packageManagerHint}</span>
                </div>
              ) : null}
              <div>
                <span className="font-bold text-white/90">Local Data: </span>
                <span className="font-mono break-all">{info.dataDir}</span>
              </div>
              {info.cliPaths.length > 0 ? (
                <div>
                  <span className="font-bold text-white/90">Terminal CLI: </span>
                  <span className="font-mono break-all">{info.cliPaths.join(", ")}</span>
                </div>
              ) : null}
            </div>

            <div className="space-y-2 pt-1">
              <label className="flex items-start gap-2.5 text-xs leading-5 text-white/90">
                <input
                  type="checkbox"
                  className="mt-1"
                  checked={deleteData}
                  onChange={(event) => setDeleteData(event.target.checked)}
                />
                <span>
                  <span className="font-bold">Delete saved profiles &amp; local settings</span>
                  <span className="block text-[11px] text-white/65">
                    Removes <span className="font-mono">settings.json</span> (also shared with
                    focus-cli) and app cache.
                  </span>
                </span>
              </label>

              {info.cliPaths.length > 0 ? (
                <label className="flex items-start gap-2.5 text-xs leading-5 text-white/90">
                  <input
                    type="checkbox"
                    className="mt-1"
                    checked={removeCli}
                    onChange={(event) => setRemoveCli(event.target.checked)}
                  />
                  <span>
                    <span className="font-bold">Also remove Terminal CLI (focus-cli)</span>
                    <span className="block text-[11px] text-white/65">
                      Deletes the detected <span className="font-mono">focus-cli</span> binary/link.
                    </span>
                  </span>
                </label>
              ) : null}
            </div>

            {error ? (
              <p className="rounded-lg bg-red-500/20 p-2 text-xs text-red-200">{error}</p>
            ) : null}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={busy}
                className="rounded-lg bg-white/10 px-3 py-2 text-xs font-bold hover:bg-white/20 disabled:opacity-40"
                onClick={onClose}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                className="rounded-lg bg-red-500 px-4 py-2 text-xs font-extrabold text-white hover:bg-red-400 disabled:opacity-40"
                onClick={() => void handleConfirm()}
              >
                {busy ? "Uninstalling…" : "Uninstall Focus"}
              </button>
            </div>
          </>
        ) : (
          <p className="rounded-lg bg-red-500/20 p-2 text-xs text-red-200">
            {error || "Unable to inspect installation."}
          </p>
        )}
      </div>
    </div>
  );
}
