const OUTLINE = [232, 229, 211, 232] as const;

/** Adds a crisp one-pixel outline to transparent neighbors without changing source pixels. */
export function addPixelOutline(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
): void {
  if (rgba.length !== width * height * 4) {
    throw new RangeError("Outline buffer dimensions do not match its pixel data.");
  }

  const sourceAlpha = new Uint8Array(width * height);
  for (let index = 0; index < sourceAlpha.length; index += 1) {
    sourceAlpha[index] = rgba[index * 4 + 3] ?? 0;
  }

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const pixelIndex = y * width + x;
      if ((sourceAlpha[pixelIndex] ?? 0) !== 0) continue;

      let touchesSprite = false;
      for (let dy = -1; dy <= 1 && !touchesSprite; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          if (dx === 0 && dy === 0) continue;
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
          if ((sourceAlpha[ny * width + nx] ?? 0) > 0) {
            touchesSprite = true;
            break;
          }
        }
      }

      if (touchesSprite) rgba.set(OUTLINE, pixelIndex * 4);
    }
  }
}
