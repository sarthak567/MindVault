import { bytesToHex, hexToBytes } from "viem";

const te = new TextEncoder();
const td = new TextDecoder();

export type EncryptedBlobV1 = {
  v: 1;
  ivHex: `0x${string}`;
  ctHex: `0x${string}`;
};

async function sha256(bytes: Uint8Array) {
  const data = new Uint8Array(bytes);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return new Uint8Array(digest);
}

export async function vaultSeed32FromSignature(signatureHex: `0x${string}`) {
  const sigBytes = hexToBytes(signatureHex);
  return sha256(sigBytes); // 32 bytes
}

export async function deriveVaultAesKey(signatureHex: `0x${string}`) {
  const seed = await vaultSeed32FromSignature(signatureHex);
  const keyMaterial = await crypto.subtle.importKey("raw", seed, "HKDF", false, [
    "deriveKey",
  ]);
  return crypto.subtle.deriveKey(
    {
      name: "HKDF",
      hash: "SHA-256",
      salt: te.encode("MindVault:VaultKeySalt:v1"),
      info: te.encode("MindVault:VaultKeyInfo:v1"),
    },
    keyMaterial,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

export async function encryptJson(key: CryptoKey, value: unknown): Promise<EncryptedBlobV1> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plaintext = te.encode(JSON.stringify(value));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plaintext);
  return {
    v: 1,
    ivHex: bytesToHex(iv),
    ctHex: bytesToHex(new Uint8Array(ct)),
  };
}

export async function encryptBytesToBinary(key: CryptoKey, bytes: Uint8Array) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new Uint8Array(bytes));
  const ctBytes = new Uint8Array(ct);
  // v(1) || iv(12) || ct(n)
  const out = new Uint8Array(1 + iv.length + ctBytes.length);
  out[0] = 1;
  out.set(iv, 1);
  out.set(ctBytes, 13);
  return out;
}

export async function decryptBytesFromBinary(key: CryptoKey, blob: Uint8Array) {
  const b = new Uint8Array(blob);
  if (b[0] !== 1) throw new Error("Unsupported encrypted blob version");
  const iv = b.slice(1, 13);
  const ct = b.slice(13);
  const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, ct);
  return new Uint8Array(pt);
}

export async function decryptJson<T>(key: CryptoKey, blob: EncryptedBlobV1): Promise<T> {
  if (blob.v !== 1) throw new Error("Unsupported encrypted blob version");
  const iv = new Uint8Array(hexToBytes(blob.ivHex));
  const ct = new Uint8Array(hexToBytes(blob.ctHex));
  const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, ct);
  return JSON.parse(td.decode(new Uint8Array(pt))) as T;
}

export function blobToContractBytes(blob: EncryptedBlobV1): `0x${string}` {
  // v(1 byte) || iv(12 bytes) || ct(n)
  const v = new Uint8Array([1]);
  const iv = hexToBytes(blob.ivHex);
  const ct = hexToBytes(blob.ctHex);
  const out = new Uint8Array(1 + iv.length + ct.length);
  out.set(v, 0);
  out.set(iv, 1);
  out.set(ct, 1 + iv.length);
  return bytesToHex(out);
}

export function contractBytesToBlob(bytesHex: `0x${string}`): EncryptedBlobV1 {
  const b = hexToBytes(bytesHex);
  const v = b[0];
  if (v !== 1) throw new Error("Unsupported encrypted blob version");
  const iv = b.slice(1, 13);
  const ct = b.slice(13);
  return { v: 1, ivHex: bytesToHex(iv), ctHex: bytesToHex(ct) };
}

export async function aesGcmKeyFromRaw32(raw32: Uint8Array) {
  const bytes = new Uint8Array(raw32);
  return crypto.subtle.importKey("raw", bytes, { name: "AES-GCM" }, false, [
    "encrypt",
    "decrypt",
  ]);
}

export async function encryptText(key: CryptoKey, text: string) {
  return encryptJson(key, { text });
}

export async function decryptText(key: CryptoKey, blob: EncryptedBlobV1) {
  const v = await decryptJson<{ text: string }>(key, blob);
  return v.text;
}

