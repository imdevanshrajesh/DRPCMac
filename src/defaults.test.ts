import { describe, expect, it } from "vitest";
import { defaultPersisted, mergePersisted } from "./defaults";
import {
  activeClientId,
  addProfile,
  completeSetup,
  currentMode,
  deleteProfile,
  getState,
  hydrate,
  setMode,
} from "./store";

describe("defaults & local profiles", () => {
  it("starts unconfigured with no hardcoded Discord IDs", () => {
    const fresh = defaultPersisted();
    expect(fresh.setupComplete).toBe(false);
    expect(fresh.clientId).toBe("");
    expect(fresh.modes).toEqual([]);
    expect(fresh.currentModeId).toBe("");
  });

  it("ignores legacy default client IDs when migrating old unconfigured state", () => {
    const merged = mergePersisted({
      modes: [
        {
          id: "studying",
          label: "Studying",
          clientId: "1548995386084163596",
        },
      ],
    });
    expect(merged.setupComplete).toBe(false);
    expect(merged.modes).toEqual([]);
  });

  it("preserves user-configured profiles across reload", () => {
    const merged = mergePersisted({
      setupComplete: true,
      currentModeId: "custom-1",
      modes: [
        {
          id: "custom-1",
          label: "Deep Work",
          color: "#3d5a80",
          activityType: "listening",
          gifUrl: "https://example.com/study.gif",
          clientId: "123456789012345678",
          defaultTask: "Writing Rust",
        },
      ],
    });
    expect(merged.setupComplete).toBe(true);
    expect(merged.currentModeId).toBe("custom-1");
    expect(merged.modes).toHaveLength(1);
    expect(merged.modes[0]).toMatchObject({
      label: "Deep Work",
      activityType: "listening",
      clientId: "123456789012345678",
      defaultTask: "Writing Rust",
    });
  });

  it("supports setup completion, adding, switching, and deleting local profiles", () => {
    hydrate({});
    expect(getState().setupComplete).toBe(false);
    expect(getState().modes).toHaveLength(0);

    const first = completeSetup(
      {
        label: "Coding",
        clientId: "999888777666555444",
        activityType: "playing",
        color: "#3d5a80",
        gifUrl: "",
        defaultTask: "API refactor",
      },
      { focusMinutes: 50 },
    );

    expect(getState().setupComplete).toBe(true);
    expect(getState().timer.focusMinutes).toBe(50);
    expect(currentMode().id).toBe(first.id);
    expect(activeClientId()).toBe("999888777666555444");
    expect(getState().task).toBe("API refactor");

    const second = addProfile({
      label: "Anime Night",
      clientId: "111222333444555666",
      activityType: "watching",
      color: "#6c4a9e",
      gifUrl: "",
      defaultTask: "Episode 1",
    });
    expect(getState().modes).toHaveLength(2);
    expect(currentMode().id).toBe(second.id);
    expect(getState().task).toBe("Episode 1");

    setMode(first.id);
    expect(currentMode().id).toBe(first.id);
    expect(getState().task).toBe("API refactor");

    deleteProfile(first.id);
    expect(getState().modes).toHaveLength(1);
    expect(currentMode().id).toBe(second.id);

    deleteProfile(second.id);
    expect(getState().modes).toHaveLength(0);
    expect(getState().setupComplete).toBe(false);
  });
});
