import crypto from "node:crypto";
import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { searchAnime } from "../anime/anilist";
import { PROFILE_COLORS, SUGGESTED_PROFILE_TEMPLATES } from "../defaults";
import type { ActivityKind, AnimePreset, Mode, PersistedState } from "../types";

interface PromptSession {
  question(prompt: string): Promise<string>;
  close(): void;
}

function createPromptSession(): PromptSession {
  const rl = readline.createInterface({ input, output, crlfDelay: Infinity });
  if (input.isTTY) {
    return {
      question: (prompt: string) => rl.question(prompt),
      close: () => rl.close(),
    };
  }

  const queue: string[] = [];
  const waiters: Array<(line: string) => void> = [];
  let closed = false;

  rl.on("line", (line) => {
    const waiter = waiters.shift();
    if (waiter) waiter(line);
    else queue.push(line);
  });

  rl.on("close", () => {
    closed = true;
    while (waiters.length > 0) {
      waiters.shift()?.("");
    }
  });

  return {
    question(prompt: string): Promise<string> {
      output.write(prompt);
      if (queue.length > 0) {
        return Promise.resolve(queue.shift() ?? "");
      }
      if (closed) {
        return Promise.resolve("");
      }
      return new Promise((resolve) => {
        waiters.push(resolve);
      });
    },
    close: () => rl.close(),
  };
}

function newId(): string {
  return crypto.randomUUID();
}

async function ask(
  rl: PromptSession,
  prompt: string,
  fallback = "",
): Promise<string> {
  const suffix = fallback ? ` [${fallback}]` : "";
  const answer = await rl.question(`${prompt}${suffix}: `);
  const trimmed = answer.trim();
  return trimmed.length > 0 ? trimmed : fallback;
}

async function askNumber(
  rl: PromptSession,
  prompt: string,
  fallback: number,
  min = 1,
): Promise<number> {
  const raw = await ask(rl, prompt, String(fallback));
  const parsed = Number(raw);
  if (Number.isFinite(parsed) && parsed >= min) return Math.round(parsed);
  return fallback;
}

async function askActivityType(
  rl: PromptSession,
  current: ActivityKind = "playing",
): Promise<ActivityKind> {
  const options: ActivityKind[] = ["playing", "watching", "listening", "competing"];
  console.log("  Activity type:");
  options.forEach((opt, idx) => {
    const mark = opt === current ? "*" : " ";
    console.log(`    ${idx + 1}. ${opt} ${mark}`);
  });
  const choice = await ask(rl, "Choose 1-4", String(options.indexOf(current) + 1));
  const idx = Number(choice) - 1;
  if (idx >= 0 && idx < options.length) return options[idx];
  const lower = choice.toLowerCase() as ActivityKind;
  if (options.includes(lower)) return lower;
  return current;
}

async function askColor(rl: PromptSession, current: string = PROFILE_COLORS[0]): Promise<string> {
  console.log("  Theme colors:");
  PROFILE_COLORS.forEach((hex, idx) => {
    console.log(`    ${idx + 1}. ${hex}`);
  });
  const raw = await ask(rl, "Choose 1-8 or hex color", current);
  const idx = Number(raw) - 1;
  if (idx >= 0 && idx < PROFILE_COLORS.length) return PROFILE_COLORS[idx];
  if (/^#[0-9a-fA-F]{6}$/.test(raw)) return raw;
  return current;
}

async function askProfileFields(
  rl: PromptSession,
  existing?: Mode | null,
): Promise<Mode> {
  let label = existing?.label ?? "";
  while (!label.trim()) {
    label = await ask(rl, "Profile name (e.g. Studying, Coding, Deep Work)", label);
    if (!label.trim()) {
      console.log("  Profile name is required.");
    }
  }

  console.log("  Create an app at https://discord.com/developers/applications and copy its Application ID.");
  let clientId = existing?.clientId ?? "";
  while (true) {
    clientId = (await ask(rl, "Discord Application ID (leave blank for offline timer)", clientId)).trim();
    if (clientId.length === 0 || clientId.length >= 8) break;
    console.log("  That Application ID looks too short (or press Enter to leave blank).");
  }

  const activityType = await askActivityType(rl, existing?.activityType ?? "playing");
  const color = await askColor(rl, existing?.color ?? PROFILE_COLORS[0]);

  console.log("  Optional GIF presets (or paste any https:// URL):");
  SUGGESTED_PROFILE_TEMPLATES.forEach((tpl, idx) => {
    console.log(`    ${idx + 1}. ${tpl.label} GIF`);
  });
  const rawGif = await ask(rl, "GIF / Image URL (optional, or 1-4 for preset)", existing?.gifUrl ?? "");
  const gifIdx = Number(rawGif) - 1;
  const gifUrl =
    gifIdx >= 0 && gifIdx < SUGGESTED_PROFILE_TEMPLATES.length
      ? SUGGESTED_PROFILE_TEMPLATES[gifIdx].gifUrl
      : rawGif;

  const defaultTask = await ask(rl, "Default task (optional)", existing?.defaultTask ?? "");

  return {
    id: existing?.id || newId(),
    label: label.trim(),
    clientId,
    activityType,
    color,
    gifUrl: gifUrl.trim(),
    defaultTask: defaultTask.trim() || undefined,
  };
}

export async function runSetupWizard(
  state: PersistedState,
  storePath: string,
): Promise<PersistedState> {
  const rl = createPromptSession();
  try {
    console.clear();
    console.log("====================================================");
    console.log("  FOCUS (Terminal Edition) — First-Time Setup");
    console.log("====================================================");
    console.log("No hardcoded Discord IDs are used. Everything you enter");
    console.log(`is saved locally to:\n  ${storePath}\n`);

    const profile = await askProfileFields(rl, null);
    console.log("\nTimer durations:");
    const focusMinutes = await askNumber(rl, "Focus minutes", state.timer.focusMinutes);
    const shortBreakMinutes = await askNumber(rl, "Short break minutes", state.timer.shortBreakMinutes);
    const longBreakMinutes = await askNumber(rl, "Long break minutes", state.timer.longBreakMinutes);

    const existingIdx = state.modes.findIndex((m) => m.id === profile.id);
    const modes =
      existingIdx >= 0
        ? state.modes.map((m, idx) => (idx === existingIdx ? profile : m))
        : [...state.modes, profile];

    return {
      ...state,
      setupComplete: true,
      modes,
      currentModeId: profile.id,
      task: profile.defaultTask ?? state.task,
      timer: {
        ...state.timer,
        focusMinutes,
        shortBreakMinutes,
        longBreakMinutes,
      },
    };
  } finally {
    rl.close();
  }
}

export async function runProfileManager(state: PersistedState): Promise<PersistedState> {
  const rl = createPromptSession();
  let next = { ...state, modes: [...state.modes] };
  try {
    while (true) {
      console.clear();
      console.log("=== Local Profiles ===");
      if (next.modes.length === 0) {
        console.log("  (No profiles yet)");
      } else {
        next.modes.forEach((m, idx) => {
          const active = m.id === next.currentModeId ? " [ACTIVE]" : "";
          const idText = m.clientId ? `ID: ${m.clientId}` : "No Discord ID";
          console.log(`  ${idx + 1}. ${m.label}${active} · ${m.activityType} · ${idText}`);
        });
      }
      console.log("\nActions:");
      console.log("  [number] Switch to profile");
      console.log("  [a] Add new profile");
      console.log("  [e] Edit a profile");
      console.log("  [d] Delete a profile");
      console.log("  [b] Back to timer\n");

      const cmd = (await rl.question("Select: ")).trim().toLowerCase();
      if (!cmd || cmd === "b" || cmd === "q") break;

      const idx = Number(cmd) - 1;
      if (Number.isInteger(idx) && idx >= 0 && idx < next.modes.length) {
        const chosen = next.modes[idx];
        next = {
          ...next,
          currentModeId: chosen.id,
          task: chosen.defaultTask ?? next.task,
        };
        break;
      }

      if (cmd === "a") {
        console.log("\n--- New Profile ---");
        const created = await askProfileFields(rl, null);
        next.modes.push(created);
        next.currentModeId = created.id;
        next.setupComplete = true;
        if (created.defaultTask) next.task = created.defaultTask;
      } else if (cmd === "e" && next.modes.length > 0) {
        const which = Number(await rl.question("Profile number to edit: ")) - 1;
        if (which >= 0 && which < next.modes.length) {
          console.log(`\n--- Edit ${next.modes[which].label} ---`);
          next.modes[which] = await askProfileFields(rl, next.modes[which]);
        }
      } else if (cmd === "d" && next.modes.length > 0) {
        const which = Number(await rl.question("Profile number to delete: ")) - 1;
        if (which >= 0 && which < next.modes.length) {
          const removed = next.modes[which];
          next.modes = next.modes.filter((m) => m.id !== removed.id);
          if (next.currentModeId === removed.id) {
            next.currentModeId = next.modes[0]?.id ?? "";
          }
          if (next.modes.length === 0) {
            next.setupComplete = false;
          }
        }
      }
    }
    return next;
  } finally {
    rl.close();
  }
}

export async function runTaskPrompt(currentTask: string): Promise<string> {
  const rl = createPromptSession();
  try {
    console.clear();
    console.log("=== Current Task ===");
    const next = await rl.question(`Task (current: "${currentTask || "none"}", blank to clear): `);
    return next.trim();
  } finally {
    rl.close();
  }
}

export async function runTimerSettingsPrompt(state: PersistedState): Promise<PersistedState> {
  const rl = createPromptSession();
  try {
    console.clear();
    console.log("=== Timer Settings ===");
    const focusMinutes = await askNumber(rl, "Focus minutes", state.timer.focusMinutes);
    const shortBreakMinutes = await askNumber(rl, "Short break minutes", state.timer.shortBreakMinutes);
    const longBreakMinutes = await askNumber(rl, "Long break minutes", state.timer.longBreakMinutes);
    const sessionsUntilLongBreak = await askNumber(
      rl,
      "Sessions until long break",
      state.timer.sessionsUntilLongBreak,
    );
    const autoRaw = await ask(
      rl,
      "Auto-start next session? (y/n)",
      state.timer.autoStartNext ? "y" : "n",
    );
    const autoStartNext = autoRaw.toLowerCase().startsWith("y");

    return {
      ...state,
      timer: {
        ...state.timer,
        focusMinutes,
        shortBreakMinutes,
        longBreakMinutes,
        sessionsUntilLongBreak,
        autoStartNext,
      },
    };
  } finally {
    rl.close();
  }
}

export async function runAnimePrompt(state: PersistedState): Promise<PersistedState> {
  const rl = createPromptSession();
  let next = { ...state, anime: [...state.anime] };
  try {
    while (true) {
      console.clear();
      console.log("=== Anime Library ===");
      if (next.anime.length === 0) {
        console.log("  (No saved anime presets)");
      } else {
        next.anime.forEach((item, idx) => {
          const equipped = item.id === next.equippedAnimeId ? " [EQUIPPED]" : "";
          console.log(`  ${idx + 1}. ${item.name}${equipped}${item.note ? ` (${item.note})` : ""}`);
        });
      }
      console.log("\nActions:");
      console.log("  [number] Equip preset");
      console.log("  [s] Search AniList & add");
      console.log("  [u] Unequip anime");
      console.log("  [b] Back\n");

      const cmd = (await rl.question("Select: ")).trim().toLowerCase();
      if (!cmd || cmd === "b" || cmd === "q") break;
      if (cmd === "u") {
        next.equippedAnimeId = null;
        break;
      }
      const idx = Number(cmd) - 1;
      if (Number.isInteger(idx) && idx >= 0 && idx < next.anime.length) {
        next.equippedAnimeId = next.anime[idx].id;
        break;
      }
      if (cmd === "s") {
        const query = (await rl.question("Search AniList title: ")).trim();
        if (query.length < 2) continue;
        try {
          console.log("Searching AniList...");
          const hits = await searchAnime(query);
          if (hits.length === 0) {
            await rl.question("No matches. Press Enter...");
            continue;
          }
          hits.forEach((hit, hIdx) => {
            console.log(`  ${hIdx + 1}. ${hit.name}`);
          });
          const pick = Number(await rl.question("Pick number (or blank to cancel): ")) - 1;
          if (pick >= 0 && pick < hits.length) {
            const hit = hits[pick];
            const note = (await rl.question("Episode / note (optional): ")).trim();
            const gifUrl = (await rl.question("Custom GIF URL (optional): ")).trim();
            const preset: AnimePreset = {
              id: `anilist-${hit.id}`,
              name: hit.name,
              coverUrl: hit.coverUrl,
              gifUrl,
              wikiUrl: hit.wikiUrl,
              trailerUrl: hit.trailerUrl,
              note,
              anilistId: hit.id,
            };
            const existing = next.anime.some((a) => a.id === preset.id);
            next.anime = existing
              ? next.anime.map((a) => (a.id === preset.id ? preset : a))
              : [preset, ...next.anime];
            next.equippedAnimeId = preset.id;
            break;
          }
        } catch {
          await rl.question("AniList search failed. Press Enter...");
        }
      }
    }
    return next;
  } finally {
    rl.close();
  }
}

export async function createProfileInteractive(): Promise<Mode> {
  const rl = createPromptSession();
  try {
    console.log("\n=== Add Local Profile ===");
    return await askProfileFields(rl, null);
  } finally {
    rl.close();
  }
}
