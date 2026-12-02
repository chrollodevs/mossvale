# QLab

QLab is the foundation for a cozy, colorful, browser-first 2D multiplayer
adventure RPG. This repository is a pnpm monorepo with separate client,
server, and shared TypeScript packages.

The workspace intentionally contains no gameplay rules, assets, persistence
provider, authentication, or deployed infrastructure. The client starts an
empty Phaser scene; the Colyseus server starts without registering rooms.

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

No test suite is configured yet because there are no game rules or other
behavior to test. Add focused tests alongside the first testable behavior.

## Project documentation

- [AGENTS.md](./AGENTS.md) — instructions for future contributors and coding agents
- [GAME_DESIGN.md](./GAME_DESIGN.md) — game vision and open design questions
- [ARCHITECTURE.md](./ARCHITECTURE.md) — package responsibilities and technical direction
- [ROADMAP.md](./ROADMAP.md) — incremental, testable milestones
- [ASSET_GUIDE.md](./ASSET_GUIDE.md) — visual direction and future asset standards
- [docs/README.md](./docs/README.md) — documentation organization

