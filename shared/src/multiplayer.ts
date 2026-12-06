import type { CookKey } from "./cookOff.js";

export const MOSSVALE_ROOM_NAME = "mossvale";
export const COPPER_LADLE_STATION_APPROACHES = [
  { id: 0, x: 1360, y: 382 },
  { id: 1, x: 1600, y: 382 },
  { id: 2, x: 1360, y: 507 },
  { id: 3, x: 1600, y: 507 },
] as const;
export const COPPER_LADLE_CLAIM_RANGE = 88;

export type PlayerFacing = "north" | "south" | "east" | "west";

export interface PlayerInputMessage {
  readonly x: number;
  readonly y: number;
  readonly sprint: boolean;
  readonly facing: PlayerFacing;
  // The client's actual collision-resolved world position for this frame.
  readonly px?: number;
  readonly py?: number;
}

export type CopperClaimRejection = "occupied" | "too_far";

export interface CopperClaimResult {
  readonly accepted: boolean;
  readonly reason?: CopperClaimRejection;
}

export interface NetworkPlayerSnapshot {
  readonly x: number;
  readonly y: number;
  readonly name: string;
  readonly appearanceId: string;
  readonly facing: PlayerFacing;
  readonly moving: boolean;
  readonly copperStation: number;
  readonly region: "mossvale" | "lowharbor" | "whispering_hollow" | "echoing_depths";
  readonly hp: number;
  readonly maxHp: number;
  // Authoritative magical shield points (0 until absorption is implemented).
  readonly shield: number;
  readonly maxShield: number;
  readonly dead: boolean;
  readonly weaponId: string;
  readonly equippedCapeId: string;
}

export interface PvpImpactEvent {
  readonly attackerId: string;
  readonly targetId: string;
  readonly damage: number;
  // Authoritative shield split (optional for backward compatibility).
  readonly shieldAbsorbed?: number;
  readonly hpDamage?: number;
  readonly shield?: number;
  readonly hp?: number;
  readonly ability: boolean;
  readonly weaponId: string;
  readonly targetX: number;
  readonly targetY: number;
  readonly killed: boolean;
}

export interface PvpAttackEvent {
  readonly attackerId: string;
  readonly weaponId: string;
  readonly facing: PlayerFacing;
  readonly ability: boolean;
  readonly x: number;
  readonly y: number;
}

export interface RegionTravelResult {
  readonly requestId: number;
  readonly accepted: boolean;
  readonly region?: "mossvale" | "lowharbor" | "whispering_hollow" | "echoing_depths";
  readonly x?: number;
  readonly y?: number;
}

export interface HealRequestResult {
  readonly requestId: number;
  readonly accepted: boolean;
  readonly hp?: number;
  readonly maxHp?: number;
}

// Independent from healing: shield restoration never touches HP and vice versa.
export interface ShieldRequestResult {
  readonly requestId: number;
  readonly accepted: boolean;
  readonly shield?: number;
  readonly maxShield?: number;
}

export interface MossvaleRoomSnapshot {
  readonly players: Map<string, NetworkPlayerSnapshot>;
}

export function isPlayerInputMessage(value: unknown): value is PlayerInputMessage {
  if (typeof value !== "object" || value === null) return false;
  const input = value as Record<string, unknown>;
  return typeof input.x === "number" && Number.isFinite(input.x) && Math.abs(input.x) <= 1 &&
    typeof input.y === "number" && Number.isFinite(input.y) && Math.abs(input.y) <= 1 &&
    typeof input.sprint === "boolean" &&
    (input.facing === "north" || input.facing === "south" || input.facing === "east" || input.facing === "west");
}

export function cleanPlayerName(value: unknown): string {
  if (typeof value !== "string") return "Traveler";
  const name = value.replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 18);
  return name.length > 0 ? name : "Traveler";
}

// ---------------------------------------------------------------------------
// Online competitive Copper Ladle (server-authoritative two-player duels).
//
// These contracts are transport-only. The cooking rules themselves live in
// ./cookOff.ts and are reused unchanged by the server for authoritative scoring.
// The solo, fully-local Copper Ladle experience does not use any of this.
// ---------------------------------------------------------------------------

export const COPPER_MATCH_ROUND_MS = 120_000;
export const COPPER_MATCH_ORDER_MS = 28_000;
export const COPPER_MATCH_COUNTDOWN_MS = 3_200;

export type CopperMatchPhase = "countdown" | "playing" | "finished";

// A discrete cooking input. "SERVE" submits the completed dish (mirrors the
// solo Space-to-serve control); the rest are the four direction keys.
export type CopperCookInput = CookKey | "SERVE";

// One-shot progress events so the opponent can react without polling.
export type CopperProgressEvent = "correct" | "mistake" | "recover" | "serve" | "order";

export interface CopperMatchPlayerInfo {
  readonly sessionId: string;
  readonly stationId: number;
  readonly name: string;
}

// Broadcast to the two participants whenever the match phase changes
// (countdown -> playing) and at creation. startAt/endsAt are server epoch ms so
// clients never decide match timing themselves; serverTime lets clients estimate
// their clock offset.
export interface CopperMatchStateMessage {
  readonly matchId: number;
  readonly phase: CopperMatchPhase;
  readonly players: readonly CopperMatchPlayerInfo[];
  readonly startAt: number;
  readonly endsAt: number;
  readonly serverTime: number;
}

// Compact, per-input opponent snapshot sent only to the other participant. The
// arrow sequence and dish only change per order, so they are included on "order"
// events (and the initial prime) and omitted otherwise to keep traffic small.
export interface CopperOpponentProgress {
  readonly matchId: number;
  readonly sessionId: string;
  readonly orderIndex: number;
  readonly dishId?: string;
  readonly sequence?: readonly CookKey[];
  readonly score: number;
  readonly combo: number;
  readonly index: number;
  readonly expectedLen: number;
  readonly mistakes: number;
  readonly served: number;
  readonly ev: CopperProgressEvent;
  readonly evSeq: number;
}

// Authoritative order sent to the acting player at match start and on every new
// order. orderEndsAt/serverTime are server epoch ms; clients derive their clock
// offset from serverTime and render the order timer from orderEndsAt. The client
// must render this exact sequence and never regenerate its own.
export interface CopperOrderMessage {
  readonly matchId: number;
  readonly orderIndex: number;
  readonly dishId: string;
  readonly sequence: readonly CookKey[];
  readonly expectedLen: number;
  readonly orderEndsAt: number;
  readonly serverTime: number;
}

// Authoritative progress acknowledgement sent to the acting player after
// accepted inputs and state transitions. recoveryRemainingMs is server-relative
// (0 when not recovering) so recovery timing is identical across client clocks.
export interface CopperProgressMessage {
  readonly matchId: number;
  readonly score: number;
  readonly combo: number;
  readonly bestCombo: number;
  readonly index: number;
  readonly mistakes: number;
  readonly served: number;
  readonly recoveryRemainingMs: number;
  readonly ev: CopperProgressEvent;
  readonly evSeq: number;
  readonly serverTime: number;
}

export interface CopperMatchResultPlayer {
  readonly sessionId: string;
  readonly score: number;
  readonly served: number;
  readonly bestCombo: number;
  readonly accuracy: number;
}

export interface CopperMatchResults {
  readonly matchId: number;
  readonly players: readonly CopperMatchResultPlayer[];
  readonly winnerId: string | null;
}

export type CopperMatchAbortReason = "opponent_left" | "station_released" | "disconnect";

// Broadcast whenever a player toggles READY, so the other player sees an
// accurate readiness state before the match forms.
export interface CopperReadyState {
  readonly sessionId: string;
  readonly ready: boolean;
}

export interface CopperMatchAborted {
  readonly matchId: number;
  readonly reason: CopperMatchAbortReason;
}

// Response to copper:sync. Lets a client recover the current match, its own
// authoritative order/progress, and the opponent view when (re)opening the
// competitive interface. active=false means the client is not in a match.
export interface CopperSyncResult {
  readonly active: boolean;
  readonly match?: CopperMatchStateMessage;
  readonly order?: CopperOrderMessage;
  readonly progress?: CopperProgressMessage;
  readonly opponent?: CopperOpponentProgress;
}
