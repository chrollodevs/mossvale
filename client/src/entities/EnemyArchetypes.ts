import type { ItemId } from "../systems/ItemDefinitions";
import type { EnemySpawnPoint } from "../world/MossvaleWorld";

export interface EnemyArchetype {
  readonly label: string;
  readonly tier: "common" | "strong" | "elite" | "boss";
  readonly rewardCoins: number;
  readonly maxHp: number;
  readonly speed: number;
  readonly damage: number;
  readonly aggroRadius: number;
  readonly leashRadius: number;
  readonly attackRadius: number;
  readonly attackCooldownMs: number;
  readonly windupMs: number;
  readonly ranged?: boolean;
  readonly scale: number;
  readonly idleAnim: string;
  readonly runAnim: string;
  readonly deathAnim: string;
  readonly idleTexture: string;
  readonly loot: readonly { readonly itemId: ItemId; readonly quantity: number }[];
  readonly bossStyle?: "hollow_chief" | "echo_warden" | "necromancer";
  readonly movementStyle?: "flying";
  readonly attackStyle?: "swoop";
  readonly attackAnims?: readonly string[];
  readonly hurtAnim?: string;
  readonly sleepAnim?: string;
  readonly wakeAnim?: string;
}

export const ENEMY_ARCHETYPES: Record<EnemySpawnPoint["kind"], EnemyArchetype> = {
  scout: { label: "Hollow Scout", tier: "common", rewardCoins: 4, maxHp: 115, speed: 74, damage: 12, aggroRadius: 195, leashRadius: 340, attackRadius: 40, attackCooldownMs: 1150, windupMs: 360, scale: 1.75, idleAnim: "skeleton-base-idle", runAnim: "skeleton-base-run", deathAnim: "skeleton-base-death", idleTexture: "skeleton-base-idle", loot: [{ itemId: "bone_shard", quantity: 1 }] },
  stalker: { label: "Hollow Stalker", tier: "strong", rewardCoins: 7, maxHp: 155, speed: 100, damage: 16, aggroRadius: 230, leashRadius: 360, attackRadius: 44, attackCooldownMs: 960, windupMs: 320, scale: 1.75, idleAnim: "skeleton-rogue-idle", runAnim: "skeleton-rogue-run", deathAnim: "skeleton-rogue-death", idleTexture: "skeleton-rogue-idle", loot: [{ itemId: "bone_shard", quantity: 2 }, { itemId: "creekstone", quantity: 1 }] },
  warden: { label: "Ruin Warden", tier: "elite", rewardCoins: 24, maxHp: 320, speed: 66, damage: 22, aggroRadius: 220, leashRadius: 320, attackRadius: 52, attackCooldownMs: 1350, windupMs: 460, scale: 2, idleAnim: "skeleton-warrior-idle", runAnim: "skeleton-warrior-run", deathAnim: "skeleton-warrior-death", idleTexture: "skeleton-warrior-idle", loot: [{ itemId: "warden_seal", quantity: 1 }, { itemId: "bone_shard", quantity: 3 }, { itemId: "creekstone", quantity: 2 }] },
  mage: { label: "Hollow Arcanist", tier: "strong", rewardCoins: 8, maxHp: 200, speed: 70, damage: 18, aggroRadius: 255, leashRadius: 360, attackRadius: 205, attackCooldownMs: 1450, windupMs: 460, ranged: true, scale: 1.8, idleAnim: "skeleton-mage-idle", runAnim: "skeleton-mage-run", deathAnim: "skeleton-mage-death", idleTexture: "skeleton-mage-idle", loot: [{ itemId: "bone_shard", quantity: 2 }, { itemId: "glowmoss", quantity: 2 }] },
  orc_raider: { label: "Hollow Brute", tier: "strong", rewardCoins: 6, maxHp: 260, speed: 78, damage: 19, aggroRadius: 230, leashRadius: 360, attackRadius: 48, attackCooldownMs: 1180, windupMs: 460, scale: 1.85, idleAnim: "orc-base-idle", runAnim: "orc-base-run", deathAnim: "orc-base-death", idleTexture: "orc-base-idle", loot: [{ itemId: "raw_meat", quantity: 1 }, { itemId: "bone_shard", quantity: 2 }] },
  orc_rogue: { label: "Briar Stalker", tier: "strong", rewardCoins: 8, maxHp: 210, speed: 106, damage: 18, aggroRadius: 250, leashRadius: 370, attackRadius: 42, attackCooldownMs: 920, windupMs: 320, scale: 1.75, idleAnim: "orc-rogue-idle", runAnim: "orc-rogue-run", deathAnim: "orc-rogue-death", idleTexture: "orc-rogue-idle", loot: [{ itemId: "raw_meat", quantity: 1 }, { itemId: "meadow_herb", quantity: 1 }, { itemId: "creekstone", quantity: 1 }] },
  orc_warrior: { label: "Tusked Ravager", tier: "elite", rewardCoins: 22, maxHp: 480, speed: 74, damage: 24, aggroRadius: 250, leashRadius: 370, attackRadius: 56, attackCooldownMs: 1220, windupMs: 480, scale: 2.05, idleAnim: "orc-warrior-idle", runAnim: "orc-warrior-run", deathAnim: "orc-warrior-death", idleTexture: "orc-warrior-idle", loot: [{ itemId: "raw_meat", quantity: 2 }, { itemId: "creek_crystal", quantity: 2 }] },
  hollow_overlord: { label: "Gromthar, Chief of the Hollow", tier: "boss", rewardCoins: 65, maxHp: 980, speed: 78, damage: 22, aggroRadius: 270, leashRadius: 390, attackRadius: 230, attackCooldownMs: 1250, windupMs: 850, scale: 2.35, idleAnim: "orc-shaman-idle", runAnim: "orc-shaman-run", deathAnim: "orc-shaman-death", idleTexture: "orc-shaman-idle", bossStyle: "hollow_chief", loot: [{ itemId: "creek_crystal", quantity: 4 }, { itemId: "raw_meat", quantity: 3 }, { itemId: "warden_seal", quantity: 1 }] },
  echo_skirmisher: { label: "Echo Skirmisher", tier: "common", rewardCoins: 9, maxHp: 180, speed: 115, damage: 16, aggroRadius: 220, leashRadius: 330, attackRadius: 40, attackCooldownMs: 900, windupMs: 300, scale: 1.8, idleAnim: "skeleton-rogue-idle", runAnim: "skeleton-rogue-run", deathAnim: "skeleton-rogue-death", idleTexture: "skeleton-rogue-idle", loot: [{ itemId: "bone_shard", quantity: 2 }, { itemId: "glowmoss", quantity: 1 }] },
  echo_archivist: { label: "Echo Archivist", tier: "strong", rewardCoins: 16, maxHp: 270, speed: 58, damage: 20, aggroRadius: 275, leashRadius: 380, attackRadius: 220, attackCooldownMs: 1550, windupMs: 620, ranged: true, scale: 1.9, idleAnim: "skeleton-mage-idle", runAnim: "skeleton-mage-run", deathAnim: "skeleton-mage-death", idleTexture: "skeleton-mage-idle", loot: [{ itemId: "creek_crystal", quantity: 1 }, { itemId: "glowmoss", quantity: 2 }] },
  echo_guardian: { label: "Glassroot Guardian", tier: "elite", rewardCoins: 36, maxHp: 620, speed: 62, damage: 28, aggroRadius: 240, leashRadius: 330, attackRadius: 56, attackCooldownMs: 1450, windupMs: 620, scale: 2.15, idleAnim: "orc-warrior-idle", runAnim: "orc-warrior-run", deathAnim: "orc-warrior-death", idleTexture: "orc-warrior-idle", loot: [{ itemId: "warden_seal", quantity: 1 }, { itemId: "creek_crystal", quantity: 2 }] },
  echo_warden: { label: "The Resonance Warden", tier: "boss", rewardCoins: 125, maxHp: 1420, speed: 72, damage: 27, aggroRadius: 240, leashRadius: 440, attackRadius: 240, attackCooldownMs: 1380, windupMs: 900, scale: 2.7, idleAnim: "orc-shaman-idle", runAnim: "orc-shaman-run", deathAnim: "orc-shaman-death", idleTexture: "orc-shaman-idle", bossStyle: "echo_warden", loot: [{ itemId: "creek_crystal", quantity: 5 }, { itemId: "warden_seal", quantity: 2 }, { itemId: "glowmoss", quantity: 4 }] },
  necromancer: { label: "The Necromancer", tier: "boss", rewardCoins: 190, maxHp: 1840, speed: 52, damage: 24, aggroRadius: 340, leashRadius: 480, attackRadius: 285, attackCooldownMs: 1580, windupMs: 1050, ranged: true, scale: 1.55, idleAnim: "necromancer-idle", runAnim: "necromancer-run", deathAnim: "necromancer-death", idleTexture: "necromancer-sheet", bossStyle: "necromancer", attackAnims: ["necromancer-attack-1", "necromancer-attack-2", "necromancer-attack-3"], hurtAnim: "necromancer-hurt", loot: [{ itemId: "creek_crystal", quantity: 7 }, { itemId: "warden_seal", quantity: 3 }, { itemId: "herbal_salve", quantity: 2 }] },
  cave_bat: { label: "Siltglass Bat", tier: "common", rewardCoins: 5, maxHp: 100, speed: 88, damage: 12, aggroRadius: 205, leashRadius: 320, attackRadius: 62, attackCooldownMs: 1120, windupMs: 440, scale: 1.25, idleAnim: "mono-bat-idle-fly", runAnim: "mono-bat-run", deathAnim: "mono-bat-die", idleTexture: "mono-bat-idle-fly", movementStyle: "flying", attackStyle: "swoop", attackAnims: ["mono-bat-attack-1", "mono-bat-attack-2"], hurtAnim: "mono-bat-hurt", sleepAnim: "mono-bat-sleep", wakeAnim: "mono-bat-wake", loot: [{ itemId: "bone_shard", quantity: 1 }, { itemId: "glowmoss", quantity: 1 }] },
};
