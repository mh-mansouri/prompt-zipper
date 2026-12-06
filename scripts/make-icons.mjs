/**
 * Draws the extension icon (two arrows squeezing a line of text) and writes the PNG sizes Chrome
 * needs, plus the Claude plugin icon. No dependencies. Usage: node scripts/make-icons.mjs
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { crc32, deflateSync } from 'node:zlib';

const OUT = join(import.meta.dirname, '../src/extension/public/icons');
const BLUE = [47, 111, 237];
const WHITE = [255, 255, 255];

/** All shapes use coordinates from 0 to 1. */
function inRoundedSquare(x, y, radius) {
  const dx = Math.max(Math.abs(x - 0.5) - (0.5 - radius), 0);
  const dy = Math.max(Math.abs(y - 0.5) - (0.5 - radius), 0);
  return Math.hypot(dx, dy) <= radius;
}

function nearSegment(x, y, [ax, ay, bx, by], width) {
  const t = ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2);
  const c = Math.min(1, Math.max(0, t));
  return Math.hypot(x - (ax + c * (bx - ax)), y - (ay + c * (by - ay))) <= width / 2;
}

const STROKES = [
  [0.16, 0.28, 0.36, 0.5],
  [0.36, 0.5, 0.16, 0.72],
  [0.84, 0.28, 0.64, 0.5],
  [0.64, 0.5, 0.84, 0.72],
  [0.5, 0.28, 0.5, 0.72],
];

function colorAt(x, y) {
  if (!inRoundedSquare(x, y, 0.22)) return [0, 0, 0, 0];
  return [...(STROKES.some((s) => nearSegment(x, y, s, 0.11)) ? WHITE : BLUE), 255];
}

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
}

function png(size) {
  const samples = 8;
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const sum = [0, 0, 0, 0];
      for (let i = 0; i < samples * samples; i++) {
        const x = (px + ((i % samples) + 0.5) / samples) / size;
        const y = (py + (Math.floor(i / samples) + 0.5) / samples) / size;
        const [r, g, b, a] = colorAt(x, y);
        sum[0] += r * a;
        sum[1] += g * a;
        sum[2] += b * a;
        sum[3] += a;
      }
      const o = py * (size * 4 + 1) + 1 + px * 4;
      for (let c = 0; c < 3; c++) raw[o + c] = sum[3] ? Math.round(sum[c] / sum[3]) : 0;
      raw[o + 3] = Math.round(sum[3] / (samples * samples));
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 6, 0, 0, 0], 8); // 8 bits per channel, RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

for (const size of [16, 32, 48, 128]) writeFileSync(join(OUT, `icon${size}.png`), png(size));
// The Claude plugin directory wants a square PNG of 512 px or more for its listing.
writeFileSync(join(import.meta.dirname, '../.claude-plugin/icon.png'), png(512));
