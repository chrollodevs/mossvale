import Phaser from "phaser";
import { PixelParticleSystem } from "./PixelParticleSystem";

export type FootstepSurface = "grass" | "dirt" | "mud" | "stone" | "wood" | "dungeon" | "sand" | "water";

const SURFACE_COLORS: Record<FootstepSurface, readonly number[]> = {
  grass: [0x8aa56b, 0x9bad73],
  dirt: [0xb89066, 0xd0aa79],
  mud: [0x776d50, 0x92835c],
  stone: [0xb5b4a8, 0xd0c9b8],
  wood: [0xb68b5e, 0xd0ad79],
  dungeon: [0x6c7280, 0x898899],
  sand: [0xdcc696, 0xe5d3a5],
  water: [0x7dd5d5, 0xa7e3df],
};

/** Sparse pixel motes timed to footsteps, tinted to the ground under the player. */
export class FootstepEffects {
  private elapsed = 0;
  private lastX: number | null = null;
  private lastY: number | null = null;
  private lastDirection: number | null = null;
  private turnCooldown = 0;
  private wasMoving = false;
  private wasSprinting = false;
  private readonly particles: PixelParticleSystem;

  constructor(scene: Phaser.Scene) {
    this.particles = PixelParticleSystem.for(scene);
  }

  update(
    delta: number,
    x: number,
    y: number,
    moving: boolean,
    sprinting: boolean,
    surface: FootstepSurface,
  ): void {
    if (this.lastX !== null && this.lastY !== null && moving) {
      const dx = x - this.lastX, dy = y - this.lastY;
      if (Math.hypot(dx, dy) > 0.12) {
        const direction = Math.atan2(dy, dx);
        if (this.lastDirection !== null && this.turnCooldown <= 0 &&
            Math.cos(direction - this.lastDirection) < 0.24) {
          const turnColor = SURFACE_COLORS[surface][0] ?? 0xffffff;
          this.particles.emit({
            x, y: y - 2, color: turnColor, count: 3,
            direction: this.lastDirection + Math.PI, spread: 1.05,
            speedMin: 22, speedMax: 42, gravity: 8, drag: 0.7,
            lifeMinMs: 190, lifeMaxMs: 300, sizeMin: 2, sizeMax: 3,
            alpha: 0.72, depth: y - 2,
          });
          this.turnCooldown = 390;
        }
        this.lastDirection = direction;
      }
    }
    this.lastX = x;
    this.lastY = y;
    this.turnCooldown = Math.max(0, this.turnCooldown - delta);
    if (!moving) {
      if (this.wasMoving && this.lastDirection !== null) {
        const stopColor = SURFACE_COLORS[surface][0] ?? 0xffffff;
        this.particles.emit({
          x, y: y - 1, color: stopColor, count: 2,
          direction: this.lastDirection + Math.PI, spread: 0.65,
          speedMin: 10, speedMax: 20, gravity: -4, drag: 3.2,
          lifeMinMs: 150, lifeMaxMs: 230, sizeMin: 2, sizeMax: 3,
          alpha: 0.48, depth: y - 2,
        });
      }
      this.wasMoving = false;
      this.elapsed = 0;
      this.wasSprinting = false;
      return;
    }
    this.wasMoving = true;
    const palette = SURFACE_COLORS[surface];
    const direction = this.lastDirection === null ? Math.PI / 2 : this.lastDirection + Math.PI;
    if (sprinting && !this.wasSprinting) {
      this.particles.emit({
        x, y: y - 1,
        color: palette[0] ?? 0xffffff,
        count: 3, direction, spread: 0.7,
        speedMin: 24, speedMax: 42, gravity: -8, drag: 2.4,
        lifeMinMs: 190, lifeMaxMs: 300, sizeMin: 2, sizeMax: 4,
        alpha: 0.76, depth: y - 2,
      });
    }
    this.wasSprinting = sprinting;
    this.elapsed += delta;
    const interval = sprinting ? 170 : 260;
    if (this.elapsed < interval) return;
    this.elapsed %= interval;
    this.particles.emit({
      x: x + Phaser.Math.Between(-2, 2), y: y - 1,
      color: palette[Phaser.Math.Between(0, palette.length - 1)] ?? palette[0] ?? 0xffffff,
      count: sprinting ? 3 : 2, direction, spread: sprinting ? 0.9 : 1.1,
      speedMin: sprinting ? 26 : 14, speedMax: sprinting ? 48 : 30,
      gravity: -8, drag: 2.4,
      lifeMinMs: 210, lifeMaxMs: sprinting ? 350 : 320,
      sizeMin: sprinting ? 3 : 2, sizeMax: sprinting ? 4 : 3,
      alpha: 0.76, depth: y - 2,
    });
  }
}
