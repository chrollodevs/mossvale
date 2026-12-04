import Phaser from "phaser";
import { COPPER_LADLE_STATION_APPROACHES } from "../../../shared/src/multiplayer.js";
import {
  DISHES,
  createCookProgress,
  makeSequence,
  scoreCookOrder,
  submitCookKey,
  COOK_RECOVERY_PENALTY_MS,
  type CookKey,
  type CookProgress,
  type DishDefinition,
} from "../../../shared/src/cookOff.js";

const STATIONS = COPPER_LADLE_STATION_APPROACHES.map(({ x, y }) => ({ x, y: y - 62 }));
const QUEUE_X = [1240, 1330, 1420, 1510, 1600, 1685] as const;
const QUEUE_Y = 585;
const QUEUE_SIZE = 6;
const ROUND_MS = 120_000;
const ORDER_MS = 28_000;
const ARROWS: Record<CookKey, string> = { W: "↑", A: "←", S: "↓", D: "→" };
const DISH_COLORS: Record<string, number> = {
  soup: 0xe7b552,
  grilled_fish: 0xd27a48,
  mushroom_stew: 0x99714a,
  roast_vegetables: 0x79a454,
  copper_ladle_special: 0xd87948,
};

function makeIngredientCrop(
  scene: Phaser.Scene,
  key: string,
  sourceKey: string,
  crop: { x: number; y: number; width: number; height: number },
): boolean {
  if (scene.textures.exists(key)) return true;
  if (!scene.textures.exists(sourceKey)) return false;
  const source = scene.textures.get(sourceKey).getSourceImage();
  if (!(source instanceof HTMLImageElement || source instanceof HTMLCanvasElement)) return false;
  const texture = scene.textures.createCanvas(key, crop.width, crop.height);
  if (texture === null) return false;
  texture.getContext().imageSmoothingEnabled = false;
  texture.getContext().drawImage(
    source, crop.x, crop.y, crop.width, crop.height,
    0, 0, crop.width, crop.height,
  );
  texture.refresh();
  return true;
}

interface QueueCustomer {
  readonly sprite: Phaser.GameObjects.Sprite;
  readonly name: Phaser.GameObjects.Text;
  readonly target: Phaser.Math.Vector2;
  targetAlpha: number;
}

/** Local, in-world cooking activity. It never owns a Phaser scene or replaces Mossvale. */
export class CopperLadleCookOff {
  private active = false;
  private running = false;
  private roundMs = ROUND_MS;
  private orderMs = ORDER_MS;
  private score = 0;
  private served = 0;
  private correctInputs = 0;
  private incorrectInputs = 0;
  private bestRoundCombo = 0;
  private orderIndex = 0;
  private laneX = 1360;
  private stationY = 320;
  private dish!: DishDefinition;
  private progress!: CookProgress;
  private sequence: Phaser.GameObjects.Container | null = null;
  private dishName: Phaser.GameObjects.Text | null = null;
  private status: Phaser.GameObjects.Text | null = null;
  private stats: Phaser.GameObjects.Text | null = null;
  private timerText: Phaser.GameObjects.Text | null = null;
  private hudPanel: Phaser.GameObjects.Container | null = null;
  private recipePlate: Phaser.GameObjects.Container | null = null;
  private ingredientBits: Phaser.GameObjects.Rectangle[] = [];
  private steam: Phaser.GameObjects.Arc[] = [];
  private customerBubble: Phaser.GameObjects.Container | null = null;
  private customers: QueueCustomer[] = [];
  private elapsed = 0;
  private seed = 19417;
  private recovering = false;
  private readonly handledKeyEvents = new WeakSet<KeyboardEvent>();
  private reactionText: Phaser.GameObjects.Text | null = null;
  private readonly keyboard: Phaser.Input.Keyboard.KeyboardPlugin;
  private readonly keyHandler = (event: KeyboardEvent): void => this.onKey(event);

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly player: Phaser.GameObjects.Sprite,
    private readonly playConfirm: (combo: number) => void,
    private readonly playMistake: (consecutiveMistakes: number) => void,
    private readonly playServe: (excellent: boolean) => void,
    private readonly showNotice: (message: string) => void,
    private readonly setEscapeHandler: (handler: (() => void) | null) => void,
    private readonly releaseStation: () => void,
  ) {
    const keyboard = scene.input.keyboard;
    if (keyboard === null) throw new Error("Copper Ladle requires keyboard input.");
    this.keyboard = keyboard;
  }

  get isActive(): boolean { return this.active; }

  open(stationIndex: number): void {
    if (this.active) return;
    const station = STATIONS[stationIndex];
    if (station === undefined) return;
    this.active = true;
    this.running = false;
    this.laneX = station.x;
    this.stationY = station.y;
    this.roundMs = ROUND_MS;
    this.orderMs = ORDER_MS;
    this.score = 0;
    this.served = 0;
    this.correctInputs = 0;
    this.incorrectInputs = 0;
    this.bestRoundCombo = 0;
    this.orderIndex = 0;
    this.elapsed = 0;
    this.createInWorldPresentation();
    this.setEscapeHandler(() => this.close());
    this.keyboard.on("keydown", this.keyHandler);
    this.showNotice("The Copper Ladle is ready. Press Space to begin the cook-off.");
  }

  close(): void {
    if (!this.active) return;
    this.keyboard.off("keydown", this.keyHandler);
    this.setEscapeHandler(null);
    this.active = false;
    this.running = false;
    this.releaseStation();
    this.sequence?.destroy(true);
    this.hudPanel?.destroy(true);
    this.recipePlate?.destroy(true);
    this.customerBubble?.destroy(true);
    this.reactionText?.destroy();
    this.dishName?.destroy();
    this.status?.destroy();
    this.stats?.destroy();
    this.timerText?.destroy();
    this.steam.forEach((particle) => particle.destroy());
    this.ingredientBits.forEach((piece) => piece.destroy());
    this.sequence = this.recipePlate = this.customerBubble = null;
    this.hudPanel = null;
    this.reactionText = null;
    this.recovering = false;
    this.dishName = this.status = this.stats = this.timerText = null;
    this.customers.forEach((customer) => {
      this.scene.tweens.killTweensOf(customer.sprite);
      customer.sprite.destroy();
      customer.name.destroy();
    });
    this.customers = [];
    this.steam = [];
    this.ingredientBits = [];
  }

  update(delta: number): void {
    if (!this.active) return;
    this.elapsed += delta;
    this.positionSequence();
    this.updateQueue(delta);
    this.updateSteam(delta);
    if (!this.running) return;
    this.updateRecoveryFeedback();
    this.roundMs = Math.max(0, this.roundMs - delta);
    this.orderMs = Math.max(0, this.orderMs - delta);
    this.updateTimer();
    if (this.orderMs === 0) {
      this.status?.setText("A little too slow. The next guest is ready!");
      this.newOrder();
    }
    if (this.roundMs === 0) this.finishRound();
  }

  private createInWorldPresentation(): void {
    const depth = 12_000;
    this.createQueueCustomers();
    this.customers.forEach((customer, index) => {
      customer.name.setText(index === 0 ? "Next guest" : "");
      customer.target.set(QUEUE_X[index]!, QUEUE_Y);
      customer.targetAlpha = index === 0 ? 1 : 0.82;
      customer.sprite.setVisible(true);
    });

    this.recipePlate = this.scene.add.container(this.laneX, this.stationY - 14).setDepth(depth + 4);
    const pan = this.scene.textures.exists("pack-ladle-pan")
      ? this.scene.add.image(0, 2, "pack-ladle-pan").setScale(1.65)
      : this.scene.add.ellipse(0, 2, 58, 27, 0x2d3430).setStrokeStyle(4, 0xb8783d);
    const food = this.scene.add.ellipse(0, -1, 37, 16, 0x8e5433);
    this.recipePlate.add([pan, food]);
    if (makeIngredientCrop(this.scene, "copper-ladle-meat", "pack-meat", { x: 30, y: 62, width: 24, height: 20 })) {
      this.recipePlate.add(this.scene.add.image(-8, -3, "copper-ladle-meat").setScale(0.56));
    }
    if (this.scene.textures.exists("pack-fern-herb")) {
      this.recipePlate.add(this.scene.add.image(10, -4, "pack-fern-herb").setOrigin(0.5, 0.72).setScale(0.42));
    }
    for (let i = 0; i < 8; i++) {
      const piece = this.scene.add.rectangle(((i * 13) % 30) - 15, ((i * 7) % 9) - 5, 7, 6,
        [0x8f4b35, 0xc9a04a, 0x6f934d][i % 3]).setAngle((i * 31) % 70 - 35);
      piece.setDepth(depth + 5);
      piece.setVisible(false);
      this.ingredientBits.push(piece);
      this.recipePlate.add(piece);
    }
    for (let i = 0; i < 3; i++) {
      const puff = this.scene.add.circle(this.laneX - 12 + i * 12, this.stationY - 43, 3, 0xf4e4cc, 0.62)
        .setDepth(depth + 6);
      this.steam.push(puff);
    }

    const panel = this.scene.add.container(0, 0).setScrollFactor(0).setDepth(depth + 20);
    this.hudPanel = panel;
    const bounds = this.scene.scale.gameSize;
    const panelWidth = Math.min(440, bounds.width - 32);
    const panelX = bounds.width / 2;
    const panelY = bounds.height - 92;
    const backdrop = this.scene.add.rectangle(panelX, panelY, panelWidth, 124, 0x1d2b25, 0.92)
      .setStrokeStyle(2, 0xc18a50, 0.95);
    this.dishName = this.scene.add.text(panelX, panelY - 49, "THE COPPER LADLE", {
      fontFamily: "Georgia, serif", fontSize: "17px", fontStyle: "bold", color: "#f1d8a6",
    }).setOrigin(0.5);
    this.status = this.scene.add.text(panelX, panelY + 42, "Space — start round   •   Esc — leave station", {
      fontFamily: "Georgia, serif", fontSize: "12px", color: "#e4d7bb", align: "center",
    }).setOrigin(0.5);
    this.stats = this.scene.add.text(panelX, panelY + 22, "120s  •  0 points  •  0 served", {
      fontFamily: "Georgia, serif", fontSize: "12px", color: "#f6e8c8",
    }).setOrigin(0.5);
    this.timerText = this.scene.add.text(panelX + panelWidth / 2 - 22, panelY - 48, "02:00", {
      fontFamily: "monospace", fontSize: "12px", color: "#f5c779",
    }).setOrigin(1, 0.5);
    panel.add([backdrop, this.dishName, this.stats, this.status, this.timerText]);
    this.sequence = this.scene.add.container(panelX, panelY - 13).setScrollFactor(0).setDepth(depth + 21);
    this.renderSequence();
    this.customerBubble = this.scene.add.container(this.laneX + 5, this.stationY - 90).setDepth(depth + 12);
    const bubble = this.scene.add.rectangle(0, 0, 118, 27, 0xf1e5c8).setStrokeStyle(2, 0x9c6a3b);
    const request = this.scene.add.text(0, 0, "ORDER UP", {
      fontFamily: "Georgia, serif", fontSize: "11px", fontStyle: "bold", color: "#4b3828",
    }).setOrigin(0.5);
    this.customerBubble.add([bubble, request]);
    this.customerBubble.setVisible(false);
  }

  private createQueueCustomers(): void {
    const depth = 12_000;
    const actualTexture = this.scene.textures.exists("tavern-b-idle") ? "tavern-b-idle" : "pella-idle-sheet";
    this.customers = Array.from({ length: QUEUE_SIZE }, (_, index) => {
      const x = QUEUE_X[index]!;
      const sprite = this.scene.add.sprite(x, QUEUE_Y, actualTexture, index % 4)
        .setOrigin(0.5, 0.82)
        .setScale(1.75)
        .setDepth(QUEUE_Y + 5)
        .setAlpha(1);
      if (this.scene.anims.exists("tavern-b-idle-loop")) sprite.play("tavern-b-idle-loop");
      const name = this.scene.add.text(x, QUEUE_Y - 57, "", {
        fontFamily: "Georgia, serif", fontSize: "9px", color: "#f5dfb2",
        stroke: "#26372b", strokeThickness: 3,
      }).setOrigin(0.5).setDepth(depth + 2);
      return { sprite, name, target: new Phaser.Math.Vector2(x, QUEUE_Y), targetAlpha: 1 };
    });
  }

  private positionSequence(): void {
    if (this.sequence === null) return;
    this.sequence.setScrollFactor(1).setPosition(this.player.x, this.player.y - 83);
  }

  private onKey(event: KeyboardEvent): void {
    if (this.handledKeyEvents.has(event)) return;
    this.handledKeyEvents.add(event);
    if (!this.active) return;
    const keyName = event.key.toLowerCase();
    if (keyName === "escape") {
      event.preventDefault();
      event.stopImmediatePropagation();
      this.close();
      this.showNotice("You stepped away from the Copper Ladle.");
      return;
    }
    if (keyName === " " || keyName === "enter") {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!this.running) this.startRound();
      else if (this.progress.index >= this.progress.expected.length) this.serve();
      return;
    }
    const key = keyName.toUpperCase() as CookKey;
    if (!["W", "A", "S", "D"].includes(key)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (!this.running || event.repeat) return;

    const result = submitCookKey(this.progress, key, performance.now());
    this.progress = result.progress;
    if (!result.accepted) return;
    if (result.correct) {
      this.correctInputs++;
      this.bestRoundCombo = Math.max(this.bestRoundCombo, this.progress.combo);
      this.recovering = false;
      if (this.progress.index >= this.progress.expected.length) {
        this.status?.setText("Dish ready — Space to serve");
        this.customerBubble?.setVisible(true);
        this.playConfirm(this.progress.combo);
        this.animateIngredientProgress();
        this.renderSequence(true);
      } else {
        this.status?.setText(`${this.progress.combo} on the rhythm — keep stirring!`);
        this.playConfirm(this.progress.combo);
        this.animateIngredientProgress();
        this.renderSequence(true);
      }
    } else {
      this.incorrectInputs++;
      const streak = this.progress.consecutiveMistakes;
      this.renderSequence(false, true);
      if (streak === 2) {
        this.playMistake(streak);
        this.status?.setText("Ouch! Watch the next arrow.");
        this.showReaction("Ouch!");
      } else if (result.recoveryStarted) {
        this.playMistake(streak);
        this.recovering = true;
        this.status?.setText("Yuck! Take a little breather…");
        this.showReaction("Yuck!");
        this.animateMistakeRecovery();
      } else {
        this.status?.setText("Not quite — try the highlighted direction.");
      }
    }
    this.updateStats();
  }

  private updateRecoveryFeedback(): void {
    if (!this.recovering) return;
    const remainingMs = this.progress.recoveryUntilMs - performance.now();
    if (remainingMs > 0) {
      this.status?.setText(`Recovering… ${Math.ceil(remainingMs / 100) / 10}s`);
      return;
    }
    this.recovering = false;
    this.status?.setText("Back to the recipe — follow the highlighted arrow.");
    this.renderSequence();
  }

  private showReaction(message: string): void {
    this.reactionText?.destroy();
    const reaction = this.scene.add.text(this.player.x, this.player.y - 118, message, {
      fontFamily: "Georgia, serif", fontSize: "18px", fontStyle: "bold", color: "#ffe0a1",
      stroke: "#5c3026", strokeThickness: 4,
    }).setOrigin(0.5).setDepth(12_040);
    this.reactionText = reaction;
    this.scene.tweens.add({
      targets: reaction, y: reaction.y - 15, alpha: 0, scale: 1.12, duration: 620,
      onComplete: () => {
        if (this.reactionText === reaction) this.reactionText = null;
        reaction.destroy();
      },
    });
  }

  private animateMistakeRecovery(): void {
    if (this.recipePlate !== null) {
      this.scene.tweens.add({ targets: this.recipePlate, angle: -4, duration: 70, yoyo: true, repeat: 2 });
    }
    this.scene.cameras.main.shake(110, 0.0015);
  }

  private startRound(): void {
    this.running = true;
    this.roundMs = ROUND_MS;
    this.score = 0;
    this.served = 0;
    this.correctInputs = 0;
    this.incorrectInputs = 0;
    this.recovering = false;
    this.bestRoundCombo = 0;
    this.status?.setText("Follow the arrows. Press Space when the dish is ready.");
    this.newOrder();
  }

  private serve(): void {
    const orderScore = scoreCookOrder(this.dish, this.progress, this.orderMs / 1000);
    this.score += orderScore;
    this.served++;
    const guest = this.customers[0];
    if (guest !== undefined) {
      guest.name.setText(["Lovely!", "Just right!", "More, please!"][this.served % 3]!);
      this.scene.tweens.add({ targets: guest.sprite, y: guest.sprite.y - 18, alpha: 0, duration: 480,
        onComplete: () => this.advanceQueue() });
    }
    this.customerBubble?.setVisible(false);
    this.status?.setText("Served! The next guest is stepping forward.");
    this.playServe(orderScore >= this.dish.baseScore * 1.25);
    this.updateStats();
    this.newOrder();
  }

  private advanceQueue(): void {
    if (!this.active) return;
    const first = this.customers.shift();
    if (first !== undefined) {
      first.sprite.setPosition(QUEUE_X[QUEUE_SIZE - 1]!, QUEUE_Y).setAlpha(0);
      first.name.setText("");
      this.customers.push(first);
    }
    this.customers.forEach((customer, index) => {
      const nextX = QUEUE_X[index]!;
      const nextY = QUEUE_Y;
      customer.name.setText(index === 0 ? "Next guest" : "");
      customer.target.set(nextX, nextY);
      customer.targetAlpha = index === 0 ? 1 : 0.82;
    });
    this.customerBubble?.setPosition(this.laneX + 5, this.stationY - 90);
  }

  private newOrder(): void {
    this.orderIndex++;
    this.orderMs = ORDER_MS;
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    this.dish = DISHES[this.seed % DISHES.length]!;
    const length = Math.min(10, this.dish.sequenceLength + Math.floor((ROUND_MS - this.roundMs) / 30_000));
    const expected = makeSequence(this.seed, length);
    this.progress = createCookProgress(expected);
    this.ingredientBits.forEach((piece) => piece.setVisible(false));
    this.dishName?.setText(`${this.dish.name}  ·  ${this.dish.baseScore} pts`);
    const request = this.customerBubble?.getAt(1);
    if (request instanceof Phaser.GameObjects.Text) request.setText(this.dish.name.toUpperCase());
    this.customerBubble?.setVisible(true);
    this.setFoodAppearance();
    this.renderSequence();
    this.updateStats();
  }

  private setFoodAppearance(): void {
    const base = this.dish.id === "soup" || this.dish.id === "mushroom_stew" ? 0xd3ad59 : 0x704329;
    const color = DISH_COLORS[this.dish.id] ?? base;
    this.ingredientBits.forEach((piece, index) => {
      piece.setFillStyle(index % 3 === 0 ? color : [0xa34f38, 0x82a251, 0xe0be67][index % 3]!);
    });
  }

  private animateIngredientProgress(): void {
    const ratio = this.progress.index / this.progress.expected.length;
    this.ingredientBits.forEach((piece, index) => {
      const visible = index < Math.ceil(ratio * this.ingredientBits.length);
      piece.setVisible(visible);
      if (visible) this.scene.tweens.add({ targets: piece, scaleX: 1.35, scaleY: 1.35, duration: 90, yoyo: true });
    });
    if (this.recipePlate !== null) {
      this.scene.tweens.add({ targets: this.recipePlate, scaleX: 1.05, scaleY: 0.94, duration: 100, yoyo: true });
    }
  }

  private renderSequence(pop = false, mistake = false): void {
    if (this.sequence === null || this.progress === undefined) return;
    const sequence = this.sequence;
    sequence.removeAll(true);
    this.progress.expected.forEach((key, index) => {
      const done = index < this.progress.index;
      const active = index === this.progress.index;
      const x = (index - (this.progress.expected.length - 1) / 2) * 36;
      const tile = this.scene.add.rectangle(x, 0, 30, 34, done ? 0x65805a : 0x29362e,
        active ? (mistake ? 0xff7464 : 0xffd27a) : 0x77826f)
        .setStrokeStyle(active ? 2 : 1, active ? (mistake ? 0xef6c5b : 0xf1c269) : 0x85775d);
      const arrow = this.scene.add.text(x, -1, done ? "✓" : ARROWS[key], {
        fontFamily: "Arial, sans-serif", fontSize: active ? "25px" : "22px", fontStyle: "bold",
        color: done ? "#e6f1cf" : active ? "#ffe5a8" : "#e6dfc8",
      }).setOrigin(0.5);
      sequence.add([tile, arrow]);
      if (active) this.scene.tweens.add({ targets: [tile, arrow], scale: 1.1, duration: 420, yoyo: true, repeat: -1 });
      if (pop && done && index === this.progress.index - 1) {
        this.scene.tweens.add({ targets: [tile, arrow], scale: 1.22, duration: 100, yoyo: true });
      }
    });
  }

  private updateQueue(delta: number): void {
    const factor = Math.min(1, delta / 130);
    this.customers.forEach((customer, index) => {
      customer.sprite.x = Phaser.Math.Linear(customer.sprite.x, customer.target.x, factor);
      customer.sprite.y = Phaser.Math.Linear(customer.sprite.y, customer.target.y, factor);
      customer.sprite.setDepth(customer.sprite.y + 5);
      customer.sprite.alpha = Phaser.Math.Linear(customer.sprite.alpha, customer.targetAlpha, factor);
      if (index > 0) customer.sprite.y += Math.sin((this.elapsed / 360) + index) * 0.08;
    });
  }

  private updateSteam(delta: number): void {
    const speed = this.progress === undefined ? 0.001 : 0.001 + this.progress.combo * 0.0001;
    this.steam.forEach((particle, index) => {
      particle.y = this.stationY - 42 - ((this.elapsed * speed + index * 12) % 18);
      particle.alpha = 0.25 + ((this.elapsed + index * 260) % 700) / 1000;
      particle.x = this.laneX - 12 + index * 12 + Math.sin(this.elapsed / 320 + index) * 3;
      if (this.running && this.progress !== undefined) particle.alpha *= 0.5 + this.progress.index / this.progress.expected.length;
    });
  }

  private updateTimer(): void {
    const seconds = Math.ceil(this.roundMs / 1000);
    this.timerText?.setText(`${Math.floor(seconds / 60).toString().padStart(2, "0")}:${(seconds % 60).toString().padStart(2, "0")}  ·  ${Math.ceil(this.orderMs / 1000)}s`);
    this.updateStats();
  }

  private updateStats(): void {
    this.stats?.setText(`${Math.ceil(this.roundMs / 1000)}s   ·   ${this.score} points   ·   ${this.served} served   ·   combo ${this.progress?.combo ?? 0}`);
  }

  private finishRound(): void {
    this.running = false;
    const accuracy = Math.round(100 * this.correctInputs / Math.max(1, this.correctInputs + this.incorrectInputs));
    this.dishName?.setText("ROUND COMPLETE");
    this.status?.setText(`Copper Ladle champion!  ${this.served} guests  ·  ${this.score} points\nBest combo ${this.bestRoundCombo}  ·  ${accuracy}% accuracy\nSpace — play again   •   Esc — leave`);
    this.timerText?.setText("00:00");
    this.customerBubble?.setVisible(false);
    this.sequence?.removeAll(true);
    this.showNotice(`Copper Ladle round finished: ${this.score} points, ${this.served} guests served.`);
  }
}

export function copperLadleStations(): readonly { id: number; x: number; y: number }[] {
  return COPPER_LADLE_STATION_APPROACHES;
}
