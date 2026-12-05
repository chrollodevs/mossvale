import Phaser from "phaser";
import { addPixelOutline } from "./characterOutline";

const PACK_ASSETS = {
  // Skeleton Crew Mobs
  "skeleton-base-idle": {
    url: new URL(
      `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Entities/Mobs/Skeleton Crew/Skeleton - Base/Idle/Idle-Sheet.png`,
      import.meta.url,
    ).href,
    frameWidth: 32,
    frameHeight: 32,
  },
  "skeleton-base-run": {
    url: new URL(
      `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Entities/Mobs/Skeleton Crew/Skeleton - Base/Run/Run-Sheet.png`,
      import.meta.url,
    ).href,
    frameWidth: 64,
    frameHeight: 64,
  },
  "skeleton-base-death": {
    url: new URL(
      `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Entities/Mobs/Skeleton Crew/Skeleton - Base/Death/Death-Sheet.png`,
      import.meta.url,
    ).href,
    frameWidth: 64,
    frameHeight: 64,
  },
  "skeleton-rogue-idle": {
    url: new URL(
      `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Entities/Mobs/Skeleton Crew/Skeleton - Rogue/Idle/Idle-Sheet.png`,
      import.meta.url,
    ).href,
    frameWidth: 32,
    frameHeight: 32,
  },
  "skeleton-rogue-run": {
    url: new URL(
      `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Entities/Mobs/Skeleton Crew/Skeleton - Rogue/Run/Run-Sheet.png`,
      import.meta.url,
    ).href,
    frameWidth: 64,
    frameHeight: 64,
  },
  "skeleton-rogue-death": {
    url: new URL(
      `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Entities/Mobs/Skeleton Crew/Skeleton - Rogue/Death/Death-Sheet.png`,
      import.meta.url,
    ).href,
    frameWidth: 64,
    frameHeight: 64,
  },
  "skeleton-warrior-idle": {
    url: new URL(
      `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Entities/Mobs/Skeleton Crew/Skeleton - Warrior/Idle/Idle-Sheet.png`,
      import.meta.url,
    ).href,
    frameWidth: 32,
    frameHeight: 32,
  },
  "skeleton-warrior-run": {
    url: new URL(
      `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Entities/Mobs/Skeleton Crew/Skeleton - Warrior/Run/Run-Sheet.png`,
      import.meta.url,
    ).href,
    frameWidth: 64,
    frameHeight: 64,
  },
  "skeleton-warrior-death": {
    url: new URL(
      `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Entities/Mobs/Skeleton Crew/Skeleton - Warrior/Death/Death-Sheet.png`,
      import.meta.url,
    ).href,
    frameWidth: 48,
    frameHeight: 48,
  },
  "skeleton-mage-idle": {
    url: new URL(
      `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Entities/Mobs/Skeleton Crew/Skeleton - Mage/Idle/Idle-Sheet.png`,
      import.meta.url,
    ).href,
    frameWidth: 32,
    frameHeight: 32,
  },
  "skeleton-mage-run": {
    url: new URL(
      `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Entities/Mobs/Skeleton Crew/Skeleton - Mage/Run/Run-Sheet.png`,
      import.meta.url,
    ).href,
    frameWidth: 64,
    frameHeight: 64,
  },
  "skeleton-mage-death": {
    url: new URL(
      `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Entities/Mobs/Skeleton Crew/Skeleton - Mage/Death/Death-Sheet.png`,
      import.meta.url,
    ).href,
    frameWidth: 64,
    frameHeight: 64,
  },
  // Orc Crew Mobs (for Whispering Hollow hunting grounds)
  "orc-base-idle": {
    url: new URL(
      `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Entities/Mobs/Orc Crew/Orc/Idle/Idle-Sheet.png`,
      import.meta.url,
    ).href,
    frameWidth: 32,
    frameHeight: 32,
  },
  "orc-base-run": {
    url: new URL(
      `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Entities/Mobs/Orc Crew/Orc/Run/Run-Sheet.png`,
      import.meta.url,
    ).href,
    frameWidth: 64,
    frameHeight: 64,
  },
  "orc-base-death": {
    url: new URL(
      `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Entities/Mobs/Orc Crew/Orc/Death/Death-Sheet.png`,
      import.meta.url,
    ).href,
    frameWidth: 64,
    frameHeight: 64,
  },
  "orc-rogue-idle": {
    url: new URL(
      `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Entities/Mobs/Orc Crew/Orc - Rogue/Idle/Idle-Sheet.png`,
      import.meta.url,
    ).href,
    frameWidth: 32,
    frameHeight: 32,
  },
  "orc-rogue-run": {
    url: new URL(
      `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Entities/Mobs/Orc Crew/Orc - Rogue/Run/Run-Sheet.png`,
      import.meta.url,
    ).href,
    frameWidth: 64,
    frameHeight: 64,
  },
  "orc-rogue-death": {
    url: new URL(
      `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Entities/Mobs/Orc Crew/Orc - Rogue/Death/Death-Sheet.png`,
      import.meta.url,
    ).href,
    frameWidth: 64,
    frameHeight: 64,
  },
  "orc-warrior-idle": {
    url: new URL(
      `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Entities/Mobs/Orc Crew/Orc - Warrior/Idle/Idle-Sheet.png`,
      import.meta.url,
    ).href,
    frameWidth: 32,
    frameHeight: 32,
  },
  "orc-warrior-run": {
    url: new URL(
      `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Entities/Mobs/Orc Crew/Orc - Warrior/Run/Run-Sheet.png`,
      import.meta.url,
    ).href,
    frameWidth: 64,
    frameHeight: 64,
  },
  "orc-warrior-death": {
    url: new URL(
      `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Entities/Mobs/Orc Crew/Orc - Warrior/Death/Death-Sheet.png`,
      import.meta.url,
    ).href,
    frameWidth: 96,
    frameHeight: 80,
  },
  "orc-shaman-idle": {
    url: new URL(
      `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Entities/Mobs/Orc Crew/Orc - Shaman/Idle/Idle-Sheet.png`,
      import.meta.url,
    ).href,
    frameWidth: 32,
    frameHeight: 32,
  },
  "orc-shaman-run": {
    url: new URL(
      `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Entities/Mobs/Orc Crew/Orc - Shaman/Run/Run-Sheet.png`,
      import.meta.url,
    ).href,
    frameWidth: 64,
    frameHeight: 64,
  },
  "orc-shaman-death": {
    url: new URL(
      `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Entities/Mobs/Orc Crew/Orc - Shaman/Death/Death-Sheet.png`,
      import.meta.url,
    ).href,
    frameWidth: 64,
    frameHeight: 64,
  },
  // Animated Bonfire & Fire
  "pack-bonfire": {
    url: new URL(
      `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Environment/Structures/Stations/Bonfire/Bonfire_01-Sheet.png`,
      import.meta.url,
    ).href,
    frameWidth: 32,
    frameHeight: 32,
  },
  "pack-fire": {
    url: new URL(
      `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Environment/Structures/Stations/Bonfire/Fire_01-Sheet.png`,
      import.meta.url,
    ).href,
    frameWidth: 32,
    frameHeight: 48,
  },
  "pack-smoke": {
    url: new URL(
      `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Environment/Structures/Stations/Bonfire/Smoke-Sheet.png`,
      import.meta.url,
    ).href,
    frameWidth: 32,
    frameHeight: 48,
  },
  "pack-grill": {
    url: new URL(
      `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Environment/Structures/Stations/Cooking Station/Grill/Grill_01-Sheet.png`,
      import.meta.url,
    ).href,
    frameWidth: 64,
    frameHeight: 64,
  },
  "pack-pan-cooking": {
    url: new URL(
      `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Environment/Props/Animated/Pan_03-Sheet.png`,
      import.meta.url,
    ).href,
    frameWidth: 32,
    frameHeight: 32,
  },
  // This atlas uses 48x96 trees separated by 4px gutters; spacing keeps
  // neighboring leaves and branches out of each extracted tree frame.
  "pack-tree-model-01": {
    url: new URL(
      `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Environment/Props/Static/Trees/Model_01/Size_03.png`,
      import.meta.url,
    ).href,
    frameWidth: 48,
    frameHeight: 96,
    spacing: 4,
  },
  "pack-tree-model-02": {
    url: new URL(
      `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Environment/Props/Static/Trees/Model_02/Size_02.png`,
      import.meta.url,
    ).href,
    frameWidth: 64,
    frameHeight: 96,
  },
  "tavern-b-idle": {
    url: new URL(
      `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Entities/Npc's/Citizen_F/Tavern_B/Idle/Idle_Side-Sheet.png`,
      import.meta.url,
    ).href,
    frameWidth: 64,
    frameHeight: 64,
  },
  "tavern-b-walk": {
    url: new URL(
      `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Entities/Npc's/Citizen_F/Tavern_B/Walk/Walk_Side-Sheet.png`,
      import.meta.url,
    ).href,
    frameWidth: 64,
    frameHeight: 64,
  },
  "tavern-a-walk": {
    url: new URL(
      `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Entities/Npc's/Citizen_F/Tavern_A/Walk/Walk_Side-Sheet.png`,
      import.meta.url,
    ).href,
    frameWidth: 64,
    frameHeight: 64,
  },
  "merebridge-spells-blue": {
    url: new URL(`${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Pixel Holy Spell Effect 32x32 Pack 3/00.png`, window.location.origin).href,
    frameWidth: 64,
    frameHeight: 64,
  },
  "merebridge-spells-holy": {
    url: new URL(`${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Pixel Holy Spell Effect 32x32 Pack 3/01.png`, window.location.origin).href,
    frameWidth: 64,
    frameHeight: 64,
  },
  "pack-furnace-bricks-variants": {
    url: new URL(`${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Environment/Structures/Stations/Furnace/Bricks_01-Sheet.png`, window.location.origin).href,
    frameWidth: 32,
    frameHeight: 32,
  },
  "pack-furnace-stone-variants": {
    url: new URL(`${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Environment/Structures/Stations/Furnace/Stone_03-Sheet.png`, window.location.origin).href,
    frameWidth: 32,
    frameHeight: 32,
  },
  "pack-furnace-iron-variants": {
    url: new URL(`${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Environment/Structures/Stations/Furnace/Iron_03-Sheet.png`, window.location.origin).href,
    frameWidth: 32,
    frameHeight: 32,
  },
  "pack-bonfire-ember": {
    url: new URL(`${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Environment/Structures/Stations/Bonfire/Bonfire_10-Sheet.png`, window.location.origin).href,
    frameWidth: 32,
    frameHeight: 32,
  },
  "equipment-scrap-sword": {
    url: new URL(`${import.meta.env.BASE_URL}assets/source-packs/resorces/32x32_rpg_animated_free_pack_v2/spritesheet/swords/scrap_sword.png`, window.location.origin).href,
    frameWidth: 32,
    frameHeight: 32,
  },
  "equipment-neon-katana": {
    url: new URL(`${import.meta.env.BASE_URL}assets/source-packs/resorces/32x32_rpg_animated_free_pack_v2/spritesheet/swords/neon_katana.png`, window.location.origin).href,
    frameWidth: 32,
    frameHeight: 32,
  },
  "equipment-mecha-greatsword": {
    url: new URL(`${import.meta.env.BASE_URL}assets/source-packs/resorces/32x32_rpg_animated_free_pack_v2/spritesheet/swords/mecha_greatsword.png`, window.location.origin).href,
    frameWidth: 32,
    frameHeight: 32,
  },
  "equipment-chainsaw-sword": {
    url: new URL(`${import.meta.env.BASE_URL}assets/source-packs/resorces/32x32_rpg_animated_free_pack_v2/spritesheet/swords/chainsword.png`, window.location.origin).href,
    frameWidth: 32,
    frameHeight: 32,
  },
  "equipment-solar-blade": {
    url: new URL(`${import.meta.env.BASE_URL}assets/source-packs/resorces/32x32_rpg_animated_free_pack_v2/spritesheet/swords/solar_blade.png`, window.location.origin).href,
    frameWidth: 32,
    frameHeight: 32,
  },
  "equipment-void-blade": {
    url: new URL(`${import.meta.env.BASE_URL}assets/source-packs/resorces/32x32_rpg_animated_free_pack_v2/spritesheet/swords/void_blade.png`, window.location.origin).href,
    frameWidth: 32,
    frameHeight: 32,
  },
  "equipment-vibro-blade": {
    url: new URL(`${import.meta.env.BASE_URL}assets/source-packs/resorces/32x32_rpg_animated_free_pack_v2/spritesheet/swords/vibro_blade.png`, window.location.origin).href,
    frameWidth: 32,
    frameHeight: 32,
  },
  "equipment-plasma-cleaver": {
    url: new URL(`${import.meta.env.BASE_URL}assets/source-packs/resorces/32x32_rpg_animated_free_pack_v2/spritesheet/swords/plasma_cleaver.png`, window.location.origin).href,
    frameWidth: 32,
    frameHeight: 32,
  },
  "equipment-nature-cape": {
    url: new URL(`${import.meta.env.BASE_URL}assets/source-packs/resorces/32x32_rpg_animated_free_pack_v2/spritesheet/capes/nature_cape.png`, window.location.origin).href,
    frameWidth: 32,
    frameHeight: 32,
  },
  "equipment-storm-cape": {
    url: new URL(`${import.meta.env.BASE_URL}assets/source-packs/resorces/32x32_rpg_animated_free_pack_v2/spritesheet/capes/storm_cape.png`, window.location.origin).href,
    frameWidth: 32,
    frameHeight: 32,
  },
  "equipment-holy-cape": { url: new URL(`${import.meta.env.BASE_URL}assets/source-packs/resorces/32x32_rpg_animated_free_pack_v2/spritesheet/capes/holy_cape.png`, window.location.origin).href, frameWidth: 32, frameHeight: 32 },
  "equipment-fire-cape": { url: new URL(`${import.meta.env.BASE_URL}assets/source-packs/resorces/32x32_rpg_animated_free_pack_v2/spritesheet/capes/fire_cape.png`, window.location.origin).href, frameWidth: 32, frameHeight: 32 },
  "equipment-crimson-cowl": { url: new URL(`${import.meta.env.BASE_URL}assets/source-packs/resorces/32x32_rpg_animated_free_pack_v2/spritesheet/capes/crimson_cowl.png`, window.location.origin).href, frameWidth: 32, frameHeight: 32 },
  "equipment-arcane-cape": { url: new URL(`${import.meta.env.BASE_URL}assets/source-packs/resorces/32x32_rpg_animated_free_pack_v2/spritesheet/capes/arcane_cape.png`, window.location.origin).href, frameWidth: 32, frameHeight: 32 },
  "equipment-ice-cape": { url: new URL(`${import.meta.env.BASE_URL}assets/source-packs/resorces/32x32_rpg_animated_free_pack_v2/spritesheet/capes/ice_cape.png`, window.location.origin).href, frameWidth: 32, frameHeight: 32 },
  "equipment-necro-cape": { url: new URL(`${import.meta.env.BASE_URL}assets/source-packs/resorces/32x32_rpg_animated_free_pack_v2/spritesheet/capes/necro_cape.png`, window.location.origin).href, frameWidth: 32, frameHeight: 32 },
  "equipment-sorcerer-cape": { url: new URL(`${import.meta.env.BASE_URL}assets/source-packs/resorces/32x32_rpg_animated_free_pack_v2/spritesheet/capes/sorcerer_cape.png`, window.location.origin).href, frameWidth: 32, frameHeight: 32 },
  "equipment-cleric-cape": { url: new URL(`${import.meta.env.BASE_URL}assets/source-packs/resorces/32x32_rpg_animated_free_pack_v2/spritesheet/capes/cleric_cape.png`, window.location.origin).href, frameWidth: 32, frameHeight: 32 },
  "equipment-small-health-potion": {
    url: new URL(`${import.meta.env.BASE_URL}assets/source-packs/resorces/32x32_rpg_animated_free_pack_v2/spritesheet/potions/small_health_potion.png`, window.location.origin).href,
    frameWidth: 32,
    frameHeight: 32,
  },
  "equipment-rune-arcane": {
    url: new URL(`${import.meta.env.BASE_URL}assets/source-packs/resorces/32x32_rpg_animated_free_pack_v2/spritesheet/runes/arcane_rune.png`, window.location.origin).href,
    frameWidth: 32,
    frameHeight: 32,
  },
  "equipment-rune-quake": {
    url: new URL(`${import.meta.env.BASE_URL}assets/source-packs/resorces/32x32_rpg_animated_free_pack_v2/spritesheet/runes/quake_rune.png`, window.location.origin).href,
    frameWidth: 32,
    frameHeight: 32,
  },
  "equipment-rune-cinder": {
    url: new URL(`${import.meta.env.BASE_URL}assets/source-packs/resorces/32x32_rpg_animated_free_pack_v2/spritesheet/runes/cinder_rune.png`, window.location.origin).href,
    frameWidth: 32,
    frameHeight: 32,
  },
  "equipment-rune-sun": {
    url: new URL(`${import.meta.env.BASE_URL}assets/source-packs/resorces/32x32_rpg_animated_free_pack_v2/spritesheet/runes/sun_rune.png`, window.location.origin).href,
    frameWidth: 32,
    frameHeight: 32,
  },
  "equipment-rune-shadow": {
    url: new URL(`${import.meta.env.BASE_URL}assets/source-packs/resorces/32x32_rpg_animated_free_pack_v2/spritesheet/runes/shadow_rune.png`, window.location.origin).href,
    frameWidth: 32,
    frameHeight: 32,
  },
  "equipment-rune-lightning": {
    url: new URL(`${import.meta.env.BASE_URL}assets/source-packs/resorces/32x32_rpg_animated_free_pack_v2/spritesheet/runes/lightning_rune.png`, window.location.origin).href,
    frameWidth: 32,
    frameHeight: 32,
  },
  "mono-bat-attack-1": {
    url: new URL(`${import.meta.env.BASE_URL}assets/enemies/mono-pixel-art/bat/Bat-Attack1.png`, import.meta.url).href,
    frameWidth: 64,
    frameHeight: 64,
  },
  "mono-bat-attack-2": {
    url: new URL(`${import.meta.env.BASE_URL}assets/enemies/mono-pixel-art/bat/Bat-Attack2.png`, import.meta.url).href,
    frameWidth: 64,
    frameHeight: 64,
  },
  "mono-bat-die": {
    url: new URL(`${import.meta.env.BASE_URL}assets/enemies/mono-pixel-art/bat/Bat-Die.png`, import.meta.url).href,
    frameWidth: 64,
    frameHeight: 64,
  },
  "mono-bat-hurt": {
    url: new URL(`${import.meta.env.BASE_URL}assets/enemies/mono-pixel-art/bat/Bat-Hurt.png`, import.meta.url).href,
    frameWidth: 64,
    frameHeight: 64,
  },
  "mono-bat-idle-fly": {
    url: new URL(`${import.meta.env.BASE_URL}assets/enemies/mono-pixel-art/bat/Bat-IdleFly.png`, import.meta.url).href,
    frameWidth: 64,
    frameHeight: 64,
  },
  "mono-bat-run": {
    url: new URL(`${import.meta.env.BASE_URL}assets/enemies/mono-pixel-art/bat/Bat-Run.png`, import.meta.url).href,
    frameWidth: 64,
    frameHeight: 64,
  },
  "mono-bat-sleep": {
    url: new URL(`${import.meta.env.BASE_URL}assets/enemies/mono-pixel-art/bat/Bat-Sleep.png`, import.meta.url).href,
    frameWidth: 64,
    frameHeight: 64,
  },
  "mono-bat-wake": {
    url: new URL(`${import.meta.env.BASE_URL}assets/enemies/mono-pixel-art/bat/Bat-WakeUp.png`, import.meta.url).href,
    frameWidth: 64,
    frameHeight: 64,
  },
} as const;

const PACK_IMAGES = {
  "pack-anvil": new URL(
    `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Environment/Structures/Stations/Anvil/Anvil.png`,
    import.meta.url,
  ).href,
  "pack-workbench": new URL(
    `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Environment/Structures/Stations/Workbench/Workbench.png`,
    import.meta.url,
  ).href,
  "pack-cooker-tripod": new URL(
    `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Environment/Structures/Stations/Cooking Station/Cooker/Cooker_01.png`,
    import.meta.url,
  ).href,
  "pack-village-ground": new URL(
    "../../public/assets/regions/merebridge-village-ground.png",
    import.meta.url,
  ).href,
  "pack-village-base": new URL(
    "../../public/assets/regions/merebridge-village-base.png",
    import.meta.url,
  ).href,
  "pack-village-structures": new URL(
    "../../public/assets/regions/merebridge-village-structures.png",
    import.meta.url,
  ).href,
  "pack-merebridge-tavern-floorplan": new URL(
    "../../public/assets/regions/merebridge-tavern-floorplan.png",
    import.meta.url,
  ).href,
  "pack-merebridge-tavern-ground-mask": new URL(
    "../../public/assets/regions/merebridge-tavern-ground-mask.png",
    import.meta.url,
  ).href,
  "pack-merebridge-tavern-walls-mask": new URL(
    "../../public/assets/regions/merebridge-tavern-walls-mask.png",
    import.meta.url,
  ).href,
  "pack-merebridge-tavern-furniture-full": new URL(
    "../../public/assets/regions/merebridge-tavern-furniture-full.png",
    import.meta.url,
  ).href,
  "pack-rocks": new URL(
    `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Environment/Props/Static/Rocks.png`,
    import.meta.url,
  ).href,
  "pack-dungeon-tiles": new URL(
    `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Environment/Tilesets/Dungeon_Tiles.png`,
    import.meta.url,
  ).href,
  "pack-floors-tiles": new URL(
    `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Environment/Tilesets/Floors_Tiles.png`,
    import.meta.url,
  ).href,
  "pack-water-tiles": new URL(
    `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Environment/Tilesets/Water_tiles.png`,
    import.meta.url,
  ).href,
  "pack-interior-props": new URL(
    `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Environment/Structures/Buildings/Interior/Interior_Props_01.png`,
    import.meta.url,
  ).href,
  "pack-building-props": new URL(
    `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Environment/Structures/Buildings/Props.png`,
    import.meta.url,
  ).href,
  "pack-building-walls": new URL(
    `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Environment/Structures/Buildings/Walls.png`,
    import.meta.url,
  ).href,
  "pack-building-roofs": new URL(
    `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Environment/Structures/Buildings/Roofs.png`,
    import.meta.url,
  ).href,
  "pack-vegetation": new URL(
    `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Environment/Props/Static/Vegetation.png`,
    import.meta.url,
  ).href,
  "pack-furniture": new URL(
    `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Environment/Props/Static/Furniture.png`,
    import.meta.url,
  ).href,
  "pack-pan-static": new URL(
    `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Environment/Props/Static/Pan.png`,
    import.meta.url,
  ).href,
  "pack-farm": new URL(
    `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Environment/Props/Static/Farm.png`,
    import.meta.url,
  ).href,
  "pack-weapons-bone": new URL(
    `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Weapons/Bone/Bone.png`,
    import.meta.url,
  ).href,
  "pack-weapons-wood": new URL(
    `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Weapons/Wood/Wood.png`,
    import.meta.url,
  ).href,
  "pack-meat": new URL(
    `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Environment/Props/Static/Meat.png`,
    import.meta.url,
  ).href,
  "pack-esoteric": new URL(
    `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Environment/Props/Static/Esoteric.png`,
    import.meta.url,
  ).href,
  "pack-furnace-atlas": new URL(
    `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Environment/Structures/Stations/Furnace/Furnace.png`,
    import.meta.url,
  ).href,
  "pack-dungeon-props": new URL(
    `${import.meta.env.BASE_URL}assets/source-packs/Pixel Crawler - Free Pack/Environment/Props/Static/Dungeon_Props.png`,
    import.meta.url,
  ).href,
} as const;

export function queuePackAssets(scene: Phaser.Scene): void {
  Object.entries(PACK_ASSETS).forEach(([key, config]) => {
    if (!scene.textures.exists(key)) {
      scene.load.spritesheet(key, config.url, {
        frameWidth: config.frameWidth,
        frameHeight: config.frameHeight,
        spacing: "spacing" in config ? config.spacing : 0,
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
    start?: number;
    end: number;
    frameRate: number;
    repeat: number;
  }> = [
    { key: "equipment-small-health-potion", texture: "equipment-small-health-potion", end: 7, frameRate: 1000 / 180, repeat: -1 },
    { key: "equipment-rune-arcane-pulse", texture: "equipment-rune-arcane", end: 15, frameRate: 11, repeat: 0 },
    { key: "equipment-rune-quake-pulse", texture: "equipment-rune-quake", end: 15, frameRate: 9, repeat: 0 },
    { key: "equipment-rune-cinder-pulse", texture: "equipment-rune-cinder", end: 15, frameRate: 10, repeat: 0 },
    { key: "equipment-rune-sun-pulse", texture: "equipment-rune-sun", end: 15, frameRate: 10, repeat: 0 },
    { key: "equipment-rune-shadow-pulse", texture: "equipment-rune-shadow", end: 15, frameRate: 9, repeat: 0 },
    { key: "equipment-rune-lightning-pulse", texture: "equipment-rune-lightning", end: 15, frameRate: 12, repeat: 0 },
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
    { key: "mono-bat-attack-1", texture: "mono-bat-attack-1", end: 7, frameRate: 14, repeat: 0 },
    { key: "mono-bat-attack-2", texture: "mono-bat-attack-2", end: 10, frameRate: 14, repeat: 0 },
    { key: "mono-bat-die", texture: "mono-bat-die", end: 11, frameRate: 12, repeat: 0 },
    { key: "mono-bat-hurt", texture: "mono-bat-hurt", end: 4, frameRate: 16, repeat: 0 },
    { key: "mono-bat-idle-fly", texture: "mono-bat-idle-fly", end: 8, frameRate: 10, repeat: -1 },
    { key: "mono-bat-run", texture: "mono-bat-run", end: 7, frameRate: 14, repeat: -1 },
    { key: "mono-bat-sleep", texture: "mono-bat-sleep", end: 2, frameRate: 7, repeat: -1 },
    { key: "mono-bat-wake", texture: "mono-bat-wake", end: 15, frameRate: 16, repeat: 0 },
    { key: "pack-bonfire-burn", texture: "pack-bonfire", end: 3, frameRate: 6, repeat: -1 },
    { key: "pack-bonfire-ember-burn", texture: "pack-bonfire-ember", end: 5, frameRate: 5, repeat: -1 },
    { key: "pack-fire-burn", texture: "pack-fire", end: 3, frameRate: 8, repeat: -1 },
    { key: "pack-smoke-rise", texture: "pack-smoke", end: 3, frameRate: 6, repeat: -1 },
    { key: "pack-grill-burn", texture: "pack-grill", end: 3, frameRate: 6, repeat: -1 },
    { key: "pack-pan-sizzle", texture: "pack-pan-cooking", end: 11, frameRate: 8, repeat: -1 },
    { key: "tavern-b-idle-loop", texture: "tavern-b-idle", end: 3, frameRate: 2.5, repeat: -1 },
    { key: "merebridge-aether-pulse", texture: "merebridge-spells-blue", end: 16, frameRate: 10, repeat: -1 },
    { key: "merebridge-chime-impact", texture: "merebridge-spells-holy", start: 11, end: 17, frameRate: 12, repeat: 0 },
  ];

  for (const anim of anims) {
    if (!scene.anims.exists(anim.key)) {
      scene.anims.create({
        key: anim.key,
        frames: scene.anims.generateFrameNumbers(anim.texture, {
          start: anim.start ?? 0,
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
  // The gray masonry floor occupies the right-hand section of Floors_Tiles.
  // Keep each crop at native 16px resolution for pixel-perfect tiling.
  sliceSubTexture(scene, "pack-dungeon-floor", "pack-floors-tiles", 256, 0, 16, 16);
  sliceSubTexture(scene, "pack-dungeon-floor-variation", "pack-floors-tiles", 272, 16, 16, 16);
  sliceSubTexture(scene, "pack-dungeon-floor-dark", "pack-floors-tiles", 288, 32, 16, 16);
  sliceSubTexture(scene, "pack-dungeon-brick-furnace", "pack-furnace-atlas", 64, 64, 64, 64);
  sliceSubTexture(scene, "pack-dungeon-brazier", "pack-furnace-atlas", 0, 128, 64, 64);
  sliceSubTexture(scene, "pack-dungeon-sword-rack", "pack-dungeon-props", 0, 32, 48, 32);
  sliceSubTexture(scene, "pack-dungeon-banner-red", "pack-dungeon-tiles", 96, 96, 32, 64);
  sliceSubTexture(scene, "pack-dungeon-banner-blue", "pack-dungeon-tiles", 128, 96, 32, 64);
  sliceSubTexture(scene, "pack-dungeon-banner-green", "pack-dungeon-tiles", 160, 96, 32, 64);
  sliceSubTexture(scene, "pack-merebridge-gate", "pack-dungeon-tiles", 0, 160, 32, 96);
  sliceSubTexture(scene, "pack-anvil-station", "pack-anvil", 76, 24, 92, 76);
  sliceSubTexture(scene, "pack-workbench-station", "pack-workbench", 48, 48, 64, 52);
  sliceSubTexture(scene, "pack-boulder-grey", "pack-rocks", 96, 16, 32, 48);
  sliceSubTexture(scene, "pack-rock-grey", "pack-rocks", 128, 16, 32, 36);
  sliceSubTexture(scene, "pack-crystal-spire", "pack-rocks", 144, 256, 32, 48);
  sliceSubTexture(scene, "pack-crystal-small", "pack-rocks", 176, 272, 32, 32);
  sliceSubTexture(scene, "pack-wooden-bench", "pack-building-props", 16, 160, 32, 16);
  sliceSubTexture(scene, "pack-interior-bed", "pack-interior-props", 0, 286, 32, 52);
  sliceSubTexture(scene, "pack-flowerbox", "pack-building-props", 48, 134, 32, 22);
  sliceSubTexture(scene, "pack-cattails", "pack-vegetation", 144, 160, 16, 32);
  sliceSubTexture(scene, "pack-purple-flower", "pack-vegetation", 192, 144, 16, 32);
  sliceSubTexture(scene, "pack-fern-herb", "pack-vegetation", 80, 144, 16, 32);
  sliceSubTexture(scene, "pack-red-flower", "pack-vegetation", 64, 336, 16, 16);
  sliceSubTexture(scene, "pack-blue-flower", "pack-vegetation", 64, 368, 16, 16);
  sliceSubTexture(scene, "pack-gold-flower", "pack-vegetation", 64, 384, 16, 16);
  sliceSubTexture(scene, "pack-brown-mineral", "pack-rocks", 32, 16, 32, 36);
  sliceSubTexture(scene, "pack-mushroom-cluster", "pack-vegetation", 0, 320, 32, 32);
  sliceSubTexture(scene, "pack-ladle-furniture-set", "pack-furniture", 0, 624, 64, 64);
  sliceSubTexture(scene, "pack-ladle-prep-counter", "pack-furniture", 0, 16, 48, 32);
  // Small native-scale storage props from the Furniture sheet's 16px grid.
  // These complete crops are used for Lowharbor's dockside supply stack.
  sliceSubTexture(scene, "pack-harbor-crate", "pack-furniture", 720, 72, 16, 24);
  sliceSubTexture(scene, "pack-harbor-barrel", "pack-furniture", 752, 72, 16, 24);
  sliceSubTexture(scene, "pack-ladle-pan", "pack-pan-static", 0, 0, 32, 32);
  sliceSubTexture(scene, "pack-ladle-pot", "pack-pan-static", 32, 0, 32, 32);
  sliceSubTexture(scene, "pack-ladle-produce", "pack-farm", 320, 0, 48, 48);
  sliceSubTexture(scene, "weapon-ashwood_staff", "pack-weapons-wood", 96, 20, 16, 44);
  sliceSubTexture(scene, "weapon-creekstone_spear", "pack-weapons-wood", 64, 0, 16, 48);
  // A complete wooden maul crop from the supplied Wood weapons sheet.
  sliceSubTexture(scene, "weapon-chainbreaker_maul", "pack-weapons-wood", 48, 16, 16, 48);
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

  const attackWeaponSheets = [
    ["equipment-scrap-sword", "equipment-scrap-sword-outline", 32, 32, 24],
    ["equipment-neon-katana", "equipment-neon-katana-outline", 32, 32, 20],
    ["equipment-mecha-greatsword", "equipment-mecha-greatsword-outline", 32, 32, 21],
    ["equipment-chainsaw-sword", "equipment-chainsaw-sword-outline", 32, 32, 24],
    ["equipment-solar-blade", "equipment-solar-blade-outline", 32, 32, 24],
    ["equipment-void-blade", "equipment-void-blade-outline", 32, 32, 24],
    ["equipment-vibro-blade", "equipment-vibro-blade-outline", 32, 32, 24],
    ["equipment-plasma-cleaver", "equipment-plasma-cleaver-outline", 32, 32, 24],
  ] as const;
  for (const [source, target, width, height, frames] of attackWeaponSheets) {
    createOutlinedWeaponFrames(scene, source, target, width, height, frames);
  }

  const existingWeaponCrops = [
    ["weapon-ashwood_staff", "weapon-ashwood_staff-outline"],
    ["weapon-creekstone_spear", "weapon-creekstone_spear-outline"],
    ["weapon-chainbreaker_maul", "weapon-chainbreaker_maul-outline"],
    ["weapon-bonebound_blade", "weapon-bonebound_blade-outline"],
    ["weapon-quartz_edge", "weapon-quartz_edge-outline"],
  ] as const;
  for (const [source, target] of existingWeaponCrops) {
    const texture = scene.textures.get(source);
    if (texture !== null) {
      const frame = texture.get(texture.firstFrame);
      createOutlinedWeaponFrames(scene, source, target, frame.cutWidth, frame.cutHeight, 1);
    }
  }
}

/** Builds an in-memory outlined copy; source pack pixels remain untouched. */
function createOutlinedWeaponFrames(
  scene: Phaser.Scene,
  sourceKey: string,
  targetKey: string,
  frameWidth: number,
  frameHeight: number,
  frameCount: number,
): void {
  if (scene.textures.exists(targetKey) || !scene.textures.exists(sourceKey)) return;
  const source = scene.textures.get(sourceKey).getSourceImage();
  if (!(source instanceof HTMLImageElement) && !(source instanceof HTMLCanvasElement)) return;

  const pad = 1;
  const outlinedWidth = frameWidth + pad * 2;
  const outlinedHeight = frameHeight + pad * 2;
  const canvasTexture = scene.textures.createCanvas(
    targetKey,
    outlinedWidth * frameCount,
    outlinedHeight,
  );
  if (canvasTexture === null) return;

  const output = canvasTexture.getContext();
  output.imageSmoothingEnabled = false;
  for (let frame = 0; frame < frameCount; frame += 1) {
    const tile = document.createElement("canvas");
    tile.width = outlinedWidth;
    tile.height = outlinedHeight;
    const tileContext = tile.getContext("2d");
    if (tileContext === null) continue;
    tileContext.imageSmoothingEnabled = false;
    tileContext.drawImage(
      source,
      frame * frameWidth,
      0,
      frameWidth,
      frameHeight,
      pad,
      pad,
      frameWidth,
      frameHeight,
    );
    const pixels = tileContext.getImageData(0, 0, outlinedWidth, outlinedHeight);
    addPixelOutline(pixels.data, outlinedWidth, outlinedHeight);
    tileContext.putImageData(pixels, 0, 0);
    output.drawImage(tile, frame * outlinedWidth, 0);
    canvasTexture.add(
      String(frame),
      0,
      frame * outlinedWidth,
      0,
      outlinedWidth,
      outlinedHeight,
    );
  }
  canvasTexture.refresh();
}
