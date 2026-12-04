import type { WeaponId } from "./WeaponDefinitions";
import type { CapeId } from "./CosmeticDefinitions";

export type ItemCategory =
  | "weapon"
  | "tool"
  | "healing"
  | "food"
  | "material"
  | "relic"
  | "cosmetic";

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
  cosmetic: { label: "Cosmetic", badge: "❋" },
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
    category: "cosmetic" as ItemCategory,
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
  storage_chest: {
    name: "Trail Chest",
    category: "tool" as ItemCategory,
    description:
      "A sturdy ironbound chest. Place it on clear ground to keep a private stash that persists with your save.",
    maxStack: 1,
    iconClass: "storage_chest",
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
    category: "cosmetic" as ItemCategory,
    description:
      "Passive relic bound with the Warden's Seal. Raises max health to 130 HP.",
    maxStack: 1,
    iconClass: "warden_seal",
  },
  nature_cape: {
    name: "Nature Cape",
    category: "cosmetic" as ItemCategory,
    description: "A leaf-dark animated cape, woven for the long walks between Mossvale's gardens and trails. Cosmetic equipment.",
    maxStack: 1,
    iconClass: "nature_cape",
    capeId: "nature_cape" as const,
  },
  storm_cape: {
    name: "Storm Cape",
    category: "cosmetic" as ItemCategory,
    description: "A tide-colored traveling cape whose panels stir like a change in the wind. Cosmetic equipment.",
    maxStack: 1,
    iconClass: "storm_cape",
    capeId: "storm_cape" as const,
  },
  holy_cape: { name: "Holy Cape", category: "cosmetic" as ItemCategory, description: "A radiant mantle animated with warm, steady light.", maxStack: 1, iconClass: "holy_cape", capeId: "holy_cape" as const },
  fire_cape: { name: "Fire Cape", category: "cosmetic" as ItemCategory, description: "A bright ember-colored cape that flickers with a lively flame.", maxStack: 1, iconClass: "fire_cape", capeId: "fire_cape" as const },
  crimson_cowl: { name: "Crimson Cowl", category: "cosmetic" as ItemCategory, description: "A deep red hood and cowl with a quick, tidy silhouette.", maxStack: 1, iconClass: "crimson_cowl", capeId: "crimson_cowl" as const },
  arcane_cape: { name: "Arcane Cape", category: "cosmetic" as ItemCategory, description: "A violet, rune-lit mantle with a slow pulse of magic.", maxStack: 1, iconClass: "arcane_cape", capeId: "arcane_cape" as const },
  ice_cape: { name: "Ice Cape", category: "cosmetic" as ItemCategory, description: "A pale, crystalline cape whose light shifts like frost.", maxStack: 1, iconClass: "ice_cape", capeId: "ice_cape" as const },
  necro_cape: { name: "Necro Cape", category: "cosmetic" as ItemCategory, description: "A shadowed, bone-trimmed cape with a faint spectral flicker.", maxStack: 1, iconClass: "necro_cape", capeId: "necro_cape" as const },
  sorcerer_cape: { name: "Sorcerer Cape", category: "cosmetic" as ItemCategory, description: "A richly colored mantle that gathers and releases a magical glow.", maxStack: 1, iconClass: "sorcerer_cape", capeId: "sorcerer_cape" as const },
  cleric_cape: { name: "Cleric Cape", category: "cosmetic" as ItemCategory, description: "A calm ivory-and-gold mantle, stitched for a steady hand.", maxStack: 1, iconClass: "cleric_cape", capeId: "cleric_cape" as const },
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
  counterweight_shard: {
    name: "Counterweight Shard",
    category: "material" as ItemCategory,
    description:
      "A brass-bound sliver from the Siltglass chain socket. Its notch matches Ivo's old survey marks.",
    maxStack: 5,
    iconClass: "counterweight_shard",
  },
  message_bottle: {
    name: "Message in a Bottle",
    category: "relic" as ItemCategory,
    description: "A salt-stiff note found on Lowharbor's shore. Its sailor followed the old warning bell home through a gale.",
    maxStack: 10,
    iconClass: "message_bottle",
  },
  sea_glass: {
    name: "Sea Glass",
    category: "material" as ItemCategory,
    description: "A smooth green glass shard worn soft by the tide. Lowharbor's glasskeepers prize its clear color.",
    maxStack: 99,
    iconClass: "sea_glass",
  },
  chainbreaker_maul: {
    name: "Siltglass Maul",
    category: "weapon" as ItemCategory,
    description:
      "A deliberate 30 DMG crush with extra reach and heavy knockback.",
    maxStack: 1,
    iconClass: "chainbreaker_maul",
    weaponId: "chainbreaker_maul" as WeaponId,
  },
  scrap_sword: {
    name: "Scrap Sword",
    category: "weapon" as ItemCategory,
    description: "A quick, balanced reclaimed blade with a short recovery. Weapon skill G: Scrap Rush.",
    maxStack: 1,
    iconClass: "scrap_sword",
    weaponId: "scrap_sword" as WeaponId,
  },
  neon_katana: {
    name: "Neon Katana",
    category: "weapon" as ItemCategory,
    description: "Fast luminous cuts, light commitment, and an exceptionally quick recovery. Weapon skill G: Neon Crossflash.",
    maxStack: 1,
    iconClass: "neon_katana",
    weaponId: "neon_katana" as WeaponId,
  },
  mecha_greatsword: {
    name: "Mecha Greatsword",
    category: "weapon" as ItemCategory,
    description: "A deliberate overhead blow with long reach, strong stagger, and heavy recovery. Weapon skill G: Mecha Groundbreaker.",
    maxStack: 1,
    iconClass: "mecha_greatsword",
    weaponId: "mecha_greatsword" as WeaponId,
  },
  chainsaw_sword: {
    name: "Chainsaw Sword",
    category: "weapon" as ItemCategory,
    description: "An aggressive close-in rush with steady damage and a forceful interruption. Weapon skill G: Ripping Advance.",
    maxStack: 1,
    iconClass: "chainsaw_sword",
    weaponId: "chainsaw_sword" as WeaponId,
  },
  solar_blade: {
    name: "Solar Blade",
    category: "weapon" as ItemCategory,
    description: "A measured arc with dependable range and a restrained amber impact. Weapon skill G: Solar Ring.",
    maxStack: 1,
    iconClass: "solar_blade",
    weaponId: "solar_blade" as WeaponId,
  },
  void_blade: {
    name: "Void Blade",
    category: "weapon" as ItemCategory,
    description: "A slow crossing cut with unusual reach and a forceful stagger. Weapon skill G: Gravefold.",
    maxStack: 1,
    iconClass: "void_blade",
    weaponId: "void_blade" as WeaponId,
  },
  vibro_blade: {
    name: "Vibro Blade",
    category: "weapon" as ItemCategory,
    description: "A precise long-reach thrust with a narrow attack line and quick recovery. Weapon skill G: Resonance Pin.",
    maxStack: 1,
    iconClass: "vibro_blade",
    weaponId: "vibro_blade" as WeaponId,
  },
  plasma_cleaver: {
    name: "Plasma Cleaver",
    category: "weapon" as ItemCategory,
    description: "A broad cleaving strike with a committed wind-up and heavy contact. Weapon skill G: Greenline Cleave.",
    maxStack: 1,
    iconClass: "plasma_cleaver",
    weaponId: "plasma_cleaver" as WeaponId,
  },
  small_health_potion: {
    name: "Small Health Potion",
    category: "healing" as ItemCategory,
    description: "A gently fizzing red tonic. Restores 30 HP.",
    maxStack: 20,
    iconClass: "small_health_potion",
    healAmount: 30,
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
  readonly capeId?: CapeId;
  readonly healAmount?: number;
}

export function getItemDefinition(itemId: ItemId): ItemDefinition {
  return ITEM_DEFINITIONS[itemId];
}
