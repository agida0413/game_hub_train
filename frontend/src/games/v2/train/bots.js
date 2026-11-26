// 「내릴게요」 v3 난이도 측정 봇 — 순수 함수 (시험 · 측정에서만 쓴다)
//   잘하는 사람(engine.js expertPolicy, 별 기준) · 사람 흉내 · 처음 온 사람 · 늘 깨어 있음 · 계속 누름 · 무작위로 견준다.
//   봇은 화면이 보여 주는 것만 본다: 눈을 뜨면 노선도(지금 역), 눈을 감으면 문 열린 빛(정차) · 스치는 빛(통과) · 기울기 · 자리 빛(흐리게).
//   사람 흉내의 수치는 '규칙을 대충 아는 출퇴근러' 가정이다. 운영 데이터가 쌓이면(metrics.js ab50) 이 수치를 맞춘다.
import { LINES, SEAT_DELAY, awakePolicy, expertPolicy, nodFrac, playRide, starsFor, view } from './engine.js'

export const HUMAN = {
  react: 450, jitter: 120, reactMin: 220,   // 반응 (ms)
  release: [0.55, 0.92],                    // 고개가 이만큼 기울면 손을 뗌 (잠들 때마다 이 사이에서)
  greedy: 0.07,                             // 욕심 — 기울어도 버팀(꾸벅)
  reopen: [250, 800],                       // 눈 뜬 뒤 다시 누르기까지
  seeStop: 0.92,                            // 눈 감고도 문 열린 빛을 알아챔
  seePass: 0.8,                             // 눈 감고도 스치는 빛을 역 하나로 셈
  check: 0.9,                               // 눈 뜨면 노선도를 보고 센 것을 바로잡음
  caution: 0.55,                            // 내릴 역 바로 전 구간은 깨어 있음
  standLook: 0.75,                          // 서 있으면 정차 빛에 눈 떠서 자리를 봄
  seatGlow: 0.5,                            // 눈 감고 있는데 자리 빛을 알아챔
  haste: 0.06,                              // 헷갈리는 역(첫 글자가 같음)에서 덜컥 내림
}

// know = 아는 것 { tilt: 기울면 떼기, pass: 스치는 빛도 역, glow: 문 빛 } — 처음 온 사람은 화면의 한 줄 · 실패로 배운다
export function humanPolicy(r, h = HUMAN, know = { tilt: true, pass: true, glow: true }, guide = null) {
  let at = 0
  let doorK = -1
  let wakeUntil = -1
  let act = null
  let lastOpen = -1e9
  let thr = 0.8
  let reopen = 400
  let synced = false
  let hasted = false
  const react = () => Math.max(h.reactMin, h.react + (r() + r() + r() - 1.5) * h.jitter * 1.4)
  const groggy = () => (s0) => (s0.closed ? 300 + r() * 500 : 0)   // 자다 깨면 정신 차리는 데 0.3~0.8초 더
  const late = groggy()
  const U = ([a, b]) => a + r() * (b - a)
  return (ride, s, ev) => {
    const v = view(ride, s)
    const awake = !s.closed
    const passed = v.kind === 'run' ? v.k - 1 : v.k
    if (ev.includes('open') || ev.includes('bump') || ev.includes('wake')) { lastOpen = s.t; reopen = U(h.reopen); synced = false }
    if (ev.includes('bump') && !know.tilt && r() < 0.8) know.tilt = true
    if (ev.includes('close')) thr = know.tilt ? (r() < h.greedy ? 1.1 : U(h.release)) : 0.75 + r() * 0.35
    // 역 세기 — 깨어 있으면 보고, 자고 있으면 빛으로
    if (ev.includes('arrive')) {
      const seen = awake || r() < (know.glow ? h.seeStop : 0.6) * (0.85 + 0.15 * (ride.glow ?? 1))   // 막차는 빛이 흐리다
      if (seen) { at++; doorK = at } else doorK = -1
      if (seen && at === ride.dest) { wakeUntil = Infinity; act = { t: s.t + react() + late(s), what: 'exit' } }
      else if (seen && !s.seated && r() < h.standLook) wakeUntil = Math.max(wakeUntil, s.t + SEAT_DELAY + react() + 400)
      if (guide && v.mine) { wakeUntil = Infinity; act = { t: s.t + react(), what: 'exit' } }   // 첫 판 안내: 내릴 역에서 문이 기다린다
    }
    if (ev.includes('pass') && (awake || r() < (know.pass ? h.seePass : 0.4) * (0.7 + 0.3 * (ride.glow ?? 1)))) at++
    if (ev.includes('depart')) {
      doorK = -1
      if (at === ride.dest - 1 && r() < h.caution) wakeUntil = Infinity
    }
    // 눈 뜨고 노선도가 또렷해지면(0.6초) 본다 — 잠깐 깜빡여서는 못 읽는다
    if (awake && !synced && v.route >= 1) { synced = true; if (r() < h.check) at = passed }
    // 자리
    if (ev.includes('seat') && !s.seated) {
      if (awake || guide || r() < h.seatGlow) { act = { t: s.t + react() + late(s), what: 'sit' }; wakeUntil = Math.max(wakeUntil, act.t + 200) }
    }
    if (ev.includes('sit') && wakeUntil === Infinity && !(v.doors && at === ride.dest)) wakeUntil = -1
    const out = { hold: false }
    // 헷갈리는 역에서 덜컥
    if (v.doors && v.k === ride.decoyAt && awake && !hasted) { hasted = true; if (r() < h.haste) out.exit = true }
    if (act && s.t >= act.t && awake) {   // 눈꺼풀이 다 올라갈 때까지 계속 누른다
      if (act.what === 'sit') { if (s.seat > 0 && !s.seated) out.sit = true; else act = null }
      else if (act.what === 'exit') {
        if (!v.doors) act = null
        else if (act.go === undefined) act.go = v.mine || r() >= h.check   // 눈 뜨고 노선도를 보면 아닌 역에선 안 내림
        if (act && act.go) out.exit = true
        else if (act) { act = null; wakeUntil = -1 }
      }
    }
    if (s.t < wakeUntil) return out
    if (s.closed && nodFrac(s) >= thr) return out
    out.hold = s.t - lastOpen >= reopen
    return out
  }
}

// 처음 온 사람: 첫 노선은 안내(손가락 · 문이 기다림)를 따른다. 기울기 · 통과 빛은 모르고 시작해 한 줄 짚기와 꾸벅으로 배운다.
export const NEWBIE = { read: { tilt: 0.6, pass: 0.7, door: 0.7 } }
export function newbieDay(rides, r, h = HUMAN, nb = NEWBIE) {
  const know = { tilt: false, pass: false, glow: false }
  return rides.map((ride, l) => {
    // 짚기 한 줄: 처음 기울 때 '기울면 손 떼기' · 처음 통과 '서지 않고 지나는 역' · 처음 자다 정차 '문 열리면 빛' — 그날 처음 한 번
    const pol = humanPolicy(r, h, know, l === 0 ? 'tutor' : null)
    const wrap = (ride2, s, ev) => {
      if (!know.tilt && s.closed && nodFrac(s) >= 0.5 && r() < nb.read.tilt / 20) know.tilt = true
      if (!know.pass && ev.includes('pass') && r() < nb.read.pass) know.pass = true
      if (!know.glow && ev.includes('arrive') && s.closed && r() < nb.read.door) know.glow = true
      return pol(ride2, s, ev)
    }
    return playRide(ride, wrap)
  })
}

export const BOTS = {
  expert: () => expertPolicy(),
  human: (r) => humanPolicy(r),
  awake: () => awakePolicy(),
  hold: () => () => ({ hold: true }),                                  // 계속 누름 (꾸벅 뒤 안 떼서 깨어 있음)
  random: (r) => { let h = false; return () => { if (r() < 0.04) h = !h; return { hold: h, exit: r() < 0.01, sit: r() < 0.05 } } },
}

// 여러 날 재기: days = [[노선1, 노선2, 노선3], ...]. 노선별 제때 내림 · 아슬아슬 · 일찍 · 지나침 · 별 셋 · 평균 별 · 꿀잠/기준 · 꾸벅
export function summarize(rows) {
  const N = rows.length || 1
  const c = (f) => rows.filter(f).length / N
  return {
    ok: c((x) => x.res.outcome === 'ok'),
    early: c((x) => x.res.outcome === 'early'),
    miss: c((x) => x.res.outcome === 'miss'),
    star3: c((x) => x.stars === 3),
    stars: rows.reduce((n, x) => n + x.stars, 0) / N,
    restRatio: rows.reduce((n, x) => n + x.res.rest / Math.max(1, x.par), 0) / N,
    bumps: rows.reduce((n, x) => n + x.res.bumps, 0) / N,
    seated: c((x) => x.res.seated),
  }
}
export function measure(days, bot, rFor) {
  const per = Array.from({ length: LINES }, () => [])
  days.forEach((rides, n) => {
    const r = rFor(n)
    rides.forEach((ride, l) => {
      const res = playRide(ride, BOTS[bot](r))
      per[l].push({ res, par: ride.par, stars: starsFor(res, ride.par) })
    })
  })
  return per.map(summarize)
}
export function measureNewbie(days, rFor) {
  const per = Array.from({ length: LINES }, () => [])
  days.forEach((rides, n) => {
    newbieDay(rides, rFor(n)).forEach((res, l) => per[l].push({ res, par: rides[l].par, stars: starsFor(res, rides[l].par) }))
  })
  return per.map(summarize)
}
