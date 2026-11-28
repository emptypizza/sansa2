# 점프 플레이 검증

2026년 11월 28일 Chrome 158에서 공개 버전 `010d4c9`를 플레이했다. 데스크톱에는 실제 브라우저 키보드 이벤트를, 모바일 에뮬레이션에는 독립적인 두 터치 지점을 전달했다. 렌더링 프레임마다 캐릭터 몸체와 바닥의 높이를 읽어 이륙과 착지를 확인했다. [공개 산사](https://emptypizza.github.io/sansa2/)

| 화면 | 확인한 동작 | 기록 |
| --- | --- | --- |
| 데스크톱 1440×900 | 제자리 점프의 최고점은 바닥 위 0.961 월드 단위였다. 공중 재입력과 키 반복에도 한 번만 뛰었다. 전진 키를 공중에서 놓자 2.154만큼 더 이동하고 착지 후 멈췄다. 자동 이동 중에도 뛰어 높이 0.442의 청연당 마루에 착지했다. | [결과](live/desktop.json) · [점프 화면](live/desktop-jump.jpg) |
| 터치 세로 390×844, 가로 844×390 | 왼손으로 스틱을 민 채 오른손으로 점프를 눌렀다. 두 화면 모두 전진하며 뛰었고, 두 손을 떼고 점프만 다시 누르면 제자리에서 뛰었다. | [세로 결과](live/portrait.json) · [세로 화면](live/portrait-jump.jpg) · [가로 결과](live/landscape.json) · [가로 화면](live/landscape-jump.jpg) |

공개 사이트의 세 조작 세션에서 HTTP·페이지 오류는 0건이었다. 방석에 앉은 상태, 절하기 키와 버튼, 지도 버튼의 키보드 활성화, 염주 굴리기, 초대 카드의 공백 입력도 확인했다. [첫 산책 회귀 검증](live/first-walk.json)

Node 공유 채널에서는 다른 브라우저로 이동 점프를 관찰했다. 캐릭터 몸체는 약 0.879만큼 올라갔고 착지 후 네트워크가 보고한 높이는 0으로 돌아왔다. [다른 방문자의 관측 기록](node-peer.json)

Chrome과 `playwright-core`를 사용할 수 있는 환경에서 다음 명령으로 재현할 수 있다. 별도로 설치한 모듈은 `PLAYWRIGHT_MODULE`로 지정한다.

```sh
for profile in desktop portrait landscape; do
  node scripts/verify-jump.mjs https://emptypizza.github.io/sansa2/ "$profile" /tmp/sansa-jump
done
```
