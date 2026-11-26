// 「내릴게요」 v3 「꾸벅」 처음 온 사람 UX (2026-11-25 오전) — 몸으로 보여 주는 안내 · 즉각 피드백 · 결과 짚기 한 쌍 · 첫 노선 길이
//   처음 온 사람 흉내(360x780 터치) 점검에서 나온 멈칫 자리를 고정한다: 꾸벅 · 덜컹으로 깬 뒤 누르고 있는데 안 잠(떼었다 다시 눌러야 함)
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { LEVEL, generateRide, initState, nodFrac, rideMs, step } from '../src/games/v2/train/engine.js'
import { HOLD_CUE, LESSONS, TILT_WARN, lineTips } from '../src/games/v2/train/tutorial.js'

const src = readFileSync(new URL('../src/games/v2/train/Proto.jsx', import.meta.url), 'utf8')

test('첫 노선(출근길)은 넷째 역에서 내린다 — 처음 온 사람이 30초 남짓에 첫 노선을 끝낸다', () => {
  assert.deepEqual(LEVEL[0].dest, [4, 4])
  for (let i = 0; i < 30; i++) {
    const R = generateRide(`202612${String(1 + i).padStart(2, '0')}`, 0)
    assert.equal(R.dest, 4)
    assert.ok(rideMs(R) <= 33000, `출근길 ${rideMs(R)}ms`)
  }
})

test('경고 기준: 붉은 테두리 < 손바닥 < 꾸벅(1) · 꾹 안내는 첫 두 번 + 5초 가만', () => {
  assert.ok(TILT_WARN[0] > 0.3 && TILT_WARN[0] < TILT_WARN[1] && TILT_WARN[1] < 1)
  assert.equal(HOLD_CUE.dozes, 2)
  assert.ok(HOLD_CUE.idle >= 3000 && HOLD_CUE.idle <= 8000)
  assert.ok(HOLD_CUE.near >= 2, '내릴 역 가까이에서는 꾹 안내를 안 띄운다(깨어 있는 게 맞을 때)')
})

test('꾸벅 뒤 누르고 있으면 안 잔다(엔진) — 화면은 이때 "손 떼고 다시 꾹" 을 보여 준다', () => {
  const R = { ...generateRide('20261125', 0), nods: [600] }
  let s = initState()
  let woke = false
  for (let t = 0; t < 3000 && !s.done; t += 50) {
    s = step(R, s, 50, { hold: true })
    if (s.ev.includes('bump')) woke = true
  }
  assert.ok(woke, '오래 누르면 꾸벅')
  assert.equal(s.needRelease, true)
  assert.equal(s.closed, false, '계속 누르고 있으면 깨어 있다')
  s = step(R, s, 50, { hold: false })
  assert.equal(s.needRelease, false, '떼면 풀린다')
  assert.match(src, /const relock = phase === 'ride' && holdRef\.current && s\.needRelease && !closed/)
  assert.ok(src.includes('손 떼고 다시 꾹'))
})

test('화면: 꾹 안내 손 · 고리, 기울면 붉은 테두리 · 손바닥, 깊어지면 x2 · x3, 내릴 역 가까우면 깃발이 뛴다', () => {
  for (const cls of ['tr-holdcue', 'tr-danger', 'tr-letgo', 'tr-mult', 'soon', 'tr-tips', 'newbest']) assert.ok(src.includes(cls), cls)
  assert.ok(/sleepSound\(\)/.test(src) && /deepSound\(d\)/.test(src), '졸기 · 깊어짐 소리')
  assert.ok(nodFrac({ closed: true, limit: 1000, seated: true, streak: 800 }) >= TILT_WARN[1])
})

test('공유 문장: 별 합계 · 가장 아슬아슬했던 탈출을 자랑한다 (별 · 문 남은 시간이 없으면 예전 문장 그대로)', async () => {
  const { shareText, CLOSE_CALL } = await import('../src/games/v2/train/engine.js')
  const r = [{ outcome: 'ok', rest: 40, stars: 3, margin: 1500 }, { outcome: 'ok', rest: 30, stars: 2, margin: 400 }, { outcome: 'ok', rest: 20, stars: 2, margin: 650 }]
  assert.equal(shareText(r), '내릴게요 별 7/9 · 꿀잠 90 · 다 제때 내림 · 문 닫히기 0.4초 전 탈출 — 너는?')
  assert.equal(shareText([{ outcome: 'ok', rest: 10, stars: 1, margin: CLOSE_CALL + 1 }, { outcome: 'miss', rest: 5, stars: 0, margin: 0 }]), '내릴게요 별 1/6 · 꿀잠 15 · 내릴 역 지나침 — 너는?', '지나침의 margin 0 은 아슬아슬이 아니다')
  assert.equal(shareText([{ outcome: 'ok', rest: 10 }]), '내릴게요 꿀잠 10 · 다 제때 내림 — 너는?')
})

test('결과 짚기 한 쌍: 잘한 것 하나 · 다음에 할 것 하나 (짧은 글 · 아이콘 이름)', () => {
  const T = (o) => lineTips({ outcome: 'ok', key: 'ok', rest: 20, bumps: 0, sitAt: 1, stars: 2, ...o }, 30)
  assert.deepEqual(T({}).good, { icon: 'Check', text: '꾸벅 없이 제때' })
  assert.deepEqual(T({}).next, { icon: 'Moon', text: '더 길게 꾹' })
  assert.equal(T({ stars: 3 }).next, null, '별 셋이면 다음에 할 것 없음')
  assert.equal(T({ bumps: 2 }).next.icon, 'Hand')
  assert.equal(T({ sitAt: 0 }).next.icon, 'Armchair')
  assert.equal(T({ key: 'close' }).good.icon, 'Zap')
  assert.equal(T({ outcome: 'miss', key: 'miss', stars: 0 }).next.icon, 'DoorOpen')
  assert.equal(T({ outcome: 'early', key: 'early', stars: 0 }).next.icon, 'Flag')
  assert.equal(T({ outcome: 'miss', key: 'miss', stars: 0, rest: 2 }).good, null, '못 내리고 꿀잠도 적으면 잘한 것 없음')
  assert.equal(lineTips(null).good, null)
  const icons = new Set(['Check', 'Zap', 'Moon', 'DoorOpen', 'Flag', 'Hand', 'Armchair'])
  for (const o of [{}, { key: 'close' }, { bumps: 1 }, { sitAt: 0 }, { outcome: 'miss', key: 'miss', stars: 0 }, { outcome: 'early', key: 'early', stars: 0 }]) {
    for (const x of [T(o).good, T(o).next].filter(Boolean)) {
      assert.ok(icons.has(x.icon), x.icon)
      assert.ok(x.text.length <= 10, `${x.text} — 10자 이내`)
    }
  }
  // 짚기 한 줄도 짧게 (기존 규칙 그대로)
  for (const k of Object.keys(LESSONS)) assert.ok(LESSONS[k].line.length <= 15, k)
})

test('문 닫히기 직전(0.7초 안): 내릴게요 단추가 재촉(붉은 막대 · 떨림) · 끝 순간 글은 번개 + 아슬아슬', () => {
  assert.match(src, /tr-btn exit \$\{v\.dwellLeft <= CLOSE_CALL \? 'hurry' : ''\}/)
  assert.match(src, /s\.outcome === 'ok' && s\.margin <= CLOSE_CALL \? <><Zap/)
  assert.ok(/\.tr-dwell i\{display:block;height:100%;background:#1a1305/.test(src), '노란 단추 위 막대는 어둡게(예전엔 노랑 위 노랑이라 안 보였다)')
})
