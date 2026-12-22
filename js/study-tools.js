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

  async function generateVerseCardBlob(opts) {
    const W = 1080;
    const H = 1350;
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");

    const theme = opts.theme || "paper";
    const pal = theme === "dark"
      ? { bg: "#111111", ink: "#F5F5F5", cmp: "#A3A3A8", muted: "#76767A", line: "rgba(255,255,255,0.12)" }
      : theme === "sepia"
        ? { bg: "#F1EDE4", ink: "#141210", cmp: "#615A50", muted: "#8E867A", line: "rgba(20,18,16,0.12)" }
        : { bg: "#E5E7EB", ink: "#000000", cmp: "#5C5F66", muted: "#8A8D93", line: "rgba(0,0,0,0.10)" };

    // Background canvas
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, W, H);

    const padX = 110;
    const maxW = W - padX * 2;
    const fontFamily = opts.fontFamily || '"RIDIBatang", "Inter", -apple-system, BlinkMacSystemFont, sans-serif';

    // Top Sapphire Beam micro-mark + Ref
    const grad = ctx.createLinearGradient(padX, 118, padX, 162);
    grad.addColorStop(0, "#00C8FB");
    grad.addColorStop(1, "#1A2FF7");
    drawRoundRect(ctx, padX, 118, 44, 44, 13);
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.fillStyle = pal.ink;
    ctx.font = `500 34px "Inter", -apple-system, BlinkMacSystemFont, sans-serif`;
    ctx.textBaseline = "middle";
    ctx.fillText(opts.ref || "", padX + 64, 141);

    if (opts.versionLabel) {
      ctx.fillStyle = pal.muted;
      ctx.font = `400 26px "Inter", -apple-system, BlinkMacSystemFont, sans-serif`;
      ctx.fillText(opts.versionLabel, padX + 64, 184);
    }

    // Main verse text (auto-fit font size based on length)
    const primaryText = String(opts.primaryText || "").trim();
    const compareText = String(opts.compareText || "").trim();
    const totalLen = primaryText.length + compareText.length;
    const mainSize = totalLen > 240 ? 38 : totalLen > 140 ? 44 : 52;
    const mainLh = Math.round(mainSize * 1.65);

    ctx.font = `400 ${mainSize}px ${fontFamily}`;
    const mainLines = wrapCanvasText(ctx, primaryText, maxW);

    const cmpSize = Math.round(mainSize * 0.78);
    const cmpLh = Math.round(cmpSize * 1.6);
    ctx.font = `400 ${cmpSize}px ${fontFamily}`;
    const cmpLines = compareText ? wrapCanvasText(ctx, compareText, maxW - 34) : [];

    const totalTextH = mainLines.length * mainLh + (cmpLines.length ? 48 + cmpLines.length * cmpLh : 0);
    let y = Math.max(290, Math.round((H - totalTextH) / 2) - 20);

    // Draw Main Verse
    ctx.fillStyle = pal.ink;
    ctx.font = `400 ${mainSize}px ${fontFamily}`;
    ctx.textBaseline = "top";
    for (const line of mainLines) {
      ctx.fillText(line, padX, y);
      y += mainLh;
    }

    // Draw Compare Verse if present
    if (cmpLines.length) {
      y += 28;
      const barTop = y + 6;
      const barH = cmpLines.length * cmpLh - 10;
      ctx.fillStyle = pal.line;
      ctx.fillRect(padX, barTop, 4, barH);

      ctx.fillStyle = pal.cmp;
      ctx.font = `400 ${cmpSize}px ${fontFamily}`;
      for (const line of cmpLines) {
        ctx.fillText(line, padX + 32, y);
        y += cmpLh;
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
    PLAN_DEFS,
    getPlanDayChapters,
    formatChapterGroupLabel,
    computePlanDayNumber,
    generateVerseCardBlob
  };
})(window);
