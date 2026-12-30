import type { ReactNode } from 'react'
import { DialogContent } from './dialog'
export {
  Dialog as Sheet,
  DialogTitle as SheetTitle,
  DialogDescription as SheetDescription,
  DialogClose as SheetClose,
} from './dialog'
export function SheetContent({ children }: { children: ReactNode }) {
  return <DialogContent className="sheet">{children}</DialogContent>
}
