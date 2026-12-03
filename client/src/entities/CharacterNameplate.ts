import Phaser from "phaser";

type PositionedCharacter = Phaser.GameObjects.Sprite;

interface NameplateOptions {
  readonly frameHeight: number;
  readonly headTop: number;
}

const DEFAULT_OPTIONS: NameplateOptions = {
  frameHeight: 64,
  headTop: 18,
};

const HEAD_GAP = 4;

export class CharacterNameplate extends Phaser.GameObjects.Container {
  private readonly label: Phaser.GameObjects.Text;
  private currentName: string;

  constructor(
    scene: Phaser.Scene,
    private readonly character: PositionedCharacter,
    name: string,
    private readonly options: NameplateOptions = DEFAULT_OPTIONS,
  ) {
    super(scene, character.x, character.y);
    this.currentName = "";
    this.label = scene.add
      .text(0, 0, name, {
        color: "#f0d8a4",
        fontFamily: "Georgia, serif",
        fontSize: "9px",
        fontStyle: "bold",
        stroke: "#172720",
        strokeThickness: 3,
      })
      .setOrigin(0.5, 1);

    this.add(this.label);
    this.setScrollFactor(1);
    this.setCharacterName(name);
    this.update();
    scene.add.existing(this);
  }

  setCharacterName(name: string): void {
    if (this.currentName === name) {
      return;
    }

    this.currentName = name;
    this.label.setText(name);
    this.setSize(this.label.width, this.label.height);
  }

  override update(): void {
    const frameScale = this.character.displayHeight / this.options.frameHeight;
    const characterTop =
      this.character.y - this.character.originY * this.character.displayHeight;
    const headTop = characterTop + this.options.headTop * frameScale;

    this.setPosition(this.character.x, headTop - HEAD_GAP);
    this.setDepth(this.character.y + 3);
  }
}
