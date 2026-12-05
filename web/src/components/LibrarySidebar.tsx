import { useMemo, useState } from 'react';
import {
  Check,
  Clock,
  Download,
  FileText,
  Moon,
  Pencil,
  Search,
  Star,
  Sun,
  Trash2,
  X
} from 'lucide-react';
import { HistoryEntry, LibraryDocument } from '../types/pdf';
import { formatFileSize } from '../utils/storage';

interface LibrarySidebarProps {
  documents: LibraryDocument[];
  openHistory: HistoryEntry[];
  activeDocId: string | null;
  isDark: boolean;
  isOpenMobile: boolean;
  onCloseMobile: () => void;
  onToggleTheme: () => void;
  onSelectDocument: (doc: LibraryDocument) => void;
  onSelectHistoryEntry: (entry: HistoryEntry) => void;
  onClearHistory: () => void;
  onDownloadDocument: (doc: LibraryDocument) => void;
  onToggleFavorite: (doc: LibraryDocument) => void;
  onRenameDocument: (doc: LibraryDocument, newName: string) => void;
  onDeleteDocument: (doc: LibraryDocument) => void;
}

export function LibrarySidebar({
  documents,
  openHistory,
  activeDocId,
  isDark,
  isOpenMobile,
  onCloseMobile,
  onToggleTheme,
  onSelectDocument,
  onSelectHistoryEntry,
  onClearHistory,
  onDownloadDocument,
  onToggleFavorite,
  onRenameDocument,
  onDeleteDocument
}: LibrarySidebarProps) {
  const [query, setQuery] = useState('');
  const [filterTab, setFilterTab] = useState<'all' | 'favorites' | 'history'>('all');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');

  const filteredDocs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return documents.filter((d) => {
      if (filterTab === 'favorites' && !d.favorite) return false;
      return !q || d.name.toLowerCase().includes(q);
    });
  }, [documents, filterTab, query]);

  const filteredHistory = useMemo(() => {
    const q = query.trim().toLowerCase();
    return openHistory.filter((h) => !q || h.name.toLowerCase().includes(q));
  }, [openHistory, query]);

  const sidebarContent = (
    <aside
      aria-label="Lokalna biblioteka dokumenata"
      className="w-[272px] lg:w-[284px] h-full flex flex-col bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 shrink-0"
    >
      <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 space-y-2.5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Moja biblioteka
            </h2>
            <p className="text-[11px] text-slate-400 dark:text-slate-500">
              Spremljeno lokalno na uređaju
            </p>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={isDark ? 'Prebaci na svijetli način' : 'Prebaci na tamni način'}
              title={isDark ? 'Svijetli način' : 'Tamni način'}
              className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Zatvori biblioteku"
              className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="relative">
          <Search
            className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Pretraži u biblioteci..."
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-red-600"
          />
        </div>

        <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-950 rounded-lg">
          <button
            type="button"
            onClick={() => setFilterTab('all')}
            className={`px-2 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              filterTab === 'all'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Svi ({documents.length})
          </button>
          <button
            type="button"
            onClick={() => setFilterTab('favorites')}
            className={`px-2 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              filterTab === 'favorites'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Favoriti
          </button>
          <button
            type="button"
            onClick={() => setFilterTab('history')}
            className={`px-2 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              filterTab === 'history'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Povijest
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
        {filterTab === 'history' ? (
          <>
            {filteredHistory.length > 0 && (
              <div className="flex justify-end px-1 pb-1">
                <button
                  type="button"
                  onClick={onClearHistory}
                  className="text-[11px] text-slate-500 hover:text-red-700 dark:hover:text-red-400 underline cursor-pointer"
                >
                  Očisti povijest
                </button>
              </div>
            )}
            {filteredHistory.length === 0 ? (
              <div className="py-10 px-3 text-center text-xs text-slate-500 dark:text-slate-400">
                Nema nedavno otvaranih dokumenata.
              </div>
            ) : (
              filteredHistory.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => {
                    onSelectHistoryEntry(entry);
                    onCloseMobile();
                  }}
                  className="w-full text-left p-2.5 rounded-lg border border-transparent hover:bg-slate-50 dark:hover:bg-slate-800/50 hover:border-slate-200 dark:hover:border-slate-700 transition-colors flex items-start gap-2.5 cursor-pointer"
                >
                  <Clock className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                      {entry.name}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {entry.pageCount} str. • {new Date(entry.openedAt).toLocaleString('hr-HR')}
                    </p>
                  </div>
                </button>
              ))
            )}
          </>
        ) : filteredDocs.length === 0 ? (
          <div className="py-10 px-3 text-center text-xs text-slate-500 dark:text-slate-400">
            {filterTab === 'favorites'
              ? 'Nemate označenih favorita.'
              : 'Biblioteka je prazna. Otvorite ili stvorite PDF.'}
          </div>
        ) : (
          filteredDocs.map((doc) => {
            const isActive = doc.id === activeDocId;
            const isRenaming = renamingId === doc.id;
            return (
              <div
                key={doc.id}
                className={`group rounded-lg border p-2.5 transition-colors ${
                  isActive
                    ? 'bg-red-50/60 dark:bg-red-950/30 border-red-200 dark:border-red-900'
                    : 'bg-white dark:bg-slate-900 border-transparent hover:bg-slate-50 dark:hover:bg-slate-800/40 hover:border-slate-200 dark:hover:border-slate-800'
                }`}
              >
                {isRenaming ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (renameValue.trim()) {
                        onRenameDocument(doc, renameValue.trim());
                      }
                      setRenamingId(null);
                    }}
                    className="flex items-center gap-1"
                  >
                    <input
                      type="text"
                      value={renameValue}
                      onChange={(e) => setRenameValue(e.target.value)}
                      autoFocus
                      className="flex-1 min-w-0 px-2 py-1 text-xs rounded border border-red-500 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none"
                    />
                    <button
                      type="submit"
                      aria-label="Spremi naziv"
                      className="p-1 text-emerald-600 hover:bg-emerald-50 rounded"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setRenamingId(null)}
                      aria-label="Odustani"
                      className="p-1 text-slate-400 hover:bg-slate-100 rounded"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </form>
                ) : (
                  <div className="flex items-start gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectDocument(doc);
                        onCloseMobile();
                      }}
                      className="min-w-0 flex-1 text-left flex items-start gap-2 cursor-pointer"
                    >
                      <FileText
                        className={`w-4 h-4 shrink-0 mt-0.5 ${
                          isActive ? 'text-red-700 dark:text-red-400' : 'text-slate-400'
                        }`}
                        aria-hidden="true"
                      />
                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-xs font-semibold truncate ${
                            isActive
                              ? 'text-red-900 dark:text-red-200'
                              : 'text-slate-800 dark:text-slate-200'
                          }`}
                        >
                          {doc.name}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          {doc.pageCount} str. • {formatFileSize(doc.sizeBytes)}
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => onToggleFavorite(doc)}
                      aria-label={`Označi kao favorit "${doc.name}"`}
                      className="p-1 rounded hover:bg-amber-50 dark:hover:bg-amber-950/30 shrink-0 cursor-pointer"
                    >
                      <Star
                        className={`w-3.5 h-3.5 ${
                          doc.favorite
                            ? 'text-amber-500 fill-amber-500'
                            : 'text-slate-300 dark:text-slate-600'
                        }`}
                      />
                    </button>
                  </div>
                )}

                {!isRenaming && (
                  <div className="mt-1.5 pt-1.5 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-end gap-1">
                    <button
                      type="button"
                      onClick={() => onDownloadDocument(doc)}
                      title="Preuzmi PDF"
                      aria-label={`Preuzmi ${doc.name}`}
                      className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-white rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRenamingId(doc.id);
                        setRenameValue(doc.name.replace(/\.pdf$/i, ''));
                      }}
                      title="Preimenuj"
                      aria-label={`Preimenuj ${doc.name}`}
                      className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-white rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteDocument(doc)}
                      title="Obriši"
                      aria-label={`Obriši ${doc.name}`}
                      className="p-1 text-slate-500 hover:text-red-700 dark:hover:text-red-400 rounded hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </aside>
  );

  return (
    <>
      <div className="hidden lg:flex h-full shrink-0">{sidebarContent}</div>
      {isOpenMobile && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-slate-950/40 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{sidebarContent}</div>
        </div>
      )}
    </>
  );
}
