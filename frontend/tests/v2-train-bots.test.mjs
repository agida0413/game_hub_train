// 「내릴게요」 v3 「꾸벅」 난이도 띠 — 봇으로 노선별 제때 내림 · 별 · 꿀잠(기준 대비) · 꾸벅을 잰다
//   잘하는 사람(별 기준) · 사람 흉내 · 처음 온 사람(안내 따라 하기) · 늘 깨어 있음 · 계속 누름 · 무작위
//   고정하는 것: 판단이 결과를 가른다(사람 흉내 >> 무작위) · 졸아야 별이 많다(사람 흉내 > 늘 깨어 있음) · 노선마다 어려워진다(출근길 > 퇴근길 > 막차)
//   손잡이: engine.js LEVEL · STAR_AT · bots.js HUMAN. 숫자가 띠를 벗어나면 LEVEL 을 고친다 (쉬우면 어렵게, 어려우면 쉽게)
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { LINES, generateRide, hashStr, playRide, rng } from '../src/games/v2/train/engine.js'
import { BOTS, HUMAN, humanPolicy, measure, measureNewbie, summarize } from '../src/games/v2/train/bots.js'
import { starsFor } from '../src/games/v2/train/engine.js'

const N = 120
const codes = Array.from({ length: N }, (_, i) => { const d = new Date(2026, 0, 1 + i * 2); return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}` })
const days = codes.map((c) => Array.from({ length: LINES }, (_, l) => generateRide(c, l)))
const table = {}
for (const b of Object.keys(BOTS)) table[b] = measure(days, b, (n) => rng(hashStr(`${b}:${codes[n]}`)))
const nb = measureNewbie(days, (n) => rng(hashStr(`nb:${codes[n]}`)))
const pct = (x) => Math.round(x * 100)
const line = (m) => m.map((x, l) => `노선${l + 1} 제때 ${pct(x.ok)}% 별 ${x.stars.toFixed(2)} 별셋 ${pct(x.star3)}% 꿀잠 ${pct(x.restRatio)}% 꾸벅 ${x.bumps.toFixed(1)}`).join(' · ')

test('측정 표 (노선별 제때 내림 · 평균 별 · 별 셋 · 꿀잠/기준 · 꾸벅)', () => {
  for (const b of Object.keys(table)) console.log(`# ${b.padEnd(6)} ${line(table[b])}`)
  console.log(`# newbie ${line(nb)}`)
  assert.equal(Object.keys(table).length, 5)
})

test('기준: 잘하는 사람은 늘 제때 · 별 셋 · 앉는다', () => {
  for (const m of table.expert) { assert.equal(m.ok, 1); assert.equal(m.star3, 1); assert.equal(m.seated, 1) }
})

test('판단이 결과를 가른다: 무작위 · 계속 누름은 거의 못 내리고, 늘 깨어 있으면 늘 별 하나', () => {
  for (let l = 0; l < LINES; l++) {
    assert.ok(table.random[l].ok <= 0.2, `무작위 제때 ${pct(table.random[l].ok)}%`)
    assert.equal(table.hold[l].ok, 0, '계속 누르기만 하면 지나친다')
    assert.equal(table.awake[l].ok, 1)
    assert.equal(table.awake[l].stars, 1)
    assert.ok(table.human[l].stars - table.awake[l].stars >= 0.6, `졸아야 별이 는다 노선${l + 1} 사람 ${table.human[l].stars.toFixed(2)}`)
    assert.ok(table.human[l].stars - table.random[l].stars >= 1.5)
  }
})

test('난이도 곡선: 사람 흉내가 노선마다 덜 제때 내리고 별이 준다 (출근길 > 퇴근길 > 막차)', () => {
  const h = table.human
  assert.ok(h[0].ok >= 0.94, `출근길 제때 ${pct(h[0].ok)}%`)
  assert.ok(h[1].ok >= 0.85 && h[1].ok <= 0.97, `퇴근길 제때 ${pct(h[1].ok)}%`)
  assert.ok(h[2].ok >= 0.75 && h[2].ok <= 0.93, `막차 제때 ${pct(h[2].ok)}%`)
  assert.ok(h[0].ok >= h[1].ok && h[1].ok >= h[2].ok, `제때 계단 ${h.map((x) => pct(x.ok)).join(' > ')}`)
  assert.ok(h[0].stars - h[2].stars >= 0.12, `별 계단 ${h.map((x) => x.stars.toFixed(2)).join(' > ')}`)
  for (const x of h) assert.ok(x.star3 >= 0.1 && x.star3 <= 0.5, `별 셋 ${pct(x.star3)}% — 잘해야 받는다`)
  for (const x of h) assert.ok(x.restRatio >= 0.55 && x.restRatio <= 0.85, `꿀잠 ${pct(x.restRatio)}%`)
})

test('처음 온 사람: 첫 노선은 안내를 따라 늘 제때 · 그다음 노선도 대부분 제때 (설명 문단 없이)', () => {
  assert.equal(nb[0].ok, 1, '첫 노선은 자리 · 내릴 역에서 안내가 기다린다')
  assert.equal(nb[0].seated, 1)
  assert.ok(nb[1].ok >= 0.85 && nb[2].ok >= 0.75, `제때 ${nb.map((x) => pct(x.ok)).join(' · ')}`)
  assert.ok(nb[2].stars > table.random[2].stars + 1.2)
})

test('기술마다 결과에 기여한다: 기울기를 안 보면 꾸벅이 늘고, 빛을 못 세면 지나침이 는다', () => {
  const run = (h, know) => summarize(days.flatMap((rides, n) => {
    const r = rng(hashStr(`abl:${codes[n]}`))
    const R = rides[2]
    const res = playRide(R, humanPolicy(r, h, know ? { ...know } : undefined))
    return [{ res, par: R.par, stars: starsFor(res, R.par) }]
  }))
  const base = run(HUMAN)
  const greedy = run({ ...HUMAN, greedy: 0.6 })
  const blind = run({ ...HUMAN, seeStop: 0.6, seePass: 0.4, check: 0.5, caution: 0.2 })
  console.log(`# 막차 사람 흉내 제때 ${pct(base.ok)}% 꾸벅 ${base.bumps.toFixed(1)} · 욕심(기울어도 버팀) 꾸벅 ${greedy.bumps.toFixed(1)} 꿀잠 ${pct(greedy.restRatio)}% · 빛 못 셈 제때 ${pct(blind.ok)}%`)
  assert.ok(greedy.bumps - base.bumps >= 0.8, '기울기를 무시하면 꾸벅이 는다')
  assert.ok(base.restRatio - greedy.restRatio >= 0.05, '꾸벅은 꿀잠을 깎는다')
  assert.ok(base.ok - blind.ok >= 0.1, '역을 못 세면 지나친다')
})

test('봇 놀이는 같은 씨앗이면 같은 결과 (측정 재현)', () => {
  const a = playRide(days[0][2], BOTS.human(rng(7)))
  const b = playRide(days[0][2], BOTS.human(rng(7)))
  assert.deepEqual(a, b)
})
