import dayjs from 'dayjs';

export const DATETIME_FORMAT = 'YYYY-MM-DD HH:mm:ss';
export const DATE_FORMAT = 'YYYY-MM-DD';

export function nowLocal(): string {
  return dayjs().format(DATETIME_FORMAT);
}

export function todayLocal(): string {
  return dayjs().format(DATE_FORMAT);
}

/** 容错解析账单里的时间：2026-12-20 20:45:55 / 2026/12/20 20:45 / 2026年12月20日 20:45 */
export function normalizeDateTime(input: string): string | null {
  const cleaned = input
    .trim()
    .replace(/年|月/g, '-')
    .replace(/日/g, '')
    .replace(/\//g, '-')
    .replace(/\s+/g, ' ');
  const parsed = dayjs(cleaned);
  if (!parsed.isValid()) return null;
  return parsed.format(DATETIME_FORMAT);
}

export function formatDateLabel(date: string): string {
  const d = dayjs(date);
  if (!d.isValid()) return date;
  const today = dayjs().startOf('day');
  const target = d.startOf('day');
  const diff = target.diff(today, 'day');
  if (diff === 0) return '今天';
  if (diff === -1) return '昨天';
  if (d.year() === dayjs().year()) return d.format('M月D日');
  return d.format('YYYY年M月D日');
}

export function formatWeekday(date: string): string {
  const labels = ['日', '一', '二', '三', '四', '五', '六'];
  return `周${labels[dayjs(date).day()]}`;
}

export function monthLabel(month: string): string {
  const d = dayjs(`${month}-01`);
  return d.isValid() ? d.format('YYYY年M月') : month;
}
