# QLab contributor and AI agent instructions

## Project identity

QLab is an original, cozy, colorful, top-down 2D multiplayer adventure RPG for
modern desktop browsers. Its intended play combines relaxed exploration and
social play with occasional challenging or chaotic adventures. The game must
be enjoyable as a game in its own right; players should not need programming
or advanced mathematics knowledge.

Read [GAME_DESIGN.md](./GAME_DESIGN.md), [ARCHITECTURE.md](./ARCHITECTURE.md),
[ROADMAP.md](./ROADMAP.md), and [ASSET_GUIDE.md](./ASSET_GUIDE.md) for the
current vision and explicitly provisional decisions.
Read [STORY_BIBLE.md](./STORY_BIBLE.md) before changing setting, characters,
dialogue, or narrative quests; ideas marked as proposed there are not
implemented game systems.

## Stack

- Client: TypeScript, Phaser 3, Vite
- Server: Node.js, TypeScript, Colyseus
- Shared contracts: TypeScript
- Workspace: pnpm

Do not introduce a database, authentication provider, hosting platform, or
additional framework without documenting and agreeing on a concrete need.

## Working practices

- Inspect the relevant existing code, package scripts, and documentation before
  changing them. Follow established patterns where they exist.
- Preserve working functionality and keep changes focused on the request.
  Avoid unrelated rewrites, speculative abstractions, and generated scaffolding
  that has no current purpose.
- Do not implement gameplay systems before their roadmap milestone. In
  particular, do not add sample/mock characters, enemies, inventory, combat,
  quests, or world content as foundation work.
- Do not download or copy artwork. Follow `ASSET_GUIDE.md`; visual references
  guide the direction only and are not source assets.
- Keep client rendering/input separate from game rules. Put rules and
  authoritative shared-world decisions on the server; place only genuinely
  shared, presentation-independent contracts in `shared`.
- Keep persistent character data distinct from ephemeral room/session state.
- Prefer small modules with clear ownership over giant files or clever
  indirection. Keep TypeScript strict and preserve type safety.
- Add focused tests when introducing behavior or game rules. Run the
  narrowest relevant tests, type checks, and builds; report checks that could
  not be run.
- Update directly affected documentation when decisions or behavior change.
- Surface failures clearly. Do not silently swallow errors or return
  success-shaped fallbacks.

## Boundaries

The client owns presentation, local input collection, and rendering. The
server owns validation and authoritative shared state. Shared code must not
depend on Phaser, browser APIs, or server runtime APIs. See
`ARCHITECTURE.md` before introducing network messages or persistence.

