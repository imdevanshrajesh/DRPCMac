import { describe, expect, it } from "vitest";
import { durationForPhase, formatTime, nextAfterComplete } from "./engine";
import { DEFAULT_TIMER } from "../defaults";

describe("timer engine", () => {
  it("formats remaining time", () => {
    expect(formatTime(0)).toBe("00:00");
    expect(formatTime(1500)).toBe("00:02");
    expect(formatTime(25 * 60_000)).toBe("25:00");
  });

  it("uses configured durations", () => {
    expect(durationForPhase("focus", DEFAULT_TIMER)).toBe(25 * 60_000);
    expect(durationForPhase("shortBreak", DEFAULT_TIMER)).toBe(5 * 60_000);
    expect(durationForPhase("longBreak", DEFAULT_TIMER)).toBe(15 * 60_000);
  });

  it("takes a long break after the configured number of focus sessions", () => {
    expect(nextAfterComplete("focus", 0, 4)).toEqual({
      phase: "shortBreak",
      completedInCycle: 1,
    });
    expect(nextAfterComplete("focus", 3, 4)).toEqual({
      phase: "longBreak",
      completedInCycle: 4,
    });
    expect(nextAfterComplete("longBreak", 4, 4)).toEqual({
      phase: "focus",
      completedInCycle: 0,
    });
  });
});
