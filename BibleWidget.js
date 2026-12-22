// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-brown; icon-glyph: book-open;
// BibleWidget.js — 완전 오프라인 iOS 홈 화면(Small/Medium/Large) & 잠금화면 성경 위젯
// Parameter 옵션: auto(기본) | dark | light | sepia

const fm = FileManager.iCloud();
const dir = fm.joinPath(fm.documentsDirectory(), "BibleApp");
if (!fm.fileExists(dir)) fm.createDirectory(dir, true);

const dataPath = fm.joinPath(dir, "my_verses.json");
const cloudPath = fm.joinPath(dir, "bible-cloud.json");

function loadCloudConfig() {
  try {
    if (!fm.fileExists(cloudPath)) return null;
    if (!fm.isFileDownloaded(cloudPath)) return null;
    const c = JSON.parse(fm.readString(cloudPath));
    if (c && c.url && c.anonKey && c.syncKey && String(c.syncKey).length >= 8) {
      return { url: String(c.url).replace(/\/+$/, ""), anonKey: String(c.anonKey), syncKey: String(c.syncKey) };
    }
  } catch {}
  return null;
}

async function pullCloudSilent(cfg) {
  if (!cfg) return null;
  try {
    const req = new Request(`${cfg.url}/rest/v1/rpc/get_readbible`);
    req.method = "POST";
    req.timeoutInterval = 3;
    req.headers = {
      apikey: cfg.anonKey,
      Authorization: `Bearer ${cfg.anonKey}`,
      "Content-Type": "application/json"
    };
    req.body = JSON.stringify({ p_sync_key: cfg.syncKey });
    const rows = await req.loadJSON();
    const row = Array.isArray(rows) ? rows[0] : rows;
    if (row && row.data) return { data: row.data, updatedAt: row.updated_at || null };
  } catch {}
  return null;
}

async function pushCloudSilent(cfg, d) {
  if (!cfg) return;
  try {
    const req = new Request(`${cfg.url}/rest/v1/rpc/upsert_readbible`);
    req.method = "POST";
    req.timeoutInterval = 4;
    req.headers = {
      apikey: cfg.anonKey,
      Authorization: `Bearer ${cfg.anonKey}`,
      "Content-Type": "application/json"
    };
    req.body = JSON.stringify({ p_sync_key: cfg.syncKey, p_data: { ...d, updatedAt: new Date().toISOString() } });
    await req.loadString();
  } catch {}
}

// true로 바꾸면 위젯 탭 시 퀵 메뉴 없이 바로 성경 앱(또는 설정된 PWA)이 열립니다.
const TAP_DIRECT_TO_APP = false;
// 단축어로 잠금/홈 화면 위젯을 즉시 갱신하고 싶다면 단축어 이름을 입력
const REFRESH_SHORTCUT_NAME = "";

const TOTAL_CHAPTERS = 1189;
const TOTAL_OT = 929;
const TOTAL_NT = 260;

const BOOK_NAMES = [
  "창세기","출애굽기","레위기","민수기","신명기","여호수아","사사기","룻기","사무엘상","사무엘하",
  "열왕기상","열왕기하","역대상","역대하","에스라","느헤미야","에스더","욥기","시편","잠언",
  "전도서","아가","이사야","예레미야","예레미야애가","에스겔","다니엘","호세아","요엘","아모스",
  "오바댜","요나","미가","나훔","하박국","스바냐","학개","스가랴","말라기",
  "마태복음","마가복음","누가복음","요한복음","사도행전","로마서","고린도전서","고린도후서","갈라디아서","에베소서",
  "빌립보서","골로새서","데살로니가전서","데살로니가후서","디모데전서","디모데후서","디도서","빌레몬서","히브리서","야고보서",
  "베드로전서","베드로후서","요한일서","요한이서","요한삼서","유다서","요한계시록"
];

async function loadData() {
  if (!fm.fileExists(dataPath)) {
    const initial = {
      config: {
        widgetMode: "all",
        activeCategory: "힘들 때",
        refreshMinutes: 30,
        manualOffset: 0,
        widgetShowCompare: true,
        widgetShowProgress: true,
        pwaUrl: "",
        categories: ["힘들 때", "힘낼 때", "슬플 때", "응원", "위로", "평안", "감사"]
      },
      reading: { current: { b: 0, c: 1, v: 1 }, currentSnippet: null, completed: {} },
      verses: []
    };
    fm.writeString(dataPath, JSON.stringify(initial, null, 2));
    return initial;
  }
  if (!fm.isFileDownloaded(dataPath)) {
    await fm.downloadFileFromiCloud(dataPath);
  }
  const d = JSON.parse(fm.readString(dataPath));
  const cloudCfg = loadCloudConfig();
  if (cloudCfg) {
    const remote = await pullCloudSilent(cloudCfg);
    if (remote && remote.data) {
      const rTs = Date.parse(remote.updatedAt || remote.data.updatedAt || 0) || 0;
      const lTs = Date.parse(d.updatedAt || 0) || 0;
      if (rTs >= lTs) {
        Object.assign(d, remote.data, { updatedAt: remote.updatedAt || remote.data.updatedAt });
        fm.writeString(dataPath, JSON.stringify(d, null, 2));
      }
    }
  }
  if (!d.config) d.config = {};
  if (!d.config.widgetMode) d.config.widgetMode = "all";
  if (!d.config.refreshMinutes) d.config.refreshMinutes = 30;
  if (typeof d.config.manualOffset !== "number") d.config.manualOffset = 0;
  if (typeof d.config.widgetShowCompare !== "boolean") d.config.widgetShowCompare = true;
  if (typeof d.config.widgetShowProgress !== "boolean") d.config.widgetShowProgress = true;
  if (!d.reading) d.reading = { current: { b: 0, c: 1, v: 1 }, currentSnippet: null, completed: {} };
  if (!d.reading.completed) d.reading.completed = {};
  if (!Array.isArray(d.verses)) d.verses = [];
  return d;
}

function saveData(d) {
  d.updatedAt = new Date().toISOString();
  fm.writeString(dataPath, JSON.stringify(d, null, 2));
  const cloudCfg = loadCloudConfig();
  if (cloudCfg) pushCloudSilent(cloudCfg, d);
}

function getCurrentTimeSlot() {
  const h = new Date().getHours();
  if (h >= 5 && h < 11) return "morning";
  if (h >= 11 && h < 17) return "afternoon";
  if (h >= 17 && h < 22) return "evening";
  return "night";
}

function getModeLabel(cfg) {
  if (cfg.widgetMode === "reading") return "통독 이어 읽기";
  if (cfg.widgetMode === "favorite") return "★ 즐겨찾기";
  if (cfg.widgetMode === "category") return `#${cfg.activeCategory || "카테고리"}`;
  if (cfg.widgetMode === "timeSlot") {
    const map = { morning: "아침", afternoon: "오후", evening: "저녁", night: "밤" };
    return `시간대(${map[getCurrentTimeSlot()]})`;
  }
  return "전체 순환";
}

function computeProgress(d) {
  const completed = (d.reading && d.reading.completed) || {};
  let ot = 0;
  let nt = 0;
  for (const k of Object.keys(completed)) {
    const b = parseInt(k.split("-")[0], 10);
    if (isNaN(b)) continue;
    if (b < 39) ot++;
    else nt++;
  }
  const total = ot + nt;
  const pct = Math.round((total / TOTAL_CHAPTERS) * 1000) / 10;
  const cur = (d.reading && d.reading.current) || { b: 0, c: 1 };
  const bookName = BOOK_NAMES[cur.b] || "창세기";
  return {
    total,
    ot,
    nt,
    pct,
    otPct: Math.round((ot / TOTAL_OT) * 1000) / 10,
    ntPct: Math.round((nt / TOTAL_NT) * 1000) / 10,
    currentLabel: `${bookName} ${cur.c}장`,
    b: cur.b,
    c: cur.c
  };
}

function pickContent(d) {
  const cfg = d.config;
  const prog = computeProgress(d);

  if (cfg.widgetMode === "reading") {
    const snip = d.reading && d.reading.currentSnippet;
    return {
      verse: snip
        ? {
            ref: snip.ref || prog.currentLabel,
            shortText: snip.text || `${prog.currentLabel}을 이어 읽어보세요.`,
            fullText: snip.text || "",
            compareText: snip.compareText || ""
          }
        : {
            ref: prog.currentLabel,
            shortText: `${prog.currentLabel} 통독을 시작해 보세요.`,
            fullText: "",
            compareText: ""
          },
      poolSize: 1,
      prog
    };
  }

  const verses = d.verses;
  if (!verses.length) return { verse: null, poolSize: 0, prog };

  let pool = verses;
  if (cfg.widgetMode === "favorite") {
    pool = verses.filter((v) => v.favorite);
  } else if (cfg.widgetMode === "category") {
    pool = verses.filter((v) => Array.isArray(v.categories) && v.categories.includes(cfg.activeCategory));
  } else if (cfg.widgetMode === "timeSlot") {
    const slot = getCurrentTimeSlot();
    pool = verses.filter((v) => Array.isArray(v.timeSlots) && v.timeSlots.includes(slot));
  }
  if (!pool.length) pool = verses;

  const interval = cfg.refreshMinutes || 30;
  const slotIndex = Math.floor(Date.now() / (1000 * 60 * interval));
  const offset = Number(cfg.manualOffset || 0);
  const idx = ((slotIndex + offset) % pool.length + pool.length) % pool.length;
  return { verse: pool[idx], poolSize: pool.length, prog };
}

function getPalette() {
  const param = String(args.widgetParameter || "auto").trim().toLowerCase();
  const darkPal = {
    bg1: new Color("#111111"), bg2: new Color("#111111"),
    ink: new Color("#FFFFFF"), sub: new Color("#A3A3A8"),
    muted: new Color("#76767A"), accent: new Color("#FFFFFF"),
    track: new Color("#262628"), bar: new Color("#FFFFFF")
  };
  const lightPal = {
    bg1: new Color("#E5E7EB"), bg2: new Color("#E5E7EB"),
    ink: new Color("#000000"), sub: new Color("#5C5F66"),
    muted: new Color("#8A8D93"), accent: new Color("#232323"),
    track: new Color("#D1D5DB"), bar: new Color("#000000")
  };
  const creamPal = {
    bg1: new Color("#F1EDE4"), bg2: new Color("#F1EDE4"),
    ink: new Color("#141210"), sub: new Color("#615A50"),
    muted: new Color("#8E867A"), accent: new Color("#23201C"),
    track: new Color("#DFD8CA"), bar: new Color("#141210")
  };

  if (param === "dark") return darkPal;
  if (param === "sepia" || param === "cream") return creamPal;
  if (param === "light" || param === "paper") return lightPal;

  const isDark = typeof Device !== "undefined" && typeof Device.isUsingDarkAppearance === "function"
    ? Device.isUsingDarkAppearance()
    : false;
  return isDark ? darkPal : lightPal;
}

function drawSapphireMark(size) {
  const dc = new DrawContext();
  dc.size = new Size(size, size);
  dc.opaque = false;
  dc.respectScreenScale = true;
  const r = Math.max(3, Math.round(size * 0.32));
  const p = new Path();
  p.addRoundedRect(new Rect(0, 0, size, size), r, r);
  dc.addPath(p);
  dc.setFillColor(new Color("#1A2FF7"));
  dc.fillPath();
  // Top highlight band to evoke Sapphire Beam (#00c8fb -> #1a2ff7)
  const pTop = new Path();
  pTop.addRoundedRect(new Rect(0, 0, size, Math.round(size * 0.52)), r, r);
  dc.addPath(pTop);
  dc.setFillColor(new Color("#00C8FB", 0.72));
  dc.fillPath();
  return dc.getImage();
}

function drawProgressBarImage(pct, width, height, trackColor, fillColor) {
  const dc = new DrawContext();
  dc.size = new Size(width, height);
  dc.opaque = false;
  dc.respectScreenScale = true;

  const r = height / 2;
  const bgPath = new Path();
  bgPath.addRoundedRect(new Rect(0, 0, width, height), r, r);
  dc.addPath(bgPath);
  dc.setFillColor(trackColor);
  dc.fillPath();

  const fillW = Math.max(height, Math.round((Math.min(100, Math.max(0, pct)) / 100) * width));
  if (pct > 0) {
    const fgPath = new Path();
    fgPath.addRoundedRect(new Rect(0, 0, fillW, height), r, r);
    dc.addPath(fgPath);
    dc.setFillColor(fillColor);
    dc.fillPath();
  }
  return dc.getImage();
}

function buildAppLaunchUrl(d, prog) {
  if (d.config.pwaUrl && d.config.pwaUrl.startsWith("http")) {
    return `${d.config.pwaUrl.replace(/#.*$/, "")}#read/${prog.b}/${prog.c}`;
  }
  return `scriptable:///run?scriptName=BibleApp&b=${prog.b}&c=${prog.c}`;
}

function buildWidget(d, forcedFamily) {
  const family = forcedFamily || config.widgetFamily || "medium";
  const interval = d.config.refreshMinutes || 30;
  const { verse, prog } = pickContent(d);

  const widget = new ListWidget();
  widget.refreshAfterDate = new Date(Date.now() + 1000 * 60 * interval);
  widget.url = TAP_DIRECT_TO_APP
    ? buildAppLaunchUrl(d, prog)
    : "scriptable:///run?scriptName=BibleWidget";

  // Lock Screen Inline
  if (family === "accessoryInline") {
    const txt = verse ? `${verse.ref} ${verse.shortText}` : `통독 ${prog.pct}% · ${prog.currentLabel}`;
    widget.addText(txt);
    return widget;
  }

  // Lock Screen Rectangular
  if (family === "accessoryRectangular") {
    if (!verse) {
      const t = widget.addText(`통독 ${prog.pct}% · ${prog.currentLabel}`);
      t.font = Font.systemFont(12);
      return widget;
    }
    const header = widget.addText(`${verse.ref}${d.config.widgetShowProgress ? ` · ${prog.pct}%` : ""}`);
    header.font = Font.boldSystemFont(11);
    header.textOpacity = 0.78;
    widget.addSpacer(2);
    const body = widget.addText(verse.shortText);
    body.font = Font.systemFont(12);
    body.lineLimit = 3;
    body.minimumScaleFactor = 0.75;
    return widget;
  }

  // Home Screen Small / Medium / Large
  const pal = getPalette();
  const grad = new LinearGradient();
  grad.locations = [0, 1];
  grad.colors = [pal.bg1, pal.bg2];
  widget.backgroundGradient = grad;
  widget.setPadding(14, 15, 13, 15);

  const isSmall = family === "small";
  const isLarge = family === "large";

  // Top Header Row (DESIGN.md: Sapphire Beam micro-mark + Charcoal Ink ref)
  const topRow = widget.addStack();
  topRow.layoutHorizontally();
  topRow.centerAlignContent();

  const markSize = isSmall ? 11 : 13;
  const markImg = topRow.addImage(drawSapphireMark(markSize));
  markImg.imageSize = new Size(markSize, markSize);
  topRow.addSpacer(6);

  const refEl = topRow.addText(verse ? verse.ref : prog.currentLabel);
  refEl.font = Font.mediumSystemFont(isSmall ? 12 : 13.5);
  refEl.textColor = pal.accent;
  refEl.lineLimit = 1;

  topRow.addSpacer();

  if (!isSmall) {
    const modeEl = topRow.addText(getModeLabel(d.config));
    modeEl.font = Font.mediumSystemFont(10.5);
    modeEl.textColor = pal.muted;
    modeEl.lineLimit = 1;
  }

  widget.addSpacer(isSmall ? 6 : 8);

  // Main Verse Text
  const bodyEl = widget.addText(verse ? verse.shortText : "앱에서 말씀을 추가하거나 통독을 시작해 주세요.");
  bodyEl.font = Font.regularSystemFont(isSmall ? 12.5 : (isLarge ? 15.5 : 14));
  bodyEl.textColor = pal.ink;
  bodyEl.lineLimit = isSmall ? 4 : (isLarge ? 5 : 3);
  bodyEl.minimumScaleFactor = 0.8;

  // Dual-Translation Compare Verse (Medium / Large — pure luminance step, no loud bars)
  const showCompare = !isSmall && d.config.widgetShowCompare && verse && verse.compareText;
  if (showCompare) {
    widget.addSpacer(isLarge ? 10 : 6);
    const cmpTxt = widget.addText(verse.compareText);
    cmpTxt.font = Font.regularSystemFont(isLarge ? 13.5 : 12);
    cmpTxt.textColor = pal.sub;
    cmpTxt.lineLimit = isLarge ? 4 : 2;
    cmpTxt.minimumScaleFactor = 0.8;
  }

  widget.addSpacer();

  // Large Widget Extra Reading Breakdown
  if (isLarge && d.config.widgetShowProgress) {
    const detailRow = widget.addStack();
    detailRow.layoutHorizontally();
    const otTxt = detailRow.addText(`구약 ${prog.ot}/${TOTAL_OT} (${prog.otPct}%)`);
    otTxt.font = Font.mediumSystemFont(11);
    otTxt.textColor = pal.muted;
    detailRow.addSpacer();
    const ntTxt = detailRow.addText(`신약 ${prog.nt}/${TOTAL_NT} (${prog.ntPct}%)`);
    ntTxt.font = Font.mediumSystemFont(11);
    ntTxt.textColor = pal.muted;
    widget.addSpacer(6);
  }

  // Footer: Flat 3px Progress Bar + Continue Reading
  if (d.config.widgetShowProgress) {
    const barImg = drawProgressBarImage(prog.pct, isSmall ? 120 : 280, 3, pal.track, pal.bar);
    const imgEl = widget.addImage(barImg);
    imgEl.imageSize = new Size(isSmall ? 120 : 280, 3);
    widget.addSpacer(6);

    const footRow = widget.addStack();
    footRow.layoutHorizontally();
    footRow.centerAlignContent();

    const pText = footRow.addText(isSmall ? `${prog.pct}% · ${prog.currentLabel}` : `통독 ${prog.total}/${TOTAL_CHAPTERS}장 (${prog.pct}%)`);
    pText.font = Font.semiboldSystemFont(10.5);
    pText.textColor = pal.muted;
    pText.lineLimit = 1;

    if (!isSmall) {
      footRow.addSpacer();
      const nextText = footRow.addText(`${prog.currentLabel} →`);
      nextText.font = Font.semiboldSystemFont(10.5);
      nextText.textColor = pal.accent;
      nextText.lineLimit = 1;
    }
  }

  return widget;
}

async function triggerRefreshOrPreview(d, statusMsg) {
  if (REFRESH_SHORTCUT_NAME) {
    Safari.open("shortcuts://run-shortcut?name=" + encodeURIComponent(REFRESH_SHORTCUT_NAME));
    return;
  }
  const { verse } = pickContent(d);
  const notice = new Alert();
  notice.title = statusMsg;
  notice.message = verse
    ? `${verse.ref}\n${verse.shortText}${verse.compareText ? `\n\n[대조] ${verse.compareText}` : ""}\n\n(위젯은 다음 갱신 시 자동 반영됩니다)`
    : "저장된 말씀이 없습니다.";
  notice.addAction("확인");
  await notice.presentAlert();
}

async function runQuickMenu(d) {
  const { verse, poolSize, prog } = pickContent(d);
  if (TAP_DIRECT_TO_APP) {
    Safari.open(buildAppLaunchUrl(d, prog));
    return;
  }

  const sheet = new Alert();
  sheet.title = verse
    ? `${verse.ref} · ${getModeLabel(d.config)}`
    : `말씀 통독 · ${prog.pct}%`;
  sheet.message = verse
    ? `${verse.fullText || verse.shortText}${verse.compareText ? `\n\n[대조] ${verse.compareText}` : ""}\n\n통독 ${prog.total}/${TOTAL_CHAPTERS}장 (${prog.pct}%) · 이어 읽기: ${prog.currentLabel}`
    : `통독 ${prog.total}/${TOTAL_CHAPTERS}장 (${prog.pct}%) · ${prog.currentLabel}`;

  const actions = [];
  actions.push({ id: "open_scriptable", label: `📖 성경 통독 앱 열기 (${prog.currentLabel})` });
  if (d.config.pwaUrl && d.config.pwaUrl.startsWith("http")) {
    actions.push({ id: "open_pwa", label: "🌐 PWA 성경 웹앱 열기" });
  }
  actions.push({ id: "next", label: "⏭ 다음 구절로 넘기기" });
  actions.push({ id: "mode_reading", label: "📚 통독 이어 읽기 모드" });
  actions.push({ id: "toggle_compare", label: `🔀 위젯 대조 표시: ${d.config.widgetShowCompare ? "ON → OFF" : "OFF → ON"}` });
  actions.push({ id: "mode_cat", label: "🏷 카테고리 바로 전환..." });
  actions.push({ id: "mode_fav", label: "★ 즐겨찾기만 보기" });
  actions.push({ id: "mode_time", label: "⏰ 시간대별 모드" });
  actions.push({ id: "mode_all", label: "🔄 전체 순환 모드" });
  actions.push({ id: "preview_medium", label: "👁 홈 화면 위젯(Medium) 미리보기" });

  for (const a of actions) sheet.addAction(a.label);
  sheet.addCancelAction("닫기");

  const choice = await sheet.presentSheet();
  if (choice < 0) return;
  const picked = actions[choice].id;

  if (picked === "open_scriptable") {
    Safari.open(`scriptable:///run?scriptName=BibleApp&b=${prog.b}&c=${prog.c}`);
  } else if (picked === "open_pwa") {
    Safari.open(buildAppLaunchUrl(d, prog));
  } else if (picked === "next") {
    d.config.manualOffset = (d.config.manualOffset || 0) + 1;
    saveData(d);
    await triggerRefreshOrPreview(d, "다음 구절로 변경됨");
  } else if (picked === "mode_reading") {
    d.config.widgetMode = "reading";
    saveData(d);
    await triggerRefreshOrPreview(d, "통독 이어 읽기 모드로 전환됨");
  } else if (picked === "toggle_compare") {
    d.config.widgetShowCompare = !d.config.widgetShowCompare;
    saveData(d);
    await triggerRefreshOrPreview(d, `위젯 두 역본 표시 ${d.config.widgetShowCompare ? "ON" : "OFF"}`);
  } else if (picked === "mode_cat") {
    const catSet = new Set(Array.isArray(d.config.categories) ? d.config.categories : []);
    for (const v of d.verses) {
      if (Array.isArray(v.categories)) v.categories.forEach((c) => catSet.add(c));
    }
    const cats = Array.from(catSet);
    const catSheet = new Alert();
    catSheet.title = "위젯에 띄울 카테고리 선택";
    for (const c of cats) {
      const cnt = d.verses.filter((v) => Array.isArray(v.categories) && v.categories.includes(c)).length;
      const mark = (d.config.widgetMode === "category" && d.config.activeCategory === c) ? "✓ " : "";
      catSheet.addAction(`${mark}${c} (${cnt}구절)`);
    }
    catSheet.addCancelAction("취소");
    const cIdx = await catSheet.presentSheet();
    if (cIdx >= 0) {
      d.config.widgetMode = "category";
      d.config.activeCategory = cats[cIdx];
      d.config.manualOffset = 0;
      saveData(d);
      await triggerRefreshOrPreview(d, `[${cats[cIdx]}] 모드로 전환됨`);
    }
  } else if (picked === "mode_fav") {
    d.config.widgetMode = "favorite";
    d.config.manualOffset = 0;
    saveData(d);
    await triggerRefreshOrPreview(d, "★ 즐겨찾기 모드로 전환됨");
  } else if (picked === "mode_time") {
    d.config.widgetMode = "timeSlot";
    d.config.manualOffset = 0;
    saveData(d);
    await triggerRefreshOrPreview(d, "시간대별 모드로 전환됨");
  } else if (picked === "mode_all") {
    d.config.widgetMode = "all";
    d.config.manualOffset = 0;
    saveData(d);
    await triggerRefreshOrPreview(d, "전체 순환 모드로 전환됨");
  } else if (picked === "preview_medium") {
    await buildWidget(d, "medium").presentMedium();
  }
}

const data = await loadData();
if (config.runsInWidget) {
  Script.setWidget(buildWidget(data));
} else {
  await runQuickMenu(data);
}
Script.complete();
