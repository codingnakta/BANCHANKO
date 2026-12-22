import { useQuery } from '@tanstack/react-query'
import { getTodayIso, isImminent, relativeDayLabel } from '@/lib/date'
import { summarizeToday } from '../api/summarize'
import type { DashboardSummary } from '@/types'

const STORAGE_KEY = 'banchanko.todayBrief'

/** 요약의 근거 — 오늘 할 일과 이틀 안에 다가오는 과제·일정만 넣는다. */
function buildFacts(summary: DashboardSummary, todayIso: string): string[] {
  const facts = summary.todayTasks.map(
    (task) => `오늘 ${task.tag ?? '할 일'}: ${task.label}${task.detail ? ` — ${task.detail}` : ''}`,
  )

  for (const assignment of summary.upcomingAssignments) {
    if (!assignment.dueAt || assignment.dueAt.slice(0, 10) === todayIso) continue
    if (!isImminent(assignment.dueAt)) continue
    facts.push(
      `${relativeDayLabel(assignment.dueAt)} 마감 과제: ${assignment.subject ? `[${assignment.subject}] ` : ''}${assignment.title}`,
    )
  }

  for (const event of summary.upcomingEvents) {
    if (event.startAt.slice(0, 10) === todayIso || !isImminent(event.startAt)) continue
    facts.push(`${relativeDayLabel(event.startAt)} 일정: ${event.title}`)
  }

  return facts
}

/**
 * "오늘 뭐 하지?" 카드의 AI 한마디 (F-NXPULH).
 *
 * 근거가 하나도 없으면 부르지 않는다 — 없는 할 일을 지어내지 않기 위해서다.
 * 같은 날 같은 근거면 기기에 남겨 둔 답을 다시 써서 호출을 아낀다.
 */
export function useTodayBrief(
  summary: DashboardSummary | undefined,
  /** 교사에게는 학급 상황(출결 등)을 더해 반 전체를 훑어 준다 */
  options: { audience?: 'student' | 'teacher'; extraFacts?: string[] } = {},
): string | null {
  const { audience = 'student', extraFacts = [] } = options
  const todayIso = getTodayIso()
  const facts = summary ? [...extraFacts, ...buildFacts(summary, todayIso)] : []
  const cacheKey = `${audience}|${todayIso}|${facts.join('|')}`

  const { data } = useQuery({
    queryKey: ['ai', 'todayBrief', cacheKey],
    queryFn: async () => {
      try {
        const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')
        if (saved?.key === cacheKey && typeof saved.text === 'string') return saved.text as string
      } catch {
        // 저장된 값이 깨졌으면 새로 만든다
      }

      const text = await summarizeToday(todayIso, facts, audience)
      if (text) {
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify({ key: cacheKey, text }))
        } catch {
          // 저장 공간이 막혀 있어도 화면에는 보여준다
        }
      }
      return text
    },
    enabled: facts.length > 0,
    staleTime: Infinity,
    retry: false,
  })

  return data ?? null
}
