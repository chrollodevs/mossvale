import assert from "node:assert/strict";
import test from "node:test";

import {
  PlayerCombatState,
  isTargetInAttackArc,
} from "../client/src/systems/CombatMath.ts";
import { craftRecipe } from "../client/src/systems/CraftingSystem.ts";
import { ENEMY_ARCHETYPES } from "../client/src/entities/EnemyArchetypes.ts";
import { Inventory } from "../client/src/systems/Inventory.ts";
import { getWeaponDefinition } from "../client/src/systems/WeaponDefinitions.ts";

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

test("aquifer enemies use flying bat animation states and an elite boss roster", () => {
  const bat = ENEMY_ARCHETYPES.cave_bat;
  const guardian = ENEMY_ARCHETYPES.echo_guardian;
  const boss = ENEMY_ARCHETYPES.echo_warden;
  const necromancer = ENEMY_ARCHETYPES.necromancer;
  assert.equal(bat.movementStyle, "flying");
  assert.equal(bat.sleepAnim, "mono-bat-sleep");
  assert.equal(bat.wakeAnim, "mono-bat-wake");
  assert.deepEqual(bat.attackAnims, ["mono-bat-attack-1", "mono-bat-attack-2"]);
  assert.equal(bat.hurtAnim, "mono-bat-hurt");
  assert.equal(boss.bossStyle, "echo_warden");
  assert.ok(boss.maxHp > guardian.maxHp);
  assert.ok(boss.rewardCoins > guardian.rewardCoins);
  assert.equal(necromancer.bossStyle, "necromancer");
  assert.equal(necromancer.attackAnims?.length, 3);
  assert.equal(necromancer.hurtAnim, "necromancer-hurt");
  assert.ok(necromancer.maxHp > boss.maxHp);
  assert.ok(necromancer.attackCooldownMs >= boss.attackCooldownMs);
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
  assert.equal(getWeaponDefinition("ashwood_staff").attackStyle, "crush");
  assert.equal(getWeaponDefinition("creekstone_spear").attackStyle, "pierce");
  assert.equal(getWeaponDefinition("bonebound_blade").attackStyle, "slice");
  assert.equal(getWeaponDefinition("quartz_edge").attackStyle, "slice");
});

test("Siltglass Maul is a slower knockback sidegrade crafted from the vault discovery", () => {
  const weapon = getWeaponDefinition("chainbreaker_maul");
  assert.equal(weapon.attackStyle, "crush");
  assert.equal(weapon.damage, 30);
  assert.ok(weapon.cooldownMs > getWeaponDefinition("ashwood_staff").cooldownMs);
  assert.ok(weapon.knockback > getWeaponDefinition("bonebound_blade").knockback);
  assert.equal(weapon.impactRadius, 34);

  const inventory = new Inventory();
  inventory.add("counterweight_shard", 1);
  inventory.add("bone_shard", 3);
  inventory.add("creekstone", 4);
  const result = craftRecipe(inventory, "craft-chainbreaker-maul");
  assert.equal(result.ok, true);
  assert.equal(inventory.getSnapshot().stacks.some((stack) => stack.itemId === "chainbreaker_maul"), true);
  assert.equal(inventory.getSnapshot().stacks.some((stack) => stack.itemId === "counterweight_shard"), false);
});

test("weapon profiles distinguish quick cuts, reach thrusts, and committed heavy swings", () => {
  const scrap = getWeaponDefinition("scrap_sword");
  const spear = getWeaponDefinition("creekstone_spear");
  const maul = getWeaponDefinition("chainbreaker_maul");

  assert.equal(scrap.choreography, "sweep");
  assert.ok(scrap.startupMs < getWeaponDefinition("bonebound_blade").startupMs);
  assert.equal(spear.choreography, "thrust");
  assert.ok(spear.range > scrap.range);
  assert.equal(maul.choreography, "overhead");
  assert.ok(maul.startupMs > spear.startupMs);
  assert.ok(maul.movementScale < spear.movementScale);
});

test("story-learned cape recipes stay locked until their discovery event", () => {
  const inventory = new Inventory();
  inventory.add("glowmoss", 3);
  inventory.add("wildflower", 2);

  assert.deepEqual(craftRecipe(inventory, "craft-nature-cape"), {
    ok: false,
    reason: "locked",
  });
  assert.equal(inventory.getSnapshot().stacks.some((stack) => stack.itemId === "nature_cape"), false);

  const crafted = craftRecipe(
    inventory,
    "craft-nature-cape",
    (event) => event === "reported-counterweight-accord",
  );
  assert.equal(crafted.ok, true);
  assert.equal(inventory.getSnapshot().stacks.some((stack) => stack.itemId === "nature_cape"), true);
  assert.equal(inventory.getSnapshot().stacks.some((stack) => stack.itemId === "glowmoss"), false);
});

test("Gromthar has bounded prepared-weapon durability and pays more than common enemies", () => {
  const boss = ENEMY_ARCHETYPES.hollow_overlord;
  const preparedWeapon = getWeaponDefinition("bonebound_blade");
  assert.equal(boss.maxHp, 980);
  assert.ok(Math.ceil(boss.maxHp / preparedWeapon.damage) <= 28);
  assert.equal(boss.maxHp * 0.4, 392);
  assert.ok(boss.rewardCoins > ENEMY_ARCHETYPES.orc_raider.rewardCoins * 8);
  assert.ok(boss.windupMs > ENEMY_ARCHETYPES.orc_raider.windupMs);
});
