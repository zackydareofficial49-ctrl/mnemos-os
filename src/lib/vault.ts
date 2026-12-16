import { VaultState } from '@/types/memory';
import {
  decryptPayload,
  EncryptedEnvelope,
  encryptPayload,
  getOrCreateDeviceKey,
} from './crypto';
import { createInitialVaultState } from './seedData';

const DB_NAME = 'mnemos_encrypted_vault_db';
const STORE_NAME = 'vault_blobs';
const RECORD_KEY = 'primary_vault_v2';
const META_KEY = 'recall_vault_meta_v2';

export interface VaultMeta {
  passphraseProtected: boolean;
  fingerprint: string;
  updatedAt: string;
  approxBytes: number;
}

function openVaultDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function readEnvelope(): Promise<EncryptedEnvelope | null> {
  const db = await openVaultDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.get(RECORD_KEY);
    req.onsuccess = () => resolve((req.result as EncryptedEnvelope | undefined) ?? null);
    req.onerror = () => reject(req.error);
  });
}

async function writeEnvelope(envelope: EncryptedEnvelope): Promise<void> {
  const db = await openVaultDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.put(envelope, RECORD_KEY);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export function getVaultMeta(): VaultMeta | null {
  if (typeof window === 'undefined') return null;
  const raw = window.localStorage.getItem(META_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as VaultMeta;
  } catch {
    return null;
  }
}

function saveVaultMeta(meta: VaultMeta): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(META_KEY, JSON.stringify(meta));
}

export async function saveVault(state: VaultState, passphrase?: string): Promise<VaultMeta> {
  const effectiveKey =
    state.privacy.passphraseProtected && passphrase ? passphrase : getOrCreateDeviceKey();

  const updatedState: VaultState = {
    ...state,
    updatedAt: new Date().toISOString(),
  };

  const envelope = await encryptPayload(updatedState, effectiveKey);
  await writeEnvelope(envelope);

  const meta: VaultMeta = {
    passphraseProtected: updatedState.privacy.passphraseProtected,
    fingerprint: envelope.checksum,
    updatedAt: updatedState.updatedAt,
    approxBytes: new Blob([JSON.stringify(envelope)]).size,
  };
  saveVaultMeta(meta);
  return meta;
}

export async function loadVault(passphrase?: string): Promise<{
  status: 'unlocked' | 'locked';
  state?: VaultState;
  meta: VaultMeta;
}> {
  const existingMeta = getVaultMeta();
  const envelope = await readEnvelope();

  if (!envelope) {
    const initial = createInitialVaultState();
    const meta = await saveVault(initial);
    return { status: 'unlocked', state: initial, meta };
  }

  if (existingMeta?.passphraseProtected && !passphrase) {
    return { status: 'locked', meta: existingMeta };
  }

  const key = existingMeta?.passphraseProtected && passphrase ? passphrase : getOrCreateDeviceKey();
  const state = await decryptPayload<VaultState>(envelope, key);
  const meta: VaultMeta = {
    passphraseProtected: state.privacy.passphraseProtected,
    fingerprint: envelope.checksum,
    updatedAt: state.updatedAt,
    approxBytes: new Blob([JSON.stringify(envelope)]).size,
  };
  saveVaultMeta(meta);
  return { status: 'unlocked', state, meta };
}

export async function exportEncryptedVaultBlob(
  state: VaultState,
  passphrase: string
): Promise<string> {
  const envelope = await encryptPayload(state, passphrase);
  return JSON.stringify(envelope, null, 2);
}

export async function importEncryptedVaultBlob(
  jsonString: string,
  passphrase: string
): Promise<VaultState> {
  const envelope = JSON.parse(jsonString) as EncryptedEnvelope;
  return decryptPayload<VaultState>(envelope, passphrase);
}

export async function resetVaultToEmpty(keepSettings?: VaultState['privacy']): Promise<VaultState> {
  const now = new Date().toISOString();
  const fresh = createInitialVaultState();
  const cleared: VaultState = {
    ...fresh,
    memories: [],
    commitments: [],
    privacy: keepSettings ?? fresh.privacy,
    createdAt: now,
    updatedAt: now,
  };
  await saveVault(cleared);
  return cleared;
}
