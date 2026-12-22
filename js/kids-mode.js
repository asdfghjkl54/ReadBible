/* ============================================================================
 * ReadBible Kids Mode — 3-Layer Modular Storybook Viewer & Image Asset Manager
 * Strictly follows Kids/docs/readbible-kids.md:
 *   - 0 bytes downloaded in Adult Mode (100% lazy-loaded on demand)
 *   - Single 1:1 masters -> responsive iPhone Portrait (3:4) & iPad Landscape (16:9)
 *   - Browser Canvas 512px WebP + automatic white-bg cutout for Kids Image Manager
 * ============================================================================ */

(function (global) {
  "use strict";

  const KIDS_CARD_SIZE = 512;

  const kidsState = {
    loaded: false,
    loading: false,
    curriculum: null,
    registry: null,
    customAssets: new Map(), // key: "bg:bg_field" -> { key, layer, id, label, dataUrl, bytes, mime, custom: true }
    activeLessonId: "c1-l33",
    managerTab: "bg",        // "bg" | "char" | "prop"
    previewRatio: "portrait", // "portrait" | "landscape"
    sandbox: { bg: "bg_field", char: "char_david_shepherd", prop: "prop_five_stones" }
  };

  function esc(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatKB(bytes) {
    const n = Number(bytes || 0);
    if (!n) return "0 KB";
    if (n < 1024) return `${n} B`;
    return `${(n / 1024).toFixed(1)} KB`;
  }

  function sanitizeSlug(raw, layer) {
    const clean = String(raw || "")
      .trim()
      .toLowerCase()
      .replace(/\.(jpg|jpeg|png|webp|svg)$/i, "")
      .replace(/[^a-z0-9_]+/g, "_")
      .replace(/^_+|_+$/g, "");
    if (!clean) return `${layer}_custom_${Date.now().toString(36)}`;
    const prefix = `${layer}_`;
    return clean.startsWith(prefix) ? clean : `${prefix}${clean}`;
  }

  async function ensureLoaded(backend) {
    if (kidsState.loaded) return kidsState;
    if (kidsState.loading) return kidsState;
    kidsState.loading = true;
    try {
      const [curRes, regRes] = await Promise.all([
        fetch("./Kids/data/curriculum.json"),
        fetch("./Kids/data/asset-registry.json")
      ]);
      kidsState.curriculum = curRes.ok ? await curRes.json() : { courses: [], lessons: [] };
      kidsState.registry = regRes.ok
        ? await regRes.json()
        : { fallbacks: { bg: "bg_field", char: "char_common_child", prop: "prop_lamb" }, bg: [], char: [], prop: [] };

      if (backend && backend.getAllKidsAssets) {
        const rows = await backend.getAllKidsAssets();
        kidsState.customAssets.clear();
        for (const r of rows) {
          kidsState.customAssets.set(r.key, r);
        }
      }
      kidsState.loaded = true;
    } finally {
      kidsState.loading = false;
    }
    return kidsState;
  }

  function getMergedAssets(layer) {
    const builtIn = (kidsState.registry && Array.isArray(kidsState.registry[layer]))
      ? kidsState.registry[layer].map((x) => ({
          key: `${layer}:${x.id}`,
          layer,
          id: x.id,
          label: x.label || x.id,
          url: `./${x.path}`,
          bytes: x.bytes || 0,
          custom: false
        }))
      : [];

    const byId = new Map(builtIn.map((x) => [x.id, x]));
    for (const custom of kidsState.customAssets.values()) {
      if (custom.layer !== layer) continue;
      byId.set(custom.id, {
        key: custom.key,
        layer,
        id: custom.id,
        label: custom.label || custom.id,
        url: custom.dataUrl,
        bytes: custom.bytes || 0,
        mime: custom.mime || "image/webp",
        custom: true
      });
    }
    return Array.from(byId.values());
  }

  function resolveAsset(layer, requestedId, fallbackId) {
    const list = getMergedAssets(layer);
    const exact = list.find((a) => a.id === requestedId);
    if (exact) return { asset: exact, usedFallback: false };
    const fbId = fallbackId || (kidsState.registry && kidsState.registry.fallbacks && kidsState.registry.fallbacks[layer]);
    const fb = list.find((a) => a.id === fbId) || list[0] || null;
    return { asset: fb, usedFallback: true };
  }

  // Browser-side Canvas converter: 512px WebP + optional pure-white flood-fill cutout for characters
  async function processUploadedKidsFile(file, layer, options = {}) {
    const isSvg = /\.svg$/i.test(file.name) || file.type === "image/svg+xml";
    if (layer === "prop" && isSvg) {
      const svgText = await file.text();
      const bytes = new Blob([svgText], { type: "image/svg+xml" }).size;
      const dataUrl = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svgText);
      return { dataUrl, bytes, mime: "image/svg+xml", ext: "svg" };
    }

    const bitmapUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("이미지를 읽을 수 없습니다"));
        el.src = bitmapUrl;
      });

      const canvas = document.createElement("canvas");
      canvas.width = KIDS_CARD_SIZE;
      canvas.height = KIDS_CARD_SIZE;
      const ctx = canvas.getContext("2d");

      // Center-crop to 1:1 square if input isn't square
      const srcMin = Math.min(img.naturalWidth, img.naturalHeight);
      const sx = Math.floor((img.naturalWidth - srcMin) / 2);
      const sy = Math.floor((img.naturalHeight - srcMin) / 2);
      ctx.drawImage(img, sx, sy, srcMin, srcMin, 0, 0, KIDS_CARD_SIZE, KIDS_CARD_SIZE);

      // Optional automatic white background removal (flood-fill from borders) for character cutouts
      if (layer === "char" && options.removeWhiteBg !== false) {
        const imgData = ctx.getImageData(0, 0, KIDS_CARD_SIZE, KIDS_CARD_SIZE);
        const data = imgData.data;
        const w = KIDS_CARD_SIZE;
        const h = KIDS_CARD_SIZE;

        // Skip if image already has transparent pixels
        let hasAlpha = false;
        for (let i = 3; i < data.length; i += 4) {
          if (data[i] < 250) { hasAlpha = true; break; }
        }
        if (!hasAlpha) {
          const vis = new Uint8Array(w * h);
          const qx = new Int16Array(w * h);
          const qy = new Int16Array(w * h);
          let head = 0;
          let tail = 0;
          const push = (x, y) => {
            const idx = y * w + x;
            if (vis[idx]) return;
            vis[idx] = 1;
            qx[tail] = x;
            qy[tail] = y;
            tail++;
          };
          for (let x = 0; x < w; x++) { push(x, 0); push(x, h - 1); }
          for (let y = 0; y < h; y++) { push(0, y); push(w - 1, y); }

          while (head < tail) {
            const x = qx[head];
            const y = qy[head];
            head++;
            const o = (y * w + x) * 4;
            const r = data[o], g = data[o + 1], b = data[o + 2];
            const spread = Math.max(r, g, b) - Math.min(r, g, b);
            if (r >= 236 && g >= 236 && b >= 236 && spread <= 18) {
              data[o + 3] = 0;
              if (x + 1 < w) push(x + 1, y);
              if (x - 1 >= 0) push(x - 1, y);
              if (y + 1 < h) push(x, y + 1);
              if (y - 1 >= 0) push(x, y - 1);
            }
          }
          // Soft 1px feathering along transparent boundary
          for (let y = 1; y < h - 1; y++) {
            for (let x = 1; x < w - 1; x++) {
              const o = (y * w + x) * 4;
              if (data[o + 3] > 0 && data[o] >= 215 && data[o + 1] >= 215 && data[o + 2] >= 215) {
                const touchesZero =
                  data[((y) * w + (x + 1)) * 4 + 3] === 0 ||
                  data[((y) * w + (x - 1)) * 4 + 3] === 0 ||
                  data[((y + 1) * w + x) * 4 + 3] === 0 ||
                  data[((y - 1) * w + x) * 4 + 3] === 0;
                if (touchesZero) {
                  const lum = (data[o] + data[o + 1] + data[o + 2]) / 3;
                  data[o + 3] = Math.max(0, Math.min(255, Math.round((250 - lum) * 6)));
                }
              }
            }
          }
          ctx.putImageData(imgData, 0, 0);
        }
      }

      let mime = "image/webp";
      let ext = "webp";
      let blob = await new Promise((res) => canvas.toBlob(res, "image/webp", layer === "char" ? 0.84 : 0.80));
      if (!blob || blob.type !== "image/webp") {
        mime = "image/png";
        ext = "png";
        blob = await new Promise((res) => canvas.toBlob(res, "image/png"));
      }
      const dataUrl = await new Promise((res) => {
        const reader = new FileReader();
        reader.onload = () => res(reader.result);
        reader.readAsDataURL(blob);
      });
      return { dataUrl, bytes: blob.size, mime, ext };
    } finally {
      URL.revokeObjectURL(bitmapUrl);
    }
  }

  function speakKorean(text) {
    if (!("speechSynthesis" in global)) return false;
    global.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(String(text || ""));
    utter.lang = "ko-KR";
    utter.rate = 0.88;
    utter.pitch = 1.05;
    global.speechSynthesis.speak(utter);
    return true;
  }

  function stopSpeaking() {
    if ("speechSynthesis" in global) global.speechSynthesis.cancel();
  }

  function renderStageMarkup(bgRes, charRes, propRes, propAnchor) {
    const anchorCls = propAnchor === "top-right" ? "is-top-right" : "is-bottom-right";
    return `
      <div class="kids-stage">
        ${bgRes && bgRes.asset ? `<img class="kids-layer-bg" src="${esc(bgRes.asset.url)}" alt="${esc(bgRes.asset.label)}" loading="lazy" />` : ""}
        ${charRes && charRes.asset ? `<img class="kids-layer-char" src="${esc(charRes.asset.url)}" alt="${esc(charRes.asset.label)}" loading="lazy" />` : ""}
        ${propRes && propRes.asset ? `<img class="kids-layer-prop ${anchorCls}" src="${esc(propRes.asset.url)}" alt="${esc(propRes.asset.label)}" loading="lazy" />` : ""}
      </div>
    `;
  }

  global.ReadBibleKids = {
    state: kidsState,
    ensureLoaded,
    getMergedAssets,
    resolveAsset,
    sanitizeSlug,
    formatKB,
    processUploadedKidsFile,
    speakKorean,
    stopSpeaking,
    renderStageMarkup
  };
})(window);
