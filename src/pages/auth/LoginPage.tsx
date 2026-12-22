import { useState } from 'react'
import { Navigate } from 'react-router'
import { BanchankoLogo } from '@/features/auth/components/BanchankoLogo'
import { GoogleButton } from '@/features/auth/components/GoogleButton'
import { useAuth } from '@/features/auth/hooks/useCurrentUser'
import { TermsLink } from '@/features/legal'
import { ROUTES } from '@/constants'
import { supabase } from '@/lib/supabase'

/**
 * 체험 계정 로그인을 보여줄지. 배포 환경 변수 VITE_DEMO_LOGIN=true 일 때만 켜진다.
 * 계정은 supabase/scripts/seed-demo.sql 로 만든 더미 데이터 전용이다.
 */
const DEMO_LOGIN = import.meta.env.VITE_DEMO_LOGIN === 'true'

const DEMO_ACCOUNTS = [
  { label: '선생님으로 둘러보기', email: 'teacher@demo.invalid' },
  { label: '학생으로 둘러보기', email: 'student@demo.invalid' },
]

/** 로그인 화면 (F-UBHBGS). 구글 OAuth 하나만 제공한다. (체험 계정은 설정으로 켰을 때만) */
export function LoginPage() {
  const { session, isLoading } = useAuth()
  const [error, setError] = useState<string | null>(null)
  const [isStarting, setIsStarting] = useState(false)
  const [demoPassword, setDemoPassword] = useState('')

  async function startDemoLogin(email: string) {
    setError(null)
    setIsStarting(true)
    const { error: demoError } = await supabase.auth.signInWithPassword({
      email,
      password: demoPassword,
    })
    if (demoError) {
      setError('체험 계정으로 들어가지 못했어요. 비밀번호를 확인해주세요.')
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
        <GoogleButton onClick={startGoogleLogin} disabled={isStarting} />
        {DEMO_LOGIN && (
          <div className="mt-4 rounded-xl border border-ink-200 p-3">
            <p className="mb-2 text-xs font-medium text-ink-500">체험 계정 (더미 데이터)</p>
            <input
              type="password"
              value={demoPassword}
              onChange={(e) => setDemoPassword(e.target.value)}
              placeholder="체험 비밀번호"
              aria-label="체험 비밀번호"
              autoComplete="off"
              className="mb-2 w-full rounded-lg border border-ink-200 px-3 py-2 text-sm text-ink-900 placeholder:text-ink-400 focus:outline-2 focus:outline-brand-500"
            />
            <div className="flex gap-2">
              {DEMO_ACCOUNTS.map((account) => (
                <button
                  key={account.email}
                  type="button"
                  onClick={() => void startDemoLogin(account.email)}
                  disabled={isStarting || !demoPassword}
                  className="flex-1 rounded-lg bg-ink-100 px-2 py-2 text-sm font-medium text-ink-800 transition-colors hover:bg-ink-200 disabled:opacity-50"
                >
                  {account.label}
                </button>
              ))}
            </div>
          </div>
        )}
        {error && (
          <p role="alert" className="mt-3 text-center text-sm text-danger">
            {error}
          </p>
        )}
        <p className="mt-5 text-center text-xs leading-relaxed text-ink-500">
          로그인하면 <TermsLink className="font-medium text-brand-600 underline underline-offset-2" />
          과 개인정보 처리방침에
          <br />
          동의한 것으로 간주합니다.
        </p>
      </div>
    </main>
  )
}
