import { Server } from "@colyseus/core";
import { WebSocketTransport } from "@colyseus/ws-transport";
import { MossvaleRoom } from "./rooms/MossvaleRoom.js";

const ROOM_NAME = "mossvale";

function readPort(value: string | undefined): number {
  const port = Number(value ?? 2567);
  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    throw new Error("PORT must be an integer between 1 and 65535.");
  }
  return port;
}

async function startServer(): Promise<void> {
  const port = readPort(process.env.PORT);
  const publicAddress = process.env.PUBLIC_ADDRESS?.trim();
  const allowedOrigins = (process.env.ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
  if (process.env.NODE_ENV === "production" && allowedOrigins.length === 0) {
    throw new Error("Set ALLOWED_ORIGINS to the exact public client origin before starting in production.");
  }
  const server = new Server({
    ...(publicAddress ? { publicAddress } : {}),
    transport: new WebSocketTransport({
      beforeUpgrade: (request) => {
        const origin = request.headers.get("origin");
        if (allowedOrigins.length > 0 && (origin === null || !allowedOrigins.includes(origin))) {
          return new Response("Origin is not allowed.", { status: 403 });
        }
        return undefined;
      },
    }),
  });

  server.define(ROOM_NAME, MossvaleRoom);
  await server.listen(port);
  console.log(`QLab Colyseus server listening on port ${port} with ${ROOM_NAME} rooms (max 4 players).`);
}

startServer().catch((error: unknown) => {
  console.error("Failed to start the QLab server:", error);
  process.exitCode = 1;
});

