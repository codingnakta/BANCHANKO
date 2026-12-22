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
