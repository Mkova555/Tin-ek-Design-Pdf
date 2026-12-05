import { useState } from 'react';
import { Copy, FileSearch, Loader2, Save, X } from 'lucide-react';
import { createWorker } from 'tesseract.js';
import { pdfjsLib } from '../utils/pdfEngine';

interface OcrToolPanelProps {
  pdfBytes: Uint8Array;
  currentPage: number;
  numPages: number;
  onSaveSearchablePdf: (ocrPagesText: Map<number, string>) => Promise<void>;
  onNotify: (msg: string) => void;
  onClose: () => void;
}

export function OcrToolPanel({
  pdfBytes,
  currentPage,
  numPages,
  onSaveSearchablePdf,
  onNotify,
  onClose
}: OcrToolPanelProps) {
  const [scope, setScope] = useState<'current' | 'all'>('current');
  const [lang, setLang] = useState<'hrv+eng' | 'eng'>('hrv+eng');
  const [isRunning, setIsRunning] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [progressPct, setProgressPct] = useState(0);
  const [extractedText, setExtractedText] = useState('');
  const [pageTexts, setPageTexts] = useState<Map<number, string>>(new Map());
  const [error, setError] = useState<string | null>(null);

  const runOcr = async () => {
    setIsRunning(true);
    setError(null);
    setProgressPct(5);
    setStatusMsg('Učitavam OCR jezgru...');

    let worker: Awaited<ReturnType<typeof createWorker>> | null = null;
    try {
      const loadingTask = pdfjsLib.getDocument({ data: pdfBytes.slice() });
      const pdf = await loadingTask.promise;
      const pagesToProcess =
        scope === 'current'
          ? [currentPage]
          : Array.from({ length: numPages }, (_, i) => i + 1);

      setStatusMsg('Preuzimam jezični paket...');
      worker = await createWorker(lang, 1, {
        logger: (m) => {
          if (m.status === 'recognizing text' && typeof m.progress === 'number') {
            setProgressPct(Math.round(m.progress * 100));
          }
        }
      });

      const collected = new Map<number, string>();
      const combinedParts: string[] = [];

      for (let idx = 0; idx < pagesToProcess.length; idx++) {
        const pageNum = pagesToProcess[idx];
        setStatusMsg(`Pokrećem OCR (str. ${pageNum}/${pagesToProcess[pagesToProcess.length - 1]})...`);
        const page = await pdf.getPage(pageNum);
        const viewport = page.getViewport({ scale: 2.0 });
        const canvas = document.createElement('canvas');
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) continue;
        await page.render({ canvasContext: ctx, viewport }).promise;
        const result = await worker.recognize(canvas);
        const txt = result.data.text.trim();
        if (txt) {
          collected.set(pageNum, txt);
          combinedParts.push(`--- Stranica ${pageNum} ---\n${txt}`);
        }
      }

      setPageTexts(collected);
      const joined = combinedParts.join('\n\n');
      setExtractedText(joined);
      setProgressPct(100);
      if (collected.size > 0) {
        setStatusMsg(`OCR dovršen (${collected.size} str.) — tekst spreman.`);
      } else {
        setStatusMsg('OCR nije pronašao čitljiv tekst na odabranim stranicama.');
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'OCR nije uspio. Provjerite internetsku vezu za prvo preuzimanje jezičnog modela.'
      );
    } finally {
      if (worker) {
        await worker.terminate();
      }
      setIsRunning(false);
    }
  };

  return (
    <div className="w-full lg:w-84 shrink-0 border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 overflow-y-auto space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <FileSearch className="w-4 h-4 text-red-700 dark:text-red-400" />
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            OCR prepoznavanje teksta
          </h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Zatvori OCR ploču"
          className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <p className="text-xs text-slate-500 dark:text-slate-400">
        Pretvara skenirane stranice u prepoznatljiv tekst i pretraživi PDF sloj.
      </p>

      {error && (
        <div className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      <div className="space-y-2">
        <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
          Raspon stranica
        </label>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => setScope('current')}
            className={`px-2 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
              scope === 'current'
                ? 'bg-red-50 dark:bg-red-950/40 border-red-500 text-red-800 dark:text-red-200'
                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            Trenutna ({currentPage})
          </button>
          <button
            type="button"
            onClick={() => setScope('all')}
            className={`px-2 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
              scope === 'all'
                ? 'bg-red-50 dark:bg-red-950/40 border-red-500 text-red-800 dark:text-red-200'
                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            Sve ({numPages})
          </button>
        </div>
      </div>

      <div className="space-y-1">
        <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
          Jezik prepoznavanja
        </label>
        <select
          value={lang}
          onChange={(e) => setLang(e.target.value as 'hrv+eng' | 'eng')}
          className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
        >
          <option value="hrv+eng">Hrvatski + Engleski</option>
          <option value="eng">Samo Engleski</option>
        </select>
      </div>

      <button
        type="button"
        disabled={isRunning}
        onClick={() => void runOcr()}
        className="w-full py-2 px-3 rounded-lg bg-red-700 hover:bg-red-800 disabled:opacity-60 text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
      >
        {isRunning ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>{progressPct}%</span>
          </>
        ) : (
          <>
            <FileSearch className="w-4 h-4" />
            <span>Pokreni OCR</span>
          </>
        )}
      </button>

      {statusMsg && (
        <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300">{statusMsg}</p>
      )}

      {extractedText && (
        <div className="space-y-2.5">
          <textarea
            value={extractedText}
            onChange={(e) => setExtractedText(e.target.value)}
            rows={8}
            className="w-full p-2.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-mono resize-y"
          />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(extractedText);
                onNotify('OCR tekst kopiran u međuspremnik.');
              }}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Kopiraj</span>
            </button>
            {pageTexts.size > 0 && (
              <button
                type="button"
                onClick={() => void onSaveSearchablePdf(pageTexts)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Pretraživi PDF</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
