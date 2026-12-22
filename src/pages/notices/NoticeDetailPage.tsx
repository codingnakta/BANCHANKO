import { useEffect } from 'react'
import { Link, useParams } from 'react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { CalendarClock, ChevronLeft, ExternalLink, Pencil, Sparkles } from 'lucide-react'
import { Badge, Button, Card, EmptyState, Spinner } from '@/components/ui'
import { ROUTES } from '@/constants'
import { summarizeNotice } from '@/features/ai'
import { useCurrentUser, useIsTeacher } from '@/features/auth/hooks/useCurrentUser'
import { dashboardKeys } from '@/features/dashboard'
import { markNotificationRead } from '@/features/notifications/api/notifications'
import { notificationKeys } from '@/features/notifications/hooks/useNotifications'
import { fetchNotice, noticeKeys } from '@/features/teacher/api/notices'
import { formatDate, relativeDayLabel } from '@/lib/date'

/** 이보다 짧은 안내는 요약하지 않는다 */
const SUMMARY_MIN_LENGTH = 200

/**
 * 공지·가정통신문·과제 상세 (F-WSHIYO).
 * 교사와 학생이 같은 화면을 보고, 수정 버튼만 교사에게 보인다.
 * 파일 제출·제출 현황은 제공하지 않는다 (외부 URL 만 연결).
 */
export function NoticeDetailPage() {
  const { id } = useParams<{ id: string }>()
  const isTeacher = useIsTeacher()

  const { data: notice, isPending } = useQuery({
    queryKey: noticeKeys.detail(id ?? ''),
    queryFn: () => fetchNotice(id!),
    enabled: Boolean(id),
  })

  // 내용을 열어 본 학생만 읽음으로 남긴다. 교사는 올린 사람이라 남기지 않는다.
  const userId = useCurrentUser()?.id
  const queryClient = useQueryClient()
  const noticeId = notice?.id
  useEffect(() => {
    if (!noticeId || !userId || isTeacher) return
    void markNotificationRead(userId, noticeId).then(() =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: notificationKeys.all }),
        queryClient.invalidateQueries({ queryKey: dashboardKeys.all }),
      ]),
    )
  }, [noticeId, userId, isTeacher, queryClient])

  // 긴 안내만 요약한다. 짧은 글은 원문이 곧 요약이다. (F-NXPULH)
  const body = notice?.body ?? ''
  const needsSummary = notice?.type !== 'assignment' && body.length >= SUMMARY_MIN_LENGTH
  const { data: summary, isPending: isSummarizing } = useQuery({
    // 글을 고치면 요약도 다시 만든다
    queryKey: ['ai', 'noticeSummary', notice?.id, notice?.updated_at],
    queryFn: () => summarizeNotice(notice!.title, body),
    enabled: Boolean(notice) && needsSummary,
    staleTime: Infinity,
    retry: false,
  })

  if (isPending) {
    return (
      <div className="flex justify-center py-24">
        <Spinner />
      </div>
    )
  }

  if (!notice) {
    return <EmptyState message="안내를 찾을 수 없어요. 삭제되었을 수 있습니다." />
  }

  const TYPE_LABEL = {
    notice: '공지',
    newsletter: '가정통신문',
    assignment: '과제',
    event: '행사',
  } as const
  const TYPE_TONE = {
    notice: 'brand',
    newsletter: 'success',
    assignment: 'warning',
    event: 'success',
  } as const
  const dueIso = notice.due_date ? `${notice.due_date}T00:00:00` : null

  return (
    <>
      <header className="mb-5 flex items-start gap-1">
        <button
          type="button"
          onClick={() => window.history.back()}
          aria-label="뒤로"
          className="-ml-2 mt-0.5 rounded-full p-1.5 text-ink-700 transition-colors hover:bg-ink-100"
        >
          <ChevronLeft className="size-6" aria-hidden />
        </button>
        <div className="min-w-0 flex-1">
          <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
            <Badge tone={TYPE_TONE[notice.type]}>{TYPE_LABEL[notice.type]}</Badge>
            {notice.subject && <Badge tone="neutral">{notice.subject}</Badge>}
          </div>
          {/* 등록일은 빼고, 아래 카드의 마감·일정 날짜만 보여준다 */}
          <h1 className="text-xl font-bold text-ink-900">{notice.title}</h1>
        </div>
        {isTeacher && (
          <Link to={ROUTES.teacher.noticeEdit(notice.id)}>
            <Button variant="secondary" size="md">
              <Pencil className="size-4" />
              수정
            </Button>
          </Link>
        )}
      </header>

      {dueIso && (
        <Card className="mb-4 flex items-center gap-2 p-4">
          <CalendarClock className="size-5 shrink-0 text-brand-700" aria-hidden />
          <p className="text-sm text-ink-800">
            {notice.type === 'assignment' ? '마감 ' : '일정 '}
            {formatDate(dueIso)}
            <span className="ml-2 font-semibold text-brand-700">{relativeDayLabel(dueIso)}</span>
          </p>
        </Card>
      )}

      {needsSummary && (isSummarizing || summary) && (
        <Card className="mb-4 bg-brand-50 p-4">
          <p className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-brand-700">
            <Sparkles className="size-3.5" aria-hidden />
            AI 요약
          </p>
          {summary ? (
            <>
              <p className="text-[15px] leading-relaxed whitespace-pre-wrap text-ink-800">
                {summary}
              </p>
              <p className="mt-2 text-xs text-ink-400">
                AI가 아래 원문을 줄인 것이에요. 정확한 내용은 원문을 확인해 주세요.
              </p>
            </>
          ) : (
            <p className="text-sm text-ink-500">요약하는 중이에요…</p>
          )}
        </Card>
      )}

      <Card className="p-5">
        {notice.body ? (
          <p className="text-[15px] leading-relaxed whitespace-pre-wrap text-ink-800">
            {notice.body}
          </p>
        ) : (
          <p className="text-sm text-ink-500">내용이 없어요.</p>
        )}

        {notice.link_url && (
          <a
            href={notice.link_url}
            target="_blank"
            rel="noreferrer noopener"
            className="mt-4 flex items-center gap-2 rounded-xl bg-brand-50 px-4 py-3 text-sm font-medium text-brand-700 transition-colors hover:bg-brand-100"
          >
            <ExternalLink className="size-4 shrink-0" aria-hidden />
            <span className="truncate">첨부 자료 열기</span>
          </a>
        )}
      </Card>
    </>
  )
}
