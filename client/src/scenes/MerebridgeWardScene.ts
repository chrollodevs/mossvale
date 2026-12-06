import Phaser from "phaser";

import { GameAudioController, type FootstepSurface } from "../audio/GameAudioController";
import { SoundtrackController } from "../audio/SoundtrackController";
import { CharacterNameplate } from "../entities/CharacterNameplate";
import { TemporaryExplorer } from "../entities/TemporaryExplorer";
import { isCharacterProfile, type CharacterProfile } from "../systems/CharacterProfile";
import { CurrencyWallet } from "../systems/EconomySystem";
import { FootstepEffects } from "../systems/FootstepEffects";
import { InteractionSystem, type InteractionTarget } from "../systems/InteractionSystem";
import { Inventory } from "../systems/Inventory";
import { PlayerMovement } from "../systems/PlayerMovement";
import type { WorldEnvironmentSystem } from "../systems/WorldEnvironmentSystem";
import { GameHud } from "../ui/GameHud";
import {
  isMerebridgeRiverBlocked,
  isMerebridgeWaterTile,
  MEREBRIDGE_BRIDGE_X,
  MEREBRIDGE_TILE_SIZE,
  MEREBRIDGE_WORLD_HEIGHT,
  MEREBRIDGE_WORLD_WIDTH,
  merebridgeRiverCenterAt,
} from "../world/MerebridgeTerrain";
import { WeatherOverlay } from "../world/WeatherOverlay";
import { MerebridgeRiversideInteriorScene } from "./MerebridgeRiversideInteriorScene";
import { MerebridgeTavernInteriorScene } from "./MerebridgeTavernInteriorScene";

interface MerebridgeLaunchData {
  readonly hud: GameHud;
  readonly gameAudio: GameAudioController;
  readonly soundtrack: SoundtrackController;
  readonly profile: CharacterProfile;
  readonly inventory: Inventory;
  readonly wallet: CurrencyWallet;
  readonly openedCaches: Set<string>;
  readonly environment: WorldEnvironmentSystem;
  readonly onSave: () => void;
  readonly onLeaveToMossvale: () => void;
}

function isLaunchData(value: unknown): value is MerebridgeLaunchData {
  if (typeof value !== "object" || value === null) return false;
  return (
    "hud" in value && value.hud instanceof GameHud &&
    "gameAudio" in value && value.gameAudio instanceof GameAudioController &&
    "soundtrack" in value && value.soundtrack instanceof SoundtrackController &&
    "profile" in value && isCharacterProfile(value.profile) &&
    "inventory" in value && value.inventory instanceof Inventory &&
    "wallet" in value && value.wallet instanceof CurrencyWallet &&
    "openedCaches" in value && value.openedCaches instanceof Set &&
    "onSave" in value && typeof value.onSave === "function" &&
    "onLeaveToMossvale" in value && typeof value.onLeaveToMossvale === "function"
  );
}

const WORLD_WIDTH = MEREBRIDGE_WORLD_WIDTH;
const WORLD_HEIGHT = MEREBRIDGE_WORLD_HEIGHT;
const TILE_SIZE = MEREBRIDGE_TILE_SIZE;
const BRIDGE_X = MEREBRIDGE_BRIDGE_X;
const INN = { x: 560, y: 190, doorX: 698, doorY: 420 };
const HOUSE = { x: 1225, y: 220, doorX: 1398, doorY: 434 };

// 16px source grid. The west arrival joins the inn court, then a narrower lane
// connects the market, Riverside House and the old gate. The creek and bridge
// occupy the south third, with a small walkable bank beyond the crossing.

function terrainHash(column: number, row: number): number {
  let value = Math.imul(column + 1, 0x45d9f3b) ^ Math.imul(row + 1, 0x119de1f3);
  value = Math.imul(value ^ (value >>> 16), 0x45d9f3b);
  return (value ^ (value >>> 16)) >>> 0;
}

function distanceToSegment(
  x: number,
  y: number,
  startX: number,
  startY: number,
  endX: number,
  endY: number,
): number {
  const dx = endX - startX;
  const dy = endY - startY;
  const lengthSquared = dx * dx + dy * dy;
  const ratio = lengthSquared === 0
    ? 0
    : Phaser.Math.Clamp(((x - startX) * dx + (y - startY) * dy) / lengthSquared, 0, 1);
  return Math.hypot(x - (startX + ratio * dx), y - (startY + ratio * dy));
}

/** The Pixel Crawler lakeside village expands into Merebridge Ward. */
export class MerebridgeWardScene extends Phaser.Scene {
  static readonly KEY = "merebridge-ward";

  private launchData!: MerebridgeLaunchData;
  private player!: TemporaryExplorer;
  private nameplate!: CharacterNameplate;
  private movement!: PlayerMovement;
  private footstepEffects!: FootstepEffects;
  private interactions!: InteractionSystem;
  private weather!: WeatherOverlay;
  private transitioning = false;
  private readonly wardChimeVisuals = new Map<string, Phaser.GameObjects.Image>();
  private readonly wardChimePulses = new Map<string, Phaser.GameObjects.Sprite>();
  private outsideCollider!: Phaser.Physics.Arcade.Collider;
  private outsideBlockers!: Phaser.Physics.Arcade.StaticGroup;

  constructor() {
    super(MerebridgeWardScene.KEY);
  }

  create(input?: unknown): void {
    if (!isLaunchData(input)) {
      throw new Error("Merebridge Ward requires a profile and shared game state.");
    }
    this.launchData = input;
    this.transitioning = false;
    this.createGround();

    this.outsideBlockers = this.physics.add.staticGroup();
    this.createOutdoorVillage();

    this.physics.world.setBounds(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    this.player = new TemporaryExplorer(this, 250, 430, input.profile.appearanceId);
    this.launchData.hud.setCustomizeCharacterHandler(null);
    this.nameplate = new CharacterNameplate(this, this.player, input.profile.name);
    this.outsideCollider = this.physics.add.collider(this.player, this.outsideBlockers);

    const camera = this.cameras.main;
    camera.setBounds(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    camera.setZoom(1.04);
    camera.setRoundPixels(true);
    camera.startFollow(this.player, true, 0.12, 0.12);
    camera.fadeIn(240, 23, 39, 32);

    this.movement = new PlayerMovement(this, this.player);
    this.footstepEffects = new FootstepEffects(this);
    this.weather = new WeatherOverlay(this);
    this.createInteractionMode();
    this.launchData.soundtrack.setZone("exploration");
    this.launchData.hud.showNotice("Merebridge Ward — follow the stone path toward the old gate.");
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.handleShutdown, this);
  }

  override update(time: number, delta: number): void {
    const weather = this.launchData.environment.getSnapshot();
    this.weather.update(delta, weather);
    this.launchData.gameAudio.setRainIntensity(weather.rainIntensity);
    this.nameplate.update();
    const inputEnabled = !this.transitioning && !this.launchData.hud.isInputCaptured;
    this.movement.setEnabled(inputEnabled);
    this.interactions.setEnabled(inputEnabled);
    if (inputEnabled) this.movement.update(time);
    const moving = inputEnabled && this.movement.isMoving;
    const sprinting = moving && this.movement.isSprinting;
    const surface = this.surfaceAt(this.player.x, this.player.y);
    this.launchData.gameAudio.updateFootsteps(delta, moving, sprinting, surface);
    this.footstepEffects.update(delta, this.player.x, this.player.y, moving, sprinting, surface);
    this.interactions.update();

    this.player.setDepth(this.player.y);
  }

  private surfaceAt(x: number, y: number): FootstepSurface {
    const onBridge = Math.abs(x - BRIDGE_X) <= 30 && y >= 450 && y <= 710;
    if (onBridge) return "wood";

    const onMainPath = y >= 398 && y <= 442 &&
      (x <= 545 || (x >= 825 && x <= 1780));
    const inPlaza =
      (x >= 500 && x < 900 && y >= 334 && y < 500) ||
      (x >= 915 && x < 1165 && y >= 338 && y < 468) ||
      (x >= 1645 && x < 1840 && y >= 330 && y < 495);
    const onSouthBankPath = x >= 1090 && x <= 1345 && y >= 728 && y <= 765;
    return onMainPath || inPlaza || onSouthBankPath ? "stone" : "grass";
  }

  private createGround(): void {
    const villageDetails = this.textures.get("pack-village-ground").getSourceImage();
    const base = this.textures.get("pack-village-base").getSourceImage();
    const structures = this.textures.get("pack-village-structures").getSourceImage();
    const floors = this.textures.get("pack-floors-tiles").getSourceImage();
    const waterTiles = this.textures.get("pack-water-tiles").getSourceImage();
    if (!(villageDetails instanceof HTMLImageElement || villageDetails instanceof HTMLCanvasElement) ||
        !(base instanceof HTMLImageElement || base instanceof HTMLCanvasElement)) {
      throw new Error("Merebridge Ward's ground artwork failed to load.");
    }
    if (!(structures instanceof HTMLImageElement || structures instanceof HTMLCanvasElement)) {
      throw new Error("Merebridge Ward's village buildings failed to load.");
    }
    if (!(floors instanceof HTMLImageElement || floors instanceof HTMLCanvasElement)) {
      throw new Error("Merebridge Ward's path tiles failed to load.");
    }
    if (!(waterTiles instanceof HTMLImageElement || waterTiles instanceof HTMLCanvasElement)) {
      throw new Error("Merebridge Ward's water tiles failed to load.");
    }

    if (this.textures.exists("merebridge-ground-full")) this.textures.remove("merebridge-ground-full");
    const ground = this.textures.createCanvas("merebridge-ground-full", WORLD_WIDTH, WORLD_HEIGHT);
    if (ground === null) throw new Error("Could not create Merebridge ground texture.");
    const context = ground.getContext();
    context.imageSmoothingEnabled = false;

    // Build the lawn from native 16px samples of the pack's authored grass
    // texture. This avoids enlarging the 640px background or repeating its
    // shoreline every 640px across the ward.
    const groundTileCountX = Math.ceil(WORLD_WIDTH / TILE_SIZE);
    const groundTileCountY = Math.ceil(WORLD_HEIGHT / TILE_SIZE);
    const sourceTiles = 640 / TILE_SIZE;
    for (let row = 0; row < groundTileCountY; row += 1) {
      for (let column = 0; column < groundTileCountX; column += 1) {
        const seed = terrainHash(column, row);
        const sourceX = (seed % sourceTiles) * TILE_SIZE;
        const sourceY = (Math.floor(seed / sourceTiles) % sourceTiles) * TILE_SIZE;
        context.drawImage(
          base,
          sourceX, sourceY, TILE_SIZE, TILE_SIZE,
          column * TILE_SIZE, row * TILE_SIZE, TILE_SIZE, TILE_SIZE,
        );
      }
    }

    // Keep the pack's authored grove, fenced garden, and stepping-stone trail
    // at the west entrance. Its original shore is below this crop and is
    // deliberately omitted; the river is composed once across the whole map.
    const detailCanvas = document.createElement("canvas");
    detailCanvas.width = 640;
    detailCanvas.height = 460;
    const detailContext = detailCanvas.getContext("2d", { willReadFrequently: true });
    if (detailContext === null) throw new Error("Could not prepare Merebridge ground details.");
    detailContext.drawImage(villageDetails, 0, 0, 640, 460);
    const detailPixels = detailContext.getImageData(0, 0, 640, 460);
    const baseCanvas = document.createElement("canvas");
    baseCanvas.width = 640;
    baseCanvas.height = 460;
    const baseContext = baseCanvas.getContext("2d", { willReadFrequently: true });
    if (baseContext === null) throw new Error("Could not inspect Merebridge grass artwork.");
    baseContext.drawImage(base, 0, 0, 640, 460);
    const basePixels = baseContext.getImageData(0, 0, 640, 460).data;
    for (let index = 0; index < detailPixels.data.length; index += 4) {
      const sourceY = Math.floor(index / 4 / 640);
      const red = detailPixels.data[index] ?? 0;
      const green = detailPixels.data[index + 1] ?? 0;
      const blue = detailPixels.data[index + 2] ?? 0;
      const sameGround = Math.abs((detailPixels.data[index] ?? 0) - (basePixels[index] ?? 0)) < 12 &&
        Math.abs((detailPixels.data[index + 1] ?? 0) - (basePixels[index + 1] ?? 0)) < 12 &&
        Math.abs((detailPixels.data[index + 2] ?? 0) - (basePixels[index + 2] ?? 0)) < 12;
      const oldWater = blue > red * 1.18 && blue > green * 1.08;
      const oldShore = sourceY > 420 && red > green * 1.14 && green > blue * 1.12;
      if (sameGround || oldWater || oldShore) detailPixels.data[index + 3] = 0;
    }
    detailContext.putImageData(detailPixels, 0, 0);
    // The pack crop contains isolated dark pixels and shore fragments outside
    // the authored garden/path silhouette. Avoid compositing those keying
    // artifacts over the region's continuous ground layer.
    // (The source remains available for future use as a whole composed area.)

    const roads = [
      { points: [[80, 448], [185, 428], [305, 414], [420, 424], [520, 420]], radius: 18 },
      { points: [[840, 423], [930, 414], [1030, 414], [1155, 416], [1260, 416], [1398, 425], [1510, 414], [1645, 420], [1760, 420]], radius: 16 },
      { points: [[INN.doorX, 420], [INN.doorX, 452]], radius: 18 },
      { points: [[HOUSE.doorX, 434], [HOUSE.doorX, 461]], radius: 18 },
      { points: [[BRIDGE_X, 414], [BRIDGE_X - 8, 490], [BRIDGE_X + 4, 555], [BRIDGE_X + 8, 635], [BRIDGE_X, 728]], radius: 19 },
      { points: [[BRIDGE_X, 728], [1120, 748], [1220, 750], [1325, 744]], radius: 14 },
    ] as const;
    const plazas = [
      { left: 500, top: 334, right: 900, bottom: 500 },
      { left: 915, top: 338, right: 1165, bottom: 468 },
      { left: 1645, top: 330, right: 1840, bottom: 495 },
    ] as const;
    const inPlaza = (x: number, y: number): boolean => plazas.some((plaza) =>
      x >= plaza.left && x < plaza.right && y >= plaza.top && y < plaza.bottom);
    const onRoad = (x: number, y: number): boolean => inPlaza(x, y) || roads.some((road) => {
      for (let index = 1; index < road.points.length; index += 1) {
        const start = road.points[index - 1];
        const end = road.points[index];
        if (start !== undefined && end !== undefined &&
            distanceToSegment(x, y, start[0], start[1], end[0], end[1]) <= road.radius) return true;
      }
      return false;
    });
    const floorPixels = document.createElement("canvas");
    floorPixels.width = floors.width;
    floorPixels.height = floors.height;
    const floorContext = floorPixels.getContext("2d");
    if (floorContext === null) throw new Error("Could not prepare Merebridge's stone road tiles.");
    floorContext.imageSmoothingEnabled = false;
    floorContext.drawImage(floors, 0, 0);
    const isRoad = (column: number, row: number): boolean =>
      column >= 0 && row >= 0 && column < groundTileCountX && row < groundTileCountY &&
      onRoad(column * TILE_SIZE + TILE_SIZE / 2, row * TILE_SIZE + TILE_SIZE / 2);
    for (let row = 0; row < groundTileCountY; row += 1) {
      for (let column = 0; column < groundTileCountX; column += 1) {
        if (!isRoad(column, row)) continue;
        const seed = terrainHash(column, row);
        const neighbors = [
          isRoad(column, row - 1), isRoad(column, row + 1),
          isRoad(column - 1, row), isRoad(column + 1, row),
          isRoad(column - 1, row - 1), isRoad(column + 1, row - 1),
          isRoad(column - 1, row + 1), isRoad(column + 1, row + 1),
        ];
        const [north, south, west, east, northwest, northeast, southwest, southeast] = neighbors;
        const perimeter = neighbors.some((present) => !present);
        let sourceX = seed % 5 === 0 ? 288 : seed % 2 === 0 ? 256 : 272;
        let sourceY = seed % 3 === 0 ? 32 : 16;
        if (perimeter) {
          if (!north && !west) [sourceX, sourceY] = [128, 48];
          else if (!north && !east) [sourceX, sourceY] = [96, 48];
          else if (!south && !west) [sourceX, sourceY] = [128, 16];
          else if (!south && !east) [sourceX, sourceY] = [96, 16];
          else if (!north) [sourceX, sourceY] = [seed % 2 === 0 ? 112 : 128, 64];
          else if (!south) [sourceX, sourceY] = [seed % 2 === 0 ? 112 : 96, 0];
          else if (!west) [sourceX, sourceY] = [144, seed % 2 === 0 ? 16 : 32];
          else if (!east) [sourceX, sourceY] = [80, seed % 2 === 0 ? 16 : 32];
          else if (!northwest) [sourceX, sourceY] = [144, 48];
          else if (!northeast) [sourceX, sourceY] = [80, 48];
          else if (!southwest) [sourceX, sourceY] = [144, 16];
          else if (!southeast) [sourceX, sourceY] = [80, 16];
        }
        context.drawImage(floorPixels, sourceX, sourceY, TILE_SIZE, TILE_SIZE,
          column * TILE_SIZE, row * TILE_SIZE, TILE_SIZE, TILE_SIZE);
      }
    }

    // Adapt the Mossvale river composer to this east-west stream. The atlas's
    // 16px shoreline corners remain native scale and its green edge is tuned
    // to Merebridge's own ground palette.
    const waterCanvas = document.createElement("canvas");
    waterCanvas.width = waterTiles.width;
    waterCanvas.height = waterTiles.height;
    const waterContext = waterCanvas.getContext("2d", { willReadFrequently: true });
    const grassCanvas = document.createElement("canvas");
    grassCanvas.width = 640;
    grassCanvas.height = 640;
    const grassContext = grassCanvas.getContext("2d", { willReadFrequently: true });
    if (waterContext === null || grassContext === null) throw new Error("Could not prepare Merebridge water tiles.");
    waterContext.imageSmoothingEnabled = false;
    waterContext.drawImage(waterTiles, 0, 0);
    grassContext.drawImage(base, 0, 0);
    const baseData = grassContext.getImageData(0, 0, 640, 640).data;
    let grassR = 0;
    let grassG = 0;
    let grassB = 0;
    let grassSamples = 0;
    for (let index = 0; index < baseData.length; index += 4) {
      if ((baseData[index + 3] ?? 0) < 200) continue;
      grassR += baseData[index] ?? 0;
      grassG += baseData[index + 1] ?? 0;
      grassB += baseData[index + 2] ?? 0;
      grassSamples += 1;
    }
    const averageGrass = [grassR / grassSamples, grassG / grassSamples, grassB / grassSamples];
    const waterPixels = waterContext.getImageData(0, 0, waterCanvas.width, waterCanvas.height);
    for (let index = 0; index < waterPixels.data.length; index += 4) {
      if ((waterPixels.data[index + 3] ?? 0) === 0) continue;
      const red = waterPixels.data[index] ?? 0;
      const green = waterPixels.data[index + 1] ?? 0;
      const blue = waterPixels.data[index + 2] ?? 0;
      if (green > red + 35 && blue < 40) {
        const tone = (Math.floor(index / 4) % 3) - 1;
        waterPixels.data[index] = Phaser.Math.Clamp(averageGrass[0]! + tone * 5, 0, 255);
        waterPixels.data[index + 1] = Phaser.Math.Clamp(averageGrass[1]! + tone * 5, 0, 255);
        waterPixels.data[index + 2] = Phaser.Math.Clamp(averageGrass[2]! + tone * 3, 0, 255);
      }
    }
    waterContext.putImageData(waterPixels, 0, 0);
    const isWater = (column: number, row: number): boolean =>
      isMerebridgeWaterTile(column, row);
    const bankTile = (column: number, row: number): { x: number; y: number } | null => {
      const n = isWater(column, row - 1);
      const s = isWater(column, row + 1);
      const w = isWater(column - 1, row);
      const e = isWater(column + 1, row);
      if (n && w) return { x: 16, y: 0 };
      if (n && e) return { x: 48, y: 0 };
      if (s && w) return { x: 0, y: 48 };
      if (s && e) return { x: 64, y: 48 };
      if (n) return { x: 32, y: 0 };
      if (s) return { x: 32, y: 64 };
      if (w) return { x: 0, y: 32 };
      if (e) return { x: 64, y: 32 };
      const nw = isWater(column - 1, row - 1);
      const ne = isWater(column + 1, row - 1);
      const sw = isWater(column - 1, row + 1);
      const se = isWater(column + 1, row + 1);
      if (nw) return { x: 16, y: 16 };
      if (ne) return { x: 48, y: 16 };
      if (sw) return { x: 16, y: 48 };
      if (se) return { x: 48, y: 48 };
      return null;
    };
    for (let row = 0; row < groundTileCountY; row += 1) {
      for (let column = 0; column < groundTileCountX; column += 1) {
        const seed = terrainHash(column, row);
        const x = column * TILE_SIZE;
        const y = row * TILE_SIZE;
        if (isWater(column, row)) {
          const sourceX = seed % 3 === 0 ? 32 : 16;
          const sourceY = seed % 11 === 0 ? 80 : 112;
          context.drawImage(waterCanvas, sourceX, sourceY, TILE_SIZE, TILE_SIZE, x, y, TILE_SIZE, TILE_SIZE);
        } else {
          const bank = bankTile(column, row);
          if (bank !== null) {
            const variant = seed % 2 === 0 ? 0 : 96;
            context.drawImage(waterCanvas, bank.x + variant, bank.y, TILE_SIZE, TILE_SIZE, x, y, TILE_SIZE, TILE_SIZE);
          }
        }
      }
    }

    ground.refresh();
    this.trackOutside(this.add.image(0, 0, "merebridge-ground-full").setOrigin(0, 0).setDepth(-1000));
    this.createHouseCutouts(structures);
  }

  private createHouseCutouts(source: HTMLImageElement | HTMLCanvasElement): void {
    const crops = [
      { key: "merebridge-inn-art", x: 330, y: 0, width: 310, height: 250 },
      { key: "merebridge-riverside-house-art", x: 26, y: 15, width: 204, height: 235 },
    ] as const;
    for (const crop of crops) {
      if (this.textures.exists(crop.key)) this.textures.remove(crop.key);
      const texture = this.textures.createCanvas(crop.key, crop.width, crop.height);
      if (texture === null) throw new Error(`Could not prepare ${crop.key}.`);
      const context = texture.getContext();
      context.imageSmoothingEnabled = false;
      context.drawImage(source, crop.x, crop.y, crop.width, crop.height, 0, 0, crop.width, crop.height);
      texture.refresh();
    }
  }

  private createOutdoorVillage(): void {
    const bridgeY = merebridgeRiverCenterAt(BRIDGE_X);
    const bridge = this.add.image(BRIDGE_X, bridgeY, "mossvale-bridge")
      .setAngle(90)
      .setDepth(bridgeY);
    this.trackOutside(bridge);

    const inn = this.add.image(INN.x, INN.y, "merebridge-inn-art")
      .setOrigin(0, 0).setDepth(INN.y + 250);
    const home = this.add.image(HOUSE.x, HOUSE.y, "merebridge-riverside-house-art")
      .setOrigin(0, 0).setDepth(HOUSE.y + 235);
    this.trackOutside(inn);
    this.trackOutside(home);
    this.trackOutside(this.add.text(INN.x + 155, INN.y - 18, "THE CROOKED LANTERN INN", {
      color: "#f0d7a1", fontFamily: "Georgia, serif", fontSize: "11px", fontStyle: "bold",
      stroke: "#172720", strokeThickness: 4,
    }).setOrigin(0.5, 1).setDepth(INN.y + 251));
    // Block the facade and side walls while leaving each real doorway open.
    for (const [x, y, width, height] of [
      [INN.x + 14, INN.y + 176, 12, 58], [INN.x + 296, INN.y + 176, 12, 58],
      [INN.x + 28, INN.y + 226, 101, 10], [INN.x + 169, INN.y + 226, 112, 10],
      [HOUSE.x + 8, HOUSE.y + 166, 12, 56], [HOUSE.x + 192, HOUSE.y + 166, 12, 56],
      [HOUSE.x + 23, HOUSE.y + 211, 127, 10], [HOUSE.x + 184, HOUSE.y + 211, 14, 10],
    ] as const) this.addBlocker(this.outsideBlockers, x, y, width, height);

    for (const [x, y, frame] of [
      [430, 160, 0], [480, 178, 4], [1010, 170, 1], [1070, 150, 0],
      [1520, 152, 1], [1580, 170, 0], [1685, 275, 4], [1860, 278, 1],
      [650, 770, 0], [720, 780, 4], [1300, 765, 1], [1370, 780, 0], [1535, 760, 4],
    ] as const) {
      const tree = this.add.image(x, y, "pack-tree-model-01", frame)
        .setOrigin(0.5, 0.92).setDepth(y);
      this.trackOutside(tree);
      this.addBlocker(this.outsideBlockers, x, y - 7, 13, 12);
    }

    const marketA = this.add.image(990, 390, "mossvale-market-stall-a")
      .setOrigin(0.5, 0.88).setDepth(390);
    const marketB = this.add.image(1090, 390, "mossvale-market-stall-b")
      .setOrigin(0.5, 0.88).setDepth(390);
    this.trackOutside(marketA);
    this.trackOutside(marketB);
    this.addBlocker(this.outsideBlockers, marketA.x, marketA.y - 10, 68, 26);
    this.addBlocker(this.outsideBlockers, marketB.x, marketB.y - 10, 68, 26);

    const marketWell = this.add.image(940, 435, "mossvale-town-well")
      .setOrigin(0.5, 0.82).setDepth(435);
    this.trackOutside(marketWell);
    this.addBlocker(this.outsideBlockers, marketWell.x, marketWell.y - 8, 38, 22);

    const innWaymark = this.add.image(INN.x + 270, 462, "mossvale-sign")
      .setOrigin(0.5, 0.9).setDepth(462);
    this.trackOutside(innWaymark);
    this.trackOutside(this.add.text(innWaymark.x, innWaymark.y - 26, "INN", {
      color: "#f0d7a1", fontFamily: "Georgia, serif", fontSize: "8px", fontStyle: "bold",
      stroke: "#172720", strokeThickness: 3,
    }).setOrigin(0.5).setDepth(innWaymark.y + 1));
    this.addBlocker(this.outsideBlockers, innWaymark.x, innWaymark.y - 4, 12, 8);

    const houseWaymark = this.add.image(HOUSE.x + 230, 464, "mossvale-sign")
      .setOrigin(0.5, 0.9).setDepth(464);
    this.trackOutside(houseWaymark);
    this.trackOutside(this.add.text(houseWaymark.x, houseWaymark.y - 26, "RIVERSIDE", {
      color: "#f0d7a1", fontFamily: "Georgia, serif", fontSize: "7px", fontStyle: "bold",
      stroke: "#172720", strokeThickness: 3,
    }).setOrigin(0.5).setDepth(houseWaymark.y + 1));
    this.addBlocker(this.outsideBlockers, houseWaymark.x, houseWaymark.y - 4, 12, 8);

    if (this.textures.exists("pack-wooden-bench")) {
      for (const [x, y] of [[INN.x + 48, 482], [INN.x + 260, 482], [HOUSE.x + 28, 474], [1130, 720]] as const) {
        this.trackOutside(this.add.image(x, y, "pack-wooden-bench").setOrigin(0.5, 0.9).setDepth(y));
        this.addBlocker(this.outsideBlockers, x, y - 4, 30, 9);
      }
    }

    for (const [id, x, y] of [
      ["merebridge-chime-west", 350, 417],
      ["merebridge-chime-market", 1140, 438],
      ["merebridge-chime-gate", 1585, 420],
    ] as const) {
      const marker = this.add.image(x, y, "pack-crystal-spire")
        .setOrigin(0.5, 1)
        .setScale(0.92)
        .setDepth(y + 1)
        .setVisible(!this.launchData.openedCaches.has(id));
      this.trackOutside(marker);
      this.wardChimeVisuals.set(id, marker);
      this.addBlocker(this.outsideBlockers, x, y - 5, 20, 12);
      const pulse = this.add.sprite(x, y - 39, "merebridge-spells-blue")
        .setScale(0.38)
        .setAlpha(0.34)
        .setDepth(y + 2)
        .setVisible(!this.launchData.openedCaches.has(id));
      if (this.anims.exists("merebridge-aether-pulse")) {
        pulse.play("merebridge-aether-pulse");
      }
      this.trackOutside(pulse);
      this.wardChimePulses.set(id, pulse);
    }

    this.addRiverCollisions();

    const returnSign = this.add.image(84, 458, "mossvale-sign")
      .setOrigin(0.5, 0.9)
      .setDepth(458);
    this.trackOutside(returnSign);
    this.trackOutside(this.add.text(84, 432, "MOSSVALE ROAD", {
      color: "#f0d7a1",
      fontFamily: "Georgia, serif",
      fontSize: "8px",
      fontStyle: "bold",
      stroke: "#172720",
      strokeThickness: 3,
    }).setOrigin(0.5).setDepth(459));
    this.addBlocker(this.outsideBlockers, 84, 454, 12, 8);

    const oldGate = this.add.image(1770, 458, "pack-merebridge-gate")
      .setScale(1.25).setOrigin(0.5, 1).setDepth(458);
    this.trackOutside(oldGate);
    this.addBlocker(this.outsideBlockers, 1742, 435, 9, 42);
    this.addBlocker(this.outsideBlockers, 1798, 435, 9, 42);
    const gateLight = this.add.sprite(1770, 386, "merebridge-spells-blue")
      .setScale(0.32).setAlpha(0.24).setDepth(421);
    if (this.anims.exists("merebridge-aether-pulse")) gateLight.play("merebridge-aether-pulse");
    this.trackOutside(gateLight);
    this.trackOutside(this.add.text(1770, 320, "THE OLD GATE", {
      color: "#e7d3a6", fontFamily: "Georgia, serif", fontSize: "9px", fontStyle: "bold",
      stroke: "#172720", strokeThickness: 3,
    }).setOrigin(0.5).setDepth(421));
  }

  private createInteractionMode(): void {
    this.interactions?.destroy();
    const targets: InteractionTarget[] = [
      {
        position: { x: 84, y: 458 },
        action: "Return to Mossvale",
        priority: 3,
        interact: () => this.leaveToMossvale(),
      },
      {
        position: { x: INN.doorX, y: INN.doorY },
        action: "Enter The Crooked Lantern Inn",
        priority: 3,
        interact: () => this.enterTavern(),
      },
      {
        position: { x: HOUSE.doorX, y: HOUSE.doorY },
        action: "Enter Riverside House",
        priority: 3,
        interact: () => this.enterRiversideHouse(),
      },
      {
        position: { x: 1770, y: 458 },
        action: "Examine the old gate",
        priority: 1,
        interact: () => this.launchData.hud.showNotice("The old stone arch is sealed. A worn path ends at its threshold."),
      },
      ...[
        { id: "merebridge-chime-west", x: 350, y: 417 },
        { id: "merebridge-chime-market", x: 1140, y: 438 },
        { id: "merebridge-chime-gate", x: 1585, y: 420 },
      ].map((chime, index) => ({
        position: { x: chime.x, y: chime.y },
        action: `Ring ward chime ${index + 1}`,
        priority: 2,
        canInteract: () => !this.launchData.openedCaches.has(chime.id),
        interact: () => this.ringWardChime(chime.id, index, chime.x, chime.y),
      })),
    ];

    this.interactions = new InteractionSystem(
      this,
      this.player,
      targets,
      (prompt) => this.launchData.hud.setInteractionPrompt(prompt),
      () => this.launchData.gameAudio.playInteraction(),
    );
  }

  private ringWardChime(id: string, index: number, x: number, y: number): void {
    this.launchData.openedCaches.add(id);
    this.wardChimeVisuals.get(id)?.setVisible(false);
    this.wardChimePulses.get(id)?.setVisible(false);
    this.launchData.onSave();
    this.launchData.gameAudio.playUiConfirm();
    const effect = this.add.sprite(x, y - 30, "merebridge-spells-holy")
      .setDepth(y + 2)
      .setScale(0.85);
    if (this.anims.exists("merebridge-chime-impact")) {
      effect.play("merebridge-chime-impact");
      effect.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => effect.destroy());
    } else {
      effect.destroy();
    }

    const rung = ["merebridge-chime-west", "merebridge-chime-market", "merebridge-chime-gate"]
      .filter((chime) => this.launchData.openedCaches.has(chime)).length;
    if (rung === 3) {
      const paid = this.launchData.wallet.claimReward("merebridge-ward-chime-chorus", 45);
      this.launchData.onSave();
      this.launchData.hud.showNotice(paid
        ? "The three notes settle into one clear chord. +45 Bridge Marks."
        : "The three ward chimes answer in a clear chord again.");
      return;
    }
    this.launchData.hud.showNotice(`Ward chime ${index + 1} rings out. (${rung}/3)`);
  }

  private enterTavern(): void {
    if (this.transitioning) return;
    this.transitioning = true;
    this.launchData.gameAudio.playDoor();
    this.movement.setEnabled(false);
    this.interactions.setEnabled(false);
    this.cameras.main.fadeOut(180, 24, 33, 30, (_camera: unknown, progress: number) => {
      if (progress < 1) return;
      this.scene.launch(MerebridgeTavernInteriorScene.KEY, {
        hud: this.launchData.hud,
        gameAudio: this.launchData.gameAudio,
        profile: this.launchData.profile,
        enableMossvaleStory: false,
        exitAction: "Exit to Merebridge Ward",
        onReturn: () => {
          this.scene.stop(MerebridgeTavernInteriorScene.KEY);
          this.scene.wake();
          this.player.setPosition(INN.doorX, 482);
          const body = this.player.body;
          if (body instanceof Phaser.Physics.Arcade.Body) body.reset(INN.doorX, 482);
          this.cameras.main.setBounds(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
          this.cameras.main.setZoom(1.04);
          this.cameras.main.startFollow(this.player, true, 0.12, 0.12);
          this.createInteractionMode();
          this.transitioning = false;
          this.movement.setEnabled(true);
          this.cameras.main.fadeIn(180, 24, 33, 30);
        },
      });
      this.scene.sleep();
    });
  }

  private enterRiversideHouse(): void {
    if (this.transitioning) return;
    this.transitioning = true;
    this.launchData.gameAudio.playDoor();
    this.movement.setEnabled(false);
    this.interactions.setEnabled(false);
    this.cameras.main.fadeOut(180, 24, 33, 30, (_camera: unknown, progress: number) => {
      if (progress < 1) return;
      this.scene.launch(MerebridgeRiversideInteriorScene.KEY, {
        hud: this.launchData.hud,
        gameAudio: this.launchData.gameAudio,
        profile: this.launchData.profile,
        onReturn: () => {
          this.scene.wake();
          this.player.setPosition(HOUSE.doorX, 482);
          const body = this.player.body;
          if (body instanceof Phaser.Physics.Arcade.Body) body.reset(HOUSE.doorX, 482);
          this.cameras.main.startFollow(this.player, true, 0.12, 0.12);
          this.createInteractionMode();
          this.transitioning = false;
          this.movement.setEnabled(true);
          this.cameras.main.fadeIn(180, 24, 33, 30);
        },
      });
      this.scene.sleep();
    });
  }

  private leaveToMossvale(): void {
    if (this.transitioning) return;
    this.transitioning = true;
    this.launchData.gameAudio.playDoor();
    this.interactions.setEnabled(false);
    this.movement.setEnabled(false);
    this.launchData.onSave();
    this.cameras.main.fadeOut(220, 23, 39, 32, (_camera: unknown, progress: number) => {
      if (progress < 1) return;
      this.scene.stop();
      this.launchData.onLeaveToMossvale();
    });
  }

  private addBlocker(
    group: Phaser.Physics.Arcade.StaticGroup,
    x: number,
    y: number,
    width: number,
    height: number,
  ): void {
    const blocker = this.add.rectangle(x, y, width, height, 0, 0).setVisible(false);
    this.physics.add.existing(blocker, true);
    group.add(blocker);
  }

  private addRiverCollisions(): void {
    const columns = WORLD_WIDTH / TILE_SIZE;
    const rows = WORLD_HEIGHT / TILE_SIZE;
    for (let column = 0; column < columns; column += 1) {
      const x = column * TILE_SIZE + TILE_SIZE / 2;
      let runStart = -1;
      for (let row = 0; row <= rows; row += 1) {
        const blocked = row < rows && isMerebridgeRiverBlocked(column, row);
        if (blocked && runStart < 0) runStart = row;
        if (!blocked && runStart >= 0) {
          const height = (row - runStart) * TILE_SIZE;
          this.addBlocker(this.outsideBlockers, x, runStart * TILE_SIZE + height / 2, TILE_SIZE + 1, height);
          runStart = -1;
        }
      }
    }
  }

  private trackOutside<T extends { setVisible(visible: boolean): T }>(object: T): T {
    return object;
  }

  private handleShutdown(): void {
    this.interactions?.destroy();
    this.weather?.destroy();
  }
}
