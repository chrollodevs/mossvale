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

const MOSSVALE_BOUNDS = { width: 2880, height: 2080 };
const LOWHARBOR_BOUNDS = { width: 1600, height: 1200 };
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
const COPPER_LADLE_STATIONS = [
  { id: 0, x: 1360, y: 382 }, { id: 1, x: 1600, y: 382 },
  { id: 2, x: 1360, y: 507 }, { id: 3, x: 1600, y: 507 },
] as const;
const COPPER_LADLE_CLAIM_RANGE = 88;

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
};

function regionOf(value: string): Region {
  return value === "lowharbor" ? "lowharbor" : "mossvale";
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
      const bounds = player.region === "lowharbor" ? LOWHARBOR_BOUNDS : MOSSVALE_BOUNDS;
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
        (destination !== "mossvale" && destination !== "lowharbor")) {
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
      }
      if (accepted) {
        if (destination === "lowharbor") {
          const currentHp = values.currentHp;
          if (typeof currentHp === "number" && Number.isInteger(currentHp) && currentHp >= 0 && currentHp <= player.maxHp) {
            player.hp = Math.min(player.hp, currentHp);
          }
        }
        player.moving = false;
        this.movementInputs.delete(client.sessionId);
        this.lastInputAt.delete(client.sessionId);
        this.lastPoseAt.set(client.sessionId, Date.now());
        this.knockbacks.delete(client.sessionId);
      }
      client.send("region:travel-result", { requestId, accepted, region: player.region, x: player.x, y: player.y });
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
  }

  override onJoin(client: Client, options: unknown): void {
    const player = new MossvalePlayer();
    const activeCount = this.state.players.size;
    player.x += activeCount * 18;
    player.y += activeCount * 12;
    const values = typeof options === "object" && options !== null ? options as Record<string, unknown> : {};
    player.name = cleanPlayerName(values.name);
    if (values.appearanceId === "fern" || values.appearanceId === "clay" ||
      values.appearanceId === "river" || values.appearanceId === "heather") {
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
    const match = this.activeMatch;
    if (match !== null && match.players.some((p) => p.sessionId === client.sessionId)) {
      this.abortMatch(match, "disconnect");
    }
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
      target.hp = Math.max(0, target.hp - profile.damage);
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
      const bounds = player.region === "lowharbor" ? LOWHARBOR_BOUNDS : MOSSVALE_BOUNDS;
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
    this.tickMatch(now);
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
}
