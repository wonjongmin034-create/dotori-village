import { shuffle, type BossQ } from './bossQuestions'
import type { Question } from './questions'

// 선생님이 보스전 · 수호전의 '몇 단계'에 내 둔 문제 (반 설정에서 받아 store 가 넣어 준다).
// 보스전·수호전은 방장 기기가 문제를 만들어 보내므로, 방장 반의 문제가 나온다.
let pool: Question[] = []
export function setClassPool(qs: Question[]) {
  pool = qs
}

export type BattleMode = 'boss' | 'def'
export const stageKey = (mode: BattleMode, stage: number) => `${mode}:${stage}`
export const stageQuestions = (mode: BattleMode, stage: number) => pool.filter((q) => q.at === stageKey(mode, stage))

// 몇 문제나 우리 반 문제로 낼까: 10문제 이상이면 우리 반 문제만, 그보다 적으면 절반쯤 (같은 문제만 되풀이되지 않게)
export const TEACHER_ONLY_FROM = 10
export const teacherShare = (n: number) => (n <= 0 ? 0 : n >= TEACHER_ONLY_FROM ? 1 : 0.5)

// 선생님 문제 → 싸움용 보기 고르기 문제 (보기는 4개까지: 정답 + 오답 3개, 순서 섞기)
export function toBattleQ(q: Question): BossQ {
  const ans = q.choices[q.answer]
  const wrong = shuffle(q.choices.filter((_, i) => i !== q.answer)).slice(0, 3)
  const o = shuffle([ans, ...wrong])
  return { k: 'mc', t: q.q, o, a: o.indexOf(ans), sub: '🏫 우리 반 문제', cat: q.subject }
}

// 한 판 동안 선생님 문제를 섞어서 한 장씩 (다 쓰면 다시 섞는다)
export class TeacherPile {
  private items: Question[]
  private order: Question[] = []
  readonly share: number
  constructor(mode: BattleMode, stage: number) {
    this.items = stageQuestions(mode, stage)
    this.share = teacherShare(this.items.length)
  }
  // 이번 문제를 우리 반 문제로 낼 차례면 한 장, 아니면 null (기본 문제를 낸다)
  maybe(): BossQ | null {
    if (!this.items.length || Math.random() >= this.share) return null
    if (!this.order.length) this.order = shuffle(this.items)
    return toBattleQ(this.order.pop()!)
  }
}
