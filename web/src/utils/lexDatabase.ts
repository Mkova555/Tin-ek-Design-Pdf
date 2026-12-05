import {
  ArchiveItem,
  DeadlineItem,
  DirectoryContact,
  PlannerTask,
  ResolvedCase
} from '../types/lexarhiv';

const DB_NAME = 'lexarhiv_vault_db';
const DB_VERSION = 1;

export const STORES = {
  ARCHIVE_ITEMS: 'archive_items',
  VAULT_BLOBS: 'vault_blobs',
  VAULT_KEYS: 'vault_keys',
  DEADLINES: 'deadlines',
  PLANNER_TASKS: 'planner_tasks',
  CONTACTS: 'contacts',
  RESOLVED_CASES: 'resolved_cases'
} as const;

export interface VaultBlobRecord {
  id: string;
  data: ArrayBuffer;
}

function openLexDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB nije podržan u ovom pregledniku.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      Object.values(STORES).forEach((storeName) => {
        if (!db.objectStoreNames.contains(storeName)) {
          db.createObjectStore(storeName, { keyPath: 'id' });
        }
      });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Greška pri otvaranju lokalne arhive.'));
  });
}

async function getAllFromStore<T>(storeName: string): Promise<T[]> {
  const db = await openLexDb();
  try {
    return await new Promise<T[]>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).getAll();
      req.onsuccess = () => resolve((req.result as T[]) ?? []);
      req.onerror = () => reject(req.error ?? new Error('Greška pri čitanju baze.'));
    });
  } finally {
    db.close();
  }
}

async function getOneFromStore<T>(storeName: string, id: string): Promise<T | undefined> {
  const db = await openLexDb();
  try {
    return await new Promise<T | undefined>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).get(id);
      req.onsuccess = () => resolve(req.result as T | undefined);
      req.onerror = () => reject(req.error ?? new Error('Greška pri čitanju zapisa.'));
    });
  } finally {
    db.close();
  }
}

async function putInStore<T>(storeName: string, record: T): Promise<void> {
  const db = await openLexDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Greška pri spremanju u bazu.'));
    });
  } finally {
    db.close();
  }
}

async function deleteFromStore(storeName: string, id: string): Promise<void> {
  const db = await openLexDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Greška pri brisanju iz baze.'));
    });
  } finally {
    db.close();
  }
}

export const lexDb = {
  getCryptoKeyRecord: () =>
    getOneFromStore<{ id: string; key: CryptoKey }>(STORES.VAULT_KEYS, 'master_aes_gcm_key'),
  saveCryptoKeyRecord: (key: CryptoKey) =>
    putInStore(STORES.VAULT_KEYS, { id: 'master_aes_gcm_key', key }),

  getVaultBlob: (id: string) => getOneFromStore<VaultBlobRecord>(STORES.VAULT_BLOBS, id),
  saveVaultBlob: (id: string, bytes: Uint8Array) => {
    const copy = bytes.slice();
    return putInStore<VaultBlobRecord>(STORES.VAULT_BLOBS, { id, data: copy.buffer });
  },
  deleteVaultBlob: (id: string) => deleteFromStore(STORES.VAULT_BLOBS, id),

  getArchiveItems: async () => {
    const items = await getAllFromStore<ArchiveItem>(STORES.ARCHIVE_ITEMS);
    return items.sort((a, b) => b.docDateEpochMs - a.docDateEpochMs);
  },
  saveArchiveItem: (item: ArchiveItem) => putInStore(STORES.ARCHIVE_ITEMS, item),
  deleteArchiveItem: (id: string) => deleteFromStore(STORES.ARCHIVE_ITEMS, id),

  getDeadlines: async () => {
    const list = await getAllFromStore<DeadlineItem>(STORES.DEADLINES);
    return list.sort((a, b) => a.dueDateEpochMs - b.dueDateEpochMs);
  },
  saveDeadline: (item: DeadlineItem) => putInStore(STORES.DEADLINES, item),
  deleteDeadline: (id: string) => deleteFromStore(STORES.DEADLINES, id),

  getPlannerTasks: async () => {
    const list = await getAllFromStore<PlannerTask>(STORES.PLANNER_TASKS);
    return list.sort((a, b) => a.dueDateEpochMs - b.dueDateEpochMs);
  },
  savePlannerTask: (task: PlannerTask) => putInStore(STORES.PLANNER_TASKS, task),
  deletePlannerTask: (id: string) => deleteFromStore(STORES.PLANNER_TASKS, id),

  getContacts: async () => {
    const list = await getAllFromStore<DirectoryContact>(STORES.CONTACTS);
    return list.sort((a, b) => a.name.localeCompare(b.name, 'hr'));
  },
  saveContact: (contact: DirectoryContact) => putInStore(STORES.CONTACTS, contact),
  deleteContact: (id: string) => deleteFromStore(STORES.CONTACTS, id),

  getResolvedCases: async () => {
    const list = await getAllFromStore<ResolvedCase>(STORES.RESOLVED_CASES);
    return list.sort((a, b) => b.resolvedDateEpochMs - a.resolvedDateEpochMs);
  },
  saveResolvedCase: (item: ResolvedCase) => putInStore(STORES.RESOLVED_CASES, item),
  deleteResolvedCase: (id: string) => deleteFromStore(STORES.RESOLVED_CASES, id)
};
