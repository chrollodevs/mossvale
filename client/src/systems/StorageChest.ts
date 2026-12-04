import type { InventorySlot } from "./Inventory";

export const STORAGE_CHEST_CAPACITY = 24;
export const MAX_PLACED_STORAGE_CHESTS = 32;

export interface StoredChestData {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly slots: readonly InventorySlot[];
  /** Older saves omit this field and are treated as outdoor chests. */
  readonly location?: "world" | "house" | "carried";
}
