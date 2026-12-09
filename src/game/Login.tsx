import { useEffect, useState, type FormEvent } from 'react'
import { InstallGuide } from './InstallGuide'
import { login, resume, teacherLogin, loadPrefill, dropStudentLink, whoami, type LoginResult } from './cloud'
import { peekRejoinFlag } from './classControl'

const studentError = (r: Extract<LoginResult, { ok: false }>): string => {
  switch (r.error) {
    case 'class':
      return '반 코드가 맞지 않아요. 선생님께 받은 코드를 다시 확인해 주세요.'
    case 'pin':
      return r.left && r.left <= 3
        ? `비밀번호가 달라요. ${r.left}번 더 틀리면 5분 동안 잠겨요.`
        : '비밀번호가 달라요.'
    case 'locked':
      return `비밀번호를 여러 번 틀려서 잠겼어요. ${Math.max(1, Math.ceil((r.wait ?? 300) / 60))}분 뒤에 다시 해 보세요.`
    case 'slow':
      return '너무 여러 번 틀렸어요. 10분 뒤에 다시 해 보세요.'
    case 'name':
      return '이름은 1~12글자로 써 주세요.'
    case 'reserved':
      return '그 이름은 쓸 수 없어요.'
    case 'full':
      return '이 반은 학생 수가 꽉 찼어요. 선생님께 말씀드려 주세요.'
    default:
      if (r.code && /429|rate/.test(r.code)) return '지금 한꺼번에 들어오는 친구가 많아요. 1분 뒤에 다시 눌러 주세요.' + ` (${r.code})`
      return '연결이 안 돼요. 잠시 뒤 다시 눌러 주세요.' + (r.code ? ` (오류 ${r.code})` : '')
  }
}

export function Login({
  onStudent,
  onTeacher,
}: {
  onStudent: () => void
  onTeacher: () => void
}) {
  const params = new URLSearchParams(typeof location !== 'undefined' ? location.search : '')
  const saved = loadPrefill()
  const [tab, setTab] = useState<'student' | 'teacher'>(params.has('teacher') ? 'teacher' : 'student')
  const [join, setJoin] = useState(params.get('class') ?? saved?.join ?? '')
  const [name, setName] = useState(saved?.name ?? '')
  const [pin, setPin] = useState('')
  const [tcode, setTcode] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [teacherHere, setTeacherHere] = useState<string | null>(null) // 이 기기가 이미 선생님으로 들어와 있으면 반 이름

  useEffect(() => {
    let dead = false
    if (peekRejoinFlag()) {
      // 선생님이 "전원 다시 접속"을 눌러 새로고침된 경우: 이 기기가 아직 그 학생이면 비밀번호 없이 바로 다시 들어간다
      // (표시는 resume() 이 끝난 뒤 cloud.ts 가 지운다)
      void resume().then((r) => {
        if (!dead && r === 'in') onStudent()
      })
    } else {
      // 로그인 화면이 열렸다 = 새로 들어올 사람. 이 기기에 남아 있던 학생 연결은 끊는다 (공용 기기)
      dropStudentLink()
    }
    void whoami().then((me) => {
      if (!dead && me?.teacher) setTeacherHere(me.teacher.title || '우리 반')
    })
    return () => {
      dead = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const submitStudent = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    if (!/^\d{4}$/.test(pin)) {
      setErr('비밀번호는 숫자 4자리예요.')
      return
    }
    setBusy(true)
    setErr('')
    const r = await login(join, name, pin)
    setBusy(false)
    if (r.ok) onStudent()
    else setErr(studentError(r))
  }

  const submitTeacher = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setErr('')
    const r = await teacherLogin(tcode)
    setBusy(false)
    if (r === 'ok') onTeacher()
    else
      setErr(
        r === 'code'
          ? '선생님 코드가 맞지 않아요.'
          : r === 'slow'
            ? '너무 여러 번 틀렸어요. 10분 뒤에 다시 해 보세요.'
            : '연결이 안 돼요. 다시 시도해 주세요.',
      )
  }

  return (
    <div className="login-screen">
      <div className="login-card">
        <div className="login-logo">🐯</div>
        <h1>신령섬 수호대</h1>

        <div className="login-tabs">
          <button
            type="button"
            className={tab === 'student' ? 'on' : ''}
            onClick={() => {
              setTab('student')
              setErr('')
            }}
          >
            학생
          </button>
          <button
            type="button"
            className={tab === 'teacher' ? 'on' : ''}
            onClick={() => {
              setTab('teacher')
              setErr('')
            }}
          >
            선생님
          </button>
        </div>

        {tab === 'student' ? (
          <form onSubmit={submitStudent}>
            <label>
              반 코드
              <input
                value={join}
                onChange={(e) => setJoin(e.target.value.toUpperCase())}
                placeholder="선생님께 받은 코드 (예: K7Q-M4P)"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                required
              />
            </label>
            <label>
              이름
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="이름"
                autoComplete="off"
                maxLength={12}
                required
              />
            </label>
            <label>
              비밀번호 (숫자 4자리)
              <input
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                inputMode="numeric"
                placeholder="0000"
                required
              />
            </label>
            {err && <p className="login-err">{err}</p>}
            <button type="submit" disabled={busy}>
              {busy ? '들어가는 중…' : '마을로 들어가기'}
            </button>
            <p className="login-hint">
              처음이면 새 마을이 만들어져요. 다음엔 같은 이름·비밀번호로 들어오면 이어서 해요.
            </p>
            <button type="button" className="login-guest" onClick={onStudent}>
              로그인 없이 둘러보기
            </button>
          </form>
        ) : (
          <form onSubmit={submitTeacher}>
            {teacherHere && (
              <button type="button" className="login-guest" onClick={onTeacher}>
                ✅ {teacherHere} 대시보드 열기 (이 기기에 들어와 있어요)
              </button>
            )}
            <label>
              선생님 코드
              <input
                value={tcode}
                onChange={(e) => setTcode(e.target.value.toUpperCase())}
                placeholder="예: 4KD7-QX2M-9TPA"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
              />
            </label>
            {err && <p className="login-err">{err}</p>}
            <button type="submit" disabled={busy}>
              {busy ? '여는 중…' : '대시보드 열기'}
            </button>
            <p className="login-hint">
              선생님 코드는 반을 만들 때 받은 긴 코드예요. 한 번 들어오면 이 기기에서는 30일 동안 다시 묻지 않아요.
            </p>
          </form>
        )}
        <InstallGuide />
      </div>
    </div>
  )
}
