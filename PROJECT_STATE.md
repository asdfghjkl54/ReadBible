# ReadBible 프로젝트 현황 및 이어하기 가이드 (`PROJECT_STATE.md`)

> 최종 업데이트: 2026-12-22 · Service Worker: `readbible-v4.4.0`  
> 다음 대화에서 이 파일을 먼저 읽고 바로 이어서 작업할 수 있도록 정리한 기준 문서입니다.

---

## 1. 프로젝트 개요 & 주소

- **워크스페이스**: `C:\Users\user\AI\ReadBible`
- **GitHub 저장소**: `https://github.com/asdfghjkl54/ReadBible.git` (`main` 브랜치 → GitHub Pages 자동 배포)
- **배포 주소**:
  - 공유용(일반): `https://asdfghjkl54.github.io/ReadBible/`
  - 관리자용: `https://asdfghjkl54.github.io/ReadBible/#admin` *(또는 `위젯 설정` 제목 / 오프라인 배지 5연타)*
  - 어린이 모드 바로가기: `https://asdfghjkl54.github.io/ReadBible/#kids`
- **Supabase 백엔드** (설정값은 `js/cloud-sync.js` 참조):
  - 프로젝트: `vhecmnzslekbytxmlgai.supabase.co` (`weather-widget` 프로젝트와 공유)
  - 테이블/RPC: `readbible_sync` (`get_readbible`, `upsert_readbible`), `readbible_catalog` (`upsert_readbible_catalog`, `delete_readbible_catalog`)
  - Storage 버킷: `readbible-bibles`
  - 관리자 인증 Edge Function: `functions/v1/admin-auth`

---

## 2. 현재 구축 완료된 기능 요약

### A. 성경 본문 & 역본 구성
- **공유용 역본 6종 (Supabase Storage → 기기 IndexedDB 영구 오프라인 캐시)**:
  1. `개역개정` (`bible-51392c8a.json`, 31,088절 — 64개 1장 1절 누락 복구 + EUC-KR `?` 오타 16건 수정 완료, 66/66권 검증)
  2. `ESV` (`esv-10d68.json`, 31,104절 — 중복 절 13건 정리 완료)
  3. `NIV` (`niv-12dfb.json`, 31,103절 — 백틱 아포스트로피 4,040건 정규화 완료)
  4. `히브리어 (구약)` (`hebrew-ot.json`, 23,145절, RTL 전용 스타일)
  5. `헬라어 TR (신약)` (`greek-tr-nt.json`, 7,957절)
  6. `헬라어 TR 분해 (신약)` (`greek-trparsed-nt.json`, 7,957절, 형태소·스트롱 태그 탭 풀이 지원)
- **로컬/관리자 전용 역본**:
  - `BibleApp/bibles/킹제임스흠정역.json` (31,219절) — Supabase 미업로드, `.gitignore` 제외, 관리자 모드/Scriptable 로컬 전용

### B. UI/UX & 스터디 기능 (`DESIGN.md` reboot 모노크롬 + Sapphire Beam)
- **브랜딩/아이콘**: Paper Gray(`#E5E7EB`) 위 Sapphire Beam **십자가(Cross)** 아이콘 (`icon.svg`, `icons/icon-180/192/512.png`, 헤더 워드마크, 말씀 카드 엠블럼)
- **로딩 화면**: 초기 placeholder 문구 제거 → 숨 쉬는 십자가 + `"책 펴는중." → ".." → "..."` 순수 CSS 애니메이션
- **두 역본 대조**: 상단 1탭 메인/대조 전환, 상하/좌우 전환, ⇄ 스왑, iPhone Dynamic Island Safe Area (`max(env(safe-area-inset-top), 59px)`)
- **서체 & 스크롤 포커스**: 리디바탕(`fonts/RIDIBatang.otf`), Apple New York, San Francisco, Inter + 사용자 폰트(`.otf/.ttf/.woff2`) IndexedDB 업로드, 실시간 속도·대비·세기 조절 드로어
- **통독·스터디 6대 기능**:
  1. **오늘의 통독 플랜** (`통독표` 상단): 1년 1독, 1년 구·신약 병행, 90일 신약 1독, 30일 시편·잠언 묵상
  2. **헬라어 `TR분해` Blue Letter Bible 스타일 행간 분해 뷰 + 원탭 한글 풀이** (100% 오프라인 한글 발음 음역·한글 문법 약어 카드·절별 4열 행간 분해표 시트 + BLB/BibleHub 사전·행간 직링크)
  3. **이 절 전체 역본 비교 팝업** (선택 독 `전체 비교` → `BibleEngine.getVerseTextForRange` 기반 전 역본 조회)
  4. **다중 책갈피 가름끈 3개**(구약·신약·설교/묵상) + **최근 본 장 10개 히스토리**
  5. **긴 장 절 바로 이동**(20절 이상 줄바꿈 칩 + 절 번호 직접 입력, 병합 절 대응) + **한 손 좌/우 스와이프 장 넘김**
  6. **말씀 이미지 카드 PNG 생성** (`1080×1350`, 여러 절 선택 시 절 번호·구분선·자동 폰트 축소 지원, iOS Web Share / PC 다운로드)
- **원어 단독 고대 양피지 사본 이스터에그**:
  - 대조 OFF 상태에서 히브리어(사해 사본 `Qumran Scroll`) / 헬라어(고대 사본 `Codex Vellum`) 단독 열람 시 자동 전환
  - 본문 상단 1탭 버튼(`사해 사본 / 고대 양피지 / 일반 배경`) 및 `Aa` 설정에서 배경 선택 가능, 양피지 전용 말씀 카드 팔레트 연동

### C. 어린이 모드 (`Kids/`, 1차 시범 완료)
- **규격 문서**: `Kids/docs/readbible-kids.md` (3레이어 모듈: `bg` 512px WebP + `char` 512px 투명 WebP + `prop` SVG, 단일 `1:1` 마스터, 성인 모드 0바이트 지연 로딩)
- **커리큘럼 참고**: `Kids/docs/하나바이블 교육과정(1-6) 교육체계도.pdf` (1~6과정 6년 체계)
- **1차 시범 생성 완료 에셋** (10개 전부 합계 **133.3 KB**):
  - 배경 2종: `bg_field.webp` (26.6KB), `bg_mount_sinai.webp` (16.7KB)
  - 인물 3종: `char_david_shepherd.webp` (30.0KB), `char_moses.webp` (31.5KB), `char_common_child.webp` (25.9KB, 폴백)
  - 소품 5종 (SVG): `prop_five_stones.svg`, `prop_two_tablets.svg`, `prop_ark.svg`, `prop_rainbow.svg`, `prop_lamb.svg`
- **시범 공과 7과** (`Kids/data/curriculum.json`): 천지창조, 노아(공용 폴백 시연), 무지개 언약, 모세, 십계명, 목동 다윗(시 23), 다윗과 골리앗(삼상 17)
- **어린이 모드 기능** (`js/kids-mode.js`): 반응형 3레이어 스테이지(`3:4` / `16:9`), 실제 성경 본문 자동 표시, 한국어 TTS `말씀 듣기 🔊`, `⭐ 칭찬 별` 저장, **`어린이 모드 이미지 관리`** 시트(브라우저 512px WebP + 자동 누끼 변환, IndexedDB 즉시 반영, `Kids/assets/`용 파일 다운로드, 3레이어 조합 테스트)

---

## 3. 반드시 지켜야 할 핵심 원칙

1. **공유 모드 vs 관리자 모드 격리**:
   - 공유용 URL에서는 `b.cloud === true` 역본만 표시(`getVisibleBibles()`), 로컬 전용(`custom:`) 역본 및 관리자 카드 절대 노출 금지.
   - `.gitignore`에 `BibleApp/bible.json`, `BibleApp/bibles/*.json`, `BibleApp/my_verses.json`, `Kids/masters/`, `Kids/docs/*.pdf` 유지 (저작권 성경·대용량 원본 Git 업로드 금지).
2. **성경 원문 충실 원칙 (어린이 모드 일러스트 고증)**:
   - 대중적 왜곡 대신 성경 본문·역사적 맥락에 충실하되 4~7세에 따뜻한 동화책 화풍 유지.
   - 예: 다윗은 듬직한 목동 청년(삼상 16:18, 17:34~36)이며 사울의 갑옷은 작아서가 아니라 **익숙하지 않아** 벗음(삼상 17:39), 노아의 방주는 `300×50×30` 직육면체 목조 방주(창 6:15), 요나는 `큰 물고기`(욘 1:17), 동방박사는 `집` 방문(마 2:11).
3. **어린이 모드 경량 원칙 (`Kids/docs/readbible-kids.md`)**:
   - 모든 에셋은 단일 `1:1` 정사각형 마스터(중앙 55~60% 안전 구역 + 사방 20~25% 블리드)로 1회 제작해 iPhone 세로·iPad 가로 공통 대응.
   - `Kids/assets/*`는 `sw.js`의 `APP_SHELL`에 넣지 않고 지연 로딩 유지 (성인 모드 0바이트).

---

## 4. 주요 파일 맵

```text
ReadBible/
├── index.html                  # 메인 PWA 진입점 (읽기·통독표·검색·내 기록·위젯·어린이 모드 + 시트)
├── css/styles.css              # DESIGN.md 테마 + 양피지 이스터에그 + 어린이 모드 스타일
├── manifest.json / sw.js       # PWA 매니페스트 & 오프라인 서비스워커 (v4.3.0)
├── icon.svg / icons/           # 십자가 앱 아이콘 (180, 192, 512px)
├── js/
│   ├── bible-engine.js         # 역본 인덱싱, 두 역본 정렬, 검색, 통독 통계
│   ├── storage.js              # PWA(IndexedDB v3: bibles/fonts/kids_assets) & Scriptable 통합 어댑터
│   ├── cloud-sync.js           # Supabase 동기화, 관리자 인증, 공유 역본 카탈로그
│   ├── study-tools.js          # 헬라어 TR 문법 파서, 4종 통독 플랜, Canvas 말씀 카드 생성기
│   ├── kids-mode.js            # 어린이 모드 3레이어 뷰어, TTS, 브라우저 WebP/누끼 이미지 관리자
│   └── app.js                  # 전체 앱 컨트롤러
├── scripts/
│   ├── build-scriptable-ui.js  # BibleApp/ui.html 단일 파일 빌드
│   ├── generate-icons.js       # 십자가 PNG 아이콘 생성기
│   └── serve.js                # 로컬 테스트 서버
├── BibleApp.js / BibleWidget.js / BibleApp/ui.html  # iOS Scriptable 앱 & 홈 위젯 (iCloud 동기화 완료)
└── Kids/
    ├── docs/                   # readbible-kids.md, 하나바이블 교육체계도 PDF (PDF는 Git 제외)
    ├── masters/{bg,char}/      # 1024px+ AI 원본 (Git 제외)
    ├── assets/{bg,char,prop}/  # 배포용 512px WebP & SVG (현재 133.3KB)
    ├── data/                   # curriculum.json, asset-registry.json
    └── scripts/build-kids-assets.py  # 원본 -> 자동 누끼 + 512px WebP + registry 일괄 빌드
```

---

## 5. 자주 쓰는 빌드·검증 명령어

```powershell
# 1. Kids 원본(Kids/masters/) -> 512px WebP/누끼 + asset-registry.json 갱신
python C:\Users\user\AI\ReadBible\Kids\scripts\build-kids-assets.py

# 2. Scriptable 단일 UI (BibleApp/ui.html) 다시 빌드
node C:\Users\user\AI\ReadBible\scripts\build-scriptable-ui.js

# 3. 십자가 PNG 앱 아이콘 재생성 (수정 시)
node C:\Users\user\AI\ReadBible\scripts\generate-icons.js

# 4. Windows 환경 Git 실행 시 safe.directory 옵션 사용
git -C C:\Users\user\AI\ReadBible -c safe.directory=C:/Users/user/AI/ReadBible status
```

---

## 6. 다음 세션 추천 작업 로드맵

1. **어린이 모드 1차 MVP 에셋 확충** (`readbible-kids.md` 목표치 달성):
   - 배경 6장 추가 (갈릴리 호수, 예루살렘 성전, 밤하늘, 바다/폭풍, 왕궁, 실내 → 총 8장)
   - 핵심 인물 7~12명 추가 (예수님, 노아, 아브라함, 요셉, 다니엘, 요나, 에스더, 바울 + 공용 왕/선지자/제자/천사)
   - SVG 소품 20종 추가 (오병이어, 십자가, 등불, 면류관, 나팔, 큰 물고기, 사자, 별, 성막 등 → 총 25종)
2. **하나바이블 1과정(48과) 전체 커리큘럼 입력**:
   - `하나바이블 교육과정(1-6) 교육체계도.pdf`의 1~48과 + 절기공과를 `Kids/data/curriculum.json`에 전부 반영하고 3레이어 태그 매핑.
3. **어린이 모드 사용성 고도화 (선택)**:
   - 커스텀 업로드 이미지를 Supabase Storage(`kids-assets`)에도 공유 배포하는 관리자 기능 연결
   - Scriptable `file://` 환경에서도 어린이 모드가 동작하도록 `build-scriptable-ui.js`에 `curriculum.json`/`asset-registry.json` 인라인 옵션 추가
   - 한 절씩 크게 넘겨 보기 카드 모드 + 쉬운 한글 요약/퀴즈 1문항 추가
