# 🚇 내릴게요 - 출퇴근길 졸음 타이밍 게임

> 꾹 누르면 꿀잠, 내릴 역은 놓치지 마라

**상태** · 보관된 프로젝트 (2026-11 웹게임 모음 「막간」에서 서비스 종료, 코드만 보관)

<br/>

## 🛠️ Tech Stack

### Frontend
![React](https://img.shields.io/badge/React_19-61DAFB?style=for-the-badge&logo=react&logoColor=black)
![Vite](https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white)
![Web Audio](https://img.shields.io/badge/Web_Audio-333333?style=for-the-badge&logo=googlechrome&logoColor=white)

### AI (자산 생성)
![Gemini](https://img.shields.io/badge/Gemini_·_Lyria-8E75B2?style=for-the-badge&logo=googlegemini&logoColor=white)

<br/>

## 📌 프로젝트 개요

**내릴게요**는 출퇴근 지하철에서 꾸벅꾸벅 조는 짧은 타이밍 게임입니다.
화면을 꾹 누르고 있으면 졸고, 손을 떼면 깹니다. 꿀잠은 최대한 모으되 내릴 역은 놓치면 안 됩니다. 하루 노선 셋, 한 판 2~3분.

서버 없이 브라우저에서만 동작합니다. 판은 엔진이 날짜마다 직접 만들기 때문에 콘텐츠 배치가 없습니다.

### 핵심 기능
- 😴 **꾹 = 꿀잠** - 누르고 있는 동안 졸고, 오래 이어 잘수록 꿀잠이 빨리 쌓임. 너무 오래 자면 꾸벅 — 쌓은 꿀잠 절반이 날아감
- 🚉 **내릴 역 지키기** - 눈을 감으면 노선도가 안 보이고 방송은 흐릿함. 문이 닫히기 전에 내릴게요, 지나치면 실패
- 💺 **자리 잡기** - 서서 가다가 주변 승객의 움직임을 보고 자리가 나면 먼저 앉기
- 🎲 **같은 씨앗 = 같은 판** - 날짜 씨앗으로 노선 · 사건을 만들고, 봇이 같은 엔진으로 끝까지 돌려 난이도 확인 (`bots.js`)

<br/>

## 🖼️ 스크린샷

<img src="docs/screenshot.png" width="300" alt="노선 진행 화면" />

<br/>

## 📂 프로젝트 구조

```
game_hub_train/
├── frontend/
│   ├── src/games/v2/train/   # 엔진(engine.js) · 화면 · 음성 안내 · 봇
│   ├── src/platform/         # 게임 공용 껍데기
│   ├── public/train/         # 사진 · 음악
│   └── tests/
└── tools/                    # 화면 캡처 · 자산 생성
```

<br/>

## ⚙️ 실행 방법 (로컬)

```bash
cd frontend
npm ci
npm run dev        # http://localhost:5174
npm test
```
