import { describe, expect, it } from "vitest";
import { mapPresence } from "./mapPresence";
import { MODE_GIFS, PHASE_GIFS } from "../media";
import type { AnimePreset, Mode, TimerRuntime } from "../types";

const studying: Mode = {
  id: "studying",
  label: "Studying",
  color: "#ba4949",
  activityType: "playing",
  gifUrl: MODE_GIFS.studying,
  clientId: "1",
};

const watching: Mode = {
  id: "watching",
  label: "Watching",
  color: "#6c4a9e",
  activityType: "watching",
  gifUrl: MODE_GIFS.watching,
  clientId: "2",
};

const anime: AnimePreset = {
  id: "1",
  name: "Steins;Gate",
  coverUrl: "https://example.com/cover.jpg",
  gifUrl: "",
  wikiUrl: "https://en.wikipedia.org/wiki/Steins;Gate",
  trailerUrl: "https://www.youtube.com/watch?v=abc",
  note: "Episode 12",
};

const idle: TimerRuntime = {
  phase: "focus",
  remainingMs: 25 * 60_000,
  running: false,
  endsAt: null,
  completedInCycle: 0,
};

describe("mapPresence", () => {
  it("uses mode gif when no anime is equipped", () => {
    const preview = mapPresence({
      mode: studying,
      anime: null,
      task: "linear algebra",
      timer: idle,
      phaseGifs: PHASE_GIFS,
    });
    expect(preview.header).toBe("Playing Studying");
    expect(preview.headerKind).toBe("Playing");
    expect(preview.appName).toBe("Studying");
    expect(preview.details).toBe("Studying • linear algebra");
    expect(preview.state).toBe("Ready");
    expect(preview.buttons).toEqual([]);
    expect(preview.end).toBeUndefined();
    expect(preview.largeImage).toBe(MODE_GIFS.studying);
  });

  it("adds wiki and trailer buttons when an anime is equipped", () => {
    const preview = mapPresence({
      mode: watching,
      anime,
      task: "",
      timer: {
        ...idle,
        running: true,
        endsAt: Date.now() + 60_000,
        remainingMs: 60_000,
      },
      phaseGifs: PHASE_GIFS,
    });
    expect(preview.header).toBe("Watching Watching");
    expect(preview.appName).toBe("Watching");
    expect(preview.details).toBe("Steins;Gate");
    expect(preview.state).toContain("Episode 12");
    expect(preview.buttons).toEqual([
      { label: "Wiki", url: anime.wikiUrl },
      { label: "Trailer", url: anime.trailerUrl },
    ]);
    expect(preview.end).toBeGreaterThan(0);
    expect(preview.largeImage).toBe(anime.coverUrl);
    expect(preview.smallImage).toBe(MODE_GIFS.watching);
  });

  it("uses the break gif during a short break", () => {
    const preview = mapPresence({
      mode: studying,
      anime: null,
      task: "",
      timer: { ...idle, phase: "shortBreak" },
      phaseGifs: PHASE_GIFS,
    });
    expect(preview.largeImage).toBe(PHASE_GIFS.shortBreak);
    expect(preview.smallImage).toBe(MODE_GIFS.studying);
  });

  it("marks paused sessions without an end timestamp", () => {
    const preview = mapPresence({
      mode: studying,
      anime: null,
      task: "essay",
      timer: { ...idle, endsAt: Date.now(), remainingMs: 12_000 },
      phaseGifs: PHASE_GIFS,
    });
    expect(preview.state).toBe("Paused");
    expect(preview.end).toBeUndefined();
    expect(preview.timeLabel).toBe("Paused");
  });
});
