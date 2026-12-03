import {
  isCharacterProfile,
  type CharacterProfile,
} from "./CharacterProfile";
import type { InventoryStack } from "./Inventory";
import { ITEM_DEFINITIONS, type ItemId } from "./ItemDefinitions";
import type { ChapterEvent } from "./StoryChapter";
import { WEAPON_DEFINITIONS, type WeaponId } from "./WeaponDefinitions";

export type RegionId = "mossvale" | "whispering_hollow";

export type FurnitureId =
  | "oak_table"
  | "potted_fern"
  | "bookshelf"
  | "woven_rug"
  | "crystal_lantern";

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
  readonly equippedWeaponId: WeaponId;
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
}

type SaveStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const VALID_FURNITURE_IDS = new Set<string>([
  "oak_table",
  "potted_fern",
  "bookshelf",
  "woven_rug",
  "crystal_lantern",
]);

function isRegionId(value: unknown): value is RegionId {
  return value === "mossvale" || value === "whispering_hollow";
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
        inventoryStacks.push({ itemId: entry.itemId, quantity: entry.quantity });
      }
    }
  }

  const equippedWeaponId: WeaponId = isWeaponId(record.equippedWeaponId)
    ? record.equippedWeaponId
    : "ashwood_staff";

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

  return {
    version: SAVE_VERSION,
    profile: record.profile,
    storyEvents,
    inventoryStacks,
    equippedWeaponId,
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
  };
}

export function saveGame(storage: SaveStorage, data: SaveGameData): void {
  storage.setItem(SAVE_STORAGE_KEY, JSON.stringify(data));
}

export function clearSaveGame(storage: SaveStorage): void {
  storage.removeItem(SAVE_STORAGE_KEY);
}
