import * as S from '@radix-ui/react-select'
import { Check, ChevronDown } from 'lucide-react'
export function Select({
  value,
  options,
  label,
  disabled,
  onChange,
}: {
  value: string
  options: Record<string, string>
  label: string
  disabled?: boolean
  onChange: (v: string) => void
}) {
  return (
    <S.Root value={value} onValueChange={onChange} disabled={disabled}>
      <S.Trigger aria-label={label} className="field flex items-center justify-between">
        <S.Value />
        <S.Icon>
          <ChevronDown size={18} />
        </S.Icon>
      </S.Trigger>
      <S.Portal>
        <S.Content position="popper" sideOffset={6} className="select-menu">
          <S.Viewport>
            {Object.entries(options).map(([v, text]) => (
              <S.Item className="select-option" value={v} key={v}>
                <S.ItemText>{text}</S.ItemText>
                <S.ItemIndicator>
                  <Check size={16} />
                </S.ItemIndicator>
              </S.Item>
            ))}
          </S.Viewport>
        </S.Content>
      </S.Portal>
    </S.Root>
  )
}
