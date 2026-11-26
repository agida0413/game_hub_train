// 「내릴게요」 v3 「꾸벅」 — 노선 만들기 · 한 틱 규칙(졸기 · 깊이 · 꾸벅 · 덜컹 · 자리 · 내림) · 화면이 보는 것 · 별 · 공유 · 지표 · AI 말 자리 · 기기 저장 · 금지 기호 · 실존 이름 없음
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import {
  BUMP, CODE_RE, DEPTH, FACES, JOLT_BUMP_AT, LEVEL, LINES, LINE_NAMES, PAIRS, ROUTE_MS, STAND, STAR_AT, STATION_POOL,
  awakePolicy, depthOf, expertPolicy, generateRide, initState, isDaily, nodFrac, outcomeKey, playRide, restPts, rideMs, shareText, starsFor, step, todayCode, view,
} from '../src/games/v2/train/engine.js'

const codes = Array.from({ length: 60 }, (_, i) => `2026${String(1 + (i % 12)).padStart(2, '0')}${String(1 + (i % 28)).padStart(2, '0')}`)
const all = codes.flatMap((c) => Array.from({ length: LINES }, (_, l) => generateRide(c, l)))

// 손으로 만든 짧은 노선 (규칙 하나씩 시험): 1역 정차(자리 남) 다음 2역(내릴 역) 정차
const mkRide = (o = {}) => ({
  code: 't', level: 0, name: '출근길', stations: ['가람', '나루', '다솜', '라온', '마루'], dest: 2, pass: [], decoyAt: -1, nods: [99999], faces: FACES, groggy: 150, glow: 1, dream: 0, par: 10,
  phases: [
    { kind: 'run', k: 1, dur: 5000, ann: 2600, jolt: -1 },
    { kind: 'stop', k: 1, dur: 2600, seat: { at: 400, window: 1000, spot: 1 } },
    { kind: 'run', k: 2, dur: 5000, ann: 2600, jolt: 3000 },
    { kind: 'stop', k: 2, dur: 2000, seat: null },
  ],
  ...o,
})
const go = (R, s, ms, inp = {}) => { let x = s; const ev = []; for (let t = 0; t < ms; t += 50) { x = step(R, x, 50, inp); ev.push(...x.ev) } return { s: x, ev } }
const near = (a, b, tol = 0.15) => assert.ok(Math.abs(a - b) <= tol, `${a} 는 ${b} 근처여야`)

test('같은 코드면 같은 노선 · 날짜 · 다시 타기 번호마다 새 노선', () => {
  assert.deepEqual(generateRide('20261125', 1), generateRide('20261125', 1))
  assert.notDeepEqual(generateRide('20261126', 1).stations, generateRide('20261125', 1).stations)
  assert.notDeepEqual(generateRide('20261125-a1', 2).phases, generateRide('20261125-b2', 2).phases)
  assert.match(todayCode(new Date(2026, 10, 3)), /^20261103$/)
  for (const c of ['20261125', '20261125-k3x9a']) assert.ok(CODE_RE.test(c), c)
  for (const c of ['2026112', '20261125-', '20261125-ABC', '20261125/x', 'abc']) assert.ok(!CODE_RE.test(c), c)
  assert.ok(isDaily('20261125') && !isDaily('20261125-a'))
})

test('노선 모양: 역 이름 가상 · 짝 하나에서 하나씩 · 통과 · 헷갈리는 역 · 자리 · 덜컹 자리', () => {
  for (const R of all) {
    const L = LEVEL[R.level]
    assert.ok(R.dest >= L.dest[0] && R.dest <= L.dest[1])
    assert.equal(R.stations.length, R.dest + 3, '출발역 + 내릴 역까지 + 뒤로 두 역')
    assert.equal(new Set(R.stations).size, R.stations.length)
    R.stations.forEach((n) => assert.ok(STATION_POOL.includes(n), n))
    // 첫 글자가 같은 역은 '헷갈리는 역' 짝뿐
    const heads = R.stations.map((n) => n[0])
    const dup = heads.filter((h, i) => heads.indexOf(h) !== i)
    if (R.decoyAt > 0) { assert.deepEqual(dup, [R.stations[R.dest][0]]); assert.equal(R.stations[R.decoyAt][0], R.stations[R.dest][0]) } else assert.equal(dup.length, 0)
    // 달림 · 정차/통과가 역마다 번갈아
    assert.equal(R.phases.length, R.dest * 2)
    R.phases.forEach((p, i) => {
      assert.equal(p.k, Math.floor(i / 2) + 1)
      assert.equal(p.kind === 'run', i % 2 === 0)
      if (p.kind === 'run') { assert.ok(p.dur >= L.run[0] - 50 && p.dur <= L.run[1] + 50); if (p.ann >= 0) assert.ok(p.ann > 0 && p.ann < p.dur) }
    })
    const passK = R.phases.filter((p) => p.kind === 'pass').map((p) => p.k)
    assert.deepEqual(passK, R.pass)
    assert.equal(R.pass.length, L.pass)
    R.pass.forEach((k) => { assert.ok(k >= 2 && k <= R.dest - 2, `통과 역 ${k}`); assert.equal(R.phases[(k - 1) * 2].ann, -1, '통과 역은 방송 없음') })
    assert.equal(R.phases[R.phases.length - 1].kind, 'stop', '내릴 역은 정차')
    if (L.decoy) { assert.ok(R.decoyAt >= R.dest - 2 && R.decoyAt < R.dest); assert.ok(!R.pass.includes(R.decoyAt), '헷갈리는 역은 정차') } else assert.equal(R.decoyAt, -1)
    const seats = R.phases.filter((p) => p.seat)
    assert.equal(seats.length, R.level === 0 ? 1 : L.seats)
    seats.forEach((p) => { assert.equal(p.kind, 'stop'); assert.ok(p.k < R.dest); assert.ok(p.seat.at + p.seat.window <= p.dur, '자리 틈은 문 열린 동안'); assert.ok(p.seat.spot >= 0 && p.seat.spot <= 2) })
    if (R.level === 0) assert.equal(seats[0].k, 1, '첫 노선은 첫 역에서 자리가 난다(배우는 자리)')
    const jolts = R.phases.filter((p) => p.kind === 'run' && p.jolt >= 0)
    assert.equal(jolts.length, L.jolts)
    jolts.forEach((p) => { assert.ok(p.jolt > 0 && p.jolt < p.dur); if (R.level === 0) assert.ok(p.k >= 3, '첫 노선 덜컹은 셋째 구간부터') })
    assert.ok(R.nods.every((n) => n >= L.nod[0] && n <= L.nod[1]))
    assert.equal(R.groggy, L.groggy)
    assert.ok(R.par >= 1)
    assert.ok(rideMs(R) >= 25000 && rideMs(R) <= 50000, `한 노선 ${rideMs(R)}ms (하루 셋 2~3분)`)
    assert.equal(R.name, LINE_NAMES[R.level])
  }
})

test('졸기: 꾹 누르면 눈이 감기고 감은 동안만 꿀잠이 쌓인다 · 오래 이어 잘수록 빠르다(깊이 1 · 2 · 3)', () => {
  const R = mkRide()
  let s = { ...initState(), seated: true }
  s = step(R, s, 50, { hold: true })
  assert.ok(s.closed && s.ev.includes('close'))
  ;({ s } = go(R, s, 1150, { hold: true }))
  assert.equal(s.streak, DEPTH[0])
  assert.equal(depthOf(s.streak), 2)
  near(s.rest, 1.25)
  ;({ s } = go(R, s, DEPTH[1] - DEPTH[0], { hold: true }))
  assert.equal(depthOf(s.streak), 3)
  near(s.rest, 1.25 + 2.8)
  ;({ s } = go(R, s, 1000, { hold: true }))
  near(s.rest, 4.05 + 3)
  const r0 = s.rest
  s = step(R, s, 50, { hold: false })
  assert.ok(!s.closed && s.ev.includes('open'))
  ;({ s } = go(R, s, 1000, {}))
  assert.equal(s.rest, r0, '눈 뜨면 안 쌓인다')
  // 다시 감으면 깊이 1부터
  s = step(R, s, 50, { hold: true })
  assert.equal(depthOf(s.streak), 1)
})

test('서서 졸면 얕다: 꿀잠 절반 · 꾸벅까지 시간 0.7배', () => {
  const R = mkRide({ nods: [3000] })
  const sit = go(R, { ...initState(), seated: true }, 1000, { hold: true }).s
  const stand = go(R, initState(), 1000, { hold: true }).s
  near(stand.rest, sit.rest * STAND.rate, 0.01)
  assert.ok(!go(R, initState(), 2050, { hold: true }).ev.includes('bump'))
  const st = go(R, initState(), 2150, { hold: true })
  assert.ok(st.ev.includes('bump'), '서서는 3초의 0.7배(2.1초)에 꾸벅')
  assert.ok(!go(R, { ...initState(), seated: true }, 2150, { hold: true }).ev.includes('bump'))
})

test('꾸벅: 너무 오래 자면 이번에 모은 꿀잠 절반이 날아가고, 떼었다 다시 눌러야 다시 존다', () => {
  const R = mkRide({ nods: [3000, 3000] })
  let s = { ...initState(), seated: true }
  let ev
  ;({ s, ev } = go(R, s, 2950, { hold: true }))
  assert.ok(!ev.includes('bump'))
  const before = s.rest
  assert.ok(nodFrac(s) > 0.95)
  ;({ s, ev } = go(R, s, 50, { hold: true }))
  assert.ok(ev.includes('bump'))
  assert.equal(s.bumps, 1)
  assert.ok(!s.closed && s.needRelease)
  near(s.rest, (before + 0.15) * BUMP.keep, 0.05)
  ;({ s } = go(R, s, 2000, { hold: true }))
  assert.ok(!s.closed, '누른 채로는 다시 안 잔다')
  s = step(R, s, 50, { hold: false })
  s = step(R, s, 50, { hold: true })
  assert.ok(s.closed, '뗐다가 누르면 다시 존다 (꾸벅 뒤 1.2초가 지났으면)')
  // 꾸벅 바로 뒤에는 1.2초 동안 못 잔다
  let t = { ...initState(), seated: true }
  ;({ s: t } = go(R, t, 3000, { hold: true }))
  assert.equal(t.bumps, 1)
  t = step(R, t, 50, { hold: false })
  t = step(R, t, 50, { hold: true })
  assert.ok(!t.closed && t.forced > 0)
})

test('덜컹: 고개가 덜 기울었으면 깨기만 · 반 넘게 기울었으면 꾸벅 · 서서는 늘 휘청(꾸벅)', () => {
  const at2 = (o) => ({ ...initState(), ph: 2, ...o })   // 둘째 달림(덜컹 3초)
  const light = go(mkRide({ nods: [99999] }), at2({ seated: true }), 3050, { hold: true })
  assert.ok(light.ev.includes('jolt') && light.ev.includes('wake') && !light.ev.includes('bump'))
  assert.ok(!light.s.closed && light.s.needRelease)
  const deep = go(mkRide({ nods: [4000] }), at2({ seated: true }), 3050, { hold: true })
  assert.ok(3000 / 4000 >= JOLT_BUMP_AT)
  assert.ok(deep.ev.includes('bump'))
  const stand = go(mkRide({ nods: [99999] }), at2({}), 3050, { hold: true })
  assert.ok(stand.ev.includes('bump'))
  const awake = go(mkRide(), at2({ seated: true }), 3050, {})
  assert.ok(awake.ev.includes('jolt') && !awake.ev.includes('wake') && !awake.ev.includes('bump'), '깨어 있으면 흔들리기만')
})

test('자리: 문이 열리고 앞사람이 일어나면 틈 안에 눌러야 앉는다 · 눈 감고는 못 앉는다 · 늦으면 다른 사람이', () => {
  const R = mkRide()
  let s = { ...initState(), ph: 1 }
  let ev
  ;({ s, ev } = go(R, s, 400, {}))
  assert.ok(ev.includes('seat') && s.seat > 0)
  assert.equal(view(R, s).seat, true)
  assert.equal(view(R, s).seatSpot, 1)
  s = step(R, s, 50, { hold: true, sit: true })
  assert.ok(!s.seated, '눈 감고 누름은 안 먹힌다')
  s = step(R, s, 50, { sit: true })
  assert.ok(!s.seated, '눈꺼풀이 올라가는 동안(groggy)은 못 누른다')
  ;({ s } = go(R, s, 150, {}))
  s = step(R, s, 50, { sit: true })
  assert.ok(s.seated && s.ev.includes('sit'))
  assert.equal(s.sitAt, 1)
  // 늦으면 놓친다
  const late = go(R, { ...initState(), ph: 1 }, 1500, {})
  assert.ok(late.ev.includes('seatLost') && !late.s.seated)
  assert.equal(late.s.seatsLost, 1)
})

test('내림: 내릴 역 문 열린 동안 내릴게요 = 제때 · 다른 역 = 일찍 · 문이 닫히면 지나침 · 눈 감고는 못 내림', () => {
  const R = mkRide()
  const early = step(R, { ...initState(), ph: 1 }, 50, { exit: true })
  assert.ok(early.done && early.outcome === 'early' && early.exitAt === 1)
  const ok = step(R, { ...initState(), ph: 3, pt: 500 }, 50, { exit: true })
  assert.ok(ok.done && ok.outcome === 'ok')
  assert.equal(ok.margin, 1500)
  assert.equal(outcomeKey(ok), 'ok')
  assert.equal(outcomeKey({ ...ok, margin: 600 }), 'close')
  const shut = step(R, { ...initState(), ph: 3, seated: true }, 50, { hold: true, exit: true })
  assert.ok(!shut.done, '눈 감고는 못 내린다')
  const run = step(R, { ...initState(), ph: 2 }, 50, { exit: true })
  assert.ok(!run.done, '달리는 중에는 못 내린다')
  const miss = go(R, { ...initState(), ph: 3, seated: true }, 2100, { hold: true })
  assert.ok(miss.s.done && miss.s.outcome === 'miss' && miss.ev.includes('miss'))
  assert.equal(outcomeKey(miss.s), 'miss')
  assert.equal(outcomeKey(early), 'early')
  const done = step(R, ok, 50, { hold: true })
  assert.equal(done.outcome, 'ok', '끝난 뒤에는 그대로')
})

test('안내가 기다리는 동안(pause): 열차 시계가 멈추고 눈은 뜬 채, 눈꺼풀은 올라간다', () => {
  const R = mkRide()
  let s = { ...initState(), ph: 1, pt: 400, seat: 1000 }
  const a = go(R, s, 3000, { pause: true, hold: true })
  assert.equal(a.s.t, 0)
  assert.equal(a.s.seat, 1000)
  assert.ok(!a.s.closed)
  s = step(R, a.s, 50, { pause: true, sit: true })
  assert.ok(s.seated)
})

test('화면이 보는 것: 눈 감으면 노선도가 사라지고, 눈 뜨고 0.6초 지나야 또렷 · 방송 · 남은 역', () => {
  const R = mkRide()
  let s = initState()
  assert.equal(view(R, s).route, 1)
  assert.equal(view(R, s).left, 1)
  assert.equal(view(R, s).annOn, false)
  ;({ s } = go(R, s, 2600, {}))
  assert.equal(view(R, s).annOn, true)
  s = step(R, s, 50, { hold: true })
  assert.equal(view(R, s).route, 0)
  s = step(R, s, 50, {})
  assert.ok(view(R, s).route < 0.2)
  ;({ s } = go(R, s, ROUTE_MS, {}))
  assert.equal(view(R, s).route, 1)
  const st = view(R, { ...initState(), ph: 3, pt: 500 })
  assert.ok(st.doors && st.mine && st.left === 0 && st.dwellLeft === 1500)
})

test('별 기준: 잘하는 사람 흉내는 늘 제때 내려 별 셋 · 늘 깨어 있으면 별 하나 · 계속 누르면 지나침', () => {
  for (const R of all) {
    const ex = playRide(R, expertPolicy())
    assert.equal(ex.outcome, 'ok', `${R.code}:${R.level}`)
    assert.equal(Math.round(ex.rest), R.par)
    assert.equal(starsFor(ex, R.par), 3)
    const aw = playRide(R, awakePolicy())
    assert.equal(aw.outcome, 'ok')
    assert.equal(aw.rest, 0)
    assert.equal(starsFor(aw, R.par), 1, '깨어만 있으면 별 하나')
    assert.equal(playRide(R, () => ({ hold: true })).outcome, 'miss')
  }
  assert.deepEqual([0, 0.49, 0.5, 0.79, 0.8, 1.2].map((x) => starsFor({ outcome: 'ok', rest: 100 * x }, 100)), [1, 1, 2, 2, 3, 3])
  assert.equal(STAR_AT[0], 0.5)
  assert.equal(starsFor({ outcome: 'miss', rest: 999 }, 10), 0)
  assert.equal(starsFor({ outcome: 'early', rest: 999 }, 10), 0)
  assert.equal(restPts(12.6), 13)
})

test('공유 문장', () => {
  assert.equal(shareText([{ outcome: 'ok', rest: 40.2 }, { outcome: 'ok', rest: 30 }, { outcome: 'ok', rest: 20.4 }]), '내릴게요 꿀잠 90 · 다 제때 내림 — 너는?')
  assert.equal(shareText([{ outcome: 'ok', rest: 10 }, { outcome: 'miss', rest: 5 }]), '내릴게요 꿀잠 15 · 내릴 역 지나침 — 너는?')
  assert.equal(shareText([{ outcome: 'early', rest: 1 }]), '내릴게요 꿀잠 1 · 한 역 일찍 내림 — 너는?')
  assert.ok(shareText([], 'http://x').endsWith('http://x'))
})

test('지표: 노선별 숫자만 기기에 세고, 서버로는 A/B 이름만 보낸다 (개인정보 없음)', async () => {
  const mem = {}
  globalThis.localStorage = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v) } }
  const m = await import('../src/games/v2/train/metrics.js')
  assert.deepEqual([4000, 5000, 9000, 19000, 30000, 31000].map(m.tapBucket), ['t5', 't5', 't10', 't20', 't30', 't99'])
  const sent = []
  m.setSender((label) => sent.push(label))
  m.setArm('')
  m.recordGo('cover')
  m.recordGo('l1')
  m.recordFirstTap(4200)
  m.recordLine(0, { key: 'ok', stars: 3, bumps: 1, sitAt: 1 })
  m.recordLine(2, { key: 'miss', stars: 0, bumps: 5, sitAt: 0 })
  assert.deepEqual(m.loadCounts(), { tap_t5: 1, l1_ok: 1, l1_st3: 1, l3_miss: 1, l3_st0: 1 })
  assert.deepEqual(sent, ['ab50_go_cover', 'ab50_go_l1', 'ab50_tap1_t5', 'ab50_l1_ok', 'ab50_l1_st3', 'ab50_l1_bump1', 'ab50_l1_seat1', 'ab50_l3_miss', 'ab50_l3_st0', 'ab50_l3_bump3', 'ab50_l3_seat0'])
  sent.length = 0
  m.setArm('b')
  m.recordGo('l1')
  m.recordLine(1, { key: 'close', stars: 2, bumps: 0, sitAt: 3 })
  assert.deepEqual(sent, ['ab50_go_l1', 'ab51_b_go', 'ab50_l2_close', 'ab50_l2_st2', 'ab50_l2_bump0', 'ab50_l2_seat3', 'ab51_b_l2close', 'ab51_b_l2b0'])
  m.setArm('x')
  sent.length = 0
  m.recordLine(0, { key: 'nope' })
  assert.deepEqual(sent, [], '모르는 결과는 안 보낸다')
  m.setSender(() => { throw new Error('net') })
  assert.doesNotThrow(() => m.recordLine(0, { key: 'ok' }))
  mem['kyj.train.m2'] = JSON.stringify({ l1_ok: 2, nope: 5, l9_ok: 1, tap_t7: 1 })
  assert.deepEqual(m.loadCounts(), { l1_ok: 2 })
  assert.equal(mem['kyj.train.m1'], undefined, '옛 판 집계 키는 건드리지 않는다')
  assert.equal(m.armOf('g_abc'), m.armOf('g_abc'))
  const n = Array.from({ length: 400 }, (_, i) => m.armOf(`g_${i.toString(36)}x${i * 7919}`)).filter((a) => a === 'b').length
  assert.ok(n > 160 && n < 240, `b 갈래 ${n}/400`)
  m.setSender(null)
  m.setArm('')
  delete globalThis.localStorage
})

test('지표 이름: 화면 · 서버 A/B 정규식에 모두 맞고, 수가 묶여 있고, 다른 게임 번호와 안 겹친다 (서버 변경 없이)', async () => {
  const m = await import('../src/games/v2/train/metrics.js')
  const labels = m.allLabels()
  assert.equal(new Set(labels).size, labels.length)
  assert.ok(labels.length <= 200, `이름 ${labels.length}개 (서버는 이름 · 날짜마다 HyperLogLog 하나)`)
  const an = readFileSync(new URL('../src/analytics.js', import.meta.url), 'utf8')
  const fe = new RegExp(an.match(/const AB_LABEL = \/(.+)\/\r?\n/)[1])
  assert.ok(/'train'/.test(an.match(/const GAMES = new Set\(\[(.+)\]\)/)[1]), '내릴게요는 화면 지표 게임 목록에 있다')
  const py = new URL('../../game_backend/app/core/game_stats.py', import.meta.url)
  const regs = [fe]
  if (existsSync(py)) {
    const src = readFileSync(py, 'utf8')
    regs.push(new RegExp(src.match(/AB_LABEL = re\.compile\(r"(.+)"\)/)[1]))
    assert.match(src.match(/^GAMES = \(([^)]+)\)/m)[1], /"train"/)
  }
  const xpPy = new URL('../../auth_service/app/xp.py', import.meta.url)
  if (existsSync(xpPy)) assert.match(readFileSync(xpPy, 'utf8').match(/^GAMES = \(([^)]+)\)/m)[1], /"train"/)
  const api = new URL('../../game_backend/app/api/common.py', import.meta.url)
  if (existsSync(api)) regs.push(new RegExp(readFileSync(api, 'utf8').match(/label: Optional\[str\] = Field\(.*pattern=r"([^"]+)"\)/)[1]))
  for (const re of regs) for (const l of labels) assert.match(l, re)
  for (const l of labels) assert.ok(l.length <= 40, l)
  const nums = new Set(labels.map((l) => Number(l.match(/^ab(\d+)_/)[1])))
  assert.deepEqual([...nums].sort(), [m.AB_PLAY, m.AB_TILT])
  const others = []
  const walk = (dir) => {
    for (const f of readdirSync(dir, { withFileTypes: true })) {
      const p = new URL(f.name + (f.isDirectory() ? '/' : ''), dir)
      if (f.isDirectory()) { if (!p.pathname.endsWith('/v2/train/')) walk(p) } else if (/\.(jsx?|mjs)$/.test(f.name)) others.push(readFileSync(p, 'utf8'))
    }
  }
  walk(new URL('../src/', import.meta.url))
  const used = new Set(others.join('\n').match(/ab\d{1,2}_/g) || [])
  for (const n of nums) assert.ok(!used.has(`ab${n}_`), `ab${n} 을 다른 게임이 쓴다`)
})

test('AI 말 자리: 규칙 문장이 기본 · 가짜 AI 말 묶음은 말만 바꾸고 · 어긋난 말은 하나씩 규칙 문장으로 (AI 호출 0원)', async () => {
  const v = await import('../src/games/v2/train/voice.js')
  const R = v.RULE_VOICE
  assert.deepEqual(R.ann('달무리'), ['다음 역은 ', '달무리', ''])
  assert.ok(v.RULE_DREAMS.includes(R.dream(0)))
  assert.ok(v.RULE_BUMPS.includes(R.bump(3)))
  for (const x of [...v.RULE_DREAMS, ...v.RULE_BUMPS]) assert.ok(x.length >= 2 && x.length <= 12, x)
  const M = v.makeVoice(v.mockPack('20261125'))
  const [a, n] = M.ann('물푸레')
  assert.equal(n, '물푸레')
  assert.notEqual(a, '다음 역은 ')
  assert.ok(!v.RULE_DREAMS.includes(M.dream(1)))
  for (const code of codes) {
    const V = v.makeVoice(v.mockPack(code))
    for (let i = 0; i < 5; i++) { assert.ok(V.dream(i).length <= 12); assert.ok(V.bump(i).length <= 8) }
  }
  const bad = v.makeVoice({ ann: '다음은 역입니다', dream: ['젊은 날의 꿈', `바다${String.fromCodePoint(0x1f30a)}`, 'http://x.kr', '좋은 꿈'], bump: ['배려석입니다', '아주아주아주 깜짝 놀랐어요', 7] })
  assert.deepEqual(bad.ann('꽃담'), ['다음 역은 ', '꽃담', ''])
  assert.deepEqual(v.makeVoice({ ann: '{역} 그리고 {역}' }).ann('꽃담'), ['다음 역은 ', '꽃담', ''])
  assert.equal(bad.dream(0), '좋은 꿈', '걸러진 것만 빠지고 맞는 말은 그대로')
  assert.ok(v.RULE_BUMPS.includes(bad.bump(0)), '맞는 말이 하나도 없으면 규칙 문장')
  // 말 자리는 판정을 바꾸지 못한다: 엔진은 voice.js 를 쓰지 않는다
  const eng = readFileSync(new URL('../src/games/v2/train/engine.js', import.meta.url), 'utf8')
  assert.ok(!/voice\.js['"]/.test(eng.replace(/\/\/.*$/gm, '')))
  // AI 호출 0원: 게임 폴더 어디에도 네트워크 호출 · LLM 이름이 없다 (지표는 analytics.js 의 gameEvent 로만)
  const dir = new URL('../src/games/v2/train/', import.meta.url)
  for (const f of readdirSync(dir).filter((x) => /\.jsx?$/.test(x))) {
    const t = readFileSync(new URL(f, dir), 'utf8').replace(/\/\/.*$/gm, '')
    assert.ok(!/\bfetch\(|XMLHttpRequest|WebSocket|anthropic|openai|gemini|\/api\//i.test(t), f)
  }
})

test('기기 저장: 같은 키(train.v2 — 옛 kyj.train.v2, 2026-11-26 게임 id) 안의 v3 칸만 쓰고 옛 판 기록은 그대로 · 깨진 저장 · 막힌 저장', async () => {
  const mem = { 'train.v2': JSON.stringify({ days: { 20261124: [1, 2, 0] }, seen: ['tut', 'grad'], music: false }) }
  globalThis.localStorage = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v) } }
  const s = await import('../src/games/v2/train/store.js')
  assert.deepEqual(s.loadSeen(), [], '옛 판 본 짚기는 새 판에 안 섞인다')
  assert.equal(s.loadMusic(), false, '음악 켜짐은 같이 쓴다')
  s.saveSeen(new Set(['tilt', 'nope', 'pass']))
  s.saveDay('20261125', [{ outcome: 'ok', rest: 40.4, stars: 3 }, { outcome: 'miss', rest: 10, stars: 0 }, { outcome: 'ok', rest: 22, stars: 2 }])
  const o = JSON.parse(mem['train.v2'])
  assert.deepEqual(o.days, { 20261124: [1, 2, 0] }, '옛 판 결과 그대로')
  assert.deepEqual(o.seen, ['tut', 'grad'], '옛 판 본 짚기 그대로')
  assert.deepEqual(s.loadSeen(), ['tilt', 'pass'])
  assert.deepEqual(s.loadDay('20261125'), [{ o: 'ok', r: 40, s: 3 }, { o: 'miss', r: 10, s: 0 }, { o: 'ok', r: 22, s: 2 }])
  assert.equal(s.loadBest(), 72)
  assert.equal(s.loadPlays(), 1)
  s.saveDay('20261125-a', [{ outcome: 'ok', rest: 5, stars: 1 }, { outcome: 'ok', rest: 5, stars: 1 }, { outcome: 'ok', rest: 5, stars: 1 }])
  assert.equal(s.loadBest(), 72, '최고는 내려가지 않는다')
  assert.equal(s.loadPlays(), 2)
  s.resetSeen()
  assert.deepEqual(s.loadSeen(), [])
  assert.equal(s.loadMusic(), false)
  assert.equal(s.loadDay('20261125-a').length, 3, '다시 보기가 결과를 지우지 않는다')
  mem['train.v2'] = '{깨짐'
  assert.deepEqual(s.loadSeen(), [])
  assert.deepEqual(s.loadDay('20261125'), [])
  mem['train.v2'] = JSON.stringify({ v3: { seen: 'tilt', days: { x: 'y' } } })
  assert.deepEqual(s.loadSeen(), [])
  assert.deepEqual(s.loadDay('x'), [])
  globalThis.localStorage = { getItem: () => { throw new Error('막힘') }, setItem: () => { throw new Error('막힘') } }
  assert.deepEqual(s.loadSeen(), [])
  assert.doesNotThrow(() => s.saveSeen(['tilt']))
  assert.doesNotThrow(() => s.saveDay('20261125', []))
  // 화면의 짚기 이름(LESSONS)은 모두 저장 이름 안에 있다
  const { LESSONS } = await import('../src/games/v2/train/tutorial.js')
  for (const k of Object.keys(LESSONS)) assert.ok(s.SEEN_KEYS.includes(k), k)
  delete globalThis.localStorage
})

test('이모지 · 금지 기호 없음, 배려석 · 실존 노선 · 역 이름 없음 (소스 전체)', () => {
  const dir = new URL('../src/games/v2/train/', import.meta.url)
  const span = (a, b) => `${String.fromCharCode(a)}-${String.fromCharCode(b)}`
  const bad = new RegExp(`[\\p{Extended_Pictographic}${span(0x2190, 0x21ff)}${span(0x2460, 0x24ff)}${span(0x25a0, 0x25ff)}${span(0x2600, 0x27bf)}${span(0x2b00, 0x2bff)}${String.fromCharCode(0xfe0f, 0x20e3)}${span(0x2776, 0x2793)}]`, 'u')
  for (const f of readdirSync(new URL('./', import.meta.url)).filter((x) => /^v2-train.*\.test\.mjs$/.test(x))) {
    readFileSync(new URL(f, import.meta.url), 'utf8').split('\n').forEach((line, i) => assert.ok(!bad.test(line), `${f}:${i + 1}`))
  }
  const real = /(노약자|임산부|교통약자|분당선|신분당|경의중앙|공항철도|코레일|서울교통공사|지하철\s*\d호선|[1-9]호선|KORAIL|Metro|Subway|강남역|서울역|2호선)/i
  const files = readdirSync(dir).filter((f) => /\.(jsx?|css|md)$/.test(f))
  assert.ok(files.length >= 6)
  for (const f of files) {
    const t = readFileSync(new URL(f, dir), 'utf8')
    t.split('\n').forEach((line, i) => {
      assert.ok(!bad.test(line), `${f}:${i + 1} ${line.trim()}`)
      assert.ok(!real.test(line), `${f}:${i + 1} ${line.trim()}`)
    })
  }
  const src = readFileSync(new URL('Proto.jsx', dir), 'utf8')
  assert.ok(src.includes('배려석은 비워 두세요'))
  // 서버 지표는 모두 게임 'train' 으로: 열기 · 시작 · 공유 · 판 흐름 A/B 이름 (클리어는 account/xp.js 의 awardXp 가 같이 보낸다)
  const code = src.replace(/\/\/.*$/gm, '')
  const calls = code.match(/track\([^)]*\)/g) || []   // 공용 약속(platform track) — 2026-11-26
  for (const ev of ['open', 'start', 'share']) assert.ok(calls.includes(`track('train', '${ev}')`), ev)
  assert.ok(calls.includes("track('train', 'ab', { label })"))
  for (const c of calls) assert.match(c, /^track\('train', /, c)
  assert.match(code, /exp\.add\('train', 'game_clear', `train:clear:\$\{code\}:\$\{run\.current\}`\)/)
  // 가상 역 이름: 2~3글자 한글, 짝 18개, 겹침 없음, 널리 알려진 실제 역 이름이 아님
  const REAL = ['강남', '서울', '시청', '종로', '신촌', '홍대입구', '잠실', '사당', '신도림', '구로', '용산', '영등포', '여의도', '왕십리', '합정', '노량진', '수원', '부평', '판교', '정자', '수서', '양재', '교대', '삼성', '선릉', '역삼', '건대입구', '동대문', '을지로', '광화문', '이태원', '성수', '혜화', '명동', '회기', '청량리', '상봉', '망원', '당산', '목동', '마곡', '김포', '계양', '송도', '해운대', '서면', '동대구', '반월당', '대전', '광주', '센텀', '별내', '오리', '미금', '야탑', '모란', '복정', '가천대', '태평', '도곡', '매봉', '학동', '논현', '신사', '압구정', '옥수', '금호', '약수', '버티고개', '한강진', '녹사평', '삼각지', '숙대입구', '남영', '이촌', '서빙고', '한남', '응봉', '뚝섬', '구의', '강변', '천호', '둔촌', '오금', '개롱', '거여', '마천', '가락시장', '석촌', '송파', '문정', '장지', '달월', '솔샘', '물금', '도라산', '도농', '새절', '모래내', '은행정', '별내별가람']
  assert.equal(PAIRS.length, 18)
  assert.equal(new Set(STATION_POOL).size, STATION_POOL.length)
  PAIRS.forEach(([a, b]) => assert.equal(a[0], b[0], `${a} ${b} 짝은 첫 글자가 같다`))
  assert.equal(new Set(PAIRS.map((p) => p[0][0])).size, PAIRS.length, '짝끼리는 첫 글자가 다르다')
  STATION_POOL.forEach((n) => {
    assert.match(n, /^[가-힣]{2,3}$/)
    assert.ok(!REAL.includes(n), n)
  })
})

