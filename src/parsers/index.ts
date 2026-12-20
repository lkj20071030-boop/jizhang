import * as XLSX from 'xlsx';
import type { ParseResult } from '@/domain/models';
import { parseAlipayCsv, parseAlipayRows } from './alipay';
import { parseFreeText } from './text';
import { decodeTextBuffer, parseWechatArrayBuffer, parseWechatCsv } from './wechat';

export type BillSource = 'wechat' | 'alipay' | 'text';

/** 统一入口：根据文件内容自动识别来源，识别失败回退到自由文本解析 */
export async function parseBillFile(file: File): Promise<ParseResult> {
  const buffer = await file.arrayBuffer();
  const lower = file.name.toLowerCase();

  if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
    const workbook = XLSX.read(buffer, { type: 'array', raw: false, cellDates: false });
    const sheetName = workbook.SheetNames[0];
    if (!sheetName) return { drafts: [], warnings: ['文件里没有工作表'] };
    const rows = XLSX.utils.sheet_to_json<Array<string | number>>(workbook.Sheets[sheetName], {
      header: 1,
      raw: false,
      defval: '',
      blankrows: false,
    });
    const flat = rows.slice(0, 30).flat().map((c) => String(c)).join(' ');
    if (/支付宝/.test(flat)) return parseAlipayRows(rows);
    if (/微信/.test(flat)) return parseWechatArrayBuffer(buffer);
    // 无法判断来源时，先按微信表头解析，再按支付宝表头解析
    const asWechat = parseWechatArrayBuffer(buffer);
    if (asWechat.drafts.length) return asWechat;
    return parseAlipayRows(rows);
  }

  const text = decodeTextBuffer(buffer);

  if (/支付宝交易记录|支付宝.*账单/.test(text.slice(0, 2000))) {
    return parseAlipayCsv(text);
  }
  if (/微信支付账单|交易时间.*交易类型/.test(text.slice(0, 4000))) {
    return parseWechatCsv(text);
  }
  return parseFreeText(text);
}
