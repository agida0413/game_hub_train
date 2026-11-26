// 내릴게요 안내 대본 v3 「꾸벅」 — react 없음 (node --test 로 시험). 형식은 설계서 2-3 단계 정의 형식 그대로.
//   첫 노선(출근길)에서만: 자리 났다(손가락 · 시간 멈춤) · 꾹 누르면 존다(손가락) · 내릴 역이다(문이 기다림).
//   짚을 자리 이름(at)은 Proto.jsx 의 coach.at 과 같다. 문장은 15자 이내 · 기호 없음.
//   state 이름: seat(서 있는데 자리가 남) · ride(달리는 중) · mystop(내릴 역 문 열림) · off(그 밖)
export const TUTORIAL = {
  game: 'train',
  version: 3,
  steps: [
    { id: 'seat', at: 'seat', line: '자리 났다 눌러서 앉기', icon: 'Pointer', until: 'sit', when: 'seat', pause: true },
    { id: 'doze', at: 'doze', line: '꾹 누르고 있으면 존다', icon: 'EyeOff', until: ['doze', 'mystop'], when: 'ride' },
    { id: 'exit', at: 'exit', line: '내릴 역이다 내릴게요', icon: 'DoorOpen', until: 'exit', when: 'mystop', pause: true },
  ],
}

// 처음 그 일이 생길 때 한 번만 보이는 한 줄 — 내릴게요 자체 방식(본 것은 기기 저장 seen 에 남아 다시 안 뜸). 아이콘은 이름으로 Proto.jsx 가 고른다
export const LESSONS = {
  tilt: { line: '기울면 손을 떼요', icon: 'Eye' },
  bump: { line: '오래 졸면 꾸벅', icon: 'Frown' },
  jolt: { line: '덜컹하면 깬다', icon: 'Zap' },
  pass: { line: '서지 않고 지나는 역', icon: 'FastForward' },
  door: { line: '문이 열리면 빛이 든다', icon: 'DoorOpen' },
  decoy: { line: '첫 글자가 같은 역', icon: 'Megaphone' },
  stand: { line: '서서 졸면 얕게 잔다', icon: 'PersonStanding' },
  seatlost: { line: '자리는 금방 찬다', icon: 'Armchair' },
}

// 몸으로 보여 주는 안내 (11/25 UX): 고개가 이만큼 기울면 붉은 테두리 · 그다음 '손 떼기' 손바닥 (잘하는 사람 봇이 떼는 0.85 바로 앞. 0.55 에서 시작하면 깊은 잠(3배)이 막 시작될 때부터 붉어 일찍 떼게 됨 — 캡처 보고 0.65 로)
export const TILT_WARN = [0.65, 0.8]
// 꾹 안내(누르는 손 · 차오르는 고리): 첫 두 번 졸 때까지, 그 뒤에는 이만큼 눈 뜨고 가만있으면 다시 (내릴 역 두 역 안에서는 안 띄운다 — 깨어 있는 게 맞을 때)
export const HOLD_CUE = { dozes: 2, idle: 5000, near: 2 }

// 노선 결과 한 쌍: 잘한 것 하나 · 다음에 할 것 하나 (아이콘 이름 + 10자 안팎). 다음에 할 것은 가장 큰 손실부터
//   res = { outcome, key, rest, bumps, sitAt, stars } · par = 별 기준 꿀잠
export function lineTips(res, par = 1) {
  if (!res) return { good: null, next: null }
  const ok = res.outcome === 'ok'
  const good = !ok ? (res.rest >= Math.max(1, par) * 0.5 ? { icon: 'Moon', text: '꿀잠 좋았다' } : null)
    : res.key === 'close' ? { icon: 'Zap', text: '아슬아슬 성공' }
      : res.bumps === 0 && res.rest > 0 ? { icon: 'Check', text: '꾸벅 없이 제때' } : { icon: 'Check', text: '제때 내림' }
  const next = res.outcome === 'miss' ? { icon: 'DoorOpen', text: '문 빛 보이면 떼기' }
    : res.outcome === 'early' ? { icon: 'Flag', text: '깃발 역에서 내리기' }
      : res.bumps > 0 ? { icon: 'Hand', text: '기울면 손 떼기' }
        : !res.sitAt ? { icon: 'Armchair', text: '빈자리부터 앉기' }
          : res.stars < 3 ? { icon: 'Moon', text: '더 길게 꾹' } : null
  return { good, next }
}
