import Phaser from "phaser";

import { GameAudioController } from "../audio/GameAudioController";
import { SoundtrackController } from "../audio/SoundtrackController";
import { CharacterNameplate } from "../entities/CharacterNameplate";
import { EnemyEntity } from "../entities/EnemyEntity";
import { TemporaryExplorer } from "../entities/TemporaryExplorer";
import {
  isCharacterProfile,
  type CharacterProfile,
} from "../systems/CharacterProfile";
import { CombatController } from "../systems/CombatController";
import { PlayerCombatState } from "../systems/CombatMath";
import { EnvironmentMotion } from "../systems/EnvironmentMotion";
import { GatheringSystem, type GatherableResource } from "../systems/GatheringSystem";
import { InteractionSystem } from "../systems/InteractionSystem";
import { Inventory } from "../systems/Inventory";
import { PlayerMovement } from "../systems/PlayerMovement";
import { StoryChapter } from "../systems/StoryChapter";
import { WorldEnvironmentSystem } from "../systems/WorldEnvironmentSystem";
import { GameHud } from "../ui/GameHud";
import { WeatherOverlay } from "../world/WeatherOverlay";
import { createPixelTexture } from "../world/pixelArt";

export interface WhisperingHollowLaunchData {
  readonly hud: GameHud;
  readonly gameAudio: GameAudioController;
  readonly soundtrack?: SoundtrackController;
  readonly profile: CharacterProfile;
  readonly inventory: Inventory;
  readonly combatState: PlayerCombatState;
  readonly storyChapter: StoryChapter;
  readonly environment: WorldEnvironmentSystem;
  readonly onUnlockCrystalLantern: () => void;
  readonly onSave: () => void;
  readonly onLeaveToMossvale: () => void;
}

function isLaunchData(value: unknown): value is WhisperingHollowLaunchData {
  return (
    typeof value === "object" &&
    value !== null &&
    "hud" in value &&
    value.hud instanceof GameHud &&
    "profile" in value &&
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
  private weatherOverlay!: WeatherOverlay;
  private motion!: EnvironmentMotion;
  private enemies: EnemyEntity[] = [];
  private transitioning = false;
  private cairnInspected = false;
  private bossDefeatedRecorded = false;
  private gromtharChallenged = false;
  private gromtharMidBeatShown = false;
  private northernCacheOpened = false;
  private easternCacheOpened = false;
  private bossHoardOpened = false;

  constructor() {
    super(WhisperingHollowScene.KEY);
  }

  create(data?: unknown): void {
    if (!isLaunchData(data)) {
      throw new Error("Whispering Hollow requires launch data.");
    }

    this.launchData = data;
    this.transitioning = false;
    this.createGround();

    const blockers = this.physics.add.staticGroup();
    this.motion = new EnvironmentMotion();
    this.buildEnvironment(blockers);

    this.physics.world.setBounds(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    this.player = new TemporaryExplorer(
      this,
      78,
      420,
      data.profile.appearanceId,
    );
    this.playerNameplate = new CharacterNameplate(
      this,
      this.player,
      data.profile.name,
    );
    this.physics.add.collider(this.player, blockers);

    const camera = this.cameras.main;
    camera.setBounds(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    camera.setZoom(1.04);
    camera.startFollow(this.player, true, 0.12, 0.12);
    camera.setRoundPixels(true);
    camera.fadeIn(240, 23, 39, 32);

    this.movement = new PlayerMovement(this, this.player);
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

    this.enemies = [
      new EnemyEntity(this, { id: "hollow-raider-1", kind: "orc_raider", x: 470, y: 410 }),
      new EnemyEntity(this, { id: "hollow-rogue-1", kind: "orc_rogue", x: 640, y: 245 }),
      new EnemyEntity(this, { id: "hollow-raider-2", kind: "orc_raider", x: 760, y: 470 }),
      new EnemyEntity(this, { id: "hollow-mage-1", kind: "mage", x: 780, y: 295 }),
      new EnemyEntity(this, { id: "hollow-mage-2", kind: "mage", x: 960, y: 510 }),
      new EnemyEntity(this, { id: "hollow-warrior-1", kind: "orc_warrior", x: 1080, y: 390 }),
      new EnemyEntity(this, { id: "hollow-boss-gromthar", kind: "hollow_overlord", x: 1040, y: 645 }),
    ];
    this.enemies.forEach((enemy) => this.physics.add.collider(enemy, blockers));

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
      () => data.onSave(),
    );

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
          position: { x: 980, y: 390 },
          action: "Inspect Echoing Cairn",
          priority: 3,
          interact: this.inspectEchoingCairn,
        },
        {
          position: { x: 560, y: 205 },
          action: "Open Northern Alcove Chest",
          priority: 2,
          canInteract: () => !this.northernCacheOpened,
          interact: () => {
            this.northernCacheOpened = true;
            data.inventory.add("herbal_salve", 2);
            data.inventory.add("bone_shard", 2);
            data.gameAudio.playUiConfirm();
            data.hud.showNotice("Northern Alcove: +2 Herbal Salve, +2 Bone Shard");
            data.onSave();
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
            if (this.easternCacheOpened) {
              return false;
            }
            const ravager = this.enemies.find((e) => e.spawn.id === "hollow-warrior-1");
            return ravager === undefined || !ravager.isAlive;
          },
          interact: () => {
            this.easternCacheOpened = true;
            data.inventory.add("creek_crystal", 2);
            data.inventory.add("raw_meat", 1);
            data.inventory.add("herbal_salve", 1);
            data.gameAudio.playPickup();
            data.hud.showNotice("Ravager Cache: +2 River Quartz, +1 Hunter's Cut, +1 Herbal Salve");
            data.onSave();
          },
        },
        {
          position: { x: 1175, y: 655 },
          action: "Open Chief's Hoard",
          priority: 2,
          canInteract: () => {
            if (this.bossHoardOpened) {
              return false;
            }
            const boss = this.enemies.find((e) => e.spawn.id === "hollow-boss-gromthar");
            return boss === undefined || !boss.isAlive;
          },
          interact: () => {
            this.bossHoardOpened = true;
            data.inventory.add("creek_crystal", 3);
            data.inventory.add("spiced_skewer", 2);
            data.gameAudio.playPickup();
            data.hud.showNotice("Chief's Hoard: +3 River Quartz, +2 Spiced Hunter Skewer");
            data.onSave();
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

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.handleShutdown, this);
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
    const onHollowStone =
      (this.player.x >= 864 && this.player.x <= 1088 && this.player.y >= 288 && this.player.y <= 464) ||
      (this.player.x >= 512 && this.player.x <= 608 && this.player.y >= 160 && this.player.y <= 224);
    this.launchData.gameAudio.updateFootsteps(
      delta,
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
        this.launchData.hud.showDialogue(
          "Gromthar · Chief of the Hollow",
          [
            "Halt, bridge-walker. I know the stamp on Mossvale ironwood—your smith's picks chipped the southern counterweight.",
            "Every shard you take shakes the Echoing Cairn above our dead. You will not lay a hand on this stone!",
          ],
          () => {},
        );
      } else if (!this.gromtharMidBeatShown && boss.currentHp <= boss.maxHp * 0.5) {
        this.gromtharMidBeatShown = true;
        this.launchData.hud.showNotice(
          "Gromthar: \"The pact holds! Leave the stone whole!\"",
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
          "His brass compass rests by the Cairn. Set it in the socket... do not break what holds both valleys.",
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
      encounterZone ?? "combat",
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
    this.launchData.soundtrack?.setCombatEncounter(false);
    this.movement.setEnabled(false);
    this.interactions.setEnabled(false);
    this.launchData.hud.setInteractionPrompt(null);
    this.cameras.main.fadeOut(220, 23, 39, 32, (_cam: unknown, progress: number) => {
      if (progress >= 1) {
        this.scene.stop();
        this.launchData.onLeaveToMossvale();
      }
    });
  }

  private readonly inspectEchoingCairn = (): void => {
    const boss = this.enemies.find((e) => e.spawn.id === "hollow-boss-gromthar");
    if (boss !== undefined && boss.isAlive) {
      this.launchData.hud.showDialogue(
        "Echoing Cairn",
        [
          "The Echoing Cairn shudders under an uneven hum, its quartz ring trembling out of tune.",
          "Gromthar watches the clearing from the south. You will have to face the Chief of the Hollow before you can touch the eastern anchor.",
        ],
        () => {},
      );
      return;
    }

    const firstCairnRead = !this.launchData.storyChapter.hasEvent(
      "read-cairn-inscription",
    );
    this.launchData.storyChapter.record("read-cairn-inscription");
    this.launchData.hud.showDialogue(
      "Echoing Cairn",
      this.cairnInspected
        ? [
            "Ivo's brass compass sits steady in the cairn's socket. With the Echoing Cairn balanced, the folded road between Mossvale and the Hollow settles into a calm rhythm.",
          ]
        : [
            "Stacked slate and River Quartz ring the cairn. Carved into the base in two hands—one Orcish, one surveyor's script—is an old pact: 'Borrow the mile, leave the stone whole.'",
            "Gromthar wasn't invading Mossvale. He was guarding this eastern anchor against ridge pickaxes. You set Ivo's brass compass into the socket—the cairn chimes cleanly, and a Crystal Lantern blueprint lies tucked beneath the stone.",
            "Return to Mossvale and speak with Tavi and Bram about what the Cairn remembers.",
          ],
      () => {
        if (!this.cairnInspected || firstCairnRead) {
          const reward = !this.cairnInspected;
          this.cairnInspected = true;
          this.emitCairnResonance();
          this.launchData.gameAudio.playUiConfirm();
          if (reward) {
            this.launchData.inventory.add("bone_shard", 2);
            this.launchData.inventory.add("glowmoss", 2);
            this.launchData.onUnlockCrystalLantern();
            this.launchData.hud.showNotice(
              "Cairn balanced! Unlocked Crystal Lantern (+2 Bone Shard, +2 Glowmoss)",
            );
          }
          this.launchData.onSave();
        }
      },
    );
  };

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

  private createGround(): void {
    createPixelTexture(this, "hollow-ground", WORLD_WIDTH, WORLD_HEIGHT, (ctx) => {
      ctx.fillStyle = "#2d4943";
      ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

      for (let y = 0; y < WORLD_HEIGHT; y += 8) {
        for (let x = 0; x < WORLD_WIDTH; x += 8) {
          const seed = ((x * 31 + y * 17) >>> 0) % 11;
          if (seed < 3) {
            ctx.fillStyle = "#34544c";
            ctx.fillRect(x, y, 8, 8);
          } else if (seed === 7) {
            ctx.fillStyle = "#27403b";
            ctx.fillRect(x, y, 6, 6);
          }
        }
      }

      // Organic winding stone-and-moss trail + Northern Alcove spur
      ctx.fillStyle = "#485d57";
      ctx.fillRect(0, 396, 460, 48);
      ctx.fillRect(420, 340, 260, 56);
      ctx.fillRect(640, 340, 380, 64);
      ctx.fillRect(520, 190, 68, 170);

      // Organic multi-lobed Crystal Spring in the south-center
      ctx.fillStyle = "#3f635e";
      ctx.fillRect(474, 526, 282, 166);
      ctx.fillStyle = "#2b5c63";
      ctx.fillRect(490, 540, 250, 140);
      ctx.fillRect(535, 518, 160, 180);
      ctx.fillStyle = "#488e94";
      ctx.fillRect(506, 554, 218, 112);
      ctx.fillRect(548, 532, 134, 152);
      ctx.fillStyle = "#7cc7c4";
      ctx.fillRect(530, 580, 42, 4);
      ctx.fillRect(610, 620, 56, 4);
      ctx.fillRect(575, 556, 36, 3);

      // Stamp Pixel Crawler Dungeon_Tiles flagstones around the Echoing Cairn & Northern Alcove
      if (this.textures.exists("pack-dungeon-tiles")) {
        const dImg = this.textures.get("pack-dungeon-tiles").getSourceImage();
        if (dImg instanceof HTMLImageElement || dImg instanceof HTMLCanvasElement) {
          ctx.imageSmoothingEnabled = false;
          for (let ty = 288; ty < 464; ty += 16) {
            for (let tx = 864; tx < 1088; tx += 16) {
              const sx = ((tx + ty) / 16) % 2 === 0 ? 64 : 80;
              ctx.drawImage(dImg, sx, 16, 16, 16, tx, ty, 16, 16);
            }
          }
          for (let ty = 160; ty < 224; ty += 16) {
            for (let tx = 512; tx < 608; tx += 16) {
              ctx.drawImage(dImg, 64, 16, 16, 16, tx, ty, 16, 16);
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
      ].forEach(([fx, fy, key]) => {
        if (typeof fx === "number" && typeof fy === "number" && typeof key === "string") {
          this.add.image(fx, fy, key).setOrigin(0.5, 0.88).setDepth(fy);
        }
      });
    }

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

  private handleShutdown(): void {
    this.interactions.destroy();
    this.gathering.destroy();
    this.combat.destroy();
    this.weatherOverlay.destroy();
    this.launchData.hud.setInteractionPrompt(null);
  }
}
