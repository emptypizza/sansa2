# 가을 산사의 첫 산책

## 기준 화면과 계획

출발점은 `fefc788`이다. 1440×900과 390×844에서 입구, 청연당, 연못 벤치를 먼저 촬영했다. 입구에서는 발밑의 흙과 오른쪽 돌길이 갈라졌다. 지도에서 청연당을 고르면 불단 앞 향로에 도착했고, 연못의 기본 도착점에서는 가장 가까운 벤치가 약 5m 떨어져 있었다. 기존의 방석·다리·좌석은 그대로 쓸 수 있었다.

조사 후 다음 순서로 작업했다. 입구에서는 동자승과 걷고 싶은 돌길, 그 끝의 지붕을 한 화면에 두었다. 다음으로 길을 비켜 선 인물 한 명과 기존 지도 목적지를 연결했다. 청연당 도착점을 앞줄 방석 곁에 두고, 연못에서는 가까운 벤치까지 걸어가 자리를 잡게 했다. 마지막으로 이 동선을 정적 배포본과 Node 채널에서 각각 재생했다.

## 사례에서 가져온 설계 판단

| 사례 | 제작진 자료나 실행 화면에서 관찰한 점 | 산사에 적용한 결정 |
| --- | --- | --- |
| GGHF ISLAND | 실제 브라우저에서 인물의 뒤를 따라 걷고 가까이 있는 인물의 대화가 열린다. 지정된 버전의 소스는 카메라와 주시점을 각각 보간하고, 대화 거리 안의 최근접 인물을 먼저 고른다. 인물과 시설 표지가 좁은 화면에 함께 들어오기도 한다. [실행 화면](https://emptypizza.github.io/#island) · [카메라와 대화 코드](https://github.com/emptypizza/emptypizza.github.io/blob/e13f825b544624c9e587c4234488580c28b5e0cd/assets/js/island.js) | 섬의 구면 좌표 대신 산사의 평면 지형 위에서 추적한다. 근접 버튼과 표식이 같은 대상을 참조하고, 화면 테두리·다른 표식·조작 영역에 걸리는 표식은 감춘다. |
| A Short Hike | 표시된 산길을 따라 정상으로 가는 도중 다른 등산객을 만나거나 자유롭게 길을 벗어날 수 있다. 개발자의 GDC 발표는 작은 공간에서의 레벨 디자인과 플레이어 기대 설정을 다룬다. [게임 소개](https://ashorthike.com/) · [Adam Robinson-Yu의 GDC 발표](https://www.gdcvault.com/play/1026613/) | 첫 목적지를 처마로 먼저 보여 주고, 도담은 길의 한쪽에서 기다린다. 대화를 건너뛰거나 안내 도중 멈춰도 그 자리에서 방향을 정할 수 있다. |
| Lil Gator Game | 섬을 돌아다니며 언덕 곳곳의 친구를 발견하는 구조다. 위치 자체가 다음 사람을 만날 이유가 된다. [퍼블리셔의 게임 소개](https://www.playtonicgames.com/game/lil-gator-game/) | 회색 옷의 플레이어와 도담의 적갈색 승복·합장 자세를 구분해 이름표가 뜨기 전에도 말을 걸 상대를 발견하도록 했다. |
| Alba: A Wildlife Adventure | 환경 제작진은 세로 화면에서 엄지 하나로 이동하는 뒤따르기 카메라와 시야각을 함께 조정했다. 플레이어가 풍경 자체를 촬영할 때를 고려해 장소의 구도도 설계했다. [환경 제작기](https://ustwogames.co.uk/news/the-environment-art-of-alba-a-wildlife-adventure/) | 모바일에서 바닥 터치로 첫 장소까지 걸을 수 있게 했다. 벤치는 착석한 동자승 너머로 연꽃과 수면이 보이는 구도로 전환하고, 사진은 같은 3D 렌더에서 바로 저장한다. |

## 재현

Node 모드는 저장소에서 `node server.mjs`로 실행한다. 정적 모드는 [실행과 배포](../../README.md#실행과-배포)의 명령으로 `/sansa2/`에 마운트한다. 브라우저 검사에는 설치된 Chrome과 Playwright Core를 사용했다. `PLAYWRIGHT_MODULE`은 별도로 설치한 모듈의 ESM 진입점을 가리킬 수 있다.

```sh
node scripts/verify-first-walk.mjs http://localhost:4173/ desktop /tmp/sansa-node
node scripts/verify-first-walk.mjs http://127.0.0.1:4174/sansa2/ mobile /tmp/sansa-solo
node scripts/verify-first-walk.mjs http://localhost:4173/ desktop /tmp/sansa-perf benchmark
```

## 바뀐 파일

| 파일 | 동선에서 맡는 일 |
| --- | --- |
| [world.mjs](../../public/world.mjs) | 산문 안쪽 출발점, 도담의 위치와 모델, 청연당 편액, 해안과 원경을 구성한다. 뒤따르기, 장애물 회피, 모션 감소, 벤치 어깨 너머 사진 구도를 계산한다. |
| [app.mjs](../../public/app.mjs) · [world-labels.mjs](../../public/world-labels.mjs) | 하나의 근접 판정으로 이름표·행동·입력을 연결한다. 대화와 지도는 같은 청연당 이동 함수를 사용한다. 대화가 닫힐 때 조작할 수 있는 요소로 포커스를 돌려준다. |
| [index.html](../../public/index.html) · [style.css](../../public/style.css) | 지도와 수행 조작의 터치 영역, 대화창, 사진 버튼, 화면 크기에 맞는 이름표를 정의한다. |
| [runtime-mode.mjs](../../public/runtime-mode.mjs) · [server.mjs](../../server.mjs) · [cafe-panel.mjs](../../public/cafe-panel.mjs) | 정적 방문자는 API 없이 혼자 산책한다. 공동 행동에는 이용 환경을 표시하고 개인 초대 카드를 열 수 있다. Node는 승인된 좌석 상태만 다른 방문자에게 보낸다. |
| [Pages 워크플로](../../.github/workflows/pages.yml) | 모듈 문법, 모델과 라이선스를 확인해 `public/`을 업로드한다. [GitHub Pages 공식 배포 문서](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages) |
| [브라우저 재현 스크립트](../../scripts/verify-first-walk.mjs) | 실제 클릭·키 입력·터치로 첫 산책과 예외 상황을 재생하고 프레임 간격과 다운로드 파일을 측정한다. |

[플레이 결과와 전후 캡처](PLAYTEST.md)

## 공개 배포와 검사

배포 커밋은 [feb7d3e](https://github.com/emptypizza/sansa2/commit/feb7d3efd1823eca51992765c4473f0f43787388)이다. [GitHub Actions 실행](https://github.com/emptypizza/sansa2/actions/runs/46106349968)에서 빌드와 게시가 성공한 뒤 [공개 산사](https://emptypizza.github.io/sansa2/)에서 다시 입장했다.

공개 데스크톱과 모바일 모두 입구에서 도담에게 다가가 대화했다. 안내를 취소하고 다시 청연당까지 걸어 방석에 앉아 절과 염주를 수행했다. 이어서 연못 벤치에 앉아 PNG를 저장하고 일어나 재입장했다. 데스크톱은 남쪽 다리와 탑돌이, 합장, 목탁도 확인했다. 공개 사이트의 33개 파일 모두 배포 커밋과 SHA-256이 일치했다. [공개 데스크톱 플레이](live-desktop-route.json) · [공개 모바일 플레이](live-mobile-route.json) · [배포 파일·음원·대체 화면](modes/public-log.json)
