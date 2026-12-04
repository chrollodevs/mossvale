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
  assert.ok(Math.hypot(player.x - target.x, player.y - target.y) <= 88);
}
