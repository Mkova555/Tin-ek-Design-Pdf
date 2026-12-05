import { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  BookUser,
  CloudUpload,
  Download,
  FileEdit,
  FolderLock,
  Landmark,
  Pencil,
  Plus,
  Trash2,
  Video
} from 'lucide-react';
import {
  ArchiveItem,
  DeadlineItem,
  LEX_DEFAULTS,
  PlannerTask,
  ResolvedCase
} from '../types/lexarhiv';
import {
  createId,
  daysUntilEpoch,
  formatDateHr,
  formatDateInputValue,
  parseDateInputValue,
  triggerBrowserDownload
} from '../utils/formatters';
import { generateDeadlinesReportPdf } from '../utils/lexPdfExporter';
import { LexEmptyState, LexModal, StatusPill } from './LexCommon';

interface OverviewViewProps {
  archiveItems: ArchiveItem[];
  deadlines: DeadlineItem[];
  plannerTasks: PlannerTask[];
  resolvedCases: ResolvedCase[];
  onNavigateToArchive: () => void;
  onNavigateToDopis: () => void;
  onNavigateToPlanner: () => void;
  onNavigateToStudio: () => void;
  onNavigateToCases: () => void;
  onUploadFile: (opts: {
    file: File;
    title: string;
    rubrika: string;
    docDateEpochMs: number;
    encrypt: boolean;
  }) => Promise<void>;
  onSaveDeadline: (item: DeadlineItem) => Promise<void>;
  onToggleDeadline: (item: DeadlineItem) => Promise<void>;
  onDeleteDeadline: (id: string) => Promise<void>;
  onNotify: (msg: string) => void;
}

export function OverviewView({
  archiveItems,
  deadlines,
  plannerTasks,
  resolvedCases,
  onNavigateToArchive,
  onNavigateToDopis,
  onNavigateToPlanner,
  onNavigateToStudio,
  onNavigateToCases,
  onUploadFile,
  onSaveDeadline,
  onToggleDeadline,
  onDeleteDeadline,
  onNotify
}: OverviewViewProps) {
  const [deadlineFilter, setDeadlineFilter] = useState<'AKTIVNI' | 'ZAVRSENI' | 'SVI'>('AKTIVNI');
  const [showDeadlineModal, setShowDeadlineModal] = useState(false);
  const [editingDeadline, setEditingDeadline] = useState<DeadlineItem | null>(null);
  const [pendingUploadFile, setPendingUploadFile] = useState<File | null>(null);
  const quickFileInputRef = useRef<HTMLInputElement | null>(null);

  // Deadline modal fields
  const [dlTitle, setDlTitle] = useState('');
  const [dlCaseNumber, setDlCaseNumber] = useState('');
  const [dlDueDateMs, setDlDueDateMs] = useState(Date.now() + 7 * 86_400_000);
  const [dlNotes, setDlNotes] = useState('');
  const [dlCompleted, setDlCompleted] = useState(false);

  // Quick upload modal fields
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadRubrika, setUploadRubrika] = useState('Sudski spisi');
  const [uploadEncrypt, setUploadEncrypt] = useState(true);

  const activeDeadlinesCount = deadlines.filter((d) => !d.completed).length;
  const openTasksCount = plannerTasks.filter((t) => !t.completed).length;

  const filteredDeadlines = useMemo(() => {
    const sorted = [...deadlines].sort((a, b) => a.dueDateEpochMs - b.dueDateEpochMs);
    if (deadlineFilter === 'ZAVRSENI') return sorted.filter((d) => d.completed);
    if (deadlineFilter === 'SVI') return sorted;
    return sorted.filter((d) => !d.completed);
  }, [deadlines, deadlineFilter]);

  const openDeadlineDialog = (item: DeadlineItem | null) => {
    setEditingDeadline(item);
    setDlTitle(item?.title ?? '');
    setDlCaseNumber(item?.caseNumber ?? '');
    setDlDueDateMs(item?.dueDateEpochMs ?? Date.now() + 7 * 86_400_000);
    setDlNotes(item?.notes ?? '');
    setDlCompleted(item?.completed ?? false);
    setShowDeadlineModal(true);
  };

  const handleSaveDeadlineSubmit = async () => {
    if (!dlTitle.trim()) return;
    const next: DeadlineItem = {
      id: editingDeadline?.id ?? createId(),
      title: dlTitle.trim(),
      caseNumber: dlCaseNumber.trim(),
      authority: editingDeadline?.authority ?? '',
      rubrika: editingDeadline?.rubrika ?? 'Sudski spisi',
      dueDateEpochMs: dlDueDateMs,
      priority: 'HIGH',
      completed: dlCompleted,
      notes: dlNotes.trim(),
      updatedAtMs: Date.now()
    };
    await onSaveDeadline(next);
    setShowDeadlineModal(false);
  };

  const handleDownloadDeadlinesPdf = async () => {
    try {
      const pdfBytes = await generateDeadlinesReportPdf(deadlines);
      triggerBrowserDownload('Moji_Rokovi.pdf', 'application/pdf', pdfBytes);
      onNotify('Preuzet PDF izvještaj: Moji_Rokovi.pdf');
    } catch {
      onNotify('Greška pri izradi PDF izvještaja rokova.');
    }
  };

  return (
    <div className="h-full overflow-y-auto px-4 sm:px-6 lg:px-10 py-6">
      <div className="max-w-5xl mx-auto space-y-6 pb-16">
        <input
          ref={quickFileInputRef}
          type="file"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) {
              setUploadTitle('');
              setUploadRubrika('Sudski spisi');
              setUploadEncrypt(true);
              setPendingUploadFile(file);
            }
            e.target.value = '';
          }}
          className="sr-only"
          aria-label="Odaberi datoteku za šifrirani uvoz"
        />

        {/* Hero Banner */}
        <section className="rounded-3xl bg-gradient-to-br from-[#0F1E36] to-[#1D3354] p-6 sm:p-7 shadow-lg border border-[#2D3E59]/60 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1.5">
            <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-white tracking-tight">
              Moja privatna arhiva
            </h1>
            <p className="text-xs sm:text-sm text-slate-200/90 leading-relaxed max-w-2xl">
              Sve ostaje samo na ovom uređaju, šifrirano i dostupno bez interneta.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => quickFileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#B8862B] hover:bg-[#a47624] text-white text-xs font-semibold shadow-sm transition-colors cursor-pointer"
            >
              <CloudUpload className="w-4 h-4" />
              <span>Brzi uvoz datoteke</span>
            </button>
          </div>
        </section>

        {/* Brzi izbornik — 2 columns on mobile/tablet, 3 columns on wide desktop */}
        <section className="space-y-3">
          <h2 className="text-base sm:text-lg font-bold text-[#182230] dark:text-[#F1ECE1]">
            Brzi izbornik
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <ShortcutCard
              icon={<CloudUpload className="w-5 h-5" />}
              title="Uvezi datoteku"
              subtitle="Upload i enkripcija"
              onClick={() => quickFileInputRef.current?.click()}
            />
            <ShortcutCard
              icon={<FileEdit className="w-5 h-5" />}
              title="Napiši dopis"
              subtitle="Predlošci i PDF"
              onClick={onNavigateToDopis}
            />
            <ShortcutCard
              icon={<FolderLock className="w-5 h-5" />}
              title="Moji dokumenti"
              subtitle={`Arhiv (${archiveItems.length})`}
              onClick={onNavigateToArchive}
            />
            <ShortcutCard
              icon={<Video className="w-5 h-5" />}
              title="Uredi medije"
              subtitle="Slike, dok., video"
              onClick={onNavigateToStudio}
            />
            <ShortcutCard
              icon={<BookUser className="w-5 h-5" />}
              title="Planer i adresar"
              subtitle={`Zadaci (${openTasksCount}) i brojevi`}
              onClick={onNavigateToPlanner}
            />
            <ShortcutCard
              icon={<Landmark className="w-5 h-5" />}
              title="Riješeni sporovi"
              subtitle={`Baza tužbi (${resolvedCases.length})`}
              onClick={onNavigateToCases}
            />
          </div>
        </section>

        {/* Moji rokovi */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base sm:text-lg font-bold text-[#182230] dark:text-[#F1ECE1]">
              Moji rokovi ({activeDeadlinesCount})
            </h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleDownloadDeadlinesPdf()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-[#B8862B] dark:text-[#E5B85C] hover:bg-[#F6E8C8]/40 dark:hover:bg-[#1D2B42] transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Preuzmi PDF</span>
              </button>
              <button
                type="button"
                onClick={() => openDeadlineDialog(null)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0F1E36] hover:bg-[#1D3354] dark:bg-[#1D2B42] dark:hover:bg-[#2D3E59] text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Novi rok</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {(
              [
                ['AKTIVNI', `Aktivni (${activeDeadlinesCount})`],
                ['ZAVRSENI', 'Završeni'],
                ['SVI', 'Svi']
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setDeadlineFilter(key)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                  deadlineFilter === key
                    ? 'bg-[#0F1E36] text-white border-[#0F1E36] dark:bg-[#1D3354] dark:border-[#E5B85C]/50 dark:text-[#F1ECE1]'
                    : 'bg-white dark:bg-[#131E31] text-[#5A6577] dark:text-[#A7B2C4] border-[#D4CEC0] dark:border-[#2D3E59] hover:border-[#B8862B]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {filteredDeadlines.length === 0 ? (
            <LexEmptyState
              title="Nema aktivnih rokova"
              subtitle="Dodajte važan datum ili rok pritiskom na gumb Novi rok."
              actionLabel="Dodaj rok"
              onAction={() => openDeadlineDialog(null)}
            />
          ) : (
            <div className="space-y-2.5">
              {filteredDeadlines.map((dl) => {
                const days = daysUntilEpoch(dl.dueDateEpochMs);
                const pill = dl.completed
                  ? { text: 'Završeno', tone: 'emerald' as const }
                  : days < 0
                    ? { text: `Isteklo (${-days} d.)`, tone: 'crimson' as const }
                    : days === 0
                      ? { text: 'DANAS!', tone: 'crimson' as const }
                      : days <= 3
                        ? { text: `Za ${days} d.`, tone: 'amber' as const }
                        : { text: `Za ${days} d.`, tone: 'navy' as const };

                return (
                  <div
                    key={dl.id}
                    className="rounded-2xl bg-white dark:bg-[#131E31] border border-[#D4CEC0] dark:border-[#2D3E59] p-3.5 sm:p-4 flex items-center gap-3 shadow-xs"
                  >
                    <button
                      type="button"
                      onClick={() => void onToggleDeadline(dl)}
                      aria-label="Označi rok"
                      className="p-1 text-[#0F1E36] dark:text-[#E5B85C] cursor-pointer"
                    >
                      {dl.completed ? (
                        <CheckCircle2 className="w-5 h-5 text-[#1E6B4B] dark:text-[#6EE7B7]" />
                      ) : (
                        <Circle className="w-5 h-5" />
                      )}
                    </button>
                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-sm font-semibold text-[#182230] dark:text-[#F1ECE1] ${
                          dl.completed ? 'line-through opacity-60' : ''
                        }`}
                      >
                        {dl.title}
                      </p>
                      <p className="text-xs text-[#5A6577] dark:text-[#A7B2C4]">
                        {formatDateHr(dl.dueDateEpochMs)}
                        {dl.caseNumber ? ` • ${dl.caseNumber}` : ''}
                        {dl.notes ? ` — ${dl.notes}` : ''}
                      </p>
                    </div>
                    <StatusPill text={pill.text} tone={pill.tone} />
                    <button
                      type="button"
                      onClick={() => openDeadlineDialog(dl)}
                      aria-label="Uredi rok"
                      className="p-2 rounded-lg text-[#5A6577] hover:text-[#182230] dark:text-[#A7B2C4] dark:hover:text-white cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void onDeleteDeadline(dl.id)}
                      aria-label="Obriši rok"
                      className="p-2 rounded-lg text-[#B3261E] dark:text-[#FCA5A5] hover:bg-red-500/10 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Add/Edit Deadline Modal */}
      {showDeadlineModal && (
        <LexModal
          title={editingDeadline ? 'Uredi rok' : 'Novi rok'}
          onClose={() => setShowDeadlineModal(false)}
          footer={
            <>
              <button
                type="button"
                onClick={() => setShowDeadlineModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-[#5A6577] dark:text-[#A7B2C4] hover:bg-slate-200/40 cursor-pointer"
              >
                Odustani
              </button>
              <button
                type="button"
                disabled={!dlTitle.trim()}
                onClick={() => void handleSaveDeadlineSubmit()}
                className="px-4 py-2 rounded-xl bg-[#0F1E36] hover:bg-[#1D3354] dark:bg-[#E5B85C] dark:text-[#0F1E36] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                Spremi
              </button>
            </>
          }
        >
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[#5A6577] dark:text-[#A7B2C4]">
              Naziv roka *
            </label>
            <input
              type="text"
              value={dlTitle}
              onChange={(e) => setDlTitle(e.target.value)}
              placeholder="Npr. Rok za žalbu"
              className="w-full px-3 py-2 text-xs rounded-xl border border-[#D4CEC0] dark:border-[#2D3E59] bg-white dark:bg-[#0B1220]"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[#5A6577] dark:text-[#A7B2C4]">
              Datum roka
            </label>
            <input
              type="date"
              value={formatDateInputValue(dlDueDateMs)}
              onChange={(e) => setDlDueDateMs(parseDateInputValue(e.target.value))}
              className="w-full px-3 py-2 text-xs rounded-xl border border-[#D4CEC0] dark:border-[#2D3E59] bg-white dark:bg-[#0B1220]"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[#5A6577] dark:text-[#A7B2C4]">
              Broj spisa / sud (neobavezno)
            </label>
            <input
              type="text"
              value={dlCaseNumber}
              onChange={(e) => setDlCaseNumber(e.target.value)}
              placeholder="npr. P-120/2026"
              className="w-full px-3 py-2 text-xs rounded-xl border border-[#D4CEC0] dark:border-[#2D3E59] bg-white dark:bg-[#0B1220]"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[#5A6577] dark:text-[#A7B2C4]">
              Kratka napomena
            </label>
            <textarea
              value={dlNotes}
              onChange={(e) => setDlNotes(e.target.value)}
              rows={2}
              className="w-full px-3 py-2 text-xs rounded-xl border border-[#D4CEC0] dark:border-[#2D3E59] bg-white dark:bg-[#0B1220]"
            />
          </div>
          {editingDeadline && (
            <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={dlCompleted}
                onChange={(e) => setDlCompleted(e.target.checked)}
                className="accent-[#B8862B]"
              />
              <span>Rok je izvršen</span>
            </label>
          )}
        </LexModal>
      )}

      {/* Quick Upload Modal */}
      {pendingUploadFile && (
        <LexModal
          title="Spremi u privatni arhiv"
          onClose={() => setPendingUploadFile(null)}
          footer={
            <>
              <button
                type="button"
                onClick={() => setPendingUploadFile(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-[#5A6577] dark:text-[#A7B2C4] cursor-pointer"
              >
                Odustani
              </button>
              <button
                type="button"
                onClick={() => {
                  const file = pendingUploadFile;
                  setPendingUploadFile(null);
                  void onUploadFile({
                    file,
                    title: uploadTitle.trim() || file.name,
                    rubrika: uploadRubrika,
                    docDateEpochMs: Date.now(),
                    encrypt: uploadEncrypt
                  });
                }}
                className="px-4 py-2 rounded-xl bg-[#0F1E36] hover:bg-[#1D3354] dark:bg-[#E5B85C] dark:text-[#0F1E36] text-white text-xs font-semibold cursor-pointer"
              >
                Spremi
              </button>
            </>
          }
        >
          <p className="text-xs text-[#5A6577] dark:text-[#A7B2C4]">
            Datoteka: <strong className="text-[#182230] dark:text-[#F1ECE1]">{pendingUploadFile.name}</strong>
          </p>
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[#5A6577] dark:text-[#A7B2C4]">
              Naziv (ostavite prazno za naziv datoteke)
            </label>
            <input
              type="text"
              value={uploadTitle}
              onChange={(e) => setUploadTitle(e.target.value)}
              placeholder={pendingUploadFile.name}
              className="w-full px-3 py-2 text-xs rounded-xl border border-[#D4CEC0] dark:border-[#2D3E59] bg-white dark:bg-[#0B1220]"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[#5A6577] dark:text-[#A7B2C4]">
              Rubrika
            </label>
            <select
              value={uploadRubrika}
              onChange={(e) => setUploadRubrika(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-xl border border-[#D4CEC0] dark:border-[#2D3E59] bg-white dark:bg-[#0B1220]"
            >
              {LEX_DEFAULTS.defaultRubrike.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
          <label className="flex items-center justify-between pt-1 text-xs font-medium cursor-pointer">
            <span>Šifriraj datoteku (AES-256)</span>
            <input
              type="checkbox"
              checked={uploadEncrypt}
              onChange={(e) => setUploadEncrypt(e.target.checked)}
              className="accent-[#B8862B] w-4 h-4"
            />
          </label>
        </LexModal>
      )}
    </div>
  );
}

function ShortcutCard({
  icon,
  title,
  subtitle,
  onClick
}: {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full text-left rounded-2xl bg-white dark:bg-[#131E31] border border-[#D4CEC0]/80 dark:border-[#2D3E59] hover:border-[#B8862B] dark:hover:border-[#E5B85C] p-3.5 flex items-center gap-3 transition-all shadow-xs cursor-pointer group"
    >
      <div className="w-11 h-11 rounded-xl bg-[#D9E2F1] dark:bg-[#1D3354] text-[#0F1E36] dark:text-[#E5B85C] flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
        {icon}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xs sm:text-sm font-bold text-[#182230] dark:text-[#F1ECE1] truncate">
          {title}
        </p>
        <p className="text-[11px] sm:text-xs text-[#5A6577] dark:text-[#A7B2C4] truncate">
          {subtitle}
        </p>
      </div>
    </button>
  );
}
