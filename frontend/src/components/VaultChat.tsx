"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { useAccount, usePublicClient, useWalletClient, useWriteContract } from "wagmi";
import { contracts, isZeroAddress, MessageStoreAbi } from "../lib/contracts";
import { contractBytesToBlob, decryptBytesFromBinary, decryptJson, deriveVaultAesKey, encryptBytesToBinary, encryptJson, blobToContractBytes } from "../lib/crypto";
import type { Address } from "viem";
import { fetchFromGateway } from "../lib/ipfs";

type DecryptedMessage = {
  id: bigint;
  sender: Address;
  timestamp: number;
  text: string;
  attachment?: { cid: string; name: string };
};

export function VaultChat() {
  const { address, isConnected } = useAccount();
  const publicClient = usePublicClient();
  const { data: walletClient } = useWalletClient();
  const { writeContractAsync } = useWriteContract();

  const messageStoreAddress = contracts.contracts.MessageStore?.address;

  const [vaultKey, setVaultKey] = useState<CryptoKey | null>(null);
  const [messages, setMessages] = useState<DecryptedMessage[]>([]);
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);

  const gateway = process.env.NEXT_PUBLIC_IPFS_GATEWAY ?? "https://ipfs.io/ipfs/";
  const uploadsEnabled = process.env.NEXT_PUBLIC_ENABLE_ATTACHMENT_UPLOADS === "true";

  const ready =
    isConnected &&
    !!address &&
    !!walletClient &&
    !!publicClient &&
    !!messageStoreAddress &&
    !isZeroAddress(messageStoreAddress);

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
        if (!cancelled) setVaultKey(k);
      } catch (e) {
        toast.error("Failed to derive vault key from signature.");
      }
    }
    run();
    return () => {
      cancelled = true;
    };
  }, [ready, address, walletClient]);

  const canSend = ready && !!vaultKey && !loading && text.trim().length > 0;

  const loadMessages = useMemo(() => {
    return async () => {
      if (!ready || !vaultKey || !address || !publicClient) return;
      setLoading(true);
      try {
        const ids = (await publicClient.readContract({
          address: messageStoreAddress as Address,
          abi: MessageStoreAbi,
          functionName: "getVaultMessageIds",
          args: [address, 0n, 50n],
        })) as bigint[];

        const out: DecryptedMessage[] = [];
        for (const id of ids) {
          const msg = (await publicClient.readContract({
            address: messageStoreAddress as Address,
            abi: MessageStoreAbi,
            functionName: "getMessage",
            args: [id],
          })) as readonly [Address, bigint, bigint, `0x${string}`];

          const sender = msg[0];
          const timestamp = Number(msg[1]) * 1000;
          const ciphertext = msg[3];
          const blob = contractBytesToBlob(ciphertext);
          const payload = await decryptJson<{ text: string; attachment?: { cid: string; name: string } }>(vaultKey, blob);
          out.push({ id, sender, timestamp, text: payload.text, attachment: payload.attachment });
        }

        setMessages(out);
      } catch (e) {
        toast.error("Failed to load messages. Did you deploy contracts?");
      } finally {
        setLoading(false);
      }
    };
  }, [ready, vaultKey, address, publicClient, messageStoreAddress]);

  useEffect(() => {
    loadMessages();
  }, [loadMessages]);

  async function onSend() {
    if (!canSend || !vaultKey || !address) return;
    setLoading(true);
    try {
      let attachment: { cid: string; name: string } | undefined;
      if (file) {
        if (!uploadsEnabled) throw new Error("attachment uploads disabled");
        const buf = new Uint8Array(await file.arrayBuffer());
        const enc = await encryptBytesToBinary(vaultKey, buf);
        const res = await fetch(`/api/ipfs/upload?filename=${encodeURIComponent(file.name)}`, {
          method: "POST",
          body: enc,
        });
        if (!res.ok) throw new Error("upload failed");
        const json = (await res.json()) as { cid: string };
        attachment = { cid: json.cid, name: file.name };
      }

      const blob = await encryptJson(vaultKey, { text: text.trim(), attachment });
      const ciphertext = blobToContractBytes(blob);

      const txHash = await writeContractAsync({
        address: messageStoreAddress as Address,
        abi: MessageStoreAbi,
        functionName: "appendMessage",
        args: [0n, ciphertext],
      });

      toast.success("Message encrypted and sent.", { description: txHash });
      setText("");
      setFile(null);
      await loadMessages();
    } catch (e) {
      toast.error("Send failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="card" style={{ padding: 18 }}>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12 }}>
        <div>
          <h2 style={{ margin: 0 }}>Vault</h2>
          <div style={{ opacity: 0.8, fontSize: 14, marginTop: 6 }}>
            Your text is encrypted in-browser and stored as ciphertext on Sepolia.
          </div>
        </div>
        {!ready ? (
          <div className="card" style={{ padding: "10px 12px", opacity: 0.85 }}>
            Deploy contracts + set WalletConnect env.
          </div>
        ) : (
          <div style={{ opacity: 0.85, fontSize: 14 }}>{vaultKey ? "Vault unlocked" : "Unlocking…"}</div>
        )}
      </div>

      <div className="card" style={{ padding: 14, marginTop: 14 }}>
        <div style={{ opacity: 0.9, fontSize: 14, marginBottom: 10 }}>How are you feeling today?</div>
        <div style={{ display: "grid", gap: 10 }}>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Type what’s on your mind…"
            rows={3}
            style={{
              width: "100%",
              resize: "vertical",
              padding: 12,
              borderRadius: 12,
              border: "1px solid rgba(255,255,255,0.12)",
              background: "rgba(255,255,255,0.06)",
              color: "#eef0ff",
              outline: "none",
            }}
          />
          <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            {uploadsEnabled ? (
              <>
                <input
                  type="file"
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  style={{ opacity: 0.9 }}
                />
                <div style={{ opacity: 0.75, fontSize: 13 }}>
                  Attachment is encrypted locally and uploaded to IPFS.
                </div>
              </>
            ) : (
              <div style={{ opacity: 0.75, fontSize: 13 }}>
                Attachment uploads are disabled until an IPFS upload token is configured.
              </div>
            )}
          </div>
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
            <button className="btn" onClick={loadMessages} disabled={!ready || loading}>
              Refresh
            </button>
            <button className="btn btnPrimary" onClick={onSend} disabled={!canSend}>
              {loading ? "Sending…" : "Send encrypted"}
            </button>
          </div>
        </div>
      </div>

      <div style={{ marginTop: 14, display: "grid", gap: 10 }}>
        {messages.length === 0 ? (
          <div style={{ opacity: 0.75, fontSize: 14 }}>No messages yet.</div>
        ) : (
          messages
            .slice()
            .reverse()
            .map((m) => (
              <div key={m.id.toString()} className="card" style={{ padding: 12 }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
                  <div style={{ opacity: 0.75, fontSize: 12 }}>
                    {m.sender.slice(0, 6)}…{m.sender.slice(-4)}
                  </div>
                  <div style={{ opacity: 0.65, fontSize: 12 }}>
                    {new Date(m.timestamp).toLocaleString()}
                  </div>
                </div>
                <div style={{ marginTop: 8, whiteSpace: "pre-wrap" }}>{m.text}</div>
                {m.attachment ? (
                  <button
                    className="btn"
                    style={{ marginTop: 10 }}
                    onClick={async () => {
                      if (!vaultKey) return;
                      try {
                        const enc = await fetchFromGateway(gateway, m.attachment!.cid);
                        const pt = await decryptBytesFromBinary(vaultKey, enc);
                        const url = URL.createObjectURL(new Blob([pt]));
                        const a = document.createElement("a");
                        a.href = url;
                        a.download = m.attachment!.name;
                        a.click();
                        URL.revokeObjectURL(url);
                      } catch {
                        toast.error("Failed to download/decrypt attachment.");
                      }
                    }}
                  >
                    Download attachment: {m.attachment.name}
                  </button>
                ) : null}
              </div>
            ))
        )}
      </div>
    </div>
  );
}

