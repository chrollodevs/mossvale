import assert from "node:assert/strict";
import { test } from "node:test";

import {
  EnvironmentMotion,
  type MotionImage,
} from "../client/src/systems/EnvironmentMotion";

class TestImage implements MotionImage {
  active = true;

  constructor(
    public x: number,
    public y: number,
    public alpha: number,
  ) {}

  setPosition(x: number, y: number): this {
    this.x = x;
    this.y = y;
    return this;
  }

  setAlpha(alpha: number): this {
    this.alpha = alpha;
    return this;
  }
}

test("sway animates a prop within its configured bounds", () => {
  const image = new TestImage(10, 20, 0.5);
  const motion = new EnvironmentMotion();

  motion.addSway(image, {
    phase: 0,
    frequency: Math.PI / 2,
    amplitudeX: 2,
    amplitudeY: 3,
    alphaMin: 0.2,
    alphaMax: 0.8,
  });

  motion.update(1000);
  assert.equal(image.x, 12);
  assert.equal(image.alpha, 0.8);

  motion.update(3000);
  assert.equal(image.x, 8);
  assert.equal(image.alpha, 0.2);
});

test("water ribbons flow around the world boundary", () => {
  const image = new TestImage(0, 0, 0.5);
  const motion = new EnvironmentMotion();

  motion.addFlow(image, {
    startY: 98,
    speed: 4,
    offsetX: 5,
    phase: 0,
    worldHeight: 100,
    centerAtY: (y) => y,
  });

  motion.update(1000);
  assert.equal(image.x, 7);
  assert.equal(image.y, 2);
});

test("inactive environment images are left untouched", () => {
  const image = new TestImage(10, 20, 0.5);
  image.active = false;
  const motion = new EnvironmentMotion();

  motion.addSway(image, {
    phase: 0,
    frequency: 1,
    amplitudeX: 2,
  });

  motion.update(1000);
  assert.equal(image.x, 10);
  assert.equal(image.y, 20);
  assert.equal(image.alpha, 0.5);
});
