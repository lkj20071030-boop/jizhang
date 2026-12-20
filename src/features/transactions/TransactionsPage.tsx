import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus, Receipt, Search, SearchX } from 'lucide-react';
import type { Transaction } from '@/domain/models';
import { formatCents } from '@/domain/money';
import { formatDateLabel, formatWeekday } from '@/lib/datetime';
import { useLedgerStore } from '@/store/useLedgerStore';
import { useMonthSummary } from '@/store/selectors';
import { useUIStore } from '@/store/useUIStore';
import { TransactionItem } from '@/components/TransactionItem';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input, NativeSelect } from '@/components/ui/input';
import { EditTransactionSheet } from './EditTransactionSheet';

type DirectionFilter = 'all' | 'expense' | 'income' | 'transfer';

function currentMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function shiftMonth(month: string, delta: number): string {
  const [year, mon] = month.split('-').map(Number);
  const base = Number.isFinite(year) && Number.isFinite(mon) ? new Date(year, mon - 1, 1) : new Date();
  const next = new Date(base.getFullYear(), base.getMonth() + delta, 1);
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`;
}

function LoadingList() {
  return (
    <div className="mt-3 space-y-2" aria-hidden>
      {[0, 1, 2, 3, 4].map((index) => (
        <div key={index} className="h-14 animate-pulse rounded-xl border border-border bg-card" />
      ))}
    </div>
  );
}

export function TransactionsPage() {
  const transactions = useLedgerStore((s) => s.transactions);
  const accounts = useLedgerStore((s) => s.accounts);
  const status = useLedgerStore((s) => s.status);
  const error = useLedgerStore((s) => s.error);
  const reload = useLedgerStore((s) => s.reload);
  const openQuickEntry = useUIStore((s) => s.openQuickEntry);
  const summary = useMonthSummary();

  const [keyword, setKeyword] = useState('');
  const [accountFilter, setAccountFilter] = useState('all');
  const [directionFilter, setDirectionFilter] = useState<DirectionFilter>('all');
  const [month, setMonth] = useState(currentMonth);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);

  const visible = useMemo(() => {
    const trimmed = keyword.trim().toLowerCase();
    return transactions
      .filter((tx) => {
        if (month && tx.occurredAt.slice(0, 7) !== month) return false;
        if (directionFilter !== 'all' && tx.direction !== directionFilter) return false;
        if (
          accountFilter !== 'all' &&
          tx.accountId !== accountFilter &&
          tx.transferPeerAccountId !== accountFilter
        ) {
          return false;
        }
        if (trimmed) {
          const haystack = `${tx.counterparty ?? ''} ${tx.note ?? ''}`.toLowerCase();
          if (!haystack.includes(trimmed)) return false;
        }
        return true;
      })
      .sort((a, b) => (a.occurredAt < b.occurredAt ? 1 : a.occurredAt > b.occurredAt ? -1 : 0));
  }, [transactions, month, directionFilter, accountFilter, keyword]);

  const groups = useMemo(() => {
    const map = new Map<string, Transaction[]>();
    for (const tx of visible) {
      const day = tx.occurredAt.slice(0, 10);
      const rows = map.get(day);
      if (rows) rows.push(tx);
      else map.set(day, [tx]);
    }
    return [...map.entries()].map(([day, rows]) => ({
      day,
      rows,
      expenseCents: rows.reduce(
        (sum, tx) => (tx.direction === 'expense' ? sum + tx.amountCents : sum),
        0,
      ),
    }));
  }, [visible]);

  const filtersActive =
    keyword.trim() !== '' ||
    accountFilter !== 'all' ||
    directionFilter !== 'all' ||
    month !== currentMonth();

  function resetFilters() {
    setKeyword('');
    setAccountFilter('all');
    setDirectionFilter('all');
    setMonth(currentMonth());
  }

  return (
    <div>
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight lg:text-2xl">流水</h1>
          <p className="mt-0.5 text-xs text-muted">按时间倒序查看每一笔收支</p>
        </div>
        <Button size="sm" onClick={() => openQuickEntry()} className="shrink-0">
          <Plus className="h-4 w-4" />
          记一笔
        </Button>
      </header>

      <Card className="mt-4 overflow-hidden">
        <div className="grid grid-cols-3 divide-x divide-border">
          <div className="min-w-0 px-3 py-3 lg:px-4">
            <p className="truncate text-[11px] text-muted">本月支出</p>
            <p className="tabular mt-0.5 truncate text-[15px] font-semibold leading-6 text-danger lg:text-lg">
              ¥{formatCents(summary.expenseCents)}
            </p>
          </div>
          <div className="min-w-0 px-3 py-3 lg:px-4">
            <p className="truncate text-[11px] text-muted">本月收入</p>
            <p className="tabular mt-0.5 truncate text-[15px] font-semibold leading-6 text-success lg:text-lg">
              ¥{formatCents(summary.incomeCents)}
            </p>
          </div>
          <div className="min-w-0 px-3 py-3 lg:px-4">
            <p className="truncate text-[11px] text-muted">本月笔数</p>
            <p className="tabular mt-0.5 truncate text-[15px] font-semibold leading-6 lg:text-lg">
              {summary.txCount}
              <span className="ml-1 text-[11px] font-normal text-muted">笔</span>
            </p>
          </div>
        </div>
      </Card>

      <div className="mt-4 flex flex-col gap-2 lg:flex-row lg:items-center">
        <div className="relative lg:w-64 lg:shrink-0">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <Input
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="搜索交易对方或备注"
            className="pl-9"
            aria-label="搜索流水"
          />
        </div>

        <div className="no-scrollbar -mx-1 flex items-center gap-2 overflow-x-auto px-1 pb-0.5 lg:mx-0 lg:flex-wrap lg:overflow-visible lg:px-0 lg:pb-0">
          <NativeSelect
            value={accountFilter}
            onChange={(e) => setAccountFilter(e.target.value)}
            className="h-10 w-[124px] shrink-0 text-xs"
            aria-label="按账户筛选"
          >
            <option value="all">全部账户</option>
            {accounts.map((account) => (
              <option key={account.id} value={account.id}>
                {account.name}
              </option>
            ))}
          </NativeSelect>

          <NativeSelect
            value={directionFilter}
            onChange={(e) => setDirectionFilter(e.target.value as DirectionFilter)}
            className="h-10 w-[106px] shrink-0 text-xs"
            aria-label="按方向筛选"
          >
            <option value="all">全部方向</option>
            <option value="expense">支出</option>
            <option value="income">收入</option>
            <option value="transfer">转账</option>
          </NativeSelect>

          <div className="flex h-10 shrink-0 items-center gap-0.5 rounded-xl border border-border bg-surface px-1">
            <button
              type="button"
              aria-label="上个月"
              onClick={() => setMonth((value) => shiftMonth(value, -1))}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-muted transition hover:bg-card hover:text-foreground"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              aria-label="选择月份"
              className="tabular h-8 w-[108px] bg-transparent text-center text-xs outline-none"
            />
            <button
              type="button"
              aria-label="下个月"
              onClick={() => setMonth((value) => shiftMonth(value, 1))}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-muted transition hover:bg-card hover:text-foreground"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between px-0.5 text-[11px] text-muted">
        <span>
          {status === 'ready' ? `共 ${visible.length} 笔` : status === 'error' ? '流水未能加载' : '正在读取流水'}
        </span>
        {filtersActive && (
          <button
            type="button"
            onClick={resetFilters}
            className="font-medium text-primary transition hover:underline"
          >
            清空筛选
          </button>
        )}
      </div>

      <div className="mt-1">
        {status === 'loading' && <LoadingList />}

        {status === 'error' && (
          <Card className="mt-3 flex flex-col items-center px-6 py-10 text-center">
            <p className="text-sm font-medium text-danger">流水加载失败</p>
            <p className="mt-1 text-xs leading-relaxed text-muted">{error ?? '请稍后重试'}</p>
            <Button variant="secondary" className="mt-4" onClick={() => void reload()}>
              重新加载
            </Button>
          </Card>
        )}

        {status === 'ready' && transactions.length === 0 && (
          <Card className="mt-3 flex flex-col items-center px-6 py-12 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <Receipt className="h-6 w-6" />
            </span>
            <p className="mt-3 text-sm font-medium">还没有流水记录</p>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              记下第一笔收支，开始看清钱花在了哪里
            </p>
            <Button className="mt-4" onClick={() => openQuickEntry()}>
              <Plus className="h-4 w-4" />
              记一笔
            </Button>
          </Card>
        )}

        {status === 'ready' && transactions.length > 0 && visible.length === 0 && (
          <Card className="mt-3 flex flex-col items-center px-6 py-12 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-surface text-muted">
              <SearchX className="h-6 w-6" />
            </span>
            <p className="mt-3 text-sm font-medium">没有符合条件的记录</p>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              试试换个关键词、账户或月份
            </p>
            <Button variant="secondary" className="mt-4" onClick={resetFilters}>
              清空筛选
            </Button>
          </Card>
        )}

        {status === 'ready' && groups.length > 0 && (
          <div className="space-y-4">
            {groups.map((group) => (
              <section key={group.day}>
                <div className="sticky top-0 z-10 -mx-1 flex items-baseline justify-between gap-3 rounded-lg bg-background/92 px-2 py-1.5 backdrop-blur">
                  <h2 className="flex items-baseline gap-1 text-xs font-medium text-muted">
                    <span className="text-foreground">{formatDateLabel(group.day)}</span>
                    <span className="text-muted/60">·</span>
                    <span>{formatWeekday(group.day)}</span>
                  </h2>
                  <span className="tabular shrink-0 text-[11px] text-muted">
                    {group.expenseCents > 0
                      ? `支出 ¥${formatCents(group.expenseCents)}`
                      : '无支出'}
                  </span>
                </div>
                <Card className="mt-1 divide-y divide-border/70 px-1 py-1">
                  {group.rows.map((tx) => (
                    <TransactionItem
                      key={tx.id}
                      tx={tx}
                      onClick={(item) => setEditingTx(item)}
                    />
                  ))}
                </Card>
              </section>
            ))}
          </div>
        )}
      </div>

      {editingTx && (
        <EditTransactionSheet
          key={editingTx.id}
          tx={editingTx}
          onClose={() => setEditingTx(null)}
        />
      )}
    </div>
  );
}
