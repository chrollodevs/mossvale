import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync, inflateSync } from "node:zlib";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourcePath = path.join(root, "chatassets", "Gothic Dungeon Wall Tileset.png");
const outDir = path.join(root, "client", "public", "assets", "environments", "ashen-ossuary", "wall-panels");

function decodePng(bytes) {
  let cursor = 8, width = 0, height = 0, depth = 0, type = 0;
  const data = [];
  while (cursor < bytes.length) {
    const length = bytes.readUInt32BE(cursor);
    const chunkType = bytes.toString("ascii", cursor + 4, cursor + 8);
    const chunk = bytes.subarray(cursor + 8, cursor + 8 + length);
    if (chunkType === "IHDR") {
      width = chunk.readUInt32BE(0); height = chunk.readUInt32BE(4); depth = chunk[8]; type = chunk[9];
    } else if (chunkType === "IDAT") data.push(chunk);
    cursor += length + 12;
    if (chunkType === "IEND") break;
  }
  if (depth !== 8 || type !== 6) throw new Error(`Expected RGBA8, received depth=${depth}, type=${type}`);
  const stride = width * 4, packed = inflateSync(Buffer.concat(data)), pixels = Buffer.alloc(stride * height);
  let input = 0;
  for (let y = 0; y < height; y += 1) {
    const filter = packed[input++], row = y * stride;
    for (let x = 0; x < stride; x += 1) {
      const raw = packed[input++], left = x >= 4 ? pixels[row + x - 4] : 0;
      const up = y ? pixels[row - stride + x] : 0;
      const upperLeft = y && x >= 4 ? pixels[row - stride + x - 4] : 0;
      let value = raw;
      if (filter === 1) value += left;
      else if (filter === 2) value += up;
      else if (filter === 3) value += Math.floor((left + up) / 2);
      else if (filter === 4) {
        const estimate = left + up - upperLeft;
        const dl = Math.abs(estimate - left), du = Math.abs(estimate - up), dul = Math.abs(estimate - upperLeft);
        value += dl <= du && dl <= dul ? left : du <= dul ? up : upperLeft;
      } else if (filter !== 0) throw new Error(`Unsupported PNG filter ${filter}`);
      pixels[row + x] = value & 255;
    }
  }
  return { width, height, pixels };
}

function components(image) {
  const { width, height, pixels } = image, seen = new Uint8Array(width * height), queue = new Int32Array(width * height);
  const neighbors = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]], found = [];
  for (let start = 0; start < seen.length; start += 1) {
    if (seen[start] || pixels[start * 4 + 3] < 40) continue;
    let head = 0, tail = 0, minX = start % width, maxX = minX, minY = Math.floor(start / width), maxY = minY;
    queue[tail++] = start; seen[start] = 1;
    while (head < tail) {
      const index = queue[head++], x = index % width, y = Math.floor(index / width);
      minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y);
      for (const [offsetX, offsetY] of neighbors) {
        const nx = x + offsetX, ny = y + offsetY;
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
        const next = ny * width + nx;
        if (seen[next] || pixels[next * 4 + 3] < 40) continue;
        seen[next] = 1; queue[tail++] = next;
      }
    }
    found.push({ x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1, pixels: tail });
  }
  return found.sort((a, b) => a.y - b.y || a.x - b.x);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const chunk = (type, data) => {
    const name = Buffer.from(type), length = Buffer.alloc(4), crc = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    let sum = 0xffffffff;
    for (const byte of Buffer.concat([name, data])) {
      sum ^= byte;
      for (let k = 0; k < 8; k += 1) sum = (sum >>> 1) ^ (sum & 1 ? 0xedb88320 : 0);
    }
    crc.writeUInt32BE((sum ^ 0xffffffff) >>> 0);
    return Buffer.concat([length, name, data, crc]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0); header.writeUInt32BE(height, 4); header[8] = 8; header[9] = 6;
  const rows = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y += 1) rgba.copy(rows, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  return Buffer.concat([signature, chunk("IHDR", header), chunk("IDAT", deflateSync(rows)), chunk("IEND", Buffer.alloc(0))]);
}

function crop(image, bounds, padding = 2) {
  const x = Math.max(0, bounds.x - padding), y = Math.max(0, bounds.y - padding);
  const width = Math.min(image.width - x, bounds.width + padding * 2), height = Math.min(image.height - y, bounds.height + padding * 2);
  const rgba = Buffer.alloc(width * height * 4);
  for (let row = 0; row < height; row += 1) {
    const start = ((y + row) * image.width + x) * 4;
    image.pixels.copy(rgba, row * width * 4, start, start + width * 4);
  }
  return { x, y, width, height, png: encodePng(width, height, rgba) };
}

const source = await readFile(sourcePath), image = decodePng(source);
const panels = components(image).filter((component) => component.pixels > 10_000);
if (panels.length !== 5) throw new Error(`Expected five substantial wall panels; found ${panels.length}: ${JSON.stringify(panels)}`);
await mkdir(outDir, { recursive: true });
const manifest = { source: "chatassets/Gothic Dungeon Wall Tileset.png", sourceSha256: createHash("sha256").update(source).digest("hex"), sourceDimensions: `${image.width}x${image.height}`, alphaThreshold: 40, extraction: "Five alpha-connected wall panels with 2px transparent padding; source artwork is not resized or recolored.", panels: [] };
const extracted = [];
for (const [index, bounds] of panels.entries()) {
  const panel = crop(image, bounds), name = `ossuary-wall-panel-${String(index + 1).padStart(2, "0")}.png`;
  await writeFile(path.join(outDir, name), panel.png);
  extracted.push(decodePng(panel.png));
  manifest.panels.push({ file: name, sourceBounds: [bounds.x, bounds.y, bounds.width, bounds.height], outputDimensions: `${panel.width}x${panel.height}`, opaquePixels: bounds.pixels });
}
// Join the original crops at native pixel size. The four-pixel overlap per join
// consumes only the two-pixel transparent padding on each crop, so opaque
// artwork meets edge-to-edge without modifying any source pixels.
const sequence = [0, 1, 0, 2, 3, 1, 4, 0, 1];
const overlap = 4, stripWidth = sequence.reduce((sum, index, order) => sum + extracted[index].width - (order ? overlap : 0), 0);
const stripHeight = Math.max(...sequence.map((index) => extracted[index].height));
const stripPixels = Buffer.alloc(stripWidth * stripHeight * 4);
let offsetX = 0;
for (const [order, index] of sequence.entries()) {
  const panel = extracted[index], yOffset = stripHeight - panel.height;
  for (let y = 0; y < panel.height; y += 1) {
    const srcStart = y * panel.width * 4;
    const dstStart = ((yOffset + y) * stripWidth + offsetX) * 4;
    for (let x = 0; x < panel.width; x += 1) {
      const sourceOffset = srcStart + x * 4, targetOffset = dstStart + x * 4;
      const sourceAlpha = panel.pixels[sourceOffset + 3];
      if (sourceAlpha === 0) continue;
      const targetAlpha = stripPixels[targetOffset + 3];
      if (targetAlpha === 0 || sourceAlpha === 255) panel.pixels.copy(stripPixels, targetOffset, sourceOffset, sourceOffset + 4);
      else {
        const outAlpha = sourceAlpha + Math.round(targetAlpha * (255 - sourceAlpha) / 255);
        for (let channel = 0; channel < 3; channel += 1) stripPixels[targetOffset + channel] = Math.round((panel.pixels[sourceOffset + channel] * sourceAlpha + stripPixels[targetOffset + channel] * targetAlpha * (255 - sourceAlpha) / 255) / outAlpha);
        stripPixels[targetOffset + 3] = outAlpha;
      }
    }
  }
  offsetX += panel.width - (order ? overlap : 0);
}
const stripName = "north-wall-strip.png";
await writeFile(path.join(outDir, stripName), encodePng(stripWidth, stripHeight, stripPixels));
manifest.composite = { file: stripName, sequence: sequence.map((index) => `ossuary-wall-panel-${String(index + 1).padStart(2, "0")}.png`), dimensions: `${stripWidth}x${stripHeight}`, sourcePixelScale: 1, joins: "4px overlap uses transparent extraction padding only; source artwork pixels remain unscaled and unaltered.", runtimeScale: 0.35 };
await writeFile(path.join(outDir, "asset-manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
console.log(JSON.stringify(manifest, null, 2));
