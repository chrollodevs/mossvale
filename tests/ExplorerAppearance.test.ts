import assert from "node:assert/strict";
import test from "node:test";

import { PLAYER_APPEARANCES } from "../client/src/systems/CharacterProfile";
import { applyExplorerPaletteToPixels } from "../client/src/world/explorerAppearance";

const FRAME_SIZE = 64;

function framePixels(): Uint8ClampedArray {
  return new Uint8ClampedArray(FRAME_SIZE * FRAME_SIZE * 4);
}

function setPixel(
  pixels: Uint8ClampedArray,
  x: number,
  y: number,
  color: readonly [number, number, number],
): void {
  const index = (y * FRAME_SIZE + x) * 4;
  pixels[index] = color[0];
  pixels[index + 1] = color[1];
  pixels[index + 2] = color[2];
  pixels[index + 3] = 255;
}

function colorAt(
  pixels: Uint8ClampedArray,
  x: number,
  y: number,
): readonly number[] {
  const index = (y * FRAME_SIZE + x) * 4;
  return [pixels[index], pixels[index + 1], pixels[index + 2]];
}

function hexRgb(color: string): readonly number[] {
  return [
    Number.parseInt(color.slice(1, 3), 16),
    Number.parseInt(color.slice(3, 5), 16),
    Number.parseInt(color.slice(5, 7), 16),
  ];
}

test("explorer palette dresses the body while preserving the down-facing face", () => {
  const pixels = framePixels();
  // Top of head at y=18
  setPixel(pixels, 31, 18, [0xd9, 0xa0, 0x66]);
  // Hair at y=22
  setPixel(pixels, 31, 22, [0xd9, 0xa0, 0x66]);
  // Face & eye at y=28
  setPixel(pixels, 31, 28, [0xd9, 0xa0, 0x66]);
  setPixel(pixels, 32, 28, [0x4c, 0xb5, 0x28]);
  // Torso at y=34
  setPixel(pixels, 31, 34, [0xd9, 0xa0, 0x66]);
  // Trousers at y=40
  setPixel(pixels, 30, 40, [0xd9, 0xa0, 0x66]);

  applyExplorerPaletteToPixels(pixels, PLAYER_APPEARANCES.fern.palette, "down");

  assert.deepEqual(colorAt(pixels, 31, 34), hexRgb("#4d8062"));
  assert.deepEqual(colorAt(pixels, 30, 40), hexRgb("#354437"));
  assert.deepEqual(colorAt(pixels, 31, 22), hexRgb("#75503a"));
  assert.deepEqual(colorAt(pixels, 31, 28), [0xd9, 0xa0, 0x66]);
  assert.deepEqual(colorAt(pixels, 32, 28), [0x3b, 0x2c, 0x25]);
});

test("up-facing explorer sprites use the back-of-head hair palette", () => {
  const pixels = framePixels();
  setPixel(pixels, 31, 18, [0xd9, 0xa0, 0x66]);
  setPixel(pixels, 31, 28, [0xd9, 0xa0, 0x66]);

  applyExplorerPaletteToPixels(pixels, PLAYER_APPEARANCES.river.palette, "up");

  assert.deepEqual(colorAt(pixels, 31, 28), hexRgb("#8b5a3c"));
});
