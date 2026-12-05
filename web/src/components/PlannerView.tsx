import { useMemo, useRef, useState } from 'react';
import {
  CheckSquare,
  CloudUpload,
  Copy,
  Download,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Search,
  Square,
  Trash2
} from 'lucide-react';
import {
  CONTACT_CATEGORY_LABELS,
  CheckStep,
  ContactCategory,
  DirectoryContact,
  LEX_DEFAULTS,
  PRIORITY_LABELS,
  PlannerTask,
  PriorityLevel
} from '../types/lexarhiv';
import {
  createId,
  formatDateHr,
  formatDateInputValue,
  parseDateInputValue,
  triggerBrowserDownload
} from '../utils/formatters';
import {
  generateContactsReportPdf,
  generatePlannerReportPdf
} from '../utils/lexPdfExporter';
import { LexEmptyState, LexModal, PriorityBadge, StatusPill } from './LexCommon';

interface PlannerViewProps {
  tasks: PlannerTask[];
  contacts: DirectoryContact[];
  onSaveTask: (task: PlannerTask) => Promise<void>;
  onToggleTaskComplete: (task: PlannerTask) => Promise<void>;
  onToggleTaskCheck: (task: PlannerTask, checkIndex: number) => Promise<void>;
  onDeleteTask: (id: string) => Promise<void>;
  onSaveContact: (contact: DirectoryContact) => Promise<void>;
  onDeleteContact: (id: string) => Promise<void>;
  onNotify: (msg: string) => void;
}

export function PlannerView({
  tasks,
  contacts,
  onSaveTask,
  onToggleTaskComplete,
  onToggleTaskCheck,
  onDeleteTask,
  onSaveContact,
  onDeleteContact,
  onNotify
}: PlannerViewProps) {
  const [subTab, setSubTab] = useState<'tasks' | 'contacts'>('tasks');

  // Tasks state
  const [taskFilter, setTaskFilter] = useState<'U_TIJEKU' | 'ZAVRSENO' | 'SVI'>('U_TIJEKU');
  const [showTaskModal, setShowTaskModal] = useState(false);
  const [editingTask, setEditingTask] = useState<PlannerTask | null>(null);
  const [tTitle, setTTitle] = useState('');
  const [tDesc, setTDesc] = useState('');
  const [tRubrika, setTRubrika] = useState('Planer');
  const [tPriority, setTPriority] = useState<PriorityLevel>('MEDIUM');
  const [tDueDateMs, setTDueDateMs] = useState(Date.now() + 3 * 86_400_000);
  const [tChecks, setTChecks] = useState<CheckStep[]>([]);
  const [newCheckText, setNewCheckText] = useState('');

  // Contacts state
  const [contactSearch, setContactSearch] = useState('');
  const [selectedCat, setSelectedCat] = useState<ContactCategory | 'ALL'>('ALL');
  const [showContactModal, setShowContactModal] = useState(false);
  const [editingContact, setEditingContact] = useState<DirectoryContact | null>(null);
  const [cName, setCName] = useState('');
  const [cCategory, setCCategory] = useState<ContactCategory>('STRANKA');
  const [cAddress, setCAddress] = useState('');
  const [cPhone, setCPhone] = useState('');
  const [cEmail, setCEmail] = useState('');
  const [cRefNo, setCRefNo] = useState('');
  const [cNotes, setCNotes] = useState('');
  const csvImportRef = useRef<HTMLInputElement | null>(null);

  const filteredTasks = useMemo(() => {
    const sorted = [...tasks].sort((a, b) => a.dueDateEpochMs - b.dueDateEpochMs);
    if (taskFilter === 'ZAVRSENO') return sorted.filter((t) => t.completed);
    if (taskFilter === 'SVI') return sorted;
    return sorted.filter((t) => !t.completed);
  }, [tasks, taskFilter]);

  const filteredContacts = useMemo(() => {
    const q = contactSearch.trim().toLowerCase();
    return contacts
      .filter((c) => {
        const matchesCat = selectedCat === 'ALL' || c.category === selectedCat;
        const matchesQ =
          !q ||
          c.name.toLowerCase().includes(q) ||
          c.address.toLowerCase().includes(q) ||
          c.phone.toLowerCase().includes(q) ||
          c.referenceNumber.toLowerCase().includes(q);
        return matchesCat && matchesQ;
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'hr'));
  }, [contacts, contactSearch, selectedCat]);

  const openTaskEditor = (task: PlannerTask | null) => {
    setEditingTask(task);
    setTTitle(task?.title ?? '');
    setTDesc(task?.description ?? '');
    setTRubrika(task?.rubrika ?? 'Planer');
    setTPriority(task?.priority ?? 'MEDIUM');
    setTDueDateMs(task?.dueDateEpochMs ?? Date.now() + 3 * 86_400_000);
    setTChecks(task?.checks ? [...task.checks] : []);
    setNewCheckText('');
    setShowTaskModal(true);
  };

  const openContactEditor = (contact: DirectoryContact | null) => {
    setEditingContact(contact);
    setCName(contact?.name ?? '');
    setCCategory(contact?.category ?? 'STRANKA');
    setCAddress(contact?.address ?? '');
    setCPhone(contact?.phone ?? '');
    setCEmail(contact?.email ?? '');
    setCRefNo(contact?.referenceNumber ?? '');
    setCNotes(contact?.notes ?? '');
    setShowContactModal(true);
  };

  const handleImportCsv = async (file: File) => {
    const raw = await file.text();
    const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
    const dataLines = lines[0]?.toLowerCase().includes('naziv') ? lines.slice(1) : lines;
    let count = 0;
    for (const line of dataLines) {
      const cols = line.split(/[;,]/).map((c) => c.trim().replace(/^"|"$/g, ''));
      if (cols[0]) {
        const cat = (['STRANKA', 'SUD', 'ODVJETNIK', 'INSTITUCIJA', 'OSTALO'] as ContactCategory[]).includes(
          cols[1] as ContactCategory
        )
          ? (cols[1] as ContactCategory)
          : 'OSTALO';
        await onSaveContact({
          id: createId(),
          name: cols[0],
          category: cat,
          address: cols[2] ?? '',
          phone: cols[3] ?? '',
          email: cols[4] ?? '',
          referenceNumber: cols[5] ?? '',
          notes: '',
          updatedAtMs: Date.now()
        });
        count++;
      }
    }
    onNotify(`Uvezeno kontakata: ${count}`);
  };

  return (
    <div className="h-full overflow-y-auto px-4 sm:px-6 lg:px-10 py-6">
      <div className="max-w-5xl mx-auto space-y-5 pb-16">
        <input
          ref={csvImportRef}
          type="file"
          accept=".csv,.txt,text/*"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleImportCsv(f);
            e.target.value = '';
          }}
          className="sr-only"
        />

        {/* Segmented tab */}
        <div className="grid grid-cols-2 p-1 rounded-2xl bg-[#ECE8DD] dark:bg-[#131E31] border border-[#D4CEC0] dark:border-[#2D3E59] max-w-md">
          <button
            type="button"
            onClick={() => setSubTab('tasks')}
            className={`py-2 text-xs font-bold rounded-xl transition-colors cursor-pointer ${
              subTab === 'tasks'
                ? 'bg-[#0F1E36] text-white dark:bg-[#E5B85C] dark:text-[#0F1E36] shadow-xs'
                : 'text-[#5A6577] dark:text-[#A7B2C4]'
            }`}
          >
            Zadaci i provjere ({tasks.filter((t) => !t.completed).length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('contacts')}
            className={`py-2 text-xs font-bold rounded-xl transition-colors cursor-pointer ${
              subTab === 'contacts'
                ? 'bg-[#0F1E36] text-white dark:bg-[#E5B85C] dark:text-[#0F1E36] shadow-xs'
                : 'text-[#5A6577] dark:text-[#A7B2C4]'
            }`}
          >
            Adresar i brojevi ({contacts.length})
          </button>
        </div>

        {subTab === 'tasks' ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-editorial text-xl font-bold text-[#182230] dark:text-[#F1ECE1]">
                Planer zadataka i provjeravanja
              </h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const pdf = await generatePlannerReportPdf(tasks);
                    triggerBrowserDownload('LexArhiv_Planer.pdf', 'application/pdf', pdf);
                    onNotify('Preuzet PDF: LexArhiv_Planer.pdf');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#D4CEC0] dark:border-[#2D3E59] text-xs font-semibold cursor-pointer"
                >
                  <Download className="w-4 h-4 text-[#B8862B] dark:text-[#E5B85C]" />
                  <span>PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => openTaskEditor(null)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F1E36] hover:bg-[#1D3354] dark:bg-[#E5B85C] dark:text-[#0F1E36] text-white text-xs font-semibold cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Novi zadatak</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {(
                [
                  ['U_TIJEKU', `U tijeku (${tasks.filter((t) => !t.completed).length})`],
                  ['ZAVRSENO', `Provjereno (${tasks.filter((t) => t.completed).length})`],
                  ['SVI', `Svi (${tasks.length})`]
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTaskFilter(key)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                    taskFilter === key
                      ? 'bg-[#0F1E36] text-white border-[#0F1E36] dark:bg-[#1D3354] dark:border-[#E5B85C]/50'
                      : 'bg-white dark:bg-[#131E31] text-[#5A6577] dark:text-[#A7B2C4] border-[#D4CEC0] dark:border-[#2D3E59]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {filteredTasks.length === 0 ? (
              <LexEmptyState
                title="Nema zadataka u planeru"
                subtitle="Dodajte zadatke s kontrolnim točkama za provjeravanje spisa, uplata, dostavnica i ročišta."
                actionLabel="Dodaj zadatak"
                onAction={() => openTaskEditor(null)}
              />
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                {filteredTasks.map((task) => {
                  const doneCount = task.checks.filter((c) => c.done).length;
                  const pct =
                    task.checks.length > 0
                      ? Math.round((doneCount / task.checks.length) * 100)
                      : 0;
                  return (
                    <div
                      key={task.id}
                      className="rounded-2xl bg-white dark:bg-[#131E31] border border-[#D4CEC0] dark:border-[#2D3E59] p-4 space-y-3 shadow-xs"
                    >
                      <div className="flex items-start gap-2.5">
                        <input
                          type="checkbox"
                          checked={task.completed}
                          onChange={() => void onToggleTaskComplete(task)}
                          aria-label={`Označi zadatak ${task.title}`}
                          className="mt-1 accent-[#1E6B4B] w-4 h-4 cursor-pointer"
                        />
                        <div className="min-w-0 flex-1">
                          <p
                            className={`text-sm font-bold text-[#182230] dark:text-[#F1ECE1] ${
                              task.completed ? 'line-through opacity-60' : ''
                            }`}
                          >
                            {task.title}
                          </p>
                          <p className="font-mono-lex text-[11px] text-[#5A6577] dark:text-[#A7B2C4]">
                            Rok: {formatDateHr(task.dueDateEpochMs)} • {task.rubrika}
                          </p>
                        </div>
                        <PriorityBadge priority={task.priority} />
                      </div>

                      {task.description && (
                        <p className="text-xs text-[#5A6577] dark:text-[#A7B2C4] leading-relaxed">
                          {task.description}
                        </p>
                      )}

                      {task.checks.length > 0 && (
                        <div className="pt-2 border-t border-[#D4CEC0]/40 dark:border-[#2D3E59]/70 space-y-2">
                          <div className="flex items-center justify-between text-xs font-semibold text-[#B8862B] dark:text-[#E5B85C]">
                            <span>
                              Provjeravanja ({doneCount}/{task.checks.length})
                            </span>
                            <span>{pct}%</span>
                          </div>
                          <div className="w-full h-1.5 rounded-full bg-[#ECE8DD] dark:bg-[#0B1220] overflow-hidden">
                            <div
                              className="h-full bg-[#1E6B4B] dark:bg-[#6EE7B7] transition-all"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <div className="space-y-1">
                            {task.checks.map((step, idx) => (
                              <button
                                key={`${task.id}-${idx}`}
                                type="button"
                                onClick={() => void onToggleTaskCheck(task, idx)}
                                className="w-full text-left flex items-center gap-2 py-1 text-xs cursor-pointer"
                              >
                                {step.done ? (
                                  <CheckSquare className="w-4 h-4 text-[#1E6B4B] dark:text-[#6EE7B7] shrink-0" />
                                ) : (
                                  <Square className="w-4 h-4 text-[#5A6577] dark:text-[#A7B2C4] shrink-0" />
                                )}
                                <span
                                  className={
                                    step.done
                                      ? 'line-through opacity-60'
                                      : 'text-[#182230] dark:text-[#F1ECE1]'
                                  }
                                >
                                  {step.text}
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="flex justify-end gap-1 pt-1">
                        <button
                          type="button"
                          onClick={() => openTaskEditor(task)}
                          aria-label="Uredi zadatak"
                          className="p-1.5 rounded-lg text-[#5A6577] hover:text-[#182230] dark:text-[#A7B2C4] dark:hover:text-white cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeleteTask(task.id)}
                          aria-label="Obriši zadatak"
                          className="p-1.5 rounded-lg text-[#B3261E] dark:text-[#FCA5A5] hover:bg-red-500/10 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#5A6577] dark:text-[#A7B2C4] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={contactSearch}
                  onChange={(e) => setContactSearch(e.target.value)}
                  placeholder="Pretraži adrese, brojeve telefona, OIB..."
                  className="w-full pl-10 pr-4 py-2.5 text-xs sm:text-sm rounded-xl border border-[#D4CEC0] dark:border-[#2D3E59] bg-white dark:bg-[#131E31]"
                />
              </div>
              <div className="flex flex-wrap gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => openContactEditor(null)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0F1E36] hover:bg-[#1D3354] dark:bg-[#E5B85C] dark:text-[#0F1E36] text-white text-xs font-semibold cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Dodaj kontakt</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const pdf = await generateContactsReportPdf(contacts);
                    triggerBrowserDownload('LexArhiv_Adresar.pdf', 'application/pdf', pdf);
                    onNotify('Preuzet PDF: LexArhiv_Adresar.pdf');
                  }}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-white dark:bg-[#131E31] border border-[#D4CEC0] dark:border-[#2D3E59] text-xs font-semibold cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-[#B8862B] dark:text-[#E5B85C]" />
                  <span>PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const csv = [
                      'Naziv;Kategorija;Adresa;Telefon;Email;OIB',
                      ...contacts.map(
                        (c) =>
                          `${c.name};${c.category};${c.address};${c.phone};${c.email};${c.referenceNumber}`
                      )
                    ].join('\n');
                    triggerBrowserDownload('LexArhiv_Adresar.csv', 'text/csv;charset=utf-8', csv);
                    onNotify('Preuzeta CSV tablica adresara.');
                  }}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-white dark:bg-[#131E31] border border-[#D4CEC0] dark:border-[#2D3E59] text-xs font-semibold cursor-pointer"
                >
                  <span>CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() => csvImportRef.current?.click()}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-white dark:bg-[#131E31] border border-[#D4CEC0] dark:border-[#2D3E59] text-xs font-semibold cursor-pointer"
                >
                  <CloudUpload className="w-3.5 h-3.5" />
                  <span>Uvezi</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setSelectedCat('ALL')}
                className={`px-3 py-1 rounded-xl text-xs font-semibold border cursor-pointer ${
                  selectedCat === 'ALL'
                    ? 'bg-[#0F1E36] text-white border-[#0F1E36] dark:bg-[#1D3354] dark:border-[#E5B85C]/50'
                    : 'bg-white dark:bg-[#131E31] text-[#5A6577] dark:text-[#A7B2C4] border-[#D4CEC0] dark:border-[#2D3E59]'
                }`}
              >
                Svi
              </button>
              {(Object.keys(CONTACT_CATEGORY_LABELS) as ContactCategory[]).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCat(cat)}
                  className={`px-3 py-1 rounded-xl text-xs font-semibold border cursor-pointer ${
                    selectedCat === cat
                      ? 'bg-[#0F1E36] text-white border-[#0F1E36] dark:bg-[#1D3354] dark:border-[#E5B85C]/50'
                      : 'bg-white dark:bg-[#131E31] text-[#5A6577] dark:text-[#A7B2C4] border-[#D4CEC0] dark:border-[#2D3E59]'
                  }`}
                >
                  {CONTACT_CATEGORY_LABELS[cat]}
                </button>
              ))}
            </div>

            {filteredContacts.length === 0 ? (
              <LexEmptyState
                title="Adresar i brojevi su prazni"
                subtitle="Spremite adrese sudova, stranaka, odvjetnika i institucija uz brojeve telefona i OIB-e."
                actionLabel="Dodaj kontakt"
                onAction={() => openContactEditor(null)}
              />
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                {filteredContacts.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-2xl bg-white dark:bg-[#131E31] border border-[#D4CEC0] dark:border-[#2D3E59] p-4 space-y-2 shadow-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-[#182230] dark:text-[#F1ECE1] truncate">
                        {c.name}
                      </h3>
                      <StatusPill text={CONTACT_CATEGORY_LABELS[c.category]} tone="emerald" />
                    </div>
                    {c.address && (
                      <p className="flex items-center gap-1.5 text-xs text-[#5A6577] dark:text-[#A7B2C4]">
                        <MapPin className="w-3.5 h-3.5 text-[#B8862B] dark:text-[#E5B85C] shrink-0" />
                        <span>{c.address}</span>
                      </p>
                    )}
                    {c.phone && (
                      <p className="flex items-center gap-1.5 font-mono-lex text-xs">
                        <Phone className="w-3.5 h-3.5 text-[#B8862B] dark:text-[#E5B85C] shrink-0" />
                        <span>{c.phone}</span>
                      </p>
                    )}
                    {c.email && (
                      <p className="flex items-center gap-1.5 text-xs text-[#5A6577] dark:text-[#A7B2C4]">
                        <Mail className="w-3.5 h-3.5 text-[#B8862B] dark:text-[#E5B85C] shrink-0" />
                        <span>{c.email}</span>
                      </p>
                    )}
                    {c.referenceNumber && (
                      <p className="font-mono-lex text-[11px] text-[#5A6577] dark:text-[#A7B2C4]">
                        OIB / Broj: {c.referenceNumber}
                      </p>
                    )}
                    {c.notes && (
                      <p className="text-xs text-[#5A6577] dark:text-[#A7B2C4]">{c.notes}</p>
                    )}

                    <div className="flex items-center justify-between pt-2 border-t border-[#D4CEC0]/40 dark:border-[#2D3E59]/70">
                      <div className="flex items-center gap-1">
                        {c.phone && (
                          <a
                            href={`tel:${c.phone}`}
                            aria-label="Nazovi"
                            className="p-1.5 rounded-lg text-[#1E6B4B] dark:text-[#6EE7B7] hover:bg-emerald-500/10"
                          >
                            <Phone className="w-4 h-4" />
                          </a>
                        )}
                        {c.address && (
                          <a
                            href={`https://maps.google.com/?q=${encodeURIComponent(c.address)}`}
                            target="_blank"
                            rel="noreferrer"
                            aria-label="Prikaži na karti"
                            className="p-1.5 rounded-lg text-[#5A6577] hover:text-[#182230] dark:text-[#A7B2C4] dark:hover:text-white"
                          >
                            <MapPin className="w-4 h-4" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={async () => {
                            const info = [c.name, c.address, c.phone, c.email]
                              .filter(Boolean)
                              .join('\n');
                            await navigator.clipboard.writeText(info);
                            onNotify('Podaci kopirani u međuspremnik.');
                          }}
                          aria-label="Kopiraj podatke"
                          className="p-1.5 rounded-lg text-[#5A6577] hover:text-[#182230] dark:text-[#A7B2C4] dark:hover:text-white cursor-pointer"
                        >
                          <Copy className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openContactEditor(c)}
                          aria-label="Uredi kontakt"
                          className="p-1.5 rounded-lg text-[#5A6577] hover:text-[#182230] dark:text-[#A7B2C4] dark:hover:text-white cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeleteContact(c.id)}
                          aria-label="Obriši kontakt"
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
        )}
      </div>

      {/* Task Editor Modal */}
      {showTaskModal && (
        <LexModal
          title={editingTask ? 'Uredi zadatak' : 'Novi zadatak i provjere'}
          onClose={() => setShowTaskModal(false)}
          footer={
            <>
              <button
                type="button"
                onClick={() => setShowTaskModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-[#5A6577] dark:text-[#A7B2C4] cursor-pointer"
              >
                Odustani
              </button>
              <button
                type="button"
                disabled={!tTitle.trim()}
                onClick={async () => {
                  const allDone = tChecks.length > 0 && tChecks.every((c) => c.done);
                  await onSaveTask({
                    id: editingTask?.id ?? createId(),
                    title: tTitle.trim(),
                    description: tDesc.trim(),
                    rubrika: tRubrika,
                    priority: tPriority,
                    dueDateEpochMs: tDueDateMs,
                    completed: editingTask?.completed ?? allDone,
                    checks: tChecks,
                    updatedAtMs: Date.now()
                  });
                  setShowTaskModal(false);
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
              Naziv zadatka *
            </label>
            <input
              type="text"
              value={tTitle}
              onChange={(e) => setTTitle(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-xl border border-[#D4CEC0] dark:border-[#2D3E59] bg-white dark:bg-[#0B1220]"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[#5A6577] dark:text-[#A7B2C4]">
              Opis / upute
            </label>
            <textarea
              value={tDesc}
              onChange={(e) => setTDesc(e.target.value)}
              rows={2}
              className="w-full px-3 py-2 text-xs rounded-xl border border-[#D4CEC0] dark:border-[#2D3E59] bg-white dark:bg-[#0B1220]"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-[#5A6577] dark:text-[#A7B2C4]">
                Planirani datum
              </label>
              <input
                type="date"
                value={formatDateInputValue(tDueDateMs)}
                onChange={(e) => setTDueDateMs(parseDateInputValue(e.target.value))}
                className="w-full px-3 py-2 text-xs rounded-xl border border-[#D4CEC0] dark:border-[#2D3E59] bg-white dark:bg-[#0B1220]"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-[#5A6577] dark:text-[#A7B2C4]">
                Rubrika
              </label>
              <select
                value={tRubrika}
                onChange={(e) => setTRubrika(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl border border-[#D4CEC0] dark:border-[#2D3E59] bg-white dark:bg-[#0B1220]"
              >
                {['Planer', ...LEX_DEFAULTS.defaultRubrike].map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-[#5A6577] dark:text-[#A7B2C4]">
                Prioritet
              </label>
              <select
                value={tPriority}
                onChange={(e) => setTPriority(e.target.value as PriorityLevel)}
                className="w-full px-3 py-2 text-xs rounded-xl border border-[#D4CEC0] dark:border-[#2D3E59] bg-white dark:bg-[#0B1220]"
              >
                {(Object.keys(PRIORITY_LABELS) as PriorityLevel[]).map((p) => (
                  <option key={p} value={p}>
                    {PRIORITY_LABELS[p]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-2 pt-1">
            <label className="block text-xs font-bold text-[#182230] dark:text-[#F1ECE1]">
              Kontrolne točke provjeravanja ({tChecks.length}/20)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={newCheckText}
                onChange={(e) => setNewCheckText(e.target.value)}
                placeholder="Dodaj stavku provjere"
                className="flex-1 px-3 py-2 text-xs rounded-xl border border-[#D4CEC0] dark:border-[#2D3E59] bg-white dark:bg-[#0B1220]"
              />
              <button
                type="button"
                disabled={!newCheckText.trim() || tChecks.length >= 20}
                onClick={() => {
                  setTChecks((prev) => [...prev, { text: newCheckText.trim(), done: false }]);
                  setNewCheckText('');
                }}
                className="px-3 py-2 rounded-xl bg-[#0F1E36] dark:bg-[#E5B85C] dark:text-[#0F1E36] text-white text-xs font-semibold disabled:opacity-40 cursor-pointer"
              >
                Dodaj
              </button>
            </div>
            {tChecks.map((step, idx) => (
              <div key={idx} className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={step.done}
                  onChange={(e) =>
                    setTChecks((prev) =>
                      prev.map((s, i) => (i === idx ? { ...s, done: e.target.checked } : s))
                    )
                  }
                />
                <span className="flex-1">{step.text}</span>
                <button
                  type="button"
                  onClick={() => setTChecks((prev) => prev.filter((_, i) => i !== idx))}
                  className="text-[#B3261E] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </LexModal>
      )}

      {/* Contact Editor Modal */}
      {showContactModal && (
        <LexModal
          title={editingContact ? 'Uredi kontakt' : 'Nova adresa i broj'}
          onClose={() => setShowContactModal(false)}
          footer={
            <>
              <button
                type="button"
                onClick={() => setShowContactModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-[#5A6577] dark:text-[#A7B2C4] cursor-pointer"
              >
                Odustani
              </button>
              <button
                type="button"
                disabled={!cName.trim()}
                onClick={async () => {
                  await onSaveContact({
                    id: editingContact?.id ?? createId(),
                    name: cName.trim(),
                    category: cCategory,
                    address: cAddress.trim(),
                    phone: cPhone.trim(),
                    email: cEmail.trim(),
                    referenceNumber: cRefNo.trim(),
                    notes: cNotes.trim(),
                    updatedAtMs: Date.now()
                  });
                  setShowContactModal(false);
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
              Ime / Naziv institucije *
            </label>
            <input
              type="text"
              value={cName}
              onChange={(e) => setCName(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-xl border border-[#D4CEC0] dark:border-[#2D3E59] bg-white dark:bg-[#0B1220]"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[#5A6577] dark:text-[#A7B2C4]">
              Kategorija
            </label>
            <select
              value={cCategory}
              onChange={(e) => setCCategory(e.target.value as ContactCategory)}
              className="w-full px-3 py-2 text-xs rounded-xl border border-[#D4CEC0] dark:border-[#2D3E59] bg-white dark:bg-[#0B1220]"
            >
              {(Object.keys(CONTACT_CATEGORY_LABELS) as ContactCategory[]).map((cat) => (
                <option key={cat} value={cat}>
                  {CONTACT_CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[#5A6577] dark:text-[#A7B2C4]">
              Ulica, kućni broj, grad
            </label>
            <input
              type="text"
              value={cAddress}
              onChange={(e) => setCAddress(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-xl border border-[#D4CEC0] dark:border-[#2D3E59] bg-white dark:bg-[#0B1220]"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-[#5A6577] dark:text-[#A7B2C4]">
                Telefonski broj
              </label>
              <input
                type="text"
                value={cPhone}
                onChange={(e) => setCPhone(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl border border-[#D4CEC0] dark:border-[#2D3E59] bg-white dark:bg-[#0B1220]"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-[#5A6577] dark:text-[#A7B2C4]">
                E-pošta
              </label>
              <input
                type="email"
                value={cEmail}
                onChange={(e) => setCEmail(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl border border-[#D4CEC0] dark:border-[#2D3E59] bg-white dark:bg-[#0B1220]"
              />
            </div>
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[#5A6577] dark:text-[#A7B2C4]">
              OIB / Broj spisa / Soba
            </label>
            <input
              type="text"
              value={cRefNo}
              onChange={(e) => setCRefNo(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-xl border border-[#D4CEC0] dark:border-[#2D3E59] bg-white dark:bg-[#0B1220]"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[#5A6577] dark:text-[#A7B2C4]">
              Napomena
            </label>
            <textarea
              value={cNotes}
              onChange={(e) => setCNotes(e.target.value)}
              rows={2}
              className="w-full px-3 py-2 text-xs rounded-xl border border-[#D4CEC0] dark:border-[#2D3E59] bg-white dark:bg-[#0B1220]"
            />
          </div>
        </LexModal>
      )}
    </div>
  );
}
