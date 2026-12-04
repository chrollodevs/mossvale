import Phaser from "phaser";

export interface ChatterActor {
  readonly x: number;
  readonly y: number;
  readonly displayHeight: number;
}

export interface ChatterSpeaker {
  readonly id: string;
  readonly name: string;
  readonly actor: ChatterActor;
  readonly lines: readonly string[];
  readonly hostile?: boolean;
}

interface SpeakerState {
  wasNear: boolean;
  nextAllowedAt: number;
  previousLine: string | null;
}

interface ActiveBubble {
  readonly speaker: ChatterSpeaker;
  readonly container: Phaser.GameObjects.Container;
  readonly expiresAt: number;
}

const CHATTER_RANGE = 142;
const CHATTER_COOLDOWN_MS = 10_000;
const BUBBLE_DURATION_MS = 2_350;
const GLOBAL_COOLDOWN_MS = 1_250;
const BUBBLE_WIDTH = 184;

/** One nearby voice at a time; chatter is triggered on approach, not idling in place. */
export class CharacterChatter {
  private readonly states = new Map<string, SpeakerState>();
  private activeBubble: ActiveBubble | null = null;
  private nextBubbleAt = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly player: { readonly x: number; readonly y: number },
    private readonly speakers: readonly ChatterSpeaker[],
  ) {
    for (const speaker of speakers) {
      this.states.set(speaker.id, { wasNear: false, nextAllowedAt: 0, previousLine: null });
    }
  }

  update(time: number): void {
    this.updateActiveBubble(time);
    const nearby: { speaker: ChatterSpeaker; state: SpeakerState; distance: number }[] = [];

    for (const speaker of this.speakers) {
      const state = this.states.get(speaker.id);
      if (state === undefined) continue;
      const distance = Phaser.Math.Distance.Between(this.player.x, this.player.y, speaker.actor.x, speaker.actor.y);
      const isNear = distance <= CHATTER_RANGE;
      const enteredRange = isNear && !state.wasNear;
      state.wasNear = isNear;
      if (enteredRange && time >= state.nextAllowedAt) nearby.push({ speaker, state, distance });
    }

    if (this.activeBubble !== null || time < this.nextBubbleAt) return;
    const next = nearby.sort((a, b) => a.distance - b.distance)[0];
    if (next === undefined) return;

    const lines = next.speaker.lines.filter((line) => line !== next.state.previousLine);
    const line = lines[Math.floor(Math.random() * lines.length)] ?? next.speaker.lines[0];
    if (line === undefined) return;

    next.state.previousLine = line;
    next.state.nextAllowedAt = time + CHATTER_COOLDOWN_MS;
    this.nextBubbleAt = time + GLOBAL_COOLDOWN_MS;
    this.activeBubble = {
      speaker: next.speaker,
      container: this.createBubble(next.speaker, line),
      expiresAt: time + BUBBLE_DURATION_MS,
    };
  }

  destroy(): void {
    this.activeBubble?.container.destroy(true);
    this.activeBubble = null;
  }

  private updateActiveBubble(time: number): void {
    const active = this.activeBubble;
    if (active === null) return;
    const { speaker, container, expiresAt } = active;
    const distance = Phaser.Math.Distance.Between(this.player.x, this.player.y, speaker.actor.x, speaker.actor.y);
    if (time >= expiresAt || distance > CHATTER_RANGE * 1.65) {
      container.destroy(true);
      this.activeBubble = null;
      return;
    }
    container.setPosition(speaker.actor.x, speaker.actor.y - speaker.actor.displayHeight * 0.82 - 6);
    container.setDepth(speaker.actor.y + 120);
  }

  private createBubble(speaker: ChatterSpeaker, line: string): Phaser.GameObjects.Container {
    const text = this.scene.add.text(0, 0, line, {
      color: speaker.hostile ? "#ffe4dc" : "#f3e9cf",
      fontFamily: "Georgia, serif",
      fontSize: "11px",
      fontStyle: "bold",
      align: "center",
      wordWrap: { width: BUBBLE_WIDTH - 20, useAdvancedWrap: true },
      stroke: "#15201d",
      strokeThickness: 2,
    }).setOrigin(0.5);
    const height = Math.max(28, text.height + 12);
    const panel = this.scene.add.graphics();
    panel.fillStyle(speaker.hostile ? 0x34201f : 0x1c2a23, 0.96);
    panel.lineStyle(1, speaker.hostile ? 0xc57568 : 0xc4ae78, 1);
    panel.fillRoundedRect(-BUBBLE_WIDTH / 2, -height / 2, BUBBLE_WIDTH, height, 4);
    panel.strokeRoundedRect(-BUBBLE_WIDTH / 2, -height / 2, BUBBLE_WIDTH, height, 4);
    const tail = this.scene.add.triangle(0, height / 2 - 1, 0, 0, 10, 0, 5, 6,
      speaker.hostile ? 0x34201f : 0x1c2a23, 0.96).setStrokeStyle(1, speaker.hostile ? 0xc57568 : 0xc4ae78, 1);
    const bubble = this.scene.add.container(speaker.actor.x, speaker.actor.y, [panel, tail, text]);
    bubble.setDepth(speaker.actor.y + 120);
    return bubble;
  }
}
