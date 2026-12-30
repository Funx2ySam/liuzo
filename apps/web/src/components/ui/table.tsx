import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'
export function Table({ className, ...props }: ComponentProps<'table'>) {
  return (
    <div className="max-w-full overflow-auto">
      <table className={cn('data-table', className)} {...props} />
    </div>
  )
}
export const TableHeader = (props: ComponentProps<'thead'>) => <thead {...props} />
export const TableBody = (props: ComponentProps<'tbody'>) => <tbody {...props} />
export const TableRow = (props: ComponentProps<'tr'>) => <tr {...props} />
export const TableHead = (props: ComponentProps<'th'>) => <th scope="col" {...props} />
export const TableCell = (props: ComponentProps<'td'>) => <td {...props} />
