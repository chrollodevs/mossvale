import assert from "node:assert/strict";
import { test } from "node:test";

import { Inventory } from "../client/src/systems/Inventory";

test("inventory merges, splits at the stack limit, and removes across stacks", () => {
  const inventory = new Inventory(2);

  assert.deepEqual(inventory.add("glowmoss", 98), {
    ok: true,
    quantity: 98,
  });
  assert.deepEqual(inventory.add("glowmoss", 2), {
    ok: true,
    quantity: 2,
  });

  assert.deepEqual(inventory.getSnapshot().stacks, [
    { itemId: "glowmoss", quantity: 99 },
    { itemId: "glowmoss", quantity: 1 },
  ]);
  assert.deepEqual(inventory.remove("glowmoss", 100), {
    ok: true,
    quantity: 100,
  });
  assert.equal(inventory.getSnapshot().occupiedSlots, 0);
});

test("a full inventory rejects a gather without partially changing its stacks", () => {
  const inventory = new Inventory(1);
  inventory.add("glowmoss", 98);

  assert.equal(inventory.canAdd("creekstone", 1), false);
  assert.deepEqual(inventory.add("creekstone", 2), {
    ok: false,
    reason: "full",
  });
  assert.deepEqual(inventory.getSnapshot().stacks, [
    { itemId: "glowmoss", quantity: 98 },
  ]);
});

test("removing items frees stack space and rejects unavailable quantities atomically", () => {
  const inventory = new Inventory(1);
  inventory.add("wildflower", 3);

  assert.deepEqual(inventory.remove("wildflower", 2), {
    ok: true,
    quantity: 2,
  });
  assert.deepEqual(inventory.remove("wildflower", 2), {
    ok: false,
    reason: "insufficient",
  });
  assert.deepEqual(inventory.getSnapshot().stacks, [
    { itemId: "wildflower", quantity: 1 },
  ]);
  assert.equal(inventory.canAdd("wildflower", 98), true);
});

test("inventory listeners receive initial and changed snapshots", () => {
  const inventory = new Inventory(2);
  const quantities: number[] = [];
  const unsubscribe = inventory.subscribe((snapshot) => {
    quantities.push(snapshot.totalItems);
  });

  inventory.add("creekstone", 2);
  unsubscribe();
  inventory.add("creekstone", 1);

  assert.deepEqual(quantities, [0, 2]);
});

test("inventory rejects invalid capacities and quantities", () => {
  assert.throws(() => new Inventory(0), RangeError);
  const inventory = new Inventory();
  assert.throws(() => inventory.add("glowmoss", 0), RangeError);
  assert.throws(() => inventory.remove("glowmoss", 1.5), RangeError);
});

test("stack splits use a slot, preserve exact quantities, and restore without merging", () => {
  const inventory = new Inventory(3);
  inventory.add("glowmoss", 10);
  assert.deepEqual(inventory.splitStack(0, 4), { ok: true, quantity: 4 });
  assert.deepEqual(inventory.getSnapshot().stacks, [
    { itemId: "glowmoss", quantity: 6 },
    { itemId: "glowmoss", quantity: 4 },
  ]);
  assert.deepEqual(inventory.removeFromStack(1, 2), { ok: true, quantity: 2 });
  const savedStacks = inventory.getSnapshot().stacks;
  const reloaded = new Inventory(3);
  reloaded.restore(savedStacks);
  assert.deepEqual(reloaded.getSnapshot().stacks, [
    { itemId: "glowmoss", quantity: 6 },
    { itemId: "glowmoss", quantity: 2 },
  ]);
});

test("multi-item rewards either fit completely or leave the inventory unchanged", () => {
  const inventory = new Inventory(1);
  inventory.add("wildflower", 2);
  const before = inventory.getSnapshot().stacks;
  assert.equal(inventory.addMany([
    { itemId: "creekstone", quantity: 1 },
    { itemId: "glowmoss", quantity: 1 },
  ]), false);
  assert.deepEqual(inventory.getSnapshot().stacks, before);

  assert.equal(inventory.addMany([{ itemId: "wildflower", quantity: 2 }]), true);
  assert.deepEqual(inventory.getSnapshot().stacks, [
    { itemId: "wildflower", quantity: 4 },
  ]);
});

test("slot moves and swaps preserve fixed positions and survive restore", () => {
  const inventory = new Inventory(4);
  inventory.add("ashwood_staff", 1);
  inventory.add("creekstone", 3);

  assert.deepEqual(inventory.moveSlot(1, 3), {
    ok: true,
    action: "move",
    movedQuantity: 3,
    remainingQuantity: 0,
  });
  assert.equal(inventory.getSnapshot().slots[1], null);
  assert.deepEqual(inventory.getSnapshot().slots[3], {
    itemId: "creekstone",
    quantity: 3,
  });

  assert.equal(inventory.moveSlot(0, 3).ok, true);
  assert.deepEqual(inventory.getSnapshot().slots[0], {
    itemId: "creekstone",
    quantity: 3,
  });
  assert.deepEqual(inventory.getSnapshot().slots[3], {
    itemId: "ashwood_staff",
    quantity: 1,
  });

  const restored = new Inventory(4);
  restored.restore(inventory.getSnapshot().slots);
  assert.deepEqual(restored.getSnapshot().slots, inventory.getSnapshot().slots);
});

test("drag merging respects stack limits and leaves any remainder in its source slot", () => {
  const inventory = new Inventory(4);
  inventory.restore([
    { itemId: "glowmoss", quantity: 50 },
    null,
    { itemId: "glowmoss", quantity: 60 },
    null,
  ]);

  assert.deepEqual(inventory.moveSlot(2, 0), {
    ok: true,
    action: "merge",
    movedQuantity: 49,
    remainingQuantity: 11,
  });
  assert.deepEqual(inventory.getSnapshot().slots[0], {
    itemId: "glowmoss",
    quantity: 99,
  });
  assert.deepEqual(inventory.getSnapshot().slots[2], {
    itemId: "glowmoss",
    quantity: 11,
  });
  assert.deepEqual(inventory.moveSlot(2, 0), { ok: false, reason: "full" });
  assert.equal(inventory.getSnapshot().totalItems, 110);
});

test("count reports held quantity across stacks without mutating inventory", () => {
  const inventory = new Inventory(2);
  inventory.add("herbal_salve", 3);
  inventory.add("herbal_salve", 2);

  // Peek used by heal flows to avoid consuming an item before a heal resolves.
  assert.equal(inventory.count("herbal_salve"), 5);
  assert.equal(inventory.count("small_health_potion"), 0);

  // Counting must not change the stacks.
  const before = inventory.getSnapshot();
  inventory.count("herbal_salve");
  assert.deepEqual(inventory.getSnapshot(), before);

  // After a single removal the peek reflects the new total.
  assert.deepEqual(inventory.remove("herbal_salve", 1), { ok: true, quantity: 1 });
  assert.equal(inventory.count("herbal_salve"), 4);
});
