import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import { useVillage, type PlacedItem } from './store'
import { DEF_STAGES, defStage } from './defData'

// 게시판 '🏆 수호자' 칸 — 신령나무 수호전 마지막 단계를 깬 팀을 깬 순서대로 (맨 위가 첫 클리어 팀).
// 따로 표를 만들지 않고, 깬 사람들의 마을(집) 기록 def.top 에 남긴 { 시각, 팀 } 을 반 친구들 것에서 모아 본다.
type Team = { at: string; team: string[] }

async function fetchHall(classCode: string): Promise<Team[] | null> {
  try {
    const { data, error } = await supabase.from('villages').select('items').eq('class_code', classCode)
    if (error || !data) return null
    const best = new Map<string, Team>()
    for (const v of data) {
      const items = Array.isArray(v.items) ? (v.items as PlacedItem[]) : []
      const top = items.find((i) => i?.type === 'house')?.def?.top
      if (!top || typeof top.at !== 'string' || !Array.isArray(top.team)) continue
      const team = top.team.filter((n) => typeof n === 'string').slice(0, 4)
      const key = [...team].sort().join('|')
      const cur = best.get(key)
      if (!cur || top.at < cur.at) best.set(key, { at: top.at, team })
    }
    return [...best.values()].sort((a, b) => (a.at < b.at ? -1 : 1))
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
  const [teams, setTeams] = useState<Team[] | null | 'loading'>('loading')
  useEffect(() => {
    if (!session) return
    let off = false
    void fetchHall(session.classCode).then((t) => !off && setTeams(t))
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
    </div>
  )
}
