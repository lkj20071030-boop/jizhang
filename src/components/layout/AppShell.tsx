import { NavLink, Outlet } from 'react-router-dom';
import { LayoutDashboard, ListOrdered, Settings, Plus, UtensilsCrossed, Wallet } from 'lucide-react';
import { useUIStore } from '@/store/useUIStore';
import { cn } from '@/lib/utils';

const NAV_ITEMS = [
  { to: '/', label: '首页', icon: LayoutDashboard },
  { to: '/transactions', label: '流水', icon: ListOrdered },
  { to: '/meals', label: '餐费', icon: UtensilsCrossed },
  { to: '/settings', label: '我的', icon: Settings },
];

function Sidebar() {
  const openQuickEntry = useUIStore((s) => s.openQuickEntry);
  return (
    <aside className="sticky top-0 hidden h-screen w-56 shrink-0 flex-col border-r border-border bg-surface/60 px-3 py-6 backdrop-blur lg:flex">
      <div className="mb-8 flex items-center gap-2.5 px-2">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/15 text-primary">
          <Wallet className="h-5 w-5" />
        </span>
        <div>
          <p className="text-sm font-semibold leading-tight">记账台</p>
          <p className="text-[11px] text-muted">本地优先 · 数据自持</p>
        </div>
      </div>

      <button
        type="button"
        onClick={() => openQuickEntry()}
        className="mb-6 flex h-10 items-center justify-center gap-1.5 rounded-xl bg-primary text-sm font-medium text-primary-foreground transition hover:brightness-110 active:scale-[0.98]"
      >
        <Plus className="h-4 w-4" />
        记一笔
      </button>

      <nav className="flex flex-col gap-1">
        {NAV_ITEMS.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/'}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm transition',
                isActive
                  ? 'bg-primary/12 font-medium text-primary'
                  : 'text-muted hover:bg-surface hover:text-foreground',
              )
            }
          >
            <item.icon className="h-4 w-4" />
            {item.label}
          </NavLink>
        ))}
      </nav>

      <p className="mt-auto px-2 text-[11px] leading-relaxed text-muted/70">
        数据保存在本机浏览器
        <br />
        请定期在「我的」中备份
      </p>
    </aside>
  );
}

function BottomNav() {
  const openQuickEntry = useUIStore((s) => s.openQuickEntry);
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/92 backdrop-blur-lg lg:hidden">
      <div className="safe-bottom mx-auto grid max-w-md grid-cols-5 items-end px-2 pt-1.5">
        {NAV_ITEMS.slice(0, 2).map((item) => (
          <NavItem key={item.to} {...item} />
        ))}
        <div className="flex justify-center">
          <button
            type="button"
            aria-label="记一笔"
            onClick={() => openQuickEntry()}
            className="-mt-5 flex items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg shadow-primary/25 transition active:scale-95"
            style={{ height: 52, width: 52 }}
          >
            <Plus className="h-6 w-6" />
          </button>
        </div>
        {NAV_ITEMS.slice(2).map((item) => (
          <NavItem key={item.to} {...item} />
        ))}
      </div>
    </nav>
  );
}

function NavItem({ to, label, icon: Icon }: (typeof NAV_ITEMS)[number]) {
  return (
    <NavLink
      to={to}
      end={to === '/'}
      className={({ isActive }) =>
        cn(
          'flex flex-col items-center gap-1 rounded-lg py-2 text-[10px] transition',
          isActive ? 'text-primary' : 'text-muted',
        )
      }
    >
      <Icon className="h-5 w-5" strokeWidth={1.9} />
      {label}
    </NavLink>
  );
}

export function AppShell() {
  return (
    <div className="mx-auto flex min-h-full w-full max-w-[1180px]">
      <Sidebar />
      <main className="min-h-screen w-full flex-1 px-4 pb-28 pt-3 lg:px-10 lg:pb-12 lg:pt-8">
        <Outlet />
      </main>
      <BottomNav />
    </div>
  );
}
