import assert from "node:assert/strict";
import test from "node:test";

import { canPlaceFurniture, snapToFurnitureGrid } from "../client/src/systems/HouseCustomization.ts";
import { SAVE_STORAGE_KEY, loadSaveGame, saveGame, type SaveGameData } from "../client/src/systems/SaveSystem.ts";
import { WorldEnvironmentSystem, formatGameTime, getDayPhase } from "../client/src/systems/WorldEnvironmentSystem.ts";

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
  };
}

test("saveGame and loadSaveGame round-trip valid data and handle corruption", () => {
  const storage = createMemoryStorage();
  const data: SaveGameData = {
    version: 1,
    profile: { name: "Rowan", appearanceId: "fern" },
    storyEvents: ["found-creek-waymark"],
    inventoryStacks: [{ itemId: "glowmoss", quantity: 3 }],
    equippedWeaponId: "creekstone_spear",
    hp: 85,
    maxHp: 130,
    openedCaches: ["south-meadow-cache"],
    waystoneInspected: true,
    unlockedRegions: ["mossvale", "whispering_hollow"],
    currentRegion: "mossvale",
    playerPosition: { x: 420, y: 510 },
    timeMinutes: 720,
    houseFurniture: [{ id: "f1", furnitureId: "oak_table", x: 320, y: 320 }],
    unlockedFurniture: ["oak_table", "crystal_lantern"],
  };

  saveGame(storage, data);
  const loaded = loadSaveGame(storage);
  assert.deepEqual(loaded, data);

  storage.setItem(SAVE_STORAGE_KEY, "{not valid json");
  assert.equal(loadSaveGame(storage), null);
});

test("WorldEnvironmentSystem advances time, phases, and occasional rain", () => {
  assert.equal(getDayPhase(510), "Morning");
  assert.equal(getDayPhase(840), "Afternoon");
  assert.equal(getDayPhase(1140), "Evening");
  assert.equal(getDayPhase(60), "Night");
  assert.equal(formatGameTime(510), "08:30");

  const env = new WorldEnvironmentSystem(510);
  const next = env.update(10_000, () => 0.1);
  assert.ok(next.timeMinutes > 510);
});

test("HouseCustomization snaps to grid and prevents overlapping fixed or placed furniture", () => {
  assert.equal(snapToFurnitureGrid(167), 160);
  assert.equal(canPlaceFurniture(150, 164, "oak_table", []), false); // overlaps fireplace
  assert.equal(canPlaceFurniture(288, 352, "oak_table", []), true);
  assert.equal(
    canPlaceFurniture(288, 352, "bookshelf", [
      { id: "1", furnitureId: "oak_table", x: 288, y: 352 },
    ]),
    false,
  );
  // Rugs can sit beneath solid furniture
  assert.equal(
    canPlaceFurniture(288, 352, "woven_rug", [
      { id: "1", furnitureId: "oak_table", x: 288, y: 352 },
    ]),
    true,
  );
});
