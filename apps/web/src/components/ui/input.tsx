import { useState, type ComponentProps } from 'react'
import { cn } from '@/lib/utils'
export function Input({ className, ...props }: ComponentProps<'input'>) {
  return <input className={cn('field', className)} {...props} />
}
export function Password({
  label = '密码',
  name = 'password',
  autoComplete = 'current-password',
  ...props
}: ComponentProps<'input'> & { label?: string }) {
  const [visible, toggle] = useState(false)
  return (
    <div className="relative">
      <label className="field-label">
        {label}
        <Input
          type={visible ? 'text' : 'password'}
          name={name}
          autoComplete={autoComplete}
          required
          maxLength={512}
          className="pr-18"
          {...props}
        />
      </label>
      <button
        type="button"
        className="eye"
        aria-pressed={visible}
        disabled={props.disabled}
        onClick={() => toggle(!visible)}
      >
        {visible ? '隐藏' : '显示'}
      </button>
    </div>
  )
}
