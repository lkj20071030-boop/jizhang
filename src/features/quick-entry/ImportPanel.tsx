import { useMemo, useRef, useState } from 'react';
import { Check, ClipboardPaste, FileSpreadsheet, Loader2, Upload } from 'lucide-react';
import type { AccountType, ParseResult, TransactionDraft } from '@/domain/models';
import { formatCents } from '@/domain/money';
import { existingHashes } from '@/db/repositories';
import { classify } from '@/parsers/classify';
import { useLedgerStore } from '@/store/useLedgerStore';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { NativeSelect, Textarea } from '@/components/ui/input';
import { toast } from '@/components/ui/toast';
import { cn } from '@/lib/utils';

interface ImportPanelProps {
  onImported: () => void;
}

type DraftRow = TransactionDraft & { duplicated: boolean };

export function ImportPanel({ onImported }: ImportPanelProps) {
  const accounts = useLedgerStore((s) => s.accounts);
  const categories = useLedgerStore((s) => s.categories);
  const settings = useLedgerStore((s) => s.settings);
  const addDrafts = useLedgerStore((s) => s.addDrafts);

  const [text, setText] = useState('');
  const [rows, setRows] = useState<DraftRow[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [excluded, setExcluded] = useState<Set<number>>(new Set());
  const [accountId, setAccountId] = useState(
    settings.lastAccountId ?? accounts.find((a) => a.type === 'wechat')?.id ?? accounts[0]?.id ?? '',
  );
  const [loading, setLoading] = useState(false);
  const [importing, setImporting] = useState(false);
  const [directionMode, setDirectionMode] = useState<'auto' | 'expense' | 'income'>('auto');
  const fileRef = useRef<HTMLInputElement>(null);

  const selectedCount = rows.length - excluded.size;

  const accountMap = useMemo(() => {
    const map = new Map<AccountType, string>();
    accounts.forEach((a) => {
      if (!map.has(a.type)) map.set(a.type, a.id);
    });
    return map;
  }, [accounts]);

  async function applyResult(result: ParseResult, hintFallback: string) {
    const hashSet = await existingHashes();
    const mapped: DraftRow[] = result.drafts.map((draft) => ({
      ...draft,
      accountId:
        (draft.accountTypeHint ? accountMap.get(draft.accountTypeHint) : undefined) ?? hintFallback,
      duplicated: hashSet.has(draft.dedupeHash),
    }));
    const dupIndexes = new Set<number>();
    mapped.forEach((row, index) => {
      if (row.duplicated) dupIndexes.add(index);
    });
    setRows(mapped);
    setExcluded(dupIndexes);
    setWarnings(result.warnings);
    if (mapped.length === 0) {
      toast.warning('没有解析到可导入的记录', result.warnings[0]);
    } else {
      toast.success(`解析到 ${mapped.length} 笔`, dupIndexes.size ? `其中 ${dupIndexes.size} 笔疑似重复` : undefined);
    }
  }

  async function handleParseText() {
    if (!text.trim()) {
      toast.warning('请先粘贴内容');
      return;
    }
    setLoading(true);
    try {
      const { parseFreeText } = await import('@/parsers/text');
      await applyResult(
        parseFreeText(text, {
          directionOverride: directionMode === 'auto' ? undefined : directionMode,
        }),
        accountId,
      );
    } catch (error) {
      toast.error('解析失败', error instanceof Error ? error.message : undefined);
    } finally {
      setLoading(false);
    }
  }

  async function handleFile(file: File) {
    setLoading(true);
    try {
      const { parseBillFile } = await import('@/parsers');
      await applyResult(await parseBillFile(file), accountId);
    } catch (error) {
      toast.error('文件解析失败', error instanceof Error ? error.message : undefined);
    } finally {
      setLoading(false);
    }
  }

  async function readClipboard() {
    try {
      const content = await navigator.clipboard.readText();
      if (!content.trim()) {
        toast.info('剪贴板里没有文字');
        return;
      }
      setText(content);
      setLoading(true);
      const { parseFreeText } = await import('@/parsers/text');
      await applyResult(
        parseFreeText(content, {
          directionOverride: directionMode === 'auto' ? undefined : directionMode,
        }),
        accountId,
      );
    } catch {
      toast.warning('无法读取剪贴板', '请在下方输入框长按手动粘贴');
    } finally {
      setLoading(false);
    }
  }

  async function handleImport() {
    const chosen = rows.filter((_, index) => !excluded.has(index));
    if (!chosen.length) {
      toast.warning('没有选中任何记录');
      return;
    }
    setImporting(true);
    try {
      await addDrafts(
        chosen.map((row) => ({
          occurredAt: row.occurredAt,
          amountCents: row.amountCents,
          direction: row.direction,
          categoryId: row.categoryId,
          accountId: row.accountId || accountId,
          counterparty: row.counterparty,
          note: row.note,
          tags: row.tags,
          source: row.source,
          dedupeHash: row.dedupeHash,
          rawText: row.rawText,
        })),
        accountId,
      );
      toast.success(`已导入 ${chosen.length} 笔`);
      setRows([]);
      setWarnings([]);
      setText('');
      setExcluded(new Set());
      onImported();
    } catch (error) {
      toast.error('导入失败', error instanceof Error ? error.message : undefined);
    } finally {
      setImporting(false);
    }
  }

  function toggleRow(index: number) {
    setExcluded((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  }

  /** 预览里手动改单条方向，并按新方向重新匹配分类 */
  function changeRowDirection(index: number, next: TransactionDraft['direction']) {
    setRows((prev) =>
      prev.map((item, i) => {
        if (i !== index) return item;
        const { categoryId, reason: categoryReason } = classify({
          counterparty: item.counterparty,
          product: item.note,
          direction: next,
          occurredAt: item.occurredAt,
        });
        return { ...item, direction: next, categoryId, categoryReason };
      }),
    );
  }

  /** 整批切换为收入/支出，中性资金搬运保持原样 */
  function changeAllDirection(next: 'expense' | 'income') {
    setRows((prev) =>
      prev.map((item) => {
        if (item.direction === 'neutral' || item.direction === next) return item;
        const { categoryId, reason: categoryReason } = classify({
          counterparty: item.counterparty,
          product: item.note,
          direction: next,
          occurredAt: item.occurredAt,
        });
        return { ...item, direction: next, categoryId, categoryReason };
      }),
    );
  }

  if (rows.length > 0) {
    return (
      <div className="flex min-h-full flex-col">
        <div className="sticky top-0 z-10 border-b border-border bg-card/95 px-4 py-3 backdrop-blur">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs text-muted">
              共 <span className="font-semibold text-foreground">{rows.length}</span> 笔 · 已选{' '}
              <span className="font-semibold text-primary">{selectedCount}</span> 笔
            </div>
            <div className="flex flex-wrap gap-0.5">
              <button
                type="button"
                className="rounded-lg px-2 py-1 text-xs text-muted hover:bg-surface"
                onClick={() => setExcluded(new Set())}
              >
                全选
              </button>
              <button
                type="button"
                className="rounded-lg px-2 py-1 text-xs text-muted hover:bg-surface"
                onClick={() =>
                  setExcluded(
                    new Set(rows.map((row, index) => (row.duplicated ? index : -1)).filter((i) => i >= 0)),
                  )
                }
              >
                仅非重复
              </button>
              <button
                type="button"
                className="rounded-lg px-2 py-1 text-xs text-muted hover:bg-surface"
                onClick={() => changeAllDirection('expense')}
              >
                全支出
              </button>
              <button
                type="button"
                className="rounded-lg px-2 py-1 text-xs text-success hover:bg-surface"
                onClick={() => changeAllDirection('income')}
              >
                全收入
              </button>
            </div>
          </div>
          <div className="mt-2">
            <NativeSelect value={accountId} onChange={(e) => setAccountId(e.target.value)}>
              {accounts.map((account) => (
                <option key={account.id} value={account.id}>
                  默认账户：{account.name}
                </option>
              ))}
            </NativeSelect>
          </div>
        </div>

        {warnings.length > 0 && (
          <div className="mx-4 mt-3 rounded-xl border border-warning/25 bg-warning/8 px-3 py-2 text-[11px] leading-relaxed text-warning">
            {warnings.slice(0, 3).join('；')}
            {warnings.length > 3 && ` 等 ${warnings.length} 条提示`}
          </div>
        )}

        <div className="flex-1 divide-y divide-border/60 px-2 py-2">
          {rows.map((row, index) => {
            const checked = !excluded.has(index);
            const category = categories.find((c) => c.id === row.categoryId);
            return (
              <div
                key={`${row.dedupeHash}_${index}`}
                className={cn('flex gap-2 rounded-lg px-2 py-2.5', !checked && 'opacity-45')}
              >
                <button
                  type="button"
                  onClick={() => toggleRow(index)}
                  className={cn(
                    'mt-1 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition',
                    checked ? 'border-primary bg-primary text-primary-foreground' : 'border-border',
                  )}
                  aria-label={checked ? '取消选择' : '选择'}
                >
                  {checked && <Check className="h-3 w-3" strokeWidth={3} />}
                </button>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="truncate text-sm font-medium">
                      {row.counterparty || category?.name || '未命名'}
                    </p>
                    <p
                      className={cn(
                        'tabular shrink-0 text-sm font-semibold',
                        row.direction === 'income' ? 'text-success' : 'text-foreground',
                      )}
                    >
                      {row.direction === 'income' ? '+' : row.direction === 'expense' ? '-' : ''}
                      {formatCents(row.amountCents)}
                    </p>
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-muted">
                    <span className="tabular">{row.occurredAt.slice(5, 16)}</span>
                    <span>{accounts.find((a) => a.id === row.accountId)?.name}</span>
                    {row.duplicated && <Badge tone="warning">已存在</Badge>}
                    {row.direction === 'neutral' && <Badge>资金搬运</Badge>}
                  </div>
                  <div className="mt-1.5 flex items-center gap-2">
                    <NativeSelect
                      value={row.direction}
                      onChange={(e) =>
                        changeRowDirection(index, e.target.value as TransactionDraft['direction'])
                      }
                      className={cn(
                        'h-7 w-[76px] shrink-0 px-2 text-[11px]',
                        row.direction === 'income' && 'text-success',
                      )}
                    >
                      <option value="expense">支出</option>
                      <option value="income">收入</option>
                      {row.direction === 'neutral' && <option value="neutral">资金搬运</option>}
                    </NativeSelect>
                    {row.direction === 'neutral' ? (
                      <span className="text-[11px] text-muted">不计入收支与余额</span>
                    ) : (
                      <>
                        <span
                          className="inline-block h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: category?.color ?? '#64748b' }}
                        />
                        <NativeSelect
                          value={row.categoryId}
                          onChange={(e) =>
                            setRows((prev) =>
                              prev.map((item, i) =>
                                i === index ? { ...item, categoryId: e.target.value } : item,
                              ),
                            )
                          }
                          className="h-7 flex-1 px-2 text-[11px]"
                        >
                          {categories
                            .filter(
                              (c) =>
                                c.kind === (row.direction === 'income' ? 'income' : 'expense') &&
                                c.id !== 'cat_transfer' &&
                                c.id !== 'cat_neutral',
                            )
                            .map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.parentId ? '\u3000' : ''}
                                {c.name}
                              </option>
                            ))}
                        </NativeSelect>
                      </>
                    )}
                  </div>
                  {row.categoryReason && (
                    <p className="mt-1 truncate text-[10px] text-muted/70">{row.categoryReason}</p>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="sticky bottom-0 flex gap-2 border-t border-border bg-card/95 px-4 py-3 backdrop-blur safe-bottom">
          <Button variant="secondary" className="flex-1" onClick={() => setRows([])}>
            重新解析
          </Button>
          <Button className="flex-[1.4]" onClick={handleImport} disabled={importing || !selectedCount}>
            <Upload className="h-4 w-4" />
            {importing ? '导入中…' : `导入 ${selectedCount} 笔`}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-full flex-col gap-3 px-4 py-4">
      <div className="grid grid-cols-2 gap-2">
        <Button variant="secondary" onClick={readClipboard} disabled={loading}>
          <ClipboardPaste className="h-4 w-4" />
          读剪贴板
        </Button>
        <Button variant="secondary" onClick={() => fileRef.current?.click()} disabled={loading}>
          <FileSpreadsheet className="h-4 w-4" />
          选账单文件
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept=".xlsx,.xls,.csv,.txt"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void handleFile(file);
            e.target.value = '';
          }}
        />
      </div>

      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-muted">文本解析方向</span>
        <div className="flex rounded-lg bg-surface p-0.5">
          {(
            [
              { value: 'auto', label: '自动识别' },
              { value: 'expense', label: '支出' },
              { value: 'income', label: '收入' },
            ] as const
          ).map((item) => (
            <button
              key={item.value}
              type="button"
              onClick={() => setDirectionMode(item.value)}
              className={cn(
                'rounded-md px-2.5 py-1 text-[11px] transition',
                directionMode === item.value
                  ? item.value === 'income'
                    ? 'bg-success/15 font-medium text-success'
                    : 'bg-card font-medium text-foreground shadow-sm'
                  : 'text-muted hover:text-foreground',
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <Textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={8}
        placeholder={
          '粘贴微信/支付宝账单文本，或每行输入一笔：\n午饭 28\n昨天打车 12.5 现金\n收到工资 8000\n退款 29.9'
        }
      />

      <p className="text-[11px] leading-relaxed text-muted">
        支持的格式：微信/支付宝账单（xlsx/csv）、每行一笔的文本（支出、收入均可）。解析后可逐条修改方向与分类，导入前自动去重。
      </p>

      <Button onClick={handleParseText} disabled={loading}>
        {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        {loading ? '解析中…' : '解析预览'}
      </Button>
    </div>
  );
}
