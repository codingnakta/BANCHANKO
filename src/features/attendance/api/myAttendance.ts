import { supabase } from '@/lib/supabase'
import type { AttendanceStatus } from '@/lib/supabase/database.types'

export const myAttendanceKeys = {
  all: ['myAttendance'] as const,
  mine: (userId: string) => [...myAttendanceKeys.all, userId] as const,
}

export interface MyAttendanceRecord {
  id: string
  /** yyyy-MM-dd */
  date: string
  status: AttendanceStatus
  reason: string
}

/**
 * 내 출결 기록 (F-ZOJYKF, 처리방침 제13조 6항).
 *
 * RLS 가 본인 줄만 내주지만, 교사 계정으로 잘못 불러도 학급 전체가 딸려 오지
 * 않도록 조건을 한 번 더 건다.
 */
export async function fetchMyAttendance(userId: string): Promise<MyAttendanceRecord[]> {
  const { data, error } = await supabase
    .from('attendance')
    .select('id, date, status, reason')
    .eq('student_id', userId)
    .order('date', { ascending: false })

  if (error) {
    console.error('[attendance] 내 출결 조회 실패', error)
    throw new Error('출결 기록을 불러오지 못했어요.')
  }

  return (data ?? []).map((row) => ({
    id: row.id,
    date: row.date,
    status: row.status,
    reason: row.reason ?? '',
  }))
}
