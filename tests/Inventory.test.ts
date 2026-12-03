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
