import { Client, Room } from "@colyseus/core";
import { schema, t } from "@colyseus/schema";
import type { PlayerFacing } from "../../../shared/src/multiplayer.js";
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

// Authoritative collision geometry, computed once from the shared module.
const REGION_COLLISION: Readonly<Record<Region, readonly AABB[]>> = {
  mossvale: getRegionObstacles("mossvale"),
  lowharbor: getRegionObstacles("lowharbor"),
};

function regionOf(value: string): Region {
  return value === "lowharbor" ? "lowharbor" : "mossvale";
}

type Region = "mossvale" | "lowharbor";
interface PlayerInputMessage { x: number; y: number; sprint: boolean; facing: PlayerFacing }
interface KnockbackState { readonly vx: number; readonly vy: number; readonly until: number }

function isPlayerInputMessage(value: unknown): value is PlayerInputMessage {
  if (typeof value !== "object" || value === null) return false;
  const input = value as Record<string, unknown>;
  return typeof input.x === "number" && Number.isFinite(input.x) && Math.abs(input.x) <= 1 &&
    typeof input.y === "number" && Number.isFinite(input.y) && Math.abs(input.y) <= 1 &&
    typeof input.sprint === "boolean" &&
    (input.facing === "north" || input.facing === "south" || input.facing === "east" || input.facing === "west");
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
  private readonly registeredHomes = new Map<string, { x: number; y: number }>();
  private readonly lastAttackAt = new Map<string, { basic: number; ability: number; requestId: number }>();
  private readonly invulnerableUntil = new Map<string, number>();
  private readonly knockbacks = new Map<string, KnockbackState>();
  private readonly respawnAt = new Map<string, number>();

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
        client.send("copper:claim-result", { requestId, accepted: false });
        return;
      }
      const occupied = Array.from(this.state.players.entries()).some(([sessionId, other]) =>
        sessionId !== client.sessionId && other.copperStation === stationId);
      const accepted = !occupied;
      if (accepted) player.copperStation = stationId as number;
      client.send("copper:claim-result", { requestId, accepted });
    });
    this.onMessage("copper:release", (client) => {
      const player = this.state.players.get(client.sessionId);
      if (player !== undefined) player.copperStation = -1;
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
  }

  override onLeave(client: Client): void {
    this.state.players.delete(client.sessionId);
    this.movementInputs.delete(client.sessionId);
    this.lastInputAt.delete(client.sessionId);
    this.registeredHomes.delete(client.sessionId);
    this.lastAttackAt.delete(client.sessionId);
    this.invulnerableUntil.delete(client.sessionId);
    this.knockbacks.delete(client.sessionId);
    this.respawnAt.delete(client.sessionId);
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
  }

  // Axis-separated AABB resolution: move along X, then Y, clamping against each
  // overlapping obstacle so the player slides along edges instead of stopping or
  // tunnelling. Uses the same geometry and player body metrics as the client.
  private moveWithCollision(
    player: MossvalePlayer,
    dx: number,
    dy: number,
    bounds: { readonly width: number; readonly height: number },
  ): void {
    if (dx !== 0) this.resolveAxis(player, dx, true, bounds);
    if (dy !== 0) this.resolveAxis(player, dy, false, bounds);
  }

  private resolveAxis(
    player: MossvalePlayer,
    delta: number,
    isHorizontal: boolean,
    bounds: { readonly width: number; readonly height: number },
  ): void {
    const halfWidth = PLAYER_BODY.halfWidth;
    const halfHeight = PLAYER_BODY.halfHeight;
    const offsetY = PLAYER_BODY.centerOffsetY;
    const obstacles = REGION_COLLISION[regionOf(player.region)];

    if (isHorizontal) {
      let nextX = Math.max(halfWidth, Math.min(bounds.width - halfWidth, player.x + delta));
      const centerY = player.y + offsetY;
      for (const obstacle of obstacles) {
        const minX = obstacle.x - obstacle.width / 2;
        const maxX = obstacle.x + obstacle.width / 2;
        const minY = obstacle.y - obstacle.height / 2;
        const maxY = obstacle.y + obstacle.height / 2;
        if (centerY + halfHeight <= minY || centerY - halfHeight >= maxY) continue;
        if (nextX + halfWidth <= minX || nextX - halfWidth >= maxX) continue;
        nextX = delta > 0
          ? Math.min(nextX, minX - halfWidth)
          : Math.max(nextX, maxX + halfWidth);
      }
      player.x = nextX;
      return;
    }

    let nextY = Math.max(
      halfHeight - offsetY,
      Math.min(bounds.height - halfHeight - offsetY, player.y + delta),
    );
    const centerX = player.x;
    for (const obstacle of obstacles) {
      const minX = obstacle.x - obstacle.width / 2;
      const maxX = obstacle.x + obstacle.width / 2;
      const minY = obstacle.y - obstacle.height / 2;
      const maxY = obstacle.y + obstacle.height / 2;
      if (centerX + halfWidth <= minX || centerX - halfWidth >= maxX) continue;
      if (nextY + offsetY + halfHeight <= minY || nextY + offsetY - halfHeight >= maxY) continue;
      nextY = delta > 0
        ? Math.min(nextY, minY - offsetY - halfHeight)
        : Math.max(nextY, maxY - offsetY + halfHeight);
    }
    player.y = nextY;
  }
}
