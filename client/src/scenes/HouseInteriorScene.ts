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
import { FootstepEffects } from "../systems/FootstepEffects";
import { InteractionSystem } from "../systems/InteractionSystem";
import { PlayerMovement } from "../systems/PlayerMovement";
import { Inventory } from "../systems/Inventory";
import { STORAGE_CHEST_CAPACITY, type StoredChestData } from "../systems/StorageChest";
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
  readonly inventory: Inventory;
  readonly profile: CharacterProfile;
  readonly placedFurniture: readonly PlacedFurnitureItem[];
  readonly unlockedFurniture: readonly FurnitureId[];
  readonly houseStorageChests: readonly StoredChestData[];
  readonly onUpdateFurniture: (items: readonly PlacedFurnitureItem[]) => void;
  readonly onUpdateHouseStorageChests: (items: readonly StoredChestData[]) => void;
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
    "inventory" in value && value.inventory instanceof Inventory &&
    "profile" in value &&
    isCharacterProfile(value.profile) &&
    "houseStorageChests" in value && Array.isArray(value.houseStorageChests) &&
    "onUpdateHouseStorageChests" in value && typeof value.onUpdateHouseStorageChests === "function" &&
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
  private inventory!: Inventory;
  private onUpdateFurniture!: (items: readonly PlacedFurnitureItem[]) => void;
  private onStoryEvent!: (event: ChapterEvent) => void;
  private onRest!: () => void;
  private onLeave!: () => void;
  private movement!: PlayerMovement;
  private footstepEffects!: FootstepEffects;
  private interactions!: InteractionSystem;
  private player!: TemporaryExplorer;
  private playerNameplate!: CharacterNameplate;
  private routeClue!: Phaser.GameObjects.Graphics;
  private routeClueRevealed = false;

  private blockers!: Phaser.Physics.Arcade.StaticGroup;
  private placedFurniture: PlacedFurnitureItem[] = [];
  private unlockedFurniture: readonly FurnitureId[] = [];
  private houseStorageChests: StoredChestData[] = [];
  private readonly chestInventories = new Map<string, Inventory>();
  private readonly chestInventoryUnsubscribes = new Map<string, () => void>();
  private readonly chestTargets = new Map<string, import("../systems/InteractionSystem").InteractionTarget>();
  private onUpdateHouseStorageChests!: (items: readonly StoredChestData[]) => void;
  private furnitureSprites = new Map<string, Phaser.GameObjects.Image>();
  private furnitureColliders = new Map<string, Phaser.GameObjects.Rectangle>();
  private decorateMode = false;
  private selectedCatalogIndex = 0;
  private decorateBanner!: Phaser.GameObjects.Text;
  private ghostPreview!: Phaser.GameObjects.Image;
  private ghostFootprint!: Phaser.GameObjects.Graphics;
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
    this.hud.setCustomizeCharacterHandler(null);
    this.gameAudio = data.gameAudio;
    this.inventory = data.inventory;
    this.profile = data.profile;
    this.placedFurniture = [...data.placedFurniture];
    this.unlockedFurniture = [...new Set([...data.unlockedFurniture, "storage_chest" as const])];
    this.houseStorageChests = [...data.houseStorageChests];
    this.onUpdateFurniture = data.onUpdateFurniture;
    this.onUpdateHouseStorageChests = data.onUpdateHouseStorageChests;
    this.onStoryEvent = data.onStoryEvent;
    this.onRest = data.onRest;
    this.onLeave = data.onLeave;
    this.decorateMode = false;
    this.selectedCatalogIndex = 0;
    this.furnitureSprites.clear();
    this.furnitureColliders.clear();
    this.chestInventories.clear();
    this.chestInventoryUnsubscribes.clear();
    this.chestTargets.clear();

    let repairedHouseChestData = false;
    for (const item of this.placedFurniture) {
      if (item.furnitureId !== "storage_chest") continue;
      if (!this.houseStorageChests.some((chest) => chest.id === item.id)) {
        this.houseStorageChests.push({ id: item.id, x: item.x, y: item.y, slots: [], location: "house" });
        repairedHouseChestData = true;
      }
    }
    for (const chest of this.houseStorageChests) {
      const inventory = new Inventory(STORAGE_CHEST_CAPACITY);
      inventory.restore(chest.slots);
      this.chestInventories.set(chest.id, inventory);
    }
    if (repairedHouseChestData) this.onUpdateHouseStorageChests(this.houseStorageChests);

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
    if (this.textures.exists("pack-interior-bed")) {
      this.add
        .image(812, 366, "pack-interior-bed")
        .setOrigin(0.5)
        .setDepth(366);
    }

    this.physics.world.setBounds(0, 0, 960, 540);
    this.blockers = this.physics.add.staticGroup();
    this.addFurnitureBlocker(this.blockers, 150, 164, 92, 48);
    this.addFurnitureBlocker(this.blockers, 810, 158, 108, 38);
    this.addFurnitureBlocker(this.blockers, 480, 293, 104, 37);
    this.addFurnitureBlocker(this.blockers, 812, 366, 26, 34);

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
    this.footstepEffects = new FootstepEffects(this);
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
    this.placedFurniture
      .filter((item) => item.furnitureId === "storage_chest")
      .forEach((item) => this.addHouseChestTarget(item));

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
    this.ghostFootprint = this.add.graphics().setDepth(8899).setVisible(false);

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
    this.footstepEffects.update(
      delta,
      this.player.x,
      this.player.y,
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

      this.updateFurniturePreview(this.input.activePointer);
    }
  }

  private updateFurniturePreview(pointer: Phaser.Input.Pointer): void {
    const worldPointer = pointer.positionToCamera(this.cameras.main);
    if (!(worldPointer instanceof Phaser.Math.Vector2)) return;
    const sx = snapToFurnitureGrid(worldPointer.x);
    const sy = snapToFurnitureGrid(worldPointer.y);
    const currentId = this.unlockedFurniture[this.selectedCatalogIndex] ?? "oak_table";
    this.ghostPreview
      .setTexture(currentId === "storage_chest" ? "storage-chest-closed" : `furniture-${currentId}`)
      .setOrigin(0.5, currentId === "storage_chest" ? 1 : 0.5)
      .setScale(currentId === "storage_chest" ? 0.09 : 1)
      .setPosition(sx, sy)
      .setVisible(true);

    const valid = canPlaceFurniture(sx, sy, currentId, this.placedFurniture);
    this.ghostPreview.setTint(valid ? 0x9be3a0 : 0xf07c67);
    this.ghostFootprint.clear();
    this.ghostFootprint.setVisible(currentId === "storage_chest");
    if (currentId === "storage_chest") {
      this.ghostFootprint.fillStyle(valid ? 0x7dda9d : 0xf06d67, 0.28);
      this.ghostFootprint.fillRect(sx - 14, sy - 12, 28, 12);
      this.ghostFootprint.lineStyle(2, valid ? 0x9bebb3 : 0xff9e8d, 0.9);
      this.ghostFootprint.strokeRect(sx - 14, sy - 12, 28, 12);
    }
  }

  private toggleDecorateMode(): void {
    this.decorateMode = !this.decorateMode;
    this.decorateBanner.setVisible(this.decorateMode);
    this.ghostPreview.setVisible(this.decorateMode);
    if (!this.decorateMode) this.ghostFootprint.setVisible(false);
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

    const worldPointer = pointer.positionToCamera(this.cameras.main);
    if (!(worldPointer instanceof Phaser.Math.Vector2)) return;
    const sx = snapToFurnitureGrid(worldPointer.x);
    const sy = snapToFurnitureGrid(worldPointer.y);
    const currentId =
      this.unlockedFurniture[this.selectedCatalogIndex] ?? "oak_table";
    this.updateFurniturePreview(pointer);

    if (!canPlaceFurniture(sx, sy, currentId, this.placedFurniture)) {
      this.hud.showNotice("Cannot place furniture there.");
      return;
    }

    const chestStackIndex = currentId === "storage_chest"
      ? this.inventory.getSnapshot().slots.findIndex((stack) => stack?.itemId === "storage_chest")
      : -1;
    const chestStack = chestStackIndex < 0 ? null : this.inventory.getSnapshot().slots[chestStackIndex] ?? null;
    const carriedRecord = chestStack?.instanceId === undefined
      ? undefined
      : this.houseStorageChests.find((record) => record.id === chestStack.instanceId && record.location === "carried");
    if (chestStack?.instanceId !== undefined && carriedRecord === undefined) {
      this.hud.showNotice("This chest's saved contents could not be found; it has been left in your pack.");
      return;
    }
    const chestId = carriedRecord?.id ?? `house-chest-${globalThis.crypto.randomUUID().replace(/-/g, "")}`;
    const item: PlacedFurnitureItem = {
      id: currentId === "storage_chest"
        ? chestId
        : `furn-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      furnitureId: currentId,
      x: sx,
      y: sy,
    };
    if (currentId === "storage_chest") {
      const chest: StoredChestData = {
        ...(carriedRecord ?? { id: item.id, x: sx, y: sy, slots: [] }),
        x: sx,
        y: sy,
        location: "house",
      };
      this.houseStorageChests = this.houseStorageChests.filter((record) => record.id !== item.id);
      this.houseStorageChests.push(chest);
      const inventory = new Inventory(STORAGE_CHEST_CAPACITY);
      inventory.restore(chest.slots);
      this.chestInventories.set(item.id, inventory);
      this.onUpdateHouseStorageChests(this.houseStorageChests);
    }
    this.placedFurniture.push(item);
    this.spawnPlacedFurniture(item);
    if (currentId === "storage_chest") this.addHouseChestTarget(item);
    this.onUpdateFurniture(this.placedFurniture);
    if (chestStack !== null) {
      const removed = chestStack.instanceId === undefined
        ? this.inventory.removeFromSlot(chestStackIndex, 1).ok
        : this.inventory.removeInstance("storage_chest", chestStack.instanceId);
      if (!removed) {
        this.hud.showNotice("The chest changed before it could be placed.");
        return;
      }
    }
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

    const selected = this.placedFurniture[nearestIndex];
    if (selected?.furnitureId === "storage_chest") {
      this.hud.showNotice("Open the chest and choose Recover chest to carry it safely.");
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
      if (removed.furnitureId === "storage_chest") {
        const target = this.chestTargets.get(removed.id);
        if (target !== undefined) this.interactions.removeTarget(target);
        this.chestTargets.delete(removed.id);
        this.chestInventoryUnsubscribes.get(removed.id)?.();
        this.chestInventoryUnsubscribes.delete(removed.id);
        this.chestInventories.delete(removed.id);
        this.houseStorageChests = this.houseStorageChests.filter((chest) => chest.id !== removed.id);
        this.onUpdateHouseStorageChests(this.houseStorageChests);
      }
      this.onUpdateFurniture(this.placedFurniture);
      this.gameAudio.playUiConfirm();
    }
  }

  private spawnPlacedFurniture(item: PlacedFurnitureItem): void {
    const def = FURNITURE_CATALOG[item.furnitureId];
    const isChest = item.furnitureId === "storage_chest";
    const sprite = this.add.image(
      item.x,
      item.y,
      isChest ? "storage-chest-closed" : `furniture-${item.furnitureId}`,
    )
      .setOrigin(0.5, isChest ? 1 : 0.5)
      .setScale(isChest ? 0.09 : 1)
      .setDepth(def.solid ? item.y : -975);
    this.furnitureSprites.set(item.id, sprite);

    if (def.solid) {
      const col = this.add
        .rectangle(item.x, isChest ? item.y - 6 : item.y + 4, isChest ? 28 : def.width - 4, isChest ? 12 : def.height - 8, 0, 0)
        .setVisible(false);
      this.physics.add.existing(col, true);
      this.blockers.add(col);
      this.furnitureColliders.set(item.id, col);
    }
  }

  private addHouseChestTarget(item: PlacedFurnitureItem): void {
    const target: import("../systems/InteractionSystem").InteractionTarget = {
      position: { x: item.x, y: item.y },
      action: "Open house chest",
      priority: 3,
      canInteract: () => !this.decorateMode,
      interact: () => this.openHouseChest(item.id),
    };
    this.chestTargets.set(item.id, target);
    this.interactions.addTarget(target);
  }

  private openHouseChest(id: string): void {
    const inventory = this.chestInventories.get(id);
    const sprite = this.furnitureSprites.get(id);
    if (inventory === undefined || sprite === undefined) return;
    sprite.setTexture("storage-chest-open");
    this.gameAudio.playContainer();
    this.chestInventoryUnsubscribes.get(id)?.();
    const persistSlots = (slots: readonly import("../systems/Inventory").InventorySlot[]): void => {
      this.houseStorageChests = this.houseStorageChests.map((chest) =>
        chest.id === id ? { ...chest, slots } : chest,
      );
      this.onUpdateHouseStorageChests(this.houseStorageChests);
    };
    this.chestInventoryUnsubscribes.set(id, inventory.subscribe(({ slots }) => persistSlots(slots)));
    this.hud.openChestStorage(inventory, () => {
      if (sprite.active) sprite.setTexture("storage-chest-closed");
      this.chestInventoryUnsubscribes.get(id)?.();
      this.chestInventoryUnsubscribes.delete(id);
      persistSlots(inventory.getSnapshot().slots);
    }, () => this.recoverHouseChest(id, inventory));
  }

  private recoverHouseChest(id: string, chestInventory: Inventory): boolean {
    if (!this.hud.isPickaxeEquipped ||
      !this.inventory.getSnapshot().slots.some((slot) => slot?.itemId === "explorer_pick")) {
      this.hud.showNotice("Equip your Ironwood Pickaxe before breaking this chest.");
      return false;
    }
    const itemIndex = this.placedFurniture.findIndex((item) => item.id === id && item.furnitureId === "storage_chest");
    const item = this.placedFurniture[itemIndex];
    if (item === undefined) return false;
    const record = this.houseStorageChests.find((entry) => entry.id === id);
    if (record === undefined) return false;
    const carried: StoredChestData = {
      ...record,
      slots: chestInventory.getSnapshot().slots,
      location: "carried",
    };
    const recovered = this.inventory.addInstance("storage_chest", id, () => {
      this.houseStorageChests = this.houseStorageChests.map((entry) => entry.id === id ? carried : entry);
      this.placedFurniture.splice(itemIndex, 1);
      this.furnitureSprites.get(id)?.destroy();
      this.furnitureSprites.delete(id);
      const blocker = this.furnitureColliders.get(id);
      if (blocker !== undefined) {
        this.blockers.remove(blocker, true, true);
        this.furnitureColliders.delete(id);
      }
      const target = this.chestTargets.get(id);
      if (target !== undefined) this.interactions.removeTarget(target);
      this.chestTargets.delete(id);
      this.onUpdateHouseStorageChests(this.houseStorageChests);
      this.onUpdateFurniture(this.placedFurniture);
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
  }

  private readonly leaveHouse = (): void => {
    this.hud.setInteractionPrompt(null);
    this.gameAudio.playDoor();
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
    this.chestInventoryUnsubscribes.forEach((unsubscribe) => unsubscribe());
    this.chestInventoryUnsubscribes.clear();
    this.interactions.destroy();
    this.hud.setInteractionPrompt(null);
  }
}
