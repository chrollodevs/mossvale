# QLab

QLab is the foundation for a cozy, colorful, browser-first 2D multiplayer
adventure RPG. This repository is a pnpm monorepo with separate client,
server, and shared TypeScript packages.

The client contains a local adventure across Mossvale, Whispering Hollow,
Siltglass, and Lowharbor Reach: keyboard movement and sprinting, collisions,
gathering, combat, crafting, persistent chests, house furniture, named story
NPCs, and seven playable story chapters. The story journal records objectives,
side stories, and discoveries in the existing browser save. Character profiles
remain stored in the current browser tab. The Copper Ladle Cook-Off sits in the
grassy clearing north-east of the Crooked Lantern Inn and runs inside Mossvale
as an activity with a visible customer queue, four reservable cooking stations,
arrow sequences with accuracy scoring and short mistake recovery, and
repeatable rounds. Cooking sequences and scores remain local to each client.
The Colyseus server provides four-player rooms with shared movement, private
invite codes, station reservations, and join/leave handling. Character
progression, story state, and world interactions remain local. Licensed
third-party pixel-art sprites are used for foliage, NPCs, furniture, and
cooking props; see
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
that port. The client connects to the local server on `localhost`; click
**Play Online** to create a private room or join with a room code/link. Invite
links include the room ID in `?roomId=`.

For a public client build, set `VITE_COLYSEUS_URL` to the public Colyseus
endpoint (for example `https://play.example.com`) in `client/.env`. Configure
`PUBLIC_ADDRESS` and comma-separated `ALLOWED_ORIGINS` on the server. The
server needs a persistent WebSocket endpoint; terminate TLS at the hosting
proxy and expose `wss` to browsers. Example variable names are in the package
`.env.example` files. No public host is configured in this repository yet.

## GitHub Pages and online play

The `GitHub Pages` workflow builds only the client and publishes `client/dist`.
In repository Settings → Pages, choose **GitHub Actions** as the publishing
source. Set the Actions repository variable `VITE_COLYSEUS_URL` to the server's
public `https://` origin before inviting friends. The client SDK upgrades that
connection to secure WebSockets. If this variable is empty, the static game
still loads, while online connection reports that the server URL is missing.

For a project site, the workflow uses `/<repository-name>/` as Vite's base
path. Set the Actions variable `VITE_BASE_PATH` to `/` for a user or
organization site, or to the configured path when using a custom domain.

The client is static and can run on GitHub Pages; the Colyseus process must be
deployed separately on a host that supports long-lived WebSockets. For the
small friend group described here, Railway Hobby is a low-maintenance option:
its current $5/month subscription includes $5 of resource usage, with charges
above that credit. Its free plan can sleep when idle and has no region choice.
On Railway, use the repository root, build with
`pnpm install --frozen-lockfile && pnpm --filter @qlab/server build`, and start
with `pnpm --filter @qlab/server start`. Choose a Europe region, set
`NODE_ENV=production`, and set `ALLOWED_ORIGINS` to the exact Pages origin
(for example `https://<account>.github.io`, without the repository path).
Set `PUBLIC_ADDRESS` only if the host's proxy requires an explicit public
server origin. The production startup now rejects a missing origin allowlist.

The room service currently synchronizes player movement and Copper Ladle
station reservations only. It does not validate obstacle collisions, recover
dropped sessions, or synchronize combat, quests, inventory, or character
progression. Room state is in memory: a server restart disconnects everyone
and clears the room, while the existing story and inventory saves stay in each
player's browser. Internet play is not production-ready until two clients on
separate networks have passed the remote connection and disconnect checks.

## Public repository checks

No root code license has been selected yet. The local asset guide records
third-party terms and owner-supplied files whose redistribution rights have
not been confirmed. In particular, the MonoPixelArt and 32×32 RPG pack terms
prohibit sharing their art as files; resolve those terms or exclude/replace the
affected files before making the source repository public. Also confirm
redistribution rights for owner-supplied music. Do not treat the public Pages
build or the current source tree as a blanket license for every included
asset.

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

