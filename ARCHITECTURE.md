# QLab technical architecture

## Current foundation

QLab is a pnpm monorepo with three package boundaries:

- `client` — browser application, Phaser rendering and player-facing UI.
- `server` — Node.js application and future Colyseus room ownership.
- `shared` — presentation-independent TypeScript contracts and definitions
  that genuinely need to be understood by both client and server.

The client currently runs a local Mossvale gameplay slice with code-drawn
terrain, keyboard movement, local collisions, gathering and inventory rules,
session-scoped character profiles, named story NPCs, and a local first-chapter
state machine. These systems are not authoritative or synchronized. The
Copper Ladle Cook-Off runs in that same scene and uses presentation-independent
sequence and scoring rules from `shared`; its round, queue, and results remain
local to each client. The Colyseus server registers a private Mossvale room with
a four-player cap and a schema for ephemeral room positions, appearance, names,
and Copper Ladle station reservations. Client movement is sent as bounded
directional input; the server integrates and publishes positions. Four room
members can reserve four distinct cooking bays at once. Shared cooking progress
is a later server-authoritative step. Public hosting is not configured.

## Responsibilities

### Client

The client owns rendering, presentation, input collection, local navigation,
and display of server state. It may predict or interpolate presentation when
appropriate, but it must not be trusted to decide outcomes that affect shared
game state.

Phaser-specific code belongs in `client`; reusable rules should not depend on
Phaser or browser APIs.

The client also owns local audio presentation. `SoundtrackController` manages
gesture-unlocked, crossfaded location and combat music. `GameAudioController`
owns local interface, interaction, dialogue, and gameplay effects, along with
location-scoped ambient playback and its independent persisted Ambient
setting. Lowharbor's supplied waves and seagull recordings are Ambient; its
dedicated looping theme is Music. Music, SFX, and Ambient settings remain
independent in local storage and are not synchronized to room state. Character
profiles are stored in `sessionStorage`; story,
inventory, and world progression use the existing versioned browser save in
`localStorage`. This is local-device persistence, not account or multiplayer
quest synchronization. Character voice recordings and mappings are not
assigned.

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

Colyseus is the room and state-synchronization layer. The production goal is
internet connectivity between remote players. Local development may use a
local server, but the architecture must not assume LAN discovery or
local-network-only connectivity. The current room uses room IDs for invites,
accepts movement intent only from the sending session, clamps movement to
world bounds, limits input frequency, and stops stale input. It does not yet
validate obstacle collisions, reconnect dropped users, or synchronize combat,
progression, or Copper Ladle order progress. Station reservations are
synchronized and released on leave.

The intended flow is:

1. The client sends a bounded action/request through an explicit room protocol.
2. The server validates identity, permissions, and current authoritative state.
3. The server applies valid changes and publishes the resulting shared state.
4. Clients render the synchronized state and may smooth visual updates.

The room disposes itself when empty. `ALLOWED_ORIGINS` sets the WebSocket
upgrade allowlist; `PUBLIC_ADDRESS` configures the address returned to clients
behind a proxy. Set `VITE_COLYSEUS_URL` in the client build to its public
endpoint and provide TLS through a reverse proxy for secure WebSockets.
Reconnect behavior, identity/authentication, and public deployment remain
unconfigured.

## Character persistence and session state

Keep durable character progression separate from temporary room state such as
current position, transient combat state, or connection membership. Establish
the durable schema, save boundaries, conflict behavior, and storage choice
only after character persistence requirements are defined. No database or
authentication provider is selected or installed.

## Assets

Game assets belong under `client/public/assets/`, organized by category and
named consistently. The prototype uses selected third-party pixel-art sprites
for woodland foliage and story NPCs, with the included terms retained beside
the runtime files. See `ASSET_GUIDE.md` for provenance and usage limits.
Assets are presentation-only; the server must not rely on client image files
for game rules.

## TypeScript and package boundaries

All packages use strict TypeScript. Keep runtime dependencies within the
package that uses them. Prefer explicit package exports and narrowly scoped
shared contracts. Avoid circular package dependencies.

## Testing

Focused deterministic tests use Node's built-in test runner through `tsx`.
Keep server rules testable without Phaser, browser rendering, or live network
connections. Add integration tests for room protocol behavior when the first
room is implemented. Use browser-level tests for scene flows, rendering, and
input that need a real browser.

## Future scalability

Begin with a simple server and measured room boundaries. Keep room state
bounded and avoid coupling durable storage to in-memory room state. Consider
room partitioning, persistence workers, regional deployment, and operational
observability only when player counts, latency measurements, or reliability
requirements justify them. No hosting platform or scaling topology is chosen
at foundation time.

