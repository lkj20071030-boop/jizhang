import Dexie, { type Table } from 'dexie';
import type {
  Account,
  AppSettings,
  BalanceSnapshot,
  Category,
  Transaction,
} from '@/domain/models';

export class LedgerDatabase extends Dexie {
  accounts!: Table<Account, string>;
  transactions!: Table<Transaction, string>;
  categories!: Table<Category, string>;
  snapshots!: Table<BalanceSnapshot, string>;
  settings!: Table<AppSettings, string>;

  constructor() {
    super('flow-ledger');
    this.version(1).stores({
      accounts: 'id, type, sortOrder, archived',
      transactions: 'id, occurredAt, accountId, categoryId, direction, dedupeHash, source',
      categories: 'id, kind, parentId, sortOrder',
      snapshots: 'id, date',
      settings: 'id',
    });
  }
}

export const db = new LedgerDatabase();
