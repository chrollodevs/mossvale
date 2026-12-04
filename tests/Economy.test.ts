import assert from "node:assert/strict";
import test from "node:test";

import { CurrencyWallet, purchaseOffer } from "../client/src/systems/EconomySystem.ts";
import { Inventory } from "../client/src/systems/Inventory.ts";

test("one-time rewards survive reload and cannot be claimed twice", () => {
  const wallet = new CurrencyWallet(10);
  assert.equal(wallet.claimReward("enemy:hollow-scout-a", 4), true);
  assert.equal(wallet.claimReward("enemy:hollow-scout-a", 4), false);
  const restored = new CurrencyWallet(wallet.getSnapshot().balance, wallet.claimedRewardIds);
  assert.equal(restored.claimReward("enemy:hollow-scout-a", 4), false);
  assert.equal(restored.getSnapshot().balance, 14);
});

test("Bram's purchase checks story, marks, and materials before committing", () => {
  const inventory = new Inventory(2);
  inventory.add("bone_shard", 2);
  inventory.add("creekstone", 2);
  const wallet = new CurrencyWallet(100);
  const before = inventory.getSnapshot().stacks;

  assert.deepEqual(purchaseOffer("bram-bonebound-blade", wallet, inventory, () => false), {
    ok: false,
    reason: "locked",
  });
  assert.equal(wallet.getSnapshot().balance, 100);
  assert.deepEqual(inventory.getSnapshot().stacks, before);

  const result = purchaseOffer("bram-bonebound-blade", wallet, inventory, (event) => event === "entered-whispering-hollow");
  assert.equal(result.ok, true);
  assert.equal(wallet.getSnapshot().balance, 22);
  assert.deepEqual(inventory.getSnapshot().stacks, [
    { itemId: "bonebound_blade", quantity: 1 },
  ]);
  assert.deepEqual(purchaseOffer("bram-bonebound-blade", wallet, inventory, () => true), {
    ok: false,
    reason: "owned",
  });
  assert.equal(wallet.getSnapshot().balance, 22);
});

test("failed purchases leave currency and inventory untouched", () => {
  const inventory = new Inventory();
  const wallet = new CurrencyWallet(500);
  const result = purchaseOffer("bram-bonebound-blade", wallet, inventory, () => true);
  assert.deepEqual(result, { ok: false, reason: "materials" });
  assert.equal(wallet.getSnapshot().balance, 500);
  assert.equal(inventory.getSnapshot().totalItems, 0);
});

test("Bram offers the quick Scrap Sword for both Bridge Marks and gathered Creekstone", () => {
  const inventory = new Inventory();
  inventory.add("creekstone", 2);
  const wallet = new CurrencyWallet(100);

  const bought = purchaseOffer("bram-scrap-sword", wallet, inventory, () => true);
  assert.equal(bought.ok, true);
  assert.equal(wallet.getSnapshot().balance, 36);
  assert.deepEqual(inventory.getSnapshot().stacks, [
    { itemId: "scrap_sword", quantity: 1 },
  ]);
});
