import { ReactNode } from 'react';
import { PriorityLevel } from '../types/lexarhiv';

export function StatusPill({
  text,
  tone = 'neutral'
}: {
  text: string;
  tone?: 'emerald' | 'crimson' | 'amber' | 'brass' | 'navy' | 'neutral';
}) {
  const styles: Record<typeof tone, string> = {
    emerald: 'bg-[#D7EFE3] text-[#1E6B4B] dark:bg-[#1E6B4B]/25 dark:text-[#6EE7B7]',
    crimson: 'bg-[#F9DEDC] text-[#B3261E] dark:bg-[#B3261E]/25 dark:text-[#FCA5A5]',
    amber: 'bg-[#FEF0C7] text-[#C27803] dark:bg-[#C27803]/25 dark:text-[#FCD34D]',
    brass: 'bg-[#F6E8C8] text-[#422C00] dark:bg-[#B8862B]/25 dark:text-[#E5B85C]',
    navy: 'bg-[#D9E2F1] text-[#0F1E36] dark:bg-[#1D3354] dark:text-[#D9E2F1]',
    neutral: 'bg-[#ECE8DD] text-[#5A6577] dark:bg-[#1D2B42] dark:text-[#A7B2C4]'
  };

  return (
    <span
      className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap ${styles[tone]}`}
    >
      {text}
    </span>
  );
}

export function PriorityBadge({ priority }: { priority: PriorityLevel }) {
  if (priority === 'HIGH') return <StatusPill text="Hitno" tone="crimson" />;
  if (priority === 'MEDIUM') return <StatusPill text="Srednje" tone="amber" />;
  return <StatusPill text="Nisko" tone="navy" />;
}

export function LexEmptyState({
  title,
  subtitle,
  actionLabel,
  onAction
}: {
  title: string;
  subtitle: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="w-full rounded-2xl border border-[#D4CEC0] dark:border-[#2D3E59] bg-white dark:bg-[#131E31] p-6 sm:p-8 flex flex-col items-center text-center gap-3 shadow-sm">
      <img
        src="./images/img_empty_vault.jpg"
        alt={title}
        className="w-40 h-28 object-cover rounded-2xl border border-[#D4CEC0]/60 dark:border-[#2D3E59]"
      />
      <h3 className="font-editorial text-lg font-bold text-[#182230] dark:text-[#F1ECE1]">
        {title}
      </h3>
      <p className="max-w-md text-xs sm:text-sm text-[#5A6577] dark:text-[#A7B2C4] leading-relaxed">
        {subtitle}
      </p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-1 px-4 py-2 rounded-xl bg-[#0F1E36] hover:bg-[#1D3354] dark:bg-[#E5B85C] dark:hover:bg-[#d5a74d] text-white dark:text-[#0F1E36] text-xs font-semibold transition-colors cursor-pointer"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function LexModal({
  title,
  onClose,
  children,
  footer
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-[2px] p-4"
    >
      <div className="w-full max-w-lg max-h-[90vh] flex flex-col rounded-2xl bg-white dark:bg-[#131E31] border border-[#D4CEC0] dark:border-[#2D3E59] shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#D4CEC0]/70 dark:border-[#2D3E59] flex items-center justify-between gap-3">
          <h2 className="font-editorial text-lg font-bold text-[#182230] dark:text-[#F1ECE1]">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Zatvori dijalog"
            className="px-2 py-1 text-xs font-medium rounded-lg text-[#5A6577] hover:bg-slate-100 dark:text-[#A7B2C4] dark:hover:bg-[#1D2B42] cursor-pointer"
          >
            ✕
          </button>
        </div>
        <div className="p-5 overflow-y-auto space-y-3.5">{children}</div>
        {footer && (
          <div className="px-5 py-3.5 border-t border-[#D4CEC0]/70 dark:border-[#2D3E59] bg-[#F8F6F0]/60 dark:bg-[#0B1220]/60 flex items-center justify-end gap-2">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
