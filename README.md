# 줄줄팡!

**[지금 한 판 하기](https://juljulpang.pages.dev/)**　 [피자](https://juljulpang.pages.dev/question/pizza/)　 [영화 구독](https://juljulpang.pages.dev/question/movie/)　 [커피](https://juljulpang.pages.dev/question/cafe/)

같은 질문을 해도 AI마다 추천하는 순서가 다릅니다. 그 순서를 그대로 쌓으면 어떤 퍼즐이 나올까 싶어서 만들었어요.

AI 하나가 젤리 한 줄입니다. 맨 아래에서 하나를 누르면 다른 줄 맨 아래에 있는 같은 이름도 함께 터집니다. 일곱 판을 최대한 적게 눌러 비워 보세요.

<p>
  <img src="docs/first.png" width="31%" alt="첫 판에서 피자헛 하나와 도미노피자 두 개를 고르는 화면">
  <img src="docs/choice.png" width="31%" alt="첫 수를 바꿨을 때 두 경로의 횟수와 점수를 비교하는 화면">
  <img src="docs/replay.png" width="31%" alt="다시 풀어 다섯 번에 400점을 받은 화면">
</p>

## 하나부터 터뜨리는 게 더 빠를 때

위 화면에서 도미노피자 두 개가 나란히 보입니다. 바로 터뜨리고 싶은데, 왼쪽 피자헛 하나를 먼저 빼면 그 위의 도미노피자가 내려와요. 이제 세 개를 한 번에 터뜨릴 수 있습니다.

첫 수 하나만 바꿨는데 여섯 번에 300점이던 판을 다섯 번에 400점으로 끝낼 수 있어요. 결과에서 두 선택을 누르면 어느 AI의 몇 번째 추천이 차이를 만들었는지 볼 수 있습니다.

2026년 12월 20일에 측정한 [피자 질문](https://www.genrank.com/ko-kr/q/restaurant-brands-best-general-2)으로 만든 판입니다. 추천 순서가 바뀌면 공략도 달라집니다. 출처: GenRank.com

## 같이 해 볼 것

- **주제별 비교**에서 두 이름을 골라 맞춤판을 만듭니다. 둘의 순서가 서로 뒤집힌 답변이 있으면 먼저 보여 줍니다.
- 판을 비우고 **첫 수를 바꾸면** 어떤 일이 생기는지 비교해 보세요. 더 높은 기록은 남습니다.
- 일곱 판을 마치면 친구에게 같은 코스를 보내거나 기록 카드를 저장할 수 있어요. 기록은 브라우저에만 남습니다.
- 맨 왼쪽부터 숫자 키 1~4로 누르고 Z로 한 수 되돌릴 수 있어요. 배경음악과 효과음은 처음에 꺼져 있습니다.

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

## 순서가 판이 되기까지

[GenRank API v2](https://www.genrank.com/data/api)의 한국어 전국판에서 [질문 8개](public/lib/catalog.mjs)를 읽습니다.

| API 요청 | 게임에서 쓰는 곳 |
| --- | --- |
| `GET /api/v2/runs?language=ko&scope=national&weeks=4` | 완료된 측정 주 확인 |
| `GET /api/v2/questions/{slug}/results?language=ko&week=YYYY-MM-DD` | 질문, AI별 이름과 순번, 답변별 공통 인용 도메인 |

[판 생성기](public/lib/levels.mjs)가 여러 답변에서 실제 순서를 보존해 줄을 만들고, [풀이 코드](public/lib/game.mjs)가 각 줄에서 몇 개를 지웠는지 기억하면서 가장 적은 횟수를 찾습니다. 원래 순위가 빠져 있으면 뒷순위를 앞으로 당기지 않습니다. 추천 순서는 판매량이나 품질을 뜻하지 않습니다.

젤리와 로고는 [SVG](public/lib/art.mjs), 터지는 효과는 [Canvas](public/lib/effects.mjs), 음악은 [Web Audio](public/lib/music.mjs)로 만들었습니다. 공개판은 Cloudflare Pages에서 동작하고, 매주 월요일 오전 9시 이후 첫 접속 때 새 자료를 확인합니다. 새 판이 준비될 때까지 지난 측정 날짜를 표시합니다.

[게임 규칙, 브라우저 테스트, 빌드와 배포 방법](docs/guide.md)
