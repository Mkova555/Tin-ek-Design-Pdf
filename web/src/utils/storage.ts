import { HistoryEntry, LibraryDocument } from '../types/pdf';

const DB_NAME = 'mojpdf_personal_db';
const DB_VERSION = 1;
const STORE_NAME = 'documents';
const STARTER_KEY = 'mojpdf_starter_seeded_v1';
const HISTORY_KEY = 'tincekov_pdf_open_history_v1';
const MAX_HISTORY = 40;

const memoryFallback = new Map<string, LibraryDocument>();

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    try {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('IndexedDB nije dostupan u ovom pregledniku.'));
        return;
      }
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
          store.createIndex('updatedAt', 'updatedAt', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error('Greška pri otvaranju lokalne baze.'));
    } catch (err) {
      reject(err instanceof Error ? err : new Error('IndexedDB nije dostupan.'));
    }
  });
}

export function sortLibraryDocuments(docs: LibraryDocument[]): LibraryDocument[] {
  return [...docs].sort(
    (a, b) => Number(b.favorite) - Number(a.favorite) || b.updatedAt - a.updatedAt
  );
}

export async function getAllLibraryDocuments(): Promise<LibraryDocument[]> {
  let db: IDBDatabase | null = null;
  try {
    db = await openDatabase();
    const docs = await new Promise<LibraryDocument[]>((resolve, reject) => {
      const tx = db!.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        const list = (req.result as LibraryDocument[]).map((d) => ({
          ...d,
          bytes: d.bytes instanceof Uint8Array ? d.bytes : new Uint8Array(d.bytes)
        }));
        resolve(sortLibraryDocuments(list));
      };
      req.onerror = () => reject(req.error ?? new Error('Greška pri čitanju biblioteke.'));
    });
    docs.forEach((d) => memoryFallback.set(d.id, d));
    return docs;
  } catch {
    return sortLibraryDocuments(Array.from(memoryFallback.values()));
  } finally {
    db?.close();
  }
}

export async function saveLibraryDocument(doc: LibraryDocument): Promise<void> {
  const normalized: LibraryDocument = {
    ...doc,
    bytes: doc.bytes instanceof Uint8Array ? doc.bytes : new Uint8Array(doc.bytes)
  };
  memoryFallback.set(normalized.id, normalized);
  let db: IDBDatabase | null = null;
  try {
    db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db!.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(normalized);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Greška pri spremanju dokumenta.'));
    });
  } catch {
    // fallback in memory
  } finally {
    db?.close();
  }
}

export async function updateLibraryDocumentMeta(
  id: string,
  patch: Partial<LibraryDocument>
): Promise<void> {
  const cached = memoryFallback.get(id);
  if (cached) {
    memoryFallback.set(id, { ...cached, ...patch });
  }
  let db: IDBDatabase | null = null;
  try {
    db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db!.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const getReq = store.get(id);
      getReq.onsuccess = () => {
        const current = getReq.result as LibraryDocument | undefined;
        if (current) {
          store.put({ ...current, ...patch });
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Greška pri ažuriranju dokumenta.'));
    });
  } catch {
    // ignore
  } finally {
    db?.close();
  }
}

export async function deleteLibraryDocument(id: string): Promise<void> {
  memoryFallback.delete(id);
  let db: IDBDatabase | null = null;
  try {
    db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db!.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Greška pri brisanju dokumenta.'));
    });
  } catch {
    // ignore
  } finally {
    db?.close();
  }
}

export async function loadOrSeedLibrary(
  createStarterPdf: () => Promise<Uint8Array>,
  countPages: (bytes: Uint8Array) => Promise<number>
): Promise<LibraryDocument[]> {
  const existing = await getAllLibraryDocuments();
  let alreadySeeded = false;
  try {
    alreadySeeded = typeof localStorage !== 'undefined' && localStorage.getItem(STARTER_KEY) === '1';
  } catch {
    alreadySeeded = false;
  }
  if (existing.length > 0 || alreadySeeded) {
    return existing;
  }

  const starterBytes = await createStarterPdf();
  const pageCount = await countPages(starterBytes);
  const now = Date.now();
  const starterDoc: LibraryDocument = {
    id: 'starter-tincekov-pdf-prirucnik',
    name: 'Tinčekov_PDF_Priručnik.pdf',
    bytes: starterBytes,
    pageCount,
    sizeBytes: starterBytes.byteLength,
    createdAt: now,
    updatedAt: now,
    lastOpenedAt: now,
    favorite: true,
    sourceType: 'created'
  };
  await saveLibraryDocument(starterDoc);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STARTER_KEY, '1');
    }
  } catch {
    // ignore
  }
  return [starterDoc];
}

export function getOpenHistory(): HistoryEntry[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as HistoryEntry[]) : [];
  } catch {
    return [];
  }
}

export function saveOpenHistory(entries: HistoryEntry[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(entries.slice(0, MAX_HISTORY)));
  } catch {
    // ignore
  }
}

export function recordOpenHistory(doc: LibraryDocument): HistoryEntry[] {
  const prev = getOpenHistory();
  const entry: HistoryEntry = {
    id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    docId: doc.id,
    name: doc.name,
    pageCount: doc.pageCount,
    openedAt: Date.now()
  };
  const next = [entry, ...prev].slice(0, MAX_HISTORY);
  saveOpenHistory(next);
  return next;
}

export function clearOpenHistory(): HistoryEntry[] {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(HISTORY_KEY);
    }
  } catch {
    // ignore
  }
  return [];
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function ensurePdfExtension(name: string): string {
  const clean = name.trim() || 'Dokument';
  return clean.toLowerCase().endsWith('.pdf') ? clean : `${clean}.pdf`;
}
