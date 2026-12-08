import { useCallback, useEffect, useState, type FormEvent } from 'react'
import {
  whoami,
  adminLogin,
  adminLogout,
  adminList,
  adminCreate,
  adminReissue,
  adminSetActive,
  adminSetTitle,
  type AdminClass,
} from './cloud'

// 관리자 화면 (주소 끝에 ?admin): 새 반 만들기 · 코드 다시 발급 · 반 멈추기.
// 관리자도 학생 이름·마을은 볼 수 없다 (반 이름 · 학생 수 · 마지막 접속만).

type Shown = { title: string; join?: string; teacher?: string; note: string }

const when = (iso: string | null) => {
  if (!iso) return '-'
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '-' : `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

// 선생님께 보낼 안내 글
const guideText = (s: Shown) =>
  [
    `[신령섬 수호대] ${s.title}`,
    s.join ? `학생용 반 코드: ${s.join}` : '',
    s.teacher ? `선생님 코드: ${s.teacher} (선생님만 아는 코드 — 학생에게 알려 주지 마세요)` : '',
    `주소: ${location.origin}${location.pathname}`,
  ]
    .filter(Boolean)
    .join('\n')

export function AdminPanel({ onExit }: { onExit: () => void }) {
  const [state, setState] = useState<'checking' | 'login' | 'in'>('checking')
  const [code, setCode] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [list, setList] = useState<AdminClass[] | null>(null)
  const [title, setTitle] = useState('')
  const [shown, setShown] = useState<Shown | null>(null)
  const [msg, setMsg] = useState('')

  const flash = (t: string) => {
    setMsg(t)
    setTimeout(() => setMsg(''), 3500)
  }

  const load = useCallback(async () => {
    const l = await adminList()
    if (l) setList(l)
    else flash('목록을 불러오지 못했어요')
  }, [])

  useEffect(() => {
    void whoami().then((me) => {
      if (me?.admin) {
        setState('in')
        void load()
      } else setState('login')
    })
  }, [load])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setErr('')
    const r = await adminLogin(code)
    setBusy(false)
    setCode('')
    if (r === 'ok') {
      setState('in')
      void load()
    } else
      setErr(r === 'code' ? '관리자 코드가 맞지 않아요.' : r === 'slow' ? '너무 여러 번 틀렸어요. 10분 뒤에 다시 해 보세요.' : '연결이 안 돼요.')
  }

  const create = async () => {
    const t = title.trim()
    if (!t) return flash('반 이름을 적어 주세요 (예: OO초 5학년 3반)')
    setBusy(true)
    const r = await adminCreate(t)
    setBusy(false)
    if (!r) return flash('반을 만들지 못했어요')
    setTitle('')
    setShown({ title: r.title, join: r.join, teacher: r.teacher, note: '새 반을 만들었어요.' })
    void load()
  }

  const reissue = async (c: AdminClass, what: 'join' | 'teacher') => {
    const ok = window.confirm(
      what === 'join'
        ? `'${c.title}'의 학생용 반 코드를 새로 만들까요?\n이미 들어와 있는 학생은 그대로이고, 다음 로그인부터 새 코드를 써야 해요.`
        : `'${c.title}'의 선생님 코드를 새로 만들까요?\n이전 선생님 코드로 들어와 있던 기기는 모두 나가지고, 새 코드로 다시 들어와야 해요.`,
    )
    if (!ok) return
    const v = await adminReissue(c.code, what)
    if (!v) return flash('새 코드를 만들지 못했어요')
    setShown(
      what === 'join'
        ? { title: c.title, join: v, note: '학생용 반 코드를 새로 만들었어요.' }
        : { title: c.title, teacher: v, note: '선생님 코드를 새로 만들었어요.' },
    )
    void load()
  }

  const toggle = async (c: AdminClass) => {
    const ok = window.confirm(
      c.active
        ? `'${c.title}'을(를) 멈출까요?\n학생·선생님 모두 들어올 수 없게 돼요. 데이터는 그대로 남고, 다시 열 수 있어요.`
        : `'${c.title}'을(를) 다시 열까요?`,
    )
    if (!ok) return
    if (await adminSetActive(c.code, !c.active)) void load()
    else flash('바꾸지 못했어요')
  }

  const rename = async (c: AdminClass) => {
    const t = window.prompt('반 이름', c.title)
    if (t == null || !t.trim() || t.trim() === c.title) return
    if (await adminSetTitle(c.code, t.trim())) void load()
    else flash('바꾸지 못했어요')
  }

  const copy = async (s: Shown) => {
    try {
      await navigator.clipboard.writeText(guideText(s))
      flash('복사했어요. 선생님께 보내 주세요')
    } catch {
      flash('복사하지 못했어요. 직접 적어 주세요')
    }
  }

  if (state === 'checking') {
    return (
      <div className="login-screen">
        <div className="login-card">
          <p className="login-sub">확인하는 중…</p>
        </div>
      </div>
    )
  }

  if (state === 'login') {
    return (
      <div className="login-screen">
        <div className="login-card">
          <div className="login-logo">🔐</div>
          <h1>관리자</h1>
          <form onSubmit={submit}>
            <label>
              관리자 코드
              <input type="password" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" />
            </label>
            {err && <p className="login-err">{err}</p>}
            <button type="submit" disabled={busy}>
              {busy ? '확인하는 중…' : '들어가기'}
            </button>
            <button type="button" className="login-guest" onClick={onExit}>
              ← 첫 화면으로
            </button>
          </form>
        </div>
      </div>
    )
  }

  return (
    <div className="dash">
      <header className="dash-head">
        <div>
          <b>관리자 — 반 관리</b>
          <span>반 {list?.length ?? 0}개</span>
        </div>
        <div className="dash-head-btns">
          <button type="button" onClick={() => void load()}>
            새로고침
          </button>
          <button
            type="button"
            onClick={() => {
              adminLogout()
              onExit()
            }}
          >
            나가기
          </button>
        </div>
      </header>

      {msg && <div className="dash-toast">{msg}</div>}

      {shown && (
        <section className="dash-card admin-shown">
          <h3>📮 {shown.title}</h3>
          <p className="dash-note">{shown.note} 이 화면을 닫으면 선생님 코드는 다시 볼 수 없어요. 지금 선생님께 보내 주세요.</p>
          {shown.join && (
            <p className="admin-code">
              학생용 반 코드 <b>{shown.join}</b>
            </p>
          )}
          {shown.teacher && (
            <p className="admin-code">
              선생님 코드 <b>{shown.teacher}</b>
            </p>
          )}
          <div className="admin-btns">
            <button type="button" className="primary" onClick={() => void copy(shown)}>
              안내 글 복사
            </button>
            <button type="button" onClick={() => setShown(null)}>
              닫기
            </button>
          </div>
        </section>
      )}

      <section className="dash-card">
        <h3>➕ 새 반 만들기</h3>
        <div className="admin-new">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="반 이름 (예: OO초 5학년 3반)" maxLength={40} />
          <button type="button" className="primary" disabled={busy} onClick={() => void create()}>
            만들기
          </button>
        </div>
      </section>

      <section className="dash-card">
        <h3>🏫 반 목록</h3>
        {!list ? (
          <p className="dash-note">불러오는 중…</p>
        ) : list.length === 0 ? (
          <p className="dash-note">아직 반이 없어요.</p>
        ) : (
          <div className="admin-list">
            {list.map((c) => (
              <div key={c.code} className={`admin-row${c.active ? '' : ' off'}`}>
                <div className="admin-main">
                  <b>{c.title || '(이름 없음)'}</b>
                  <small>
                    반 코드 {c.join_code} · 학생 {c.students}명 · 마지막 접속 {when(c.last_seen)}
                    {c.active ? '' : ' · ⛔ 멈춤'}
                  </small>
                </div>
                <div className="admin-btns">
                  <button type="button" onClick={() => void rename(c)}>
                    이름
                  </button>
                  <button type="button" onClick={() => void reissue(c, 'join')}>
                    반 코드 새로
                  </button>
                  <button type="button" onClick={() => void reissue(c, 'teacher')}>
                    선생님 코드 새로
                  </button>
                  <button type="button" className={c.active ? 'danger' : ''} onClick={() => void toggle(c)}>
                    {c.active ? '멈추기' : '다시 열기'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
