"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { useAccount, usePublicClient, useWalletClient, useWriteContract } from "wagmi";
import type { Address } from "viem";
import { Encryptable, FheTypes } from "@cofhe/sdk";
import {
  ConfidentialInsightsAbi,
  MessageStoreAbi,
  SafetySettingsRegistryAbi,
  TherapistDisclosureBoardAbi,
  TherapistRegistryAbi,
  VaultRegistryAbi,
  contracts,
  isZeroAddress,
} from "../lib/contracts";
import { contractBytesToBlob, decryptJson, deriveVaultAesKey } from "../lib/crypto";
import {
  analyzeMessages,
  decodeTriggerMask,
  InsightSnapshot,
  moodLabelFromScore,
  riskLabelFromScore,
} from "../lib/insights";
import { connectCofhe } from "../lib/cofhe";
import { sealToRecipient } from "../lib/sodium";

type SafetyPreferences = {
  revealOnlyIfRiskCritical: boolean;
  shareWithTherapistOnly: boolean;
  exists: boolean;
  therapistAllowlist: Address[];
};

const ZERO_KEY = "0x0000000000000000000000000000000000000000000000000000000000000000";

export function VaultInsights() {
  const { address, isConnected } = useAccount();
  const publicClient = usePublicClient();
  const { data: walletClient } = useWalletClient();
  const { writeContractAsync } = useWriteContract();

  const messageStoreAddress = contracts.contracts.MessageStore?.address;
  const insightStoreAddress = contracts.contracts.ConfidentialInsights?.address;
  const safetySettingsAddress = contracts.contracts.SafetySettingsRegistry?.address;
  const therapistRegistryAddress = contracts.contracts.TherapistRegistry?.address;
  const therapistDisclosureBoardAddress = contracts.contracts.TherapistDisclosureBoard?.address;
  const vaultRegistryAddress = contracts.contracts.VaultRegistry?.address;

  const [vaultKey, setVaultKey] = useState<CryptoKey | null>(null);
  const [snapshot, setSnapshot] = useState<InsightSnapshot | null>(null);
  const [safetyPreferences, setSafetyPreferences] = useState<SafetyPreferences | null>(null);
  const [shareTarget, setShareTarget] = useState("");
  const [loading, setLoading] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [fhenixReady, setFhenixReady] = useState(false);

  const ready =
    isConnected &&
    !!address &&
    !!walletClient &&
    !!publicClient &&
    !!messageStoreAddress &&
    !!insightStoreAddress &&
    !isZeroAddress(messageStoreAddress) &&
    !isZeroAddress(insightStoreAddress);

  const disclosureReady =
    ready &&
    !!safetySettingsAddress &&
    !!therapistRegistryAddress &&
    !!therapistDisclosureBoardAddress &&
    !!vaultRegistryAddress &&
    !isZeroAddress(safetySettingsAddress) &&
    !isZeroAddress(therapistRegistryAddress) &&
    !isZeroAddress(therapistDisclosureBoardAddress) &&
    !isZeroAddress(vaultRegistryAddress);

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
      } catch {
        toast.error("Failed to derive vault key.");
      }
    }
    run();
    return () => {
      cancelled = true;
    };
  }, [ready, address, walletClient]);

  useEffect(() => {
    let cancelled = false;
    async function run() {
      if (!ready || !address || !walletClient || !publicClient) return;
      try {
        const client = await connectCofhe(publicClient, walletClient);
        await client.permits.getOrCreateSelfPermit(undefined, undefined, {
          issuer: address,
          name: "MindVault Insights Permit",
        });
        if (!cancelled) setFhenixReady(true);
      } catch {
        if (!cancelled) setFhenixReady(false);
      }
    }
    run();
    return () => {
      cancelled = true;
    };
  }, [ready, address, publicClient, walletClient]);

  const loadSnapshot = useMemo(() => {
    return async () => {
      if (!ready || !address || !publicClient || !walletClient) return;
      setLoading(true);
      try {
        const meta = (await publicClient.readContract({
          address: insightStoreAddress as Address,
          abi: ConfidentialInsightsAbi,
          functionName: "getSnapshotMeta",
          args: [address],
        })) as readonly [bigint, boolean];

        if (!meta[1]) {
          setSnapshot(null);
          return;
        }

        const client = await connectCofhe(publicClient, walletClient);
        await client.permits.getOrCreateSelfPermit(undefined, undefined, {
          issuer: address,
          name: "MindVault Insights Permit",
        });

        const [moodHash, riskHash, triggerMaskHash, crisisHash] = await Promise.all([
          publicClient.readContract({
            address: insightStoreAddress as Address,
            abi: ConfidentialInsightsAbi,
            functionName: "getMoodScore",
            args: [address],
          }) as Promise<`0x${string}`>,
          publicClient.readContract({
            address: insightStoreAddress as Address,
            abi: ConfidentialInsightsAbi,
            functionName: "getRiskScore",
            args: [address],
          }) as Promise<`0x${string}`>,
          publicClient.readContract({
            address: insightStoreAddress as Address,
            abi: ConfidentialInsightsAbi,
            functionName: "getTriggerMask",
            args: [address],
          }) as Promise<`0x${string}`>,
          publicClient.readContract({
            address: insightStoreAddress as Address,
            abi: ConfidentialInsightsAbi,
            functionName: "getCrisisFlag",
            args: [address],
          }) as Promise<`0x${string}`>,
        ]);

        const [moodScore, riskScore, triggerMask, crisis] = await Promise.all([
          client.decryptForView(moodHash, FheTypes.Uint8).withPermit().execute(),
          client.decryptForView(riskHash, FheTypes.Uint8).withPermit().execute(),
          client.decryptForView(triggerMaskHash, FheTypes.Uint8).withPermit().execute(),
          client.decryptForView(crisisHash, FheTypes.Bool).withPermit().execute(),
        ]);

        setSnapshot({
          moodScore: Number(moodScore),
          riskScore: Number(riskScore),
          triggerMask: Number(triggerMask),
          crisis,
          createdAt: Number(meta[0]) * 1000,
        });
      } catch {
        toast.error("Failed to load confidential insights.");
      } finally {
        setLoading(false);
      }
    };
  }, [ready, address, publicClient, walletClient, insightStoreAddress]);

  const loadSafetyPreferences = useMemo(() => {
    return async () => {
      if (!disclosureReady || !address || !publicClient) {
        setSafetyPreferences(null);
        return;
      }
      try {
        const [savedSettings, allowlist] = await Promise.all([
          publicClient.readContract({
            address: safetySettingsAddress as Address,
            abi: SafetySettingsRegistryAbi,
            functionName: "getSettings",
            args: [address],
          }) as Promise<readonly [boolean, boolean, boolean]>,
          publicClient.readContract({
            address: safetySettingsAddress as Address,
            abi: SafetySettingsRegistryAbi,
            functionName: "getTherapistAllowlist",
            args: [address],
          }) as Promise<Address[]>,
        ]);

        setSafetyPreferences({
          revealOnlyIfRiskCritical: savedSettings[0],
          shareWithTherapistOnly: savedSettings[1],
          exists: savedSettings[2],
          therapistAllowlist: allowlist,
        });
      } catch {
        toast.error("Failed to load therapist disclosure settings.");
      }
    };
  }, [address, disclosureReady, publicClient, safetySettingsAddress]);

  useEffect(() => {
    loadSnapshot();
  }, [loadSnapshot]);

  useEffect(() => {
    loadSafetyPreferences();
  }, [loadSafetyPreferences]);

  useEffect(() => {
    if (!safetyPreferences?.shareWithTherapistOnly) return;
    if (safetyPreferences.therapistAllowlist.length === 0) return;
    if (
      !shareTarget ||
      !safetyPreferences.therapistAllowlist.some(
        (therapist) => therapist.toLowerCase() === shareTarget.toLowerCase()
      )
    ) {
      setShareTarget(safetyPreferences.therapistAllowlist[0]);
    }
  }, [safetyPreferences, shareTarget]);

  async function computeAndStore() {
    if (!ready || !vaultKey || !address || !publicClient || !walletClient) return;
    setLoading(true);
    try {
      const messageIds = (await publicClient.readContract({
        address: messageStoreAddress as Address,
        abi: MessageStoreAbi,
        functionName: "getVaultMessageIds",
        args: [address, 0n, 50n],
      })) as bigint[];

      const texts: string[] = [];
      for (const id of messageIds) {
        const msg = (await publicClient.readContract({
          address: messageStoreAddress as Address,
          abi: MessageStoreAbi,
          functionName: "getMessage",
          args: [id],
        })) as readonly [Address, bigint, bigint, `0x${string}`];
        const blob = contractBytesToBlob(msg[3]);
        const payload = await decryptJson<{ text: string }>(vaultKey, blob);
        texts.push(payload.text);
      }

      const analysis = analyzeMessages(texts);
      const client = await connectCofhe(publicClient, walletClient);
      await client.permits.getOrCreateSelfPermit(undefined, undefined, {
        issuer: address,
        name: "MindVault Insights Permit",
      });

      const encryptedInputs = await client
        .encryptInputs([
          Encryptable.uint8(BigInt(analysis.moodScore)),
          Encryptable.uint8(BigInt(analysis.riskScore)),
          Encryptable.uint8(BigInt(analysis.triggerMask)),
          Encryptable.bool(analysis.crisis),
        ])
        .execute();

      const txHash = await writeContractAsync({
        address: insightStoreAddress as Address,
        abi: ConfidentialInsightsAbi,
        functionName: "saveSnapshot",
        args: encryptedInputs as never,
      });

      toast.success("Fhenix insight snapshot stored.", { description: txHash });
      setSnapshot(analysis);
      await loadSnapshot();
    } catch {
      toast.error("Failed to compute/store Fhenix insights.");
    } finally {
      setLoading(false);
    }
  }

  async function shareWithTherapist(target?: Address) {
    if (!snapshot || !address || !publicClient || !disclosureReady) return;
    const therapist = ((target ?? shareTarget).trim()) as Address;
    if (!/^0x[a-fA-F0-9]{40}$/.test(therapist)) {
      toast.error("Enter a valid therapist address.");
      return;
    }
    if (!safetyPreferences?.exists) {
      toast.error("Save your safety settings before sharing disclosures.");
      return;
    }
    if (safetyPreferences.revealOnlyIfRiskCritical && !isCriticalRisk(snapshot)) {
      toast.error("Your current policy only allows therapist sharing during critical-risk moments.");
      return;
    }
    if (
      safetyPreferences.shareWithTherapistOnly &&
      !safetyPreferences.therapistAllowlist.some((item) => item.toLowerCase() === therapist.toLowerCase())
    ) {
      toast.error("That therapist is not in your allowlist.");
      return;
    }

    setSharing(true);
    try {
      const verified = (await publicClient.readContract({
        address: therapistRegistryAddress as Address,
        abi: TherapistRegistryAbi,
        functionName: "isVerifiedTherapist",
        args: [therapist],
      })) as boolean;

      if (!verified) {
        toast.error("That address is not verified in the therapist registry.");
        return;
      }

      const profile = (await publicClient.readContract({
        address: vaultRegistryAddress as Address,
        abi: VaultRegistryAbi,
        functionName: "getProfile",
        args: [therapist],
      })) as readonly [`0x${string}`, string, boolean];

      if (profile[0].toLowerCase() === ZERO_KEY) {
        toast.error("That therapist has not registered a privacy key yet.");
        return;
      }

      const payload = {
        moodScore: snapshot.moodScore,
        riskScore: snapshot.riskScore,
        triggerMask: snapshot.triggerMask,
        triggers: decodeTriggerMask(snapshot.triggerMask),
        crisis: snapshot.crisis,
        createdAt: snapshot.createdAt,
        sharedAt: Date.now(),
      };

      const encryptedPayload = await sealToRecipient(
        profile[0],
        new TextEncoder().encode(JSON.stringify(payload))
      );

      const txHash = await writeContractAsync({
        address: therapistDisclosureBoardAddress as Address,
        abi: TherapistDisclosureBoardAbi,
        functionName: "shareDisclosure",
        args: [therapist, snapshot.riskScore, snapshot.crisis, encryptedPayload as `0x${string}`],
      });

      toast.success("Encrypted therapist disclosure shared.", { description: txHash });
      setShareTarget(therapist);
      await loadSafetyPreferences();
    } catch {
      toast.error("Failed to share therapist disclosure.");
    } finally {
      setSharing(false);
    }
  }

  const latest = snapshot;
  const triggers = latest ? decodeTriggerMask(latest.triggerMask) : [];
  const criticalRisk = latest ? isCriticalRisk(latest) : false;

  return (
    <div className="card" style={{ padding: 18 }}>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12 }}>
        <div>
          <h2 style={{ margin: 0 }}>Insights</h2>
          <div style={{ opacity: 0.8, fontSize: 14, marginTop: 6 }}>
            Computed locally from your decrypted messages, then stored as a Fhenix-encrypted snapshot on-chain.
          </div>
        </div>
        <button className="btn btnPrimary" onClick={computeAndStore} disabled={!ready || !vaultKey || !fhenixReady || loading}>
          {loading ? "Working..." : "Update insights"}
        </button>
      </div>

      {latest ? (
        <div style={{ marginTop: 14, display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 }}>
          <div className="card" style={{ padding: 14 }}>
            <div style={{ opacity: 0.75, fontSize: 12 }}>Mood score</div>
            <div style={{ fontSize: 22, fontWeight: 750, marginTop: 6 }}>{latest.moodScore} / 100</div>
            <div style={{ marginTop: 6, opacity: 0.8 }}>{moodLabelFromScore(latest.moodScore)}</div>
          </div>
          <div className="card" style={{ padding: 14 }}>
            <div style={{ opacity: 0.75, fontSize: 12 }}>Risk score</div>
            <div style={{ fontSize: 22, fontWeight: 750, marginTop: 6 }}>{latest.riskScore} / 100</div>
            <div style={{ marginTop: 6, opacity: 0.8 }}>{riskLabelFromScore(latest.riskScore)}</div>
          </div>
          <div className="card" style={{ padding: 14 }}>
            <div style={{ opacity: 0.75, fontSize: 12 }}>Trigger mask</div>
            <div style={{ marginTop: 6, opacity: 0.9 }}>
              {triggers.length ? triggers.join(", ") : "None detected"}
            </div>
            <div style={{ marginTop: 6, opacity: 0.7, fontSize: 12 }}>
              Stored as an encrypted bitmask for FHE compatibility.
            </div>
          </div>
        </div>
      ) : (
        <div style={{ marginTop: 14, opacity: 0.75, fontSize: 14 }}>
          No Fhenix snapshots yet. Add some vault messages, then click &quot;Update insights&quot;.
        </div>
      )}

      <div className="card" style={{ padding: 14, marginTop: 14, display: "grid", gap: 10 }}>
        <div style={{ fontWeight: 750 }}>Therapist disclosure</div>
        <div style={{ opacity: 0.8, fontSize: 14 }}>
          The disclosure payload is encrypted for the therapist&apos;s registered privacy key before it is written on-chain.
        </div>

        {!disclosureReady ? (
          <div style={{ opacity: 0.75, fontSize: 13 }}>
            Deploy the therapist contracts before using verified disclosure sharing.
          </div>
        ) : !safetyPreferences?.exists ? (
          <div style={{ opacity: 0.75, fontSize: 13 }}>
            Save your safety settings first so the contract can enforce your disclosure rules.
          </div>
        ) : (
          <>
            <div style={{ opacity: 0.8, fontSize: 13 }}>
              Policy: {safetyPreferences.revealOnlyIfRiskCritical ? "critical risk only" : "can share at any risk level"};{" "}
              {safetyPreferences.shareWithTherapistOnly
                ? "allowlist only"
                : "any verified therapist is allowed"}
            </div>

            {safetyPreferences.shareWithTherapistOnly ? (
              safetyPreferences.therapistAllowlist.length === 0 ? (
                <div style={{ opacity: 0.75, fontSize: 13 }}>
                  Your allowlist is empty. Add a verified therapist in Settings before sharing.
                </div>
              ) : (
                <div style={{ display: "grid", gap: 8 }}>
                  {safetyPreferences.therapistAllowlist.map((therapist) => (
                    <div
                      key={therapist}
                      className="card"
                      style={{ padding: 10, display: "flex", justifyContent: "space-between", gap: 10, alignItems: "center" }}
                    >
                      <div style={{ fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", wordBreak: "break-all" }}>
                        {therapist}
                      </div>
                      <button
                        className="btn"
                        onClick={() => shareWithTherapist(therapist)}
                        disabled={!latest || sharing || (safetyPreferences.revealOnlyIfRiskCritical && !criticalRisk)}
                      >
                        {sharing ? "Sharing..." : "Share encrypted snapshot"}
                      </button>
                    </div>
                  ))}
                </div>
              )
            ) : (
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                <input
                  value={shareTarget}
                  onChange={(e) => setShareTarget(e.target.value)}
                  placeholder="0x... verified therapist"
                  style={{
                    flex: "1 1 360px",
                    padding: 12,
                    borderRadius: 12,
                    border: "1px solid rgba(255,255,255,0.12)",
                    background: "rgba(255,255,255,0.06)",
                    color: "#eef0ff",
                  }}
                />
                <button
                  className="btn"
                  onClick={() => shareWithTherapist()}
                  disabled={!latest || sharing || shareTarget.trim().length === 0 || (safetyPreferences.revealOnlyIfRiskCritical && !criticalRisk)}
                >
                  {sharing ? "Sharing..." : "Share encrypted snapshot"}
                </button>
              </div>
            )}

            {safetyPreferences.revealOnlyIfRiskCritical && !criticalRisk ? (
              <div style={{ opacity: 0.75, fontSize: 13 }}>
                Sharing is blocked right now because your policy requires a critical-risk snapshot.
              </div>
            ) : null}
          </>
        )}
      </div>

      {latest?.crisis ? (
        <div className="card" style={{ padding: 14, marginTop: 14 }}>
          <div style={{ fontWeight: 750 }}>We are really concerned about you.</div>
          <div style={{ opacity: 0.85, marginTop: 6 }}>
            You do not have to go through this alone. If your settings allow it, you can share this encrypted snapshot with a verified therapist.
          </div>
        </div>
      ) : null}

      <div style={{ marginTop: 14, display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <button className="btn" onClick={loadSnapshot} disabled={!ready || loading || !fhenixReady}>
          Refresh snapshot
        </button>
        <div style={{ opacity: 0.72, fontSize: 13 }}>
          Fhenix stores encrypted scores and flags here. Free-form text stays app-encrypted because CoFHE works on numeric and boolean types.
        </div>
      </div>
    </div>
  );
}

function isCriticalRisk(snapshot: InsightSnapshot) {
  return snapshot.crisis || snapshot.riskScore >= 75;
}
