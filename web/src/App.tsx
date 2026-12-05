import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, FileWarning, X } from 'lucide-react';
import {
  HistoryEntry,
  LibraryDocument,
  PdfTab,
  QueuedConvertFile
} from './types/pdf';
import {
  clearOpenHistory,
  deleteLibraryDocument,
  ensurePdfExtension,
  getOpenHistory,
  loadOrSeedLibrary,
  recordOpenHistory,
  saveLibraryDocument,
  sortLibraryDocuments,
  updateLibraryDocumentMeta
} from './utils/storage';
import {
  classifyFileKind,
  generateStarterGuidePdf,
  getPdfPageCount
} from './utils/pdfEngine';
import { TopBar } from './components/TopBar';
import { LibrarySidebar } from './components/LibrarySidebar';
import { PdfViewerWorkspace } from './components/PdfViewerWorkspace';
import { FileConverterWorkspace } from './components/FileConverterWorkspace';
import { PdfCreatorWorkspace } from './components/PdfCreatorWorkspace';
import { PdfMergeWorkspace } from './components/PdfMergeWorkspace';
import { OfflineIndicator } from './components/OfflineIndicator';

const THEME_STORAGE_KEY = 'mojpdf_theme_dark';

export function App() {
  const [activeTab, setActiveTab] = useState<PdfTab>('viewer');
  const [documents, setDocuments] = useState<LibraryDocument[]>([]);
  const [openHistory, setOpenHistory] = useState<HistoryEntry[]>([]);
  const [activeDocId, setActiveDocId] = useState<string | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);
  const [queuedConvertItems, setQueuedConvertItems] = useState<QueuedConvertFile[]>([]);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem(THEME_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const previewUrlsRef = useRef<string[]>([]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, isDark ? '1' : '0');
    } catch {
      // ignore
    }
  }, [isDark]);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
      toastTimerRef.current = null;
    }, 3600);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      previewUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const docs = await loadOrSeedLibrary(generateStarterGuidePdf, getPdfPageCount);
        if (!active) return;
        setDocuments(docs);
        setOpenHistory(getOpenHistory());
        if (docs.length > 0) {
          setActiveDocId(docs[0].id);
        }
      } catch (err) {
        if (active) {
          setErrorMsg(
            err instanceof Error
              ? err.message
              : 'Nije moguće učitati lokalnu biblioteku dokumenata.'
          );
        }
      } finally {
        if (active) {
          setIsLoaded(true);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Capture beforeinstallprompt early even before TopBar mounts listeners
  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        fileInputRef.current?.click();
      }
    };
    window.addEventListener('keydown', onGlobalKey);
    return () => window.removeEventListener('keydown', onGlobalKey);
  }, []);

  const activeDoc = useMemo(
    () => documents.find((d) => d.id === activeDocId) ?? null,
    [documents, activeDocId]
  );

  const openDocumentInViewer = useCallback(async (doc: LibraryDocument) => {
    const now = Date.now();
    const updatedDoc: LibraryDocument = { ...doc, lastOpenedAt: now };
    setActiveDocId(doc.id);
    setActiveTab('viewer');
    setDocuments((prev) =>
      sortLibraryDocuments(prev.map((d) => (d.id === doc.id ? updatedDoc : d)))
    );
    await updateLibraryDocumentMeta(doc.id, { lastOpenedAt: now });
    setOpenHistory(recordOpenHistory(updatedDoc));
  }, []);

  const handleSaveNewDocument = useCallback(
    async (doc: LibraryDocument, openInViewer = true) => {
      await saveLibraryDocument(doc);
      setDocuments((prev) => sortLibraryDocuments([doc, ...prev]));
      if (openInViewer) {
        await openDocumentInViewer(doc);
      }
      showToast(`Spremljeno: ${doc.name}`);
    },
    [openDocumentInViewer, showToast]
  );

  const queueFilesForConverter = useCallback((files: File[]) => {
    const newItems: QueuedConvertFile[] = files.map((file, idx) => {
      const kind = classifyFileKind(file.name, file.type);
      const safeKind = kind === 'pdf' || kind === 'unsupported' ? 'text' : kind;
      let previewUrl: string | undefined;
      if (safeKind === 'image') {
        previewUrl = URL.createObjectURL(file);
        previewUrlsRef.current.push(previewUrl);
      }
      return {
        id: `conv-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        file,
        name: file.name,
        sizeBytes: file.size,
        kind: safeKind,
        previewUrl
      };
    });
    setQueuedConvertItems((prev) => [...prev, ...newItems]);
  }, []);

  const handleIncomingFiles = useCallback(
    async (fileList: FileList | null) => {
      if (!fileList || fileList.length === 0) return;
      setErrorMsg(null);
      const pdfFiles: File[] = [];
      const convertibleFiles: File[] = [];
      const unsupportedNames: string[] = [];

      Array.from(fileList).forEach((file) => {
        const kind = classifyFileKind(file.name, file.type);
        if (kind === 'pdf') pdfFiles.push(file);
        else if (kind === 'unsupported') unsupportedNames.push(file.name);
        else convertibleFiles.push(file);
      });

      if (unsupportedNames.length > 0) {
        setErrorMsg(`Nepodržan format datoteke: ${unsupportedNames.join(', ')}`);
      }

      if (pdfFiles.length > 0) {
        let lastDoc: LibraryDocument | null = null;
        for (const file of pdfFiles) {
          try {
            const bytes = new Uint8Array(await file.arrayBuffer());
            const pageCount = await getPdfPageCount(bytes);
            const now = Date.now();
            const doc: LibraryDocument = {
              id: `doc-${now}-${Math.random().toString(36).slice(2, 7)}`,
              name: ensurePdfExtension(file.name),
              bytes,
              pageCount,
              sizeBytes: bytes.byteLength,
              createdAt: now,
              updatedAt: now,
              lastOpenedAt: now,
              favorite: false,
              sourceType: 'pdf'
            };
            await saveLibraryDocument(doc);
            setDocuments((prev) => sortLibraryDocuments([doc, ...prev]));
            lastDoc = doc;
          } catch {
            setErrorMsg(`Datoteka "${file.name}" nije valjan ili je oštećen PDF.`);
          }
        }
        if (lastDoc) {
          await openDocumentInViewer(lastDoc);
          showToast(
            pdfFiles.length === 1
              ? `Učitan PDF: ${lastDoc.name}`
              : `Učitano PDF datoteka: ${pdfFiles.length}`
          );
        }
      }

      if (convertibleFiles.length > 0) {
        queueFilesForConverter(convertibleFiles);
        if (pdfFiles.length === 0) {
          setActiveTab('converter');
          showToast(`Dodano u pretvarač: ${convertibleFiles.length} dat.`);
        }
      }
    },
    [openDocumentInViewer, queueFilesForConverter, showToast]
  );

  const handleDownloadDocument = useCallback((doc: LibraryDocument) => {
    const blob = new Blob([new Uint8Array(doc.bytes)], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = ensurePdfExtension(doc.name);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }, []);

  const handleToggleFavorite = useCallback(async (doc: LibraryDocument) => {
    const nextFav = !doc.favorite;
    setDocuments((prev) =>
      sortLibraryDocuments(
        prev.map((d) => (d.id === doc.id ? { ...d, favorite: nextFav } : d))
      )
    );
    await updateLibraryDocumentMeta(doc.id, { favorite: nextFav });
  }, []);

  const handleRenameDocument = useCallback(
    async (doc: LibraryDocument, rawName: string) => {
      const nextName = ensurePdfExtension(rawName);
      const now = Date.now();
      setDocuments((prev) =>
        sortLibraryDocuments(
          prev.map((d) =>
            d.id === doc.id ? { ...d, name: nextName, updatedAt: now } : d
          )
        )
      );
      await updateLibraryDocumentMeta(doc.id, { name: nextName, updatedAt: now });
      showToast(`Preimenovano u ${nextName}`);
    },
    [showToast]
  );

  const handleDeleteDocument = useCallback(
    async (doc: LibraryDocument) => {
      await deleteLibraryDocument(doc.id);
      setDocuments((prev) => {
        const remaining = prev.filter((d) => d.id !== doc.id);
        if (activeDocId === doc.id) {
          setActiveDocId(remaining[0]?.id ?? null);
        }
        return remaining;
      });
      showToast(`Obrisano: ${doc.name}`);
    },
    [activeDocId, showToast]
  );

  const handleSelectHistoryEntry = useCallback(
    (entry: HistoryEntry) => {
      const target = documents.find((d) => d.id === entry.docId);
      if (target) {
        void openDocumentInViewer(target);
      } else {
        showToast('Dokument iz povijesti više nije u lokalnoj biblioteci.');
      }
    },
    [documents, openDocumentInViewer, showToast]
  );

  const handleReplaceOrCopyPdf = useCallback(
    async (
      sourceDoc: LibraryDocument,
      updatedBytes: Uint8Array,
      asCopy: boolean,
      suffix: string
    ) => {
      const pageCount = await getPdfPageCount(updatedBytes);
      const now = Date.now();
      if (asCopy) {
        const baseName = sourceDoc.name.replace(/\.pdf$/i, '');
        const newDoc: LibraryDocument = {
          id: `doc-${now}-${Math.random().toString(36).slice(2, 7)}`,
          name: ensurePdfExtension(`${baseName}_${suffix}`),
          bytes: updatedBytes,
          pageCount,
          sizeBytes: updatedBytes.byteLength,
          createdAt: now,
          updatedAt: now,
          lastOpenedAt: now,
          favorite: false,
          sourceType: sourceDoc.sourceType
        };
        await handleSaveNewDocument(newDoc, true);
      } else {
        const updatedDoc: LibraryDocument = {
          ...sourceDoc,
          bytes: updatedBytes,
          pageCount,
          sizeBytes: updatedBytes.byteLength,
          updatedAt: now,
          lastOpenedAt: now
        };
        await saveLibraryDocument(updatedDoc);
        setDocuments((prev) =>
          sortLibraryDocuments(
            prev.map((d) => (d.id === sourceDoc.id ? updatedDoc : d))
          )
        );
      }
    },
    [handleSaveNewDocument]
  );

  return (
    <div className="h-dvh w-screen overflow-hidden flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".pdf,.png,.jpg,.jpeg,.webp,.gif,.bmp,.docx,.md,.markdown,.txt,.log,.csv,.json,.html,.htm"
        onChange={(e) => {
          void handleIncomingFiles(e.target.files);
          e.target.value = '';
        }}
        className="sr-only"
        aria-label="Otvori PDF ili datoteku za pretvaranje"
      />

      <TopBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onOpenFilesClick={() => fileInputRef.current?.click()}
      />

      {errorMsg && (
        <div
          role="alert"
          className="shrink-0 px-4 py-2 bg-red-50 dark:bg-red-950/70 border-b border-red-200 dark:border-red-900 flex items-center justify-between gap-3 text-xs text-red-800 dark:text-red-200"
        >
          <div className="flex items-center gap-2">
            <FileWarning className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            aria-label="Zatvori obavijest o grešci"
            className="p-1 hover:bg-red-100 dark:hover:bg-red-900/50 rounded"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className="flex-1 min-h-0 flex overflow-hidden">
        <LibrarySidebar
          documents={documents}
          openHistory={openHistory}
          activeDocId={activeDocId}
          isDark={isDark}
          isOpenMobile={isMobileSidebarOpen}
          onCloseMobile={() => setIsMobileSidebarOpen(false)}
          onToggleTheme={() => setIsDark((prev) => !prev)}
          onSelectDocument={(doc) => {
            void openDocumentInViewer(doc);
          }}
          onSelectHistoryEntry={handleSelectHistoryEntry}
          onClearHistory={() => setOpenHistory(clearOpenHistory())}
          onDownloadDocument={handleDownloadDocument}
          onToggleFavorite={(doc) => {
            void handleToggleFavorite(doc);
          }}
          onRenameDocument={(doc, name) => {
            void handleRenameDocument(doc, name);
          }}
          onDeleteDocument={(doc) => {
            void handleDeleteDocument(doc);
          }}
        />

        <main className="flex-1 min-w-0 min-h-0 flex">
          {!isLoaded ? (
            <div className="flex-1 flex items-center justify-center text-xs text-slate-500 dark:text-slate-400">
              Učitavanje lokalne biblioteke...
            </div>
          ) : activeTab === 'viewer' ? (
            <PdfViewerWorkspace
              document={activeDoc}
              openHistory={openHistory}
              onSelectHistoryEntry={handleSelectHistoryEntry}
              onClearHistory={() => setOpenHistory(clearOpenHistory())}
              onOpenFilePicker={() => fileInputRef.current?.click()}
              onOpenMobileSidebar={() => setIsMobileSidebarOpen(true)}
              onGoToCreator={() => setActiveTab('creator')}
              onGoToConverter={() => setActiveTab('converter')}
              onDownloadDocument={handleDownloadDocument}
              onDropFiles={(files) => {
                void handleIncomingFiles(files);
              }}
              onWatermarkPdf={(doc, bytes, asCopy) =>
                handleReplaceOrCopyPdf(doc, bytes, asCopy, 'žig')
              }
              onSignPdf={(doc, bytes, asCopy) =>
                handleReplaceOrCopyPdf(doc, bytes, asCopy, 'potpisano')
              }
              onSaveOcrPdf={(doc, bytes) =>
                handleReplaceOrCopyPdf(doc, bytes, true, 'OCR')
              }
              onNotify={showToast}
            />
          ) : activeTab === 'converter' ? (
            <FileConverterWorkspace
              queuedItems={queuedConvertItems}
              onAddFiles={(files) => queueFilesForConverter(Array.from(files))}
              onRemoveItem={(id) =>
                setQueuedConvertItems((prev) => prev.filter((it) => it.id !== id))
              }
              onMoveItem={(id, delta) =>
                setQueuedConvertItems((prev) => {
                  const idx = prev.findIndex((it) => it.id === id);
                  const target = idx + delta;
                  if (idx === -1 || target < 0 || target >= prev.length) return prev;
                  const copy = [...prev];
                  [copy[idx], copy[target]] = [copy[target], copy[idx]];
                  return copy;
                })
              }
              onClearQueue={() => setQueuedConvertItems([])}
              onOpenMobileSidebar={() => setIsMobileSidebarOpen(true)}
              onPdfCreated={handleSaveNewDocument}
            />
          ) : activeTab === 'creator' ? (
            <PdfCreatorWorkspace
              onOpenMobileSidebar={() => setIsMobileSidebarOpen(true)}
              onPdfCreated={handleSaveNewDocument}
            />
          ) : (
            <PdfMergeWorkspace
              libraryDocuments={documents}
              onOpenMobileSidebar={() => setIsMobileSidebarOpen(true)}
              onPdfCreated={handleSaveNewDocument}
            />
          )}
        </main>
      </div>

      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium shadow-xl"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-400 dark:text-emerald-600 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}
export default App;
