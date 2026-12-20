import { create } from 'zustand';
import type {
  Account,
  AppSettings,
  Category,
  Transaction,
  TransactionDraft,
} from '@/domain/models';
import * as repo from '@/db/repositories';
import type { BackupPayload } from '@/db/repositories';
import { ensureSeeded } from '@/db/seed';
import { computeAccountBalances, computeNetWorth } from '@/domain/ledger';
import { nowLocal } from '@/lib/datetime';

type Status = 'idle' | 'loading' | 'ready' | 'error';

interface LedgerState {
  status: Status;
  error?: string;
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  settings: AppSettings;
  init: () => Promise<void>;
  reload: () => Promise<void>;
  addDrafts: (drafts: TransactionDraft[], fallbackAccountId: string) => Promise<number>;
  updateTransaction: (tx: Transaction) => Promise<void>;
  removeTransaction: (id: string) => Promise<void>;
  updateAccount: (account: Account) => Promise<void>;
  addAccount: (input: Pick<Account, 'name' | 'type' | 'initialBalanceCents' | 'isLiability'>) => Promise<void>;
  updateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  importBackup: (payload: BackupPayload, mode: 'merge' | 'replace') => Promise<void>;
  resetAll: () => Promise<void>;
}

const DEFAULT_SETTINGS: AppSettings = {
  id: 'app',
  includeNeutralInBalance: false,
  snapshotEnabled: true,
  theme: 'dark',
};

async function loadSnapshot() {
  const [accounts, categories, transactions, settings] = await Promise.all([
    repo.listAccounts(),
    repo.listCategories(),
    repo.listAllTransactions(),
    repo.getSettings(),
  ]);
  return { accounts, categories, transactions, settings };
}

export const useLedgerStore = create<LedgerState>((set, get) => ({
  status: 'idle',
  accounts: [],
  categories: [],
  transactions: [],
  settings: DEFAULT_SETTINGS,

  init: async () => {
    if (get().status === 'loading' || get().status === 'ready') return;
    set({ status: 'loading' });
    try {
      await ensureSeeded();
      const snapshot = await loadSnapshot();
      set({ ...snapshot, status: 'ready', error: undefined });
      const balances = computeAccountBalances(
        snapshot.accounts,
        snapshot.transactions,
        snapshot.settings.includeNeutralInBalance,
      );
      const netWorth = computeNetWorth(balances);
      if (snapshot.settings.snapshotEnabled && snapshot.transactions.length > 0) {
        await repo.upsertTodaySnapshot({
          totalAssetsCents: netWorth.assetsCents,
          totalLiabilitiesCents: netWorth.liabilitiesCents,
          netWorthCents: netWorth.netWorthCents,
        });
      }
    } catch (error) {
      set({ status: 'error', error: error instanceof Error ? error.message : '数据加载失败' });
    }
  },

  reload: async () => {
    const snapshot = await loadSnapshot();
    set({ ...snapshot, status: 'ready', error: undefined });
  },

  addDrafts: async (drafts, fallbackAccountId) => {
    const count = await repo.insertDrafts(drafts, fallbackAccountId);
    await get().reload();
    return count;
  },

  updateTransaction: async (tx) => {
    await repo.saveTransaction(tx);
    await get().reload();
  },

  removeTransaction: async (id) => {
    await repo.deleteTransaction(id);
    await get().reload();
  },

  updateAccount: async (account) => {
    await repo.saveAccount(account);
    await get().reload();
  },

  addAccount: async (input) => {
    const accounts = get().accounts;
    await repo.saveAccount({
      ...input,
      id: repo.createId('acc'),
      currency: 'CNY',
      archived: false,
      sortOrder: (accounts.at(-1)?.sortOrder ?? 0) + 10,
      createdAt: nowLocal(),
    });
    await get().reload();
  },

  updateSettings: async (patch) => {
    const next = await repo.saveSettings(patch);
    set({ settings: next });
  },

  importBackup: async (payload, mode) => {
    await repo.importAll(payload, mode);
    await get().reload();
  },

  resetAll: async () => {
    const { theme } = get().settings;
    await repo.clearAllData();
    await ensureSeeded();
    await repo.saveSettings({ theme });
    await get().reload();
  },
}));
