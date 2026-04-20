"use client";

import { useEffect, useMemo, useState } from "react";
import type { Address } from "viem";
import { bytesToHex, hexToBytes, isAddress, keccak256 } from "viem";
import { toast } from "sonner";
import { useAccount, usePublicClient, useWalletClient, useWriteContract } from "wagmi";
import {
  CircleManagerAbi,
  MessageStoreAbi,
  VaultRegistryAbi,
  contracts,
  isZeroAddress,
} from "../lib/contracts";
import {
  aesGcmKeyFromRaw32,
  blobToContractBytes,
  contractBytesToBlob,
  decryptText,
  deriveVaultAesKey,
  encryptText,
  vaultSeed32FromSignature,
} from "../lib/crypto";
import { openSealedBox, sealToRecipient, x25519KeypairFromSeed } from "../lib/sodium";

type CircleKeyLocal = {
  circleId: string;
  keyHex: `0x${string}`; // 32 bytes
};

const LS_KEY = "mindvault.circleKeys.v1";

function loadLocalCircleKeys(): CircleKeyLocal[] {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as CircleKeyLocal[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveLocalCircleKeys(keys: CircleKeyLocal[]) {
  localStorage.setItem(LS_KEY, JSON.stringify(keys));
}

export function CirclesPanel() {
  const { address, isConnected } = useAccount();
  const publicClient = usePublicClient();
  const { data: walletClient } = useWalletClient();
  const { writeContractAsync } = useWriteContract();

  const circleManagerAddress = contracts.contracts.CircleManager?.address;
  const messageStoreAddress = contracts.contracts.MessageStore?.address;
  const registryAddress = contracts.contracts.VaultRegistry?.address;

  const [vaultKey, setVaultKey] = useState<CryptoKey | null>(null);
  const [xPub, setXPub] = useState<`0x${string}` | null>(null);
  const [xSec, setXSec] = useState<`0x${string}` | null>(null);
  const [circles, setCircles] = useState<{ id: bigint; name: string }[]>([]);

  const [newCircleName, setNewCircleName] = useState("Student Stress Circle");
  const [inviteAddress, setInviteAddress] = useState("");
  const [inviteCircleId, setInviteCircleId] = useState<bigint>(1n);
  const [inviteEnvelope, setInviteEnvelope] = useState<string>("");

  const [joinCircleId, setJoinCircleId] = useState("1");
  const [joinEnvelope, setJoinEnvelope] = useState("0x");

  const [activeCircleId, setActiveCircleId] = useState<bigint>(1n);
  const [circleText, setCircleText] = useState("");
  const [circleMessages, setCircleMessages] = useState<{ sender: Address; text: string; ts: number }[]>([]);

  const [loading, setLoading] = useState(false);

  const ready =
    isConnected &&
    !!address &&
    !!walletClient &&
    !!publicClient &&
    !!circleManagerAddress &&
    !!messageStoreAddress &&
    !!registryAddress &&
    !isZeroAddress(circleManagerAddress) &&
    !isZeroAddress(messageStoreAddress) &&
    !isZeroAddress(registryAddress);

  useEffect(() => {
    let cancelled = false;
    async function run() {
      if (!ready || !address || !walletClient) return;
      try {
        const sig = await walletClient.signMessage({
          account: address,
          message: "MindVault Vault Key v1",
        });
        const k = await deriveVaultAesKey(sig);
        const seed32 = await vaultSeed32FromSignature(sig);
        const kp = await x25519KeypairFromSeed(seed32);
        if (cancelled) return;
        setVaultKey(k);
        setXPub(kp.publicKey32Hex);
        setXSec(kp.secretKeyHex);
      } catch {
        toast.error("Failed to unlock circles.");
      }
    }
    run();
    return () => {
      cancelled = true;
    };
  }, [ready, address, walletClient]);

  const ensureRegistered = useMemo(() => {
    return async () => {
      if (!ready || !xPub) return;
      setLoading(true);
      try {
        const profile = (await publicClient!.readContract({
          address: registryAddress as Address,
          abi: VaultRegistryAbi,
          functionName: "getProfile",
          args: [address as Address],
        })) as readonly [`0x${string}`, string, boolean];

        if (profile[0].toLowerCase() === xPub.toLowerCase()) {
          toast.message("Circle key is already registered.");
          return;
        }

        const txHash = await writeContractAsync({
          address: registryAddress as Address,
          abi: VaultRegistryAbi,
          functionName: "registerPublicKey",
          args: [xPub],
        });
        toast.success("Registered circle key.", { description: txHash });
      } catch {
        toast.error("Failed to register public key.");
      } finally {
        setLoading(false);
      }
    };
  }, [ready, xPub, publicClient, registryAddress, address, writeContractAsync]);

  const loadCircles = useMemo(() => {
    return async () => {
      if (!ready || !publicClient) return;
      setLoading(true);
      try {
        const out: { id: bigint; name: string }[] = [];
        for (let id = 1n; id <= 10n; id++) {
          const c = (await publicClient.readContract({
            address: circleManagerAddress as Address,
            abi: CircleManagerAbi,
            functionName: "getCircle",
            args: [id],
          })) as readonly [Address, string, boolean];
          if (c[2]) out.push({ id, name: c[1] });
        }
        setCircles(out);
      } catch {
        // ignore if none exist yet
      } finally {
        setLoading(false);
      }
    };
  }, [ready, publicClient, circleManagerAddress]);

  useEffect(() => {
    loadCircles();
  }, [loadCircles]);

  async function createCircle() {
    if (!ready || !vaultKey || !xPub || !publicClient) return;
    setLoading(true);
    try {
      const circleId = (await publicClient.readContract({
        address: circleManagerAddress as Address,
        abi: CircleManagerAbi,
        functionName: "nextCircleId",
      })) as bigint;
      const circleKey = crypto.getRandomValues(new Uint8Array(32));
      const envelope = await sealToRecipient(xPub, circleKey);

      const txHash = await writeContractAsync({
        address: circleManagerAddress as Address,
        abi: CircleManagerAbi,
        functionName: "createCircle",
        args: [newCircleName, envelope as `0x${string}`],
      });

      const local = loadLocalCircleKeys().filter((k) => k.circleId !== circleId.toString());
      local.push({ circleId: circleId.toString(), keyHex: bytesToHex(circleKey) });
      saveLocalCircleKeys(local);
      setActiveCircleId(circleId);
      setInviteCircleId(circleId);
      toast.success("Circle created.", { description: txHash });
      await loadCircleMessages(circleId);
      await loadCircles();
    } catch {
      toast.error("Failed to create circle.");
    } finally {
      setLoading(false);
    }
  }

  async function generateInviteEnvelope() {
    if (!ready || !inviteAddress || !xPub || !xSec) return;
    if (!isAddress(inviteAddress)) {
      toast.error("Enter a valid address.");
      return;
    }
    setLoading(true);
    try {
      const local = loadLocalCircleKeys();
      const existing = local.find((k) => k.circleId === inviteCircleId.toString());
      if (!existing) {
        toast.error("No local circle key found. Join the circle first (with an envelope) to decrypt it.");
        return;
      }

      const memberPk = (await publicClient!.readContract({
        address: circleManagerAddress as Address,
        abi: CircleManagerAbi,
        functionName: "getMemberPublicKey",
        args: [inviteAddress as Address],
      })) as `0x${string}`;

      if (memberPk === "0x0000000000000000000000000000000000000000000000000000000000000000") {
        toast.error("That address has not registered a circle public key yet.");
        return;
      }

      const circleKey = hexToBytes(existing.keyHex);
      const env = await sealToRecipient(memberPk as `0x${string}`, new Uint8Array(circleKey));
      const txHash = await writeContractAsync({
        address: circleManagerAddress as Address,
        abi: CircleManagerAbi,
        functionName: "registerInvite",
        args: [inviteCircleId, inviteAddress as Address, keccak256(env as `0x${string}`)],
      });

      setInviteEnvelope(env);
      toast.success("Invite registered and envelope generated.", { description: txHash });
    } catch {
      toast.error("Failed to generate invite envelope.");
    } finally {
      setLoading(false);
    }
  }

  async function joinWithEnvelope() {
    if (!ready || !xPub || !xSec) return;
    const circleId = BigInt(joinCircleId || "0");
    if (circleId <= 0n) {
      toast.error("Invalid circleId.");
      return;
    }
    if (!joinEnvelope.startsWith("0x")) {
      toast.error("Envelope must be hex (0x...).");
      return;
    }
    setLoading(true);
    try {
      const circleKey = await openSealedBox(xPub, xSec, joinEnvelope as `0x${string}`);
      const keyHex = bytesToHex(circleKey);
      const local = loadLocalCircleKeys().filter((k) => k.circleId !== circleId.toString());
      local.push({ circleId: circleId.toString(), keyHex });
      saveLocalCircleKeys(local);

      const txHash = await writeContractAsync({
        address: circleManagerAddress as Address,
        abi: CircleManagerAbi,
        functionName: "joinCircle",
        args: [circleId, joinEnvelope as `0x${string}`],
      });
      toast.success("Joined circle and stored key locally.", { description: txHash });
      setActiveCircleId(circleId);
      await loadCircles();
    } catch {
      toast.error("Join failed (or envelope invalid).");
    } finally {
      setLoading(false);
    }
  }

  async function loadCircleMessages(circleId: bigint) {
    if (!ready || !publicClient || !xPub || !xSec) return;
    setLoading(true);
    try {
      const local = loadLocalCircleKeys();
      const entry = local.find((k) => k.circleId === circleId.toString());
      if (!entry) {
        setCircleMessages([]);
        toast.message("No local key for this circle. Paste an envelope to join/decrypt.");
        return;
      }
      const circleKeyBytes = hexToBytes(entry.keyHex);
      const aes = await aesGcmKeyFromRaw32(new Uint8Array(circleKeyBytes));

      const ids = (await publicClient.readContract({
        address: messageStoreAddress as Address,
        abi: MessageStoreAbi,
        functionName: "getCircleMessageIds",
        args: [circleId, 0n, 50n],
      })) as bigint[];

      const out: { sender: Address; text: string; ts: number }[] = [];
      for (const id of ids) {
        const msg = (await publicClient.readContract({
          address: messageStoreAddress as Address,
          abi: MessageStoreAbi,
          functionName: "getMessage",
          args: [id],
        })) as readonly [Address, bigint, bigint, `0x${string}`];
        const blob = contractBytesToBlob(msg[3]);
        const text = await decryptText(aes, blob);
        out.push({ sender: msg[0], ts: Number(msg[1]) * 1000, text });
      }
      setCircleMessages(out);
    } catch {
      toast.error("Failed to load circle messages.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadCircleMessages(activeCircleId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCircleId]);

  async function sendCircleMessage() {
    if (!ready || circleText.trim().length === 0) return;
    setLoading(true);
    try {
      const local = loadLocalCircleKeys();
      const entry = local.find((k) => k.circleId === activeCircleId.toString());
      if (!entry) {
        toast.error("No local circle key. Join with a valid envelope first.");
        return;
      }
      const circleKeyBytes = hexToBytes(entry.keyHex);
      const aes = await aesGcmKeyFromRaw32(new Uint8Array(circleKeyBytes));
      const blob = await encryptText(aes, circleText.trim());
      const ciphertext = blobToContractBytes(blob);

      const txHash = await writeContractAsync({
        address: messageStoreAddress as Address,
        abi: MessageStoreAbi,
        functionName: "appendMessage",
        args: [activeCircleId, ciphertext],
      });
      toast.success("Encrypted circle message sent.", { description: txHash });
      setCircleText("");
      await loadCircleMessages(activeCircleId);
    } catch {
      toast.error("Failed to send circle message.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="card" style={{ padding: 18, display: "grid", gap: 14 }}>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12 }}>
        <div>
          <h2 style={{ margin: 0 }}>Support Circles</h2>
          <div style={{ opacity: 0.8, fontSize: 14, marginTop: 6 }}>
            Circle membership + encrypted key envelopes on-chain. Messages are encrypted with a per-circle key.
          </div>
        </div>
        <button className="btn" onClick={ensureRegistered} disabled={!ready || loading || !xPub}>
          Register circle key
        </button>
      </div>

      <div className="card" style={{ padding: 14 }}>
        <div style={{ fontWeight: 700 }}>Create a circle</div>
        <div style={{ display: "flex", gap: 10, marginTop: 10, flexWrap: "wrap" }}>
          <input
            value={newCircleName}
            onChange={(e) => setNewCircleName(e.target.value)}
            style={{
              flex: "1 1 320px",
              padding: 12,
              borderRadius: 12,
              border: "1px solid rgba(255,255,255,0.12)",
              background: "rgba(255,255,255,0.06)",
              color: "#eef0ff",
            }}
          />
          <button className="btn btnPrimary" onClick={createCircle} disabled={!ready || loading || !vaultKey || !xPub}>
            Create (on-chain)
          </button>
        </div>
        <div style={{ opacity: 0.75, fontSize: 13, marginTop: 10 }}>
          After creating, the creator must register an on-chain invite and privately share the member envelope.
        </div>
      </div>

      <div className="card" style={{ padding: 14 }}>
        <div style={{ fontWeight: 700 }}>Circles (first 10)</div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 10 }}>
          {circles.length === 0 ? (
            <div style={{ opacity: 0.75 }}>No circles found yet.</div>
          ) : (
            circles.map((c) => (
              <button
                key={c.id.toString()}
                className="btn"
                onClick={() => setActiveCircleId(c.id)}
                disabled={!ready}
                style={{
                  borderColor:
                    c.id === activeCircleId ? "rgba(120,190,255,0.55)" : "rgba(255,255,255,0.14)",
                }}
              >
                #{c.id.toString()} {c.name}
              </button>
            ))
          )}
          <button className="btn" onClick={loadCircles} disabled={!ready || loading}>
            Refresh
          </button>
        </div>
      </div>

      <div className="card" style={{ padding: 14 }}>
        <div style={{ fontWeight: 700 }}>Join with envelope</div>
        <div style={{ display: "grid", gap: 10, marginTop: 10 }}>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <input
              value={joinCircleId}
              onChange={(e) => setJoinCircleId(e.target.value)}
              placeholder="circleId"
              style={{
                width: 140,
                padding: 12,
                borderRadius: 12,
                border: "1px solid rgba(255,255,255,0.12)",
                background: "rgba(255,255,255,0.06)",
                color: "#eef0ff",
              }}
            />
            <input
              value={joinEnvelope}
              onChange={(e) => setJoinEnvelope(e.target.value)}
              placeholder="0x... sealed envelope from creator"
              style={{
                flex: "1 1 520px",
                padding: 12,
                borderRadius: 12,
                border: "1px solid rgba(255,255,255,0.12)",
                background: "rgba(255,255,255,0.06)",
                color: "#eef0ff",
              }}
            />
            <button className="btn btnPrimary" onClick={joinWithEnvelope} disabled={!ready || loading || !xPub || !xSec}>
              Join (on-chain)
            </button>
          </div>
          <div style={{ opacity: 0.75, fontSize: 13 }}>
            Joining now requires a creator-registered invite hash plus your matching private envelope.
          </div>
        </div>
      </div>

      <div className="card" style={{ padding: 14 }}>
        <div style={{ fontWeight: 700 }}>Invite a member (generate envelope)</div>
        <div style={{ display: "grid", gap: 10, marginTop: 10 }}>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <input
              value={inviteCircleId.toString()}
              onChange={(e) => setInviteCircleId(BigInt(e.target.value || "1"))}
              placeholder="circleId"
              style={{
                width: 140,
                padding: 12,
                borderRadius: 12,
                border: "1px solid rgba(255,255,255,0.12)",
                background: "rgba(255,255,255,0.06)",
                color: "#eef0ff",
              }}
            />
            <input
              value={inviteAddress}
              onChange={(e) => setInviteAddress(e.target.value)}
              placeholder="member address (must have registered key)"
              style={{
                flex: "1 1 320px",
                padding: 12,
                borderRadius: 12,
                border: "1px solid rgba(255,255,255,0.12)",
                background: "rgba(255,255,255,0.06)",
                color: "#eef0ff",
              }}
            />
            <button className="btn" onClick={generateInviteEnvelope} disabled={!ready || loading}>
              Generate envelope
            </button>
          </div>
          {inviteEnvelope ? (
            <div className="card" style={{ padding: 12 }}>
              <div style={{ opacity: 0.75, fontSize: 12 }}>Share this envelope privately:</div>
              <div style={{ marginTop: 6, wordBreak: "break-all", fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" }}>
                {inviteEnvelope}
              </div>
            </div>
          ) : null}
        </div>
      </div>

      <div className="card" style={{ padding: 14 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <div style={{ fontWeight: 700 }}>Circle chat</div>
          <button className="btn" onClick={() => loadCircleMessages(activeCircleId)} disabled={!ready || loading}>
            Refresh messages
          </button>
        </div>

        <div style={{ marginTop: 12, display: "grid", gap: 10 }}>
          <textarea
            value={circleText}
            onChange={(e) => setCircleText(e.target.value)}
            placeholder="Send an encrypted message to the circle…"
            rows={3}
            style={{
              width: "100%",
              resize: "vertical",
              padding: 12,
              borderRadius: 12,
              border: "1px solid rgba(255,255,255,0.12)",
              background: "rgba(255,255,255,0.06)",
              color: "#eef0ff",
            }}
          />
          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <button className="btn btnPrimary" onClick={sendCircleMessage} disabled={!ready || loading || circleText.trim().length === 0}>
              {loading ? "Sending…" : "Send encrypted"}
            </button>
          </div>
        </div>

        <div style={{ marginTop: 12, display: "grid", gap: 10 }}>
          {circleMessages.length === 0 ? (
            <div style={{ opacity: 0.75, fontSize: 14 }}>No circle messages yet (or you don’t have the circle key).</div>
          ) : (
            circleMessages
              .slice()
              .reverse()
              .map((m, idx) => (
                <div key={idx} className="card" style={{ padding: 12 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
                    <div style={{ opacity: 0.75, fontSize: 12 }}>
                      {m.sender.slice(0, 6)}…{m.sender.slice(-4)}
                    </div>
                    <div style={{ opacity: 0.65, fontSize: 12 }}>
                      {new Date(m.ts).toLocaleString()}
                    </div>
                  </div>
                  <div style={{ marginTop: 8, whiteSpace: "pre-wrap" }}>{m.text}</div>
                </div>
              ))
          )}
        </div>
      </div>

      {!ready ? (
        <div style={{ opacity: 0.8, fontSize: 14 }}>
          Deploy contracts and set `frontend/src/generated/contracts.json` via the deploy script before using circles.
        </div>
      ) : null}
    </div>
  );
}

