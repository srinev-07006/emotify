import {
  getPreferences,
  saveLocalPreferences,
  syncPreferencesFromUser,
  saveLastResult,
  getLastResult,
} from "./dataService";

describe("dataService preferences and offline last scan cache", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  test("returns default preferences and persists valid updates", () => {
    expect(getPreferences()).toEqual({
      mode: "match",
      genre: "all",
      language: "all",
    });

    const saved = saveLocalPreferences({
      mode: "uplift",
      genre: "lofi",
      language: "hindi",
    });
    expect(saved).toEqual({
      mode: "uplift",
      genre: "lofi",
      language: "hindi",
    });
    expect(getPreferences()).toEqual(saved);
  });

  test("falls back to safe defaults for unknown preference values", () => {
    const saved = saveLocalPreferences({
      mode: "invalid",
      genre: "unknown-genre",
      language: "japanese",
    });
    expect(saved).toEqual({
      mode: "match",
      genre: "all",
      language: "japanese",
    });
  });

  test("syncs preferences from user_metadata", () => {
    const synced = syncPreferencesFromUser({
      user_metadata: {
        preferences: { mode: "uplift", genre: "indie", language: "korean" },
      },
    });
    expect(synced).toEqual({
      mode: "uplift",
      genre: "indie",
      language: "korean",
    });
    expect(getPreferences()).toEqual(synced);
  });

  test("stores and retrieves the last scan result locally", () => {
    expect(getLastResult()).toBeNull();
    saveLastResult({
      dominant: "happy",
      totalFrames: 6,
      mode: "match",
      genre: "all",
      language: "english",
      breakdown: [{ emotion: "happy", percentage: 90, songs: [] }],
    });
    const loaded = getLastResult();
    expect(loaded.dominant).toBe("happy");
    expect(loaded.language).toBe("english");
    expect(typeof loaded.savedAt).toBe("string");
  });
});
