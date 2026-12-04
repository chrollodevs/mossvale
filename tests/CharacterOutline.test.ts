import assert from "node:assert/strict";
import test from "node:test";

import { addPixelOutline } from "../client/src/world/characterOutline.ts";

test("pixel outline touches transparent neighbors and leaves sprite pixels unchanged", () => {
  const rgba = new Uint8ClampedArray(5 * 5 * 4);
  const center = (2 * 5 + 2) * 4;
  rgba.set([40, 50, 60, 255], center);

  addPixelOutline(rgba, 5, 5);

  assert.deepEqual(Array.from(rgba.slice(center, center + 4)), [40, 50, 60, 255]);
  assert.deepEqual(Array.from(rgba.slice((1 * 5 + 1) * 4, (1 * 5 + 1) * 4 + 4)), [232, 229, 211, 232]);
  assert.deepEqual(Array.from(rgba.slice(0, 4)), [0, 0, 0, 0]);
});

test("pixel outline rejects a buffer whose dimensions do not match", () => {
  assert.throws(() => addPixelOutline(new Uint8ClampedArray(4), 2, 2), RangeError);
});
