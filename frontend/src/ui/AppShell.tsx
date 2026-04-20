"use client";

import Link from "next/link";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import { useChainId, useSwitchChain } from "wagmi";
import { contracts } from "../lib/contracts";

export function AppShell({ children }: { children: React.ReactNode }) {
  const chainId = useChainId();
  const { switchChain, isPending } = useSwitchChain();
  const targetChainId = Number(contracts.chainId);
  const wrongNetwork = Number.isFinite(targetChainId) && chainId !== targetChainId;

  return (
    <div>
      <div className="topbar">
        {wrongNetwork ? (
          <div className="topbarBanner">
            <div
              className="container"
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
                paddingTop: 10,
                paddingBottom: 10,
              }}
            >
              <div style={{ fontSize: 13, opacity: 0.95 }}>
                Wrong network. Connect to chainId <b>{targetChainId}</b> to match deployed contracts.
              </div>
              <button
                className="btn"
                onClick={() => switchChain?.({ chainId: targetChainId })}
                disabled={!switchChain || isPending}
                title={!switchChain ? "Your wallet doesn't support programmatic chain switching." : ""}
              >
                {isPending ? "Switching…" : "Switch network"}
              </button>
            </div>
          </div>
        ) : null}
        <div
          className="container"
          style={{}}
        >
          <div className="topbarInner">
            <div className="topbarLeft">
              <Link href="/" className="brand">
              MindVault
              </Link>
              <nav className="nav">
                <Link href="/vault">Vault</Link>
                <Link href="/insights">Insights</Link>
                <Link href="/circles">Circles</Link>
                <Link href="/settings">Settings</Link>
              </nav>
            </div>

            <ConnectButton showBalance={false} chainStatus="icon" />
          </div>
        </div>
      </div>

      <main>
        {children}
        <div className="container">
          <div className="footer">
            MindVault is privacy-first: plaintext never leaves your device. On-chain data is ciphertext only.
          </div>
        </div>
      </main>
    </div>
  );
}

