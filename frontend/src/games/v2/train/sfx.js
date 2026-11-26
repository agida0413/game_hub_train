// 열차 효과음 — WebAudio 로 합성 (소리 파일 없음). 달리는 덜컹임 · 방송 차임 · 문 열림 · 통과 바람 · 꾸벅
let ctx = null
function ac() {
  try {
    if (!ctx) {
      const C = window.AudioContext || window.webkitAudioContext
      if (!C) return null
      ctx = new C()
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {})
    return ctx
  } catch { return null }
}

// 덜컹 소리 바탕 (한 번 만들어 다시 쓴다 — 역마다 12만 번 돌던 계산을 없애 저사양 폰에서 출발 순간이 끊기지 않게)
const bufs = new Map()
function noise(c, sec) {
  const key = `${c.sampleRate}:${sec}`
  if (bufs.has(key)) return bufs.get(key)
  const n = Math.floor(c.sampleRate * sec)
  const buf = c.createBuffer(1, n, c.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < n; i++) {
    const beat = Math.sin((i / c.sampleRate) * Math.PI * 2 * 5) > 0.6 ? 1 : 0.35   // 덜컹 덜컹
    d[i] = (Math.random() * 2 - 1) * beat
  }
  bufs.set(key, buf)
  return buf
}

export function rideSound(sec = 2) {
  const c = ac()
  if (!c) return
  try {
    const t = c.currentTime
    const out = c.createGain()
    out.gain.setValueAtTime(0.0001, t)
    out.gain.exponentialRampToValueAtTime(0.18, t + 0.3)
    out.gain.exponentialRampToValueAtTime(0.0001, t + sec)
    out.connect(c.destination)
    const s = c.createBufferSource()
    s.buffer = noise(c, sec)
    const f = c.createBiquadFilter()
    f.type = 'lowpass'
    f.frequency.value = 420
    s.connect(f)
    f.connect(out)
    s.start(t)
  } catch { /* 소리 없음 */ }
}

// 안내 방송 앞 차임 (세 음, 부드럽게) — '다음 역은 (역 이름)' 와 함께
export function chimeSound() {
  const c = ac()
  if (!c) return
  try {
    const t = c.currentTime
    const out = c.createGain()
    out.gain.setValueAtTime(0.0001, t)
    out.gain.exponentialRampToValueAtTime(0.12, t + 0.03)
    out.gain.exponentialRampToValueAtTime(0.0001, t + 1.1)
    out.connect(c.destination)
    ;[784, 659, 523].forEach((f, i) => {
      const o = c.createOscillator()
      o.type = 'triangle'
      o.frequency.value = f
      o.connect(out)
      o.start(t + i * 0.18)
      o.stop(t + i * 0.18 + 0.45)
    })
  } catch { /* 소리 없음 */ }
}

export function dingSound(good = true) {
  const c = ac()
  if (!c) return
  try {
    const t = c.currentTime
    const out = c.createGain()
    out.gain.setValueAtTime(0.0001, t)
    out.gain.exponentialRampToValueAtTime(0.22, t + 0.02)
    out.gain.exponentialRampToValueAtTime(0.0001, t + 0.7)
    out.connect(c.destination)
    const fs = good ? [660, 880] : [330, 247]
    fs.forEach((f, i) => {
      const o = c.createOscillator()
      o.type = 'sine'
      o.frequency.value = f
      o.connect(out)
      o.start(t + i * 0.14)
      o.stop(t + i * 0.14 + 0.5)
    })
  } catch { /* 소리 없음 */ }
}

// 문 열림 (부드러운 두 음 + 바람) — 눈 감고 있어도 귀로 알 수 있게
export function doorSound() {
  const c = ac()
  if (!c) return
  try {
    const t = c.currentTime
    const out = c.createGain()
    out.gain.setValueAtTime(0.0001, t)
    out.gain.exponentialRampToValueAtTime(0.1, t + 0.02)
    out.gain.exponentialRampToValueAtTime(0.0001, t + 0.9)
    out.connect(c.destination)
    ;[587, 740].forEach((f, i) => {
      const o = c.createOscillator()
      o.type = 'sine'
      o.frequency.value = f
      o.connect(out)
      o.start(t + i * 0.22)
      o.stop(t + i * 0.22 + 0.5)
    })
  } catch { /* 소리 없음 */ }
}

// 통과하는 역 — 휙 스치는 바람 소리
export function whooshSound() {
  const c = ac()
  if (!c) return
  try {
    const t = c.currentTime
    const out = c.createGain()
    out.gain.setValueAtTime(0.0001, t)
    out.gain.exponentialRampToValueAtTime(0.16, t + 0.25)
    out.gain.exponentialRampToValueAtTime(0.0001, t + 0.8)
    out.connect(c.destination)
    const s = c.createBufferSource()
    s.buffer = noise(c, 0.8)
    const f = c.createBiquadFilter()
    f.type = 'bandpass'
    f.frequency.setValueAtTime(400, t)
    f.frequency.exponentialRampToValueAtTime(2400, t + 0.4)
    f.frequency.exponentialRampToValueAtTime(500, t + 0.8)
    s.connect(f)
    f.connect(out)
    s.start(t)
  } catch { /* 소리 없음 */ }
}

// 꾸벅 · 덜컹 — 낮고 짧은 쿵
export function bumpSound(hard = true) {
  const c = ac()
  if (!c) return
  try {
    const t = c.currentTime
    const out = c.createGain()
    out.gain.setValueAtTime(0.0001, t)
    out.gain.exponentialRampToValueAtTime(hard ? 0.35 : 0.18, t + 0.01)
    out.gain.exponentialRampToValueAtTime(0.0001, t + 0.35)
    out.connect(c.destination)
    const o = c.createOscillator()
    o.type = 'sine'
    o.frequency.setValueAtTime(hard ? 140 : 220, t)
    o.frequency.exponentialRampToValueAtTime(55, t + 0.3)
    o.connect(out)
    o.start(t)
    o.stop(t + 0.36)
  } catch { /* 소리 없음 */ }
}

// 눈 감김 — 낮고 부드럽게 가라앉는 소리 (꾹 = 졸기를 귀로도 바로 알게)
export function sleepSound() {
  const c = ac()
  if (!c) return
  try {
    const t = c.currentTime
    const out = c.createGain()
    out.gain.setValueAtTime(0.0001, t)
    out.gain.exponentialRampToValueAtTime(0.07, t + 0.05)
    out.gain.exponentialRampToValueAtTime(0.0001, t + 0.45)
    out.connect(c.destination)
    const o = c.createOscillator()
    o.type = 'sine'
    o.frequency.setValueAtTime(330, t)
    o.frequency.exponentialRampToValueAtTime(165, t + 0.4)
    o.connect(out)
    o.start(t)
    o.stop(t + 0.46)
  } catch { /* 소리 없음 */ }
}

// 잠이 깊어짐(2 · 3배) — 맑은 방울 하나, 깊을수록 높게
export function deepSound(depth = 2) {
  const c = ac()
  if (!c) return
  try {
    const t = c.currentTime
    const out = c.createGain()
    out.gain.setValueAtTime(0.0001, t)
    out.gain.exponentialRampToValueAtTime(0.06, t + 0.02)
    out.gain.exponentialRampToValueAtTime(0.0001, t + 0.6)
    out.connect(c.destination)
    const o = c.createOscillator()
    o.type = 'triangle'
    o.frequency.setValueAtTime(depth >= 3 ? 1175 : 880, t)
    o.connect(out)
    o.start(t)
    o.stop(t + 0.62)
  } catch { /* 소리 없음 */ }
}
