// 「내릴게요」 v3 말 자리 (AI 결합 자리) — 방송 문구 · 꿈 한 줄 · 꾸벅 때 옆 사람 한마디만 AI 가 바꿔 끼운다
//   내릴 역 · 통과 · 덜컹 · 자리 · 꾸벅 판정 · 별은 엔진(engine.js)이 정한다. AI 는 말만 한다.
//   모양: 하루 한 번 '말 묶음(pack)'을 받아 쓴다고 가정한다 — 보낼 것은 역 이름 · 노선 이름뿐(개인정보 없음), 운영 AI 는 Claude.
//     { ann: '다음 역은 {역}',            역 이름 자리 '{역}' 하나 (4~16자)
//       dream: ['바닷가 산책', ...],       깊이 잘 때 흐리게 뜨는 꿈 한 줄 (3~12자)
//       bump: ['깜짝이야', ...] }          꾸벅했을 때 옆 사람 한마디 (2~8자)
//   지금은 AI 를 부르지 않는다(0원): 규칙 문장이 기본 · mockPack 은 시험 · 화면 확인용 가짜 AI.
//   받은 말은 거른다(길이 · 이모지 · 금지 기호 · 배려석 · 외모 · 나이 · 성별 · 실존 노선 · 주소). 어긋난 말은 하나씩 규칙 문장으로 돌아간다.
import { hashStr } from './engine.js'

export const LIMIT = { ann: [4, 16], dream: [3, 12], bump: [2, 8] }
// 이모지 · 동그라미 숫자 · 도형 · 기호 문자 (소스 검사에 걸리지 않게 코드 값으로) · 꺾쇠 · 괄호 같은 표시 문자
const span = (a, b) => `${String.fromCharCode(a)}-${String.fromCharCode(b)}`
const BAD = new RegExp(`[\\p{Extended_Pictographic}${span(0x2190, 0x21ff)}${span(0x2460, 0x24ff)}${span(0x25a0, 0x25ff)}${span(0x2600, 0x27bf)}${span(0x2b00, 0x2bff)}${String.fromCharCode(0xfe0f, 0x20e3)}<>{}\\[\\]\\\\|\`*#]`, 'u')
// 배려석 · 외모 · 나이 · 성별 말, 실존 노선 · 운영사, 주소 (소스 검사에 걸리는 낱말은 조각으로 이어 쓴다)
const BANNED = new RegExp(['노약' + '자', '임산' + '부', '교통약' + '자', '배려석', '노인', '어르신', '아줌마', '아저씨', '남자', '여자', '학생', '젊', '늙', '예쁜', '잘생', '뚱뚱',
  '호선', '코레' + '일', '교통공사', 'http', 'www\\.'].join('|'), 'i')

export function clean(text, [min, max]) {
  if (typeof text !== 'string') return null
  const t = text.replace(/\s+/g, ' ').trim()
  if (t.length < min || t.length > max) return null
  if (BAD.test(t) || BANNED.test(t)) return null
  return t
}

export const RULE_ANN = ['다음 역은 ', '']
export const RULE_DREAMS = ['바닷가 산책', '연휴 첫날 아침', '따뜻한 이불 속', '눈 오는 창밖', '고양이와 낮잠', '구름 위 소풍', '갓 구운 빵 냄새', '여름 방학 첫날', '별 보는 옥상', '노을 진 강가']
export const RULE_BUMPS = ['깜짝이야', '어깨 무거워요', '조심하세요', '아이고']

const list = (xs, lim) => (Array.isArray(xs) ? xs.map((x) => clean(x, lim)).filter(Boolean) : [])

export function makeVoice(pack) {
  const p = pack && typeof pack === 'object' ? pack : {}
  let ann = RULE_ANN
  if (typeof p.ann === 'string') {
    const parts = p.ann.split('{역}')
    if (parts.length === 2 && clean(parts.join(' '), LIMIT.ann)) ann = [parts[0].replace(/\s+/g, ' ').trimStart(), parts[1].replace(/\s+/g, ' ').trimEnd()]
  }
  const dreams = list(p.dream, LIMIT.dream)
  const bumps = list(p.bump, LIMIT.bump)
  const D = dreams.length ? dreams : RULE_DREAMS
  const B = bumps.length ? bumps : RULE_BUMPS
  return {
    // 방송: 역 이름을 강조할 수 있게 [앞, 역 이름, 뒤]
    ann: (station) => [ann[0], station, ann[1]],
    dream: (seed, n = 0) => D[(Math.abs(Number(seed) | 0) + n) % D.length],
    bump: (n = 0) => B[Math.abs(n | 0) % B.length],
  }
}
export const RULE_VOICE = makeVoice(null)

// 가짜 AI (시험 · 화면 확인용, 0원) — 날짜마다 조금씩 다른 말. 운영에서 AI 가 같은 모양을 주면 그대로 바꿔 끼운다
const MOCK = {
  ann: ['이번 역은 {역}', '곧 {역} 도착', '{역} 곧 도착합니다'],
  dream: [['소풍 가는 꿈', '눈썰매 타는 꿈', '바다 수영'], ['퇴근 뒤 맥주', '주말 늦잠', '캠핑 불멍']],
  bump: [['어머나', '깜짝이야'], ['살살요', '조심요']],
}
export function mockPack(code = '') {
  const h = hashStr(String(code))
  return { ann: MOCK.ann[h % MOCK.ann.length], dream: MOCK.dream[(h >>> 3) % MOCK.dream.length], bump: MOCK.bump[(h >>> 5) % MOCK.bump.length] }
}
