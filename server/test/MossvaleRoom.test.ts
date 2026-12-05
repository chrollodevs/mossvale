import assert from "node:assert/strict";
import { Server } from "@colyseus/core";
import { Client } from "@colyseus/sdk";
import { WebSocketTransport } from "@colyseus/ws-transport";
import { test } from "node:test";
import { MossvaleRoom } from "../src/rooms/MossvaleRoom.js";
import { COPPER_LADLE_STATION_APPROACHES } from "../../shared/src/multiplayer.js";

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
    const host = await client.create("mossvale", { name: "Avery", appearanceId: "moss-green" });
    rooms.push(host);
    const guest = await client.joinById(host.roomId, { name: "River", appearanceId: "copper-red" });
    rooms.push(guest);
    const third = await client.joinById(host.roomId, { name: "Jun", appearanceId: "river-blue" });
    rooms.push(third);
    const fourth = await client.joinById(host.roomId, { name: "Moss", appearanceId: "heather-violet" });
    rooms.push(fourth);

    await waitFor(() => host.state.players.size === 4 && guest.state.players.size === 4);
    const initialX = host.state.players.get(guest.sessionId)?.x;
    assert.equal(host.state.players.get(guest.sessionId)?.name, "River");
    assert.equal(host.state.players.get(guest.sessionId)?.appearanceId, "copper-red");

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
    await Promise.all([
      moveToStation(host, host.sessionId, COPPER_LADLE_STATION_APPROACHES[0]),
      moveToStation(guest, guest.sessionId, COPPER_LADLE_STATION_APPROACHES[1]),
      moveToStation(third, third.sessionId, COPPER_LADLE_STATION_APPROACHES[2]),
      moveToStation(fourth, fourth.sessionId, COPPER_LADLE_STATION_APPROACHES[3]),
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

function waitFor(assertion: () => boolean, timeoutMs = 1500): Promise<void> {
  return new Promise((resolve, reject) => {
    const startedAt = Date.now();
    const poll = (): void => {
      if (assertion()) {
        resolve();
      } else if (Date.now() - startedAt >= timeoutMs) {
        reject(new Error("Timed out waiting for the Colyseus room state."));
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
): Promise<void> {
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
