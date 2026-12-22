/* ============================================================================
 * ReadBible — Offline-First Supabase Cloud Sync & Admin Catalog Client
 * - Consumer/Share Mode (default): auto-assigns isolated personal syncKey &
 *   downloads shared Bible JSONs once into IndexedDB (zero manual file uploads!)
 * - Admin Mode (#admin / #admin-key=...): verified via Supabase admin-auth
 *   Edge Function; uploads/deletes shared Bible versions in Supabase Storage
 * ============================================================================ */

(function (global) {
  "use strict";

  const CFG_KEY = "readbible_supabase_cfg_v1";
  const DIRTY_KEY = "readbible_sync_dirty_v1";
  const ADMIN_TOKEN_KEY = "readbible_admin_token_v1";
  const BIBLE_BUCKET = "readbible-bibles";

  // Built-in public Supabase endpoint (client-safe Publishable key;
  // each user gets an isolated private syncKey, admin actions verify via Edge Function)
  const DEFAULT_SUPABASE = {
    url: "https://vhecmnzslekbytxmlgai.supabase.co",
    anonKey: "sb_publishable_Ch0ng524Wtv0t7ACWSN0fw_Y0J6lnp8"
  };

  function normalizeConfig(cfg) {
    return {
      url: String(cfg && cfg.url || "").trim().replace(/\/+$/, ""),
      anonKey: String(cfg && cfg.anonKey || "").trim(),
      syncKey: String(cfg && cfg.syncKey || "").trim()
    };
  }

  function loadConfig() {
    try {
      const raw = localStorage.getItem(CFG_KEY);
      if (!raw) return null;
      const cfg = normalizeConfig(JSON.parse(raw));
      if (cfg.url && cfg.anonKey && cfg.syncKey.length >= 8) return cfg;
    } catch {}
    return null;
  }

  function getBase() {
    const saved = loadConfig();
    if (saved && saved.url && saved.anonKey) {
      return { url: saved.url, anonKey: saved.anonKey };
    }
    return { ...DEFAULT_SUPABASE };
  }

  function saveConfig(cfg) {
    const norm = normalizeConfig(cfg);
    if (!norm.url || !norm.anonKey || !norm.syncKey) {
      throw new Error("Supabase URL, Key, 동기화 코드를 모두 입력해 주세요.");
    }
    if (norm.syncKey.length < 8) {
      throw new Error("동기화 코드는 8자 이상으로 입력해 주세요.");
    }
    localStorage.setItem(CFG_KEY, JSON.stringify(norm));
    return norm;
  }

  function clearConfig() {
    localStorage.removeItem(CFG_KEY);
    localStorage.removeItem(DIRTY_KEY);
  }

  function ensureAutoConnected() {
    const existing = loadConfig();
    if (existing) return { config: existing, autoCreated: false };
    const created = saveConfig({
      url: DEFAULT_SUPABASE.url,
      anonKey: DEFAULT_SUPABASE.anonKey,
      syncKey: generateSyncKey()
    });
    return { config: created, autoCreated: true };
  }

  function getDefaults() {
    return { ...DEFAULT_SUPABASE };
  }

  function generateSyncKey() {
    const chars = "abcdefghjkmnpqrstuvwxyz23456789";
    const bytes = new Uint8Array(12);
    if (global.crypto && global.crypto.getRandomValues) {
      global.crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
    }
    let out = "bible-";
    for (let i = 0; i < bytes.length; i++) out += chars[bytes[i] % chars.length];
    return out;
  }

  function markDirty(flag) {
    try {
      if (flag) localStorage.setItem(DIRTY_KEY, "1");
      else localStorage.removeItem(DIRTY_KEY);
    } catch {}
  }

  function isDirty() {
    try {
      return localStorage.getItem(DIRTY_KEY) === "1";
    } catch {
      return false;
    }
  }

  function buildHeaders(base, extra = {}) {
    return {
      apikey: base.anonKey,
      Authorization: `Bearer ${base.anonKey}`,
      ...extra
    };
  }

  // --- Admin Authentication (session-scoped so clean Share URL NEVER leaks Admin UI) ---
  function loadAdminToken() {
    try { return sessionStorage.getItem(ADMIN_TOKEN_KEY) || ""; } catch { return ""; }
  }

  function saveAdminToken(token) {
    try {
      if (token) sessionStorage.setItem(ADMIN_TOKEN_KEY, String(token));
      localStorage.removeItem(ADMIN_TOKEN_KEY); // clean up legacy persistent token
    } catch {}
  }

  function clearAdminToken() {
    try {
      sessionStorage.removeItem(ADMIN_TOKEN_KEY);
      localStorage.removeItem(ADMIN_TOKEN_KEY);
    } catch {}
  }

  async function callAdminAuth(payload) {
    const base = getBase();
    try {
      const res = await fetch(`${base.url}/functions/v1/admin-auth`, {
        method: "POST",
        headers: buildHeaders(base, { "Content-Type": "application/json" }),
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { ok: false, status: res.status, error: data.error || `인증 실패 (${res.status})` };
      }
      return data;
    } catch {
      return { ok: false, networkError: true, error: "인증 서버에 연결할 수 없습니다. 네트워크를 확인해 주세요." };
    }
  }

  async function loginAdmin(passcode) {
    const res = await callAdminAuth({ action: "login", passcode: String(passcode || "").trim() });
    if (res && res.ok && res.token) saveAdminToken(res.token);
    return res;
  }

  async function verifyAdminToken(tokenOverride = null) {
    const token = tokenOverride !== null ? tokenOverride : loadAdminToken();
    if (!token) return { ok: false, valid: false };
    const res = await callAdminAuth({ action: "verify", token });
    if (res && !res.ok && !res.networkError && (res.status === 401 || res.valid === false)) {
      clearAdminToken();
    }
    return res;
  }

  // --- Personal User Data Sync (RPC) ---
  async function pull(cfgOverride) {
    const cfg = cfgOverride ? normalizeConfig(cfgOverride) : loadConfig();
    if (!cfg) return null;

    const res = await fetch(`${cfg.url}/rest/v1/rpc/get_readbible`, {
      method: "POST",
      headers: buildHeaders(cfg, { "Content-Type": "application/json" }),
      body: JSON.stringify({ p_sync_key: cfg.syncKey })
    });

    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      if (res.status === 404 || txt.includes("get_readbible")) {
        throw new Error("Supabase에 supabase-setup.sql을 먼저 실행해 주세요.");
      }
      throw new Error(`클라우드 조회 실패 (${res.status})`);
    }

    const rows = await res.json();
    const row = Array.isArray(rows) ? rows[0] : rows;
    if (!row || !row.data) return null;
    return { data: row.data, updatedAt: row.updated_at || null };
  }

  async function push(userData, cfgOverride) {
    const cfg = cfgOverride ? normalizeConfig(cfgOverride) : loadConfig();
    if (!cfg) return null;

    const payload = { ...userData, updatedAt: new Date().toISOString() };
    const res = await fetch(`${cfg.url}/rest/v1/rpc/upsert_readbible`, {
      method: "POST",
      headers: buildHeaders(cfg, { "Content-Type": "application/json" }),
      body: JSON.stringify({ p_sync_key: cfg.syncKey, p_data: payload })
    });

    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      if (res.status === 404 || txt.includes("upsert_readbible")) {
        throw new Error("Supabase에 supabase-setup.sql을 먼저 실행해 주세요.");
      }
      throw new Error(`클라우드 저장 실패 (${res.status})`);
    }

    markDirty(false);
    const updatedAt = await res.json().catch(() => payload.updatedAt);
    return { updatedAt };
  }

  // --- Shared Bible Catalog & Storage (Admin Upload / Shared Auto-Download) ---
  async function listCloudBibles() {
    const base = getBase();
    const res = await fetch(`${base.url}/rest/v1/readbible_catalog?select=*&order=sort_order.asc,updated_at.asc`, {
      method: "GET",
      headers: buildHeaders(base)
    });
    if (!res.ok) return [];
    const rows = await res.json().catch(() => []);
    return Array.isArray(rows) ? rows : [];
  }

  function makeStorageFileName(label) {
    // ASCII-safe deterministic slug so Supabase Storage keys never have Korean encoding issues
    let hash = 0;
    for (let i = 0; i < label.length; i++) {
      hash = ((hash << 5) - hash + label.charCodeAt(i)) | 0;
    }
    const hex = (hash >>> 0).toString(16);
    const ascii = label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 24);
    return `${ascii || "bible"}-${hex}.json`;
  }

  async function uploadCloudBible(parsedBible, sortOrder = 100) {
    const base = getBase();
    const label = String(parsedBible.version || "성경").trim();
    const shortLabel = global.BibleEngine ? global.BibleEngine.shortVersionLabel(label) : label.slice(0, 6);
    const storagePath = makeStorageFileName(label);
    const key = `cloud:${storagePath}`;
    const jsonStr = JSON.stringify(parsedBible);
    const blob = new Blob([jsonStr], { type: "application/json" });

    // 1. Upload JSON to Supabase Storage bucket `readbible-bibles`
    const upRes = await fetch(`${base.url}/storage/v1/object/${BIBLE_BUCKET}/${encodeURIComponent(storagePath)}`, {
      method: "POST",
      headers: buildHeaders(base, {
        "Content-Type": "application/json",
        "x-upsert": "true"
      }),
      body: blob
    });

    if (!upRes.ok) {
      const txt = await upRes.text().catch(() => "");
      throw new Error(`Storage 업로드 실패 (${upRes.status}): ${txt.slice(0, 120)}`);
    }

    // 2. Register in `readbible_catalog` via RPC
    const catRes = await fetch(`${base.url}/rest/v1/rpc/upsert_readbible_catalog`, {
      method: "POST",
      headers: buildHeaders(base, { "Content-Type": "application/json" }),
      body: JSON.stringify({
        p_key: key,
        p_label: label,
        p_short_label: shortLabel,
        p_storage_path: storagePath,
        p_verse_count: Array.isArray(parsedBible.v) ? parsedBible.v.length : 0,
        p_size_bytes: blob.size,
        p_sort_order: sortOrder
      })
    });

    if (!catRes.ok) {
      const txt = await catRes.text().catch(() => "");
      throw new Error(`카탈로그 등록 실패 (${catRes.status}): ${txt.slice(0, 120)}`);
    }

    return { key, label, shortLabel, storagePath, sizeBytes: blob.size };
  }

  async function deleteCloudBible(key, storagePath) {
    const base = getBase();
    // Delete catalog entry
    await fetch(`${base.url}/rest/v1/rpc/delete_readbible_catalog`, {
      method: "POST",
      headers: buildHeaders(base, { "Content-Type": "application/json" }),
      body: JSON.stringify({ p_key: key })
    });
    // Delete Storage object (best-effort)
    if (storagePath) {
      await fetch(`${base.url}/storage/v1/object/${BIBLE_BUCKET}/${encodeURIComponent(storagePath)}`, {
        method: "DELETE",
        headers: buildHeaders(base)
      }).catch(() => {});
    }
    return true;
  }

  async function fetchCloudBibleJson(storagePath) {
    const base = getBase();
    const url = `${base.url}/storage/v1/object/public/${BIBLE_BUCKET}/${encodeURIComponent(storagePath)}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`클라우드 역본 다운로드 실패 (${res.status})`);
    return await res.json();
  }

  // --- URL Builders (Share vs Admin vs Personal Device Sync) ---
  function buildShareLink() {
    return `${location.origin}${location.pathname}`;
  }

  function buildAdminLink() {
    return `${location.origin}${location.pathname}#admin`;
  }

  function buildMagicLink(cfgOverride) {
    const cfg = cfgOverride ? normalizeConfig(cfgOverride) : loadConfig();
    if (!cfg) return "";
    const b64 = btoa(unescape(encodeURIComponent(JSON.stringify(cfg))));
    const base = `${location.origin}${location.pathname}`;
    return `${base}#sync=${encodeURIComponent(b64)}`;
  }

  function parseMagicLinkHash(hashStr) {
    const h = String(hashStr || "");
    const m = h.match(/^#sync=(.+)$/);
    if (!m) return null;
    try {
      const json = decodeURIComponent(escape(atob(decodeURIComponent(m[1]))));
      const cfg = normalizeConfig(JSON.parse(json));
      if (cfg.url && cfg.anonKey && cfg.syncKey.length >= 8) return cfg;
    } catch {}
    return null;
  }

  function exportScriptableConfigJson(cfgOverride) {
    const cfg = cfgOverride ? normalizeConfig(cfgOverride) : loadConfig();
    if (!cfg) throw new Error("먼저 클라우드 동기화를 연결해 주세요.");
    return JSON.stringify(cfg, null, 2);
  }

  global.ReadBibleCloud = {
    getDefaults,
    getBase,
    loadConfig,
    saveConfig,
    clearConfig,
    ensureAutoConnected,
    generateSyncKey,
    markDirty,
    isDirty,
    loadAdminToken,
    saveAdminToken,
    clearAdminToken,
    loginAdmin,
    verifyAdminToken,
    pull,
    push,
    listCloudBibles,
    uploadCloudBible,
    deleteCloudBible,
    fetchCloudBibleJson,
    buildShareLink,
    buildAdminLink,
    buildMagicLink,
    parseMagicLinkHash,
    exportScriptableConfigJson
  };
})(window);
