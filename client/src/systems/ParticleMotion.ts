export interface ParticleMotionState {
  x: number;
  y: number;
  velocityX: number;
  velocityY: number;
  accelerationX: number;
  accelerationY: number;
  drag: number;
  remainingMs: number;
}

/** Semi-implicit motion with exponential drag; mutates pooled state without per-frame allocations. */
export function advanceParticle(state: ParticleMotionState, deltaMs: number): void {
  const seconds = Math.max(0, deltaMs) / 1000;
  state.velocityX += state.accelerationX * seconds;
  state.velocityY += state.accelerationY * seconds;
  const dragFactor = Math.exp(-Math.max(0, state.drag) * seconds);
  state.velocityX *= dragFactor;
  state.velocityY *= dragFactor;
  state.x += state.velocityX * seconds;
  state.y += state.velocityY * seconds;
  state.remainingMs -= Math.max(0, deltaMs);
}
