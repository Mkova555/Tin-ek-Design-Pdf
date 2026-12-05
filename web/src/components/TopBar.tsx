import { FolderOpen } from 'lucide-react';
import { PdfTab } from '../types/pdf';
import { PWAInstallButton } from './PWAInstallButton';

interface TopBarProps {
  activeTab: PdfTab;
  onSelectTab: (tab: PdfTab) => void;
  onOpenFilesClick: () => void;
}

const NAV_TABS: Array<{ id: PdfTab; label: string }> = [
  { id: 'viewer', label: 'Preglednik' },
  { id: 'converter', label: 'Pretvarač' },
  { id: 'creator', label: 'Kreator' },
  { id: 'merge', label: 'Spajanje' }
];

export function TopBar({ activeTab, onSelectTab, onOpenFilesClick }: TopBarProps) {
  return (
    <header className="shrink-0 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
      <div className="h-12 md:h-14 px-3 sm:px-4 lg:px-6 flex items-center justify-between gap-2 md:gap-8">
        <button
          type="button"
          onClick={() => onSelectTab('viewer')}
          className="flex items-center gap-2 text-sm sm:text-base md:text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 rounded cursor-pointer"
        >
          <img
            src="./favicon.svg"
            alt=""
            className="w-6 h-6 rounded-md shrink-0"
            aria-hidden="true"
          />
          <span>Tinčekov-PDF</span>
        </button>

        <nav aria-label="Glavna navigacija" className="hidden md:flex items-center gap-6">
          {NAV_TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectTab(tab.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative py-4 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 cursor-pointer ${
                  isActive
                    ? 'text-red-700 dark:text-red-400'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {tab.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-0.5 bg-red-700 dark:bg-red-500"
                  />
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <PWAInstallButton />
          <button
            type="button"
            onClick={onOpenFilesClick}
            title="Otvori datoteku (Ctrl+O)"
            className="inline-flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3.5 md:px-4 py-1.5 md:py-2 text-[11px] sm:text-xs font-semibold text-white bg-red-700 hover:bg-red-800 dark:bg-red-600 dark:hover:bg-red-700 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 cursor-pointer"
          >
            <FolderOpen className="w-3.5 h-3.5 md:w-4 md:h-4 shrink-0" aria-hidden="true" />
            <span>Otvori datoteku</span>
          </button>
        </div>
      </div>

      <nav
        aria-label="Mobilna navigacija"
        className="md:hidden grid grid-cols-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40"
      >
        {NAV_TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectTab(tab.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative h-10 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                isActive
                  ? 'text-red-700 dark:text-red-400 bg-white dark:bg-slate-900'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {tab.label}
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-2 bottom-0 h-0.5 bg-red-700 dark:bg-red-500"
                />
              )}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
