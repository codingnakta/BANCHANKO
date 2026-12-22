/**
 * 체험 계정 — 누구나 눌러서 더미 학급(supabase/scripts/seed-demo.sql)을 둘러본다.
 * 비밀번호는 공개된 값이다. 이 계정에는 지어낸 데이터만 있고, 탈퇴·학년도 종료는 DB 가 막는다.
 */
export const DEMO_PASSWORD = 'mirim-10e4c684'

export const DEMO_ACCOUNTS = [
  { role: 'teacher', label: '선생님으로 둘러보기', email: 'teacher@demo.invalid' },
  { role: 'student', label: '학생으로 둘러보기', email: 'student@demo.invalid' },
] as const

export function isDemoEmail(email: string | undefined | null): boolean {
  return DEMO_ACCOUNTS.some((account) => account.email === email)
}

/**
 * 체험 계정은 관람객 모두가 같은 계정으로 들어온다. 챗봇 대화와 공지 읽음을 DB 에 쓰면
 * 서로의 기록이 섞이므로, 이 둘은 각자의 브라우저에만 남긴다.
 */
export async function isDemoSession(): Promise<boolean> {
  const { supabase } = await import('@/lib/supabase')
  const { data } = await supabase.auth.getSession()
  return isDemoEmail(data.session?.user.email)
}

/** 브라우저 저장소에서 읽는다. 막혀 있거나 깨졌으면 기본값. */
export function readLocal<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

export function writeLocal(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // 저장 공간이 막혀 있으면 이번 화면에서만 유지된다
  }
}
