import { useQuery } from '@tanstack/react-query'
import { useTodayBrief } from '@/features/ai'
import { attendanceKeys, fetchAttendance, STATUS_LABEL } from '@/features/teacher/api/attendance'
import { getTodayIso } from '@/lib/date'
import type { AttendanceRecord } from '@/features/teacher/api/attendance'
import { AppHeader } from '@/components/layout'
import { useCurrentUser } from '@/features/auth/hooks/useCurrentUser'
import { Card, Spinner } from '@/components/ui'
import { ROUTES } from '@/constants'
import {
  PinnedTasks,
  TimetableMealTabs,
  TodayDutyCard,
  TodayHeroCard,
  useDashboard,
} from '@/features/dashboard'

/**
 * 오늘 출결을 요약의 근거로 바꾼다.
 * 외부 AI 로 나가는 값이라 인원수만 보낸다. 누가·왜는 넣지 않는다.
 */
function attendanceFacts(records: AttendanceRecord[]): string[] {
  if (records.length === 0) return []

  const unrecorded = records.filter((record) => !record.status).length
  const counts = (['absent', 'late', 'early_leave', 'excused'] as const)
    .map((status) => ({
      status,
      count: records.filter((record) => record.status === status).length,
    }))
    .filter((item) => item.count > 0)
    .map((item) => `${STATUS_LABEL[item.status]} ${item.count}명`)

  const facts = [
    counts.length > 0
      ? `오늘 출결(기록된 학생 ${records.length - unrecorded}명 중): ${counts.join(', ')}`
      : `오늘 출결: 기록된 학생 ${records.length - unrecorded}명 모두 출석`,
  ]
  if (unrecorded > 0) facts.push(`오늘 출결을 아직 기록하지 않은 학생 ${unrecorded}명`)
  return facts
}

/**
 * 교사 홈.
 * 학생 홈과 같은 구성·같은 컴포넌트를 쓰고, 각 묶음에 관리 화면으로 가는 링크만 더한다.
 */
export function TeacherHomePage() {
  const user = useCurrentUser()
  const teacherName = user?.name ?? ''
  const classroomId = user?.classroomId ?? ''
  const { data, isPending, isError, error, refetch } = useDashboard()

  // 교사의 요약은 '내가 챙길 것'이 아니라 '오늘 우리 반 상황'이다
  const todayIso = getTodayIso()
  const { data: attendance } = useQuery({
    queryKey: attendanceKeys.day(classroomId, todayIso),
    queryFn: () => fetchAttendance(classroomId, todayIso),
    enabled: Boolean(classroomId),
  })
  const brief = useTodayBrief(attendance ? data : undefined, {
    audience: 'teacher',
    extraFacts: [
      ...attendanceFacts(attendance ?? []),
      ...(data?.cleaningDuties ?? []).map(
        (duty) => `오늘 청소 당번: ${duty.area} — ${duty.studentNames.join(', ')}`,
      ),
    ],
  })

  if (isPending) {
    return (
      <div className="flex justify-center py-24">
        <Spinner />
      </div>
    )
  }

  if (isError || !data) {
    return (
      <Card className="p-6 text-center">
        <p className="text-sm text-ink-600">
          {error instanceof Error ? error.message : '오늘 정보를 불러오지 못했습니다.'}
        </p>
        <button
          type="button"
          onClick={() => refetch()}
          className="mt-3 text-sm font-medium text-brand-500 hover:underline"
        >
          다시 시도
        </button>
      </Card>
    )
  }


  return (
    <>
      <AppHeader heading={`${teacherName} 선생님 안녕하세요`} />

      <div className="flex flex-col gap-6">
        <TodayHeroCard tasks={data.todayTasks} brief={brief} />

        {/* 꽂아 둔 우리반 과제와 내 할일 */}
        <PinnedTasks assignments={data.upcomingAssignments} />

        <TodayDutyCard duties={data.cleaningDuties} editTo={ROUTES.teacher.settings} />

        {/* 시간표·급식 — 학생 홈과 같은 탭 카드 */}
        <TimetableMealTabs
          entries={data.timetable}
          meal={data.meal}
          schoolLevel={data.schoolLevel}
        />
      </div>
    </>
  )
}
