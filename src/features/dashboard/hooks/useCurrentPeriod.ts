import { useEffect, useState } from 'react'
import { periodAt } from '@/constants/periods'
import { getNow } from '@/lib/date'

/**
 * 지금 진행 중인 교시. 화면을 켜 둔 채로 교시가 넘어가도 따라가도록
 * 30초마다 다시 본다.
 */
export function useCurrentPeriod(level: 'middle' | 'high' | null | undefined): number | undefined {
  const [period, setPeriod] = useState(() => periodAt(getNow(), level))

  useEffect(() => {
    const update = () => setPeriod(periodAt(getNow(), level))
    update()
    const timer = window.setInterval(update, 30_000)
    return () => window.clearInterval(timer)
  }, [level])

  return period
}
