import type { ParseResult, Transaction, TransactionDraft } from '@/domain/models';
import { tryYuanToCents } from '@/domain/money';
import { normalizeDateTime } from '@/lib/datetime';
import { buildDedupeHash } from '@/lib/hash';
import { classify, cleanCounterparty } from './classify';
import { parseCsv } from './wechat';

/**
 * 支付宝账单（CSV / xlsx 转出的行数组）。
 * 表头在说明文字之后，按关键字定位，不依赖固定行号。
 */
export function parseAlipayCsv(text: string): ParseResult {
  return parseAlipayRows(parseCsv(text));
}

export function parseAlipayRows(rows: Array<Array<string | number>>): ParseResult {
  const warnings: string[] = [];
  const headerIndex = rows.findIndex(
    (row) =>
      row.some((cell) => /交易(创建)?时间/.test(String(cell))) &&
      row.some((cell) => /金额/.test(String(cell))),
  );
  if (headerIndex < 0) {
    return { drafts: [], warnings: ['未找到支付宝账单表头（需要包含「交易时间」与「金额（元）」）'] };
  }

  const headerRow = rows[headerIndex].map((cell) => String(cell).replace(/\s/g, '').trim());
  const col = (...keys: string[]): number =>
    headerRow.findIndex((h) => keys.some((key) => h.includes(key)));
  const idx = {
    payTime: col('付款时间'),
    createTime: col('交易创建时间', '交易时间'),
    type: col('类型'),
    counterparty: col('交易对方'),
    product: col('商品名称', '商品说明'),
    direction: col('收/支'),
    amount: col('金额'),
    method: col('收/付款方式', '付款方式'),
    status: col('交易状态'),
    tradeNo: col('交易号', '交易订单号'),
    note: col('备注'),
  };

  const cell = (row: Array<string | number>, index: number): string =>
    index >= 0 && index < row.length ? String(row[index] ?? '').trim() : '';

  const drafts: TransactionDraft[] = [];
  let periodStart: string | undefined;
  let periodEnd: string | undefined;

  for (let i = headerIndex + 1; i < rows.length; i += 1) {
    const row = rows[i];
    const rawTime = cell(row, idx.payTime) || cell(row, idx.createTime);
    if (!rawTime) continue;
    const occurredAt = normalizeDateTime(rawTime);
    if (!occurredAt) {
      warnings.push(`第 ${i + 1} 行时间无法识别：${rawTime}`);
      continue;
    }

    const amountText = cell(row, idx.amount).replace(/[¥￥元]/g, '').replace(/,/g, '');
    const amountCents = tryYuanToCents(amountText);
    if (amountCents === null || amountCents === 0) {
      warnings.push(`第 ${i + 1} 行金额无法识别：${amountText}`);
      continue;
    }

    const rawDirection = cell(row, idx.direction);
    const status = cell(row, idx.status);
    let direction: Transaction['direction'];
    if (rawDirection.includes('收入')) direction = 'income';
    else if (rawDirection.includes('支出')) direction = 'expense';
    else direction = 'neutral';

    if (/交易关闭|已关闭/.test(status)) {
      warnings.push(`第 ${i + 1} 行交易已关闭，已跳过`);
      continue;
    }

    const counterparty = cell(row, idx.counterparty);
    const product = cell(row, idx.product);
    const method = cell(row, idx.method);
    const tradeNo = cell(row, idx.tradeNo);
    const note = cell(row, idx.note);
    const txType = cell(row, idx.type);

    const { categoryId, reason } = classify({
      counterparty,
      product,
      txType,
      direction,
      occurredAt,
    });

    const hashKey = tradeNo
      ? `ali:${tradeNo}`
      : buildDedupeHash(['ali', occurredAt, amountCents, counterparty, product]);

    drafts.push({
      occurredAt,
      amountCents: Math.abs(amountCents),
      direction,
      categoryId,
      counterparty: cleanCounterparty(counterparty),
      note: [product, note, method ? `支付方式：${method}` : ''].filter(Boolean).join(' · '),
      source: 'alipay',
      dedupeHash: hashKey,
      rawText: row.map((c) => String(c ?? '')).join(' | '),
      categoryReason: reason,
    });

    if (!periodStart || occurredAt < periodStart) periodStart = occurredAt;
    if (!periodEnd || occurredAt > periodEnd) periodEnd = occurredAt;
  }

  return { drafts, warnings, period: { start: periodStart, end: periodEnd } };
}
