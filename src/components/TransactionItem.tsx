import { useLedgerStore } from '@/store/useLedgerStore';
import type { Transaction } from '@/domain/models';
import { formatCents } from '@/domain/money';
import { CategoryIcon } from './CategoryIcon';
import { cn } from '@/lib/utils';

interface TransactionItemProps {
  tx: Transaction;
  onClick?: (tx: Transaction) => void;
  showDate?: boolean;
}

export function TransactionItem({ tx, onClick, showDate = false }: TransactionItemProps) {
  const category = useLedgerStore((s) => s.categories.find((c) => c.id === tx.categoryId));
  const account = useLedgerStore((s) => s.accounts.find((a) => a.id === tx.accountId));

  const isIncome = tx.direction === 'income';
  const isNeutral = tx.direction === 'neutral' || tx.direction === 'transfer';
  const title = tx.counterparty || category?.name || '未命名交易';
  const subtitle = [category?.name, showDate ? tx.occurredAt.slice(5, 16) : tx.occurredAt.slice(11, 16), account?.name]
    .filter(Boolean)
    .join(' · ');

  return (
    <button
      type="button"
      onClick={() => onClick?.(tx)}
      className="flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left transition active:bg-surface"
    >
      <CategoryIcon category={category} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{title}</p>
        <p className="truncate text-[11px] text-muted">{subtitle}</p>
      </div>
      <div className="shrink-0 text-right">
        <p
          className={cn(
            'tabular text-sm font-semibold',
            isNeutral ? 'text-muted' : isIncome ? 'text-success' : 'text-foreground',
          )}
        >
          {isNeutral ? '' : isIncome ? '+' : '-'}
          {formatCents(tx.amountCents)}
        </p>
        {tx.tags.includes('模拟数据') && <p className="text-[10px] text-warning">模拟数据</p>}
      </div>
    </button>
  );
}
