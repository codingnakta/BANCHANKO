import { useCallback, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCurrentUser } from '@/features/auth/hooks/useCurrentUser'
import { useClassroomBoard } from '@/features/classroom'
import { useDashboard } from '@/features/dashboard'
import { answerQuestion } from '../api/answerQuestion'
import {
  chatHistoryKeys,
  clearChatHistory,
  fetchChatHistory,
  saveChatMessage,
} from '../api/chatHistory'
import { fetchTeacherFacts, teacherContextKeys } from '../api/teacherContext'
import { scheduleFacts } from '../api/scheduleContext'
import { DEFAULT_MASCOT } from '../constants'
import type { ChatMessage } from '@/types'

let counter = 0
const nextId = () => `m${++counter}`

/**
 * 챗봇 대화 상태 (F-CCZIQT).
 *
 * 질문·답변·참조 출처를 계정에 남겨, 화면을 나갔다 와도 이어서 볼 수 있다.
 * 기록은 본인만 보고, 6개월 뒤 자동으로 파기된다 (처리방침 제10조 5항).
 * 실행 제안(action)은 남기지 않는다 — 지난 제안이 다시 눌리면 안 된다.
 */
export function useChat() {
  const user = useCurrentUser()
  const role = user?.role ?? null
  const classroomId = user?.classroomId ?? ''
  const { data: summary } = useDashboard()
  // 학사일정은 반에 공개된 것이라 두 역할 모두에게 근거로 넣는다
  const { data: board } = useClassroomBoard()

  // 교사에게만 — 청소 구역·학생 명단·학급규칙까지 근거에 넣는다
  const { data: teacherFacts } = useQuery({
    queryKey: teacherContextKeys.detail(classroomId),
    queryFn: () => fetchTeacherFacts(classroomId),
    enabled: role === 'teacher' && Boolean(classroomId),
    staleTime: 30_000,
  })
  const userId = user?.id ?? ''
  const queryClient = useQueryClient()
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [isAnswering, setIsAnswering] = useState(false)

  // 지난 대화를 한 번만 불러와 채운다. 그 사이 새로 말을 걸었으면 덮어쓰지 않는다.
  const { data: saved } = useQuery({
    queryKey: chatHistoryKeys.mine(userId),
    queryFn: () => fetchChatHistory(userId),
    enabled: Boolean(userId),
    staleTime: Infinity,
    gcTime: 0,
  })
  const [restored, setRestored] = useState(false)
  if (saved && !restored) {
    setRestored(true)
    if (messages.length === 0 && saved.length > 0) setMessages(saved)
  }

  const clear = useCallback(async () => {
    if (!userId) return
    await clearChatHistory(userId)
    setMessages([])
    queryClient.removeQueries({ queryKey: chatHistoryKeys.all })
  }, [queryClient, userId])

  const send = useCallback(
    async (text: string) => {
      const question = text.trim()
      if (!question || isAnswering || !summary) return

      const asked: ChatMessage = {
        id: nextId(),
        role: 'user',
        text: question,
        createdAt: new Date().toISOString(),
      }
      setMessages((prev) => [...prev, asked])
      if (userId) void saveChatMessage(userId, asked)
      setIsAnswering(true)

      try {
        // 이번 세션에서 오간 대화를 함께 넘겨 앞의 답을 기억하게 한다
        const answer = await answerQuestion(
          question,
          summary,
          role,
          [...scheduleFacts(board?.schedule ?? []), ...(teacherFacts ?? [])],
          messages,
        )
        const answered: ChatMessage = {
          id: nextId(),
          role: 'assistant',
          text: answer.text,
          status: answer.status,
          sources: answer.sources,
          mascot: answer.mascot,
          action: answer.action,
          createdAt: new Date().toISOString(),
        }
        setMessages((prev) => [...prev, answered])
        if (userId) void saveChatMessage(userId, answered)
      } catch {
        setMessages((prev) => [
          ...prev,
          {
            id: nextId(),
            role: 'assistant',
            text: '답변을 가져오지 못했어요. 잠시 후 다시 시도해 주세요.',
            status: 'no_evidence',
            sources: [],
            mascot: DEFAULT_MASCOT,
            createdAt: new Date().toISOString(),
          },
        ])
      } finally {
        setIsAnswering(false)
      }
    },
    [board, isAnswering, messages, role, summary, teacherFacts, userId],
  )

  return { messages, isAnswering, send, clear, isReady: !!summary }
}
