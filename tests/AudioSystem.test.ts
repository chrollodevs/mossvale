import assert from "node:assert/strict";
import test from "node:test";

import {
  AUDIO_SETTINGS_STORAGE_KEY,
  DEFAULT_AUDIO_SETTINGS,
  loadAudioSettings,
  saveAudioSettings,
} from "../client/src/audio/AudioSettings";
import { createMossvaleTracks } from "../client/src/audio/SoundtrackController";

function createMemoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear() {
      data.clear();
    },
    getItem(key: string) {
      return data.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(data.keys())[index] ?? null;
    },
    removeItem(key: string) {
      data.delete(key);
    },
    setItem(key: string, value: string) {
      data.set(key, value);
    },
  };
}

test("audio settings persist music and sfx volumes independently", () => {
  const storage = createMemoryStorage();
  assert.deepEqual(loadAudioSettings(storage), DEFAULT_AUDIO_SETTINGS);

  saveAudioSettings({ musicVolume: 0.45, musicEnabled: false }, storage);
  const afterMusic = loadAudioSettings(storage);
  assert.equal(afterMusic.musicVolume, 0.45);
  assert.equal(afterMusic.musicEnabled, false);
  assert.equal(afterMusic.sfxVolume, DEFAULT_AUDIO_SETTINGS.sfxVolume);
  assert.equal(afterMusic.sfxEnabled, DEFAULT_AUDIO_SETTINGS.sfxEnabled);

  saveAudioSettings({ sfxVolume: 0.85, sfxEnabled: true }, storage);
  const afterSfx = loadAudioSettings(storage);
  assert.equal(afterSfx.musicVolume, 0.45);
  assert.equal(afterSfx.musicEnabled, false);
  assert.equal(afterSfx.sfxVolume, 0.85);
  assert.equal(afterSfx.sfxEnabled, true);
});

test("audio settings clamp invalid volumes and recover from corrupt JSON", () => {
  const storage = createMemoryStorage();
  saveAudioSettings({ musicVolume: 1.8, sfxVolume: -0.4 }, storage);
  const clamped = loadAudioSettings(storage);
  assert.equal(clamped.musicVolume, 1);
  assert.equal(clamped.sfxVolume, 0);

  storage.setItem(AUDIO_SETTINGS_STORAGE_KEY, "{not-valid-json");
  assert.deepEqual(loadAudioSettings(storage), DEFAULT_AUDIO_SETTINGS);
});

test("Mossvale soundtrack library includes all 6 unique tracks with zone assignments", () => {
  const tracks = createMossvaleTracks("/");
  assert.equal(tracks.length, 6);
  const sources = new Set(tracks.map((t) => t.src));
  assert.equal(sources.size, 6);

  const village = tracks.filter((t) => t.zones?.includes("village"));
  const exploration = tracks.filter((t) => t.zones?.includes("exploration"));
  const mystery = tracks.filter((t) => t.zones?.includes("mystery"));
  const combat = tracks.filter((t) => t.zones?.includes("combat"));
  const boss = tracks.filter((t) => t.zones?.includes("boss"));
  assert.ok(village.length >= 2);
  assert.ok(exploration.length >= 2);
  assert.equal(mystery.length, 2);
  assert.equal(combat.length, 1);
  assert.equal(boss.length, 1);
});

test("character and boss vocalizations resolve to public sfx asset paths", async () => {
  const { CHARACTER_VOICE_PATHS } = await import("../client/src/audio/GameAudioController");
  assert.equal(CHARACTER_VOICE_PATHS.bram, "/audio/sfx/voice-bram.mp3");
  assert.equal(CHARACTER_VOICE_PATHS.jessie, "/audio/sfx/voice-jessie.mp3");
  assert.equal(CHARACTER_VOICE_PATHS.tavi, "/audio/sfx/voice-tavi.mp3");
  assert.equal(CHARACTER_VOICE_PATHS.boss, "/audio/sfx/voice-boss.mp3");
});
