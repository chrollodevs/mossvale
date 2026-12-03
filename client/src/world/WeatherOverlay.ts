import Phaser from "phaser";

import type { EnvironmentSnapshot } from "../systems/WorldEnvironmentSystem";

interface RainDrop {
  x: number;
  y: number;
  speed: number;
  length: number;
}

const RAIN_DROP_COUNT = 54;

export class WeatherOverlay {
  private readonly tintRect: Phaser.GameObjects.Rectangle;
  private readonly rainGfx: Phaser.GameObjects.Graphics;
  private readonly drops: RainDrop[] = [];
  private readonly width: number;
  private readonly height: number;

  constructor(scene: Phaser.Scene) {
    this.width = scene.scale.gameSize.width;
    this.height = scene.scale.gameSize.height;

    this.tintRect = scene.add
      .rectangle(0, 0, this.width, this.height, 0x162544, 0)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(9400);

    this.rainGfx = scene.add
      .graphics()
      .setScrollFactor(0)
      .setDepth(9401);

    for (let i = 0; i < RAIN_DROP_COUNT; i += 1) {
      this.drops.push({
        x: Math.random() * this.width,
        y: Math.random() * this.height,
        speed: 320 + Math.random() * 140,
        length: 8 + Math.random() * 6,
      });
    }
  }

  update(deltaMs: number, snapshot: EnvironmentSnapshot): void {
    this.tintRect.setFillStyle(snapshot.tintColor, snapshot.tintAlpha);

    this.rainGfx.clear();
    if (snapshot.rainIntensity <= 0.02) {
      return;
    }

    const dt = Math.min(0.1, deltaMs / 1000);
    const activeDrops = Math.floor(RAIN_DROP_COUNT * snapshot.rainIntensity);
    this.rainGfx.lineStyle(1, 0xb7d4dc, 0.36 * snapshot.rainIntensity);

    for (let i = 0; i < activeDrops; i += 1) {
      const drop = this.drops[i];
      if (drop === undefined) {
        continue;
      }

      drop.x -= drop.speed * 0.25 * dt;
      drop.y += drop.speed * dt;

      if (drop.y > this.height) {
        drop.y = -12;
        drop.x = Math.random() * (this.width + 80);
      }
      if (drop.x < -12) {
        drop.x += this.width + 24;
      }

      this.rainGfx.beginPath();
      this.rainGfx.moveTo(drop.x, drop.y);
      this.rainGfx.lineTo(drop.x - drop.length * 0.25, drop.y + drop.length);
      this.rainGfx.strokePath();
    }
  }

  destroy(): void {
    this.tintRect.destroy();
    this.rainGfx.destroy();
  }
}
