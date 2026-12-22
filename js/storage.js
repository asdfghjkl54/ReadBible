/* ============================================================================
 * ReadBible — Unified Storage & Environment Adapter
 * Works seamlessly in:
 *   1) Standalone Offline PWA (IndexedDB + Cache API + localStorage)
 *   2) iOS Scriptable WebView (Native Bridge <-> iCloud Drive/Scriptable/BibleApp/)
 * ============================================================================ */

(function (global) {
  "use strict";

  const USER_DATA_KEY = "readbible_userdata_v2";
  const IDB_NAME = "ReadBibleOfflineDB";
  const IDB_VERSION = 3;
  const IDB_STORE = "bibles";
  const IDB_FONTS_STORE = "fonts";
  const IDB_KIDS_STORE = "kids_assets";

  const DEFAULT_CATEGORIES = ["힘들 때", "힘낼 때", "슬플 때", "응원", "위로", "평안", "감사"];

  function isScriptableEnv() {
    return global.__SCRIPTABLE_MODE__ === true;
  }

  function createDefaultUserData() {
    return {
      config: {
        widgetMode: "all",
        activeCategory: "힘들 때",
        refreshMinutes: 15,
        manualOffset: 0,
        categories: DEFAULT_CATEGORIES.slice(),
        activeBibleKey: "root:bible.json",
        compareBibleKey: "bibles:킹제임스흠정역.json",
        compareEnabled: true,
        compareLayout: "stacked",
        widgetShowCompare: true,
        widgetShowProgress: true,
        pwaUrl: "",
        versionNames: {}
      },
      prefs: {
        theme: "paper",
        manuscriptBg: "auto",
        fontFamily: "sans",
        fontSize: 16,
        lineHeight: 1.8,
        scrollMotion: true,
        focusSpeed: 5,
        focusContrast: 6,
        focusIntensity: 5
      },
      reading: {
        current: { b: 0, c: 1, v: 1 },
        currentSnippet: null,
        completed: {},
        dailyLog: {},
        history: [],
        ribbons: { ot: null, nt: null, study: null },
        plan: { id: "balanced1y", startDate: "" }
      },
      highlights: {},
      notes: {},
      verses: [],
      kids: {
        completedLessons: {},
        lastLessonId: "c1-l33"
      }
    };
  }

  function normalizeUserData(raw) {
    const def = createDefaultUserData();
    const d = raw && typeof raw === "object" ? raw : {};
    const cfg = Object.assign({}, def.config, d.config || {});
    if (cfg.activeBibleKey) cfg.activeBibleKey = BibleEngine.normalizeKey(cfg.activeBibleKey);
    if (cfg.compareBibleKey) cfg.compareBibleKey = BibleEngine.normalizeKey(cfg.compareBibleKey);
    if (!Array.isArray(cfg.categories) || !cfg.categories.length) {
      cfg.categories = DEFAULT_CATEGORIES.slice();
    }
    if (!cfg.versionNames || typeof cfg.versionNames !== "object") cfg.versionNames = {};
    // Normalize NFD keys inside versionNames
    const normNames = {};
    for (const k of Object.keys(cfg.versionNames)) {
      normNames[BibleEngine.normalizeKey(k)] = cfg.versionNames[k];
    }
    cfg.versionNames = normNames;

    const prefs = Object.assign({}, def.prefs, d.prefs || {});
    const reading = Object.assign({}, def.reading, d.reading || {});
    if (!reading.current || typeof reading.current.b !== "number") reading.current = { b: 0, c: 1, v: 1 };
    if (!reading.completed || typeof reading.completed !== "object") reading.completed = {};
    if (!reading.dailyLog || typeof reading.dailyLog !== "object") reading.dailyLog = {};
    if (!Array.isArray(reading.history)) reading.history = [];
    reading.ribbons = Object.assign({ ot: null, nt: null, study: null }, reading.ribbons || {});
    reading.plan = Object.assign({ id: "balanced1y", startDate: "" }, reading.plan || {});

    const highlights = (d.highlights && typeof d.highlights === "object") ? d.highlights : {};
    const notes = (d.notes && typeof d.notes === "object") ? d.notes : {};
    const verses = Array.isArray(d.verses) ? d.verses : [];
    const kids = Object.assign({ completedLessons: {}, lastLessonId: "c1-l33" }, d.kids || {});
    if (!kids.completedLessons || typeof kids.completedLessons !== "object") kids.completedLessons = {};

    // Ensure verse categories are included in cfg.categories
    const catSet = new Set(cfg.categories);
    for (const v of verses) {
      if (Array.isArray(v.categories)) v.categories.forEach((c) => catSet.add(c));
    }
    cfg.categories = Array.from(catSet);

    return { config: cfg, prefs, reading, highlights, notes, verses, kids };
  }

  // --- IndexedDB helpers for offline Bible JSON storage ---
  function openDB() {
    return new Promise((resolve, reject) => {
      if (!global.indexedDB) return reject(new Error("IndexedDB unavailable"));
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE, { keyPath: "key" });
        }
        if (!db.objectStoreNames.contains(IDB_FONTS_STORE)) {
          db.createObjectStore(IDB_FONTS_STORE, { keyPath: "key" });
        }
        if (!db.objectStoreNames.contains(IDB_KIDS_STORE)) {
          db.createObjectStore(IDB_KIDS_STORE, { keyPath: "key" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function idbGet(key) {
    try {
      const db = await openDB();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, "readonly");
        const req = tx.objectStore(IDB_STORE).get(BibleEngine.normalizeKey(key));
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });
    } catch {
      return null;
    }
  }

  async function idbPut(record) {
    try {
      const db = await openDB();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, "readwrite");
        tx.objectStore(IDB_STORE).put({
          ...record,
          key: BibleEngine.normalizeKey(record.key)
        });
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      return false;
    }
  }

  async function idbGetAllMeta() {
    try {
      const db = await openDB();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, "readonly");
        const store = tx.objectStore(IDB_STORE);
        const req = store.getAll();
        req.onsuccess = () => {
          const rows = req.result || [];
          resolve(rows.map((r) => ({
            key: r.key,
            label: r.label,
            shortLabel: r.shortLabel || BibleEngine.shortVersionLabel(r.label),
            custom: !!r.custom,
            cachedAt: r.cachedAt || null,
            totalVerses: r.data && Array.isArray(r.data.v) ? r.data.v.length : 0
          })));
        };
        req.onerror = () => reject(req.error);
      });
    } catch {
      return [];
    }
  }

  async function idbDelete(key) {
    try {
      const db = await openDB();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, "readwrite");
        tx.objectStore(IDB_STORE).delete(BibleEngine.normalizeKey(key));
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      return false;
    }
  }

  async function idbGetAllFonts() {
    try {
      const db = await openDB();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_FONTS_STORE, "readonly");
        const req = tx.objectStore(IDB_FONTS_STORE).getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error);
      });
    } catch {
      return [];
    }
  }

  async function idbPutFont(record) {
    try {
      const db = await openDB();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_FONTS_STORE, "readwrite");
        tx.objectStore(IDB_FONTS_STORE).put(record);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      return false;
    }
  }

  async function idbDeleteFont(key) {
    try {
      const db = await openDB();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_FONTS_STORE, "readwrite");
        tx.objectStore(IDB_FONTS_STORE).delete(key);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      return false;
    }
  }

  async function idbGetAllKidsAssets() {
    try {
      const db = await openDB();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_KIDS_STORE, "readonly");
        const req = tx.objectStore(IDB_KIDS_STORE).getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error);
      });
    } catch {
      return [];
    }
  }

  async function idbPutKidsAsset(record) {
    try {
      const db = await openDB();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_KIDS_STORE, "readwrite");
        tx.objectStore(IDB_KIDS_STORE).put(record);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      return false;
    }
  }

  async function idbDeleteKidsAsset(key) {
    try {
      const db = await openDB();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_KIDS_STORE, "readwrite");
        tx.objectStore(IDB_KIDS_STORE).delete(key);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      return false;
    }
  }

  async function registerFontFace(family, buffer) {
    if (typeof FontFace === "undefined" || !document.fonts) return false;
    const face = new FontFace(family, buffer);
    await face.load();
    document.fonts.add(face);
    return true;
  }

  // --- PWA Adapter ---
  class PwaBackend {
    constructor() {
      this.biblesMeta = [];
      this.bibleCache = new Map();
      this.loadingPromises = new Map();
      this.userData = createDefaultUserData();
    }

    async init() {
      // 1. Load user data from localStorage or seed from BibleApp/my_verses.json
      const savedRaw = localStorage.getItem(USER_DATA_KEY);
      if (savedRaw) {
        try {
          this.userData = normalizeUserData(JSON.parse(savedRaw));
        } catch {
          this.userData = createDefaultUserData();
        }
      } else {
        try {
          const res = await fetch("./BibleApp/my_verses.json");
          if (res.ok) {
            this.userData = normalizeUserData(await res.json());
          }
        } catch {
          // Offline first launch without seed
        }
        this.persistUserData();
      }

      // 2. Discover Cloud catalog bibles (Supabase Storage), bundled bibles, and IndexedDB bibles
      let cloudRows = [];
      let cloudFetched = false;
      if (global.ReadBibleCloud && navigator.onLine) {
        try {
          cloudRows = await global.ReadBibleCloud.listCloudBibles();
          cloudFetched = true;
        } catch {}
      }

      let bundled = [];
      try {
        const res = await fetch("./BibleApp/bibles.json");
        if (res.ok) bundled = await res.json();
      } catch {
        bundled = [];
      }

      const idbMetas = await idbGetAllMeta();
      const idbMap = new Map(idbMetas.map((m) => [BibleEngine.normalizeKey(m.key), m]));

      function normLabel(s) {
        return BibleEngine.normalizeKey(String(s || "").trim()).toLowerCase();
      }

      const merged = [];
      const seenLabels = new Set();
      const duplicateKeysToPrune = [];

      // Priority 1: Cloud-hosted shared Bibles (auto-downloaded once & auto-refreshed when catalog updates!)
      for (const c of cloudRows) {
        const k = BibleEngine.normalizeKey(c.key);
        const nl = normLabel(c.label);
        if (seenLabels.has(nl)) continue;
        const cached = idbMap.get(k);
        const cloudVerseCnt = Number(c.verse_count || 0);
        const cachedVerseCnt = cached ? Number(cached.totalVerses || 0) : 0;
        const cloudUpdatedMs = c.updated_at ? Date.parse(c.updated_at) : 0;
        const cachedAtMs = cached && cached.cachedAt ? Date.parse(cached.cachedAt) : 0;
        const isFreshCache = !!cached &&
          (!cloudVerseCnt || cachedVerseCnt === cloudVerseCnt) &&
          (!cloudUpdatedMs || !cachedAtMs || cachedAtMs >= cloudUpdatedMs);
        merged.push({
          key: k,
          label: c.label,
          shortLabel: c.short_label || BibleEngine.shortVersionLabel(c.label),
          path: null,
          storagePath: c.storage_path,
          cloud: true,
          custom: false,
          offlineReady: isFreshCache,
          forceRefresh: !isFreshCache
        });
        seenLabels.add(nl);
        idbMap.delete(k);
      }

      // Priority 2: Bundled local Bibles (local server / private hosting)
      for (const b of bundled) {
        const k = BibleEngine.normalizeKey(b.key);
        const nl = normLabel(b.label);
        if (seenLabels.has(nl)) {
          if (idbMap.has(k)) duplicateKeysToPrune.push(k);
          idbMap.delete(k);
          continue;
        }
        const cached = idbMap.get(k);
        merged.push({
          key: k,
          label: b.label,
          shortLabel: b.shortLabel || BibleEngine.shortVersionLabel(b.label),
          path: b.path,
          storagePath: null,
          cloud: false,
          custom: false,
          offlineReady: !!cached
        });
        seenLabels.add(nl);
        idbMap.delete(k);
      }

      // Priority 3: Remaining IndexedDB cached/custom Bibles (deduplicated strictly by label!)
      for (const customMeta of idbMap.values()) {
        const nl = normLabel(customMeta.label);
        // When cloud catalog is live, prune any stale non-custom cache (deleted cloud: or old root:/bibles: entries)
        const isStaleNonCustom = cloudFetched && cloudRows.length > 0 && !customMeta.custom;
        if (seenLabels.has(nl) || isStaleNonCustom) {
          duplicateKeysToPrune.push(customMeta.key);
          continue;
        }
        merged.push({
          key: customMeta.key,
          label: customMeta.label,
          shortLabel: customMeta.shortLabel,
          path: null,
          storagePath: null,
          cloud: customMeta.key.startsWith("cloud:"),
          custom: !!customMeta.custom,
          offlineReady: true
        });
        seenLabels.add(nl);
      }

      this.biblesMeta = merged;

      // Ensure valid, distinct active & compare keys (never same key or same label)
      if (merged.length > 0) {
        if (!merged.some((b) => b.key === this.userData.config.activeBibleKey)) {
          this.userData.config.activeBibleKey = merged[0].key;
        }
        const activeObj = merged.find((b) => b.key === this.userData.config.activeBibleKey);
        const activeNL = activeObj ? normLabel(activeObj.label) : "";
        if (merged.length > 1) {
          const cmpObj = merged.find((b) => b.key === this.userData.config.compareBibleKey);
          if (!cmpObj || cmpObj.key === this.userData.config.activeBibleKey || normLabel(cmpObj.label) === activeNL) {
            const alt = merged.find((b) => b.key !== this.userData.config.activeBibleKey && normLabel(b.label) !== activeNL);
            this.userData.config.compareBibleKey = alt ? alt.key : "";
          }
        } else {
          this.userData.config.compareBibleKey = "";
          this.userData.config.compareEnabled = false;
        }
      }

      // Preload primary + compare (from IndexedDB or Supabase Storage or bundled path)
      const missingBundledKeys = new Set();
      try {
        await this.ensureBibleLoaded(this.userData.config.activeBibleKey);
      } catch {
        missingBundledKeys.add(this.userData.config.activeBibleKey);
      }
      if (this.userData.config.compareEnabled && this.userData.config.compareBibleKey) {
        try {
          await this.ensureBibleLoaded(this.userData.config.compareBibleKey);
        } catch {
          missingBundledKeys.add(this.userData.config.compareBibleKey);
        }
      }

      // Prune superseded duplicate IndexedDB records in background once cloud/primary loaded
      if (duplicateKeysToPrune.length > 0) {
        for (const dupKey of duplicateKeysToPrune) {
          idbDelete(dupKey);
        }
      }

      // Keep cloud entries, offlineReady entries, and non-404 bundled entries
      const available = this.biblesMeta.filter((b) => {
        if (b.offlineReady || b.cloud || this.bibleCache.has(b.key)) return true;
        if (b.path && missingBundledKeys.size === 0) return true;
        return false;
      });
      if (available.length === 0) {
        this.biblesMeta = [];
        this.userData.config.activeBibleKey = "";
        this.userData.config.compareBibleKey = "";
      } else {
        this.biblesMeta = available;
        if (!available.some((b) => b.key === this.userData.config.activeBibleKey)) {
          this.userData.config.activeBibleKey = available[0].key;
        }
        if (available.length > 1) {
          if (!available.some((b) => b.key === this.userData.config.compareBibleKey) ||
              this.userData.config.compareBibleKey === this.userData.config.activeBibleKey) {
            const alt = available.find((b) => b.key !== this.userData.config.activeBibleKey);
            this.userData.config.compareBibleKey = alt ? alt.key : "";
          }
        } else {
          this.userData.config.compareBibleKey = "";
        }
      }

      this.persistUserData();
      return this.getBootstrapState();
    }

    persistUserData() {
      try {
        localStorage.setItem(USER_DATA_KEY, JSON.stringify(this.userData));
      } catch (err) {
        console.warn("Failed to persist userData:", err);
      }
    }

    async ensureBibleLoaded(key) {
      if (!key) return null;
      const normKey = BibleEngine.normalizeKey(key);
      if (this.bibleCache.has(normKey)) return this.bibleCache.get(normKey);
      if (this.loadingPromises.has(normKey)) return await this.loadingPromises.get(normKey);

      const meta = this.biblesMeta.find((b) => b.key === normKey);
      if (!meta) return null;

      const task = (async () => {
        // 1. Try IndexedDB first (instant offline load, 0 network) unless server catalog invalidated it
        if (!meta.forceRefresh) {
          const cached = await idbGet(normKey);
          if (cached && cached.data) {
            const indexed = BibleEngine.indexBible(normKey, cached.label || meta.label, cached.data);
            this.bibleCache.set(normKey, indexed);
            meta.offlineReady = true;
            meta.label = indexed.label;
            meta.shortLabel = indexed.shortLabel;
            return indexed;
          }
        }

        // 2. Fetch from Supabase Storage (if cloud-hosted) or static path, then save permanently to IndexedDB
        let raw = null;
        if (meta.storagePath && global.ReadBibleCloud) {
          raw = await global.ReadBibleCloud.fetchCloudBibleJson(meta.storagePath);
        } else if (meta.path) {
          const encodedPath = "./" + meta.path.split("/").map(encodeURIComponent).join("/");
          const res = await fetch(encodedPath);
          if (!res.ok) throw new Error(`역본 파일 로드 실패 (${meta.label})`);
          raw = await res.json();
        }
        if (raw) {
          const indexed = BibleEngine.indexBible(normKey, meta.label, raw);
          this.bibleCache.set(normKey, indexed);
          meta.offlineReady = true;
          meta.forceRefresh = false;
          meta.label = indexed.label;
          meta.shortLabel = indexed.shortLabel;
          this.userData.config.versionNames[normKey] = indexed.label;
          await idbPut({
            key: normKey,
            label: indexed.label,
            shortLabel: indexed.shortLabel,
            custom: false,
            cachedAt: new Date().toISOString(),
            data: raw
          });
          return indexed;
        }
        return null;
      })();

      this.loadingPromises.set(normKey, task);
      try {
        return await task;
      } finally {
        this.loadingPromises.delete(normKey);
      }
    }

    async cacheAllOffline(onProgress) {
      let done = 0;
      const total = this.biblesMeta.length;
      for (const meta of this.biblesMeta) {
        await this.ensureBibleLoaded(meta.key);
        done++;
        if (onProgress) onProgress(done, total, meta.label);
      }
      // Also notify Service Worker to cache shell + JSON paths
      if (navigator.serviceWorker && navigator.serviceWorker.controller) {
        const urls = this.biblesMeta
          .filter((b) => b.path)
          .map((b) => "./" + b.path.split("/").map(encodeURIComponent).join("/"));
        navigator.serviceWorker.controller.postMessage({ type: "CACHE_URLS", urls });
      }
      return this.biblesMeta;
    }

    async addCustomBible(fileName, content) {
      const parsed = BibleEngine.parseUploadedBibleFile(fileName, content);
      const normLabel = BibleEngine.normalizeKey(String(parsed.version || "").trim()).toLowerCase();
      // Remove any existing duplicate with the same label so duplicates never accumulate
      const existing = this.biblesMeta.find(
        (b) => BibleEngine.normalizeKey(String(b.label || "").trim()).toLowerCase() === normLabel
      );
      if (existing) {
        await idbDelete(existing.key);
        this.bibleCache.delete(existing.key);
        this.biblesMeta = this.biblesMeta.filter((b) => b.key !== existing.key);
      }

      const key = existing ? existing.key : BibleEngine.normalizeKey(`custom:${parsed.version}-${Date.now()}`);
      const indexed = BibleEngine.indexBible(key, parsed.version, parsed);
      await idbPut({
        key,
        label: indexed.label,
        shortLabel: indexed.shortLabel,
        custom: true,
        cachedAt: new Date().toISOString(),
        data: parsed
      });
      this.bibleCache.set(key, indexed);
      this.biblesMeta.push({
        key,
        label: indexed.label,
        shortLabel: indexed.shortLabel,
        path: null,
        storagePath: null,
        cloud: false,
        custom: true,
        offlineReady: true
      });
      this.userData.config.versionNames[key] = indexed.label;
      if (!this.userData.config.activeBibleKey) {
        this.userData.config.activeBibleKey = key;
      } else if (!this.userData.config.compareBibleKey || this.userData.config.compareBibleKey === this.userData.config.activeBibleKey) {
        if (key !== this.userData.config.activeBibleKey) {
          this.userData.config.compareBibleKey = key;
          this.userData.config.compareEnabled = true;
        }
      }
      this.persistUserData();
      return { key, label: indexed.label, totalVerses: indexed.totalVerses };
    }

    async deleteCustomBible(key) {
      const normKey = BibleEngine.normalizeKey(key);
      await idbDelete(normKey);
      this.bibleCache.delete(normKey);
      this.biblesMeta = this.biblesMeta.filter((b) => b.key !== normKey);
      if (this.userData.config.activeBibleKey === normKey && this.biblesMeta[0]) {
        this.userData.config.activeBibleKey = this.biblesMeta[0].key;
      }
      if (this.userData.config.compareBibleKey === normKey) {
        const alt = this.biblesMeta.find((b) => b.key !== this.userData.config.activeBibleKey);
        this.userData.config.compareBibleKey = alt ? alt.key : "";
      }
      this.persistUserData();
    }

    getBootstrapState() {
      const primary = this.bibleCache.get(this.userData.config.activeBibleKey);
      const compare = this.userData.config.compareBibleKey
        ? this.bibleCache.get(this.userData.config.compareBibleKey)
        : null;
      return {
        env: "pwa",
        bibles: this.biblesMeta,
        primaryLabel: primary ? primary.label : "성경",
        primaryShort: primary ? primary.shortLabel : "성경",
        compareLabel: compare ? compare.label : "",
        compareShort: compare ? compare.shortLabel : "",
        books: primary ? primary.books : BibleEngine.DEFAULT_BOOKS_META,
        userData: this.userData
      };
    }

    async getChapter(b, c, versionOpts = null) {
      const cfg = versionOpts || this.userData.config;
      const activeKey = BibleEngine.normalizeKey(cfg.activeBibleKey || this.userData.config.activeBibleKey);
      const cmpRaw = cfg.compareBibleKey ? BibleEngine.normalizeKey(cfg.compareBibleKey) : "";
      const compareKey = (cfg.compareEnabled && cmpRaw && cmpRaw !== activeKey) ? cmpRaw : null;

      // Keep backend config aligned with caller
      this.userData.config.activeBibleKey = activeKey;
      this.userData.config.compareBibleKey = cmpRaw;
      this.userData.config.compareEnabled = !!cfg.compareEnabled;

      const [primary, compare] = await Promise.all([
        this.ensureBibleLoaded(activeKey),
        compareKey ? this.ensureBibleLoaded(compareKey) : Promise.resolve(null)
      ]);
      const verses = BibleEngine.alignChapterVerses(primary, compare, b, c);
      return {
        b,
        c,
        book: primary ? primary.books[b] : BibleEngine.DEFAULT_BOOKS_META[b],
        primaryLabel: primary ? primary.label : "",
        primaryShort: primary ? primary.shortLabel : "",
        compareLabel: compare ? compare.label : "",
        compareShort: compare ? compare.shortLabel : "",
        verses
      };
    }

    async getVerseAcrossBibles(b, c, vStart, vEnd, keys = null) {
      const targetKeys = Array.isArray(keys) && keys.length
        ? keys.map((k) => BibleEngine.normalizeKey(k))
        : this.biblesMeta.map((m) => m.key);
      const vS = Number(vStart) || 1;
      const vE = Number(vEnd) || vS;
      const results = [];
      for (const k of targetKeys) {
        const meta = this.biblesMeta.find((m) => m.key === k);
        if (!meta) continue;
        let bible = null;
        try {
          bible = await this.ensureBibleLoaded(k);
        } catch {
          bible = null;
        }
        if (!bible) {
          results.push({ key: k, label: meta.label, shortLabel: meta.shortLabel, text: "", missing: true });
          continue;
        }
        const text = BibleEngine.getVerseTextForRange(bible, b, c, vS, vE).trim();
        results.push({
          key: k,
          label: bible.label || meta.label,
          shortLabel: bible.shortLabel || meta.shortLabel,
          text,
          missing: !text
        });
      }
      return results;
    }

    async search(query, scope, versionOpts = null) {
      const cfg = versionOpts || this.userData.config;
      const activeKey = BibleEngine.normalizeKey(cfg.activeBibleKey || this.userData.config.activeBibleKey);
      const cmpKey = cfg.compareBibleKey ? BibleEngine.normalizeKey(cfg.compareBibleKey) : "";
      const primary = await this.ensureBibleLoaded(activeKey);
      const compare = (cmpKey && cmpKey !== activeKey)
        ? await this.ensureBibleLoaded(cmpKey)
        : null;
      return BibleEngine.searchBible(query, primary, compare, scope);
    }

    async saveUserData(nextData) {
      this.userData = normalizeUserData(nextData);
      this.persistUserData();
      return this.userData;
    }

    async importUserData(jsonText) {
      const parsed = JSON.parse(jsonText);
      this.userData = normalizeUserData(parsed);
      this.persistUserData();
      return this.getBootstrapState();
    }

    exportUserDataJson() {
      return JSON.stringify(this.userData, null, 2);
    }

    async loadCustomFonts() {
      const rows = await idbGetAllFonts();
      const loaded = [];
      for (const r of rows) {
        try {
          if (r.buffer) await registerFontFace(r.family, r.buffer);
          loaded.push({ key: r.key, name: r.name, family: r.family });
        } catch (err) {
          console.warn("Font load skipped:", r.name, err);
        }
      }
      return loaded;
    }

    async addCustomFont(fileName, arrayBuffer) {
      const name = String(fileName || "CustomFont").replace(/\.(otf|ttf|woff2|woff)$/i, "").trim() || "CustomFont";
      const safeId = Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 6);
      const key = `custom:${safeId}`;
      const family = `UserFont_${safeId}`;
      await registerFontFace(family, arrayBuffer);
      await idbPutFont({ key, name, family, buffer: arrayBuffer });
      return { key, name, family };
    }

    async deleteCustomFont(key) {
      await idbDeleteFont(key);
    }

    async getAllKidsAssets() {
      return await idbGetAllKidsAssets();
    }

    async saveKidsAsset(record) {
      return await idbPutKidsAsset(record);
    }

    async deleteKidsAsset(key) {
      return await idbDeleteKidsAsset(key);
    }
  }

  // --- Scriptable Native Bridge Adapter ---
  class ScriptableBackend {
    constructor() {
      this.pending = new Map();
      this.reqId = 1;
      this.userData = createDefaultUserData();
      this.biblesMeta = [];
      this.books = BibleEngine.DEFAULT_BOOKS_META;

      global.__q = global.__q || [];
      global.__popQueue = function () {
        if (!global.__q.length) return "";
        return JSON.stringify(global.__q.splice(0));
      };
      global.__onNative = (b64) => {
        const bin = atob(b64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        const msg = JSON.parse(new TextDecoder("utf-8").decode(bytes));
        if (msg.reqId && this.pending.has(msg.reqId)) {
          const { resolve, reject } = this.pending.get(msg.reqId);
          this.pending.delete(msg.reqId);
          if (msg.error) reject(new Error(msg.error));
          else resolve(msg.data);
        }
      };
    }

    callNative(action, payload) {
      const reqId = String(this.reqId++);
      return new Promise((resolve, reject) => {
        this.pending.set(reqId, { resolve, reject });
        global.__q.push({ reqId, action, payload: payload || {} });
        global.location.href = `bibleapp://msg?id=${reqId}&t=${Date.now()}`;
      });
    }

    async init() {
      const res = await this.callNative("init", {});
      this.userData = normalizeUserData(res.userData);
      this.biblesMeta = (res.bibles || []).map((b) => ({
        ...b,
        offlineReady: true,
        shortLabel: BibleEngine.shortVersionLabel(b.label)
      }));
      this.books = res.books || BibleEngine.DEFAULT_BOOKS_META;
      return {
        env: "scriptable",
        bibles: this.biblesMeta,
        primaryLabel: res.primaryLabel || "",
        primaryShort: BibleEngine.shortVersionLabel(res.primaryLabel),
        compareLabel: res.compareLabel || "",
        compareShort: BibleEngine.shortVersionLabel(res.compareLabel),
        books: this.books,
        userData: this.userData
      };
    }

    async getChapter(b, c, versionOpts = null) {
      const cfg = versionOpts || this.userData.config;
      return await this.callNative("getChapter", {
        b,
        c,
        activeBibleKey: cfg.activeBibleKey,
        compareBibleKey: cfg.compareBibleKey,
        compareEnabled: !!cfg.compareEnabled
      });
    }

    async getVerseAcrossBibles(b, c, vStart, vEnd, keys = null) {
      return await this.callNative("getVerseAcrossBibles", { b, c, vStart, vEnd, keys });
    }

    async search(query, scope, versionOpts = null) {
      const cfg = versionOpts || this.userData.config;
      return await this.callNative("search", {
        query,
        scope,
        activeBibleKey: cfg.activeBibleKey,
        compareBibleKey: cfg.compareBibleKey
      });
    }

    async saveUserData(nextData) {
      this.userData = normalizeUserData(nextData);
      await this.callNative("saveUserData", { userData: this.userData });
      return this.userData;
    }

    async cacheAllOffline() {
      return this.biblesMeta;
    }

    async importUserData(jsonText) {
      const parsed = JSON.parse(jsonText);
      this.userData = normalizeUserData(parsed);
      await this.callNative("saveUserData", { userData: this.userData });
      return await this.init();
    }

    exportUserDataJson() {
      return JSON.stringify(this.userData, null, 2);
    }

    async loadCustomFonts() { return []; }
    async getAllKidsAssets() { return []; }
    async saveKidsAsset() { return false; }
    async deleteKidsAsset() { return false; }
  }

  function createBackend() {
    return isScriptableEnv() ? new ScriptableBackend() : new PwaBackend();
  }

  global.ReadBibleStorage = {
    isScriptableEnv,
    createDefaultUserData,
    normalizeUserData,
    createBackend
  };
})(window);
