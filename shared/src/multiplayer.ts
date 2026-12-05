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
  readonly region: "mossvale" | "lowharbor";
  readonly hp: number;
  readonly maxHp: number;
  readonly dead: boolean;
  readonly weaponId: string;
  readonly equippedCapeId: string;
}

export interface PvpImpactEvent {
  readonly attackerId: string;
  readonly targetId: string;
  readonly damage: number;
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
  readonly region?: "mossvale" | "lowharbor";
  readonly x?: number;
  readonly y?: number;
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
