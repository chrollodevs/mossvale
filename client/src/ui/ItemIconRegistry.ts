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

const ITEM_SPRITE_SLICES: Record<ItemId, SpriteSlice> = {
  ashwood_staff: { textureKey: "weapon-ashwood_staff" },
  creekstone_spear: { textureKey: "weapon-creekstone_spear" },
  bonebound_blade: { textureKey: "weapon-bonebound_blade" },
  quartz_edge: { textureKey: "weapon-quartz_edge" },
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
  raw_meat: { textureKey: "pack-meat", sx: 16, sy: 80, sw: 20, sh: 16 },
  tavern_roast: { textureKey: "pack-meat", sx: 30, sy: 62, sw: 24, sh: 20 },
  spiced_skewer: { textureKey: "pack-meat", sx: 0, sy: 44, sw: 16, sh: 20 },
};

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
      const url = renderSliceToDataUrl(scene, slice);
      if (url !== null) {
        iconUrlCache.set(itemId, url);
      }
    },
  );
}

export function getItemIconUrl(itemId: ItemId): string | null {
  return iconUrlCache.get(itemId) ?? null;
}
