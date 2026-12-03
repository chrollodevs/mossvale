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
import { getWeaponDefinition } from "./WeaponDefinitions";

export class CombatController {
  private readonly attackKey: Phaser.Input.Keyboard.Key;
  private readonly healKey: Phaser.Input.Keyboard.Key;
  private readonly dodgeKey: Phaser.Input.Keyboard.Key;
  private readonly keyboard: Phaser.Input.Keyboard.KeyboardPlugin;
  private enabled = true;
  private playerKnockbackUntil = 0;
  private nextDodgeAt = 0;
  private combatEngagedUntil = 0;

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
  ) {
    const keyboard = scene.input.keyboard;
    if (keyboard === null) {
      throw new Error("Keyboard input is unavailable for combat.");
    }

    this.keyboard = keyboard;
    this.attackKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
    this.healKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.Q);
    this.dodgeKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.F);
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

  useHerbalSalve(
    preferredItemId?: "herbal_salve" | "tavern_roast" | "spiced_skewer" | "meadow_herb",
  ): void {
    if (this.combatState.currentHp >= this.combatState.maxHp) {
      this.showNotice("Your health is already full.");
      return;
    }

    const candidates: readonly (
      | "herbal_salve"
      | "tavern_roast"
      | "spiced_skewer"
      | "meadow_herb"
    )[] =
      preferredItemId !== undefined
        ? [preferredItemId]
        : ["herbal_salve", "spiced_skewer", "tavern_roast", "meadow_herb"];

    let usedItem: "herbal_salve" | "tavern_roast" | "spiced_skewer" | "meadow_herb" | null = null;
    for (const candidate of candidates) {
      if (this.inventory.remove(candidate, 1).ok) {
        usedItem = candidate;
        break;
      }
    }

    if (usedItem === null) {
      this.showNotice("No healing supplies in pack. Brew salves or grill meat in town.");
      return;
    }

    const itemDef = getItemDefinition(usedItem);
    const healed = this.combatState.heal(itemDef.healAmount ?? 45);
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
    this.gameAudio.playSwing();

    const puff = this.scene.add
      .circle(this.player.x, this.player.y - 4, 8, 0xd8cdb0, 0.55)
      .setDepth(this.player.y - 1);
    this.scene.tweens.add({
      targets: puff,
      scale: 1.7,
      alpha: 0,
      duration: 200,
      onComplete: () => puff.destroy(),
    });
  }

  private readonly handlePointerDown = (pointer: Phaser.Input.Pointer): void => {
    if (!this.enabled || !pointer.leftButtonDown()) {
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
    this.player.playAction(weapon.attackStyle, time);
    this.gameAudio.playSwing();
    this.spawnAttackVisual(facing, weapon.range, weapon.swingColor, weapon.attackStyle);

    for (const enemy of this.enemies) {
      if (!enemy.isAlive) {
        continue;
      }

      if (
        isTargetInAttackArc(
          this.player,
          facing,
          enemy,
          enemy.hitRadius,
          weapon.range,
          weapon.arcCos,
        )
      ) {
        this.gameAudio.playHit();
        this.spawnFloatingText(enemy.x, enemy.y - 36, `-${weapon.damage}`, "#f7e09c");
        enemy.receiveHit(
          weapon.damage,
          this.player,
          weapon.knockback,
          time,
          (defeated) => this.handleEnemyDefeated(defeated),
        );
      }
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

    const kb = computeKnockbackVelocity(from, this.player, 185);
    this.player.setVelocity(kb.x, kb.y);
    this.playerKnockbackUntil = time + 180;
    this.scene.cameras.main.shake(110, 0.004);

    if (this.combatState.currentHp <= 0) {
      this.onPlayerDefeated();
    }
  }

  private handleEnemyDefeated(enemy: EnemyEntity): void {
    this.combatState.recordEnemyDefeat();
    this.gameAudio.playEnemyDefeat();

    const gained: string[] = [];
    for (const drop of enemy.archetype.loot) {
      const result = this.inventory.add(drop.itemId, drop.quantity);
      if (result.ok) {
        const def = getItemDefinition(drop.itemId);
        gained.push(`+${drop.quantity} ${def.name}`);
      }
    }

    if (gained.length > 0) {
      this.showNotice(`${enemy.archetype.label} defeated — ${gained.join(", ")}`);
    } else {
      this.showNotice(`${enemy.archetype.label} defeated.`);
    }

    this.onEnemyDefeated?.(enemy);
  }

  private spawnAttackVisual(
    facing: TemporaryExplorer["currentFacing"],
    range: number,
    color: number,
    style: "slice" | "pierce" | "crush",
  ): void {
    const dir = facingToVector(facing);
    const angle = Math.atan2(dir.y, dir.x);
    const originX = this.player.x + dir.x * 16;
    const originY = this.player.y - 14 + dir.y * 16;

    const gfx = this.scene.add.graphics().setDepth(this.player.y + 6);
    if (style === "pierce") {
      gfx.lineStyle(4, color, 0.9);
      gfx.beginPath();
      gfx.moveTo(originX, originY);
      gfx.lineTo(originX + dir.x * (range - 10), originY + dir.y * (range - 10));
      gfx.strokePath();
    } else if (style === "crush") {
      gfx.lineStyle(5, color, 0.85);
      gfx.strokeCircle(originX + dir.x * 18, originY + dir.y * 18, 16);
    } else {
      gfx.lineStyle(5, color, 0.82);
      gfx.beginPath();
      gfx.arc(
        this.player.x,
        this.player.y - 14,
        range * 0.72,
        angle - 0.85,
        angle + 0.85,
        false,
      );
      gfx.strokePath();
    }

    this.scene.tweens.add({
      targets: gfx,
      alpha: 0,
      duration: 150,
      onComplete: () => gfx.destroy(),
    });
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
}
