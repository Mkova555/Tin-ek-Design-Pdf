import { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Droplets,
  FilePlus2,
  FileSearch,
  FolderOpen,
  History,
  Menu,
  PenTool,
  Printer,
  RotateCw,
  Upload,
  X,
  ZoomIn,
  ZoomOut
} from 'lucide-react';
import { HistoryEntry, LibraryDocument } from '../types/pdf';
import {
  applySignatureToPdf,
  applyWatermarkToPdf,
  createSearchableOcrPdf,
  pdfjsLib
} from '../utils/pdfEngine';
import { formatFileSize } from '../utils/storage';
import { SignatureToolPanel } from './SignatureToolPanel';
import { OcrToolPanel } from './OcrToolPanel';

interface PdfViewerWorkspaceProps {
  document: LibraryDocument | null;
  openHistory: HistoryEntry[];
  onSelectHistoryEntry: (entry: HistoryEntry) => void;
  onClearHistory: () => void;
  onOpenFilePicker: () => void;
  onOpenMobileSidebar: () => void;
  onGoToCreator: () => void;
  onGoToConverter: () => void;
  onDownloadDocument: (doc: LibraryDocument) => void;
  onDropFiles: (files: FileList) => void;
  onWatermarkPdf: (doc: LibraryDocument, updatedBytes: Uint8Array, asCopy: boolean) => Promise<void>;
  onSignPdf: (doc: LibraryDocument, updatedBytes: Uint8Array, asCopy: boolean) => Promise<void>;
  onSaveOcrPdf: (doc: LibraryDocument, updatedBytes: Uint8Array) => Promise<void>;
  onNotify: (msg: string) => void;
}

type ToolPanel = 'none' | 'watermark' | 'signature' | 'ocr';

export function PdfViewerWorkspace({
  document: activeDoc,
  openHistory,
  onSelectHistoryEntry,
  onClearHistory,
  onOpenFilePicker,
  onOpenMobileSidebar,
  onGoToCreator,
  onGoToConverter,
  onDownloadDocument,
  onDropFiles,
  onWatermarkPdf,
  onSignPdf,
  onSaveOcrPdf,
  onNotify
}: PdfViewerWorkspaceProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [pageNumber, setPageNumber] = useState(1);
  const [zoom, setZoom] = useState(1.15);
  const [rotation, setRotation] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [activeTool, setActiveTool] = useState<ToolPanel>('none');
  const [showHistoryPopover, setShowHistoryPopover] = useState(false);

  // Watermark state
  const [wmText, setWmText] = useState('POVJERLJIVO');
  const [wmOpacity, setWmOpacity] = useState(0.25);
  const [wmFontSize, setWmFontSize] = useState(42);
  const [wmDiagonal, setWmDiagonal] = useState(true);
  const [wmColor, setWmColor] = useState<'red' | 'slate' | 'amber'>('red');
  const [wmAllPages, setWmAllPages] = useState(true);
  const [wmAsCopy, setWmAsCopy] = useState(true);
  const [isBusy, setIsBusy] = useState(false);

  useEffect(() => {
    setPageNumber(1);
    setRotation(0);
    setRenderError(null);
  }, [activeDoc?.id]);

  // Desktop keyboard shortcuts for fast navigation & zoom
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        setPageNumber((p) => Math.min(numPages || 1, p + 1));
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        setPageNumber((p) => Math.max(1, p - 1));
      } else if ((e.key === '+' || e.key === '=') && !e.ctrlKey && !e.metaKey) {
        setZoom((z) => Math.min(3.5, Number((z + 0.15).toFixed(2))));
      } else if (e.key === '-' && !e.ctrlKey && !e.metaKey) {
        setZoom((z) => Math.max(0.4, Number((z - 0.15).toFixed(2))));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [numPages]);

  useEffect(() => {
    if (!activeDoc) return;
    let cancelled = false;
    let renderTask: { cancel: () => void } | null = null;

    (async () => {
      try {
        setRenderError(null);
        const loadingTask = pdfjsLib.getDocument({ data: activeDoc.bytes.slice() });
        const pdf = await loadingTask.promise;
        if (cancelled) return;
        setNumPages(pdf.numPages);
        const safePage = Math.min(Math.max(1, pageNumber), pdf.numPages);
        if (safePage !== pageNumber) setPageNumber(safePage);

        const page = await pdf.getPage(safePage);
        if (cancelled) return;
        const viewport = page.getViewport({ scale: zoom, rotation });
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        const task = page.render({ canvasContext: ctx, viewport });
        renderTask = task;
        await task.promise;
      } catch (err) {
        if (!cancelled) {
          const msg = err instanceof Error ? err.message : '';
          if (!msg.toLowerCase().includes('cancel')) {
            setRenderError('Greška pri iscrtavanju stranice PDF-a.');
          }
        }
      }
    })();

    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [activeDoc, activeDoc?.bytes, pageNumber, zoom, rotation]);

  const handleCopyPageText = async () => {
    if (!activeDoc) return;
    try {
      const pdf = await pdfjsLib.getDocument({ data: activeDoc.bytes.slice() }).promise;
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      const text = content.items
        .map((it) => ('str' in it ? it.str : ''))
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (!text) {
        onNotify('Na ovoj stranici nema izdvojivog teksta. Pokušajte s OCR alatom.');
        return;
      }
      await navigator.clipboard.writeText(text);
      onNotify(`Tekst stranice ${pageNumber} kopiran u međuspremnik.`);
    } catch {
      onNotify('Nije moguće kopirati tekst ove stranice.');
    }
  };

  const handlePrint = () => {
    if (!activeDoc) return;
    const blob = new Blob([new Uint8Array(activeDoc.bytes)], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const win = window.open(url, '_blank');
    if (win) {
      win.addEventListener('load', () => {
        win.print();
      });
    } else {
      onNotify('Preglednik je blokirao skočni prozor. Preuzmite PDF pa ga ispišite.');
    }
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };

  const handleApplyWatermark = async () => {
    if (!activeDoc) return;
    if (!wmText.trim()) {
      onNotify('Unesite tekst vodenog žiga.');
      return;
    }
    setIsBusy(true);
    try {
      const updated = await applyWatermarkToPdf(activeDoc.bytes, {
        text: wmText.trim(),
        opacity: wmOpacity,
        fontSize: wmFontSize,
        diagonal: wmDiagonal,
        color: wmColor,
        applyToAllPages: wmAllPages,
        pageIndex: pageNumber - 1
      });
      await onWatermarkPdf(activeDoc, updated, wmAsCopy);
      onNotify('Vodeni žig je primijenjen.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Greška pri dodavanju vodenog žiga.');
    } finally {
      setIsBusy(false);
    }
  };

  if (!activeDoc) {
    return (
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          if (e.dataTransfer.files.length > 0) onDropFiles(e.dataTransfer.files);
        }}
        className={`flex-1 h-full flex flex-col items-center justify-center p-6 lg:p-10 bg-slate-50 dark:bg-slate-950 transition-colors ${
          isDragging ? 'bg-red-50/40 dark:bg-red-950/20' : ''
        }`}
      >
        <div className="max-w-lg w-full rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-8 text-center space-y-5 shadow-sm">
          <div className="w-12 h-12 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-400 flex items-center justify-center mx-auto">
            <Upload className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-lg font-bold text-slate-900 dark:text-white">
              Otvorite ili ispustite PDF dokument
            </h1>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Povucite PDF, sliku ili Word dokument bilo gdje u prozor ili odaberite jednu od radnji ispod.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={onOpenFilePicker}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-red-700 hover:bg-red-800 text-white cursor-pointer"
            >
              <FolderOpen className="w-4 h-4" />
              <span>Otvori datoteku</span>
            </button>
            <button
              type="button"
              onClick={onGoToCreator}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-50 cursor-pointer"
            >
              <FilePlus2 className="w-4 h-4" />
              <span>Stvori PDF</span>
            </button>
            <button
              type="button"
              onClick={onGoToConverter}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-50 cursor-pointer"
            >
              <span>Pretvori u PDF</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        if (e.dataTransfer.files.length > 0) onDropFiles(e.dataTransfer.files);
      }}
      className="flex-1 min-w-0 h-full flex flex-col bg-slate-100 dark:bg-slate-950"
    >
      {/* Desktop-friendly viewer toolbar */}
      <div className="shrink-0 px-3 sm:px-4 py-2 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileSidebar}
            aria-label="Otvori biblioteku"
            className="lg:hidden p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
          >
            <Menu className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-900 dark:text-white truncate max-w-[160px] sm:max-w-xs">
              {activeDoc.name}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              {numPages || activeDoc.pageCount} str. • {formatFileSize(activeDoc.sizeBytes)}
            </p>
          </div>
        </div>

        {/* Page & zoom controls */}
        <div className="flex items-center gap-1 flex-wrap">
          <button
            type="button"
            disabled={pageNumber <= 1}
            onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
            title="Prethodna stranica (←)"
            aria-label="Prethodna stranica"
            className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 disabled:opacity-35 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="px-2 text-xs font-medium tabular-nums text-slate-700 dark:text-slate-200">
            {pageNumber} / {numPages || activeDoc.pageCount}
          </span>
          <button
            type="button"
            disabled={pageNumber >= (numPages || 1)}
            onClick={() => setPageNumber((p) => Math.min(numPages || 1, p + 1))}
            title="Sljedeća stranica (→)"
            aria-label="Sljedeća stranica"
            className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 disabled:opacity-35 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>

          <div className="w-px h-5 bg-slate-200 dark:bg-slate-700 mx-1" />

          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.4, Number((z - 0.15).toFixed(2))))}
            title="Smanji (-)"
            aria-label="Smanji prikaz"
            className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <span className="px-1.5 text-xs font-medium tabular-nums text-slate-700 dark:text-slate-200">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(3.5, Number((z + 0.15).toFixed(2))))}
            title="Povećaj (+)"
            aria-label="Povećaj prikaz"
            className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setRotation((r) => (r + 90) % 360)}
            title="Zakreni za 90°"
            aria-label="Zakreni stranicu"
            className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <RotateCw className="w-4 h-4" />
          </button>
        </div>

        {/* Tools & actions */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => setActiveTool((t) => (t === 'watermark' ? 'none' : 'watermark'))}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
              activeTool === 'watermark'
                ? 'bg-red-50 dark:bg-red-950/40 border-red-500 text-red-800 dark:text-red-200'
                : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <Droplets className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Žig</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTool((t) => (t === 'signature' ? 'none' : 'signature'))}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
              activeTool === 'signature'
                ? 'bg-red-50 dark:bg-red-950/40 border-red-500 text-red-800 dark:text-red-200'
                : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <PenTool className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Potpis</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTool((t) => (t === 'ocr' ? 'none' : 'ocr'))}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
              activeTool === 'ocr'
                ? 'bg-red-50 dark:bg-red-950/40 border-red-500 text-red-800 dark:text-red-200'
                : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <FileSearch className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">OCR</span>
          </button>
          <button
            type="button"
            onClick={() => void handleCopyPageText()}
            title="Kopiraj tekst trenutne stranice"
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handlePrint}
            title="Ispiši PDF"
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
          </button>
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowHistoryPopover((v) => !v)}
              title="Povijest otvaranja"
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <History className="w-3.5 h-3.5" />
            </button>
            {showHistoryPopover && (
              <div className="absolute right-0 mt-2 w-72 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl p-3 z-30 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-900 dark:text-white">
                    Nedavno otvoreno
                  </span>
                  {openHistory.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        onClearHistory();
                        setShowHistoryPopover(false);
                      }}
                      className="text-[11px] text-red-700 dark:text-red-400 underline"
                    >
                      Očisti
                    </button>
                  )}
                </div>
                <div className="max-h-44 overflow-y-auto space-y-1">
                  {openHistory.length === 0 ? (
                    <p className="text-xs text-slate-500 py-3 text-center">Prazno</p>
                  ) : (
                    openHistory.slice(0, 8).map((entry) => (
                      <button
                        key={entry.id}
                        type="button"
                        onClick={() => {
                          onSelectHistoryEntry(entry);
                          setShowHistoryPopover(false);
                        }}
                        className="w-full text-left px-2 py-1.5 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 text-xs truncate text-slate-700 dark:text-slate-200"
                      >
                        {entry.name}
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => onDownloadDocument(activeDoc)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Preuzmi</span>
          </button>
        </div>
      </div>

      {/* Main canvas area + side tool drawer */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        <div
          className={`flex-1 min-w-0 overflow-auto p-4 sm:p-6 lg:p-8 flex justify-center items-start ${
            isDragging ? 'ring-2 ring-inset ring-red-500 bg-red-50/20' : ''
          }`}
        >
          {renderError ? (
            <div className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
              {renderError}
            </div>
          ) : (
            <div className="rounded-lg shadow-lg bg-white overflow-hidden border border-slate-200 dark:border-slate-800">
              <canvas ref={canvasRef} className="block" />
            </div>
          )}
        </div>

        {activeTool === 'watermark' && (
          <div className="w-full lg:w-80 shrink-0 border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 overflow-y-auto space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Droplets className="w-4 h-4 text-red-700 dark:text-red-400" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Vodeni žig</h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveTool('none')}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Tekst vodenog žiga
              </label>
              <input
                type="text"
                value={wmText}
                onChange={(e) => setWmText(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div className="space-y-1">
              <div className="flex justify-between text-xs text-slate-600 dark:text-slate-300">
                <span>Prozirnost</span>
                <span>{Math.round(wmOpacity * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.08}
                max={0.75}
                step={0.05}
                value={wmOpacity}
                onChange={(e) => setWmOpacity(Number(e.target.value))}
                className="w-full accent-red-700"
              />
            </div>
            <div className="space-y-1">
              <div className="flex justify-between text-xs text-slate-600 dark:text-slate-300">
                <span>Veličina fonta</span>
                <span>{wmFontSize} pt</span>
              </div>
              <input
                type="range"
                min={18}
                max={78}
                step={2}
                value={wmFontSize}
                onChange={(e) => setWmFontSize(Number(e.target.value))}
                className="w-full accent-red-700"
              />
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {[
                { id: 'red', label: 'Crvena' },
                { id: 'slate', label: 'Siva' },
                { id: 'amber', label: 'Jantarna' }
              ].map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setWmColor(c.id as typeof wmColor)}
                  className={`px-2 py-1.5 text-xs rounded-lg border cursor-pointer ${
                    wmColor === c.id
                      ? 'bg-red-50 dark:bg-red-950/40 border-red-500 text-red-800 dark:text-red-200'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={wmDiagonal}
                onChange={(e) => setWmDiagonal(e.target.checked)}
                className="accent-red-700"
              />
              <span>Dijagonalni prikaz</span>
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={wmAllPages}
                onChange={(e) => setWmAllPages(e.target.checked)}
                className="accent-red-700"
              />
              <span>Primijeni na sve stranice</span>
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={wmAsCopy}
                onChange={(e) => setWmAsCopy(e.target.checked)}
                className="accent-red-700"
              />
              <span>Spremi kao novi dokument</span>
            </label>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void handleApplyWatermark()}
              className="w-full py-2 px-3 rounded-lg bg-red-700 hover:bg-red-800 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
            >
              {isBusy ? 'Obrada...' : 'Primijeni vodeni žig'}
            </button>
          </div>
        )}

        {activeTool === 'signature' && (
          <SignatureToolPanel
            currentPage={pageNumber}
            numPages={numPages || activeDoc.pageCount}
            isApplying={isBusy}
            onClose={() => setActiveTool('none')}
            onApplySignature={async (dataUrl, xR, yR, wR, hR, asCopy) => {
              setIsBusy(true);
              try {
                const updated = await applySignatureToPdf(activeDoc.bytes, {
                  dataUrl,
                  pageIndex: pageNumber - 1,
                  xRatio: xR,
                  yRatio: yR,
                  widthRatio: wR,
                  heightRatio: hR
                });
                await onSignPdf(activeDoc, updated, asCopy);
                onNotify('Potpis je umetnut na dokument.');
              } finally {
                setIsBusy(false);
              }
            }}
          />
        )}

        {activeTool === 'ocr' && (
          <OcrToolPanel
            pdfBytes={activeDoc.bytes}
            currentPage={pageNumber}
            numPages={numPages || activeDoc.pageCount}
            onNotify={onNotify}
            onClose={() => setActiveTool('none')}
            onSaveSearchablePdf={async (pageTexts) => {
              try {
                const updated = await createSearchableOcrPdf(activeDoc.bytes, pageTexts);
                await onSaveOcrPdf(activeDoc, updated);
                onNotify('Pretraživi PDF s OCR slojem spremljen u biblioteku.');
              } catch {
                onNotify('Spremanje pretraživog PDF-a nije uspjelo.');
              }
            }}
          />
        )}
      </div>
    </div>
  );
}
