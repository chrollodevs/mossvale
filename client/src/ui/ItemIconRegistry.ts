import Phaser from "phaser";

import type { ItemId } from "../systems/ItemDefinitions";

const ICON_SIZE = 32;
const iconUrlCache = new Map<ItemId, string>();

interface SpriteSlice {
  readonly textureKey: string;
  readonly sx?: number;
  readonly sy?: number;
  readonly sw?: number;
  readonly sh?: number;
}

const ITEM_SPRITE_SLICES: Partial<Record<ItemId, SpriteSlice>> = {
  ashwood_staff: { textureKey: "weapon-ashwood_staff" },
  creekstone_spear: { textureKey: "weapon-creekstone_spear" },
  chainbreaker_maul: { textureKey: "weapon-chainbreaker_maul" },
  bonebound_blade: { textureKey: "weapon-bonebound_blade" },
  quartz_edge: { textureKey: "weapon-quartz_edge" },
  scrap_sword: { textureKey: "equipment-scrap-sword", sx: 0, sy: 0, sw: 32, sh: 32 },
  neon_katana: { textureKey: "equipment-neon-katana", sx: 0, sy: 0, sw: 32, sh: 32 },
  mecha_greatsword: { textureKey: "equipment-mecha-greatsword", sx: 0, sy: 0, sw: 32, sh: 32 },
  chainsaw_sword: { textureKey: "equipment-chainsaw-sword", sx: 0, sy: 0, sw: 32, sh: 32 },
  solar_blade: { textureKey: "equipment-solar-blade", sx: 0, sy: 0, sw: 32, sh: 32 },
  void_blade: { textureKey: "equipment-void-blade", sx: 0, sy: 0, sw: 32, sh: 32 },
  vibro_blade: { textureKey: "equipment-vibro-blade", sx: 0, sy: 0, sw: 32, sh: 32 },
  plasma_cleaver: { textureKey: "equipment-plasma-cleaver", sx: 0, sy: 0, sw: 32, sh: 32 },
  nature_cape: { textureKey: "equipment-nature-cape", sx: 0, sy: 0, sw: 32, sh: 32 },
  storm_cape: { textureKey: "equipment-storm-cape", sx: 0, sy: 0, sw: 32, sh: 32 },
  holy_cape: { textureKey: "equipment-holy-cape", sx: 0, sy: 0, sw: 32, sh: 32 },
  fire_cape: { textureKey: "equipment-fire-cape", sx: 0, sy: 0, sw: 32, sh: 32 },
  crimson_cowl: { textureKey: "equipment-crimson-cowl", sx: 0, sy: 0, sw: 32, sh: 32 },
  arcane_cape: { textureKey: "equipment-arcane-cape", sx: 0, sy: 0, sw: 32, sh: 32 },
  ice_cape: { textureKey: "equipment-ice-cape", sx: 0, sy: 0, sw: 32, sh: 32 },
  necro_cape: { textureKey: "equipment-necro-cape", sx: 0, sy: 0, sw: 32, sh: 32 },
  sorcerer_cape: { textureKey: "equipment-sorcerer-cape", sx: 0, sy: 0, sw: 32, sh: 32 },
  cleric_cape: { textureKey: "equipment-cleric-cape", sx: 0, sy: 0, sw: 32, sh: 32 },
  small_health_potion: { textureKey: "equipment-small-health-potion", sx: 0, sy: 0, sw: 32, sh: 32 },
  explorer_pick: { textureKey: "pack-weapons-wood", sx: 0, sy: 64, sw: 16, sh: 44 },
  bone_shard: { textureKey: "pack-weapons-bone", sx: 28, sy: 0, sw: 18, sh: 16 },
  creekstone: { textureKey: "pack-rock-grey" },
  creek_crystal: { textureKey: "pack-crystal-spire" },
  glowmoss: { textureKey: "mossvale-fern" },
  meadow_herb: { textureKey: "pack-fern-herb" },
  wildflower: { textureKey: "pack-purple-flower" },
  herbal_salve: { textureKey: "pack-esoteric", sx: 0, sy: 16, sw: 16, sh: 16 },
  warden_seal: { textureKey: "pack-esoteric", sx: 48, sy: 64, sw: 16, sh: 16 },
  waystone_charm: { textureKey: "pack-esoteric", sx: 0, sy: 64, sw: 16, sh: 16 },
  portable_workbench: { textureKey: "pack-workbench-station" },
  storage_chest: { textureKey: "storage-chest-closed" },
  raw_meat: { textureKey: "pack-meat", sx: 16, sy: 80, sw: 20, sh: 16 },
  tavern_roast: { textureKey: "pack-meat", sx: 30, sy: 62, sw: 24, sh: 20 },
  spiced_skewer: { textureKey: "pack-meat", sx: 0, sy: 44, sw: 16, sh: 20 },
  message_bottle: { textureKey: "lowharbor-collectibles", sx: 0, sy: 96, sw: 32, sh: 32 },
  sea_glass: { textureKey: "lowharbor-collectibles", sx: 32, sy: 96, sw: 32, sh: 32 },
};

const ANIMATED_ICON_SHEETS: Partial<Record<ItemId, { readonly textureKey: string; readonly frameCount: number }>> = {
  small_health_potion: { textureKey: "equipment-small-health-potion", frameCount: 8 },
};

function renderAnimationStripToDataUrl(
  scene: Phaser.Scene,
  textureKey: string,
  frameCount: number,
): string | null {
  if (!scene.textures.exists(textureKey)) return null;
  const source = scene.textures.get(textureKey).getSourceImage();
  if (!(source instanceof HTMLImageElement) && !(source instanceof HTMLCanvasElement)) return null;
  const canvas = document.createElement("canvas");
  canvas.width = ICON_SIZE * frameCount;
  canvas.height = ICON_SIZE;
  const ctx = canvas.getContext("2d");
  if (ctx === null) return null;
  ctx.imageSmoothingEnabled = false;
  for (let frame = 0; frame < frameCount; frame += 1) {
    ctx.drawImage(source, frame * ICON_SIZE, 0, ICON_SIZE, ICON_SIZE, frame * ICON_SIZE, 0, ICON_SIZE, ICON_SIZE);
  }
  return canvas.toDataURL("image/png");
}

function renderSliceToDataUrl(
  scene: Phaser.Scene,
  slice: SpriteSlice,
): string | null {
  if (!scene.textures.exists(slice.textureKey)) {
    return null;
  }
  const source = scene.textures.get(slice.textureKey).getSourceImage();
  if (!(source instanceof HTMLImageElement) && !(source instanceof HTMLCanvasElement)) {
    return null;
  }

  const sx = slice.sx ?? 0;
  const sy = slice.sy ?? 0;
  const sw = slice.sw ?? source.width;
  const sh = slice.sh ?? source.height;
  if (sw <= 0 || sh <= 0) {
    return null;
  }

  const canvas = document.createElement("canvas");
  canvas.width = ICON_SIZE;
  canvas.height = ICON_SIZE;
  const ctx = canvas.getContext("2d");
  if (ctx === null) {
    return null;
  }

  ctx.imageSmoothingEnabled = false;
  const pad = 3;
  const maxDim = ICON_SIZE - pad * 2;
  const scale = Math.min(maxDim / sw, maxDim / sh);
  const drawW = Math.max(1, Math.round(sw * scale));
  const drawH = Math.max(1, Math.round(sh * scale));
  const dx = Math.round((ICON_SIZE - drawW) / 2);
  const dy = Math.round((ICON_SIZE - drawH) / 2);

  ctx.drawImage(source, sx, sy, sw, sh, dx, dy, drawW, drawH);
  return canvas.toDataURL("image/png");
}

export function registerItemIcons(scene: Phaser.Scene): void {
  (Object.entries(ITEM_SPRITE_SLICES) as [ItemId, SpriteSlice][]).forEach(
    ([itemId, slice]) => {
      if (iconUrlCache.has(itemId)) {
        return;
      }
      const animation = ANIMATED_ICON_SHEETS[itemId];
      const url = animation === undefined
        ? renderSliceToDataUrl(scene, slice)
        : renderAnimationStripToDataUrl(scene, animation.textureKey, animation.frameCount);
      if (url !== null) {
        iconUrlCache.set(itemId, url);
      }
    },
  );
}

export function getItemIconUrl(itemId: ItemId): string | null {
  return iconUrlCache.get(itemId) ?? null;
}
