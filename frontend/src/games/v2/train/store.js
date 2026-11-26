// 「내릴게요」 기기 저장 — 같은 키(kyj.train.v2, 계정 동기화 · 처리방침에 적힌 이름) 안에 새 판 번호 'v3' 칸을 따로 둔다.
//   옛 판(v2 「자리 날 사람」)의 days · seen 은 읽지도 지우지도 않는다 (옛 기록 그대로). 음악 켜짐(music)만 같이 쓴다.
//   v3 = { days: { 노선코드: [{ o, r, s }] } · seen: [...] · plays: 판 수 · best: 하루 꿀잠 최고 }
//   저장이 막혀도 게임은 그대로.
const KEY = 'train.v2'   // 게임 id 로 묶음(2026-11-26, 옛 kyj.train.v2 는 platform/keys.js 가 한 번 옮겨 붙임)
const V = 'v3'
// 한 번 본 짚기(한 줄 안내)는 다시 오면 안 보인다. tour = 안내 셋을 끝까지 · tourskip = 안내를 X 로 건너뜀 · tourfirst = 첫 행동 시간을 잰 표시
export const SEEN_KEYS = ['tilt', 'bump', 'jolt', 'pass', 'door', 'decoy', 'stand', 'seatlost', 'tour', 'tourskip', 'tourfirst']
export const OUTCOMES = ['ok', 'early', 'miss']

function read() {
  try {
    const o = JSON.parse(localStorage.getItem(KEY) || '{}')
    return o && typeof o === 'object' && !Array.isArray(o) ? o : {}
  } catch { return {} }
}
function write(o) {
  try { localStorage.setItem(KEY, JSON.stringify(o)) } catch { /* 저장 불가 — 이번만 */ }
}
function mine(o) {
  const v = o[V]
  return v && typeof v === 'object' && !Array.isArray(v) ? v : {}
}
function patch(fn) {
  const o = read()
  const v = { ...mine(o) }
  fn(v)
  o[V] = v
  write(o)
}
const cleanRes = (x) => (x && OUTCOMES.includes(x.o) ? { o: x.o, r: Math.max(0, Math.min(999, Math.round(Number(x.r) || 0))), s: Math.max(0, Math.min(3, Number(x.s) | 0)) } : null)

// 오늘(그 노선 코드) 결과 — 노선 셋까지
export function loadDay(code) {
  const d = mine(read()).days?.[code]
  return Array.isArray(d) ? d.map(cleanRes).filter(Boolean).slice(0, 3) : []
}
export function saveDay(code, results) {
  patch((v) => {
    const rows = (results || []).map((x) => cleanRes({ o: x.outcome ?? x.o, r: x.rest ?? x.r, s: x.stars ?? x.s })).filter(Boolean).slice(0, 3)
    v.days = { [code]: rows }   // 마지막 노선 코드 것만 남긴다
    v.plays = (Number.isInteger(v.plays) ? v.plays : 0) + (rows.length === 3 ? 1 : 0)
    const tot = rows.reduce((n, x) => n + x.r, 0)
    if (rows.length === 3 && tot > (Number(v.best) || 0)) v.best = tot
  })
}
export function loadBest() { const b = Number(mine(read()).best); return Number.isFinite(b) && b > 0 ? Math.round(b) : 0 }
export function loadPlays() { const p = mine(read()).plays; return Number.isInteger(p) && p > 0 ? p : 0 }
export function loadSeen() {
  const s = mine(read()).seen
  return Array.isArray(s) ? SEEN_KEYS.filter((k) => s.includes(k)) : []
}
export function saveSeen(keys) {
  patch((v) => { v.seen = SEEN_KEYS.filter((k) => [...keys].includes(k)) })
}
export function loadMusic() { return read().music !== false }
export function saveMusic(on) {
  const o = read()
  o.music = !!on
  write(o)
}
// 안내 다시 보기 — 본 짚기(seen)만 비운다. 결과 · 음악 · 옛 판 기록은 그대로
export function resetSeen() {
  patch((v) => { v.seen = [] })
}

// 코치 저장소 어댑터 - 안내 끝냄 · 건너뜀을 본 짚기(seen)에 남긴다 (새 키 없음). io: { has(k), add(k), clear() }
//   끝냄 = tour · 건너뜀 = tourskip · 첫 행동 시간을 잰 표시 = tourfirst
export function trainCoachStore(io, version = 3) {
  const rd = () => {
    if (io.has('tourskip')) return { tutorialVersion: version, skipped: true, ...(io.has('tourfirst') ? { first: 1 } : {}) }
    if (io.has('tour')) return { tutorialVersion: version, tutorialCompleted: true, ...(io.has('tourfirst') ? { first: 1 } : {}) }
    return io.has('tourfirst') ? { first: 1 } : null
  }
  return {
    key: KEY,
    read: rd,
    write: (p) => {
      if (p && p.tutorialCompleted) io.add('tour')
      if (p && p.skipped) io.add('tourskip')
      if (p && p.first) io.add('tourfirst')
      return rd()
    },
    reset: () => io.clear(),
  }
}
