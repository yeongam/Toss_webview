# Desk Dashboard

7인치 세로형 태블릿(**토스 프론트 · LineageOS 13**, 800×1280)에 최적화한 다크 모노크롬 **Liquid Glass 데스크 대시보드**입니다.
iOS 26 감성의 딥 옵시디언 차콜(`#0b0c0f`) 바탕 위에 부드러운 실버·펄 화이트 오브가 천천히 떠다니고, 모든 카드는 `backdrop-filter: blur(22px)` 유리 질감으로 구성됩니다. 빌드 도구·프레임워크·의존성이 전혀 없는 정적 사이트(HTML + CSS + Vanilla JS)라서 GitHub Pages에 그대로 올려 바로 쓸 수 있습니다.

**라이브 데모 → <https://yeongam.github.io/Toss_webview/>**

> 데모에는 정제된 **샘플 데이터**만 들어 있고, 화면에는 `SAMPLE` 배지가 표시됩니다. 개인 일정·사용량은 저장소에 넣지 않고, 각 기기에서 개인 JSON 주소를 연결해 불러옵니다. → [개인정보 분리 구조](#개인정보-분리-구조-샘플-데이터--개인-데이터)

| 플립 클록 · USAGE · AI · UPCOMING · 티커 | 인라인 휠 타이머 (카드 탭) | 타이머 실행 중 | 데이터 연결 |
| --- | --- | --- | --- |
| ![flip](docs/preview-flip.png) | ![timer](docs/preview-timer.png) | ![timer running](docs/preview-timer-running.png) | ![data connection](docs/preview-data.png) |

| 주식 상세 모달 |
| --- |
| ![stock](docs/preview-stock.png) |

> **공개 저장소 주의** — GitHub Pages(Free)는 공개됩니다. 이 저장소의 공개 파일에는 전화번호·이메일·주소·계정 ID·주문번호·토큰·API 키 같은 개인 정보를 절대 커밋하지 마세요. `agenda.json` / `status.json`에는 샘플 값만 두고, 개인 값은 기기별 URL로 불러옵니다.

---

## 주요 기능

| 카드 | 기능 |
| --- | --- |
| **3D 플립 시계** | 4겹 스플릿플랩 구조의 3D Flip Clock. 숫자가 바뀔 때만 `flapFold` / `flapUnfold`가 돌고, `animationend`(+620ms 폴백)에서 정리됩니다. 초 배지(`:52`)는 매초 가벼운 마이크로 플립. |
| **인라인 휠 타이머** | 시계 카드를 탭하면 같은 카드가 제자리에서 3D로 뒤집혀 `MIN 00–99` / `SEC 00–59` scroll-snap 드럼 휠 타이머로 전환됩니다. `Start` / `Pause` / `Resume` / `Stop`, tabular 카운트다운 + 진행 바, 완료 차임. |
| **날씨 (부천시 / 현위치)** | Open-Meteo(API 키 불필요). 기본은 부천시(`37.5034, 126.7660`)이며 도시 이름을 탭하면 Geolocation 권한으로 현위치 날씨로 전환. WMO 한글 상태·체감 온도·주간 최저/최고 범위 바·낮/밤 글래스 아이콘, 15분 자동 갱신. |
| **YouTube 대기 카드** | 기본은 YouTube 열기 대기 상태. `window.DeskMediaBridge.update(payload)` 훅으로 Android WebView 래퍼의 `NotificationListenerService`가 실시간 재생 정보를 밀어 넣습니다. |
| **USAGE · AI** | `status.json`을 읽어 **OpenAI API**(`balanceUsd / maxUsd` 실버-화이트 바)와 **Claude**(세션 `percentUsed` 쿨 펄 바 + 주간 % + 크레딧) 두 줄 게이지를 표시합니다. **1분마다** `cache: 'no-store'`로 폴링합니다. |
| **UPCOMING · 알림** | `agenda.json`을 5분마다 읽어 가장 가까운 2개만 `D-1` 배지 + 제목 + 날짜 한 줄씩 표시하고 나머지는 `+N` 배지로 요약합니다. 탭하면 전체 일정 모달(항목별 `질문 복사`, 단건 상세, 데이터 연결). |
| **주식 티커** | 슬림 가로 필(`종목명  현재가  등락률%`)이 무한 마퀴로 자동 스크롤(~40 px/s). 스와이프/드래그, 휠, 호버 시 1.5초 일시정지 후 재개. 상세 모달에 스파크라인 차트·전일 종가·당일 범위·1개월 최저/최고. GitHub Actions가 30분마다 `stocks.json` 자동 갱신. |
| **유틸리티 바** | 우상단 `⚙ 데이터 연결` · 배경 무드 3종(모노크롬 실버 / 다크 티타늄 / 딥 오로라) · 야간 톤다운(01:00–07:00 KST 자동) · 화면 켜짐 유지(Wake Lock) · 전체화면. |
| **PWA** | `manifest.json`(fullscreen, portrait) + 서비스 워커(`sw.js`, 정적 셸 캐시 우선 · 동적 데이터 네트워크 우선). |

---

## 화면 구성

한 화면 고정(제로 스크롤) 레이아웃입니다. `.shell`은 `height: 100dvh; overflow: hidden`에 섹션별 flex 비율(`top-row 37 / media 19 / usage 14.5 / agenda 14.5 / ticker 8.5`)을 쓰고, 내부 글자·여백은 `clamp()`로 유동 조절해 **800×1280(토스 프론트)** 은 물론 **412×915 · 390×844** 같은 모바일 세로 화면에서도 세로 스크롤·클리핑 없이(`scrollHeight == innerHeight`) 한 화면에 들어옵니다.

1. **상단 좌측 — 플립 클록 카드 (3D 스플릿플랩 · 인라인 타이머)**
   - 단일 스타일 **3D Split-Flap Flip Clock**: 시·분 각 타일이 4겹 스플릿플랩 구조(`static-top`=다음 값, `static-bottom`=현재 값, `flap-top`이 `rotateX(0 → -90deg)`로 접히며 어두워지고, `flap-bottom`이 `90 → 0deg`로 펼쳐져 새 아래 절반을 덮음)로 숫자가 바뀔 때만 애니메이션이 돌고 `animationend`(+620ms 폴백 타이머)에서 정리됩니다. `.flap`은 `transform` / `will-change: transform` / `backface-visibility: hidden`으로 GPU 합성됩니다.
   - 작은 초 배지(`:42`)는 매초 가벼운 마이크로 플립(`secFlip`).
   - 카드 탭 → 같은 카드가 제자리에서 3D로 뒤집혀 **인라인 타이머 모드**로 전환됩니다(별도 앱/페이지 없음).
     - 상단: iOS 스타일 **scroll-snap 드럼 휠**(`MIN 00–99`, `SEC 00–59`, 터치·마우스 휠 스크롤, 중앙 하이라이트 밴드).
     - 하단: 유리 **`Start` / `Pause`(일시정지 시 `Resume`)** 와 **`Stop`(리셋)** 버튼, 우상단 `시계 ↩` 필로 언제든 시계로 복귀.
     - 실행 중: 휠이 크로스페이드로 사라지고 **큰 tabular 카운트다운(`MM:SS`) + 얇은 진행 바**가 표시되며 `Pause`/`Stop`은 그대로 사용 가능. 시계로 돌아가도 타이머는 계속 돌고 카드 우상단에 `TIMER mm:ss` 힌트가 표시됩니다.
     - `00:00` 도달 시 Web Audio 3음 차임(차단 환경에서도 안전), 카드 완료 펄스, `Reset` / `시계` 선택지, 종료 토스트.
     - 마지막 프리셋(분·초)만 `localStorage`(`desk.timerPreset`)에 저장.
2. **상단 우측 — 날씨 카드** (Open-Meteo, API 키 불필요)
   - 기본 위치: **부천시** `lat=37.5034, lon=126.7660`
   - 도시 이름 옆 화살표를 탭하면 브라우저 Geolocation 권한을 요청해 현재 위치 날씨로 전환합니다(권한 거부·실패 시 부천시 유지). 위치가 바뀌면 `↺ 부천시` 버튼이 나타납니다.
   - WMO 코드 기반 한글 상태 + 체감 온도, 주간 최저~최고 범위 바와 현재 위치 도트, 낮/밤 구분 프로스티드 3D 글래스 SVG 아이콘(맑음·부분 흐림·흐림·안개·비·눈·뇌우).
   - 15분마다 자동 갱신, 오프라인 시 마지막 캐시(`desk.weather.v1`) 표시.
3. **중단 — 미디어 플레이어 카드 (`YOUTUBE`)**
   - 기본 상태: 모노크롬 글래스 오브 커버, 트랙 정보, 진행 바·타임스탬프, 이전/재생/다음 버튼.
   - 카드(커버·제목·배지) 탭 → YouTube 열기(Android에서는 YouTube 앱 intent 시도).
   - 우하단 `i` 버튼 → 네이티브 브리지 연결 방법 안내 드로어(카드 위에 오버레이로 펼쳐져 레이아웃을 밀지 않음).
   - `window.DeskMediaBridge.update(payload)` 훅으로 Android WebView 래퍼의 `NotificationListenerService`가 실시간 재생 정보를 밀어 넣을 수 있습니다.
4. **중단 — `USAGE · AI` 카드 (2줄 가로 게이지)**
   - `status.json`을 로드 시 + **1분마다**(`cache: 'no-store'`) 읽어 **OpenAI API** / **Claude** 두 줄의 넓은 가로 게이지를 표시합니다.
   - OpenAI: `balanceUsd / maxUsd` 비율의 실버-화이트 유리 바 + `$10.00`, 하위에 `note`(샘플은 `Sample data`).
   - Claude: 세션 `percentUsed` 비율의 쿨 펄 바(작아도 최소 8px 슬리버 보장) + `18%`, 하위에 `세션 18% · 주간 42%`, 작은 크레딧 `$15.00`. 값이 `null`이면 가짜 수치 없이 `—` + `세션 확인 중` + 은은한 shimmer 바로 폴백합니다.
   - 헤더 우측 배지는 `SAMPLE · 12.25 03:00`(샘플) 또는 `LIVE · 12.25 03:00`(개인 URL 연결 / `sample: false`). 카드 탭 → 상세 모달(마지막 업데이트, 항목별 수치, **데이터 연결** 버튼).
   - **폴링 주기 안내**: 화면은 가벼운 정적 JSON만 읽으므로 **1분마다** 폴링해도 부담이 없습니다. 다만 `status.json`을 자동 생성하는 상위 스크립트(예: 크론/스케줄러)는 계정 위험을 낮추기 위해 **보수적인 6시간 주기**로 스냅샷을 갱신하는 것을 권장합니다. (브라우저 1분 폴링 × 스냅샷 6시간 갱신)
5. **중단 — 컴팩트 `UPCOMING · 알림` / `BUDDY SYNC` (2줄)**
   - `agenda.json`을 로드 시 + 5분마다(`cache: 'no-store'`) 읽어 **가장 가까운 2개**만 한 줄씩(`D-1` 배지 + 제목 + `12.27` 날짜) 표시합니다.
   - `BUDDY SYNC` 필에 `SAMPLE` / `LIVE` 태그와 나머지 개수 `+N` 배지. 카드 또는 필을 탭하면 **전체 일정 모달**(모든 항목 + 날짜·상세, 항목별 `질문 복사` 1탭 버튼, 항목 탭 → 단건 상세 모달, 하단 `피클에 보낼 질문 복사` · **데이터 연결**).
   - 각 일정에 `prompt`가 있으면 `질문 복사`가 그 문장을 복사하고, 없으면 `"제목" 관련해서 지금 챙겨야 할 것 다시 한번 정리해 줘`를 복사합니다.
6. **최하단 — 주식 티커 (`TICKER · 10`) — 슬림 가로 필**
   - 각 종목은 **한 줄 가로 필**(`종목명(또는 심볼)  현재가  등락률%`, 약 43px)로 미니 스파크라인 없이 간결하게 표시합니다. 상세 모달에는 큰 스파크라인 차트·전일 종가·당일 범위·1개월 최저/최고·바로가기가 그대로 유지됩니다.
   - 스와이프/드래그 + `scrollLeft` + `requestAnimationFrame` 자동 스크롤(~40 px/s) 무한 마퀴, 6px 초과 드래그 시 모달 미오픈, 호버/드래그/휠 후 1.5초 정지 후 재개.
   - **iOS Safari 서브픽셀 대응**: 프레임마다 소수점 `scrollLeft`를 쓰면 WebKit이 정수로 잘라 값이 멈추므로, 부동소수 누적기(`ticker.pos`)에 속도를 누적하고 정수로 반올림한 목표값만 `scrollLeft`에 씁니다.
7. **우상단 유틸리티 바**: `⚙ 데이터 연결` · `배경 무드` · `야간 디밍(🌙)` · `화면 켜짐 유지(Wake Lock)` · `전체화면(⛶)`.
   - 데이터 연결: 개인 `agenda.json` / `status.json` URL을 이 기기에만 저장(→ [개인정보 분리 구조](#개인정보-분리-구조-샘플-데이터--개인-데이터)).
   - 배경 무드: `silver`(모노크롬 실버, 기본) → `titanium`(다크 티타늄: 더 깊은 무광 차콜 + 은은한 슬레이트 글로우) → `aurora`(딥 오로라: 딥 스틸-블루/펄 쿨 글로우) 순환, `localStorage`(`desk.theme`) 저장 + 토스트.
   - 야간 디밍: **01:00–07:00 KST 자동 활성**(`data-night="true"` → 오브 밝기 50%, 부드러운 딤 셰이드). 달 버튼으로 `auto → on → off` 수동 덮어쓰기(`desk.night` 저장).
   - Wake Lock: 첫 터치 시 자동 획득, 버튼으로 해제/재활성. 전체화면은 Fullscreen API.

---

## 개인정보 분리 구조 (샘플 데이터 ↔ 개인 데이터)

이 저장소는 **공개 템플릿**입니다. 공개 저장소에는 누구나 봐도 괜찮은 **샘플 데이터만** 두고, 실제 개인 일정과 사용량은 **각 기기의 브라우저가 외부 JSON 주소에서 직접 읽어 오도록** 분리했습니다.

### 기본 동작

- 저장소의 `agenda.json` / `status.json`은 `"sample": true`가 붙은 정제된 샘플입니다(일정 3개, OpenAI `$10.00`, Claude `18% · 주간 42% · $15.00`).
- 앱은 **`sample: true`이고 개인 URL이 연결되지 않았을 때** `SAMPLE` 배지(USAGE·AI 헤더 스탬프, BUDDY SYNC 필 태그, 상세 모달 필)를 표시합니다.
- **개인 URL을 연결**해 그 URL의 JSON을 읽거나, JSON에 `sample: false`(또는 `sample` 없음)가 오면 배지가 `LIVE`로 바뀝니다.
- 개인 URL은 기기별 `localStorage`에만 저장됩니다.
  - `desk.agendaUrl` → `agenda.json` 대체 URL
  - `desk.statusUrl` → `status.json` 대체 URL
- 데이터 우선순위: 설정된 **개인 URL**(`cache: 'no-store'`, `credentials: 'omit'`) → 실패(404 · CORS · JSON 오류) 시 **토스트로 알리고 저장소의 샘플 데이터로 자동 폴백** → 샘플마저 실패하면 `OFFLINE`/`불러오지 못했어요` 표시. 페이지는 절대 멈추지 않습니다.
- 개인 URL을 한 번만 설정하면 `agenda.json`은 5분마다, `status.json`은 1분마다 다시 읽습니다. Gist 내용을 고치면 대시보드가 자동으로 따라갑니다.
- localStorage는 **브라우저·기기·프로필별로 따로** 저장되며 서버로 전송되지 않습니다. 브라우저 데이터를 지우면 개인 URL도 함께 지워지고 샘플 화면으로 돌아갑니다.

### 원탭 세팅 링크 (`?agenda=…&status=…`)

한 번만 주소를 열어 주면 끝나는 링크도 지원합니다.

```text
https://yeongam.github.io/Toss_webview/?agenda=<agenda.json Raw URL>&status=<status.json Raw URL>
```

- 링크를 열면 두 URL을 `localStorage`에 저장하고, **`history.replaceState`로 주소창에서 `agenda` / `status` 쿼리 파라미터를 즉시 제거**합니다. 다른 쿼리 파라미터(`utm_source` 등)는 그대로 유지됩니다.
- `https://yeongam.github.io/Toss_webview/?resetData=1` → 저장된 개인 URL을 지우고 샘플 데이터로 되돌립니다.
- URL에 `&`, `?` 같은 문자가 있으면 `encodeURIComponent`로 인코딩해서 넣으세요. `http(s)` 주소만 허용됩니다(`javascript:` 등은 거부).
- 한계: 이 링크 자체에는 Secret Gist Raw URL이 들어 있으므로, 링크를 남에게 공유하거나 스크린샷·채팅·히스토리에 남기지 마세요. (기기 한 대에서 한 번만 열면 주소창에서는 자동으로 사라집니다.)

### Secret Gist의 보안 한계 — 꼭 읽어 주세요

- GitHub **Secret Gist**는 "비밀번호로 잠긴 문서"가 아니라 **목록에만 안 뜨는(unlisted) 링크 공유 문서**입니다. **Raw URL을 아는 사람은 로그인 없이 누구나 읽을 수 있습니다.** URL이 브라우저 기록·스크린샷·메신저·로그에 남으면 그대로 노출됩니다.
- **Public Gist**는 검색과 공개 목록에도 노출됩니다. 절대 쓰지 마세요.
- 따라서 개인 URL로 넘기는 JSON에는 **이메일·전화번호·계정 ID·비밀번호·주문번호·결제 정보·API 키·토큰·주민번호 같은 민감한 정보를 절대 넣지 마세요.** 짧고 일반적인 일정 제목, 공개돼도 괜찮은 숫자(잔액·사용률 등)만 넣습니다.
- 더 강한 보호가 필요하면 Secret Gist 대신 **인증이 붙은 자체 엔드포인트**(예: Cloudflare Worker/KV에 토큰 또는 서명된 URL로 응답)를 사용하고, 그 주소만 기기에 연결하세요.

---

## 직접 세팅하기

### 방법 A — Fork 없이 바로 쓰기 (가장 간단)

데모 주소를 그대로 쓰면서 내 데이터만 내 기기에 연결합니다.

1. GitHub에서 **Secret Gist**를 하나 만듭니다(<https://gist.github.com>). 파일 두 개를 추가하고 각각 이름을 **`agenda.json`**, **`status.json`**으로 합니다.
   - `examples/agenda.example.json`, `examples/status.example.json`을 복사해 값만 바꾸면 됩니다.
   - 개인 데이터로 표시하려면 `"sample": false`로 두거나 `sample` 필드를 삭제하세요 (지우지 않으면 `SAMPLE` 배지가 유지됩니다).
2. 각 파일에서 **Raw** 버튼을 눌러 Raw URL을 복사합니다.
   - 최신 내용을 계속 받으려면 커밋 SHA가 붙지 않은 `https://gist.githubusercontent.com/<user>/<gist-id>/raw/agenda.json` 형식을 쓰세요.
   - Gist를 수정하면 같은 Raw URL 내용이 갱신됩니다.
3. <https://yeongam.github.io/Toss_webview/> 를 엽니다. 우상단 **⚙** 버튼(또는 `USAGE · AI` 카드 / `UPCOMING · 알림` 모달의 **데이터 연결**) → `agenda.json URL`, `status.json URL` 붙여넣기 → **저장 및 새로고침**.
   - 모달 상단에 현재 표시 상태(**샘플 데이터** / **개인 URL 연결됨**)가 나옵니다.
   - **샘플로 초기화**를 누르면 저장된 URL이 지워지고 샘플 데이터로 돌아갑니다.
4. 또는 한 번만 여는 링크로 세팅:
   ```text
   https://yeongam.github.io/Toss_webview/?agenda=<agenda Raw URL>&status=<status Raw URL>
   ```
   (설정 후 주소창의 파라미터는 자동으로 제거됩니다.)
5. 태블릿·아이폰 등 **각 기기에서 한 번씩** 설정하세요. 설정은 그 기기의 그 브라우저에만 저장됩니다.

> **status.json 숫자의 출처** — 이 대시보드는 숫자를 표시만 합니다. OpenAI/Claude 사용량은 공식 API나 계정 페이지에서 긁어오는 별도 스크립트(예: GitHub Actions / 개인 서버 크론)가 `status.json`을 주기적으로 갱신하도록 구성하세요. **상위 스냅샷 갱신은 계정 위험을 낮추기 위해 6시간 정도의 보수적인 주기**를 권장하고, 화면(브라우저)은 가벼운 정적 JSON을 **1분마다** 폴링합니다.

### 방법 B — Fork해서 직접 배포하기

1. 이 저장소를 **Fork**합니다(내 계정 `<your-username>/Toss_webview`).
2. **Settings → Pages → Build and deployment** → Source: **Deploy from a branch** → Branch: **`main`** / **`/ (root)`** → Save.
   - `https://<your-username>.github.io/Toss_webview/` 에서 열립니다.
3. **`Update Stocks` 워크플로 활성화** (`.github/workflows/update-stocks.yml`, 30분마다 `stocks.json` 자동 갱신)
   - Fork 직후에는 Actions가 꺼져 있을 수 있습니다. 저장소의 **Actions 탭 → "I understand my workflows, go ahead and enable them"**.
   - `stocks.json`을 봇이 커밋·푸시하려면 **Settings → Actions → General → Workflow permissions → Read and write permissions**를 선택해야 합니다.
   - Actions 탭에서 `Update Stocks` → **Run workflow**로 첫 수동 실행을 해 보세요.
   - 종목 목록은 `scripts/update_stocks.py`의 `STOCKS` 배열에서 바꿀 수 있습니다.
4. 데이터 편집 — 둘 중 하나를 선택하세요.
   - **(a) 공개 Fork에서 직접 수정**: `agenda.json` / `status.json`을 내 값으로 고칩니다. 단, 이 저장소는 공개이므로 **개인적인 내용(특히 민감 정보)을 넣지 마세요.** `"sample": false`로 바꾸면 `LIVE` 배지가 됩니다.
   - **(b) 비공개 배포**: 저장소를 **Private**로 돌리고 GitHub Pages 대신 **Vercel**이나 **Cloudflare Pages** 같은 무료 정적 호스팅에 그대로 연결하면 비공개로 배포할 수 있습니다(Private 저장소 + GitHub Pages는 유료 플랜 필요).
   - 저장소는 공개로 두고 데이터만 비공개로 두고 싶다면 **방법 A의 개인 URL 덮어쓰기**를 그대로 사용하면 됩니다.

---

## 데이터 스키마

복사해서 쓰는 템플릿은 [`examples/agenda.example.json`](examples/agenda.example.json), [`examples/status.example.json`](examples/status.example.json)에 있습니다.

### `agenda.json`

```json
{
  "updatedAt": "2026-12-25T03:00:00+09:00",
  "sample": true,
  "items": [
    {
      "id": "sample-parcel-confirm",
      "date": "2026-12-27",
      "title": "샘플 · 택배 자동구매확정 확인",
      "detail": "구매확정 전에 배송 상태와 제품을 한 번 더 확인",
      "url": "",
      "prompt": "택배 자동구매확정 일정에서 지금 챙겨야 할 것을 정리해 줘"
    }
  ]
}
```

| 필드 | 필수 | 설명 |
| --- | --- | --- |
| `updatedAt` | 선택 | ISO 8601 타임스탬프(참고용) |
| `sample` | 선택 | `true`이고 개인 URL이 없으면 `SAMPLE` 배지. 개인 JSON에서는 `false` 또는 생략 |
| `items[].id` | 선택 | 고유 식별자 (모달·강조 표시에 사용) |
| `items[].date` | 필수 | `YYYY-MM-DD` (KST 자정 기준으로 D-day 계산) |
| `items[].title` | 필수 | 짧은 제목 (한 줄, 길면 말줄임) |
| `items[].detail` | 선택 | 한 줄 설명 (모달에 표시) |
| `items[].url` | 선택 | 있으면 모달에 `링크 열기` 버튼 표시 |
| `items[].prompt` | 선택 | `질문 복사` 때 복사할 문장. 없으면 `"제목" 관련해서 지금 챙겨야 할 것 다시 한번 정리해 줘` 사용 |

`items` 배열 대신 최상위 배열로 둬도 앱이 그대로 인식합니다.

> 샘플의 날짜(`2026-12-27`, `2026-12-30`, `2027-01-03`)는 고정 예시입니다. 시간이 지나면 D-day가 `D+`로 바뀔 수 있으니, 내 데이터에서는 실제 날짜로 바꿔 쓰세요.

### `status.json`

`USAGE · AI` 카드가 읽는 공개 숫자 스키마입니다(전화번호·이메일·계정 ID·토큰 등 개인정보 금지).

```json
{
  "updatedAt": "2026-12-25T03:00:00+09:00",
  "sample": true,
  "openai": {
    "label": "OpenAI API",
    "balanceUsd": 10.00,
    "maxUsd": 10.00,
    "autoReload": false,
    "note": "Sample data"
  },
  "claude": {
    "label": "Claude Pro",
    "percentUsed": 18,
    "weeklyPercentUsed": 42,
    "creditUsd": 15.00,
    "windowLabel": "세션 18% · 주간 42%",
    "resetLabel": "오전 5:00",
    "note": "Sample data"
  }
}
```

| 필드 | 필수 | 설명 |
| --- | --- | --- |
| `updatedAt` | 선택 | ISO 8601. 헤더 스탬프(`12.25 03:00`)와 상세 모달에 표시 |
| `sample` | 선택 | `true`이고 개인 URL이 없으면 `SAMPLE` 배지 |
| `openai.label` | 선택 | 기본 `OpenAI API` |
| `openai.balanceUsd` | 선택 | 잔액 달러. 바 길이 = `balanceUsd / maxUsd` |
| `openai.maxUsd` | 선택 | 기준 한도 달러 |
| `openai.autoReload` | 선택 | 참고용 불리언(화면에는 `note`만 표시) |
| `openai.note` | 선택 | 이름 아래 작은 메모 (예: `Auto-reload OFF`) |
| `claude.label` | 선택 | 기본 `Claude Pro` |
| `claude.percentUsed` | 선택 | 세션 사용률 %. `null`이면 `—` + `세션 확인 중` + shimmer 바 |
| `claude.weeklyPercentUsed` | 선택 | 주간 사용률 % (`세션 18% · 주간 42%`) |
| `claude.creditUsd` | 선택 | 크레딧 달러 (`$15.00`) |
| `claude.windowLabel` | 선택 | `percentUsed`가 `null`일 때 대신 보여 줄 문구 |
| `claude.resetLabel` | 선택 | 초기화 시각 문구 (상세 모달에 표시) |
| `claude.note` | 선택 | 메모 |

- OpenAI 바 = `balanceUsd / maxUsd`, 값 = `$10.00`.
- Claude 바 = 세션 `percentUsed`, 값 = `18%`(+ `$15.00` 크레딧). `percentUsed: null`이면 `—` / `windowLabel` / shimmer 바로 폴백합니다.

### `stocks.json`

`scripts/update_stocks.py`가 생성합니다. 직접 편집하지 않아도 됩니다.

```json
{
  "updatedAt": "2026-12-24T16:57:37Z",
  "source": "Yahoo Finance",
  "stocks": [
    {
      "symbol": "NVDA",
      "name": "NVIDIA",
      "currency": "USD",
      "price": 142.4,
      "previousClose": 140.81,
      "change": 1.59,
      "changePercent": 1.13,
      "dayLow": 139.88,
      "dayHigh": 143.57,
      "sparkline": [155.38, 150.49, 156.67, 150.57, 130.87, 132.82, 125.57, 123.62, 123.28, 141.22, 134.93, 142.4],
      "marketTime": "2026-12-24T16:57:32Z"
    }
  ]
}
```

- `symbol`: Yahoo Finance 심볼 (`005930.KS` → 네이버 금융 코드 `005930`, `/quote/NVDA` → Yahoo Finance).
- `currency`: `USD`면 `$142.40`, `KRW`면 `₩183,700` 형식으로 표시.
- `sparkline`: 최근 1개월 일봉 종가를 12포인트로 리샘플. `changePercent` 부호로 상승(emerald `#7ad6ab`) / 하락(coral `#e7908c`) 색을 정합니다.

---

## 기기별 사용 팁

### 토스 프론트 / 안드로이드 13 태블릿 (Chrome)

1. Chrome에서 `https://yeongam.github.io/Toss_webview/` 를 엽니다.
2. 우상단 **⛶ 전체화면** 버튼을 누르거나, Chrome 메뉴 → **홈 화면에 추가**로 PWA를 설치하면 `manifest.json`의 `display: fullscreen`, `orientation: portrait`로 전체화면 세로 실행됩니다.
3. 화면을 한 번 터치하면 **Wake Lock**이 자동으로 켜져 화면이 꺼지지 않습니다(우상단 `☀` 버튼으로 해제/재활성).
4. 상시 거치용이라면 Android 설정 → 디스플레이 → **화면 자동 꺼짐 안 함** 또는 충전 중 화면 켜짐 유지를 함께 켜 두세요.
5. **키오스크 앱**: Fully Kiosk Browser 같은 키오스크 앱에서 시작 URL을 이 주소로 지정하면 부팅 시 자동 실행, 전체화면 고정, 화면 꺼짐 방지까지 한 번에 설정할 수 있습니다. (키오스크 앱과 일반 Chrome은 저장 영역이 분리되므로 **데이터 연결(개인 URL)은 쓰는 앱/브라우저마다 각각 한 번씩** 설정하세요.)
6. Geolocation은 HTTPS(GitHub Pages)에서만 위치 권한을 요청할 수 있습니다.

### iOS Safari (아이폰)

1. Safari에서 주소를 연 뒤 **공유 → 홈 화면에 추가**로 앱처럼 실행하세요. 주소창 없는 화면으로 열립니다.
2. **Fullscreen API 미지원**: iOS Safari는 `requestFullscreen`을 지원하지 않으므로 우상단 `⛶` 버튼은 동작하지 않습니다(토스트 안내). 홈 화면 앱(standalone)으로 실행하면 주소창을 없앨 수 있습니다.
3. **동작 줄이기 설정 시 자동 회전 정지**: iOS 설정 → 손쉬운 사용 → 동작 → **동작 줄이기**가 켜져 있으면 `prefers-reduced-motion`이 적용되어 **주식 티커 자동 회전**, 오브 드리프트, 스플릿플랩, 초 배지 플립, 타이머 펄스가 모두 멈춥니다. 티커는 손가락으로 직접 스와이프할 수 있습니다. 자동 회전을 보고 싶으면 동작 줄이기를 꺼 주세요.
4. Wake Lock은 iOS 16.4 이상 Safari/홈 화면 앱에서 동작합니다. 화면을 한 번 터치해야 활성화됩니다.
5. 개인 URL 설정은 기기(아이폰)의 Safari 저장 영역에만 저장됩니다. 홈 화면 앱은 Safari와 저장 영역을 공유하므로 Safari에서 한 번 설정하면 홈 화면 앱에도 적용됩니다.

---

## 주의사항

- **공개 저장소에 개인 정보·API 키를 커밋하지 마세요.** `agenda.json`, `status.json`, `stocks.json`, `README.md`, 커밋 메시지, 이슈/PR, README용 스크린샷 모두 포함입니다. OpenAI/Claude API 키, 토큰, 비밀번호는 이 저장소가 아니라 비공개 저장소의 **Secrets**에만 두세요.
- **Secret Gist Raw URL도 비밀번호가 아닙니다.** URL을 아는 사람은 누구나 볼 수 있습니다. 민감 정보는 넣지 마세요. (→ [Secret Gist의 보안 한계](#secret-gist의-보안-한계--꼭-읽어-주세요))
- **브라우저 localStorage 저장 구조** — 이 대시보드가 기기에 저장하는 값은 아래뿐이며, 모두 해당 브라우저의 `localStorage`에만 있고 서버로 보내지 않습니다.

  | 키 | 내용 |
  | --- | --- |
  | `desk.agendaUrl` | 내 `agenda.json` 대체 URL (데이터 연결 모달 또는 `?agenda=`로 설정) |
  | `desk.statusUrl` | 내 `status.json` 대체 URL (데이터 연결 모달 또는 `?status=`로 설정) |
  | `desk.theme` | 배경 무드 `silver` / `titanium` / `aurora` |
  | `desk.night` | 야간 디밍 `auto` / `on` / `off` |
  | `desk.timerPreset` | 타이머 마지막 프리셋 `{m, s}` |
  | `desk.location.v1` | 날씨 위치(현위치로 바꾼 경우만) |
  | `desk.weather.v1` | 마지막 날씨 캐시(오프라인 표시용) |

  브라우저 데이터(사이트 데이터)를 지우면 위 값이 모두 사라지고 샘플 데이터 화면으로 돌아갑니다. 공용 기기에서는 데이터 연결 설정을 남기지 마세요.
- **샘플 데이터의 날짜**는 고정 예시라 시간이 지나면 지난 일정(`D+`)으로 표시될 수 있습니다. 내 데이터에는 실제 날짜를 넣으세요.
- `agenda.json` / `status.json`을 고친 뒤 반영이 늦으면 5분(일정)·1분(사용량) 주기를 기다리거나 페이지를 새로고침하세요.

---

## 파일 구조

```text
.
├── index.html                 # 대시보드 마크업 (카드 · 유틸리티 바 · 모달)
├── styles.css                 # Liquid Glass 테마·레이아웃·애니메이션
├── app.js                     # 시계·타이머·날씨·미디어 브리지·일정·사용량·티커·데이터 연결·모달·PWA 로직 (의존성 없음)
├── agenda.json                # 다가오는 일정 — 저장소 기본값은 정제된 샘플 (sample: true)
├── status.json                # AI 사용량 한도 — 저장소 기본값은 정제된 샘플 (sample: true)
├── stocks.json                # 주식 시세 (워크플로가 자동 갱신)
├── examples/
│   ├── agenda.example.json    # 개인 agenda.json 복사용 템플릿
│   └── status.example.json    # 개인 status.json 복사용 템플릿
├── manifest.json              # PWA 매니페스트 (fullscreen, portrait)
├── sw.js                      # 서비스 워커 (정적 셸 캐시, 동적 데이터 네트워크 우선)
├── icons/                     # SVG + PNG 아이콘 (180/192/512, maskable 512)
├── scripts/update_stocks.py   # Yahoo Finance → stocks.json (표준 라이브러리만 사용)
├── .github/workflows/update-stocks.yml
└── docs/                      # README용 미리보기 이미지 (샘플 데이터로 캡처)
```

---

## 주식 자동 갱신

- `.github/workflows/update-stocks.yml` — **30분마다** (`cron: "*/30 * * * *"`) + 수동 실행(`workflow_dispatch`), `permissions: contents: write`.
- `stocks.json`이 실제로 바뀐 경우에만 `github-actions[bot]` 이름으로 커밋합니다.
- 스크립트는 표준 라이브러리(`urllib.request`, `json`)만 사용하며 pip 설치가 필요 없습니다.
  - `https://query1.finance.yahoo.com/v8/finance/chart/{symbol}?interval=1d&range=1mo` (실패 시 `query2`) 호출, 브라우저 User-Agent 사용.
  - 현재가, 전일 종가(직전 거래일 종가), 등락률, 당일 고/저, 12포인트 스파크라인 계산.
  - **개별 종목 실패 시** 기존 `stocks.json`의 해당 항목을 그대로 보존하고 나머지 종목은 계속 갱신합니다.
- 로컬 실행:

```bash
python3 scripts/update_stocks.py
```

> Yahoo Finance 차트 엔드포인트는 비공식·비인증 API입니다. 일시적으로 응답이 막히면 해당 종목은 이전 값이 유지됩니다.

---

## 서비스 워커

- 정적 셸(`index.html`, `styles.css`, `app.js`, 아이콘 등)은 캐시 우선 + 백그라운드 갱신(캐시 이름 `desk-shell-v5`).
- `agenda.json`, `stocks.json`, `status.json`은 **네트워크 우선**(`cache: 'no-store'`), 오프라인일 때만 마지막 캐시 사용.
- **개인 URL(다른 출처)** 요청은 서비스 워커를 거치지 않고 브라우저가 직접 가져옵니다. Secret Gist Raw URL은 `Access-Control-Allow-Origin: *`를 보내므로 CORS 문제 없이 읽힙니다.
- Open-Meteo·역지오코딩 및 CDN 웹폰트(Pretendard Variable · Google Fonts Roboto/Noto Sans KR) 등 외부 요청도 서비스 워커를 거치지 않아, 폰트 CDN이 막혀도 앱 셸은 그대로 뜨고 폰트 스택의 다음 후보로 대체됩니다.
- 앱 셸을 크게 바꿔 배포하면 `sw.js`의 `CACHE` 이름을 올리세요(현재 `desk-shell-v5`).

---

## 선택 사항: Android WebView + NotificationListenerService 브리지

`app.js`는 아래 전역 훅을 노출합니다. Android WebView 래퍼에서 현재 재생 중인 미디어(YouTube Music, YouTube 등)의 알림 정보를 읽어 `evaluateJavascript`로 밀어 넣으면 미디어 카드가 실시간으로 갱신됩니다.

```js
window.DeskMediaBridge.update({
  source: "YOUTUBE",                    // 배지 텍스트
  title: "트랙 제목",
  artist: "아티스트",
  albumArt: "https://…/cover.jpg",      // 비우면 글래스 오브 기본 아트
  positionSec: 42,
  durationSec: 210,
  isPlaying: true,
  contentIntentUrl: "https://…"         // 카드 탭 시 열 주소 (비우면 m.youtube.com)
});

window.DeskMediaBridge.clear();         // 브리지 초기화
```

- `update()`는 객체 또는 JSON 문자열을 받습니다.
- 재생 중이면 카드 내부에서 경과 시간이 0.5초 단위로 진행됩니다.
- 최소 Kotlin 예시:

```kotlin
// NotificationListenerService.onNotificationPosted(...) 안에서
val json = JSONObject().apply {
    put("source", "YOUTUBE")
    put("title", extras.getCharSequence(Notification.EXTRA_TITLE)?.toString() ?: "")
    put("artist", extras.getCharSequence(Notification.EXTRA_TEXT)?.toString() ?: "")
    put("isPlaying", extras.getBoolean(Notification.EXTRA_IS_ONGOING, false))
    put("positionSec", 0)
    put("durationSec", 0)
    put("contentIntentUrl", "https://m.youtube.com")
}.toString()
webView.post { webView.evaluateJavascript("window.DeskMediaBridge.update($json)", null) }
```

- 브리지 없이도 카드를 탭하면 YouTube가 열리며, 필요하면 같은 카드 안에 YouTube IFrame 플레이어 슬롯을 붙일 수 있습니다.

---

## 배포 (GitHub Pages)

Fork한 저장소에서 Pages를 켜는 방법은 [방법 B](#방법-b--fork해서-직접-배포하기)를 참고하세요. CLI로 한 번에 설정하려면:

```bash
git remote add origin https://github.com/<your-username>/Toss_webview.git
git push -u origin main

# GitHub Pages 활성화 (main / root)
gh api -X POST repos/<your-username>/Toss_webview/pages \
  -f 'source[branch]=main' -f 'source[path]=/'

# 첫 주식 갱신 워크플로 수동 실행
gh workflow run update-stocks.yml -R <your-username>/Toss_webview
```

배포 후 `https://<your-username>.github.io/Toss_webview/` 에서 확인합니다. (이 저장소의 라이브 데모: <https://yeongam.github.io/Toss_webview/>)

---

## 디자인 토큰 요약

| 항목 | 값 |
| --- | --- |
| 배경 | `#0b0c0f` + 실버/펄/슬레이트 오브 4개 (radial-gradient, `transform` 드리프트, GPU 친화적) |
| 카드 | `border-radius: 28px`, `backdrop-filter: blur(22px) saturate(140%)`, **0.5px 저휘도 유리 보더**(`rgba(255,255,255,.07)`) + 0.75px 소프트 내부 림(opacity ~0.42) + 은은한 스페큘러 하이라이트 |
| 폰트 | 본문: **Pretendard Variable** → 없으면 영문 **Roboto** · 한글 **Noto Sans KR** (jsDelivr / Google Fonts), 숫자: 시스템 모노스페이스 + `tabular-nums` |
| 상승/하락 | muted emerald `#7ad6ab` / muted coral `#e7908c` |
| 모션 | `prefers-reduced-motion` 시 오브·티커 자동 스크롤·날씨 아이콘·스플릿플랩·초 배지·타이머 펄스 애니메이션 정지 (티커 스와이프는 유지) |
