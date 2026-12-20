import { db } from './schema';
import type {
  Account,
  AppSettings,
  BalanceSnapshot,
  Category,
  LocalDate,
  Transaction,
  TransactionDraft,
} from '@/domain/models';
import { INTERNAL_CATEGORIES } from '@/domain/categories';
import { nowLocal, todayLocal } from '@/lib/datetime';

export function createId(prefix: string): string {
  const uuid =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : Math.random().toString(36).slice(2) + Date.now().toString(36);
  return `${prefix}_${uuid.replace(/-/g, '').slice(0, 20)}`;
}

/* ----------------------------- 账户 ----------------------------- */

export async function listAccounts(includeArchived = false): Promise<Account[]> {
  const all = await db.accounts.orderBy('sortOrder').toArray();
  return includeArchived ? all : all.filter((a) => !a.archived);
}

export async function saveAccount(account: Account): Promise<void> {
  await db.accounts.put(account);
}

export async function archiveAccount(id: string, archived: boolean): Promise<void> {
  await db.accounts.update(id, { archived });
}

/* ----------------------------- 分类 ----------------------------- */

export async function listCategories(): Promise<Category[]> {
  const own = await db.categories.orderBy('sortOrder').toArray();
  return [...own, ...INTERNAL_CATEGORIES];
}

export async function saveCategory(category: Category): Promise<void> {
  await db.categories.put(category);
}

/* ----------------------------- 流水 ----------------------------- */

export interface TxQuery {
  from?: LocalDate;
  to?: LocalDate;
  accountId?: string;
  categoryId?: string;
  direction?: Transaction['direction'];
  source?: Transaction['source'];
  keyword?: string;
  limit?: number;
}

export async function queryTransactions(query: TxQuery = {}): Promise<Transaction[]> {
  let collection = db.transactions.orderBy('occurredAt');
  if (query.from || query.to) {
    const lower = query.from ? `${query.from} 00:00:00` : '0000-00-00 00:00:00';
    const upper = query.to ? `${query.to} 23:59:59` : '9999-99-99 23:59:59';
    collection = collection.filter((tx) => tx.occurredAt >= lower && tx.occurredAt <= upper);
  }
  let rows = await collection.reverse().toArray();
  if (query.accountId) {
    rows = rows.filter(
      (tx) => tx.accountId === query.accountId || tx.transferPeerAccountId === query.accountId,
    );
  }
  if (query.categoryId) rows = rows.filter((tx) => tx.categoryId === query.categoryId);
  if (query.direction) rows = rows.filter((tx) => tx.direction === query.direction);
  if (query.source) rows = rows.filter((tx) => tx.source === query.source);
  if (query.keyword) {
    const kw = query.keyword.trim().toLowerCase();
    rows = rows.filter(
      (tx) =>
        (tx.counterparty ?? '').toLowerCase().includes(kw) ||
        (tx.note ?? '').toLowerCase().includes(kw),
    );
  }
  return query.limit ? rows.slice(0, query.limit) : rows;
}

export async function listAllTransactions(): Promise<Transaction[]> {
  return db.transactions.orderBy('occurredAt').toArray();
}

export async function existingHashes(): Promise<Set<string>> {
  const keys = await db.transactions.orderBy('dedupeHash').keys();
  return new Set(keys.map((k) => String(k)));
}

export async function insertDrafts(
  drafts: TransactionDraft[],
  fallbackAccountId: string,
): Promise<number> {
  const stamp = nowLocal();
  const rows: Transaction[] = drafts.map((draft) => ({
    id: createId('tx'),
    accountId: draft.accountId ?? fallbackAccountId,
    occurredAt: draft.occurredAt,
    amountCents: draft.amountCents,
    direction: draft.direction,
    categoryId: draft.categoryId,
    counterparty: draft.counterparty,
    note: draft.note,
    tags: draft.tags ?? [],
    source: draft.source,
    dedupeHash: draft.dedupeHash,
    rawText: draft.rawText,
    createdAt: stamp,
    updatedAt: stamp,
  }));
  await db.transactions.bulkPut(rows);
  return rows.length;
}

export async function saveTransaction(tx: Transaction): Promise<void> {
  await db.transactions.put({ ...tx, updatedAt: nowLocal() });
}

export async function deleteTransaction(id: string): Promise<void> {
  await db.transactions.delete(id);
}

export async function deleteTransactions(ids: string[]): Promise<void> {
  await db.transactions.bulkDelete(ids);
}

/* ----------------------------- 设置 ----------------------------- */

const DEFAULT_SETTINGS: AppSettings = {
  id: 'app',
  includeNeutralInBalance: false,
  snapshotEnabled: true,
  theme: 'dark',
};

export async function getSettings(): Promise<AppSettings> {
  const row = await db.settings.get('app');
  return row ?? DEFAULT_SETTINGS;
}

export async function saveSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
  const current = await getSettings();
  const next = { ...current, ...patch, id: 'app' as const };
  await db.settings.put(next);
  return next;
}

/* ----------------------------- 快照 ----------------------------- */

export async function listSnapshots(limit = 90): Promise<BalanceSnapshot[]> {
  const rows = await db.snapshots.orderBy('date').toArray();
  return rows.slice(-limit);
}

export async function upsertTodaySnapshot(input: {
  totalAssetsCents: number;
  totalLiabilitiesCents: number;
  netWorthCents: number;
}): Promise<void> {
  const date = todayLocal();
  const existing = await db.snapshots.where('date').equals(date).first();
  await db.snapshots.put({
    id: existing?.id ?? createId('snap'),
    date,
    ...input,
    createdAt: nowLocal(),
  });
}

export async function clearAllData(): Promise<void> {
  await db.transaction(
    'rw',
    db.accounts,
    db.categories,
    db.transactions,
    db.snapshots,
    db.settings,
    async () => {
      await db.transactions.clear();
      await db.snapshots.clear();
      await db.accounts.clear();
      await db.categories.clear();
      await db.settings.clear();
    },
  );
}

/* ----------------------------- 全量导出 ----------------------------- */

export interface BackupPayload {
  version: 1;
  exportedAt: string;
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  snapshots: BalanceSnapshot[];
  settings: AppSettings;
}

export async function exportAll(): Promise<BackupPayload> {
  const [accounts, categories, transactions, snapshots, settings] = await Promise.all([
    db.accounts.toArray(),
    db.categories.toArray(),
    db.transactions.toArray(),
    db.snapshots.toArray(),
    getSettings(),
  ]);
  return {
    version: 1,
    exportedAt: nowLocal(),
    accounts,
    categories,
    transactions,
    snapshots,
    settings,
  };
}

export async function importAll(
  payload: BackupPayload,
  mode: 'merge' | 'replace' = 'merge',
): Promise<void> {
  await db.transaction(
    'rw',
    db.accounts,
    db.categories,
    db.transactions,
    db.snapshots,
    db.settings,
    async () => {
      if (mode === 'replace') {
        await db.transactions.clear();
        await db.snapshots.clear();
        await db.accounts.clear();
        await db.categories.clear();
      }
      await db.accounts.bulkPut(payload.accounts ?? []);
      await db.categories.bulkPut(payload.categories ?? []);
      await db.transactions.bulkPut(payload.transactions ?? []);
      await db.snapshots.bulkPut(payload.snapshots ?? []);
      if (payload.settings) await db.settings.put({ ...payload.settings, id: 'app' });
    },
  );
}
