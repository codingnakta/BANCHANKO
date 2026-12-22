/**
 * AI 요약 (Deno / Supabase Edge Function) — OpenAI 호환 AI (기본 Gemini). (F-NXPULH)
 *
 * 두 가지를 만든다.
 *   kind: 'notice'  공지·가정통신문 원문을 두세 줄로 줄인다.
 *   kind: 'today'   오늘·임박한 학급 데이터를 한두 문장으로 묶어 말해 준다.
 *
 * 배포:
 *   npx supabase functions deploy summarize
 *   (LLM_API_KEY 는 chat 함수와 같은 시크릿을 쓴다)
 *
 * 규칙
 *  - 받은 원문·근거에 있는 것만 쓴다. 준비물·날짜·과제를 지어내지 않는다.
 *  - 이 함수는 DB 를 읽지도 쓰지도 않는다. 원본 글은 그대로다.
 */

/**
 * 어느 AI 를 부를지는 시크릿으로 정한다. OpenAI 호환(chat completions) 주소면 무엇이든 된다.
 *   LLM_API_KEY   키 (필수. 없으면 예전 UPSTAGE_API_KEY 를 쓴다)
 *   LLM_API_URL   주소 (기본: 구글 Gemini)
 *   LLM_MODEL     모델 이름
 * 예) Groq: LLM_API_URL=https://api.groq.com/openai/v1/chat/completions
 */
const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions'
const GEMINI_MODEL = 'gemini-flash-latest'
const UPSTAGE_URL = 'https://api.upstage.ai/v1/chat/completions'
const UPSTAGE_MODEL = 'solar-pro2'

function resolveProvider(): { url: string; key: string; model: string } | null {
  const key = Deno.env.get('LLM_API_KEY')
  if (key) {
    return {
      url: Deno.env.get('LLM_API_URL') ?? GEMINI_URL,
      key,
      model: Deno.env.get('LLM_MODEL') ?? GEMINI_MODEL,
    }
  }
  const upstage = Deno.env.get('UPSTAGE_API_KEY')
  if (upstage) {
    return { url: UPSTAGE_URL, key: upstage, model: Deno.env.get('UPSTAGE_MODEL') ?? UPSTAGE_MODEL }
  }
  return null
}

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

/** 지나치게 긴 원문은 앞부분만 본다 */
const BODY_LIMIT = 4000
const FACT_LIMIT = 30

interface SummarizeRequest {
  kind?: 'notice' | 'today'
  title?: string
  body?: string
  today?: string
  facts?: string[]
  /** 'teacher' 면 학급 상황을 담임에게 보고하는 말투로 쓴다 */
  audience?: 'student' | 'teacher'
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  })
}

const COMMON_RULES = [
  '주어진 내용에 있는 것만 쓴다. 없는 준비물·날짜·장소·과제를 지어내지 않는다.',
  '한국어 존댓말(~해요)로 쓴다. 인사말·맺음말·제목은 붙이지 않는다.',
  '꾸미는 기호나 마크다운 없이 본문만 출력한다.',
]

function noticePrompt(title: string, body: string): { system: string; user: string } {
  return {
    system: [
      '너는 학급 앱 "반창고"에서 선생님이 올린 안내문을 학생이 빨리 읽도록 줄여 주는 도우미다.',
      '아래 안내문을 두세 문장으로 요약한다. 언제·무엇을·어떻게 해야 하는지를 먼저 쓴다.',
      '날짜·시간·준비물·제출 방법은 원문에 적힌 그대로 옮긴다.',
      ...COMMON_RULES,
    ].join('\n'),
    user: `제목: ${title}\n\n${body}`,
  }
}

function todayPrompt(
  today: string,
  facts: string[],
  audience: 'student' | 'teacher',
): { system: string; user: string } {
  if (audience === 'teacher') {
    return {
      system: [
        '너는 학급 앱 "반창고"의 도우미다. 담임 선생님에게 오늘 우리 반 상황을 두 문장 안쪽으로 알려 준다.',
        `오늘은 ${today} 이다.`,
        '아래 [학급 정보]에서 출결 상황을 먼저, 그다음 오늘 마감·일정, 곧 다가오는 것 순서로 말한다.',
        '학생이 할 일을 지시하는 말투가 아니라, 선생님이 반을 한눈에 파악하도록 보고하는 말투로 쓴다.',
        '항목을 그대로 나열하지 말고 자연스러운 말로 묶는다. 120자 안쪽으로 쓴다.',
        ...COMMON_RULES,
      ].join('\n'),
      user: `[학급 정보]\n${facts.map((fact) => `- ${fact}`).join('\n')}`,
    }
  }

  return {
    system: [
      '너는 학급 앱 "반창고"의 도우미다. 오늘 챙길 것을 한두 문장으로 짧게 말해 준다.',
      `오늘은 ${today} 이다.`,
      '아래 [학급 정보]에서 오늘 해야 하는 것을 먼저, 그다음 곧 다가오는 것을 말한다.',
      '항목을 그대로 나열하지 말고 자연스러운 말로 묶는다. 80자 안쪽으로 쓴다.',
      ...COMMON_RULES,
    ].join('\n'),
    user: `[학급 정보]\n${facts.map((fact) => `- ${fact}`).join('\n')}`,
  }
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS })
  }
  if (request.method !== 'POST') {
    return json({ error: 'POST 만 받습니다.' }, 405)
  }

  const provider = resolveProvider()
  if (!provider) {
    // 키가 없으면 앱은 요약 없이 원문만 보여준다
    return json({ error: 'LLM_API_KEY 가 설정되지 않았습니다.' }, 503)
  }

  let payload: SummarizeRequest
  try {
    payload = await request.json()
  } catch {
    return json({ error: '요청 형식이 올바르지 않습니다.' }, 400)
  }

  let prompt: { system: string; user: string }

  if (payload.kind === 'notice') {
    const title = (payload.title ?? '').trim()
    const body = (payload.body ?? '').trim().slice(0, BODY_LIMIT)
    if (!body) return json({ error: '요약할 내용이 없습니다.' }, 400)
    prompt = noticePrompt(title, body)
  } else if (payload.kind === 'today') {
    const facts = (Array.isArray(payload.facts) ? payload.facts : [])
      .map((fact) => String(fact ?? '').trim().slice(0, 300))
      .filter(Boolean)
      .slice(0, FACT_LIMIT)
    // 근거가 없으면 만들지 않는다
    if (facts.length === 0) return json({ summary: '' })
    const today = /^\d{4}-\d{2}-\d{2}$/.test(payload.today ?? '')
      ? payload.today!
      : new Date().toISOString().slice(0, 10)
    prompt = todayPrompt(today, facts, payload.audience === 'teacher' ? 'teacher' : 'student')
  } else {
    return json({ error: '알 수 없는 kind 입니다.' }, 400)
  }

  try {
    const response = await fetch(provider.url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${provider.key}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: provider.model,
        temperature: 0.2,
        messages: [
          { role: 'system', content: prompt.system },
          { role: 'user', content: prompt.user },
        ],
      }),
    })

    if (!response.ok) {
      const detail = await response.text()
      console.error('[summarize] AI 호출 실패', response.status, detail)
      return json({ error: '요약을 만들지 못했습니다.' }, 502)
    }

    const data = await response.json()
    const content = data?.choices?.[0]?.message?.content
    if (typeof content !== 'string') {
      return json({ error: '요약이 비어 있습니다.' }, 502)
    }

    return json({ summary: content.trim() })
  } catch (error) {
    console.error('[summarize] 오류', error)
    return json({ error: '요약을 만들지 못했습니다.' }, 500)
  }
})
