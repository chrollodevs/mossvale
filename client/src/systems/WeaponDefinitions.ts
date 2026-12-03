export type WeaponAttackStyle = "slice" | "pierce" | "crush";

export type WeaponId =
  | "ashwood_staff"
  | "creekstone_spear"
  | "bonebound_blade"
  | "quartz_edge";

export interface WeaponDefinition {
  readonly id: WeaponId;
  readonly name: string;
  readonly attackStyle: WeaponAttackStyle;
  readonly damage: number;
  readonly range: number;
  readonly arcCos: number;
  readonly cooldownMs: number;
  readonly knockback: number;
  readonly swingColor: number;
  readonly description: string;
}

export const WEAPON_DEFINITIONS: Record<WeaponId, WeaponDefinition> = {
  ashwood_staff: {
    id: "ashwood_staff",
    name: "Ashwood Staff",
    attackStyle: "crush",
    damage: 18,
    range: 56,
    arcCos: 0.2,
    cooldownMs: 360,
    knockback: 145,
    swingColor: 0xe6cfa0,
    description:
      "A seasoned traveler's staff. Balanced overhead strike with steady recovery.",
  },
  creekstone_spear: {
    id: "creekstone_spear",
    name: "Creekstone Spear",
    attackStyle: "pierce",
    damage: 24,
    range: 78,
    arcCos: 0.62,
    cooldownMs: 290,
    knockback: 120,
    swingColor: 0xaed4d0,
    description:
      "Knapped creekstone lashed to ashwood. Fast forward thrust with long reach.",
  },
  bonebound_blade: {
    id: "bonebound_blade",
    name: "Bonebound Blade",
    attackStyle: "pierce",
    damage: 36,
    range: 64,
    arcCos: 0.25,
    cooldownMs: 420,
    knockback: 210,
    swingColor: 0xf2b57e,
    description:
      "A serrated curved blade bound in carved bone. Swift sword thrust with decisive impact.",
  },
  quartz_edge: {
    id: "quartz_edge",
    name: "Quartz Edge",
    attackStyle: "pierce",
    damage: 44,
    range: 72,
    arcCos: 0.2,
    cooldownMs: 360,
    knockback: 235,
    swingColor: 0x8fe0ff,
    description:
      "A crystal-honed longblade forged with River Quartz. Rapid sword lunge and wide strike.",
  },
};

export const STARTER_WEAPON_ID: WeaponId = "ashwood_staff";

export function getWeaponDefinition(weaponId: WeaponId): WeaponDefinition {
  return WEAPON_DEFINITIONS[weaponId];
}
