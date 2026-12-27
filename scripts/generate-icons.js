import fs from 'fs';
import path from 'path';
import zlib from 'zlib';

// Helper: point-in-triangle test for crisp compass polygons
function pointInTriangle(px, py, ax, ay, bx, by, cx, cy) {
  const v0x = cx - ax;
  const v0y = cy - ay;
  const v1x = bx - ax;
  const v1y = by - ay;
  const v2x = px - ax;
  const v2y = py - ay;

  const dot00 = v0x * v0x + v0y * v0y;
  const dot01 = v0x * v1x + v0y * v1y;
  const dot02 = v0x * v2x + v0y * v2y;
  const dot11 = v1x * v1x + v1y * v1y;
  const dot12 = v1x * v2x + v1y * v2y;

  const invDenom = 1 / (dot00 * dot11 - dot01 * dot01);
  const u = (dot11 * dot02 - dot01 * dot12) * invDenom;
  const v = (dot00 * dot12 - dot01 * dot02) * invDenom;

  return u >= 0 && v >= 0 && u + v <= 1;
}

function blend(dst, r, g, b, a) {
  const alpha = Math.max(0, Math.min(1, a));
  const inv = 1 - alpha;
  dst[0] = dst[0] * inv + r * alpha;
  dst[1] = dst[1] * inv + g * alpha;
  dst[2] = dst[2] * inv + b * alpha;
}

function roundedRectAlpha(px, py, size, radius) {
  const half = size / 2;
  const qx = Math.abs(px - half) - (half - radius);
  const qy = Math.abs(py - half) - (half - radius);
  const outside = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
  const inside = Math.min(Math.max(qx, qy), 0);
  const sdf = outside + inside - radius;
  return Math.max(0, Math.min(1, 0.5 - sdf));
}

function sampleIconPixel(nx, ny, isMaskable, out) {
  // nx, ny in [0, 1]
  const bgDist = Math.hypot(nx - 0.5, ny - 0.45) / 0.72;
  const tBg = Math.max(0, Math.min(1, bgDist));

  // Full-bleed radial cyber background (#0f1b38 -> #080d1d -> #060913)
  let r = 15 * (1 - tBg) + 6 * tBg;
  let g = 27 * (1 - tBg) + 9 * tBg;
  let b = 56 * (1 - tBg) + 19 * tBg;

  const col = [r, g, b];

  // Transform into 512x512 icon space; maskable icons keep artwork inside central ~70% safe zone (15% margin each side)
  const scale = isMaskable ? 0.72 : 0.94;
  const x = (nx - 0.5) / scale * 512 + 256;
  const y = (ny - 0.5) / scale * 512 + 256;
  const dx = x - 256;
  const dy = y - 256;
  const dist = Math.hypot(dx, dy);
  const angle = Math.atan2(dy, dx); // -PI..PI

  // Radar sweep sector (top-right ~50 degrees)
  if (dist < 160 && dist > 22) {
    const aNorm = angle + Math.PI / 2; // 0 at North
    if (aNorm >= 0 && aNorm <= 0.88) {
      const fade = 1 - aNorm / 0.88;
      blend(col, 56, 189, 248, 0.22 * fade);
    }
  }

  // Outer solid tactical ring r=196
  if (Math.abs(dist - 196) < 4) {
    blend(col, 30, 41, 59, 1);
  }

  // Dashed cyan/indigo ring r=160
  if (Math.abs(dist - 160) < 2.6) {
    const seg = ((angle + Math.PI) / (Math.PI * 2)) * 42;
    if (seg - Math.floor(seg) < 0.62) {
      const mix = (Math.sin(angle) + 1) * 0.5;
      blend(col, 56 * (1 - mix) + 129 * mix, 189 * (1 - mix) + 140 * mix, 248, 0.9);
    }
  }

  // Inner concentric rings r=112, r=68
  if (Math.abs(dist - 112) < 1.8) {
    blend(col, 56, 189, 248, 0.48);
  }
  if (Math.abs(dist - 68) < 1.5) {
    blend(col, 129, 140, 248, 0.55);
  }

  // Crosshair lines
  if ((Math.abs(dx) < 1.8 && Math.abs(dy) < 200) || (Math.abs(dy) < 1.8 && Math.abs(dx) < 200)) {
    blend(col, 56, 189, 248, 0.36);
  }

  // Cardinal ticks
  if (pointInTriangle(x, y, 256, 62, 242, 98, 270, 98)) {
    blend(col, 56, 189, 248, 1);
  } else if (pointInTriangle(x, y, 256, 450, 242, 414, 270, 414)) {
    blend(col, 100, 116, 139, 1);
  } else if (pointInTriangle(x, y, 62, 256, 98, 242, 98, 270)) {
    blend(col, 100, 116, 139, 1);
  } else if (pointInTriangle(x, y, 450, 256, 414, 242, 414, 270)) {
    blend(col, 100, 116, 139, 1);
  }

  // Ambient glow behind diamond prism
  if (dist < 165) {
    const glow = Math.pow(Math.max(0, 1 - dist / 165), 2.4) * 0.25;
    blend(col, 56, 189, 248, glow);
  }

  // Hero Geo-Diamond Prism Needle
  if (pointInTriangle(x, y, 256, 104, 328, 256, 256, 216)) {
    const t = Math.max(0, Math.min(1, (y - 104) / 152));
    const nr = 56 * (1 - t) + 192 * t;
    const ng = 189 * (1 - t) + 132 * t;
    const nb = 248 * (1 - t) + 252 * t;
    blend(col, nr, ng, nb, 1);
  } else if (pointInTriangle(x, y, 256, 104, 184, 256, 256, 216)) {
    const t = Math.max(0, Math.min(1, (y - 104) / 152));
    const nr = 125 * (1 - t) + 2 * t;
    const ng = 211 * (1 - t) + 132 * t;
    const nb = 252 * (1 - t) + 199 * t;
    blend(col, nr, ng, nb, 1);
  } else if (pointInTriangle(x, y, 256, 408, 328, 256, 256, 296)) {
    blend(col, 71, 85, 105, 1);
  } else if (pointInTriangle(x, y, 256, 408, 184, 256, 256, 296)) {
    blend(col, 51, 65, 85, 1);
  }

  // Glowing Sensor Core
  if (dist < 26) {
    if (dist > 20) {
      blend(col, 56, 189, 248, 1);
    } else if (dist > 11) {
      blend(col, 6, 9, 19, 1);
    } else {
      blend(col, 125, 211, 252, 1);
    }
  }

  let alpha = 255;
  if (!isMaskable) {
    // Full-bleed square for iOS apple-touch-icon/any compatibility avoids black corners on iOS,
    // while Android browsers apply their own shape mask cleanly.
    alpha = 255;
  }

  out[0] = Math.round(Math.max(0, Math.min(255, col[0])));
  out[1] = Math.round(Math.max(0, Math.min(255, col[1])));
  out[2] = Math.round(Math.max(0, Math.min(255, col[2])));
  out[3] = alpha;
}

const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  crcTable[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function createChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function createPng(size, { isMaskable = false, rounded = false } = {}) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdrData = Buffer.alloc(13);
  ihdrData.writeUInt32BE(size, 0);
  ihdrData.writeUInt32BE(size, 4);
  ihdrData[8] = 8; // bit depth
  ihdrData[9] = 6; // RGBA
  const ihdrChunk = createChunk('IHDR', ihdrData);

  const rowStride = size * 4;
  const rawScanlines = Buffer.alloc((rowStride + 1) * size);

  // 2x2 supersampling for crisp anti-aliased edges
  const ss = 2;
  const tmp = [0, 0, 0, 255];
  let offset = 0;

  for (let y = 0; y < size; y++) {
    rawScanlines[offset++] = 0;
    for (let x = 0; x < size; x++) {
      let ar = 0;
      let ag = 0;
      let ab = 0;
      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const nx = (x + (sx + 0.5) / ss) / size;
          const ny = (y + (sy + 0.5) / ss) / size;
          sampleIconPixel(nx, ny, isMaskable, tmp);
          ar += tmp[0];
          ag += tmp[1];
          ab += tmp[2];
        }
      }
      const div = ss * ss;
      let a = 255;
      if (rounded) {
        a = Math.round(roundedRectAlpha(x + 0.5, y + 0.5, size, size * 0.21) * 255);
      }
      rawScanlines[offset++] = Math.round(ar / div);
      rawScanlines[offset++] = Math.round(ag / div);
      rawScanlines[offset++] = Math.round(ab / div);
      rawScanlines[offset++] = a;
    }
  }

  const idatChunk = createChunk('IDAT', zlib.deflateSync(rawScanlines, { level: 9 }));
  const iendChunk = createChunk('IEND', Buffer.alloc(0));
  return Buffer.concat([signature, ihdrChunk, idatChunk, iendChunk]);
}

// Wrap a PNG buffer into a valid ICO container
function createIcoFromPng(pngBuf, size) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: icon
  header.writeUInt16LE(1, 4); // count: 1

  const entry = Buffer.alloc(16);
  entry[0] = size >= 256 ? 0 : size;
  entry[1] = size >= 256 ? 0 : size;
  entry[2] = 0;
  entry[3] = 0;
  entry.writeUInt16LE(1, 4); // color planes
  entry.writeUInt16LE(32, 6); // bpp
  entry.writeUInt32LE(pngBuf.length, 8);
  entry.writeUInt32LE(22, 12); // offset

  return Buffer.concat([header, entry, pngBuf]);
}

const pubDir = path.resolve('public');
if (!fs.existsSync(pubDir)) fs.mkdirSync(pubDir, { recursive: true });

fs.writeFileSync(path.join(pubDir, 'pwa-192x192.png'), createPng(192, { isMaskable: false, rounded: true }));
fs.writeFileSync(path.join(pubDir, 'pwa-512x512.png'), createPng(512, { isMaskable: false, rounded: true }));
fs.writeFileSync(path.join(pubDir, 'pwa-maskable-192x192.png'), createPng(192, { isMaskable: true, rounded: false }));
fs.writeFileSync(path.join(pubDir, 'pwa-maskable-512x512.png'), createPng(512, { isMaskable: true, rounded: false }));
fs.writeFileSync(path.join(pubDir, 'apple-touch-icon.png'), createPng(180, { isMaskable: true, rounded: false }));
const favPng = createPng(48, { isMaskable: false, rounded: true });
fs.writeFileSync(path.join(pubDir, 'favicon.ico'), createIcoFromPng(favPng, 48));

console.log('Successfully generated anti-aliased GeoHunter PWA icons and favicon.ico!');
