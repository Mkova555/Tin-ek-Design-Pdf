import { useEffect, useState } from 'react';
import { CheckCircle2, Download, Laptop, MonitorSmartphone, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

declare global {
  interface Window {
    __tincekovDeferredPrompt?: BeforeInstallPromptEvent | null;
  }
}

export function PWAInstallButton() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(
    () => (typeof window !== 'undefined' ? window.__tincekovDeferredPrompt ?? null : null)
  );
  const [isInstalled, setIsInstalled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as { standalone?: boolean }).standalone === true
    );
  });
  const [showGuide, setShowGuide] = useState(false);
  const [dismissedBanner, setDismissedBanner] = useState(false);

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      const promptEvent = e as BeforeInstallPromptEvent;
      window.__tincekovDeferredPrompt = promptEvent;
      setDeferredPrompt(promptEvent);
    };
    const onInstalled = () => {
      window.__tincekovDeferredPrompt = null;
      setDeferredPrompt(null);
      setIsInstalled(true);
      setShowGuide(false);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const triggerInstall = async () => {
    const prompt = deferredPrompt ?? window.__tincekovDeferredPrompt;
    if (!prompt) {
      setShowGuide(true);
      return;
    }
    try {
      await prompt.prompt();
      const { outcome } = await prompt.userChoice;
      window.__tincekovDeferredPrompt = null;
      setDeferredPrompt(null);
      if (outcome === 'accepted') {
        setIsInstalled(true);
        setShowGuide(false);
      }
    } catch {
      setShowGuide(true);
    }
  };

  if (isInstalled) {
    return (
      <span
        className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-slate-100 dark:bg-slate-800 text-emerald-700 dark:text-emerald-400 border border-slate-200 dark:border-slate-700 whitespace-nowrap shrink-0"
        title="Aplikacija je instalirana na ovom uređaju i radi offline"
      >
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Instalirano (PWA)</span>
      </span>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          if (deferredPrompt) {
            void triggerInstall();
          } else {
            setShowGuide(true);
          }
        }}
        aria-label="Instaliraj Tinčekov-PDF na laptop ili mobitel"
        className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 md:py-2 text-[11px] sm:text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 text-red-800 dark:text-red-200 bg-red-50 hover:bg-red-100 dark:bg-red-950/50 dark:hover:bg-red-950/80 border border-red-200 dark:border-red-800 cursor-pointer"
      >
        <Download className="w-3.5 h-3.5 shrink-0 text-red-700 dark:text-red-400" aria-hidden="true" />
        <span className="sm:hidden">Instaliraj</span>
        <span className="hidden sm:inline">Instaliraj na laptop</span>
      </button>

      {deferredPrompt && !dismissedBanner && (
        <div
          role="region"
          aria-label="Ponuda za instalaciju aplikacije"
          className="fixed bottom-4 right-4 z-40 max-w-sm rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-lg p-3.5 flex items-center gap-2.5"
        >
          <div className="w-9 h-9 rounded-lg bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-400 flex items-center justify-center shrink-0">
            <Laptop className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-slate-900 dark:text-white">Tinčekov-PDF</p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Instaliraj kao samostalnu desktop aplikaciju
            </p>
          </div>
          <button
            type="button"
            onClick={() => void triggerInstall()}
            className="px-2.5 py-1.5 text-xs font-semibold rounded-md bg-red-700 hover:bg-red-800 text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            Instaliraj
          </button>
          <button
            type="button"
            onClick={() => setDismissedBanner(true)}
            aria-label="Sakrij ponudu za instalaciju"
            className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded shrink-0"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {showGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-guide-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-[1px] p-4"
        >
          <div className="w-full max-w-md rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-400 flex items-center justify-center shrink-0">
                  <MonitorSmartphone className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <h2 id="pwa-guide-title" className="text-sm font-semibold text-slate-900 dark:text-white">
                    Instalacija Tinčekov-PDF na laptop
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Radi kao samostalna aplikacija na radnoj površini i bez interneta.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Zatvori upute"
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {deferredPrompt && (
              <button
                type="button"
                onClick={() => void triggerInstall()}
                className="w-full py-2.5 px-4 rounded-lg bg-red-700 hover:bg-red-800 text-white text-xs font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>Instaliraj odmah jednim klikom</span>
              </button>
            )}

            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5 space-y-2.5 text-xs text-slate-700 dark:text-slate-300">
              <p className="font-semibold text-slate-900 dark:text-white">
                Upute za desktop preglednike:
              </p>
              <ul className="space-y-1.5 leading-relaxed">
                <li>
                  <strong>Google Chrome / Microsoft Edge (Windows, Mac, Linux):</strong> Kliknite ikonu
                  monitora sa strelicom na desnoj strani adresne trake (ili izbornik ⋮ →{' '}
                  <em>Instaliraj Tinčekov-PDF</em>).
                </li>
                <li>
                  <strong>Safari (macOS):</strong> U gornjem izborniku odaberite{' '}
                  <em>Datoteka (File) → Dodaj u Dock (Add to Dock)</em>.
                </li>
                <li>
                  <strong>Mobitel / Tablet:</strong> U izborniku preglednika odaberite{' '}
                  <em>Instaliraj aplikaciju</em> ili <em>Dodaj na početni zaslon</em>.
                </li>
              </ul>
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full py-2 px-4 rounded-lg bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white text-xs font-semibold transition-colors cursor-pointer"
            >
              Zatvori
            </button>
          </div>
        </div>
      )}
    </>
  );
}
