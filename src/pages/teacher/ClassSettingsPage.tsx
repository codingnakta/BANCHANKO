import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, X } from 'lucide-react'
import { TeacherPageShell } from '@/components/layout'
import { Button, Card, Field, Input, Spinner } from '@/components/ui'
import { ConfirmDeleteDialog, endSchoolYear } from '@/features/account'
import { useAuth, useCurrentUser } from '@/features/auth/hooks/useCurrentUser'
import { invalidateClassroomViews } from '@/lib/invalidate'
import { myClassroomKeys } from '@/features/classroom/api/myClassroom'
import {
  emptyDutyPlan,
  fetchDuties,
  saveClassroomBasics,
  saveDuties,
  settingsKeys,
  toDutyPlan,
  type DutyPlan,
} from '@/features/teacher/api/settings'
import { DutyEditor } from '@/features/teacher/components/DutyEditor'
import { useMyClassroomRow } from '@/features/teacher/hooks/useMyClassroomRow'

/** 학급 기본 정보 — 학급명, 학급 규칙, 청소 당번 (F-RONORQ). */
export function ClassSettingsPage() {
  const user = useCurrentUser()
  const classroomId = user?.classroomId ?? ''
  const queryClient = useQueryClient()

  const { data: classroom, isPending } = useMyClassroomRow()
  const { data: savedDuties } = useQuery({
    queryKey: settingsKeys.duties(classroomId),
    queryFn: () => fetchDuties(classroomId),
    enabled: Boolean(classroomId),
  })

  const [name, setName] = useState('')
  const [rules, setRules] = useState<string[]>([])
  const [duties, setDuties] = useState<DutyPlan>(emptyDutyPlan)
  const [saved, setSaved] = useState(false)

  const { refresh } = useAuth()
  const [ending, setEnding] = useState(false)

  async function endYear() {
    await endSchoolYear()
    queryClient.clear()
    // 학급이 없어졌으니 프로필을 다시 읽는다. 가드가 학급 만들기 화면으로 보낸다.
    await refresh()
  }

  // 서버 값이 도착하면 폼을 한 번만 채운다 (이후 교사의 입력이 이긴다)
  const [loadedClassroom, setLoadedClassroom] = useState<typeof classroom>(undefined)
  if (classroom && classroom !== loadedClassroom) {
    setLoadedClassroom(classroom)
    setName(classroom.name)
    setRules(classroom.rules.length > 0 ? classroom.rules : [''])
  }

  const [loadedDuties, setLoadedDuties] = useState<typeof savedDuties>(undefined)
  if (savedDuties && savedDuties !== loadedDuties) {
    setLoadedDuties(savedDuties)
    setDuties(toDutyPlan(savedDuties))
  }

  const mutation = useMutation({
    mutationFn: async () => {
      await saveClassroomBasics(classroomId, { name, rules })
      await saveDuties(classroomId, duties)
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: myClassroomKeys.all })
      await queryClient.invalidateQueries({ queryKey: settingsKeys.duties(classroomId) })
      await invalidateClassroomViews(queryClient)
      setSaved(true)
      setTimeout(() => setSaved(false), 2000)
    },
  })

  if (isPending || !classroom) {
    return (
      <div className="flex justify-center py-24">
        <Spinner />
      </div>
    )
  }

  return (
    <TeacherPageShell
      title="학급 기본 정보"
      action={
        <Button size="md" onClick={() => mutation.mutate()} disabled={mutation.isPending}>
          {mutation.isPending && <Spinner className="size-4" />}
          {saved ? '저장됨' : '저장'}
        </Button>
      }
    >
      <div className="flex flex-col gap-5">
        <Card className="p-5">
          <Field label="학급 이름" htmlFor="className">
            <Input id="className" value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          {classroom.school_name && (
            <p className="mt-3 text-sm text-ink-500">
              {classroom.school_name} · {classroom.grade}학년 {classroom.class_no}반
            </p>
          )}
        </Card>

        {/* 학급 규칙 */}
        <Card className="p-5">
          <h2 className="mb-3 text-base font-semibold text-ink-900">학급 규칙</h2>
          <div className="flex flex-col gap-2">
            {rules.map((rule, index) => (
              <div key={index} className="flex gap-2">
                <Input
                  value={rule}
                  onChange={(e) => {
                    const next = [...rules]
                    next[index] = e.target.value
                    setRules(next)
                  }}
                  placeholder="예: 수업 시작 전까지 자리에 앉기"
                />
                <button
                  type="button"
                  onClick={() => setRules(rules.filter((_, i) => i !== index))}
                  aria-label={`${index + 1}번째 규칙 삭제`}
                  className="shrink-0 rounded-full p-2 text-ink-400 hover:bg-ink-100"
                >
                  <X className="size-4" />
                </button>
              </div>
            ))}
          </div>
          <Button
            variant="ghost"
            size="md"
            className="mt-2"
            onClick={() => setRules([...rules, ''])}
          >
            <Plus className="size-4" />
            규칙 추가
          </Button>
        </Card>

        {/* 청소 당번 */}
        <Card className="p-5">
          <h2 className="mb-3 text-base font-semibold text-ink-900">청소 당번</h2>
          <DutyEditor plan={duties} onChange={setDuties} />
        </Card>

        {mutation.error && (
          <p role="alert" className="text-center text-sm text-danger">
            {mutation.error instanceof Error ? mutation.error.message : '저장하지 못했어요.'}
          </p>
        )}

        {/* 학년도 종료 — 약관 제21조의 일괄 삭제 */}
        <Card className="p-5">
          <h2 className="text-base font-semibold text-ink-900">학년도 종료</h2>
          <p className="mt-1.5 text-sm leading-relaxed text-ink-500">
            학년도가 끝나면 학급과 학급 데이터를 모두 지워요. 다음 학년도로 넘기지 않아요.
            선생님 계정은 남아서 새 학급을 다시 만들 수 있어요.
          </p>
          <Button variant="danger" size="md" className="mt-4" onClick={() => setEnding(true)}>
            학급 데이터 모두 삭제
          </Button>
        </Card>
      </div>

      {ending && (
        <ConfirmDeleteDialog
          title="학년도 종료"
          confirmWord={classroom.name}
          actionLabel="모두 삭제"
          onConfirm={endYear}
          onClose={() => setEnding(false)}
        >
          <p>
            <b className="text-ink-900">{classroom.name}</b> 학급을 통째로 지워요.
          </p>
          <ul className="list-disc pl-5">
            <li>학생 명단과 연락처, 1인1역</li>
            <li>공지·과제·일정, 청소당번, 시간표, 학급규칙</li>
            <li>출결 기록과 변경 이력</li>
            <li>이 학급 학생들의 계정과 각자 적어 둔 내 할일</li>
          </ul>
          <p>출결 등 공식 기록은 나이스에 남아 있어요. 필요한 내용은 먼저 옮겨 적어 주세요.</p>
        </ConfirmDeleteDialog>
      )}
    </TeacherPageShell>
  )
}
