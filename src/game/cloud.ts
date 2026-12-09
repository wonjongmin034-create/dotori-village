import { supabase, ensureAuth, authErr, resetAuth } from './supabase'
import { TOWER_TESTERS } from './towerData'
import {
  useVillage,
  registerCloudHook,
  type PlacedItem,
  type Session,
  type Mission,
  type DailyResult,
} from './store'
import { DAILY_PER_SUBJECT } from './economy'
import { dailySet, sanitizeQuestions, type Question } from './questions'
import { refreshSheets, resetSheets } from './sheets'
import { sanitizeLunch, type ClassLunch } from './lunch'
import { pollControl, resetControl, clearRejoinFlag } from './classControl'
import { syncServerClock } from './serverClock'

// 로그인 칸 미리 채우기용 (반 코드 · 이름). 비밀번호는 저장하지 않는다.
const PREFILL_KEY = 'dotori.login.v2'

/* ---------- 로그인 칸 미리 채우기 ---------- */

export type Prefill = { join: string; name: string }

export function loadPrefill(): Prefill | null {
  try {
    const raw = localStorage.getItem(PREFILL_KEY)
    if (!raw) return null
    const p = JSON.parse(raw) as Partial<Prefill>
    if (p && typeof p.join === 'string' && typeof p.name === 'string') return { join: p.join, name: p.name }
  } catch {
    /* noop */
  }
  return null
}

function savePrefill(p: Prefill) {
  try {
    localStorage.setItem(PREFILL_KEY, JSON.stringify(p))
  } catch {
    /* noop */
  }
}

/* ---------- 이 기기는 누구인가 (서버가 기억한다) ---------- */

export type WhoAmI = {
  student: { class: string; name: string; title: string } | null
  teacher: { class: string; title: string } | null
  admin: boolean
}

// null = 서버에 물어보지 못함 (인터넷 문제)
export async function whoami(): Promise<WhoAmI | null> {
  try {
    if (!(await ensureAuth())) return null
    const { data, error } = await supabase.rpc('whoami')
    if (error || !data) return null
    const d = data as Partial<WhoAmI>
    return { student: d.student ?? null, teacher: d.teacher ?? null, admin: !!d.admin }
  } catch {
    return null
  }
}

/* ---------- 로그인 / 불러오기 ---------- */

export type LoginError = 'pin' | 'class' | 'locked' | 'slow' | 'name' | 'full' | 'reserved' | 'network'
export type LoginResult = { ok: true } | { ok: false; error: LoginError; wait?: number; left?: number; code?: string }

// 로그인용 서버 함수 부르기. 이 기기의 익명 로그인이 낡았거나 사라졌으면(서버가 'auth' 라고 하거나 401)
// 새로 받아서 한 번 더 해 본다. err 는 화면에 보여 줄 짧은 오류 코드 (원인 찾기용)
async function callLogin(fn: string, args: Record<string, unknown>): Promise<{ data: unknown; err: string }> {
  for (let i = 0; i < 2; i++) {
    if (!(await ensureAuth())) return { data: null, err: authErr || 'A' }
    const { data, error, status } = await supabase.rpc(fn, args)
    const why = !error && data && typeof data === 'object' ? (data as { why?: string }).why : undefined
    const stale = error ? status === 401 || status === 403 || /jwt|token/i.test(error.message) : why === 'auth' || why === 'retry'
    if (!stale || i === 1) {
      if (error) return { data: null, err: 'R' + (status || 0) + (error.code ? '-' + error.code : /fetch/i.test(error.message) ? '-net' : '') }
      return { data, err: why === 'auth' ? 'S-auth' : why === 'retry' ? 'S-retry' : '' }
    }
    if (why !== 'retry' && !(await resetAuth())) return { data: null, err: authErr || 'A' }
  }
  return { data: null, err: 'X' }
}

let last = { coins: -1, items: null as PlacedItem[] | null, homework: ' ' }
function snapshotNow() {
  const s = useVillage.getState()
  last = { coins: s.coins, items: s.items, homework: s.homework }
}

let quizCorrect = 0
let quizWrong = 0

// 학생 로그인: 반 코드 · 이름 · 비밀번호는 서버가 확인한다 (처음 보는 이름이면 서버가 새 마을을 만든다)
export async function login(join: string, name: string, pin: string): Promise<LoginResult> {
  const who = name.trim()
  if (!join.trim() || !who) return { ok: false, error: 'network' }
  try {
    await dropping // 로그인 화면을 열 때 보낸 '연결 끊기'가 새 로그인보다 늦게 도착하지 않게
    const { data, err } = await callLogin('student_login', { p_join: join, p_name: who, p_pin: pin })
    if (!data) return { ok: false, error: 'network', code: err || 'R-empty' }
    const r = data as { ok: boolean; why?: string; class?: string; name?: string; wait?: number; left?: number }
    if (!r.ok || !r.class || !r.name) {
      const why = r.why
      const known: LoginError[] = ['pin', 'class', 'locked', 'slow', 'name', 'full', 'reserved']
      const e: LoginError = why === 'pinformat' ? 'pin' : known.includes(why as LoginError) ? (why as LoginError) : 'network'
      return { ok: false, error: e, wait: r.wait, left: r.left, code: e === 'network' ? err || 'S-' + why : undefined }
    }
    savePrefill({ join: join.trim(), name: r.name })
    return (await enter({ classCode: r.class, name: r.name })) ? { ok: true } : { ok: false, error: 'network', code: 'E' }
  } catch (e) {
    return { ok: false, error: 'network', code: 'T-' + String((e as Error)?.name ?? e).slice(0, 20) }
  }
}

// 서버가 확인해 준 학생으로 마을을 불러와 들어간다
async function enter(session: Session): Promise<boolean> {
  void syncServerClock()
  const { data, error } = await selectMine(session.classCode, session.name, 'coins, items, quiz_correct, quiz_wrong')
  if (error || !data) return false
  quizCorrect = Number(data.quiz_correct) || 0
  quizWrong = Number(data.quiz_wrong) || 0
  useVillage.getState().hydrateFromCloud(
    typeof data.coins === 'number' ? data.coins : 30,
    Array.isArray(data.items) ? (data.items as PlacedItem[]) : [],
  )
  rememberRev(data)
  await refreshClass(session.classCode)
  snapshotNow()
  void markSeen()
  useVillage.setState({ session, cloud: 'synced' })
  startPolling()
  void pollGrants()
  void refreshSheets()
  void pollControl()
  return true
}

// 선생님이 "전원 다시 접속"을 눌러 새로고침된 경우: 이 기기가 아직 그 학생으로 이어져 있으면 비밀번호 없이 다시 들어간다
export async function resume(): Promise<'in' | 'login'> {
  const me = await whoami()
  if (!me?.student) return 'login'
  try {
    return (await enter({ classCode: me.student.class, name: me.student.name })) ? 'in' : 'login'
  } catch {
    return 'login'
  }
}

// 로그인 화면을 열 때: 이 기기에 남아 있던 학생 연결을 끊는다 (공용 기기에서 앞 사람 계정으로 들어가지 않게)
let dropping: Promise<unknown> = Promise.resolve()
export function dropStudentLink() {
  dropping = ensureAuth()
    .then(async (ok) => {
      if (ok) await supabase.rpc('logout_role', { p_kind: 'student' })
    })
    .catch(() => undefined)
}

export function logout() {
  rev = null
  stopPolling()
  resetControl()
  clearRejoinFlag()
  resetSheets()
  dropStudentLink()
  useVillage.getState().setVisiting(null)
  useVillage.setState({ session: null, cloud: 'local', plaza: null, bossRoom: null, raidRoom: false })
}

// 서버가 이 기기를 더는 그 학생으로 보지 않으면 (선생님이 비밀번호를 초기화했거나, 반이 멈췄거나, 12시간이 지남) 로그아웃
async function checkStillMe() {
  const s = useVillage.getState().session
  if (!s) return
  const me = await whoami()
  if (!me) return // 인터넷 문제는 그냥 넘어간다
  if (me.student?.class === s.classCode && me.student.name === s.name) return
  logout()
  useVillage.getState().setNotice('다시 로그인해 주세요.\n(선생님이 비밀번호를 바꿨거나, 오래 접속해 있었어요)')
}

/* ---------- 마을 상태 밀어올리기 ---------- */

// 같은 학생이 여러 기기(학교 크롬북·집 태블릿)나 여러 창에서 들어와도 서로 덮어쓰지 않게 "판 번호(rev)"를 쓴다.
//  · 서버의 rev 는 엽전이나 마을이 바뀔 때마다 서버가 1씩 올린다 (supabase/schema-13 의 트리거 — 선생님의 복원도 포함).
//  · 내가 마지막으로 맞춘 rev 와 서버 rev 가 같을 때만 저장한다. 다르면 다른 곳에서 먼저 바뀐 것 → 덮어쓰지 않고 서버 값을 다시 받는다.
//  · 저장은 한 번에 하나씩만 보낸다 (내 저장끼리 부딪히지 않게).
//  · schema-13 을 실행하기 전(rev 칸이 없음)에는 예전처럼 그냥 저장한다.
let pushTimer: ReturnType<typeof setTimeout> | null = null
let rev: number | null = null // 마지막으로 서버와 맞춘 판 번호 (null = 모름)
let revOn = true // 서버에 rev 칸이 있는지
let pushing: Promise<boolean> | null = null
let pushAgain = false

type Row = Record<string, unknown>
type Err = { code?: string; message?: string } | null
// rev 칸이 아직 없을 때 서버가 돌려주는 오류 (schema-13 실행 전)
const missingRev = (e: Err) => !!e && (e.code === '42703' || (/column/i.test(e.message ?? '') && /\brev\b/.test(e.message ?? '')))

function rememberRev(row: Row | null | undefined) {
  if (row && typeof row.rev === 'number') rev = row.rev
}

// 내 마을 한 줄을 읽는다 (rev 칸이 있으면 함께)
async function selectMine(classCode: string, name: string, cols: string): Promise<{ data: Row | null; error: Err }> {
  if (revOn) {
    const r = await supabase.from('villages').select(`${cols}, rev`).eq('class_code', classCode).eq('name', name).maybeSingle()
    if (!r.error || !missingRev(r.error)) return { data: (r.data as Row | null) ?? null, error: r.error }
    revOn = false
    rev = null
  }
  const r = await supabase.from('villages').select(cols).eq('class_code', classCode).eq('name', name).maybeSingle()
  return { data: (r.data as Row | null) ?? null, error: r.error }
}

async function pushVillage(): Promise<boolean> {
  if (pushing) {
    pushAgain = true
    return pushing
  }
  pushing = pushOnce()
  try {
    return await pushing
  } finally {
    pushing = null
    if (pushAgain) {
      pushAgain = false
      void pushVillage()
    }
  }
}

async function pushOnce(): Promise<boolean> {
  const { session, coins, items } = useVillage.getState()
  if (!session) return false
  try {
    const q = supabase
      .from('villages')
      .update({ coins, items, updated_at: new Date().toISOString() })
      .eq('class_code', session.classCode)
      .eq('name', session.name)
    if (revOn && rev !== null) {
      const { data, error } = await q.eq('rev', rev).select('rev')
      if (error) {
        if (missingRev(error)) {
          revOn = false
          rev = null
          return pushOnce()
        }
        useVillage.setState({ cloud: 'offline' })
        return false
      }
      if (!data || data.length === 0) {
        // 다른 기기·창에서 먼저 바뀌었다 → 덮어쓰지 않는다
        await reloadFromCloud('conflict')
        return false
      }
      rememberRev(data[0] as Row)
      useVillage.setState({ cloud: 'synced' })
      return true
    }
    const { error } = await q
    useVillage.setState({ cloud: error ? 'offline' : 'synced' })
    return !error
  } catch {
    useVillage.setState({ cloud: 'offline' })
    return false
  }
}

// 서버에 저장된 내 마을로 화면을 맞춘다
async function reloadFromCloud(why: 'conflict' | 'remote'): Promise<boolean> {
  const s = useVillage.getState()
  if (!s.session) return false
  const { data, error } = await selectMine(s.session.classCode, s.session.name, 'coins, items')
  if (error || !data) {
    useVillage.setState({ cloud: 'offline' })
    return false
  }
  if (pushTimer) {
    clearTimeout(pushTimer)
    pushTimer = null
  }
  applyMine(data)
  rememberRev(data)
  snapshotNow()
  useVillage.setState({ cloud: 'synced' })
  useVillage
    .getState()
    .flash(
      why === 'conflict'
        ? '다른 기기(또는 다른 창)에서 바뀐 내용이 있어서 새로 불러왔어요. 방금 한 일이 안 보이면 한 번 더 해 주세요'
        : '다른 기기에서 바뀐 내용을 불러왔어요',
    )
  return true
}

// 다른 기기에서 바뀌었는지 가볍게 확인한다 (판 번호만 읽는다). 내가 보낼 게 남아 있으면 건너뛴다 — 저장할 때 알아서 확인된다.
async function checkRemote() {
  const s = useVillage.getState()
  if (!s.session || !revOn || rev === null || pushTimer || pushing) return
  try {
    const { data, error } = await supabase.from('villages').select('rev').eq('class_code', s.session.classCode).eq('name', s.session.name).maybeSingle()
    if (error || !data || typeof data.rev !== 'number' || data.rev === rev) return
    if (pushTimer || pushing) return
    await reloadFromCloud('remote')
  } catch {
    /* noop */
  }
}
function queueVillagePush() {
  if (pushTimer) clearTimeout(pushTimer)
  pushTimer = setTimeout(() => {
    pushTimer = null
    void pushVillage()
  }, 1500)
}

// 학생이 "새로 불러오기"를 눌렀을 때: 아직 못 보낸 내 변경이 있으면 먼저 보내고, 서버에 저장된 엽전·기록을 다시 받아 화면을 맞춘다.
// 보내기에 실패하면(인터넷 문제) 서버의 옛 값으로 덮어쓰지 않도록 불러오지 않는다.
export type RefreshResult = 'ok' | 'offline' | 'nosession'
export async function refreshMine(): Promise<RefreshResult> {
  const s = useVillage.getState()
  if (!s.session) return 'nosession'
  try {
    if (pushTimer) {
      clearTimeout(pushTimer)
      pushTimer = null
      if (!(await pushVillage())) return 'offline'
    }
    if (pushing) await pushing
    const { data, error } = await selectMine(s.session.classCode, s.session.name, 'coins, items')
    if (error || !data) return 'offline'
    applyMine(data)
    rememberRev(data)
    snapshotNow()
    useVillage.setState({ cloud: 'synced' })
    void pollGrants()
    void pollControl()
    return 'ok'
  } catch {
    useVillage.setState({ cloud: 'offline' })
    return 'offline'
  } finally {
    void refreshClass(s.session.classCode)
  }
}
function applyMine(data: { coins?: unknown; items?: unknown }) {
  useVillage.getState().hydrateFromCloud(typeof data.coins === 'number' ? data.coins : 30, Array.isArray(data.items) ? (data.items as PlacedItem[]) : [])
}

async function markSeen() {
  const { session } = useVillage.getState()
  if (!session) return
  try {
    await supabase
      .from('villages')
      .update({ last_seen: new Date().toISOString() })
      .eq('class_code', session.classCode)
      .eq('name', session.name)
  } catch {
    /* noop */
  }
}

/* ---------- 반 설정 (숙제 · 강화 잠금 · 미션) ---------- */

// questions 컬럼은 schema-3 실행 전에는 없을 수 있다 → 따로 조회하고 실패해도 무시.
export async function fetchClassQuestions(classCode: string): Promise<Question[]> {
  try {
    const { data, error } = await supabase
      .from('classes')
      .select('questions')
      .eq('code', classCode)
      .maybeSingle()
    if (error || !data) return []
    return sanitizeQuestions(data.questions)
  } catch {
    return []
  }
}

// lunch 컬럼도 schema-5 실행 전에는 없을 수 있어 따로 조회하고 실패하면 빈 값.
export async function fetchClassLunch(classCode: string): Promise<ClassLunch> {
  try {
    const { data, error } = await supabase
      .from('classes')
      .select('lunch')
      .eq('code', classCode)
      .maybeSingle()
    if (error || !data) return {}
    return sanitizeLunch(data.lunch)
  } catch {
    return {}
  }
}

export async function refreshClass(classCode: string) {
  try {
    const { data, error } = await supabase
      .from('classes')
      .select('homework, arcade_enabled, mission')
      .eq('code', classCode)
      .maybeSingle()
    if (error || !data) return
    if (typeof data.homework === 'string') {
      useVillage.getState().hydrateHomework(data.homework)
      last.homework = data.homework
    }
    const m = data.mission && typeof data.mission === 'object' ? (data.mission as Partial<Mission>) : null
    useVillage.getState().setClassConfig({
      arcadeEnabled: data.arcade_enabled !== false,
      mission:
        m && typeof m.text === 'string' && m.text
          ? { text: m.text, reward: typeof m.reward === 'number' ? m.reward : 0, done: Array.isArray(m.done) ? m.done : [] }
          : null,
      questions: await fetchClassQuestions(classCode),
      lunch: await fetchClassLunch(classCode),
    })
  } catch {
    /* noop */
  }
}

async function pushHomework() {
  const { session, homework } = useVillage.getState()
  if (!session) return
  try {
    await supabase
      .from('classes')
      .update({ homework, updated_at: new Date().toISOString() })
      .eq('code', session.classCode)
  } catch {
    /* noop */
  }
}

/* ---------- 선생님이 준 엽전 받기 ---------- */

async function pollGrants() {
  const { session } = useVillage.getState()
  if (!session) return
  try {
    // 나에게 온 지급을 서버가 '받음'으로 표시하면서 돌려준다 (한 번만 받는다)
    const { data, error } = await supabase.rpc('claim_grants')
    if (error || !Array.isArray(data)) return
    for (const g of data as { amount: number; reason: string }[]) useVillage.getState().grantCoins(g.amount, g.reason || '')
  } catch {
    /* noop */
  }
}

/* ---------- 학습 기록 ---------- */

export async function pushQuizStat(correct: boolean) {
  const { session } = useVillage.getState()
  if (!session) return
  if (correct) quizCorrect++
  else quizWrong++
  try {
    await supabase
      .from('villages')
      .update({ quiz_correct: quizCorrect, quiz_wrong: quizWrong })
      .eq('class_code', session.classCode)
      .eq('name', session.name)
  } catch {
    /* noop */
  }
}

/* ---------- 폴링 ---------- */

let poll: ReturnType<typeof setInterval> | null = null
let ctlPoll: ReturnType<typeof setInterval> | null = null
function startPolling() {
  stopPolling()
  clearRejoinFlag() // 들어왔으니 "다시 접속" 표시는 끝
  // 선생님의 "광장 닫기 / 전원 다시 접속" 신호는 빨리 받아야 해서 따로 10초마다 (가벼운 요청 1개)
  ctlPoll = setInterval(() => void pollControl(), 10_000)
  poll = setInterval(() => {
    const s = useVillage.getState()
    if (!s.session) return
    void refreshClass(s.session.classCode)
    void pollGrants()
    void refreshSheets()
    void markSeen()
    void checkRemote()
    void syncServerClock()
    void checkStillMe()
  }, 45_000)
}
function stopPolling() {
  if (poll) clearInterval(poll)
  poll = null
  if (ctlPoll) clearInterval(ctlPoll)
  ctlPoll = null
}

/* ---------- 저장 훅 ---------- */

registerCloudHook((coins, items, homework) => {
  if (!useVillage.getState().session) return
  if (coins !== last.coins || items !== last.items) queueVillagePush()
  if (homework !== last.homework) pushHomework()
  last = { coins, items, homework }
})

if (typeof document !== 'undefined') {
  // 다른 창·앱을 보다가 돌아오면 다른 기기에서 바뀐 게 있는지 바로 확인한다
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      void checkRemote()
      void syncServerClock()
    }
  })
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', () => {
    if (pushTimer) {
      clearTimeout(pushTimer)
      void pushVillage()
    }
  })
}

/* ================= 선생님 대시보드 ================= */

export type TeacherLogin = 'ok' | 'code' | 'slow' | 'network'

// 선생님 코드는 서버가 확인한다. 맞으면 이 기기가 그 반 선생님이 된다 (30일 동안 유지)
export async function teacherLogin(code: string): Promise<TeacherLogin> {
  if (!code.trim()) return 'code'
  try {
    const { data } = await callLogin('teacher_login', { p_code: code })
    if (!data) return 'network'
    const r = data as { ok: boolean; why?: string }
    if (r.ok) return 'ok'
    return r.why === 'slow' ? 'slow' : r.why === 'code' ? 'code' : 'network'
  } catch {
    return 'network'
  }
}

export function teacherLogout() {
  void supabase.rpc('logout_role', { p_kind: 'teacher' })
}

// 선생님 화면 위쪽: 반 이름 · 학생용 반 코드 · 학생 수
export type TeacherInfo = { class: string; title: string; join: string; students: number }
export async function teacherInfo(): Promise<TeacherInfo | null> {
  try {
    const { data, error } = await supabase.rpc('teacher_info')
    if (error || !data) return null
    return data as TeacherInfo
  } catch {
    return null
  }
}

// 학생용 반 코드를 새로 만든다 (새어 나갔을 때). 이미 들어와 있는 학생은 그대로.
export async function teacherNewJoinCode(): Promise<string | null> {
  try {
    const { data, error } = await supabase.rpc('teacher_new_join_code')
    return error || typeof data !== 'string' ? null : data
  } catch {
    return null
  }
}

// 전자칠판 게시판에서 숙제를 고칠 때: 이 기기가 지금 이 반의 선생님으로 들어와 있나
export async function isTeacherHere(classCode: string): Promise<boolean> {
  const me = await whoami()
  return me?.teacher?.class === classCode
}

export type DailyStatus = {
  day: string
  idx: number
  total: number
  score: number
  claimed: boolean
}
export type StudentRow = {
  name: string
  coins: number
  houseLevel: number
  quizCorrect: number
  quizWrong: number
  lastSeen: string | null
  daily: DailyStatus | null
  dailyPicks: Record<string, number> // 오늘 문제 id → 고른 보기
  learnLog: DailyResult[] // 지난 날 학습 결과
}
export type ClassData = {
  homework: string
  arcadeEnabled: boolean
  mission: Mission | null
  customQuestions: Question[]
  students: StudentRow[]
}

export async function teacherFetch(classCode: string): Promise<ClassData | null> {
  try {
    const [{ data: cls }, { data: vs }] = await Promise.all([
      supabase
        .from('classes')
        .select('homework, arcade_enabled, mission')
        .eq('code', classCode)
        .maybeSingle(),
      supabase
        .from('villages')
        .select('name, coins, items, quiz_correct, quiz_wrong, last_seen')
        .eq('class_code', classCode)
        .order('name', { ascending: true }),
    ])
    if (!cls) return null
    const m = cls.mission && typeof cls.mission === 'object' ? (cls.mission as Partial<Mission>) : null
    const customQuestions = await fetchClassQuestions(classCode)
    const students: StudentRow[] = (vs ?? []).map((v) => {
      const items = Array.isArray(v.items) ? (v.items as PlacedItem[]) : []
      const house = items.find((i) => i.type === 'house')
      const d = house?.daily
      const log = house?.learnLog
      const picks =
        d && d.picks && typeof d.picks === 'object' ? (d.picks as Record<string, number>) : {}
      const daily: DailyStatus | null =
        d && typeof d.day === 'string'
          ? {
              day: d.day,
              idx: d.idx ?? 0,
              total: dailySet(d.day, DAILY_PER_SUBJECT, customQuestions).length,
              score: d.score ?? 0,
              claimed: !!d.claimed,
            }
          : null
      return {
        name: v.name,
        coins: v.coins ?? 0,
        houseLevel: house?.level ?? 1,
        quizCorrect: v.quiz_correct ?? 0,
        quizWrong: v.quiz_wrong ?? 0,
        lastSeen: v.last_seen ?? null,
        daily,
        dailyPicks: picks,
        learnLog: Array.isArray(log) ? (log as DailyResult[]) : [],
      }
    })
    return {
      homework: cls.homework ?? '',
      arcadeEnabled: cls.arcade_enabled !== false,
      mission:
        m && typeof m.text === 'string' && m.text
          ? { text: m.text, reward: typeof m.reward === 'number' ? m.reward : 0, done: Array.isArray(m.done) ? m.done : [] }
          : null,
      customQuestions,
      students,
    }
  } catch {
    return null
  }
}

export async function teacherGrant(
  classCode: string,
  students: string[], // 빈 배열 = 반 전체
  amount: number,
  reason: string,
) {
  const rows =
    students.length === 0
      ? [{ class_code: classCode, student: '*', amount, reason }]
      : students.map((s) => ({ class_code: classCode, student: s, amount, reason }))
  await supabase.from('grants').insert(rows)
}

export async function teacherSetHomework(classCode: string, text: string) {
  await supabase
    .from('classes')
    .update({ homework: text, updated_at: new Date().toISOString() })
    .eq('code', classCode)
}

// 선생님 화면용: 컬럼이 없으면 'missing' (schema-5 실행 안내를 띄우기 위해)
export async function teacherFetchLunch(classCode: string): Promise<ClassLunch | 'missing'> {
  try {
    const { data, error } = await supabase
      .from('classes')
      .select('lunch')
      .eq('code', classCode)
      .maybeSingle()
    if (error || !data) return 'missing'
    return sanitizeLunch(data.lunch)
  } catch {
    return 'missing'
  }
}

export async function teacherSetLunch(classCode: string, lunch: ClassLunch): Promise<boolean> {
  try {
    const { error } = await supabase
      .from('classes')
      .update({ lunch, updated_at: new Date().toISOString() })
      .eq('code', classCode)
    return !error
  } catch {
    return false
  }
}

export async function teacherSetQuestions(
  classCode: string,
  questions: Question[],
): Promise<boolean> {
  try {
    const { error } = await supabase
      .from('classes')
      .update({ questions, updated_at: new Date().toISOString() })
      .eq('code', classCode)
    return !error
  } catch {
    return false
  }
}

export async function teacherSetMission(classCode: string, mission: Mission | null) {
  await supabase
    .from('classes')
    .update({ mission: mission ?? {}, updated_at: new Date().toISOString() })
    .eq('code', classCode)
}

export async function teacherToggleArcade(classCode: string, enabled: boolean) {
  await supabase.from('classes').update({ arcade_enabled: enabled }).eq('code', classCode)
}

/* ---------- 학생 계정 관리 (서버 함수 — 그 반 선생님만) ---------- */

export type RenameResult = 'ok' | 'invalid' | 'exists' | 'missing' | 'network'
const RENAME_OK: string[] = ['ok', 'invalid', 'exists', 'missing']

// 학생 닉네임 바꾸기: 마을·오목 기록·탑 순위·학습지 제출·엽전 지급·미션 기록의 이름을 서버가 한 번에 바꾼다
export async function teacherRenameStudent(_classCode: string, oldName: string, newName: string): Promise<RenameResult> {
  const to = newName.trim()
  if (!to || to.length > 12 || to === '*' || to === oldName || /[\r\n]/.test(to)) return 'invalid'
  try {
    const { data, error } = await supabase.rpc('teacher_rename_student', { p_old: oldName, p_new: to })
    if (error) return 'network'
    return RENAME_OK.includes(String(data)) ? (data as RenameResult) : 'network'
  } catch {
    return 'network'
  }
}

/* ---------- 학생이 스스로 닉네임 바꾸기 ---------- */
export const RESERVED_NAMES = ['선생님', '관리자', ...TOWER_TESTERS]
export type SelfRenameResult = RenameResult | 'cooldown' | 'reserved'

// 닉네임은 한 달(달력 기준)에 한 번만 바꿀 수 있다. 이번 달에 이미 바꿨으면 다음 달 1일 0시를 돌려주고, 바꿀 수 있으면 0.
export function nextNameChangeAt(now = new Date()): number {
  const at = useVillage.getState().items.find((i) => i.type === 'house')?.nameAt ?? 0
  if (!at) return 0
  const d = new Date(at)
  const sameMonth = d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth()
  return sameMonth ? new Date(now.getFullYear(), now.getMonth() + 1, 1).getTime() : 0
}

export async function renameSelf(newName: string): Promise<SelfRenameResult> {
  const v = useVillage.getState()
  const s = v.session
  if (!s) return 'missing'
  const to = newName.trim()
  if (RESERVED_NAMES.includes(to)) return 'reserved'
  if (nextNameChangeAt()) return 'cooldown'
  if (!to || to.length > 12 || to === '*' || to === s.name || /[\r\n]/.test(to)) return 'invalid'
  let r: SelfRenameResult
  try {
    const { data, error } = await supabase.rpc('rename_self', { p_new: to })
    if (error) return 'network'
    r = ([...RENAME_OK, 'cooldown', 'reserved'].includes(String(data)) ? data : 'network') as SelfRenameResult
  } catch {
    return 'network'
  }
  if (r !== 'ok') return r
  // 서버의 이름이 바뀌었으니 이 기기의 로그인 정보도 새 이름으로 (실시간 방에는 새 이름으로 다시 들어간다)
  const prev = loadPrefill()
  if (prev) savePrefill({ join: prev.join, name: to })
  useVillage.getState().setSession({ classCode: s.classCode, name: to })
  useVillage.getState().markNameChanged()
  return 'ok'
}

// 학생 계정 삭제: 마을과 그 학생의 오목 기록·학습지 제출·개인 지급 기록까지 모두 지운다 (되돌릴 수 없음)
export async function teacherDeleteStudent(_classCode: string, name: string): Promise<boolean> {
  try {
    const { data, error } = await supabase.rpc('teacher_delete_student', { p_name: name })
    return !error && data === true
  } catch {
    return false
  }
}

// 학생 비밀번호를 비운다 → 그 학생이 다음에 로그인할 때 입력한 번호가 새 비밀번호가 된다 (들어와 있던 기기는 나가진다)
export async function teacherResetPin(_classCode: string, student: string): Promise<boolean> {
  try {
    const { data, error } = await supabase.rpc('teacher_reset_pin', { p_name: student })
    return !error && data === true
  } catch {
    return false
  }
}

/* ================= 관리자 (반 만들기 · 코드 발급) ================= */

export type AdminClass = {
  code: string
  title: string
  join_code: string
  active: boolean
  students: number
  last_seen: string | null
  created_at: string
}
export type NewClass = { class: string; title: string; join: string; teacher: string }

export async function adminLogin(code: string): Promise<'ok' | 'code' | 'slow' | 'network'> {
  if (!code.trim()) return 'code'
  try {
    if (!(await ensureAuth())) return 'network'
    const { data, error } = await supabase.rpc('admin_login', { p_code: code })
    if (error || !data) return 'network'
    const r = data as { ok: boolean; why?: string }
    return r.ok ? 'ok' : r.why === 'slow' ? 'slow' : r.why === 'code' ? 'code' : 'network'
  } catch {
    return 'network'
  }
}

export function adminLogout() {
  void supabase.rpc('logout_role', { p_kind: 'admin' })
}

export async function adminList(): Promise<AdminClass[] | null> {
  try {
    const { data, error } = await supabase.rpc('admin_list_classes')
    return error || !Array.isArray(data) ? null : (data as AdminClass[])
  } catch {
    return null
  }
}

export async function adminCreate(title: string): Promise<NewClass | null> {
  try {
    const { data, error } = await supabase.rpc('admin_create_class', { p_title: title })
    return error || !data ? null : (data as NewClass)
  } catch {
    return null
  }
}

export async function adminReissue(classCode: string, what: 'join' | 'teacher'): Promise<string | null> {
  try {
    const { data, error } = await supabase.rpc('admin_reissue', { p_class: classCode, p_what: what })
    return error || typeof data !== 'string' ? null : data
  } catch {
    return null
  }
}

export async function adminSetActive(classCode: string, active: boolean): Promise<boolean> {
  try {
    const { data, error } = await supabase.rpc('admin_set_active', { p_class: classCode, p_active: active })
    return !error && data === true
  } catch {
    return false
  }
}

export async function adminSetTitle(classCode: string, title: string): Promise<boolean> {
  try {
    const { data, error } = await supabase.rpc('admin_set_title', { p_class: classCode, p_title: title })
    return !error && data === true
  } catch {
    return false
  }
}
