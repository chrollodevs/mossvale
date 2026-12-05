import assert from "node:assert/strict";
import { Server } from "@colyseus/core";
import { Client } from "@colyseus/sdk";
import { WebSocketTransport } from "@colyseus/ws-transport";
import { test } from "node:test";
import { MossvaleRoom } from "../src/rooms/MossvaleRoom.js";
import { COPPER_LADLE_STATION_APPROACHES } from "../../shared/src/multiplayer.js";
import { WORLD_BOUNDS, getRegionObstacles } from "../../shared/src/worldCollision.js";
import { GALE_ENCOUNTER_SPAWNS, isBossKind } from "../../shared/src/enemies.js";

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
