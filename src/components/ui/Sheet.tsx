import { useEffect } from 'react';
import type { ReactNode } from 'react';

interface Props {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
}

export default function Sheet({ open, onClose, title, children }: Props) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end">
      <div
        className="absolute inset-0 bg-black/40"
        onClick={onClose}
      />
      <div className="relative w-full max-w-[430px] mx-auto bg-card rounded-t-card max-h-[80vh] overflow-hidden flex flex-col animate-[slideUp_200ms_ease-out]">
        <div className="flex items-center justify-between px-4 h-12 border-b border-border">
          <span className="w-10" />
          {title && <span className="font-medium text-text-primary">{title}</span>}
          <button
            onClick={onClose}
            className="w-10 h-10 flex items-center justify-center text-text-muted hover:text-text-primary transition-colors"
            aria-label="关闭"
          >
            ✕
          </button>
        </div>
        <div className="flex-1 overflow-auto">{children}</div>
      </div>
    </div>
  );
}
