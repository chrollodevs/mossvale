import Phaser from "phaser";

import { GameAudioController, type FootstepSurface } from "../audio/GameAudioController";
import { SoundtrackController } from "../audio/SoundtrackController";
import { CharacterNameplate } from "../entities/CharacterNameplate";
import { EnemyEntity } from "../entities/EnemyEntity";
import { StoryNpc } from "../entities/StoryNpc";
import { TemporaryExplorer } from "../entities/TemporaryExplorer";
import type { CharacterProfile, PlayerAppearanceId } from "../systems/CharacterProfile";
import { CombatController, HEAL_INTENT_COOLDOWN_MS } from "../systems/CombatController";
import type { PlayerCombatState } from "../systems/CombatMath";
import type { CurrencyWallet } from "../systems/EconomySystem";
import { capeIdFromId, type CapeId } from "../systems/CosmeticDefinitions";
import { FootstepEffects } from "../systems/FootstepEffects";
import { InteractionSystem, type InteractionTarget } from "../systems/InteractionSystem";
import type { Inventory } from "../systems/Inventory";
import { PlayerMovement } from "../systems/PlayerMovement";
import { StoryChapter } from "../systems/StoryChapter";
import { GameHud } from "../ui/GameHud";
import { registerItemIcons } from "../ui/ItemIconRegistry";
import type { EnemySpawnPoint } from "../world/MossvaleWorld";
import { MultiplayerSession, type ConnectedPlayer } from "../systems/MultiplayerSession";
import type { PvpImpactEvent } from "../../../shared/src/multiplayer.js";
import type {
  EnemyAttackMessage,
  EnemyHitMessage,
  EnemySnapshotMessage,
} from "../../../shared/src/enemies.js";
import { getRegionObstacles, isSegmentBlocked, PLAYER_BODY, lowharborWaterObstacles } from "../../../shared/src/worldCollision.js";
import { WeatherOverlay } from "../world/WeatherOverlay";
import { GALE_ENCOUNTER_SPAWNS } from "../../../shared/src/enemies.js";
import type { EnvironmentSnapshot } from "../systems/WorldEnvironmentSystem";
import type {
  GaleBattleBeginMessage,
  GaleCinematicBeginMessage,
  GaleEncounterAbortedMessage,
  GaleEncounterStateMessage,
  GaleSyncResultMessage,
  GaleVictoryMessage,
} from "../../../shared/src/encounter.js";
import { DEFAULT_APPEARANCE_ID, isPlayerAppearanceId } from "../systems/CharacterProfile";
import { openInGameCustomization } from "../systems/InGameCustomization";
import { WEAPON_DEFINITIONS, type WeaponId } from "../systems/WeaponDefinitions";

interface LowharborLaunchData {
  readonly hud: GameHud;
  readonly gameAudio: GameAudioController;
  readonly soundtrack: SoundtrackController;
  readonly profile: CharacterProfile;
  readonly inventory: Inventory;
  readonly wallet: CurrencyWallet;
  readonly combatState: PlayerCombatState;
  readonly multiplayer: MultiplayerSession;
  readonly getEquippedCapeId: () => CapeId | null;
  readonly storyChapter: StoryChapter;
  readonly onSave: () => void;
  readonly onCustomizePersist: (appearanceId: PlayerAppearanceId, capeId: CapeId | null) => void;
  readonly onReturn: (position?: { readonly x: number; readonly y: number }) => void;
  readonly onUnlockCrystalLantern: () => void;
}

function isLaunchData(value: unknown): value is LowharborLaunchData {
  return typeof value === "object" && value !== null &&
    "hud" in value && value.hud instanceof GameHud &&
    "gameAudio" in value && value.gameAudio instanceof GameAudioController &&
    "soundtrack" in value && value.soundtrack instanceof SoundtrackController &&
    "profile" in value && typeof value.profile === "object" && value.profile !== null &&
    "inventory" in value && "wallet" in value && "combatState" in value &&
    "multiplayer" in value && value.multiplayer instanceof MultiplayerSession &&
    "storyChapter" in value && value.storyChapter instanceof StoryChapter &&
    "onSave" in value && typeof value.onSave === "function" &&
    "onReturn" in value && typeof value.onReturn === "function" &&
    "onUnlockCrystalLantern" in value && typeof value.onUnlockCrystalLantern === "function";
}

const WORLD_WIDTH = 1600;
const WORLD_HEIGHT = 1200;
const TILE_SIZE = 16;
export const MOSSVALE_COASTAL_STOP = { x: 790, y: 1420 };
const LOWHARBOR_BUS_STOP = { x: 135, y: 590 };

/** A new coastal region; its storm history is independent of Mossvale's fold. */
export class LowharborScene extends Phaser.Scene {
  static readonly KEY = "lowharbor-reach";

  private launchData!: LowharborLaunchData;
  private player!: TemporaryExplorer;
  private nameplate!: CharacterNameplate;
  private residents: StoryNpc[] = [];
  private movement!: PlayerMovement;
  private footstepEffects!: FootstepEffects;
  private interactions!: InteractionSystem;
  private combat!: CombatController;
  private lastHealIntentAt = -Infinity;
  private blockers!: Phaser.Physics.Arcade.StaticGroup;
  private bus!: Phaser.GameObjects.Image;
  private lighthouseBeam!: Phaser.GameObjects.Graphics;
  private warningBell!: Phaser.GameObjects.Image;
  private bellClapper!: Phaser.GameObjects.Image;
  private breakwaterClapper!: Phaser.GameObjects.Image;
  private harborCharter!: Phaser.GameObjects.Image;
  private singingLens!: Phaser.GameObjects.Image;
  private beaconLens!: Phaser.GameObjects.Image;
  private archiveHatch!: Phaser.GameObjects.Image;
  private archiveRecord!: Phaser.GameObjects.Image;
  private stormspireGate!: Phaser.GameObjects.Image;
  private dawnChime!: Phaser.GameObjects.Image;
  private galePortalStone!: Phaser.GameObjects.Container;
  private mallowCrabPot!: Phaser.GameObjects.Image;
  private mallowCompass!: Phaser.GameObjects.Image;
  private openWater!: Phaser.GameObjects.TileSprite;
  private waterFrameElapsed = 0;
  private waterFrame = 0;
  private enemies: EnemyEntity[] = [];
  private readonly enemyUnsubscribers: (() => void)[] = [];
  private readonly remoteEnemyRegions = new Map<string, string>();
  private remoteEnemiesInitialized = false;
  private lastUnlockKey = "";
  private readonly ambientCrabs: { sprite: Phaser.GameObjects.Image; home: Phaser.Math.Vector2; target: Phaser.Math.Vector2; retreating: boolean; waitUntil: number }[] = [];
  private readonly targets: InteractionTarget[] = [];
  private transitioning = false;
  private finishingReturn = false;
  private networkReady = false;
  private networkDead = false;
  private networkOwn: ConnectedPlayer["state"] | null = null;
  private readonly remotePlayers = new Map<string, {
    readonly sprite: TemporaryExplorer;
    readonly label: Phaser.GameObjects.Text;
    snapshot: ConnectedPlayer["state"];
  }>();
  private unsubscribeNetworkPlayers: (() => void) | null = null;
  private unsubscribePvpImpacts: (() => void) | null = null;

  // --- Replayable Gale Keeper finale state ---------------------------------
  private galeActive = false;
  private galePhase: "idle" | "cinematic" | "battle" | "victory" | "resetting" = "idle";
  private galeEncounterId = 0;
  private galeReady = false;
  private readonly galeUnsubscribers: (() => void)[] = [];
  private storm: WeatherOverlay | null = null;
  private stormElapsed = 0;
  private nextThunderAt = 0;
  private cinematic: {
    readonly container: Phaser.GameObjects.Container;
    readonly text: Phaser.GameObjects.Text;
    readonly prompt: Phaser.GameObjects.Text;
    readonly portrait: Phaser.GameObjects.Image | null;
    readonly tweens: Phaser.Tweens.Tween[];
    readonly full: string;
  } | null = null;
  private cinematicVoiceDone = false;
  private cinematicTextDone = false;
  private cinematicShownChars = 0;
  private cinematicEmphasisStage = 0;
  private cinematicPortraitBase: {
    readonly scale: number;
    readonly shadow: Phaser.GameObjects.Image;
  } | null = null;
  private galeSkipKey: Phaser.Input.Keyboard.Key | null = null;
  private galeConfirmKey: Phaser.Input.Keyboard.Key | null = null;

  constructor() { super(LowharborScene.KEY); }

  preload(): void {
    const root = `${import.meta.env.BASE_URL}assets/regions/lowharbor/`;
    this.load.image("lowharbor-floors-source", `${root}pixelcrawler-floors.png`);
    this.load.spritesheet("lowharbor-water-animation", `${root}pixelcrawler-water-animation.png`, { frameWidth: 16, frameHeight: 16 });
    this.load.spritesheet("lowharbor-water-island", `${root}pixelcrawler-water-frames.png`, { frameWidth: 96, frameHeight: 80 });
    this.load.image("lowharbor-pixelcrawler-cottage", `${root}pixelcrawler-cottage.png`);
    this.load.image("lowharbor-lighthouse", `${root}lighthouse.png`);
    this.load.image("lowharbor-coast-props", `${root}beach-props.png`);
    this.load.image("lowharbor-collectibles", `${root}beach-collectibles.png`);
    this.load.image("lowharbor-public-bus", `${root}public-bus.png`);
    if (!this.textures.exists("gale-keeper-portrait")) {
      this.load.image("gale-keeper-portrait", `${import.meta.env.BASE_URL}assets/gale/gale-keeper-portrait.png`);
    }
    const characters = `${import.meta.env.BASE_URL}assets/third-party/pixel-crawler/characters/`;
    if (!this.textures.exists("lowharbor-npc-peasant")) {
      this.load.spritesheet("lowharbor-npc-peasant", `${characters}peasant-a-idle.png`, { frameWidth: 64, frameHeight: 64 });
    }
    if (!this.textures.exists("lowharbor-npc-tavern")) {
      this.load.spritesheet("lowharbor-npc-tavern", `${characters}tavern-a-idle-side.png`, { frameWidth: 64, frameHeight: 64 });
    }
  }

  create(input?: unknown): void {
    if (!isLaunchData(input)) throw new Error("Lowharbor Reach requires the Mossvale game state.");
    this.launchData = input;
    this.launchData.gameAudio.enterLowharbor();
    this.launchData.soundtrack.setZone("lowharbor");
    this.transitioning = false;
    this.targets.length = 0;
    if (!this.anims.exists("lowharbor-water-island-loop")) {
      this.anims.create({ key: "lowharbor-water-island-loop", frames: this.anims.generateFrameNumbers("lowharbor-water-island", { start: 0, end: 3 }), frameRate: 10, repeat: -1 });
    }
    this.registerBeachFrames();
    this.registerDockLayers();
    this.registerQuestObjectArt();
    const blockers = this.physics.add.staticGroup();
    this.blockers = blockers;
    this.physics.world.setBounds(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    this.drawReach();
    this.addWaterCollisions(blockers);
    this.addBlocker(blockers, 800, 22, 1600, 44);
    this.addBlocker(blockers, 1576, 600, 48, 1200);
    this.addBlocker(blockers, 24, 600, 48, 1200);
    this.addBlocker(blockers, 800, 1180, 1600, 40);
    this.player = new TemporaryExplorer(this, 220, 590, this.launchData.profile.appearanceId);
    this.player.setEquipment(this.launchData.combatState.weaponId, this.launchData.getEquippedCapeId());
    this.launchData.hud.setCustomizeCharacterHandler(() => openInGameCustomization({
      scene: this,
      hud: this.launchData.hud,
      player: this.player,
      profile: this.launchData.profile,
      getWeaponId: () => this.launchData.combatState.weaponId,
      getEquippedCapeId: () => this.launchData.getEquippedCapeId(),
      onPersist: this.launchData.onCustomizePersist,
    }));
    this.nameplate = new CharacterNameplate(this, this.player, this.launchData.profile.name);
    this.player.setCollideWorldBounds(true);
    this.physics.add.collider(this.player, blockers);
    const camera = this.cameras.main;
    camera.setBounds(0, 0, WORLD_WIDTH, WORLD_HEIGHT).setZoom(1.04).startFollow(this.player, true, 0.12, 0.12);
    camera.setRoundPixels(true);
    camera.fadeIn(240, 30, 48, 53);
    this.movement = new PlayerMovement(this, this.player);
    const keyboard = this.input.keyboard;
    if (keyboard !== null) {
      this.galeSkipKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ENTER, false);
      this.galeConfirmKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE, false);
    }
    this.footstepEffects = new FootstepEffects(this);

    this.residents = [
      this.createResident(315, 545, "Mara", "lowharbor-npc-peasant"),
      this.createResident(1080, 400, "Rill", "lowharbor-npc-tavern"),
      this.createResident(365, 438, "Mallow", "lowharbor-npc-tavern", true),
    ];
    this.residents.forEach((resident) => this.physics.add.collider(this.player, resident));
    this.add.image(LOWHARBOR_BUS_STOP.x, LOWHARBOR_BUS_STOP.y - 1, "explorer-shadow")
      .setOrigin(0.5).setScale(6.2, 0.66).setDepth(LOWHARBOR_BUS_STOP.y - 1).setAlpha(0.5);
    this.bus = this.add.image(LOWHARBOR_BUS_STOP.x, LOWHARBOR_BUS_STOP.y, "lowharbor-public-bus")
      .setOrigin(0.5, 76 / 106).setScale(1.4).setDepth(LOWHARBOR_BUS_STOP.y);
    this.addBlocker(blockers, LOWHARBOR_BUS_STOP.x, LOWHARBOR_BUS_STOP.y - 12, 76, 28);
    this.createAmbientCrabs();
    this.createBottleCollectibles();
    registerItemIcons(this);
    this.enemies = [];
    this.combat = new CombatController(
      this, this.player, this.launchData.combatState, this.launchData.inventory, this.enemies,
      this.launchData.gameAudio, (message) => this.launchData.hud.showNotice(message),
      () => {
        if (this.launchData.multiplayer.isConnected) {
          this.launchData.multiplayer.requestHomeRespawn();
          this.launchData.hud.showNotice("You were defeated. The room is returning you to your cottage.");
          return;
        }
        this.launchData.combatState.respawn(this.time.now);
        this.finishReturnToMossvale({ x: 428, y: 444 });
      },
      (enemy) => this.onEnemyDefeated(enemy),
      (enemy) => this.claimReward(enemy),
      (ability) => this.launchData.multiplayer.requestPvpAttack(ability),
      (enemyId: string, ability: boolean) => {
        if (!this.launchData.multiplayer.isConnected) return false;
        this.launchData.multiplayer.sendEnemyAttack(enemyId, ability);
        return true;
      },
      async (amount: number) => {
        if (!this.launchData.multiplayer.isConnected) return "unavailable";
        const now = this.time.now;
        if (now - this.lastHealIntentAt < HEAL_INTENT_COOLDOWN_MS) return "cooldown";
        this.lastHealIntentAt = now;
        const result = await this.launchData.multiplayer.sendHeal(amount);
        return result.accepted ? "accepted" : "rejected";
      },
    );
    this.enemyUnsubscribers.push(
      this.launchData.multiplayer.subscribeEnemySnapshot((snapshot) => this.applyEnemySnapshot(snapshot)),
      this.launchData.multiplayer.subscribeEnemyHit((hit) => this.applyEnemyHit(hit)),
      this.launchData.multiplayer.subscribeEnemyAttack((attack) => this.applyEnemyAttack(attack)),
    );
    this.unsubscribeNetworkPlayers = this.launchData.multiplayer.subscribePlayers(
      (players, ownSessionId) => this.syncNetworkPlayers(players, ownSessionId),
    );
    this.unsubscribePvpImpacts = this.launchData.multiplayer.subscribePvpImpacts(
      (event) => this.showPvpImpact(event),
    );
    this.galeUnsubscribers.push(
      this.launchData.multiplayer.subscribeGaleCinematic((message) => this.beginGaleCinematic(message)),
      this.launchData.multiplayer.subscribeGaleState((state) => this.applyGaleState(state)),
      this.launchData.multiplayer.subscribeGaleBattle((message) => this.beginGaleBattle(message)),
      this.launchData.multiplayer.subscribeGaleVictory((message) => this.showGaleVictory(message)),
      this.launchData.multiplayer.subscribeGaleAborted((message) => this.endGaleEncounter(message)),
      this.launchData.multiplayer.subscribeGaleSync((message) => this.applyGaleSync(message)),
    );
    this.launchData.multiplayer.requestGaleSync();
    this.ensureEncounterEnemies();
    this.createInteractions();
    this.addReturnBusTarget();
    this.interactions = new InteractionSystem(
      this, this.player, this.targets,
      (prompt) => this.launchData.hud.setInteractionPrompt(prompt),
      () => this.launchData.gameAudio.playInteraction(),
    );
    this.add
      .text(480, 28, "LOWHARBOR REACH", {
        fontFamily: "Georgia, serif", fontSize: "14px", color: "#f1e2bd",
        stroke: "#273b42", strokeThickness: 4,
      })
      .setOrigin(0.5).setScrollFactor(0).setDepth(10000);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.shutdown, this);
    this.launchData.hud.showNotice("Lowharbor Reach — a coast with its own weather and its own history.");
  }

  override update(time: number, _delta: number): void {
    this.nameplate.update();
    this.residents.forEach((resident) => resident.nameplate.update());
    if (this.transitioning) return;
    if (this.galeActive && this.galePhase === "cinematic") {
      const confirmJust = this.galeConfirmKey !== null ? Phaser.Input.Keyboard.JustDown(this.galeConfirmKey) : false;
      const skipJust = this.galeSkipKey !== null ? Phaser.Input.Keyboard.JustDown(this.galeSkipKey) : false;
      if (confirmJust || skipJust) {
        this.handleGaleCinematicInput();
      }
    }
    const galeBlocksInput = this.galeActive && this.galePhase !== "battle";
    const enabled = !this.launchData.hud.isInputCaptured && !this.networkDead && this.launchData.combatState.currentHp > 0 && !galeBlocksInput;
    this.movement.setEnabled(enabled);
    this.interactions.setEnabled(enabled);
    this.combat.setEnabled(enabled);
    this.movement.update(time);
    this.launchData.multiplayer.updateInput(this.movement.getNetworkInput(), _delta);
    const networkBlend = 1 - Math.exp(-_delta / 85);
    const remoteObstacles = getRegionObstacles("lowharbor");
    for (const remote of this.remotePlayers.values()) {
      // Snap across geometry so remote players never lerp (and clip) through the
      // sea rails, houses, or shoreline rocks.
      if (isSegmentBlocked(
        remote.sprite.x, remote.sprite.y,
        remote.snapshot.x, remote.snapshot.y,
        remoteObstacles, PLAYER_BODY.halfWidth, PLAYER_BODY.halfHeight, PLAYER_BODY.centerOffsetY,
      )) {
        remote.sprite.x = remote.snapshot.x;
        remote.sprite.y = remote.snapshot.y;
      } else {
        remote.sprite.x = Phaser.Math.Linear(remote.sprite.x, remote.snapshot.x, networkBlend);
        remote.sprite.y = Phaser.Math.Linear(remote.sprite.y, remote.snapshot.y, networkBlend);
      }
      remote.sprite.showPose(remote.snapshot.facing, remote.snapshot.moving && !remote.snapshot.dead, false, time);
      remote.sprite.setAlpha(remote.snapshot.dead ? 0.25 : 1);
      remote.label.setPosition(remote.sprite.x, remote.sprite.y - 57).setDepth(remote.sprite.y + 60);
    }
    if (this.networkOwn !== null && this.networkOwn.region === "lowharbor" && !this.networkOwn.dead) {
      const error = Phaser.Math.Distance.Between(this.player.x, this.player.y, this.networkOwn.x, this.networkOwn.y);
      if (error > 48) this.player.setPosition(this.networkOwn.x, this.networkOwn.y);
    }
    this.player.setEquipment(this.launchData.combatState.weaponId, this.launchData.getEquippedCapeId());
    this.waterFrameElapsed += _delta;
    while (this.waterFrameElapsed >= 100) {
      this.waterFrameElapsed -= 100;
      this.waterFrame = (this.waterFrame + 1) % 4;
      this.openWater.setTexture("lowharbor-water-animation", this.waterFrame);
    }
    const surface = this.surfaceAt(this.player.x, this.player.y);
    this.launchData.gameAudio.updateFootsteps(_delta, this.movement.isMoving, this.movement.isSprinting, surface);
    this.footstepEffects.update(_delta, this.player.x, this.player.y, this.movement.isMoving, this.movement.isSprinting, surface);
    this.combat.update(time);
    // Never spawn ordinary story enemies during the finale; the Gale Keeper
    // encounter owns the arena until it fully resets.
    if (!this.galeActive) this.ensureEncounterEnemies();
    // The finale owns the soundtrack and weather; ordinary combat music must not
    // override feelmywrath or the restored peaceful theme during the encounter.
    if (!this.galeActive) {
      const encounterZone = this.combat.activeEncounterZone;
      this.launchData.soundtrack.setCombatEncounter(encounterZone !== null, encounterZone ?? "combat");
    }
    this.updateGaleStorm(_delta);
    this.updateAmbientCrabs(time);
    this.updateQuestObjectVisibility();
    this.lighthouseBeam.setRotation(this.lighthouseBeam.rotation + _delta * 0.00011);
    this.interactions.update();
  }

  private ensureEncounterEnemies(): void {
    const story = this.launchData.storyChapter;
    const spawns: EnemySpawnPoint[] = [];
    if (story.hasEvent("read-lowharbor-charter") && !story.hasEvent("defeated-breakwater-guardian")) {
      spawns.push({ id: "lowharbor-breakwater-guardian", kind: "echo_guardian", x: 670, y: 200 });
    }
    if (story.hasEvent("found-singing-glass") && !story.hasEvent("defeated-glasshouse-guardian")) {
      spawns.push({ id: "lowharbor-glasshouse-guardian", kind: "echo_archivist", x: 1080, y: 430 });
    }
    if (story.hasEvent("opened-stormspire") && !story.hasEvent("defeated-gale-keeper")) {
      spawns.push({ id: "lowharbor-gale-keeper", kind: "echo_warden", x: 1010, y: 1060 });
    }
    if (story.hasEvent("opened-stormspire")) {
      spawns.push({ id: "lowharbor-saltwind-bat", kind: "cave_bat", x: 825, y: 545 });
    }
    if (this.launchData.multiplayer.isConnected) {
      // Multiplayer: enemies are server-authoritative and story-gated. Report the
      // currently-unlocked spawn ids once; the server spawns and shares them.
      const ids = spawns.map((spawn) => spawn.id);
      const key = ids.join(",");
      if (key !== this.lastUnlockKey) {
        this.lastUnlockKey = key;
        this.launchData.multiplayer.sendEnemyUnlock(ids);
      }
      return;
    }
    for (const spawn of spawns) {
      if (this.enemies.some((enemy) => enemy.spawn.id === spawn.id)) continue;
      const enemy = new EnemyEntity(
        this,
        spawn,
        false,
        (cue, style) => this.launchData.gameAudio.playEnemyCue(cue, style),
        spawn.id === "lowharbor-gale-keeper" ? "The Gale Keeper" : spawn.id === "lowharbor-saltwind-bat" ? "Saltwind Bat" : undefined,
        spawn.id === "lowharbor-gale-keeper" ? 1.55 : 1,
        spawn.id === "lowharbor-gale-keeper" ? 0.9 : undefined,
      );
      this.physics.add.collider(enemy, this.blockers);
      this.enemies.push(enemy);
    }
  }

  private createInteractions(): void {
    const story = this.launchData.storyChapter;
    const target = (x: number, y: number, action: string, interact: () => void, canInteract: () => boolean = () => true): void => {
      this.targets.push({ position: { x, y }, action, priority: 3, canInteract, interact });
    };
    target(315, 545, "Speak with Mara, Lowharbor's bellkeeper", () => this.talkToMara());
    target(390, 443, "Listen to the silent harbor bell", () => {
      this.launchData.hud.showDialogue("The silent harbor bell", [
        "Its lip is cracked and the clapper is gone. Salt has filled the hollow where the note should start.",
        "The tide keeps time anyway, moving the bell rope with each breath of wind.",
      ], () => this.record("heard-lowharbor-bell"));
    }, () => !story.hasEvent("heard-lowharbor-bell"));
    target(424, 448, "Read the harbor charter beside the bell", () => {
      this.launchData.hud.showDialogue("The harbor charter", [
        "The old charter tells every keeper to ring before a squall. It never says the bell controls the sea—only that neighbors should warn each other.",
        "A brass rubbing in the margin shows the missing clapper hanging from the north breakwater.",
      ], () => this.record("read-lowharbor-charter"));
    }, () => story.hasEvent("heard-lowharbor-bell") && !story.hasEvent("read-lowharbor-charter"));
    target(670, 160, "Recover the bell's bronze clapper", () => {
      this.launchData.hud.showDialogue("The clapper in the tide pool", [
        "The guardian's brine crust breaks away from the bronze clapper. It's heavy, but its striker is still smooth from years of use.",
        "Mara will know how to fit it back into the bell without cracking the old lip.",
      ], () => this.record("recovered-lowharbor-clapper"));
    }, () => story.hasEvent("defeated-breakwater-guardian") && !story.hasEvent("recovered-lowharbor-clapper"));
    target(390, 443, "Ring Lowharbor's warning bell", () => {
      this.launchData.hud.showDialogue("A shared warning", [
        "Mara hooks the clapper you found back into place and pulls the rope. The clear note rolls over the water.",
        "A pale answer flashes from the salt orchard, where the old beacon has been dark for years.",
      ], () => {
        this.bellClapper.setVisible(true);
        this.tweens.add({
          targets: [this.warningBell, this.bellClapper],
          angle: { from: -12, to: 12 },
          yoyo: true,
          repeat: 3,
          duration: 90,
          onComplete: () => {
            this.warningBell.setAngle(0);
            this.bellClapper.setAngle(0);
          },
        });
        this.launchData.gameAudio.playUiConfirm();
        this.record("rang-lowharbor-bell");
      });
    }, () => story.hasEvent("recovered-lowharbor-clapper") && !story.hasEvent("rang-lowharbor-bell"));

    target(1080, 400, "Speak with Rill, the glasskeeper", () => this.talkToRill());
    target(1100, 320, "Inspect the singing glass", () => {
      this.launchData.hud.showDialogue("A note in the salt glass", [
        "The lens hums three notes when wind crosses its chipped edge. They match the intervals sketched beside the harbor charter.",
        "Rill says the old glasshouse furnace has a guardian that wakes whenever anyone touches the lens.",
      ], () => this.record("found-singing-glass"));
    }, () => story.hasEvent("rang-lowharbor-bell") && !story.hasEvent("found-singing-glass"));
    target(790, 356, "Set the windglass lens in the harbor beacon", () => {
      this.launchData.hud.showDialogue("The beacon's eye", [
        "Rill seats the lens in the beacon. The three notes settle into a single steady glow, bright enough to reach the old tide stair.",
        "The glass hasn't changed the weather. It's made the coast visible to itself again.",
      ], () => {
        this.record("restored-windglass-lens");
        this.tweens.add({ targets: this.singingLens, x: 750, y: 188, scale: 1.5, alpha: 0, duration: 420, ease: "Sine.easeIn" });
        this.beaconLens.setVisible(true).setAlpha(0);
        this.tweens.add({ targets: this.beaconLens, alpha: 1, scale: 1.5, duration: 280, ease: "Back.easeOut" });
        this.launchData.onUnlockCrystalLantern();
        const crystals = this.launchData.inventory.add("creek_crystal", 2);
        this.launchData.hud.showNotice(crystals.ok
          ? "Crystal Lantern crafting unlocked. +2 Creek Crystal."
          : "Crystal Lantern crafting unlocked. Your pack was full, so the Creek Crystals could not be carried.");
      });
    }, () => story.hasEvent("defeated-glasshouse-guardian") && !story.hasEvent("restored-windglass-lens"));

    target(1002, 740, "Open the tide stair to the drowned archive", () => {
      this.launchData.hud.showDialogue("The revealed stair", [
        "The beacon lays a clean stripe of light across a hidden stair. Its upper stones are dry, though the sea reaches the steps below.",
        "A brass plate reads: 'Records above the flood line; decisions belong to the living.'",
      ], () => this.record("entered-drowned-archive"));
    }, () => story.hasEvent("restored-windglass-lens") && !story.hasEvent("entered-drowned-archive"));
    target(974, 806, "Read the keepers' storm record", () => {
      this.launchData.hud.showDialogue("The drowned archive", [
        "Stormspire's first keeper trapped a gale inside a bronze resonator during a season of shipwrecks. The archive says the keeper meant to release it when the coast had safer beacons.",
        "Years passed. One family feared the release; another feared what the trapped wind was becoming. Neither account calls it a monster.",
        "The final line is recent: 'If the bell rings again, bring both households to the Spire.'",
      ], () => this.record("read-drowned-archive"));
    }, () => story.hasEvent("entered-drowned-archive") && !story.hasEvent("read-drowned-archive"));
    target(1090, 900, "Open the stair to Stormspire", () => {
      this.launchData.hud.showDialogue("The Stormspire stair", [
        "Mara and Rill take opposite sides of the old rope. Together they open the gate, choosing to meet the trapped storm as neighbors instead of heirs to an argument.",
      ], () => this.record("opened-stormspire"));
    }, () => story.hasEvent("reconciled-twin-keepers") && !story.hasEvent("opened-stormspire"));
    target(1146, 900, "Ring the Dawn Chime", () => {
      this.launchData.hud.showDialogue("A morning without storms", [
        "The old guardian falls silent. With Mara and Rill holding the rope, you choose a low, warm note: a warning people can answer, not a lock on the sky.",
        "The gale leaves Stormspire as rain. By morning, sailcloth is drying on every roof in Lowharbor.",
        "Mara's first new bell schedule includes the northern crossing. There are islands beyond the haze, and this time the route is an invitation.",
      ], () => this.record("rang-dawn-chime"));
    }, () => story.hasEvent("defeated-gale-keeper") && !story.hasEvent("rang-dawn-chime"));

    target(365, 438, "Hear Mallow's latest map trouble", () => this.talkToMallow());
    target(1225, 645, "Search the abandoned crab pots", () => {
      this.launchData.hud.showDialogue("A brass compass", [
        "The compass is wedged in a crab pot, beside a note that says 'not lost, only briefly underwater.' Mallow's map case is still open at the docks.",
      ], () => {
        this.record("found-mallow-compass");
        this.tweens.add({ targets: this.mallowCompass, alpha: 0, y: "-=6", duration: 220 });
      });
    }, () => story.hasEvent("met-mallow-compass") && !story.hasEvent("found-mallow-compass"));
    target(365, 438, "Return Mallow's compass", () => {
      this.launchData.hud.showDialogue("Mallow's northern route", [
        "Mallow celebrates, studies the needle, then turns the map the right way up. The line points north beyond the haze—toward a scatter of small islands.",
        "He promises to chart it properly once he's dried the map. He hasn't noticed the map is upside down again.",
      ], () => this.record("returned-mallow-compass"));
    }, () => story.hasEvent("found-mallow-compass") && !story.hasEvent("returned-mallow-compass"));
    target(LOWHARBOR_BUS_STOP.x + 42, LOWHARBOR_BUS_STOP.y, "Board the Public Bus to Mossvale", () => this.leave());
    // Replayable Gale Keeper finale: a storm-worn standing stone on the beach
    // beside Stormspire, usable after the original story completion.
    target(1175, 985, "Touch the storm-worn stone (Gale Keeper)", () => this.startGaleFromPortal(),
      () => story.hasEvent("rang-dawn-chime") && !this.galeActive);
  }

  private startGaleFromPortal(): void {
    if (this.galeActive) return;
    if (this.launchData.multiplayer.isConnected) {
      this.launchData.multiplayer.startGaleEncounter();
    } else {
      this.beginGaleCinematic({ encounterId: 0, serverTime: Date.now() });
    }
  }

  private talkToMara(): void {
    const story = this.launchData.storyChapter;
    const lines = !story.hasEvent("met-lowharbor-keeper")
      ? [
          "I'm Mara, Lowharbor's bellkeeper. The warning bell has been silent since the last gale tore its clapper away.",
          "Our beacon used to carry the note all the way to the orchard. If you have a little time, help us hear what the coast is trying to say.",
        ]
      : story.hasEvent("read-drowned-archive")
        ? ["The archive doesn't choose between our families. It asks us to keep the warning together.", "Rill and I will meet you at Stormspire."]
        : story.hasEvent("rang-lowharbor-bell")
          ? ["The beacon answered from the salt orchard. Rill keeps the glasshouse key; he's never trusted my version of the old storm story."]
          : ["The clapper hangs on the north breakwater. Once the guardian leaves, we can ring the warning again."];
    this.launchData.hud.showDialogue("Mara · Bellkeeper", lines, () => {
      if (!story.hasEvent("met-lowharbor-keeper")) this.record("met-lowharbor-keeper");
      else if (story.hasEvent("read-drowned-archive") && !story.hasEvent("told-mara-archive")) {
        this.record("told-mara-archive");
        if (story.hasEvent("told-rill-archive")) this.record("reconciled-twin-keepers");
      }
    });
  }

  private talkToRill(): void {
    const story = this.launchData.storyChapter;
    const lines = !story.hasEvent("met-glasshouse-keeper")
      ? ["Rill. I keep what's left of the salt orchard. The old panes hum before a storm, so people stopped coming here.", "I think the glass is trying to tell us something. I don't know if Mara will listen."]
      : story.hasEvent("read-drowned-archive")
        ? ["The storm was meant to be released. I spent years fearing the wrong thing: not the gale, but making the choice alone.", "I'll stand with Mara at the Spire."]
        : story.hasEvent("found-singing-glass")
          ? ["The three notes are a key, not a warning. Put the lens back in the harbor beacon and see what it finds."]
          : ["The glasshouse is north along the salt path. Please don't touch the singing lens until the furnace guardian is quiet."];
    this.launchData.hud.showDialogue("Rill · Glasskeeper", lines, () => {
      if (!story.hasEvent("met-glasshouse-keeper") && story.hasEvent("rang-lowharbor-bell")) {
        this.record("met-glasshouse-keeper");
      } else if (story.hasEvent("read-drowned-archive") && !story.hasEvent("told-rill-archive")) {
        this.record("told-rill-archive");
        if (story.hasEvent("told-mara-archive")) this.record("reconciled-twin-keepers");
      }
    });
  }

  private talkToMallow(): void {
    const story = this.launchData.storyChapter;
    if (!story.hasEvent("met-mallow-compass")) {
      this.launchData.hud.showDialogue("Mallow · Courier", [
        "Mallow, courier, cartographer, and recent owner of one extremely wet map. I dropped my brass compass near the tide stair.",
        "It points north. Unless it's upside down. Either way, it's important to my work and I'd be thrilled to see it again.",
      ], () => this.record("met-mallow-compass"));
    } else if (story.hasEvent("found-mallow-compass") && !story.hasEvent("returned-mallow-compass")) {
      this.launchData.hud.showDialogue("Mallow · Courier", [
        "You found it! That needle is pointing north, which is where the islands are, unless the map is sideways.",
        "Mallow turns the map the right way up, discovers the northern route, then accidentally folds the map over the route itself.",
      ], () => {
        this.record("returned-mallow-compass");
        if (this.launchData.wallet.claimReward("lowharbor:mallow-compass", 28)) {
          this.launchData.hud.showNotice("Mallow pays you 28 Bridge Marks for the rescue.");
        }
      });
    } else {
      this.launchData.hud.showDialogue("Mallow · Courier", [
        story.hasEvent("found-mallow-compass")
          ? "You found it! That needle is pointing north, which is where the islands are, unless the map is sideways."
          : "The brass compass should be near the lower tide stair. I left a note on the crab pots that says 'not lost.'",
      ], () => undefined);
    }
  }

  private applyEnemySnapshot(snapshot: EnemySnapshotMessage): void {
    if (snapshot.region !== "lowharbor") return;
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
        const isKeeper = state.id === "lowharbor-gale-keeper";
        const isBat = state.id === "lowharbor-saltwind-bat";
        enemy = new EnemyEntity(
          this,
          { id: state.id, kind: state.kind, x: state.x, y: state.y },
          false,
          (cue, style) => this.launchData.gameAudio.playEnemyCue(cue, style),
          isKeeper ? "The Gale Keeper" : isBat ? "Saltwind Bat" : undefined,
          isKeeper ? 1.55 : 1,
          isKeeper ? 0.9 : undefined,
          true,
        );
        this.enemies.push(enemy);
        this.physics.add.collider(enemy, this.blockers);
      }
      enemy.applyRemoteState(state.x, state.y, state.hp, state.alive, state.engaged, state.phase, state.pattern);
    }
    for (let i = this.enemies.length - 1; i >= 0; i -= 1) {
      const enemy = this.enemies[i]!;
      if (this.remoteEnemyRegions.has(enemy.spawn.id) && !seen.has(enemy.spawn.id)) {
        enemy.dispose();
        this.remoteEnemyRegions.delete(enemy.spawn.id);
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
    if (attack.targetId !== this.launchData.multiplayer.sessionId) return;
    this.combat.applyEnemyHitFeedback(attack.damage, { x: attack.x, y: attack.y }, attack.shieldAbsorbed ?? 0, attack.hpDamage ?? attack.damage);
  }

  private onEnemyDefeated(enemy: EnemyEntity): void {
    if (enemy.spawn.id === "lowharbor-breakwater-guardian") this.record("defeated-breakwater-guardian");
    if (enemy.spawn.id === "lowharbor-glasshouse-guardian") this.record("defeated-glasshouse-guardian");
    if (enemy.spawn.id === "lowharbor-gale-keeper") this.record("defeated-gale-keeper");
    // Solo finale victory: the replay boss death ends the encounter locally.
    if (enemy.spawn.id === "gale-keeper-replay" && this.galeActive && !this.launchData.multiplayer.isConnected) {
      this.showGaleVictory({ encounterId: 0, rewardCoins: 0 });
      // Clear the hostile supports at once so the player cannot be killed while
      // the victory banner plays; the boss corpse finishes its own death anim.
      this.despawnSoloGaleSupports();
      this.time.delayedCall(6_000, () => {
        this.despawnSoloGaleEncounter();
        this.endGaleEncounter({ encounterId: 0, reason: "reset" });
      });
    }
  }

  private despawnSoloGaleSupports(): void {
    for (let i = this.enemies.length - 1; i >= 0; i -= 1) {
      const enemy = this.enemies[i]!;
      if (enemy.spawn.id === "gale-keeper-replay") continue;
      if (GALE_ENCOUNTER_SPAWNS.some((spawn) => spawn.id === enemy.spawn.id)) {
        enemy.dispose();
        this.enemies.splice(i, 1);
      }
    }
  }

  private despawnSoloGaleEncounter(): void {
    for (let i = this.enemies.length - 1; i >= 0; i -= 1) {
      const enemy = this.enemies[i]!;
      if (GALE_ENCOUNTER_SPAWNS.some((spawn) => spawn.id === enemy.spawn.id)) {
        enemy.dispose();
        this.enemies.splice(i, 1);
      }
    }
  }

  private claimReward(enemy: EnemyEntity): number {
    // The replayable finale grants no repeatable coins.
    if (GALE_ENCOUNTER_SPAWNS.some((spawn) => spawn.id === enemy.spawn.id)) return 0;
    const rewardId = `lowharbor:${enemy.spawn.id}`;
    const paid = this.launchData.wallet.claimReward(rewardId, enemy.archetype.rewardCoins);
    return paid ? enemy.archetype.rewardCoins : 0;
  }

  private record(event: Parameters<StoryChapter["record"]>[0]): void {
    const firstTime = !this.launchData.storyChapter.hasEvent(event);
    this.launchData.storyChapter.record(event);
    if (firstTime) this.launchData.onSave();
  }

  private createResident(
    x: number,
    y: number,
    name: string,
    textureKey: string,
    flipX = false,
  ): StoryNpc {
    const resident = new StoryNpc(this, {
      x,
      y,
      name,
      textureKey,
      animationKey: `lowharbor-${name.toLowerCase()}-idle`,
      frameCount: 4,
    });
    resident.setFlipX(flipX);
    return resident;
  }

  private registerBeachFrames(): void {
    const addFrame = (textureKey: string, name: string, x: number, y: number, width: number, height: number): void => {
      const texture = this.textures.get(textureKey);
      if (!texture.has(name)) texture.add(name, 0, x, y, width, height);
    };
    addFrame("lowharbor-coast-props", "palm", 0, 0, 96, 96);
    addFrame("lowharbor-coast-props", "shore-rock", 96, 0, 32, 32);
    addFrame("lowharbor-coast-props", "wet-rock", 128, 0, 32, 32);
    // The 64 x 112 dock begins at x=168 in this atlas. The old crop cut off
    // its left railing and made the pier appear to be half missing.
    addFrame("lowharbor-coast-props", "dock", 168, 0, 64, 112);
    addFrame("lowharbor-coast-props", "shell", 0, 96, 32, 32);
    addFrame("lowharbor-coast-props", "scallop", 32, 96, 32, 32);
    addFrame("lowharbor-coast-props", "barrel", 96, 96, 32, 32);
    addFrame("lowharbor-coast-props", "crate", 96, 128, 32, 64);
    addFrame("lowharbor-coast-props", "crate-short", 128, 128, 32, 64);
    addFrame("lowharbor-coast-props", "driftwood", 192, 192, 64, 32);
    addFrame("lowharbor-collectibles", "message-bottle", 0, 96, 32, 32);
    addFrame("lowharbor-collectibles", "sea-glass", 32, 96, 32, 32);
    addFrame("lowharbor-collectibles", "crab", 192, 224, 32, 32);
    addFrame("lowharbor-pixelcrawler-cottage", "cottage-roof", 0, 0, 212, 150);
    // Source pixels below row 229 are transparent canvas padding. Cropping to
    // the last opaque row makes the artwork's visible feet share the ground line.
    addFrame("lowharbor-pixelcrawler-cottage", "cottage-base", 0, 150, 212, 80);
  }

  private registerDockLayers(): void {
    // Keep the boardwalk's long planked deck in its authored orientation and
    // flip only the blue-capped support pilings so their wet ends face the sea
    // along Lowharbor's north-facing landing.
    const source = this.textures.get("lowharbor-coast-props").getSourceImage();
    if (!(source instanceof HTMLImageElement) && !(source instanceof HTMLCanvasElement)) {
      throw new Error("Could not prepare the Lowharbor dock layers from the beach artwork.");
    }
    const makeLayer = (key: string, isDeck: boolean): void => {
      if (this.textures.exists(key)) return;
      const texture = this.textures.createCanvas(key, 64, 112);
      if (texture === null) throw new Error(`Could not create the ${key} dock layer.`);
      const context = texture.getContext();
      context.imageSmoothingEnabled = false;
      context.drawImage(source, 168, 0, 64, 112, 0, 0, 64, 112);
      if (isDeck) {
        context.clearRect(0, 0, 11, 112);
        context.clearRect(51, 0, 13, 112);
      } else {
        context.clearRect(11, 0, 40, 112);
      }
      texture.refresh();
    };
    makeLayer("lowharbor-dock-planks", true);
    makeLayer("lowharbor-dock-pilings", false);
  }

  private registerQuestObjectArt(): void {
    // Small authored pixel sprites make quest objects readable at the game's
    // native scale while keeping their edges crisp. These are world sprites,
    // not generic interaction markers.
    const palette: Readonly<Record<string, string>> = {
      o: "#30292a", b: "#51362f", B: "#875536", h: "#bc8750", H: "#e0b56d",
      d: "#3c6977", c: "#66b9bd", C: "#c6f1d9", g: "#f0d389", G: "#fff2c6",
      r: "#a93e38", n: "#426d89", N: "#70becb", s: "#464b50", S: "#85847c", l: "#b6a994",
    };
    const sprites: readonly { key: string; rows: readonly string[] }[] = [
      { key: "lowharbor-bell-frame", rows: [
        "....oBBBBBBBBBBBBBBBBBBBBBo....", "....oBHHHHHHHHHHHHHHHHHHHBo....",
        "....oBBBBBBBBBBBBBBBBBBBBBo....", "....oB...................Bo....",
        "....oB........oo.........Bo....", "....oB........oB.........Bo....",
        "....oB........oB.........Bo....", "....oB........oB.........Bo....",
        "....oB........oB.........Bo....", "....oB........oB.........Bo....",
        "....oB........oB.........Bo....", "....oB........oB.........Bo....",
        "....oB........oB.........Bo....", "....oB........oB.........Bo....",
        "....oB........oB.........Bo....", "....oB........oB.........Bo....",
        "....oB........oB.........Bo....", "....oB........oB.........Bo....",
        "....oB........oB.........Bo....", "....oB........oB.........Bo....",
        "....oB........oB.........Bo....", "....oB........oB.........Bo....",
        "....oB........oB.........Bo....", "....oB........oB.........Bo....",
        "....oB........oB.........Bo....", "....oB........oB.........Bo....",
        "....oB........oB.........Bo....", "....oB........oB.........Bo....",
        "....oB........oB.........Bo....", "...oBB........oB.........BBo...",
        "..oBBB........oB.........BBBo..", ".oBBBBB........oB.........BBBBBo.",
        "oBBBBBBBB......oB......BBBBBBBBBo", "oBHHBBBBB......oB......BBBBBHHBBo",
        "oBBBBBBBB......oB......BBBBBBBBBo", "..ooooooo...............ooooooo..",
      ] },
      { key: "lowharbor-bell", rows: [
        ".......oo.......", "......oHHo......", "......oBBo......",
        ".....oBBBBBo.....", "....oBBBBBBBo....", "...oBBBBBBBBBo...",
        "..oBBHHBBHHBBBo..", "..oBBBBBBBBBBBo..", "...oBBBBBBBBBo...",
        "....oBBBBBBBo....", "...oBBBBBBBBBo...", "..oBBBBBBBBBBBo..",
        ".oBBBBBBBBBBBBBo.", "oBBHHBBBBBBBHHBBo", "oBBBBBBBBBBBBBBBo",
        ".oooooooooooooooo.",
      ] },
      { key: "lowharbor-clapper", rows: [
        ".......oo.......", ".......oH.......", ".......oB.......",
        ".......oB.......", ".......oB.......", ".......oB.......",
        "......oBBB......", ".....oBHHBBo.....", "....oBBBBBBBo....",
        ".....oBBBBBo.....", "......oooooo.....",
      ] },
      { key: "lowharbor-singing-lens", rows: [
        "......oo......", "....ooddoo....", "...odcccccdo...", "..odccccccCdo..",
        ".odccCcccccCdo.", ".dcccCccccchCdo", "odccccccccCCcdo", "odccccccccccdo",
        "odccccccccccdo", ".odccccccccdo..", ".oodddddddoo...", "..oooo..oooo...",
      ] },
      { key: "lowharbor-windglass-socket", rows: [
        "......oo......", "....ooddoo....", "...odbBBbdo...", "..odBBBBBBdo..",
        ".odBBggggBBdo.", ".dBBg....gBBd.", "odBg......gBdo", "odBg......gBdo",
        ".dBBg....gBBd.", ".odBBggggBBdo.", "..odBBBBBBdo..", "...oddddddo...",
        "....obBBbo....", "...oBBBBBBbo...",
      ] },
      { key: "lowharbor-compass", rows: [
        "......oo......", "....oBBBB o...", "...oBggggBBo...", "..oBgBggBggBo..",
        ".oBggBrrBgggBo.", ".oBggBrrBgggBo.", "oBggBrrrrBggBBo", "oBggBnnnnBggBBo",
        ".oBggBnnBgggBo.", ".oBggBnnBgggBo.", "..oBggnnnBggBo..", "...oBggggBBo...",
        "....oBBBB o....", "......oo......",
      ] },
      { key: "lowharbor-crab-pot", rows: [
        ".....oooooooo.....", "...ooBBBBBBBBoo...", "..oBhhhhhhhhhhBo..", ".oBhBhhBBhhBBhBo.",
        ".oBhhBhhBBhhBBo..", "oBhhBBhhBBhhBBBo..", "oBhhBhhBBhhBBBBo..", ".oBhhBBhhBBhhBo..",
        ".oBBhhhhhhhhBBo..", "..oBBBBBBBBBBo...", "....oBB..BB o.....", "...on......no.....",
        "...oNNNNNNNNo.....",
      ] },
      { key: "lowharbor-archive-hatch", rows: [
        "........oooo........", "......ooSSSSoo......", ".....oSSSSSSSSo.....", "....oSSSSSSSSSSo....",
        "...oSSSSSSSSSSSSo...", "...oSS..........o...", "...oSS..oBBBB o..o...", "...oSS..oBBBBBo..o...",
        "...oSS..oBBBBBo..o...", "...oSS..oBBBBBo..o...", "...oSS..oBBBBBo..o...", "...oSS..oBBBBBo..o...",
        "...oSS..oBBBBBo..o...", "...oSS..oBBBBBo..o...", "...oSS..oBBBBBo..o...", "...oSS..oBBBBBo..o...",
        "...oSS..oBBBBBo..o...", "...oSS..oBBBBBo..o...", "...oSSSSSSSSSSSSo...", "..oSSSSSSSSSSSSSSo..",
        ".oSSSSSSSSSSSSSSSSo.", "oSSSSSSSSSSSSSSSSSSo", "oSSSSSSSSSSSSSSSSSSo", "oSSSSSSSSSSSSSSSSSSo",
      ] },
      { key: "lowharbor-archive-record", rows: [
        ".....oooooo.....", "....oHHHHHHo....", "...oHGGGGGGHo...", "...oHHoHHHHo...",
        "...oHHHHHHHHo...", "...oHHooHHHHo...", "...oHHHHHHHHo...", "...oHHHooHHHo...",
        "...oHHHHHHHHo...", "...oHHHHHHHHo...", "...oHHooHHHHo...", "...oHHHHHHHHo...",
        "....oHHHHHHo....", ".....oooooo.....", "......obbo.......", ".....obBBbo......",
      ] },
      { key: "lowharbor-stormspire-gate", rows: [
        ".......oooooooo.......", ".....ooSSSSSSSSoo.....", "....oSSSSSSSSSSSSo....", "...oSSSSSSSSSSSSSSo...",
        "..oSSSSSSSSSSSSSSSSo..", ".oSSSSSSSSSSSSSSSSSSo.", ".oSSSSo........oSSSSo.", ".oSSSSo..oooo..oSSSSo.",
        ".oSSSSo.oBBBBBo.oSSSSo.", ".oSSSSo.oBBBBBo.oSSSSo.", ".oSSSSo.oBgBBBo.oSSSSo.", ".oSSSSo.oBBBBBo.oSSSSo.",
        ".oSSSSo.oBBBBBo.oSSSSo.", ".oSSSSo.oBBBBBo.oSSSSo.", ".oSSSSo.oBBBBBo.oSSSSo.", ".oSSSSo.oBBBBBo.oSSSSo.",
        ".oSSSSo.oBBBBBo.oSSSSo.", ".oSSSSo.oBBBBBo.oSSSSo.", ".oSSSSo.oBBBBBo.oSSSSo.", ".oSSSSo.oBBBBBo.oSSSSo.",
        ".oSSSSo.oBBBBBo.oSSSSo.", ".oSSSSo.oBBBBBo.oSSSSo.", ".oSSSSo.oBBBBBo.oSSSSo.", ".oSSSSo.oBBBBBo.oSSSSo.",
        ".oSSSSSSSSSSSSSSSSSSo.", "..oSSSSSSSSSSSSSSSSo..", "...oSSSSSSSSSSSSSSo...", "..oSSSSSSSSSSSSSSSSo..",
      ] },
      { key: "lowharbor-dawn-chime", rows: [
        "......oooo......", ".....oHHHHo.....", "....oHGGGGHo....", "....oHGGGGHo....",
        ".....oHHHHo.....", ".......oBo.......", "......oBBo.......", ".....oBBBB o......",
        "....oBBBBBBBo.....", "......oBBo.........", "......oBBo.........", "......oBBo.........",
        "....ooBBBBoo.......", "...oBBBBBBBBBo.....", "...oBHHBHHBHHBo....", "...oBBBBBBBBBo.....",
        "....ooooooooo......",
      ] },
    ];
    for (const { key, rows } of sprites) {
      if (this.textures.exists(key)) this.textures.remove(key);
      const width = Math.max(...rows.map((row) => row.length));
      const texture = this.textures.createCanvas(key, width, rows.length);
      if (texture === null) throw new Error(`Could not create the ${key} quest sprite.`);
      const context = texture.getContext();
      context.imageSmoothingEnabled = false;
      for (let y = 0; y < rows.length; y += 1) {
        const row = rows[y]!.padEnd(width, ".");
        for (let x = 0; x < row.length; x += 1) {
          const color = palette[row[x]!];
          if (color === undefined) continue;
          context.fillStyle = color;
          context.fillRect(x, y, 1, 1);
        }
      }
      texture.refresh();
    }
  }

  private drawReach(): void {
    const textureKey = "lowharbor-ground";
    if (this.textures.exists(textureKey)) this.textures.remove(textureKey);
    const texture = this.textures.createCanvas(textureKey, WORLD_WIDTH, WORLD_HEIGHT);
    if (texture === null) throw new Error("Could not create Lowharbor's terrain canvas.");
    const context = texture.getContext();
    const sourceImage = this.textures.get("lowharbor-floors-source").getSourceImage();
    if (!(sourceImage instanceof HTMLImageElement)) throw new Error("Lowharbor floor source was not loaded as an image.");
    const source = sourceImage;
    context.imageSmoothingEnabled = false;
    this.openWater = this.add.tileSprite(WORLD_WIDTH / 2, WORLD_HEIGHT / 2, WORLD_WIDTH, WORLD_HEIGHT, "lowharbor-water-animation", 0)
      .setDepth(-1100);

    // Keep the beach on one clean source swatch. Alternating the warm/dark
    // packed-ground crop across every tile made the sand read as a striped rug.
    const sandTexture = document.createElement("canvas");
    sandTexture.width = 80;
    sandTexture.height = 32;
    const sandContext = sandTexture.getContext("2d");
    if (sandContext === null) throw new Error("Could not prepare Lowharbor's sand artwork.");
    sandContext.imageSmoothingEnabled = false;
    sandContext.drawImage(source, 80, 352, 80, 32, 0, 0, 80, 32);
    const sandPattern = context.createPattern(sandTexture, "repeat");
    if (sandPattern === null) throw new Error("Could not create Lowharbor's source-art sand pattern.");
    const shoreY = (x: number): number => 154 + Math.sin(x / 180) * 22 + Math.sin(x / 73) * 9;
    const shoreX = (y: number): number => 1298 + Math.sin(y / 167) * 54 + Math.sin(y / 83) * 20;
    // Find the real intersection of the north and east beaches. A hard-coded
    // meeting point made the separately traced shorelines miss and left a
    // sharp wedge where the sand polygon closed against the sea.
    let meetingX = WORLD_WIDTH;
    for (let step = 0; step < 24; step += 1) {
      const projectedX = shoreX(shoreY(meetingX));
      if (Math.abs(projectedX - meetingX) < 0.25) break;
      meetingX = (meetingX + projectedX) / 2;
    }
    const meetingY = shoreY(meetingX);
    const shoreline: { x: number; y: number }[] = [];
    for (let x = 0; x < meetingX; x += 3) shoreline.push({ x, y: shoreY(x) });
    for (let y = meetingY; y < WORLD_HEIGHT; y += 3) shoreline.push({ x: shoreX(y), y });
    shoreline.push({ x: shoreX(WORLD_HEIGHT), y: WORLD_HEIGHT });
    const traceShoreline = (): void => {
      context.beginPath();
      shoreline.forEach(({ x, y }, index) => {
        if (index === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      });
    };
    context.beginPath();
    context.moveTo(shoreline[0]!.x, shoreline[0]!.y);
    shoreline.slice(1).forEach(({ x, y }) => context.lineTo(x, y));
    context.lineTo(0, WORLD_HEIGHT);
    context.closePath();
    context.fillStyle = sandPattern;
    context.fill();

    // A narrow darker beach edge gives the waterline definition without
    // painting a broad road across the sand.
    const edgeCanvas = document.createElement("canvas");
    edgeCanvas.width = 80;
    edgeCanvas.height = 32;
    const edgeContext = edgeCanvas.getContext("2d");
    if (edgeContext === null) throw new Error("Could not prepare Lowharbor's shoreline edge.");
    edgeContext.imageSmoothingEnabled = false;
    edgeContext.drawImage(source, 80, 384, 80, 32, 0, 0, 80, 32);
    const edgePattern = context.createPattern(edgeCanvas, "repeat");
    if (edgePattern === null) throw new Error("Could not create Lowharbor's shoreline edge pattern.");
    context.save();
    traceShoreline();
    context.strokeStyle = edgePattern;
    context.globalAlpha = 0.24;
    context.lineWidth = 9;
    context.lineJoin = "round";
    context.lineCap = "round";
    context.stroke();
    // A narrow translucent shallow-water fringe softens the blue edge;
    // separated irregular glints borrow the water's own pale highlights
    // instead of forming a continuous cartoon foam stripe.
    traceShoreline();
    context.strokeStyle = "#9ec8d3";
    context.globalAlpha = 0.2;
    context.lineWidth = 3;
    context.stroke();
    context.globalAlpha = 0.28;
    context.strokeStyle = "#d3e8dc";
    context.lineWidth = 1;
    context.lineCap = "round";
    for (let x = 34; x <= meetingX; x += 53) {
      const y = shoreY(x) - 3;
      const length = 2 + ((Math.floor(x / 53) * 7) % 6);
      context.beginPath();
      context.moveTo(x, y);
      context.lineTo(x + length, y - (length % 2));
      context.stroke();
    }
    for (let y = meetingY + 38; y <= WORLD_HEIGHT; y += 67) {
      const x = shoreX(y) + 3;
      const length = 2 + ((Math.floor(y / 67) * 5) % 6);
      context.beginPath();
      context.moveTo(x, y);
      context.lineTo(x + (length % 2), y + length);
      context.stroke();
    }
    context.restore();

    texture.refresh();
    this.add.image(0, 0, textureKey).setOrigin(0).setDepth(-1000);

    // Four original 100 ms frames animate the complete offshore isle.
    // It is one authored environment piece, not a repeated stamp in open water.
    const island = this.add.sprite(1510, 236, "lowharbor-water-island", 0).setDepth(237).setScale(1.35);
    island.play("lowharbor-water-island-loop");

    this.addCoastalHouse(264, 493);
    this.addCoastalHouse(526, 478);
    this.addCoastalHouse(928, 388);
    this.drawLighthouse();
    this.drawBellTower();
    this.drawArchiveAndStormspire();
    this.addCoastalProps();
    this.drawQuestObjects();

    for (const [x, y, label] of [
      [242, 272, "LOWHARBOR"],
      [928, 282, "THE SALT ORCHARD"],
      [1168, 850, "STORMSPIRE"],
    ] as const) {
      this.add.text(x, y, label, {
        fontFamily: "Georgia, serif", fontSize: "15px", color: "#f0e3c5",
        stroke: "#354b48", strokeThickness: 4,
      }).setOrigin(0.5).setDepth(y - 1);
    }
  }

  private addCoastalHouse(x: number, baseY: number): void {
    const shadow = this.add.image(x, baseY - 1, "explorer-shadow").setScale(5.2, 0.9).setAlpha(0.48).setDepth(baseY - 1);
    const scale = 0.84;
    const wallHeight = 80 * scale;
    const houseBase = this.add.image(x, baseY, "lowharbor-pixelcrawler-cottage", "cottage-base")
      .setOrigin(0.5, 1).setScale(scale).setDepth(baseY);
    this.add.image(x, baseY - wallHeight, "lowharbor-pixelcrawler-cottage", "cottage-roof")
      .setOrigin(0.5, 1).setScale(scale).setDepth(baseY + 1);
    // Collision follows the lower stone-and-timber footprint, not the full sprite canvas.
    this.addBlocker(this.blockers, x - 27, baseY - 10, 124, 22);
    this.addBlocker(this.blockers, x + 82, baseY - 10, 16, 22);
    shadow.setDepth(houseBase.depth - 1);
  }

  private drawLighthouse(): void {
    const x = 750, baseY = 350;
    this.add.image(x, baseY, "lowharbor-lighthouse").setOrigin(0.5, 117 / 128).setScale(1.42).setDepth(baseY);
    this.add.image(x, baseY - 1, "explorer-shadow").setScale(2.8, 0.72).setAlpha(0.56).setDepth(baseY - 1);
    this.addBlocker(this.blockers, x, baseY - 7, 48, 18);
    const beaconY = baseY - 117 * 1.42 + 19;
    this.add.circle(x, beaconY, 22, 0xffe5a0, 0.13).setDepth(beaconY - 1);
    this.lighthouseBeam = this.add.graphics().setPosition(x, beaconY).setDepth(beaconY).setAlpha(0.1);
    this.lighthouseBeam.fillStyle(0xffe9a4, 0.45).fillTriangle(0, 0, 260, -34, 260, 34);
    this.tweens.add({ targets: this.lighthouseBeam, rotation: Math.PI * 2, duration: 11000, repeat: -1 });
  }

  private drawBellTower(): void {
    this.add.image(390, 440, "explorer-shadow")
      .setScale(0.9, 0.22).setAlpha(0.35).setDepth(436);
    this.add.image(390, 440, "lowharbor-bell-frame")
      .setOrigin(0.5, 1).setDepth(437);
    // The bell and its clapper are separate sprites so the bell can swing and
    // the missing part can be visibly restored when the quest advances.
    this.warningBell = this.add.image(390, 405, "lowharbor-bell")
      .setOrigin(0.5, 0).setScale(1.2).setDepth(438);
    this.bellClapper = this.add.image(390, 421, "lowharbor-clapper")
      .setOrigin(0.5, 0).setScale(0.9).setDepth(439);
    this.bellClapper.setVisible(this.launchData.storyChapter.hasEvent("recovered-lowharbor-clapper"));
    this.addBlocker(this.blockers, 390, 436, 36, 8);
  }

  private drawQuestObjects(): void {
    this.singingLens = this.add.image(1100, 320, "lowharbor-singing-lens")
      .setOrigin(0.5, 0.8).setScale(1.6).setDepth(321);
    this.tweens.add({ targets: this.singingLens, y: 314, yoyo: true, repeat: -1, duration: 850, ease: "Sine.easeInOut" });

    // The receiver is attached to the actual lighthouse lantern. The player
    // approaches its base; they never need to click an invisible point on top.
    const beaconY = 350 - 117 * 1.42 + 19;
    this.add.image(750, beaconY, "lowharbor-windglass-socket")
      .setOrigin(0.5).setScale(1.05).setDepth(beaconY + 2);
    this.beaconLens = this.add.image(750, beaconY, "lowharbor-singing-lens")
      .setOrigin(0.5).setScale(1.3).setDepth(beaconY + 3);

    this.harborCharter = this.add.image(424, 448, "lowharbor-archive-record")
      .setOrigin(0.5, 0.85).setScale(0.95).setDepth(449);
    this.breakwaterClapper = this.add.image(670, 160, "lowharbor-clapper")
      .setOrigin(0.5, 0.8).setScale(1.5).setDepth(161);
    this.tweens.add({ targets: this.breakwaterClapper, y: 156, yoyo: true, repeat: -1, duration: 720, ease: "Sine.easeInOut" });

    this.archiveHatch = this.add.image(1002, 740, "lowharbor-archive-hatch")
      .setOrigin(0.5, 0.82).setScale(1.6).setDepth(741);
    this.archiveRecord = this.add.image(974, 806, "lowharbor-archive-record")
      .setOrigin(0.5, 0.85).setScale(1.35).setDepth(807);

    this.stormspireGate = this.add.image(1090, 900, "lowharbor-stormspire-gate")
      .setOrigin(0.5, 0.9).setScale(1.9).setDepth(901);
    this.dawnChime = this.add.image(1146, 900, "lowharbor-dawn-chime")
      .setOrigin(0.5, 0.9).setScale(1.6).setDepth(901);

    // Replayable finale portal: a storm-worn standing stone with a pulsing
    // rune, clearly visible on the beach once the story is complete.
    const portalX = 1175;
    const portalY = 985;
    const portalBase = this.textures.exists("lowharbor-coast-props")
      ? this.add.image(0, 0, "lowharbor-coast-props", "wet-rock").setOrigin(0.5, 0.9).setScale(2.2)
      : this.add.rectangle(0, 0, 40, 30, 0x5b6b63).setOrigin(0.5, 0.9);
    const portalRune = this.textures.exists("equipment-rune-lightning")
      ? this.add.image(0, -34, "equipment-rune-lightning").setScale(1.4).setTint(0x9fe0d0)
      : this.add.circle(0, -34, 10, 0x9fe0d0, 0.9);
    const portalLabel = this.add.text(0, -62, "Storm-worn stone", {
      fontFamily: "Georgia, serif", fontSize: "11px", color: "#cfe6ff",
      stroke: "#10241c", strokeThickness: 3,
    }).setOrigin(0.5);
    this.galePortalStone = this.add.container(portalX, portalY, [portalBase, portalRune, portalLabel])
      .setDepth(portalY + 2);
    this.tweens.add({ targets: portalRune, alpha: 0.35, yoyo: true, repeat: -1, duration: 900, ease: "Sine.easeInOut" });
    this.tweens.add({ targets: portalLabel, y: -66, yoyo: true, repeat: -1, duration: 1100, ease: "Sine.easeInOut" });

    this.mallowCrabPot = this.add.image(1225, 645, "lowharbor-crab-pot")
      .setOrigin(0.5, 0.86).setScale(1.25).setDepth(646);
    this.mallowCompass = this.add.image(1225, 632, "lowharbor-compass")
      .setOrigin(0.5).setScale(1.35).setDepth(633);
    this.updateQuestObjectVisibility();
  }

  private updateQuestObjectVisibility(): void {
    const story = this.launchData.storyChapter;
    this.bellClapper.setVisible(story.hasEvent("recovered-lowharbor-clapper"));
    this.harborCharter.setVisible(story.hasEvent("met-lowharbor-keeper") && !story.hasEvent("read-lowharbor-charter"));
    this.breakwaterClapper.setVisible(story.hasEvent("defeated-breakwater-guardian") && !story.hasEvent("recovered-lowharbor-clapper"));
    this.singingLens.setVisible(story.hasEvent("rang-lowharbor-bell") && !story.hasEvent("restored-windglass-lens"));
    this.beaconLens.setVisible(story.hasEvent("restored-windglass-lens"));
    this.archiveHatch.setVisible(story.hasEvent("restored-windglass-lens"));
    this.archiveRecord.setVisible(story.hasEvent("entered-drowned-archive") && !story.hasEvent("read-drowned-archive"));
    this.stormspireGate.setVisible(story.hasEvent("reconciled-twin-keepers"));
    this.stormspireGate.setTint(story.hasEvent("opened-stormspire") ? 0x9ed4ca : 0xffffff);
    this.dawnChime.setVisible(story.hasEvent("defeated-gale-keeper") || story.hasEvent("rang-dawn-chime"));
    this.galePortalStone.setVisible(
      story.hasEvent("rang-dawn-chime") && !this.galeActive,
    );
    this.mallowCrabPot.setVisible(story.hasEvent("met-mallow-compass") && !story.hasEvent("returned-mallow-compass"));
    this.mallowCompass.setVisible(story.hasEvent("met-mallow-compass") && !story.hasEvent("found-mallow-compass"));
  }

  private drawArchiveAndStormspire(): void {
    // The pack has no standalone drowned-archive or Stormspire sprite. Keep
    // the archive interaction at a real supplied building, and leave the
    // Stormspire encounter space open instead of faking stone architecture.
    this.addCoastalHouse(1124, 770);
  }

  private addCoastalProps(): void {
    const addProp = (frame: string, x: number, y: number, scale = 1): Phaser.GameObjects.Image =>
      this.add.image(x, y, "lowharbor-coast-props", frame).setOrigin(0.5, 0.88).setScale(scale).setDepth(y);
    const palms = [[585, 375], [720, 516], [1250, 446], [1195, 860], [785, 700]] as const;
    palms.forEach(([x, y], index) => {
      const palm = addProp("palm", x, y, index % 2 === 0 ? 0.88 : 0.78);
      this.tweens.add({ targets: palm, angle: 1.1, yoyo: true, duration: 1500 + index * 90, repeat: -1 });
      this.addBlocker(this.blockers, x, y - 8, 12, 16);
    });
    const dryRocks: readonly (readonly [number, number])[] = [[557, 412], [1118, 551], [1211, 745]];
    dryRocks.forEach(([x, y]) => {
      addProp("shore-rock", x, y, 1.1);
      this.addBlocker(this.blockers, x, y - 5, 22, 14);
    });
    // Blue-bottom rocks are authored for the shallows; place them on the sea
    // side of the shoreline, where the beach collision already keeps players out.
    const wetRocks: readonly (readonly [number, number])[] = [[1324, 515], [1342, 758], [1318, 1001]];
    wetRocks.forEach(([x, y]) => addProp("wet-rock", x, y, 1.1));
    // The atlas's wet blue caps are at the south end; flip so they meet the
    // sea, with the dry landing attached to the beach side of the shoreline.
    this.add.image(386, 209, "lowharbor-dock-planks")
      .setOrigin(0.5, 0.88).setDepth(209);
    this.add.image(386, 209, "lowharbor-dock-pilings")
      .setOrigin(0.5, 0.88).setDepth(210).setFlipY(true);
    // The dock's storage sits on the dry landing, clear of both the cottage
    // footprint and the player route along the beach.
    if (this.textures.exists("pack-harbor-barrel")) {
      this.add.image(435, 258, "pack-harbor-barrel").setOrigin(0.5, 1).setDepth(258).setScale(1.15);
      this.addBlocker(this.blockers, 435, 255, 17, 11);
    }
    if (this.textures.exists("pack-harbor-crate")) {
      this.add.image(456, 258, "pack-harbor-crate").setOrigin(0.5, 1).setDepth(258).setScale(1.15);
      this.addBlocker(this.blockers, 456, 255, 17, 11);
    }
    if (this.textures.exists("pack-wooden-bench")) {
      this.add.image(620, 548, "explorer-shadow").setScale(1.35, 0.25).setAlpha(0.3).setDepth(546);
      this.add.image(620, 548, "pack-wooden-bench").setOrigin(0.5, 1).setScale(1.25).setDepth(548);
      this.addBlocker(this.blockers, 620, 542, 34, 9);
    }
    addProp("driftwood", 1220, 724, 1.15);
    const shells: readonly (readonly [number, number])[] = [[1157, 427], [1210, 520], [1250, 662], [1129, 820], [1250, 576], [533, 435], [765, 569]];
    shells.forEach(([x, y], i) =>
      addProp(i % 2 === 0 ? "shell" : "scallop", x, y, 0.78));
  }

  private isWaterAt(x: number, y: number): boolean {
    const northShore = 154 + Math.sin(x / 180) * 22 + Math.sin(x / 73) * 9;
    const eastShore = 1298 + Math.sin(y / 167) * 54 + Math.sin(y / 83) * 20;
    return y < northShore || x > eastShore;
  }

  private surfaceAt(x: number, y: number): FootstepSurface {
    if (x >= 366 && x <= 406 && y >= 104 && y <= 232) return "wood";
    if (this.isWaterAt(x, y)) return "water";
    if ((x >= 1082 && x <= 1252 && y >= 885 && y <= 1090) || (x >= 1120 && x <= 1260 && y >= 698 && y <= 768)) return "stone";
    return "sand";
  }

  private addWaterCollisions(group: Phaser.Physics.Arcade.StaticGroup): void {
    // Consume the shared, presentation-independent sea geometry so the client
    // and the authoritative server block exactly the same water tiles.
    for (const obstacle of lowharborWaterObstacles()) {
      this.addBlocker(group, obstacle.x, obstacle.y, obstacle.width, obstacle.height);
    }
  }

  private createAmbientCrabs(): void {
    const spots = [[748, 186], [1090, 190], [1186, 630], [1210, 1038]] as const;
    spots.forEach(([x, y], index) => {
      if (this.isWaterAt(x, y)) return;
      const sprite = this.add.image(x, y, "lowharbor-collectibles", "crab").setOrigin(0.5, 0.8).setScale(1.1).setDepth(y);
      sprite.setFlipX(index % 2 === 1);
      let waterward: readonly [number, number] | undefined;
      for (let distance = 16; distance <= 160 && waterward === undefined; distance += 16) {
        const candidates: readonly (readonly [number, number])[] = [
          [x + distance, y], [x - distance, y], [x, y - distance], [x, y + distance],
        ];
        waterward = candidates.find(([candidateX, candidateY]) => this.isWaterAt(candidateX, candidateY));
      }
      const retreat = waterward ?? [x, y];
      this.ambientCrabs.push({ sprite, home: new Phaser.Math.Vector2(x, y), target: new Phaser.Math.Vector2(retreat[0]!, retreat[1]!), retreating: false, waitUntil: 0 });
    });
  }

  private updateAmbientCrabs(time: number): void {
    for (const crab of this.ambientCrabs) {
      const distance = Phaser.Math.Distance.Between(crab.sprite.x, crab.sprite.y, this.player.x, this.player.y);
      if (!crab.retreating && time >= crab.waitUntil && distance < 90) {
        crab.retreating = true;
        const target = this.isWaterAt(crab.target.x, crab.target.y) ? crab.target : crab.home;
        this.tweens.add({ targets: crab.sprite, x: target.x, y: target.y, duration: 560, ease: "Sine.easeInOut", onComplete: () => {
          crab.retreating = false;
          crab.waitUntil = this.time.now + 1800;
          this.tweens.add({ targets: crab.sprite, x: crab.home.x, y: crab.home.y, delay: 1200, duration: 850, ease: "Sine.easeInOut" });
        } });
      }
      crab.sprite.setDepth(crab.sprite.y);
    }
  }

  private createBottleCollectibles(): void {
    const items = [
      { x: 1188, y: 472, event: "found-lowharbor-message-bottle" as const, item: "message_bottle" as const, frame: "message-bottle", label: "Message in a Bottle" },
      { x: 1188, y: 826, event: "found-lowharbor-sea-glass" as const, item: "sea_glass" as const, frame: "sea-glass", label: "Sea Glass" },
    ];
    for (const pickup of items) {
      if (this.launchData.storyChapter.hasEvent(pickup.event)) continue;
      const sprite = this.add.image(pickup.x, pickup.y, "lowharbor-collectibles", pickup.frame)
        .setOrigin(0.5, 0.82).setScale(0.9).setDepth(pickup.y);
      this.targets.push({
        position: { x: pickup.x, y: pickup.y }, action: `Collect ${pickup.label}`, priority: 3,
        canInteract: () => !this.launchData.storyChapter.hasEvent(pickup.event),
        interact: () => {
          const result = this.launchData.inventory.add(pickup.item, 1);
          if (!result.ok) {
            this.launchData.hud.showNotice("Your pack is full. The beach find is still here.");
            return;
          }
          sprite.setVisible(false);
          this.record(pickup.event);
          this.launchData.gameAudio.playPickup();
          this.launchData.hud.showNotice(`${pickup.label} added to your pack and journal.`);
        },
      });
    }
    // Unclaimed green bottles are left as ordinary beach litter, not pickups.
    const bottles: readonly (readonly [number, number])[] = [[1103, 440], [1210, 750], [1195, 965]];
    bottles.forEach(([x, y], i) => {
      this.add.image(x, y, "lowharbor-collectibles", i % 2 === 0 ? "message-bottle" : "sea-glass")
        .setOrigin(0.5, 0.82).setScale(0.72).setDepth(y).setAlpha(0.78);
    });
  }

  private addReturnBusTarget(): void {
    this.targets.push({
      position: { x: LOWHARBOR_BUS_STOP.x + 42, y: LOWHARBOR_BUS_STOP.y },
      action: "Board the Public Bus to Mossvale",
      priority: 4,
      canInteract: () => true,
      interact: () => this.leave(),
    });
  }

  private addBlocker(group: Phaser.Physics.Arcade.StaticGroup, x: number, y: number, width: number, height: number): void {
    const rect = this.add.rectangle(x, y, width, height, 0, 0).setVisible(false);
    this.physics.add.existing(rect, true);
    group.add(rect);
  }

  private leave(): void {
    if (this.transitioning) return;
    this.transitioning = true;
    void this.returnByBus();
  }

  private async returnByBus(): Promise<void> {
    let position = { x: MOSSVALE_COASTAL_STOP.x + 78, y: MOSSVALE_COASTAL_STOP.y + 20 };
    if (this.launchData.multiplayer.isConnected) {
      const result = await this.launchData.multiplayer.travelTo("mossvale");
      if (!result.accepted) {
        this.transitioning = false;
        this.launchData.hud.showNotice("The bus can only be boarded from the Lowharbor stop.");
        return;
      }
      const own = this.launchData.multiplayer.getPlayers().find((player) =>
        player.sessionId === this.launchData.multiplayer.sessionId,
      );
      if (own !== undefined) position = { x: own.state.x, y: own.state.y };
    }
    this.finishReturnToMossvale(position);
  }

  private finishReturnToMossvale(position: { readonly x: number; readonly y: number }): void {
    if (this.finishingReturn) return;
    this.finishingReturn = true;
    this.transitioning = true;
    this.launchData.onSave();
    this.cameras.main.fadeOut(220, 30, 48, 53, (_camera: unknown, progress: number) => {
      if (progress < 1) return;
      this.scene.stop();
      this.launchData.onReturn(position);
    });
  }

  private syncNetworkPlayers(players: readonly ConnectedPlayer[], ownSessionId: string): void {
    const own = players.find((player) => player.sessionId === ownSessionId);
    if (own !== undefined) {
      const first = !this.networkReady;
      const justDied = !this.networkDead && own.state.dead;
      this.networkOwn = own.state;
      this.launchData.combatState.applyServerHealth(own.state.hp, own.state.maxHp, own.state.shield, own.state.maxShield);
      this.networkDead = own.state.dead;
      if (justDied) this.launchData.hud.showNotice("You were knocked out. Your pack and progress are safe.");
      if (own.state.region === "lowharbor") {
        this.networkReady = true;
        if (first) this.player.setPosition(own.state.x, own.state.y);
      } else if (this.networkReady && !own.state.dead && !this.finishingReturn) {
        this.finishReturnToMossvale({ x: own.state.x, y: own.state.y });
      }
    }

    const seen = new Set<string>();
    for (const connected of players) {
      if (connected.sessionId === ownSessionId || connected.state.region !== "lowharbor") continue;
      seen.add(connected.sessionId);
      let remote = this.remotePlayers.get(connected.sessionId);
      if (remote === undefined) {
        const appearance = isPlayerAppearanceId(connected.state.appearanceId)
          ? connected.state.appearanceId
          : DEFAULT_APPEARANCE_ID;
        const sprite = new TemporaryExplorer(this, connected.state.x, connected.state.y, appearance);
        if (sprite.body instanceof Phaser.Physics.Arcade.Body) sprite.body.enable = false;
        const label = this.add.text(connected.state.x, connected.state.y - 57, connected.state.name, {
          fontFamily: "Georgia, serif", fontSize: "10px", color: "#f4e5c5",
          stroke: "#172720", strokeThickness: 3,
        }).setOrigin(0.5, 1).setDepth(connected.state.y + 60);
        remote = { sprite, label, snapshot: connected.state };
        this.remotePlayers.set(connected.sessionId, remote);
      } else {
        remote.snapshot = connected.state;
        remote.label.setText(connected.state.name);
      }
      remote.sprite.setCape(capeIdFromId(connected.state.equippedCapeId));
    }
    for (const [sessionId, remote] of this.remotePlayers) {
      if (seen.has(sessionId)) continue;
      remote.sprite.destroy();
      remote.label.destroy();
      this.remotePlayers.delete(sessionId);
    }
  }

  private showPvpImpact(event: PvpImpactEvent): void {
    if (!this.networkReady) return;
    const remote = this.remotePlayers.get(event.targetId);
    const isLocalTarget = event.targetId === this.launchData.multiplayer.sessionId;
    const targetSprite = isLocalTarget ? this.player : remote?.sprite;
    if (targetSprite !== undefined) {
      targetSprite.setTint(0xffa38b);
      this.time.delayedCall(150, () => {
        if (targetSprite.active) targetSprite.clearTint();
      });
    }
    const color = Object.prototype.hasOwnProperty.call(WEAPON_DEFINITIONS, event.weaponId)
      ? WEAPON_DEFINITIONS[event.weaponId as WeaponId].swingColor
      : 0xf4d38c;
    const burst = this.add.graphics().setDepth(event.targetY + 80);
    burst.lineStyle(event.ability ? 3 : 2, color, 0.95);
    burst.strokeCircle(event.targetX, event.targetY - 17, event.ability ? 23 : 12);
    burst.fillStyle(color, 0.45);
    burst.fillCircle(event.targetX, event.targetY - 17, event.ability ? 7 : 4);
    this.tweens.add({ targets: burst, alpha: 0, scale: event.ability ? 1.7 : 1.35, duration: 220, onComplete: () => burst.destroy() });
    const shieldAbsorbed = event.shieldAbsorbed ?? 0;
    const hpDamage = event.hpDamage ?? event.damage;
    if (shieldAbsorbed > 0) {
      const shieldText = this.add.text(event.targetX, event.targetY - 54, `-${shieldAbsorbed}`, {
        fontFamily: "Georgia, serif", fontSize: "12px", color: "#7fd4ff", stroke: "#1d2b35", strokeThickness: 3,
      }).setOrigin(0.5).setDepth(event.targetY + 100);
      this.tweens.add({ targets: shieldText, y: shieldText.y - 20, alpha: 0, duration: 650, onComplete: () => shieldText.destroy() });
    }
    if (hpDamage > 0) {
      const text = this.add.text(event.targetX, event.targetY - 42, `-${hpDamage}`, {
        fontFamily: "Georgia, serif", fontSize: event.ability ? "15px" : "12px",
        color: event.ability ? "#ffae82" : "#fff0c5", stroke: "#35211d", strokeThickness: 3,
      }).setOrigin(0.5).setDepth(event.targetY + 100);
      this.tweens.add({ targets: text, y: text.y - 20, alpha: 0, duration: 650, onComplete: () => text.destroy() });
    }
    if (event.killed && remote !== undefined) remote.sprite.setAlpha(0.25);
  }

  // --- Replayable Gale Keeper finale presentation ----------------------------

  private applyGaleSync(message: GaleSyncResultMessage): void {
    if (!message.active || message.state === undefined) return;
    const state = message.state;
    this.galeEncounterId = state.encounterId;
    if (state.phase === "cinematic" && !this.galeActive) {
      this.beginGaleCinematic({ encounterId: state.encounterId, serverTime: state.serverTime });
      return;
    }
    this.galeActive = true;
    this.galePhase = state.phase;
    if (state.phase === "battle" && this.storm === null) this.startGaleStorm();
  }

  private applyGaleState(state: GaleEncounterStateMessage): void {
    this.galeEncounterId = state.encounterId;
    this.galePhase = state.phase;
  }

  private beginGaleCinematic(message: GaleCinematicBeginMessage): void {
    if (this.galeActive && this.galePhase === "battle") return;
    this.galeActive = true;
    this.galePhase = "cinematic";
    this.galeEncounterId = message.encounterId;
    this.galeReady = false;
    this.cinematicVoiceDone = false;
    this.cinematicTextDone = false;
    this.cinematicShownChars = 0;
    this.cinematicEmphasisStage = 0;
    // The player is input-locked for the whole cinematic; keep them safe from
    // any stray enemy so the lock can never turn into a death.
    this.launchData.combatState.grantInvulnerability(this.time.now + 600_000);
    // Preload every cue the finale needs before the introduction starts, then
    // begin the opening presentation track.
    this.launchData.soundtrack.preloadZone("gale-buildup");
    this.launchData.soundtrack.preloadZone("gale-battle");
    this.launchData.gameAudio.preloadVoice("boss");
    this.launchData.soundtrack.setCombatEncounter(true, "gale-buildup");
    const full = "You awaken me? After eons of slumber, your insignificant presence dares to disturb my peace. Do you comprehend the magnitude of your insolence? I have seen civilizations rise and fall, stars ignite and fade. Your fleeting existence is but a whisper in the winds of time. Tremble, mortal, for the ancient darkness stirs once more.";
    this.showGaleCinematicOverlay(full);
    this.launchData.gameAudio.stopCharacterVoice();
    this.launchData.gameAudio.playCharacterVoice(
      "boss",
      () => this.onGaleVoiceEnded(),
      (currentTime, duration) => {
        if (duration <= 0 || this.cinematic === null) return;
        const target = Math.min(full.length, Math.floor(full.length * (currentTime / duration)));
        this.revealGaleText(target);
      },
    );
    // Failsafe: if the recording never loads or reports progress, reveal the
    // text and offer Continue. This NEVER starts the battle on a timer.
    this.time.delayedCall(15_000, () => {
      if (!this.galeActive || this.galePhase !== "cinematic" || this.galeReady) return;
      this.cinematicVoiceDone = true;
      if (this.cinematic !== null) this.revealGaleText(this.cinematic.full.length);
      this.updateGaleContinuePrompt();
    });
  }

  private showGaleCinematicOverlay(full: string): void {
    this.destroyGaleCinematic();
    const camera = this.cameras.main;
    const cx = camera.width / 2;
    const panelW = Math.min(520, camera.width - 60);
    const panelH = 176;
    const panelY = camera.height - panelH / 2 - 20;
    const panelTop = panelY - panelH / 2;
    // A light dim keeps the Lowharbor world visible around the dialogue.
    const shade = this.add.rectangle(0, 0, camera.width, camera.height, 0x0c1f17, 0.26)
      .setOrigin(0).setScrollFactor(0).setDepth(9500);

    const tweens: Phaser.Tweens.Tween[] = [];
    const portraitChildren: Phaser.GameObjects.GameObject[] = [];
    let portrait: Phaser.GameObjects.Image | null = null;
    this.cinematicPortraitBase = null;
    const portraitBottom = panelTop + 10;
    if (this.textures.exists("gale-keeper-portrait")) {
      // The painted portrait is downscaled, so use linear filtering for this
      // texture to avoid the aliasing a global nearest-neighbour filter adds.
      this.textures.get("gale-keeper-portrait").setFilter(Phaser.Textures.FilterMode.LINEAR);
      const src = this.textures.get("gale-keeper-portrait").getSourceImage();
      const srcH = src instanceof HTMLImageElement || src instanceof HTMLCanvasElement ? src.height : 533;
      const targetH = Math.min(camera.height * 0.42, 236);
      const scale = targetH / srcH;
      // Soft silhouette behind the portrait separates it from the environment
      // without altering the creature's own colors.
      const shadow = this.add.image(3, 4, "gale-keeper-portrait")
        .setOrigin(0.5, 1).setScale(scale * 1.03).setTint(0x000000).setAlpha(0.3);
      portrait = this.add.image(0, 0, "gale-keeper-portrait")
        .setOrigin(0.5, 1).setScale(scale);
      // Wrapper carries the idle breathing so it never fights the emphasis pulse.
      const group = this.add.container(cx, portraitBottom, [shadow, portrait]);
      portraitChildren.push(group);
      tweens.push(this.tweens.add({
        targets: group, scaleY: 1.015, scaleX: 1.006,
        y: portraitBottom - 3, duration: 1700, yoyo: true, repeat: -1, ease: "Sine.easeInOut",
      }));
      tweens.push(this.tweens.add({
        targets: shadow, alpha: 0.24, duration: 1700, yoyo: true, repeat: -1, ease: "Sine.easeInOut",
      }));
      this.cinematicPortraitBase = { scale, shadow };
    }

    // Compact floating vintage panel: dark forest-green, cream text, thin border.
    const panel = this.add.rectangle(cx, panelY, panelW, panelH, 0x16261d, 0.95)
      .setStrokeStyle(2, 0x8a6b3f, 0.95).setScrollFactor(0).setDepth(9503);
    const heading = this.add.text(cx - panelW / 2 + 18, panelY - panelH / 2 + 12, "THE GALE KEEPER", {
      fontFamily: "Georgia, serif", fontSize: "12px", color: "#e9d8a6", fontStyle: "bold",
    }).setScrollFactor(0).setDepth(9504);
    const text = this.add.text(cx, panelY - 6, "", {
      fontFamily: "Georgia, serif", fontSize: "14px", color: "#efe6c8",
      align: "center", wordWrap: { width: panelW - 44 }, lineSpacing: 5,
    }).setOrigin(0.5).setScrollFactor(0).setDepth(9504);
    const prompt = this.add.text(cx, panelY + panelH / 2 - 16, "", {
      fontFamily: "Georgia, serif", fontSize: "12px", color: "#d8c48a",
    }).setOrigin(0.5).setScrollFactor(0).setDepth(9504);
    const children: Phaser.GameObjects.GameObject[] = [shade, ...portraitChildren, panel, heading, text, prompt];
    this.cinematic = {
      container: this.add.container(0, 0, children).setDepth(9500),
      text,
      prompt,
      portrait,
      tweens,
      full,
    };
  }

  private updateGaleContinuePrompt(): void {
    if (this.cinematic === null) return;
    const ready = this.cinematicVoiceDone && this.cinematicTextDone;
    if (!ready) {
      this.cinematic.prompt.setText("");
      return;
    }
    const multiplayer = this.launchData.multiplayer.isConnected;
    this.cinematic.prompt.setText(multiplayer ? "Space / Enter — ready" : "Space / Enter — continue");
  }

  private revealGaleText(count: number): void {
    if (this.cinematic === null) return;
    if (count <= this.cinematicShownChars) return;
    this.cinematicShownChars = Math.min(this.cinematic.full.length, count);
    this.cinematic.text.setText(this.cinematic.full.slice(0, this.cinematicShownChars));
    this.pulseGalePortrait();
    if (this.cinematicShownChars >= this.cinematic.full.length) {
      this.cinematicTextDone = true;
      this.updateGaleContinuePrompt();
    }
  }

  private pulseGalePortrait(): void {
    const base = this.cinematicPortraitBase;
    const portrait = this.cinematic?.portrait ?? null;
    if (base === null || portrait === null) return;
    const progress = this.cinematicShownChars / Math.max(1, this.cinematic!.full.length);
    // Two restrained emphasis beats as the Keeper's voice rises.
    const stage = progress >= 0.66 ? 2 : progress >= 0.33 ? 1 : 0;
    if (stage <= this.cinematicEmphasisStage) return;
    this.cinematicEmphasisStage = stage;
    const pulse = this.tweens.add({
      targets: portrait,
      scaleX: base.scale * (stage === 2 ? 1.05 : 1.03),
      scaleY: base.scale * (stage === 2 ? 1.05 : 1.03),
      duration: stage === 2 ? 260 : 200,
      yoyo: true,
      ease: "Sine.easeOut",
    });
    this.cinematic?.tweens.push(pulse);
  }

  private onGaleVoiceEnded(): void {
    this.cinematicVoiceDone = true;
    // Reveal the remainder, but never auto-close: Continue appears only once
    // BOTH the voice and the full text are complete, and the player confirms.
    if (this.cinematic !== null) this.revealGaleText(this.cinematic.full.length);
    this.updateGaleContinuePrompt();
  }

  private finishGaleCinematic(reason: "finished" | "skipped" | "audio_failed"): void {
    if (!this.galeActive || this.galePhase !== "cinematic" || this.galeReady) return;
    // Require the full introduction to be revealed before advancing.
    if (!this.cinematicVoiceDone || !this.cinematicTextDone) return;
    this.galeReady = true;
    this.launchData.gameAudio.stopCharacterVoice();
    this.destroyGaleCinematic();
    if (this.launchData.multiplayer.isConnected) {
      this.launchData.multiplayer.sendGaleCinematicReady(this.galeEncounterId, reason);
      this.launchData.hud.showNotice("Ready — waiting for the others.");
    } else {
      this.beginSoloGaleBattle();
    }
  }

  private handleGaleCinematicInput(): boolean {
    if (!this.galeActive || this.galePhase !== "cinematic" || this.galeReady) return false;
    // Consume input but do not advance until the voice and text are both done.
    if (!this.cinematicVoiceDone || !this.cinematicTextDone) return true;
    this.finishGaleCinematic("finished");
    return true;
  }

  private beginSoloGaleBattle(): void {
    if (this.galePhase === "battle") return;
    this.galeActive = true;
    this.galePhase = "battle";
    this.launchData.gameAudio.stopCharacterVoice();
    this.launchData.combatState.clearInvulnerability();
    this.launchData.soundtrack.setCombatEncounter(true, "gale-battle");
    this.startGaleStorm();
    this.spawnSoloGaleEncounter();
    this.launchData.hud.showNotice("The Gale Keeper attacks!");
  }

  private spawnSoloGaleEncounter(): void {
    for (const spawn of GALE_ENCOUNTER_SPAWNS) {
      if (this.enemies.some((enemy) => enemy.spawn.id === spawn.id)) continue;
      const isBoss = spawn.id === "gale-keeper-replay";
      const enemy = new EnemyEntity(
        this,
        spawn,
        !isBoss,
        (cue, style) => this.launchData.gameAudio.playEnemyCue(cue, style),
        isBoss ? "The Gale Keeper" : undefined,
        isBoss ? 1.55 : 1,
        isBoss ? 0.9 : undefined,
      );
      this.physics.add.collider(enemy, this.blockers);
      this.enemies.push(enemy);
    }
  }

  private beginGaleBattle(message: GaleBattleBeginMessage): void {
    if (this.galePhase === "battle") return;
    this.galeEncounterId = message.encounterId;
    this.galeActive = true;
    this.galePhase = "battle";
    this.launchData.gameAudio.stopCharacterVoice();
    this.launchData.combatState.clearInvulnerability();
    this.destroyGaleCinematic();
    this.launchData.soundtrack.setCombatEncounter(true, "gale-battle");
    this.startGaleStorm();
    this.launchData.hud.showNotice("The Gale Keeper attacks!");
  }

  private showGaleVictory(_message: GaleVictoryMessage): void {
    this.galePhase = "victory";
    this.stopGaleStorm();
    // The encounter is won: never let a stray support hit during the victory
    // window kill the player and trigger a respawn loop.
    this.launchData.combatState.grantInvulnerability(this.time.now + 8_000);
    this.launchData.combatState.heal(this.launchData.combatState.maxHp);
    this.launchData.soundtrack.setCombatEncounter(false);
    this.launchData.gameAudio.playAreaVictory();
    const camera = this.cameras.main;
    const banner = this.add.text(camera.width / 2, 120, "PEACE RETURNS TO LOWHARBOR", {
      fontFamily: "Georgia, serif", fontSize: "22px", color: "#ffe9a8",
      stroke: "#273b42", strokeThickness: 5,
    }).setOrigin(0.5).setScrollFactor(0).setDepth(9600);
    this.tweens.add({ targets: banner, alpha: 0, delay: 3200, duration: 900, onComplete: () => banner.destroy() });
    this.launchData.hud.showNotice("The gale falls silent. Lowharbor is at peace once more.");
  }

  private endGaleEncounter(_message: GaleEncounterAbortedMessage): void {
    this.galeActive = false;
    this.galePhase = "idle";
    this.galeReady = false;
    this.destroyGaleCinematic();
    this.launchData.gameAudio.stopCharacterVoice();
    this.stopGaleStorm();
    this.launchData.soundtrack.setCombatEncounter(false);
    this.launchData.gameAudio.setRainIntensity(0);
    this.cameras.main.resetFX();
  }

  private startGaleStorm(): void {
    if (this.storm !== null) return;
    this.storm = new WeatherOverlay(this);
    this.stormElapsed = 0;
    this.nextThunderAt = 8_000 + Math.random() * 4_000;
    this.launchData.gameAudio.setRainIntensity(0.6);
  }

  private stopGaleStorm(): void {
    this.storm?.destroy();
    this.storm = null;
    this.launchData.gameAudio.setRainIntensity(0);
  }

  private updateGaleStorm(deltaMs: number): void {
    if (this.storm === null) return;
    this.stormElapsed += deltaMs;
    const snapshot: EnvironmentSnapshot = {
      timeMinutes: 0,
      phase: "Evening",
      formattedTime: "",
      weather: "rain",
      rainIntensity: 0.85,
      tintColor: 0x4a0a10,
      tintAlpha: 0.34,
      lightLevel: 0.6,
    };
    this.storm.update(deltaMs, snapshot);
    if (this.stormElapsed >= this.nextThunderAt) {
      this.stormElapsed = 0;
      this.nextThunderAt = 9_000 + Math.random() * 4_000;
      this.cameras.main.flash(140, 150, 70, 70);
      this.cameras.main.shake(180, 0.006);
      this.launchData.gameAudio.playGaleThunder();
    }
  }

  private destroyGaleCinematic(): void {
    if (this.cinematic === null) return;
    for (const tween of this.cinematic.tweens) tween.remove();
    this.cinematic.tweens.length = 0;
    this.cinematic.container.destroy(true);
    this.cinematic = null;
    this.cinematicPortraitBase = null;
  }

  private shutdown(): void {
    this.launchData.hud.setCustomizeCharacterHandler(null);
    this.unsubscribeNetworkPlayers?.();
    this.unsubscribePvpImpacts?.();
    this.enemyUnsubscribers.forEach((unsubscribe) => unsubscribe());
    this.enemyUnsubscribers.length = 0;
    if (this.remoteEnemiesInitialized) {
      for (const enemy of this.enemies) {
        if (this.remoteEnemyRegions.has(enemy.spawn.id)) enemy.dispose();
      }
      this.remoteEnemyRegions.clear();
    }
    this.remotePlayers.forEach((remote) => { remote.sprite.destroy(); remote.label.destroy(); });
    this.remotePlayers.clear();
    this.galeUnsubscribers.forEach((unsubscribe) => unsubscribe());
    this.galeUnsubscribers.length = 0;
    this.destroyGaleCinematic();
    this.launchData.gameAudio.stopCharacterVoice();
    this.stopGaleStorm();
    this.galeActive = false;
    this.galePhase = "idle";
    this.launchData?.gameAudio.setRainIntensity(0);
    this.launchData?.gameAudio.leaveLowharbor();
    this.launchData?.soundtrack.setCombatEncounter(false);
    this.interactions?.destroy();
    this.combat?.destroy();
    this.enemies.forEach((enemy) => enemy.destroy());
    this.launchData?.hud.setInteractionPrompt(null);
  }
}
