import { useCallback, useEffect, useState } from 'react';
import {
  CheckSquare,
  FolderLock,
  Home,
  Landmark,
  Laptop,
  Lock,
  Moon,
  Sun,
  Video
} from 'lucide-react';
import { ArchiveView } from './components/ArchiveView';
import { LexModal } from './components/LexCommon';
import { OfflineIndicator } from './components/OfflineIndicator';
import { OverviewView } from './components/OverviewView';
import { PlannerView } from './components/PlannerView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ResolvedCasesView } from './components/ResolvedCasesView';
import { StudioView } from './components/StudioView';
import {
  ArchiveItem,
  ArchiveItemType,
  DeadlineItem,
  DirectoryContact,
  LexRoute,
  PlannerTask,
  ResolvedCase
} from './types/lexarhiv';
import { createId, triggerBrowserDownload } from './utils/formatters';
import { lexDb } from './utils/lexDatabase';
import { generateTextPdf } from './utils/lexPdfExporter';
import {
  decryptBlobToBytes,
  deleteStoredBlob,
  encryptAndStoreBlob
} from './utils/vaultCrypto';

const NAV_ITEMS: Array<{
  route: LexRoute;
  label: string;
  icon: typeof Home;
}> = [
  { route: 'overview', label: 'Početna', icon: Home },
  { route: 'archive', label: 'Arhiv', icon: FolderLock },
  { route: 'planner', label: 'Planer', icon: CheckSquare },
  { route: 'cases', label: 'Sporovi', icon: Landmark },
  { route: 'studio', label: 'Studio', icon: Video }
];

function detectArchiveType(file: File): ArchiveItemType {
  if (file.type.startsWith('image/')) return 'IMAGE';
  if (file.type.startsWith('video/')) return 'VIDEO';
  return 'DOCUMENT';
}

export function App() {
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('lexarhiv_theme');
      if (saved === 'light') return false;
      return true;
    } catch {
      return true;
    }
  });

  const [route, setRoute] = useState<LexRoute>('overview');
  const [archiveInitialTab, setArchiveInitialTab] = useState<'vault' | 'dopis'>('vault');
  const [archiveTabNonce, setArchiveTabNonce] = useState(0);
  const [prefillDopis, setPrefillDopis] = useState<{ subject: string; body: string } | null>(null);
  const [studioTarget, setStudioTarget] = useState<ArchiveItem | null>(null);

  const [archiveItems, setArchiveItems] = useState<ArchiveItem[]>([]);
  const [deadlines, setDeadlines] = useState<DeadlineItem[]>([]);
  const [plannerTasks, setPlannerTasks] = useState<PlannerTask[]>([]);
  const [contacts, setContacts] = useState<DirectoryContact[]>([]);
  const [resolvedCases, setResolvedCases] = useState<ResolvedCase[]>([]);

  const [isBusy, setIsBusy] = useState(false);
  const [showPrivacyModal, setShowPrivacyModal] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [dragOverWorkspace, setDragOverWorkspace] = useState(false);

  const notify = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 3500);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      localStorage.setItem('lexarhiv_theme', darkMode ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [darkMode]);

  const reloadAllData = useCallback(async () => {
    try {
      const [items, dls, tasks, dir, cases] = await Promise.all([
        lexDb.getArchiveItems(),
        lexDb.getDeadlines(),
        lexDb.getPlannerTasks(),
        lexDb.getContacts(),
        lexDb.getResolvedCases()
      ]);
      setArchiveItems(items);
      setDeadlines(dls);
      setPlannerTasks(tasks);
      setContacts(dir);
      setResolvedCases(cases);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Greška pri učitavanju lokalne arhive.');
    }
  }, [notify]);

  useEffect(() => {
    void reloadAllData();
  }, [reloadAllData]);

  const handleSaveBytesToVault = useCallback(
    async (opts: {
      plainBytes: Uint8Array;
      title: string;
      rubrika: string;
      itemType: ArchiveItemType;
      fileName: string;
      mimeType: string;
      textContent?: string;
      encrypt: boolean;
      docDateEpochMs?: number;
    }) => {
      setIsBusy(true);
      try {
        const stored = await encryptAndStoreBlob(opts.plainBytes, opts.encrypt);
        const item: ArchiveItem = {
          id: createId(),
          title: opts.title,
          rubrika: opts.rubrika,
          itemType: opts.itemType,
          docDateEpochMs: opts.docDateEpochMs ?? Date.now(),
          fileName: opts.fileName,
          mimeType: opts.mimeType,
          sizeBytes: stored.sizeBytes,
          encrypted: stored.encrypted,
          sha256: stored.sha256,
          blobId: stored.blobId,
          textContent: opts.textContent ?? '',
          recipientName: '',
          caseNumber: '',
          notes: '',
          updatedAtMs: Date.now()
        };
        await lexDb.saveArchiveItem(item);
        setArchiveItems(await lexDb.getArchiveItems());
        notify(
          opts.encrypt
            ? `Šifrirano i spremljeno u arhiv: ${item.title}`
            : `Spremljeno u arhiv: ${item.title}`
        );
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Greška pri spremanju u arhiv.');
      } finally {
        setIsBusy(false);
      }
    },
    [notify]
  );

  const handleUploadFile = useCallback(
    async (opts: {
      file: File;
      title: string;
      rubrika: string;
      docDateEpochMs: number;
      encrypt: boolean;
    }) => {
      setIsBusy(true);
      try {
        const plainBytes = new Uint8Array(await opts.file.arrayBuffer());
        await handleSaveBytesToVault({
          plainBytes,
          title: opts.title.trim() || opts.file.name,
          rubrika: opts.rubrika,
          itemType: detectArchiveType(opts.file),
          fileName: opts.file.name,
          mimeType: opts.file.type || 'application/octet-stream',
          encrypt: opts.encrypt,
          docDateEpochMs: opts.docDateEpochMs
        });
      } catch {
        notify('Greška pri čitanju odabrane datoteke.');
      } finally {
        setIsBusy(false);
      }
    },
    [handleSaveBytesToVault, notify]
  );

  const handleSaveDopis = useCallback(
    async (opts: {
      existingId: string;
      title: string;
      recipientName: string;
      caseNumber: string;
      rubrika: string;
      docDateEpochMs: number;
      body: string;
      notes: string;
      encryptPdfInVault: boolean;
    }) => {
      setIsBusy(true);
      try {
        const pdfBytes = await generateTextPdf({
          title: opts.title || 'Službeni dopis',
          subtitle: opts.rubrika,
          metaLines: [
            opts.recipientName ? `Primatelj: ${opts.recipientName}` : '',
            opts.caseNumber ? `Predmet / Urudžbeni br.: ${opts.caseNumber}` : ''
          ].filter(Boolean),
          bodyText: opts.body
        });
        const existing = archiveItems.find((i) => i.id === opts.existingId);
        if (existing?.blobId) {
          await deleteStoredBlob(existing.blobId);
        }
        const stored = await encryptAndStoreBlob(pdfBytes, opts.encryptPdfInVault);
        const safeName = `${(opts.title || 'Dopis').replace(/[/\\:*?"<>|]/g, '_').slice(0, 40)}.pdf`;
        const item: ArchiveItem = {
          id: opts.existingId || createId(),
          title: opts.title,
          rubrika: opts.rubrika,
          itemType: 'DOPIS',
          docDateEpochMs: opts.docDateEpochMs,
          fileName: safeName,
          mimeType: 'application/pdf',
          sizeBytes: stored.sizeBytes,
          encrypted: stored.encrypted,
          sha256: stored.sha256,
          blobId: stored.blobId,
          textContent: opts.body,
          recipientName: opts.recipientName,
          caseNumber: opts.caseNumber,
          notes: opts.notes,
          updatedAtMs: Date.now()
        };
        await lexDb.saveArchiveItem(item);
        setArchiveItems(await lexDb.getArchiveItems());
        notify('Dopis je spremljen u lokalnu arhivu.');
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Greška pri spremanju dopisa.');
      } finally {
        setIsBusy(false);
      }
    },
    [archiveItems, notify]
  );

  const handleDownloadItem = useCallback(
    async (item: ArchiveItem) => {
      setIsBusy(true);
      try {
        if (item.blobId) {
          const bytes = await decryptBlobToBytes(item.blobId, item.encrypted);
          triggerBrowserDownload(
            item.fileName || `${item.title}.bin`,
            item.mimeType || 'application/octet-stream',
            bytes
          );
          notify(`Dešifrirano i preuzeto: ${item.fileName || item.title}`);
        } else if (item.textContent) {
          const pdf = await generateTextPdf({
            title: item.title,
            subtitle: item.rubrika,
            metaLines: [],
            bodyText: item.textContent
          });
          triggerBrowserDownload(`${item.title}.pdf`, 'application/pdf', pdf);
          notify(`Preuzet PDF: ${item.title}.pdf`);
        }
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Greška pri dešifriranju i preuzimanju.');
      } finally {
        setIsBusy(false);
      }
    },
    [notify]
  );

  const handleToggleEncrypt = useCallback(
    async (item: ArchiveItem) => {
      if (!item.blobId) {
        notify('Ova stavka nema spremljenu datoteku za šifriranje.');
        return;
      }
      setIsBusy(true);
      try {
        const plainBytes = await decryptBlobToBytes(item.blobId, item.encrypted);
        await deleteStoredBlob(item.blobId);
        const nextEncrypt = !item.encrypted;
        const stored = await encryptAndStoreBlob(plainBytes, nextEncrypt);
        await lexDb.saveArchiveItem({
          ...item,
          encrypted: stored.encrypted,
          blobId: stored.blobId,
          sizeBytes: stored.sizeBytes,
          sha256: stored.sha256,
          updatedAtMs: Date.now()
        });
        setArchiveItems(await lexDb.getArchiveItems());
        notify(nextEncrypt ? 'Datoteka šifrirana (AES-256).' : 'Enkripcija isključena.');
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Greška pri promjeni enkripcije.');
      } finally {
        setIsBusy(false);
      }
    },
    [notify]
  );

  const handleUpdateMetadata = useCallback(
    async (item: ArchiveItem) => {
      await lexDb.saveArchiveItem(item);
      setArchiveItems(await lexDb.getArchiveItems());
      notify('Podaci dokumenta ažurirani.');
    },
    [notify]
  );

  const handleDeleteArchiveItem = useCallback(
    async (item: ArchiveItem) => {
      if (item.blobId) await deleteStoredBlob(item.blobId);
      await lexDb.deleteArchiveItem(item.id);
      setArchiveItems(await lexDb.getArchiveItems());
      notify('Stavka uklonjena iz arhive.');
    },
    [notify]
  );

  return (
    <div
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          setDragOverWorkspace(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragOverWorkspace(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragOverWorkspace(false);
        const file = e.dataTransfer.files?.[0];
        if (file) {
          void handleUploadFile({
            file,
            title: file.name,
            rubrika: 'Sudski spisi',
            docDateEpochMs: Date.now(),
            encrypt: true
          });
        }
      }}
      className="h-screen flex flex-col bg-[#F8F6F0] dark:bg-[#0B1220] text-[#182230] dark:text-[#F1ECE1] overflow-hidden"
    >
      {/* Top Executive Header */}
      <header className="shrink-0 border-b border-[#D4CEC0]/80 dark:border-[#2D3E59] bg-[#F8F6F0]/95 dark:bg-[#0B1220]/95 backdrop-blur-sm z-30">
        <div className="h-14 px-3 sm:px-6 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="./favicon.svg"
              alt="LexArhiv"
              className="w-8 h-8 rounded-xl shadow-xs shrink-0"
            />
            <span className="font-editorial text-xl font-bold tracking-tight text-[#0F1E36] dark:text-[#F1ECE1] truncate">
              LexArhiv
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowPrivacyModal(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#D7EFE3] dark:bg-[#D7EFE3] text-[#1E6B4B] text-xs font-semibold cursor-pointer hover:opacity-90 transition-opacity"
            >
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span>Samo uređaj</span>
            </button>

            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              aria-label={darkMode ? 'Uključi svijetlu temu' : 'Uključi tamnu temu'}
              title={darkMode ? 'Svijetla tema' : 'Tamna tema'}
              className="p-2 rounded-xl border border-[#D4CEC0] dark:border-[#2D3E59] bg-white dark:bg-[#131E31] text-[#5A6577] dark:text-[#E5B85C] hover:border-[#B8862B] cursor-pointer"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <PWAInstallButton />
          </div>
        </div>

        {isBusy && (
          <div className="h-0.5 w-full bg-[#D4CEC0]/30 dark:bg-[#1D2B42] overflow-hidden">
            <div className="h-full w-1/2 bg-[#B8862B] dark:bg-[#E5B85C] animate-pulse" />
          </div>
        )}
      </header>

      {/* Main Responsive Shell: Desktop NavigationRail + Content */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        <aside
          aria-label="Glavna navigacija"
          className="hidden md:flex w-20 lg:w-52 shrink-0 flex-col justify-between border-r border-[#D4CEC0]/80 dark:border-[#2D3E59] bg-white/70 dark:bg-[#0F1829] p-2.5 lg:p-3.5"
        >
          <nav className="space-y-1.5">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = route === item.route;
              return (
                <button
                  key={item.route}
                  type="button"
                  onClick={() => {
                    if (item.route === 'archive') {
                      setArchiveInitialTab('vault');
                      setArchiveTabNonce((n) => n + 1);
                    }
                    setRoute(item.route);
                  }}
                  className={`w-full flex flex-col lg:flex-row items-center lg:justify-start justify-center gap-1 lg:gap-3 px-2 lg:px-3.5 py-2.5 rounded-2xl text-xs lg:text-sm font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#D9E2F1] text-[#0F1E36] dark:bg-[#1D3354] dark:text-[#F1ECE1] border border-[#B8862B]/40'
                      : 'text-[#5A6577] dark:text-[#A7B2C4] hover:bg-[#ECE8DD]/60 dark:hover:bg-[#131E31]'
                  }`}
                >
                  <Icon
                    className={`w-5 h-5 shrink-0 ${
                      active ? 'text-[#0F1E36] dark:text-[#E5B85C]' : ''
                    }`}
                  />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="hidden lg:block rounded-2xl border border-[#D4CEC0]/80 dark:border-[#2D3E59] bg-[#F8F6F0] dark:bg-[#131E31] p-3 space-y-1">
            <p className="text-[11px] font-bold text-[#0F1E36] dark:text-[#E5B85C]">
              AES-256-GCM Trezor
            </p>
            <p className="text-[11px] text-[#5A6577] dark:text-[#A7B2C4] leading-snug">
              Povucite bilo koju datoteku ovdje za trenutni šifrirani uvoz u lokalnu arhivu.
            </p>
          </div>
        </aside>

        {/* Active Screen Viewport */}
        <main className="flex-1 min-w-0 relative overflow-hidden">
          {route === 'overview' && (
            <OverviewView
              archiveItems={archiveItems}
              deadlines={deadlines}
              plannerTasks={plannerTasks}
              resolvedCases={resolvedCases}
              onNavigateToArchive={() => {
                setArchiveInitialTab('vault');
                setArchiveTabNonce((n) => n + 1);
                setRoute('archive');
              }}
              onNavigateToDopis={() => {
                setArchiveInitialTab('dopis');
                setArchiveTabNonce((n) => n + 1);
                setRoute('archive');
              }}
              onNavigateToPlanner={() => setRoute('planner')}
              onNavigateToStudio={() => setRoute('studio')}
              onNavigateToCases={() => setRoute('cases')}
              onUploadFile={handleUploadFile}
              onSaveDeadline={async (dl) => {
                await lexDb.saveDeadline(dl);
                setDeadlines(await lexDb.getDeadlines());
                notify('Rok spremljen.');
              }}
              onToggleDeadline={async (dl) => {
                await lexDb.saveDeadline({ ...dl, completed: !dl.completed, updatedAtMs: Date.now() });
                setDeadlines(await lexDb.getDeadlines());
              }}
              onDeleteDeadline={async (id) => {
                await lexDb.deleteDeadline(id);
                setDeadlines(await lexDb.getDeadlines());
                notify('Rok uklonjen.');
              }}
              onNotify={notify}
            />
          )}

          {route === 'archive' && (
            <ArchiveView
              key={`${archiveInitialTab}-${archiveTabNonce}`}
              items={archiveItems}
              contacts={contacts}
              initialTab={archiveInitialTab}
              prefillDopis={prefillDopis}
              onClearPrefillDopis={() => setPrefillDopis(null)}
              onUploadFile={handleUploadFile}
              onSaveDopis={handleSaveDopis}
              onDownloadItem={handleDownloadItem}
              onToggleEncrypt={handleToggleEncrypt}
              onUpdateMetadata={handleUpdateMetadata}
              onDeleteItem={handleDeleteArchiveItem}
              onOpenInStudio={(item) => {
                setStudioTarget(item);
                setRoute('studio');
              }}
              onNotify={notify}
            />
          )}

          {route === 'planner' && (
            <PlannerView
              tasks={plannerTasks}
              contacts={contacts}
              onSaveTask={async (task) => {
                await lexDb.savePlannerTask(task);
                setPlannerTasks(await lexDb.getPlannerTasks());
                notify('Zadatak spremljen.');
              }}
              onToggleTaskComplete={async (task) => {
                await lexDb.savePlannerTask({
                  ...task,
                  completed: !task.completed,
                  updatedAtMs: Date.now()
                });
                setPlannerTasks(await lexDb.getPlannerTasks());
              }}
              onToggleTaskCheck={async (task, checkIndex) => {
                const updatedChecks = task.checks.map((c, idx) =>
                  idx === checkIndex ? { ...c, done: !c.done } : c
                );
                const allDone =
                  updatedChecks.length > 0 && updatedChecks.every((c) => c.done);
                await lexDb.savePlannerTask({
                  ...task,
                  checks: updatedChecks,
                  completed: allDone,
                  updatedAtMs: Date.now()
                });
                setPlannerTasks(await lexDb.getPlannerTasks());
              }}
              onDeleteTask={async (id) => {
                await lexDb.deletePlannerTask(id);
                setPlannerTasks(await lexDb.getPlannerTasks());
                notify('Zadatak uklonjen.');
              }}
              onSaveContact={async (contact) => {
                await lexDb.saveContact(contact);
                setContacts(await lexDb.getContacts());
                notify('Kontakt spremljen u adresar.');
              }}
              onDeleteContact={async (id) => {
                await lexDb.deleteContact(id);
                setContacts(await lexDb.getContacts());
                notify('Kontakt uklonjen.');
              }}
              onNotify={notify}
            />
          )}

          {route === 'cases' && (
            <ResolvedCasesView
              cases={resolvedCases}
              onSaveCase={async (c) => {
                await lexDb.saveResolvedCase(c);
                setResolvedCases(await lexDb.getResolvedCases());
                notify('Riješeni spor spremljen u bazu.');
              }}
              onDeleteCase={async (id) => {
                await lexDb.deleteResolvedCase(id);
                setResolvedCases(await lexDb.getResolvedCases());
                notify('Zapis spora uklonjen.');
              }}
              onDraftDopisFromCase={(subject, body) => {
                setPrefillDopis({ subject, body });
                setArchiveInitialTab('dopis');
                setArchiveTabNonce((n) => n + 1);
                setRoute('archive');
              }}
              onNotify={notify}
            />
          )}

          {route === 'studio' && (
            <StudioView
              studioTarget={studioTarget}
              onClearStudioTarget={() => setStudioTarget(null)}
              onSaveBytesToVault={handleSaveBytesToVault}
              onNotify={notify}
            />
          )}

          {dragOverWorkspace && (
            <div className="absolute inset-4 z-40 rounded-3xl border-2 border-dashed border-[#E5B85C] bg-[#0F1E36]/90 flex flex-col items-center justify-center text-center p-6 pointer-events-none">
              <Lock className="w-10 h-10 text-[#E5B85C] mb-2" />
              <p className="font-editorial text-xl font-bold text-white">
                Ispustite datoteku za AES-256 šifriranje
              </p>
              <p className="text-xs text-slate-300 mt-1">
                Datoteka će biti spremljena isključivo na ovaj uređaj u lokalnu arhivu.
              </p>
            </div>
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobilna navigacija"
        className="md:hidden shrink-0 border-t border-[#D4CEC0]/80 dark:border-[#2D3E59] bg-white dark:bg-[#0F1829] grid grid-cols-5 px-1 py-1.5"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = route === item.route;
          return (
            <button
              key={item.route}
              type="button"
              onClick={() => {
                if (item.route === 'archive') {
                  setArchiveInitialTab('vault');
                  setArchiveTabNonce((n) => n + 1);
                }
                setRoute(item.route);
              }}
              className="flex flex-col items-center justify-center gap-0.5 py-1 cursor-pointer"
            >
              <span
                className={`px-3 py-1 rounded-full transition-colors ${
                  active ? 'bg-[#D9E2F1] dark:bg-[#1D3354]' : ''
                }`}
              >
                <Icon
                  className={`w-4 h-4 ${
                    active
                      ? 'text-[#0F1E36] dark:text-[#E5B85C]'
                      : 'text-[#5A6577] dark:text-[#A7B2C4]'
                  }`}
                />
              </span>
              <span
                className={`text-[10px] font-semibold ${
                  active
                    ? 'text-[#0F1E36] dark:text-[#F1ECE1]'
                    : 'text-[#5A6577] dark:text-[#A7B2C4]'
                }`}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Privacy Modal ("Samo uređaj") */}
      {showPrivacyModal && (
        <LexModal
          title="100% Privatno na vašem uređaju"
          onClose={() => setShowPrivacyModal(false)}
          footer={
            <button
              type="button"
              onClick={() => setShowPrivacyModal(false)}
              className="px-4 py-2 rounded-xl bg-[#0F1E36] hover:bg-[#1D3354] dark:bg-[#E5B85C] dark:text-[#0F1E36] text-white text-xs font-semibold cursor-pointer"
            >
              Razumijem
            </button>
          }
        >
          <div className="flex items-center gap-3 text-[#1E6B4B] dark:text-[#6EE7B7]">
            <Laptop className="w-8 h-8 shrink-0" />
            <p className="text-xs sm:text-sm text-[#182230] dark:text-[#F1ECE1] leading-relaxed">
              Svi vaši dokumenti, dopisi, rokovi, kontakti, sporovi, slike i video zapisi spremaju se isključivo u lokalnu memoriju ovog računala ili uređaja.
            </p>
          </div>
          <ul className="space-y-1.5 text-xs text-[#5A6577] dark:text-[#A7B2C4] pl-1">
            <li>• Lokalna IndexedDB baza podataka izravno u pregledniku</li>
            <li>• Nema prijave, oblaka ni slanja dokumenata na vanjske poslužitelje</li>
            <li>• Datoteke u trezoru šifrirane su Web Crypto ključem uređaja (AES-256-GCM)</li>
            <li>• Instalirana PWA aplikacija radi u potpunosti i bez internetske veze</li>
          </ul>
        </LexModal>
      )}

      {/* Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-16 md:bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-2xl bg-[#0F1E36] dark:bg-[#1D3354] border border-[#E5B85C]/40 text-white text-xs font-semibold shadow-xl"
        >
          {toastMessage}
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}
