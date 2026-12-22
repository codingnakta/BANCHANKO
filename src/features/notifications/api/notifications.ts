import { supabase } from '@/lib/supabase'
import { isDemoSession, readLocal, writeLocal } from '@/features/auth/demo'
import { subDays } from 'date-fns'
import { getNow } from '@/lib/date'
import type { AppNotification } from '@/types'

/** 알림으로 보여주는 기간 (일) */
export const NOTIFICATION_DAYS = 90

/** 이 시각 뒤에 올라온 글만 알림이다. */
export function notificationSince(): string {
  return subDays(getNow(), NOTIFICATION_DAYS).toISOString()
}

interface ReadRow {
  post_id: string
  read_at: string
}

const localReadsKey = (userId: string) => `banchanko.demo.reads.${userId}`

/**
 * 내가 읽은 글. 체험 계정은 이 브라우저에 남긴 기록을, 그 밖에는 DB 를 본다.
 * (체험 계정은 여러 사람이 함께 써서 DB 에 남기면 서로의 읽음이 섞인다)
 */
export async function fetchReads(userId: string): Promise<ReadRow[]> {
  if (await isDemoSession()) return readLocal<ReadRow[]>(localReadsKey(userId), [])

  const { data } = await supabase
    .from('notification_reads')
    .select('post_id, read_at')
    .eq('user_id', userId)
  return data ?? []
}

async function saveReads(userId: string, postIds: string[]): Promise<void> {
  if (await isDemoSession()) {
    const rows = readLocal<ReadRow[]>(localReadsKey(userId), [])
    const known = new Set(rows.map((row) => row.post_id))
    const now = new Date().toISOString()
    for (const postId of postIds) {
      if (!known.has(postId)) rows.push({ post_id: postId, read_at: now })
    }
    writeLocal(localReadsKey(userId), rows)
    return
  }

  const { error } = await supabase
    .from('notification_reads')
    .upsert(
      postIds.map((postId) => ({ user_id: userId, post_id: postId })),
      { onConflict: 'user_id,post_id' },
    )

  if (error) {
    console.error('[알림] 읽음 표시 실패', error)
  }
}

/**
 * 알림은 따로 쌓지 않고 교사가 올린 글을 그대로 본다.
 *
 * 알림 테이블을 두면 글 하나에 학생 수만큼 줄이 생기고, 고치거나 지울 때
 * 함께 손봐야 한다. 대신 누가 무엇을 읽었는지만 notification_reads 에
 * 한 줄씩 남긴다.
 */
export async function fetchNotifications(
  classroomId: string,
  userId: string,
): Promise<AppNotification[]> {
  const [postsResult, reads] = await Promise.all([
    supabase
      .from('posts')
      .select('id, type, title, body, created_at')
      .eq('classroom_id', classroomId)
      // 알림은 90일만 보관한다 (처리방침 제4조). 더 오래된 글은 알림에서 빠진다.
      .gte('created_at', notificationSince())
      .order('created_at', { ascending: false })
      .limit(50),
    fetchReads(userId),
  ])

  if (postsResult.error) {
    console.error('[알림] 조회 실패', postsResult.error)
    throw new Error('알림을 불러오지 못했어요.')
  }

  const readAtByPost = new Map(reads.map((row) => [row.post_id, row.read_at]))

  return (postsResult.data ?? []).map((post) => ({
    id: post.id,
    type:
      post.type === 'assignment'
        ? 'assignment_due'
        : post.type === 'newsletter'
          ? 'newsletter'
          : 'notice',
    title: post.title,
    body: post.body ?? undefined,
    createdAt: post.created_at,
    readAt: readAtByPost.get(post.id) ?? null,
    href: `/notices/${post.id}`,
  }))
}

/** 그 알림 하나만 읽음으로 남긴다. 이미 읽었으면 시각을 그대로 둔다. */
export function markNotificationRead(userId: string, postId: string): Promise<void> {
  return saveReads(userId, [postId])
}

/** 목록에 있는 것을 한꺼번에 읽음으로 남긴다 ('모두 읽음' 버튼). */
export async function markNotificationsRead(userId: string, postIds: string[]): Promise<void> {
  if (postIds.length === 0) return
  await saveReads(userId, postIds)
}
