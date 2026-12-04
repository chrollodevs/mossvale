import assert from "node:assert/strict";
import test from "node:test";

import { advanceParticle, type ParticleMotionState } from "../client/src/systems/ParticleMotion.ts";

function particle(overrides: Partial<ParticleMotionState> = {}): ParticleMotionState {
  return {
    x: 0,
    y: 0,
    velocityX: 100,
    velocityY: -20,
    accelerationX: 0,
    accelerationY: 10,
    drag: 0,
    remainingMs: 300,
    ...overrides,
  };
}

test("pixel particles retain their own momentum and respond to acceleration", () => {
  const state = particle();
  advanceParticle(state, 100);
  assert.equal(state.x, 10);
  assert.equal(state.velocityX, 100);
  assert.ok(Math.abs(state.y - (-1.9)) < 1e-12);
  assert.ok(Math.abs(state.velocityY - (-19)) < 1e-12);
  assert.equal(state.remainingMs, 200);
});

test("pixel particle drag decelerates motion and lifetime reaches cleanup", () => {
  const state = particle({ drag: 4, accelerationY: 0, velocityY: 0, remainingMs: 80 });
  advanceParticle(state, 80);
  assert.ok(state.velocityX < 100);
  assert.ok(state.x > 0);
  assert.equal(state.remainingMs, 0);
});
