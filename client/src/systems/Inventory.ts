import {
  getItemDefinition,
  type ItemId,
} from "./ItemDefinitions";

export const INVENTORY_SLOT_COUNT = 16;

export interface InventoryStack {
  readonly itemId: ItemId;
  readonly quantity: number;
}

export interface InventorySnapshot {
  readonly capacity: number;
  readonly occupiedSlots: number;
  readonly totalItems: number;
  readonly stacks: readonly InventoryStack[];
}

export type InventoryResult =
  | { readonly ok: true; readonly quantity: number }
  | {
      readonly ok: false;
      readonly reason: "full" | "insufficient";
    };

type InventoryListener = (snapshot: InventorySnapshot) => void;

export class Inventory {
  private stacks: InventoryStack[] = [];
  private readonly listeners = new Set<InventoryListener>();

  constructor(readonly capacity = INVENTORY_SLOT_COUNT) {
    if (!Number.isInteger(capacity) || capacity < 1) {
      throw new RangeError("Inventory capacity must be a positive integer.");
    }
  }

  getSnapshot(): InventorySnapshot {
    const stacks = this.stacks.map((stack) => ({ ...stack }));
    return {
      capacity: this.capacity,
      occupiedSlots: stacks.length,
      totalItems: stacks.reduce((total, stack) => total + stack.quantity, 0),
      stacks,
    };
  }

  canAdd(itemId: ItemId, quantity = 1): boolean {
    this.validateQuantity(quantity);
    const definition = getItemDefinition(itemId);
    const existingSpace = this.stacks.reduce(
      (total, stack) =>
        total +
        (stack.itemId === itemId
          ? definition.maxStack - stack.quantity
          : 0),
      0,
    );
    const emptySpace =
      (this.capacity - this.stacks.length) * definition.maxStack;

    return existingSpace + emptySpace >= quantity;
  }

  add(itemId: ItemId, quantity = 1): InventoryResult {
    this.validateQuantity(quantity);
    if (!this.canAdd(itemId, quantity)) {
      return { ok: false, reason: "full" };
    }

    const definition = getItemDefinition(itemId);
    const nextStacks: { itemId: ItemId; quantity: number }[] =
      this.stacks.map((stack) => ({ ...stack }));
    let remaining = quantity;

    for (const stack of nextStacks) {
      if (stack.itemId !== itemId || stack.quantity >= definition.maxStack) {
        continue;
      }

      const added = Math.min(
        remaining,
        definition.maxStack - stack.quantity,
      );
      stack.quantity += added;
      remaining -= added;
      if (remaining === 0) {
        break;
      }
    }

    while (remaining > 0) {
      const added = Math.min(remaining, definition.maxStack);
      nextStacks.push({ itemId, quantity: added });
      remaining -= added;
    }

    this.stacks = nextStacks;
    this.notify();
    return { ok: true, quantity };
  }

  remove(itemId: ItemId, quantity = 1): InventoryResult {
    this.validateQuantity(quantity);
    const available = this.stacks.reduce(
      (total, stack) =>
        total + (stack.itemId === itemId ? stack.quantity : 0),
      0,
    );
    if (available < quantity) {
      return { ok: false, reason: "insufficient" };
    }

    let remaining = quantity;
    const nextStacks: InventoryStack[] = [];
    for (const stack of this.stacks) {
      if (stack.itemId !== itemId || remaining === 0) {
        nextStacks.push({ ...stack });
        continue;
      }

      const removed = Math.min(remaining, stack.quantity);
      const nextQuantity = stack.quantity - removed;
      remaining -= removed;
      if (nextQuantity > 0) {
        nextStacks.push({ itemId, quantity: nextQuantity });
      }
    }

    this.stacks = nextStacks;
    this.notify();
    return { ok: true, quantity };
  }

  subscribe(listener: InventoryListener): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => this.listeners.delete(listener);
  }

  private validateQuantity(quantity: number): void {
    if (!Number.isInteger(quantity) || quantity < 1) {
      throw new RangeError("Inventory quantity must be a positive integer.");
    }
  }

  private notify(): void {
    const snapshot = this.getSnapshot();
    this.listeners.forEach((listener) => listener(snapshot));
  }
}
