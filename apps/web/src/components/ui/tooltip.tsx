import * as T from '@radix-ui/react-tooltip'
import type { ReactElement } from 'react'
export function Tooltip({ label, children }: { label: string; children: ReactElement }) {
  return (
    <T.Provider delayDuration={350}>
      <T.Root>
        <T.Trigger asChild>{children}</T.Trigger>
        <T.Portal>
          <T.Content className="hint" sideOffset={8}>
            {label}
          </T.Content>
        </T.Portal>
      </T.Root>
    </T.Provider>
  )
}
