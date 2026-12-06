import { loadAudioSettings, saveAudioSettings } from "./AudioSettings";
import type { WeaponId } from "../systems/WeaponDefinitions";

export type FootstepSurface = "grass" | "wood" | "dirt" | "mud" | "stone" | "dungeon" | "sand" | "water";

type SoundEffectName =
  | "introduction"
  | "interaction"
  | "dialogue"
  | "ui"
  | "harvest"
  | "mine"
  | "pickup"
  | "bridge"
  | "stone"
  | "creek"
  | "mischief"
  | "sprout"
  | "swing"
  | "swingHeavy"
  | "swingMagic"
  | "swingNeon"
  | "swingMecha"
  | "swingSaw"
  | "swingSolar"
  | "swingVoid"
  | "swingVibro"
  | "swingPlasma"
  | "hit"
  | "playerHit"
  | "enemyDefeat"
  | "cookOops"
  | "cookWarning"
  | "cookRecover"
  | "cookComboBright"
  | "cookComboStrong"
  | "cookComboPeak"
  | "cookServe"
  | "cookExcellent"
  | "miss"
  | "dodge"
  | "hitHeavy"
  | "hitBone"
  | "hitMagic"
  | "hitArmor"
  | "container"
  | "craft"
  | "equip"
  | "door"
  | "bossWindup"
  | "bossProjectile"
  | "bossSummon"
  | "bossPhase"
  | "bossHurt"
  | "bossDeath"
  | "necromancerWindup"
  | "necromancerProjectile"
  | "necromancerSummon"
  | "necromancerPhase"
  | "necromancerHurt"
  | "necromancerDeath"
  | "victory";

export interface SfxSnapshot {
  readonly enabled: boolean;
  readonly volume: number;
}

export interface AmbientSnapshot {
  readonly enabled: boolean;
  readonly volume: number;
}

type SfxListener = (snapshot: SfxSnapshot) => void;
type AmbientListener = (snapshot: AmbientSnapshot) => void;

interface Tone {
  readonly frequency: number;
  readonly delay: number;
  readonly duration: number;
  readonly volume: number;
  readonly type: OscillatorType;
}

const SOUND_EFFECTS: Record<SoundEffectName, readonly Tone[]> = {
  introduction: [
    { frequency: 392, delay: 0, duration: 0.52, volume: 0.22, type: "triangle" },
    { frequency: 494, delay: 0.11, duration: 0.52, volume: 0.22, type: "triangle" },
    { frequency: 587, delay: 0.22, duration: 0.52, volume: 0.22, type: "triangle" },
    { frequency: 784, delay: 0.33, duration: 0.52, volume: 0.22, type: "triangle" },
  ],
  interaction: [
    { frequency: 392, delay: 0, duration: 0.14, volume: 0.24, type: "sine" },
    { frequency: 587, delay: 0.05, duration: 0.18, volume: 0.2, type: "triangle" },
  ],
  dialogue: [
    { frequency: 523, delay: 0, duration: 0.055, volume: 0.15, type: "sine" },
  ],
  ui: [
    { frequency: 523, delay: 0, duration: 0.055, volume: 0.14, type: "sine" },
    { frequency: 659, delay: 0.025, duration: 0.065, volume: 0.11, type: "sine" },
  ],
  harvest: [
    { frequency: 440, delay: 0, duration: 0.07, volume: 0.18, type: "sine" },
    { frequency: 659, delay: 0.045, duration: 0.11, volume: 0.16, type: "triangle" },
  ],
  mine: [
    { frequency: 196, delay: 0, duration: 0.06, volume: 0.18, type: "triangle" },
    { frequency: 880, delay: 0.015, duration: 0.11, volume: 0.2, type: "sine" },
    { frequency: 1318, delay: 0.045, duration: 0.14, volume: 0.16, type: "sine" },
  ],
  pickup: [
    { frequency: 587, delay: 0, duration: 0.08, volume: 0.2, type: "sine" },
    { frequency: 880, delay: 0.06, duration: 0.14, volume: 0.22, type: "triangle" },
  ],
  bridge: [
    { frequency: 224, delay: 0, duration: 0.12, volume: 0.16, type: "triangle" },
    { frequency: 196, delay: 0.16, duration: 0.1, volume: 0.14, type: "triangle" },
  ],
  stone: [
    { frequency: 330, delay: 0, duration: 0.08, volume: 0.15, type: "triangle" },
  ],
  creek: [
    { frequency: 740, delay: 0, duration: 0.08, volume: 0.14, type: "sine" },
    { frequency: 587, delay: 0.09, duration: 0.1, volume: 0.12, type: "sine" },
  ],
  mischief: [
    { frequency: 659, delay: 0, duration: 0.08, volume: 0.16, type: "sine" },
    { frequency: 880, delay: 0.08, duration: 0.11, volume: 0.15, type: "triangle" },
  ],
  sprout: [
    { frequency: 440, delay: 0, duration: 0.05, volume: 0.14, type: "sine" },
    { frequency: 294, delay: 0.1, duration: 0.12, volume: 0.16, type: "triangle" },
  ],
  swing: [
    { frequency: 310, delay: 0, duration: 0.06, volume: 0.16, type: "triangle" },
    { frequency: 210, delay: 0.03, duration: 0.06, volume: 0.12, type: "sine" },
  ],
  swingHeavy: [
    { frequency: 170, delay: 0, duration: 0.1, volume: 0.12, type: "triangle" },
    { frequency: 120, delay: 0.035, duration: 0.12, volume: 0.1, type: "sine" },
  ],
  swingMagic: [
    { frequency: 610, delay: 0, duration: 0.09, volume: 0.09, type: "sine" },
    { frequency: 840, delay: 0.045, duration: 0.1, volume: 0.075, type: "triangle" },
  ],
  swingNeon: [
    { frequency: 980, delay: 0, duration: 0.035, volume: 0.055, type: "sine" },
    { frequency: 720, delay: 0.025, duration: 0.075, volume: 0.08, type: "triangle" },
  ],
  swingMecha: [
    { frequency: 138, delay: 0, duration: 0.16, volume: 0.13, type: "sawtooth" },
    { frequency: 82, delay: 0.09, duration: 0.18, volume: 0.12, type: "triangle" },
  ],
  swingSaw: [
    { frequency: 118, delay: 0, duration: 0.075, volume: 0.11, type: "square" },
    { frequency: 166, delay: 0.055, duration: 0.09, volume: 0.09, type: "sawtooth" },
    { frequency: 112, delay: 0.12, duration: 0.085, volume: 0.1, type: "square" },
  ],
  swingSolar: [
    { frequency: 360, delay: 0, duration: 0.055, volume: 0.08, type: "triangle" },
    { frequency: 520, delay: 0.035, duration: 0.12, volume: 0.1, type: "sine" },
  ],
  swingVoid: [
    { frequency: 92, delay: 0, duration: 0.13, volume: 0.1, type: "sine" },
    { frequency: 410, delay: 0.065, duration: 0.11, volume: 0.065, type: "triangle" },
  ],
  swingVibro: [
    { frequency: 720, delay: 0, duration: 0.035, volume: 0.06, type: "square" },
    { frequency: 860, delay: 0.04, duration: 0.035, volume: 0.06, type: "square" },
    { frequency: 960, delay: 0.08, duration: 0.075, volume: 0.075, type: "sine" },
  ],
  swingPlasma: [
    { frequency: 230, delay: 0, duration: 0.075, volume: 0.1, type: "square" },
    { frequency: 480, delay: 0.055, duration: 0.12, volume: 0.08, type: "sawtooth" },
  ],
  hit: [
    { frequency: 190, delay: 0, duration: 0.07, volume: 0.2, type: "square" },
    { frequency: 130, delay: 0.025, duration: 0.08, volume: 0.16, type: "triangle" },
  ],
  playerHit: [
    { frequency: 155, delay: 0, duration: 0.1, volume: 0.22, type: "sawtooth" },
    { frequency: 110, delay: 0.04, duration: 0.11, volume: 0.18, type: "triangle" },
  ],
  enemyDefeat: [
    { frequency: 262, delay: 0, duration: 0.08, volume: 0.18, type: "triangle" },
    { frequency: 330, delay: 0.06, duration: 0.09, volume: 0.18, type: "triangle" },
    { frequency: 440, delay: 0.12, duration: 0.14, volume: 0.16, type: "sine" },
  ],
  cookOops: [
    { frequency: 330, delay: 0, duration: 0.09, volume: 0.13, type: "triangle" },
    { frequency: 247, delay: 0.055, duration: 0.14, volume: 0.12, type: "sine" },
  ],
  cookWarning: [
    { frequency: 370, delay: 0, duration: 0.07, volume: 0.11, type: "triangle" },
    { frequency: 277, delay: 0.055, duration: 0.12, volume: 0.1, type: "sine" },
  ],
  cookRecover: [
    { frequency: 196, delay: 0, duration: 0.13, volume: 0.14, type: "triangle" },
    { frequency: 247, delay: 0.11, duration: 0.12, volume: 0.12, type: "sine" },
  ],
  cookComboBright: [
    { frequency: 659, delay: 0, duration: 0.065, volume: 0.12, type: "sine" },
    { frequency: 880, delay: 0.04, duration: 0.09, volume: 0.1, type: "triangle" },
  ],
  cookComboStrong: [
    { frequency: 784, delay: 0, duration: 0.075, volume: 0.14, type: "triangle" },
    { frequency: 988, delay: 0.045, duration: 0.1, volume: 0.12, type: "sine" },
    { frequency: 1318, delay: 0.1, duration: 0.075, volume: 0.08, type: "triangle" },
  ],
  cookComboPeak: [
    { frequency: 988, delay: 0, duration: 0.085, volume: 0.16, type: "triangle" },
    { frequency: 1318, delay: 0.05, duration: 0.12, volume: 0.13, type: "sine" },
    { frequency: 1568, delay: 0.12, duration: 0.14, volume: 0.11, type: "triangle" },
  ],
  cookServe: [
    { frequency: 523, delay: 0, duration: 0.11, volume: 0.15, type: "triangle" },
    { frequency: 659, delay: 0.09, duration: 0.13, volume: 0.14, type: "sine" },
  ],
  cookExcellent: [
    { frequency: 587, delay: 0, duration: 0.11, volume: 0.16, type: "triangle" },
    { frequency: 784, delay: 0.1, duration: 0.13, volume: 0.15, type: "sine" },
    { frequency: 1175, delay: 0.2, duration: 0.18, volume: 0.12, type: "triangle" },
  ],
  miss: [
    { frequency: 460, delay: 0, duration: 0.055, volume: 0.09, type: "triangle" },
  ],
  dodge: [
    { frequency: 520, delay: 0, duration: 0.06, volume: 0.1, type: "triangle" },
    { frequency: 300, delay: 0.035, duration: 0.055, volume: 0.08, type: "sine" },
  ],
  hitHeavy: [
    { frequency: 115, delay: 0, duration: 0.13, volume: 0.2, type: "triangle" },
    { frequency: 185, delay: 0.012, duration: 0.07, volume: 0.12, type: "square" },
  ],
  hitBone: [
    { frequency: 155, delay: 0, duration: 0.1, volume: 0.14, type: "triangle" },
    { frequency: 720, delay: 0.012, duration: 0.055, volume: 0.1, type: "square" },
  ],
  hitMagic: [
    { frequency: 260, delay: 0, duration: 0.13, volume: 0.14, type: "sine" },
    { frequency: 620, delay: 0.025, duration: 0.11, volume: 0.1, type: "triangle" },
  ],
  hitArmor: [
    { frequency: 135, delay: 0, duration: 0.12, volume: 0.18, type: "triangle" },
    { frequency: 460, delay: 0.012, duration: 0.07, volume: 0.13, type: "square" },
  ],
  container: [
    { frequency: 170, delay: 0, duration: 0.1, volume: 0.14, type: "triangle" },
    { frequency: 310, delay: 0.035, duration: 0.14, volume: 0.1, type: "triangle" },
  ],
  craft: [
    { frequency: 285, delay: 0, duration: 0.055, volume: 0.1, type: "square" },
    { frequency: 587, delay: 0.075, duration: 0.12, volume: 0.13, type: "triangle" },
    { frequency: 784, delay: 0.14, duration: 0.15, volume: 0.1, type: "sine" },
  ],
  equip: [
    { frequency: 340, delay: 0, duration: 0.06, volume: 0.09, type: "triangle" },
    { frequency: 494, delay: 0.045, duration: 0.1, volume: 0.1, type: "sine" },
  ],
  door: [
    { frequency: 130, delay: 0, duration: 0.11, volume: 0.12, type: "triangle" },
    { frequency: 225, delay: 0.07, duration: 0.13, volume: 0.09, type: "triangle" },
  ],
  bossWindup: [
    { frequency: 170, delay: 0, duration: 0.19, volume: 0.12, type: "sawtooth" },
    { frequency: 255, delay: 0.06, duration: 0.21, volume: 0.1, type: "triangle" },
  ],
  bossProjectile: [
    { frequency: 780, delay: 0, duration: 0.055, volume: 0.09, type: "triangle" },
    { frequency: 390, delay: 0.04, duration: 0.11, volume: 0.09, type: "sine" },
  ],
  bossSummon: [
    { frequency: 115, delay: 0, duration: 0.22, volume: 0.13, type: "sawtooth" },
    { frequency: 310, delay: 0.11, duration: 0.16, volume: 0.1, type: "triangle" },
  ],
  bossPhase: [
    { frequency: 196, delay: 0, duration: 0.2, volume: 0.14, type: "triangle" },
    { frequency: 294, delay: 0.12, duration: 0.18, volume: 0.13, type: "sawtooth" },
    { frequency: 440, delay: 0.24, duration: 0.22, volume: 0.11, type: "triangle" },
  ],
  bossHurt: [
    { frequency: 98, delay: 0, duration: 0.13, volume: 0.16, type: "sawtooth" },
    { frequency: 220, delay: 0.02, duration: 0.075, volume: 0.1, type: "triangle" },
  ],
  bossDeath: [
    { frequency: 330, delay: 0, duration: 0.12, volume: 0.14, type: "triangle" },
    { frequency: 220, delay: 0.11, duration: 0.18, volume: 0.13, type: "sine" },
    { frequency: 147, delay: 0.28, duration: 0.25, volume: 0.11, type: "triangle" },
  ],
  necromancerWindup: [
    { frequency: 92, delay: 0, duration: 0.25, volume: 0.11, type: "sawtooth" },
    { frequency: 311, delay: 0.06, duration: 0.22, volume: 0.075, type: "sine" },
    { frequency: 466, delay: 0.14, duration: 0.18, volume: 0.055, type: "triangle" },
  ],
  necromancerProjectile: [
    { frequency: 740, delay: 0, duration: 0.065, volume: 0.075, type: "sine" },
    { frequency: 246, delay: 0.035, duration: 0.16, volume: 0.075, type: "triangle" },
    { frequency: 123, delay: 0.09, duration: 0.13, volume: 0.06, type: "sine" },
  ],
  necromancerSummon: [
    { frequency: 73, delay: 0, duration: 0.28, volume: 0.13, type: "sawtooth" },
    { frequency: 146, delay: 0.12, duration: 0.2, volume: 0.09, type: "triangle" },
    { frequency: 220, delay: 0.22, duration: 0.18, volume: 0.065, type: "sine" },
  ],
  necromancerPhase: [
    { frequency: 73, delay: 0, duration: 0.3, volume: 0.12, type: "sawtooth" },
    { frequency: 147, delay: 0.15, duration: 0.28, volume: 0.11, type: "triangle" },
    { frequency: 294, delay: 0.32, duration: 0.24, volume: 0.085, type: "sine" },
    { frequency: 587, delay: 0.45, duration: 0.2, volume: 0.06, type: "triangle" },
  ],
  necromancerHurt: [
    { frequency: 196, delay: 0, duration: 0.095, volume: 0.1, type: "sawtooth" },
    { frequency: 311, delay: 0.02, duration: 0.08, volume: 0.07, type: "triangle" },
  ],
  necromancerDeath: [
    { frequency: 294, delay: 0, duration: 0.16, volume: 0.12, type: "triangle" },
    { frequency: 147, delay: 0.13, duration: 0.26, volume: 0.1, type: "sawtooth" },
    { frequency: 73, delay: 0.32, duration: 0.38, volume: 0.09, type: "sine" },
    { frequency: 440, delay: 0.43, duration: 0.22, volume: 0.055, type: "sine" },
  ],
  victory: [
    { frequency: 392, delay: 0, duration: 0.22, volume: 0.15, type: "triangle" },
    { frequency: 523, delay: 0.13, duration: 0.22, volume: 0.15, type: "sine" },
    { frequency: 659, delay: 0.27, duration: 0.25, volume: 0.15, type: "triangle" },
    { frequency: 784, delay: 0.43, duration: 0.36, volume: 0.13, type: "sine" },
  ],
};

export type CharacterVoiceId = "bram" | "jessie" | "tavi" | "boss";

const BASE_AUDIO_URL =
  (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? "/";

export const CHARACTER_VOICE_PATHS: Record<CharacterVoiceId, string> = {
  bram: `${BASE_AUDIO_URL}audio/sfx/voice-bram.mp3`,
  jessie: `${BASE_AUDIO_URL}audio/sfx/voice-jessie.mp3`,
  tavi: `${BASE_AUDIO_URL}audio/sfx/voice-tavi.mp3`,
  boss: `${BASE_AUDIO_URL}audio/sfx/voice-boss.mp3`,
};

const LOWHARBOR_WAVES_URL = `${BASE_AUDIO_URL}audio/ambient/lowharbor-waves.mp3`;
const LOWHARBOR_SEAGULLS_URL = `${BASE_AUDIO_URL}audio/ambient/lowharbor-seagulls.mp3`;
const LOWHARBOR_BELL_URL = `${BASE_AUDIO_URL}audio/sfx/lowharbor-bell.mp3`;
const GALE_THUNDER_URL = `${BASE_AUDIO_URL}audio/sfx/gale-thunder.mp3`;
// Natural rain ambience (looping WAV). Replaces the old procedural noise; kept
// deliberately quiet so it sits under music, dialogue and combat.
const RAIN_AMBIENCE_URL = `${BASE_AUDIO_URL}audio/ambient/rain-ambience.wav`;
const RAIN_AMBIENCE_LEVEL = 0.2; // max gain at full intensity (restrained background)
const LOWHARBOR_WAVE_LEVEL = 0.42;
const LOWHARBOR_SEAGULL_LEVEL = 0.2;
const AMBIENT_FADE_MS = 1200;
const AMBIENT_FADE_TICK_MS = 40;

export class GameAudioController {
  private context: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private rainGain: GainNode | null = null;
  private rainSource: AudioBufferSourceNode | null = null;
  private rainBuffer: AudioBuffer | null = null;
  private rainLoading = false;
  private stepNoiseBuffer: AudioBuffer | null = null;
  private readonly voiceElements = new Map<CharacterVoiceId, HTMLAudioElement>();
  private activeVoice: { id: CharacterVoiceId; audio: HTMLAudioElement } | null = null;
  private readonly pendingEffects: SoundEffectName[] = [];
  private readonly recurringVoiceUntil = new Map<CharacterVoiceId, number>();
  private readonly listeners = new Set<SfxListener>();
  private readonly ambientListeners = new Set<AmbientListener>();
  private enabled: boolean;
  private volume: number;
  private ambientEnabled: boolean;
  private ambientVolume: number;
  private lowharborActive = false;
  private wavesAudio: HTMLAudioElement | null = null;
  private seagullsAudio: HTMLAudioElement | null = null;
  private bellAudio: HTMLAudioElement | null = null;
  private thunderAudio: HTMLAudioElement | null = null;
  private lastThunderAt = 0;
  private seagullTimer: number | null = null;
  private readonly ambientFadeTimers = new Map<HTMLAudioElement, number>();
  private ambientFailureReported = false;
  private targetRainIntensity = 0;
  private lastInteractionAt = 0;
  private lastDialogueAt = 0;
  private stepVariant = 0;
  private stepTimerMs = 140;
  private nextCookToneAt = 0;
  private nextCombatToneAt = 0;
  private readonly nextBossCueAt = new Map<string, number>();
  private disposed = false;
  private hasReportedFailure = false;

  constructor() {
    const saved = loadAudioSettings();
    this.enabled = saved.sfxEnabled;
    this.volume = saved.sfxVolume;
    this.ambientEnabled = saved.ambientEnabled;
    this.ambientVolume = saved.ambientVolume;
  }

  get isEnabled(): boolean {
    return this.enabled;
  }

  get currentVolume(): number {
    return this.volume;
  }

  getSnapshot(): SfxSnapshot {
    return {
      enabled: this.enabled,
      volume: this.volume,
    };
  }

  subscribe(listener: SfxListener): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => this.listeners.delete(listener);
  }

  subscribeAmbient(listener: AmbientListener): () => void {
    this.ambientListeners.add(listener);
    listener(this.getAmbientSnapshot());
    return () => this.ambientListeners.delete(listener);
  }

  getAmbientSnapshot(): AmbientSnapshot {
    return { enabled: this.ambientEnabled, volume: this.ambientVolume };
  }

  enterLowharbor(): void {
    if (this.disposed) return;
    const wasActive = this.lowharborActive;
    this.lowharborActive = true;
    this.ensureLowharborAudio();
    if (this.ambientEnabled) {
      this.startCoastalAudio();
      if (!wasActive) this.scheduleNextSeagull(40_000 + Math.random() * 25_000);
    }
  }

  leaveLowharbor(): void {
    this.lowharborActive = false;
    this.clearSeagullTimer();
    if (this.wavesAudio !== null) this.fadeAmbientAudio(this.wavesAudio, 0, AMBIENT_FADE_MS, true);
    if (this.seagullsAudio !== null) this.fadeAmbientAudio(this.seagullsAudio, 0, 300, true);
  }

  setAmbientEnabled(enabled: boolean): void {
    if (this.ambientEnabled === enabled) return;
    this.ambientEnabled = enabled;
    saveAudioSettings({ ambientEnabled: enabled });
    if (this.lowharborActive) {
      if (enabled) {
        this.ensureLowharborAudio();
        this.startCoastalAudio();
        this.scheduleNextSeagull(40_000 + Math.random() * 25_000);
      } else {
        this.clearSeagullTimer();
        if (this.wavesAudio !== null) this.fadeAmbientAudio(this.wavesAudio, 0, AMBIENT_FADE_MS, true);
        if (this.seagullsAudio !== null) this.fadeAmbientAudio(this.seagullsAudio, 0, 300, true);
      }
    }
    this.notifyAmbient();
  }

  setAmbientVolume(volume: number): void {
    this.ambientVolume = Math.min(1, Math.max(0, Math.round(volume * 100) / 100));
    saveAudioSettings({ ambientVolume: this.ambientVolume });
    if (this.lowharborActive && this.ambientEnabled) this.startCoastalAudio(220);
    this.notifyAmbient();
  }

  unlockFromUserGesture(): void {
    if (this.disposed) {
      return;
    }

    if (typeof window.AudioContext === "undefined") {
      this.pendingEffects.length = 0;
      this.reportFailure(new Error("Web Audio is not available in this browser."));
      return;
    }

    try {
      if (this.context === null) {
        this.context = new window.AudioContext();
        this.masterGain = this.context.createGain();
        this.masterGain.gain.value = this.enabled ? this.volume : 0;

        this.compressor = this.context.createDynamicsCompressor();
        this.compressor.threshold.value = -10;
        this.compressor.knee.value = 12;
        this.compressor.ratio.value = 4;
        this.compressor.attack.value = 0.005;
        this.compressor.release.value = 0.12;

        this.masterGain.connect(this.compressor);
        this.compressor.connect(this.context.destination);
      }

      if (this.context.state === "suspended") {
        void this.context.resume().then(
          () => {
            this.flushPendingEffects();
            this.updateRainGain();
            this.syncLowharborAudio();
          },
          (error: unknown) => {
            this.pendingEffects.length = 0;
            this.reportFailure(error);
          },
        );
        return;
      }

      this.flushPendingEffects();
      this.updateRainGain();
      this.syncLowharborAudio();
    } catch (error: unknown) {
      this.pendingEffects.length = 0;
      this.reportFailure(error);
    }
  }

  setEnabled(enabled: boolean): void {
    if (this.enabled === enabled) {
      return;
    }
    this.enabled = enabled;
    saveAudioSettings({ sfxEnabled: enabled });
    if (!enabled) {
      this.pendingEffects.length = 0;
    }
    this.syncMasterGain();
    this.syncActiveVoiceVolume();
    this.updateRainGain();
    this.notify();
  }

  setVolume(volume: number): void {
    this.volume = Math.min(1, Math.max(0, Math.round(volume * 100) / 100));
    saveAudioSettings({ sfxVolume: this.volume });
    this.syncMasterGain();
    this.syncActiveVoiceVolume();
    this.notify();
  }

  setRainIntensity(intensity: number): void {
    const clamped = Math.min(1, Math.max(0, intensity));
    if (Math.abs(clamped - this.targetRainIntensity) < 0.01) {
      return;
    }
    this.targetRainIntensity = clamped;
    this.updateRainGain();
  }

  updateFootsteps(
    deltaMs: number,
    isMoving: boolean,
    isSprinting: boolean,
    surface: FootstepSurface,
  ): void {
    if (!isMoving || !this.enabled || this.disposed) {
      this.stepTimerMs = 140;
      return;
    }

    this.stepTimerMs -= deltaMs;
    if (this.stepTimerMs <= 0) {
      this.playFootstep(surface, isSprinting);
      this.stepTimerMs = isSprinting ? 245 : 365;
    }
  }

  playFootstep(surface: FootstepSurface, isSprinting = false, volumeScale = 1): void {
    if (!this.enabled || this.disposed || volumeScale <= 0.01) {
      return;
    }
    if (this.context === null || this.context.state === "suspended") {
      this.unlockFromUserGesture();
    }
    const context = this.context;
    const masterGain = this.masterGain;
    if (context === null || masterGain === null || context.state !== "running") {
      return;
    }

    const noiseBuffer = this.ensureStepNoiseBuffer(context);
    const now = context.currentTime + 0.005;
    const jitter = (this.stepVariant % 3) - 1 + (Math.random() - 0.5) * 0.55;
    this.stepVariant = (this.stepVariant + 1) % 6;

    const noise = context.createBufferSource();
    noise.buffer = noiseBuffer;
    const filter = context.createBiquadFilter();
    const noiseGain = context.createGain();

    const thud = context.createOscillator();
    const thudGain = context.createGain();

    const weight = (isSprinting ? 1.12 : 0.86) * (0.92 + Math.random() * 0.12) * Math.min(1, Math.max(0, volumeScale));
    if (surface === "wood") {
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(880 + jitter * 65, now);
      filter.Q.setValueAtTime(1.6, now);
      noiseGain.gain.setValueAtTime(0.0001, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.16 * weight, now + 0.006);
      noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.048);

      thud.type = "triangle";
      thud.frequency.setValueAtTime(168 + jitter * 10, now);
      thud.frequency.exponentialRampToValueAtTime(92, now + 0.068);
      thudGain.gain.setValueAtTime(0.0001, now);
      thudGain.gain.exponentialRampToValueAtTime(0.24 * weight, now + 0.006);
      thudGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.072);
      if (Math.random() < 0.08) this.play("bridge");
    } else if (surface === "sand") {
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(720 + jitter * 48, now);
      filter.Q.setValueAtTime(0.65, now);
      noiseGain.gain.setValueAtTime(0.0001, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.11 * weight, now + 0.009);
      noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.105);

      thud.type = "sine";
      thud.frequency.setValueAtTime(98 + jitter * 5, now);
      thud.frequency.exponentialRampToValueAtTime(58, now + 0.085);
      thudGain.gain.setValueAtTime(0.0001, now);
      thudGain.gain.exponentialRampToValueAtTime(0.13 * weight, now + 0.01);
      thudGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);
    } else if (surface === "water") {
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(460 + jitter * 24, now);
      filter.Q.setValueAtTime(0.55, now);
      noiseGain.gain.setValueAtTime(0.0001, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.085 * weight, now + 0.012);
      noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);

      thud.type = "sine";
      thud.frequency.setValueAtTime(78 + jitter * 4, now);
      thud.frequency.exponentialRampToValueAtTime(52, now + 0.1);
      thudGain.gain.setValueAtTime(0.0001, now);
      thudGain.gain.exponentialRampToValueAtTime(0.09 * weight, now + 0.012);
      thudGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
    } else if (surface === "stone" || surface === "dungeon") {
      filter.type = "bandpass";
      filter.frequency.setValueAtTime((surface === "dungeon" ? 980 : 1450) + jitter * 100, now);
      filter.Q.setValueAtTime(surface === "dungeon" ? 0.75 : 1.8, now);
      noiseGain.gain.setValueAtTime(0.0001, now);
      noiseGain.gain.exponentialRampToValueAtTime((surface === "dungeon" ? 0.13 : 0.22) * weight, now + 0.004);
      noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + (surface === "dungeon" ? 0.09 : 0.04));

      thud.type = "triangle";
      thud.frequency.setValueAtTime((surface === "dungeon" ? 142 : 215) + jitter * 12, now);
      thud.frequency.exponentialRampToValueAtTime(surface === "dungeon" ? 74 : 125, now + 0.055);
      thudGain.gain.setValueAtTime(0.0001, now);
      thudGain.gain.exponentialRampToValueAtTime((surface === "dungeon" ? 0.19 : 0.19) * weight, now + 0.004);
      thudGain.gain.exponentialRampToValueAtTime(0.0001, now + (surface === "dungeon" ? 0.12 : 0.052));
    } else if (surface === "mud") {
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(620 + jitter * 35, now);
      noiseGain.gain.setValueAtTime(0.0001, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.13 * weight, now + 0.008);
      noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
      thud.type = "sine";
      thud.frequency.setValueAtTime(88 + jitter * 4, now);
      thud.frequency.exponentialRampToValueAtTime(54, now + 0.075);
      thudGain.gain.setValueAtTime(0.0001, now);
      thudGain.gain.exponentialRampToValueAtTime(0.18 * weight, now + 0.01);
      thudGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);
    } else if (surface === "dirt") {
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(760 + jitter * 70, now);
      filter.Q.setValueAtTime(1.0, now);
      noiseGain.gain.setValueAtTime(0.0001, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.2 * weight, now + 0.007);
      noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);

      thud.type = "sine";
      thud.frequency.setValueAtTime(112 + jitter * 8, now);
      thud.frequency.exponentialRampToValueAtTime(68, now + 0.058);
      thudGain.gain.setValueAtTime(0.0001, now);
      thudGain.gain.exponentialRampToValueAtTime(0.15 * weight, now + 0.006);
      thudGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.062);
    } else {
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(1220 + jitter * 120, now);
      filter.Q.setValueAtTime(1.0, now);
      noiseGain.gain.setValueAtTime(0.0001, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.18 * weight, now + 0.008);
      noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);

      thud.type = "sine";
      thud.frequency.setValueAtTime(96 + jitter * 6, now);
      thud.frequency.exponentialRampToValueAtTime(62, now + 0.05);
      thudGain.gain.setValueAtTime(0.0001, now);
      thudGain.gain.exponentialRampToValueAtTime(0.11 * weight, now + 0.006);
      thudGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
    }

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(masterGain);
    noise.start(now);
    noise.stop(now + 0.08);

    thud.connect(thudGain);
    thudGain.connect(masterGain);
    thud.start(now);
    thud.stop(now + 0.08);
  }

  playIntroduction(): void {
    this.play("introduction");
  }

  playInteraction(): void {
    const now = performance.now();
    if (now - this.lastInteractionAt < 90) {
      return;
    }
    this.lastInteractionAt = now;
    this.play("interaction");
  }

  playDialogueAdvance(): void {
    const now = performance.now();
    if (now - this.lastDialogueAt < 80) {
      return;
    }
    this.lastDialogueAt = now;
    this.play("dialogue");
  }

  playHarvest(): void {
    this.play("harvest");
  }

  playMine(): void {
    this.play("mine");
  }

  playPickup(): void {
    this.play("pickup");
  }

  playUiConfirm(): void {
    this.play("ui");
  }

  playCookingMistake(): void {
    this.play("cookOops");
  }

  playCookCombo(combo: number): void {
    const now = performance.now();
    if (now < this.nextCookToneAt) return;
    this.nextCookToneAt = now + 62;
    if (combo >= 7) this.play("cookComboPeak");
    else if (combo >= 4) this.play("cookComboStrong");
    else if (combo >= 2) this.play("cookComboBright");
    else this.play("ui");
  }

  playCookMistake(consecutiveMistakes: number): void {
    this.play(consecutiveMistakes >= 3 ? "cookRecover" : consecutiveMistakes >= 2 ? "cookWarning" : "cookOops");
  }

  playCookServe(excellent: boolean): void {
    this.play(excellent ? "cookExcellent" : "cookServe");
  }

  playSwing(): void {
    this.play("swing");
  }

  playWeaponSwing(style: "slice" | "pierce" | "crush", weaponId?: WeaponId): void {
    const weaponSound: Partial<Record<WeaponId, SoundEffectName>> = {
      neon_katana: "swingNeon",
      mecha_greatsword: "swingMecha",
      chainsaw_sword: "swingSaw",
      solar_blade: "swingSolar",
      void_blade: "swingVoid",
      vibro_blade: "swingVibro",
      plasma_cleaver: "swingPlasma",
    };
    const effect = weaponId === undefined ? undefined : weaponSound[weaponId];
    this.play(effect ?? (style === "crush" ? "swingHeavy" : style === "pierce" ? "swingMagic" : "swing"));
  }

  playMeleeMiss(): void {
    this.play("miss");
  }

  playMeleeHit(style: "slice" | "pierce" | "crush", material: "flesh" | "bone" | "armor" | "magic"): void {
    const now = performance.now();
    if (now < this.nextCombatToneAt) return;
    this.nextCombatToneAt = now + 42;
    const effect: SoundEffectName = style === "crush"
      ? "hitHeavy"
      : material === "magic" || style === "pierce"
        ? "hitMagic"
        : material === "armor"
          ? "hitArmor"
          : material === "bone"
            ? "hitBone"
            : "hit";
    this.play(effect);
    this.scheduleImpactNoise(material, style);
  }

  playDodge(): void {
    this.play("dodge");
  }

  playEnemyCue(
    cue: "windup" | "projectile" | "heavy" | "summon" | "phase" | "hurt" | "death",
    bossStyle?: "hollow_chief" | "echo_warden" | "necromancer",
  ): void {
    const now = performance.now();
    const cooldown = cue === "hurt" ? 105 : cue === "windup" ? 250 : 120;
    const cueKey = `${bossStyle ?? "enemy"}:${cue}`;
    if (now < (this.nextBossCueAt.get(cueKey) ?? 0)) return;
    this.nextBossCueAt.set(cueKey, now + cooldown);
    const effect: Record<typeof cue, SoundEffectName> = {
      windup: "bossWindup",
      projectile: "bossProjectile",
      heavy: "hitHeavy",
      summon: "bossSummon",
      phase: "bossPhase",
      hurt: "bossHurt",
      death: "bossDeath",
    };
    const necromancerEffects: Partial<Record<typeof cue, SoundEffectName>> = {
      windup: "necromancerWindup",
      projectile: "necromancerProjectile",
      summon: "necromancerSummon",
      phase: "necromancerPhase",
      hurt: "necromancerHurt",
      death: "necromancerDeath",
    };
    this.play(bossStyle === "necromancer" ? necromancerEffects[cue] ?? effect[cue] : effect[cue]);
    if (cue === "death" || cue === "phase") {
      this.scheduleImpactNoise("magic", "crush");
    }
  }

  playAreaVictory(): void {
    this.play("victory");
  }

  // The Lowharbor quest bell. One-shot file playback gated by the SFX setting;
  // used only by the "Ring Lowharbor's warning bell" story interaction.
  playLowharborBell(): void {
    if (!this.enabled || this.disposed || typeof Audio === "undefined") return;
    if (this.bellAudio === null) {
      this.bellAudio = new Audio(LOWHARBOR_BELL_URL);
      this.bellAudio.preload = "auto";
      this.bellAudio.setAttribute("playsinline", "");
    }
    const bell = this.bellAudio;
    bell.currentTime = 0;
    bell.volume = Math.min(1, Math.max(0, this.volume));
    void bell.play().catch((error: unknown) => this.reportFailure(error));
  }

  // Occasional storm thunder for the Gale Keeper finale. Rate-limited so rapid
  // lightning flashes never stack overlapping claps.
  playGaleThunder(): void {
    if (!this.enabled || this.disposed || typeof Audio === "undefined") return;
    const now = performance.now();
    if (now - this.lastThunderAt < 4_000) return;
    this.lastThunderAt = now;
    if (this.thunderAudio === null) {
      this.thunderAudio = new Audio(GALE_THUNDER_URL);
      this.thunderAudio.preload = "auto";
      this.thunderAudio.setAttribute("playsinline", "");
    }
    const thunder = this.thunderAudio;
    thunder.currentTime = 0;
    thunder.volume = Math.min(1, Math.max(0, this.volume * 0.7));
    void thunder.play().catch((error: unknown) => this.reportFailure(error));
  }

  playContainer(): void {
    this.play("container");
  }

  playCraftSuccess(): void {
    this.play("craft");
  }

  playEquip(): void {
    this.play("equip");
  }

  playDoor(): void {
    this.play("door");
  }

  playHit(): void {
    this.play("hit");
  }

  playPlayerHit(): void {
    this.play("playerHit");
  }

  playEnemyDefeat(): void {
    this.play("enemyDefeat");
  }

  playBridgeCreak(): void {
    this.play("bridge");
  }

  playStoneTap(): void {
    this.play("stone");
  }

  playCreekPlip(): void {
    this.play("creek");
  }

  playMischief(): void {
    this.play("mischief");
  }

  playSproutSneeze(): void {
    this.play("sprout");
  }

  playCharacterVoice(voiceId: CharacterVoiceId, onEnded?: () => void, onProgress?: (currentTime: number, duration: number) => void): void {
    if (!this.enabled || this.disposed || typeof Audio === "undefined") {
      onEnded?.();
      return;
    }

    if (this.activeVoice !== null && !this.activeVoice.audio.ended && !this.activeVoice.audio.paused) {
      onEnded?.();
      return;
    }

    let audio = this.voiceElements.get(voiceId);
    if (audio === undefined) {
      audio = new Audio(CHARACTER_VOICE_PATHS[voiceId]);
      audio.preload = "auto";
      this.voiceElements.set(voiceId, audio);
    }

    const voiceScale = voiceId === "boss" ? 0.85 : 0.72;
    audio.volume = Math.min(1, Math.max(0, this.volume * voiceScale));
    audio.currentTime = 0;
    this.activeVoice = { id: voiceId, audio };

    const handleProgress: (() => void) | undefined = onProgress === undefined
      ? undefined
      : (): void => {
          const duration = audio.duration;
          if (Number.isFinite(duration) && duration > 0) onProgress(audio.currentTime, duration);
        };

    const cleanup = (): void => {
      if (handleProgress !== undefined) audio.removeEventListener("timeupdate", handleProgress);
      if (this.activeVoice?.audio === audio) this.activeVoice = null;
    };

    if (onEnded !== undefined) {
      const handleEnded = (): void => {
        audio.removeEventListener("ended", handleEnded);
        cleanup();
        onEnded();
      };
      audio.addEventListener("ended", handleEnded);
    }

    if (handleProgress !== undefined) {
      audio.addEventListener("timeupdate", handleProgress);
    }

    void audio.play().catch((error: unknown) => {
      cleanup();
      this.reportFailure(error);
      onEnded?.();
    });
  }

  playRecurringCharacterVoice(voiceId: "bram" | "jessie" | "tavi"): void {
    if (!this.enabled || this.disposed || Math.random() > 0.34) return;
    const now = performance.now();
    if (now < (this.recurringVoiceUntil.get(voiceId) ?? 0)) return;
    if (this.activeVoice !== null && !this.activeVoice.audio.ended && !this.activeVoice.audio.paused) return;
    this.recurringVoiceUntil.set(voiceId, now + 24_000);
    this.playCharacterVoice(voiceId);
  }

  private syncActiveVoiceVolume(): void {
    if (this.activeVoice === null) {
      return;
    }
    if (!this.enabled) {
      this.activeVoice.audio.pause();
      this.activeVoice.audio.currentTime = 0;
      this.activeVoice = null;
      return;
    }
    const voiceScale = this.activeVoice.id === "boss" ? 0.85 : 0.72;
    this.activeVoice.audio.volume = Math.min(1, Math.max(0, this.volume * voiceScale));
  }

  preloadVoice(voiceId: CharacterVoiceId): void {
    if (typeof Audio === "undefined") return;
    let audio = this.voiceElements.get(voiceId);
    if (audio === undefined) {
      audio = new Audio(CHARACTER_VOICE_PATHS[voiceId]);
      audio.preload = "auto";
      this.voiceElements.set(voiceId, audio);
    }
    if (audio.networkState === 0) audio.load();
  }

  stopCharacterVoice(): void {
    if (this.activeVoice === null) return;
    const audio = this.activeVoice.audio;
    this.activeVoice = null;
    audio.pause();
    try {
      audio.currentTime = 0;
    } catch {
      // Ignore seek failures on unloaded media.
    }
  }

  dispose(): void {
    this.disposed = true;
    this.pendingEffects.length = 0;
    this.listeners.clear();
    this.ambientListeners.clear();
    this.clearSeagullTimer();
    this.ambientFadeTimers.forEach((timer) => window.clearInterval(timer));
    this.ambientFadeTimers.clear();
    for (const audio of [this.wavesAudio, this.seagullsAudio, this.bellAudio, this.thunderAudio]) {
      if (audio === null) continue;
      audio.onended = null;
      audio.pause();
      audio.src = "";
    }
    this.wavesAudio = null;
    this.seagullsAudio = null;
    this.bellAudio = null;
    this.thunderAudio = null;
    if (this.activeVoice !== null) {
      this.activeVoice.audio.pause();
      this.activeVoice = null;
    }
    this.voiceElements.forEach((audio) => {
      audio.pause();
      audio.src = "";
    });
    this.voiceElements.clear();
    if (this.rainSource !== null) {
      try {
        this.rainSource.stop();
      } catch {
        // Ignore already-stopped source
      }
      this.rainSource = null;
    }
    this.rainGain = null;
    this.compressor = null;
    this.masterGain = null;
    const context = this.context;
    this.context = null;

    if (context !== null && context.state !== "closed") {
      void context.close().catch((error: unknown) => this.reportFailure(error));
    }
  }

  private play(effect: SoundEffectName): void {
    if (!this.enabled || this.disposed) {
      return;
    }

    this.pendingEffects.push(effect);
    this.unlockFromUserGesture();
  }

  private flushPendingEffects(): void {
    const context = this.context;
    if (!this.enabled || context === null || context.state !== "running") {
      return;
    }

    while (this.pendingEffects.length > 0) {
      const effect = this.pendingEffects.shift();
      if (effect !== undefined) {
        this.scheduleEffect(context, effect);
      }
    }
  }

  private scheduleEffect(
    context: AudioContext,
    effect: SoundEffectName,
  ): void {
    const targetNode = this.masterGain ?? context.destination;
    const firstToneTime = context.currentTime + 0.012;

    for (const tone of SOUND_EFFECTS[effect]) {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const start = firstToneTime + tone.delay;
      const end = start + tone.duration;

      oscillator.type = tone.type;
      oscillator.frequency.setValueAtTime(tone.frequency, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(tone.volume, start + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, end);
      oscillator.connect(gain);
      gain.connect(targetNode);
      oscillator.start(start);
      oscillator.stop(end + 0.005);
    }
  }

  private scheduleImpactNoise(
    material: "flesh" | "bone" | "armor" | "magic",
    style: "slice" | "pierce" | "crush",
  ): void {
    const context = this.context;
    const targetNode = this.masterGain;
    if (context === null || targetNode === null || context.state !== "running") return;
    const now = context.currentTime + 0.004;
    const source = context.createBufferSource();
    source.buffer = this.ensureStepNoiseBuffer(context);
    const filter = context.createBiquadFilter();
    const envelope = context.createGain();
    const heavy = style === "crush";
    filter.type = material === "magic" ? "highpass" : "bandpass";
    filter.frequency.setValueAtTime(
      material === "bone" ? 1180 : material === "armor" ? 920 : material === "magic" ? 1800 : 640,
      now,
    );
    filter.Q.setValueAtTime(material === "armor" ? 2.1 : 0.8, now);
    envelope.gain.setValueAtTime(0.0001, now);
    envelope.gain.exponentialRampToValueAtTime(heavy ? 0.13 : 0.075, now + 0.004);
    envelope.gain.exponentialRampToValueAtTime(0.0001, now + (heavy ? 0.09 : 0.052));
    source.connect(filter);
    filter.connect(envelope);
    envelope.connect(targetNode);
    source.start(now);
    source.stop(now + 0.1);
  }

  private syncMasterGain(): void {
    if (this.context !== null && this.masterGain !== null) {
      const target = this.enabled ? this.volume : 0;
      this.masterGain.gain.setTargetAtTime(target, this.context.currentTime, 0.03);
    }
  }

  private updateRainGain(): void {
    const context = this.context;
    const masterGain = this.masterGain;
    if (context === null || masterGain === null || context.state !== "running") {
      return;
    }

    const active = this.enabled && this.targetRainIntensity > 0.01;
    if (active && this.rainSource === null && !this.rainLoading) {
      this.startRainAmbience(context, masterGain);
    }

    if (this.rainGain !== null) {
      const target = active ? this.targetRainIntensity * RAIN_AMBIENCE_LEVEL : 0;
      this.rainGain.gain.setTargetAtTime(target, context.currentTime, 0.35);
    }
  }

  private startRainAmbience(context: AudioContext, masterGain: GainNode): void {
    // Already decoded: start the looping source immediately.
    if (this.rainBuffer !== null) {
      this.playRainBuffer(context, masterGain, this.rainBuffer);
      return;
    }

    // First use: fetch + decode the WAV once, then start if rain is still wanted.
    this.rainLoading = true;
    void fetch(RAIN_AMBIENCE_URL)
      .then((response) => {
        if (!response.ok) {
          throw new Error(`Rain ambience request failed (${response.status}).`);
        }
        return response.arrayBuffer();
      })
      .then((data) => context.decodeAudioData(data))
      .then((buffer) => {
        this.rainBuffer = buffer;
        this.rainLoading = false;
        if (this.disposed || context.state !== "running") {
          return;
        }
        if (this.enabled && this.targetRainIntensity > 0.01 && this.rainSource === null) {
          this.playRainBuffer(context, masterGain, buffer);
        }
      })
      .catch((error: unknown) => {
        this.rainLoading = false;
        this.reportFailure(error);
      });
  }

  private playRainBuffer(context: AudioContext, masterGain: GainNode, buffer: AudioBuffer): void {
    if (this.rainSource !== null || this.disposed) {
      return; // never stack a second rain instance
    }
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    const rainGain = context.createGain();
    rainGain.gain.value = 0;

    source.connect(rainGain);
    rainGain.connect(masterGain);
    source.start();

    this.rainSource = source;
    this.rainGain = rainGain;
    // Apply the current intensity immediately (updateRainGain will keep fading).
    const target = this.targetRainIntensity * RAIN_AMBIENCE_LEVEL;
    rainGain.gain.setTargetAtTime(target, context.currentTime, 0.35);
  }

  private ensureLowharborAudio(): void {
    if (this.wavesAudio === null) {
      this.wavesAudio = new Audio(LOWHARBOR_WAVES_URL);
      this.wavesAudio.preload = "auto";
      this.wavesAudio.loop = true;
      this.wavesAudio.volume = 0;
      this.wavesAudio.setAttribute("playsinline", "");
    }
    if (this.seagullsAudio === null) {
      this.seagullsAudio = new Audio(LOWHARBOR_SEAGULLS_URL);
      this.seagullsAudio.preload = "auto";
      this.seagullsAudio.loop = false;
      this.seagullsAudio.volume = 0;
      this.seagullsAudio.setAttribute("playsinline", "");
      this.seagullsAudio.onended = () => {
        if (this.lowharborActive && this.ambientEnabled) {
          this.scheduleNextSeagull(40_000 + Math.random() * 25_000);
        }
      };
    }
  }

  private startCoastalAudio(fadeMs = AMBIENT_FADE_MS): void {
    if (!this.lowharborActive || !this.ambientEnabled || this.disposed) return;
    this.ensureLowharborAudio();
    const waves = this.wavesAudio;
    if (waves !== null) {
      this.fadeAmbientAudio(waves, this.ambientVolume * LOWHARBOR_WAVE_LEVEL, fadeMs);
    }
  }

  private syncLowharborAudio(): void {
    if (!this.lowharborActive || !this.ambientEnabled || this.disposed) return;
    this.startCoastalAudio();
  }

  private scheduleNextSeagull(delayMs: number): void {
    this.clearSeagullTimer();
    if (!this.lowharborActive || !this.ambientEnabled || this.disposed) return;
    this.seagullTimer = window.setTimeout(() => {
      this.seagullTimer = null;
      const gull = this.seagullsAudio;
      if (!this.lowharborActive || !this.ambientEnabled || gull === null) return;
      if (!gull.paused) {
        this.scheduleNextSeagull(5000);
        return;
      }
      gull.currentTime = 0;
      gull.volume = this.ambientVolume * LOWHARBOR_SEAGULL_LEVEL;
      this.playAmbientAudio(gull, () => {
        if (this.lowharborActive && this.ambientEnabled) {
          this.scheduleNextSeagull(40_000 + Math.random() * 25_000);
        }
      });
    }, delayMs);
  }

  private clearSeagullTimer(): void {
    if (this.seagullTimer === null) return;
    window.clearTimeout(this.seagullTimer);
    this.seagullTimer = null;
  }

  private playAmbientAudio(audio: HTMLAudioElement, onBlocked?: () => void): void {
    void audio.play().catch((error: unknown) => {
      if (error instanceof DOMException && error.name === "NotAllowedError") {
        onBlocked?.();
        return;
      }
      if (this.ambientFailureReported) return;
      this.ambientFailureReported = true;
      console.warn("Lowharbor ambience could not be played.", error);
    });
  }

  private fadeAmbientAudio(audio: HTMLAudioElement, targetVolume: number, durationMs: number, pauseAtEnd = false): void {
    const existing = this.ambientFadeTimers.get(audio);
    if (existing !== undefined) window.clearInterval(existing);
    this.ambientFadeTimers.delete(audio);
    if (targetVolume > 0 && audio.paused) this.playAmbientAudio(audio);
    const fromVolume = audio.volume;
    const steps = Math.max(1, Math.round(durationMs / AMBIENT_FADE_TICK_MS));
    let step = 0;
    const timer = window.setInterval(() => {
      step += 1;
      const ratio = Math.min(1, step / steps);
      audio.volume = fromVolume + (targetVolume - fromVolume) * ratio;
      if (step < steps) return;
      window.clearInterval(timer);
      this.ambientFadeTimers.delete(audio);
      if (pauseAtEnd && targetVolume === 0) {
        audio.pause();
        audio.currentTime = 0;
      }
    }, AMBIENT_FADE_TICK_MS);
    this.ambientFadeTimers.set(audio, timer);
  }

  private ensureStepNoiseBuffer(context: AudioContext): AudioBuffer {
    if (this.stepNoiseBuffer !== null) {
      return this.stepNoiseBuffer;
    }
    const length = Math.floor(context.sampleRate * 0.1);
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
    this.stepNoiseBuffer = buffer;
    return buffer;
  }

  private notify(): void {
    const snapshot = this.getSnapshot();
    this.listeners.forEach((listener) => listener(snapshot));
  }

  private notifyAmbient(): void {
    const snapshot = this.getAmbientSnapshot();
    this.ambientListeners.forEach((listener) => listener(snapshot));
  }

  private reportFailure(error: unknown): void {
    if (this.hasReportedFailure) {
      return;
    }

    this.hasReportedFailure = true;
    console.warn("Mossvale sound effects could not play.", error);
  }
}
