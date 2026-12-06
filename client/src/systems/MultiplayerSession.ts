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
  type HealRequestResult,
  type ShieldRequestResult,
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
import type {
  EnemyAttackMessage,
  EnemyHitMessage,
  EnemySnapshotMessage,
} from "../../../shared/src/enemies.js";
import type {
  GaleBattleBeginMessage,
  GaleCinematicBeginMessage,
  GaleCinematicEnd,
  GaleEncounterAbortedMessage,
  GaleEncounterStateMessage,
  GaleSyncResultMessage,
  GaleVictoryMessage,
} from "../../../shared/src/encounter.js";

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
  private healRequestId = 0;
  private shieldRequestId = 0;
  private lastServerHealth: { readonly hp: number; readonly maxHp: number } | null = null;
  private readonly pendingStationClaims = new Map<number, (result: CopperClaimResult) => void>();
  private readonly pendingTravelRequests = new Map<number, (result: RegionTravelResult) => void>();
  private readonly pendingHealRequests = new Map<number, (result: HealRequestResult) => void>();
  private readonly pendingShieldRequests = new Map<number, (result: ShieldRequestResult) => void>();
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
  private readonly enemySnapshotListeners = new Set<(snapshot: EnemySnapshotMessage) => void>();
  private readonly enemyHitListeners = new Set<(hit: EnemyHitMessage) => void>();
  private readonly enemyAttackListeners = new Set<(attack: EnemyAttackMessage) => void>();
  private readonly galeStateListeners = new Set<(state: GaleEncounterStateMessage) => void>();
  private readonly galeCinematicListeners = new Set<(message: GaleCinematicBeginMessage) => void>();
  private readonly galeBattleListeners = new Set<(message: GaleBattleBeginMessage) => void>();
  private readonly galeVictoryListeners = new Set<(message: GaleVictoryMessage) => void>();
  private readonly galeAbortedListeners = new Set<(message: GaleEncounterAbortedMessage) => void>();
  private readonly galeSyncListeners = new Set<(message: GaleSyncResultMessage) => void>();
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

  travelTo(destination: "mossvale" | "lowharbor" | "whispering_hollow" | "echoing_depths", currentHp?: number): Promise<RegionTravelResult> {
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

  // --- Server-authoritative PvE enemy transport ----------------------------

  subscribeEnemySnapshot(listener: (snapshot: EnemySnapshotMessage) => void): () => void {
    this.enemySnapshotListeners.add(listener);
    return () => this.enemySnapshotListeners.delete(listener);
  }

  subscribeEnemyHit(listener: (hit: EnemyHitMessage) => void): () => void {
    this.enemyHitListeners.add(listener);
    return () => this.enemyHitListeners.delete(listener);
  }

  subscribeEnemyAttack(listener: (attack: EnemyAttackMessage) => void): () => void {
    this.enemyAttackListeners.add(listener);
    return () => this.enemyAttackListeners.delete(listener);
  }

  subscribeGaleState(listener: (state: GaleEncounterStateMessage) => void): () => void {
    this.galeStateListeners.add(listener);
    return () => this.galeStateListeners.delete(listener);
  }

  subscribeGaleCinematic(listener: (message: GaleCinematicBeginMessage) => void): () => void {
    this.galeCinematicListeners.add(listener);
    return () => this.galeCinematicListeners.delete(listener);
  }

  subscribeGaleBattle(listener: (message: GaleBattleBeginMessage) => void): () => void {
    this.galeBattleListeners.add(listener);
    return () => this.galeBattleListeners.delete(listener);
  }

  subscribeGaleVictory(listener: (message: GaleVictoryMessage) => void): () => void {
    this.galeVictoryListeners.add(listener);
    return () => this.galeVictoryListeners.delete(listener);
  }

  subscribeGaleAborted(listener: (message: GaleEncounterAbortedMessage) => void): () => void {
    this.galeAbortedListeners.add(listener);
    return () => this.galeAbortedListeners.delete(listener);
  }

  subscribeGaleSync(listener: (message: GaleSyncResultMessage) => void): () => void {
    this.galeSyncListeners.add(listener);
    return () => this.galeSyncListeners.delete(listener);
  }

  sendEnemyAttack(enemyId: string, ability: boolean): void {
    this.room?.send("combat:enemy-attack", { enemyId, ability });
  }

  sendHeal(amount: number): Promise<HealRequestResult> {
    const room = this.room;
    if (room === null || !Number.isInteger(amount) || amount <= 0) {
      return Promise.resolve({ requestId: 0, accepted: true });
    }
    const requestId = ++this.healRequestId;
    return new Promise((resolve) => {
      const timeout = window.setTimeout(() => {
        this.pendingHealRequests.delete(requestId);
        resolve({ requestId, accepted: false });
      }, 1_500);
      this.pendingHealRequests.set(requestId, (result) => {
        window.clearTimeout(timeout);
        resolve(result);
      });
      room.send("character:heal", { amount, requestId });
    });
  }

  // Independent from sendHeal: shield restoration never carries or returns HP.
  sendShield(amount: number): Promise<ShieldRequestResult> {
    const room = this.room;
    if (room === null || !Number.isInteger(amount) || amount <= 0) {
      return Promise.resolve({ requestId: 0, accepted: true });
    }
    const requestId = ++this.shieldRequestId;
    return new Promise((resolve) => {
      const timeout = window.setTimeout(() => {
        this.pendingShieldRequests.delete(requestId);
        resolve({ requestId, accepted: false });
      }, 1_500);
      this.pendingShieldRequests.set(requestId, (result) => {
        window.clearTimeout(timeout);
        resolve(result);
      });
      room.send("character:shield", { amount, requestId });
    });
  }

  sendEnemyUnlock(ids: readonly string[]): void {
    if (ids.length > 0) this.room?.send("enemy:unlock", { ids });
  }

  // Live cosmetic sync: the server validates and stores appearanceId + cape,
  // then the authoritative values reach every other player via the snapshot.
  updateAppearance(appearanceId: string, capeId: string | null = null): void {
    this.room?.send("character:appearance", {
      appearanceId,
      equippedCapeId: capeId ?? "",
    });
  }

  // --- Replayable Gale Keeper finale transport ----------------------------

  startGaleEncounter(): void {
    this.room?.send("gale:start", {});
  }

  sendGaleCinematicReady(encounterId: number, reason: GaleCinematicEnd): void {
    this.room?.send("gale:cinematic-ready", { encounterId, reason });
  }

  requestGaleSync(): void {
    this.room?.send("gale:sync", {});
  }

  async leave(): Promise<void> {
    const room = this.room;
    this.room = null;
    this.ownSessionId = null;
    this.lastServerHealth = null;
    this.resolvePendingClaims(false);
    this.resolvePendingTravel(false);
    this.resolvePendingHeals(false);
    this.resolvePendingShields(false);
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
    this.resolvePendingHeals(false);
    this.resolvePendingShields(false);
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
    // Ignore any callback from a room that is no longer the active one. This
    // prevents stale listeners on an old room (e.g. a leave still in flight
    // during a rapid rejoin) from mutating the current session/scene.
    const isCurrentRoom = (): boolean => this.room === room;
    const onMessage = (type: string, handler: (payload: unknown) => void): void => {
      room.onMessage(type, (payload: unknown) => {
        if (!isCurrentRoom()) return;
        handler(payload);
      });
    };
    room.onStateChange((state) => {
      if (isCurrentRoom()) this.publishPlayers(state);
    });
    onMessage("copper:claim-result", (payload: unknown) => {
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
    onMessage("region:travel-result", (payload: unknown) => {
      if (typeof payload !== "object" || payload === null) return;
      const result = payload as Record<string, unknown>;
      if (!Number.isSafeInteger(result.requestId) || typeof result.accepted !== "boolean") return;
      const response: RegionTravelResult = {
        requestId: result.requestId as number,
        accepted: result.accepted,
        ...(result.region === "mossvale" || result.region === "lowharbor" || result.region === "whispering_hollow" || result.region === "echoing_depths" ? { region: result.region } : {}),
        ...(typeof result.x === "number" && Number.isFinite(result.x) ? { x: result.x } : {}),
        ...(typeof result.y === "number" && Number.isFinite(result.y) ? { y: result.y } : {}),
      };
      this.pendingTravelRequests.get(response.requestId)?.(response);
      this.pendingTravelRequests.delete(response.requestId);
    });
    onMessage("character:heal-result", (payload: unknown) => {
      if (typeof payload !== "object" || payload === null) return;
      const result = payload as Record<string, unknown>;
      if (!Number.isSafeInteger(result.requestId) || typeof result.accepted !== "boolean") return;
      const response: HealRequestResult = {
        requestId: result.requestId as number,
        accepted: result.accepted,
        ...(typeof result.hp === "number" && Number.isFinite(result.hp) ? { hp: result.hp } : {}),
        ...(typeof result.maxHp === "number" && Number.isFinite(result.maxHp) ? { maxHp: result.maxHp } : {}),
      };
      this.pendingHealRequests.get(response.requestId)?.(response);
      this.pendingHealRequests.delete(response.requestId);
    });
    onMessage("character:shield-result", (payload: unknown) => {
      if (typeof payload !== "object" || payload === null) return;
      const result = payload as Record<string, unknown>;
      if (!Number.isSafeInteger(result.requestId) || typeof result.accepted !== "boolean") return;
      const response: ShieldRequestResult = {
        requestId: result.requestId as number,
        accepted: result.accepted,
        ...(typeof result.shield === "number" && Number.isFinite(result.shield) ? { shield: result.shield } : {}),
        ...(typeof result.maxShield === "number" && Number.isFinite(result.maxShield) ? { maxShield: result.maxShield } : {}),
      };
      this.pendingShieldRequests.get(response.requestId)?.(response);
      this.pendingShieldRequests.delete(response.requestId);
    });
    onMessage("pvp:impact", (payload: unknown) => {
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
        ...(typeof value.shieldAbsorbed === "number" && Number.isFinite(value.shieldAbsorbed) ? { shieldAbsorbed: value.shieldAbsorbed } : {}),
        ...(typeof value.hpDamage === "number" && Number.isFinite(value.hpDamage) ? { hpDamage: value.hpDamage } : {}),
        ...(typeof value.shield === "number" && Number.isFinite(value.shield) ? { shield: value.shield } : {}),
        ...(typeof value.hp === "number" && Number.isFinite(value.hp) ? { hp: value.hp } : {}),
      };
      this.pvpListeners.forEach((listener) => listener(event));
    });
    onMessage("pvp:attack", (payload: unknown) => {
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
    onMessage("copper:match", (payload: unknown) => {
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
    onMessage("copper:opponent", (payload: unknown) => {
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
    onMessage("copper:order", (payload: unknown) => {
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
    onMessage("copper:progress", (payload: unknown) => {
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
    onMessage("copper:results", (payload: unknown) => {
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
    onMessage("copper:aborted", (payload: unknown) => {
      if (typeof payload !== "object" || payload === null) return;
      const value = payload as Record<string, unknown>;
      if (typeof value.matchId !== "number" ||
        (value.reason !== "opponent_left" && value.reason !== "station_released" && value.reason !== "disconnect")) return;
      const aborted: CopperMatchAborted = { matchId: value.matchId, reason: value.reason };
      this.copperAbortedListeners.forEach((listener) => listener(aborted));
    });
    onMessage("copper:sync-result", (payload: unknown) => {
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
    onMessage("copper:ready-state", (payload: unknown) => {
      if (typeof payload !== "object" || payload === null) return;
      const value = payload as Record<string, unknown>;
      if (typeof value.sessionId !== "string" || typeof value.ready !== "boolean") return;
      const state: CopperReadyState = { sessionId: value.sessionId, ready: value.ready };
      this.copperReadyListeners.forEach((listener) => listener(state));
    });
    onMessage("enemy:snapshot", (payload: unknown) => {
      if (typeof payload !== "object" || payload === null) return;
      const value = payload as Record<string, unknown>;
      if (typeof value.region !== "string" || !Array.isArray(value.enemies)) return;
      const snapshot: EnemySnapshotMessage = {
        region: value.region,
        enemies: value.enemies as EnemySnapshotMessage["enemies"],
      };
      this.enemySnapshotListeners.forEach((listener) => listener(snapshot));
    });
    onMessage("enemy:hit", (payload: unknown) => {
      if (typeof payload !== "object" || payload === null) return;
      const value = payload as Record<string, unknown>;
      if (typeof value.id !== "string" || typeof value.attackerId !== "string" ||
        typeof value.damage !== "number" || typeof value.killed !== "boolean" ||
        typeof value.x !== "number" || typeof value.y !== "number") return;
      const hit: EnemyHitMessage = {
        id: value.id, attackerId: value.attackerId, damage: value.damage,
        killed: value.killed, x: value.x, y: value.y,
      };
      this.enemyHitListeners.forEach((listener) => listener(hit));
    });
    onMessage("enemy:attack", (payload: unknown) => {
      if (typeof payload !== "object" || payload === null) return;
      const value = payload as Record<string, unknown>;
      if (typeof value.id !== "string" || typeof value.targetId !== "string" ||
        typeof value.damage !== "number" || typeof value.x !== "number" || typeof value.y !== "number") return;
      const attack: EnemyAttackMessage = {
        id: value.id, targetId: value.targetId, damage: value.damage, x: value.x, y: value.y,
        ...(typeof value.shieldAbsorbed === "number" && Number.isFinite(value.shieldAbsorbed) ? { shieldAbsorbed: value.shieldAbsorbed } : {}),
        ...(typeof value.hpDamage === "number" && Number.isFinite(value.hpDamage) ? { hpDamage: value.hpDamage } : {}),
        ...(typeof value.shield === "number" && Number.isFinite(value.shield) ? { shield: value.shield } : {}),
        ...(typeof value.hp === "number" && Number.isFinite(value.hp) ? { hp: value.hp } : {}),
      };
      this.enemyAttackListeners.forEach((listener) => listener(attack));
    });
    onMessage("gale:state", (payload: unknown) => {
      if (typeof payload !== "object" || payload === null) return;
      const value = payload as Record<string, unknown>;
      if (typeof value.encounterId !== "number" || typeof value.phase !== "string" ||
        !Array.isArray(value.participants) || typeof value.serverTime !== "number") return;
      const message: GaleEncounterStateMessage = {
        encounterId: value.encounterId,
        phase: value.phase as GaleEncounterStateMessage["phase"],
        participants: value.participants as GaleEncounterStateMessage["participants"],
        serverTime: value.serverTime,
        phaseEndsAt: typeof value.phaseEndsAt === "number" ? value.phaseEndsAt : null,
      };
      this.galeStateListeners.forEach((listener) => listener(message));
    });
    onMessage("gale:cinematic-begin", (payload: unknown) => {
      if (typeof payload !== "object" || payload === null) return;
      const value = payload as Record<string, unknown>;
      if (typeof value.encounterId !== "number" || typeof value.serverTime !== "number") return;
      const message: GaleCinematicBeginMessage = { encounterId: value.encounterId, serverTime: value.serverTime };
      this.galeCinematicListeners.forEach((listener) => listener(message));
    });
    onMessage("gale:battle-begin", (payload: unknown) => {
      if (typeof payload !== "object" || payload === null) return;
      const value = payload as Record<string, unknown>;
      if (typeof value.encounterId !== "number" || typeof value.startAt !== "number" || typeof value.serverTime !== "number") return;
      const message: GaleBattleBeginMessage = { encounterId: value.encounterId, startAt: value.startAt, serverTime: value.serverTime };
      this.galeBattleListeners.forEach((listener) => listener(message));
    });
    onMessage("gale:victory", (payload: unknown) => {
      if (typeof payload !== "object" || payload === null) return;
      const value = payload as Record<string, unknown>;
      if (typeof value.encounterId !== "number" || typeof value.rewardCoins !== "number") return;
      const message: GaleVictoryMessage = { encounterId: value.encounterId, rewardCoins: value.rewardCoins };
      this.galeVictoryListeners.forEach((listener) => listener(message));
    });
    onMessage("gale:aborted", (payload: unknown) => {
      if (typeof payload !== "object" || payload === null) return;
      const value = payload as Record<string, unknown>;
      if (typeof value.encounterId !== "number" ||
        (value.reason !== "all_left" && value.reason !== "reset")) return;
      const message: GaleEncounterAbortedMessage = { encounterId: value.encounterId, reason: value.reason };
      this.galeAbortedListeners.forEach((listener) => listener(message));
    });
    onMessage("gale:sync-result", (payload: unknown) => {
      if (typeof payload !== "object" || payload === null) return;
      const value = payload as Record<string, unknown>;
      if (typeof value.active !== "boolean") return;
      const message: GaleSyncResultMessage = {
        active: value.active,
        ...(value.state && typeof value.state === "object" ? { state: value.state as GaleEncounterStateMessage } : {}),
      };
      this.galeSyncListeners.forEach((listener) => listener(message));
    });
    room.onLeave((code, reason) => {
      if (this.room !== room) return;
      this.room = null;
      this.ownSessionId = null;
      this.lastServerHealth = null;
      this.resolvePendingClaims(false);
      this.resolvePendingTravel(false);
      this.resolvePendingHeals(false);
      this.resolvePendingShields(false);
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

  private resolvePendingHeals(accepted: boolean): void {
    for (const [requestId, resolve] of this.pendingHealRequests) {
      resolve({ requestId, accepted });
    }
    this.pendingHealRequests.clear();
  }

  private resolvePendingShields(accepted: boolean): void {
    for (const [requestId, resolve] of this.pendingShieldRequests) {
      resolve({ requestId, accepted });
    }
    this.pendingShieldRequests.clear();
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
