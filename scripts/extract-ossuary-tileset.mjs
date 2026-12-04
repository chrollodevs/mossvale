import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync, inflateSync } from "node:zlib";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourcePath = path.join(projectRoot, "chatassets", "a_clean_high_resolution_pixel_art_tileset_image_o.png");
const outputRoot = path.join(projectRoot, "client", "public", "assets", "environments", "ashen-ossuary");

function decodePng(file) {
  const bytes = file;
  let cursor = 8;
  let width = 0, height = 0, bitDepth = 0, colorType = 0;
  const compressed = [];
  while (cursor < bytes.length) {
    const length = bytes.readUInt32BE(cursor);
    const type = bytes.toString("ascii", cursor + 4, cursor + 8);
    const data = bytes.subarray(cursor + 8, cursor + 8 + length);
    if (type === "IHDR") {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
    } else if (type === "IDAT") compressed.push(data);
    cursor += length + 12;
    if (type === "IEND") break;
  }
  const channels = colorType === 6 ? 4 : colorType === 2 ? 3 : 0;
  if (bitDepth !== 8 || channels !== 4) {
    throw new Error(`Expected an 8-bit RGBA PNG; received depth=${bitDepth}, type=${colorType}.`);
  }
  const stride = width * channels;
  const packed = inflateSync(Buffer.concat(compressed));
  const pixels = Buffer.alloc(stride * height);
  let input = 0;
  for (let y = 0; y < height; y += 1) {
    const filter = packed[input++];
    const row = y * stride;
    for (let x = 0; x < stride; x += 1) {
      const raw = packed[input++];
      const left = x >= channels ? pixels[row + x - channels] : 0;
      const up = y > 0 ? pixels[row - stride + x] : 0;
      const upperLeft = y > 0 && x >= channels ? pixels[row - stride + x - channels] : 0;
      let value = raw;
      if (filter === 1) value += left;
      else if (filter === 2) value += up;
      else if (filter === 3) value += Math.floor((left + up) / 2);
      else if (filter === 4) {
        const estimate = left + up - upperLeft;
        const leftDistance = Math.abs(estimate - left);
        const upDistance = Math.abs(estimate - up);
        const upperLeftDistance = Math.abs(estimate - upperLeft);
        value += leftDistance <= upDistance && leftDistance <= upperLeftDistance
          ? left : upDistance <= upperLeftDistance ? up : upperLeft;
      } else if (filter !== 0) throw new Error(`Unsupported PNG filter ${filter}.`);
      pixels[row + x] = value & 0xff;
    }
  }
  return { width, height, pixels, channels };
}

function components(image) {
  const { width, height, pixels, channels } = image;
  const seen = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  const dx = [-1, 0, 1, -1, 1, -1, 0, 1];
  const dy = [-1, -1, -1, 0, 0, 1, 1, 1];
  const found = [];
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const start = y * width + x;
      if (seen[start]) continue;
      if (pixels[start * channels + 3] < 40) { seen[start] = 1; continue; }
      let head = 0, tail = 0;
      let minX = x, maxX = x, minY = y, maxY = y;
      queue[tail++] = start;
      seen[start] = 1;
      while (head < tail) {
        const index = queue[head++];
        const px = index % width;
        const py = Math.floor(index / width);
        minX = Math.min(minX, px); maxX = Math.max(maxX, px);
        minY = Math.min(minY, py); maxY = Math.max(maxY, py);
        for (let n = 0; n < dx.length; n += 1) {
          const nx = px + dx[n], ny = py + dy[n];
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
          const neighbor = ny * width + nx;
          if (seen[neighbor]) continue;
          seen[neighbor] = 1;
          if (pixels[neighbor * channels + 3] >= 40) queue[tail++] = neighbor;
        }
      }
      if (tail >= 300) found.push({ x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1, pixels: tail });
    }
  }
  return found.sort((a, b) => a.y - b.y || a.x - b.x);
}

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const value of buffer) {
    crc ^= value;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const result = Buffer.alloc(data.length + 12);
  result.writeUInt32BE(data.length, 0);
  result.write(type, 4, "ascii");
  data.copy(result, 8);
  result.writeUInt32BE(crc32(result.subarray(4, 8 + data.length)), 8 + data.length);
  return result;
}

function encodePng(width, height, rgba) {
  const scanlines = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const target = y * (width * 4 + 1);
    scanlines[target] = 0;
    rgba.copy(scanlines, target + 1, y * width * 4, (y + 1) * width * 4);
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(scanlines)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function classify(item) {
  if (item.y < 410) {
    if (item.y >= 280 && item.x >= 1200) return "ritual-inlays";
    return "floor-panels";
  }
  if (item.y >= 420 && item.y < 550 && item.x < 560) return "floor-panels";
  if (item.y >= 770 && item.width > 180) return "arena-platforms";
  if (item.y >= 770) return "loose-rubble";
  return "architecture-modules";
}

function crop(image, item, padding = 2) {
  const x = Math.max(0, item.x - padding), y = Math.max(0, item.y - padding);
  const width = Math.min(image.width - x, item.width + padding * 2);
  const height = Math.min(image.height - y, item.height + padding * 2);
  const rgba = Buffer.alloc(width * height * 4);
  for (let row = 0; row < height; row += 1) {
    const source = ((y + row) * image.width + x) * 4;
    image.pixels.copy(rgba, row * width * 4, source, source + width * 4);
  }
  return { x, y, width, height, png: encodePng(width, height, rgba) };
}

function resizeNearest(source, width, height) {
  const pixels = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    const sourceY = Math.floor(y * source.height / height);
    for (let x = 0; x < width; x += 1) {
      const sourceX = Math.floor(x * source.width / width);
      const sourceOffset = (sourceY * source.width + sourceX) * 4;
      const targetOffset = (y * width + x) * 4;
      source.pixels.copy(pixels, targetOffset, sourceOffset, sourceOffset + 4);
    }
  }
  return { width, height, pixels, png: encodePng(width, height, pixels) };
}

function cropPixels(source, x, y, width, height) {
  const pixels = Buffer.alloc(width * height * 4);
  for (let row = 0; row < height; row += 1) {
    const sourceOffset = ((y + row) * source.width + x) * 4;
    source.pixels.copy(pixels, row * width * 4, sourceOffset, sourceOffset + width * 4);
  }
  return { width, height, pixels };
}

const source = await readFile(sourcePath);
const image = decodePng(source);
const parts = components(image);
const tileRoles = [
  { name: "square-stone-main.png", sourceBounds: [18, 17, 130, 127], sourcePanel: 5 },
  { name: "square-stone-alt.png", sourceBounds: [157, 17, 121, 127], sourcePanel: 6 },
];
const counters = new Map();
const manifest = {
  source: "chatassets/a_clean_high_resolution_pixel_art_tileset_image_o.png",
  sourceSha256: createHash("sha256").update(source).digest("hex"),
  sourceDimensions: `${image.width}x${image.height}`,
  background: "Source already has alpha transparency; extracted crops retain original RGBA pixels.",
  extraction: "8-connected alpha components at alpha >= 40, 2px transparent padding, no resampling or recoloring.",
  assets: [],
};
for (const item of parts) {
  const group = classify(item);
  const index = (counters.get(group) ?? 0) + 1;
  counters.set(group, index);
  const name = group === "ritual-inlays" ? `inlay-${String(index).padStart(2, "0")}.png` : `${group.replace(/s$/, "")}-${String(index).padStart(2, "0")}.png`;
  const cropData = crop(image, item);
  const destination = path.join(outputRoot, group, name);
  await mkdir(path.dirname(destination), { recursive: true });
  await writeFile(destination, cropData.png);
  manifest.assets.push({ file: path.relative(outputRoot, destination).replaceAll("\\", "/"), sourceBounds: [item.x, item.y, item.width, item.height], outputDimensions: `${cropData.width}x${cropData.height}`, componentPixels: item.pixels });
}
for (const role of tileRoles) {
  const [x, y, width, height] = role.sourceBounds;
  const item = { x, y, width, height };
  const extracted = crop(image, item, 0);
  const destination = path.join(outputRoot, "floor-panels", role.name);
  await mkdir(path.dirname(destination), { recursive: true });
  await writeFile(destination, extracted.png);
  manifest.assets.push({ file: `floor-panels/${role.name}`, sourceBounds: role.sourceBounds, outputDimensions: `${width}x${height}`, sourcePanel: role.sourcePanel, role: "square-stone repeating floor" });
  const fullCrop = decodePng(extracted.png);
  const trim = 6;
  const inner = cropPixels(fullCrop, trim, trim, width - trim * 2, height - trim * 2);
  const half = resizeNearest(inner, Math.floor(inner.width / 2), Math.floor(inner.height / 2));
  const halfName = role.name.replace(/\.png$/, "-half.png");
  const halfDestination = path.join(outputRoot, "floor-panels", halfName);
  await writeFile(halfDestination, half.png);
  manifest.assets.push({ file: `floor-panels/${halfName}`, sourceBounds: role.sourceBounds, sourcePanel: role.sourcePanel, outputDimensions: `${half.width}x${half.height}`, trimmedSourceBounds: [x + trim, y + trim, width - trim * 2, height - trim * 2], resizedFrom: `${inner.width}x${inner.height}`, method: "6px edge trim, nearest-neighbor half-scale", role: "fine repeating square-stone floor" });
}
await writeFile(path.join(outputRoot, "asset-manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`Extracted ${manifest.assets.length} intact asset PNGs into ${outputRoot}.`);
for (const [group, count] of counters) console.log(`${group}: ${count}`);
