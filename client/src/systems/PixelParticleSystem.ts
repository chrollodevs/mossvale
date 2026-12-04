import Phaser from "phaser";

import { advanceParticle, type ParticleMotionState } from "./ParticleMotion";

export interface PixelBurstOptions {
  readonly x: number;
  readonly y: number;
  readonly color: number;
  readonly count: number;
  readonly direction?: number;
  /** Total cone angle. Defaults to a full circle. */
  readonly spread?: number;
  readonly speedMin?: number;
  readonly speedMax?: number;
  readonly accelerationX?: number;
  readonly accelerationY?: number;
  readonly gravity?: number;
  readonly drag?: number;
  readonly lifeMinMs?: number;
  readonly lifeMaxMs?: number;
  readonly sizeMin?: number;
  readonly sizeMax?: number;
  readonly alpha?: number;
  readonly depth?: number;
}

interface PooledPixel extends ParticleMotionState {
  readonly sprite: Phaser.GameObjects.Rectangle;
  startingAlpha: number;
}

const MAX_PARTICLES_PER_SCENE = 56;

/** Scene-local bounded pixel pool shared by movement, combat, and pickups. */
export class PixelParticleSystem {
  private static readonly systems = new WeakMap<Phaser.Scene, PixelParticleSystem>();
  private readonly particles: PooledPixel[] = [];
  private destroyed = false;

  static for(scene: Phaser.Scene): PixelParticleSystem {
    const existing = this.systems.get(scene);
    if (existing !== undefined) return existing;
    const system = new PixelParticleSystem(scene);
    this.systems.set(scene, system);
    return system;
  }

  private constructor(private readonly scene: Phaser.Scene) {
    scene.events.on(Phaser.Scenes.Events.UPDATE, this.update, this);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
  }

  emit(options: PixelBurstOptions): void {
    if (this.destroyed || options.count <= 0) return;
    const count = Math.min(Math.floor(options.count), MAX_PARTICLES_PER_SCENE);
    const spread = options.spread ?? Math.PI * 2;
    const baseDirection = options.direction ?? 0;
    const speedMin = options.speedMin ?? 24;
    const speedMax = Math.max(speedMin, options.speedMax ?? 72);
    const lifeMin = options.lifeMinMs ?? 170;
    const lifeMax = Math.max(lifeMin, options.lifeMaxMs ?? 310);
    const sizeMin = options.sizeMin ?? 1;
    const sizeMax = Math.max(sizeMin, options.sizeMax ?? 3);
    const angleMin = options.direction === undefined ? 0 : baseDirection - spread / 2;
    const angleWidth = options.direction === undefined ? Math.PI * 2 : spread;

    for (let index = 0; index < count; index += 1) {
      const particle = this.acquire();
      if (particle === null) break;
      const angle = angleMin + Math.random() * angleWidth;
      const speed = speedMin + Math.random() * (speedMax - speedMin);
      const life = lifeMin + Math.random() * (lifeMax - lifeMin);
      const size = Math.round(sizeMin + Math.random() * (sizeMax - sizeMin));
      particle.x = options.x;
      particle.y = options.y;
      particle.velocityX = Math.cos(angle) * speed;
      particle.velocityY = Math.sin(angle) * speed;
      particle.accelerationX = options.accelerationX ?? 0;
      particle.accelerationY = (options.accelerationY ?? 0) + (options.gravity ?? 0);
      particle.drag = options.drag ?? 1.8;
      particle.remainingMs = life;
      particle.startingAlpha = options.alpha ?? 0.78;
      particle.sprite.setPosition(options.x, options.y).setSize(size, size)
        .setFillStyle(options.color, particle.startingAlpha)
        .setAlpha(particle.startingAlpha)
        .setDepth(options.depth ?? options.y + 42)
        .setVisible(true).setActive(true);
    }
  }

  private readonly update = (_time: number, delta: number): void => {
    for (let index = 0; index < this.particles.length; index += 1) {
      const particle = this.particles[index];
      if (particle === undefined) continue;
      if (!particle.sprite.active) continue;
      advanceParticle(particle, delta);
      if (particle.remainingMs <= 0) {
        particle.sprite.setVisible(false).setActive(false);
        continue;
      }
      particle.sprite.setPosition(particle.x, particle.y)
        .setAlpha(particle.startingAlpha * Math.min(1, particle.remainingMs / 95));
    }
  };

  private acquire(): PooledPixel | null {
    for (let index = 0; index < this.particles.length; index += 1) {
      const particle = this.particles[index];
      if (particle !== undefined && !particle.sprite.active) return particle;
    }
    if (this.particles.length >= MAX_PARTICLES_PER_SCENE) return null;
    const sprite = this.scene.add.rectangle(0, 0, 2, 2, 0xffffff, 0)
      .setOrigin(0.5).setVisible(false).setActive(false);
    const particle: PooledPixel = {
      sprite,
      x: 0,
      y: 0,
      velocityX: 0,
      velocityY: 0,
      accelerationX: 0,
      accelerationY: 0,
      drag: 0,
      remainingMs: 0,
      startingAlpha: 0,
    };
    this.particles.push(particle);
    return particle;
  }

  private destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.scene.events.off(Phaser.Scenes.Events.UPDATE, this.update, this);
    this.particles.forEach((particle) => particle.sprite.destroy());
    this.particles.length = 0;
    PixelParticleSystem.systems.delete(this.scene);
  }
}
