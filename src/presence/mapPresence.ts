import type { AnimePreset, Mode, PresencePreview, TimerPhase, TimerRuntime } from "../types";
import { animeArtUrl, isHttpUrl, modeArtUrl, phaseArtUrl } from "../media";
import { formatTime, phaseLabel } from "../timer/engine";

export interface MapPresenceInput {
  mode: Mode;
  anime: AnimePreset | null;
  task: string;
  timer: TimerRuntime;
  phaseGifs: Record<TimerPhase, string>;
}

function clamp(text: string, min = 2, max = 128): string {
  const trimmed = text.replace(/\s+/g, " ").trim();
  const value = trimmed.length > 0 ? trimmed : "Focus";
  if (value.length < min) return value.padEnd(min, ".");
  return value.slice(0, max);
}

export function mapPresence(input: MapPresenceInput): PresencePreview {
  const { mode, anime, timer, phaseGifs } = input;
  const task = input.task.trim();
  const watchingAnime = mode.activityType === "watching" ? anime : null;
  const details = watchingAnime
    ? clamp(watchingAnime.name)
    : clamp(task ? `${mode.label} • ${task}` : mode.label);

  const extra = watchingAnime ? watchingAnime.note || task : "";
  let state: string;
  if (timer.running) {
    state = extra ? `${extra} • ${phaseLabel(timer.phase)}` : phaseLabel(timer.phase);
  } else if (timer.endsAt) {
    state = extra ? `${extra} • Paused` : "Paused";
  } else {
    state = extra || "Ready";
  }

  const buttons: PresencePreview["buttons"] = [];
  if (anime?.wikiUrl && isHttpUrl(anime.wikiUrl)) {
    buttons.push({ label: "Wiki", url: anime.wikiUrl });
  }
  if (anime?.trailerUrl && isHttpUrl(anime.trailerUrl) && buttons.length < 2) {
    buttons.push({ label: "Trailer", url: anime.trailerUrl });
  }

  const remaining = timer.running && timer.endsAt ? Math.max(0, timer.endsAt - Date.now()) : 0;
  const timeLabel = timer.running
    ? `${formatTime(timer.remainingMs || remaining)} left`
    : timer.endsAt
      ? "Paused"
      : "";

  const art = pickArt(mode, anime, timer.phase, phaseGifs);

  const resolvedActivity = watchingAnime ? "watching" : mode.activityType;
  const headerKind =
    resolvedActivity === "watching"
      ? "Watching"
      : resolvedActivity === "listening"
        ? "Listening"
        : resolvedActivity === "competing"
          ? "Competing"
          : "Playing";
  const appName = mode.label.trim() || "Focus";

  return {
    details: clamp(details),
    state: clamp(state),
    activityType: resolvedActivity,
    largeImage: art.largeImage,
    largeText: art.largeText,
    smallImage: art.smallImage,
    smallText: art.smallText,
    end: timer.running && timer.endsAt ? Math.floor(timer.endsAt / 1000) : undefined,
    buttons,
    header: `${headerKind} ${appName}`,
    headerKind,
    appName,
    timeLabel,
  };
}

function pickArt(
  mode: Mode,
  anime: AnimePreset | null,
  phase: TimerPhase,
  phaseGifs: Record<TimerPhase, string>,
): Pick<PresencePreview, "largeImage" | "largeText" | "smallImage" | "smallText"> {
  const animeArt = animeArtUrl(anime);
  const modeArt = modeArtUrl(mode);
  const breakArt = phase !== "focus" ? phaseArtUrl(phase, phaseGifs) : undefined;

  if (animeArt) {
    const small =
      breakArt && breakArt !== animeArt
        ? breakArt
        : modeArt && modeArt !== animeArt
          ? modeArt
          : undefined;
    return {
      largeImage: animeArt,
      largeText: clamp(anime?.name || mode.label),
      smallImage: small,
      smallText: small === breakArt ? phaseLabel(phase) : mode.label,
    };
  }

  if (breakArt) {
    return {
      largeImage: breakArt,
      largeText: phaseLabel(phase),
      smallImage: modeArt && modeArt !== breakArt ? modeArt : undefined,
      smallText: mode.label,
    };
  }

  return {
    largeImage: modeArt,
    largeText: mode.label,
  };
}
