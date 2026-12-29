# 달려라 조수현

체육관의 빨간 띠를 돌며 좌우로 균형을 잡고 달리는 웹게임입니다. 배경은 서울특별시교육청학생체육관을 본떴습니다(사진은 쓰지 않고 모두 코드로 만들었습니다). 넘어지면 끝나고, 달린 거리가 기록입니다.

- 하기: https://okjaeho.github.io/wobble-run/
- 화면 왼쪽과 오른쪽을 짧게 끊어 눌러(PC는 ← →) 기우는 반대쪽으로 몸을 세웁니다. 상체가 흐느적거려서 힘이 늦게 전해지므로 미리 눌러야 합니다.
- 하루 동안은 모두가 같은 조건에서 달립니다. 도전장 링크로 들어오면 친구가 달린 조건 그대로 달립니다.

## 파일

| 파일 | 하는 일 |
|---|---|
| `src/sim.js` | 규칙과 난이도(`TUNE`), 띠 위의 사건(모퉁이, 조끼, 선풍기, 옆 반 선수) |
| `src/track.js` | 한 바퀴 150m 인 띠의 모양과 모퉁이 자리 |
| `src/runner.js` | 캐릭터의 몸. 관절점 17개를 움직이고, 팔다리와 몸통은 그 점을 지나는 휘는 관으로 그린다 |
| `src/head.js`, `src/face.js` | 머리카락, 안경, 표정 넷, 옷 그림 |
| `src/world.js` | 체육관, 관중, 조명 변화, 마루에 비친 모습 |
| `src/art.js` | 벽화, 좌석, 현수막처럼 캔버스에 그리는 그림 |
| `src/main.js` | 화면, 조작, 카메라, 기록, 도전장 |
| `src/text.js` | 한국어와 영어 글. 고치면 `node tools/font.mjs` |
| `docs/` | 공개되는 완성본(`npm run build` 가 만든다) |

## 명령

- `npm run build` : 완성본 만들기. `main` 에 올리면 공개 주소에 반영된다.
- `npm run balance` : 실력이 다른 봇 셋으로 난이도 재기
- `npm run check` : 손가락, 키보드, 화면 크기 시험(창이 뜨지 않는다)
- `node tools/shots.mjs` : 장면 찍기, `node tools/char.mjs` : 캐릭터만 여러 각도로 찍기, `node tools/art.mjs` : 아이콘과 링크 미리보기 그림

글꼴 Jua: Copyright Woowahan Brothers, SIL Open Font License 1.1. 3D: three.js (MIT).
