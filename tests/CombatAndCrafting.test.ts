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
import {
  purchaseTailorOffer,
  JESSIE_TAILOR_OFFERS,
  CurrencyWallet,
} from "../client/src/systems/EconomySystem.ts";
import { PLAYER_APPEARANCES } from "../client/src/systems/CharacterProfile.ts";

test("new Jessie coat colors are purchasable once and become owned", () => {
  // Every new color has a distinct palette and a shop offer.
  for (const id of ["black", "forest_green", "burgundy", "midnight_blue"] as const) {
    assert.ok(id in PLAYER_APPEARANCES, `${id} palette exists`);
    assert.ok(
      JESSIE_TAILOR_OFFERS.some((offer) => offer.kind === "coat" && offer.appearanceId === id),
      `${id} has a Jessie offer`,
    );
  }

  const wallet = new CurrencyWallet(500);
  const ownedCapes = new Set();
  const ownedAppearances = new Set(["fern"]);
  const offer = JESSIE_TAILOR_OFFERS.find((entry) => entry.id === "jessie-black-coat");
  assert.ok(offer !== undefined);

  const first = purchaseTailorOffer(offer.id, wallet, ownedCapes, ownedAppearances);
  assert.equal(first.ok, true, "first purchase succeeds");
  ownedAppearances.add("black");

  // Duplicate purchase is rejected and does not spend again.
  const balanceAfterFirst = wallet.getSnapshot().balance;
  const second = purchaseTailorOffer(offer.id, wallet, ownedCapes, ownedAppearances);
  assert.equal(second.ok, false, "duplicate rejected");
  assert.equal(second.ok === false && second.reason, "owned", "reason is owned");
  assert.equal(wallet.getSnapshot().balance, balanceAfterFirst, "no double spend");

  // Insufficient funds are rejected without granting ownership.
  const poor = new CurrencyWallet(0);
  const denied = purchaseTailorOffer(offer.id, poor, ownedCapes, new Set(["fern"]));
  assert.equal(denied.ok, false, "funds check applies");
  assert.equal(denied.ok === false && denied.reason, "funds", "reason is funds");
});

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

test("player combat state defaults to zero shield and applies authoritative shield safely", () => {
  const state = new PlayerCombatState(100);
  assert.equal(state.currentShield, 0);
  assert.equal(state.maxShield, 0);

  // Authoritative shield is clamped into [0, maxShield].
  state.applyServerShield(30, 50);
  assert.equal(state.maxShield, 50);
  assert.equal(state.currentShield, 30);

  state.applyServerShield(999, 50);
  assert.equal(state.currentShield, 50);

  // Negative and non-finite values are rejected/clamped, never trusted.
  state.applyServerShield(-10, 50);
  assert.equal(state.currentShield, 0);
  state.applyServerShield(Number.NaN, 50);
  assert.equal(state.currentShield, 0);
  state.applyServerShield(20, Number.POSITIVE_INFINITY);
  // A non-finite max keeps the previous max but still clamps current into it.
  assert.equal(state.maxShield, 50);
  assert.equal(state.currentShield, 20);

  // Shield changes never alter HP.
  assert.equal(state.currentHp, 100);
  assert.equal(state.maxHp, 100);
});

test("applyServerHealth synchronizes hp and shield together without stale overwrites", () => {
  const state = new PlayerCombatState(100);
  state.applyServerHealth(80, 100, 25, 40);
  assert.equal(state.currentHp, 80);
  assert.equal(state.maxHp, 100);
  assert.equal(state.currentShield, 25);
  assert.equal(state.maxShield, 40);

  // Two-argument legacy call still updates HP and leaves shield untouched.
  state.applyServerHealth(60, 100);
  assert.equal(state.currentHp, 60);
  assert.equal(state.currentShield, 25);
  assert.equal(state.maxShield, 40);

  // Non-finite shield args are ignored rather than corrupting state.
  state.applyServerHealth(60, 100, Number.NaN, Number.NaN);
  assert.equal(state.currentShield, 25);
  assert.equal(state.maxShield, 40);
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
