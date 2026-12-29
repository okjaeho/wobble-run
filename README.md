# 달려라 조수현

체육관의 빨간 띠를 돌며 좌우로 균형을 잡고 달리는 웹게임입니다. 배경은 서울특별시교육청학생체육관을 본떴습니다(사진은 쓰지 않고 모두 코드로 만들었습니다). 넘어지면 끝나고, 달린 거리가 기록입니다.

- 하기: https://okjaeho.github.io/wobble-run/
- 화면 왼쪽과 오른쪽을 짧게 끊어 눌러(PC는 ← →) 기우는 반대쪽으로 몸을 세웁니다. 상체가 흐느적거려서 힘이 늦게 전해지므로 미리 눌러야 합니다.
- 꾸미기에서 머리 모양과 색, 윗옷과 색을 고릅니다. 고른 모습은 그 기기에 남습니다.
- 하루 동안은 모두가 같은 조건에서 달립니다. 도전장 링크로 들어오면 친구가 달린 조건 그대로 달립니다.

## 파일

| 파일 | 하는 일 |
|---|---|
| `src/sim.js` | 규칙과 난이도(`TUNE`), 띠 위의 사건(모퉁이, 조끼, 선풍기, 옆 반 선수) |
| `src/track.js` | 한 바퀴 150m 인 띠의 모양과 모퉁이 자리 |
| `src/runner.js` | 캐릭터의 움직임. 관절점 17개로 달리고, 휘청이고, 넘어진다 |
| `src/friend.js` | 캐릭터의 겉모습. 모델을 읽어 뼈 31개에 입히고, 머리와 옷을 갈아입히고 물들인다 |
| `src/world.js` | 체육관, 관중, 조명 변화, 마루에 비친 모습 |
| `src/art.js` | 벽화, 좌석, 현수막처럼 캔버스에 그리는 그림 |
| `src/main.js` | 화면, 조작, 카메라, 기록, 도전장 |
| `src/text.js` | 한국어와 영어 글. 고치면 `node tools/font.mjs` |
| `docs/` | 공개되는 완성본(`npm run build` 가 만든다) |

## 명령

- `npm run build` : 완성본 만들기. `main` 에 올리면 공개 주소에 반영된다.
- `node tools/model/take.mjs <모델 폴더>` : 모델 작업 쪽에서 다듬은 주인공 파일을 검사하고 `public/` 으로 가져오기. 그다음 `npx vite build`
- `python -B tools/model/extract.py <모델 폴더>` 다음 `node tools/model/pack.mjs` : 원본 모델을 처음부터 다시 줄이기. 결과는 `model_src/friend_raw.bin` 이고 이음매 수정은 들어 있지 않다
- `node tools/joints.mjs [나올 파일] [주소]` : 어깨와 손목 이음매를 가까이서 찍기
- `npm run balance` : 실력이 다른 봇 셋으로 난이도 재기
- `npm run check` : 손가락, 키보드, 화면 크기 시험(창이 뜨지 않는다)
- `node tools/shots.mjs` : 장면 찍기, `node tools/char.mjs` : 캐릭터만 여러 각도로 찍기, `node tools/dress.mjs` : 꾸미기 화면 찍기, `node tools/art.mjs` : 아이콘과 링크 미리보기 그림

글꼴 Jua: Copyright Woowahan Brothers, SIL Open Font License 1.1. 3D: three.js (MIT).
