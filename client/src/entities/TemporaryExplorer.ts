import Phaser from "phaser";

import {
  DEFAULT_APPEARANCE_ID,
  type PlayerAppearanceId,
} from "../systems/CharacterProfile";
import {
  getWeaponDefinition,
  type WeaponAttackStyle,
  type WeaponChoreography,
  type WeaponId,
} from "../systems/WeaponDefinitions";
import { CAPE_DEFINITIONS, type CapeId } from "../systems/CosmeticDefinitions";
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

function smoothstep(value: number): number {
  const t = Phaser.Math.Clamp(value, 0, 1);
  return t * t * (3 - 2 * t);
}

function lerp(start: number, end: number, amount: number): number {
  return start + (end - start) * amount;
}

export class TemporaryExplorer extends Phaser.Physics.Arcade.Sprite {
  private readonly shadow: Phaser.GameObjects.Image;
  private readonly heldWeapon: Phaser.GameObjects.Sprite;
  private readonly cape: Phaser.GameObjects.Sprite;
  private currentTexture: string;
  private currentFrame: string;
  private appearance: PlayerAppearanceId;
  private facing: Facing = "south";
  private motion: ExplorerMotion = "idle";
  private frameIndex = 0;
  private activeAction: ExplorerActionMotion | null = null;
  private actionStartTime = 0;
  private equippedWeaponId: WeaponId | null = null;
  private equippedCapeId: CapeId | null = null;
  private attackChoreography: WeaponChoreography = "sweep";
  private actionMovementScale = 1;
  private actionPresentationMs = 290;
  private actionStartupMs = 0;
  private actionActiveMs = 100;
  private actionGeneration = 0;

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
    this.cape = scene.add.sprite(x, y - 31, "equipment-nature-cape", 0);
    this.cape.setOrigin(0.5, 0.5).setScale(1.45).setVisible(false);
    this.heldWeapon = scene.add.sprite(x, y - 31, "weapon-ashwood_staff", 0);
    this.heldWeapon.setOrigin(0.5, 0.5).setScale(1.35).setVisible(false);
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

  get currentActionMovementScale(): number {
    return this.activeAction === null ? 1 : this.actionMovementScale;
  }

  isAttackActionCurrent(generation: number): boolean {
    return this.actionGeneration === generation &&
      this.activeAction !== null &&
      this.activeAction !== "hit";
  }

  setAppearance(appearance: PlayerAppearanceId): void {
    if (this.appearance === appearance) {
      return;
    }

    this.appearance = appearance;
    this.updateSpriteFrame();
  }

  setEquipment(weaponId: WeaponId | null, capeId: CapeId | null): void {
    if (this.equippedWeaponId === weaponId && this.equippedCapeId === capeId) return;
    this.equippedWeaponId = weaponId;
    const weaponTexture = weaponId === null ? undefined : getWeaponDefinition(weaponId).heldTextureKey;
    if (weaponTexture !== undefined && this.scene.textures.exists(weaponTexture)) {
      this.heldWeapon.setTexture(weaponTexture, 0).setVisible(false);
    } else {
      this.heldWeapon.setVisible(false);
    }
    this.setCape(capeId);
    this.syncEquipment(0);
  }

  // Cape-only update (used for remote players so their snapshot cape shows
  // without disturbing the weapon layer). No-op when unchanged.
  setCape(capeId: CapeId | null): void {
    if (this.equippedCapeId === capeId) return;
    this.equippedCapeId = capeId;
    const capeDefinition = capeId === null ? undefined : CAPE_DEFINITIONS[capeId];
    if (capeDefinition !== undefined && this.scene.textures.exists(capeDefinition.textureKey)) {
      this.cape.setTexture(capeDefinition.textureKey, 0).setVisible(true);
    } else {
      this.cape.setVisible(false);
    }
    this.syncEquipment(0);
  }

  playAction(
    action: ExplorerActionMotion,
    time: number,
    choreography: WeaponChoreography = "sweep",
    movementScale = 1,
    presentationMs = 290,
    startupMs = 0,
    activeMs = 100,
  ): number {
    this.actionGeneration += 1;
    this.activeAction = action;
    this.actionStartTime = time;
    this.attackChoreography = choreography;
    this.actionMovementScale = movementScale;
    this.actionPresentationMs = action === "hit"
      ? FRAME_COUNTS.hit * FRAME_DURATION_MS.hit
      : presentationMs;
    this.actionStartupMs = action === "hit" ? 0 : startupMs;
    this.actionActiveMs = Math.max(1, activeMs);
    if (action === "hit") {
      this.motion = "hit";
      this.frameIndex = 0;
    }
    this.updateSpriteFrame();
    this.syncDepthAndShadow();
    this.syncEquipment(time);
    return this.actionGeneration;
  }

  showPose(facing: Facing, moving: boolean, running: boolean, time: number): void {
    if (this.activeAction === null) this.facing = facing;

    if (this.activeAction !== null) {
      const elapsed = time - this.actionStartTime;
      if (elapsed < this.actionPresentationMs) {
        if (this.activeAction === "hit") {
          this.motion = "hit";
          this.frameIndex = Math.min(
            FRAME_COUNTS.hit - 1,
            Math.floor(elapsed / FRAME_DURATION_MS.hit),
          );
          this.setRotation(0);
        } else {
          // The old Slice/Crush sheets are visibly axe-centric. Keep the
          // authored normal locomotion body and compose each weapon's attack
          // motion with its own hand layer instead.
          this.motion = !moving ? "idle" : running ? "run" : "walk";
          this.frameIndex = !moving
            ? 0
            : Math.floor(time / FRAME_DURATION_MS[this.motion]) % FRAME_COUNTS[this.motion];
          this.setRotation(this.bodyAttackLean(elapsed));
        }
        this.updateSpriteFrame();
        this.syncDepthAndShadow();
        this.syncEquipment(time);
        return;
      }

      this.activeAction = null;
      this.setRotation(0);
    }

    this.motion = !moving ? "idle" : running ? "run" : "walk";
    this.frameIndex =
      Math.floor(time / FRAME_DURATION_MS[this.motion]) %
      FRAME_COUNTS[this.motion];
    this.updateSpriteFrame();
    this.syncDepthAndShadow();
    this.syncEquipment(time);
  }

  private syncDepthAndShadow(): void {
    this.setDepth(this.y);
    this.shadow.setPosition(this.x, this.y + 1);
    this.shadow.setDepth(this.y - 1);
  }

  private syncEquipment(time: number): void {
    const side = this.facing === "east" || this.facing === "west";
    const directionX = this.facing === "west" ? -1 : 1;
    const isAttackAction = this.activeAction !== null && this.activeAction !== "hit";
    const attackElapsed = isAttackAction ? time - this.actionStartTime : -1;
    const weapon = this.equippedWeaponId === null
      ? undefined
      : getWeaponDefinition(this.equippedWeaponId);
    const weaponVisible = weapon?.heldTextureKey !== undefined &&
      this.scene.textures.exists(weapon.heldTextureKey) &&
      isAttackAction && attackElapsed >= this.actionStartupMs &&
      attackElapsed <= this.actionPresentationMs;
    this.heldWeapon.setVisible(weaponVisible);
    if (weaponVisible && attackElapsed > this.actionStartupMs + this.actionActiveMs) {
      const recoveryDuration = Math.max(1, this.actionPresentationMs - this.actionStartupMs - this.actionActiveMs);
      const recoveryProgress = Phaser.Math.Clamp(
        (attackElapsed - this.actionStartupMs - this.actionActiveMs) / recoveryDuration,
        0,
        1,
      );
      this.heldWeapon.setAlpha(1 - smoothstep(recoveryProgress) * 0.12);
    } else {
      this.heldWeapon.setAlpha(1);
    }

    const activeElapsed = Math.max(0, attackElapsed - this.actionStartupMs);
    const rawProgress = isAttackAction
      ? Phaser.Math.Clamp(activeElapsed / this.actionActiveMs, 0, 1)
      : 0;
    const progress = smoothstep(rawProgress);
    const recoveryDuration = Math.max(1, this.actionPresentationMs - this.actionStartupMs - this.actionActiveMs);
    const recoveryProgress = isAttackAction && rawProgress >= 1
      ? smoothstep((activeElapsed - this.actionActiveMs) / recoveryDuration)
      : 0;
    const baseAngle = this.facing === "north"
      ? 0
      : this.facing === "south"
        ? Math.PI
        : this.facing === "east"
          ? Math.PI / 2
          : -Math.PI / 2;
    const sweepDirection = this.facing === "north" || this.facing === "west" ? -1 : 1;
    const startAngle = this.attackChoreography === "overhead" || this.attackChoreography === "cleave"
      ? -1.45
      : this.attackChoreography === "thrust" || this.attackChoreography === "vibro-thrust"
        ? -0.16
        : this.attackChoreography === "saw-rush"
          ? -0.75
          : -1.18;
    const endAngle = this.attackChoreography === "overhead"
      ? 1.25
      : this.attackChoreography === "cleave"
        ? 1.5
        : this.attackChoreography === "thrust" || this.attackChoreography === "vibro-thrust"
          ? 0.14
          : this.attackChoreography === "quick-sweep"
            ? 1.05
            : this.attackChoreography === "saw-rush"
              ? 0.86
              : this.attackChoreography === "solar-sweep"
                ? 1.22
                : 1.1;
    const sourceAngleOffset = weapon?.heldAngleOffset ?? 0;
    let sweepAngle = lerp(startAngle, endAngle, progress);
    if (isAttackAction && rawProgress >= 1) {
      const recoveryStartAngle = this.attackChoreography === "void-crosscut" ? -0.95 : endAngle;
      const overshoot = this.attackChoreography === "overhead" || this.attackChoreography === "cleave" ? 0.3 : 0.16;
      sweepAngle = recoveryStartAngle + Math.sin(recoveryProgress * Math.PI) * overshoot - recoveryStartAngle * recoveryProgress;
    }
    if (this.attackChoreography === "void-crosscut" && rawProgress < 1) {
      sweepAngle = rawProgress <= 0.5
        ? lerp(-1.2, 0.7, smoothstep(rawProgress * 2))
        : lerp(0.7, -0.95, smoothstep((rawProgress - 0.5) * 2));
    }
    sweepAngle *= sweepDirection;
    if (this.attackChoreography === "saw-rush" && isAttackAction) {
      sweepAngle += Math.sin(activeElapsed * 0.16) * 0.075 * (1 - recoveryProgress) * sweepDirection;
    }
    if (this.attackChoreography === "vibro-thrust" && isAttackAction) {
      sweepAngle += Math.sin(activeElapsed * 0.24) * 0.055 * (1 - recoveryProgress) * sweepDirection;
    }

    this.cape.setPosition(this.x + (side ? -directionX * 3 : 0), this.y - 32);
    this.cape.setFlipX(this.facing === "west");
    this.cape.setDepth(this.y - 2);
    if (this.equippedCapeId !== null) {
      const definition = CAPE_DEFINITIONS[this.equippedCapeId];
      const cycle = definition.frameDurationsMs.reduce((sum, duration) => sum + duration, 0);
      let elapsed = time % cycle;
      let frame = 0;
      while (elapsed >= (definition.frameDurationsMs[frame] ?? 130) && frame < definition.frameDurationsMs.length - 1) {
        elapsed -= definition.frameDurationsMs[frame] ?? 130;
        frame += 1;
      }
      this.cape.setFrame(frame);
    }

    const handX = side ? directionX * 11 : this.facing === "north" ? -10 : 10;
    const handY = this.facing === "south" ? -27 : this.facing === "north" ? -35 : -31;
    const forwardReach = this.attackChoreography === "thrust" || this.attackChoreography === "vibro-thrust" || this.attackChoreography === "saw-rush"
      ? Math.sin(Math.min(1, progress * 2) * Math.PI / 2) * (this.attackChoreography === "vibro-thrust" ? 20 : 16) * (1 - recoveryProgress)
      : 0;
    const forwardX = this.facing === "west" ? -1 : this.facing === "east" ? 1 : 0;
    const forwardY = this.facing === "north" ? -1 : this.facing === "south" ? 1 : 0;
    const lateral = this.attackChoreography === "void-crosscut"
      ? (rawProgress < 0.5 ? rawProgress * 18 : (1 - rawProgress) * -18)
      : this.attackChoreography === "saw-rush"
        ? Math.sin(activeElapsed * 0.16) * 2.5 * (1 - recoveryProgress)
        : Math.sin(progress * Math.PI) * (this.attackChoreography === "cleave" ? 3 : 6);
    const lateralX = side ? 0 : lateral * (this.facing === "north" ? -1 : 1);
    const lateralY = side ? lateral * (this.facing === "west" ? -1 : 1) : 0;
    this.heldWeapon.setPosition(
      this.x + handX + forwardX * forwardReach + lateralX,
      this.y + handY + forwardY * forwardReach + lateralY + (isAttackAction && this.attackChoreography === "overhead" ? -progress * 7 * (1 - recoveryProgress) : 0),
    );
    this.heldWeapon.setOrigin(weapon?.heldGrip?.x ?? 0.5, weapon?.heldGrip?.y ?? 0.5);
    this.heldWeapon.setFlipX(false);
    this.heldWeapon.setRotation(baseAngle + sourceAngleOffset + (isAttackAction ? sweepAngle : 0));
    this.heldWeapon.setDepth(this.facing === "north" ? this.y - 1 : this.y + 2);

    if (weaponVisible && weapon?.frameDurationsMs !== undefined) {
      // The pack timings describe a repeating weapon idle loop. Speed that loop
      // up for the short strike without changing its authored relative pauses.
      const sheetElapsed = activeElapsed * 6;
      const sheetFrame = this.frameAtElapsed(weapon.frameDurationsMs, sheetElapsed);
      this.heldWeapon.setFrame(sheetFrame);
    }
  }

  private frameAtElapsed(durations: readonly number[], elapsedMs: number): number {
    let elapsed = Math.max(0, elapsedMs);
    for (let frame = 0; frame < durations.length; frame += 1) {
      const duration = durations[frame] ?? 110;
      if (elapsed < duration) return frame;
      elapsed -= duration;
    }
    return Math.max(0, durations.length - 1);
  }

  private bodyAttackLean(elapsed: number): number {
    const startup = Math.max(1, this.actionStartupMs);
    const recoveryDuration = Math.max(1, this.actionPresentationMs - this.actionStartupMs - this.actionActiveMs);
    const quick = this.attackChoreography === "quick-sweep" || this.attackChoreography === "saw-rush";
    const heavy = this.attackChoreography === "overhead" || this.attackChoreography === "cleave";
    const prepLean = quick ? 0.035 : heavy ? 0.1 : 0.06;
    const strikeLean = quick ? 0.075 : heavy ? 0.17 : 0.12;
    const directionSign = this.facing === "north" || this.facing === "west" ? -1 : 1;
    const activeElapsed = elapsed - this.actionStartupMs;
    if (elapsed < this.actionStartupMs) {
      return -directionSign * prepLean * Math.sin((Math.max(0, elapsed) / startup) * Math.PI / 2);
    }
    if (activeElapsed <= this.actionActiveMs) {
      const progress = smoothstep(activeElapsed / this.actionActiveMs);
      const tailored = strikeLean * Math.sin(progress * Math.PI / 2);
      return directionSign * lerp(-prepLean, tailored, progress);
    }
    const recovery = smoothstep((activeElapsed - this.actionActiveMs) / recoveryDuration);
    return directionSign * strikeLean * (1 - recovery);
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
