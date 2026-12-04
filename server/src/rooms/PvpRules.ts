import type { PlayerFacing } from "../../../shared/src/multiplayer.js";

interface PvpAttackProfile {
  readonly damage: number;
  readonly range: number;
  readonly radius?: number;
  readonly cooldownMs: number;
  readonly knockback: number;
}

export interface PvpWeaponRule {
  readonly damage: number;
  readonly range: number;
  readonly arcCos: number;
  readonly cooldownMs: number;
  readonly knockback: number;
  readonly ability: PvpAttackProfile;
}

// Combat values mirror the existing client weapon catalog. The client sends
// only an attack intent; damage and hit geometry are derived here.
export const PVP_WEAPON_RULES: Readonly<Record<string, PvpWeaponRule>> = {
  ashwood_staff: { damage: 18, range: 58, arcCos: 0.2, cooldownMs: 360, knockback: 145, ability: { damage: 34, range: 72, cooldownMs: 6400, knockback: 190 } },
  creekstone_spear: { damage: 24, range: 80, arcCos: 0.62, cooldownMs: 280, knockback: 120, ability: { damage: 40, range: 104, cooldownMs: 5800, knockback: 220 } },
  bonebound_blade: { damage: 36, range: 66, arcCos: 0.15, cooldownMs: 410, knockback: 210, ability: { damage: 52, range: 78, cooldownMs: 6700, knockback: 275 } },
  quartz_edge: { damage: 44, range: 74, arcCos: 0.1, cooldownMs: 340, knockback: 235, ability: { damage: 58, range: 90, cooldownMs: 6500, knockback: 250 } },
  chainbreaker_maul: { damage: 30, range: 62, arcCos: 0.18, cooldownMs: 560, knockback: 365, ability: { damage: 66, range: 76, radius: 42, cooldownMs: 8500, knockback: 440 } },
  scrap_sword: { damage: 25, range: 64, arcCos: 0.22, cooldownMs: 300, knockback: 130, ability: { damage: 48, range: 82, cooldownMs: 6900, knockback: 235 } },
  neon_katana: { damage: 38, range: 68, arcCos: 0.3, cooldownMs: 230, knockback: 115, ability: { damage: 100, range: 92, cooldownMs: 7600, knockback: 210 } },
  mecha_greatsword: { damage: 46, range: 80, arcCos: -0.05, cooldownMs: 560, knockback: 320, ability: { damage: 82, range: 80, radius: 50, cooldownMs: 9300, knockback: 510 } },
  chainsaw_sword: { damage: 31, range: 61, arcCos: 0.18, cooldownMs: 375, knockback: 160, ability: { damage: 76, range: 92, cooldownMs: 7900, knockback: 290 } },
  solar_blade: { damage: 40, range: 72, arcCos: 0.12, cooldownMs: 355, knockback: 175, ability: { damage: 74, range: 98, radius: 62, cooldownMs: 8800, knockback: 240 } },
  void_blade: { damage: 46, range: 70, arcCos: 0.16, cooldownMs: 440, knockback: 205, ability: { damage: 78, range: 110, radius: 90, cooldownMs: 9200, knockback: 135 } },
  vibro_blade: { damage: 32, range: 85, arcCos: 0.68, cooldownMs: 310, knockback: 125, ability: { damage: 68, range: 116, cooldownMs: 7000, knockback: 190 } },
  plasma_cleaver: { damage: 47, range: 67, arcCos: -0.08, cooldownMs: 500, knockback: 285, ability: { damage: 80, range: 88, radius: 44, cooldownMs: 8900, knockback: 380 } },
};

export function isPvpWeaponId(value: unknown): value is string {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(PVP_WEAPON_RULES, value);
}

export function isInPvpAttack(
  attacker: { readonly x: number; readonly y: number; readonly facing: PlayerFacing },
  target: { readonly x: number; readonly y: number },
  weapon: PvpWeaponRule,
  ability: boolean,
  targetRadius = 14,
): boolean {
  const dx = target.x - attacker.x;
  const dy = target.y - attacker.y;
  const profile: PvpAttackProfile = ability ? weapon.ability : weapon;
  if (ability && profile.radius !== undefined) {
    const direction = facingVector(attacker.facing);
    const offset = profile.radius * 0.28;
    const centerX = attacker.x + direction.x * offset;
    const centerY = attacker.y - 14 + direction.y * offset;
    return Math.hypot(target.x - centerX, target.y - centerY) <= profile.radius + targetRadius;
  }
  const distance = Math.hypot(dx, dy);
  if (distance > profile.range + targetRadius) return false;
  if (distance <= targetRadius + 8) return true;
  const direction = facingVector(attacker.facing);
  const arcCos = ability ? Math.min(weapon.arcCos, 0.05) : weapon.arcCos;
  return (dx / distance) * direction.x + (dy / distance) * direction.y >= arcCos;
}

export function facingVector(facing: PlayerFacing): { readonly x: number; readonly y: number } {
  switch (facing) {
    case "north": return { x: 0, y: -1 };
    case "south": return { x: 0, y: 1 };
    case "east": return { x: 1, y: 0 };
    case "west": return { x: -1, y: 0 };
  }
}

export function knockbackVelocity(
  from: { readonly x: number; readonly y: number },
  to: { readonly x: number; readonly y: number },
  magnitude: number,
): { readonly x: number; readonly y: number } {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  return length < 0.001
    ? { x: 0, y: magnitude }
    : { x: (dx / length) * magnitude, y: (dy / length) * magnitude };
}
