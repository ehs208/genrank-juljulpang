# 줄줄팡!

스피커 하나, 친구 둘. 먼저 듣고 싶은 곡이 다를 때 폰 한 대로 선곡 순서를 정하는 게임이에요.

**[한 수 승부](https://juljulpang.pages.dev/#bluff-2026-12-20)**　 [두 판씩 겨루기](https://juljulpang.pages.dev/)　 [앱 짝 맞히기](https://juljulpang.pages.dev/#pair)　 [혼자 7판](https://juljulpang.pages.dev/#solo)

첫 화면의 **한 수 승부**를 누르세요. 1P는 젤리 하나를 몰래 고르고, 2P는 AI 한 줄을 골라요. 두 사람이 한 번씩 누르면 누가 선곡할지 정해져요. 이긴 사람의 곡을 바로 찾을 수 있어요.

## 로컬에서 실행하기

Node.js 24를 권장합니다. 게임 서버와 단위 테스트는 외부 패키지 없이 실행할 수 있습니다.

```sh
git clone https://github.com/ehs208/genrank-juljulpang.git
cd genrank-juljulpang
npm test
cp -n .env.example .env
```

[GenRank API 키](https://www.genrank.com/api-key)를 발급받아 로컬 `.env`의 `GENRANK_API_KEY`에 넣습니다. 공개 사이트에서 게임만 할 때는 키가 필요 없습니다.

```sh
npm run check:live
npm start
```

[localhost에서 열기](http://127.0.0.1:3000/). 테스트는 합성 데이터로 실행되고 실제 게임은 검증한 측정 자료로만 열립니다.

### 게임에 쓰는 GenRank.com API

[GenRank API v2](https://www.genrank.com/data/api)의 한국어 전국판에서 [질문 8개](public/lib/catalog.mjs)를 읽습니다.

| API 요청 | 게임에서 쓰는 곳 |
| --- | --- |
| `GET /api/v2/runs?language=ko&scope=national&weeks=4` | 완료된 측정 주 확인 |
| `GET /api/v2/questions/{slug}/results?language=ko&week=YYYY-MM-DD` | 질문, AI별 이름과 순번, 답변별 공통 인용 도메인 |

## 두 개를 한꺼번에 터뜨려도 질 수 있어요

[12월 20일 한 수 승부](https://juljulpang.pages.dev/#bluff-2026-12-20)에서 1P는 Melon 두 개를 골라 보세요. 남은 YouTube Music 한 개는 2P 몫이에요. 화면에서 첫 선택이 사라지면 폰을 넘겨요.

<p>
  <a href="docs/secret.png"><img src="docs/secret.png" width="31%" alt="1P는 Melon 두 개와 YouTube Music 한 개 중 하나를 몰래 선택한다"></a>
  <a href="docs/line.png"><img src="docs/line.png" width="31%" alt="2P는 네이버 AI 브리핑과 제미나이 옆에 GPT 또는 클로드 한 줄을 놓는다"></a>
  <a href="docs/order.png"><img src="docs/order.png" width="31%" alt="클로드를 고르면 2P가 6 대 7로 이겨 두 곡 중 쇼팽 야상곡을 먼저 찾는다"></a>
</p>

**2P가 GPT를 누르면 1P 승, 클로드를 누르면 2P 승!** 두 AI 모두 1위로 Melon을 골랐어요. GPT를 넣으면 Melon, YouTube Music, Spotify가 차례로 두 개씩 터져요. 클로드를 넣으면 오히려 YouTube Music과 Spotify를 먼저 비워야 Melon 세 개가 한 번에 만나요. 첫 수를 고정한 뒤 남은 젤리를 가장 적게 누르는 경우로 겨뤄요. **왜 뒤집힐까?** 를 열면 두 판에서 각자 누르는 순서를 볼 수 있어요.

**다음 2/2**에서는 방금까지 고정이던 네이버 AI 브리핑을 2P가 고를 수 있어요. 같은 자리만 눌러 보면 왜 승자가 바뀔까요? 1P가 Melon을 고른 뒤 2P가 첫 번째 선택지를 누르면 첫 판은 GPT, 다음은 네이버 AI 브리핑이에요. **왜 뒤집힐까?**에서 방금 선택한 줄의 풀이부터 확인해 보세요.

진 사람은 **6번에 직접 풀기**로 같은 세 줄에 도전해 보세요. 7번 걸리면 어느 수가 아까웠는지 알려 줘요. 6번에 비우면 AI 한 줄만 바꿔 다시 도전할 수 있어요. 두 판 모두 성공하려면 첫 수를 다르게 골라야 해요. 선곡권과 순서는 연습 전 그대로예요. [Melon 셋이 만나는 순간](docs/three.png)과 [서로 다른 첫 수로 두 판을 다 비운 결과](docs/both.png)를 비교해 보세요.

같은 여섯 AI의 1~3위에서 앱 이름은 그대로이고 순서만 달라진 두 주를 [세 곳씩 묶어 모두 풀었어요](public/lib/bluff.mjs). 12월 13일엔 20개 조합 모두 1위가 만장일치였어요. 20일엔 16개가 2 대 1로 갈렸어요. 두 개부터가 빠른 판이 7개, 어느 쪽이든 같은 판이 7개, **한 개부터가 빠른 판은 2개**였어요. 두 판 모두 네이버 AI 브리핑과 클로드가 Melon을 1위에 두고, 제미나이 또는 구글 AI 개요가 YouTube Music을 1위에 둔 조합이에요.

[출처: GenRank.com](https://www.genrank.com/ko-kr/q/entertainment-musicstreaming-best-general-2) 한국어 전국, 2026년 12월 13일과 20일 측정. 추천 순위는 음원 앱에 관한 답이에요. 노래는 두 사람이 직접 골라요.

[새 측정의 한 수 승부](https://juljulpang.pages.dev/#bluff)는 매주 월요일 새 데이터가 들어오면 다시 계산해요. 같은 첫 세 칸에서 AI 한 줄만 바꿔 승패가 뒤집히는 조합이 있을 때 열려요. 두 판씩 겨루기에서 첫 젤리를 터뜨렸다면 대결을 마친 뒤에 열려요. 첫 판 도중에는 **전환 안내**에서 진행 기록만 지우고 바꿀 수 있어요. 선곡표는 남아요. 짧은 승부에서 몰래 고른 첫 수와 검색창에만 입력한 곡은 새로고침하면 사라져요.

## 두 판씩 겨뤄 선곡표 만들기

**맨 아래 젤리 하나를 눌러 보세요.** 다른 줄 맨 아래의 같은 이름도 함께 터져요. 한 판씩 비우고 서로 판을 바꿔 한 번 더 겨뤄요. 두 판 합쳐 덜 누른 사람이 선곡합니다. 비기면 한 곡씩!

<p>
  <a href="docs/first.png"><img src="docs/first.png" width="31%" alt="세로 첫 판. 맨 아래 분홍 Melon 두 개와 노란 YouTube Music 중 하나를 누른다"></a>
  <a href="docs/replay.png"><img src="docs/replay.png" width="31%" alt="13 대 12로 이긴 2P가 드뷔시 달빛을 선곡표에 담았다"></a>
  <a href="docs/players.png"><img src="docs/players.png" width="31%" alt="전체 6곳을 눌러 추천한 AI와 순위를 보고 원하는 곳에서 곡을 찾는다"></a>
</p>

비겼다면 두 곡을 담고 **두 곡 순서 정하기**를 눌러요. 한 수 승부에서 이긴 곡이 위에 떠요. 두 곡의 검색 버튼으로 차례로 찾아보세요. 원래 무승부는 그대로예요. 두 곡의 순서는 선곡표에도 남아요. 탭에 저장할 수 있으면 새로고침해도 순서를 기억해요. 저장 실패 안내가 뜨면 새로고침할 때 마지막으로 저장한 순서로 돌아갈 수 있어요. [가로로 보기](docs/order-wide.png)

이긴 사람은 곡명을 적고 **담기**를 누르세요. **전체 6곳**을 열면 어디서 검색할지 고를 수 있어요. 누가 그 앱을 몇 위로 추천했는지도 나와요. YouTube Music은 YouTube 검색으로 이어져요. 곡명은 이 탭에만 남고, 검색 링크를 누를 때 선택한 곳에 전해집니다.

[우리 합주 듣고 다시 두기](https://juljulpang.pages.dev/#mix/2026-12-20/0/2000112.220100.000112.220100)에서 두 사람이 누른 순서를 들어 보세요. 한 번에 한 박, 같이 터지면 화음이 돼요. [WAV](docs/duet.wav)나 합주 링크로 나눌 수 있어요. 링크에는 곡명이 들어가지 않아요.

## 내 앱과 친구 앱, 한 AI가 같이 골랐을까?

[12월 20일 짝 맞히기](https://juljulpang.pages.dev/#pair-2026-12-20)에서 각자 음악 앱을 하나씩 고르세요. 한 답에서 둘을 찾으려면 2위까지 보면 될까요? 3위까지 봐야 할까요? 어느 AI도 두 앱을 3위 안에 같이 넣지 않았을까요?

<p>
  <a href="docs/duo-pick.png"><img src="docs/duo-pick.png" width="31%" alt="각자 하나씩, YouTube Music과 Spotify를 선택"></a>
  <a href="docs/duo-past.png"><img src="docs/duo-past.png" width="31%" alt="12월 13일에는 두 앱을 함께 보려면 3위까지 읽어야 한다"></a>
  <a href="docs/duo-pair.png"><img src="docs/duo-pair.png" width="31%" alt="12월 20일에는 제미나이가 두 앱을 1위와 2위에 함께 놓았다. 아래에는 고른 곡을 찾는 두 링크가 있다"></a>
</p>

**여섯 AI가 저마다 고른 상위 세 앱은 한 곳도 바뀌지 않았는데, 2위 안에서 만나는 짝은 2쌍에서 4쌍으로 늘었어요.** 두 날짜를 눌러 실제 순위를 비교해 보세요. 제미나이에서 Spotify가 3위에서 2위로 올라 YouTube Music과 한 쌍이 됐어요. 네이버 AI 브리핑에서는 네이버 바이브가 올라 Melon과 짝이 됐고요.

여섯 앱으로 만드는 서로 다른 15쌍 중 8쌍만 같은 답에서 3위 안에 함께 나와요. 각 답을 3위까지만 읽는다면 나머지 7쌍은 여러 답을 봐야 모을 수 있어요. 예를 들어 클로드의 12월 20일 답은 FLO가 3위, Spotify가 4위라 한 칸 더 읽으면 둘 다 보이지만 게임은 3위까지만 세요. [각 쌍을 계산하는 코드](public/lib/pairs.mjs)는 한 AI의 두 순위 중 더 뒤의 순위를 구한 뒤 여러 답 중 가장 앞선 값을 찾아요.

대결에서 곡을 담고 **앱 짝 맞히기**를 누르면 답을 확인하고 둘이 고른 곳에서 같은 곡을 각자 찾을 수 있어요. 비겼다면 위쪽의 1P와 2P 곡을 눌러 바꾸세요. 창을 닫았다 열어도 방금 고른 곡으로 시작해요. 한 쌍의 첫 답만 기록하고, 새 측정으로 판이 바뀌면 다시 시작해요. 브라우저 저장을 막아도 현재 화면에서는 풀 수 있어요.

[출처: GenRank.com](https://www.genrank.com/ko-kr/q/entertainment-musicstreaming-best-general-2) 한국어 전국, 2026년 12월 13일과 20일 측정. 두 시점의 추천 순서를 비교했어요. 질문 원문은 새 측정이 나올 때 바뀔 수 있어요.

## 여섯 AI의 추천을 2위까지만 읽는다면?

[두 주 직접 풀기](https://juljulpang.pages.dev/#dig-2026-12-20)　 [20초 플레이 보기](docs/dig.webp)　 [두 주의 합주 듣기](docs/weeks.wav)

“최신 가요 듣기 좋은 음원 앱 추천해 줘”에 대한 답을 봤어요. 일주일 사이에 여섯 AI가 각각 꼽은 상위 세 앱은 그대로였어요. **순서만 바뀌었더니 앱은 더 빨리 찾고, 합주는 더 길어졌어요.**

| 같은 질문, 같은 여섯 AI | 2026.12.13 | 2026.12.20 |
| --- | ---: | ---: |
| 모두 2위까지만 읽으면 만나는 앱 | 3개 | 5개 |
| 순서대로 열어 여섯 앱을 모두 찾는 데 필요한 최소 횟수 | 9번 | 7번 |
| 18칸을 남김없이, 같은 이름끼리 함께 연주하는 최소 길이 | 6박 | 8박 |

<p>
  <a href="docs/needle-old.png"><img src="docs/needle-old.png" width="31%" alt="12월 13일은 세 줄을 3위까지 읽어야 여섯 앱을 모두 찾는다"></a>
  <a href="docs/needle-new.png"><img src="docs/needle-new.png" width="31%" alt="12월 20일은 네이버 AI 브리핑 2칸, 클로드 3칸, 제미나이 2칸으로 성공한다"></a>
  <a href="docs/band.png"><img src="docs/band.png" width="31%" alt="다른 세 줄을 골라도 여섯 앱이 모이는지 확인하고 합주를 듣는 화면"></a>
</p>

선곡전이 끝나면 위쪽에 **찾기 9→7칸, 합주 6→8박**이 떠요. 누르면 [두 주의 무대](https://juljulpang.pages.dev/#trio-2026-12-20)에서 듣기와 찾기를 고를 수 있어요. 사진과 같은 12월 두 주에 나온 기록이에요.

**9칸 → 7칸 찾기**를 고르고 한 줄을 누를 때마다 1위부터 한 칸씩 열려요. **12월 20일에는 딱 한 조합만 일곱 칸에 성공해요.** 세 줄로 모두 찾았다면 **이 셋으로 합주하기**를 누르세요. 여섯 곳을 다 연주하는 [두 주의 악보](docs/notes.png)와 비교할 수도 있어요.

<details>
<summary>일곱 칸의 답과 두 박이 더 필요한 이유</summary>

1~3위 안에 FLO를 꼽은 곳은 클로드뿐이고 3위예요. 네이버 바이브는 네이버 AI 브리핑에서만 2위예요. 두 줄을 읽어도 YouTube Music과 Spotify가 남습니다. 두 앱을 2위까지 한꺼번에 보여 주는 곳은 제미나이뿐이에요. 그래서 3 + 2 + 2입니다. 지난주에는 바이브와 Spotify를 보려면 각각 세 칸이 필요했어요.

모두 연주할 때는 Melon이 YouTube Music과 Spotify의 앞, 사이, 뒤에 각각 나와요. 세 이름만 맞춰도 다섯 박이 필요하고 나머지 세 앱에 한 박씩 더 들어요. [모든 조합을 세는 법](docs/guide.md#일곱-칸의-답)과 [최소 여덟 박인 이유](docs/guide.md#여섯-앱을-여덟-박에)를 적어 뒀어요.

</details>

[출처: GenRank.com](https://www.genrank.com/ko-kr/q/entertainment-musicstreaming-best-general-2) 한국어 전국 측정, 2026년 12월 13일(7.1)과 20일(7.2). 같은 질문의 1~3위만 비교했어요. [매주 바뀌는 미션](https://juljulpang.pages.dev/#trio)과 [두 주의 합주](https://juljulpang.pages.dev/#trio-2026-12-20)도 열어 보세요.

## 한 번만 덜 눌렀다면?

[사진 속 대결](https://juljulpang.pages.dev/#encore-2026-12-20)에서 한 줄은 AI 한 곳이 추천한 순서예요. 1위가 맨 아래에 있어요. [2P의 판](docs/choice.png)은 왼쪽 GPT가 클로드로 바뀌었어요. 맨 아래는 똑같은데 가장 빠른 첫 수는 반대예요.

| 왼쪽 줄 | 1위 | 2위 | 3위 | Melon부터 | YouTube Music부터 |
| --- | --- | --- | --- | --- | --- |
| GPT | Melon | YouTube Music | Spotify | **최소 6번** | 최소 7번 |
| 클로드 | Melon | 지니뮤직 | FLO | 최소 7번 | **최소 6번** |

[13 대 12 결과](https://juljulpang.pages.dev/#mix/2026-12-20/0/2000112.220100.000112.220100)에서 **1P 첫 수부터 다시 두기**를 누르세요. [오른쪽 노란 젤리 대신 왼쪽 분홍 젤리](docs/retry-start.png)부터 누르면 세 번 연속 두 개씩 터져요. 여섯 번에 끝내면 [연습 합계는 12 대 12](docs/retry-done.png)가 됩니다. 실제 선곡권은 2P에게 남아요.

[첫 수별 풀이](docs/why.png)　 [이번 주 한 수](https://juljulpang.pages.dev/#monday)　 [세 줄 고르기 13초 플레이](docs/trio.webp)

## 폰을 돌려도 같은 판이에요

<p>
  <a href="docs/mix-small.png"><img src="docs/mix-small.png" width="26%" alt="320×480 세로 화면에서 두 사람이 한 곡씩 고른 동점 결과"></a>
  <a href="docs/needle-wide.png"><img src="docs/needle-wide.png" width="68%" alt="568×320 가로 화면. 왼쪽에 날짜와 남은 수, 오른쪽에 AI 여섯 줄이 있다"></a>
</p>

세로에서는 젤리 아래에 손가락 안내를 뒀어요. [가로에서는 왼쪽에 차례와 목표, 오른쪽에 젤리](docs/wide.png)가 보여요. [동점 화면](docs/mix-wide.png)에서도 두 곡을 따로 찾을 수 있습니다. 사진은 모바일 크기의 Chromium에서 직접 플레이한 화면이에요. [Chromium과 WebKit 검사](tests/duet-browser.mjs)에서 화면을 돌리고 버튼 가운데를 눌러 봅니다.

## 혼자 풀거나 다른 추천이 궁금하다면

[피자](https://juljulpang.pages.dev/question/pizza/)나 [영화 구독](https://juljulpang.pages.dev/question/movie/)으로 일곱 판을 시작하세요. 숫자 키 1~4로 누르고 Z로 한 수 되돌릴 수 있어요. 친구에게 같은 코스를 보낼 수도 있어요.

[영화와 음악, 웹소설](https://juljulpang.pages.dev/category/leisure/)에서 [음악 앱 질문](https://juljulpang.pages.dev/question/music/)을 고르거나 [FLO](https://juljulpang.pages.dev/brand/music/2981e5008e5d/)처럼 이름부터 열어 보세요. 12월 20일 음악 앱 추천은 6위까지 넓히면 아홉 앱이에요. 2위 안에 한 번이라도 나온 앱은 다섯 개입니다. [누가 가장 먼저 추천했는지](docs/music-query.png)와 측정 주, 원문은 게임 아래에 있어요.

## 순서가 판이 되기까지

[판 생성기](public/lib/levels.mjs)가 여러 답변에서 실제 순서를 보존해 줄을 만들고, [풀이 코드](public/lib/game.mjs)가 각 줄에서 몇 개를 지웠는지 기억하면서 가장 적은 횟수를 찾습니다. 원래 순위가 빠져 있으면 뒷순위를 앞으로 당기지 않습니다. 추천 순서는 판매량이나 품질을 뜻하지 않습니다.

젤리와 로고는 [SVG](public/lib/art.mjs), 터지는 효과는 [Canvas](public/lib/effects.mjs), 배경음은 [Web Audio](public/lib/music.mjs), 두 사람의 합주는 [직접 합성한 소리](public/lib/chorus.mjs)로 만들었습니다. 제목 글꼴은 [Jua](https://github.com/google/fonts/tree/main/ofl/jua)에서 필요한 글자를 추려 [OFL 1.1](public/jua.txt)에 따라 함께 제공합니다. 공개판은 Cloudflare Pages에서 동작하고, 매주 월요일 오전 9시 이후 첫 접속 때 새 자료를 확인합니다. 새 판이 준비될 때까지 지난 측정 날짜를 표시합니다.

[주소별 제목과 설명](server/site/model.mjs), [첫 HTML과 원문 링크](server/site/html.mjs), [공유 그림 생성](server/site/build.mjs)은 같은 판을 사용해요. [여가](https://juljulpang.pages.dev/category/leisure/), [음악 앱](https://juljulpang.pages.dev/question/music/), [FLO](https://juljulpang.pages.dev/brand/music/2981e5008e5d/)를 각각 열면 설명과 첫 판이 달라집니다. [사이트맵](https://juljulpang.pages.dev/sitemap.xml)에서 현재 주소를 볼 수 있어요.

<p>
  <a href="docs/empty.png"><img src="docs/empty.png" width="31%" alt="결과가 없을 때의 안내와 새 판 확인"></a>
  <a href="docs/slow.png"><img src="docs/slow.png" width="31%" alt="데이터를 기다리는 동안 표시하는 안내"></a>
  <a href="docs/retry.png"><img src="docs/retry.png" width="31%" alt="연결에 실패한 뒤 다시 시도할 수 있는 화면"></a>
</p>

[빈 판](docs/empty.png)에서는 새 측정을 확인할 수 있어요. [느린 연결](docs/slow.png)에서는 기다리는 동안 안내가 뜨고, [서버 오류](docs/retry.png)에서는 **다시 시도**를 눌러 재개합니다. 게임 파일이 열리지 않을 때는 **게임 다시 열기**를 누르세요.

[게임 규칙과 개발 가이드](docs/guide.md)에서 판을 고르는 방법과 테스트, 빌드 과정을 볼 수 있어요.
