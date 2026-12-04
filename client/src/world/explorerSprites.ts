import Phaser from "phaser";

import {
  PLAYER_APPEARANCES,
  PLAYER_APPEARANCE_IDS,
  type ExplorerPalette,
  type PlayerAppearanceId,
} from "../systems/CharacterProfile";
import {
  applyExplorerPaletteToPixels,
  type ExplorerBodyDirection,
} from "./explorerAppearance";
import { addPixelOutline } from "./characterOutline";
import { CAPE_DEFINITIONS, type CapeId } from "../systems/CosmeticDefinitions";

export type ExplorerMotion = "idle" | "walk" | "run" | "slice" | "pierce" | "crush" | "hit";
export type ExplorerFacing = "south" | "north" | "east" | "west";

const FRAME_SIZE = 64;
const ATLAS_COLUMNS = 8;
const ATLAS_ROWS = 21;
const MOTIONS = [
  "idle",
  "walk",
  "run",
  "slice",
  "pierce",
  "crush",
  "hit",
] as const satisfies readonly ExplorerMotion[];
const DIRECTIONS = [
  "down",
  "side",
  "up",
] as const satisfies readonly ExplorerBodyDirection[];

const FRAME_COUNTS: Record<ExplorerMotion, number> = {
  idle: 4,
  walk: 6,
  run: 6,
  slice: 8,
  pierce: 8,
  crush: 8,
  hit: 4,
};

const TAVI_PALETTE: ExplorerPalette = {
  trousers: "#353c42",
  boots: "#3e3530",
  bootHighlight: "#b79468",
  outfitOutline: "#2e3d49",
  outfit: "#4c6273",
  outfitHighlight: "#748b9c",
  trim: "#d9a45b",
  hairOutline: "#3e3834",
  hair: "#6b6159",
  hairHighlight: "#9e948b",
};

const SOURCE_SHEETS: Record<
  ExplorerMotion,
  Record<ExplorerBodyDirection, string>
> = {
  idle: {
    down: new URL(
      `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Entities/Characters/Body_A/Animations/Idle_Base/Idle_Down-Sheet.png`,
      import.meta.url,
    ).href,
    side: new URL(
      `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Entities/Characters/Body_A/Animations/Idle_Base/Idle_Side-Sheet.png`,
      import.meta.url,
    ).href,
    up: new URL(
      `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Entities/Characters/Body_A/Animations/Idle_Base/Idle_Up-Sheet.png`,
      import.meta.url,
    ).href,
  },
  walk: {
    down: new URL(
      `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Entities/Characters/Body_A/Animations/Walk_Base/Walk_Down-Sheet.png`,
      import.meta.url,
    ).href,
    side: new URL(
      `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Entities/Characters/Body_A/Animations/Walk_Base/Walk_Side-Sheet.png`,
      import.meta.url,
    ).href,
    up: new URL(
      `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Entities/Characters/Body_A/Animations/Walk_Base/Walk_Up-Sheet.png`,
      import.meta.url,
    ).href,
  },
  run: {
    down: new URL(
      `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Entities/Characters/Body_A/Animations/Run_Base/Run_Down-Sheet.png`,
      import.meta.url,
    ).href,
    side: new URL(
      `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Entities/Characters/Body_A/Animations/Run_Base/Run_Side-Sheet.png`,
      import.meta.url,
    ).href,
    up: new URL(
      `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Entities/Characters/Body_A/Animations/Run_Base/Run_Up-Sheet.png`,
      import.meta.url,
    ).href,
  },
  slice: {
    down: new URL(
      `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Entities/Characters/Body_A/Animations/Slice_Base/Slice_Down-Sheet.png`,
      import.meta.url,
    ).href,
    side: new URL(
      `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Entities/Characters/Body_A/Animations/Slice_Base/Slice_Side-Sheet.png`,
      import.meta.url,
    ).href,
    up: new URL(
      `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Entities/Characters/Body_A/Animations/Slice_Base/Slice_Up-Sheet.png`,
      import.meta.url,
    ).href,
  },
  pierce: {
    down: new URL(
      `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Entities/Characters/Body_A/Animations/Pierce_Base/Pierce_Down-Sheet.png`,
      import.meta.url,
    ).href,
    side: new URL(
      `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Entities/Characters/Body_A/Animations/Pierce_Base/Pierce_Side-Sheet.png`,
      import.meta.url,
    ).href,
    up: new URL(
      `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Entities/Characters/Body_A/Animations/Pierce_Base/Pierce_Top-Sheet.png`,
      import.meta.url,
    ).href,
  },
  crush: {
    down: new URL(
      `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Entities/Characters/Body_A/Animations/Crush_Base/Crush_Down-Sheet.png`,
      import.meta.url,
    ).href,
    side: new URL(
      `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Entities/Characters/Body_A/Animations/Crush_Base/Crush_Side-Sheet.png`,
      import.meta.url,
    ).href,
    up: new URL(
      `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Entities/Characters/Body_A/Animations/Crush_Base/Crush_Up-Sheet.png`,
      import.meta.url,
    ).href,
  },
  hit: {
    down: new URL(
      `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Entities/Characters/Body_A/Animations/Hit_Base/Hit_Down-Sheet.png`,
      import.meta.url,
    ).href,
    side: new URL(
      `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Entities/Characters/Body_A/Animations/Hit_Base/Hit_Side-Sheet.png`,
      import.meta.url,
    ).href,
    up: new URL(
      `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Entities/Characters/Body_A/Animations/Hit_Base/Hit_Up-Sheet.png`,
      import.meta.url,
    ).href,
  },
};

export function queueExplorerSpriteSheets(scene: Phaser.Scene): void {
  MOTIONS.forEach((motion) => {
    DIRECTIONS.forEach((direction) => {
      const key = bodySheetKey(motion, direction);
      if (!scene.textures.exists(key)) {
        scene.load.spritesheet(key, SOURCE_SHEETS[motion][direction], {
          frameWidth: FRAME_SIZE,
          frameHeight: FRAME_SIZE,
        });
      }
    });
  });
}

export function createExplorerTextures(scene: Phaser.Scene): void {
  PLAYER_APPEARANCE_IDS.forEach((appearanceId) => {
    const textureKey = explorerTextureKey(appearanceId);
    if (scene.textures.exists(textureKey)) {
      return;
    }

    const texture = scene.textures.createCanvas(
      textureKey,
      ATLAS_COLUMNS * FRAME_SIZE,
      ATLAS_ROWS * FRAME_SIZE,
    );
    if (texture === null) {
      throw new Error(`Could not create explorer texture "${textureKey}".`);
    }

    const context = texture.getContext();
    context.imageSmoothingEnabled = false;
    const palette = PLAYER_APPEARANCES[appearanceId].palette;

    MOTIONS.forEach((motion, motionIndex) => {
      DIRECTIONS.forEach((direction, directionIndex) => {
        const sourceKey = bodySheetKey(motion, direction);
        if (!scene.textures.exists(sourceKey)) {
          throw new Error(`Explorer source sheet "${sourceKey}" was not loaded.`);
        }

        const source = scene.textures.get(sourceKey).getSourceImage();
        if (
          !(source instanceof HTMLImageElement) &&
          !(source instanceof HTMLCanvasElement)
        ) {
          throw new Error(`Explorer source sheet "${sourceKey}" is not an image.`);
        }
        const frameCount = FRAME_COUNTS[motion];
        if (
          source.width !== frameCount * FRAME_SIZE ||
          source.height !== FRAME_SIZE
        ) {
          throw new Error(`Explorer source sheet "${sourceKey}" has an invalid size.`);
        }

        const row = motionIndex * DIRECTIONS.length + directionIndex;
        const rowY = row * FRAME_SIZE;
        for (let frameIndex = 0; frameIndex < frameCount; frameIndex += 1) {
          const x = frameIndex * FRAME_SIZE;
          context.drawImage(
            source,
            x,
            0,
            FRAME_SIZE,
            FRAME_SIZE,
            x,
            rowY,
            FRAME_SIZE,
            FRAME_SIZE,
          );
          const imageData = context.getImageData(
            x,
            rowY,
            FRAME_SIZE,
            FRAME_SIZE,
          );
          applyExplorerPaletteToPixels(imageData.data, palette, direction);
          addPixelOutline(imageData.data, FRAME_SIZE, FRAME_SIZE);
          context.putImageData(imageData, x, rowY);

          const frame = texture.add(
            explorerFrameKey(motion, direction, frameIndex),
            0,
            x,
            rowY,
            FRAME_SIZE,
            FRAME_SIZE,
          );
          if (frame === null) {
            throw new Error(
              `Could not add explorer frame "${motion}-${direction}-${frameIndex}".`,
            );
          }
        }
      });
    });

    texture.refresh();
  });

  createTaviTexture(scene);
  createExplorerShadowTexture(scene);
}

export function createTaviTexture(scene: Phaser.Scene): void {
  const textureKey = "tavi-idle-sheet";
  if (scene.textures.exists(textureKey)) {
    return;
  }

  const sourceKey = bodySheetKey("idle", "down");
  if (!scene.textures.exists(sourceKey)) {
    throw new Error(`Tavi source sheet "${sourceKey}" was not loaded.`);
  }

  const source = scene.textures.get(sourceKey).getSourceImage();
  if (
    !(source instanceof HTMLImageElement) &&
    !(source instanceof HTMLCanvasElement)
  ) {
    throw new Error(`Tavi source sheet "${sourceKey}" is not an image.`);
  }

  const frameCount = FRAME_COUNTS.idle;
  const texture = scene.textures.createCanvas(
    textureKey,
    frameCount * FRAME_SIZE,
    FRAME_SIZE,
  );
  if (texture === null) {
    throw new Error("Could not create Tavi idle texture.");
  }

  const context = texture.getContext();
  context.imageSmoothingEnabled = false;
  for (let frameIndex = 0; frameIndex < frameCount; frameIndex += 1) {
    const x = frameIndex * FRAME_SIZE;
    context.drawImage(
      source,
      x,
      0,
      FRAME_SIZE,
      FRAME_SIZE,
      x,
      0,
      FRAME_SIZE,
      FRAME_SIZE,
    );
    const imageData = context.getImageData(x, 0, FRAME_SIZE, FRAME_SIZE);
    applyExplorerPaletteToPixels(imageData.data, TAVI_PALETTE, "down");
    context.putImageData(imageData, x, 0);

    const bob = frameIndex === 1 || frameIndex === 2 ? 1 : 0;
    context.fillStyle = "#373028";
    context.fillRect(x + 23, 19 + bob, 18, 2);
    context.fillRect(x + 26, 16 + bob, 12, 4);
    context.fillStyle = "#6d5942";
    context.fillRect(x + 27, 17 + bob, 10, 2);
    context.fillRect(x + 24, 19 + bob, 16, 1);
    context.fillStyle = "#d9a45b";
    context.fillRect(x + 31, 17 + bob, 2, 2);

    context.fillStyle = "#4d433b";
    context.fillRect(x + 30, 27 + bob, 4, 2);
    context.fillStyle = "#8a7d71";
    context.fillRect(x + 31, 27 + bob, 2, 1);

    context.fillStyle = "#8f4b3c";
    context.fillRect(x + 27, 29 + bob, 4, 6);
    context.fillRect(x + 33, 29 + bob, 4, 6);
    context.fillStyle = "#d9a45b";
    context.fillRect(x + 31, 34 + bob, 2, 2);

    context.fillStyle = "#3a2a1e";
    context.fillRect(x + 41, 20 + bob, 3, 27 - bob);
    context.fillStyle = "#8a6240";
    context.fillRect(x + 42, 21 + bob, 1, 25 - bob);
    context.fillStyle = "#e7c97a";
    context.fillRect(x + 41, 19 + bob, 3, 2);

    texture.add(frameIndex, 0, x, 0, FRAME_SIZE, FRAME_SIZE);
  }
  texture.refresh();
}

export function explorerTextureKey(appearanceId: PlayerAppearanceId): string {
  return `explorer-pack-${appearanceId}`;
}

export function explorerFrameKey(
  motion: ExplorerMotion,
  direction: ExplorerBodyDirection,
  frameIndex: number,
): string {
  return `${motion}-${direction}-${frameIndex}`;
}

export function explorerDirectionForFacing(
  facing: ExplorerFacing,
): ExplorerBodyDirection {
  if (facing === "north") {
    return "up";
  }

  if (facing === "south") {
    return "down";
  }

  return "side";
}

export function getExplorerPreviewCanvas(
  scene: Phaser.Scene,
  appearanceId: PlayerAppearanceId,
  capeId: CapeId | null = null,
): HTMLCanvasElement {
  const source = scene.textures
    .get(explorerTextureKey(appearanceId))
    .getSourceImage();
  if (!(source instanceof HTMLCanvasElement)) {
    throw new Error("The explorer preview texture is not a canvas image.");
  }

  const preview = document.createElement("canvas");
  const cape = capeId === null ? null : CAPE_DEFINITIONS[capeId];
  const frameCount = cape?.frameDurationsMs.length ?? FRAME_COUNTS.idle;
  preview.width = FRAME_SIZE * frameCount;
  preview.height = FRAME_SIZE;
  const context = preview.getContext("2d");
  if (context === null) {
    throw new Error("The explorer preview requires a 2D canvas context.");
  }

  context.imageSmoothingEnabled = false;
  const rawCapeSource = cape === null ? null : scene.textures.get(cape.textureKey).getSourceImage();
  if (rawCapeSource !== null && !(rawCapeSource instanceof HTMLImageElement) && !(rawCapeSource instanceof HTMLCanvasElement)) {
    throw new Error(`The ${cape?.name ?? "selected"} cape preview texture is not an image.`);
  }
  const capeSource = rawCapeSource;
  for (let frameIndex = 0; frameIndex < frameCount; frameIndex += 1) {
    const x = frameIndex * FRAME_SIZE;
    if (capeSource !== null) {
      context.drawImage(capeSource, frameIndex * 32, 0, 32, 32, x + 16, 0, 32, 32);
    }
    const elapsedBeforeFrame = cape?.frameDurationsMs
      .slice(0, frameIndex)
      .reduce((sum, duration) => sum + duration, 0) ?? frameIndex * 360;
    const bodyFrame = Math.floor(elapsedBeforeFrame / 360) % FRAME_COUNTS.idle;
    context.drawImage(source, bodyFrame * FRAME_SIZE, 0, FRAME_SIZE, FRAME_SIZE, x, 0, FRAME_SIZE, FRAME_SIZE);
  }
  return preview;
}

function bodySheetKey(
  motion: ExplorerMotion,
  direction: ExplorerBodyDirection,
): string {
  return `explorer-body-${motion}-${direction}`;
}

function createExplorerShadowTexture(scene: Phaser.Scene): void {
  if (scene.textures.exists("explorer-shadow")) {
    return;
  }

  const texture = scene.textures.createCanvas("explorer-shadow", 16, 6);
  if (texture === null) {
    throw new Error("Could not create the explorer shadow texture.");
  }

  const context = texture.getContext();
  context.fillStyle = "rgba(28, 42, 34, 0.2)";
  context.fillRect(3, 0, 10, 1);
  context.fillRect(1, 1, 14, 4);
  context.fillRect(3, 5, 10, 1);
  texture.refresh();
}
