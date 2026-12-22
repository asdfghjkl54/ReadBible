/* ============================================================================
 * ReadBible — Main Application Controller
 * Reader (Dual-Translation Stacked/Side-by-Side) · Reading Plan · Search
 * Highlights · Meditation Notes · My Verses · iOS Widget Config & Offline Sync
 * ============================================================================ */

(function () {
  "use strict";

  const TIME_SLOTS = [
    { key: "morning", label: "아침 (05-11)" },
    { key: "afternoon", label: "오후 (11-17)" },
    { key: "evening", label: "저녁 (17-22)" },
    { key: "night", label: "밤 (22-05)" }
  ];

  const WIDGET_MODES = [
    { key: "all", name: "전체 순환", desc: "내 말씀 전체를 순서대로 표시" },
    { key: "favorite", name: "즐겨찾기만", desc: "★ 표시한 핵심 구절만 표시" },
    { key: "category", name: "특정 카테고리", desc: "선택한 상황·감정 구절만 표시" },
    { key: "timeSlot", name: "시간대별", desc: "아침·오후·저녁·밤 맞춤 표시" },
    { key: "reading", name: "통독 이어 읽기", desc: "현재 통독 진도와 이어 읽을 말씀 표시" }
  ];

  const INTERVALS = [
    { min: 15, label: "15분" },
    { min: 30, label: "30분" },
    { min: 60, label: "1시간" },
    { min: 180, label: "3시간" }
  ];

  const HL_LABELS = {
    yellow: "노랑",
    green: "초록",
    blue: "하늘",
    pink: "분홍",
    purple: "보라"
  };

  const THEME_META_COLORS = {
    paper: "#E5E7EB",
    sepia: "#F1EDE4",
    dark: "#111111"
  };

  const FOCUS_PRESETS = {
    calm:   { focusSpeed: 3, focusContrast: 3, focusIntensity: 3 },
    reboot: { focusSpeed: 5, focusContrast: 6, focusIntensity: 5 },
    vivid:  { focusSpeed: 8, focusContrast: 9, focusIntensity: 8 }
  };

  const RIBBON_SLOTS = [
    { key: "ot", label: "구약" },
    { key: "nt", label: "신약" },
    { key: "study", label: "설교·묵상" }
  ];

  const backend = ReadBibleStorage.createBackend();

  const state = {
    env: "pwa",
    activeNav: "reader",
    bibles: [],
    books: BibleEngine.DEFAULT_BOOKS_META,
    userData: ReadBibleStorage.createDefaultUserData(),
    chapterData: null,
    selectedVerses: new Set(), // Set of verseKey strings
    planFilter: "all",
    planViewDayOffset: 0,
    expandedPlanBook: null,
    searchScope: "primary",
    searchShowCompare: true,
    lastSearch: { info: "", items: [], keywords: [] },
    notesSub: "verses", // "verses" | "highlights" | "memos"
    notesFilter: "__all__",
    pickerTestament: "OT",
    pickerSelectedBook: null,
    editingNoteKey: null,
    editingVerse: null,
    deleteConfirmId: null,
    customFonts: [],
    isAdmin: false,
    cloudCatalog: [],
    loadingBibleKey: "",
    userTouchedVersion: false,
    manuscriptMode: "",
    manuscriptAnnounced: {}
  };
  let chapterLoadToken = 0;

  function $(id) { return document.getElementById(id); }

  function esc(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = $("toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 2000);
  }

  function describeLevel(val, labels) {
    if (val <= 3) return `${val} · ${labels[0]}`;
    if (val <= 7) return `${val} · ${labels[1]}`;
    return `${val} · ${labels[2]}`;
  }

  function applyFocusParams() {
    const p = state.userData.prefs;
    const root = document.documentElement;
    const motionOn = p.scrollMotion !== false;
    const speed = Math.max(1, Math.min(10, Number(p.focusSpeed ?? 5)));
    const contrast = Math.max(1, Math.min(10, Number(p.focusContrast ?? 6)));
    const intensity = Math.max(1, Math.min(10, Number(p.focusIntensity ?? 5)));

    root.setAttribute("data-scroll-motion", motionOn ? "on" : "off");

    // 1. Speed -> CSS transition duration (520ms slow .. 88ms snappy)
    const durMs = Math.round(520 - (speed - 1) * 48);
    root.style.setProperty("--scroll-dur", `${durMs}ms`);
    root.style.setProperty("--scroll-cmp-dur", `${durMs + 60}ms`);

    // 2. Contrast -> unlit ink alpha (0.44 soft .. 0.08 stark contrast)
    const unlitAlpha = +(0.46 - (contrast - 1) * 0.042).toFixed(3);
    const cmpAlpha = +(unlitAlpha * 0.78).toFixed(3);

    // 3. Intensity -> passed verse recession + active verse micro-shift + sapphire bar opacity
    const passedAlpha = +(0.90 - (intensity - 1) * 0.056).toFixed(3);
    const shiftPx = +(intensity <= 2 ? 0 : ((intensity - 2) * 0.55)).toFixed(1);
    const barOpacity = +(intensity <= 2 ? 0 : Math.min(1, (intensity - 1) * 0.11)).toFixed(2);

    const rgb = state.manuscriptMode
      ? "43, 27, 14"
      : (p.theme === "dark" ? "245, 245, 245" : (p.theme === "sepia" ? "20, 18, 16" : "0, 0, 0"));
    root.style.setProperty("--ink-scroll-dim", `rgba(${rgb}, ${unlitAlpha})`);
    root.style.setProperty("--ink-scroll-compare-dim", `rgba(${rgb}, ${cmpAlpha})`);
    root.style.setProperty("--ink-scroll-passed", `rgba(${rgb}, ${passedAlpha})`);
    root.style.setProperty("--focus-shift-x", `${shiftPx}px`);
    root.style.setProperty("--focus-bar-opacity", String(barOpacity));

    // Sync Header button & Drawer UI
    const focusBtn = $("focusModeBtn");
    const focusDot = $("focusBtnDot");
    if (focusBtn) focusBtn.classList.toggle("active", motionOn);
    if (focusDot) focusDot.classList.toggle("hidden", !motionOn);

    const sw = $("focusModeSwitch");
    if (sw) sw.classList.toggle("on", motionOn);
    const wrap = $("focusSlidersWrap");
    if (wrap) wrap.classList.toggle("disabled", !motionOn);

    $("focusSpeedRange").value = speed;
    $("focusContrastRange").value = contrast;
    $("focusIntensityRange").value = intensity;
    $("focusSpeedVal").textContent = describeLevel(speed, ["느림", "보통", "빠름"]);
    $("focusContrastVal").textContent = describeLevel(contrast, ["부드러움", "선명함", "강한 대비"]);
    $("focusIntensityVal").textContent = describeLevel(intensity, ["은은함", "균형", "강렬함"]);

    document.querySelectorAll("#focusPresets [data-preset]").forEach((btn) => {
      const pr = FOCUS_PRESETS[btn.dataset.preset];
      const match = pr && pr.focusSpeed === speed && pr.focusContrast === contrast && pr.focusIntensity === intensity;
      btn.classList.toggle("active", !!match);
    });

    scheduleScrollReveal();
  }

  function renderCustomFontsUI() {
    const row = $("customFontsRow");
    const uploadWrap = $("customFontUploadWrap");
    if (uploadWrap) uploadWrap.classList.toggle("hidden", state.env !== "pwa");
    if (!row) return;
    if (!state.customFonts.length) {
      row.innerHTML = "";
      return;
    }
    const curFont = state.userData.prefs.fontFamily || "sans";
    row.innerHTML = state.customFonts.map((f) => {
      const active = curFont === f.key;
      return `
        <span class="chip ${active ? "active" : ""}" style="display:inline-flex;align-items:center;gap:6px;font-family:'${esc(f.family)}',var(--font-ridi);">
          <button type="button" data-set-custom-font="${esc(f.key)}" style="border:none;background:transparent;padding:0;color:inherit;font:inherit;">${esc(f.name)}</button>
          <button type="button" data-del-custom-font="${esc(f.key)}" title="폰트 삭제" style="border:none;background:transparent;padding:0;color:inherit;opacity:0.65;font-size:14px;">×</button>
        </span>
      `;
    }).join("");
  }

  function applyPrefs() {
    const p = state.userData.prefs;
    const root = document.documentElement;
    root.setAttribute("data-theme", p.theme || "paper");
    const fontKey = p.fontFamily || "sans";
    const customFont = state.customFonts.find((f) => f.key === fontKey);
    if (customFont) {
      root.setAttribute("data-font", "custom");
      root.style.setProperty("--reading-font", `"${customFont.family}", "RIDIBatang", ui-serif, sans-serif`);
    } else {
      root.style.removeProperty("--reading-font");
      root.setAttribute("data-font", fontKey);
    }
    root.style.setProperty("--reading-size", `${p.fontSize || 16}px`);
    root.style.setProperty("--reading-lh", String(p.lineHeight || 1.8));
    const metaTheme = $("metaThemeColor");
    if (metaTheme) {
      const mColor = state.manuscriptMode === "hebrew"
        ? "#DEC89F"
        : state.manuscriptMode === "greek"
          ? "#EBE0C6"
          : (THEME_META_COLORS[p.theme] || "#E5E7EB");
      metaTheme.setAttribute("content", mColor);
    }

    // Sync Display Sheet controls
    document.querySelectorAll("#themeSelector [data-set-theme]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.setTheme === p.theme);
    });
    const msPref = p.manuscriptBg || "auto";
    document.querySelectorAll("#manuscriptBgSelector [data-set-msbg]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.setMsbg === msPref);
    });
    document.querySelectorAll("#fontSelector [data-set-font]").forEach((btn) => {
      const isActive = btn.dataset.setFont === fontKey || (fontKey === "serif" && btn.dataset.setFont === "ridi");
      btn.classList.toggle("btn-primary", isActive);
      btn.style.background = isActive ? "" : "var(--bg)";
    });
    renderCustomFontsUI();
    $("fontSizeVal").textContent = p.fontSize;
    $("fontSizeRange").value = p.fontSize;
    $("lineHeightVal").textContent = Number(p.lineHeight).toFixed(2);
    $("lineHeightRange").value = p.lineHeight;
    applyFocusParams();
  }

  let cloudPushTimer = null;
  let lastCloudSyncTime = "";

  function scheduleCloudPush() {
    if (state.env !== "pwa" || !window.ReadBibleCloud) return;
    const cfg = ReadBibleCloud.loadConfig();
    if (!cfg) return;
    if (!navigator.onLine) {
      ReadBibleCloud.markDirty(true);
      renderCloudSyncUI();
      return;
    }
    clearTimeout(cloudPushTimer);
    cloudPushTimer = setTimeout(async () => {
      try {
        await ReadBibleCloud.push(state.userData, cfg);
        lastCloudSyncTime = new Date().toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" });
        renderCloudSyncUI();
      } catch {
        ReadBibleCloud.markDirty(true);
        renderCloudSyncUI();
      }
    }, 1100);
  }

  function getVisibleBibles() {
    if (state.env !== "pwa" || state.isAdmin) return state.bibles;
    // In Share Mode, strictly show ONLY Supabase shared catalog Bibles (never local/custom/stale entries)
    const cloudOnly = state.bibles.filter((b) => b.cloud);
    if (cloudOnly.length > 0) return cloudOnly;
    const sharedOnly = state.bibles.filter((b) => !b.custom);
    return sharedOnly.length > 0 ? sharedOnly : state.bibles;
  }

  function reconcileBibleKeys() {
    const visible = getVisibleBibles();
    if (!visible.length) return;
    const cfg = state.userData.config;
    if (!visible.some((b) => b.key === cfg.activeBibleKey)) {
      cfg.activeBibleKey = visible[0].key;
    }
    if (visible.length > 1) {
      if (!visible.some((b) => b.key === cfg.compareBibleKey) || cfg.compareBibleKey === cfg.activeBibleKey) {
        const alt = visible.find((b) => b.key !== cfg.activeBibleKey);
        cfg.compareBibleKey = alt ? alt.key : "";
      }
    } else {
      cfg.compareBibleKey = "";
      cfg.compareEnabled = false;
    }
  }

  async function syncWithCloud(opts = {}) {
    if (state.env !== "pwa" || !window.ReadBibleCloud) return false;
    const cfg = opts.cfg || ReadBibleCloud.loadConfig();
    if (!cfg) return false;
    if (!navigator.onLine) {
      if (!opts.silent) showToast("오프라인 상태입니다. 연결 시 자동 동기화됩니다.");
      renderCloudSyncUI();
      return false;
    }

    try {
      const remote = await ReadBibleCloud.pull(cfg);
      const localCompletedCnt = Object.keys(state.userData.reading.completed || {}).length;
      const localNotesCnt = Object.keys(state.userData.notes || {}).length + Object.keys(state.userData.highlights || {}).length;
      const localHasProgress = localCompletedCnt > 0 || localNotesCnt > 0 || (state.userData.verses || []).length > 3;

      if (remote && remote.data && (!opts.preferLocal || !localHasProgress)) {
        const remoteTs = Date.parse(remote.updatedAt || remote.data.updatedAt || 0) || 0;
        const localTs = Date.parse(state.userData.updatedAt || 0) || 0;
        if (opts.forcePull || remoteTs >= localTs || !localHasProgress) {
          const prevActive = state.userData.config.activeBibleKey;
          const prevCompare = state.userData.config.compareBibleKey;
          const prevCmpOn = state.userData.config.compareEnabled;
          const prevLayout = state.userData.config.compareLayout;
          state.userData = ReadBibleStorage.normalizeUserData(remote.data);
          if (state.userTouchedVersion && !opts.forcePull) {
            state.userData.config.activeBibleKey = prevActive;
            state.userData.config.compareBibleKey = prevCompare;
            state.userData.config.compareEnabled = prevCmpOn;
            state.userData.config.compareLayout = prevLayout;
          }
          reconcileBibleKeys();
          state.userData.updatedAt = remote.updatedAt || new Date().toISOString();
          await backend.saveUserData(state.userData);
          applyPrefs();
          renderVersionControls();
          const cur = state.userData.reading.current || { b: 0, c: 1 };
          await loadChapter(cur.b, cur.c, null, { preserveScroll: true });
        } else {
          await ReadBibleCloud.push(state.userData, cfg);
        }
      } else {
        await ReadBibleCloud.push(state.userData, cfg);
      }

      ReadBibleCloud.markDirty(false);
      lastCloudSyncTime = new Date().toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" });
      renderCloudSyncUI();
      if (state.activeNav === "plan") renderPlan();
      if (state.activeNav === "notes") renderNotes();
      if (!opts.silent) showToast("Supabase 클라우드 동기화 완료");
      return true;
    } catch (err) {
      renderCloudSyncUI();
      if (!opts.silent) showToast(err.message || "클라우드 동기화 실패");
      return false;
    }
  }

  function applyAdminModeUI() {
    const isAdmin = !!state.isAdmin && state.env === "pwa";
    $("adminHeaderPill").classList.toggle("hidden", !isAdmin);
    $("adminOnlySections").classList.toggle("hidden", !isAdmin);
    $("versionSheetAddWrap").classList.toggle("hidden", !isAdmin);
    reconcileBibleKeys();
    renderVersionControls();
    if (isAdmin) refreshAdminCloudBibles();
  }

  function openAdminAuthSheet() {
    $("adminPasscodeInput").value = "";
    $("adminAuthStatus").textContent = "";
    $("adminAuthSheet").classList.remove("hidden");
    setTimeout(() => $("adminPasscodeInput").focus(), 60);
  }

  function closeAdminAuthSheet() {
    $("adminAuthSheet").classList.add("hidden");
  }

  async function refreshAdminCloudBibles() {
    if (!window.ReadBibleCloud) return;
    const listEl = $("adminCloudBiblesList");
    if (!listEl) return;
    listEl.innerHTML = '<div style="font-size:13px;color:var(--ink-muted);">공유 역본 목록 확인 중...</div>';
    try {
      const rows = await ReadBibleCloud.listCloudBibles();
      state.cloudCatalog = rows;
      if (!rows.length) {
        listEl.innerHTML = '<div style="font-size:13px;color:var(--ink-muted);padding:6px 0;">아직 업로드된 공유 역본이 없습니다. 아래에서 성경 JSON을 올려주세요.</div>';
        return;
      }
      listEl.innerHTML = rows.map((r) => {
        const mb = r.size_bytes ? `${(r.size_bytes / (1024 * 1024)).toFixed(1)}MB` : "";
        return `
          <div class="toggle-row" style="padding:8px 0;">
            <div>
              <div style="font-weight:500;font-size:14px;">${esc(r.label)} <span class="ver-pill">${esc(r.short_label)}</span></div>
              <div style="font-size:12px;color:var(--ink-muted);">${(r.verse_count || 0).toLocaleString()}절 ${mb ? `· ${mb}` : ""}</div>
            </div>
            <button class="btn btn-danger btn-sm" type="button" data-admin-del-cloud="${esc(r.key)}" data-admin-del-path="${esc(r.storage_path || "")}">삭제</button>
          </div>
        `;
      }).join("");
    } catch {
      listEl.innerHTML = '<div style="font-size:13px;color:var(--danger);">목록 조회 실패 (supabase-setup.sql 실행 여부를 확인해 주세요)</div>';
    }
  }

  function renderCloudSyncUI() {
    const card = $("cloudSyncCard");
    if (!card || !window.ReadBibleCloud) return;
    if (state.env === "scriptable") {
      $("cloudStatusText").textContent = "Scriptable (iCloud bible-cloud.json 자동 연동)";
      $("cloudStatusDot").classList.remove("hidden");
      return;
    }

    const cfg = ReadBibleCloud.loadConfig();
    const defaults = ReadBibleCloud.getDefaults();
    const isConnected = !!cfg;

    if (!$("cloudUrlInput").value) $("cloudUrlInput").value = (cfg && cfg.url) || defaults.url || "";
    if (!$("cloudKeyInput").value) $("cloudKeyInput").value = (cfg && cfg.anonKey) || defaults.anonKey || "";
    if (cfg && !$("cloudSyncKeyInput").value) $("cloudSyncKeyInput").value = cfg.syncKey;

    $("cloudStatusDot").classList.toggle("hidden", !isConnected);
    if (!isConnected) {
      $("cloudStatusText").textContent = "미연결 (로컬 오프라인 모드)";
      $("cloudLastSync").textContent = "";
    } else if (!navigator.onLine) {
      $("cloudStatusText").textContent = "연결됨 · 오프라인 대기 중";
      $("cloudLastSync").textContent = ReadBibleCloud.isDirty() ? "미전송 변경 있음" : "동기화됨";
    } else {
      $("cloudStatusText").textContent = "자동 동기화 연결됨";
      $("cloudLastSync").textContent = lastCloudSyncTime ? `최근 ${lastCloudSyncTime}` : "";
    }

    $("cloudSyncNowBtn").classList.toggle("hidden", !isConnected);
    $("cloudCopyLinkBtn").classList.toggle("hidden", !isConnected);
    $("cloudExportScriptableBtn").classList.toggle("hidden", !isConnected);
    applyAdminModeUI();
  }

  async function saveState(toastMsg) {
    state.userData.updatedAt = new Date().toISOString();
    await backend.saveUserData(state.userData);
    scheduleCloudPush();
    if (toastMsg) showToast(toastMsg);
  }

  // --- Easter Egg: Ancient Parchment / Dead Sea Scroll Mode (Solo Hebrew or Greek) ---
  function detectSoloAncientLang() {
    if (state.activeNav !== "reader" || !state.chapterData) return "";
    const cfg = state.userData.config;
    const compareOn = !!cfg.compareEnabled && !!state.chapterData.compareLabel;
    if (compareOn) return "";
    const label = state.chapterData.primaryLabel || "";
    if (/히브리|hebrew/i.test(label)) return "hebrew";
    if (/헬라어|greek|\bTR\b/i.test(label)) return "greek";
    return "";
  }

  function computeManuscriptMode() {
    const lang = detectSoloAncientLang();
    if (!lang) return "";
    const pref = state.userData.prefs.manuscriptBg || "auto";
    if (pref === "off") return "";
    if (pref === "hebrew" || pref === "greek") return pref;
    return lang;
  }

  function syncManuscriptEasterEgg() {
    const next = computeManuscriptMode();
    const prev = state.manuscriptMode;
    state.manuscriptMode = next;
    const root = document.documentElement;
    if (next) root.setAttribute("data-manuscript", next);
    else root.removeAttribute("data-manuscript");

    const metaTheme = $("metaThemeColor");
    if (metaTheme) {
      const mColor = next === "hebrew"
        ? "#DEC89F"
        : next === "greek"
          ? "#EBE0C6"
          : (THEME_META_COLORS[state.userData.prefs.theme] || "#E5E7EB");
      metaTheme.setAttribute("content", mColor);
    }
    if (next !== prev) {
      applyFocusParams();
      if (next && !state.manuscriptAnnounced[next]) {
        state.manuscriptAnnounced[next] = true;
        showToast(next === "hebrew" ? "사해 사본 양피지 모드가 열렸습니다" : "고대 사본 양피지 모드가 열렸습니다");
      }
    }
    return next;
  }

  // --- Navigation ---
  function switchNav(nav) {
    state.activeNav = nav;
    clearSelection();
    $("focusDrawer").classList.add("hidden");
    if (window.ReadBibleKids) ReadBibleKids.stopSpeaking();
    document.documentElement.setAttribute("data-kids-mode", nav === "kids" ? "on" : "off");
    syncManuscriptEasterEgg();
    document.querySelectorAll(".nav-item").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.nav === nav);
    });
    ["reader", "plan", "search", "notes", "widget", "kids"].forEach((id) => {
      $(`view-${id}`).classList.toggle("hidden", id !== nav);
    });

    const isReader = nav === "reader";
    $("topbarReader").classList.toggle("hidden", !isReader);
    $("topbarOther").classList.toggle("hidden", isReader);

    if (nav === "plan") renderPlan();
    if (nav === "notes") renderNotes();
    if (nav === "widget") renderWidgetTab();
    if (nav === "search") updateSearchScopeLabels();
    if (nav === "kids") renderKidsMode();
    const progBar = $("readingProgressBar");
    if (progBar && !isReader) progBar.style.width = "0%";
    window.scrollTo({ top: 0, behavior: "instant" });
    if (isReader) scheduleScrollReveal();
  }

  // --- Offline Status ---
  function updateOfflineBadge() {
    const allReady = state.bibles.length > 0 && state.bibles.every((b) => b.offlineReady);
    const el = $("offlineBadgeText");
    if (state.env === "scriptable") {
      el.textContent = "iCloud 로컬 오프라인";
    } else if (allReady) {
      el.textContent = "오프라인 준비 완료";
    } else {
      const readyCnt = state.bibles.filter((b) => b.offlineReady).length;
      el.textContent = `오프라인 ${readyCnt}/${state.bibles.length}`;
    }
  }

  // --- Version Selectors & Dedicated Main/Compare Picker Sheet ---
  function renderVersionControls() {
    const cfg = state.userData.config;
    const list = getVisibleBibles();
    const hasAny = list.length > 0;
    const hasMulti = list.length > 1;
    const compareOn = hasMulti && !!cfg.compareEnabled && !!cfg.compareBibleKey;

    const mainBible = list.find((b) => b.key === cfg.activeBibleKey) || list[0];

    $("versionStrip").classList.toggle("hidden", !hasAny);
    $("mainVerBtnLabel").textContent = mainBible ? mainBible.label : "역본 없음";
    $("swapVersionsBtn").classList.toggle("hidden", !compareOn);
    $("compareLayoutSeg").classList.toggle("hidden", !compareOn);

    // 1-Tap Compare Quick Pills (all non-main translations right in the top bar)
    const quickWrap = $("compareQuickPills");
    const otherBibles = list.filter((b) => b.key !== cfg.activeBibleKey);
    if (otherBibles.length > 0) {
      quickWrap.innerHTML = otherBibles.map((b) => {
        const isActive = compareOn && b.key === cfg.compareBibleKey;
        const isLoading = state.loadingBibleKey === b.key;
        const label = b.shortLabel || b.label;
        return `<button class="cmp-quick-chip ${isActive ? "active" : ""} ${isLoading ? "loading" : ""}" type="button" data-quick-compare="${esc(b.key)}" title="${isActive ? "한 번 더 탭하면 대조 끄기" : `${esc(b.label)} 대조 켜기`}">${esc(label)}${isLoading ? "…" : ""}</button>`;
      }).join("");
    } else {
      quickWrap.innerHTML = "";
    }

    const optionsHtml = list.map((b) =>
      `<option value="${esc(b.key)}">${esc(b.label)}</option>`
    ).join("");

    const pSel = $("sheetPrimaryVer");
    pSel.innerHTML = optionsHtml || `<option value="">역본 없음</option>`;
    if (cfg.activeBibleKey) pSel.value = cfg.activeBibleKey;

    const cSel = $("sheetCompareVer");
    cSel.innerHTML = hasMulti
      ? `<option value="__none__">사용 안 함 (단일 역본)</option>` + optionsHtml
      : `<option value="__none__">비교 역본 없음 (파일 추가 가능)</option>`;
    cSel.value = compareOn ? cfg.compareBibleKey : "__none__";
    cSel.disabled = !hasMulti;

    const layoutVal = cfg.compareLayout || "stacked";
    document.querySelectorAll("#compareLayoutSeg button, #versionSheetLayoutSeg button").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.layout === layoutVal);
    });

    if (!$("versionSheet").classList.contains("hidden")) {
      renderVersionSheet();
    }
  }

  function openVersionSheet() {
    renderVersionSheet();
    $("versionSheet").classList.remove("hidden");
  }

  function closeVersionSheet() {
    $("versionSheet").classList.add("hidden");
  }

  function renderVersionSheet() {
    const cfg = state.userData.config;
    const list = getVisibleBibles();
    const hasMulti = list.length > 1;
    const compareOn = hasMulti && !!cfg.compareEnabled && !!cfg.compareBibleKey;

    $("versionSheetMainList").innerHTML = list.map((b) => {
      const active = b.key === cfg.activeBibleKey;
      return `
        <button class="ver-option-btn ${active ? "active" : ""}" type="button" data-pick-main="${esc(b.key)}">
          <span>${esc(b.label)}${b.custom ? ' <span style="font-size:11px;opacity:0.65;">(로컬 전용)</span>' : ""}</span>
          <span class="ver-option-meta">${active ? "✓ 메인" : "메인으로"}</span>
        </button>
      `;
    }).join("") || '<div style="font-size:13.5px;color:var(--ink-muted);">불러온 역본이 없습니다.</div>';

    const cmpSwitch = $("versionSheetCompareSwitch");
    const cmpBadge = $("versionSheetCompareBadge");
    const cmpListEl = $("versionSheetCompareList");

    cmpSwitch.classList.toggle("on", compareOn);
    cmpSwitch.disabled = !hasMulti;
    if (compareOn) {
      const cmpObj = list.find((b) => b.key === cfg.compareBibleKey);
      cmpBadge.textContent = `ON · ${cmpObj ? (cmpObj.shortLabel || cmpObj.label) : ""}`;
      cmpBadge.style.background = "var(--cta-bg)";
      cmpBadge.style.color = "var(--cta-ink)";
    } else {
      cmpBadge.textContent = "OFF · 단일 보기";
      cmpBadge.style.background = "var(--bg)";
      cmpBadge.style.color = "var(--ink-muted)";
    }

    cmpListEl.classList.toggle("is-off", !compareOn);
    cmpListEl.innerHTML = list.map((b) => {
      const active = compareOn && b.key === cfg.compareBibleKey;
      const isMain = b.key === cfg.activeBibleKey;
      const metaLabel = active
        ? "✓ 대조 중"
        : (isMain ? "현재 메인 (탭 시 맞바꾸기)" : (compareOn ? "대조로 변경" : "탭하여 대조 켜기"));
      return `
        <button class="ver-option-btn ${active ? "active" : ""}" type="button" data-pick-compare="${esc(b.key)}">
          <span>${esc(b.label)}${b.custom ? ' <span style="font-size:11px;opacity:0.65;">(로컬 전용)</span>' : ""}</span>
          <span class="ver-option-meta">${metaLabel}</span>
        </button>
      `;
    }).join("") || '<div style="font-size:13.5px;color:var(--ink-muted);">비교할 두 번째 역본이 없습니다.</div>';

    $("versionSheetSwapBtn").disabled = !compareOn;
    $("versionSheetAddWrap").classList.toggle("hidden", !(state.isAdmin && state.env === "pwa"));

    const layoutVal = cfg.compareLayout || "stacked";
    document.querySelectorAll("#versionSheetLayoutSeg button").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.layout === layoutVal);
    });
  }

  // --- Reader ---
  function renderEmptyBibleOnboarding() {
    $("readerHero").classList.remove("hidden");
    $("readerChapterFooter").classList.remove("hidden");
    $("chapterHeadingTitle").textContent = "성경 파일 연결";
    $("chapterVerMeta").textContent = "최초 1회 기기에 저장하면 이후 완전 오프라인(데이터 0)으로 동작합니다.";
    $("sideHeader").classList.add("hidden");
    $("verseList").innerHTML = `
      <div class="card" style="margin-top:8px;">
        <div style="font-size:16px;font-weight:500;color:var(--ink);margin-bottom:8px;">내 성경 역본 불러오기 (복수 선택 가능)</div>
        <p style="margin:0 0 18px;font-size:14px;color:var(--ink-compare);line-height:1.7;">
          보유하신 <code>bible.json</code>과 <code>킹제임스흠정역.json</code>(또는 TXT·CSV)을 한 번만 선택하면 브라우저 내부(IndexedDB)에 영구 저장됩니다.<br/>
          서버로 전송되지 않으며 비행기 모드에서도 두 역본 대조가 그대로 동작합니다.
        </p>
        <label class="btn btn-primary" style="cursor:pointer;">
          성경 파일 선택하기 (2개 동시 선택 가능)
          <input type="file" id="onboardingBibleInput" accept=".json,.txt,.csv,.tsv" multiple class="hidden" />
        </label>
      </div>
    `;
    $("prevChapterBtn").disabled = true;
    $("nextChapterBtn").disabled = true;
    $("toggleCompleteBtn").disabled = true;
  }

  async function importBibleFiles(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    let added = 0;
    for (const file of files) {
      try {
        showToast(`"${file.name}" 불러오는 중...`);
        const text = await file.text();
        await backend.addCustomBible(file.name, text);
        added++;
      } catch (err) {
        showToast(`${file.name}: ${err.message || "해석 실패"}`);
      }
    }
    if (added > 0) {
      const boot = backend.getBootstrapState();
      state.bibles = boot.bibles;
      state.userData = boot.userData;
      $("toggleCompleteBtn").disabled = false;
      renderVersionControls();
      updateOfflineBadge();
      updateSearchScopeLabels();
      const cur = state.userData.reading.current || { b: 0, c: 1 };
      await loadChapter(cur.b, cur.c);
      if (state.activeNav === "widget") renderWidgetTab();
      showToast(`${added}개 역본이 기기에 오프라인 저장되었습니다`);
    }
  }

  async function loadChapter(b, c, scrollToVerse, opts = {}) {
    if (!state.bibles.length) {
      renderEmptyBibleOnboarding();
      return;
    }
    const meta = state.books[b] || BibleEngine.DEFAULT_BOOKS_META[b];
    const safeC = Math.max(1, Math.min(c, meta.c));
    const myToken = ++chapterLoadToken;
    const savedScrollY = opts.preserveScroll ? (window.scrollY || window.pageYOffset || 0) : 0;
    clearSelection();

    state.userData.reading.current = { b, c: safeC, v: scrollToVerse || 1 };
    const cfg = state.userData.config;
    const versionSnapshot = {
      activeBibleKey: cfg.activeBibleKey,
      compareBibleKey: cfg.compareBibleKey,
      compareEnabled: !!cfg.compareEnabled
    };
    let data;
    try {
      data = await backend.getChapter(b, safeC, versionSnapshot);
    } catch (err) {
      if (myToken !== chapterLoadToken) return;
      state.loadingBibleKey = "";
      renderVersionControls();
      showToast(navigator.onLine ? (err.message || "역본 불러오기 실패") : "오프라인 상태입니다. 온라인일 때 1회 열면 기기에 저장됩니다.");
      return;
    }

    // Ignore stale response if user already tapped another translation/chapter
    if (myToken !== chapterLoadToken) return;

    state.loadingBibleKey = "";
    state.chapterData = data;

    // Track recent 10 chapters history (#6)
    const hist = Array.isArray(state.userData.reading.history) ? state.userData.reading.history : [];
    const nextHist = [{ b, c: safeC }, ...hist.filter((h) => !(h.b === b && h.c === safeC))].slice(0, 10);
    state.userData.reading.history = nextHist;

    // Save compact snippet for iOS Widget ("reading" mode)
    const firstVerse = data.verses[0];
    if (firstVerse) {
      state.userData.reading.currentSnippet = {
        ref: `${data.book.n} ${safeC}:${firstVerse.v}`,
        chapterRef: `${data.book.n} ${safeC}장`,
        text: firstVerse.primaryText,
        compareText: firstVerse.compareText || ""
      };
    }
    saveState();
    renderVersionControls();
    renderChapter();

    if (scrollToVerse) {
      requestAnimationFrame(() => scrollToVerseNumber(scrollToVerse));
    } else if (opts.preserveScroll) {
      window.scrollTo({ top: savedScrollY, behavior: "instant" });
      updateScrollReveal();
    } else {
      window.scrollTo({ top: 0, behavior: "instant" });
      updateScrollReveal();
    }
  }

  // --- Reboot Scroll-Driven Dynamic Ink Reveal Engine ---
  let scrollItemsCache = [];
  let scrollRafPending = false;

  const HEBREW_RE = /[\u0590-\u05FF]/;
  const MORPH_TOKEN_RE = /^(?:G\d+|H\d+|[A-Z]{1,4}-[A-Z0-9-]+|CONJ|PREP|ADV|PRT|INJ|HEB|ARAM|COND|T-[A-Z0-9-]+)$/;

  function renderTrInterlinearHtml(text, wordCls, bookIdx, chNum, verseNum, includeHeader) {
    if (!window.ReadBibleStudy || !ReadBibleStudy.parseTrParsedVerse) {
      return wrapRevealWords(text, wordCls, true);
    }
    const words = ReadBibleStudy.parseTrParsedVerse(text);
    const chips = words.map((w) => `
      <span class="il-word" data-il-word="${esc(w.word)}" data-il-strong="${esc(w.strong)}" data-il-aux="${esc(w.auxStrong)}" data-il-morph="${esc(w.morph)}" data-il-ko="${esc(w.ko)}" data-il-lat="${esc(w.latin)}" data-il-b="${bookIdx}" data-il-c="${chNum}" data-il-v="${esc(verseNum)}">
        <span class="il-gk ${wordCls}">${esc(w.word)}</span>
        <span class="il-pron">${esc(w.ko)}</span>
        <span class="il-morph">${esc(w.morphShort || w.morph)}</span>
        ${w.strong ? `<span class="il-strong">${esc(w.strong)}</span>` : ""}
      </span>
    `).join("");

    if (!includeHeader) return `<div class="il-flow">${chips}</div>`;
    return `
      <div class="il-verse-head">
        <span class="verse-num">${esc(verseNum)}</span>
        <button class="il-table-btn" type="button" data-open-il-table="${esc(verseNum)}">행간 분해표 ⊞</button>
      </div>
      <div class="il-flow">${chips}</div>
    `;
  }

  function wrapRevealWords(text, cls, isParsedMode) {
    const parts = String(text || "").split(/(\s+)/);
    let out = "";
    for (let i = 0; i < parts.length; i++) {
      const tok = parts[i];
      if (!tok) continue;
      if (/^\s+$/.test(tok)) out += tok;
      else if (isParsedMode && MORPH_TOKEN_RE.test(tok)) out += `<span class="morph-tok" data-morph="${esc(tok)}">${esc(tok)}</span>`;
      else out += `<span class="${cls}">${esc(tok)}</span>`;
    }
    return out;
  }

  function rebuildScrollCache() {
    scrollItemsCache = Array.from(document.querySelectorAll("#verseList .verse-item")).map((el) => ({
      el,
      pWords: Array.from(el.querySelectorAll(".rw")),
      cWords: Array.from(el.querySelectorAll(".rw-cmp"))
    }));
    updateScrollReveal();
  }

  function scheduleScrollReveal() {
    if (scrollRafPending) return;
    scrollRafPending = true;
    requestAnimationFrame(() => {
      scrollRafPending = false;
      updateScrollReveal();
    });
  }

  function updateScrollReveal() {
    const progBar = $("readingProgressBar");
    const docEl = document.documentElement;
    const maxScroll = Math.max(1, docEl.scrollHeight - window.innerHeight);
    const scrollY = Math.max(0, window.scrollY || window.pageYOffset || 0);

    if (progBar) {
      progBar.style.width = state.activeNav === "reader"
        ? `${Math.min(100, (scrollY / maxScroll) * 100).toFixed(1)}%`
        : "0%";
    }

    if (state.activeNav !== "reader" || state.userData.prefs.scrollMotion === false || !scrollItemsCache.length) {
      return;
    }

    const vh = window.innerHeight || 800;
    const speed = Math.max(1, Math.min(10, Number(state.userData.prefs.focusSpeed ?? 5)));
    const intensity = Math.max(1, Math.min(10, Number(state.userData.prefs.focusIntensity ?? 5)));
    // Higher speed -> narrower sweep band (words reveal faster per px scrolled)
    const bandMult = 1.65 - (speed - 1) * 0.11;
    // Higher intensity -> tighter focus spotlight & more distinct compare cascade lag
    const passedOffset = Math.round(160 - (intensity - 1) * 14);
    const cmpLag = 0.04 + (intensity - 1) * 0.025;

    // Adaptive focal band: top starts generous so v1-v2 open crisp; bottom sweeps down so last verses finish lighting up
    let focusY = vh * 0.46;
    if (scrollY < 160) {
      const topT = 1 - (scrollY / 160);
      focusY = vh * (0.46 + topT * 0.14);
    }
    const remaining = maxScroll - scrollY;
    if (remaining < 240) {
      const botT = 1 - Math.max(0, remaining) / 240;
      focusY = focusY + (vh + 120 - focusY) * botT;
    }

    let closestIdx = -1;
    let closestDist = Infinity;

    for (let i = 0; i < scrollItemsCache.length; i++) {
      const item = scrollItemsCache[i];
      const rect = item.el.getBoundingClientRect();

      // Above viewport -> fully revealed & gently passed
      if (rect.bottom < -40) {
        if (!item.el.classList.contains("is-passed")) {
          for (let w = 0; w < item.pWords.length; w++) item.pWords[w].classList.add("lit");
          for (let w = 0; w < item.cWords.length; w++) item.cWords[w].classList.add("lit");
          item.el.classList.add("is-passed");
          item.el.classList.remove("is-focus");
        }
        continue;
      }

      // Well below viewport -> unlit
      if (rect.top > vh + 100) {
        if (item.el.classList.contains("is-passed") || item.el.classList.contains("is-focus") || (item.pWords[0] && item.pWords[0].classList.contains("lit"))) {
          for (let w = 0; w < item.pWords.length; w++) item.pWords[w].classList.remove("lit");
          for (let w = 0; w < item.cWords.length; w++) item.cWords[w].classList.remove("lit");
          item.el.classList.remove("is-passed", "is-focus");
        }
        continue;
      }

      // Inside active viewport band -> scrub word-by-word dynamically!
      const band = Math.max(rect.height * bandMult, vh * (0.14 * bandMult));
      const rawP = (focusY - rect.top + 32) / band;
      const p = rawP < 0 ? 0 : rawP > 1 ? 1 : rawP;

      const pLitCount = Math.ceil(p * item.pWords.length);
      for (let w = 0; w < item.pWords.length; w++) {
        item.pWords[w].classList.toggle("lit", w < pLitCount);
      }

      if (item.cWords.length) {
        const pCmp = p <= cmpLag ? 0 : Math.min(1, (p - cmpLag) / (1 - cmpLag));
        const cLitCount = Math.ceil(pCmp * item.cWords.length);
        for (let w = 0; w < item.cWords.length; w++) {
          item.cWords[w].classList.toggle("lit", w < cLitCount);
        }
      }

      const centerY = rect.top + rect.height * 0.5;
      const dist = Math.abs(centerY - Math.min(focusY, vh * 0.52));
      if (dist < closestDist) {
        closestDist = dist;
        closestIdx = i;
      }

      item.el.classList.toggle("is-passed", rect.bottom < focusY - passedOffset);
      item.el.classList.remove("is-focus");
    }

    if (closestIdx >= 0) {
      scrollItemsCache[closestIdx].el.classList.add("is-focus");
      scrollItemsCache[closestIdx].el.classList.remove("is-passed");
    }
  }

  function renderChapter() {
    const data = state.chapterData;
    if (!data) return;
    $("readerHero").classList.remove("hidden");
    $("readerChapterFooter").classList.remove("hidden");
    const cfg = state.userData.config;
    const compareOn = !!cfg.compareEnabled && !!data.compareLabel;
    const isSide = compareOn && cfg.compareLayout === "side";
    const chKey = `${data.b}-${data.c}`;
    const isDone = !!state.userData.reading.completed[chKey];

    const title = `${data.book.n} ${data.c}장`;
    $("currentChapterTitle").textContent = title;
    $("chapterHeadingTitle").textContent = title;
    $("currentChapterDoneMark").classList.toggle("hidden", !isDone);

    const msMode = syncManuscriptEasterEgg();
    const ancientLang = detectSoloAncientLang();
    if (compareOn) {
      $("chapterVerMeta").textContent = `메인 ${data.primaryLabel} · 대조 ${data.compareLabel}`;
    } else if (ancientLang) {
      const badge = msMode === "hebrew"
        ? '<span class="manuscript-badge">사해 사본 · Qumran Scroll</span>'
        : (msMode === "greek" ? '<span class="manuscript-badge">고대 사본 · Codex Vellum</span>' : "");
      const activeBg = msMode || "off";
      $("chapterVerMeta").innerHTML =
        `<div>${esc(data.primaryLabel)}${badge}</div>` +
        `<div class="manuscript-bg-bar" role="group" aria-label="사본 배경 선택">` +
          `<button class="manuscript-bg-pill ${activeBg === "hebrew" ? "active" : ""}" type="button" data-quick-msbg="hebrew">사해 사본</button>` +
          `<button class="manuscript-bg-pill ${activeBg === "greek" ? "active" : ""}" type="button" data-quick-msbg="greek">고대 양피지</button>` +
          `<button class="manuscript-bg-pill ${activeBg === "off" ? "active" : ""}" type="button" data-quick-msbg="off">일반 배경</button>` +
        `</div>`;
    } else {
      $("chapterVerMeta").textContent = data.primaryLabel;
    }

    // Quick verse jump bar for long chapters (>= 20 verses, wraps cleanly + direct verse input) (#8)
    const jumpBar = $("verseJumpBar");
    if (jumpBar) {
      const maxV = data.verses.reduce(
        (m, r) => Math.max(m, Number(r.vEnd) || Number(r.vStart) || 0),
        data.verses.length
      );
      if (maxV >= 20) {
        const step = maxV > 95 ? 20 : maxV > 45 ? 15 : 10;
        const marks = [1];
        for (let v = step; v < maxV; v += step) marks.push(v);
        if (marks[marks.length - 1] !== maxV) marks.push(maxV);
        jumpBar.innerHTML =
          `<span class="verse-jump-label">절 이동</span>` +
          marks.map((v) => `<button class="verse-jump-pill" type="button" data-jump-verse="${v}">${v}절</button>`).join("") +
          `<form class="verse-jump-form" id="verseJumpForm">` +
            `<input class="verse-jump-input" id="verseJumpInput" type="number" min="1" max="${maxV}" inputmode="numeric" placeholder="1-${maxV}" aria-label="절 번호 직접 입력" />` +
            `<button class="verse-jump-go" type="submit">이동</button>` +
          `</form>`;
        jumpBar.classList.remove("hidden");
      } else {
        jumpBar.classList.add("hidden");
        jumpBar.innerHTML = "";
      }
    }

    $("sideHeader").classList.toggle("hidden", !isSide);
    if (isSide) {
      $("sideColPrimary").innerHTML = `<span class="side-role-tag">메인</span>${esc(data.primaryLabel)}`;
      $("sideColCompare").innerHTML = `<span class="side-role-tag">대조</span>${esc(data.compareLabel)}`;
    }

    const savedRefSet = new Set(state.userData.verses.map((v) => `${v.b}-${v.c}-${v.v}`));
    const savedRefStrSet = new Set(state.userData.verses.map((v) => v.ref));
    const highlights = state.userData.highlights || {};
    const notes = state.userData.notes || {};

    const listEl = $("verseList");
    const isPrimaryParsed = /분해|parsed/i.test(data.primaryLabel || "");
    const isCompareParsed = /분해|parsed/i.test(data.compareLabel || "");
    const primaryIsOTOnly = /구약|히브리/i.test(data.primaryLabel || "");
    const primaryIsNTOnly = /신약|헬라어|TR/i.test(data.primaryLabel || "");
    const compareIsOTOnly = /구약|히브리/i.test(data.compareLabel || "");
    const compareIsNTOnly = /신약|헬라어|TR/i.test(data.compareLabel || "");

    const compareMissingAll = compareOn && data.verses.length > 0 && data.verses.every(
      (r) => !r.compareText || r.compareText === "(해당 절 없음)"
    );
    const effectiveCompareOn = compareOn && !compareMissingAll;
    const effectiveIsSide = effectiveCompareOn && cfg.compareLayout === "side";
    $("sideHeader").classList.toggle("hidden", !effectiveIsSide);
    listEl.classList.toggle("is-comparing", effectiveCompareOn);

    if (!data.verses.length) {
      if (primaryIsNTOnly && data.b < 39) {
        listEl.innerHTML = `
          <div class="testament-notice">
            <span><b>${esc(data.primaryLabel)}</b>은 신약(마태복음~요한계시록) 전용 원어 본문입니다.</span>
            <button class="btn btn-primary btn-sm" type="button" data-quick-jump-b="39" data-quick-jump-c="1">마태복음 1장 보기 →</button>
          </div>
        `;
      } else if (primaryIsOTOnly && data.b >= 39) {
        listEl.innerHTML = `
          <div class="testament-notice">
            <span><b>${esc(data.primaryLabel)}</b>은 구약(창세기~말라기) 전용 원어 본문입니다.</span>
            <button class="btn btn-primary btn-sm" type="button" data-quick-jump-b="0" data-quick-jump-c="1">창세기 1장 보기 →</button>
          </div>
        `;
      } else {
        listEl.innerHTML = '<div class="empty">이 장의 본문 데이터가 없습니다.</div>';
      }
    } else {
      let topNotice = "";
      if (compareMissingAll) {
        if (compareIsNTOnly && data.b < 39) {
          topNotice = `
            <div class="testament-notice">
              <span>대조 역본 <b>${esc(data.compareLabel)}</b>은 신약 전용입니다.</span>
              <button class="btn btn-sm" type="button" data-quick-jump-b="39" data-quick-jump-c="1" style="background:var(--bg);">마태복음 1장 보기 →</button>
            </div>
          `;
        } else if (compareIsOTOnly && data.b >= 39) {
          topNotice = `
            <div class="testament-notice">
              <span>대조 역본 <b>${esc(data.compareLabel)}</b>은 구약 전용입니다.</span>
              <button class="btn btn-sm" type="button" data-quick-jump-b="0" data-quick-jump-c="1" style="background:var(--bg);">창세기 1장 보기 →</button>
            </div>
          `;
        }
      }

      listEl.innerHTML = topNotice + data.verses.map((row) => {
        const hl = highlights[row.verseKey];
        const note = notes[row.verseKey];
        const refStr = `${data.book.n} ${data.c}:${row.v}`;
        const isSaved = savedRefSet.has(row.verseKey) || savedRefStrSet.has(refStr);
        const isSel = state.selectedVerses.has(row.verseKey);
        const pOmitted = row.primaryText === "(없음)" || row.primaryText === "(해당 절 없음)";
        const cOmitted = row.compareText === "(없음)" || row.compareText === "(해당 절 없음)";
        const pRtl = HEBREW_RE.test(row.primaryText || "");
        const cRtl = effectiveCompareOn && HEBREW_RE.test(row.compareText || "");

        const pHtml = `${row.primaryPara ? '<span class="para-mark">¶</span>' : ""}${pOmitted ? `<span class="verse-omitted">${esc(row.primaryText)}</span>` : wrapRevealWords(row.primaryText, "rw", isPrimaryParsed)}`;
        const cHtml = effectiveCompareOn
          ? `${row.comparePara ? '<span class="para-mark">¶</span>' : ""}${cOmitted ? `<span class="verse-omitted">${esc(row.compareText)}</span>` : wrapRevealWords(row.compareText, "rw-cmp", isCompareParsed)}`
          : "";

        let bodyHtml = "";
        if (effectiveIsSide) {
          bodyHtml = `
            <div class="verse-side-grid">
              <div class="verse-side-col ${pRtl ? "is-rtl" : ""}" ${pRtl ? 'dir="rtl"' : ""}><span class="verse-num">${esc(row.v)}</span>${pHtml}</div>
              <div class="verse-side-col secondary ${cRtl ? "is-rtl" : ""}" ${cRtl ? 'dir="rtl"' : ""}><span class="verse-num">${esc(row.v)}</span>${cHtml}</div>
            </div>
          `;
        } else if (isPrimaryParsed && !pOmitted) {
          bodyHtml = `
            <div class="verse-primary">${renderTrInterlinearHtml(row.primaryText, "rw", data.b, data.c, row.v, true)}</div>
            ${effectiveCompareOn ? `<div class="verse-compare-stacked ${cRtl ? "is-rtl" : ""}" ${cRtl ? 'dir="rtl"' : ""}><span class="compare-tag">${esc(data.compareShort)}</span>${cHtml}</div>` : ""}
          `;
        } else {
          bodyHtml = `
            <div class="verse-primary ${pRtl ? "is-rtl" : ""}" ${pRtl ? 'dir="rtl"' : ""}><span class="verse-num">${esc(row.v)}</span>${effectiveCompareOn ? `<span class="verse-main-tag">${esc(data.primaryShort)}</span>` : ""}${pHtml}</div>
            ${effectiveCompareOn ? `<div class="verse-compare-stacked ${cRtl ? "is-rtl" : ""}" ${cRtl ? 'dir="rtl"' : ""}><span class="compare-tag">${esc(data.compareShort)}</span>${isCompareParsed && !cOmitted ? renderTrInterlinearHtml(row.compareText, "rw-cmp", data.b, data.c, row.v, false) : cHtml}</div>` : ""}
          `;
        }

        const badgesHtml = (note || isSaved) ? `
          <div class="verse-badges">
            ${isSaved ? '<span class="verse-saved-chip"><span class="ember-mark" style="width:8px;height:8px;border-radius:2px;"></span>내 말씀</span>' : ""}
            ${note ? `<button class="verse-note-chip" type="button" data-open-note="${esc(row.verseKey)}"><span>${esc(note.text)}</span></button>` : ""}
          </div>
        ` : "";

        return `
          <article class="verse-item ${hl ? `hl-${hl}` : ""} ${isSel ? "selected" : ""}" data-v-key="${esc(row.verseKey)}" data-v-num="${esc(row.v)}">
            ${bodyHtml}
            ${badgesHtml}
          </article>
        `;
      }).join("");
    }

    // Chapter footer buttons
    const prev = BibleEngine.getAdjacentChapter(state.books, data.b, data.c, -1);
    const next = BibleEngine.getAdjacentChapter(state.books, data.b, data.c, 1);
    $("prevChapterBtn").disabled = !prev;
    $("nextChapterBtn").disabled = !next;

    const completeBtn = $("toggleCompleteBtn");
    completeBtn.classList.toggle("done", isDone);
    completeBtn.textContent = isDone ? "통독 완료됨" : "이 장 읽기 완료";

    rebuildScrollCache();
  }

  // --- Verse Selection & Dock ---
  function clearSelection() {
    state.selectedVerses.clear();
    $("selectionDock").classList.add("hidden");
    document.querySelectorAll(".verse-item.selected").forEach((el) => el.classList.remove("selected"));
  }

  function getSelectedVerseRows() {
    if (!state.chapterData) return [];
    return state.chapterData.verses.filter((r) => state.selectedVerses.has(r.verseKey));
  }

  function formatSelectionRef(rows) {
    if (!rows.length || !state.chapterData) return "";
    const bookName = state.chapterData.book.n;
    const ch = state.chapterData.c;
    if (rows.length === 1) return `${bookName} ${ch}:${rows[0].v}`;
    const first = rows[0].vStart;
    const last = rows[rows.length - 1].vEnd;
    return `${bookName} ${ch}:${first}-${last} (${rows.length}절)`;
  }

  function updateSelectionDock() {
    const rows = getSelectedVerseRows();
    const dock = $("selectionDock");
    if (!rows.length) {
      dock.classList.add("hidden");
      return;
    }
    $("focusDrawer").classList.add("hidden");
    $("dockRef").textContent = formatSelectionRef(rows);
    dock.classList.remove("hidden");
  }

  function applyHighlightToSelection(color) {
    const rows = getSelectedVerseRows();
    if (!rows.length) return;
    for (const r of rows) {
      if (color === "clear") delete state.userData.highlights[r.verseKey];
      else state.userData.highlights[r.verseKey] = color;
    }
    clearSelection();
    renderChapter();
    saveState(color === "clear" ? "형광펜 해제됨" : `${HL_LABELS[color]} 형광펜 저장`);
  }

  async function copySelectedVerses() {
    const rows = getSelectedVerseRows();
    if (!rows.length || !state.chapterData) return;
    const data = state.chapterData;
    const compareOn = !!state.userData.config.compareEnabled && !!data.compareLabel;
    const refTitle = formatSelectionRef(rows).replace(/\s*\(\d+절\)$/, "");

    const lines = [];
    if (compareOn) {
      lines.push(`[${refTitle}]`);
      for (const r of rows) {
        lines.push(`${r.v}. (${data.primaryShort}) ${r.primaryText}`);
        lines.push(`   (${data.compareShort}) ${r.compareText}`);
      }
    } else {
      lines.push(`[${refTitle} · ${data.primaryLabel}]`);
      for (const r of rows) {
        lines.push(`${rows.length > 1 ? `${r.v}. ` : ""}${r.primaryText}`);
      }
    }
    const text = lines.join("\n");
    try {
      await navigator.clipboard.writeText(text);
      showToast(compareOn ? "두 역본 함께 복사됨" : "구절이 복사됨");
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
      showToast("구절이 복사됨");
    }
    clearSelection();
  }

  // --- Greek TR Morphology / Strong's Tap Decoder (#4) ---
  function extractPrecedingGreekWord(morphEl) {
    let node = morphEl.previousSibling;
    while (node) {
      if (node.nodeType === 3) {
        const t = node.textContent.trim();
        if (t && !MORPH_TOKEN_RE.test(t)) return t.split(/\s+/).pop();
      } else if (node.nodeType === 1) {
        if (!node.classList.contains("morph-tok") && !node.classList.contains("verse-num") && !node.classList.contains("compare-tag") && !node.classList.contains("verse-main-tag")) {
          const t = node.textContent.trim();
          if (t && !MORPH_TOKEN_RE.test(t)) return t;
        }
      }
      node = node.previousSibling;
    }
    return "";
  }

  function openWordStudySheet(opts) {
    if (!window.ReadBibleStudy) return;
    const word = opts.word || "";
    const strong = opts.strong || "";
    const aux = opts.aux || "";
    const morph = opts.morph || "";
    const tr = (opts.ko || opts.latin)
      ? { ko: opts.ko || "", latin: opts.latin || "" }
      : ReadBibleStudy.transliterateGreek(word);

    const morphInfo = morph ? ReadBibleStudy.parseGreekMorphology(morph, word) : null;
    const strongInfo = strong ? ReadBibleStudy.parseGreekMorphology(strong, word) : null;
    const primaryInfo = morphInfo || strongInfo;
    if (!primaryInfo) return;

    $("morphSheetTitle").textContent = word ? `${word} · 원어 분해` : primaryInfo.title;
    const details = [];
    if (tr.ko || tr.latin) {
      details.push({ k: "발음 (음역)", v: `${tr.ko}${tr.latin ? ` (${tr.latin})` : ""}` });
    }
    if (strong) {
      details.push({ k: "스트롱 번호", v: aux ? `${strong} (형태 보조 ${aux})` : strong });
    }
    if (morphInfo && morphInfo.details) {
      details.push(...morphInfo.details);
    }

    const blbLex = ReadBibleStudy.buildBlbLexiconUrl(strong);
    const bibleHub = strongInfo ? strongInfo.externalUrl : "";
    const blbVerse = (opts.b != null && opts.c != null)
      ? ReadBibleStudy.buildBlbInterlinearUrl(opts.b, opts.c, opts.v)
      : "";

    const linksHtml = (blbLex || bibleHub || blbVerse) ? `
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:16px;">
        ${blbLex ? `<a class="btn btn-primary btn-sm" href="${esc(blbLex)}" target="_blank" rel="noopener noreferrer" style="text-decoration:none;">Blue Letter Bible 사전 ↗</a>` : ""}
        ${bibleHub ? `<a class="btn btn-sm" href="${esc(bibleHub)}" target="_blank" rel="noopener noreferrer" style="background:var(--bg);text-decoration:none;">BibleHub 원어 사전 ↗</a>` : ""}
        ${blbVerse ? `<a class="btn btn-sm" href="${esc(blbVerse)}" target="_blank" rel="noopener noreferrer" style="background:var(--bg);text-decoration:none;">이 절 BLB 행간 보기 ↗</a>` : ""}
      </div>
    ` : "";

    $("morphSheetBody").innerHTML = `
      <div class="morph-hero">
        ${word ? `<div class="morph-word">${esc(word)}</div>` : ""}
        <div>
          ${morph ? `<span class="morph-code-pill">${esc(morph)}</span>` : ""}
          ${strong ? `<span class="ver-pill">${esc(strong)}</span>` : ""}
        </div>
        <div class="morph-summary">${esc(primaryInfo.summary)}</div>
      </div>
      <div>${details.map((d) => `
        <div class="morph-detail-row">
          <span class="morph-detail-k">${esc(d.k)}</span>
          <span class="morph-detail-v">${esc(d.v)}</span>
        </div>
      `).join("")}</div>
      ${linksHtml}
    `;
    $("morphSheet").classList.remove("hidden");
  }

  function openMorphSheet(code, word) {
    const isStrong = /^[GH]\d+$/i.test(String(code || "").trim());
    openWordStudySheet({
      word,
      strong: isStrong ? code : "",
      morph: isStrong ? "" : code
    });
  }

  function closeMorphSheet() {
    $("morphSheet").classList.add("hidden");
  }

  function closeInterlinearSheet() {
    $("interlinearSheet").classList.add("hidden");
  }

  async function openInterlinearTableSheet(verseNum) {
    if (!state.chapterData || !window.ReadBibleStudy) return;
    const data = state.chapterData;
    const row = data.verses.find((r) => String(r.v) === String(verseNum));
    if (!row) return;
    const rawTr = /분해|parsed/i.test(data.primaryLabel || "") ? row.primaryText : row.compareText;
    const words = ReadBibleStudy.parseTrParsedVerse(rawTr);
    const refTitle = `${data.book.n} ${data.c}:${row.v}`;
    const blbUrl = ReadBibleStudy.buildBlbInterlinearUrl(data.b, data.c, row.vStart);

    // Try fetching a Korean/English reference translation so user sees meaning alongside Greek table
    let krRefText = "";
    try {
      const refBible = getVisibleBibles().find((b) => /개역|흠정|ESV|NIV/i.test(b.label));
      if (refBible) {
        const res = await backend.getVerseAcrossBibles(data.b, data.c, row.vStart, row.vEnd, [refBible.key]);
        if (res && res[0] && res[0].text) {
          krRefText = `[${res[0].shortLabel}] ${res[0].text}`;
        }
      }
    } catch {}

    $("interlinearSheetTitle").textContent = `${refTitle} · 행간 분해표`;
    const rowsHtml = words.map((w) => `
      <tr class="il-tr-row" data-il-word="${esc(w.word)}" data-il-strong="${esc(w.strong)}" data-il-aux="${esc(w.auxStrong)}" data-il-morph="${esc(w.morph)}" data-il-ko="${esc(w.ko)}" data-il-lat="${esc(w.latin)}" data-il-b="${data.b}" data-il-c="${data.c}" data-il-v="${esc(row.v)}">
        <td>
          <div class="il-td-gk">${esc(w.word)}</div>
          <div class="il-td-pron">${esc(w.ko)} · ${esc(w.latin)}</div>
        </td>
        <td class="il-td-strong">${esc(w.strong || "-")}</td>
        <td>
          <div class="il-td-morph">${esc(w.morphFull || w.morphShort || "-")}</div>
          <div class="il-td-code">${esc(w.morph || "")}</div>
        </td>
      </tr>
    `).join("");

    $("interlinearSheetBody").innerHTML = `
      <div class="il-ref-box">
        ${krRefText ? `<div class="il-ref-text">${esc(krRefText)}</div>` : ""}
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
          <span style="font-size:12px;color:var(--ink-muted);">단어 행을 탭하면 상세 문법과 원어 사전이 열립니다</span>
          ${blbUrl ? `<a class="btn btn-primary btn-sm" href="${esc(blbUrl)}" target="_blank" rel="noopener noreferrer" style="text-decoration:none;">Blue Letter Bible (TR) ↗</a>` : ""}
        </div>
      </div>
      <table class="il-table">
        <thead>
          <tr><th>헬라어 · 발음</th><th>스트롱</th><th>한글 문법 풀이</th></tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    `;
    $("interlinearSheet").classList.remove("hidden");
  }

  // --- All-Translations Comparison Sheet (#5) ---
  function closeAllCompareSheet() {
    $("allCompareSheet").classList.add("hidden");
  }

  async function openAllCompareForSelection() {
    const rows = getSelectedVerseRows();
    if (!rows.length || !state.chapterData) return;
    const data = state.chapterData;
    const vStart = rows[0].vStart;
    const vEnd = rows[rows.length - 1].vEnd;
    const refTitle = formatSelectionRef(rows).replace(/\s*\(\d+절\)$/, "");
    clearSelection();

    $("allCompareTitle").textContent = `${refTitle} · 전체 역본 비교`;
    $("allCompareList").innerHTML = '<div class="empty" style="padding:18px 0;">모든 역본에서 구절을 불러오는 중...</div>';
    $("allCompareSheet").classList.remove("hidden");

    const keys = getVisibleBibles().map((b) => b.key);
    try {
      const items = await backend.getVerseAcrossBibles(data.b, data.c, vStart, vEnd, keys);
      if (!items || !items.length) {
        $("allCompareList").innerHTML = '<div class="empty">비교할 역본이 없습니다.</div>';
        return;
      }
      const curMain = state.userData.config.activeBibleKey;
      $("allCompareList").innerHTML = items.map((it) => {
        const isMain = it.key === curMain;
        const isParsed = /분해|parsed/i.test(it.label || "");
        const isRtl = HEBREW_RE.test(it.text || "");
        const bodyHtml = it.missing
          ? `<span class="verse-omitted">(이 역본에는 해당 절이 없습니다)</span>`
          : (isParsed ? wrapRevealWords(it.text, "rw-all", true) : esc(it.text));
        return `
          <div class="all-compare-item">
            <div class="all-compare-head">
              <span class="all-compare-label">
                ${isMain ? '<span class="sapphire-mark sm" aria-hidden="true"></span>' : ""}
                <span>${esc(it.label)}</span>
              </span>
              <span class="ver-pill">${esc(it.shortLabel || it.label)}</span>
            </div>
            <div class="all-compare-text ${isRtl ? "is-rtl" : ""}" ${isRtl ? 'dir="rtl"' : ""}>${bodyHtml}</div>
          </div>
        `;
      }).join("");
    } catch (err) {
      $("allCompareList").innerHTML = `<div class="empty">비교 역본 로드 실패: ${esc(err.message || "")}</div>`;
    }
  }

  // --- Smart Verse Jump Helper (handles exact, merged ranges like 18-19, & out-of-range) (#8) ---
  function scrollToVerseNumber(rawNum) {
    const num = parseInt(String(rawNum || "").trim(), 10);
    if (!state.chapterData || isNaN(num) || num < 1) return false;
    let target = document.querySelector(`[data-v-num="${CSS.escape(String(num))}"]`);
    if (!target) {
      const verses = state.chapterData.verses || [];
      const hit = verses.find((r) => r.vStart <= num && num <= r.vEnd)
        || verses.find((r) => r.vStart >= num)
        || verses[verses.length - 1];
      if (hit) {
        target = document.querySelector(`[data-v-key="${CSS.escape(hit.verseKey)}"]`);
      }
    }
    if (!target) return false;
    target.scrollIntoView({ behavior: "smooth", block: "center" });
    target.classList.add("selected");
    setTimeout(() => {
      if (!state.selectedVerses.has(target.dataset.vKey)) target.classList.remove("selected");
    }, 1400);
    return true;
  }

  // --- Verse Card PNG Generator (#3) ---
  async function generateAndShareVerseCard() {
    if (!window.ReadBibleStudy) return;
    const rows = getSelectedVerseRows();
    if (!rows.length || !state.chapterData) return;
    const data = state.chapterData;
    const compareOn = !!state.userData.config.compareEnabled && !!data.compareLabel;
    const refTitle = formatSelectionRef(rows).replace(/\s*\(\d+절\)$/, "");
    const verses = rows.map((r) => ({
      v: String(r.v),
      primaryText: String(r.primaryText || "").trim(),
      compareText: (compareOn && r.compareText && r.compareText !== "(해당 절 없음)" && r.compareText !== "(없음)")
        ? String(r.compareText).trim()
        : ""
    }));
    const hasCompare = verses.some((v) => !!v.compareText);
    const versionLabel = hasCompare
      ? `${data.primaryLabel} · ${data.compareLabel}`
      : data.primaryLabel;

    clearSelection();
    showToast("말씀 이미지 카드 생성 중...");

    try {
      const computedFont = getComputedStyle(document.documentElement).getPropertyValue("--reading-font").trim();
      const cardTheme = state.manuscriptMode === "hebrew"
        ? "parchment-hebrew"
        : state.manuscriptMode === "greek"
          ? "parchment"
          : (state.userData.prefs.theme || "paper");
      const blob = await ReadBibleStudy.generateVerseCardBlob({
        ref: refTitle,
        versionLabel,
        verses,
        theme: cardTheme,
        fontFamily: computedFont || undefined
      });
      if (!blob) throw new Error("이미지 생성 실패");

      const safeFile = `ReadBible-${refTitle.replace(/[:\s/\\]+/g, "_")}.png`;
      const file = new File([blob], safeFile, { type: "image/png" });
      if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: refTitle });
        showToast("말씀 카드 공유 완료");
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = safeFile;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        showToast("말씀 카드 PNG 저장됨");
      }
    } catch (err) {
      if (err && err.name === "AbortError") return;
      showToast(err.message || "카드 생성 실패");
    }
  }

  // --- Note Sheet ---
  function openNoteSheet(verseKey) {
    const data = state.chapterData;
    const row = data ? data.verses.find((r) => r.verseKey === verseKey) : null;
    const existing = state.userData.notes[verseKey];

    let ref = existing ? existing.ref : "";
    let preview = "";
    if (row && data) {
      ref = `${data.book.n} ${data.c}:${row.v}`;
      preview = row.primaryText;
    } else if (existing) {
      preview = existing.verseText || "";
    }

    state.editingNoteKey = verseKey;
    $("noteSheetTitle").textContent = `${ref} 묵상 메모`;
    $("noteVersePreview").textContent = preview || ref;
    $("noteVersePreview").classList.toggle("hidden", !preview);
    $("noteTextarea").value = existing ? existing.text : "";
    $("noteDeleteBtn").classList.toggle("hidden", !existing);
    $("noteSheet").classList.remove("hidden");
    setTimeout(() => $("noteTextarea").focus(), 60);
  }

  function closeNoteSheet() {
    $("noteSheet").classList.add("hidden");
    state.editingNoteKey = null;
  }

  // --- Save Widget Verse Sheet ---
  function openVerseSheet(item) {
    state.editingVerse = {
      id: item.id || `${item.b}-${item.c}-${item.v}`,
      b: item.b,
      c: item.c,
      v: String(item.v),
      ref: item.ref,
      version: item.version || (state.chapterData ? state.chapterData.primaryLabel : ""),
      fullText: item.fullText || item.shortText || "",
      shortText: item.shortText || item.fullText || "",
      compareVersion: item.compareVersion || "",
      compareText: item.compareText || "",
      categories: [...(item.categories || [])],
      timeSlots: [...(item.timeSlots || ["morning", "afternoon", "evening", "night"])],
      favorite: !!item.favorite
    };
    renderVerseSheet();
    $("verseSheet").classList.remove("hidden");
  }

  function closeVerseSheet() {
    $("verseSheet").classList.add("hidden");
    state.editingVerse = null;
  }

  function updateVerseCharStatus() {
    const len = $("verseShortText").value.trim().length;
    const el = $("verseCharStatus");
    if (len <= 44) {
      el.style.color = "var(--ok)";
      el.textContent = `${len}자 · 잠금화면·소형 위젯 적합`;
    } else {
      el.style.color = "var(--warn)";
      el.textContent = `${len}자 · 잠금화면에서는 끝이 줄임표(...) 될 수 있음`;
    }
  }

  function renderVerseSheet() {
    const ed = state.editingVerse;
    $("verseSheetTitle").textContent = ed.version ? `${ed.ref} (${ed.version})` : ed.ref;
    const star = $("verseSheetStar");
    star.textContent = ed.favorite ? "★" : "☆";
    star.classList.toggle("on", ed.favorite);
    $("verseShortText").value = ed.shortText;
    updateVerseCharStatus();

    const cmpWrap = $("verseComparePreviewWrap");
    if (ed.compareText) {
      cmpWrap.classList.remove("hidden");
      $("verseComparePreview").textContent = `${ed.compareVersion ? `[${BibleEngine.shortVersionLabel(ed.compareVersion)}] ` : ""}${ed.compareText}`;
    } else {
      cmpWrap.classList.add("hidden");
    }

    const cats = state.userData.config.categories || [];
    $("verseCatChips").innerHTML = cats.map((c) =>
      `<button class="chip ${ed.categories.includes(c) ? "active" : ""}" type="button" data-vcat="${esc(c)}">${esc(c)}</button>`
    ).join("");

    $("verseSlotChips").innerHTML = TIME_SLOTS.map((s) =>
      `<button class="chip ${ed.timeSlots.includes(s.key) ? "active" : ""}" type="button" data-vslot="${s.key}">${s.label}</button>`
    ).join("");
  }

  // --- Book & Chapter Picker Sheet ---
  function openPickerSheet() {
    const cur = state.userData.reading.current;
    state.pickerTestament = cur.b < 39 ? "OT" : "NT";
    state.pickerSelectedBook = null;
    if ($("pickerVerseInput")) $("pickerVerseInput").value = "";
    renderPickerSheet();
    $("pickerSheet").classList.remove("hidden");
  }

  function closePickerSheet() {
    $("pickerSheet").classList.add("hidden");
  }

  function renderPickerSheet() {
    const stats = BibleEngine.computeReadingStats(state.userData.reading.completed);
    const cur = state.userData.reading.current;

    // Render 3 Ribbon Bookmarks (#6)
    const ribbons = state.userData.reading.ribbons || { ot: null, nt: null, study: null };
    const ribbonsEl = $("pickerRibbonsGrid");
    if (ribbonsEl) {
      ribbonsEl.innerHTML = RIBBON_SLOTS.map((slot) => {
        const saved = ribbons[slot.key];
        const book = saved && state.books[saved.b] ? state.books[saved.b] : null;
        const labelText = book ? `${book.n} ${saved.c}장` : "비어 있음";
        return `
          <div class="ribbon-card">
            <div class="ribbon-head">
              <span style="display:inline-flex;align-items:center;gap:5px;"><span class="ribbon-dot ${slot.key}"></span>${slot.label}</span>
              <button class="ribbon-pin-btn" type="button" data-ribbon-pin="${slot.key}" title="현재 장 꽂기">꽂기</button>
            </div>
            <button class="ribbon-jump-btn ${book ? "" : "empty-val"}" type="button" ${book ? `data-ribbon-jump="${slot.key}"` : "disabled"}>${esc(labelText)}</button>
          </div>
        `;
      }).join("");
    }

    // Render Recent 10 Chapters History (#6)
    const history = (state.userData.reading.history || []).filter((h) => state.books[h.b]);
    const histEl = $("pickerHistoryStrip");
    if (histEl) {
      if (history.length > 1) {
        histEl.classList.remove("hidden");
        histEl.innerHTML = `<span class="history-label">최근</span>` + history.map((h) => {
          const bk = state.books[h.b];
          return `<button class="history-chip" type="button" data-history-b="${h.b}" data-history-c="${h.c}">${esc(bk.n)} ${h.c}</button>`;
        }).join("");
      } else {
        histEl.classList.add("hidden");
        histEl.innerHTML = "";
      }
    }

    document.querySelectorAll("#pickerTestamentTabs button").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.testament === state.pickerTestament);
    });

    if (state.pickerSelectedBook === null) {
      $("pickerBooksGrid").classList.remove("hidden");
      $("pickerChaptersWrap").classList.add("hidden");
      $("pickerTitle").textContent = "성경 권 선택";
      const list = state.books.filter((b) => b.t === state.pickerTestament);
      $("pickerBooksGrid").innerHTML = list.map((b) => {
        const done = stats.perBook[b.i] || 0;
        const allDone = done >= b.c;
        return `
          <button class="picker-book-btn ${cur.b === b.i ? "active" : ""} ${allDone ? "all-done" : ""}" type="button" data-pick-book="${b.i}">
            <span>${esc(b.n)}</span>
            <span class="picker-book-cnt">${allDone ? "✓" : `${done}/${b.c}`}</span>
          </button>
        `;
      }).join("");
    } else {
      const book = state.books[state.pickerSelectedBook];
      $("pickerBooksGrid").classList.add("hidden");
      $("pickerChaptersWrap").classList.remove("hidden");
      $("pickerTitle").textContent = `${book.n} 장 선택`;
      $("pickerSelectedBookName").textContent = `${book.n} (총 ${book.c}장)`;

      const completed = state.userData.reading.completed;
      const cells = [];
      for (let ch = 1; ch <= book.c; ch++) {
        const isDone = !!completed[`${book.i}-${ch}`];
        const isCur = cur.b === book.i && cur.c === ch;
        cells.push(`<button class="ch-cell ${isDone ? "done" : ""} ${isCur ? "current" : ""}" type="button" data-pick-ch="${ch}">${ch}</button>`);
      }
      $("pickerChaptersGrid").innerHTML = cells.join("");
    }
  }

  // --- TAB 2: Reading Plan ---
  function renderTodayPlanCard() {
    const el = $("todayPlanCard");
    if (!el || !window.ReadBibleStudy) return;
    const planState = state.userData.reading.plan || { id: "balanced1y", startDate: "" };
    if (!planState.startDate) {
      planState.startDate = BibleEngine.formatLocalDate(new Date());
      state.userData.reading.plan = planState;
    }
    const defs = ReadBibleStudy.PLAN_DEFS;
    const def = defs.find((p) => p.id === planState.id) || defs[0];
    const todayDay = ReadBibleStudy.computePlanDayNumber(planState.startDate, def.days);
    const viewDay = Math.max(1, Math.min(def.days, todayDay + state.planViewDayOffset));
    const chapters = ReadBibleStudy.getPlanDayChapters(def.id, viewDay, state.books);
    const completed = state.userData.reading.completed || {};
    const doneCnt = chapters.filter((ch) => !!completed[`${ch.b}-${ch.c}`]).length;
    const allDone = chapters.length > 0 && doneCnt === chapters.length;
    const rangeLabel = ReadBibleStudy.formatChapterGroupLabel(chapters, state.books);

    el.innerHTML = `
      <div class="plan-today-head">
        <div style="display:inline-flex;align-items:center;gap:8px;">
          <span class="sapphire-mark sm" aria-hidden="true"></span>
          <span style="font-size:15px;font-weight:500;color:var(--ink);">오늘의 통독 플랜</span>
        </div>
        <div class="plan-day-nav">
          <button type="button" data-plan-day-delta="-1" ${viewDay <= 1 ? "disabled" : ""} aria-label="이전 일차">‹</button>
          <span>${viewDay} / ${def.days}일차</span>
          <button type="button" data-plan-day-delta="1" ${viewDay >= def.days ? "disabled" : ""} aria-label="다음 일차">›</button>
        </div>
      </div>

      <div class="chip-row" style="margin-bottom:10px;">
        ${defs.map((p) => `<button class="chip ${p.id === def.id ? "active" : ""}" type="button" data-select-plan="${p.id}" style="padding:5px 11px;font-size:12.5px;">${esc(p.name)}</button>`).join("")}
      </div>

      <div style="font-size:13px;color:var(--ink-muted);line-height:1.5;">
        ${esc(def.desc)} · <b style="color:var(--ink);font-weight:500;">${esc(rangeLabel)}</b>
      </div>

      <div class="plan-day-chapters">
        ${chapters.map((ch) => {
          const bk = state.books[ch.b];
          const isChDone = !!completed[`${ch.b}-${ch.c}`];
          return `<button class="plan-ch-pill ${isChDone ? "done" : ""}" type="button" data-jump-b="${ch.b}" data-jump-c="${ch.c}">${isChDone ? "✓ " : ""}${esc(bk ? bk.n : "")} ${ch.c}장</button>`;
        }).join("")}
      </div>

      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
        <button class="btn btn-sm ${allDone ? "" : "btn-primary"}" type="button" data-plan-complete-day="${viewDay}" style="${allDone ? "background:var(--bg);" : ""}">
          ${allDone ? `✓ ${viewDay}일차 완료됨 (해제)` : `${viewDay}일차 ${chapters.length}장 모두 완료`}
        </button>
        <div style="display:flex;align-items:center;gap:10px;">
          ${state.planViewDayOffset !== 0 ? '<button class="text-link-btn" type="button" data-plan-day-today="1" style="font-size:12.5px;">오늘로</button>' : ""}
          <button class="text-link-btn" type="button" data-plan-restart="1" style="font-size:12.5px;">오늘부터 1일차</button>
        </div>
      </div>
    `;
  }

  function renderPlan() {
    renderTodayPlanCard();
    const completed = state.userData.reading.completed;
    const stats = BibleEngine.computeReadingStats(completed);
    const cur = state.userData.reading.current;
    const curBook = state.books[cur.b] || BibleEngine.DEFAULT_BOOKS_META[0];
    const nextBook = state.books[stats.nextUnread.b] || BibleEngine.DEFAULT_BOOKS_META[0];

    $("planSummaryCard").innerHTML = `
      <div class="stats-hero">
        <div>
          <div class="big-pct">${stats.totalPct.toFixed(1)}%</div>
          <div class="stats-sub">전체 ${stats.totalDone.toLocaleString()} / ${stats.totalChapters.toLocaleString()}장 완료 · 오늘 ${stats.todayCount}장</div>
        </div>
        <div class="streak-badge">
          <span class="ember-mark" aria-hidden="true"></span>
          <span>연속 ${stats.streak}일</span>
        </div>
      </div>
      <div class="progress-track">
        <div class="progress-fill" style="width:${Math.min(100, stats.totalPct)}%"></div>
      </div>
      <div class="dual-progress">
        <div>
          <div class="dp-row"><span>구약</span><span>${stats.otDone}/${stats.otTotal} (${stats.otPct}%)</span></div>
          <div class="progress-track" style="height:4px;margin-top:8px;">
            <div class="progress-fill" style="width:${Math.min(100, stats.otPct)}%"></div>
          </div>
        </div>
        <div>
          <div class="dp-row"><span>신약</span><span>${stats.ntDone}/${stats.ntTotal} (${stats.ntPct}%)</span></div>
          <div class="progress-track" style="height:4px;margin-top:8px;">
            <div class="progress-fill" style="width:${Math.min(100, stats.ntPct)}%"></div>
          </div>
        </div>
      </div>
    `;

    $("planResumeRow").innerHTML = `
      <button class="resume-card" type="button" data-jump-b="${cur.b}" data-jump-c="${cur.c}">
        <div class="resume-kicker">마지막으로 보던 곳</div>
        <div class="resume-val">${esc(curBook.n)} ${cur.c}장 →</div>
      </button>
      <button class="resume-card" type="button" data-jump-b="${stats.nextUnread.b}" data-jump-c="${stats.nextUnread.c}">
        <div class="resume-kicker">다음 미완료 장</div>
        <div class="resume-val">${esc(nextBook.n)} ${stats.nextUnread.c}장 →</div>
      </button>
    `;

    document.querySelectorAll("#planFilterChips [data-plan-filter]").forEach((c) => {
      c.classList.toggle("active", c.dataset.planFilter === state.planFilter);
    });

    const filteredBooks = state.books.filter((b) => {
      if (state.planFilter === "OT") return b.t === "OT";
      if (state.planFilter === "NT") return b.t === "NT";
      if (state.planFilter === "unread") return (stats.perBook[b.i] || 0) < b.c;
      return true;
    });

    $("planBookList").innerHTML = filteredBooks.map((b) => {
      const done = stats.perBook[b.i] || 0;
      const pct = Math.round((done / b.c) * 100);
      const isOpen = state.expandedPlanBook === b.i;
      let gridHtml = "";
      if (isOpen) {
        const cells = [];
        for (let ch = 1; ch <= b.c; ch++) {
          const isChDone = !!completed[`${b.i}-${ch}`];
          cells.push(`
            <button class="ch-cell ${isChDone ? "done" : ""}" type="button" data-plan-toggle-b="${b.i}" data-plan-toggle-c="${ch}">
              ${ch}
            </button>
          `);
        }
        gridHtml = `
          <div class="book-plan-body">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-top:10px;gap:8px;flex-wrap:wrap;">
              <span style="font-size:11.5px;color:var(--ink-muted);">번호 탭: 읽기 완료 토글</span>
              <div style="display:flex;gap:6px;">
                <button class="btn btn-sm" type="button" data-jump-b="${b.i}" data-jump-c="1">1장 읽기</button>
                <button class="btn btn-sm" type="button" data-book-all-done="${b.i}">${done >= b.c ? "전체 해제" : "이 책 전체 완료"}</button>
              </div>
            </div>
            <div class="ch-grid">${cells.join("")}</div>
          </div>
        `;
      }
      return `
        <div class="book-plan-card">
          <button class="book-plan-head" type="button" data-plan-expand="${b.i}">
            <div>
              <div class="book-plan-name">${esc(b.n)} ${done >= b.c ? '<span class="sapphire-mark sm" aria-label="완료"></span>' : ""}</div>
              <div class="progress-track" style="width:140px;height:3px;margin-top:8px;">
                <div class="progress-fill" style="width:${pct}%"></div>
              </div>
            </div>
            <div class="book-plan-meta">${done} / ${b.c}장 (${pct}%) ${isOpen ? "▴" : "▾"}</div>
          </button>
          ${gridHtml}
        </div>
      `;
    }).join("");
  }

  // --- TAB 3: Search ---
  function updateSearchScopeLabels() {
    const primary = state.bibles.find((b) => b.key === state.userData.config.activeBibleKey);
    const compare = state.bibles.find((b) => b.key === state.userData.config.compareBibleKey);
    $("scopePrimaryBtn").textContent = primary ? primary.shortLabel : "주 역본";
    $("scopeCompareBtn").textContent = compare ? compare.shortLabel : "비교 역본";
    $("scopeCompareBtn").classList.toggle("hidden", !compare);
    $("searchCompareToggle").textContent = `대조 표시: ${state.searchShowCompare ? "ON" : "OFF"}`;
  }

  function highlightKeywords(text, keywords) {
    let html = esc(text);
    if (!keywords || !keywords.length) return html;
    for (const kw of keywords) {
      if (!kw) continue;
      const escapedKw = kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      html = html.replace(new RegExp(`(${escapedKw})`, "gi"), '<mark class="kw">$1</mark>');
    }
    return html;
  }

  async function runSearch(query) {
    const q = (query || "").trim();
    if (!q) return;
    $("searchInfo").textContent = "검색 중...";
    const cfg = state.userData.config;
    const res = await backend.search(q, state.searchScope, {
      activeBibleKey: cfg.activeBibleKey,
      compareBibleKey: cfg.compareBibleKey,
      compareEnabled: !!cfg.compareEnabled
    });
    state.lastSearch = res;
    renderSearchResults();
  }

  function renderSearchResults() {
    const res = state.lastSearch;
    if (res.info) $("searchInfo").textContent = res.info;
    const listEl = $("searchResults");
    if (!res.info) {
      listEl.innerHTML = "";
      return;
    }
    if (!res.items || !res.items.length) {
      listEl.innerHTML = '<div class="empty">일치하는 구절이 없습니다.</div>';
      return;
    }

    listEl.innerHTML = res.items.map((item, idx) => {
      const showCompare = state.searchShowCompare && item.compareText;
      return `
        <div class="card">
          <div class="card-head">
            <div style="display:flex;align-items:center;gap:6px;">
              <span class="ref-badge">${esc(item.ref)}</span>
              <span class="ver-pill">${esc(item.shortVersion || item.version)}</span>
            </div>
            <div style="display:flex;gap:6px;">
              <button class="btn btn-sm" type="button" data-search-jump="${idx}">장 읽기</button>
              <button class="btn btn-sm btn-primary" type="button" data-search-save="${idx}">+ 담기</button>
            </div>
          </div>
          <div class="card-verse">${highlightKeywords(item.text, res.keywords)}</div>
          ${showCompare ? `<div class="card-compare"><span class="compare-tag">${esc(item.compareShortVersion || "")}</span>${highlightKeywords(item.compareText, res.keywords)}</div>` : ""}
        </div>
      `;
    }).join("");
  }

  // --- TAB 4: My Records (Verses / Highlights / Memos) ---
  function renderNotes() {
    const verses = state.userData.verses || [];
    const highlights = state.userData.highlights || {};
    const notes = state.userData.notes || {};
    const hlKeys = Object.keys(highlights);
    const noteKeys = Object.keys(notes);

    $("countVerses").textContent = verses.length;
    $("countHighlights").textContent = hlKeys.length;
    $("countMemos").textContent = noteKeys.length;

    document.querySelectorAll("#notesSubTabs button").forEach((b) => {
      b.classList.toggle("active", b.dataset.sub === state.notesSub);
    });

    const filterRow = $("notesFilterRow");
    const listEl = $("notesList");

    if (state.notesSub === "verses") {
      const cats = state.userData.config.categories || [];
      const favCount = verses.filter((v) => v.favorite).length;
      const filters = [
        { key: "__all__", label: `전체 (${verses.length})` },
        { key: "__fav__", label: `★ 즐겨찾기 (${favCount})` },
        ...cats.map((c) => ({
          key: c,
          label: `${c} (${verses.filter((v) => (v.categories || []).includes(c)).length})`
        }))
      ];
      if (!filters.some((f) => f.key === state.notesFilter)) state.notesFilter = "__all__";
      filterRow.innerHTML = filters.map((f) =>
        `<button class="chip ${state.notesFilter === f.key ? "active" : ""}" type="button" data-nfilter="${esc(f.key)}">${esc(f.label)}</button>`
      ).join("");

      let filtered = verses;
      if (state.notesFilter === "__fav__") filtered = verses.filter((v) => v.favorite);
      else if (state.notesFilter !== "__all__") filtered = verses.filter((v) => (v.categories || []).includes(state.notesFilter));

      if (!filtered.length) {
        listEl.innerHTML = '<div class="empty">저장된 말씀이 없습니다.<br/>성경 읽기나 검색에서 구절을 눌러 [위젯 담기]로 추가해 보세요.</div>';
        return;
      }

      const slotMap = Object.fromEntries(TIME_SLOTS.map((s) => [s.key, s.label.split(" ")[0]]));
      listEl.innerHTML = filtered.map((v) => {
        const catTags = (v.categories || []).map((c) => `<span class="tag">#${esc(c)}</span>`).join("");
        const slotTags = (v.timeSlots || []).map((s) => `<span class="tag">${esc(slotMap[s] || s)}</span>`).join("");
        const isConfirm = state.deleteConfirmId === v.id;
        return `
          <div class="card">
            <div class="card-head">
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                <span class="ref-badge">${esc(v.ref)}</span>
                ${v.version ? `<span class="ver-pill">${esc(BibleEngine.shortVersionLabel(v.version))}</span>` : ""}
              </div>
              <button class="star-btn ${v.favorite ? "on" : ""}" type="button" data-fav-id="${esc(v.id)}">${v.favorite ? "★" : "☆"}</button>
            </div>
            <div class="card-verse">${esc(v.shortText)}</div>
            ${v.compareText ? `<div class="card-compare"><span class="compare-tag">${esc(BibleEngine.shortVersionLabel(v.compareVersion || "비교"))}</span>${esc(v.compareText)}</div>` : ""}
            <div class="tags">${catTags}${slotTags}</div>
            <div class="card-actions">
              ${typeof v.b === "number" ? `<button class="btn btn-sm" type="button" data-jump-b="${v.b}" data-jump-c="${v.c}" data-jump-v="${esc(v.v || 1)}">장 열기</button>` : ""}
              <button class="btn btn-sm" type="button" data-edit-verse="${esc(v.id)}">편집</button>
              <button class="btn btn-sm btn-danger" type="button" data-del-verse="${esc(v.id)}">${isConfirm ? "정말 삭제?" : "삭제"}</button>
            </div>
          </div>
        `;
      }).join("");
    } else if (state.notesSub === "highlights") {
      const colors = ["__all__", "yellow", "green", "blue", "pink", "purple"];
      if (!colors.includes(state.notesFilter)) state.notesFilter = "__all__";
      filterRow.innerHTML = colors.map((c) => {
        const cnt = c === "__all__" ? hlKeys.length : hlKeys.filter((k) => highlights[k] === c).length;
        return `<button class="chip ${state.notesFilter === c ? "active" : ""}" type="button" data-nfilter="${c}">${c === "__all__" ? "전체" : HL_LABELS[c]} (${cnt})</button>`;
      }).join("");

      const filteredKeys = state.notesFilter === "__all__"
        ? hlKeys
        : hlKeys.filter((k) => highlights[k] === state.notesFilter);

      if (!filteredKeys.length) {
        listEl.innerHTML = '<div class="empty">표시한 형광펜 구절이 없습니다.<br/>읽기 화면에서 절을 탭해 색상을 입혀 보세요.</div>';
        return;
      }

      listEl.innerHTML = filteredKeys.map((k) => {
        const [bStr, cStr, vStr] = k.split("-");
        const b = parseInt(bStr, 10);
        const c = parseInt(cStr, 10);
        const book = state.books[b] || BibleEngine.DEFAULT_BOOKS_META[0];
        const color = highlights[k];
        return `
          <div class="card" style="background:var(--hl-${color});">
            <div class="card-head" style="margin-bottom:0;">
              <div>
                <span class="ref-badge">${esc(book.n)} ${c}:${esc(vStr)}</span>
                <span class="ver-pill" style="margin-left:6px;">${HL_LABELS[color]}</span>
              </div>
              <div style="display:flex;gap:6px;">
                <button class="btn btn-sm" type="button" data-jump-b="${b}" data-jump-c="${c}" data-jump-v="${esc(vStr)}">바로가기</button>
                <button class="btn btn-sm btn-danger" type="button" data-del-hl="${esc(k)}">해제</button>
              </div>
            </div>
          </div>
        `;
      }).join("");
    } else {
      filterRow.innerHTML = "";
      if (!noteKeys.length) {
        listEl.innerHTML = '<div class="empty">작성한 묵상 메모가 없습니다.<br/>읽기 화면에서 구절을 탭해 묵상을 남겨 보세요.</div>';
        return;
      }

      const sorted = noteKeys
        .map((k) => ({ key: k, ...notes[k] }))
        .sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")));

      listEl.innerHTML = sorted.map((n) => {
        const [bStr, cStr, vStr] = n.key.split("-");
        return `
          <div class="card">
            <div class="card-head">
              <span class="ref-badge">${esc(n.ref)}</span>
              <span style="font-size:11px;color:var(--ink-muted);">${esc((n.updatedAt || "").slice(0, 10))}</span>
            </div>
            <div style="white-space:pre-wrap;font-size:14.5px;line-height:1.6;">${esc(n.text)}</div>
            <div class="card-actions">
              <button class="btn btn-sm" type="button" data-jump-b="${bStr}" data-jump-c="${cStr}" data-jump-v="${esc(vStr)}">말씀 보기</button>
              <button class="btn btn-sm" type="button" data-edit-memo="${esc(n.key)}">수정</button>
            </div>
          </div>
        `;
      }).join("");
    }
  }

  // --- TAB 5: Widget & Offline Data ---
  function getCurrentTimeSlot() {
    const h = new Date().getHours();
    if (h >= 5 && h < 11) return "morning";
    if (h >= 11 && h < 17) return "afternoon";
    if (h >= 17 && h < 22) return "evening";
    return "night";
  }

  function renderWidgetTab() {
    const cfg = state.userData.config;
    const verses = state.userData.verses || [];
    const stats = BibleEngine.computeReadingStats(state.userData.reading.completed);
    const cur = state.userData.reading.current;
    const curBook = state.books[cur.b] || BibleEngine.DEFAULT_BOOKS_META[0];
    const snippet = state.userData.reading.currentSnippet;

    let sample = null;
    let poolInfo = "";
    if (cfg.widgetMode === "reading") {
      sample = snippet
        ? { ref: snippet.ref, shortText: snippet.text, compareText: snippet.compareText }
        : { ref: `${curBook.n} ${cur.c}장`, shortText: "통독을 시작해 보세요", compareText: "" };
      poolInfo = `통독 모드 · ${stats.totalPct.toFixed(1)}%`;
    } else {
      let pool = verses;
      if (cfg.widgetMode === "favorite") pool = verses.filter((v) => v.favorite);
      else if (cfg.widgetMode === "category") pool = verses.filter((v) => (v.categories || []).includes(cfg.activeCategory));
      else if (cfg.widgetMode === "timeSlot") pool = verses.filter((v) => (v.timeSlots || []).includes(getCurrentTimeSlot()));
      if (!pool.length) pool = verses;
      sample = pool[0] || null;
      poolInfo = `후보 ${pool.length}구절 · ${cfg.refreshMinutes}분 주기`;
    }

    const showCmp = !!cfg.widgetShowCompare && sample && sample.compareText;
    const showProg = !!cfg.widgetShowProgress;

    $("widgetPreviewArea").innerHTML = `
      <div class="ios-widget-card">
        <div class="ios-widget-top">
          <span class="ios-widget-top-left">
            <span class="sapphire-mark sm" aria-hidden="true"></span>
            <span>${sample ? esc(sample.ref) : "ReadBible"}</span>
          </span>
          <span class="ios-widget-mode">${esc(poolInfo)}</span>
        </div>
        <div class="ios-widget-body">${sample ? esc(sample.shortText) : "내 말씀을 추가하거나 통독 모드를 선택해 주세요."}</div>
        ${showCmp ? `<div class="ios-widget-compare">${esc(sample.compareText)}</div>` : ""}
        ${showProg ? `
          <div class="progress-track" style="height:3px;margin-top:14px;">
            <div class="progress-fill" style="width:${Math.min(100, stats.totalPct)}%"></div>
          </div>
          <div class="ios-widget-foot">
            <span>통독 ${stats.totalDone}/${stats.totalChapters}장 (${stats.totalPct.toFixed(1)}%)</span>
            <span style="color:var(--ink);font-weight:500;">${esc(curBook.n)} ${cur.c}장 →</span>
          </div>
        ` : ""}
      </div>
    `;

    $("widgetModeGrid").innerHTML = WIDGET_MODES.map((m) => `
      <button class="mode-card ${cfg.widgetMode === m.key ? "active" : ""}" type="button" data-wmode="${m.key}">
        <div class="mode-name">${m.name}</div>
        <div class="mode-desc">${m.desc}</div>
      </button>
    `).join("");

    const catWrap = $("widgetActiveCatWrap");
    if (cfg.widgetMode === "category") {
      catWrap.classList.remove("hidden");
      $("widgetActiveCatChips").innerHTML = (cfg.categories || []).map((c) => {
        const cnt = verses.filter((v) => (v.categories || []).includes(c)).length;
        return `<button class="chip ${cfg.activeCategory === c ? "active" : ""}" type="button" data-wcat="${esc(c)}">${esc(c)} (${cnt})</button>`;
      }).join("");
    } else {
      catWrap.classList.add("hidden");
    }

    $("toggleWidgetCompare").classList.toggle("on", !!cfg.widgetShowCompare);
    $("toggleWidgetProgress").classList.toggle("on", !!cfg.widgetShowProgress);

    $("widgetIntervalChips").innerHTML = INTERVALS.map((it) =>
      `<button class="chip ${cfg.refreshMinutes === it.min ? "active" : ""}" type="button" data-wint="${it.min}">${it.label}</button>`
    ).join("");

    $("catManageRow").innerHTML = (cfg.categories || []).map((c) => `
      <span class="chip" style="display:inline-flex;align-items:center;gap:6px;cursor:default;">
        <span>${esc(c)}</span>
        <button type="button" data-del-cat="${esc(c)}" style="border:none;background:transparent;padding:0;color:var(--ink-muted);font-size:14px;">×</button>
      </span>
    `).join("");

    $("pwaUrlInput").value = cfg.pwaUrl || (location.protocol.startsWith("http") ? location.href.split("#")[0].split("?")[0] : "");

    // Offline Bibles Management Card
    const biblesHtml = state.bibles.map((b) => `
      <div class="toggle-row">
        <div>
          <div style="font-weight:700;font-size:14px;">${esc(b.label)} ${b.custom ? '<span class="ver-pill">사용자 추가</span>' : ""}</div>
          <div style="font-size:12px;color:${b.offlineReady ? "var(--ok)" : "var(--ink-muted)"};">
            ${b.offlineReady ? "✓ 기기 오프라인 저장 완료 (데이터 0)" : "아직 캐시 안 됨"}
          </div>
        </div>
        ${b.custom && state.env === "pwa" ? `<button class="btn btn-sm btn-danger" type="button" data-del-bible="${esc(b.key)}">삭제</button>` : ""}
      </div>
    `).join("");

    const isStandalone = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
    const installHint = (state.env === "pwa" && !isStandalone)
      ? `<div style="margin-top:12px;padding-top:12px;border-top:1px solid var(--hairline);font-size:13px;color:var(--ink-compare);line-height:1.6;">
          <b>앱으로 설치하기 (7일 만료 없음 · 오프라인 실행):</b><br/>
          아이폰 Safari 하단 <b>공유(□↑) → 홈 화면에 추가</b>를 누르면 앱처럼 전체화면으로 실행됩니다.
        </div>`
      : "";

    $("offlineBiblesCard").innerHTML = `
      ${biblesHtml || '<div style="font-size:14px;color:var(--ink-muted);padding:6px 0;">아직 기기에 저장된 역본이 없습니다. 아래에서 성경 파일을 선택해 주세요.</div>'}
      ${state.env === "pwa" ? `
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;padding-top:12px;border-top:1px solid var(--hairline);">
          ${state.bibles.length ? '<button class="btn btn-primary btn-sm" id="cacheAllOfflineBtn" type="button">전체 역본 오프라인 저장</button>' : ""}
          <label class="btn btn-sm ${state.bibles.length ? "" : "btn-primary"}" style="${state.bibles.length ? "background:var(--bg);" : ""}cursor:pointer;">
            + 새 역본 파일 추가 (복수 선택 가능)
            <input type="file" id="uploadBibleInput" accept=".json,.txt,.csv,.tsv" multiple class="hidden" />
          </label>
        </div>
        ${installHint}
      ` : `<div style="font-size:13px;color:var(--ink-muted);margin-top:10px;">Scriptable에서는 iCloud <code>BibleApp/bibles/</code> 폴더의 모든 JSON 역본을 자동으로 읽습니다.</div>`}
    `;

    renderCloudSyncUI();
  }

  // --- TAB 6: Kids Mode (하나바이블 3레이어 시범) & Image Asset Manager ---
  async function renderKidsMode() {
    if (!window.ReadBibleKids) return;
    await ReadBibleKids.ensureLoaded(backend);
    const kState = ReadBibleKids.state;
    const curriculum = kState.curriculum || { courses: [], lessons: [] };
    const lessons = curriculum.lessons || [];
    const kidsData = state.userData.kids || { completedLessons: {}, lastLessonId: "c1-l33" };
    state.userData.kids = kidsData;

    if (!lessons.some((l) => l.id === kState.activeLessonId)) {
      kState.activeLessonId = kidsData.lastLessonId && lessons.some((l) => l.id === kidsData.lastLessonId)
        ? kidsData.lastLessonId
        : (lessons[0] ? lessons[0].id : "");
    }

    const starCount = Object.keys(kidsData.completedLessons || {}).length;
    $("kidsStarBadge").textContent = `⭐ ${starCount}`;

    $("kidsCourseChips").innerHTML = (curriculum.courses || []).map((co) => `
      <button class="kids-course-pill ${co.active ? "active" : "planned"}" type="button" data-kids-course="${co.id}">
        ${esc(co.name)}${co.active ? "" : " (예정)"}
      </button>
    `).join("");

    $("kidsLessonChips").innerHTML = lessons.map((l) => {
      const done = !!kidsData.completedLessons[l.id];
      const active = l.id === kState.activeLessonId;
      return `
        <button class="kids-lesson-pill ${active ? "active" : ""}" type="button" data-kids-lesson="${esc(l.id)}">
          <span>${done ? "⭐" : `${l.lessonNo}과`}</span>
          <span>${esc(l.title)}</span>
        </button>
      `;
    }).join("");

    const lesson = lessons.find((l) => l.id === kState.activeLessonId) || lessons[0];
    if (!lesson) {
      $("kidsStoryCard").innerHTML = '<div class="empty" style="padding:24px;">등록된 어린이 공과가 없습니다.</div>';
      $("kidsLayerMeta").innerHTML = "";
      return;
    }

    const layers = lesson.layers || {};
    const bgRes = ReadBibleKids.resolveAsset("bg", layers.bg);
    const charRes = ReadBibleKids.resolveAsset("char", layers.char, layers.fallbackChar);
    const propRes = ReadBibleKids.resolveAsset("prop", layers.prop);
    const isDone = !!kidsData.completedLessons[lesson.id];

    // Fetch real verse snippet from user's active Bible translation
    let verseSnippet = "";
    let versionName = "";
    try {
      const cfg = state.userData.config;
      if (state.bibles.length && cfg.activeBibleKey) {
        const chData = await backend.getChapter(lesson.b, lesson.c, {
          activeBibleKey: cfg.activeBibleKey,
          compareBibleKey: "",
          compareEnabled: false
        });
        if (chData && Array.isArray(chData.verses)) {
          versionName = chData.primaryShort || chData.primaryLabel || "";
          const matched = chData.verses.filter((r) => r.vEnd >= lesson.vStart && r.vStart <= lesson.vEnd);
          verseSnippet = matched.map((r) => `${r.v}. ${r.primaryText}`).join(" ");
        }
      }
    } catch {}

    const stageHtml = ReadBibleKids.renderStageMarkup(bgRes, charRes, propRes, layers.propAnchor);
    $("kidsStoryCard").innerHTML = `
      ${stageHtml}
      <div class="kids-verse-panel">
        <div class="kids-unit-tag">${esc(lesson.unit)} · ${lesson.lessonNo}과</div>
        <h2 class="kids-lesson-title">${esc(lesson.title)}</h2>
        <p class="kids-lesson-summary">${esc(lesson.summary)}</p>
        <div class="kids-bible-box">
          <div class="kids-bible-ref">${esc(lesson.ref)}${versionName ? ` · ${esc(versionName)}` : ""}</div>
          <div class="kids-bible-text">${esc(verseSnippet || lesson.subtitle)}</div>
        </div>
        <div class="kids-actions-row">
          <button class="btn btn-sm" type="button" data-kids-speak="1" style="background:#f3e4cc;color:#5e4029;">말씀 듣기 🔊</button>
          <button class="btn btn-sm kids-btn-star ${isDone ? "done" : ""}" type="button" data-kids-complete="${esc(lesson.id)}">
            ${isDone ? "⭐ 칭찬 별 완료됨" : "⭐ 칭찬 별 받기"}
          </button>
          <button class="btn btn-sm" type="button" data-kids-open-bible="1" style="background:var(--bg);">성경 전체 장 열기 →</button>
        </div>
      </div>
    `;

    const totalKb = ReadBibleKids.formatKB(
      (bgRes.asset ? bgRes.asset.bytes : 0) +
      (charRes.asset ? charRes.asset.bytes : 0) +
      (propRes.asset ? propRes.asset.bytes : 0)
    );
    $("kidsLayerMeta").innerHTML =
      `3레이어 조합: <code>${esc(bgRes.asset ? bgRes.asset.id : "-")}</code> + ` +
      `<code>${esc(charRes.asset ? charRes.asset.id : "-")}</code>` +
      `${charRes.usedFallback ? ` (요청 <code>${esc(layers.char)}</code> 미제작 → 공용 폴백)` : ""} + ` +
      `<code>${esc(propRes.asset ? propRes.asset.id : "-")}</code> · 합계 <b>${esc(totalKb)}</b>`;
  }

  async function openKidsAssetManager() {
    if (!window.ReadBibleKids) return;
    await ReadBibleKids.ensureLoaded(backend);
    renderKidsAssetManager();
    $("kidsAssetSheet").classList.remove("hidden");
  }

  function closeKidsAssetManager() {
    $("kidsAssetSheet").classList.add("hidden");
  }

  function renderKidsSandbox() {
    if (!window.ReadBibleKids) return;
    const kState = ReadBibleKids.state;
    const bgs = ReadBibleKids.getMergedAssets("bg");
    const chars = ReadBibleKids.getMergedAssets("char");
    const props = ReadBibleKids.getMergedAssets("prop");

    if (!bgs.some((x) => x.id === kState.sandbox.bg) && bgs[0]) kState.sandbox.bg = bgs[0].id;
    if (!chars.some((x) => x.id === kState.sandbox.char) && chars[0]) kState.sandbox.char = chars[0].id;
    if (!props.some((x) => x.id === kState.sandbox.prop) && props[0]) kState.sandbox.prop = props[0].id;

    $("kidsSandboxBg").innerHTML = bgs.map((x) => `<option value="${esc(x.id)}">배경: ${esc(x.label)}</option>`).join("");
    $("kidsSandboxChar").innerHTML = chars.map((x) => `<option value="${esc(x.id)}">인물: ${esc(x.label)}</option>`).join("");
    $("kidsSandboxProp").innerHTML = props.map((x) => `<option value="${esc(x.id)}">소품: ${esc(x.label)}</option>`).join("");
    $("kidsSandboxBg").value = kState.sandbox.bg;
    $("kidsSandboxChar").value = kState.sandbox.char;
    $("kidsSandboxProp").value = kState.sandbox.prop;

    const bgRes = ReadBibleKids.resolveAsset("bg", kState.sandbox.bg);
    const charRes = ReadBibleKids.resolveAsset("char", kState.sandbox.char);
    const propRes = ReadBibleKids.resolveAsset("prop", kState.sandbox.prop);
    const anchor = kState.sandbox.prop === "prop_rainbow" ? "top-right" : "bottom-right";

    const wrap = $("kidsSandboxStageWrap");
    wrap.className = `kids-sandbox-stage-wrap ${kState.previewRatio}`;
    wrap.innerHTML = ReadBibleKids.renderStageMarkup(bgRes, charRes, propRes, anchor);
    document.querySelectorAll("#kidsSandboxRatioSeg button").forEach((b) => {
      b.classList.toggle("active", b.dataset.ratio === kState.previewRatio);
    });
  }

  function renderKidsAssetManager() {
    if (!window.ReadBibleKids) return;
    const kState = ReadBibleKids.state;
    const bgs = ReadBibleKids.getMergedAssets("bg");
    const chars = ReadBibleKids.getMergedAssets("char");
    const props = ReadBibleKids.getMergedAssets("prop");
    const totalBytes = [...bgs, ...chars, ...props].reduce((s, x) => s + (x.bytes || 0), 0);

    $("kidsMgrSummary").innerHTML =
      `배경 <b>${bgs.length}</b> · 인물 <b>${chars.length}</b> · 소품 <b>${props.length}</b> (전체 합계 <b>${esc(ReadBibleKids.formatKB(totalBytes))}</b>)<br/>` +
      `<span style="font-size:12px;color:var(--ink-muted);">브라우저에서 올린 이미지는 512px WebP로 자동 변환·저장되며, <code>Kids/assets/</code>용 파일로도 바로 내려받을 수 있습니다.</span>`;

    document.querySelectorAll("#kidsMgrTabs button").forEach((b) => {
      b.classList.toggle("active", b.dataset.kmgrTab === kState.managerTab);
    });
    $("kidsUploadLayer").value = kState.managerTab;
    $("kidsCutoutOptWrap").classList.toggle("hidden", kState.managerTab !== "char");

    const list = ReadBibleKids.getMergedAssets(kState.managerTab);
    $("kidsMgrGrid").innerHTML = list.map((a) => `
      <div class="kids-asset-tile">
        <div class="kids-asset-thumb ${a.layer === "bg" ? "is-bg" : ""}">
          <img src="${esc(a.url)}" alt="${esc(a.label)}" />
        </div>
        <div class="kids-asset-name">${esc(a.label)}${a.custom ? " *" : ""}</div>
        <div class="kids-asset-sub">${esc(a.id)} · ${esc(ReadBibleKids.formatKB(a.bytes))}</div>
        <div class="kids-asset-btns">
          <button class="kids-asset-mini-btn" type="button" data-kmgr-use="${esc(a.id)}" data-kmgr-layer="${esc(a.layer)}">미리보기</button>
          ${a.custom ? `<button class="kids-asset-mini-btn" type="button" data-kmgr-dl="${esc(a.key)}">파일저장</button>` : ""}
          ${a.custom ? `<button class="kids-asset-mini-btn danger" type="button" data-kmgr-del="${esc(a.key)}">삭제</button>` : ""}
        </div>
      </div>
    `).join("") || '<div class="empty" style="grid-column:1/-1;padding:12px 0;">이 레이어에 등록된 에셋이 없습니다.</div>';

    renderKidsSandbox();
  }

  // --- Event Wiring ---
  function bindEvents() {
    // Bottom nav
    document.querySelectorAll(".nav-item").forEach((btn) => {
      btn.addEventListener("click", () => switchNav(btn.dataset.nav));
    });

    // Reader header controls
    $("wordmarkHomeBtn").addEventListener("click", openPickerSheet);
    $("wordmarkOtherBtn").addEventListener("click", () => switchNav("reader"));
    $("bookPickerBtn").addEventListener("click", openPickerSheet);
    $("kidsModeBtn").addEventListener("click", () => switchNav("kids"));
    $("kidsExitBtn").addEventListener("click", () => switchNav("reader"));
    $("kidsOpenManagerBtn").addEventListener("click", openKidsAssetManager);
    $("adminOpenKidsManagerBtn").addEventListener("click", openKidsAssetManager);
    $("adminOpenKidsViewBtn").addEventListener("click", () => switchNav("kids"));

    // Kids Mode view events
    $("kidsCourseChips").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-kids-course]");
      if (!btn) return;
      if (Number(btn.dataset.kidsCourse) !== 1) {
        showToast("2~6과정은 1과정 시범 운영 후 순차 확장 예정입니다");
      }
    });
    $("kidsLessonChips").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-kids-lesson]");
      if (!btn || !window.ReadBibleKids) return;
      ReadBibleKids.stopSpeaking();
      ReadBibleKids.state.activeLessonId = btn.dataset.kidsLesson;
      state.userData.kids = state.userData.kids || { completedLessons: {}, lastLessonId: "" };
      state.userData.kids.lastLessonId = btn.dataset.kidsLesson;
      saveState();
      renderKidsMode();
    });
    $("kidsStoryCard").addEventListener("click", (e) => {
      if (!window.ReadBibleKids) return;
      const kState = ReadBibleKids.state;
      const lesson = ((kState.curriculum && kState.curriculum.lessons) || []).find((l) => l.id === kState.activeLessonId);
      if (!lesson) return;

      if (e.target.closest("[data-kids-speak]")) {
        const bibleTxt = $("kidsStoryCard").querySelector(".kids-bible-text")?.textContent || "";
        const ok = ReadBibleKids.speakKorean(`${lesson.title}. ${lesson.summary} ${lesson.ref}. ${bibleTxt}`);
        showToast(ok ? "말씀을 읽어드리고 있어요 🔊" : "이 기기에서는 음성 낭독을 지원하지 않습니다");
        return;
      }
      const comp = e.target.closest("[data-kids-complete]");
      if (comp) {
        const id = comp.dataset.kidsComplete;
        state.userData.kids = state.userData.kids || { completedLessons: {}, lastLessonId: id };
        if (state.userData.kids.completedLessons[id]) {
          delete state.userData.kids.completedLessons[id];
          saveState("칭찬 별을 취소했어요");
        } else {
          state.userData.kids.completedLessons[id] = BibleEngine.formatLocalDate(new Date());
          saveState("⭐ 칭찬 별을 받았어요!");
        }
        renderKidsMode();
        return;
      }
      if (e.target.closest("[data-kids-open-bible]")) {
        switchNav("reader");
        loadChapter(lesson.b, lesson.c, lesson.vStart);
      }
    });

    // Kids Image Asset Manager events
    $("kidsAssetCloseBtn").addEventListener("click", closeKidsAssetManager);
    $("kidsAssetSheet").addEventListener("click", (e) => {
      if (e.target.id === "kidsAssetSheet") closeKidsAssetManager();
    });
    $("kidsMgrTabs").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-kmgr-tab]");
      if (!btn || !window.ReadBibleKids) return;
      ReadBibleKids.state.managerTab = btn.dataset.kmgrTab;
      renderKidsAssetManager();
    });
    $("kidsUploadLayer").addEventListener("change", () => {
      const layer = $("kidsUploadLayer").value;
      $("kidsCutoutOptWrap").classList.toggle("hidden", layer !== "char");
      if (window.ReadBibleKids) {
        ReadBibleKids.state.managerTab = layer;
        renderKidsAssetManager();
      }
    });
    $("kidsUploadFileInput").addEventListener("change", () => {
      const f = $("kidsUploadFileInput").files && $("kidsUploadFileInput").files[0];
      $("kidsUploadFileName").textContent = f ? f.name : "이미지 선택 (.jpg/.png/.svg)";
      if (f && !$("kidsUploadSlug").value.trim() && window.ReadBibleKids) {
        $("kidsUploadSlug").value = ReadBibleKids.sanitizeSlug(f.name, $("kidsUploadLayer").value);
      }
    });
    $("kidsAssetUploadForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!window.ReadBibleKids) return;
      const f = $("kidsUploadFileInput").files && $("kidsUploadFileInput").files[0];
      if (!f) { showToast("이미지 파일을 먼저 선택해 주세요"); return; }
      const layer = $("kidsUploadLayer").value;
      const id = ReadBibleKids.sanitizeSlug($("kidsUploadSlug").value || f.name, layer);
      const label = $("kidsUploadLabel").value.trim() || id;
      const removeWhiteBg = $("kidsCutoutCheck").checked;
      const btn = $("kidsUploadSubmitBtn");
      btn.disabled = true;
      btn.textContent = "512px WebP 변환 중...";
      try {
        const res = await ReadBibleKids.processUploadedKidsFile(f, layer, { removeWhiteBg });
        const key = `${layer}:${id}`;
        const record = {
          key,
          layer,
          id,
          label,
          dataUrl: res.dataUrl,
          bytes: res.bytes,
          mime: res.mime,
          ext: res.ext,
          custom: true,
          updatedAt: new Date().toISOString()
        };
        await backend.saveKidsAsset(record);
        ReadBibleKids.state.customAssets.set(key, record);
        ReadBibleKids.state.sandbox[layer] = id;
        $("kidsUploadSlug").value = "";
        $("kidsUploadLabel").value = "";
        $("kidsUploadFileInput").value = "";
        $("kidsUploadFileName").textContent = "이미지 선택 (.jpg/.png/.svg)";
        renderKidsAssetManager();
        if (state.activeNav === "kids") renderKidsMode();
        showToast(`${id}.${res.ext} (${ReadBibleKids.formatKB(res.bytes)}) 저장 완료!`);
      } catch (err) {
        showToast(err.message || "이미지 변환 실패");
      } finally {
        btn.disabled = false;
        btn.textContent = "변환 후 즉시 적용";
      }
    });
    $("kidsMgrGrid").addEventListener("click", async (e) => {
      if (!window.ReadBibleKids) return;
      const useBtn = e.target.closest("[data-kmgr-use]");
      if (useBtn) {
        ReadBibleKids.state.sandbox[useBtn.dataset.kmgrLayer] = useBtn.dataset.kmgrUse;
        renderKidsSandbox();
        return;
      }
      const dlBtn = e.target.closest("[data-kmgr-dl]");
      if (dlBtn) {
        const rec = ReadBibleKids.state.customAssets.get(dlBtn.dataset.kmgrDl);
        if (rec) {
          const a = document.createElement("a");
          a.href = rec.dataUrl;
          a.download = `${rec.id}.${rec.ext || "webp"}`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          showToast(`Kids/assets/${rec.layer}/${rec.id}.${rec.ext || "webp"} 다운로드됨`);
        }
        return;
      }
      const delBtn = e.target.closest("[data-kmgr-del]");
      if (delBtn) {
        const key = delBtn.dataset.kmgrDel;
        await backend.deleteKidsAsset(key);
        ReadBibleKids.state.customAssets.delete(key);
        renderKidsAssetManager();
        if (state.activeNav === "kids") renderKidsMode();
        showToast("커스텀 이미지가 삭제되었습니다");
      }
    });
    $("kidsSandboxRatioSeg").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-ratio]");
      if (!btn || !window.ReadBibleKids) return;
      ReadBibleKids.state.previewRatio = btn.dataset.ratio;
      renderKidsSandbox();
    });
    ["kidsSandboxBg", "kidsSandboxChar", "kidsSandboxProp"].forEach((selId) => {
      $(selId).addEventListener("change", () => {
        if (!window.ReadBibleKids) return;
        ReadBibleKids.state.sandbox.bg = $("kidsSandboxBg").value;
        ReadBibleKids.state.sandbox.char = $("kidsSandboxChar").value;
        ReadBibleKids.state.sandbox.prop = $("kidsSandboxProp").value;
        renderKidsSandbox();
      });
    });

    // Main / Compare version strip & dedicated version sheet
    $("mainVerBtn").addEventListener("click", openVersionSheet);
    $("compareQuickPills").addEventListener("click", async (e) => {
      const btn = e.target.closest("[data-quick-compare]");
      if (!btn) return;
      const key = BibleEngine.normalizeKey(btn.dataset.quickCompare);
      const cfg = state.userData.config;
      state.userTouchedVersion = true;

      // Ignore accidental re-tap on the exact bible currently downloading
      if (state.loadingBibleKey === key) return;

      const alreadyActive = !!cfg.compareEnabled && cfg.compareBibleKey === key;
      if (alreadyActive) {
        cfg.compareEnabled = false;
        state.loadingBibleKey = "";
        renderVersionControls();
        await loadChapter(state.userData.reading.current.b, state.userData.reading.current.c, null, { preserveScroll: true });
        showToast("대조 끄기 (단일 역본)");
      } else {
        const target = state.bibles.find((b) => b.key === key);
        cfg.compareEnabled = true;
        cfg.compareBibleKey = key;
        if (target && !target.offlineReady) {
          state.loadingBibleKey = key;
          showToast(`${target.label} 내려받아 기기에 저장하는 중...`);
        }
        renderVersionControls();
        await loadChapter(state.userData.reading.current.b, state.userData.reading.current.c, null, { preserveScroll: true });
        updateOfflineBadge();
        if (state.userData.config.compareBibleKey === key && state.userData.config.compareEnabled) {
          showToast(`${target ? target.label : "대조"} 대조 적용됨`);
        }
      }
    });
    $("versionSheetCloseBtn").addEventListener("click", closeVersionSheet);
    $("versionSheet").addEventListener("click", (e) => {
      if (e.target.id === "versionSheet") closeVersionSheet();
    });

    $("versionSheetMainList").addEventListener("click", async (e) => {
      const btn = e.target.closest("[data-pick-main]");
      if (!btn) return;
      closeVersionSheet();
      await handleVersionChange("primary", btn.dataset.pickMain);
    });

    $("versionSheetCompareSwitch").addEventListener("click", async () => {
      if (state.bibles.length < 2) {
        showToast("비교할 두 번째 역본이 없습니다");
        return;
      }
      state.userTouchedVersion = true;
      const cfg = state.userData.config;
      const nextOn = !(cfg.compareEnabled && cfg.compareBibleKey);
      cfg.compareEnabled = nextOn;
      if (nextOn && (!cfg.compareBibleKey || cfg.compareBibleKey === cfg.activeBibleKey)) {
        const alt = state.bibles.find((b) => b.key !== cfg.activeBibleKey);
        if (alt) cfg.compareBibleKey = alt.key;
      }
      renderVersionControls();
      renderVersionSheet();
      await loadChapter(state.userData.reading.current.b, state.userData.reading.current.c, null, { preserveScroll: true });
      showToast(nextOn ? "두 역본 대조 켜짐" : "대조 꺼짐 (단일 역본 보기)");
    });

    $("versionSheetCompareList").addEventListener("click", async (e) => {
      const btn = e.target.closest("[data-pick-compare]");
      if (!btn) return;
      closeVersionSheet();
      state.userData.config.compareEnabled = true;
      await handleVersionChange("compare", btn.dataset.pickCompare);
    });

    async function swapMainAndCompare() {
      const cfg = state.userData.config;
      if (!cfg.compareBibleKey || !cfg.compareEnabled) return;
      state.userTouchedVersion = true;
      const tmp = cfg.activeBibleKey;
      cfg.activeBibleKey = cfg.compareBibleKey;
      cfg.compareBibleKey = tmp;
      renderVersionControls();
      await loadChapter(state.userData.reading.current.b, state.userData.reading.current.c, null, { preserveScroll: true });
      const mainObj = state.bibles.find((b) => b.key === cfg.activeBibleKey);
      showToast(`메인: ${mainObj ? mainObj.label : ""}로 전환됨`);
    }

    $("swapVersionsBtn").addEventListener("click", swapMainAndCompare);
    $("versionSheetSwapBtn").addEventListener("click", swapMainAndCompare);

    $("sheetPrimaryVer").addEventListener("change", (e) => handleVersionChange("primary", e.target.value));
    $("sheetCompareVer").addEventListener("change", async (e) => {
      if (e.target.value === "__none__") {
        state.userData.config.compareEnabled = false;
        renderVersionControls();
        await loadChapter(state.userData.reading.current.b, state.userData.reading.current.c);
      } else {
        state.userData.config.compareEnabled = true;
        await handleVersionChange("compare", e.target.value);
      }
    });

    function handleLayoutClick(e) {
      const btn = e.target.closest("[data-layout]");
      if (!btn) return;
      state.userData.config.compareLayout = btn.dataset.layout;
      renderVersionControls();
      renderChapter();
      saveState();
    }

    $("compareLayoutSeg").addEventListener("click", handleLayoutClick);
    $("versionSheetLayoutSeg").addEventListener("click", handleLayoutClick);

    $("versionSheetUploadInput").addEventListener("change", async (e) => {
      if (e.target.files && e.target.files.length) {
        await importBibleFiles(e.target.files);
        renderVersionSheet();
        e.target.value = "";
      }
    });

    // Display settings sheet
    $("displaySettingsBtn").addEventListener("click", () => $("displaySheet").classList.remove("hidden"));
    $("displayCloseBtn").addEventListener("click", () => $("displaySheet").classList.add("hidden"));
    $("displaySheet").addEventListener("click", (e) => {
      if (e.target.id === "displaySheet") $("displaySheet").classList.add("hidden");
    });

    $("themeSelector").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-set-theme]");
      if (!btn) return;
      state.userData.prefs.theme = btn.dataset.setTheme;
      // If user explicitly chooses a regular theme while in manuscript mode, let their choice win!
      if (state.manuscriptMode) {
        state.userData.prefs.manuscriptBg = "off";
        syncManuscriptEasterEgg();
        renderChapter();
      }
      applyPrefs();
      saveState();
    });

    $("manuscriptBgSelector").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-set-msbg]");
      if (!btn) return;
      state.userData.prefs.manuscriptBg = btn.dataset.setMsbg;
      syncManuscriptEasterEgg();
      applyPrefs();
      if (state.chapterData && state.activeNav === "reader") renderChapter();
      saveState();
    });

    $("chapterVerMeta").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-quick-msbg]");
      if (!btn) return;
      const val = btn.dataset.quickMsbg;
      state.userData.prefs.manuscriptBg = val;
      syncManuscriptEasterEgg();
      applyPrefs();
      renderChapter();
      saveState(val === "off" ? "일반 배경으로 전환됨" : (val === "hebrew" ? "사해 사본 배경 적용됨" : "고대 양피지 배경 적용됨"));
    });

    $("fontSelector").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-set-font]");
      if (!btn) return;
      state.userData.prefs.fontFamily = btn.dataset.setFont;
      applyPrefs();
      saveState();
    });

    $("customFontsRow").addEventListener("click", async (e) => {
      const pick = e.target.closest("[data-set-custom-font]");
      if (pick) {
        state.userData.prefs.fontFamily = pick.dataset.setCustomFont;
        applyPrefs();
        saveState();
        return;
      }
      const del = e.target.closest("[data-del-custom-font]");
      if (del && backend.deleteCustomFont) {
        const key = del.dataset.delCustomFont;
        await backend.deleteCustomFont(key);
        state.customFonts = state.customFonts.filter((f) => f.key !== key);
        if (state.userData.prefs.fontFamily === key) state.userData.prefs.fontFamily = "ridi";
        applyPrefs();
        saveState("사용자 폰트 삭제됨");
      }
    });

    $("uploadFontInput").addEventListener("change", async (e) => {
      const files = Array.from(e.target.files || []);
      if (!files.length || !backend.addCustomFont) return;
      let lastAdded = null;
      for (const file of files) {
        try {
          const buf = await file.arrayBuffer();
          const font = await backend.addCustomFont(file.name, buf);
          state.customFonts.push(font);
          lastAdded = font;
        } catch (err) {
          showToast(`${file.name} 로드 실패`);
        }
      }
      if (lastAdded) {
        state.userData.prefs.fontFamily = lastAdded.key;
        applyPrefs();
        saveState(`"${lastAdded.name}" 서체 적용 및 오프라인 저장됨`);
      }
      e.target.value = "";
    });

    $("fontSizeRange").addEventListener("input", (e) => {
      state.userData.prefs.fontSize = Number(e.target.value);
      applyPrefs();
      saveState();
    });
    $("fontDecBtn").addEventListener("click", () => {
      state.userData.prefs.fontSize = Math.max(14, (state.userData.prefs.fontSize || 17) - 1);
      applyPrefs();
      saveState();
    });
    $("fontIncBtn").addEventListener("click", () => {
      state.userData.prefs.fontSize = Math.min(24, (state.userData.prefs.fontSize || 17) + 1);
      applyPrefs();
      saveState();
    });
    $("lineHeightRange").addEventListener("input", (e) => {
      state.userData.prefs.lineHeight = Number(e.target.value);
      applyPrefs();
      saveState();
    });
    // Dedicated Scroll Focus Mode Drawer
    function toggleFocusDrawer(forceOpen) {
      const drawer = $("focusDrawer");
      const willOpen = typeof forceOpen === "boolean" ? forceOpen : drawer.classList.contains("hidden");
      if (willOpen) clearSelection();
      drawer.classList.toggle("hidden", !willOpen);
    }

    $("focusModeBtn").addEventListener("click", () => toggleFocusDrawer());
    $("focusDrawerCloseBtn").addEventListener("click", () => toggleFocusDrawer(false));
    $("openFocusFromDisplayBtn").addEventListener("click", () => {
      $("displaySheet").classList.add("hidden");
      toggleFocusDrawer(true);
    });
    $("focusModeSwitch").addEventListener("click", () => {
      state.userData.prefs.scrollMotion = state.userData.prefs.scrollMotion === false;
      applyFocusParams();
      saveState(state.userData.prefs.scrollMotion ? "스크롤 포커스 모드 ON" : "스크롤 포커스 모드 OFF");
    });
    $("focusPresets").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-preset]");
      if (!btn) return;
      const pr = FOCUS_PRESETS[btn.dataset.preset];
      if (!pr) return;
      state.userData.prefs.scrollMotion = true;
      Object.assign(state.userData.prefs, pr);
      applyFocusParams();
      saveState(`"${btn.textContent}" 프리셋 적용`);
    });
    $("focusSpeedRange").addEventListener("input", (e) => {
      state.userData.prefs.focusSpeed = Number(e.target.value);
      applyFocusParams();
      saveState();
    });
    $("focusContrastRange").addEventListener("input", (e) => {
      state.userData.prefs.focusContrast = Number(e.target.value);
      applyFocusParams();
      saveState();
    });
    $("focusIntensityRange").addEventListener("input", (e) => {
      state.userData.prefs.focusIntensity = Number(e.target.value);
      applyFocusParams();
      saveState();
    });
    $("focusResetBtn").addEventListener("click", () => {
      state.userData.prefs.scrollMotion = true;
      Object.assign(state.userData.prefs, FOCUS_PRESETS.reboot);
      applyFocusParams();
      saveState("리부트 기본값으로 초기화됨");
    });

    window.addEventListener("scroll", scheduleScrollReveal, { passive: true });
    window.addEventListener("resize", scheduleScrollReveal, { passive: true });

    // Verse tap, BLB Interlinear word/table tap, TR morph tap (#4), note chip tap, and OT/NT-only quick jump
    $("verseList").addEventListener("click", (e) => {
      const ilTableBtn = e.target.closest("[data-open-il-table]");
      if (ilTableBtn) {
        e.stopPropagation();
        openInterlinearTableSheet(ilTableBtn.dataset.openIlTable);
        return;
      }
      const ilWord = e.target.closest(".il-word");
      if (ilWord) {
        e.stopPropagation();
        openWordStudySheet({
          word: ilWord.dataset.ilWord,
          strong: ilWord.dataset.ilStrong,
          aux: ilWord.dataset.ilAux,
          morph: ilWord.dataset.ilMorph,
          ko: ilWord.dataset.ilKo,
          latin: ilWord.dataset.ilLat,
          b: ilWord.dataset.ilB,
          c: ilWord.dataset.ilC,
          v: ilWord.dataset.ilV
        });
        return;
      }
      const morphEl = e.target.closest(".morph-tok");
      if (morphEl) {
        e.stopPropagation();
        const code = morphEl.dataset.morph || morphEl.textContent.trim();
        openMorphSheet(code, extractPrecedingGreekWord(morphEl));
        return;
      }
      const quickJump = e.target.closest("[data-quick-jump-b]");
      if (quickJump) {
        e.stopPropagation();
        loadChapter(Number(quickJump.dataset.quickJumpB), Number(quickJump.dataset.quickJumpC));
        return;
      }
      const noteBtn = e.target.closest("[data-open-note]");
      if (noteBtn) {
        e.stopPropagation();
        openNoteSheet(noteBtn.dataset.openNote);
        return;
      }
      const item = e.target.closest(".verse-item");
      if (!item) return;
      const key = item.dataset.vKey;
      if (state.selectedVerses.has(key)) {
        state.selectedVerses.delete(key);
        item.classList.remove("selected");
      } else {
        state.selectedVerses.add(key);
        item.classList.add("selected");
      }
      updateSelectionDock();
    });

    // Quick verse jump bar for long chapters (pills + direct verse number input) (#8)
    $("verseJumpBar").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-jump-verse]");
      if (!btn) return;
      scrollToVerseNumber(btn.dataset.jumpVerse);
    });
    $("verseJumpBar").addEventListener("submit", (e) => {
      if (e.target && e.target.id === "verseJumpForm") {
        e.preventDefault();
        const inp = e.target.querySelector(".verse-jump-input");
        if (!inp) return;
        const val = inp.value.trim();
        if (val) {
          inp.blur();
          scrollToVerseNumber(val);
          inp.value = "";
        }
      }
    });

    // One-hand horizontal swipe chapter turn on Reader (#8)
    let swipeStart = null;
    $("view-reader").addEventListener("touchstart", (e) => {
      if (e.touches.length !== 1) { swipeStart = null; return; }
      if (document.querySelector(".sheet-backdrop:not(.hidden)")) { swipeStart = null; return; }
      if (e.target.closest(".compare-quick-pills, .verse-jump-bar, input, textarea, select, button")) {
        swipeStart = null;
        return;
      }
      swipeStart = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() };
    }, { passive: true });

    $("view-reader").addEventListener("touchend", (e) => {
      if (!swipeStart || !state.chapterData || e.changedTouches.length !== 1) return;
      const dx = e.changedTouches[0].clientX - swipeStart.x;
      const dy = e.changedTouches[0].clientY - swipeStart.y;
      const dt = Date.now() - swipeStart.t;
      swipeStart = null;
      if (dt > 600 || Math.abs(dx) < 75 || Math.abs(dx) < Math.abs(dy) * 1.8) return;
      const delta = dx < 0 ? 1 : -1;
      const adj = BibleEngine.getAdjacentChapter(state.books, state.chapterData.b, state.chapterData.c, delta);
      if (adj) {
        loadChapter(adj.b, adj.c);
        const bk = state.books[adj.b];
        showToast(`${bk ? bk.n : ""} ${adj.c}장`);
      }
    }, { passive: true });

    // All-Compare & Morph sheets events (#4, #5)
    $("allCompareCloseBtn").addEventListener("click", closeAllCompareSheet);
    $("allCompareSheet").addEventListener("click", (e) => {
      if (e.target.id === "allCompareSheet") { closeAllCompareSheet(); return; }
      const morphEl = e.target.closest(".morph-tok");
      if (morphEl) {
        e.stopPropagation();
        const code = morphEl.dataset.morph || morphEl.textContent.trim();
        openMorphSheet(code, extractPrecedingGreekWord(morphEl));
      }
    });
    $("morphSheetCloseBtn").addEventListener("click", closeMorphSheet);
    $("morphSheet").addEventListener("click", (e) => {
      if (e.target.id === "morphSheet") closeMorphSheet();
    });
    $("interlinearCloseBtn").addEventListener("click", closeInterlinearSheet);
    $("interlinearSheet").addEventListener("click", (e) => {
      if (e.target.id === "interlinearSheet") { closeInterlinearSheet(); return; }
      const trRow = e.target.closest(".il-tr-row");
      if (trRow) {
        openWordStudySheet({
          word: trRow.dataset.ilWord,
          strong: trRow.dataset.ilStrong,
          aux: trRow.dataset.ilAux,
          morph: trRow.dataset.ilMorph,
          ko: trRow.dataset.ilKo,
          latin: trRow.dataset.ilLat,
          b: trRow.dataset.ilB,
          c: trRow.dataset.ilC,
          v: trRow.dataset.ilV
        });
      }
    });

    // Selection dock actions
    $("selectionDock").addEventListener("click", (e) => {
      const hlBtn = e.target.closest("[data-hl]");
      if (hlBtn) {
        applyHighlightToSelection(hlBtn.dataset.hl);
        return;
      }
    });

    $("dockCompareAllBtn").addEventListener("click", openAllCompareForSelection);
    $("dockCardBtn").addEventListener("click", generateAndShareVerseCard);

    $("dockNoteBtn").addEventListener("click", () => {
      const rows = getSelectedVerseRows();
      if (!rows.length) return;
      const firstKey = rows[0].verseKey;
      clearSelection();
      openNoteSheet(firstKey);
    });

    $("dockSaveVerseBtn").addEventListener("click", () => {
      const rows = getSelectedVerseRows();
      if (!rows.length || !state.chapterData) return;
      const data = state.chapterData;
      const first = rows[0];
      const ref = formatSelectionRef(rows).replace(/\s*\(\d+절\)$/, "");
      const combinedText = rows.map((r) => r.primaryText).join(" ");
      const combinedCompare = rows.some((r) => r.compareText)
        ? rows.map((r) => r.compareText || "").filter(Boolean).join(" ")
        : "";
      clearSelection();
      openVerseSheet({
        id: `${state.userData.config.activeBibleKey}:${data.b}-${data.c}-${first.v}`,
        b: data.b,
        c: data.c,
        v: rows.length === 1 ? first.v : `${first.vStart}-${rows[rows.length - 1].vEnd}`,
        ref,
        version: data.primaryLabel,
        fullText: combinedText,
        shortText: combinedText,
        compareVersion: data.compareLabel || "",
        compareText: combinedCompare
      });
    });

    $("dockCopyBtn").addEventListener("click", copySelectedVerses);

    // Chapter prev / complete / next
    $("prevChapterBtn").addEventListener("click", () => {
      if (!state.chapterData) return;
      const prev = BibleEngine.getAdjacentChapter(state.books, state.chapterData.b, state.chapterData.c, -1);
      if (prev) loadChapter(prev.b, prev.c);
    });

    $("nextChapterBtn").addEventListener("click", () => {
      if (!state.chapterData) return;
      const next = BibleEngine.getAdjacentChapter(state.books, state.chapterData.b, state.chapterData.c, 1);
      if (next) loadChapter(next.b, next.c);
    });

    $("toggleCompleteBtn").addEventListener("click", () => {
      if (!state.chapterData) return;
      const chKey = `${state.chapterData.b}-${state.chapterData.c}`;
      const completed = state.userData.reading.completed;
      if (completed[chKey]) {
        delete completed[chKey];
        renderChapter();
        saveState("읽기 완료를 취소했습니다");
      } else {
        completed[chKey] = BibleEngine.formatLocalDate(new Date());
        renderChapter();
        const stats = BibleEngine.computeReadingStats(completed);
        saveState(`${state.chapterData.book.n} ${state.chapterData.c}장 통독 완료! (${stats.totalPct.toFixed(1)}%)`);
      }
    });

    // Picker sheet events (including Ribbons, Recent History & Verse Jump #6, #8)
    $("pickerCloseBtn").addEventListener("click", closePickerSheet);
    $("pickerSheet").addEventListener("click", (e) => {
      if (e.target.id === "pickerSheet") closePickerSheet();
    });
    $("pickerQuickNav").addEventListener("click", (e) => {
      const pinBtn = e.target.closest("[data-ribbon-pin]");
      if (pinBtn) {
        const slot = pinBtn.dataset.ribbonPin;
        const cur = state.userData.reading.current || { b: 0, c: 1 };
        state.userData.reading.ribbons[slot] = { b: cur.b, c: cur.c };
        const bk = state.books[cur.b];
        const slotMeta = RIBBON_SLOTS.find((s) => s.key === slot);
        renderPickerSheet();
        saveState(`${slotMeta ? slotMeta.label : ""} 가름끈에 ${bk ? bk.n : ""} ${cur.c}장 저장됨`);
        return;
      }
      const jumpRib = e.target.closest("[data-ribbon-jump]");
      if (jumpRib) {
        const saved = state.userData.reading.ribbons[jumpRib.dataset.ribbonJump];
        if (saved) {
          closePickerSheet();
          loadChapter(saved.b, saved.c);
        }
        return;
      }
      const histBtn = e.target.closest("[data-history-b]");
      if (histBtn) {
        closePickerSheet();
        loadChapter(Number(histBtn.dataset.historyB), Number(histBtn.dataset.historyC));
      }
    });
    $("pickerTestamentTabs").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-testament]");
      if (!btn) return;
      state.pickerTestament = btn.dataset.testament;
      state.pickerSelectedBook = null;
      renderPickerSheet();
    });
    $("pickerBooksGrid").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-pick-book]");
      if (!btn) return;
      state.pickerSelectedBook = Number(btn.dataset.pickBook);
      renderPickerSheet();
    });
    $("pickerBackBooksBtn").addEventListener("click", () => {
      state.pickerSelectedBook = null;
      renderPickerSheet();
    });
    $("pickerChaptersGrid").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-pick-ch]");
      if (!btn) return;
      const b = state.pickerSelectedBook;
      const c = Number(btn.dataset.pickCh);
      const vRaw = $("pickerVerseInput") ? parseInt($("pickerVerseInput").value, 10) : NaN;
      const targetV = (!isNaN(vRaw) && vRaw > 0) ? vRaw : null;
      closePickerSheet();
      loadChapter(b, c, targetV);
    });

    // Daily Reading Plan card events (#2)
    $("todayPlanCard").addEventListener("click", (e) => {
      const selPlan = e.target.closest("[data-select-plan]");
      if (selPlan) {
        const plan = state.userData.reading.plan || { id: "balanced1y", startDate: "" };
        plan.id = selPlan.dataset.selectPlan;
        if (!plan.startDate) plan.startDate = BibleEngine.formatLocalDate(new Date());
        state.userData.reading.plan = plan;
        state.planViewDayOffset = 0;
        saveState("통독 플랜이 변경되었습니다");
        renderPlan();
        return;
      }
      const dayDelta = e.target.closest("[data-plan-day-delta]");
      if (dayDelta) {
        const plan = state.userData.reading.plan || { id: "balanced1y", startDate: "" };
        const def = ReadBibleStudy.PLAN_DEFS.find((p) => p.id === plan.id) || ReadBibleStudy.PLAN_DEFS[0];
        const todayDay = ReadBibleStudy.computePlanDayNumber(plan.startDate, def.days);
        const nextView = Math.max(1, Math.min(def.days, todayDay + state.planViewDayOffset + Number(dayDelta.dataset.planDayDelta)));
        state.planViewDayOffset = nextView - todayDay;
        renderPlan();
        return;
      }
      if (e.target.closest("[data-plan-day-today]")) {
        state.planViewDayOffset = 0;
        renderPlan();
        return;
      }
      if (e.target.closest("[data-plan-restart]")) {
        const plan = state.userData.reading.plan || { id: "balanced1y", startDate: "" };
        plan.startDate = BibleEngine.formatLocalDate(new Date());
        state.userData.reading.plan = plan;
        state.planViewDayOffset = 0;
        saveState("오늘을 1일차로 설정했습니다");
        renderPlan();
        return;
      }
      const completeDayBtn = e.target.closest("[data-plan-complete-day]");
      if (completeDayBtn) {
        const dayNum = Number(completeDayBtn.dataset.planCompleteDay);
        const plan = state.userData.reading.plan || { id: "balanced1y", startDate: "" };
        const chapters = ReadBibleStudy.getPlanDayChapters(plan.id, dayNum, state.books);
        const completed = state.userData.reading.completed;
        const allDone = chapters.every((ch) => !!completed[`${ch.b}-${ch.c}`]);
        const todayStr = BibleEngine.formatLocalDate(new Date());
        for (const ch of chapters) {
          const k = `${ch.b}-${ch.c}`;
          if (allDone) delete completed[k];
          else completed[k] = completed[k] || todayStr;
        }
        saveState(allDone ? `${dayNum}일차 완료를 해제했습니다` : `${dayNum}일차 ${chapters.length}장 통독 완료!`);
        renderPlan();
      }
    });

    // Reading Plan events
    $("planFilterChips").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-plan-filter]");
      if (!btn) return;
      state.planFilter = btn.dataset.planFilter;
      renderPlan();
    });

    $("view-plan").addEventListener("click", (e) => {
      const jump = e.target.closest("[data-jump-b]");
      if (jump) {
        switchNav("reader");
        loadChapter(Number(jump.dataset.jumpB), Number(jump.dataset.jumpC));
        return;
      }
      const exp = e.target.closest("[data-plan-expand]");
      if (exp) {
        const idx = Number(exp.dataset.planExpand);
        state.expandedPlanBook = state.expandedPlanBook === idx ? null : idx;
        renderPlan();
        return;
      }
      const toggleCh = e.target.closest("[data-plan-toggle-b]");
      if (toggleCh) {
        const key = `${toggleCh.dataset.planToggleB}-${toggleCh.dataset.planToggleC}`;
        if (state.userData.reading.completed[key]) delete state.userData.reading.completed[key];
        else state.userData.reading.completed[key] = BibleEngine.formatLocalDate(new Date());
        saveState();
        renderPlan();
        return;
      }
      const allBtn = e.target.closest("[data-book-all-done]");
      if (allBtn) {
        const bIdx = Number(allBtn.dataset.bookAllDone);
        const book = state.books[bIdx];
        const today = BibleEngine.formatLocalDate(new Date());
        let doneCnt = 0;
        for (let ch = 1; ch <= book.c; ch++) {
          if (state.userData.reading.completed[`${bIdx}-${ch}`]) doneCnt++;
        }
        const markDone = doneCnt < book.c;
        for (let ch = 1; ch <= book.c; ch++) {
          const k = `${bIdx}-${ch}`;
          if (markDone) state.userData.reading.completed[k] = state.userData.reading.completed[k] || today;
          else delete state.userData.reading.completed[k];
        }
        saveState(markDone ? `${book.n} 전체 완료` : `${book.n} 체크 해제됨`);
        renderPlan();
      }
    });

    // Search events
    $("searchForm").addEventListener("submit", (e) => {
      e.preventDefault();
      $("searchInput").blur();
      runSearch($("searchInput").value);
    });
    $("quickSearchChips").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-q]");
      if (!btn) return;
      $("searchInput").value = btn.dataset.q;
      runSearch(btn.dataset.q);
    });
    $("searchScopeChips").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-scope]");
      if (!btn) return;
      state.searchScope = btn.dataset.scope;
      document.querySelectorAll("#searchScopeChips .chip").forEach((c) => {
        c.classList.toggle("active", c === btn);
      });
      if ($("searchInput").value.trim()) runSearch($("searchInput").value);
    });
    $("searchCompareToggle").addEventListener("click", () => {
      state.searchShowCompare = !state.searchShowCompare;
      updateSearchScopeLabels();
      renderSearchResults();
    });
    $("searchResults").addEventListener("click", (e) => {
      const jump = e.target.closest("[data-search-jump]");
      if (jump) {
        const item = state.lastSearch.items[Number(jump.dataset.searchJump)];
        if (item) {
          switchNav("reader");
          loadChapter(item.b, item.c, item.v);
        }
        return;
      }
      const saveBtn = e.target.closest("[data-search-save]");
      if (saveBtn) {
        const item = state.lastSearch.items[Number(saveBtn.dataset.searchSave)];
        if (item) {
          openVerseSheet({
            id: item.id,
            b: item.b,
            c: item.c,
            v: item.v,
            ref: item.ref,
            version: item.version,
            fullText: item.text,
            shortText: item.text,
            compareVersion: item.compareVersion || "",
            compareText: item.compareText || ""
          });
        }
      }
    });

    // Notes tab events
    $("notesSubTabs").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-sub]");
      if (!btn) return;
      state.notesSub = btn.dataset.sub;
      state.notesFilter = "__all__";
      renderNotes();
    });
    $("notesFilterRow").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-nfilter]");
      if (!btn) return;
      state.notesFilter = btn.dataset.nfilter;
      renderNotes();
    });

    let delTimer = null;
    $("notesList").addEventListener("click", (e) => {
      const jump = e.target.closest("[data-jump-b]");
      if (jump) {
        switchNav("reader");
        loadChapter(Number(jump.dataset.jumpB), Number(jump.dataset.jumpC), jump.dataset.jumpV);
        return;
      }
      const fav = e.target.closest("[data-fav-id]");
      if (fav) {
        const target = state.userData.verses.find((v) => v.id === fav.dataset.favId);
        if (target) {
          target.favorite = !target.favorite;
          saveState();
          renderNotes();
        }
        return;
      }
      const editV = e.target.closest("[data-edit-verse]");
      if (editV) {
        const v = state.userData.verses.find((x) => x.id === editV.dataset.editVerse);
        if (v) openVerseSheet(v);
        return;
      }
      const delV = e.target.closest("[data-del-verse]");
      if (delV) {
        const id = delV.dataset.delVerse;
        if (state.deleteConfirmId === id) {
          state.deleteConfirmId = null;
          state.userData.verses = state.userData.verses.filter((x) => x.id !== id);
          saveState("말씀이 삭제되었습니다");
          renderNotes();
        } else {
          state.deleteConfirmId = id;
          renderNotes();
          clearTimeout(delTimer);
          delTimer = setTimeout(() => { state.deleteConfirmId = null; renderNotes(); }, 3000);
        }
        return;
      }
      const delHl = e.target.closest("[data-del-hl]");
      if (delHl) {
        delete state.userData.highlights[delHl.dataset.delHl];
        saveState("형광펜 해제됨");
        renderNotes();
        return;
      }
      const editMemo = e.target.closest("[data-edit-memo]");
      if (editMemo) {
        openNoteSheet(editMemo.dataset.editMemo);
      }
    });

    // Note sheet events
    $("noteCloseBtn").addEventListener("click", closeNoteSheet);
    $("noteCancelBtn").addEventListener("click", closeNoteSheet);
    $("noteSheet").addEventListener("click", (e) => {
      if (e.target.id === "noteSheet") closeNoteSheet();
    });
    $("noteSaveBtn").addEventListener("click", () => {
      const key = state.editingNoteKey;
      if (!key) return;
      const text = $("noteTextarea").value.trim();
      if (!text) {
        delete state.userData.notes[key];
      } else {
        const [bStr, cStr, vStr] = key.split("-");
        const book = state.books[Number(bStr)] || BibleEngine.DEFAULT_BOOKS_META[0];
        state.userData.notes[key] = {
          ref: `${book.n} ${cStr}:${vStr}`,
          text,
          updatedAt: new Date().toISOString()
        };
      }
      closeNoteSheet();
      renderChapter();
      if (state.activeNav === "notes") renderNotes();
      saveState("묵상 메모 저장됨");
    });
    $("noteDeleteBtn").addEventListener("click", () => {
      if (state.editingNoteKey) {
        delete state.userData.notes[state.editingNoteKey];
        closeNoteSheet();
        renderChapter();
        if (state.activeNav === "notes") renderNotes();
        saveState("묵상 메모 삭제됨");
      }
    });

    // Verse sheet events
    $("verseCancelBtn").addEventListener("click", closeVerseSheet);
    $("verseSheet").addEventListener("click", (e) => {
      if (e.target.id === "verseSheet") closeVerseSheet();
    });
    $("verseSheetStar").addEventListener("click", () => {
      state.editingVerse.favorite = !state.editingVerse.favorite;
      renderVerseSheet();
    });
    $("verseShortText").addEventListener("input", () => {
      state.editingVerse.shortText = $("verseShortText").value;
      updateVerseCharStatus();
    });
    $("verseResetBtn").addEventListener("click", () => {
      state.editingVerse.shortText = state.editingVerse.fullText;
      $("verseShortText").value = state.editingVerse.fullText;
      updateVerseCharStatus();
    });
    $("verseCatChips").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-vcat]");
      if (!btn) return;
      const c = btn.dataset.vcat;
      const arr = state.editingVerse.categories;
      const idx = arr.indexOf(c);
      if (idx >= 0) arr.splice(idx, 1);
      else arr.push(c);
      btn.classList.toggle("active", idx < 0);
    });
    $("verseSlotChips").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-vslot]");
      if (!btn) return;
      const s = btn.dataset.vslot;
      const arr = state.editingVerse.timeSlots;
      const idx = arr.indexOf(s);
      if (idx >= 0) arr.splice(idx, 1);
      else arr.push(s);
      btn.classList.toggle("active", idx < 0);
    });
    $("verseSaveBtn").addEventListener("click", () => {
      const ed = state.editingVerse;
      const shortText = $("verseShortText").value.trim();
      if (!shortText) {
        showToast("위젯 문구를 입력해 주세요");
        return;
      }
      ed.shortText = shortText;
      const list = state.userData.verses;
      const idx = list.findIndex((x) => x.id === ed.id || (x.ref === ed.ref && (!x.version || x.version === ed.version)));
      if (idx >= 0) list[idx] = { ...list[idx], ...ed };
      else list.unshift(ed);
      closeVerseSheet();
      renderChapter();
      if (state.activeNav === "notes") renderNotes();
      saveState(`${ed.ref} 내 말씀에 저장됨`);
    });

    // Widget tab events
    $("widgetModeGrid").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-wmode]");
      if (!btn) return;
      state.userData.config.widgetMode = btn.dataset.wmode;
      saveState("위젯 모드 변경됨");
      renderWidgetTab();
    });
    $("widgetActiveCatChips").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-wcat]");
      if (!btn) return;
      state.userData.config.activeCategory = btn.dataset.wcat;
      saveState();
      renderWidgetTab();
    });
    $("toggleWidgetCompare").addEventListener("click", () => {
      state.userData.config.widgetShowCompare = !state.userData.config.widgetShowCompare;
      saveState();
      renderWidgetTab();
    });
    $("toggleWidgetProgress").addEventListener("click", () => {
      state.userData.config.widgetShowProgress = !state.userData.config.widgetShowProgress;
      saveState();
      renderWidgetTab();
    });
    $("widgetIntervalChips").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-wint]");
      if (!btn) return;
      state.userData.config.refreshMinutes = Number(btn.dataset.wint);
      saveState();
      renderWidgetTab();
    });
    $("addCatBtn").addEventListener("click", () => {
      const name = $("newCatInput").value.trim();
      if (!name) return;
      if (!state.userData.config.categories.includes(name)) {
        state.userData.config.categories.push(name);
        $("newCatInput").value = "";
        saveState(`"${name}" 카테고리 추가됨`);
        renderWidgetTab();
      }
    });
    $("catManageRow").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-del-cat]");
      if (!btn) return;
      const name = btn.dataset.delCat;
      state.userData.config.categories = state.userData.config.categories.filter((c) => c !== name);
      for (const v of state.userData.verses) {
        if (Array.isArray(v.categories)) v.categories = v.categories.filter((c) => c !== name);
      }
      saveState(`"${name}" 삭제됨`);
      renderWidgetTab();
    });

    $("savePwaUrlBtn").addEventListener("click", () => {
      state.userData.config.pwaUrl = $("pwaUrlInput").value.trim();
      saveState("PWA 주소가 저장되었습니다");
    });

    // Supabase Cloud Sync events
    $("genSyncKeyBtn").addEventListener("click", () => {
      if (!window.ReadBibleCloud) return;
      $("cloudSyncKeyInput").value = ReadBibleCloud.generateSyncKey();
      showToast("동기화 코드가 생성되었습니다");
    });

    $("cloudConnectBtn").addEventListener("click", async () => {
      if (!window.ReadBibleCloud) return;
      try {
        const cfg = ReadBibleCloud.saveConfig({
          url: $("cloudUrlInput").value,
          anonKey: $("cloudKeyInput").value,
          syncKey: $("cloudSyncKeyInput").value
        });
        showToast("Supabase 연결 중...");
        await syncWithCloud({ cfg, silent: false });
      } catch (err) {
        showToast(err.message || "연결 실패");
      }
    });

    $("cloudSyncNowBtn").addEventListener("click", async () => {
      await syncWithCloud({ silent: false });
    });

    $("cloudCopyLinkBtn").addEventListener("click", async () => {
      if (!window.ReadBibleCloud) return;
      const link = ReadBibleCloud.buildMagicLink();
      if (!link) return;
      try {
        await navigator.clipboard.writeText(link);
        showToast("다른 기기 연결 링크 복사됨");
      } catch {
        prompt("아래 링크를 복사해 아이폰 Safari로 열어주세요:", link);
      }
    });

    $("cloudExportScriptableBtn").addEventListener("click", () => {
      if (!window.ReadBibleCloud) return;
      try {
        const json = ReadBibleCloud.exportScriptableConfigJson();
        const blob = new Blob([json], { type: "application/json;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "bible-cloud.json";
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        showToast("bible-cloud.json 저장됨 (Scriptable/BibleApp 폴더에 넣기)");
      } catch (err) {
        showToast(err.message);
      }
    });

    $("cloudDisconnectBtn").addEventListener("click", () => {
      if (!window.ReadBibleCloud) return;
      ReadBibleCloud.clearConfig();
      $("cloudSyncKeyInput").value = "";
      lastCloudSyncTime = "";
      renderCloudSyncUI();
      showToast("클라우드 연결이 해제되었습니다");
    });

    window.addEventListener("online", () => {
      renderCloudSyncUI();
      if (window.ReadBibleCloud && ReadBibleCloud.loadConfig()) {
        if (ReadBibleCloud.isDirty()) scheduleCloudPush();
        else syncWithCloud({ silent: true });
      }
    });
    window.addEventListener("offline", () => renderCloudSyncUI());

    // Admin Auth & Shared Bible Storage events
    $("adminAuthCloseBtn").addEventListener("click", closeAdminAuthSheet);
    $("adminAuthSheet").addEventListener("click", (e) => {
      if (e.target.id === "adminAuthSheet") closeAdminAuthSheet();
    });

    // Secret 5-tap admin trigger (invisible to shared users, works inside iOS Home Screen PWA with no URL bar)
    let adminTapCount = 0;
    let adminTapTimer = null;
    function handleSecretAdminTap() {
      if (state.env !== "pwa") return;
      adminTapCount++;
      clearTimeout(adminTapTimer);
      adminTapTimer = setTimeout(() => { adminTapCount = 0; }, 2200);
      if (adminTapCount >= 5) {
        adminTapCount = 0;
        if (state.isAdmin) {
          switchNav("widget");
          showToast("이미 관리자 모드입니다");
        } else {
          switchNav("widget");
          openAdminAuthSheet();
        }
      }
    }
    const widgetHero = document.querySelector("#view-widget .page-headline");
    if (widgetHero) widgetHero.addEventListener("click", handleSecretAdminTap);
    $("offlineBadge").addEventListener("click", handleSecretAdminTap);

    $("adminAuthForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!window.ReadBibleCloud) return;
      const pass = $("adminPasscodeInput").value.trim();
      if (!pass) return;
      $("adminAuthStatus").textContent = "서버 인증 확인 중...";
      $("adminAuthStatus").style.color = "var(--ink-muted)";
      const res = await ReadBibleCloud.loginAdmin(pass);
      if (res && res.ok) {
        state.isAdmin = true;
        if (!/^#admin\/?$/i.test(location.hash || "")) {
          history.replaceState(null, "", location.pathname + location.search + "#admin");
        }
        closeAdminAuthSheet();
        switchNav("widget");
        renderWidgetTab();
        applyAdminModeUI();
        showToast("관리자 모드가 열렸습니다");
      } else {
        $("adminAuthStatus").style.color = "var(--danger)";
        $("adminAuthStatus").textContent = (res && res.error) || "비밀번호가 올바르지 않습니다.";
      }
    });

    $("adminLogoutBtn").addEventListener("click", () => {
      if (window.ReadBibleCloud) ReadBibleCloud.clearAdminToken();
      state.isAdmin = false;
      history.replaceState(null, "", location.pathname + location.search);
      applyAdminModeUI();
      if (state.activeNav === "widget") renderWidgetTab();
      showToast("관리자 로그아웃됨 (공유 모드로 전환)");
    });

    $("copyShareUrlBtn").addEventListener("click", async () => {
      if (!window.ReadBibleCloud) return;
      const url = ReadBibleCloud.buildShareLink();
      try {
        await navigator.clipboard.writeText(url);
        showToast("공유용 주소 복사됨 (지인에게 바로 보내세요)");
      } catch {
        prompt("공유용 주소:", url);
      }
    });

    $("copyAdminUrlBtn").addEventListener("click", async () => {
      if (!window.ReadBibleCloud) return;
      const url = ReadBibleCloud.buildAdminLink();
      try {
        await navigator.clipboard.writeText(url);
        showToast("관리용 주소(#admin) 복사됨");
      } catch {
        prompt("관리용 주소:", url);
      }
    });

    $("adminUploadBibleInput").addEventListener("change", async (e) => {
      const files = Array.from(e.target.files || []);
      if (!files.length || !window.ReadBibleCloud) return;
      let uploaded = 0;
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        try {
          showToast(`"${file.name}" 분석 및 서버 업로드 중...`);
          const text = await file.text();
          const parsed = BibleEngine.parseUploadedBibleFile(file.name, text);
          const sortOrder = (state.cloudCatalog.length + i + 1) * 10;
          await ReadBibleCloud.uploadCloudBible(parsed, sortOrder);
          uploaded++;
        } catch (err) {
          showToast(`${file.name}: ${err.message || "업로드 실패"}`);
        }
      }
      e.target.value = "";
      if (uploaded > 0) {
        await refreshAdminCloudBibles();
        const boot = await backend.init();
        state.bibles = boot.bibles;
        state.userData = boot.userData;
        renderVersionControls();
        updateOfflineBadge();
        renderWidgetTab();
        const cur = state.userData.reading.current || { b: 0, c: 1 };
        await loadChapter(cur.b, cur.c);
        showToast(`${uploaded}개 공유 역본 업로드 완료!`);
      }
    });

    $("adminCloudBiblesList").addEventListener("click", async (e) => {
      const btn = e.target.closest("[data-admin-del-cloud]");
      if (!btn || !window.ReadBibleCloud) return;
      const key = btn.dataset.adminDelCloud;
      const storagePath = btn.dataset.adminDelPath;
      btn.disabled = true;
      btn.textContent = "삭제 중...";
      try {
        await ReadBibleCloud.deleteCloudBible(key, storagePath);
        if (backend.deleteCustomBible) await backend.deleteCustomBible(key);
        await refreshAdminCloudBibles();
        const boot = await backend.init();
        state.bibles = boot.bibles;
        state.userData = boot.userData;
        renderVersionControls();
        renderWidgetTab();
        showToast("공유 역본이 삭제되었습니다");
      } catch (err) {
        showToast(err.message || "삭제 실패");
        refreshAdminCloudBibles();
      }
    });

    // Onboarding multi-file bible import inside reader
    $("verseList").addEventListener("change", async (e) => {
      if (e.target.id === "onboardingBibleInput" && e.target.files && e.target.files.length) {
        await importBibleFiles(e.target.files);
        e.target.value = "";
      }
    });

    // Offline Bibles Card dynamic events (Cache all / Upload / Delete)
    $("offlineBiblesCard").addEventListener("click", async (e) => {
      if (e.target.id === "cacheAllOfflineBtn") {
        const btn = e.target;
        btn.disabled = true;
        btn.textContent = "오프라인 저장 중...";
        try {
          await backend.cacheAllOffline((done, total, label) => {
            btn.textContent = `저장 중 (${done}/${total}) ${label}`;
          });
          updateOfflineBadge();
          renderWidgetTab();
          showToast("모든 역본이 오프라인 저장되었습니다!");
        } catch (err) {
          showToast(err.message || "오프라인 저장 실패");
          btn.disabled = false;
          btn.textContent = "전체 역본 오프라인 저장";
        }
        return;
      }
      const delBible = e.target.closest("[data-del-bible]");
      if (delBible && backend.deleteCustomBible) {
        await backend.deleteCustomBible(delBible.dataset.delBible);
        const boot = backend.getBootstrapState();
        state.bibles = boot.bibles;
        state.userData = boot.userData;
        renderVersionControls();
        renderWidgetTab();
        showToast("역본이 삭제되었습니다");
      }
    });

    $("offlineBiblesCard").addEventListener("change", async (e) => {
      if (e.target.id === "uploadBibleInput" && e.target.files && e.target.files.length) {
        await importBibleFiles(e.target.files);
        e.target.value = "";
      }
    });

    // Export / Import my_verses.json
    $("exportDataBtn").addEventListener("click", () => {
      const json = backend.exportUserDataJson();
      const blob = new Blob([json], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "my_verses.json";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast("my_verses.json 다운로드됨");
    });

    $("importDataInput").addEventListener("change", async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        const text = await file.text();
        const boot = await backend.importUserData(text);
        state.userData = boot.userData;
        applyPrefs();
        renderVersionControls();
        await loadChapter(state.userData.reading.current.b, state.userData.reading.current.c);
        renderWidgetTab();
        showToast("백업 데이터를 복원했습니다");
      } catch {
        showToast("올바른 JSON 백업 파일이 아닙니다");
      }
      e.target.value = "";
    });
  }

  async function handleVersionChange(role, newKey) {
    const cfg = state.userData.config;
    const norm = BibleEngine.normalizeKey(newKey);
    state.userTouchedVersion = true;
    const target = state.bibles.find((b) => b.key === norm);

    if (role === "primary") {
      if (norm === cfg.compareBibleKey) {
        cfg.compareBibleKey = cfg.activeBibleKey;
      }
      cfg.activeBibleKey = norm;
    } else {
      if (norm === cfg.activeBibleKey) {
        cfg.activeBibleKey = cfg.compareBibleKey;
      }
      cfg.compareBibleKey = norm;
    }

    if (target && !target.offlineReady) {
      state.loadingBibleKey = norm;
      showToast(`${target.label} 내려받아 기기에 저장하는 중...`);
    }
    renderVersionControls();
    await loadChapter(state.userData.reading.current.b, state.userData.reading.current.c, null, { preserveScroll: true });
    updateOfflineBadge();
    if (target) {
      showToast(role === "primary" ? `메인: ${target.label} 적용됨` : `대조: ${target.label} 적용됨`);
    }
  }

  // --- Bootstrap ---
  async function init() {
    if (ReadBibleStorage.isScriptableEnv()) {
      document.body.classList.add("scriptable-env");
    } else {
      const isIOSStandalone = window.navigator.standalone === true ||
        (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches && /iPhone|iPad|iPod/i.test(navigator.userAgent));
      if (isIOSStandalone) {
        document.body.classList.add("ios-standalone");
      }
      if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
        const hadController = !!navigator.serviceWorker.controller;
        navigator.serviceWorker.addEventListener("controllerchange", () => {
          if (hadController && !window.__swReloaded) {
            window.__swReloaded = true;
            location.reload();
          }
        });
        navigator.serviceWorker.register("./sw.js", { updateViaCache: "none" }).then((reg) => {
          reg.update().catch(() => {});
        }).catch(() => {});
      }
    }

    bindEvents();

    // Capture admin entry immediately BEFORE heavy Bible downloads
    // Rule: Clean Share URL (no #admin) ALWAYS stays in Share Mode!
    // Admin Mode ONLY activates when URL has #admin, ?admin, #admin-key=..., or secret 5-tap.
    const initialHash = (location.hash || "").trim();
    const initialSearch = new URLSearchParams(location.search);
    const isAdminHash = /^#admin\/?$/i.test(initialHash) || initialSearch.has("admin");
    const isAdminKeyHash = /^#admin-key=/i.test(initialHash);
    let initialAdminPass = "";
    if (isAdminKeyHash) {
      initialAdminPass = decodeURIComponent(initialHash.replace(/^#admin-key=/i, "")).trim();
      // Strip secret password immediately from URL bar, keeping clean #admin
      if (!ReadBibleStorage.isScriptableEnv()) {
        history.replaceState(null, "", location.pathname + "#admin");
      }
    } else if (initialSearch.has("admin") && !ReadBibleStorage.isScriptableEnv()) {
      history.replaceState(null, "", location.pathname + "#admin");
    }

    async function handleAdminEntryNow(hashStr) {
      if (state.env !== "pwa" || !window.ReadBibleCloud) return;
      const h = String(hashStr || "").trim();
      if (/^#admin-key=/i.test(h)) {
        const pass = decodeURIComponent(h.replace(/^#admin-key=/i, "")).trim();
        history.replaceState(null, "", location.pathname + "#admin");
        if (pass) {
          const res = await ReadBibleCloud.loginAdmin(pass);
          if (res && res.ok) {
            state.isAdmin = true;
            switchNav("widget");
            renderWidgetTab();
            applyAdminModeUI();
            showToast("관리자 모드로 접속되었습니다");
          } else {
            switchNav("widget");
            openAdminAuthSheet();
            $("adminAuthStatus").style.color = "var(--danger)";
            $("adminAuthStatus").textContent = (res && res.error) || "관리자 인증에 실패했습니다.";
          }
        }
      } else if (/^#admin\/?$/i.test(h)) {
        if (state.isAdmin) {
          switchNav("widget");
          return;
        }
        const v = await ReadBibleCloud.verifyAdminToken();
        if (v && v.ok && v.valid) {
          state.isAdmin = true;
          switchNav("widget");
          renderWidgetTab();
          applyAdminModeUI();
        } else {
          switchNav("widget");
          openAdminAuthSheet();
        }
      } else if (!h || (!/^#admin/i.test(h) && !/^#read\//i.test(h))) {
        // Navigated back to clean Share URL -> immediately switch back to Share Mode
        if (state.isAdmin) {
          state.isAdmin = false;
          applyAdminModeUI();
          if (state.activeNav === "widget") renderWidgetTab();
        }
      }
    }

    // Open admin modal (or verify token) immediately if user navigated directly to #admin
    if (!ReadBibleStorage.isScriptableEnv() && window.ReadBibleCloud) {
      if (isAdminKeyHash && initialAdminPass) {
        ReadBibleCloud.loginAdmin(initialAdminPass).then((res) => {
          if (res && res.ok) {
            state.isAdmin = true;
            switchNav("widget");
            renderWidgetTab();
            applyAdminModeUI();
            showToast("관리자 모드로 접속되었습니다");
          } else {
            switchNav("widget");
            openAdminAuthSheet();
            $("adminAuthStatus").style.color = "var(--danger)";
            $("adminAuthStatus").textContent = (res && res.error) || "관리자 인증에 실패했습니다.";
          }
        });
      } else if (isAdminHash) {
        switchNav("widget");
        ReadBibleCloud.verifyAdminToken().then((v) => {
          if (v && v.ok && v.valid) {
            state.isAdmin = true;
            renderWidgetTab();
            applyAdminModeUI();
          } else {
            openAdminAuthSheet();
          }
        });
      }
    }

    window.addEventListener("hashchange", () => handleAdminEntryNow(location.hash));

    try {
      const boot = await backend.init();
      state.env = boot.env;
      state.bibles = boot.bibles || [];
      state.books = boot.books || BibleEngine.DEFAULT_BOOKS_META;
      state.userData = boot.userData;
      if (backend.loadCustomFonts) {
        state.customFonts = await backend.loadCustomFonts();
      }

      applyPrefs();
      reconcileBibleKeys();
      renderVersionControls();
      updateOfflineBadge();
      updateSearchScopeLabels();

      // 2. Check URL hash Magic Sync Link (#sync=...) or deep link (#read/18/23)
      const hash = location.hash || "";
      const magicCfg = (state.env === "pwa" && window.ReadBibleCloud)
        ? ReadBibleCloud.parseMagicLinkHash(hash)
        : null;
      if (magicCfg) {
        ReadBibleCloud.saveConfig(magicCfg);
        history.replaceState(null, "", location.pathname + location.search);
        await syncWithCloud({ cfg: magicCfg, forcePull: true, silent: false });
      } else {
        // Auto-assign isolated personal syncKey for shared users (just like 몇도룩!)
        if (state.env === "pwa" && window.ReadBibleCloud) {
          ReadBibleCloud.ensureAutoConnected();
        }
        const readMatch = hash.match(/^#read\/(\d+)\/(\d+)(?:\/(\d+))?/);
        if (/^#kids\/?$/i.test(hash)) {
          const cur = state.userData.reading.current || { b: 0, c: 1 };
          await loadChapter(cur.b, cur.c);
          switchNav("kids");
        } else if (readMatch) {
          await loadChapter(Number(readMatch[1]), Number(readMatch[2]), readMatch[3] ? Number(readMatch[3]) : null);
        } else {
          const cur = state.userData.reading.current || { b: 0, c: 1 };
          await loadChapter(cur.b, cur.c);
        }
        // Background silent cloud pull if already configured & online
        if (state.env === "pwa" && window.ReadBibleCloud && ReadBibleCloud.loadConfig() && navigator.onLine) {
          syncWithCloud({ silent: true });
        }
      }

      applyAdminModeUI();
      if (state.activeNav === "widget") renderWidgetTab();

      // Background offline pre-cache in PWA mode so zero mobile data is needed later
      if (state.env === "pwa") {
        setTimeout(() => {
          backend.cacheAllOffline().then(() => updateOfflineBadge()).catch(() => {});
        }, 1200);
      }
    } catch (err) {
      console.error(err);
      $("verseList").innerHTML = `<div class="empty">성경 데이터를 불러오지 못했습니다.<br/><small>${esc(err.message)}</small></div>`;
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
