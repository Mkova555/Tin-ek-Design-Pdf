import { useRef, useState } from 'react';
import { FilePlus2, Loader2, Menu } from 'lucide-react';
import {
  FontPreset,
  LibraryDocument,
  MarginPreset,
  PageOrientation,
  PageSizePreset
} from '../types/pdf';
import { createPdfFromMarkdown, getPdfPageCount } from '../utils/pdfEngine';
import { ensurePdfExtension } from '../utils/storage';

interface PdfCreatorWorkspaceProps {
  onOpenMobileSidebar: () => void;
  onPdfCreated: (doc: LibraryDocument, openInViewer?: boolean) => Promise<void>;
}

const TEMPLATES = [
  {
    id: 'notes',
    label: 'Osobne bilješke',
    title: 'Osobne bilješke',
    body: `## Ključne točke\n\nOvdje možete pisati svoje privatne bilješke s punom podrškom za hrvatske znakove (č, ć, ž, š, đ).\n\n- Prvi zadatak za ovaj tjedan\n- Drugi zadatak i podsjetnik\n- Pregled dokumentacije\n\n> Kratka napomena ili važan citat koji želite istaknuti u PDF-u.`
  },
  {
    id: 'meeting',
    label: 'Zapisnik sa sastanka',
    title: 'Zapisnik sa sastanka',
    body: `## Sudionici i dnevni red\n\nSastanak održan radi pregleda plana rada i definiranja sljedećih koraka.\n\n- Pregled trenutnog statusa projekta\n- Raspodjela zadataka po rokovima\n- Dogovor za idući termin\n\n## Tablica zadataka\n\n| Zadatak | Odgovorna osoba | Rok |\n| --- | --- | --- |\n| Priprema ponude | Ana Kovačić | 01.12.2026. |\n| Završna provjera | Marko Horvat | 04.12.2026. |`
  },
  {
    id: 'letter',
    label: 'Službeni dopis',
    title: 'Službeni dopis',
    body: `## Predmet: Zahtjev za dostavu dokumentacije\n\nPoštovani,\n\novim putem molimo da nam dostavite traženu dokumentaciju u najkraćem mogućem roku.\n\n- Prilog 1: Preslika ugovora\n- Prilog 2: Potvrda o uplati\n\nS poštovanjem,`
  },
  {
    id: 'blank',
    label: 'Prazan list',
    title: 'Novi dokument',
    body: ''
  }
];

export function PdfCreatorWorkspace({
  onOpenMobileSidebar,
  onPdfCreated
}: PdfCreatorWorkspaceProps) {
  const [title, setTitle] = useState('Moj novi PDF dokument');
  const [subtitle, setSubtitle] = useState('');
  const [fileName, setFileName] = useState('Moj_novi_dokument');
  const [body, setBody] = useState(TEMPLATES[0].body);
  const [pageSize, setPageSize] = useState<PageSizePreset>('A4');
  const [orientation, setOrientation] = useState<PageOrientation>('portrait');
  const [margin, setMargin] = useState<MarginPreset>('standard');
  const [font, setFont] = useState<FontPreset>('sans');
  const [fontSize, setFontSize] = useState(11);
  const [includeHeaderFooter, setIncludeHeaderFooter] = useState(true);
  const [includePageNumbers, setIncludePageNumbers] = useState(true);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const insertSnippet = (snippet: string) => {
    const el = textareaRef.current;
    if (!el) {
      setBody((prev) => `${prev}\n${snippet}`);
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const next = `${body.slice(0, start)}${snippet}${body.slice(end)}`;
    setBody(next);
    window.requestAnimationFrame(() => {
      el.focus();
      const pos = start + snippet.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const wordCount = body.trim() ? body.trim().split(/\s+/).length : 0;
  const charCount = body.length;

  const handleGenerate = async () => {
    setError(null);
    setIsBusy(true);
    try {
      const bytes = await createPdfFromMarkdown({
        title: title.trim(),
        subtitle: subtitle.trim(),
        fileName: fileName.trim() || 'Moj_dokument',
        body,
        pageSize,
        orientation,
        margin,
        font,
        fontSize,
        includeHeaderFooter,
        includePageNumbers
      });
      const pageCount = await getPdfPageCount(bytes);
      const now = Date.now();
      await onPdfCreated(
        {
          id: `doc-${now}-${Math.random().toString(36).slice(2, 7)}`,
          name: ensurePdfExtension(fileName.trim() || title.trim() || 'Dokument'),
          bytes,
          pageCount,
          sizeBytes: bytes.byteLength,
          createdAt: now,
          updatedAt: now,
          favorite: false,
          sourceType: 'created'
        },
        true
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Greška pri generiranju PDF dokumenta.');
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div className="flex-1 min-w-0 h-full overflow-y-auto bg-slate-50 dark:bg-slate-950 p-4 lg:p-8">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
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
                PDF Kreator
              </h1>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                Napišite vlastiti dokument, oblikujte naslove, liste i tablice te izvezite spreman PDF u osobnu biblioteku.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => {
                  setTitle(tpl.title);
                  setFileName(tpl.title.replace(/\s+/g, '_'));
                  setBody(tpl.body);
                }}
                className="px-3 py-1.5 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700 transition-colors whitespace-nowrap cursor-pointer"
              >
                {tpl.label}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Naslov dokumenta
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Podnaslov (neobavezno)
                </label>
                <input
                  type="text"
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[
                { label: '+ Naslov', snippet: '\n## Novi podnaslov\n' },
                { label: '+ Stavka liste', snippet: '\n- Nova stavka' },
                { label: '+ Citat', snippet: '\n> Istaknuta napomena' },
                {
                  label: '+ Tablica',
                  snippet: '\n| Stupac 1 | Stupac 2 |\n| --- | --- |\n| Podatak A | Podatak B |\n'
                }
              ].map((btn) => (
                <button
                  key={btn.label}
                  type="button"
                  onClick={() => insertSnippet(btn.snippet)}
                  className="px-2.5 py-1 text-[11px] font-medium rounded-md bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  {btn.label}
                </button>
              ))}
            </div>

            <textarea
              ref={textareaRef}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={16}
              placeholder="Upišite sadržaj dokumenta..."
              className="w-full p-3.5 text-sm leading-relaxed rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-red-600"
            />

            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span>Tipografski prijelom s punom podrškom za hrvatska slova (č, ć, ž, š, đ)</span>
              <span className="tabular-nums">
                Riječi: {wordCount} • Znakova: {charCount}
              </span>
            </div>
          </div>

          <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Oblikovanje stranice
            </h2>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Naziv PDF datoteke
              </label>
              <input
                type="text"
                value={fileName}
                onChange={(e) => setFileName(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Papir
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
                  Font
                </label>
                <select
                  value={font}
                  onChange={(e) => setFont(e.target.value as FontPreset)}
                  className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="sans">Sans</option>
                  <option value="serif">Serif</option>
                  <option value="mono">Mono</option>
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-xs text-slate-600 dark:text-slate-300">
                <span>Veličina teksta</span>
                <span>{fontSize} pt</span>
              </div>
              <input
                type="range"
                min={9}
                max={16}
                step={1}
                value={fontSize}
                onChange={(e) => setFontSize(Number(e.target.value))}
                className="w-full accent-red-700"
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={includeHeaderFooter}
                onChange={(e) => setIncludeHeaderFooter(e.target.checked)}
                className="accent-red-700"
              />
              <span>Zaglavlje s naslovom i datumom</span>
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={includePageNumbers}
                onChange={(e) => setIncludePageNumbers(e.target.checked)}
                className="accent-red-700"
              />
              <span>Numeriranje stranica u podnožju</span>
            </label>

            <button
              type="button"
              disabled={isBusy}
              onClick={() => void handleGenerate()}
              className="w-full py-2.5 px-4 rounded-lg bg-red-700 hover:bg-red-800 disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              {isBusy ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Izrada PDF-a...</span>
                </>
              ) : (
                <>
                  <FilePlus2 className="w-4 h-4" />
                  <span>Stvori PDF i otvori</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
