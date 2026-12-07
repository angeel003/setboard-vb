import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePNG(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0;
    rgba.copy(raw, y * stride + 1, y * width * 4, (y + 1) * width * 4);
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    chunk('IHDR', ihdr),
    chunk('IDAT', compressed),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function drawRoundedIcon(size) {
  const buf = Buffer.alloc(size * size * 4);
  const s = (v) => (v / 512) * size;

  const fillPixel = (x, y, r, g, b, a = 255) => {
    const idx = (y * size + x) * 4;
    buf[idx] = r;
    buf[idx + 1] = g;
    buf[idx + 2] = b;
    buf[idx + 3] = a;
  };

  const inRoundedRect = (x, y, rx, ry, rw, rh, rad) => {
    if (x < rx || x > rx + rw || y < ry || y > ry + rh) return false;
    const cx = Math.max(rx + rad, Math.min(x, rx + rw - rad));
    const cy = Math.max(ry + rad, Math.min(y, ry + rh - rad));
    const dx = x - cx;
    const dy = y - cy;
    return dx * dx + dy * dy <= rad * rad;
  };

  const dist = (x, y, cx, cy) => Math.hypot(x - cx, y - cy);

  const dots = [
    [164, 194, false],
    [256, 194, false],
    [348, 194, false],
    [164, 326, false],
    [256, 326, false],
    [348, 326, true],
  ].map(([cx, cy, accent]) => [s(cx), s(cy), s(accent ? 28 : 24), accent]);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Background #0f172a -> #1e293b subtle gradient
      const t = (x + y) / (2 * size);
      let r = Math.round(15 + t * 15);
      let g = Math.round(23 + t * 18);
      let b = Math.round(42 + t * 17);

      // Outer rounded court border white
      if (inRoundedRect(x, y, s(86), s(96), s(340), s(320), s(28))) {
        r = 248;
        g = 250;
        b = 252;
      }
      // Inner court amber gradient
      if (inRoundedRect(x, y, s(98), s(108), s(316), s(296), s(18))) {
        const ct = (y - s(108)) / s(296);
        r = Math.round(217 + ct * 28);
        g = Math.round(119 + ct * 39);
        b = Math.round(6 + ct * 5);
      }
      // Top net line
      if (x >= s(98) && x <= s(414) && Math.abs(y - s(148)) <= s(6)) {
        r = 248;
        g = 250;
        b = 252;
      }
      // 3m dashed attack line
      if (x >= s(98) && x <= s(414) && Math.abs(y - s(236)) <= s(3)) {
        if (Math.floor((x - s(98)) / s(24)) % 2 === 0) {
          r = 254;
          g = 243;
          b = 199;
        }
      }

      // Player circles
      for (const [cx, cy, rad, accent] of dots) {
        const d = dist(x, y, cx, cy);
        if (d <= rad + s(6)) {
          if (d <= rad) {
            if (accent) {
              r = 16;
              g = 185;
              b = 129;
            } else {
              r = 15;
              g = 23;
              b = 42;
            }
          } else {
            r = 255;
            g = 255;
            b = 255;
          }
        }
      }

      fillPixel(x, y, r, g, b, 255);
    }
  }

  return encodePNG(size, size, buf);
}

const publicDir = path.resolve('public');
fs.mkdirSync(publicDir, { recursive: true });
fs.writeFileSync(path.join(publicDir, 'icon-192.png'), drawRoundedIcon(192));
fs.writeFileSync(path.join(publicDir, 'icon-512.png'), drawRoundedIcon(512));
fs.writeFileSync(path.join(publicDir, 'apple-touch-icon.png'), drawRoundedIcon(180));
console.log('Generated PWA PNG icons in public/');
