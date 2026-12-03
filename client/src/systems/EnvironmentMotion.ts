export interface MotionImage {
  active: boolean;
  x: number;
  y: number;
  alpha: number;
  setPosition(x: number, y: number): this;
  setAlpha(alpha: number): this;
}

interface SwayMotion {
  readonly kind: "sway";
  readonly image: MotionImage;
  readonly x: number;
  readonly y: number;
  readonly phase: number;
  readonly frequency: number;
  readonly amplitudeX: number;
  readonly amplitudeY: number;
  readonly alphaMin: number;
  readonly alphaMax: number;
}

interface FlowMotion {
  readonly kind: "flow";
  readonly image: MotionImage;
  readonly startY: number;
  readonly speed: number;
  readonly offsetX: number;
  readonly phase: number;
  readonly worldHeight: number;
  readonly centerAtY: (y: number) => number;
}

type Motion = SwayMotion | FlowMotion;

export class EnvironmentMotion {
  private readonly motions: Motion[] = [];

  addSway(
    image: MotionImage,
    options: {
      readonly phase: number;
      readonly frequency: number;
      readonly amplitudeX?: number;
      readonly amplitudeY?: number;
      readonly alphaMin?: number;
      readonly alphaMax?: number;
    },
  ): void {
    this.motions.push({
      kind: "sway",
      image,
      x: image.x,
      y: image.y,
      phase: options.phase,
      frequency: options.frequency,
      amplitudeX: options.amplitudeX ?? 0,
      amplitudeY: options.amplitudeY ?? 0,
      alphaMin: options.alphaMin ?? image.alpha,
      alphaMax: options.alphaMax ?? image.alpha,
    });
  }

  addFlow(
    image: MotionImage,
    options: {
      readonly startY: number;
      readonly speed: number;
      readonly offsetX: number;
      readonly phase: number;
      readonly worldHeight: number;
      readonly centerAtY: (y: number) => number;
    },
  ): void {
    this.motions.push({
      kind: "flow",
      image,
      startY: options.startY,
      speed: options.speed,
      offsetX: options.offsetX,
      phase: options.phase,
      worldHeight: options.worldHeight,
      centerAtY: options.centerAtY,
    });
  }

  update(timeMs: number): void {
    const seconds = timeMs / 1000;

    for (const motion of this.motions) {
      if (!motion.image.active) {
        continue;
      }

      if (motion.kind === "flow") {
        const wave = Math.sin(seconds * 1.3 + motion.phase);
        const y =
          (motion.startY + seconds * motion.speed) % motion.worldHeight;
        motion.image.setPosition(
          Math.round(motion.centerAtY(y) + motion.offsetX),
          Math.round(y),
        );
        motion.image.setAlpha(0.34 + (wave + 1) * 0.08);
        continue;
      }

      const wave = Math.sin(seconds * motion.frequency + motion.phase);
      motion.image.setPosition(
        Math.round(motion.x + wave * motion.amplitudeX),
        Math.round(
          motion.y +
            Math.cos(seconds * motion.frequency * 0.8 + motion.phase) *
              motion.amplitudeY,
        ),
      );
      motion.image.setAlpha(
        motion.alphaMin + ((wave + 1) / 2) * (motion.alphaMax - motion.alphaMin),
      );
    }
  }
}
