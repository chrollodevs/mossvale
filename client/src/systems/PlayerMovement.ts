import Phaser from "phaser";

import { TemporaryExplorer, type Facing } from "../entities/TemporaryExplorer";
import type { PlayerInputMessage } from "../../../shared/src/multiplayer.js";

const WALK_SPEED = 118;
const SPRINT_SPEED = 188;

export class PlayerMovement {
  private readonly up: Phaser.Input.Keyboard.Key;
  private readonly down: Phaser.Input.Keyboard.Key;
  private readonly left: Phaser.Input.Keyboard.Key;
  private readonly right: Phaser.Input.Keyboard.Key;
  private readonly sprint: Phaser.Input.Keyboard.Key;
  private readonly cursorKeys: Phaser.Types.Input.Keyboard.CursorKeys;
  private facing: Facing = "south";
  private enabled = true;
  private waitForRelease = false;
  private moving = false;
  private sprinting = false;

  get isMoving(): boolean {
    return this.moving;
  }

  get isSprinting(): boolean {
    return this.sprinting;
  }

  getNetworkInput(): PlayerInputMessage {
    if (!this.enabled) {
      return { x: 0, y: 0, sprint: false, facing: this.facing, px: this.player.x, py: this.player.y };
    }
    const horizontal = Number(this.cursorKeys.right.isDown || this.right.isDown) -
      Number(this.cursorKeys.left.isDown || this.left.isDown);
    const vertical = Number(this.cursorKeys.down.isDown || this.down.isDown) -
      Number(this.cursorKeys.up.isDown || this.up.isDown);
    const magnitude = Math.hypot(horizontal, vertical);
    const sprint = magnitude > 0 && this.sprint.isDown;
    return {
      x: magnitude === 0 ? 0 : horizontal / magnitude,
      y: magnitude === 0 ? 0 : vertical / magnitude,
      sprint,
      facing: this.facing,
      // Read after the current frame's Arcade physics step (scene.update runs
      // after the physics UPDATE event), so this is the collision-resolved spot.
      px: this.player.x,
      py: this.player.y,
    };
  }

  constructor(
    scene: Phaser.Scene,
    private readonly player: TemporaryExplorer,
  ) {
    const keyboard = scene.input.keyboard;
    if (keyboard === null) {
      throw new Error("Keyboard input is unavailable for player movement.");
    }

    this.cursorKeys = keyboard.createCursorKeys();
    this.up = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.W);
    this.down = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.S);
    this.left = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.A);
    this.right = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.D);
    this.sprint = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SHIFT);
  }

  update(time: number): void {
    if (!this.enabled) {
      this.moving = false;
      this.sprinting = false;
      this.player.setVelocity(0, 0);
      this.player.showPose(this.facing, false, false, time);
      return;
    }

    const moveUp = this.cursorKeys.up.isDown || this.up.isDown;
    const moveDown = this.cursorKeys.down.isDown || this.down.isDown;
    const moveLeft = this.cursorKeys.left.isDown || this.left.isDown;
    const moveRight = this.cursorKeys.right.isDown || this.right.isDown;
    const movementKeyDown = moveUp || moveDown || moveLeft || moveRight;

    if (this.waitForRelease) {
      this.moving = false;
      this.sprinting = false;
      this.player.setVelocity(0, 0);
      this.player.showPose(this.facing, false, false, time);
      if (movementKeyDown) {
        return;
      }

      this.waitForRelease = false;
    }

    const horizontal = Number(moveRight) - Number(moveLeft);
    const vertical = Number(moveDown) - Number(moveUp);
    const isMoving = horizontal !== 0 || vertical !== 0;
    const isSprinting = isMoving && this.sprint.isDown;
    this.moving = isMoving;
    this.sprinting = isSprinting;
    const diagonalScale = horizontal !== 0 && vertical !== 0 ? Math.SQRT1_2 : 1;
    const speed = (isSprinting ? SPRINT_SPEED : WALK_SPEED) * this.player.currentActionMovementScale;

    this.player.setVelocity(
      horizontal * speed * diagonalScale,
      vertical * speed * diagonalScale,
    );

    if (moveUp && !moveDown) {
      this.facing = "north";
    } else if (moveDown && !moveUp) {
      this.facing = "south";
    } else if (moveLeft && !moveRight) {
      this.facing = "west";
    } else if (moveRight && !moveLeft) {
      this.facing = "east";
    }

    this.player.showPose(this.facing, isMoving, isSprinting, time);
  }

  setEnabled(enabled: boolean): void {
    if (this.enabled === enabled) {
      return;
    }

    this.enabled = enabled;
    this.waitForRelease = true;
    if (!enabled) {
      this.player.setVelocity(0, 0);
    }
  }
}
