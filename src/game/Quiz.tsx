import { useEffect, useRef, useState } from 'react'
import { QUIZ_REWARD } from './economy'
import { QUESTIONS, randomQuestion, type Question } from './questions'
import { useVillage } from './store'
import { pushQuizStat } from './cloud'

// 농장 돌보기 전에 뜨는 학습 문제 (n 문제를 모두 맞혀야 통과).
//  · 하나라도 틀리면 그 자리에서 이번 기회가 사라진다 (다른 문제로 다시 풀 수 없다).
//  · 풀다가 닫거나 새로고침해도 같은 문제, 푼 데부터 다시 나온다
//    (문제를 보고 닫아서 새 문제를 뽑는 꼼수를 막는다).

type Progress = { id: string; qs: string[]; idx: number }
const KEY = 'quizProgress'
let memo: Progress | null = null // localStorage 를 못 쓸 때

function loadProgress(id: string): Progress | null {
  try {
    const raw = localStorage.getItem(KEY)
    const p = raw ? (JSON.parse(raw) as Progress) : memo
    return p && p.id === id && Array.isArray(p.qs) ? p : null
  } catch {
    return memo && memo.id === id ? memo : null
  }
}
function saveProgress(p: Progress | null) {
  memo = p
  try {
    if (p) localStorage.setItem(KEY, JSON.stringify(p))
    else localStorage.removeItem(KEY)
  } catch {
    /* 저장 못 해도 메모리에는 남는다 */
  }
}

function pickSet(n: number): Question[] {
  const out: Question[] = []
  for (let t = 0; out.length < n && t < n * 20; t++) {
    const q = randomQuestion()
    if (!out.some((o) => o.q === q.q)) out.push(q)
  }
  while (out.length < n) out.push(randomQuestion())
  return out
}

export function Quiz() {
  const quiz = useVillage((s) => s.quiz)
  const passQuiz = useVillage((s) => s.passQuiz)
  const failQuiz = useVillage((s) => s.failQuiz)
  const cancelQuiz = useVillage((s) => s.cancelQuiz)

  const [qs, setQs] = useState<Question[]>(() => [randomQuestion()])
  const [idx, setIdx] = useState(0)
  const [picked, setPicked] = useState<number | null>(null)
  const [wrong, setWrong] = useState(false)
  const failed = useRef(false) // 이번 요청에서 틀림을 이미 기록했는지

  // quiz 요청이 새로 들어올 때마다: 저장해 둔 문제(푼 데까지)가 있으면 이어서, 없으면 새로 뽑는다
  useEffect(() => {
    if (!quiz) return
    const n = Math.max(1, quiz.n ?? 1)
    let set: Question[] | null = null
    let start = 0
    const saved = quiz.id ? loadProgress(quiz.id) : null
    if (saved && saved.qs.length === n) {
      const found = saved.qs.map((t) => QUESTIONS.find((x) => x.q === t))
      if (found.every(Boolean)) {
        set = found as Question[]
        start = Math.max(0, Math.min(n - 1, saved.idx))
      }
    }
    if (!set) {
      set = pickSet(n)
      if (quiz.id) saveProgress({ id: quiz.id, qs: set.map((x) => x.q), idx: 0 })
    }
    setQs(set)
    setIdx(start)
    setPicked(null)
    setWrong(false)
    failed.current = false
  }, [quiz])

  if (!quiz) return null

  const n = qs.length
  const q = qs[Math.min(idx, n - 1)]
  const last = idx >= n - 1
  const answered = picked !== null
  const correct = answered && picked === q.answer

  const finish = () => {
    saveProgress(null)
    passQuiz()
  }
  // 틀린 뒤에 닫으면 그냥 닫힌다 (틀림은 이미 기록). 마지막 문제를 맞힌 뒤 닫으면 통과.
  const close = () => {
    if (correct && last) finish()
    else cancelQuiz()
  }

  const choose = (i: number) => {
    if (answered) return // 한 번 고르면 끝 — 다시 고를 수 없다
    setPicked(i)
    const ok = i === q.answer
    void pushQuizStat(ok)
    if (!ok) {
      setWrong(true)
      saveProgress(null)
      if (!failed.current) {
        failed.current = true
        failQuiz()
      }
    } else if (!last && quiz.id) {
      // 다음 문제로 넘어가기 전에 닫아도 여기서부터 이어진다
      saveProgress({ id: quiz.id, qs: qs.map((x) => x.q), idx: idx + 1 })
    }
  }

  const next = () => {
    setIdx(idx + 1)
    setPicked(null)
    setWrong(false)
  }

  return (
    <div className="quiz-overlay">
      <div className="quiz-card">
        <div className="quiz-top">
          <span className="quiz-sub">{q.subject}</span>
          {n > 1 && (
            <span className="quiz-steps" aria-label={`${idx + 1}/${n}번 문제`}>
              {qs.map((_, i) => (
                <i key={i} className={i < idx || (i === idx && correct) ? 'ok' : i === idx && wrong ? 'no' : i === idx ? 'now' : ''} />
              ))}
            </span>
          )}
          <button type="button" className="quiz-x" onClick={close} aria-label="닫기">
            ✕
          </button>
        </div>

        {n > 1 && idx === 0 && !answered && <p className="quiz-rule">문제 {n}개를 모두 맞혀야 해요. 천천히 읽고 풀어요!</p>}

        <p className="quiz-q">{q.q}</p>

        <div className="quiz-choices">
          {q.choices.map((c, i) => {
            let cls = 'quiz-choice'
            if (answered && i === q.answer) cls += ' right'
            else if (answered && i === picked && wrong) cls += ' wrong'
            return (
              <button key={i} type="button" className={cls} onClick={() => choose(i)}>
                {c}
              </button>
            )
          })}
        </div>

        {wrong && (
          <div className="quiz-feedback wrong-fb">
            <p>
              <b>틀렸어요 😢 {n > 1 ? '오늘은 농장이 자라지 않아요. 내일 다시 도전해요.' : '이번 기회가 사라졌어요.'}</b>
              <br />
              {q.explain}
            </p>
            <button type="button" onClick={close}>
              확인
            </button>
          </div>
        )}

        {correct && (
          <div className="quiz-feedback right-fb">
            <p>
              {last
                ? n > 1
                  ? `${n}문제 모두 맞혔어요! +${QUIZ_REWARD * n} 엽전`
                  : `정답이에요! +${QUIZ_REWARD} 엽전`
                : `정답이에요! (${idx + 1}/${n})`}
            </p>
            <button type="button" onClick={last ? finish : next}>
              {last ? '계속하기' : '다음 문제 ▶'}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
