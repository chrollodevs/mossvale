export type DayPhase = "Morning" | "Afternoon" | "Evening" | "Night";
export type WeatherKind = "clear" | "rain";

export interface EnvironmentSnapshot {
  readonly timeMinutes: number;
  readonly phase: DayPhase;
  readonly formattedTime: string;
  readonly weather: WeatherKind;
  readonly rainIntensity: number;
  readonly tintColor: number;
  readonly tintAlpha: number;
  // 0 in full day, smoothly rising to 1 in deep night. Drives artificial light
  // sources (lantern pools, fireflies) without touching the cycle's timing.
  readonly lightLevel: number;
}

const MINUTES_PER_DAY = 1440;
// World clock rate. Slowed from 4 so both daytime and nighttime last roughly
// two real minutes longer (the whole cycle runs ~10.7 real minutes instead of
// 6). Phase boundaries, order and golden-hour clock time are unchanged — only
// how long each phase lasts in real time. All clients share this rate, so the
// world clock stays synchronized in multiplayer.
const GAME_MINUTES_PER_REAL_SECOND = 2.25;

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function clamp01(t: number): number {
  return t < 0 ? 0 : t > 1 ? 1 : t;
}

function smoothstep(t: number): number {
  const x = clamp01(t);
  return x * x * (3 - 2 * x);
}

// How strongly artificial light (lanterns, fireflies, windows) reads at a given
// time. 0 in daylight, easing up through dusk/twilight to 1 at night, back to 0
// at dawn. Uses the SAME minute windows as the tint so the cycle's timing is
// unchanged — only the look of each phase is affected.
export function computeLightLevel(minutes: number): number {
  const m = ((minutes % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  if (m >= 300 && m < 420) {
    // Dawn: artificial light fades out as the sky warms.
    return 1 - smoothstep((m - 300) / 120);
  }
  if (m >= 420 && m < 1020) {
    return 0; // full daylight
  }
  if (m >= 1020 && m < 1170) {
    // Dusk: lamps begin to read (golden hour), reaching half strength.
    return smoothstep((m - 1020) / 150) * 0.5;
  }
  if (m >= 1170 && m < 1290) {
    // Twilight: half -> full as night falls.
    return 0.5 + smoothstep((m - 1170) / 120) * 0.5;
  }
  return 1; // deep night
}

function lerpColor(c1: number, c2: number, t: number): number {
  const r1 = (c1 >> 16) & 0xff;
  const g1 = (c1 >> 8) & 0xff;
  const b1 = c1 & 0xff;
  const r2 = (c2 >> 16) & 0xff;
  const g2 = (c2 >> 8) & 0xff;
  const b2 = c2 & 0xff;
  const r = Math.round(lerp(r1, r2, t));
  const g = Math.round(lerp(g1, g2, t));
  const b = Math.round(lerp(b1, b2, t));
  return (r << 16) | (g << 8) | b;
}

export function getDayPhase(minutes: number): DayPhase {
  const m = ((minutes % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  if (m >= 330 && m < 720) {
    return "Morning";
  }
  if (m >= 720 && m < 1050) {
    return "Afternoon";
  }
  if (m >= 1050 && m < 1260) {
    return "Evening";
  }
  return "Night";
}

export function formatGameTime(minutes: number): string {
  const m = Math.floor(((minutes % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY);
  const hours = Math.floor(m / 60);
  const mins = m % 60;
  return `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}`;
}

export function computeAmbientTint(
  minutes: number,
  rainIntensity: number,
): { readonly color: number; readonly alpha: number } {
  const m = ((minutes % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  // Deep, cool indigo night. Kept dark enough to read as night while leaving
  // silhouettes and the ground legible; local lights punch through this.
  const NIGHT = 0x0d1a2e;
  const NIGHT_ALPHA = 0.52;
  let color = NIGHT;
  let alpha = 0;

  if (m >= 300 && m < 420) {
    // Dawn: deep night -> warm morning -> clear
    const t = (m - 300) / 120;
    color = lerpColor(NIGHT, 0xf2b57e, t);
    alpha = lerp(NIGHT_ALPHA, 0.045, t);
  } else if (m >= 420 && m < 1020) {
    // Day: clear
    color = 0xf2b57e;
    alpha = 0;
  } else if (m >= 1020 && m < 1170) {
    // Golden hour / dusk: clear -> rich warm amber-gold (long, warm light).
    const t = (m - 1020) / 150;
    color = lerpColor(0xf2b57e, 0xe0863a, smoothstep(t));
    alpha = lerp(0, 0.22, t);
  } else if (m >= 1170 && m < 1290) {
    // Twilight: amber-gold -> deep night blue
    const t = (m - 1170) / 120;
    color = lerpColor(0xe0863a, NIGHT, smoothstep(t));
    alpha = lerp(0.22, NIGHT_ALPHA, t);
  } else {
    // Night: deep, cool indigo
    color = NIGHT;
    alpha = NIGHT_ALPHA;
  }

  if (rainIntensity > 0.01) {
    // Rain should cool the scene slightly while keeping pixel detail and
    // character silhouettes readable beneath the weather layer.
    color = lerpColor(color, 0x263b4d, rainIntensity * 0.22);
    alpha = Math.min(0.33, alpha + rainIntensity * 0.045);
  }

  return { color, alpha };
}

export class WorldEnvironmentSystem {
  private timeMinutes: number;
  private weather: WeatherKind = "clear";
  private rainIntensity = 0;
  private weatherTimerSeconds = 45;
  private readonly listeners = new Set<(snapshot: EnvironmentSnapshot) => void>();
  private lastNotifiedMinute = -1;

  constructor(initialMinutes = 510) {
    this.timeMinutes = ((initialMinutes % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  }

  get currentMinutes(): number {
    return this.timeMinutes;
  }

  get currentWeather(): WeatherKind {
    return this.weather;
  }

  update(deltaMs: number, randomFn: () => number = Math.random): EnvironmentSnapshot {
    const dtSeconds = Math.min(0.25, Math.max(0, deltaMs / 1000));
    this.timeMinutes =
      (this.timeMinutes + dtSeconds * GAME_MINUTES_PER_REAL_SECOND) % MINUTES_PER_DAY;

    this.weatherTimerSeconds -= dtSeconds;
    if (this.weatherTimerSeconds <= 0) {
      if (this.weather === "clear") {
        // 35% chance to start a rain shower every check
        if (randomFn() < 0.35) {
          this.weather = "rain";
          this.weatherTimerSeconds = 50 + randomFn() * 35;
        } else {
          this.weatherTimerSeconds = 60 + randomFn() * 40;
        }
      } else {
        this.weather = "clear";
        this.weatherTimerSeconds = 75 + randomFn() * 60;
      }
    }

    const targetRain = this.weather === "rain" ? 1 : 0;
    const fadeRate = dtSeconds * 0.25;
    if (this.rainIntensity < targetRain) {
      this.rainIntensity = Math.min(1, this.rainIntensity + fadeRate);
    } else if (this.rainIntensity > targetRain) {
      this.rainIntensity = Math.max(0, this.rainIntensity - fadeRate);
    }

    const snapshot = this.getSnapshot();
    const roundedMinute = Math.floor(this.timeMinutes / 5);
    if (roundedMinute !== this.lastNotifiedMinute) {
      this.lastNotifiedMinute = roundedMinute;
      this.notify(snapshot);
    }

    return snapshot;
  }

  getSnapshot(): EnvironmentSnapshot {
    const phase = getDayPhase(this.timeMinutes);
    const tint = computeAmbientTint(this.timeMinutes, this.rainIntensity);
    return {
      timeMinutes: this.timeMinutes,
      phase,
      formattedTime: `${formatGameTime(this.timeMinutes)} · ${phase}`,
      weather: this.weather,
      rainIntensity: this.rainIntensity,
      tintColor: tint.color,
      tintAlpha: tint.alpha,
      lightLevel: computeLightLevel(this.timeMinutes),
    };
  }

  subscribe(listener: (snapshot: EnvironmentSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => this.listeners.delete(listener);
  }

  private notify(snapshot: EnvironmentSnapshot): void {
    this.listeners.forEach((listener) => listener(snapshot));
  }
}
