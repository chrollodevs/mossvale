import { loadAudioSettings, saveAudioSettings } from "./AudioSettings";

export type FootstepSurface = "grass" | "wood" | "dirt" | "stone";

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
  | "hit"
  | "playerHit"
  | "enemyDefeat";

export interface SfxSnapshot {
  readonly enabled: boolean;
  readonly volume: number;
}

type SfxListener = (snapshot: SfxSnapshot) => void;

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

export class GameAudioController {
  private context: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private rainGain: GainNode | null = null;
  private rainSource: AudioBufferSourceNode | null = null;
  private stepNoiseBuffer: AudioBuffer | null = null;
  private readonly voiceElements = new Map<CharacterVoiceId, HTMLAudioElement>();
  private activeVoice: { id: CharacterVoiceId; audio: HTMLAudioElement } | null = null;
  private readonly pendingEffects: SoundEffectName[] = [];
  private readonly listeners = new Set<SfxListener>();
  private enabled: boolean;
  private volume: number;
  private targetRainIntensity = 0;
  private lastInteractionAt = 0;
  private lastDialogueAt = 0;
  private stepVariant = 0;
  private stepTimerMs = 140;
  private disposed = false;
  private hasReportedFailure = false;

  constructor() {
    const saved = loadAudioSettings();
    this.enabled = saved.sfxEnabled;
    this.volume = saved.sfxVolume;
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
      this.playFootstep(surface);
      this.stepTimerMs = isSprinting ? 245 : 365;
    }
  }

  playFootstep(surface: FootstepSurface): void {
    if (!this.enabled || this.disposed) {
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
    const jitter = (this.stepVariant % 3) - 1;
    this.stepVariant = (this.stepVariant + 1) % 6;

    const noise = context.createBufferSource();
    noise.buffer = noiseBuffer;
    const filter = context.createBiquadFilter();
    const noiseGain = context.createGain();

    const thud = context.createOscillator();
    const thudGain = context.createGain();

    if (surface === "wood") {
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(880 + jitter * 65, now);
      filter.Q.setValueAtTime(1.6, now);
      noiseGain.gain.setValueAtTime(0.0001, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.16, now + 0.006);
      noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.048);

      thud.type = "triangle";
      thud.frequency.setValueAtTime(168 + jitter * 10, now);
      thud.frequency.exponentialRampToValueAtTime(92, now + 0.068);
      thudGain.gain.setValueAtTime(0.0001, now);
      thudGain.gain.exponentialRampToValueAtTime(0.24, now + 0.006);
      thudGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.072);
    } else if (surface === "stone") {
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(1450 + jitter * 110, now);
      filter.Q.setValueAtTime(1.8, now);
      noiseGain.gain.setValueAtTime(0.0001, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.22, now + 0.004);
      noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.04);

      thud.type = "triangle";
      thud.frequency.setValueAtTime(215 + jitter * 14, now);
      thud.frequency.exponentialRampToValueAtTime(125, now + 0.045);
      thudGain.gain.setValueAtTime(0.0001, now);
      thudGain.gain.exponentialRampToValueAtTime(0.19, now + 0.004);
      thudGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.048);
    } else if (surface === "dirt") {
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(760 + jitter * 70, now);
      filter.Q.setValueAtTime(1.0, now);
      noiseGain.gain.setValueAtTime(0.0001, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.2, now + 0.007);
      noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);

      thud.type = "sine";
      thud.frequency.setValueAtTime(112 + jitter * 8, now);
      thud.frequency.exponentialRampToValueAtTime(68, now + 0.058);
      thudGain.gain.setValueAtTime(0.0001, now);
      thudGain.gain.exponentialRampToValueAtTime(0.15, now + 0.006);
      thudGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.062);
    } else {
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(1220 + jitter * 120, now);
      filter.Q.setValueAtTime(1.0, now);
      noiseGain.gain.setValueAtTime(0.0001, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.18, now + 0.008);
      noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);

      thud.type = "sine";
      thud.frequency.setValueAtTime(96 + jitter * 6, now);
      thud.frequency.exponentialRampToValueAtTime(62, now + 0.05);
      thudGain.gain.setValueAtTime(0.0001, now);
      thudGain.gain.exponentialRampToValueAtTime(0.11, now + 0.006);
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

  playSwing(): void {
    this.play("swing");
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

  playCharacterVoice(voiceId: CharacterVoiceId): void {
    if (!this.enabled || this.disposed || typeof Audio === "undefined") {
      return;
    }

    if (this.activeVoice !== null && !this.activeVoice.audio.ended && !this.activeVoice.audio.paused) {
      if (this.activeVoice.id === voiceId) {
        return;
      }
      this.activeVoice.audio.pause();
      this.activeVoice.audio.currentTime = 0;
      this.activeVoice = null;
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

    void audio.play().catch((error: unknown) => {
      if (this.activeVoice?.audio === audio) {
        this.activeVoice = null;
      }
      this.reportFailure(error);
    });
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

  dispose(): void {
    this.disposed = true;
    this.pendingEffects.length = 0;
    this.listeners.clear();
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

    SOUND_EFFECTS[effect].forEach((tone) => {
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
    });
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
    if (active && this.rainSource === null) {
      this.startRainAmbience(context, masterGain);
    }

    if (this.rainGain !== null) {
      const target = active ? this.targetRainIntensity * 0.45 : 0;
      this.rainGain.gain.setTargetAtTime(target, context.currentTime, 0.35);
    }
  }

  private startRainAmbience(context: AudioContext, masterGain: GainNode): void {
    const sampleRate = context.sampleRate;
    const length = sampleRate * 4;
    const buffer = context.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);

    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.05) * 0.5;
    }

    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    const highpass = context.createBiquadFilter();
    highpass.type = "highpass";
    highpass.frequency.value = 260;

    const lowpass = context.createBiquadFilter();
    lowpass.type = "lowpass";
    lowpass.frequency.value = 1400;

    const rainGain = context.createGain();
    rainGain.gain.value = 0;

    source.connect(highpass);
    highpass.connect(lowpass);
    lowpass.connect(rainGain);
    rainGain.connect(masterGain);
    source.start();

    this.rainSource = source;
    this.rainGain = rainGain;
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

  private reportFailure(error: unknown): void {
    if (this.hasReportedFailure) {
      return;
    }

    this.hasReportedFailure = true;
    console.warn("Mossvale sound effects could not play.", error);
  }
}
