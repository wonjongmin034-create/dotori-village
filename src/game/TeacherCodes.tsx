import { useEffect, useState } from 'react'
import { teacherInfo, teacherNewJoinCode, type TeacherInfo } from './cloud'

// 선생님 화면 맨 위: 우리 반 이름 · 학생용 반 코드 (학생들은 이 코드 + 이름 + 비밀번호로 들어온다)
export function TeacherCodes({ flash }: { flash: (t: string) => void }) {
  const [info, setInfo] = useState<TeacherInfo | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    void teacherInfo().then(setInfo)
  }, [])

  const reissue = async () => {
    if (
      !window.confirm(
        '학생용 반 코드를 새로 만들까요?\n\n· 지금 들어와 있는 학생은 그대로 놀 수 있어요.\n· 다음에 로그인할 때부터는 새 코드를 넣어야 해요.\n· 코드가 다른 반이나 바깥에 퍼졌을 때 쓰세요.',
      )
    )
      return
    setBusy(true)
    const j = await teacherNewJoinCode()
    setBusy(false)
    if (!j) return flash('새 코드를 만들지 못했어요. 인터넷을 확인해 주세요')
    setInfo((i) => (i ? { ...i, join: j } : i))
    flash(`새 반 코드: ${j} — 학생들에게 알려 주세요`)
  }

  return (
    <section className="dash-card">
      <h3>🏫 {info?.title || '우리 반'}</h3>
      <p className="dash-note">학생은 첫 화면에서 아래 <b>반 코드</b>와 자기 이름, 숫자 4자리 비밀번호를 넣고 들어와요.</p>
      <div className="join-code-row">
        <span className="join-code">{info ? info.join : '…'}</span>
        <button type="button" disabled={busy || !info} onClick={() => void reissue()}>
          {busy ? '만드는 중…' : '새 반 코드 만들기'}
        </button>
      </div>
      <p className="dash-note">
        선생님 코드는 이 기기에 30일 동안 기억돼요. 선생님 코드를 잃어버렸거나 새어 나갔으면 관리자에게 새 코드를 받으세요.
      </p>
    </section>
  )
}
