export type WeaponAttackStyle = "slice" | "pierce" | "crush";
export type WeaponChoreography =
  | "sweep"
  | "thrust"
  | "overhead"
  | "quick-sweep"
  | "saw-rush"
  | "solar-sweep"
  | "void-crosscut"
  | "vibro-thrust"
  | "cleave";

export type WeaponAbilityStyle =
  | "staff-focus"
  | "creekline-thrust"
  | "bone-rend"
  | "quartz-flare"
  | "chainbreak"
  | "scrap-rush"
  | "neon-crossflash"
  | "mecha-groundbreaker"
  | "ripping-advance"
  | "solar-ring"
  | "gravefold"
  | "resonance-pin"
  | "greenline-cleave";

export interface WeaponAbility {
  readonly name: string;
  readonly style: WeaponAbilityStyle;
  readonly cooldownMs: number;
  readonly damage: number;
  readonly range: number;
  readonly radius?: number;
  readonly knockback: number;
  readonly runeAnimation?: string;
}

export type WeaponId =
  | "ashwood_staff"
  | "creekstone_spear"
  | "bonebound_blade"
  | "quartz_edge"
  | "chainbreaker_maul"
  | "scrap_sword"
  | "neon_katana"
  | "mecha_greatsword"
  | "chainsaw_sword"
  | "solar_blade"
  | "void_blade"
  | "vibro_blade"
  | "plasma_cleaver";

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
  readonly impactRadius?: number;
  /** Texture key for the held pixel-art weapon layer, when a matching asset exists. */
  readonly heldTextureKey?: string;
  /** Weapon artwork pivot, normalized to its sprite frame and placed at the grip. */
  readonly heldGrip?: { readonly x: number; readonly y: number };
  /** Corrects the source artwork's angle so its blade points along the facing direction. */
  readonly heldAngleOffset?: number;
  /** Per-frame timing from the pack README; only visible during an attack. */
  readonly frameDurationsMs?: readonly number[];
  /** Animation profile keeps visual choreography distinct from hit geometry. */
  readonly choreography: WeaponChoreography;
  readonly startupMs: number;
  readonly activeMs: number;
  readonly presentationMs: number;
  readonly stagger: number;
  readonly movementScale: number;
  readonly ability: WeaponAbility;
}

export const WEAPON_DEFINITIONS: Record<WeaponId, WeaponDefinition> = {
  ashwood_staff: {
    id: "ashwood_staff",
    name: "Ashwood Staff",
    attackStyle: "crush",
    damage: 18,
    range: 58,
    arcCos: 0.2,
    cooldownMs: 360,
    knockback: 145,
    swingColor: 0xe6cfa0,
    heldTextureKey: "weapon-ashwood_staff-outline",
    heldGrip: { x: 0.5, y: 0.9 },
    description:
      "A seasoned traveler's staff. Balanced sweeping arc with steady recovery.",
    choreography: "sweep",
    startupMs: 95,
    activeMs: 105,
    stagger: 0.5,
    movementScale: 0.55,
    presentationMs: 310,
    ability: { name: "Wayfarer's Sweep", style: "staff-focus", cooldownMs: 6400, damage: 34, range: 72, knockback: 190 },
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
    heldTextureKey: "weapon-creekstone_spear-outline",
    heldGrip: { x: 0.5, y: 0.92 },
    description:
      "Knapped creekstone lashed to ashwood. Fast forward thrust with long reach.",
    choreography: "thrust",
    startupMs: 55,
    activeMs: 80,
    stagger: 0.45,
    movementScale: 0.75,
    presentationMs: 240,
    ability: { name: "Creekline Thrust", style: "creekline-thrust", cooldownMs: 5800, damage: 40, range: 104, knockback: 220 },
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
    heldTextureKey: "weapon-bonebound_blade-outline",
    heldGrip: { x: 0.5, y: 0.9 },
    description:
      "A serrated curved blade bound in carved bone. Wide sweeping slash with decisive impact.",
    choreography: "sweep",
    startupMs: 90,
    activeMs: 100,
    stagger: 0.85,
    movementScale: 0.45,
    presentationMs: 335,
    ability: { name: "Ribcutter", style: "bone-rend", cooldownMs: 6700, damage: 52, range: 78, knockback: 275 },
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
    heldTextureKey: "weapon-quartz_edge-outline",
    heldGrip: { x: 0.5, y: 0.9 },
    description:
      "A crystal-honed longblade forged with River Quartz. Swift sweeping slash and crisp reach.",
    choreography: "quick-sweep",
    startupMs: 50,
    activeMs: 85,
    stagger: 0.6,
    movementScale: 0.8,
    presentationMs: 245,
    ability: { name: "Quartz Flare", style: "quartz-flare", cooldownMs: 6500, damage: 58, range: 90, knockback: 250 },
  },
  chainbreaker_maul: {
    id: "chainbreaker_maul",
    name: "Siltglass Maul",
    attackStyle: "crush",
    damage: 30,
    range: 62,
    arcCos: 0.18,
    cooldownMs: 560,
    knockback: 365,
    swingColor: 0xd7c9b2,
    impactRadius: 34,
    heldTextureKey: "weapon-chainbreaker_maul-outline",
    heldGrip: { x: 0.5, y: 0.9 },
    description:
      "A deliberate counterweight hammer. Its broad, slower blow staggers enemies with a hard stone impact.",
    choreography: "overhead",
    startupMs: 180,
    activeMs: 130,
    stagger: 1.35,
    movementScale: 0.25,
    presentationMs: 470,
    ability: { name: "Chainbreak", style: "chainbreak", cooldownMs: 8500, damage: 66, range: 76, radius: 42, knockback: 440 },
  },
  scrap_sword: {
    id: "scrap_sword",
    name: "Scrap Sword",
    attackStyle: "slice",
    damage: 25,
    range: 64,
    arcCos: 0.22,
    cooldownMs: 300,
    knockback: 130,
    swingColor: 0xd2b77e,
    heldTextureKey: "equipment-scrap-sword-outline",
    heldGrip: { x: 0.78, y: 0.8 },
    heldAngleOffset: Math.PI / 4,
    description:
      "A balanced reclaimed blade. Its quick, compact cut recovers sooner than the heavier forged swords.",
    choreography: "sweep",
    startupMs: 45,
    activeMs: 75,
    stagger: 0.35,
    movementScale: 0.85,
    presentationMs: 255,
    frameDurationsMs: Array<number>(24).fill(110),
    ability: { name: "Scrap Rush", style: "scrap-rush", cooldownMs: 6900, damage: 48, range: 82, knockback: 235 },
  },
  neon_katana: {
    id: "neon_katana",
    name: "Neon Katana",
    attackStyle: "slice",
    damage: 38,
    range: 68,
    arcCos: 0.3,
    cooldownMs: 230,
    knockback: 115,
    swingColor: 0x8af0ff,
    description: "A narrow luminous blade made for clean, fast cuts and quick recovery. Its mastery strike releases a precise crossing flash.",
    heldTextureKey: "equipment-neon-katana-outline",
    heldGrip: { x: 0.78, y: 0.8 },
    heldAngleOffset: Math.PI / 4,
    choreography: "quick-sweep",
    startupMs: 42,
    activeMs: 66,
    presentationMs: 215,
    stagger: 0.35,
    movementScale: 0.88,
    frameDurationsMs: [220, 110, 110, 110, 110, 110, 110, 110, 220, 110, 220, 110, 110, 110, 110, 110, 110, 110, 220, 110],
    ability: { name: "Neon Crossflash", style: "neon-crossflash", cooldownMs: 7600, damage: 100, range: 92, knockback: 210, runeAnimation: "equipment-rune-arcane-pulse" },
  },
  mecha_greatsword: {
    id: "mecha_greatsword",
    name: "Mecha Greatsword",
    attackStyle: "crush",
    damage: 46,
    range: 80,
    arcCos: -0.05,
    cooldownMs: 560,
    knockback: 320,
    swingColor: 0xd8d7db,
    impactRadius: 30,
    description: "An immense mechanism-backed blade; slow to commit, difficult to ignore.",
    heldTextureKey: "equipment-mecha-greatsword-outline",
    heldGrip: { x: 0.5, y: 0.9 },
    choreography: "overhead",
    startupMs: 205,
    activeMs: 140,
    presentationMs: 445,
    stagger: 1.2,
    movementScale: 0.2,
    frameDurationsMs: [440, ...Array<number>(20).fill(110)],
    ability: { name: "Mecha Groundbreaker", style: "mecha-groundbreaker", cooldownMs: 9300, damage: 82, range: 80, radius: 50, knockback: 510, runeAnimation: "equipment-rune-quake-pulse" },
  },
  chainsaw_sword: {
    id: "chainsaw_sword",
    name: "Chainsaw Sword",
    attackStyle: "slice",
    damage: 31,
    range: 61,
    arcCos: 0.18,
    cooldownMs: 375,
    knockback: 160,
    swingColor: 0xe89b43,
    description: "A toothed, motor-driven sword that rewards an aggressive close-in rush.",
    heldTextureKey: "equipment-chainsaw-sword-outline",
    heldGrip: { x: 0.78, y: 0.8 },
    heldAngleOffset: Math.PI / 4,
    choreography: "saw-rush",
    startupMs: 72,
    activeMs: 130,
    presentationMs: 330,
    stagger: 0.62,
    movementScale: 0.66,
    frameDurationsMs: Array<number>(24).fill(110),
    ability: { name: "Ripping Advance", style: "ripping-advance", cooldownMs: 7900, damage: 76, range: 92, knockback: 290, runeAnimation: "equipment-rune-cinder-pulse" },
  },
  solar_blade: {
    id: "solar_blade",
    name: "Solar Blade",
    attackStyle: "slice",
    damage: 40,
    range: 72,
    arcCos: 0.12,
    cooldownMs: 355,
    knockback: 175,
    swingColor: 0xffca5c,
    description: "A steady amber edge whose measured arc leaves room to recover.",
    heldTextureKey: "equipment-solar-blade-outline",
    heldGrip: { x: 0.18, y: 0.5 },
    heldAngleOffset: -Math.PI / 2,
    choreography: "solar-sweep",
    startupMs: 88,
    activeMs: 105,
    presentationMs: 295,
    stagger: 0.65,
    movementScale: 0.52,
    frameDurationsMs: Array<number>(24).fill(110),
    ability: { name: "Solar Ring", style: "solar-ring", cooldownMs: 8800, damage: 74, range: 98, radius: 62, knockback: 240, runeAnimation: "equipment-rune-sun-pulse" },
  },
  void_blade: {
    id: "void_blade",
    name: "Void Blade",
    attackStyle: "slice",
    damage: 46,
    range: 70,
    arcCos: 0.16,
    cooldownMs: 440,
    knockback: 205,
    swingColor: 0xb189ff,
    description: "An uncanny violet blade with a deliberate crossing cut and strong stagger.",
    heldTextureKey: "equipment-void-blade-outline",
    heldGrip: { x: 0.78, y: 0.8 },
    heldAngleOffset: Math.PI / 4,
    choreography: "void-crosscut",
    startupMs: 115,
    activeMs: 112,
    presentationMs: 345,
    stagger: 0.92,
    movementScale: 0.42,
    frameDurationsMs: Array<number>(24).fill(110),
    ability: { name: "Gravefold", style: "gravefold", cooldownMs: 9200, damage: 78, range: 110, radius: 90, knockback: 135, runeAnimation: "equipment-rune-shadow-pulse" },
  },
  vibro_blade: {
    id: "vibro_blade",
    name: "Vibro Blade",
    attackStyle: "pierce",
    damage: 32,
    range: 85,
    arcCos: 0.68,
    cooldownMs: 310,
    knockback: 125,
    swingColor: 0x68e5e2,
    description: "A slim blue blade that favors a precise, long-reach vibrating thrust.",
    heldTextureKey: "equipment-vibro-blade-outline",
    heldGrip: { x: 0.78, y: 0.8 },
    heldAngleOffset: Math.PI / 4,
    choreography: "vibro-thrust",
    startupMs: 65,
    activeMs: 88,
    presentationMs: 260,
    stagger: 0.5,
    movementScale: 0.7,
    frameDurationsMs: Array<number>(24).fill(110),
    ability: { name: "Resonance Pin", style: "resonance-pin", cooldownMs: 7000, damage: 68, range: 116, knockback: 190, runeAnimation: "equipment-rune-lightning-pulse" },
  },
  plasma_cleaver: {
    id: "plasma_cleaver",
    name: "Plasma Cleaver",
    attackStyle: "crush",
    damage: 47,
    range: 67,
    arcCos: -0.08,
    cooldownMs: 500,
    knockback: 285,
    swingColor: 0x9be85d,
    impactRadius: 24,
    description: "A broad green cutting edge with a committed cleaving finish.",
    heldTextureKey: "equipment-plasma-cleaver-outline",
    heldGrip: { x: 0.78, y: 0.8 },
    heldAngleOffset: Math.PI / 4,
    choreography: "cleave",
    startupMs: 170,
    activeMs: 125,
    presentationMs: 395,
    stagger: 1.05,
    movementScale: 0.28,
    frameDurationsMs: Array<number>(24).fill(110),
    ability: { name: "Greenline Cleave", style: "greenline-cleave", cooldownMs: 8900, damage: 80, range: 88, radius: 44, knockback: 380, runeAnimation: "equipment-rune-cinder-pulse" },
  },
};

export const STARTER_WEAPON_ID: WeaponId = "ashwood_staff";

export function getWeaponDefinition(weaponId: WeaponId): WeaponDefinition {
  return WEAPON_DEFINITIONS[weaponId];
}
