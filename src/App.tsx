import { useEffect } from 'react';
import { HashRouter, Route, Routes } from 'react-router-dom';
import { AppShell } from '@/components/layout/AppShell';
import { Toaster } from '@/components/ui/toast';
import { useLedgerStore } from '@/store/useLedgerStore';
import { DashboardPage } from '@/features/dashboard/DashboardPage';
import { TransactionsPage } from '@/features/transactions/TransactionsPage';
import { MealsPage } from '@/features/meals/MealsPage';
import { SettingsPage } from '@/features/settings/SettingsPage';
import { QuickEntrySheet } from '@/features/quick-entry/QuickEntrySheet';

function applyTheme(theme: 'dark' | 'light' | 'system') {
  const prefersDark =
    theme === 'dark' ||
    (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', prefersDark);
  const meta = document.querySelector('meta[name="theme-color"]');
  meta?.setAttribute('content', prefersDark ? '#060b14' : '#f4f7fb');
}

function SplashScreen({ error }: { error?: string }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 px-8 text-center">
      {error ? (
        <>
          <p className="text-base font-semibold text-danger">数据加载失败</p>
          <p className="text-sm text-muted">{error}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-2 rounded-xl bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
          >
            重新加载
          </button>
        </>
      ) : (
        <>
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-border border-t-primary" />
          <p className="text-sm text-muted">正在读取本地账本…</p>
        </>
      )}
    </div>
  );
}

export default function App() {
  const init = useLedgerStore((s) => s.init);
  const status = useLedgerStore((s) => s.status);
  const error = useLedgerStore((s) => s.error);
  const theme = useLedgerStore((s) => s.settings.theme);

  useEffect(() => {
    void init();
  }, [init]);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  if (status === 'idle' || status === 'loading') return <SplashScreen />;
  if (status === 'error') return <SplashScreen error={error} />;

  return (
    <>
      <HashRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <Routes>
          <Route element={<AppShell />}>
            <Route index element={<DashboardPage />} />
            <Route path="transactions" element={<TransactionsPage />} />
            <Route path="meals" element={<MealsPage />} />
            <Route path="settings" element={<SettingsPage />} />
          </Route>
        </Routes>
      </HashRouter>
      <QuickEntrySheet />
      <Toaster />
    </>
  );
}
