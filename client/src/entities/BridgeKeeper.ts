import Phaser from "phaser";

import { CharacterNameplate } from "./CharacterNameplate";
import { createExplorerTextures } from "../world/explorerSprites";

const FOOT_ANCHOR_Y = 47 / 64;

export class BridgeKeeper extends Phaser.Physics.Arcade.Sprite {
  private readonly shadow: Phaser.GameObjects.Image;
  readonly nameplate: CharacterNameplate;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    createExplorerTextures(scene);

    if (!scene.anims.exists("tavi-idle")) {
      scene.anims.create({
        key: "tavi-idle",
        frames: scene.anims.generateFrameNumbers("tavi-idle-sheet", {
          start: 0,
          end: 3,
        }),
        frameRate: 2.5,
        repeat: -1,
      });
    }

    super(scene, x, y, "tavi-idle-sheet", 0);

    scene.add.existing(this);
    scene.physics.add.existing(this, true);

    this.setOrigin(0.5, FOOT_ANCHOR_Y);
    this.setScale(1.75);
    this.setDepth(y);
    this.play("tavi-idle");

    this.shadow = scene.add.image(x, y + 1, "explorer-shadow");
    this.shadow.setOrigin(0.5, 0.5);
    this.shadow.setScale(1.75);
    this.shadow.setDepth(y - 1);

    const body = this.body;
    if (!(body instanceof Phaser.Physics.Arcade.StaticBody)) {
      throw new Error("Tavi requires a static Arcade Physics body.");
    }

    body.setSize(12, 8);
    body.setOffset(26, 39);
    this.nameplate = new CharacterNameplate(scene, this, "Tavi", {
      frameHeight: 64,
      headTop: 15,
    });
  }

  override update(): void {
    this.shadow.setPosition(this.x, this.y + 1);
    this.shadow.setDepth(this.y - 1);
    this.setDepth(this.y);
    this.nameplate.update();
  }
}
