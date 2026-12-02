import { Server } from "@colyseus/core";
import { WebSocketTransport } from "@colyseus/ws-transport";

const port = Number(process.env.PORT ?? 2567);

async function startServer(): Promise<void> {
  const server = new Server({
    transport: new WebSocketTransport(),
  });

  await server.listen(port);
  console.log(`QLab server listening on port ${port} (no rooms registered).`);
}

startServer().catch((error: unknown) => {
  console.error("Failed to start the QLab server:", error);
  process.exitCode = 1;
});

