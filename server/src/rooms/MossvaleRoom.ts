import { Client, Room } from "@colyseus/core";
import { schema, t } from "@colyseus/schema";
import type {
  CopperCookInput,
  CopperMatchAbortReason,
  CopperMatchPhase,
  CopperMatchPlayerInfo,
  CopperMatchResultPlayer,
  CopperProgressEvent,
  PlayerFacing,
} from "../../../shared/src/multiplayer.js";
import {
  COPPER_MATCH_COUNTDOWN_MS,
  COPPER_MATCH_ORDER_MS,
  COPPER_MATCH_ROUND_MS,
} from "../../../shared/src/multiplayer.js";
import {
  createCookProgress,
  DISHES,
  makeSequence,
  scoreCookOrder,
  submitCookKey,
  type CookKey,
  type CookProgress,
  type DishDefinition,
} from "../../../shared/src/cookOff.js";
import { getRegionObstacles, PLAYER_BODY, type AABB, type Region } from "../../../shared/src/worldCollision.js";
import { isPvpWeaponId, isInPvpAttack, knockbackVelocity, PVP_WEAPON_RULES } from "./PvpRules.js";
import {
  ENEMY_STATS,
  ECHOING_DEPTHS_ENEMY_SPAWNS,
  GALE_ENCOUNTER_SPAWNS,
  LOWHARBOR_ENEMY_SPAWNS,
  MOSSVALE_ENEMY_SPAWNS,
  WHISPERING_HOLLOW_ENEMY_SPAWNS,
  MULTIPLAYER_ENEMY_MULTIPLIER,
  isBossKind,
  type EnemyKind,
  type EnemySpawnDef,
  type EnemyStateMessage,
} from "../../../shared/src/enemies.js";
import {
  GALE_ENCOUNTER_VICTORY_RESET_MS,
  type GaleCinematicEnd,
  type GaleEncounterAbortReason,
  type GaleEncounterPhase,
  type GaleEncounterStateMessage,
} from "../../../shared/src/encounter.js";

interface EnemyRuntime {
  id: string;
  kind: EnemyKind;
  region: string;
  x: number;
  y: number;
  homeX: number;
  homeY: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  engaged: boolean;
  targetId: string | null;
  phase: number;
  respawnAt: number;
  nextAttackAt: number;
  hitRadius: number;
  // Authoritative Echo Warden boss-pattern state (0 for non-bosses).
  pattern: number;
  windupUntil: number;
  attackAimAngle: number;
  attackTargetX: number;
  attackTargetY: number;
  bossEnraged: boolean;
}

const ENEMY_RESPAWN_DELAY_MS = 45_000;
const ENEMY_SNAPSHOT_INTERVAL_MS = 100;
const ENEMY_HEAL_RATE_LIMIT_MS = 200;
// Shield restoration is independent from HP healing, with its own limiter so the
// two systems never share cooldown state.
const ENEMY_SHIELD_RATE_LIMIT_MS = 200;

const MOSSVALE_BOUNDS = { width: 2880, height: 2080 };
const LOWHARBOR_BOUNDS = { width: 1600, height: 1200 };
const WHISPERING_HOLLOW_BOUNDS = { width: 1280, height: 832 };
const ECHOING_DEPTHS_BOUNDS = { width: 1280, height: 832 };
const WALK_SPEED = 118;
const SPRINT_SPEED = 188;
const INPUT_RATE_LIMIT_MS = 30;
const INPUT_TIMEOUT_MS = 250;
const PVP_INVULNERABILITY_MS = 420;
const RESPAWN_DELAY_MS = 1_800;
const MOSSVALE_COASTAL_STOP = { x: 790, y: 1420 };
const LOWHARBOR_BUS_STOP = { x: 135, y: 590 };
const HOME_ANCHOR = { x: 428, y: 420 };
const HOME_FALLBACK = { x: 428, y: 444 };
const LOWHARBOR_ENTER_RANGE = 124;
const LOWHARBOR_RETURN_RANGE = 104;
// Whispering Hollow is a server-backed region entered from the eastern sign and
// exited on the western trail. Coordinates mirror the client scene/sign.
const WHISPERING_HOLLOW_ENTRANCE = { x: 2810, y: 520 };
const WHISPERING_HOLLOW_ENTRY_RANGE = 132;
const WHISPERING_HOLLOW_SPAWN = { x: 90, y: 420 };
const WHISPERING_HOLLOW_EXIT = { x: 40, y: 420 };
const WHISPERING_HOLLOW_EXIT_RANGE = 120;
const MOSSVALE_HOLLOW_RETURN = { x: 2425, y: 380 };
// Echoing Depths is entered from Whispering Hollow's eastern passage and exits
// back to the same clearing. Coordinates mirror the client scenes.
const ECHOING_DEPTHS_ENTRY = { x: 1190, y: 265 };
const ECHOING_DEPTHS_ENTRY_RANGE = 120;
const ECHOING_DEPTHS_SPAWN = { x: 82, y: 594 };
const ECHOING_DEPTHS_EXIT = { x: 116, y: 594 };
const ECHOING_DEPTHS_EXIT_RANGE = 120;
const HOLLOW_RETURN_FROM_DEPTHS = { x: 1145, y: 265 };
const COPPER_LADLE_STATIONS = [
  { id: 0, x: 1360, y: 382 }, { id: 1, x: 1600, y: 382 },
  { id: 2, x: 1360, y: 507 }, { id: 3, x: 1600, y: 507 },
] as const;
const COPPER_LADLE_CLAIM_RANGE = 88;

// Replayable Gale Keeper finale. The portal sits on the beach beside Stormspire,
// separate from the stormspireGate stair image at (1090,900).
const STORMSPIRE_PORTAL = { x: 1175, y: 985 };
const STORMSPIRE_PORTAL_RANGE = 120;
const GALE_BOSS_ID = "gale-keeper-replay";
const GALE_ENCOUNTER_IDS = new Set(GALE_ENCOUNTER_SPAWNS.map((spawn) => spawn.id));

interface GaleRuntime {
  encounterId: number;
  phase: GaleEncounterPhase;
  participants: Map<string, { ready: boolean }>;
  startAt: number;
  phaseEndsAt: number | null;
}

// Enemy population by server region. Bosses are never duplicated by the
// multiplayer population rule; ordinary enemies may be doubled.
const REGION_ENEMY_SPAWNS: Readonly<Record<string, readonly EnemySpawnDef[]>> = {
  mossvale: MOSSVALE_ENEMY_SPAWNS,
  whispering_hollow: WHISPERING_HOLLOW_ENEMY_SPAWNS,
  echoing_depths: ECHOING_DEPTHS_ENEMY_SPAWNS,
  lowharbor: LOWHARBOR_ENEMY_SPAWNS,
};

// Slack (world px) granted to a client's reported position beyond the distance
// the body could physically cover in the elapsed time, and beyond a server-side
// replay of the submitted direction. Small enough to block teleporting/clipping,
// large enough to absorb frame-timing jitter and wall-sliding.
const POSE_TOLERANCE = 28;
const PATH_TOLERANCE = 28;
// A reported pose newer than this suppresses server-side dead-reckoning so the
// server never integrates movement on top of a position the client already owns.
const POSE_FRESH_MS = 200;

// Authoritative collision geometry, computed once from the shared module.
const REGION_COLLISION: Readonly<Record<Region, readonly AABB[]>> = {
  mossvale: getRegionObstacles("mossvale"),
  lowharbor: getRegionObstacles("lowharbor"),
  whispering_hollow: getRegionObstacles("whispering_hollow"),
  echoing_depths: getRegionObstacles("echoing_depths"),
};

function regionOf(value: string): Region {
  if (value === "lowharbor") return "lowharbor";
  if (value === "whispering_hollow") return "whispering_hollow";
  if (value === "echoing_depths") return "echoing_depths";
  return "mossvale";
}

function boundsForRegion(value: string): { readonly width: number; readonly height: number } {
  const region = regionOf(value);
  if (region === "lowharbor") return LOWHARBOR_BOUNDS;
  if (region === "whispering_hollow") return WHISPERING_HOLLOW_BOUNDS;
  if (region === "echoing_depths") return ECHOING_DEPTHS_BOUNDS;
  return MOSSVALE_BOUNDS;
}

// Axis-separated AABB resolution against feet position (x, y). Moves along X,
// then Y, clamping against each overlapping obstacle so the body slides along
// edges instead of stopping or tunnelling. Pure: identical inputs always yield
// identical outputs, so the server can replay a client's submitted direction to
// sanity-check its reported position. Uses the shared body metrics and geometry.
function resolveMovement(
  x: number,
  y: number,
  dx: number,
  dy: number,
  bounds: { readonly width: number; readonly height: number },
  obstacles: readonly AABB[],
): { x: number; y: number } {
  const halfWidth = PLAYER_BODY.halfWidth;
  const halfHeight = PLAYER_BODY.halfHeight;
  const offsetY = PLAYER_BODY.centerOffsetY;
  let nextX = x;
  let nextY = y;

  if (dx !== 0) {
    nextX = Math.max(halfWidth, Math.min(bounds.width - halfWidth, x + dx));
    const centerY = y + offsetY;
    for (const obstacle of obstacles) {
      const minX = obstacle.x - obstacle.width / 2;
      const maxX = obstacle.x + obstacle.width / 2;
      const minY = obstacle.y - obstacle.height / 2;
      const maxY = obstacle.y + obstacle.height / 2;
      if (centerY + halfHeight <= minY || centerY - halfHeight >= maxY) continue;
      if (nextX + halfWidth <= minX || nextX - halfWidth >= maxX) continue;
      nextX = dx > 0 ? Math.min(nextX, minX - halfWidth) : Math.max(nextX, maxX + halfWidth);
    }
  }

  if (dy !== 0) {
    nextY = Math.max(
      halfHeight - offsetY,
      Math.min(bounds.height - halfHeight - offsetY, y + dy),
    );
    const centerX = nextX;
    for (const obstacle of obstacles) {
      const minX = obstacle.x - obstacle.width / 2;
      const maxX = obstacle.x + obstacle.width / 2;
      const minY = obstacle.y - obstacle.height / 2;
      const maxY = obstacle.y + obstacle.height / 2;
      if (centerX + halfWidth <= minX || centerX - halfWidth >= maxX) continue;
      if (nextY + offsetY + halfHeight <= minY || nextY + offsetY - halfHeight >= maxY) continue;
      nextY = dy > 0
        ? Math.min(nextY, minY - offsetY - halfHeight)
        : Math.max(nextY, maxY - offsetY + halfHeight);
    }
  }

  return { x: nextX, y: nextY };
}

// Decide whether a client's reported feet position is physically plausible given
// the last accepted position, the elapsed time, and the submitted direction.
// Rejects: out-of-bounds bodies, positions overlapping obstacles, displacements
// faster than sprint speed allows, and displacements inconsistent with a replay
// of the submitted direction (i.e. teleporting through geometry).
function validateReportedPosition(
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  dirX: number,
  dirY: number,
  elapsedMs: number,
  bounds: { readonly width: number; readonly height: number },
  obstacles: readonly AABB[],
): boolean {
  const halfWidth = PLAYER_BODY.halfWidth;
  const halfHeight = PLAYER_BODY.halfHeight;
  const offsetY = PLAYER_BODY.centerOffsetY;

  if (toX < halfWidth || toX > bounds.width - halfWidth) return false;
  if (toY < halfHeight - offsetY || toY > bounds.height - halfHeight - offsetY) return false;

  const dx = toX - fromX;
  const dy = toY - fromY;
  const distance = Math.hypot(dx, dy);
  const maxDistance = (SPRINT_SPEED * Math.max(elapsedMs, 0)) / 1000 + POSE_TOLERANCE;
  if (distance > maxDistance) return false;

  const centerX = toX;
  const centerY = toY + offsetY;
  for (const obstacle of obstacles) {
    const minX = obstacle.x - obstacle.width / 2;
    const maxX = obstacle.x + obstacle.width / 2;
    const minY = obstacle.y - obstacle.height / 2;
    const maxY = obstacle.y + obstacle.height / 2;
    if (
      centerX + halfWidth > minX &&
      centerX - halfWidth < maxX &&
      centerY + halfHeight > minY &&
      centerY - halfHeight < maxY
    ) {
      return false;
    }
  }

  if (distance > 0.0001) {
    const length = Math.hypot(dirX, dirY);
    if (length > 0) {
      const replay = resolveMovement(
        fromX,
        fromY,
        (dirX / length) * distance,
        (dirY / length) * distance,
        bounds,
        obstacles,
      );
      if (Math.hypot(replay.x - toX, replay.y - toY) > PATH_TOLERANCE) return false;
    }
  }

  return true;
}

interface PlayerInputMessage {
  x: number;
  y: number;
  sprint: boolean;
  facing: PlayerFacing;
  px?: number;
  py?: number;
}
interface KnockbackState { readonly vx: number; readonly vy: number; readonly until: number }

function isPlayerInputMessage(value: unknown): value is PlayerInputMessage {
  if (typeof value !== "object" || value === null) return false;
  const input = value as Record<string, unknown>;
  if (!(typeof input.x === "number" && Number.isFinite(input.x) && Math.abs(input.x) <= 1 &&
    typeof input.y === "number" && Number.isFinite(input.y) && Math.abs(input.y) <= 1 &&
    typeof input.sprint === "boolean" &&
    (input.facing === "north" || input.facing === "south" || input.facing === "east" || input.facing === "west"))) {
    return false;
  }
  if (input.px !== undefined && (typeof input.px !== "number" || !Number.isFinite(input.px))) return false;
  if (input.py !== undefined && (typeof input.py !== "number" || !Number.isFinite(input.py))) return false;
  return true;
}

function cleanPlayerName(value: unknown): string {
  if (typeof value !== "string") return "Traveler";
  const name = value.replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 18);
  return name.length > 0 ? name : "Traveler";
}

function isRequestId(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

export interface ShieldedDamageResult {
  readonly shieldAbsorbed: number;
  readonly hpDamage: number;
  readonly remainingShield: number;
}

// Single authoritative damage split shared by BOTH PvE (enemyHitPlayer) and PvP
// (resolvePlayerAttack). Incoming damage consumes shield first; only the
// remainder reduces HP. Shield can never go negative, and shield depletion alone
// never produces HP damage (so it can never kill). With zero shield this is
// exactly the previous behaviour: shieldAbsorbed 0, hpDamage === damage.
export function computeShieldedDamage(shield: number, damage: number): ShieldedDamageResult {
  const safeShield = Number.isFinite(shield) ? Math.max(0, shield) : 0;
  const safeDamage = Number.isFinite(damage) ? Math.max(0, damage) : 0;
  const shieldAbsorbed = Math.min(safeShield, safeDamage);
  return {
    shieldAbsorbed,
    hpDamage: safeDamage - shieldAbsorbed,
    remainingShield: safeShield - shieldAbsorbed,
  };
}

// Reconcile a player's authoritative HP with an optional client-reported value
// on region travel. The server HP is the source of truth; a valid incoming value
// may only lower it (never heal or exceed maxHp), and anything out of range is
// ignored. Returns the HP to store.
export function reconcileTravelHp(serverHp: number, maxHp: number, incoming: unknown): number {
  if (typeof incoming === "number" && Number.isInteger(incoming) && incoming >= 0 && incoming <= maxHp) {
    return Math.min(serverHp, incoming);
  }
  return serverHp;
}

// True only for a stats object with a finite, strictly positive max HP. Guards
// against NaN/zero/negative HP from corrupt or missing data.
export function isValidEnemyStats(stats: unknown): stats is (typeof ENEMY_STATS)[EnemyKind] {
  if (typeof stats !== "object" || stats === null) return false;
  const hp = (stats as { maxHp?: unknown }).maxHp;
  return typeof hp === "number" && Number.isFinite(hp) && hp > 0;
}

// Resolve enemy stats for a kind, or null if the kind is unknown or its stats are
// invalid. Prevents bad data from creating enemies with NaN/zero/negative HP or
// crashing the room.
export function getEnemyStats(kind: EnemyKind): (typeof ENEMY_STATS)[EnemyKind] | null {
  const stats = ENEMY_STATS[kind];
  return isValidEnemyStats(stats) ? stats : null;
}

// Half-extent used for an enemy's body footprint (matches the hit radius set in
// addEnemy). Bosses are never duplicated, but the mapping is kept total.
function enemyBodyHalf(kind: EnemyKind): number {
  const tier = getEnemyStats(kind)?.tier;
  return tier === "boss" ? 26 : tier === "elite" ? 20 : 16;
}

// Preferred center-to-center separation for a multiplayer duplicate so the two
// bodies (≈16–20 px half-extent each) do not overlap. 52 px clears even elites.
const DUPLICATE_SEPARATION = 52;

function overlapsRegionObstacle(x: number, y: number, half: number, obstacles: readonly AABB[]): boolean {
  for (const obstacle of obstacles) {
    const minX = obstacle.x - obstacle.width / 2;
    const maxX = obstacle.x + obstacle.width / 2;
    const minY = obstacle.y - obstacle.height / 2;
    const maxY = obstacle.y + obstacle.height / 2;
    if (x + half > minX && x - half < maxX && y + half > minY && y - half < maxY) return true;
  }
  return false;
}

// Compute a walkable position for a multiplayer duplicate of the enemy at
// (spawnX, spawnY): ~52 px away where terrain allows, kept inside region bounds
// and clear of obstacles. Tries the original diagonal first, then compass
// directions, then shorter distances. Returns null if no candidate fits, so the
// caller skips the duplicate rather than overlapping the original. Pure:
// identical inputs yield identical output.
export function duplicateSpawnPosition(
  region: string,
  spawnX: number,
  spawnY: number,
  bodyHalf: number,
): { x: number; y: number } | null {
  const bounds = boundsForRegion(region);
  const obstacles = REGION_COLLISION[regionOf(region)];
  const minX = bodyHalf;
  const maxX = bounds.width - bodyHalf;
  const minY = bodyHalf;
  const maxY = bounds.height - bodyHalf;
  const distances = [DUPLICATE_SEPARATION, 48, 44];
  const directions = [
    { x: 34, y: 26 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }, { x: 0, y: -1 },
    { x: 1, y: 1 }, { x: -1, y: 1 }, { x: 1, y: -1 }, { x: -1, y: -1 },
  ];
  for (const distance of distances) {
    for (const dir of directions) {
      const len = Math.hypot(dir.x, dir.y) || 1;
      const x = spawnX + (dir.x / len) * distance;
      const y = spawnY + (dir.y / len) * distance;
      if (x < minX || x > maxX || y < minY || y > maxY) continue;
      if (overlapsRegionObstacle(x, y, bodyHalf, obstacles)) continue;
      return { x, y };
    }
  }
  return null;
}

function registeredHomeSpawn(value: unknown): { x: number; y: number } {
  if (typeof value !== "object" || value === null) return { ...HOME_FALLBACK };
  const spawn = value as Record<string, unknown>;
  if (typeof spawn.x !== "number" || typeof spawn.y !== "number" ||
    !Number.isFinite(spawn.x) || !Number.isFinite(spawn.y) ||
    Math.hypot(spawn.x - HOME_ANCHOR.x, spawn.y - HOME_ANCHOR.y) > 48) {
    return { ...HOME_FALLBACK };
  }
  return { x: spawn.x, y: spawn.y };
}

// ---------------------------------------------------------------------------
// Online competitive Copper Ladle: authoritative match state.
//
// The server owns the round timer, sequence generation, input validation and
// scoring (reusing ./cookOff.ts unchanged). Clients only predict locally and
// send discrete inputs; they never assert scores or decide match timing.
// ---------------------------------------------------------------------------

interface MatchPlayerState {
  readonly sessionId: string;
  readonly stationId: number;
  readonly name: string;
  seed: number;
  dish: DishDefinition;
  progress: CookProgress;
  orderMs: number;
  orderIndex: number;
  score: number;
  served: number;
  correctInputs: number;
  incorrectInputs: number;
  bestRoundCombo: number;
  lastInputSeq: number;
  lastEventSeq: number;
  lastProgressEventSeq: number;
  lastSentIndex: number;
  lastSentScore: number;
  lastSentCombo: number;
  lastSentMistakes: number;
  lastSentServed: number;
}

interface ActiveMatch {
  readonly matchId: number;
  phase: CopperMatchPhase;
  readonly players: [MatchPlayerState, MatchPlayerState];
  readonly startAt: number;
  readonly endsAt: number;
  lastTickAt: number;
}

interface ReadyCandidate {
  readonly id: string;
  readonly player: InstanceType<typeof MossvalePlayer>;
}

// Deterministic per-order generation, byte-for-byte identical to the client's
// CopperLadleCookOff.newOrder so server replay and client prediction agree.
function createMatchOrder(
  seed: number,
  roundMs: number,
): { seed: number; dish: DishDefinition; expected: CookKey[]; orderMs: number } {
  const nextSeed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  const dish = DISHES[nextSeed % DISHES.length]!;
  const length = Math.min(10, dish.sequenceLength + Math.floor((COPPER_MATCH_ROUND_MS - roundMs) / 30_000));
  return { seed: nextSeed, dish, expected: makeSequence(nextSeed, length), orderMs: COPPER_MATCH_ORDER_MS };
}

function isCopperCookInput(value: unknown): value is CopperCookInput {
  return value === "SERVE" || value === "W" || value === "A" || value === "S" || value === "D";
}

export const MossvalePlayer = schema({
  x: t.number().default(600),
  y: t.number().default(510),
  name: t.string().default("Traveler"),
  appearanceId: t.string().default("fern"),
  equippedCapeId: t.string().default(""),
  facing: t.string().default("south"),
  moving: t.boolean().default(false),
  copperStation: t.number().default(-1),
  region: t.string().default("mossvale"),
  hp: t.number().default(100),
  maxHp: t.number().default(100),
  // Magical shield points. Default 0 so existing players behave exactly as
  // before; absorption is introduced in a later step. Server-authoritative:
  // there is intentionally no client message that writes these directly.
  shield: t.number().default(0),
  maxShield: t.number().default(0),
  dead: t.boolean().default(false),
  weaponId: t.string().default("ashwood_staff"),
}, "MossvalePlayer");

export const MossvaleState = schema({
  players: t.map(MossvalePlayer),
}, "MossvaleState");

type MossvaleStateInstance = InstanceType<typeof MossvaleState>;

export class MossvaleRoom extends Room<{ state: MossvaleStateInstance }> {
  override maxClients = 4;
  override state = new MossvaleState();

  private readonly movementInputs = new Map<string, PlayerInputMessage>();
  private readonly lastInputAt = new Map<string, number>();
  private readonly lastPoseAt = new Map<string, number>();
  private readonly registeredHomes = new Map<string, { x: number; y: number }>();
  private readonly lastAttackAt = new Map<string, { basic: number; ability: number; requestId: number }>();
  private readonly invulnerableUntil = new Map<string, number>();
  private readonly knockbacks = new Map<string, KnockbackState>();
  private readonly respawnAt = new Map<string, number>();
  private readonly readySessions = new Set<string>();
  private activeMatch: ActiveMatch | null = null;
  private matchSeq = 0;
  private readonly enemies = new Map<string, EnemyRuntime>();
  private readonly enemyRegions = new Set<string>();
  private readonly enemyAttackReadyAt = new Map<string, number>();
  private readonly enemyHealAt = new Map<string, number>();
  private readonly enemyShieldAt = new Map<string, number>();
  private lastEnemySnapshotAt = 0;
  private multiplayerPopulation = false;
  // Lowharbor's enemies are story-gated; the client unlocks each spawn id.
  private readonly unlockedEnemies = new Set<string>();
  // Replayable Gale Keeper finale coordinator (null when idle).
  private gale: GaleRuntime | null = null;
  private galeSeq = 0;

  override onCreate(): void {
    this.setPrivate(true);
    this.setSimulationInterval((deltaMs) => this.simulate(deltaMs), 50);
    this.onMessage("input", (client, payload: unknown) => {
      if (!isPlayerInputMessage(payload)) return;
      const player = this.state.players.get(client.sessionId);
      if (player === undefined || player.dead) return;
      const now = Date.now();
      const previous = this.lastInputAt.get(client.sessionId) ?? 0;
      if (now - previous < INPUT_RATE_LIMIT_MS) return;
      this.lastInputAt.set(client.sessionId, now);
      this.movementInputs.set(client.sessionId, payload);
      player.facing = payload.facing;
      player.moving = payload.x !== 0 || payload.y !== 0;

      // Clients that report their collision-resolved position (px/py) own their
      // movement: adopt it when physically plausible, otherwise keep the last
      // accepted position so a tampered/desynced client cannot teleport or clip
      // through geometry. The pose timestamp advances on every reported pose so
      // the simulator suppresses dead-reckoning while the client is authoritative.
      // Clients that omit px/py fall back to server-side dead-reckoning.
      if (payload.px === undefined || payload.py === undefined) return;
      const lastPoseAt = this.lastPoseAt.get(client.sessionId) ?? now;
      this.lastPoseAt.set(client.sessionId, now);
      const bounds = boundsForRegion(player.region);
      const obstacles = REGION_COLLISION[regionOf(player.region)];
      if (validateReportedPosition(
        player.x, player.y, payload.px, payload.py,
        payload.x, payload.y, now - lastPoseAt, bounds, obstacles,
      )) {
        player.x = payload.px;
        player.y = payload.py;
      }
    });

    this.onMessage("region:travel", (client, payload: unknown) => {
      const values = typeof payload === "object" && payload !== null ? payload as Record<string, unknown> : {};
      const requestId = values.requestId;
      const destination = values.destination;
      const player = this.state.players.get(client.sessionId);
      if (!isRequestId(requestId) || player === undefined || player.dead ||
        (destination !== "mossvale" && destination !== "lowharbor" && destination !== "whispering_hollow" && destination !== "echoing_depths")) {
        if (isRequestId(requestId)) client.send("region:travel-result", { requestId, accepted: false });
        return;
      }
      let accepted = false;
      if (destination === "lowharbor" && player.region === "mossvale" &&
        Math.hypot(player.x - MOSSVALE_COASTAL_STOP.x, player.y - MOSSVALE_COASTAL_STOP.y) <= LOWHARBOR_ENTER_RANGE) {
        player.region = "lowharbor";
        player.x = LOWHARBOR_BUS_STOP.x + 42;
        player.y = LOWHARBOR_BUS_STOP.y;
        accepted = true;
      } else if (destination === "mossvale" && player.region === "lowharbor" &&
        Math.hypot(player.x - (LOWHARBOR_BUS_STOP.x + 42), player.y - LOWHARBOR_BUS_STOP.y) <= LOWHARBOR_RETURN_RANGE) {
        player.region = "mossvale";
        player.x = MOSSVALE_COASTAL_STOP.x + 78;
        player.y = MOSSVALE_COASTAL_STOP.y + 20;
        accepted = true;
      } else if (destination === "whispering_hollow" && player.region === "mossvale" &&
        Math.hypot(player.x - WHISPERING_HOLLOW_ENTRANCE.x, player.y - WHISPERING_HOLLOW_ENTRANCE.y) <= WHISPERING_HOLLOW_ENTRY_RANGE) {
        player.region = "whispering_hollow";
        player.x = WHISPERING_HOLLOW_SPAWN.x;
        player.y = WHISPERING_HOLLOW_SPAWN.y;
        accepted = true;
      } else if (destination === "mossvale" && player.region === "whispering_hollow" &&
        Math.hypot(player.x - WHISPERING_HOLLOW_EXIT.x, player.y - WHISPERING_HOLLOW_EXIT.y) <= WHISPERING_HOLLOW_EXIT_RANGE) {
        player.region = "mossvale";
        player.x = MOSSVALE_HOLLOW_RETURN.x;
        player.y = MOSSVALE_HOLLOW_RETURN.y;
        accepted = true;
      } else if (destination === "echoing_depths" && player.region === "whispering_hollow" &&
        Math.hypot(player.x - ECHOING_DEPTHS_ENTRY.x, player.y - ECHOING_DEPTHS_ENTRY.y) <= ECHOING_DEPTHS_ENTRY_RANGE) {
        player.region = "echoing_depths";
        player.x = ECHOING_DEPTHS_SPAWN.x;
        player.y = ECHOING_DEPTHS_SPAWN.y;
        accepted = true;
      } else if (destination === "whispering_hollow" && player.region === "echoing_depths" &&
        Math.hypot(player.x - ECHOING_DEPTHS_EXIT.x, player.y - ECHOING_DEPTHS_EXIT.y) <= ECHOING_DEPTHS_EXIT_RANGE) {
        player.region = "whispering_hollow";
        player.x = HOLLOW_RETURN_FROM_DEPTHS.x;
        player.y = HOLLOW_RETURN_FROM_DEPTHS.y;
        accepted = true;
      }
      if (accepted) {
        // Preserve the player's current HP across every region transition. The
        // server HP is authoritative; an optional client-reported value may only
        // lower it (never heal or exceed maxHp) and is validated/clamped so the
        // travel payload cannot be used to gain health.
        player.hp = reconcileTravelHp(player.hp, player.maxHp, values.currentHp);
        player.moving = false;
        this.movementInputs.delete(client.sessionId);
        this.lastInputAt.delete(client.sessionId);
        this.lastPoseAt.set(client.sessionId, Date.now());
        this.knockbacks.delete(client.sessionId);
      }
      client.send("region:travel-result", { requestId, accepted, region: player.region, x: player.x, y: player.y });
      if (accepted) {
        this.spawnRegionBase(player.region);
        this.syncMultiplayerPopulation();
        this.sendEnemySnapshot(player.region);
        this.addGaleParticipantOnArrival(client);
      }
    });

    this.onMessage("combat:equip", (client, payload: unknown) => {
      const values = typeof payload === "object" && payload !== null ? payload as Record<string, unknown> : {};
      const weaponId = values.weaponId;
      const player = this.state.players.get(client.sessionId);
      if (player === undefined || player.dead) return;
      if (isPvpWeaponId(weaponId)) player.weaponId = weaponId;
      const capeId = values.equippedCapeId;
      if (capeId === null || capeId === "") player.equippedCapeId = "";
      else if (capeId === "nature_cape" || capeId === "storm_cape" || capeId === "holy_cape" ||
        capeId === "fire_cape" || capeId === "crimson_cowl" || capeId === "arcane_cape" ||
        capeId === "ice_cape" || capeId === "necro_cape" || capeId === "sorcerer_cape" || capeId === "cleric_cape") {
        player.equippedCapeId = capeId;
      }
    });

    this.onMessage("combat:attack", (client, payload: unknown) => {
      const values = typeof payload === "object" && payload !== null ? payload as Record<string, unknown> : {};
      if (!isRequestId(values.requestId) || typeof values.ability !== "boolean") return;
      this.resolvePlayerAttack(client, values.requestId, values.ability);
    });
    this.onMessage("character:request-home-respawn", (client) => {
      const player = this.state.players.get(client.sessionId);
      if (player === undefined || player.dead || player.region !== "mossvale") return;
      player.hp = 0;
      player.dead = true;
      player.moving = false;
      this.movementInputs.delete(client.sessionId);
      this.knockbacks.delete(client.sessionId);
      this.respawnAt.set(client.sessionId, Date.now() + RESPAWN_DELAY_MS);
    });
    this.onMessage("character:health-report", (client, payload: unknown) => {
      const player = this.state.players.get(client.sessionId);
      const hp = typeof payload === "object" && payload !== null
        ? (payload as Record<string, unknown>).hp
        : undefined;
      if (player === undefined || player.dead || player.region !== "mossvale" ||
        typeof hp !== "number" || !Number.isInteger(hp) || hp < 0 || hp > player.maxHp) return;
      player.hp = Math.min(player.hp, hp);
      if (player.hp <= 0) {
        player.dead = true;
        player.moving = false;
        this.movementInputs.delete(client.sessionId);
        this.knockbacks.delete(client.sessionId);
        this.respawnAt.set(client.sessionId, Date.now() + RESPAWN_DELAY_MS);
      }
    });

    // Server-authoritative PvE: a client sends only an attack intent for a
    // shared enemy; the server validates range/arc/cooldown/alive and applies
    // damage to the single shared HP pool.
    this.onMessage("combat:enemy-attack", (client, payload: unknown) => {
      const values = typeof payload === "object" && payload !== null ? payload as Record<string, unknown> : {};
      const player = this.state.players.get(client.sessionId);
      if (player === undefined || player.dead) return;
      const enemyId = values.enemyId;
      if (typeof enemyId !== "string") return;
      const enemy = this.enemies.get(enemyId);
      if (enemy === undefined || !enemy.alive || enemy.region !== player.region) return;
      const ability = values.ability === true;
      const weapon = PVP_WEAPON_RULES[player.weaponId] ?? PVP_WEAPON_RULES.ashwood_staff;
      if (weapon === undefined) return; // no valid weapon rule: reject safely, never crash
      const now = Date.now();
      const readyAt = this.enemyAttackReadyAt.get(client.sessionId) ?? 0;
      if (now < readyAt) return;
      this.enemyAttackReadyAt.set(
        client.sessionId,
        now + (ability ? weapon.ability.cooldownMs : weapon.cooldownMs),
      );
      // Re-validate geometry server-side against the shared enemy position.
      const attacker = { x: player.x, y: player.y, facing: player.facing as PlayerFacing };
      if (!isInPvpAttack(attacker, enemy, weapon, ability, enemy.hitRadius)) return;
      const damage = ability ? weapon.ability.damage : weapon.damage;
      enemy.hp = Math.max(0, enemy.hp - damage);
      enemy.engaged = true;
      enemy.targetId = client.sessionId;
      const killed = enemy.hp <= 0;
      if (killed) {
        enemy.alive = false;
        enemy.engaged = false;
        enemy.targetId = null;
        enemy.respawnAt = isBossKind(enemy.kind) || GALE_ENCOUNTER_IDS.has(enemy.id)
          ? 0
          : now + ENEMY_RESPAWN_DELAY_MS;
        if (enemy.id === GALE_BOSS_ID) this.enterGaleVictory(now);
      }
      this.broadcast("enemy:hit", {
        id: enemy.id, attackerId: client.sessionId, damage, killed, x: enemy.x, y: enemy.y,
      });
      this.sendEnemySnapshot(enemy.region);
    });

    // Authoritative healing: clients request a heal; the server clamps to maxHp
    // and rate-limits, so local healing can never exceed or overwrite damage.
    // Each request carries a requestId and is acknowledged so the client only
    // consumes the item once the heal is actually accepted.
    this.onMessage("character:heal", (client, payload: unknown) => {
      const values = typeof payload === "object" && payload !== null ? payload as Record<string, unknown> : {};
      const requestId = values.requestId;
      const canAck = isRequestId(requestId);
      const reject = (): void => {
        if (canAck) client.send("character:heal-result", { requestId, accepted: false });
      };
      const player = this.state.players.get(client.sessionId);
      if (player === undefined || player.dead) { reject(); return; }
      const amount = values.amount;
      if (typeof amount !== "number" || !Number.isInteger(amount) || amount <= 0 || amount > 200) { reject(); return; }
      const now = Date.now();
      const last = this.enemyHealAt.get(client.sessionId) ?? 0;
      if (now - last < ENEMY_HEAL_RATE_LIMIT_MS) { reject(); return; }
      this.enemyHealAt.set(client.sessionId, now);
      if (player.hp >= player.maxHp) { reject(); return; }
      player.hp = Math.min(player.maxHp, player.hp + amount);
      if (canAck) {
        client.send("character:heal-result", {
          requestId, accepted: true, hp: player.hp, maxHp: player.maxHp,
        });
      }
    });

    // Authoritative shield restoration. Independent from healing: it never reads
    // or writes HP, clamps to maxShield, rate-limits separately, and rejects when
    // already at maximum. Clients can never set shield/maxShield directly; every
    // validly identified request (including rejects) is acknowledged.
    this.onMessage("character:shield", (client, payload: unknown) => {
      const values = typeof payload === "object" && payload !== null ? payload as Record<string, unknown> : {};
      const requestId = values.requestId;
      const canAck = isRequestId(requestId);
      const reject = (): void => {
        if (canAck) client.send("character:shield-result", { requestId, accepted: false });
      };
      const player = this.state.players.get(client.sessionId);
      if (player === undefined || player.dead) { reject(); return; }
      const amount = values.amount;
      if (typeof amount !== "number" || !Number.isFinite(amount) || amount <= 0 || amount > 200) { reject(); return; }
      const now = Date.now();
      const last = this.enemyShieldAt.get(client.sessionId) ?? 0;
      if (now - last < ENEMY_SHIELD_RATE_LIMIT_MS) { reject(); return; }
      this.enemyShieldAt.set(client.sessionId, now);
      if (player.shield >= player.maxShield) { reject(); return; }
      player.shield = Math.min(player.maxShield, player.shield + amount);
      if (canAck) {
        client.send("character:shield-result", {
          requestId, accepted: true, shield: player.shield, maxShield: player.maxShield,
        });
      }
    });

    // Live cosmetic update so other players see an appearance change without a
    // reconnect. Reuses the same allow-list as join; the authoritative schema
    // value then propagates to every client via the state snapshot. Cape is
    // validated with the same allow-list as join (empty string unequips).
    this.onMessage("character:appearance", (client, payload: unknown) => {
      const values = typeof payload === "object" && payload !== null ? payload as Record<string, unknown> : {};
      const player = this.state.players.get(client.sessionId);
      if (player === undefined) return;
      const appearanceId = values.appearanceId;
      if (appearanceId === "fern" || appearanceId === "clay" ||
        appearanceId === "river" || appearanceId === "heather" ||
        appearanceId === "black" || appearanceId === "forest_green" ||
        appearanceId === "burgundy" || appearanceId === "midnight_blue") {
        player.appearanceId = appearanceId;
      }
      const capeId = values.equippedCapeId;
      if (capeId === "") {
        player.equippedCapeId = "";
      } else if (capeId === "nature_cape" || capeId === "storm_cape" ||
        capeId === "holy_cape" || capeId === "fire_cape" ||
        capeId === "crimson_cowl" || capeId === "arcane_cape" ||
        capeId === "ice_cape" || capeId === "necro_cape" ||
        capeId === "sorcerer_cape" || capeId === "cleric_cape") {
        player.equippedCapeId = capeId;
      }
    });

    // Lowharbor's story-gated enemies are spawned only when a client unlocks them.
    this.onMessage("enemy:unlock", (client, payload: unknown) => {
      const values = typeof payload === "object" && payload !== null ? payload as Record<string, unknown> : {};
      const player = this.state.players.get(client.sessionId);
      if (player === undefined || player.region !== "lowharbor") return;
      const ids = Array.isArray(values.ids) ? values.ids : [];
      for (const id of ids) {
        if (typeof id === "string") this.unlockEnemy(id);
      }
    });

    this.onMessage("copper:claim", (client, payload: unknown) => {
      if (typeof payload !== "object" || payload === null) return;
      const values = payload as Record<string, unknown>;
      const stationId = values.stationId;
      const requestId = values.requestId;
      if (!Number.isInteger(stationId) || (stationId as number) < 0 || (stationId as number) > 3 ||
        !Number.isInteger(requestId) || (requestId as number) < 0) return;
      const player = this.state.players.get(client.sessionId);
      if (player === undefined || player.region !== "mossvale" || player.dead) return;
      const station = COPPER_LADLE_STATIONS.find((entry) => entry.id === stationId);
      if (station === undefined || Math.hypot(player.x - station.x, player.y - station.y) > COPPER_LADLE_CLAIM_RANGE) {
        client.send("copper:claim-result", { requestId, accepted: false, reason: "too_far" });
        return;
      }
      const occupied = Array.from(this.state.players.entries()).some(([sessionId, other]) =>
        sessionId !== client.sessionId && other.copperStation === stationId);
      if (occupied) {
        client.send("copper:claim-result", { requestId, accepted: false, reason: "occupied" });
        return;
      }
      player.copperStation = stationId as number;
      client.send("copper:claim-result", { requestId, accepted: true });
    });
    this.onMessage("copper:release", (client) => {
      const player = this.state.players.get(client.sessionId);
      if (player !== undefined) player.copperStation = -1;
      this.readySessions.delete(client.sessionId);
      const match = this.activeMatch;
      if (match === null) return;
      const index = match.players.findIndex((entry) => entry.sessionId === client.sessionId);
      if (index < 0) return;
      if (match.phase === "finished") {
        this.activeMatch = null;
        return;
      }
      // Leaving the station mid-match is a forfeit: the opponent wins.
      const opponent = match.players[1 - index]!;
      this.finishMatch(match, Date.now(), opponent.sessionId);
    });

    this.onMessage("copper:ready", (client, payload: unknown) => {
      const values = typeof payload === "object" && payload !== null ? payload as Record<string, unknown> : {};
      if (values.ready === false) {
        this.readySessions.delete(client.sessionId);
        this.broadcast("copper:ready-state", { sessionId: client.sessionId, ready: false });
        return;
      }
      this.markReady(client.sessionId);
      this.broadcast("copper:ready-state", { sessionId: client.sessionId, ready: true });
    });

    this.onMessage("copper:rematch", (client) => {
      // A finished match is cleared immediately, so a rematch is simply
      // re-entering the ready queue for a fresh match (new matchId).
      this.markReady(client.sessionId);
    });

    this.onMessage("copper:input", (client, payload: unknown) => {
      this.handleCookInput(client, payload);
    });

    this.onMessage("copper:sync", (client) => {
      this.sendSyncResult(client);
    });

    this.onMessage("gale:start", (client) => {
      this.startGaleEncounter(client);
    });

    this.onMessage("gale:cinematic-ready", (client, payload: unknown) => {
      const values = typeof payload === "object" && payload !== null ? payload as Record<string, unknown> : {};
      const encounterId = values.encounterId;
      const reason = values.reason;
      if (typeof encounterId !== "number" || !Number.isSafeInteger(encounterId)) return;
      const end: GaleCinematicEnd = reason === "skipped" ? "skipped"
        : reason === "audio_failed" ? "audio_failed" : "finished";
      this.markGaleReady(client.sessionId, encounterId, end);
    });

    this.onMessage("gale:sync", (client) => {
      this.sendGaleSyncResult(client);
    });
  }

  override onJoin(client: Client, options: unknown): void {
    const player = new MossvalePlayer();
    const activeCount = this.state.players.size;
    player.x += activeCount * 18;
    player.y += activeCount * 12;
    const values = typeof options === "object" && options !== null ? options as Record<string, unknown> : {};
    player.name = cleanPlayerName(values.name);
    if (values.appearanceId === "fern" || values.appearanceId === "clay" ||
      values.appearanceId === "river" || values.appearanceId === "heather" ||
      values.appearanceId === "black" || values.appearanceId === "forest_green" ||
      values.appearanceId === "burgundy" || values.appearanceId === "midnight_blue") {
      player.appearanceId = values.appearanceId;
    }
    this.registeredHomes.set(client.sessionId, registeredHomeSpawn(values.homeSpawn));
    if (isPvpWeaponId(values.weaponId)) player.weaponId = values.weaponId;
    if (values.equippedCapeId === "nature_cape" || values.equippedCapeId === "storm_cape" ||
      values.equippedCapeId === "holy_cape" || values.equippedCapeId === "fire_cape" ||
      values.equippedCapeId === "crimson_cowl" || values.equippedCapeId === "arcane_cape" ||
      values.equippedCapeId === "ice_cape" || values.equippedCapeId === "necro_cape" ||
      values.equippedCapeId === "sorcerer_cape" || values.equippedCapeId === "cleric_cape") {
      player.equippedCapeId = values.equippedCapeId;
    }
    if (typeof values.maxHp === "number" && Number.isInteger(values.maxHp)) {
      player.maxHp = Math.max(100, Math.min(130, values.maxHp));
      player.hp = typeof values.hp === "number" && Number.isInteger(values.hp)
        ? Math.max(1, Math.min(player.maxHp, values.hp))
        : player.maxHp;
    }
    this.state.players.set(client.sessionId, player);
    this.lastPoseAt.set(client.sessionId, Date.now());
    this.spawnRegionBase(player.region);
    this.syncMultiplayerPopulation();
    this.sendEnemySnapshot(player.region);
    this.sendGaleSyncResult(client);
    this.addGaleParticipantOnArrival(client);
  }

  override onLeave(client: Client): void {
    this.state.players.delete(client.sessionId);
    this.movementInputs.delete(client.sessionId);
    this.lastInputAt.delete(client.sessionId);
    this.lastPoseAt.delete(client.sessionId);
    this.registeredHomes.delete(client.sessionId);
    this.lastAttackAt.delete(client.sessionId);
    this.invulnerableUntil.delete(client.sessionId);
    this.knockbacks.delete(client.sessionId);
    this.respawnAt.delete(client.sessionId);
    this.readySessions.delete(client.sessionId);
    this.enemyAttackReadyAt.delete(client.sessionId);
    this.enemyHealAt.delete(client.sessionId);
    this.enemyShieldAt.delete(client.sessionId);
    this.syncMultiplayerPopulation();
    const match = this.activeMatch;
    if (match !== null && match.players.some((p) => p.sessionId === client.sessionId)) {
      this.abortMatch(match, "disconnect");
    }
    this.handleGaleParticipantLeave(client.sessionId);
  }

  private resolvePlayerAttack(client: Client, requestId: number, ability: boolean): void {
    const attacker = this.state.players.get(client.sessionId);
    if (attacker === undefined || attacker.dead || attacker.region !== "lowharbor" || !isPvpWeaponId(attacker.weaponId)) return;
    const weapon = PVP_WEAPON_RULES[attacker.weaponId];
    if (weapon === undefined) return;

    const facing = attacker.facing;
    if (facing !== "north" && facing !== "south" && facing !== "east" && facing !== "west") return;
    const now = Date.now();
    const cooldowns = this.lastAttackAt.get(client.sessionId) ?? { basic: -Infinity, ability: -Infinity, requestId: 0 };
    if (requestId <= cooldowns.requestId) return;
    cooldowns.requestId = requestId;
    const previous = ability ? cooldowns.ability : cooldowns.basic;
    const required = ability ? weapon.ability.cooldownMs : weapon.cooldownMs;
    if (now - previous < required) {
      this.lastAttackAt.set(client.sessionId, cooldowns);
      return;
    }
    if (ability) cooldowns.ability = now;
    else cooldowns.basic = now;
    this.lastAttackAt.set(client.sessionId, cooldowns);

    this.broadcast("pvp:attack", {
      attackerId: client.sessionId,
      weaponId: attacker.weaponId,
      facing,
      ability,
      x: attacker.x,
      y: attacker.y,
    });

    const profile = ability ? weapon.ability : weapon;
    for (const [targetId, target] of this.state.players.entries()) {
      if (targetId === client.sessionId || target.region !== "lowharbor" || target.dead ||
        now < (this.invulnerableUntil.get(targetId) ?? 0)) continue;
      if (!isInPvpAttack({ x: attacker.x, y: attacker.y, facing }, target, weapon, ability)) continue;
      const { shieldAbsorbed, hpDamage, remainingShield } = computeShieldedDamage(target.shield, profile.damage);
      target.shield = remainingShield;
      target.hp = Math.max(0, target.hp - hpDamage);
      const killed = target.hp <= 0;
      this.invulnerableUntil.set(targetId, now + PVP_INVULNERABILITY_MS);
      if (killed) {
        target.dead = true;
        target.moving = false;
        this.movementInputs.delete(targetId);
        this.knockbacks.delete(targetId);
        this.respawnAt.set(targetId, now + RESPAWN_DELAY_MS);
      } else {
        const velocity = knockbackVelocity(attacker, target, profile.knockback);
        this.knockbacks.set(targetId, { vx: velocity.x, vy: velocity.y, until: now + 180 });
      }
      this.broadcast("pvp:impact", {
        attackerId: client.sessionId,
        targetId,
        damage: profile.damage,
        shieldAbsorbed,
        hpDamage,
        shield: target.shield,
        hp: target.hp,
        ability,
        weaponId: attacker.weaponId,
        targetX: target.x,
        targetY: target.y,
        killed,
      });
    }
  }

  private simulate(deltaMs: number): void {
    const dt = Math.min(deltaMs, 100) / 1000;
    const now = Date.now();
    for (const [sessionId, player] of this.state.players.entries()) {
      if (player.dead) {
        const due = this.respawnAt.get(sessionId) ?? Infinity;
        if (now >= due) {
          const home = this.registeredHomes.get(sessionId) ?? HOME_FALLBACK;
          player.x = home.x;
          player.y = home.y;
          player.region = "mossvale";
          player.hp = player.maxHp;
          player.dead = false;
          player.moving = false;
          this.respawnAt.delete(sessionId);
          this.lastPoseAt.set(sessionId, now);
          this.invulnerableUntil.set(sessionId, now + 1_000);
          this.broadcast("pvp:respawn", { sessionId, x: home.x, y: home.y, hp: player.hp });
        }
        continue;
      }
      const bounds = boundsForRegion(player.region);
      const knockback = this.knockbacks.get(sessionId);
      if (knockback !== undefined) {
        if (now < knockback.until) {
          this.moveWithCollision(player, knockback.vx * dt, knockback.vy * dt, bounds);
          player.moving = true;
          continue;
        }
        this.knockbacks.delete(sessionId);
      }
      const input = this.movementInputs.get(sessionId);
      if (input === undefined) continue;
      if (now - (this.lastInputAt.get(sessionId) ?? 0) > INPUT_TIMEOUT_MS) {
        this.movementInputs.delete(sessionId);
        player.moving = false;
        continue;
      }
      // The client owns its position and reports it every frame; while a fresh
      // pose is on record, do not dead-reckon on top of it (that would double the
      // speed and fight the client's own collision). Only extrapolate when the
      // client has gone quiet.
      if (now - (this.lastPoseAt.get(sessionId) ?? 0) < POSE_FRESH_MS) continue;
      const length = Math.hypot(input.x, input.y);
      if (length === 0) continue;
      const speed = input.sprint ? SPRINT_SPEED : WALK_SPEED;
      this.moveWithCollision(
        player,
        (input.x / length) * speed * dt,
        (input.y / length) * speed * dt,
        bounds,
      );
    }
    this.updateEnemies(now, dt);
    this.tickMatch(now);
    this.tickGaleEncounter(now);
  }

  private addEnemy(id: string, kind: EnemyKind, region: string, x: number, y: number): void {
    if (this.enemies.has(id)) return;
    const stats = getEnemyStats(kind);
    if (stats === null) return; // unknown kind / invalid stats: never spawn a broken enemy
    this.enemies.set(id, {
      id, kind, region, x, y, homeX: x, homeY: y,
      hp: stats.maxHp, maxHp: stats.maxHp, alive: true,
      engaged: false, targetId: null, phase: 1,
      respawnAt: 0, nextAttackAt: 0,
      hitRadius: enemyBodyHalf(kind),
      pattern: 0, windupUntil: 0, attackAimAngle: 0,
      attackTargetX: x, attackTargetY: y, bossEnraged: false,
    });
  }

  private spawnRegionBase(region: string): void {
    if (region === "lowharbor") return; // story-gated; spawned via enemy:unlock
    if (this.enemyRegions.has(region)) return;
    const spawns = REGION_ENEMY_SPAWNS[region];
    if (!spawns || spawns.length === 0) return;
    this.enemyRegions.add(region);
    for (const spawn of spawns) this.addEnemy(spawn.id, spawn.kind, region, spawn.x, spawn.y);
  }

  private unlockEnemy(id: string): void {
    if (this.unlockedEnemies.has(id)) return;
    const spawn = LOWHARBOR_ENEMY_SPAWNS.find((candidate) => candidate.id === id);
    if (spawn === undefined) return;
    this.unlockedEnemies.add(id);
    this.enemyRegions.add("lowharbor");
    this.addEnemy(spawn.id, spawn.kind, "lowharbor", spawn.x, spawn.y);
    if (this.multiplayerPopulation && !isBossKind(spawn.kind)) {
      const pos = duplicateSpawnPosition("lowharbor", spawn.x, spawn.y, enemyBodyHalf(spawn.kind));
      if (pos !== null) this.addEnemy(`${spawn.id}-mp`, spawn.kind, "lowharbor", pos.x, pos.y);
    }
    this.sendEnemySnapshot("lowharbor");
  }

  // Adds/removes the multiplayer-only duplicate population (ordinary enemies
  // only) so the count roughly doubles with 2+ players and solo is unchanged.
  private syncMultiplayerPopulation(): void {
    const wantMultiplayer = this.state.players.size >= 2;
    if (wantMultiplayer === this.multiplayerPopulation) return;
    this.multiplayerPopulation = wantMultiplayer;
    for (const region of this.enemyRegions) {
      const spawns = REGION_ENEMY_SPAWNS[region];
      if (!spawns) continue;
      for (const spawn of spawns) {
        if (isBossKind(spawn.kind)) continue;
        if (region === "lowharbor" && !this.unlockedEnemies.has(spawn.id)) continue;
        const id = `${spawn.id}-mp`;
        if (wantMultiplayer) {
          if (this.state.players.size >= 2) {
            const pos = duplicateSpawnPosition(region, spawn.x, spawn.y, enemyBodyHalf(spawn.kind));
            if (pos !== null) this.addEnemy(id, spawn.kind, region, pos.x, pos.y);
          }
        } else {
          this.enemies.delete(id);
        }
      }
    }
  }

  private updateEnemies(now: number, dt: number): void {
    // Ensure each occupied region has enemies, then reconcile population.
    for (const player of this.state.players.values()) this.spawnRegionBase(player.region);
    this.syncMultiplayerPopulation();

    const playersByRegion = new Map<string, { id: string; x: number; y: number }[]>();
    const occupiedRegions = new Set<string>();
    for (const [id, player] of this.state.players.entries()) {
      occupiedRegions.add(player.region);
      if (player.dead) continue;
      const list = playersByRegion.get(player.region) ?? [];
      list.push({ id, x: player.x, y: player.y });
      playersByRegion.set(player.region, list);
    }

    for (const enemy of this.enemies.values()) {
      if (!enemy.alive) {
        // Gale finale hostiles are a fixed encounter population: never respawn
        // them mid-battle, or the beach would refill with supports over time.
        if (GALE_ENCOUNTER_IDS.has(enemy.id)) {
          enemy.respawnAt = 0;
          continue;
        }
        if (enemy.respawnAt > 0 && now >= enemy.respawnAt) {
          enemy.alive = true;
          enemy.hp = enemy.maxHp;
          enemy.x = enemy.homeX;
          enemy.y = enemy.homeY;
          enemy.engaged = false;
          enemy.targetId = null;
          enemy.phase = 1;
          enemy.respawnAt = 0;
          enemy.nextAttackAt = now + 400;
        }
        continue;
      }
      // No players to interact with in this region: skip the expensive targeting
      // and movement work. Respawns above still tick, so timers are preserved.
      if ((playersByRegion.get(enemy.region) ?? []).length === 0) continue;
      const stats = getEnemyStats(enemy.kind);
      if (stats === null) continue;
      let target: { id: string; x: number; y: number } | null = null;
      let best = Infinity;
      for (const candidate of playersByRegion.get(enemy.region) ?? []) {
        const d = Math.hypot(candidate.x - enemy.x, candidate.y - enemy.y);
        if (d < best) { best = d; target = candidate; }
      }
      const distHome = Math.hypot(enemy.x - enemy.homeX, enemy.y - enemy.homeY);
      const engaged = target !== null && best <= stats.aggroRadius && distHome <= stats.leashRadius;
      enemy.engaged = engaged;
      enemy.targetId = engaged && target !== null ? target.id : null;

      // The Gale Keeper finale boss runs its own authoritative pattern engine.
      if (enemy.id === GALE_BOSS_ID && this.gale !== null && this.gale.phase === "battle") {
        this.updateGaleBoss(enemy, target, best, now, dt, stats);
        continue;
      }

      const bounds = boundsForRegion(enemy.region);
      const obstacles = REGION_COLLISION[regionOf(enemy.region)];
      if (engaged && target !== null) {
        if (best <= stats.attackRadius) {
          if (now >= enemy.nextAttackAt) {
            enemy.nextAttackAt = now + stats.attackCooldownMs;
            this.enemyHitPlayer(enemy, target.id, stats.damage, now);
          }
        } else {
          const angle = Math.atan2(target.y - enemy.y, target.x - enemy.x);
          const step = stats.speed * dt;
          const moved = resolveMovement(
            enemy.x, enemy.y,
            Math.cos(angle) * step, Math.sin(angle) * step,
            bounds, obstacles,
          );
          enemy.x = moved.x;
          enemy.y = moved.y;
        }
      } else if (distHome > 6) {
        const angle = Math.atan2(enemy.homeY - enemy.y, enemy.homeX - enemy.x);
        const step = stats.speed * 0.5 * dt;
        const moved = resolveMovement(
          enemy.x, enemy.y,
          Math.cos(angle) * step, Math.sin(angle) * step,
          bounds, obstacles,
        );
        enemy.x = moved.x;
        enemy.y = moved.y;
      }
    }

    if (now - this.lastEnemySnapshotAt >= ENEMY_SNAPSHOT_INTERVAL_MS) {
      this.lastEnemySnapshotAt = now;
      // Only snapshot regions a connected player is actually in; the entering
      // player is sent a full snapshot directly by the region:travel handler.
      for (const region of this.enemyRegions) {
        if (!occupiedRegions.has(region)) continue;
        this.sendEnemySnapshot(region);
      }
    }
  }

  private enemyHitPlayer(enemy: EnemyRuntime, targetId: string, damage: number, now: number): void {
    const player = this.state.players.get(targetId);
    if (player === undefined || player.dead || player.region !== enemy.region) return;
    if ((this.invulnerableUntil.get(targetId) ?? 0) > now) return;
    const { shieldAbsorbed, hpDamage, remainingShield } = computeShieldedDamage(player.shield, damage);
    player.shield = remainingShield;
    player.hp = Math.max(0, player.hp - hpDamage);
    this.broadcast("enemy:attack", {
      id: enemy.id, targetId, damage, shieldAbsorbed, hpDamage,
      shield: player.shield, hp: player.hp, x: enemy.x, y: enemy.y,
    });
    if (player.hp <= 0) {
      player.dead = true;
      player.moving = false;
      this.movementInputs.delete(targetId);
      this.knockbacks.delete(targetId);
      this.respawnAt.set(targetId, now + RESPAWN_DELAY_MS);
    }
  }

  // Authoritative Echo Warden pattern engine for the Gale Keeper finale. Mirrors
  // the client's recognizable three patterns (+ an enraged dash) with server
  // timing, targeting, geometry and damage; clients render from the broadcast
  // pattern index and enemy:attack events.
  private updateGaleBoss(
    enemy: EnemyRuntime,
    target: { id: string; x: number; y: number } | null,
    dist: number,
    now: number,
    dt: number,
    stats: (typeof ENEMY_STATS)[EnemyKind],
  ): void {
    if (!enemy.bossEnraged && enemy.hp > 0 && enemy.hp <= enemy.maxHp * 0.4) {
      enemy.bossEnraged = true;
      enemy.phase = 2;
    }
    const patternCount = enemy.bossEnraged ? 4 : 3;

    if (enemy.windupUntil > 0) {
      enemy.engaged = true;
      if (now >= enemy.windupUntil) {
        enemy.windupUntil = 0;
        enemy.nextAttackAt = now + stats.attackCooldownMs * (enemy.bossEnraged ? 0.78 : 1);
        this.executeGaleBossPattern(enemy, now);
      }
      return;
    }

    if (target === null || dist > stats.aggroRadius) {
      enemy.engaged = false;
      enemy.targetId = null;
      return;
    }

    enemy.engaged = true;
    enemy.targetId = target.id;

    if (dist <= stats.attackRadius) {
      if (now >= enemy.nextAttackAt) {
        enemy.pattern = (enemy.pattern + 1) % patternCount;
        let windup = enemy.bossEnraged ? 560 : 700;
        if (enemy.pattern === 3) windup += 250;
        enemy.windupUntil = now + windup;
        enemy.attackAimAngle = Math.atan2(target.y - enemy.y, target.x - enemy.x);
        enemy.attackTargetX = target.x;
        enemy.attackTargetY = target.y;
      }
      return;
    }

    const angle = Math.atan2(target.y - enemy.y, target.x - enemy.x);
    const step = stats.speed * (enemy.bossEnraged ? 1.24 : 1) * dt;
    const bounds = boundsForRegion(enemy.region);
    const obstacles = REGION_COLLISION[regionOf(enemy.region)];
    const moved = resolveMovement(enemy.x, enemy.y, Math.cos(angle) * step, Math.sin(angle) * step, bounds, obstacles);
    enemy.x = moved.x;
    enemy.y = moved.y;
  }

  private executeGaleBossPattern(enemy: EnemyRuntime, now: number): void {
    const stats = getEnemyStats(enemy.kind);
    if (stats === null) return;
    const base = stats.damage;
    const pattern = enemy.pattern;
    const aim = enemy.attackAimAngle;
    const tx = enemy.attackTargetX;
    const ty = enemy.attackTargetY;
    const endX = enemy.x + Math.cos(aim) * 310;
    const endY = enemy.y + Math.sin(aim) * 310;

    for (const [id, player] of this.state.players.entries()) {
      if (player.dead || player.region !== enemy.region) continue;
      if ((this.invulnerableUntil.get(id) ?? 0) > now) continue;
      let hit = false;
      let damage = base;
      if (pattern === 0) {
        // Resonance lane: locked point-to-segment check.
        hit = this.galePointNearSegment(player.x, player.y, enemy.x, enemy.y, endX, endY, 28);
      } else if (pattern === 1) {
        // Staggered landing marks around the locked target point.
        const offsets = enemy.bossEnraged ? [-58, 0, 58] : [-42, 42];
        const nx = Math.cos(aim + Math.PI / 2);
        const ny = Math.sin(aim + Math.PI / 2);
        for (const offset of offsets) {
          const mx = tx + nx * offset;
          const my = ty + ny * offset;
          if (Math.hypot(player.x - mx, player.y - my) <= 34) { hit = true; break; }
        }
        damage = Math.round(base * 0.72);
      } else if (pattern === 2) {
        // Outward pulse annulus around the boss.
        const d = Math.hypot(player.x - enemy.x, player.y - enemy.y);
        hit = d <= 131 && d >= 96;
        damage = Math.round(base * 0.82);
      } else {
        // Enraged repositioning dash.
        enemy.x = enemy.x + Math.cos(aim) * 60;
        enemy.y = enemy.y + Math.sin(aim) * 60;
        hit = Math.hypot(player.x - enemy.x, player.y - enemy.y) <= 86;
        damage = Math.round(base * 0.9);
      }
      if (hit) this.enemyHitPlayer(enemy, id, damage, now);
    }
    this.sendEnemySnapshot(enemy.region);
  }

  private galePointNearSegment(
    px: number, py: number,
    ax: number, ay: number, bx: number, by: number, radius: number,
  ): boolean {
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy;
    const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
    const nx = ax + t * dx;
    const ny = ay + t * dy;
    return Math.hypot(px - nx, py - ny) <= radius;
  }

  private enemyState(enemy: EnemyRuntime): EnemyStateMessage {
    return {
      id: enemy.id, kind: enemy.kind, region: enemy.region,
      x: Math.round(enemy.x), y: Math.round(enemy.y),
      hp: enemy.hp, maxHp: enemy.maxHp, alive: enemy.alive,
      engaged: enemy.engaged, targetId: enemy.targetId, phase: enemy.phase,
      pattern: enemy.pattern,
      respawnInMs: enemy.alive ? 0 : Math.max(0, enemy.respawnAt - Date.now()),
    };
  }

  private sendEnemySnapshot(region: string): void {
    const enemies: EnemyStateMessage[] = [];
    for (const enemy of this.enemies.values()) {
      if (enemy.region === region) enemies.push(this.enemyState(enemy));
    }
    for (const [sessionId, player] of this.state.players.entries()) {
      if (player.region !== region) continue;
      const client = this.clients.get(sessionId);
      if (client !== undefined) client.send("enemy:snapshot", { region, enemies });
    }
  }

  // Axis-separated AABB resolution against the player's authoritative feet
  // position. Delegates to the shared pure resolver so server and client move
  // bodies through identical geometry.
  private moveWithCollision(
    player: InstanceType<typeof MossvalePlayer>,
    dx: number,
    dy: number,
    bounds: { readonly width: number; readonly height: number },
  ): void {
    const resolved = resolveMovement(
      player.x,
      player.y,
      dx,
      dy,
      bounds,
      REGION_COLLISION[regionOf(player.region)],
    );
    player.x = resolved.x;
    player.y = resolved.y;
  }

  // --- Online competitive Copper Ladle coordinator -------------------------

  private markReady(sessionId: string): void {
    if (this.activeMatch !== null) return;
    const player = this.state.players.get(sessionId);
    if (player === undefined || player.dead || player.region !== "mossvale" || player.copperStation < 0) return;
    this.readySessions.add(sessionId);
    this.tryStartMatch();
  }

  private tryStartMatch(): void {
    if (this.activeMatch !== null || this.readySessions.size < 2) return;
    const candidates: ReadyCandidate[] = [];
    for (const id of this.readySessions) {
      const player = this.state.players.get(id);
      if (player === undefined || player.dead || player.region !== "mossvale" || player.copperStation < 0) {
        this.readySessions.delete(id);
        continue;
      }
      candidates.push({ id, player });
    }
    let first: ReadyCandidate | null = null;
    let second: ReadyCandidate | null = null;
    for (let i = 0; i < candidates.length && first === null; i += 1) {
      for (let j = i + 1; j < candidates.length; j += 1) {
        if (candidates[i]!.player.copperStation !== candidates[j]!.player.copperStation) {
          first = candidates[i]!;
          second = candidates[j]!;
          break;
        }
      }
    }
    if (first === null || second === null) return;
    this.readySessions.delete(first.id);
    this.readySessions.delete(second.id);
    this.createMatch(first, second);
  }

  private createMatch(first: ReadyCandidate, second: ReadyCandidate): void {
    const now = Date.now();
    const matchId = ++this.matchSeq;
    const build = (candidate: ReadyCandidate, index: number): MatchPlayerState => {
      const seed = (Math.imul(matchId, 2246822519) + Math.imul(index + 1, 3266489917) + (candidate.player.x | 0)) >>> 0;
      const order = createMatchOrder(seed, COPPER_MATCH_ROUND_MS);
      return {
        sessionId: candidate.id,
        stationId: candidate.player.copperStation,
        name: candidate.player.name,
        seed: order.seed,
        dish: order.dish,
        progress: createCookProgress(order.expected),
        orderMs: order.orderMs,
        orderIndex: 0,
        score: 0,
        served: 0,
        correctInputs: 0,
        incorrectInputs: 0,
        bestRoundCombo: 0,
        lastInputSeq: 0,
        lastEventSeq: 0,
        lastProgressEventSeq: 0,
        lastSentIndex: -1,
        lastSentScore: -1,
        lastSentCombo: -1,
        lastSentMistakes: -1,
        lastSentServed: -1,
      };
    };
    const match: ActiveMatch = {
      matchId,
      phase: "countdown",
      players: [build(first, 0), build(second, 1)],
      startAt: now + COPPER_MATCH_COUNTDOWN_MS,
      endsAt: now + COPPER_MATCH_COUNTDOWN_MS + COPPER_MATCH_ROUND_MS,
      lastTickAt: now,
    };
    this.activeMatch = match;
    this.sendToMatchPlayers(match, "copper:match", this.matchStateMessage(match, now));
    for (const p of match.players) {
      // Each player gets their own authoritative first order + progress...
      this.sendOrder(match, p, now);
      this.sendProgress(match, p, "order", now);
      // ...and the opponent gets the matching view of it.
      this.sendOpponent(match, p, "order");
    }
  }

  private matchStateMessage(match: ActiveMatch, serverTime: number): {
    matchId: number;
    phase: CopperMatchPhase;
    players: CopperMatchPlayerInfo[];
    startAt: number;
    endsAt: number;
    serverTime: number;
  } {
    return {
      matchId: match.matchId,
      phase: match.phase,
      players: match.players.map((p) => ({ sessionId: p.sessionId, stationId: p.stationId, name: p.name })),
      startAt: match.startAt,
      endsAt: match.endsAt,
      serverTime,
    };
  }

  private sendToMatchPlayers(match: ActiveMatch, type: string, message: unknown): void {
    for (const p of match.players) {
      const client = this.clients.get(p.sessionId);
      if (client !== undefined) client.send(type, message);
    }
  }

  private sendOpponent(match: ActiveMatch, actor: MatchPlayerState, ev: CopperProgressEvent): void {
    const opponent = match.players[0] === actor ? match.players[1]! : match.players[0]!;
    const client = this.clients.get(opponent.sessionId);
    actor.lastEventSeq += 1;
    const changed = actor.progress.index !== actor.lastSentIndex ||
      actor.score !== actor.lastSentScore ||
      actor.progress.combo !== actor.lastSentCombo ||
      actor.progress.mistakes !== actor.lastSentMistakes ||
      actor.served !== actor.lastSentServed;
    // Always deliver discrete events; skip only redundant unchanged snapshots.
    if (!changed && ev !== "order" && ev !== "serve" && ev !== "recover") return;
    actor.lastSentIndex = actor.progress.index;
    actor.lastSentScore = actor.score;
    actor.lastSentCombo = actor.progress.combo;
    actor.lastSentMistakes = actor.progress.mistakes;
    actor.lastSentServed = actor.served;
    if (client === undefined) return;
    const orderChanged = ev === "order";
    client.send("copper:opponent", {
      matchId: match.matchId,
      sessionId: actor.sessionId,
      orderIndex: actor.orderIndex,
      // Sequence/dish only ride along on order changes to stay compact.
      ...(orderChanged ? { dishId: actor.dish.id, sequence: actor.progress.expected } : {}),
      score: actor.score,
      combo: actor.progress.combo,
      index: actor.progress.index,
      expectedLen: actor.progress.expected.length,
      mistakes: actor.progress.mistakes,
      served: actor.served,
      ev,
      evSeq: actor.lastEventSeq,
    });
  }

  // Authoritative order to the acting player (match start + every new order).
  private sendOrder(match: ActiveMatch, actor: MatchPlayerState, serverTime: number): void {
    const client = this.clients.get(actor.sessionId);
    if (client === undefined) return;
    client.send("copper:order", {
      matchId: match.matchId,
      orderIndex: actor.orderIndex,
      dishId: actor.dish.id,
      sequence: actor.progress.expected,
      expectedLen: actor.progress.expected.length,
      orderEndsAt: serverTime + Math.max(0, actor.orderMs),
      serverTime,
    });
  }

  // Authoritative progress acknowledgement to the acting player.
  private sendProgress(match: ActiveMatch, actor: MatchPlayerState, ev: CopperProgressEvent, serverTime: number): void {
    actor.lastProgressEventSeq += 1;
    const client = this.clients.get(actor.sessionId);
    if (client === undefined) return;
    client.send("copper:progress", {
      matchId: match.matchId,
      score: actor.score,
      combo: actor.progress.combo,
      bestCombo: actor.bestRoundCombo,
      index: actor.progress.index,
      mistakes: actor.progress.mistakes,
      served: actor.served,
      recoveryRemainingMs: Math.max(0, actor.progress.recoveryUntilMs - serverTime),
      ev,
      evSeq: actor.lastProgressEventSeq,
      serverTime,
    });
  }

  // Recover a client's current match/order/progress/opponent view on demand.
  private sendSyncResult(client: Client): void {
    const match = this.activeMatch;
    const self = match?.players.find((p) => p.sessionId === client.sessionId) ?? undefined;
    if (match === null || self === undefined) {
      client.send("copper:sync-result", { active: false });
      return;
    }
    const opponent = match.players[0] === self ? match.players[1]! : match.players[0]!;
    const now = Date.now();
    client.send("copper:sync-result", {
      active: true,
      match: this.matchStateMessage(match, now),
      order: {
        matchId: match.matchId,
        orderIndex: self.orderIndex,
        dishId: self.dish.id,
        sequence: self.progress.expected,
        expectedLen: self.progress.expected.length,
        orderEndsAt: now + Math.max(0, self.orderMs),
        serverTime: now,
      },
      progress: {
        matchId: match.matchId,
        score: self.score,
        combo: self.progress.combo,
        bestCombo: self.bestRoundCombo,
        index: self.progress.index,
        mistakes: self.progress.mistakes,
        served: self.served,
        recoveryRemainingMs: Math.max(0, self.progress.recoveryUntilMs - now),
        ev: "order" as CopperProgressEvent,
        evSeq: self.lastProgressEventSeq,
        serverTime: now,
      },
      opponent: {
        matchId: match.matchId,
        sessionId: opponent.sessionId,
        orderIndex: opponent.orderIndex,
        dishId: opponent.dish.id,
        sequence: opponent.progress.expected,
        score: opponent.score,
        combo: opponent.progress.combo,
        index: opponent.progress.index,
        expectedLen: opponent.progress.expected.length,
        mistakes: opponent.progress.mistakes,
        served: opponent.served,
        ev: "order" as CopperProgressEvent,
        evSeq: opponent.lastEventSeq,
      },
    });
  }

  private handleCookInput(client: Client, payload: unknown): void {
    if (typeof payload !== "object" || payload === null) return;
    const values = payload as Record<string, unknown>;
    const matchId = values.matchId;
    const seq = values.seq;
    const key = values.key;
    if (typeof matchId !== "number" || !Number.isSafeInteger(matchId) ||
      typeof seq !== "number" || !Number.isSafeInteger(seq) || seq < 0 ||
      !isCopperCookInput(key)) return;
    const match = this.activeMatch;
    // Reject stale messages from any previous round.
    if (match === null || match.matchId !== matchId || match.phase !== "playing") return;
    const actor = match.players.find((p) => p.sessionId === client.sessionId);
    if (actor === undefined) return;
    // Reject duplicate / out-of-order inputs for this player.
    if (seq <= actor.lastInputSeq) return;
    actor.lastInputSeq = seq;
    const now = Date.now();

    if (key === "SERVE") {
      if (actor.progress.index >= actor.progress.expected.length) {
        const orderScore = scoreCookOrder(actor.dish, actor.progress, Math.max(0, actor.orderMs) / 1000);
        actor.score += orderScore;
        actor.served += 1;
        this.sendOpponent(match, actor, "serve");
        this.nextOrder(match, actor, now);
      }
      return;
    }

    const result = submitCookKey(actor.progress, key, now);
    if (!result.accepted) return;
    actor.progress = result.progress;
    if (result.correct) {
      actor.correctInputs += 1;
      actor.bestRoundCombo = Math.max(actor.bestRoundCombo, actor.progress.combo);
      this.sendProgress(match, actor, "correct", now);
      this.sendOpponent(match, actor, "correct");
    } else {
      actor.incorrectInputs += 1;
      const ev: CopperProgressEvent = result.recoveryStarted ? "recover" : "mistake";
      this.sendProgress(match, actor, ev, now);
      this.sendOpponent(match, actor, ev);
    }
  }

  private nextOrder(match: ActiveMatch, actor: MatchPlayerState, now: number): void {
    const roundMs = Math.max(0, match.endsAt - now);
    const order = createMatchOrder(actor.seed, roundMs);
    actor.seed = order.seed;
    actor.dish = order.dish;
    actor.orderMs = order.orderMs;
    actor.orderIndex += 1;
    actor.progress = createCookProgress(order.expected);
    this.sendOrder(match, actor, now);
    this.sendProgress(match, actor, "order", now);
    this.sendOpponent(match, actor, "order");
  }

  private finishMatch(match: ActiveMatch, now: number, forcedWinnerId?: string): void {
    if (match.phase === "finished") return;
    match.phase = "finished";
    const results: CopperMatchResultPlayer[] = match.players.map((p) => ({
      sessionId: p.sessionId,
      score: p.score,
      served: p.served,
      bestCombo: p.bestRoundCombo,
      accuracy: Math.round(100 * p.correctInputs / Math.max(1, p.correctInputs + p.incorrectInputs)),
    }));
    let winnerId: string | null;
    if (forcedWinnerId !== undefined) winnerId = forcedWinnerId;
    else if (results[0]!.score !== results[1]!.score) {
      winnerId = results[0]!.score > results[1]!.score ? results[0]!.sessionId : results[1]!.sessionId;
    } else winnerId = null;
    this.sendToMatchPlayers(match, "copper:results", { matchId: match.matchId, players: results, winnerId });
    // Clear immediately so a rematch simply re-enters the ready queue and other
    // players are never blocked by a lingering finished match.
    if (this.activeMatch === match) this.activeMatch = null;
    void now;
  }

  private abortMatch(match: ActiveMatch, reason: CopperMatchAbortReason): void {
    if (this.activeMatch !== match) return;
    // Free both participants' stations so neither is stuck "occupying" a bay.
    for (const p of match.players) {
      const player = this.state.players.get(p.sessionId);
      if (player !== undefined) player.copperStation = -1;
    }
    this.sendToMatchPlayers(match, "copper:aborted", { matchId: match.matchId, reason });
    this.activeMatch = null;
  }

  private tickMatch(now: number): void {
    const match = this.activeMatch;
    if (match === null || match.phase === "finished") return;
    if (match.phase === "countdown") {
      if (now < match.startAt) return;
      match.phase = "playing";
      match.lastTickAt = now;
      this.sendToMatchPlayers(match, "copper:match", this.matchStateMessage(match, now));
      return;
    }
    const dt = Math.max(0, now - match.lastTickAt);
    match.lastTickAt = now;
    if (dt > 0) {
      for (const p of match.players) p.orderMs = Math.max(0, p.orderMs - dt);
    }
    for (const p of match.players) {
      if (p.orderMs === 0) this.nextOrder(match, p, now);
    }
    if (now >= match.endsAt) this.finishMatch(match, now);
  }

  // --- Replayable Gale Keeper finale coordinator -----------------------------

  private galeStateMessage(gale: GaleRuntime, serverTime: number): GaleEncounterStateMessage {
    return {
      encounterId: gale.encounterId,
      phase: gale.phase,
      participants: Array.from(gale.participants.entries()).map(([sessionId, p]) => ({ sessionId, ready: p.ready })),
      serverTime,
      phaseEndsAt: gale.phaseEndsAt,
    };
  }

  private broadcastGaleState(): void {
    const gale = this.gale;
    if (gale === null) return;
    const now = Date.now();
    const message = this.galeStateMessage(gale, now);
    for (const sessionId of gale.participants.keys()) {
      const client = this.clients.get(sessionId);
      if (client !== undefined) client.send("gale:state", message);
    }
  }

  private sendGaleSyncResult(client: Client): void {
    const gale = this.gale;
    const player = this.state.players.get(client.sessionId);
    if (gale === null || player === undefined || player.region !== "lowharbor" || !gale.participants.has(client.sessionId)) {
      client.send("gale:sync-result", { active: false });
      return;
    }
    client.send("gale:sync-result", { active: true, state: this.galeStateMessage(gale, Date.now()) });
  }

  private startGaleEncounter(client: Client): void {
    if (this.gale !== null) return;
    const player = this.state.players.get(client.sessionId);
    if (player === undefined || player.dead || player.region !== "lowharbor") return;
    if (Math.hypot(player.x - STORMSPIRE_PORTAL.x, player.y - STORMSPIRE_PORTAL.y) > STORMSPIRE_PORTAL_RANGE) return;
    const participants = new Map<string, { ready: boolean }>();
    for (const [id, other] of this.state.players.entries()) {
      if (other.dead || other.region !== "lowharbor") continue;
      participants.set(id, { ready: false });
    }
    if (participants.size === 0) return;
    const now = Date.now();
    this.gale = {
      encounterId: ++this.galeSeq,
      phase: "cinematic",
      participants,
      startAt: now,
      phaseEndsAt: null,
    };
    const message = this.galeStateMessage(this.gale, now);
    for (const sessionId of participants.keys()) {
      const c = this.clients.get(sessionId);
      if (c === undefined) continue;
      c.send("gale:state", message);
      c.send("gale:cinematic-begin", { encounterId: this.gale.encounterId, serverTime: now });
    }
  }

  private markGaleReady(sessionId: string, encounterId: number, _reason: GaleCinematicEnd): void {
    const gale = this.gale;
    if (gale === null || gale.phase !== "cinematic" || gale.encounterId !== encounterId) return;
    const participant = gale.participants.get(sessionId);
    if (participant === undefined || participant.ready) return;
    participant.ready = true;
    this.broadcastGaleState();
    this.tryBeginGaleBattle();
  }

  private tryBeginGaleBattle(): void {
    const gale = this.gale;
    if (gale === null || gale.phase !== "cinematic") return;
    for (const participant of gale.participants.values()) {
      if (!participant.ready) return;
    }
    const now = Date.now();
    gale.phase = "battle";
    gale.startAt = now;
    gale.phaseEndsAt = null;
    this.spawnGaleEncounter();
    const message = this.galeStateMessage(gale, now);
    for (const sessionId of gale.participants.keys()) {
      const c = this.clients.get(sessionId);
      if (c === undefined) continue;
      c.send("gale:battle-begin", { encounterId: gale.encounterId, startAt: now, serverTime: now });
      c.send("gale:state", message);
    }
  }

  private spawnGaleEncounter(): void {
    for (const spawn of GALE_ENCOUNTER_SPAWNS) {
      this.addEnemy(spawn.id, spawn.kind, "lowharbor", spawn.x, spawn.y);
    }
    this.sendEnemySnapshot("lowharbor");
  }

  private despawnGaleEncounter(): void {
    for (const id of GALE_ENCOUNTER_IDS) this.enemies.delete(id);
    this.sendEnemySnapshot("lowharbor");
  }

  private enterGaleVictory(now: number): void {
    const gale = this.gale;
    if (gale === null || gale.phase !== "battle") return;
    gale.phase = "victory";
    gale.phaseEndsAt = now + GALE_ENCOUNTER_VICTORY_RESET_MS;
    // The boss is already dead; clear the surviving supports at once so they
    // cannot keep attacking players during the victory window and cause a
    // death/respawn loop. The boss corpse lingers until the reset tick.
    for (const spawn of GALE_ENCOUNTER_SPAWNS) {
      if (spawn.id === GALE_BOSS_ID) continue;
      this.enemies.delete(spawn.id);
    }
    this.sendEnemySnapshot("lowharbor");
    const message = this.galeStateMessage(gale, now);
    for (const sessionId of gale.participants.keys()) {
      const c = this.clients.get(sessionId);
      if (c === undefined) continue;
      // Replays grant no coins; the original one-time story reward is separate.
      c.send("gale:victory", { encounterId: gale.encounterId, rewardCoins: 0 });
      c.send("gale:state", message);
    }
  }

  private abortGaleEncounter(reason: GaleEncounterAbortReason): void {
    const gale = this.gale;
    if (gale === null) return;
    this.despawnGaleEncounter();
    const message = { encounterId: gale.encounterId, reason };
    for (const sessionId of gale.participants.keys()) {
      const c = this.clients.get(sessionId);
      if (c !== undefined) c.send("gale:aborted", message);
    }
    this.gale = null;
  }

  private handleGaleParticipantLeave(sessionId: string): void {
    const gale = this.gale;
    if (gale === null || !gale.participants.has(sessionId)) return;
    gale.participants.delete(sessionId);
    if (gale.participants.size === 0) {
      this.abortGaleEncounter("all_left");
      return;
    }
    if (gale.phase === "cinematic") {
      this.broadcastGaleState();
      this.tryBeginGaleBattle();
    }
  }

  private addGaleParticipantOnArrival(client: Client): void {
    const gale = this.gale;
    if (gale === null || gale.phase !== "cinematic") return;
    const player = this.state.players.get(client.sessionId);
    if (player === undefined || player.region !== "lowharbor" || player.dead) return;
    if (gale.participants.has(client.sessionId)) return;
    gale.participants.set(client.sessionId, { ready: false });
    const now = Date.now();
    const message = this.galeStateMessage(gale, now);
    for (const sessionId of gale.participants.keys()) {
      const c = this.clients.get(sessionId);
      if (c !== undefined) c.send("gale:state", message);
    }
    client.send("gale:cinematic-begin", { encounterId: gale.encounterId, serverTime: now });
  }

  private tickGaleEncounter(now: number): void {
    const gale = this.gale;
    if (gale === null) return;
    if (gale.phase !== "victory") return;
    if (gale.phaseEndsAt === null || now < gale.phaseEndsAt) return;
    gale.phase = "resetting";
    this.despawnGaleEncounter();
    const message = { encounterId: gale.encounterId, reason: "reset" as GaleEncounterAbortReason };
    for (const sessionId of gale.participants.keys()) {
      const c = this.clients.get(sessionId);
      if (c !== undefined) c.send("gale:aborted", message);
    }
    this.gale = null;
  }
}

