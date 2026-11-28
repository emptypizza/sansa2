# 한글 키보드와 모바일 조이스틱 검증

2026년 11월 28일에 Chrome 158.0.8127.38로 로컬 정적 사이트와 [공개 산사](https://emptypizza.github.io/sansa2/)에서 같은 입력을 재생했다. 데스크톱은 1440×900, 터치 화면은 세로 390×844와 가로 844×390 에뮬레이션이며 픽셀 비율은 1이다. 한국어 키 값과 물리 키 코드, IME 합성, 다중 터치 포인트는 Chrome DevTools Protocol로 전달했다.

| 대상 | 확인한 동작 | 결과 |
| --- | --- | --- |
| 한글 키보드 | `ㅈ·ㅁ·ㄴ·ㅇ`과 `KeyW·KeyA·KeyS·KeyD` 조합으로 앞·왼쪽·뒤·오른쪽 이동. 누름과 뗌 사이 한영 전환, IME의 `Process` 키, W와 ↑의 독립적인 해제 | 네 방향 모두 이동했다. 눌린 키의 언어가 달라져도 멈췄고, W를 먼저 떼면 ↑로 계속 전진했다. [공개](live/desktop.json) · [로컬](local/desktop.json) |
| 포커스와 텍스트 | 이동 중 지도 열기와 닫기, 다른 문서로 포커스 이동, 초대 카드에 자모와 조합 중인 한글 입력 | 포커스를 잃으면 정지했다. 닫힌 지도의 포커스는 지도 버튼으로 돌아갔고, 카드에는 `ㅈㅁㄴㅇ산사`가 입력됐다. [데스크톱 기록](live/desktop.json) |
| 모바일 보행 | 왼쪽에 손가락을 놓고 짧게·길게·대각선으로 밀기. 걷는 동안 오른손으로 화면 돌리기, 손을 떼거나 터치 취소하기 | 조이스틱이 손가락 위치에 나타났고 검사 위치에서 HUD 버튼과 겹치지 않았다. 긴 입력과 대각선 모두 약 3.34~3.36 월드 단위/초였다. 오른손 드래그로 카메라가 약 12.3° 도는 동안 보행이 이어졌다. [세로 화면](live/portrait-walk.jpg) · [가로 화면](live/landscape-walk.jpg) |
| 모바일 보기와 상호작용 | 짧은 바닥 터치, 오른쪽 끌기, 두 손가락 확대, 포커스 이탈. 조이스틱으로 도담에게 가서 청연당 안내 이동을 시작하고 취소하기 | 핀치로 인물의 화면 높이가 세로에서 약 209→268px로 커졌고 월드 좌표는 유지됐다. 대화와 수행을 열고 닫은 뒤에도 제자리에서 조작할 수 있었다. [세로 기록](live/portrait.json) · [가로 기록](live/landscape.json) · [도담과 대화](live/portrait-guide.jpg) |

공개 3개 프로필과 로컬 정적 3개 프로필에서 API 요청 및 HTTP·페이지 오류는 모두 0건이었다. Node의 두 세션에서도 다른 방문자의 이동과 손을 뗀 뒤 정지를 확인했다. [로컬 세로](local/portrait.json) · [로컬 가로](local/landscape.json) · [Node 방문객 기록](local/node-peer.json)

공개 주소에서는 입구에서 한글 물리 키 또는 터치 조이스틱으로 직접 도담을 찾은 뒤 청연당의 절과 염주, 연못 벤치의 사진 저장·기립까지 한 세션으로 이어서 검증했다. [모바일 전체 산책](live/mobile-route-manual.json) · [데스크톱 전체 산책](live/desktop-route-manual.json)

배포 버전은 `a9ceb3c`이다. 공개 주소의 HTML, CSS, 이동 입력 및 월드 모듈이 로컬 배포본과 바이트 단위로 일치했다. [GitHub Pages 배포 기록](https://github.com/emptypizza/sansa2/actions/runs/46107165169)

## 재현

Chrome과 외부 `playwright-core`가 준비된 환경에서 아래 명령을 실행한다. 모듈이 별도 위치에 설치돼 있다면 `PLAYWRIGHT_MODULE`에 그 ESM 진입점을 지정한다. 결과 JSON과 화면 캡처는 마지막 인자로 지정한 폴더에 기록된다.

```sh
for profile in desktop portrait landscape; do
  node scripts/verify-walk-controls.mjs https://emptypizza.github.io/sansa2/ "$profile" /tmp/sansa-controls
done
node scripts/verify-first-walk.mjs https://emptypizza.github.io/sansa2/ mobile /tmp/sansa-mobile-route route-manual
node scripts/verify-first-walk.mjs https://emptypizza.github.io/sansa2/ desktop /tmp/sansa-desktop-route route-manual
```
