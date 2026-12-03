import assert from "node:assert/strict";
import { test } from "node:test";

import {
  CHARACTER_PROFILE_STORAGE_KEY,
  createCharacterProfile,
  loadCharacterProfile,
  normalizeCharacterName,
  saveCharacterProfile,
  type CharacterProfile,
} from "../client/src/systems/CharacterProfile";

class MemoryStorage {
  private readonly values = new Map<string, string>();

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }
}

test("character names normalize spacing and preserve international letters", () => {
  assert.equal(normalizeCharacterName("  Éloi   Bensaïd  "), "Éloi Bensaïd");
  assert.equal(normalizeCharacterName(""), null);
  assert.equal(normalizeCharacterName("A name"), "A name");
  assert.equal(normalizeCharacterName("a".repeat(17)), null);
  assert.equal(normalizeCharacterName("<script>"), null);
  assert.equal(normalizeCharacterName(" -bad"), null);
});

test("character profile creation rejects unavailable appearances", () => {
  assert.deepEqual(createCharacterProfile(" Rowan ", "river"), {
    name: "Rowan",
    appearanceId: "river",
  });
  assert.throws(() => createCharacterProfile("Rowan", "wizard"), RangeError);
});

test("character profiles round-trip through session storage", () => {
  const storage = new MemoryStorage();
  const profile: CharacterProfile = {
    name: "Rowan",
    appearanceId: "heather",
  };

  assert.equal(loadCharacterProfile(storage), null);
  saveCharacterProfile(storage, profile);
  assert.equal(
    storage.getItem(CHARACTER_PROFILE_STORAGE_KEY),
    JSON.stringify(profile),
  );
  assert.deepEqual(loadCharacterProfile(storage), profile);
});

test("invalid saved profiles fail explicitly rather than creating a fallback", () => {
  const storage = new MemoryStorage();
  storage.setItem(CHARACTER_PROFILE_STORAGE_KEY, "{");
  assert.throws(() => loadCharacterProfile(storage), /invalid JSON/);

  storage.setItem(CHARACTER_PROFILE_STORAGE_KEY, JSON.stringify({ name: "Rowan" }));
  assert.throws(
    () => loadCharacterProfile(storage),
    /available character appearances/,
  );
});
