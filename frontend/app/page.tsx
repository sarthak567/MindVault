import Link from "next/link";
import { AppShell } from "../src/ui/AppShell";

export default function HomePage() {
  return (
    <AppShell>
      <div className="container">
        <div style={{ display: "grid", gap: 18, paddingTop: 48 }}>
          <div style={{ maxWidth: 760 }}>
            <div style={{ fontSize: 14, opacity: 0.85, letterSpacing: 0.6 }}>
              MindVault (by ShadowCare Protocol)
            </div>
            <h1 style={{ fontSize: 52, lineHeight: 1.05, margin: "14px 0 10px" }}>
              Talk freely. Stay invisible. Get real help.
            </h1>
            <p style={{ fontSize: 18, opacity: 0.9, margin: 0 }}>
              No identity needed. Your thoughts are encrypted in your browser and stored only as
              ciphertext on-chain.
            </p>
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginTop: 10 }}>
            <Link className="btn btnPrimary" href="/vault">
              Enter Vault
            </Link>
            <Link className="btn" href="/insights">
              View Insights
            </Link>
            <Link className="btn" href="/circles">
              Support Circles
            </Link>
            <Link className="btn" href="/settings">
              Privacy Settings
            </Link>
          </div>

          <div className="card" style={{ padding: 18, maxWidth: 880 }}>
            <div style={{ display: "grid", gap: 10 }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 }}>
                <div className="card" style={{ padding: 14 }}>
                  <div style={{ fontWeight: 650 }}>No login required</div>
                  <div style={{ opacity: 0.85, marginTop: 6 }}>
                    Connect a wallet. That’s your anonymous session.
                  </div>
                </div>
                <div className="card" style={{ padding: 14 }}>
                  <div style={{ fontWeight: 650 }}>Encrypted even from us</div>
                  <div style={{ opacity: 0.85, marginTop: 6 }}>
                    We never see plaintext. Only you can decrypt.
                  </div>
                </div>
                <div className="card" style={{ padding: 14 }}>
                  <div style={{ fontWeight: 650 }}>Real help, controlled by you</div>
                  <div style={{ opacity: 0.85, marginTop: 6 }}>
                    Share with a therapist only when you choose.
                  </div>
                </div>
              </div>

              <div style={{ opacity: 0.8, fontSize: 14 }}>
                Network: Ethereum Sepolia. Storage: on-chain ciphertext + encrypted IPFS files.
              </div>
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}

