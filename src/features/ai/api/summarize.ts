import { supabase } from '@/lib/supabase'

/**
 * AI 요약 (F-NXPULH).
 *
 * 실패하면 null 을 돌려준다. 요약은 덤이라, 안 되면 원문만 보여주면 된다.
 */
async function summarize(body: Record<string, unknown>): Promise<string | null> {
  try {
    const { data, error } = await supabase.functions.invoke<{ summary?: string }>('summarize', {
      body,
    })
    if (error || !data?.summary) return null
    return data.summary
  } catch {
    return null
  }
}

/** 공지·가정통신문 원문을 두세 줄로 줄인다. */
export function summarizeNotice(title: string, body: string): Promise<string | null> {
  return summarize({ kind: 'notice', title, body })
}

/** 오늘·임박한 학급 데이터를 한두 문장으로 묶는다. */
export function summarizeToday(
  today: string,
  facts: string[],
  audience: 'student' | 'teacher' = 'student',
): Promise<string | null> {
  return summarize({ kind: 'today', today, facts, audience })
}
