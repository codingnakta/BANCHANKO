import { supabase } from '@/lib/supabase'
import { getTodayIso } from '@/lib/date'
import {
  DEFAULT_MASCOT,
  MASCOT_BY_TOPIC,
  MASCOT_TOPIC_PRIORITY,
  type MascotKey,
} from '../constants'
import { retrieveContext, type Topic } from './retrieveContext'
import type { ChatAction, ChatAnswer, ChatMessage, DashboardSummary, UserRole } from '@/types'

/**
 * 질문 주제에 따라 답변을 맡을 마스코트를 고른다.
 * 여러 주제가 걸리면 MASCOT_TOPIC_PRIORITY 앞쪽이 이긴다.
 */
export function pickMascot(topics: Topic[]): MascotKey {
  const primary = MASCOT_TOPIC_PRIORITY.find((topic) => topics.includes(topic))
  return primary ? MASCOT_BY_TOPIC[primary] : DEFAULT_MASCOT
}

/**
 * 질문에 대한 답변을 만든다 (F-CCZIQT).
 *
 * 근거는 앱이 직접 뽑는다(retrieveContext). 그 근거만 들려 보내고
 * 문장은 AI 가 만든다 — API 키를 브라우저에 둘 수 없어
 * Supabase Edge Function('chat')을 거친다.
 *
 * 교사가 "~ 해줘"라고 하면 실행 제안(action)이 함께 온다.
 * 제안일 뿐이고, 실제 반영은 교사가 화면에서 눌러야 일어난다.
 *
 * 함수가 없거나(미배포) 키가 없으면 근거를 그대로 나열하는 방식으로 되돌아간다.
 *
 * 지키는 규칙:
 *  - 근거가 없으면 추정하지 않고 답변 가능 범위를 안내한다.
 *  - 학급 데이터 밖의 질문에는 범위를 제한해 안내한다.
 *  - 답변에는 참조한 출처와 최종 갱신 시각을 함께 반환한다.
 *  - 마스코트는 아바타만 바꾼다. 답변 내용은 캐릭터에 따라 달라지지 않는다.
 */
export async function answerQuestion(
  question: string,
  summary: DashboardSummary,
  role: UserRole | null = 'student',
  /** 교사 대화에만 더해지는 근거 (청소 구역·명단·규칙) */
  extraFacts: string[] = [],
  /** 이번 대화에서 오간 메시지 — 앞의 답을 기억하게 한다 */
  history: ChatMessage[] = [],
): Promise<ChatAnswer> {
  const { topics, facts, sources } = retrieveContext(question, summary)

  // 교사의 요청은 주제 판정에 걸리지 않아도 모델에게 넘긴다
  const generated = await generate(question, [...facts, ...extraFacts], role, history)
  if (generated) {
    return {
      status: facts.length > 0 ? 'answered' : 'no_evidence',
      text: generated.reply,
      sources: facts.length > 0 ? sources : [],
      mascot: pickMascot(topics),
      action: fixPastYear(generated.action) ?? undefined,
    }
  }

  // 학급 데이터와 무관한 질문
  if (topics.length === 0) {
    return {
      status: 'out_of_scope',
      // AI 가 답하지 못했을 때만 여기로 온다. 대화를 잇던 중일 수 있으니 범위 밖이라고 단정하지 않는다.
      text: '지금은 답변을 만들지 못했어요. 잠시 후 다시 물어봐 주세요. 시간표, 급식, 청소 당번, 과제, 공지, 행사는 바로 알려드릴 수 있어요.',
      sources: [],
      mascot: DEFAULT_MASCOT,
    }
  }

  // 주제는 맞지만 저장된 근거가 없는 경우 — 임의로 만들어내지 않는다
  if (facts.length === 0) {
    return {
      status: 'no_evidence',
      text: '아직 우리 반에 등록된 정보가 없어서 알려드릴 수 없어요. 선생님이 등록하시면 확인할 수 있습니다.',
      sources: [],
      mascot: pickMascot(topics),
    }
  }

  return {
    status: 'answered',
    text: facts.join('\n'),
    sources,
    mascot: pickMascot(topics),
  }
}

/**
 * AI 가 "12월 25일"을 작년 날짜로 적어 오는 일이 있다. 연도를 말하지 않은 날짜가
 * 이미 지난 날이면 다가오는 같은 날로 옮긴다. (지난 날짜로 과제를 내는 일은 없다)
 */
function fixPastYear(action: ChatAction | null): ChatAction | null {
  if (!action || !('date' in action) || !action.date) return action

  const today = getTodayIso()
  if (action.date >= today) return action

  const monthDay = action.date.slice(4)
  const year = Number(today.slice(0, 4))
  const thisYear = `${year}${monthDay}`
  return { ...action, date: thisYear >= today ? thisYear : `${year + 1}${monthDay}` }
}

/** AI 가 잠깐 바쁘다고 거절할 때 다시 불러 보는 횟수와 간격 */
const RETRY_DELAYS_MS = [700, 1500]

/** 다시 불러 볼 만한 실패인지 — AI 쪽 일시 오류(502·500)와 네트워크 오류만 그렇다. */
function isTransient(error: unknown): boolean {
  const status = (error as { context?: { status?: number } } | null)?.context?.status
  return status === undefined || status === 502 || status === 500
}

/**
 * AI 호출 (Edge Function 'chat'). 끝내 실패하면 null 을 돌려 규칙 기반 답변으로 넘긴다.
 * 무료 AI 는 붐빌 때 한 번씩 거절하므로 잠깐 쉬었다가 두 번까지 다시 부른다.
 */
async function generate(
  question: string,
  facts: string[],
  role: UserRole | null,
  history: ChatMessage[],
): Promise<{ reply: string; action: ChatAction | null } | null> {
  for (let attempt = 0; ; attempt += 1) {
    let transient = true
    try {
      const { data, error } = await supabase.functions.invoke<{
        reply?: string
        action?: ChatAction | null
      }>('chat', {
        body: {
          question,
          role: role ?? 'student',
          facts,
          today: getTodayIso(),
          history: history.map((message) => ({ role: message.role, text: message.text })),
        },
      })

      if (!error && data?.reply) return { reply: data.reply, action: data.action ?? null }
      transient = isTransient(error)
    } catch {
      // 네트워크 오류 — 아래에서 다시 시도한다
    }

    const delay = RETRY_DELAYS_MS[attempt]
    // 키 없음·로그인 만료처럼 다시 불러도 같은 실패는 바로 규칙 기반으로 넘긴다
    if (!transient || delay === undefined) return null
    await new Promise((resolve) => setTimeout(resolve, delay))
  }
}
