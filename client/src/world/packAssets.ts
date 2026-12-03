import Phaser from "phaser";

const PACK_ASSETS = {
  // Skeleton Crew Mobs
  "skeleton-base-idle": {
    url: new URL(
      "../../../Pixel Crawler - Free Pack/Entities/Mobs/Skeleton Crew/Skeleton - Base/Idle/Idle-Sheet.png",
      import.meta.url,
    ).href,
    frameWidth: 32,
    frameHeight: 32,
  },
  "skeleton-base-run": {
    url: new URL(
      "../../../Pixel Crawler - Free Pack/Entities/Mobs/Skeleton Crew/Skeleton - Base/Run/Run-Sheet.png",
      import.meta.url,
    ).href,
    frameWidth: 64,
    frameHeight: 64,
  },
  "skeleton-base-death": {
    url: new URL(
      "../../../Pixel Crawler - Free Pack/Entities/Mobs/Skeleton Crew/Skeleton - Base/Death/Death-Sheet.png",
      import.meta.url,
    ).href,
    frameWidth: 64,
    frameHeight: 64,
  },
  "skeleton-rogue-idle": {
    url: new URL(
      "../../../Pixel Crawler - Free Pack/Entities/Mobs/Skeleton Crew/Skeleton - Rogue/Idle/Idle-Sheet.png",
      import.meta.url,
    ).href,
    frameWidth: 32,
    frameHeight: 32,
  },
  "skeleton-rogue-run": {
    url: new URL(
      "../../../Pixel Crawler - Free Pack/Entities/Mobs/Skeleton Crew/Skeleton - Rogue/Run/Run-Sheet.png",
      import.meta.url,
    ).href,
    frameWidth: 64,
    frameHeight: 64,
  },
  "skeleton-rogue-death": {
    url: new URL(
      "../../../Pixel Crawler - Free Pack/Entities/Mobs/Skeleton Crew/Skeleton - Rogue/Death/Death-Sheet.png",
      import.meta.url,
    ).href,
    frameWidth: 64,
    frameHeight: 64,
  },
  "skeleton-warrior-idle": {
    url: new URL(
      "../../../Pixel Crawler - Free Pack/Entities/Mobs/Skeleton Crew/Skeleton - Warrior/Idle/Idle-Sheet.png",
      import.meta.url,
    ).href,
    frameWidth: 32,
    frameHeight: 32,
  },
  "skeleton-warrior-run": {
    url: new URL(
      "../../../Pixel Crawler - Free Pack/Entities/Mobs/Skeleton Crew/Skeleton - Warrior/Run/Run-Sheet.png",
      import.meta.url,
    ).href,
    frameWidth: 64,
    frameHeight: 64,
  },
  "skeleton-warrior-death": {
    url: new URL(
      "../../../Pixel Crawler - Free Pack/Entities/Mobs/Skeleton Crew/Skeleton - Warrior/Death/Death-Sheet.png",
      import.meta.url,
    ).href,
    frameWidth: 48,
    frameHeight: 48,
  },
  "skeleton-mage-idle": {
    url: new URL(
      "../../../Pixel Crawler - Free Pack/Entities/Mobs/Skeleton Crew/Skeleton - Mage/Idle/Idle-Sheet.png",
      import.meta.url,
    ).href,
    frameWidth: 32,
    frameHeight: 32,
  },
  "skeleton-mage-run": {
    url: new URL(
      "../../../Pixel Crawler - Free Pack/Entities/Mobs/Skeleton Crew/Skeleton - Mage/Run/Run-Sheet.png",
      import.meta.url,
    ).href,
    frameWidth: 64,
    frameHeight: 64,
  },
  "skeleton-mage-death": {
    url: new URL(
      "../../../Pixel Crawler - Free Pack/Entities/Mobs/Skeleton Crew/Skeleton - Mage/Death/Death-Sheet.png",
      import.meta.url,
    ).href,
    frameWidth: 64,
    frameHeight: 64,
  },
  // Orc Crew Mobs (for Whispering Hollow hunting grounds)
  "orc-base-idle": {
    url: new URL(
      "../../../Pixel Crawler - Free Pack/Entities/Mobs/Orc Crew/Orc/Idle/Idle-Sheet.png",
      import.meta.url,
    ).href,
    frameWidth: 32,
    frameHeight: 32,
  },
  "orc-base-run": {
    url: new URL(
      "../../../Pixel Crawler - Free Pack/Entities/Mobs/Orc Crew/Orc/Run/Run-Sheet.png",
      import.meta.url,
    ).href,
    frameWidth: 64,
    frameHeight: 64,
  },
  "orc-base-death": {
    url: new URL(
      "../../../Pixel Crawler - Free Pack/Entities/Mobs/Orc Crew/Orc/Death/Death-Sheet.png",
      import.meta.url,
    ).href,
    frameWidth: 64,
    frameHeight: 64,
  },
  "orc-rogue-idle": {
    url: new URL(
      "../../../Pixel Crawler - Free Pack/Entities/Mobs/Orc Crew/Orc - Rogue/Idle/Idle-Sheet.png",
      import.meta.url,
    ).href,
    frameWidth: 32,
    frameHeight: 32,
  },
  "orc-rogue-run": {
    url: new URL(
      "../../../Pixel Crawler - Free Pack/Entities/Mobs/Orc Crew/Orc - Rogue/Run/Run-Sheet.png",
      import.meta.url,
    ).href,
    frameWidth: 64,
    frameHeight: 64,
  },
  "orc-rogue-death": {
    url: new URL(
      "../../../Pixel Crawler - Free Pack/Entities/Mobs/Orc Crew/Orc - Rogue/Death/Death-Sheet.png",
      import.meta.url,
    ).href,
    frameWidth: 64,
    frameHeight: 64,
  },
  "orc-warrior-idle": {
    url: new URL(
      "../../../Pixel Crawler - Free Pack/Entities/Mobs/Orc Crew/Orc - Warrior/Idle/Idle-Sheet.png",
      import.meta.url,
    ).href,
    frameWidth: 32,
    frameHeight: 32,
  },
  "orc-warrior-run": {
    url: new URL(
      "../../../Pixel Crawler - Free Pack/Entities/Mobs/Orc Crew/Orc - Warrior/Run/Run-Sheet.png",
      import.meta.url,
    ).href,
    frameWidth: 64,
    frameHeight: 64,
  },
  "orc-warrior-death": {
    url: new URL(
      "../../../Pixel Crawler - Free Pack/Entities/Mobs/Orc Crew/Orc - Warrior/Death/Death-Sheet.png",
      import.meta.url,
    ).href,
    frameWidth: 96,
    frameHeight: 80,
  },
  "orc-shaman-idle": {
    url: new URL(
      "../../../Pixel Crawler - Free Pack/Entities/Mobs/Orc Crew/Orc - Shaman/Idle/Idle-Sheet.png",
      import.meta.url,
    ).href,
    frameWidth: 32,
    frameHeight: 32,
  },
  "orc-shaman-run": {
    url: new URL(
      "../../../Pixel Crawler - Free Pack/Entities/Mobs/Orc Crew/Orc - Shaman/Run/Run-Sheet.png",
      import.meta.url,
    ).href,
    frameWidth: 64,
    frameHeight: 64,
  },
  "orc-shaman-death": {
    url: new URL(
      "../../../Pixel Crawler - Free Pack/Entities/Mobs/Orc Crew/Orc - Shaman/Death/Death-Sheet.png",
      import.meta.url,
    ).href,
    frameWidth: 64,
    frameHeight: 64,
  },
  // Animated Bonfire & Fire
  "pack-bonfire": {
    url: new URL(
      "../../../Pixel Crawler - Free Pack/Environment/Structures/Stations/Bonfire/Bonfire_01-Sheet.png",
      import.meta.url,
    ).href,
    frameWidth: 32,
    frameHeight: 32,
  },
  "pack-fire": {
    url: new URL(
      "../../../Pixel Crawler - Free Pack/Environment/Structures/Stations/Bonfire/Fire_01-Sheet.png",
      import.meta.url,
    ).href,
    frameWidth: 32,
    frameHeight: 48,
  },
  "pack-grill": {
    url: new URL(
      "../../../Pixel Crawler - Free Pack/Environment/Structures/Stations/Cooking Station/Grill/Grill_01-Sheet.png",
      import.meta.url,
    ).href,
    frameWidth: 64,
    frameHeight: 64,
  },
  // Trees (each 256x128 or 128x96 etc; Model_01 Size_02 has 4 variants of 64x128)
  "pack-tree-model-01": {
    url: new URL(
      "../../../Pixel Crawler - Free Pack/Environment/Props/Static/Trees/Model_01/Size_02.png",
      import.meta.url,
    ).href,
    frameWidth: 64,
    frameHeight: 128,
  },
  "pack-tree-model-02": {
    url: new URL(
      "../../../Pixel Crawler - Free Pack/Environment/Props/Static/Trees/Model_02/Size_02.png",
      import.meta.url,
    ).href,
    frameWidth: 64,
    frameHeight: 96,
  },
  "tavern-b-idle": {
    url: new URL(
      "../../../Pixel Crawler - Free Pack/Entities/Npc's/Citizen_F/Tavern_B/Idle/Idle_Side-Sheet.png",
      import.meta.url,
    ).href,
    frameWidth: 64,
    frameHeight: 64,
  },
  "tavern-b-walk": {
    url: new URL(
      "../../../Pixel Crawler - Free Pack/Entities/Npc's/Citizen_F/Tavern_B/Walk/Walk_Side-Sheet.png",
      import.meta.url,
    ).href,
    frameWidth: 64,
    frameHeight: 64,
  },
  "tavern-a-walk": {
    url: new URL(
      "../../../Pixel Crawler - Free Pack/Entities/Npc's/Citizen_F/Tavern_A/Walk/Walk_Side-Sheet.png",
      import.meta.url,
    ).href,
    frameWidth: 64,
    frameHeight: 64,
  },
} as const;

const PACK_IMAGES = {
  "pack-anvil": new URL(
    "../../../Pixel Crawler - Free Pack/Environment/Structures/Stations/Anvil/Anvil.png",
    import.meta.url,
  ).href,
  "pack-workbench": new URL(
    "../../../Pixel Crawler - Free Pack/Environment/Structures/Stations/Workbench/Workbench.png",
    import.meta.url,
  ).href,
  "pack-rocks": new URL(
    "../../../Pixel Crawler - Free Pack/Environment/Props/Static/Rocks.png",
    import.meta.url,
  ).href,
  "pack-dungeon-tiles": new URL(
    "../../../Pixel Crawler - Free Pack/Environment/Tilesets/Dungeon_Tiles.png",
    import.meta.url,
  ).href,
  "pack-floors-tiles": new URL(
    "../../../Pixel Crawler - Free Pack/Environment/Tilesets/Floors_Tiles.png",
    import.meta.url,
  ).href,
  "pack-water-tiles": new URL(
    "../../../Pixel Crawler - Free Pack/Environment/Tilesets/Water_tiles.png",
    import.meta.url,
  ).href,
  "pack-interior-props": new URL(
    "../../../Pixel Crawler - Free Pack/Environment/Structures/Buildings/Interior/Interior_Props_01.png",
    import.meta.url,
  ).href,
  "pack-building-props": new URL(
    "../../../Pixel Crawler - Free Pack/Environment/Structures/Buildings/Props.png",
    import.meta.url,
  ).href,
  "pack-building-walls": new URL(
    "../../../Pixel Crawler - Free Pack/Environment/Structures/Buildings/Walls.png",
    import.meta.url,
  ).href,
  "pack-building-roofs": new URL(
    "../../../Pixel Crawler - Free Pack/Environment/Structures/Buildings/Roofs.png",
    import.meta.url,
  ).href,
  "pack-vegetation": new URL(
    "../../../Pixel Crawler - Free Pack/Environment/Props/Static/Vegetation.png",
    import.meta.url,
  ).href,
  "pack-weapons-bone": new URL(
    "../../../Pixel Crawler - Free Pack/Weapons/Bone/Bone.png",
    import.meta.url,
  ).href,
  "pack-weapons-wood": new URL(
    "../../../Pixel Crawler - Free Pack/Weapons/Wood/Wood.png",
    import.meta.url,
  ).href,
  "pack-meat": new URL(
    "../../../Pixel Crawler - Free Pack/Environment/Props/Static/Meat.png",
    import.meta.url,
  ).href,
  "pack-esoteric": new URL(
    "../../../Pixel Crawler - Free Pack/Environment/Props/Static/Esoteric.png",
    import.meta.url,
  ).href,
} as const;

export function queuePackAssets(scene: Phaser.Scene): void {
  Object.entries(PACK_ASSETS).forEach(([key, config]) => {
    if (!scene.textures.exists(key)) {
      scene.load.spritesheet(key, config.url, {
        frameWidth: config.frameWidth,
        frameHeight: config.frameHeight,
      });
    }
  });

  Object.entries(PACK_IMAGES).forEach(([key, url]) => {
    if (!scene.textures.exists(key)) {
      scene.load.image(key, url);
    }
  });
}

export function createPackAnimations(scene: Phaser.Scene): void {
  const anims: Array<{
    key: string;
    texture: string;
    end: number;
    frameRate: number;
    repeat: number;
  }> = [
    { key: "skeleton-base-idle", texture: "skeleton-base-idle", end: 3, frameRate: 4, repeat: -1 },
    { key: "skeleton-base-run", texture: "skeleton-base-run", end: 5, frameRate: 10, repeat: -1 },
    { key: "skeleton-base-death", texture: "skeleton-base-death", end: 11, frameRate: 12, repeat: 0 },
    { key: "skeleton-rogue-idle", texture: "skeleton-rogue-idle", end: 3, frameRate: 5, repeat: -1 },
    { key: "skeleton-rogue-run", texture: "skeleton-rogue-run", end: 5, frameRate: 12, repeat: -1 },
    { key: "skeleton-rogue-death", texture: "skeleton-rogue-death", end: 5, frameRate: 12, repeat: 0 },
    { key: "skeleton-warrior-idle", texture: "skeleton-warrior-idle", end: 3, frameRate: 4, repeat: -1 },
    { key: "skeleton-warrior-run", texture: "skeleton-warrior-run", end: 5, frameRate: 9, repeat: -1 },
    { key: "skeleton-warrior-death", texture: "skeleton-warrior-death", end: 7, frameRate: 11, repeat: 0 },
    { key: "skeleton-mage-idle", texture: "skeleton-mage-idle", end: 3, frameRate: 4, repeat: -1 },
    { key: "skeleton-mage-run", texture: "skeleton-mage-run", end: 5, frameRate: 9, repeat: -1 },
    { key: "skeleton-mage-death", texture: "skeleton-mage-death", end: 5, frameRate: 11, repeat: 0 },
    { key: "orc-base-idle", texture: "orc-base-idle", end: 3, frameRate: 4, repeat: -1 },
    { key: "orc-base-run", texture: "orc-base-run", end: 5, frameRate: 9, repeat: -1 },
    { key: "orc-base-death", texture: "orc-base-death", end: 5, frameRate: 11, repeat: 0 },
    { key: "orc-rogue-idle", texture: "orc-rogue-idle", end: 3, frameRate: 5, repeat: -1 },
    { key: "orc-rogue-run", texture: "orc-rogue-run", end: 5, frameRate: 11, repeat: -1 },
    { key: "orc-rogue-death", texture: "orc-rogue-death", end: 5, frameRate: 11, repeat: 0 },
    { key: "orc-warrior-idle", texture: "orc-warrior-idle", end: 3, frameRate: 4, repeat: -1 },
    { key: "orc-warrior-run", texture: "orc-warrior-run", end: 5, frameRate: 8, repeat: -1 },
    { key: "orc-warrior-death", texture: "orc-warrior-death", end: 5, frameRate: 10, repeat: 0 },
    { key: "orc-shaman-idle", texture: "orc-shaman-idle", end: 3, frameRate: 4, repeat: -1 },
    { key: "orc-shaman-run", texture: "orc-shaman-run", end: 5, frameRate: 9, repeat: -1 },
    { key: "orc-shaman-death", texture: "orc-shaman-death", end: 6, frameRate: 10, repeat: 0 },
    { key: "pack-bonfire-burn", texture: "pack-bonfire", end: 3, frameRate: 6, repeat: -1 },
    { key: "pack-fire-burn", texture: "pack-fire", end: 3, frameRate: 8, repeat: -1 },
    { key: "pack-grill-burn", texture: "pack-grill", end: 3, frameRate: 6, repeat: -1 },
  ];

  for (const anim of anims) {
    if (!scene.anims.exists(anim.key)) {
      scene.anims.create({
        key: anim.key,
        frames: scene.anims.generateFrameNumbers(anim.texture, {
          start: 0,
          end: anim.end,
        }),
        frameRate: anim.frameRate,
        repeat: anim.repeat,
      });
    }
  }

  extractPackSubTextures(scene);
}

function sliceSubTexture(
  scene: Phaser.Scene,
  targetKey: string,
  sourceKey: string,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
): void {
  if (scene.textures.exists(targetKey) || !scene.textures.exists(sourceKey)) {
    return;
  }

  const srcImage = scene.textures.get(sourceKey).getSourceImage();
  if (
    !(srcImage instanceof HTMLImageElement) &&
    !(srcImage instanceof HTMLCanvasElement)
  ) {
    return;
  }

  const canvasTex = scene.textures.createCanvas(targetKey, sw, sh);
  if (canvasTex === null) {
    return;
  }

  const ctx = canvasTex.getContext();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(srcImage, sx, sy, sw, sh, 0, 0, sw, sh);
  canvasTex.refresh();
}

export function extractPackSubTextures(scene: Phaser.Scene): void {
  sliceSubTexture(scene, "pack-anvil-station", "pack-anvil", 76, 24, 92, 76);
  sliceSubTexture(scene, "pack-workbench-station", "pack-workbench", 48, 48, 64, 52);
  sliceSubTexture(scene, "pack-boulder-grey", "pack-rocks", 96, 16, 32, 48);
  sliceSubTexture(scene, "pack-rock-grey", "pack-rocks", 128, 16, 32, 36);
  sliceSubTexture(scene, "pack-crystal-spire", "pack-rocks", 144, 256, 32, 48);
  sliceSubTexture(scene, "pack-crystal-small", "pack-rocks", 176, 272, 32, 32);
  sliceSubTexture(scene, "pack-wooden-bench", "pack-building-props", 80, 144, 64, 34);
  sliceSubTexture(scene, "pack-flowerbox", "pack-building-props", 48, 134, 32, 22);
  sliceSubTexture(scene, "pack-cattails", "pack-vegetation", 144, 160, 16, 32);
  sliceSubTexture(scene, "pack-purple-flower", "pack-vegetation", 192, 144, 16, 32);
  sliceSubTexture(scene, "pack-fern-herb", "pack-vegetation", 80, 144, 16, 32);
  sliceSubTexture(scene, "pack-red-flower", "pack-vegetation", 64, 336, 16, 16);
  sliceSubTexture(scene, "pack-blue-flower", "pack-vegetation", 64, 368, 16, 16);
  sliceSubTexture(scene, "pack-gold-flower", "pack-vegetation", 64, 384, 16, 16);
  sliceSubTexture(scene, "pack-brown-mineral", "pack-rocks", 32, 16, 32, 36);
  sliceSubTexture(scene, "pack-mushroom-cluster", "pack-vegetation", 0, 320, 32, 32);
  sliceSubTexture(scene, "weapon-ashwood_staff", "pack-weapons-wood", 96, 20, 16, 44);
  sliceSubTexture(scene, "weapon-creekstone_spear", "pack-weapons-wood", 56, 0, 16, 48);
  sliceSubTexture(scene, "weapon-bonebound_blade", "pack-weapons-bone", 0, 0, 16, 48);
  // Crystal-honed Quartz Edge sliced from Wood/Sword with luminous blue-steel edge
  if (!scene.textures.exists("weapon-quartz_edge") && scene.textures.exists("pack-weapons-wood")) {
    sliceSubTexture(scene, "weapon-quartz_edge", "pack-weapons-wood", 0, 0, 16, 48);
    const tex = scene.textures.get("weapon-quartz_edge");
    const src = tex.getSourceImage();
    if (src instanceof HTMLCanvasElement) {
      const ctx = src.getContext("2d");
      if (ctx !== null) {
        const img = ctx.getImageData(0, 0, 16, 48);
        const d = img.data;
        for (let i = 0; i < d.length; i += 4) {
          if ((d[i + 3] ?? 0) === 0) continue;
          const py = Math.floor(i / 4 / 16);
          const r = d[i] ?? 0;
          const g = d[i + 1] ?? 0;
          const b = d[i + 2] ?? 0;
          if (py < 34 && r > 90 && g > 55) {
            d[i] = Math.round(r * 0.55 + 42);
            d[i + 1] = Math.min(255, Math.round(g * 1.15 + 75));
            d[i + 2] = Math.min(255, Math.round(b * 1.45 + 145));
          }
        }
        ctx.putImageData(img, 0, 0);
        if (tex instanceof Phaser.Textures.CanvasTexture) {
          tex.refresh();
        }
      }
    }
  }
  sliceSubTexture(scene, "pack-meat-cuts", "pack-meat", 0, 64, 56, 24);
  sliceSubTexture(scene, "pack-meat-roast", "pack-meat", 18, 80, 38, 22);
  sliceSubTexture(scene, "pack-meat-skewers", "pack-meat", 0, 44, 48, 20);
}
