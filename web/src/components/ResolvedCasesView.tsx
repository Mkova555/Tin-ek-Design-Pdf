import { useMemo, useState } from 'react';
import {
  Download,
  FileEdit,
  Landmark,
  Pencil,
  Plus,
  Search,
  Trash2
} from 'lucide-react';
import {
  CASE_OUTCOME_LABELS,
  CaseOutcome,
  LEX_DEFAULTS,
  ResolvedCase
} from '../types/lexarhiv';
import {
  createId,
  formatDateHr,
  formatDateInputValue,
  parseDateInputValue,
  triggerBrowserDownload
} from '../utils/formatters';
import { generateResolvedCasePdf } from '../utils/lexPdfExporter';
import { LexEmptyState, LexModal, StatusPill } from './LexCommon';

interface ResolvedCasesViewProps {
  cases: ResolvedCase[];
  onSaveCase: (item: ResolvedCase) => Promise<void>;
  onDeleteCase: (id: string) => Promise<void>;
  onDraftDopisFromCase: (subject: string, body: string) => void;
  onNotify: (msg: string) => void;
}

export function ResolvedCasesView({
  cases,
  onSaveCase,
  onDeleteCase,
  onDraftDopisFromCase,
  onNotify
}: ResolvedCasesViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedType, setSelectedType] = useState('Svi');
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<ResolvedCase | null>(null);

  const [title, setTitle] = useState('');
  const [caseNumber, setCaseNumber] = useState('');
  const [disputeType, setDisputeType] = useState(LEX_DEFAULTS.disputeTypes[0]);
  const [court, setCourt] = useState('');
  const [opposingParty, setOpposingParty] = useState('');
  const [outcome, setOutcome] = useState<CaseOutcome>('USPJESNO_RIJESENO');
  const [awardedAmount, setAwardedAmount] = useState('');
  const [resolvedDateMs, setResolvedDateMs] = useState(Date.now());
  const [legalSummary, setLegalSummary] = useState('');

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return cases
      .filter((c) => {
        const matchesType = selectedType === 'Svi' || c.disputeType === selectedType;
        const matchesQ =
          !q ||
          c.title.toLowerCase().includes(q) ||
          c.caseNumber.toLowerCase().includes(q) ||
          c.court.toLowerCase().includes(q) ||
          c.legalSummary.toLowerCase().includes(q);
        return matchesType && matchesQ;
      })
      .sort((a, b) => b.resolvedDateEpochMs - a.resolvedDateEpochMs);
  }, [cases, searchQuery, selectedType]);

  const openEditor = (item: ResolvedCase | null) => {
    setEditing(item);
    setTitle(item?.title ?? '');
    setCaseNumber(item?.caseNumber ?? '');
    setDisputeType(item?.disputeType ?? LEX_DEFAULTS.disputeTypes[0]);
    setCourt(item?.court ?? '');
    setOpposingParty(item?.opposingParty ?? '');
    setOutcome(item?.outcome ?? 'USPJESNO_RIJESENO');
    setAwardedAmount(item?.awardedAmount ?? '');
    setResolvedDateMs(item?.resolvedDateEpochMs ?? Date.now());
    setLegalSummary(item?.legalSummary ?? '');
    setShowModal(true);
  };

  return (
    <div className="h-full overflow-y-auto px-4 sm:px-6 lg:px-10 py-6">
      <div className="max-w-5xl mx-auto space-y-5 pb-16">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h1 className="font-editorial text-2xl font-bold text-[#182230] dark:text-[#F1ECE1]">
              Baza uspješno riješenih sporova i tužbi
            </h1>
            <p className="text-xs sm:text-sm text-[#5A6577] dark:text-[#A7B2C4] max-w-2xl">
              Arhiva pravomoćnih presuda, nagodbi i uspješnih pravnih argumenata spremnih za preuzimanje ili izradu novih dopisa.
            </p>
          </div>
          <button
            type="button"
            onClick={() => openEditor(null)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0F1E36] hover:bg-[#1D3354] dark:bg-[#E5B85C] dark:text-[#0F1E36] text-white text-xs font-semibold shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Dodaj riješeni spor</span>
          </button>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-[#5A6577] dark:text-[#A7B2C4] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Pretraži broj predmeta, sud, pravnu osnovu..."
            className="w-full pl-10 pr-4 py-2.5 text-xs sm:text-sm rounded-xl border border-[#D4CEC0] dark:border-[#2D3E59] bg-white dark:bg-[#131E31]"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          {['Svi', ...LEX_DEFAULTS.disputeTypes].map((dt) => (
            <button
              key={dt}
              type="button"
              onClick={() => setSelectedType(dt)}
              className={`px-3 py-1 rounded-xl text-xs font-semibold border cursor-pointer ${
                selectedType === dt
                  ? 'bg-[#0F1E36] text-white border-[#0F1E36] dark:bg-[#1D3354] dark:border-[#E5B85C]/50'
                  : 'bg-white dark:bg-[#131E31] text-[#5A6577] dark:text-[#A7B2C4] border-[#D4CEC0] dark:border-[#2D3E59]'
              }`}
            >
              {dt}
            </button>
          ))}
        </div>

        {filtered.length === 0 ? (
          <LexEmptyState
            title="Baza riješenih sporova je prazna"
            subtitle="Spremite uspješno okončane sporove i tužbe s brojem predmeta, sudom, ishodom i obrazloženjem kao trajni presedan."
            actionLabel="Dodaj riješeni spor"
            onAction={() => openEditor(null)}
          />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {filtered.map((item) => (
              <div
                key={item.id}
                className="rounded-2xl bg-white dark:bg-[#131E31] border border-[#D4CEC0] dark:border-[#2D3E59] p-4 sm:p-5 space-y-3 shadow-xs flex flex-col justify-between"
              >
                <div className="space-y-3">
                  <div className="flex items-start gap-2.5">
                    <Landmark className="w-6 h-6 text-[#1E6B4B] dark:text-[#6EE7B7] shrink-0 mt-0.5" />
                    <div className="min-w-0 flex-1">
                      <h3 className="text-sm font-bold text-[#182230] dark:text-[#F1ECE1]">
                        {item.title}
                      </h3>
                      <p className="font-mono-lex text-[11px] text-[#5A6577] dark:text-[#A7B2C4]">
                        {item.caseNumber || 'Bez broja'} • {formatDateHr(item.resolvedDateEpochMs)}
                      </p>
                    </div>
                    <StatusPill text={CASE_OUTCOME_LABELS[item.outcome]} tone="emerald" />
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    <StatusPill text={item.disputeType} tone="navy" />
                    {item.court && <StatusPill text={item.court} tone="neutral" />}
                    {item.awardedAmount && (
                      <StatusPill text={`Vrijednost: ${item.awardedAmount}`} tone="brass" />
                    )}
                  </div>

                  {item.opposingParty && (
                    <p className="text-xs text-[#5A6577] dark:text-[#A7B2C4]">
                      Protustranka: {item.opposingParty}
                    </p>
                  )}

                  {item.legalSummary && (
                    <p className="text-xs sm:text-sm text-[#182230] dark:text-[#F1ECE1] leading-relaxed whitespace-pre-line">
                      {item.legalSummary}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-[#D4CEC0]/40 dark:border-[#2D3E59]/70">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        const pdf = await generateResolvedCasePdf(item);
                        const name = `Spor_${(item.caseNumber || item.title).replace(/[/\\]/g, '_')}.pdf`;
                        triggerBrowserDownload(name, 'application/pdf', pdf);
                        onNotify(`Preuzeto: ${name}`);
                      }}
                      title="Preuzmi sažetak spora (PDF)"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#D4CEC0] dark:border-[#2D3E59] hover:border-[#B8862B] text-xs font-semibold cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onDraftDopisFromCase(
                          `Poziv na praksu u predmetu ${item.caseNumber} – ${item.title}`,
                          `Nastavno na uspješno riješen predmet br. ${item.caseNumber} pred ${item.court} (ishod: ${CASE_OUTCOME_LABELS[item.outcome]}):\n\n${item.legalSummary}`
                        )
                      }
                      title="Izradi dopis na temelju spora"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#D4CEC0] dark:border-[#2D3E59] hover:border-[#B8862B] text-xs font-semibold cursor-pointer"
                    >
                      <FileEdit className="w-3.5 h-3.5 text-[#B8862B] dark:text-[#E5B85C]" />
                      <span>Novi dopis</span>
                    </button>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditor(item)}
                      aria-label="Uredi predmet"
                      className="p-1.5 rounded-lg text-[#5A6577] hover:text-[#182230] dark:text-[#A7B2C4] dark:hover:text-white cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void onDeleteCase(item.id)}
                      aria-label="Obriši predmet"
                      className="p-1.5 rounded-lg text-[#B3261E] dark:text-[#FCA5A5] hover:bg-red-500/10 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {showModal && (
        <LexModal
          title={editing ? 'Uredi riješeni spor' : 'Novi riješeni spor / tužba'}
          onClose={() => setShowModal(false)}
          footer={
            <>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-[#5A6577] dark:text-[#A7B2C4] cursor-pointer"
              >
                Odustani
              </button>
              <button
                type="button"
                disabled={!title.trim()}
                onClick={async () => {
                  await onSaveCase({
                    id: editing?.id ?? createId(),
                    title: title.trim(),
                    caseNumber: caseNumber.trim(),
                    disputeType,
                    court: court.trim(),
                    opposingParty: opposingParty.trim(),
                    outcome,
                    awardedAmount: awardedAmount.trim(),
                    resolvedDateEpochMs: resolvedDateMs,
                    legalSummary: legalSummary.trim(),
                    rubrika: 'Riješeni sporovi',
                    updatedAtMs: Date.now()
                  });
                  setShowModal(false);
                }}
                className="px-4 py-2 rounded-xl bg-[#0F1E36] hover:bg-[#1D3354] dark:bg-[#E5B85C] dark:text-[#0F1E36] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                Spremi
              </button>
            </>
          }
        >
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[#5A6577] dark:text-[#A7B2C4]">
              Naziv predmeta / tužbe *
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-xl border border-[#D4CEC0] dark:border-[#2D3E59] bg-white dark:bg-[#0B1220]"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-[#5A6577] dark:text-[#A7B2C4]">
                Broj predmeta (npr. P-120/2025)
              </label>
              <input
                type="text"
                value={caseNumber}
                onChange={(e) => setCaseNumber(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl border border-[#D4CEC0] dark:border-[#2D3E59] bg-white dark:bg-[#0B1220]"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-[#5A6577] dark:text-[#A7B2C4]">
                Sud / Nadležno tijelo
              </label>
              <input
                type="text"
                value={court}
                onChange={(e) => setCourt(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl border border-[#D4CEC0] dark:border-[#2D3E59] bg-white dark:bg-[#0B1220]"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-[#5A6577] dark:text-[#A7B2C4]">
                Vrsta spora
              </label>
              <select
                value={disputeType}
                onChange={(e) => setDisputeType(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl border border-[#D4CEC0] dark:border-[#2D3E59] bg-white dark:bg-[#0B1220]"
              >
                {LEX_DEFAULTS.disputeTypes.map((dt) => (
                  <option key={dt} value={dt}>
                    {dt}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-[#5A6577] dark:text-[#A7B2C4]">
                Ishod
              </label>
              <select
                value={outcome}
                onChange={(e) => setOutcome(e.target.value as CaseOutcome)}
                className="w-full px-3 py-2 text-xs rounded-xl border border-[#D4CEC0] dark:border-[#2D3E59] bg-white dark:bg-[#0B1220]"
              >
                {(Object.keys(CASE_OUTCOME_LABELS) as CaseOutcome[]).map((k) => (
                  <option key={k} value={k}>
                    {CASE_OUTCOME_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-[#5A6577] dark:text-[#A7B2C4]">
                Datum rješenja
              </label>
              <input
                type="date"
                value={formatDateInputValue(resolvedDateMs)}
                onChange={(e) => setResolvedDateMs(parseDateInputValue(e.target.value))}
                className="w-full px-3 py-2 text-xs rounded-xl border border-[#D4CEC0] dark:border-[#2D3E59] bg-white dark:bg-[#0B1220]"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-[#5A6577] dark:text-[#A7B2C4]">
                Dosuđeni iznos / Vrijednost spora
              </label>
              <input
                type="text"
                value={awardedAmount}
                onChange={(e) => setAwardedAmount(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl border border-[#D4CEC0] dark:border-[#2D3E59] bg-white dark:bg-[#0B1220]"
              />
            </div>
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[#5A6577] dark:text-[#A7B2C4]">
              Protustranka / Stranka
            </label>
            <input
              type="text"
              value={opposingParty}
              onChange={(e) => setOpposingParty(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-xl border border-[#D4CEC0] dark:border-[#2D3E59] bg-white dark:bg-[#0B1220]"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[#5A6577] dark:text-[#A7B2C4]">
              Pravni argumenti, članci zakona i sažetak
            </label>
            <textarea
              value={legalSummary}
              onChange={(e) => setLegalSummary(e.target.value)}
              rows={4}
              className="w-full px-3 py-2 text-xs rounded-xl border border-[#D4CEC0] dark:border-[#2D3E59] bg-white dark:bg-[#0B1220]"
            />
          </div>
        </LexModal>
      )}
    </div>
  );
}
