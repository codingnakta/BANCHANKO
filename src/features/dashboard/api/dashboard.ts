import { format } from 'date-fns'
import { supabase } from '@/lib/supabase'
import { getNow } from '@/lib/date'
import { fetchMyClassroom } from '@/features/classroom/api/myClassroom'
import { fetchReads, notificationSince } from '@/features/notifications/api/notifications'
import type { ClassroomRow, PostRow } from '@/lib/supabase/database.types'
import type {
  CleaningDuty,
  DashboardSummary,
  MealMenu,
  Notice,
  TimetableEntry,
  TodayTask,
  UserRole,
} from '@/types'

/** 나이스 연동 응답 (Edge Function 이 정규화해 내려준다) */
interface NeisTimetable {
  entries: { period: number; subject: string }[]
}
interface NeisMeal {
  meal: { date: string; items: string[]; calorie: string | null } | null
}

/**
 * @param readIds 보는 사람이 이미 읽은 글. 넘기지 않으면 읽음 여부를 따지지 않는 화면이라
 *                모두 읽은 것으로 둔다(안 읽음 표시가 엉뚱하게 뜨지 않게).
 */
export function toNotice(row: PostRow, readIds?: Set<string>): Notice {
  return {
    id: row.id,
    type:
      row.type === 'assignment'
        ? 'assignment'
        : row.type === 'newsletter'
          ? 'newsletter'
          : 'notice',
    title: row.title,
    body: row.body ?? '',
    externalUrl: row.link_url ?? undefined,
    status: 'published',
    publishedAt: row.created_at,
    // due_date 는 날짜만 있는 값이라 그 날 자정 기준으로 본다
    dueAt: row.due_date ? `${row.due_date}T00:00:00` : undefined,
    subject: row.subject ?? undefined,
    authorId: row.author_id,
    // 알림과 같은 기준이다. 90일이 지난 글은 읽음 기록을 파기하므로 읽은 것으로 본다.
    isRead: !readIds || readIds.has(row.id) || row.created_at < notificationSince(),
  }
}

/**
 * 나이스 시간표·급식은 학급에 학교 코드가 저장돼 있어야 조회할 수 있다.
 * 학교를 건너뛰고 만든 학급이면 null 을 돌려 화면이 빈 상태를 보여주게 한다.
 */
export async function fetchNeis(
  classroom: ClassroomRow,
  isoDate: string,
): Promise<{ timetable: TimetableEntry[] | null; meal: MealMenu | null }> {
  if (!classroom.office_code || !classroom.school_code) {
    return { timetable: null, meal: null }
  }

  const common = {
    office: classroom.office_code,
    school: classroom.school_code,
    date: isoDate,
  }

  const [timetableResult, mealResult] = await Promise.allSettled([
    supabase.functions.invoke<NeisTimetable>(
      `neis?${new URLSearchParams({
        ...common,
        action: 'timetable',
        level: classroom.school_level ?? 'high',
        grade: String(classroom.grade),
        classNo: String(classroom.class_no),
      })}`,
      { method: 'GET' },
    ),
    supabase.functions.invoke<NeisMeal>(
      `neis?${new URLSearchParams({ ...common, action: 'meal' })}`,
      { method: 'GET' },
    ),
  ])

  // 한쪽이 실패해도 나머지는 보여준다 (F-OHHQTM 예외 처리)
  const entries =
    timetableResult.status === 'fulfilled'
      ? (timetableResult.value.data?.entries ?? null)
      : null
  const rawMeal =
    mealResult.status === 'fulfilled' ? (mealResult.value.data?.meal ?? null) : null

  return {
    timetable:
      entries && entries.length > 0
        ? entries.map((entry) => ({
            id: `period-${entry.period}`,
            period: entry.period,
            subject: entry.subject,
          }))
        : null,
    meal: rawMeal
      ? {
          id: `meal-${rawMeal.date}`,
          date: rawMeal.date,
          items: rawMeal.items,
          syncedAt: new Date().toISOString(),
        }
      : null,
  }
}

/**
 * 홈 대시보드 (F-ZTJSNU).
 *
 * 시간표·급식은 나이스에서 실시간 조회하고(해커톤 범위상 캐시 테이블 없음),
 * 공지·과제·청소 당번은 학급 데이터에서 읽는다.
 * 학급 행사는 아직 테이블이 없어 항상 빈 배열이다.
 */
export async function fetchDashboard(
  now: Date = getNow(),
  /** 보고 있는 사람 — 오늘 할 일을 그 사람 것만 추리는 데 쓴다 */
  viewer?: { name: string; role: UserRole | null },
): Promise<DashboardSummary> {
  const classroom = await fetchMyClassroom()
  if (!classroom) {
    throw new Error('소속된 학급이 없어요.')
  }

  // "오늘"은 브라우저 로컬 시각 기준이어야 한다 (서버는 UTC)
  const isoDate = format(now, 'yyyy-MM-dd')

  const [neis, postsResult, dutiesResult, readsResult] = await Promise.all([
    fetchNeis(classroom, isoDate),
    supabase
      .from('posts')
      .select('*')
      .eq('classroom_id', classroom.id)
      .order('created_at', { ascending: false }),
    supabase
      .from('duties')
      .select('*')
      .eq('classroom_id', classroom.id)
      .eq('weekday', now.getDay()),
    // 내가 읽은 글 (체험 계정은 이 브라우저에 남긴 것)
    supabase.auth
      .getSession()
      .then(({ data }) => (data.session ? fetchReads(data.session.user.id) : [])),
  ])

  // 조용히 빈 화면을 보여주면 "등록했는데 안 뜬다"의 원인을 알 수 없다. 그대로 드러낸다.
  if (postsResult.error) {
    console.error('[dashboard] 공지·과제 조회 실패', postsResult.error)
    throw new Error(`공지·과제를 불러오지 못했어요. (${postsResult.error.message})`)
  }
  if (dutiesResult.error) {
    console.error('[dashboard] 청소 당번 조회 실패', dutiesResult.error)
  }

  const posts = postsResult.data ?? []
  const readIds = new Set(readsResult.map((row) => row.post_id))
  const withRead = (post: PostRow) => toNotice(post, readIds)
  const notices = posts
    .filter((post) => post.type === 'notice' || post.type === 'newsletter')
    .map(withRead)
  // 마감이 지난 과제도 숨기지 않는다. 등록한 게 홈에서 사라지면 교사가 당황한다.
  // 대신 임박한 순서로 세우고, 지난 것은 화면에서 '기한 지남'으로 구분해 보여준다.
  const assignments = posts
    .filter((post) => post.type === 'assignment')
    .map(withRead)
    .sort((a, b) => {
      const upcoming = (notice: Notice) =>
        !notice.dueAt || notice.dueAt.slice(0, 10) >= isoDate ? 0 : 1
      return upcoming(a) - upcoming(b) || (a.dueAt ?? '9999').localeCompare(b.dueAt ?? '9999')
    })

  // 일정은 날짜를 넣은 공지다. (예전에 '행사'로 올린 글도 함께 본다)
  // 지난 것도 함께 내려보내고, 홈에서 감출지 목록에서 보여줄지는 화면이 정한다.
  const upcomingEvents = posts
    .filter(
      (post) =>
        post.type !== 'assignment' && (post.type === 'event' || Boolean(post.due_date)),
    )
    .sort((a, b) => (a.due_date ?? '9999').localeCompare(b.due_date ?? '9999'))
    .map((post) => ({
      id: post.id,
      title: post.title,
      // 날짜 없이 올라온 예전 행사는 올린 날을 기준으로 본다
      startAt: post.due_date ? `${post.due_date}T00:00:00` : post.created_at,
      description: post.body ?? undefined,
      isPublic: true,
    }))

  // 담당을 정하지 않은 구역은 오늘 당번에서 뺀다
  const cleaningDuties: CleaningDuty[] = (dutiesResult.data ?? [])
    .map((duty) => ({
      id: duty.id,
      area: duty.task ?? '청소',
      studentNames: duty.student_names
        .split(',')
        .map((name) => name.trim())
        .filter(Boolean),
    }))
    .filter((duty) => duty.studentNames.length > 0)

  return {
    classroomName: classroom.name,
    todayTasks: buildTodayTasks(notices, assignments, cleaningDuties, isoDate, viewer),
    schoolLevel: classroom.school_level === 'middle' || classroom.school_level === 'high' ? classroom.school_level : null,
    timetable: neis.timetable,
    meal: neis.meal,
    cleaningDuties,
    unreadNotices: notices.slice(0, 30),
    upcomingAssignments: assignments,
    upcomingEvents,
  }
}

/**
 * "오늘 뭐 하지?" 카드 내용.
 *
 * AI 생성(F-NXPULH)은 아직이라, 오늘 것만 모아 보여준다.
 *   - 오늘 마감인 과제 (과목과 내용까지)
 *   - 오늘이 일정인 공지
 *   - 오늘 내가 맡은 청소 구역
 *
 * 당번은 이름이 명단에 있는 학생에게만 보여준다 — 남의 당번까지 '내 할 일'로
 * 뜨면 카드의 뜻이 흐려진다. 교사는 아래 '오늘 청소 당번'에서 전체를 본다.
 */
function buildTodayTasks(
  notices: Notice[],
  assignments: Notice[],
  duties: CleaningDuty[],
  isoDate: string,
  viewer?: { name: string; role: UserRole | null },
): TodayTask[] {
  const isToday = (notice: Notice) => notice.dueAt?.slice(0, 10) === isoDate

  const tasks: TodayTask[] = assignments.filter(isToday).map((assignment) => ({
    id: assignment.id,
    label: assignment.title,
    tag: assignment.subject || '과제',
    detail: assignment.body || undefined,
    href: `/notices/${assignment.id}`,
  }))

  for (const notice of notices.filter(isToday)) {
    tasks.push({
      id: notice.id,
      label: notice.title,
      tag: notice.type === 'newsletter' ? '가정통신문' : '공지',
      detail: notice.body || undefined,
      href: `/notices/${notice.id}`,
    })
  }

  const name = viewer?.name?.trim()
  if (viewer?.role === 'student' && name) {
    for (const duty of duties) {
      if (duty.studentNames.some((student) => student.trim() === name)) {
        tasks.push({ id: duty.id, label: duty.area, tag: '청소 당번' })
      }
    }
  }

  return tasks
}
