import { useMemo, useState } from 'react';
import { Trash2 } from 'lucide-react';
import type { Transaction } from '@/domain/models';
import { centsToYuan, yuanToCents } from '@/domain/money';
import { nowLocal } from '@/lib/datetime';
import { useLedgerStore } from '@/store/useLedgerStore';
import { Button } from '@/components/ui/button';
import { Input, Label, NativeSelect, Textarea } from '@/components/ui/input';
import { Sheet } from '@/components/ui/sheet';
import { toast } from '@/components/ui/toast';
import { cn } from '@/lib/utils';

interface EditTransactionSheetProps {
  tx: Transaction;
  onClose: () => void;
}

const FALLBACK_CATEGORY = {
  expense: 'cat_other_expense',
  income: 'cat_other_income',
} as const;

function toDateTimeLocal(value: string): string {
  return value.slice(0, 16).replace(' ', 'T');
}

function fromDateTimeLocal(value: string): string {
  const normalized = value.replace('T', ' ');
  return normalized.length === 16 ? `${normalized}:00` : normalized;
}

export function EditTransactionSheet({ tx, onClose }: EditTransactionSheetProps) {
  const accounts = useLedgerStore((s) => s.accounts);
  const categories = useLedgerStore((s) => s.categories);
  const updateTransaction = useLedgerStore((s) => s.updateTransaction);
  const removeTransaction = useLedgerStore((s) => s.removeTransaction);

  const initialDirection = tx.direction === 'income' ? 'income' : 'expense';

  const [direction, setDirection] = useState<'expense' | 'income'>(initialDirection);
  const [amount, setAmount] = useState(() => centsToYuan(tx.amountCents));
  const [categoryId, setCategoryId] = useState(() => {
    const current = categories.find((c) => c.id === tx.categoryId);
    if (current && current.kind === initialDirection) return current.id;
    const fallback = categories.find((c) => c.id === FALLBACK_CATEGORY[initialDirection]);
    return fallback?.id ?? categories.find((c) => c.kind === initialDirection && !c.parentId)?.id ?? '';
  });
  const [accountId, setAccountId] = useState(tx.accountId);
  const [occurredAt, setOccurredAt] = useState(tx.occurredAt);
  const [counterparty, setCounterparty] = useState(tx.counterparty ?? '');
  const [note, setNote] = useState(tx.note ?? '');
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deletePending, setDeletePending] = useState(false);

  const categoryGroups = useMemo(() => {
    const scoped = categories.filter((c) => c.kind === direction);
    const tops = scoped
      .filter((c) => !c.parentId)
      .sort((a, b) => a.sortOrder - b.sortOrder);
    return tops.map((top) => ({
      top,
      children: scoped
        .filter((c) => c.parentId === top.id)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    }));
  }, [categories, direction]);

  const isConverted = tx.direction === 'transfer' || tx.direction === 'neutral';

  function changeDirection(next: 'expense' | 'income') {
    if (next === direction) return;
    setDirection(next);
    const current = categories.find((c) => c.id === categoryId);
    if (current?.kind === next) return;
    const fallback = categories.find((c) => c.id === FALLBACK_CATEGORY[next]);
    setCategoryId(fallback?.id ?? categories.find((c) => c.kind === next && !c.parentId)?.id ?? '');
  }

  async function handleSave() {
    if (!occurredAt) {
      toast.error('请选择交易时间');
      return;
    }
    let cents = 0;
    try {
      cents = yuanToCents(amount);
    } catch {
      toast.error('金额格式不正确', '请输入数字，例如 32.50');
      return;
    }
    if (cents <= 0) {
      toast.error('金额需要大于 0');
      return;
    }
    if (!accountId) {
      toast.error('请选择账户');
      return;
    }
    if (!categoryId) {
      toast.error('请选择分类');
      return;
    }

    setSaving(true);
    try {
      await updateTransaction({
        ...tx,
        amountCents: cents,
        direction,
        categoryId,
        accountId,
        occurredAt: fromDateTimeLocal(occurredAt),
        counterparty: counterparty.trim() || undefined,
        note: note.trim() || undefined,
        transferPeerAccountId: undefined,
        updatedAt: nowLocal(),
      });
      toast.success('已保存修改');
      onClose();
    } catch (error) {
      toast.error('保存失败', error instanceof Error ? error.message : undefined);
      setSaving(false);
    }
  }

  async function handleDelete() {
    setDeleting(true);
    try {
      await removeTransaction(tx.id);
      toast.success('已删除这条流水');
      onClose();
    } catch (error) {
      toast.error('删除失败', error instanceof Error ? error.message : undefined);
      setDeleting(false);
    }
  }

  const busy = saving || deleting;

  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
      title="编辑流水"
      description="修改金额、方向与分类，保存后立即生效"
      variant="bottom"
    >
      <div className="space-y-4 px-4 pb-2 pt-4">
        <div>
          <Label htmlFor="edit-amount">金额</Label>
          <div className="flex items-center gap-2 rounded-xl border border-border bg-surface px-3 transition focus-within:border-primary/70 focus-within:ring-2 focus-within:ring-primary/20">
            <span className="text-sm text-muted">¥</span>
            <input
              id="edit-amount"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))}
              placeholder="0.00"
              className="tabular h-11 w-full bg-transparent text-xl font-semibold outline-none placeholder:text-muted/40"
            />
          </div>
        </div>

        <div>
          <Label>方向</Label>
          <div className="flex rounded-xl bg-surface p-1">
            {(['expense', 'income'] as const).map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => changeDirection(value)}
                className={cn(
                  'flex-1 rounded-lg py-2 text-sm font-medium transition',
                  direction === value
                    ? 'bg-card text-foreground shadow-sm'
                    : 'text-muted hover:text-foreground',
                )}
              >
                {value === 'expense' ? '支出' : '收入'}
              </button>
            ))}
          </div>
        </div>

        {isConverted && (
          <p className="rounded-lg border border-warning/25 bg-warning/10 px-3 py-2 text-[11px] leading-relaxed text-warning">
            该记录原为{tx.direction === 'transfer' ? '账户转账' : '中性交易'}，保存后将按收支记录处理。
          </p>
        )}

        <div>
          <Label htmlFor="edit-category">分类</Label>
          <NativeSelect
            id="edit-category"
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
          >
            {categoryGroups.map(({ top, children }) =>
              children.length > 0 ? (
                <optgroup key={top.id} label={top.name}>
                  <option value={top.id}>{top.name}</option>
                  {children.map((child) => (
                    <option key={child.id} value={child.id}>
                      {child.name}
                    </option>
                  ))}
                </optgroup>
              ) : (
                <option key={top.id} value={top.id}>
                  {top.name}
                </option>
              ),
            )}
          </NativeSelect>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="edit-account">账户</Label>
            <NativeSelect
              id="edit-account"
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
            >
              {accounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div>
            <Label htmlFor="edit-time">时间</Label>
            <Input
              id="edit-time"
              type="datetime-local"
              value={toDateTimeLocal(occurredAt)}
              onChange={(e) => setOccurredAt(fromDateTimeLocal(e.target.value))}
            />
          </div>
        </div>

        <div>
          <Label htmlFor="edit-counterparty">交易对方</Label>
          <Input
            id="edit-counterparty"
            value={counterparty}
            onChange={(e) => setCounterparty(e.target.value)}
            placeholder="例如：美团外卖"
          />
        </div>

        <div>
          <Label htmlFor="edit-note">备注</Label>
          <Textarea
            id="edit-note"
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="备注（可选）"
          />
        </div>
      </div>

      <div className="sticky bottom-0 border-t border-border bg-card/95 px-4 py-3 backdrop-blur safe-bottom">
        {deletePending ? (
          <div className="space-y-2">
            <p className="text-center text-xs text-muted">删除后无法恢复，确认删除这笔流水？</p>
            <div className="flex gap-2">
              <Button
                variant="secondary"
                className="flex-1"
                onClick={() => setDeletePending(false)}
                disabled={busy}
              >
                取消
              </Button>
              <Button variant="danger" className="flex-1" onClick={handleDelete} disabled={busy}>
                {deleting ? '删除中…' : '确认删除'}
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex gap-2">
            <Button
              variant="ghost"
              className="text-danger hover:bg-danger/10 hover:text-danger"
              onClick={() => setDeletePending(true)}
              disabled={busy}
            >
              <Trash2 className="h-4 w-4" />
              删除
            </Button>
            <Button className="flex-1" onClick={handleSave} disabled={busy}>
              {saving ? '保存中…' : '保存'}
            </Button>
          </div>
        )}
      </div>
    </Sheet>
  );
}
