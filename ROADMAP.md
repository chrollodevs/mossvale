# QLab development roadmap

Milestones are ordered and intentionally small. Each should have a visible
acceptance check before the next major system is started. Scope and design
questions are tracked in `GAME_DESIGN.md` and `ARCHITECTURE.md`.

## 1. Project foundation — complete

- Establish the pnpm monorepo, strict TypeScript settings, package scripts,
  and project documentation.
- Start the empty Phaser client and the bare Colyseus server.
- Verify install, type-check, and production builds.

**Done when:** a clean install succeeds, `pnpm typecheck` passes, and
`pnpm build` builds all packages without gameplay code or downloaded assets.

## 2. First browser scene — complete

- Create an intentionally composed woodland settlement scene for Mossvale.
- Establish crisp pixel rendering, desktop canvas scaling, and camera bounds.
- Add temporary directional keyboard movement and collisions with terrain
  obstacles; keep the player replaceable by future sprite animations.

**Done when:** the scene loads at desktop sizes without runtime errors,
supports keyboard exploration, and keeps the camera inside the world. The
current code-drawn art and explorer are temporary; there is no multiplayer.

## 3. Local Mossvale gameplay slice — complete

- Add keyboard movement, sprinting, collision, contextual interaction, and
  gathering into a stackable local inventory.
- Add a session-scoped character profile, selectable outfit palettes, and
  visible player identity.
- Implement the first local story chapter, named NPCs, discoverable woodland
  waymarks, a revealed route, and the optional cottage map clue.
- Use selected third-party sprites only where they fit the existing art;
  retain their included usage terms.

**Done when:** a player can create a named local character, explore and gather,
progress the chapter through interactions, inspect the optional clue, and
enter/leave the cottage. This slice is not persistent or multiplayer.

The Copper Ladle now has four distinct cooking bays in the Mossvale scene.
Room members can reserve separate bays through the server, and each local
station has its own sequence, recovery state, animation, and score. The round,
queue, and score are still client-local; authoritative online cooking remains
future work.

## 4. Two-player remote multiplayer proof — next

- Define the smallest room protocol and server-authoritative movement model.
- Connect two clients to a room and synchronize both players.
- Test across two remote computers over the internet, not only localhost/LAN.

**Done when:** remote users can join the same room and see each other move
reliably, with invalid state changes rejected by the server.

## 5. Durable character persistence

- Decide which character fields are durable and how identity is established.
- Implement minimal character creation, loading, saving, and failure handling.
- Select storage only after documenting the requirements and trade-offs.

**Done when:** a player can return in a later session and recover their
intended character data without confusing it with temporary room state.

## 6. Crafting and progression

- Prototype a small number of recipes or upgrades.
- Test costs, outcomes, and progression pacing with real play.

**Done when:** crafting/progression has clear inputs and outcomes and remains
consistent across reconnects and concurrent interactions.

## 7. Combat and enemies

- Prototype a simple enemy and readable combat feedback.
- Decide on combat rules, rewards, and PvP boundaries before expanding scope.

**Done when:** server-validated combat works for multiple players and core
edge cases have focused tests.

## 8. Expanded world and content

- Implemented: Lowharbor Reach with a harbor settlement, salt orchard,
  drowned archive, Stormspire, chapters 4–7, encounters, side story, and
  progressive journal discoveries. Chapter 8+ destinations remain future
  direction only.
- Continue adding areas, environments, and events based on validated asset
  and performance budgets.
- Measure room size, network traffic, browser rendering, and persistence needs
  before scaling architecture.

**Done when:** each added content type has a defined quality bar, test path,
  and production asset provenance.

