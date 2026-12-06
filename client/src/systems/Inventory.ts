import {
  getItemDefinition,
  type ItemId,
} from "./ItemDefinitions";

export const INVENTORY_SLOT_COUNT = 16;

export interface InventoryStack {
  readonly itemId: ItemId;
  readonly quantity: number;
  readonly instanceId?: string;
}

export type InventorySlot = InventoryStack | null;

interface MutableInventoryStack {
  itemId: ItemId;
  quantity: number;
  instanceId?: string;
}

type MutableInventorySlot = MutableInventoryStack | null;

export interface InventorySnapshot {
  readonly capacity: number;
  readonly occupiedSlots: number;
  readonly totalItems: number;
  /** Compact ordered view retained for existing gameplay and save integrations. */
  readonly stacks: readonly InventoryStack[];
  /** Fixed slot view for inventory layout and drag-and-drop. */
  readonly slots: readonly InventorySlot[];
}

export type InventoryResult =
  | { readonly ok: true; readonly quantity: number }
  | {
      readonly ok: false;
      readonly reason: "full" | "insufficient";
    };

export type InventorySlotMoveResult =
  | {
      readonly ok: true;
      readonly action: "move" | "swap" | "merge";
      readonly movedQuantity: number;
      readonly remainingQuantity: number;
    }
  | {
      readonly ok: false;
      readonly reason: "empty" | "same" | "full";
    };

type InventoryListener = (snapshot: InventorySnapshot) => void;

export class Inventory {
  private slots: MutableInventorySlot[];
  private readonly listeners = new Set<InventoryListener>();

  constructor(readonly capacity = INVENTORY_SLOT_COUNT) {
    if (!Number.isInteger(capacity) || capacity < 1) {
      throw new RangeError("Inventory capacity must be a positive integer.");
    }
    this.slots = Array.from({ length: capacity }, () => null);
  }

  getSnapshot(): InventorySnapshot {
    const slots = this.slots.map((stack) => stack === null ? null : { ...stack });
    const stacks = slots.filter((stack): stack is InventoryStack => stack !== null);
    return {
      capacity: this.capacity,
      occupiedSlots: stacks.length,
      totalItems: stacks.reduce((total, stack) => total + stack.quantity, 0),
      stacks,
      slots,
    };
  }

  restore(entries: readonly InventorySlot[]): void {
    const restored: MutableInventorySlot[] = Array.from({ length: this.capacity }, () => null);
    const preservePositions =
      entries.length >= this.capacity || entries.some((entry) => entry === null);
    let nextSlot = 0;

    entries.forEach((entry, index) => {
      if (entry === null) {
        return;
      }
      this.validateQuantity(entry.quantity);
      const maximum = getItemDefinition(entry.itemId).maxStack;
      if (entry.instanceId !== undefined) {
        if (entry.quantity !== 1 || maximum !== 1 || !/^[a-zA-Z0-9_-]{1,80}$/.test(entry.instanceId)) return;
        if (restored.some((stack) => stack?.instanceId === entry.instanceId)) return;
        const targetSlot = preservePositions ? index : this.findEmptySlot(restored, nextSlot);
        if (targetSlot < 0 || targetSlot >= restored.length || restored[targetSlot] !== null) return;
        restored[targetSlot] = { itemId: entry.itemId, quantity: 1, instanceId: entry.instanceId };
        nextSlot = targetSlot + 1;
        return;
      }
      let remaining = entry.quantity;
      let preferredSlot = preservePositions ? index : nextSlot;
      while (remaining > 0) {
        const targetSlot = this.findEmptySlot(restored, preferredSlot);
        if (targetSlot < 0) {
          break;
        }
        const quantity = Math.min(remaining, maximum);
        restored[targetSlot] = { itemId: entry.itemId, quantity };
        remaining -= quantity;
        nextSlot = targetSlot + 1;
        preferredSlot = targetSlot + 1;
      }
    });

    this.slots = restored;
    this.notify();
  }

  canAdd(itemId: ItemId, quantity = 1): boolean {
    this.validateQuantity(quantity);
    const definition = getItemDefinition(itemId);
    const existingSpace = this.slots.reduce(
      (total, stack) =>
        total +
        (stack?.itemId === itemId
          ? definition.maxStack - stack.quantity
          : 0),
      0,
    );
    const emptySpace =
      this.slots.filter((stack) => stack === null).length * definition.maxStack;

    return existingSpace + emptySpace >= quantity;
  }

  add(itemId: ItemId, quantity = 1): InventoryResult {
    this.validateQuantity(quantity);
    if (!this.canAdd(itemId, quantity)) {
      return { ok: false, reason: "full" };
    }

    const definition = getItemDefinition(itemId);
    const nextSlots = this.cloneSlots(this.slots);
    let remaining = quantity;

    for (const stack of nextSlots) {
      if (stack?.itemId !== itemId || stack.quantity >= definition.maxStack) {
        continue;
      }
      const added = Math.min(remaining, definition.maxStack - stack.quantity);
      stack.quantity += added;
      remaining -= added;
      if (remaining === 0) {
        break;
      }
    }

    while (remaining > 0) {
      const targetSlot = nextSlots.indexOf(null);
      if (targetSlot < 0) {
        return { ok: false, reason: "full" };
      }
      const added = Math.min(remaining, definition.maxStack);
      nextSlots[targetSlot] = { itemId, quantity: added };
      remaining -= added;
    }

    this.slots = nextSlots;
    this.notify();
    return { ok: true, quantity };
  }

  addInstance(itemId: ItemId, instanceId: string, onCommitted?: () => void): InventoryResult {
    if (getItemDefinition(itemId).maxStack !== 1 || !/^[a-zA-Z0-9_-]{1,80}$/.test(instanceId)) {
      return { ok: false, reason: "full" };
    }
    if (this.slots.some((stack) => stack?.instanceId === instanceId)) {
      return { ok: false, reason: "insufficient" };
    }
    const emptyIndex = this.slots.indexOf(null);
    if (emptyIndex < 0) return { ok: false, reason: "full" };
    const nextSlots = this.cloneSlots(this.slots);
    nextSlots[emptyIndex] = { itemId, quantity: 1, instanceId };
    this.slots = nextSlots;
    onCommitted?.();
    this.notify();
    return { ok: true, quantity: 1 };
  }

  removeInstance(itemId: ItemId, instanceId: string, onCommitted?: () => void): boolean {
    const slotIndex = this.slots.findIndex((stack) =>
      stack?.itemId === itemId && stack.instanceId === instanceId,
    );
    if (slotIndex < 0) return false;
    this.slots[slotIndex] = null;
    onCommitted?.();
    this.notify();
    return true;
  }

  addMany(rewards: readonly InventoryStack[], onCommitted?: () => void): boolean {
    const simulation = new Inventory(this.capacity);
    simulation.restore(this.slots);
    for (const reward of rewards) {
      if (!simulation.add(reward.itemId, reward.quantity).ok) return false;
    }
    this.slots = simulation.cloneSlots(simulation.slots);
    onCommitted?.();
    this.notify();
    return true;
  }

  /** Total quantity of a given item currently held, without mutating inventory. */
  count(itemId: ItemId): number {
    return this.slots.reduce(
      (total, stack) => total + (stack?.itemId === itemId ? stack.quantity : 0),
      0,
    );
  }

  remove(itemId: ItemId, quantity = 1): InventoryResult {
    this.validateQuantity(quantity);
    const available = this.slots.reduce(
      (total, stack) =>
        total + (stack?.itemId === itemId ? stack.quantity : 0),
      0,
    );
    if (available < quantity) {
      return { ok: false, reason: "insufficient" };
    }

    let remaining = quantity;
    const nextSlots = this.cloneSlots(this.slots);
    for (let index = 0; index < nextSlots.length && remaining > 0; index += 1) {
      const stack = nextSlots[index];
      if (stack?.itemId !== itemId) continue;
      const removed = Math.min(remaining, stack.quantity);
      remaining -= removed;
      nextSlots[index] =
        stack.quantity === removed
          ? null
          : { itemId, quantity: stack.quantity - removed };
    }

    this.slots = nextSlots;
    this.notify();
    return { ok: true, quantity };
  }

  /** Legacy compact-stack index API retained for existing callers. */
  removeFromStack(index: number, quantity: number): InventoryResult {
    const slotIndex = this.findOccupiedSlotByCompactIndex(index);
    if (slotIndex < 0) {
      this.validateIndex(index);
      this.validateQuantity(quantity);
      return { ok: false, reason: "insufficient" };
    }
    return this.removeFromSlot(slotIndex, quantity);
  }

  removeFromSlot(slotIndex: number, quantity: number): InventoryResult {
    this.validateIndex(slotIndex);
    this.validateQuantity(quantity);
    const stack = this.slots[slotIndex];
    if (stack === null || stack === undefined || stack.quantity < quantity) {
      return { ok: false, reason: "insufficient" };
    }
    this.slots[slotIndex] =
      stack.quantity === quantity
        ? null
        : { itemId: stack.itemId, quantity: stack.quantity - quantity };
    this.notify();
    return { ok: true, quantity };
  }

  /** Legacy compact-stack index API retained for existing callers. */
  splitStack(index: number, quantity: number): InventoryResult {
    const slotIndex = this.findOccupiedSlotByCompactIndex(index);
    if (slotIndex < 0) {
      this.validateIndex(index);
      this.validateQuantity(quantity);
      return { ok: false, reason: "insufficient" };
    }
    return this.splitSlot(slotIndex, quantity);
  }

  splitSlot(slotIndex: number, quantity: number): InventoryResult {
    this.validateIndex(slotIndex);
    this.validateQuantity(quantity);
    const stack = this.slots[slotIndex];
    if (stack === null || stack === undefined || quantity >= stack.quantity) {
      return { ok: false, reason: "insufficient" };
    }
    const emptySlot = this.slots.indexOf(null);
    if (emptySlot < 0) {
      return { ok: false, reason: "full" };
    }
    this.slots[slotIndex] = {
      itemId: stack.itemId,
      quantity: stack.quantity - quantity,
    };
    this.slots[emptySlot] = { itemId: stack.itemId, quantity };
    this.notify();
    return { ok: true, quantity };
  }

  moveSlot(fromIndex: number, toIndex: number): InventorySlotMoveResult {
    this.validateIndex(fromIndex);
    this.validateIndex(toIndex);
    if (fromIndex === toIndex) {
      return { ok: false, reason: "same" };
    }

    const source = this.slots[fromIndex];
    const destination = this.slots[toIndex];
    if (source === null || source === undefined) {
      return { ok: false, reason: "empty" };
    }

    if (destination === null || destination === undefined) {
      this.slots[toIndex] = source;
      this.slots[fromIndex] = null;
      this.notify();
      return {
        ok: true,
        action: "move",
        movedQuantity: source.quantity,
        remainingQuantity: 0,
      };
    }

    if (source.itemId !== destination.itemId || source.instanceId !== undefined || destination.instanceId !== undefined) {
      this.slots[fromIndex] = destination;
      this.slots[toIndex] = source;
      this.notify();
      return {
        ok: true,
        action: "swap",
        movedQuantity: source.quantity,
        remainingQuantity: 0,
      };
    }

    const maximum = getItemDefinition(source.itemId).maxStack;
    const room = maximum - destination.quantity;
    if (room <= 0) {
      return { ok: false, reason: "full" };
    }
    const movedQuantity = Math.min(room, source.quantity);
    const remainingQuantity = source.quantity - movedQuantity;
    this.slots[toIndex] = {
      itemId: destination.itemId,
      quantity: destination.quantity + movedQuantity,
    };
    this.slots[fromIndex] =
      remainingQuantity === 0
        ? null
        : { itemId: source.itemId, quantity: remainingQuantity };
    this.notify();
    return {
      ok: true,
      action: "merge",
      movedQuantity,
      remainingQuantity,
    };
  }

  moveSlotTo(target: Inventory, fromIndex: number, toIndex: number): InventorySlotMoveResult {
    this.validateIndex(fromIndex);
    target.validateIndex(toIndex);
    if (target === this) return this.moveSlot(fromIndex, toIndex);
    const source = this.slots[fromIndex];
    const destination = target.slots[toIndex];
    if (source === null || source === undefined) return { ok: false, reason: "empty" };
    const sourceNext = this.cloneSlots(this.slots);
    const targetNext = target.cloneSlots(target.slots);
    if (destination === null || destination === undefined) {
      targetNext[toIndex] = { ...source };
      sourceNext[fromIndex] = null;
      this.slots = sourceNext;
      target.slots = targetNext;
      this.notify();
      target.notify();
      return { ok: true, action: "move", movedQuantity: source.quantity, remainingQuantity: 0 };
    }
    if (source.itemId !== destination.itemId || source.instanceId !== undefined || destination.instanceId !== undefined) {
      targetNext[toIndex] = { ...source };
      sourceNext[fromIndex] = { ...destination };
      this.slots = sourceNext;
      target.slots = targetNext;
      this.notify();
      target.notify();
      return { ok: true, action: "swap", movedQuantity: source.quantity, remainingQuantity: 0 };
    }
    const room = getItemDefinition(source.itemId).maxStack - destination.quantity;
    if (room <= 0) return { ok: false, reason: "full" };
    const movedQuantity = Math.min(room, source.quantity);
    const remainingQuantity = source.quantity - movedQuantity;
    targetNext[toIndex] = { ...destination, quantity: destination.quantity + movedQuantity };
    sourceNext[fromIndex] = remainingQuantity === 0 ? null : { ...source, quantity: remainingQuantity };
    this.slots = sourceNext;
    target.slots = targetNext;
    this.notify();
    target.notify();
    return { ok: true, action: "merge", movedQuantity, remainingQuantity };
  }

  /** Atomically transfers part or all of a stack between two inventories. */
  transferSlotTo(
    target: Inventory,
    sourceIndex: number,
    quantity?: number,
  ): InventoryResult {
    this.validateIndex(sourceIndex);
    if (target === this) return { ok: false, reason: "full" };
    const source = this.slots[sourceIndex];
    if (source === null || source === undefined) {
      return { ok: false, reason: "insufficient" };
    }
    const transferQuantity = quantity ?? source.quantity;
    this.validateQuantity(transferQuantity);
    if (source.quantity < transferQuantity) {
      return { ok: false, reason: "insufficient" };
    }
    if (!target.canAdd(source.itemId, transferQuantity)) {
      return { ok: false, reason: "full" };
    }

    const sourceNext = this.cloneSlots(this.slots);
    const targetNext = target.cloneSlots(target.slots);
    if (source.instanceId !== undefined) {
      const emptyIndex = targetNext.indexOf(null);
      if (transferQuantity !== 1 || emptyIndex < 0 || targetNext.some((stack) => stack?.instanceId === source.instanceId)) {
        return { ok: false, reason: "full" };
      }
      targetNext[emptyIndex] = { ...source };
      sourceNext[sourceIndex] = null;
      this.slots = sourceNext;
      target.slots = targetNext;
      this.notify();
      target.notify();
      return { ok: true, quantity: 1 };
    }
    const definition = getItemDefinition(source.itemId);
    let remaining = transferQuantity;
    for (const stack of targetNext) {
      if (stack?.itemId !== source.itemId || stack.quantity >= definition.maxStack) continue;
      const added = Math.min(remaining, definition.maxStack - stack.quantity);
      stack.quantity += added;
      remaining -= added;
      if (remaining === 0) break;
    }
    while (remaining > 0) {
      const emptyIndex = targetNext.indexOf(null);
      if (emptyIndex < 0) return { ok: false, reason: "full" };
      const added = Math.min(remaining, definition.maxStack);
      targetNext[emptyIndex] = { itemId: source.itemId, quantity: added };
      remaining -= added;
    }

    sourceNext[sourceIndex] = source.quantity === transferQuantity
      ? null
      : { itemId: source.itemId, quantity: source.quantity - transferQuantity };
    this.slots = sourceNext;
    target.slots = targetNext;
    this.notify();
    target.notify();
    return { ok: true, quantity: transferQuantity };
  }

  exchange(
    costs: readonly InventoryStack[],
    reward: InventoryStack,
    onCommitted?: () => void,
  ): boolean {
    this.validateQuantity(reward.quantity);
    for (const cost of costs) {
      this.validateQuantity(cost.quantity);
      const count = this.slots
        .filter((stack): stack is InventoryStack => stack !== null)
        .filter((stack) => stack.itemId === cost.itemId)
        .reduce((sum, stack) => sum + stack.quantity, 0);
      if (count < cost.quantity) return false;
    }

    const nextSlots = this.cloneSlots(this.slots);
    for (const cost of costs) {
      let remaining = cost.quantity;
      for (let index = 0; index < nextSlots.length && remaining > 0; index += 1) {
        const stack = nextSlots[index];
        if (stack?.itemId !== cost.itemId) continue;
        const take = Math.min(stack.quantity, remaining);
        remaining -= take;
        nextSlots[index] =
          take === stack.quantity
            ? null
            : { itemId: stack.itemId, quantity: stack.quantity - take };
      }
    }

    const definition = getItemDefinition(reward.itemId);
    let remaining = reward.quantity;
    for (const stack of nextSlots) {
      if (stack?.itemId !== reward.itemId || stack.quantity >= definition.maxStack) continue;
      const added = Math.min(remaining, definition.maxStack - stack.quantity);
      stack.quantity += added;
      remaining -= added;
      if (remaining === 0) break;
    }
    while (remaining > 0) {
      const targetSlot = nextSlots.indexOf(null);
      if (targetSlot < 0) return false;
      const added = Math.min(remaining, definition.maxStack);
      nextSlots[targetSlot] = { itemId: reward.itemId, quantity: added };
      remaining -= added;
    }

    this.slots = nextSlots;
    onCommitted?.();
    this.notify();
    return true;
  }

  subscribe(listener: InventoryListener): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => this.listeners.delete(listener);
  }

  private findOccupiedSlotByCompactIndex(index: number): number {
    this.validateIndex(index);
    let compactIndex = 0;
    for (let slotIndex = 0; slotIndex < this.slots.length; slotIndex += 1) {
      if (this.slots[slotIndex] === null) continue;
      if (compactIndex === index) return slotIndex;
      compactIndex += 1;
    }
    return -1;
  }

  private findEmptySlot(slots: readonly InventorySlot[], preferredIndex: number): number {
    if (preferredIndex >= 0 && preferredIndex < slots.length && slots[preferredIndex] === null) {
      return preferredIndex;
    }
    return slots.indexOf(null);
  }

  private cloneSlots(slots: readonly InventorySlot[]): MutableInventorySlot[] {
    return slots.map((stack) => stack === null ? null : { ...stack });
  }

  private validateIndex(index: number): void {
    if (!Number.isInteger(index) || index < 0 || index >= this.capacity) {
      throw new RangeError("Inventory slot index is outside the inventory.");
    }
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
