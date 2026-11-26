// 「내릴게요」 v3 「꾸벅」 규칙 엔진 — 화면과 떼어 놓은 순수 함수 (2026-11-25 전면 개편)
//   서서 가는 출퇴근길. 자리가 나면 잽싸게 앉고, 꾹 누르고 있으면 존다(눈 감김). 오래 이어 잘수록 깊게 자서 꿀잠이 빨리 쌓인다.
//   너무 오래 자면 고개가 기울다 꾸벅(옆 사람 어깨) — 이번에 이어 잔 꿀잠 절반이 날아간다. 덜컹하면 깬다.
//   눈을 감으면 노선도가 안 보이고 안내 방송은 흐릿하다. 문이 열리면 빛이 들고(정차), 그냥 지나치는 역은 빛이 스친다(통과).
//   내릴 역에서 문이 닫히기 전에 '내릴게요'. 지나치면 실패, 다른 역에서 내려도 실패. 별 = 제때 내림 + 꿀잠(기준 대비).
//   시간은 ms. step() 은 한 틱을 굴린다(화면은 실제 시간, 봇은 50ms 틱). 같은 씨앗 · 같은 입력이면 같은 결과.
//   AI 자리: generateRide 는 AI 없이 돈다. 방송 문구 · 꿈 한 줄 · 꾸벅 때 옆 사람 한마디는 voice.js 의 말 묶음으로 바꿔 끼운다(판정은 그대로).
//   사건(통과 역 · 헷갈리는 역 · 덜컹 · 자리)도 build() 한 곳에서 정한다 — AI 가 '오늘의 사건'을 고르게 할 때 이 자리를 바꾼다.

export const LINES = 3
export const LINE_NAMES = ['출근길', '퇴근길', '막차']
export const TICK = 50

// 이어 잔 시간(ms)이 이만큼 넘으면 깊이 2 · 3. 깊이마다 꿀잠이 쌓이는 빠르기(초당)
export const DEPTH = [1200, 2600]
export const RATE = [0, 1, 2, 3]
export const STAND = { rate: 0.5, nod: 0.7 }   // 서서 졸면: 꿀잠 절반 · 꾸벅까지 시간 0.7배
export const ANN_LEAD = 2400                  // 도착 이만큼 전에 '다음 역은 ...'
export const PASS_MS = 800                    // 통과하는 역을 스치는 시간
export const SEAT_DELAY = 400                 // 문이 열리고 이만큼 뒤 앞사람이 일어난다
export const BUMP = { keep: 0.5, wake: 1200 } // 꾸벅: 이번에 이어 잔 꿀잠 절반만 남김 · 1.2초 깸
export const JOLT_WAKE = 700                  // 덜컹: 깨는 시간
export const JOLT_BUMP_AT = 0.5               // 고개가 이만큼 기운 채 덜컹하면 꾸벅
export const STAR_AT = [0.5, 0.8]             // 기준(par) 대비 꿀잠: 이만큼이면 별 둘 · 셋 (제때 내리면 별 하나는 기본)
export const ROUTE_MS = 600                   // 눈 뜨고 이만큼 지나야 노선도가 또렷 (잠깐 깜빡여서는 몇 번째 역인지 못 읽는다)

// 노선마다 난이도 (봇 측정으로 맞춘다 — tests/v2-train-bots.test.mjs)
//   dest: 내릴 역(몇 번째 — 출근길은 넷째: 처음 온 사람이 30초 안에 첫 노선을 끝내는 맛, 11/25 봇 측정) · run: 역 사이 달리는 시간 · dwell: 문 열린 시간 · pass: 통과 역 수 · seats: 자리 나는 역 수 · window: 앉을 틈
//   nod: 꾸벅까지 이어 잘 수 있는 시간(잠들 때마다 이 사이에서) · jolts: 덜컹 수 · decoy: 내릴 역과 첫 글자가 같은 역
//   groggy: 눈 뜨고 이만큼은 눈꺼풀이 덜 떠서 못 누른다(피곤할수록 길다) · glow: 눈 감고 보는 문 빛 · 스치는 빛의 밝기(막차는 흐리다)
export const LEVEL = [
  { dest: [4, 4], run: [4300, 5200], dwell: 2600, pass: 0, seats: 1, window: 1800, nod: [4000, 5600], jolts: 1, decoy: 0, groggy: 150, glow: 1 },
  { dest: [5, 6], run: [3800, 4800], dwell: 1800, pass: 1, seats: 2, window: 1150, nod: [3200, 4800], jolts: 2, decoy: 1, groggy: 250, glow: 0.8 },
  { dest: [6, 7], run: [3300, 4300], dwell: 1300, pass: 2, seats: 1, window: 900, nod: [2600, 4000], jolts: 3, decoy: 1, groggy: 400, glow: 0.6 },
]

// 가상 역 이름 (실존 역 · 노선 이름 아님). 짝마다 첫 글자가 같다 — 짝이 한 노선에 같이 나오면 '헷갈리는 역'
export const PAIRS = [
  ['달무리', '달빛골'], ['별무리', '별빛길'], ['시계탑', '시냇가'], ['솔방울', '솔바람'], ['구름섬', '구름길'], ['은방울', '은하수'],
  ['노을목', '노을빛'], ['꽃담', '꽃마루'], ['물푸레', '물안개'], ['도토리', '도깨비'], ['새벽빛', '새싹골'], ['종이배', '종달새'],
  ['연필숲', '연못가'], ['풀피리', '풀잎길'], ['단풍잎', '단추골'], ['모래톱', '모래성'], ['등대길', '등나무'], ['우체통', '우산꽃'],
]
export const STATION_POOL = PAIRS.flat()

// 서 있을 때 앞에 앉은 사람 사진 (/train/img/p_*.webp — 얼굴 없음, 손 · 물건만)
export const FACES = ['briefcase', 'grocery', 'gym', 'laptop', 'book', 'flowers', 'backpack', 'umbrella', 'coffee', 'tote', 'phone', 'box']

// ---- 씨앗 ----
export function hashStr(s) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) }
  return h >>> 0
}
export function rng(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6D2B79F5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
// 오늘 노선 = 날짜 8자리 · 다시 타기 = 날짜-번호 (공유 주소 go 조각에 그대로 쓸 수 있는 글자만)
export const CODE_RE = /^[0-9]{8}(-[a-z0-9]{1,8})?$/
export function todayCode(d = new Date()) {
  const p = (x) => String(x).padStart(2, '0')
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}`
}
export const isDaily = (code) => /^[0-9]{8}$/.test(String(code || ''))

function shuffle(a, ri) {
  for (let k = a.length - 1; k > 0; k--) { const j = ri(0, k); [a[k], a[j]] = [a[j], a[k]] }
  return a
}
const r50 = (x) => Math.round(x / 50) * 50

// ---- 노선 만들기 ----
//   phases: 달림(run) 뒤에 정차(stop) 또는 통과(pass) 를 역마다. 내릴 역 정차가 끝나면(문 닫힘) 지나친 것.
//   run.ann = 방송 시각(그 달림 안 ms, 통과 역은 -1) · run.jolt = 덜컹 시각(-1 없음) · stop.seat = 앞사람이 일어나는 자리 { at, window, spot }
function build(code, lv, attempt) {
  const L = LEVEL[lv]
  const r = rng(hashStr(`${code}:${lv}:${attempt}`))
  const ri = (a, b) => a + Math.floor(r() * (b - a + 1))
  const D = ri(L.dest[0], L.dest[1])
  const N = D + 2                                    // 노선도에는 내릴 역 뒤로 두 역 더 (끝 역이 늘 내 역이면 세기 쉬우니까)
  // 통과 역: 2 ~ D-2 (첫 역 · 내릴 역 바로 앞은 정차)
  const passCand = shuffle(Array.from({ length: Math.max(0, D - 3) }, (_, i) => i + 2), ri)
  const pass = new Set(passCand.slice(0, L.pass))
  // 헷갈리는 역: 내릴 역 바로 앞(가끔 두 역 앞) — 정차하는 역
  let decoyAt = -1
  if (L.decoy) decoyAt = D - 2 >= 2 && !pass.has(D - 2) && r() < 0.35 ? D - 2 : D - 1
  // 역 이름: 짝 하나에서 한 이름씩 (헷갈리는 역만 짝 둘 다)
  const pairs = shuffle(PAIRS.map((p) => [...p]), ri)
  const stations = Array(N + 1).fill('')
  if (decoyAt > 0) { const p = pairs.pop(); const f = ri(0, 1); stations[D] = p[f]; stations[decoyAt] = p[1 - f] }
  for (let k = 0; k <= N; k++) if (!stations[k]) stations[k] = pairs.pop()[ri(0, 1)]
  // 자리 나는 역: 첫 노선은 첫 역(배우는 자리). 그 밖에는 정차 역 1 ~ D-1 중에서
  const stopCand = shuffle(Array.from({ length: D - 1 }, (_, i) => i + 1).filter((k) => !pass.has(k)), ri)
  const seatStops = new Set(lv === 0 ? [1] : stopCand.slice(0, L.seats))
  // 덜컹: 달림 구간마다 하나까지, 첫 노선은 셋째 구간부터
  const joltCand = shuffle(Array.from({ length: D }, (_, i) => i + 1).filter((k) => k >= (lv === 0 ? 3 : 2)), ri)
  const jolts = new Set(joltCand.slice(0, L.jolts))
  const phases = []
  for (let k = 1; k <= D; k++) {
    const run = r50(ri(L.run[0], L.run[1]))
    phases.push({ kind: 'run', k, dur: run, ann: pass.has(k) ? -1 : Math.max(400, run - ANN_LEAD), jolt: jolts.has(k) ? r50(run * (0.25 + r() * 0.4)) : -1 })
    if (pass.has(k)) phases.push({ kind: 'pass', k, dur: PASS_MS })
    else phases.push({ kind: 'stop', k, dur: L.dwell, seat: seatStops.has(k) ? { at: SEAT_DELAY, window: L.window, spot: ri(0, 2) } : null })
  }
  const nods = Array.from({ length: 64 }, () => r50(ri(L.nod[0], L.nod[1])))
  const faces = shuffle([...FACES], ri)
  return { code, level: lv, name: LINE_NAMES[lv], stations, dest: D, pass: [...pass].sort((a, b) => a - b), decoyAt, phases, nods, faces, groggy: L.groggy, glow: L.glow, dream: ri(0, 999) }
}

// 노선 하나 (날짜 · 번호 씨앗). par = 잘하는 사람 흉내(expertPolicy)가 모은 꿀잠 — 별 기준
export function generateRide(code, level) {
  const lv = Math.max(0, Math.min(LINES - 1, Number(level) | 0))
  for (let attempt = 0; attempt < 40; attempt++) {
    const ride = build(String(code), lv, attempt)
    const ex = playRide(ride, expertPolicy())
    if (ex.outcome !== 'ok') continue
    return { ...ride, par: Math.max(1, Math.round(ex.rest)) }
  }
  return { ...build(String(code), lv, 0), par: 1 }
}

export const rideMs = (ride) => ride.phases.reduce((n, p) => n + p.dur, 0)

// ---- 한 틱 ----
export function initState() {
  return {
    t: 0, ph: 0, pt: 0, openMs: ROUTE_MS,
    closed: false, needRelease: false, forced: 0, streak: 0, streakRest: 0, ni: 0, limit: 0,
    rest: 0, deepMs: 0, bumps: 0, wakes: 0, seated: false, sitAt: 0, seat: 0, seatsLost: 0,
    done: false, outcome: '', exitAt: 0, margin: 0, ev: [],
  }
}
export const depthOf = (streak) => (streak >= DEPTH[1] ? 3 : streak >= DEPTH[0] ? 2 : 1)
export const limitOf = (s) => s.limit * (s.seated ? 1 : STAND.nod)
export const nodFrac = (s) => (s.closed && s.limit > 0 ? Math.min(1, s.streak / limitOf(s)) : 0)

function wake(s, ms, kind) {
  s.closed = false
  s.openMs = 0
  s.needRelease = true
  s.forced = ms
  s.streak = 0
  s.streakRest = 0
  s.ev.push(kind)
}
function bump(s) {
  s.rest = Math.max(0, s.rest - s.streakRest * (1 - BUMP.keep))
  s.bumps++
  wake(s, BUMP.wake, 'bump')
}
function jolt(s) {
  s.ev.push('jolt')
  if (!s.closed) return
  if (!s.seated || nodFrac(s) >= JOLT_BUMP_AT) bump(s)   // 서서 졸다 덜컹 = 휘청 · 고개 떨군 채 덜컹 = 꾸벅
  else { s.wakes++; wake(s, JOLT_WAKE, 'wake') }
}

// inp = { hold: 꾹 누르고 있나, sit: 자리 누름, exit: 내릴게요 누름, pause: 안내가 기다리는 중(시간 멈춤 · 눈 뜸) }
//   눈을 감으려면 누르고 있어야 하고, 꾸벅 · 덜컹으로 깨면 한 번 떼었다 다시 눌러야 다시 존다.
export function step(ride, prev, dt, inp = {}) {
  if (prev.done) return prev.ev.length ? { ...prev, ev: [] } : prev
  const s = { ...prev, ev: [] }
  const P = ride.phases[s.ph]
  if (!inp.hold) s.needRelease = false
  if (s.forced > 0) s.forced = Math.max(0, s.forced - dt)
  const want = !!inp.hold && !s.needRelease && s.forced === 0 && !inp.pause
  if (want && !s.closed) {
    s.closed = true
    s.streak = 0
    s.streakRest = 0
    s.limit = ride.nods[s.ni % ride.nods.length]
    s.ni++
    s.ev.push('close')
  } else if (!want && s.closed) {
    s.closed = false
    s.openMs = 0
    s.ev.push('open')
  }
  // 누름은 눈을 다 떴을 때만 (눈꺼풀이 올라가는 동안은 못 누른다)
  if (!s.closed && s.openMs >= ride.groggy) {
    if (inp.sit && s.seat > 0 && !s.seated) { s.seated = true; s.sitAt = P.k; s.seat = 0; s.ev.push('sit') }
    if (inp.exit && P.kind === 'stop') {
      s.done = true
      s.exitAt = P.k
      s.outcome = P.k === ride.dest ? 'ok' : 'early'
      s.margin = Math.max(0, P.dur - s.pt)
      s.ev.push('exit')
      return s
    }
  }
  if (inp.pause) { if (!s.closed) s.openMs += dt; return s }   // 안내가 기다리는 동안 열차 시계는 멈추고 눈꺼풀만 올라간다
  const t0 = s.pt
  s.pt += dt
  s.t += dt
  if (!s.closed) s.openMs += dt
  if (P.kind === 'run' && P.ann >= 0 && t0 < P.ann && s.pt >= P.ann) s.ev.push('ann')
  if (P.kind === 'run' && P.jolt >= 0 && t0 < P.jolt && s.pt >= P.jolt) jolt(s)
  if (P.kind === 'stop' && P.seat && !s.seated && t0 < P.seat.at && s.pt >= P.seat.at) { s.seat = P.seat.window; s.ev.push('seat') }
  else if (s.seat > 0) {
    s.seat = Math.max(0, s.seat - dt)
    if (s.seat === 0) { s.seatsLost++; s.ev.push('seatLost') }
  }
  if (s.closed) {
    s.streak += dt
    const d = depthOf(s.streak)
    const g = (RATE[d] * (s.seated ? 1 : STAND.rate) * dt) / 1000
    s.rest += g
    s.streakRest += g
    if (d === 3) s.deepMs += dt
    if (s.streak >= limitOf(s)) bump(s)
  }
  if (s.pt >= P.dur) {
    if (P.kind === 'stop' && P.k === ride.dest) {
      s.done = true
      s.outcome = 'miss'
      s.ev.push('miss')
      return s
    }
    if (s.seat > 0) { s.seat = 0; s.seatsLost++; s.ev.push('seatLost') }
    s.ph = Math.min(s.ph + 1, ride.phases.length - 1)
    s.pt = 0
    const N = ride.phases[s.ph]
    s.ev.push(N.kind === 'run' ? 'depart' : N.kind === 'stop' ? 'arrive' : 'pass')
  }
  return s
}

// 엔터 하나 = 앉기 또는 내릴게요 (11/25 전체 시험): 자리가 났으면 앉기만, 아니면 '내릴게요' 단추가 보일 때만 내린다.
//   예전엔 엔터가 둘 다 눌러서 자리 난 역에서 엔터로 앉으면 그 자리에서 내려 버렸다(PC 에서 노선 셋 다 '일찍 내렸다'). 규칙(step)은 그대로.
//   tap = 화면이 모아 둔 누름 { sit, exit } · can = { seat: 빈자리가 보이나, exit: 내릴게요 단추가 보이나 }
export function enterTap(tap, can = {}) {
  if (can.seat) return { ...tap, sit: true }
  if (can.exit) return { ...tap, exit: true }
  return tap
}

// 눈꺼풀이 덜 떴을 때(groggy) 누른 '앉기' · '내릴게요' 는 버리지 않고, 다 뜨는 순간 받는다 (11/25 전체 시험).
//   예전엔 누름을 한 틱에만 넘겨서, 막차(0.4초)에서 손 떼자마자 누른 내릴게요가 그냥 사라졌다(단추는 눌렸는데 아무 일 없음, 문은 닫힘).
//   규칙(step)은 그대로 — 다 뜨기 전에는 여전히 못 앉고 못 내린다. 봇(expertPolicy · humanPolicy)의 '다 뜰 때까지 계속 누른다' 와 같아진다.
//   버리는 때: 받혔다(앉음 · 내림) · 눈을 감았다 · 자리가 없어졌다 · 내릴게요를 누른 정차가 끝났다
//   tap = { sit, exit, ph: 내릴게요를 누른 칸(phases 번호) } · s = 이번 틱을 굴린 뒤 상태. 돌려주는 것 = 다음 틱에도 들고 갈 누름
export function keepTap(tap, s) {
  const exit = !!tap.exit && !s.done && !s.closed && s.ph === tap.ph
  return { sit: !!tap.sit && !s.seated && !s.closed && s.seat > 0, exit, ph: exit ? tap.ph : null }
}

// 화면이 보여 주는 것 (봇도 이것만 본다 — 눈을 감으면 노선도 · 방송 글자는 흐림)
export function view(ride, s) {
  const P = ride.phases[Math.min(s.ph, ride.phases.length - 1)]
  const annOn = (P.kind === 'run' && P.ann >= 0 && s.pt >= P.ann) || P.kind === 'stop'
  const run = P.kind === 'run' ? Math.min(1, s.pt / P.dur) : 1
  return {
    kind: P.kind,
    k: P.k,                                  // 다가가는 역 · 지금 선 역
    name: ride.stations[P.k],
    annOn,
    doors: P.kind === 'stop',
    mine: P.k === ride.dest,
    pos: P.k - 1 + run,                      // 노선도 위 열차 자리 (0 = 출발역)
    left: ride.dest - P.k,                   // 내릴 역까지 남은 역 (지금 역 빼고)
    route: s.closed ? 0 : Math.min(1, s.openMs / ROUTE_MS),   // 노선도 또렷함 0~1 (1 이면 몇 번째 역인지 읽힌다)
    nod: nodFrac(s),
    depth: s.closed ? depthOf(s.streak) : 0,
    seat: s.seat > 0,
    seatSpot: P.kind === 'stop' && P.seat ? P.seat.spot : -1,
    dwellLeft: P.kind === 'stop' ? Math.max(0, P.dur - s.pt) : 0,
    dwell: P.kind === 'stop' ? P.dur : 0,
  }
}

// ---- 점수 ----
// 별: 제때 못 내리면 0 · 제때 내리면 1 + 꿀잠이 기준의 절반이면 2 · 85% 면 3
export function starsFor(res, par) {
  if (!res || res.outcome !== 'ok') return 0
  const p = Math.max(1, par || 1)
  const x = (res.rest || 0) / p
  return x >= STAR_AT[1] ? 3 : x >= STAR_AT[0] ? 2 : 1
}
export const restPts = (rest) => Math.max(0, Math.round(rest || 0))
export const CLOSE_CALL = 700   // 문 닫히기 이만큼 전 안에 내리면 '아슬아슬'
// 결과 열쇠 (화면 · 공유 · 지표): ok · close(아슬아슬) · early(일찍 내림) · miss(지나침)
export function outcomeKey(res) {
  if (!res) return 'miss'
  if (res.outcome === 'ok') return res.margin <= CLOSE_CALL ? 'close' : 'ok'
  return res.outcome === 'early' ? 'early' : 'miss'
}

// 결과 공유 문장. results = [{ outcome, rest }, ...]
export function shareText(results, url = '') {
  const pts = results.reduce((n, x) => n + restPts(x.rest), 0)
  const okN = results.filter((x) => x.outcome === 'ok').length
  const bad = results.filter((x) => x.outcome !== 'ok')
  const tail = !results.length ? '' : okN === results.length ? '다 제때 내림' : bad.some((x) => x.outcome === 'miss') ? '내릴 역 지나침' : '한 역 일찍 내림'
  // 별(stars)이 다 있으면 '별 7/9' 를 앞에, 아슬아슬(문 닫히기 0.7초 안) 내림이 있으면 가장 아슬아슬했던 순간을 뒤에 (자랑할 순간 — 11/25 UX)
  const stars = results.length && results.every((x) => Number.isInteger(x.stars)) ? `별 ${results.reduce((n, x) => n + x.stars, 0)}/${results.length * 3} · ` : ''
  const close = results.filter((x) => x.outcome === 'ok' && Number.isFinite(x.margin) && x.margin <= CLOSE_CALL).map((x) => x.margin)
  const edge = close.length ? ` · 문 닫히기 ${(Math.min(...close) / 1000).toFixed(1)}초 전 탈출` : ''
  return `내릴게요 ${stars}꿀잠 ${pts}${tail ? ` · ${tail}` : ''}${edge} — 너는?${url ? ` ${url}` : ''}`
}

// ---- 봇 틀 (기준 점수 · 시험 · 측정) ----
//   policy(ride, s, ev) 가 { hold, sit, exit } 를 낸다. ev = 지난 틱에 일어난 일(화면이 빛 · 흔들림 · 소리로 보여 주는 것)
export function playRide(ride, policy, opts = {}) {
  const dt = opts.dt || TICK
  let s = initState(ride)
  let ev = []
  const max = rideMs(ride) + 60000
  const log = []
  while (!s.done && s.t < max) {
    const inp = policy(ride, s, ev) || {}
    s = step(ride, s, dt, inp)
    ev = s.ev
    if (opts.log && ev.length) log.push([s.t, ...ev])
  }
  return { outcome: s.outcome || 'miss', rest: s.rest, bumps: s.bumps, seated: s.seated, sitAt: s.sitAt, seatsLost: s.seatsLost, margin: s.margin, exitAt: s.exitAt, deepMs: s.deepMs, log }
}

// 잘하는 사람(기준): 빛 · 스침을 다 알아채 역을 정확히 센다. 반응 0.25초. 고개가 85% 기울면 뗐다가 0.15초 뒤 다시 존다.
//   서 있으면 정차마다 눈 떠서 자리를 본다. 내릴 역은 문 열린 빛을 보고 깨서 내린다. 덜컹은 똑같이 당한다.
export const EXPERT = { react: 250, release: 0.85, reopen: 150 }
export function expertPolicy(p = EXPERT) {
  let at = 0             // 센 역
  let doorK = -1         // 문 열린 역 (센 것)
  let wakeUntil = -1     // 이 시각까지 눈 뜨고 있기
  let act = null         // 반응 뒤 할 일 { t, what }
  let lastOpen = -1e9
  return (ride, s, ev) => {
    if (ev.includes('arrive') || ev.includes('pass')) { at++; doorK = ev.includes('arrive') ? at : -1 }
    if (ev.includes('depart')) doorK = -1
    if (ev.includes('open') || ev.includes('bump') || ev.includes('wake')) lastOpen = s.t
    if (ev.includes('arrive')) {
      if (at === ride.dest) { wakeUntil = Infinity; act = { t: s.t + p.react, what: 'exit' } }
      else if (!s.seated) wakeUntil = s.t + SEAT_DELAY + p.react + 300
    }
    if (ev.includes('seat') && !s.seated) { act = { t: s.t + p.react, what: 'sit' }; wakeUntil = Math.max(wakeUntil, s.t + p.react + 200) }
    const out = { hold: false }
    if (act && s.t >= act.t && !s.closed) {   // 눈꺼풀이 다 올라갈 때까지 계속 누른다
      if (act.what === 'sit') { if (s.seat > 0 && !s.seated) out.sit = true; else act = null }
      if (act && act.what === 'exit') { if (doorK === ride.dest) out.exit = true; else act = null }
    }
    if (s.t < wakeUntil) return out
    if (s.closed && nodFrac(s) >= p.release) return out
    out.hold = s.t - lastOpen >= p.reopen
    return out
  }
}
// 늘 눈 뜨고 있는 사람 (꿀잠 0 · 노선도를 보고 제때 내림) — 시험 · 비교용
export function awakePolicy(react = 400) {
  let act = -1
  return (ride, s, ev) => {
    const v = view(ride, s)
    if (ev.includes('seat') || (v.doors && v.mine && act < 0)) act = act >= 0 ? act : s.t + react
    const out = { hold: false }
    if (act >= 0 && s.t >= act) {
      if (s.seat > 0) out.sit = true
      if (v.doors && v.mine) out.exit = true
      if (!out.sit && !out.exit) act = -1
    }
    return out
  }
}
