import type { WeaponId } from "./WeaponDefinitions";

export type ItemCategory =
  | "weapon"
  | "tool"
  | "healing"
  | "food"
  | "material"
  | "relic";

export const ITEM_CATEGORY_META: Record<
  ItemCategory,
  { readonly label: string; readonly badge: string }
> = {
  weapon: { label: "Weapon", badge: "⚔" },
  tool: { label: "Tool", badge: "⚒" },
  healing: { label: "Healing", badge: "✚" },
  food: { label: "Food", badge: "🍖" },
  material: { label: "Material", badge: "◆" },
  relic: { label: "Relic", badge: "✦" },
};

export const ITEM_DEFINITIONS = {
  glowmoss: {
    name: "Glowmoss",
    category: "material" as ItemCategory,
    description:
      "Luminous woodland moss used to brew salves and bind tools.",
    maxStack: 99,
    iconClass: "glowmoss",
  },
  creekstone: {
    name: "Creekstone",
    category: "material" as ItemCategory,
    description:
      "Dense river stone used to forge spears, blades, and field tools.",
    maxStack: 99,
    iconClass: "creekstone",
  },
  wildflower: {
    name: "Wildflower",
    category: "material" as ItemCategory,
    description:
      "Sunny meadow bloom used as a base ingredient for healing salves.",
    maxStack: 99,
    iconClass: "wildflower",
  },
  meadow_herb: {
    name: "Meadow Mint",
    category: "healing" as ItemCategory,
    description:
      "Fragrant medicinal leaf. Chew to restore 18 HP or season grilled meat.",
    maxStack: 99,
    iconClass: "glowmoss",
    healAmount: 18,
  },
  creek_crystal: {
    name: "River Quartz",
    category: "material" as ItemCategory,
    description:
      "Rare shimmering mineral crystal used to forge the Quartz Edge.",
    maxStack: 99,
    iconClass: "creek_crystal",
  },
  bone_shard: {
    name: "Bone Shard",
    category: "material" as ItemCategory,
    description:
      "Carved fragment dropped by Hollow skeletons; binds heavy weapons.",
    maxStack: 99,
    iconClass: "bone_shard",
  },
  warden_seal: {
    name: "Warden's Seal",
    category: "relic" as ItemCategory,
    description:
      "Ancient carved seal from the Ruin Warden; crafts the Waystone Charm.",
    maxStack: 10,
    iconClass: "warden_seal",
  },
  raw_meat: {
    name: "Hunter's Cut",
    category: "material" as ItemCategory,
    description:
      "Fresh meat from Whispering Hollow beasts. Grill at The Crooked Lantern.",
    maxStack: 20,
    iconClass: "raw_meat",
  },
  herbal_salve: {
    name: "Herbal Salve",
    category: "healing" as ItemCategory,
    description:
      "Woodland poultice brewed from herbs. Restores 45 HP (shortcut: Q).",
    maxStack: 20,
    iconClass: "herbal_salve",
    healAmount: 45,
  },
  tavern_roast: {
    name: "Tavern Roast",
    category: "food" as ItemCategory,
    description:
      "Savory seared meat cooked over tavern coals. Restores 80 HP.",
    maxStack: 20,
    iconClass: "tavern_roast",
    healAmount: 80,
  },
  spiced_skewer: {
    name: "Spiced Hunter Skewer",
    category: "food" as ItemCategory,
    description:
      "Herb-seasoned skewer grilled with Meadow Mint. Restores 105 HP.",
    maxStack: 20,
    iconClass: "tavern_roast",
    healAmount: 105,
  },
  portable_workbench: {
    name: "Field Workbench",
    category: "tool" as ItemCategory,
    description:
      "Folding crafting table. Open from your pack to brew healing salves anywhere.",
    maxStack: 1,
    iconClass: "portable_workbench",
  },
  explorer_pick: {
    name: "Ironwood Pickaxe",
    category: "tool" as ItemCategory,
    description:
      "Passive tool: grants +1 bonus stone or crystal when mining deposits.",
    maxStack: 1,
    iconClass: "explorer_pick",
  },
  waystone_charm: {
    name: "Waystone Charm",
    category: "relic" as ItemCategory,
    description:
      "Passive relic bound with the Warden's Seal. Raises max health to 130 HP.",
    maxStack: 1,
    iconClass: "warden_seal",
  },
  ashwood_staff: {
    name: "Ashwood Staff",
    category: "weapon" as ItemCategory,
    description:
      "Balanced traveler's staff (18 DMG). Reliable sweeping arc.",
    maxStack: 1,
    iconClass: "ashwood_staff",
    weaponId: "ashwood_staff" as WeaponId,
  },
  creekstone_spear: {
    name: "Creekstone Spear",
    category: "weapon" as ItemCategory,
    description:
      "Long-reach piercing spear (24 DMG). Fast forward thrust.",
    maxStack: 1,
    iconClass: "creekstone_spear",
    weaponId: "creekstone_spear" as WeaponId,
  },
  bonebound_blade: {
    name: "Bonebound Blade",
    category: "weapon" as ItemCategory,
    description:
      "Serrated curved bone sword (36 DMG). Wide sweeping slash.",
    maxStack: 1,
    iconClass: "bonebound_blade",
    weaponId: "bonebound_blade" as WeaponId,
  },
  quartz_edge: {
    name: "Quartz Edge",
    category: "weapon" as ItemCategory,
    description:
      "Crystal-honed longblade (44 DMG). Crisp reach and radiant slash.",
    maxStack: 1,
    iconClass: "quartz_edge",
    weaponId: "quartz_edge" as WeaponId,
  },
} as const;

export type ItemId = keyof typeof ITEM_DEFINITIONS;

export interface ItemDefinition {
  readonly name: string;
  readonly category: ItemCategory;
  readonly description: string;
  readonly maxStack: number;
  readonly iconClass: string;
  readonly weaponId?: WeaponId;
  readonly healAmount?: number;
}

export function getItemDefinition(itemId: ItemId): ItemDefinition {
  return ITEM_DEFINITIONS[itemId];
}
