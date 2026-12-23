import {
  createProfileInteractive,
  runSetupWizard,
} from "./prompts";
import { loadCliPersisted, resolveStorePath, saveCliPersisted } from "./store";
import { runTerminalApp } from "./tui";
import { runCliUninstall } from "./uninstall";

function printHelp() {
  console.log(`Focus Terminal Edition (focus-cli)

Usage:
  focus-cli                        Launch interactive Pomodoro + Discord RPC terminal UI
  focus-cli setup                  Run first-time setup wizard
  focus-cli config-path            Show local settings.json file path
  focus-cli profile list           List locally saved profiles
  focus-cli profile add            Create and save a new local profile
  focus-cli profile use <name|id>  Switch active profile
  focus-cli profile remove <name>  Delete a saved profile
  focus-cli uninstall              Uninstall focus-cli (and optionally local data / app)

Options:
  --config <path>                  Use a custom settings.json file path
  -h, --help                       Show this help message
  -v, --version                    Show version
`);
}

function parseArgs(argv: string[]): { configPath?: string; args: string[] } {
  let configPath: string | undefined;
  const args: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--config" && i + 1 < argv.length) {
      configPath = argv[++i];
    } else {
      args.push(arg);
    }
  }
  return { configPath, args };
}

async function main() {
  const { configPath, args } = parseArgs(process.argv.slice(2));
  const storePath = resolveStorePath(configPath);
  const first = args[0];

  if (first === "-h" || first === "--help" || first === "help") {
    printHelp();
    return;
  }
  if (first === "-v" || first === "--version") {
    console.log("focus-cli 0.1.0");
    return;
  }
  if (first === "config-path") {
    console.log(storePath);
    return;
  }
  if (first === "uninstall") {
    await runCliUninstall(args.slice(1), storePath);
    return;
  }
  if (first === "setup") {
    const state = loadCliPersisted(storePath);
    const updated = await runSetupWizard(state, storePath);
    saveCliPersisted(storePath, updated);
    console.log(`\nSaved locally to ${storePath}`);
    return;
  }
  if (first === "profile") {
    const sub = args[1];
    const state = loadCliPersisted(storePath);

    if (sub === "list") {
      if (state.modes.length === 0) {
        console.log("No local profiles configured. Run `focus-cli setup` or `focus-cli profile add`.");
        return;
      }
      for (const mode of state.modes) {
        const active = mode.id === state.currentModeId ? " [active]" : "";
        console.log(
          `- ${mode.label}${active} (id=${mode.id}, type=${mode.activityType}, clientId=${mode.clientId || "none"})`,
        );
      }
      return;
    }

    if (sub === "add") {
      const profile = await createProfileInteractive();
      const next = {
        ...state,
        setupComplete: true,
        modes: [...state.modes, profile],
        currentModeId: profile.id,
        task: profile.defaultTask ?? state.task,
      };
      saveCliPersisted(storePath, next);
      console.log(`Added profile "${profile.label}" and saved locally to ${storePath}`);
      return;
    }

    if (sub === "use") {
      const target = args.slice(2).join(" ").trim().toLowerCase();
      if (!target) {
        console.error("Usage: focus-cli profile use <name-or-id>");
        process.exitCode = 1;
        return;
      }
      const match = state.modes.find(
        (m) => m.id.toLowerCase() === target || m.label.toLowerCase() === target,
      );
      if (!match) {
        console.error(`Profile "${target}" not found.`);
        process.exitCode = 1;
        return;
      }
      saveCliPersisted(storePath, {
        ...state,
        currentModeId: match.id,
        task: match.defaultTask ?? state.task,
      });
      console.log(`Switched active profile to "${match.label}".`);
      return;
    }

    if (sub === "remove" || sub === "delete") {
      const target = args.slice(2).join(" ").trim().toLowerCase();
      if (!target) {
        console.error("Usage: focus-cli profile remove <name-or-id>");
        process.exitCode = 1;
        return;
      }
      const match = state.modes.find(
        (m) => m.id.toLowerCase() === target || m.label.toLowerCase() === target,
      );
      if (!match) {
        console.error(`Profile "${target}" not found.`);
        process.exitCode = 1;
        return;
      }
      const modes = state.modes.filter((m) => m.id !== match.id);
      const currentModeId =
        state.currentModeId === match.id ? (modes[0]?.id ?? "") : state.currentModeId;
      saveCliPersisted(storePath, {
        ...state,
        modes,
        currentModeId,
        setupComplete: modes.length > 0 ? state.setupComplete : false,
      });
      console.log(`Removed profile "${match.label}".`);
      return;
    }

    printHelp();
    process.exitCode = 1;
    return;
  }

  await runTerminalApp(storePath);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
