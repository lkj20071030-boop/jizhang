import type { Cents } from './models';

/**
 * 把用户输入的元金额解析成分。
 * 全程按字符串处理，避免 0.1 + 0.2 这类浮点误差。
 * 支持："12"、"12.3"、"12.34"、"1,234.56"、"¥12.30"、"12.345"（四舍五入到分）
 */
export function yuanToCents(input: string | number): Cents {
  const raw = typeof input === 'number' ? input.toString() : input;
  const cleaned = raw.replace(/[¥￥,\s]/g, '').replace(/^\+/, '');
  if (!cleaned || !/^-?\d*(\.\d*)?$/.test(cleaned)) {
    throw new Error(`无法识别的金额: ${raw}`);
  }
  const negative = cleaned.startsWith('-');
  const unsigned = negative ? cleaned.slice(1) : cleaned;
  const [intPart = '0', fracPart = ''] = unsigned.split('.');
  const frac = (fracPart + '000').slice(0, 3);
  let cents = Number(intPart || '0') * 100 + Number(frac.slice(0, 2));
  if (Number(frac[2]) >= 5) cents += 1;
  return negative ? -cents : cents;
}

/** 宽松解析：失败返回 null，用于账单解析场景 */
export function tryYuanToCents(input: string | number): Cents | null {
  try {
    const value = yuanToCents(input);
    return Number.isFinite(value) ? value : null;
  } catch {
    return null;
  }
}

/** 分转元字符串，固定两位小数，不带千分位 */
export function centsToYuan(cents: Cents): string {
  const negative = cents < 0;
  const abs = Math.abs(Math.round(cents));
  const int = Math.floor(abs / 100);
  const frac = (abs % 100).toString().padStart(2, '0');
  return `${negative ? '-' : ''}${int}.${frac}`;
}

/** 带千分位的展示金额 */
export function formatCents(cents: Cents, options: { sign?: boolean; symbol?: boolean } = {}): string {
  const { sign = false, symbol = false } = options;
  const negative = cents < 0;
  const abs = Math.abs(Math.round(cents));
  const int = Math.floor(abs / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const frac = (abs % 100).toString().padStart(2, '0');
  const prefix = negative ? '-' : sign ? '+' : '';
  return `${prefix}${symbol ? '¥' : ''}${int}.${frac}`;
}

/** 紧凑展示：超过一万显示「1.2万」 */
export function formatCentsCompact(cents: Cents): string {
  const yuan = Math.abs(cents) / 100;
  const prefix = cents < 0 ? '-' : '';
  if (yuan >= 10000) return `${prefix}${(yuan / 10000).toFixed(2)}万`;
  return `${prefix}${formatCents(Math.abs(cents))}`;
}

export function sumCents(values: Cents[]): Cents {
  return values.reduce((acc, v) => acc + v, 0);
}
