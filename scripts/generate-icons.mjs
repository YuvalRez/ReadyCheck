/**
 * Generates the PWA icon set from the app's brand colours.
 *
 * The glyph is the same crosshair used by the logo: a ring with four ticks.
 * "any" icons keep transparent rounded corners; maskable and Apple icons are
 * full-bleed with the glyph kept inside the launcher's safe zone.
 *
 * Usage: npm run icons
 */
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const OUT_DIR = join(process.cwd(), "public", "icons");

// Matches --color-primary and Tailwind's fuchsia-500 in globals.css.
const GRADIENT_FROM = [124, 108, 255];
const GRADIENT_TO = [217, 70, 239];
const GLYPH = [255, 255, 255];

const CRC_TABLE = new Uint32Array(256);

for (let n = 0; n < 256; n++) {
  let c = n;

  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }

  CRC_TABLE[n] = c >>> 0;
}

function crc32(buffer) {
  let c = 0xffffffff;

  for (const byte of buffer) {
    c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  }

  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);

  const typeBuffer = Buffer.from(type, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])));

  return Buffer.concat([length, typeBuffer, data, crc]);
}

function encodePng(size, rgba) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8; // bit depth
  header[9] = 6; // RGBA
  header[10] = 0; // deflate
  header[11] = 0; // adaptive filtering
  header[12] = 0; // no interlace

  const stride = size * 4;
  const raw = Buffer.alloc((stride + 1) * size);

  for (let y = 0; y < size; y++) {
    // Filter type 0 (none) for every scanline.
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function inRoundedRect(x, y, size, radius) {
  if (x < 0 || y < 0 || x > size || y > size) return false;
  if (radius <= 0) return true;

  const cx = Math.min(Math.max(x, radius), size - radius);
  const cy = Math.min(Math.max(y, radius), size - radius);

  return (x - cx) ** 2 + (y - cy) ** 2 <= radius ** 2;
}

function inGlyph(x, y, size, scale) {
  const unit = (size / 24) * scale;
  const center = size / 2;
  const dx = x - center;
  const dy = y - center;
  const distance = Math.hypot(dx, dy);

  const stroke = 2.4 * unit;
  const half = stroke / 2;
  const ringRadius = 7.2 * unit;
  const tickInner = 7.2 * unit;
  const tickOuter = 11.2 * unit;
  const absDx = Math.abs(dx);
  const absDy = Math.abs(dy);

  // Ring (with stroke) of the crosshair.
  if (Math.abs(distance - ringRadius) <= half) return true;

  // Four ticks that extend outward from the ring.
  if (absDy <= half && absDx >= tickInner && absDx <= tickOuter) {
    return true;
  }

  if (absDx <= half && absDy >= tickInner && absDy <= tickOuter) {
    return true;
  }

  return false;
}

function drawIcon(size, { maskable = false, glyphScale = 0.86 } = {}) {
  const supersample = 4;
  const radius = maskable ? 0 : size * 0.22;
  const rgba = Buffer.alloc(size * size * 4);
  const samples = supersample * supersample;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;

      for (let sy = 0; sy < supersample; sy++) {
        for (let sx = 0; sx < supersample; sx++) {
          const px = x + (sx + 0.5) / supersample;
          const py = y + (sy + 0.5) / supersample;

          if (!inRoundedRect(px, py, size, radius)) continue;

          if (inGlyph(px, py, size, glyphScale)) {
            r += GLYPH[0];
            g += GLYPH[1];
            b += GLYPH[2];
            a += 255;
            continue;
          }

          const t = Math.min(1, (px + py) / (2 * size));
          r += GRADIENT_FROM[0] + (GRADIENT_TO[0] - GRADIENT_FROM[0]) * t;
          g += GRADIENT_FROM[1] + (GRADIENT_TO[1] - GRADIENT_FROM[1]) * t;
          b += GRADIENT_FROM[2] + (GRADIENT_TO[2] - GRADIENT_FROM[2]) * t;
          a += 255;
        }
      }

      const index = (y * size + x) * 4;
      rgba[index] = Math.round(r / samples);
      rgba[index + 1] = Math.round(g / samples);
      rgba[index + 2] = Math.round(b / samples);
      rgba[index + 3] = Math.round(a / samples);
    }
  }

  return encodePng(size, rgba);
}

const icons = [
  { file: "icon-192.png", size: 192, maskable: false },
  { file: "icon-512.png", size: 512, maskable: false },
  { file: "icon-maskable-192.png", size: 192, maskable: true, glyphScale: 0.7 },
  { file: "icon-maskable-512.png", size: 512, maskable: true, glyphScale: 0.7 },
  {
    file: "apple-touch-icon.png",
    size: 180,
    maskable: true,
    glyphScale: 0.76,
  },
];

mkdirSync(OUT_DIR, { recursive: true });

for (const icon of icons) {
  const png = drawIcon(icon.size, {
    maskable: icon.maskable,
    glyphScale: icon.glyphScale ?? 0.86,
  });

  writeFileSync(join(OUT_DIR, icon.file), png);
  console.log(`${icon.file} (${icon.size}x${icon.size}, ${png.length} bytes)`);
}
