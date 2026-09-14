import { openUrl } from "@tauri-apps/plugin-opener";
import { currentMode, updateMode, useAppState } from "../store";

export function SetupScreen({ onDone }: { onDone: () => void }) {
  const state = useAppState();
  const mode = currentMode();

  return (
    <div className="no-drag flex min-h-full flex-col justify-center px-6 py-10 pl-6">
      <h1 className="text-3xl font-extrabold">Welcome to Focus</h1>
      <p className="mt-3 text-sm leading-6 text-white/85">
        Each mode has its own Discord application so Discord can show that app’s name. Paste an
        Application ID for {mode.label}, or add them later in Settings.
      </p>
      <button
        type="button"
        className="mt-5 self-start text-sm font-bold underline"
        onClick={() => {
          void openUrl("https://discord.com/developers/applications");
        }}
      >
        Open Developer Portal
      </button>
      <input
        className="ghost-field mt-5"
        value={mode.clientId || state.clientId}
        onChange={(event) => updateMode(mode.id, { clientId: event.target.value })}
        placeholder={`${mode.label} application ID`}
      />
      <button
        type="button"
        className="primary-btn mt-6 self-center"
        disabled={(mode.clientId || state.clientId).trim().length < 8}
        onClick={() => {
          updateMode(mode.id, { clientId: (mode.clientId || state.clientId).trim() });
          onDone();
        }}
      >
        CONTINUE
      </button>
    </div>
  );
}
