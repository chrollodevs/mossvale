# QLab technical architecture

## Current foundation

QLab is a pnpm monorepo with three package boundaries:

- `client` — browser application, Phaser rendering and player-facing UI.
- `server` — Node.js application and future Colyseus room ownership.
- `shared` — presentation-independent TypeScript contracts and definitions
  that genuinely need to be understood by both client and server.

The current client starts an empty Phaser scene. The Colyseus server starts
without registering any rooms. These are bootstraps, not gameplay or a
multiplayer proof. The shared package intentionally defines no game schema
yet.

## Responsibilities

### Client

The client owns rendering, presentation, input collection, local navigation,
and display of server state. It may predict or interpolate presentation when
appropriate, but it must not be trusted to decide outcomes that affect shared
game state.

Phaser-specific code belongs in `client`; reusable rules should not depend on
Phaser or browser APIs.

### Server

The server owns multiplayer rooms and authoritative shared state. As systems
are introduced, the server must validate player requests and control important
shared outcomes, including interactions, combat, inventory changes, and world
events. A client message is an intent, not proof that an action is valid.

Do not add rooms, simulated players, or gameplay messages as part of the
foundation. Define these when the corresponding playable milestone is reached.

### Shared

`shared` is for small, versionable contracts and game definitions used by
multiple packages. It must not import Phaser, DOM APIs, or server-only
runtime code. Avoid mirroring entire server models into the client or moving
rules to shared code merely to avoid a clear server authority boundary.

## Multiplayer model

Colyseus is the planned room and state-synchronization layer. The production
goal is internet connectivity between remote players. Local development may
use a local server, but the architecture must not assume LAN discovery or
local-network-only connectivity.

The intended flow is:

1. The client sends a bounded action/request through an explicit room protocol.
2. The server validates identity, permissions, and current authoritative state.
3. The server applies valid changes and publishes the resulting shared state.
4. Clients render the synchronized state and may smooth visual updates.

Room lifecycle, message shapes, rate limits, reconnect behavior, and room
partitioning remain undecided until the first multiplayer proof. Use secure
WebSockets in a future internet deployment; deployment and hosting are not
part of this foundation.

## Character persistence and session state

Keep durable character progression separate from temporary room state such as
current position, transient combat state, or connection membership. Establish
the durable schema, save boundaries, conflict behavior, and storage choice
only after character persistence requirements are defined. No database or
authentication provider is selected or installed.

## Assets

Original game assets belong under `client/public/assets/`, organized by
category and named consistently. The asset directory is intentionally not
populated. See `ASSET_GUIDE.md` for art direction, provisional dimensions,
and licensing requirements. Assets are presentation-only; the server must
not rely on client image files for game rules.

## TypeScript and package boundaries

All packages use strict TypeScript. Keep runtime dependencies within the
package that uses them. Prefer explicit package exports and narrowly scoped
shared contracts. Avoid circular package dependencies.

## Testing

There is no test framework configured because no game behavior exists yet.
Add focused tests when deterministic rules or state transitions are
introduced. Keep server rules testable without Phaser, browser rendering, or
live network connections. Add integration tests for room protocol behavior
when the first room is implemented. Use browser-level tests only for behavior
that needs a real browser.

## Future scalability

Begin with a simple server and measured room boundaries. Keep room state
bounded and avoid coupling durable storage to in-memory room state. Consider
room partitioning, persistence workers, regional deployment, and operational
observability only when player counts, latency measurements, or reliability
requirements justify them. No hosting platform or scaling topology is chosen
at foundation time.

