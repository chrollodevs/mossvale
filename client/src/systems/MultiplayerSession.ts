import { Client, type Room } from "@colyseus/sdk";
import {
  MOSSVALE_ROOM_NAME,
  type CopperCookInput,
  type CopperMatchAborted,
  type CopperMatchResults,
  type CopperMatchStateMessage,
  type CopperClaimResult,
  type CopperOpponentProgress,
  type CopperOrderMessage,
  type CopperProgressMessage,
  type CopperReadyState,
  type CopperSyncResult,
  type MossvaleRoomSnapshot,
  type NetworkPlayerSnapshot,
  type PvpAttackEvent,
  type PlayerInputMessage,
  type PvpImpactEvent,
  type RegionTravelResult,
} from "../../../shared/src/multiplayer.js";
import type { WeaponId } from "./WeaponDefinitions";
import type { CapeId } from "./CosmeticDefinitions";
import type { CookKey } from "../../../shared/src/cookOff.js";

export interface ConnectedPlayer {
  readonly sessionId: string;
  readonly state: NetworkPlayerSnapshot;
}

export interface MultiplayerJoinOptions {
  readonly homeSpawn: { readonly x: number; readonly y: number };
  readonly maxHp: number;
  readonly hp: number;
  readonly weaponId: WeaponId;
  readonly equippedCapeId: CapeId | null;
}

type MossvaleRoom = Room<unknown, MossvaleRoomSnapshot>;

export class MultiplayerSession {
  private room: MossvaleRoom | null = null;
  private sendAccumulator = 0;
  private ownSessionId: string | null = null;
  private claimRequestId = 0;
  private travelRequestId = 0;
  private attackRequestId = 0;
  private lastServerHealth: { readonly hp: number; readonly maxHp: number } | null = null;
  private readonly pendingStationClaims = new Map<number, (result: CopperClaimResult) => void>();
  private readonly pendingTravelRequests = new Map<number, (result: RegionTravelResult) => void>();
  private readonly playerListeners = new Set<(players: readonly ConnectedPlayer[], ownSessionId: string) => void>();
  private readonly pvpListeners = new Set<(event: PvpImpactEvent) => void>();
  private readonly pvpAttackListeners = new Set<(event: PvpAttackEvent) => void>();
  private readonly copperMatchListeners = new Set<(message: CopperMatchStateMessage) => void>();
  private readonly copperOrderListeners = new Set<(message: CopperOrderMessage) => void>();
  private readonly copperProgressListeners = new Set<(message: CopperProgressMessage) => void>();
  private readonly copperOpponentListeners = new Set<(progress: CopperOpponentProgress) => void>();
  private readonly copperResultsListeners = new Set<(results: CopperMatchResults) => void>();
  private readonly copperAbortedListeners = new Set<(aborted: CopperMatchAborted) => void>();
  private readonly copperSyncListeners = new Set<(result: CopperSyncResult) => void>();
  private readonly copperReadyListeners = new Set<(state: CopperReadyState) => void>();
  private copperInputSeq = 0;
  private players: readonly ConnectedPlayer[] = [];
  private readonly endpoint: string | null;

  constructor(
    private readonly onPlayersChanged: (players: readonly ConnectedPlayer[], ownSessionId: string) => void,
    private readonly onDisconnected: (message: string) => void,
  ) {
    const configuredEndpoint = import.meta.env.VITE_COLYSEUS_URL?.trim();
    const localHost = window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";
    this.endpoint = configuredEndpoint || (localHost ? "http://localhost:2567" : null);
  }

  get isConnected(): boolean { return this.room !== null; }
  get roomId(): string | null { return this.room?.roomId ?? null; }
  get sessionId(): string | null { return this.ownSessionId; }

  async create(name: string, appearanceId: string, joinOptions: MultiplayerJoinOptions): Promise<string> {
    return this.joinRoom((client) => client.create<MossvaleRoomSnapshot>(MOSSVALE_ROOM_NAME, { name, appearanceId, ...joinOptions }));
  }

  async join(roomCodeOrLink: string, name: string, appearanceId: string, joinOptions: MultiplayerJoinOptions): Promise<string> {
    const roomId = this.parseRoomId(roomCodeOrLink);
    return this.joinRoom((client) => client.joinById<MossvaleRoomSnapshot>(roomId, { name, appearanceId, ...joinOptions }));
  }

  updateInput(input: PlayerInputMessage, deltaMs: number): void {
    const room = this.room;
    if (room === null) return;
    this.sendAccumulator += deltaMs;
    if (this.sendAccumulator < 50) return;
    this.sendAccumulator %= 50;
    room.send("input", input);
  }

  claimCopperStation(stationId: number): Promise<CopperClaimResult> {
    const room = this.room;
    if (room === null) return Promise.resolve({ accepted: true });
    const requestId = ++this.claimRequestId;
    return new Promise((resolve) => {
      const timeout = window.setTimeout(() => {
        this.pendingStationClaims.delete(requestId);
        resolve({ accepted: false });
      }, 1_500);
      this.pendingStationClaims.set(requestId, (result) => {
        window.clearTimeout(timeout);
        resolve(result);
      });
      room.send("copper:claim", { stationId, requestId });
    });
  }

  releaseCopperStation(): void {
    this.room?.send("copper:release");
  }

  setEquippedWeapon(weaponId: WeaponId): void {
    this.room?.send("combat:equip", { weaponId });
  }

  setEquippedItems(weaponId: WeaponId, equippedCapeId: CapeId | null): void {
    this.room?.send("combat:equip", { weaponId, equippedCapeId });
  }

  requestPvpAttack(ability: boolean): void {
    this.room?.send("combat:attack", { requestId: ++this.attackRequestId, ability });
  }

  requestHomeRespawn(): void {
    this.room?.send("character:request-home-respawn");
  }

  reportHealthLoss(hp: number): void {
    if (Number.isInteger(hp) && hp >= 0) this.room?.send("character:health-report", { hp });
  }

  // --- Online competitive Copper Ladle transport ---------------------------

  readyForCopperMatch(ready: boolean): void {
    this.room?.send("copper:ready", { ready });
  }

  sendCopperCookInput(matchId: number, key: CopperCookInput): void {
    if (this.room === null) return;
    this.copperInputSeq += 1;
    this.room.send("copper:input", { matchId, seq: this.copperInputSeq, key });
  }

  requestCopperRematch(): void {
    this.room?.send("copper:rematch", {});
  }

  requestCopperSync(): void {
    this.room?.send("copper:sync", {});
  }

  travelTo(destination: "mossvale" | "lowharbor", currentHp?: number): Promise<RegionTravelResult> {
    const room = this.room;
    if (room === null) return Promise.resolve({ requestId: 0, accepted: true, region: destination });
    const requestId = ++this.travelRequestId;
    return new Promise((resolve) => {
      const timeout = window.setTimeout(() => {
        this.pendingTravelRequests.delete(requestId);
        resolve({ requestId, accepted: false });
      }, 1_500);
      this.pendingTravelRequests.set(requestId, (result) => {
        window.clearTimeout(timeout);
        resolve(result);
      });
      room.send("region:travel", {
        requestId,
        destination,
        ...(Number.isInteger(currentHp) ? { currentHp } : {}),
      });
    });
  }

  shouldApplyServerHealth(hp: number, maxHp: number): boolean {
    if (this.lastServerHealth?.hp === hp && this.lastServerHealth.maxHp === maxHp) return false;
    this.lastServerHealth = { hp, maxHp };
    return true;
  }

  getPlayers(): readonly ConnectedPlayer[] { return this.players; }

  subscribePlayers(listener: (players: readonly ConnectedPlayer[], ownSessionId: string) => void): () => void {
    this.playerListeners.add(listener);
    listener(this.players, this.ownSessionId ?? "");
    return () => this.playerListeners.delete(listener);
  }

  subscribePvpImpacts(listener: (event: PvpImpactEvent) => void): () => void {
    this.pvpListeners.add(listener);
    return () => this.pvpListeners.delete(listener);
  }

  subscribePvpAttacks(listener: (event: PvpAttackEvent) => void): () => void {
    this.pvpAttackListeners.add(listener);
    return () => this.pvpAttackListeners.delete(listener);
  }

  subscribeCopperMatch(listener: (message: CopperMatchStateMessage) => void): () => void {
    this.copperMatchListeners.add(listener);
    return () => this.copperMatchListeners.delete(listener);
  }

  subscribeCopperOrder(listener: (message: CopperOrderMessage) => void): () => void {
    this.copperOrderListeners.add(listener);
    return () => this.copperOrderListeners.delete(listener);
  }

  subscribeCopperProgress(listener: (message: CopperProgressMessage) => void): () => void {
    this.copperProgressListeners.add(listener);
    return () => this.copperProgressListeners.delete(listener);
  }

  subscribeCopperOpponent(listener: (progress: CopperOpponentProgress) => void): () => void {
    this.copperOpponentListeners.add(listener);
    return () => this.copperOpponentListeners.delete(listener);
  }

  subscribeCopperResults(listener: (results: CopperMatchResults) => void): () => void {
    this.copperResultsListeners.add(listener);
    return () => this.copperResultsListeners.delete(listener);
  }

  subscribeCopperAborted(listener: (aborted: CopperMatchAborted) => void): () => void {
    this.copperAbortedListeners.add(listener);
    return () => this.copperAbortedListeners.delete(listener);
  }

  subscribeCopperSync(listener: (result: CopperSyncResult) => void): () => void {
    this.copperSyncListeners.add(listener);
    return () => this.copperSyncListeners.delete(listener);
  }

  subscribeCopperReady(listener: (state: CopperReadyState) => void): () => void {
    this.copperReadyListeners.add(listener);
    return () => this.copperReadyListeners.delete(listener);
  }

  async leave(): Promise<void> {
    const room = this.room;
    this.room = null;
    this.ownSessionId = null;
    this.lastServerHealth = null;
    this.resolvePendingClaims(false);
    this.resolvePendingTravel(false);
    if (room !== null) await room.leave();
    this.onDisconnected("You left the Mossvale room.");
    this.players = [];
    this.onPlayersChanged([], "");
    this.playerListeners.forEach((listener) => listener([], ""));
  }

  dispose(): void {
    const room = this.room;
    this.room = null;
    this.ownSessionId = null;
    this.lastServerHealth = null;
    this.resolvePendingClaims(false);
    this.resolvePendingTravel(false);
    if (room !== null) void room.leave().catch((error: unknown) => {
      console.error("Could not leave the Mossvale room cleanly.", error);
    });
  }

  private async joinRoom(connect: (client: Client) => Promise<MossvaleRoom>): Promise<string> {
    if (this.room !== null) throw new Error("You are already in a Mossvale room.");
    if (this.endpoint === null) {
      throw new Error("Set VITE_COLYSEUS_URL to your public Colyseus server before connecting online.");
    }
    const client = new Client(this.endpoint);
    const room = await connect(client);
    this.room = room;
    this.ownSessionId = room.sessionId;
    this.sendAccumulator = 50;
    room.onStateChange((state) => this.publishPlayers(state));
    room.onMessage("copper:claim-result", (payload: unknown) => {
      if (typeof payload !== "object" || payload === null) return;
      const result = payload as Record<string, unknown>;
      if (!Number.isInteger(result.requestId) || typeof result.accepted !== "boolean") return;
      const reason = result.reason === "occupied" || result.reason === "too_far"
        ? result.reason
        : undefined;
      const claim: CopperClaimResult = {
        accepted: result.accepted,
        ...(reason !== undefined ? { reason } : {}),
      };
      this.pendingStationClaims.get(result.requestId as number)?.(claim);
      this.pendingStationClaims.delete(result.requestId as number);
    });
    room.onMessage("region:travel-result", (payload: unknown) => {
      if (typeof payload !== "object" || payload === null) return;
      const result = payload as Record<string, unknown>;
      if (!Number.isSafeInteger(result.requestId) || typeof result.accepted !== "boolean") return;
      const response: RegionTravelResult = {
        requestId: result.requestId as number,
        accepted: result.accepted,
        ...(result.region === "mossvale" || result.region === "lowharbor" ? { region: result.region } : {}),
        ...(typeof result.x === "number" && Number.isFinite(result.x) ? { x: result.x } : {}),
        ...(typeof result.y === "number" && Number.isFinite(result.y) ? { y: result.y } : {}),
      };
      this.pendingTravelRequests.get(response.requestId)?.(response);
      this.pendingTravelRequests.delete(response.requestId);
    });
    room.onMessage("pvp:impact", (payload: unknown) => {
      if (typeof payload !== "object" || payload === null) return;
      const value = payload as Record<string, unknown>;
      if (typeof value.attackerId !== "string" || typeof value.targetId !== "string" ||
        typeof value.damage !== "number" || typeof value.ability !== "boolean" ||
        typeof value.weaponId !== "string" || typeof value.targetX !== "number" || typeof value.targetY !== "number" || typeof value.killed !== "boolean") return;
      const event: PvpImpactEvent = {
        attackerId: value.attackerId,
        targetId: value.targetId,
        damage: value.damage,
        ability: value.ability,
        weaponId: value.weaponId,
        targetX: value.targetX,
        targetY: value.targetY,
        killed: value.killed,
      };
      this.pvpListeners.forEach((listener) => listener(event));
    });
    room.onMessage("pvp:attack", (payload: unknown) => {
      if (typeof payload !== "object" || payload === null) return;
      const value = payload as Record<string, unknown>;
      if (typeof value.attackerId !== "string" || typeof value.weaponId !== "string" ||
        (value.facing !== "north" && value.facing !== "south" && value.facing !== "east" && value.facing !== "west") ||
        typeof value.ability !== "boolean" || typeof value.x !== "number" || typeof value.y !== "number") return;
      const attack: PvpAttackEvent = {
        attackerId: value.attackerId,
        weaponId: value.weaponId,
        facing: value.facing,
        ability: value.ability,
        x: value.x,
        y: value.y,
      };
      this.pvpAttackListeners.forEach((listener) => listener(attack));
    });
    room.onMessage("copper:match", (payload: unknown) => {
      if (typeof payload !== "object" || payload === null) return;
      const value = payload as Record<string, unknown>;
      if (typeof value.matchId !== "number" || !Number.isSafeInteger(value.matchId) ||
        (value.phase !== "countdown" && value.phase !== "playing" && value.phase !== "finished") ||
        !Array.isArray(value.players) ||
        typeof value.startAt !== "number" || typeof value.endsAt !== "number" ||
        typeof value.serverTime !== "number") return;
      const message: CopperMatchStateMessage = {
        matchId: value.matchId,
        phase: value.phase,
        players: value.players,
        startAt: value.startAt,
        endsAt: value.endsAt,
        serverTime: value.serverTime,
      };
      this.copperMatchListeners.forEach((listener) => listener(message));
    });
    room.onMessage("copper:opponent", (payload: unknown) => {
      if (typeof payload !== "object" || payload === null) return;
      const value = payload as Record<string, unknown>;
      if (typeof value.matchId !== "number" || typeof value.sessionId !== "string" ||
        typeof value.orderIndex !== "number" ||
        typeof value.score !== "number" || typeof value.combo !== "number" ||
        typeof value.index !== "number" || typeof value.expectedLen !== "number" ||
        typeof value.mistakes !== "number" || typeof value.served !== "number" ||
        typeof value.ev !== "string" || typeof value.evSeq !== "number") return;
      const sequence = Array.isArray(value.sequence)
        ? value.sequence.filter((k): k is CookKey => k === "W" || k === "A" || k === "S" || k === "D")
        : undefined;
      const progress: CopperOpponentProgress = {
        matchId: value.matchId,
        sessionId: value.sessionId,
        orderIndex: value.orderIndex,
        ...(typeof value.dishId === "string" ? { dishId: value.dishId } : {}),
        ...(sequence !== undefined ? { sequence } : {}),
        score: value.score,
        combo: value.combo,
        index: value.index,
        expectedLen: value.expectedLen,
        mistakes: value.mistakes,
        served: value.served,
        ev: value.ev as CopperOpponentProgress["ev"],
        evSeq: value.evSeq,
      };
      this.copperOpponentListeners.forEach((listener) => listener(progress));
    });
    room.onMessage("copper:order", (payload: unknown) => {
      if (typeof payload !== "object" || payload === null) return;
      const value = payload as Record<string, unknown>;
      if (typeof value.matchId !== "number" || typeof value.orderIndex !== "number" ||
        typeof value.dishId !== "string" || !Array.isArray(value.sequence) ||
        typeof value.expectedLen !== "number" || typeof value.orderEndsAt !== "number" ||
        typeof value.serverTime !== "number") return;
      const sequence = value.sequence.filter((k): k is CookKey =>
        k === "W" || k === "A" || k === "S" || k === "D");
      const message: CopperOrderMessage = {
        matchId: value.matchId,
        orderIndex: value.orderIndex,
        dishId: value.dishId,
        sequence,
        expectedLen: value.expectedLen,
        orderEndsAt: value.orderEndsAt,
        serverTime: value.serverTime,
      };
      this.copperOrderListeners.forEach((listener) => listener(message));
    });
    room.onMessage("copper:progress", (payload: unknown) => {
      if (typeof payload !== "object" || payload === null) return;
      const value = payload as Record<string, unknown>;
      if (typeof value.matchId !== "number" ||
        typeof value.score !== "number" || typeof value.combo !== "number" ||
        typeof value.bestCombo !== "number" || typeof value.index !== "number" ||
        typeof value.mistakes !== "number" || typeof value.served !== "number" ||
        typeof value.recoveryRemainingMs !== "number" ||
        typeof value.ev !== "string" || typeof value.evSeq !== "number" ||
        typeof value.serverTime !== "number") return;
      const message: CopperProgressMessage = {
        matchId: value.matchId,
        score: value.score,
        combo: value.combo,
        bestCombo: value.bestCombo,
        index: value.index,
        mistakes: value.mistakes,
        served: value.served,
        recoveryRemainingMs: value.recoveryRemainingMs,
        ev: value.ev as CopperProgressMessage["ev"],
        evSeq: value.evSeq,
        serverTime: value.serverTime,
      };
      this.copperProgressListeners.forEach((listener) => listener(message));
    });
    room.onMessage("copper:results", (payload: unknown) => {
      if (typeof payload !== "object" || payload === null) return;
      const value = payload as Record<string, unknown>;
      if (typeof value.matchId !== "number" || !Array.isArray(value.players) ||
        !(value.winnerId === null || typeof value.winnerId === "string")) return;
      const results: CopperMatchResults = {
        matchId: value.matchId,
        players: value.players,
        winnerId: value.winnerId as string | null,
      };
      this.copperResultsListeners.forEach((listener) => listener(results));
    });
    room.onMessage("copper:aborted", (payload: unknown) => {
      if (typeof payload !== "object" || payload === null) return;
      const value = payload as Record<string, unknown>;
      if (typeof value.matchId !== "number" ||
        (value.reason !== "opponent_left" && value.reason !== "station_released" && value.reason !== "disconnect")) return;
      const aborted: CopperMatchAborted = { matchId: value.matchId, reason: value.reason };
      this.copperAbortedListeners.forEach((listener) => listener(aborted));
    });
    room.onMessage("copper:sync-result", (payload: unknown) => {
      if (typeof payload !== "object" || payload === null) return;
      const value = payload as Record<string, unknown>;
      if (typeof value.active !== "boolean") return;
      const result: CopperSyncResult = {
        active: value.active,
        ...(value.match && typeof value.match === "object" ? { match: value.match as NonNullable<CopperSyncResult["match"]> } : {}),
        ...(value.order && typeof value.order === "object" ? { order: value.order as NonNullable<CopperSyncResult["order"]> } : {}),
        ...(value.progress && typeof value.progress === "object" ? { progress: value.progress as NonNullable<CopperSyncResult["progress"]> } : {}),
        ...(value.opponent && typeof value.opponent === "object" ? { opponent: value.opponent as NonNullable<CopperSyncResult["opponent"]> } : {}),
      };
      this.copperSyncListeners.forEach((listener) => listener(result));
    });
    room.onMessage("copper:ready-state", (payload: unknown) => {
      if (typeof payload !== "object" || payload === null) return;
      const value = payload as Record<string, unknown>;
      if (typeof value.sessionId !== "string" || typeof value.ready !== "boolean") return;
      const state: CopperReadyState = { sessionId: value.sessionId, ready: value.ready };
      this.copperReadyListeners.forEach((listener) => listener(state));
    });
    room.onLeave((code, reason) => {
      if (this.room !== room) return;
      this.room = null;
      this.ownSessionId = null;
      this.lastServerHealth = null;
      this.resolvePendingClaims(false);
      this.resolvePendingTravel(false);
      const detail = reason?.trim();
      this.onDisconnected(detail ? `Disconnected from Mossvale (${code}): ${detail}` : `Disconnected from Mossvale (${code}).`);
      this.players = [];
      this.onPlayersChanged([], "");
      this.playerListeners.forEach((listener) => listener([], ""));
    });
    room.onError((code, message) => {
      console.error(`Mossvale room error ${code}: ${message ?? "no details"}`);
    });
    this.publishPlayers(room.state);
    return room.roomId;
  }

  private publishPlayers(state: MossvaleRoomSnapshot): void {
    const players: ConnectedPlayer[] = [];
    type PlayerCollection =
      | { readonly forEach: (callback: (player: NetworkPlayerSnapshot, sessionId: string) => void) => void }
      | Record<string, NetworkPlayerSnapshot>;
    const playersMap = state.players as unknown as PlayerCollection | undefined;
    if (playersMap && typeof (playersMap as { forEach?: unknown }).forEach === "function") {
      // Colyseus decodes room state into a MapSchema whose entries live in an
      // internal, non-enumerable map, so Object.entries() yields internal
      // fields ($items, journal, …) instead of players. Both MapSchema and a
      // native Map expose forEach((value, key) => …), so prefer it whenever it
      // is available and only fall back to Object.entries for plain objects.
      (playersMap as { forEach: (callback: (player: NetworkPlayerSnapshot, sessionId: string) => void) => void })
        .forEach((player, sessionId) => players.push({ sessionId, state: player }));
    } else if (playersMap && typeof playersMap === "object") {
      Object.entries(playersMap as Record<string, NetworkPlayerSnapshot>)
        .forEach(([sessionId, player]) => players.push({ sessionId, state: player }));
    }
    this.players = players;
    this.onPlayersChanged(players, this.ownSessionId ?? "");
    this.playerListeners.forEach((listener) => listener(players, this.ownSessionId ?? ""));
  }

  private resolvePendingClaims(accepted: boolean): void {
    const result: CopperClaimResult = { accepted };
    for (const resolve of this.pendingStationClaims.values()) resolve(result);
    this.pendingStationClaims.clear();
  }

  private resolvePendingTravel(accepted: boolean): void {
    for (const [requestId, resolve] of this.pendingTravelRequests) {
      resolve({ requestId, accepted });
    }
    this.pendingTravelRequests.clear();
  }

  private parseRoomId(value: string): string {
    const trimmed = value.trim();
    if (trimmed.length === 0) throw new Error("Enter an invitation code or link.");
    try {
      const url = new URL(trimmed, window.location.origin);
      const roomId = url.searchParams.get("roomId") ?? url.searchParams.get("room") ?? trimmed;
      if (!/^[a-zA-Z0-9_-]{4,64}$/.test(roomId)) throw new Error("That invitation code is not valid.");
      return roomId;
    } catch (error) {
      if (error instanceof Error && error.message.includes("invitation")) throw error;
      if (/^[a-zA-Z0-9_-]{4,64}$/.test(trimmed)) return trimmed;
      throw new Error("Enter a valid Copper Ladle or Mossvale invitation link.");
    }
  }
}
