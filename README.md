# 종강까지 버텨라

과제, 팀플, 시험을 피해서 16주를 버티는 1분짜리 웹 게임입니다.

## 최종 앱: 종강까지 버텨라 3D
플레이: https://mwkim04.github.io/jonggang-game/final-app/

내 습관을 배우는 조교봇을 속이며 16주를 달리는 3D 게임입니다. 과제는 뛰어넘고, 팀플 조원은 피하고, 중간고사와 기말고사에는 보스전을 합니다.

- **조작:** 컴퓨터는 ← → 이동, ↑나 스페이스 점프, P 멈춤. 휴대폰은 옆으로 밀어 이동, 위로 밀어 점프
- **AI:** 브라우저 안에서 도는 작은 신경망(입력 23개, 은닉 뉴런 16개, 출력 3개)이 플레이어가 다음에 갈 칸을 예측하고, 고를 때마다 다시 학습합니다. 서버와 API 키를 쓰지 않고, 학습 내용은 플레이어의 브라우저에만 저장됩니다.
- **한계:** 몇 번 안 보고도 지나치게 확신할 때가 있습니다. 무작위로 움직이는 사람은 거의 맞히지 못합니다. 결과 화면에서 막 찍었을 때의 적중률과 비교해 볼 수 있습니다.
- **발표용:** 주소 뒤에 `?week=8`을 붙이면 중간고사 보스전, `?week=16`을 붙이면 기말고사 보스전부터 시작합니다.
- **파일:** [game.js](docs/final-app/game.js)(게임), [brain.js](docs/final-app/brain.js)(신경망), [index.html](docs/final-app/index.html)(화면). 3D는 three.js(MIT), 간판 글꼴은 Black Han Sans(SIL Open Font License)입니다.

## 2일차 산출물
- 앱 주소: https://mwkim04.github.io/jonggang-game/day2-app/
- 앱 파일: [v1.html](docs/day2-app/v1.html), [v2.html](docs/day2-app/v2.html) (v2는 지난 기록 3개 기능 추가, index.html은 v2와 같은 파일)
- 팀 노트: [day2/팀노트.md](day2/팀노트.md)

## 조작
- 컴퓨터: 방향키 또는 WASD, 소리 끄기는 M
- 휴대폰: 화면을 끌어서 이동

코드는 Claude로 만들었습니다. 글꼴은 Gaegu와 East Sea Dokdo(SIL Open Font License)입니다.
