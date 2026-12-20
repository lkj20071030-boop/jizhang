import dayjs, { type Dayjs } from 'dayjs';
import type { AccountType, ParseResult, TransactionDraft } from '@/domain/models';
import { tryYuanToCents } from '@/domain/money';
import { normalizeDateTime } from '@/lib/datetime';
import { buildDedupeHash } from '@/lib/hash';
import { classify, cleanCounterparty } from './classify';
import { parseWechatRows } from './wechat';

const EXPENSE_HINT = /(支出|花了|花掉|付了|付款|买了|消费|扣款|支付|转给|发红包|给红包|还花呗|还款|缴费|交费)/;
const INCOME_HINT =
  /(收入|收到|收款|入账|进账|到账|退款|退货|退费|返现|报销|工资|薪资|薪水|奖金|绩效|补贴|津贴|提成|分红|利息|转入|兼职|外快|稿费|副业|佣金|收红包|抢红包|还我)/;

const ACCOUNT_HINTS: Array<{ pattern: RegExp; type: AccountType }> = [
  { pattern: /(现金|兜里|钱包)/, type: 'cash' },
  { pattern: /(微信|零钱通|零钱)/, type: 'wechat' },
  { pattern: /(支付宝|花呗|余额宝)/, type: 'alipay' },
  { pattern: /(银行卡|储蓄卡|信用卡|工资卡)/, type: 'bank' },
];

export interface FreeTextOptions {
  /** 解析不出日期时的基准时间 */
  now?: Date;
  /** 强制整段文本按指定方向解析（用户手动选择「全部按收入/支出」时使用） */
  directionOverride?: 'expense' | 'income';
}

/**
 * 解析用户粘贴的自由文本。支持两类输入：
 * 1. 从账单表格复制的制表符文本（首行含「交易时间」）→ 复用微信账单解析
 * 2. 每行一笔的自然语言，例如：
 *    - 2026-12-20 12:30 美团外卖 29.28
 *    - 昨天晚饭 35.5 现金
 *    - 打车 12
 */
export function parseFreeText(text: string, options: FreeTextOptions = {}): ParseResult {
  const trimmed = text.trim();
  if (!trimmed) return { drafts: [], warnings: ['没有可解析的内容'] };

  // 表格形态：直接走账单解析
  if (trimmed.includes('交易时间') && trimmed.includes('金额')) {
    const rows = trimmed
      .split(/\r?\n/)
      .map((line) => (line.includes('\t') ? line.split('\t') : line.split(',')));
    const result = parseWechatRows(rows);
    if (result.drafts.length > 0) return result;
  }

  const warnings: string[] = [];
  const drafts: TransactionDraft[] = [];
  const baseNow = dayjs(options.now ?? new Date());
  const lines = trimmed.split(/\r?\n/).filter((line) => line.trim().length > 0);

  for (const line of lines) {
    const draft = parseLine(line.trim(), baseNow, warnings, options.directionOverride);
    if (draft) drafts.push(draft);
  }

  if (!drafts.length) warnings.push('没有识别到金额，请检查格式，例如：午饭 28');
  return { drafts, warnings };
}

function parseLine(
  line: string,
  now: Dayjs,
  warnings: string[],
  directionOverride?: 'expense' | 'income',
): TransactionDraft | null {
  let work = line;

  // 1. 提取日期时间
  const dateTimeMatch = work.match(
    /(\d{4})[-/年.](\d{1,2})[-/月.](\d{1,2})日?\s*(\d{1,2}):(\d{2})(?::(\d{2}))?/,
  );
  const dateOnlyMatch = work.match(/(\d{4})[-/年.](\d{1,2})[-/月.](\d{1,2})日?/);
  const timeOnlyMatch = work.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/);

  let occurredAt: string;
  if (dateTimeMatch) {
    occurredAt = normalizeDateTime(dateTimeMatch[0]) ?? now.format('YYYY-MM-DD HH:mm:ss');
    work = work.replace(dateTimeMatch[0], ' ');
  } else if (dateOnlyMatch) {
    const dateText = `${dateOnlyMatch[1]}-${dateOnlyMatch[2].padStart(2, '0')}-${dateOnlyMatch[3].padStart(2, '0')}`;
    occurredAt = `${dateText} 12:00:00`;
    work = work.replace(dateOnlyMatch[0], ' ');
    if (timeOnlyMatch) {
      occurredAt = `${dateText} ${timeOnlyMatch[1].padStart(2, '0')}:${timeOnlyMatch[2]}:${timeOnlyMatch[3] ?? '00'}`;
      work = work.replace(timeOnlyMatch[0], ' ');
    }
  } else {
    const day = relativeDay(work, now);
    const timeText = timeOnlyMatch
      ? `${timeOnlyMatch[1].padStart(2, '0')}:${timeOnlyMatch[2]}:${timeOnlyMatch[3] ?? '00'}`
      : now.format('HH:mm:ss');
    occurredAt = `${day.format('YYYY-MM-DD')} ${timeText}`;
    if (timeOnlyMatch) work = work.replace(timeOnlyMatch[0], ' ');
    work = work.replace(/(今天|昨天|前天|大前天)/g, ' ');
  }

  // 2. 提取金额
  const amountCents = extractAmount(work);
  if (amountCents === null) {
    warnings.push(`无法从「${line}」识别金额，已跳过`);
    return null;
  }
  work = work.replace(AMOUNT_PATTERN, ' ');

  // 3. 方向：手动指定优先；同时命中时收入优先，避免「收到退款」被判成支出
  const direction: 'expense' | 'income' =
    directionOverride ??
    (EXPENSE_HINT.test(line) && !INCOME_HINT.test(line)
      ? 'expense'
      : INCOME_HINT.test(line)
        ? 'income'
        : 'expense');

  // 4. 账户
  const accountHint = ACCOUNT_HINTS.find((hint) => hint.pattern.test(line));
  // 账户词从描述里移除，避免「晚饭 现金」这类残留
  if (accountHint) work = work.replace(accountHint.pattern, ' ');

  // 5. 剩余文本作为商户/备注
  const description = work
    .replace(/[¥￥+\-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const counterparty = cleanCounterparty(description) || undefined;

  const { categoryId, reason } = classify({
    counterparty: description,
    direction,
    occurredAt,
  });

  return {
    occurredAt,
    amountCents: Math.abs(amountCents),
    direction,
    categoryId,
    accountTypeHint: accountHint?.type,
    counterparty,
    note: description || undefined,
    source: 'manual',
    dedupeHash: buildDedupeHash(['text', occurredAt, Math.abs(amountCents), description]),
    rawText: line,
    categoryReason: reason,
  };
}

const AMOUNT_PATTERN = /[¥￥]?\s*(-?\d+(?:\.\d{1,2})?)/;

function extractAmount(text: string): number | null {
  const symbolMatch = text.match(/[¥￥]\s*(-?\d+(?:\.\d{1,2})?)/);
  if (symbolMatch) return tryYuanToCents(symbolMatch[1]);

  const matches = [...text.matchAll(/(?<![\d.:])(-?\d+(?:\.\d{1,2})?)(?![\d:])/g)]
    .map((m) => m[1])
    .filter((value) => {
      const num = Number(value.replace('-', ''));
      // 排除年份、月份这类明显不是金额的数字
      return num > 0 && num < 1000000;
    });
  if (!matches.length) return null;
  // 取最后一个：中文表达习惯把金额放最后
  return tryYuanToCents(matches[matches.length - 1]);
}

function relativeDay(text: string, now: Dayjs): Dayjs {
  if (text.includes('大前天')) return now.subtract(3, 'day');
  if (text.includes('前天')) return now.subtract(2, 'day');
  if (text.includes('昨天')) return now.subtract(1, 'day');
  return now;
}
