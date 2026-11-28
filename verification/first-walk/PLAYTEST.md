# 첫 산책의 화면과 플레이 기록

2026년 11월 28일에 Apple M6 Mac의 Chrome 158.0.8127.38에서 실행했다. WebGL 렌더러는 ANGLE Metal이었다. 데스크톱은 1440×900, 모바일은 터치 입력을 켠 세로 390×844 에뮬레이션이다. 두 화면 모두 기기 픽셀 비율을 1로 고정했다.

## 같은 장소에서 본 변화

좌표를 비교할 때는 기존 버전에서도 캐릭터를 직접 걸어서 그 자리에 세웠다. 원래 입구에서 게임을 처음 연 화면과, 완성본의 입구 좌표까지 걸은 화면을 함께 남겼다. 연못 사진은 두 버전 모두 104번 좌석에서 찍었다.

| 장면 | 기존 데스크톱 | 완성 데스크톱 | 기존 모바일 | 완성 모바일 |
| --- | --- | --- | --- | --- |
| 처음 입장 | [원래 입구](before-desktop-entry.jpg) · [동일 좌표](before-desktop-entry-aligned.jpg) | [청연당 앞 돌길](after-desktop-entry.jpg) | [원래 입구](before-mobile-entry.jpg) · [동일 좌표](before-mobile-entry-aligned.jpg) | [청연당 앞 돌길](after-mobile-entry.jpg) |
| 도담과 대화 | [만남 위치](before-desktop-meeting.jpg) | [대화](after-desktop-dialog.jpg) | [만남 위치](before-mobile-meeting.jpg) | [대화](after-mobile-dialog.jpg) |
| 청연당 | [기존 지도 도착점](before-desktop-hall.jpg) · [동일 좌표](before-desktop-hall-aligned.jpg) | [방석 앞](after-desktop-hall.jpg) | [기존 지도 도착점](before-mobile-hall.jpg) · [동일 좌표](before-mobile-hall-aligned.jpg) | [방석 앞](after-mobile-hall.jpg) |
| 연못 벤치 | [기존 착석](before-desktop-bench.jpg) | [완성 착석](after-desktop-bench.jpg) · [저장한 PNG](pond-desktop.png) | [기존 착석](before-mobile-bench.jpg) | [완성 착석](after-mobile-bench.jpg) · [저장한 PNG](pond-mobile.png) |

## 플레이 세션

Chrome에서 돌길을 클릭하거나 터치해 도담에게 걸어갔다. 도담 옆에서 합장하는 동안 데스크톱의 F 입력과 모바일의 도담 터치가 대화나 이동을 일으키지 않았고, 합장을 끝내자 말 걸기가 다시 나타났다. 대화를 한 번 닫고 다시 열었고, 청연당 안내 이동을 취소한 뒤 다시 요청했다. 방석 21번에 앉아 절 한 번을 끝내고 염주를 한 알 굴렸다. 같은 세션에서 지도로 연못에 가서 벤치에 앉고 PNG를 내려받은 뒤 일어섰다. 정적 모드 두 세션 모두 새로고침까지 API 요청과 페이지 오류가 0건이었다. [데스크톱 기록](desktop-route.json) · [모바일 기록](mobile-route.json) · [Node 기록](node-desktop-route.json)

데스크톱에서는 강변 목적지도 선택했다. 90ms마다 캐릭터의 실제 위치를 읽어 물 위에 있는 지점이 모두 동쪽 강의 남쪽 다리 안에 드는지 확인했다. 탑돌이를 시작해 순환 보행에 들어간 뒤 멈추고 합장했다. 목탁을 한 번 치고 염불을 켰을 때 브라우저에서 오디오 재생 시계가 진행했다. [정적 모드 음원 검사](modes/static-audio.json)

공개 Pages의 세로 화면에서도 키보드 없이 바닥 터치, 대화, 안내 보행 취소와 재시작, 방석 수행, 지도, 벤치 사진 저장과 기립을 순서대로 재생했다. 대화를 닫으면 말 걸기 버튼에 초점이 돌아왔고, 재입장 뒤 두 손가락으로 확대했을 때 캐릭터의 좌표가 유지됐다. [공개 모바일 기록](live-mobile-route.json) · [공개 데스크톱 기록](live-desktop-route.json)

독립 세션의 방문객·동작·좌석 상태, 다른 방문자를 눌렀을 때 표시되는 이름, WebGL 초기화 실패 시 염주 대체 화면은 별도 기록에 있다. [Node 두 세션](modes/node-sessions.json) · [이름표](modes/node-peer-name.jpg) · [WebGL 대체 진입](modes/webgl-fallback.json)

## 프레임 간격

한 번에 한 브라우저에서 입장 후 1초를 기다렸다. 정지 상태에서 연속 120개의 `requestAnimationFrame` 간격을 모았고, 지도에서 청연당을 선택한 직후 보행 중 120개를 더 모았다. 이 표의 보행은 각 버전의 첫 화면에서 출발한 체감 구간이다. 입구 위치를 옮겼으므로 출발 좌표에는 차이가 있다. 기준 버전과 완성본을 같은 Mac과 Chrome으로 실행했다. 아래 값은 브라우저가 렌더 콜백을 호출한 간격이다.

| 화면 | 정지 평균 FPS 전 → 후 | 보행 평균 FPS 전 → 후 | 보행 중앙값 전 → 후 | 보행 95백분위 전 → 후 |
| --- | --- | --- | --- | --- |
| 1440×900 | 60.0 → 60.0 | 60.0 → 60.0 | 16.7 → 16.7ms | 16.8 → 16.7ms |
| 390×844 터치 에뮬레이션 | 60.0 → 60.0 | 60.0 → 60.0 | 16.7 → 16.7ms | 16.8 → 16.7ms |

[데스크톱 기준](baseline/desktop-benchmark.json) · [데스크톱 완성](final/desktop-benchmark.json) · [모바일 기준](baseline/mobile-benchmark.json) · [모바일 완성](final/mobile-benchmark.json)

### 동일한 물리 구간

두 버전에서 연못의 104번 좌석을 클릭해 앉고 일어난 뒤, 같은 좌표 `(29.14577, −14.76682)`에서 지도의 강변 산책로를 골랐다. 모든 실행에서 120프레임이 지난 시점의 좌표는 반올림해 `(32.44417, −8.75589)`였다. 브라우저별 측정은 차례대로 진행했다.

| 화면 | 평균 FPS 전 → 후 | 중앙값 전 → 후 | 95백분위 전 → 후 |
| --- | --- | --- | --- |
| 1440×900 | 60.0 → 60.0 | 16.7 → 16.7ms | 16.8 → 16.8ms |
| 390×844 터치 에뮬레이션 | 60.0 → 60.0 | 16.7 → 16.7ms | 16.7 → 16.7ms |

[데스크톱 기준](baseline/desktop-benchmark-shared.json) · [데스크톱 완성](final/desktop-benchmark-shared.json) · [모바일 기준](baseline/mobile-benchmark-shared.json) · [모바일 완성](final/mobile-benchmark-shared.json)

원본 `fefc788`을 별도 폴더에 보존해 `PORT=4183 node server.mjs`로 실행했다. 완성본은 `node server.mjs`로 실행했다. Chrome과 Playwright Core가 준비된 환경에서 아래 명령으로 같은 좌석에서 시작하는 검사를 재현할 수 있다.

```sh
for profile in desktop mobile; do
  node scripts/verify-first-walk.mjs http://localhost:4183/ "$profile" /tmp/sansa-before benchmark-shared
  node scripts/verify-first-walk.mjs http://localhost:4173/ "$profile" /tmp/sansa-after benchmark-shared
done
```
