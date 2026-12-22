// Zero-dependency PNG icon generator matching DESIGN.md (Paper Gray + Sapphire Beam Cross)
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

function renderIcon(size) {
  const buf = Buffer.alloc(size * size * 4);
  const s = size / 512;

  // Classic balanced Christian Cross centered on Paper Gray (#E5E7EB)
  const cx = 256 * s;
  const vertCy = 256 * s;
  const vertHx = 34 * s;
  const vertHy = 164 * s; // y: 92..420
  const horizCy = 204 * s; // upper-third crossbar
  const horizHx = 124 * s; // x: 132..380
  const horizHy = 34 * s;
  const radius = 16 * s;
  const gradTop = 92 * s;
  const gradSpan = 328 * s;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const px = x + 0.5;
      const py = y + 0.5;

      // Base canvas: Paper Gray #E5E7EB
      let r = 229, g = 231, b = 235;

      // Union of vertical and horizontal rounded bars -> crisp Cross silhouette
      const dVert = sdRoundBox(px, py, cx, vertCy, vertHx, vertHy, radius);
      const dHoriz = sdRoundBox(px, py, cx, horizCy, horizHx, horizHy, radius);
      const dCross = Math.min(dVert, dHoriz);
      const alpha = clamp(0.5 - dCross, 0, 1);

      if (alpha > 0) {
        // Sapphire Beam vertical gradient (#00C8FB -> #1A2FF7)
        const t = clamp((py - gradTop) / gradSpan, 0, 1);
        const sr = 0 + (26 - 0) * t;
        const sg = 200 + (47 - 200) * t;
        const sb = 251 + (247 - 251) * t;
        r = r * (1 - alpha) + sr * alpha;
        g = g * (1 - alpha) + sg * alpha;
        b = b * (1 - alpha) + sb * alpha;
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
