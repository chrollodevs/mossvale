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

// Create a horizontal sprite-sheet canvas texture with `count` numbered frames
// and paint each frame with `paint(context, frameIndex)`. Used for small ambient
// animations (e.g. the fountain's flowing water) that stay on the pixel grid.
export function createPixelSheet(
  scene: Phaser.Scene,
  key: string,
  frameWidth: number,
  frameHeight: number,
  count: number,
  paint: (context: CanvasRenderingContext2D, frame: number) => void,
): void {
  const texture = scene.textures.createCanvas(key, frameWidth * count, frameHeight);

  if (texture === null) {
    throw new Error(`Could not create pixel-art sheet "${key}".`);
  }
  const context = texture.getContext();
  context.imageSmoothingEnabled = false;
  for (let frame = 0; frame < count; frame += 1) {
    texture.add(frame, 0, frame * frameWidth, 0, frameWidth, frameHeight);
  }
  for (let frame = 0; frame < count; frame += 1) {
    context.save();
    context.translate(frame * frameWidth, 0);
    paint(context, frame);
    context.restore();
  }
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

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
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
}

// Soft, irregular ground shadow rendered per-pixel with a radial alpha falloff.
// Replaces the old stacked fillRect() shadows that read as hard dark rectangles.
function softShadow(
  context: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  rgb: readonly [number, number, number],
  maxAlpha: number,
): void {
  const [r, g, b] = rgb;
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y += 1) {
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x += 1) {
      const dx = (x - cx) / rx;
      const dy = (y - cy) / ry;
      const dist = dx * dx + dy * dy;
      if (dist > 1) {
        continue;
      }
      // Fade toward the rim and roughen the edge so it never looks rectangular.
      let alpha = (1 - dist) * maxAlpha + (hash2(x, y) - 0.5) * 0.05;
      if (alpha <= 0.01) {
        continue;
      }
      context.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
      context.fillRect(x, y, 1, 1);
    }
  }
}

// Hero oak base: a broad, mature trunk with layered bark, a natural root flare,
// visible branch connections and a soft grounded shadow. Shared 96x120 texture.
function drawOakTreeBase(context: CanvasRenderingContext2D): void {
  softShadow(context, 48, 110, 34, 9, [34, 51, 36], 0.26);

  // Root flare: wide, grounded, with lit tops and shaded undersides.
  context.fillStyle = "#3f342a";
  context.fillRect(28, 100, 40, 12);
  context.fillRect(22, 108, 52, 6);
  context.fillStyle = "#5b4935";
  context.fillRect(24, 106, 12, 5);
  context.fillRect(60, 106, 12, 5);
  context.fillRect(40, 104, 16, 8);
  context.fillStyle = "#7a5c40";
  context.fillRect(26, 106, 8, 2);
  context.fillRect(62, 106, 8, 2);

  // Trunk body with top-left lighting: base, lit face, shadow face.
  context.fillStyle = "#6f4d36";
  context.fillRect(37, 56, 23, 48);
  context.fillStyle = "#8f6444";
  context.fillRect(39, 58, 7, 44);
  context.fillStyle = "#9f7350";
  context.fillRect(40, 60, 3, 38);
  context.fillStyle = "#523c2c";
  context.fillRect(53, 58, 7, 46);

  // Vertical bark grooves and a knot for irregularity.
  context.fillStyle = "#5e4330";
  context.fillRect(47, 62, 1, 40);
  context.fillRect(50, 70, 1, 30);
  context.fillStyle = "#7d5a3f";
  context.fillRect(44, 66, 1, 34);
  context.fillStyle = "#4a3627";
  context.fillRect(48, 84, 3, 3);
  context.fillStyle = "#8a6244";
  context.fillRect(48, 84, 1, 1);

  // Clean central leader connecting the trunk into the canopy. No protruding
  // side branches, so the rounded canopy silhouette stays tidy.
  context.fillStyle = "#5b4935";
  context.fillRect(44, 34, 8, 24);
  context.fillStyle = "#76513a";
  context.fillRect(45, 36, 2, 20);
  context.fillStyle = "#4a3627";
  context.fillRect(50, 36, 2, 20);
}

// Pine base: a slimmer, straighter conifer trunk with cool reddish bark and
// vertical plates. Distinct from the broad oak. Shared 96x120 texture.
function drawPineTreeBase(context: CanvasRenderingContext2D): void {
  softShadow(context, 48, 110, 26, 8, [30, 46, 36], 0.24);

  // Modest root flare.
  context.fillStyle = "#3a2b22";
  context.fillRect(34, 102, 28, 10);
  context.fillRect(30, 108, 36, 5);
  context.fillStyle = "#5a3d2c";
  context.fillRect(32, 106, 9, 4);
  context.fillRect(55, 106, 9, 4);

  // Straight trunk, narrower than oak.
  context.fillStyle = "#6b4530";
  context.fillRect(41, 40, 14, 64);
  context.fillStyle = "#845438";
  context.fillRect(42, 42, 5, 60);
  context.fillStyle = "#93603f";
  context.fillRect(43, 44, 2, 54);
  context.fillStyle = "#4d3122";
  context.fillRect(51, 42, 4, 62);

  // Vertical bark plates (conifer), broken into segments.
  context.fillStyle = "#5a3a28";
  context.fillRect(47, 48, 1, 14);
  context.fillRect(47, 70, 1, 18);
  context.fillRect(49, 58, 1, 10);
  context.fillStyle = "#7d4f34";
  context.fillRect(45, 54, 1, 12);
  context.fillRect(45, 78, 1, 14);

  // A couple of short branch stubs where canopy tiers meet the trunk.
  context.fillStyle = "#5a3d2c";
  context.fillRect(36, 52, 6, 3);
  context.fillRect(54, 46, 6, 3);
  context.fillRect(37, 70, 5, 3);
}

// Blossom base: a slender, gently leaning ornamental trunk with smoother
// grey-mauve bark and small lenticel dashes. Shared 96x120 texture.
function drawBlossomTreeBase(context: CanvasRenderingContext2D): void {
  softShadow(context, 49, 110, 24, 8, [36, 50, 40], 0.22);

  // Small root flare.
  context.fillStyle = "#43362f";
  context.fillRect(36, 102, 26, 10);
  context.fillRect(32, 108, 34, 5);
  context.fillStyle = "#5f4d43";
  context.fillRect(34, 106, 8, 4);
  context.fillRect(56, 106, 8, 4);

  // Slender trunk that leans slightly right toward the crown.
  context.fillStyle = "#6b5a50";
  context.fillRect(43, 42, 12, 62);
  context.fillRect(45, 38, 11, 6);
  context.fillStyle = "#847064";
  context.fillRect(44, 44, 4, 58);
  context.fillStyle = "#8f7b6c";
  context.fillRect(45, 46, 2, 50);
  context.fillStyle = "#54453d";
  context.fillRect(51, 44, 4, 60);

  // Smooth bark with horizontal lenticel dashes (ornamental cherry/ plum).
  context.fillStyle = "#4d3f37";
  context.fillRect(46, 58, 3, 1);
  context.fillRect(47, 74, 3, 1);
  context.fillRect(46, 90, 3, 1);
  context.fillStyle = "#9a8574";
  context.fillRect(46, 57, 2, 1);
  context.fillRect(47, 73, 2, 1);

  // Clean central leader into the blossom crown (no protruding side branches).
  context.fillStyle = "#5f4d43";
  context.fillRect(46, 30, 6, 14);
  context.fillStyle = "#6b5a50";
  context.fillRect(47, 32, 2, 10);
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

// Handcrafted medieval street lantern: a dark timber post with a curved iron
// bracket, a peaked iron cap and a warm, glazed lantern housing. Light is
// top-left; depth comes from a one-step bevel, recessed frame and a restrained
// warm glass gradient (no bloom). 24x48, origin set by the world (base on ground).
function drawLantern(context: CanvasRenderingContext2D): void {
  // Taller medieval town lantern (24x56): a long timber post, an iron bracket and
  // a peaked cap over a warm glazed housing. Directional light (upper-left) and a
  // restrained warm halo baked behind the glass so it reads as a real light source.
  // Soft contact shadow.
  context.fillStyle = "rgba(28, 36, 30, 0.22)";
  context.fillRect(5, 52, 14, 3);
  // Timber post with a lit left edge and shaded right edge (tall).
  context.fillStyle = "#3a2a1f";
  context.fillRect(10, 17, 4, 36);
  context.fillStyle = "#6b4a30";
  context.fillRect(11, 18, 2, 34);
  context.fillStyle = "#8a5f3c";
  context.fillRect(11, 18, 1, 34);
  // Iron base collar.
  context.fillStyle = "#241d18";
  context.fillRect(8, 51, 8, 3);
  context.fillStyle = "#4a3a2c";
  context.fillRect(9, 51, 6, 1);
  // Curved bracket arm reaching out from the post top, with a diagonal brace.
  context.fillStyle = "#241d18";
  context.fillRect(7, 15, 11, 2);
  context.fillRect(5, 13, 3, 3);
  context.fillRect(4, 12, 2, 2);
  context.fillRect(9, 17, 2, 2); // diagonal brace back to the post
  context.fillRect(8, 19, 2, 2);
  // Peaked iron cap (distinctive silhouette) with rivets.
  context.fillStyle = "#2b2521";
  context.fillRect(6, 6, 12, 2);
  context.fillRect(8, 4, 8, 2);
  context.fillRect(10, 2, 4, 2);
  context.fillStyle = "#3c342c";
  context.fillRect(11, 0, 2, 2);
  context.fillStyle = "#4a4038";
  context.fillRect(8, 4, 6, 1);
  context.fillStyle = "#5a4e42";
  context.fillRect(7, 6, 1, 1); // rivets on the cap edge
  context.fillRect(16, 6, 1, 1);
  // Lantern frame (recessed dark iron) with corner posts.
  context.fillStyle = "#332c26";
  context.fillRect(6, 8, 12, 1);
  context.fillRect(6, 8, 2, 10);
  context.fillRect(16, 8, 2, 10);
  context.fillRect(6, 17, 12, 1);
  context.fillStyle = "#46382c";
  context.fillRect(6, 8, 1, 10); // lit inner edge of the left post
  // Warm glazed glass with a restrained inner gradient (brighter, livelier).
  context.fillStyle = "#c6843f";
  context.fillRect(8, 9, 8, 8);
  context.fillStyle = "#e8b25e";
  context.fillRect(9, 10, 6, 6);
  context.fillStyle = "#f7d98a";
  context.fillRect(9, 10, 4, 3);
  context.fillStyle = "#fff0bc";
  context.fillRect(10, 11, 2, 3);
  // A single mullion bar across the glass.
  context.fillStyle = "#3a3028";
  context.fillRect(11, 9, 1, 8);
  // Hanging ring under the cap.
  context.fillStyle = "#241d18";
  context.fillRect(11, 7, 2, 1);
}

// Warm radial light pool (48x48) for additive blending ABOVE the night tint.
// Alpha is quantized into a few soft bands with a hash-dithered edge so the
// falloff reads as deliberate pixel art rather than a smooth blurry circle.
function drawLightPool(context: CanvasRenderingContext2D): void {
  const S = 48;
  const c = (S - 1) / 2;
  const core = [255, 242, 204] as const; // #fff2cc
  const edge = [255, 154, 74] as const; //  #ff9a4a
  for (let y = 0; y < S; y += 1) {
    for (let x = 0; x < S; x += 1) {
      const dx = x - c;
      const dy = y - c;
      const d = Math.sqrt(dx * dx + dy * dy) / c;
      if (d > 1) {
        continue;
      }
      // Quantized falloff bands.
      let a: number;
      if (d <= 0.28) a = 0.9;
      else if (d <= 0.48) a = 0.58;
      else if (d <= 0.66) a = 0.34;
      else if (d <= 0.82) a = 0.16;
      else a = 0.06;
      // Dither the band edges so transitions aren't perfect rings.
      const dither = (hash2(x, y) - 0.5) * 0.05;
      a = Math.max(0, a + dither);
      const t = d;
      const r = Math.round(lerp(core[0], edge[0], t));
      const g = Math.round(lerp(core[1], edge[1], t));
      const b = Math.round(lerp(core[2], edge[2], t));
      context.fillStyle = `rgba(${r}, ${g}, ${b}, ${a.toFixed(3)})`;
      context.fillRect(x, y, 1, 1);
    }
  }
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

// Conifer: layered, drooping tiers with irregular branch tips (distinct from oak).
function drawPineCanopyLarge(context: CanvasRenderingContext2D): void {
  const width = 96;
  const height = 96;
  const palette = ["#24463a", "#2f5a40", "#3f7048", "#568a4e", "#7fae5c"] as const;
  const cx = width / 2;
  // Four tiers, each a downward-swept irregular triangle.
  const tiers = [
    { top: 6, bot: 30, half: 20 },
    { top: 22, bot: 50, half: 30 },
    { top: 40, bot: 72, half: 40 },
    { top: 58, bot: 92, half: 46 },
  ];
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let inside = false;
      for (const t of tiers) {
        if (y < t.top || y > t.bot) continue;
        const v = (y - t.top) / (t.bot - t.top);
        const half = t.half * v;
        const jag = (hash2(x, y) - 0.5) * 3;
        if (Math.abs(x - cx) <= half + jag) { inside = true; break; }
      }
      if (!inside) continue;
      let lum = 0.5 + (cx - x) * 0.006 + (20 - y) * 0.008;
      lum += (hash2(x + 3, y + 5) - 0.5) * 0.1;
      let idx = Math.floor(lum * palette.length);
      idx = idx < 0 ? 0 : idx > palette.length - 1 ? palette.length - 1 : idx;
      context.fillStyle = palette[idx] ?? palette[0] ?? "#000000";
      context.fillRect(x, y, 1, 1);
    }
  }
}

// Blossom: broad irregular crown in warm rose tones with petal highlights.
function drawBlossomCanopyLarge(context: CanvasRenderingContext2D): void {
  const width = 104;
  const height = 96;
  const palette = ["#5b4a58", "#7d5f72", "#a07488", "#c58f9c", "#e6b3ac", "#f3d6c2"] as const;
  const clumps: readonly (readonly [number, number, number])[] = [
    [52, 30, 26], [30, 42, 22], [74, 40, 22], [22, 58, 18], [84, 56, 18],
    [44, 62, 20], [64, 64, 20], [52, 48, 30], [18, 40, 12], [90, 38, 12], [52, 16, 14],
  ];
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let inside = false;
      for (const [cx, cy, r] of clumps) {
        const dx = x - cx, dy = y - cy, e = (hash2(x, y) - 0.5) * 2.4;
        if (dx * dx + dy * dy <= (r + e) * (r + e)) { inside = true; break; }
      }
      if (!inside) continue;
      let lum = 0.5 + (52 - x) * 0.006 + (30 - y) * 0.01;
      if (y > 56 && Math.abs(x - 52) < 26) lum -= 0.2;
      lum += (hash2(x + 9, y + 4) - 0.5) * 0.12;
      let idx = Math.floor(lum * palette.length);
      idx = idx < 0 ? 0 : idx > palette.length - 1 ? palette.length - 1 : idx;
      context.fillStyle = palette[idx] ?? palette[0] ?? "#000000";
      context.fillRect(x, y, 1, 1);
    }
  }
  context.fillStyle = palette[5] ?? "#f3d6c2";
  for (const [x, y] of [[30, 34], [46, 24], [60, 40], [40, 50], [70, 30], [54, 58]] as const) {
    context.fillRect(x, y, 1, 1);
    context.fillRect(x + 1, y + 1, 1, 1);
  }
}

// Ancient: a broad, dark, gnarled crown with mossy highlights (largest silhouette).
function drawAncientCanopyLarge(context: CanvasRenderingContext2D): void {
  const width = 128;
  const height = 104;
  const palette = ["#1f3a2c", "#2a4a34", "#37603d", "#4a7a46", "#639152", "#86ab63"] as const;
  const clumps: readonly (readonly [number, number, number])[] = [
    [64, 34, 34], [36, 48, 26], [92, 46, 26], [24, 64, 20], [104, 62, 20],
    [50, 70, 24], [80, 72, 24], [64, 56, 38], [20, 40, 14], [110, 38, 14], [64, 16, 18],
  ];
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let inside = false;
      for (const [cx, cy, r] of clumps) {
        const dx = x - cx, dy = y - cy, e = (hash2(x, y) - 0.5) * 3;
        if (dx * dx + dy * dy <= (r + e) * (r + e)) { inside = true; break; }
      }
      if (!inside) continue;
      let lum = 0.46 + (64 - x) * 0.005 + (30 - y) * 0.009;
      if (y > 62 && Math.abs(x - 64) < 34) lum -= 0.22;
      lum += (hash2(x + 11, y + 7) - 0.5) * 0.12;
      let idx = Math.floor(lum * palette.length);
      idx = idx < 0 ? 0 : idx > palette.length - 1 ? palette.length - 1 : idx;
      context.fillStyle = palette[idx] ?? palette[0] ?? "#000000";
      context.fillRect(x, y, 1, 1);
    }
  }
}

// Ancient base: a thick, gnarled trunk with deep crevices, moss and a heavy
// root flare, grounded by a soft shadow. Shared 120x96 texture.
function drawAncientTreeBase(context: CanvasRenderingContext2D): void {
  softShadow(context, 60, 86, 46, 9, [28, 44, 32], 0.28);

  // Heavy, sprawling root flare.
  context.fillStyle = "#33291f";
  context.fillRect(34, 70, 52, 16);
  context.fillRect(24, 80, 72, 8);
  context.fillStyle = "#4a3a2c";
  context.fillRect(28, 78, 16, 6);
  context.fillRect(76, 78, 16, 6);
  context.fillRect(50, 76, 20, 10);
  context.fillStyle = "#5f4a38";
  context.fillRect(30, 78, 10, 2);
  context.fillRect(80, 78, 10, 2);

  // Massive trunk body, lit top-left.
  context.fillStyle = "#4a3a2e";
  context.fillRect(40, 28, 40, 50);
  context.fillStyle = "#5f4a3a";
  context.fillRect(43, 30, 14, 46);
  context.fillStyle = "#6d5642";
  context.fillRect(44, 32, 6, 40);
  context.fillStyle = "#3a2c22";
  context.fillRect(66, 30, 14, 48);

  // Deep vertical crevices and gnarled knots.
  context.fillStyle = "#2e2319";
  context.fillRect(56, 34, 2, 42);
  context.fillRect(62, 40, 2, 34);
  context.fillRect(50, 46, 2, 28);
  context.fillStyle = "#7a6048";
  context.fillRect(47, 36, 1, 30);
  context.fillStyle = "#2a2016";
  context.fillRect(58, 58, 4, 4);
  context.fillStyle = "#6a5340";
  context.fillRect(58, 58, 1, 1);

  // Mossy patches soften the old wood.
  context.fillStyle = "#4f6b3f";
  context.fillRect(42, 60, 6, 8);
  context.fillRect(70, 50, 5, 7);
  context.fillStyle = "#6a8a4e";
  context.fillRect(43, 61, 3, 3);
  context.fillRect(71, 51, 2, 3);

  // Thick branch connections rising into the ancient crown.
  context.fillStyle = "#3f3125";
  context.fillRect(46, 18, 6, 14);
  context.fillRect(66, 16, 6, 16);
  context.fillRect(34, 22, 14, 5);
  context.fillRect(72, 20, 14, 5);
  context.fillStyle = "#5a4634";
  context.fillRect(47, 20, 2, 10);
  context.fillRect(67, 18, 2, 12);
}

// --- Ground vegetation (small, handcrafted; complement the ground, never cover it) ---
function drawGrassTuft(context: CanvasRenderingContext2D): void {
  context.fillStyle = "#3f6a45";
  context.fillRect(3, 9, 2, 7);
  context.fillRect(11, 8, 2, 8);
  context.fillStyle = "#5f9450";
  context.fillRect(5, 7, 1, 9);
  context.fillRect(9, 9, 1, 7);
  context.fillStyle = "#83a65a";
  context.fillRect(5, 6, 1, 2);
  context.fillRect(9, 8, 1, 2);
}
function drawTallGrass(context: CanvasRenderingContext2D): void {
  context.fillStyle = "#3a6342";
  context.fillRect(4, 6, 2, 18);
  context.fillRect(10, 4, 2, 20);
  context.fillStyle = "#568a4e";
  context.fillRect(6, 8, 1, 16);
  context.fillRect(12, 6, 1, 18);
  context.fillStyle = "#8bb35e";
  context.fillRect(10, 3, 1, 3);
  context.fillRect(12, 5, 1, 2);
}
function drawLeafyPlant(context: CanvasRenderingContext2D): void {
  context.fillStyle = "#3f6a45";
  context.fillRect(9, 8, 2, 10);
  context.fillStyle = "#4f8a4a";
  context.fillRect(4, 9, 5, 3);
  context.fillRect(11, 7, 5, 3);
  context.fillRect(6, 5, 4, 3);
  context.fillStyle = "#79a85a";
  context.fillRect(5, 9, 2, 1);
  context.fillRect(12, 7, 2, 1);
}
function drawWildflower(context: CanvasRenderingContext2D): void {
  context.fillStyle = "#3f6a45";
  context.fillRect(5, 8, 1, 6);
  context.fillStyle = "#f2d45a";
  context.fillRect(4, 4, 3, 3);
  context.fillStyle = "#f7e39a";
  context.fillRect(5, 5, 1, 1);
}

// Ornamental plaza planter: a wide, full leafy shrub with a variety of non-yellow
// flowers, set in a broad, substantial garden planter suited to a medieval public
// square. Foliage reuses the oak's 6-shade green ramp with per-pixel edge
// perturbation and top-left lighting (same species family as the town trees). The
// planter is aged terracotta with its own material identity — a broad rim, a wide
// tapered body and a weighty base, rounded corners, a lit top/left edge and a
// shaded under-rim/right for volume (fountain stone-art craftsmanship). 36x34,
// origin (0.5, 0.9).
function drawPlazaPlant(context: CanvasRenderingContext2D): void {
  const width = 36;
  const palette = [
    "#2c4f34",
    "#365c3b",
    "#4b7846",
    "#67904e",
    "#8ba95e",
    "#a7c26a",
  ] as const;

  // Wide, full crown (cx, cy, r); bottom kept clear so the planter reads.
  const clumps: readonly (readonly [number, number, number])[] = [
    [18, 8, 9],
    [10, 13, 7],
    [26, 13, 7],
    [18, 15, 8],
    [6, 10, 5],
    [30, 10, 5],
    [13, 6, 5],
    [23, 6, 5],
  ];

  for (let y = 0; y < 23; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let inside = false;
      for (const [cx, cy, r] of clumps) {
        const dx = x - cx;
        const dy = y - cy;
        const edge = (hash2(x, y) - 0.5) * 1.8;
        if (dx * dx + dy * dy <= (r + edge) * (r + edge)) {
          inside = true;
          break;
        }
      }
      if (!inside) {
        continue;
      }
      let lum = 0.5 + (18 - x) * 0.01 + (10 - y) * 0.014;
      if (y > 14 && Math.abs(x - 18) < 12) {
        lum -= 0.2;
      }
      lum += (hash2(x + 5, y + 9) - 0.5) * 0.12;
      let index = Math.floor(lum * palette.length);
      if (index < 0) index = 0;
      if (index > palette.length - 1) index = palette.length - 1;
      context.fillStyle = palette[index] ?? palette[0] ?? "#000000";
      context.fillRect(x, y, 1, 1);
    }
  }

  // Lit leaf clusters (small "V" marks) in the upper-left of the crown.
  context.fillStyle = palette[5] ?? "#a7c26a";
  for (const [x, y] of [
    [12, 7],
    [18, 5],
    [9, 12],
    [23, 9],
    [27, 13],
  ] as const) {
    context.fillRect(x, y, 1, 2);
    context.fillRect(x - 1, y + 1, 1, 1);
    context.fillRect(x + 1, y + 1, 1, 1);
  }

  // A lively variety of NON-YELLOW flowers in harmonious, muted tones (lavender,
  // dusty blue, soft rose, cream). Each is a tiny 3px cluster with a lit centre.
  const FLOWERS = [
    ["#b58fd0", "#d8c2e8"], // lavender
    ["#7f9fd6", "#b0c4e8"], // dusty blue
    ["#d98fa0", "#f0c0cc"], // soft rose
    ["#e8e4d8", "#f6f3ea"], // cream
  ] as const;
  const spots = [
    [9, 7, 0],
    [22, 6, 1],
    [15, 12, 2],
    [27, 12, 3],
    [7, 14, 1],
    [20, 16, 0],
    [28, 8, 2],
    [13, 17, 3],
  ] as const;
  for (const [fx, fy, ci] of spots) {
    const pair = FLOWERS[ci] ?? FLOWERS[0]!;
    context.fillStyle = pair[0]!;
    context.fillRect(fx - 1, fy, 3, 1);
    context.fillRect(fx, fy - 1, 1, 3);
    context.fillStyle = pair[1]!;
    context.fillRect(fx, fy, 1, 1);
  }

  // Broad aged-terracotta garden planter: a dark silhouette, an inset body fill, a
  // wide rim, a tapered body and a weighty base, with directional light.
  const P_OUT = "#3a2a22";
  const P_DK = "#7d3f27";
  const P_BODY = "#b5623c";
  const P_HI = "#e0a070";
  const P_BASE = "#8f4a2e";
  // 1. Dark silhouette (outline) — rim wider than the body, stepped corners.
  context.fillStyle = P_OUT;
  context.fillRect(4, 22, 28, 3); // rim
  context.fillRect(3, 23, 30, 2); // rim mid (widest)
  context.fillRect(5, 25, 26, 3); // upper body
  context.fillRect(6, 28, 24, 3); // lower body
  context.fillRect(7, 31, 22, 2); // base
  // 2. Inset terracotta fill.
  context.fillStyle = P_BODY;
  context.fillRect(5, 23, 26, 2); // rim interior
  context.fillRect(6, 25, 24, 3); // upper body
  context.fillRect(7, 28, 22, 3); // lower body
  context.fillRect(8, 31, 20, 1); // base
  // 3. Lit rim top + left highlight down the body.
  context.fillStyle = P_HI;
  context.fillRect(6, 22, 24, 1);
  context.fillRect(6, 25, 1, 3);
  context.fillRect(7, 28, 1, 3);
  // 4. Under-rim shadow, shaded right side, dark base.
  context.fillStyle = P_DK;
  context.fillRect(6, 24, 24, 1);
  context.fillStyle = P_BASE;
  context.fillRect(29, 25, 1, 3);
  context.fillRect(28, 28, 1, 3);
  context.fillRect(8, 31, 20, 1);
}

// Continuous garden foliage (32x32), FULLY OPAQUE and top-down: a bumpy canopy of
// overlapping rounded leaf masses viewed from above (like the oak crown), using the
// oak's 6-shade green ramp, top-left light, lower shadows and clustered texture.
// Seamless in both axes so it reads as one connected green mass when used to fill the
// planter band (never a thin transparent strip).
function drawGardenFoliage(context: CanvasRenderingContext2D): void {
  const S = 32;
  const palette = [
    "#2c4f34",
    "#365c3b",
    "#4b7846",
    "#67904e",
    "#8ba95e",
    "#a7c26a",
  ] as const;
  // Overlapping rounded clumps (cx, cy, r); dx/dy wrap so the tile is seamless.
  const clumps: readonly (readonly [number, number, number])[] = [
    [6, 8, 9],
    [18, 6, 10],
    [28, 14, 9],
    [12, 22, 10],
    [24, 26, 9],
    [4, 18, 8],
    [30, 4, 7],
    [16, 14, 11],
  ];
  for (let y = 0; y < S; y += 1) {
    for (let x = 0; x < S; x += 1) {
      let best = 0;
      let bdx = 0;
      let bdy = 0;
      for (const [cx, cy, r] of clumps) {
        let dx = Math.abs(x - cx);
        dx = Math.min(dx, S - dx);
        let dy = Math.abs(y - cy);
        dy = Math.min(dy, S - dy);
        const f = 1 - (dx * dx + dy * dy) / (r * r);
        if (f > best) {
          best = f;
          bdx = dx;
          bdy = dy;
        }
      }
      // Higher clumps catch more light; upper-left of each clump is brightest.
      let lum = 0.28 + best * 0.5 + (-bdx - bdy) * 0.012 + (S / 2 - y) * 0.012;
      lum += (hash2(x + 3, y + 7) - 0.5) * 0.1;
      let index = Math.floor(lum * palette.length);
      if (index < 0) index = 0;
      if (index > palette.length - 1) index = palette.length - 1;
      context.fillStyle = palette[index] ?? palette[0] ?? "#000000";
      context.fillRect(x, y, 1, 1); // every pixel opaque
    }
  }
  // Lit leaf "V" clusters for oak-like sparkle.
  context.fillStyle = palette[5] ?? "#a7c26a";
  for (const [x, y] of [
    [8, 7],
    [20, 5],
    [26, 15],
    [12, 20],
  ] as const) {
    context.fillRect(x, y, 1, 2);
    context.fillRect(x - 1, y + 1, 1, 1);
    context.fillRect(x + 1, y + 1, 1, 1);
  }
}

// Raised ornamental garden plant (30x32), built with the SAME construction as the
// oak canopy: overlapping rounded leaf clumps, a bumpy dimensional silhouette,
// top-left light, a shaded lower body and clustered texture — a real raised plant,
// not a flat fill. Transparent background so it reads as a plant growing up out of
// the planter. `variant` varies the silhouette/height and adds flowers on some.
function drawGardenPlant(context: CanvasRenderingContext2D, variant: number): void {
  const W = 30;
  const H = 32;
  const palette = [
    "#2c4f34",
    "#365c3b",
    "#4b7846",
    "#67904e",
    "#8ba95e",
    "#a7c26a",
  ] as const;
  // Three hand-tuned clump layouts (different heights/silhouettes, no repeats).
  const layouts: readonly (readonly (readonly [number, number, number])[])[] = [
    [
      [15, 11, 8], [8, 16, 7], [22, 16, 7], [15, 20, 8],
      [6, 12, 5], [24, 12, 5], [15, 6, 6], [11, 24, 5], [19, 24, 5],
      [3, 18, 4], [27, 17, 4], [13, 27, 4],
    ],
    [
      [15, 9, 9], [9, 14, 7], [21, 15, 7], [15, 18, 8],
      [5, 11, 5], [25, 12, 5], [13, 5, 6], [18, 23, 5], [8, 22, 5],
      [3, 15, 4], [27, 20, 4], [22, 26, 4],
    ],
    [
      [15, 12, 8], [7, 17, 7], [23, 17, 7], [15, 21, 7],
      [6, 13, 5], [24, 13, 5], [15, 7, 7], [10, 25, 5], [20, 25, 5],
      [2, 16, 4], [28, 15, 4], [16, 27, 4], [12, 4, 4],
    ],
  ];
  const clumps = layouts[variant % layouts.length]!;

  // Soft contact shadow so the plant sits in the planter, not floating.
  for (let y = 27; y < H; y += 1) {
    for (let x = 4; x < W - 4; x += 1) {
      const dx = (x - 15) / 11;
      const dy = (y - 29) / 3;
      const dd = dx * dx + dy * dy;
      if (dd <= 1) {
        context.fillStyle = `rgba(20, 30, 22, ${(0.28 * (1 - dd)).toFixed(3)})`;
        context.fillRect(x, y, 1, 1);
      }
    }
  }

  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      let inside = false;
      for (const [cx, cy, r] of clumps) {
        const dx = x - cx;
        const dy = y - cy;
        const edge = (hash2(x + variant * 7, y) - 0.5) * 1.8;
        if (dx * dx + dy * dy <= (r + edge) * (r + edge)) {
          inside = true;
          break;
        }
      }
      if (!inside) {
        continue;
      }
      // Top-left light; shaded lower body; clustered texture.
      let lum = 0.5 + (15 - x) * 0.012 + (12 - y) * 0.016;
      if (y > 18 && Math.abs(x - 15) < 11) {
        lum -= 0.22; // shaded underside between clusters
      }
      lum += (hash2(x + 5, y + 9) - 0.5) * 0.12;
      let index = Math.floor(lum * palette.length);
      if (index < 0) index = 0;
      if (index > palette.length - 1) index = palette.length - 1;
      context.fillStyle = palette[index] ?? palette[0] ?? "#000000";
      context.fillRect(x, y, 1, 1);
    }
  }

  // Lit leaf "V" highlights on the upper-left.
  context.fillStyle = palette[5] ?? "#a7c26a";
  for (const [x, y] of [
    [10, 8],
    [16, 5],
    [8, 14],
    [19, 10],
  ] as const) {
    context.fillRect(x, y, 1, 2);
    context.fillRect(x - 1, y + 1, 1, 1);
    context.fillRect(x + 1, y + 1, 1, 1);
  }

  // Only one variant flowers, so blooms stay occasional across the garden rather
  // than appearing on most plants. The tall-sprig variant stays flower-free.
  if (variant === 1) {
    const FLOWERS = [
      ["#b58fd0", "#d8c2e8"],
      ["#7f9fd6", "#b0c4e8"],
      ["#d98fa0", "#f0c0cc"],
      ["#e8e4d8", "#f6f3ea"],
    ] as const;
    const spots = [
      [11, 9, variant % 4],
      [19, 8, (variant + 1) % 4],
      [15, 13, (variant + 2) % 4],
    ] as const;
    for (const [fx, fy, ci] of spots) {
      const pair = FLOWERS[ci] ?? FLOWERS[0]!;
      context.fillStyle = pair[0]!;
      context.fillRect(fx - 1, fy, 3, 1);
      context.fillRect(fx, fy - 1, 1, 3);
      context.fillStyle = pair[1]!;
      context.fillRect(fx, fy, 1, 1);
    }
  }
}

// Low, wide connecting foliage mass (24x18). Placed between the taller plants so
// their lower bodies merge into one continuous formation and the soil/rim is
// covered. Darker palette reads as the shaded lower layer of the garden.
function drawGardenFiller(context: CanvasRenderingContext2D): void {
  const W = 24;
  const H = 18;
  const palette = ["#24422c", "#2c4f34", "#365c3b", "#4b7846", "#5a8347"] as const;
  const clumps: readonly (readonly [number, number, number])[] = [
    [12, 9, 7], [6, 12, 5], [18, 12, 5], [12, 14, 6], [3, 10, 4], [21, 10, 4],
  ];
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      let inside = false;
      for (const [cx, cy, r] of clumps) {
        const dx = x - cx;
        const dy = y - cy;
        const edge = (hash2(x + 3, y + 7) - 0.5) * 1.6;
        if (dx * dx + dy * dy <= (r + edge) * (r + edge)) {
          inside = true;
          break;
        }
      }
      if (!inside) {
        continue;
      }
      let lum = 0.42 + (12 - x) * 0.01 + (8 - y) * 0.02;
      lum += (hash2(x + 1, y + 4) - 0.5) * 0.1;
      let index = Math.floor(lum * palette.length);
      if (index < 0) index = 0;
      if (index > palette.length - 1) index = palette.length - 1;
      context.fillStyle = palette[index] ?? palette[0] ?? "#000000";
      context.fillRect(x, y, 1, 1);
    }
  }
}

// --- Original Mossvale plaza paving atlas ---------------------------------
// A coordinated set of handcrafted, well-worn medieval flagstones: 6 arrangements
// x 2 tones = 12 tiles, each PAVING_TILE (32px) square, laid out 6x2 -> 192x64.
// The design uses FEWER, LARGER slabs (one substantial 32px flagstone per even
// course, staggered by half a stone on alternate courses — roughly 1-2 stones per
// tile, not dozens of tiny bricks): a quiet, understated surface of aged stone.
// Depth comes from the material itself — deep recessed joints, a one-step bevel on each
// slab edge, directional top-left light and a gentle worn top-plane tone — never
// from bright outlines, shiny faces or per-pixel noise. The muted, relatively
// dark earthy palette lets the plaza sit beneath buildings, NPCs and the fountain.
export const PAVING_TILE = 32;
const PAVING_COLS = 6;
const PAVING_ROWS = 2;

// One coherent plaza floor: a traditional RUNNING-BOND masonry pattern. All
// stones are horizontal, laid in consistent 8px courses; alternate courses are
// offset by half a stone (8px) so the vertical joints stagger and interlock. The
// pattern repeats seamlessly across 32px tile boundaries in both axes. Palette is
// muted, aged gray-beige; depth comes from recessed dark joints, a one-step bevel
// and directional top-left light — never bright outlines or shiny faces.
const PAVE_MORTAR = ["#3b352b", "#363026"] as const; // recessed joints (dark warm gray-brown)
const PAVE_BASE = [
  ["#8a7f68", "#928670", "#a2957a", "#7e7360"],
  ["#857b66", "#8d8069", "#9b8e71", "#786c56"],
] as const; // two muted aged tones (atlas rows): warm beige / sandy gray-beige
const PAVE_HI = ["#b4a88a", "#b0a284"] as const; // warm cream bevel highlight
const PAVE_SH = ["#5e5342", "#574c3c"] as const; // earthy brown bevel shadow
const PAVE_TOP = ["#9a8e74", "#94876a"] as const; // worn sandy top-plane tone
const PAVE_WEAR = "#5f5442" as const; // rare small scuff/nick
const PAVE_MOSS = "#4e593a" as const; // very rare muted joint moss

// Per-tone tonal ramp (darkest -> lightest) assembled ENTIRELY from the existing
// palette entries above — no new hues, just ordered so each stone can be shaded
// with the fountain's directional top-left light and clustered mid-tones. Row 0
// and row 1 keep their original warm gray-beige identity.
const PAVE_RAMP = [
  [PAVE_SH[0]!, PAVE_BASE[0]![3]!, PAVE_BASE[0]![0]!, PAVE_BASE[0]![1]!, PAVE_TOP[0]!, PAVE_BASE[0]![2]!, PAVE_HI[0]!],
  [PAVE_SH[1]!, PAVE_BASE[1]![3]!, PAVE_BASE[1]![0]!, PAVE_BASE[1]![1]!, PAVE_TOP[1]!, PAVE_BASE[1]![2]!, PAVE_HI[1]!],
] as const;

// One handcrafted running-bond stone, shaded with the fountain's stone-art
// language: a directional top-left light quantized to a short tonal ramp so the
// slab reads as a dimensional, slightly pillowed block (bright upper-left face,
// mid-tone body, shadowed lower-right), then a RESTRAINED directional 1px contour
// — a broken lit rim on the top + left edges and a dark joint shadow on the
// bottom + right edges. Geometry (w, h, position) is unchanged; only the surface
// rendering improves. `bias` gives each stone a subtle value offset (some slabs a
// touch lighter/darker) without shifting hue.
function drawPavingStone(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  ramp: readonly string[],
  bias: number,
  seed: number,
): void {
  if (w <= 0 || h <= 0) {
    return;
  }
  const last = ramp.length - 1;
  // Directional, rounded body shading (clusters form naturally from the smooth
  // gradient quantized to the ramp — not per-pixel speckle).
  for (let yy = 0; yy < h; yy += 1) {
    const fy = h > 1 ? yy / (h - 1) : 0;
    for (let xx = 0; xx < w; xx += 1) {
      const fx = w > 1 ? xx / (w - 1) : 0;
      let lum = 0.6 - fx * 0.16 - fy * 0.28 + bias; // top-left bright
      const edge = Math.max(Math.abs(fx - 0.5), Math.abs(fy - 0.5)) * 2; // 0..1
      lum -= edge * 0.07; // gentle pillowed falloff toward all edges
      lum += (hash2(xx + seed, yy + seed) - 0.5) * 0.05; // clustered texture
      let idx = Math.round(lum * last);
      if (idx < 0) idx = 0;
      if (idx > last) idx = last;
      context.fillStyle = ramp[idx]!;
      context.fillRect(x + xx, y + yy, 1, 1);
    }
  }
  // Directional 1px contour. Lit rim (broken) on the top + left; joint shadow on
  // the bottom + right. Broken highlights keep it hand-drawn, not a hard border.
  context.fillStyle = ramp[last]!;
  const gap = (Math.abs(seed) >> 3) % Math.max(1, w - 2);
  for (let i = 0; i < w; i += 1) {
    if (i !== gap && i !== gap + 1) {
      context.fillRect(x + i, y, 1, 1);
    }
  }
  const gapL = (Math.abs(seed) >> 6) % Math.max(1, h - 1);
  for (let j = 1; j < h - 1; j += 1) {
    if (j !== gapL) {
      context.fillRect(x, y + j, 1, 1);
    }
  }
  context.fillStyle = ramp[0]!;
  context.fillRect(x, y + h - 1, w, 1);
  if (w > 1) {
    context.fillRect(x + w - 1, y, 1, h - 1);
  }
  // Occasional small wear nick on a lower corner (rare, restrained).
  if (w >= 10 && h >= 6 && ((seed >> 7) & 15) === 0) {
    context.fillStyle = PAVE_WEAR;
    context.fillRect(x + 1 + ((seed >> 9) % (w - 3)), y + h - 2, 1, 1);
  }
}

// Running-bond renderer for one 32px tile. TWO 16px courses (15px stone + 1px
// horizontal joint); stone length 32px (one substantial flagstone per even
// course); alternate courses offset by 16px (half a stone) so the joints
// stagger. The wrap stone on offset courses continues across the tile edge (no
// joint there) so the pattern tiles seamlessly horizontally and vertically.
// Geometry is IDENTICAL for every tile; only the per-stone artwork (tone/bevel/
// wear via seed) varies. Fewer, larger slabs — medieval flagstone, not bricks.
function drawRunningBondTile(
  context: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  tone: number,
  salt: number,
): void {
  const T = PAVING_TILE;
  const courseH = 16; // 15px stone + 1px horizontal joint (2 courses per tile)
  const stoneH = courseH - 1;
  const stoneLen = 32; // one large flagstone per even course (staggered by 16)
  const ramp = PAVE_RAMP[tone] ?? PAVE_RAMP[0]!;

  // Mortar bed (recessed joints show as the darkest value).
  context.fillStyle = PAVE_MORTAR[tone] ?? PAVE_MORTAR[0]!;
  context.fillRect(ox, oy, T, T);

  for (let r = 0; r < T / courseH; r += 1) {
    const ry = oy + r * courseH;
    const offset = (r % 2) * (stoneLen / 2); // 0 or 16 (half a stone)
    // Stone intervals across [0,T); the last interval on offset courses wraps.
    const intervals: [number, number][] = [];
    if (offset === 0) {
      for (let x = 0; x < T; x += stoneLen) intervals.push([x, x + stoneLen]);
    } else {
      intervals.push([0, offset]);
      for (let x = offset; x < T; x += stoneLen) intervals.push([x, x + stoneLen]);
      if (intervals[intervals.length - 1]![1] > T) intervals[intervals.length - 1] = [intervals[intervals.length - 1]![0], T];
    }

    for (let i = 0; i < intervals.length; i += 1) {
      const a = intervals[i]![0];
      const b = intervals[i]![1];
      const isWrap = offset !== 0 && i === intervals.length - 1;
      // Right joint (1px) unless this is the wrap stone that continues across
      // the tile edge into the neighbouring tile.
      const drawW = isWrap ? b - a : b - a - 1;
      const sx = ox + a;
      const seed = (sx * 13 + ry * 7 + tone * 17 + i * 53 + salt) | 0;
      // Per-stone value variety (unchanged selection via seed): some slabs read a
      // touch lighter/darker. Bias is small so hue and overall balance are kept.
      const pick =
        (Math.abs(seed) >> 2) % 5 === 0 ? 1 + (Math.abs(seed) % (ramp.length - 4)) : 0;
      const bias = ((pick - 1.5) / 3) * 0.1;
      drawPavingStone(
        context,
        sx,
        ry,
        drawW,
        stoneH,
        ramp,
        bias,
        seed,
      );
      // Very rare muted moss in a horizontal joint.
      if (drawW >= 12 && ((seed >> 9) & 31) === 0) {
        context.fillStyle = PAVE_MOSS;
        context.fillRect(sx + 2, ry + stoneH, 2, 1);
      }
    }
  }
}

function drawPavingAtlas(context: CanvasRenderingContext2D): void {
  for (let row = 0; row < PAVING_ROWS; row += 1) {
    for (let col = 0; col < PAVING_COLS; col += 1) {
      // Geometry identical everywhere; col only shifts the artwork seed so
      // neighbouring tiles vary subtly without changing the bond.
      drawRunningBondTile(context, col * PAVING_TILE, row * PAVING_TILE, row, col * 101);
    }
  }
}

export function createMossvaleTextures(scene: Phaser.Scene): void {
  // Four distinct, handcrafted tree silhouettes at native gameplay density.
  createPixelTexture(scene, "mossvale-tree-oak-base", 96, 120, drawOakTreeBase);
  createPixelTexture(scene, "mossvale-tree-oak-canopy", 112, 104, drawOakCanopyLarge);
  createPixelTexture(scene, "mossvale-tree-pine-base", 96, 120, drawPineTreeBase);
  createPixelTexture(scene, "mossvale-tree-pine-canopy", 96, 96, drawPineCanopyLarge);
  createPixelTexture(scene, "mossvale-tree-blossom-base", 96, 120, drawBlossomTreeBase);
  createPixelTexture(scene, "mossvale-tree-blossom-canopy", 104, 96, drawBlossomCanopyLarge);
  createPixelTexture(scene, "mossvale-tree-ancient-base", 120, 96, drawAncientTreeBase);
  createPixelTexture(scene, "mossvale-tree-ancient-canopy", 128, 104, drawAncientCanopyLarge);
  // Persistent ground vegetation (placed deterministically by MossvaleWorld).
  createPixelTexture(scene, "mossvale-grass-tuft", 16, 18, drawGrassTuft);
  createPixelTexture(scene, "mossvale-tall-grass", 16, 26, drawTallGrass);
  createPixelTexture(scene, "mossvale-leafy-plant", 20, 20, drawLeafyPlant);
  createPixelTexture(scene, "mossvale-plaza-plant", 36, 34, drawPlazaPlant);
  // Continuous garden foliage: a horizontally-tileable hedge strip built with the
  // oak's 6-shade green ramp, overlapping clumps, per-pixel leafy edge and top-left
  // light. Used as a repeating fill inside the perimeter planter (never as sprites).
  createPixelTexture(scene, "mossvale-garden-foliage", 32, 32, drawGardenFoliage);
  // Raised ornamental garden plants (3 silhouettes; some flowering) placed densely
  // along the perimeter planter so they overlap into one continuous raised garden.
  createPixelTexture(scene, "mossvale-garden-plant-a", 30, 32, (ctx) => drawGardenPlant(ctx, 0));
  createPixelTexture(scene, "mossvale-garden-plant-b", 30, 32, (ctx) => drawGardenPlant(ctx, 1));
  createPixelTexture(scene, "mossvale-garden-plant-c", 30, 32, (ctx) => drawGardenPlant(ctx, 2));
  // Low connecting foliage mass used to merge the plants' lower bodies and cover soil.
  createPixelTexture(scene, "mossvale-garden-filler", 24, 18, drawGardenFiller);
  createPixelTexture(scene, "mossvale-wildflower", 12, 16, drawWildflower);
  // Original coordinated plaza paving: one coherent running-bond stone floor
  // (6 artwork variations x 2 tones, identical bond geometry).
  createPixelTexture(scene, "mossvale-paving", PAVING_COLS * PAVING_TILE, PAVING_ROWS * PAVING_TILE, drawPavingAtlas);
  createPixelTexture(scene, "mossvale-cottage-roof", 176, 136, drawCottageRoof);
  createPixelTexture(scene, "mossvale-cottage-body", 176, 136, drawCottageBody);
  createPixelTexture(scene, "mossvale-bridge", 240, 96, drawBridge);
  createPixelTexture(scene, "mossvale-bush", 32, 24, drawBush);
  createPixelTexture(scene, "mossvale-garden", 144, 64, drawGarden);
  createPixelTexture(scene, "mossvale-fern", 32, 24, drawFern);
  createPixelTexture(scene, "mossvale-flowers", 32, 24, drawFlowers);
  createPixelTexture(scene, "mossvale-sign", 40, 36, drawSign);
  createPixelTexture(scene, "mossvale-rock", 32, 20, drawRock);
  // Warm additive light pool (48x48) drawn above the night tint at each lamp,
  // campfire and inhabited spot. Banded alpha = pixel-art falloff, not a blur.
  createPixelTexture(scene, "mossvale-light-pool", 48, 48, drawLightPool);
  createPixelTexture(scene, "mossvale-lantern", 24, 56, drawLantern);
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
  // Mossvale firefly: a tiny warm insect carrying light. A crisp bright core, a
  // golden body with a faint greenish underside, and a soft localized halo that
  // brightens at night (driven by the scene). 9x9, origin center. Still an insect
  // silhouette — never an orb or neon dot.
  createPixelTexture(scene, "mossvale-firefly", 9, 9, (context) => {
    // Soft quantized halo (kept faint; the additive glow sprite does the lifting
    // against the dark at night).
    context.fillStyle = "rgba(246, 228, 150, 0.22)";
    context.fillRect(1, 4, 1, 1);
    context.fillRect(7, 4, 1, 1);
    context.fillRect(4, 1, 1, 1);
    context.fillRect(4, 7, 1, 1);
    context.fillStyle = "rgba(246, 228, 150, 0.13)";
    context.fillRect(2, 3, 1, 1);
    context.fillRect(6, 3, 1, 1);
    context.fillRect(2, 5, 1, 1);
    context.fillRect(6, 5, 1, 1);
    context.fillRect(3, 2, 1, 1);
    context.fillRect(5, 2, 1, 1);
    context.fillRect(3, 6, 1, 1);
    context.fillRect(5, 6, 1, 1);
    // Golden body (a small plus around the core).
    context.fillStyle = "#e8c85a";
    context.fillRect(3, 4, 1, 1);
    context.fillRect(5, 4, 1, 1);
    context.fillRect(4, 3, 1, 1);
    // Slightly greenish underside: a living-insect hint, not neon.
    context.fillStyle = "#cfe07a";
    context.fillRect(4, 5, 1, 1);
    // Bright warm core.
    context.fillStyle = "#fff6d0";
    context.fillRect(4, 4, 1, 1);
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

  // Market stall A — timber counter, produce crates and a striped amber awning.
  createPixelTexture(scene, "mossvale-market-stall-a", 76, 56, (ctx) => {
    ctx.fillStyle = "rgba(24, 34, 28, 0.24)";
    ctx.fillRect(4, 48, 68, 6);
    // Rear posts & diagonal braces.
    ctx.fillStyle = "#3a291f";
    ctx.fillRect(6, 12, 5, 38);
    ctx.fillRect(65, 12, 5, 38);
    ctx.fillStyle = "#57402c";
    ctx.fillRect(7, 14, 1, 34);
    ctx.fillRect(66, 14, 1, 34);
    // Counter body with plank seams and a lit top lip.
    ctx.fillStyle = "#7a5233";
    ctx.fillRect(4, 30, 68, 20);
    ctx.fillStyle = "#966840";
    ctx.fillRect(5, 32, 66, 15);
    ctx.fillStyle = "#b58353";
    ctx.fillRect(5, 32, 66, 3);
    ctx.fillStyle = "#5f3f28";
    ctx.fillRect(5, 39, 66, 1);
    ctx.fillRect(5, 45, 66, 1);
    // Counter goods: leafy greens, root veg, red apples.
    ctx.fillStyle = "#3f5f34";
    ctx.fillRect(12, 25, 16, 8);
    ctx.fillStyle = "#699658";
    ctx.fillRect(13, 24, 14, 6);
    ctx.fillStyle = "#8fbe63";
    ctx.fillRect(15, 24, 4, 2);
    ctx.fillStyle = "#e09c5a";
    ctx.fillRect(33, 26, 13, 7);
    ctx.fillStyle = "#c47a3c";
    ctx.fillRect(34, 28, 3, 3);
    ctx.fillRect(40, 27, 3, 3);
    ctx.fillStyle = "#c95b48";
    ctx.fillRect(51, 25, 11, 8);
    ctx.fillStyle = "#e0705a";
    ctx.fillRect(52, 26, 3, 2);
    ctx.fillRect(57, 27, 3, 2);
    // Awning: timber valance + amber/cream stripes with a shaded underside.
    ctx.fillStyle = "#3a291f";
    ctx.fillRect(2, 3, 72, 19);
    for (let x = 4; x < 70; x += 12) {
      ctx.fillStyle = x % 24 === 4 ? "#c96949" : "#e8d6ad";
      ctx.fillRect(x, 5, 12, 13);
      ctx.fillStyle = "rgba(40,26,18,0.18)";
      ctx.fillRect(x, 15, 12, 3);
    }
    ctx.fillStyle = "#2a1d15";
    ctx.fillRect(2, 18, 72, 2);
  });

  // Market stall B — sage awning, folded cloth, bread and pottery.
  createPixelTexture(scene, "mossvale-market-stall-b", 76, 56, (ctx) => {
    ctx.fillStyle = "rgba(24, 34, 28, 0.24)";
    ctx.fillRect(4, 48, 68, 6);
    ctx.fillStyle = "#3a291f";
    ctx.fillRect(6, 12, 5, 38);
    ctx.fillRect(65, 12, 5, 38);
    ctx.fillStyle = "#57402c";
    ctx.fillRect(7, 14, 1, 34);
    ctx.fillRect(66, 14, 1, 34);
    ctx.fillStyle = "#7a5233";
    ctx.fillRect(4, 30, 68, 20);
    ctx.fillStyle = "#966840";
    ctx.fillRect(5, 32, 66, 15);
    ctx.fillStyle = "#b58353";
    ctx.fillRect(5, 32, 66, 3);
    ctx.fillStyle = "#5f3f28";
    ctx.fillRect(5, 39, 66, 1);
    ctx.fillRect(5, 45, 66, 1);
    // Folded cloth bolt (blue-grey).
    ctx.fillStyle = "#5c7078";
    ctx.fillRect(12, 25, 16, 8);
    ctx.fillStyle = "#7a8c94";
    ctx.fillRect(13, 24, 14, 5);
    ctx.fillStyle = "#9fb0b6";
    ctx.fillRect(14, 24, 6, 2);
    // Bread loaves.
    ctx.fillStyle = "#c98a44";
    ctx.fillRect(33, 26, 15, 7);
    ctx.fillStyle = "#d9c282";
    ctx.fillRect(34, 26, 13, 3);
    ctx.fillStyle = "#a76c32";
    ctx.fillRect(37, 29, 2, 3);
    ctx.fillRect(43, 29, 2, 3);
    // Clay pots.
    ctx.fillStyle = "#8a5a3a";
    ctx.fillRect(52, 25, 10, 8);
    ctx.fillStyle = "#b07a4e";
    ctx.fillRect(53, 26, 3, 5);
    ctx.fillStyle = "#5f3a24";
    ctx.fillRect(52, 24, 10, 2);
    // Awning: sage/cream stripes with shaded underside.
    ctx.fillStyle = "#2b382d";
    ctx.fillRect(2, 3, 72, 19);
    for (let x = 4; x < 70; x += 12) {
      ctx.fillStyle = x % 24 === 4 ? "#4f7a5c" : "#e8d6ad";
      ctx.fillRect(x, 5, 12, 13);
      ctx.fillStyle = "rgba(24,34,26,0.18)";
      ctx.fillRect(x, 15, 12, 3);
    }
    ctx.fillStyle = "#1e2820";
    ctx.fillRect(2, 18, 72, 2);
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

  // Crafted plaza bench (62x28): a broad timber seat with a lit front-edge, two
  // backrest slats on stout posts, dark iron arm brackets and legs, and a soft
  // contact shadow. Rendered with the fountain's stone-art language adapted to
  // wood: a warm 6-step timber ramp, directional top-left light, and a broken lit
  // rim on upper/left edges with a dark contour on lower/right edges so each
  // component (backrest, seat, posts, legs) reads as a separate crafted piece.
  createPixelTexture(scene, "mossvale-bench", 62, 28, (ctx) => {
    const WOOD = ["#2f2119", "#3a2a1f", "#4a3324", "#5f3f28", "#6b4a30", "#8a5f3b", "#a9744a"];
    const WOOD_HI = "#c89058"; // warm lit edge
    const WOOD_OUT = "#241812"; // dark contour
    const IRON = "#2a2320";
    const IRON_HI = "#4a4038";
    const wood = (i: number): string => WOOD[Math.max(0, Math.min(WOOD.length - 1, i))]!;
    // Directional crafted panel: mid body, an upper-mid light band, a broken lit
    // top rim + left edge, a lower-mid shadow band, and a dark bottom/right contour
    // — intermediate tones give the timber rounded depth and clear separation.
    const panel = (x: number, y: number, w: number, h: number, bi: number): void => {
      ctx.fillStyle = wood(bi);
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = wood(bi - 1); // lower-mid shadow band
      ctx.fillRect(x + 1, y + h - 2, w - 2, 1);
      ctx.fillStyle = wood(bi + 1); // upper-mid light band
      ctx.fillRect(x + 1, y + 1, w - 2, 1);
      const gap = w > 6 ? (w >> 2) % (w - 3) : -1;
      ctx.fillStyle = WOOD_HI; // broken lit top rim
      for (let i = 0; i < w; i += 1) {
        if (i !== gap) ctx.fillRect(x + i, y, 1, 1);
      }
      ctx.fillRect(x, y + 1, 1, h - 2); // left lit edge
      ctx.fillStyle = WOOD_OUT; // dark contour
      ctx.fillRect(x, y + h - 1, w, 1);
      ctx.fillRect(x + w - 1, y, 1, h);
    };

    // Contact shadow.
    ctx.fillStyle = "rgba(22, 30, 26, 0.26)";
    ctx.fillRect(4, 24, 54, 3);
    // Back posts (dark, lit left edge).
    panel(9, 2, 4, 18, 1);
    panel(49, 2, 4, 18, 1);
    // Backrest slats (lighter, catching the light) between the posts.
    panel(13, 3, 36, 5, 4);
    panel(13, 10, 36, 5, 4);
    // Seat plank: broad mid-tone body, bright lit top, shaded lip.
    panel(5, 17, 52, 6, 3);
    // Subtle clustered wood grain on the seat.
    ctx.fillStyle = wood(2);
    ctx.fillRect(12, 19, 1, 2);
    ctx.fillRect(30, 19, 1, 2);
    ctx.fillRect(45, 19, 1, 2);
    // Plank seams.
    ctx.fillStyle = WOOD_OUT;
    ctx.fillRect(22, 18, 1, 4);
    ctx.fillRect(40, 18, 1, 4);
    // Iron arm brackets at each end.
    ctx.fillStyle = IRON;
    ctx.fillRect(6, 13, 2, 6);
    ctx.fillRect(54, 13, 2, 6);
    ctx.fillStyle = IRON_HI;
    ctx.fillRect(6, 13, 1, 6);
    ctx.fillRect(54, 13, 1, 6);
    // Legs (darkest timber).
    panel(10, 23, 5, 4, 0);
    panel(47, 23, 5, 4, 0);
  });

  // Central plaza fountain — the visual heart of the square. A strong medieval
  // silhouette (wide rounded stone basin, sturdy central pedestal, small upper
  // bowl and a carved finial) rendered in the Mossvale stone style: a controlled
  // 6-step stone ramp, top-left light, rounded superellipse forms, DIRECTIONAL
  // pixel outlines (a warm lit rim on edges facing the upper-left light, a dark
  // contour on the shaded lower-right) and clustered shading — never fussy carved
  // detail or a flat black border. Water is a calm, continuous 8-frame flow: a
  // finial jet, an overflowing upper bowl with varied falling streams, landing
  // splashes and gently expanding ripples. 104x112 (a modest enlargement of the
  // original 96x104) keeps the same architecture, palette and identity.
  createPixelSheet(scene, "mossvale-fountain", 104, 112, 8, (ctx, frame) => {
    const STONE = ["#37352f", "#4a473f", "#5f5b51", "#747066", "#8b867a", "#a29c8e"];
    const WATER = ["#2c5654", "#356866", "#43807c", "#5fa39c", "#8fd0c4"];
    const OUTLINE = "#2b2822"; // dark warm contour that complements the stone ramp
    const RIM_HI = "#b4ad9d"; // warm lit edge, one step above STONE[5]
    const stone = (i: number): string => STONE[Math.max(0, Math.min(STONE.length - 1, i))]!;
    const water = (i: number): string => WATER[Math.max(0, Math.min(WATER.length - 1, i))]!;
    const px = (x: number, y: number, color: string): void => {
      ctx.fillStyle = color;
      ctx.fillRect(x, y, 1, 1);
    };

    // Superellipse membership with a roughened (per-pixel) leafy edge.
    const inside = (
      x: number, y: number,
      cx: number, cy: number, rx: number, ry: number, pow: number, seed: number,
    ): boolean => {
      const dx = Math.abs((x - cx) / rx);
      const dy = Math.abs((y - cy) / ry);
      const edge = (hash2(x + seed, y + seed) - 0.5) * 0.12;
      return Math.pow(dx, pow) + Math.pow(dy, pow) <= 1 + edge;
    };
    const isBoundary = (
      x: number, y: number,
      cx: number, cy: number, rx: number, ry: number, pow: number, seed: number,
    ): boolean =>
      !inside(x - 1, y, cx, cy, rx, ry, pow, seed) ||
      !inside(x + 1, y, cx, cy, rx, ry, pow, seed) ||
      !inside(x, y - 1, cx, cy, rx, ry, pow, seed) ||
      !inside(x, y + 1, cx, cy, rx, ry, pow, seed);

    // Stone region: directional 1px outline + top-left-lit clustered shading.
    const stoneRegion = (
      cx: number, cy: number, rx: number, ry: number, pow: number, seed: number, bias: number,
    ): void => {
      for (let y = Math.floor(cy - ry - 1); y <= Math.ceil(cy + ry + 1); y += 1) {
        for (let x = Math.floor(cx - rx - 1); x <= Math.ceil(cx + rx + 1); x += 1) {
          if (!inside(x, y, cx, cy, rx, ry, pow, seed)) continue;
          if (isBoundary(x, y, cx, cy, rx, ry, pow, seed)) {
            // Outward direction ~ (x-cx, y-cy): up-left faces catch light.
            const ox = (x - cx) / rx;
            const oy = (y - cy) / ry;
            px(x, y, ox + oy < -0.2 ? RIM_HI : OUTLINE);
            continue;
          }
          let lum = 0.5 + (cx - x) * 0.006 + (cy - y) * 0.013 + bias;
          if (y > cy + ry * 0.15) lum -= 0.16; // lower-body shadow
          lum += (hash2(x + seed * 3, y) - 0.5) * 0.09; // clustered texture
          px(x, y, stone(Math.floor(lum * STONE.length)));
        }
      }
    };
    // Water region: dark edge, lighter toward the top (catching the sky light).
    const waterRegion = (
      cx: number, cy: number, rx: number, ry: number, pow: number, seed: number,
    ): void => {
      for (let y = Math.floor(cy - ry - 1); y <= Math.ceil(cy + ry + 1); y += 1) {
        for (let x = Math.floor(cx - rx - 1); x <= Math.ceil(cx + rx + 1); x += 1) {
          if (!inside(x, y, cx, cy, rx, ry, pow, seed)) continue;
          if (isBoundary(x, y, cx, cy, rx, ry, pow, seed)) {
            px(x, y, y < cy ? water(3) : water(1));
            continue;
          }
          let lum = 0.4 + (cy - y) * 0.06 + (cx - x) * 0.004;
          lum += (hash2(x + seed * 3, y) - 0.5) * 0.08;
          px(x, y, water(Math.floor(lum * WATER.length)));
        }
      }
    };
    // Expanding elliptical ripple ring that fades as it grows.
    const ripple = (cx: number, cy: number, phase: number, maxR: number, strength: number): void => {
      const t = phase / 8;
      const rx = 2 + t * maxR;
      const ry = 1 + t * maxR * 0.45;
      const a = (1 - t) * strength;
      if (a <= 0.02) return;
      ctx.fillStyle = `rgba(143, 208, 196, ${a.toFixed(3)})`;
      const steps = 16;
      for (let s = 0; s < steps; s += 1) {
        const ang = (s / steps) * Math.PI * 2;
        ctx.fillRect(Math.round(cx + Math.cos(ang) * rx), Math.round(cy + Math.sin(ang) * ry), 1, 1);
      }
    };

    // Soft contact shadow.
    for (let y = 98; y <= 110; y += 1) {
      for (let x = 8; x <= 96; x += 1) {
        const dx = (x - 52) / 44;
        const dy = (y - 104) / 6;
        const dd = dx * dx + dy * dy;
        if (dd <= 1) {
          ctx.fillStyle = `rgba(20, 26, 22, ${(0.3 * (1 - dd)).toFixed(3)})`;
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }

    // Lower basin (wide rounded block) + a lighter sunlit rim band + water.
    stoneRegion(52, 86, 42, 18, 4, 11, 0);
    stoneRegion(52, 71, 37, 5, 4, 23, 0.18);
    waterRegion(52, 77, 32, 7, 4, 0);

    // Pedestal: moulded foot + sturdy tapered column.
    stoneRegion(52, 73, 13, 4, 4, 15, 0.04);
    stoneRegion(52, 57, 7, 16, 2, 5, 0.05);

    // Upper bowl + rim + water.
    stoneRegion(52, 43, 17, 6, 2, 7, 0.03);
    stoneRegion(52, 37, 16, 3, 2, 27, 0.18);
    waterRegion(52, 40, 13, 3, 2, 0);

    // Carved finial (a simple rounded knob).
    stoneRegion(52, 29, 6, 8, 2, 9, 0.07);

    // --- Water animation ---------------------------------------------------
    // Finial jet: a small shimmering spout at the very top.
    px(51, 21, water(4));
    px(52, 21, water(4));
    const jetH = 2 + (frame % 3);
    for (let i = 0; i < jetH; i += 1) {
      px(51 + ((i + frame) % 2), 20 - i, water(3 + (i % 2)));
    }
    px(52, 23, water(3));

    // Upper-bowl overflow highlight drifting across the water surface.
    px(40 + ((frame * 3) % 24), 40, water(4));

    // Falling streams from the upper bowl to the lower basin. Each has its own
    // phase and length so they never move in lockstep. A faint continuous core
    // reads as unbroken flow; brighter beads travel down to sell the motion.
    const streams = [
      { x: 37, ph: 0, len: 31 },
      { x: 44, ph: 3, len: 28 },
      { x: 60, ph: 5, len: 30 },
      { x: 67, ph: 2, len: 27 },
    ] as const;
    const topY = 41;
    for (const s of streams) {
      const bottomY = topY + s.len;
      for (let y = topY; y <= bottomY; y += 1) {
        px(s.x, y, water(2)); // continuous falling core
      }
      for (let k = 0; k < 2; k += 1) {
        const by = topY + ((frame * 3 + s.ph * 4 + k * (s.len / 2)) % s.len);
        px(s.x, by, water(4));
        px(s.x, by - 1, water(3));
      }
      // Landing splash + expanding ripple where the stream meets the basin.
      const sp = (frame + s.ph) % 8;
      if (sp < 3) {
        px(s.x - 1, bottomY - 1, water(4));
        px(s.x + 1, bottomY - 1, water(4));
        if (sp < 2) px(s.x, bottomY - 2, water(4));
      }
      ripple(s.x, bottomY + 1, sp, 7, 0.5);
    }

    // Gentle ambient ripples drifting on the lower basin surface.
    ripple(40, 80, frame % 8, 9, 0.35);
    ripple(66, 79, (frame + 4) % 8, 8, 0.3);
  });
  if (!scene.anims.exists("mossvale-fountain-flow")) {
    scene.anims.create({
      key: "mossvale-fountain-flow",
      frames: [0, 1, 2, 3, 4, 5, 6, 7].map((frame) => ({ key: "mossvale-fountain", frame })),
      frameRate: 8,
      repeat: -1,
    });
  }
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

