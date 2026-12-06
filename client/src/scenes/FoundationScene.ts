import Phaser from "phaser";

import { GameAudioController } from "../audio/GameAudioController";
import {
  createMossvaleTracks,
  SoundtrackController,
  type MusicZone,
} from "../audio/SoundtrackController";
import { AmbientNpc, MOSSVALE_AMBIENT_NPCS } from "../entities/AmbientNpc";
import { CharacterNameplate } from "../entities/CharacterNameplate";
import { BridgeKeeper } from "../entities/BridgeKeeper";
import { EnemyEntity } from "../entities/EnemyEntity";
import { StoryNpc } from "../entities/StoryNpc";
import { TemporaryExplorer } from "../entities/TemporaryExplorer";
import { capeIdFromId, type CapeId } from "../systems/CosmeticDefinitions";
import {
  CHARACTER_PROFILE_STORAGE_KEY,
  DEFAULT_APPEARANCE_ID,
  loadCharacterProfile,
  saveCharacterProfile,
  isPlayerAppearanceId,
  type CharacterProfile,
  type PlayerAppearanceId,
} from "../systems/CharacterProfile";
import { openInGameCustomization } from "../systems/InGameCustomization";
import { CombatController, HEAL_INTENT_COOLDOWN_MS } from "../systems/CombatController";
import { CharacterChatter, type ChatterSpeaker } from "../systems/CharacterChatter";
import { PlayerCombatState } from "../systems/CombatMath";
import { CurrencyWallet } from "../systems/EconomySystem";
import { GatheringSystem } from "../systems/GatheringSystem";
import { FootstepEffects } from "../systems/FootstepEffects";
import { Inventory } from "../systems/Inventory";
import { getItemDefinition } from "../systems/ItemDefinitions";
import { InteractionSystem } from "../systems/InteractionSystem";
import { MossvaleMoments } from "../systems/MossvaleMoments";
import {
  clearSaveGame,
  loadSaveGame,
  saveGame,
  type FurnitureId,
  type PlacedFurnitureItem,
  type RegionId,
} from "../systems/SaveSystem";
import { StoryChapter, type ChapterEvent } from "../systems/StoryChapter";
import {
  getAmbientNpcDialogue,
  getNouraDialogue,
  getPellaDialogue,
  getTaviDialogue,
} from "../systems/StoryDialogue";
import { WorldEnvironmentSystem } from "../systems/WorldEnvironmentSystem";
import { GameHud } from "../ui/GameHud";
import { MerebridgeWardScene } from "./MerebridgeWardScene";
import { LowharborScene, MOSSVALE_COASTAL_STOP } from "./LowharborScene";
import { registerItemIcons } from "../ui/ItemIconRegistry";
import { PlayerMovement } from "../systems/PlayerMovement";
import { MAX_PLACED_STORAGE_CHESTS, STORAGE_CHEST_CAPACITY, type StoredChestData } from "../systems/StorageChest";
import { WeatherOverlay } from "../world/WeatherOverlay";
import {
  createMossvaleWorld,
  getMossvaleSurfaceAt,
} from "../world/MossvaleWorld";
import {
  createPackAnimations,
  queuePackAssets,
} from "../world/packAssets";
import {
  getExplorerPreviewCanvas,
  queueExplorerSpriteSheets,
} from "../world/explorerSprites";
import { createPixelTexture } from "../world/pixelArt";
import { ReactiveGrass } from "../systems/ReactiveGrass";
import { HouseInteriorScene } from "./HouseInteriorScene";
import { WhisperingHollowScene } from "./WhisperingHollowScene";
import { CopperLadleCookOff, copperLadleStations } from "./CopperLadleCookOff";
import { MultiplayerSession, type ConnectedPlayer } from "../systems/MultiplayerSession";
import type {
  EnemyAttackMessage,
  EnemyHitMessage,
  EnemySnapshotMessage,
} from "../../../shared/src/enemies.js";
import { getRegionObstacles, isSegmentBlocked, PLAYER_BODY } from "../../../shared/src/worldCollision.js";
import { MultiplayerPanel } from "../ui/MultiplayerPanel";

const MOSSVALE_TRACKS = createMossvaleTracks(import.meta.env.BASE_URL);

interface RuntimeStorageChest extends StoredChestData {
  readonly inventory: Inventory;
  readonly sprite: Phaser.GameObjects.Image;
  readonly blocker: Phaser.GameObjects.Rectangle;
  readonly interaction: import("../systems/InteractionSystem").InteractionTarget;
}

interface ChestPlacementPreview {
  readonly slotIndex: number;
  readonly sprite: Phaser.GameObjects.Image;
  readonly marker: Phaser.GameObjects.Rectangle;
  x: number;
  y: number;
  valid: boolean;
}

export class FoundationScene extends Phaser.Scene {
  private static locationIntroductionShown = false;

  private movement!: PlayerMovement;
  private reactiveGrass!: ReactiveGrass;
  private interactions!: InteractionSystem;
  private gathering!: GatheringSystem;
  private inventory!: Inventory;
  private wallet!: CurrencyWallet;
  private combatState!: PlayerCombatState;
  private combat!: CombatController;
  private lastHealIntentAt = -Infinity;
  private environment!: WorldEnvironmentSystem;
  private weatherOverlay!: WeatherOverlay;
  private enemies: EnemyEntity[] = [];
  private ambientNpcs: AmbientNpc[] = [];
  private chatter!: CharacterChatter;
  private footstepEffects!: FootstepEffects;
  private combatUnsubscribe: (() => void) | null = null;
  private envUnsubscribe: (() => void) | null = null;
  private inventoryUnsubscribe: (() => void) | null = null;
  private walletUnsubscribe: (() => void) | null = null;
  private autosaveTimer: Phaser.Time.TimerEvent | null = null;
  private waystoneInspected = false;
  private seamWedged = false;
  private transitioningRegion = false;
  private currentRegion: RegionId = "mossvale";
  private readonly openedCaches = new Set<string>();
  private houseFurniture: PlacedFurnitureItem[] = [];
  private houseStorageChests: StoredChestData[] = [];
  private unlockedFurniture: FurnitureId[] = [
    "oak_table",
    "potted_fern",
    "bookshelf",
    "woven_rug",
  ];
  private moments!: MossvaleMoments;
  private soundtrack!: SoundtrackController;
  private hud!: GameHud;
  private player!: TemporaryExplorer;
  private equippedCapeId: CapeId | null = null;
  private ownedCapeIds: CapeId[] = [];
  private ownedAppearanceIds: PlayerAppearanceId[] = [DEFAULT_APPEARANCE_ID];
  private equippedToolId: "explorer_pick" | null = null;
  private copperLadle!: CopperLadleCookOff;
  private multiplayer!: MultiplayerSession;
  private multiplayerPanel!: MultiplayerPanel;
  private readonly remotePlayers = new Map<string, {
    readonly sprite: TemporaryExplorer;
    readonly label: Phaser.GameObjects.Text;
    snapshot: ConnectedPlayer["state"];
    stepTimerMs: number;
  }>();
  private readonly storageChests: RuntimeStorageChest[] = [];
  private portableStorageChests: StoredChestData[] = [];
  private chestPlacementPreview: ChestPlacementPreview | null = null;
  private networkSpawnSession: string | null = null;
  private networkPlayerDead = false;
  private playerNameplate!: CharacterNameplate;
  private lowharborVisitor!: StoryNpc;
  private readonly lowharborEntrance = { x: MOSSVALE_COASTAL_STOP.x + 68, y: MOSSVALE_COASTAL_STOP.y + 6 };
  private bridgeKeeper!: BridgeKeeper;
  private noura!: StoryNpc;
  private pella!: StoryNpc;
  private world!: ReturnType<typeof createMossvaleWorld>;
  private storyChapter!: StoryChapter;
  private profile: CharacterProfile | null = null;
  private storyUnsubscribe: (() => void) | null = null;
  private readonly copperUnsubscribers: (() => void)[] = [];
  private readonly enemyUnsubscribers: (() => void)[] = [];
  private readonly remoteEnemyRegions = new Map<string, string>();
  private remoteEnemiesInitialized = false;
  private returningRoadRevealed = false;
  private environmentMotion!: ReturnType<typeof createMossvaleWorld>["motion"];
  private readonly gameAudio = new GameAudioController();
  private introBackdrop: Phaser.GameObjects.Graphics | null = null;
  private introPanel: Phaser.GameObjects.Container | null = null;
  private introTimer: Phaser.Time.TimerEvent | null = null;
  private introductionActive = false;
  private introFanfarePlayed = false;

  constructor() {
    super("mossvale");
  }

  preload(): void {
    const assetsRoot = `${import.meta.env.BASE_URL}assets/third-party/pixel-crawler/`;
    queueExplorerSpriteSheets(this);
    queuePackAssets(this);
    this.load.image("storage-chest-closed", `${import.meta.env.BASE_URL}assets/items/storage-chest/chest-closed.png`);
    this.load.image("storage-chest-open", `${import.meta.env.BASE_URL}assets/items/storage-chest/chest-open.png`);
    this.load.image("lowharbor-public-bus", `${import.meta.env.BASE_URL}assets/regions/lowharbor/public-bus.png`);
    this.load.spritesheet(
      "noura-idle-sheet",
      `${assetsRoot}characters/peasant-a-idle.png`,
      { frameWidth: 64, frameHeight: 64 },
    );
    this.load.spritesheet(
      "pella-idle-sheet",
      `${assetsRoot}characters/tavern-a-idle-side.png`,
      { frameWidth: 64, frameHeight: 64 },
    );
  }

  create(): void {
    const saved = loadSaveGame(window.localStorage);
    this.houseStorageChests = [];
    this.wallet = new CurrencyWallet(saved?.coins ?? 0, saved?.claimedRewardIds ?? []);
    this.profile = saved?.profile ?? loadCharacterProfile(window.sessionStorage);
    this.storyChapter = new StoryChapter();
    if (saved !== null) {
      this.equippedCapeId = saved.equippedCapeId ?? null;
      this.ownedCapeIds = [...(saved.ownedCapeIds ?? [])];
      this.ownedAppearanceIds = [...new Set([DEFAULT_APPEARANCE_ID, ...(saved.ownedAppearanceIds ?? []), saved.profile.appearanceId])];
      this.storyChapter.restoreEvents(saved.storyEvents);
      this.waystoneInspected = saved.waystoneInspected;
      saved.openedCaches.forEach((id) => this.openedCaches.add(id));
      this.houseFurniture = [...saved.houseFurniture];
      this.houseStorageChests = (saved.storageChests ?? []).filter((chest) => chest.location === "house");
      this.portableStorageChests = (saved.storageChests ?? []).filter((chest) => chest.location === "carried");
      this.unlockedFurniture = [...saved.unlockedFurniture];
      this.currentRegion = saved.currentRegion;
    }

    createPackAnimations(this);
    this.world = createMossvaleWorld(this);
    registerItemIcons(this);
    const world = this.world;
    if (this.storyChapter.hasEvent("found-creek-waymark")) {
      world.creekWaymark.setVisible(false);
    }
    if (this.storyChapter.hasEvent("found-grove-waymark")) {
      world.groveWaymark.setVisible(false);
    }
    if (
      this.storyChapter.hasEvent("found-creek-waymark") &&
      this.storyChapter.hasEvent("found-grove-waymark")
    ) {
      this.returningRoadRevealed = true;
      world.revealReturningRoad();
    }
    world.supplyCaches.forEach((cache) => {
      if (this.openedCaches.has(cache.id)) {
        cache.visual.setAlpha(0.45);
      }
    });

    this.inventory = new Inventory();
    if (
      saved !== null &&
      (saved.inventorySlots?.some((slot) => slot !== null) ??
        saved.inventoryStacks.length > 0)
    ) {
      this.inventory.restore(saved.inventorySlots ?? saved.inventoryStacks);
    } else {
      this.inventory.add("ashwood_staff", 1);
    }
    this.equippedToolId = saved?.equippedToolId === "explorer_pick" &&
      this.inventory.getSnapshot().slots.some((slot) => slot?.itemId === "explorer_pick")
      ? "explorer_pick"
      : null;

    this.combatState = new PlayerCombatState(saved?.maxHp ?? 100);
    if (saved !== null) {
      this.combatState.equipWeapon(saved.equippedWeaponId);
      this.combatState.restoreWeaponMastery(saved.weaponMastery);
      const missingHp = this.combatState.maxHp - saved.hp;
      if (missingHp > 0) {
        this.combatState.takeDamage(missingHp, -10_000, 0);
      }
    }

    this.environment = new WorldEnvironmentSystem(saved?.timeMinutes ?? 510);
    this.weatherOverlay = new WeatherOverlay(this);
    this.environmentMotion = world.motion;
    const resumingOuterRegion = this.currentRegion === "whispering_hollow" || this.currentRegion === "echoing_depths";
    const spawnPos = resumingOuterRegion ? { x: 2490, y: 380 } : saved?.playerPosition ?? { x: 600, y: 510 };
    this.player = new TemporaryExplorer(
      this,
      spawnPos.x,
      spawnPos.y,
      this.profile?.appearanceId ?? DEFAULT_APPEARANCE_ID,
    );
    this.player.setEquipment(saved?.equippedWeaponId ?? "ashwood_staff", this.equippedCapeId);
    this.copperLadle = new CopperLadleCookOff(
      this,
      this.player,
      (combo) => this.gameAudio.playCookCombo(combo),
      (mistakes) => this.gameAudio.playCookMistake(mistakes),
      (excellent) => this.gameAudio.playCookServe(excellent),
      (message) => this.hud.showNotice(message),
      (handler) => this.hud.setCookingExitHandler(handler),
      () => this.multiplayer?.releaseCopperStation(),
    );
    this.player.setVisible(this.profile !== null);
    this.playerNameplate = new CharacterNameplate(
      this,
      this.player,
      this.profile?.name ?? "Traveler",
    );
    this.playerNameplate.setVisible(this.profile !== null);
    this.add.image(
      MOSSVALE_COASTAL_STOP.x,
      MOSSVALE_COASTAL_STOP.y - 1,
      "explorer-shadow",
    ).setOrigin(0.5).setScale(6.2, 0.66).setDepth(MOSSVALE_COASTAL_STOP.y - 1).setAlpha(0.5);
    this.add.image(
      MOSSVALE_COASTAL_STOP.x,
      MOSSVALE_COASTAL_STOP.y,
      "lowharbor-public-bus",
    ).setOrigin(0.5, 76 / 106).setScale(1.4).setDepth(MOSSVALE_COASTAL_STOP.y);
    const busBlocker = this.add.rectangle(
      MOSSVALE_COASTAL_STOP.x,
      MOSSVALE_COASTAL_STOP.y - 12,
      76,
      28,
      0,
      0,
    ).setVisible(false);
    this.physics.add.existing(busBlocker, true);
    world.blockers.add(busBlocker);
    this.lowharborVisitor = new StoryNpc(this, {
      x: this.lowharborEntrance.x,
      y: this.lowharborEntrance.y,
      name: "Mara",
      textureKey: "pella-idle-sheet",
      animationKey: "lowharbor-mossvale-mara-idle",
      frameCount: 4,
    });
    this.lowharborVisitor.setPresentationVisible(this.profile !== null);
    this.physics.add.collider(this.player, this.lowharborVisitor);
    this.footstepEffects = new FootstepEffects(this);
    this.bridgeKeeper = new BridgeKeeper(
      this,
      world.bridgeKeeperPos.x,
      world.bridgeKeeperPos.y,
    );
    this.noura = new StoryNpc(this, {
      x: 580,
      y: 585,
      name: "Noura",
      textureKey: "noura-idle-sheet",
      animationKey: "noura-idle",
      frameCount: 4,
    });
    this.pella = new StoryNpc(this, {
      x: 955,
      y: 1368,
      name: "Pella",
      textureKey: "pella-idle-sheet",
      animationKey: "pella-idle",
      frameCount: 4,
      walkTextureKey: "tavern-a-walk",
      walkAnimationKey: "pella-walk",
      walkFrameCount: 6,
      walkFrameRate: 8,
      nightPosition: { x: 1020, y: 1358 },
    });
    this.moments = new MossvaleMoments(this, this.player, this.gameAudio, {
      curiosityStone: world.curiosityStone,
      gardenVisual: world.gardenVisual,
      signVisual: world.signVisual,
      bridgeVisual: world.bridgeVisual,
      onHarvestGarden: () => {
        this.inventory.add("wildflower", 1);
        this.inventory.add("glowmoss", 1);
        this.hud.showNotice("+1 Wildflower, +1 Glowmoss from the garden.");
      },
    });

    this.physics.world.setBounds(0, 0, world.width, world.height);
    this.physics.add.collider(this.player, world.blockers);
    this.physics.add.collider(this.player, this.bridgeKeeper);
    this.physics.add.collider(this.player, this.noura);
    this.physics.add.collider(this.player, this.pella);

    this.ambientNpcs = MOSSVALE_AMBIENT_NPCS.map((cfg) => {
      const npc = new AmbientNpc(this, cfg);
      this.physics.add.collider(npc, world.blockers);
      this.physics.add.collider(this.player, npc);
      return npc;
    });

    const camera = this.cameras.main;
    camera.setBounds(0, 0, world.width, world.height);
    camera.setZoom(1.04);
    camera.startFollow(this.player, true, 0.12, 0.12);
    camera.setRoundPixels(true);

    this.movement = new PlayerMovement(this, this.player);
    this.reactiveGrass = new ReactiveGrass(this, 0);
    this.reactiveGrass.registerPersistentTufts(this.world.vegetation);
    this.soundtrack = new SoundtrackController(MOSSVALE_TRACKS);

    const host = this.game.canvas.parentElement;
    if (host === null) {
      throw new Error("The Mossvale scene requires a game container element.");
    }

    this.hud = new GameHud(
      host,
      this.game.canvas,
      this.scale.gameSize.width,
      this.scale.gameSize.height,
      this.soundtrack,
      this.gameAudio,
      this.inventory,
    );
    this.multiplayer = new MultiplayerSession(
      (players, ownSessionId) => this.updateMultiplayerPlayers(players, ownSessionId),
      (message) => {
        this.multiplayerPanel?.setDisconnected(message);
        this.hud.showNotice(message);
        this.copperLadle?.handleDisconnect();
      },
    );
    this.copperUnsubscribers.push(
      this.multiplayer.subscribeCopperMatch((m) => this.copperLadle?.applyMatchState(m)),
      this.multiplayer.subscribeCopperOrder((o) => this.copperLadle?.applyOrder(o)),
      this.multiplayer.subscribeCopperProgress((p) => this.copperLadle?.applyProgress(p)),
      this.multiplayer.subscribeCopperOpponent((o) => this.copperLadle?.applyOpponent(o)),
      this.multiplayer.subscribeCopperResults((r) => this.copperLadle?.applyResults(r)),
      this.multiplayer.subscribeCopperAborted((a) => this.copperLadle?.applyAborted(a)),
      this.multiplayer.subscribeCopperSync((s) => this.copperLadle?.applySync(s)),
      this.multiplayer.subscribeCopperReady((s) => this.copperLadle?.applyReadyState(s)),
    );
    this.multiplayerPanel = new MultiplayerPanel(host, this.profile, {
      create: (name, appearanceId) => this.multiplayer.create(name, appearanceId, this.multiplayerJoinOptions()),
      join: (roomId, name, appearanceId) => this.multiplayer.join(roomId, name, appearanceId, this.multiplayerJoinOptions()),
      leave: () => this.multiplayer.leave(),
    });
    this.hud.setEconomy(this.wallet, () => this.persistProgress(), (event) => this.storyChapter.hasEvent(event));
    this.hud.setClothingOwnership(this.ownedCapeIds, this.ownedAppearanceIds, this.handleTailorPurchase);
    this.walletUnsubscribe = this.wallet.subscribe(() => this.persistProgress());
    this.combatUnsubscribe = this.combatState.subscribe((snapshot) => {
      this.hud.updateCombatStatus(snapshot);
      this.persistProgress();
    });
    this.envUnsubscribe = this.environment.subscribe(
      this.hud.updateEnvironmentStatus,
    );
    this.inventoryUnsubscribe = this.inventory.subscribe(() => {
      this.persistProgress();
    });
    this.hud.setNewGameHandler(this.handleNewGame);
    this.hud.setCustomizeCharacterHandler(() => this.openInGameCustomization());
    // Re-assert after a slept region wakes so the shared HUD keeps a live handler.
    this.events.on(Phaser.Scenes.Events.RESUME, () => {
      this.hud.setCustomizeCharacterHandler(() => this.openInGameCustomization());
    });
    const initialPhase = this.environment.getSnapshot().phase;
    this.pella.syncToPhase(initialPhase);
    this.ambientNpcs.forEach((npc) => npc.syncToPhase(initialPhase));
    this.autosaveTimer = this.time.addEvent({
      delay: 15_000,
      loop: true,
      callback: () => this.persistProgress(),
    });
    this.enemies = world.enemySpawns.map((spawn) => {
      const enemy = new EnemyEntity(
        this,
        spawn,
        spawn.id !== "south-ridge-stalker-1",
        (cue, bossStyle) => this.gameAudio.playEnemyCue(cue, bossStyle),
      );
      this.physics.add.collider(enemy, world.blockers);
      return enemy;
    });
    const townLines: Readonly<Record<string, readonly string[]>> = {
      jessie: ["The south path smells sweet after rain.", "Bram still owes me a proper garden hinge."],
      bram: ["Quartz is strong, but the ridge should not be mined carelessly.", "A good hammer lets the metal settle before the next blow."],
      alden: ["The creekstone trade has been brisk this week.", "River quartz is dearer every season."],
      orin: ["Room Two is still set aside for Ivo.", "Mint tea helps on a wet evening."],
      maren: ["The old trail markers are harder to read in rain.", "I heard a tap from the ridge after dusk."],
      soren: ["Those stone markers have fresh chalk on them.", "The west path feels shorter than it used to."],
      kael: ["I have a note for Pella, if I can catch her.", "The bridge keeper asked me to count the planks again."],
    };
    const enemyLines: Readonly<Record<string, readonly string[]>> = {
      scout: ["Leave the marker alone.", "No farther, bridge-walker."],
      stalker: ["Too far from the trail.", "I can smell the quartz on you."],
    };
    const speakers: ChatterSpeaker[] = [
      { id: "tavi", name: "Tavi", actor: this.bridgeKeeper, lines: ["The ledger is balanced today. Let it stay that way.", "Mind the planks; some have carried too much stone."] },
      { id: "noura", name: "Noura", actor: this.noura, lines: ["My chain marks say the path moved forty paces.", "A clean measure is worth another argument with Pella."] },
      { id: "pella", name: "Pella", actor: this.pella, lines: ["My sign has not moved an inch.", "You can trust the wet paint before a brass ruler."] },
      ...this.ambientNpcs.map((actor, index) => {
        const config = MOSSVALE_AMBIENT_NPCS[index];
        return { id: config?.id ?? `villager-${index}`, name: config?.name ?? "Villager", actor, lines: townLines[config?.id ?? ""] ?? [config?.remark ?? "Lovely day for a walk."] };
      }),
      ...this.enemies.filter((enemy) => enemy.archetype.tier !== "boss").map((enemy) => ({
        id: enemy.spawn.id,
        name: enemy.archetype.label,
        actor: enemy,
        lines: enemyLines[enemy.spawn.kind] ?? ["Grrr...", "Fresh tracks."],
        hostile: true,
      })),
    ];
    this.chatter = new CharacterChatter(this, this.player, speakers);
    this.combat = new CombatController(
      this,
      this.player,
      this.combatState,
      this.inventory,
      this.enemies,
      this.gameAudio,
      (message) => this.hud.showNotice(message),
      this.handlePlayerDefeated,
      (enemy) => {
        if (enemy.spawn.kind === "warden") {
          this.storyChapter.record("defeated-ruin-warden");
        }
      },
      (enemy) => this.claimEnemyReward(enemy),
      (ability) => this.multiplayer.requestPvpAttack(ability),
      (enemyId: string, ability: boolean) => {
        if (!this.multiplayer.isConnected) return false;
        this.multiplayer.sendEnemyAttack(enemyId, ability);
        return true;
      },
      async (amount: number) => {
        if (!this.multiplayer.isConnected) return "unavailable";
        const now = this.time.now;
        if (now - this.lastHealIntentAt < HEAL_INTENT_COOLDOWN_MS) return "cooldown";
        this.lastHealIntentAt = now;
        const result = await this.multiplayer.sendHeal(amount);
        return result.accepted ? "accepted" : "rejected";
      },
    );
    this.enemyUnsubscribers.push(
      this.multiplayer.subscribeEnemySnapshot((snapshot) => this.applyEnemySnapshot(snapshot)),
      this.multiplayer.subscribeEnemyHit((hit) => this.applyEnemyHit(hit)),
      this.multiplayer.subscribeEnemyAttack((attack) => this.applyEnemyAttack(attack)),
    );
    this.hud.setCombatHandlers(
      (weaponId) => {
        this.combatState.equipWeapon(weaponId);
        this.player.setEquipment(weaponId, this.equippedCapeId);
        this.multiplayer.setEquippedWeapon(weaponId);
      },
      (itemId) => this.combat.useHerbalSalve(itemId),
      (itemId) => {
        if (itemId === "waystone_charm") {
          this.combatState.setMaxHp(130);
          this.hud.showNotice("Waystone Charm attuned! Max health increased to 130.");
        }
      },
      (capeId) => {
        this.equippedCapeId = capeId;
        this.player.setEquipment(this.combatState.weaponId, capeId);
        this.persistProgress();
      },
      (toolId) => {
        this.equippedToolId = toolId;
        this.persistProgress();
      },
    );
    this.hud.setEquippedCape(this.equippedCapeId);
    this.hud.setEquippedTool(this.equippedToolId);
    this.storyUnsubscribe = this.storyChapter.subscribe(
      this.updateStoryState,
    );
    this.gathering = new GatheringSystem(
      this,
      this.inventory,
      world.gatherableResources,
      (message) => this.hud.showNotice(message),
      (itemId) => {
        if (itemId === "creekstone" || itemId === "creek_crystal") {
          this.gameAudio.playMine();
        } else {
          this.gameAudio.playHarvest();
        }
      },
    );
    this.interactions = new InteractionSystem(
      this,
      this.player,
      [
        {
          position: world.houseDoor,
          action: "Enter",
          priority: 2,
          interact: this.enterHouse,
        },
        {
          position: world.weaponRackStation,
          action: "Browse Bram's weapon rack",
          priority: 3,
          interact: () => this.hud.openShop(),
        },
        {
          position: this.bridgeKeeper,
          action: "Talk",
          priority: 3,
          interact: this.talkToTavi,
        },
        {
          position: this.noura,
          action: "Talk",
          priority: 3,
          interact: this.talkToNoura,
        },
        {
          position: this.pella,
          action: "Talk",
          priority: 2,
          interact: this.talkToPella,
        },
        {
          position: world.sign,
          action: "Read",
          priority: 1,
          interact: this.readTrailSign,
        },
        {
          position: world.townBoard,
          action: "Read Town Noticeboard",
          priority: 2,
          interact: () => {
            this.openDialogue("Mossvale Noticeboard", [
              "Town Square: The Crooked Lantern Tavern (north) & Alden's Market Stalls (east).",
              "Pinned below in hurried ink: 'Seeking Ivo Merrick, boundary surveyor — last seen crossing Tavi's bridge with two brass compasses. Ask Orin or Tavi if his pack turns up.'",
              "Roads: North-East Briarwood Inn · East Bridge & Sunken Ruins · South-West Bram's Smithy · South-East Pella's Studio · South Crystal Ridge.",
            ]);
          },
        },
        {
          position: this.createStoryClueProp(
            "inn-survey-folio",
            1538,
            804,
            "folio",
          ),
          action: "Inspect unclaimed survey folio",
          priority: 2,
          interact: () => {
            const firstRead = !this.storyChapter.hasEvent("inspected-inn-folio");
            this.storyChapter.record("inspected-inn-folio");
            this.openDialogue(
              "Unclaimed Survey Folio — Room 2",
              [
                "A salt-creased field book stamped 'Ivo Merrick, Boundary Surveyor'. Its last entry reads: 'Tavi marked my crossing at dusk, yet the bridge mile came up short by forty paces.'",
                "Tucked inside the back cover is a torn ledger sheet in Tavi's neat hand — dated the night the western road looped back on itself.",
                "'Heading south toward the crystal ridge,' Ivo wrote at the bottom. 'Someone has been chipping the counterweight.'",
              ],
              () => {
                if (firstRead) {
                  this.hud.showNotice("Clue recorded: Ivo's Survey Folio");
                  this.persistProgress();
                }
              },
            );
          },
        },
        {
          position: this.createStoryClueProp(
            "southern-seam-marker",
            1185,
            1790,
            "marker",
          ),
          action: "Inspect chipped boundary stone",
          priority: 2,
          interact: () => {
            const firstRead = !this.storyChapter.hasEvent("inspected-southern-seam");
            this.storyChapter.record("inspected-southern-seam");
            const canWedge =
              !this.seamWedged &&
              this.inventory
                .getSnapshot()
                .stacks.some((stack) => stack.itemId === "creekstone" && stack.quantity >= 1);
            const lines = this.seamWedged
              ? [
                  "Your creekstone wedge sits tight inside the fractured glyph. The River Quartz seam still hums, though the tremor in the grass has calmed.",
                ]
              : canWedge
                ? [
                    "Fresh pickaxe scars cut across an old surveyor's glyph. Raw River Quartz protrudes from the fracture, humming sharply in time with the creek.",
                    "You brace the gap with a Creekstone from your pack. The blue hum drops an octave — the western counterweight is steadier, though the eastern Cairn still answers.",
                  ]
                : [
                    "Fresh pickaxe scars cut across an old surveyor's glyph. Raw River Quartz protrudes from the fracture, humming faintly in time with the creek.",
                    "Every shard chipped out of this counterweight makes the valley's folded mile slip — and sends tremors straight east into Whispering Hollow. (Carry 1 Creekstone to brace the crack.)",
                  ];

            this.openDialogue(
              "Chipped Boundary Marker",
              lines,
              () => {
                if (canWedge) {
                  this.seamWedged = true;
                  this.inventory.remove("creekstone", 1);
                  this.storyChapter.record("braced-southern-seam");
                  this.emitResonanceRing(1185, 1790, 0x6ce5ff);
                  this.gameAudio.playUiConfirm();
                  this.hud.showNotice(
                    "Braced the Southern Seam (-1 Creekstone) — counterweight steadied.",
                  );
                } else if (firstRead) {
                  this.hud.showNotice("Clue recorded: Southern Quartz Seam");
                }
                this.persistProgress();
              },
            );
          },
        },
        {
          position: world.creekWaymark,
          action: "Inspect creek waymark",
          priority: 2,
          canInteract: () =>
            !this.storyChapter.hasEvent("found-creek-waymark"),
          interact: this.inspectCreekWaymark,
        },
        {
          position: this.createStoryClueProp("southern-chain-mark", 1680, 1660, "marker"),
          action: "Read Ivo's second chain mark",
          priority: 2,
          canInteract: () =>
            this.storyChapter.hasEvent("heard-counterweight-plan") &&
            !this.storyChapter.hasEvent("measured-southern-anchor"),
          interact: () => this.openDialogue(
            "Ivo's Second Measure",
            [
              "Three survey nails cross the ridge in a line. Their heads are worn on the eastern side, where the stone has been settling toward the Hollow.",
              "Ivo's chalk note reads: 'Don't force the seam. Make the two anchors answer at the same pitch.'",
            ],
            () => {
              this.storyChapter.record("measured-southern-anchor");
              this.emitResonanceRing(1680, 1660, 0x8fe0ff);
              this.hud.showNotice("Ivo's chain mark recorded. The eastern anchor needs a living guard cleared first.");
            },
          ),
        },
        {
          position: this.createStoryClueProp("soren-whetstone", 1500, 1782, "whetstone"),
          action: "Recover Soren's whetstone",
          priority: 2,
          canInteract: () => {
            const stalker = this.enemies.find((enemy) => enemy.spawn.id === "south-ridge-stalker-1");
            return this.storyChapter.hasEvent("asked-soren-whetstone") &&
              !this.storyChapter.hasEvent("found-soren-whetstone") &&
              (stalker === undefined || !stalker.isAlive);
          },
          interact: () => this.openDialogue(
            "Ivo's Pocket Whetstone",
            [
              "The briar stalker's tracks circle a flat stone, polished smooth by years of use. Ivo's initials are scratched into the leather loop.",
              "A ridge rubbing is tucked beneath it: a small mark pointing east, beyond the chain line.",
            ],
            () => {
              this.storyChapter.record("found-soren-whetstone");
              this.hud.showNotice("Recovered Ivo's whetstone. Soren will know what the east-pointing mark means.");
            },
          ),
        },
        {
          position: world.groveWaymark,
          action: "Inspect grove waymark",
          priority: 2,
          canInteract: () =>
            !this.storyChapter.hasEvent("found-grove-waymark"),
          interact: this.inspectGroveWaymark,
        },
        {
          position: world.returningRoadMark,
          action: "Inspect old road",
          priority: 3,
          canInteract: () =>
            this.returningRoadRevealed &&
            !this.storyChapter.hasEvent("inspected-returning-road"),
          interact: this.inspectReturningRoad,
        },
        {
          position: world.workshopStation,
          action: "Use Workshop",
          priority: 3,
          interact: () => this.hud.openWorkshop("workshop"),
        },
        {
          position: world.barbecueGrill,
          action: "Cook at Tavern Grill",
          priority: 3,
          interact: () => this.hud.openWorkshop("barbecue"),
        },
        {
          position: world.ancientWaystone,
          action: "Inspect Ancient Waystone",
          priority: 3,
          interact: this.inspectAncientWaystone,
        },
        {
          position: world.campFirePos,
          action: "Rest by the campfire",
          priority: 2,
          interact: () => {
            if (this.multiplayer.isConnected) {
              this.multiplayer.sendHeal(30);
              this.gameAudio.playUiConfirm();
              this.hud.showNotice("Warmed by the fire — restoring health.");
              return;
            }
            const healed = this.combatState.heal(30);
            this.gameAudio.playUiConfirm();
            this.persistProgress();
            this.hud.showNotice(
              healed > 0
                ? `Warmed by the fire (+${healed} HP).`
                : "The campfire crackles warmly.",
            );
          },
        },
        {
          position: world.crookedLanternDoor,
          action: "Enter The Crooked Lantern Inn",
          priority: 3,
          interact: () => this.enterMossvaleInn(),
        },
        {
          position: world.eastPassExit,
          action: "Enter Whispering Hollow",
          priority: 3,
          interact: () => this.enterWhisperingHollow(),
        },
        ...copperLadleStations().map((position, laneIndex) => ({
          position,
          action: `Cook at station ${laneIndex + 1} — The Copper Ladle`,
          priority: 3,
          interact: () => this.enterCopperLadle(position.id),
        })),
        ...this.ambientNpcs.map((npc) => ({
          position: npc,
          action: `Speak with ${npc.config.name}`,
          priority: 1,
          interact: () => {
            let playVoiceAfterDialogue: (() => void) | null = null;
            if (
              npc.config.id === "bram" &&
              !this.storyChapter.hasEvent("met-bram")
            ) {
              this.storyChapter.record("met-bram");
              playVoiceAfterDialogue = () => this.gameAudio.playCharacterVoice("bram");
              this.persistProgress();
            } else if (npc.config.id === "bram") {
              playVoiceAfterDialogue = () => this.gameAudio.playRecurringCharacterVoice("bram");
            } else if (
              npc.config.id === "jessie" &&
              !this.storyChapter.hasEvent("met-jessie")
            ) {
              this.storyChapter.record("met-jessie");
              playVoiceAfterDialogue = () => this.gameAudio.playCharacterVoice("jessie");
              this.persistProgress();
            } else if (npc.config.id === "jessie") {
              playVoiceAfterDialogue = () => this.gameAudio.playRecurringCharacterVoice("jessie");
            }
            this.openDialogue(
              npc.config.name,
              getAmbientNpcDialogue(npc.config.id, this.storyChapter),
              () => {
                playVoiceAfterDialogue?.();
                if (npc.config.id === "jessie") this.hud.openShop("tailor");
                if (npc.config.id === "soren") {
                  if (!this.storyChapter.hasEvent("asked-soren-whetstone")) {
                    this.storyChapter.record("asked-soren-whetstone");
                    this.hud.showNotice("Side quest started: Ivo's Pocket Whetstone");
                  } else if (
                    this.storyChapter.hasEvent("found-soren-whetstone") &&
                    !this.storyChapter.hasEvent("returned-soren-whetstone")
                  ) {
                    const returned = this.inventory.addMany(
                      [{ itemId: "creek_crystal", quantity: 1 }],
                      () => this.storyChapter.record("returned-soren-whetstone"),
                    );
                    if (returned) {
                      this.hud.showNotice("Soren recognizes Ivo's whetstone. +1 River Quartz, +30 Bridge Marks.");
                    } else {
                      this.hud.showNotice("Your pack is full. Soren will keep the whetstone safe until you make room.");
                    }
                  }
                }
                if (
                  npc.config.id === "bram" &&
                  this.storyChapter.hasEvent("read-cairn-inscription")
                ) {
                  const wasChapterTwo = this.storyChapter.getSnapshot().chapterNumber === 2;
                  this.storyChapter.record("resolved-bram-forge");
                  if (wasChapterTwo && this.storyChapter.getSnapshot().chapterNumber === 3) {
                    this.hud.showNotice(
                      "Chapter 2 Complete! The Counterweight Accord begins with Noura.",
                    );
                  }
                  this.persistProgress();
                }
              },
            );
          },
        })),
        ...world.supplyCaches.map((cache) => ({
          position: cache.position,
          action: "Open supply chest",
          priority: 2,
          canInteract: () => !this.openedCaches.has(cache.id),
          interact: () => {
            if (!this.inventory.addMany(cache.items, () => this.openedCaches.add(cache.id))) {
              this.hud.showNotice("Your pack is full. The cache is still here; make room and try again.");
              return;
            }
            cache.visual.setAlpha(0.45);
            this.gameAudio.playContainer();
            this.gameAudio.playPickup();
            const labels = cache.items.map((entry) => `+${entry.quantity} ${getItemDefinition(entry.itemId).name}`);
            this.hud.showNotice(`Supply cache: ${labels.join(", ")}`);
            this.persistProgress();
          },
        })),
        ...this.moments.interactionTargets,
        ...this.gathering.interactionTargets,
      ],
      (prompt) => this.hud.setInteractionPrompt(prompt),
      () => this.gameAudio.playInteraction(),
    );
    this.interactions.addTarget({
      position: this.lowharborEntrance,
      action: "Speak with Mara from Lowharbor",
      priority: 2,
      // Keep Mara's prompt discoverable even before the story gate is met.
      // Hiding the target made the coast road look broken instead of locked.
      canInteract: () => true,
      interact: () => {
        if (!this.storyChapter.hasEvent("reported-counterweight-accord")) {
          this.hud.showNotice("Mara's coast road opens after Noura records the Counterweight Accord.");
          return;
        }
        if (!this.storyChapter.hasEvent("heard-lowharbor-invitation")) {
          this.openDialogue("Mara · Lowharbor Bellkeeper", [
            "The eastern road has settled again. I came from Lowharbor by the southern coast road, nowhere near your old stones.",
            "Our harbor warning bell has gone silent, and the glass orchard beacon has answered it from across the water. The public bus is waiting just beside us if you want to see it for yourself.",
          ], () => {
            this.storyChapter.record("heard-lowharbor-invitation");
            this.persistProgress();
          });
        } else {
          this.hud.showNotice("The public bus to Lowharbor is waiting beside Mara.");
        }
      },
    });
    this.interactions.addTarget({
      position: { x: MOSSVALE_COASTAL_STOP.x - 48, y: MOSSVALE_COASTAL_STOP.y + 8 },
      action: "Board the Public Bus to Lowharbor",
      priority: 3,
      canInteract: () => this.storyChapter.hasEvent("heard-lowharbor-invitation"),
      interact: () => this.enterLowharbor(),
    });
    this.restoreStorageChests(saved?.storageChests ?? []);
    this.hud.setStorageChestHandlers(
      (slotIndex) => this.beginChestPlacement(slotIndex),
      () => this.cancelChestPlacement(),
    );
    this.input.on(Phaser.Input.Events.POINTER_MOVE, this.updateChestPlacementPreview, this);
    this.input.on(Phaser.Input.Events.POINTER_DOWN, this.handleChestPlacementPointerDown, this);

    this.input.on(
      Phaser.Input.Events.POINTER_DOWN,
      this.handleAudioGesture,
      this,
    );
    this.input.keyboard?.on("keydown", this.handleAudioGesture, this);

    this.showMainMenu();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.handleShutdown, this);
  }

  override update(time: number, delta: number): void {
    if (this.chestPlacementPreview !== null) {
      this.updateChestPlacementPreview(this.input.activePointer);
    }
    this.copperLadle?.update(delta);
    this.updateRemotePlayerPresentation(time, delta);
    const envSnapshot = this.environment.update(delta);
    this.weatherOverlay.update(delta, envSnapshot);
    this.gameAudio.setRainIntensity(envSnapshot.rainIntensity);
    const zone: MusicZone =
      this.player.x >= 2240 && this.player.y <= 760
        ? "mystery"
        : this.player.x >= 1880 || this.player.y >= 1500
          ? "exploration"
          : "village";
    this.soundtrack.setZone(zone);
    // Artificial light reads in proportion to how dark it is (0 by day, 1 at
    // night). Pools sit above the night tint so they genuinely light the ground.
    const lightLevel = envSnapshot.lightLevel;
    const poolAlpha = lightLevel * 0.85;
    this.world.lightPools.forEach((pool) => pool.setAlpha(poolAlpha));
    this.environmentMotion.update(time);
    // Fireflies: their soft halos follow the (just-updated) drifting bodies and
    // pulse gently, only glowing once the world is dark enough to show them.
    const seconds = time / 1000;
    this.world.fireflyGlows.forEach(({ body, glow, phase }) => {
      glow.setPosition(body.x, body.y);
      const pulse = 0.5 + 0.5 * Math.sin(seconds * 1.7 + phase);
      glow.setAlpha(lightLevel * (0.35 + pulse * 0.45));
    });
    this.player.setEquipment(this.combatState.weaponId, this.equippedCapeId);
    this.bridgeKeeper.update();
    this.playerNameplate.update();
    this.lowharborVisitor?.update(envSnapshot.phase);
    this.noura.update();
    this.pella.update(envSnapshot.phase);
    this.ambientNpcs.forEach((npc) => npc.updateRoutine(time, envSnapshot.phase));
    this.moments.update(time);
    const inputEnabled =
      !this.transitioningRegion &&
      !this.introductionActive &&
      !this.copperLadle?.isActive &&
      !this.hud.isInputCaptured &&
      !this.multiplayerPanel.isInputCaptured &&
      this.chestPlacementPreview === null &&
      !this.networkPlayerDead;
    this.movement.setEnabled(inputEnabled);
    this.interactions.setEnabled(inputEnabled);
    this.combat.setEnabled(inputEnabled);
    if (!this.combat.isKnockbackActive) {
      this.movement.update(time);
    }
    this.multiplayer?.updateInput(this.movement.getNetworkInput(), delta);
    this.gameAudio.updateFootsteps(
      delta,
      this.movement.isMoving && !this.combat.isKnockbackActive,
      this.movement.isSprinting,
      getMossvaleSurfaceAt(this.player.x, this.player.y),
    );
    this.footstepEffects.update(
      delta,
      this.player.x,
      this.player.y,
      this.movement.isMoving && !this.combat.isKnockbackActive,
      this.movement.isSprinting,
      getMossvaleSurfaceAt(this.player.x, this.player.y),
    );
    const surface = getMossvaleSurfaceAt(this.player.x, this.player.y);
    this.reactiveGrass.update(
      delta,
      this.player.x,
      this.player.y,
      this.movement.isMoving && !this.combat.isKnockbackActive && inputEnabled,
      this.movement.isSprinting,
      surface === "grass",
    );
    this.combat.update(time);
    if (inputEnabled) this.chatter.update(time);
    const encounterZone = this.combat.activeEncounterZone;
    this.soundtrack.setCombatEncounter(encounterZone !== null, encounterZone ?? "combat");
    this.interactions.update();
  }

  private beginLocationIntroduction(): void {
    if (!FoundationScene.locationIntroductionShown) {
      FoundationScene.locationIntroductionShown = true;
      this.createLocationIntroduction();
    } else {
      this.hud.setIntroductionVisible(false);
    }
  }

  private readonly completeCharacterCreation = (
    profile: CharacterProfile,
    capeId: CapeId | null,
  ): void => {
    const editingExistingCharacter = this.profile !== null;
    try {
      saveCharacterProfile(window.sessionStorage, profile);
    } catch (error) {
      const detail =
        error instanceof Error
          ? error.message
          : "The browser storage operation failed.";
      this.hud.showCharacterCreatorError(
        `Could not save your character: ${detail}`,
      );
      return;
    }

    this.profile = profile;
    this.equippedCapeId = capeId;
    this.player.setAppearance(profile.appearanceId);
    this.player.setEquipment(this.combatState.weaponId, capeId);
    this.playerNameplate.setCharacterName(profile.name);
    this.player.setVisible(true);
    this.playerNameplate.setVisible(true);
    this.lowharborVisitor.setPresentationVisible(true);
    this.hud.closeCharacterCreator();
    this.persistProgress();
    if (editingExistingCharacter) this.showMainMenu();
    else this.beginLocationIntroduction();
  };

  private readonly handleTailorPurchase = (offer: import("../systems/EconomySystem").TailorOffer): void => {
    if (offer.kind === "cape") this.ownedCapeIds = [...new Set([...this.ownedCapeIds, offer.capeId])];
    else this.ownedAppearanceIds = [...new Set([...this.ownedAppearanceIds, offer.appearanceId])];
    this.hud.setClothingOwnership(this.ownedCapeIds, this.ownedAppearanceIds, this.handleTailorPurchase);
    this.persistProgress();
    // Offer an immediate, explicit equip: close the shop and open the creator so
    // the player can wear the new piece now. Nothing is auto-equipped; the change
    // only applies if they choose it and save.
    this.hud.closeShop();
    this.openInGameCustomization();
  };

  private showMainMenu(): void {
    this.hud.showMainMenu(this.profile !== null, {
      onStart: () => {
        if (this.profile === null) {
          this.openCharacterCreator(null);
          return;
        }
        this.hud.closeMainMenu();
        if (this.currentRegion === "merebridge_ward") {
          this.time.delayedCall(0, () => this.enterMerebridgeWard(false));
        } else if (this.currentRegion === "lowharbor") {
          this.time.delayedCall(0, () => this.enterLowharbor(false));
        } else if (this.currentRegion === "whispering_hollow" || this.currentRegion === "echoing_depths") {
          this.time.delayedCall(0, () => this.enterWhisperingHollow(false, this.currentRegion === "echoing_depths"));
        } else {
          this.beginLocationIntroduction();
        }
      },
      onCustomize: () => this.openCharacterCreator(this.profile),
      onNewGame: this.handleNewGame,
      onSettings: () => this.hud.openMainMenuSettings(),
    });
  }

  private openCharacterCreator(initialProfile: CharacterProfile | null): void {
    this.hud.showCharacterCreator(
      initialProfile,
      (appearanceId, capeId) => getExplorerPreviewCanvas(this, appearanceId, capeId),
      (appearanceId) => this.player.setAppearance(appearanceId),
      this.completeCharacterCreation,
      this.equippedCapeId,
      (capeId) => this.player.setEquipment(this.combatState.weaponId, capeId),
      () => this.showMainMenu(),
    );
  }

  // Persist a live cosmetic change from any scene that shares this profile.
  private readonly persistCustomization = (
    appearanceId: PlayerAppearanceId,
    capeId: CapeId | null,
  ): void => {
    if (this.profile !== null) {
      (this.profile as { appearanceId: PlayerAppearanceId }).appearanceId = appearanceId;
    }
    this.equippedCapeId = capeId;
    this.persistProgress();
    this.multiplayer.updateAppearance(appearanceId, capeId);
  };

  // In-game entry (menu → Customize) that edits the live Mossvale player.
  private openInGameCustomization(): void {
    const profile = this.profile;
    if (profile === null) return;
    openInGameCustomization({
      scene: this,
      hud: this.hud,
      player: this.player,
      profile,
      getWeaponId: () => this.combatState.weaponId,
      getEquippedCapeId: () => this.equippedCapeId,
      onPersist: this.persistCustomization,
    });
  }

  private readonly updateStoryState = (): void => {
    const storyPayouts: Partial<Record<ChapterEvent, number>> = {
      "found-creek-waymark": 12,
      "found-grove-waymark": 12,
      "inspected-returning-road": 18,
      "defeated-ruin-warden": 24,
      "inspected-ancient-waystone": 20,
      "entered-whispering-hollow": 12,
      "inspected-inn-folio": 18,
      "inspected-southern-seam": 15,
      "inspected-hollow-warning": 8,
      "inspected-route-board": 8,
      "read-cairn-inscription": 25,
      "reported-to-tavi": 15,
      "resolved-tavi-ledger": 15,
      "resolved-bram-forge": 20,
      "heard-counterweight-plan": 10,
      "measured-southern-anchor": 18,
      "defeated-counterweight-sentinel": 28,
      "tuned-east-anchor": 24,
      "reported-counterweight-accord": 40,
      "read-ossuary-register": 20,
      "inspected-west-counterweight": 18,
      "inspected-red-sigil": 18,
      "returned-soren-whetstone": 30,
      "heard-lowharbor-invitation": 12,
      "met-lowharbor-keeper": 14,
      "read-lowharbor-charter": 16,
      "defeated-breakwater-guardian": 28,
      "recovered-lowharbor-clapper": 12,
      "rang-lowharbor-bell": 30,
      "met-glasshouse-keeper": 14,
      "found-singing-glass": 18,
      "defeated-glasshouse-guardian": 36,
      "restored-windglass-lens": 35,
      "entered-drowned-archive": 18,
      "read-drowned-archive": 30,
      "told-mara-archive": 14,
      "told-rill-archive": 14,
      "reconciled-twin-keepers": 35,
      "opened-stormspire": 20,
      "defeated-gale-keeper": 85,
      "rang-dawn-chime": 100,
    };
    for (const event of this.storyChapter.getEvents()) {
      const amount = storyPayouts[event];
      if (amount !== undefined && this.wallet.claimReward(`story:${event}`, amount)) {
        this.hud.showNotice(`Journal reward: +${amount} Bridge Marks`);
      }
    }
    this.hud.updateQuestTracker(this.storyChapter.getSnapshot());
    this.persistProgress();

    if (
      !this.returningRoadRevealed &&
      this.storyChapter.hasEvent("found-creek-waymark") &&
      this.storyChapter.hasEvent("found-grove-waymark")
    ) {
      this.returningRoadRevealed = true;
      this.world.revealReturningRoad();
      this.gameAudio.playMischief();
      this.hud.showNotice(
        "The paired marks align. A worn path appears beyond them.",
      );
    }
  };

  private readonly claimEnemyReward = (enemy: EnemyEntity): number => {
    const amount = enemy.archetype.rewardCoins;
    return this.wallet.claimReward(`enemy:${enemy.spawn.id}`, amount) ? amount : 0;
  };

  private createLocationIntroduction(): void {
    this.introductionActive = true;
    this.movement.setEnabled(false);
    this.interactions.setEnabled(false);
    this.hud.setIntroductionVisible(true);

    const width = this.scale.gameSize.width;
    const height = this.scale.gameSize.height;
    const panelWidth = Math.min(470, width - 48);
    const panelHeight = height - 52;
    const panelX = (width - panelWidth) / 2;
    const panelY = 26;
    const centerX = width / 2;

    this.introBackdrop = this.add.graphics();
    this.introBackdrop.fillStyle(0x13241d, 0.78);
    this.introBackdrop.fillRect(0, 0, width, height);
    this.introBackdrop.setAlpha(0);
    this.introBackdrop.setScrollFactor(0);
    this.introBackdrop.setDepth(10000);

    const frame = this.add.graphics();
    frame.fillStyle(0x15251e, 0.36);
    frame.fillRect(panelX + 7, panelY + 8, panelWidth, panelHeight);
    frame.fillStyle(0x3c513c, 0.98);
    frame.fillRect(panelX, panelY, panelWidth, panelHeight);
    frame.fillStyle(0xc3a46b, 1);
    frame.fillRect(panelX + 3, panelY + 3, panelWidth - 6, 2);
    frame.fillRect(panelX + 3, panelY + panelHeight - 5, panelWidth - 6, 2);
    frame.fillRect(panelX + 3, panelY + 3, 2, panelHeight - 6);
    frame.fillRect(panelX + panelWidth - 5, panelY + 3, 2, panelHeight - 6);
    frame.fillStyle(0x263e32, 1);
    frame.fillRect(panelX + 10, panelY + 10, panelWidth - 20, panelHeight - 20);
    frame.fillStyle(0x77905a, 1);
    frame.fillRect(centerX - 62, panelY + 92, 124, 2);
    frame.fillRect(centerX - 42, panelY + panelHeight - 87, 84, 2);
    frame.fillStyle(0xe0c48b, 1);
    frame.fillRect(centerX - 6, panelY + 88, 12, 6);
    frame.fillRect(centerX - 3, panelY + 85, 6, 12);
    frame.fillRect(centerX - 4, panelY + panelHeight - 90, 8, 8);

    const title = this.add.text(centerX, panelY + 183, "MOSSVALE", {
      color: "#f0d8a4",
      fontFamily: "Georgia, serif",
      fontSize: "38px",
      fontStyle: "bold",
      letterSpacing: 4,
      stroke: "#263e32",
      strokeThickness: 3,
    });
    title.setOrigin(0.5);

    const subtitle = this.add.text(
      centerX,
      panelY + 239,
      "WHERE ROADS REMEMBER",
      {
        color: "#c5d0a6",
        fontFamily: "Georgia, serif",
        fontSize: "14px",
        letterSpacing: 2,
      },
    );
    subtitle.setOrigin(0.5);

    const skipHint = this.add.text(
      centerX,
      panelY + panelHeight - 48,
      "CLICK OR PRESS ENTER TO SKIP",
      {
        color: "#d3c59f",
        fontFamily: "sans-serif",
        fontSize: "10px",
        fontStyle: "bold",
        letterSpacing: 1,
      },
    );
    skipHint.setOrigin(0.5);

    this.introPanel = this.add
      .container(0, 14, [frame, title, subtitle, skipHint])
      .setAlpha(0)
      .setScrollFactor(0)
      .setDepth(10001);

    this.tweens.add({
      targets: this.introBackdrop,
      alpha: 1,
      duration: 380,
      ease: "Sine.Out",
    });
    this.tweens.add({
      targets: this.introPanel,
      alpha: 1,
      y: 0,
      delay: 180,
      duration: 540,
      ease: "Cubic.Out",
    });

    this.input.on(
      Phaser.Input.Events.POINTER_DOWN,
      this.dismissLocationIntroduction,
      this,
    );
    this.input.keyboard?.on(
      "keydown",
      this.handleIntroductionKeydown,
      this,
    );
    this.introTimer = this.time.delayedCall(
      2450,
      this.dismissLocationIntroduction,
      [],
      this,
    );
  }

  private readonly handleAudioGesture = (): void => {
    this.soundtrack.unlockFromUserGesture();
    this.gameAudio.unlockFromUserGesture();
    if (this.introductionActive && !this.introFanfarePlayed) {
      this.introFanfarePlayed = true;
      this.gameAudio.playIntroduction();
    }
  };

  private readonly handleIntroductionKeydown = (
    event: KeyboardEvent,
  ): void => {
    if (event.code === "Enter" || event.code === "Space" || event.code === "Escape") {
      event.preventDefault();
      this.dismissLocationIntroduction();
    }
  };

  private readonly dismissLocationIntroduction = (): void => {
    if (!this.introductionActive) {
      return;
    }

    this.introductionActive = false;
    this.introTimer?.remove(false);
    this.introTimer = null;
    this.input.off(
      Phaser.Input.Events.POINTER_DOWN,
      this.dismissLocationIntroduction,
      this,
    );
    this.input.keyboard?.off(
      "keydown",
      this.handleIntroductionKeydown,
      this,
    );

    const targets = [this.introBackdrop, this.introPanel].filter(
      (target): target is Phaser.GameObjects.Graphics | Phaser.GameObjects.Container =>
        target !== null,
    );

    this.tweens.add({
      targets,
      alpha: 0,
      duration: 360,
      ease: "Sine.InOut",
      onComplete: () => {
        this.introBackdrop?.destroy();
        this.introPanel?.destroy();
        this.introBackdrop = null;
        this.introPanel = null;
        this.hud.setIntroductionVisible(false);
        this.movement.setEnabled(true);
        this.interactions.setEnabled(true);
      },
    });
  };

  private readonly enterHouse = (): void => {
    if (this.profile === null) {
      throw new Error("A character profile is required before entering the cottage.");
    }

    const exteriorPosition = { x: this.player.x, y: this.player.y };
    this.hud.closeChestStorage();
    this.gameAudio.playDoor();
    this.movement.setEnabled(false);
    this.interactions.setEnabled(false);
    this.hud.setInteractionPrompt(null);
    this.soundtrack.setCombatEncounter(false);
    this.soundtrack.setZone("village");
    this.gameAudio.setRainIntensity(0);
    this.scene.launch(HouseInteriorScene.KEY, {
      hud: this.hud,
      gameAudio: this.gameAudio,
      profile: this.profile,
      placedFurniture: this.houseFurniture,
      unlockedFurniture: this.unlockedFurniture,
      houseStorageChests: [...this.houseStorageChests, ...this.portableStorageChests],
      inventory: this.inventory,
      onUpdateHouseStorageChests: (items: readonly StoredChestData[]) => {
        this.houseStorageChests = items.filter((item) => item.location === "house");
        this.portableStorageChests = items.filter((item) => item.location === "carried");
        this.persistProgress();
      },
      onUpdateFurniture: (items: readonly PlacedFurnitureItem[]) => {
        this.houseFurniture = [...items];
        this.persistProgress();
      },
      onStoryEvent: (event: ChapterEvent) => this.storyChapter.record(event),
      onRest: () => {
        this.combatState.respawn(this.time.now);
        this.persistProgress();
      },
      onLeave: () => this.returnFromHouse(exteriorPosition),
    });
    this.scene.sleep();
  };

  private returnFromHouse(position: { readonly x: number; readonly y: number }): void {
    this.hud.setCustomizeCharacterHandler(() => this.openInGameCustomization());
    this.player.setPosition(position.x, position.y);
    const body = this.player.body;
    if (!(body instanceof Phaser.Physics.Arcade.Body)) {
      throw new Error("The Mossvale explorer lost its Arcade Physics body.");
    }

    body.reset(position.x, position.y);
    this.scene.wake();
    this.movement.setEnabled(true);
    this.interactions.setEnabled(true);
  }

  private readonly talkToTavi = (): void => {
    const entry = getTaviDialogue(this.storyChapter);
    let playVoiceAfterDialogue: (() => void) | null = null;
    if (!this.storyChapter.hasEvent("met-tavi")) {
      this.storyChapter.record("met-tavi");
      playVoiceAfterDialogue = () => this.gameAudio.playCharacterVoice("tavi");
      this.persistProgress();
    } else {
      playVoiceAfterDialogue = () => this.gameAudio.playRecurringCharacterVoice("tavi");
    }
    this.openDialogue(entry.speaker, entry.lines, () => {
      playVoiceAfterDialogue?.();
      if (this.storyChapter.hasEvent("inspected-ancient-waystone")) {
        this.storyChapter.record("reported-to-tavi");
      }
      if (this.storyChapter.hasEvent("read-cairn-inscription")) {
        const wasComplete = this.storyChapter.getSnapshot().complete;
        this.storyChapter.record("resolved-tavi-ledger");
        if (!wasComplete && this.storyChapter.getSnapshot().complete) {
          this.hud.showNotice(
            "Chapter 2 Complete: The Ledger of Borrowed Miles!",
          );
        }
        this.persistProgress();
      }
    });
  };

  private readonly talkToNoura = (): void => {
    const entry = getNouraDialogue(this.storyChapter);
    const startingAccord =
      this.storyChapter.hasEvent("resolved-bram-forge") &&
      !this.storyChapter.hasEvent("heard-counterweight-plan");
    const completingAccord =
      this.storyChapter.hasEvent("tuned-east-anchor") &&
      !this.storyChapter.hasEvent("reported-counterweight-accord");
    const newlyReported =
      this.storyChapter.hasEvent("inspected-ancient-waystone") &&
      !this.storyChapter.hasEvent("reported-to-noura");
    this.openDialogue(entry.speaker, entry.lines, () => {
      this.storyChapter.record("met-noura");
      if (startingAccord) {
        this.storyChapter.record("heard-counterweight-plan");
        this.hud.showNotice("Chapter 3 unlocked: The Counterweight Accord");
      }
      if (completingAccord) {
        this.storyChapter.record("reported-counterweight-accord");
        this.hud.showNotice("The Counterweight Accord holds. Noura closes Ivo's chain book; a visitor from Lowharbor is waiting on the southern road.");
      }
      if (newlyReported) {
        this.storyChapter.record("reported-to-noura");
        this.hud.showNotice("Noura updated her survey of the folded road.");
      }
    });
  };

  private readonly talkToPella = (): void => {
    const entry = getPellaDialogue(this.storyChapter);
    this.openDialogue(entry.speaker, entry.lines, () => {
      this.storyChapter.record("spoke-with-pella");
      if (
        this.storyChapter.hasEvent("rang-dawn-chime") &&
        !this.storyChapter.hasEvent("pella-heard-lowharbor-news")
      ) {
        this.storyChapter.record("pella-heard-lowharbor-news");
        this.persistProgress();
      }
      if (
        this.storyChapter.hasEvent("found-pella-private-tally") &&
        !this.storyChapter.hasEvent("returned-pella-private-tally")
      ) {
        const paid = this.wallet.claimReward("story:pella-private-tally", 24);
        this.storyChapter.record("returned-pella-private-tally");
        this.hud.showNotice(paid
          ? "Pella tucks the names into her dry box. +24 Bridge Marks."
          : "Pella tucks the names into her dry box. She has already paid you for the trouble.");
        this.persistProgress();
      }
    });
  };

  private readonly readTrailSign = (): void => {
    if (
      this.storyChapter.hasEvent("spoke-with-pella") &&
      !this.storyChapter.hasEvent("found-pella-private-tally")
    ) {
      this.openDialogue(
        "The reverse of Pella's fork sign",
        [
          "Under the weatherproof backing, Pella has penciled a list of names beside dates and tiny arrows. The dates span ten years; each entry ends with the same note: 'walked them back to the fork.'",
          "At the bottom, in newer ink: 'If they think the road is laughing at them, make the arrow kinder.' This isn't a survey. It's a record of everyone she refused to leave feeling foolish.",
        ],
        () => {
          this.storyChapter.record("found-pella-private-tally");
          this.hud.showNotice("Found Pella's private tally. She has kept track of every lost traveler she helped.");
          this.persistProgress();
        },
      );
      return;
    }
    this.openDialogue(
      "Pella's weathered trail sign",
      [
        "Mossvale — bridge, village, old grove.",
        "Two old stones mark the west trail. Their notches point somewhere together.",
      ],
      () => {
        this.moments.reactToTrailSign();
        this.storyChapter.record("read-trail-sign");
      },
    );
  };

  private readonly inspectCreekWaymark = (): void => {
    this.world.creekWaymark.setVisible(false);
    this.storyChapter.record("found-creek-waymark");
    this.hud.showNotice("Creek waymark recorded — its twin lies farther up the trail.");
  };

  private readonly inspectGroveWaymark = (): void => {
    this.world.groveWaymark.setVisible(false);
    this.storyChapter.record("found-grove-waymark");
    this.hud.showNotice("The matching notch points toward an older road.");
  };

  private readonly openWorkshop = (): void => {
    this.hud.openWorkshop();
  };

  private readonly inspectAncientWaystone = (): void => {
    const hasSeal =
      this.storyChapter.hasEvent("defeated-ruin-warden") ||
      this.inventory
        .getSnapshot()
        .stacks.some((stack) => stack.itemId === "warden_seal");
    const lines = hasSeal
      ? [
          "You hold the Warden's Seal beside the sunken carving. Its notches lock cleanly into the stone.",
          "A warm chime ripples through the paving: Mossvale sits on a three-road hinge, balanced by the Southern Ridge quartz and the Echoing Cairn in Whispering Hollow.",
          "The Ruin Warden only woke when the counterweight dropped. Cross the eastern pass into Whispering Hollow to find the other anchor.",
        ]
      : [
          "An ancient waystone rises from the sunken paving. Its deep notches match the paired stones west of the creek.",
          "The Ruin Warden nearby carries a matching carved seal — defeat it to unlock what this stone remembers.",
        ];

    this.openDialogue("Ancient Waystone", lines, () => {
      if (hasSeal) {
        this.storyChapter.record("inspected-ancient-waystone");
        this.emitResonanceRing(
          this.world.ancientWaystone.x,
          this.world.ancientWaystone.y,
          0xe6c778,
        );
        this.gameAudio.playUiConfirm();
      }
      if (!this.waystoneInspected) {
        this.waystoneInspected = true;
        this.inventory.add("glowmoss", 2);
        this.inventory.add("creekstone", 2);
        this.hud.showNotice("Found +2 Glowmoss and +2 Creekstone by the shrine.");
      }
    });
  };

  private readonly handlePlayerDefeated = (): void => {
    if (this.multiplayer?.isConnected) {
      this.multiplayer.requestHomeRespawn();
      this.hud.showNotice("You were defeated. The room is returning you to your cottage.");
      return;
    }
    this.movement.setEnabled(false);
    this.interactions.setEnabled(false);
    this.combat.setEnabled(false);
    let finished = false;
    this.cameras.main.fadeOut(280, 24, 31, 27, (_camera: unknown, progress: number) => {
      if (progress < 1 || finished) return;
      finished = true;
      this.combatState.respawn(this.time.now);
      const x = this.world.houseDoor.x;
      const y = this.world.houseDoor.y + 24;
      const body = this.player.body;
      if (body instanceof Phaser.Physics.Arcade.Body) body.reset(x, y);
      else this.player.setPosition(x, y);
      this.cameras.main.fadeIn(320, 24, 31, 27);
      this.movement.setEnabled(true);
      this.interactions.setEnabled(true);
      this.combat.setEnabled(true);
      this.hud.showNotice("You wake at your own cottage, with your belongings intact.");
    });
  };

  private readonly inspectReturningRoad = (): void => {
    this.openDialogue(
      "Old Grove Anchor Stone",
      [
        "The paired cuts meet at a weathered boundary pillar — and driven beside its base is a brass-topped survey stake wrapped in red chalk.",
        "Ivo's field note is scratched onto the wood: '-40 paces on chain #3. Plumb-line pulls south toward the crystal ridge, not north.'",
      ],
      () => {
        this.storyChapter.record("inspected-returning-road");
        this.emitResonanceRing(
          this.world.returningRoadMark.x,
          this.world.returningRoadMark.y,
          0x94d9b8,
        );
        this.gameAudio.playUiConfirm();
      },
    );
  };

  private emitResonanceRing(x: number, y: number, color: number): void {
    const ring = this.add.circle(x, y, 8, color, 0);
    ring.setStrokeStyle(2, color, 0.9);
    ring.setDepth(y + 20);
    this.tweens.add({
      targets: ring,
      radius: 44,
      alpha: 0,
      duration: 680,
      ease: "Cubic.easeOut",
      onComplete: () => ring.destroy(),
    });
  }

  private openDialogue(
    speaker: string,
    lines: readonly string[],
    onClose?: () => void,
  ): void {
    this.movement.setEnabled(false);
    this.interactions.setEnabled(false);
    this.hud.setInteractionPrompt(null);
    this.hud.showDialogue(speaker, lines, () => {
      this.movement.setEnabled(true);
      this.interactions.setEnabled(true);
      onClose?.();
    });
  }

  private async enterWhisperingHollow(persist = true, startInEchoingDepths = false): Promise<void> {
    if (this.profile === null || this.transitioningRegion) {
      return;
    }

    this.transitioningRegion = true;
    this.hud.closeChestStorage();
    this.gameAudio.playDoor();
    this.movement.setEnabled(false);
    this.interactions.setEnabled(false);
    this.hud.setInteractionPrompt(null);
    this.soundtrack.setCombatEncounter(false);

    // Server-backed region change (mirrors Lowharbor). When connected the server
    // validates the eastern sign proximity and returns the authoritative spawn;
    // in solo play travelTo resolves accepted with no position, so the scene
    // falls back to its default spawn and behaviour is unchanged.
    const travel = await this.multiplayer.travelTo("whispering_hollow");
    if (!travel.accepted) {
      this.transitioningRegion = false;
      this.currentRegion = "mossvale";
      this.movement.setEnabled(true);
      this.interactions.setEnabled(true);
      return;
    }

    this.soundtrack.setZone("whispering-hollow");
    const spawn = typeof travel.x === "number" && typeof travel.y === "number"
      ? { x: travel.x, y: travel.y }
      : undefined;

    this.cameras.main.fadeOut(220, 23, 39, 32, (_cam: unknown, progress: number) => {
      if (progress < 1) return;
      // A menu opened during the fade cancels the move instead of
      // teleporting the player behind an open menu.
      if (this.hud.isInputCaptured) {
        this.transitioningRegion = false;
        this.cameras.main.fadeIn(180, 23, 39, 32);
        this.movement.setEnabled(true);
        this.interactions.setEnabled(true);
        return;
      }
      this.currentRegion = "whispering_hollow";
      try {
        this.scene.launch(WhisperingHollowScene.KEY, {
          hud: this.hud,
          gameAudio: this.gameAudio,
          soundtrack: this.soundtrack,
          profile: this.profile!,
          inventory: this.inventory,
          wallet: this.wallet,
          openedCaches: this.openedCaches,
          combatState: this.combatState,
          getEquippedCapeId: () => this.equippedCapeId,
          storyChapter: this.storyChapter,
          environment: this.environment,
          multiplayer: this.multiplayer,
          ownSessionId: this.multiplayer.sessionId ?? "",
          spawn,
          onUnlockCrystalLantern: () => {
            if (!this.unlockedFurniture.includes("crystal_lantern")) {
              this.unlockedFurniture = [
                ...this.unlockedFurniture,
                "crystal_lantern",
              ];
            }
          },
          onSave: () => this.persistProgress(),
          onCustomizePersist: this.persistCustomization,
          onLeaveToMossvale: (x?: number, y?: number) => this.returnFromWhisperingHollow(x, y),
          onRegionChanged: (region: RegionId) => {
            this.currentRegion = region;
            this.player.setPosition(2490, 380);
            const body = this.player.body;
            if (body instanceof Phaser.Physics.Arcade.Body) body.reset(2490, 380);
            this.persistProgress();
          },
          startInEchoingDepths,
        });
      } catch (error) {
        // Never strand the player on the dark clear color if the
        // destination scene fails to start: restore Mossvale and input.
        this.transitioningRegion = false;
        this.currentRegion = "mossvale";
        this.cameras.main.fadeIn(180, 23, 39, 32);
        this.movement.setEnabled(true);
        this.interactions.setEnabled(true);
        this.hud.showNotice("The way into Whispering Hollow is blocked. Try again.");
        return;
      }
      // Confirm the destination scene actually started before sleeping the
      // source and persisting the new region. If Whispering Hollow failed to
      // start (e.g. create threw), recover to Mossvale instead of stranding
      // the player on the dark clear color and corrupting the save.
      this.time.delayedCall(0, () => {
        if (this.scene.isActive(WhisperingHollowScene.KEY)) {
          if (persist) this.persistProgress();
          this.scene.sleep();
          return;
        }
        this.transitioningRegion = false;
        this.currentRegion = "mossvale";
        this.cameras.main.fadeIn(180, 23, 39, 32);
        this.movement.setEnabled(true);
        this.interactions.setEnabled(true);
        this.hud.showNotice("The way into Whispering Hollow is blocked. Try again.");
      });
    });
  }

  private returnFromWhisperingHollow(x?: number, y?: number): void {
    this.transitioningRegion = false;
    this.currentRegion = "mossvale";
    this.hud.setCustomizeCharacterHandler(() => this.openInGameCustomization());
    const hasPosition = typeof x === "number" && typeof y === "number";
    const px = hasPosition ? x : 2425;
    const py = hasPosition ? y : 380;
    this.player.setPosition(px, py);
    const body = this.player.body;
    if (body instanceof Phaser.Physics.Arcade.Body) {
      body.reset(px, py);
    }
    this.scene.wake();
    this.cameras.main.fadeIn(220, 23, 39, 32);
    this.movement.setEnabled(true);
    this.interactions.setEnabled(true);
    this.persistProgress();
  }

  private enterMerebridgeWard(persist = true): void {
    if (this.profile === null || this.transitioningRegion) return;

    this.transitioningRegion = true;
    this.hud.closeChestStorage();
    this.currentRegion = "merebridge_ward";
    this.movement.setEnabled(false);
    this.interactions.setEnabled(false);
    this.hud.setInteractionPrompt(null);
    this.soundtrack.setCombatEncounter(false);
    this.soundtrack.setZone("exploration");
    if (persist) this.persistProgress();

    this.cameras.main.fadeOut(220, 23, 39, 32, (_camera: unknown, progress: number) => {
      if (progress < 1) return;
      this.scene.launch(MerebridgeWardScene.KEY, {
        hud: this.hud,
        gameAudio: this.gameAudio,
        soundtrack: this.soundtrack,
        profile: this.profile!,
        inventory: this.inventory,
        wallet: this.wallet,
        openedCaches: this.openedCaches,
        environment: this.environment,
        onSave: () => this.persistProgress(),
        onLeaveToMossvale: () => this.returnFromMerebridgeWard(),
      });
      this.scene.sleep();
    });
  }

  private enterMossvaleInn(): void {
    if (this.profile === null || this.transitioningRegion) return;
    this.transitioningRegion = true;
    this.hud.closeChestStorage();
    this.movement.setEnabled(false);
    this.interactions.setEnabled(false);
    this.hud.setInteractionPrompt(null);
    this.cameras.main.fadeOut(180, 24, 33, 30, (_camera: unknown, progress: number) => {
      if (progress < 1) return;
      this.scene.launch("merebridge-tavern-interior", {
        hud: this.hud,
        gameAudio: this.gameAudio,
        profile: this.profile!,
        storyChapter: this.storyChapter,
        inventory: this.inventory,
        wallet: this.wallet,
        onSave: () => this.persistProgress(),
        enableMossvaleStory: true,
        exitAction: "Exit to Mossvale",
        onReturn: () => {
          this.scene.stop("merebridge-tavern-interior");
          this.scene.wake();
          const returnPoint = { x: this.world.crookedLanternDoor.x, y: this.world.crookedLanternDoor.y + 13 };
          this.player.setPosition(returnPoint.x, returnPoint.y);
          const body = this.player.body;
          if (body instanceof Phaser.Physics.Arcade.Body) body.reset(returnPoint.x, returnPoint.y);
          this.cameras.main.setBounds(0, 0, this.world.width, this.world.height);
          this.cameras.main.setZoom(1.04);
          this.cameras.main.startFollow(this.player, true, 0.12, 0.12);
          this.transitioningRegion = false;
          this.movement.setEnabled(true);
          this.cameras.main.fadeIn(180, 24, 33, 30);
        },
      });
      this.scene.sleep();
    });
  }

  private async enterLowharbor(persist = true): Promise<void> {
    if (this.profile === null || this.transitioningRegion) return;
    if (!this.storyChapter.hasEvent("reported-counterweight-accord")) {
      this.hud.showNotice("The coast road opens after Noura records the Counterweight Accord.");
      return;
    }

    this.transitioningRegion = true;
    this.hud.closeChestStorage();
    this.movement.setEnabled(false);
    this.interactions.setEnabled(false);
    this.hud.setInteractionPrompt(null);
    const travel = await this.multiplayer.travelTo("lowharbor");
    if (!travel.accepted) {
      this.transitioningRegion = false;
      this.movement.setEnabled(true);
      this.interactions.setEnabled(true);
      this.hud.showNotice("The coast bus needs you beside the Mossvale stop before it can depart.");
      return;
    }
    this.currentRegion = "lowharbor";
    this.soundtrack.setCombatEncounter(false);
    this.soundtrack.setZone("lowharbor");
    this.gameAudio.enterLowharbor();
    if (persist) this.persistProgress();

    this.cameras.main.fadeOut(220, 30, 48, 53, (_camera: unknown, progress: number) => {
      if (progress < 1) return;
      this.scene.launch(LowharborScene.KEY, {
        hud: this.hud,
        gameAudio: this.gameAudio,
        soundtrack: this.soundtrack,
        profile: this.profile!,
        inventory: this.inventory,
        wallet: this.wallet,
        combatState: this.combatState,
        multiplayer: this.multiplayer,
        getEquippedCapeId: () => this.equippedCapeId,
        storyChapter: this.storyChapter,
        onSave: () => this.persistProgress(),
        onCustomizePersist: this.persistCustomization,
        onReturn: (position?: { readonly x: number; readonly y: number }) => this.returnFromLowharbor(position),
        onUnlockCrystalLantern: () => {
          if (!this.unlockedFurniture.includes("crystal_lantern")) {
            this.unlockedFurniture = [...this.unlockedFurniture, "crystal_lantern"];
            this.persistProgress();
          }
        },
      });
      this.scene.sleep();
    });
  }

  private returnFromLowharbor(position?: { readonly x: number; readonly y: number }): void {
    this.transitioningRegion = false;
    this.currentRegion = "mossvale";
    this.hud.setCustomizeCharacterHandler(() => this.openInGameCustomization());
    this.soundtrack.setCombatEncounter(false);
    this.soundtrack.setZone("village");
    const x = position?.x ?? MOSSVALE_COASTAL_STOP.x + 78;
    const y = position?.y ?? MOSSVALE_COASTAL_STOP.y + 20;
    this.player.setPosition(x, y);
    const body = this.player.body;
    if (body instanceof Phaser.Physics.Arcade.Body) body.reset(x, y);
    this.scene.wake();
    this.cameras.main.fadeIn(220, 30, 48, 53);
    this.movement.setEnabled(true);
    this.interactions.setEnabled(true);
    this.persistProgress();
  }

  private returnFromMerebridgeWard(): void {
    this.transitioningRegion = false;
    this.currentRegion = "mossvale";
    this.hud.setCustomizeCharacterHandler(() => this.openInGameCustomization());
    this.player.setPosition(230, 410);
    const body = this.player.body;
    if (body instanceof Phaser.Physics.Arcade.Body) body.reset(230, 410);
    this.scene.wake();
    this.cameras.main.fadeIn(220, 23, 39, 32);
    this.movement.setEnabled(true);
    this.interactions.setEnabled(true);
    this.persistProgress();
  }

  private pendingCopperStation: number | null = null;

  private async enterCopperLadle(stationIndex: number): Promise<void> {
    if (this.transitioningRegion || this.copperLadle.isActive || this.pendingCopperStation !== null) return;
    this.pendingCopperStation = stationIndex;
    const result = await this.multiplayer.claimCopperStation(stationIndex);
    this.pendingCopperStation = null;
    if (!result.accepted) {
      if (result.reason === "occupied") {
        this.hud.showNotice(`Station ${stationIndex + 1} is busy. Try another cook station.`);
      } else if (result.reason === "too_far") {
        this.hud.showNotice(`Move closer to station ${stationIndex + 1} to use it.`);
      } else {
        this.hud.showNotice(`Station ${stationIndex + 1} could not be claimed. Try again.`);
      }
      return;
    }
    if (this.transitioningRegion || this.copperLadle.isActive) {
      this.multiplayer.releaseCopperStation();
      return;
    }
    if (this.multiplayer.isConnected) {
      const sessionId = this.multiplayer.sessionId ?? "";
      this.copperLadle.openCompetitive(stationIndex, {
        ownSessionId: sessionId,
        ready: (ready) => this.multiplayer.readyForCopperMatch(ready),
        sendInput: (matchId, key) => this.multiplayer.sendCopperCookInput(matchId, key),
        rematch: () => this.multiplayer.requestCopperRematch(),
        sync: () => this.multiplayer.requestCopperSync(),
      });
    } else {
      this.copperLadle.open(stationIndex);
    }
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
      }
      enemy.applyRemoteState(state.x, state.y, state.hp, state.alive, state.engaged, state.phase);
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
    if (attack.targetId !== this.multiplayer.sessionId) return;
    this.combat.applyEnemyHitFeedback(attack.damage, { x: attack.x, y: attack.y }, attack.shieldAbsorbed ?? 0, attack.hpDamage ?? attack.damage);
  }

  private updateMultiplayerPlayers(
    players: readonly ConnectedPlayer[],
    ownSessionId: string,
  ): void {
    if (ownSessionId !== "") {
      const own = players.find((player) => player.sessionId === ownSessionId);
      if (own !== undefined) {
        const firstSnapshot = this.networkSpawnSession !== ownSessionId;
        const respawned = this.networkPlayerDead && !own.state.dead;
        if (firstSnapshot || respawned) {
          this.player.setPosition(own.state.x, own.state.y);
          const body = this.player.body;
          if (body instanceof Phaser.Physics.Arcade.Body) body.reset(own.state.x, own.state.y);
          this.networkSpawnSession = ownSessionId;
        }
        this.combatState.applyServerHealth(own.state.hp, own.state.maxHp, own.state.shield, own.state.maxShield);
        this.networkPlayerDead = own.state.dead;
        if (respawned && this.currentRegion !== "lowharbor") {
          this.hud.showNotice("You wake at your own cottage, with your belongings intact.");
        }
      }
    } else {
      this.networkSpawnSession = null;
      this.networkPlayerDead = false;
    }

    const seen = new Set<string>();
    for (const connected of players) {
      const region = connected.state.region ?? "mossvale";
      if (connected.sessionId === ownSessionId || region !== "mossvale") continue;
      seen.add(connected.sessionId);
      let remote = this.remotePlayers.get(connected.sessionId);
      if (remote === undefined) {
        const appearance = isPlayerAppearanceId(connected.state.appearanceId)
          ? connected.state.appearanceId
          : DEFAULT_APPEARANCE_ID;
        const sprite = new TemporaryExplorer(this, connected.state.x, connected.state.y, appearance);
        const body = sprite.body;
        if (body instanceof Phaser.Physics.Arcade.Body) {
          body.enable = false;
          body.setVelocity(0, 0);
        }
        const label = this.add.text(connected.state.x, connected.state.y - 57, connected.state.name, {
          fontFamily: "Georgia, serif", fontSize: "10px", color: "#f4e5c5",
          stroke: "#172720", strokeThickness: 3,
        }).setOrigin(0.5, 1).setDepth(connected.state.y + 60);
        remote = { sprite, label, snapshot: connected.state, stepTimerMs: 0 };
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

  private multiplayerJoinOptions(): {
    readonly homeSpawn: { readonly x: number; readonly y: number };
    readonly maxHp: number;
    readonly hp: number;
    readonly weaponId: import("../systems/WeaponDefinitions").WeaponId;
    readonly equippedCapeId: CapeId | null;
  } {
    const combat = this.combatState.getSnapshot();
    return {
      homeSpawn: { x: this.world.houseDoor.x, y: this.world.houseDoor.y + 24 },
      maxHp: combat.maxHp,
      hp: combat.hp,
      weaponId: combat.equippedWeaponId,
      equippedCapeId: this.equippedCapeId,
    };
  }

  private updateRemotePlayerPresentation(time: number, delta: number): void {
    const blend = 1 - Math.exp(-delta / 70);
    const obstacles = getRegionObstacles(this.currentRegion === "lowharbor" ? "lowharbor" : "mossvale");
    for (const remote of this.remotePlayers.values()) {
      // Snap (instead of lerping) when the straight path to the latest snapshot
      // crosses geometry, so remote players never visibly clip through walls.
      if (isSegmentBlocked(
        remote.sprite.x, remote.sprite.y,
        remote.snapshot.x, remote.snapshot.y,
        obstacles, PLAYER_BODY.halfWidth, PLAYER_BODY.halfHeight, PLAYER_BODY.centerOffsetY,
      )) {
        remote.sprite.x = remote.snapshot.x;
        remote.sprite.y = remote.snapshot.y;
      } else {
        remote.sprite.x = Phaser.Math.Linear(remote.sprite.x, remote.snapshot.x, blend);
        remote.sprite.y = Phaser.Math.Linear(remote.sprite.y, remote.snapshot.y, blend);
      }
      remote.sprite.showPose(remote.snapshot.facing, remote.snapshot.moving, false, time);
      remote.label.setPosition(remote.sprite.x, remote.sprite.y - 56).setDepth(remote.sprite.y + 60);
      if (!remote.snapshot.moving) {
        remote.stepTimerMs = Math.min(remote.stepTimerMs, 130);
        continue;
      }
      remote.stepTimerMs -= delta;
      if (remote.stepTimerMs <= 0) {
        const distance = Phaser.Math.Distance.Between(
          this.player.x,
          this.player.y,
          remote.sprite.x,
          remote.sprite.y,
        );
        const volume = Phaser.Math.Clamp(1 - distance / 440, 0, 0.32);
        this.gameAudio.playFootstep(getMossvaleSurfaceAt(remote.sprite.x, remote.sprite.y), false, volume);
        remote.stepTimerMs = 365;
      }
    }
  }

  private createStoryClueProp(
    key: string,
    x: number,
    y: number,
    variant: "folio" | "marker" | "whetstone",
  ): { x: number; y: number } {
    createPixelTexture(this, key, 16, 16, (ctx) => {
      if (variant === "folio") {
        // Weathered leather surveyor folio with brass clasp and tucked paper
        ctx.fillStyle = "#5c3b28";
        ctx.fillRect(3, 4, 10, 9);
        ctx.fillStyle = "#7a5138";
        ctx.fillRect(4, 5, 8, 7);
        ctx.fillStyle = "#e8dfc7";
        ctx.fillRect(5, 3, 5, 2);
        ctx.fillStyle = "#d9b359";
        ctx.fillRect(7, 8, 2, 2);
        return;
      }

      if (variant === "whetstone") {
        ctx.fillStyle = "rgba(24, 34, 28, 0.45)";
        ctx.fillRect(2, 12, 12, 3);
        ctx.fillStyle = "#353f45";
        ctx.fillRect(3, 6, 10, 6);
        ctx.fillStyle = "#76868c";
        ctx.fillRect(4, 5, 8, 5);
        ctx.fillStyle = "#c2d2cc";
        ctx.fillRect(5, 6, 5, 1);
        ctx.fillStyle = "#8f6240";
        ctx.fillRect(11, 8, 3, 2);
        return;
      }

      // Chipped boundary stone with a pale blue River Quartz vein
      ctx.fillStyle = "#596066";
      ctx.fillRect(4, 5, 8, 9);
      ctx.fillStyle = "#747d85";
      ctx.fillRect(5, 4, 6, 8);
      ctx.fillStyle = "#48b6e6";
      ctx.fillRect(7, 6, 2, 4);
      ctx.fillStyle = "#b8f0ff";
      ctx.fillRect(8, 7, 1, 2);
    });

    const sprite = this.add.image(x, y, key);
    sprite.setDepth(y);
    return { x, y };
  }

  private restoreStorageChests(records: readonly StoredChestData[]): void {
    for (const record of records) {
      if (record.location !== "world") continue;
      const chest = this.createStorageChest(record);
      this.storageChests.push(chest);
      this.interactions.addTarget(chest.interaction);
    }
  }

  private createStorageChest(record: StoredChestData): RuntimeStorageChest {
    const inventory = new Inventory(STORAGE_CHEST_CAPACITY);
    inventory.restore(record.slots);
    const sprite = this.add.image(record.x, record.y, "storage-chest-closed")
      .setOrigin(0.5, 1)
      .setScale(0.09)
      .setDepth(record.y);
    const blocker = this.add.rectangle(record.x, record.y - 6, 28, 12, 0, 0).setVisible(false);
    this.physics.add.existing(blocker, true);
    this.world.blockers.add(blocker);
    const chest: RuntimeStorageChest = {
      ...record,
      inventory,
      sprite,
      blocker,
      interaction: {
        position: { x: record.x, y: record.y },
        action: "Open trail chest",
        priority: 3,
        interact: () => this.openStorageChest(chest),
      },
    };
    return chest;
  }

  private openStorageChest(chest: RuntimeStorageChest): void {
    chest.sprite.setTexture("storage-chest-open");
    this.gameAudio.playContainer();
    this.hud.openChestStorage(chest.inventory, () => {
      if (chest.sprite.active) chest.sprite.setTexture("storage-chest-closed");
      this.persistProgress();
    }, () => {
      if (this.equippedToolId !== "explorer_pick" ||
        !this.inventory.getSnapshot().slots.some((slot) => slot?.itemId === "explorer_pick")) {
        this.hud.showNotice("Equip your Ironwood Pickaxe before breaking this chest.");
        return false;
      }
      const record: StoredChestData = {
        id: chest.id,
        x: chest.x,
        y: chest.y,
        slots: chest.inventory.getSnapshot().slots,
        location: "carried",
      };
      const recovered = this.inventory.addInstance("storage_chest", chest.id, () => {
        this.portableStorageChests = [...this.portableStorageChests, record];
        this.interactions.removeTarget(chest.interaction);
        this.world.blockers.remove(chest.blocker, true, true);
        chest.sprite.destroy();
        const chestIndex = this.storageChests.indexOf(chest);
        if (chestIndex >= 0) this.storageChests.splice(chestIndex, 1);
      });
      if (!recovered.ok) {
        this.hud.showNotice(recovered.reason === "full"
          ? "Your pack is full. The chest remains safely in place."
          : "This chest is already carried in your pack.");
        return false;
      }
      this.gameAudio.playMine();
      this.gameAudio.playContainer();
      this.hud.showNotice("Chest recovered with every stored item intact.");
      return true;
    });
  }

  private beginChestPlacement(slotIndex: number): void {
    if (this.chestPlacementPreview !== null) this.cancelChestPlacement();
    if (this.storageChests.length >= MAX_PLACED_STORAGE_CHESTS) {
      this.hud.showNotice(`You can place up to ${MAX_PLACED_STORAGE_CHESTS} trail chests.`);
      return;
    }
    const stack = this.inventory.getSnapshot().slots[slotIndex];
    if (stack?.itemId !== "storage_chest") return;
    const marker = this.add.rectangle(0, 0, 28, 12, 0x7dda9d, 0.25)
      .setStrokeStyle(2, 0x9bebb3, 0.9)
      .setDepth(2);
    const sprite = this.add.image(0, 0, "storage-chest-closed")
      .setOrigin(0.5, 1)
      .setScale(0.09)
      .setAlpha(0.58)
      .setDepth(3);
    this.chestPlacementPreview = { slotIndex, sprite, marker, x: 0, y: 0, valid: false };
    this.hud.setChestPlacementActive(true);
    this.updateChestPlacementPreview(this.input.activePointer);
    this.hud.showNotice("Place the chest on clear ground with a click. Press Esc to cancel.");
  }

  private updateChestPlacementPreview(pointer: Phaser.Input.Pointer): void {
    const preview = this.chestPlacementPreview;
    if (preview === null) return;
    const worldPointer = pointer.positionToCamera(this.cameras.main);
    if (!(worldPointer instanceof Phaser.Math.Vector2)) return;
    const x = Math.round(worldPointer.x / 16) * 16;
    const y = Math.round(worldPointer.y / 16) * 16;
    preview.x = x;
    preview.y = y;
    preview.valid = this.isValidChestPlacement(x, y);
    preview.marker.setPosition(x, y - 6)
      .setFillStyle(preview.valid ? 0x7dda9d : 0xf06d67, 0.25)
      .setStrokeStyle(2, preview.valid ? 0x9bebb3 : 0xff9e8d, 0.9)
      .setDepth(y - 2);
    preview.sprite.setPosition(x, y).setDepth(y + 1)
      .setTint(preview.valid ? 0xffffff : 0xff7777)
      .setAlpha(preview.valid ? 0.58 : 0.36);
  }

  private isValidChestPlacement(x: number, y: number): boolean {
    const footprint = new Phaser.Geom.Rectangle(x - 14, y - 12, 28, 12);
    if (footprint.left < 0 || footprint.right > this.world.width || footprint.top < 0 || footprint.bottom > this.world.height) return false;
    if (Phaser.Math.Distance.Between(x, y - 6, this.player.x, this.player.y) < 20) return false;
    for (const remote of this.remotePlayers.values()) {
      if (Phaser.Math.Distance.Between(x, y - 6, remote.sprite.x, remote.sprite.y) < 20) return false;
    }
    const bodies = this.physics.world.staticBodies.entries;
    if (bodies.some((body) => body.enable && !body.checkCollision.none &&
      Phaser.Geom.Intersects.RectangleToRectangle(
        footprint,
        new Phaser.Geom.Rectangle(body.x, body.y, body.width, body.height),
      ))) {
      return false;
    }
    return !this.storageChests.some((chest) =>
      Math.abs(chest.x - x) < 28 && Math.abs(chest.y - y) < 12);
  }

  private readonly handleChestPlacementPointerDown = (pointer: Phaser.Input.Pointer): void => {
    const preview = this.chestPlacementPreview;
    if (preview === null) return;
    if (pointer.rightButtonDown()) {
      this.cancelChestPlacement();
      return;
    }
    if (!pointer.leftButtonDown()) return;
    this.updateChestPlacementPreview(pointer);
    if (!preview.valid) {
      this.hud.showNotice("That spot is blocked. Choose open ground for the chest.");
      return;
    }
    const stack = this.inventory.getSnapshot().slots[preview.slotIndex];
    if (stack?.itemId !== "storage_chest") {
      this.hud.showNotice("The chest is no longer in that inventory slot.");
      this.cancelChestPlacement();
      return;
    }
    const carriedRecord = stack.instanceId === undefined
      ? undefined
      : this.portableStorageChests.find((record) => record.id === stack.instanceId);
    if (stack.instanceId !== undefined && carriedRecord === undefined) {
      this.hud.showNotice("This chest's saved contents could not be found; it has been left in your pack.");
      this.cancelChestPlacement();
      return;
    }
    const id = carriedRecord?.id ?? `chest-${globalThis.crypto.randomUUID().replace(/-/g, "")}`;
    const chest = this.createStorageChest({
      ...(carriedRecord ?? { id, x: preview.x, y: preview.y, slots: [] }),
      id,
      x: preview.x,
      y: preview.y,
      location: "world",
    });
    this.storageChests.push(chest);
    this.interactions.addTarget(chest.interaction);
    if (carriedRecord !== undefined) {
      this.portableStorageChests = this.portableStorageChests.filter((record) => record.id !== id);
    }
    const removed = stack.instanceId === undefined
      ? this.inventory.removeFromSlot(preview.slotIndex, 1)
      : { ok: this.inventory.removeInstance("storage_chest", stack.instanceId) };
    if (!removed.ok) {
      this.interactions.removeTarget(chest.interaction);
      this.storageChests.pop();
      chest.sprite.destroy();
      chest.blocker.destroy();
      if (carriedRecord !== undefined) this.portableStorageChests.push(carriedRecord);
      this.hud.showNotice("The chest could not be placed because its inventory item changed.");
      this.cancelChestPlacement();
      return;
    }
    this.cancelChestPlacement();
    this.gameAudio.playContainer();
    this.persistProgress();
    this.hud.showNotice("Trail chest placed. Its 24 storage slots are saved with your world.");
  };

  private cancelChestPlacement(): void {
    const preview = this.chestPlacementPreview;
    if (preview === null) return;
    this.chestPlacementPreview = null;
    preview.sprite.destroy();
    preview.marker.destroy();
    this.hud?.setChestPlacementActive(false);
  }

  private persistProgress(): void {
    if (this.profile === null || !this.inventory || !this.combatState) {
      return;
    }

    const combatSnap = this.combatState.getSnapshot();
    const inventorySnapshot = this.inventory.getSnapshot();
    saveGame(window.localStorage, {
      version: 1,
      profile: this.profile,
      storyEvents: this.storyChapter.getEvents(),
      inventoryStacks: inventorySnapshot.stacks,
      inventorySlots: inventorySnapshot.slots,
      equippedWeaponId: combatSnap.equippedWeaponId,
      weaponMastery: combatSnap.weaponMastery,
      equippedCapeId: this.equippedCapeId,
      ownedCapeIds: this.ownedCapeIds,
      ownedAppearanceIds: this.ownedAppearanceIds,
      equippedToolId: this.equippedToolId,
      hp: combatSnap.hp,
      maxHp: combatSnap.maxHp,
      openedCaches: Array.from(this.openedCaches),
      waystoneInspected: this.waystoneInspected,
      unlockedRegions: ["mossvale", "whispering_hollow", "merebridge_ward", ...(this.storyChapter.hasEvent("defeated-hollow-chief") ? ["echoing_depths" as const] : []), ...(this.storyChapter.hasEvent("heard-lowharbor-invitation") ? ["lowharbor" as const] : [])],
      currentRegion: this.currentRegion,
      playerPosition: {
        x: Math.round(this.player.x),
        y: Math.round(this.player.y),
      },
      timeMinutes: this.environment.currentMinutes,
      houseFurniture: this.houseFurniture,
      unlockedFurniture: this.unlockedFurniture,
      coins: this.wallet.getSnapshot().balance,
      claimedRewardIds: this.wallet.claimedRewardIds,
      storageChests: [
        ...this.storageChests.map((chest) => ({
          id: chest.id,
          x: chest.x,
          y: chest.y,
          slots: chest.inventory.getSnapshot().slots,
          location: "world" as const,
        })),
        ...this.houseStorageChests,
        ...this.portableStorageChests,
      ],
    });
  }

  private readonly handleNewGame = (): void => {
    const accepted = window.confirm(
      "Start a new character? This replaces your existing Mossvale progress, including inventory, equipment, quests, and house furnishings.",
    );
    if (!accepted) return;
    this.hud?.closeMainMenu();
    clearSaveGame(window.localStorage);
    window.sessionStorage.removeItem(CHARACTER_PROFILE_STORAGE_KEY);
    window.location.reload();
  };

  private handleShutdown(): void {
    this.hud?.closeChestStorage(false);
    this.cancelChestPlacement();
    this.copperLadle?.close();
    this.copperUnsubscribers.forEach((unsubscribe) => unsubscribe());
    this.copperUnsubscribers.length = 0;
    this.enemyUnsubscribers.forEach((unsubscribe) => unsubscribe());
    this.enemyUnsubscribers.length = 0;
    if (this.remoteEnemiesInitialized) {
      for (const enemy of this.enemies) {
        if (this.remoteEnemyRegions.has(enemy.spawn.id)) enemy.dispose();
      }
      this.remoteEnemyRegions.clear();
    }
    this.multiplayer?.dispose();
    this.multiplayerPanel?.destroy();
    this.remotePlayers.forEach((remote) => {
      remote.sprite.destroy();
      remote.label.destroy();
    });
    this.remotePlayers.clear();
    this.persistProgress();
    this.autosaveTimer?.remove(false);
    this.storyUnsubscribe?.();
    this.storyUnsubscribe = null;
    this.combatUnsubscribe?.();
    this.combatUnsubscribe = null;
    this.envUnsubscribe?.();
    this.envUnsubscribe = null;
    this.inventoryUnsubscribe?.();
    this.inventoryUnsubscribe = null;
    this.walletUnsubscribe?.();
    this.walletUnsubscribe = null;
    this.combat.destroy();
    this.chatter.destroy();
    this.weatherOverlay.destroy();
    this.introTimer?.remove(false);
    this.input.off(
      Phaser.Input.Events.POINTER_DOWN,
      this.handleAudioGesture,
      this,
    );
    this.input.off(
      Phaser.Input.Events.POINTER_DOWN,
      this.dismissLocationIntroduction,
      this,
    );
    this.input.keyboard?.off("keydown", this.handleAudioGesture, this);
    this.input.off(Phaser.Input.Events.POINTER_MOVE, this.updateChestPlacementPreview, this);
    this.input.off(Phaser.Input.Events.POINTER_DOWN, this.handleChestPlacementPointerDown, this);
    this.input.keyboard?.off(
      "keydown",
      this.handleIntroductionKeydown,
      this,
    );
    this.interactions.destroy();
    this.gathering.destroy();
    this.moments.destroy();
    this.hud.destroy();
    this.soundtrack.dispose();
    this.gameAudio.dispose();
  }
}
