import assert from "node:assert/strict";
import { test } from "node:test";
import { isInPvpAttack, knockbackVelocity, PVP_WEAPON_RULES } from "../src/rooms/PvpRules.js";

test("PVP weapon attacks retain distinct reach and direction", () => {
  const attacker = { x: 100, y: 100, facing: "east" as const };
  const spear = PVP_WEAPON_RULES.creekstone_spear;
  const katana = PVP_WEAPON_RULES.neon_katana;
  assert.equal(isInPvpAttack(attacker, { x: 194, y: 100 }, spear, false), true);
  assert.equal(isInPvpAttack(attacker, { x: 194, y: 100 }, katana, false), false);
  assert.equal(isInPvpAttack(attacker, { x: 145, y: 100 }, katana, false), true);
  // A target well outside the katana's forward arc (near-perpendicular) misses.
  assert.equal(isInPvpAttack(attacker, { x: 100, y: 170 }, katana, false), false);
});

test("radial abilities use their footprint and directional abilities keep their arc", () => {
  const attacker = { x: 100, y: 100, facing: "east" as const };
  assert.equal(isInPvpAttack(attacker, { x: 150, y: 100 }, PVP_WEAPON_RULES.chainbreaker_maul, true), true);
  assert.equal(isInPvpAttack(attacker, { x: 100, y: 160 }, PVP_WEAPON_RULES.chainbreaker_maul, true), false);
  assert.equal(isInPvpAttack(attacker, { x: 196, y: 100 }, PVP_WEAPON_RULES.creekstone_spear, true), true);
  assert.equal(isInPvpAttack(attacker, { x: 100, y: 196 }, PVP_WEAPON_RULES.creekstone_spear, true), false);
});

test("knockback points away from the attacker", () => {
  assert.deepEqual(knockbackVelocity({ x: 2, y: 4 }, { x: 5, y: 8 }, 100), { x: 60, y: 80 });
  assert.deepEqual(knockbackVelocity({ x: 2, y: 4 }, { x: 2, y: 4 }, 100), { x: 0, y: 100 });
});
