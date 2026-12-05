import Phaser from "phaser";
import {
  COPPER_LADLE_STATION_APPROACHES,
  type CopperCookInput,
  type CopperMatchAborted,
  type CopperMatchPhase,
  type CopperMatchResults,
  type CopperMatchStateMessage,
  type CopperOpponentProgress,
  type CopperOrderMessage,
  type CopperProgressMessage,
  type CopperReadyState,
  type CopperSyncResult,
} from "../../../shared/src/multiplayer.js";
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

// Bridge to the multiplayer transport, implemented by FoundationScene. Keeps the
// cook-off free of any direct Colyseus dependency.
export interface CopperOnlineBridge {
  readonly ownSessionId: string;
  ready(ready: boolean): void;
  sendInput(matchId: number, key: CopperCookInput): void;
  rematch(): void;
  sync(): void;
}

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

// Shared opponent reactions. Good events use green, bad events use red. The same
// server-authoritative ev/evSeq drives both clients, so reactions stay in sync.
const GOOD_REACTIONS = [
  "COOL!", "NICE!", "GREAT JOB!", "AMAZING!", "PERFECT!",
  "INCREDIBLE!", "MASTER CHEF!", "YOU'RE ON FIRE!",
] as const;
const BAD_REACTIONS = [
  "YUCK!", "OUCH!", "NOT AGAIN!", "COME ON!", "THAT'S ROUGH!",
  "YOU CAN DO BETTER!", "OH NO!", "WHAT WAS THAT?!",
] as const;
const REACTION_GREEN = 0x7bd66a;
const REACTION_RED = 0xe2604f;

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

  // --- Online competitive mode (server-authoritative) ---
  private competitive = false;
  private bridge: CopperOnlineBridge | null = null;
  private matchId = 0;
  private phase: "waiting" | CopperMatchPhase = "waiting";
  private serverOffset = 0;
  private startAt = 0;
  private endsAt = 0;
  private orderEndsAt = 0;
  private ownSeq: CookKey[] = [];
  private ownScore = 0;
  private ownCombo = 0;
  private ownBestCombo = 0;
  private ownMistakes = 0;
  private ownServed = 0;
  private recoveryRemainingMs = 0;
  private readySelf = false;
  private readyOpp = false;
  private oppName = "Opponent";
  private oppScore = 0;
  private oppCombo = 0;
  private oppIndex = 0;
  private oppMistakes = 0;
  private oppServed = 0;
  private oppSeq: CookKey[] = [];
  private oppOrderIndex = 0;
  private results: CopperMatchResults | null = null;
  private countdownText: Phaser.GameObjects.Text | null = null;
  private opponentPanel: Phaser.GameObjects.Container | null = null;
  private opponentHeader: Phaser.GameObjects.Text | null = null;
  private opponentStats: Phaser.GameObjects.Text | null = null;
  private opponentArrows: Phaser.GameObjects.Text | null = null;
  private opponentReaction: Phaser.GameObjects.Text | null = null;
  private oppEvSeq = 0;
  private lastGoodReaction = -1;
  private lastBadReaction = -1;
  private readonly playerNames = new Map<string, string>();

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
    // During a live competitive match, closing the interface only detaches the
    // UI: the server keeps the match and station so it can be restored via
    // copper:sync on reopen. Otherwise (solo, waiting, or finished) release the
    // station so ownership is not leaked.
    const keepMatch = this.competitive && (this.phase === "countdown" || this.phase === "playing");
    if (this.competitive && this.bridge !== null && !keepMatch) this.bridge.ready(false);
    this.active = false;
    this.running = false;
    if (!keepMatch) this.releaseStation();
    this.sequence?.destroy(true);
    this.hudPanel?.destroy(true);
    this.recipePlate?.destroy(true);
    this.customerBubble?.destroy(true);
    this.reactionText?.destroy();
    this.dishName?.destroy();
    this.status?.destroy();
    this.stats?.destroy();
    this.timerText?.destroy();
    this.countdownText?.destroy();
    this.opponentPanel?.destroy(true);
    this.steam.forEach((particle) => particle.destroy());
    this.ingredientBits.forEach((piece) => piece.destroy());
    this.sequence = this.recipePlate = this.customerBubble = null;
    this.hudPanel = null;
    this.reactionText = null;
    this.countdownText = null;
    this.opponentPanel = null;
    this.opponentHeader = this.opponentStats = this.opponentArrows = null;
    this.competitive = false;
    this.bridge = null;
    this.results = null;
    this.oppSeq = [];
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
    if (this.competitive) {
      this.updateCompetitive(delta);
      this.positionSequence();
      this.updateQueue(delta);
      this.updateSteam(delta);
      return;
    }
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
    if (this.competitive) {
      this.onCompetitiveKey(event, keyName);
      return;
    }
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

  // === Online competitive mode (server-authoritative) ======================

  openCompetitive(stationIndex: number, bridge: CopperOnlineBridge): void {
    if (this.active) return;
    const station = STATIONS[stationIndex];
    if (station === undefined) return;
    this.competitive = true;
    this.bridge = bridge;
    this.active = true;
    this.running = false;
    this.laneX = station.x;
    this.stationY = station.y;
    this.matchId = 0;
    this.phase = "waiting";
    this.serverOffset = 0;
    this.startAt = this.endsAt = this.orderEndsAt = 0;
    this.orderIndex = 0;
    this.ownScore = this.ownCombo = this.ownBestCombo = this.ownMistakes = this.ownServed = 0;
    this.recoveryRemainingMs = 0;
    this.readySelf = this.readyOpp = false;
    this.oppName = "Opponent";
    this.oppScore = this.oppCombo = this.oppIndex = this.oppMistakes = this.oppServed = 0;
    this.oppSeq = [];
    this.oppOrderIndex = 0;
    this.results = null;
    this.playerNames.clear();
    this.resetReactionState();
    this.roundMs = ROUND_MS;
    this.orderMs = ORDER_MS;
    this.score = 0;
    this.served = 0;
    this.bestRoundCombo = 0;
    this.progress = undefined as unknown as CookProgress;
    this.createInWorldPresentation();
    this.createCompetitiveOverlays();
    this.setEscapeHandler(() => this.close());
    this.keyboard.on("keydown", this.keyHandler);
    this.updateReadyUI();
    this.showNotice("The Copper Ladle is ready. Press Space to ready up for a duel.");
    bridge.sync();
  }

  private createCompetitiveOverlays(): void {
    const depth = 12_000;
    const bounds = this.scene.scale.gameSize;
    this.countdownText = this.scene.add.text(bounds.width / 2, bounds.height / 2 - 40, "", {
      fontFamily: "Georgia, serif", fontSize: "64px", fontStyle: "bold", color: "#ffe0a1",
      stroke: "#5c3026", strokeThickness: 6,
    }).setOrigin(0.5).setScrollFactor(0).setDepth(depth + 30).setVisible(false);

    // Lightweight floating opponent readout in the lower-left open area. No panel
    // background or border; readability comes from a soft text shadow only.
    this.opponentHeader = this.scene.add.text(0, 0, "Opponent", {
      fontFamily: "Georgia, serif", fontSize: "16px", fontStyle: "bold", color: "#f1d8a6",
    }).setOrigin(0, 0).setShadow(1, 1, "#26372b", 3, true, true);
    this.opponentStats = this.scene.add.text(0, 21, "", {
      fontFamily: "Georgia, serif", fontSize: "11px", color: "#f6e8c8",
    }).setOrigin(0, 0).setShadow(1, 1, "#26372b", 3, true, true);
    this.opponentArrows = this.scene.add.text(0, 40, "", {
      fontFamily: "Arial, sans-serif", fontSize: "17px", fontStyle: "bold", color: "#ffe5a8",
      lineSpacing: 2,
    }).setOrigin(0, 0).setShadow(1, 1, "#26372b", 3, true, true);
    this.opponentReaction = this.scene.add.text(132, 2, "", {
      fontFamily: "Georgia, serif", fontSize: "15px", fontStyle: "bold", color: "#7bd66a",
      stroke: "#26372b", strokeThickness: 3,
    }).setOrigin(0, 0.5);
    this.opponentPanel = this.scene.add.container(18, bounds.height - 236)
      .setScrollFactor(0).setDepth(depth + 20);
    this.opponentPanel.add([this.opponentHeader, this.opponentStats, this.opponentArrows, this.opponentReaction]);
  }

  private comboLabel(combo: number): string {
    if (combo >= 20) return "UNREAL";
    if (combo >= 15) return "INSANE";
    if (combo >= 10) return "CRAZY";
    if (combo >= 5) return "NICE";
    return "COOL";
  }

  private updateReadyUI(): void {
    if (this.phase === "waiting") {
      this.status?.setText(this.readySelf ? "Ready! Waiting for opponent…" : "Press Space to ready up   •   Esc — leave");
    }
    this.updateOpponentPanel();
  }

  private updateOpponentPanel(): void {
    if (this.opponentHeader === null || this.opponentStats === null || this.opponentArrows === null) return;
    this.opponentHeader.setText(this.oppName);
    if (this.phase === "waiting") {
      this.opponentStats.setText(this.readyOpp ? "Ready" : "Not ready");
      this.opponentArrows.setText("");
      return;
    }
    this.opponentStats.setText(`${this.oppScore} pts  ·  combo ${this.oppCombo}  ·  ${this.oppMistakes} mistakes`);
    // Vertical sequence: completed steps check off, current step stays highlighted.
    this.opponentArrows.setText(this.oppSeq.map((key, index) => (index < this.oppIndex ? "✓" : ARROWS[key])).join("\n"));
  }

  applyMatchState(message: CopperMatchStateMessage): void {
    if (!this.active || !this.competitive) return;
    if (this.matchId !== 0 && message.matchId !== this.matchId) return;
    this.matchId = message.matchId;
    this.phase = message.phase;
    this.serverOffset = message.serverTime - Date.now();
    this.startAt = message.startAt;
    this.endsAt = message.endsAt;
    this.playerNames.clear();
    const opponent = message.players.find((p) => p.sessionId !== this.bridge?.ownSessionId);
    for (const p of message.players) this.playerNames.set(p.sessionId, p.name);
    if (opponent !== undefined) this.oppName = opponent.name;
    if (message.phase === "countdown") {
      this.running = false;
      this.status?.setText("Get ready…");
    } else if (message.phase === "playing") {
      this.running = true;
      this.countdownText?.setVisible(false);
      this.status?.setText("Follow the arrows. Press Space to serve.");
    }
    this.updateOpponentPanel();
  }

  applyOrder(message: CopperOrderMessage): void {
    if (!this.active || !this.competitive) return;
    if (message.matchId !== this.matchId) return;
    this.orderIndex = message.orderIndex;
    this.orderEndsAt = message.orderEndsAt;
    this.serverOffset = message.serverTime - Date.now();
    this.ownSeq = message.sequence as CookKey[];
    this.progress = createCookProgress(this.ownSeq);
    this.ownCombo = 0;
    this.ownMistakes = 0;
    this.recovering = false;
    this.recoveryRemainingMs = 0;
    this.dish = DISHES.find((entry) => entry.id === message.dishId) ?? DISHES[0]!;
    this.dishName?.setText(`${this.dish.name}  ·  ${this.dish.baseScore} pts`);
    const request = this.customerBubble?.getAt(1);
    if (request instanceof Phaser.GameObjects.Text) request.setText(this.dish.name.toUpperCase());
    this.customerBubble?.setVisible(true);
    this.setFoodAppearance();
    this.renderSequence();
    this.updateStats();
  }

  applyProgress(message: CopperProgressMessage): void {
    if (!this.active || !this.competitive) return;
    if (message.matchId !== this.matchId) return;
    this.ownScore = message.score;
    this.ownCombo = message.combo;
    this.ownBestCombo = message.bestCombo;
    this.ownMistakes = message.mistakes;
    this.ownServed = message.served;
    this.recoveryRemainingMs = message.recoveryRemainingMs;
    if (this.progress !== undefined) {
      this.progress = {
        ...this.progress,
        index: message.index,
        combo: message.combo,
        mistakes: message.mistakes,
        bestCombo: Math.max(this.progress.bestCombo, message.bestCombo),
      };
    }
    this.score = message.score;
    this.served = message.served;
    this.bestRoundCombo = message.bestCombo;
    if (message.ev === "correct") {
      this.playConfirm(message.combo);
      this.showReaction(this.comboLabel(message.combo));
      this.animateIngredientProgress();
    } else if (message.ev === "recover") {
      this.playMistake(3);
      this.showReaction("Yuck!");
      this.animateMistakeRecovery();
      this.recovering = true;
    } else if (message.ev === "mistake") {
      this.playMistake(2);
      this.showReaction("Ouch!");
    }
    this.renderSequence(message.ev === "correct");
    this.updateStats();
    this.updateOpponentPanel();
  }

  applyOpponent(message: CopperOpponentProgress, silent = false): void {
    if (!this.active || !this.competitive) return;
    if (message.matchId !== this.matchId) return;
    this.oppScore = message.score;
    this.oppCombo = message.combo;
    this.oppIndex = message.index;
    this.oppMistakes = message.mistakes;
    this.oppServed = message.served;
    this.oppOrderIndex = message.orderIndex;
    if (message.sequence !== undefined) this.oppSeq = message.sequence as CookKey[];
    // Drive reactions only from new authoritative events, never from score deltas.
    if (!silent && message.evSeq > this.oppEvSeq) {
      this.oppEvSeq = message.evSeq;
      if (message.ev === "correct") this.showOpponentReaction(true);
      else if (message.ev === "mistake" || message.ev === "recover") this.showOpponentReaction(false);
    } else if (message.evSeq > this.oppEvSeq) {
      this.oppEvSeq = message.evSeq;
    }
    this.updateOpponentPanel();
  }

  applyResults(message: CopperMatchResults): void {
    if (!this.active || !this.competitive) return;
    if (message.matchId !== this.matchId) return;
    this.results = message;
    this.running = false;
    this.phase = "finished";
    this.countdownText?.setVisible(false);
    const mine = message.players.find((p) => p.sessionId === this.bridge?.ownSessionId);
    const theirs = message.players.find((p) => p.sessionId !== this.bridge?.ownSessionId);
    const draw = message.winnerId === null;
    const won = message.winnerId === this.bridge?.ownSessionId;
    this.dishName?.setText("ROUND COMPLETE");
    this.status?.setText(`${draw ? "Draw!" : won ? "You win!" : "You lose"}   ${mine?.score ?? 0} – ${theirs?.score ?? 0}\nSpace — rematch   •   Esc — leave`);
    this.timerText?.setText("00:00");
    this.sequence?.removeAll(true);
    this.customerBubble?.setVisible(false);
    this.showNotice(draw ? "The cook-off ended in a draw." : won ? "You won the Copper Ladle cook-off!" : "Your opponent won the cook-off.");
    this.updateOpponentPanel();
    this.showVictoryAnnouncement();
  }

  applyAborted(message: CopperMatchAborted): void {
    if (!this.competitive) return;
    if (message.matchId !== this.matchId) return;
    this.running = false;
    this.phase = "waiting";
    this.matchId = 0;
    this.results = null;
    this.readySelf = this.readyOpp = false;
    this.countdownText?.setVisible(false);
    this.sequence?.removeAll(true);
    this.oppSeq = [];
    this.resetReactionState();
    this.updateReadyUI();
    this.showNotice("The cook-off was cancelled. Press Space to ready up again.");
  }

  applySync(result: CopperSyncResult): void {
    if (!this.active || !this.competitive || !result.active) return;
    if (result.match !== undefined) this.applyMatchState(result.match);
    if (result.order !== undefined) this.applyOrder(result.order);
    if (result.progress !== undefined) this.applyProgress(result.progress);
    if (result.opponent !== undefined) this.applyOpponent(result.opponent, true);
  }

  applyReadyState(state: CopperReadyState): void {
    if (!this.active || !this.competitive) return;
    if (state.sessionId === this.bridge?.ownSessionId) return;
    this.readyOpp = state.ready;
    this.updateReadyUI();
  }

  handleDisconnect(): void {
    if (!this.competitive) return;
    this.applyAborted({ matchId: this.matchId, reason: "disconnect" });
  }

  private pickReaction(good: boolean): string {
    const list: readonly string[] = good ? GOOD_REACTIONS : BAD_REACTIONS;
    const last = good ? this.lastGoodReaction : this.lastBadReaction;
    let index = Math.floor(Math.random() * list.length);
    if (list.length > 1 && index === last) {
      index = (index + 1 + Math.floor(Math.random() * (list.length - 1))) % list.length;
    }
    if (good) this.lastGoodReaction = index;
    else this.lastBadReaction = index;
    return list[index]!;
  }

  private showOpponentReaction(good: boolean): void {
    const text = this.opponentReaction;
    if (text === null) return;
    this.scene.tweens.killTweensOf(text);
    const baseX = 132;
    const baseY = 2;
    text.setText(this.pickReaction(good));
    text.setColor(good ? "#7bd66a" : "#e2604f");
    text.setAlpha(1).setScale(1).setPosition(baseX, baseY);
    if (good) {
      text.setScale(0.6);
      this.scene.tweens.add({ targets: text, scale: 1.12, duration: 150, yoyo: true, ease: "Quad.Out" });
    } else {
      this.scene.tweens.add({ targets: text, x: baseX - 6, duration: 55, yoyo: true, repeat: 2 });
    }
    this.scene.tweens.add({ targets: text, alpha: 0, delay: 950, duration: 480 });
  }

  private spawnGoldenSparks(container: Phaser.GameObjects.Container, frameW: number, celebratory: boolean): void {
    const scene = this.scene;
    const count = celebratory ? 26 : 10;
    for (let i = 0; i < count; i += 1) {
      const size = 3 + Math.random() * 3;
      const spark = scene.add.rectangle(0, 0, size, size, Math.random() < 0.5 ? 0xf3d98a : 0xc9a24a).setAlpha(0.92);
      container.add(spark);
      const fromX = (Math.random() - 0.5) * frameW * 0.7;
      spark.setPosition(fromX, 58);
      scene.tweens.add({
        targets: spark,
        x: fromX + (Math.random() - 0.5) * 90,
        y: 40 - 80 - Math.random() * 90,
        alpha: 0,
        angle: Math.random() * 360,
        duration: 900 + Math.random() * 700,
        delay: Math.random() * 500,
        ease: "Cubic.Out",
        onComplete: () => spark.destroy(),
      });
    }
  }

  private showVictoryAnnouncement(): void {
    const results = this.results;
    if (results === null) return;
    const scene = this.scene;
    const bounds = scene.scale.gameSize;
    const ownId = this.bridge?.ownSessionId;
    const draw = results.winnerId === null;
    const won = results.winnerId === ownId;
    const winnerName = draw
      ? ""
      : this.playerNames.get(results.winnerId ?? "") ?? (won ? "You" : this.oppName);
    const mine = results.players.find((p) => p.sessionId === ownId);
    const theirs = results.players.find((p) => p.sessionId !== ownId);
    // Floating in-world announcement in the open sky area — no panel or border.
    const container = scene.add.container(bounds.width / 2, bounds.height * 0.26)
      .setScrollFactor(0).setDepth(12_050).setAlpha(0).setScale(0.8);
    const frameW = Math.min(560, bounds.width - 48);
    let title: string;
    let titleColor: string;
    let subtitle: string;
    if (draw) {
      title = "DRAW";
      titleColor = "#e8d7a6";
      subtitle = "Evenly matched, partners.";
    } else if (won) {
      title = "VICTORY";
      titleColor = "#f3d98a";
      subtitle = `${winnerName} takes the ladle!`;
    } else {
      title = "DEFEAT";
      titleColor = "#e0b48a";
      subtitle = `${winnerName} wins this round.`;
    }
    const titleText = scene.add.text(0, -72, title, {
      fontFamily: "Georgia, serif", fontSize: "56px", fontStyle: "bold", color: titleColor,
      stroke: "#3a2a18", strokeThickness: 7,
    }).setOrigin(0.5).setShadow(2, 2, "#1b140c", 4, true, true);
    const nameText = scene.add.text(0, -24, draw ? "" : winnerName, {
      fontFamily: "Georgia, serif", fontSize: "26px", fontStyle: "bold",
      color: won ? "#8fe07a" : "#f0d9a8", stroke: "#26372b", strokeThickness: 4,
    }).setOrigin(0.5).setShadow(1, 1, "#1b140c", 3, true, true);
    const subText = scene.add.text(0, 8, subtitle, {
      fontFamily: "Georgia, serif", fontSize: "15px", color: "#efe2c4", align: "center",
    }).setOrigin(0.5).setShadow(1, 1, "#1b140c", 3, true, true);
    const scoreText = scene.add.text(0, 32, `${mine?.score ?? 0}  –  ${theirs?.score ?? 0}`, {
      fontFamily: "Georgia, serif", fontSize: "20px", fontStyle: "bold", color: "#f3d98a", align: "center",
    }).setOrigin(0.5).setShadow(1, 1, "#1b140c", 3, true, true);
    const controlsText = scene.add.text(0, 56, "Space — rematch   •   Esc — leave", {
      fontFamily: "Georgia, serif", fontSize: "12px", color: "#e4d7bb", align: "center",
    }).setOrigin(0.5).setShadow(1, 1, "#1b140c", 3, true, true);
    container.add([titleText, nameText, subText, scoreText, controlsText]);
    scene.tweens.add({ targets: container, alpha: 1, scale: 1, duration: 320, ease: "Back.Out" });
    if (!draw && !won) {
      scene.tweens.add({ targets: titleText, angle: -2, duration: 200, yoyo: true, repeat: 1, delay: 340 });
    }
    this.spawnGoldenSparks(container, frameW, won || draw);
    scene.tweens.add({
      targets: container, alpha: 0, scale: 1.04, delay: 2600, duration: 420,
      onComplete: () => container.destroy(),
    });
  }

  private resetReactionState(): void {
    this.oppEvSeq = 0;
    this.lastGoodReaction = -1;
    this.lastBadReaction = -1;
    this.opponentReaction?.setText("");
  }

  private resetForRematch(): void {
    this.running = false;
    this.phase = "waiting";
    this.results = null;
    this.readySelf = this.readyOpp = false;
    this.matchId = 0;
    this.ownScore = this.ownCombo = this.ownBestCombo = this.ownMistakes = this.ownServed = 0;
    this.score = 0;
    this.served = 0;
    this.bestRoundCombo = 0;
    this.oppScore = this.oppCombo = this.oppIndex = this.oppMistakes = this.oppServed = 0;
    this.oppSeq = [];
    this.oppOrderIndex = 0;
    this.recoveryRemainingMs = 0;
    this.recovering = false;
    this.countdownText?.setVisible(false);
    this.progress = undefined as unknown as CookProgress;
    this.sequence?.removeAll(true);
    this.resetReactionState();
    this.updateReadyUI();
  }

  private updateCompetitive(delta: number): void {
    const now = Date.now() + this.serverOffset;
    if (this.phase === "countdown") {
      if (now >= this.startAt) {
        this.phase = "playing";
        this.running = true;
        this.countdownText?.setVisible(false);
        this.status?.setText("Follow the arrows. Press Space to serve.");
      } else if (this.countdownText !== null) {
        const remaining = this.startAt - now;
        this.countdownText.setVisible(true).setText(String(Math.max(1, Math.ceil(remaining / 1000))));
      }
    }
    if (this.running && this.phase === "playing") {
      this.roundMs = Math.max(0, this.endsAt - now);
      this.orderMs = Math.max(0, this.orderEndsAt - now);
      this.updateTimer();
      if (this.recoveryRemainingMs > 0) {
        this.recoveryRemainingMs = Math.max(0, this.recoveryRemainingMs - delta);
        if (this.recoveryRemainingMs === 0) {
          this.recovering = false;
          this.status?.setText("Back to the recipe — follow the highlighted arrow.");
          this.renderSequence();
        } else {
          this.status?.setText(`Recovering… ${(this.recoveryRemainingMs / 1000).toFixed(1)}s`);
        }
      }
    }
  }

  private onCompetitiveKey(event: KeyboardEvent, keyName: string): void {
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
      if (this.phase === "finished") {
        this.resetForRematch();
        this.bridge?.rematch();
        return;
      }
      if (this.phase === "waiting") {
        this.readySelf = !this.readySelf;
        this.bridge?.ready(this.readySelf);
        this.updateReadyUI();
        return;
      }
      if (this.running && this.progress !== undefined && this.progress.index >= this.progress.expected.length) {
        this.bridge?.sendInput(this.matchId, "SERVE");
      }
      return;
    }
    const key = keyName.toUpperCase() as CookKey;
    if (key === "W" || key === "A" || key === "S" || key === "D") {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (this.running && !event.repeat) this.bridge?.sendInput(this.matchId, key);
    }
  }
}

export function copperLadleStations(): readonly { id: number; x: number; y: number }[] {
  return COPPER_LADLE_STATION_APPROACHES;
}
