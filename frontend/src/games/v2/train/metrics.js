// 「내릴게요」 v3 지표 — 노선별 결과를 기기 안에 세고, 서버에는 A/B 이름으로 보낸다 (숫자 · 이름만, 개인정보 · 기기 ID 없음)
//   analytics.js · game_stats.py 의 GAMES 에 'train' 이 있다. 게임 'train' 아래에 A/B 이름 규칙(ab<번호>_<갈래>_<값>)으로 보낸다
//   관리자 게임 지표의 「내릴게요」 A/B 칸에 ab50_* · ab51_* 로 쌓인다 (활동 · 재방문 수에는 안 들어감). 열기 · 시작 · 클리어 · 공유는 Proto 가 gameEvent('train', ...) 로 따로
//   번호: ab50 = 판 흐름(표지 · 노선 시작 · 노선 결과 · 별 · 꾸벅 · 앉은 역 · 첫 누름 시간) · ab51 = 졸음 고리 A/B (a 기울기만 · b 기울기 + 고리)
//     옛 판(v2)도 ab50 · ab51 을 썼다 — 값 이름이 겹치지 않게 새로 지었다(go_l1 · tap1_* 만 같은 뜻으로 이어 씀)
//     다른 게임이 쓰는 번호: ab1 · ab7 · ab8 · ab9 · ab30~35 · ab60~64 · ab90 · ab91 — 겹치지 않는다 (tests/v2-train.test.mjs 가 소스 전체를 훑어 확인)
//   보내는 길: Proto 가 setSender((label) => gameEvent('train', 'ab', undefined, label)) — 운영자 기록은 서버가 뺀다
const KEY = 'kyj.train.m2'   // 새 판 기기 집계 (옛 판 kyj.train.m1 은 그대로 둔다)
export const OUTCOMES = ['ok', 'close', 'early', 'miss']
export const AB_PLAY = 50
export const AB_TILT = 51
export const ARMS = ['a', 'b']   // a = 화면 기울기만 · b = 기울기 + 달 둘레 졸음 고리

// 첫 누름까지 걸린 시간 칸 (직관성 — 첫 행동 30초 안)
export const tapBucket = (ms) => (ms <= 5000 ? 't5' : ms <= 10000 ? 't10' : ms <= 20000 ? 't20' : ms <= 30000 ? 't30' : 't99')

// 서버로 가는 이름 (모두 ab<번호>_<갈래>_<값>, 갈래 · 값은 영소문자 · 숫자 12자 이내)
export const LABEL = {
  go: (what) => `ab${AB_PLAY}_go_${what}`,                                        // cover · l1 · l2 · l3 · final · again
  line: (li, key) => `ab${AB_PLAY}_l${li + 1}_${key}`,                            // l3_miss = 막차에서 지나침
  stars: (li, n) => `ab${AB_PLAY}_l${li + 1}_st${n}`,
  bump: (li, n) => `ab${AB_PLAY}_l${li + 1}_bump${Math.min(3, n)}`,
  seat: (li, k) => `ab${AB_PLAY}_l${li + 1}_seat${Math.min(9, k)}`,                // 앉은 역 (0 = 끝까지 서서)
  tap: (ms) => `ab${AB_PLAY}_tap1_${tapBucket(ms)}`,
  arm: (arm, v) => `ab${AB_TILT}_${arm}_${v}`,                                     // a_go · b_l2miss · a_l1b2
}
// 가능한 이름 전부 (시험: 서버 · 화면 정규식에 맞는지, 이름 수가 묶여 있는지)
export function allLabels() {
  const out = ['cover', 'l1', 'l2', 'l3', 'final', 'again'].map(LABEL.go)
  const ms = [1000, 8000, 15000, 25000, 40000]
  for (let li = 0; li < 3; li++) {
    OUTCOMES.forEach((o) => out.push(LABEL.line(li, o)))
    for (let n = 0; n <= 3; n++) { out.push(LABEL.stars(li, n)); out.push(LABEL.bump(li, n)) }
    for (let k = 0; k <= 9; k++) out.push(LABEL.seat(li, k))
  }
  ms.forEach((m) => out.push(LABEL.tap(m)))
  for (const a of ARMS) {
    out.push(LABEL.arm(a, 'go'))
    for (let li = 0; li < 3; li++) {
      OUTCOMES.forEach((o) => out.push(LABEL.arm(a, `l${li + 1}${o}`)))
      for (let n = 0; n <= 3; n++) out.push(LABEL.arm(a, `l${li + 1}b${n}`))
    }
  }
  return out
}

// 기기마다 갈래 하나 (기기 무작위 ID 의 해시 — 같은 기기는 늘 같은 갈래)
export function armOf(id) {
  let h = 2166136261
  const s = String(id || '')
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) }
  return ARMS[(h >>> 0) % ARMS.length]
}

function read() {
  try {
    const o = JSON.parse(localStorage.getItem(KEY) || '{}')
    return o && typeof o === 'object' && !Array.isArray(o) ? o : {}
  } catch { return {} }
}
function bump(k) {
  try {
    const o = read()
    o[k] = (Number.isInteger(o[k]) ? o[k] : 0) + 1
    localStorage.setItem(KEY, JSON.stringify(o))
  } catch { /* 저장 불가 — 지표는 게임을 막지 않는다 */ }
}

let sender = null
let arm = ''
export function setSender(fn) { sender = typeof fn === 'function' ? fn : null }
export function setArm(a) { arm = ARMS.includes(a) ? a : '' }
function send(label) { try { sender?.(label) } catch { /* 지표 실패 무시 */ } }

export function recordGo(what) {
  send(LABEL.go(what))
  if (what === 'l1' && arm) send(LABEL.arm(arm, 'go'))
}
// 노선 하나 끝: key = outcomeKey(ok · close · early · miss) · stars · bumps · sitAt(앉은 역, 0 = 서서)
export function recordLine(li, { key, stars = 0, bumps = 0, sitAt = 0 }) {
  if (!OUTCOMES.includes(key)) return
  bump(`l${li + 1}_${key}`)
  bump(`l${li + 1}_st${stars}`)
  send(LABEL.line(li, key))
  send(LABEL.stars(li, stars))
  send(LABEL.bump(li, bumps))
  send(LABEL.seat(li, sitAt))
  if (arm) { send(LABEL.arm(arm, `l${li + 1}${key}`)); send(LABEL.arm(arm, `l${li + 1}b${Math.min(3, bumps)}`)) }
}
// 타기를 누른 뒤 처음 누르기(자리 · 꾹)까지 (하루 첫 노선에서 한 번)
export function recordFirstTap(ms) {
  const b = tapBucket(ms)
  bump(`tap_${b}`)
  send(LABEL.tap(ms))
}
export function loadCounts() {
  const o = read()
  return Object.fromEntries(Object.entries(o).filter(([k, v]) => /^(l[1-3]_(ok|close|early|miss|st[0-3])|tap_t(5|10|20|30|99))$/.test(k) && Number.isInteger(v)))
}
