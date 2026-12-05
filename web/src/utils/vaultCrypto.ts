import { createId } from './formatters';
import { lexDb } from './lexDatabase';

const IV_LENGTH = 12;

let cachedKeyPromise: Promise<CryptoKey> | null = null;

async function getOrCreateVaultKey(): Promise<CryptoKey> {
  if (cachedKeyPromise) return cachedKeyPromise;
  cachedKeyPromise = (async () => {
    const existing = await lexDb.getCryptoKeyRecord();
    if (existing?.key) {
      return existing.key;
    }
    const generated = await crypto.subtle.generateKey(
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
    await lexDb.saveCryptoKeyRecord(generated);
    return generated;
  })();
  return cachedKeyPromise;
}

export async function computeSha256Hex(bytes: Uint8Array): Promise<string> {
  if (typeof crypto === 'undefined' || !crypto.subtle) return '';
  const digest = await crypto.subtle.digest('SHA-256', bytes.slice());
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export interface VaultStoreResult {
  blobId: string;
  sizeBytes: number;
  sha256: string;
  encrypted: boolean;
}

export async function encryptAndStoreBlob(
  plainBytes: Uint8Array,
  encrypt: boolean
): Promise<VaultStoreResult> {
  const sha256 = await computeSha256Hex(plainBytes);
  const blobId = `blob-${createId()}`;

  if (encrypt && typeof crypto !== 'undefined' && crypto.subtle) {
    const key = await getOrCreateVaultKey();
    const iv = crypto.getRandomValues(new Uint8Array(IV_LENGTH));
    const cipherBuf = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      key,
      plainBytes.slice()
    );
    const cipherBytes = new Uint8Array(cipherBuf);
    const packed = new Uint8Array(IV_LENGTH + cipherBytes.byteLength);
    packed.set(iv, 0);
    packed.set(cipherBytes, IV_LENGTH);
    await lexDb.saveVaultBlob(blobId, packed);
    return {
      blobId,
      sizeBytes: plainBytes.byteLength,
      sha256,
      encrypted: true
    };
  }

  await lexDb.saveVaultBlob(blobId, plainBytes);
  return {
    blobId,
    sizeBytes: plainBytes.byteLength,
    sha256,
    encrypted: false
  };
}

export async function decryptBlobToBytes(blobId: string, encrypted: boolean): Promise<Uint8Array> {
  const record = await lexDb.getVaultBlob(blobId);
  if (!record) {
    throw new Error('Lokalna datoteka nije pronađena u trezoru uređaja.');
  }
  const raw = new Uint8Array(record.data);
  if (!encrypted) {
    return raw;
  }
  if (raw.byteLength <= IV_LENGTH) {
    throw new Error('Šifrirana datoteka je oštećena.');
  }
  const key = await getOrCreateVaultKey();
  const iv = raw.slice(0, IV_LENGTH);
  const payload = raw.slice(IV_LENGTH);
  const plainBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, payload);
  return new Uint8Array(plainBuf);
}

export async function deleteStoredBlob(blobId: string): Promise<void> {
  if (!blobId) return;
  await lexDb.deleteVaultBlob(blobId);
}
