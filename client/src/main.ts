import Phaser from "phaser";

import { FoundationScene } from "./scenes/FoundationScene";
import { HouseInteriorScene } from "./scenes/HouseInteriorScene";
import { WhisperingHollowScene } from "./scenes/WhisperingHollowScene";
import "./style.css";

new Phaser.Game({
  type: Phaser.AUTO,
  parent: "game",
  width: 960,
  height: 540,
  backgroundColor: "#172720",
  pixelArt: true,
  roundPixels: true,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  physics: {
    default: "arcade",
    arcade: {
      debug: false,
    },
  },
  scene: [FoundationScene, HouseInteriorScene, WhisperingHollowScene],
});

