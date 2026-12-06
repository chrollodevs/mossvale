import Phaser from "phaser";

import { GameAudioController } from "../audio/GameAudioController";
import { SoundtrackController } from "../audio/SoundtrackController";
import { CharacterNameplate } from "../entities/CharacterNameplate";
import { EnemyEntity } from "../entities/EnemyEntity";
import { TemporaryExplorer } from "../entities/TemporaryExplorer";
import { isCharacterProfile, type CharacterProfile, type PlayerAppearanceId } from "../systems/CharacterProfile";
import { openInGameCustomization } from "../systems/InGameCustomization";
import { CombatController, HEAL_INTENT_COOLDOWN_MS } from "../systems/CombatController";
import { FootstepEffects } from "../systems/FootstepEffects";
import { PlayerCombatState } from "../systems/CombatMath";
import { CurrencyWallet } from "../systems/EconomySystem";
import { capeIdFromId, type CapeId } from "../systems/CosmeticDefinitions";
import { InteractionSystem, type InteractionTarget } from "../systems/InteractionSystem";
import { Inventory } from "../systems/Inventory";
import { ItemId } from "../systems/ItemDefinitions";
import { MultiplayerSession, type ConnectedPlayer } from "../systems/MultiplayerSession";
import { PixelParticleSystem } from "../systems/PixelParticleSystem";
import { PlayerMovement } from "../systems/PlayerMovement";
import { StoryChapter } from "../systems/StoryChapter";
import { WorldEnvironmentSystem } from "../systems/WorldEnvironmentSystem";
import { GameHud } from "../ui/GameHud";
import type { RegionId } from "../systems/SaveSystem";
import type { EnemySpawnPoint } from "../world/MossvaleWorld";
import { WeatherOverlay } from "../world/WeatherOverlay";
import type {
  EnemyAttackMessage,
  EnemyHitMessage,
  EnemySnapshotMessage,
} from "../../../shared/src/enemies.js";

interface EchoingDepthsLaunchData {
  readonly hud: GameHud;
  readonly gameAudio: GameAudioController;
  readonly soundtrack?: SoundtrackController;
  readonly profile: CharacterProfile;
  readonly inventory: Inventory;
  readonly wallet: CurrencyWallet;
  readonly openedCaches: Set<string>;
  readonly combatState: PlayerCombatState;
  readonly getEquippedCapeId: () => CapeId | null;
  readonly storyChapter: StoryChapter;
  readonly environment: WorldEnvironmentSystem;
  readonly onSave: () => void;
  readonly onCustomizePersist: (appearanceId: PlayerAppearanceId, capeId: CapeId | null) => void;
  readonly onRegionChanged: (region: "whispering_hollow" | "echoing_depths") => void;
  readonly onReturnToHollow: (x?: number, y?: number) => void;
  readonly multiplayer: MultiplayerSession;
  readonly ownSessionId: string;
  readonly spawn?: { readonly x: number; readonly y: number };
}

function isLaunchData(value: unknown): value is EchoingDepthsLaunchData {
  if (typeof value !== "object" || value === null) return false;
  return "hud" in value && value.hud instanceof GameHud &&
    "gameAudio" in value && value.gameAudio instanceof GameAudioController &&
    "profile" in value && isCharacterProfile(value.profile) &&
    "inventory" in value && value.inventory instanceof Inventory &&
    "wallet" in value && value.wallet instanceof CurrencyWallet &&
    "storyChapter" in value && value.storyChapter instanceof StoryChapter &&
    "onSave" in value && typeof value.onSave === "function" &&
    "onRegionChanged" in value && typeof value.onRegionChanged === "function" &&
    "onReturnToHollow" in value && typeof value.onReturnToHollow === "function" &&
    "multiplayer" in value && value.multiplayer instanceof MultiplayerSession &&
    "ownSessionId" in value && typeof value.ownSessionId === "string";
}

const WORLD_WIDTH = 1280;
const WORLD_HEIGHT = 832;
const FLOOR_TILE_DEPTH = -990;
const FLOOR_ACCENT_DEPTH = -989;
const GROUND_FEATURE_DEPTH = -988;
const NORTH_WALL_DEPTH = -980;
const NORTH_WALL_SCALE = 0.35;
const FLOOR_TILE_HEIGHT = 57;
const NORTH_WALL_BASELINE_Y = FLOOR_TILE_HEIGHT * 3;
const ENTRY = { x: 82, y: 594 };
const WARDEN_ID = "echoing-depths-warden";
const NECROMANCER_ID = "echoing-depths-necromancer";

/** A new crystal aquifer region reached beyond Gromthar's Cairn. */
export class EchoingDepthsScene extends Phaser.Scene {
  static readonly KEY = "echoing-depths";

  private launchData!: EchoingDepthsLaunchData;
  private player!: TemporaryExplorer;
  private nameplate!: CharacterNameplate;
  private movement!: PlayerMovement;
  private interactions!: InteractionSystem;
  private combat!: CombatController;
  private lastHealIntentAt = -Infinity;
  private weather!: WeatherOverlay;
  private enemies: EnemyEntity[] = [];
  private transitioning = false;
  private bossDefeatRecorded = false;
  private necromancerDefeatRecorded = false;
  private victoryShown = false;
  private readonly effects: Phaser.GameObjects.GameObject[] = [];
  private footstepEffects!: FootstepEffects;
  private northWallCollision!: Phaser.GameObjects.Rectangle;
  private ashRegisterPlate!: Phaser.GameObjects.Rectangle;
  private ashRegisterLabel!: Phaser.GameObjects.Text;
  private bossBars: { readonly id: string; readonly frame: Phaser.GameObjects.Rectangle; readonly fill: Phaser.GameObjects.Rectangle; readonly label: Phaser.GameObjects.Text }[] = [];
  private blockers!: Phaser.Physics.Arcade.StaticGroup;
  private readonly enemyUnsubscribers: (() => void)[] = [];
  private readonly remoteEnemyRegions = new Map<string, string>();
  private remoteEnemiesInitialized = false;
  private readonly remoteDormant = new Set<string>();
  private currentRegion: RegionId = "echoing_depths";

  constructor() { super(EchoingDepthsScene.KEY); }

  preload(): void {
    const ossuaryRoot = `${import.meta.env.BASE_URL}assets/environments/ashen-ossuary/`;
    const ossuaryImages: [string, string][] = [
      ["ossuary-square-repeat-half", "floor-panels/square-stone-main-half.png"],
      ["ossuary-panel-moss", "floor-panels/floor-panel-21.png"],
      ["ossuary-panel-cracked", "floor-panels/floor-panel-23.png"],
      ["ossuary-panel-corrupt", "floor-panels/floor-panel-27.png"],
      ["ossuary-panel-blood", "floor-panels/floor-panel-29.png"],
      ["ossuary-north-wall", "wall-panels/north-wall-strip.png"],
    ];
    ossuaryImages.push(
      ["ossuary-platform-ritual", "arena-platforms/arena-platform-01.png"],
      ["ossuary-platform-stone", "arena-platforms/arena-platform-03.png"],
    );
    for (const [key, file] of ossuaryImages) {
      if (!this.textures.exists(key)) this.load.image(key, `${ossuaryRoot}${file}`);
    }
    if (!this.textures.exists("necromancer-sheet")) {
      this.load.spritesheet("necromancer-sheet", `${import.meta.env.BASE_URL}assets/enemies/creativekind/necromancer/Necromancer_creativekind-Sheet.png`, { frameWidth: 160, frameHeight: 128 });
    }
    const root = `${import.meta.env.BASE_URL}assets/enemies/mono-pixel-art/bat/`;
    const sheets: readonly [string, string][] = [
      ["mono-bat-attack-1", "Bat-Attack1.png"], ["mono-bat-attack-2", "Bat-Attack2.png"],
      ["mono-bat-die", "Bat-Die.png"], ["mono-bat-hurt", "Bat-Hurt.png"],
      ["mono-bat-idle-fly", "Bat-IdleFly.png"], ["mono-bat-run", "Bat-Run.png"],
      ["mono-bat-sleep", "Bat-Sleep.png"], ["mono-bat-wake", "Bat-WakeUp.png"],
    ];
    for (const [key, file] of sheets) {
      if (!this.textures.exists(key)) this.load.spritesheet(key, `${root}${file}`, { frameWidth: 64, frameHeight: 64 });
    }
    const ritualProps = [
      "candle-red-03", "pentagram-04", "rune-05",
    ];
    const ritualRoot = `${import.meta.env.BASE_URL}assets/environments/bigwander/`;
    for (const key of ritualProps) {
      if (!this.textures.exists(`bigwander-${key}`)) this.load.image(`bigwander-${key}`, `${ritualRoot}${key}.png`);
    }
  }

  create(input?: unknown): void {
    if (!isLaunchData(input)) throw new Error("Echoing Depths requires shared game state.");
    this.launchData = input;
    this.transitioning = false;
    this.bossDefeatRecorded = input.storyChapter.hasEvent("defeated-echo-warden");
    this.necromancerDefeatRecorded = input.storyChapter.hasEvent("defeated-necromancer");
    this.victoryShown = false;
    this.createGround();
    this.registerBatAnimations();
    this.registerNecromancerAnimations();
    this.blockers = this.physics.add.staticGroup();
    this.createEnvironment(this.blockers);
    this.physics.world.setBounds(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    const spawn = input.spawn ?? ENTRY;
    this.player = new TemporaryExplorer(this, spawn.x, spawn.y, input.profile.appearanceId);
    this.player.setEquipment(input.combatState.weaponId, input.getEquippedCapeId());
    input.hud.setCustomizeCharacterHandler(() => openInGameCustomization({
      scene: this,
      hud: input.hud,
      player: this.player,
      profile: input.profile,
      getWeaponId: () => input.combatState.weaponId,
      getEquippedCapeId: () => input.getEquippedCapeId(),
      onPersist: input.onCustomizePersist,
    }));
    this.nameplate = new CharacterNameplate(this, this.player, input.profile.name);
    this.physics.add.collider(this.player, this.blockers);
    this.physics.add.existing(this.northWallCollision, true);
    this.physics.add.collider(this.player, this.northWallCollision);
    const camera = this.cameras.main;
    camera.setBounds(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    camera.setZoom(1.04);
    camera.setRoundPixels(true);
    camera.startFollow(this.player, true, 0.12, 0.12);
    camera.fadeIn(260, 23, 32, 42);

    this.movement = new PlayerMovement(this, this.player);
    this.footstepEffects = new FootstepEffects(this);
    this.weather = new WeatherOverlay(this);
    const spawns: EnemySpawnPoint[] = [
      { id: "echo-skirmisher-west", kind: "echo_skirmisher", x: 270, y: 350 },
      { id: "echo-bat-west", kind: "cave_bat", x: 420, y: 290 },
      { id: "echo-skirmisher-east", kind: "echo_skirmisher", x: 725, y: 570 },
      { id: "echo-archivist-north", kind: "echo_archivist", x: 548, y: 270 },
      { id: "echo-bat-waterfall", kind: "cave_bat", x: 840, y: 265 },
      { id: "echo-archivist-east", kind: "echo_archivist", x: 830, y: 520 },
      { id: "echo-glassroot-guardian", kind: "echo_guardian", x: 1045, y: 278 },
      { id: WARDEN_ID, kind: "echo_warden", x: 420, y: 460 },
      { id: NECROMANCER_ID, kind: "necromancer", x: 1000, y: 500 },
    ];
    this.enemies = spawns.map((spawn) => new EnemyEntity(
      this,
      spawn,
      false,
      (cue, bossStyle) => input.gameAudio.playEnemyCue(cue, bossStyle),
    ));
    if (this.bossDefeatRecorded) this.enemies.find((enemy) => enemy.spawn.id === WARDEN_ID)?.makeDormant();
    if (this.necromancerDefeatRecorded) this.enemies.find((enemy) => enemy.spawn.id === NECROMANCER_ID)?.makeDormant();
    this.enemies.forEach((enemy) => this.physics.add.collider(enemy, this.blockers));
    this.createBossBars();
    this.combat = new CombatController(
      this, this.player, input.combatState, input.inventory, this.enemies, input.gameAudio,
      (message) => input.hud.showNotice(message),
      () => {
        input.soundtrack?.setCombatEncounter(false);
        input.combatState.respawn(this.time.now);
        this.returnToHollow();
        input.hud.showNotice("You retreat through the Cairn's passage to Whispering Hollow.");
      },
      (enemy) => {
        if (enemy.spawn.id === WARDEN_ID) {
          this.bossDefeatRecorded = true;
          input.storyChapter.record("defeated-echo-warden");
          if (!enemy.isRematch) {
            input.gameAudio.playUiConfirm();
            input.hud.showNotice("The Resonance Warden falls. The west chain settles into its cradle.");
          }
        } else if (enemy.spawn.id === NECROMANCER_ID) {
          this.necromancerDefeatRecorded = true;
          this.ashRegisterPlate?.setVisible(true);
          this.ashRegisterLabel?.setVisible(true);
          input.storyChapter.record("defeated-necromancer");
          if (!enemy.isRematch) {
            input.gameAudio.playUiConfirm();
            input.hud.showNotice("The Necromancer is gone. His red sigils gutter out across the vault.");
          }
        }
        if (
          !enemy.isRematch &&
          this.bossDefeatRecorded &&
          this.necromancerDefeatRecorded
        ) {
          this.showVaultVictory();
        }
        input.onSave();
      },
      (enemy) => enemy.isRematch ? 0 : input.wallet.claimReward(`enemy:${enemy.spawn.id}`, enemy.archetype.rewardCoins)
        ? enemy.archetype.rewardCoins : 0,
      (ability) => input.multiplayer.requestPvpAttack(ability),
      (enemyId: string, ability: boolean) => {
        if (!input.multiplayer.isConnected) return false;
        input.multiplayer.sendEnemyAttack(enemyId, ability);
        return true;
      },
      async (amount: number) => {
        if (!input.multiplayer.isConnected) return "unavailable";
        const now = this.time.now;
        if (now - this.lastHealIntentAt < HEAL_INTENT_COOLDOWN_MS) return "cooldown";
        this.lastHealIntentAt = now;
        const result = await input.multiplayer.sendHeal(amount);
        return result.accepted ? "accepted" : "rejected";
      },
    );
    this.enemyUnsubscribers.push(
      input.multiplayer.subscribeEnemySnapshot((snapshot) => this.applyEnemySnapshot(snapshot)),
      input.multiplayer.subscribeEnemyHit((hit) => this.applyEnemyHit(hit)),
      input.multiplayer.subscribeEnemyAttack((attack) => this.applyEnemyAttack(attack)),
    );
    this.interactions = new InteractionSystem(this, this.player, this.createTargets(),
      (prompt) => input.hud.setInteractionPrompt(prompt), () => input.gameAudio.playInteraction());
    input.soundtrack?.setZone("whispering-hollow");
    input.hud.showNotice("Siltglass Vault — two old guardians hold opposite ends of Ivo's buried counterweight line.");
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.handleShutdown, this);
  }

  override update(time: number, delta: number): void {
    const snapshot = this.launchData.environment.update(delta);
    this.weather.update(delta, snapshot);
    this.launchData.gameAudio.setRainIntensity(snapshot.rainIntensity * 0.35);
    this.nameplate.update();
    const inputEnabled = !this.transitioning && !this.launchData.hud.isInputCaptured;
    this.movement.setEnabled(inputEnabled);
    this.interactions.setEnabled(inputEnabled);
    this.combat.setEnabled(inputEnabled);
    if (!this.combat.isKnockbackActive) this.movement.update(time);
    this.player.setEquipment(this.launchData.combatState.weaponId, this.launchData.getEquippedCapeId());
    this.launchData.gameAudio.updateFootsteps(delta, this.movement.isMoving && !this.combat.isKnockbackActive,
      this.movement.isSprinting, "dungeon");
    this.footstepEffects.update(
      delta,
      this.player.x,
      this.player.y,
      this.movement.isMoving && !this.combat.isKnockbackActive,
      this.movement.isSprinting,
      "dungeon",
    );
    if (inputEnabled) this.combat.update(time);
    const encounter = this.combat.activeEncounterZone;
    this.launchData.soundtrack?.setCombatEncounter(
      encounter !== null,
      encounter === null ? "combat" : "hollow-combat",
    );
    this.interactions.update();
    this.updateBossBars();
  }

  private createTargets(): readonly InteractionTarget[] {
    return [
      {
        position: { x: ENTRY.x + 34, y: ENTRY.y }, action: "Return to Whispering Hollow", priority: 3,
        interact: () => this.returnToHollow(),
      },
      {
        position: { x: 292, y: 258 }, action: "Search the surveyor's cache", priority: 2,
        canInteract: () => !this.launchData.openedCaches.has("echoing-depths-surveyor-cache"),
        interact: () => this.claimCache(),
      },
      {
        position: { x: 640, y: 738 }, action: "Search the chainkeeper's cache", priority: 2,
        canInteract: () => !this.launchData.openedCaches.has("siltglass-counterweight-shard"),
        interact: () => this.claimCounterweightShard(),
      },
      {
        position: { x: 420, y: 460 }, action: "Inspect the silent counterweight", priority: 2,
        canInteract: () => this.bossDefeatRecorded && !this.enemies.find((enemy) => enemy.spawn.id === WARDEN_ID)?.isAlive,
        interact: () => {
          if (!this.launchData.storyChapter.hasEvent("inspected-west-counterweight")) {
            this.launchData.hud.showDialogue("The West Counterweight", [
              "The Warden's seal fits a brass survey mark in the chain cradle. The west chain has settled, but its links continue beneath the vault.",
              "A second chamber lies beyond Ivo's measured line. The red light there is not part of the counterweight; it was added later.",
            ], () => {
              this.launchData.storyChapter.record("inspected-west-counterweight");
              this.launchData.hud.showNotice("Discovery recorded: the chain continues beneath the Siltglass Vault.");
              this.launchData.onSave();
            });
            return;
          }
          const boss = this.enemies.find((enemy) => enemy.spawn.id === WARDEN_ID);
          if (boss?.startRematch()) {
            this.launchData.gameAudio.playUiConfirm();
            this.launchData.hud.showNotice("The counterweight answers your challenge. The Warden returns for a no-reward rematch.");
            return;
          }
          this.launchData.hud.showDialogue("The West Counterweight", [
            "A brass survey mark matches the one at the Echoing Cairn. The west chain has settled, but its links continue beneath the vault.",
            "Someone marked a second chamber on Ivo's measured line. The red light there has begun to fade.",
          ], () => {});
        },
      },
      {
        position: { x: 1000, y: 500 }, action: "Examine the extinguished sigil", priority: 2,
        canInteract: () => this.necromancerDefeatRecorded && !this.enemies.find((enemy) => enemy.spawn.id === NECROMANCER_ID)?.isAlive,
        interact: () => {
          if (!this.launchData.storyChapter.hasEvent("inspected-red-sigil")) {
            this.launchData.hud.showDialogue("The Red Sigil", [
              "The ash has fallen away from the oldest cut. It is a survey notch, older than the chain fittings and unrelated to the fold's three-road hinge.",
              "A narrow line points east, beyond the mapped course. The Necromancer covered it, but did not carve it.",
            ], () => {
              this.launchData.storyChapter.record("inspected-red-sigil");
              this.launchData.hud.showNotice("Discovery recorded: an older line runs east beneath the Ossuary.");
              this.launchData.onSave();
            });
            return;
          }
          const boss = this.enemies.find((enemy) => enemy.spawn.id === NECROMANCER_ID);
          if (boss?.startRematch()) {
            this.launchData.gameAudio.playUiConfirm();
            this.launchData.hud.showNotice("The Red Sigil flares. The Necromancer returns for a no-reward rematch.");
            return;
          }
          this.launchData.hud.showDialogue("The Red Sigil", [
            "The ash sits over an old survey notch, cut before the counterweight was sealed. Someone tried to bind the chain to the ground itself.",
            "The mark points east, beyond the mapped course. Ivo knew this vault was only one link in a longer measure.",
          ], () => {});
        },
      },
      {
        position: { x: 1125, y: 640 }, action: "Read the Ashen Ossuary register", priority: 2,
        canInteract: () => this.necromancerDefeatRecorded &&
          !this.launchData.storyChapter.hasEvent("read-ossuary-register"),
        interact: () => this.launchData.hud.showDialogue("The Ashen Ossuary register", [
          "The red sigils have scorched the outer edge, but the names are intact. This was not a king's tomb. After the winter flood, ferrymen and village masons built a public ossuary for people whose families had been scattered or lost.",
          "Each line has a place for a name, a home, and who lit the candle. Some entries have no family listed; the neighboring villages signed for one another instead.",
          "The Necromancer's ink ran over the names, binding ash to the chain. The dead here were not guarding a secret. They were being kept from the quiet their neighbors had promised them.",
        ], () => {
          this.launchData.storyChapter.record("read-ossuary-register");
          this.launchData.gameAudio.playUiConfirm();
          this.launchData.hud.showNotice("Discovery recorded: the Ashen Ossuary was a communal memorial after the winter flood.");
          this.launchData.onSave();
        }),
      },
    ];
  }

  private registerBatAnimations(): void {
    const definitions: readonly { key: string; count: number; rate: number; repeat: number }[] = [
      { key: "mono-bat-attack-1", count: 8, rate: 14, repeat: 0 },
      { key: "mono-bat-attack-2", count: 11, rate: 14, repeat: 0 },
      { key: "mono-bat-die", count: 12, rate: 12, repeat: 0 },
      { key: "mono-bat-hurt", count: 5, rate: 16, repeat: 0 },
      { key: "mono-bat-idle-fly", count: 9, rate: 10, repeat: -1 },
      { key: "mono-bat-run", count: 8, rate: 14, repeat: -1 },
      { key: "mono-bat-sleep", count: 3, rate: 7, repeat: -1 },
      { key: "mono-bat-wake", count: 16, rate: 16, repeat: 0 },
    ];
    for (const { key, count, rate, repeat } of definitions) {
      if (this.anims.exists(key)) continue;
      this.anims.create({ key, frames: this.anims.generateFrameNumbers(key, { start: 0, end: count - 1 }), frameRate: rate, repeat });
    }
  }

  private registerNecromancerAnimations(): void {
    const rows: readonly { key: string; start: number; count: number; rate: number; repeat: number }[] = [
      { key: "necromancer-idle", start: 0, count: 8, rate: 8, repeat: -1 },
      { key: "necromancer-run", start: 17, count: 8, rate: 10, repeat: -1 },
      { key: "necromancer-attack-1", start: 34, count: 13, rate: 14, repeat: 0 },
      { key: "necromancer-attack-2", start: 51, count: 13, rate: 14, repeat: 0 },
      { key: "necromancer-attack-3", start: 68, count: 17, rate: 16, repeat: 0 },
      { key: "necromancer-hurt", start: 85, count: 5, rate: 16, repeat: 0 },
      { key: "necromancer-death", start: 102, count: 10, rate: 12, repeat: 0 },
      { key: "necromancer-red-orb", start: 42, count: 3, rate: 10, repeat: -1 },
    ];
    for (const { key, start, count, rate, repeat } of rows) {
      if (this.anims.exists(key)) continue;
      this.anims.create({ key, frames: this.anims.generateFrameNumbers("necromancer-sheet", { start, end: start + count - 1 }), frameRate: rate, repeat });
    }
  }

  private claimCache(): void {
    const id = "echoing-depths-surveyor-cache";
    if (this.launchData.openedCaches.has(id)) return;
    const items: readonly { itemId: ItemId; quantity: number }[] = [
      { itemId: "creek_crystal", quantity: 2 }, { itemId: "herbal_salve", quantity: 1 },
    ];
    if (!this.launchData.inventory.addMany(items, () => this.launchData.openedCaches.add(id))) {
      this.launchData.hud.showNotice("Your pack is full. The sealed survey case is still here.");
      return;
    }
    const coins = this.launchData.wallet.claimReward(`cache:${id}`, 18) ? 18 : 0;
    this.launchData.gameAudio.playContainer();
    this.launchData.gameAudio.playPickup();
    this.launchData.hud.showNotice(`Survey cache opened${coins ? ` (+${coins} Bridge Marks)` : ""}.`);
    this.launchData.onSave();
  }

  private claimCounterweightShard(): void {
    const id = "siltglass-counterweight-shard";
    if (this.launchData.openedCaches.has(id)) return;
    if (!this.launchData.inventory.addMany(
      [{ itemId: "counterweight_shard", quantity: 1 }],
      () => this.launchData.openedCaches.add(id),
    )) {
      this.launchData.hud.showNotice("Your pack is full. The counterweight shard is still in the socket.");
      return;
    }
    this.launchData.gameAudio.playContainer();
    this.launchData.gameAudio.playPickup();
    PixelParticleSystem.for(this).emit({
      x: 640, y: 724, color: 0xd5bd88, count: 12,
      speedMin: 22, speedMax: 76, gravity: -18, drag: 1.5,
      lifeMinMs: 220, lifeMaxMs: 380, sizeMin: 1, sizeMax: 3,
      alpha: 0.84, depth: 760,
    });
    this.launchData.hud.showNotice("Found a Counterweight Shard. Bram may know how to shape it into a Siltglass Maul.");
    this.launchData.onSave();
  }

  private returnToHollow(): void {
    if (this.transitioning) return;
    this.transitioning = true;
    this.movement.setEnabled(false);
    this.interactions.setEnabled(false);
    this.launchData.hud.setInteractionPrompt(null);
    this.launchData.soundtrack?.setCombatEncounter(false);
    void this.launchData.multiplayer.travelTo("whispering_hollow").then((travel) => {
      this.launchData.gameAudio.playDoor();
      this.launchData.soundtrack?.setZone("whispering-hollow");
      this.launchData.onRegionChanged("whispering_hollow");
      this.cameras.main.fadeOut(220, 23, 32, 42, (_camera: unknown, progress: number) => {
        if (progress < 1) return;
        this.scene.stop();
        this.launchData.onReturnToHollow(travel.x, travel.y);
      });
    });
  }

  private showVaultVictory(): void {
    if (this.victoryShown) return;
    this.victoryShown = true;
    const camera = this.cameras.main;
    const centerX = camera.width / 2;
    const centerY = camera.height / 2;
    const plate = this.add.container(centerX, centerY).setScrollFactor(0).setDepth(5000).setAlpha(0).setScale(0.92);
    const backing = this.add.rectangle(0, 0, 344, 88, 0x101b1d, 0.93)
      .setStrokeStyle(2, 0xd7bd82, 0.95);
    const title = this.add.text(0, -11, "VAULT CLEARED", {
      color: "#f4dca0", fontFamily: "Georgia, serif", fontSize: "28px", fontStyle: "bold",
      stroke: "#201914", strokeThickness: 6,
    }).setOrigin(0.5);
    const subtitle = this.add.text(0, 20, "THE COUNTERWEIGHT LINE HOLDS", {
      color: "#b9d4ca", fontFamily: "Georgia, serif", fontSize: "11px", letterSpacing: 2,
      stroke: "#17211f", strokeThickness: 3,
    }).setOrigin(0.5);
    plate.add([backing, title, subtitle]);
    this.launchData.gameAudio.playAreaVictory();
    PixelParticleSystem.for(this).emit({
      x: camera.scrollX + centerX,
      y: camera.scrollY + centerY,
      color: 0xd9c184,
      count: 22,
      direction: -Math.PI / 2,
      spread: Math.PI * 0.9,
      speedMin: 20,
      speedMax: 72,
      gravity: -12,
      drag: 0.7,
      lifeMinMs: 420,
      lifeMaxMs: 780,
      sizeMin: 1,
      sizeMax: 3,
      alpha: 0.85,
      depth: 4999,
    });
    this.tweens.add({
      targets: plate,
      alpha: 1,
      scale: 1,
      duration: 260,
      ease: "Back.Out",
      hold: 1900,
      yoyo: true,
      onComplete: () => plate.destroy(),
    });
  }

  private createGround(): void {
    this.add.rectangle(0, 0, WORLD_WIDTH, WORLD_HEIGHT, 0x292633).setOrigin(0).setDepth(-1000);
    if (!this.textures.exists("ossuary-square-repeat-half") && this.textures.exists("pack-dungeon-floor")) {
      this.add.tileSprite(0, 0, WORLD_WIDTH, WORLD_HEIGHT, "pack-dungeon-floor")
        .setOrigin(0).setDepth(-1000).setTileScale(1);
    }
    if (this.textures.exists("ossuary-square-repeat-half")) {
      const floor = this.add.tileSprite(0, 0, WORLD_WIDTH, WORLD_HEIGHT, "ossuary-square-repeat-half")
        .setOrigin(0).setDepth(FLOOR_TILE_DEPTH).setTileScale(1);
      this.effects.push(floor);
    }
    // Restrained floor wear breaks up the continuous slate without repeating
    // large framed modules or turning special stone into the dominant surface.
    const floorAccents = [
      ["ossuary-panel-moss", 218, 272], ["ossuary-panel-moss", 570, 504], ["ossuary-panel-moss", 790, 290],
      ["ossuary-panel-cracked", 520, 650], ["ossuary-panel-cracked", 300, 450], ["ossuary-panel-cracked", 1080, 620],
      ["ossuary-panel-corrupt", 1132, 270], ["ossuary-panel-corrupt", 820, 686], ["ossuary-panel-corrupt", 650, 242],
      ["ossuary-panel-blood", 748, 692], ["ossuary-panel-blood", 450, 310], ["ossuary-panel-blood", 910, 360],
    ] as const;
    for (const [key, x, y] of floorAccents) {
      if (!this.textures.exists(key)) continue;
      const accent = this.add.image(x, y, key).setScale(0.5).setAlpha(0.72).setDepth(FLOOR_ACCENT_DEPTH);
      this.effects.push(accent);
    }
    this.createNorthWall();

    this.ashRegisterPlate = this.add.rectangle(1125, 640, 122, 28, 0x332732, 0.92)
      .setStrokeStyle(2, 0x9a6577, 0.82)
      .setDepth(GROUND_FEATURE_DEPTH + 1)
      .setVisible(this.necromancerDefeatRecorded);
    this.ashRegisterLabel = this.add.text(1125, 640, "ASH REGISTER", {
      color: "#d7aab6", fontFamily: "Georgia, serif", fontSize: "8px", fontStyle: "bold",
      stroke: "#211820", strokeThickness: 3,
    }).setOrigin(0.5).setDepth(GROUND_FEATURE_DEPTH + 2)
      .setVisible(this.necromancerDefeatRecorded);
    this.effects.push(this.ashRegisterPlate, this.ashRegisterLabel);

    const placed = (key: string, x: number, y: number, scale = 1): Phaser.GameObjects.Image | null => {
      if (!this.textures.exists(key)) return null;
      const image = this.add.image(x, y, key).setScale(scale).setOrigin(0.5, 0.85).setDepth(y);
      this.effects.push(image);
      return image;
    };
    // Ground-level arena artwork stays above the floor texture but below every
    // character's y-sorted depth, so a circle can never cover a walking sprite.
    if (this.textures.exists("ossuary-platform-stone")) {
      const platform = this.add.image(350, 500, "ossuary-platform-stone")
        .setOrigin(0.5).setDepth(GROUND_FEATURE_DEPTH);
      this.effects.push(platform);
    }
    if (this.textures.exists("ossuary-platform-ritual")) {
      const platform = this.add.image(1000, 500, "ossuary-platform-ritual")
        .setOrigin(0.5).setDepth(GROUND_FEATURE_DEPTH);
      this.effects.push(platform);
    }
    placed("mossvale-supply-chest", 292, 258, 0.85);
    placed("mossvale-supply-chest", 640, 738, 0.62);

    // Keep the summoning circle's red candle ring; the surrounding arena stays open.
    for (const [index, angle] of [0, Math.PI / 3, (Math.PI * 2) / 3, Math.PI, (Math.PI * 4) / 3, (Math.PI * 5) / 3].entries()) {
      const x = 1000 + Math.cos(angle) * 91;
      const y = 500 + Math.sin(angle) * 91;
      if (this.textures.exists("bigwander-candle-red-03")) {
        this.add.image(x, y, "bigwander-candle-red-03").setScale(1.8).setDepth(y + 6);
      }
      const candleGlow = this.add.circle(x, y - 3, 12, 0xd33a66, 0.11)
        .setDepth(y - 4);
      this.tweens.add({ targets: candleGlow, alpha: 0.2, scale: 1.18, yoyo: true, repeat: -1, duration: 950 + index * 45 });
      this.effects.push(candleGlow);
    }

    const glow = this.add.circle(1000, 500, 110, 0xb32b58, 0.09).setDepth(-5);
    this.tweens.add({ targets: glow, alpha: 0.2, scale: 1.08, yoyo: true, repeat: -1, duration: 1250 });
    this.effects.push(glow);

    this.add.text(350, 210, "THE COUNTERWEIGHT FORGE", {
      color: "#d2eee1", fontFamily: "Georgia, serif", fontSize: "15px", fontStyle: "bold",
      stroke: "#182a2b", strokeThickness: 4,
    }).setOrigin(0.5).setDepth(10);
    this.add.text(1000, 210, "THE ASHEN OSSUARY", {
      color: "#f0b2c3", fontFamily: "Georgia, serif", fontSize: "15px", fontStyle: "bold",
      stroke: "#25131d", strokeThickness: 4,
    }).setOrigin(0.5).setDepth(10);
    this.add.text(640, 94, "SILTGLASS VAULT", {
      color: "#d5eee0", fontFamily: "Georgia, serif", fontSize: "20px", fontStyle: "bold",
      stroke: "#182a2b", strokeThickness: 5,
    }).setOrigin(0.5).setDepth(10);
    this.add.text(640, 120, "LOWER COUNTERWEIGHT CHAMBERS", {
      color: "#9cbdb8", fontFamily: "Georgia, serif", fontSize: "9px", letterSpacing: 2,
      stroke: "#182a2b", strokeThickness: 3,
    }).setOrigin(0.5).setDepth(10);
  }

  private createEnvironment(blockers: Phaser.Physics.Arcade.StaticGroup): void {
    const edge = (x: number, y: number, width: number, height: number): void => {
      const body = this.add.rectangle(x, y, width, height, 0, 0);
      this.physics.add.existing(body, true);
      blockers.add(body);
    };
    edge(WORLD_WIDTH / 2, 8, WORLD_WIDTH, 16);
    edge(WORLD_WIDTH / 2, WORLD_HEIGHT - 8, WORLD_WIDTH, 16);
    edge(WORLD_WIDTH - 8, WORLD_HEIGHT / 2, 16, WORLD_HEIGHT);
    edge(8, WORLD_HEIGHT / 2, 16, WORLD_HEIGHT);
  }

  private createNorthWall(): void {
    if (!this.textures.exists("ossuary-north-wall")) {
      throw new Error("Ashen Ossuary north wall texture was not loaded.");
    }
    // Center the strip directly; avoid relying on a particular browser image
    // class when Phaser may expose a canvas or another CanvasImageSource.
    // The native 3824px strip at the established 0.35 scale covers 1338.4px.
    const wall = this.add.image(WORLD_WIDTH / 2, NORTH_WALL_BASELINE_Y, "ossuary-north-wall")
      .setOrigin(0.5, 1).setScale(NORTH_WALL_SCALE).setDepth(NORTH_WALL_DEPTH);
    this.effects.push(wall);
    // The 57px stone floor repeat places this wall baseline on its third tile
    // row. Its player-only body begins at that same front edge.
    this.northWallCollision = this.add.rectangle(WORLD_WIDTH / 2, NORTH_WALL_BASELINE_Y + 8, WORLD_WIDTH, 16, 0, 0);
  }

  private applyEnemySnapshot(snapshot: EnemySnapshotMessage): void {
    if (snapshot.region !== this.currentRegion) return;
    if (!this.remoteEnemiesInitialized) {
      for (const enemy of this.enemies) enemy.dispose();
      this.enemies.length = 0;
      this.remoteEnemyRegions.clear();
      this.remoteEnemiesInitialized = true;
    }
    const seen = new Set<string>();
    for (const state of snapshot.enemies) {
      seen.add(state.id);
      this.remoteEnemyRegions.set(state.id, state.region);
      let enemy = this.enemies.find((candidate) => candidate.spawn.id === state.id);
      if (enemy !== undefined && !enemy.isRemote) {
        // A locally-simulated enemy with this id must not keep running local AI
        // under server authority; recreate it as remote from the snapshot.
        enemy.dispose();
        this.enemies.splice(this.enemies.indexOf(enemy), 1);
        enemy = undefined;
      }
      if (enemy === undefined) {
        enemy = new EnemyEntity(
          this,
          { id: state.id, kind: state.kind, x: state.x, y: state.y },
          false, undefined, undefined, 1, 1, true,
        );
        this.enemies.push(enemy);
        this.physics.add.collider(enemy, this.blockers);
      }
      enemy.applyRemoteState(state.x, state.y, state.hp, state.alive, state.engaged, state.phase);
      // Preserve scripted boss defeats across the server's authoritative state.
      if ((state.id === WARDEN_ID && this.bossDefeatRecorded) ||
        (state.id === NECROMANCER_ID && this.necromancerDefeatRecorded)) {
        this.remoteDormant.add(state.id);
      }
      if (this.remoteDormant.has(state.id)) enemy.makeDormant();
    }
    for (let i = this.enemies.length - 1; i >= 0; i -= 1) {
      const enemy = this.enemies[i]!;
      if (this.remoteEnemyRegions.has(enemy.spawn.id) && !seen.has(enemy.spawn.id)) {
        enemy.dispose();
        this.remoteEnemyRegions.delete(enemy.spawn.id);
        this.remoteDormant.delete(enemy.spawn.id);
        this.enemies.splice(i, 1);
      }
    }
  }

  private applyEnemyHit(hit: EnemyHitMessage): void {
    const enemy = this.enemies.find((candidate) => candidate.spawn.id === hit.id);
    if (enemy === undefined) return;
    enemy.playRemoteHitFeedback();
    this.combat.showHitFeedback(hit.damage, enemy.x, enemy.y);
    if (hit.killed) this.combat.handleRemoteEnemyDefeated(enemy);
  }

  private applyEnemyAttack(attack: EnemyAttackMessage): void {
    if (attack.targetId !== this.launchData.ownSessionId) return;
    this.combat.applyEnemyHitFeedback(attack.damage, { x: attack.x, y: attack.y }, attack.shieldAbsorbed ?? 0, attack.hpDamage ?? attack.damage);
  }

  private createBossBars(): void {
    const specs = [
      { id: WARDEN_ID, tint: 0x62cbb9, title: "THE RESONANCE WARDEN" },
      { id: NECROMANCER_ID, tint: 0xd34d72, title: "THE NECROMANCER" },
    ];
    for (const spec of specs) {
      const width = 340;
      const y = 48;
      const frame = this.add.rectangle(this.scale.width / 2, y, width + 10, 14, 0x151b21, 0.92)
        .setStrokeStyle(2, spec.tint, 0.95).setScrollFactor(0).setVisible(false).setDepth(3000);
      const fill = this.add.rectangle((this.scale.width - width) / 2, y, width, 8, spec.tint, 1)
        .setOrigin(0, 0.5).setScrollFactor(0).setVisible(false).setDepth(3001);
      const label = this.add.text(this.scale.width / 2, y - 16, spec.title, {
        color: spec.id === NECROMANCER_ID ? "#ffc0d0" : "#c7f2e6", fontFamily: "Georgia, serif", fontSize: "11px", fontStyle: "bold",
        stroke: "#10171d", strokeThickness: 4,
      }).setOrigin(0.5).setScrollFactor(0).setVisible(false).setDepth(3002);
      this.bossBars.push({ id: spec.id, frame, fill, label });
    }
  }

  private updateBossBars(): void {
    const width = 340;
    const resolved = this.bossBars.map((bar) => ({
      bar,
      enemy: this.enemies.find((candidate) => candidate.spawn.id === bar.id),
    }));
    const focused = resolved
      .filter((entry) => entry.enemy !== undefined && entry.enemy.isAlive &&
        Phaser.Math.Distance.Between(this.player.x, this.player.y, entry.enemy.x, entry.enemy.y) <= 390)
      .sort((a, b) =>
        Phaser.Math.Distance.Between(this.player.x, this.player.y, a.enemy!.x, a.enemy!.y) -
        Phaser.Math.Distance.Between(this.player.x, this.player.y, b.enemy!.x, b.enemy!.y))[0];
    for (const { bar, enemy } of resolved) {
      const nearby = enemy !== undefined && enemy === focused?.enemy;
      bar.frame.setVisible(nearby);
      bar.fill.setVisible(nearby).setPosition((this.scale.width - width) / 2, 48);
      bar.label.setVisible(nearby).setPosition(this.scale.width / 2, 32);
      if (enemy === undefined) continue;
      if (bar.id === NECROMANCER_ID) {
        const phaseNames = ["THE SUMMONER", "THE UNBOUND", "FINAL AWAKENING"] as const;
        bar.label.setText(`${phaseNames[enemy.currentBossPhase - 1]} · THE NECROMANCER`);
      }
      bar.fill.width = width * Phaser.Math.Clamp(enemy.currentHp / enemy.maxHp, 0, 1);
    }
  }

  private handleShutdown(): void {
    this.launchData.hud.setCustomizeCharacterHandler(null);
    this.enemyUnsubscribers.forEach((unsubscribe) => unsubscribe());
    this.enemyUnsubscribers.length = 0;
    if (this.remoteEnemiesInitialized) {
      for (const enemy of this.enemies) {
        if (this.remoteEnemyRegions.has(enemy.spawn.id)) enemy.dispose();
      }
      this.remoteEnemyRegions.clear();
    }
    this.interactions?.destroy();
    this.combat?.destroy();
    this.weather?.destroy();
    for (const effect of this.effects) effect.destroy();
    this.effects.length = 0;
    for (const bar of this.bossBars) { bar.frame.destroy(); bar.fill.destroy(); bar.label.destroy(); }
    this.bossBars = [];
    this.launchData.hud.setInteractionPrompt(null);
  }
}
