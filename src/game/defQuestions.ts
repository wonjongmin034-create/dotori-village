import { WORDS } from './englishWords'
import { HISTORY } from './historyBank'
import { HISTORY2 } from './historyBank2'
import { SPELLING } from './spellingBank'
import { englishQ, shuffle, type BossQ } from './bossQuestions'
import { HARD_QUIZ_LONG_MS, HARD_QUIZ_MS, QUIZ_LONG_MS, QUIZ_MS } from './defData'

// 수비대 문제 — 초등 5학년 수준의 맞춤법 · 영어 단어 · 한국사 (모든 단계 같은 과목).
//  7초 안에 풀 수 있는 짧은 보기 고르기만 낸다 (글이 긴 문제는 9초). 소리로 듣는 문제는 없다.

export type DefQ = BossQ

function build(correct: string, wrongs: string[], t: string, sub: string, cat: string): DefQ {
  const uniq = [...new Set(wrongs.filter((w) => w && w !== correct))].slice(0, 3)
  const o = shuffle([correct, ...uniq])
  return { k: 'mc', t, o, a: o.indexOf(correct), sub, cat }
}

const short = (s: string, n: number) => s.length <= n

// 섞어서 한 장씩 (한 판 안에서 같은 문제가 덜 겹치게)
class Pile<T> {
  private items: T[]
  private order: T[] = []
  constructor(items: T[]) {
    this.items = items
  }
  next(): T {
    if (!this.order.length) this.order = shuffle(this.items)
    return this.order.pop()!
  }
}

const hist = new Pile([
  ...HISTORY.filter((h) => short(h.q, 46)).map((h) => ({ q: h.q, a: h.a, w: h.w })),
  ...HISTORY2.filter((h) => h.e <= 3 && short(h.q, 46)).map((h) => ({ q: h.q, a: h.a, w: h.w })),
])
const spell = new Pile(SPELLING)
const words = new Pile(WORDS.map((_, i) => i))
// 어려운 단계(8단계~): 개항 이후 한국사 · 긴 영어 단어
const histHard = new Pile(HISTORY2.filter((h) => h.e >= 2 && h.e <= 3 && short(h.q, 46)).map((h) => ({ q: h.q, a: h.a, w: h.w })))
const wordsHard = new Pile(WORDS.map((w, i) => [w, i] as const).filter(([w]) => /^[a-z]+$/i.test(w.en) && w.en.length >= 6).map(([, i]) => i))

function historyQ(hard = false): DefQ {
  const h = (hard ? histHard : hist).next()
  return build(h.a, h.w, h.q, '한국사', '한국사')
}
function spellingQ(): DefQ {
  const s = spell.next()
  return build(s.a, [...s.w], s.q, '맞춤법', '맞춤법')
}
function englishWordQ(hard = false): DefQ {
  const q = englishQ((hard ? wordsHard : words).next()) as DefQ
  return { ...q, cat: '영어' }
}

const MIX: [number, (hard: boolean) => DefQ][] = [
  [0.34, spellingQ],
  [0.33, englishWordQ],
  [0.33, historyQ],
]

// hard: 어려운 단계(8단계~) — 더 어려운 문제 · 짧은 제한 시간
export function defQuestion(hard = false): DefQ {
  let r = Math.random()
  let q: DefQ | null = null
  for (const [w, fn] of MIX) {
    if (r < w) {
      q = fn(hard)
      break
    }
    r -= w
  }
  q ??= englishWordQ(hard)
  const long = q.t.length > 26 || q.o.some((x) => x.length > 12)
  return { ...q, ms: hard ? (long ? HARD_QUIZ_LONG_MS : HARD_QUIZ_MS) : long ? QUIZ_LONG_MS : QUIZ_MS }
}

export const publicDefQ = (q: DefQ): Omit<DefQ, 'a'> => {
  const { a, ...rest } = q
  void a
  return rest
}
