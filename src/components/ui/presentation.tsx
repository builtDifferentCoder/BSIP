import type { ComponentPropsWithoutRef, ReactNode } from 'react';
import { CircleAlert, CircleCheck, Info, TriangleAlert } from 'lucide-react';
import { formatMoney } from '@/config/site';

export function Panel({ className, ...props }: ComponentPropsWithoutRef<'div'>) {
  return <div {...props} className={['panel', className].filter(Boolean).join(' ')} />;
}

const noticeIcons = { info: Info, success: CircleCheck, warning: TriangleAlert, danger: CircleAlert };

export function Notice({
  tone = 'info', heading, children, live = false,
}: {
  tone?: keyof typeof noticeIcons;
  heading?: ReactNode;
  children?: ReactNode;
  live?: boolean;
}) {
  const Icon = noticeIcons[tone];
  return (
    <div className={`notice notice--${tone}`} role={live ? 'status' : undefined}>
      <Icon size={18} strokeWidth={1.75} aria-hidden="true" />
      <div>
        {heading && <p className="notice-heading">{heading}</p>}
        {children}
      </div>
    </div>
  );
}

export function Mono({ className, ...props }: ComponentPropsWithoutRef<'span'>) {
  return <span {...props} className={['mono', className].filter(Boolean).join(' ')} />;
}

export function Money({ amount, ...props }: ComponentPropsWithoutRef<'span'> & { amount: number }) {
  return <Mono {...props}>{formatMoney(amount)}</Mono>;
}

type RowColumn = { key: string; label: ReactNode };
type Row = { key: string; cells: Record<string, ReactNode> };

export function RowCards({ caption, columns, rows }: {
  caption: string;
  columns: readonly RowColumn[];
  rows: readonly Row[];
}) {
  return (
    <table className="row-cards" role="table">
      <caption className="sr-only">{caption}</caption>
      <thead role="rowgroup">
        <tr role="row">{columns.map((column) => <th key={column.key} role="columnheader" scope="col">{column.label}</th>)}</tr>
      </thead>
      <tbody role="rowgroup">
        {rows.map((row) => (
          <tr key={row.key} role="row">
            {columns.map((column) => (
              <td key={column.key} role="cell">
                <span className="row-card-label" aria-hidden="true">{column.label}</span>
                {row.cells[column.key]}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
