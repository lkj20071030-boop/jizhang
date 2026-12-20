import * as XLSX from 'xlsx';
import type { ParseResult, Transaction, TransactionDraft } from '@/domain/models';
import { tryYuanToCents } from '@/domain/money';
import { normalizeDateTime } from '@/lib/datetime';
import { buildDedupeHash } from '@/lib/hash';
import { classify, cleanCounterparty } from './classify';

/** 微信支付账单的固定表头字段 */
const HEADERS = {
  time: '交易时间',
  type: '交易类型',
  counterparty: '交易对方',
  product: '商品',
  direction: '收/支',
  amount: '金额',
  method: '支付方式',
  status: '当前状态',
  tradeNo: '交易单号',
  merchantNo: '商户单号',
  note: '备注',
} as const;

/** 中性交易：不计入收支统计，也不改变总资产（账户内部搬运） */
const NEUTRAL_TYPE_PATTERN = /(零钱通|理财通|信用卡还款|充值|提现|转入|转出)/;

export function parseWechatArrayBuffer(buffer: ArrayBuffer): ParseResult {
  const workbook = XLSX.read(buffer, { type: 'array', raw: false, cellDates: false });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) return { drafts: [], warnings: ['文件里没有工作表'] };
  const sheet = workbook.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json<string[]>(sheet, {
    header: 1,
    raw: false,
    defval: '',
    blankrows: false,
  });
  return parseWechatRows(rows);
}

/** 兼容旧版 CSV 导出（逗号分隔，可能为 GBK） */
export function parseWechatCsv(text: string): ParseResult {
  return parseWechatRows(parseCsv(text));
}

export function parseWechatRows(rows: Array<Array<string | number>>): ParseResult {
  const warnings: string[] = [];
  const headerIndex = rows.findIndex(
    (row) => row.some((cell) => String(cell).includes(HEADERS.time)) &&
      row.some((cell) => String(cell).includes(HEADERS.amount)),
  );
  if (headerIndex < 0) {
    return {
      drafts: [],
      warnings: ['未找到微信账单表头（需要包含「交易时间」与「金额(元)」）'],
    };
  }

  const headerRow = rows[headerIndex].map((cell) => String(cell).trim());
  const col = (key: string): number => headerRow.findIndex((h) => h.includes(key));
  const idx = {
    time: col(HEADERS.time),
    type: col(HEADERS.type),
    counterparty: col(HEADERS.counterparty),
    product: col(HEADERS.product),
    direction: col(HEADERS.direction),
    amount: col(HEADERS.amount),
    method: col(HEADERS.method),
    tradeNo: col(HEADERS.tradeNo),
    merchantNo: col(HEADERS.merchantNo),
    note: col(HEADERS.note),
  };

  const cell = (row: Array<string | number>, index: number): string =>
    index >= 0 && index < row.length ? String(row[index] ?? '').trim() : '';

  const drafts: TransactionDraft[] = [];
  let periodStart: string | undefined;
  let periodEnd: string | undefined;

  for (let i = headerIndex + 1; i < rows.length; i += 1) {
    const row = rows[i];
    const rawTime = cell(row, idx.time);
    if (!rawTime) continue;
    const occurredAt = normalizeDateTime(rawTime);
    if (!occurredAt) {
      warnings.push(`第 ${i + 1} 行时间无法识别：${rawTime}`);
      continue;
    }

    const amountText = cell(row, idx.amount).replace(/[¥￥]/g, '');
    const amountCents = tryYuanToCents(amountText);
    if (amountCents === null || amountCents === 0) {
      warnings.push(`第 ${i + 1} 行金额无法识别：${amountText}`);
      continue;
    }

    const rawDirection = cell(row, idx.direction);
    const txType = cell(row, idx.type);
    const counterparty = cell(row, idx.counterparty);
    const product = cell(row, idx.product);
    const note = cell(row, idx.note);
    const tradeNo = cell(row, idx.tradeNo);
    const merchantNo = cell(row, idx.merchantNo);
    const method = cell(row, idx.method);

    const direction = resolveDirection(rawDirection, txType);
    const { categoryId, reason } = classify({
      counterparty,
      product,
      txType,
      direction,
      occurredAt,
    });

    const hashKey = tradeNo && tradeNo !== '/'
      ? `wx:${tradeNo}`
      : buildDedupeHash(['wx', occurredAt, amountCents, counterparty, note || product]);

    drafts.push({
      occurredAt,
      amountCents: Math.abs(amountCents),
      direction,
      categoryId,
      counterparty: resolveDisplayName(counterparty, product),
      note: buildNote(product, note, method, txType),
      source: 'wechat',
      dedupeHash: hashKey,
      rawText: row.map((c) => String(c ?? '')).join(' | '),
      categoryReason: reason,
      tags: merchantNo && merchantNo !== '/' ? [`商户单号:${merchantNo}`] : undefined,
    });

    if (!periodStart || occurredAt < periodStart) periodStart = occurredAt;
    if (!periodEnd || occurredAt > periodEnd) periodEnd = occurredAt;
  }

  return {
    drafts,
    warnings,
    period: { start: periodStart, end: periodEnd },
  };
}

function resolveDirection(rawDirection: string, txType: string): Transaction['direction'] {
  if (NEUTRAL_TYPE_PATTERN.test(txType)) return 'neutral';
  if (rawDirection.includes('收入')) return 'income';
  if (rawDirection.includes('支出')) return 'expense';
  if (rawDirection === '/' || rawDirection === '') return 'neutral';
  return 'neutral';
}

/** 支付平台名：直接拿来当标题信息量太低，优先从商品名里取具体店铺 */
const PLATFORM_NAMES = new Set(['美团', '饿了么', '微信支付', '财付通', '支付宝', '京东', '拼多多']);

function resolveDisplayName(counterparty: string, product: string): string | undefined {
  const cleaned = cleanCounterparty(counterparty);
  if (!cleaned || cleaned === '/') return undefined;
  if (PLATFORM_NAMES.has(cleaned) && product && product !== '/') {
    const shop = product
      .split(/\s*[-–]\s*/)[0]
      .replace(/[（(][^）)]*[）)]/g, '')
      .trim();
    if (shop) return shop;
  }
  return cleaned;
}

function buildNote(product: string, note: string, method: string, txType: string): string {
  const parts: string[] = [];
  if (txType && txType !== '商户消费' && txType !== '/') parts.push(txType);
  if (product && product !== '/') parts.push(product);
  if (note && note !== '/') parts.push(note);
  if (method && method !== '/') parts.push(`支付方式：${method}`);
  return parts.join(' · ');
}

/** 极简 CSV 解析：支持双引号包裹、转义双引号、跨行字段 */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  const normalized = text.replace(/^\uFEFF/, '');

  for (let i = 0; i < normalized.length; i += 1) {
    const char = normalized[i];
    if (inQuotes) {
      if (char === '"') {
        if (normalized[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
      continue;
    }
    if (char === '"') {
      inQuotes = true;
    } else if (char === ',') {
      row.push(field);
      field = '';
    } else if (char === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (char === '\r') {
      // 忽略，交给 \n 处理
    } else {
      field += char;
    }
  }
  if (field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

/** 自动识别编码：优先 UTF-8，出现替换字符则按 GBK 重读 */
export function decodeTextBuffer(buffer: ArrayBuffer): string {
  const utf8 = new TextDecoder('utf-8').decode(buffer);
  if (!utf8.includes('\uFFFD')) return utf8;
  try {
    return new TextDecoder('gbk').decode(buffer);
  } catch {
    return utf8;
  }
}
