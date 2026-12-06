import Phaser from "phaser";

import { GameAudioController } from "../audio/GameAudioController";
import { CharacterNameplate } from "../entities/CharacterNameplate";
import { TemporaryExplorer } from "../entities/TemporaryExplorer";
import { isCharacterProfile, type CharacterProfile } from "../systems/CharacterProfile";
import { FootstepEffects } from "../systems/FootstepEffects";
import { InteractionSystem, type InteractionTarget } from "../systems/InteractionSystem";
import { PlayerMovement } from "../systems/PlayerMovement";
import { GameHud } from "../ui/GameHud";
import { createHouseInteriorTextures } from "../world/HouseInteriorArt";

interface LaunchData {
  readonly hud: GameHud;
  readonly gameAudio: GameAudioController;
  readonly profile: CharacterProfile;
  readonly onReturn: () => void;
}

function isLaunchData(value: unknown): value is LaunchData {
  if (typeof value !== "object" || value === null) return false;
  return "hud" in value && value.hud instanceof GameHud &&
    "gameAudio" in value && value.gameAudio instanceof GameAudioController &&
    "profile" in value && isCharacterProfile(value.profile) &&
    "onReturn" in value && typeof value.onReturn === "function";
}

/** A separate, walkable interior for Merebridge's riverside home. */
export class MerebridgeRiversideInteriorScene extends Phaser.Scene {
  static readonly KEY = "merebridge-riverside-interior";

  private launchData!: LaunchData;
  private player!: TemporaryExplorer;
  private nameplate!: CharacterNameplate;
  private movement!: PlayerMovement;
  private footstepEffects!: FootstepEffects;
  private interactions!: InteractionSystem;
  private blockers!: Phaser.Physics.Arcade.StaticGroup;

  constructor() {
    super(MerebridgeRiversideInteriorScene.KEY);
  }

  create(input?: unknown): void {
    if (!isLaunchData(input)) throw new Error("Riverside House needs the current player profile.");
    this.launchData = input;
    this.launchData.hud.setCustomizeCharacterHandler(null);
    createHouseInteriorTextures(this);
    this.physics.world.setBounds(0, 0, 960, 540);
    this.cameras.main.setBounds(0, 0, 960, 540).setBackgroundColor("#30271f");
    this.cameras.main.setZoom(1);
    this.cameras.main.centerOn(480, 270);

    this.add.image(0, 0, "house-interior-room").setOrigin(0).setDepth(-1000);
    this.add.image(270, 315, "house-interior-rug").setDepth(-980);
    this.add.image(178, 123, "house-interior-fireplace").setDepth(220);
    this.add.image(773, 123, "house-interior-shelf").setDepth(205);
    this.add.image(485, 278, "house-interior-table").setDepth(310);
    if (this.textures.exists("pack-interior-bed")) {
      this.add.image(790, 360, "pack-interior-bed").setDepth(360);
    }
    this.add.text(480, 77, "RIVERSIDE HOUSE", {
      color: "#e6cf9d", fontFamily: "Georgia, serif", fontSize: "14px", fontStyle: "bold",
      stroke: "#34271e", strokeThickness: 4,
    }).setOrigin(0.5).setDepth(500);

    this.blockers = this.physics.add.staticGroup();
    this.addBlocker(178, 160, 96, 42);
    this.addBlocker(773, 155, 108, 36);
    this.addBlocker(485, 284, 106, 38);
    this.addBlocker(790, 360, 32, 38);

    this.player = new TemporaryExplorer(this, 480, 435, input.profile.appearanceId);
    this.nameplate = new CharacterNameplate(this, this.player, input.profile.name);
    this.physics.add.collider(this.player, this.blockers);
    this.movement = new PlayerMovement(this, this.player);
    this.footstepEffects = new FootstepEffects(this);
    const targets: InteractionTarget[] = [
      {
        position: { x: 480, y: 497 }, action: "Leave Riverside House", priority: 3,
        interact: () => this.leave(),
      },
      {
        position: { x: 178, y: 196 }, action: "Warm up by the hearth", priority: 1,
        interact: () => this.launchData.hud.showNotice("A kettle ticks softly on the hearth."),
      },
      {
        position: { x: 773, y: 190 }, action: "Browse the river charts", priority: 1,
        interact: () => this.launchData.hud.showNotice("Hand-drawn river bends and ferry times fill the shelf."),
      },
    ];
    this.interactions = new InteractionSystem(
      this, this.player, targets,
      (prompt) => this.launchData.hud.setInteractionPrompt(prompt),
      () => this.launchData.gameAudio.playInteraction(),
    );
    this.cameras.main.fadeIn(180, 24, 33, 30);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.handleShutdown, this);
  }

  override update(time: number, delta: number): void {
    this.nameplate.update();
    const enabled = !this.launchData.hud.isInputCaptured;
    this.movement.setEnabled(enabled);
    this.interactions.setEnabled(enabled);
    if (enabled) this.movement.update(time);
    const moving = enabled && this.movement.isMoving;
    const sprinting = moving && this.movement.isSprinting;
    this.launchData.gameAudio.updateFootsteps(delta, moving, sprinting, "wood");
    this.footstepEffects.update(delta, this.player.x, this.player.y, moving, sprinting, "wood");
    this.interactions.update();
    this.player.setDepth(this.player.y);
  }

  private addBlocker(x: number, y: number, width: number, height: number): void {
    const blocker = this.add.rectangle(x, y, width, height, 0, 0).setVisible(false);
    this.physics.add.existing(blocker, true);
    this.blockers.add(blocker);
  }

  private leave(): void {
    this.interactions.setEnabled(false);
    this.movement.setEnabled(false);
    this.cameras.main.fadeOut(180, 24, 33, 30, (_camera: unknown, progress: number) => {
      if (progress >= 1) {
        this.scene.stop();
        this.launchData.onReturn();
      }
    });
  }

  private handleShutdown(): void {
    this.interactions?.destroy();
  }
}
