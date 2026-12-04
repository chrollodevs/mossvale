import Phaser from "phaser";

import type { ExplorerPalette } from "../systems/CharacterProfile";
import type { DayPhase } from "../systems/WorldEnvironmentSystem";
import {
  applyExplorerPaletteToPixels,
  type ExplorerBodyDirection,
} from "../world/explorerAppearance";
import { explorerFrameKey } from "../world/explorerSprites";
import { CharacterNameplate } from "./CharacterNameplate";

export type VillagerVisualStyle =
  | "jessie"
  | "smith"
  | "merchant"
  | "innkeeper"
  | "woodlander"
  | "messenger"
  | "tavern_b";

export interface AmbientNpcConfig {
  readonly id: string;
  readonly name: string;
  readonly style: VillagerVisualStyle;
  readonly dayWaypoints: readonly { readonly x: number; readonly y: number }[];
  readonly eveningWaypoints?: readonly { readonly x: number; readonly y: number }[];
  readonly palette: ExplorerPalette;
  readonly speed?: number;
  readonly pauseMs?: number;
  readonly remark: string;
}

const FRAME_SIZE = 64;
const FOOT_ANCHOR_Y = 47 / 64;

function paintVillagerAccessory(
  ctx: CanvasRenderingContext2D,
  style: VillagerVisualStyle,
  x: number,
  rowY: number,
  direction: ExplorerBodyDirection,
  bob: number,
): void {
  if (style === "smith") {
    // Rust-red headscarf and a visibly layered leather smith's apron.
    ctx.fillStyle = "#6e2c26";
    ctx.fillRect(x + 25, rowY + 18 + bob, 14, 3);
    ctx.fillStyle = "#a94e38";
    ctx.fillRect(x + 27, rowY + 19 + bob, 8, 1);
    if (direction !== "up") {
      ctx.fillStyle = "#38281f";
      ctx.fillRect(x + 27, rowY + 29 + bob, 10, 11);
      ctx.fillStyle = "#523a2b";
      ctx.fillRect(x + 28, rowY + 30 + bob, 8, 9);
      ctx.fillStyle = "#7a543c";
      ctx.fillRect(x + 28, rowY + 30 + bob, 2, 8);
      ctx.fillStyle = "#d49b54";
      ctx.fillRect(x + 30, rowY + 32 + bob, 4, 1);
      ctx.fillRect(x + 30, rowY + 36 + bob, 4, 1);
      if (direction === "down") {
        // Short, work-worn beard frames the lower face without covering the eyes.
        ctx.fillStyle = "#382c26";
        ctx.fillRect(x + 29, rowY + 27 + bob, 6, 2);
        ctx.fillStyle = "#5b473a";
        ctx.fillRect(x + 30, rowY + 28 + bob, 4, 1);
      }
    }
    return;
  }

  if (style === "merchant") {
    // Merchant's cap and tidy brass-edged collar make the stallkeeper read at a glance.
    ctx.fillStyle = "#3c2a24";
    ctx.fillRect(x + 25, rowY + 17 + bob, 14, 4);
    ctx.fillStyle = "#8f4238";
    ctx.fillRect(x + 26, rowY + 18 + bob, 12, 2);
    ctx.fillStyle = "#e0c078";
    ctx.fillRect(x + 31, rowY + 18 + bob, 2, 2);
    if (direction !== "up") {
      ctx.fillStyle = "#592f2c";
      ctx.fillRect(x + 27, rowY + 29 + bob, 10, 3);
      ctx.fillStyle = "#bd7357";
      ctx.fillRect(x + 28, rowY + 30 + bob, 8, 1);
      ctx.fillStyle = "#e3c57d";
      ctx.fillRect(x + 31, rowY + 31 + bob, 2, 1);
    }
    return;
  }

  if (style === "innkeeper") {
    // An apron with shoulder ties and a pocket, rather than a plain white block.
    if (direction !== "up") {
      ctx.fillStyle = "#71604b";
      ctx.fillRect(x + 28, rowY + 30 + bob, 2, 4);
      ctx.fillRect(x + 34, rowY + 30 + bob, 2, 4);
      ctx.fillRect(x + 27, rowY + 33 + bob, 10, 9);
      ctx.fillStyle = "#d9d1bc";
      ctx.fillRect(x + 28, rowY + 33 + bob, 8, 7);
      ctx.fillStyle = "#b8a98f";
      ctx.fillRect(x + 30, rowY + 36 + bob, 4, 2);
      ctx.fillStyle = "#f0e6d0";
      ctx.fillRect(x + 31, rowY + 36 + bob, 2, 1);
    }
    return;
  }

  if (style === "woodlander") {
    // A practical wool cap, trail scarf and neat chin beard (eyes remain untouched).
    ctx.fillStyle = "#3b4d37";
    ctx.fillRect(x + 25, rowY + 17 + bob, 14, 4);
    ctx.fillStyle = "#5c7552";
    ctx.fillRect(x + 26, rowY + 18 + bob, 12, 2);
    if (direction !== "up") {
      ctx.fillStyle = "#334b3b";
      ctx.fillRect(x + 27, rowY + 29 + bob, 10, 3);
      ctx.fillStyle = "#bf8054";
      ctx.fillRect(x + 29, rowY + 30 + bob, 6, 1);
    }
    if (direction === "down") {
      ctx.fillStyle = "#5a4d42";
      ctx.fillRect(x + 30, rowY + 27 + bob, 4, 2);
    }
    return;
  }

  if (style === "messenger") {
    // Cross-body strap ends in a readable leather mail satchel with brass clasp.
    if (direction !== "up") {
      ctx.fillStyle = "#5c3e2a";
      ctx.fillRect(x + 28, rowY + 29 + bob, 2, 3);
      ctx.fillRect(x + 30, rowY + 32 + bob, 2, 3);
      ctx.fillStyle = "#463126";
      ctx.fillRect(x + 31, rowY + 35 + bob, 6, 6);
      ctx.fillStyle = "#805637";
      ctx.fillRect(x + 32, rowY + 36 + bob, 4, 4);
      ctx.fillStyle = "#d8b46d";
      ctx.fillRect(x + 33, rowY + 37 + bob, 2, 1);
    }
  }
}

function buildCitizenSideTexture(
  scene: Phaser.Scene,
  key: string,
  idleKey: string,
  walkKey: string,
  jessieStyle = false,
): string {
  const texture = scene.textures.createCanvas(key, 6 * FRAME_SIZE, 2 * FRAME_SIZE);
  if (texture === null) {
    throw new Error(`Could not create villager texture "${key}".`);
  }
  const ctx = texture.getContext();
  ctx.imageSmoothingEnabled = false;

  const drawRow = (srcKey: string, rowY: number, frames: number, anim: "idle" | "walk") => {
    if (!scene.textures.exists(srcKey)) {
      return;
    }
    const src = scene.textures.get(srcKey).getSourceImage();
    if (!(src instanceof HTMLImageElement) && !(src instanceof HTMLCanvasElement)) {
      return;
    }
    const srcW = Math.round(src.width / frames);
    const srcH = src.height;

    for (let f = 0; f < frames; f += 1) {
      ctx.drawImage(
        src,
        f * srcW,
        0,
        srcW,
        srcH,
        f * FRAME_SIZE,
        rowY,
        srcW,
        srcH,
      );
      if (jessieStyle) {
        const img = ctx.getImageData(f * FRAME_SIZE, rowY, FRAME_SIZE, FRAME_SIZE);
        const d = img.data;
        const near = (r: number, g: number, b: number, tr: number, tg: number, tb: number, tol = 18) =>
          Math.abs(r - tr) <= tol && Math.abs(g - tg) <= tol && Math.abs(b - tb) <= tol;
        for (let i = 0; i < d.length; i += 4) {
          if ((d[i + 3] ?? 0) === 0) continue;
          const r = d[i] ?? 0;
          const g = d[i + 1] ?? 0;
          const b = d[i + 2] ?? 0;
          // Remap dark brown hair shades -> vivid warm ginger/orange (never touch skin or eyes)
          if (near(r, g, b, 74, 62, 45, 16)) {
            d[i] = 232;
            d[i + 1] = 128;
            d[i + 2] = 52;
          } else if (near(r, g, b, 60, 50, 37, 14)) {
            d[i] = 198;
            d[i + 1] = 92;
            d[i + 2] = 32;
          } else if (near(r, g, b, 46, 37, 26, 12)) {
            d[i] = 150;
            d[i + 1] = 60;
            d[i + 2] = 22;
          } else if (near(r, g, b, 29, 23, 17, 10)) {
            d[i] = 96;
            d[i + 1] = 36;
            d[i + 2] = 14;
          } else if (near(r, g, b, 126, 120, 64, 18)) {
            // Remap olive-green skirt -> slate-blue cottage skirt (no green body)
            d[i] = 88;
            d[i + 1] = 122;
            d[i + 2] = 160;
          } else if (near(r, g, b, 89, 87, 41, 16)) {
            d[i] = 64;
            d[i + 1] = 92;
            d[i + 2] = 126;
          } else if (near(r, g, b, 67, 58, 26, 14)) {
            d[i] = 44;
            d[i + 1] = 66;
            d[i + 2] = 94;
          }
        }
        ctx.putImageData(img, f * FRAME_SIZE, rowY);
      }
      texture.add(explorerFrameKey(anim, "side", f), 0, f * FRAME_SIZE, rowY, FRAME_SIZE, FRAME_SIZE);
    }
  };

  drawRow(idleKey, 0, 4, "idle");
  drawRow(walkKey, FRAME_SIZE, 6, "walk");
  texture.refresh();
  return key;
}

function isSideOnlyStyle(style: VillagerVisualStyle): boolean {
  return style === "tavern_b" || style === "jessie";
}

function ensureVillagerTexture(
  scene: Phaser.Scene,
  config: AmbientNpcConfig,
): string {
  const key = `villager-${config.id}`;
  if (scene.textures.exists(key)) {
    return key;
  }

  if (config.style === "tavern_b") {
    return buildCitizenSideTexture(scene, key, "tavern-b-idle", "tavern-b-walk");
  }
  if (config.style === "jessie") {
    return buildCitizenSideTexture(scene, key, "pella-idle-sheet", "tavern-a-walk", true);
  }

  const motions = ["idle", "walk"] as const;
  const directions: readonly ExplorerBodyDirection[] = ["down", "side", "up"];
  const frameCounts = { idle: 4, walk: 6 } as const;

  const texture = scene.textures.createCanvas(key, 6 * FRAME_SIZE, 6 * FRAME_SIZE);
  if (texture === null) {
    throw new Error(`Could not create villager texture "${key}".`);
  }

  const context = texture.getContext();
  context.imageSmoothingEnabled = false;

  motions.forEach((motion, mIdx) => {
    directions.forEach((direction, dIdx) => {
      const srcKey = `explorer-body-${motion}-${direction}`;
      const source = scene.textures.get(srcKey).getSourceImage();
      if (!(source instanceof HTMLImageElement) && !(source instanceof HTMLCanvasElement)) {
        return;
      }

      const rowY = (mIdx * 3 + dIdx) * FRAME_SIZE;
      const count = frameCounts[motion];
      for (let f = 0; f < count; f += 1) {
        const x = f * FRAME_SIZE;
        context.drawImage(source, x, 0, FRAME_SIZE, FRAME_SIZE, x, rowY, FRAME_SIZE, FRAME_SIZE);
        const imgData = context.getImageData(x, rowY, FRAME_SIZE, FRAME_SIZE);
        applyExplorerPaletteToPixels(imgData.data, config.palette, direction);
        context.putImageData(imgData, x, rowY);

        const bob = motion === "idle" && (f === 1 || f === 2) ? 1 : 0;
        paintVillagerAccessory(context, config.style, x, rowY, direction, bob);

        texture.add(explorerFrameKey(motion, direction, f), 0, x, rowY, FRAME_SIZE, FRAME_SIZE);
      }
    });
  });

  texture.refresh();
  return key;
}

export class AmbientNpc extends Phaser.Physics.Arcade.Sprite {
  readonly config: AmbientNpcConfig;
  readonly nameplate: CharacterNameplate;
  private readonly shadow: Phaser.GameObjects.Image;
  private readonly textureKey: string;
  private waypointIndex = 0;
  private pauseUntil = 0;
  private wasEvening = false;
  private settledEvening = false;
  private direction: ExplorerBodyDirection = "down";
  private flipSide = false;
  private currentFrameKey = "";

  constructor(scene: Phaser.Scene, config: AmbientNpcConfig) {
    const start = config.dayWaypoints[0] ?? { x: 920, y: 620 };
    const textureKey = ensureVillagerTexture(scene, config);
    const initialDir: ExplorerBodyDirection =
      isSideOnlyStyle(config.style) ? "side" : "down";
    const initialFrame = explorerFrameKey("idle", initialDir, 0);
    super(scene, start.x, start.y, textureKey, initialFrame);

    this.config = config;
    this.textureKey = textureKey;
    this.direction = initialDir;
    this.currentFrameKey = initialFrame;

    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.setOrigin(0.5, FOOT_ANCHOR_Y);
    this.setScale(1.75);
    this.setDepth(start.y);
    this.setImmovable(true);

    if (this.body instanceof Phaser.Physics.Arcade.Body) {
      this.body.setSize(12, 8);
      this.body.setOffset(26, 39);
    }

    this.shadow = scene.add
      .image(start.x, start.y + 1, "explorer-shadow")
      .setOrigin(0.5)
      .setScale(1.75)
      .setDepth(start.y - 1);

    this.nameplate = new CharacterNameplate(scene, this, config.name);
  }

  syncToPhase(dayPhase: DayPhase): void {
    const isEvening = dayPhase === "Evening" || dayPhase === "Night";
    this.wasEvening = isEvening;
    this.waypointIndex = 0;
    this.pauseUntil = 0;
    this.settledEvening = false;
    if (isEvening && this.config.eveningWaypoints !== undefined) {
      const dest =
        this.config.eveningWaypoints[this.config.eveningWaypoints.length - 1];
      if (
        dest !== undefined &&
        Phaser.Math.Distance.Between(this.x, this.y, dest.x, dest.y) < 6
      ) {
        this.settledEvening = true;
        this.direction = isSideOnlyStyle(this.config.style) ? "side" : "down";
        this.flipSide = false;
        this.applyPose("idle", 0);
      }
    }
    this.setVelocity(0, 0);
    this.syncVisuals();
  }

  updateRoutine(time: number, dayPhase: DayPhase = "Morning"): void {
    const isEvening = dayPhase === "Evening" || dayPhase === "Night";
    if (isEvening !== this.wasEvening) {
      this.wasEvening = isEvening;
      this.waypointIndex = 0;
      this.pauseUntil = 0;
      this.settledEvening = false;
    }

    const waypoints =
      isEvening && this.config.eveningWaypoints !== undefined
        ? this.config.eveningWaypoints
        : this.config.dayWaypoints;

    if (
      waypoints.length === 0 ||
      (isEvening && this.settledEvening) ||
      time < this.pauseUntil
    ) {
      this.setVelocity(0, 0);
      this.applyPose("idle", time);
      this.syncVisuals();
      return;
    }

    const target = waypoints[this.waypointIndex % waypoints.length] ?? waypoints[0];
    if (target === undefined) {
      return;
    }

    const dx = target.x - this.x;
    const dy = target.y - this.y;
    const dist = Math.hypot(dx, dy);

    if (dist < 6) {
      this.setVelocity(0, 0);
      if (isEvening && this.waypointIndex >= waypoints.length - 1) {
        this.settledEvening = true;
        this.direction = isSideOnlyStyle(this.config.style) ? "side" : "down";
        this.flipSide = false;
      } else if (waypoints.length > 1) {
        this.waypointIndex = (this.waypointIndex + 1) % waypoints.length;
      }
      this.pauseUntil = time + (this.config.pauseMs ?? 3000);
      this.applyPose("idle", time);
      this.syncVisuals();
      return;
    }

    const speed = this.config.speed ?? 42;
    this.setVelocity((dx / dist) * speed, (dy / dist) * speed);

    if (isSideOnlyStyle(this.config.style)) {
      this.direction = "side";
      this.flipSide = dx < 0;
    } else if (Math.abs(dx) > Math.abs(dy)) {
      this.direction = "side";
      this.flipSide = dx < 0;
    } else {
      this.direction = dy < 0 ? "up" : "down";
      this.flipSide = false;
    }

    this.applyPose("walk", time);
    this.syncVisuals();
  }

  private applyPose(motion: "idle" | "walk", time: number): void {
    const count = motion === "idle" ? 4 : 6;
    const duration = motion === "idle" ? 380 : 140;
    const frameIndex = Math.floor(time / duration) % count;
    const frameKey = explorerFrameKey(motion, this.direction, frameIndex);

    if (frameKey !== this.currentFrameKey) {
      this.setTexture(this.textureKey, frameKey);
      this.currentFrameKey = frameKey;
    }
    this.setFlipX(this.direction === "side" && this.flipSide);
  }

  private syncVisuals(): void {
    this.setDepth(this.y);
    this.shadow.setPosition(this.x, this.y + 1);
    this.shadow.setDepth(this.y - 1);
    this.nameplate.update();
  }
}

export const MOSSVALE_AMBIENT_NPCS: readonly AmbientNpcConfig[] = [
  {
    id: "jessie",
    name: "Jessie",
    style: "jessie",
    dayWaypoints: [
      { x: 1360, y: 1375 },
      { x: 1425, y: 970 },
      { x: 1310, y: 1375 },
    ],
    eveningWaypoints: [{ x: 1360, y: 1375 }],
    speed: 40,
    pauseMs: 3400,
    remark:
      "My cottage sits on the sunny south-east plot—stop by whenever you're passing through town.",
    palette: {
      trousers: "#3d4c3b",
      boots: "#463a32",
      bootHighlight: "#b58d5e",
      outfitOutline: "#2c4d43",
      outfit: "#497d6b",
      outfitHighlight: "#73a68c",
      trim: "#e5cb89",
      hairOutline: "#8a361f",
      hair: "#c85a32",
      hairHighlight: "#e3834c",
    },
  },
  {
    id: "bram",
    name: "Bram",
    style: "smith",
    dayWaypoints: [
      { x: 615, y: 1310 },
      { x: 675, y: 1310 },
    ],
    eveningWaypoints: [
      { x: 520, y: 1295 },
      { x: 455, y: 1312 },
    ],
    speed: 36,
    pauseMs: 3800,
    remark: "Keep your edge sharp—the anvil's hot if you need a spear or blade.",
    palette: {
      trousers: "#2d3138",
      boots: "#332924",
      bootHighlight: "#9a7c5d",
      outfitOutline: "#472c24",
      outfit: "#7c493a",
      outfitHighlight: "#a86953",
      trim: "#d49b54",
      hairOutline: "#2d2521",
      hair: "#4c3e36",
      hairHighlight: "#756156",
    },
  },
  {
    id: "alden",
    name: "Alden",
    style: "merchant",
    dayWaypoints: [
      { x: 1480, y: 855 },
      { x: 1480, y: 955 },
    ],
    eveningWaypoints: [
      { x: 1410, y: 890 },
    ],
    speed: 38,
    pauseMs: 3600,
    remark:
      "Fresh herbs from the green, creekstone from the bend—half of Mossvale passes my stalls by noon.",
    palette: {
      trousers: "#363b42",
      boots: "#3b2f28",
      bootHighlight: "#a68460",
      outfitOutline: "#592b28",
      outfit: "#8f453e",
      outfitHighlight: "#b56358",
      trim: "#e3c57d",
      hairOutline: "#332b24",
      hair: "#615145",
      hairHighlight: "#8a7667",
    },
  },
  {
    id: "orin",
    name: "Orin",
    style: "innkeeper",
    dayWaypoints: [
      { x: 965, y: 808 },
      { x: 1055, y: 808 },
    ],
    eveningWaypoints: [{ x: 1020, y: 798 }],
    speed: 32,
    pauseMs: 4200,
    remark:
      "The Crooked Lantern's hearth never goes cold. Pull up a bench whenever the rain rolls in.",
    palette: {
      trousers: "#35393e",
      boots: "#382d26",
      bootHighlight: "#9c7c58",
      outfitOutline: "#4f3b26",
      outfit: "#8c673b",
      outfitHighlight: "#b58b52",
      trim: "#e6cfa0",
      hairOutline: "#4a4845",
      hair: "#8c8780",
      hairHighlight: "#b8b2a8",
    },
  },
  {
    id: "maren",
    name: "Maren",
    style: "tavern_b",
    dayWaypoints: [
      { x: 2105, y: 895 },
      { x: 2175, y: 895 },
    ],
    eveningWaypoints: [{ x: 2115, y: 888 }],
    speed: 34,
    pauseMs: 4000,
    remark: "Warm yourself by the camp bonfire before heading north toward the ruins.",
    palette: {
      trousers: "#3a4552",
      boots: "#38312e",
      bootHighlight: "#a88a68",
      outfitOutline: "#2f414d",
      outfit: "#4c6b7d",
      outfitHighlight: "#769aa8",
      trim: "#d8b46d",
      hairOutline: "#362f3b",
      hair: "#5e5063",
      hairHighlight: "#8a7890",
    },
  },
  {
    id: "soren",
    name: "Soren",
    style: "woodlander",
    dayWaypoints: [
      { x: 255, y: 820 },
      { x: 350, y: 1080 },
    ],
    eveningWaypoints: [{ x: 350, y: 1080 }],
    speed: 44,
    pauseMs: 2800,
    remark: "Old stone markers keep turning up along the west ridge.",
    palette: {
      trousers: "#3f3b32",
      boots: "#332a24",
      bootHighlight: "#9c7b57",
      outfitOutline: "#2b4232",
      outfit: "#4e704c",
      outfitHighlight: "#769a6f",
      trim: "#c98552",
      hairOutline: "#38332d",
      hair: "#6e6559",
      hairHighlight: "#9c9183",
    },
  },
  {
    id: "kael",
    name: "Kael",
    style: "messenger",
    dayWaypoints: [
      { x: 1120, y: 940 },
      { x: 1620, y: 905 },
    ],
    eveningWaypoints: [{ x: 1345, y: 812 }],
    speed: 46,
    pauseMs: 2600,
    remark: "Ever notice how the bridge boards creak even when no one's on the far end?",
    palette: {
      trousers: "#384140",
      boots: "#3e3330",
      bootHighlight: "#b8906a",
      outfitOutline: "#2f4052",
      outfit: "#4c6882",
      outfitHighlight: "#7594ad",
      trim: "#e0c283",
      hairOutline: "#6b5432",
      hair: "#c49c56",
      hairHighlight: "#e3c27d",
    },
  },
];
