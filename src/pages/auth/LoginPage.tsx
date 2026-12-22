import { useState } from 'react'
import { Navigate } from 'react-router'
import { BanchankoLogo } from '@/features/auth/components/BanchankoLogo'
import { GoogleButton } from '@/features/auth/components/GoogleButton'
import { useAuth } from '@/features/auth/hooks/useCurrentUser'
import { TermsLink } from '@/features/legal'
import { ROUTES } from '@/constants'
import { supabase } from '@/lib/supabase'
import { cn } from '@/lib/utils'

/**
 * 체험 계정 — 누구나 눌러서 더미 학급(supabase/scripts/seed-demo.sql)을 둘러본다.
 * 비밀번호는 공개된 값이다. 이 계정에는 지어낸 데이터만 있고, 탈퇴·학년도 종료는 DB 가 막는다.
 */
/**
 * 구글 로그인을 보여줄지. 전시 기간에는 관람객의 실제 계정이 쌓이지 않게 숨겨 둔다.
 * 다시 켜려면 배포 환경 변수에 VITE_GOOGLE_LOGIN=true 를 넣고 다시 배포한다.
 */
const GOOGLE_LOGIN = import.meta.env.VITE_GOOGLE_LOGIN === 'true'

const DEMO_PASSWORD = 'mirim-10e4c684'

const DEMO_ACCOUNTS = [
  { label: '선생님으로 둘러보기', email: 'teacher@demo.invalid' },
  { label: '학생으로 둘러보기', email: 'student@demo.invalid' },
]

/** 로그인 화면 (F-UBHBGS). 구글 OAuth 하나만 제공한다. 그 아래에 체험 계정 둘러보기가 있다. */
export function LoginPage() {
  const { session, isLoading } = useAuth()
  const [error, setError] = useState<string | null>(null)
  const [isStarting, setIsStarting] = useState(false)

  async function startDemoLogin(email: string) {
    setError(null)
    setIsStarting(true)
    const { error: demoError } = await supabase.auth.signInWithPassword({
      email,
      password: DEMO_PASSWORD,
    })
    if (demoError) {
      setError('체험 계정으로 들어가지 못했어요. 잠시 후 다시 시도해주세요.')
    }
    setIsStarting(false)
  }

  // 이미 로그인한 상태로 /login 에 오면 홈으로 (가드가 역할·학급에 맞게 다시 보낸다)
  if (!isLoading && session) return <Navigate to={ROUTES.root} replace />

  async function startGoogleLogin() {
    setError(null)
    setIsStarting(true)

    const { error: oauthError } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}${ROUTES.root}` },
    })

    if (oauthError) {
      console.error('[auth] 구글 로그인 실패', oauthError)
      setError('로그인을 시작하지 못했어요. 잠시 후 다시 시도해주세요.')
      setIsStarting(false)
    }
    // 성공하면 구글로 이동하므로 여기로 돌아오지 않는다
  }

  return (
    <main className="safe-bottom [--safe-pb:9rem] flex min-h-dvh flex-col items-center justify-between bg-white px-6 pt-0">
      <div className="flex w-full flex-1 flex-col items-center justify-center">
        <BanchankoLogo className="text-brand-700" />
      </div>

      <div className="w-full max-w-sm">
        {GOOGLE_LOGIN && <GoogleButton onClick={startGoogleLogin} disabled={isStarting} />}
        <div className={cn('flex gap-2', GOOGLE_LOGIN && 'mt-3')}>
          {DEMO_ACCOUNTS.map((account) => (
            <button
              key={account.email}
              type="button"
              onClick={() => void startDemoLogin(account.email)}
              disabled={isStarting}
              className="flex-1 rounded-xl border border-ink-200 bg-white px-2 py-3 text-sm font-medium text-ink-700 transition-colors hover:bg-ink-50 disabled:opacity-50"
            >
              {account.label}
            </button>
          ))}
        </div>
        {error && (
          <p role="alert" className="mt-3 text-center text-sm text-danger">
            {error}
          </p>
        )}
        {GOOGLE_LOGIN ? (
          <p className="mt-5 text-center text-xs leading-relaxed text-ink-500">
            로그인하면 <TermsLink className="font-medium text-brand-600 underline underline-offset-2" />
            과 개인정보 처리방침에
            <br />
            동의한 것으로 간주합니다.
          </p>
        ) : (
          <p className="mt-5 text-center text-xs leading-relaxed text-ink-500">
            지어낸 학급 데이터로 둘러보는 체험 화면이에요.
          </p>
        )}
      </div>
    </main>
  )
}
