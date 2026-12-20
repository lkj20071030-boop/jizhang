import type { Category, Cents, LocalDate, MealSlot, Transaction } from './models';
import { findCategory } from './categories';
import { inRange } from './ledger';

export interface CategorySlice {
  categoryId: string;
  name: string;
  color: string;
  amountCents: Cents;
  txCount: number;
  ratio: number;
}

/** 按分类聚合支出（或收入），已按金额降序 */
export function categoryBreakdown(
  transactions: Transaction[],
  categories: Category[],
  kind: 'expense' | 'income' = 'expense',
): CategorySlice[] {
  const bucket = new Map<string, { amount: Cents; count: number }>();
  let total = 0;
  for (const tx of transactions) {
    if (tx.direction !== kind) continue;
    const amount = Math.abs(tx.amountCents);
    total += amount;
    // 子分类归并到顶级分类，避免饼图被切得过碎
    const category = findCategory(categories, tx.categoryId);
    const rootId = category?.parentId ?? category?.id ?? 'unknown';
    const entry = bucket.get(rootId) ?? { amount: 0, count: 0 };
    entry.amount += amount;
    entry.count += 1;
    bucket.set(rootId, entry);
  }
  return [...bucket.entries()]
    .map(([categoryId, entry]) => {
      const category = findCategory(categories, categoryId);
      return {
        categoryId,
        name: category?.name ?? '未分类',
        color: category?.color ?? '#64748b',
        amountCents: entry.amount,
        txCount: entry.count,
        ratio: total > 0 ? entry.amount / total : 0,
      };
    })
    .sort((a, b) => b.amountCents - a.amountCents);
}

export interface MealSlotStat {
  slot: MealSlot;
  amountCents: Cents;
  txCount: number;
}

export interface MealStats {
  totalCents: Cents;
  txCount: number;
  /** 有餐费记录的天数 */
  activeDays: number;
  avgPerDayCents: Cents;
  avgPerMealCents: Cents;
  bySlot: MealSlotStat[];
  /** 每日餐费，用于趋势图 */
  daily: Array<{ date: LocalDate; amountCents: Cents }>;
  topCounterparties: Array<{ name: string; amountCents: Cents; txCount: number }>;
}

export const MEAL_SLOTS: MealSlot[] = ['breakfast', 'lunch', 'dinner', 'supper', 'snack'];

/** 餐费专项统计：依赖分类上的 mealSlot 标记，parentId 为 cat_meal 的子分类 */
export function mealStats(transactions: Transaction[], categories: Category[]): MealStats {
  const mealTxs = transactions.filter((tx) => {
    if (tx.direction !== 'expense') return false;
    const category = findCategory(categories, tx.categoryId);
    return Boolean(category?.mealSlot);
  });

  const bySlotMap = new Map<MealSlot, { amount: Cents; count: number }>();
  const dailyMap = new Map<string, Cents>();
  const counterpartyMap = new Map<string, { amount: Cents; count: number }>();
  let total = 0;

  for (const tx of mealTxs) {
    const amount = Math.abs(tx.amountCents);
    total += amount;
    const category = findCategory(categories, tx.categoryId)!;
    const slot = category.mealSlot!;
    const slotEntry = bySlotMap.get(slot) ?? { amount: 0, count: 0 };
    slotEntry.amount += amount;
    slotEntry.count += 1;
    bySlotMap.set(slot, slotEntry);

    const day = tx.occurredAt.slice(0, 10);
    dailyMap.set(day, (dailyMap.get(day) ?? 0) + amount);

    if (tx.counterparty) {
      const cp = counterpartyMap.get(tx.counterparty) ?? { amount: 0, count: 0 };
      cp.amount += amount;
      cp.count += 1;
      counterpartyMap.set(tx.counterparty, cp);
    }
  }

  const activeDays = dailyMap.size;
  const txCount = mealTxs.length;

  return {
    totalCents: total,
    txCount,
    activeDays,
    avgPerDayCents: activeDays > 0 ? Math.round(total / activeDays) : 0,
    avgPerMealCents: txCount > 0 ? Math.round(total / txCount) : 0,
    bySlot: MEAL_SLOTS.map((slot) => {
      const entry = bySlotMap.get(slot) ?? { amount: 0, count: 0 };
      return { slot, amountCents: entry.amount, txCount: entry.count };
    }),
    daily: [...dailyMap.entries()]
      .map(([date, amountCents]) => ({ date, amountCents }))
      .sort((a, b) => a.date.localeCompare(b.date)),
    topCounterparties: [...counterpartyMap.entries()]
      .map(([name, entry]) => ({ name, amountCents: entry.amount, txCount: entry.count }))
      .sort((a, b) => b.amountCents - a.amountCents)
      .slice(0, 8),
  };
}

export interface DailyPoint {
  date: LocalDate;
  incomeCents: Cents;
  expenseCents: Cents;
}

export function dailySeries(transactions: Transaction[], from: LocalDate, to: LocalDate): DailyPoint[] {
  const map = new Map<string, DailyPoint>();
  for (const tx of transactions) {
    if (!inRange(tx, from, to)) continue;
    if (tx.direction !== 'income' && tx.direction !== 'expense') continue;
    const date = tx.occurredAt.slice(0, 10);
    const point = map.get(date) ?? { date, incomeCents: 0, expenseCents: 0 };
    if (tx.direction === 'income') point.incomeCents += Math.abs(tx.amountCents);
    else point.expenseCents += Math.abs(tx.amountCents);
    map.set(date, point);
  }
  return [...map.values()].sort((a, b) => a.date.localeCompare(b.date));
}

export interface MonthPoint {
  month: string;
  incomeCents: Cents;
  expenseCents: Cents;
}

export function monthlySeries(transactions: Transaction[], months = 6): MonthPoint[] {
  const map = new Map<string, MonthPoint>();
  for (const tx of transactions) {
    if (tx.direction !== 'income' && tx.direction !== 'expense') continue;
    const month = tx.occurredAt.slice(0, 7);
    const point = map.get(month) ?? { month, incomeCents: 0, expenseCents: 0 };
    if (tx.direction === 'income') point.incomeCents += Math.abs(tx.amountCents);
    else point.expenseCents += Math.abs(tx.amountCents);
    map.set(month, point);
  }
  return [...map.values()].sort((a, b) => a.month.localeCompare(b.month)).slice(-months);
}

/** 当前月份区间 */
export function monthRange(year: number, month: number): { from: LocalDate; to: LocalDate } {
  const mm = month.toString().padStart(2, '0');
  const lastDay = new Date(year, month, 0).getDate();
  return { from: `${year}-${mm}-01`, to: `${year}-${mm}-${lastDay.toString().padStart(2, '0')}` };
}

/** 最近 N 天区间（含今天） */
export function lastNDaysRange(days: number, today = new Date()): { from: LocalDate; to: LocalDate } {
  const to = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const from = new Date(to);
  from.setDate(from.getDate() - (days - 1));
  const fmt = (d: Date) =>
    `${d.getFullYear()}-${(d.getMonth() + 1).toString().padStart(2, '0')}-${d.getDate().toString().padStart(2, '0')}`;
  return { from: fmt(from), to: fmt(to) };
}
