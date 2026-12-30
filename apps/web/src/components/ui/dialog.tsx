import * as D from '@radix-ui/react-dialog'
import type { ReactNode } from 'react'
export const Dialog = D.Root
export const DialogTrigger = D.Trigger
export const DialogClose = D.Close
export const DialogTitle = D.Title
export const DialogDescription = D.Description
export function DialogContent({
  children,
  className = 'modal',
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <D.Portal>
      <D.Overlay className="overlay" />
      <D.Content className={className}>{children}</D.Content>
    </D.Portal>
  )
}
