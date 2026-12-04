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
  readonly walkTextureKey?: string;
  readonly walkAnimationKey?: string;
  readonly walkFrameCount?: number;
  readonly walkFrameRate?: number;
  readonly nightPosition?: { readonly x: number; readonly y: number };
}

const FOOT_ANCHOR_Y = 47 / 64;

export class StoryNpc extends Phaser.Physics.Arcade.Sprite {
  private readonly shadow: Phaser.GameObjects.Image;
  private readonly dayPosition: { readonly x: number; readonly y: number };
  private readonly nightPosition: { readonly x: number; readonly y: number } | null;
  private readonly idleTextureKey: string;
  private readonly idleAnimationKey: string;
  private readonly walkTextureKey: string | null;
  private readonly walkAnimationKey: string | null;
  private currentAnimationKey: string;
  readonly nameplate: CharacterNameplate;

  constructor(scene: Phaser.Scene, config: StoryNpcConfig) {
    const animationDefs = [
      {
        key: config.animationKey,
        texture: config.textureKey,
        frameCount: config.frameCount,
        frameRate: 2.5,
      },
      ...(config.walkTextureKey !== undefined && config.walkAnimationKey !== undefined
        ? [{
            key: config.walkAnimationKey,
            texture: config.walkTextureKey,
            frameCount: config.walkFrameCount ?? 6,
            frameRate: config.walkFrameRate ?? 8,
          }]
        : []),
    ];
    animationDefs.forEach((animation) => {
      if (!scene.anims.exists(animation.key)) {
        scene.anims.create({
          key: animation.key,
          frames: scene.anims.generateFrameNumbers(animation.texture, {
            start: 0,
            end: animation.frameCount - 1,
          }),
          frameRate: animation.frameRate,
          repeat: -1,
        });
      }
    });

    super(scene, config.x, config.y, config.textureKey, 0);
    this.dayPosition = { x: config.x, y: config.y };
    this.nightPosition = config.nightPosition ?? null;
    this.idleTextureKey = config.textureKey;
    this.idleAnimationKey = config.animationKey;
    this.walkTextureKey = config.walkTextureKey ?? null;
    this.walkAnimationKey = config.walkAnimationKey ?? null;
    this.currentAnimationKey = config.animationKey;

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

  syncToPhase(_dayPhase: DayPhase): void {
    if (this.nightPosition === null) {
      return;
    }
    // Phase changes set the destination; update() walks there over time so
    // schedule transitions never snap a character across the town.
    this.setVelocity(0, 0);
    this.setWalking(false);
    this.syncVisuals();
  }

  setPresentationVisible(visible: boolean): void {
    this.setVisible(visible);
    this.shadow.setVisible(visible);
    this.nameplate.setVisible(visible);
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
        this.setWalking(true);
      } else {
        this.setVelocity(0, 0);
        this.setFlipX(false);
        this.setWalking(false);
      }
    }
    this.syncVisuals();
  }

  private setWalking(walking: boolean): void {
    const textureKey = walking && this.walkTextureKey !== null
      ? this.walkTextureKey
      : this.idleTextureKey;
    const animationKey = walking && this.walkAnimationKey !== null
      ? this.walkAnimationKey
      : this.idleAnimationKey;
    if (animationKey === this.currentAnimationKey) {
      return;
    }
    this.setTexture(textureKey, 0);
    this.currentAnimationKey = animationKey;
    this.play(animationKey);
  }

  private syncVisuals(): void {
    this.setDepth(this.y);
    this.shadow.setPosition(this.x, this.y + 1);
    this.shadow.setDepth(this.y - 1);
    this.nameplate.update();
  }
}
