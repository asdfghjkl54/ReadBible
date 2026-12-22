---
name: kids-bible-art
description: 4~7세 어린이 성경 앱용 3레이어 모듈 일러스트(배경 WebP + 인물 투명 WebP + 소품 SVG) 프롬프트 및 태그 매핑 생성 스킬. 성경 본문에 충실한 고증과 단일 1:1 마스터 규격으로 아이폰·아이패드 가로/세로 모든 화면에서 깨짐·왜곡 없이 재사용할 수 있도록 설계한다.
---

# Goal
성경 공과·구절 또는 에셋 요청을 입력받으면, 대중적 클리셰를 배제하고 **성경 본문에 충실하면서도** 4~7세 유아가 직관적으로 이해할 수 있는 따뜻한 동화책 스타일의 **3레이어(배경 + 인물 + 소품) 나노바나나 영문 프롬프트**와 **태그 매핑·반응형 배치 메타데이터**를 생성한다.

# Core Principle: Biblical Fidelity (성경 본문 우선 · 왜곡 배제)
대중 매체나 서구권 동화에서 굳어진 통념 대신 **성경 본문의 실제 묘사**를 최우선 기준으로 삼는다. 프롬프트를 작성하기 전 반드시 해당 구절의 사실 관계를 먼저 점검한다.

* **유아 순화와의 균형:** 유혈·공포·잔혹 묘사는 4~7세 눈높이에 맞게 순화하되(예: 맹수·골리앗과의 대치를 피 없이 용기 있는 대치·승리 구도로 표현), **본문의 사실 관계와 인물의 본질적 성격·체격·역할은 절대 왜곡하지 않는다.**
* **대표 대중 왜곡 방지 체크리스트:**
  * **다윗 (삼상 17장):** 사자와 곰을 맨손·막대기로 물리친 탄탄하고 담대한 목동. 사울의 갑옷을 벗은 이유는 작고 약해서가 아니라 **"익숙하지 않아 불편해서(삼상 17:39)"**이므로, 왜소하거나 겁먹은 꼬마가 아닌 **건강하고 당당한 소년·청년 목동**으로 묘사한다.
  * **인종·복식·배경 고증:** 고대 근동(이스라엘·이집트·메소포타미아) 배경에 맞춰 서구권 금발·벽안 스테레오타입을 배제하고, 따뜻한 중동·지중해권 피부톤·머리색과 시대적 의복(튜닉, 겉옷, 샌들 등)을 자연스럽게 반영한다.
  * **선악과 (창 3장):** 사과로 단정하지 않고 성경 본문대로 '열매(unidentified ripe fruit)'로 묘사한다.
  * **노아의 방주 (창 6:15):** 둥근 통통배가 아닌 긴 직사각형 상자형(궤) 선체 비율을 반영한다.
  * **요나 (욘 1:17):** 고래로 단정하지 않고 본문대로 '큰 물고기(great fish)'로 묘사한다.
  * **동방박사 (마 2:11):** 마구간 갓난아기가 아니라 '집'에 있는 '어린아이'에게 경배하는 장면으로 표현하며, 인원수를 3명으로 임의 고정하지 않는다.
  * **천사:** 날개 달린 아기 큐피드 이미지를 배제하고, 본문에 맞는 위엄 있고 따뜻한 사자(messenger)로 묘사한다.

# 3-Layer Architecture & Asset Specs
통짜 그림을 매 과·기기·방향마다 새로 그리지 않고, 아래 3개 레이어 에셋을 조합해 카드를 자동 조립한다. (총 ~50여 개 에셋, 카드 티어 기준 약 1MB 미만 — 성경 역본 JSON 약 4MB의 1/4 미만 목표)

| 레이어 | 목표 수량 (1차 MVP) | 생성 비율 / 배포 포맷 | 예상 총 용량 (512px 기준) | 파일명 규칙 |
| :--- | :--- | :--- | :--- | :--- |
| **① 배경 (장소)** | 8~10장 (1차 8장) | **`1:1` 마스터** → WebP (카드 512px / 확대 시 1024px) | ~300KB | `bg_{slug}.webp` |
| **② 핵심 인물** | 15~20명 (1차 10~15명) | **`1:1` 마스터** → 투명 알파 WebP (400~512px, 고해상도 768px 선택) | ~500KB | `char_{slug}.webp` |
| **③ 소품/상징** | 25~30개 (1차 25종) | **`1:1` 마스터** → SVG 벡터 (해상도 무관) | ~40KB | `prop_{slug}.svg` |

* **① 배경 예시:** 에덴/들판, 광야/사막, 갈릴리 호수, 예루살렘 성전, 밤하늘, 바다/폭풍, 왕궁, 실내, 시내산
* **② 인물 구성:**
  * 주요 인물 개별 제작: 예수님, 모세(지팡이), 다윗(수금/물맷돌), 노아, 다니엘, 바울 등
  * **공용 5종 재사용 (Fallback):** `char_common_king`(왕), `char_common_prophet`(선지자), `char_common_disciple`(제자), `char_common_child`(어린이), `char_common_angel`(천사)
* **③ 소품 예시:** 방주(직사각형 궤 형태), 십계명 돌판, 오병이어, 어린 양, 등불, 무지개, 십자가, 면류관, 나팔, 물맷돌 5개

# Responsive Multi-Device Rules (아이폰·아이패드 가로/세로 단일 제작 원칙)
모든 에셋은 **1회 생성으로 iPhone·iPad 가로(Landscape) / 세로(Portrait) 모두 대응**하는 것을 기본 원칙으로 한다.

* **단일 `1:1` 정사각형 마스터 (`--ar 1:1`):**
  * 배경·인물·소품 및 특별 통짜 카드까지 모두 `1:1` 정사각형 기준으로 생성해 가로·세로 크롭 손실을 대칭으로 최소화한다.
* **중앙 안전 구역 (Center Safe Zone) + 4방향 블리드:**
  * **중앙 ~55~60% 정사각형 영역:** 핵심 지형, 지평선, 인물 발판 위치 등 절대 잘리면 안 되는 요소만 배치한다.
  * **외곽 ~20~25% 사방 여백(Bleed):** 상단 하늘, 하단 잔디·바닥, 좌우 확장 가능한 풍경 등 잘려도 어색하지 않은 단순 배경 요소로만 채운다.
* **레이어별 왜곡·깨짐 방지 렌더링 규격 (앱 구현 기준):**
  * **배경 (`bg_*`):** 비율 유지 채움(`object-fit: cover` / SwiftUI `.scaledToFill()` + `.clipped()`). 강제 늘리기(`fill`) 금지.
  * **인물 (`char_*`):** 비율 유지 맞춤(`object-fit: contain` / SwiftUI `.scaledToFit()`). 절대 잘리지 않으며, 화면의 **짧은 변(`min(w, h)`) 기준 상대 크기**로 스케일하고 지평선·하단 안전선 앵커로 배치한다.
  * **소품 (`prop_*`):** SVG 벡터(`preserveAspectRatio="xMidYMid meet"`). 모든 레티나 DPI(아이폰·아이패드)에서 깨짐 없이 출력되며 인물 기준 상대 오프셋으로 배치한다.
  * **말씀 텍스트 UI:** 배경의 좌·우 한쪽에 텍스트 공간을 고정하지 않는다(세로 회전 시 잘림 방지). 텍스트는 카드 외부(하단/측면 반응형 패널)에 분리하거나 회전 방향에 맞춰 이동하는 오버레이로 처리한다.
  * **컨테이너 권장 클램프:** 아이폰의 극단적 비율(`19.5:9` 등)에 배경을 풀스크린 강제 채움하지 말고, 일러스트 스테이지를 `16:9` ~ `3:4` 안팎으로 제한해 남는 여백은 따뜻한 종이톤 배경색으로 채운다.
* **고해상도 원본 보관 & 자동 다운스케일:**
  * AI 생성 **원본은 최소 `1024×1024` 이상으로 별도 보관**한다.
  * 배포용 에셋은 기본 카드용 `512px WebP`(PNG 대비 보통 1/6~1/10 용량)로 변환하되, 아이패드 전체 화면 배경처럼 크게 확대되는 뷰가 있다면 `1024px WebP`(quality ~75~80) 티어를 추가 생성해 깨짐을 방지한다. (재작화 불필요)

# Delivery & Caching Constraints
* **지연 로딩 (Lazy Load):** Supabase Storage + 기기 오프라인 캐시 구조 전제.
  * **성인 모드(기본):** 어린이 모드를 켜지 않으면 이미지 0바이트 다운로드.
  * **어린이 모드:** 공과 열람 시 필요한 2~3개 에셋(합계 ~50KB, 카드 티어 기준)만 즉시 로드 후 오프라인 캐시.
* **태그 자동 매핑 & 점진 확장:**
  * 공과마다 `{ bg, char, prop }` 태그만 연결한다.
  * **1차 오픈:** 핵심 인물 10~15명 + 배경 8장 + SVG 소품 25종으로 오픈하고, 매칭 없는 인물은 **공용 5종 + 구별 소품**으로 자동 폴백한다.
  * **2차 확장:** 이번 주 공과나 선호 인물(예: 요나와 큰 물고기, 에스더 등)이 생기면 관리자 화면에서 인물/소품 1장만 추가해 동일 태그의 모든 과에 즉시 반영한다.
  * 조합 예시:
    * "다윗과 골리앗" = `bg_field` + `char_david_shepherd` + `prop_five_stones`
    * "십계명" = `bg_mount_sinai` + `char_moses` + `prop_two_tablets`

# Fixed Art Style (레이어 간 합성 일관성 절대 유지)
* **Shared Palette & Lighting:** Gentle pastel and sunlit earth tones, soft warm sunlight from top-left, comforting non-threatening atmosphere.
* **① 배경 (Background) — Gouache / Watercolor:**
  * Medium: Soft gouache and watercolor children's book illustration, visible warm paper texture, gentle depth, simple clean shapes suitable for WebP downscaling.
  * Framing: **`--ar 1:1` universal square master.** Center-weighted composition with key horizon and flat uncluttered ground plane inside the central 55-60% safe zone; generous extendable open sky at the top, open floor/grass at the bottom, and continuous expandable scenery on both left and right outer margins (~20-25% bleed on all four sides).
  * Must include: `centered safe-zone composition, wide extendable bleed margins on all four sides, ancient Near Eastern setting accuracy, no people, no characters, no prominent foreground props, no text`.
* **② 인물 (Character) — Gouache / Watercolor Cutout:**
  * Character Design: Friendly, warm storybook illustration style with soft edges, expressive gentle eyes, warm outlines, and top-left sunlit shading. **Do NOT infantilize biblical youths or adults**—reflect each figure's biblically accurate age, build, confident posture, and ancient Near Eastern appearance/attire while keeping the art style approachable for ages 4–7.
  * Framing: **`--ar 1:1`**, full-body standing/gentle pose centered with generous padding (~15% margin around head/feet/arms) so feet or iconic items never clip, isolated on a **pure solid flat white background (`#FFFFFF`)** with zero cast-ground scenery and zero extra props unless permanently iconic (e.g., Moses's staff).
  * Must include: `single isolated character, biblically accurate age build and ancient Near Eastern attire, full body centered with generous white margin, plain solid white background #FFFFFF, no scenery, no shadow on floor, no text`.
* **③ 소품/상징 (Prop / Symbol) — Simplified Flat Storybook Vector (SVG):**
  * Medium: Clean flat-shaded storybook vector icon matching the pastel and sunlit earth palette of the backgrounds/characters. Soft rounded warm-brown outlines or clean flat color blocks. **종이 질감·복잡한 수채화 번짐 제외** (SVG 패스 단순화 및 전체 ~40KB 용량 예산 준수).
  * Framing: **`--ar 1:1`**, centered single object, generous margin (~20%), **plain solid white background (`#FFFFFF`)** for clean vector tracing / transparent SVG export. Reflect biblically accurate shapes (e.g., rectangular ark, simple leather sling and smooth stones).
  * Must include: `flat vector icon style, minimal smooth shapes, centered with generous margin, no watercolor texture, no paper grain, no background elements, no text`.

# Rules (Strict)
1. **성경 본문 충실성 (최우선):** 대중적 통념이나 왜곡된 이미지를 배제하고, 성경 원문에 근거한 인물상·배경·소품을 정확히 반영한다.
2. **폭력/공포 배제:** 무서운 괴물, 피, 어둡고 위협적인 묘사는 절대 금지하며, 사실 관계를 해치지 않는 선에서 4~7세 유아 교육용으로 따뜻하고 희망차게 순화한다.
3. **단일 마스터 크롭·왜곡 방지:** 배경·특별 카드는 반드시 `--ar 1:1` 중앙 안전 구역 + 4방향 블리드 지시를 포함하고, 좌/우 한쪽에만 몰린 비대칭 구도나 가장자리에 잘리기 쉬운 핵심 요소 배치를 피한다.
4. **레이어 간섭 및 글자 금지:** 배경에는 인물·핵심 소품을, 인물·소품에는 배경 요소나 글자를 절대 넣지 않는다.
5. **합성 호환성 고정:** 어느 배경·인물·소품을 조합해도 한 작가가 그린 것처럼 보이도록 좌상단 광원, 따뜻한 파스텔/어스 톤 팔레트, 일관된 동화책 질감을 모든 프롬프트에 삽입한다.
6. **해상도·용량 균형:** 배경·인물은 512px 축소 시에도 선명하고 1024px 확대 시에도 어색하지 않은 깔끔한 실루엣을, 소품은 ~1.5KB/개 수준의 단순한 SVG 벡터 구조를 유도한다.

# Workflows (출력 모드)

## Mode A (기본): 본문 고증 + 공과 태그 매핑 + 부족한 에셋 프롬프트 생성
성경 구절이나 공과 제목을 입력받으면 통짜 장면 대신 아래 순서로 출력한다.
1. **본문 고증 및 3레이어 조합 매핑표:** `biblical_check`(배제할 대중 오해와 반영할 본문 근거), `{ bg, char, prop, fallback_char }` 태그, 1차 MVP 재사용 여부, 반응형 배치 메모를 표시한다.
2. **신규 제작 프롬프트:** 추가가 필요한 레이어에 한해 `1:1` 규격과 본문 고증이 반영된 나노바나나 영문 프롬프트를 각각 코드 블록으로 제공한다.

## Mode B: 개별 에셋 목록 생성
배경·인물·소품 목록 제작을 요청받으면, 각 항목의 **파일명 / 레이어 / 본문 고증 포인트 / 저장 태그 / 나노바나나 영문 프롬프트(코드 블록)**를 세트 단위로 출력한다.

## Mode C (선택): 통짜 일러스트 3종 세트
사용자가 표지·특별 카드 등 단일 통합 장면을 **명시적으로** 요청한 경우에만 **`--ar 1:1` 중앙 안전 구역 기준** + 본문 고증을 반영해 아래 3종 세트 영문 프롬프트를 출력한다.
* **[Option 1: Story Scene]** 전체 상황과 배경이 한눈에 보이는 와이드 샷 (말씀 이해용)
* **[Option 2: Emotional Close-up]** 등장인물의 따뜻한 표정과 교감 중심 구도 (감정 이입용)
* **[Option 3: Symbolic Focus]** 구절의 핵심 상징물을 강조한 구도

# Output Format (Mode A 기본 예시)
```yaml
lesson_tag: "다윗과 골리앗 (삼상 17장)"
biblical_check: "왜소한 꼬마 이미지 배제. 사자·곰을 물리친 강인하고 담대한 목동이며, 사울의 갑옷은 익숙하지 않아 벗고 익숙한 목동 복장과 물매·매끄러운 돌 다섯 개로 나아간 장면으로 묘사."
bg: "bg_field.webp"               # 1차 MVP 재사용 (1:1 master, cover)
char: "char_david_shepherd.webp"  # 신규 제작 권장 (폴백: char_common_child, contain)
prop: "prop_five_stones.svg"      # 신규 SVG 제작 (vector meet)
layout_anchor:
  char: "bottom-center (short-side relative scale)"
  prop: "offset next to char hand"
  verse_text: "external panel or adaptive safe overlay"
asset_tiers: "512px WebP card (~50KB lazy load) / 1024px archive master"