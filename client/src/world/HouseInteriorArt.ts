import Phaser from "phaser";

import { createPixelTexture } from "./pixelArt";

function createTextureIfMissing(
  scene: Phaser.Scene,
  key: string,
  width: number,
  height: number,
  paint: (context: CanvasRenderingContext2D) => void,
): void {
  if (!scene.textures.exists(key)) {
    createPixelTexture(scene, key, width, height, paint);
  }
}

function drawWindow(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
): void {
  context.fillStyle = "#342d27";
  context.fillRect(x, y, 92, 54);
  context.fillStyle = "#b98c57";
  context.fillRect(x + 4, y + 4, 84, 46);
  context.fillStyle = "#8ab2a0";
  context.fillRect(x + 8, y + 8, 76, 38);
  context.fillStyle = "#d9c993";
  context.fillRect(x + 44, y + 8, 4, 38);
  context.fillRect(x + 8, y + 25, 76, 4);
  context.fillStyle = "#e7d8aa";
  context.fillRect(x + 11, y + 11, 24, 2);
}

function drawInterior(context: CanvasRenderingContext2D): void {
  context.fillStyle = "#3c332c";
  context.fillRect(0, 0, 960, 540);

  context.fillStyle = "#684a36";
  context.fillRect(0, 0, 960, 108);
  for (let x = 0; x < 960; x += 48) {
    context.fillStyle = x % 96 === 0 ? "#78563d" : "#60432f";
    context.fillRect(x, 0, 4, 108);
    context.fillRect(x + 22, 38, 3, 5);
  }
  context.fillStyle = "#513a2d";
  context.fillRect(0, 94, 960, 8);
  context.fillStyle = "#9c744b";
  context.fillRect(0, 101, 960, 10);
  context.fillStyle = "#d0ad70";
  context.fillRect(0, 105, 960, 2);

  context.fillStyle = "#987149";
  context.fillRect(0, 111, 960, 429);
  for (let y = 116; y < 540; y += 28) {
    const stagger = y % 48 === 20 ? 24 : 0;
    context.fillStyle = y % 56 === 4 ? "#a27a50" : "#8e6945";
    context.fillRect(0, y, 960, 2);
    for (let x = stagger; x < 960; x += 112) {
      context.fillRect(x, y - 10, 2, 12);
    }
    context.fillStyle = "#a37a50";
    context.fillRect(70 + ((y * 13) % 700), y + 11, 13, 1);
  }

  drawWindow(context, 176, 26);
  drawWindow(context, 692, 26);

  context.fillStyle = "#47372c";
  context.fillRect(0, 0, 15, 540);
  context.fillRect(945, 0, 15, 540);
  context.fillStyle = "#c29a62";
  context.fillRect(15, 0, 4, 540);
  context.fillRect(941, 0, 4, 540);

  context.fillStyle = "#49372e";
  context.fillRect(0, 518, 428, 22);
  context.fillRect(532, 518, 428, 22);
  context.fillRect(428, 474, 104, 8);
  context.fillStyle = "#b17b48";
  context.fillRect(436, 482, 88, 58);
  context.fillStyle = "#d0ad70";
  context.fillRect(441, 486, 78, 4);
  context.fillRect(441, 532, 78, 4);
  context.fillStyle = "#81583b";
  context.fillRect(446, 493, 32, 34);
  context.fillRect(483, 493, 32, 34);
  context.fillStyle = "#e0c47d";
  context.fillRect(505, 507, 3, 3);
}

function drawRug(context: CanvasRenderingContext2D): void {
  context.fillStyle = "#554039";
  context.fillRect(4, 5, 192, 102);
  context.fillStyle = "#a56c52";
  context.fillRect(9, 9, 182, 94);
  context.fillStyle = "#6b7953";
  context.fillRect(15, 15, 170, 82);
  context.fillStyle = "#d2b178";
  context.fillRect(23, 23, 154, 4);
  context.fillRect(23, 85, 154, 4);
  context.fillRect(23, 23, 4, 66);
  context.fillRect(173, 23, 4, 66);
  context.fillStyle = "#a36b55";
  context.fillRect(43, 41, 52, 4);
  context.fillRect(95, 41, 4, 22);
  context.fillRect(95, 59, 52, 4);
  context.fillStyle = "#4e8178";
  context.fillRect(97, 45, 4, 13);
  context.fillRect(101, 53, 16, 4);
  context.fillRect(113, 49, 4, 8);
  context.fillRect(117, 49, 22, 4);
  context.fillStyle = "#e0c48b";
  context.fillRect(38, 36, 3, 3);
  context.fillRect(139, 57, 3, 3);
  context.fillRect(80, 68, 3, 3);
}

function drawRouteBoard(context: CanvasRenderingContext2D): void {
  context.fillStyle = "#47372d";
  context.fillRect(4, 5, 172, 62);
  context.fillStyle = "#b17b48";
  context.fillRect(8, 8, 164, 56);
  context.fillStyle = "#674a35";
  context.fillRect(13, 13, 154, 46);
  context.fillStyle = "#d8c694";
  context.fillRect(17, 17, 146, 38);

  context.fillStyle = "#c5b17d";
  for (let x = 23; x < 160; x += 13) {
    context.fillRect(x, 20, 1, 31);
  }
  for (let y = 24; y < 53; y += 9) {
    context.fillRect(21, y, 138, 1);
  }

  context.fillStyle = "#528078";
  context.fillRect(39, 22, 4, 10);
  context.fillRect(43, 28, 24, 4);
  context.fillRect(63, 31, 4, 14);
  context.fillRect(67, 41, 26, 4);
  context.fillRect(89, 32, 4, 13);
  context.fillRect(93, 30, 25, 4);
  context.fillRect(114, 22, 4, 12);
  context.fillRect(118, 22, 25, 4);

  context.fillStyle = "#a55f4c";
  context.fillRect(36, 19, 9, 3);
  context.fillRect(113, 43, 9, 3);
  context.fillStyle = "#e7d5a5";
  context.fillRect(38, 20, 4, 1);
  context.fillRect(115, 44, 4, 1);
}

function drawTable(context: CanvasRenderingContext2D): void {
  context.fillStyle = "#49372e";
  context.fillRect(10, 36, 12, 31);
  context.fillRect(104, 36, 12, 31);
  context.fillRect(5, 28, 116, 10);
  context.fillStyle = "#8c5e3d";
  context.fillRect(0, 10, 126, 28);
  context.fillStyle = "#b17b48";
  context.fillRect(5, 14, 116, 19);
  context.fillStyle = "#d1a069";
  context.fillRect(10, 16, 105, 3);
  context.fillStyle = "#704c35";
  context.fillRect(20, 23, 24, 2);
  context.fillRect(82, 27, 27, 2);
  context.fillStyle = "#d9c993";
  context.fillRect(52, 19, 21, 12);
  context.fillStyle = "#4f7b76";
  context.fillRect(56, 22, 3, 5);
  context.fillRect(61, 22, 8, 2);
  context.fillStyle = "#7b9b67";
  context.fillRect(58, 18, 8, 2);
}

function drawFireplace(context: CanvasRenderingContext2D): void {
  context.fillStyle = "#493d35";
  context.fillRect(4, 4, 102, 86);
  context.fillStyle = "#737466";
  context.fillRect(10, 10, 90, 72);
  context.fillStyle = "#8c8a75";
  context.fillRect(13, 14, 84, 12);
  context.fillRect(13, 31, 16, 17);
  context.fillRect(80, 31, 17, 17);
  context.fillRect(13, 54, 84, 24);
  context.fillStyle = "#55483b";
  context.fillRect(32, 30, 45, 37);
  context.fillStyle = "#262a25";
  context.fillRect(37, 35, 35, 30);
  context.fillStyle = "#bd7049";
  context.fillRect(46, 49, 16, 14);
  context.fillStyle = "#e0a45f";
  context.fillRect(50, 42, 10, 19);
  context.fillStyle = "#f0d091";
  context.fillRect(53, 39, 4, 14);
}

function drawShelf(context: CanvasRenderingContext2D): void {
  context.fillStyle = "#49372e";
  context.fillRect(4, 5, 120, 66);
  context.fillStyle = "#82583b";
  context.fillRect(9, 10, 110, 56);
  context.fillStyle = "#b17b48";
  context.fillRect(10, 31, 108, 5);
  context.fillRect(10, 53, 108, 5);
  context.fillStyle = "#d0ad70";
  context.fillRect(15, 12, 9, 18);
  context.fillRect(27, 16, 11, 14);
  context.fillRect(42, 13, 8, 17);
  context.fillRect(57, 14, 14, 16);
  context.fillRect(79, 17, 10, 13);
  context.fillRect(98, 12, 12, 18);
  context.fillStyle = "#59744f";
  context.fillRect(18, 37, 13, 15);
  context.fillRect(39, 40, 9, 12);
  context.fillRect(55, 36, 12, 16);
  context.fillRect(77, 39, 15, 13);
  context.fillStyle = "#a65c4c";
  context.fillRect(98, 38, 12, 14);
}

export function createHouseInteriorTextures(scene: Phaser.Scene): void {
  createTextureIfMissing(scene, "house-interior-room", 960, 540, drawInterior);
  createTextureIfMissing(
    scene,
    "house-interior-route-board",
    180,
    72,
    drawRouteBoard,
  );
  createTextureIfMissing(scene, "house-interior-rug", 200, 112, drawRug);
  createTextureIfMissing(scene, "house-interior-table", 126, 72, drawTable);
  createTextureIfMissing(scene, "house-interior-fireplace", 110, 94, drawFireplace);
  createTextureIfMissing(scene, "house-interior-shelf", 128, 76, drawShelf);

  createTextureIfMissing(scene, "furniture-oak_table", 44, 28, (ctx) => {
    ctx.fillStyle = "rgba(24, 34, 28, 0.25)";
    ctx.fillRect(2, 22, 40, 5);
    ctx.fillStyle = "#3a291f";
    ctx.fillRect(4, 3, 36, 20);
    ctx.fillStyle = "#a57348";
    ctx.fillRect(6, 5, 32, 10);
    ctx.fillStyle = "#c28e5c";
    ctx.fillRect(8, 6, 28, 3);
    ctx.fillStyle = "#6d482d";
    ctx.fillRect(6, 15, 32, 4);
    ctx.fillRect(7, 19, 5, 5);
    ctx.fillRect(32, 19, 5, 5);
  });

  createTextureIfMissing(scene, "furniture-potted_fern", 24, 32, (ctx) => {
    ctx.fillStyle = "rgba(24, 34, 28, 0.25)";
    ctx.fillRect(4, 26, 16, 4);
    ctx.fillStyle = "#3d2a20";
    ctx.fillRect(6, 17, 12, 11);
    ctx.fillStyle = "#a96045";
    ctx.fillRect(7, 18, 10, 9);
    ctx.fillStyle = "#c77a58";
    ctx.fillRect(6, 16, 12, 3);
    ctx.fillStyle = "#38573d";
    ctx.fillRect(4, 6, 16, 10);
    ctx.fillStyle = "#699658";
    ctx.fillRect(6, 4, 12, 10);
    ctx.fillStyle = "#8ebc72";
    ctx.fillRect(8, 6, 8, 5);
  });

  createTextureIfMissing(scene, "furniture-bookshelf", 48, 36, (ctx) => {
    ctx.fillStyle = "rgba(24, 34, 28, 0.25)";
    ctx.fillRect(2, 30, 44, 5);
    ctx.fillStyle = "#36251c";
    ctx.fillRect(3, 2, 42, 30);
    ctx.fillStyle = "#7a5236";
    ctx.fillRect(5, 4, 38, 26);
    ctx.fillStyle = "#4d3322";
    ctx.fillRect(7, 7, 34, 8);
    ctx.fillRect(7, 18, 34, 8);
    const colors = ["#b55b48", "#5f8c69", "#c9a45c", "#5c7d99"];
    colors.forEach((c, i) => {
      ctx.fillStyle = c;
      ctx.fillRect(9 + i * 8, 8, 6, 7);
      ctx.fillRect(11 + i * 7, 19, 5, 7);
    });
  });

  createTextureIfMissing(scene, "furniture-woven_rug", 64, 40, (ctx) => {
    ctx.fillStyle = "#4d382d";
    ctx.fillRect(2, 2, 60, 36);
    ctx.fillStyle = "#9e5c45";
    ctx.fillRect(4, 4, 56, 32);
    ctx.fillStyle = "#5c7552";
    ctx.fillRect(8, 8, 48, 24);
    ctx.fillStyle = "#d9bc82";
    ctx.fillRect(12, 12, 40, 2);
    ctx.fillRect(12, 26, 40, 2);
  });

  createTextureIfMissing(scene, "furniture-crystal_lantern", 24, 32, (ctx) => {
    ctx.fillStyle = "rgba(24, 34, 28, 0.25)";
    ctx.fillRect(4, 26, 16, 4);
    ctx.fillStyle = "#3a4542";
    ctx.fillRect(7, 19, 10, 9);
    ctx.fillStyle = "#62736e";
    ctx.fillRect(8, 20, 8, 7);
    ctx.fillStyle = "#488e94";
    ctx.fillRect(8, 7, 8, 12);
    ctx.fillStyle = "#9be3d0";
    ctx.fillRect(9, 8, 6, 9);
    ctx.fillStyle = "#e3fff7";
    ctx.fillRect(11, 10, 2, 5);
  });
}
