import { loadAudioSettings, saveAudioSettings } from "./AudioSettings";

export type MusicZone =
  | "village"
  | "exploration"
  | "mystery"
  | "whispering-hollow"
  | "combat"
  | "boss"
  | "lowharbor"
  | "hollow-combat"
  | "gale-buildup"
  | "gale-battle";

export interface MusicTrack {
  readonly id?: string;
  readonly title: string;
  readonly src: string;
  readonly zones?: readonly MusicZone[];
  readonly loop?: boolean;
  // The default track for its zones: played on entering a matching zone and on
  // returning from higher-priority music, rather than being a random rotation
  // entry. Other tracks in the zone remain available as alternatives.
  readonly isDefault?: boolean;
}

export type SoundtrackStatus = "locked" | "loading" | "playing" | "off" | "error";

export interface SoundtrackSnapshot {
  readonly enabled: boolean;
  readonly volume: number;
  readonly currentIndex: number;
  readonly trackCount: number;
  readonly trackTitle: string;
  readonly zone: MusicZone;
  readonly status: SoundtrackStatus;
  readonly error: string | null;
}

type SnapshotListener = (snapshot: SoundtrackSnapshot) => void;

const CROSSFADE_MS = 750;
const FADE_TICK_MS = 35;

export function createMossvaleTracks(baseUrl: string): readonly MusicTrack[] {
  return [
    {
      id: "mossvale-theme-01",
      title: "Sunlit Mossvale I",
      src: `${baseUrl}audio/music/mossvale-theme-01.mp3`,
      zones: ["village", "exploration"],
    },
    {
      id: "mossvale-theme-02",
      title: "Sunlit Mossvale II",
      src: `${baseUrl}audio/music/mossvale-theme-02.mp3`,
      zones: ["village", "exploration"],
    },
    {
      id: "path-through-the-woods",
      title: "The Path Through the Woods",
      src: `${baseUrl}audio/music/path-through-the-woods.mp3`,
      zones: ["exploration", "village"],
    },
    // Calm ambient exploration tracks (Audio/Music). Non-looping so the pool
    // rotates through them with a clean crossfade and never repeats back-to-back.
    {
      id: "sunlight-through-leaves",
      title: "Sunlight Through Leaves",
      src: `${baseUrl}audio/music/sunlight-through-leaves.ogg`,
      zones: ["village", "exploration"],
    },
    {
      id: "gentle-breeze",
      title: "Gentle Breeze",
      src: `${baseUrl}audio/music/gentle-breeze.ogg`,
      zones: ["village", "exploration"],
    },
    {
      id: "wildflowers-by-the-river",
      title: "Wildflowers By The River",
      src: `${baseUrl}audio/music/wildflowers-by-the-river.ogg`,
      zones: ["village", "exploration"],
    },
    {
      id: "golden-gleam",
      title: "Golden Gleam",
      src: `${baseUrl}audio/music/golden-gleam.ogg`,
      zones: ["village", "exploration"],
    },
    {
      id: "evening-harmony",
      title: "Evening Harmony",
      src: `${baseUrl}audio/music/evening-harmony.ogg`,
      zones: ["village", "exploration"],
      isDefault: true,
    },
    {
      id: "drifting-memories",
      title: "Drifting Memories",
      src: `${baseUrl}audio/music/drifting-memories.ogg`,
      zones: ["village", "exploration"],
    },
    {
      id: "wanderers-tale",
      title: "Wanderer's Tale",
      src: `${baseUrl}audio/music/wanderers-tale.ogg`,
      zones: ["exploration", "village"],
    },
    {
      id: "what-clouds-are-made-of",
      title: "What Clouds Are Made Of",
      src: `${baseUrl}audio/music/what-clouds-are-made-of.ogg`,
      zones: ["village", "exploration"],
    },
    // Additional calm pastoral tracks from the Music library. Light, warm and
    // unobtrusive — they broaden the village/exploration rotation without
    // disturbing the identity of the core Mossvale themes.
    {
      id: "chickens-in-the-meadow",
      title: "Chickens In The Meadow",
      src: `${baseUrl}audio/music/chickens-in-the-meadow.ogg`,
      zones: ["village", "exploration"],
    },
    {
      id: "cuddle-clouds",
      title: "Cuddle Clouds",
      src: `${baseUrl}audio/music/cuddle-clouds.ogg`,
      zones: ["village", "exploration"],
    },
    {
      id: "ducks-in-a-pond",
      title: "Ducks In A Pond",
      src: `${baseUrl}audio/music/ducks-in-a-pond.ogg`,
      zones: ["village", "exploration"],
    },
    {
      id: "fabric-of-life",
      title: "Fabric Of Life",
      src: `${baseUrl}audio/music/fabric-of-life.ogg`,
      zones: ["village", "exploration"],
    },
    {
      id: "far-far-away",
      title: "Far Far Away",
      src: `${baseUrl}audio/music/far-far-away.ogg`,
      zones: ["village", "exploration"],
    },
    {
      id: "floating-dream",
      title: "Floating Dream",
      src: `${baseUrl}audio/music/floating-dream.ogg`,
      zones: ["village", "exploration"],
    },
    {
      id: "forgotten-biomes",
      title: "Forgotten Biomes",
      src: `${baseUrl}audio/music/forgotten-biomes.ogg`,
      zones: ["village", "exploration"],
    },
    {
      id: "pineapple-under-the-sea",
      title: "Pineapple Under The Sea",
      src: `${baseUrl}audio/music/pineapple-under-the-sea.ogg`,
      zones: ["village", "exploration"],
    },
    {
      id: "polar-lights",
      title: "Polar Lights",
      src: `${baseUrl}audio/music/polar-lights.ogg`,
      zones: ["village", "exploration"],
    },
    {
      id: "sheep",
      title: "Sheep",
      src: `${baseUrl}audio/music/sheep.ogg`,
      zones: ["village", "exploration"],
    },
    {
      id: "strange-worlds",
      title: "Strange Worlds",
      src: `${baseUrl}audio/music/strange-worlds.ogg`,
      zones: ["village", "exploration"],
    },
    {
      id: "wind-over-the-trees",
      title: "Wind Over The Trees",
      src: `${baseUrl}audio/music/wind-over-the-trees.ogg`,
      zones: ["village", "exploration"],
    },
    {
      id: "whispers-of-the-ancient-wood-01",
      title: "Whispers of the Ancient Wood I",
      src: `${baseUrl}audio/music/whispers-of-the-ancient-wood-01.mp3`,
      zones: ["mystery"],
    },
    {
      id: "whispers-of-the-ancient-wood-02",
      title: "Whispers of the Ancient Wood II",
      src: `${baseUrl}audio/music/whispers-of-the-ancient-wood-02.mp3`,
      zones: ["mystery"],
    },
    {
      id: "whispering-woods",
      title: "Whispering Woods",
      src: `${baseUrl}audio/music/whispering-woods.ogg`,
      zones: ["mystery"],
    },
    {
      id: "wilderness-encounter",
      title: "Wilderness Encounter",
      src: `${baseUrl}audio/music/wilderness-encounter.mp3`,
      zones: ["combat", "boss"],
    },
    {
      id: "the-forgotten-sanctuary",
      title: "The Forgotten Sanctuary",
      src: `${baseUrl}audio/music/the-forgotten-sanctuary.mp3`,
      zones: ["whispering-hollow"],
      loop: true,
    },
    {
      id: "the-world-beneath",
      title: "The World Beneath",
      src: `${baseUrl}audio/music/the-world-beneath.mp3`,
      zones: ["hollow-combat"],
      loop: true,
    },
    {
      id: "lowharbor-coast-theme",
      title: "The Path to the Sunken Ruin",
      src: `${baseUrl}audio/music/lowharbor-theme.mp3`,
      zones: ["lowharbor"],
      loop: true,
    },
    {
      id: "gale-buildup",
      title: "The Gale Keeper Wakes",
      src: `${baseUrl}audio/music/gale-buildup.mp3`,
      zones: ["gale-buildup"],
      loop: false,
    },
    {
      id: "gale-battle",
      title: "Feel My Wrath",
      src: `${baseUrl}audio/music/gale-battle.mp3`,
      zones: ["gale-battle"],
      loop: true,
    },
  ];
}

function errorName(error: unknown): string {
  if (error instanceof DOMException || error instanceof Error) {
    return error.name;
  }

  return "";
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export class SoundtrackController {
  private readonly audio: HTMLAudioElement[];
  private readonly endedHandlers: Array<() => void> = [];
  private readonly errorHandlers: Array<() => void> = [];
  private readonly failedTracks = new Set<number>();
  private readonly listeners = new Set<SnapshotListener>();
  private readonly fadeTimers = new Map<number, number>();
  private currentIndex = 0;
  private regionalZone: MusicZone = "village";
  private encounterZone: "combat" | "boss" | "hollow-combat" | "gale-buildup" | "gale-battle" | null = null;
  private preCombatTrackIndex: number | null = null;
  private enabled: boolean;
  private unlocked = false;
  private volume: number;
  private status: SoundtrackStatus = "locked";
  private lastError: string | null = null;
  private playAttempt = 0;
  private disposed = false;

  constructor(private readonly tracks: readonly MusicTrack[]) {
    if (tracks.length === 0) {
      throw new Error("The soundtrack playlist must contain at least one track.");
    }

    const saved = loadAudioSettings();
    this.enabled = saved.musicEnabled;
    this.volume = saved.musicVolume;
    this.status = this.enabled ? "locked" : "off";

    this.audio = tracks.map((track, index) => {
      const audio = new Audio(track.src);
      audio.preload = "none";
      audio.loop = track.loop ?? false;
      audio.volume = this.volume;
      audio.setAttribute("playsinline", "");

      const endedHandler = (): void => this.handleTrackEnded(index);
      const errorHandler = (): void => this.handleTrackError(index);
      this.endedHandlers.push(endedHandler);
      this.errorHandlers.push(errorHandler);
      audio.addEventListener("ended", endedHandler);
      audio.addEventListener("error", errorHandler);

      return audio;
    });

    // Start on the zone's default track (Evening Harmony for Mossvale) so
    // entering the village plays it without waiting for a rotation step.
    const defaultIndex = this.findDefaultTrackForZone(this.regionalZone);
    if (defaultIndex !== null) {
      this.currentIndex = defaultIndex;
    }
  }

  subscribe(listener: SnapshotListener): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());

    return () => this.listeners.delete(listener);
  }

  getSnapshot(): SoundtrackSnapshot {
    const currentTrack = this.tracks[this.currentIndex];

    return {
      enabled: this.enabled,
      volume: this.volume,
      currentIndex: this.currentIndex,
      trackCount: this.tracks.length,
      trackTitle: currentTrack?.title ?? "Unknown track",
      zone: this.activeZone,
      status: this.status,
      error: this.lastError,
    };
  }

  private get activeZone(): MusicZone {
    return this.encounterZone ?? this.regionalZone;
  }

  unlockFromUserGesture(): void {
    if (this.disposed || this.unlocked) {
      return;
    }

    this.unlocked = true;
    if (this.enabled) {
      this.playCurrentTrack(false);
    } else {
      this.notify();
    }
  }

  setZone(zone: MusicZone): void {
    if (this.disposed || this.regionalZone === zone) {
      return;
    }

    this.regionalZone = zone;
    if (this.encounterZone !== null) {
      return;
    }

    const currentTrack = this.tracks[this.currentIndex];
    const currentMatchesZone =
      currentTrack?.zones === undefined || currentTrack.zones.includes(zone);

    if (currentMatchesZone) {
      this.notify();
      return;
    }

    const nextIndex =
      this.findDefaultTrackForZone(zone) ??
      this.findAvailableTrackForZone(zone, this.currentIndex);
    if (nextIndex !== null && nextIndex !== this.currentIndex) {
      this.selectTrack(nextIndex, true);
    } else {
      this.notify();
    }
  }

  setCombatEncounter(active: boolean, zone: "combat" | "boss" | "hollow-combat" | "gale-buildup" | "gale-battle" = "combat"): void {
    if (this.disposed) {
      return;
    }

    if (active) {
      if (this.encounterZone === zone) {
        return;
      }
      if (this.encounterZone === null) {
        this.preCombatTrackIndex = this.currentIndex;
      }
      this.encounterZone = zone;
      // Warm the follow-on track so the buildup -> battle transition has no
      // load gap (each gale zone owns a single distinct track).
      if (zone === "gale-buildup") {
        this.preloadZone("gale-battle");
      }
      const combatIndex = this.findAvailableTrackForZone(zone, this.currentIndex);
      if (combatIndex !== null && combatIndex !== this.currentIndex) {
        this.selectTrack(combatIndex, true);
      } else {
        this.notify();
      }
      return;
    }

    if (this.encounterZone === null) {
      return;
    }
    this.encounterZone = null;

    const savedIdx = this.preCombatTrackIndex;
    this.preCombatTrackIndex = null;
    const savedTrack = savedIdx !== null ? this.tracks[savedIdx] : undefined;
    const savedValid =
      savedIdx !== null &&
      savedTrack !== undefined &&
      !this.failedTracks.has(savedIdx) &&
      (savedTrack.zones === undefined || savedTrack.zones.includes(this.regionalZone));

    const targetIndex =
      this.findDefaultTrackForZone(this.regionalZone) ??
      (savedValid
        ? savedIdx
        : this.findAvailableTrackForZone(this.regionalZone, this.currentIndex));
    if (targetIndex !== null && targetIndex !== this.currentIndex) {
      this.selectTrack(targetIndex, true);
    } else {
      this.notify();
    }
  }

  setEnabled(enabled: boolean): void {
    if (this.disposed || this.enabled === enabled) {
      return;
    }

    this.enabled = enabled;
    this.lastError = null;
    saveAudioSettings({ musicEnabled: enabled });

    if (!enabled) {
      this.fadeOutAllAndPause();
      this.status = "off";
      this.notify();
      return;
    }

    if (this.unlocked) {
      this.playCurrentTrack(true);
    } else {
      this.status = "locked";
      this.notify();
    }
  }

  setVolume(volume: number): void {
    if (this.disposed) {
      return;
    }

    this.volume = Math.min(1, Math.max(0, Math.round(volume * 100) / 100));
    saveAudioSettings({ musicVolume: this.volume });
    const currentAudio = this.audio[this.currentIndex];
    if (currentAudio !== undefined && !this.fadeTimers.has(this.currentIndex)) {
      currentAudio.volume = this.volume;
    }
    this.notify();
  }

  selectPrevious(): void {
    this.selectTrack(
      (this.currentIndex - 1 + this.tracks.length) % this.tracks.length,
      true,
    );
  }

  selectNext(): void {
    this.selectTrack((this.currentIndex + 1) % this.tracks.length, true);
  }

  dispose(): void {
    if (this.disposed) {
      return;
    }

    this.disposed = true;
    this.clearAllFades();
    this.pauseAll();
    this.audio.forEach((audio, index) => {
      const endedHandler = this.endedHandlers[index];
      const errorHandler = this.errorHandlers[index];

      if (endedHandler !== undefined) {
        audio.removeEventListener("ended", endedHandler);
      }
      if (errorHandler !== undefined) {
        audio.removeEventListener("error", errorHandler);
      }
    });
    this.listeners.clear();
  }

  private selectTrack(index: number, crossfade: boolean): void {
    if (this.disposed || this.tracks.length < 2 || index === this.currentIndex) {
      return;
    }

    const previousIndex = this.currentIndex;
    this.currentIndex = index;
    this.lastError = null;
    const selectedAudio = this.audio[index];
    if (selectedAudio !== undefined && selectedAudio.readyState > 0) {
      selectedAudio.currentTime = 0;
    }

    if (crossfade && this.enabled && this.unlocked) {
      this.fadeOutTrack(previousIndex);
    } else {
      this.pauseAllExcept(index);
    }

    if (!this.enabled) {
      this.status = "off";
      this.notify();
      return;
    }

    if (this.unlocked) {
      this.playCurrentTrack(crossfade);
    } else {
      this.status = "locked";
      this.notify();
    }
  }

  private playCurrentTrack(fadeIn: boolean): void {
    if (this.disposed || !this.enabled) {
      return;
    }

    const audio = this.audio[this.currentIndex];
    const track = this.tracks[this.currentIndex];
    if (audio === undefined || track === undefined) {
      throw new Error(`The soundtrack track at index ${this.currentIndex} is missing.`);
    }

    if (this.failedTracks.has(this.currentIndex)) {
      const nextIndex = this.findAvailableTrackForZone(this.activeZone, this.currentIndex);
      if (nextIndex === null) {
        this.status = "error";
        this.notify();
        return;
      }

      this.currentIndex = nextIndex;
      this.notify();
      this.playCurrentTrack(fadeIn);
      return;
    }

    const attempt = ++this.playAttempt;
    const playingIndex = this.currentIndex;
    this.clearFade(playingIndex);
    this.prepareTrack(playingIndex);
    const nextIndex = this.findAvailableTrackForZone(this.activeZone, playingIndex);
    if (nextIndex !== null && nextIndex !== playingIndex) {
      this.prepareTrack(nextIndex);
    }

    audio.volume = fadeIn ? 0 : this.volume;
    this.status = "loading";
    this.notify();

    void audio.play().then(
      () => {
        if (attempt !== this.playAttempt || this.disposed || !this.enabled) {
          audio.pause();
          return;
        }

        if (fadeIn) {
          this.fadeInTrack(playingIndex);
        } else {
          audio.volume = this.volume;
        }

        this.status = "playing";
        this.lastError = null;
        this.notify();
      },
      (error: unknown) => {
        if (attempt !== this.playAttempt || this.disposed) {
          return;
        }

        if (errorName(error) === "NotAllowedError") {
          this.unlocked = false;
          this.status = "locked";
          this.notify();
          return;
        }

        this.reportTrackError(playingIndex, errorMessage(error));
      },
    );
  }

  private handleTrackEnded(index: number): void {
    if (!this.disposed && this.enabled && index === this.currentIndex) {
      this.playNextAvailableTrack();
    }
  }

  private handleTrackError(index: number): void {
    const mediaError = this.audio[index]?.error;
    const message = mediaError?.message || `Media error ${mediaError?.code ?? "unknown"}`;
    this.reportTrackError(index, message);
  }

  private reportTrackError(index: number, detail: string): void {
    if (this.failedTracks.has(index)) {
      return;
    }

    this.failedTracks.add(index);
    const title = this.tracks[index]?.title ?? `Track ${index + 1}`;
    const message = `Unable to play "${title}": ${detail}`;
    console.error(message);

    if (index !== this.currentIndex) {
      return;
    }

    this.lastError = message;
    const nextIndex = this.findAvailableTrackForZone(this.activeZone, index);
    if (this.enabled && this.unlocked && nextIndex !== null) {
      this.currentIndex = nextIndex;
      this.playCurrentTrack(true);
      return;
    }

    this.status = "error";
    this.notify();
  }

  private playNextAvailableTrack(): void {
    const nextIndex = this.findAvailableTrackForZone(this.activeZone, this.currentIndex);
    if (nextIndex === null) {
      this.status = "error";
      this.lastError = "No playable tracks remain in the soundtrack.";
      this.notify();
      return;
    }

    this.currentIndex = nextIndex;
    const nextAudio = this.audio[nextIndex];
    if (nextAudio !== undefined && nextAudio.readyState > 0) {
      nextAudio.currentTime = 0;
    }
    this.playCurrentTrack(true);
  }

  private findDefaultTrackForZone(zone: MusicZone): number | null {
    for (let index = 0; index < this.tracks.length; index += 1) {
      const track = this.tracks[index];
      if (
        track?.isDefault &&
        !this.failedTracks.has(index) &&
        (track.zones === undefined || track.zones.includes(zone))
      ) {
        return index;
      }
    }
    return null;
  }

  private findAvailableTrackForZone(zone: MusicZone, fromIndex: number): number | null {
    // Prefer tracks belonging to the active zone without repeating fromIndex
    for (let offset = 1; offset < this.tracks.length; offset += 1) {
      const index = (fromIndex + offset) % this.tracks.length;
      const track = this.tracks[index];
      const matchesZone = track?.zones === undefined || track.zones.includes(zone);
      if (matchesZone && !this.failedTracks.has(index)) {
        return index;
      }
    }

    // If only one track exists for the zone (and it's not failed), allow replaying it
    const currentTrack = this.tracks[fromIndex];
    if (
      (currentTrack?.zones === undefined || currentTrack.zones.includes(zone)) &&
      !this.failedTracks.has(fromIndex)
    ) {
      return fromIndex;
    }

    // Fallback to any non-failed track
    for (let offset = 1; offset <= this.tracks.length; offset += 1) {
      const index = (fromIndex + offset) % this.tracks.length;
      if (!this.failedTracks.has(index)) {
        return index;
      }
    }

    return null;
  }

  private prepareTrack(index: number): void {
    const audio = this.audio[index];
    if (audio !== undefined && audio.networkState === 0) {
      audio.preload = "auto";
      audio.load();
    }
  }

  preloadZone(zone: MusicZone): void {
    this.tracks.forEach((track, index) => {
      if (track.zones !== undefined && track.zones.includes(zone)) {
        this.prepareTrack(index);
      }
    });
  }

  private fadeInTrack(index: number): void {
    const audio = this.audio[index];
    if (audio === undefined) {
      return;
    }
    this.clearFade(index);
    const steps = Math.max(1, Math.round(CROSSFADE_MS / FADE_TICK_MS));
    let step = 0;
    const timer = window.setInterval(() => {
      if (this.disposed || index !== this.currentIndex || !this.enabled) {
        this.clearFade(index);
        return;
      }
      step += 1;
      const ratio = Math.min(1, step / steps);
      audio.volume = this.volume * ratio;
      if (step >= steps) {
        this.clearFade(index);
      }
    }, FADE_TICK_MS);
    this.fadeTimers.set(index, timer);
  }

  private fadeOutTrack(index: number): void {
    const audio = this.audio[index];
    if (audio === undefined || audio.paused) {
      return;
    }
    this.clearFade(index);
    const startVolume = audio.volume;
    const steps = Math.max(1, Math.round(CROSSFADE_MS / FADE_TICK_MS));
    let step = 0;
    const timer = window.setInterval(() => {
      if (this.disposed) {
        this.clearFade(index);
        return;
      }
      step += 1;
      const ratio = Math.max(0, 1 - step / steps);
      audio.volume = startVolume * ratio;
      if (step >= steps) {
        audio.pause();
        audio.volume = this.volume;
        this.clearFade(index);
      }
    }, FADE_TICK_MS);
    this.fadeTimers.set(index, timer);
  }

  private fadeOutAllAndPause(): void {
    this.playAttempt += 1;
    this.audio.forEach((_, index) => this.fadeOutTrack(index));
  }

  private clearFade(index: number): void {
    const timer = this.fadeTimers.get(index);
    if (timer !== undefined) {
      window.clearInterval(timer);
      this.fadeTimers.delete(index);
    }
  }

  private clearAllFades(): void {
    this.fadeTimers.forEach((timer) => window.clearInterval(timer));
    this.fadeTimers.clear();
  }

  private pauseAllExcept(keepIndex: number): void {
    this.playAttempt += 1;
    this.audio.forEach((audio, index) => {
      if (index !== keepIndex) {
        this.clearFade(index);
        audio.pause();
      }
    });
  }

  private pauseAll(): void {
    this.playAttempt += 1;
    this.audio.forEach((audio) => audio.pause());
  }

  private notify(): void {
    const snapshot = this.getSnapshot();
    this.listeners.forEach((listener) => listener(snapshot));
  }
}
