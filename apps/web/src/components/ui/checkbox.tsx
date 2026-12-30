import * as Primitive from '@radix-ui/react-checkbox'
import type { ComponentProps } from 'react'
import { Check } from 'lucide-react'
export function Checkbox(props: ComponentProps<typeof Primitive.Root>) {
  return (
    <Primitive.Root className="check" {...props}>
      <Primitive.Indicator>
        <Check size={15} strokeWidth={3} />
      </Primitive.Indicator>
    </Primitive.Root>
  )
}
