import { useQuery } from '@tanstack/react-query'
import { SubPageShell } from '@/components/layout'
import { Card, Spinner } from '@/components/ui'
import { ROUTES } from '@/constants'
import { useCurrentUser } from '@/features/auth/hooks/useCurrentUser'
import { fetchMyAttendance, myAttendanceKeys } from '@/features/attendance/api/myAttendance'
import { ATTENDANCE_STATUS, STATUS_LABEL } from '@/features/teacher/api/attendance'
import { formatDate } from '@/lib/date'
import { cn } from '@/lib/utils'
import { Blank } from './ClassroomSectionShell'

const TONE = Object.fromEntries(ATTENDANCE_STATUS.map((item) => [item.value, item.tone]))

/**
 * 우리반 › 내 출결 — 학생이 자기 출결만 본다.
 * 다른 학생의 출결은 조회 권한이 없어 여기에 나오지 않는다. 고치는 것은 선생님만 한다.
 */
export function MyAttendancePage() {
  const userId = useCurrentUser()?.id ?? ''
  const { data, isPending, isError, error } = useQuery({
    queryKey: myAttendanceKeys.mine(userId),
    queryFn: () => fetchMyAttendance(userId),
    enabled: Boolean(userId),
  })

  // 출석이 아닌 날만 세어 위에 모아 보여준다
  const counts = ATTENDANCE_STATUS.filter((item) => item.value !== 'present').map((item) => ({
    ...item,
    count: (data ?? []).filter((record) => record.status === item.value).length,
  }))

  return (
    <SubPageShell
      title="내 출결"
      description="선생님이 기록한 내 출결이에요. 틀린 곳이 있으면 선생님께 말씀드려 주세요."
      backTo={ROUTES.classroom}
    >
      {isPending ? (
        <div className="flex justify-center py-24">
          <Spinner />
        </div>
      ) : isError ? (
        <Card className="p-6 text-center text-sm text-ink-600">
          {error instanceof Error ? error.message : '출결 기록을 불러오지 못했어요.'}
        </Card>
      ) : data.length === 0 ? (
        <Blank>아직 기록된 출결이 없어요.</Blank>
      ) : (
        <>
          <ul className="mb-4 grid grid-cols-4 gap-2">
            {counts.map((item) => (
              <li key={item.value} className="rounded-card bg-white px-2 py-3 text-center">
                <p className="text-lg font-bold text-ink-900 tabular-nums">{item.count}</p>
                <p className="mt-0.5 text-xs text-ink-500">{item.label}</p>
              </li>
            ))}
          </ul>

          <ul className="overflow-hidden rounded-card bg-white shadow-[0_1px_3px_rgba(0,0,0,0.06)]">
            {data.map((record) => (
              <li
                key={record.id}
                className="flex items-start gap-3 border-b border-ink-100 px-4 py-3.5 last:border-0"
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-medium text-ink-900">
                    {formatDate(`${record.date}T00:00:00`)}
                  </span>
                  {record.reason && (
                    <span className="mt-0.5 block text-sm text-ink-500">{record.reason}</span>
                  )}
                </span>
                <span
                  className={cn(
                    'shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold',
                    TONE[record.status],
                  )}
                >
                  {STATUS_LABEL[record.status]}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </SubPageShell>
  )
}
