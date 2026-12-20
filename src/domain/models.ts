/** 领域模型：全部为纯数据，不依赖 React / 数据库 */

/** 金额一律以「分」为单位的整数存储，禁止用浮点数参与运算 */
export type Cents = number;

/** 本地时间字符串，格式 YYYY-MM-DD HH:mm:ss，字符串排序即时间排序 */
export type LocalDateTime = string;

/** YYYY-MM-DD */
export type LocalDate = string;

export type AccountType = 'cash' | 'alipay' | 'wechat' | 'bank' | 'credit' | 'other';

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  /** 建账时的初始余额，信用卡填负数表示初始欠款 */
  initialBalanceCents: Cents;
  currency: 'CNY';
  /** 信用卡等负债账户 */
  isLiability: boolean;
  archived: boolean;
  sortOrder: number;
  createdAt: LocalDateTime;
}

export type TxDirection = 'income' | 'expense' | 'transfer' | 'neutral';

export type TxSource = 'manual' | 'wechat' | 'alipay' | 'bank' | 'import';

export interface Transaction {
  id: string;
  accountId: string;
  occurredAt: LocalDateTime;
  /** 恒为正数，方向由 direction 表达 */
  amountCents: Cents;
  direction: TxDirection;
  categoryId: string;
  counterparty?: string;
  note?: string;
  tags: string[];
  source: TxSource;
  /** 去重指纹：时间 + 金额 + 对方 + 备注 + 单号 */
  dedupeHash: string;
  /** 内部转账时的对端账户 id */
  transferPeerAccountId?: string;
  /** 原始账单行，便于回溯 */
  rawText?: string;
  createdAt: LocalDateTime;
  updatedAt: LocalDateTime;
}

export type CategoryKind = 'expense' | 'income';

export type MealSlot = 'breakfast' | 'lunch' | 'dinner' | 'supper' | 'snack';

export interface Category {
  id: string;
  name: string;
  kind: CategoryKind;
  parentId?: string;
  /** 标记为餐费，并区分餐段 */
  mealSlot?: MealSlot;
  color: string;
  icon?: string;
  system: boolean;
  sortOrder: number;
}

/** 每日资产快照，用于画资产曲线，避免历史流水变动导致曲线跳动 */
export interface BalanceSnapshot {
  id: string;
  date: LocalDate;
  totalAssetsCents: Cents;
  totalLiabilitiesCents: Cents;
  netWorthCents: Cents;
  createdAt: LocalDateTime;
}

export interface AppSettings {
  id: 'app';
  /** 中性交易（零钱通存取、信用卡还款等）是否计入账户余额 */
  includeNeutralInBalance: boolean;
  /** 资产快照开关 */
  snapshotEnabled: boolean;
  theme: 'dark' | 'light' | 'system';
  lastBackupAt?: LocalDateTime;
  /** 上次使用的账户 / 分类，用于快速记账默认值 */
  lastAccountId?: string;
  lastCategoryId?: string;
}

/** 解析器输出的草稿，尚未入库，需要用户确认 */
export interface TransactionDraft {
  occurredAt: LocalDateTime;
  amountCents: Cents;
  direction: TxDirection;
  categoryId: string;
  accountId?: string;
  /** 解析出的账户类型提示，UI 用它预选账户 */
  accountTypeHint?: AccountType;
  counterparty?: string;
  note?: string;
  tags?: string[];
  source: TxSource;
  dedupeHash: string;
  rawText?: string;
  /** 与已有记录重复 */
  duplicated?: boolean;
  /** 分类命中来源，用于 UI 提示 */
  categoryReason?: string;
}

export interface ParseResult {
  drafts: TransactionDraft[];
  /** 解析过程中的告警，比如跳过的行 */
  warnings: string[];
  /** 账单区间，用于回显 */
  period?: { start?: LocalDateTime; end?: LocalDateTime };
}
