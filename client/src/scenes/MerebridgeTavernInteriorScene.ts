import Phaser from "phaser";

import { GameAudioController } from "../audio/GameAudioController";
import { CharacterNameplate } from "../entities/CharacterNameplate";
import { StoryNpc } from "../entities/StoryNpc";
import { TemporaryExplorer } from "../entities/TemporaryExplorer";
import { isCharacterProfile, type CharacterProfile } from "../systems/CharacterProfile";
import { InteractionSystem, type InteractionTarget } from "../systems/InteractionSystem";
import { Inventory } from "../systems/Inventory";
import { CurrencyWallet } from "../systems/EconomySystem";
import { FootstepEffects } from "../systems/FootstepEffects";
import { PlayerMovement } from "../systems/PlayerMovement";
import { StoryChapter } from "../systems/StoryChapter";
import { getSableDialogue } from "../systems/StoryDialogue";
import { GameHud } from "../ui/GameHud";

interface TavernLaunchData {
  readonly hud: GameHud;
  readonly gameAudio: GameAudioController;
  readonly profile: CharacterProfile;
  readonly storyChapter?: StoryChapter;
  readonly inventory?: Inventory;
  readonly wallet?: CurrencyWallet;
  readonly onSave?: () => void;
  readonly enableMossvaleStory: boolean;
  readonly onReturn: () => void;
  readonly exitAction: "Exit to Merebridge Ward" | "Exit to Mossvale";
}

type InnLevel = "hall" | "corridor" | "west-room" | "middle-room" | "east-room";

function isTavernLaunchData(value: unknown): value is TavernLaunchData {
  if (typeof value !== "object" || value === null) return false;
  return (
    "hud" in value && value.hud instanceof GameHud &&
    "gameAudio" in value && value.gameAudio instanceof GameAudioController &&
    "profile" in value && isCharacterProfile(value.profile) &&
    "enableMossvaleStory" in value && typeof value.enableMossvaleStory === "boolean" &&
    (!value.enableMossvaleStory || (
      "storyChapter" in value && value.storyChapter instanceof StoryChapter &&
      "inventory" in value && value.inventory instanceof Inventory &&
      "wallet" in value && value.wallet instanceof CurrencyWallet &&
      "onSave" in value && typeof value.onSave === "function"
    )) &&
    "onReturn" in value && typeof value.onReturn === "function"
    && "exitAction" in value && (value.exitAction === "Exit to Merebridge Ward" || value.exitAction === "Exit to Mossvale")
  );
}

const WORLD_WIDTH = 960;
const WORLD_HEIGHT = 800;
const PLAN_X = 80;
const PLAN_SCALE = 1.25;
const TILE_SIZE = 16;
const EXIT_DOOR = { x: PLAN_X + 360 * PLAN_SCALE, y: 148 * PLAN_SCALE };

/** A separate, walkable scene for the complete Lantern & Oar floorplan. */
export class MerebridgeTavernInteriorScene extends Phaser.Scene {
  static readonly KEY = "merebridge-tavern-interior";

  private launchData!: TavernLaunchData;
  private player!: TemporaryExplorer;
  private playerNameplate!: CharacterNameplate;
  private keeper!: StoryNpc;
  private movement!: PlayerMovement;
  private footstepEffects!: FootstepEffects;
  private interactions!: InteractionSystem;
  private furniture!: Phaser.GameObjects.Image;
  private blockers!: Phaser.Physics.Arcade.StaticGroup;
  private level: InnLevel = "hall";

  constructor() {
    super(MerebridgeTavernInteriorScene.KEY);
  }

  create(input?: unknown): void {
    if (!isTavernLaunchData(input)) {
      throw new Error("The Lantern & Oar requires the current player profile and game state.");
    }
    this.launchData = input;
    this.launchData.hud.setCustomizeCharacterHandler(null);
    this.level = "hall";
    this.physics.world.setBounds(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    this.cameras.main.setBounds(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    this.cameras.main.setBackgroundColor("#191713");

    this.add.image(PLAN_X, 0, "pack-merebridge-tavern-floorplan")
      .setOrigin(0, 0)
      .setScale(PLAN_SCALE)
      .setDepth(-900);
    this.furniture = this.add.image(PLAN_X, 0, "pack-merebridge-tavern-furniture-full")
      .setOrigin(0, 0)
      .setScale(PLAN_SCALE)
      .setDepth(350);

    this.blockers = this.physics.add.staticGroup();
    this.addFloorAndWallCollisions();
    this.addFurnitureCollisions();

    this.player = new TemporaryExplorer(this, 555, 210, input.profile.appearanceId);
    this.playerNameplate = new CharacterNameplate(this, this.player, input.profile.name);
    this.physics.add.collider(this.player, this.blockers);
    this.movement = new PlayerMovement(this, this.player);
    this.footstepEffects = new FootstepEffects(this);

    this.keeper = new StoryNpc(this, {
      x: 490,
      y: 257,
      name: "Sable",
      textureKey: "tavern-b-idle",
      animationKey: "merebridge-keeper-interior-idle",
      frameCount: 4,
    });
    this.keeper.setDepth(420);

    this.rebuildInteractions();

    this.cameras.main.setZoom(1);
    this.cameras.main.startFollow(this.player, true, 0.12, 0.12);
    this.cameras.main.fadeIn(200, 25, 25, 23);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.handleShutdown, this);
  }

  override update(time: number, delta: number): void {
    this.playerNameplate.update();
    const inputEnabled = !this.launchData.hud.isInputCaptured;
    this.movement.setEnabled(inputEnabled);
    this.interactions.setEnabled(inputEnabled);
    if (inputEnabled) this.movement.update(time);
    const moving = inputEnabled && this.movement.isMoving;
    const sprinting = moving && this.movement.isSprinting;
    this.launchData.gameAudio.updateFootsteps(delta, moving, sprinting, "wood");
    this.footstepEffects.update(delta, this.player.x, this.player.y, moving, sprinting, "wood");
    this.interactions.update();
    // This broad foreground layer sits behind the player in the front half of
    // the room and in front of them while they walk behind the dining tables.
    this.furniture.setDepth(this.player.y < 350 ? 365 : 335);
    this.keeper.setDepth(420);
    this.keeper.nameplate.update();
    this.keeper.nameplate.setDepth(423);
  }

  private addFloorAndWallCollisions(): void {
    const ground = this.readAlpha("pack-merebridge-tavern-ground-mask");
    const walls = this.readAlpha("pack-merebridge-tavern-walls-mask");
    const tiles = 640 / TILE_SIZE;

    for (let row = 0; row < tiles; row += 1) {
      let runStart: number | null = null;
      for (let column = 0; column <= tiles; column += 1) {
        let walkable = false;
        if (column < tiles) {
          const left = column * TILE_SIZE;
          const top = row * TILE_SIZE;
          let floorSamples = 0;
          let wallSamples = 0;
          for (const offset of [4, 8, 12]) {
            for (const otherOffset of [4, 8, 12]) {
              const index = ((top + offset) * 640 + left + otherOffset) * 4 + 3;
              if ((ground[index] ?? 0) > 0) floorSamples += 1;
              if ((walls[index] ?? 0) > 0) wallSamples += 1;
            }
          }
          walkable = floorSamples >= 5 && wallSamples < 3;
        }

        if (!walkable && runStart === null) runStart = column;
        if ((walkable || column === tiles) && runStart !== null) {
          const runWidth = column - runStart;
          if (runWidth > 0) {
            this.addBlocker(
              PLAN_X + (runStart + runWidth / 2) * TILE_SIZE * PLAN_SCALE,
              (row + 0.5) * TILE_SIZE * PLAN_SCALE,
              runWidth * TILE_SIZE * PLAN_SCALE,
              TILE_SIZE * PLAN_SCALE,
            );
          }
          runStart = null;
        }
      }
    }
  }

  private addFurnitureCollisions(): void {
    // Use the actual transparent prop artwork as a collision mask. This keeps
    // table tops, the bar, kitchen fixtures, fireplace, and barrels solid while
    // leaving the transparent aisles between them open.
    const alpha = this.readAlpha("pack-merebridge-tavern-furniture-full");
    const cells = 640 / TILE_SIZE;
    for (let row = 0; row < cells; row += 1) {
      let runStart = -1;
      for (let column = 0; column <= cells; column += 1) {
        let solid = false;
        if (column < cells) {
          let occupied = 0;
          const left = column * TILE_SIZE;
          const top = row * TILE_SIZE;
          for (let py = 2; py < TILE_SIZE - 2; py += 1) {
            for (let px = 2; px < TILE_SIZE - 2; px += 1) {
              if ((alpha[((top + py) * 640 + left + px) * 4 + 3] ?? 0) > 64) occupied += 1;
            }
          }
          solid = occupied >= 42;
        }
        if (solid && runStart < 0) runStart = column;
        if (!solid && runStart >= 0) {
          const width = (column - runStart) * TILE_SIZE;
          const left = runStart * TILE_SIZE;
          this.addBlocker(
            PLAN_X + (left + width / 2) * PLAN_SCALE,
            (row + 0.5) * TILE_SIZE * PLAN_SCALE,
            width * PLAN_SCALE,
            TILE_SIZE * PLAN_SCALE,
          );
          runStart = -1;
        }
      }
    }
  }

  private readAlpha(textureKey: string): Uint8ClampedArray {
    const source = this.textures.get(textureKey).getSourceImage();
    if (!(source instanceof HTMLImageElement || source instanceof HTMLCanvasElement)) {
      throw new Error(`The tavern's ${textureKey} collision artwork failed to load.`);
    }
    const canvas = document.createElement("canvas");
    canvas.width = 640;
    canvas.height = 640;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (context === null) throw new Error("Could not read the tavern collision artwork.");
    context.drawImage(source, 0, 0, 640, 640);
    return context.getImageData(0, 0, 640, 640).data;
  }

  private addBlocker(x: number, y: number, width: number, height: number): void {
    const blocker = this.add.rectangle(x, y, width, height, 0, 0).setVisible(false);
    this.physics.add.existing(blocker, true);
    this.blockers.add(blocker);
  }

  private createTargets(): InteractionTarget[] {
    if (this.level === "hall") {
      return [
        {
          position: EXIT_DOOR,
          action: this.launchData.exitAction,
          priority: 3,
          interact: () => this.exitToWard(),
        },
        {
          position: { x: this.keeper.x, y: this.keeper.y },
          action: "Talk to Sable",
          priority: 2,
          interact: () => this.openKeeperDialogue(),
        },
        {
          position: { x: PLAN_X + 200 * PLAN_SCALE, y: 366 * PLAN_SCALE },
          action: "Go downstairs to the guest rooms",
          priority: 2,
          interact: () => this.transitionLevel("corridor", 470, 535),
        },
      ];
    }
    if (this.level === "corridor") {
      return [
        {
          position: { x: 470, y: 535 },
          action: "Return to the main hall",
          priority: 3,
          interact: () => this.transitionLevel("hall", 445, 340),
        },
        ...[
          { level: "west-room" as const, doorX: 224, spawnX: 180 },
          { level: "middle-room" as const, doorX: 414, spawnX: 356 },
          { level: "east-room" as const, doorX: 600, spawnX: 535 },
        ].map((room, index) => ({
          position: { x: PLAN_X + room.doorX * PLAN_SCALE, y: 586 },
          action: `Enter guest room ${index + 1}`,
          priority: 2,
          interact: () => this.transitionLevel(room.level,
            PLAN_X + room.spawnX * PLAN_SCALE, 686),
        })),
      ];
    }
    const roomExits: Record<Exclude<InnLevel, "hall" | "corridor">, number> = {
      "west-room": PLAN_X + 224 * PLAN_SCALE,
      "middle-room": PLAN_X + 414 * PLAN_SCALE,
      "east-room": PLAN_X + 600 * PLAN_SCALE,
    };
    const doorX = roomExits[this.level as Exclude<InnLevel, "hall" | "corridor">];
    if (doorX === undefined) {
      throw new Error(`No guest-room exit is configured for ${this.level}.`);
    }
    const storyChapter = this.launchData.storyChapter;
    if (this.level === "middle-room" && this.launchData.enableMossvaleStory && storyChapter) {
      return [
        {
          position: { x: PLAN_X + 356 * PLAN_SCALE, y: 720 },
          action: "Read the old river book",
          priority: 2,
          canInteract: () => storyChapter.hasEvent("sable-started-bellbook") &&
            !storyChapter.hasEvent("sable-read-bellbook"),
          interact: () => this.readOldRiverBook(),
        },
        {
          position: { x: doorX, y: 640 },
          action: "Return to the inn corridor",
          priority: 3,
          interact: () => this.transitionLevel("corridor", doorX, 570),
        },
      ];
    }
    return [{
      position: { x: doorX, y: 640 },
      action: "Return to the inn corridor",
      priority: 3,
      interact: () => this.transitionLevel("corridor", doorX, 570),
    }];
  }

  private rebuildInteractions(): void {
    this.interactions?.destroy();
    this.interactions = new InteractionSystem(
      this,
      this.player,
      this.createTargets(),
      (prompt) => this.launchData.hud.setInteractionPrompt(prompt),
      () => this.launchData.gameAudio.playInteraction(),
    );
  }

  private transitionLevel(level: InnLevel, x: number, y: number): void {
    this.interactions.setEnabled(false);
    this.movement.setEnabled(false);
    this.cameras.main.fadeOut(120, 25, 25, 23, (_camera: unknown, progress: number) => {
      if (progress < 1) return;
      this.level = level;
      this.player.setPosition(x, y);
      const body = this.player.body;
      if (body instanceof Phaser.Physics.Arcade.Body) body.reset(x, y);
      this.cameras.main.startFollow(this.player, true, 0.16, 0.16);
      this.rebuildInteractions();
      this.movement.setEnabled(true);
      this.cameras.main.fadeIn(140, 25, 25, 23);
    });
  }

  private openKeeperDialogue(): void {
    this.movement.setEnabled(false);
    this.interactions.setEnabled(false);
    const story = this.launchData.storyChapter;
    const entry = story !== undefined
      ? getSableDialogue(story)
      : {
          speaker: "Sable, the innkeeper",
          lines: [
            "The river brings in two kinds of travelers: the ones who know where they're going, and the ones who insist the road moved.",
            "Either way, the stew's hot. Sit down before it notices.",
          ],
        };
    this.launchData.hud.showDialogue(entry.speaker, entry.lines, () => {
      if (!this.launchData.enableMossvaleStory || story === undefined) {
        this.movement.setEnabled(true);
        this.interactions.setEnabled(true);
        return;
      }
      if (!story.hasEvent("sable-started-bellbook")) {
        story.record("sable-started-bellbook");
        this.launchData.hud.showNotice("Sable's story: the folded ferry book is in guest room two.");
        this.launchData.onSave?.();
      } else if (story.hasEvent("sable-read-bellbook") && !story.hasEvent("sable-returned-bellbook")) {
        if (!this.launchData.inventory?.canAdd("tavern_roast", 1)) {
          this.launchData.hud.showNotice("Sable has a roast for you, but your pack is full. Make room and talk to her again.");
          this.movement.setEnabled(true);
          this.interactions.setEnabled(true);
          return;
        }
        const rewardAdded = this.launchData.inventory?.addMany(
          [{ itemId: "tavern_roast", quantity: 1 }],
          () => story.record("sable-returned-bellbook"),
        );
        if (rewardAdded) {
          const paid = this.launchData.wallet?.claimReward("story:sable-bellbook", 36) ?? false;
          this.launchData.hud.showNotice(paid
            ? "Sable files the page and sends you off with a Tavern Roast. +36 Bridge Marks."
            : "Sable files the page and sends you off with a Tavern Roast.");
          this.launchData.onSave?.();
        }
      }
      this.movement.setEnabled(true);
      this.interactions.setEnabled(true);
    });
  }

  private readOldRiverBook(): void {
    const story = this.launchData.storyChapter;
    if (story === undefined || !this.launchData.enableMossvaleStory) return;
    this.movement.setEnabled(false);
    this.interactions.setEnabled(false);
    this.launchData.hud.showDialogue("Sable's folded ferry book", [
      "The blue thread comes away damp, though this drawer is dry. Inside are ferry tickets, a list of flood heights, and one page folded into a narrow square.",
      "The ticket is dated the winter before Mossvale's bridge opened. 'North bank to Mossvale: one adult, one child. Child too small to give a name.' On the back, in a careful hand: 'Sable. Keep her dry. She'll bring us home when she can choose the crossing herself.'",
      "A pair of tiny bells is stamped beside the words: a ferry office mark, not one of Ivo's survey notches. The book was never a survey; it was a promise a mother left her daughter.",
    ], () => {
      story.record("sable-read-bellbook");
      this.launchData.hud.showNotice("Discovery recorded: Sable was carried across the old north ferry as a child.");
      this.launchData.onSave?.();
      this.movement.setEnabled(true);
      this.interactions.setEnabled(true);
    });
  }

  private exitToWard(): void {
    this.movement.setEnabled(false);
    this.interactions.setEnabled(false);
    this.launchData.gameAudio.playDoor();
    this.cameras.main.fadeOut(180, 25, 25, 23, (_camera: unknown, progress: number) => {
      if (progress >= 1) this.launchData.onReturn();
    });
  }

  private handleShutdown(): void {
    this.interactions?.destroy();
  }
}
