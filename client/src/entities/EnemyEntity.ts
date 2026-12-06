import Phaser from "phaser";

import { computeKnockbackVelocity } from "../systems/CombatMath";
import { getNecromancerPatternCount, getNecromancerPhase, getNecromancerPhaseTitle, type NecromancerPhase } from "../systems/BossProgression";
import { PixelParticleSystem } from "../systems/PixelParticleSystem";
import {
  ECHO_WARDEN_PULSE_BASE_RADIUS,
  ECHO_WARDEN_PULSE_TEXTURE_KEY,
  ensureEchoWardenPulseTexture,
} from "../world/pixelArt";
import { ENEMY_ARCHETYPES, type EnemyArchetype } from "./EnemyArchetypes";
import type { EnemySpawnPoint } from "../world/MossvaleWorld";

const RESPAWN_DELAY_MS = 45_000;

function drawLayeredEnergyLane(
  graphics: Phaser.GameObjects.Graphics,
  start: { readonly x: number; readonly y: number },
  end: { readonly x: number; readonly y: number },
  palette: { readonly outer: number; readonly middle: number; readonly core: number },
): void {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const length = Math.hypot(dx, dy) || 1;
  const nx = -dy / length;
  const ny = dx / length;
  graphics.lineStyle(26, palette.outer, 0.16).lineBetween(start.x, start.y, end.x, end.y);
  graphics.lineStyle(12, palette.middle, 0.6).lineBetween(start.x, start.y, end.x, end.y);
  graphics.lineStyle(4, palette.core, 0.96).lineBetween(start.x, start.y, end.x, end.y);
  // Short offset glints make the magic read as charged energy while keeping
  // the existing attack lane and collision width untouched.
  for (const t of [0.18, 0.42, 0.67, 0.88]) {
    const x = start.x + dx * t;
    const y = start.y + dy * t;
    graphics.lineStyle(2, palette.core, 0.72).lineBetween(x - nx * 4, y - ny * 4, x + nx * 4, y + ny * 4);
  }
}

export class EnemyEntity extends Phaser.Physics.Arcade.Sprite {
  readonly archetype: EnemyArchetype;
  readonly spawn: EnemySpawnPoint;
  private readonly displayName: string;
  private readonly shadow: Phaser.GameObjects.Image;
  private readonly hpBarBg: Phaser.GameObjects.Rectangle;
  private readonly hpBarFill: Phaser.GameObjects.Rectangle;
  private readonly nameLabel: Phaser.GameObjects.Text;
  private hp: number;
  private alive = true;
  private engaged = false;
  private bossEnraged = false;
  private bossPhase: NecromancerPhase = 1;
  private rematch = false;
  private attackPatternIndex = 0;
  private knockbackUntil = 0;
  private hitFlashUntil = 0;
  private nextAttackAt = 0;
  private windupUntil = 0;
  private patrolTarget: { x: number; y: number } | null = null;
  private nextPatrolAt = 0;
  private currentAnim = "";
  private attackAimAngle = 0;
  private attackTarget = { x: 0, y: 0 };
  private sleeping: boolean;
  private wakingUntil = 0;
  private readonly bossTelegraphs: Phaser.GameObjects.GameObject[] = [];
  private readonly activeProjectiles = new Set<Phaser.GameObjects.Image>();
  private readonly activeAttackEffects = new Set<Phaser.GameObjects.GameObject>();
  private readonly activeAttackTimers = new Set<Phaser.Time.TimerEvent>();
  private readonly allowRespawn: boolean;
  private readonly remote: boolean;

  constructor(
    scene: Phaser.Scene,
    spawn: EnemySpawnPoint,
    allowRespawn = true,
    private readonly onAudioCue?: (
      cue: "windup" | "projectile" | "heavy" | "summon" | "phase" | "hurt" | "death",
      bossStyle?: "hollow_chief" | "echo_warden" | "necromancer",
    ) => void,
    displayName?: string,
    displayScale = 1,
    shadowScale = displayScale,
    remote = false,
  ) {
    const archetype = ENEMY_ARCHETYPES[spawn.kind];
    super(scene, spawn.x, spawn.y, archetype.idleTexture, 0);
    this.spawn = spawn;
    this.archetype = archetype;
    this.displayName = displayName ?? archetype.label;
    this.remote = remote;
    this.allowRespawn = allowRespawn && !remote;
    this.hp = archetype.maxHp;
    this.sleeping = !remote && archetype.sleepAnim !== undefined;

    scene.add.existing(this);
    scene.physics.add.existing(this);

    this.setOrigin(0.5, 0.82);
    this.setScale(archetype.scale * displayScale);
    if (archetype.bossStyle === "echo_warden") this.setTint(0x86c9be);
    if (archetype.bossStyle === "necromancer") this.setTint(0xf4ccd8);
    this.setCollideWorldBounds(true);
    this.playAnim(archetype.sleepAnim ?? archetype.idleAnim);

    const body = this.body;
    if (!(body instanceof Phaser.Physics.Arcade.Body)) {
      throw new Error("EnemyEntity requires an Arcade Physics body.");
    }
    body.setSize(archetype.movementStyle === "flying" ? 18 : 16, archetype.movementStyle === "flying" ? 14 : 12, true);

    this.shadow = scene.add
      .image(spawn.x, spawn.y + 1, "explorer-shadow")
      .setOrigin(0.5)
      .setScale(archetype.scale * shadowScale)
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
      .text(spawn.x, spawn.y - 48, this.displayName, {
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

  get currentBossPhase(): NecromancerPhase {
    return this.bossPhase;
  }

  get isRematch(): boolean {
    return this.rematch;
  }

  makeDormant(): void {
    if (this.archetype.tier !== "boss") return;
    this.alive = false;
    this.engaged = false;
    this.setVelocity(0, 0);
    this.setVisible(false);
    this.shadow.setVisible(false);
    this.hpBarBg.setVisible(false);
    this.hpBarFill.setVisible(false);
    this.nameLabel.setVisible(false);
    if (this.body instanceof Phaser.Physics.Arcade.Body) this.body.enable = false;
  }

  startRematch(): boolean {
    if (this.archetype.tier !== "boss" || this.alive) return false;
    this.rematch = true;
    this.hp = this.archetype.maxHp;
    this.alive = true;
    this.engaged = false;
    this.bossEnraged = false;
    this.bossPhase = 1;
    this.attackPatternIndex = 0;
    this.knockbackUntil = 0;
    this.hitFlashUntil = 0;
    this.nextAttackAt = this.scene.time.now + 500;
    this.windupUntil = 0;
    this.patrolTarget = null;
    this.setPosition(this.spawn.x, this.spawn.y);
    this.restoreArchetypeTint();
    this.setVisible(true);
    this.shadow.setVisible(true);
    this.nameLabel.setVisible(true);
    if (this.body instanceof Phaser.Physics.Arcade.Body) {
      this.body.enable = true;
      this.body.reset(this.spawn.x, this.spawn.y);
    }
    this.playAnim(this.archetype.idleAnim);
    this.syncVisuals();
    return true;
  }

  get hitRadius(): number {
    return this.archetype.tier === "boss" ? 26 : this.archetype.tier === "elite" ? 20 : 16;
  }

  pullToward(target: { readonly x: number; readonly y: number }, time: number): void {
    if (!this.alive || this.archetype.tier === "boss") return;
    const angle = Phaser.Math.Angle.Between(this.x, this.y, target.x, target.y);
    this.setVelocity(Math.cos(angle) * 235, Math.sin(angle) * 235);
    this.knockbackUntil = Math.max(this.knockbackUntil, time + 175);
  }

  /** True when this enemy is server-authoritative (driven by snapshots). */
  get isRemote(): boolean {
    return this.remote;
  }

  updateBehavior(
    time: number,
    player: { readonly x: number; readonly y: number },
    playerAlive: boolean,
    onAttackPlayer: (damage: number, from: { x: number; y: number }) => void,
  ): void {
    if (this.remote) {
      // Server owns AI/position/HP; the scene drives visuals via applyRemoteState.
      this.syncVisuals();
      return;
    }
    if (!this.alive) {
      return;
    }

    if (time >= this.hitFlashUntil && this.windupUntil === 0) {
      this.restoreArchetypeTint();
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

    if (this.sleeping) {
      if (playerAlive && distToPlayer <= this.archetype.aggroRadius) {
        this.sleeping = false;
        this.wakingUntil = time + 920;
        this.playAnim(this.archetype.wakeAnim ?? this.archetype.idleAnim);
        this.setVelocity(0, 0);
      } else {
        this.setVelocity(0, 0);
        this.playAnim(this.archetype.sleepAnim ?? this.archetype.idleAnim);
      }
      this.syncVisuals();
      return;
    }
    if (time < this.wakingUntil) {
      this.setVelocity(0, 0);
      this.syncVisuals();
      return;
    }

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
          this.restoreArchetypeTint();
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
    if (this.archetype.hurtAnim !== undefined) this.playAnim(this.archetype.hurtAnim);
    if (this.archetype.tier === "boss") this.onAudioCue?.("hurt", this.archetype.bossStyle);

    const kb = computeKnockbackVelocity(attacker, this, knockback);
    this.setVelocity(kb.x, kb.y);
    this.knockbackUntil = time + (this.archetype.hurtAnim === undefined ? 160 : 300);

    const barW = this.archetype.tier === "boss" ? 62 : 32;
    this.hpBarBg.setVisible(true);
    this.hpBarFill.setVisible(true);
    this.hpBarFill.width = Math.max(0, (barW * this.hp) / this.archetype.maxHp);
    this.nameLabel.setVisible(true);

    if (this.archetype.bossStyle === "necromancer" && this.hp > 0) {
      const phase = getNecromancerPhase(this.hp, this.archetype.maxHp);
      if (phase > this.bossPhase) {
        this.bossPhase = phase;
        this.bossEnraged = phase >= 2;
        this.onAudioCue?.("phase", this.archetype.bossStyle);
        this.onNecromancerPhaseChanged(phase);
      }
    }

    if (
      this.archetype.tier === "boss" &&
      this.archetype.bossStyle !== "necromancer" &&
      !this.bossEnraged &&
      this.hp > 0 &&
      this.hp <= this.archetype.maxHp * 0.4
    ) {
      this.bossEnraged = true;
      this.onAudioCue?.("phase", this.archetype.bossStyle);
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
      if (this.archetype.tier === "boss") this.onAudioCue?.("death", this.archetype.bossStyle);
      this.die(onDefeated);
    }
  }

  private onNecromancerPhaseChanged(phase: NecromancerPhase): void {
    this.setTint(phase === 2 ? 0xf392aa : 0xff637f);
    const announcement = this.scene.add.text(this.x, this.y - 76, getNecromancerPhaseTitle(phase), {
      color: phase === 2 ? "#ffb2c6" : "#ffe1a6",
      fontFamily: "Georgia, serif", fontSize: "13px", fontStyle: "bold",
      stroke: "#28101d", strokeThickness: 5,
    }).setOrigin(0.5).setDepth(this.y + 80);
    this.scene.tweens.add({ targets: announcement, y: announcement.y - 24, alpha: 0, duration: 1250,
      onComplete: () => announcement.destroy() });
    const seal = this.scene.add.image(this.x, this.y, "bigwander-pentagram-05")
      .setScale(4.5).setAlpha(0.72).setDepth(this.y - 8);
    this.activeAttackEffects.add(seal);
    this.scene.tweens.add({ targets: seal, scale: 7, alpha: 0, duration: 520,
      onComplete: () => { this.activeAttackEffects.delete(seal); seal.destroy(); } });
    this.scene.cameras.main.shake(180, 0.0025);
  }

  private die(onDefeated: (enemy: EnemyEntity) => void): void {
    const deathColor = this.archetype.bossStyle === "necromancer"
      ? 0xd95779
      : this.archetype.ranged ? 0x9b86d1 : 0xd4cdb9;
    PixelParticleSystem.for(this.scene).emit({
      x: this.x,
      y: this.y - 12,
      color: deathColor,
      count: this.archetype.tier === "boss" ? 16 : 8,
      speedMin: 24,
      speedMax: this.archetype.tier === "boss" ? 104 : 68,
      gravity: 28,
      drag: 0.9,
      lifeMinMs: 220,
      lifeMaxMs: 440,
      sizeMin: 1,
      sizeMax: 3,
      alpha: 0.9,
      depth: this.y + 10,
    });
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
    this.clearBossTelegraphs();
    for (const effect of this.activeAttackEffects) {
      this.scene.tweens.killTweensOf(effect);
      effect.destroy();
    }
    this.activeAttackEffects.clear();
    for (const timer of this.activeAttackTimers) timer.remove(false);
    this.activeAttackTimers.clear();
    for (const projectile of this.activeProjectiles) projectile.destroy();
    this.activeProjectiles.clear();
    this.playAnim(this.archetype.deathAnim);

    onDefeated(this);

    this.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
      this.setVisible(false);
      if (this.archetype.tier === "boss" || !this.allowRespawn) return;
      const respawnMs = RESPAWN_DELAY_MS;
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
    this.sleeping = this.archetype.sleepAnim !== undefined;
    this.wakingUntil = 0;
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
    this.playAnim(this.archetype.sleepAnim ?? this.archetype.idleAnim);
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
        this.body.setSize(
          this.archetype.movementStyle === "flying" ? 18 : 16,
          this.archetype.movementStyle === "flying" ? 14 : 12,
          true,
        );
      }
    }
  }

  private restoreArchetypeTint(): void {
    if (this.archetype.bossStyle === "echo_warden") this.setTint(0x86c9be);
    else if (this.archetype.bossStyle === "necromancer") this.setTint(0xf4ccd8);
    else this.clearTint();
  }

  private startAttackTelegraph(
    time: number,
    player: { readonly x: number; readonly y: number },
  ): void {
    let windup = this.bossEnraged
      ? Math.round(this.archetype.windupMs * 0.8)
      : this.archetype.windupMs;
    const echoWarden = this.archetype.bossStyle === "echo_warden";
    const necromancer = this.archetype.bossStyle === "necromancer";
    const patternCount = this.archetype.tier === "boss"
      ? echoWarden ? (this.bossEnraged ? 4 : 3) : necromancer ? getNecromancerPatternCount(this.bossPhase) : this.bossEnraged ? 5 : 4
      : 2;
    this.attackPatternIndex = (this.attackPatternIndex + 1) % patternCount;
    if (this.archetype.tier === "boss" && this.attackPatternIndex === 3) windup += echoWarden ? 250 : 500;
    this.windupUntil = time + windup;
    if (this.archetype.tier === "boss") this.onAudioCue?.("windup", this.archetype.bossStyle);
    this.attackAimAngle = Phaser.Math.Angle.Between(this.x, this.y, player.x, player.y);
    this.attackTarget = { x: player.x, y: player.y };
    this.setFlipX(player.x < this.x);
    this.setTint(necromancer ? 0xef8da8 : this.archetype.ranged ? 0x8ae3dc : 0xf2b57e);

    const ringColor = necromancer ? 0xd64e78 : this.archetype.ranged
      ? 0x8ae3dc
      : this.archetype.tier === "boss" && this.attackPatternIndex === 0
        ? 0xd66b52
        : this.archetype.tier === "boss" && this.attackPatternIndex === 1
          ? 0xc882f5
          : 0xf2b57e;
    const ringRadius = necromancer
      ? this.attackPatternIndex === 1 ? 48 : this.attackPatternIndex === 2 ? 30 : 88
      : this.archetype.ranged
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
    const ring = this.archetype.tier === "boss" && this.archetype.bossStyle === "hollow_chief" && this.attackPatternIndex === 0
      ? this.scene.add.image(this.x, this.y - 6, "gromthar-slam-warning")
        .setScale((ringRadius * 2) / 192)
        .setDepth(this.y - 1)
      : this.scene.add.circle(this.x, this.y - 6, ringRadius)
        .setStrokeStyle(2, ringColor, 0.85)
        .setDepth(this.y - 1);
    if (this.archetype.tier === "boss") this.bossTelegraphs.push(ring);
    this.scene.tweens.add({
      targets: ring,
      scale: 1.12,
      alpha: 0,
      duration: windup,
      onComplete: () => ring.destroy(),
    });

    if (this.archetype.tier === "boss") {
      const phaseTwo = this.bossEnraged;
      if (echoWarden && this.attackPatternIndex === 0) {
        const lane = this.scene.add.graphics().setDepth(this.y + 3);
        lane.lineStyle(10, 0x78e0d1, 0.22);
        lane.lineBetween(this.x, this.y - 12, this.x + Math.cos(this.attackAimAngle) * 310, this.y - 12 + Math.sin(this.attackAimAngle) * 310);
        lane.lineStyle(2, 0xb8fff0, 0.92);
        lane.lineBetween(this.x, this.y - 12, this.x + Math.cos(this.attackAimAngle) * 310, this.y - 12 + Math.sin(this.attackAimAngle) * 310);
        this.bossTelegraphs.push(lane);
      } else if (echoWarden && this.attackPatternIndex === 1) {
        const offsets = phaseTwo ? [-58, 0, 58] : [-42, 42];
        for (const offset of offsets) {
          const x = this.attackTarget.x + Math.cos(this.attackAimAngle + Math.PI / 2) * offset;
          const y = this.attackTarget.y + Math.sin(this.attackAimAngle + Math.PI / 2) * offset;
          const mark = this.scene.add.circle(x, y, 24, 0x80e2d2, 0.18)
            .setStrokeStyle(3, 0xb8fff0, 0.9).setDepth(y + 2);
          this.bossTelegraphs.push(mark);
          this.scene.tweens.add({ targets: mark, alpha: 0.45, yoyo: true, repeat: -1, duration: 180 });
        }
      } else if (echoWarden && this.attackPatternIndex === 2) {
        const warning = this.scene.add.circle(this.x, this.y - 8, 86, 0x9d80d9, 0.08)
          .setStrokeStyle(3, 0xd8c4ff, 0.9).setDepth(this.y + 2);
        this.bossTelegraphs.push(warning);
      } else if (necromancer && this.attackPatternIndex === 1) {
        const x = this.attackTarget.x;
        const y = this.attackTarget.y;
        const mark = this.scene.add.image(x, y, "bigwander-pentagram-04")
          .setScale(phaseTwo ? 4.4 : 3.5).setAlpha(0.78).setDepth(y + 3);
        const markOutline = this.scene.add.circle(x, y, phaseTwo ? 54 : 42, 0x7b183e, 0)
          .setStrokeStyle(3, 0xff9ab6, 0.95).setDepth(y + 3);
        const cross = this.scene.add.graphics().setDepth(y + 4);
        cross.lineStyle(2, 0xffc1d0, 0.9).lineBetween(x - 20, y, x + 20, y);
        cross.lineBetween(x, y - 20, x, y + 20);
        this.bossTelegraphs.push(mark, markOutline, cross);
      } else if (necromancer && this.attackPatternIndex === 2) {
        const lane = this.scene.add.graphics().setDepth(this.y + 3);
        lane.lineStyle(12, 0xc32854, 0.2);
        lane.lineBetween(this.x, this.y - 12, this.x + Math.cos(this.attackAimAngle) * 320, this.y - 12 + Math.sin(this.attackAimAngle) * 320);
        lane.lineStyle(2, 0xff9ab6, 0.9);
        lane.lineBetween(this.x, this.y - 12, this.x + Math.cos(this.attackAimAngle) * 320, this.y - 12 + Math.sin(this.attackAimAngle) * 320);
        this.bossTelegraphs.push(lane);
      } else if (necromancer && this.attackPatternIndex === 3) {
        const x = this.attackTarget.x, y = this.attackTarget.y;
        const cage = this.scene.add.graphics().setDepth(y + 3);
        cage.lineStyle(4, 0xff799b, 0.84).strokeRect(x - 66, y - 54, 132, 108);
        cage.lineStyle(1, 0xffc7d5, 0.8);
        for (let offset = -48; offset <= 48; offset += 24) {
          cage.lineBetween(x + offset, y - 54, x + offset, y + 54);
        }
        this.bossTelegraphs.push(cage);
      } else if (necromancer && this.attackPatternIndex === 4) {
        const x = this.attackTarget.x, y = this.attackTarget.y;
        for (const [dx, dy] of [[0, 0], [-36, -20], [36, 20]] as const) {
          const mark = this.scene.add.image(x + dx, y + dy, "bigwander-rune-05")
            .setScale(3).setAlpha(0.72).setDepth(y + dy + 3);
          this.bossTelegraphs.push(mark);
          this.scene.tweens.add({ targets: mark, alpha: 0.28, yoyo: true, repeat: -1, duration: 190 });
        }
      } else if (!echoWarden && this.attackPatternIndex === 2) {
        // Mark three fixed impact points; positions do not follow the player during the warning.
        const offsets = phaseTwo ? [-52, 0, 52] : [0];
        for (const offset of offsets) {
          const x = player.x + Math.cos(this.attackAimAngle + Math.PI / 2) * offset;
          const y = player.y + Math.sin(this.attackAimAngle + Math.PI / 2) * offset;
          const mark = this.scene.add.image(x, y, "gromthar-target-mark")
            .setScale(1.1)
            .setDepth(y + 1);
          this.bossTelegraphs.push(mark);
          this.scene.tweens.add({ targets: mark, alpha: 0.35, yoyo: true, repeat: -1, duration: 180 });
        }
      } else if (!echoWarden && this.attackPatternIndex === 3) {
        // A locked, thin warning lane widens only when the beam fires.
        const warning = this.scene.add.graphics().setDepth(this.y + 3);
        warning.lineStyle(2, 0x8fe9ff, 0.8);
        warning.lineBetween(this.x, this.y - 16, this.x + Math.cos(this.attackAimAngle) * 360, this.y - 16 + Math.sin(this.attackAimAngle) * 360);
        this.bossTelegraphs.push(warning);
      }
    }
  }

  private executeTelegraphedAttack(
    distToPlayer: number,
    player: { readonly x: number; readonly y: number },
    onAttackPlayer: (damage: number, from: { x: number; y: number }) => void,
  ): void {
    if (this.archetype.bossStyle === "necromancer") {
      this.clearBossTelegraphs();
      this.playAnim(this.archetype.attackAnims?.[Math.min(this.attackPatternIndex, 2)] ?? this.archetype.idleAnim);
      this.onAudioCue?.(this.attackPatternIndex === 4 ? "summon" : "projectile", this.archetype.bossStyle);
      this.executeNecromancerPattern(player, onAttackPlayer);
      return;
    }

    if (this.archetype.ranged) {
      if (this.archetype.tier === "boss") this.onAudioCue?.("projectile", this.archetype.bossStyle);
      this.fireProjectile(player, 215, 0x8ae3dc, this.archetype.damage, onAttackPlayer);
      return;
    }

    if (this.archetype.attackStyle === "swoop") {
      const attackAnim = this.archetype.attackAnims?.[this.attackPatternIndex % 2];
      if (attackAnim !== undefined) this.playAnim(attackAnim);
      const angle = this.attackAimAngle;
      this.setVelocity(Math.cos(angle) * 210, Math.sin(angle) * 210);
      this.knockbackUntil = this.scene.time.now + 800;
      if (distToPlayer <= this.archetype.attackRadius + 18) {
        onAttackPlayer(this.archetype.damage, { x: this.x, y: this.y });
      }
      return;
    }

    if (this.archetype.tier === "boss") {
      this.clearBossTelegraphs();
    for (const effect of this.activeAttackEffects) effect.destroy();
    this.activeAttackEffects.clear();
    for (const timer of this.activeAttackTimers) timer.remove(false);
    this.activeAttackTimers.clear();
      if (this.archetype.bossStyle === "echo_warden") {
        this.onAudioCue?.(this.attackPatternIndex === 0 ? "heavy" : "projectile", this.archetype.bossStyle);
        this.executeEchoWardenPattern(player, onAttackPlayer);
        return;
      }
      this.onAudioCue?.(this.attackPatternIndex === 0 ? "heavy" : "projectile", this.archetype.bossStyle);
      if (this.attackPatternIndex === 0) {
        // Expanding annulus: damage only as its visible edge crosses the player.
        const slamWave = this.scene.add.image(this.x, this.y - 6, "gromthar-slam-warning")
          .setScale(0.12)
          .setDepth(this.y + 8);
        this.activeAttackEffects.add(slamWave);
        let hit = false;
        this.scene.tweens.add({
          targets: slamWave,
          scale: 1.1,
          alpha: 0,
          duration: 680,
          onUpdate: () => {
            if (hit) return;
            const radius = 88 * slamWave.scaleX;
            const distance = Phaser.Math.Distance.Between(this.x, this.y, player.x, player.y);
            if (distance <= radius + 15 && distance >= radius - 16) {
              hit = true;
              onAttackPlayer(this.archetype.damage + 4, { x: this.x, y: this.y });
            }
          },
          onComplete: () => { this.activeAttackEffects.delete(slamWave); slamWave.destroy(); },
        });
      } else if (this.attackPatternIndex === 1) {
        // Three-bolt fan; phase two adds two outer bolts.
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
      } else if (this.attackPatternIndex === 2) {
        const offsets = this.bossEnraged ? [-52, 0, 52] : [0];
        for (const offset of offsets) {
          const x = this.attackTarget.x + Math.cos(this.attackAimAngle + Math.PI / 2) * offset;
          const y = this.attackTarget.y + Math.sin(this.attackAimAngle + Math.PI / 2) * offset;
          const blast = this.scene.add.image(x, y, "gromthar-impact-burst")
            .setScale(0.65)
            .setDepth(y + 10);
          this.activeAttackEffects.add(blast);
          this.scene.tweens.add({ targets: blast, scale: 1.9, alpha: 0, duration: 260,
            onStart: () => {
              if (this.alive && Phaser.Math.Distance.Between(x, y, player.x, player.y) <= 34) {
                onAttackPlayer(15, { x, y });
              }
            }, onComplete: () => { this.activeAttackEffects.delete(blast); blast.destroy(); } });
        }
      } else if (this.attackPatternIndex === 3) {
        // Locked directional beam: long warning, short active window, then recovery.
        const beam = this.scene.add.graphics().setDepth(this.y + 12);
        this.activeAttackEffects.add(beam);
        const endX = this.x + Math.cos(this.attackAimAngle) * 360;
        const endY = this.y + Math.sin(this.attackAimAngle) * 360;
        drawLayeredEnergyLane(beam, { x: this.x, y: this.y - 16 }, { x: endX, y: endY - 16 },
          { outer: 0x358da4, middle: 0x61dff5, core: 0xd8fbff });
        this.scene.tweens.add({ targets: beam, alpha: 0.76, yoyo: true, repeat: 2, duration: 64 });
        const dx = endX - this.x, dy = endY - this.y;
        const len2 = dx * dx + dy * dy;
        let hit = false;
        let timer: Phaser.Time.TimerEvent;
        timer = this.scene.time.addEvent({ delay: 50, repeat: 5, callback: () => {
          if (!this.alive || hit) return;
          const t = Phaser.Math.Clamp(((player.x - this.x) * dx + (player.y - this.y) * dy) / len2, 0, 1);
          const nearestX = this.x + t * dx, nearestY = this.y + t * dy;
          if (Phaser.Math.Distance.Between(nearestX, nearestY, player.x, player.y) <= 24) {
            hit = true;
            onAttackPlayer(26, { x: this.x, y: this.y });
          }
          if (timer.getRepeatCount() === 0) this.activeAttackTimers.delete(timer);
        } });
        this.activeAttackTimers.add(timer);
        this.scene.time.delayedCall(300, () => {
          this.activeAttackEffects.delete(beam);
          if (beam.scene) beam.destroy();
        });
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

  private executeNecromancerPattern(
    player: { readonly x: number; readonly y: number },
    onAttackPlayer: (damage: number, from: { readonly x: number; readonly y: number }) => void,
  ): void {
    const phaseTwo = this.bossPhase >= 2;
    const phaseThree = this.bossPhase >= 3;
    if (this.attackPatternIndex === 0) {
      // Aimed three-bolt fan; phase two adds wider outer shots.
      const angle = Phaser.Math.Angle.Between(this.x, this.y, player.x, player.y);
      const offsets = phaseThree ? [-0.56, -0.28, 0, 0.28, 0.56] : phaseTwo ? [-0.46, -0.23, 0, 0.23, 0.46] : [-0.3, 0, 0.3];
      for (const offset of offsets) {
        this.fireProjectileAngle(angle + offset, 235, 0xd64e78, phaseThree ? 21 : phaseTwo ? 19 : 17, player, onAttackPlayer);
      }
      return;
    }
    if (this.attackPatternIndex === 1) {
      // The marked point is locked during the tell; stepping away avoids the blast.
      const { x, y } = this.attackTarget;
      const radius = phaseThree ? 64 : phaseTwo ? 58 : 46;
      const blast = this.scene.add.circle(x, y, 12, 0xf05b82, 0.9).setDepth(y + 12);
      this.activeAttackEffects.add(blast);
      this.scene.tweens.add({ targets: blast, radius: radius, alpha: 0.18, duration: 240,
        onStart: () => {
          if (Phaser.Math.Distance.Between(x, y, player.x, player.y) <= radius + 8) onAttackPlayer(phaseThree ? 27 : phaseTwo ? 24 : 20, { x, y });
        },
        onComplete: () => { this.activeAttackEffects.delete(blast); blast.destroy(); },
      });
      return;
    }
    if (this.attackPatternIndex === 2) {
      // A long, narrow bolt lane follows the locked aim, with a clear sidestep window.
      const endX = this.x + Math.cos(this.attackAimAngle) * 320;
      const endY = this.y + Math.sin(this.attackAimAngle) * 320;
      const beam = this.scene.add.graphics().setDepth(this.y + 12);
      drawLayeredEnergyLane(beam, { x: this.x, y: this.y - 16 }, { x: endX, y: endY - 16 },
        { outer: 0x4c123c, middle: 0xc72e68, core: 0xffd2e0 });
      this.scene.tweens.add({ targets: beam, alpha: 0.76, yoyo: true, repeat: 2, duration: 68 });
      this.activeAttackEffects.add(beam);
      const dx = endX - this.x, dy = endY - this.y, len2 = dx * dx + dy * dy;
      const timer = this.scene.time.addEvent({ delay: 45, repeat: 5, callback: () => {
        if (!this.alive) return;
        const t = Phaser.Math.Clamp(((player.x - this.x) * dx + (player.y - this.y) * dy) / len2, 0, 1);
        if (Phaser.Math.Distance.Between(this.x + t * dx, this.y + t * dy, player.x, player.y) <= 24) {
          onAttackPlayer(phaseThree ? 29 : phaseTwo ? 27 : 23, { x: this.x, y: this.y });
          timer.remove(false);
        }
        if (timer.getRepeatCount() === 0) this.activeAttackTimers.delete(timer);
      } });
      this.activeAttackTimers.add(timer);
      this.scene.time.delayedCall(320, () => { this.activeAttackEffects.delete(beam); beam.destroy(); });
      return;
    }
    if (this.attackPatternIndex === 3) {
      // Soul Prison locks to a square during its tell; leaving the marked room
      // is safe, while staying inside triggers one moderate area burst.
      const { x, y } = this.attackTarget;
      const prison = this.scene.add.graphics().setDepth(y + 12);
      prison.lineStyle(8, 0xb51b50, 0.34).strokeRect(x - 66, y - 54, 132, 108);
      prison.lineStyle(2, 0xffa6bf, 0.96).strokeRect(x - 66, y - 54, 132, 108);
      this.activeAttackEffects.add(prison);
      this.scene.tweens.add({ targets: prison, alpha: 0, duration: 300,
        onStart: () => {
          if (Math.abs(player.x - x) <= 74 && Math.abs(player.y - y) <= 62) {
            onAttackPlayer(phaseThree ? 28 : 25, { x, y });
          }
        },
        onComplete: () => { this.activeAttackEffects.delete(prison); prison.destroy(); },
      });
      return;
    }

    // Final awakening: three timed ground strikes pursue the last seen position.
    // Their locked marks leave a clear route to dodge through the volley.
    const { x, y } = this.attackTarget;
    const offsets = [[0, 0], [-34, 18], [34, -18]] as const;
    offsets.forEach(([dx, dy], index) => {
      const strikeX = x + dx, strikeY = y + dy;
      let timer: Phaser.Time.TimerEvent;
      timer = this.scene.time.delayedCall(index * 165, () => {
        this.activeAttackTimers.delete(timer);
        if (!this.alive) return;
        const strike = this.scene.add.image(strikeX, strikeY, "bigwander-rune-05")
          .setScale(2.9).setTint(0xff7f9e).setAlpha(0.9).setDepth(strikeY + 12);
        this.activeAttackEffects.add(strike);
        if (Phaser.Math.Distance.Between(strikeX, strikeY, player.x, player.y) <= 27) {
          onAttackPlayer(phaseThree ? 20 : 18, { x: strikeX, y: strikeY });
        }
        this.scene.tweens.add({ targets: strike, scale: 4.4, alpha: 0, duration: 220,
          onComplete: () => { this.activeAttackEffects.delete(strike); strike.destroy(); } });
      });
      this.activeAttackTimers.add(timer);
    });
  }

  private executeEchoWardenPattern(
    player: { readonly x: number; readonly y: number },
    onAttackPlayer: (damage: number, from: { readonly x: number; readonly y: number }) => void,
  ): void {
    const phaseTwo = this.bossEnraged;
    if (this.attackPatternIndex === 0) {
      // A locked, narrow resonance lane rewards stepping aside during its long tell.
      const length = 310;
      const endX = this.x + Math.cos(this.attackAimAngle) * length;
      const endY = this.y + Math.sin(this.attackAimAngle) * length;
      const lane = this.scene.add.graphics().setDepth(this.y + 12);
      drawLayeredEnergyLane(lane, { x: this.x, y: this.y - 12 }, { x: endX, y: endY - 12 },
        { outer: 0x236861, middle: 0x52c9b8, core: 0xd2fff6 });
      this.scene.tweens.add({ targets: lane, alpha: 0.76, yoyo: true, repeat: 3, duration: 76 });
      this.activeAttackEffects.add(lane);
      const dx = endX - this.x;
      const dy = endY - this.y;
      const len2 = dx * dx + dy * dy;
      let hit = false;
      const timer = this.scene.time.addEvent({ delay: 45, repeat: 7, callback: () => {
        if (!this.alive || hit) return;
        const t = Phaser.Math.Clamp(((player.x - this.x) * dx + (player.y - this.y) * dy) / len2, 0, 1);
        if (Phaser.Math.Distance.Between(this.x + t * dx, this.y + t * dy, player.x, player.y) <= 28) {
          hit = true;
          onAttackPlayer(this.archetype.damage, { x: this.x, y: this.y });
        }
        if (timer.getRepeatCount() === 0) this.activeAttackTimers.delete(timer);
      } });
      this.activeAttackTimers.add(timer);
      this.scene.time.delayedCall(420, () => { this.activeAttackEffects.delete(lane); lane.destroy(); });
    } else if (this.attackPatternIndex === 1) {
      // Staggered landing marks cover a small fan, leaving a readable escape route.
      const offsets = phaseTwo ? [-58, 0, 58] : [-42, 42];
      offsets.forEach((offset, index) => {
        const x = this.attackTarget.x + Math.cos(this.attackAimAngle + Math.PI / 2) * offset;
        const y = this.attackTarget.y + Math.sin(this.attackAimAngle + Math.PI / 2) * offset;
        this.scene.time.delayedCall(index * 90, () => {
          if (!this.alive) return;
          const burst = this.scene.add.circle(x, y, 10, 0xb8fff0, 0.8).setDepth(y + 10);
          this.activeAttackEffects.add(burst);
          if (this.scene.anims.exists("merebridge-chime-impact")) {
            const impact = this.scene.add.sprite(x, y, "merebridge-spells-holy", 11)
              .setScale(0.9).setDepth(y + 11);
            this.activeAttackEffects.add(impact);
            impact.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
              this.activeAttackEffects.delete(impact);
              impact.destroy();
            });
            impact.play("merebridge-chime-impact");
          }
          this.scene.tweens.add({ targets: burst, radius: 38, alpha: 0, duration: 260,
            onStart: () => {
              if (Phaser.Math.Distance.Between(x, y, player.x, player.y) <= 34) {
                onAttackPlayer(Math.round(this.archetype.damage * 0.72), { x, y });
              }
            },
            onComplete: () => { this.activeAttackEffects.delete(burst); burst.destroy(); },
          });
        });
      });
    } else if (this.attackPatternIndex === 2) {
      // A short outward pulse is strongest nearby; the tell is a fixed radius around the boss.
      // Original Mossvale ring asset (technique inspired by pixelfx frost-nova, not its look).
      ensureEchoWardenPulseTexture(this.scene);
      const wave = this.scene.add.image(this.x, this.y - 7, ECHO_WARDEN_PULSE_TEXTURE_KEY)
        .setDepth(this.y + 10)
        .setScale(12 / ECHO_WARDEN_PULSE_BASE_RADIUS);
      this.activeAttackEffects.add(wave);
      // Sparse crystalline motes at the leading edge (restrained, pooled).
      PixelParticleSystem.for(this.scene).emit({
        x: this.x, y: this.y - 7, color: 0x8ce9d9, count: 10,
        speedMin: 30, speedMax: 78, lifeMinMs: 260, lifeMaxMs: 470,
        sizeMin: 1, sizeMax: 2, alpha: 0.8, gravity: 0, drag: 2.2, depth: this.y + 11,
      });
      let hit = false;
      const pulse = { r: 12 };
      this.scene.tweens.add({ targets: pulse, r: 116, duration: 580,
        onUpdate: () => {
          wave.setScale(pulse.r / ECHO_WARDEN_PULSE_BASE_RADIUS);
          wave.setAlpha(1 - 0.8 * ((pulse.r - 12) / 104));
          if (hit) return;
          const distance = Phaser.Math.Distance.Between(this.x, this.y, player.x, player.y);
          if (distance <= pulse.r + 15 && distance >= pulse.r - 20) {
            hit = true;
            onAttackPlayer(Math.round(this.archetype.damage * 0.82), { x: this.x, y: this.y });
          }
        },
        onComplete: () => { this.activeAttackEffects.delete(wave); wave.destroy(); },
      });
    } else {
      // Phase two adds a quick, clearly telegraphed repositioning dash.
      const angle = this.attackAimAngle;
      this.setVelocity(Math.cos(angle) * 235, Math.sin(angle) * 235);
      this.knockbackUntil = this.scene.time.now + 210;
      if (Phaser.Math.Distance.Between(this.x, this.y, player.x, player.y) <= 86) {
        onAttackPlayer(Math.round(this.archetype.damage * 0.9), { x: this.x, y: this.y });
      }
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
    let bolt: Phaser.GameObjects.Image;
    if (this.archetype.bossStyle === "necromancer") {
      const orb = this.scene.add.sprite(this.x, this.y - 12, "necromancer-sheet", 42).setScale(0.5).setDepth(this.y + 20);
      if (this.scene.anims.exists("necromancer-red-orb")) orb.play("necromancer-red-orb");
      bolt = orb;
    } else {
      bolt = this.scene.add.image(this.x, this.y - 12, "gromthar-energy-bolt").setTint(color).setScale(1.15).setDepth(this.y + 20);
    }
    this.activeProjectiles.add(bolt);
    const travelDist = 260;
    const duration = Math.round((travelDist / speed) * 1000);
    let hit = false;

    this.scene.tweens.add({
      targets: bolt,
      x: this.x + Math.cos(angle) * travelDist,
      y: this.y - 12 + Math.sin(angle) * travelDist,
      duration,
      onUpdate: () => {
        if (hit || !this.alive || !this.scene.sys.isActive()) return;
        const d = Phaser.Math.Distance.Between(bolt.x, bolt.y, player.x, player.y - 12);
        if (d <= 18) {
          hit = true;
          onAttackPlayer(damage, { x: bolt.x, y: bolt.y });
          this.activeProjectiles.delete(bolt);
          bolt.destroy();
        }
      },
      onComplete: () => {
        this.activeProjectiles.delete(bolt);
        if (bolt.scene) bolt.destroy();
      },
    });
  }

  private clearBossTelegraphs(): void {
    for (const effect of this.bossTelegraphs) effect.destroy();
    this.bossTelegraphs.length = 0;
  }

  // Server-driven state for multiplayer. The client never decides HP or death.
  applyRemoteState(
    x: number,
    y: number,
    hp: number,
    alive: boolean,
    engaged: boolean,
    phase: number,
    pattern = 0,
  ): void {
    const wasAlive = this.alive;
    const previousPattern = this.attackPatternIndex;
    this.x = x;
    this.y = y;
    this.hp = hp;
    this.alive = alive;
    this.engaged = alive && engaged;
    this.bossPhase = phase as NecromancerPhase;
    if (this.archetype.tier === "boss" && phase >= 2) this.bossEnraged = true;
    this.attackPatternIndex = pattern;
    const body = this.body;
    if (body instanceof Phaser.Physics.Arcade.Body) {
      body.enable = alive;
      if (alive) body.reset(x, y);
    }
    this.setVisible(alive);
    this.shadow.setVisible(alive);
    if (alive) {
      if (!wasAlive) this.playAnim(this.archetype.sleepAnim ?? this.archetype.idleAnim);
      else this.playAnim(this.engaged ? this.archetype.runAnim : this.archetype.idleAnim);
      const barW = this.archetype.tier === "boss" ? 62 : 32;
      const showBar = this.engaged || hp < this.archetype.maxHp;
      this.hpBarBg.setVisible(showBar);
      this.hpBarFill.setVisible(showBar);
      this.hpBarFill.width = Math.max(0, (barW * hp) / this.archetype.maxHp);
      this.nameLabel.setVisible(this.archetype.tier === "elite" || this.archetype.tier === "boss" || this.engaged);
      this.restoreArchetypeTint();
      // Render an authoritative telegraph when the server advances the pattern.
      if (this.remote && this.engaged && pattern !== previousPattern) {
        this.playRemoteTelegraph(pattern);
      }
    } else {
      this.hpBarBg.setVisible(false);
      this.hpBarFill.setVisible(false);
      this.nameLabel.setVisible(false);
      if (wasAlive) this.playAnim(this.archetype.deathAnim);
    }
    this.syncVisuals();
  }

  // Lightweight authoritative telegraph for remote bosses. The server owns the
  // real attack; this only visualizes the incoming pattern during its windup.
  playRemoteTelegraph(pattern: number): void {
    if (this.archetype.bossStyle !== "echo_warden") return;
    this.setTint(this.bossEnraged ? 0xff9e7d : 0x86c9be);
    const color = pattern === 0 ? 0x78e0d1 : pattern === 1 ? 0x80e2d2 : 0x9d80d9;
    const radius = pattern === 0 ? 94 : pattern === 1 ? 44 : 86;
    const ring = this.scene.add.circle(this.x, this.y - 6, radius)
      .setStrokeStyle(2, color, 0.85).setDepth(this.y - 1);
    this.bossTelegraphs.push(ring);
    this.scene.tweens.add({
      targets: ring, scale: 1.12, alpha: 0, duration: 620,
      onComplete: () => {
        ring.destroy();
        const index = this.bossTelegraphs.indexOf(ring);
        if (index >= 0) this.bossTelegraphs.splice(index, 1);
      },
    });
  }

  playRemoteHitFeedback(): void {
    this.hitFlashUntil = this.scene.time.now + 120;
    this.setTintFill(0xfff1d6);
    if (this.archetype.hurtAnim !== undefined) this.playAnim(this.archetype.hurtAnim);
  }

  dispose(): void {
    this.shadow.destroy();
    this.hpBarBg.destroy();
    this.hpBarFill.destroy();
    this.nameLabel.destroy();
    this.destroy();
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
