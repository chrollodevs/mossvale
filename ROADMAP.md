# QLab development roadmap

Milestones are ordered and intentionally small. Each should have a visible
acceptance check before the next major system is started. Scope and design
questions are tracked in `GAME_DESIGN.md` and `ARCHITECTURE.md`.

## 1. Project foundation — current

- Establish the pnpm monorepo, strict TypeScript settings, package scripts,
  and project documentation.
- Start the empty Phaser client and the bare Colyseus server.
- Verify install, type-check, and production builds.

**Done when:** a clean install succeeds, `pnpm typecheck` passes, and
`pnpm build` builds all packages without gameplay code or downloaded assets.

## 2. First browser scene

- Create the first intentionally designed, local Phaser scene.
- Establish canvas sizing, scaling, and browser error visibility.

**Done when:** the scene loads in a modern desktop browser at common window
sizes without console errors. This milestone does not require multiplayer.

## 3. Character movement and world rendering

- Decide on a provisional tile scale and movement feel.
- Render a small original test area and one controllable character.
- Separate input, rendering, and movement rules enough to test movement.

**Done when:** the character moves predictably, world layers remain readable,
and the prototype works at more than one desktop viewport size.

## 4. Two-player remote multiplayer proof

- Define the smallest room protocol and server-authoritative movement model.
- Connect two clients to a room and synchronize both players.
- Test across two remote computers over the internet, not only localhost/LAN.

**Done when:** remote users can join the same room and see each other move
reliably, with invalid state changes rejected by the server.

## 5. Character creation and persistence

- Decide which character fields are durable and how identity is established.
- Implement minimal character creation, loading, saving, and failure handling.
- Select storage only after documenting the requirements and trade-offs.

**Done when:** a player can return in a later session and recover their
intended character data without confusing it with temporary room state.

## 6. Inventory and resource collection

- Define a small item/resource vocabulary and inventory rules.
- Add one resource interaction with server validation and focused tests.

**Done when:** players can collect a resource, observe the authoritative
inventory update, and cannot duplicate or collect it through invalid requests.

## 7. Crafting and progression

- Prototype a small number of recipes or upgrades.
- Test costs, outcomes, and progression pacing with real play.

**Done when:** crafting/progression has clear inputs and outcomes and remains
consistent across reconnects and concurrent interactions.

## 8. Combat and enemies

- Prototype a simple enemy and readable combat feedback.
- Decide on combat rules, rewards, and PvP boundaries before expanding scope.

**Done when:** server-validated combat works for multiple players and core
edge cases have focused tests.

## 9. NPCs and quests

- Prototype one NPC interaction and one small quest.
- Decide how quest state is shared, saved, and presented to a group.

**Done when:** players understand the objective and the authoritative quest
state behaves correctly across the intended multiplayer flow.

## 10. Expanded world and content

- Add areas, environments, events, and content based on validated asset and
  performance budgets.
- Measure room size, network traffic, browser rendering, and persistence needs
  before scaling architecture.

**Done when:** each added content type has a defined quality bar, test path,
  and production asset provenance.

