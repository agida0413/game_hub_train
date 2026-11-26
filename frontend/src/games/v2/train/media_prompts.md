# 내릴게요 v3 「꾸벅」 미디어 목록 (사진 14장 + 곡 2개 — 모두 이미 있는 파일, 새로 만든 것 0원)

2026-11-25 전면 개편: 게임 규칙은 바뀌었지만 사진 · 음악은 예전 판(「자리 날 사람」) 것을 그대로 다시 쓴다.

| 파일 | 새 판에서 쓰는 곳 |
|---|---|
| frontend/public/train/img/cover.webp | 표지 · 노선 표 · 앉은 뒤 화면(창가 자리, 저녁 불빛) · 제때 내림 결과 · 하루 결과 카드 |
| frontend/public/train/img/seats.webp | 서 있을 때 맞은편 좌석 배경 · 빈자리 조각(앉기 카드) · 놓침 결과 |
| frontend/public/train/img/p_*.webp (12장) | 서 있을 때 앞에 앉은 사람 셋 · 자리 놓치면 새로 앉는 사람 · 꾸벅할 때 옆 사람 |
| frontend/public/train/music/ride.mp3 | 타는 동안 반복 (눈을 감으면 소리가 멀어진다) |
| frontend/public/train/music/seat.mp3 | 제때 내렸을 때 |

효과음(방송 차임 · 문 열림 · 통과 바람 · 꾸벅 쿵 · 덜컹)은 sfx.js 가 WebAudio 로 합성한다 (파일 없음).

## 만든 조건 (예전 판 그대로 — 다시 만들 일이 생기면 같은 조건)

공통: no text, no letters, no logos, no signage, no line-route marks, no real people, no faces visible
(crop from chest down to knees, hands and belongings only), same fictional generic commuter train carriage,
same soft warm-neutral overhead lighting, same grey-blue bench upholstery, photorealistic, sharp, high quality,
shallow depth of field. Do not depict priority, elderly or pregnancy seats or any symbols. 저장 형식은 webp.

## 있으면 좋은 것 (안만 — 만들지 않았다. 생성은 메인만, 허락 뒤에만)

| 안 | 금액 | 쓰임 |
|---|---|---|
| 막차 창밖 사진 1장 (밤 · 빈 열차 · 창가 자리, 세로 9:16) | 약 ₩96 | 셋째 노선(막차)만 다른 사진 — 지금은 출근길 · 퇴근길 · 막차가 같은 창가 사진 |

프롬프트 안: Vertical photo, late-night empty commuter train, view from a window seat, dark window with sparse distant lights, warm dim interior light, grey-blue bench, no people, no text, no logos, photorealistic, cinematic, 9:16
