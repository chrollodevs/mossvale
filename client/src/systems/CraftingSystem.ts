import { Inventory } from "./Inventory";
import { getItemDefinition, type ItemId } from "./ItemDefinitions";
import type { ChapterEvent } from "./StoryChapter";

export interface CraftingIngredient {
  readonly itemId: ItemId;
  readonly quantity: number;
}

export interface CraftingRecipe {
  readonly id: string;
  readonly resultItemId: ItemId;
  readonly resultQuantity: number;
  readonly ingredients: readonly CraftingIngredient[];
  readonly summary: string;
  readonly fieldCraftable?: boolean;
  readonly barbecueOnly?: boolean;
  readonly requiresEvent?: ChapterEvent;
}

export const WORKSHOP_RECIPES: readonly CraftingRecipe[] = [
  {
    id: "craft-herbal-salve",
    resultItemId: "herbal_salve",
    resultQuantity: 1,
    ingredients: [
      { itemId: "wildflower", quantity: 2 },
      { itemId: "glowmoss", quantity: 1 },
    ],
    summary: "Restores 45 HP when used from your pack or with Q.",
    fieldCraftable: true,
  },
  {
    id: "craft-mint-salve",
    resultItemId: "herbal_salve",
    resultQuantity: 1,
    ingredients: [
      { itemId: "meadow_herb", quantity: 2 },
      { itemId: "wildflower", quantity: 1 },
    ],
    summary: "Field-brewed salve from Meadow Mint & Wildflowers (restores 45 HP).",
    fieldCraftable: true,
  },
  {
    id: "craft-portable-workbench",
    resultItemId: "portable_workbench",
    resultQuantity: 1,
    ingredients: [
      { itemId: "creekstone", quantity: 2 },
      { itemId: "wildflower", quantity: 1 },
    ],
    summary: "Folding field table: brew healing salves anywhere from your Field Pack.",
  },
  {
    id: "craft-trail-chest",
    resultItemId: "storage_chest",
    resultQuantity: 1,
    ingredients: [
      { itemId: "creekstone", quantity: 5 },
      { itemId: "bone_shard", quantity: 2 },
    ],
    summary: "Place a private 24-slot chest on clear ground. Its contents persist in your save.",
  },
  {
    id: "craft-explorer-pick",
    resultItemId: "explorer_pick",
    resultQuantity: 1,
    ingredients: [
      { itemId: "creekstone", quantity: 2 },
      { itemId: "bone_shard", quantity: 1 },
    ],
    summary: "Passive tool: +1 bonus stone or crystal when mining deposits.",
  },
  {
    id: "craft-creekstone-spear",
    resultItemId: "creekstone_spear",
    resultQuantity: 1,
    ingredients: [
      { itemId: "creekstone", quantity: 3 },
      { itemId: "glowmoss", quantity: 2 },
    ],
    summary: "Long-reach piercing spear (24 DMG, fast thrust).",
  },
  {
    id: "craft-bonebound-blade",
    resultItemId: "bonebound_blade",
    resultQuantity: 1,
    ingredients: [
      { itemId: "bone_shard", quantity: 3 },
      { itemId: "creekstone", quantity: 3 },
    ],
    summary: "Serrated curved bone blade (36 DMG, wide sweeping slash).",
  },
  {
    id: "craft-quartz-edge",
    resultItemId: "quartz_edge",
    resultQuantity: 1,
    ingredients: [
      { itemId: "creek_crystal", quantity: 2 },
      { itemId: "bone_shard", quantity: 2 },
      { itemId: "creekstone", quantity: 2 },
    ],
    summary: "Crystal-honed longblade (44 DMG, swift sweeping slash).",
  },
  {
    id: "craft-chainbreaker-maul",
    resultItemId: "chainbreaker_maul",
    resultQuantity: 1,
    ingredients: [
      { itemId: "counterweight_shard", quantity: 1 },
      { itemId: "bone_shard", quantity: 3 },
      { itemId: "creekstone", quantity: 4 },
    ],
    summary: "Slow 30 DMG crush with heavy knockback. Uses the Crush attack animation.",
  },
  {
    id: "craft-waystone-charm",
    resultItemId: "waystone_charm",
    resultQuantity: 1,
    ingredients: [
      { itemId: "warden_seal", quantity: 1 },
      { itemId: "glowmoss", quantity: 2 },
      { itemId: "bone_shard", quantity: 2 },
    ],
    summary: "Passive relic: raises max health to 130 HP.",
  },
  {
    id: "craft-small-health-potion",
    resultItemId: "small_health_potion",
    resultQuantity: 1,
    ingredients: [
      { itemId: "meadow_herb", quantity: 1 },
      { itemId: "glowmoss", quantity: 1 },
    ],
    summary: "A quick field tonic. Restores 30 HP.",
    fieldCraftable: true,
    requiresEvent: "met-bram",
  },
  {
    id: "craft-neon-katana",
    resultItemId: "neon_katana",
    resultQuantity: 1,
    ingredients: [
      { itemId: "sea_glass", quantity: 2 },
      { itemId: "creekstone", quantity: 2 },
    ],
    summary: "A fast, precise blade recipe Bram shares after the harbor warning is restored.",
    requiresEvent: "rang-lowharbor-bell",
  },
  {
    id: "craft-mecha-greatsword",
    resultItemId: "mecha_greatsword",
    resultQuantity: 1,
    ingredients: [
      { itemId: "creekstone", quantity: 5 },
      { itemId: "bone_shard", quantity: 2 },
    ],
    summary: "A heavy overhead blade recipe, unlocked after the Echoing Cairn sentinel falls.",
    requiresEvent: "defeated-counterweight-sentinel",
  },
  {
    id: "craft-chainsaw-sword",
    resultItemId: "chainsaw_sword",
    resultQuantity: 1,
    ingredients: [
      { itemId: "creekstone", quantity: 4 },
      { itemId: "bone_shard", quantity: 3 },
    ],
    summary: "A toothed close-range sword design Bram teaches once the Hollow route is clear.",
    requiresEvent: "defeated-hollow-chief",
  },
  {
    id: "craft-solar-blade",
    resultItemId: "solar_blade",
    resultQuantity: 1,
    ingredients: [
      { itemId: "sea_glass", quantity: 3 },
      { itemId: "creek_crystal", quantity: 1 },
    ],
    summary: "A measured amber blade built from ordinary sea glass and river crystal; the lens remains untouched.",
    requiresEvent: "restored-windglass-lens",
  },
  {
    id: "craft-void-blade",
    resultItemId: "void_blade",
    resultQuantity: 1,
    ingredients: [
      { itemId: "bone_shard", quantity: 4 },
      { itemId: "glowmoss", quantity: 2 },
    ],
    summary: "A crossing-cut blade recipe Bram only trusts you with after the Ashen Ossuary is quiet.",
    requiresEvent: "defeated-necromancer",
  },
  {
    id: "craft-vibro-blade",
    resultItemId: "vibro_blade",
    resultQuantity: 1,
    ingredients: [
      { itemId: "sea_glass", quantity: 2 },
      { itemId: "creek_crystal", quantity: 1 },
    ],
    summary: "A narrow, long-reach thrust pattern unlocked after the cold-kiln guardian is defeated.",
    requiresEvent: "defeated-glasshouse-guardian",
  },
  {
    id: "craft-plasma-cleaver",
    resultItemId: "plasma_cleaver",
    resultQuantity: 1,
    ingredients: [
      { itemId: "creekstone", quantity: 3 },
      { itemId: "creek_crystal", quantity: 1 },
      { itemId: "bone_shard", quantity: 2 },
    ],
    summary: "A broad cleaver pattern Bram releases after the north breakwater is safe.",
    requiresEvent: "defeated-breakwater-guardian",
  },
  {
    id: "cook-tavern-roast",
    resultItemId: "tavern_roast",
    resultQuantity: 1,
    ingredients: [{ itemId: "raw_meat", quantity: 1 }],
    summary: "Seared over The Crooked Lantern coals. Restores 80 HP.",
    barbecueOnly: true,
  },
  {
    id: "cook-spiced-skewer",
    resultItemId: "spiced_skewer",
    resultQuantity: 1,
    ingredients: [
      { itemId: "raw_meat", quantity: 1 },
      { itemId: "meadow_herb", quantity: 1 },
    ],
    summary: "Herb-seasoned skewer grilled with Meadow Mint. Restores 105 HP.",
    barbecueOnly: true,
  },
];

export type CraftResult =
  | { readonly ok: true; readonly recipe: CraftingRecipe }
  | {
      readonly ok: false;
      readonly reason: "unknown_recipe" | "locked" | "missing_ingredients" | "inventory_full";
    };

export function getItemCount(inventory: Inventory, itemId: ItemId): number {
  return inventory
    .getSnapshot()
    .stacks.reduce(
      (total, stack) => total + (stack.itemId === itemId ? stack.quantity : 0),
      0,
    );
}

export function canCraftRecipe(
  inventory: Inventory,
  recipe: CraftingRecipe,
): boolean {
  const hasIngredients = recipe.ingredients.every(
    (ingredient) => getItemCount(inventory, ingredient.itemId) >= ingredient.quantity,
  );
  if (!hasIngredients) {
    return false;
  }

  return inventory.canAdd(recipe.resultItemId, recipe.resultQuantity);
}

export function craftRecipe(
  inventory: Inventory,
  recipeId: string,
  hasEvent?: (event: ChapterEvent) => boolean,
): CraftResult {
  const recipe = WORKSHOP_RECIPES.find((candidate) => candidate.id === recipeId);
  if (recipe === undefined) {
    return { ok: false, reason: "unknown_recipe" };
  }
  if (recipe.requiresEvent !== undefined && (hasEvent === undefined || !hasEvent(recipe.requiresEvent))) {
    return { ok: false, reason: "locked" };
  }

  const hasIngredients = recipe.ingredients.every(
    (ingredient) => getItemCount(inventory, ingredient.itemId) >= ingredient.quantity,
  );
  if (!hasIngredients) {
    return { ok: false, reason: "missing_ingredients" };
  }

  // Verify space after removing ingredients by simulating on a temporary inventory.
  const simulation = new Inventory(inventory.capacity);
  for (const stack of inventory.getSnapshot().stacks) {
    simulation.add(stack.itemId, stack.quantity);
  }
  for (const ingredient of recipe.ingredients) {
    simulation.remove(ingredient.itemId, ingredient.quantity);
  }
  if (!simulation.canAdd(recipe.resultItemId, recipe.resultQuantity)) {
    return { ok: false, reason: "inventory_full" };
  }

  for (const ingredient of recipe.ingredients) {
    const removed = inventory.remove(ingredient.itemId, ingredient.quantity);
    if (!removed.ok) {
      throw new Error(
        `Unexpected inventory removal failure for ${getItemDefinition(ingredient.itemId).name}.`,
      );
    }
  }

  const added = inventory.add(recipe.resultItemId, recipe.resultQuantity);
  if (!added.ok) {
    throw new Error(
      `Unexpected inventory add failure for ${getItemDefinition(recipe.resultItemId).name}.`,
    );
  }

  return { ok: true, recipe };
}
