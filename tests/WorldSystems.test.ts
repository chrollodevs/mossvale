import assert from "node:assert/strict";
import test from "node:test";

import { canPlaceFurniture, snapToFurnitureGrid } from "../client/src/systems/HouseCustomization.ts";
import { SAVE_STORAGE_KEY, loadSaveGame, saveGame, type SaveGameData } from "../client/src/systems/SaveSystem.ts";
import { WorldEnvironmentSystem, computeAmbientTint, formatGameTime, getDayPhase } from "../client/src/systems/WorldEnvironmentSystem.ts";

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
    storyEvents: ["found-creek-waymark", "defeated-hollow-chief", "defeated-echo-warden", "defeated-necromancer"],
    inventoryStacks: [{ itemId: "glowmoss", quantity: 3 }],
    inventorySlots: Array.from({ length: 16 }, (_, index) =>
      index === 4 ? { itemId: "glowmoss" as const, quantity: 3 } : null,
    ),
    equippedWeaponId: "creekstone_spear",
    equippedCapeId: "storm_cape",
    hp: 85,
    maxHp: 130,
    openedCaches: ["south-meadow-cache"],
    waystoneInspected: true,
    unlockedRegions: ["mossvale", "whispering_hollow", "merebridge_ward", "echoing_depths"],
    currentRegion: "echoing_depths",
    playerPosition: { x: 420, y: 510 },
    timeMinutes: 720,
    houseFurniture: [{ id: "f1", furnitureId: "oak_table", x: 320, y: 320 }],
    unlockedFurniture: ["oak_table", "crystal_lantern"],
    coins: 47,
    claimedRewardIds: ["story:found-creek-waymark"],
    storageChests: [],
  };

  saveGame(storage, data);
  const loaded = loadSaveGame(storage);
  assert.deepEqual(loaded, data);
  assert.equal(loaded?.currentRegion, "echoing_depths");
  assert.ok(loaded?.storyEvents.includes("defeated-echo-warden"));
  assert.ok(loaded?.storyEvents.includes("defeated-necromancer"));

  storage.setItem(SAVE_STORAGE_KEY, "{not valid json");
  assert.equal(loadSaveGame(storage), null);
});

test("older v1 saves preserve progress and initialize Bridge Marks to zero", () => {
  const storage = createMemoryStorage();
  storage.setItem(SAVE_STORAGE_KEY, JSON.stringify({
    version: 1,
    profile: { name: "Rowan", appearanceId: "fern" },
    storyEvents: ["entered-whispering-hollow"],
    inventoryStacks: [{ itemId: "bonebound_blade", quantity: 1 }],
    equippedWeaponId: "bonebound_blade",
    hp: 72,
    maxHp: 100,
    openedCaches: ["first"],
    waystoneInspected: true,
    unlockedRegions: ["mossvale", "whispering_hollow"],
    currentRegion: "whispering_hollow",
    playerPosition: { x: 700, y: 300 },
    timeMinutes: 650,
    houseFurniture: [],
    unlockedFurniture: ["oak_table"],
  }));
  const loaded = loadSaveGame(storage);
  assert.equal(loaded?.coins, 0);
  assert.deepEqual(loaded?.claimedRewardIds, []);
  assert.equal(loaded?.currentRegion, "whispering_hollow");
  assert.deepEqual(loaded?.inventoryStacks, [{ itemId: "bonebound_blade", quantity: 1 }]);
  assert.equal(loaded?.hp, 72);
  assert.deepEqual(loaded?.storyEvents, ["entered-whispering-hollow"]);
  assert.equal(loaded?.equippedCapeId, null);
});

test("v1 saves retain the Siltglass discovery and crafted maul without a schema reset", () => {
  const storage = createMemoryStorage();
  const data: SaveGameData = {
    version: 1,
    profile: { name: "Rowan", appearanceId: "fern" },
    storyEvents: ["defeated-hollow-chief"],
    inventoryStacks: [
      { itemId: "counterweight_shard", quantity: 1 },
      { itemId: "chainbreaker_maul", quantity: 1 },
    ],
    equippedWeaponId: "chainbreaker_maul",
    hp: 100,
    maxHp: 100,
    openedCaches: ["siltglass-counterweight-shard"],
    waystoneInspected: false,
    unlockedRegions: ["mossvale", "whispering_hollow", "echoing_depths"],
    currentRegion: "echoing_depths",
    playerPosition: { x: 640, y: 738 },
    timeMinutes: 800,
    houseFurniture: [],
    unlockedFurniture: ["oak_table"],
    coins: 0,
    claimedRewardIds: [],
    equippedCapeId: null,
    storageChests: [],
  };

  saveGame(storage, data);
  assert.deepEqual(loadSaveGame(storage), data);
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

test("rain and night ambient tints preserve readable world contrast", () => {
  const clearNight = computeAmbientTint(1260, 0);
  const rainyNight = computeAmbientTint(1260, 1);
  const rainyEvening = computeAmbientTint(1140, 1);

  assert.ok(rainyNight.alpha <= 0.33);
  assert.ok(rainyEvening.alpha <= 0.33);
  assert.ok(rainyNight.alpha < 0.42);
  assert.ok(rainyNight.alpha > clearNight.alpha);
});

test("HouseCustomization snaps to grid and prevents overlapping fixed or placed furniture", () => {
  assert.equal(snapToFurnitureGrid(167), 160);
  assert.equal(canPlaceFurniture(150, 164, "oak_table", []), false); // overlaps fireplace
  assert.equal(canPlaceFurniture(812, 366, "oak_table", []), false); // overlaps the source-art bed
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
