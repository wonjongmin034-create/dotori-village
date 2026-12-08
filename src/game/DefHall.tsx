import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import { useVillage, type PlacedItem } from './store'
import { DEF_STAGES, defStage } from './defData'
import { JOBS2, normalizeJob } from './jobs'
import type { WeaponFamily } from './weapons'

// 게시판 '🏆 수호자' 칸 — 신령나무 수호전 마지막 단계를 깬 팀을 깬 순서대로 (맨 위가 첫 클리어 팀).
// 따로 표를 만들지 않고, 깬 사람들의 마을(집) 기록 def.top 에 남긴 { 시각, 팀 } 을 반 친구들 것에서 모아 본다.
type Team = { at: string; team: string[] }
type Job2Row = { name: string; f: WeaponFamily; at: number }
type Hall = { teams: Team[]; j2: Job2Row[] }

async function fetchHall(classCode: string): Promise<Hall | null> {
  try {
    const { data, error } = await supabase.from('villages').select('name, items').eq('class_code', classCode)
    if (error || !data) return null
    const best = new Map<string, Team>()
    const j2: Job2Row[] = []
    for (const v of data) {
      const items = Array.isArray(v.items) ? (v.items as PlacedItem[]) : []
      // 2차 전직한 친구 (집 기록 job.j2)
      const job = normalizeJob(items.find((i) => i?.type === 'house')?.job)
      if (job?.j2 && typeof v.name === 'string') j2.push({ name: v.name, f: job.f, at: job.j2 })
      const top = items.find((i) => i?.type === 'house')?.def?.top
      if (!top || typeof top.at !== 'string' || !Array.isArray(top.team)) continue
      const team = top.team.filter((n) => typeof n === 'string').slice(0, 4)
      const key = [...team].sort().join('|')
      const cur = best.get(key)
      if (!cur || top.at < cur.at) best.set(key, { at: top.at, team })
    }
    return { teams: [...best.values()].sort((a, b) => (a.at < b.at ? -1 : 1)), j2: j2.sort((a, b) => a.at - b.at) }
  } catch {
    return null
  }
}

const dayOf = (iso: string) => {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : `${d.getMonth() + 1}월 ${d.getDate()}일`
}

export function DefHall() {
  const session = useVillage((s) => s.session)
  const [hall, setHall] = useState<Hall | null | 'loading'>('loading')
  const teams = hall === 'loading' || hall === null ? hall : hall.teams
  const j2 = hall && hall !== 'loading' ? hall.j2 : []
  useEffect(() => {
    if (!session) return
    let off = false
    void fetchHall(session.classCode).then((t) => !off && setHall(t))
    return () => {
      off = true
    }
  }, [session])
  const name = defStage(DEF_STAGES).name
  return (
    <div className="hall-view">
      <p className="hall-head">
        🌳 신령나무 수호전 마지막 {DEF_STAGES}단계 <b>{name}</b>을 지켜 낸 팀이에요. 깬 친구들은 이름 옆에 <i className="tt hall-tt">신령산 수호자</i> 칭호가 붙어요.
      </p>
      {!session ? (
        <p className="hw-empty">로그인하면 볼 수 있어요.</p>
      ) : teams === 'loading' ? (
        <p className="hw-empty">불러오는 중…</p>
      ) : teams === null ? (
        <p className="hw-empty">기록을 불러오지 못했어요. 잠시 뒤 다시 열어 봐요.</p>
      ) : teams.length === 0 ? (
        <p className="hw-empty">아직 아무도 깨지 못했어요. 첫 번째 수호자 팀이 되어 봐요! 🔥</p>
      ) : (
        <ol className="hall-list">
          {teams.map((t, i) => (
            <li key={t.at + i} className={i === 0 ? 'first' : ''}>
              <span className="rk">{i === 0 ? '👑' : i + 1}</span>
              <span className="nm">{t.team.join(' · ')}</span>
              <small>
                {i === 0 ? '첫 클리어 · ' : ''}
                {dayOf(t.at)}
              </small>
            </li>
          ))}
        </ol>
      )}
      {j2.length > 0 && (
        <>
          <p className="hall-head hall-j2-head">
            🌟 <b>2차 전직</b>으로 수호 신수와 계약한 친구들이에요. 이름 옆에 <i className="tt j2-tt">신수 칭호</i>가 붙어요.
          </p>
          <ol className="hall-list">
            {j2.map((r, i) => (
              <li key={r.name} className={i === 0 ? 'first' : ''}>
                <span className="rk">{JOBS2[r.f].emoji}</span>
                <span className="nm">
                  {r.name} <small>· {JOBS2[r.f].label}</small>
                </span>
                <small>
                  {i === 0 ? '첫 2차 전직 · ' : ''}
                  {dayOf(new Date(r.at).toISOString())}
                </small>
              </li>
            ))}
          </ol>
        </>
      )}
    </div>
  )
}
