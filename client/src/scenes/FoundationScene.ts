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
import {
  CHARACTER_PROFILE_STORAGE_KEY,
  DEFAULT_APPEARANCE_ID,
  loadCharacterProfile,
  saveCharacterProfile,
  type CharacterProfile,
  type PlayerAppearanceId,
} from "../systems/CharacterProfile";
import { CombatController } from "../systems/CombatController";
import { PlayerCombatState } from "../systems/CombatMath";
import { GatheringSystem } from "../systems/GatheringSystem";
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
import { registerItemIcons } from "../ui/ItemIconRegistry";
import { PlayerMovement } from "../systems/PlayerMovement";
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
import { HouseInteriorScene } from "./HouseInteriorScene";
import { WhisperingHollowScene } from "./WhisperingHollowScene";

const MOSSVALE_TRACKS = createMossvaleTracks(import.meta.env.BASE_URL);

export class FoundationScene extends Phaser.Scene {
  private static locationIntroductionShown = false;

  private movement!: PlayerMovement;
  private interactions!: InteractionSystem;
  private gathering!: GatheringSystem;
  private inventory!: Inventory;
  private combatState!: PlayerCombatState;
  private combat!: CombatController;
  private environment!: WorldEnvironmentSystem;
  private weatherOverlay!: WeatherOverlay;
  private enemies: EnemyEntity[] = [];
  private ambientNpcs: AmbientNpc[] = [];
  private combatUnsubscribe: (() => void) | null = null;
  private envUnsubscribe: (() => void) | null = null;
  private inventoryUnsubscribe: (() => void) | null = null;
  private autosaveTimer: Phaser.Time.TimerEvent | null = null;
  private waystoneInspected = false;
  private seamWedged = false;
  private transitioningRegion = false;
  private currentRegion: RegionId = "mossvale";
  private readonly openedCaches = new Set<string>();
  private houseFurniture: PlacedFurnitureItem[] = [];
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
  private playerNameplate!: CharacterNameplate;
  private bridgeKeeper!: BridgeKeeper;
  private noura!: StoryNpc;
  private pella!: StoryNpc;
  private world!: ReturnType<typeof createMossvaleWorld>;
  private storyChapter!: StoryChapter;
  private profile: CharacterProfile | null = null;
  private storyUnsubscribe: (() => void) | null = null;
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
    this.profile = saved?.profile ?? loadCharacterProfile(window.sessionStorage);
    this.storyChapter = new StoryChapter();
    if (saved !== null) {
      this.storyChapter.restoreEvents(saved.storyEvents);
      this.waystoneInspected = saved.waystoneInspected;
      saved.openedCaches.forEach((id) => this.openedCaches.add(id));
      this.houseFurniture = [...saved.houseFurniture];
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
    if (saved !== null && saved.inventoryStacks.length > 0) {
      saved.inventoryStacks.forEach((stack) => {
        this.inventory.add(stack.itemId, stack.quantity);
      });
    } else {
      this.inventory.add("ashwood_staff", 1);
    }

    this.combatState = new PlayerCombatState(saved?.maxHp ?? 100);
    if (saved !== null) {
      this.combatState.equipWeapon(saved.equippedWeaponId);
      const missingHp = this.combatState.maxHp - saved.hp;
      if (missingHp > 0) {
        this.combatState.takeDamage(missingHp, -10_000, 0);
      }
    }

    this.environment = new WorldEnvironmentSystem(saved?.timeMinutes ?? 510);
    this.weatherOverlay = new WeatherOverlay(this);
    this.environmentMotion = world.motion;
    const spawnPos = saved?.playerPosition ?? { x: 600, y: 510 };
    this.player = new TemporaryExplorer(
      this,
      spawnPos.x,
      spawnPos.y,
      this.profile?.appearanceId ?? DEFAULT_APPEARANCE_ID,
    );
    this.player.setVisible(this.profile !== null);
    this.playerNameplate = new CharacterNameplate(
      this,
      this.player,
      this.profile?.name ?? "Traveler",
    );
    this.playerNameplate.setVisible(this.profile !== null);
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
    const initialPhase = this.environment.getSnapshot().phase;
    this.pella.syncToPhase(initialPhase);
    this.ambientNpcs.forEach((npc) => npc.syncToPhase(initialPhase));
    this.autosaveTimer = this.time.addEvent({
      delay: 15_000,
      loop: true,
      callback: () => this.persistProgress(),
    });
    this.enemies = world.enemySpawns.map((spawn) => {
      const enemy = new EnemyEntity(this, spawn);
      this.physics.add.collider(enemy, world.blockers);
      return enemy;
    });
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
    );
    this.hud.setCombatHandlers(
      (weaponId) => this.combatState.equipWeapon(weaponId),
      (itemId) => this.combat.useHerbalSalve(itemId),
      (itemId) => {
        if (itemId === "waystone_charm") {
          this.combatState.setMaxHp(130);
          this.hud.showNotice("Waystone Charm attuned! Max health increased to 130.");
        }
      },
    );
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
            1338,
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
                "A salt-creased field book stamped 'Ivo Merrick, Boundary Surveyor'. Its final entry reads: 'Tavi marked my crossing at dusk, yet the bridge mile came up short by forty paces.'",
                "Tucked inside the back cover is a torn ledger sheet in Tavi's neat hand—dated the night the western road looped back on itself.",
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
                    "You brace the gap with a Creekstone from your pack. The blue hum drops an octave—the western counterweight is steadier, though the eastern Cairn still answers.",
                  ]
                : [
                    "Fresh pickaxe scars cut across an old surveyor's glyph. Raw River Quartz protrudes from the fracture, humming faintly in time with the creek.",
                    "Every shard chipped out of this counterweight makes the valley's folded mile slip—and sends tremors straight east into Whispering Hollow. (Carry 1 Creekstone to brace the crack.)",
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
          position: world.eastPassExit,
          action: "Enter Whispering Hollow",
          priority: 3,
          interact: () => this.enterWhisperingHollow(),
        },
        ...this.ambientNpcs.map((npc) => ({
          position: npc,
          action: `Speak with ${npc.config.name}`,
          priority: 1,
          interact: () => {
            if (
              npc.config.id === "bram" &&
              !this.storyChapter.hasEvent("met-bram")
            ) {
              this.storyChapter.record("met-bram");
              this.gameAudio.playCharacterVoice("bram");
              this.persistProgress();
            } else if (
              npc.config.id === "jessie" &&
              !this.storyChapter.hasEvent("met-jessie")
            ) {
              this.storyChapter.record("met-jessie");
              this.gameAudio.playCharacterVoice("jessie");
              this.persistProgress();
            }
            this.openDialogue(
              npc.config.name,
              getAmbientNpcDialogue(npc.config.id, this.storyChapter),
              () => {
                if (
                  npc.config.id === "bram" &&
                  this.storyChapter.hasEvent("read-cairn-inscription")
                ) {
                  const wasComplete = this.storyChapter.getSnapshot().complete;
                  this.storyChapter.record("resolved-bram-forge");
                  if (!wasComplete && this.storyChapter.getSnapshot().complete) {
                    this.hud.showNotice(
                      "Chapter 2 Complete: The Ledger of Borrowed Miles!",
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
            this.openedCaches.add(cache.id);
            cache.visual.setAlpha(0.45);
            this.gameAudio.playPickup();
            const labels = cache.items.map((entry) => {
              this.inventory.add(entry.itemId, entry.quantity);
              return `+${entry.quantity} ${getItemDefinition(entry.itemId).name}`;
            });
            this.hud.showNotice(`Supply cache: ${labels.join(", ")}`);
          },
        })),
        ...this.moments.interactionTargets,
        ...this.gathering.interactionTargets,
      ],
      (prompt) => this.hud.setInteractionPrompt(prompt),
      () => this.gameAudio.playInteraction(),
    );

    this.input.on(
      Phaser.Input.Events.POINTER_DOWN,
      this.handleAudioGesture,
      this,
    );
    this.input.keyboard?.on("keydown", this.handleAudioGesture, this);

    if (this.profile === null) {
      this.hud.showCharacterCreator(
        null,
        (appearanceId) => getExplorerPreviewCanvas(this, appearanceId),
        (appearanceId) => this.player.setAppearance(appearanceId),
        this.completeCharacterCreation,
      );
    } else {
      this.beginLocationIntroduction();
    }

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.handleShutdown, this);
  }

  override update(time: number, delta: number): void {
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
    const glowAlpha =
      envSnapshot.phase === "Night"
        ? 0.65
        : envSnapshot.phase === "Evening"
          ? 0.38
          : 0;
    this.world.nightGlows.forEach((glow) => glow.setAlpha(glowAlpha));
    this.environmentMotion.update(time);
    this.bridgeKeeper.update();
    this.playerNameplate.update();
    this.noura.update();
    this.pella.update(envSnapshot.phase);
    this.ambientNpcs.forEach((npc) => npc.updateRoutine(time, envSnapshot.phase));
    this.moments.update(time);
    const inputEnabled =
      !this.transitioningRegion &&
      !this.introductionActive &&
      !this.hud.isInputCaptured;
    this.movement.setEnabled(inputEnabled);
    this.interactions.setEnabled(inputEnabled);
    this.combat.setEnabled(inputEnabled);
    if (!this.combat.isKnockbackActive) {
      this.movement.update(time);
    }
    this.gameAudio.updateFootsteps(
      delta,
      this.movement.isMoving && !this.combat.isKnockbackActive,
      this.movement.isSprinting,
      getMossvaleSurfaceAt(this.player.x, this.player.y),
    );
    this.combat.update(time);
    const encounterZone = this.combat.activeEncounterZone;
    this.soundtrack.setCombatEncounter(encounterZone !== null, encounterZone ?? "combat");
    this.interactions.update();

    if (
      inputEnabled &&
      this.player.x >= 2495 &&
      this.player.y >= 325 &&
      this.player.y <= 435
    ) {
      this.enterWhisperingHollow();
    }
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
  ): void => {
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
    this.player.setAppearance(profile.appearanceId);
    this.playerNameplate.setCharacterName(profile.name);
    this.player.setVisible(true);
    this.playerNameplate.setVisible(true);
    this.hud.closeCharacterCreator();
    this.persistProgress();
    this.beginLocationIntroduction();
  };

  private readonly updateStoryState = (): void => {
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
    if (!this.storyChapter.hasEvent("met-tavi")) {
      this.storyChapter.record("met-tavi");
      this.gameAudio.playCharacterVoice("tavi");
      this.persistProgress();
    }
    this.openDialogue(entry.speaker, entry.lines, () => {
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
    const newlyReported =
      this.storyChapter.hasEvent("inspected-ancient-waystone") &&
      !this.storyChapter.hasEvent("reported-to-noura");
    this.openDialogue(entry.speaker, entry.lines, () => {
      this.storyChapter.record("met-noura");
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
    });
  };

  private readonly readTrailSign = (): void => {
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
          "The Ruin Warden nearby carries a matching carved seal—defeat it to unlock what this stone remembers.",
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
    this.combatState.respawn(this.time.now);
    const body = this.player.body;
    if (body instanceof Phaser.Physics.Arcade.Body) {
      body.reset(600, 510);
    } else {
      this.player.setPosition(600, 510);
    }
    this.hud.showNotice(
      "Tavi helped you back to Mossvale. Rest at the cottage or brew a salve.",
    );
  };

  private readonly inspectReturningRoad = (): void => {
    this.openDialogue(
      "Old Grove Anchor Stone",
      [
        "The paired cuts meet at a weathered boundary pillar—and driven beside its base is a brass-topped survey stake wrapped in red chalk.",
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

  private enterWhisperingHollow(): void {
    if (this.profile === null || this.transitioningRegion) {
      return;
    }

    this.transitioningRegion = true;
    this.currentRegion = "whispering_hollow";
    this.movement.setEnabled(false);
    this.interactions.setEnabled(false);
    this.hud.setInteractionPrompt(null);
    this.soundtrack.setCombatEncounter(false);
    this.soundtrack.setZone("mystery");
    this.persistProgress();

    this.cameras.main.fadeOut(220, 23, 39, 32, (_cam: unknown, progress: number) => {
      if (progress >= 1) {
        this.scene.launch(WhisperingHollowScene.KEY, {
          hud: this.hud,
          gameAudio: this.gameAudio,
          soundtrack: this.soundtrack,
          profile: this.profile!,
          inventory: this.inventory,
          combatState: this.combatState,
          storyChapter: this.storyChapter,
          environment: this.environment,
          onUnlockCrystalLantern: () => {
            if (!this.unlockedFurniture.includes("crystal_lantern")) {
              this.unlockedFurniture = [
                ...this.unlockedFurniture,
                "crystal_lantern",
              ];
            }
          },
          onSave: () => this.persistProgress(),
          onLeaveToMossvale: () => this.returnFromWhisperingHollow(),
        });
        this.scene.sleep();
      }
    });
  }

  private returnFromWhisperingHollow(): void {
    this.transitioningRegion = false;
    this.currentRegion = "mossvale";
    this.player.setPosition(2425, 380);
    const body = this.player.body;
    if (body instanceof Phaser.Physics.Arcade.Body) {
      body.reset(2425, 380);
    }
    this.scene.wake();
    this.cameras.main.fadeIn(220, 23, 39, 32);
    this.movement.setEnabled(true);
    this.interactions.setEnabled(true);
    this.persistProgress();
  }

  private createStoryClueProp(
    key: string,
    x: number,
    y: number,
    variant: "folio" | "marker",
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

  private persistProgress(): void {
    if (this.profile === null || !this.inventory || !this.combatState) {
      return;
    }

    const combatSnap = this.combatState.getSnapshot();
    saveGame(window.localStorage, {
      version: 1,
      profile: this.profile,
      storyEvents: this.storyChapter.getEvents(),
      inventoryStacks: this.inventory.getSnapshot().stacks,
      equippedWeaponId: combatSnap.equippedWeaponId,
      hp: combatSnap.hp,
      maxHp: combatSnap.maxHp,
      openedCaches: Array.from(this.openedCaches),
      waystoneInspected: this.waystoneInspected,
      unlockedRegions: ["mossvale", "whispering_hollow"],
      currentRegion: this.currentRegion,
      playerPosition: {
        x: Math.round(this.player.x),
        y: Math.round(this.player.y),
      },
      timeMinutes: this.environment.currentMinutes,
      houseFurniture: this.houseFurniture,
      unlockedFurniture: this.unlockedFurniture,
    });
  }

  private readonly handleNewGame = (): void => {
    clearSaveGame(window.localStorage);
    window.sessionStorage.removeItem(CHARACTER_PROFILE_STORAGE_KEY);
    window.location.reload();
  };

  private handleShutdown(): void {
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
    this.combat.destroy();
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
