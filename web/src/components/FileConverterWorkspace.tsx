import { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Code,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Loader2,
  Menu,
  Trash2,
  Upload
} from 'lucide-react';
import {
  ConvertFileKind,
  FontPreset,
  LibraryDocument,
  MarginPreset,
  PageOrientation,
  PageSizePreset,
  QueuedConvertFile
} from '../types/pdf';
import { classifyFileKind, convertQueuedFilesToPdf } from '../utils/pdfEngine';
import { ensurePdfExtension, formatFileSize } from '../utils/storage';

interface FileConverterWorkspaceProps {
  queuedItems: QueuedConvertFile[];
  onAddFiles: (files: FileList) => void;
  onRemoveItem: (id: string) => void;
  onMoveItem: (id: string, delta: -1 | 1) => void;
  onClearQueue: () => void;
  onOpenMobileSidebar: () => void;
  onPdfCreated: (doc: LibraryDocument, openInViewer?: boolean) => Promise<void>;
}

const KIND_LABELS: Record<ConvertFileKind, string> = {
  image: 'Slika',
  docx: 'Word (.docx)',
  markdown: 'Markdown',
  text: 'Tekst',
  csv: 'Tablica (CSV)',
  json: 'JSON',
  html: 'HTML'
};

function KindIcon({ kind }: { kind: ConvertFileKind }) {
  if (kind === 'image') return <ImageIcon className="w-4 h-4 text-slate-500" aria-hidden="true" />;
  if (kind === 'csv') return <FileSpreadsheet className="w-4 h-4 text-slate-500" aria-hidden="true" />;
  if (kind === 'json' || kind === 'html') {
    return <Code className="w-4 h-4 text-slate-500" aria-hidden="true" />;
  }
  return <FileText className="w-4 h-4 text-slate-500" aria-hidden="true" />;
}

export function FileConverterWorkspace({
  queuedItems,
  onAddFiles,
  onRemoveItem,
  onMoveItem,
  onClearQueue,
  onOpenMobileSidebar,
  onPdfCreated
}: FileConverterWorkspaceProps) {
  const [combineSingle, setCombineSingle] = useState(true);
  const [outputName, setOutputName] = useState('Pretvoreni_dokument');
  const [pageSize, setPageSize] = useState<PageSizePreset>('A4');
  const [orientation, setOrientation] = useState<PageOrientation>('portrait');
  const [margin, setMargin] = useState<MarginPreset>('standard');
  const [font, setFont] = useState<FontPreset>('sans');
  const [fitImageToPage, setFitImageToPage] = useState(true);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const onlyImages = queuedItems.length > 0 && queuedItems.every((it) => it.kind === 'image');

  const handleSelected = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setError(null);
    const rejected: string[] = [];
    const accepted: File[] = [];
    Array.from(files).forEach((file) => {
      const kind = classifyFileKind(file.name, file.type);
      if (kind === 'unsupported' || kind === 'pdf') {
        rejected.push(file.name);
      } else {
        accepted.push(file);
      }
    });
    if (accepted.length > 0) {
      const dt = new DataTransfer();
      accepted.forEach((f) => dt.items.add(f));
      onAddFiles(dt.files);
      if (queuedItems.length === 0 && accepted.length === 1) {
        setOutputName(accepted[0].name.replace(/\.[^.]+$/, ''));
      }
    }
    if (rejected.length > 0) {
      setError(
        `Sljedeće datoteke nisu podržane u Pretvaraču (ili su već PDF): ${rejected.join(', ')}`
      );
    }
  };

  const handleConvert = async () => {
    if (queuedItems.length === 0) {
      setError('Dodajte barem jednu datoteku za pretvaranje u PDF.');
      return;
    }
    setError(null);
    setIsBusy(true);
    try {
      const outputs = await convertQueuedFilesToPdf(queuedItems, {
        outputName: outputName.trim() || 'Pretvoreni_dokument',
        pageSize,
        orientation,
        margin,
        font,
        combineIntoSinglePdf: combineSingle,
        fitImageToPage
      });
      const now = Date.now();
      for (let i = 0; i < outputs.length; i++) {
        const out = outputs[i];
        await onPdfCreated(
          {
            id: `doc-${now + i}-${Math.random().toString(36).slice(2, 7)}`,
            name: ensurePdfExtension(out.name),
            bytes: out.bytes,
            pageCount: out.pageCount,
            sizeBytes: out.bytes.byteLength,
            createdAt: now + i,
            updatedAt: now + i,
            favorite: false,
            sourceType: 'converted'
          },
          i === outputs.length - 1
        );
      }
      onClearQueue();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Došlo je do pogreške pri pretvaranju datoteke.');
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div className="flex-1 min-w-0 h-full overflow-y-auto bg-slate-50 dark:bg-slate-950 p-4 lg:p-8">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex items-start justify-between gap-4">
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
                Pretvarač datoteka u PDF
              </h1>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                Pretvorite slike (PNG, JPG, WebP), Word (.docx), Markdown (.md), tekst (.txt), CSV tablice, JSON ili HTML u čisti PDF — potpuno lokalno.
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 space-y-4">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                handleSelected(e.dataTransfer.files);
              }}
              className={`border-2 border-dashed rounded-xl p-8 text-center transition-colors bg-white dark:bg-slate-900 ${
                isDragging
                  ? 'border-red-600 bg-red-50/40 dark:bg-red-950/20'
                  : 'border-slate-300 dark:border-slate-700'
              }`}
            >
              <input
                ref={inputRef}
                type="file"
                multiple
                accept=".png,.jpg,.jpeg,.webp,.gif,.bmp,.docx,.md,.markdown,.txt,.log,.csv,.json,.html,.htm"
                onChange={(e) => {
                  handleSelected(e.target.files);
                  e.target.value = '';
                }}
                className="sr-only"
                aria-label="Odaberi datoteke za pretvaranje u PDF"
              />
              <Upload className="w-8 h-8 mx-auto text-red-700 dark:text-red-400 mb-2" />
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                Povucite datoteke ovdje ili odaberite s diska
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                PNG, JPG, WebP, DOCX, MD, TXT, CSV, JSON, HTML
              </p>
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-red-700 hover:bg-red-800 text-white cursor-pointer"
              >
                <span>Odaberi datoteke</span>
              </button>
            </div>

            {error && (
              <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
                {error}
              </div>
            )}

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Red za pretvaranje ({queuedItems.length})
                </h2>
                {queuedItems.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearQueue}
                    className="text-xs text-red-700 dark:text-red-400 hover:underline cursor-pointer"
                  >
                    Očisti sve
                  </button>
                )}
              </div>

              {queuedItems.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                  Red je prazan. Dodajte slike ili dokumente iznad.
                </div>
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {queuedItems.map((item, idx) => (
                    <li key={item.id} className="px-4 py-3 flex items-center gap-3">
                      {item.previewUrl ? (
                        <img
                          src={item.previewUrl}
                          alt={item.name}
                          className="w-9 h-9 rounded object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                        />
                      ) : (
                        <div className="w-9 h-9 rounded bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                          <KindIcon kind={item.kind} />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                          {item.name}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {KIND_LABELS[item.kind]} • {formatFileSize(item.sizeBytes)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => onMoveItem(item.id, -1)}
                          aria-label="Pomakni gore"
                          className="p-1 text-slate-500 hover:text-slate-900 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === queuedItems.length - 1}
                          onClick={() => onMoveItem(item.id, 1)}
                          aria-label="Pomakni dolje"
                          className="p-1 text-slate-500 hover:text-slate-900 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveItem(item.id)}
                          aria-label="Ukloni"
                          className="p-1 text-slate-400 hover:text-red-700 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Postavke izvoza</h2>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Naziv izlaznog PDF-a
              </label>
              <input
                type="text"
                value={outputName}
                onChange={(e) => setOutputName(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Format papira
                </label>
                <select
                  value={pageSize}
                  onChange={(e) => setPageSize(e.target.value as PageSizePreset)}
                  className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="A4">A4</option>
                  <option value="Letter">Letter</option>
                  <option value="A5">A5</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Orijentacija
                </label>
                <select
                  value={orientation}
                  onChange={(e) => setOrientation(e.target.value as PageOrientation)}
                  className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="portrait">Okomito</option>
                  <option value="landscape">Vodoravno</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Margine
                </label>
                <select
                  value={margin}
                  onChange={(e) => setMargin(e.target.value as MarginPreset)}
                  className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="narrow">Uske</option>
                  <option value="standard">Standardne</option>
                  <option value="wide">Široke</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Font teksta
                </label>
                <select
                  value={font}
                  onChange={(e) => setFont(e.target.value as FontPreset)}
                  className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="sans">Sans (Čisto)</option>
                  <option value="serif">Serif (Klasično)</option>
                  <option value="mono">Mono (Kod/Tablice)</option>
                </select>
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={combineSingle}
                onChange={(e) => setCombineSingle(e.target.checked)}
                className="accent-red-700"
              />
              <span>Spoji sve u jedan višestranični PDF</span>
            </label>

            {onlyImages && (
              <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={fitImageToPage}
                  onChange={(e) => setFitImageToPage(e.target.checked)}
                  className="accent-red-700"
                />
                <span>Prilagodi slike veličini stranice</span>
              </label>
            )}

            <button
              type="button"
              disabled={isBusy || queuedItems.length === 0}
              onClick={() => void handleConvert()}
              className="w-full py-2.5 px-4 rounded-lg bg-red-700 hover:bg-red-800 disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              {isBusy ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Pretvaranje u tijeku...</span>
                </>
              ) : (
                <span>Pretvori i spremi u biblioteku</span>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
