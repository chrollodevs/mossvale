import Phaser from "phaser";

import { GameAudioController } from "../audio/GameAudioController";
import { CharacterNameplate } from "../entities/CharacterNameplate";
import { TemporaryExplorer } from "../entities/TemporaryExplorer";
import {
  isCharacterProfile,
  type CharacterProfile,
} from "../systems/CharacterProfile";
import {
  FURNITURE_CATALOG,
  canPlaceFurniture,
  snapToFurnitureGrid,
} from "../systems/HouseCustomization";
import { InteractionSystem } from "../systems/InteractionSystem";
import { PlayerMovement } from "../systems/PlayerMovement";
import type {
  FurnitureId,
  PlacedFurnitureItem,
} from "../systems/SaveSystem";
import type { ChapterEvent } from "../systems/StoryChapter";
import { GameHud } from "../ui/GameHud";
import { createHouseInteriorTextures } from "../world/HouseInteriorArt";

interface HouseInteriorLaunchData {
  readonly hud: GameHud;
  readonly gameAudio: GameAudioController;
  readonly profile: CharacterProfile;
  readonly placedFurniture: readonly PlacedFurnitureItem[];
  readonly unlockedFurniture: readonly FurnitureId[];
  readonly onUpdateFurniture: (items: readonly PlacedFurnitureItem[]) => void;
  readonly onStoryEvent: (event: ChapterEvent) => void;
  readonly onRest: () => void;
  readonly onLeave: () => void;
}

function isHouseInteriorLaunchData(
  value: unknown,
): value is HouseInteriorLaunchData {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  return (
    "hud" in value &&
    value.hud instanceof GameHud &&
    "gameAudio" in value &&
    value.gameAudio instanceof GameAudioController &&
    "profile" in value &&
    isCharacterProfile(value.profile) &&
    "onStoryEvent" in value &&
    typeof value.onStoryEvent === "function" &&
    "onRest" in value &&
    typeof value.onRest === "function" &&
    "onLeave" in value &&
    typeof value.onLeave === "function"
  );
}

export class HouseInteriorScene extends Phaser.Scene {
  static readonly KEY = "mossvale-house-interior";

  private hud!: GameHud;
  private gameAudio!: GameAudioController;
  private profile!: CharacterProfile;
  private onUpdateFurniture!: (items: readonly PlacedFurnitureItem[]) => void;
  private onStoryEvent!: (event: ChapterEvent) => void;
  private onRest!: () => void;
  private onLeave!: () => void;
  private movement!: PlayerMovement;
  private interactions!: InteractionSystem;
  private player!: TemporaryExplorer;
  private playerNameplate!: CharacterNameplate;
  private routeClue!: Phaser.GameObjects.Graphics;
  private routeClueRevealed = false;

  private blockers!: Phaser.Physics.Arcade.StaticGroup;
  private placedFurniture: PlacedFurnitureItem[] = [];
  private unlockedFurniture: readonly FurnitureId[] = [];
  private furnitureSprites = new Map<string, Phaser.GameObjects.Image>();
  private furnitureColliders = new Map<string, Phaser.GameObjects.Rectangle>();
  private decorateMode = false;
  private selectedCatalogIndex = 0;
  private decorateBanner!: Phaser.GameObjects.Text;
  private ghostPreview!: Phaser.GameObjects.Image;
  private decorateKey!: Phaser.Input.Keyboard.Key;
  private removeKey!: Phaser.Input.Keyboard.Key;
  private cycleKey!: Phaser.Input.Keyboard.Key;

  constructor() {
    super(HouseInteriorScene.KEY);
  }

  create(data?: unknown): void {
    if (!isHouseInteriorLaunchData(data)) {
      throw new Error(
        "The house interior requires a character profile, HUD, story callback, and return callback.",
      );
    }

    this.hud = data.hud;
    this.gameAudio = data.gameAudio;
    this.profile = data.profile;
    this.placedFurniture = [...data.placedFurniture];
    this.unlockedFurniture = data.unlockedFurniture;
    this.onUpdateFurniture = data.onUpdateFurniture;
    this.onStoryEvent = data.onStoryEvent;
    this.onRest = data.onRest;
    this.onLeave = data.onLeave;
    this.decorateMode = false;
    this.selectedCatalogIndex = 0;
    this.furnitureSprites.clear();
    this.furnitureColliders.clear();

    createHouseInteriorTextures(this);

    const camera = this.cameras.main;
    camera.setBounds(0, 0, 960, 540);
    camera.setZoom(1);
    camera.centerOn(480, 270);

    const room = this.add.image(0, 0, "house-interior-room");
    room.setOrigin(0);
    room.setDepth(-1000);

    const routeBoard = this.add.image(480, 62, "house-interior-route-board");
    routeBoard.setDepth(-990);
    this.routeClue = this.add.graphics().setDepth(-989).setVisible(false);
    this.routeClue.fillStyle(0x9c5145, 1);
    this.routeClue.fillRect(450, 45, 4, 4);
    this.routeClue.fillRect(454, 45, 20, 3);
    this.routeClue.fillRect(471, 48, 3, 14);
    this.routeClue.fillRect(474, 59, 22, 3);
    this.routeClue.fillRect(493, 52, 3, 10);
    this.routeClue.fillRect(493, 52, 25, 3);
    this.routeClue.fillRect(515, 43, 3, 12);
    this.routeClue.fillRect(515, 43, 12, 3);
    const rug = this.add.image(480, 370, "house-interior-rug");
    rug.setDepth(-980);
    const fireplace = this.add.image(150, 126, "house-interior-fireplace");
    fireplace.setOrigin(0.5, 0);
    fireplace.setDepth(220);
    if (this.textures.exists("pack-fire")) {
      const fire = this.add
        .sprite(150, 178, "pack-fire", 0)
        .setScale(1.25)
        .setDepth(222);
      if (this.anims.exists("pack-fire-burn")) {
        fire.play("pack-fire-burn");
      }
    }
    const shelf = this.add.image(810, 126, "house-interior-shelf");
    shelf.setOrigin(0.5, 0);
    shelf.setDepth(205);
    const table = this.add.image(480, 286, "house-interior-table");
    table.setOrigin(0.5, 0.65);
    table.setDepth(310);

    this.physics.world.setBounds(0, 0, 960, 540);
    this.blockers = this.physics.add.staticGroup();
    this.addFurnitureBlocker(this.blockers, 150, 164, 92, 48);
    this.addFurnitureBlocker(this.blockers, 810, 158, 108, 38);
    this.addFurnitureBlocker(this.blockers, 480, 293, 104, 37);

    this.placedFurniture.forEach((item) => this.spawnPlacedFurniture(item));

    this.player = new TemporaryExplorer(
      this,
      480,
      438,
      this.profile.appearanceId,
    );
    this.playerNameplate = new CharacterNameplate(
      this,
      this.player,
      this.profile.name,
    );
    this.player.setCollideWorldBounds(true);
    this.physics.add.collider(this.player, this.blockers);
    this.movement = new PlayerMovement(this, this.player);
    this.interactions = new InteractionSystem(
      this,
      this.player,
      [
        {
          position: { x: 480, y: 108 },
          action: "Inspect the route board",
          priority: 2,
          canInteract: () => !this.routeClueRevealed && !this.decorateMode,
          interact: this.inspectRouteBoard,
        },
        {
          position: { x: 150, y: 196 },
          action: "Rest by the hearth",
          priority: 2,
          canInteract: () => !this.decorateMode,
          interact: this.restByHearth,
        },
        {
          position: { x: 480, y: 497 },
          action: "Leave",
          priority: 1,
          canInteract: () => !this.decorateMode,
          interact: this.leaveHouse,
        },
      ],
      (prompt) => this.hud.setInteractionPrompt(prompt),
      () => this.gameAudio.playInteraction(),
    );

    const keyboard = this.input.keyboard;
    if (keyboard !== null) {
      this.decorateKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.C);
      this.removeKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.R);
      this.cycleKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.F);
    }

    this.decorateBanner = this.add
      .text(480, 18, "", {
        color: "#f0d8a4",
        backgroundColor: "#21382d",
        fontFamily: "sans-serif",
        fontSize: "10px",
        padding: { x: 8, y: 4 },
      })
      .setOrigin(0.5, 0)
      .setDepth(9000)
      .setVisible(false);

    const initialId = this.unlockedFurniture[0] ?? "oak_table";
    this.ghostPreview = this.add
      .image(480, 270, `furniture-${initialId}`)
      .setAlpha(0.7)
      .setDepth(8900)
      .setVisible(false);

    this.input.on(Phaser.Input.Events.POINTER_DOWN, this.handlePointerPlace, this);
    this.hud.showNotice("Press C to decorate your cottage.");

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.handleShutdown, this);
  }

  override update(time: number, delta: number): void {
    this.playerNameplate.update();
    const inputEnabled = !this.hud.isInputCaptured;
    this.movement.setEnabled(inputEnabled);
    this.interactions.setEnabled(inputEnabled && !this.decorateMode);
    this.movement.update(time);
    this.gameAudio.updateFootsteps(
      delta,
      this.movement.isMoving,
      this.movement.isSprinting,
      "wood",
    );
    this.interactions.update();

    if (!inputEnabled) {
      return;
    }

    if (Phaser.Input.Keyboard.JustDown(this.decorateKey)) {
      this.toggleDecorateMode();
    }

    if (this.decorateMode) {
      if (Phaser.Input.Keyboard.JustDown(this.cycleKey)) {
        this.selectedCatalogIndex =
          (this.selectedCatalogIndex + 1) % this.unlockedFurniture.length;
        this.updateDecorateBanner();
      }
      if (Phaser.Input.Keyboard.JustDown(this.removeKey)) {
        this.removeNearestFurniture();
      }

      const pointer = this.input.activePointer;
      const sx = snapToFurnitureGrid(pointer.worldX);
      const sy = snapToFurnitureGrid(pointer.worldY);
      const currentId =
        this.unlockedFurniture[this.selectedCatalogIndex] ?? "oak_table";
      this.ghostPreview
        .setTexture(`furniture-${currentId}`)
        .setPosition(sx, sy)
        .setVisible(true);

      const valid = canPlaceFurniture(sx, sy, currentId, this.placedFurniture);
      this.ghostPreview.setTint(valid ? 0x9be3a0 : 0xf07c67);
    }
  }

  private toggleDecorateMode(): void {
    this.decorateMode = !this.decorateMode;
    this.decorateBanner.setVisible(this.decorateMode);
    this.ghostPreview.setVisible(this.decorateMode);
    if (this.decorateMode) {
      this.hud.setInteractionPrompt(null);
      this.updateDecorateBanner();
    }
    this.gameAudio.playUiConfirm();
  }

  private updateDecorateBanner(): void {
    const id = this.unlockedFurniture[this.selectedCatalogIndex] ?? "oak_table";
    const def = FURNITURE_CATALOG[id];
    this.decorateBanner.setText(
      `DECORATE: ${def.name} · [Click] Place · [F] Next item · [R] Remove nearest · [C] Done`,
    );
  }

  private readonly handlePointerPlace = (pointer: Phaser.Input.Pointer): void => {
    if (!this.decorateMode || !pointer.leftButtonDown() || this.hud.isInputCaptured) {
      return;
    }

    const sx = snapToFurnitureGrid(pointer.worldX);
    const sy = snapToFurnitureGrid(pointer.worldY);
    const currentId =
      this.unlockedFurniture[this.selectedCatalogIndex] ?? "oak_table";

    if (!canPlaceFurniture(sx, sy, currentId, this.placedFurniture)) {
      this.hud.showNotice("Cannot place furniture there.");
      return;
    }

    const item: PlacedFurnitureItem = {
      id: `furn-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      furnitureId: currentId,
      x: sx,
      y: sy,
    };
    this.placedFurniture.push(item);
    this.spawnPlacedFurniture(item);
    this.onUpdateFurniture(this.placedFurniture);
    this.gameAudio.playUiConfirm();
  };

  private removeNearestFurniture(): void {
    let nearestIndex = -1;
    let nearestDist = 90 * 90;
    this.placedFurniture.forEach((item, index) => {
      const dx = item.x - this.player.x;
      const dy = item.y - this.player.y;
      const dist = dx * dx + dy * dy;
      if (dist < nearestDist) {
        nearestDist = dist;
        nearestIndex = index;
      }
    });

    if (nearestIndex < 0) {
      this.hud.showNotice("Stand near a placed item to remove it.");
      return;
    }

    const [removed] = this.placedFurniture.splice(nearestIndex, 1);
    if (removed !== undefined) {
      this.furnitureSprites.get(removed.id)?.destroy();
      this.furnitureSprites.delete(removed.id);
      const col = this.furnitureColliders.get(removed.id);
      if (col !== undefined) {
        this.blockers.remove(col, true, true);
        this.furnitureColliders.delete(removed.id);
      }
      this.onUpdateFurniture(this.placedFurniture);
      this.gameAudio.playUiConfirm();
    }
  }

  private spawnPlacedFurniture(item: PlacedFurnitureItem): void {
    const def = FURNITURE_CATALOG[item.furnitureId];
    const sprite = this.add
      .image(item.x, item.y, `furniture-${item.furnitureId}`)
      .setOrigin(0.5, 0.5)
      .setDepth(def.solid ? item.y : -975);
    this.furnitureSprites.set(item.id, sprite);

    if (def.solid) {
      const col = this.add
        .rectangle(item.x, item.y + 4, def.width - 4, def.height - 8, 0, 0)
        .setVisible(false);
      this.physics.add.existing(col, true);
      this.blockers.add(col);
      this.furnitureColliders.set(item.id, col);
    }
  }

  private readonly leaveHouse = (): void => {
    this.hud.setInteractionPrompt(null);
    this.scene.stop();
    this.onLeave();
  };

  private readonly restByHearth = (): void => {
    this.onRest();
    this.gameAudio.playUiConfirm();
    this.hud.showNotice("You warm your hands by the hearth. Health restored.");
  };

  private readonly inspectRouteBoard = (): void => {
    this.routeClueRevealed = true;
    this.routeClue.setVisible(true);
    this.onStoryEvent("inspected-route-board");
    this.gameAudio.playMischief();
    this.hud.showDialogue(
      "A second route",
      [
        "Someone drew the creek bend twice, then connected the copies with a path that is not on the map.",
      ],
      () => undefined,
    );
  };

  private addFurnitureBlocker(
    blockers: Phaser.Physics.Arcade.StaticGroup,
    x: number,
    y: number,
    width: number,
    height: number,
  ): void {
    const obstacle = this.add.rectangle(x, y, width, height, 0, 0);
    this.physics.add.existing(obstacle, true);
    obstacle.setVisible(false);
    blockers.add(obstacle);
  }

  private handleShutdown(): void {
    this.input.off(Phaser.Input.Events.POINTER_DOWN, this.handlePointerPlace, this);
    this.interactions.destroy();
    this.hud.setInteractionPrompt(null);
  }
}
