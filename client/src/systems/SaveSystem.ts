import {
  isCharacterProfile,
  type CharacterProfile,
} from "./CharacterProfile";
import {
  INVENTORY_SLOT_COUNT,
  type InventorySlot,
  type InventoryStack,
} from "./Inventory";
import { ITEM_DEFINITIONS, type ItemId } from "./ItemDefinitions";
import type { ChapterEvent } from "./StoryChapter";
import { WEAPON_DEFINITIONS, type WeaponId } from "./WeaponDefinitions";
import type { WeaponMastery } from "./CombatMath";
import { MAX_PLACED_STORAGE_CHESTS, STORAGE_CHEST_CAPACITY, type StoredChestData } from "./StorageChest";
import { isCapeId, type CapeId } from "./CosmeticDefinitions";
import { DEFAULT_APPEARANCE_ID, isPlayerAppearanceId, type PlayerAppearanceId } from "./CharacterProfile";

export type RegionId = "mossvale" | "whispering_hollow" | "merebridge_ward" | "echoing_depths" | "lowharbor";

export type FurnitureId =
  | "oak_table"
  | "potted_fern"
  | "bookshelf"
  | "woven_rug"
  | "crystal_lantern"
  | "storage_chest";

export interface PlacedFurnitureItem {
  readonly id: string;
  readonly furnitureId: FurnitureId;
  readonly x: number;
  readonly y: number;
}

export const SAVE_VERSION = 1;
export const SAVE_STORAGE_KEY = "qlab.save.v1";

export interface SaveGameData {
  readonly version: 1;
  readonly profile: CharacterProfile;
  readonly storyEvents: readonly ChapterEvent[];
  readonly inventoryStacks: readonly InventoryStack[];
  /** Slot layout is optional so legacy v1 saves remain readable. */
  readonly inventorySlots?: readonly InventorySlot[];
  readonly equippedWeaponId: WeaponId;
  /** Added compatibly to v1 saves; older saves begin with zero weapon mastery. */
  readonly weaponMastery?: WeaponMastery;
  /** Optional so existing v1 saves continue to load unchanged. */
  readonly equippedCapeId?: CapeId | null;
  /** Optional ownership fields keep prior v1 saves readable. */
  readonly ownedCapeIds?: readonly CapeId[];
  readonly ownedAppearanceIds?: readonly PlayerAppearanceId[];
  /** Optional tool slot; older saves load with no equipped tool. */
  readonly equippedToolId?: "explorer_pick" | null;
  readonly hp: number;
  readonly maxHp: number;
  readonly openedCaches: readonly string[];
  readonly waystoneInspected: boolean;
  readonly unlockedRegions: readonly RegionId[];
  readonly currentRegion: RegionId;
  readonly playerPosition: { readonly x: number; readonly y: number };
  readonly timeMinutes: number;
  readonly houseFurniture: readonly PlacedFurnitureItem[];
  readonly unlockedFurniture: readonly FurnitureId[];
  /** Added compatibly to v1 saves; older saves load with a zero balance. */
  readonly coins?: number;
  readonly claimedRewardIds?: readonly string[];
  /** Optional for compatibility with saves created before personal chests. */
  readonly storageChests?: readonly StoredChestData[];
}

type SaveStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const VALID_FURNITURE_IDS = new Set<string>([
  "oak_table",
  "potted_fern",
  "bookshelf",
  "woven_rug",
  "crystal_lantern",
  "storage_chest",
]);

function isRegionId(value: unknown): value is RegionId {
  return value === "mossvale" || value === "whispering_hollow" || value === "merebridge_ward" || value === "echoing_depths" || value === "lowharbor";
}

function isWeaponId(value: unknown): value is WeaponId {
  return (
    typeof value === "string" &&
    Object.prototype.hasOwnProperty.call(WEAPON_DEFINITIONS, value)
  );
}

function isItemId(value: unknown): value is ItemId {
  return (
    typeof value === "string" &&
    Object.prototype.hasOwnProperty.call(ITEM_DEFINITIONS, value)
  );
}

function isFurnitureId(value: unknown): value is FurnitureId {
  return typeof value === "string" && VALID_FURNITURE_IDS.has(value);
}

export function loadSaveGame(storage: SaveStorage): SaveGameData | null {
  const raw = storage.getItem(SAVE_STORAGE_KEY);
  if (raw === null) {
    return null;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }

  if (typeof parsed !== "object" || parsed === null) {
    return null;
  }

  const record = parsed as Record<string, unknown>;
  if (record.version !== SAVE_VERSION || !isCharacterProfile(record.profile)) {
    return null;
  }

  const storyEvents = Array.isArray(record.storyEvents)
    ? record.storyEvents.filter((e): e is ChapterEvent => typeof e === "string")
    : [];

  const inventoryStacks: InventoryStack[] = [];
  if (Array.isArray(record.inventoryStacks)) {
    for (const entry of record.inventoryStacks) {
      if (
        typeof entry === "object" &&
        entry !== null &&
        "itemId" in entry &&
        "quantity" in entry &&
        isItemId(entry.itemId) &&
        typeof entry.quantity === "number" &&
        Number.isInteger(entry.quantity) &&
        entry.quantity > 0
      ) {
        const instanceId = "instanceId" in entry ? entry.instanceId : undefined;
        if (instanceId !== undefined &&
          (entry.itemId !== "storage_chest" || typeof instanceId !== "string" || !/^[a-zA-Z0-9_-]{1,80}$/.test(instanceId) || entry.quantity !== 1)) continue;
        inventoryStacks.push({ itemId: entry.itemId, quantity: entry.quantity, ...(instanceId === undefined ? {} : { instanceId }) });
      }
    }
  }

  let inventorySlots: InventorySlot[] | undefined;
  if (
    Array.isArray(record.inventorySlots) &&
    record.inventorySlots.length <= INVENTORY_SLOT_COUNT
  ) {
    const parsedSlots: InventorySlot[] = [];
    let valid = true;
    for (const entry of record.inventorySlots) {
      if (entry === null) {
        parsedSlots.push(null);
      } else if (
        typeof entry === "object" &&
        "itemId" in entry &&
        "quantity" in entry &&
        isItemId(entry.itemId) &&
        typeof entry.quantity === "number" &&
        Number.isInteger(entry.quantity) &&
        entry.quantity > 0
      ) {
        const instanceId = "instanceId" in entry ? entry.instanceId : undefined;
        if (instanceId !== undefined &&
          (entry.itemId !== "storage_chest" || typeof instanceId !== "string" || !/^[a-zA-Z0-9_-]{1,80}$/.test(instanceId) || entry.quantity !== 1)) {
          valid = false;
          break;
        }
        parsedSlots.push({ itemId: entry.itemId, quantity: entry.quantity, ...(instanceId === undefined ? {} : { instanceId }) });
      } else {
        valid = false;
        break;
      }
    }
    if (valid) inventorySlots = parsedSlots;
  }

  const equippedWeaponId: WeaponId = isWeaponId(record.equippedWeaponId)
    ? record.equippedWeaponId
    : "ashwood_staff";
  const equippedCapeId: CapeId | null = isCapeId(record.equippedCapeId)
    ? record.equippedCapeId
    : null;
  const ownedCapeIds = new Set<CapeId>(
    Array.isArray(record.ownedCapeIds) ? record.ownedCapeIds.filter(isCapeId) : [],
  );
  if (equippedCapeId !== null) ownedCapeIds.add(equippedCapeId);
  for (const stack of [...inventoryStacks, ...(inventorySlots ?? []).filter((slot): slot is InventoryStack => slot !== null)]) {
    const definition = ITEM_DEFINITIONS[stack.itemId];
    if ("capeId" in definition && definition.capeId !== undefined) ownedCapeIds.add(definition.capeId);
  }
  const ownedAppearanceIds = new Set<PlayerAppearanceId>(
    Array.isArray(record.ownedAppearanceIds)
      ? record.ownedAppearanceIds.filter(isPlayerAppearanceId)
      : [],
  );
  // Keep each save's existing palette and give every character the same sensible base coat.
  ownedAppearanceIds.add(record.profile.appearanceId);
  ownedAppearanceIds.add(DEFAULT_APPEARANCE_ID);
  const equippedToolId: "explorer_pick" | null = record.equippedToolId === "explorer_pick"
    ? "explorer_pick"
    : null;

  let weaponMastery: WeaponMastery | undefined;
  if (typeof record.weaponMastery === "object" && record.weaponMastery !== null && !Array.isArray(record.weaponMastery)) {
    weaponMastery = {};
    for (const [id, xp] of Object.entries(record.weaponMastery)) {
      if (isWeaponId(id) && typeof xp === "number" && Number.isSafeInteger(xp) && xp >= 0 && xp <= 100_000) {
        weaponMastery[id] = xp;
      }
    }
  }
  if (weaponMastery !== undefined) {
    const normalized: WeaponMastery = {};
    for (const weaponId of Object.keys(WEAPON_DEFINITIONS) as WeaponId[]) {
      const xp = weaponMastery[weaponId];
      if (xp !== undefined) normalized[weaponId] = xp;
    }
    weaponMastery = normalized;
  }

  const maxHp =
    typeof record.maxHp === "number" && record.maxHp >= 100 ? record.maxHp : 100;
  const hp =
    typeof record.hp === "number" && record.hp > 0
      ? Math.min(maxHp, record.hp)
      : maxHp;

  const openedCaches = Array.isArray(record.openedCaches)
    ? record.openedCaches.filter((id): id is string => typeof id === "string")
    : [];

  const unlockedRegions = Array.isArray(record.unlockedRegions)
    ? record.unlockedRegions.filter(isRegionId)
    : (["mossvale"] as RegionId[]);

  const currentRegion: RegionId = isRegionId(record.currentRegion)
    ? record.currentRegion
    : "mossvale";

  const pos = record.playerPosition as Record<string, unknown> | undefined;
  const playerPosition =
    pos !== undefined &&
    typeof pos.x === "number" &&
    typeof pos.y === "number" &&
    Number.isFinite(pos.x) &&
    Number.isFinite(pos.y)
      ? { x: pos.x, y: pos.y }
      : { x: 600, y: 510 };

  const timeMinutes =
    typeof record.timeMinutes === "number" && Number.isFinite(record.timeMinutes)
      ? ((record.timeMinutes % 1440) + 1440) % 1440
      : 510;

  const houseFurniture: PlacedFurnitureItem[] = [];
  if (Array.isArray(record.houseFurniture)) {
    for (const item of record.houseFurniture) {
      if (
        typeof item === "object" &&
        item !== null &&
        "id" in item &&
        "furnitureId" in item &&
        "x" in item &&
        "y" in item &&
        typeof item.id === "string" &&
        isFurnitureId(item.furnitureId) &&
        typeof item.x === "number" &&
        typeof item.y === "number"
      ) {
        houseFurniture.push({
          id: item.id,
          furnitureId: item.furnitureId,
          x: item.x,
          y: item.y,
        });
      }
    }
  }

  const unlockedFurniture = Array.isArray(record.unlockedFurniture)
    ? record.unlockedFurniture.filter(isFurnitureId)
    : (["oak_table", "potted_fern", "bookshelf", "woven_rug"] as FurnitureId[]);
  const coins =
    typeof record.coins === "number" && Number.isSafeInteger(record.coins) && record.coins >= 0
      ? record.coins
      : 0;
  const claimedRewardIds = Array.isArray(record.claimedRewardIds)
    ? record.claimedRewardIds.filter((id): id is string => typeof id === "string")
    : [];

  const storageChests: StoredChestData[] = [];
  const chestIds = new Set<string>();
  let outdoorChestCount = 0;
  if (Array.isArray(record.storageChests)) {
    for (const chest of record.storageChests) {
      const location = typeof chest === "object" && chest !== null && "location" in chest
        ? chest.location
        : "world";
      if (
        typeof chest !== "object" || chest === null ||
        !("id" in chest) || !("x" in chest) || !("y" in chest) || !("slots" in chest) ||
        typeof chest.id !== "string" || !/^[a-zA-Z0-9_-]{1,80}$/.test(chest.id) || chestIds.has(chest.id) ||
        typeof chest.x !== "number" || !Number.isFinite(chest.x) || chest.x < 36 || chest.x > 2844 ||
        typeof chest.y !== "number" || !Number.isFinite(chest.y) || chest.y < 36 || chest.y > 2044 ||
        (location !== "world" && location !== "house" && location !== "carried") ||
        (location === "world" && outdoorChestCount >= MAX_PLACED_STORAGE_CHESTS) ||
        !Array.isArray(chest.slots) || chest.slots.length > STORAGE_CHEST_CAPACITY
      ) continue;
      const slots: InventorySlot[] = [];
      let valid = true;
      for (const entry of chest.slots) {
        if (entry === null) {
          slots.push(null);
        } else if (
          typeof entry === "object" && entry !== null &&
          "itemId" in entry && "quantity" in entry
        ) {
          const itemId: unknown = entry.itemId;
          const quantity: unknown = entry.quantity;
          if (
            isItemId(itemId) && itemId !== "storage_chest" &&
            typeof quantity === "number" && Number.isInteger(quantity) &&
            quantity > 0 && quantity <= ITEM_DEFINITIONS[itemId].maxStack
          ) {
            slots.push({ itemId, quantity });
          } else {
            valid = false;
            break;
          }
        } else {
          valid = false;
          break;
        }
      }
      if (!valid) continue;
      chestIds.add(chest.id);
      if (location === "world") outdoorChestCount += 1;
      storageChests.push({ id: chest.id, x: chest.x, y: chest.y, slots, location });
    }
  }

  return {
    version: SAVE_VERSION,
    profile: record.profile,
    storyEvents,
    inventoryStacks,
    ...(inventorySlots === undefined ? {} : { inventorySlots }),
    equippedWeaponId,
    ...(weaponMastery === undefined ? {} : { weaponMastery }),
    equippedCapeId,
    ownedCapeIds: [...ownedCapeIds],
    ownedAppearanceIds: [...ownedAppearanceIds],
    equippedToolId,
    hp,
    maxHp,
    openedCaches,
    waystoneInspected: Boolean(record.waystoneInspected),
    unlockedRegions: unlockedRegions.length > 0 ? unlockedRegions : ["mossvale"],
    currentRegion,
    playerPosition,
    timeMinutes,
    houseFurniture,
    unlockedFurniture,
    coins,
    claimedRewardIds,
    storageChests,
  };
}

export function saveGame(storage: SaveStorage, data: SaveGameData): void {
  storage.setItem(SAVE_STORAGE_KEY, JSON.stringify(data));
}

export function clearSaveGame(storage: SaveStorage): void {
  storage.removeItem(SAVE_STORAGE_KEY);
}
