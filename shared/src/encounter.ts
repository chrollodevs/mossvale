// Server-authoritative Gale Keeper finale encounter contracts. Transport-only:
// the server owns phase, readiness, boss/minion state, victory and reset; clients
// only present the cinematic, storm and battle visuals. The solo encounter runs
// the same flow locally without any of these messages.

export type GaleEncounterPhase = "idle" | "cinematic" | "battle" | "victory" | "resetting";

// Why a participant's cinematic presentation ended. "finished" = the voice
// recording completed; "skipped" = the participant skipped their own cinematic;
// "audio_failed" = playback failed and the client recovered gracefully.
export type GaleCinematicEnd = "finished" | "skipped" | "audio_failed";

export type GaleEncounterAbortReason = "all_left" | "reset";

export interface GaleEncounterParticipant {
  readonly sessionId: string;
  readonly ready: boolean;
}

// Broadcast on every phase change and whenever a participant toggles ready.
// serverTime lets clients estimate clock offset; phaseEndsAt is the victory
// auto-reset deadline (null outside victory).
export interface GaleEncounterStateMessage {
  readonly encounterId: number;
  readonly phase: GaleEncounterPhase;
  readonly participants: readonly GaleEncounterParticipant[];
  readonly serverTime: number;
  readonly phaseEndsAt: number | null;
}

// Sent to each participant when the cinematic should begin.
export interface GaleCinematicBeginMessage {
  readonly encounterId: number;
  readonly serverTime: number;
}

// Sent once all eligible participants are ready; battle (and the storm) starts.
export interface GaleBattleBeginMessage {
  readonly encounterId: number;
  readonly startAt: number;
  readonly serverTime: number;
}

// Sent on authoritative boss defeat. rewardCoins is 0 for replays; the original
// one-time story reward is granted separately by the story path.
export interface GaleVictoryMessage {
  readonly encounterId: number;
  readonly rewardCoins: number;
}

export interface GaleEncounterAbortedMessage {
  readonly encounterId: number;
  readonly reason: GaleEncounterAbortReason;
}

// Response to gale:sync so a (re)connecting client recovers the current phase.
export interface GaleSyncResultMessage {
  readonly active: boolean;
  readonly state?: GaleEncounterStateMessage;
}

export const GALE_ENCOUNTER_VICTORY_RESET_MS = 6_000;
export const GALE_CINEMATIC_MAX_MS = 60_000;

export function isGaleEncounterPhase(value: unknown): value is GaleEncounterPhase {
  return value === "idle" || value === "cinematic" || value === "battle" ||
    value === "victory" || value === "resetting";
}

export function isGaleCinematicEnd(value: unknown): value is GaleCinematicEnd {
  return value === "finished" || value === "skipped" || value === "audio_failed";
}