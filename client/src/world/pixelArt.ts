import Phaser from "phaser";

type PaintTexture = (context: CanvasRenderingContext2D) => void;

export function createPixelTexture(
  scene: Phaser.Scene,
  key: string,
  width: number,
  height: number,
  paint: PaintTexture,
): void {
  const texture = scene.textures.createCanvas(key, width, height);

  if (texture === null) {
    throw new Error(`Could not create pixel-art texture "${key}".`);
  }

  const context = texture.getContext();
  context.imageSmoothingEnabled = false;
  paint(context);
  texture.refresh();
}

function fillPixelRows(
  context: CanvasRenderingContext2D,
  rows: readonly (readonly number[])[],
  colors: readonly string[],
  pixelSize: number,
): void {
  rows.forEach((row, y) => {
    row.forEach((colorIndex, x) => {
      if (colorIndex >= 0) {
        context.fillStyle = colors[colorIndex] ?? colors[0] ?? "#000000";
        context.fillRect(x * pixelSize, y * pixelSize, pixelSize, pixelSize);
      }
    });
  });
}

function drawOakCanopy(
  context: CanvasRenderingContext2D,
  palette: readonly string[],
): void {
  const rows = [
    [2, 2, 2, 2],
    [1, 1, 1, 1, 1, 1],
    [1, 1, 1, 1, 1, 1, 1],
    [0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0],
    [1, 0, 1, 1, 1, 1, 0, 1],
    [1, 1, 1, 1, 1, 1, 1],
    [2, 2, 2, 2, 2],
  ] as const;

  rows.forEach((row, y) => {
    const inset = Math.floor((9 - row.length) / 2);
    row.forEach((shade, x) => {
      context.fillStyle = palette[shade] ?? palette[0] ?? "#000000";
      context.fillRect(1 + (inset + x) * 7, 8 + y * 7, 10, 9);
    });
  });

  const highlights = [
    [19, 22],
    [26, 17],
    [40, 20],
    [47, 31],
    [17, 40],
    [32, 38],
    [42, 48],
  ] as const;

  highlights.forEach(([x, y], index) => {
    context.fillStyle = palette[index % 2 === 0 ? 3 : 2] ?? "#000000";
    context.fillRect(x, y, 4, 3);
    context.fillRect(x + 2, y - 2, 3, 2);
  });

  context.fillStyle = palette[0] ?? "#000000";
  context.fillRect(12, 59, 39, 5);
  context.fillRect(18, 64, 28, 4);
}

function drawPineCanopy(context: CanvasRenderingContext2D): void {
  const rows = [
    [2, 2],
    [1, 1, 1, 1],
    [1, 1, 1, 1, 1, 1],
    [0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [1, 1, 1, 1, 1, 1, 1, 1],
    [1, 1, 1, 1, 1, 1],
    [2, 2, 2, 2],
  ] as const;
  const colors = ["#31563c", "#426e47", "#294936", "#63824b"];

  rows.forEach((row, y) => {
    const inset = Math.floor((10 - row.length) / 2);
    row.forEach((shade, x) => {
      context.fillStyle = colors[shade] ?? colors[0] ?? "#000000";
      context.fillRect(1 + (inset + x) * 6, 8 + y * 7, 8, 9);
    });
  });

  context.fillStyle = "#70945a";
  context.fillRect(22, 23, 4, 3);
  context.fillRect(34, 39, 3, 3);
}

function drawTreeBase(context: CanvasRenderingContext2D): void {
  context.fillStyle = "rgba(34, 51, 36, 0.24)";
  context.fillRect(10, 69, 45, 5);
  context.fillRect(16, 74, 34, 4);
  context.fillRect(23, 78, 20, 2);

  context.fillStyle = "#44392e";
  context.fillRect(25, 50, 14, 25);
  context.fillStyle = "#76513a";
  context.fillRect(28, 48, 8, 27);
  context.fillStyle = "#9a6b45";
  context.fillRect(29, 51, 3, 16);
  context.fillStyle = "#5b4935";
  context.fillRect(23, 69, 18, 6);
}

function drawTreeCanopy(
  context: CanvasRenderingContext2D,
  kind: "oak" | "blossom" | "pine",
): void {
  if (kind === "pine") {
    drawPineCanopy(context);
    return;
  }

  const palette =
    kind === "blossom"
      ? ["#665061", "#8b6577", "#b17f8b", "#e1aa98"]
      : ["#365c3b", "#4b7846", "#67904e", "#8ba95e"];
  drawOakCanopy(context, palette);

  if (kind === "blossom") {
    context.fillStyle = "#edc0a3";
    context.fillRect(18, 30, 5, 4);
    context.fillRect(42, 25, 4, 4);
    context.fillRect(31, 45, 5, 3);
    context.fillStyle = "#f0d2a4";
    context.fillRect(23, 31, 2, 2);
    context.fillRect(43, 26, 2, 2);
  }
}

// Deterministic 2D hash in [0,1) used for stable per-pixel leaf texture.
function hash2(x: number, y: number): number {
  let h = (x | 0) * 374761393 + (y | 0) * 668265263;
  h = (h ^ (h >>> 13)) * 1274126177;
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967296;
}

// Hero oak canopy: a broad, irregular crown built from overlapping leaf clumps
// with 6 harmonious shades, top-left lighting, deep interior shadow and leaf
// detail. Rendered once into a shared 112x104 texture (see createMossvaleTextures).
function drawOakCanopyLarge(context: CanvasRenderingContext2D): void {
  const width = 112;
  const height = 104;
  // 0 deep shadow .. 5 highlight; keeps Mossvale oak identity, top-left lit.
  const palette = [
    "#2c4f34",
    "#365c3b",
    "#4b7846",
    "#67904e",
    "#8ba95e",
    "#a7c26a",
  ] as const;

  // Overlapping clumps (cx, cy, r) form a wide, asymmetric mass. The bottom is
  // kept clear of foliage so the trunk stays grounded and visible.
  const clumps: readonly (readonly [number, number, number])[] = [
    [56, 26, 28],
    [34, 40, 24],
    [80, 38, 24],
    [24, 56, 20],
    [90, 54, 20],
    [44, 64, 22],
    [70, 66, 22],
    [56, 50, 32],
    [20, 36, 14],
    [96, 34, 14],
    [56, 12, 16],
  ];

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let inside = false;
      for (const [cx, cy, r] of clumps) {
        const dx = x - cx;
        const dy = y - cy;
        // Leafy fringe: perturb the radius per pixel so the edge is not smooth.
        const edge = (hash2(x, y) - 0.5) * 2.4;
        if (dx * dx + dy * dy <= (r + edge) * (r + edge)) {
          inside = true;
          break;
        }
      }
      if (!inside) {
        continue;
      }

      // Top-left lighting: lighter toward the upper-left, darker lower-right.
      let lum = 0.52 + (56 - x) * 0.006 + (30 - y) * 0.01;
      // Deep interior shadow pocket in the lower-center of the crown.
      if (y > 60 && Math.abs(x - 56) < 28) {
        lum -= 0.24;
      }
      // Fine leaf-cluster texture.
      lum += (hash2(x + 7, y + 13) - 0.5) * 0.12;

      let index = Math.floor(lum * palette.length);
      if (index < 0) index = 0;
      if (index > palette.length - 1) index = palette.length - 1;
      context.fillStyle = palette[index] ?? palette[0] ?? "#000000";
      context.fillRect(x, y, 1, 1);
    }
  }

  // Recognizable leaf clusters: small lit "V" marks in the upper-left.
  const leafLit: readonly (readonly [number, number])[] = [
    [30, 30],
    [42, 22],
    [50, 34],
    [38, 46],
    [26, 48],
    [58, 20],
    [46, 54],
  ];
  context.fillStyle = palette[5] ?? "#a7c26a";
  for (const [x, y] of leafLit) {
    context.fillRect(x, y, 1, 2);
    context.fillRect(x - 1, y + 1, 1, 1);
    context.fillRect(x + 1, y + 1, 1, 1);
  }
  // A few mid-tone leaf clusters for body.
  context.fillStyle = palette[4] ?? "#8ba95e";
  for (const [x, y] of [
    [64, 40],
    [72, 50],
    [34, 60],
    [78, 30],
  ] as const) {
    context.fillRect(x, y, 2, 1);
    context.fillRect(x + 1, y - 1, 1, 1);
  }
  // Dark leaf gaps deep in the lower canopy.
  context.fillStyle = palette[0] ?? "#2c4f34";
  for (const [x, y] of [
    [50, 72],
    [62, 70],
    [44, 68],
    [68, 74],
  ] as const) {
    context.fillRect(x, y, 2, 2);
  }

  // Branches reaching down into the transparent margin, connecting to the trunk.
  context.fillStyle = "#5b4935";
  context.fillRect(54, 86, 3, 16);
  context.fillRect(40, 84, 2, 14);
  context.fillRect(41, 83, 6, 2);
  context.fillRect(70, 82, 2, 16);
  context.fillRect(64, 82, 7, 2);
  context.fillStyle = "#76513a";
  context.fillRect(55, 88, 1, 12);
  context.fillRect(71, 84, 1, 12);
}

// Hero oak base: a wide, mature trunk with bark shading, visible branches and a
// natural root flare, grounded by a soft shadow. Shared 96x120 texture.
function drawOakTreeBase(context: CanvasRenderingContext2D): void {
  // Ground shadow.
  context.fillStyle = "rgba(34, 51, 36, 0.24)";
  context.fillRect(18, 104, 60, 6);
  context.fillRect(26, 110, 44, 4);
  context.fillRect(34, 114, 28, 3);

  // Root flare.
  context.fillStyle = "#44392e";
  context.fillRect(30, 98, 36, 14);
  context.fillRect(26, 108, 44, 6);
  context.fillStyle = "#5b4935";
  context.fillRect(28, 110, 10, 4);
  context.fillRect(58, 110, 10, 4);

  // Trunk with bark shading (light from the top-left).
  context.fillStyle = "#76513a";
  context.fillRect(37, 58, 22, 46);
  context.fillStyle = "#9a6b45";
  context.fillRect(40, 60, 5, 42);
  context.fillStyle = "#5b4935";
  context.fillRect(54, 60, 5, 44);
  // Bark notches.
  context.fillStyle = "#684238";
  context.fillRect(45, 72, 3, 2);
  context.fillRect(48, 86, 4, 2);
  context.fillRect(44, 94, 3, 2);

  // Branches rising from the trunk into the canopy.
  context.fillStyle = "#5b4935";
  context.fillRect(44, 44, 3, 18);
  context.fillRect(30, 40, 16, 3);
  context.fillRect(50, 40, 3, 16);
  context.fillRect(52, 38, 16, 3);
  context.fillStyle = "#76513a";
  context.fillRect(45, 46, 1, 12);
  context.fillRect(53, 42, 1, 10);
}

function drawCottage(context: CanvasRenderingContext2D): void {
  context.fillStyle = "rgba(39, 48, 36, 0.32)";
  context.fillRect(12, 124, 152, 9);

  context.fillStyle = "#42352f";
  context.fillRect(126, 1, 21, 47);
  context.fillStyle = "#876047";
  context.fillRect(130, 4, 13, 39);
  context.fillStyle = "#d0a06a";
  context.fillRect(131, 7, 4, 30);
  context.fillStyle = "#493831";
  context.fillRect(123, 0, 27, 6);
  context.fillStyle = "#72513d";
  context.fillRect(126, 1, 21, 2);

  context.fillStyle = "#44352f";
  context.fillRect(14, 44, 148, 14);
  context.fillRect(25, 34, 126, 10);
  context.fillRect(36, 25, 104, 9);
  context.fillRect(49, 16, 78, 9);
  context.fillRect(63, 9, 51, 7);
  context.fillRect(76, 3, 26, 6);

  context.fillStyle = "#8c4f40";
  context.fillRect(18, 43, 140, 9);
  context.fillRect(28, 34, 120, 9);
  context.fillRect(39, 25, 98, 9);
  context.fillRect(52, 16, 72, 9);
  context.fillRect(66, 9, 45, 7);
  context.fillRect(79, 4, 20, 5);
  context.fillStyle = "#b7674d";
  context.fillRect(28, 37, 120, 3);
  context.fillRect(39, 28, 98, 3);
  context.fillRect(52, 19, 72, 3);
  context.fillRect(66, 11, 45, 3);
  context.fillRect(79, 5, 20, 2);
  context.fillStyle = "#d18a61";
  context.fillRect(36, 34, 13, 2);
  context.fillRect(83, 25, 17, 2);
  context.fillRect(104, 16, 12, 2);
  context.fillRect(68, 9, 10, 2);
  context.fillStyle = "#684238";
  context.fillRect(17, 49, 142, 5);

  context.fillStyle = "#342c27";
  context.fillRect(34, 52, 108, 67);
  context.fillStyle = "#ddc695";
  context.fillRect(38, 55, 100, 58);
  context.fillStyle = "#f0dcae";
  context.fillRect(42, 58, 92, 51);
  context.fillStyle = "#8b6443";
  context.fillRect(39, 57, 5, 56);
  context.fillRect(131, 57, 5, 56);
  context.fillRect(84, 55, 5, 26);
  context.fillRect(42, 106, 92, 6);
  context.fillStyle = "#c59b63";
  context.fillRect(45, 108, 85, 2);

  context.fillStyle = "#d5bc8d";
  context.fillRect(57, 43, 3, 9);
  context.fillRect(114, 43, 3, 9);

  context.fillStyle = "#533b32";
  context.fillRect(47, 67, 26, 27);
  context.fillStyle = "#8b7254";
  context.fillRect(51, 71, 18, 19);
  context.fillStyle = "#85a79b";
  context.fillRect(53, 73, 14, 15);
  context.fillStyle = "#d5d5b3";
  context.fillRect(54, 74, 5, 11);
  context.fillRect(61, 74, 5, 11);
  context.fillStyle = "#5e4936";
  context.fillRect(59, 71, 3, 18);
  context.fillRect(52, 78, 16, 3);
  context.fillStyle = "#6d563b";
  context.fillRect(48, 91, 24, 4);
  context.fillStyle = "#74915c";
  context.fillRect(51, 88, 3, 3);
  context.fillRect(64, 87, 4, 4);

  context.fillStyle = "#533b32";
  context.fillRect(105, 67, 25, 27);
  context.fillStyle = "#8b7254";
  context.fillRect(109, 71, 17, 19);
  context.fillStyle = "#85a79b";
  context.fillRect(111, 73, 13, 15);
  context.fillStyle = "#d5d5b3";
  context.fillRect(112, 74, 4, 11);
  context.fillRect(119, 74, 4, 11);
  context.fillStyle = "#5e4936";
  context.fillRect(117, 71, 3, 18);
  context.fillRect(110, 78, 15, 3);
  context.fillStyle = "#6d563b";
  context.fillRect(106, 91, 23, 4);
  context.fillStyle = "#74915c";
  context.fillRect(109, 88, 4, 4);
  context.fillRect(122, 87, 3, 4);

  context.fillStyle = "#4c352d";
  context.fillRect(78, 80, 31, 43);
  context.fillStyle = "#8d5b3f";
  context.fillRect(82, 84, 23, 39);
  context.fillStyle = "#bd8050";
  context.fillRect(85, 88, 17, 32);
  context.fillStyle = "#633f30";
  context.fillRect(86, 90, 2, 29);
  context.fillStyle = "#44332c";
  context.fillRect(97, 98, 3, 3);
  context.fillStyle = "#d8b576";
  context.fillRect(98, 98, 1, 1);
  context.fillStyle = "#9c6e43";
  context.fillRect(76, 121, 37, 5);
  context.fillStyle = "#c3945b";
  context.fillRect(81, 126, 27, 3);

  context.fillStyle = "#69503b";
  context.fillRect(23, 113, 130, 14);
  context.fillStyle = "#9d7951";
  context.fillRect(27, 116, 122, 7);
  context.fillStyle = "#c09a67";
  context.fillRect(30, 117, 19, 5);
  context.fillRect(54, 117, 21, 5);
  context.fillRect(82, 117, 20, 5);
  context.fillRect(109, 117, 19, 5);
  context.fillStyle = "#6b7851";
  context.fillRect(37, 111, 6, 2);
  context.fillRect(126, 110, 8, 3);

  context.fillStyle = "#d6c08e";
  context.fillRect(35, 56, 103, 2);
}

function drawCottageRoof(context: CanvasRenderingContext2D): void {
  context.save();
  context.beginPath();
  context.rect(0, 0, 176, 54);
  context.clip();
  drawCottage(context);
  context.restore();
}

function drawCottageBody(context: CanvasRenderingContext2D): void {
  context.save();
  context.beginPath();
  context.rect(0, 54, 176, 82);
  context.clip();
  drawCottage(context);
  context.restore();
}

function drawBridge(context: CanvasRenderingContext2D): void {
  context.fillStyle = "rgba(28, 46, 41, 0.45)";
  context.fillRect(7, 31, 226, 48);
  context.fillStyle = "#503e32";
  context.fillRect(4, 23, 232, 51);
  context.fillStyle = "#966b43";
  context.fillRect(8, 25, 224, 45);

  for (let x = 12; x < 229; x += 16) {
    context.fillStyle = x % 32 === 12 ? "#bd9060" : "#b18355";
    context.fillRect(x, 28, 13, 39);
    context.fillStyle = "#d0a16a";
    context.fillRect(x + 2, 31, 2, 32);
    context.fillStyle = "#77513a";
    context.fillRect(x + 11, 29, 2, 36);
  }

  context.fillStyle = "#533d30";
  context.fillRect(3, 21, 234, 7);
  context.fillRect(3, 67, 234, 7);
  context.fillStyle = "#d0a16a";
  context.fillRect(10, 22, 220, 3);
  context.fillRect(10, 68, 220, 3);
  context.fillStyle = "#574334";
  context.fillRect(16, 15, 8, 12);
  context.fillRect(216, 15, 8, 12);
  context.fillRect(16, 68, 8, 12);
  context.fillRect(216, 68, 8, 12);
  // Pegs and raised end caps give the original span readable construction detail.
  for (let x = 28; x < 216; x += 32) {
    context.fillStyle = "#5a4635";
    context.fillRect(x, 22, 3, 3);
    context.fillRect(x, 67, 3, 3);
    context.fillStyle = "#dfb77b";
    context.fillRect(x + 1, 22, 1, 1);
    context.fillRect(x + 1, 67, 1, 1);
  }
  context.fillStyle = "#7e916c";
  context.fillRect(0, 26, 4, 44);
  context.fillRect(236, 26, 4, 44);
}

function drawBush(context: CanvasRenderingContext2D): void {
  context.fillStyle = "rgba(39, 53, 37, 0.26)";
  context.fillRect(3, 17, 27, 5);
  context.fillStyle = "#34593b";
  context.fillRect(3, 9, 8, 10);
  context.fillRect(9, 5, 13, 14);
  context.fillRect(19, 8, 10, 11);
  context.fillStyle = "#4d7847";
  context.fillRect(6, 8, 8, 9);
  context.fillRect(12, 4, 11, 12);
  context.fillRect(21, 8, 7, 8);
  context.fillStyle = "#79a25a";
  context.fillRect(10, 7, 4, 3);
  context.fillRect(17, 5, 4, 3);
  context.fillRect(23, 9, 3, 3);
  context.fillStyle = "#d39875";
  context.fillRect(13, 14, 2, 2);
  context.fillRect(23, 13, 2, 2);
}

function drawGarden(context: CanvasRenderingContext2D): void {
  context.fillStyle = "rgba(40, 51, 35, 0.28)";
  context.fillRect(4, 56, 136, 7);
  context.fillStyle = "#79583b";
  context.fillRect(15, 11, 114, 43);
  context.fillStyle = "#986d45";
  context.fillRect(18, 14, 108, 37);
  context.fillStyle = "#aa7d4d";
  context.fillRect(21, 17, 102, 31);

  for (let row = 0; row < 3; row += 1) {
    const y = 21 + row * 9;
    context.fillStyle = "#775338";
    context.fillRect(25, y + 4, 93, 2);

    for (let column = 0; column < 8; column += 1) {
      const x = 29 + column * 11;
      context.fillStyle = column % 3 === row % 3 ? "#567d46" : "#63884a";
      context.fillRect(x, y, 5, 5);
      context.fillRect(x + 2, y - 2, 4, 4);
      context.fillStyle = "#93a65b";
      context.fillRect(x + 2, y, 2, 2);
    }
  }

  context.fillStyle = "#563f31";
  context.fillRect(4, 7, 136, 5);
  context.fillRect(4, 52, 50, 5);
  context.fillRect(91, 52, 49, 5);
  context.fillRect(4, 8, 5, 48);
  context.fillRect(135, 8, 5, 48);
  context.fillStyle = "#bd8d58";
  context.fillRect(7, 8, 130, 2);
  context.fillRect(7, 53, 47, 2);
  context.fillRect(93, 53, 44, 2);

  [15, 49, 83, 117].forEach((x) => {
    context.fillStyle = "#654833";
    context.fillRect(x, 2, 4, 8);
    context.fillStyle = "#a87b4b";
    context.fillRect(x - 3, 1, 10, 4);
  });
}

function drawFern(context: CanvasRenderingContext2D): void {
  context.fillStyle = "rgba(40, 51, 35, 0.22)";
  context.fillRect(2, 18, 29, 4);
  context.fillStyle = "#315b3c";
  context.fillRect(14, 13, 3, 7);
  context.fillRect(8, 9, 8, 3);
  context.fillRect(4, 5, 8, 3);
  context.fillRect(18, 9, 8, 3);
  context.fillRect(21, 5, 8, 3);
  context.fillStyle = "#6b9853";
  context.fillRect(7, 6, 5, 2);
  context.fillRect(10, 10, 5, 2);
  context.fillRect(20, 10, 5, 2);
  context.fillRect(22, 6, 5, 2);
  context.fillStyle = "#96ad63";
  context.fillRect(14, 7, 2, 5);
  context.fillRect(16, 11, 2, 4);
}

function drawFlowers(context: CanvasRenderingContext2D): void {
  context.fillStyle = "rgba(40, 51, 35, 0.2)";
  context.fillRect(2, 18, 28, 4);
  context.fillStyle = "#386742";
  context.fillRect(7, 12, 2, 7);
  context.fillRect(14, 9, 2, 10);
  context.fillRect(23, 12, 2, 7);
  context.fillStyle = "#79a25a";
  context.fillRect(4, 13, 4, 2);
  context.fillRect(16, 12, 4, 2);
  context.fillRect(21, 15, 4, 2);
  context.fillStyle = "#e3c779";
  context.fillRect(4, 9, 5, 4);
  context.fillRect(12, 5, 6, 5);
  context.fillRect(21, 9, 6, 4);
  context.fillStyle = "#f3dfa9";
  context.fillRect(6, 10, 2, 2);
  context.fillRect(14, 6, 2, 2);
  context.fillRect(23, 10, 2, 2);
}

function drawSign(context: CanvasRenderingContext2D): void {
  context.fillStyle = "rgba(40, 51, 35, 0.27)";
  context.fillRect(7, 28, 24, 4);
  context.fillStyle = "#543d30";
  context.fillRect(17, 12, 5, 20);
  context.fillStyle = "#83553a";
  context.fillRect(4, 3, 30, 15);
  context.fillStyle = "#c29a62";
  context.fillRect(6, 5, 26, 10);
  context.fillStyle = "#694632";
  context.fillRect(8, 7, 22, 2);
  context.fillRect(8, 11, 15, 2);
  context.fillStyle = "#e2c48a";
  context.fillRect(9, 7, 5, 2);
}

function drawRock(context: CanvasRenderingContext2D): void {
  context.fillStyle = "rgba(40, 51, 35, 0.25)";
  context.fillRect(2, 12, 30, 5);
  context.fillStyle = "#5b6254";
  context.fillRect(5, 7, 8, 8);
  context.fillRect(11, 3, 13, 12);
  context.fillRect(21, 7, 9, 8);
  context.fillStyle = "#858a72";
  context.fillRect(12, 5, 9, 6);
  context.fillRect(7, 8, 5, 3);
  context.fillStyle = "#a0a083";
  context.fillRect(14, 5, 5, 2);
  context.fillStyle = "#464f48";
  context.fillRect(8, 13, 18, 2);
}

function drawLantern(context: CanvasRenderingContext2D): void {
  context.fillStyle = "rgba(35, 44, 34, 0.22)";
  context.fillRect(4, 36, 16, 3);
  context.fillStyle = "#493a30";
  context.fillRect(10, 17, 4, 20);
  context.fillStyle = "#886041";
  context.fillRect(11, 18, 2, 17);
  context.fillStyle = "#604434";
  context.fillRect(6, 14, 12, 3);
  context.fillRect(7, 5, 10, 2);
  context.fillRect(5, 8, 14, 2);
  context.fillRect(6, 17, 12, 2);
  context.fillRect(7, 7, 2, 11);
  context.fillRect(15, 7, 2, 11);
  context.fillStyle = "#d49a58";
  context.fillRect(8, 8, 8, 8);
  context.fillStyle = "#f4d184";
  context.fillRect(9, 9, 6, 6);
  context.fillStyle = "#fff0bc";
  context.fillRect(10, 10, 3, 4);
  context.fillStyle = "#76513a";
  context.fillRect(9, 3, 6, 2);
  context.fillRect(11, 1, 2, 2);
  context.fillRect(8, 35, 8, 3);
  context.fillStyle = "#b17b48";
  context.fillRect(9, 36, 6, 1);
}

function drawPetal(context: CanvasRenderingContext2D): void {
  context.fillStyle = "#bd7e81";
  context.fillRect(1, 1, 4, 3);
  context.fillStyle = "#e7b5a0";
  context.fillRect(2, 1, 3, 2);
  context.fillStyle = "#f3d0ad";
  context.fillRect(3, 1, 1, 1);
}

function drawReeds(context: CanvasRenderingContext2D): void {
  context.fillStyle = "rgba(35, 48, 37, 0.2)";
  context.fillRect(4, 26, 31, 4);
  context.fillStyle = "#315d3d";
  context.fillRect(8, 15, 2, 13);
  context.fillRect(17, 9, 2, 19);
  context.fillRect(27, 14, 2, 14);
  context.fillRect(33, 18, 2, 10);
  context.fillStyle = "#6f9252";
  context.fillRect(3, 17, 6, 2);
  context.fillRect(9, 12, 7, 2);
  context.fillRect(11, 12, 2, 9);
  context.fillRect(18, 15, 8, 2);
  context.fillRect(22, 15, 2, 10);
  context.fillRect(26, 18, 7, 2);
  context.fillRect(6, 20, 2, 7);
  context.fillStyle = "#9a6844";
  context.fillRect(7, 8, 4, 7);
  context.fillRect(16, 3, 4, 7);
  context.fillRect(26, 7, 4, 7);
  context.fillStyle = "#c18a57";
  context.fillRect(8, 9, 2, 4);
  context.fillRect(17, 4, 2, 4);
  context.fillRect(27, 8, 2, 4);
  context.fillStyle = "#93a35c";
  context.fillRect(4, 17, 3, 1);
  context.fillRect(19, 15, 3, 1);
  context.fillRect(28, 18, 3, 1);
}

export const ECHO_WARDEN_PULSE_TEXTURE_KEY = "echo-warden-pulse-ring";
// Base (design) outer radius of the ring in the texture; the sprite is scaled by
// currentRadius / ECHO_WARDEN_PULSE_BASE_RADIUS to follow the real hit radius.
export const ECHO_WARDEN_PULSE_BASE_RADIUS = 64;

// Original Mossvale expanding energy ring for the Echo Warden outward pulse.
// Technique (not appearance) inspired by pixelfx ice/frost-nova: an eased
// expanding band with a tapering, dithered edge and sparse crystalline detail.
// Palette is Echoing-Depths teal with a cream outline to match Mossvale sprites;
// glow is a faint baked halo, not an additive light buffer.
function drawEchoWardenPulseRing(context: CanvasRenderingContext2D): void {
  const size = 160;
  const cx = size / 2;
  const cy = size / 2;
  const R = ECHO_WARDEN_PULSE_BASE_RADIUS;
  const cream = "#e8e5d3";
  const deep = "#2b6f78";
  const mid = "#46a89f";
  const light = "#8ce9d9";
  const bright = "#d2fff6";

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      const d = Math.hypot(dx, dy);

      // Faint baked halo just outside the silhouette (restrained, no additive).
      if (d > R + 1 && d <= R + 4) {
        context.fillStyle = "rgba(140, 233, 217, 0.10)";
        context.fillRect(x, y, 1, 1);
        continue;
      }
      if (d > R || d < R - 7) {
        // Inner crystalline ticks pointing inward at a few angles.
        if (d >= R - 11 && d < R - 7) {
          const angle = Math.atan2(dy, dx);
          const spoke = Math.abs(Math.sin(angle * 6)) < 0.18;
          if (spoke) {
            context.fillStyle = bright;
            context.fillRect(x, y, 1, 1);
          }
        }
        continue;
      }

      // Ring body: cream outer edge, bright rim, then cooling teal inward.
      let color = mid;
      if (d > R - 1.4) color = cream;
      else if (d > R - 2.6) color = bright;
      else if (d > R - 4) color = light;
      else if (d > R - 5.5) color = mid;
      else color = deep;
      context.fillStyle = color;
      context.fillRect(x, y, 1, 1);
    }
  }
}

/** Create the shared Echo Warden pulse ring texture once per scene, if needed. */
export function ensureEchoWardenPulseTexture(scene: Phaser.Scene): void {
  if (scene.textures.exists(ECHO_WARDEN_PULSE_TEXTURE_KEY)) {
    return;
  }
  createPixelTexture(scene, ECHO_WARDEN_PULSE_TEXTURE_KEY, 160, 160, (context) => {
    drawEchoWardenPulseRing(context);
  });
}

export function createMossvaleTextures(scene: Phaser.Scene): void {
  // Hero oak uses larger, redrawn textures; pine and blossom keep their existing
  // look and dimensions for now.
  createPixelTexture(scene, "mossvale-tree-oak-base", 96, 120, (context) => {
    drawOakTreeBase(context);
  });
  createPixelTexture(scene, "mossvale-tree-oak-canopy", 112, 104, (context) => {
    drawOakCanopyLarge(context);
  });
  (["pine", "blossom"] as const).forEach((kind) => {
    createPixelTexture(scene, `mossvale-tree-${kind}-base`, 64, 80, (context) => {
      drawTreeBase(context);
    });
    createPixelTexture(scene, `mossvale-tree-${kind}-canopy`, 64, 72, (context) => {
      drawTreeCanopy(context, kind);
    });
  });
  createPixelTexture(scene, "mossvale-cottage-roof", 176, 136, drawCottageRoof);
  createPixelTexture(scene, "mossvale-cottage-body", 176, 136, drawCottageBody);
  createPixelTexture(scene, "mossvale-bridge", 240, 96, drawBridge);
  createPixelTexture(scene, "mossvale-bush", 32, 24, drawBush);
  createPixelTexture(scene, "mossvale-garden", 144, 64, drawGarden);
  createPixelTexture(scene, "mossvale-fern", 32, 24, drawFern);
  createPixelTexture(scene, "mossvale-flowers", 32, 24, drawFlowers);
  createPixelTexture(scene, "mossvale-sign", 40, 36, drawSign);
  createPixelTexture(scene, "mossvale-rock", 32, 20, drawRock);
  createPixelTexture(scene, "mossvale-lantern", 24, 40, drawLantern);
  createPixelTexture(scene, "mossvale-petal", 6, 4, drawPetal);
  createPixelTexture(scene, "mossvale-reeds", 40, 32, drawReeds);
  createPixelTexture(scene, "mossvale-lantern-light", 6, 8, (context) => {
    context.fillStyle = "#d49a58";
    context.fillRect(2, 1, 2, 6);
    context.fillStyle = "#f4d184";
    context.fillRect(1, 2, 4, 4);
    context.fillStyle = "#fff0bc";
    context.fillRect(2, 3, 2, 2);
  });
  createPixelTexture(scene, "mossvale-firefly", 4, 4, (context) => {
    context.fillStyle = "#d4c985";
    context.fillRect(1, 1, 2, 2);
    context.fillStyle = "#f2e8ad";
    context.fillRect(1, 1, 1, 1);
  });

  // Compact combat art in QLab's warm stone and River Quartz palette.
  createPixelTexture(scene, "gromthar-target-mark", 48, 48, (context) => {
    context.fillStyle = "rgba(32, 35, 33, 0.42)";
    context.fillRect(5, 39, 38, 4);
    context.fillStyle = "#5a332b";
    for (const [x, y] of [[5, 5], [35, 5], [5, 35], [35, 35]] as const) {
      context.fillRect(x, y, 8, 3);
      context.fillRect(x, y, 3, 8);
    }
    context.fillStyle = "#cf6949";
    for (const [x, y] of [[8, 8], [34, 8], [8, 34], [34, 34]] as const) {
      context.fillRect(x, y, 6, 2);
      context.fillRect(x, y, 2, 6);
    }
    context.fillStyle = "#f1b75e";
    context.fillRect(22, 12, 4, 6);
    context.fillRect(18, 20, 12, 3);
    context.fillRect(22, 27, 4, 8);
    context.fillRect(16, 20, 3, 6);
    context.fillRect(29, 20, 3, 6);
    context.fillStyle = "#fff0bc";
    context.fillRect(23, 21, 2, 2);
    context.fillStyle = "#b94f3d";
    context.fillRect(19, 26, 3, 3);
    context.fillRect(26, 17, 3, 3);
  });

  createPixelTexture(scene, "gromthar-slam-warning", 192, 192, (context) => {
    context.fillStyle = "rgba(193, 88, 57, 0.055)";
    context.fillRect(36, 36, 120, 120);
    for (let y = 8; y < 184; y += 4) {
      for (let x = 8; x < 184; x += 4) {
        const dx = x - 96;
        const dy = y - 96;
        const distance = Math.hypot(dx, dy);
        if (distance < 82 || distance > 92) continue;
        const sector = Math.floor((Math.atan2(dy, dx) + Math.PI) * 12);
        if (sector % 5 === 0) continue;
        context.fillStyle = distance > 88 ? "#f1b75e" : "#d66b52";
        context.fillRect(x, y, 4, 4);
      }
    }
    context.fillStyle = "#f1b75e";
    for (const [x, y] of [[92, 12], [92, 172], [12, 92], [172, 92]] as const) {
      context.fillRect(x, y, 8, 8);
    }
  });

  createPixelTexture(scene, "gromthar-energy-bolt", 16, 16, (context) => {
    context.fillStyle = "#66409a";
    context.fillRect(6, 1, 4, 3);
    context.fillRect(3, 5, 10, 4);
    context.fillRect(5, 10, 6, 4);
    context.fillRect(7, 14, 2, 1);
    context.fillStyle = "#aa7be0";
    context.fillRect(6, 3, 4, 2);
    context.fillRect(4, 6, 8, 3);
    context.fillRect(6, 10, 4, 3);
    context.fillStyle = "#e6d8ff";
    context.fillRect(7, 5, 2, 5);
    context.fillRect(6, 7, 4, 2);
  });

  createPixelTexture(scene, "gromthar-impact-burst", 32, 32, (context) => {
    context.fillStyle = "#8f3f35";
    context.fillRect(13, 1, 6, 6);
    context.fillRect(24, 8, 6, 5);
    context.fillRect(24, 20, 6, 5);
    context.fillRect(13, 25, 6, 6);
    context.fillRect(2, 20, 6, 5);
    context.fillRect(2, 8, 6, 5);
    context.fillStyle = "#e6784b";
    context.fillRect(11, 6, 10, 20);
    context.fillRect(6, 11, 20, 10);
    context.fillRect(8, 8, 16, 16);
    context.fillStyle = "#f1b75e";
    context.fillRect(12, 10, 8, 12);
    context.fillRect(10, 12, 12, 8);
    context.fillStyle = "#fff0bc";
    context.fillRect(14, 13, 4, 6);
    context.fillRect(12, 15, 8, 2);
  });

  createPixelTexture(scene, "mossvale-tree-ancient-base", 48, 36, (context) => {
    context.fillStyle = "rgba(33, 55, 38, 0.24)";
    context.fillRect(11, 27, 26, 7);
    context.fillStyle = "#3a312b";
    context.fillRect(18, 12, 12, 18);
    context.fillRect(15, 25, 18, 6);
    context.fillStyle = "#5c4a3e";
    context.fillRect(19, 13, 10, 16);
    context.fillRect(17, 26, 14, 4);
    context.fillStyle = "#7a6352";
    context.fillRect(20, 14, 4, 14);
    context.fillStyle = "#5a7c4b";
    context.fillRect(18, 22, 4, 5);
    context.fillRect(26, 18, 3, 4);
  });

  createPixelTexture(scene, "mossvale-tree-ancient-canopy", 72, 68, (context) => {
    context.fillStyle = "#263f32";
    context.fillRect(12, 16, 48, 36);
    context.fillRect(8, 24, 56, 22);
    context.fillRect(20, 8, 32, 12);
    context.fillStyle = "#3a5c44";
    context.fillRect(14, 18, 44, 30);
    context.fillRect(10, 26, 52, 18);
    context.fillRect(22, 10, 28, 12);
    context.fillStyle = "#567d53";
    context.fillRect(16, 16, 36, 20);
    context.fillRect(24, 11, 22, 10);
    context.fillStyle = "#789e64";
    context.fillRect(20, 14, 18, 10);
    context.fillRect(36, 20, 12, 7);
    context.fillStyle = "#88b375";
    context.fillRect(22, 15, 8, 4);
  });

  createPixelTexture(scene, "mossvale-workshop-pad", 236, 96, (context) => {
    context.fillStyle = "rgba(28, 42, 34, 0.25)";
    context.fillRect(2, 4, 232, 90);
    context.fillStyle = "#3c3127";
    context.fillRect(4, 4, 228, 86);
    context.fillStyle = "#6c533c";
    context.fillRect(6, 6, 224, 82);
    context.fillStyle = "#87694b";
    for (let y = 10; y < 86; y += 10) {
      context.fillRect(8, y, 220, 8);
      context.fillStyle = "#5d4633";
      context.fillRect(8, y + 8, 220, 2);
      context.fillStyle = "#987956";
      context.fillRect(14 + ((y * 7) % 90), y + 2, 18, 2);
      context.fillStyle = "#87694b";
    }
    // Worn work zones around the bench and anvil, kept in the same plank palette.
    context.fillStyle = "rgba(55, 41, 30, 0.26)";
    context.fillRect(48, 18, 54, 46);
    context.fillRect(122, 20, 48, 42);
    context.fillStyle = "rgba(205, 166, 111, 0.22)";
    context.fillRect(54, 22, 40, 2);
    context.fillRect(128, 24, 35, 2);
    // Corner stone posts
    context.fillStyle = "#4b554e";
    context.fillRect(4, 4, 10, 10);
    context.fillRect(222, 4, 10, 10);
    context.fillRect(4, 80, 10, 10);
    context.fillRect(222, 80, 10, 10);
    context.fillStyle = "#859184";
    context.fillRect(6, 5, 6, 5);
    context.fillRect(224, 5, 6, 5);
    context.fillRect(6, 81, 6, 5);
    context.fillRect(224, 81, 6, 5);
  });

  createPixelTexture(scene, "mossvale-workshop-crate", 28, 26, (ctx) => {
    ctx.fillStyle = "rgba(24,34,28,.3)"; ctx.fillRect(2,21,24,4);
    ctx.fillStyle = "#493528"; ctx.fillRect(3,5,22,18);
    ctx.fillStyle = "#9a6c42"; ctx.fillRect(5,7,18,14);
    ctx.fillStyle = "#bf9058"; ctx.fillRect(6,8,16,2);
    ctx.fillStyle = "#62452f"; ctx.fillRect(10,8,2,13); ctx.fillRect(17,8,2,13);
    ctx.fillStyle = "#d0aa70"; ctx.fillRect(5,19,18,2);
  });
  createPixelTexture(scene, "mossvale-workshop-barrel", 22, 28, (ctx) => {
    ctx.fillStyle = "rgba(24,34,28,.3)"; ctx.fillRect(2,24,18,3);
    ctx.fillStyle = "#503a2a"; ctx.fillRect(3,4,16,20);
    ctx.fillStyle = "#95663d"; ctx.fillRect(5,3,12,22);
    ctx.fillStyle = "#bd8951"; ctx.fillRect(6,5,3,17);
    ctx.fillStyle = "#566067"; ctx.fillRect(4,7,14,2); ctx.fillRect(4,19,14,2);
    ctx.fillStyle = "#d6b77b"; ctx.fillRect(7,3,8,1); ctx.fillRect(7,24,8,1);
  });

  createPixelTexture(scene, "mossvale-weapon-rack", 48, 46, (context) => {
    context.fillStyle = "rgba(24, 34, 28, 0.3)";
    context.fillRect(3, 39, 42, 5);
    context.fillStyle = "#3a291f";
    context.fillRect(5, 6, 5, 34);
    context.fillRect(38, 6, 5, 34);
    context.fillStyle = "#765031";
    context.fillRect(7, 8, 34, 28);
    context.fillStyle = "#b88758";
    context.fillRect(8, 10, 32, 3);
    context.fillRect(8, 25, 32, 3);
    context.fillStyle = "#9b6d43";
    context.fillRect(3, 35, 42, 5);
    context.fillStyle = "#d1aa71";
    context.fillRect(4, 35, 40, 2);
    context.fillStyle = "#d6bf8c";
    context.fillRect(7, 5, 2, 4);
    context.fillRect(39, 5, 2, 4);
  });

  createPixelTexture(scene, "mossvale-workbench", 56, 32, (context) => {
    context.fillStyle = "rgba(24, 34, 28, 0.26)";
    context.fillRect(3, 25, 50, 5);
    // Legs
    context.fillStyle = "#3a291f";
    context.fillRect(6, 16, 6, 12);
    context.fillRect(44, 16, 6, 12);
    context.fillStyle = "#5a4131";
    context.fillRect(7, 17, 4, 10);
    context.fillRect(45, 17, 4, 10);
    // Tabletop
    context.fillStyle = "#34241b";
    context.fillRect(2, 4, 52, 15);
    context.fillStyle = "#9b6d43";
    context.fillRect(4, 5, 48, 10);
    context.fillStyle = "#b88758";
    context.fillRect(5, 6, 46, 3);
    context.fillStyle = "#765031";
    context.fillRect(4, 15, 48, 3);
    // Blueprint scroll & tools
    context.fillStyle = "#e6d6ad";
    context.fillRect(9, 7, 15, 7);
    context.fillStyle = "#5d8580";
    context.fillRect(11, 9, 10, 3);
    // Hammer
    context.fillStyle = "#5a4131";
    context.fillRect(32, 9, 10, 2);
    context.fillStyle = "#9aa7b0";
    context.fillRect(40, 7, 4, 6);
  });

  createPixelTexture(scene, "mossvale-anvil", 32, 28, (context) => {
    context.fillStyle = "rgba(24, 34, 28, 0.28)";
    context.fillRect(4, 21, 24, 5);
    // Oak stump base
    context.fillStyle = "#3a2b20";
    context.fillRect(7, 14, 18, 10);
    context.fillStyle = "#7d5739";
    context.fillRect(8, 15, 16, 8);
    context.fillStyle = "#9c704c";
    context.fillRect(10, 15, 6, 7);
    // Iron anvil
    context.fillStyle = "#2b3238";
    context.fillRect(4, 5, 24, 10);
    context.fillRect(2, 6, 5, 4);
    context.fillStyle = "#5d6973";
    context.fillRect(5, 6, 21, 5);
    context.fillRect(3, 7, 4, 2);
    context.fillRect(11, 11, 10, 3);
    context.fillStyle = "#97a5b0";
    context.fillRect(7, 6, 17, 2);
  });

  createPixelTexture(scene, "mossvale-ruin-floor", 300, 210, (context) => {
    context.fillStyle = "rgba(42, 54, 46, 0.72)";
    context.fillRect(6, 6, 288, 198);
    for (let y = 10; y < 194; y += 24) {
      for (let x = 10; x < 284; x += 28) {
        const seed = (x * 17 + y * 31) % 7;
        context.fillStyle = seed < 2 ? "#4b5a52" : seed < 5 ? "#5a6b61" : "#66776c";
        context.fillRect(x, y, 25, 21);
        context.fillStyle = "#7b8d80";
        context.fillRect(x + 1, y + 1, 23, 2);
        if (seed === 0) {
          context.fillStyle = "#5f7e55";
          context.fillRect(x + 2, y + 15, 7, 4);
        }
      }
    }
  });

  createPixelTexture(scene, "mossvale-ruin-pillar", 28, 44, (context) => {
    context.fillStyle = "rgba(24, 34, 28, 0.3)";
    context.fillRect(3, 36, 22, 6);
    context.fillStyle = "#313b35";
    context.fillRect(4, 4, 20, 35);
    context.fillRect(2, 2, 24, 7);
    context.fillRect(2, 33, 24, 6);
    context.fillStyle = "#627368";
    context.fillRect(5, 5, 18, 32);
    context.fillRect(3, 3, 22, 5);
    context.fillStyle = "#849689";
    context.fillRect(6, 4, 7, 30);
    context.fillStyle = "#5e8050";
    context.fillRect(14, 14, 7, 8);
    context.fillRect(5, 26, 6, 5);
  });

  createPixelTexture(scene, "mossvale-supply-chest", 24, 22, (context) => {
    context.fillStyle = "rgba(24, 34, 28, 0.32)";
    context.fillRect(2, 17, 20, 4);
    context.fillStyle = "#30251e";
    context.fillRect(3, 6, 18, 13);
    // Gently arched lid, shaded end-grain and warm plank face.
    context.fillRect(5, 4, 14, 3);
    context.fillRect(7, 3, 10, 2);
    context.fillStyle = "#a66d40";
    context.fillRect(4, 7, 16, 10);
    context.fillStyle = "#c18b54";
    context.fillRect(6, 5, 12, 3);
    context.fillRect(5, 8, 2, 8);
    context.fillStyle = "#74472e";
    context.fillRect(8, 9, 1, 7);
    context.fillRect(15, 9, 1, 7);
    context.fillRect(4, 12, 16, 1);
    // Brass clasp and iron corner caps give the tiny chest a readable silhouette.
    context.fillStyle = "#59636a";
    context.fillRect(4, 7, 2, 3);
    context.fillRect(18, 7, 2, 3);
    context.fillRect(4, 15, 2, 3);
    context.fillRect(18, 15, 2, 3);
    context.fillStyle = "#e6c979";
    context.fillRect(10, 10, 4, 4);
    context.fillStyle = "#fff0b0";
    context.fillRect(11, 10, 1, 1);
  });

  createPixelTexture(scene, "mossvale-town-house-blue", 136, 108, (ctx) => {
    ctx.fillStyle = "rgba(24, 34, 28, 0.28)";
    ctx.fillRect(4, 96, 128, 10);
    // Walls
    ctx.fillStyle = "#342923";
    ctx.fillRect(10, 48, 116, 52);
    ctx.fillStyle = "#d9cdb0";
    ctx.fillRect(13, 52, 110, 45);
    ctx.fillStyle = "#6c523c";
    ctx.fillRect(13, 52, 6, 45);
    ctx.fillRect(117, 52, 6, 45);
    ctx.fillRect(13, 91, 110, 6);
    // Slate-blue shingled roof
    ctx.fillStyle = "#26333d";
    ctx.fillRect(4, 16, 128, 40);
    ctx.fillStyle = "#486173";
    ctx.fillRect(8, 19, 120, 34);
    ctx.fillStyle = "#617f94";
    ctx.fillRect(12, 22, 112, 10);
    ctx.fillStyle = "#374b59";
    for (let y = 34; y < 52; y += 6) {
      ctx.fillRect(8, y, 120, 2);
    }
    // Chimney
    ctx.fillStyle = "#494d4a";
    ctx.fillRect(96, 6, 18, 22);
    ctx.fillStyle = "#777e78";
    ctx.fillRect(98, 8, 14, 18);
    // Door & warm windows
    ctx.fillStyle = "#452e21";
    ctx.fillRect(58, 66, 20, 31);
    ctx.fillStyle = "#8a5c3a";
    ctx.fillRect(60, 68, 16, 28);
    ctx.fillStyle = "#e0c078";
    ctx.fillRect(72, 81, 2, 3);
    // Windows + flower boxes
    [24, 90].forEach((wx) => {
      ctx.fillStyle = "#3c2b22";
      ctx.fillRect(wx, 64, 22, 18);
      ctx.fillStyle = "#f2cf7e";
      ctx.fillRect(wx + 2, 66, 18, 14);
      ctx.fillStyle = "#5c4130";
      ctx.fillRect(wx + 10, 66, 2, 14);
      ctx.fillRect(wx + 2, 72, 18, 2);
      ctx.fillStyle = "#6b4a33";
      ctx.fillRect(wx - 1, 82, 24, 5);
      ctx.fillStyle = "#5d8a4f";
      ctx.fillRect(wx + 2, 79, 18, 4);
      ctx.fillStyle = "#d96b52";
      ctx.fillRect(wx + 4, 79, 3, 3);
      ctx.fillRect(wx + 13, 79, 3, 3);
    });
  });

  createPixelTexture(scene, "mossvale-town-house-ochre", 136, 108, (ctx) => {
    ctx.fillStyle = "rgba(24, 34, 28, 0.28)";
    ctx.fillRect(4, 96, 128, 10);
    ctx.fillStyle = "#342923";
    ctx.fillRect(10, 48, 116, 52);
    ctx.fillStyle = "#cbb896";
    ctx.fillRect(13, 52, 110, 45);
    ctx.fillStyle = "#6c523c";
    ctx.fillRect(13, 52, 6, 45);
    ctx.fillRect(117, 52, 6, 45);
    ctx.fillRect(13, 91, 110, 6);
    // Warm terracotta/ochre roof
    ctx.fillStyle = "#4d2c22";
    ctx.fillRect(4, 16, 128, 40);
    ctx.fillStyle = "#94523b";
    ctx.fillRect(8, 19, 120, 34);
    ctx.fillStyle = "#b3694e";
    ctx.fillRect(12, 22, 112, 10);
    ctx.fillStyle = "#703c2b";
    for (let y = 34; y < 52; y += 6) {
      ctx.fillRect(8, y, 120, 2);
    }
    ctx.fillStyle = "#452e21";
    ctx.fillRect(58, 66, 20, 31);
    ctx.fillStyle = "#7a4e32";
    ctx.fillRect(60, 68, 16, 28);
    ctx.fillStyle = "#e0c078";
    ctx.fillRect(72, 81, 2, 3);
    [24, 90].forEach((wx) => {
      ctx.fillStyle = "#3c2b22";
      ctx.fillRect(wx, 64, 22, 18);
      ctx.fillStyle = "#e8c474";
      ctx.fillRect(wx + 2, 66, 18, 14);
      ctx.fillStyle = "#5c4130";
      ctx.fillRect(wx + 10, 66, 2, 14);
      ctx.fillRect(wx + 2, 72, 18, 2);
    });
  });

  createPixelTexture(scene, "mossvale-tavern", 196, 136, (ctx) => {
    ctx.fillStyle = "rgba(24, 34, 28, 0.3)";
    ctx.fillRect(6, 122, 184, 12);
    // Stone lower floor + timber upper
    ctx.fillStyle = "#2f2a26";
    ctx.fillRect(10, 56, 176, 70);
    ctx.fillStyle = "#737a72";
    ctx.fillRect(14, 90, 168, 34);
    ctx.fillStyle = "#d4c39f";
    ctx.fillRect(14, 58, 168, 34);
    // Timber beams
    ctx.fillStyle = "#5c422f";
    ctx.fillRect(14, 58, 6, 66);
    ctx.fillRect(176, 58, 6, 66);
    ctx.fillRect(14, 88, 168, 5);
    ctx.fillRect(95, 58, 6, 32);
    // Grand mossy-green & cedar roof
    ctx.fillStyle = "#253629";
    ctx.fillRect(4, 14, 188, 48);
    ctx.fillStyle = "#466346";
    ctx.fillRect(8, 18, 180, 40);
    ctx.fillStyle = "#5d8058";
    ctx.fillRect(14, 21, 168, 12);
    ctx.fillStyle = "#354d36";
    for (let y = 36; y < 56; y += 6) {
      ctx.fillRect(8, y, 180, 2);
    }
    // Stone chimney
    ctx.fillStyle = "#434945";
    ctx.fillRect(144, 4, 22, 26);
    ctx.fillStyle = "#6c756f";
    ctx.fillRect(147, 6, 16, 22);
    // Double tavern doors + hanging lantern sign
    ctx.fillStyle = "#3d281c";
    ctx.fillRect(82, 92, 32, 34);
    ctx.fillStyle = "#8a5a38";
    ctx.fillRect(85, 95, 12, 30);
    ctx.fillRect(99, 95, 12, 30);
    ctx.fillStyle = "#f2c66d";
    ctx.fillRect(68, 94, 8, 10);
    ctx.fillRect(120, 94, 8, 10);
    // Warm windows
    [28, 56, 122, 150].forEach((wx) => {
      ctx.fillStyle = "#3c2b22";
      ctx.fillRect(wx, 66, 20, 16);
      ctx.fillStyle = "#f4d17c";
      ctx.fillRect(wx + 2, 68, 16, 12);
      ctx.fillStyle = "#5c4130";
      ctx.fillRect(wx + 9, 68, 2, 12);
    });
  });

  createPixelTexture(scene, "mossvale-market-stall-a", 76, 56, (ctx) => {
    ctx.fillStyle = "rgba(24, 34, 28, 0.24)";
    ctx.fillRect(4, 48, 68, 6);
    // Timber counter & posts
    ctx.fillStyle = "#3a291f";
    ctx.fillRect(6, 14, 6, 36);
    ctx.fillRect(64, 14, 6, 36);
    ctx.fillRect(4, 30, 68, 20);
    ctx.fillStyle = "#966840";
    ctx.fillRect(6, 32, 64, 14);
    ctx.fillStyle = "#b58353";
    ctx.fillRect(6, 32, 64, 4);
    // Crates & herbs on counter
    ctx.fillStyle = "#699658";
    ctx.fillRect(14, 26, 14, 7);
    ctx.fillStyle = "#e09c5a";
    ctx.fillRect(34, 27, 12, 6);
    ctx.fillStyle = "#c95b48";
    ctx.fillRect(50, 26, 10, 7);
    // Striped awning (amber & cream)
    ctx.fillStyle = "#3a291f";
    ctx.fillRect(2, 4, 72, 18);
    for (let x = 4; x < 70; x += 12) {
      ctx.fillStyle = x % 24 === 4 ? "#c96949" : "#e8d6ad";
      ctx.fillRect(x, 6, 12, 14);
    }
  });

  createPixelTexture(scene, "mossvale-market-stall-b", 76, 56, (ctx) => {
    ctx.fillStyle = "rgba(24, 34, 28, 0.24)";
    ctx.fillRect(4, 48, 68, 6);
    ctx.fillStyle = "#3a291f";
    ctx.fillRect(6, 14, 6, 36);
    ctx.fillRect(64, 14, 6, 36);
    ctx.fillRect(4, 30, 68, 20);
    ctx.fillStyle = "#966840";
    ctx.fillRect(6, 32, 64, 14);
    ctx.fillStyle = "#7a8c94";
    ctx.fillRect(14, 26, 14, 7);
    ctx.fillStyle = "#d9c282";
    ctx.fillRect(36, 26, 18, 7);
    // Striped awning (sage & cream)
    ctx.fillStyle = "#2b382d";
    ctx.fillRect(2, 4, 72, 18);
    for (let x = 4; x < 70; x += 12) {
      ctx.fillStyle = x % 24 === 4 ? "#4f7a5c" : "#e8d6ad";
      ctx.fillRect(x, 6, 12, 14);
    }
  });

  createPixelTexture(scene, "mossvale-town-well", 44, 48, (ctx) => {
    ctx.fillStyle = "rgba(24, 34, 28, 0.28)";
    ctx.fillRect(4, 38, 36, 8);
    // Stone basin
    ctx.fillStyle = "#38413c";
    ctx.fillRect(6, 24, 32, 18);
    ctx.fillStyle = "#748279";
    ctx.fillRect(8, 26, 28, 14);
    ctx.fillStyle = "#3d7c79";
    ctx.fillRect(11, 27, 22, 6);
    // Roof posts & shingles
    ctx.fillStyle = "#4d3626";
    ctx.fillRect(8, 12, 4, 16);
    ctx.fillRect(32, 12, 4, 16);
    ctx.fillStyle = "#3a291f";
    ctx.fillRect(2, 2, 40, 14);
    ctx.fillStyle = "#8a563b";
    ctx.fillRect(4, 4, 36, 10);
  });

  createPixelTexture(scene, "mossvale-bench", 40, 20, (ctx) => {
    ctx.fillStyle = "rgba(24, 34, 28, 0.24)";
    ctx.fillRect(2, 15, 36, 4);
    ctx.fillStyle = "#3a291f";
    ctx.fillRect(4, 3, 32, 14);
    ctx.fillStyle = "#9c6d43";
    ctx.fillRect(5, 4, 30, 5);
    ctx.fillRect(5, 10, 30, 4);
    ctx.fillStyle = "#6b472b";
    ctx.fillRect(6, 14, 4, 4);
    ctx.fillRect(30, 14, 4, 4);
  });
}

export function createBridgeKeeperTextures(scene: Phaser.Scene): void {
  if (scene.textures.exists("tavi-idle-a")) {
    return;
  }

  createPixelTexture(scene, "tavi-idle-a", 24, 32, (context) => {
    drawBridgeKeeper(context, false);
  });
  createPixelTexture(scene, "tavi-idle-b", 24, 32, (context) => {
    drawBridgeKeeper(context, true);
  });
}

function drawBridgeKeeper(
  context: CanvasRenderingContext2D,
  breathing: boolean,
): void {
  const breath = breathing ? 1 : 0;

  context.fillStyle = "#44392e";
  context.fillRect(6, 26, 5, 4);
  context.fillRect(14, 26, 5, 4);
  context.fillStyle = "#78533a";
  context.fillRect(5, 28, 7, 2);
  context.fillRect(13, 28, 7, 2);
  context.fillStyle = "#b98c57";
  context.fillRect(7, 28, 3, 1);
  context.fillRect(15, 28, 3, 1);

  context.fillStyle = "#354f43";
  context.fillRect(5, 16 + breath, 14, 10);
  context.fillRect(3, 18 + breath, 18, 6);
  context.fillStyle = "#54765a";
  context.fillRect(7, 15 + breath, 10, 10);
  context.fillStyle = "#d0ad70";
  context.fillRect(11, 17 + breath, 3, 8);

  context.fillStyle = "#9a5142";
  context.fillRect(6, 15 + breath, 12, 3);
  context.fillRect(10, 17 + breath, 4, 5);
  context.fillStyle = "#cf815b";
  context.fillRect(11, 18 + breath, 2, 3);

  context.fillStyle = "#e0b17e";
  context.fillRect(7, 6 + breath, 10, 10);
  context.fillRect(6, 9 + breath, 12, 5);
  context.fillStyle = "#594035";
  context.fillRect(7, 12 + breath, 3, 2);
  context.fillRect(14, 12 + breath, 3, 2);
  context.fillStyle = "#f0d091";
  context.fillRect(9, 15 + breath, 6, 2);

  context.fillStyle = "#72523a";
  context.fillRect(5, 5 + breath, 14, 3);
  context.fillRect(7, 3 + breath, 10, 3);
  context.fillStyle = "#d1ad6b";
  context.fillRect(4, 4 + breath, 16, 2);
  context.fillRect(8, 1 + breath, 8, 3);
  context.fillStyle = "#ead197";
  context.fillRect(10, 2 + breath, 4, 1);

  context.fillStyle = "#49372f";
  context.fillRect(20, 21, 2, 3);
  context.fillStyle = "#e0c47d";
  context.fillRect(20, 24, 2, 2);
}

