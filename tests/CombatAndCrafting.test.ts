import assert from "node:assert/strict";
import test from "node:test";

import {
  PlayerCombatState,
  isTargetInAttackArc,
} from "../client/src/systems/CombatMath.ts";
import { craftRecipe } from "../client/src/systems/CraftingSystem.ts";
import { Inventory } from "../client/src/systems/Inventory.ts";

test("attack arc hits targets in front of the player and rejects targets behind", () => {
  const attacker = { x: 100, y: 100 };
  assert.equal(
    isTargetInAttackArc(attacker, "east", { x: 140, y: 100 }, 16, 56, 0.2),
    true,
  );
  assert.equal(
    isTargetInAttackArc(attacker, "east", { x: 60, y: 100 }, 16, 56, 0.2),
    false,
  );
  assert.equal(
    isTargetInAttackArc(attacker, "north", { x: 100, y: 40 }, 16, 78, 0.62),
    true,
  );
});

test("player combat state respects invulnerability frames, healing, and respawn", () => {
  const state = new PlayerCombatState(100);
  assert.equal(state.takeDamage(25, 1000, 650), true);
  assert.equal(state.currentHp, 75);
  assert.equal(state.takeDamage(25, 1200, 650), false);
  assert.equal(state.currentHp, 75);

  assert.equal(state.heal(45), 25);
  assert.equal(state.currentHp, 100);

  state.respawn(2000);
  assert.equal(state.currentHp, 100);
});

test("workshop crafting consumes ingredients and adds crafted equipment", () => {
  const inventory = new Inventory();
  inventory.add("creekstone", 3);
  inventory.add("glowmoss", 2);

  const missing = craftRecipe(inventory, "craft-bonebound-blade");
  assert.deepEqual(missing, { ok: false, reason: "missing_ingredients" });

  const crafted = craftRecipe(inventory, "craft-creekstone-spear");
  assert.equal(crafted.ok, true);
  const snapshot = inventory.getSnapshot();
  assert.equal(
    snapshot.stacks.some((s) => s.itemId === "creekstone_spear" && s.quantity === 1),
    true,
  );
  assert.equal(
    snapshot.stacks.some((s) => s.itemId === "creekstone" || s.itemId === "glowmoss"),
    false,
  );
});

test("weapon definitions use intended slice and pierce attack styles", async () => {
  const { getWeaponDefinition } = await import("../client/src/systems/WeaponDefinitions");
  assert.equal(getWeaponDefinition("ashwood_staff").attackStyle, "slice");
  assert.equal(getWeaponDefinition("creekstone_spear").attackStyle, "pierce");
  assert.equal(getWeaponDefinition("bonebound_blade").attackStyle, "slice");
  assert.equal(getWeaponDefinition("quartz_edge").attackStyle, "slice");
});
