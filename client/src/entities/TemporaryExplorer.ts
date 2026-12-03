import Phaser from "phaser";

import {
  DEFAULT_APPEARANCE_ID,
  type PlayerAppearanceId,
} from "../systems/CharacterProfile";
import type { WeaponAttackStyle } from "../systems/WeaponDefinitions";
import {
  createExplorerTextures,
  explorerDirectionForFacing,
  explorerFrameKey,
  explorerTextureKey,
  type ExplorerMotion,
} from "../world/explorerSprites";

export type Facing = "south" | "north" | "east" | "west";
export type ExplorerActionMotion = WeaponAttackStyle | "hit";

const FRAME_COUNTS: Record<ExplorerMotion, number> = {
  idle: 4,
  walk: 6,
  run: 6,
  slice: 8,
  pierce: 8,
  crush: 8,
  hit: 4,
};

const FRAME_DURATION_MS: Record<ExplorerMotion, number> = {
  idle: 360,
  walk: 110,
  run: 78,
  slice: 36,
  pierce: 34,
  crush: 38,
  hit: 65,
};

const FOOT_ANCHOR_Y = 47 / 64;

export class TemporaryExplorer extends Phaser.Physics.Arcade.Sprite {
  private readonly shadow: Phaser.GameObjects.Image;
  private currentTexture: string;
  private currentFrame: string;
  private appearance: PlayerAppearanceId;
  private facing: Facing = "south";
  private motion: ExplorerMotion = "idle";
  private frameIndex = 0;
  private activeAction: ExplorerActionMotion | null = null;
  private actionStartTime = 0;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    appearance: PlayerAppearanceId = DEFAULT_APPEARANCE_ID,
  ) {
    createExplorerTextures(scene);
    const texture = explorerTextureKey(appearance);
    const frame = explorerFrameKey("idle", "down", 0);
    super(scene, x, y, texture, frame);
    this.currentTexture = texture;
    this.currentFrame = frame;
    this.appearance = appearance;

    scene.add.existing(this);
    scene.physics.add.existing(this);

    this.shadow = scene.add.image(x, y + 1, "explorer-shadow");
    this.shadow.setOrigin(0.5, 0.5);
    this.shadow.setScale(1.75);
    this.shadow.setDepth(y - 1);
    this.setScale(1.75);
    this.setOrigin(0.5, FOOT_ANCHOR_Y);
    this.setDepth(y);
    this.setCollideWorldBounds(true);

    const body = this.body;
    if (!(body instanceof Phaser.Physics.Arcade.Body)) {
      throw new Error("The explorer requires an Arcade Physics body.");
    }

    body.setSize(12, 8);
    body.setOffset(26, 39);
  }

  get appearanceId(): PlayerAppearanceId {
    return this.appearance;
  }

  get currentFacing(): Facing {
    return this.facing;
  }

  get isActionPlaying(): boolean {
    return this.activeAction !== null;
  }

  setAppearance(appearance: PlayerAppearanceId): void {
    if (this.appearance === appearance) {
      return;
    }

    this.appearance = appearance;
    this.updateSpriteFrame();
  }

  playAction(action: ExplorerActionMotion, time: number): void {
    this.activeAction = action;
    this.actionStartTime = time;
    this.motion = action;
    this.frameIndex = 0;
    this.updateSpriteFrame();
    this.syncDepthAndShadow();
  }

  showPose(facing: Facing, moving: boolean, running: boolean, time: number): void {
    this.facing = facing;

    if (this.activeAction !== null) {
      const duration =
        FRAME_COUNTS[this.activeAction] * FRAME_DURATION_MS[this.activeAction];
      const elapsed = time - this.actionStartTime;
      if (elapsed < duration) {
        this.motion = this.activeAction;
        this.frameIndex = Math.min(
          FRAME_COUNTS[this.activeAction] - 1,
          Math.floor(elapsed / FRAME_DURATION_MS[this.activeAction]),
        );
        this.updateSpriteFrame();
        this.syncDepthAndShadow();
        return;
      }

      this.activeAction = null;
    }

    this.motion = !moving ? "idle" : running ? "run" : "walk";
    this.frameIndex =
      Math.floor(time / FRAME_DURATION_MS[this.motion]) %
      FRAME_COUNTS[this.motion];
    this.updateSpriteFrame();
    this.syncDepthAndShadow();
  }

  private syncDepthAndShadow(): void {
    this.setDepth(this.y);
    this.shadow.setPosition(this.x, this.y + 1);
    this.shadow.setDepth(this.y - 1);
  }

  private updateSpriteFrame(): void {
    const direction = explorerDirectionForFacing(this.facing);
    const texture = explorerTextureKey(this.appearance);
    const frame = explorerFrameKey(this.motion, direction, this.frameIndex);

    if (texture !== this.currentTexture || frame !== this.currentFrame) {
      this.setTexture(texture, frame);
      this.currentTexture = texture;
      this.currentFrame = frame;
    }

    this.setFlipX(this.facing === "west");
  }
}
