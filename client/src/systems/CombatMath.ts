import {
  STARTER_WEAPON_ID,
  getWeaponDefinition,
  type WeaponId,
} from "./WeaponDefinitions";

export type CombatFacing = "south" | "north" | "east" | "west";

export interface Vec2 {
  readonly x: number;
  readonly y: number;
}

export interface PlayerCombatSnapshot {
  readonly hp: number;
  readonly maxHp: number;
  readonly equippedWeaponId: WeaponId;
  readonly defeatedCount: number;
  readonly weaponMastery: Partial<Record<WeaponId, number>>;
}

export type WeaponMastery = Partial<Record<WeaponId, number>>;

export function weaponMasteryRankForXp(experience: number): number {
  return experience >= 120 ? 4 : experience >= 70 ? 3 : experience >= 35 ? 2 : experience >= 12 ? 1 : 0;
}

export function facingToVector(facing: CombatFacing): Vec2 {
  switch (facing) {
    case "north":
      return { x: 0, y: -1 };
    case "south":
      return { x: 0, y: 1 };
    case "east":
      return { x: 1, y: 0 };
    case "west":
      return { x: -1, y: 0 };
  }
}

export function isTargetInAttackArc(
  attacker: Vec2,
  facing: CombatFacing,
  target: Vec2,
  targetRadius: number,
  range: number,
  arcCos: number,
): boolean {
  const dx = target.x - attacker.x;
  const dy = target.y - attacker.y;
  const distanceSq = dx * dx + dy * dy;
  const effectiveRange = range + targetRadius;

  if (distanceSq > effectiveRange * effectiveRange) {
    return false;
  }

  if (distanceSq <= (targetRadius + 8) * (targetRadius + 8)) {
    return true;
  }

  const distance = Math.sqrt(distanceSq);
  const dir = facingToVector(facing);
  const dot = (dx / distance) * dir.x + (dy / distance) * dir.y;
  return dot >= arcCos;
}

export function computeKnockbackVelocity(
  from: Vec2,
  to: Vec2,
  magnitude: number,
): Vec2 {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  if (length < 0.001) {
    return { x: 0, y: magnitude };
  }

  return {
    x: (dx / length) * magnitude,
    y: (dy / length) * magnitude,
  };
}

export class PlayerCombatState {
  private hp: number;
  private _maxHp: number;
  private equippedWeaponId: WeaponId = STARTER_WEAPON_ID;
  private lastAttackTime = -Infinity;
  private invulnerableUntil = -Infinity;
  private defeatedCount = 0;
  private weaponMastery: WeaponMastery = {};
  private readonly listeners = new Set<
    (snapshot: PlayerCombatSnapshot) => void
  >();

  constructor(initialMaxHp = 100) {
    this._maxHp = initialMaxHp;
    this.hp = initialMaxHp;
  }

  get maxHp(): number {
    return this._maxHp;
  }

  get currentHp(): number {
    return this.hp;
  }

  get weaponId(): WeaponId {
    return this.equippedWeaponId;
  }

  getSnapshot(): PlayerCombatSnapshot {
    return {
      hp: this.hp,
      maxHp: this._maxHp,
      equippedWeaponId: this.equippedWeaponId,
      defeatedCount: this.defeatedCount,
      weaponMastery: { ...this.weaponMastery },
    };
  }

  setMaxHp(nextMaxHp: number): void {
    if (nextMaxHp <= this._maxHp) {
      return;
    }
    const bonus = nextMaxHp - this._maxHp;
    this._maxHp = nextMaxHp;
    this.hp = Math.min(this._maxHp, this.hp + bonus);
    this.notify();
  }

  equipWeapon(weaponId: WeaponId): void {
    if (this.equippedWeaponId === weaponId) {
      return;
    }
    this.equippedWeaponId = weaponId;
    this.notify();
  }

  canAttack(nowMs: number): boolean {
    const weapon = getWeaponDefinition(this.equippedWeaponId);
    return nowMs - this.lastAttackTime >= weapon.cooldownMs;
  }

  triggerAttack(nowMs: number): boolean {
    if (!this.canAttack(nowMs)) {
      return false;
    }
    this.lastAttackTime = nowMs;
    return true;
  }

  takeDamage(amount: number, nowMs: number, invulnMs = 650): boolean {
    if (amount <= 0 || nowMs < this.invulnerableUntil || this.hp <= 0) {
      return false;
    }

    this.hp = Math.max(0, this.hp - amount);
    this.invulnerableUntil = nowMs + invulnMs;
    this.notify();
    return true;
  }

  grantInvulnerability(untilMs: number): void {
    this.invulnerableUntil = Math.max(this.invulnerableUntil, untilMs);
  }

  clearInvulnerability(): void {
    this.invulnerableUntil = -Infinity;
  }

  heal(amount: number): number {
    if (amount <= 0 || this.hp >= this.maxHp) {
      return 0;
    }

    const before = this.hp;
    this.hp = Math.min(this.maxHp, this.hp + amount);
    const healed = this.hp - before;
    if (healed > 0) {
      this.notify();
    }
    return healed;
  }

  applyServerHealth(hp: number, maxHp: number): void {
    if (!Number.isFinite(hp) || !Number.isFinite(maxHp)) return;
    const nextMax = Math.max(1, Math.round(maxHp));
    const nextHp = Math.max(0, Math.min(nextMax, Math.round(hp)));
    if (nextMax === this._maxHp && nextHp === this.hp) return;
    this._maxHp = nextMax;
    this.hp = nextHp;
    this.notify();
  }

  recordEnemyDefeat(): void {
    this.defeatedCount += 1;
    this.notify();
  }

  restoreWeaponMastery(mastery: WeaponMastery | undefined): void {
    this.weaponMastery = mastery === undefined ? {} : { ...mastery };
  }

  recordWeaponMastery(weaponId: WeaponId, points = 1): number {
    const previousRank = this.weaponMasteryRank(weaponId);
    this.weaponMastery[weaponId] = Math.max(0, this.weaponMastery[weaponId] ?? 0) + points;
    this.notify();
    return Math.max(0, this.weaponMasteryRank(weaponId) - previousRank);
  }

  weaponMasteryRank(weaponId: WeaponId): number {
    return weaponMasteryRankForXp(this.weaponMastery[weaponId] ?? 0);
  }

  respawn(nowMs: number): void {
    this.hp = this.maxHp;
    this.invulnerableUntil = nowMs + 1000;
    this.notify();
  }

  subscribe(listener: (snapshot: PlayerCombatSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => this.listeners.delete(listener);
  }

  private notify(): void {
    const snapshot = this.getSnapshot();
    this.listeners.forEach((listener) => listener(snapshot));
  }
}
