# QLab

QLab is the foundation for a cozy, colorful, browser-first 2D multiplayer
adventure RPG. This repository is a pnpm monorepo with separate client,
server, and shared TypeScript packages.

The client contains a local Mossvale gameplay slice: keyboard movement and
sprinting, collisions, gathering into a stackable inventory, a character
profile with selectable appearance, named story NPCs, and the first chapter of
the Returning mystery. The cottage is enterable and contains an optional map
clue. Character profiles are stored in the current browser tab; chapter
progress is local to the running scene. The client does not connect to the
Colyseus server, which starts without registering rooms. A few licensed
third-party pixel-art sprites are used for foliage and NPCs; see
`ASSET_GUIDE.md` and the included asset terms.

## Requirements

- Node.js 22.12 or newer
- pnpm 10.33 or compatible pnpm 10.x
- Git
- A modern desktop browser for client development

The Node.js minimum satisfies the current Vite and Colyseus runtime
requirements. `package.json` also declares the supported Node.js range.

## Getting started

```sh
pnpm install
pnpm dev:client
```

Open the local URL printed by Vite. In another terminal, run the server with
`pnpm dev:server`; it listens on port 2567 by default. Set `PORT` to change
that port. The client does not connect to the server yet.

## Useful commands

| Command | Purpose |
| --- | --- |
| `pnpm install` | Install the workspace dependencies |
| `pnpm dev:client` | Run the Vite development server |
| `pnpm dev:server` | Run the Colyseus server in watch mode |
| `pnpm typecheck` | Type-check all packages |
| `pnpm build` | Build shared, server, and client packages |
| `pnpm test` | Run focused game-rule and system tests |

Use WASD or the arrow keys to move, hold Shift to sprint, and press E near an
interaction target. Escape opens or closes the game menu.

The focused tests use Node's built-in test runner. Run the client in a browser
to verify scene presentation and controls; add tests alongside deterministic
game rules and future state transitions.

## Project documentation

- [AGENTS.md](./AGENTS.md) — instructions for future contributors and coding agents
- [GAME_DESIGN.md](./GAME_DESIGN.md) — game vision and open design questions
- [STORY_BIBLE.md](./STORY_BIBLE.md) — narrative direction, cast, and first adventure
- [ARCHITECTURE.md](./ARCHITECTURE.md) — package responsibilities and technical direction
- [ROADMAP.md](./ROADMAP.md) — incremental, testable milestones
- [ASSET_GUIDE.md](./ASSET_GUIDE.md) — visual direction and future asset standards
- [docs/README.md](./docs/README.md) — documentation organization

