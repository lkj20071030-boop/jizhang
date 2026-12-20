import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface SheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: string;
  description?: string;
  children: ReactNode;
  /** 底部弹层（移动端默认）或居中弹窗 */
  variant?: 'bottom' | 'center';
  className?: string;
}

/** 移动端优先的弹层：底部滑出，桌面端居中 */
export function Sheet({
  open,
  onOpenChange,
  title,
  description,
  children,
  variant = 'bottom',
  className,
}: SheetProps) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] animate-fade-in" />
        <DialogPrimitive.Content
          className={cn(
            'fixed z-50 flex flex-col border border-border bg-card shadow-2xl outline-none',
            variant === 'bottom'
              ? 'inset-x-0 bottom-0 max-h-[88vh] rounded-t-2xl animate-slide-up'
              : 'left-1/2 top-1/2 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-2xl animate-fade-in',
            className,
          )}
        >
          {(title || description) && (
            <div className="flex items-start justify-between gap-4 border-b border-border px-4 py-3.5">
              <div>
                {title && (
                  <DialogPrimitive.Title className="text-base font-semibold">{title}</DialogPrimitive.Title>
                )}
                {description && (
                  <DialogPrimitive.Description className="mt-0.5 text-xs text-muted">
                    {description}
                  </DialogPrimitive.Description>
                )}
              </div>
              <DialogPrimitive.Close className="rounded-lg p-1.5 text-muted transition hover:bg-surface hover:text-foreground">
                <X className="h-4 w-4" />
              </DialogPrimitive.Close>
            </div>
          )}
          <div className="flex-1 overflow-y-auto overscroll-contain">{children}</div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
