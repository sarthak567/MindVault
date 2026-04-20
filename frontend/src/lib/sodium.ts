"use client";

import { bytesToHex, hexToBytes } from "viem";
import nacl from "tweetnacl";

export type X25519Keypair = {
  publicKey32Hex: `0x${string}`;
  secretKeyHex: `0x${string}`;
};

export async function x25519KeypairFromSeed(seed32: Uint8Array): Promise<X25519Keypair> {
  const seed = new Uint8Array(seed32);
  const kp = nacl.box.keyPair.fromSecretKey(seed);
  return {
    publicKey32Hex: bytesToHex(kp.publicKey),
    secretKeyHex: bytesToHex(kp.secretKey),
  };
}

export async function sealToRecipient(recipientPublicKey32Hex: `0x${string}`, plaintext: Uint8Array) {
  const pk = hexToBytes(recipientPublicKey32Hex);
  const eph = nacl.box.keyPair();
  const nonce = nacl.randomBytes(nacl.box.nonceLength);
  const shared = nacl.box.before(pk, eph.secretKey);
  const ct = nacl.box.after(new Uint8Array(plaintext), nonce, shared);
  // ephPk(32) || nonce(24) || ct(n)
  const out = new Uint8Array(eph.publicKey.length + nonce.length + ct.length);
  out.set(eph.publicKey, 0);
  out.set(nonce, eph.publicKey.length);
  out.set(ct, eph.publicKey.length + nonce.length);
  return bytesToHex(out);
}

export async function openSealedBox(
  recipientPublicKey32Hex: `0x${string}`,
  recipientSecretKeyHex: `0x${string}`,
  sealedHex: `0x${string}`
) {
  const pk = hexToBytes(recipientPublicKey32Hex);
  const sk = hexToBytes(recipientSecretKeyHex);
  const sealed = new Uint8Array(hexToBytes(sealedHex));

  const ephPk = sealed.slice(0, nacl.box.publicKeyLength);
  const nonce = sealed.slice(
    nacl.box.publicKeyLength,
    nacl.box.publicKeyLength + nacl.box.nonceLength
  );
  const ct = sealed.slice(nacl.box.publicKeyLength + nacl.box.nonceLength);

  const shared = nacl.box.before(ephPk, sk);
  const opened = nacl.box.open.after(ct, nonce, shared);
  if (!opened) throw new Error("Invalid sealed box");
  return new Uint8Array(opened);
}

