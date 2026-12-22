/* ============================================================================
 * ReadBible — Study Tools Module (100% Offline, Zero Dependencies)
 * 1. Greek NT Robinson Morphology & Strong's Korean Decoder (#4)
 * 2. Daily Bible Reading Plans (1년 1독 / 구·신약 병행 / 90일 신약 / 시편·잠언) (#2)
 * 3. DESIGN.md Monochrome + Sapphire Beam Verse Card PNG Generator (#3)
 * ============================================================================ */

(function (global) {
  "use strict";

  // ==========================================================================
  // 1. Greek NT Robinson Morphology & Strong's Korean Decoder (#4)
  // ==========================================================================
  const POS_MAP = {
    N: { name: "명사", desc: "사람·사물·개념의 이름" },
    V: { name: "동사", desc: "동작이나 상태를 나타냄" },
    A: { name: "형용사", desc: "명사를 수식하거나 서술" },
    T: { name: "정관사", desc: "특정한 대상을 가리킴 (the)" },
    P: { name: "인칭대명사", desc: "나·너·그·우리 등 인칭 지칭" },
    R: { name: "관계대명사", desc: "앞선 명사를 연결 (who, which)" },
    D: { name: "지시대명사", desc: "이것·저것을 가리킴 (this, that)" },
    I: { name: "의문대명사", desc: "누구·무엇을 물음 (who?, what?)" },
    X: { name: "부정대명사", desc: "어떤 사람/사물 (someone, certain)" },
    F: { name: "재귀대명사", desc: "자기 자신을 가리킴 (himself)" },
    S: { name: "소유대명사", desc: "나의·너의·그의 (my, your)" },
    C: { name: "상호대명사", desc: "서로 (one another)" },
    K: { name: "상관대명사", desc: "얼마나·어떠한 (how much, such as)" },
    Q: { name: "의문·상관사", desc: "의문/상관 표현" },
    CONJ: { name: "접속사", desc: "단어나 문장을 연결 (and, but, for)" },
    PREP: { name: "전치사", desc: "명사 앞에서 위치·관계 표시 (in, to, of)" },
    ADV: { name: "부사", desc: "동사·형용사의 의미 수식" },
    PRT: { name: "불변화사(소사)", desc: "강조·부정·의문 뉘앙스 추가" },
    INJ: { name: "감탄사", desc: "감탄·호칭 표현 (보라, 아)" },
    COND: { name: "조건 접속사", desc: "조건을 이끔 (if, 만약)" },
    HEB: { name: "히브리어 음역", desc: "히브리어를 헬라어로 그대로 표기 (아멘, 할렐루야 등)" },
    ARAM: { name: "아람어 음역", desc: "아람어를 헬라어로 그대로 표기 (아바, 달리다굼 등)" }
  };

  const TENSE_MAP = {
    P: "현재",
    I: "미완료과거 (지속·반복)",
    F: "미래",
    "2F": "제2미래",
    A: "부정과거 (단회·사실)",
    "2A": "제2부정과거 (단회·사실)",
    X: "완료 (과거 사건의 현재 효력)",
    "2X": "제2완료",
    Y: "과거완료",
    "2Y": "제2과거완료"
  };

  const VOICE_MAP = {
    A: "능동태",
    M: "중간태 (주어 자신과 연관)",
    P: "수동태",
    E: "중간/수동태",
    D: "중간 디포넌트 (능동 의미)",
    O: "수동 디포넌트 (능동 의미)",
    N: "중/수 디포넌트 (능동 의미)",
    Q: "비인칭 능동",
    X: "태 미구분"
  };

  const MOOD_MAP = {
    I: "직설법 (사실 서술)",
    S: "가정법 (가능·목적·권유)",
    O: "희구법 (소원·기원)",
    M: "명령법 (명령·간구)",
    N: "부정사 (~하는 것)",
    P: "분사 (~하는 / ~하면서)"
  };

  const CASE_MAP = {
    N: "주격 (~은/는/이/가)",
    G: "소유격 (~의 / ~로부터)",
    D: "여격 (~에게 / ~로써)",
    A: "목적격 (~을/를)",
    V: "호격 (~이여, 부름)"
  };

  const NUM_MAP = { S: "단수", P: "복수" };
  const GEN_MAP = { M: "남성", F: "여성", N: "중성" };
  const EXTRA_MAP = {
    PRI: "고유명사 (어미 불변)",
    NUI: "수사 (불변)",
    LI: "문자 이름",
    OI: "불변 명사",
    C: "비교급",
    S: "최상급",
    I: "의문",
    N: "부정",
    K: "축약형(Crasis)",
    ATT: "아티카 방언형",
    ABB: "축약 표기"
  };

  const SHORT_POS = {
    N: "명", V: "동", A: "형", T: "관", P: "대", R: "관대", D: "지대",
    I: "의대", X: "부대", F: "재귀", S: "소유", C: "상호", K: "상관", Q: "의문",
    CONJ: "접속사", PREP: "전치사", ADV: "부사", PRT: "불변사", INJ: "감탄사",
    COND: "조건", HEB: "히브리음역", ARAM: "아람음역"
  };
  const SHORT_TENSE = { P: "현", I: "미과", F: "미", "2F": "2미", A: "부과", "2A": "2부과", X: "완", "2X": "2완", Y: "과완", "2Y": "2과완" };
  const SHORT_VOICE = { A: "능", M: "중", P: "수", E: "중수", D: "중디", O: "수디", N: "디포", Q: "비인", X: "" };
  const SHORT_MOOD = { I: "직", S: "가정", O: "희구", M: "명령", N: "부정", P: "분사" };
  const SHORT_CASE = { N: "주", G: "소", D: "여", A: "목", V: "호" };
  const SHORT_NUM = { S: "단", P: "복" };
  const SHORT_GEN = { M: "남", F: "여", N: "중" };

  // Blue Letter Bible NT book URL slugs (book index 39..65 -> mat..rev)
  const BLB_NT_SLUGS = [
    "mat","mrk","luk","jhn","act","rom","1co","2co","gal","eph","php","col",
    "1th","2th","1ti","2ti","tit","phm","heb","jas","1pe","2pe","1jo","2jo","3jo","jde","rev"
  ];

  function buildBlbInterlinearUrl(bookIdx, chapter, verse) {
    const ntIdx = Number(bookIdx) - 39;
    if (ntIdx < 0 || ntIdx >= BLB_NT_SLUGS.length) return "";
    const slug = BLB_NT_SLUGS[ntIdx];
    const vNum = parseInt(String(verse || 1), 10) || 1;
    return `https://www.blueletterbible.org/tools/interlinear/tr/${slug}/${Number(chapter) || 1}/${vNum}/`;
  }

  function buildBlbLexiconUrl(strongCode) {
    const m = String(strongCode || "").trim().toUpperCase().match(/^([GH])(\d+)$/);
    if (!m) return "";
    return `https://www.blueletterbible.org/lexicon/${m[1].toLowerCase()}${m[2]}/tr/tr/0-1/`;
  }

  function transliterateGreek(rawWord) {
    const s = String(rawWord || "").trim().toLowerCase()
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    if (!s) return { latin: "", ko: "" };

    const latinMap = {
      α: "a", β: "b", γ: "g", δ: "d", ε: "e", ζ: "z", η: "ē", θ: "th",
      ι: "i", κ: "k", λ: "l", μ: "m", ν: "n", ξ: "x", ο: "o", π: "p",
      ρ: "r", σ: "s", ς: "s", τ: "t", υ: "y", φ: "ph", χ: "ch", ψ: "ps", ω: "ō"
    };
    const diphthongsLat = { αι: "ai", ει: "ei", οι: "oi", ου: "ou", αυ: "au", ευ: "eu", ηυ: "ēu", υι: "ui", γγ: "ng", γκ: "nk", γξ: "nx", γχ: "nch" };

    let lat = "";
    for (let i = 0; i < s.length; i++) {
      const pair = s.slice(i, i + 2);
      if (diphthongsLat[pair]) { lat += diphthongsLat[pair]; i++; continue; }
      lat += latinMap[s[i]] || s[i];
    }

    // Readable Korean phonetic transcription for Greek Koine/TR words
    const diphthongsKo = {
      αι: "아이", ει: "에이", οι: "오이", ου: "우", αυ: "아우", ευ: "에우", ηυ: "에우", υι: "위",
      γγ: "응그", γκ: "응크", γξ: "응크스", γχ: "응크"
    };
    const vowels = new Set(["α", "ε", "η", "ι", "ο", "υ", "ω"]);
    const koC = {
      β: "ㅂ", γ: "ㄱ", δ: "ㄷ", ζ: "ㅈ", θ: "ㅌ", κ: "ㅋ", λ: "ㄹ", μ: "ㅁ",
      ν: "ㄴ", π: "ㅍ", ρ: "ㄹ", σ: "ㅅ", ς: "ㅅ", τ: "ㅌ", φ: "ㅍ", χ: "ㅋ"
    };
    const koV = { α: "ㅏ", ε: "ㅔ", η: "ㅔ", ι: "ㅣ", ο: "ㅗ", υ: "ㅟ", ω: "ㅗ" };
    const koDipV = { ου: "ㅜ", αι: "ㅐ", ει: "ㅔ", οι: "ㅚ" };
    const CHO = ["ㄱ","ㄲ","ㄴ","ㄷ","ㄸ","ㄹ","ㅁ","ㅂ","ㅃ","ㅅ","ㅆ","ㅇ","ㅈ","ㅉ","ㅊ","ㅋ","ㅌ","ㅍ","ㅎ"];
    const JUNG = ["ㅏ","ㅐ","ㅑ","ㅒ","ㅓ","ㅔ","ㅕ","ㅖ","ㅗ","ㅘ","ㅙ","ㅚ","ㅛ","ㅜ","ㅝ","ㅞ","ㅟ","ㅠ","ㅡ","ㅢ","ㅣ"];
    const JONG = ["","ㄱ","ㄲ","ㄳ","ㄴ","ㄵ","ㄶ","ㄷ","ㄹ","ㄺ","ㄻ","ㄼ","ㄽ","ㄾ","ㄿ","ㅀ","ㅁ","ㅂ","ㅄ","ㅅ","ㅆ","ㅇ","ㅈ","ㅊ","ㅋ","ㅌ","ㅍ","ㅎ"];
    const compose = (c, v, j = "") => {
      const ci = CHO.indexOf(c), vi = JUNG.indexOf(v), ji = JONG.indexOf(j);
      if (ci < 0 || vi < 0 || ji < 0) return "";
      return String.fromCharCode(0xAC00 + (ci * 21 + vi) * 28 + ji);
    };

    let ko = "";
    let i = 0;
    while (i < s.length) {
      const ch = s[i];
      const next = s[i + 1] || "";
      const pair = ch + next;

      if (ch === "ξ") { ko += "크스"; i++; continue; }
      if (ch === "ψ") { ko += "프스"; i++; continue; }

      if (koC[ch]) {
        const pairNext = s.slice(i + 1, i + 3);
        if (koDipV[pairNext]) {
          ko += compose(koC[ch], koDipV[pairNext]);
          i += 3;
          continue;
        }
        if (koV[next]) {
          // Check coda consonant if followed by consonant or end
          const c2 = s[i + 2] || "";
          const c3 = s[i + 3] || "";
          const codaMap = { ν: "ㄴ", μ: "ㅁ", λ: "ㄹ", ρ: "ㄹ", κ: "ㄱ", τ: "ㅅ" };
          if (codaMap[c2] && (!c3 || !vowels.has(c3))) {
            ko += compose(koC[ch], koV[next], codaMap[c2]);
            i += 3;
          } else {
            ko += compose(koC[ch], koV[next]);
            i += 2;
          }
          continue;
        }
        // Consonant without following vowel -> add ㅡ
        ko += compose(koC[ch], "ㅡ");
        i++;
        continue;
      }

      if (diphthongsKo[pair]) { ko += diphthongsKo[pair]; i += 2; continue; }
      if (koV[ch]) { ko += compose("ㅇ", koV[ch]); i++; continue; }
      i++;
    }
    return { latin: lat, ko: ko || lat };
  }

  function formatCompactMorph(rawCode) {
    const code = String(rawCode || "").trim().toUpperCase();
    if (!code) return "";
    const parts = code.split("-");
    const pos = parts[0];
    if (!parts[1] && SHORT_POS[pos]) return SHORT_POS[pos];
    if (parts[1] === "PRI") return "고유명사";
    if (parts[1] === "NUI") return "수사";

    const out = [SHORT_POS[pos] || pos];
    if (pos === "V" && parts[1]) {
      let tvm = parts[1];
      if (tvm.startsWith("2") && SHORT_TENSE[tvm.slice(0, 2)]) { out.push(SHORT_TENSE[tvm.slice(0, 2)]); tvm = tvm.slice(2); }
      else if (SHORT_TENSE[tvm[0]]) { out.push(SHORT_TENSE[tvm[0]]); tvm = tvm.slice(1); }
      if (SHORT_VOICE[tvm[0]]) out.push(SHORT_VOICE[tvm[0]]);
      if (SHORT_MOOD[tvm[1]]) out.push(SHORT_MOOD[tvm[1]]);
      if (parts[2]) {
        const p2 = parts[2];
        if (/^[123][SP]$/.test(p2)) out.push(`${p2[0]}${SHORT_NUM[p2[1]]}`);
        else {
          let seg = "";
          if (SHORT_CASE[p2[0]]) seg += SHORT_CASE[p2[0]];
          if (SHORT_NUM[p2[1]]) seg += SHORT_NUM[p2[1]];
          if (SHORT_GEN[p2[2]]) seg += SHORT_GEN[p2[2]];
          if (seg) out.push(seg);
        }
      }
      return out.join("·");
    }

    if (parts[1]) {
      let s = parts[1];
      let seg = "";
      if (/^[123]/.test(s)) { seg += `${s[0]}인`; s = s.slice(1); }
      if (s[0] && SHORT_CASE[s[0]]) { seg += SHORT_CASE[s[0]]; s = s.slice(1); }
      if (s[0] && SHORT_NUM[s[0]]) { seg += SHORT_NUM[s[0]]; s = s.slice(1); }
      if (s[0] && SHORT_GEN[s[0]]) { seg += SHORT_GEN[s[0]]; s = s.slice(1); }
      if (seg) out.push(seg);
    }
    return out.join("·");
  }

  const TR_STRONG_RE = /^G\d+$/;
  const TR_MORPH_RE = /^(?:[A-Z]{1,4}-[A-Z0-9-]+|CONJ|PREP|ADV|PRT|INJ|HEB|ARAM|COND|T-[A-Z0-9-]+)$/;

  function parseTrParsedVerse(text) {
    const tokens = String(text || "").trim().split(/\s+/).filter(Boolean);
    const words = [];
    let cur = null;

    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i];
      if (TR_STRONG_RE.test(tok)) {
        if (!cur) cur = { word: "", strong: "", auxStrong: "", morph: "" };
        if (!cur.strong) cur.strong = tok;
        else cur.auxStrong = cur.auxStrong ? `${cur.auxStrong} ${tok}` : tok;
      } else if (TR_MORPH_RE.test(tok)) {
        if (!cur) cur = { word: "", strong: "", auxStrong: "", morph: "" };
        cur.morph = tok;
      } else {
        if (cur && cur.word) words.push(cur);
        cur = { word: tok, strong: "", auxStrong: "", morph: "" };
      }
    }
    if (cur && (cur.word || cur.strong || cur.morph)) words.push(cur);

    return words.map((w) => {
      const tr = transliterateGreek(w.word);
      const parsedMorph = w.morph ? parseGreekMorphology(w.morph, w.word) : null;
      return {
        ...w,
        latin: tr.latin,
        ko: tr.ko,
        morphShort: formatCompactMorph(w.morph),
        morphFull: parsedMorph ? parsedMorph.summary : "",
        blbLexiconUrl: buildBlbLexiconUrl(w.strong)
      };
    });
  }

  function decodeCaseNumGen(seg) {
    const out = [];
    if (!seg) return out;
    if (EXTRA_MAP[seg]) {
      out.push({ k: "형태", v: EXTRA_MAP[seg] });
      return out;
    }
    let s = seg;
    // Person prefix on personal/possessive pronouns (e.g. 1GS, 2DP)
    if (/^[123]/.test(s)) {
      out.push({ k: "인칭", v: `${s[0]}인칭` });
      s = s.slice(1);
    }
    if (s[0] && CASE_MAP[s[0]]) {
      out.push({ k: "격", v: CASE_MAP[s[0]] });
      s = s.slice(1);
    }
    if (s[0] && NUM_MAP[s[0]]) {
      out.push({ k: "수", v: NUM_MAP[s[0]] });
      s = s.slice(1);
    }
    if (s[0] && GEN_MAP[s[0]]) {
      out.push({ k: "성", v: GEN_MAP[s[0]] });
      s = s.slice(1);
    }
    return out;
  }

  function parseGreekMorphology(rawCode, wordContext) {
    const code = String(rawCode || "").trim().toUpperCase();
    if (!code) return null;

    // 1. Strong's Number (G976 or H7225)
    const strongMatch = code.match(/^([GH])(\d+)$/);
    if (strongMatch) {
      const lang = strongMatch[1] === "G" ? "헬라어" : "히브리어";
      const num = strongMatch[2];
      const url = strongMatch[1] === "G"
        ? `https://biblehub.com/greek/${num}.htm`
        : `https://biblehub.com/hebrew/${num}.htm`;
      return {
        type: "strong",
        code,
        word: wordContext || "",
        title: `스트롱 ${lang} #${num}`,
        summary: `${lang} 원어 사전 고유 번호(${code})입니다.`,
        details: [
          { k: "언어", v: lang },
          { k: "사전 번호", v: `${code} (Strong's Concordance)` }
        ],
        externalUrl: url,
        externalLabel: "BibleHub 원어 사전 보기 ↗"
      };
    }

    // 2. Simple indeclinable POS (CONJ, PREP, ADV, PRT, INJ, COND, HEB, ARAM)
    const parts = code.split("-");
    const posKey = parts[0];
    const posInfo = POS_MAP[posKey];
    if (!posInfo) {
      return {
        type: "morph",
        code,
        word: wordContext || "",
        title: `문법 코드 (${code})`,
        summary: "원어 형태소 분석 코드입니다.",
        details: [{ k: "코드", v: code }]
      };
    }

    const details = [{ k: "품사", v: `${posInfo.name} — ${posInfo.desc}` }];

    // Verb parsing: V-TENSE+VOICE+MOOD[-PERSON+NUM or -CASE+NUM+GEN]
    if (posKey === "V" && parts[1]) {
      let tvm = parts[1];
      let tense = "";
      if (tvm.startsWith("2") && TENSE_MAP[tvm.slice(0, 2)]) {
        tense = TENSE_MAP[tvm.slice(0, 2)];
        tvm = tvm.slice(2);
      } else if (TENSE_MAP[tvm[0]]) {
        tense = TENSE_MAP[tvm[0]];
        tvm = tvm.slice(1);
      }
      const voice = VOICE_MAP[tvm[0]] || "";
      const mood = MOOD_MAP[tvm[1]] || "";
      if (tense) details.push({ k: "시제", v: tense });
      if (voice) details.push({ k: "태", v: voice });
      if (mood) details.push({ k: "법", v: mood });

      if (parts[2]) {
        const p2 = parts[2];
        if (/^[123][SP]$/.test(p2)) {
          details.push({ k: "인칭·수", v: `${p2[0]}인칭 ${NUM_MAP[p2[1]]}` });
        } else {
          details.push(...decodeCaseNumGen(p2));
        }
      }
      if (parts[3] && EXTRA_MAP[parts[3]]) {
        details.push({ k: "특이형", v: EXTRA_MAP[parts[3]] });
      }
    } else {
      // Non-verb (N-GSM, T-ASM, A-NSM-C, P-1GS, ADV-I, etc.)
      if (parts[1]) {
        details.push(...decodeCaseNumGen(parts[1]));
      }
      if (parts[2]) {
        if (EXTRA_MAP[parts[2]]) details.push({ k: "부가", v: EXTRA_MAP[parts[2]] });
        else details.push(...decodeCaseNumGen(parts[2]));
      }
    }

    const shortParts = details.map((d) => d.v.split(" — ")[0].split(" (")[0]);
    return {
      type: "morph",
      code,
      word: wordContext || "",
      title: `${posInfo.name} (${code})`,
      summary: shortParts.join(" · "),
      details
    };
  }

  // ==========================================================================
  // 2. Daily Bible Reading Plans (#2)
  // ==========================================================================
  const PLAN_DEFS = [
    {
      id: "chron1y",
      name: "1년 1독 (순서대로)",
      days: 365,
      desc: "창세기부터 요한계시록까지 하루 3~4장씩 365일 완독"
    },
    {
      id: "balanced1y",
      name: "1년 구·신약 병행",
      days: 365,
      desc: "매일 구약(2~3장) + 신약(1장)을 균형 있게 통독"
    },
    {
      id: "nt90",
      name: "90일 신약 1독",
      days: 90,
      desc: "마태복음부터 계시록까지 하루 3장씩 3개월 집중 통독"
    },
    {
      id: "psalm30",
      name: "30일 시편·잠언 묵상",
      days: 30,
      desc: "매일 시편 5편 + 잠언 1장씩 한 달 묵상 루틴"
    }
  ];

  function buildFlatChapters(booksMeta, startBook, endBookExclusive) {
    const arr = [];
    for (let b = startBook; b < endBookExclusive; b++) {
      const cnt = booksMeta[b].c;
      for (let c = 1; c <= cnt; c++) arr.push({ b, c });
    }
    return arr;
  }

  function sliceForDay(list, dayIdxZero, totalDays) {
    const start = Math.ceil((dayIdxZero * list.length) / totalDays);
    const end = Math.ceil(((dayIdxZero + 1) * list.length) / totalDays);
    return list.slice(start, end);
  }

  function getPlanDayChapters(planId, dayNumOneBased, booksMeta) {
    const meta = booksMeta || (global.BibleEngine && global.BibleEngine.DEFAULT_BOOKS_META);
    const def = PLAN_DEFS.find((p) => p.id === planId) || PLAN_DEFS[0];
    const d = Math.max(1, Math.min(def.days, dayNumOneBased));
    const idx = d - 1;

    if (def.id === "chron1y") {
      return sliceForDay(buildFlatChapters(meta, 0, 66), idx, 365);
    }
    if (def.id === "balanced1y") {
      const ot = sliceForDay(buildFlatChapters(meta, 0, 39), idx, 365);
      const nt = sliceForDay(buildFlatChapters(meta, 39, 66), idx, 365);
      return [...ot, ...nt];
    }
    if (def.id === "nt90") {
      return sliceForDay(buildFlatChapters(meta, 39, 66), idx, 90);
    }
    if (def.id === "psalm30") {
      // 5 Psalms per day (1..150) + 1 Proverb per day (day 30 gets Prov 30-31)
      const list = [];
      for (let k = 1; k <= 5; k++) list.push({ b: 18, c: idx * 5 + k });
      list.push({ b: 19, c: d });
      if (d === 30) list.push({ b: 19, c: 31 });
      return list;
    }
    return [];
  }

  function formatChapterGroupLabel(chapters, booksMeta) {
    if (!chapters.length) return "";
    const groups = [];
    for (const ch of chapters) {
      const last = groups[groups.length - 1];
      if (last && last.b === ch.b && last.end + 1 === ch.c) {
        last.end = ch.c;
      } else {
        groups.push({ b: ch.b, start: ch.c, end: ch.c });
      }
    }
    return groups
      .map((g) => {
        const name = booksMeta[g.b] ? booksMeta[g.b].n : "";
        return g.start === g.end ? `${name} ${g.start}장` : `${name} ${g.start}~${g.end}장`;
      })
      .join(" · ");
  }

  function computePlanDayNumber(startDateStr, totalDays) {
    if (!startDateStr) return 1;
    const parts = String(startDateStr).split("-").map(Number);
    if (parts.length !== 3 || parts.some(isNaN)) return 1;
    const start = new Date(parts[0], parts[1] - 1, parts[2]);
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const diff = Math.floor((today - start) / (1000 * 60 * 60 * 24)) + 1;
    return Math.max(1, Math.min(totalDays, diff));
  }

  // ==========================================================================
  // 3. DESIGN.md Verse Card PNG Generator (#3)
  // ==========================================================================
  function wrapCanvasText(ctx, text, maxWidth) {
    const words = String(text || "").split(/\s+/).filter(Boolean);
    const lines = [];
    let current = "";
    for (const w of words) {
      const candidate = current ? `${current} ${w}` : w;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        // Handle single very long word gracefully
        if (ctx.measureText(w).width > maxWidth) {
          let chunk = "";
          for (const ch of w) {
            if (ctx.measureText(chunk + ch).width > maxWidth && chunk) {
              lines.push(chunk);
              chunk = ch;
            } else {
              chunk += ch;
            }
          }
          current = chunk;
        } else {
          current = w;
        }
      }
    }
    if (current) lines.push(current);
    return lines;
  }

  function drawRoundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawSapphireCross(ctx, x, y, size, customColors) {
    const grad = ctx.createLinearGradient(x, y, x, y + size);
    grad.addColorStop(0, (customColors && customColors[0]) || "#00C8FB");
    grad.addColorStop(1, (customColors && customColors[1]) || "#1A2FF7");
    ctx.fillStyle = grad;
    const barW = Math.round(size * 0.23);
    const r = Math.max(3, Math.round(size * 0.06));
    // Vertical beam
    drawRoundRect(ctx, x + Math.round((size - barW) / 2), y, barW, size, r);
    ctx.fill();
    // Horizontal crossbar (upper third)
    const crossW = Math.round(size * 0.78);
    const crossY = y + Math.round(size * 0.25);
    drawRoundRect(ctx, x + Math.round((size - crossW) / 2), crossY, crossW, barW, r);
    ctx.fill();
  }

  async function generateVerseCardBlob(opts) {
    const W = 1080;
    const H = 1350;
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");

    const theme = opts.theme || "paper";
    const isParchment = theme === "parchment" || theme === "parchment-hebrew";
    const pal = isParchment
      ? {
          bg: theme === "parchment-hebrew" ? "#DEC89F" : "#EBE0C6",
          bgEdge: theme === "parchment-hebrew" ? "#C5A874" : "#D4BF96",
          ink: "#24160A",
          cmp: "#5C4024",
          muted: "#705333",
          accent: "#8F2D1E",
          cross: ["#B34729", "#6E1F14"],
          line: "rgba(74, 46, 18, 0.22)",
          sep: "rgba(74, 46, 18, 0.14)"
        }
      : theme === "dark"
        ? { bg: "#111111", ink: "#F5F5F5", cmp: "#A3A3A8", muted: "#76767A", accent: "#00C8FB", line: "rgba(255,255,255,0.12)", sep: "rgba(255,255,255,0.08)" }
        : theme === "sepia"
          ? { bg: "#F1EDE4", ink: "#141210", cmp: "#615A50", muted: "#8E867A", accent: "#1A2FF7", line: "rgba(20,18,16,0.14)", sep: "rgba(20,18,16,0.09)" }
          : { bg: "#E5E7EB", ink: "#000000", cmp: "#5C5F66", muted: "#8A8D93", accent: "#1A2FF7", line: "rgba(0,0,0,0.12)", sep: "rgba(0,0,0,0.08)" };

    // Background canvas (with radial aged patina + antique frame in parchment mode)
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, W, H);
    if (isParchment) {
      const vig = ctx.createRadialGradient(W * 0.5, H * 0.45, W * 0.2, W * 0.5, H * 0.5, H * 0.72);
      vig.addColorStop(0, "rgba(255, 248, 230, 0.25)");
      vig.addColorStop(1, "rgba(102, 64, 24, 0.24)");
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = "rgba(92, 56, 22, 0.28)";
      ctx.lineWidth = 2;
      ctx.strokeRect(46, 46, W - 92, H - 92);
      ctx.strokeStyle = "rgba(92, 56, 22, 0.14)";
      ctx.lineWidth = 1;
      ctx.strokeRect(58, 58, W - 116, H - 116);
    }

    const padX = 106;
    const maxW = W - padX * 2;
    const fontFamily = opts.fontFamily || '"RIDIBatang", "Inter", -apple-system, BlinkMacSystemFont, sans-serif';

    // Top Cross emblem + Ref & Version
    drawSapphireCross(ctx, padX, 112, 48, pal.cross);

    ctx.fillStyle = pal.ink;
    ctx.font = `500 34px "Inter", -apple-system, BlinkMacSystemFont, sans-serif`;
    ctx.textBaseline = "middle";
    ctx.fillText(opts.ref || "", padX + 64, 134);

    if (opts.versionLabel) {
      ctx.fillStyle = pal.muted;
      ctx.font = `400 25px "Inter", -apple-system, BlinkMacSystemFont, sans-serif`;
      ctx.fillText(opts.versionLabel, padX + 64, 174);
    }

    // Normalize input into structured verse entries (supports single or multi-verse cleanly)
    const rawVerses = Array.isArray(opts.verses) && opts.verses.length
      ? opts.verses
      : [{ v: "", primaryText: opts.primaryText || "", compareText: opts.compareText || "" }];
    const entries = rawVerses
      .map((item) => ({
        v: String(item.v || "").trim(),
        primaryText: String(item.primaryText || "").trim(),
        compareText: String(item.compareText || "").trim()
      }))
      .filter((e) => e.primaryText || e.compareText);

    const isMulti = entries.length > 1;
    const numColW = isMulti ? 58 : 0;
    const textMaxW = maxW - numColW;
    const topBound = 246;
    const bottomBound = H - 196;
    const availH = bottomBound - topBound;

    // Auto-fit font size so multi-verse passages stay well-separated and never collide with footer
    const totalChars = entries.reduce((s, e) => s + e.primaryText.length + e.compareText.length, 0);
    let mainSize = isMulti
      ? (entries.length >= 4 || totalChars > 320 ? 34 : 40)
      : (totalChars > 240 ? 38 : totalChars > 140 ? 44 : 52);

    function layoutBlocks(fontSize) {
      const mainLh = Math.round(fontSize * 1.58);
      const cmpSize = Math.max(18, Math.round(fontSize * 0.78));
      const cmpLh = Math.round(cmpSize * 1.54);
      const cmpGap = Math.round(fontSize * 0.42);
      const verseGap = isMulti ? Math.round(fontSize * 0.85) : 0;

      const blocks = entries.map((e) => {
        ctx.font = `400 ${fontSize}px ${fontFamily}`;
        const pLines = wrapCanvasText(ctx, e.primaryText, textMaxW);
        ctx.font = `400 ${cmpSize}px ${fontFamily}`;
        const cLines = e.compareText ? wrapCanvasText(ctx, e.compareText, textMaxW - 26) : [];
        const h = pLines.length * mainLh + (cLines.length ? cmpGap + cLines.length * cmpLh : 0);
        return { v: e.v, pLines, cLines, h };
      });

      const totalH = blocks.reduce((s, b) => s + b.h, 0) + Math.max(0, blocks.length - 1) * verseGap;
      return { fontSize, mainLh, cmpSize, cmpLh, cmpGap, verseGap, blocks, totalH };
    }

    let layout = layoutBlocks(mainSize);
    while (layout.totalH > availH && mainSize > 22) {
      mainSize -= 2;
      layout = layoutBlocks(mainSize);
    }

    let y = Math.max(topBound, Math.round(topBound + (availH - layout.totalH) / 2));

    for (let i = 0; i < layout.blocks.length; i++) {
      const blk = layout.blocks[i];

      // Subtle hairline separator between verses in multi-verse cards
      if (isMulti && i > 0) {
        const sepY = y - Math.round(layout.verseGap * 0.5);
        ctx.fillStyle = pal.sep;
        ctx.fillRect(padX, sepY, maxW, 1.5);
      }

      // Draw verse number in left column when multiple verses are shown
      if (isMulti && blk.v) {
        const numSize = Math.max(20, Math.round(layout.fontSize * 0.68));
        ctx.fillStyle = pal.accent;
        ctx.font = `600 ${numSize}px "Inter", -apple-system, BlinkMacSystemFont, sans-serif`;
        ctx.textBaseline = "top";
        ctx.fillText(blk.v, padX, y + Math.round((layout.mainLh - numSize) * 0.25));
      }

      // Draw primary verse lines
      ctx.fillStyle = pal.ink;
      ctx.font = `400 ${layout.fontSize}px ${fontFamily}`;
      ctx.textBaseline = "top";
      for (const line of blk.pLines) {
        ctx.fillText(line, padX + numColW, y);
        y += layout.mainLh;
      }

      // Draw compare verse lines neatly paired right below
      if (blk.cLines.length) {
        y += layout.cmpGap;
        const barX = padX + numColW;
        const barTop = y + 4;
        const barH = Math.max(12, blk.cLines.length * layout.cmpLh - 10);
        ctx.fillStyle = pal.line;
        ctx.fillRect(barX, barTop, 4, barH);

        ctx.fillStyle = pal.cmp;
        ctx.font = `400 ${layout.cmpSize}px ${fontFamily}`;
        for (const line of blk.cLines) {
          ctx.fillText(line, barX + 24, y);
          y += layout.cmpLh;
        }
      }

      if (i < layout.blocks.length - 1) {
        y += layout.verseGap;
      }
    }

    // Footer divider & quiet wordmark
    ctx.fillStyle = pal.line;
    ctx.fillRect(padX, H - 150, maxW, 2);

    ctx.fillStyle = pal.muted;
    ctx.font = `500 24px "Inter", -apple-system, BlinkMacSystemFont, sans-serif`;
    ctx.textBaseline = "middle";
    ctx.fillText("readbible", padX, H - 100);

    const dateStr = new Date().toLocaleDateString("ko-KR", { year: "numeric", month: "long", day: "numeric" });
    const dw = ctx.measureText(dateStr).width;
    ctx.font = `400 22px "Inter", -apple-system, BlinkMacSystemFont, sans-serif`;
    ctx.fillText(dateStr, W - padX - dw, H - 100);

    return await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  }

  global.ReadBibleStudy = {
    parseGreekMorphology,
    parseTrParsedVerse,
    formatCompactMorph,
    transliterateGreek,
    buildBlbInterlinearUrl,
    buildBlbLexiconUrl,
    PLAN_DEFS,
    getPlanDayChapters,
    formatChapterGroupLabel,
    computePlanDayNumber,
    generateVerseCardBlob
  };
})(window);
