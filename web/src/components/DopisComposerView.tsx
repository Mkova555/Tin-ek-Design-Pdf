import { useEffect, useRef, useState } from 'react';
import { BookUser, CloudUpload, Download, FileText, Save } from 'lucide-react';
import {
  ArchiveItem,
  DirectoryContact,
  LEX_DEFAULTS
} from '../types/lexarhiv';
import {
  formatDateInputValue,
  parseDateInputValue,
  triggerBrowserDownload
} from '../utils/formatters';
import { generateTextPdf } from '../utils/lexPdfExporter';
import { LexModal } from './LexCommon';

interface DopisComposerViewProps {
  contacts: DirectoryContact[];
  editingItem: ArchiveItem | null;
  prefill: { subject: string; body: string } | null;
  onClearEditing: () => void;
  onClearPrefill: () => void;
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
  onNotify: (msg: string) => void;
}

export function DopisComposerView({
  contacts,
  editingItem,
  prefill,
  onClearEditing,
  onClearPrefill,
  onSaveDopis,
  onNotify
}: DopisComposerViewProps) {
  const [existingId, setExistingId] = useState(editingItem?.id ?? '');
  const [title, setTitle] = useState(editingItem?.title ?? '');
  const [recipient, setRecipient] = useState(editingItem?.recipientName ?? '');
  const [caseNumber, setCaseNumber] = useState(editingItem?.caseNumber ?? '');
  const [rubrika, setRubrika] = useState(editingItem?.rubrika ?? 'Dopisi');
  const [docDateMs, setDocDateMs] = useState(editingItem?.docDateEpochMs ?? Date.now());
  const [body, setBody] = useState(editingItem?.textContent ?? '');
  const [notes, setNotes] = useState(editingItem?.notes ?? '');
  const [encryptInVault, setEncryptInVault] = useState(editingItem?.encrypted ?? true);
  const [showContactPicker, setShowContactPicker] = useState(false);

  const importTxtRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (editingItem) {
      setExistingId(editingItem.id);
      setTitle(editingItem.title);
      setRecipient(editingItem.recipientName);
      setCaseNumber(editingItem.caseNumber);
      setRubrika(editingItem.rubrika);
      setDocDateMs(editingItem.docDateEpochMs);
      setBody(editingItem.textContent);
      setNotes(editingItem.notes);
      setEncryptInVault(editingItem.encrypted);
    }
  }, [editingItem]);

  useEffect(() => {
    if (prefill) {
      setExistingId('');
      setTitle(prefill.subject);
      setBody(prefill.body);
      setRubrika('Dopisi');
      onClearPrefill();
    }
  }, [prefill, onClearPrefill]);

  const handleDownloadPdf = async () => {
    try {
      const meta: string[] = [];
      if (recipient.trim()) meta.push(`Primatelj: ${recipient.trim()}`);
      if (caseNumber.trim()) meta.push(`Poslovni broj: ${caseNumber.trim()}`);
      const pdfBytes = await generateTextPdf({
        title: title.trim() || 'Službeni dopis',
        subtitle: 'Službeni dopis',
        metaLines: meta,
        bodyText: body
      });
      const safeName = `${(title.trim() || 'Dopis').slice(0, 30)}.pdf`;
      triggerBrowserDownload(safeName, 'application/pdf', pdfBytes);
      onNotify(`Preuzeto: ${safeName}`);
    } catch {
      onNotify('Greška pri izradi PDF dopisa.');
    }
  };

  return (
    <div className="max-w-4xl mx-auto rounded-2xl bg-white dark:bg-[#131E31] border border-[#D4CEC0] dark:border-[#2D3E59] p-5 sm:p-6 space-y-4 shadow-xs">
      <input
        ref={importTxtRef}
        type="file"
        accept=".txt,.md,.csv,text/*"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (f) {
            const text = await f.text();
            if (!title.trim()) setTitle(f.name.replace(/\.[^.]+$/, ''));
            setBody(text);
            onNotify('Tekst dopisa uvezen.');
          }
          e.target.value = '';
        }}
        className="sr-only"
      />

      <div className="flex items-center justify-between gap-2">
        <h2 className="font-editorial text-lg font-bold text-[#182230] dark:text-[#F1ECE1]">
          Predlošci dopisa
        </h2>
        {existingId && (
          <button
            type="button"
            onClick={() => {
              setExistingId('');
              setTitle('');
              setRecipient('');
              setCaseNumber('');
              setBody('');
              setNotes('');
              onClearEditing();
            }}
            className="text-xs font-semibold text-[#B8862B] dark:text-[#E5B85C] hover:underline cursor-pointer"
          >
            Novi dopis
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        {LEX_DEFAULTS.dopisTemplates.map((tpl) => (
          <button
            key={tpl.id}
            type="button"
            onClick={() => {
              setTitle(tpl.subject);
              setRubrika(tpl.rubrika);
              setBody(tpl.body);
            }}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
              title === tpl.subject
                ? 'bg-[#0F1E36] text-white border-[#0F1E36] dark:bg-[#E5B85C] dark:text-[#0F1E36]'
                : 'bg-[#F8F6F0] dark:bg-[#0B1220] text-[#5A6577] dark:text-[#A7B2C4] border-[#D4CEC0] dark:border-[#2D3E59] hover:border-[#B8862B]'
            }`}
          >
            {tpl.title}
          </button>
        ))}
      </div>

      <div className="space-y-1">
        <label className="block text-xs font-semibold text-[#5A6577] dark:text-[#A7B2C4]">
          Predmet / Naslov dopisa *
        </label>
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="npr. OPOMENA PRED TUŽBU"
          className="w-full px-3.5 py-2 text-xs sm:text-sm rounded-xl border border-[#D4CEC0] dark:border-[#2D3E59] bg-white dark:bg-[#0B1220]"
        />
      </div>

      <div className="flex flex-col sm:flex-row gap-2.5 sm:items-end">
        <div className="flex-1 space-y-1">
          <label className="block text-xs font-semibold text-[#5A6577] dark:text-[#A7B2C4]">
            Primatelj (ime, adresa)
          </label>
          <input
            type="text"
            value={recipient}
            onChange={(e) => setRecipient(e.target.value)}
            className="w-full px-3.5 py-2 text-xs sm:text-sm rounded-xl border border-[#D4CEC0] dark:border-[#2D3E59] bg-white dark:bg-[#0B1220]"
          />
        </div>
        <button
          type="button"
          onClick={() => setShowContactPicker(true)}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#D4CEC0] dark:border-[#2D3E59] hover:border-[#B8862B] text-xs font-semibold text-[#182230] dark:text-[#F1ECE1] cursor-pointer shrink-0"
        >
          <BookUser className="w-4 h-4 text-[#B8862B] dark:text-[#E5B85C]" />
          <span>Odaberi iz imenika</span>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="space-y-1">
          <label className="block text-xs font-semibold text-[#5A6577] dark:text-[#A7B2C4]">
            Poslovni broj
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
            Rubrika
          </label>
          <select
            value={rubrika}
            onChange={(e) => setRubrika(e.target.value)}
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
            Datum dopisa
          </label>
          <input
            type="date"
            value={formatDateInputValue(docDateMs)}
            onChange={(e) => setDocDateMs(parseDateInputValue(e.target.value))}
            className="w-full px-3 py-2 text-xs rounded-xl border border-[#D4CEC0] dark:border-[#2D3E59] bg-white dark:bg-[#0B1220]"
          />
        </div>
      </div>

      <div className="space-y-1">
        <label className="block text-xs font-semibold text-[#5A6577] dark:text-[#A7B2C4]">
          Tekst dopisa
        </label>
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={11}
          className="w-full p-3.5 text-xs sm:text-sm leading-relaxed rounded-xl border border-[#D4CEC0] dark:border-[#2D3E59] bg-[#F8F6F0]/50 dark:bg-[#0B1220]"
        />
      </div>

      <div className="space-y-1">
        <label className="block text-xs font-semibold text-[#5A6577] dark:text-[#A7B2C4]">
          Interna bilješka
        </label>
        <input
          type="text"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className="w-full px-3 py-2 text-xs rounded-xl border border-[#D4CEC0] dark:border-[#2D3E59] bg-white dark:bg-[#0B1220]"
        />
      </div>

      <label className="flex items-center justify-between py-1 text-xs font-medium cursor-pointer">
        <span>Šifriraj PDF u trezoru (AES-256)</span>
        <input
          type="checkbox"
          checked={encryptInVault}
          onChange={(e) => setEncryptInVault(e.target.checked)}
          className="accent-[#B8862B] w-4 h-4"
        />
      </label>

      <div className="flex flex-wrap gap-2.5 pt-1">
        <button
          type="button"
          disabled={!title.trim()}
          onClick={() =>
            void onSaveDopis({
              existingId,
              title: title.trim(),
              recipientName: recipient.trim(),
              caseNumber: caseNumber.trim(),
              rubrika,
              docDateEpochMs: docDateMs,
              body,
              notes: notes.trim(),
              encryptPdfInVault: encryptInVault
            })
          }
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0F1E36] hover:bg-[#1D3354] dark:bg-[#E5B85C] dark:text-[#0F1E36] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
        >
          <Save className="w-4 h-4" />
          <span>Spremi u arhiv</span>
        </button>
        <button
          type="button"
          disabled={!title.trim() && !body.trim()}
          onClick={() => void handleDownloadPdf()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-[#D4CEC0] dark:border-[#2D3E59] hover:border-[#B8862B] text-xs font-semibold disabled:opacity-50 cursor-pointer"
        >
          <FileText className="w-4 h-4 text-[#B8862B] dark:text-[#E5B85C]" />
          <span>Preuzmi PDF</span>
        </button>
        <button
          type="button"
          disabled={!body.trim()}
          onClick={() => {
            const name = `${(title.trim() || 'Dopis').slice(0, 30)}.txt`;
            triggerBrowserDownload(name, 'text/plain;charset=utf-8', body);
            onNotify(`Preuzeto: ${name}`);
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-[#D4CEC0] dark:border-[#2D3E59] hover:border-[#B8862B] text-xs font-semibold disabled:opacity-50 cursor-pointer"
        >
          <Download className="w-4 h-4" />
          <span>TXT</span>
        </button>
        <button
          type="button"
          onClick={() => importTxtRef.current?.click()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-[#D4CEC0] dark:border-[#2D3E59] hover:border-[#B8862B] text-xs font-semibold cursor-pointer"
        >
          <CloudUpload className="w-4 h-4" />
          <span>Uvezi TXT</span>
        </button>
      </div>

      {showContactPicker && (
        <LexModal
          title="Odaberi primatelja iz imenika"
          onClose={() => setShowContactPicker(false)}
          footer={
            <button
              type="button"
              onClick={() => setShowContactPicker(false)}
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#0F1E36] text-white dark:bg-[#1D2B42] cursor-pointer"
            >
              Zatvori
            </button>
          }
        >
          {contacts.length === 0 ? (
            <p className="text-xs text-[#5A6577] dark:text-[#A7B2C4]">
              Imenik je prazan. Dodajte adrese i brojeve na kartici Planer → Adresar i brojevi.
            </p>
          ) : (
            <div className="space-y-2">
              {contacts.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setRecipient(c.address ? `${c.name}, ${c.address}` : c.name);
                    setShowContactPicker(false);
                  }}
                  className="w-full text-left p-3 rounded-xl border border-[#D4CEC0] dark:border-[#2D3E59] hover:border-[#B8862B] bg-[#F8F6F0]/60 dark:bg-[#0B1220] cursor-pointer"
                >
                  <p className="text-xs font-bold text-[#182230] dark:text-[#F1ECE1]">{c.name}</p>
                  {c.address && (
                    <p className="text-[11px] text-[#5A6577] dark:text-[#A7B2C4]">{c.address}</p>
                  )}
                </button>
              ))}
            </div>
          )}
        </LexModal>
      )}
    </div>
  );
}
