import { useEffect, useState } from 'react';
import { CheckCircle2, Download, Laptop, MonitorSmartphone, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

declare global {
  interface Window {
    __lexArhivDeferredPrompt?: BeforeInstallPromptEvent | null;
  }
}

export function PWAInstallButton() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(
    () => (typeof window !== 'undefined' ? window.__lexArhivDeferredPrompt ?? null : null)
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
      window.__lexArhivDeferredPrompt = promptEvent;
      setDeferredPrompt(promptEvent);
    };
    const onInstalled = () => {
      window.__lexArhivDeferredPrompt = null;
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
    const prompt = deferredPrompt ?? window.__lexArhivDeferredPrompt;
    if (!prompt) {
      setShowGuide(true);
      return;
    }
    try {
      await prompt.prompt();
      const { outcome } = await prompt.userChoice;
      window.__lexArhivDeferredPrompt = null;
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
        className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-xl bg-[#D7EFE3] dark:bg-[#1E6B4B]/25 text-[#1E6B4B] dark:text-[#6EE7B7] border border-[#1E6B4B]/20 whitespace-nowrap shrink-0"
        title="LexArhiv je instaliran na ovom uređaju i radi bez interneta"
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
        aria-label="Instaliraj LexArhiv na laptop ili računalo"
        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0 bg-[#F6E8C8] text-[#422C00] hover:bg-[#EFE0BA] dark:bg-[#B8862B]/20 dark:text-[#E5B85C] dark:hover:bg-[#B8862B]/30 border border-[#B8862B]/40 cursor-pointer"
      >
        <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span className="sm:hidden">Instaliraj</span>
        <span className="hidden sm:inline">Instaliraj na laptop</span>
      </button>

      {deferredPrompt && !dismissedBanner && (
        <div
          role="region"
          aria-label="Ponuda za instalaciju LexArhiva"
          className="fixed bottom-4 right-4 z-40 max-w-sm rounded-2xl bg-white dark:bg-[#131E31] border border-[#D4CEC0] dark:border-[#2D3E59] shadow-xl p-3.5 flex items-center gap-3"
        >
          <div className="w-9 h-9 rounded-xl bg-[#0F1E36] text-[#E5B85C] flex items-center justify-center shrink-0">
            <Laptop className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-[#182230] dark:text-[#F1ECE1]">LexArhiv Desktop</p>
            <p className="text-[11px] text-[#5A6577] dark:text-[#A7B2C4]">
              Instaliraj kao privatnu desktop aplikaciju
            </p>
          </div>
          <button
            type="button"
            onClick={() => void triggerInstall()}
            className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#0F1E36] hover:bg-[#1D3354] dark:bg-[#E5B85C] dark:text-[#0F1E36] text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            Instaliraj
          </button>
          <button
            type="button"
            onClick={() => setDismissedBanner(true)}
            aria-label="Sakrij ponudu za instalaciju"
            className="p-1 text-[#5A6577] hover:text-[#182230] dark:text-[#A7B2C4] dark:hover:text-white rounded shrink-0 cursor-pointer"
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-[2px] p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#131E31] border border-[#D4CEC0] dark:border-[#2D3E59] p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#0F1E36] text-[#E5B85C] flex items-center justify-center shrink-0">
                  <MonitorSmartphone className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <h2 id="pwa-guide-title" className="text-sm font-bold text-[#182230] dark:text-[#F1ECE1]">
                    Instalacija LexArhiva na laptop
                  </h2>
                  <p className="text-xs text-[#5A6577] dark:text-[#A7B2C4]">
                    Radi kao samostalni program na uređaju i bez internetske veze.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Zatvori upute"
                className="p-1 text-[#5A6577] hover:text-[#182230] dark:text-[#A7B2C4] dark:hover:text-white rounded cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {deferredPrompt && (
              <button
                type="button"
                onClick={() => void triggerInstall()}
                className="w-full py-2.5 px-4 rounded-xl bg-[#B8862B] hover:bg-[#9F7322] text-white text-xs font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>Instaliraj odmah jednim klikom</span>
              </button>
            )}

            <div className="rounded-xl border border-[#D4CEC0] dark:border-[#2D3E59] bg-[#F8F6F0] dark:bg-[#0B1220] p-4 space-y-2.5 text-xs text-[#182230] dark:text-[#F1ECE1]">
              <p className="font-semibold text-[#B8862B] dark:text-[#E5B85C]">
                Upute za desktop preglednike:
              </p>
              <ul className="space-y-1.5 leading-relaxed text-[#5A6577] dark:text-[#A7B2C4]">
                <li>
                  <strong className="text-[#182230] dark:text-[#F1ECE1]">Chrome / Edge (Windows, Mac, Linux):</strong>{' '}
                  Kliknite ikonu monitora sa strelicom na desnoj strani adresne trake (ili izbornik ⋮ →{' '}
                  <em>Instaliraj LexArhiv</em>).
                </li>
                <li>
                  <strong className="text-[#182230] dark:text-[#F1ECE1]">Safari (macOS):</strong>{' '}
                  Odaberite <em>Datoteka (File) → Dodaj u Dock (Add to Dock)</em>.
                </li>
                <li>
                  <strong className="text-[#182230] dark:text-[#F1ECE1]">Mobitel / Tablet:</strong>{' '}
                  Odaberite <em>Instaliraj aplikaciju</em> ili <em>Dodaj na početni zaslon</em>.
                </li>
              </ul>
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full py-2 px-4 rounded-xl bg-[#0F1E36] text-white hover:bg-[#1D3354] dark:bg-[#1D2B42] dark:text-[#F1ECE1] text-xs font-semibold transition-colors cursor-pointer"
            >
              Zatvori
            </button>
          </div>
        </div>
      )}
    </>
  );
}
