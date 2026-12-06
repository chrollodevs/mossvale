import Phaser from "phaser";

import { GameAudioController } from "../audio/GameAudioController";
import { EnemyEntity } from "../entities/EnemyEntity";
import { TemporaryExplorer } from "../entities/TemporaryExplorer";
import {
  PlayerCombatState,
  computeKnockbackVelocity,
  facingToVector,
  isTargetInAttackArc,
} from "./CombatMath";
import { Inventory } from "./Inventory";
import { getItemDefinition } from "./ItemDefinitions";
import { PixelParticleSystem } from "./PixelParticleSystem";
import { getWeaponDefinition } from "./WeaponDefinitions";

// Mirrors the server's authoritative heal rate limit (ENEMY_HEAL_RATE_LIMIT_MS).
// The client waits slightly longer to absorb clock/tick jitter so a request that
// would be rejected by the server is caught locally before any item is consumed.
export const HEAL_INTENT_COOLDOWN_MS = 220;

export class CombatController {
  private readonly attackKey: Phaser.Input.Keyboard.Key;
  private readonly healKey: Phaser.Input.Keyboard.Key;
  private readonly dodgeKey: Phaser.Input.Keyboard.Key;
  private readonly abilityKey: Phaser.Input.Keyboard.Key;
  private readonly keyboard: Phaser.Input.Keyboard.KeyboardPlugin;
  private enabled = true;
  private playerKnockbackUntil = 0;
  private nextDodgeAt = 0;
  private abilityLungeUntil = 0;
  private abilityLungeVelocity = { x: 0, y: 0 };
  private combatEngagedUntil = 0;
  private readonly particles: PixelParticleSystem;
  private readonly abilityReadyAt = new Map<ReturnType<typeof getWeaponDefinition>["id"], number>();
  private readonly rewardedRemoteEnemies = new Set<string>();

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly player: TemporaryExplorer,
    private readonly combatState: PlayerCombatState,
    private readonly inventory: Inventory,
    private readonly enemies: readonly EnemyEntity[],
    private readonly gameAudio: GameAudioController,
    private readonly showNotice: (message: string) => void,
    private readonly onPlayerDefeated: () => void,
    private readonly onEnemyDefeated?: (enemy: EnemyEntity) => void,
    private readonly claimCurrencyReward?: (enemy: EnemyEntity) => number,
    private readonly onPlayerAttack?: (ability: boolean) => void,
    private readonly onEnemyAttackIntent?: (enemyId: string, ability: boolean) => boolean,
    private readonly onHealIntent?: (amount: number) => Promise<"accepted" | "rejected" | "cooldown" | "unavailable">,
  ) {
    this.particles = PixelParticleSystem.for(scene);
    const keyboard = scene.input.keyboard;
    if (keyboard === null) {
      throw new Error("Keyboard input is unavailable for combat.");
    }

    this.keyboard = keyboard;
    this.attackKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
    this.healKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.Q);
    this.dodgeKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.F);
    this.abilityKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.G);
    scene.input.on(Phaser.Input.Events.POINTER_DOWN, this.handlePointerDown, this);
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  get isKnockbackActive(): boolean {
    return this.scene.time.now < this.playerKnockbackUntil;
  }

  get isCombatActive(): boolean {
    return this.combatState.currentHp > 0 && this.scene.time.now < this.combatEngagedUntil;
  }

  get activeEncounterZone(): "boss" | "combat" | null {
    if (!this.isCombatActive) {
      return null;
    }
    const bossEngaged = this.enemies.some(
      (enemy) => enemy.isEngaged && enemy.archetype.tier === "boss",
    );
    return bossEngaged ? "boss" : "combat";
  }

  update(time: number): void {
    if (!this.enabled) {
      return;
    }

    if (Phaser.Input.Keyboard.JustDown(this.attackKey)) {
      this.performAttack(time);
    }

    if (Phaser.Input.Keyboard.JustDown(this.healKey)) {
      this.useHerbalSalve();
    }

    if (Phaser.Input.Keyboard.JustDown(this.dodgeKey)) {
      this.performDodge(time);
    }

    if (Phaser.Input.Keyboard.JustDown(this.abilityKey)) {
      this.performWeaponAbility(time);
    }
    if (time < this.abilityLungeUntil) {
      this.player.setVelocity(this.abilityLungeVelocity.x, this.abilityLungeVelocity.y);
    }

    const playerAlive = this.combatState.currentHp > 0;
    let anyEngaged = false;
    for (const enemy of this.enemies) {
      enemy.updateBehavior(time, this.player, playerAlive, (damage, from) => {
        this.damagePlayer(damage, from, time);
      });
      if (enemy.isEngaged) {
        anyEngaged = true;
      }
    }
    if (anyEngaged && playerAlive) {
      this.combatEngagedUntil = time + 1200;
    }
  }

  async useHerbalSalve(
    preferredItemId?: "herbal_salve" | "tavern_roast" | "spiced_skewer" | "meadow_herb" | "small_health_potion",
  ): Promise<void> {
    if (this.combatState.currentHp >= this.combatState.maxHp) {
      this.showNotice("Your health is already full.");
      return;
    }

    const candidates: readonly (
      | "herbal_salve"
      | "tavern_roast"
      | "spiced_skewer"
      | "meadow_herb"
      | "small_health_potion"
    )[] =
      preferredItemId !== undefined
        ? [preferredItemId]
        : ["herbal_salve", "small_health_potion", "spiced_skewer", "tavern_roast", "meadow_herb"];

    // Peek (without consuming) so a rejected request never destroys the item.
    const usedItem = candidates.find((candidate) => this.inventory.count(candidate) > 0) ?? null;
    if (usedItem === null) {
      this.showNotice("No healing supplies in pack. Brew salves or grill meat in town.");
      return;
    }

    const itemDef = getItemDefinition(usedItem);
    const healAmount = itemDef.healAmount ?? 45;

    // Authoritative (multiplayer) requests are acknowledged by the server; the
    // item is only consumed once the heal is actually accepted.
    const dispatch = this.onHealIntent !== undefined ? await this.onHealIntent(healAmount) : "unavailable";
    if (dispatch === "cooldown") {
      this.showNotice("You need a moment before healing again.");
      return;
    }
    if (dispatch === "rejected") {
      this.showNotice("Your healing was not applied. The salve was kept.");
      return;
    }

    // Commit: consume exactly one unit only once the heal will resolve.
    if (!this.inventory.remove(usedItem, 1).ok) {
      return;
    }

    if (dispatch === "accepted") {
      // Multiplayer: the server owns HP; the authoritative snapshot applies it.
      this.gameAudio.playUiConfirm();
      this.spawnFloatingText(this.player.x, this.player.y - 38, `+${healAmount}`, "#9be3a0");
      return;
    }

    const healed = this.combatState.heal(healAmount);
    this.gameAudio.playUiConfirm();
    this.spawnFloatingText(this.player.x, this.player.y - 38, `+${healed}`, "#9be3a0");
  }

  destroy(): void {
    this.scene.input.off(
      Phaser.Input.Events.POINTER_DOWN,
      this.handlePointerDown,
      this,
    );
    this.keyboard.removeKey(this.attackKey);
    this.keyboard.removeKey(this.healKey);
    this.keyboard.removeKey(this.dodgeKey);
    this.keyboard.removeKey(this.abilityKey);
  }

  private performDodge(time: number): void {
    if (time < this.nextDodgeAt) {
      return;
    }
    this.nextDodgeAt = time + 1100;
    this.playerKnockbackUntil = time + 165;
    this.combatState.grantInvulnerability(time + 240);

    const dir = facingToVector(this.player.currentFacing);
    this.player.setVelocity(dir.x * 330, dir.y * 330);
    this.gameAudio.playDodge();

    this.spawnPixelBurst(this.player.x, this.player.y - 5, 0xd8cdb0, 6, 12);
  }

  private readonly handlePointerDown = (pointer: Phaser.Input.Pointer): void => {
    if (!this.enabled || pointer.button !== 0) {
      return;
    }
    this.performAttack(this.scene.time.now);
  };

  private performAttack(time: number): void {
    if (!this.combatState.triggerAttack(time)) {
      return;
    }

    const weapon = getWeaponDefinition(this.combatState.weaponId);
    const facing = this.player.currentFacing;
    const attackGeneration = this.player.playAction(
      weapon.attackStyle,
      time,
      weapon.choreography,
      weapon.movementScale,
      weapon.presentationMs,
      weapon.startupMs,
      weapon.activeMs,
    );
    this.scene.time.delayedCall(weapon.startupMs, () => {
      if (this.scene.sys.isActive() && this.player.isAttackActionCurrent(attackGeneration)) {
        this.gameAudio.playWeaponSwing(weapon.attackStyle, weapon.id);
      }
    });
    const impactDelay = weapon.startupMs + Math.floor(weapon.activeMs * 0.45);
    this.scene.time.delayedCall(impactDelay, () => {
      if (!this.scene.sys.isActive() || !this.player.isAttackActionCurrent(attackGeneration)) return;
      this.spawnWeaponTrail(weapon);
      this.onPlayerAttack?.(false);
      let hitAnyEnemy = false;

      for (const enemy of this.enemies) {
        if (!enemy.isAlive) continue;
        if (!isTargetInAttackArc(this.player, facing, enemy, enemy.hitRadius, weapon.range, weapon.arcCos)) continue;
        hitAnyEnemy = true;
        this.gameAudio.playMeleeHit(weapon.attackStyle, this.enemySoundMaterial(enemy));
        this.spawnFloatingText(enemy.x, enemy.y - 36, `-${weapon.damage}`, "#f7e09c");
        const impactDirection = Phaser.Math.Angle.Between(this.player.x, this.player.y, enemy.x, enemy.y);
        this.spawnPixelBurst(enemy.x, enemy.y - 20, weapon.swingColor, 7, 16, impactDirection);
        if (weapon.impactRadius !== undefined) {
          this.spawnHeavyImpact(enemy.x, enemy.y + 4, weapon.impactRadius, weapon.swingColor);
        }
        if (this.onEnemyAttackIntent?.(enemy.spawn.id, false) === true) {
          this.awardWeaponMastery(weapon.id, 1);
          continue;
        }
        enemy.receiveHit(
          weapon.damage,
          this.player,
          weapon.knockback * weapon.stagger,
          this.scene.time.now,
          (defeated) => this.handleEnemyDefeated(defeated),
        );
        this.awardWeaponMastery(weapon.id, enemy.isAlive ? 1 : 5);
      }
      if (!hitAnyEnemy) this.gameAudio.playMeleeMiss();
    });
  }

  private performWeaponAbility(time: number): void {
    const weapon = getWeaponDefinition(this.combatState.weaponId);
    const ability = weapon.ability;
    const readyAt = this.abilityReadyAt.get(weapon.id) ?? 0;
    if (time < readyAt || this.combatState.currentHp <= 0 || this.player.isActionPlaying) return;

    const rank = this.combatState.weaponMasteryRank(weapon.id);
    const cooldownMs = Math.round(ability.cooldownMs * (1 - rank * 0.045));
    this.abilityReadyAt.set(weapon.id, time + cooldownMs);
    const facing = this.player.currentFacing;
    if (ability.style === "scrap-rush" || ability.style === "ripping-advance") {
      const rush = facingToVector(facing);
      this.abilityLungeVelocity = { x: rush.x * 270, y: rush.y * 270 };
      this.abilityLungeUntil = time + 125;
    }
    const generation = this.player.playAction(
      weapon.attackStyle,
      time,
      weapon.choreography,
      weapon.movementScale,
      weapon.presentationMs,
      weapon.startupMs,
      weapon.activeMs,
    );
    this.scene.time.delayedCall(weapon.startupMs, () => {
      if (this.scene.sys.isActive() && this.player.isAttackActionCurrent(generation)) {
        this.gameAudio.playWeaponSwing(weapon.attackStyle, weapon.id);
      }
    });
    const impactDelay = weapon.startupMs + Math.floor(weapon.activeMs * 0.55);
    this.scene.time.delayedCall(impactDelay, () => {
      if (!this.scene.sys.isActive() || !this.player.isAttackActionCurrent(generation)) return;
      const direction = facingToVector(facing);
      this.onPlayerAttack?.(true);
      const center = {
        x: this.player.x + direction.x * (ability.radius === undefined ? 22 : ability.radius * 0.28),
        y: this.player.y - 14 + direction.y * (ability.radius === undefined ? 22 : ability.radius * 0.28),
      };
      this.spawnAbilityEffect(ability, center.x, center.y, ability.radius ?? ability.range * 0.72, weapon.swingColor);
      let hitAnyEnemy = false;
      for (const enemy of this.enemies) {
        if (!enemy.isAlive) continue;
        const inRange = ability.radius !== undefined
          ? Phaser.Math.Distance.Between(center.x, center.y, enemy.x, enemy.y) <= ability.radius + enemy.hitRadius
          : isTargetInAttackArc(this.player, facing, enemy, enemy.hitRadius, ability.range, Math.min(weapon.arcCos, 0.05));
        if (!inRange) continue;

        hitAnyEnemy = true;
        const damage = Math.round(ability.damage * (1 + rank * 0.025));
        this.gameAudio.playMeleeHit(weapon.attackStyle, this.enemySoundMaterial(enemy));
        this.spawnFloatingText(enemy.x, enemy.y - 38, `-${damage}`, "#f7e09c");
        this.spawnPixelBurst(enemy.x, enemy.y - 18, weapon.swingColor, 11, 20);
        if (this.onEnemyAttackIntent?.(enemy.spawn.id, true) === true) {
          this.awardWeaponMastery(weapon.id, 2);
          continue;
        }
        enemy.receiveHit(
          damage,
          this.player,
          ability.knockback,
          this.scene.time.now,
          (defeated) => this.handleEnemyDefeated(defeated),
        );
        if (ability.style === "gravefold" && enemy.isAlive) {
          enemy.pullToward(this.player, this.scene.time.now);
        }
        this.awardWeaponMastery(weapon.id, enemy.isAlive ? 2 : 6);
      }
      if (!hitAnyEnemy) this.gameAudio.playMeleeMiss();
      this.showNotice(`${ability.name} — ${Math.ceil(cooldownMs / 1000)}s recovery`);
    });
  }

  private awardWeaponMastery(weaponId: ReturnType<typeof getWeaponDefinition>["id"], points: number): void {
    const ranksGained = this.combatState.recordWeaponMastery(weaponId, points);
    if (ranksGained > 0) {
      const weapon = getWeaponDefinition(weaponId);
      const rank = this.combatState.weaponMasteryRank(weaponId);
      this.showNotice(`${weapon.name} mastery ${["I", "II", "III", "IV"][rank - 1] ?? rank} — weapon skill recovery is faster.`);
    }
  }

  private spawnAbilityEffect(ability: ReturnType<typeof getWeaponDefinition>["ability"], x: number, y: number, size: number, color: number): void {
    const style = ability.style;
    if (ability.runeAnimation !== undefined && this.scene.anims.exists(ability.runeAnimation)) {
      const textureKey = ability.runeAnimation.replace("-pulse", "");
      if (this.scene.textures.exists(textureKey)) {
        const rune = this.scene.add.sprite(x, y - 12, textureKey, 0)
          .setScale(style === "mecha-groundbreaker" || style === "chainbreak" ? 2.1 : 1.8)
          .setAlpha(0.88)
          .setDepth(y + 28);
        rune.play(ability.runeAnimation);
        rune.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => rune.destroy());
      }
    }
    const ringStyle = style === "solar-ring" || style === "chainbreak" || style === "mecha-groundbreaker" || style === "gravefold" || style === "greenline-cleave";
    if (ringStyle) {
      const ring = this.scene.add.ellipse(x, y, 14, 7, color, 0.1)
        .setStrokeStyle(style === "mecha-groundbreaker" || style === "chainbreak" ? 3 : 2, color, 0.9)
        .setDepth(y + 3);
      this.scene.tweens.add({
        targets: ring,
        width: Math.max(24, size * (style === "gravefold" ? 1.75 : 2)),
        height: Math.max(10, size * 0.46),
        alpha: 0,
        duration: 220,
        ease: "Cubic.Out",
        onComplete: () => ring.destroy(),
      });
    }
    const count = style === "neon-crossflash" ? 16 : style === "scrap-rush" ? 8 : style === "ripping-advance" ? 12 : style === "gravefold" ? 15 : style === "bone-rend" ? 13 : 18;
    this.spawnPixelBurst(x, y, color, count, Math.max(15, size * 0.46));
    if (style === "neon-crossflash") {
      for (const angle of [-0.62, 0.62]) {
        const flash = this.scene.add.rectangle(x, y - 10, Math.max(24, size * 0.68), 3, 0xc7f8ff, 0.9)
          .setRotation(angle)
          .setDepth(y + 12);
        this.scene.tweens.add({ targets: flash, scaleX: 1.2, alpha: 0, duration: 145, ease: "Cubic.Out", onComplete: () => flash.destroy() });
      }
    } else if (["staff-focus", "creekline-thrust", "quartz-flare", "resonance-pin", "bone-rend"].includes(style)) {
      const flash = this.scene.add.rectangle(x, y - 10, Math.max(20, size * 0.55), style === "creekline-thrust" || style === "resonance-pin" ? 4 : 3, color, 0.86)
        .setRotation(style === "creekline-thrust" || style === "resonance-pin" ? Math.atan2(this.player.y - y, this.player.x - x) : 0)
        .setDepth(y + 12);
      this.scene.tweens.add({ targets: flash, scaleX: 1.25, alpha: 0, duration: 130, ease: "Cubic.Out", onComplete: () => flash.destroy() });
    }
  }

  private damagePlayer(
    damage: number,
    from: { readonly x: number; readonly y: number },
    time: number,
  ): void {
    if (!this.combatState.takeDamage(damage, time)) {
      return;
    }

    this.gameAudio.playPlayerHit();
    this.player.playAction("hit", time);
    this.spawnFloatingText(this.player.x, this.player.y - 40, `-${damage}`, "#f07c67");
    const impactDirection = Phaser.Math.Angle.Between(from.x, from.y, this.player.x, this.player.y);
    this.spawnPixelBurst(this.player.x, this.player.y - 20, 0xf07c67, 8, 18, impactDirection);

    const kb = computeKnockbackVelocity(from, this.player, 185);
    this.player.setVelocity(kb.x, kb.y);
    this.playerKnockbackUntil = time + 180;
    this.scene.cameras.main.shake(110, 0.004);

    if (this.combatState.currentHp <= 0) {
      this.onPlayerDefeated();
    }
  }

  // Multiplayer: the server already applied damage and decided death. Grant
  // rewards exactly once per shared enemy id, and never locally reduce HP.
  handleRemoteEnemyDefeated(enemy: EnemyEntity): void {
    if (this.rewardedRemoteEnemies.has(enemy.spawn.id)) return;
    this.rewardedRemoteEnemies.add(enemy.spawn.id);
    this.handleEnemyDefeated(enemy);
  }

  showHitFeedback(damage: number, x: number, y: number): void {
    this.spawnFloatingText(x, y - 36, `-${damage}`, "#f7e09c");
    this.gameAudio.playMeleeHit("slice", "flesh");
  }

  applyEnemyHitFeedback(
    damage: number,
    from: { readonly x: number; readonly y: number },
    shieldAbsorbed = 0,
    hpDamage = damage,
  ): void {
    const time = this.scene.time.now;
    this.gameAudio.playPlayerHit();
    this.player.playAction("hit", time);
    // Authoritative split: show absorbed shield (blue) and HP loss (red)
    // separately. With zero shield this is identical to the previous behaviour.
    if (shieldAbsorbed > 0) {
      this.spawnFloatingText(this.player.x, this.player.y - 40, `-${shieldAbsorbed}`, "#7fd4ff");
    }
    if (hpDamage > 0) {
      this.spawnFloatingText(this.player.x, this.player.y - 40 - (shieldAbsorbed > 0 ? 14 : 0), `-${hpDamage}`, "#f07c67");
    }
    const impactDirection = Phaser.Math.Angle.Between(from.x, from.y, this.player.x, this.player.y);
    this.spawnPixelBurst(this.player.x, this.player.y - 20, 0xf07c67, 8, 18, impactDirection);
    const kb = computeKnockbackVelocity(from, this.player, 185);
    this.player.setVelocity(kb.x, kb.y);
    this.playerKnockbackUntil = time + 180;
    this.scene.cameras.main.shake(110, 0.004);
  }

  private handleEnemyDefeated(enemy: EnemyEntity): void {
    if (enemy.archetype.tier !== "boss") this.gameAudio.playEnemyDefeat();

    if (enemy.isRematch) {
      this.showNotice(`${enemy.archetype.label} rematch complete — no additional rewards.`);
      this.onEnemyDefeated?.(enemy);
      return;
    }

    this.combatState.recordEnemyDefeat();

    const gained: string[] = [];
    const missed: string[] = [];
    for (const drop of enemy.archetype.loot) {
      const result = this.inventory.add(drop.itemId, drop.quantity);
      if (result.ok) {
        const def = getItemDefinition(drop.itemId);
        gained.push(`+${drop.quantity} ${def.name}`);
      } else {
        missed.push(getItemDefinition(drop.itemId).name);
      }
    }

    const coins = this.claimCurrencyReward?.(enemy) ?? 0;
    if (coins > 0) gained.push(`+${coins} Bridge Marks`);

    if (gained.length > 0) {
      this.showNotice(
        `${enemy.archetype.label} defeated — ${gained.join(", ")}${
          missed.length > 0 ? `. Pack full: ${missed.join(", ")} left behind` : ""
        }`,
      );
    } else if (missed.length > 0) {
      this.showNotice(`${enemy.archetype.label} defeated. Pack full — ${missed.join(", ")} left behind.`);
    } else {
      this.showNotice(`${enemy.archetype.label} defeated.`);
    }

    this.onEnemyDefeated?.(enemy);
  }

  private enemySoundMaterial(enemy: EnemyEntity): "flesh" | "bone" | "armor" | "magic" {
    if (enemy.archetype.bossStyle === "necromancer" || enemy.archetype.bossStyle === "echo_warden") return "magic";
    if (enemy.archetype.bossStyle === "hollow_chief" || enemy.archetype.tier === "elite") return "armor";
    if (enemy.spawn.kind.includes("skeleton") || enemy.spawn.kind.includes("echo_") || enemy.spawn.kind === "warden") return "bone";
    if (enemy.spawn.kind.includes("mage") || enemy.spawn.kind.includes("archivist")) return "magic";
    return "flesh";
  }

  private spawnFloatingText(
    x: number,
    y: number,
    text: string,
    color: string,
  ): void {
    const label = this.scene.add
      .text(x, y, text, {
        color,
        fontFamily: "sans-serif",
        fontSize: "12px",
        fontStyle: "bold",
        stroke: "#172720",
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(y + 50);

    this.scene.tweens.add({
      targets: label,
      y: y - 22,
      alpha: 0,
      duration: 520,
      ease: "Cubic.Out",
      onComplete: () => label.destroy(),
    });
  }

  private spawnPixelBurst(
    x: number,
    y: number,
    color: number,
    count: number,
    spread: number,
    direction?: number,
  ): void {
    this.particles.emit({
      x, y, color, count,
      ...(direction === undefined ? {} : { direction, spread: Math.PI * 0.92 }),
      speedMin: spread * 0.68,
      speedMax: spread * 1.24,
      gravity: 17,
      drag: 1.1,
      lifeMinMs: 160,
      lifeMaxMs: 285,
      sizeMin: 1,
      sizeMax: 3,
      alpha: 0.88,
      depth: y + 42,
    });
  }

  private spawnWeaponTrail(weapon: ReturnType<typeof getWeaponDefinition>): void {
    const direction = facingToVector(this.player.currentFacing);
    const perpendicular = { x: -direction.y, y: direction.x };
    const trailCount = weapon.choreography === "saw-rush"
      ? 5
      : weapon.choreography === "void-crosscut"
        ? 2
        : weapon.attackStyle === "slice" || weapon.choreography === "solar-sweep"
          ? 3
          : 1;
    const baseAngle = Math.atan2(direction.y, direction.x);
    for (let index = 0; index < trailCount; index += 1) {
      const offset = trailCount === 1 ? 0 : (index - (trailCount - 1) / 2) * (weapon.choreography === "saw-rush" ? 3 : 7);
      const x = this.player.x + direction.x * 23 + perpendicular.x * offset;
      const y = this.player.y - 16 + direction.y * 23 + perpendicular.y * offset;
      const isThrust = weapon.choreography === "thrust" || weapon.choreography === "vibro-thrust" || weapon.choreography === "saw-rush";
      const isHeavy = weapon.attackStyle === "crush";
      const width = isHeavy ? 19 : isThrust ? (weapon.choreography === "vibro-thrust" ? 31 : 26) : 22;
      const height = isHeavy ? 8 : isThrust ? 3 : weapon.choreography === "quick-sweep" ? 3 : 4;
      const crossAngle = weapon.choreography === "void-crosscut" ? (index === 0 ? -0.65 : 0.65) : 0;
      const trail = this.scene.add.rectangle(x, y, width, height, weapon.swingColor, isHeavy ? 0.58 : 0.7)
        .setRotation(baseAngle + crossAngle)
        .setDepth(this.player.y + 24);
      this.scene.tweens.add({
        targets: trail,
        x: x + direction.x * 10,
        y: y + direction.y * 10,
        alpha: 0,
        duration: weapon.presentationMs >= 380 ? 160 : 105,
        ease: "Cubic.Out",
        onComplete: () => trail.destroy(),
      });
    }
  }

  private spawnHeavyImpact(x: number, y: number, radius: number, color: number): void {
    const ring = this.scene.add.ellipse(x, y, 18, 7, color, 0.12)
      .setStrokeStyle(2, color, 0.82)
      .setDepth(y + 1);
    this.scene.tweens.add({
      targets: ring,
      width: radius * 2,
      height: 15,
      alpha: 0,
      duration: 240,
      ease: "Cubic.Out",
      onComplete: () => ring.destroy(),
    });
    this.spawnPixelBurst(x, y, color, 10, radius * 0.48);
  }
}
