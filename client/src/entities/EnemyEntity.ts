import Phaser from "phaser";

import { computeKnockbackVelocity } from "../systems/CombatMath";
import type { ItemId } from "../systems/ItemDefinitions";
import type { EnemySpawnPoint } from "../world/MossvaleWorld";

export interface EnemyArchetype {
  readonly label: string;
  readonly tier: "common" | "strong" | "elite" | "boss";
  readonly maxHp: number;
  readonly speed: number;
  readonly damage: number;
  readonly aggroRadius: number;
  readonly leashRadius: number;
  readonly attackRadius: number;
  readonly attackCooldownMs: number;
  readonly windupMs: number;
  readonly ranged?: boolean;
  readonly scale: number;
  readonly idleAnim: string;
  readonly runAnim: string;
  readonly deathAnim: string;
  readonly idleTexture: string;
  readonly loot: readonly { readonly itemId: ItemId; readonly quantity: number }[];
}

export const ENEMY_ARCHETYPES: Record<EnemySpawnPoint["kind"], EnemyArchetype> = {
  scout: {
    label: "Hollow Scout",
    tier: "common",
    maxHp: 115,
    speed: 74,
    damage: 12,
    aggroRadius: 195,
    leashRadius: 340,
    attackRadius: 40,
    attackCooldownMs: 1150,
    windupMs: 360,
    scale: 1.75,
    idleAnim: "skeleton-base-idle",
    runAnim: "skeleton-base-run",
    deathAnim: "skeleton-base-death",
    idleTexture: "skeleton-base-idle",
    loot: [{ itemId: "bone_shard", quantity: 1 }],
  },
  stalker: {
    label: "Hollow Stalker",
    tier: "strong",
    maxHp: 155,
    speed: 100,
    damage: 16,
    aggroRadius: 230,
    leashRadius: 360,
    attackRadius: 44,
    attackCooldownMs: 960,
    windupMs: 320,
    scale: 1.75,
    idleAnim: "skeleton-rogue-idle",
    runAnim: "skeleton-rogue-run",
    deathAnim: "skeleton-rogue-death",
    idleTexture: "skeleton-rogue-idle",
    loot: [
      { itemId: "bone_shard", quantity: 2 },
      { itemId: "creekstone", quantity: 1 },
    ],
  },
  warden: {
    label: "Ruin Warden",
    tier: "elite",
    maxHp: 320,
    speed: 66,
    damage: 22,
    aggroRadius: 220,
    leashRadius: 320,
    attackRadius: 52,
    attackCooldownMs: 1350,
    windupMs: 460,
    scale: 2.0,
    idleAnim: "skeleton-warrior-idle",
    runAnim: "skeleton-warrior-run",
    deathAnim: "skeleton-warrior-death",
    idleTexture: "skeleton-warrior-idle",
    loot: [
      { itemId: "warden_seal", quantity: 1 },
      { itemId: "bone_shard", quantity: 3 },
      { itemId: "creekstone", quantity: 2 },
    ],
  },
  mage: {
    label: "Hollow Arcanist",
    tier: "strong",
    maxHp: 200,
    speed: 70,
    damage: 18,
    aggroRadius: 255,
    leashRadius: 360,
    attackRadius: 205,
    attackCooldownMs: 1450,
    windupMs: 460,
    ranged: true,
    scale: 1.8,
    idleAnim: "skeleton-mage-idle",
    runAnim: "skeleton-mage-run",
    deathAnim: "skeleton-mage-death",
    idleTexture: "skeleton-mage-idle",
    loot: [
      { itemId: "bone_shard", quantity: 2 },
      { itemId: "glowmoss", quantity: 2 },
    ],
  },
  orc_raider: {
    label: "Hollow Brute",
    tier: "strong",
    maxHp: 260,
    speed: 78,
    damage: 19,
    aggroRadius: 230,
    leashRadius: 360,
    attackRadius: 48,
    attackCooldownMs: 1180,
    windupMs: 460,
    scale: 1.85,
    idleAnim: "orc-base-idle",
    runAnim: "orc-base-run",
    deathAnim: "orc-base-death",
    idleTexture: "orc-base-idle",
    loot: [
      { itemId: "raw_meat", quantity: 1 },
      { itemId: "bone_shard", quantity: 2 },
    ],
  },
  orc_rogue: {
    label: "Briar Stalker",
    tier: "strong",
    maxHp: 210,
    speed: 106,
    damage: 18,
    aggroRadius: 250,
    leashRadius: 370,
    attackRadius: 42,
    attackCooldownMs: 920,
    windupMs: 320,
    scale: 1.75,
    idleAnim: "orc-rogue-idle",
    runAnim: "orc-rogue-run",
    deathAnim: "orc-rogue-death",
    idleTexture: "orc-rogue-idle",
    loot: [
      { itemId: "raw_meat", quantity: 1 },
      { itemId: "meadow_herb", quantity: 1 },
      { itemId: "creekstone", quantity: 1 },
    ],
  },
  orc_warrior: {
    label: "Tusked Ravager",
    tier: "elite",
    maxHp: 480,
    speed: 74,
    damage: 24,
    aggroRadius: 250,
    leashRadius: 370,
    attackRadius: 56,
    attackCooldownMs: 1220,
    windupMs: 480,
    scale: 2.05,
    idleAnim: "orc-warrior-idle",
    runAnim: "orc-warrior-run",
    deathAnim: "orc-warrior-death",
    idleTexture: "orc-warrior-idle",
    loot: [
      { itemId: "raw_meat", quantity: 2 },
      { itemId: "creek_crystal", quantity: 2 },
    ],
  },
  hollow_overlord: {
    label: "Gromthar, Chief of the Hollow",
    tier: "boss",
    maxHp: 3400,
    speed: 78,
    damage: 26,
    aggroRadius: 270,
    leashRadius: 390,
    attackRadius: 195,
    attackCooldownMs: 1300,
    windupMs: 620,
    scale: 2.35,
    idleAnim: "orc-shaman-idle",
    runAnim: "orc-shaman-run",
    deathAnim: "orc-shaman-death",
    idleTexture: "orc-shaman-idle",
    loot: [
      { itemId: "creek_crystal", quantity: 4 },
      { itemId: "raw_meat", quantity: 3 },
      { itemId: "warden_seal", quantity: 1 },
    ],
  },
};

const RESPAWN_DELAY_MS = 45_000;

export class EnemyEntity extends Phaser.Physics.Arcade.Sprite {
  readonly archetype: EnemyArchetype;
  readonly spawn: EnemySpawnPoint;
  private readonly shadow: Phaser.GameObjects.Image;
  private readonly hpBarBg: Phaser.GameObjects.Rectangle;
  private readonly hpBarFill: Phaser.GameObjects.Rectangle;
  private readonly nameLabel: Phaser.GameObjects.Text;
  private hp: number;
  private alive = true;
  private engaged = false;
  private bossEnraged = false;
  private attackPatternIndex = 0;
  private knockbackUntil = 0;
  private hitFlashUntil = 0;
  private nextAttackAt = 0;
  private windupUntil = 0;
  private patrolTarget: { x: number; y: number } | null = null;
  private nextPatrolAt = 0;
  private currentAnim = "";

  constructor(scene: Phaser.Scene, spawn: EnemySpawnPoint) {
    const archetype = ENEMY_ARCHETYPES[spawn.kind];
    super(scene, spawn.x, spawn.y, archetype.idleTexture, 0);
    this.spawn = spawn;
    this.archetype = archetype;
    this.hp = archetype.maxHp;

    scene.add.existing(this);
    scene.physics.add.existing(this);

    this.setOrigin(0.5, 0.82);
    this.setScale(archetype.scale);
    this.setCollideWorldBounds(true);
    this.playAnim(archetype.idleAnim);

    const body = this.body;
    if (!(body instanceof Phaser.Physics.Arcade.Body)) {
      throw new Error("EnemyEntity requires an Arcade Physics body.");
    }
    body.setSize(16, 12, true);

    this.shadow = scene.add
      .image(spawn.x, spawn.y + 1, "explorer-shadow")
      .setOrigin(0.5)
      .setScale(archetype.scale)
      .setDepth(spawn.y - 1);

    this.hpBarBg = scene.add
      .rectangle(spawn.x, spawn.y - 42, archetype.tier === "boss" ? 64 : 34, 5, 0x172720, 0.88)
      .setVisible(false);
    this.hpBarFill = scene.add
      .rectangle(
        spawn.x - (archetype.tier === "boss" ? 31 : 16),
        spawn.y - 42,
        archetype.tier === "boss" ? 62 : 32,
        3,
        archetype.tier === "boss" ? 0xf2b57e : 0xd96b52,
        1,
      )
      .setOrigin(0, 0.5)
      .setVisible(false);

    this.nameLabel = scene.add
      .text(spawn.x, spawn.y - 48, archetype.label, {
        color:
          archetype.tier === "boss"
            ? "#ffd97d"
            : archetype.tier === "elite"
              ? "#f2c37c"
              : "#e6d7b6",
        fontFamily: "Georgia, serif",
        fontSize: archetype.tier === "boss" ? "10px" : "8px",
        fontStyle: "bold",
        stroke: "#172720",
        strokeThickness: 3,
      })
      .setOrigin(0.5, 1)
      .setVisible(archetype.tier === "elite" || archetype.tier === "boss");
  }

  get isAlive(): boolean {
    return this.alive;
  }

  get isEngaged(): boolean {
    return this.alive && this.engaged;
  }

  get currentHp(): number {
    return this.hp;
  }

  get maxHp(): number {
    return this.archetype.maxHp;
  }

  get hitRadius(): number {
    return this.archetype.tier === "boss" ? 26 : this.archetype.tier === "elite" ? 20 : 16;
  }

  updateBehavior(
    time: number,
    player: { readonly x: number; readonly y: number },
    playerAlive: boolean,
    onAttackPlayer: (damage: number, from: { x: number; y: number }) => void,
  ): void {
    if (!this.alive) {
      return;
    }

    if (time >= this.hitFlashUntil && this.windupUntil === 0) {
      this.clearTint();
    }

    if (time < this.knockbackUntil) {
      this.syncVisuals();
      return;
    }

    const distToPlayer = Phaser.Math.Distance.Between(
      this.x,
      this.y,
      player.x,
      player.y,
    );
    const distToHome = Phaser.Math.Distance.Between(
      this.x,
      this.y,
      this.spawn.x,
      this.spawn.y,
    );

    if (
      playerAlive &&
      distToPlayer <= this.archetype.aggroRadius &&
      distToHome <= this.archetype.leashRadius
    ) {
      this.engaged = true;
      if (this.windupUntil > 0) {
        this.setVelocity(0, 0);
        this.playAnim(this.archetype.idleAnim);
        if (time >= this.windupUntil) {
          this.windupUntil = 0;
          this.clearTint();
          const cdScale = this.bossEnraged ? 0.78 : 1;
          this.nextAttackAt = time + this.archetype.attackCooldownMs * cdScale;
          this.executeTelegraphedAttack(distToPlayer, player, onAttackPlayer);
        }
        this.syncVisuals();
        return;
      }

      if (this.archetype.ranged && distToPlayer < 68) {
        // Ranged mages kite backward when the player closes in
        const away = Phaser.Math.Angle.Between(player.x, player.y, this.x, this.y);
        this.setVelocity(
          Math.cos(away) * this.archetype.speed * 0.95,
          Math.sin(away) * this.archetype.speed * 0.95,
        );
        this.setFlipX(player.x < this.x);
        this.playAnim(this.archetype.runAnim);
      } else if (distToPlayer <= this.archetype.attackRadius) {
        this.setVelocity(0, 0);
        this.playAnim(this.archetype.idleAnim);
        if (time >= this.nextAttackAt) {
          this.startAttackTelegraph(time, player);
        }
      } else {
        const angle = Phaser.Math.Angle.Between(
          this.x,
          this.y,
          player.x,
          player.y,
        );
        const flankOffset =
          this.spawn.kind === "orc_rogue" ? Math.sin(time * 0.004) * 0.45 : 0;
        const speedMult =
          (this.spawn.kind === "stalker" && distToPlayer < 110 ? 1.38 : 1) *
          (this.bossEnraged ? 1.24 : 1);
        this.setVelocity(
          Math.cos(angle + flankOffset) * this.archetype.speed * speedMult,
          Math.sin(angle + flankOffset) * this.archetype.speed * speedMult,
        );
        this.setFlipX(player.x < this.x);
        this.playAnim(this.archetype.runAnim);
      }
    } else {
      this.engaged = false;
      this.windupUntil = 0;
      if (distToHome > 24 && (this.patrolTarget === null || distToHome > 110)) {
        this.patrolTarget = { x: this.spawn.x, y: this.spawn.y };
      } else if (this.patrolTarget === null && time >= this.nextPatrolAt) {
        const angle = (Math.sin(time * 0.001 + this.spawn.x) + 1) * Math.PI;
        this.patrolTarget = {
          x: this.spawn.x + Math.cos(angle) * 42,
          y: this.spawn.y + Math.sin(angle) * 36,
        };
        this.nextPatrolAt = time + 2600;
      }

      if (this.patrolTarget !== null) {
        const dist = Phaser.Math.Distance.Between(
          this.x,
          this.y,
          this.patrolTarget.x,
          this.patrolTarget.y,
        );
        if (dist < 8) {
          this.patrolTarget = null;
          this.setVelocity(0, 0);
          this.playAnim(this.archetype.idleAnim);
        } else {
          const angle = Phaser.Math.Angle.Between(
            this.x,
            this.y,
            this.patrolTarget.x,
            this.patrolTarget.y,
          );
          const patrolSpeed = this.archetype.speed * 0.45;
          this.setVelocity(
            Math.cos(angle) * patrolSpeed,
            Math.sin(angle) * patrolSpeed,
          );
          this.setFlipX(this.patrolTarget.x < this.x);
          this.playAnim(this.archetype.runAnim);
        }
      } else {
        this.setVelocity(0, 0);
        this.playAnim(this.archetype.idleAnim);
      }
    }

    this.syncVisuals();
  }

  receiveHit(
    damage: number,
    attacker: { readonly x: number; readonly y: number },
    knockback: number,
    time: number,
    onDefeated: (enemy: EnemyEntity) => void,
  ): void {
    if (!this.alive) {
      return;
    }

    this.hp = Math.max(0, this.hp - damage);
    this.engaged = true;
    this.windupUntil = 0;
    this.hitFlashUntil = time + 120;
    this.setTintFill(0xfff1d6);

    const kb = computeKnockbackVelocity(attacker, this, knockback);
    this.setVelocity(kb.x, kb.y);
    this.knockbackUntil = time + 160;

    const barW = this.archetype.tier === "boss" ? 62 : 32;
    this.hpBarBg.setVisible(true);
    this.hpBarFill.setVisible(true);
    this.hpBarFill.width = Math.max(0, (barW * this.hp) / this.archetype.maxHp);
    this.nameLabel.setVisible(true);

    if (
      this.archetype.tier === "boss" &&
      !this.bossEnraged &&
      this.hp > 0 &&
      this.hp <= this.archetype.maxHp * 0.5
    ) {
      this.bossEnraged = true;
      this.setTint(0xff9e7d);
      const enrageText = this.scene.add
        .text(this.x, this.y - 62, "ENRAGED!", {
          color: "#ff8c69",
          fontFamily: "Georgia, serif",
          fontSize: "11px",
          fontStyle: "bold",
          stroke: "#172720",
          strokeThickness: 3,
        })
        .setOrigin(0.5)
        .setDepth(this.y + 60);
      this.scene.tweens.add({
        targets: enrageText,
        y: this.y - 84,
        alpha: 0,
        duration: 950,
        onComplete: () => enrageText.destroy(),
      });
    }

    if (this.hp <= 0) {
      this.die(onDefeated);
    }
  }

  private die(onDefeated: (enemy: EnemyEntity) => void): void {
    this.alive = false;
    this.engaged = false;
    this.setVelocity(0, 0);
    if (this.body instanceof Phaser.Physics.Arcade.Body) {
      this.body.enable = false;
    }
    this.hpBarBg.setVisible(false);
    this.hpBarFill.setVisible(false);
    this.nameLabel.setVisible(false);
    this.shadow.setVisible(false);
    this.clearTint();
    this.playAnim(this.archetype.deathAnim);

    onDefeated(this);

    this.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
      this.setVisible(false);
      const respawnMs =
        this.archetype.tier === "boss" ? 120_000 : RESPAWN_DELAY_MS;
      this.scene.time.delayedCall(respawnMs, () => {
        this.respawn();
      });
    });
  }

  private respawn(): void {
    if (!this.scene || !this.scene.sys.isActive()) {
      return;
    }

    this.hp = this.archetype.maxHp;
    this.alive = true;
    this.bossEnraged = false;
    this.attackPatternIndex = 0;
    this.windupUntil = 0;
    this.knockbackUntil = 0;
    this.setPosition(this.spawn.x, this.spawn.y);
    this.setVisible(true);
    this.shadow.setVisible(true);
    this.nameLabel.setVisible(
      this.archetype.tier === "elite" || this.archetype.tier === "boss",
    );
    if (this.body instanceof Phaser.Physics.Arcade.Body) {
      this.body.enable = true;
      this.body.reset(this.spawn.x, this.spawn.y);
    }
    this.playAnim(this.archetype.idleAnim);
    this.syncVisuals();
  }

  private playAnim(key: string): void {
    if (this.currentAnim === key) {
      return;
    }
    this.currentAnim = key;
    if (this.scene.anims.exists(key)) {
      this.play(key);
      if (this.body instanceof Phaser.Physics.Arcade.Body) {
        this.body.setSize(16, 12, true);
      }
    }
  }

  private startAttackTelegraph(
    time: number,
    player: { readonly x: number; readonly y: number },
  ): void {
    const windup = this.bossEnraged
      ? Math.round(this.archetype.windupMs * 0.8)
      : this.archetype.windupMs;
    this.windupUntil = time + windup;
    const patternCount = this.archetype.tier === "boss" ? 3 : 2;
    this.attackPatternIndex = (this.attackPatternIndex + 1) % patternCount;
    this.setFlipX(player.x < this.x);
    this.setTint(this.archetype.ranged ? 0x8ae3dc : 0xf2b57e);

    const ringColor = this.archetype.ranged
      ? 0x8ae3dc
      : this.archetype.tier === "boss" && this.attackPatternIndex === 0
        ? 0xd66b52
        : this.archetype.tier === "boss" && this.attackPatternIndex === 1
          ? 0xc882f5
          : 0xf2b57e;
    const ringRadius = this.archetype.ranged
      ? 24
      : this.archetype.tier === "boss"
        ? this.attackPatternIndex === 0
          ? 94
          : 44
        : this.archetype.tier === "elite"
          ? 70
          : this.spawn.kind === "orc_raider"
            ? 56
            : 34;
    const ring = this.scene.add
      .circle(this.x, this.y - 6, ringRadius)
      .setStrokeStyle(2, ringColor, 0.85)
      .setDepth(this.y - 1);
    this.scene.tweens.add({
      targets: ring,
      scale: 1.12,
      alpha: 0,
      duration: windup,
      onComplete: () => ring.destroy(),
    });
  }

  private executeTelegraphedAttack(
    distToPlayer: number,
    player: { readonly x: number; readonly y: number },
    onAttackPlayer: (damage: number, from: { x: number; y: number }) => void,
  ): void {
    if (this.archetype.ranged) {
      this.fireProjectile(player, 215, 0x8ae3dc, this.archetype.damage, onAttackPlayer);
      return;
    }

    if (this.archetype.tier === "boss") {
      if (this.attackPatternIndex === 0) {
        // Pattern 0: Seismic Cairn Slam + visible shockwave ring
        const slamWave = this.scene.add
          .circle(this.x, this.y - 6, 18)
          .setStrokeStyle(3, 0xd66b52, 0.85)
          .setDepth(this.y - 1);
        this.scene.tweens.add({
          targets: slamWave,
          radius: 96,
          alpha: 0,
          duration: 240,
          onComplete: () => slamWave.destroy(),
        });
        if (distToPlayer <= 94) {
          onAttackPlayer(this.archetype.damage + 4, { x: this.x, y: this.y });
        }
        if (this.bossEnraged) {
          this.scene.time.delayedCall(300, () => {
            if (!this.alive || !this.scene.sys.isActive()) return;
            const outerWave = this.scene.add
              .circle(this.x, this.y - 6, 56)
              .setStrokeStyle(3, 0xf2b57e, 0.85)
              .setDepth(this.y - 1);
            this.scene.tweens.add({
              targets: outerWave,
              radius: 118,
              alpha: 0,
              duration: 240,
              onComplete: () => outerWave.destroy(),
            });
            const d2 = Phaser.Math.Distance.Between(this.x, this.y, player.x, player.y);
            if (d2 >= 56 && d2 <= 118) {
              onAttackPlayer(this.archetype.damage, { x: this.x, y: this.y });
            }
          });
        }
      } else if (this.attackPatternIndex === 1) {
        // Pattern 1: Hollow Bolt Fan (3 bolts in Phase 1, 5 bolts when Enraged)
        const baseAngle = Phaser.Math.Angle.Between(this.x, this.y, player.x, player.y);
        const offsets = this.bossEnraged
          ? [-0.46, -0.23, 0, 0.23, 0.46]
          : [-0.28, 0, 0.28];
        for (const offset of offsets) {
          this.fireProjectileAngle(
            baseAngle + offset,
            230,
            0xc882f5,
            16,
            player,
            onAttackPlayer,
          );
        }
      } else {
        // Pattern 2: Chief's Vanguard Charge with brief recovery window
        const angle = Phaser.Math.Angle.Between(this.x, this.y, player.x, player.y);
        this.setVelocity(Math.cos(angle) * 255, Math.sin(angle) * 255);
        this.knockbackUntil = this.scene.time.now + 240;
        this.nextAttackAt = this.scene.time.now + 1500;
        if (distToPlayer <= 84) {
          onAttackPlayer(this.archetype.damage, { x: this.x, y: this.y });
        }
      }
      return;
    }

    if (this.spawn.kind === "orc_warrior" && this.attackPatternIndex === 1) {
      // Elite Tusked Ravager Charge Dash
      const angle = Phaser.Math.Angle.Between(this.x, this.y, player.x, player.y);
      this.setVelocity(Math.cos(angle) * 240, Math.sin(angle) * 240);
      this.knockbackUntil = this.scene.time.now + 200;
      if (distToPlayer <= 76) {
        onAttackPlayer(this.archetype.damage, { x: this.x, y: this.y });
      }
      return;
    }

    const strikeReach =
      this.archetype.tier === "elite"
        ? 74
        : this.spawn.kind === "orc_raider"
          ? 60
          : this.archetype.attackRadius + 14;
    if (distToPlayer <= strikeReach) {
      onAttackPlayer(this.archetype.damage, { x: this.x, y: this.y });
    }
  }

  private fireProjectile(
    player: { readonly x: number; readonly y: number },
    speed: number,
    color: number,
    damage: number,
    onAttackPlayer: (damage: number, from: { x: number; y: number }) => void,
  ): void {
    const angle = Phaser.Math.Angle.Between(this.x, this.y, player.x, player.y);
    this.fireProjectileAngle(angle, speed, color, damage, player, onAttackPlayer);
  }

  private fireProjectileAngle(
    angle: number,
    speed: number,
    color: number,
    damage: number,
    player: { readonly x: number; readonly y: number },
    onAttackPlayer: (damage: number, from: { x: number; y: number }) => void,
  ): void {
    const bolt = this.scene.add
      .circle(this.x, this.y - 12, 5, color, 0.95)
      .setStrokeStyle(1.5, 0xffffff, 0.85)
      .setDepth(this.y + 20);
    const travelDist = 260;
    const duration = Math.round((travelDist / speed) * 1000);
    let hit = false;

    this.scene.tweens.add({
      targets: bolt,
      x: this.x + Math.cos(angle) * travelDist,
      y: this.y - 12 + Math.sin(angle) * travelDist,
      duration,
      onUpdate: () => {
        if (hit || !this.scene.sys.isActive()) return;
        const d = Phaser.Math.Distance.Between(bolt.x, bolt.y, player.x, player.y - 12);
        if (d <= 18) {
          hit = true;
          onAttackPlayer(damage, { x: bolt.x, y: bolt.y });
          bolt.destroy();
        }
      },
      onComplete: () => {
        if (bolt.scene) bolt.destroy();
      },
    });
  }

  private syncVisuals(): void {
    this.setDepth(this.y);
    this.shadow.setPosition(this.x, this.y + 1);
    this.shadow.setDepth(this.y - 1);
    const barY = this.y - (this.spawn.kind === "warden" ? 50 : 42);
    this.hpBarBg.setPosition(this.x, barY).setDepth(this.y + 4);
    this.hpBarFill.setPosition(this.x - 16, barY).setDepth(this.y + 5);
    this.nameLabel.setPosition(this.x, barY - 5).setDepth(this.y + 5);
  }
}
