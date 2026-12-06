import Phaser from "phaser";

import { GameAudioController } from "../audio/GameAudioController";
import { SoundtrackController } from "../audio/SoundtrackController";
import { CharacterNameplate } from "../entities/CharacterNameplate";
import { EnemyEntity } from "../entities/EnemyEntity";
import { TemporaryExplorer } from "../entities/TemporaryExplorer";
import {
  isCharacterProfile,
  type CharacterProfile,
  type PlayerAppearanceId,
} from "../systems/CharacterProfile";
import { CombatController, HEAL_INTENT_COOLDOWN_MS } from "../systems/CombatController";
import { FootstepEffects } from "../systems/FootstepEffects";
import { PlayerCombatState } from "../systems/CombatMath";
import { CurrencyWallet } from "../systems/EconomySystem";
import { capeIdFromId, type CapeId } from "../systems/CosmeticDefinitions";
import { EnvironmentMotion } from "../systems/EnvironmentMotion";
import { GatheringSystem, type GatherableResource } from "../systems/GatheringSystem";
import { InteractionSystem } from "../systems/InteractionSystem";
import { Inventory } from "../systems/Inventory";
import { getItemDefinition, type ItemId } from "../systems/ItemDefinitions";
import { PlayerMovement } from "../systems/PlayerMovement";
import { MultiplayerSession, type ConnectedPlayer } from "../systems/MultiplayerSession";
import { DEFAULT_APPEARANCE_ID, isPlayerAppearanceId } from "../systems/CharacterProfile";
import { openInGameCustomization } from "../systems/InGameCustomization";
import type {
  EnemyAttackMessage,
  EnemyHitMessage,
  EnemySnapshotMessage,
} from "../../../shared/src/enemies.js";
import { StoryChapter } from "../systems/StoryChapter";
import { WorldEnvironmentSystem } from "../systems/WorldEnvironmentSystem";
import { GameHud } from "../ui/GameHud";
import { WeatherOverlay } from "../world/WeatherOverlay";
import { EchoingDepthsScene } from "./EchoingDepthsScene";
import type { RegionId } from "../systems/SaveSystem";
import { createPixelTexture } from "../world/pixelArt";
import type { EnemySpawnPoint } from "../world/MossvaleWorld";

export interface WhisperingHollowLaunchData {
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
  readonly onUnlockCrystalLantern: () => void;
  readonly onSave: () => void;
  readonly onCustomizePersist: (appearanceId: PlayerAppearanceId, capeId: CapeId | null) => void;
  readonly onLeaveToMossvale: (x?: number, y?: number) => void;
  readonly onRegionChanged: (region: RegionId) => void;
  readonly multiplayer: MultiplayerSession;
  readonly ownSessionId: string;
  readonly spawn?: { readonly x: number; readonly y: number };
  readonly startInEchoingDepths?: boolean;
}

function isLaunchData(value: unknown): value is WhisperingHollowLaunchData {
  return (
    typeof value === "object" &&
    value !== null &&
    "hud" in value &&
    value.hud instanceof GameHud &&
    "profile" in value &&
    "wallet" in value &&
    value.wallet instanceof CurrencyWallet &&
    "storyChapter" in value &&
    value.storyChapter instanceof StoryChapter &&
    "onRegionChanged" in value &&
    typeof value.onRegionChanged === "function" &&
    "openedCaches" in value &&
    value.openedCaches instanceof Set &&
    isCharacterProfile(value.profile)
  );
}

const WORLD_WIDTH = 1280;
const WORLD_HEIGHT = 832;

export class WhisperingHollowScene extends Phaser.Scene {
  static readonly KEY = "whispering-hollow";

  private launchData!: WhisperingHollowLaunchData;
  private player!: TemporaryExplorer;
  private playerNameplate!: CharacterNameplate;
  private movement!: PlayerMovement;
  private interactions!: InteractionSystem;
  private gathering!: GatheringSystem;
  private combat!: CombatController;
  private lastHealIntentAt = -Infinity;
  private weatherOverlay!: WeatherOverlay;
  private motion!: EnvironmentMotion;
  private enemies: EnemyEntity[] = [];
  private blockers!: Phaser.Physics.Arcade.StaticGroup;
  private readonly remotePlayers = new Map<string, {
    readonly sprite: TemporaryExplorer;
    readonly label: Phaser.GameObjects.Text;
    snapshot: ConnectedPlayer["state"];
    stepTimerMs: number;
  }>();
  private unsubscribePlayers: (() => void) | null = null;
  private readonly enemyUnsubscribers: (() => void)[] = [];
  private readonly remoteEnemyRegions = new Map<string, string>();
  private remoteEnemiesInitialized = false;
  private currentRegion: RegionId = "whispering_hollow";
  private footstepEffects!: FootstepEffects;
  private transitioning = false;
  private bossDefeatedRecorded = false;
  private gromtharChallenged = false;
  private gromtharMidBeatShown = false;

  constructor() {
    super(WhisperingHollowScene.KEY);
  }

  create(data?: unknown): void {
    if (!isLaunchData(data)) {
      throw new Error("Whispering Hollow requires launch data.");
    }

    this.launchData = data;
    this.transitioning = false;
    this.bossDefeatedRecorded = data.storyChapter.hasEvent("defeated-hollow-chief");
    this.gromtharChallenged = this.bossDefeatedRecorded;
    this.createGround();

    this.blockers = this.physics.add.staticGroup();
    this.motion = new EnvironmentMotion();
    this.buildEnvironment(this.blockers);
    this.createDepthsGate();

    this.physics.world.setBounds(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    const spawn = data.spawn ?? { x: 78, y: 420 };
    this.player = new TemporaryExplorer(
      this,
      spawn.x,
      spawn.y,
      data.profile.appearanceId,
    );
    this.player.setEquipment(data.combatState.weaponId, data.getEquippedCapeId());
    data.hud.setCustomizeCharacterHandler(() => openInGameCustomization({
      scene: this,
      hud: data.hud,
      player: this.player,
      profile: data.profile,
      getWeaponId: () => data.combatState.weaponId,
      getEquippedCapeId: () => data.getEquippedCapeId(),
      onPersist: data.onCustomizePersist,
    }));
    this.events.on(Phaser.Scenes.Events.RESUME, () => {
      const d = this.launchData;
      d.hud.setCustomizeCharacterHandler(() => openInGameCustomization({
        scene: this, hud: d.hud, player: this.player, profile: d.profile,
        getWeaponId: () => d.combatState.weaponId,
        getEquippedCapeId: () => d.getEquippedCapeId(),
        onPersist: d.onCustomizePersist,
      }));
    });
    this.playerNameplate = new CharacterNameplate(
      this,
      this.player,
      data.profile.name,
    );
    this.physics.add.collider(this.player, this.blockers);

    const camera = this.cameras.main;
    camera.setBounds(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    camera.setZoom(1.04);
    camera.startFollow(this.player, true, 0.12, 0.12);
    camera.setRoundPixels(true);
    camera.fadeIn(240, 23, 39, 32);

    this.movement = new PlayerMovement(this, this.player);
    this.footstepEffects = new FootstepEffects(this);
    this.weatherOverlay = new WeatherOverlay(this);

    const gatherNodes = this.createGatherNodes();
    this.gathering = new GatheringSystem(
      this,
      data.inventory,
      gatherNodes,
      (msg) => {
        data.hud.showNotice(msg);
        data.onSave();
      },
      (itemId) => {
        if (itemId === "creekstone" || itemId === "creek_crystal") {
          data.gameAudio.playMine();
        } else {
          data.gameAudio.playHarvest();
        }
      },
    );

    const enemySpawns: EnemySpawnPoint[] = [
      { id: "hollow-raider-1", kind: "orc_raider", x: 470, y: 410 },
      { id: "hollow-rogue-1", kind: "orc_rogue", x: 640, y: 245 },
      { id: "hollow-raider-2", kind: "orc_raider", x: 760, y: 470 },
      { id: "hollow-mage-1", kind: "mage", x: 780, y: 295 },
      { id: "hollow-mage-2", kind: "mage", x: 960, y: 510 },
      { id: "hollow-warrior-1", kind: "orc_warrior", x: 1080, y: 390 },
      { id: "hollow-boss-gromthar", kind: "hollow_overlord", x: 1040, y: 645 },
    ];
    if (
      data.storyChapter.hasEvent("heard-counterweight-plan") &&
      !data.storyChapter.hasEvent("defeated-counterweight-sentinel")
    ) {
      enemySpawns.push({ id: "hollow-counterweight-sentinel", kind: "warden", x: 1125, y: 545 });
    }
    this.enemies = enemySpawns.map((spawn) => new EnemyEntity(
      this,
      spawn,
      false,
      (cue, bossStyle) => data.gameAudio.playEnemyCue(cue, bossStyle),
    ));
    if (this.bossDefeatedRecorded) {
      this.enemies.find((enemy) => enemy.spawn.id === "hollow-boss-gromthar")?.makeDormant();
    }
    this.enemies.forEach((enemy) => this.physics.add.collider(enemy, this.blockers));

    this.combat = new CombatController(
      this,
      this.player,
      data.combatState,
      data.inventory,
      this.enemies,
      data.gameAudio,
      (msg) => data.hud.showNotice(msg),
      () => {
        data.soundtrack?.setCombatEncounter(false);
        data.combatState.respawn(this.time.now);
        this.exitToMossvale();
        data.hud.showNotice("Tavi pulled you back from Whispering Hollow.");
      },
      (enemy) => {
        if (enemy.spawn.id === "hollow-counterweight-sentinel") {
          data.storyChapter.record("defeated-counterweight-sentinel");
          data.hud.showNotice("The sentinel's seal rings in tune. Return to the Echoing Cairn.");
        }
        data.onSave();
      },
      (enemy) => enemy.isRematch ? 0 : data.wallet.claimReward(`enemy:${enemy.spawn.id}`, enemy.archetype.rewardCoins)
        ? enemy.archetype.rewardCoins
        : 0,
      (ability) => data.multiplayer.requestPvpAttack(ability),
      (enemyId: string, ability: boolean) => {
        if (!data.multiplayer.isConnected) return false;
        data.multiplayer.sendEnemyAttack(enemyId, ability);
        return true;
      },
      async (amount: number) => {
        if (!data.multiplayer.isConnected) return "unavailable";
        const now = this.time.now;
        if (now - this.lastHealIntentAt < HEAL_INTENT_COOLDOWN_MS) return "cooldown";
        this.lastHealIntentAt = now;
        const result = await data.multiplayer.sendHeal(amount);
        return result.accepted ? "accepted" : "rejected";
      },
    );
    this.enemyUnsubscribers.push(
      data.multiplayer.subscribeEnemySnapshot((snapshot) => this.applyEnemySnapshot(snapshot)),
      data.multiplayer.subscribeEnemyHit((hit) => this.applyEnemyHit(hit)),
      data.multiplayer.subscribeEnemyAttack((attack) => this.applyEnemyAttack(attack)),
    );
    data.soundtrack?.setZone("whispering-hollow");

    this.interactions = new InteractionSystem(
      this,
      this.player,
      [
        {
          position: this.createWarningMarkerProp(330, 415),
          action: "Inspect Warning Marker",
          priority: 2,
          interact: () => {
            this.launchData.storyChapter.record("inspected-hollow-warning");
            this.launchData.onSave();
            this.launchData.hud.showDialogue(
              "Gromthar's Warning Marker",
              [
                "A Mossvale ironwood pickaxe has been snapped in half and jammed into a slate boundary post. Five Orcish tally notches are carved beneath it—warnings, not trophies.",
                "Whoever guards Whispering Hollow didn't march on Mossvale. They drew a line here to stop the ridge pickaxes.",
              ],
              () => {},
            );
          },
        },
        {
          position: { x: 1040, y: 645 },
          action: "Challenge Gromthar again",
          priority: 4,
          canInteract: () => this.bossDefeatedRecorded && !this.enemies.find((enemy) => enemy.spawn.id === "hollow-boss-gromthar")?.isAlive,
          interact: () => {
            const boss = this.enemies.find((enemy) => enemy.spawn.id === "hollow-boss-gromthar");
            if (!boss?.startRematch()) return;
            this.launchData.gameAudio.playCharacterVoice("boss");
            this.launchData.hud.showNotice("Gromthar accepts a rematch. The Cairn and its first victory remain recorded; no rewards repeat.");
          },
        },
        {
          position: { x: 980, y: 390 },
          action: "Inspect Echoing Cairn",
          priority: 3,
          interact: this.inspectEchoingCairn,
        },
        {
          position: { x: 560, y: 205 },
          action: "Open Northern Alcove Chest",
          priority: 2,
          canInteract: () => !data.openedCaches.has("hollow-northern-cache"),
          interact: () => {
            this.claimCache("hollow-northern-cache", [
              { itemId: "herbal_salve", quantity: 2 },
              { itemId: "bone_shard", quantity: 2 },
            ], "Northern Alcove");
          },
        },
        {
          position: { x: 165, y: 395 },
          action: "Rest by Sanctuary Fire",
          priority: 2,
          interact: () => {
            const healed = data.combatState.heal(30);
            data.gameAudio.playUiConfirm();
            data.onSave();
            data.hud.showNotice(
              healed > 0
                ? `Warmed by the sanctuary fire (+${healed} HP).`
                : "You rest briefly by the sanctuary fire.",
            );
          },
        },
        {
          position: { x: 1145, y: 415 },
          action: "Open Ravager's Crystal Cache",
          priority: 2,
          canInteract: () => {
            if (data.openedCaches.has("hollow-eastern-cache")) {
              return false;
            }
            const ravager = this.enemies.find((e) => e.spawn.id === "hollow-warrior-1");
            return ravager === undefined || !ravager.isAlive;
          },
          interact: () => {
            this.claimCache("hollow-eastern-cache", [
              { itemId: "creek_crystal", quantity: 2 },
              { itemId: "raw_meat", quantity: 1 },
              { itemId: "herbal_salve", quantity: 1 },
            ], "Ravager Cache");
          },
        },
        {
          position: { x: 1175, y: 655 },
          action: "Open Chief's Hoard",
          priority: 2,
          canInteract: () => {
            if (data.openedCaches.has("hollow-boss-hoard")) {
              return false;
            }
            const boss = this.enemies.find((e) => e.spawn.id === "hollow-boss-gromthar");
            return boss === undefined || !boss.isAlive;
          },
          interact: () => {
            this.claimCache("hollow-boss-hoard", [
              { itemId: "creek_crystal", quantity: 3 },
              { itemId: "spiced_skewer", quantity: 2 },
            ], "Chief's Hoard");
          },
        },
        {
          position: { x: 1190, y: 265 },
          action: "Approach the eastern passage",
          priority: 3,
          interact: () => {
            if (!data.storyChapter.hasEvent("defeated-hollow-chief")) {
              data.hud.showNotice("The sealed passage only answers after Gromthar's challenge.");
              return;
            }
            this.enterEchoingDepths();
          },
        },
        {
          position: this.createIvoCampProp(430, 615),
          action: "Inspect Cold Campfire",
          priority: 2,
          interact: () => {
            const firstSearch = !data.storyChapter.hasEvent("searched-ivo-camp");
            this.launchData.hud.showDialogue(
              "Surveyor's Cold Campfire",
              [
                "A neat ring of creekstones around cold ash. Beside it sits a tin of Briarwood mint tea and half a stick of Pella's red chalk.",
                "Ivo camped here beside the Crystal Spring before heading east toward the Echoing Cairn—and left a spare healing salve tucked under a flat slate.",
              ],
              () => {
                if (firstSearch) {
                  if (!this.launchData.inventory.addMany(
                    [{ itemId: "herbal_salve", quantity: 1 }],
                    () => this.launchData.storyChapter.record("searched-ivo-camp"),
                  )) {
                    this.launchData.hud.showNotice("Your pack is full. The salve is still tucked under the slate.");
                    return;
                  }
                  this.launchData.gameAudio.playPickup();
                  this.launchData.hud.showNotice(
                    "Found Ivo's spare Herbal Salve (+1 Herbal Salve)",
                  );
                  this.launchData.onSave();
                }
              },
            );
          },
        },
        {
          position: { x: 46, y: 420 },
          action: "Return to Mossvale",
          priority: 2,
          interact: () => this.exitToMossvale(),
        },
        ...this.gathering.interactionTargets,
      ],
      (prompt) => data.hud.setInteractionPrompt(prompt),
      () => data.gameAudio.playInteraction(),
    );

    const chapterTwoUnlocked = data.storyChapter.record("entered-whispering-hollow");
    data.hud.showNotice(
      chapterTwoUnlocked
        ? "Chapter 1 Complete! Chapter 2 Unlocked: The Ledger of Borrowed Miles"
        : "Entered Whispering Hollow",
    );
    data.onSave();

    this.unsubscribePlayers = data.multiplayer.subscribePlayers(
      (players, ownSessionId) => this.updateRemotePlayers(players, ownSessionId),
    );

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.handleShutdown, this);
    if (data.startInEchoingDepths && data.storyChapter.hasEvent("defeated-hollow-chief")) {
      this.time.delayedCall(0, () => this.enterEchoingDepths());
    }
  }

  override update(time: number, delta: number): void {
    const envSnapshot = this.launchData.environment.update(delta);
    this.weatherOverlay.update(delta, envSnapshot);
    this.launchData.gameAudio.setRainIntensity(envSnapshot.rainIntensity);
    this.motion.update(time);
    this.playerNameplate.update();

    const inputEnabled = !this.transitioning && !this.launchData.hud.isInputCaptured;
    this.movement.setEnabled(inputEnabled);
    this.interactions.setEnabled(inputEnabled);
    this.combat.setEnabled(inputEnabled);

    if (!this.combat.isKnockbackActive) {
      this.movement.update(time);
    }
    this.launchData.multiplayer.updateInput(this.movement.getNetworkInput(), delta);
    this.updateRemoteSprites(delta, time);
    this.player.setEquipment(this.launchData.combatState.weaponId, this.launchData.getEquippedCapeId());
    const onHollowStone =
      (this.player.x >= 864 && this.player.x <= 1088 && this.player.y >= 288 && this.player.y <= 464) ||
      (this.player.x >= 512 && this.player.x <= 608 && this.player.y >= 160 && this.player.y <= 224);
    this.launchData.gameAudio.updateFootsteps(
      delta,
      this.movement.isMoving && !this.combat.isKnockbackActive,
      this.movement.isSprinting,
      onHollowStone ? "stone" : "grass",
    );
    this.footstepEffects.update(
      delta,
      this.player.x,
      this.player.y,
      this.movement.isMoving && !this.combat.isKnockbackActive,
      this.movement.isSprinting,
      onHollowStone ? "stone" : "grass",
    );
    if (inputEnabled) {
      this.combat.update(time);
    }
    const boss = this.enemies.find((e) => e.spawn.id === "hollow-boss-gromthar");
    if (boss !== undefined && boss.isAlive) {
      const distToBoss = Phaser.Math.Distance.Between(
        this.player.x,
        this.player.y,
        boss.x,
        boss.y,
      );
        if (inputEnabled && !this.gromtharChallenged && distToBoss <= 215) {
          this.gromtharChallenged = true;
          this.launchData.hud.setInteractionPrompt(null);
          let speakAfterIntroduction = false;
          if (!this.launchData.storyChapter.hasEvent("encountered-boss-gromthar")) {
            this.launchData.storyChapter.record("encountered-boss-gromthar");
            speakAfterIntroduction = true;
            this.launchData.onSave();
          }
          this.launchData.hud.showDialogue(
            "Gromthar · Chief of the Hollow",
            [
              "Halt, bridge-walker. I know the stamp on Mossvale ironwood—your smith's picks chipped the southern counterweight.",
              "Every shard you take shakes the Echoing Cairn above our dead. You won't lay a hand on this stone!",
            ],
            () => {
              if (speakAfterIntroduction) this.launchData.gameAudio.playCharacterVoice("boss");
            },
          );
        } else if (!this.gromtharMidBeatShown && boss.currentHp <= boss.maxHp * 0.5) {
          this.gromtharMidBeatShown = true;
          this.launchData.hud.showNotice(
            'Gromthar: "The pact holds! Leave the stone whole!"',
          );
        }
    } else if (!this.bossDefeatedRecorded && boss !== undefined && !boss.isAlive) {
      this.bossDefeatedRecorded = true;
      this.launchData.storyChapter.record("defeated-hollow-chief");
      this.launchData.gameAudio.playUiConfirm();
      this.launchData.onSave();
      this.launchData.hud.showDialogue(
        "Gromthar · Chief of the Hollow",
        [
          "You carry... the surveyor's scent, not the quarryman's. Ivo never struck our stones... he tried to warn your smith.",
          "His brass compass rests by the Cairn. Set it in the socket... don't break what holds both valleys.",
        ],
        () => {
          this.launchData.hud.showNotice(
            "Gromthar has fallen — inspect the Echoing Cairn.",
          );
        },
      );
    }
    const encounterZone = this.combat.activeEncounterZone;
    this.launchData.soundtrack?.setCombatEncounter(
      encounterZone !== null,
      encounterZone === null ? "combat" : "hollow-combat",
    );
    this.interactions.update();

    // Stardew-style boundary exit on the western trail
    if (!this.transitioning && this.player.x <= 32 && this.player.y >= 360 && this.player.y <= 480) {
      this.exitToMossvale();
    }
  }

  private exitToMossvale(): void {
    if (this.transitioning) {
      return;
    }
    this.transitioning = true;
    this.movement.setEnabled(false);
    this.interactions.setEnabled(false);
    this.launchData.hud.setInteractionPrompt(null);
    this.launchData.soundtrack?.setCombatEncounter(false);
    // Server-backed region change back to Mossvale; the server validates the
    // western exit and returns the authoritative Mossvale position. In solo play
    // travelTo resolves accepted with no position and the caller falls back.
    void this.launchData.multiplayer.travelTo("mossvale").then((travel) => {
      this.launchData.onRegionChanged("mossvale");
      this.launchData.gameAudio.playDoor();
      this.cameras.main.fadeOut(220, 23, 39, 32, (_cam: unknown, progress: number) => {
        if (progress >= 1) {
          this.scene.stop();
          this.launchData.onLeaveToMossvale(travel.x, travel.y);
        }
      });
    });
  }

  private async enterEchoingDepths(): Promise<void> {
    if (this.transitioning || !this.launchData.storyChapter.hasEvent("defeated-hollow-chief")) return;
    this.transitioning = true;
    this.movement.setEnabled(false);
    this.interactions.setEnabled(false);
    this.launchData.hud.setInteractionPrompt(null);
    const travel = await this.launchData.multiplayer.travelTo("echoing_depths");
    if (!travel.accepted) {
      this.transitioning = false;
      this.movement.setEnabled(true);
      this.interactions.setEnabled(true);
      return;
    }
    this.launchData.gameAudio.playDoor();
    this.launchData.onRegionChanged("echoing_depths");
    this.launchData.onSave();
    this.cameras.main.fadeOut(240, 23, 32, 42, (_camera: unknown, progress: number) => {
      if (progress < 1) return;
      this.scene.launch(EchoingDepthsScene.KEY, {
        ...this.launchData,
        spawn: typeof travel.x === "number" && typeof travel.y === "number" ? { x: travel.x, y: travel.y } : undefined,
        onReturnToHollow: (x?: number, y?: number) => this.returnFromEchoingDepths(x, y),
      });
      this.scene.sleep();
    });
  }

  private returnFromEchoingDepths(x?: number, y?: number): void {
    this.launchData.onRegionChanged("whispering_hollow");
    const hasPosition = typeof x === "number" && typeof y === "number";
    this.player.setPosition(hasPosition ? x : 1145, hasPosition ? y : 265);
    const body = this.player.body;
    if (body instanceof Phaser.Physics.Arcade.Body) body.reset(hasPosition ? x : 1145, hasPosition ? y : 265);
    this.transitioning = false;
    this.scene.wake();
    this.cameras.main.fadeIn(220, 23, 39, 32);
    this.movement.setEnabled(true);
    this.interactions.setEnabled(true);
    this.launchData.onSave();
  }

  private readonly inspectEchoingCairn = (): void => {
    const boss = this.enemies.find((e) => e.spawn.id === "hollow-boss-gromthar");
    if (boss !== undefined && boss.isAlive) {
      this.launchData.hud.showDialogue(
        "Echoing Cairn",
        [
          "The Echoing Cairn shudders under an uneven hum, its quartz ring trembling out of tune.",
          "Gromthar watches the clearing from the south. You'll have to face the Chief of the Hollow before you can touch the eastern anchor.",
        ],
        () => {},
      );
      return;
    }

    if (
      this.launchData.storyChapter.hasEvent("heard-counterweight-plan") &&
      this.launchData.storyChapter.hasEvent("defeated-counterweight-sentinel") &&
      !this.launchData.storyChapter.hasEvent("tuned-east-anchor")
    ) {
      const hasQuartz = this.launchData.inventory.getSnapshot().stacks.some(
        (stack) => stack.itemId === "creek_crystal" && stack.quantity >= 1,
      );
      this.launchData.hud.showDialogue(
        "Echoing Cairn · Second Measure",
        hasQuartz
          ? [
              "The sentinel's seal fits a narrow groove beside Ivo's compass. The stone is holding a note, waiting for the missing pitch.",
              "You set one River Quartz chip into the groove. The Cairn answers the Southern Ridge without a shudder; two clean tones carry across the Hollow.",
            ]
          : [
              "The sentinel's seal fits a narrow groove beside Ivo's compass. The Cairn needs one River Quartz chip to match the Southern Ridge measure.",
              "Bring a piece from the crystal seams or the Hollow caches, then try again.",
            ],
        () => {
          if (!hasQuartz) {
            this.launchData.hud.showNotice("Bring 1 River Quartz to tune the Cairn.");
            return;
          }
          const consumed = this.launchData.inventory.remove("creek_crystal", 1);
          if (!consumed.ok) return;
          this.launchData.storyChapter.record("tuned-east-anchor");
          this.emitCairnResonance();
          this.launchData.gameAudio.playUiConfirm();
          this.launchData.hud.showNotice("East anchor tuned (-1 River Quartz). Return to Noura with the measure.");
          this.launchData.onSave();
        },
      );
      return;
    }

    this.launchData.storyChapter.record("read-cairn-inscription");
    const cairnBalanced = this.launchData.storyChapter.hasEvent("balanced-echoing-cairn");
    this.launchData.hud.showDialogue(
      "Echoing Cairn",
      cairnBalanced
        ? [
            "Ivo's brass compass sits steady in the cairn's socket. With the Echoing Cairn balanced, the folded road between Mossvale and the Hollow settles into a calm rhythm.",
          ]
        : [
            "Stacked slate and River Quartz ring the cairn. Carved into the base in two hands—one Orcish, one surveyor's script—is an old pact: 'Borrow the mile, leave the stone whole.'",
            "Gromthar wasn't invading Mossvale. He was guarding this eastern anchor against ridge pickaxes. You set Ivo's brass compass into the socket—the cairn chimes cleanly, and a Crystal Lantern blueprint lies tucked beneath the stone.",
            "Return to Mossvale and speak with Tavi and Bram about what the Cairn remembers.",
          ],
      () => {
        if (!this.launchData.storyChapter.hasEvent("balanced-echoing-cairn")) {
          if (!this.launchData.inventory.addMany(
            [
              { itemId: "bone_shard", quantity: 2 },
              { itemId: "glowmoss", quantity: 2 },
            ],
            () => this.launchData.storyChapter.record("balanced-echoing-cairn"),
          )) {
            this.launchData.hud.showNotice("Your pack is full. Return to the Cairn with room to carry its recovered materials.");
            return;
          }
          this.emitCairnResonance();
          this.launchData.gameAudio.playUiConfirm();
          this.launchData.onUnlockCrystalLantern();
          this.launchData.hud.showNotice(
            "Cairn balanced! Unlocked Crystal Lantern (+2 Bone Shard, +2 Glowmoss)",
          );
          this.launchData.onSave();
        }
      },
    );
  };

  private claimCache(
    id: string,
    rewards: readonly { readonly itemId: ItemId; readonly quantity: number }[],
    label: string,
  ): void {
    if (this.launchData.openedCaches.has(id)) return;
    if (!this.launchData.inventory.addMany(rewards, () => this.launchData.openedCaches.add(id))) {
      this.launchData.hud.showNotice("Your pack is full. The cache is still here; make room and try again.");
      return;
    }
    this.launchData.gameAudio.playContainer();
    this.launchData.gameAudio.playPickup();
    this.launchData.hud.showNotice(`${label}: ${rewards.map((entry) => `+${entry.quantity} ${getItemDefinition(entry.itemId).name}`).join(", ")}`);
    this.launchData.onSave();
  }

  private createWarningMarkerProp(x: number, y: number): { x: number; y: number } {
    createPixelTexture(this, "hollow-warning-marker", 16, 18, (ctx) => {
      ctx.fillStyle = "#485259";
      ctx.fillRect(6, 5, 4, 12);
      ctx.fillStyle = "#6c7880";
      ctx.fillRect(7, 4, 2, 11);
      // Snapped ironwood pickaxe head wedged across the post
      ctx.fillStyle = "#7a5138";
      ctx.fillRect(3, 7, 10, 2);
      ctx.fillStyle = "#9aa6b2";
      ctx.fillRect(2, 5, 4, 3);
    });
    this.add.image(x, y, "hollow-warning-marker").setDepth(y);
    return { x, y };
  }

  private createIvoCampProp(x: number, y: number): { x: number; y: number } {
    createPixelTexture(this, "hollow-ivo-camp", 20, 16, (ctx) => {
      ctx.fillStyle = "#525c61";
      ctx.fillRect(3, 5, 14, 7);
      ctx.fillStyle = "#2b3033";
      ctx.fillRect(6, 7, 8, 4);
      ctx.fillStyle = "#8a9499";
      ctx.fillRect(7, 8, 5, 2);
      // Red chalk stub & tea tin
      ctx.fillStyle = "#c95b49";
      ctx.fillRect(15, 10, 3, 2);
      ctx.fillStyle = "#c9b37e";
      ctx.fillRect(2, 9, 3, 3);
    });
    this.add.image(x, y, "hollow-ivo-camp").setDepth(y);
    return { x, y };
  }

  private emitCairnResonance(): void {
    [0x6ce5ff, 0xe6c778].forEach((color, idx) => {
      const ring = this.add.circle(980, 390, 10, color, 0);
      ring.setStrokeStyle(2, color, 0.9);
      ring.setDepth(420);
      this.tweens.add({
        targets: ring,
        radius: 62 + idx * 18,
        alpha: 0,
        duration: 760 + idx * 180,
        delay: idx * 110,
        ease: "Cubic.easeOut",
        onComplete: () => ring.destroy(),
      });
    });
  }

  private createDepthsGate(): void {
    const unlocked = this.launchData.storyChapter.hasEvent("defeated-hollow-chief");
    const x = 1190;
    const y = 265;
    const arch = this.add.graphics().setDepth(y + 2);
    arch.lineStyle(9, 0x534c3c, 1).strokeRoundedRect(x - 36, y - 48, 72, 96, 28);
    arch.lineStyle(4, unlocked ? 0x83d6c2 : 0x9a8060, 0.95).strokeRoundedRect(x - 27, y - 39, 54, 78, 21);
    arch.fillStyle(unlocked ? 0x4fb4a6 : 0x263733, unlocked ? 0.45 : 0.72).fillEllipse(x, y + 5, 44, 64);
    const runes = this.add.text(x, y - 5, unlocked ? "✦" : "⌁", {
      color: unlocked ? "#b9fff0" : "#9f8c67", fontFamily: "Georgia, serif", fontSize: "24px",
      stroke: "#1a2925", strokeThickness: 3,
    }).setOrigin(0.5).setDepth(y + 3);
    if (unlocked) {
      this.tweens.add({ targets: [arch, runes], alpha: 0.58, yoyo: true, repeat: -1, duration: 780 });
    }
    this.add.text(x, y + 56, "LOWER AQUifer", {
      color: unlocked ? "#bfe6ce" : "#baa980", fontFamily: "Georgia, serif", fontSize: "8px",
      fontStyle: "bold", stroke: "#172720", strokeThickness: 3,
    }).setOrigin(0.5).setDepth(y + 4);
  }

  private createGround(): void {
    createPixelTexture(this, "hollow-ground", WORLD_WIDTH, WORLD_HEIGHT, (ctx) => {
      ctx.imageSmoothingEnabled = false;
      ctx.fillStyle = "#243d38";
      ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

      // Subtle mossy forest floor variation & twilight grass blades
      for (let y = 0; y < WORLD_HEIGHT; y += 8) {
        for (let x = 0; x < WORLD_WIDTH; x += 8) {
          const seed = ((x * 31 + y * 17) >>> 0) % 13;
          if (seed < 4) {
            ctx.fillStyle = "#2b4942";
            ctx.fillRect(x, y, 8, 8);
          } else if (seed === 7) {
            ctx.fillStyle = "#1f3530";
            ctx.fillRect(x, y, 6, 6);
          } else if (seed === 11) {
            ctx.fillStyle = "#33544b";
            ctx.fillRect(x + 2, y + 2, 3, 3);
          }
        }
      }

      const TILE = 16;
      const hash = (tx: number, ty: number): number =>
        ((tx * 73856093) ^ (ty * 19349663)) >>> 0;

      // 1. Stamp Pixel Crawler Floors_Tiles cobblestone/packed-earth footpaths with rounded edges
      const isTrailTile = (tx: number, ty: number): boolean => {
        // West entrance path -> central fork
        if (tx >= 0 && tx < 432 && ty >= 384 && ty < 448) return true;
        // Central approach -> Echoing Cairn Sanctum
        if (tx >= 400 && tx < 864 && ty >= 336 && ty < 400) return true;
        // Northern Alcove spur
        if (tx >= 528 && tx < 592 && ty >= 224 && ty < 352) return true;
        // Southern Crystal Spring spur
        if (tx >= 448 && tx < 512 && ty >= 400 && ty < 560) return true;
        // East-south descent from Cairn toward Gromthar's clearing
        if (tx >= 960 && tx < 1040 && ty >= 448 && ty < 608) return true;
        return false;
      };

      if (this.textures.exists("pack-floors-tiles")) {
        const floorImg = this.textures.get("pack-floors-tiles").getSourceImage();
        if (floorImg instanceof HTMLImageElement || floorImg instanceof HTMLCanvasElement) {
          for (let ty = 0; ty < WORLD_HEIGHT; ty += TILE) {
            for (let tx = 0; tx < WORLD_WIDTH; tx += TILE) {
              if (!isTrailTile(tx, ty)) continue;
              const hasN = isTrailTile(tx, ty - TILE);
              const hasS = isTrailTile(tx, ty + TILE);
              const hasW = isTrailTile(tx - TILE, ty);
              const hasE = isTrailTile(tx + TILE, ty);
              const s = hash(tx, ty);
              let bx = s % 2 === 0 ? 256 : 272;
              let by = s % 3 === 0 ? 32 : 16;
              if (!hasN && !hasW) { bx = 128; by = 48; }
              else if (!hasN && !hasE) { bx = 96; by = 48; }
              else if (!hasS && !hasW) { bx = 128; by = 16; }
              else if (!hasS && !hasE) { bx = 96; by = 16; }
              else if (!hasN) { bx = s % 2 === 0 ? 112 : 128; by = 64; }
              else if (!hasS) { bx = s % 2 === 0 ? 112 : 96; by = 0; }
              else if (!hasW && tx > 0) { bx = 144; by = s % 2 === 0 ? 16 : 32; }
              else if (!hasE) { bx = 80; by = s % 2 === 0 ? 16 : 32; }
              ctx.globalAlpha = 0.72;
              ctx.drawImage(floorImg, bx, by, TILE, TILE, tx, ty, TILE, TILE);
              ctx.globalAlpha = 1;
            }
          }
        }
      }

      // 2. Stamp Crystal Spring with Pixel Crawler Water_tiles (organic multi-lobed shape)
      const isSpringTile = (tx: number, ty: number): boolean => {
        const cx = (tx + 8 - 615) / 118;
        const cy = (ty + 8 - 605) / 68;
        return cx * cx + cy * cy <= 1.0;
      };
      if (this.textures.exists("pack-water-tiles")) {
        const wImg = this.textures.get("pack-water-tiles").getSourceImage();
        if (wImg instanceof HTMLImageElement || wImg instanceof HTMLCanvasElement) {
          for (let ty = 512; ty < 704; ty += TILE) {
            for (let tx = 464; tx < 768; tx += TILE) {
              if (!isSpringTile(tx, ty)) continue;
              const hasN = isSpringTile(tx, ty - TILE);
              const hasS = isSpringTile(tx, ty + TILE);
              const hasW = isSpringTile(tx - TILE, ty);
              const hasE = isSpringTile(tx + TILE, ty);
              const isEdge = !hasN || !hasS || !hasW || !hasE;
              const wx = isEdge ? 16 : 32;
              const wy = isEdge ? 16 : 32;
              ctx.drawImage(wImg, wx, wy, TILE, TILE, tx, ty, TILE, TILE);
            }
          }
        }
      }

      // 3. Stamp Pixel Crawler Dungeon_Tiles flagstones across Northern Alcove, Echoing Cairn, and Gromthar's Dais
      if (this.textures.exists("pack-dungeon-tiles")) {
        const dImg = this.textures.get("pack-dungeon-tiles").getSourceImage();
        if (dImg instanceof HTMLImageElement || dImg instanceof HTMLCanvasElement) {
          // Echoing Cairn Sanctum
          for (let ty = 272; ty < 464; ty += TILE) {
            for (let tx = 848; tx < 1104; tx += TILE) {
              const s = hash(tx, ty);
              const sx = s % 5 === 0 ? 96 : s % 2 === 0 ? 64 : 80;
              const sy = s % 7 === 0 ? 32 : 16;
              ctx.drawImage(dImg, sx, sy, TILE, TILE, tx, ty, TILE, TILE);
            }
          }
          // Northern Alcove ruin floor
          for (let ty = 160; ty < 240; ty += TILE) {
            for (let tx = 512; tx < 624; tx += TILE) {
              const sx = ((tx + ty) / TILE) % 2 === 0 ? 64 : 80;
              ctx.drawImage(dImg, sx, 16, TILE, TILE, tx, ty, TILE, TILE);
            }
          }
          // Gromthar's southern stone dais
          for (let ty = 576; ty < 688; ty += TILE) {
            for (let tx = 960; tx < 1152; tx += TILE) {
              const s = hash(tx, ty);
              const sx = s % 3 === 0 ? 80 : 64;
              ctx.drawImage(dImg, sx, 16, TILE, TILE, tx, ty, TILE, TILE);
            }
          }
        }
      }
    });

    this.add.image(0, 0, "hollow-ground").setOrigin(0).setDepth(-1000);
  }

  private buildEnvironment(blockers: Phaser.Physics.Arcade.StaticGroup): void {
    // Pool collision
    const pool = this.add.rectangle(615, 610, 240, 130, 0, 0).setVisible(false);
    this.physics.add.existing(pool, true);
    blockers.add(pool);

    // West exit sign & Safe Trailhead Sanctuary Camp (no monsters nearby)
    this.add.image(54, 380, "mossvale-sign").setOrigin(0.5, 0.9).setDepth(380);
    this.add
      .text(54, 346, "← MOSSVALE", {
        color: "#c5ebd6",
        fontFamily: "Georgia, serif",
        fontSize: "8px",
        fontStyle: "bold",
        stroke: "#172720",
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(390);
    if (this.textures.exists("pack-bonfire")) {
      const camp = this.add
        .sprite(165, 395, "pack-bonfire", 0)
        .setScale(1.4)
        .setDepth(395);
      if (this.anims.exists("pack-bonfire-burn")) {
        camp.play("pack-bonfire-burn");
      }
      const campBody = this.add.rectangle(165, 395, 24, 18, 0, 0).setVisible(false);
      this.physics.add.existing(campBody, true);
      blockers.add(campBody);
    }
    if (this.textures.exists("pack-wooden-bench")) {
      this.add
        .image(165, 442, "pack-wooden-bench")
        .setOrigin(0.5, 0.85)
        .setScale(0.72)
        .setDepth(442);
      const benchBody = this.add.rectangle(165, 437, 42, 14, 0, 0).setVisible(false);
      this.physics.add.existing(benchBody, true);
      blockers.add(benchBody);
    }

    // Echoing Cairn landmark
    this.add
      .image(980, 370, "mossvale-waymark-returning")
      .setOrigin(0.5, 0.9)
      .setScale(1.75)
      .setTint(0x8ae3dc)
      .setDepth(370);
    const cairnBody = this.add.rectangle(980, 362, 26, 18, 0, 0).setVisible(false);
    this.physics.add.existing(cairnBody, true);
    blockers.add(cairnBody);

    this.add
      .text(980, 326, "ECHOING CAIRN", {
        color: "#9be3d0",
        fontFamily: "Georgia, serif",
        fontSize: "9px",
        fontStyle: "bold",
        stroke: "#172720",
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(380);

    // Ruin pillars & Pixel Crawler crystal spires / boulders / flora
    if (this.textures.exists("pack-crystal-spire")) {
      [
        [520, 520, "pack-crystal-spire"],
        [720, 535, "pack-crystal-small"],
        [895, 380, "pack-crystal-small"],
        [1065, 380, "pack-crystal-spire"],
      ].forEach(([cx, cy, key]) => {
        if (typeof cx === "number" && typeof cy === "number" && typeof key === "string") {
          this.add
            .image(cx, cy, key)
            .setOrigin(0.5, 0.88)
            .setDepth(cy);
          const col = this.add.rectangle(cx, cy - 6, 22, 14, 0, 0).setVisible(false);
          this.physics.add.existing(col, true);
          blockers.add(col);
        }
      });
    }

    if (this.textures.exists("pack-mushroom-cluster")) {
      [
        [280, 360, "pack-mushroom-cluster"],
        [430, 460, "pack-purple-flower"],
        [680, 280, "pack-mushroom-cluster"],
        [790, 560, "pack-purple-flower"],
        [495, 550, "pack-cattails"],
        [725, 620, "pack-cattails"],
        [520, 665, "pack-blue-flower"],
        [360, 250, "pack-fern-herb"],
        [820, 260, "pack-mushroom-cluster"],
        [910, 645, "pack-blue-flower"],
      ].forEach(([fx, fy, key]) => {
        if (
          typeof fx === "number" &&
          typeof fy === "number" &&
          typeof key === "string" &&
          this.textures.exists(key)
        ) {
          this.add.image(fx, fy, key).setOrigin(0.5, 0.88).setDepth(fy);
        }
      });
    }

    // Boulders & rocky outcrops framing the Hollow's clearings
    [
      [390, 315, "pack-boulder-grey"],
      [755, 420, "pack-rock-grey"],
      [485, 195, "pack-boulder-grey"],
      [855, 565, "pack-boulder-grey"],
    ].forEach(([rx, ry, key]) => {
      if (
        typeof rx === "number" &&
        typeof ry === "number" &&
        typeof key === "string" &&
        this.textures.exists(key)
      ) {
        this.add
          .image(rx, ry, key)
          .setOrigin(0.5, 0.88)
          .setTint(0x9fb8b3)
          .setDepth(ry);
        const rockCol = this.add.rectangle(rx, ry - 6, 22, 14, 0, 0).setVisible(false);
        this.physics.add.existing(rockCol, true);
        blockers.add(rockCol);
      }
    });

    [
      [880, 290],
      [1080, 290],
      [880, 450],
      [1080, 450],
    ].forEach(([px, py]) => {
      if (px !== undefined && py !== undefined) {
        this.add
          .image(px, py, "mossvale-ruin-pillar")
          .setOrigin(0.5, 0.88)
          .setTint(0xa7cfc8)
          .setDepth(py);
        const rect = this.add.rectangle(px, py - 8, 24, 18, 0, 0).setVisible(false);
        this.physics.add.existing(rect, true);
        blockers.add(rect);
      }
    });

    // Northern Alcove Supply Chest & Eastern Ravager Crystal Cache
    this.add
      .image(560, 188, "mossvale-supply-chest")
      .setOrigin(0.5, 0.85)
      .setDepth(188);
    const chestCol = this.add.rectangle(560, 184, 22, 12, 0, 0).setVisible(false);
    this.physics.add.existing(chestCol, true);
    blockers.add(chestCol);

    this.add
      .image(1145, 405, "mossvale-supply-chest")
      .setOrigin(0.5, 0.85)
      .setTint(0x9be3d0)
      .setDepth(405);
    const eastChestCol = this.add.rectangle(1145, 401, 22, 12, 0, 0).setVisible(false);
    this.physics.add.existing(eastChestCol, true);
    blockers.add(eastChestCol);

    this.add
      .image(1175, 650, "mossvale-supply-chest")
      .setOrigin(0.5, 0.85)
      .setTint(0xffd97d)
      .setDepth(650);
    const bossChestCol = this.add.rectangle(1175, 646, 22, 12, 0, 0).setVisible(false);
    this.physics.add.existing(bossChestCol, true);
    blockers.add(bossChestCol);

    // Drifting fireflies over the Crystal Spring & Sanctuary
    [
      [540, 560],
      [660, 610],
      [920, 350],
      [1040, 410],
      [560, 220],
    ].forEach(([fx, fy], idx) => {
      if (fx !== undefined && fy !== undefined) {
        const fly = this.add
          .image(fx, fy, "mossvale-firefly")
          .setDepth(fy + 10)
          .setAlpha(0.25);
        this.motion.addSway(fly, {
          phase: idx * 1.1,
          frequency: 0.75 + idx * 0.08,
          amplitudeX: 10,
          amplitudeY: 5,
          alphaMin: 0.2,
          alphaMax: 0.75,
        });
      }
    });

    // Dense perimeter & clearing-framing twilight trees
    const trees: readonly [number, number, "pine" | "ancient"][] = [
      [140, 200, "pine"],
      [230, 170, "ancient"],
      [340, 180, "ancient"],
      [440, 150, "pine"],
      [680, 150, "ancient"],
      [810, 180, "pine"],
      [980, 160, "ancient"],
      [1140, 210, "pine"],
      [1190, 340, "ancient"],
      [1180, 560, "ancient"],
      [1140, 700, "pine"],
      [920, 690, "pine"],
      [790, 720, "ancient"],
      [410, 710, "pine"],
      [310, 660, "ancient"],
      [170, 580, "pine"],
      [140, 690, "ancient"],
    ];

    trees.forEach(([x, y, kind]) => {
      // Mix in two matching cool-toned Pixel Crawler trees at the forest rim.
      // The remaining split canopy trees keep their established swaying motion.
      const packFrame = kind === "pine" && x === 140 ? 0
        : kind === "pine" && x === 1140 ? 1
          : null;
      if (packFrame !== null && this.textures.exists("pack-tree-model-02")) {
        this.add.image(x, y, "pack-tree-model-02", packFrame)
          .setOrigin(0.5, 0.94)
          .setTint(0xa6c4bc)
          .setDepth(y);
      } else {
        this.add
          .image(x, y, `mossvale-tree-${kind}-base`)
          .setOrigin(0.5, 0.92)
          .setTint(0xa6c4bc)
          .setDepth(y);
        const canopy = this.add
          .image(x, y - 1.6, `mossvale-tree-${kind}-canopy`)
          .setOrigin(0.5, 1)
          .setTint(0x94c2b8)
          .setDepth(y);
        this.motion.addSway(canopy, {
          phase: (x + y) * 0.01,
          frequency: 0.45,
          amplitudeX: 1.2,
          amplitudeY: 0.5,
        });
      }
      const trunk = this.add.rectangle(x, y - 7, 15, 16, 0, 0).setVisible(false);
      this.physics.add.existing(trunk, true);
      blockers.add(trunk);
    });
  }

  private createGatherNodes(): readonly GatherableResource[] {
    const defs = [
      { id: "hollow-moss-1", itemId: "glowmoss" as const, quantity: 3, x: 380, y: 290, textureKey: "mossvale-fern", tint: 0x9be3d0 },
      { id: "hollow-moss-2", itemId: "glowmoss" as const, quantity: 3, x: 820, y: 620, textureKey: "mossvale-fern", tint: 0x9be3d0 },
      { id: "hollow-mint-1", itemId: "meadow_herb" as const, quantity: 2, x: 250, y: 470, textureKey: "pack-fern-herb" },
      { id: "hollow-stone-1", itemId: "creekstone" as const, quantity: 3, x: 460, y: 670, textureKey: "pack-rock-grey" },
      { id: "hollow-crystal-1", itemId: "creek_crystal" as const, quantity: 2, x: 645, y: 180, textureKey: "pack-crystal-small" },
      { id: "hollow-crystal-2", itemId: "creek_crystal" as const, quantity: 2, x: 1130, y: 445, textureKey: "pack-crystal-spire" },
    ];

    return defs.map((d) => {
      const fallback = d.itemId === "glowmoss" || d.itemId === "meadow_herb" ? "mossvale-fern" : "mossvale-rock";
      const texture = this.textures.exists(d.textureKey) ? d.textureKey : fallback;
      const visual = this.add
        .image(d.x, d.y, texture)
        .setOrigin(0.5, 0.9)
        .setScale(1.1)
        .setDepth(d.y);
      if (d.tint !== undefined) {
        visual.setTint(d.tint);
      }
      return {
        id: d.id,
        itemId: d.itemId,
        quantity: d.quantity,
        position: { x: d.x, y: d.y },
        visual,
        textureKey: texture,
        ...(d.tint !== undefined ? { tint: d.tint } : {}),
      };
    });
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
    if (attack.targetId !== this.launchData.ownSessionId) return;
    this.combat.applyEnemyHitFeedback(attack.damage, { x: attack.x, y: attack.y }, attack.shieldAbsorbed ?? 0, attack.hpDamage ?? attack.damage);
  }

  private updateRemotePlayers(players: readonly ConnectedPlayer[], ownSessionId: string): void {
    const seen = new Set<string>();
    for (const connected of players) {
      const region = connected.state.region ?? "mossvale";
      if (connected.sessionId === ownSessionId || region !== "whispering_hollow") continue;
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

  private updateRemoteSprites(delta: number, time: number): void {
    const blend = 1 - Math.exp(-delta / 70);
    for (const remote of this.remotePlayers.values()) {
      remote.sprite.x = Phaser.Math.Linear(remote.sprite.x, remote.snapshot.x, blend);
      remote.sprite.y = Phaser.Math.Linear(remote.sprite.y, remote.snapshot.y, blend);
      remote.sprite.showPose(remote.snapshot.facing, remote.snapshot.moving, false, time);
      remote.label.setPosition(remote.sprite.x, remote.sprite.y - 56).setDepth(remote.sprite.y + 60);
    }
  }

  private handleShutdown(): void {
    this.launchData.hud.setCustomizeCharacterHandler(null);
    this.unsubscribePlayers?.();
    this.unsubscribePlayers = null;
    this.enemyUnsubscribers.forEach((unsubscribe) => unsubscribe());
    this.enemyUnsubscribers.length = 0;
    for (const enemy of this.enemies) {
      if (this.remoteEnemyRegions.has(enemy.spawn.id)) enemy.dispose();
    }
    this.remoteEnemyRegions.clear();
    this.remotePlayers.forEach((remote) => {
      remote.sprite.destroy();
      remote.label.destroy();
    });
    this.remotePlayers.clear();
    this.interactions.destroy();
    this.gathering.destroy();
    this.combat.destroy();
    this.weatherOverlay.destroy();
    this.launchData.hud.setInteractionPrompt(null);
  }
}
