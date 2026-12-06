import assert from "node:assert/strict";
import { Server } from "@colyseus/core";
import { Client } from "@colyseus/sdk";
import { WebSocketTransport } from "@colyseus/ws-transport";
import { test } from "node:test";
import { MossvaleRoom, reconcileTravelHp, duplicateSpawnPosition, getEnemyStats, isValidEnemyStats, computeShieldedDamage } from "../src/rooms/MossvaleRoom.js";
import { PVP_WEAPON_RULES } from "../src/rooms/PvpRules.js";
import { COPPER_LADLE_STATION_APPROACHES } from "../../shared/src/multiplayer.js";
import { WORLD_BOUNDS, getRegionObstacles } from "../../shared/src/worldCollision.js";
import { GALE_ENCOUNTER_SPAWNS, isBossKind, MOSSVALE_ENEMY_SPAWNS, WHISPERING_HOLLOW_ENEMY_SPAWNS, ECHOING_DEPTHS_ENEMY_SPAWNS, LOWHARBOR_ENEMY_SPAWNS } from "../../shared/src/enemies.js";

test("Mossvale rooms sync validated movement, cap at four, and clean up leavers", async () => {
  const transport = new WebSocketTransport();
  const server = new Server({ transport, greet: false, gracefullyShutdown: false });
  server.define("mossvale", MossvaleRoom);
  await server.listen(0, "127.0.0.1");
  const address = transport.server?.address();
  assert.ok(address !== undefined && address !== null && typeof address !== "string");
  const client = new Client(`http://127.0.0.1:${address.port}`);
  const rooms = [];

  try {
    const host = await client.create("mossvale", { name: "Avery", appearanceId: "fern" });
    rooms.push(host);
    const guest = await client.joinById(host.roomId, { name: "River", appearanceId: "clay" });
    rooms.push(guest);
    const third = await client.joinById(host.roomId, { name: "Jun", appearanceId: "river" });
    rooms.push(third);
    const fourth = await client.joinById(host.roomId, { name: "Moss", appearanceId: "heather" });
    rooms.push(fourth);

    await waitFor(() => host.state.players.size === 4 && guest.state.players.size === 4);
    const initialX = host.state.players.get(guest.sessionId)?.x;
    assert.equal(host.state.players.get(guest.sessionId)?.name, "River");
    assert.equal(host.state.players.get(guest.sessionId)?.appearanceId, "clay");

    guest.send("input", { x: 1, y: 0, sprint: false, facing: "east" });
    await waitFor(() => (host.state.players.get(guest.sessionId)?.x ?? initialX) > (initialX ?? 0) + 3);

    const beforeInvalidInput = host.state.players.get(guest.sessionId)?.x;
    guest.send("input", { x: 99, y: 0, sprint: true, facing: "east" });
    await new Promise((resolve) => setTimeout(resolve, 140));
    assert.ok((host.state.players.get(guest.sessionId)?.x ?? 0) < (beforeInvalidInput ?? 0) + 25);

    const claimStation = (room: typeof host, requestId: number, stationId: number): Promise<boolean> =>
      new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error("Station claim timed out.")), 1_000);
        room.onMessage("copper:claim-result", (payload: unknown) => {
          if (typeof payload !== "object" || payload === null ||
            (payload as Record<string, unknown>).requestId !== requestId) return;
          clearTimeout(timeout);
          resolve((payload as Record<string, unknown>).accepted === true);
        });
        room.send("copper:claim", { stationId, requestId });
      });
    assert.equal(await claimStation(host, 0, 0), false);
    // The Copper Ladle deck is walled on the west; enter via the south gap and
    // approach each station from the west of its prep bay.
    const deckVia = (target: { readonly x: number; readonly y: number }) => [
      { x: target.x, y: 650 },
      { x: target.x, y: 500 },
      { x: target.x - 70, y: 500 },
      { x: target.x - 70, y: target.y },
      { x: target.x, y: target.y },
    ];
    await Promise.all([
      moveToStation(host, host.sessionId, COPPER_LADLE_STATION_APPROACHES[0], deckVia(COPPER_LADLE_STATION_APPROACHES[0])),
      moveToStation(guest, guest.sessionId, COPPER_LADLE_STATION_APPROACHES[1], deckVia(COPPER_LADLE_STATION_APPROACHES[1])),
      moveToStation(third, third.sessionId, COPPER_LADLE_STATION_APPROACHES[2], deckVia(COPPER_LADLE_STATION_APPROACHES[2])),
      moveToStation(fourth, fourth.sessionId, COPPER_LADLE_STATION_APPROACHES[3], deckVia(COPPER_LADLE_STATION_APPROACHES[3])),
    ]);
    assert.equal(await claimStation(host, 1, 0), true);
    assert.equal(await claimStation(guest, 2, 0), false);
    assert.equal(await claimStation(guest, 3, 1), true);
    assert.equal(await claimStation(third, 4, 2), true);
    assert.equal(await claimStation(fourth, 5, 3), true);
    await waitFor(() =>
      host.state.players.get(host.sessionId)?.copperStation === 0 &&
      host.state.players.get(guest.sessionId)?.copperStation === 1 &&
      host.state.players.get(third.sessionId)?.copperStation === 2 &&
      host.state.players.get(fourth.sessionId)?.copperStation === 3);
    host.send("copper:release");
    await waitFor(() => host.state.players.get(host.sessionId)?.copperStation === -1);
    assert.equal(await claimStation(host, 6, 0), true);

    await assert.rejects(client.joinById(host.roomId, { name: "Extra" }));
    assert.equal(host.state.players.size, 4);

    await fourth.leave();
    rooms.splice(rooms.indexOf(fourth), 1);
    await waitFor(() => host.state.players.size === 3);
  } finally {
    await Promise.all(rooms.map((room) => room.leave()));
    await server.gracefullyShutdown(false);
  }
});

test("competitive cook-off broadcasts ready state and restores the match on sync", async () => {
  const transport = new WebSocketTransport();
  const server = new Server({ transport, greet: false, gracefullyShutdown: false });
  server.define("mossvale", MossvaleRoom);
  await server.listen(0, "127.0.0.1");
  const address = transport.server?.address();
  assert.ok(address !== undefined && address !== null && typeof address !== "string");
  const client = new Client(`http://127.0.0.1:${address.port}`);
  const rooms = [];

  try {
    const host = await client.create("mossvale", { name: "Avery", appearanceId: "moss-green" });
    rooms.push(host);
    const guest = await client.joinById(host.roomId, { name: "River", appearanceId: "copper-red" });
    rooms.push(guest);

    await waitFor(() => host.state.players.size === 2 && guest.state.players.size === 2);
    // The Copper Ladle deck is walled on the west (x≈1188); enter from the south
    // gap (y≈536, x 1326–1634) via a waypoint, then approach the station.
    await moveVia(host, host.sessionId, [
      { x: 1360, y: 650 },
      { x: 1360, y: 500 },
      { x: 1290, y: 500 },
      { x: 1290, y: 382 },
      COPPER_LADLE_STATION_APPROACHES[0],
    ]);
    await moveVia(guest, guest.sessionId, [
      { x: 1600, y: 650 },
      { x: 1600, y: 500 },
      { x: 1500, y: 500 },
      { x: 1500, y: 382 },
      COPPER_LADLE_STATION_APPROACHES[1],
    ]);
    assert.equal(await claimStation(host, 0, 0), true);
    assert.equal(await claimStation(guest, 1, 1), true);
    await waitFor(() =>
      host.state.players.get(host.sessionId)?.copperStation === 0 &&
      host.state.players.get(guest.sessionId)?.copperStation === 1);

    const readyState = new Promise<{ sessionId: string; ready: boolean }>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error("Ready-state broadcast timed out.")), 1_500);
      guest.onMessage("copper:ready-state", (payload: unknown) => {
        if (typeof payload !== "object" || payload === null) return;
        const value = payload as Record<string, unknown>;
        if (value.sessionId !== host.sessionId) return;
        clearTimeout(timeout);
        resolve({ sessionId: value.sessionId as string, ready: value.ready as boolean });
      });
    });

    const hostMatch = waitForMessage<{ matchId: number; phase: string }>(host, "copper:match");
    const guestMatch = waitForMessage<{ matchId: number; phase: string }>(guest, "copper:match");

    host.send("copper:ready", { ready: true });
    const state = await readyState;
    assert.equal(state.ready, true);

    guest.send("copper:ready", { ready: true });
    const [hostState, guestState] = await Promise.all([hostMatch, guestMatch]);
    assert.equal(hostState.phase, "countdown");
    assert.equal(guestState.phase, "countdown");
    assert.equal(hostState.matchId, guestState.matchId);

    // Reopening the interface re-requests sync; the server still owns the match.
    const syncResult = new Promise<{ active: boolean; matchId?: number }>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error("Sync result timed out.")), 1_500);
      host.onMessage("copper:sync-result", (payload: unknown) => {
        if (typeof payload !== "object" || payload === null) return;
        const value = payload as Record<string, unknown>;
        clearTimeout(timeout);
        const match = (value.match ?? undefined) as { matchId?: number } | undefined;
        resolve({ active: value.active === true, matchId: match?.matchId });
      });
    });
    host.send("copper:sync");
    const synced = await syncResult;
    assert.equal(synced.active, true);
    assert.equal(synced.matchId, hostState.matchId);
  } finally {
    await Promise.all(rooms.map((room) => room.leave()));
    await server.gracefullyShutdown(false);
  }
});

test("Whispering Hollow is a server-backed region gated by the eastern sign", async () => {
  // Pure region model: Hollow has its own bounds and (client-authoritative) empty
  // server obstacle list so valid Hollow movement is not rejected.
  assert.deepEqual(WORLD_BOUNDS.whispering_hollow, { width: 1280, height: 832 });
  assert.deepEqual(getRegionObstacles("whispering_hollow"), []);

  const transport = new WebSocketTransport();
  const server = new Server({ transport, greet: false, gracefullyShutdown: false });
  server.define("mossvale", MossvaleRoom);
  await server.listen(0, "127.0.0.1");
  const address = transport.server?.address();
  assert.ok(address !== undefined && address !== null && typeof address !== "string");
  const client = new Client(`http://127.0.0.1:${address.port}`);
  const rooms = [];

  try {
    const host = await client.create("mossvale", { name: "Avery", appearanceId: "moss-green" });
    rooms.push(host);
    await waitFor(() => (host.state?.players?.size ?? 0) === 1);
    const hostId = host.sessionId;

    // Far from the eastern sign, the server must reject the Hollow transition and
    // keep the player in Mossvale (no premature/mismatched region change).
    const rejected = await travelTo(host, 1, "whispering_hollow");
    assert.equal(rejected.accepted, false);
    assert.equal(host.state.players.get(hostId)?.region, "mossvale");
  } finally {
    await Promise.all(rooms.map((room) => room.leave()));
    await server.gracefullyShutdown(false);
  }
});

test("multiplayer shares authoritative enemies and doubles ordinary population", async () => {
  const transport = new WebSocketTransport();
  const server = new Server({ transport, greet: false, gracefullyShutdown: false });
  server.define("mossvale", MossvaleRoom);
  await server.listen(0, "127.0.0.1");
  const address = transport.server?.address();
  assert.ok(address !== undefined && address !== null && typeof address !== "string");
  const client = new Client(`http://127.0.0.1:${address.port}`);
  const rooms = [];

  try {
    const host = await client.create("mossvale", { name: "Avery", appearanceId: "fern" });
    rooms.push(host);
    const base = await waitSnapshot(host, (snapshot) => snapshot.enemies.length === 8);
    assert.equal(base.enemies.length, 8, "solo population is the base set");

    const guest = await client.joinById(host.roomId, { name: "River", appearanceId: "clay" });
    rooms.push(guest);
    const [hostSnap, guestSnap] = await Promise.all([
      waitSnapshot(host, (snapshot) => snapshot.enemies.length === 16),
      waitSnapshot(guest, (snapshot) => snapshot.enemies.length === 16),
    ]);
    // Both clients render the same authoritative enemy ids (no client copies).
    assert.deepEqual(
      hostSnap.enemies.map((enemy) => enemy.id).sort(),
      guestSnap.enemies.map((enemy) => enemy.id).sort(),
    );

    // A far, out-of-range attack is rejected server-side; shared HP is unchanged.
    const target = hostSnap.enemies[0]!;
    const before = target.hp;
    const next = nextSnapshot(host);
    host.send("combat:enemy-attack", { enemyId: target.id, ability: false });
    const after = await next;
    assert.equal(after.enemies.find((enemy) => enemy.id === target.id)?.hp, before);

    // An attack against a non-existent enemy id must not mutate any enemy HP.
    // Force a fresh snapshot with a (rejected) out-of-range attack afterward and
    // confirm every enemy's HP is identical to the prior snapshot.
    host.send("combat:enemy-attack", { enemyId: "does-not-exist", ability: false });
    await new Promise((resolve) => setTimeout(resolve, 120));
    const forced = nextSnapshot(host);
    host.send("combat:enemy-attack", { enemyId: target.id, ability: false });
    const afterBogus = await forced;
    const hpAfter = new Map(after.enemies.map((enemy) => [enemy.id, enemy.hp]));
    for (const enemy of afterBogus.enemies) {
      assert.equal(enemy.hp, hpAfter.get(enemy.id), `enemy ${enemy.id} HP unchanged by bogus id`);
    }
  } finally {
    await Promise.all(rooms.map((room) => room.leave()));
    await server.gracefullyShutdown(false);
  }
});

function waitFor(assertion: () => boolean, timeoutMs = 1500, label = "condition"): Promise<void> {
  return new Promise((resolve, reject) => {
    const startedAt = Date.now();
    const poll = (): void => {
      if (assertion()) {
        resolve();
      } else if (Date.now() - startedAt >= timeoutMs) {
        reject(new Error(`Timed out waiting for ${label}.`));
      } else {
        setTimeout(poll, 20);
      }
    };
    poll();
  });
}

async function moveToStation(
  room: Awaited<ReturnType<Client["create"]>>,
  sessionId: string,
  target: { readonly x: number; readonly y: number },
  via: readonly { readonly x: number; readonly y: number }[] = [],
): Promise<void> {
  for (const waypoint of via) await moveToStation(room, sessionId, waypoint);
  for (let tick = 0; tick < 160; tick++) {
    const player = room.state.players.get(sessionId);
    assert.ok(player !== undefined);
    const dx = target.x - player.x;
    const dy = target.y - player.y;
    const distance = Math.hypot(dx, dy);
    if (distance <= 48) break;
    const length = Math.max(1, distance);
    const x = dx / length;
    const y = dy / length;
    room.send("input", {
      x,
      y,
      sprint: true,
      facing: Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? "west" : "east") : (dy < 0 ? "north" : "south"),
    });
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  room.send("input", { x: 0, y: 0, sprint: false, facing: "south" });
  await new Promise((resolve) => setTimeout(resolve, 70));
  const player = room.state.players.get(sessionId);
  assert.ok(player !== undefined);
  const remaining = Math.hypot(player.x - target.x, player.y - target.y);
  assert.ok(remaining <= 88, `station approach not reached: remaining=${remaining.toFixed(1)} at (${player.x.toFixed(1)}, ${player.y.toFixed(1)}) target (${target.x}, ${target.y})`);
}

async function moveVia(
  room: Awaited<ReturnType<Client["create"]>>,
  sessionId: string,
  waypoints: readonly { readonly x: number; readonly y: number }[],
): Promise<void> {
  for (const waypoint of waypoints) await moveToStation(room, sessionId, waypoint);
}

function travelTo(
  room: Awaited<ReturnType<Client["create"]>>,
  requestId: number,
  destination: "mossvale" | "lowharbor" | "whispering_hollow",
): Promise<{ accepted: boolean; region?: string; x?: number; y?: number }> {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error("Region travel timed out.")), 1_500);
    room.onMessage("region:travel-result", (payload: unknown) => {
      if (typeof payload !== "object" || payload === null) return;
      const value = payload as Record<string, unknown>;
      if (value.requestId !== requestId) return;
      clearTimeout(timeout);
      resolve({
        accepted: value.accepted === true,
        ...(typeof value.region === "string" ? { region: value.region } : {}),
        ...(typeof value.x === "number" ? { x: value.x } : {}),
        ...(typeof value.y === "number" ? { y: value.y } : {}),
      });
    });
    room.send("region:travel", { requestId, destination });
  });
}

function claimStation(
  room: Awaited<ReturnType<Client["create"]>>,
  requestId: number,
  stationId: number,
): Promise<boolean> {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error("Station claim timed out.")), 1_000);
    room.onMessage("copper:claim-result", (payload: unknown) => {
      if (typeof payload !== "object" || payload === null) return;
      if ((payload as Record<string, unknown>).requestId !== requestId) return;
      clearTimeout(timeout);
      resolve((payload as Record<string, unknown>).accepted === true);
    });
    room.send("copper:claim", { stationId, requestId });
  });
}

function waitForMessage<T>(
  room: Awaited<ReturnType<Client["create"]>>,
  type: string,
  timeoutMs = 1_500,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error(`Timed out waiting for ${type}.`)), timeoutMs);
    room.onMessage(type, (payload: unknown) => {
      clearTimeout(timeout);
      resolve(payload as T);
    });
  });
}

type HealResultMessage = { readonly requestId: number; readonly accepted: boolean; readonly hp?: number; readonly maxHp?: number };

function healRequest(
  room: Awaited<ReturnType<Client["create"]>>,
  requestId: number,
  amount: number,
): Promise<HealResultMessage> {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error("Heal result timed out.")), 1_500);
    room.onMessage("character:heal-result", (payload: unknown) => {
      if (typeof payload !== "object" || payload === null) return;
      const result = payload as Record<string, unknown>;
      if (result.requestId !== requestId) return;
      clearTimeout(timeout);
      resolve(result as HealResultMessage);
    });
    room.send("character:heal", { amount, requestId });
  });
}

type SnapshotEnemy = { readonly id: string; readonly hp: number };
type EnemySnapshot = { readonly region: string; readonly enemies: readonly SnapshotEnemy[] };

function waitSnapshot(
  room: Awaited<ReturnType<Client["create"]>>,
  predicate: (snapshot: EnemySnapshot) => boolean,
  timeoutMs = 2000,
): Promise<EnemySnapshot> {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error("Enemy snapshot timed out.")), timeoutMs);
    room.onMessage("enemy:snapshot", (payload: unknown) => {
      const snapshot = payload as EnemySnapshot;
      if (!predicate(snapshot)) return;
      clearTimeout(timeout);
      resolve(snapshot);
    });
  });
}

function nextSnapshot(
  room: Awaited<ReturnType<Client["create"]>>,
  timeoutMs = 1500,
): Promise<EnemySnapshot> {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error("Next enemy snapshot timed out.")), timeoutMs);
    room.onMessage("enemy:snapshot", (payload: unknown) => {
      clearTimeout(timeout);
      resolve(payload as EnemySnapshot);
    });
  });
}

test("Gale Keeper finale composition is one boss plus four distinct supports", () => {
  assert.equal(GALE_ENCOUNTER_SPAWNS.length, 5, "five hostiles total");
  const bosses = GALE_ENCOUNTER_SPAWNS.filter((spawn) => isBossKind(spawn.kind));
  assert.equal(bosses.length, 1, "exactly one shared boss");
  assert.equal(bosses[0]!.id, "gale-keeper-replay");
  const counts = new Map<string, number>();
  for (const spawn of GALE_ENCOUNTER_SPAWNS) {
    if (isBossKind(spawn.kind)) continue;
    counts.set(spawn.kind, (counts.get(spawn.kind) ?? 0) + 1);
  }
  assert.equal(counts.get("echo_skirmisher"), 1);
  assert.equal(counts.get("cave_bat"), 1);
  assert.equal(counts.get("echo_guardian"), 1);
  assert.equal(counts.get("echo_archivist"), 1);
});

test("gale:start is rejected away from the Stormspire portal", async () => {
  const transport = new WebSocketTransport();
  const server = new Server({ transport, greet: false, gracefullyShutdown: false });
  server.define("mossvale", MossvaleRoom);
  await server.listen(0, "127.0.0.1");
  const address = transport.server?.address();
  assert.ok(address !== undefined && address !== null && typeof address !== "string");
  const client = new Client(`http://127.0.0.1:${address.port}`);
  const rooms = [];

  try {
    const host = await client.create("mossvale", { name: "Avery", appearanceId: "fern" });
    rooms.push(host);
    const base = await waitSnapshot(host, (snapshot) => snapshot.enemies.length === 8);
    // The host is in Mossvale, far from the Lowharbor portal: the start is a no-op.
    host.send("gale:start", {});
    const after = await nextSnapshot(host);
    assert.equal(after.enemies.length, base.enemies.length, "no encounter enemies spawned");
    assert.equal(host.state.players.get(host.sessionId)?.region, "mossvale");
  } finally {
    await Promise.all(rooms.map((room) => room.leave()));
    await server.gracefullyShutdown(false);
  }
});

test("character:heal is authoritative, per-player, clamped, and rate-limited", async () => {
  const transport = new WebSocketTransport();
  const server = new Server({ transport, greet: false, gracefullyShutdown: false });
  server.define("mossvale", MossvaleRoom);
  await server.listen(0, "127.0.0.1");
  const address = transport.server?.address();
  assert.ok(address !== undefined && address !== null && typeof address !== "string");
  const client = new Client(`http://127.0.0.1:${address.port}`);
  const rooms = [];

  try {
    const host = await client.create("mossvale", { name: "Avery", appearanceId: "fern" });
    rooms.push(host);
    const guest = await client.joinById(host.roomId, { name: "River", appearanceId: "clay" });
    rooms.push(guest);
    await waitFor(() => (host.state.players.size ?? 0) === 2 && (guest.state.players.size ?? 0) === 2, 1500, "two players");
    const hostId = host.sessionId;
    const guestId = guest.sessionId;

    // Damage the host via the health-report channel (server clamps to <= current).
    host.send("character:health-report", { hp: 40 });
    await waitFor(() => host.state.players.get(hostId)?.hp === 40, 1500, "host damaged to 40");
    const guestHpBefore = guest.state.players.get(guestId)?.hp;

    // A single heal request restores the host only, never the other player.
    host.send("character:heal", { amount: 30 });
    await waitFor(() => host.state.players.get(hostId)?.hp === 70, 1500, "host healed to 70");
    assert.equal(host.state.players.get(hostId)?.hp, 70, "host healed by requested amount");
    assert.equal(guest.state.players.get(guestId)?.hp, guestHpBefore, "guest HP is untouched");

    // An immediate second request is rate-limited (no further healing).
    host.send("character:heal", { amount: 30 });
    await new Promise((resolve) => setTimeout(resolve, 120));
    assert.equal(host.state.players.get(hostId)?.hp, 70, "rate-limited heal is ignored");

    // After the rate-limit window, healing clamps at maxHp and never overshoots.
    // The server rejects amounts above 200 as an anti-exploit guard, so use the
    // largest accepted amount; it still clamps the 70 HP host up to the 100 cap.
    await new Promise((resolve) => setTimeout(resolve, 220));
    host.send("character:heal", { amount: 200 });
    await waitFor(() => host.state.players.get(hostId)?.hp === 100, 1500, "heal clamps to maxHp");
    assert.equal(host.state.players.get(hostId)?.hp, 100, "heal clamps to maxHp");
  } finally {
    await Promise.all(rooms.map((room) => room.leave()));
    await server.gracefullyShutdown(false);
  }
});

test("character:heal acknowledges acceptance and rejection per request id", async () => {
  const transport = new WebSocketTransport();
  const server = new Server({ transport, greet: false, gracefullyShutdown: false });
  server.define("mossvale", MossvaleRoom);
  await server.listen(0, "127.0.0.1");
  const address = transport.server?.address();
  assert.ok(address !== undefined && address !== null && typeof address !== "string");
  const client = new Client(`http://127.0.0.1:${address.port}`);
  const rooms = [];

  try {
    const host = await client.create("mossvale", { name: "Avery", appearanceId: "fern" });
    rooms.push(host);
    await waitFor(() => (host.state?.players?.size ?? 0) === 1, 1500, "one player");
    const hostId = host.sessionId;

    host.send("character:health-report", { hp: 40 });
    await waitFor(() => host.state.players.get(hostId)?.hp === 40, 1500, "host damaged to 40");

    // Accepted request heals and is acknowledged with the authoritative HP.
    const accepted = await healRequest(host, 1, 30);
    assert.equal(accepted.accepted, true, "accepted heal acknowledged");
    assert.equal(accepted.hp, 70, "acknowledged hp reflects the heal");
    await waitFor(() => host.state.players.get(hostId)?.hp === 70, 1500, "replica shows 70");

    // A request inside the rate-limit window is rejected; HP is unchanged so the
    // client keeps the salve.
    const rateLimited = await healRequest(host, 2, 30);
    assert.equal(rateLimited.accepted, false, "rate-limited heal rejected");
    assert.equal(host.state.players.get(hostId)?.hp, 70, "rejected heal does not change hp");

    // An out-of-range amount is rejected and does not consume the rate-limit slot.
    await new Promise((resolve) => setTimeout(resolve, 220));
    const invalid = await healRequest(host, 3, 999);
    assert.equal(invalid.accepted, false, "invalid amount rejected");

    // After the window a valid request heals up to the cap.
    const toFull = await healRequest(host, 4, 30);
    assert.equal(toFull.accepted, true, "valid heal accepted");
    await waitFor(() => host.state.players.get(hostId)?.hp === 100, 1500, "replica shows 100");

    // At full HP a further request is rejected (item preserved client-side).
    await new Promise((resolve) => setTimeout(resolve, 220));
    const atFull = await healRequest(host, 5, 30);
    assert.equal(atFull.accepted, false, "heal at full hp rejected");
    assert.equal(host.state.players.get(hostId)?.hp, 100, "hp stays at max");
  } finally {
    await Promise.all(rooms.map((room) => room.leave()));
    await server.gracefullyShutdown(false);
  }
});

test("reconcileTravelHp preserves HP across transitions and never heals", () => {
  // Depleted HP is preserved when the client reports a lower value.
  assert.equal(reconcileTravelHp(80, 100, 50), 50);
  // A higher incoming value never heals above the authoritative server HP.
  assert.equal(reconcileTravelHp(50, 100, 80), 50);
  assert.equal(reconcileTravelHp(100, 100, 40), 40);
  // Zero HP is preserved (no accidental heal or revive during travel).
  assert.equal(reconcileTravelHp(80, 100, 0), 0);
  // Max HP stays at the cap.
  assert.equal(reconcileTravelHp(100, 100, 100), 100);
  // Invalid or excessive incoming values are ignored; server HP is kept and the
  // result always stays within [0, maxHp].
  assert.equal(reconcileTravelHp(80, 100, -1), 80);
  assert.equal(reconcileTravelHp(80, 100, 150), 80);
  assert.equal(reconcileTravelHp(80, 100, 12.5), 80);
  assert.equal(reconcileTravelHp(80, 100, "50"), 80);
  assert.equal(reconcileTravelHp(80, 100, undefined), 80);
  assert.equal(reconcileTravelHp(80, 100, null), 80);
});

test("multiplayer duplicate spawns are separated and stay on walkable terrain", () => {
  const regions = [
    ["mossvale", MOSSVALE_ENEMY_SPAWNS],
    ["whispering_hollow", WHISPERING_HOLLOW_ENEMY_SPAWNS],
    ["echoing_depths", ECHOING_DEPTHS_ENEMY_SPAWNS],
    ["lowharbor", LOWHARBOR_ENEMY_SPAWNS],
  ] as const;
  for (const [region, spawns] of regions) {
    const obstacles = getRegionObstacles(region);
    for (const spawn of spawns) {
      if (isBossKind(spawn.kind)) continue;
      // Conservative body half-extent (largest non-boss tier) for overlap checks.
      const pos = duplicateSpawnPosition(region, spawn.x, spawn.y, 20);
      if (pos === null) continue; // no safe position -> duplicate is skipped
      const dist = Math.hypot(pos.x - spawn.x, pos.y - spawn.y);
      assert.ok(dist >= 44, `${spawn.id} duplicate is separated (${dist.toFixed(1)}px)`);
      for (const o of obstacles) {
        const minX = o.x - o.width / 2;
        const maxX = o.x + o.width / 2;
        const minY = o.y - o.height / 2;
        const maxY = o.y + o.height / 2;
        const overlap = pos.x + 20 > minX && pos.x - 20 < maxX && pos.y + 20 > minY && pos.y - 20 < maxY;
        assert.equal(overlap, false, `${spawn.id} duplicate is clear of obstacles`);
      }
    }
  }
});

test("duplicateSpawnPosition returns null when no safe position exists (no overlap fallback)", () => {
  // A body larger than the region forces every candidate out of bounds, so no
  // safe duplicate position exists. The function must return null (callers skip
  // the duplicate) rather than falling back to the original spawn and overlapping.
  const blocked = duplicateSpawnPosition("mossvale", 1000, 1000, 100000);
  assert.equal(blocked, null, "no safe position -> null, not the base spawn");

  // A normal enemy still gets a separated position (algorithm unchanged).
  const spawn = MOSSVALE_ENEMY_SPAWNS[0]!;
  const ok = duplicateSpawnPosition("mossvale", spawn.x, spawn.y, 16);
  assert.ok(ok !== null, "normal spawn yields a duplicate position");
  if (ok !== null) {
    assert.ok(Math.hypot(ok.x - spawn.x, ok.y - spawn.y) >= 44, "normal duplicate is separated");
  }
});

test("enemy stat and weapon lookups reject invalid data safely", () => {
  // Unknown enemy kind resolves to null so addEnemy never spawns a broken enemy.
  assert.equal(getEnemyStats("not-a-real-kind" as never), null);
  // Stats validity predicate rejects non-finite / non-positive HP and bad shapes.
  assert.equal(isValidEnemyStats({ maxHp: 100 }), true);
  assert.equal(isValidEnemyStats({ maxHp: 0 }), false);
  assert.equal(isValidEnemyStats({ maxHp: -5 }), false);
  assert.equal(isValidEnemyStats({ maxHp: Number.NaN }), false);
  assert.equal(isValidEnemyStats({ maxHp: Number.POSITIVE_INFINITY }), false);
  assert.equal(isValidEnemyStats({}), false);
  assert.equal(isValidEnemyStats(null), false);
  // A real kind still resolves to valid stats with positive HP (unchanged).
  const kind = MOSSVALE_ENEMY_SPAWNS[0]!.kind;
  const stats = getEnemyStats(kind);
  assert.ok(stats !== null && stats.maxHp > 0, "valid kind has positive maxHp");
  // Weapon lookup: the fallback weapon exists; an unknown id is undefined so the
  // attack handler's guard rejects it without crashing.
  assert.ok(PVP_WEAPON_RULES.ashwood_staff !== undefined, "ashwood_staff fallback present");
  assert.equal(PVP_WEAPON_RULES["__missing_weapon__"], undefined, "unknown weapon is undefined");
});

test("enemy snapshots are broadcast only for regions with a connected player", async () => {
  const transport = new WebSocketTransport();
  const server = new Server({ transport, greet: false, gracefullyShutdown: false });
  server.define("mossvale", MossvaleRoom);
  await server.listen(0, "127.0.0.1");
  const address = transport.server?.address();
  assert.ok(address !== undefined && address !== null && typeof address !== "string");
  const client = new Client(`http://127.0.0.1:${address.port}`);
  const rooms = [];

  try {
    const host = await client.create("mossvale", { name: "Avery", appearanceId: "fern" });
    rooms.push(host);
    await waitFor(() => (host.state?.players?.size ?? 0) === 1, 1500, "one player");

    // Collect snapshot regions over several snapshot intervals. The player is in
    // mossvale only, so empty regions must never be snapshotted.
    const seen = new Set<string>();
    host.onMessage("enemy:snapshot", (payload: unknown) => {
      if (typeof payload !== "object" || payload === null) return;
      const region = (payload as Record<string, unknown>).region;
      if (typeof region === "string") seen.add(region);
    });
    await new Promise((resolve) => setTimeout(resolve, 350));

    assert.ok(seen.has("mossvale"), "occupied region is snapshotted");
    assert.equal(seen.has("lowharbor"), false, "empty lowharbor not snapshotted");
    assert.equal(seen.has("whispering_hollow"), false, "empty whispering_hollow not snapshotted");
    assert.equal(seen.has("echoing_depths"), false, "empty echoing_depths not snapshotted");
  } finally {
    await Promise.all(rooms.map((room) => room.leave()));
    await server.gracefullyShutdown(false);
  }
});

test("players start with zero shield and authoritative shield syncs without changing hp", async () => {
  const transport = new WebSocketTransport();
  const server = new Server({ transport, greet: false, gracefullyShutdown: false });
  let roomRef: MossvaleRoom | null = null;
  class CapturingRoom extends MossvaleRoom {
    override onCreate(): void {
      super.onCreate();
      roomRef = this;
    }
  }
  server.define("mossvale", CapturingRoom);
  await server.listen(0, "127.0.0.1");
  const address = transport.server?.address();
  assert.ok(address !== undefined && address !== null && typeof address !== "string");
  const client = new Client(`http://127.0.0.1:${address.port}`);
  const rooms = [];

  try {
    const host = await client.create("mossvale", { name: "Avery", appearanceId: "fern" });
    rooms.push(host);
    await waitFor(() => (host.state?.players?.size ?? 0) === 1, 1500, "one player");

    const self = host.state.players.get(host.sessionId);
    assert.ok(self !== undefined);
    // New players default to zero shield/maxShield; HP is untouched.
    assert.equal(self.shield, 0, "new player starts with zero shield");
    assert.equal(self.maxShield, 0, "new player starts with zero max shield");
    assert.equal(self.maxHp, 100, "max hp unchanged at 100");
    assert.ok(self.hp > 0, "hp is initialized positive");

    // Authoritative shield values propagate to the synced state. There is no
    // client message that writes shield, so this only mutates server-side.
    const serverPlayer = roomRef!.state.players.get(host.sessionId);
    assert.ok(serverPlayer !== undefined);
    const hpBefore = serverPlayer.hp;
    serverPlayer.maxShield = 40;
    serverPlayer.shield = 25;

    await waitFor(() => (host.state.players.get(host.sessionId)?.shield ?? 0) === 25, 1500, "shield synced");
    const synced = host.state.players.get(host.sessionId);
    assert.equal(synced?.maxShield, 40, "max shield synced");
    assert.equal(synced?.shield, 25, "shield synced");
    assert.equal(synced?.hp, hpBefore, "hp unchanged by shield sync");
    assert.equal(synced?.maxHp, 100, "max hp unchanged by shield sync");
  } finally {
    await Promise.all(rooms.map((room) => room.leave()));
    await server.gracefullyShutdown(false);
  }
});

test("computeShieldedDamage absorbs with shield first and never goes negative", () => {
  // Full absorption: shield decreases, HP untouched.
  assert.deepEqual(computeShieldedDamage(50, 30), {
    shieldAbsorbed: 30, hpDamage: 0, remainingShield: 20,
  });
  // Partial absorption: shield hits zero, remainder reduces HP.
  assert.deepEqual(computeShieldedDamage(20, 50), {
    shieldAbsorbed: 20, hpDamage: 30, remainingShield: 0,
  });
  // No shield: identical to the previous direct-HP behaviour.
  assert.deepEqual(computeShieldedDamage(0, 45), {
    shieldAbsorbed: 0, hpDamage: 45, remainingShield: 0,
  });
  // Shield never becomes negative, even with non-finite/negative inputs.
  assert.deepEqual(computeShieldedDamage(-10, 5), {
    shieldAbsorbed: 0, hpDamage: 5, remainingShield: 0,
  });
  assert.equal(computeShieldedDamage(Number.NaN, 5).remainingShield, 0);
  // Shield depletion alone never produces HP damage (cannot kill).
  assert.equal(computeShieldedDamage(10, 10).hpDamage, 0);
});

test("PvE enemy hits apply shield-first damage and broadcast an accurate split", async () => {
  const transport = new WebSocketTransport();
  const server = new Server({ transport, greet: false, gracefullyShutdown: false });
  let roomRef: MossvaleRoom | null = null;
  class CapturingRoom extends MossvaleRoom {
    override onCreate(): void { super.onCreate(); roomRef = this; }
  }
  server.define("mossvale", CapturingRoom);
  await server.listen(0, "127.0.0.1");
  const address = transport.server?.address();
  assert.ok(address !== undefined && address !== null && typeof address !== "string");
  const client = new Client(`http://127.0.0.1:${address.port}`);
  const rooms = [];

  try {
    const host = await client.create("mossvale", { name: "Avery", appearanceId: "fern" });
    rooms.push(host);
    await waitFor(() => (host.state?.players?.size ?? 0) === 1, 1500, "one player");

    const attacks: Array<Record<string, unknown>> = [];
    host.onMessage("enemy:attack", (payload: unknown) => {
      if (typeof payload === "object" && payload !== null) attacks.push(payload as Record<string, unknown>);
    });

    const serverPlayer = roomRef!.state.players.get(host.sessionId);
    assert.ok(serverPlayer !== undefined);
    serverPlayer.region = "mossvale";
    serverPlayer.hp = 100;
    serverPlayer.maxHp = 100;
    serverPlayer.maxShield = 50;
    serverPlayer.shield = 50;
    const enemy = { id: "e1", region: "mossvale", x: 600, y: 510 };
    const hit = (damage: number): void => {
      (roomRef as unknown as { enemyHitPlayer: (e: unknown, t: string, d: number, n: number) => void })
        .enemyHitPlayer(enemy, host.sessionId, damage, Date.now());
    };

    hit(30); // fully absorbed
    hit(50); // 20 absorbed, 30 to HP
    await waitFor(() => attacks.length >= 2, 1500, "two attacks");

    assert.equal(attacks[0].shieldAbsorbed, 30, "full absorb reported");
    assert.equal(attacks[0].hpDamage, 0, "no HP damage on full absorb");
    assert.equal(attacks[0].shield, 20, "remaining shield reported");
    assert.equal(attacks[0].hp, 100, "HP unchanged on full absorb");

    assert.equal(attacks[1].shieldAbsorbed, 20, "partial absorb reported");
    assert.equal(attacks[1].hpDamage, 30, "remainder to HP reported");
    assert.equal(attacks[1].shield, 0, "shield depleted");
    assert.equal(attacks[1].hp, 70, "HP reduced by remainder");

    // Lethal hit only when HP reaches zero (shield already 0).
    hit(200);
    await waitFor(() => attacks.length >= 3, 1500, "three attacks");
    assert.equal(attacks[2].hpDamage, 200, "full HP damage reported");
    assert.equal(attacks[2].hp, 0, "HP reaches zero");
    assert.equal(roomRef!.state.players.get(host.sessionId)?.dead, true, "death only at zero HP");
  } finally {
    await Promise.all(rooms.map((room) => room.leave()));
    await server.gracefullyShutdown(false);
  }
});

test("PvP attacks use the same shield-first calculation and report the split", async () => {
  const transport = new WebSocketTransport();
  const server = new Server({ transport, greet: false, gracefullyShutdown: false });
  let roomRef: MossvaleRoom | null = null;
  class CapturingRoom extends MossvaleRoom {
    override onCreate(): void { super.onCreate(); roomRef = this; }
  }
  server.define("mossvale", CapturingRoom);
  await server.listen(0, "127.0.0.1");
  const address = transport.server?.address();
  assert.ok(address !== undefined && address !== null && typeof address !== "string");
  const client = new Client(`http://127.0.0.1:${address.port}`);
  const rooms = [];

  try {
    const host = await client.create("mossvale", { name: "Avery", appearanceId: "fern", weaponId: "ashwood_staff" });
    rooms.push(host);
    const guest = await client.joinById(host.roomId, { name: "River", appearanceId: "clay" });
    rooms.push(guest);
    await waitFor(() => (host.state?.players?.size ?? 0) === 2, 1500, "two players");

    const impacts: Array<Record<string, unknown>> = [];
    guest.onMessage("pvp:impact", (payload: unknown) => {
      if (typeof payload === "object" && payload !== null) impacts.push(payload as Record<string, unknown>);
    });

    const attacker = roomRef!.state.players.get(host.sessionId);
    const target = roomRef!.state.players.get(guest.sessionId);
    assert.ok(attacker !== undefined && target !== undefined);
    attacker.region = "lowharbor"; attacker.weaponId = "ashwood_staff"; attacker.facing = "east";
    attacker.x = 1000; attacker.y = 1000;
    target.region = "lowharbor"; target.x = 1030; target.y = 1000;
    target.hp = 100; target.maxHp = 100; target.maxShield = 20; target.shield = 10;

    // ashwood_staff basic damage is 18: 10 absorbed, 8 to HP.
    (roomRef as unknown as { resolvePlayerAttack: (c: unknown, r: number, a: boolean) => void })
      .resolvePlayerAttack({ sessionId: host.sessionId }, 1, false);

    await waitFor(() => impacts.length >= 1, 1500, "one impact");
    assert.equal(impacts[0].shieldAbsorbed, 10, "PvP shield absorbed reported");
    assert.equal(impacts[0].hpDamage, 8, "PvP HP damage reported");
    assert.equal(impacts[0].shield, 0, "PvP shield depleted");
    assert.equal(impacts[0].hp, 92, "PvP HP reduced by remainder");
    assert.equal(impacts[0].killed, false, "not killed while HP remains");
  } finally {
    await Promise.all(rooms.map((room) => room.leave()));
    await server.gracefullyShutdown(false);
  }
});

test("character:shield restores shield authoritatively without touching HP", async () => {
  const transport = new WebSocketTransport();
  const server = new Server({ transport, greet: false, gracefullyShutdown: false });
  let roomRef: MossvaleRoom | null = null;
  class CapturingRoom extends MossvaleRoom {
    override onCreate(): void { super.onCreate(); roomRef = this; }
  }
  server.define("mossvale", CapturingRoom);
  await server.listen(0, "127.0.0.1");
  const address = transport.server?.address();
  assert.ok(address !== undefined && address !== null && typeof address !== "string");
  const client = new Client(`http://127.0.0.1:${address.port}`);
  const rooms = [];
  const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

  try {
    const host = await client.create("mossvale", { name: "Avery", appearanceId: "fern" });
    rooms.push(host);
    await waitFor(() => (host.state?.players?.size ?? 0) === 1, 1500, "one player");

    const shieldResults = new Map<number, Record<string, unknown>>();
    const healResults = new Map<number, Record<string, unknown>>();
    host.onMessage("character:shield-result", (payload: unknown) => {
      if (typeof payload === "object" && payload !== null) {
        const r = payload as Record<string, unknown>;
        if (typeof r.requestId === "number") shieldResults.set(r.requestId, r);
      }
    });
    host.onMessage("character:heal-result", (payload: unknown) => {
      if (typeof payload === "object" && payload !== null) {
        const r = payload as Record<string, unknown>;
        if (typeof r.requestId === "number") healResults.set(r.requestId, r);
      }
    });
    let req = 0;
    const sendShield = async (amount: number): Promise<Record<string, unknown>> => {
      const requestId = ++req;
      host.send("character:shield", { amount, requestId });
      await waitFor(() => shieldResults.has(requestId), 1500, "shield ack");
      return shieldResults.get(requestId)!;
    };
    const sendHeal = async (amount: number): Promise<Record<string, unknown>> => {
      const requestId = ++req;
      host.send("character:heal", { amount, requestId });
      await waitFor(() => healResults.has(requestId), 1500, "heal ack");
      return healResults.get(requestId)!;
    };

    const serverPlayer = roomRef!.state.players.get(host.sessionId);
    assert.ok(serverPlayer !== undefined);
    serverPlayer.hp = 100; serverPlayer.maxHp = 100;
    serverPlayer.maxShield = 50; serverPlayer.shield = 0;

    // Valid restoration: shield rises, HP unchanged, maxShield never client-set.
    const r1 = await sendShield(30);
    assert.equal(r1.accepted, true, "valid restore accepted");
    assert.equal(r1.shield, 30, "shield restored");
    assert.equal(r1.maxShield, 50, "max shield reported");
    assert.equal(serverPlayer.hp, 100, "HP unchanged by shield restore");

    // Clamped to maxShield.
    await sleep(220);
    serverPlayer.shield = 40;
    const r2 = await sendShield(30);
    assert.equal(r2.accepted, true, "clamped restore accepted");
    assert.equal(r2.shield, 50, "shield clamped to maxShield");

    // Rejected at full shield (acknowledged).
    await sleep(220);
    const r3 = await sendShield(10);
    assert.equal(r3.accepted, false, "full-shield restore rejected");

    // Invalid amounts rejected (and acknowledged).
    for (const bad of [0, -5, 500]) {
      const rb = await sendShield(bad);
      assert.equal(rb.accepted, false, `invalid amount ${bad} rejected`);
    }

    // Rate limiting: a second valid request within the window is rejected.
    await sleep(220);
    serverPlayer.shield = 0;
    const rA = await sendShield(10);
    assert.equal(rA.accepted, true, "first rapid restore accepted");
    const rB = await sendShield(10);
    assert.equal(rB.accepted, false, "rapid second restore rate-limited");

    // Shield restoration never affects HP healing, and healing never affects shield.
    await sleep(220);
    serverPlayer.hp = 50; serverPlayer.shield = 0;
    const h = await sendHeal(20);
    assert.equal(h.accepted, true, "heal accepted");
    assert.equal(h.hp, 70, "HP healed");
    assert.equal(serverPlayer.shield, 0, "healing did not change shield");
    await sleep(220);
    const s = await sendShield(20);
    assert.equal(s.accepted, true, "shield restore accepted after heal");
    assert.equal(s.shield, 20, "shield restored");
    assert.equal(serverPlayer.hp, 70, "shield restore did not change HP");
    assert.equal(serverPlayer.maxShield, 50, "maxShield unchanged by any request");
  } finally {
    await Promise.all(rooms.map((room) => room.leave()));
    await server.gracefullyShutdown(false);
  }
});

test("character:appearance updates the authoritative appearance for live sync", async () => {
  const transport = new WebSocketTransport();
  const server = new Server({ transport, greet: false, gracefullyShutdown: false });
  server.define("mossvale", MossvaleRoom);
  await server.listen(0, "127.0.0.1");
  const address = transport.server?.address();
  assert.ok(address !== undefined && address !== null && typeof address !== "string");
  const client = new Client(`http://127.0.0.1:${address.port}`);
  const rooms = [];

  try {
    const host = await client.create("mossvale", { name: "Avery", appearanceId: "fern" });
    rooms.push(host);
    await waitFor(() => (host.state?.players?.size ?? 0) === 1, 1500, "one player");
    assert.equal(host.state.players.get(host.sessionId)?.appearanceId, "fern", "starts as fern");

    host.send("character:appearance", { appearanceId: "river" });
    await waitFor(() => (host.state.players.get(host.sessionId)?.appearanceId ?? "") === "river", 1500, "appearance updated");
    assert.equal(host.state.players.get(host.sessionId)?.appearanceId, "river", "valid appearance applied");

    // Cape syncs live through the same message, using the join allow-list.
    host.send("character:appearance", { appearanceId: "river", equippedCapeId: "storm_cape" });
    await waitFor(() => (host.state.players.get(host.sessionId)?.equippedCapeId ?? "") === "storm_cape", 1500, "cape updated");
    assert.equal(host.state.players.get(host.sessionId)?.equippedCapeId, "storm_cape", "valid cape applied");

    // Unequip (empty string) and invalid cape ids are handled server-side.
    host.send("character:appearance", { appearanceId: "river", equippedCapeId: "dragon_cape" });
    await new Promise((resolve) => setTimeout(resolve, 150));
    assert.equal(host.state.players.get(host.sessionId)?.equippedCapeId, "storm_cape", "invalid cape ignored");
    host.send("character:appearance", { appearanceId: "river", equippedCapeId: "" });
    await waitFor(() => (host.state.players.get(host.sessionId)?.equippedCapeId ?? "x") === "", 1500, "cape unequipped");
    assert.equal(host.state.players.get(host.sessionId)?.equippedCapeId, "", "cape unequipped");

    // Invalid appearance ids are ignored (server allow-list), never applied.
    host.send("character:appearance", { appearanceId: "dragon" });
    await new Promise((resolve) => setTimeout(resolve, 150));
    assert.equal(host.state.players.get(host.sessionId)?.appearanceId, "river", "invalid appearance ignored");
  } finally {
    await Promise.all(rooms.map((room) => room.leave()));
    await server.gracefullyShutdown(false);
  }
});
