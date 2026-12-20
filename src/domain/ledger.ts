import type { Account, Cents, Transaction } from './models';

/**
 * 单条流水对某个账户余额的影响（带符号）。
 * - 支出：减少
 * - 收入：增加
 * - 转账：转出方减少，转入方增加
 * - 中性交易：默认不计入（是否计入由设置决定，但中性交易无方向信息，故一律 0）
 */
export function signedAmountForAccount(
  tx: Transaction,
  accountId: string,
  includeNeutral = false,
): Cents {
  const amount = Math.abs(tx.amountCents);
  switch (tx.direction) {
    case 'expense':
      return tx.accountId === accountId ? -amount : 0;
    case 'income':
      return tx.accountId === accountId ? amount : 0;
    case 'transfer':
      if (tx.accountId === accountId) return -amount;
      if (tx.transferPeerAccountId === accountId) return amount;
      return 0;
    case 'neutral':
      return includeNeutral && tx.accountId === accountId ? -amount : 0;
    default:
      return 0;
  }
}

export function computeAccountBalance(
  account: Account,
  transactions: Transaction[],
  includeNeutral = false,
): Cents {
  return transactions.reduce(
    (balance, tx) => balance + signedAmountForAccount(tx, account.id, includeNeutral),
    account.initialBalanceCents,
  );
}

export interface AccountBalance {
  account: Account;
  balanceCents: Cents;
  txCount: number;
}

export function computeAccountBalances(
  accounts: Account[],
  transactions: Transaction[],
  includeNeutral = false,
): AccountBalance[] {
  const map = new Map<string, { balance: Cents; count: number }>();
  for (const account of accounts) {
    map.set(account.id, { balance: account.initialBalanceCents, count: 0 });
  }
  for (const tx of transactions) {
    const delta = new Map<string, Cents>();
    const primary = tx.accountId;
    const primaryDelta = signedAmountForAccount(tx, primary, includeNeutral);
    if (primaryDelta !== 0 || tx.direction === 'neutral') {
      delta.set(primary, (delta.get(primary) ?? 0) + primaryDelta);
    }
    if (tx.direction === 'transfer' && tx.transferPeerAccountId) {
      const peer = tx.transferPeerAccountId;
      delta.set(peer, (delta.get(peer) ?? 0) + signedAmountForAccount(tx, peer, includeNeutral));
    }
    for (const [id, value] of delta) {
      const entry = map.get(id);
      if (!entry) continue;
      entry.balance += value;
      if (value !== 0) entry.count += 1;
    }
  }
  return accounts.map((account) => {
    const entry = map.get(account.id) ?? { balance: account.initialBalanceCents, count: 0 };
    return { account, balanceCents: entry.balance, txCount: entry.count };
  });
}

export interface NetWorth {
  /** 资产合计（不含负债账户） */
  assetsCents: Cents;
  /** 负债合计，正数表示欠款 */
  liabilitiesCents: Cents;
  /** 净资产 = 资产 - 负债 */
  netWorthCents: Cents;
}

export function computeNetWorth(balances: AccountBalance[]): NetWorth {
  let assets = 0;
  let liabilities = 0;
  for (const { account, balanceCents } of balances) {
    if (account.archived) continue;
    if (account.isLiability) {
      // 信用卡消费后余额为负，取绝对值作为欠款
      liabilities += Math.max(0, -balanceCents);
      assets += Math.max(0, balanceCents);
    } else {
      assets += balanceCents;
    }
  }
  return {
    assetsCents: assets,
    liabilitiesCents: liabilities,
    netWorthCents: assets - liabilities,
  };
}

export interface RangeSummary {
  incomeCents: Cents;
  expenseCents: Cents;
  netCents: Cents;
  txCount: number;
}

/** 收支汇总：转账与中性交易不计入收入/支出，避免资产内部搬运被当成消费 */
export function summarize(transactions: Transaction[]): RangeSummary {
  let income = 0;
  let expense = 0;
  for (const tx of transactions) {
    if (tx.direction === 'income') income += Math.abs(tx.amountCents);
    if (tx.direction === 'expense') expense += Math.abs(tx.amountCents);
  }
  return {
    incomeCents: income,
    expenseCents: expense,
    netCents: income - expense,
    txCount: transactions.length,
  };
}

export function inRange(tx: Transaction, from?: string, to?: string): boolean {
  const day = tx.occurredAt.slice(0, 10);
  if (from && day < from) return false;
  if (to && day > to) return false;
  return true;
}
