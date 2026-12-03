export interface AudioSettings {
  readonly musicEnabled: boolean;
  readonly musicVolume: number;
  readonly sfxEnabled: boolean;
  readonly sfxVolume: number;
}

export const AUDIO_SETTINGS_STORAGE_KEY = "qlab.audio-settings";

export const DEFAULT_AUDIO_SETTINGS: AudioSettings = {
  musicEnabled: true,
  musicVolume: 0.3,
  sfxEnabled: true,
  sfxVolume: 0.7,
};

function clampVolume(value: unknown, fallback: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.min(1, Math.max(0, Math.round(value * 100) / 100));
}

export function loadAudioSettings(
  storage: Pick<Storage, "getItem"> | null | undefined =
    typeof window !== "undefined" ? window.localStorage : null,
): AudioSettings {
  if (storage === null || storage === undefined) {
    return DEFAULT_AUDIO_SETTINGS;
  }

  try {
    const raw = storage.getItem(AUDIO_SETTINGS_STORAGE_KEY);
    if (raw === null) {
      return DEFAULT_AUDIO_SETTINGS;
    }
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) {
      return DEFAULT_AUDIO_SETTINGS;
    }
    const record = parsed as Record<string, unknown>;
    return {
      musicEnabled:
        typeof record.musicEnabled === "boolean"
          ? record.musicEnabled
          : DEFAULT_AUDIO_SETTINGS.musicEnabled,
      musicVolume: clampVolume(
        record.musicVolume,
        DEFAULT_AUDIO_SETTINGS.musicVolume,
      ),
      sfxEnabled:
        typeof record.sfxEnabled === "boolean"
          ? record.sfxEnabled
          : DEFAULT_AUDIO_SETTINGS.sfxEnabled,
      sfxVolume: clampVolume(record.sfxVolume, DEFAULT_AUDIO_SETTINGS.sfxVolume),
    };
  } catch {
    return DEFAULT_AUDIO_SETTINGS;
  }
}

export function saveAudioSettings(
  patch: Partial<AudioSettings>,
  storage: Pick<Storage, "getItem" | "setItem"> | null | undefined =
    typeof window !== "undefined" ? window.localStorage : null,
): AudioSettings {
  const current = loadAudioSettings(storage);
  const next: AudioSettings = {
    musicEnabled:
      typeof patch.musicEnabled === "boolean"
        ? patch.musicEnabled
        : current.musicEnabled,
    musicVolume:
      patch.musicVolume !== undefined
        ? clampVolume(patch.musicVolume, current.musicVolume)
        : current.musicVolume,
    sfxEnabled:
      typeof patch.sfxEnabled === "boolean"
        ? patch.sfxEnabled
        : current.sfxEnabled,
    sfxVolume:
      patch.sfxVolume !== undefined
        ? clampVolume(patch.sfxVolume, current.sfxVolume)
        : current.sfxVolume,
  };

  if (storage !== null && storage !== undefined) {
    try {
      storage.setItem(AUDIO_SETTINGS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota / private-browsing errors gracefully
    }
  }

  return next;
}
