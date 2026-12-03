import Phaser from "phaser";

import type { DayPhase } from "../systems/WorldEnvironmentSystem";
import { CharacterNameplate } from "./CharacterNameplate";

export interface StoryNpcConfig {
  readonly x: number;
  readonly y: number;
  readonly name: string;
  readonly textureKey: string;
  readonly animationKey: string;
  readonly frameCount: number;
  readonly nightPosition?: { readonly x: number; readonly y: number };
}

const FOOT_ANCHOR_Y = 47 / 64;

export class StoryNpc extends Phaser.Physics.Arcade.Sprite {
  private readonly shadow: Phaser.GameObjects.Image;
  private readonly dayPosition: { readonly x: number; readonly y: number };
  private readonly nightPosition: { readonly x: number; readonly y: number } | null;
  readonly nameplate: CharacterNameplate;

  constructor(scene: Phaser.Scene, config: StoryNpcConfig) {
    if (!scene.anims.exists(config.animationKey)) {
      scene.anims.create({
        key: config.animationKey,
        frames: scene.anims.generateFrameNumbers(config.textureKey, {
          start: 0,
          end: config.frameCount - 1,
        }),
        frameRate: 2.5,
        repeat: -1,
      });
    }

    super(scene, config.x, config.y, config.textureKey, 0);
    this.dayPosition = { x: config.x, y: config.y };
    this.nightPosition = config.nightPosition ?? null;

    scene.add.existing(this);
    const isDynamic = this.nightPosition !== null;
    scene.physics.add.existing(this, !isDynamic);

    this.setOrigin(0.5, FOOT_ANCHOR_Y);
    this.setScale(1.75);
    this.setDepth(config.y);
    this.play(config.animationKey);

    this.shadow = scene.add.image(config.x, config.y + 1, "explorer-shadow");
    this.shadow.setOrigin(0.5, 0.5);
    this.shadow.setScale(1.75);
    this.shadow.setDepth(config.y - 1);

    const body = this.body;
    if (isDynamic) {
      if (!(body instanceof Phaser.Physics.Arcade.Body)) {
        throw new Error(`${config.name} requires a dynamic Arcade Physics body.`);
      }
      this.setImmovable(true);
      body.setSize(12, 8);
      body.setOffset(26, 39);
    } else {
      if (!(body instanceof Phaser.Physics.Arcade.StaticBody)) {
        throw new Error(`${config.name} requires a static Arcade Physics body.`);
      }
      body.setSize(12, 8);
      body.setOffset(26, 39);
    }

    this.nameplate = new CharacterNameplate(scene, this, config.name);
  }

  syncToPhase(dayPhase: DayPhase): void {
    if (this.nightPosition === null) {
      return;
    }
    const isEvening = dayPhase === "Evening" || dayPhase === "Night";
    const dest = isEvening ? this.nightPosition : this.dayPosition;
    this.setPosition(dest.x, dest.y);
    this.setVelocity(0, 0);
    this.syncVisuals();
  }

  override update(dayPhase: DayPhase = "Morning"): void {
    if (this.nightPosition !== null) {
      const isEvening = dayPhase === "Evening" || dayPhase === "Night";
      const target = isEvening ? this.nightPosition : this.dayPosition;
      const dx = target.x - this.x;
      const dy = target.y - this.y;
      const dist = Math.hypot(dx, dy);
      if (dist >= 4) {
        const speed = 36;
        this.setVelocity((dx / dist) * speed, (dy / dist) * speed);
        this.setFlipX(dx < 0);
      } else {
        this.setVelocity(0, 0);
        this.setFlipX(false);
      }
    }
    this.syncVisuals();
  }

  private syncVisuals(): void {
    this.setDepth(this.y);
    this.shadow.setPosition(this.x, this.y + 1);
    this.shadow.setDepth(this.y - 1);
    this.nameplate.update();
  }
}
