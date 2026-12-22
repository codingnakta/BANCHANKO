import { supabase } from '@/lib/supabase'

/**
 * 회원 탈퇴 (약관 제19조).
 *
 * 교사가 탈퇴하면 학급과 학급 데이터 전체, 소속 학생 계정까지 함께 지워진다.
 * 학생은 본인 계정과 본인 기록만 지워진다. 되돌릴 수 없다.
 */
export async function deleteMyAccount(): Promise<void> {
  const { error } = await supabase.rpc('delete_my_account')
  if (error) throw new Error(`탈퇴하지 못했어요. (${error.message})`)

  // 계정이 이미 지워져 서버에 알릴 세션이 없다. 이 기기의 로그인만 지운다.
  await supabase.auth.signOut({ scope: 'local' })
}

/**
 * 학년도 종료 — 학급과 학급 데이터 전체를 지운다 (약관 제21조).
 * 교사 계정은 남아 새 학급을 다시 만들 수 있다. 되돌릴 수 없다.
 */
export async function endSchoolYear(): Promise<void> {
  const { error } = await supabase.rpc('end_school_year')
  if (error) throw new Error(`학급을 삭제하지 못했어요. (${error.message})`)
}
