import { useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  CloudUpload,
  Download,
  FileEdit,
  FileText,
  Folder,
  Image as ImageIcon,
  Lock,
  LockOpen,
  Pencil,
  Search,
  SlidersHorizontal,
  Trash2,
  Video
} from 'lucide-react';
import {
  ArchiveItem,
  DirectoryContact,
  LEX_DEFAULTS
} from '../types/lexarhiv';
import {
  formatDateHr,
  formatDateInputValue,
  formatFileSize,
  formatMonthYearHr,
  parseDateInputValue
} from '../utils/formatters';
import { DopisComposerView } from './DopisComposerView';
import { LexEmptyState, LexModal, StatusPill } from './LexCommon';

interface ArchiveViewProps {
  items: ArchiveItem[];
  contacts: DirectoryContact[];
  initialTab: 'vault' | 'dopis';
  prefillDopis: { subject: string; body: string } | null;
  onClearPrefillDopis: () => void;
  onUploadFile: (opts: {
    file: File;
    title: string;
    rubrika: string;
    docDateEpochMs: number;
    encrypt: boolean;
  }) => Promise<void>;
  onSaveDopis: (opts: {
    existingId: string;
    title: string;
    recipientName: string;
    caseNumber: string;
    rubrika: string;
    docDateEpochMs: number;
    body: string;
    notes: string;
    encryptPdfInVault: boolean;
  }) => Promise<void>;
  onDownloadItem: (item: ArchiveItem) => Promise<void>;
  onToggleEncrypt: (item: ArchiveItem) => Promise<void>;
  onUpdateMetadata: (item: ArchiveItem) => Promise<void>;
  onDeleteItem: (item: ArchiveItem) => Promise<void>;
  onOpenInStudio: (item: ArchiveItem) => void;
  onNotify: (msg: string) => void;
}

export function ArchiveView({
  items,
  contacts,
  initialTab,
  prefillDopis,
  onClearPrefillDopis,
  onUploadFile,
  onSaveDopis,
  onDownloadItem,
  onToggleEncrypt,
  onUpdateMetadata,
  onDeleteItem,
  onOpenInStudio,
  onNotify
}: ArchiveViewProps) {
  const [subTab, setSubTab] = useState<'vault' | 'dopis'>(initialTab);
  const [editingDopis, setEditingDopis] = useState<ArchiveItem | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRubrika, setSelectedRubrika] = useState('Sve');
  const [groupByMode, setGroupByMode] = useState<'DATUM' | 'RUBRIKA'>('DATUM');
  const [sortDesc, setSortDesc] = useState(true);

  const [pendingUploadFile, setPendingUploadFile] = useState<File | null>(null);
  const [upTitle, setUpTitle] = useState('');
  const [upRubrika, setUpRubrika] = useState('Sudski spisi');
  const [upDateMs, setUpDateMs] = useState(Date.now());
  const [upEncrypt, setUpEncrypt] = useState(true);

  const [editingMetaItem, setEditingMetaItem] = useState<ArchiveItem | null>(null);
  const [metaTitle, setMetaTitle] = useState('');
  const [metaRubrika, setMetaRubrika] = useState('Dokumenti');
  const [metaDateMs, setMetaDateMs] = useState(Date.now());

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeTab = prefillDopis ? 'dopis' : subTab;

  const availableRubrike = useMemo(() => {
    const set = new Set<string>(['Sve', ...LEX_DEFAULTS.defaultRubrike]);
    items.forEach((it) => {
      if (it.rubrika) set.add(it.rubrika);
    });
    return Array.from(set);
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = items.filter((item) => {
      const matchesRub = selectedRubrika === 'Sve' || item.rubrika === selectedRubrika;
      const matchesQ =
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.caseNumber.toLowerCase().includes(q) ||
        item.fileName.toLowerCase().includes(q) ||
        item.rubrika.toLowerCase().includes(q);
      return matchesRub && matchesQ;
    });
    return list.sort((a, b) =>
      sortDesc ? b.docDateEpochMs - a.docDateEpochMs : a.docDateEpochMs - b.docDateEpochMs
    );
  }, [items, searchQuery, selectedRubrika, sortDesc]);

  const groupedEntries = useMemo(() => {
    const map = new Map<string, ArchiveItem[]>();
    filteredItems.forEach((item) => {
      const key =
        groupByMode === 'DATUM'
          ? formatMonthYearHr(item.docDateEpochMs)
          : item.rubrika || 'Ostalo';
      const arr = map.get(key) ?? [];
      arr.push(item);
      map.set(key, arr);
    });
    return Array.from(map.entries());
  }, [filteredItems, groupByMode]);

  return (
    <div className="h-full overflow-y-auto px-4 sm:px-6 lg:px-10 py-6">
      <div className="max-w-5xl mx-auto space-y-5 pb-16">
        <input
          ref={fileInputRef}
          type="file"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) {
              setUpTitle('');
              setUpRubrika('Sudski spisi');
              setUpDateMs(Date.now());
              setUpEncrypt(true);
              setPendingUploadFile(f);
            }
            e.target.value = '';
          }}
          className="sr-only"
        />

        {/* Segmented toggle */}
        <div className="grid grid-cols-2 p-1 rounded-2xl bg-[#ECE8DD] dark:bg-[#131E31] border border-[#D4CEC0] dark:border-[#2D3E59] max-w-md">
          <button
            type="button"
            onClick={() => {
              onClearPrefillDopis();
              setSubTab('vault');
            }}
            className={`py-2 text-xs font-bold rounded-xl transition-colors cursor-pointer ${
              activeTab === 'vault'
                ? 'bg-[#0F1E36] text-white dark:bg-[#E5B85C] dark:text-[#0F1E36] shadow-xs'
                : 'text-[#5A6577] dark:text-[#A7B2C4]'
            }`}
          >
            Svi dokumenti ({items.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('dopis')}
            className={`py-2 text-xs font-bold rounded-xl transition-colors cursor-pointer ${
              activeTab === 'dopis'
                ? 'bg-[#0F1E36] text-white dark:bg-[#E5B85C] dark:text-[#0F1E36] shadow-xs'
                : 'text-[#5A6577] dark:text-[#A7B2C4]'
            }`}
          >
            Napiši dopis
          </button>
        </div>

        {activeTab === 'dopis' ? (
          <DopisComposerView
            contacts={contacts}
            editingItem={editingDopis}
            prefill={prefillDopis}
            onClearEditing={() => setEditingDopis(null)}
            onClearPrefill={onClearPrefillDopis}
            onSaveDopis={onSaveDopis}
            onNotify={onNotify}
          />
        ) : (
          <div className="space-y-4">
            {/* Search & Actions */}
            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#5A6577] dark:text-[#A7B2C4] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Pretraži dokumente..."
                  className="w-full pl-10 pr-4 py-2.5 text-xs sm:text-sm rounded-xl border border-[#D4CEC0] dark:border-[#2D3E59] bg-white dark:bg-[#131E31]"
                />
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0F1E36] hover:bg-[#1D3354] dark:bg-[#E5B85C] dark:text-[#0F1E36] text-white text-xs font-semibold cursor-pointer"
                >
                  <CloudUpload className="w-4 h-4" />
                  <span>Uvezi</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setGroupByMode((m) => (m === 'DATUM' ? 'RUBRIKA' : 'DATUM'))
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#131E31] border border-[#D4CEC0] dark:border-[#2D3E59] text-xs font-semibold cursor-pointer"
                >
                  <Folder className="w-4 h-4 text-[#B8862B] dark:text-[#E5B85C]" />
                  <span>{groupByMode === 'DATUM' ? 'Po datumu' : 'Po rubrici'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSortDesc((v) => !v)}
                  title="Promijeni redoslijed"
                  aria-label="Promijeni redoslijed"
                  className="p-2.5 rounded-xl bg-white dark:bg-[#131E31] border border-[#D4CEC0] dark:border-[#2D3E59] cursor-pointer"
                >
                  <ArrowUpDown className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Rubrika Chips */}
            <div className="flex flex-wrap gap-2">
              {availableRubrike.map((rub) => (
                <button
                  key={rub}
                  type="button"
                  onClick={() => setSelectedRubrika(rub)}
                  className={`px-3 py-1 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                    selectedRubrika === rub
                      ? 'bg-[#0F1E36] text-white border-[#0F1E36] dark:bg-[#1D3354] dark:border-[#E5B85C]/50 dark:text-[#F1ECE1]'
                      : 'bg-white dark:bg-[#131E31] text-[#5A6577] dark:text-[#A7B2C4] border-[#D4CEC0] dark:border-[#2D3E59]'
                  }`}
                >
                  {rub}
                </button>
              ))}
            </div>

            {filteredItems.length === 0 ? (
              <LexEmptyState
                title="Arhiva je prazna"
                subtitle="Dodajte dokumente, slike ili video zapise. Sve se šifrira i čuva isključivo na ovom uređaju."
                actionLabel="Uvezi datoteku"
                onAction={() => fileInputRef.current?.click()}
              />
            ) : (
              <div className="space-y-5">
                {groupedEntries.map(([header, list]) => (
                  <div key={header} className="space-y-2.5">
                    <div className="flex items-center justify-between px-1">
                      <h3 className="text-sm font-bold text-[#0F1E36] dark:text-[#E5B85C]">
                        {header}
                      </h3>
                      <span className="font-mono-lex text-xs text-[#5A6577] dark:text-[#A7B2C4]">
                        {list.length}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                      {list.map((item) => {
                        const icon =
                          item.itemType === 'IMAGE' ? (
                            <ImageIcon className="w-6 h-6" />
                          ) : item.itemType === 'VIDEO' ? (
                            <Video className="w-6 h-6" />
                          ) : item.itemType === 'DOPIS' ? (
                            <FileEdit className="w-6 h-6" />
                          ) : (
                            <FileText className="w-6 h-6" />
                          );

                        return (
                          <div
                            key={item.id}
                            className="rounded-2xl bg-white dark:bg-[#131E31] border border-[#D4CEC0] dark:border-[#2D3E59] p-4 space-y-3 shadow-xs"
                          >
                            <div className="flex items-start gap-3">
                              <div className="p-2 rounded-xl bg-[#D9E2F1] dark:bg-[#1D3354] text-[#0F1E36] dark:text-[#E5B85C] shrink-0">
                                {icon}
                              </div>
                              <div className="min-w-0 flex-1">
                                <p className="text-sm font-bold text-[#182230] dark:text-[#F1ECE1] truncate">
                                  {item.title}
                                </p>
                                <p className="text-[11px] text-[#5A6577] dark:text-[#A7B2C4]">
                                  {formatDateHr(item.docDateEpochMs)} • {item.rubrika} •{' '}
                                  {formatFileSize(item.sizeBytes)}
                                </p>
                              </div>
                              <StatusPill
                                text={item.encrypted ? 'Šifrirano' : 'Otvoreno'}
                                tone={item.encrypted ? 'emerald' : 'brass'}
                              />
                            </div>

                            <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#D4CEC0]/40 dark:border-[#2D3E59]/70">
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => void onDownloadItem(item)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#D4CEC0] dark:border-[#2D3E59] hover:border-[#B8862B] text-xs font-semibold cursor-pointer"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  <span>Preuzmi</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (item.itemType === 'DOPIS') {
                                      setEditingDopis(item);
                                      setSubTab('dopis');
                                    } else {
                                      onOpenInStudio(item);
                                    }
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#D4CEC0] dark:border-[#2D3E59] hover:border-[#B8862B] text-xs font-semibold cursor-pointer"
                                >
                                  <SlidersHorizontal className="w-3.5 h-3.5" />
                                  <span>Uredi</span>
                                </button>
                              </div>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => void onToggleEncrypt(item)}
                                  title="Uključi/isključi AES-256 enkripciju"
                                  className="p-1.5 rounded-lg text-[#5A6577] hover:text-[#182230] dark:text-[#A7B2C4] dark:hover:text-white cursor-pointer"
                                >
                                  {item.encrypted ? (
                                    <Lock className="w-4 h-4 text-[#1E6B4B] dark:text-[#6EE7B7]" />
                                  ) : (
                                    <LockOpen className="w-4 h-4" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingMetaItem(item);
                                    setMetaTitle(item.title);
                                    setMetaRubrika(item.rubrika);
                                    setMetaDateMs(item.docDateEpochMs);
                                  }}
                                  title="Promijeni naziv ili rubriku"
                                  className="p-1.5 rounded-lg text-[#5A6577] hover:text-[#182230] dark:text-[#A7B2C4] dark:hover:text-white cursor-pointer"
                                >
                                  <Pencil className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void onDeleteItem(item)}
                                  title="Obriši"
                                  className="p-1.5 rounded-lg text-[#B3261E] dark:text-[#FCA5A5] hover:bg-red-500/10 cursor-pointer"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Upload Modal */}
      {pendingUploadFile && (
        <LexModal
          title="Spremi datoteku u arhiv"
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
                    title: upTitle.trim() || file.name,
                    rubrika: upRubrika,
                    docDateEpochMs: upDateMs,
                    encrypt: upEncrypt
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
            Datoteka: <strong>{pendingUploadFile.name}</strong>
          </p>
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[#5A6577] dark:text-[#A7B2C4]">
              Naziv (ostavite prazno za ime datoteke)
            </label>
            <input
              type="text"
              value={upTitle}
              onChange={(e) => setUpTitle(e.target.value)}
              placeholder={pendingUploadFile.name}
              className="w-full px-3 py-2 text-xs rounded-xl border border-[#D4CEC0] dark:border-[#2D3E59] bg-white dark:bg-[#0B1220]"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[#5A6577] dark:text-[#A7B2C4]">
              Rubrika
            </label>
            <select
              value={upRubrika}
              onChange={(e) => setUpRubrika(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-xl border border-[#D4CEC0] dark:border-[#2D3E59] bg-white dark:bg-[#0B1220]"
            >
              {LEX_DEFAULTS.defaultRubrike.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[#5A6577] dark:text-[#A7B2C4]">
              Datum
            </label>
            <input
              type="date"
              value={formatDateInputValue(upDateMs)}
              onChange={(e) => setUpDateMs(parseDateInputValue(e.target.value))}
              className="w-full px-3 py-2 text-xs rounded-xl border border-[#D4CEC0] dark:border-[#2D3E59] bg-white dark:bg-[#0B1220]"
            />
          </div>
          <label className="flex items-center justify-between pt-1 text-xs font-medium cursor-pointer">
            <span>AES-256 enkripcija</span>
            <input
              type="checkbox"
              checked={upEncrypt}
              onChange={(e) => setUpEncrypt(e.target.checked)}
              className="accent-[#B8862B] w-4 h-4"
            />
          </label>
        </LexModal>
      )}

      {/* Edit Metadata Modal */}
      {editingMetaItem && (
        <LexModal
          title="Uredi podatke"
          onClose={() => setEditingMetaItem(null)}
          footer={
            <>
              <button
                type="button"
                onClick={() => setEditingMetaItem(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-[#5A6577] dark:text-[#A7B2C4] cursor-pointer"
              >
                Odustani
              </button>
              <button
                type="button"
                disabled={!metaTitle.trim()}
                onClick={() => {
                  const target = editingMetaItem;
                  setEditingMetaItem(null);
                  void onUpdateMetadata({
                    ...target,
                    title: metaTitle.trim(),
                    rubrika: metaRubrika,
                    docDateEpochMs: metaDateMs,
                    updatedAtMs: Date.now()
                  });
                }}
                className="px-4 py-2 rounded-xl bg-[#0F1E36] hover:bg-[#1D3354] dark:bg-[#E5B85C] dark:text-[#0F1E36] text-white text-xs font-semibold cursor-pointer"
              >
                Spremi
              </button>
            </>
          }
        >
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[#5A6577] dark:text-[#A7B2C4]">
              Naziv *
            </label>
            <input
              type="text"
              value={metaTitle}
              onChange={(e) => setMetaTitle(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-xl border border-[#D4CEC0] dark:border-[#2D3E59] bg-white dark:bg-[#0B1220]"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[#5A6577] dark:text-[#A7B2C4]">
              Rubrika
            </label>
            <select
              value={metaRubrika}
              onChange={(e) => setMetaRubrika(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-xl border border-[#D4CEC0] dark:border-[#2D3E59] bg-white dark:bg-[#0B1220]"
            >
              {Array.from(new Set([...LEX_DEFAULTS.defaultRubrike, metaRubrika])).map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[#5A6577] dark:text-[#A7B2C4]">
              Datum
            </label>
            <input
              type="date"
              value={formatDateInputValue(metaDateMs)}
              onChange={(e) => setMetaDateMs(parseDateInputValue(e.target.value))}
              className="w-full px-3 py-2 text-xs rounded-xl border border-[#D4CEC0] dark:border-[#2D3E59] bg-white dark:bg-[#0B1220]"
            />
          </div>
        </LexModal>
      )}
    </div>
  );
}
