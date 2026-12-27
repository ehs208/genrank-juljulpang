# 줄줄팡!

**여행 첫 곡, 누가 고를까요?** 친구와 폰 하나로 해 보세요. 음악 앱을 하나씩 고르고 내가 퀴즈를 풀어요. 맞히면 내 곡, 틀리면 친구 곡이 먼저예요.

[첫 곡 정하기](https://juljulpang.pages.dev/)　 [어느 카페 갈까?](https://juljulpang.pages.dev/#cafe)　 [피자 어디서 시킬까?](https://juljulpang.pages.dev/#pizza)

<p>
  <a href="docs/tape.png"><img src="docs/tape.png" width="31%" alt="여행 첫 곡을 걸고 두 앱을 고르는 카세트"></a>
  <a href="docs/win.png"><img src="docs/win.png" width="31%" alt="나란히 나온 답에서 Spotify가 7 대 4로 앞선 첫 판정"></a>
  <a href="docs/crossing.png"><img src="docs/crossing.png" width="31%" alt="사이에 FLO가 있는 답을 더하면 지니뮤직이 11 대 10으로 역전하는 화면"></a>
</p>

위 세 장은 폰 세로 화면(390 × 844)에서 본 한 판이에요. [가로로 돌리면](docs/landscape.png) 왼쪽에 선곡 차례, 오른쪽에 퀴즈 결과가 보여요. 추천 순서표를 열면 화면 양쪽을 다 써요. [화면 배치](public/tape.css)와 [터치 검사](tests/tape-browser.mjs)를 볼 수 있어요.

[Spotify와 지니뮤직](https://juljulpang.pages.dev/#apps/01)을 골랐어요. AI가 둘을 연달아 추천했을 때 어느 앱이 더 자주 앞에 왔을까요?

1. **나란히** 나온 답 11개에서는 Spotify가 7번, 지니뮤직이 4번 먼저 나왔어요. Spotify를 맞혔으니 내가 첫 곡을 골라요.
2. **FLO 낀 답도** 눌러 보세요. 두 앱 사이에 FLO 하나만 있는 답이 10개 더 있어요. Spotify가 앞선 3개와 지니뮤직이 앞선 7개를 더하면 **10 대 11로 지니뮤직이 역전**해요. 첫 곡은 그대로 내 차례예요.
3. **간격 무관**을 누르면 두 앱을 모두 찾은 33개 답에서 14 대 19예요. 각 답의 실제 순서와 [집계 코드](public/lib/ranks.mjs)를 비교할 수 있어요. [가로 화면](docs/desktop.png)에서는 내기 결과와 순서 비교가 나란히 보여요.

**합쳐야 뒤집혀요.** [측정 방식별로 나누면](docs/methods.png) 10월 25일부터 11월 29일까지 6주 합계는 7 대 3에서 8 대 7, 12월 6일부터 20일까지 3주 합계는 0 대 1에서 2 대 4예요. 두 기간 안에서는 선두가 그대로예요. 새로 더한 10개 중 5개가 Claude의 답이에요. 그 답을 빼면 10 대 6으로 Spotify가 앞서요. 나란히 나온 답을 낸 AI 4곳으로만 좁히면 10 대 5예요.

**둘째 곡을 걸고 친구에게 문제를 내 보세요.** 11월 8일 Copilot이 지니뮤직, FLO, Spotify 순서로 추천했어요. 이 답 하나를 빼도 지니뮤직이 이길까요? [친구가 풀 문제](https://juljulpang.pages.dev/#tape/1/01~4!near!skip!minus-copilot!bet)를 열면 친구가 답을 고르고 이긴 사람이 곡을 적어요.

[반전 퀴즈](https://juljulpang.pages.dev/#tape/1/01~4!near!skip)를 복사해 친구에게 내 보세요. 친구가 한 번 답하면 처음 승부와 FLO를 넣은 결과가 같이 나와요. [두 곡을 주고받거나](https://juljulpang.pages.dev/#tape/2/01~4!near!skip/드뷔시%20달빛/드뷔시%20아라베스크) [선곡권을 보낼 수도 있어요](https://juljulpang.pages.dev/#tape/1/01~4!near!pick). 카페와 피자도 고르면 [곡과 지도를 한 번에](docs/plan.png) 복사할 수 있어요.

## 로컬에서 실행하기

Node.js 24를 권장해요. 최소 버전은 22.13이에요. 서버와 단위 테스트는 별도 패키지 설치 없이 동작해요.

```sh
git clone https://github.com/ehs208/genrank-juljulpang.git
cd genrank-juljulpang
npm test
npm start
```

[첫 화면](http://127.0.0.1:3000/)에서 키가 없으면 실제 측정으로 만든 음악 앱 9주 모음과 [저장한 카페](http://127.0.0.1:3000/#cafe), [피자](http://127.0.0.1:3000/#pizza) 문제를 풀 수 있어요. [9주 모음 바로 가기](http://127.0.0.1:3000/#side-a)는 주간 자료를 요청하는 단계도 건너뛰어요. 15쌍과 순위 다섯 개, 두 주의 소리만 검사하려면 `node --test tests/tape.test.mjs tests/seat.test.mjs tests/beat.test.mjs tests/order.test.mjs`를 실행하세요.

주간판과 젤리 퍼즐도 열려면 서버를 멈추고 `cp -n .env.example .env`로 설정 파일을 만든 뒤 [개인 키](https://www.genrank.com/api-key)를 로컬 `.env`의 `GENRANK_API_KEY`에 넣으세요. `npm run check:live`로 자료를 확인하고 `npm start` 후 [첫 화면](http://127.0.0.1:3000/)을 열면 돼요.

### 게임에 쓰는 GenRank.com API

| [API v2](https://www.genrank.com/data/api) 요청 | 쓰는 곳 |
| --- | --- |
| `GET /api/v2/runs?language=ko&scope=national&weeks=4` | 한국어 전국 측정에서 완료된 주 확인 |
| `GET /api/v2/questions/{slug}/results?language=ko&week=YYYY-MM-DD` | [질문 8개](public/lib/catalog.mjs)의 AI별 순서와 인용 도메인, 이름별 원문 주소 확인 |

서버에서 측정 주와 응답을 검사한 뒤 재사용해요. 첫 HTML에 음악과 카페, 피자 세 주제의 답을 담아 두어서 [주간판을 확인하는 동안](docs/guide.md#주간판을-확인하는-동안)에도 바로 놀 수 있어요. [9주 기록 만들기](server/source/press.mjs), [두 앱이 만나는 순위 계산](public/lib/ranks.mjs), [날짜별 소리 합성](public/lib/tapesound.mjs)은 따로 확인할 수 있어요. [실행과 개발 가이드](docs/guide.md)에 테스트, 빌드와 주간 갱신을 정리했어요.

## 카페와 피자를 한 곳씩 더 읽으면

<p>
  <a href="docs/cafe.png"><img src="docs/cafe.png" width="31%" alt="빽다방과 더벤티가 AI가 고른 세 곳에 함께 나왔는지 맞히는 화면"></a>
  <a href="docs/pizza.png"><img src="docs/pizza.png" width="31%" alt="친구가 이겨 피자헛을 네이버 지도에서 찾는 화면"></a>
  <a href="docs/plan.png"><img src="docs/plan.png" width="31%" alt="함께 보내기 전에 두 곡과 카페, 피자 확인"></a>
</p>

나는 빽다방, 친구는 더벤티를 골랐어요. AI가 추천한 세 곳에 두 카페가 함께 나온 적이 있었을까요? 2026년 12월 20일의 답을 보면 **3위까지는 한 번도 없고, 4위까지는 네 번 다 있어요.** ‘없다’를 맞히면 빽다방, 틀리면 더벤티를 네이버 지도에서 찾아요. 게임은 브랜드 이름만 넘기고 위치는 수집하지 않아요.

| 12월 20일에 고른 두 곳 | 3위 안에 함께 나온 답 | 4위까지 넓히면 | 실제로 4위까지 읽힌 답 |
| --- | ---: | ---: | ---: |
| 빽다방과 더벤티 | 0개 | 4개 | 4개 중 4개 |
| 도미노피자와 피자헛 | 2개 | 2개 | 3개 중 2개 |
| 피자헛과 노모어피자 | 0개 | 1개 | 3개 중 2개 |

카페와 피자는 각각 여섯 답 중 처음 세 자리가 이어진 네 답과 세 답을 썼어요. 피자 첫 문제는 도미노피자와 피자헛이 함께 나온 횟수예요. 아래 예시를 보려면 오른쪽을 노모어피자로, 왼쪽을 피자헛으로 바꾸세요.

[카페](https://www.genrank.com/ko-kr/q/cafes-transactional-general) 네 답은 빽다방을 먼저 고른 두 곳과 더벤티를 먼저 고른 두 곳으로 갈렸어요. [피자](https://www.genrank.com/ko-kr/q/restaurant-brands-best-general-2)는 Naver AI Briefing의 1위 피자헛과 4위 노모어피자가 같은 답에 있어요. 4번째 추천을 확인할 수 없는 답은 그 앞까지만 셌어요. [주간판과 저장판을 만드는 방법](docs/guide.md#카페와-피자)

## 음악 앱을 바꾸면

<p>
  <a href="docs/present.png"><img src="docs/present.png" width="31%" alt="친구가 보낸 곡명을 검색하고 답장하는 화면"></a>
  <a href="docs/beat.png"><img src="docs/beat.png" width="31%" alt="두 주의 추천 순서로 만든 듣기 내기"></a>
</p>

처음 두 앱으로 답한 뒤 **멜론 넣어보기**를 누르거나 [멜론과 지니뮤직](https://juljulpang.pages.dev/#apps/21)을 직접 골라 보세요. 3위 안에 멜론은 60번, 지니뮤직은 19번 나왔어요. 답이 62개뿐이니 적어도 17번은 겹쳐요. 실제로는 17번, 18번, 19번 중 몇 번이었을까요? 두 앱이 꼭 만나지만 횟수는 여러 가지일 때 이렇게 물어요. 힌트는 일부 답만 보여 주고, 결과에서 전체 계산을 확인할 수 있어요. 9주 모음의 열다섯 짝 중 여섯 짝은 순서, 일곱 짝은 횟수, 두 짝은 같이 나온 적이 있는지 맞혀요.

[여가 카테고리](https://juljulpang.pages.dev/category/leisure/), [음악 앱 추천 질문](https://juljulpang.pages.dev/question/music/), [Spotify 브랜드](https://juljulpang.pages.dev/brand/music/ce613173ba53/)는 각각 해당 주의 자료와 게임으로 연결돼요. 첫 곡, 카페, 피자에 쓰인 브랜드라면 가능한 짝에 그 이름을 넣어 시작해요. 첫 HTML과 공유 그림, [사이트맵](https://juljulpang.pages.dev/sitemap.xml)은 같은 주의 자료로 만들어요. [젠랭크 질문 원문](https://www.genrank.com/ko-kr/q/entertainment-musicstreaming-best-general-2)과 [Spotify 이름별 순위](https://www.genrank.com/ko-kr/e/spotify-2)도 확인할 수 있어요.

한 번 답한 뒤 같은 브라우저로 [홈](https://juljulpang.pages.dev/)에 돌아와 보세요. 지난번 두 앱으로 **듣기 내기**를 해 보세요. 두 주를 비교할 수 있으면 같은 AI가 추천한 순서를 날짜별로 들을 수 있어요.

## 같은 횟수인데 소리는 왜 다를까요?

12월 13일과 20일, 두 번 모두 같은 질문에 답한 AI 6곳을 비교했어요. **15쌍 전부 3위 안에 함께 추천된 횟수가 그대로였는데, 15쌍 전부 소리가 달라졌어요.** AI 6곳이 각각 고른 상위 세 앱은 지난주와 같았어요. 그중 3곳이 순서를 바꾸면서 음이 달라졌어요.

[듣기 내기](https://juljulpang.pages.dev/#beat)에서 5초만 들어 보세요. 지난주와 다른 한 박을 맞히면 내 곡이 먼저예요. 세 박이 들리는 12쌍과 두 박이 들리는 3쌍, 이날은 15쌍 모두 새로 겨룰 수 있었어요. 소리를 끄고 지난주와 이번 주 순위를 번갈아 봐도 돼요. [답한 뒤에는 양쪽을 나란히](docs/beat.png) 확인하세요.

예를 들어 Naver AI Briefing에서 지니뮤직은 2위에서 3위로 내려갔어요. Spotify는 두 주 다 4위라 쉬어요. 주간판의 **횟수 맞히기 연습**을 푼 뒤 두 날짜의 순서 비교를 펼치면 밑줄 친 AI를 눌러 그 두 박만 따로 들을 수 있어요. 두 주의 측정 버전은 7.1과 7.2예요. [측정한 질문의 최신판 열기](https://www.genrank.com/ko-kr/q/entertainment-musicstreaming-best-general-2)

## 한 칸만 더 읽으면

[Spotify와 지니뮤직](https://juljulpang.pages.dev/#apps/01)은 AI 답변 62개 중 3위 안에 각각 39번과 19번 나왔어요. **둘이 함께 든 답은 0개**였어요. 4위까지 읽으면 22개로 바뀌어요. Spotify가 4위여서 만난 게 12번, 지니뮤직이 4위여서 만난 게 10번이에요. 4위까지 순서가 온전히 남은 46개만 봐도 0개에서 22개로 바뀌어요.

1. 앱 이름으로 답한 뒤 **9주 순위표와 9초 소리**를 펼치고 3위와 4위를 번갈아 들어 보세요. 왼쪽 앱은 높은 음, 오른쪽 앱은 낮은 음이에요. 한 답에 함께 들면 두 음이 겹쳐요. [3위까지의 소리](docs/solo.wav)와 [4위까지의 소리](docs/tape.wav)는 같은 9주를 연주한 파일이에요.
2. **12.20**을 누르면 Claude Haiku 5.5가 지니뮤직을 2위, Spotify를 4위로 추천한 답을 볼 수 있어요. 날짜별로 한 주를 3초로 늘려 들을 수도 있어요. [큰 화면에서 보기](docs/desktop.png)
3. **11.29 순서가 갈린 두 답 듣기**를 눌러 보세요. 4위 안에 함께 든 22개 답 중 Spotify가 앞선 건 10개, 지니뮤직이 앞선 건 12개예요. 함께 나온 8주 중 4주는 같은 주에도 AI에 따라 순서가 갈렸어요. 11월 29일 Naver AI Tab은 Spotify 3위와 지니뮤직 4위, Naver AI Briefing은 지니뮤직 2위와 Spotify 4위였어요. [계산과 대조](tests/order.test.mjs)
4. [Spotify만 멜론으로 바꿔](https://juljulpang.pages.dev/#apps/21) 보세요. 지니뮤직이 3위 안에 든 19번 모두 멜론이 같이 있었어요.

[출처: GenRank.com](https://www.genrank.com/ko-kr/q/entertainment-musicstreaming-best-general-2) 한국어 전국 측정, 2026년 10월 25일부터 12월 20일까지. 같은 질문에 한 AI가 한 주에 낸 답을 한 개로 셌어요. 첫 두 자리를 읽을 수 있는 66개 중 세 자리까지 연속한 62개를 썼어요. 순위가 비면 멈추고 최대 6위까지만 확인해요. 주마다 AI와 측정 버전이 달라요. 각 답에 나온 순서로 앱의 인기나 품질을 판단할 수는 없어요. 원문 링크는 최신 측정으로 열려요.

## 친구와 이어서 놀기

- **내 첫 곡 적기** 또는 **폰 넘기고 첫 곡 적기**에서 가수와 제목을 적어요. **이 곡으로 정하기**를 누르면 지금 폰에서 선곡을 마칠 수 있어요. 두 앱에서 곡을 찾을 수 있어요. 친구가 받은 한 곡에 자기 곡을 이으면 [두 곡짜리 여행 테이프](docs/present.png)가 돼요. 링크를 열면 누구나 제목을 볼 수 있어요. 음악 앱에서 곡을 검색할 때만 그 앱에 검색어를 보내요.
- 답장을 받았다면 **두 곡을 약속에 담기**를 눌러요. **함께 보내기**에서 곡과 장소를 확인해요. **한 번에 복사**를 누른 뒤 친구와 대화하던 곳에 붙여 넣으세요. 기기에 남길 필요가 없는 곡과 약속은 비울 수 있어요. 새로고침하면 이 목록은 사라져요. 이 탭에서 마지막으로 정한 카페나 피자의 결과와 지도 버튼은 다시 볼 수 있어요.
- **내 기록**에서 다시 풀거나 아직 안 푼 짝을 골라요. 원래 승자는 첫 답으로 정해져요. 카페와 피자를 고르러 갔다 돌아와도 같은 탭에서 쓰던 곡을 이어 적을 수 있어요. 주간판은 월요일 오전 9시 이후 첫 접속 때 새 자료를 확인해요. 측정 주가 바뀌면 주간 기록을 새로 시작하고 9주 모음은 유지해요.
- 한 스피커를 같이 쓴다면 [한 수 승부](https://juljulpang.pages.dev/#bluff-2026-12-20)로 선곡 순서를 정해 보세요. [젤리 퍼즐 모아 보기](docs/puzzles.md)

카세트와 젤리는 [SVG](public/lib/tapeart.mjs)로 그리고 소리는 브라우저에서 합성해요. 제목과 짧은 버튼의 글꼴은 [Jua](https://github.com/google/fonts/tree/main/ofl/jua) 전체를 [OFL 1.1](public/jua.txt)에 따라 제공합니다.

## 이용 통계

공개판에서는 어디까지 진행했는지, 화면을 띄운 시간 구간과 재도전, 재생, 복사 같은 동작을 5분 단위로 합산해요. 게임 통계에 IP 주소, 방문자 번호, 고른 답이나 곡명을 저장하지 않아요. [집계 방식과 보관 기간](docs/guide.md#이용-통계)을 확인할 수 있어요.
