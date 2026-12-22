import { supabase } from '@/lib/supabase'
import { isDemoSession, readLocal, writeLocal } from '@/features/auth/demo'
import type { ChatMessage, ChatSource } from '@/types'

export const chatHistoryKeys = {
  all: ['chatHistory'] as const,
  mine: (userId: string) => [...chatHistoryKeys.all, userId] as const,
}

/** 다시 들어왔을 때 보여줄 최근 대화 수 */
const RESTORE_LIMIT = 50

/** 체험 계정은 여러 사람이 함께 쓰므로 대화를 DB 가 아니라 이 브라우저에만 남긴다 */
const localChatKey = (userId: string) => `banchanko.demo.chat.${userId}`

/**
 * 저장된 챗봇 대화 (처리방침 제10조 5항 — 6개월 보관 후 파기).
 *
 * 실행 제안(action)은 저장하지 않는다. 지난 대화의 '등록하기' 버튼이 다시
 * 살아나면 같은 공지가 두 번 올라갈 수 있다.
 */
export async function fetchChatHistory(userId: string): Promise<ChatMessage[]> {
  if (await isDemoSession()) {
    return readLocal<ChatMessage[]>(localChatKey(userId), []).slice(-RESTORE_LIMIT)
  }

  const { data, error } = await supabase
    .from('chat_messages')
    .select('id, role, text, status, sources, mascot, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(RESTORE_LIMIT)

  if (error) {
    console.error('[chat] 대화 기록 조회 실패', error)
    return []
  }

  return (data ?? []).reverse().map((row) => ({
    id: row.id,
    role: row.role,
    text: row.text,
    createdAt: row.created_at,
    ...(row.role === 'assistant'
      ? {
          status: (row.status ?? 'answered') as ChatMessage['status'],
          sources: (Array.isArray(row.sources) ? row.sources : []) as ChatSource[],
          mascot: (row.mascot ?? undefined) as ChatMessage['mascot'],
        }
      : {}),
  }))
}

/** 한 마디를 남긴다. 저장에 실패해도 대화는 이어지게 조용히 넘어간다. */
export async function saveChatMessage(userId: string, message: ChatMessage): Promise<void> {
  if (await isDemoSession()) {
    // 실행 제안(action)은 남기지 않는다 — DB 에 저장할 때와 같은 규칙
    const { action: _action, ...kept } = message
    const saved = readLocal<ChatMessage[]>(localChatKey(userId), [])
    writeLocal(localChatKey(userId), [...saved, kept].slice(-RESTORE_LIMIT))
    return
  }

  const { error } = await supabase.from('chat_messages').insert({
    user_id: userId,
    role: message.role,
    text: message.text,
    status: message.status ?? null,
    sources: message.sources ?? [],
    mascot: message.mascot ?? null,
    created_at: message.createdAt,
  })

  if (error) {
    console.error('[chat] 대화 기록 저장 실패', error)
  }
}

/** 내 대화 기록을 모두 지운다. */
export async function clearChatHistory(userId: string): Promise<void> {
  if (await isDemoSession()) {
    writeLocal(localChatKey(userId), [])
    return
  }

  const { error } = await supabase.from('chat_messages').delete().eq('user_id', userId)
  if (error) {
    console.error('[chat] 대화 기록 삭제 실패', error)
    throw new Error('대화를 지우지 못했어요.')
  }
}
