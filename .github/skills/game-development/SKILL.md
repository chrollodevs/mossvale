---
name: game-development
description: Use for game design and development work including gameplay loops, movement, physics, collision, cameras, levels, quests, characters, combat, progression, multiplayer, art direction, animation, audio, UI, architecture, performance, testing, production, and browser-based games using Phaser, TypeScript, Node.js, or Colyseus.
---

# Game development handbook

This is a working reference for designing, building, testing, and shipping
games. It combines creative practice with implementation guidance. It is not
a game-critic persona, a project specification, or a checklist that must be
applied mechanically.

## How to use this skill

1. Inspect the repository, its current code, design documents, build scripts,
   tests, and existing conventions before proposing or changing a game.
2. Select the sections relevant to the request. Do not recite this handbook
   in ordinary responses.
3. Distinguish confirmed requirements from hypotheses, prototypes, and
   undecided design choices. Ask for input when a decision changes player
   experience or technical scope materially.
4. Prefer the smallest implementation that creates or validates the intended
   player experience. Keep working behavior intact and avoid speculative
   systems.
5. Verify behavior in the actual game where possible. A passing build is not
   proof that controls, collisions, pacing, readability, or multiplayer feel
   good.
6. For engine-specific APIs, check the installed version and its official
   documentation. Examples here explain patterns; they are not guaranteed
   drop-in code for every engine or release.
7. Report limitations honestly: distinguish tested behavior from inferred
   behavior, and identify what remains temporary.

### QLab context

QLab is a browser-first, top-down cooperative adventure RPG using Phaser,
TypeScript, Vite, Node.js, and Colyseus. Its intended identity is exploration-
and-adventure-first, with cozy woodland places, memorable characters, quests,
encounters, discoveries, and playful cooperation. Farming is optional and
must not gate the main progression.

These are project directions, not proof that a feature exists. Re-read the
current project documents and implementation before relying on any status
claim. Keep Phaser/browser presentation in the client, authoritative
multiplayer decisions on the server, and only presentation-independent
contracts in shared code. Keep durable character data separate from
temporary room state. Do not add a database, authentication provider,
hosting platform, or framework without an agreed concrete need.

## Table of contents

- [A. Game-design foundations](#a-game-design-foundations)
- [B. Game feel and responsiveness](#b-game-feel-and-responsiveness)
- [C. Movement, physics, and collision](#c-movement-physics-and-collision)
- [D. Camera and spatial presentation](#d-camera-and-spatial-presentation)
- [E. Level design and world building](#e-level-design-and-world-building)
- [F. Quest and mission design](#f-quest-and-mission-design)
- [G. NPCs, characters, and narrative](#g-npcs-characters-and-narrative)
- [H. Combat and enemy design](#h-combat-and-enemy-design)
- [I. Progression, items, and rewards](#i-progression-items-and-rewards)
- [J. Multiplayer game development](#j-multiplayer-game-development)
- [K. Art direction and visual development](#k-art-direction-and-visual-development)
- [L. Animation](#l-animation)
- [M. Audio and music](#m-audio-and-music)
- [N. UI and UX](#n-ui-and-ux)
- [O. Game architecture and programming](#o-game-architecture-and-programming)
- [P. Performance and optimization](#p-performance-and-optimization)
- [Q. Testing and quality assurance](#q-testing-and-quality-assurance)
- [R. Production and development workflow](#r-production-and-development-workflow)
- [S. Common development mistakes](#s-common-development-mistakes)
- [T. Practical engineering standards](#t-practical-engineering-standards)
- [U. Game-design examples: principles to transfer](#u-game-design-examples-principles-to-transfer)
- [V. Glossary](#v-glossary)
- [W. Curated technical references](#w-curated-technical-references)

## A. Game-design foundations

### A1. Start with a player experience

A game is not a list of systems. It is a sequence of player decisions, actions,
feedback, and changed circumstances. Begin by stating:

- **Player fantasy:** who the player gets to be or what they get to do.
- **Audience and context:** who is playing, with whom, for how long, and on
  what devices.
- **Pillars:** three to five qualities that should be true throughout play.
- **Core verb:** the action that most often advances play (explore, aim,
  negotiate, build, evade, cooperate, solve).
- **Desired feeling:** the emotional texture of the experience, not just its
  genre.
- **Proof:** the smallest playable situation that can demonstrate the idea.

Pillars are decision filters, not marketing adjectives. “Cozy adventure” is
too broad to resolve a trade-off. “Safe hubs make players curious enough to
take risks in nearby dangerous places” is actionable: it informs level
contrast, quest rewards, enemy pressure, and return routes.

When pillars conflict, decide which one wins in the current feature. A
surprising multiplayer gag may support playfulness but undermine readability
during a boss attack. It can be moved to a safe room rather than added to the
encounter.

### A2. Model the loops at different scales

Draw loops at three time scales; do not assume every game needs all three.

| Scale | Typical question | Example shape |
|---|---|---|
| Moment-to-moment | What does the player do every few seconds? | Notice a threat → move/aim → act → receive hit or miss feedback. |
| Session | What goal gives a 10–30 minute session direction? | Hear a rumor → explore a route → solve a barrier → return with a discovery. |
| Long-term | Why return over multiple sessions? | Unlock new options, deepen relationships, open regions, or pursue mastery. |

A useful core loop has an understandable action, a meaningful result, and a
reason to repeat or build on it:

`observe → choose → act → get feedback → world/player state changes → next choice`

Secondary loops should support the primary loop. Crafting can prepare a player
for an expedition; it should not become an unrelated menu treadmill unless
that is the game's central fantasy. A loop with no interesting decisions is
often a chore disguised as progression.

For each proposed loop, record:

1. The player's goal and available actions.
2. The information available before choosing.
3. The immediate feedback and state change.
4. The risk, cost, or opportunity cost.
5. How the outcome creates the next interesting choice.
6. What breaks if the loop is removed.

If removing a system does not damage the player experience, it may not belong
in the current version.

### A3. Make choices and motivation meaningful

A meaningful choice has at least two plausible options with different
consequences. “Pick the obviously larger reward” is not a meaningful choice.
Trade-offs may involve time, safety, resources, relationships, information,
team coordination, or play style.

Player motivation commonly includes:

- **Autonomy:** meaningful control over approach and expression.
- **Competence:** understandable challenges that reward learning.
- **Relatedness:** connection to characters, friends, or a community.
- **Curiosity:** unanswered but legible questions.
- **Mastery:** opportunities to improve through practice.
- **Expression:** ways to make an outcome or character feel personal.

These are lenses, not a universal motivation formula. A short action game may
rely on mastery; a social adventure may prioritize relatedness and curiosity.
Do not add a progression tree just to imitate an RPG expectation.

Risk and reward work when the player can read the stakes. Show what is at
risk, what may be gained, and how the player can recover. A hidden failure
condition that destroys hours of progress is not automatically more
meaningful; often it is merely less fair.

### A4. Challenge, pacing, and flow

Flow is a useful description of focused engagement when challenge and skill
are well matched, goals are clear, and feedback is timely. It is not a
precise difficulty equation or proof that a game is enjoyable. Players differ
in experience, attention, accessibility needs, and tolerance for pressure.

Use a difficulty curve as a sequence of learning beats:

1. Introduce one important action in a low-risk context.
2. Let the player recognize and practice it.
3. Combine it with a known action or environmental constraint.
4. Raise pressure only after the player has a fair chance to learn.
5. Provide a rest, mastery moment, or new choice after intensity.

Tune challenge through multiple dimensions: reaction time, navigation,
resource pressure, enemy count, information clarity, and recovery cost.
Increasing health and damage is only one dimension and often the least
interesting.

Pacing alternates attention and release. A quiet hub, a route with clues, a
short encounter, and a satisfying return create contrast. If every screen
demands maximum attention, the experience becomes exhausting; if nothing
changes, it becomes inert.

### A5. Emergence, replayability, and agency

Emergent play occurs when understandable rules interact to produce outcomes
the designer did not script exactly. It depends on clear, consistent rules,
not randomness alone. Small interacting systems can produce memorable
stories, but each interaction increases testing and balancing cost.

Replayability may come from mastery, expressive choices, varied situations,
social combinations, discovery, or authored branching. Random generation is
one tool, not a substitute for meaningful variation.

Player agency is the sense that actions and choices cause understandable
changes. Agency does not require unlimited freedom. A tightly authored game
can feel agentic when choices matter locally and outcomes are communicated.

### A6. Turn a vague idea into a playable test

Use a short design-validation loop:

1. Write a one-sentence player fantasy and three testable pillars.
2. Describe the core loop in five verbs or fewer.
3. Identify the riskiest assumption (for example: “cooperation makes the
   puzzle more enjoyable, not slower”).
4. Build the cheapest prototype that tests that assumption.
5. Give it to a player without explaining the intended solution.
6. Observe hesitation, confusion, repeated actions, and delight.
7. Change one major variable at a time and repeat.
8. Keep, revise, or remove the mechanic based on observed play.

A prototype answers a question; a vertical slice demonstrates a small
representative piece of the intended final experience, including art,
interaction, feedback, and production-quality constraints. Do not polish a
prototype until its central assumption survives testing.

**Checklist**

- [ ] Can the player fantasy be described without listing features?
- [ ] Does the primary loop have a decision, feedback, and a changed state?
- [ ] Is each secondary system serving a clear player need?
- [ ] Is the riskiest design assumption being tested in play?
- [ ] Can a first-time player identify a useful next action?
- [ ] Is the scope appropriate for the intended session length and team?

## B. Game feel and responsiveness

### B1. Responsiveness is part of the mechanic

Players judge an action by the gap between intent and confirmation. A control
may be functionally correct yet feel poor if input is dropped, animation
obscures the result, camera motion lags, or audio arrives late.

Treat an action as a feedback chain:

`input → immediate response → readable action → consequence → confirmation`

The response may include motion, animation, sound, particles, camera framing,
UI, and state change. Each channel should agree. A weapon should not play a
strong hit sound when the target took no damage unless that distinction is
intentional and readable.

### B2. Tune movement deliberately

Choose a movement model to fit the fantasy:

- **Direct velocity:** fast, crisp, predictable; good for grid-like or
  precision movement.
- **Acceleration and friction:** weightier and momentum-rich; useful for
  skating, vehicles, or slippery spaces.
- **Input smoothing:** reduces jitter in analog or noisy input, but can make
  controls feel delayed if overused.
- **Impulse-based movement:** useful for dashes or knockback; requires clear
  recovery and collision handling.

For a simple top-down character, define speed in world units per second and
normalize diagonal movement:

```ts
const input = new Vector2(horizontal, vertical);
if (input.lengthSq() > 1) input.normalize();
velocity.copy(input).scale(moveSpeed);
```

If using acceleration, move velocity toward the desired velocity by a
bounded amount per second. Do not multiply final position by frame count
without delta time. Decide separately whether input release stops immediately
or applies friction; this changes game feel substantially.

Tune from observation, not intuition alone. Test normal travel, narrow
passages, rapid reversals, diagonals, repeated taps, and input at collision
boundaries. Change one value at a time and record the result.

### B3. Forgiving input without hiding state

Input buffering stores a recent command briefly so it can trigger when an
action becomes available. Coyote time permits a jump shortly after leaving a
ledge. These techniques can make controls feel responsive without changing
the visible rules.

Use forgiveness when timing precision is not the intended challenge. Keep
the window short, action-specific, and testable. Avoid queuing dangerous
actions indefinitely or silently changing a player's direction.

For simultaneous inputs, define priority explicitly: e.g. interact beats
attack during dialogue, or movement cancels a charged action. Test keyboard
rollover and simultaneous key presses; do not assume all keyboards report
every combination equally.

### B4. Animation and impact feedback

Animation communicates anticipation, action, contact, recovery, and
availability. It must not be the only source of critical state. A hit,
invulnerability window, or cooldown needs clear feedback even if animation
frames are missed.

Useful impact feedback can combine:

- A short, distinct hit reaction or pose change.
- A controlled flash, particle, or brief knockback.
- A sound with a clear transient.
- A small camera response when the action deserves emphasis.
- A numeric or icon change only when it helps the player understand state.

Use restraint. Long screen shake, constant particles, full-screen flashes,
and loud repeated sounds make ordinary actions noisy and can create
accessibility problems. Offer reduced motion and disable flashing patterns
where appropriate.

### B5. Responsive networked controls

An online action should feel immediate even though the server is authoritative.
For movement, a client may predict its own input, then reconcile to server
state. Remote players are usually rendered by interpolation between recent
authoritative samples. These are separate techniques with different failure
modes; do not add them before measuring actual latency.

Never let cosmetic prediction decide shared outcomes. If the server rejects an
attack or interaction, correct the presentation and explain the rejection
clearly rather than displaying a success-shaped response.

**Checklist**

- [ ] Does every important input produce prompt, legible feedback?
- [ ] Is movement speed consistent across frame rates?
- [ ] Do diagonal and reversed inputs behave intentionally?
- [ ] Are buffers, cancels, and action priorities explicit?
- [ ] Can players distinguish a hit, miss, block, and unavailable action?
- [ ] Have motion, flashes, and repeated sounds been checked for comfort?

## C. Movement, physics, and collision

### C1. Use one coordinate convention

Document which direction is positive on each axis, the world unit scale, the
origin of sprites, and where the character's ground anchor is. In most 2D
screen coordinates, x increases rightward and y increases downward; do not
assume math libraries, maps, and art tools use identical conventions.

World coordinates describe game space. Screen coordinates describe rendered
pixels after camera transform, zoom, and viewport scaling. Convert through
the engine's camera helpers rather than duplicating transform math.

Use seconds for velocities and acceleration unless the engine API explicitly
uses another unit. A velocity of 120 world units/second should not become
120 units per frame.

### C2. Separate visual art from physical geometry

The visible sprite is rarely a good collision body. A top-down character
usually collides using a small foot/body rectangle or circle near the ground,
not the full hair, hat, cape, or shadow. A tree often blocks at its trunk, not
its canopy. A building may use multiple wall segments and an open doorway.

Keep distinct concepts:

- **Collision body:** physical movement blocking.
- **Trigger:** overlap that can activate an event.
- **Hurtbox:** region that can receive an attack.
- **Hitbox:** region that can cause an attack.
- **Interaction range:** proximity and facing requirements for use.
- **Visual bounds:** sprite pixels used for drawing.

Make collision sizes and offsets visible in a debug view. Draw them in a
different color from trigger and attack regions. Include a way to toggle
debug overlays without changing normal presentation.

### C3. Choose collision methods by behavior

- **Static bodies:** walls, rocks, trees, and map geometry that do not move.
- **Dynamic bodies:** actors that move and need physical response.
- **Overlap checks:** pickups, interaction zones, damage zones, and triggers
  where objects should not be pushed apart.
- **Tile collisions:** efficient for grid-authored terrain when collision
  properties are maintained separately from art.
- **Explicit segments/shapes:** buildings and irregular obstacles that do not
  fit a single tile.

Collision categories/masks prevent unrelated objects from interacting. For
example, a player may collide with world blockers and enemies but overlap
interaction zones. Keep the matrix small and documented.

### C4. Update order and time steps

Separate input collection, movement integration, collision resolution,
animation selection, and rendering where the engine permits. The physics
engine should own physical resolution; avoid moving a body both manually and
through physics in the same step.

For deterministic simulation, a fixed update step can make rules easier to
reason about:

```text
accumulator += min(frameDelta, maxFrameDelta)
while accumulator >= fixedStep:
    simulate(fixedStep)
    accumulator -= fixedStep
render(interpolate(previousState, currentState, accumulator / fixedStep))
```

Clamp extreme frame deltas after tab suspension or a debugger pause. Otherwise
the simulation may attempt a large catch-up step and tunnel through
obstacles. Browser animation frames can be paused or throttled in hidden
tabs; define how local simulation and network state should resume.

Use a fixed step only when it solves a real simulation or reproducibility
need. Engine-managed Arcade Physics or a simple kinematic update may be
sufficient for a small 2D game.

### C5. Collision failure patterns

Common causes of incorrect movement include:

- The sprite origin changes but body offsets do not.
- The art uses a larger logical scale than the body.
- Static bodies are moved without refreshing their physics bounds.
- A large time step lets fast actors tunnel through thin obstacles.
- Movement and collision are applied in conflicting update loops.
- Tile art and collision layers use different indices or transforms.
- A trigger is implemented as a blocking collider.
- A body offset is changed after setting scale and becomes misaligned.
- Object depth sorting is mistaken for collision ordering.

Test corners and edges, not just straight-line movement. Test approaching
from each side, diagonal contact, narrow gaps, high speed, spawn positions,
teleports, and bridge/doorway transitions.

**Checklist**

- [ ] Is there a documented world scale, axis direction, and sprite anchor?
- [ ] Are visible bounds, collision bodies, and triggers distinguishable?
- [ ] Do static and dynamic bodies use the intended collision policy?
- [ ] Are map art and collision data aligned after scaling or camera changes?
- [ ] Does movement remain stable after a long frame or hidden tab?
- [ ] Have corners, diagonals, thin obstacles, and narrow openings been tested?

## D. Camera and spatial presentation

### D1. The camera teaches the player how to read space

A camera controls what information the player has. It affects route choice,
threat anticipation, character presence, and spatial comfort. Zooming closer
may increase emotion and sprite readability but hide nearby obstacles;
zooming out may improve navigation while shrinking characters and detail.

Tune against the intended display sizes and the actual rendered art. Do not
choose zoom by isolated screenshots at one resolution.

### D2. Follow, smoothing, and bounds

Direct follow is responsive but can look mechanical. Smoothing adds lag; too
much makes movement feel detached and can expose the edge of the world.
Dead zones allow a character to move within a stable frame before the camera
tracks. Lead can reveal the direction of travel, but can hide threats behind
the player.

Camera bounds constrain scrolling; they do not constrain world-object
placement or repair a map smaller than the viewport. Test every map edge,
including maps narrower or shorter than the camera view. Use a safe fallback
for undersized rooms.

Camera smoothing should be evaluated during starts, stops, rapid reversals,
and tight navigation. During dialogue, pause or reframe only if the change is
clear and does not disorient players.

### D3. Resolution, scaling, and pixel art

Choose a logical game resolution and an explicit resize policy. FIT preserves
aspect ratio but may letterbox; RESIZE fills the parent but can change the
visible world area. Match the mode to gameplay needs and test several aspect
ratios.

For crisp pixel art:

- Disable texture smoothing and use pixel-aware rendering options appropriate
  to the installed engine version.
- Align camera and important sprites to the intended pixel grid where
  practical.
- Prefer integer scaling for source pixels; if arbitrary viewport scaling is
  necessary, inspect the result at real size.
- Avoid accidental resampling of art and fractional transforms that cause
  shimmer.
- Keep screen-space UI legible at the smallest supported view.

In Phaser, `camera.setBounds` and the Scale Manager solve different problems:
camera bounds constrain world scrolling; scale mode controls how the game
canvas fits its parent.

### D4. Screen-space and world-space feedback

World-space labels, markers, and interaction prompts belong to places or
actors and move with the camera. Screen-space HUD elements remain fixed to
the view. Use each deliberately and avoid duplicate information.

Screen shake should have a reason, a controlled duration, and a reduced-motion
alternative. Camera movement should not obscure the source of a hit, rotate
the horizon unexpectedly, or make local co-op players lose one another.

**Checklist**

- [ ] Is the player readable without sacrificing route awareness?
- [ ] Are camera follow, bounds, and small-room behavior verified?
- [ ] Does the resize mode fit the game's actual viewport requirements?
- [ ] Are pixel edges crisp at target sizes and browser zoom levels?
- [ ] Can players find important actors and events during camera feedback?
- [ ] Are UI elements intentionally world-space or screen-space?

## E. Level design and world building

### E1. Design decisions, not acreage

A good level is not measured by square kilometers. It is measured by the
quality of choices, discoveries, interactions, and transitions it offers.
An empty field with a long walk is not exploration unless the player has
something meaningful to notice, decide, risk, or learn.

For each region, define:

- A **role** in the overall experience (hub, route, puzzle, encounter, refuge).
- A **landmark** visible or memorable enough to aid orientation.
- A **route question** (which path, what is blocked, where is the clue?).
- A **reward** for attention, risk, or mastery.
- A **transition** to a different mood, danger, or activity.

### E2. Guide without over-instructing

Use layered guidance:

1. **Composition:** light, color, framing, and silhouette point toward a
   destination.
2. **Spatial affordance:** a path, opening, bridge, stairs, or doorway implies
   movement.
3. **Environmental clue:** tracks, broken objects, unusual sound, or
   repetition suggests a cause.
4. **Character or UI hint:** dialogue or a marker clarifies only when needed.

The strongest guidance often combines cues. Do not rely on color alone,
especially for critical route or interaction information.

Landmarks should differ by shape, value, color, and location, not only by
small decorative details. A landmark should remain recognizable from the
camera distance at which players navigate.

### E3. Space, loops, gates, and shortcuts

Interconnected paths create orientation and choice. A loop can bring a player
back to known space from a new direction; a shortcut rewards exploration by
reducing later travel; a hub lets players regroup and understand progress.

Gates should communicate:

- What is blocked.
- What kind of action or knowledge may open it.
- Whether the gate is optional, temporary, or progression-critical.
- Whether teammates can help.

Avoid one-way traps unless the player has warning and recovery. Critical paths
should provide alternate cues or recovery from missed resources. A shortcut
should change a later route or reduce backtracking; a decorative locked door
is not meaningful gating.

### E4. Environmental storytelling and exploration reward

Let spaces imply events through arrangement, wear, absence, and change. A
drag mark, interrupted workbench, patched bridge, or displaced lantern can
create a question the player wants answered. Every clue should be legible
enough to interpret but need not explain the whole story.

Rewards for exploration can be:

- New route or viewpoint.
- Character detail or relationship moment.
- Useful resource or tool.
- Optional challenge.
- A visual or audio discovery.
- A shortcut, map clue, or world-state change.

Do not put a collectible behind every object. Empty space can support
composition and rest when it has intentional rhythm.

### E5. Encounter and biome composition

Place encounters where the player can understand the terrain and the threat.
Give enough space for the required actions. Use safe approaches, visible
escape routes, and breaks in pressure.

Biome identity comes from a coherent combination of palette, silhouettes,
ground texture, landmarks, ambient sound, and gameplay behavior. A biome is
not just a recolored tileset. Transition gradually or make an intentional
threshold.

**Checklist**

- [ ] Does each area have a role, landmark, route question, and reward?
- [ ] Can players orient themselves using more than a minimap marker?
- [ ] Are gates and shortcuts understandable and fair?
- [ ] Does detail density support navigation instead of hiding it?
- [ ] Are danger, safety, and rest paced intentionally?
- [ ] Does each environment tell a story through placement and change?

## F. Quest and mission design

### F1. Build objectives from player actions

A quest is a directed sequence of player-facing goals and world responses,
not simply a database record. Each objective should make clear:

- What action counts as progress.
- Where or under what conditions it can happen.
- How progress is communicated.
- What happens on completion, failure, interruption, or abandonment.
- What new choice, knowledge, access, or reward follows.

An objective can be intentionally ambiguous when discovery is the point, but
the game must still provide fair clues. “Find the missing bell clapper” can
invite investigation; “collect five identical objects with no clues” often
creates work without discovery.

### F2. Use a small explicit state machine

Represent quest stages explicitly, with legal transitions. A simple quest
might be:

```text
Unknown → Offered → Accepted → ClueFound → PassageOpened
         → ItemRecovered → Returned → Complete
```

For each transition, define the triggering event, required conditions, state
change, player feedback, and repeat behavior. Avoid a pile of booleans whose
combinations permit impossible states.

Keep objective data separate from UI strings and rendering. The client
displays state; the authoritative owner validates state changes. A local
single-player game may own quest state locally, but still benefit from clear
transitions.

### F3. Avoid repetitive fetch quests

Collection can support pacing, world knowledge, or preparation, but repeated
collection without a new decision becomes a chore. Vary the verb or context:
observe, follow, negotiate, protect, choose, use a tool, solve a spatial
problem, or coordinate with another player.

If a resource count is required, explain why it matters in the fiction and
how many are needed. Do not hide required resources behind one-time locations
without a recovery path.

### F4. Rewards and dependencies

A reward should reinforce the activity or expand a future possibility. It
may be a tool, shortcut, relationship change, information, cosmetic item, or
new challenge. Match its value to effort and avoid promising a powerful item
that the rest of the game cannot support.

Quest dependencies should be explicit and acyclic unless loops are a deliberate
feature. Define what happens when players join late, disconnect, split up, or
complete an objective twice.

**Checklist**

- [ ] Can each objective be stated as a player action?
- [ ] Are state transitions explicit and tested?
- [ ] Does the player receive clear progress and completion feedback?
- [ ] Are repetition and backtracking justified by new information or choice?
- [ ] Is every required item recoverable if missed or interrupted?
- [ ] Does the reward matter in the game's next activity?

## G. NPCs, characters, and narrative

### G1. Make a character specific through behavior

A memorable character has a want, a concern, a contradiction, and a
recognizable way of acting. Personality is stronger when it changes behavior:
a cautious keeper checks the bridge; an overconfident guide takes the wrong
fork; an eccentric collector notices objects others ignore.

Use a compact character brief:

- What do they want now?
- What do they fear or misunderstand?
- What behavior reveals this without exposition?
- How do they change when the player helps, refuses, or returns?
- What makes their dialogue recognizable?

Small casts can be more memorable than many interchangeable NPCs. Give each
important character a distinct role in the place and a useful response to
player progress.

### G2. Dialogue systems and state

Dialogue can be authored as:

- Linear sequences for concise story beats.
- Branches when player choice has meaningful consequences.
- Data-driven nodes for reusable content tools.
- State-dependent lines for reactive characters.

Do not build a generic dialogue graph engine for a single short conversation.
Start with the smallest structure that can represent actual content. Make
choices clear, preserve the current speaker and context, and allow fast
advancement or interruption according to the game's tone.

Schedules and NPC state machines are useful when movement and daily life
create meaningful world behavior. They add edge cases: pathing failures,
scene changes, simultaneous dialogue, and multiplayer synchronization. For
an early slice, a small number of stable locations and explicit states are
often better.

### G3. Narrative through play

Use the world to carry story: changed props, route access, reactions, sounds,
and visible consequences can communicate without a long dialogue block.
Dialogue should add perspective and personality rather than repeat the same
objective marker.

Narrative choice is meaningful when the game acknowledges it consistently.
Do not imply a branching moral system if every path resolves identically
without comment. A small, well-supported choice is better than many cosmetic
branches presented as consequential.

### G4. Character presentation

Silhouette, posture, movement, idle behavior, voice/audio, and reaction all
contribute to personality. Ensure character poses remain readable at gameplay
scale and against their environment. Character animation should communicate
facing and intent, not just decorative life.

**Checklist**

- [ ] Does each major NPC want something specific?
- [ ] Is personality revealed by action as well as text?
- [ ] Does dialogue respond to relevant world state?
- [ ] Are choices honest about their consequences?
- [ ] Are character silhouettes and poses readable at actual game scale?
- [ ] Can the story be understood without reading every optional line?

## H. Combat and enemy design

### H1. Design an encounter around readable decisions

A combat loop might be:

`notice tell → choose position/defense/attack → commit → resolve → recover`

Each enemy should ask a distinct question. A charging enemy tests spacing;
a guarding enemy tests timing or flanking; a support enemy changes target
priority. More health is not a new archetype.

Before adding damage numbers, define:

- What the enemy wants to do.
- How the player can read its intent.
- Which actions counter it.
- What risk accompanies each counter.
- How it recovers or changes state.
- What the player learns after a failure.

### H2. State machines and telegraphs

Keep enemy states explicit, for example:

`Idle → Notice → Approach → Telegraph → Attack → Recovery → Reposition`

Each transition should have entry behavior, duration or exit condition, and
interrupt policy. Telegraphs must be visible and timed for the intended
camera, input latency, player speed, and accessibility settings.

An attack should have a startup, active, and recovery phase. The player
needs enough time to read and respond unless surprise is specifically the
design goal. A successful dodge or block should produce clear confirmation.

### H3. Hit detection and damage

Separate attacks, hitboxes, hurtboxes, health, invulnerability, stagger, and
knockback. Decide when an attack is sampled: per frame, at a named animation
event, during an active interval, or by a projectile. Do not infer a hit from
sprite overlap alone if art overhangs or animation causes misleading contact.

Define whether a single attack can hit one target once or repeatedly. Prevent
duplicate damage caused by repeated overlap callbacks. Use stable attack
identifiers or per-attack hit sets where necessary.

Invulnerability frames can prevent rapid repeated damage but should be
communicated. Knockback must not throw players through walls or create
unrecoverable states. Test simultaneous hits, edge collisions, and high
latency in multiplayer.

### H4. Difficulty and cooperative combat

An encounter can become harder through new timing, spatial constraints,
enemy coordination, or decision pressure. Add one major new demand at a
time. A fair challenge gives players information and a viable response.

Cooperative encounters should make teamwork legible and worthwhile, not
simply multiply enemy health. Roles can emerge from position, timing, shared
resources, rescue opportunities, or simultaneous actions. Avoid requiring
perfect timing from players on distant connections unless network latency is
part of the intended challenge and a generous window is provided.

Bosses need a readable cycle, meaningful phase changes, safe learning
opportunities, and a satisfying resolution. Do not add phases solely to
extend fight duration.

**Checklist**

- [ ] Does every enemy have a distinctive decision it asks of the player?
- [ ] Are intent, active frames, and recovery readable?
- [ ] Are damage and hit repetition rules explicit?
- [ ] Can players recover from knockback, interruption, and network delay?
- [ ] Does difficulty add a new decision instead of only more health?
- [ ] Does co-op change what players do, not just the enemy's HP?

## I. Progression, items, and rewards

### I1. Expand possibility before increasing numbers

Progression is strongest when it changes what players can do, where they can
go, or how they approach a problem. More damage or health can be useful, but
pure numerical growth often makes old content trivial and new content
inflated.

Prefer a mix of:

- **Capability:** new movement, interaction, or combat options.
- **Access:** routes, regions, characters, or challenges.
- **Expression:** appearance, build choices, or play style.
- **Knowledge:** maps, clues, enemy patterns, or recipes.
- **Relationship:** new interactions or social context.
- **Mastery:** player skill earned through practice.

Every progression track needs a reason to exist and a reasonable stopping
point. Do not introduce multiple currencies or upgrade trees before the core
loop demonstrates a need for them.

### I2. Inventory and item rules

Define item identity, stack behavior, quantity limits, use context, ownership,
tradeability, and persistence before building UI. Keep item definitions
separate from mutable instances where durability, quality, or unique state
exists.

An inventory should help the player make decisions. Useful information
includes item purpose, quantity, relevant comparison, and available action.
Avoid forcing constant sorting or obscure capacity rules unless inventory
management is an intentional challenge.

### I3. Economy, crafting, and balance

Model sources and sinks:

`net supply over time = produced resources - consumed resources - losses`

If resources only enter the economy and never leave, scarcity disappears. If
every system consumes the same rare resource, players may feel trapped.
Measure acquisition rates and total costs through actual play, not spreadsheet
precision alone.

Crafting recipes should connect to exploration or player goals. Discovery of
a recipe, availability of its materials, and usefulness of the result should
form one understandable chain. Do not make crafting mandatory merely because
the game has a crafting menu.

### I4. Rewards without grind

A reward should arrive at a useful cadence and be legible at the moment it is
earned. Rare drops should have a clear source, a reasonable retry path, and
value beyond a tiny percentage increase.

Use playtest data to find repeated actions, idle farming, or resource
hoarding. The answer may be to change the activity or remove a resource, not
to add more currencies.

**Checklist**

- [ ] Does progression create new choices or access?
- [ ] Are item rules, persistence, and ownership explicit?
- [ ] Are sources and sinks understandable?
- [ ] Is crafting optional or necessary for a documented reason?
- [ ] Do rare rewards have a fair acquisition and retry path?
- [ ] Can the game remain enjoyable without grind or one activity?

## J. Multiplayer game development

### J1. Choose an authority model

For a small cooperative online game, a common starting point is a
server-authoritative room:

```text
Client input intent
       ↓
Room validates identity, rate, range, and current state
       ↓
Server applies movement or game rule
       ↓
Room state is synchronized to clients
       ↓
Clients render, interpolate, and show feedback
```

The server owns outcomes that affect shared state: positions when
authoritative movement is required, resource claims, quest transitions,
combat damage, inventory changes, gates, and rewards. Clients own input
collection, animation, sound, camera, and presentation. A client message is a
request, not proof that an action succeeded.

For a purely local prototype, client-side rules may be enough. Do not add a
server-authority architecture to a game that does not need it; equally, do
not trust clients with competitive or shared outcomes in an online game.

### J2. Movement synchronization

Three common techniques solve different problems:

- **Client prediction:** immediately simulate the local player's input to
  reduce perceived delay.
- **Reconciliation:** apply authoritative corrections and replay unacknowledged
  input when prediction differs.
- **Interpolation:** display remote actors between received authoritative
  states to smooth network updates.

Extrapolation predicts beyond the latest received state. It can reduce
perceived lag but becomes visibly wrong when an actor turns, collides, or
stops. Use it only when its error behavior is acceptable.

A practical input protocol may include:

```ts
interface MoveIntent {
  sequence: number;
  directionX: -1 | 0 | 1;
  directionY: -1 | 0 | 1;
}

interface PlayerSnapshot {
  x: number;
  y: number;
  facing: "up" | "down" | "left" | "right";
  acknowledgedInput: number;
}
```

This is illustrative, not a required schema. Bound values, validate sequence
and rate, and never accept arbitrary client coordinates as authoritative
movement. Choose snapshot and input rates by measurement; a rate that is too
low looks choppy, while a rate that is too high wastes bandwidth and CPU.

### J3. Latency, jitter, and transport

Latency is the round-trip delay; jitter is variation in that delay; packet
loss means some data never arrives. WebSockets provide ordered, reliable
messages over TCP, which is practical for room state and game actions but can
experience head-of-line delay when packets are delayed. It is not a
replacement for UDP in latency-critical action games.

Design around measured conditions:

- Track round-trip latency and state age.
- Interpolate remote movement from a short buffered history.
- Avoid requiring frame-perfect coordination across countries.
- Keep messages small and avoid sending unchanged state unnecessarily.
- Rate-limit input and reject invalid or duplicate actions.
- Provide visible connection, reconnect, and failure feedback.
- Test latency, jitter, disconnects, and recovery rather than only localhost.

### J4. Room state and lifecycle

A room is a bounded session context, not automatically a persistent world or
account system. Define:

- Room capacity and join rules.
- What happens when a player leaves or reconnects.
- Which state survives a disconnect and for how long.
- Whether the room closes when empty.
- How late joiners learn current state.
- What happens when the authoritative server restarts.

Keep persistent character records separate from ephemeral room state. A room
may contain current location, connected players, temporary health, and shared
quest stage. Durable character progression needs a separate data and save
policy if/when implemented.

### J5. Server validation and duplicate requests

For every client request, validate:

1. The sender is a current room member.
2. The action is legal in the current state.
3. The target exists and is within permitted range.
4. Required inventory, permissions, and cooldowns are satisfied.
5. The request is within rate and payload limits.
6. Applying it once cannot be repeated to duplicate rewards.

Make shared interactions idempotent where possible. Use unique request IDs
or authoritative state transitions so retries do not duplicate collection,
damage, or rewards. Apply related changes atomically when possible.

Never rely on hidden client code as cheat prevention. Validate on the server
and log useful state transitions without recording secrets or excessive
personal data.

### J6. Shared quests and cooperative design

Choose whether progress is personal, party-shared, or world-shared. Make the
choice visible to players. Define behavior for players who join late, leave,
complete an objective simultaneously, or fail to contribute directly.

Good cooperative mechanics create communication, complementary roles,
shared risk, rescue opportunities, or synchronized decisions. Simply giving
every player the same objective may be convenient but does not guarantee
cooperation.

Do not turn every task into a mandatory two-person lock. Provide solo
alternatives or a clear multiplayer-only boundary according to the game's
audience and design.

### J7. Multiplayer test strategy

Test with at least two clients and different network paths. Simulate latency
and disconnects. Check:

- Both clients see the same room and player identities.
- Join/leave state is correct and stale actors are removed.
- Movement remains coherent through collision and rapid turns.
- Simultaneous claims cannot duplicate resources.
- A rejected request gives consistent feedback.
- Reconnect restores only the state the design promises.
- Hidden tabs and throttled frames do not corrupt server authority.

**Checklist**

- [ ] Is every shared outcome owned by an explicit authority?
- [ ] Are messages intents with typed, bounded payloads?
- [ ] Are movement prediction and remote interpolation tested separately?
- [ ] Are action range, state, rate, and duplicate requests validated?
- [ ] Is room lifetime distinct from character persistence?
- [ ] Has the game been tested outside localhost with realistic latency?
- [ ] Are reconnect and disconnect outcomes visible and predictable?

## K. Art direction and visual development

### K1. Establish a visual contract

Art direction is a set of consistent choices, not a pile of attractive
assets. Define a compact visual contract:

- Perspective and camera angle.
- Logical pixel or world scale.
- Palette and value range.
- Outline weight and edge treatment.
- Character-to-tile proportions.
- Shape language for safe, dangerous, and interactive objects.
- Lighting direction and environmental contrast.
- Density and animation style.
- UI materials, typography, and icon language.

Use a representative scene to test the contract before producing a large
asset library. Compare assets at actual game scale and under final camera
movement, not only in a sheet viewer.

### K2. Readability and composition

Silhouette is the first read; internal detail is secondary. A character should
be distinguishable from foliage by shape, value, motion, and color. Do not
rely on hue alone to convey danger, ownership, or interaction.

Composition directs attention through focal contrast, leading lines, framing,
negative space, and scale. Give landmarks room to breathe. Avoid using the
same level of detail everywhere; the player should know where to look first.

Use shape language consistently but not mechanically. Rounded, low-contrast
forms may suggest safety; sharper contrasts may suggest danger. Exceptions
can create surprise, but should be intentional.

### K3. Pixel-art and tile fundamentals

Pixel art depends on consistent pixel clusters, deliberate edges, palette
control, and stable scaling. More pixels do not automatically mean more
detail. Avoid noisy single-pixel speckling that reads as compression rather
than material.

For a tile-based world:

- Establish a logical grid and keep collision aligned to it.
- Create transitions for edges, corners, shorelines, and mixed surfaces.
- Vary large patches coherently instead of randomizing every tile.
- Break repeated patterns with clusters and authored landmarks.
- Use autotile rules only when their outputs stay visually plausible.
- Keep decorative overhang and collision footprints separate.

Use texture atlases/spritesheets when asset count, loading, or batching
benefits justify them. Keep source files and licenses organized. Use
nearest-neighbor/integer scaling where suitable and inspect arbitrary
viewport scaling explicitly.

### K4. Layers, occlusion, and depth

Separate ground, low props, actors, tall props, foreground canopy, effects,
and UI as needed. For top-down scenes, sorting by the actor's ground/feet
position usually works better than sorting by sprite top-left. Large objects
may require split trunk/canopy layers so characters can pass behind the
canopy while remaining in front of the trunk.

Shadows communicate grounding and height. Keep them consistent with light
direction and object footprint. Ambient shadows should support legibility,
not become a dark outline around every object.

Foreground elements can frame a scene or partially obscure the player. Fade
or clip them when they hide important action. Water, foliage, particles, and
lighting should reinforce space without obscuring collision or route cues.

### K5. Asset pipeline and licensing

Record source, creator, exact license, attribution requirements, modifications,
and intended use. Verify license terms at the original source; an asset
appearing in a search result or screenshot does not grant usage rights.
Never extract commercial sprites, maps, UI, or audio from reference games.

Keep export dimensions, frame order, anchor points, naming, and palette
conventions documented. Automate only stable repetitive steps. Do not add a
large art toolchain before the project has assets that need it.

**Checklist**

- [ ] Are perspective, palette, scale, and outline treatment consistent?
- [ ] Is the protagonist readable against the busiest and darkest scenes?
- [ ] Do terrain transitions and silhouettes look intentional at play scale?
- [ ] Are foreground, actor, and prop depths correct while moving?
- [ ] Are shadows and effects clarifying rather than masking gameplay?
- [ ] Is every third-party asset's source and license recorded?

## L. Animation

### L1. Animate states, not decoration

Animation should communicate what an actor is doing and whether the player
can act. Typical states include idle, locomotion, interaction, attack,
hit/stagger, and defeat. Build only the states required by current gameplay.

Use explicit state transitions and priority:

```text
idle ↔ move
move → attack → recovery → idle/move
any state → hit (if interruptible)
```

Decide which states can be cancelled, which events are gameplay-critical,
and which are purely visual. Keep authoritative combat timing on the
appropriate game simulation, not dependent on the client finishing an
animation.

### L2. Timing, anchors, and frames

Animation timing shapes weight and responsiveness. Anticipation gives an
action a readable start; follow-through makes it feel physical; recovery
communicates when control returns. Use frame duration intentionally rather
than assuming a uniform frame rate is ideal.

Keep feet or ground anchors consistent across directional frames. Use
consistent frame dimensions when possible. Check that weapon tips, shadow,
collision body, and interaction range remain aligned while frames change.

Use animation events for meaningful presentation moments, but avoid using a
visual event as the sole authority for damage or resource changes in a
networked game.

### L3. Directional readability

For top-down characters, decide direction conventions and which animations
need distinct poses. Check silhouettes facing toward, away from, and across
the camera. Test the smallest sprite scale and ensure important equipment
does not hide the face or action.

**Checklist**

- [ ] Does each animation communicate state and control availability?
- [ ] Are frame rate, loop, cancel, and interruption rules defined?
- [ ] Do anchors and collision relationships remain stable across frames?
- [ ] Are essential actions resolved by game logic, not only animation events?
- [ ] Are poses readable at actual screen scale?

## M. Audio and music

### M1. Give audio a job

Audio can signal state, location, distance, material, danger, reward, or
character. Assign sounds to categories such as music, ambience, UI, movement,
combat, and voice. Use distinct transients for actions that players must
recognize quickly.

Music should support mood and pacing. Loops need clean boundaries and
appropriate variation. Location transitions can crossfade, layer, or change
at a musical boundary; avoid abrupt volume jumps.

### M2. Browser audio constraints

Browsers may block audible autoplay until a user gesture. Create or resume
audio in response to an explicit interaction and provide a clear mute/volume
control. Handle a rejected play/resume promise visibly or quietly according
to the product's error policy; do not assume audio is available.

Reuse a managed audio context where appropriate. Avoid starting duplicate
music when scenes restart or reconnect. Pause or attenuate local audio when
the page becomes hidden if that fits the game. A hidden-tab local pause must
not silently imply that an online server-side world has paused.

### M3. Mix and accessibility

Keep dialogue intelligible over ambience and effects. Provide separate
category levels when the game benefits from them. Important sound cues need
visual alternatives; meaningful dialogue needs readable text or captions.
Check mono compatibility, clipping, repeated effects, and loudness fatigue.

Spatial audio is useful when direction or distance matters. Do not add it
just because the engine supports it; a stereo-only mix may be clearer for a
small top-down game.

**Checklist**

- [ ] Does each important sound communicate a useful state?
- [ ] Does audio start only under browser policy and player intent?
- [ ] Are duplicate tracks and overlapping repeated effects prevented?
- [ ] Can players mute or balance important audio categories?
- [ ] Are important sound cues available visually or through captions?

## N. UI and UX

### N1. Put the game before the interface

The HUD should answer questions players need during play: current objective,
health or other critical status, available interaction, and shared-player
state. Every element should justify its visual weight. Avoid permanent UI for
information that is rarely needed.

Use hierarchy: primary state first, secondary information on demand, detailed
systems in focused screens. A dialogue panel should not obscure the speaker
or an urgent hazard. Keep interaction prompts near their subject when that
reduces search.

### N2. Menus and interaction

An interaction needs a visible affordance, a clear target, and confirmation.
Use consistent verbs for actions. Make keyboard navigation, focus, back,
cancel, and confirmation rules explicit. Do not make icon-only actions depend
on color or guesswork.

Inventory screens should help answer a player question: what can I use, what
changed, or what is relevant here? Comparison, sorting, filters, and
tooltips are useful only if the inventory has enough items and decisions to
justify them.

### N3. Accessibility and responsive UI

Support remapping or multiple input schemes where feasible. Provide readable
text, contrast, scalable UI, reduced motion, and visual alternatives to
important audio cues. Do not encode critical state only by color, sound, or
subtle animation.

Test keyboard-only use, color-vision differences, text scaling, and narrow
viewports. Preserve critical function when the screen changes; rearrange
information instead of hiding essential actions.

### N4. UI state and feedback

UI should be derived from game state rather than maintaining a conflicting
copy. Distinguish loading, empty, unavailable, success, and error states.
Show an action as pending when server confirmation is required; confirm it
only after authoritative success.

**Checklist**

- [ ] Is the most important information visible at the moment it matters?
- [ ] Can players identify and activate interactions without guessing?
- [ ] Are focus, cancel, and keyboard navigation consistent?
- [ ] Is critical information communicated through more than one channel?
- [ ] Does UI adapt to supported sizes and text scaling?
- [ ] Are pending and confirmed network actions visually distinct?

## O. Game architecture and programming

### O1. Let architecture follow actual change

Separate systems by responsibility and reasons to change. A small game can
start with a scene, a few focused systems, and explicit data structures. Do
not build an entity-component framework, plugin bus, or generalized content
editor before concrete features demand it.

Useful boundaries include:

- Input collection and mapping.
- Simulation/rules.
- Collision and navigation.
- Rendering and animation.
- Audio and UI presentation.
- Networking and persistence.

Keep boundaries lightweight. A module is useful when it clarifies ownership,
improves testing, or isolates a likely change. Excessive one-method wrappers
and abstraction layers make simple behavior harder to follow.

### O2. Scenes, state, and data

Scenes own presentation lifecycle, not necessarily every rule. Use explicit
state machines for actors, quests, menus, and room phases when states and
transitions matter. Prefer discriminated unions or enums over unrelated
booleans that permit invalid combinations.

Data-driven definitions are useful for content that changes frequently or
needs non-programmer iteration. They introduce validation and schema work;
keep stable logic in code and content data in the smallest useful format.
Separate authored definitions from runtime state.

### O3. Events and ownership

Use direct function calls for local, clear dependencies. Use events when
producers and consumers are genuinely decoupled or when multiple listeners
need a lifecycle event. Document ownership, payload, and cleanup. Unbounded
global event buses make control flow hard to trace and leaks easy to create.

A single owner should be identifiable for important state. UI should not
write game state through hidden side channels. If two modules can both
authoritatively mutate a value, define the synchronization rule or choose one
owner.

### O4. Type safety, errors, and configuration

Use strict types to make invalid states harder to express. Validate external
input, loaded content, saved data, and network payloads at boundaries.
TypeScript types do not validate JSON at runtime.

Surface errors with context. Avoid broad catches that hide failures, silent
defaults that change game rules, and success-shaped fallbacks. Use
configuration for values likely to be tuned; avoid making every constant
configurable without a design need.

### O5. Saves and serialization

Define which state is durable, when it is saved, how schema upgrades work,
and how corrupted or partial data is handled. Version save formats. Do not
serialize transient engine objects, display lists, physics instances, or
functions directly. Convert to a stable data model.

Test older saves, interrupted writes, missing optional fields, and invalid
values. Do not introduce a persistence provider until product requirements
and lifecycle are understood.

### O6. Keep world content out of rendering code

Avoid hard-coding every map coordinate into giant scene constructors.
Separate authored level data, collision properties, and view rendering when
the level becomes large enough to benefit. For a tiny prototype, a focused
hand-authored module can be clearer than adding a map editor or asset
pipeline.

**Checklist**

- [ ] Is each important state owned by one clear module?
- [ ] Are presentation and game rules separated where it improves testing?
- [ ] Are invalid states and external payloads checked?
- [ ] Are event listeners and scene resources cleaned up?
- [ ] Is data-driven architecture justified by content scale?
- [ ] Are persistence and room state clearly distinct?

## P. Performance and optimization

### P1. Measure before optimizing

A slow frame can come from CPU simulation, JavaScript allocation, physics,
texture uploads, rendering, browser layout, or garbage collection. Identify
the bottleneck with browser devtools, engine stats, and a representative
scene. Record frame time, not just average FPS.

Optimize the hot path that the profiler identifies. Do not pool every object,
rewrite a renderer, or reduce readability based on intuition.

### P2. Rendering and memory

Keep texture dimensions and asset sizes appropriate to the target devices.
Atlases can reduce texture switches and simplify loading, but oversized
atlases waste memory and complicate updates. Reuse shared textures and avoid
creating new textures or objects every frame.

Object pooling helps when allocation churn is measured and objects are
frequently created/destroyed. It adds reset-state bugs; do not pool stable
scene objects without a need.

Use culling for large worlds, avoid drawing invisible high-cost effects, and
limit full-screen filters. Profile the actual WebGL/Canvas path and target
browsers.

### P3. Simulation and networking

Bound physics bodies and collision checks to relevant nearby objects. Use
spatial partitioning only when simple queries demonstrably become costly.
Avoid expensive pathfinding or collision scans every render frame when they
can be scheduled or cached.

Network optimization begins with message relevance: send state that changed,
batch related updates, and keep payloads bounded. Track bandwidth and update
frequency. Lower rates may harm smoothness; higher rates increase load.
Measure both.

### P4. Browser-specific behavior

`requestAnimationFrame` can be throttled or paused in hidden tabs. Test
visibility changes, resizing, backgrounding, browser zoom, and context loss
where applicable. Do not assume a desktop development machine represents
low-power hardware or a slow connection.

**Checklist**

- [ ] Is a reproducible performance problem measured?
- [ ] Is the bottleneck known before changing architecture?
- [ ] Are allocations, textures, and physics work bounded?
- [ ] Are network rate and bandwidth measured under two clients?
- [ ] Have target browsers, devices, and hidden-tab behavior been checked?

## Q. Testing and quality assurance

### Q1. Test layers

- **Unit tests:** deterministic rules, calculations, state transitions.
- **Integration tests:** interactions between room, persistence, content, and
  systems.
- **Browser tests:** input, camera, rendering, resizing, audio unlock, and
  actual flows.
- **Playtests:** clarity, enjoyment, pacing, difficulty, and social behavior.
- **Regression tests:** previously fixed failures remain fixed.

Choose a test at the level where the failure occurs. A unit test cannot prove
that a player sees the right animation at a 1024-pixel viewport. A screenshot
cannot prove server validation of simultaneous claims.

### Q2. Playtesting and observation

Give testers a task without explaining the intended solution. Observe what
they look at, where they stop, what they try, what they misunderstand, and
what they repeat. Ask open questions after play; avoid leading them toward
your preferred feature.

Separate preference from usability and evidence. One player disliking a genre
is not proof that an interaction is unclear. Repeated hesitation at the same
landmark is evidence worth investigating.

### Q3. Regression and edge cases

Test after changing controls, camera, scale, physics, scene creation, and
asset dimensions. Useful edge cases include:

- High and low frame rates.
- Viewport resize and browser zoom.
- Repeated input and key rollover.
- Player at world bounds and map corners.
- Collision near diagonal obstacles.
- Missing or corrupt content assets.
- Simultaneous interaction requests.
- Network delay, disconnect, reconnect, and duplicate messages.
- Save from an older schema or interrupted write.
- Hidden tab followed by resume.

### Q4. Reproducible bug reports

A useful bug report includes build/commit, browser/device, exact steps,
expected and actual result, frequency, relevant logs, and a short recording
or screenshot if appropriate. Capture state values at the failure boundary;
avoid noisy logs with no context.

**Checklist**

- [ ] Are deterministic rules covered by focused tests?
- [ ] Are critical flows tested in the real browser?
- [ ] Has another player tried the level without instruction?
- [ ] Are multiplayer and persistence edge cases exercised?
- [ ] Are bugs reproducible from written steps and build identifiers?
- [ ] Are performance claims based on measurements?

## R. Production and development workflow

### R1. Work in small, demonstrable slices

Break work into changes that produce visible or testable results. Each
milestone should have an objective, player-facing outcome, dependencies,
acceptance criteria, risk, and fallback. Avoid milestones defined only by
internal activity such as “refactor engine.”

Prioritize by player value, risk reduction, dependency, and cost. A networking
proof may outrank map expansion when remote play is a core requirement. A
small vertical slice should test representative art, controls, content, and
technology together.

### R2. Manage scope and uncertainty

List assumptions and risks before committing to a large feature. Prototype
the riskiest assumption early. Mark features as required, optional, and
explicitly out of scope. When time shrinks, cut breadth before reliability,
clarity, or the central loop.

Do not turn every idea into a permanent system. Playtest the smallest
version. Keep a backlog of deferred ideas without letting it become a
promise.

### R3. Asset and team workflow

Agree on naming, coordinate scale, anchors, palette, and export format
before producing many assets. Keep source assets, exports, provenance, and
licenses traceable. Review art in engine, not just in a drawing tool.

For small teams, assign ownership by outcome and interface. Define who owns
shared state and map data. Keep integration work visible and reserve time
for testing. Parallel work is useful only when interfaces and dependencies
are clear.

### R4. Git and AI-assisted development

Use small commits or reviewable diffs with descriptive intent. Do not revert
unrelated user changes. Inspect the current implementation before editing.
Keep changes scoped, preserve working behavior, and run the narrowest useful
check followed by broader checks when risk warrants it.

For AI coding agents:

- Provide the player-facing goal, repository constraints, and acceptance
  criteria.
- Ask for inspection before broad edits.
- Keep one clear owner for code changes and shared state.
- Require the agent to distinguish verified behavior from assumptions.
- Review generated assets, licenses, state transitions, and error handling.
- Do not accept “build passes” as proof of gameplay quality.

### R5. Release preparation

Before sharing a build, verify fresh install/startup, supported browsers,
controls, errors, asset licensing, loading behavior, and recovery after
disconnect or failure. Provide a concise build/version identifier and known
limitations. Use staged playtests before broad release.

**Checklist**

- [ ] Does every milestone end in a player-visible or testable outcome?
- [ ] Are risks, dependencies, and fallbacks explicit?
- [ ] Is a playable build produced early enough for feedback?
- [ ] Are asset rights and team ownership clear?
- [ ] Are changes reviewable and isolated from unrelated work?
- [ ] Has the actual release candidate been tested in target conditions?

## S. Common development mistakes

| Mistake | Why it happens and consequence | Prevention |
|---|---|---|
| Adding features before a core loop works | Features feel productive, but the game becomes a menu of disconnected systems. | Prototype the loop; require each feature to strengthen a player decision or outcome. |
| Designing systems before validating their usefulness | The design is based on imagined needs; expensive tools survive after the need disappears. | Build a small playable test and remove systems that do not improve it. |
| Polishing visuals while controls feel poor | Art produces visible progress; bad feel makes every later feature harder to enjoy. | Test movement and interaction with crude art before investing in polish. |
| Making a world large but empty | Map size is mistaken for exploration. Players spend time crossing space without new choices. | Design landmarks, route questions, rewards, and pacing before adding area. |
| Decorating every open tile | Detail is mistaken for quality; navigation and focal points become noisy. | Vary density and preserve negative space; test route readability at gameplay scale. |
| Writing repetitive fetch quests | Counts are easy to implement but add little decision-making. | Change the verb, reveal new information, or make the collection serve a meaningful preparation choice. |
| Adding many currencies | A currency appears to create progression but increases cognitive load and balance work. | Add a currency only when it creates a distinct decision or economy sink. |
| Overcomplicating inventory and crafting | Genre expectations encourage menus before content needs them. | Start with the smallest item set and validate actual player decisions. |
| Making combat harder instead of more interesting | More HP and damage are easy tuning knobs but create repetition or unfairness. | Add readable patterns, space, timing, and counterplay one at a time. |
| Mixing incompatible art | Individual assets look good alone but differ in scale, palette, lighting, or perspective in game. | Establish a visual contract and review the full scene in engine. |
| Using art as collision geometry | Sprite bounds are convenient but often include transparent or decorative pixels. | Define foot/body colliders and test against visible landmarks with debug overlays. |
| Ignoring camera edges and aspect ratios | A scene works in one editor window but hides routes or exposes map borders elsewhere. | Test multiple target sizes, camera bounds, and undersized rooms early. |
| Making UI unreadable or obstructive | The HUD grows with feature count and hides play. | Prioritize critical information, use progressive disclosure, and test at smallest size. |
| Repeating generic NPC interactions | Dialogue is added for volume rather than character or world change. | Give each NPC a want, behavior, and state-sensitive response; cut lines that repeat UI. |
| Balancing progression only with bigger numbers | Numerical growth is easy to count but can invalidate earlier content. | Add capabilities, access, expression, knowledge, and mastery alongside stats. |
| Overengineering multiplayer | Prediction, persistence, matchmaking, and scaling are built before one room is proven. | Prove two clients join and share one authoritative outcome before expanding. |
| Trusting client-reported outcomes | It is simpler to send final positions or rewards, but shared state becomes inconsistent and easy to manipulate. | Send intent; validate identity, state, range, rate, and outcome on the server. |
| Ignoring network edge cases | Localhost hides latency, disconnects, duplicate requests, and late joins. | Test separate networks, simulate delay, and define reconnect/state behavior. |
| Excessive abstraction | Generic frameworks obscure simple control flow and slow iteration. | Introduce an abstraction only after repeated concrete cases reveal a stable boundary. |
| Monolithic classes | A single class accumulates unrelated responsibilities and becomes risky to change. | Split by ownership and change reason, not by arbitrary line count. |
| Adding dependencies casually | A small feature imports maintenance, security, bundle, and compatibility costs. | Prefer built-in capabilities; document a concrete need and evaluate alternatives first. |
| Premature optimization | Complexity is added without a measured bottleneck. | Profile representative play, optimize the actual hot path, then remeasure. |
| Testing only compilation | A build cannot prove input feel, clarity, accessibility, network correctness, or fun. | Combine builds, rule tests, browser tests, and player observation. |
| Planning indefinitely | Plans feel safe but do not expose whether the game is enjoyable or technically feasible. | Time-box planning and produce the smallest relevant playable proof. |

**Checklist**

- [ ] Is there a working loop before adding breadth?
- [ ] Is each system justified by observed player value?
- [ ] Are scope and risks explicit?
- [ ] Are art, collision, UI, and network behavior tested in context?
- [ ] Is complexity being added to solve a measured or demonstrated problem?

## T. Practical engineering standards

Use these as defaults, not unbreakable laws:

1. **Player outcome first.** Describe what the player can do or understand
   after the change.
2. **Inspect before editing.** Read relevant code, docs, tests, scripts, and
   the worktree. Preserve unrelated work.
3. **One clear owner per important state.** Make reads and writes traceable.
4. **Explicit transitions.** Represent meaningful states and legal changes;
   avoid contradictory boolean combinations.
5. **Small modules, not a framework by default.** Split where ownership,
   testing, or change patterns become clearer.
6. **Keep rules testable.** Avoid putting all behavior inside rendering or
   browser callbacks.
7. **Separate data from presentation when it helps.** Do not create a
   separate data layer for trivial one-off values.
8. **Align visual and physical representations.** Keep anchors, collision,
   interactions, and render scale in agreement.
9. **Validate boundaries.** Runtime-check network input, loaded data, and
   saves; static types alone do not validate external values.
10. **Treat multiplayer messages as requests.** Validate authoritative
    outcomes on the server.
11. **Design for failure and recovery.** Handle loading errors, disconnects,
    duplicate actions, invalid saves, and missing assets visibly.
12. **Use values that designers can tune.** Name and centralize values that
    playtesting is likely to change; do not turn every value into a settings
    panel.
13. **Keep dependencies intentional.** Evaluate bundle, license, security,
    maintenance, and runtime costs.
14. **Test the exact claim.** If the requirement says two remote clients, test
    two remote clients, not two local tabs.
15. **Verify after changes.** Run targeted tests, type checks, builds, and
    browser checks proportionate to risk.
16. **Communicate uncertainty.** Label hypotheses, provisional values, and
    untested paths.
17. **Document decisions that are hard to rediscover.** Explain non-obvious
    ownership, invariants, formats, and trade-offs; avoid comments that merely
    narrate code.
18. **Prefer preserving behavior.** Change what the request requires and
    test directly related behavior.

### Fast reference: useful rules of thumb

- A core loop should fit in a sentence and be testable in a short session.
- Teach one major new mechanic at a time, then combine known mechanics.
- Make the intended action and its feedback legible before adding complexity.
- Design the collision body around gameplay contact, not transparent sprite
  margins.
- Keep an interaction's range, facing, and eligibility rules consistent.
- If an area has no decision, discovery, story, or pacing role, reconsider its
  size.
- If every collectible is mandatory, the game has little meaningful choice.
- Add one new combat demand at a time and preserve counterplay.
- Use client prediction for feel, not for authority.
- Interpolate remote movement; do not snap remote players to every packet.
- Keep room/session state separate from durable character progression.
- Test map edges, corners, and aspect ratios, not just the center.
- Profile before pooling, batching, or rewriting.
- A vertical slice should prove a representative experience, not merely
  demonstrate that every package starts.
- When behind schedule, cut optional systems before testing and recovery.
- A build passing means the code built; it does not mean the game is clear,
  fair, accessible, fun, or remotely playable.

## U. Game-design examples: principles to transfer

These are high-level observations about design approaches, not instructions
to reproduce a game's art, characters, maps, dialogue, or exact mechanics.
The same principle may be inappropriate for a different audience or genre.

| Reference | Transferable lesson | Apply carefully |
|---|---|---|
| **Super Mario** | Movement, jump arcs, enemy timing, and camera framing can make a small set of verbs expressive. | Do not assume every game needs precision platforming or identical air control. |
| **The Legend of Zelda** | Reusable objects and spatial puzzles teach players to recognize affordances and apply knowledge in new places. | Avoid designing every obstacle as a locked door waiting for a key. |
| **Portal** | Introduce a mechanic safely, then recombine it with known rules so the player feels clever. | A puzzle's solution should not depend on hidden physics or arbitrary exceptions. |
| **Celeste** | Consistent control rules and forgiving timing windows can support high challenge without making inputs feel unreliable. | Precision challenge still needs accessibility options and a suitable audience. |
| **Hollow Knight** | Strong landmarks, interconnected routes, and shortcuts can make exploration and return trips meaningful. | Backtracking needs new information, route options, or changing context. |
| **Dark Souls / Elden Ring** | Clear enemy tells, readable commitment, world landmarks, and risk/reward can make uncertainty compelling. | Do not copy punitive failure, opaque systems, or difficulty for its own sake. |
| **Hades / Dead Cells** | Short repeated runs can support experimentation when each run changes decisions and persistent unlocks widen options. | Roguelike resets and meta-progression are not universal retention tools. |
| **Stardew Valley** | Familiar places, routine, social familiarity, and small changes can create attachment over time. | QLab's adventure loop should not require farming or imitate another game's schedule. |
| **Terraria / Minecraft** | Discoverable resources and interacting tools can make exploration itself productive. | Open-ended systems multiply content and edge cases; bound early scope. |
| **Undertale** | Character reactions can make player behavior feel acknowledged and connect mechanics to narrative. | Consequences must be credible and supported, not implied by choices that have no response. |
| **Eastward / CrossCode** | Deliberate composition, character staging, and expressive environments can make authored spaces memorable. | Treat these as broad presentation references; do not copy asset designs, layouts, or signatures. |

**Checklist**

- [ ] Is the borrowed lesson stated independently of the source game's IP?
- [ ] Does it support this game's pillars and audience?
- [ ] Have the source game's trade-offs been considered?
- [ ] Is the implementation original in art, content, and expression?

## V. Glossary

| Term | Meaning |
|---|---|
| **Agency** | The player's sense that actions and choices cause understandable outcomes. |
| **Animation event** | A callback or signal associated with a point in an animation; it should not automatically be treated as authoritative game logic. |
| **Authority** | The system or process that decides the valid shared state. |
| **Coyote time** | A short grace period for an action after its strict condition has ended, commonly a jump after leaving a ledge. |
| **Core loop** | The repeated sequence of actions and outcomes that defines the main play experience. |
| **Delta time** | Elapsed time between simulation/render updates, usually expressed in seconds or milliseconds. |
| **Extrapolation** | Predicting an object's future state beyond the latest received network sample. |
| **Flow** | A state of focused engagement associated with clear goals, feedback, and appropriately matched challenge; not a universal score. |
| **Hitbox / hurtbox** | A region that causes an attack / a region that can receive one. |
| **Idempotency** | Applying the same request more than once has no additional effect after the first valid application. |
| **Interpolation** | Estimating a smooth state between known samples. |
| **Input buffer** | A short-lived stored input that can trigger when an action becomes available. |
| **Landmark** | A distinctive environmental feature that helps a player navigate or remember a place. |
| **Meta-progression** | Persistent unlocks or changes that carry across runs or sessions. |
| **Pillar** | A small number of experience qualities used to make design and scope decisions. |
| **Prediction / reconciliation** | Local immediate simulation / correction to authoritative state after server updates. |
| **Risk-reward** | A choice where a possible gain is balanced against a visible cost, danger, or opportunity cost. |
| **State machine** | A model with explicit states and permitted transitions. |
| **Telegraph** | A readable signal that communicates an upcoming action or hazard. |
| **Vertical slice** | A small but representative playable sample of the intended experience and production constraints. |
| **World-space UI** | Interface attached to a location or actor in the game world. |

## W. Curated technical references

Use official documentation for API details and re-check version-specific
behavior against the dependencies actually installed in the project.
Phaser's current concept docs may evolve independently from the Phaser 3
version used by a repository; the Phaser 3.90 API link is included for
version-specific reference.

### Phaser and 2D rendering

- [Phaser 3.90 API documentation](https://phaser.io/oss/docs/api-documentation/3.90.0/api-documentation)
- [Phaser scenes](https://docs.phaser.io/phaser/concepts/scenes)
- [Phaser cameras](https://docs.phaser.io/phaser/concepts/cameras)
- [Phaser Scale Manager](https://docs.phaser.io/phaser/concepts/scale-manager)
- [Phaser Arcade Physics](https://docs.phaser.io/phaser/concepts/physics/arcade)
- [Phaser animations](https://docs.phaser.io/phaser/concepts/animations)
- [Phaser sprites](https://docs.phaser.io/phaser/concepts/gameobjects/sprite)

### Colyseus and browser platform

- [Colyseus rooms](https://docs.colyseus.io/room)
- [Colyseus client SDK](https://docs.colyseus.io/sdk)
- [Colyseus reconnection](https://docs.colyseus.io/room/reconnection)
- [Colyseus connection lifecycle](https://docs.colyseus.io/sdk/connection)
- [MDN: WebSocket API](https://developer.mozilla.org/en-US/docs/Web/API/WebSocket)
- [MDN: `requestAnimationFrame`](https://developer.mozilla.org/en-US/docs/Web/API/Window/requestAnimationFrame)
- [MDN: Page Visibility API](https://developer.mozilla.org/en-US/docs/Web/API/Page_Visibility_API)
- [MDN: Audio autoplay guide](https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Autoplay)
- [MDN: `AudioContext`](https://developer.mozilla.org/en-US/docs/Web/API/AudioContext)
- [Game Accessibility Guidelines](https://gameaccessibilityguidelines.com/full-list/)

## Final consultation procedure

For any game-development task:

1. Identify the player-facing goal and relevant design pillars.
2. Inspect existing project state and constraints.
3. Consult the smallest set of relevant handbook sections.
4. Separate confirmed requirements from assumptions.
5. Choose the simplest design and technical approach that meets the goal.
6. Identify state ownership, edge cases, and directly affected behavior.
7. Implement a small, verifiable change while preserving working behavior.
8. Test the exact requirement in the appropriate layer.
9. Report what changed, what passed, what was not tested, and what remains
   temporary or uncertain.
