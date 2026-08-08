/**
 * Generates the PWA icons — specification 14.
 *
 * Written by hand with zlib instead of pulling in an image library: the icons
 * are flat rectangles, and adding a dependency to draw four of them would break
 * the rule that nothing outside section 3 gets installed.
 *
 * Run with:  node scripts/generate-icons.mjs
 */
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');

/** Accent blue from the design tokens (section 6). */
const BLUE = [0x1d, 0x7e, 0xf2];
const WHITE = [0xff, 0xff, 0xff];

const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

function crc32(buffer) {
  let c = 0xffffffff;
  for (const byte of buffer) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

function png(size, pixels) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8; // bit depth
  header[9] = 2; // colour type: truecolour
  // 10, 11, 12 stay 0: deflate, adaptive filtering, no interlace.

  // One filter byte (0 = None) in front of every scanline.
  const raw = Buffer.alloc(size * (size * 3 + 1));
  let offset = 0;
  for (let y = 0; y < size; y += 1) {
    raw[offset] = 0;
    offset += 1;
    for (let x = 0; x < size; x += 1) {
      const [r, g, b] = pixels(x, y);
      raw[offset] = r;
      raw[offset + 1] = g;
      raw[offset + 2] = b;
      offset += 3;
    }
  }

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/**
 * A barbell on a blue field: bar, two inner plates, two outer plates.
 *
 * `scale` shrinks the glyph so a maskable icon survives Android's circular crop,
 * which can eat everything outside the central 80%.
 */
function barbell(size, scale) {
  const unit = size / 100;
  const inside = (x, y, left, top, width, height) =>
    x >= left * unit && x < (left + width) * unit && y >= top * unit && y < (top + height) * unit;

  return (px, py) => {
    // Work in a centred, scaled coordinate space.
    const x = (px - size / 2) / scale + size / 2;
    const y = (py - size / 2) / scale + size / 2;

    const bar = inside(x, y, 26, 46, 48, 8);
    const innerLeft = inside(x, y, 20, 36, 8, 28);
    const innerRight = inside(x, y, 72, 36, 8, 28);
    const outerLeft = inside(x, y, 12, 42, 8, 16);
    const outerRight = inside(x, y, 80, 42, 8, 16);

    return bar || innerLeft || innerRight || outerLeft || outerRight ? WHITE : BLUE;
  };
}

mkdirSync(OUT, { recursive: true });

const files = [
  ['icon-192.png', 192, 1],
  ['icon-512.png', 512, 1],
  // Maskable: the glyph is pulled in so a circular mask cannot cut the plates off.
  ['icon-maskable-512.png', 512, 0.7],
];

for (const [name, size, scale] of files) {
  writeFileSync(join(OUT, name), png(size, barbell(size, scale)));
  console.log(`${name} (${size}x${size})`);
}
