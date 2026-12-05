import { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  FileText,
  Layers,
  Loader2,
  Menu,
  Plus,
  Trash2,
  Upload
} from 'lucide-react';
import { LibraryDocument, MergeEntryInput } from '../types/pdf';
import { getPdfPageCount, mergeOrExtractPdfs, parsePageRange } from '../utils/pdfEngine';
import { ensurePdfExtension, formatFileSize } from '../utils/storage';

interface PdfMergeWorkspaceProps {
  libraryDocuments: LibraryDocument[];
  onOpenMobileSidebar: () => void;
  onPdfCreated: (doc: LibraryDocument, openInViewer?: boolean) => Promise<void>;
}

interface MergeQueueEntry {
  uid: string;
  name: string;
  bytes: Uint8Array;
  pageCount: number;
  sizeBytes: number;
  pageRangeInput: string;
}

export function PdfMergeWorkspace({
  libraryDocuments,
  onOpenMobileSidebar,
  onPdfCreated
}: PdfMergeWorkspaceProps) {
  const [queue, setQueue] = useState<MergeQueueEntry[]>([]);
  const [outputName, setOutputName] = useState('Spojeni_dokument');
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const uploadRef = useRef<HTMLInputElement | null>(null);

  const addFromLibrary = (doc: LibraryDocument) => {
    setError(null);
    setQueue((prev) => [
      ...prev,
      {
        uid: `${doc.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: doc.name,
        bytes: doc.bytes,
        pageCount: doc.pageCount,
        sizeBytes: doc.sizeBytes,
        pageRangeInput: ''
      }
    ]);
  };

  const handleUploadPdfs = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setError(null);
    const added: MergeQueueEntry[] = [];
    for (const file of Array.from(files)) {
      if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
        setError(`Datoteka "${file.name}" nije PDF. Za druge formate koristite Pretvarač.`);
        continue;
      }
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const pageCount = await getPdfPageCount(bytes);
        added.push({
          uid: `upload-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: file.name,
          bytes,
          pageCount,
          sizeBytes: bytes.byteLength,
          pageRangeInput: ''
        });
      } catch {
        setError(`Nije moguće učitati PDF "${file.name}".`);
      }
    }
    if (added.length > 0) setQueue((prev) => [...prev, ...added]);
  };

  const moveItem = (uid: string, delta: -1 | 1) => {
    setQueue((prev) => {
      const idx = prev.findIndex((i) => i.uid === uid);
      const target = idx + delta;
      if (idx === -1 || target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      [copy[idx], copy[target]] = [copy[target], copy[idx]];
      return copy;
    });
  };

  const handleMerge = async () => {
    if (queue.length === 0) {
      setError('Dodajte barem jedan PDF dokument za spajanje ili izdvajanje stranica.');
      return;
    }
    setError(null);
    const entries: MergeEntryInput[] = [];
    for (const item of queue) {
      const parsed = parsePageRange(item.pageRangeInput, item.pageCount);
      if (parsed.error) {
        setError(`${item.name}: ${parsed.error}`);
        return;
      }
      entries.push({ bytes: item.bytes, pageIndices: parsed.pages });
    }

    setIsBusy(true);
    try {
      const { bytes, pageCount } = await mergeOrExtractPdfs(entries);
      const now = Date.now();
      await onPdfCreated(
        {
          id: `doc-${now}-${Math.random().toString(36).slice(2, 7)}`,
          name: ensurePdfExtension(outputName.trim() || 'Spojeni_dokument'),
          bytes,
          pageCount,
          sizeBytes: bytes.byteLength,
          createdAt: now,
          updatedAt: now,
          favorite: false,
          sourceType: 'merged'
        },
        true
      );
      setQueue([]);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Došlo je do pogreške pri spajanju PDF dokumenata.'
      );
    } finally {
      setIsBusy(false);
    }
  };

  const totalSelectedPages = queue.reduce((sum, item) => {
    const parsed = parsePageRange(item.pageRangeInput, item.pageCount);
    return sum + (parsed.error ? 0 : parsed.pages.length);
  }, 0);

  return (
    <div className="flex-1 min-w-0 h-full overflow-y-auto bg-slate-50 dark:bg-slate-950 p-4 lg:p-8">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={onOpenMobileSidebar}
            aria-label="Otvori biblioteku dokumenata"
            className="lg:hidden mt-0.5 p-2 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300"
          >
            <Menu className="w-4 h-4" aria-hidden="true" />
          </button>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
              Spajanje i izdvajanje stranica
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Kombinirajte više PDF dokumenata u jedan ili izdvojite samo određene stranice (npr. 1-3, 5).
            </p>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Dodaj iz biblioteke ili s diska
              </h2>
              <input
                ref={uploadRef}
                type="file"
                multiple
                accept=".pdf,application/pdf"
                onChange={(e) => {
                  void handleUploadPdfs(e.target.files);
                  e.target.value = '';
                }}
                className="sr-only"
              />
              <button
                type="button"
                onClick={() => uploadRef.current?.click()}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-md bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Učitaj PDF</span>
              </button>
            </div>

            {libraryDocuments.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                Nema spremljenih PDF dokumenata u biblioteci.
              </div>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[380px] overflow-y-auto">
                {libraryDocuments.map((doc) => (
                  <li key={doc.id} className="px-4 py-2.5 flex items-center gap-2.5">
                    <FileText className="w-4 h-4 text-slate-400 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                        {doc.name}
                      </p>
                      <p className="text-[11px] text-slate-500 tabular-nums">
                        {doc.pageCount} str. • {formatFileSize(doc.sizeBytes)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => addFromLibrary(doc)}
                      className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Dodaj</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="lg:col-span-7 space-y-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Redoslijed spajanja ({queue.length})
                </h2>
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300 tabular-nums">
                  Ukupno stranica: {totalSelectedPages}
                </span>
              </div>

              {queue.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                  Odaberite PDF dokumente s lijeve strane kako biste ih spojili ili izdvojili stranice.
                </div>
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {queue.map((item, idx) => (
                    <li key={item.uid} className="p-4 space-y-2">
                      <div className="flex items-center gap-2">
                        <span className="w-5 h-5 rounded-full bg-slate-100 dark:bg-slate-800 text-[11px] font-bold flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                            {item.name}
                          </p>
                          <p className="text-[11px] text-slate-500 tabular-nums">
                            Ukupno {item.pageCount} str.
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveItem(item.uid, -1)}
                          className="p-1 text-slate-500 hover:text-slate-900 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === queue.length - 1}
                          onClick={() => moveItem(item.uid, 1)}
                          className="p-1 text-slate-500 hover:text-slate-900 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setQueue((prev) => prev.filter((q) => q.uid !== item.uid))}
                          className="p-1 text-slate-400 hover:text-red-700 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <input
                        type="text"
                        value={item.pageRangeInput}
                        onChange={(e) =>
                          setQueue((prev) =>
                            prev.map((q) =>
                              q.uid === item.uid ? { ...q, pageRangeInput: e.target.value } : q
                            )
                          )
                        }
                        placeholder={`Raspon stranica (npr. 1-3, 5) — prazno = sve (${item.pageCount})`}
                        className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                      />
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Naziv spojenog PDF-a
                </label>
                <input
                  type="text"
                  value={outputName}
                  onChange={(e) => setOutputName(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <button
                type="button"
                disabled={isBusy || queue.length === 0}
                onClick={() => void handleMerge()}
                className="w-full py-2.5 px-4 rounded-lg bg-red-700 hover:bg-red-800 disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                {isBusy ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Spajanje dokumenata...</span>
                  </>
                ) : (
                  <>
                    <Layers className="w-4 h-4" />
                    <span>Spoji i spremi u biblioteku</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
