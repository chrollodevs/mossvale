// Server-authoritative enemy contracts and data shared by the Colyseus room and
// the Phaser client. These mirror the numeric parts of the client EnemyArchetypes
// (visual/animation data stays client-side) so the server can own HP, AI, damage,
// death and respawning while clients render the same entities.

export type EnemyKind =
  | "scout"
  | "stalker"
  | "warden"
  | "mage"
  | "orc_raider"
  | "orc_rogue"
  | "orc_warrior"
  | "hollow_overlord"
  | "echo_skirmisher"
  | "echo_archivist"
  | "echo_guardian"
  | "echo_warden"
  | "necromancer"
  | "cave_bat";

export type EnemyTier = "common" | "strong" | "elite" | "boss";

export interface EnemyStats {
  readonly label: string;
  readonly tier: EnemyTier;
  readonly rewardCoins: number;
  readonly maxHp: number;
  readonly speed: number;
  readonly damage: number;
  readonly aggroRadius: number;
  readonly leashRadius: number;
  readonly attackRadius: number;
  readonly attackCooldownMs: number;
  readonly ranged: boolean;
  readonly bossStyle?: "hollow_chief" | "echo_warden" | "necromancer";
}

export const ENEMY_STATS: Readonly<Record<EnemyKind, EnemyStats>> = {
  scout: { label: "Hollow Scout", tier: "common", rewardCoins: 4, maxHp: 115, speed: 74, damage: 12, aggroRadius: 195, leashRadius: 340, attackRadius: 40, attackCooldownMs: 1150, ranged: false },
  stalker: { label: "Hollow Stalker", tier: "strong", rewardCoins: 7, maxHp: 155, speed: 100, damage: 16, aggroRadius: 230, leashRadius: 360, attackRadius: 44, attackCooldownMs: 960, ranged: false },
  warden: { label: "Ruin Warden", tier: "elite", rewardCoins: 24, maxHp: 320, speed: 66, damage: 22, aggroRadius: 220, leashRadius: 320, attackRadius: 52, attackCooldownMs: 1350, ranged: false },
  mage: { label: "Hollow Arcanist", tier: "strong", rewardCoins: 8, maxHp: 200, speed: 70, damage: 18, aggroRadius: 255, leashRadius: 360, attackRadius: 205, attackCooldownMs: 1450, ranged: true },
  orc_raider: { label: "Hollow Brute", tier: "strong", rewardCoins: 6, maxHp: 260, speed: 78, damage: 19, aggroRadius: 230, leashRadius: 360, attackRadius: 48, attackCooldownMs: 1180, ranged: false },
  orc_rogue: { label: "Briar Stalker", tier: "strong", rewardCoins: 8, maxHp: 210, speed: 106, damage: 18, aggroRadius: 250, leashRadius: 370, attackRadius: 42, attackCooldownMs: 920, ranged: false },
  orc_warrior: { label: "Tusked Ravager", tier: "elite", rewardCoins: 22, maxHp: 480, speed: 74, damage: 24, aggroRadius: 250, leashRadius: 370, attackRadius: 56, attackCooldownMs: 1220, ranged: false },
  hollow_overlord: { label: "Gromthar, Chief of the Hollow", tier: "boss", rewardCoins: 65, maxHp: 980, speed: 78, damage: 22, aggroRadius: 270, leashRadius: 390, attackRadius: 230, attackCooldownMs: 1250, ranged: false, bossStyle: "hollow_chief" },
  echo_skirmisher: { label: "Echo Skirmisher", tier: "common", rewardCoins: 9, maxHp: 180, speed: 115, damage: 16, aggroRadius: 220, leashRadius: 330, attackRadius: 40, attackCooldownMs: 900, ranged: false },
  echo_archivist: { label: "Echo Archivist", tier: "strong", rewardCoins: 16, maxHp: 270, speed: 58, damage: 20, aggroRadius: 275, leashRadius: 380, attackRadius: 220, attackCooldownMs: 1550, ranged: true },
  echo_guardian: { label: "Glassroot Guardian", tier: "elite", rewardCoins: 36, maxHp: 620, speed: 62, damage: 28, aggroRadius: 240, leashRadius: 330, attackRadius: 56, attackCooldownMs: 1450, ranged: false },
  echo_warden: { label: "The Resonance Warden", tier: "boss", rewardCoins: 125, maxHp: 1420, speed: 72, damage: 27, aggroRadius: 240, leashRadius: 440, attackRadius: 240, attackCooldownMs: 1380, ranged: false, bossStyle: "echo_warden" },
  necromancer: { label: "The Necromancer", tier: "boss", rewardCoins: 190, maxHp: 1840, speed: 52, damage: 24, aggroRadius: 340, leashRadius: 480, attackRadius: 285, attackCooldownMs: 1580, ranged: true, bossStyle: "necromancer" },
  cave_bat: { label: "Siltglass Bat", tier: "common", rewardCoins: 5, maxHp: 100, speed: 88, damage: 12, aggroRadius: 205, leashRadius: 320, attackRadius: 62, attackCooldownMs: 1120, ranged: false },
};

export interface EnemySpawnDef {
  readonly id: string;
  readonly kind: EnemyKind;
  readonly x: number;
  readonly y: number;
}

// Ordinary Mossvale population (bosses/wards live in their own regions).
export const MOSSVALE_ENEMY_SPAWNS: readonly EnemySpawnDef[] = [
  { id: "east-scout-1", kind: "scout", x: 2180, y: 1020 },
  { id: "east-scout-2", kind: "scout", x: 2310, y: 1120 },
  { id: "ruins-stalker-1", kind: "stalker", x: 2360, y: 640 },
  { id: "ruins-stalker-2", kind: "stalker", x: 2590, y: 630 },
  { id: "ruins-warden", kind: "warden", x: 2480, y: 545 },
  { id: "south-ridge-scout-1", kind: "scout", x: 930, y: 1790 },
  { id: "south-ridge-scout-2", kind: "scout", x: 1230, y: 1780 },
  { id: "south-ridge-stalker-1", kind: "stalker", x: 1480, y: 1810 },
];

export const WHISPERING_HOLLOW_ENEMY_SPAWNS: readonly EnemySpawnDef[] = [
  { id: "hollow-raider-1", kind: "orc_raider", x: 470, y: 410 },
  { id: "hollow-rogue-1", kind: "orc_rogue", x: 640, y: 245 },
  { id: "hollow-raider-2", kind: "orc_raider", x: 760, y: 470 },
  { id: "hollow-mage-1", kind: "mage", x: 780, y: 295 },
  { id: "hollow-mage-2", kind: "mage", x: 960, y: 510 },
  { id: "hollow-warrior-1", kind: "orc_warrior", x: 1080, y: 390 },
  { id: "hollow-boss-gromthar", kind: "hollow_overlord", x: 1040, y: 645 },
];

// Echoing Depths is a sub-region of Whispering Hollow but has its own enemy
// population, so it spawns under its own server region key.
export const ECHOING_DEPTHS_ENEMY_SPAWNS: readonly EnemySpawnDef[] = [
  { id: "echo-skirmisher-west", kind: "echo_skirmisher", x: 270, y: 350 },
  { id: "echo-bat-west", kind: "cave_bat", x: 420, y: 290 },
  { id: "echo-skirmisher-east", kind: "echo_skirmisher", x: 725, y: 570 },
  { id: "echo-archivist-north", kind: "echo_archivist", x: 548, y: 270 },
  { id: "echo-bat-waterfall", kind: "cave_bat", x: 840, y: 265 },
  { id: "echo-archivist-east", kind: "echo_archivist", x: 830, y: 520 },
  { id: "echo-glassroot-guardian", kind: "echo_guardian", x: 1045, y: 278 },
  { id: "echoing-depths-warden", kind: "echo_warden", x: 420, y: 460 },
  { id: "echoing-depths-necromancer", kind: "necromancer", x: 1000, y: 500 },
];

// Lowharbor's encounter enemies are story-gated in solo play. In multiplayer
// they are shared server-authoritatively; the client keeps quest flags for
// dialogue/progression even though the shared world keeps the enemies present.
export const LOWHARBOR_ENEMY_SPAWNS: readonly EnemySpawnDef[] = [
  { id: "lowharbor-breakwater-guardian", kind: "echo_guardian", x: 670, y: 200 },
  { id: "lowharbor-glasshouse-guardian", kind: "echo_archivist", x: 1080, y: 430 },
  { id: "lowharbor-gale-keeper", kind: "echo_warden", x: 1010, y: 1060 },
  { id: "lowharbor-saltwind-bat", kind: "cave_bat", x: 825, y: 545 },
];

// The replayable Gale Keeper finale: one boss plus four supporting hostiles.
// These are server-authoritative and shared in multiplayer; they are never
// duplicated by the ordinary multiplayer population multiplier.
export const GALE_ENCOUNTER_SPAWNS: readonly EnemySpawnDef[] = [
  { id: "gale-keeper-replay", kind: "echo_warden", x: 1010, y: 1060 },
  { id: "gale-support-skirmisher-1", kind: "echo_skirmisher", x: 930, y: 1010 },
  { id: "gale-support-bat-1", kind: "cave_bat", x: 960, y: 1120 },
  { id: "gale-support-guardian", kind: "echo_guardian", x: 880, y: 1080 },
  { id: "gale-support-archivist", kind: "echo_archivist", x: 1210, y: 1010 },
];

// Multiplayer multiplies only ordinary (non-boss) enemies; bosses keep the
// existing single-encounter structure.
export const MULTIPLAYER_ENEMY_MULTIPLIER = 2;

export function isBossKind(kind: EnemyKind): boolean {
  return ENEMY_STATS[kind].tier === "boss";
}

// --- Wire format -----------------------------------------------------------

export interface EnemyStateMessage {
  readonly id: string;
  readonly kind: EnemyKind;
  readonly region: string;
  readonly x: number;
  readonly y: number;
  readonly hp: number;
  readonly maxHp: number;
  readonly alive: boolean;
  readonly engaged: boolean;
  readonly targetId: string | null;
  readonly phase: number;
  // Authoritative boss attack-pattern index so clients render the matching
  // telegraph/animation. 0 for non-bosses.
  readonly pattern: number;
  readonly respawnInMs: number;
}

export interface EnemySnapshotMessage {
  readonly region: string;
  readonly enemies: readonly EnemyStateMessage[];
}

// A compact per-enemy delta. Broadcast only when something visible changed.
export interface EnemyUpdateMessage {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly hp: number;
  readonly alive: boolean;
  readonly engaged: boolean;
  readonly targetId: string | null;
  readonly phase: number;
}

export interface EnemyHitMessage {
  readonly id: string;
  readonly attackerId: string;
  readonly damage: number;
  readonly killed: boolean;
  readonly x: number;
  readonly y: number;
}

export interface EnemyAttackMessage {
  readonly id: string;
  readonly targetId: string;
  readonly damage: number;
  // Authoritative shield split. Optional for backward compatibility; when
  // absent the client treats the whole hit as HP damage (zero-shield behaviour).
  readonly shieldAbsorbed?: number;
  readonly hpDamage?: number;
  readonly shield?: number;
  readonly hp?: number;
  readonly x: number;
  readonly y: number;
}