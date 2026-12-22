/* ============================================================================
 * ReadBible — Bible Data Engine (Chapter Indexing, Dual Alignment, Search, Parser)
 * Shared by PWA and Scriptable UI
 * ============================================================================ */

(function (global) {
  "use strict";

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
    ["갈라디아서","갈","Galatians","Gal",6], ["에베소서","엡","Eph","Ephesians",6], ["빌립보서","빌","Philippians","Phil",4],
    ["골로새서","골","Colossians","Col",4], ["데살로니가전서","살전","1 Thessalonians","1Thess",5],
    ["데살로니가후서","살후","2 Thessalonians","2Thess",3], ["디모데전서","딤전","1 Timothy","1Tim",6],
    ["디모데후서","딤후","2 Timothy","2Tim",4], ["디도서","딛","Titus",3], ["빌레몬서","몬","Philemon","Phlm",1],
    ["히브리서","히","Hebrews","Heb",13], ["야고보서","약","James","Jas",5], ["베드로전서","벧전","1 Peter","1Pet",5],
    ["베드로후서","벧후","2 Peter","2Pet",3], ["요한일서","요일","요한1서","요1","1 John","1Jn",5],
    ["요한이서","요이","요한2서","요2","2 John","2Jn",1], ["요한삼서","요삼","요한3서","요3","3 John","3Jn",1],
    ["유다서","유","Jude",1], ["요한계시록","계","계시록","Revelation","Rev",22]
  ];

  const DEFAULT_BOOKS_META = STD_BOOKS.map((entry, i) => ({
    i,
    n: entry[0],
    a: entry[1],
    c: entry[entry.length - 1],
    t: i < 39 ? "OT" : "NT"
  }));

  const TOTAL_OT_CHAPTERS = DEFAULT_BOOKS_META.slice(0, 39).reduce((s, b) => s + b.c, 0); // 929
  const TOTAL_NT_CHAPTERS = DEFAULT_BOOKS_META.slice(39).reduce((s, b) => s + b.c, 0);    // 260
  const TOTAL_CHAPTERS = TOTAL_OT_CHAPTERS + TOTAL_NT_CHAPTERS;                           // 1189

  function normalizeKey(str) {
    return String(str || "").normalize("NFC");
  }

  function shortVersionLabel(label) {
    const s = String(label || "").trim();
    if (!s) return "역본";
    if (s.includes("킹제임스") || s.includes("흠정")) return "흠정역";
    if (s.includes("개역개정")) return "개역개정";
    if (s.includes("개역한글")) return "개역한글";
    if (s.includes("새번역")) return "새번역";
    if (s.includes("쉬운성경")) return "쉬운성경";
    if (s.includes("우리말")) return "우리말";
    if (s.includes("히브리") || s.toLowerCase().includes("hebrew")) return "히브리어";
    if (s.includes("분해") || s.toLowerCase().includes("trparsed")) return "TR분해";
    if (s.includes("헬라어") || s.toUpperCase() === "TR") return "헬라어TR";
    return s.length > 6 ? s.slice(0, 6) : s;
  }

  function parseVerseRange(vs) {
    const str = String(vs).trim();
    if (str.includes("-")) {
      const parts = str.split("-").map((x) => parseInt(x, 10));
      const start = isNaN(parts[0]) ? 0 : parts[0];
      const end = isNaN(parts[1]) ? start : parts[1];
      return { start, end, label: str };
    }
    const n = parseInt(str, 10);
    return { start: isNaN(n) ? 0 : n, end: isNaN(n) ? 0 : n, label: str };
  }

  function cleanVerseText(raw) {
    const s = String(raw || "").trim();
    if (s.startsWith("¶")) {
      return { hasPara: true, text: s.replace(/^¶\s*/, "") };
    }
    return { hasPara: false, text: s };
  }

  function buildBookLookup(books) {
    const map = Object.create(null);
    for (let idx = 0; idx < STD_BOOKS.length; idx++) {
      const entry = STD_BOOKS[idx];
      for (let k = 0; k < entry.length - 1; k++) {
        const alias = String(entry[k]);
        map[alias.toLowerCase()] = idx;
        map[alias.replace(/\s+/g, "").toLowerCase()] = idx;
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

  function indexBible(key, label, rawData) {
    const chapterMap = new Map();
    const verses = Array.isArray(rawData.v) ? rawData.v : [];
    for (let i = 0; i < verses.length; i++) {
      const row = verses[i];
      const chKey = `${row[0]}-${row[1]}`;
      let list = chapterMap.get(chKey);
      if (!list) {
        list = [];
        chapterMap.set(chKey, list);
      }
      list.push(row);
    }

    const books = (Array.isArray(rawData.books) && rawData.books.length === 66)
      ? rawData.books.map((b, idx) => ({
          i: b.i ?? idx,
          n: b.n || DEFAULT_BOOKS_META[idx].n,
          a: b.a || DEFAULT_BOOKS_META[idx].a,
          c: b.c || DEFAULT_BOOKS_META[idx].c,
          t: idx < 39 ? "OT" : "NT"
        }))
      : DEFAULT_BOOKS_META.slice();

    const resolvedLabel = rawData.version || label || "성경";
    return {
      key: normalizeKey(key),
      label: resolvedLabel,
      shortLabel: shortVersionLabel(resolvedLabel),
      books,
      v: verses,
      totalVerses: verses.length,
      chapterMap,
      bookLookup: buildBookLookup(books)
    };
  }

  function getChapterRows(bible, bookIdx, chapter) {
    if (!bible) return [];
    return bible.chapterMap.get(`${bookIdx}-${chapter}`) || [];
  }

  function getVerseTextForRange(bible, bookIdx, chapter, vStart, vEnd) {
    const rows = getChapterRows(bible, bookIdx, chapter);
    if (!rows.length) return "";
    const matched = [];
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const range = parseVerseRange(r[2]);
      if (range.end >= vStart && range.start <= vEnd) {
        matched.push({ range, text: cleanVerseText(r[3]).text });
      }
    }
    if (matched.length === 0) return "";
    if (matched.length === 1) return matched[0].text;
    return matched.map((m) => `[${m.range.label}] ${m.text}`).join(" ");
  }

  /**
   * Aligns chapters from primaryBible and optional compareBible,
   * accurately handling merged verse ranges (e.g. "18-19") and omitted/extra verses.
   */
  function alignChapterVerses(primaryBible, compareBible, bookIdx, chapter) {
    const pRows = getChapterRows(primaryBible, bookIdx, chapter).map((r) => {
      const range = parseVerseRange(r[2]);
      const cleaned = cleanVerseText(r[3]);
      return { ...range, text: cleaned.text, hasPara: cleaned.hasPara, raw: r[3] };
    });

    if (!compareBible) {
      return pRows.map((p) => ({
        b: bookIdx,
        c: chapter,
        v: p.label,
        vStart: p.start,
        vEnd: p.end,
        verseKey: `${bookIdx}-${chapter}-${p.label}`,
        primaryText: p.text,
        primaryPara: p.hasPara,
        compareText: null,
        comparePara: false
      }));
    }

    const sRows = getChapterRows(compareBible, bookIdx, chapter).map((r) => {
      const range = parseVerseRange(r[2]);
      const cleaned = cleanVerseText(r[3]);
      return { ...range, text: cleaned.text, hasPara: cleaned.hasPara, used: false };
    });

    const aligned = [];
    for (let i = 0; i < pRows.length; i++) {
      const p = pRows[i];
      const matches = [];
      for (let j = 0; j < sRows.length; j++) {
        const s = sRows[j];
        if (s.end >= p.start && s.start <= p.end) {
          s.used = true;
          matches.push(s);
        }
      }

      let compareText = "";
      let comparePara = false;
      if (matches.length === 1) {
        compareText = matches[0].text;
        comparePara = matches[0].hasPara;
      } else if (matches.length > 1) {
        comparePara = matches[0].hasPara;
        compareText = matches.map((m) => `(${m.label}) ${m.text}`).join(" ");
      } else {
        compareText = "(해당 절 없음)";
      }

      aligned.push({
        b: bookIdx,
        c: chapter,
        v: p.label,
        vStart: p.start,
        vEnd: p.end,
        verseKey: `${bookIdx}-${chapter}-${p.label}`,
        primaryText: p.text,
        primaryPara: p.hasPara,
        compareText,
        comparePara
      });
    }

    // Include any compare-only verses that primary completely skipped
    for (let j = 0; j < sRows.length; j++) {
      const s = sRows[j];
      if (!s.used) {
        aligned.push({
          b: bookIdx,
          c: chapter,
          v: s.label,
          vStart: s.start,
          vEnd: s.end,
          verseKey: `${bookIdx}-${chapter}-${s.label}`,
          primaryText: "(해당 절 없음)",
          primaryPara: false,
          compareText: s.text,
          comparePara: s.hasPara
        });
      }
    }

    aligned.sort((a, b) => a.vStart - b.vStart || a.vEnd - b.vEnd);
    return aligned;
  }

  /**
   * Unified search: Reference (장절/범위), Book only, Book + Keyword, or Full-text AND keyword.
   * scope: "primary" | "compare" | "both"
   */
  function searchBible(rawQuery, primaryBible, compareBible, scope) {
    const q = (rawQuery || "").trim();
    if (!q || !primaryBible) return { mode: "empty", info: "", items: [], keywords: [] };

    const targetScope = (scope === "compare" && compareBible)
      ? "compare"
      : (scope === "both" && compareBible ? "both" : "primary");

    const activeBible = targetScope === "compare" ? compareBible : primaryBible;
    const secondaryBible = targetScope === "compare" ? primaryBible : compareBible;
    const bookLookup = activeBible.bookLookup;

    const norm = q
      .replace(/(\d+)\s*장\s*(\d+)\s*절?/g, "$1:$2")
      .replace(/(\d+)\s*장/g, "$1")
      .replace(/\s+/g, " ")
      .trim();

    function makeItem(bibleObj, otherObj, row) {
      const [bIdx, ch, vs, rawText] = row;
      const book = bibleObj.books[bIdx] || DEFAULT_BOOKS_META[bIdx];
      const range = parseVerseRange(vs);
      const cleaned = cleanVerseText(rawText);
      const compareText = otherObj
        ? getVerseTextForRange(otherObj, bIdx, ch, range.start, range.end)
        : null;
      return {
        id: `${bibleObj.key}:${bIdx}-${ch}-${vs}`,
        b: bIdx,
        c: ch,
        v: String(vs),
        verseKey: `${bIdx}-${ch}-${vs}`,
        ref: `${book.n} ${ch}:${vs}`,
        text: cleaned.text,
        version: bibleObj.label,
        shortVersion: bibleObj.shortLabel,
        compareText: compareText || null,
        compareVersion: otherObj ? otherObj.label : null,
        compareShortVersion: otherObj ? otherObj.shortLabel : null
      };
    }

    // (A) Chapter / verse / range reference
    const refMatch = norm.match(/^([가-힣a-zA-Z0-9\s]+?)\s*(\d+)(?:(?::|\s+)(\d+)(?:\s*[-~]\s*(\d+))?)?$/);
    if (refMatch) {
      const rawBook = refMatch[1].trim().toLowerCase();
      const bIdx = bookLookup[rawBook] ?? bookLookup[rawBook.replace(/\s+/g, "")];
      if (bIdx !== undefined) {
        const ch = parseInt(refMatch[2], 10);
        const vStart = refMatch[3] ? parseInt(refMatch[3], 10) : null;
        const vEnd = refMatch[4] ? parseInt(refMatch[4], 10) : vStart;
        const rows = getChapterRows(activeBible, bIdx, ch);
        const hits = [];

        for (let i = 0; i < rows.length; i++) {
          const row = rows[i];
          if (vStart !== null) {
            const range = parseVerseRange(row[2]);
            if (range.end < vStart || range.start > vEnd) continue;
          }
          hits.push(makeItem(activeBible, secondaryBible, row));
        }

        const bName = activeBible.books[bIdx].n;
        const label = vStart === null
          ? `[${activeBible.label}] ${bName} ${ch}장 전체 (${hits.length}절)`
          : `[${activeBible.label}] ${bName} ${ch}:${vEnd !== vStart ? `${vStart}-${vEnd}` : vStart}`;
        return { mode: "ref", info: label, items: hits, keywords: [], targetBook: bIdx, targetChapter: ch };
      }
    }

    // (B) Book name only -> Chapter 1
    const normKey = norm.toLowerCase();
    const singleBookIdx = bookLookup[normKey] ?? bookLookup[normKey.replace(/\s+/g, "")];
    if (singleBookIdx !== undefined) {
      const rows = getChapterRows(activeBible, singleBookIdx, 1);
      const hits = rows.map((row) => makeItem(activeBible, secondaryBible, row));
      const b = activeBible.books[singleBookIdx];
      return {
        mode: "ref",
        info: `[${activeBible.label}] ${b.n} 1장 (총 ${b.c}장)`,
        items: hits,
        keywords: [],
        targetBook: singleBookIdx,
        targetChapter: 1
      };
    }

    // (C) Keyword search (optional book prefix filter + multi-word AND)
    const tokens = norm.split(" ").filter(Boolean);
    let scopeBook = null;
    let keywords = tokens;
    if (tokens.length >= 2) {
      const firstIdx = bookLookup[tokens[0].toLowerCase()];
      if (firstIdx !== undefined) {
        scopeBook = firstIdx;
        keywords = tokens.slice(1);
      }
    }
    const kwLower = keywords.map((k) => k.toLowerCase());
    const MAX_RESULTS = 100;
    const hits = [];
    const seenKeys = new Set();
    let totalMatches = 0;

    function scanBible(bibleObj, otherObj) {
      for (let i = 0; i < bibleObj.v.length; i++) {
        const row = bibleObj.v[i];
        if (scopeBook !== null && row[0] !== scopeBook) continue;
        const textLower = row[3].toLowerCase();
        let ok = true;
        for (let k = 0; k < kwLower.length; k++) {
          if (!textLower.includes(kwLower[k])) {
            ok = false;
            break;
          }
        }
        if (ok) {
          const dedupKey = `${row[0]}-${row[1]}-${row[2]}`;
          if (targetScope === "both" && seenKeys.has(dedupKey)) continue;
          seenKeys.add(dedupKey);
          totalMatches++;
          if (hits.length < MAX_RESULTS) {
            hits.push(makeItem(bibleObj, otherObj, row));
          }
        }
      }
    }

    if (targetScope === "both" && compareBible) {
      scanBible(primaryBible, compareBible);
      scanBible(compareBible, primaryBible);
    } else {
      scanBible(activeBible, secondaryBible);
    }

    const scopeLabel = scopeBook !== null ? `${activeBible.books[scopeBook].n} · ` : "";
    const verTag = targetScope === "both"
      ? `${primaryBible.shortLabel}+${compareBible.shortLabel}`
      : activeBible.label;
    const info = totalMatches > MAX_RESULTS
      ? `[${verTag}] ${scopeLabel}"${keywords.join(" ")}" ${totalMatches.toLocaleString()}건 중 상위 ${MAX_RESULTS}건`
      : `[${verTag}] ${scopeLabel}"${keywords.join(" ")}" 검색 결과 ${totalMatches.toLocaleString()}건`;
    return { mode: "keyword", info, items: hits, keywords };
  }

  /**
   * Parses user-uploaded Bible files: JSON (native or common formats), TXT, CSV/TSV
   */
  function parseUploadedBibleFile(fileName, content) {
    const cleanName = String(fileName || "사용자 역본").replace(/\.(json|txt|csv|tsv)$/i, "").trim() || "사용자 역본";
    const lookup = buildBookLookup([]);
    const trimmed = String(content || "").replace(/^\uFEFF/, "").trim();
    if (!trimmed) throw new Error("파일 내용이 비어 있습니다.");

    // 1. JSON format
    if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
      const parsed = JSON.parse(trimmed);
      // Native ReadBible schema
      if (parsed && Array.isArray(parsed.v) && parsed.v.length > 0 && Array.isArray(parsed.v[0])) {
        return {
          version: parsed.version || cleanName,
          books: Array.isArray(parsed.books) && parsed.books.length === 66 ? parsed.books : DEFAULT_BOOKS_META,
          v: parsed.v
        };
      }
      // Array of verse objects [{ book, chapter, verse, text }]
      if (Array.isArray(parsed)) {
        const v = [];
        for (const row of parsed) {
          if (!row) continue;
          const bRaw = row.book ?? row.bookName ?? row.b;
          const bIdx = typeof bRaw === "number" ? bRaw : lookup[String(bRaw || "").trim().toLowerCase()];
          const ch = parseInt(row.chapter ?? row.c, 10);
          const vs = row.verse ?? row.v;
          const txt = String(row.text ?? row.content ?? row.t ?? "").trim();
          if (bIdx !== undefined && !isNaN(ch) && vs !== undefined && txt) {
            v.push([bIdx, ch, isNaN(Number(vs)) ? String(vs) : Number(vs), txt]);
          }
        }
        if (v.length > 0) return { version: cleanName, books: DEFAULT_BOOKS_META, v };
      }
      // Nested object { "창세기": { "1": { "1": "..." } } } or { "창1:1": "..." }
      if (parsed && typeof parsed === "object") {
        const v = [];
        const keys = Object.keys(parsed);
        for (const k of keys) {
          const val = parsed[k];
          if (typeof val === "string") {
            const m = k.match(/^([가-힣a-zA-Z0-9\s]+?)\s*(\d+):(\d+(?:-\d+)?)$/);
            if (m) {
              const bIdx = lookup[m[1].trim().toLowerCase()] ?? lookup[m[1].replace(/\s+/g, "").toLowerCase()];
              if (bIdx !== undefined) {
                const vs = m[3].includes("-") ? m[3] : Number(m[3]);
                v.push([bIdx, Number(m[2]), vs, val.trim()]);
              }
            }
          } else if (val && typeof val === "object") {
            const bIdx = lookup[k.trim().toLowerCase()] ?? lookup[k.replace(/\s+/g, "").toLowerCase()];
            if (bIdx !== undefined) {
              for (const chKey of Object.keys(val)) {
                const chObj = val[chKey];
                const chNum = parseInt(chKey, 10);
                if (isNaN(chNum) || !chObj || typeof chObj !== "object") continue;
                for (const vsKey of Object.keys(chObj)) {
                  const txt = String(chObj[vsKey] || "").trim();
                  if (txt) {
                    const vs = vsKey.includes("-") ? vsKey : Number(vsKey);
                    v.push([bIdx, chNum, isNaN(vs) ? vsKey : vs, txt]);
                  }
                }
              }
            }
          }
        }
        if (v.length > 0) return { version: parsed.version || cleanName, books: DEFAULT_BOOKS_META, v };
      }
      throw new Error("지원하지 않는 JSON 구조입니다.");
    }

    // 2. TXT / CSV / TSV line-based parsing
    const lines = trimmed.split(/\r?\n/);
    const v = [];
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;

      // Pattern A: "창1:1 태초에..." or "창세기 1:1\t태초에..." or "Gen 1:1 In the beginning..."
      const m = line.match(/^([가-힣a-zA-Z0-9\s]+?)\s*(\d+):(\d+(?:-\d+)?)\s*[\t,| ]+\s*(.+)$/);
      if (m) {
        const rawBook = m[1].trim().toLowerCase();
        const bIdx = lookup[rawBook] ?? lookup[rawBook.replace(/\s+/g, "")];
        if (bIdx !== undefined) {
          const vs = m[3].includes("-") ? m[3] : Number(m[3]);
          v.push([bIdx, Number(m[2]), vs, m[4].trim()]);
          continue;
        }
      }

      // Pattern B: CSV/TSV "창세기,1,1,태초에..."
      const sep = line.includes("\t") ? "\t" : ",";
      const parts = line.split(sep);
      if (parts.length >= 4) {
        const rawBook = parts[0].replace(/^"|"$/g, "").trim().toLowerCase();
        const bIdx = lookup[rawBook] ?? lookup[rawBook.replace(/\s+/g, "")];
        const ch = parseInt(parts[1].replace(/^"|"$/g, "").trim(), 10);
        const vsStr = parts[2].replace(/^"|"$/g, "").trim();
        const txt = parts.slice(3).join(sep).replace(/^"|"$/g, "").trim();
        if (bIdx !== undefined && !isNaN(ch) && vsStr && txt) {
          v.push([bIdx, ch, vsStr.includes("-") ? vsStr : (isNaN(Number(vsStr)) ? vsStr : Number(vsStr)), txt]);
        }
      }
    }

    if (v.length === 0) {
      throw new Error("구절을 인식하지 못했습니다. (예: '창1:1 태초에...' 또는 JSON 형식)");
    }
    return { version: cleanName, books: DEFAULT_BOOKS_META, v };
  }

  function getAdjacentChapter(books, bookIdx, chapter, delta) {
    const meta = books || DEFAULT_BOOKS_META;
    if (delta > 0) {
      if (chapter < meta[bookIdx].c) return { b: bookIdx, c: chapter + 1 };
      if (bookIdx < meta.length - 1) return { b: bookIdx + 1, c: 1 };
      return null;
    } else {
      if (chapter > 1) return { b: bookIdx, c: chapter - 1 };
      if (bookIdx > 0) return { b: bookIdx - 1, c: meta[bookIdx - 1].c };
      return null;
    }
  }

  function computeReadingStats(completedMap) {
    const completed = completedMap || {};
    const keys = Object.keys(completed);
    let otDone = 0;
    let ntDone = 0;
    const perBook = new Array(66).fill(0);
    const datesSet = new Set();

    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      const parts = k.split("-");
      const b = parseInt(parts[0], 10);
      if (isNaN(b) || b < 0 || b >= 66) continue;
      perBook[b]++;
      if (b < 39) otDone++;
      else ntDone++;
      const dt = completed[k];
      if (typeof dt === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dt)) {
        datesSet.add(dt);
      }
    }

    const totalDone = otDone + ntDone;
    const today = formatLocalDate(new Date());
    let todayCount = 0;
    for (const k of keys) {
      if (completed[k] === today) todayCount++;
    }

    // Streak calculation (consecutive days ending today or yesterday)
    let streak = 0;
    const cursor = new Date();
    if (!datesSet.has(formatLocalDate(cursor))) {
      cursor.setDate(cursor.getDate() - 1);
    }
    while (datesSet.has(formatLocalDate(cursor))) {
      streak++;
      cursor.setDate(cursor.getDate() - 1);
    }

    // First unread chapter
    let nextUnread = { b: 0, c: 1 };
    outer: for (let b = 0; b < 66; b++) {
      for (let c = 1; c <= DEFAULT_BOOKS_META[b].c; c++) {
        if (!completed[`${b}-${c}`]) {
          nextUnread = { b, c };
          break outer;
        }
      }
    }

    return {
      totalDone,
      totalChapters: TOTAL_CHAPTERS,
      totalPct: Math.round((totalDone / TOTAL_CHAPTERS) * 1000) / 10,
      otDone,
      otTotal: TOTAL_OT_CHAPTERS,
      otPct: Math.round((otDone / TOTAL_OT_CHAPTERS) * 1000) / 10,
      ntDone,
      ntTotal: TOTAL_NT_CHAPTERS,
      ntPct: Math.round((ntDone / TOTAL_NT_CHAPTERS) * 1000) / 10,
      perBook,
      todayCount,
      streak,
      nextUnread
    };
  }

  function formatLocalDate(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  global.BibleEngine = {
    STD_BOOKS,
    DEFAULT_BOOKS_META,
    TOTAL_CHAPTERS,
    TOTAL_OT_CHAPTERS,
    TOTAL_NT_CHAPTERS,
    normalizeKey,
    shortVersionLabel,
    parseVerseRange,
    cleanVerseText,
    buildBookLookup,
    indexBible,
    getChapterRows,
    getVerseTextForRange,
    alignChapterVerses,
    searchBible,
    parseUploadedBibleFile,
    getAdjacentChapter,
    computeReadingStats,
    formatLocalDate
  };
})(window);
