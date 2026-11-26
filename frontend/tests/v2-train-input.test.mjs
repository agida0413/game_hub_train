// 「내릴게요」 누름 처리 (2026-11-25 전체 시험) — 규칙(step)은 그대로, 화면이 사람 손을 엔진에 넘기는 방식만 고정한다
//   1) 엔터: 자리가 났으면 앉기만 · 아니면 내릴게요 단추가 보일 때만 내리기 (예전엔 엔터 = 앉기 + 내리기 동시라 PC 에서 앉자마자 일찍 내림)
//   2) 눈꺼풀이 덜 떴을 때(groggy) 누른 앉기 · 내릴게요는 다 뜨는 순간 받힌다 (예전엔 한 틱만 넘겨서 막차에서 손 떼자마자 누르면 사라짐)
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { LEVEL, enterTap, generateRide, initState, keepTap, step, view } from '../src/games/v2/train/engine.js'

const src = readFileSync(new URL('../src/games/v2/train/Proto.jsx', import.meta.url), 'utf8')
const code = src.replace(/\/\/.*$/gm, '')

// 첫 노선 처음부터 빈자리가 날 때까지 서서 간다 (눈 뜬 채)
function toSeat(R) {
  let s = initState()
  for (let t = 0; t < 60000 && !s.done; t += 50) {
    s = step(R, s, 50, {})
    if (s.seat > 0 && s.openMs >= R.groggy) return s
  }
  throw new Error('빈자리가 안 났다')
}

test('엔터: 빈자리가 보이면 앉기만 한다 — 자리 난 역에서 엔터를 눌러도 내리지 않는다', () => {
  assert.deepEqual(enterTap({ sit: false, exit: false }, { seat: true, exit: true }), { sit: true, exit: false })
  assert.deepEqual(enterTap({ sit: false, exit: false }, { seat: false, exit: true }), { sit: false, exit: true })
  assert.deepEqual(enterTap({ sit: false, exit: false }, { seat: false, exit: false }), { sit: false, exit: false }, '단추가 없으면 아무 일 없음')
  assert.deepEqual(enterTap({ sit: false, exit: false }), { sit: false, exit: false })
  // 엔진으로: 출근길 첫 역(자리 남)에서 엔터 한 번
  for (const day of ['20261125', '20261126', '20261201']) {
    const R = generateRide(day, 0)
    let s = toSeat(R)
    const v = view(R, s)
    assert.ok(v.seat && v.doors && !v.mine, '내릴 역이 아닌 정차 역에서 빈자리')
    const tap = enterTap({ sit: false, exit: false }, { seat: v.seat && !s.seated, exit: v.doors && !s.closed })
    s = step(R, s, 50, tap)
    assert.equal(s.seated, true, '앉았다')
    assert.equal(s.done, false, `${day} 엔터로 앉았는데 내리면 안 된다`)
  }
  // 예전 방식(둘 다 누름)은 이 자리에서 바로 '일찍 내림' 이었다 — 고친 까닭을 남겨 둔다
  const R = generateRide('20261125', 0)
  const old = step(R, toSeat(R), 50, { sit: true, exit: true })
  assert.equal(old.outcome, 'early')
})

test('엔터: 화면은 엔진에 둘 다 누르지 않고 enterTap 으로 보이는 단추 하나만 누른다 (첫 노선 안내 중 숨긴 내릴게요도 엔터로 못 누름)', () => {
  assert.ok(!/tapRef\.current = \{ sit: true, exit: true \}/.test(code), '엔터 = 앉기 + 내리기 동시 누름이 남아 있다')
  assert.match(code, /e\.code === 'Enter'[^\n]*tapRef\.current = enterTap\(tapRef\.current, keyRef\.current\)/)
  assert.match(code, /keyRef\.current = \{ seat: phase === 'ride' && v\.seat && !s\.seated, exit: showExit \}/, '엔터가 누를 수 있는 것 = 화면에 보이는 빈자리 · 내릴게요 단추')
})

// 화면 한 장(50ms)과 같게: 들고 있던 누름을 넘기고, 받히지 않았으면 다음 장에도 들고 간다 (Proto.jsx 의 달리기 고리)
function frame(R, s, tap, inp = {}) {
  let t = tap
  if (t.exit && t.ph == null) t = { ...t, ph: s.ph }
  const n = step(R, s, 50, { ...inp, sit: t.sit, exit: t.exit })
  return { s: n, tap: keepTap(t, n) }
}
const NONE = { sit: false, exit: false, ph: null }
// 막차(눈꺼풀이 가장 늦게 뜸): 눈 뜬 채 내릴 역 문이 열릴 때까지 간 뒤, 0.3초 졸고 손을 뗀다
function atDestJustWoke(day) {
  const R = generateRide(day, 2)
  let s = initState()
  for (let t = 0; t < 90000 && !(view(R, s).doors && view(R, s).mine); t += 50) s = step(R, s, 50, {})
  for (let t = 0; t < 300; t += 50) s = step(R, s, 50, { hold: true })
  assert.equal(s.closed, true)
  s = step(R, s, 50, {})   // 손 뗌 — 눈꺼풀이 올라가기 시작
  assert.equal(s.closed, false)
  assert.ok(s.openMs < R.groggy)
  return { R, s }
}

test('눈꺼풀이 덜 떴을 때 누른 내릴게요: 버리지 않고 다 뜨는 순간 내린다 (막차 0.4초) · 다 뜨기 전에는 여전히 못 내린다', () => {
  assert.equal(LEVEL[2].groggy, 400)
  for (const day of ['20261125', '20261126', '20261203', '20261224']) {
    // 예전 방식: 한 장만 넘김 — 손 떼고 0.1초 뒤 한 번 누르면 사라진다
    let { R, s } = atDestJustWoke(day)
    s = step(R, s, 50, {})
    let old = step(R, s, 50, { exit: true })
    for (let t = 0; t < 5000 && !old.done; t += 50) old = step(R, old, 50, {})
    assert.notEqual(old.outcome, 'ok', `${day} 예전엔 누름이 사라져 문이 닫혔다`)
    // 지금: 같은 때 한 번 누르면 눈꺼풀이 다 뜨는 순간 내린다
    ;({ R, s } = atDestJustWoke(day))
    let tap = NONE
    ;({ s, tap } = frame(R, s, tap))
    tap = { ...tap, exit: true }
    let woke = -1
    for (let t = 0; t < 3000 && !s.done; t += 50) {
      const before = s.openMs
      ;({ s, tap } = frame(R, s, tap))
      if (s.done) woke = before
      else assert.ok(tap.exit, '받히기 전까지 들고 간다')
    }
    assert.equal(s.outcome, 'ok', `${day} 제때 내렸다`)
    assert.ok(woke >= R.groggy, `눈꺼풀이 다 뜬 뒤에 내렸다 (${woke}ms)`)
    assert.equal(tap.exit, false, '받힌 누름은 버린다')
  }
})

test('들고 있는 누름은 쓸모없어지면 버린다: 눈을 감음 · 정차가 끝남 · 자리가 없어짐 · 앉음 — 눈 감고 누른 자리는 뜬 뒤에도 안 앉는다', () => {
  const base = { done: false, closed: false, seated: false, seat: 500, ph: 3 }
  assert.deepEqual(keepTap({ sit: true, exit: true, ph: 3 }, base), { sit: true, exit: true, ph: 3 })
  assert.deepEqual(keepTap({ sit: true, exit: true, ph: 3 }, { ...base, closed: true }), { sit: false, exit: false, ph: null }, '눈을 감으면 둘 다 버림')
  assert.equal(keepTap({ exit: true, ph: 3 }, { ...base, ph: 4 }).exit, false, '그 정차가 끝남')
  assert.equal(keepTap({ exit: true, ph: 3 }, { ...base, done: true }).exit, false, '내렸다')
  assert.equal(keepTap({ sit: true }, { ...base, seat: 0 }).sit, false, '자리가 없어짐')
  assert.equal(keepTap({ sit: true }, { ...base, seated: true }).sit, false, '앉았다')
  assert.deepEqual(keepTap(NONE, base), NONE)
  // 엔진으로: 꾹 누른 채(눈 감음) 빈자리를 눌러도 버려지고, 손을 뗀 뒤 저절로 앉지 않는다 — '눈 감고는 못 앉는다' 그대로
  const R = generateRide('20261125', 0)
  let s = initState()
  for (let t = 0; t < 60000 && !(s.seat > 0); t += 50) s = step(R, s, 50, {})
  s = step(R, s, 50, { hold: true })
  assert.ok(s.seat > 0 && s.closed, '빈자리가 났는데 꾹 눌러 눈 감음')
  let tap = { ...NONE, sit: true }
  ;({ s, tap } = frame(R, s, tap, { hold: true }))
  assert.equal(tap.sit, false)
  for (let t = 0; t < 1000; t += 50) ({ s, tap } = frame(R, s, tap))
  assert.equal(s.seated, false)
})

test('화면 달리기 고리: 누름을 한 장에만 넘기지 않고 keepTap 으로 들고 간다', () => {
  assert.ok(!/tapRef\.current = \{ sit: false, exit: false \}\s*\n\s*do \{/.test(code), '예전처럼 장마다 누름을 비우면 안 된다')
  assert.match(code, /st = step\(R, st, d, \{ \.\.\.inp, sit: tap\.sit, exit: tap\.exit \}\)\s*\n\s*tap = keepTap\(tap, st\)/)
  assert.match(code, /tapRef\.current = tap/)
})

test('방송 띠: 역 이름을 그릴 때마다 새 부품으로 만들지 않는다 (초당 60번 지우고 붙이면 흐림 전환 · 읽어 주기가 깨짐)', () => {
  const ann = code.slice(code.indexOf('function Ann('), code.indexOf('function Hud('))
  assert.ok(ann.length > 200)
  assert.ok(!/const [A-Z]\w* = \([^)]*\) =>/.test(ann), '방송 띠 안에서 부품을 만들지 않는다')
  assert.match(ann, /aria-live="polite"/)
  assert.ok((ann.match(/\{nameEl\}/g) || []).length >= 2, '문 열림 · 방송 둘 다 같은 역 이름 조각')
})

test('가로 휴대폰: 노선 표 · 노선 결과 · 하루 결과는 사진(왼쪽) + 단추(오른쪽) 2단 — 끌어 올리지 않아도 단추가 보인다 · 판 중 내릴 역 이름은 가운데', () => {
  const at = src.indexOf('@media (orientation:landscape) and (max-height:520px){')
  assert.ok(at > 0)
  const block = src.slice(at, src.indexOf('\n}\n', at))
  assert.match(block, /\.tr:not\(\.play\) \.tr-main\.center\{[^}]*height:calc\(100dvh - 58px\)[^}]*flex-flow:column wrap/, '화면 높이에 맞춘 2단')
  assert.match(block, /\.tr:not\(\.play\) \.tr-main\.center>:first-child\{flex:0 0 100%;max-height:none/, '사진 · 표 · 결과 카드는 왼쪽 한 단을 다 쓴다')
  assert.match(block, /\.tr:not\(\.play\) \.tr-main\.center>\*\{width:min\(340px,calc\(50% - 8px\)\)\}/)
  assert.match(block, /\.tr\.play>\.tr-dest\{justify-self:center\}/, '왼쪽 단에서 깃발이 화면 끝에 붙지 않게')
  // 세로 화면은 그대로 (2단 규칙은 가로 묶음 안에만)
  const outside = src.slice(0, at) + src.slice(src.indexOf('\n}\n', at))
  assert.ok(!/column wrap/.test(outside))
})

test('아래 꾹 안내 글은 안내 줄 · 빈자리가 떠 있을 때 빠진다 — 한 화면에 할 일 하나 (자리 났다 눌러서 앉기 + 꾹 누르고 있으면 졸기 가 같이 보이던 것)', () => {
  assert.match(code, /\) : f\.dozes < HOLD_CUE\.dozes && !closed && !coachStep && !v\.seat \? \(/)
  // 꾹 안내 손 · 고리도 같은 때 빠진다 (예전부터)
  assert.match(code, /const holdCue = phase === 'ride' && !closed && !holdRef\.current && !v\.seat && !v\.doors && v\.left >= HOLD_CUE\.near && !coachStep/)
})
