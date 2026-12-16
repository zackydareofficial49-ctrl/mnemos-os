/**
 * Zero-Knowledge Client-Side Encryption Engine
 * Uses Web Crypto API: PBKDF2-SHA256 key derivation + AES-256-GCM authenticated encryption.
 */

const TEXT_ENCODER = new TextEncoder();
const TEXT_DECODER = new TextDecoder();

export interface EncryptedEnvelope {
  version: 1;
  algorithm: 'AES-GCM';
  salt: string; // base64
  iv: string; // base64
  ciphertext: string; // base64
  checksum: string; // SHA-256 hex prefix
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function deriveKey(passphrase: string, salt: Uint8Array): Promise<CryptoKey> {
  const baseKey = await crypto.subtle.importKey(
    'raw',
    TEXT_ENCODER.encode(passphrase),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );

  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations: 120000,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function sha256Fingerprint(input: string): Promise<string> {
  const hashBuffer = await crypto.subtle.digest('SHA-256', TEXT_ENCODER.encode(input));
  const hex = bytesToHex(new Uint8Array(hashBuffer));
  return hex.slice(0, 16).toUpperCase().match(/.{1,4}/g)?.join('-') ?? hex.slice(0, 16);
}

export async function encryptPayload<T>(data: T, passphrase: string): Promise<EncryptedEnvelope> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(passphrase, salt);

  const plaintext = JSON.stringify(data);
  const encryptedBuffer = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    TEXT_ENCODER.encode(plaintext)
  );

  const checksum = await sha256Fingerprint(plaintext);

  return {
    version: 1,
    algorithm: 'AES-GCM',
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(encryptedBuffer)),
    checksum,
  };
}

export async function decryptPayload<T>(envelope: EncryptedEnvelope, passphrase: string): Promise<T> {
  const salt = base64ToBytes(envelope.salt);
  const iv = base64ToBytes(envelope.iv);
  const ciphertext = base64ToBytes(envelope.ciphertext);
  const key = await deriveKey(passphrase, salt);

  const decryptedBuffer = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    ciphertext as BufferSource
  );

  const plaintext = TEXT_DECODER.decode(decryptedBuffer);
  return JSON.parse(plaintext) as T;
}

export function getOrCreateDeviceKey(): string {
  if (typeof window === 'undefined') return 'mnemos-ssr-fallback';
  const STORAGE_KEY = 'mnemos_device_local_key_v1';
  let key = window.localStorage.getItem(STORAGE_KEY);
  if (!key) {
    const rand = crypto.getRandomValues(new Uint8Array(24));
    key = bytesToHex(rand);
    window.localStorage.setItem(STORAGE_KEY, key);
  }
  return key;
}
