import { create } from 'zustand';

interface UIState {
  quickEntryOpen: boolean;
  quickEntryPrefill: { accountId?: string; categoryId?: string } | null;
  openQuickEntry: (prefill?: { accountId?: string; categoryId?: string }) => void;
  closeQuickEntry: () => void;
}

export const useUIStore = create<UIState>((set) => ({
  quickEntryOpen: false,
  quickEntryPrefill: null,
  openQuickEntry: (prefill) => set({ quickEntryOpen: true, quickEntryPrefill: prefill ?? null }),
  closeQuickEntry: () => set({ quickEntryOpen: false, quickEntryPrefill: null }),
}));
