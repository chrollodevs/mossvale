# QLab game design

This is a living design document. It separates the current direction from
mechanics that still need playtesting and design decisions.

## Concept

QLab is a cozy, colorful, top-down multiplayer adventure RPG. Players create
characters, explore a persistent world, discover resources and places, grow
their characters, and spend time with friends and NPCs. Relaxed everyday
activities should coexist with occasional danger, surprises, and chaotic
adventures.

The game draws on the welcoming atmosphere of life sims and the discovery,
progression, and encounters of adventure RPGs while developing its own
setting, characters, art, and identity. QLab is an adventure RPG first:
gardening may be an optional activity, but it is never a requirement for
progression. It is intended to be fun to play with friends, not an educational
programming game.

## Narrative direction

The setting and implemented story arcs are described in
[STORY_BIBLE.md](./STORY_BIBLE.md). Chapters 1–7 are playable in the local
client and their event flags are saved with the existing v1 browser save. The
Lowharbor Reach arc begins after Chapter 3 and is independent of the valley's
surveyor fold. Multiplayer quest synchronization remains unimplemented.

## Gameplay pillars

1. **Approachable adventure** — clear goals and readable interactions without
   requiring technical knowledge from players.
2. **A world worth returning to** — exploration, character development, and
   persistence create ongoing reasons to revisit.
3. **Play together** — cooperation, trading, shared discoveries, and optional
   friendly competition support enjoyable sessions with friends.
4. **Cozy with contrast** — warm, welcoming places are balanced by caves,
   ruins, dungeons, enemies, bosses, and unexpected events.
5. **A distinct identity** — genre conventions are a starting point, not
   assets, maps, characters, or UI to reproduce.

## Core gameplay loop

**Confirmed direction:** create and develop a character; explore; find or
gather resources; use discoveries to improve the character; build social ties
and complete activities; return to explore further with friends.

**Not finalized:** exact activity cadence, day/night or seasonal structure,
quest frequency, reward economy, session length, and the degree to which
activities are optional or gated.

## Current playable slice

The local Mossvale prototype supports a session-only character name and four
outfit palettes, movement and sprinting, a stackable gathering inventory,
contextual interactions, and the first chapter's named NPCs and woodland
waymarks. The player can enter the cottage and inspect an optional route-board
clue. This is local prototype state, not persistent character progression,
shared quest state, or multiplayer functionality.

## Character progression

Players are expected to create and develop their own characters. Progression
may include abilities, equipment, and other improvements that support
exploration and different play styles.

**Not finalized:** attributes, skill trees, levels, respec rules, equipment
slots, progression speed, and how character appearance is customized. Avoid
committing to a progression schema before a playable prototype can inform it.

**Current prototype:** the player can equip data-defined weapons and two
animated cosmetic capes. Cape and weapon choices are stored compatibly with
existing local saves. Weapon profiles vary in range, timing, attack movement,
knockback, and attack-only choreography. The eight pack swords use per-weapon
grips, runtime attack arcs, trails, and swing cues; the held sprite is hidden
outside attacks. The source sheets provide 32×32 weapon frames, not full
weapon-specific character animations.

## Exploration

The world should invite discovery across locations such as forests, caves,
ruins, villages, and dungeons. Finding resources, places, characters, and
unexpected events should make travel rewarding.

**Not finalized:** world size, map generation, traversal abilities, time
systems, fast travel, and whether areas are seamless or separated into rooms.

## Gathering and crafting

Players are expected to collect resources and discover items, then craft
equipment or other useful things. Gathering and crafting should complement
adventure rather than become a barrier to playing with friends.

**Not finalized:** recipe discovery, resource respawn, crafting stations,
trade-offs, item rarity, and the size or constraints of inventories.

**Current prototype:** gathering, Bram's material-and-currency shop, and
workshop recipes are playable. All eight pack weapons now appear in Bram's
weapon rack with their existing story gates and material costs; their matching
workshop recipes remain an alternate crafting route. Recipe visibility follows
the existing story events. Other additions include a quick tonic and two
cosmetic capes.

## Combat

Enemies, bosses, and occasional player conflict are part of the intended
possibilities. Combat should fit the approachable overall experience while
leaving room for meaningful challenges.

**Not finalized:** combat pace, input model, PvP rules and opt-in boundaries,
death consequences, difficulty, and rewards. PvP must not be assumed to be
always enabled.

**Current prototype:** weapon profiles drive distinct body motions, held-weapon
choreography, hit timing, and impact strength. This is local client combat;
equipment is not yet part of the server's shared-player contract. Each weapon
also has a distinct G skill with its own recovery and combat effect. Successful
hits and defeats build per-weapon mastery, which modestly improves skill damage
and cooldowns; that progression is stored as an optional v1 save field so older
saves continue to load. Mastery is a prototype progression layer and remains
subject to balance review.

## NPCs and quests

NPC relationships and quests should give places character and offer players
reasons to explore and help the community.

**Not finalized:** relationship mechanics, dialogue format, quest sharing,
quest repeatability, branching, and consequences.

## Multiplayer experience

Players should be able to cooperate, trade, explore, and sometimes compete or
fight. The long-term goal is internet play between people in different
countries, not a local-network-only game.

**Not finalized:** group size, public/private access, matchmaking, social
safety controls, trading limits, PvP defaults, and how world events behave
when players join or leave.

## Persistence

Character progression and a persistent world are intended to give players
reasons to return. Durable character data must be distinct from temporary
session state.

**Not finalized:** what world state persists, save cadence, conflict handling,
retention, storage technology, and recovery policy. Do not add a persistence
provider until these requirements are understood.

## Intended player experience

The game should feel welcoming, colorful, and relaxing, with occasional
surprising or demanding adventures. Players should be able to have fun
exploring or socializing without mastering complex systems. Friends should
have meaningful ways to cooperate, while any competitive play remains
intentional and understandable.

