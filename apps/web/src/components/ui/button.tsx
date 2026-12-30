import type { ComponentProps } from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'
const variants = cva('btn', {
  variants: {
    variant: { primary: 'primary', secondary: 'secondary', ghost: 'ghost', danger: 'danger' },
    size: { lg: 'btn-lg', md: 'btn-md', sm: 'btn-sm', icon: 'btn-icon' },
  },
  defaultVariants: { variant: 'secondary', size: 'md' },
})
export function Button({
  asChild,
  variant,
  size,
  className,
  type,
  ...props
}: ComponentProps<'button'> & VariantProps<typeof variants> & { asChild?: boolean }) {
  const Component = asChild ? Slot : 'button'
  return (
    <Component
      {...(!asChild && { type: type ?? 'button' })}
      className={cn(variants({ variant, size }), className)}
      {...props}
    />
  )
}
