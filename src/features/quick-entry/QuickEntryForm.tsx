import { useEffect, useMemo, useState } from 'react';
import { Check } from 'lucide-react';
import type { Account, Category, LocalDateTime, TransactionDraft } from '@/domain/models';
import { yuanToCents } from '@/domain/money';
import { MEAL_CATEGORY_BY_SLOT, mealSlotByTime } from '@/parsers/classify';
import { useLedgerStore } from '@/store/useLedgerStore';
import { toast } from '@/components/ui/toast';
import { Button } from '@/components/ui/button';
import { Input, Label, NativeSelect } from '@/components/ui/input';
import { CategoryIcon } from '@/components/CategoryIcon';
import { cn } from '@/lib/utils';
import { buildDedupeHash } from '@/lib/hash';

interface QuickEntryFormProps {
  prefill: { accountId?: string; categoryId?: string } | null;
  onSaved: (keepOpen: boolean) => void;
}

/** 支出常用分类顺序：餐段优先，其次是高频日常支出 */
const EXPENSE_PICKER_ORDER = [
  'cat_meal_breakfast',
  'cat_meal_lunch',
  'cat_meal_dinner',
  'cat_meal_supper',
  'cat_meal_snack',
  'cat_transport',
  'cat_shopping',
  'cat_home',
  'cat_telecom',
  'cat_medical',
  'cat_study',
  'cat_fun',
  'cat_social',
  'cat_fee',
  'cat_other_expense',
];

function toLocalInput(value: string): string {
  return value.slice(0, 16).replace(' ', 'T');
}

function fromLocalInput(value: string): LocalDateTime {
  const normalized = value.replace('T', ' ');
  return normalized.length === 16 ? `${normalized}:00` : normalized;
}

function nowLocalDateTime(): LocalDateTime {
  const now = new Date();
  const pad = (n: number) => n.toString().padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
}

export function QuickEntryForm({ prefill, onSaved }: QuickEntryFormProps) {
  const accounts = useLedgerStore((s) => s.accounts);
  const categories = useLedgerStore((s) => s.categories);
  const settings = useLedgerStore((s) => s.settings);
  const addDrafts = useLedgerStore((s) => s.addDrafts);
  const updateSettings = useLedgerStore((s) => s.updateSettings);

  const [direction, setDirection] = useState<'expense' | 'income'>('expense');
  const [amount, setAmount] = useState('');
  const [occurredAt, setOccurredAt] = useState<LocalDateTime>(nowLocalDateTime);
  const [categoryId, setCategoryId] = useState('');
  const [accountId, setAccountId] = useState('');
  const [counterparty, setCounterparty] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  const pickerCategories = useMemo(() => {
    if (direction === 'income') return categories.filter((c) => c.kind === 'income');
    return EXPENSE_PICKER_ORDER.map((id) => categories.find((c) => c.id === id)).filter(
      (c): c is Category => Boolean(c),
    );
  }, [categories, direction]);

  useEffect(() => {
    const defaultAccount =
      prefill?.accountId ??
      settings.lastAccountId ??
      accounts.find((a) => a.type === 'wechat')?.id ??
      accounts[0]?.id ??
      '';
    if (!accountId) setAccountId(defaultAccount);
  }, [prefill?.accountId, settings.lastAccountId, accounts, accountId]);

  useEffect(() => {
    if (prefill?.categoryId) {
      setCategoryId(prefill.categoryId);
      return;
    }
    if (direction === 'income') setCategoryId('cat_other_income');
    else setCategoryId(MEAL_CATEGORY_BY_SLOT[mealSlotByTime(occurredAt)]);
  }, [direction, occurredAt, prefill?.categoryId]);

  async function handleSave(keepOpen: boolean) {
    const cents = (() => {
      try {
        return yuanToCents(amount);
      } catch {
        return NaN;
      }
    })();
    if (!amount.trim() || Number.isNaN(cents)) {
      toast.warning('请输入正确的金额');
      return;
    }
    if (cents <= 0) {
      toast.warning('金额需要大于 0');
      return;
    }
    if (!accountId) {
      toast.warning('请选择账户');
      return;
    }

    const draft: TransactionDraft = {
      occurredAt,
      amountCents: cents,
      direction,
      categoryId: categoryId || (direction === 'income' ? 'cat_other_income' : 'cat_other_expense'),
      accountId,
      counterparty: counterparty.trim() || undefined,
      note: note.trim() || undefined,
      source: 'manual',
      dedupeHash: buildDedupeHash(['manual', occurredAt, cents, Math.random()]),
    };

    setSaving(true);
    try {
      await addDrafts([draft], accountId);
      await updateSettings({ lastAccountId: accountId, lastCategoryId: draft.categoryId });
      toast.success('已记一笔', `${(cents / 100).toFixed(2)} 元`);
      if (keepOpen) {
        setAmount('');
        setCounterparty('');
        setNote('');
        setOccurredAt(nowLocalDateTime());
      } else {
        onSaved(false);
      }
    } catch (error) {
      toast.error('保存失败', error instanceof Error ? error.message : undefined);
    } finally {
      setSaving(false);
    }
  }

  const selectedCategory = categories.find((c) => c.id === categoryId);

  return (
    <div className="flex min-h-full flex-col">
      <div className="px-4 pt-4">
        <div className="flex rounded-xl bg-surface p-1">
          {(['expense', 'income'] as const).map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setDirection(value)}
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

      <div className="px-4 pb-2 pt-4">
        <div className="flex items-end gap-2 border-b border-border pb-3">
          <span className="pb-2 text-2xl font-light text-muted">¥</span>
          <input
            autoFocus
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))}
            placeholder="0.00"
            className="tabular w-full bg-transparent text-4xl font-semibold tracking-tight outline-none placeholder:text-muted/30"
          />
        </div>
      </div>

      <div className="px-4 py-3">
        <span className="mb-2 block text-xs font-medium text-muted">分类</span>
        <div className="grid grid-cols-5 gap-2">
          {pickerCategories.map((category) => (
            <button
              key={category.id}
              type="button"
              onClick={() => setCategoryId(category.id)}
              className={cn(
                'flex flex-col items-center gap-1 rounded-xl border px-1 py-2 transition',
                categoryId === category.id
                  ? 'border-primary/60 bg-primary/10'
                  : 'border-transparent hover:bg-surface',
              )}
            >
              <CategoryIcon category={category} size="sm" />
              <span className="w-full truncate text-center text-[10px] leading-tight">
                {category.name}
              </span>
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 px-4 py-2">
        <div className="min-w-0">
          <Label>账户</Label>
          <NativeSelect value={accountId} onChange={(e) => setAccountId(e.target.value)}>
            {accounts.map((account: Account) => (
              <option key={account.id} value={account.id}>
                {account.name}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="min-w-0">
          <Label>时间</Label>
          <Input
            type="datetime-local"
            className="px-2 text-xs"
            value={toLocalInput(occurredAt)}
            onChange={(e) => setOccurredAt(fromLocalInput(e.target.value))}
          />
        </div>
      </div>

      <div className="px-4 py-2">
        <Label>商户 / 备注</Label>
        <div className="flex gap-2">
          <Input
            value={counterparty}
            onChange={(e) => setCounterparty(e.target.value)}
            placeholder="例如：美团外卖"
          />
          <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="备注（可选）" />
        </div>
      </div>

      {selectedCategory?.mealSlot && (
        <p className="px-4 pt-1 text-[11px] text-muted">将计入餐费统计 · {selectedCategory.name}</p>
      )}

      <div className="mt-auto flex gap-2 border-t border-border bg-card/95 px-4 py-3 backdrop-blur safe-bottom">
        <Button
          variant="secondary"
          className="flex-1"
          onClick={() => handleSave(true)}
          disabled={saving}
        >
          再记一笔
        </Button>
        <Button className="flex-[1.4]" onClick={() => handleSave(false)} disabled={saving}>
          <Check className="h-4 w-4" />
          {saving ? '保存中…' : '保存'}
        </Button>
      </div>
    </div>
  );
}
