import Phaser from "phaser";

type Img = HTMLImageElement | HTMLCanvasElement;

function getImg(scene: Phaser.Scene, key: string): Img | null {
  if (!scene.textures.exists(key)) {
    return null;
  }
  const src = scene.textures.get(key).getSourceImage();
  return src instanceof HTMLImageElement || src instanceof HTMLCanvasElement
    ? src
    : null;
}

function buildPackTexture(
  scene: Phaser.Scene,
  key: string,
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, walls: Img, roofs: Img, props: Img) => void,
): void {
  if (scene.textures.exists(key)) {
    return;
  }
  const walls = getImg(scene, "pack-building-walls");
  const roofs = getImg(scene, "pack-building-roofs");
  const props = getImg(scene, "pack-building-props");
  if (walls === null || roofs === null || props === null) {
    return;
  }

  const tex = scene.textures.createCanvas(key, width, height);
  if (tex === null) {
    return;
  }
  const ctx = tex.getContext();
  ctx.imageSmoothingEnabled = false;
  draw(ctx, walls, roofs, props);
  tex.refresh();
}

/**
 * Fills a complete solid wall silhouette (including the triangular gable behind a peaked roof)
 * so zero background grass or terrain ever shows through roof cutouts.
 */
function fillSolidGableBuilding(
  ctx: CanvasRenderingContext2D,
  walls: Img,
  wallSrcX: number,
  wallSrcY: number,
  leftX: number,
  rightX: number,
  peakY: number,
  eaveY: number,
  bottomY: number,
  plinthColor = "#3d3935",
): void {
  const width = rightX - leftX;
  const centerX = leftX + width / 2;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(centerX, peakY);
  ctx.lineTo(rightX, eaveY);
  ctx.lineTo(rightX, bottomY);
  ctx.lineTo(leftX, bottomY);
  ctx.lineTo(leftX, eaveY);
  ctx.closePath();
  ctx.clip();

  // Solid base fill so even a single transparent border pixel in Walls.png cannot leak
  ctx.fillStyle = "#4a3c31";
  ctx.fillRect(leftX, peakY, width, bottomY - peakY);

  // Tile 48x48 wall blocks across the entire clipped gable + wall height
  for (let wy = bottomY - 48; wy >= peakY - 48; wy -= 44) {
    for (let wx = leftX; wx < rightX; wx += 48) {
      const drawW = Math.min(48, rightX - wx);
      ctx.drawImage(walls, wallSrcX, wallSrcY, drawW, 48, wx, wy, drawW, 48);
    }
  }

  // Crisp left/right timber corner posts so side walls are cleanly framed
  ctx.fillStyle = "#2b1f18";
  ctx.fillRect(leftX, eaveY, 2, bottomY - eaveY);
  ctx.fillRect(rightX - 2, eaveY, 2, bottomY - eaveY);
  ctx.fillStyle = "#5c4232";
  ctx.fillRect(leftX + 2, eaveY, 2, bottomY - eaveY);
  ctx.fillRect(rightX - 4, eaveY, 2, bottomY - eaveY);

  // Ground-contact stone/timber foundation plinth
  ctx.fillStyle = plinthColor;
  ctx.fillRect(leftX, bottomY - 4, width, 4);
  ctx.fillStyle = "#262320";
  ctx.fillRect(leftX, bottomY - 1, width, 1);
  ctx.restore();
}

function drawGroundShadow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  ctx.fillStyle = "rgba(18, 28, 22, 0.34)";
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = "rgba(18, 28, 22, 0.16)";
  ctx.fillRect(x - 2, y + 2, w + 4, h - 2);
}

function drawRecoloredRoof(
  ctx: CanvasRenderingContext2D,
  roofs: Img,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  dx: number,
  dy: number,
  mode: "slate-blue" | "terracotta",
): void {
  ctx.drawImage(roofs, sx, sy, sw, sh, dx, dy, sw, sh);
  const roofData = ctx.getImageData(dx, dy, sw, sh);
  const d = roofData.data;
  for (let i = 0; i < d.length; i += 4) {
    if ((d[i + 3] ?? 0) === 0) continue;
    const r = d[i] ?? 0;
    const g = d[i + 1] ?? 0;
    const b = d[i + 2] ?? 0;
    if (g > r + 12) {
      if (mode === "slate-blue") {
        d[i] = Math.round(r * 1.1 + 18);
        d[i + 1] = Math.round(g * 0.72);
        d[i + 2] = Math.min(255, Math.round(b * 1.35 + 24));
      } else {
        // Warm terracotta/crimson shingles for Briarwood Inn
        d[i] = Math.min(255, Math.round(g * 1.18 + 26));
        d[i + 1] = Math.round(g * 0.56 + 12);
        d[i + 2] = Math.round(b * 0.52 + 12);
      }
    }
  }
  ctx.putImageData(roofData, dx, dy);
}

export function createPackBuildingTextures(scene: Phaser.Scene): void {
  // 1. The Crooked Lantern Tavern (196x156) — 2-story hall + solid side kitchen wing
  buildPackTexture(scene, "pack-tavern", 196, 156, (ctx, walls, roofs, props) => {
    drawGroundShadow(ctx, 12, 142, 172, 11);

    // Side kitchen wing (solid vertical timber wall + full gable fill)
    fillSolidGableBuilding(ctx, walls, 192, 96, 134, 184, 58, 92, 146, "#423934");
    ctx.drawImage(roofs, 68, 22, 58, 70, 130, 48, 58, 70);
    ctx.drawImage(props, 101, 100, 22, 22, 148, 112, 22, 22);

    // Main hall: full 2-story solid wall + triangular gable fill
    fillSolidGableBuilding(ctx, walls, 288, 96, 16, 138, 16, 62, 146, "#48423d");
    // Ground-floor brick+plaster band
    ctx.drawImage(walls, 384, 96, 48, 48, 16, 98, 48, 48);
    ctx.drawImage(walls, 384, 96, 48, 48, 64, 98, 48, 48);
    ctx.drawImage(walls, 384, 96, 26, 48, 112, 98, 26, 48);
    // Mid-story timber beam divider
    ctx.fillStyle = "#3e2b20";
    ctx.fillRect(16, 96, 122, 4);
    ctx.fillStyle = "#6e4d37";
    ctx.fillRect(16, 97, 122, 2);

    // Main green shingled roof (exact 128x86 at 1:1)
    ctx.drawImage(roofs, 128, 6, 128, 86, 13, 12, 128, 86);

    // Stone chimney
    ctx.drawImage(props, 4, 73, 24, 52, 108, 2, 24, 52);

    // Tall arched tavern door + stone step
    ctx.fillStyle = "#6e685f";
    ctx.fillRect(58, 144, 36, 5);
    ctx.drawImage(props, 32, 20, 32, 56, 61, 90, 32, 56);

    // Upper & lower windows
    ctx.drawImage(props, 132, 99, 24, 25, 28, 70, 24, 25);
    ctx.drawImage(props, 132, 99, 24, 25, 102, 70, 24, 25);
    ctx.drawImage(props, 101, 100, 22, 22, 29, 110, 22, 22);
    ctx.drawImage(props, 101, 100, 22, 22, 103, 110, 22, 22);
  });

  // 2. Briarwood Inn / Town Hotel (212x168) — grand 2-story inn with terracotta roof & covered porch
  buildPackTexture(scene, "pack-hotel", 212, 168, (ctx, walls, roofs, props) => {
    drawGroundShadow(ctx, 12, 152, 188, 12);

    // Main 2-story hotel hall (180px wide, solid gable + cream plaster & brick base)
    fillSolidGableBuilding(ctx, walls, 288, 96, 18, 194, 14, 66, 156, "#4b4640");
    // Ground-floor brick+plaster walls across full 176px width
    for (let wx = 18; wx < 194; wx += 48) {
      const w = Math.min(48, 194 - wx);
      ctx.drawImage(walls, 384, 96, w, 48, wx, 108, w, 48);
    }
    // Timber story beam
    ctx.fillStyle = "#3b281d";
    ctx.fillRect(18, 105, 176, 4);
    ctx.fillStyle = "#7a543b";
    ctx.fillRect(18, 106, 176, 2);

    // Twin warm terracotta-shingled roof sections forming a wide grand inn roof
    drawRecoloredRoof(ctx, roofs, 128, 6, 128, 86, 10, 10, "terracotta");
    drawRecoloredRoof(ctx, roofs, 128, 6, 128, 86, 74, 10, "terracotta");

    // Twin stone chimneys
    ctx.drawImage(props, 4, 73, 24, 52, 34, 0, 24, 52);
    ctx.drawImage(props, 4, 73, 24, 52, 154, 0, 24, 52);

    // Upper-floor guest room windows (3 across)
    ctx.drawImage(props, 132, 99, 24, 25, 34, 76, 24, 25);
    ctx.drawImage(props, 132, 99, 24, 25, 94, 76, 24, 25);
    ctx.drawImage(props, 132, 99, 24, 25, 154, 76, 24, 25);

    // Covered front porch canopy + double-framed entrance + stone steps
    ctx.fillStyle = "#6e685f";
    ctx.fillRect(84, 154, 44, 6);
    ctx.drawImage(props, 32, 20, 32, 56, 90, 100, 32, 56);
    // Warm porch awning bar
    ctx.fillStyle = "#4d2f22";
    ctx.fillRect(82, 96, 48, 6);
    ctx.fillStyle = "#9e4b3a";
    ctx.fillRect(84, 97, 44, 4);

    // Ground-floor shuttered windows & lush flowerboxes
    ctx.drawImage(props, 101, 100, 22, 22, 35, 118, 22, 22);
    ctx.drawImage(props, 101, 100, 22, 22, 155, 118, 22, 22);
    ctx.drawImage(props, 50, 154, 28, 17, 32, 140, 28, 17);
    ctx.drawImage(props, 50, 154, 28, 17, 152, 140, 28, 17);
  });

  // 3. Jessie's Cottage (136x134) — complete solid gable structure, slate-blue roof, cream walls
  buildPackTexture(scene, "pack-house-jessie", 136, 134, (ctx, walls, roofs, props) => {
    drawGroundShadow(ctx, 10, 120, 116, 10);

    // Complete solid wall + gable behind roof
    fillSolidGableBuilding(ctx, walls, 288, 96, 12, 124, 14, 74, 126, "#4d463e");

    // Slate-blue shingled roof
    drawRecoloredRoof(ctx, roofs, 128, 6, 128, 86, 4, 6, "slate-blue");

    // Stone chimney
    ctx.drawImage(props, 4, 73, 24, 52, 96, 0, 24, 52);

    // Door, windows & flowerboxes
    ctx.fillStyle = "#706a61";
    ctx.fillRect(51, 124, 34, 4);
    ctx.drawImage(props, 1, 23, 30, 41, 53, 85, 30, 41);
    ctx.drawImage(props, 132, 99, 24, 25, 20, 88, 24, 25);
    ctx.drawImage(props, 132, 99, 24, 25, 92, 88, 24, 25);
    ctx.drawImage(props, 50, 154, 28, 17, 18, 110, 28, 17);
    ctx.drawImage(props, 50, 154, 28, 17, 90, 110, 28, 17);
  });

  // 4. Bram's Smithy House (140x134) — complete solid log-cabin gable + warm brown wood roof
  buildPackTexture(scene, "pack-house-bram", 140, 134, (ctx, walls, roofs, props) => {
    drawGroundShadow(ctx, 10, 120, 120, 10);

    // Complete solid log-cabin wall + gable behind roof
    fillSolidGableBuilding(ctx, walls, 0, 96, 12, 128, 14, 74, 126, "#3b3530");

    // Warm brown wood roof (exact 132x86 at 1:1)
    ctx.drawImage(roofs, 0, 6, 132, 86, 4, 6, 132, 86);

    // Stone chimney + door + grated windows
    ctx.drawImage(props, 4, 73, 24, 52, 18, 0, 24, 52);
    ctx.fillStyle = "#69635b";
    ctx.fillRect(56, 124, 28, 4);
    ctx.drawImage(props, 101, 29, 22, 32, 59, 94, 22, 32);
    ctx.drawImage(props, 101, 100, 22, 22, 24, 92, 22, 22);
    ctx.drawImage(props, 101, 100, 22, 22, 94, 92, 22, 22);
  });

  // 5. Pella's Studio (136x134) — complete solid vertical timber gable + moss-green roof
  buildPackTexture(scene, "pack-house-pella", 136, 134, (ctx, walls, roofs, props) => {
    drawGroundShadow(ctx, 10, 120, 116, 10);

    // Complete solid vertical timber wall + gable behind roof
    fillSolidGableBuilding(ctx, walls, 192, 96, 12, 124, 14, 74, 126, "#3c3732");

    // Solid moss-green roof (exact 128x86 at 1:1)
    ctx.drawImage(roofs, 128, 6, 128, 86, 4, 6, 128, 86);

    // Door, 4-pane windows & flowerbox
    ctx.fillStyle = "#6e685f";
    ctx.fillRect(51, 124, 34, 4);
    ctx.drawImage(props, 1, 23, 30, 41, 53, 85, 30, 41);
    ctx.drawImage(props, 132, 99, 24, 25, 20, 88, 24, 25);
    ctx.drawImage(props, 132, 99, 24, 25, 92, 88, 24, 25);
    ctx.drawImage(props, 50, 154, 28, 17, 18, 110, 28, 17);
  });

  // 6. Central Town Plaza Fountain (64x64) — Pixel Crawler stone-brick basin + Water_tiles pool
  if (!scene.textures.exists("pack-town-fountain")) {
    const floors = getImg(scene, "pack-floors-tiles");
    const water = getImg(scene, "pack-water-tiles");
    const tex = scene.textures.createCanvas("pack-town-fountain", 64, 64);
    if (tex !== null && floors !== null && water !== null) {
      const ctx = tex.getContext();
      ctx.imageSmoothingEnabled = false;

      // Ground contact shadow
      drawGroundShadow(ctx, 8, 52, 48, 8);

      // Outer stone basin clipped to rounded octagon
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(18, 24);
      ctx.lineTo(46, 24);
      ctx.lineTo(56, 32);
      ctx.lineTo(56, 50);
      ctx.lineTo(46, 56);
      ctx.lineTo(18, 56);
      ctx.lineTo(8, 50);
      ctx.lineTo(8, 32);
      ctx.closePath();
      ctx.clip();
      for (let ty = 16; ty < 64; ty += 16) {
        for (let tx = 0; tx < 64; tx += 16) {
          ctx.drawImage(floors, 256, 16, 16, 16, tx, ty, 16, 16);
        }
      }
      ctx.restore();

      // Crisp dark stone outline & sunlit top rim
      ctx.fillStyle = "#2b2a29";
      ctx.fillRect(16, 23, 32, 2);
      ctx.fillRect(16, 55, 32, 2);
      ctx.fillRect(7, 32, 2, 18);
      ctx.fillRect(55, 32, 2, 18);
      ctx.fillStyle = "#969087";
      ctx.fillRect(16, 25, 32, 2);
      ctx.fillRect(10, 32, 6, 2);
      ctx.fillRect(48, 32, 6, 2);

      // Inner water pool from Water_tiles.png
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(18, 28);
      ctx.lineTo(46, 28);
      ctx.lineTo(51, 33);
      ctx.lineTo(51, 44);
      ctx.lineTo(46, 48);
      ctx.lineTo(18, 48);
      ctx.lineTo(13, 44);
      ctx.lineTo(13, 33);
      ctx.closePath();
      ctx.clip();
      for (let ty = 24; ty < 52; ty += 16) {
        for (let tx = 12; tx < 56; tx += 16) {
          ctx.drawImage(water, 16, 112, 16, 16, tx, ty, 16, 16);
        }
      }
      // Subtle rim shadow inside pool
      ctx.fillStyle = "rgba(20, 48, 72, 0.35)";
      ctx.fillRect(13, 28, 38, 3);
      ctx.restore();

      // Central carved stone fountain pedestal & water spout
      ctx.fillStyle = "#2b2a29";
      ctx.fillRect(26, 12, 12, 26);
      ctx.fillStyle = "#7b756c";
      ctx.fillRect(27, 13, 10, 24);
      ctx.fillStyle = "#9e988e";
      ctx.fillRect(25, 11, 14, 4);
      ctx.fillRect(28, 15, 4, 20);
      // Shimmering water crest & droplets
      ctx.fillStyle = "#8fd7f7";
      ctx.fillRect(29, 8, 6, 4);
      ctx.fillRect(24, 15, 3, 6);
      ctx.fillRect(37, 15, 3, 6);
      ctx.fillStyle = "#dcf4ff";
      ctx.fillRect(30, 7, 4, 2);
      ctx.fillRect(22, 36, 5, 1);
      ctx.fillRect(37, 38, 6, 1);

      tex.refresh();
    }
  }
}
