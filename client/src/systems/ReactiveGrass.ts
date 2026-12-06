import Phaser from "phaser";
import { createPixelTexture } from "../world/pixelArt";

interface GrassBlade {
  readonly sprite: Phaser.GameObjects.Image;
  active: boolean;
  baseX: number;
  baseY: number;
  bendX: number;
  life: number;
  maxLife: number;
}

const TUFT_TEXTURE_KEY = "reactive-grass-tuft";
const POOL_SIZE = 24;
const SPAWN_INTERVAL_MS = 46;
const MAX_BEND = 0.42;

function ensureTuftTexture(scene: Phaser.Scene): void {
  if (scene.textures.exists(TUFT_TEXTURE_KEY)) {
    return;
  }

  createPixelTexture(scene, TUFT_TEXTURE_KEY, 9, 10, (ctx) => {
    // A compact clump of blades; origin is bottom-center so it bends from the base.
    ctx.fillStyle = "#3f6a45";
    ctx.fillRect(1, 5, 2, 5);
    ctx.fillRect(6, 4, 2, 6);
    ctx.fillStyle = "#5f9450";
    ctx.fillRect(2, 6, 1, 4);
    ctx.fillRect(5, 3, 1, 7);
    ctx.fillStyle = "#9cbe63";
    ctx.fillRect(5, 2, 1, 2);
    ctx.fillRect(6, 3, 1, 1);
  });
}

/**
 * A tiny fixed-size pool of grass tufts that bend away from the player as they
 * walk through grass, then spring back. Purely cosmetic and local: it never
 * emits network messages and is not part of authoritative state.
 */
export class ReactiveGrass {
  private readonly blades: GrassBlade[] = [];
  private spawnAccumulatorMs = 0;
  private lastX = Number.NaN;
  private lastY = Number.NaN;
  private headingX = 0;
  private headingY = 1;
  private cursor = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    depth: number,
  ) {
    ensureTuftTexture(scene);

    for (let i = 0; i < POOL_SIZE; i += 1) {
      const sprite = scene.add
        .image(0, 0, TUFT_TEXTURE_KEY)
        .setOrigin(0.5, 1)
        .setDepth(depth)
        .setVisible(false)
        .setActive(false);
      this.blades.push({
        sprite,
        active: false,
        baseX: 0,
        baseY: 0,
        bendX: 0,
        life: 0,
        maxLife: 360,
      });
    }
  }

  update(
    delta: number,
    playerX: number,
    playerY: number,
    moving: boolean,
    sprinting: boolean,
    onGrass: boolean,
  ): void {
    this.updateHeading(playerX, playerY);
    this.updateActiveBlades(delta);

    if (!moving || !onGrass) {
      this.spawnAccumulatorMs = 0;
      return;
    }

    this.spawnAccumulatorMs += delta;
    const interval = sprinting ? SPAWN_INTERVAL_MS * 0.7 : SPAWN_INTERVAL_MS;

    if (this.spawnAccumulatorMs < interval) {
      return;
    }

    this.spawnAccumulatorMs = 0;
    this.spawnBlade(playerX, playerY, sprinting);
  }

  private updateHeading(playerX: number, playerY: number): void {
    if (Number.isNaN(this.lastX) || Number.isNaN(this.lastY)) {
      this.lastX = playerX;
      this.lastY = playerY;
      return;
    }

    const dx = playerX - this.lastX;
    const dy = playerY - this.lastY;
    const length = Math.hypot(dx, dy);

    if (length > 0.01) {
      this.headingX = dx / length;
      this.headingY = dy / length;
      this.lastX = playerX;
      this.lastY = playerY;
    }
  }

  private spawnBlade(playerX: number, playerY: number, sprinting: boolean): void {
    const blade = this.blades[this.cursor];
    this.cursor = (this.cursor + 1) % this.blades.length;

    if (blade === undefined) {
      return;
    }

    // Place the tuft just behind the player (opposite travel) with a little
    // lateral scatter so a trail of bent grass is left in the player's wake.
    const lateral = (Math.random() - 0.5) * 12;
    const behind = 4 + Math.random() * 4;
    const x = playerX - this.headingX * behind - this.headingY * lateral;
    const y = playerY - this.headingY * behind + this.headingX * lateral;

    blade.active = true;
    blade.baseX = x;
    blade.baseY = y;
    // Bend in the direction of travel so the clump leans away from the player.
    blade.bendX = this.headingX;
    blade.life = 0;
    blade.maxLife = sprinting ? 300 : 360;

    blade.sprite
      .setPosition(Math.round(x), Math.round(y))
      .setDepth(Math.round(y))
      .setRotation(0)
      .setAlpha(0.9)
      .setVisible(true)
      .setActive(true);
  }

  private updateActiveBlades(delta: number): void {
    for (const blade of this.blades) {
      if (!blade.active) {
        continue;
      }

      blade.life += delta;
      const t = blade.life / blade.maxLife;

      if (t >= 1) {
        blade.active = false;
        blade.sprite.setVisible(false).setActive(false);
        continue;
      }

      // Fast bend-out, slower spring-back envelope.
      const envelope = t < 0.22 ? t / 0.22 : 1 - (t - 0.22) / 0.78;
      const angle = blade.bendX * MAX_BEND * envelope;

      blade.sprite.setRotation(angle);
      blade.sprite.setAlpha(0.9 * (1 - t * 0.6));
    }
  }

  reset(): void {
    this.spawnAccumulatorMs = 0;
    this.lastX = Number.NaN;
    this.lastY = Number.NaN;

    for (const blade of this.blades) {
      blade.active = false;
      blade.sprite.setVisible(false).setActive(false);
    }
  }
}

export type { GrassBlade as ReactiveGrassBlade };
export const REACTIVE_GRASS_MAX_BEND = MAX_BEND;