import type { DragEvent } from "react";
import type { AnimePreset, Mode, TimerPhase } from "./types";

const WM = "https://upload.wikimedia.org/wikipedia/commons";

export const MODE_GIFS = {
  studying: `${WM}/f/fa/Note_Taking_-_Idil_Keysan_-_Wikimedia_Giphy_stickers_2019.gif`,
  coding: `${WM}/d/d6/Cat_Laptop_-_Idil_Keysan_-_Wikimedia_Giphy_stickers_2019.gif`,
  reading: `${WM}/3/3e/Books_-_Idil_Keysan_-_Wikimedia_Giphy_stickers_2019.gif`,
  watching: `${WM}/8/81/Mona_-_Idil_Keysan_-_Wikimedia_Giphy_stickers_2019.gif`,
} as const;

export const PHASE_GIFS: Record<TimerPhase, string> = {
  focus: MODE_GIFS.studying,
  shortBreak: `${WM}/c/cd/Tea_-_Idil_Keysan_-_Wikimedia_Giphy_stickers_2019.gif`,
  longBreak: `${WM}/9/9e/WorldTravel_-_Idil_Keysan_-_Wikimedia_Giphy_stickers_2019.gif`,
};

export function isHttpUrl(url: string | undefined | null): url is string {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function droppedHttpUrl(event: DragEvent): string | null {
  const raw =
    event.dataTransfer.getData("text/uri-list").split("\n")[0]?.trim() ||
    event.dataTransfer.getData("text/plain").trim();
  return isHttpUrl(raw) ? raw : null;
}

export function animeArtUrl(anime: AnimePreset | null): string | undefined {
  if (!anime) return undefined;
  if (isHttpUrl(anime.gifUrl)) return anime.gifUrl;
  if (isHttpUrl(anime.coverUrl)) return anime.coverUrl;
  return undefined;
}

export function modeArtUrl(mode: Mode): string | undefined {
  return isHttpUrl(mode.gifUrl) ? mode.gifUrl : undefined;
}

export function phaseArtUrl(phase: TimerPhase, phaseGifs: Record<TimerPhase, string>): string | undefined {
  const url = phaseGifs[phase];
  return isHttpUrl(url) ? url : undefined;
}
