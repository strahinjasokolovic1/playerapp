import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  crcTable[n] = c >>> 0;
}

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = crcTable[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const typeBuf = Buffer.from(type);
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(crcInput));
  return Buffer.concat([len, typeBuf, data, crc]);
}

function makePng(size) {
  const stride = size * 3 + 1;
  const raw = Buffer.alloc(stride * size);
  const bg = [8, 12, 28];
  const accent = [56, 132, 255];
  const white = [240, 246, 255];

  const inCircle = (x, y, cx, cy, r) => (x - cx) ** 2 + (y - cy) ** 2 <= r ** 2;
  const inTriangle = (x, y, p1, p2, p3) => {
    const sign = (a, b, c) => (a[0] - c[0]) * (b[1] - c[1]) - (b[0] - c[0]) * (a[1] - c[1]);
    const d1 = sign([x, y], p1, p2);
    const d2 = sign([x, y], p2, p3);
    const d3 = sign([x, y], p3, p1);
    const hasNeg = d1 < 0 || d2 < 0 || d3 < 0;
    const hasPos = d1 > 0 || d2 > 0 || d3 > 0;
    return !(hasNeg && hasPos);
  };

  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.42;
  const pad = size * 0.08;
  const p1 = [cx - size * 0.12, cy - size * 0.2];
  const p2 = [cx - size * 0.12, cy + size * 0.2];
  const p3 = [cx + size * 0.24, cy];

  for (let y = 0; y < size; y++) {
    raw[y * stride] = 0;
    for (let x = 0; x < size; x++) {
      let color = bg;
      if (x >= pad && y >= pad && x < size - pad && y < size - pad) {
        color = [12, 18, 42];
      }
      if (inCircle(x + 0.5, y + 0.5, cx, cy, r)) {
        color = accent;
      }
      if (inTriangle(x + 0.5, y + 0.5, p1, p2, p3)) {
        color = white;
      }
      const i = y * stride + 1 + x * 3;
      raw[i] = color[0];
      raw[i + 1] = color[1];
      raw[i + 2] = color[2];
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const idat = zlib.deflateSync(raw, { level: 9 });
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([sig, chunk("IHDR", ihdr), chunk("IDAT", idat), chunk("IEND", Buffer.alloc(0))]);
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(root, "public", "icons");
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, "icon-192.png"), makePng(192));
fs.writeFileSync(path.join(outDir, "icon-512.png"), makePng(512));
console.log("Wrote PWA icons to public/icons");
