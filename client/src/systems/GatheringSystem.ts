import Phaser from "phaser";

import { getItemDefinition, type ItemId } from "./ItemDefinitions";
import { Inventory } from "./Inventory";
import type { InteractionTarget } from "./InteractionSystem";

export interface GatherableResource {
  readonly id: string;
  readonly itemId: ItemId;
  readonly quantity: number;
  readonly position: { readonly x: number; readonly y: number };
  readonly visual: Phaser.GameObjects.Image;
  readonly textureKey?: string;
  readonly tint?: number;
}

interface ResourceState extends GatherableResource {
  depleted: boolean;
  respawnTimer: Phaser.Time.TimerEvent | null;
}

const RESOURCE_RESPAWN_MS = 30_000;

export class GatheringSystem {
  readonly interactionTargets: readonly InteractionTarget[];

  private readonly resources: readonly ResourceState[];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly inventory: Inventory,
    resources: readonly GatherableResource[],
    private readonly showNotice: (message: string) => void,
    private readonly onGather?: (itemId: ItemId) => void,
  ) {
    this.resources = resources.map((resource) => ({
      ...resource,
      depleted: false,
      respawnTimer: null,
    }));

    this.interactionTargets = this.resources.map((resource) => {
      const system = this;
      return {
        position: resource.position,
        get action() {
          const item = getItemDefinition(resource.itemId);
          return `Gather ${item.name} ×${resource.quantity}`;
        },
        priority: 2,
        canInteract: () => !resource.depleted,
        interact: () => system.gather(resource),
      };
    });
  }

  destroy(): void {
    this.resources.forEach((resource) => {
      resource.respawnTimer?.remove(false);
      resource.respawnTimer = null;
    });
  }

  private gather(resource: ResourceState): void {
    const isMineral =
      resource.itemId === "creekstone" || resource.itemId === "creek_crystal";
    const hasPickaxe =
      isMineral &&
      this.inventory
        .getSnapshot()
        .stacks.some((stack) => stack.itemId === "explorer_pick");
    const amount = hasPickaxe ? resource.quantity + 1 : resource.quantity;
    const result = this.inventory.add(resource.itemId, amount);
    if (!result.ok) {
      this.showNotice("Your pack is full. Make room before gathering more.");
      return;
    }

    const item = getItemDefinition(resource.itemId);
    resource.depleted = true;
    resource.visual.setAlpha(0.3);
    resource.visual.setTint(0x899178);
    this.onGather?.(resource.itemId);
    this.showNotice(
      hasPickaxe
        ? `+${amount} ${item.name} (Pickaxe +1)`
        : `+${amount} ${item.name}`,
    );
    resource.respawnTimer = this.scene.time.delayedCall(
      RESOURCE_RESPAWN_MS,
      () => {
        resource.depleted = false;
        resource.respawnTimer = null;
        if (resource.tint === undefined) {
          resource.visual.clearTint();
        } else {
          resource.visual.setTint(resource.tint);
        }
        resource.visual.setAlpha(1);
      },
    );
  }
}
