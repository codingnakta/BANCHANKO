import { useState } from 'react'
import type { ReactNode } from 'react'
import { Button, Input, Modal, Spinner } from '@/components/ui'

interface ConfirmDeleteDialogProps {
  title: string
  /** 무엇이 지워지는지 설명 */
  children: ReactNode
  /** 이 말을 그대로 적어야 버튼이 켜진다. 실수로 누르는 것을 막는다. */
  confirmWord: string
  actionLabel: string
  onConfirm: () => Promise<void>
  onClose: () => void
}

/** 되돌릴 수 없는 삭제를 한 번 더 확인하는 팝업. */
export function ConfirmDeleteDialog({
  title,
  children,
  confirmWord,
  actionLabel,
  onConfirm,
  onClose,
}: ConfirmDeleteDialogProps) {
  const [typed, setTyped] = useState('')
  const [working, setWorking] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function run() {
    setWorking(true)
    setError(null)
    try {
      await onConfirm()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '삭제하지 못했어요.')
      setWorking(false)
    }
  }

  return (
    <Modal title={title} onClose={working ? () => {} : onClose}>
      <div className="flex flex-col gap-3 text-sm leading-relaxed text-ink-700">{children}</div>

      <p className="mt-4 text-sm font-medium text-danger">지운 뒤에는 되살릴 수 없어요.</p>

      <label htmlFor="confirmWord" className="mt-4 mb-1.5 block text-xs text-ink-500">
        계속하려면 아래 칸에 <b className="text-ink-900">{confirmWord}</b> 라고 적어 주세요.
      </label>
      <Input
        id="confirmWord"
        value={typed}
        onChange={(event) => setTyped(event.target.value)}
        placeholder={confirmWord}
        autoComplete="off"
      />

      {error && (
        <p role="alert" className="mt-3 text-sm text-danger">
          {error}
        </p>
      )}

      <div className="mt-4 flex gap-2">
        <Button
          variant="danger"
          className="flex-1"
          onClick={() => void run()}
          disabled={typed.trim() !== confirmWord || working}
        >
          {working && <Spinner className="size-4" />}
          {actionLabel}
        </Button>
        <Button variant="ghost" onClick={onClose} disabled={working}>
          취소
        </Button>
      </div>
    </Modal>
  )
}
