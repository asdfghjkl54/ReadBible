// Zero-dependency PNG icon generator matching DESIGN.md (Paper Gray + Sapphire Beam + Book glyph)
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

const outDir = path.resolve(__dirname, "..", "icons");
fs.mkdirSync(outDir, { recursive: true });

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePNG(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([sig, chunk("IHDR", ihdr), chunk("IDAT", compressed), chunk("IEND", Buffer.alloc(0))]);
}

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

// Signed distance to rounded box centered at (cx, cy) with half-extents (hx, hy) and radius r
function sdRoundBox(px, py, cx, cy, hx, hy, r) {
  const qx = Math.abs(px - cx) - (hx - r);
  const qy = Math.abs(py - cy) - (hy - r);
  const outDist = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
  const inDist = Math.min(Math.max(qx, qy), 0);
  return outDist + inDist - r;
}

// Distance from point to line segment
function sdSegment(px, py, ax, ay, bx, by) {
  const pax = px - ax, pay = py - ay;
  const bax = bx - ax, bay = by - ay;
  const h = clamp((pax * bax + pay * bay) / (bax * bax + bay * bay || 1), 0, 1);
  return Math.hypot(pax - bax * h, pay - bay * h);
}

function renderIcon(size) {
  const buf = Buffer.alloc(size * size * 4);
  const cx = size * 0.5;
  const cy = size * 0.5;

  // Sapphire rounded square geometry (proportional to 512px reference)
  const s = size / 512;
  const boxHalf = 148 * s;
  const boxRadius = 42 * s;
  const strokeW = 10.5 * s;

  // Minimalist open book segments in 512-space
  const segs = [
    // Center spine
    [256, 204, 256, 326],
    // Left page top, left, bottom
    [180, 194, 256, 212],
    [180, 194, 180, 308],
    [180, 308, 256, 326],
    // Right page top, right, bottom
    [332, 194, 256, 212],
    [332, 194, 332, 308],
    [332, 308, 256, 326]
  ].map((g) => g.map((v) => v * s));

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const px = x + 0.5;
      const py = y + 0.5;

      // Base canvas: Paper Gray #E5E7EB
      let r = 229, g = 231, b = 235;

      // Sapphire Beam rounded square (#00C8FB -> #1A2FF7 vertical)
      const dBox = sdRoundBox(px, py, cx, cy, boxHalf, boxHalf, boxRadius);
      const boxAlpha = clamp(0.5 - dBox, 0, 1);
      if (boxAlpha > 0) {
        const t = clamp((py - (cy - boxHalf)) / (boxHalf * 2), 0, 1);
        const sr = 0 + (26 - 0) * t;
        const sg = 200 + (47 - 200) * t;
        const sb = 251 + (247 - 251) * t;
        r = r * (1 - boxAlpha) + sr * boxAlpha;
        g = g * (1 - boxAlpha) + sg * boxAlpha;
        b = b * (1 - boxAlpha) + sb * boxAlpha;
      }

      // White open book strokes
      let minD = 1e9;
      for (let i = 0; i < segs.length; i++) {
        const seg = segs[i];
        const d = sdSegment(px, py, seg[0], seg[1], seg[2], seg[3]);
        if (d < minD) minD = d;
      }
      const lineAlpha = clamp(0.5 - (minD - strokeW * 0.5), 0, 1) * 0.96;
      if (lineAlpha > 0) {
        r = r * (1 - lineAlpha) + 255 * lineAlpha;
        g = g * (1 - lineAlpha) + 255 * lineAlpha;
        b = b * (1 - lineAlpha) + 255 * lineAlpha;
      }

      const idx = (y * size + x) * 4;
      buf[idx] = Math.round(r);
      buf[idx + 1] = Math.round(g);
      buf[idx + 2] = Math.round(b);
      buf[idx + 3] = 255;
    }
  }
  return encodePNG(size, size, buf);
}

for (const sz of [180, 192, 512]) {
  const png = renderIcon(sz);
  const outPath = path.join(outDir, `icon-${sz}.png`);
  fs.writeFileSync(outPath, png);
  console.log(`Generated ${outPath} (${png.length} bytes)`);
}
