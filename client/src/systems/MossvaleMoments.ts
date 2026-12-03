import Phaser from "phaser";

import { GameAudioController } from "../audio/GameAudioController";
import { TemporaryExplorer } from "../entities/TemporaryExplorer";
import type { InteractionTarget } from "./InteractionSystem";
import { createPixelTexture } from "../world/pixelArt";

interface MomentProps {
  readonly curiosityStone: Phaser.GameObjects.Image;
  readonly gardenVisual: Phaser.GameObjects.Image;
  readonly signVisual: Phaser.GameObjects.Image;
  readonly bridgeVisual: Phaser.GameObjects.Image;
  readonly onHarvestGarden?: () => void;
}

interface PebbleRun {
  readonly stone: Phaser.GameObjects.Image;
  readonly startX: number;
  readonly baseY: number;
  hop: number;
  hits: number;
  nextHopAt: number;
  inputDeadline: number;
  awaitingInput: boolean;
  animating: boolean;
}

function createMomentTextures(scene: Phaser.Scene): void {
  if (!scene.textures.exists("mossvale-mossmote")) {
    createPixelTexture(scene, "mossvale-mossmote", 16, 14, (context) => {
      context.fillStyle = "#344b3b";
      context.fillRect(3, 5, 10, 7);
      context.fillRect(4, 3, 3, 4);
      context.fillRect(10, 3, 3, 4);
      context.fillRect(1, 8, 3, 3);
      context.fillRect(12, 8, 3, 3);
      context.fillStyle = "#7f9b5b";
      context.fillRect(4, 6, 8, 5);
      context.fillRect(6, 4, 4, 3);
      context.fillStyle = "#f0d99c";
      context.fillRect(5, 7, 2, 2);
      context.fillRect(10, 7, 2, 2);
      context.fillStyle = "#554237";
      context.fillRect(6, 8, 1, 1);
      context.fillRect(10, 8, 1, 1);
      context.fillStyle = "#bc7958";
      context.fillRect(7, 10, 3, 1);
      context.fillStyle = "#d9c184";
      context.fillRect(8, 2, 2, 3);
    });
  }

  if (!scene.textures.exists("mossvale-lost-button")) {
    createPixelTexture(scene, "mossvale-lost-button", 8, 8, (context) => {
      context.fillStyle = "#453c32";
      context.fillRect(1, 1, 6, 6);
      context.fillStyle = "#d7a85d";
      context.fillRect(2, 1, 4, 5);
      context.fillStyle = "#f0d59a";
      context.fillRect(3, 2, 2, 2);
      context.fillStyle = "#735443";
      context.fillRect(3, 5, 2, 1);
    });
  }

  if (!scene.textures.exists("mossvale-skip-pebble")) {
    createPixelTexture(scene, "mossvale-skip-pebble", 8, 6, (context) => {
      context.fillStyle = "#414d45";
      context.fillRect(1, 2, 6, 3);
      context.fillStyle = "#87907a";
      context.fillRect(2, 1, 4, 3);
      context.fillStyle = "#b0aa88";
      context.fillRect(3, 1, 2, 1);
    });
  }

  if (!scene.textures.exists("mossvale-pebble-pile")) {
    createPixelTexture(scene, "mossvale-pebble-pile", 24, 10, (context) => {
      context.fillStyle = "#4a5548";
      context.fillRect(1, 6, 8, 3);
      context.fillRect(8, 4, 8, 5);
      context.fillRect(15, 6, 8, 3);
      context.fillStyle = "#9ba087";
      context.fillRect(3, 5, 5, 3);
      context.fillRect(10, 3, 5, 4);
      context.fillRect(17, 5, 5, 3);
      context.fillStyle = "#c0b594";
      context.fillRect(11, 3, 2, 1);
    });
  }

  if (!scene.textures.exists("mossvale-serious-sprout")) {
    createPixelTexture(scene, "mossvale-serious-sprout", 16, 20, (context) => {
      context.fillStyle = "#42543b";
      context.fillRect(7, 10, 3, 9);
      context.fillRect(3, 8, 5, 4);
      context.fillRect(9, 6, 5, 4);
      context.fillStyle = "#73914f";
      context.fillRect(7, 11, 3, 7);
      context.fillRect(4, 8, 4, 3);
      context.fillRect(10, 6, 3, 3);
      context.fillStyle = "#e7d59b";
      context.fillRect(7, 2, 3, 3);
      context.fillRect(4, 4, 3, 3);
      context.fillRect(10, 4, 3, 3);
      context.fillRect(6, 7, 5, 3);
      context.fillStyle = "#5b4738";
      context.fillRect(7, 6, 1, 1);
      context.fillRect(10, 6, 1, 1);
      context.fillRect(8, 8, 2, 1);
    });
  }

  if (!scene.textures.exists("mossvale-skip-ripple")) {
    createPixelTexture(scene, "mossvale-skip-ripple", 16, 8, (context) => {
      context.fillStyle = "#9ac2a8";
      context.fillRect(2, 3, 3, 1);
      context.fillRect(11, 3, 3, 1);
      context.fillRect(4, 2, 2, 1);
      context.fillRect(10, 2, 2, 1);
      context.fillStyle = "#d3d5a5";
      context.fillRect(6, 3, 4, 1);
    });
  }
}

export class MossvaleMoments {
  readonly interactionTargets: readonly InteractionTarget[];

  private readonly signVisual: Phaser.GameObjects.Image;
  private readonly bridgeVisual: Phaser.GameObjects.Image;
  private readonly curiosityStone: Phaser.GameObjects.Image;
  private readonly sprout: Phaser.GameObjects.Image;
  private readonly mossmote: Phaser.GameObjects.Image;
  private readonly lostButton: Phaser.GameObjects.Image;
  private readonly pebblePile: Phaser.GameObjects.Image;
  private readonly skipTargetPosition = { x: 820, y: 635 };
  private readonly gardenTargetPosition = { x: 570, y: 452 };
  private readonly onHarvestGarden: (() => void) | undefined;
  private readonly reducedMotion: boolean;
  private stoneTaps = 0;
  private stoneAnimating = false;
  private mouseRevealed = false;
  private sproutGreeted = false;
  private gardenReadyAt = 0;
  private signReacted = false;
  private playerWasOnBridge = false;
  private bridgeMomentPlayed = false;
  private pebbleRun: PebbleRun | null = null;
  private bestPebbleSkips = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly player: TemporaryExplorer,
    private readonly audio: GameAudioController,
    props: MomentProps,
  ) {
    createMomentTextures(scene);
    this.signVisual = props.signVisual;
    this.bridgeVisual = props.bridgeVisual;
    this.curiosityStone = props.curiosityStone;
    this.onHarvestGarden = props.onHarvestGarden;

    this.reducedMotion =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    this.sprout = scene.add
      .image(
        props.gardenVisual.x,
        props.gardenVisual.y - 22,
        "mossvale-serious-sprout",
      )
      .setOrigin(0.5, 0.9)
      .setDepth(props.gardenVisual.depth + 1);
    this.mossmote = scene.add
      .image(
        this.curiosityStone.x,
        this.curiosityStone.y - 9,
        "mossvale-mossmote",
      )
      .setOrigin(0.5, 0.85)
      .setScale(1.3)
      .setDepth(this.curiosityStone.y + 2)
      .setVisible(false);
    this.lostButton = scene.add
      .image(0, 0, "mossvale-lost-button")
      .setOrigin(0.5, 0.85)
      .setScale(1.4)
      .setVisible(false);
    this.pebblePile = scene.add
      .image(
        this.skipTargetPosition.x,
        this.skipTargetPosition.y,
        "mossvale-pebble-pile",
      )
      .setOrigin(0.5, 0.9)
      .setDepth(this.skipTargetPosition.y);

    const stoneTarget: InteractionTarget = {
      position: this.curiosityStone,
      action: "Tap the suspicious stone",
      priority: 1,
      canInteract: () => !this.stoneAnimating && !this.mouseRevealed,
      interact: this.tapSuspiciousStone,
    };
    const moments = this;
    const skipTarget: InteractionTarget = {
      position: this.skipTargetPosition,
      get action() {
        return moments.pebbleRun === null
          ? "Skip a creek pebble"
          : "Catch the next skip";
      },
      priority: 1,
      canInteract: () => this.canInteractWithPebble(),
      interact: this.handlePebbleInteraction,
    };
    const sproutTarget: InteractionTarget = {
      position: this.gardenTargetPosition,
      get action() {
        return !moments.sproutGreeted
          ? "Greet the serious sprout"
          : "Harvest garden herbs";
      },
      priority: 1,
      canInteract: () =>
        !this.sproutGreeted || this.scene.time.now >= this.gardenReadyAt,
      interact: this.interactWithGarden,
    };
    const buttonTarget: InteractionTarget = {
      position: this.lostButton,
      action: "Inspect the tiny button",
      priority: 1,
      canInteract: () => this.lostButton.visible,
      interact: this.inspectLostButton,
    };

    this.interactionTargets = [
      stoneTarget,
      skipTarget,
      sproutTarget,
      buttonTarget,
    ];
  }

  update(time: number): void {
    this.updateBridgeMoment();
    this.updatePebbleRun(time);
  }

  reactToTrailSign(): void {
    if (this.signReacted) {
      return;
    }

    this.signReacted = true;
    this.audio.playMischief();
    this.showCaption(
      "The sign has formed an opinion about Tavi's hat.",
      this.signVisual.x,
      this.signVisual.y - 30,
    );

    if (!this.reducedMotion) {
      this.scene.tweens.add({
        targets: this.signVisual,
        angle: 14,
        duration: 110,
        yoyo: true,
        repeat: 1,
        ease: "Sine.InOut",
        onComplete: () => this.signVisual.setAngle(0),
      });
    }
  }

  destroy(): void {
    const run = this.pebbleRun;
    if (run !== null) {
      this.scene.tweens.killTweensOf(run.stone);
      run.stone.destroy();
      this.pebbleRun = null;
    }

    this.scene.tweens.killTweensOf(this.signVisual);
    this.scene.tweens.killTweensOf(this.bridgeVisual);
    this.scene.tweens.killTweensOf(this.curiosityStone);
    this.scene.tweens.killTweensOf(this.sprout);
    this.scene.tweens.killTweensOf(this.mossmote);
    this.scene.tweens.killTweensOf(this.lostButton);
  }

  private readonly tapSuspiciousStone = (): void => {
    this.stoneTaps += 1;
    this.stoneAnimating = true;
    this.audio.playStoneTap();

    if (this.reducedMotion) {
      this.stoneAnimating = false;
      this.afterStoneTap();
      return;
    }

    this.scene.tweens.add({
      targets: this.curiosityStone,
      x: this.curiosityStone.x + (this.stoneTaps % 2 === 0 ? -2 : 2),
      angle: this.stoneTaps % 2 === 0 ? 4 : -4,
      duration: 65,
      yoyo: true,
      repeat: 1,
      ease: "Sine.InOut",
      onComplete: () => {
        this.curiosityStone.setAngle(0);
        this.stoneAnimating = false;
        this.afterStoneTap();
      },
    });
  };

  private afterStoneTap(): void {
    if (this.stoneTaps === 1) {
      this.showCaption(
        "A tiny tap answers from underneath.",
        this.curiosityStone.x,
        this.curiosityStone.y - 16,
      );
      return;
    }

    if (this.stoneTaps === 2) {
      this.showCaption(
        "There is definitely a roommate.",
        this.curiosityStone.x,
        this.curiosityStone.y - 16,
      );
      return;
    }

    this.revealMossmote();
  }

  private revealMossmote(): void {
    this.mouseRevealed = true;
    this.audio.playMischief();
    this.mossmote
      .setPosition(this.curiosityStone.x, this.curiosityStone.y - 9)
      .setAlpha(1)
      .setVisible(true)
      .setDepth(this.curiosityStone.y + 2);

    const hideX = this.curiosityStone.x + 46;
    const hideY = this.curiosityStone.y - 5;
    this.lostButton
      .setPosition(hideX, hideY)
      .setAlpha(0)
      .setVisible(true)
      .setDepth(hideY + 1);

    this.scene.tweens.add({
      targets: this.mossmote,
      x: hideX,
      y: hideY - 12,
      duration: this.reducedMotion ? 1 : 360,
      ease: "Cubic.Out",
      onComplete: () => {
        this.audio.playMischief();
        this.scene.tweens.add({
          targets: this.lostButton,
          alpha: 1,
          y: hideY,
          duration: this.reducedMotion ? 1 : 180,
          ease: "Cubic.Out",
        });
        this.showCaption(
          "A tiny mossmote has stolen a button and left it here.",
          hideX,
          hideY - 20,
        );
        this.scene.tweens.add({
          targets: this.mossmote,
          x: hideX + 16,
          y: hideY - 28,
          alpha: 0,
          duration: this.reducedMotion ? 1 : 240,
          ease: "Cubic.In",
          onComplete: () => this.mossmote.setVisible(false),
        });
      },
    });
  }

  private readonly inspectLostButton = (): void => {
    this.audio.playMischief();
    this.showCaption(
      "One button. Tiny bite marks. No coat in sight.",
      this.lostButton.x,
      this.lostButton.y - 12,
      1500,
    );
    this.lostButton.setVisible(false);
  };

  private readonly interactWithGarden = (): void => {
    if (!this.sproutGreeted) {
      this.greetSprout();
      this.gardenReadyAt = this.scene.time.now + 4000;
      return;
    }

    this.gardenReadyAt = this.scene.time.now + 45_000;
    this.audio.playSproutSneeze();
    this.onHarvestGarden?.();
    this.showCaption(
      "Fresh herbs clipped! They will grow back soon.",
      this.sprout.x,
      this.sprout.y - 18,
    );
  };

  private readonly greetSprout = (): void => {
    this.sproutGreeted = true;
    this.audio.playSproutSneeze();
    this.showCaption(
      "The sprout sneezes. It looks relieved.",
      this.sprout.x,
      this.sprout.y - 18,
    );

    if (!this.reducedMotion) {
      this.scene.tweens.add({
        targets: this.sprout,
        angle: -11,
        y: this.sprout.y - 3,
        duration: 75,
        yoyo: true,
        repeat: 2,
        ease: "Sine.InOut",
        onComplete: () => {
          this.sprout.setAngle(0);
        },
      });
    }

    for (let index = 0; index < 4; index += 1) {
      const direction = index % 2 === 0 ? -1 : 1;
      const petal = this.scene.add
        .image(this.sprout.x, this.sprout.y - 10, "mossvale-petal")
        .setDepth(this.sprout.depth + 1);
      this.scene.tweens.add({
        targets: petal,
        x: petal.x + direction * (8 + index * 2),
        y: petal.y - 8 + index * 3,
        alpha: 0,
        duration: this.reducedMotion ? 1 : 330 + index * 30,
        delay: index * 24,
        ease: "Cubic.Out",
        onComplete: () => petal.destroy(),
      });
    }
  };

  private updateBridgeMoment(): void {
    const onBridge =
      Math.abs(this.player.y - this.bridgeVisual.y) < 34 &&
      Math.abs(this.player.x - this.bridgeVisual.x) <
        this.bridgeVisual.width / 2 - 12;

    if (onBridge && !this.playerWasOnBridge && !this.bridgeMomentPlayed) {
      this.bridgeMomentPlayed = true;
      this.audio.playBridgeCreak();
      this.showCaption(
        "The empty end answers back.",
        this.bridgeVisual.x,
        this.bridgeVisual.y - 42,
      );

      if (!this.reducedMotion) {
        this.scene.tweens.add({
          targets: this.bridgeVisual,
          y: this.bridgeVisual.y + 2,
          duration: 70,
          yoyo: true,
          repeat: 1,
          ease: "Sine.InOut",
        });
      }

      this.scene.time.delayedCall(165, () => this.audio.playBridgeCreak());
    }

    this.playerWasOnBridge = onBridge;
  }

  private canInteractWithPebble(): boolean {
    const run = this.pebbleRun;
    return (
      run === null ||
      (run.awaitingInput && this.scene.time.now <= run.inputDeadline)
    );
  }

  private readonly handlePebbleInteraction = (): void => {
    if (this.pebbleRun === null) {
      this.startPebbleRun();
      return;
    }

    const run = this.pebbleRun;
    if (!run.awaitingInput || this.scene.time.now > run.inputDeadline) {
      return;
    }

    run.hits += 1;
    run.awaitingInput = false;
    run.nextHopAt = this.scene.time.now + 110;
    this.audio.playStoneTap();
    this.showCaption(
      run.hits === 3 ? "The pebble is showing off." : "Nice skip!",
      run.stone.x,
      run.stone.y - 12,
      700,
    );
  };

  private startPebbleRun(): void {
    const baseY = this.skipTargetPosition.y - 2;
    const startX = this.skipTargetPosition.x;
    const stone = this.scene.add
      .image(startX, baseY, "mossvale-skip-pebble")
      .setOrigin(0.5)
      .setDepth(baseY + 1);

    this.pebbleRun = {
      stone,
      startX,
      baseY,
      hop: 0,
      hits: 0,
      nextHopAt: this.scene.time.now + 180,
      inputDeadline: 0,
      awaitingInput: false,
      animating: false,
    };
    this.pebblePile.setTint(0xf0d59a);
    this.showCaption(
      "Press E as each splash lands to keep it skipping.",
      this.skipTargetPosition.x,
      this.skipTargetPosition.y - 12,
      1300,
    );
  }

  private updatePebbleRun(time: number): void {
    const run = this.pebbleRun;
    if (run === null || run.animating) {
      return;
    }

    if (run.awaitingInput) {
      if (time <= run.inputDeadline) {
        return;
      }

      run.awaitingInput = false;
      if (run.hop >= 3) {
        this.finishPebbleRun(run);
        return;
      }

      run.nextHopAt = time + 170;
    }

    if (time >= run.nextHopAt) {
      if (run.hop >= 3) {
        this.finishPebbleRun(run);
      } else {
        this.animateNextHop(run);
      }
    }
  }

  private animateNextHop(run: PebbleRun): void {
    run.hop += 1;
    run.animating = true;
    const landingX = run.startX + run.hop * 23 + run.hits * 4;
    const jumpDuration = this.reducedMotion ? 1 : 135;
    const landingDuration = this.reducedMotion ? 1 : 105;

    this.scene.tweens.add({
      targets: run.stone,
      x: landingX,
      y: run.baseY - 12,
      duration: jumpDuration,
      ease: "Cubic.Out",
      onComplete: () => {
        this.scene.tweens.add({
          targets: run.stone,
          y: run.baseY,
          duration: landingDuration,
          ease: "Quad.In",
          onComplete: () => {
            run.animating = false;
            run.awaitingInput = true;
            run.inputDeadline =
              this.scene.time.now + (this.reducedMotion ? 650 : 450);
            this.audio.playCreekPlip();
            this.createRipple(landingX, run.baseY);
            this.showCaption(
              "Plip! Press E for another skip.",
              this.skipTargetPosition.x,
              this.skipTargetPosition.y - 12,
              620,
            );
          },
        });
      },
    });
  }

  private finishPebbleRun(run: PebbleRun): void {
    const isNewBest = run.hits > this.bestPebbleSkips;
    this.bestPebbleSkips = Math.max(this.bestPebbleSkips, run.hits);
    const result =
      run.hits === 0
        ? "The creek returns your pebble with a look."
        : run.hits === 1
          ? "One skip. The creek pretends not to be impressed."
          : run.hits === 2
            ? "Two skips. Tavi has started taking notes."
            : "Three skips! Somewhere, a pebble feels famous.";
    const record = isNewBest ? " New best!" : "";

    this.pebbleRun = null;
    this.pebblePile.clearTint();
    this.showCaption(
      `${result}${record}`,
      this.skipTargetPosition.x,
      this.skipTargetPosition.y - 12,
      1700,
    );
    this.scene.time.delayedCall(220, () => run.stone.destroy());
  }

  private createRipple(x: number, y: number): void {
    const ripple = this.scene.add
      .image(x, y, "mossvale-skip-ripple")
      .setDepth(y + 1)
      .setAlpha(0.8);
    this.scene.tweens.add({
      targets: ripple,
      scaleX: this.reducedMotion ? 1.1 : 1.7,
      scaleY: this.reducedMotion ? 1 : 1.4,
      alpha: 0,
      duration: this.reducedMotion ? 180 : 360,
      ease: "Sine.Out",
      onComplete: () => ripple.destroy(),
    });
  }

  private showCaption(
    message: string,
    x: number,
    y: number,
    duration = 1150,
  ): void {
    const caption = this.scene.add
      .text(x, y, message, {
        color: "#f0d8a4",
        backgroundColor: "#263e32",
        fontFamily: "Georgia, serif",
        fontSize: "11px",
        padding: { x: 5, y: 3 },
        stroke: "#17281f",
        strokeThickness: 2,
        align: "center",
      })
      .setOrigin(0.5, 1)
      .setDepth(10000);

    this.scene.tweens.add({
      targets: caption,
      y: y - 14,
      alpha: 0,
      duration: this.reducedMotion ? 1 : duration,
      ease: "Cubic.Out",
      onComplete: () => caption.destroy(),
    });
  }
}
