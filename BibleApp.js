// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-brown; icon-glyph: book-open;
// BibleApp.js — 완전 오프라인 두 역본 성경 통독 & 위젯 연동 앱

const fm = FileManager.iCloud();
const dir = fm.joinPath(fm.documentsDirectory(), "BibleApp");
const biblesDir = fm.joinPath(dir, "bibles");
if (!fm.fileExists(dir)) fm.createDirectory(dir, true);
if (!fm.fileExists(biblesDir)) fm.createDirectory(biblesDir, true);

const rootBiblePath = fm.joinPath(dir, "bible.json");
const myPath = fm.joinPath(dir, "my_verses.json");
const cloudPath = fm.joinPath(dir, "bible-cloud.json");
const uiPath = fm.joinPath(dir, "ui.html");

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
    req.headers = { apikey: cfg.anonKey, Authorization: `Bearer ${cfg.anonKey}`, "Content-Type": "application/json" };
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
    req.headers = { apikey: cfg.anonKey, Authorization: `Bearer ${cfg.anonKey}`, "Content-Type": "application/json" };
    req.body = JSON.stringify({ p_sync_key: cfg.syncKey, p_data: { ...d, updatedAt: new Date().toISOString() } });
    await req.loadString();
  } catch {}
}

const DEFAULT_CATEGORIES = ["힘들 때", "힘낼 때", "슬플 때", "응원", "위로", "평안", "감사"];

const STD_BOOKS = [
  ["창세기","창","Genesis","Gen",50], ["출애굽기","출","Exodus","Exod","Ex",40], ["레위기","레","Leviticus","Lev",27],
  ["민수기","민","Numbers","Num",36], ["신명기","신","Deuteronomy","Deut",34], ["여호수아","수","Joshua","Josh",24],
  ["사사기","삿","Judges","Judg",21], ["룻기","룻","Ruth",4], ["사무엘상","삼상","1 Samuel","1Sam",31],
  ["사무엘하","삼하","2 Samuel","2Sam",24], ["열왕기상","왕상","1 Kings","1Kgs",22], ["열왕기하","왕하","2 Kings","2Kgs",25],
  ["역대상","대상","1 Chronicles","1Chr",29], ["역대하","대하","2 Chronicles","2Chr",36], ["에스라","스","Ezra",10],
  ["느헤미야","느","Nehemiah","Neh",13], ["에스더","에","Esther","Esth",10], ["욥기","욥","Job",42],
  ["시편","시","Psalms","Psalm","Ps",150], ["잠언","잠","Proverbs","Prov",31], ["전도서","전","Ecclesiastes","Eccl",12],
  ["아가","아","Song of Solomon","Song",8], ["이사야","사","Isaiah","Isa",66], ["예레미야","렘","Jeremiah","Jer",52],
  ["예레미야애가","애","애가","렘애","Lamentations","Lam",5], ["에스겔","겔","Ezekiel","Ezek",48], ["다니엘","단","Daniel","Dan",12],
  ["호세아","호","Hosea","Hos",14], ["요엘","욜","Joel",3], ["아모스","암","Amos",9],
  ["오바댜","옵","Obadiah","Obad",1], ["요나","욘","Jonah",4], ["미가","미","Micah","Mic",7],
  ["나훔","나","Nahum","Nah",3], ["하박국","합","Habakkuk","Hab",3], ["스바냐","습","Zephaniah","Zeph",3],
  ["학개","학","Haggai","Hag",2], ["스가랴","슥","Zechariah","Zech",14], ["말라기","말","Malachi","Mal",4],
  ["마태복음","마","Matthew","Matt","Mt",28], ["마가복음","막","Mark","Mk",16], ["누가복음","눅","Luke","Lk",24],
  ["요한복음","요","John","Jn",21], ["사도행전","행","Acts",28], ["로마서","롬","Romans","Rom",16],
  ["고린도전서","고전","1 Corinthians","1Cor",16], ["고린도후서","고후","2 Corinthians","2Cor",13],
  ["갈라디아서","갈","Galatians","Gal",6], ["에베소서","엡","Ephesians","Eph",6], ["빌립보서","빌","Philippians","Phil",4],
  ["골로새서","골","Colossians","Col",4], ["데살로니가전서","살전","1 Thessalonians","1Thess",5],
  ["데살로니가후서","살후","2 Thessalonians","2Thess",3], ["디모데전서","딤전","1 Timothy","1Tim",6],
  ["디모데후서","딤후","2 Timothy","2Tim",4], ["디도서","딛","Titus",3], ["빌레몬서","몬","Philemon","Phlm",1],
  ["히브리서","히","Hebrews","Heb",13], ["야고보서","약","James","Jas",5], ["베드로전서","벧전","1 Peter","1Pet",5],
  ["베드로후서","벧후","2 Peter","2Pet",3], ["요한일서","요일","요한1서","요1","1 John","1Jn",5],
  ["요한이서","요이","요한2서","요2","2 John","2Jn",1], ["요한삼서","요삼","요한3서","요3","3 John","3Jn",1],
  ["유다서","유","Jude",1], ["요한계시록","계","계시록","Revelation","Rev",22]
];

const DEFAULT_BOOKS_META = STD_BOOKS.map((e, i) => ({
  i, n: e[0], a: e[1], c: e[e.length - 1], t: i < 39 ? "OT" : "NT"
}));

function normKey(s) {
  return String(s || "").normalize("NFC");
}

function shortVersionLabel(label) {
  const s = String(label || "").trim();
  if (s.includes("킹제임스") || s.includes("흠정")) return "흠정역";
  if (s.includes("개역개정")) return "개역개정";
  if (s.includes("개역한글")) return "개역한글";
  if (s.includes("새번역")) return "새번역";
  return s.length > 6 ? s.slice(0, 6) : s;
}

function parseVerseRange(vs) {
  const str = String(vs).trim();
  if (str.includes("-")) {
    const p = str.split("-").map((x) => parseInt(x, 10));
    return { start: p[0] || 0, end: p[1] || p[0] || 0, label: str };
  }
  const n = parseInt(str, 10) || 0;
  return { start: n, end: n, label: str };
}

function cleanText(raw) {
  const s = String(raw || "").trim();
  return s.startsWith("¶")
    ? { hasPara: true, text: s.replace(/^¶\s*/, "") }
    : { hasPara: false, text: s };
}

async function ensureDownloaded(path) {
  if (!fm.fileExists(path)) return false;
  if (!fm.isFileDownloaded(path)) await fm.downloadFileFromiCloud(path);
  return true;
}

if (!(await ensureDownloaded(uiPath))) {
  const alert = new Alert();
  alert.title = "ui.html 없음";
  alert.message = "iCloud Drive → Scriptable → BibleApp 폴더에 ui.html 파일을 넣어 주세요.";
  await alert.present();
  Script.complete();
  return;
}

// 1. Load & normalize userData (my_verses.json)
let userData = {};
if (await ensureDownloaded(myPath)) {
  try {
    userData = JSON.parse(fm.readString(myPath));
  } catch {
    userData = {};
  }
}

function ensureUserDataShape(raw) {
  const d = raw && typeof raw === "object" ? raw : {};
  const cfg = Object.assign({
    widgetMode: "all",
    activeCategory: "힘들 때",
    refreshMinutes: 15,
    manualOffset: 0,
    categories: DEFAULT_CATEGORIES.slice(),
    activeBibleKey: "",
    compareBibleKey: "",
    compareEnabled: true,
    compareLayout: "stacked",
    widgetShowCompare: true,
    widgetShowProgress: true,
    pwaUrl: "",
    versionNames: {}
  }, d.config || {});
  cfg.activeBibleKey = normKey(cfg.activeBibleKey);
  cfg.compareBibleKey = normKey(cfg.compareBibleKey);
  const normNames = {};
  for (const k of Object.keys(cfg.versionNames || {})) {
    normNames[normKey(k)] = cfg.versionNames[k];
  }
  cfg.versionNames = normNames;

  return {
    config: cfg,
    prefs: Object.assign({ theme: "paper", fontFamily: "sans", fontSize: 16, lineHeight: 1.8, scrollMotion: true, focusSpeed: 5, focusContrast: 6, focusIntensity: 5 }, d.prefs || {}),
    reading: Object.assign({ current: { b: 0, c: 1, v: 1 }, currentSnippet: null, completed: {}, dailyLog: {} }, d.reading || {}),
    highlights: d.highlights && typeof d.highlights === "object" ? d.highlights : {},
    notes: d.notes && typeof d.notes === "object" ? d.notes : {},
    verses: Array.isArray(d.verses) ? d.verses : []
  };
}

userData = ensureUserDataShape(userData);

const cloudCfg = loadCloudConfig();
if (cloudCfg) {
  const remote = await pullCloudSilent(cloudCfg);
  if (remote && remote.data) {
    const rTs = Date.parse(remote.updatedAt || remote.data.updatedAt || 0) || 0;
    const lTs = Date.parse(userData.updatedAt || 0) || 0;
    if (rTs >= lTs) {
      userData = ensureUserDataShape(remote.data);
      userData.updatedAt = remote.updatedAt || remote.data.updatedAt;
      fm.writeString(myPath, JSON.stringify(userData, null, 2));
    }
  }
}

// Handle deep-link parameters from widget (e.g. ?b=18&c=23)
if (args && args.queryParameters) {
  const qb = parseInt(args.queryParameters.b, 10);
  const qc = parseInt(args.queryParameters.c, 10);
  if (!isNaN(qb) && !isNaN(qc)) {
    userData.reading.current = { b: qb, c: qc, v: 1 };
  }
}

function saveUserData() {
  userData.updatedAt = new Date().toISOString();
  fm.writeString(myPath, JSON.stringify(userData, null, 2));
  if (cloudCfg) pushCloudSilent(cloudCfg, userData);
}

// 2. Discover local Bible JSONs
function discoverBibles() {
  const list = [];
  if (fm.fileExists(rootBiblePath)) {
    const key = normKey("root:bible.json");
    list.push({ key, path: rootBiblePath, label: userData.config.versionNames[key] || "개역개정" });
  }
  if (fm.fileExists(biblesDir)) {
    const files = fm.listContents(biblesDir)
      .filter((name) => name.toLowerCase().endsWith(".json"))
      .sort((a, b) => a.localeCompare(b, "ko"));
    for (const name of files) {
      const key = normKey(`bibles:${name}`);
      const baseName = name.normalize("NFC").replace(/\.json$/i, "");
      list.push({
        key,
        path: fm.joinPath(biblesDir, name),
        label: userData.config.versionNames[key] || baseName
      });
    }
  }
  return list;
}

const availableBibles = discoverBibles();
if (availableBibles.length === 0) {
  const alert = new Alert();
  alert.title = "성경 파일 없음";
  alert.message = "BibleApp/bible.json 또는 BibleApp/bibles/ 폴더에 역본 JSON 파일을 넣어 주세요.";
  await alert.present();
  Script.complete();
  return;
}

if (!availableBibles.some((b) => b.key === userData.config.activeBibleKey)) {
  userData.config.activeBibleKey = availableBibles[0].key;
}
if (availableBibles.length > 1 && (!availableBibles.some((b) => b.key === userData.config.compareBibleKey) || userData.config.compareBibleKey === userData.config.activeBibleKey)) {
  const alt = availableBibles.find((b) => b.key !== userData.config.activeBibleKey);
  userData.config.compareBibleKey = alt ? alt.key : "";
}

// 3. Lazy-load & index Bibles in memory
const bibleCache = {};

function buildBookLookup(books) {
  const map = {};
  for (let idx = 0; idx < STD_BOOKS.length; idx++) {
    const e = STD_BOOKS[idx];
    for (let k = 0; k < e.length - 1; k++) {
      const a = String(e[k]).toLowerCase();
      map[a] = idx;
      map[a.replace(/\s+/g, "")] = idx;
    }
  }
  for (const b of books || []) {
    if (b.n) {
      map[b.n.toLowerCase()] = b.i;
      map[b.n.replace(/\s+/g, "").toLowerCase()] = b.i;
    }
    if (b.a) map[b.a.toLowerCase()] = b.i;
  }
  return map;
}

async function loadBible(key) {
  const nk = normKey(key);
  const entry = availableBibles.find((b) => b.key === nk) || availableBibles[0];
  if (bibleCache[entry.key]) return bibleCache[entry.key];

  await ensureDownloaded(entry.path);
  const parsed = JSON.parse(fm.readString(entry.path));
  const label = parsed.version || entry.label;
  entry.label = label;
  if (userData.config.versionNames[entry.key] !== label) {
    userData.config.versionNames[entry.key] = label;
    saveUserData();
  }

  const chapterMap = new Map();
  const v = parsed.v || [];
  for (let i = 0; i < v.length; i++) {
    const row = v[i];
    const ck = `${row[0]}-${row[1]}`;
    let arr = chapterMap.get(ck);
    if (!arr) {
      arr = [];
      chapterMap.set(ck, arr);
    }
    arr.push(row);
  }

  const books = (Array.isArray(parsed.books) && parsed.books.length === 66)
    ? parsed.books.map((b, idx) => ({ i: b.i ?? idx, n: b.n, a: b.a, c: b.c, t: idx < 39 ? "OT" : "NT" }))
    : DEFAULT_BOOKS_META;

  const loaded = {
    key: entry.key,
    label,
    shortLabel: shortVersionLabel(label),
    books,
    v,
    chapterMap,
    bookLookup: buildBookLookup(books)
  };
  bibleCache[entry.key] = loaded;
  return loaded;
}

function getVerseTextForRange(bibleObj, b, c, vStart, vEnd) {
  if (!bibleObj) return "";
  const rows = bibleObj.chapterMap.get(`${b}-${c}`) || [];
  const matched = [];
  for (const r of rows) {
    const range = parseVerseRange(r[2]);
    if (range.end >= vStart && range.start <= vEnd) {
      matched.push({ label: range.label, text: cleanText(r[3]).text });
    }
  }
  if (!matched.length) return "";
  if (matched.length === 1) return matched[0].text;
  return matched.map((m) => `[${m.label}] ${m.text}`).join(" ");
}

function alignChapter(primary, compare, b, c) {
  const pRows = (primary.chapterMap.get(`${b}-${c}`) || []).map((r) => {
    const range = parseVerseRange(r[2]);
    const cl = cleanText(r[3]);
    return { ...range, text: cl.text, hasPara: cl.hasPara };
  });

  if (!compare) {
    return pRows.map((p) => ({
      b, c, v: p.label, vStart: p.start, vEnd: p.end,
      verseKey: `${b}-${c}-${p.label}`,
      primaryText: p.text, primaryPara: p.hasPara,
      compareText: null, comparePara: false
    }));
  }

  const sRows = (compare.chapterMap.get(`${b}-${c}`) || []).map((r) => {
    const range = parseVerseRange(r[2]);
    const cl = cleanText(r[3]);
    return { ...range, text: cl.text, hasPara: cl.hasPara, used: false };
  });

  const aligned = [];
  for (const p of pRows) {
    const matches = [];
    for (const s of sRows) {
      if (s.end >= p.start && s.start <= p.end) {
        s.used = true;
        matches.push(s);
      }
    }
    let compareText = "(해당 절 없음)";
    let comparePara = false;
    if (matches.length === 1) {
      compareText = matches[0].text;
      comparePara = matches[0].hasPara;
    } else if (matches.length > 1) {
      comparePara = matches[0].hasPara;
      compareText = matches.map((m) => `(${m.label}) ${m.text}`).join(" ");
    }
    aligned.push({
      b, c, v: p.label, vStart: p.start, vEnd: p.end,
      verseKey: `${b}-${c}-${p.label}`,
      primaryText: p.text, primaryPara: p.hasPara,
      compareText, comparePara
    });
  }

  for (const s of sRows) {
    if (!s.used) {
      aligned.push({
        b, c, v: s.label, vStart: s.start, vEnd: s.end,
        verseKey: `${b}-${c}-${s.label}`,
        primaryText: "(해당 절 없음)", primaryPara: false,
        compareText: s.text, comparePara: s.hasPara
      });
    }
  }
  aligned.sort((a, bRow) => a.vStart - bRow.vStart || a.vEnd - bRow.vEnd);
  return aligned;
}

function searchBibles(rawQuery, primary, compare, scope) {
  const q = (rawQuery || "").trim();
  if (!q) return { mode: "empty", info: "", items: [], keywords: [] };
  const targetScope = (scope === "compare" && compare) ? "compare" : (scope === "both" && compare ? "both" : "primary");
  const active = targetScope === "compare" ? compare : primary;
  const secondary = targetScope === "compare" ? primary : compare;

  const norm = q.replace(/(\d+)\s*장\s*(\d+)\s*절?/g, "$1:$2").replace(/(\d+)\s*장/g, "$1").replace(/\s+/g, " ").trim();

  function makeItem(bObj, oObj, row) {
    const [bIdx, ch, vs, rawText] = row;
    const book = bObj.books[bIdx];
    const range = parseVerseRange(vs);
    return {
      id: `${bObj.key}:${bIdx}-${ch}-${vs}`,
      b: bIdx, c: ch, v: String(vs),
      verseKey: `${bIdx}-${ch}-${vs}`,
      ref: `${book.n} ${ch}:${vs}`,
      text: cleanText(rawText).text,
      version: bObj.label,
      shortVersion: bObj.shortLabel,
      compareText: oObj ? getVerseTextForRange(oObj, bIdx, ch, range.start, range.end) : null,
      compareVersion: oObj ? oObj.label : null,
      compareShortVersion: oObj ? oObj.shortLabel : null
    };
  }

  const refMatch = norm.match(/^([가-힣a-zA-Z0-9\s]+?)\s*(\d+)(?:(?::|\s+)(\d+)(?:\s*[-~]\s*(\d+))?)?$/);
  if (refMatch) {
    const rawBook = refMatch[1].trim().toLowerCase();
    const bIdx = active.bookLookup[rawBook] ?? active.bookLookup[rawBook.replace(/\s+/g, "")];
    if (bIdx !== undefined) {
      const ch = parseInt(refMatch[2], 10);
      const vStart = refMatch[3] ? parseInt(refMatch[3], 10) : null;
      const vEnd = refMatch[4] ? parseInt(refMatch[4], 10) : vStart;
      const rows = active.chapterMap.get(`${bIdx}-${ch}`) || [];
      const hits = [];
      for (const row of rows) {
        if (vStart !== null) {
          const range = parseVerseRange(row[2]);
          if (range.end < vStart || range.start > vEnd) continue;
        }
        hits.push(makeItem(active, secondary, row));
      }
      const bName = active.books[bIdx].n;
      const label = vStart === null
        ? `[${active.label}] ${bName} ${ch}장 전체 (${hits.length}절)`
        : `[${active.label}] ${bName} ${ch}:${vEnd !== vStart ? `${vStart}-${vEnd}` : vStart}`;
      return { mode: "ref", info: label, items: hits, keywords: [] };
    }
  }

  const singleIdx = active.bookLookup[norm.toLowerCase()] ?? active.bookLookup[norm.replace(/\s+/g, "").toLowerCase()];
  if (singleIdx !== undefined) {
    const rows = active.chapterMap.get(`${singleIdx}-1`) || [];
    const b = active.books[singleIdx];
    return { mode: "ref", info: `[${active.label}] ${b.n} 1장 (총 ${b.c}장)`, items: rows.map((r) => makeItem(active, secondary, r)), keywords: [] };
  }

  const tokens = norm.split(" ").filter(Boolean);
  let scopeBook = null;
  let keywords = tokens;
  if (tokens.length >= 2) {
    const firstIdx = active.bookLookup[tokens[0].toLowerCase()];
    if (firstIdx !== undefined) {
      scopeBook = firstIdx;
      keywords = tokens.slice(1);
    }
  }
  const kwLower = keywords.map((k) => k.toLowerCase());
  const MAX_RESULTS = 100;
  const hits = [];
  const seen = new Set();
  let total = 0;

  function scan(bObj, oObj) {
    for (const row of bObj.v) {
      if (scopeBook !== null && row[0] !== scopeBook) continue;
      const tl = row[3].toLowerCase();
      let ok = true;
      for (const kw of kwLower) {
        if (!tl.includes(kw)) { ok = false; break; }
      }
      if (ok) {
        const dk = `${row[0]}-${row[1]}-${row[2]}`;
        if (targetScope === "both" && seen.has(dk)) continue;
        seen.add(dk);
        total++;
        if (hits.length < MAX_RESULTS) hits.push(makeItem(bObj, oObj, row));
      }
    }
  }

  if (targetScope === "both" && compare) {
    scan(primary, compare);
    scan(compare, primary);
  } else {
    scan(active, secondary);
  }

  const scopeLabel = scopeBook !== null ? `${active.books[scopeBook].n} · ` : "";
  const verTag = targetScope === "both" ? `${primary.shortLabel}+${compare.shortLabel}` : active.label;
  return {
    mode: "keyword",
    info: total > MAX_RESULTS
      ? `[${verTag}] ${scopeLabel}"${keywords.join(" ")}" ${total.toLocaleString()}건 중 상위 ${MAX_RESULTS}건`
      : `[${verTag}] ${scopeLabel}"${keywords.join(" ")}" 검색 결과 ${total.toLocaleString()}건`,
    items: hits,
    keywords
  };
}

// 4. WebView Bridge
const wv = new WebView();

async function reply(reqId, data, error) {
  const payload = error ? { reqId, error } : { reqId, data };
  const b64 = Data.fromString(JSON.stringify(payload)).toBase64String();
  await wv.evaluateJavaScript(`window.__onNative("${b64}"); void 0;`);
}

async function handleAction(reqId, action, payload) {
  try {
    if (action === "init") {
      const primary = await loadBible(userData.config.activeBibleKey);
      const compare = (userData.config.compareEnabled && userData.config.compareBibleKey)
        ? await loadBible(userData.config.compareBibleKey)
        : null;
      await reply(reqId, {
        bibles: availableBibles.map((b) => ({ key: b.key, label: b.label })),
        primaryLabel: primary.label,
        compareLabel: compare ? compare.label : "",
        books: primary.books,
        userData
      });
    } else if (action === "getChapter") {
      const primary = await loadBible(payload.activeBibleKey || userData.config.activeBibleKey);
      const compare = (payload.compareEnabled && payload.compareBibleKey)
        ? await loadBible(payload.compareBibleKey)
        : null;
      const verses = alignChapter(primary, compare, payload.b, payload.c);
      await reply(reqId, {
        b: payload.b,
        c: payload.c,
        book: primary.books[payload.b],
        primaryLabel: primary.label,
        primaryShort: primary.shortLabel,
        compareLabel: compare ? compare.label : "",
        compareShort: compare ? compare.shortLabel : "",
        verses
      });
    } else if (action === "getVerseAcrossBibles") {
      const targetKeys = Array.isArray(payload.keys) && payload.keys.length
        ? payload.keys
        : availableBibles.map((x) => x.key);
      const out = [];
      for (const k of targetKeys) {
        try {
          const bObj = await loadBible(k);
          const text = getVerseTextForRange(bObj, payload.b, payload.c, payload.vStart, payload.vEnd);
          out.push({ key: bObj.key, label: bObj.label, shortLabel: bObj.shortLabel, text: text || "", missing: !text });
        } catch {}
      }
      await reply(reqId, out);
    } else if (action === "search") {
      const primary = await loadBible(payload.activeBibleKey || userData.config.activeBibleKey);
      const compare = payload.compareBibleKey ? await loadBible(payload.compareBibleKey) : null;
      const res = searchBibles(payload.query, primary, compare, payload.scope);
      await reply(reqId, res);
    } else if (action === "saveUserData") {
      userData = ensureUserDataShape(payload.userData);
      saveUserData();
      await reply(reqId, { ok: true });
    }
  } catch (err) {
    await reply(reqId, null, String(err.message || err));
  }
}

let draining = false;
async function drainQueue() {
  if (draining) return;
  draining = true;
  try {
    while (true) {
      const raw = await wv.evaluateJavaScript("window.__popQueue()");
      if (!raw) break;
      const items = JSON.parse(raw);
      if (!items || !items.length) break;
      for (const item of items) {
        await handleAction(item.reqId, item.action, item.payload);
      }
    }
  } catch (err) {
    console.error(err);
  } finally {
    draining = false;
  }
}

wv.shouldAllowRequest = (req) => {
  if (req.url && req.url.startsWith("bibleapp://")) {
    drainQueue();
    return false;
  }
  return true;
};

const html = fm.readString(uiPath);
await wv.loadHTML(html, `file://${dir}/`);
await wv.present(true);
Script.complete();
