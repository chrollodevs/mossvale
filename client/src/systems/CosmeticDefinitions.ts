export type CapeId =
  | "nature_cape"
  | "storm_cape"
  | "holy_cape"
  | "fire_cape"
  | "crimson_cowl"
  | "arcane_cape"
  | "ice_cape"
  | "necro_cape"
  | "sorcerer_cape"
  | "cleric_cape";

export interface CapeDefinition {
  readonly id: CapeId;
  readonly name: string;
  readonly textureKey: string;
  /** Source timing from the pack README, in milliseconds per frame. */
  readonly frameDurationsMs: readonly number[];
}

const natureDurations = [1700, ...Array<number>(19).fill(130)];
const stormDurations = [1800, 60, 60, 90, 80, 80, 350, 60, 60, 90, 80, 80, 100];
const frameDurations = (count: number, duration = 100): number[] => Array<number>(count).fill(duration);

export const CAPE_DEFINITIONS: Record<CapeId, CapeDefinition> = {
  nature_cape: {
    id: "nature_cape",
    name: "Nature Cape",
    textureKey: "equipment-nature-cape",
    frameDurationsMs: natureDurations,
  },
  storm_cape: {
    id: "storm_cape",
    name: "Storm Cape",
    textureKey: "equipment-storm-cape",
    frameDurationsMs: stormDurations,
  },
  holy_cape: { id: "holy_cape", name: "Holy Cape", textureKey: "equipment-holy-cape", frameDurationsMs: [1600, ...frameDurations(20, 80)] },
  fire_cape: { id: "fire_cape", name: "Fire Cape", textureKey: "equipment-fire-cape", frameDurationsMs: frameDurations(16, 110) },
  crimson_cowl: { id: "crimson_cowl", name: "Crimson Cowl", textureKey: "equipment-crimson-cowl", frameDurationsMs: frameDurations(12, 110) },
  arcane_cape: { id: "arcane_cape", name: "Arcane Cape", textureKey: "equipment-arcane-cape", frameDurationsMs: [1500, ...frameDurations(9), 1000, ...frameDurations(9)] },
  ice_cape: { id: "ice_cape", name: "Ice Cape", textureKey: "equipment-ice-cape", frameDurationsMs: [1800, ...frameDurations(9), 130, 110, 130, 110, 130, 110, 110, 110, 110, 110] },
  necro_cape: { id: "necro_cape", name: "Necro Cape", textureKey: "equipment-necro-cape", frameDurationsMs: [1900, 120, 120, 450, 380, 220, 380, 300, 90, 350, 120, 120] },
  sorcerer_cape: { id: "sorcerer_cape", name: "Sorcerer Cape", textureKey: "equipment-sorcerer-cape", frameDurationsMs: [1800, ...frameDurations(9), 600, ...frameDurations(8)] },
  cleric_cape: { id: "cleric_cape", name: "Cleric Cape", textureKey: "equipment-cleric-cape", frameDurationsMs: [1500, ...frameDurations(10), 500, ...frameDurations(5)] },
};

export function isCapeId(value: unknown): value is CapeId {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(CAPE_DEFINITIONS, value);
}

/** Maps a raw snapshot/join cape id to a known CapeId, or null (none/invalid). */
export function capeIdFromId(value: string): CapeId | null {
  return isCapeId(value) ? value : null;
}
