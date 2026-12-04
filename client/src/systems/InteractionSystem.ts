import Phaser from "phaser";

export interface InteractionTarget {
  readonly position: { readonly x: number; readonly y: number };
  readonly action: string;
  readonly priority: number;
  readonly canInteract?: () => boolean;
  readonly interact: () => void;
}

const INTERACTION_RANGE = 62;

export class InteractionSystem {
  private readonly interactKey: Phaser.Input.Keyboard.Key;
  private readonly keyboard: Phaser.Input.Keyboard.KeyboardPlugin;
  private enabled = true;
  private waitForRelease = false;
  private currentPrompt: string | null = null;

  constructor(
    scene: Phaser.Scene,
    private readonly player: Phaser.GameObjects.GameObject & {
      readonly x: number;
      readonly y: number;
    },
    targets: readonly InteractionTarget[],
    private readonly showPrompt: (prompt: string | null) => void,
    private readonly onInteract?: () => void,
  ) {
    this.targets = [...targets];
    const keyboard = scene.input.keyboard;
    if (keyboard === null) {
      throw new Error("Keyboard input is unavailable for interactions.");
    }

    this.keyboard = keyboard;
    this.interactKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.E);
  }

  private readonly targets: InteractionTarget[];

  addTarget(target: InteractionTarget): void {
    if (!this.targets.includes(target)) this.targets.push(target);
  }

  removeTarget(target: InteractionTarget): void {
    const index = this.targets.indexOf(target);
    if (index >= 0) this.targets.splice(index, 1);
  }

  update(): void {
    if (!this.enabled) {
      this.setPrompt(null);
      return;
    }

    if (this.waitForRelease) {
      if (this.interactKey.isDown) {
        return;
      }

      this.waitForRelease = false;
    }

    const target = this.findNearestTarget();
    this.setPrompt(target === null ? null : `E — ${target.action}`);

    if (target !== null && Phaser.Input.Keyboard.JustDown(this.interactKey)) {
      this.setPrompt(null);
      this.onInteract?.();
      target.interact();
    }
  }

  setEnabled(enabled: boolean): void {
    if (this.enabled === enabled) {
      return;
    }

    this.enabled = enabled;
    this.waitForRelease = enabled && this.interactKey.isDown;
    if (!enabled) {
      this.setPrompt(null);
    }
  }

  destroy(): void {
    this.setPrompt(null);
    this.keyboard.removeKey(this.interactKey);
  }

  private findNearestTarget(): InteractionTarget | null {
    let nearest: InteractionTarget | null = null;
    let nearestDistance = INTERACTION_RANGE * INTERACTION_RANGE;

    for (const target of this.targets) {
      if (target.canInteract !== undefined && !target.canInteract()) {
        continue;
      }

      const deltaX = target.position.x - this.player.x;
      const deltaY = target.position.y - this.player.y;
      const distance = deltaX * deltaX + deltaY * deltaY;

      if (
        distance < nearestDistance ||
        (distance === nearestDistance &&
          nearest !== null &&
          target.priority > nearest.priority)
      ) {
        nearest = target;
        nearestDistance = distance;
      }
    }

    return nearest;
  }

  private setPrompt(prompt: string | null): void {
    if (this.currentPrompt === prompt) {
      return;
    }

    this.currentPrompt = prompt;
    this.showPrompt(prompt);
  }
}
