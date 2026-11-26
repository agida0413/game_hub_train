// 서버 요청에 붙이는 것 — 기기 무작위 ID · 로그인 토큰 (react 없음 · node 시험에서도 가져다 쓴다). 게임은 이 이름으로만 부른다
export { getPlayerId as visitorId } from '../player.js'
export { accessTokenNow as accessToken } from '../auth.js'
export { authHeaders } from '../auth.js'
