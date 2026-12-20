import { Link } from 'react-router-dom';
import { ArrowRight, PieChart, Plus, TrendingDown, TrendingUp, Wallet } from 'lucide-react';
import { useLedgerStore } from '@/store/useLedgerStore';
import { useAccountBalances, useMonthSummary, useNetWorth } from '@/store/selectors';
import { useUIStore } from '@/store/useUIStore';
import { formatCents } from '@/domain/money';
import { formatDateLabel, todayLocal } from '@/lib/datetime';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { TransactionItem } from '@/components/TransactionItem';
import { CategoryIcon } from '@/components/CategoryIcon';
import { cn } from '@/lib/utils';

export function DashboardPage() {
  const netWorth = useNetWorth();
  const balances = useAccountBalances();
  const summary = useMonthSummary();
  const transactions = useLedgerStore((s) => s.transactions);
  const categories = useLedgerStore((s) => s.categories);
  const openQuickEntry = useUIStore((s) => s.openQuickEntry);

  const recent = transactions.slice(-5).reverse();
  const today = formatDateLabel(todayLocal());
  const monthExpenseTop = summary.transactions
    .filter((tx) => tx.direction === 'expense')
    .reduce<Record<string, number>>((acc, tx) => {
      acc[tx.categoryId] = (acc[tx.categoryId] ?? 0) + tx.amountCents;
      return acc;
    }, {});
  const topCategoryId = Object.entries(monthExpenseTop).sort((a, b) => b[1] - a[1])[0]?.[0];
  const topCategory = categories.find((c) => c.id === topCategoryId);

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 lg:max-w-none">
      <header className="flex items-center justify-between">
        <div>
          <p className="text-xs text-muted">{today}</p>
          <h1 className="text-xl font-semibold tracking-tight">总览</h1>
        </div>
        <Button size="icon" variant="secondary" onClick={() => openQuickEntry()} aria-label="记一笔">
          <Plus className="h-4 w-4" />
        </Button>
      </header>

      <section className="relative overflow-hidden rounded-2xl border border-border bg-gradient-to-br from-card via-card to-surface p-5 shadow-sm">
        <div className="pointer-events-none absolute -right-12 -top-16 h-44 w-44 rounded-full bg-primary/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-20 -left-10 h-40 w-40 rounded-full bg-primary/8 blur-3xl" />
        <p className="text-xs font-medium text-muted">净资产</p>
        <p className="tabular mt-1.5 text-[34px] font-semibold leading-none tracking-tight">
          <span className="mr-1 text-lg font-normal text-muted">¥</span>
          {formatCents(netWorth.netWorthCents)}
        </p>
        <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1.5 text-xs">
          <span className="text-muted">
            总资产 <span className="tabular font-medium text-foreground">{formatCents(netWorth.assetsCents)}</span>
          </span>
          <span className="text-muted">
            负债{' '}
            <span className={cn('tabular font-medium', netWorth.liabilitiesCents > 0 ? 'text-danger' : 'text-foreground')}>
              {formatCents(netWorth.liabilitiesCents)}
            </span>
          </span>
        </div>
      </section>

      <section className="grid grid-cols-3 gap-2.5">
        <Card className="p-3">
          <div className="flex items-center gap-1 text-[11px] text-muted">
            <TrendingDown className="h-3 w-3 text-danger" />
            本月支出
          </div>
          <p className="tabular mt-1.5 truncate text-base font-semibold">
            {formatCents(summary.expenseCents)}
          </p>
        </Card>
        <Card className="p-3">
          <div className="flex items-center gap-1 text-[11px] text-muted">
            <TrendingUp className="h-3 w-3 text-success" />
            本月收入
          </div>
          <p className="tabular mt-1.5 truncate text-base font-semibold">
            {formatCents(summary.incomeCents)}
          </p>
        </Card>
        <Card className="p-3">
          <div className="flex items-center gap-1 text-[11px] text-muted">
            <Wallet className="h-3 w-3 text-primary" />
            本月结余
          </div>
          <p
            className={cn(
              'tabular mt-1.5 truncate text-base font-semibold',
              summary.netCents >= 0 ? 'text-success' : 'text-danger',
            )}
          >
            {formatCents(summary.netCents)}
          </p>
        </Card>
      </section>

      <section>
        <div className="mb-2 flex items-center justify-between px-1">
          <h2 className="text-sm font-semibold">账户余额</h2>
          <Link to="/settings" className="text-[11px] text-muted hover:text-primary">
            管理账户
          </Link>
        </div>
        <div className="no-scrollbar -mx-4 flex snap-x gap-2.5 overflow-x-auto px-4 pb-1 lg:mx-0 lg:grid lg:grid-cols-3 lg:overflow-visible lg:px-0">
          {balances.map(({ account, balanceCents }) => (
            <div
              key={account.id}
              className="w-[42%] shrink-0 snap-start rounded-xl border border-border bg-card p-3 lg:w-auto"
            >
              <p className="truncate text-[11px] text-muted">{account.name}</p>
              <p
                className={cn(
                  'tabular mt-1 truncate text-sm font-semibold',
                  balanceCents < 0 && 'text-danger',
                )}
              >
                {formatCents(balanceCents)}
              </p>
            </div>
          ))}
        </div>
      </section>

      {topCategory && summary.expenseCents > 0 && (
        <Card>
          <CardContent className="flex items-center gap-3 py-3">
            <CategoryIcon category={topCategory} />
            <div className="min-w-0 flex-1">
              <p className="text-xs text-muted">本月最大支出项</p>
              <p className="truncate text-sm font-medium">{topCategory.name}</p>
            </div>
            <p className="tabular text-sm font-semibold">
              {formatCents(monthExpenseTop[topCategory.id] ?? 0)}
            </p>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>最近流水</CardTitle>
          <Link
            to="/transactions"
            className="flex items-center gap-0.5 text-[11px] text-muted hover:text-primary"
          >
            全部
            <ArrowRight className="h-3 w-3" />
          </Link>
        </CardHeader>
        <CardContent className="px-2 pb-2 pt-2">
          {recent.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-8 text-center">
              <PieChart className="h-6 w-6 text-muted/50" />
              <p className="text-xs text-muted">还没有流水，先记第一笔</p>
              <Button size="sm" onClick={() => openQuickEntry()} className="mt-1">
                <Plus className="h-3.5 w-3.5" />
                记一笔
              </Button>
            </div>
          ) : (
            recent.map((tx) => <TransactionItem key={tx.id} tx={tx} onClick={() => openQuickEntry()} />)
          )}
        </CardContent>
      </Card>

      <p className="pb-2 text-center text-[10px] text-muted/60">
        数据保存在本机浏览器 · 建议定期在「我的」中备份
      </p>
    </div>
  );
}
