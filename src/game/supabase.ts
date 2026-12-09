import { createClient } from '@supabase/supabase-js'

// 신령섬 수호대 클라우드 저장 (Supabase).
// 공개 키는 브라우저에 넣는 용도입니다. 누가 무엇을 볼 수 있는지는 서버의 보안 규칙(RLS)이 정합니다.
// 시험용 서버로 바꿀 때는 프로젝트 폴더의 .env.local 에 VITE_SUPABASE_URL · VITE_SUPABASE_ANON_KEY 를 적는다
// (.env.local 은 저장소에 올라가지 않는다). 둘 다 없으면 지금 반이 쓰는 운영 서버.
const SUPABASE_URL =
  (import.meta.env.VITE_SUPABASE_URL as string | undefined) || 'https://qrhppnyvkquekenthzpd.supabase.co'
const SUPABASE_ANON_KEY =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFyaHBwbnl2a3F1ZWtlbnRoenBkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODg4MDczMTUsImV4cCI6MjEwNDM4MzMxNX0.gvaonBYFCl-vooO9nTZqxg5U1BoDOuoIMbrZSlzZG5g'

// 기기마다 익명 로그인을 하나 갖는다 (이 브라우저에 저장). 반 코드·비밀번호를 서버가 확인하면
// 서버가 이 기기를 그 학생(또는 선생님)에 이어 준다 — 그 전에는 아무 데이터도 못 본다.
export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, storageKey: 'dotori.auth.v2' },
  realtime: { params: { eventsPerSecond: 12 } }, // 같이 걷기 위치 전송
})

// 이 기기의 익명 로그인을 준비한다 (없으면 새로). 실패하면 false (인터넷 문제 등)
// 실패한 까닭은 authErr 에 짧은 코드로 남긴다 (예: A429 = 한꺼번에 너무 많이 접속, A0 = 서버에 닿지 못함)
export let authErr = ''
let authing: Promise<boolean> | null = null
export function ensureAuth(): Promise<boolean> {
  if (authing) return authing
  authing = (async () => {
    try {
      const { data } = await supabase.auth.getSession()
      if (data.session) return true
      const { error } = await supabase.auth.signInAnonymously()
      if (error) authErr = 'A' + (error.status ?? '') + (error.code ? '-' + error.code : '')
      return !error
    } catch {
      authErr = 'A0'
      return false
    } finally {
      authing = null
    }
  })()
  return authing
}

// 이 기기의 익명 로그인을 버리고 새로 받는다 (저장된 로그인이 낡았거나 서버에서 사라졌을 때)
export async function resetAuth(): Promise<boolean> {
  try {
    await supabase.auth.signOut({ scope: 'local' })
  } catch {
    // 이미 없으면 그대로
  }
  return ensureAuth()
}
