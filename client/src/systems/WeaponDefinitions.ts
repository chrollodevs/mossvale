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
    attackStyle: "slice",
    damage: 18,
    range: 58,
    arcCos: 0.2,
    cooldownMs: 360,
    knockback: 145,
    swingColor: 0xe6cfa0,
    description:
      "A seasoned traveler's staff. Balanced sweeping arc with steady recovery.",
  },
  creekstone_spear: {
    id: "creekstone_spear",
    name: "Creekstone Spear",
    attackStyle: "pierce",
    damage: 24,
    range: 80,
    arcCos: 0.62,
    cooldownMs: 280,
    knockback: 120,
    swingColor: 0xaed4d0,
    description:
      "Knapped creekstone lashed to ashwood. Fast forward thrust with long reach.",
  },
  bonebound_blade: {
    id: "bonebound_blade",
    name: "Bonebound Blade",
    attackStyle: "slice",
    damage: 36,
    range: 66,
    arcCos: 0.15,
    cooldownMs: 410,
    knockback: 210,
    swingColor: 0xf2b57e,
    description:
      "A serrated curved blade bound in carved bone. Wide sweeping slash with decisive impact.",
  },
  quartz_edge: {
    id: "quartz_edge",
    name: "Quartz Edge",
    attackStyle: "slice",
    damage: 44,
    range: 74,
    arcCos: 0.1,
    cooldownMs: 340,
    knockback: 235,
    swingColor: 0x8fe0ff,
    description:
      "A crystal-honed longblade forged with River Quartz. Swift sweeping slash and crisp reach.",
  },
};

export const STARTER_WEAPON_ID: WeaponId = "ashwood_staff";

export function getWeaponDefinition(weaponId: WeaponId): WeaponDefinition {
  return WEAPON_DEFINITIONS[weaponId];
}
