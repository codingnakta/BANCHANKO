/**
 * 교시별 수업 시각 — 시간표에서 '지금 교시'를 가려내는 데 쓴다.
 *
 * 나이스는 교시 번호만 주고 시각은 주지 않는다. 학교마다 조금씩 달라
 * 여기 값은 흔한 일과표를 기본으로 잡은 것이다. 학교 일과표와 다르면
 * 이 표만 고치면 된다. (쉬는 시간·점심에는 어느 교시도 강조하지 않는다)
 */
export interface PeriodTime {
  period: number
  /** 'HH:mm' */
  start: string
  end: string
}

/** 중학교 — 45분 수업 */
const MIDDLE: PeriodTime[] = [
  { period: 1, start: '08:50', end: '09:35' },
  { period: 2, start: '09:45', end: '10:30' },
  { period: 3, start: '10:40', end: '11:25' },
  { period: 4, start: '11:35', end: '12:20' },
  { period: 5, start: '13:20', end: '14:05' },
  { period: 6, start: '14:15', end: '15:00' },
  { period: 7, start: '15:10', end: '15:55' },
]

/** 고등학교 — 50분 수업 */
const HIGH: PeriodTime[] = [
  { period: 1, start: '08:40', end: '09:30' },
  { period: 2, start: '09:40', end: '10:30' },
  { period: 3, start: '10:40', end: '11:30' },
  { period: 4, start: '11:40', end: '12:30' },
  { period: 5, start: '13:30', end: '14:20' },
  { period: 6, start: '14:30', end: '15:20' },
  { period: 7, start: '15:30', end: '16:20' },
]

export const PERIOD_TIMES: Record<'middle' | 'high', PeriodTime[]> = {
  middle: MIDDLE,
  high: HIGH,
}

/** 그 시각에 진행 중인 교시. 수업 중이 아니면 undefined. */
export function periodAt(now: Date, level: 'middle' | 'high' | null | undefined): number | undefined {
  const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
  return PERIOD_TIMES[level ?? 'high'].find((time) => time.start <= hhmm && hhmm < time.end)?.period
}
