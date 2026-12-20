import { useRef, useState } from 'react';
import {
  Archive,
  ChevronRight,
  Database,
  Download,
  Moon,
  Pencil,
  Plus,
  Sun,
  Trash2,
  TriangleAlert,
  Upload,
  Wallet,
} from 'lucide-react';
import type { Account, AccountType } from '@/domain/models';
import type { BackupPayload } from '@/db/repositories';
import { exportAll } from '@/db/repositories';
import { formatCents, yuanToCents } from '@/domain/money';
import { nowLocal } from '@/lib/datetime';
import { useAccountBalances } from '@/store/selectors';
import { useLedgerStore } from '@/store/useLedgerStore';
import { toast } from '@/components/ui/toast';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Label, NativeSelect } from '@/components/ui/input';
import { Sheet } from '@/components/ui/sheet';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

const ACCOUNT_TYPE_LABEL: Record<AccountType, string> = {
  wechat: '微信',
  alipay: '支付宝',
  cash: '现金',
  bank: '银行卡',
  credit: '信用卡',
  other: '其他',
};

interface AccountFormState {
  id?: string;
  name: string;
  type: AccountType;
  initialBalance: string;
  isLiability: boolean;
}

const EMPTY_FORM: AccountFormState = {
  name: '',
  type: 'wechat',
  initialBalance: '0',
  isLiability: false,
};

export function SettingsPage() {
  const balances = useAccountBalances();
  const accounts = useLedgerStore((s) => s.accounts);
  const settings = useLedgerStore((s) => s.settings);
  const transactions = useLedgerStore((s) => s.transactions);
  const updateSettings = useLedgerStore((s) => s.updateSettings);
  const updateAccount = useLedgerStore((s) => s.updateAccount);
  const addAccount = useLedgerStore((s) => s.addAccount);
  const importBackup = useLedgerStore((s) => s.importBackup);
  const resetAll = useLedgerStore((s) => s.resetAll);

  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<AccountFormState>(EMPTY_FORM);
  const [busy, setBusy] = useState(false);
  const [clearOpen, setClearOpen] = useState(false);
  const [clearing, setClearing] = useState(false);
  const importRef = useRef<HTMLInputElement>(null);

  function openCreate() {
    setForm({ ...EMPTY_FORM, id: undefined });
    setFormOpen(true);
  }

  function openEdit(account: Account) {
    setForm({
      id: account.id,
      name: account.name,
      type: account.type,
      initialBalance: (account.initialBalanceCents / 100).toFixed(2),
      isLiability: account.isLiability,
    });
    setFormOpen(true);
  }

  async function saveAccountForm() {
    if (!form.name.trim()) {
      toast.warning('请填写账户名称');
      return;
    }
    let initial = 0;
    try {
      initial = yuanToCents(form.initialBalance || '0');
    } catch {
      toast.error('初始余额格式不正确');
      return;
    }
    setBusy(true);
    try {
      if (form.id) {
        const current = accounts.find((a) => a.id === form.id);
        if (!current) return;
        await updateAccount({
          ...current,
          name: form.name.trim(),
          type: form.type,
          initialBalanceCents: initial,
          isLiability: form.isLiability,
        });
        toast.success('账户已更新');
      } else {
        await addAccount({
          name: form.name.trim(),
          type: form.type,
          initialBalanceCents: initial,
          isLiability: form.isLiability,
        });
        toast.success('账户已添加');
      }
      setFormOpen(false);
    } finally {
      setBusy(false);
    }
  }

  async function toggleArchive(account: Account) {
    await updateAccount({ ...account, archived: !account.archived });
    toast.info(account.archived ? '账户已启用' : '账户已归档');
  }

  async function handleExport() {
    const payload = await exportAll();
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `记账台备份-${nowLocal().slice(0, 10).replace(/-/g, '')}.json`;
    a.click();
    URL.revokeObjectURL(url);
    await updateSettings({ lastBackupAt: nowLocal() });
    toast.success('已导出备份', `共 ${payload.transactions.length} 笔流水`);
  }

  async function handleImportFile(file: File) {
    setBusy(true);
    try {
      const text = await file.text();
      const payload = JSON.parse(text) as BackupPayload;
      if (payload.version !== 1 || !Array.isArray(payload.transactions)) {
        toast.error('备份文件格式不正确');
        return;
      }
      const confirmed = window.confirm(
        `即将合并导入 ${payload.transactions.length} 笔流水。\n相同记录会覆盖，不会清空现有数据。继续？`,
      );
      if (!confirmed) return;
      await importBackup(payload, 'merge');
      toast.success('导入完成', `当前共 ${payload.transactions.length} 笔流水`);
    } catch (error) {
      toast.error('导入失败', error instanceof Error ? error.message : undefined);
    } finally {
      setBusy(false);
      if (importRef.current) importRef.current.value = '';
    }
  }

  async function handleReset() {
    setClearing(true);
    try {
      await resetAll();
      setClearOpen(false);
      toast.success('已清空全部数据', '已恢复默认账户与系统分类');
    } catch (error) {
      toast.error('清空失败', error instanceof Error ? error.message : undefined);
    } finally {
      setClearing(false);
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4">
      <header className="pt-1">
        <h1 className="text-xl font-semibold tracking-tight">我的</h1>
        <p className="text-xs text-muted">账户、外观与数据备份</p>
      </header>

      <Card>
        <CardHeader>
          <CardTitle>账户</CardTitle>
          <Button size="sm" variant="secondary" onClick={openCreate}>
            <Plus className="h-3.5 w-3.5" />
            新增
          </Button>
        </CardHeader>
        <CardContent className="px-2 pb-2 pt-2">
          {balances.length === 0 && <p className="px-2 py-4 text-xs text-muted">还没有账户</p>}
          {balances.map(({ account, balanceCents }) => (
            <div
              key={account.id}
              className={cn(
                'flex items-center gap-3 rounded-xl px-2 py-2.5',
                account.archived && 'opacity-50',
              )}
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/12 text-primary">
                <Wallet className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <p className="truncate text-sm font-medium">{account.name}</p>
                  <Badge>{ACCOUNT_TYPE_LABEL[account.type]}</Badge>
                  {account.isLiability && <Badge tone="danger">负债</Badge>}
                  {account.archived && <Badge>已归档</Badge>}
                </div>
                <p className="tabular text-[11px] text-muted">{formatCents(balanceCents)}</p>
              </div>
              <button
                type="button"
                onClick={() => openEdit(account)}
                className="rounded-lg p-1.5 text-muted hover:bg-surface hover:text-foreground"
                aria-label="编辑账户"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => void toggleArchive(account)}
                className="rounded-lg p-1.5 text-muted hover:bg-surface hover:text-foreground"
                aria-label={account.archived ? '启用账户' : '归档账户'}
              >
                <Archive className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>外观</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-3 gap-2 pt-2">
          {(
            [
              { value: 'dark', label: '深色', icon: Moon },
              { value: 'light', label: '浅色', icon: Sun },
              { value: 'system', label: '跟随系统', icon: ChevronRight },
            ] as const
          ).map((item) => (
            <button
              key={item.value}
              type="button"
              onClick={() => void updateSettings({ theme: item.value })}
              className={cn(
                'flex flex-col items-center gap-1.5 rounded-xl border py-3 text-xs transition',
                settings.theme === item.value
                  ? 'border-primary/60 bg-primary/10 text-primary'
                  : 'border-border text-muted hover:bg-surface',
              )}
            >
              <item.icon className="h-4 w-4" />
              {item.label}
            </button>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>记账偏好</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 pt-2">
          <label className="flex items-center justify-between gap-3">
            <span>
              <span className="block text-sm">中性交易计入余额</span>
              <span className="block text-[11px] text-muted">
                零钱通存取、信用卡还款这类资金搬运
              </span>
            </span>
            <input
              type="checkbox"
              checked={settings.includeNeutralInBalance}
              onChange={(e) => void updateSettings({ includeNeutralInBalance: e.target.checked })}
              className="h-5 w-5 accent-[var(--primary)]"
            />
          </label>
          <label className="flex items-center justify-between gap-3">
            <span>
              <span className="block text-sm">每日资产快照</span>
              <span className="block text-[11px] text-muted">用于生成净资产曲线，不影响记账</span>
            </span>
            <input
              type="checkbox"
              checked={settings.snapshotEnabled}
              onChange={(e) => void updateSettings({ snapshotEnabled: e.target.checked })}
              className="h-5 w-5 accent-[var(--primary)]"
            />
          </label>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>数据备份</CardTitle>
          <Badge tone={settings.lastBackupAt ? 'success' : 'warning'}>
            {settings.lastBackupAt ? `上次 ${settings.lastBackupAt.slice(5, 16)}` : '尚未备份'}
          </Badge>
        </CardHeader>
        <CardContent className="flex flex-col gap-2 pt-2">
          <p className="text-[11px] leading-relaxed text-muted">
            数据仅存放在本机浏览器。清理缓存、换设备或浏览器回收存储都可能导致丢失，建议每周导出一次，把文件存到网盘或发到自己的微信。
          </p>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" onClick={() => void handleExport()} disabled={busy}>
              <Download className="h-4 w-4" />
              导出备份
            </Button>
            <Button variant="secondary" onClick={() => importRef.current?.click()} disabled={busy}>
              <Upload className="h-4 w-4" />
              导入备份
            </Button>
            <input
              ref={importRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleImportFile(file);
              }}
            />
          </div>
          <div className="mt-1 flex items-center justify-between rounded-xl bg-surface px-3 py-2.5 text-[11px] text-muted">
            <span className="flex items-center gap-1.5">
              <Database className="h-3.5 w-3.5" />
              当前 {transactions.length} 笔流水 · {accounts.length} 个账户
            </span>
          </div>
        </CardContent>
      </Card>

      <Card className="border-danger/25">
        <CardHeader>
          <CardTitle className="text-danger">数据管理</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-2 pt-2">
          <p className="text-[11px] leading-relaxed text-muted">
            清空后所有流水、账户、资产快照和分类都会重置为初始状态，外观主题会保留。适合重新开始或整理测试数据。
          </p>
          <Button
            variant="danger"
            className="w-full"
            onClick={() => setClearOpen(true)}
            disabled={busy || clearing}
          >
            <Trash2 className="h-4 w-4" />
            一键清空数据
          </Button>
        </CardContent>
      </Card>

      <p className="pb-2 text-center text-[10px] text-muted/60">
        记账台 v0.1 · 本地优先 · 数据不经过任何服务器
      </p>

      <Sheet
        open={clearOpen}
        onOpenChange={(open) => {
          if (!clearing) setClearOpen(open);
        }}
        title="清空全部数据"
        description="此操作不可撤销，请确认"
      >
        <div className="flex flex-col gap-3 px-4 py-4">
          <div className="flex gap-3 rounded-xl border border-danger/25 bg-danger/8 px-3 py-3">
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-danger" />
            <div className="text-xs leading-relaxed text-muted">
              <p className="font-medium text-foreground">将被永久删除：</p>
              <p className="mt-1">
                {transactions.length} 笔流水 · {accounts.length} 个账户 · 全部资产快照
              </p>
              <p className="mt-1">
                账户会恢复为微信零钱、支付宝、现金三个默认账户，分类恢复为系统默认分类。
              </p>
            </div>
          </div>
          <Button
            variant="secondary"
            className="w-full"
            onClick={() => void handleExport()}
            disabled={clearing || busy}
          >
            <Download className="h-4 w-4" />
            清空前先导出备份
          </Button>
          <div className="mt-1 flex gap-2">
            <Button
              variant="secondary"
              className="flex-1"
              onClick={() => setClearOpen(false)}
              disabled={clearing}
            >
              取消
            </Button>
            <Button
              variant="danger"
              className="flex-1"
              onClick={() => void handleReset()}
              disabled={clearing}
            >
              <Trash2 className="h-4 w-4" />
              {clearing ? '清空中…' : '确认清空'}
            </Button>
          </div>
        </div>
      </Sheet>

      <Sheet
        open={formOpen}
        onOpenChange={setFormOpen}
        title={form.id ? '编辑账户' : '新增账户'}
        description="初始余额用于校准对账，后续余额由流水自动推导"
      >
        <div className="flex flex-col gap-3 px-4 py-4">
          <div>
            <Label>账户名称</Label>
            <Input
              value={form.name}
              onChange={(e) => setForm((s) => ({ ...s, name: e.target.value }))}
              placeholder="例如：微信零钱"
            />
          </div>
          <div>
            <Label>账户类型</Label>
            <NativeSelect
              value={form.type}
              onChange={(e) => setForm((s) => ({ ...s, type: e.target.value as AccountType }))}
            >
              {Object.entries(ACCOUNT_TYPE_LABEL).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div>
            <Label>初始余额（元）</Label>
            <Input
              inputMode="decimal"
              value={form.initialBalance}
              onChange={(e) => setForm((s) => ({ ...s, initialBalance: e.target.value }))}
            />
          </div>
          <label className="flex items-center justify-between gap-3 rounded-xl bg-surface px-3 py-2.5">
            <span className="text-sm">作为负债账户（信用卡等）</span>
            <input
              type="checkbox"
              checked={form.isLiability}
              onChange={(e) => setForm((s) => ({ ...s, isLiability: e.target.checked }))}
              className="h-5 w-5 accent-[var(--primary)]"
            />
          </label>
          <div className="mt-1 flex gap-2">
            <Button variant="secondary" className="flex-1" onClick={() => setFormOpen(false)}>
              取消
            </Button>
            <Button className="flex-1" onClick={() => void saveAccountForm()} disabled={busy}>
              保存
            </Button>
          </div>
        </div>
      </Sheet>
    </div>
  );
}
