import { db } from './schema';
import { DEFAULT_CATEGORIES } from '@/domain/categories';
import type { Account } from '@/domain/models';
import { createId } from './repositories';
import { nowLocal } from '@/lib/datetime';

const DEFAULT_ACCOUNTS: Array<Omit<Account, 'id' | 'createdAt'>> = [
  {
    name: '微信零钱',
    type: 'wechat',
    initialBalanceCents: 0,
    currency: 'CNY',
    isLiability: false,
    archived: false,
    sortOrder: 10,
  },
  {
    name: '支付宝',
    type: 'alipay',
    initialBalanceCents: 0,
    currency: 'CNY',
    isLiability: false,
    archived: false,
    sortOrder: 20,
  },
  {
    name: '现金',
    type: 'cash',
    initialBalanceCents: 0,
    currency: 'CNY',
    isLiability: false,
    archived: false,
    sortOrder: 30,
  },
];

/** 首次启动初始化：系统分类 + 三个默认账户。已存在则原样返回 */
export async function ensureSeeded(): Promise<void> {
  const accountCount = await db.accounts.count();
  const categoryCount = await db.categories.count();
  const stamp = nowLocal();

  if (categoryCount === 0) {
    await db.categories.bulkPut(DEFAULT_CATEGORIES);
  }
  if (accountCount === 0) {
    await db.accounts.bulkPut(
      DEFAULT_ACCOUNTS.map((account) => ({
        ...account,
        id: createId('acc'),
        createdAt: stamp,
      })),
    );
  }
  const settings = await db.settings.get('app');
  if (!settings) {
    await db.settings.put({
      id: 'app',
      includeNeutralInBalance: false,
      snapshotEnabled: true,
      theme: 'dark',
    });
  }
}

/** 演示数据：明确标识为模拟数据，方便首次打开时看到效果 */
export async function seedDemoData(): Promise<void> {
  const accounts = await db.accounts.toArray();
  const wechat = accounts.find((a) => a.type === 'wechat');
  if (!wechat) return;
  const stamp = nowLocal();
  await db.transactions.bulkPut([
    {
      id: createId('demo'),
      accountId: wechat.id,
      occurredAt: `${stamp.slice(0, 10)} 12:30:00`,
      amountCents: 2800,
      direction: 'expense',
      categoryId: 'cat_meal_lunch',
      counterparty: '示例商户',
      note: '演示数据：午餐',
      tags: ['模拟数据'],
      source: 'manual',
      dedupeHash: `demo_${Date.now()}_1`,
      createdAt: stamp,
      updatedAt: stamp,
    },
    {
      id: createId('demo'),
      accountId: wechat.id,
      occurredAt: `${stamp.slice(0, 10)} 18:45:00`,
      amountCents: 1520,
      direction: 'expense',
      categoryId: 'cat_meal_dinner',
      counterparty: '示例商户',
      note: '演示数据：晚餐',
      tags: ['模拟数据'],
      source: 'manual',
      dedupeHash: `demo_${Date.now()}_2`,
      createdAt: stamp,
      updatedAt: stamp,
    },
  ]);
}
