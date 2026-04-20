"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import type { Address } from "viem";
import { useAccount, usePublicClient, useWalletClient, useWriteContract } from "wagmi";
import {
  SafetySettingsRegistryAbi,
  TherapistRegistryAbi,
  VaultRegistryAbi,
  contracts,
  isZeroAddress,
} from "../lib/contracts";
import { vaultSeed32FromSignature } from "../lib/crypto";
import { x25519KeypairFromSeed } from "../lib/sodium";

type EmergencyRule = {
  revealOnlyIfRiskCritical: boolean;
  shareWithTherapistOnly: boolean;
};

type SettingsDoc = {
  emergency: EmergencyRule;
  therapistAllowlist: Address[];
};

const defaultSettings: SettingsDoc = {
  emergency: {
    revealOnlyIfRiskCritical: true,
    shareWithTherapistOnly: true,
  },
  therapistAllowlist: [],
};

const ZERO_KEY = "0x0000000000000000000000000000000000000000000000000000000000000000";

export function SettingsPanel() {
  const { address, isConnected } = useAccount();
  const publicClient = usePublicClient();
  const { data: walletClient } = useWalletClient();
  const { writeContractAsync } = useWriteContract();

  const vaultRegistryAddress = contracts.contracts.VaultRegistry?.address;
  const safetySettingsRegistryAddress = contracts.contracts.SafetySettingsRegistry?.address;
  const therapistRegistryAddress = contracts.contracts.TherapistRegistry?.address;

  const [settings, setSettings] = useState<SettingsDoc>(defaultSettings);
  const [loading, setLoading] = useState(false);
  const [keyLoading, setKeyLoading] = useState(false);
  const [adminLoading, setAdminLoading] = useState(false);
  const [privacyKeyRegistered, setPrivacyKeyRegistered] = useState(false);
  const [registryOwner, setRegistryOwner] = useState<Address | null>(null);
  const [adminTherapist, setAdminTherapist] = useState("");
  const [adminVerified, setAdminVerified] = useState(true);

  const settingsReady =
    isConnected &&
    !!address &&
    !!publicClient &&
    !!safetySettingsRegistryAddress &&
    !!therapistRegistryAddress &&
    !isZeroAddress(safetySettingsRegistryAddress) &&
    !isZeroAddress(therapistRegistryAddress);

  const privacyKeyReady =
    isConnected &&
    !!address &&
    !!publicClient &&
    !!walletClient &&
    !!vaultRegistryAddress &&
    !isZeroAddress(vaultRegistryAddress);

  const load = useMemo(() => {
    return async () => {
      if (!address || !publicClient) return;
      setLoading(true);
      try {
        const [savedSettings, allowlist, profile, owner] = await Promise.all([
          settingsReady
            ? (publicClient.readContract({
                address: safetySettingsRegistryAddress as Address,
                abi: SafetySettingsRegistryAbi,
                functionName: "getSettings",
                args: [address],
              }) as Promise<readonly [boolean, boolean, boolean]>)
            : Promise.resolve([false, false, false] as const),
          settingsReady
            ? (publicClient.readContract({
                address: safetySettingsRegistryAddress as Address,
                abi: SafetySettingsRegistryAbi,
                functionName: "getTherapistAllowlist",
                args: [address],
              }) as Promise<Address[]>)
            : Promise.resolve([] as Address[]),
          privacyKeyReady
            ? (publicClient.readContract({
                address: vaultRegistryAddress as Address,
                abi: VaultRegistryAbi,
                functionName: "getProfile",
                args: [address],
              }) as Promise<readonly [`0x${string}`, string, boolean]>)
            : Promise.resolve(null),
          therapistRegistryAddress && !isZeroAddress(therapistRegistryAddress)
            ? (publicClient.readContract({
                address: therapistRegistryAddress as Address,
                abi: TherapistRegistryAbi,
                functionName: "owner",
              }) as Promise<Address>)
            : Promise.resolve(null),
        ]);

        if (savedSettings[2]) {
          setSettings({
            emergency: {
              revealOnlyIfRiskCritical: savedSettings[0],
              shareWithTherapistOnly: savedSettings[1],
            },
            therapistAllowlist: allowlist,
          });
        } else {
          setSettings(defaultSettings);
        }

        setPrivacyKeyRegistered(!!profile && profile[0].toLowerCase() !== ZERO_KEY);
        setRegistryOwner(owner);
      } catch {
        toast.error("Failed to load safety settings.");
      } finally {
        setLoading(false);
      }
    };
  }, [
    address,
    publicClient,
    privacyKeyReady,
    settingsReady,
    safetySettingsRegistryAddress,
    therapistRegistryAddress,
    vaultRegistryAddress,
  ]);

  useEffect(() => {
    load();
  }, [load]);

  async function save() {
    if (!settingsReady) return;
    setLoading(true);
    try {
      const txHash = await writeContractAsync({
        address: safetySettingsRegistryAddress as Address,
        abi: SafetySettingsRegistryAbi,
        functionName: "setSettings",
        args: [
          settings.emergency.revealOnlyIfRiskCritical,
          settings.emergency.shareWithTherapistOnly,
          settings.therapistAllowlist,
        ],
      });

      toast.success("Safety settings saved on-chain.", { description: txHash });
      await load();
    } catch {
      toast.error("Failed to save safety settings.");
    } finally {
      setLoading(false);
    }
  }

  async function registerPrivacyKey() {
    if (!privacyKeyReady || !walletClient || !publicClient || !address) return;
    setKeyLoading(true);
    try {
      const sig = await walletClient.signMessage({
        account: address,
        message: "MindVault Vault Key v1",
      });
      const seed32 = await vaultSeed32FromSignature(sig);
      const keypair = await x25519KeypairFromSeed(seed32);

      const existing = (await publicClient.readContract({
        address: vaultRegistryAddress as Address,
        abi: VaultRegistryAbi,
        functionName: "getProfile",
        args: [address],
      })) as readonly [`0x${string}`, string, boolean];

      if (existing[0].toLowerCase() === keypair.publicKey32Hex.toLowerCase()) {
        setPrivacyKeyRegistered(true);
        toast.message("Privacy key is already registered.");
        return;
      }

      const txHash = await writeContractAsync({
        address: vaultRegistryAddress as Address,
        abi: VaultRegistryAbi,
        functionName: "registerPublicKey",
        args: [keypair.publicKey32Hex],
      });

      toast.success("Privacy key registered on-chain.", { description: txHash });
      setPrivacyKeyRegistered(true);
      await load();
    } catch {
      toast.error("Failed to register privacy key.");
    } finally {
      setKeyLoading(false);
    }
  }

  async function saveTherapistVerification() {
    if (!settingsReady || !address || !registryOwner) return;
    const therapist = adminTherapist.trim() as Address;
    if (!/^0x[a-fA-F0-9]{40}$/.test(therapist)) {
      toast.error("Enter a valid therapist address.");
      return;
    }

    setAdminLoading(true);
    try {
      const txHash = await writeContractAsync({
        address: therapistRegistryAddress as Address,
        abi: TherapistRegistryAbi,
        functionName: "setTherapistVerification",
        args: [therapist, adminVerified],
      });
      toast.success(adminVerified ? "Therapist verified." : "Therapist removed from registry.", {
        description: txHash,
      });
      setAdminTherapist("");
      await load();
    } catch {
      toast.error("Failed to update therapist registry.");
    } finally {
      setAdminLoading(false);
    }
  }

  const isRegistryOwner =
    !!address && !!registryOwner && address.toLowerCase() === registryOwner.toLowerCase();

  return (
    <div className="card" style={{ padding: 18, display: "grid", gap: 14 }}>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12 }}>
        <div>
          <h2 style={{ margin: 0 }}>Safety Settings</h2>
          <div style={{ opacity: 0.8, fontSize: 14, marginTop: 6 }}>
            Stored on-chain so therapist rules can be enforced consistently by the app and contracts.
          </div>
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <button className="btn" onClick={load} disabled={loading}>
            Refresh
          </button>
          <button className="btn btnPrimary" onClick={save} disabled={!settingsReady || loading}>
            {loading ? "Saving..." : "Save"}
          </button>
        </div>
      </div>

      <div className="card" style={{ padding: 14 }}>
        <div style={{ fontWeight: 750 }}>Privacy key</div>
        <div style={{ opacity: 0.75, fontSize: 13, marginTop: 6 }}>
          Register once so other users can invite you to circles and share encrypted therapist disclosures with you.
        </div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginTop: 12, flexWrap: "wrap" }}>
          <div style={{ opacity: 0.82, fontSize: 14 }}>
            Status: {privacyKeyRegistered ? "Registered on-chain" : "Not registered yet"}
          </div>
          <button className="btn" onClick={registerPrivacyKey} disabled={!privacyKeyReady || keyLoading}>
            {keyLoading ? "Registering..." : "Register privacy key"}
          </button>
        </div>
      </div>

      <div className="card" style={{ padding: 14 }}>
        <div style={{ fontWeight: 750 }}>Emergency rules</div>
        <div style={{ marginTop: 10, display: "grid", gap: 10 }}>
          <label style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <input
              type="checkbox"
              checked={settings.emergency.revealOnlyIfRiskCritical}
              onChange={(e) =>
                setSettings((s) => ({
                  ...s,
                  emergency: { ...s.emergency, revealOnlyIfRiskCritical: e.target.checked },
                }))
              }
            />
            Allow therapist disclosure only during critical-risk moments
          </label>
          <label style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <input
              type="checkbox"
              checked={settings.emergency.shareWithTherapistOnly}
              onChange={(e) =>
                setSettings((s) => ({
                  ...s,
                  emergency: { ...s.emergency, shareWithTherapistOnly: e.target.checked },
                }))
              }
            />
            Restrict disclosure actions to verified therapists in my allowlist
          </label>
        </div>
      </div>

      <div className="card" style={{ padding: 14 }}>
        <div style={{ fontWeight: 750 }}>Verified therapist allowlist</div>
        <div style={{ opacity: 0.75, fontSize: 13, marginTop: 6 }}>
          Only therapist addresses approved in the on-chain registry can be added here.
        </div>
        {publicClient ? (
          <TherapistAllowlist
            registryAddress={therapistRegistryAddress as Address}
            publicClient={publicClient}
            value={settings.therapistAllowlist}
            onChange={(v) => setSettings((s) => ({ ...s, therapistAllowlist: v }))}
          />
        ) : null}
      </div>

      {isRegistryOwner ? (
        <div className="card" style={{ padding: 14 }}>
          <div style={{ fontWeight: 750 }}>Therapist registry admin</div>
          <div style={{ opacity: 0.75, fontSize: 13, marginTop: 6 }}>
            Your connected wallet owns the therapist registry contract, so you can manage verified therapists here.
          </div>
          <div style={{ display: "grid", gap: 10, marginTop: 12 }}>
            <input
              value={adminTherapist}
              onChange={(e) => setAdminTherapist(e.target.value)}
              placeholder="0x... therapist address"
              style={{
                padding: 12,
                borderRadius: 12,
                border: "1px solid rgba(255,255,255,0.12)",
                background: "rgba(255,255,255,0.06)",
                color: "#eef0ff",
              }}
            />
            <label style={{ display: "flex", gap: 10, alignItems: "center" }}>
              <input
                type="checkbox"
                checked={adminVerified}
                onChange={(e) => setAdminVerified(e.target.checked)}
              />
              Mark address as verified therapist
            </label>
            <div style={{ display: "flex", justifyContent: "flex-end" }}>
              <button className="btn" onClick={saveTherapistVerification} disabled={adminLoading}>
                {adminLoading ? "Updating..." : "Update therapist registry"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {!settingsReady ? (
        <div style={{ opacity: 0.75, fontSize: 13 }}>
          Deploy the safety contracts before using therapist enforcement.
        </div>
      ) : null}
    </div>
  );
}

function TherapistAllowlist({
  registryAddress,
  publicClient,
  value,
  onChange,
}: {
  registryAddress: Address;
  publicClient: NonNullable<ReturnType<typeof usePublicClient>>;
  value: Address[];
  onChange: (v: Address[]) => void;
}) {
  const [addr, setAddr] = useState("");

  return (
    <div style={{ marginTop: 10, display: "grid", gap: 10 }}>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <input
          value={addr}
          onChange={(e) => setAddr(e.target.value)}
          placeholder="0x..."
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
          onClick={async () => {
            const therapist = addr.trim() as Address;
            if (!/^0x[a-fA-F0-9]{40}$/.test(therapist)) {
              toast.error("Invalid address.");
              return;
            }
            if (value.some((x) => x.toLowerCase() === therapist.toLowerCase())) return;

            try {
              const verified = (await publicClient.readContract({
                address: registryAddress,
                abi: TherapistRegistryAbi,
                functionName: "isVerifiedTherapist",
                args: [therapist],
              })) as boolean;

              if (!verified) {
                toast.error("That address is not verified in the therapist registry.");
                return;
              }

              onChange([...value, therapist]);
              setAddr("");
            } catch {
              toast.error("Failed to verify therapist address.");
            }
          }}
        >
          Add
        </button>
      </div>
      {value.length === 0 ? (
        <div style={{ opacity: 0.75, fontSize: 14 }}>No verified therapists added yet.</div>
      ) : (
        <div style={{ display: "grid", gap: 8 }}>
          {value.map((therapist) => (
            <div
              key={therapist}
              className="card"
              style={{ padding: 10, display: "flex", justifyContent: "space-between", gap: 10 }}
            >
              <div style={{ fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", wordBreak: "break-all" }}>
                {therapist}
              </div>
              <button className="btn" onClick={() => onChange(value.filter((x) => x !== therapist))}>
                Remove
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
