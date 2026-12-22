/* ============================================================================
 * ReadBible — Offline-First Supabase Cloud Sync Client (Zero-dependency REST)
 * - Syncs personal reading progress, highlights, memos, widget verses & prefs
 * - NEVER uploads Bible text JSONs (local IndexedDB only -> zero copyright risk)
 * - Silently queues offline and auto-flushes when back online
 * - Supports 1-tap Magic Sync Link (#sync=...) & Scriptable bible-cloud.json export
 * ============================================================================ */

(function (global) {
  "use strict";

  const CFG_KEY = "readbible_supabase_cfg_v1";
  const DIRTY_KEY = "readbible_sync_dirty_v1";

  // Pre-filled with user's existing Supabase project (editable anytime in UI)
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

  function buildHeaders(cfg) {
    return {
      apikey: cfg.anonKey,
      Authorization: `Bearer ${cfg.anonKey}`,
      "Content-Type": "application/json"
    };
  }

  async function pull(cfgOverride) {
    const cfg = cfgOverride ? normalizeConfig(cfgOverride) : loadConfig();
    if (!cfg) return null;

    const res = await fetch(`${cfg.url}/rest/v1/rpc/get_readbible`, {
      method: "POST",
      headers: buildHeaders(cfg),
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

    const payload = {
      ...userData,
      updatedAt: new Date().toISOString()
    };

    const res = await fetch(`${cfg.url}/rest/v1/rpc/upsert_readbible`, {
      method: "POST",
      headers: buildHeaders(cfg),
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
    loadConfig,
    saveConfig,
    clearConfig,
    generateSyncKey,
    markDirty,
    isDirty,
    pull,
    push,
    buildMagicLink,
    parseMagicLinkHash,
    exportScriptableConfigJson
  };
})(window);
