# 행선지

**약속까지 12분, 커피 줄에 몇 분까지 서도 될까요?**

[행선지 열기](https://juljulpang.pages.dev/)　[320px 화면](docs/meet-compact.png)　[큰 화면](docs/meet-wide.png)　[사용 가이드](docs/guide.md)

지하철 출구와 약속까지 남은 시간을 고르면 [GenRank.com의 저가 커피 추천](https://www.genrank.com/ko-kr/q/cafes-transactional-general) 중 걸어서 다녀올 수 있는 지점과 출발 기한을 보여 줘요. 경복궁역 1번 출구에서 **주문 3분**을 눌러 보세요. 4분까지는 컴포즈커피, 5분이면 메가커피로 바뀌어요. [3위까지는 늦어도 5위라면 다녀오는 출구](#주문-2분-차이로-어디가-달라질까)도 있어요.

## 직접 실행하기

Node.js 24를 권장해요. 최소 버전은 22.13이에요. 아래 명령은 키나 외부 패키지 없이 실행돼요.

```sh
git clone https://github.com/ehs208/genrank-juljulpang.git
cd genrank-juljulpang
npm test
npm run study:coffee
npm start
```

| [GenRank.com API v2](https://www.genrank.com/data/api) | 쓰는 곳 |
| --- | --- |
| `GET /api/v2/runs?language=ko&scope=national&weeks=4` | 전국 한국어 측정이 끝난 주 확인 |
| `GET /api/v2/questions/{slug}/results?language=ko&week=YYYY-MM-DD` | [질문별](public/lib/catalog.mjs) AI 추천 순서와 이름, 원문 주소 확인 |

[로컬 화면](http://127.0.0.1:3000/)을 열어 보세요. 공개판은 주별 API 응답의 추천 순서로 후보를 고릅니다. 키가 없으면 [위 사례의 질문과 순서](public/lib/coffeesample.mjs)를 써요. `npm run study:coffee`는 출구별로, `npm run study`는 두 사람이 출발하는 역 조합별로 계산해요. 휴대폰에서는 공개판을 쓰세요.

새 자료는 서버에서 받아요. 서버를 멈추고 `cp -n .env.example .env`를 실행한 뒤 [개인 키](https://www.genrank.com/api-key)를 로컬 `.env`의 `GENRANK_API_KEY`에 넣으세요. `npm run check:live`로 확인하고 `npm start`로 다시 열어요.

공개판은 월요일 오전 9시(한국 시간) 이후 들어온 요청에서 새 주를 확인해요. 새 자료가 검사를 통과하면 첫 HTML과 공유 그림, 검색 페이지도 바뀌어요. [실행과 배포 가이드](docs/guide.md#실행)에서 브라우저 검사와 공개판 빌드 방법을 볼 수 있어요. [연결 오류와 재시도, 주소별 공유 그림](docs/guide.md#작은-화면과-연결-문제)도 확인해 보세요.

## 주문 2분 차이로 어디가 달라질까?

<p>
  <img src="docs/meet-early.png" width="31%" alt="경복궁역 1번 출구에서 컴포즈커피까지 왕복 11분. 걷기 6분, 주문 3분, 여유 2분">
  <img src="docs/meet-order.png" width="31%" alt="주문 4분까지 컴포즈커피, 5분과 6분은 메가커피, 7분부터는 시간 부족">
  <img src="docs/meet-again.png" width="31%" alt="같은 출구에서 주문에 5분을 잡으면 12분 안에 메가커피에 갈 수 있어요">
</p>

[2026년 12월 27일 주 AI 추천](https://www.genrank.com/ko-kr/q/cafes-transactional-general)과 1,511개 출구의 보행 경로를 맞춰 봤어요. 분당 75m로 걷고 여유 2분을 남겨요. AI 한 곳 이상에서 3위 안에 든 브랜드 중, 주문 3분을 잡고 12분 안에 다녀올 수 있는 출구는 921곳이에요. 모든 후보의 주문 시간이 5분으로 늘면 그중 **100곳은 추천 지점이 바뀌고 346곳은 3위 안에 후보가 없어요.** 나머지 475곳은 같은 지점에 갈 수 있어요.

그럼 346곳에선 커피를 포기해야 할까요? **6위까지 보면 14곳은 다시 가능**을 펼쳐 보세요. [둔촌동역 1번 출구](https://juljulpang.pages.dev/#trip/coffee/3563cb9a90/65.1.12.3.2.75)에서 주문 시간을 5분으로 바꾸면 3위 안에서는 늦지만 5위 우지커피는 왕복 11분이에요. 이 14곳은 시간과 출구를 그대로 두고 추천 순위만 넓힌 결과예요.

**시계 시작**을 누르고 가게에서 **줄 서기 시작**, **커피 받았어요**로 재 보세요. 4분 2초가 걸렸다면 이 출구의 주문 시간을 5분으로 저장할 수 있어요. 시계를 마칠 때 **끝내고 주문 5분 적용**을 누르면 새 조건으로 계산해요. 매장마다 줄이 달라요. 저장한 값은 이 출구의 모든 후보를 비교할 때 쓰는 예상 시간이에요. [측정과 저장 방법](docs/guide.md#주문-시간-재기)을 확인하세요.

## 1분 뒤엔 컴포즈, 2분 뒤엔 메가

경복궁역 1번 출구에서 친구를 만나기 12분 전이에요. **1분 뒤** 바로 출발하면 컴포즈커피 경복궁점에 다녀올 수 있어요. **2분 뒤**에는 10분이 남아 왕복 11분인 컴포즈는 늦어요. **길 보기**로 메가커피 경복궁역점까지 편도 145m를 확인해 보세요.

<p>
  <img src="docs/meet-later.png" width="31%" alt="2분 뒤 10분이 남으면 1번에서 메가커피까지 왕복 9분, 출발까지 1분 여유">
  <img src="docs/meet-later-walk.png" width="31%" alt="경복궁역 1번 출구에서 메가커피 경복궁역점까지 편도 145m">
</p>

빽다방은 21m 더 가까워요. 그런데 왜 메가일까요? 분당 75m로 걷고 편도 시간을 분 단위로 올리면 두 곳 다 2분이에요. 걷기 4분에 주문 3분과 여유 2분을 더하면 둘 다 왕복 9분이에요. 그중 메가만 AI 1위 표를 받았어요. 주문에 5분이 걸리면 두 곳 모두 늦어요.

## 1위 표와 출구 수가 뒤집혀요

2026년 12월 27일 주 자료예요. 지점 아래 **AI 1위** 표 수를 누르면 지금 설정한 시간에 맞는 출구 수가 나와요. **브랜드 원문**은 해당 브랜드로, 측정 주 옆 **출처**는 질문으로 바로 연결돼요.

| AI 추천과 보행 경로 대조 | 1위 표 | 12분 내 왕복 | 2분 기다린 뒤 10분 내 왕복 |
| --- | ---: | ---: | ---: |
| [컴포즈커피](https://www.genrank.com/ko-kr/e/컴포즈커피) | 4표 | 355곳 | 186곳 |
| [메가커피](https://www.genrank.com/ko-kr/e/메가커피) | 1표 | 652곳 | 328곳 |
| 둘 중 한 곳 이상 | | **794곳** | **458곳** |

1,511개 출구에서 같은 출구로 돌아오는 길을 비교했어요. 두 곳 다 갈 수 있는 출구는 마지막 줄에서 한 번만 셌어요. 원문 여섯 답의 1위 표는 4 대 2예요. 네이버 AI탭은 1~6위에 메가커피 한 브랜드만 남아, 두 브랜드 이상이 나온 다섯 답으로 비교했어요. [집계 방법과 한계](docs/guide.md#출구별-보행-거리)를 확인하세요.

## 친구와 정하고 다음에 다시 쓰기

- **친구에게 묻기**에서 만날 출구를 정하세요. 질문을 복사하거나 공유하면 그때부터 시간이 줄어요. 출구를 옮기는 시간은 따로 잡으세요. [늦은 답장이 왔다면](docs/meet-rescue.png) 처음 약속 시각을 지키면서 다른 지점을 제안할 수 있어요.
- **12분 저장**을 누르면 다음에도 같은 출구에서 시작해요. 오늘은 10분만 남았다면 메가로 가거나 평소 12분으로 복원하세요. 타이머는 앱 안에서만 보여요.
- [당산역 4번에서 10분](https://juljulpang.pages.dev/#trip/coffee/3563cb9a90/49.4.10.3.2.75)이면 구글이 3위로 꼽은 더리터만 가능해요. 그 답을 빼면 후보가 사라져요. [전주와 비교](docs/meet-week.png)해도 달라져요.

## 주소와 업데이트

- [더리터](https://juljulpang.pages.dev/brand/cafe/5bc1f6df0332/), [저가 커피 질문](https://juljulpang.pages.dev/question/cafe/), [먹거리와 커피](https://juljulpang.pages.dev/category/food/)는 각각 따로 열고 공유할 수 있어요. [첫 HTML](server/site/html.mjs)에 주소마다 제목과 설명, 공유 그림 및 측정 결과가 들어가요.
- [빈 응답](docs/meet-empty.png), [응답 지연](docs/meet-delay.png), [연결 오류](docs/meet-error.png) 때는 마지막으로 확인한 자료를 남기고 **다시 확인**을 보여 줘요. **새 주 열기**나 **수정된 추천 열기** 뒤 같은 탭을 새로고침해도 역과 출구, 시간과 다른 출구 허용 여부가 그대로예요. [갱신 검사](tests/coffee-update-browser.mjs)에서 느린 응답과 복구, 갱신 뒤의 답장과 출발을 재현해요.

<details>
<summary>주간 자료가 늦거나 비었을 때의 실제 화면</summary>

같은 화면에서 갱신 요청에 빈 응답과 지연, 서버 오류를 각각 재현했어요. 마지막 측정 주와 계산 결과를 남기고 아래에 다시 확인할 방법을 표시해요.

<p>
  <img src="docs/meet-empty.png" width="31%" alt="빈 응답으로 자료 부족을 알리고 이전 측정을 유지">
  <img src="docs/meet-delay.png" width="31%" alt="응답 지연 안내와 다시 확인">
  <img src="docs/meet-error.png" width="31%" alt="연결 오류가 나도 마지막으로 확인한 주의 계산 표시">
</p>

</details>

## 자료와 기록

- 서울 지하철 1~8호선 일부 240개 역, 1,511개 출구가 대상이에요. 실시간 영업이나 줄 길이는 알 수 없어요. **길 보기**에서 매장과 실제 입구를 확인해 주세요.
- [서울교통공사](https://data.seoul.go.kr/dataList/OA-12034/S/1/datasetView.do), [소상공인시장진흥공단](https://www.data.go.kr/data/15083033/fileData.do), [© OpenStreetMap 기여자](https://www.openstreetmap.org/copyright)의 자료와 [GraphHopper](https://github.com/graphhopper/graphhopper)를 사용해요. [출구별 보행 경로](public/lib/exitwalks.mjs)와 [매장 자료](public/lib/coffeestops.mjs)는 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)으로 공개해요.
- 내 출구와 타이머는 이 기기에 저장해요. 공유한 주소의 `#` 뒤에 있는 장소와 시간 조건은 받는 사람도 볼 수 있어요. 방문자 번호 없이 화면별 동작 횟수만 합산해요. [집계 방법과 보관 기간](docs/guide.md#이용-통계)을 확인하세요.

## 같이 만든 것들

[둘이 만날 역 찾기](https://juljulpang.pages.dev/#trip/meet)　[섬 여행 투표](https://juljulpang.pages.dev/#trip)　[줄줄팡 게임](https://juljulpang.pages.dev/?play)
