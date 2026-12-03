import type { ExplorerPalette } from "../systems/CharacterProfile";

export type ExplorerBodyDirection = "down" | "side" | "up";

const BODY_FRAME_SIZE = 64;

const SKIN_LIGHT = [0xd9, 0xa0, 0x66] as const;
const SKIN_SHADOW = [0xa2, 0x65, 0x43] as const;
const EYE_GREEN = [0x4c, 0xb5, 0x28] as const;
const EYE_INK = "#3b2c25";

interface Rgb {
  readonly red: number;
  readonly green: number;
  readonly blue: number;
}

function toRgb(color: string): Rgb {
  return {
    red: Number.parseInt(color.slice(1, 3), 16),
    green: Number.parseInt(color.slice(3, 5), 16),
    blue: Number.parseInt(color.slice(5, 7), 16),
  };
}

function setPixelColor(
  pixels: Uint8ClampedArray,
  index: number,
  color: Rgb,
): void {
  pixels[index] = color.red;
  pixels[index + 1] = color.green;
  pixels[index + 2] = color.blue;
  pixels[index + 3] = 255;
}

function setPixelAt(
  pixels: Uint8ClampedArray,
  x: number,
  y: number,
  color: Rgb,
): void {
  if (x < 0 || x >= BODY_FRAME_SIZE || y < 0 || y >= BODY_FRAME_SIZE) {
    return;
  }
  setPixelColor(pixels, (y * BODY_FRAME_SIZE + x) * 4, color);
}

function matches(
  pixels: Uint8ClampedArray,
  index: number,
  color: readonly [number, number, number],
): boolean {
  return (
    pixels[index] === color[0] &&
    pixels[index + 1] === color[1] &&
    pixels[index + 2] === color[2]
  );
}

function findHeadAnchor(pixels: Uint8ClampedArray): {
  readonly topY: number;
  readonly centerX: number;
} {
  let topY = 18;
  for (let y = 12; y <= 26; y += 1) {
    let found = false;
    for (let x = 20; x <= 44; x += 1) {
      if ((pixels[(y * BODY_FRAME_SIZE + x) * 4 + 3] ?? 0) > 0) {
        topY = y;
        found = true;
        break;
      }
    }
    if (found) break;
  }

  let sumX = 0;
  let count = 0;
  const sampleY = Math.min(BODY_FRAME_SIZE - 1, topY + 4);
  for (let x = 18; x <= 46; x += 1) {
    if ((pixels[(sampleY * BODY_FRAME_SIZE + x) * 4 + 3] ?? 0) > 0) {
      sumX += x;
      count += 1;
    }
  }
  const centerX = count > 0 ? Math.round(sumX / count) : 31;
  return { topY, centerX };
}

export function applyExplorerPaletteToPixels(
  pixels: Uint8ClampedArray,
  palette: ExplorerPalette,
  direction: ExplorerBodyDirection,
): void {
  if (pixels.length !== BODY_FRAME_SIZE * BODY_FRAME_SIZE * 4) {
    throw new Error("Explorer palette conversion requires a 64 by 64 frame.");
  }

  const colors = {
    boots: toRgb(palette.boots),
    bootHighlight: toRgb(palette.bootHighlight),
    outfit: toRgb(palette.outfit),
    outfitOutline: toRgb(palette.outfitOutline),
    outfitHighlight: toRgb(palette.outfitHighlight),
    trousers: toRgb(palette.trousers),
    trim: toRgb(palette.trim),
    hair: toRgb(palette.hair),
    hairOutline: toRgb(palette.hairOutline),
    hairHighlight: toRgb(palette.hairHighlight),
    eyeInk: toRgb(EYE_INK),
    darkInk: toRgb("#1d1410"),
  };

  const { topY, centerX } = findHeadAnchor(pixels);

  for (let y = 0; y < BODY_FRAME_SIZE; y += 1) {
    for (let x = 0; x < BODY_FRAME_SIZE; x += 1) {
      const index = (y * BODY_FRAME_SIZE + x) * 4;
      if (pixels[index + 3] === 0) {
        continue;
      }

      if (matches(pixels, index, EYE_GREEN)) {
        setPixelColor(pixels, index, colors.eyeInk);
        continue;
      }

      const isSkinLight = matches(pixels, index, SKIN_LIGHT);
      const isSkinShadow = matches(pixels, index, SKIN_SHADOW);
      if (!isSkinLight && !isSkinShadow) {
        continue;
      }

      const dy = y - topY;
      const dx = x - centerX;

      // Head & face: dy = 0..12 (e.g. y = 18..30)
      const inHead = dy >= 0 && dy <= 12;
      const isHair =
        inHead &&
        (direction === "up" ||
          dy <= 6 ||
          (direction === "side" && dx <= -1 && dy <= 10) ||
          (direction === "down" && Math.abs(dx) >= 4 && dy <= 9));

      // Preserve natural skin on face (dy = 7..12) and hands (outer arms dy >= 17)
      const isFace = inHead && !isHair;
      const isHand = dy >= 17 && dy <= 21 && Math.abs(dx) >= 5;
      if (isFace || isHand) {
        continue;
      }

      const isBoots = dy >= 26 && Math.abs(dx) <= 8;
      const isTrousers = dy >= 21 && dy <= 25 && Math.abs(dx) <= 7;
      const isTorso = dy >= 13 && dy <= 20;

      if (isHair) {
        setPixelColor(
          pixels,
          index,
          isSkinShadow
            ? colors.hairOutline
            : dy <= 3 && Math.abs(dx) <= 3
              ? colors.hairHighlight
              : colors.hair,
        );
      } else if (isBoots) {
        setPixelColor(
          pixels,
          index,
          isSkinShadow ? colors.boots : colors.bootHighlight,
        );
      } else if (isTrousers) {
        setPixelColor(
          pixels,
          index,
          isSkinShadow ? colors.outfitOutline : colors.trousers,
        );
      } else if (isTorso) {
        if (dy === 19 && Math.abs(dx) <= 3) {
          // Leather belt & brass buckle
          setPixelColor(
            pixels,
            index,
            Math.abs(dx) <= 1 ? colors.trim : colors.boots,
          );
        } else if (dy <= 14 && Math.abs(dx) <= 2) {
          // Warm adventurer collar / scarf trim
          setPixelColor(pixels, index, colors.trim);
        } else {
          setPixelColor(
            pixels,
            index,
            isSkinShadow
              ? colors.outfitOutline
              : dy <= 16 && dx <= -1 && dx >= -3
                ? colors.outfitHighlight
                : colors.outfit,
          );
        }
      }
    }
  }

  // Sculpted adventurer hair volume on top of the head so the silhouette has real hair
  if (direction === "down") {
    for (let x = centerX - 4; x <= centerX + 4; x += 1) {
      setPixelAt(pixels, x, topY - 1, colors.darkInk);
      setPixelAt(pixels, x, topY, colors.hair);
      setPixelAt(pixels, x, topY + 1, Math.abs(x - centerX) <= 2 ? colors.hairHighlight : colors.hair);
    }
    // Swept bangs framing the forehead above the eyes
    setPixelAt(pixels, centerX - 4, topY + 5, colors.hairOutline);
    setPixelAt(pixels, centerX - 3, topY + 6, colors.hair);
    setPixelAt(pixels, centerX - 2, topY + 6, colors.hairHighlight);
    setPixelAt(pixels, centerX + 2, topY + 6, colors.hair);
    setPixelAt(pixels, centerX + 3, topY + 5, colors.hairOutline);
  } else if (direction === "side") {
    for (let x = centerX - 4; x <= centerX + 3; x += 1) {
      setPixelAt(pixels, x, topY - 1, colors.darkInk);
      setPixelAt(pixels, x, topY, colors.hair);
      setPixelAt(pixels, x, topY + 1, x <= centerX ? colors.hairHighlight : colors.hair);
    }
    // Back-of-head hair tail
    setPixelAt(pixels, centerX - 5, topY + 2, colors.darkInk);
    setPixelAt(pixels, centerX - 5, topY + 3, colors.hairOutline);
    setPixelAt(pixels, centerX - 5, topY + 4, colors.hair);
    setPixelAt(pixels, centerX - 5, topY + 5, colors.hairOutline);
  } else {
    for (let x = centerX - 4; x <= centerX + 4; x += 1) {
      setPixelAt(pixels, x, topY - 1, colors.darkInk);
      setPixelAt(pixels, x, topY, colors.hair);
    }
  }
}
