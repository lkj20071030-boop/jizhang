import { useMemo } from 'react';
import { useLedgerStore } from './useLedgerStore';
import {
  computeAccountBalances,
  computeNetWorth,
  inRange,
  summarize,
  type NetWorth,
} from '@/domain/ledger';
import { categoryBreakdown, dailySeries, mealStats, monthRange } from '@/domain/stats';
import type { LocalDate, Transaction } from '@/domain/models';

/** 账户余额（含初始余额），随流水变化自动重算 */
export function useAccountBalances() {
  const accounts = useLedgerStore((s) => s.accounts);
  const transactions = useLedgerStore((s) => s.transactions);
  const includeNeutral = useLedgerStore((s) => s.settings.includeNeutralInBalance);
  return useMemo(
    () => computeAccountBalances(accounts, transactions, includeNeutral),
    [accounts, transactions, includeNeutral],
  );
}

export function useNetWorth(): NetWorth {
  const balances = useAccountBalances();
  return useMemo(() => computeNetWorth(balances), [balances]);
}

/** 当月概览：收入、支出、结余、笔数 */
export function useMonthSummary() {
  const transactions = useLedgerStore((s) => s.transactions);
  return useMemo(() => {
    const now = new Date();
    const range = monthRange(now.getFullYear(), now.getMonth() + 1);
    const rows = transactions.filter((tx) => inRange(tx, range.from, range.to));
    return { ...summarize(rows), range, transactions: rows };
  }, [transactions]);
}

export function useFilteredTransactions(from?: LocalDate, to?: LocalDate): Transaction[] {
  const transactions = useLedgerStore((s) => s.transactions);
  return useMemo(
    () => (from || to ? transactions.filter((tx) => inRange(tx, from, to)) : transactions),
    [transactions, from, to],
  );
}

export function useCategoryBreakdown(from?: LocalDate, to?: LocalDate) {
  const transactions = useLedgerStore((s) => s.transactions);
  const categories = useLedgerStore((s) => s.categories);
  return useMemo(() => {
    const rows = from || to ? transactions.filter((tx) => inRange(tx, from, to)) : transactions;
    return categoryBreakdown(rows, categories);
  }, [transactions, categories, from, to]);
}

export function useMealStats(from?: LocalDate, to?: LocalDate) {
  const transactions = useLedgerStore((s) => s.transactions);
  const categories = useLedgerStore((s) => s.categories);
  return useMemo(() => {
    const rows = from || to ? transactions.filter((tx) => inRange(tx, from, to)) : transactions;
    return mealStats(rows, categories);
  }, [transactions, categories, from, to]);
}

export function useDailySeries(from: LocalDate, to: LocalDate) {
  const transactions = useLedgerStore((s) => s.transactions);
  return useMemo(() => dailySeries(transactions, from, to), [transactions, from, to]);
}
