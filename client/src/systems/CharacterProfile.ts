export interface ExplorerPalette {
  readonly trousers: string;
  readonly boots: string;
  readonly bootHighlight: string;
  readonly outfitOutline: string;
  readonly outfit: string;
  readonly outfitHighlight: string;
  readonly trim: string;
  readonly hairOutline: string;
  readonly hair: string;
  readonly hairHighlight: string;
}

export const PLAYER_APPEARANCES = {
  fern: {
    label: "Fern",
    description: "A moss-green trail coat with brass details.",
    swatch: { hair: "#75503a", outfit: "#4d8062", trim: "#d1ad6b" },
    palette: {
      trousers: "#354437",
      boots: "#463a32",
      bootHighlight: "#c69a66",
      outfitOutline: "#315d4a",
      outfit: "#4d8062",
      outfitHighlight: "#6d9a69",
      trim: "#d1ad6b",
      hairOutline: "#50382f",
      hair: "#75503a",
      hairHighlight: "#c88a59",
    },
  },
  river: {
    label: "River",
    description: "A blue-grey coat for long walks beside the creek.",
    swatch: { hair: "#8b5a3c", outfit: "#537991", trim: "#d9c08a" },
    palette: {
      trousers: "#3b505a",
      boots: "#3a3536",
      bootHighlight: "#bb9b78",
      outfitOutline: "#3a4b5c",
      outfit: "#537991",
      outfitHighlight: "#87acb2",
      trim: "#d9c08a",
      hairOutline: "#4a2c1b",
      hair: "#8b5a3c",
      hairHighlight: "#c48a5e",
    },
  },
  clay: {
    label: "Clay",
    description: "A warm rust coat, softened by worn golden trim.",
    swatch: { hair: "#825143", outfit: "#af6849", trim: "#e0c27d" },
    palette: {
      trousers: "#4c4539",
      boots: "#3e3530",
      bootHighlight: "#c79b63",
      outfitOutline: "#6d4536",
      outfit: "#af6849",
      outfitHighlight: "#d9925c",
      trim: "#e0c27d",
      hairOutline: "#4a362f",
      hair: "#825143",
      hairHighlight: "#c27d56",
    },
  },
  heather: {
    label: "Heather",
    description: "A sage coat and dusky plum travel gear.",
    swatch: { hair: "#694d6d", outfit: "#718054", trim: "#dbba90" },
    palette: {
      trousers: "#4a4656",
      boots: "#39333a",
      bootHighlight: "#c19377",
      outfitOutline: "#44523e",
      outfit: "#718054",
      outfitHighlight: "#a2b076",
      trim: "#dbba90",
      hairOutline: "#403247",
      hair: "#694d6d",
      hairHighlight: "#a47b94",
    },
  },
} as const satisfies Record<
  string,
  {
    readonly label: string;
    readonly description: string;
    readonly swatch: {
      readonly hair: string;
      readonly outfit: string;
      readonly trim: string;
    };
    readonly palette: ExplorerPalette;
  }
>;

export type PlayerAppearanceId = keyof typeof PLAYER_APPEARANCES;

export const PLAYER_APPEARANCE_IDS = [
  "fern",
  "river",
  "clay",
  "heather",
] as const satisfies readonly PlayerAppearanceId[];

export const DEFAULT_APPEARANCE_ID: PlayerAppearanceId = "fern";
export const CHARACTER_PROFILE_STORAGE_KEY = "qlab.character-profile";
export const MAX_CHARACTER_NAME_LENGTH = 16;

export interface CharacterProfile {
  readonly name: string;
  readonly appearanceId: PlayerAppearanceId;
}

type CharacterProfileStorage = Pick<Storage, "getItem" | "setItem">;

export function isCharacterProfile(value: unknown): value is CharacterProfile {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const profile = value as {
    readonly name?: unknown;
    readonly appearanceId?: unknown;
  };
  return (
    typeof profile.name === "string" &&
    normalizeCharacterName(profile.name) === profile.name &&
    isPlayerAppearanceId(profile.appearanceId)
  );
}

export function isPlayerAppearanceId(
  value: unknown,
): value is PlayerAppearanceId {
  return (
    typeof value === "string" &&
    Object.prototype.hasOwnProperty.call(PLAYER_APPEARANCES, value)
  );
}

export function normalizeCharacterName(input: string): string | null {
  const name = input.trim().replace(/\s+/gu, " ").normalize("NFC");
  const length = Array.from(name).length;

  if (length === 0 || length > MAX_CHARACTER_NAME_LENGTH) {
    return null;
  }

  if (length === 1) {
    return /^[\p{L}\p{N}]$/u.test(name) ? name : null;
  }

  return /^[\p{L}\p{N}][\p{L}\p{M}\p{N} '-]*[\p{L}\p{N}]$/u.test(name)
    ? name
    : null;
}

export function createCharacterProfile(
  name: string,
  appearanceId: unknown,
): CharacterProfile {
  const normalizedName = normalizeCharacterName(name);
  if (normalizedName === null) {
    throw new RangeError(
      "Use 1–16 letters or numbers, spaces, apostrophes, or hyphens for the character name.",
    );
  }

  if (!isPlayerAppearanceId(appearanceId)) {
    throw new RangeError("Choose one of the available character appearances.");
  }

  return { name: normalizedName, appearanceId };
}

export function loadCharacterProfile(
  storage: CharacterProfileStorage,
): CharacterProfile | null {
  const saved = storage.getItem(CHARACTER_PROFILE_STORAGE_KEY);
  if (saved === null) {
    return null;
  }

  let value: unknown;
  try {
    value = JSON.parse(saved);
  } catch (error) {
    throw new Error("The saved character profile contains invalid JSON.", {
      cause: error,
    });
  }

  if (typeof value !== "object" || value === null) {
    throw new Error("The saved character profile has an invalid shape.");
  }

  const profile = value as {
    readonly name?: unknown;
    readonly appearanceId?: unknown;
  };
  if (typeof profile.name !== "string") {
    throw new Error("The saved character profile has no valid name.");
  }

  return createCharacterProfile(profile.name, profile.appearanceId);
}

export function saveCharacterProfile(
  storage: CharacterProfileStorage,
  profile: CharacterProfile,
): void {
  const validated = createCharacterProfile(profile.name, profile.appearanceId);
  storage.setItem(CHARACTER_PROFILE_STORAGE_KEY, JSON.stringify(validated));
}
