import { useState } from 'react';
import { Keyboard, ClipboardPaste } from 'lucide-react';
import { useUIStore } from '@/store/useUIStore';
import { Sheet } from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import { QuickEntryForm } from './QuickEntryForm';
import { ImportPanel } from './ImportPanel';

type Tab = 'manual' | 'import';

const TABS: Array<{ key: Tab; label: string; icon: typeof Keyboard }> = [
  { key: 'manual', label: '记一笔', icon: Keyboard },
  { key: 'import', label: '粘贴导入', icon: ClipboardPaste },
];

export function QuickEntrySheet() {
  const open = useUIStore((s) => s.quickEntryOpen);
  const prefill = useUIStore((s) => s.quickEntryPrefill);
  const closeQuickEntry = useUIStore((s) => s.closeQuickEntry);
  const [tab, setTab] = useState<Tab>('manual');

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!next) closeQuickEntry();
      }}
      title={tab === 'manual' ? '记一笔' : '粘贴导入'}
      description={tab === 'manual' ? '15 秒记完，分类自动按当前时段预选' : '先预览再入库，重复记录自动跳过'}
      className="h-[88vh] lg:h-auto lg:max-h-[86vh] lg:w-[560px] lg:rounded-2xl"
    >
      <div className="flex gap-1 border-b border-border px-3 pb-0 pt-1">
        {TABS.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key)}
            className={cn(
              'flex flex-1 items-center justify-center gap-1.5 border-b-2 px-3 py-2.5 text-sm transition',
              tab === item.key
                ? 'border-primary font-medium text-primary'
                : 'border-transparent text-muted hover:text-foreground',
            )}
          >
            <item.icon className="h-4 w-4" />
            {item.label}
          </button>
        ))}
      </div>

      <div className="min-h-full">
        {tab === 'manual' ? (
          <QuickEntryForm prefill={prefill} onSaved={() => closeQuickEntry()} />
        ) : (
          <ImportPanel onImported={closeQuickEntry} />
        )}
      </div>
    </Sheet>
  );
}
